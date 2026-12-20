# Phase 2A | Static branch resolution

[Index](../README.md) · [14 passing runs](metrics.csv) · [Phase 2 source changes](../../rtl)

## Implementation

The static baseline fetched PC + 4. id_stage.sv decodes opcode 0x63 and the signed B immediate. It reserves funct3 values 2 and 3 for illegal instructions. ex_stage.sv compares the two bypassed register values before immediate selection. BLT and BGE cast both inputs to signed values. BLTU and BGEU keep unsigned ordering. A taken branch redirects to PC + immediate and clears IF/ID and ID/EX. JAL and JALR retain their link results. The final implementation in local commit d95e0dd selects this mode with +static +no_cache +no_tlb.

## Checks

The nine earlier programs and five control-flow programs matched the Python reference including final EBREAK PC and retired instruction count.

| Program | Evidence |
|---|---|
| [sample_branch](static/sample_branch/retire_log.txt) | The loop sums 1 through 5 and stores 15 at address 4. Four taken back edges cost eight cycles. Total 31 cycles, 20 retired, CPI 1.55. |
| [br_conditions](static/br_conditions/retire_log.txt) | All six branches resolve both ways. Comparing −1 and 1 distinguishes signed and unsigned ordering. x3 reaches 42 with no x31 write. |
| [br_load](static/br_load/retire_log.txt) | BEQ consumes loaded 17. The wrong-path store and halt disappear and x3 reloads 17. |
| [br_jumps](static/br_jumps/retire_log.txt) | JAL links to 4. JALR clears the low bit of 5, links to 0x14 and returns to 4. |
| [br_pattern](static/br_pattern/simulation.log) | An alternating decision and loop back edge yield 47 wrong next PCs among 64 branches. |

## Explicit AI usage

The user asked Codex to implement Phases 2 and 3 and keep English evidence for the report. Codex generated the comparator, tests and counters. Verification included decoding the store record independently and checking that all nine earlier traces still passed before trap integration.
