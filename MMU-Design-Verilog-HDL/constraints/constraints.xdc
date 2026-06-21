## constraints/constraints.xdc
## Vivado Ports Constraints Configuration for Parameterized MMU Design
## Configured for Xilinx Artix-7 FPGA (e.g., Basys 3 or Nexys A7 boards)

# Clock Signal (100 MHz oscillator)
set_property -dict { PACKAGE_PIN W5   IOSTANDARD LVCMOS33 } [get_ports clk]
create_clock -add -name sys_clk_pin -period 10.00 -waveform {0 5} [get_ports clk]

# Global Chip Gating and Reset Buttons
set_property -dict { PACKAGE_PIN V17  IOSTANDARD LVCMOS33 } [get_ports rst_n]
set_property -dict { PACKAGE_PIN V16  IOSTANDARD LVCMOS33 } [get_ports en]

# CSR Configurations mapped to Board Slide Switches
# translation_en is Switch 15
set_property -dict { PACKAGE_PIN R2   IOSTANDARD LVCMOS33 } [get_ports translate_en]

# CPU Side inputs mapped to Board Switches [14:0] for multiplexed validation
# Switches [11:0] represent subset Virtual Page Address / Offset or direct indices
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

# Switches [13:12] map Access type validation: acc_load, acc_store, acc_ifetch
set_property -dict { PACKAGE_PIN W17  IOSTANDARD LVCMOS33 } [get_ports {req_acc[0]}]
set_property -dict { PACKAGE_PIN T18  IOSTANDARD LVCMOS33 } [get_ports {req_acc[1]}]

# Switch 14 maps req_priv (0: User access, 1: Supervisor)
set_property -dict { PACKAGE_PIN U18  IOSTANDARD LVCMOS33 } [get_ports req_priv]

# Trigger Button (Center Button) represents req_valid to register request
set_property -dict { PACKAGE_PIN U17  IOSTANDARD LVCMOS33 } [get_ports req_valid]

# LEDs denote Outputs
# LED 0-11 map Physical Address bitsPA[11:0]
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

# LED 12 represents rsp_valid flag
set_property -dict { PACKAGE_PIN P3   IOSTANDARD LVCMOS33 } [get_ports rsp_valid]

# LED 13 represents rsp_fault flag (Page access permission violation)
set_property -dict { PACKAGE_PIN N3   IOSTANDARD LVCMOS33 } [get_ports rsp_fault]

# LED 14 represents rsp_xfault flag (Instruction execute violation)
set_property -dict { PACKAGE_PIN P1   IOSTANDARD LVCMOS33 } [get_ports rsp_xfault]

# LED 15 represents memory fault / bus fault flag from walker
set_property -dict { PACKAGE_PIN L1   IOSTANDARD LVCMOS33 } [get_ports mem_req]
