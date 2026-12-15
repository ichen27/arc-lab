"""Fit the delivery-only Arc Lab surrogate and score a later virtual-range session."""

import argparse
import csv
import json
import os
import subprocess
from collections import Counter
from datetime import date, datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
FEATURES = ("clubSpeed", "dynamicLoft", "attack", "face", "path", "side", "height")
COLUMNS = (
    "club_speed_mph",
    "dynamic_loft_deg",
    "attack_angle_deg",
    "face_angle_deg",
    "club_path_deg",
    "impact_offset_mm",
    "impact_height_mm",
    "ball_speed_mph",
    "launch_angle_deg",
    "launch_direction_deg",
    "spin_rate_rpm",
    "spin_axis_deg",
    "carry_yd",
    "carry_side_yd",
)
MEASUREMENTS = (
    "clubSpeed",
    "dynamicLoft",
    "attackAngle",
    "faceAngle",
    "clubPath",
    "impactOffset",
    "impactHeight",
    "ballSpeed",
    "launchAngle",
    "launchDirection",
    "spinRate",
    "spinAxis",
    "carry",
    "carrySide",
)
FACTORS = (
    1 / 0.44704,
    1,
    1,
    1,
    1,
    1000,
    1000,
    1 / 0.44704,
    1,
    1,
    1,
    1,
    1 / 0.9144,
    1 / 0.9144,
)
CLUBS = {
    "Driver": "Driver",
    "3Wood": "3 Wood",
    "5Wood": "5 Wood",
    **{f"{i}Iron": f"{i} Iron" for i in range(4, 10)},
    "PitchingWedge": "Pitching wedge",
    "50Wedge": "Gap wedge",
    "GapWedge": "Gap wedge",
    "SandWedge": "Sand wedge",
    "LobWedge": "Lob wedge",
    "60Wedge": "Lob wedge",
}
TARGETS = ("speed", "loft", "direction", "spin", "axis", "carry", "offline")
ENGINE = """
import {readFileSync} from 'node:fs'
import {deliveryBasis,predictDelivery} from './src/delivery-model.js'
const {inputs,model}=JSON.parse(readFileSync(0,'utf8'))
console.log(JSON.stringify(inputs.map(input=>{
  if(model) return predictDelivery(input,model)
  try {return deliveryBasis(input)}
  catch(error) {if(error instanceof RangeError)return null;throw error}
})))
"""


def runtime(inputs, model=None):
    """Use the deployed JS feature map and prediction path for every comparison."""
    result = subprocess.run(
        ["node", "--input-type=module", "-e", ENGINE],
        cwd=ROOT,
        input=json.dumps({"inputs": inputs, "model": model}, allow_nan=False),
        text=True,
        capture_output=True,
        check=True,
    )
    return json.loads(result.stdout)


def records(source, counts):
    """Reject missing fields instead of silently centering a strike or supplying spin."""
    inputs, targets, groups = [], [], []
    for club, day, values in source:
        if club not in CLUBS:
            counts["unsupported_club"] += 1
            continue
        if any(v is None or v == "" for v in values):
            counts["missing_measurement"] += 1
            continue
        if (
            not np.isfinite(values).all()
            or values[-2] <= 0
            or abs(values[-1]) > values[-2]
        ):
            counts["invalid_measurement"] += 1
            continue
        x, y = values[:7], values[7:]
        inputs.append({"club": CLUBS[club], **dict(zip(FEATURES, x, strict=True))})
        targets.append(y)
        groups.append(day)
    bases = runtime(inputs)
    rows = []
    for x, y, day, basis in zip(inputs, targets, groups, bases, strict=True):
        if basis is None:
            counts["outside_editor"] += 1
        else:
            rows.append((x, y, day, basis))
    counts["eligible"] = len(rows)
    return rows


def historical(path, before, counts):
    seen = set()
    with path.open(encoding="utf-8-sig") as handle:
        for row in csv.DictReader(handle):
            key = row["shot_key"]
            if not key or key in seen:
                raise ValueError("Blank or duplicate shot key")
            seen.add(key)
            day = date.fromisoformat(row["activity_date_et"])
            if day >= before or row["activity"] != "Virtual range":
                counts["date_or_activity"] += 1
            elif row["player_dexterity"] != "Right" or row["reduced_accuracy"] not in (
                "",
                "[]",
            ):
                counts["hand_or_flag"] += 1
            else:
                yield (
                    row["club"],
                    day,
                    [float(row[k]) if row[k] else None for k in COLUMNS],
                )


def future(path, before, counts):
    session = json.loads(path.read_text())
    if session["kind"] != "VIRTUAL_RANGE":
        raise ValueError("Expected a virtual-range session")
    seen = set()
    for stroke in session["strokes"]:
        m = stroke["measurement"]
        stamp = datetime.fromisoformat(stroke["time"])
        if stamp.tzinfo is None:
            raise ValueError("Missing shot timezone")
        day = stamp.astimezone(ZoneInfo("America/New_York")).date()
        if day < before or not m["id"] or m["id"] in seen:
            raise ValueError("Held-out session contains training dates or invalid IDs")
        seen.add(m["id"])
        if (
            m["kind"] != "Measurement"
            or m["playerDexterity"] != "Right"
            or m["reducedAccuracy"]
        ):
            counts["hand_or_flag"] += 1
        else:
            values = [
                m[k] * factor if m.get(k) is not None else None
                for k, factor in zip(MEASUREMENTS, FACTORS, strict=True)
            ]
            yield stroke["club"], day, values


