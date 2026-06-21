# Microarchitectural Specification: Parameterized MMU

## 1. System Overview

This Memory Management Unit (MMU) is designed to abstract a flat physical 32-bit physical address map behind a 32-bit virtual layout using standard 4 KB page frames. It coordinates high-speed lookup caching (Translation Lookaside Buffer), combinational boundary security enforcement (Permission Checker), and automatic memory-refill state logic (Page-Table Walker) as a single high-performance pipeline front-end.

---

## 2. Translation Lookaside Buffer (TLB)

The TLB acts as a high-speed hardware cache hosting localized translation properties.

```
       Virtual Page Number (VPN) Input Index
                      |
                      v
        +-------------+-------------+
        v                           v
   Index Bits [3:0]           Tag Bits [19:4]
        |                           |
        v                           v
  [16 Sets Array]             [4 Tag Comparators]
        |                           |
        +-------------[Set Index]---+
                      |
                      v
      +---------------+---------------+---------------+---------------+
      | Way 0 Entry   | Way 1 Entry   | Way 2 Entry   | Way 3 Entry   |
      +---------------+---------------+---------------+---------------+
      v               v               v               v
    Valid?          Valid?          Valid?          Valid?
    Tag==Tag?       Tag==Tag?       Tag==Tag?       Tag==Tag?
    ASID==ASID?     ASID==ASID?     ASID==ASID?     ASID==ASID?
      |               |               |               |
      v               v               v               v
   [Hit 0]         [Hit 1]         [Hit 2]         [Hit 3]
      |               |               |               |
      +---------------+-------+-------+---------------+
                              |
                              v (OR gates logic)
                       [TLB Hit Output]
```

### 2.1 Set-Associative Caching Configuration
- **Virtual Page Space**: 4 KB frames require 12 offset bits [11:0], leaving a 20-bit VPN `VA[31:12]`.
- **Set Sub-index**: By default, `SETS = 16`. This requires $log_2(16) = 4$ index bits (`idx = vpn[3:0]`).
- **Ways configuration**: `WAYS = 4`. Each indexed set maps 4 independent storage registers alongside tag matchers to minimize conflict misses.
- **Tag Size**: $20 - 4 = 16$ bits (`tag = vpn[19:4]`).
- **Concurrent Hit checks**: On lookup, tag bounds are checked concurrently across all 4 ways in the indexed set.

---

## 3. Tree-PLRU Eviction Mechanism

To choose which cache block to replace on a page miss, this design implements a tree-based **Pseudo-Least Recently Used (PLRU)** policy.

### 3.1 PLRU Tree Topology (4-Way Cache)

A 3-bit register tracks access directions for each of the 16 sets:

```
                  [ plru_bits[0] ]  <-- Root Decision
                    /          \
                   /            \
        [ plru_bits[1] ]    [ plru_bits[2] ]
           /        \          /        \
          /          \        /          \
        Way 0      Way 1    Way 2      Way 3
```

- **Root Indicator (`plru_bits[0]`)**: Points Left/West (`0`) if Way 2/3 was most recently accessed, or Right/East (`1`) if Way 0/1 was most recently accessed.
- **Left Child Indicator (`plru_bits[1]`)**: Points Left (`0`) if Way 1 was more recently accessed than Way 0.
- **Right Child Indicator (`plru_bits[2]`)**: Points Left (`0`) if Way 3 was more recently accessed than Way 2.

### 3.2 Update Rules (On Hit or Write Refill)
When an entry is accessed (Hit or Written on way `W`):
- If `W == Way 0`: Set `plru_bits[0] = 1`, `plru_bits[1] = 1`.
- If `W == Way 1`: Set `plru_bits[0] = 1`, `plru_bits[1] = 0`.
- If `W == Way 2`: Set `plru_bits[0] = 0`, `plru_bits[2] = 1`.
- If `W == Way 3`: Set `plru_bits[0] = 0`, `plru_bits[2] = 0`.

### 3.3 Victim Eviction Selection
On a cache miss, the victim way is selected as follows:
- If `plru_bits[0] == 0`: 
    - If `plru_bits[1] == 0`: Evict **Way 0**
    - If `plru_bits[1] == 1`: Evict **Way 1**
- If `plru_bits[0] == 1`: 
    - If `plru_bits[2] == 0`: Evict **Way 2**
    - If `plru_bits[2] == 1`: Evict **Way 3**

This achieves a near-perfect LRU distribution utilizing only **3 registers per set** (reduction from 24 states required by exact LRU).

---

## 4. Hardware Page-Table Walker (PTW)

When the TLB reports `tlb_hit = 0`, the Hardware Page-Table Walker FSM activates to perform a search over physical memory using a simple, high-speed single-cycle bus handshake.

```
       +-----------------------+
       |        S_IDLE         | <=================+ (Reset/Done)
       +-----------------------+                   |
                   |                               |
                   | TLB Miss & translate_en       |
                   v                               |
       +-----------------------+                   |
       |        S_START        |                   |
       +-----------------------+                   |
                   |                               |
                   | Set mem_req = 1               |
                   v                               |
       +-----------------------+                   |
       |        S_MEM_RD       |                   |
       +-----------------------+                   |
                   |                               |
                   | mem_ready == 1                |
                   v                               |
       +-----------------------+                   |
       |       S_REFILL        | ------------------+
       +-----------------------+ 
```

- **Calculated Memory Address**: In our flat single-level table model, the table is linear based on a Page Table Base pointer `csr_satp`. The target physical entry address is:
  $$\text{mem\_addr} = \text{csr\_satp} + (\text{vpn} \times 4)$$
  *(This indexes entry words containing 32-bit descriptors).*
- **Refill complete**: Once memory returns `mem_ready = 1` and `mem_rdata` values, the Walker asserts `ptw_rf_valid` for exactly **1 cycle** to trigger a register write on the target set and selected PLRU victim, updating the cache index synchronously on the next clock edge.

---

## 5. Combinational Permission Checker

This module enforces access permissions. It compares transaction qualifiers issued by the processor core against retrieved page parameters:

```
Processor Core Inputs                Page Entry Properties (from TLB)
- req_read / req_write / req_exec     - perm_r / perm_w / perm_x
- csr_priv (User vs. Supervisor)      - perm_u (User mode page)
- Page Valid bit (valid)
              |                                 |
              v                                 v
      +-------------------------------------------------+
      |        Combinational Permission Matrix          |
      +-------------------------------------------------+
              |                                 |
              v (Allow)                         v (Fault Raise)
      [rsp_pa = Out PPN + Offset]       [rsp_fault = 1]
                                        [pfault = 1 / xfault = 1]
```

### 5.1 Permission Fault Matrix

| Fault Trigger | Condition Code Formula | Description / Remediation |
| :--- | :--- | :--- |
| **Invalid Fault (`pfault`)** | `!valid` | The page is not unmapped/unallocated in memory. |
| **Read Violation (`pfault`)** | `req_read && !perm_r` | An instruction attempted to read data from a write-only or unreadable page. |
| **Write Violation (`pfault`)** | `req_write && !perm_w` | An instruction attempted a store to a read-only page. |
| **Execution Blocked (`xfault`)** | `req_exec && !perm_x` | An instruction fetch launched on a non-executable page (e.g. Stack Protection / W^X rules). |
| **Supervisor Leak (`pfault`)**| `(!csr_priv && !perm_u)` | A User transaction attempted to access a kernel-protected Page (where `perm_u = 0`). |
