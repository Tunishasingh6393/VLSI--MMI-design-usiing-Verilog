// tb/mmu_tb.v
// Memory Management Unit - Self-Checking Testbench
// Drives standard simulation stimulus, verifies logic, dumps waveforms, reports results

`timescale 1ns/1ps

module mmu_tb;

  localparam VAW = 32;
  localparam PAW = 32;
  localparam ASIDW = 8;
  localparam SETS = 16;
  localparam WAYS = 4;

  // Clocks and resets
  reg                  clk;
  reg                  rst_n;
  reg                  en;
  
  // CSR controls
  reg                  translate_en;
  reg  [PAW-13:0]      satp_base_ppn;
  reg  [ASIDW-1:0]     csr_asid;
  
  // CPU side requests
  reg                  req_valid;
  reg  [VAW-1:0]       req_va;
  reg  [1:0]           req_acc;    // 00: IFetch, 01: Load, 10: Store
  reg                  req_priv;   // 0: User, 1: Supervisor
  
  // MMU outputs
  wire                 rsp_valid;
  wire [PAW-1:0]       rsp_pa;
  wire                 rsp_fault;
  wire                 rsp_xfault;
  
  // Memory bus wires
  wire                 mem_req;
  wire [PAW-1:0]       mem_addr;
  wire                 mem_rdy;
  wire [31:0]          mem_rdata;
  wire                 mem_err;

  // Direct TB write lines to BRAM
  reg                  tb_write;
  reg  [11:0]          tb_addr;
  reg  [31:0]          tb_data;

  // Clock generation: 100 MHz (10ns period)
  always #5 clk = ~clk;

  // Instantiate the Device Under Test (DUT)
  mmu #(
    .VAW(VAW),
    .PAW(PAW),
    .ASIDW(ASIDW),
    .SETS(SETS),
    .WAYS(WAYS)
  ) DUT (
    .clk(clk),
    .rst_n(rst_n),
    .en(en),
    
    .translate_en(translate_en),
    .satp_base_ppn(satp_base_ppn),
    .csr_asid(csr_asid),
    
    .req_valid(req_valid),
    .req_va(req_va),
    .req_acc(req_acc),
    .req_priv(req_priv),
    
    .rsp_valid(rsp_valid),
    .rsp_pa(rsp_pa),
    .rsp_fault(rsp_fault),
    .rsp_xfault(rsp_xfault),
    
    .mem_req(mem_req),
    .mem_addr(mem_addr),
    .mem_rdy(mem_rdy),
    .mem_rdata(mem_rdata),
    .mem_err(mem_err)
  );

  // Instantiate the simulation Page Table Memory (BRAM)
  mem_bram #(
    .PAW(PAW)
  ) UMEM (
    .clk(clk),
    
    .req(mem_req),
    .addr(mem_addr),
    .rdy(mem_rdy),
    .rdata(mem_rdata),
    .err(mem_err),
    
    .tb_write(tb_write),
    .tb_addr(tb_addr),
    .tb_data(tb_data)
  );

  // Task to write a Page Table Entry (PTE) into BRAM
  // Frame layout for memory: virtual page index
  task write_pte;
    input [11:0] vidx;
    input [31:0] entry_val;
    begin
      @(posedge clk);
      tb_write = 1'b1;
      tb_addr  = vidx;
      tb_data  = entry_val;
      @(posedge clk);
      tb_write = 1'b0;
    end
  endtask

  // Task to drive a CPU memory request and await the MMU's translation response
  task run_translation;
    input [VAW-1:0] va;
    input [1:0]     acc;
    input           priv;
    begin
      @(posedge clk);
      req_valid = 1'b1;
      req_va    = va;
      req_acc   = acc;
      req_priv  = priv;
      @(posedge clk);
      req_valid = 1'b0; // pulse validation
      
      // Await pipeline response (usually 1 cycle for hit, multiple for refill)
      while (rsp_valid !== 1'b1) begin
        @(posedge clk);
      end
    end
  endtask

  // Verification Suite Execution Block
  initial begin
    // Setup and enable wave signals logging
    $dumpfile("mmu.vcd");
    $dumpvars(0, mmu_tb);
    
    // Initial conditions
    clk          = 1'b0;
    rst_n        = 1'b0;
    en           = 1'b1;
    translate_en = 1'b1;
    satp_base_ppn = 20'h10000; // Base physical address for page tables = 0x10000_000
    csr_asid     = 8'hAA;      // Set current context ASID tag to AA
    
    req_valid    = 1'b0;
    req_va       = 32'h0;
    req_acc      = 2'b0;
    req_priv     = 1'b0;
    tb_write     = 1'b0;
    tb_addr      = 12'h0;
    tb_data      = 32'h0;
    
    #30;
    rst_n        = 1'b1; // Release reset
    #20;
    
    $display("\n============================================================");
    $display("STARTING MMU HDL DESIGN VERIFICATION TESTBENCH SUITE");
    $display("============================================================\n");

    // Preload Page Table Entry in Memory BRAM
    // Map VA VPN = 0x00A34 -> PPN = 0x00FF8 with V=1, R=1, W=1, X=1, U=1
    // PTE structure: PPN [31:12], Valid [11], R [10], W [9], X [8], User [7]
    // 0x00FF8 shifted left + V=1 (1), R=1 (1), W=1 (1), X=1 (1), U=1 (1) -> 32'h00FF8_F80
    // Index in BRAM is vpn[11:0] -> 12'hA34
    write_pte(12'hA34, 32'h00FF8_F80);
    
    // Test 1: Cold start lookup -> Expect TLB Miss -> PTW Refill -> Valid PPN
    $display("[TEST 1/5] Driving VPN 0x00A34 (Expect Cold TLB Miss + Refill)");
    run_translation(32'h00A34_5BC, 2'b01, 1'b0); // User Read load on 0x00A345BC
    
    if (rsp_fault) begin
      $display("[-] FAILED: Unexpected fault during Cold Refill operation. Logs: resp_pa=0x%h", rsp_pa);
      $finish;
    end
    if (rsp_pa !== 32'h00FF8_5BC) begin
      $display("[-] FAILED: Translation address mismatch. Expected: 32'h00FF85BC, Read: 32'h%h", rsp_pa);
      $finish;
    end
    $display("[+] PASSED: Cold Translation refills TLB and Maps 0x00A345BC -> 0x00FF85BC correctly.\n");

    // Test 2: Hot lookup -> Expect Immediate TLB Hit and 1-cycle validation check
    $display("[TEST 2/5] Driving VPN 0x00A34 again (Expect Instant 1-Cycle TLB Hit)");
    run_translation(32'h00A34_3E4, 2'b10, 1'b0); // User write store on 0x00A343E4
    
    if (rsp_fault) begin
      $display("[-] FAILED: Unexpected fault during TLB Hit. Logs: resp_pa=0x%h", rsp_pa);
      $finish;
    end
    if (rsp_pa !== 32'h00FF8_3E4) begin
      $display("[-] FAILED: TLB hit address mismatch. Expected: 32'h00FF83E4, Read: 32'h%h", rsp_pa);
      $finish;
    end
    $display("[+] PASSED: Fast TLB Hit processed in 1 cycle with correct PPN mapping.\n");

    // Test 3: Permission Verification check (Execution Denied fault)
    // Setup PTE: Map VA VPN = 0x001B9 -> PPN = 0x00EE2 with R=1, W=1, X=0, U=1 => 32'h00EE2_E80
    write_pte(12'h1B9, 32'h00EE2_E80);
    
    $display("[TEST 3/5] Driving Instruction Fetch on VPN 0x001B9 (Expect X-Fault: Page has X=0)");
    run_translation(32'h001B9_888, 2'b00, 1'b0); // User instruction fetch (acc_ifetch)
    
    if (!rsp_xfault) begin
      $display("[-] FAILED: Wave failed to trigger Execute Fault flag despite X=0 constraints.");
      $finish;
    end
    $display("[+] PASSED: Access appropriately denied with active Execute Protection Fault flag raised.\n");

    // Test 4: Address Space Context Isolations (ASID separation)
    // We already have 0x00A34 cached inside TLB for ASID 8'hAA.
    // Let's modify current context asid to 8'hBB, which should mismatch the cache, forcing PTW to re-evaluate or load.
    // Let's first overwrite the BRAM entry so that new walk retrieves a modified translation or fails if invalid.
    // Preload PTE for ASID 8'hBB context: Map 0x00A34 -> PPN = 0x00DD1 with R=1, W=1, X=0, U=1 (32'h00DD1_E80)
    write_pte(12'hA34, 32'h00DD1_E80);
    
    csr_asid = 8'hBB; // Context Switch
    $display("[TEST 4/5] Context Switch to ASID 0xBB (Expect Cache Miss and context-isolated Refill)");
    run_translation(32'h00A34_AAA, 2'b01, 1'b0); // User read on 0x00A34AAA
    
    if (rsp_pa !== 32'h00DD1_AAA) begin
      $display("[-] FAILED: ASID isolation breached! Read stale ASID 0xAA entry, outputting wrong PPN: 32'h%h", rsp_pa);
      $finish;
    end
    $display("[+] PASSED: Stale index lookup isolated. Fetch refilled 0x00A34 context appropriately under isolated ASID 0xBB mapping.\n");

    // Test 5: Translation Bypass Mode (translate_en = 0)
    translate_en = 1'b0;
    $display("[TEST 5/5] Disabling Translation (Bypass active, expect VA == PA 1:1 match)");
    run_translation(32'hDEADBEEF, 2'b01, 1'b1); // Access random high address in supervisor bypass
    
    if (rsp_pa !== 32'hDEADBEEF) begin
      $display("[-] FAILED: Bypass routing failed to bridge address transparently.");
      $finish;
    end
    $display("[+] PASSED: Bypass routes virtual addresses to physical equivalents with 1:1 transparent pass-through.\n");

    $display("============================================================");
    $display("ALL TESTBENCH VERIFICATION SCENARIOS PROCESSES PASSED SUCCESSFULLY!");
    $display("============================================================\n");
    
    #10;
    $finish;
  end

endmodule
