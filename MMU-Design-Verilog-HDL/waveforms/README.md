# Simulation Waveform Diagnostics

This directory is the target dump for timing database outputs (`.vcd` or `.fst` files) generated during behavioral HDL testing.

## Inspected Waveform Overview

When opening `waveforms/mmu.vcd` inside **GTKWave** (or other digital logic waveform viewers like ModelSim/EDA Playground), track these key interface and internal signal lines to verify the functional integrity of our pipeline:

### 1. Clock and Core Interface
- `clk`: Reference synchronous clock.
- `rst_n`: Active-low synchronous reset (asserts system flushing).
- `translate_en`: Bypass selector (1: address translation active, 0: physical transparent connection).

### 2. Lookup & Hit Timing
- `vpn[19:0]`: Virtual Page Number incoming on the lookup path.
- `tlb_hit`: Pulse High indicates a cache hit served instantly within **1-cycle**.
- `rsp_pa[31:0]`: Output translated physical address.
- `rsp_valid`: Active high indicating successful translation availability on outputs.

### 3. FSM Walker Signals (Memory Hands)
- `st_state[1:0]` (Under top-level MMU scope):
  - `00` (`S_IDLE`): Stationary waiting state.
  - `01` (`S_HIT`): Normal active translation cycle.
  - `10` (`S_MISS`): TLB miss registered; PTW FSM requested and active.
  - `11` (`S_WAITRF`): Waiting for final synchronous write into TLB registers.
- `mem_req`: PTW memory read strobe requesting bus cycles.
- `mem_addr[31:0]`: Calculated physical address of the targeted Page Table Entry (PTE).
- `ptw_rf_valid`: Signal indicating a successful PTE fetch has completed, prompting TLB write refill.

### 4. Privilege Security Verification
- `csr_priv`: Active CPU privilege mode (0: User Domain, 1: Supervisor/Kernel).
- `rsp_fault`: Blocked address lookup flag raised on access violations. 
- `pfault`: Page/Invalid Access fault (caused by empty translations or page unmapped).
- `xfault`: Execute Protection fault (caused by launching instruction fetches on non-X execution boundaries).
