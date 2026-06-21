// rtl/mmu.v
// Memory Management Unit - Top-Level Module
// Integrates Set-Associative TLB, Page-Table Walker, and Permission Checker
// Resolves structural timing hazards by pipelining refill-to-hit transitions

module mmu #(
  parameter VAW = 32,
  parameter PAW = 32,
  parameter ASIDW = 8,
  parameter SETS = 16,
  parameter WAYS = 4
)(
  input  wire                 clk,
  input  wire                 rst_n,
  input  wire                 en,             // Clock-enable for low-power gating
  
  // CSR (Control/Status Registers) Configuration
  input  wire                 translate_en,   // 1: MMU translation active, 0: Bypass mode (VA == PA)
  input  wire [PAW-13:0]      satp_base_ppn,  // Physical base pointer to page table from CSR
  input  wire [ASIDW-1:0]     csr_asid,       // Current active address space context from CSR
  
  // CPU Pipeline Core Interface
  input  wire                 req_valid,      // CPU request active (must hold stable until response)
  input  wire [VAW-1:0]       req_va,         // 32-bit Virtual Address input
  input  wire [1:0]           req_acc,        // Request Access Type (2'b00: Instruction Fetch, 2'b01: Load, 2'b10: Store)
  input  wire                 req_priv,       // CPU Privilege Level (0: User mode, 1: Supervisor mode)
  
  output reg                  rsp_valid,      // Translation response valid (asserted for 1 cycle)
  output reg  [PAW-1:0]       rsp_pa,         // Translated 32-bit Physical Address output
  output reg                  rsp_fault,      // Flag signaling a page fault or permission violation
  output reg                  rsp_xfault,     // Flag signaling an instruction execution fault
  
  // PTW Memory Controller Interface (direct SRAM read-channel output)
  output wire                 mem_req,        // Hardware memory bus request output
  output wire [PAW-1:0]       mem_addr,       // Read request physical memory address
  input  wire                 mem_rdy,        // High when read data is ready
  input  wire [31:0]          mem_rdata,      // 32-bit Page Table Entry (PTE)
  input  wire                 mem_err         // Memory error flag (bus fault / parity check)
);

  // VPN and Page Offset extraction
  // 32-bit VA: VPN is bits [31:12], Page Offset is bits [11:0] (for 4 KB page boundaries)
  wire [VAW-13:0] vpn = req_va[VAW-1:12];
  wire [11:0]     off = req_va[11:0];

  // Inter-module wiring: TLB Output signals
  wire            tlb_hit;
  wire [PAW-13:0] tlb_ppn;
  wire            pR, pW, pX, pU, pV;

  // Inter-module wiring: PTW Output signals
  reg             miss_req;
  wire            ptw_rf_valid;
  wire [VAW-13:0] ptw_rf_vpn;
  wire [ASIDW-1:0] ptw_rf_asid;
  wire [PAW-13:0] ptw_rf_ppn;
  wire            ptw_rf_r, ptw_rf_w, ptw_rf_x, ptw_rf_u, ptw_rf_v;
  wire            ptw_bus_fault;

  // Instantiate Translation Lookaside Buffer (TLB) instance
  tlb #(
    .VAW(VAW), 
    .PAW(PAW), 
    .ASIDW(ASIDW), 
    .SETS(SETS), 
    .WAYS(WAYS)
  ) UTLB (
    .clk(clk), 
    .rst_n(rst_n), 
    .en(en),
    
    // Lookup
    .vpn(vpn), 
    .asid(csr_asid),
    .hit(tlb_hit), 
    .ppn(tlb_ppn), 
    .perm_r(pR), 
    .perm_w(pW), 
    .perm_x(pX), 
    .perm_u(pU), 
    .valid(pV),
    
    // Refill
    .refill(ptw_rf_valid), 
    .rf_vpn(ptw_rf_vpn), 
    .rf_asid(ptw_rf_asid), 
    .rf_ppn(ptw_rf_ppn),
    .rf_r(ptw_rf_r), 
    .rf_w(ptw_rf_w), 
    .rf_x(ptw_rf_x), 
    .rf_u(ptw_rf_u), 
    .rf_v(ptw_rf_v)
  );

  // Instantiate Hardware Page-Table Walker (PTW) instance
  ptw #(
    .VAW(VAW), 
    .PAW(PAW)
  ) UPTW (
    .clk(clk), 
    .rst_n(rst_n), 
    .en(en),
    
    // Input
    .miss_req(miss_req), 
    .miss_vpn(vpn), 
    .miss_asid(csr_asid),
    .satp_base_ppn(satp_base_ppn),
    
    // Memory
    .mem_req(mem_req), 
    .mem_addr(mem_addr), 
    .mem_rdy(mem_rdy), 
    .mem_rdata(mem_rdata), 
    .mem_err(mem_err),
    
    // Output Refill
    .rf_valid(ptw_rf_valid), 
    .rf_vpn(ptw_rf_vpn), 
    .rf_asid(ptw_rf_asid), 
    .rf_ppn(ptw_rf_ppn),
    .rf_r(ptw_rf_r), 
    .rf_w(ptw_rf_w), 
    .rf_x(ptw_rf_x), 
    .rf_u(ptw_rf_u), 
    .rf_v(ptw_rf_v),
    
    .bus_fault(ptw_bus_fault)
  );

  // Extract access types for the combinatorial Permission Checker
  wire acc_if = (req_acc == 2'b00); // Instruction Fetch
  wire acc_ld = (req_acc == 2'b01); // Memory read/load
  wire acc_st = (req_acc == 2'b10); // Memory write/store

  // Permission Check module wiring
  wire allow, pf, xf;

  // Instantiate combinational Permission Checker (PERM) instance
  perm_check UPM (
    .priv(req_priv), 
    .acc_load(acc_ld), 
    .acc_store(acc_st), 
    .acc_ifetch(acc_if),
    .pV(pV), 
    .pR(pR), 
    .pW(pW), 
    .pX(pX), 
    .pU(pU),
    
    .allow(allow), 
    .pfault(pf), 
    .xfault(xf)
  );

  // FSM and Control Logic: Parameter state values for standard Verilog compilation
  localparam [1:0] S_IDLE   = 2'b00,
                   S_HIT    = 2'b01,
                   S_MISS   = 2'b10,
                   S_WAITRF = 2'b11;
  reg [1:0] st, nst;

  // Combinational state transition and output generation
  always @(*) begin
    nst = st;
    rsp_valid = 1'b0;
    rsp_pa = {PAW{1'b0}};
    rsp_fault = 1'b0;
    rsp_xfault = 1'b0;
    miss_req = 1'b0;
    
    // Bypass translation checking entirely if translation_en is inactive
    if (!translate_en) begin
      if (req_valid) begin
        rsp_valid = 1'b1;
        rsp_pa    = req_va; // 1:1 direct transparent pipeline
      end
    end else begin
      case (st)
        S_IDLE: begin
          if (req_valid) begin
            // Quick evaluate matching: transition immediately to Hit checks or Walker trigger
            nst = tlb_hit ? S_HIT : S_MISS;
          end
        end
        
        S_HIT: begin
          rsp_valid = 1'b1;
          if (allow) begin
            rsp_pa    = {tlb_ppn, off}; // physical base concatenate offset
            rsp_fault = 1'b0;
            rsp_xfault = 1'b0;
          end else begin
            rsp_pa    = {PAW{1'b0}};
            rsp_fault = pf;
            rsp_xfault = xf;
          end
          nst = S_IDLE; // Done in single-cycle overhead after hit validation
        end
        
        S_MISS: begin
          miss_req = 1'b1; // Trigger PTW
          nst      = S_WAITRF;
        end
        
        S_WAITRF: begin
          if (ptw_bus_fault) begin
            // Hardware bus reading failure
            rsp_valid = 1'b1;
            rsp_fault = 1'b1;
            nst       = S_IDLE;
          end else if (ptw_rf_valid) begin
            // Timing Bug Fix: Instead of reading TLB immediately (which only registers on posedge CLK),
            // we transition down to S_HIT where the newly refilled values are combinational available in the next cycle.
            nst = S_HIT;
          end
        end
        
        default: begin
          nst = S_IDLE;
        end
      endcase
    end
  end

  // Synchronous State Machine updates
  always @(posedge clk or negedge rst_n) begin
    if (!rst_n) begin
      st <= S_IDLE;
    end else if (en) begin
      st <= nst;
    end
  end

endmodule
