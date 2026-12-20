# Phase 2B | Precise exceptions

[Index](../README.md) · [23 passing runs](metrics.csv) · [Trap waveform](static/trap_ecall/dump.vcd) · [Sampled signals](static/trap_ecall/signals.csv)

## Pipeline ordering

id_stage.sv flags illegal encodings, including reserved shifts and JALR funct3 values. core_top.sv resolves faults in EX using the computed byte address. Word operations require both low bits clear. Halfwords require bit 0 clear. ECALL and illegal instructions share the same redirect to 0x100. A fault clears the next EX/MEM valid bit and controls, flushes younger stages and permits older MEM and WB operations to complete. EBREAK drains to WB as the simulation halt.

At 65 ns in trap_ecall, EX holds PC 0x0C and redirect_pc is 0x100. Both older stages are valid. The [trace](static/trap_ecall/retire_log.txt) shows x1 = 37, x3 = 9 and the store of 37 at address zero. The handler reads 37 into x8 at 0x100 and computes x9 = 46 at 0x104. No write appears from the fault or either younger instruction.

## Directed tests

| Programs | Injected condition | Verified result |
|---|---|---|
| trap_ecall, trap_illegal | ECALL or 0xffffffff | One handler entry |
| trap_shift, trap_jalr | Invalid SLLI upper bits or reserved JALR funct3 | No destination write or jump |
| trap_load, trap_half | LW at 2 or LH at 1 | x3 stays 9 |
| trap_store, trap_sh | SW at 1 or SH at 3 | Previously stored word stays 37 |
| [trap_wrong_path](static/trap_wrong_path/retire_log.txt) | Taken BEQ shadows ECALL and an illegal word | Zero traps, x1 = 11, EBREAK after 8 cycles |

Each real fault case retired six instructions in 13 cycles with ideal memory. The eight handler tests use explicit padding to place the first handler word at 0x100. This course design uses a fixed entry point and terminates in the handler. It does not implement privileged return or CSRs.

## Explicit AI usage

Codex implemented the requested exception handling and added the directed programs. Review identified missing reserved-encoding checks in the Python model and a narrow-store conversion that could overflow. The model now rejects the illegal encodings and keeps only the low store bytes. The handler values and trap counts provide explicit checks in addition to trace comparison.
