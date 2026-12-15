# Test library

## Shared Dimple engine

Open **Physics Lab** in a private deployment configured with the shared bundle, or use `#engine`. Select the club and shot, pin a baseline, adjust the swing or conditions and choose **Compare in Unity**. Use **Save test** to keep the settings and exact samples. **Edit in Physics Lab** restores the original pre-swing inputs. A launch without a known delivery requires choosing a new club preset. A new experiment has its own predicted reference. The recorded source stays in the library.

| Display | Input to the shared flight solver |
| --- | --- |
| Blue | Launch from the selected swing, shaft and impact model |
| Lime | Same ball speed, elevation and direction with predicted spin and axis |
| Dashed orange | All five launch values from the [club-only estimate](delivery-model.md) |
| Diamond | First landing predicted directly from the club, independent of the three flight calculations |

The flight paths share weather and terrain. The marker is fixed for a given delivered club and uses historical range conditions. Changing an upstream swing input can move all four results. The gap to a prediction measures disagreement. Accuracy requires independent measured launches and landings. Recorded comparisons keep their measured labels. Ball-only prediction uses the older launch-conditioned estimate.

The [source and iPhone build](https://github.com/ichen27/golf-launch-monitor-ios/tree/main/course/engine) share an executable browser bundle. Build it with `node course/engine/build.js` after installing the course dependencies in that checkout. Add `--engine=/absolute/path/to/examples/engine/engine.js` to the **private** server command and install the private delivery fit in the data directory. The optional `aero.json` contains numeric drag and lift percentages from a historical fit. **Air → Try historical drag and lift** applies those percentages explicitly. They remain editable and will be visible in saved or shared tests. Keep personal tests and coefficients private.

An optional `experiment` field of version 1 preserves the input delivery and bounded engine settings. Each frozen path has the profile `Dimple engine v1`. Heights are clearance above the sloped plane. Browser-only and standalone builds can inspect these saved samples without executing a replacement solver. The model is a reduced swing and club simulation with empirical materials, aerodynamics and turf. Its motion diagnostics describe the solver. The course animation does not reconstruct individual joint motion.


## Open a comparison directly

Open `#replay/archive-1` on a private server with Unity and a Dimple archive to see the first archived comparison at its apex. Blue shows the original Dimple replay, green substitutes TrackMan spin and dashed orange uses all five TrackMan launch values. **Play** starts from address. **Next test** advances to the next comparison. The small key in the scene labels a single shot when only one trajectory is present.

Opening an archive entry or saved test gives it a link such as `#replay/archive-1`. Refresh to reopen the saved state. Local saves require the same browser and storage. Private saves require the signed-in site. An imported file needs to be saved before it can be reopened this way. Unsaved edits and the current playback time are temporary.

## Run a comparison

Open **Tests → Examples → 7 iron · Opposite curves, same landing**. Select Top to see the different lines. Choose **Save test**, give it a name, and add a note. A saved test freezes the green shot, the blue pin and orange reference when supplied, settings and trajectories. Camera position and the playhead remain viewer controls. Editing never overwrites a saved test. **Restore** reloads the selected record. **Save test** creates another version.

Use **Tests → Saved** to search, reopen and delete your own saves. **Next test** advances through the filtered results in order. Confirming deletion removes the saved copy. A currently displayed copy can still be saved again. Archives and bundled examples are read-only.

The standalone HTML and ordinary static builds use browser storage (IndexedDB). Keep a JSON download before clearing site data, changing browser profiles or moving a local file. Storage for local files depends on the browser. If storage is blocked, the save dialog can still download the current test. JSON includes the test name, note, inputs, paths and any reference results. Treat downloads as private when they include personal experiments.

## Import Dimple results

1. Start with the [portable comparison](../examples/opposite-curves.json) or use the [read-only Dimple exporter](https://github.com/ichen27/golf-launch-monitor-ios/blob/5344035/docs/ARC-LAB.md) to prepare an array from saved level range or pin shots. Keep personal files outside the public checkout.
2. Open **Tests → Import JSON**. Select a test or an array of 1–250 tests up to 3 MiB. The preview stays in memory. Step through the array with **Next test**. Saving a selected item persists only that item to the destination shown in the dialog.
3. For paired spin experiments, blue is the offline replay. Green uses the same launch and replaces spin rate and axis with the reference values. The amber diamond on the range marks the virtual target. A dashed orange **Full TrackMan** line uses the reference speed, launch angle, direction, spin rate and axis. All three flights are simulated. Compare the orange first landing with the diamond to see how the flight predictions differ. The comparison table lists all five inputs at desktop widths.
4. Search by club to recompute mean first-landing miss for the matching shots. Each miss is the Euclidean distance between first contacts in the target plane. Convert radial carry and signed lateral displacement to forward distance using the positive square root of carry squared minus lateral displacement squared. The filtered mean covers matched shots only. Capture failures belong in the separate Dimple attempt ledger.

Opening a calibrated comparison preserves all supplied samples. Switching modes preserves the source launch. For launch-only records, choose a club explicitly to start a new experiment. On a [prediction server](predictions.md), changing conditions runs all three paths under the same settings and keeps the recorded target. Changing the launch starts a labeled prediction. Use **Restore** to recover the original. Portable builds can replay the supplied comparison. Close the test for an independent public experiment.

## Data format

[The validator](../packages/physics/contract.js) accepts the version string `arc-lab/test-v1`. Each test carries a name, optional notes and source, a current record, an optional pinned record, optional reference measurements and an optional `trackman` record. Its five launch inputs must match the reference exactly. Earlier exports without the third path still open with their original trajectories. CSV uses `trackman` for this third group. Each record contains inputs in the units used by the controls, a profile, optional delivery, atmospheric inputs and ground diagnostics, an ordered path and integer first-contact and apex indices. The final sample is the endpoint.

Each sample is [time in seconds, forward metres, right metres, height above the level contact plane in metres, speed in m/s]. The clock starts at launch. The renderer adds the ball radius once. Replays rebuild event references from indices. Saved Dimple range traces can use estimated interval speeds. CSV retains launch settings and adds profile, atmospheric settings, modeled spin through first contact and experimental rebound diagnostics where available. Unknown values stay empty. Use JSON for lossless replay.

**Strikes** uses [three synthetic grids](../examples/strike-coverage.json) generated from [the nine-club study](https://github.com/ichen27/golf-launch-monitor-ios/blob/01755e9/docs/JOINT-STRIKES.md). The same 100,000 seeds beginning at 89,301,200 are replayed for the original, centered and challenge profiles. Accumulate a 17-column, 11-row grid with nearest 4 mm centers, center cell (8, 5), toe right and high up. Clamp outside coordinates to the edges. Count the two-axis threshold on raw offsets before binning. These illustrative distributions are unsuitable as estimates of a golfer’s miss rate.

## Optional private server

The default server has no data API. A single-owner installation can explicitly launch with `node server.js --private-library=https://your-app.example`. Bind to 127.0.0.1 and set APP_DATA_DIR to a private persistent directory separate from the application and web root. Only use this mode behind a trusted same-host HTTPS reverse proxy that verifies the owner's identity, rejects other users, preserves Host, replaces forwarded host and protocol and sets the verified user email header. The application trusts that local proxy. Do not expose the origin port.

A private instance persists up to 500 named test copies under the tests subdirectory. They remain across server restarts. The setup can also include an archive.json array at the data root. A restart validates the archive and indexes its read-only tests. The application exposes the list, individual records and create/delete operations on saved copies. An optional model enables private calculations. Requests require the expected host and proxy headers, a same-origin custom header and Origin checks on writes. Responses are marked private and non-cacheable. Predictions send launch settings to the private server. Saving a test requires an explicit action. Keep backups of your data directory separate from release artifacts.
