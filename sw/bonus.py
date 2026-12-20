"""Validate named Verilator user coverage against each regression run."""
import csv
import re
from collections import Counter
from pathlib import Path

ROOT = Path("bonus_runs")
POINTS = re.findall(r"^(cov_\w+): cover property", Path("tb/bonus.svh").read_text(), re.M)


def read_points(path):
    hits = {}
    with path.open("rb") as stream:
        for line in stream:
            if b"v_user/" not in line:
                continue
            point = re.search(rb"\x01o\x02(cov_\w+)\x01", line)
            if point:
                key = point[1].decode()
                if key in hits:
                    raise ValueError(f"Duplicate {key} in {path}")
                hits[key] = int(line.split()[-1])
    if not POINTS or set(hits) != set(POINTS):
        raise ValueError(f"Coverage schema mismatch in {path}. Rebuild with --coverage.")
    return hits


def check_counts(row, hits):
    flags = row["mode"].split("-")
    branches = int(row["branches"])
    misses = int(row["misses"])
    accesses = int(row["accesses"])
    expected = {"correct": branches - misses, "mispredict": misses}
    for unit in ("cache", "tlb"):
        failed = int(row[unit + "_misses"])
        expected[unit + "_hit"] = accesses - failed if unit in flags else 0
        expected[unit + "_miss"] = failed
    for key, value in expected.items():
        if hits["cov_" + key] != value:
            raise ValueError(f"{row['mode']} {row['test']} {key} expected {value}")
    if sum(hits["cov_" + k] for k in ("illegal", "ecall", "bad_store", "bad_load")) != int(row["traps"]):
        raise ValueError(f"Trap count mismatch in {row['test']}")
    if sum(v for k, v in hits.items() if k.endswith(("_taken", "_fallthrough"))) != branches:
        raise ValueError(f"Branch count mismatch in {row['test']}")


def main():
    with (ROOT / "metrics.csv").open() as file:
        rows = list(csv.DictReader(file))
    with Path("Results/Phase-3/metrics.csv").open() as file:
        baseline = list(csv.DictReader(file))
    if rows != baseline:
        raise ValueError("Regression differs from archived Phase 3 metrics")
    totals = Counter()
    runs = Counter()
    with (ROOT / "by_run.csv").open("w", newline="") as out:
        writer = csv.writer(out)
        writer.writerow(["mode", "test", *POINTS])
        for row in rows:
            mode, test = row["mode"], row["test"]
            hits = read_points(ROOT / mode / test / "coverage.dat")
            check_counts(row, hits)
            totals.update(hits)
            runs.update(k for k, v in hits.items() if v)
            writer.writerow([mode, test, *(hits[k] for k in POINTS)])
    with (ROOT / "functional.csv").open("w", newline="") as out:
        writer = csv.writer(out)
        writer.writerow(["point", "events", "runs_hit"])
        for key in POINTS:
            writer.writerow([key, totals[key], runs[key]])
    print(f"{len(rows)} runs matched Phase 3. {len(runs)}/{len(POINTS)} functional points hit.")
    if len(runs) != len(POINTS):
        raise SystemExit(f"Uncovered points: {sorted(set(POINTS) - set(runs))}")


if __name__ == "__main__":
    main()
