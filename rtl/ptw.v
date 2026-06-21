// rtl/ptw.v
// Memory Management Unit - Hardware Page-Table Walker (PTW)
// FSM-based refill logic that fetches PTEs upon TLB misses

module ptw #(
  parameter VAW = 32,
  parameter PAW = 32
)(
  input  wire         clk,
  input  wire         rst_n,
  input  wire         en,              // clock-enable for low power gating
  
  // Handshake and Miss request from Top
  input  wire         miss_req,        // Initiates page walk
  input  wire [VAW-13:0] miss_vpn,     // Missing Virtual Page Number
  input  wire [7:0]   miss_asid,       // Missing Address Space ID
  input  wire [PAW-13:0] satp_base_ppn, // Page Table Root Base Page Frame Number
  
  // Memory bus read port (simple SRAM/BRAM-like handshake)
  output reg          mem_req,         // Request memory read
  output reg  [PAW-1:0] mem_addr,       // Read physical memory address
  input  wire         mem_rdy,         // High when data is ready on mem_rdata
  input  wire [31:0]  mem_rdata,       // Read page-table entry data (32-bit width)
  input  wire         mem_err,         // Physical bus error/timeout flag
  
  // Refill output side (to TLB)
  output reg          rf_valid,        // Asserted for 1 cycle when refill data is valid
  output reg  [VAW-13:0] rf_vpn,
  output reg  [7:0]   rf_asid,
  output reg  [PAW-13:0] rf_ppn,
  output reg          rf_r,
  output reg          rf_w,
  output reg          rf_x,
  output reg          rf_u,
  output reg          rf_v,            // Valid page bit
  
  // Fault output
  output reg          bus_fault        // Error accessing physical memory
);

  // Verilog Standard state machine parameters
  localparam [1:0] IDLE = 2'b00,
                   READ = 2'b01,
                   OUT  = 2'b10;
  reg [1:0] st;

  // Calculate PTE physical address: Base Page address + Offset (VPN * 4 bytes)
  // Each Virtual Page corresponds to a 32-bit (4-byte) page-table entry.
  // Address calculation: satp_base_ppn shifted left by 12 (to get page boundary physical address) + miss_vpn * 4
  wire [PAW-1:0] pte_addr = {satp_base_ppn, 12'b0} + { { (PAW-22){1'b0} }, miss_vpn, 2'b00 };

  always @(posedge clk or negedge rst_n) begin
    if (!rst_n) begin
      st        <= IDLE;
      mem_req   <= 1'b0;
      mem_addr  <= {PAW{1'b0}};
      rf_valid  <= 1'b0;
      rf_vpn    <= 20'b0;
      rf_asid   <= 8'b0;
      rf_ppn    <= 20'b0;
      rf_r      <= 1'b0;
      rf_w      <= 1'b0;
      rf_x      <= 1'b0;
      rf_u      <= 1'b0;
      rf_v      <= 1'b0;
      bus_fault <= 1'b0;
    end else if (en) begin
      rf_valid  <= 1'b0;
      bus_fault <= 1'b0;
      
      case (st)
        IDLE: begin
          if (miss_req) begin
            mem_req  <= 1'b1;
            mem_addr <= pte_addr;
            st       <= READ;
          end
        end
        
        READ: begin
          if (mem_rdy) begin
            mem_req  <= 1'b0;
            if (mem_err) begin
              bus_fault <= 1'b1;
              st        <= IDLE;
            end else begin
              // Decode Page Table Entry (PTE):
              // PTE Layout:
              //   PTE[31:12] = Physical Page Number (PPN)
              //   PTE[11]    = Valid Bit (pV)
              //   PTE[10]    = Read Allow (pR)
              //   PTE[9]     = Write Allow (pW)
              //   PTE[8]     = Execute Allow (pX)
              //   PTE[7]     = User Page Allow (pU)
              //   PTE[6:0]   = Reserved (Rsv)
              rf_vpn   <= miss_vpn;
              rf_asid  <= miss_asid;
              rf_ppn   <= mem_rdata[31:12];
              rf_v     <= mem_rdata[11];
              rf_r     <= mem_rdata[10];
              rf_w     <= mem_rdata[9];
              rf_x     <= mem_rdata[8];
              rf_u     <= mem_rdata[7];
              rf_valid <= 1'b1;
              st       <= OUT;
            end
          end
        end
        
        OUT: begin
          // Clean state transition back
          st <= IDLE;
        end
        
        default: begin
          st <= IDLE;
        end
      endcase
    end
  end

endmodule
