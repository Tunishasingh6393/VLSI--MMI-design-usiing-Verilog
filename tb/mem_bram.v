// tb/mem_bram.v
// Memory Model - Block RAM (BRAM) Page Table Simulator
// Simulates physical system memory holding 32-bit Page Table Entries (PTEs)

module mem_bram #(
  parameter PAW = 32,
  parameter DEPTH = 4096 // 4K entries capacity
)(
  input  wire             clk,
  
  // Read request interface (from PTW)
  input  wire             req,
  input  wire [PAW-1:0]   addr,
  output reg              rdy,
  output reg  [31:0]      rdata,
  output reg              err,
  
  // Write interface (direct for TB control initialization)
  input  wire             tb_write,
  input  wire [11:0]      tb_addr, // index to memory
  input  wire [31:0]      tb_data
);

  // Storage representation (32-bit wide memory array)
  reg [31:0] mem [0:DEPTH-1];
  
  // Initialize memory contents
  integer idx;
  initial begin
    for (idx = 0; idx < DEPTH; idx = idx + 1) begin
      mem[idx] = 32'h00000000;
    end
  end

  // Synchronous Read and Write channel behavior
  always @(posedge clk) begin
    rdy <= 1'b0;
    err <= 1'b0;
    
    if (req) begin
      // In our simple flat page-table model:
      // The physical address (derived from Base PPN + VPN * 4) is used to index words.
      // We index the memory based on the lower index bits for simulation bounds safety.
      // Address is byte-addressed, so divide by 4 (strip bits [1:0]) to get the word index.
      wire [11:0] word_idx = addr[13:2];
      rdata <= mem[word_idx];
      rdy   <= 1'b1;
    end
    
    if (tb_write) begin
      mem[tb_addr] <= tb_data;
    end
  end

endmodule
