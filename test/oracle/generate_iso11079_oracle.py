"""Generate reference answers for the JS ISO 11079 port.

Runs the MIT-licensed pythermalcomfort solver (the reference implementation
of ISO 11079 Annex A) over a grid of cold-weather cases and writes
iso11079.oracle.json, which test/iso11079.test.js compares the JS port against.

Usage (one-time, in a scratch venv):
    uv venv -p 3.13 .venv && VIRTUAL_ENV=.venv uv pip install pythermalcomfort
    .venv/bin/python test/oracle/generate_iso11079_oracle.py
"""
import itertools
import json
import pathlib

from pythermalcomfort.models.ireq import _solve_single_criterion

MET_TO_W_M2 = 58.15
P = 50.0  # air permeability of clothing, l/(m2 s)
cases = []
for tdb, vr, rh, met, clo, walk in itertools.product(
    [-30, -15, -5, 5],          # air temperature, C
    [0.4, 2.0, 8.0],            # relative air speed, m/s
    [40, 80],                   # relative humidity, %
    [1.0, 2.0],                 # metabolic rate, met
    [1.0, 2.0, 3.0],            # clothing, clo
    [0.9],                      # walking speed, m/s (valid for both met levels)
):
    m = met * MET_TO_W_M2
    row = dict(tdb=tdb, vr=vr, rh=rh, met=met, clo=clo, walk=walk)
    for name, skin, wet in (("min", 33.34 - 0.0354 * m, 0.06), ("neutral", 35.7 - 0.0285 * m, 0.001 * m)):
        ireq, icl, dle = _solve_single_criterion(tdb, tdb, m, 0.0, vr, walk, P, clo * 0.155, rh, skin, wet)
        row[f"dle_{name}"] = None if dle == float("inf") else dle
        row[f"ireq_{name}"] = ireq / 0.155
    cases.append(row)

out = pathlib.Path(__file__).with_name("iso11079.oracle.json")
out.write_text(json.dumps(cases, indent=1))
print(f"wrote {len(cases)} cases to {out}")
