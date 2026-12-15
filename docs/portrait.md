# Tiger Woods · 2019 swing study

On a server with [Unity v3](unity.md), the stylized 2019 Woods model plays every shot. Choose a club in **Club impact**. Each study opens at the top at quarter speed. Press **Play** to start at setup, change the playback rate, or use **Top**, **Impact** and **Finish**. Try both **Down the line** and **Face on**.

| Study | How to open | Motion |
| --- | --- | --- |
| [3 wood](../examples/wood.png) | `#wood-study` | Wide stance, deeper turn and a wrap across the shoulders |
| [8 iron](../examples/mid-iron.png) | `#iron-study` | Early hip transition, high hands and balanced finish |
| Full sand wedge | `#wedge-study` | Same sequence as the iron with the selected delivery |
| [Chip](../examples/chip.png) | `#chip-study` | Narrow stance, abbreviated backswing and a low finish in front |

[Watch all three motions at half speed](../examples/woods-swings.mp4).

## Inspect the finish

In Unity v2 or later, select **Woods ’19** or open `#woods-2019`. Drag to orbit and use the wheel or pinch to zoom. Compare **Full view**, **Close-up** and **Behind**. **Back to replay** restores the previous camera and paused time. The [GLB](../examples/woods-2019.glb) also opens in Blender without a WebGL player.

![The held finish in Arc Lab](../examples/woods-2019.png)

## Reference study

- [The Masters, final round, 39–43 seconds](https://www.youtube.com/watch?v=UzRmUq2KfkU&t=39s) shows the shot on 12 from behind. The settled position of the hands, the diagonal iron and the trail shoe informed the sculpture. The close view and a front view at 24 seconds informed the cap, face, red mock neck and glove.
- [Golf Talk Canada, 16th hole, 8–14 seconds](https://www.youtube.com/watch?v=E67SbFJ802E&t=8s) shows a separate 8-iron shot from down the line. The club changes position as the arms settle. The two shots come from different tees and cannot serve as synchronized views.
- [Golf Channel, 2019 Players Championship](https://www.golfchannel.com/golf/news/swing-sequence-tigers-first-coach-analyzes-woods-iron-swing) gives a photographic sequence and Rudy Duran’s analysis. It provides another view of shoulder rotation, a stable head through the takeaway and balance over the lead side.

All portrait geometry is authored in [the sculpture source](../src/portrait/). The proportions, facial features and clothing folds are approximations. The portable GLB has no skeleton, animation tracks or motion measurements. Images, footage and logos from the references are not bundled. No endorsement is implied.

## Motion references

The [motion table](../src/replay/motion.js) approximates the sequence in three views from a supplied 59-second screen recording. Times below are approximate positions in that recording. The source recording stays private.

- **Wood, 6.5–8.1 s**. The hands reach the top near 7.03 s. The body lowers into transition, the club strikes near 7.28 s and then settles around the shoulders.
- **Iron, 52.0–53.5 s**. The clearer repeat shows the top around 52.59 s, contact near 52.83 s and a balanced finish around 53.3 s. Hold this pose. The later club drop and lean to look beneath the trees belong to that specific shot.
- **Chip, 35.0–36.4 s**. The hands reach a shorter top around 35.50 s, hit near 35.74 s and stop in front of the chest. Choose **Sand wedge · Chip** explicitly. Its starting 34 mph delivery is an example. Changing speed alone never selects a chip.

Driver and fairway woods share the wood motion. All irons and full wedges share the iron motion. When a ball-only launch has no club, the player uses a wood below 16° launch and an iron otherwise. For predicted spin comparisons the original delivery determines the motion. This display has no effect on calculated flight, strike, scoring or saved trajectory samples.

The rig uses authored grip and club poses, shoulder and hip rotation, rise and lateral transfer. The hands stay on the same shaft while the limbs, head, shirt and shoes follow in Unity. The selected delivery constrains contact and instantaneous velocity. Depth, angles, tempo and proportions are estimates from single-camera footage. These poses are not motion capture or a joint-force simulation. The stock numbers do not measure Woods’s shots.

## Rebuild

Run `npm ci` and then `node scripts/portrait.js` to export the static GLB. The scene uses metres. The source defines sections in millimetres and scales the root once. Use both additional output paths to generate the static sculpture and articulated Web player.

```sh
node scripts/portrait.js ../golf-launch-monitor-ios/Unity/Assets/Editor/Finish.bytes ../golf-launch-monitor-ios/Unity/Assets/Editor/Player.bytes
```

[The Unity build step](https://github.com/ichen27/golf-launch-monitor-ios/blob/main/Unity/Assets/Editor/FinishBuild.cs) packs the sculpture and fifteen pivot-local player parts into the Web range. The host sends only a camera while inspecting the sculpture. Returning to playback restores the animated player. Version 1 omits the inspection button and version 2 has only the original generic golfer in motion. The standalone HTML continues to provide analysis charts only.
