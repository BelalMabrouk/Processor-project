# Phase 0 | Baseline datapath

[Index](../README.md) · [Change ef583b0](https://github.com/BelalMabrouk/Processor-project/commit/ef583b001747fc97e6ff57399b8485b8bef5e4f4) · [Assembly](../../tb/programs/phase0_basic.s)

## Design and changes

The Phase 0 commit revised the assembly sequence, added its hex image, recorded results in the README and included a load waveform. RTL was unchanged. Independent ALU work and nine NOPs separate producers from consumers. Three NOPs separate ADD from SW and another three separate LW from XOR. The 20-word program contains no conditional transfer or misaligned access.

## Architectural checkpoints

| PC (hex) | Operation | Observed state |
|---|---|---|
| 00–0C | Constants and address | x1 = 0x1000, x2 = 9, x3 = 4, x4 = 0x20 |
| 10 | ADDI | x5 = 0x1007 |
| 18 | SUB | x6 = 9 − 4 = 5 |
| 24 | ADD | x7 = 0x1007 + 4 = 0x100B |
| 34 | SW | Store 0x100B at 0x20 |
| 38 | LW | x8 = 0x100B |
| 48 | XOR | x9 = 0x100B XOR 5 = 0x100E |
| 4C | EBREAK | Halt at 23 cycles |

Both local simulators matched nine register writes and one store with zero hazard stalls on the Phase 1 checkout. The [original run](../verification/phase0.log) gives the historical baseline. The instruction count includes NOPs and EBREAK, which generate no write records.

[Verilator](phase0_basic/phase0_basic.verilator.log) · [ModelSim](phase0_basic/modelsim.log) · [RTL](phase0_basic/retire_log.txt) · [Reference](phase0_basic/phase0_basic.golden) · [Waveform](phase0_basic/dump.vcd)

![Load at PC 0x38 progressing through the pipeline](../../docs/results/phase0-load.png)

## Explicit AI usage

The local request asked Codex to rerun the inherited tests and document the changes in English. Codex checked the trace against the reference and the earlier log. The original author's design prompts are unavailable in the handoff and should be supplied by the team for submission.
