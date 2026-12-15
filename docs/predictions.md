# Interactive launch comparisons

On a private instance with a fitted model, open `#predict` for ball inputs or `#predict-club` for club delivery. Move the strike, adjust a launch setting, or select a preset. **Predict TrackMan** also starts from an existing shot. No matching monitor record is required. The Dimple row uses the five values you supplied or the ball launch derived from the selected club. A synthetic launch does not imply a phone observation.

| Color | Recorded spin comparison | Prediction mode |
| --- | --- | --- |
| Blue | Dimple replay | Current Dimple inputs |
| Green | Same speed and angles with recorded spin rate and axis | Same speed and angles with estimated spin rate and axis |
| Dashed orange | All five recorded launch values through the simulator | All five estimated launch values through the simulator |
| Gold diamond | Reported first landing | Estimated still-air first landing |

**Gap** measures the planar distance to the diamond, in yards. A gap to an estimate measures agreement between models. Use recorded landings to assess accuracy. The marker stays fixed as you change the simulator atmosphere, wind, stepper or forces. All three flights use the same conditions. Near-identical paths can overlap. Inspect the table for small differences.

**Save test** preserves the three simulated paths, inputs and prediction status. The optional `reference.prediction` field is `estimated` or `extrapolated`. The latter flags an input beyond a training feature's minimum or maximum. Predictions within those bounds can also be unreliable. Reopening plays the saved samples. New edits use the currently installed model. A predicted JSON file can be viewed offline. Its CSV names the three simulated series `dimple`, `predicted_spin` and `predicted_launch`.

## Private installation

Use a [single-owner server](tests.md) with Node 24, the project dependencies installed, Python 3.11+ and NumPy. Keep all training files, the fitted model and the private data directory outside the checkout and web root. The fitting script needs three inputs.

- A historical CSV with unique shot keys and the fields listed in [the trainer](../scripts/fit-prediction.py). The date cutoff is exclusive. Use repeatable `--exclude YYYY-MM-DD` options for sessions designated for other studies.
- A private five-number flight profile in solver order, covering base, spin and low-speed drag followed by spin lift and lift saturation.
- An array of original matched Dimple comparisons. Pinned must contain the Dimple launch and reference must contain the corresponding five monitor values. Prepare training-only pairs separately. The historical date filter applies to the CSV alone.

```sh
python3 scripts/fit-prediction.py --csv "$HISTORY" --before "$CUTOFF" \
  --profile "$PROFILE" --archive "$PAIRS" --out "$APP_DATA_DIR/prediction.json"
```

The trainer refuses to overwrite a file. Restart the server after installing a tested model. A prediction request sends shot inputs to the authenticated same-origin server and returns simulated samples. It does not create a saved test. Remove the model file from the data directory and restart to disable the feature.

## Model and limitations

The first stage fits regularized linear corrections from paired launch errors. It shrinks spin corrections and limits the influence of a single session. The second learns carry and signed curve residuals relative to a calibrated still-air trajectory using Gaussian kernel ridge regression. It selects complete virtual-range records within editor limits and excludes flagged measurements. Course conditions and roll are outside this target. See [the estimator](../src/prediction.js).

This is an experimental approximation. It cannot recover unobserved spin precisely or reproduce a proprietary instrument. Compare the landing stage on launches from another date. For end-to-end tests, exclude the evaluation session from the flight profile, CSV and launch pairs. Report Dimple alone as a control. Testing the landing stage with monitor-supplied launches cannot establish end-to-end accuracy.

## Comparing paths in Unity

On a prediction server the wood, iron, wedge and chip studies open with all three simulated flights. The paused study preview draws each path through first landing. Play starts at setup and traces the paths from impact. Click any label in the range legend to see that path alone. Click the same label again to restore all three. This only affects visibility. The inputs, timing and numerical comparison stay fixed.
