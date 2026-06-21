#!/usr/bin/env bash
# ==============================================================================
# Verilog Simulation Automation Script for MMU Repository
# Tool Requirements: Icarus Verilog (iverilog) & VVP Run-Time Engine
# ==============================================================================

set -euo pipefail

# Find root directory (where script is stored)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(dirname "${SCRIPT_DIR}")"

SIM_EXE="${SCRIPT_DIR}/mmu_simulator"
WAVE_FILE="${ROOT_DIR}/waveforms/mmu.vcd"

echo "============================================================"
echo "          [MMU VERILOG SIMULATION WORKFLOW]"
echo "============================================================"

# Check if iverilog is installed
if ! command -v iverilog &> /dev/null; then
    echo "[-] Error: 'iverilog' (Icarus Verilog compiler) was not found in PATH."
    echo "    Please install it using your package manager:"
    echo "    - Ubuntu/Debian: sudo apt-get install iverilog"
    echo "    - macOS: brew install icarus-verilog"
    echo "    - Windows: Install via MSYS2 or download from bleyer.org"
    exit 1
fi

# Check if vvp is installed
if ! command -v vvp &> /dev/null; then
    echo "[-] Error: 'vvp' (Icarus Verilog runtime runner) was not found in PATH."
    exit 1
fi

echo "[+] Step 1: Compiling front-end RTL and self-checking testbench..."
cd "${ROOT_DIR}"

iverilog -g2012 \
    -o "${SIM_EXE}" \
    rtl/tlb.v \
    rtl/perm.v \
    rtl/ptw.v \
    rtl/mmu.v \
    tb/mem_bram.v \
    tb/mmu_tb.v

echo "[+] Compilation successful!"
echo "[+] Step 2: Running simulation with vvp engine..."
echo "[+] Output waveforms will dump to: waveforms/mmu.vcd"

# Run simulation
vvp "${SIM_EXE}"

echo "============================================================"
echo "[+] SIMULATION SUCCESSFULLY COMPLETED"
echo "[+] To view waveforms, run: gtkwave waveforms/mmu.vcd"
echo "============================================================"
