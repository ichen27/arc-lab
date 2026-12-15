# Delivery-only launch and first landing

The private club comparison estimates a right-handed virtual-range reading directly from club speed (mph), dynamic loft, attack angle, face and path (degrees), strike position (millimetres toward toe and up), and club family. It uses seven independent regression outputs. They describe ball speed, launch elevation, direction, spin rate, signed spin axis, radial carry and signed landing bearing. Bearing and carry determine the lateral coordinate. A positive direction, tilt or offset from the target line means right.

The [runtime](../src/delivery-model.js) receives no Dimple launch measurements, fitted flight coefficients or calculated trajectory. Only the simulator receives weather and turf for rendering. The estimated marker represents a virtual first landing under historical conditions. Its gap to an animated path cannot establish accuracy. For actual recorded comparisons, retain the recorded marker.

## Private fit

Use Node 24, Python 3.11+ and NumPy. Place inputs and output outside the checkout and public web root. The trainer opens a new model file with owner-only permissions and refuses overwrites.

```sh
python3 scripts/fit-delivery.py --csv "$HISTORY" --before "$CUTOFF" \
  --out "$APP_DATA_DIR/delivery.json" --evaluate "$LATER_SESSION"
node --test test/delivery-model.test.js
```

Use an ISO calendar date for the exclusive training cutoff. The optional later file is a raw virtual-range JSON session. Every evaluated shot must be on or after the cutoff in Eastern time. The [trainer](../scripts/fit-delivery.py) checks shot IDs, activity, handedness, accuracy flags, completeness, club support and editor limits. It converts SI inputs to UI units and excludes unusable rows. The coverage report counts each excluded shot once. Missing strike coordinates and angles remain unavailable.

The trainer selects a ridge penalty by mean planar landing miss with entire historical dates withheld. It fits robust corrections to approximate speed, angular, spin, range and bearing relationships computed from delivery alone. Mirroring face, path and strike side mirrors lateral outputs. The starting coefficients are engineering assumptions. Gear, wet grooves, specific equipment, player anatomy and wind cannot be recovered from these inputs alone. The completed model is written before opening the later session. The evaluation prints per-club mean absolute errors and mean and 90th percentile planar landing miss. Only use independent sessions for generalization claims.

The app flags a prediction as extrapolated for unseen clubs, fewer than ten training records for that club, any input outside that club's observed marginal bounds, or output clipping. Beyond pooled bounds the learned correction fades toward the starting relationship. Face, path and strike side use the largest observed magnitude in either direction for this taper. An in-bounds estimate can still be unreliable. In particular, unsupported combinations of familiar inputs and marginally covered strike locations need more data. The model is intended for experimentation and should remain separate from game scoring.
