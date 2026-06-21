# Parameterized Memory Management Unit (MMU) Design in Verilog HDL

An industry-grade, parameterizable, RISC-style Memory Management Unit (MMU) designed in Verilog HDL. This repository provides a complete synthesis-ready front-end RTL implementation featuring a 4-way set-associative translation lookaside buffer (TLB) with tree-PLRU eviction, a hardware page-table walker (PTW) for automated cache refilling (SRAM-like memory bus interface), and an active privilege permission check module (supporting R/W/X page attributes and User vs. Supervisor domains).

Designed for students, hardware designers, and computer engineers to serve as an outstanding course artifact or VLSI portfolio piece on GitHub.

---

## 1. Project Architecture & Concepts

### What is a Memory Management Unit (MMU)?
The **Memory Management Unit (MMU)** is a critical processor hardware block that abstracts physical system memory behind virtual addresses. It translates **Virtual Addresses (VA)** issued by executing code into **Physical Addresses (PA)** addressing real silicon storage (SRAM, DRAM, or Flash).

### Problem Solved
1. **Memory Protection / Domain Isolation**: Prevents unauthorized User programs from corrupting Supervisor (OS kernel) memory space, enforcing security domains and boundaries.
2. **Virtual Memory Abstraction**: Simplifies compiler designs and memory allocations. Every user process can see a flat contiguous virtual memory space, even if physical frames are scattered or dynamically mapped in hardware.
3. **Paging Efficiency**: Supports fixed-size pages (default 4 KB) to eliminate physical memory.

### Address Translation Flow
```
    Virtual Address (VA) Input (32-bit)
         |
         v
    +----------------------------------+
    |   Virtual Page Number (VPN)      | Page Offset (12 bits)
    |          (Bits 31:12)            |     (Bits 11:0)
    +----------------------------------+          |
         |                                        |
         +------------------+                     |
         v                  v                     |
   +-----------+      +-----------+               |
   | TLB Hit   |      | TLB Miss  |               |
   +-----------+      +-----------+               |
         |                  |                     |
         |                  v                     |
         |            +-----------+               |
         |            | PTW Walk  |               |
         |            | (Fetch)   |               |
         |            +-----------+               |
         |                  |                     |
         |                  v                     |
         |            +-----------+               |
         |            | Refill    |               |
         |            | TLB Array |               |
         |            +-----------+               |
         |                  |                     |
         +--------+---------+                     |
                  |                               |
                  v                               |
         +-----------------+                      |
         | Permission Check|                      |
         | (R /W /X /U /V) |                      |
         +-----------------+                      |
                  |                               |
        +---------+---------+                     |
        |                   |                     |
        v                   v                     |
    [Fault Raised]    [Access Allowed]            |
  (Page/Exec Fault)         |                     |
                            v                     v
                      +-----------+---------------+
                      | PPN Base  | Offset [11:0] | --> Physical Address
                      +-----------+---------------+
```

---

## 2. Specifications & Formats

### Virtual Address Format (32-bit)
*   **VPN [31:12]** (20 bits): Virtual Page Number, used to query the translation lookaside cache or compute the page-table read index during walker refilling.
*   **Offset [11:0]** (12 bits): Offset indexing individual bytes within the 4 KB page frame. Unmodified during translation.

### Physical Address Format (32-bit)
*   **PPN [31:12]** (20 bits): Physical Page Number, retrieved from the matching hit entry of the TLB or retrieved by the Page-Table Walker from the page tables.
*   **Offset [11:0]** (12 bits): Direct transparent bypass mapping of Virtual Offset.

### Page Table Entry (PTE) Format (32-bit Word)
The MMU Page-Table Walker reads 32-bit page-table entries structured as follows:

| Bit Range | Field Name | Purpose |
| :--- | :--- | :--- |
| **32:12** | PPN | Physical Page Number (20 bits mapping to physical frame) |
| **11** | V (Valid) | 1: Page mapping is active, 0: Page Fault triggered on access |
| **10** | R (Read) | 1: Page can be read, 0: Read fault raised |
| **9** | W (Write) | 1: Page can be written, 0: Write fault raised |
| **8** | X (Execute) | 1: Instructions can be fetched from page, 0: Execute fault raised |
| **7** | U (User) | 1: User mode access allowed, 0: Supervisor-only page |
| **6:0** | Reserved | Reserved space for dirty/access metadata (default 0) |

---

## 3. Tech Stack & Requirements

