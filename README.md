# RV32I Processor Project

This five-stage SystemVerilog processor has passed baseline datapath verification (Phase 0) and pipeline hazard testing (Phase 1). All nine test programs matched the Python reference model.

| Phase | Changes |
|---|---|
| 0 | Added a hazard-free assembly program to verify the original datapath. |
| 1 | Implemented operand forwarding and load-use stalls in [hazard_unit.sv](rtl/hazard_unit.sv), updated source decoding in [id_stage.sv](rtl/id_stage.sv), and added seven [directed tests](tb/programs). |

Branch prediction and exceptions (Phase 2) and the memory hierarchy (Phase 3) are planned.

## Verification results

### Phase 0

Run `make test PROGRAM=tb/programs/phase0_basic.s` on the original RTL. The 20-instruction baseline passed with Verilator 5.032. All 10 register-write and store records matched the reference model. The program stored 0x100b at address 0x20, loaded it into x8 and produced 0x100e in x9. EBREAK reached writeback after 23 testbench cycles.

[Load at PC 0x38 passing through all five stages](docs/results/phase0-load.png)

### Phase 1

The hazard unit forwards EX/MEM or MEM/WB results to either EX operand. EX/MEM has priority when both stages write the same register. Decode masks unused register fields so an immediate cannot trigger a stall. A true load-use dependency holds IF and ID and inserts one EX bubble. Writes to x0 cannot trigger forwarding or stalls.

Run the nine tests from the repository root with GNU Make, Python 3, Verilator 5 and a C++ compiler.

```sh
for test in tb/programs/phase0_basic.s tb/programs/sample_hazards.s tb/programs/haz_*.s; do
    make test PROGRAM="$test" || exit 1
done
```

All nine programs reached EBREAK and matched the golden trace on Verilator 5.032. The stall counts below were checked from the waveforms. The supplied sample failed before Phase 1, producing x5 = 0, and passed afterward with x5 = 30 and x6 = 25.

| Program | Checked behavior | Stall cycles |
|---|---|---:|
| phase0_basic | Original baseline still passes in 23 cycles | 0 |
| sample_hazards | Mixed dependencies and one load-use bubble | 1 |
| haz_exmem | Both ALU operands forwarded from EX/MEM, x2 = 34 | 0 |
| haz_memwb | Simultaneous MEM/WB and EX/MEM sources, x3 = 18 | 0 |
| haz_priority | Newest write selected for both operands, x2 = 22 | 0 |
| haz_x0 | Writes to x0 ignored, x2 = 0 and x3 = 7 | 0 |
| haz_load_use | Loaded value forwarded after one bubble, x5 = 46 | 1 |
| haz_store | Load-to-store dependency, x3 reads back 19 | 1 |
| haz_immediate | Immediate bits match the load destination, x3 = 5 | 0 |

[Forwarding selections and stall signals from the sample run](docs/results/phase1-hazards.png)

## Project resources

- [Course starter repository and setup guide](https://github.com/helmenier-cufe-fa26/eecg341-rv32i-core)
- [Report template](docs/report_template.md)
- [Verilator testbench](tb/tb_core.sv) and [reference model](sw/golden_model.py)
