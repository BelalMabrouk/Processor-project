# RV32I verification notebook

These records support the final report and demo. All tests start from reset. The source checkout is [Processor-project](..).

| Milestone | Evidence | What passed |
|---|---|---|
| [Phase 0](Phase-0/Report.md) | Baseline datapath | 23 cycles and 10 writes |
| [Phase 1](Phase-1/Report.md) | Forwarding and interlocks | 9 programs on Verilator and ModelSim |
| [Phase 2A](Phase-2A/Report.md) | Static branches | 14 programs |
| [Phase 2B](Phase-2B/Report.md) | Precise traps | 23 programs |
| [Phase 2C](Phase-2C/Report.md) | Predictor comparison | 23 programs in each of 2 modes |
| [Phase 3](Phase-3/Report.md) | Cache and translation | 30 programs in each of 5 modes |
| [Bonus](Bonus/Report.md) | Pipeline assertions and functional coverage | 150 runs, 31 of 31 named points hit |

## Reproduce the measurements

Use the [repository instructions](../README.md) to open RV32I Lab and run the suite. The [evidence archive](evidence.zip) contains the original simulation traces, logs and waveforms for the checkpoints below. The viewer reads the archive directly. Extract it in this directory to browse every file. Selected traces and CSVs are also linked directly for review on GitHub.

[Phase 0/1 table](results.csv) · [Phase 2 comparison](Phase-2C/metrics.csv) · [Phase 3 measurements](Phase-3/metrics.csv) · [Report template](Template.md)

## Evidence and definitions

- The original Phase 0/1 checkout was 1e47da4. Each program folder contains the assembled image, ModelSim log and .rtl trace, .golden reference, Verilator log, rerun log, retire_log.txt and dump.vcd. The local runs used Verilator 5.034 and ModelSim 2020.1 with diagnostic 7061 suppressed only for regfile.sv. The [earlier verification](verification) used Verilator 5.032.
- In results.csv, instructions counts program words. Trace records count writes to nonzero registers and stores. Stall counts sample stall_if before rising clock edges outside reset and agree with stall_id and bubble_ex.
- Phase 2 and 3 use Verilator 5.034. Under each mode and test, simulation.log records termination and counters, expected.txt and retire_log.txt give ordered reference and RTL writes, and dump.vcd contains the signals. The stage summaries describe the checks active at that checkpoint.
- CPI divides the testbench cycle count at EBREAK by valid WB entries including branches, NOPs and EBREAK. Squashed and faulting instructions are excluded. Miss percentages count wrong next PCs per resolved conditional branch. Empty percentages indicate a disabled feature or zero events.
- Historical results use ideal memory through Phase 2. The default simulator now enables both memory structures. Use +no_cache +no_tlb to reproduce earlier timings. No final PDF or group contribution statements are included here.
