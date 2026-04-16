# Browan Tabs GPS Tracker

The cat trackers are based on the [Browan Tabs Rechargeable GPS Tracker](https://www.browan.com/products-detail/Rechargeable-GPS-Tracker/). They were chosen for their compact size, LoRaWAN support, and downlink configurability (update intervals can be changed over the air).

## Battery Modification

The original 520 mAh 3.8 V LiPo battery is replaced with a larger **1600 mAh** cell to extend runtime. With a 5-minute update interval during the day and 1-hour interval at night (when the cats are home), a single charge lasts roughly **one week**.

![New battery installed](tacker/new_battery.jpg)

## Custom Case

The larger battery requires a custom 3D-printed enclosure:

- **Inner caddy (PLA)** — holds the PCB and presses the GPS antenna onto its flex pin connector.
- **Outer shell (glow-in-the-dark TPU)** — holds the battery, the PCB caddy, and an additional **Apple AirTag** as a backup locator. The top is sealed onto the base by heat-welding with a soldering iron.

| ![Custom case](tacker/new_case.jpg) | ![Case back](tacker/new_case_back.jpg) | ![Translucent glow](tacker/new_case_translucent.jpg) |
|---|---|---|

3D models: [Printables – Browan Tabs Cat Tracker Case](https://www.printables.com/model/1691325-browan-tabs-cat-tracker)

Original housing for reference:

![Original case](tacker/original_case.jpg)

## ChirpStack Configuration

### Device Profile

- LoRaWAN version: **1.0.2**
- Activation: **OTAA**
- Payload codec: custom JavaScript decoder/encoder (see `tacker/decoder.js`)

The decoder parses uplink frames into readable fields:

| Field | Description |
|-------|-------------|
| `gnss_fix` | Whether a GPS fix was obtained |
| `latitude` / `longitude` | Coordinates |
| `accuracy` | GPS accuracy in meters (power-of-2 scale) |
| `battery` | Battery voltage (V) |
| `temperature` | Temperature (°C) |
| `mode` | `moving` or `stationary` |
| `button` | Physical button press state |

The encoder supports downlink commands to configure the tracker:

| Command | Description |
|---------|-------------|
| `moving_interval` | GPS update interval while moving (seconds) |
| `stationary_interval` | GPS update interval while stationary (seconds) |
| `moving_timeout` | Timeout before switching to stationary mode (seconds) |

### Device Registration

Each tracker is added as a device in ChirpStack with:

- **DevEUI** — unique hardware identifier
- **AppEUI** — application identifier
- **AppKey** — encryption key for OTAA join