def fit(rows, penalty):
    if len(rows) < 20:
        raise ValueError("Need at least 20 complete training deliveries")
    x = np.array([b["values"] for _, _, _, b in rows])
    prior = np.array([b["prior"] for _, _, _, b in rows])
    scale = np.array([b["scale"] for _, _, _, b in rows])
    y = np.array([target for _, target, _, _ in rows])
    # A signed bearing avoids arbitrary sideways predictions longer than carry.
    y[:, 6] = np.degrees(np.arcsin(y[:, 6] / y[:, 5]))
    residual = (y - prior) / scale
    weights = []
    for i, y_i in enumerate(residual.T):
        key = "odd" if i in (2, 4, 6) else "even"
        design = np.array([b[key] for _, _, _, b in rows])
        shrink = penalty * np.eye(design.shape[1])
        if key == "even":
            shrink[0, 0] = 0.1
        w = np.ones(len(rows))
        # Robust ridge suppresses the leverage of isolated monitor mismatches.
        for _ in range(6):
            gram = design.T * w
            beta = np.linalg.solve(gram @ design + shrink, gram @ y_i)
            error = np.abs(y_i - design @ beta)
            w = np.minimum(
                1, 2 * np.maximum(np.median(error), 1e-8) / np.maximum(error, 1e-8)
            )
        weights.append(beta.tolist())
    support = {}
    clubs = np.array([row["club"] for row, _, _, _ in rows])
    for club in np.unique(clubs):
        z = x[clubs == club]
        support[str(club)] = {
            "count": len(z),
            "low": z.min(0).tolist(),
            "high": z.max(0).tolist(),
        }
    return {
        "schema": "arc-lab/delivery-v1",
        "weights": weights,
        "support": support,
        "low": x.min(0).tolist(),
        "high": x.max(0).tolist(),
    }


def landing(y):
    carry, side = y[:, -2:].T
    return np.c_[np.sqrt(np.maximum(0, carry**2 - side**2)), side]


def evaluate(rows, model):
    results = runtime([x for x, _, _, _ in rows], model)
    estimate = np.array([[r[k] for k in TARGETS] for r in results])
    truth = np.array([y for _, y, _, _ in rows])
    miss = np.linalg.norm(landing(truth) - landing(estimate), axis=1)
    flags = np.array([r["prediction"] == "extrapolated" for r in results])
    return np.c_[np.abs(truth - estimate), miss, flags]


def summarize(errors):
    return {
        "n": len(errors),
        "mae": dict(
            zip(TARGETS, np.round(errors[:, :7].mean(0), 3).tolist(), strict=True)
        ),
        "mean_miss_yd": round(float(errors[:, 7].mean()), 3),
        "p90_miss_yd": round(float(np.percentile(errors[:, 7], 90)), 3),
        "extrapolated": int(errors[:, 8].sum()),
    }


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--csv", type=Path, required=True)
    p.add_argument("--before", type=date.fromisoformat, required=True)
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--evaluate", type=Path)
    args = p.parse_args()
    if args.out.resolve().is_relative_to(ROOT):
        raise ValueError("Keep the fitted model outside the checkout")
    counts = Counter()
    rows = records(historical(args.csv, args.before, counts), counts)
    print("Training coverage", dict(counts))
    dates = sorted({day for _, _, day, _ in rows})
    if len(dates) < 3:
        raise ValueError("Need at least three training dates")
    print("Training dates", len(dates))
    # Select regularization on historical date groups only. The external
    # session is first opened after the artifact has been written.
    scores = {}
    for penalty in (1, 8, 40):
        errors = []
        for day in dates:
            model = fit([r for r in rows if r[2] != day], penalty)
            errors.append(evaluate([r for r in rows if r[2] == day], model))
        report = summarize(np.vstack(errors))
        scores[penalty] = report["mean_miss_yd"]
        print("Grouped historical", penalty, json.dumps(report))
    penalty = min(scores, key=scores.get)
    model = fit(rows, penalty)
    print("Selected penalty", penalty)
    print("Training by club", {k: v["count"] for k, v in model["support"].items()})
    data = json.dumps(model, allow_nan=False)
    with os.fdopen(
        os.open(args.out, os.O_WRONLY | os.O_EXCL | os.O_CREAT, 0o600), "w"
    ) as f:
        f.write(data)
    if args.evaluate:
        counts = Counter()
        held = records(future(args.evaluate, args.before, counts), counts)
        print("Evaluation coverage", dict(counts))
        if not held:
            raise ValueError("No eligible evaluation shots")
        errors = evaluate(held, model)
        print("Evaluation", json.dumps(summarize(errors)))
        clubs = np.array([x["club"] for x, _, _, _ in held])
        for club in np.unique(clubs):
            print(club, json.dumps(summarize(errors[clubs == club])))


if __name__ == "__main__":
    main()
