# Bonus | Pipeline assertions and functional coverage

Verilator 5.034 ran 30 assembly programs in five configurations with
`--assert --coverage`. All 150 runs reached the expected EBREAK, matched
the Python write trace and passed 15 clocked assertions. The metrics
matched the [Phase 3 baseline](../Phase-3/metrics.csv) row by row.

## Pipeline invariants

The [monitor](../../tb/bonus.svh) is included by tb_core. It observes the DUT
at each rising edge and stores the previous transfer and control signals.
It does not drive the pipeline.

| Checks | Required behavior |
|---|---|
| wb_once, wb_order | WB validity matches the preceding accepted MEM transfer. The PC follows that transfer, including repeated visits to loop addresses. |
| redirect_pc, squash_young | On the edge after a redirect, fetch uses the target and both younger pipeline registers are invalid. |
| trap_priority, precise_trap | A fault selects 0x100, and the faulting instruction cannot enter MEM. |
| hold_front, hold_request | A memory wait preserves stage PCs, the pending address and store data. |
| load_bubble, interlock | The stall and bubble controls agree. A serviced load-use interlock holds fetch and decode and invalidates EX. |
| bypass_a, bypass_b | Each advancing EX input uses a valid producer with newest-write priority. Zero and unready loads cannot be forwarded. |
| valid_store | The backing memory writes only on an accepted store. |
| wait_blocks_redirect, recover_branch | A memory wait blocks redirects. A misprediction selects the resolved next PC. |

**Negative control.** A temporary copy of hazard_unit.sv forced bubble_ex low.
Running haz_load_use on that build stopped at 55 ns with
`Assertion failed in tb_core.interlock`. The mutation stayed outside the RTL
sources and the positive suite.

## Functional coverage

**31 of 31 named user coverage points were exercised.** This percentage
describes the selected scenarios only. It makes no claim about exhaustive
ISA testing or the percentage of RTL lines or toggles covered.

| Scenario | Observed events across all modes |
|---|---|
| EX/MEM bypass A / B | 740 / 90 |
| MEM/WB bypass A / B | 211 / 638 |
| Newest producer wins on A | 5 |
| Load-use, including dependent stores and branches | 385 total, including 5 stores and 10 branches |
| ECALL / illegal / misaligned load / misaligned store | 10 / 15 / 10 / 10 |
| Wrong-path ECALL squashed by a branch | 5 |
| Correct / incorrect next PC | 418 / 327 |
| Taken / fall-through for BEQ, BNE, BLT, BGE, BLTU, BGEU | Both outcomes observed for all six conditions |
| Cache first-probe hits / misses | 232 / 134 |
| TLB first-probe hits / misses | 274 / 92 |

[Point totals and number of runs hitting each point](functional.csv) ·
[Per-program, per-mode counts](by_run.csv)

The counts overlap. A branch can exercise forwarding and a prediction point
on the same edge. Memory points count first probes only, excluding held
requests during translation and refill. Disabled structures contribute zero.

## Reproduction

Run `make bonus` from the repository root with GNU Make, Verilator 5, a C++
compiler and Python 3.10+. Each simulation writes a separate coverage.dat
under bonus_runs. [The parser](../../sw/bonus.py) reads named user coverage
records, cross-checks branch, memory and fault counts for each run and
fails on a missing point, an uncovered scenario or changed baseline metrics.
The generated CSV files appear in bonus_runs. The checked-in results used
the Windows MSYS2 toolchain with separate Verilator generation and C++ build
steps to accommodate spaces in the workspace path.

## Explicit AI usage

The user asked Codex to implement and publish the optional bonus. Codex
wrote the monitor and aggregation checks, ran both instrumented and ordinary
builds, and performed the negative control. The first build flagged mixed
synchronous and asynchronous reset sampling. Coverage now uses a registered
history-valid flag to skip initialization. All 150 measurements agreed
between the two builds.
