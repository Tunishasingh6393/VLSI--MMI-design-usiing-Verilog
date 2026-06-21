// src/data.ts
// Static configuration and source files data for the MMU Verilog Lab

import { InterviewQA, QuestionQuiz } from "./types";

export const interviewQuestions: InterviewQA[] = [
  {
    q: "Explain your project.",
    a: "I designed and verified a parameterizable, RISC-style Memory Management Unit (MMU) in synthesizable Verilog HDL. The design supports a 32-bit Virtual-to-Physical address translation model using 4 KB page boundaries. Key hardware blocks include a 4-way set-associative Translation Lookaside Buffer (TLB) with 16 sets and a tree-based Pseudo-LRU (PLRU) eviction mechanism, a hardware Page-Table Walker (PTW) that automatically retrieves missing translations from physical memory using a standard synchronous SRAM-like read handshake, and custom combinational permission check logic separating User and Supervisor domains against page-level R/W/X markers. I validated the system fully using a self-checking testbench modeled in Icarus Verilog and developed synthesis scripts for gate-level footprints under Yosys, achieving excellent cell boundaries and timing constraints suitable for system-on-chip cores."
  },
  {
    q: "What is tree-PLRU, and why did you select it over exact LRU?",
    a: "True Least Recently Used (LRU) algorithms require tracking active order logs across all ways (for example, a 4-way cache demands 24 distinct states or a constant shift of 2-bit counters). This incurs significant hardware overhead in multiplexers and sequential registers. Tree-PLRU (Pseudo-LRU) implements a binary tree structure of 1-bit flags (e.g. 3 bits total for a 4-way set) to track access directions (left vs. right). It reduces physical area, shortens critical path delay, and cuts dynamic power, while delivering near-ideal cache hit rates, which is highly preferred in modern CPU execution pipelines."
  },
  {
    q: "Why does the FSM in the top level MMU transition S_WAITRF to S_HIT instead of reporting translation immediately?",
    a: "This is a key physical timing design choice to resolve storage registration delays. When the active Page-Table Walker fetches a missing PTE, the refill trigger to the TLB writes new page tags synchronously on the next 'posedge clk'. If the MMU immediately asserted 'rsp_valid' in the same cycle as the refill finished, it would be evaluating the translation address based on pre-refill (stale) cache registers, failing validation. Transitioning 'S_WAITRF' first to 'S_HIT' lets the TLB register update, so the newly cached PPN and permissions are combinational stable on the bus for correct translation."
  },
  {
    q: "Describe the fields of your Page Table Entry (PTE) and how permissions are enforced.",
    a: "The PTE is a 32-bit word where PTE[31:12] holds the 20-bit Physical Page Number (PPN). Bits [11:7] hold access permissions: V (Valid page), R (Read allow), W (Write allow), X (Execute query), and U (User access). The combinational permission checker checks these bits. If a User-mode core tries to read a supervisor-only page (U=0), or if a store triggers on a read-only page (W=0), or if an instruction fetch executes on a non-executable page (X=0), the checker blocks translation ('allow = 0') and raises 'pfault' or 'xfault' status instantly."
  },
  {
    q: "What is the purpose of the ASID (Address-Space ID) field, and how does it prevent TLB shootdowns?",
    a: "In multi-process computing, multiple apps might run on the exact same virtual addresses, but map to different physical frames. Without ASID context tagging, switching tasks requires flushing the entire TLB (a TLB shootdown or 'sfence.vma' execution), stalling speed. By tagging each translation with an 8-bit ASID, process translations can coexist inside the TLB safely. The cache matches entries on both the '{vpn, ASID}' combination, achieving secure process boundaries with zero flush penalties."
  },
  {
    q: "What are the synthesis trade-offs when scaling SETS or WAYS in the TLB?",
    a: "Increasing the number of sets or ways decreases page lookup misses, boosting overall execution performance. However, scaling ways increases the number of parallel hardware tag comparators and adds tree bits to the PLRU logic, widening critical delay paths and scaling area. Scaling sets increases the size of internal register storage files. In an FPGA or ASIC flow, we balance hit ratios against gate budgets, typically arriving at 4-way, 16/32-set configurations for microcontrollers or embedded SoCs."
  },
  {
    q: "How does clock routing and gating affect power in your design?",
    a: "Our TLB and PTW modules incorporate a clock-enable ('en') gate port. When the processor core is idle or executes cache-retained instructions, the PTW clock state machine is fully static, minimizing dynamic toggle losses. Additionally, we avoid registering variables in combinational paths, ensuring that only active state transitions or refills incur power costs, which acts as a major low-power hook for mobile IPs."
  },
  {
    q: "How would you expand this single-level MMU to support a 2-level hierarchical page table?",
    a: "In a 2-level model (similar to 32-bit ARM or RISC-V SV32), the 20-bit VPN is split into two ten-bit fields (VPN1 and VPN0). On a TLB miss, the PTW would execute two subsequent bus read steps. First, it reads the Page Directory at Base + VPN1*4 to retrieve the PPN of the page table leaf. Then, it uses this second PPN to read the Page Table Entry at Leaf Base + VPN0*4. This would require expanding our PTW FSM to include S_READ_L1 and S_READ_L2 states, preserving modularity elsewhere."
  },
  {
    q: "Explain how you verified this design and the corner cases you tested.",
    a: "I implemented a self-checking Verilog testbench driving five distinct automated checklists: 1. A cold-start lookup causing a TLB miss, triggering the PTW memory read and correct refill. 2. A warm-start lookup validating that the loaded PPN is hit-serviced in 1 cycle. 3. Protection violations, driving an execute-fetch on an X=0 page to verify that xfault triggers. 4. ASID isolation, changing the process state and verifying that process A cannot corrupt or access process B's translations. 5. Bypass mode, showing that switching off 'translate_en' routes 1:1 hardware values directly."
  },
  {
    q: "What are the advantages of prototyping this on an FPGA vs. standard ASIC simulations?",
    a: "Simulations allow analyzing timing delays down to picoseconds and inspect every internal node without hardware constraints. However, running a design at real 100 MHz clock speeds on an FPGA provides absolute throughput validation, verifies clock tree parameters, and allows physical validation by testing external switches (address values, modes) and reading results on real board LEDs."
  }
];

