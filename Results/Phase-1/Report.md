# Phase 1 | Data hazards

[Index](../README.md) · [Change c210299](https://github.com/BelalMabrouk/Processor-project/commit/c2102999152dfb5293e3d387a8a312e03b1bdfc0) · [Test sources](../../tb/programs)

The [team README](../../README.md) reports x5 = 0 on the sample before forwarding. Local post-change runs produced x5 = 30 and x6 = 25.

## Implementation

[hazard_unit.sv](../../rtl/hazard_unit.sv) selects each EX source independently. Selection 01 takes a writing EX/MEM destination first. Selection 10 takes a matching MEM/WB result if no newer write matches. Selection 00 retains the ID/EX value, including x0. A load in EX targeting a nonzero source needed by ID asserts stall_if, stall_id and bubble_ex together. The load advances and its consumer reaches EX one cycle later with the loaded value available from MEM/WB.

[id_stage.sv](../../rtl/id_stage.sv) masks unused register fields. Register ALU instructions, stores and branches use both sources. Immediate ALU instructions, loads and JALR use rs1 alone. For ADDI with immediate 5 after a load to x5, bits 24–20 resemble x5. Masking the field prevents an unnecessary cycle even though the final result alone would look correct.

Seven test sources and their hex files accompanied the README and waveform update.

## Measured results

All programs reached EBREAK on both simulators and matched the reference. Links open the observed traces.

| Program | Cycles | Stalls | Writes | Observed behavior |
|---|---:|---:|---:|---|
| [sample_hazards](sample_hazards/retire_log.txt) | 12 | 1 | 7 | Store and reload 15, x5 = 30, x6 = 25 |
| [haz_exmem](haz_exmem/retire_log.txt) | 6 | 0 | 2 | Both inputs use 17, x2 = 34 |
| [haz_memwb](haz_memwb/retire_log.txt) | 7 | 0 | 3 | Different forwarding paths, x3 = 21 − 3 |
| [haz_priority](haz_priority/retire_log.txt) | 7 | 0 | 3 | Newer 11 wins over 3, x2 = 22 |
| [haz_x0](haz_x0/retire_log.txt) | 10 | 0 | 4 | Writes and loads to x0 leave x2 = 0 and x3 = 7 |
| [haz_load_use](haz_load_use/retire_log.txt) | 9 | 1 | 4 | Loaded 23 reaches both inputs, x5 = 46 |
| [haz_store](haz_store/retire_log.txt) | 10 | 1 | 5 | Copy 19 from address 0 to 4 and read x3 = 19 |
| [haz_immediate](haz_immediate/retire_log.txt) | 6 | 0 | 2 | x3 = 5 without a false stall |
| [phase0_basic](../Phase-0/phase0_basic/retire_log.txt) | 23 | 0 | 10 | x9 = 0x100E with unchanged timing |

## Waveform interpretation

In the [local sample](sample_hazards/dump.vcd), the ADD uses A/B = 10/01 for 5 and 10. SW takes B = 01 for the store value 15. The load dependency asserts all three interlock signals for one cycle. After the bubble, 10/10 supplies 15 twice. The last SUB uses 01/00 to compute 30 − 5.

![Forwarding and interlock signals](../../docs/results/phase1-hazards.png)

## Explicit AI usage

The local request asked Codex to verify the existing implementation and preserve measured evidence. Codex compared both simulator traces with the Python model and counted stalls from the VCD. ModelSim needed diagnostic 7061 suppressed for regfile.sv. Earlier implementation prompts are unavailable in the handoff.
