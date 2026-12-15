# Weather study

**Will a ball always travel farther in thinner air?** In this simulation, reducing pressure adds 8.6 yards to the driver example. A slower, low shot loses 2.8 yards under the same pressure change. Thinner air reduces both drag and lift. Losing enough time aloft can outweigh the reduction in drag.

These are synthetic comparisons using the [public flight model](model.md#inputs-and-forces) and the Dimple stepper. Each row changes one setting at fixed launch, temperature (20 °C) and relative humidity (50%). Distances are carry to first landing.

| Launch                               | Change from pinned to current                                                  |   Pinned |  Current |
| ------------------------------------ | ------------------------------------------------------------------------------ | -------: | -------: |
| Driver, 158 mph, 12°, 2,650 rpm      | Station pressure from 1013.25 to 850 hPa in still air                          | 234.8 yd | 243.4 yd |
| Low shot, 85 mph, 10°, 3,500 rpm     | Same pressure change in still air                                              |  76.0 yd |  73.2 yd |
| High driver, 158 mph, 18°, 2,650 rpm | Uniform headwind to height-dependent wind, both 15 mph at 10 m and 1013.25 hPa | 225.6 yd | 222.7 yd |

## Reproduce a comparison

After `npm ci`, run this from the repository root in Node 24. The first and third rows above are the examples returned by `weatherTests()`. The extra low shot uses the first pair's two atmospheres.

```sh
node --input-type=module <<'JS'
import { initial } from './src/physics.js'
import { weatherTests, weatherShot } from './packages/physics/weather.js'

const [pressure, wind] = weatherTests()
const low = { ...initial, speed: 85, loft: 10, spin: 3500 }
for (const { name, pinned, current } of [pressure, wind]) {
  console.log(name, pinned.carry, current.carry)
}
for (const { atmosphere } of [pressure.pinned, pressure.current]) {
  console.log('Low shot', atmosphere.pressureHpa, weatherShot(low, atmosphere).carry)
}
JS
```

`weatherShot(input, atmosphere)` returns the usual flight plus the profile `Weather study` and a clean copy of its atmospheric settings. The [portable record](../packages/physics/contract.js) keeps these settings with each shot and preserves the path samples for replay. The original `simulate(input)` still uses 1.184 kg/m³ and uniform wind. A weather shot with all defaults uses dry air at 15 °C and standard sea-level pressure, about 1.225 kg/m³.

## Inputs

| Setting         | Allowed values                            | Default                            |
| --------------- | ----------------------------------------- | ---------------------------------- |
| `pressureHpa`   | Local station pressure, 500–1100 hPa      | Estimate from elevation if absent  |
| `altitudeM`     | Elevation above sea level, −500 to 5000 m | 0 m when neither input is supplied |
| `temperatureC`  | Local air temperature, 0–50 °C            | 15 °C                              |
| `humidityPct`   | Relative humidity, 0–100%                 | 0%                                 |
| `shearExponent` | Wind speed exponent, 0–0.5                | 0 for uniform wind                 |

Use **one** pressure source. Enter the actual pressure at the course if known. A sea-level weather map or altimeter setting applies an elevation adjustment, as the [National Weather Service explains](https://www.weather.gov/bou/pressure_definitions). Supplying station pressure and elevation together raises an error to prevent counting elevation twice. The bounds above describe the supported experiment range.

## How the model uses weather

**Pressure.** When only elevation is available, the [weather module](../packages/physics/weather.js) estimates pressure using the lowest layer of the [U.S. Standard Atmosphere, 1976](https://www.pdas.com/atmosdef.html). It converts geometric elevation to [geopotential height](https://www.pdas.com/hydro.pdf) H in km. The pressure estimate in Pa is `101325 × (1 − 6.5 H / 288.15)^(34.1631947 / 6.5)`. Local temperature drives the density calculation independently. Day-to-day weather can move the actual station pressure away from that estimate.

**Density.** [FAO-56, equation 11](https://www.fao.org/4/x0490e/x0490e07.htm) gives saturation vapor pressure over water. Multiply by relative humidity as a fraction to obtain vapor pressure e. The two gas contributions follow [Metocean Recommended Practices, equation 3-1](https://tethys.pnnl.gov/sites/default/files/publications/Metocean-Recommended-Practices_BOEM_2018.pdf#page=69). With temperature T in °C, total pressure P in Pa and density ρ in kg/m³, the equations are

```text
e = (humidityPct / 100) × 610.8 × exp(17.27 T / (T + 237.3))
ρ = ((P − e) / 287.05 + e / 461.5) / (T + 273.15)
```

At fixed pressure and temperature, increasing humidity reduces density because water vapor displaces some dry air. Both steppers scale the lift and drag forces with this density throughout the airborne phase.

**Wind.** Arc Lab treats `input.wind` as speed in mph at 10 m. The bearing points **toward** the direction the air moves. A bearing of 180° gives a headwind and +90° blows right. Each airborne force evaluation uses the local wind relative to the ball. The [NOAA power law](https://csl.noaa.gov/projects/lamar/windshearformula.html) multiplies speed by `(height / 10)^shearExponent`. The example uses [1/7 as an illustrative exponent](https://www.nrel.gov/docs/fy14osti/60429.pdf#page=30). This lets a low shot encounter less headwind while a higher flight can encounter more.

The profile extrapolates from a single reference height. Arc Lab bounds the height used by the wind equation between one ball radius and 100 m. Those bounds are modeling choices. Ground cover, nearby trees, gusts, wind direction changes and vertical currents can all alter the actual flow. The solver holds air density fixed along a flight and leaves ball construction, spin decay, club impact and ground conditions unchanged.

## Checks and limits

Run `node --test test/weather.test.js`. Tests compare estimated pressure with [standard atmosphere tables](https://www.pdas.com/atmosTable2SI.html), check moisture against the FAO example and exercise low and high shots with both steppers. They also verify a saved comparison survives JSON export and import. Testing outdoor accuracy would require independent launch and spin measurements, local pressure and wind readings at known heights, and surveyed landings on other days.
