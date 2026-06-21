// rtl/tlb.v
// Memory Management Unit - Translation Lookaside Buffer (TLB)
// Parameterized, Set-Associative Caching with Tree-PLRU Eviction

module tlb #(
  parameter VAW = 32,
  parameter PAW = 32,
  parameter ASIDW = 8,
  parameter SETS = 16,
  parameter WAYS = 4
)(
  input  wire                 clk,
  input  wire                 rst_n,
  input  wire                 en,        // clock-enable for low-power gating
  
  // Lookup interface (combinational)
  input  wire [VAW-13:0]      vpn,       // VA[31:12] (20 bits for 32-bit VA)
  input  wire [ASIDW-1:0]     asid,      // Address Space ID for isolation
  output reg                  hit,
  output reg  [PAW-13:0]      ppn,       // PA[31:12] (20 bits for 32-bit PA)
  output reg                  perm_r,    // Read permission
  output reg                  perm_w,    // Write permission
  output reg                  perm_x,    // Execute permission
  output reg                  perm_u,    // User-mode permission
  output reg                  valid,     // Valid translation flag
  
  // Refill / Eviction interface (synchronous)
  input  wire                 refill,    // Refill signal from PTW
  input  wire [VAW-13:0]      rf_vpn,    // VPN to refill
  input  wire [ASIDW-1:0]     rf_asid,   // ASID to refill
  input  wire [PAW-13:0]      rf_ppn,    // PPN to refill
  input  wire                 rf_r,      // Refill R bit
  input  wire                 rf_w,      // Refill W bit
  input  wire                 rf_x,      // Refill X bit
  input  wire                 rf_u,      // Refill U bit
  input  wire                 rf_v       // Refill Valid bit
);

  localparam IDXW = (SETS == 16) ? 4 : (SETS == 8) ? 3 : (SETS == 32) ? 5 : 4; // log2(SETS)
  wire [IDXW-1:0] idx = vpn[IDXW-1:0];

  // Storage arrays
  reg [VAW-13:0]   tag      [0:SETS-1][0:WAYS-1];
  reg [ASIDW-1:0]  tag_asid [0:SETS-1][0:WAYS-1];
  reg              vbit     [0:SETS-1][0:WAYS-1];
  reg [PAW-13:0]   data_ppn [0:SETS-1][0:WAYS-1];
  reg              pR       [0:SETS-1][0:WAYS-1];
  reg              pW       [0:SETS-1][0:WAYS-1];
  reg              pX       [0:SETS-1][0:WAYS-1];
  reg              pU       [0:SETS-1][0:WAYS-1];
  
  // Tree-PLRU metadata state per set
  // For WAYS=4, we need 3 bits of state:
  // plru[2]: Left vs Right subtree (0: Left (Ways 0,1), 1: Right (Ways 2,3))
  // plru[1]: Way 0 vs 1 in Left Subtree (0: Way 0, 1: Way 1)
  // plru[0]: Way 2 vs 3 in Right Subtree (0: Way 2, 1: Way 3)
  reg [2:0] plru [0:SETS-1];

  integer w;
  
  // Comb lookup
  always @(*) begin
    hit = 1'b0;
    ppn = 20'b0;
    perm_r = 1'b0;
    perm_w = 1'b0;
    perm_x = 1'b0;
    perm_u = 1'b0;
    valid = 1'b0;
    
    for (w = 0; w < WAYS; w = w + 1) begin
      if (vbit[idx][w] && (tag[idx][w] == vpn) && (tag_asid[idx][w] == asid)) begin
        hit = 1'b1;
        ppn = data_ppn[idx][w];
        perm_r = pR[idx][w];
        perm_w = pW[idx][w];
        perm_x = pX[idx][w];
        perm_u = pU[idx][w];
        valid = 1'b1;
      end
    end
  end

  // tree-PLRU updates following hit (combinational helper function)
  function [2:0] plru_on_hit;
    input [2:0] current_plru;
    input integer hit_way;
    begin
      plru_on_hit = current_plru;
      if (hit_way < 2) begin
        plru_on_hit[2] = 1'b1; // Record that right side (Ways 2,3) should be evicted next (it's less recently used than left)
        plru_on_hit[1] = (hit_way == 0) ? 1'b1 : 1'b0; // If Way 0 hit, point to Way 1 for next eviction in left subtree, else Way 0
      end else begin
        plru_on_hit[2] = 1'b0; // Record that left side (Ways 0,1) should be evicted next
        plru_on_hit[0] = (hit_way == 2) ? 1'b1 : 1'b0; // If Way 2 hit, point to Way 3 in right subtree, else Way 2
      end
    end
  endfunction

  // Choose victim from PLRU metadata
  function integer plru_pick;
    input [2:0] current_plru;
    begin
      if (current_plru[2] == 1'b1) begin
        // Evict from right subtree (Ways 2, 3)
        plru_pick = (current_plru[0] == 1'b1) ? 3 : 2;
      end else begin
        // Evict from left subtree (Ways 0, 1)
        plru_pick = (current_plru[1] == 1'b1) ? 1 : 0;
      end
    end
  endfunction

  // Synchronous Reset, Hit tracking, and Refill eviction matching
  integer i, j;
  always @(posedge clk or negedge rst_n) begin
    if (!rst_n) begin
      for (i = 0; i < SETS; i = i + 1) begin
        for (j = 0; j < WAYS; j = j + 1) begin
          tag[i][j]      <= {20{1'b0}};
          tag_asid[i][j] <= {8{1'b0}};
          vbit[i][j]     <= 1'b0;
          data_ppn[i][j] <= {20{1'b0}};
          pR[i][j]       <= 1'b0;
          pW[i][j]       <= 1'b0;
          pX[i][j]       <= 1'b0;
          pU[i][j]       <= 1'b0;
        end
        plru[i] <= 3'b000;
      end
    end else if (en) begin
      // Step 1: Update PLRU status on lookups that successfully hit
      if (hit) begin
        for (w = 0; w < WAYS; w = w + 1) begin
          if (vbit[idx][w] && (tag[idx][w] == vpn) && (tag_asid[idx][w] == asid)) begin
            plru[idx] <= plru_on_hit(plru[idx], w);
          end
        end
      end
      
      // Step 2: Handle TLB missing Refill operations from the Page-Table Walker
      if (refill) begin
        begin : evict_and_refill
          integer victim;
          wire [IDXW-1:0] rf_idx = rf_vpn[IDXW-1:0];
          victim = plru_pick(plru[rf_idx]);
          
          tag[rf_idx][victim]      <= rf_vpn;
          tag_asid[rf_idx][victim] <= rf_asid;
          data_ppn[rf_idx][victim] <= rf_ppn;
          pR[rf_idx][victim]       <= rf_r;
          pW[rf_idx][victim]       <= rf_w;
          pX[rf_idx][victim]       <= rf_x;
          pU[rf_idx][victim]       <= rf_u;
          vbit[rf_idx][victim]     <= rf_v;
          
          // Update PLRU metadata as if the victim way was just accessed (to protect it from instant eviction)
          plru[rf_idx] <= plru_on_hit(plru[rf_idx], victim);
        end
      end
    end
  end

endmodule