This project is parameterizable and simulation-ready, supporting multiple toolchains:
*   **RTL Language**: Verilog (IEEE 1364-2005 Compliant standard)
*   **Verification Tooling**: Icarus Verilog (`iverilog`) or Verilator
*   **Waveform Viewer**: GTKWave
*   **Synthesis Compiler**: Yosys (Logical gate estimations)
*   **Hardware Implementation**: Xilinx Vivado (Artix-7 synthesis/implementation target)

---

## 4. Repository Structure

```
MMU-Design-Verilog-HDL/
├── rtl/
│   ├── tlb.v             # 4-Way Set-Associative TLB with tree-PLRU Cache logic
│   ├── perm.v            # Combinational User/Supervisor, R/W/X permission check
│   ├── ptw.v             # Hardware FSM Page-Table Walker (automatic miss fetches)
│   └── mmu.v             # Top-Level module integrating TLB, PTW, and Checker
├── tb/
│   ├── mem_bram.v        # Single-cycle Block RAM simulating outer Page Tables
│   └── mmu_tb.v          # Self-checking Testbench verifying hits, refilling, fault conditions
├── constraints/
│   └── constraints.xdc   # Physical FPGA pins layout map (switches, buttons, and status LEDs)
├── reports/
│   └── synth.ys          # Synthesis automation script for Yosys compilers
└── README.md             # High-level architecture and simulation playbook
```

---

## 5. Walkthrough: Running Simulations

### Option A: Icarus Verilog command line (Quick local setup)
Compile the RTL source modules along with testbench dependencies:
```bash
# Compile
iverilog -g2012 -o mmu_simulator \
  rtl/tlb.v rtl/perm.v rtl/ptw.v rtl/mmu.v \
  tb/mem_bram.v tb/mmu_tb.v

# Execute Simulation
vvp mmu_simulator
```

Upon running, you should see the system output confirming verification testpasses on hits, refills, write faults, ASID separation context switches, and bypass checks.

### Option B: GTKWave Waveform Inspection
Launch GTKWave to analyze timing waveforms:
```bash
gtkwave mmu.vcd
```

#### Expected Key Waveform Transits:
*   `tlb_hit`: Spikes High combinational on lookup cycles if requested `{vpn, csr_asid}` tags exists.
*   `st` (MMU FSM): Shifts `S_IDLE` (00) -> `S_MISS` (10) -> `S_WAITRF` (11) on cache faults.
*   `mem_req`: PTW asserts High to grab translation words from SRAM bus on cache misses.
*   `ptw_rf_valid`: Pulses for 1 clock cycle to signal completion of PTW load, triggering a sequential write to the TLB storage registers, shifting state machine to `S_HIT` in subsequent step.
*   `rsp_pa`: Outputs valid mapped physical address.
*   `rsp_fault`: Rises instantly if active user read/write access violates permission flags.

---

## 6. Yosys logical gate Synthesis

To calculate logical footprints (such as logical cells, gates, registers, and timing paths), execute:
```bash
yosys -s reports/synth.ys
```

Review outputs under the generated statistics log including numbers of registers, logical multiplexers, and logic arrays mapping to FPGA Block-RAM structures.

---

## 7. FPGA Hardware Synthesis

To deploy onto board hardware like the **Xilinx Artix-7** (e.g. Basys 3 or Nexys A7):
1. Create a workspace in **Xilinx Vivado**.
2. Add all Verilog files in `rtl/` and `tb/` to your source library.
3. Import the constraints mapping `constraints/constraints.xdc`.
4. Click **Run Synthesis** and **Run Implementation** to check setup delays and pin maps.
5. Generate the Bitstream, configure active switches, and click button triggers to output translated physical boundaries on target board LEDs!

---

## 8. Portfolio Optimization Tips
*   **Embed Waveform Images**: Commit screenshots of GTKWave outputs proving functional walker state transits.
*   **Document PPA Metrics**: In your synthesis results, list cell usage (LUTs, Flip-Flops, BRAMs) for academic review.
*   **ASID Context Separation**: Explain ASID caching during hardware engineering interviews as this is a highly optimized platform feature.

---

## 9. Learning Outcomes
By exploring this RTL workspace, you will master:
1. **Cache Design & Tag Matching**: Set-associative index mapping, tag validation, and low-latency cache reading.
2. **Eviction Algorithms**: Implementation of tree-based PLRU algorithms in synthesizable RTL.
3. **Pipelining & State Control**: FSM control of multi-cycle, clock-gated hardware walker routines.
4. **Privileged Domain Security**: Structural enforcement of User/Supervisor boundary mappings as integrated in global CPU cores.