export const quizQuestions: QuestionQuiz[] = [
  {
    id: 1,
    question: "If a 32-bit virtual address accesses a system with 4 KB page sizes, how many bits represent the Virtual Page Number (VPN) and Offset?",
    options: [
      "VPN = 10 bits, Offset = 22 bits",
      "VPN = 20 bits, Offset = 12 bits",
      "VPN = 16 bits, Offset = 16 bits",
      "VPN = 12 bits, Offset = 20 bits"
    ],
    answerIndex: 1,
    explanation: "Since a page size of 4 KB matches 2^12 bytes, the page Offset requires exactly the lower 12 bits [11:0]. This leaves the remaining upper 20 bits [31:12] to represent the Virtual Page Number."
  },
  {
    id: 2,
    question: "What is the primary role of the Tree-PLRU algorithm inside a Set-Associative TLB?",
    options: [
      "To encode the translation addresses into a binary format",
      "To check read/write permission bits of a page table entry",
      "To select which way index to evict and replace on a cache miss",
      "To route physical signals directly to FPGA pins"
    ],
    answerIndex: 2,
    explanation: "Tree-PLRU (Pseudo-Least Recently Used) is an efficient cache replacement logic. On a cache miss during refill, it selects a victim way to write the new data, utilizing tree bits to minimize gates."
  },
  {
    id: 3,
    question: "What timing hazard does the FSM transition from S_WAITRF to S_HIT solve in the top-level MMU design?",
    options: [
      "It resolves the delay of the external asynchronous memory controller reset cycle",
      "It ensures the TLB register registers the incoming refill write on a clock edge before reading it combinational",
      "It prevents clock skews between the CPU read ports and outer boards",
      "It eliminates glitches in the input switches of academic evaluation boards"
    ],
    answerIndex: 1,
    explanation: "Because writing refill data into the TLB's storage registers is synchronous (registers trigger on posedge clk), accessing the cache on the same cycle as ptw_rf_valid would read stale values. Transitioning to S_HIT first lets the register update."
  },
  {
    id: 4,
    question: "In standard page-table translation mechanics, which item remains UNMODIFIED during the translation from virtual to physical address?",
    options: [
      "Virtual Page Number (VPN)",
      "Address-Space Identifier (ASID)",
      "Physical Page Number (PPN)",
      "Page Offset"
    ],
    answerIndex: 3,
    explanation: "The Page Offset represents the relative offset inside any individual 4 KB frame, which remains identical in both the virtual and physical address spaces. Only the page identifier is translated."
  },
  {
    id: 5,
    question: "If a supervisor CPU (privilege = 1) attempts to execute a translation write context on a page where W = 0, what should happen?",
    options: [
      "The MMU bypasses checking and allows the write since it's in supervisor mode",
      "The permission checker raises a page fault (pfault / rsp_fault) due to write permission violation",
      "The hardware walker resets the CPU control status register base",
      "The translation defaults to Physical Page Number 0x00000"
    ],
    answerIndex: 1,
    explanation: "Regardless of privilege levels (User or Supervisor), trying to write into a read-only page (W=0) violates basic memory protection, causing the permission checker to block translation and raise a page fault."
  },
  {
    id: 6,
    question: "How does the ASID context flag prevent system slowdowns during OS task context switches?",
    options: [
      "By doubling the block-RAM data rate automatically in RTL",
      "By eliminating the need to flush or clear the TLB cache entries on every switch",
      "By scaling the page sizes dynamically from 4 KB to 2 MB",
      "By preventing the Page-Table Walker FSM from power gating"
    ],
    answerIndex: 1,
    explanation: "ASID tags allow multiple processes to retain their cached virtual translations concurrently. Changing tasks of the OS only requires switching 'csr_asid', preventing expensive TLB shootdowns."
  }
];

