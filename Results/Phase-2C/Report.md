# Phase 2C | Dynamic prediction

[Index](../README.md) · [46 runs](metrics.csv) · [Waveform](dynamic/sample_branch/dump.vcd) · [Branch samples](dynamic/sample_branch/signals.csv)

## Implementation and measurement

Local commit d95e0dd combines 2A through 2C. branch_predictor.sv indexes 64 slots with PC bits 7–2. Each slot has a valid bit, full PC tag, target and two-bit counter. A cold slot starts weakly not taken. A new tag incorporates the first outcome, yielding 10 after taken or 00 after fall-through. Subsequent outcomes increment or decrement with saturation. Only a tag hit with the high counter bit set selects a target.

if_stage.sv consumes the predicted next PC. core_top.sv carries that prediction alongside the instruction and compares it with the resolved next PC in EX. A mismatch redirects and kills both younger instructions. Jumps use their own recovery path. tb_core.sv counts conditional decisions separately from jumps. The denominator for CPI includes all valid WB entries through EBREAK.

| Workload | Mode | Cycles | Retired | CPI | Wrong next PCs | Rate |
|---|---|---:|---:|---:|---:|---:|
| sample_branch | Static | 31 | 20 | 1.5500 | 4/5 | 80% |
| sample_branch | Dynamic | 27 | 20 | 1.3500 | 2/5 | 40% |
| br_pattern | Static | 243 | 146 | 1.6644 | 47/64 | 73.4375% |
| br_pattern | Dynamic | 217 | 146 | 1.4863 | 34/64 | 53.125% |

The dynamic sample misses on the cold branch at 85 ns and loop exit at 225 ns. At 135, 165 and 195 ns the prediction and actual next PC both equal 0x0C. Two avoided flushes save four cycles. The alternating decision in br_pattern remains hard for a counter that tracks only one PC's history. The CSV rounds percentages to two decimal places.

## Explicit AI usage

Codex generated the predictor and comparison harness for the requested Phase 2 work. Both modes ran the same 23 programs from reset with ideal memory. Reference execution checked branch counts and instruction counts independently of the shorter write trace. The five sample decisions were also read from the waveform.
