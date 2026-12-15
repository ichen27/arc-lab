"""Fit the private sandbox model from pre-cutoff virtual range and replay data."""

import argparse
import csv
import json
import os
import subprocess
from pathlib import Path

import numpy as np

KEYS = ("speed", "loft", "direction", "spin", "axis")
COLUMNS = (
    "ball_speed_mph",
    "launch_angle_deg",
    "launch_direction_deg",
    "spin_rate_rpm",
    "spin_axis_deg",
    "carry_yd",
    "carry_side_yd",
)
BOUNDS = np.array([[10, 200], [1, 65], [-30, 30], [0, 14000], [-90, 90]])


def history(args):
    seen, values = set(), []
    with args.csv.open(encoding="utf-8-sig") as handle:
        for row in csv.DictReader(handle):
            date = row["activity_date_et"]
            if not date or date >= args.before or date in args.exclude:
                continue
            if row["activity"] != "Virtual range" or row["reduced_accuracy"] not in (
                "",
                "[]",
            ):
                continue
            if not all(row[k] for k in COLUMNS):
                continue
            data = np.array([float(row[k]) for k in COLUMNS])
            if not np.isfinite(data).all() or abs(data[6]) > data[5]:
                raise ValueError("Invalid landing")
            if np.any(data[:5] < BOUNDS[:, 0]) or np.any(data[:5] > BOUNDS[:, 1]):
                continue
            if not row["shot_key"] or row["shot_key"] in seen:
                raise ValueError("Missing or duplicate training key")
            seen.add(row["shot_key"])
            values.append(data)
    if len(values) < 20:
        raise ValueError("Insufficient historical launches")
    return np.array(values).T


def ridge(x, y):
    center = x.mean(0)
    scale = np.maximum(x.std(0), [10, 4, 2, 600, 5])
    features = np.c_[np.ones(len(x)), np.clip((x - center) / scale, -3, 3)]
    # Shrink toward the input launch, especially on small samples.
    penalty = np.diag([4, 24, 24, 24, 24, 24])
    weights = np.linalg.solve(features.T @ features + penalty, features.T @ (y - x))
    # Limit dependence on single-session slopes and noisy spin residuals.
    weights[1:, :3] *= 0.2
    weights[:, 3:] *= 0.1
    return {
        "center": center.tolist(),
        "scale": scale.tolist(),
        "correction": weights.T.tolist(),
        "low": x.min(0).tolist(),
        "high": x.max(0).tolist(),
    }


def fit(args):
    aero = json.loads(args.profile.read_text())
    if len(aero) != 5 or not np.isfinite(aero).all() or min(aero) < 0:
        raise ValueError("Invalid flight profile")
    speed, loft, direction, rpm, axis, carry, side = history(args)
    launches = [dict(zip(KEYS, v)) for v in zip(speed, loft, direction, rpm, axis)]
    # Reuse the exact runtime integrator to learn errors relative to its default flight.
    program = """
import {simulate,initial} from './src/physics.js'
import {readFileSync} from 'node:fs'
const {launches,aero}=JSON.parse(readFileSync(0,'utf8'))
console.log(JSON.stringify(launches.map(x=>{
 const s=simulate({...initial,...x},undefined,aero)
 return [s.carry,s.offline]
})))
"""
    result = subprocess.run(
        ["node", "--input-type=module", "-e", program],
        input=json.dumps({"launches": launches, "aero": aero}),
        text=True,
        capture_output=True,
        check=True,
        cwd=Path(__file__).resolve().parents[1],
    )
    baseline, lateral = np.array(json.loads(result.stdout)).T
    heading = np.radians(direction)
    tilt = np.radians(axis)
    scale = np.minimum(3, (speed / 90) ** 2)

    def curve(length, offset):
        forward = np.sqrt(np.maximum(0, length**2 - offset**2))
        return offset * np.cos(heading) - forward * np.sin(heading)

    bend = curve(carry, side) - curve(baseline, lateral)
    target = np.c_[
        (carry - baseline) / scale,
        np.sign(axis) * bend / (scale * (0.1 + np.abs(np.sin(tilt)))),
    ]
    z = np.c_[speed / 60, loft / 27, rpm / 4000, np.cos(tilt)]
    kernel = np.exp(-np.sum((z[:, None] - z[None, :]) ** 2, axis=2))
    weights = np.linalg.solve(kernel + 0.02 * np.eye(len(z)), target)
    pairs = json.loads(args.archive.read_text())
    if len(pairs) < 20 or any(
        t["reference"].get("prediction")
        or t["pinned"]["profile"] != "Dimple calibrated"
        for t in pairs
    ):
        raise ValueError("Expected original paired replays")
    x = np.array([[t["pinned"]["input"][k] for k in KEYS] for t in pairs])
    y = np.array([[t["reference"][k] for k in KEYS] for t in pairs])
    if not np.isfinite([x, y]).all() or len(np.unique(y, axis=0)) != len(y):
        raise ValueError("Invalid or repeated reference launches")
    print(f"{len(z)} virtual flights, {len(x)} paired launches")
    return dict(
        aero=aero,
        residual=[[v, *w] for v, w in zip(z.tolist(), weights.tolist())],
        **ridge(x, y),
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("csv", "profile", "archive", "out"):
        parser.add_argument("--" + key, type=Path, required=True)
    parser.add_argument("--before", required=True)
    parser.add_argument("--exclude", action="append", default=[])
    args = parser.parse_args()
    data = json.dumps(fit(args), allow_nan=False)
    with os.fdopen(
        os.open(args.out, os.O_WRONLY | os.O_EXCL | os.O_CREAT, 0o600), "w"
    ) as file:
        file.write(data)