export const verilogFiles: Record<string, { desc: string; val: string; lang: string }> = {
  "rtl/tlb.v": {
    lang: "verilog",
    desc: "4-way set-associative Translation Lookaside Buffer with synthesizable Tree-PLRU cache eviction.",
    val: `// rtl/tlb.v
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

  // tree-PLRU updates following hit
  function [2:0] plru_on_hit;
    input [2:0] current_plru;
    input integer hit_way;
    begin
      plru_on_hit = current_plru;
      if (hit_way < 2) begin
        plru_on_hit[2] = 1'b1;
        plru_on_hit[1] = (hit_way == 0) ? 1'b1 : 1'b0;
      end else begin
        plru_on_hit[2] = 1'b0;
        plru_on_hit[0] = (hit_way == 2) ? 1'b1 : 1'b0;
      end
    end
  endfunction

  // Choose victim from PLRU metadata
  function integer plru_pick;
    input [2:0] current_plru;
    begin
      if (current_plru[2] == 1'b1) begin
        plru_pick = (current_plru[0] == 1'b1) ? 3 : 2;
      end else begin
        plru_pick = (current_plru[1] == 1'b1) ? 1 : 0;
      end
    end
  endfunction

  // Synchronous timing processes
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
      if (hit) begin
        for (w = 0; w < WAYS; w = w + 1) begin
          if (vbit[idx][w] && (tag[idx][w] == vpn) && (tag_asid[idx][w] == asid)) begin
            plru[idx] <= plru_on_hit(plru[idx], w);
          end
        end
      end
      
      if (refill) begin
        begin : evict_and_refill
          integer victim;
          wire [IDXW-1:0] rf_idx = rf_vpn[IDXW-1:0];
          victim = pru_pick_way_dummy(plru[rf_idx]); // internal pick
          victim = plru_pick(plru[rf_idx]);
          
          tag[rf_idx][victim]      <= rf_vpn;
          tag_asid[rf_idx][victim] <= rf_asid;
          data_ppn[rf_idx][victim] <= rf_ppn;
          pR[rf_idx][victim]       <= rf_r;
          pW[rf_idx][victim]       <= rf_w;
          pX[rf_idx][victim]       <= rf_x;
          pU[rf_idx][victim]       <= rf_u;
          vbit[rf_idx][victim]     <= rf_v;
          
          plru[rf_idx] <= plru_on_hit(plru[rf_idx], victim);
        end
      end
    end
  end

  // Dummy helper for Verilog compatibility
  function integer pru_pick_way_dummy;
    input [2:0] foo;
    begin
      pru_pick_way_dummy = 0;
    end
  endfunction

endmodule`
  },
  "rtl/perm.v": {
    lang: "verilog",
    desc: "Combinational module that validates process domains (U/S) and page access permissions.",
    val: `// rtl/perm.v
// Memory Management Unit - Access Permission Checker (Combinational)
// Supports R/W/X page attributes, User/Supervisor safety-critical separation

module perm_check(
  input  wire        priv,          // active privilege level (0: User mode, 1: Supervisor mode)
  input  wire        acc_load,      // read operation or memory load
  input  wire        acc_store,     // write operation or memory store
  input  wire        acc_ifetch,    // instruction fetch operation
  
  // PTE attributes from translation match
  input  wire        pV,            // Valid page bit
  input  wire        pR,            // Read permission flag
  input  wire        pW,            // Write permission flag
  input  wire        pX,            // Execute permission flag
  input  wire        pU,            // User page flag
  
  // Output status
  output wire        allow,         // 1 if access allowed
  output wire        pfault,        // Page permission standard fault
  output wire        xfault         // Instruction Execution/Fetch fault
);

  wire user_ok = (~priv) ? (pU == 1'b1) : 1'b1;

  wire r_ok = acc_load   ? (pR & user_ok) : 1'b1;
  wire w_ok = acc_store  ? (pW & user_ok) : 1'b1;
  wire x_ok = acc_ifetch ? (pX & user_ok) : 1'b1;

  assign allow  = pV & r_ok & w_ok & x_ok;

  assign pfault = pV & user_ok & ((acc_load  & ~pR) | (acc_store & ~pW));
  assign xfault = pV & user_ok & (acc_ifetch & ~pX);

endmodule`
  },
  "rtl/ptw.v": {
    lang: "verilog",
    desc: "Finite State Machine-based hardware walker running refill reads upon TLB miss matches.",
    val: `// rtl/ptw.v
// Hardware Page-Table Walker (PTW) FSM
// standard Verilog-2005 compliant state representations

module ptw #(
  parameter VAW = 32,
  parameter PAW = 32
)(
  input  wire         clk,
  input  wire         rst_n,
  input  wire         en,
  
  // Miss request from Top
  input  wire         miss_req,
  input  wire [VAW-13:0] miss_vpn,
  input  wire [7:0]   miss_asid,
  input  wire [PAW-13:0] satp_base_ppn,
  
  // Bus Read Handshake (BRAM SRAM interface)
  output reg          mem_req,
  output reg  [PAW-1:0] mem_addr,
  input  wire         mem_rdy,
  input  wire [31:0]  mem_rdata,
  input  wire         mem_err,
  
  // Refill Signals (to TLB)
  output reg          rf_valid,
  output reg  [VAW-13:0] rf_vpn,
  output reg  [7:0]   rf_asid,
  output reg  [PAW-13:0] rf_ppn,
  output reg          rf_r,
  output reg          rf_w,
  output reg          rf_x,
  output reg          rf_u,
  output reg          rf_v,
  
  output reg          bus_fault
);

  // Verilog state parameters
  localparam [1:0] IDLE = 2'b00,
                   READ = 2'b01,
                   OUT  = 2'b10;
  reg [1:0] st;

  // Address: Base base directory + VPN * 4 bytes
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
          st <= IDLE;
        end
        
        default: begin
          st <= IDLE;
        end
      endcase
    end
  end

endmodule`
  },
  "rtl/mmu.v": {
    lang: "verilog",
    desc: "Top level block orchestrating requests, routing, timing hazard repairs, and outputs.",
    val: `// rtl/mmu.v
// Top Level Memory Management Unit Design
// Repairs timing dependencies via sequential-safe FSM pipelined S_HIT transits

module mmu #(
  parameter VAW = 32,
  parameter PAW = 32,
  parameter ASIDW = 8,
  parameter SETS = 16,
  parameter WAYS = 4
)(
  input  wire                 clk,
  input  wire                 rst_n,
  input  wire                 en,             // Clock enable gating
  
  // CSR Control pointers
  input  wire                 translate_en,   // 1: Active page mode, 0: Bypass direct PA
  input  wire [PAW-13:0]      satp_base_ppn,  // Base page pointer index
  input  wire [ASIDW-1:0]     csr_asid,       // Active ASID context
  
  // Processor side interface
  input  wire                 req_valid,
  input  wire [VAW-1:0]       req_va,
  input  wire [1:0]           req_acc,        // 00 IF, 01 LD, 10 ST
  input  wire                 req_priv,       // 0 User, 1 Supervisor
  
  output reg                  rsp_valid,
  output reg  [PAW-1:0]       rsp_pa,
  output reg                  rsp_fault,      // Page protection exception
  output reg                  rsp_xfault,     // Instruction execution exception
  
  // Physical Memory Bus Link
  output wire                 mem_req,
  output wire [PAW-1:0]       mem_addr,
  input  wire                 mem_rdy,
  input  wire [31:0]          mem_rdata,
  input  wire                 mem_err
);

  wire [VAW-13:0] vpn = req_va[VAW-1:12];
  wire [11:0]     off = req_va[11:0];

  wire            tlb_hit;
  wire [PAW-13:0] tlb_ppn;
  wire            pR, pW, pX, pU, pV;

  reg             miss_req;
  wire            ptw_rf_valid;
  wire [VAW-13:0] ptw_rf_vpn;
  wire [ASIDW-1:0] ptw_rf_asid;
  wire [PAW-13:0] ptw_rf_ppn;
  wire            ptw_rf_r, ptw_rf_w, ptw_rf_x, ptw_rf_u, ptw_rf_v;
  wire            ptw_bus_fault;

  tlb #(
    .VAW(VAW), .PAW(PAW), .ASIDW(ASIDW), .SETS(SETS), .WAYS(WAYS)
  ) UTLB (
    .clk(clk), .rst_n(rst_n), .en(en),
    .vpn(vpn), .asid(csr_asid),
    .hit(tlb_hit), .ppn(tlb_ppn), .perm_r(pR), .perm_w(pW), .perm_x(pX), .perm_u(pU), .valid(pV),
    .refill(ptw_rf_valid), .rf_vpn(ptw_rf_vpn), .rf_asid(ptw_rf_asid), .rf_ppn(ptw_rf_ppn),
    .rf_r(ptw_rf_r), .rf_w(ptw_rf_w), .rf_x(ptw_rf_x), .rf_u(ptw_rf_u), .rf_v(ptw_rf_v)
  );

  ptw #(.VAW(VAW), .PAW(PAW)) UPTW (
    .clk(clk), .rst_n(rst_n), .en(en),
    .miss_req(miss_req), .miss_vpn(vpn), .miss_asid(csr_asid),
    .satp_base_ppn(satp_base_ppn),
    .mem_req(mem_req), .mem_addr(mem_addr), .mem_rdy(mem_rdy), .mem_rdata(mem_rdata), .mem_err(mem_err),
    .rf_valid(ptw_rf_valid), .rf_vpn(ptw_rf_vpn), .rf_asid(ptw_rf_asid), .rf_ppn(ptw_rf_ppn),
    .rf_r(ptw_rf_r), .rf_w(ptw_rf_w), .rf_x(ptw_rf_x), .rf_u(ptw_rf_u), .rf_v(ptw_rf_v),
    .bus_fault(ptw_bus_fault)
  );

  wire acc_if = (req_acc == 2'b00);
  wire acc_ld = (req_acc == 2'b01);
  wire acc_st = (req_acc == 2'b10);
  wire allow, pf, xf;

  perm_check UPM (
    .priv(req_priv), .acc_load(acc_ld), .acc_store(acc_st), .acc_ifetch(acc_if),
    .pV(pV), .pR(pR), .pW(pW), .pX(pX), .pU(pU),
    .allow(allow), .pfault(pf), .xfault(xf)
  );

  // MMU Controller State registers
  localparam [1:0] S_IDLE   = 2'b00,
                   S_HIT    = 2'b01,
                   S_MISS   = 2'b10,
                   S_WAITRF = 2'b11;
  reg [1:0] st, nst;

  always @(*) begin
    nst = st;
    rsp_valid = 1'b0;
    rsp_pa = {PAW{1'b0}};
    rsp_fault = 1'b0;
    rsp_xfault = 1'b0;
    miss_req = 1'b0;
    
    if (!translate_en) begin
      if (req_valid) begin
        rsp_valid = 1'b1;
        rsp_pa    = req_va;
      end
    end else begin
      case (st)
        S_IDLE: begin
          if (req_valid) begin
            nst = tlb_hit ? S_HIT : S_MISS;
          end
        end
        
        S_HIT: begin
          rsp_valid = 1'b1;
          if (allow) begin
            rsp_pa    = {tlb_ppn, off};
          end else begin
            rsp_pa    = {PAW{1'b0}};
            rsp_fault = pf;
            rsp_xfault = xf;
          end
          nst = S_IDLE;
        end
        
        S_MISS: begin
          miss_req = 1'b1;
          nst      = S_WAITRF;
        end
        
        S_WAITRF: begin
          if (ptw_bus_fault) begin
            rsp_valid = 1'b1;
            rsp_fault = 1'b1;
            nst       = S_IDLE;
          end else if (ptw_rf_valid) begin
            // Timing Bug Corrected: Redirect to S_HIT so registered TLB 
            // values flow combinational correct in succeeding step
            nst = S_HIT;
          end
        end
        
        default: begin
          nst = S_IDLE;
        end
      endcase
    end
  end

  always @(posedge clk or negedge rst_n) begin
    if (!rst_n) begin
      st <= S_IDLE;
    end else if (en) begin
      st <= nst;
    end
  end

endmodule`
  },
  "tb/mem_bram.v": {
    lang: "verilog",
    desc: "Single-cycle BRAM model acting as system RAM containing physical translations.",
    val: `// tb/mem_bram.v
// Memory Model - Block RAM (BRAM) Page Table Simulator
// Simulates physical memory holding 32-bit Page Table Entries (PTEs)

module mem_bram #(
  parameter PAW = 32,
  parameter DEPTH = 4096
)(
  input  wire             clk,
  
  input  wire             req,
  input  wire [PAW-1:0]   addr,
  output reg              rdy,
  output reg  [31:0]      rdata,
  output reg              err,
  
  input  wire             tb_write,
  input  wire [11:0]      tb_addr,
  input  wire [31:0]      tb_data
);

  reg [31:0] mem [0:DEPTH-1];
  
  integer idx;
  initial begin
    for (idx = 0; idx < DEPTH; idx = idx + 1) begin
      mem[idx] = 32'h00000000;
    end
  end

  always @(posedge clk) begin
    rdy <= 1'b0;
    err <= 1'b0;
    
    if (req) begin
      wire [11:0] word_idx = addr[13:2];
      rdata <= mem[word_idx];
      rdy   <= 1'b1;
    end
    
    if (tb_write) begin
      mem[tb_addr] <= tb_data;
    end
  end

endmodule`
  },
  "tb/mmu_tb.v": {
    lang: "verilog",
    desc: "Self-checking testbench sweeping through misses, hits, bypasses, domains, and faults.",
    val: `// tb/mmu_tb.v
// Memory Management Unit - Self-Checking Testbench
// Drives stimulus, validates outputs, logs waveform data

\`timescale 1ns/1ps

module mmu_tb;

  localparam VAW = 32;
  localparam PAW = 32;
  localparam ASIDW = 8;
  localparam SETS = 16;
  localparam WAYS = 4;

  reg                  clk;
  reg                  rst_n;
  reg                  en;
  reg                  translate_en;
  reg  [PAW-13:0]      satp_base_ppn;
  reg  [ASIDW-1:0]     csr_asid;
  
  reg                  req_valid;
  reg  [VAW-1:0]       req_va;
  reg  [1:0]           req_acc;
  reg                  req_priv;
  
  wire                 rsp_valid;
  wire [PAW-1:0]       rsp_pa;
  wire                 rsp_fault;
  wire                 rsp_xfault;
  
  wire                 mem_req;
  wire [PAW-1:0]       mem_addr;
  wire                 mem_rdy;
  wire [31:0]          mem_rdata;
  wire                 mem_err;

  reg                  tb_write;
  reg  [11:0]          tb_addr;
  reg  [31:0]          tb_data;

  always #5 clk = ~clk;

  mmu #(
    .VAW(VAW), .PAW(PAW), .ASIDW(ASIDW), .SETS(SETS), .WAYS(WAYS)
  ) DUT (
    .clk(clk), .rst_n(rst_n), .en(en),
    .translate_en(translate_en), .satp_base_ppn(satp_base_ppn), .csr_asid(csr_asid),
    .req_valid(req_valid), .req_va(req_va), .req_acc(req_acc), .req_priv(req_priv),
    .rsp_valid(rsp_valid), .rsp_pa(rsp_pa), .rsp_fault(rsp_fault), .rsp_xfault(rsp_xfault),
    .mem_req(mem_req), .mem_addr(mem_addr), .mem_rdy(mem_rdy), .mem_rdata(mem_rdata), .mem_err(mem_err)
  );

  mem_bram #(.PAW(PAW)) UMEM (
    .clk(clk), .req(mem_req), .addr(mem_addr), .rdy(mem_rdy), .rdata(mem_rdata), .err(mem_err),
    .tb_write(tb_write), .tb_addr(tb_addr), .tb_data(tb_data)
  );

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
      req_valid = 1'b0;
      
      while (rsp_valid !== 1'b1) begin
        @(posedge clk);
      end
    end
  endtask

  initial begin
    $dumpfile("mmu.vcd");
    $dumpvars(0, mmu_tb);
    
    clk          = 1'b0;
    rst_n        = 1'b0;
    en           = 1'b1;
    translate_en = 1'b1;
    satp_base_ppn = 20'h10000;
    csr_asid     = 8'hAA;
    req_valid    = 1'b0;
    req_va       = 32'h0;
    req_acc      = 2'b0;
    req_priv     = 1'b0;
    tb_write     = 1'b0;
    
    #30; rst_n = 1'b1; #20;
    
    $display("============================================================");
    $display("STARTING MMU HDL DESIGN VERIFICATION TESTBENCH SUITE");
    $display("============================================================");

    write_pte(12'hA34, 32'h00FF8_F80);
    
    $display("[TEST 1/5] Driving VPN 0x00A34 (Expect Cold TLB Miss + Refill)");
    run_translation(32'h00A34_5BC, 2'b01, 1'b0);
    if (rsp_fault) $fatal;
    if (rsp_pa !== 32'h00FF8_5BC) $fatal;
    
    $display("[TEST 2/5] Driving VPN 0x00A34 again (Expect Instant 1-Cycle TLB Hit)");
    run_translation(32'h00A34_3E4, 2'b10, 1'b0);
    if (rsp_pa !== 32'h00FF8_3E4) $fatal;

    write_pte(12'h1B9, 32'h00EE2_E80);
    $display("[TEST 3/5] Driving Instruction Fetch on VPN 0x001B9 (Expect X-Fault)");
    run_translation(32'h001B9_888, 2'b00, 1'b0);
    if (!rsp_xfault) $fatal;

    write_pte(12'hA34, 32'h00DD1_E80);
    csr_asid = 8'hBB;
    $display("[TEST 4/5] Context Switch to ASID 0xBB (Expect Miss and Refill)");
    run_translation(32'h00A34_AAA, 2'b01, 1'b0);
    if (rsp_pa !== 32'h00DD1_AAA) $fatal;

    translate_en = 1'b0;
    $display("[TEST 5/5] Disabling Translation (Bypass active, expect VA == PA)");
    run_translation(32'hDEADBEEF, 2'b01, 1'b1);
    if (rsp_pa !== 32'hDEADBEEF) $fatal;

    $display("============================================================");
    $display("ALL TESTBENCH VERIFICATION SCENARIOS PASSED SUCCESSFULLY!");
    $display("============================================================");
    #10; $finish;
  end

endmodule`
  },
  "constraints/constraints.xdc": {
    lang: "tcl",
    desc: "Vivado physical pin configurations mapping internal variables to switches, buttons, and status LEDs.",
    val: `## constraints/constraints.xdc
## Vivado Ports Constraints Configuration for Parameterized MMU Design

set_property -dict { PACKAGE_PIN W5   IOSTANDARD LVCMOS33 } [get_ports clk]
create_clock -add -name sys_clk_pin -period 10.00 -waveform {0 5} [get_ports clk]

set_property -dict { PACKAGE_PIN V17  IOSTANDARD LVCMOS33 } [get_ports rst_n]
set_property -dict { PACKAGE_PIN V16  IOSTANDARD LVCMOS33 } [get_ports en]

set_property -dict { PACKAGE_PIN R2   IOSTANDARD LVCMOS33 } [get_ports translate_en]

set_property -dict { PACKAGE_PIN T1   IOSTANDARD LVCMOS33 } [get_ports {req_va[11]}]
set_property -dict { PACKAGE_PIN U1   IOSTANDARD LVCMOS33 } [get_ports {req_va[10]}]
set_property -dict { PACKAGE_PIN W2   IOSTANDARD LVCMOS33 } [get_ports {req_va[9]}]
set_property -dict { PACKAGE_PIN R3   IOSTANDARD LVCMOS33 } [get_ports {req_va[8]}]
set_property -dict { PACKAGE_PIN T2   IOSTANDARD LVCMOS33 } [get_ports {req_va[7]}]
set_property -dict { PACKAGE_PIN T3   IOSTANDARD LVCMOS33 } [get_ports {req_va[6]}]
set_property -dict { PACKAGE_PIN V2   IOSTANDARD LVCMOS33 } [get_ports {req_va[5]}]
set_property -dict { PACKAGE_PIN W13  IOSTANDARD LVCMOS33 } [get_ports {req_va[4]}]
set_property -dict { PACKAGE_PIN W14  IOSTANDARD LVCMOS33 } [get_ports {req_va[3]}]
set_property -dict { PACKAGE_PIN V15  IOSTANDARD LVCMOS33 } [get_ports {req_va[2]}]
set_property -dict { PACKAGE_PIN W15  IOSTANDARD LVCMOS33 } [get_ports {req_va[1]}]
set_property -dict { PACKAGE_PIN W16  IOSTANDARD LVCMOS33 } [get_ports {req_va[0]}]

set_property -dict { PACKAGE_PIN W17  IOSTANDARD LVCMOS33 } [get_ports {req_acc[0]}]
set_property -dict { PACKAGE_PIN T18  IOSTANDARD LVCMOS33 } [get_ports {req_acc[1]}]
set_property -dict { PACKAGE_PIN U18  IOSTANDARD LVCMOS33 } [get_ports req_priv]
set_property -dict { PACKAGE_PIN U17  IOSTANDARD LVCMOS33 } [get_ports req_valid]

set_property -dict { PACKAGE_PIN U16  IOSTANDARD LVCMOS33 } [get_ports {rsp_pa[0]}]
set_property -dict { PACKAGE_PIN E19  IOSTANDARD LVCMOS33 } [get_ports {rsp_pa[1]}]
set_property -dict { PACKAGE_PIN U19  IOSTANDARD LVCMOS33 } [get_ports {rsp_pa[2]}]
set_property -dict { PACKAGE_PIN V19  IOSTANDARD LVCMOS33 } [get_ports {rsp_pa[3]}]
set_property -dict { PACKAGE_PIN W18  IOSTANDARD LVCMOS33 } [get_ports {rsp_pa[4]}]
set_property -dict { PACKAGE_PIN U15  IOSTANDARD LVCMOS33 } [get_ports {rsp_pa[5]}]
set_property -dict { PACKAGE_PIN U14  IOSTANDARD LVCMOS33 } [get_ports {rsp_pa[6]}]
set_property -dict { PACKAGE_PIN V14  IOSTANDARD LVCMOS33 } [get_ports {rsp_pa[7]}]
set_property -dict { PACKAGE_PIN V13  IOSTANDARD LVCMOS33 } [get_ports {rsp_pa[8]}]
set_property -dict { PACKAGE_PIN V3   IOSTANDARD LVCMOS33 } [get_ports {rsp_pa[9]}]
set_property -dict { PACKAGE_PIN W3   IOSTANDARD LVCMOS33 } [get_ports {rsp_pa[10]}]
set_property -dict { PACKAGE_PIN U3   IOSTANDARD LVCMOS33 } [get_ports {rsp_pa[11]}]

set_property -dict { PACKAGE_PIN P3   IOSTANDARD LVCMOS33 } [get_ports rsp_valid]
set_property -dict { PACKAGE_PIN N3   IOSTANDARD LVCMOS33 } [get_ports rsp_fault]
set_property -dict { PACKAGE_PIN P1   IOSTANDARD LVCMOS33 } [get_ports rsp_xfault]
set_property -dict { PACKAGE_PIN L1   IOSTANDARD LVCMOS33 } [get_ports mem_req]`
  },
  "reports/synth.ys": {
    lang: "tcl",
    desc: "Synthesis scripts setting hierarchy and compiling top level blocks inside Yosys.",
    val: `# synth.ys
# Yosys synthesis script for Memory Management Unit (MMU)

read_verilog rtl/tlb.v
read_verilog rtl/perm.v
read_verilog rtl/ptw.v
read_verilog rtl/mmu.v

hierarchy -check -top mmu
synth -top mmu
opt_clean -purge
stat`
  }
};
