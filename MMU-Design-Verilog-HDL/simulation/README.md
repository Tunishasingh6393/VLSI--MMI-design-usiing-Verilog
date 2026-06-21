# Verilog Simulation Subsystem

This directory contains automation files and specifications for validating and running behavioral testbenches on the MMU.

## Verification Automation

You can run automated tests using the script in this directory:

### Run simulation

```bash
chmod +x simulation/run_simulation.sh
./simulation/run_simulation.sh
```

## How It Works

1. **Compilation**: The script invokes `iverilog` with `-g2012` enabled (enabling robust SystemVerilog/modern-Verilog arrays support).
2. **Behavioral Testing**: Runs `tb/mmu_tb.v`, which applies mock processor transaction streams into the MMU.
3. **PTE Setup**: Instantiates `tb/mem_bram.v` pre-seeded with custom page tables containing valid/invalid and user/supervisor permission descriptors.
4. **Waveform Logging**: Generates the timing database dump (`waveforms/mmu.vcd`) to capture raw signal transactions.
