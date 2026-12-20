# RV32I Processor Project

This five-stage SystemVerilog processor uses a Python reference model to verify architectural register writes and stores.

## RV32I Lab

Run `python3 Simulator/lab.py` from the repository root with Python 3.10+
or double-click **Open RV32I Lab.cmd** on Windows with Python on PATH.
Open [the local viewer](http://127.0.0.1:8732/) and keep the terminal open.
Press Ctrl+C in the terminal to stop the server.

**Original results** replays the [recorded data](Results/README.md) for
30 programs across five configurations without a compiler or external packages.
Choose a test and step through the pipeline. The viewer starts at a relevant
event. Move the slider to cycle 1 to start from the beginning. Signals are
sampled immediately before each rising edge. Registers and stored words show
the state after that edge. The write log records stores at WB. The metrics
cover the full run. Compare modes shows the same program under each setup.

The library groups tests by teaching phase. All five configurations replay the
final Phase 3 RTL. Earlier milestone logs are in the verification notebook.
The GUI reads the original assembly snapshot and VCDs from Results/evidence.zip.

**Run test** and **Run all** require a current Verilator binary. Run
`make build` first. The viewer uses the newest build in obj_dir or obj_local,
assembles a temporary copy of the requested source, checks the result with
the Python model and saves the latest successful run separately in Results/GUI.
Switch back to Original results to compare against the archived data.

## Implementation

| Phase | Changes |
|---|---|
| 0 | Added a hazard-free assembly program to verify the original datapath. |
| 1 | Implemented operand forwarding and load-use stalls in [hazard_unit.sv](rtl/hazard_unit.sv), updated source decoding in [id_stage.sv](rtl/id_stage.sv), and added seven [directed tests](tb/programs). |
| 2 | Added six conditional branches, precise traps, a two-bit BHT and a tagged BTB. |
| 3 | Integrated the data cache, TLB and page walker. |

See the [phase reports and measurements](Results/README.md) for detailed verification evidence.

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

### Phase 2

EX compares forwarded operands for all six conditional branches. A wrong next PC
flushes IF/ID and ID/EX. ECALL, illegal encodings and misaligned data accesses
redirect to 0x100 without entering MEM. Older instructions drain normally.
Dynamic prediction uses 64 tagged BTB entries and two-bit saturating counters.
Use +static for sequential prediction. Jumps resolve separately.

Build with Verilator 5 and run from the repository root (Python 3.10+).

```sh
make build
python3 sw/regress.py --out ../phase2 --modes static dynamic
```

All 23 Phase 2 programs passed in both modes on Verilator 5.034. Each run
checks EBREAK PC, write/store order, retirement, branch and trap counts.
CPI uses testbench cycles and all valid WB entries including EBREAK.
Miss rate counts incorrect next PCs among conditional branches only.

| Program | Retired | Static cycles / CPI / misses | Dynamic cycles / CPI / misses |
|---|---:|---|---|
| sample_branch | 20 | 31 / 1.55 / 4 of 5 | 27 / 1.35 / 2 of 5 |
| br_pattern | 146 | 243 / 1.6644 / 47 of 64 | 217 / 1.4863 / 34 of 64 |

### Phase 3

The default simulation enables dynamic prediction, a 256-byte direct-mapped
write-through, write-allocate data cache and a four-entry FIFO data TLB.
The data memory covers 0x0000 through 0x3fff. Each cache miss reads four
words in four cycles. Each TLB miss reads one of 16 page table entries
and installs it in two cycles. The 1 KiB page offset is preserved. All
pages are read/write and mapped by VPN XOR 5. Instruction fetch stays ideal.

```sh
make build
python3 sw/regress.py --out ../phase3
make test PROGRAM=tb/programs/mem_partial.s
```

The suite runs 30 programs in five configurations (150 passes on Verilator
5.034). Each run starts cold. The CSV records cycles, CPI, branch results,
memory waits and hit rates. Disabled or unused structures have blank rates.
The runner compares memory counts against a separate model of the executed
address stream. Use +no_cache and +no_tlb on the simulator to reproduce
ideal data memory. In Phase 2 mode names without a memory suffix disable both.

| Pattern | Ideal CPI | Cache hit | TLB hit | Full CPI |
|---|---:|---:|---:|---:|
| Temporal | 1.2323 | 96.875% | 96.875% | 1.2929 |
| Spatial | 1.2323 | 87.5% | 96.875% | 1.4141 |
| Set conflicts | 1.2323 | 50% | 87.5% | 1.9596 |
| Page stride | 1.2323 | 50% | 50% | 2.2020 |

All four loops retire 99 instructions and issue 32 data requests. The
baseline has zero wait states, so each cache or translation miss adds cycles.

### Bonus verification

Run `make bonus` to build a separate Verilator simulator with assertions and
coverage enabled. All 150 runs passed 15 pipeline assertions and exercised
31 of 31 named functional coverage points. See the [bonus report](Results/Bonus/Report.md)
for the negative control, per-test counts and coverage scope.

## Project resources

- [Course starter repository and setup guide](https://github.com/helmenier-cufe-fa26/eecg341-rv32i-core)
- [Report template](docs/report_template.md)
- [Verilator testbench](tb/tb_core.sv) and [reference model](sw/golden_model.py)
