# 🚀 Parameterized Memory Management Unit (MMU) Design in Verilog HDL

An industry-grade, parameterizable, RISC-style **Memory Management Unit (MMU)** designed in synthesizable **Verilog HDL**. This repository showcases a comprehensive, simulation-ready front-end hardware design featuring a **4-way set-associative translation lookaside buffer (TLB)** with low-overhead **tree-PLRU eviction**, an automatic **hardware page-table walker (PTW)** matching synchronous SRAM interfaces, and an active combinational **privilege permission check module** supporting granular user/kernel boundaries.

---

## 🎨 System Architecture Overview

Below is the high-level microarchitectural block diagram of the synthesized MMU, mapping the concurrent lookup flows, the walker state transitions, and translation pipelines:

![MMU Architecture Block Diagram](images/mmu_architecture_diagram.jpg)

---

## 📂 Repository Directory Layout

The codebase utilizes an industry-standard directory layout, dividing concerns from synthesizable RTL to constraint mapping and automated regression suites:

| Directory Path | Role & Purpose | Active Contents / Artifacts |
| :--- | :--- | :--- |
| 📁 `rtl/` | **Synthesizable Core HDL** | Contains modular Verilog modules for translation cache (`tlb.v`), active protection matrix (`perm.v`), FSM memory negotiator (`ptw.v`), and the top system wrapper (`mmu.v`). |
| 📁 `tb/` | **Verification Testbenches** | Contains the automated self-checking test suite (`mmu_tb.v`) and an on-chip BRAM simulator (`mem_bram.v`) acting as main memory during table walks. |
| 📁 `constraints/`| **FPGA Physical Constraints** | Holds physical pin maps and timing constraints (`constraints.xdc`) for deploying onto physical Xilinx Artix-7/Nexys developer boards. |
| 📁 `simulation/` | **Simulation Automation** | Contains command-line bash drivers (`run_simulation.sh`) to quickly compile, execute, and verify the design in headless shells. |
| 📁 `waveforms/` | **Timing Database Dumps** | Houses waveform traces (`mmu.vcd`) designed for signal tracking and timing inspections inside GTKWave (configured as a local git-ignored sandbox). |
| 📁 `reports/` | **Synthesis Automation** | Contains Yosys compilation scripts (`synth.ys`) used to estimate gate counts, logical cells, and standard cell mappings. |
| 📁 `images/` | **Visual Design Resources** | Keeps schematics, behavioral wave captures, and high-fidelity project diagrams for display in the documentation. |
| 📁 `docs/` | **Microarchitectural Guides**| Full specifications detailing mathematical Tree-LRU updates, FSM flows, and transaction exception priority lists (`architecture.md`). |

---

## ⚡ Functional Specifications & PTE format

This design abstracts raw physical DRAM behind custom virtual layouts employing standard $4\text{ KB}$ mapping domains:
- **Virtual Address (32-bit)**: Partitioned into a **20-bit** Virtual Page Number (`VPN = VA[31:12]`) and a **12-bit** Page Offset (`Offset = VA[11:0]`).
- **Physical Address (32-bit)**: Formed by joining the translated **20-bit** Physical Page Number (`PPN = PA[31:12]`) retrieved from cache storage, with the unmodified **12-bit** Page Offset.

### 📝 Page Table Entry (PTE) Format (32-bit Word)

The automated hardware Page-Table Walker retrieves 32-bit descriptor words matching the following register specification:

| Bits | Label | Definition | Action on Access Failure |
| :--- | :---: | :--- | :--- |
| **[31:12]** | `PPN` | **Physical Page Number** (20 bits) | Direct target physical base address boundary. |
| **[11]** | `V` | **Valid Page Flag** | Raises instantaneous **Address Fault** (`pfault = 1`) matches dead/empty pages. |
| **[10]** | `R` | **Read Access Allowed** | Raises high **Permission Violation Fault** on core load instructions. |
| **[9]** | `W` | **Write Access Allowed** | Raises **Perm Fault** on core store instruction targets. |
| **[8]** | `X` | **Fetch Execute Allowed**| Raises **Instruction Execution Fault** (`xfault = 1`) on unauthorized code fetches. |
| **[7]** | `U` | **User Mode Allowed** | Active high. Accessing `U=0` while `csr_priv=0` (User Mode) triggers **Privilege Leak Fault**. |
| **[6:0]** | `RSV` | **Reserved Bits** | Left at zero (suitable for dirty/access tracking on advanced OS layers). |

---

## 🛠️ Simulation & Timing Waveforms

We provide complete automation to verify timing waveforms at picosecond scales.

### 🏃 Running Simulations

Generate binary simulators, seed memory contexts, and output Value Change Dump (VCD) waveforms using our simulation shell:

```bash
# Provide permissions and execute verification
chmod +x simulation/run_simulation.sh
./simulation/run_simulation.sh
```

### 🔍 Viewing Timing WAVE Diagnostics

Launch `gtkwave` on the produced trace file:
```bash
gtkwave waveforms/mmu.vcd
```

Below is an annotated capture illustrating the MMU's behavior during a translation lookup hit and an automatic Page-Table Walker memory-handshake refill transaction:

![GTKWave Simulation Waveforms](images/mmu_simulation_waveforms.jpg)

#### Timing Trace Breakdown:
1. **Translation Hit (1-Cycle Lookup)**: When the virtual lookup is issued (`vpn` active) and the matching page exists inside the set (i.e., corresponding valid bits indicate a tag match matches the active `csr_asid`), `tlb_hit` asserts combinational on the same clock cycle, writing the targeted physical translation `rsp_pa` with zero delay.
2. **Translation Miss (PTW State Shift)**: When a lookup misses (`tlb_hit = 0` and translation is enabled), the top controller shifts `st_state` to `S_MISS`. It triggers `mem_req` to launch physical SRAM bus read cycles directed at the precalculated memory address (`mem_addr = csr_satp + vpn * 4`).
3. **Synchronous Refill**: When memory asserts `mem_ready` returning the 32-bit descriptor word, the PTW pulses `ptw_rf_valid`, driving a set write into the TLB using the computed Tree-PLRU index victim. The state transitions to `S_HIT` to output stable matching lines.

---

## 🧱 Synthesis & Portability Performance

This implementation is written in IEEE 1364-2005 standard synthesizable Verilog, allowing seamless portability across different toolchains.

### 1. Gate-Level Yosys Synthesis
Estimate logic cells, flip-flops, and gates footprint on open-source toolchains:
```bash
yosys -s reports/synth.ys
```

### 2. Physical FPGA Implementation (Xilinx Vivado)
1. Launch **Xilinx Vivado** and create an RTL Project.
2. Add all source files inside standard `rtl/` and `tb/` folders.
3. Import board physical boundaries in `constraints/constraints.xdc` (maps LED arrays, buttons, and switches).
4. Run **Synthesis** and check Timing Constraint margins. Generate the **Bitstream** to deploy onto real Artix-7 silicon boards!

---

## 🎓 Author Portfolio Highlights

This project demonstrates several advanced hardware engineering practices, suitable for academic review or VLSI portfolio showcases:
- **Low-Overhead Tree-PLRU Cache Replacement**: Implements a binary decision tree reducing bookkeeping state variables from $24\text{ bits}$ to merely $3\text{ bits}$ per set compared to true LRU, greatly lowering physical gate areas.
- **ASID Context Caching**: Tracks independent processes using an 8-bit Address Space ID, preventing costly TLB flushes on task switches.
- **Clocked Power Gating Features**: Implements clock-enable (`en`) interfaces on FSM blocks to freeze dynamic toggle leakage while idle.
