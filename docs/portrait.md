# 2019 finish and mid-iron replay

On a server with [Unity v2](unity.md), select **Woods ’19** or open `#woods-2019`. Drag to orbit and use the wheel or pinch to zoom. Compare **Full view**, **Close-up** and **Behind**. **Back to replay** restores the previous camera and paused time. The [GLB](../examples/woods-2019.glb) also opens in Blender without a WebGL player.

![The held finish in Arc Lab](../examples/woods-2019.png)

## Reference study

- [The Masters, final round, 39–43 seconds](https://www.youtube.com/watch?v=UzRmUq2KfkU&t=39s) shows the shot on 12 from behind. The settled position of the hands, the diagonal iron and the trail shoe informed the sculpture. The close view and a front view at 24 seconds informed the cap, face, red mock neck and glove.
- [Golf Talk Canada, 16th hole, 8–14 seconds](https://www.youtube.com/watch?v=E67SbFJ802E&t=8s) shows a separate 8-iron shot from down the line. The club changes position as the arms settle. The two shots come from different tees and cannot serve as synchronized views.
- [Golf Channel, 2019 Players Championship](https://www.golfchannel.com/golf/news/swing-sequence-tigers-first-coach-analyzes-woods-iron-swing) gives a photographic sequence and Rudy Duran’s analysis. It provides another view of shoulder rotation, a stable head through the takeaway and balance over the lead side.

All geometry is authored in [the sculpture source](../src/portrait/). The proportions, facial features and clothing folds are approximations. The model has no skeleton, animation tracks or motion measurements. Images, footage and logos from the references are not bundled. No endorsement is implied.

## Range golfer

Open `#iron-study` for a separate synthetic 8-iron example. It opens at the top, paused at quarter speed. **Replay shot** starts from setup. Use **Down the line** and **Face on** to compare the shoulder and hip turns. **Top**, **Impact** and **Finish** jump to specific poses. With the club input set to a 6, 7 or 8 iron the range golfer uses this compact swing. Other clubs and direct launches use the longer motion.

![Range golfer at the top of a simulated eight iron](../examples/mid-iron.png)

The [motion table](../src/replay/motion.js) sets approximate grip positions, turns, height and lateral shift. The short backswing, early hip reversal and held finish are coaching examples. For the mid-irons, the takeaway begins 1.03 seconds before impact, the club reaches the top 244 milliseconds before impact and the golfer holds the finish after 1.08 seconds. These are design values. The range golfer and standard shot data are independent of the Woods model. Neither the timings nor the displayed launch data are measurements of Woods.

The selected delivery constrains contact and instantaneous velocity. The rendered body follows procedural rules. It does not calculate joint forces, muscle activation or a force-driven swing. Inspect ball flight separately from body motion.

## Rebuild

Run `npm ci` and then `node scripts/portrait.js` to export the static GLB. The scene uses metres. The source defines sections in millimetres and scales the root once. To also generate the Web build input, give the script an output path.

```sh
node scripts/portrait.js ../golf-launch-monitor-ios/Unity/Assets/Editor/Finish.bytes
```

[The Unity build step](https://github.com/ichen27/golf-launch-monitor-ios/blob/main/Unity/Assets/Editor/FinishBuild.cs) packs the fixed mesh into the Web range. The host sends only a camera while viewing the sculpture. Returning to shot playback restores the separate procedural player. Version 1 builds omit the sculpture button. The standalone HTML continues to provide analysis charts only.
