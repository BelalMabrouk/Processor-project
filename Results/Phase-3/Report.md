# Phase 3 | Data cache and address translation

[Index](../README.md) · [Ideal baseline](../Phase-3-Baseline/metrics.csv) · [Cache checkpoint](../Phase-3-Cache/metrics.csv) · [All 150 measurements](metrics.csv)

## Data path and timing

Local commit 34c4009 integrates the hierarchy on the data side. Instruction memory remains ideal. The 16 KiB data memory supports addresses 0x0000–0x3FFF. Tests stay within that range.

- **tlb.sv** compares the four-bit virtual page against four fully associative entries. A miss reads a single-level 16-entry ROM and installs the result on the next edge. FIFO chooses the victim. Each 1 KiB page maps to VPN XOR 5, preserving offsets and keeping the mapping one-to-one. All pages allow reads and writes. There are no page faults or configurable permissions.
- **cache.sv** uses 16 direct-mapped sets of 16 bytes each. Address bits 7–4 select the set. A miss fills four aligned words, one per cycle, then retries the request. Stores allocate on a miss and write through on completion. Byte masks preserve untouched bytes. mem_stage.sv applies signed or unsigned extension.
- **core_top.sv** holds PC through EX/MEM during a miss. WB drains once, and a held EX consumer captures any departing WB operand. A branch or trap waits until the older data request completes. A waiting store cannot modify backing memory.

## Matched workloads

Each loop executes 16 store/load pairs and sums the loaded values to 136. All four retire 99 instructions with dynamic prediction. The ideal baseline takes 122 cycles, CPI 1.2323. Each cold run uses the same program in every mode.

| Pattern | Stride | Cache hits | TLB hits | Cache only cycles | TLB only cycles | Both cycles | Both CPI | Added cycles |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| mem_temporal | 0 | 31/32 | 31/32 | 126 | 124 | 128 | 1.2929 | 6 |
| mem_spatial | 4 | 28/32 | 31/32 | 138 | 124 | 140 | 1.4141 | 18 |
| mem_conflict | 256 | 16/32 | 28/32 | 186 | 130 | 194 | 1.9596 | 72 |
| mem_pages | 1024 | 16/32 | 16/32 | 186 | 154 | 218 | 2.2020 | 96 |

The ideal baseline has no memory penalty. Locality limits the extra cycles. The conflict and page tests incur the same 16 cache misses, while 12 additional walks explain the 24-cycle gap. Hit rates count completed requests once, excluding retries.

## Directed checks and waveform

- [mem_partial](dynamic-cache-tlb/mem_partial/retire_log.txt) checks signed and unsigned byte and halfword reads. After eviction, x7 reloads 0xFFFF80FF.
- [mem_hold](dynamic-cache-tlb/mem_hold/retire_log.txt) overlaps a miss with operand forwarding, branch resolution and ECALL. The handler reloads 42 and 41.
- [mem_walk](dynamic-cache-tlb/mem_walk/retire_log.txt) crosses five pages, revisits the evicted first page and hits the fifth. Six walks serve seven requests.
- [mem_temporal waveform](dynamic-cache-tlb/mem_temporal/dump.vcd) and [edge samples](dynamic-cache-tlb/mem_temporal/signals.csv) show a TLB miss at 65 ns, walk at 75 ns and physical address 0x1400 for virtual zero at 85 ns. Cache ready stays low through beats 0–3 at 85–115 ns. The store completes at 125 ns and the next load hits at 135 ns.

## Explicit AI usage and verification

Codex implemented the requested memory hierarchy, generated locality tests and added independent event checks in sw/regress.py. The checker derives addresses from the executed instruction stream, models FIFO pages and direct-mapped lines, and checks wait cycles against four per fill plus two per walk. The 30 programs passed in static ideal, dynamic ideal, cache only, TLB only and combined modes. A fresh Windows build reproduced the complete metrics CSV. The evidence covers Verilator simulation only. Team review, final screenshots and individual contributions remain for the submission.
