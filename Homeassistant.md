
# Home Assistant – Browan Tabs Tracker Integration

## Entity & Automation Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│  MQTT (from ChirpStack)                                                 │
│  application/.../device/xxxx/event/up ──┐                               │
│  application/.../device/xxxx/event/ack ─┤                               │
│  application/.../device/xxxx/command/down ◄── (downlinks)               │
└─────────────────────────────────────┬───┴───────────────────────────────┘
                                      │
             ┌────────────────────────┼────────────────────┐
             ▼                        ▼                    │
   sensor.tabsX_location     sensor.tabsX_ack              │
   ├─ state: gnss_fix        └─ state: acknowledged        │
   ├─ attr: latitude, longitude, accuracy                  │
   ├─ attr: battery, temperature, mode                     │
   └─ attr: device_id                                      │
             │                                             │
             │ (automation: update device tracker)         │
             ▼                                             │
   device_tracker.TabsX                                    │
             │                                             │
             │                                             │
             ▼                                             │
   person.cat_name  ◄──── input_select.cat_name_tracker    │
             │              (maps cat → tracker)           │
             │                                             │
             ├─── zone trigger ───► automation ────────────┘
             │                      (send downlink via pyscript)
             │
     ┌───────┴────────┐
     ▼                ▼
  zone.home      zone.jagdgebiet ...
```

### Automation Ideas

The entities above provide several useful trigger points for automations:

| Trigger | Entity / Attribute | Example Automation |
|---------|-------------------|--------------------|
| **Zone leave/enter** | `person.cat_name` + `zone.*` | Send a notification when a cat leaves a safe zone |
| **Zone leave** | `person.cat_name` + `zone.*` | Increase GPS update interval (downlink via `pyscript.lora_tabs_encode`) |
| **Zone enter** | `person.cat_name` + `zone.*` | Decrease GPS update interval back to normal to save battery |
| **Low battery** | `sensor.tabsX_location` → `battery` attribute | Send a warning notification when battery drops below a threshold |
| **Button press** | `sensor.tabsX_location` → `button` attribute | Trigger any action when the physical tracker button is pressed |
| **Dashboard button** | `input_button` / script | Manually increase or decrease tracking interval on demand |
| **Downlink ack** | `sensor.tabsX_ack` | Confirm (notify) that a configuration change was applied |


## MQTT Sensors

The `mqtt.sensor` configuration below creates two sensors per tracker:

- **Location sensor** — subscribes to uplink events, exposing GNSS fix state, coordinates, accuracy, battery level, temperature, and mode as sensor attributes.
- **Ack sensor** — subscribes to downlink acknowledgement events, indicating whether a configuration change was received by the tracker.

```yaml
- name: tabs2_location
  unique_id: tabs2_location
  state_topic: application/00000000-0000-0000-0000-000000000002/device/xxxx/event/up
  value_template: "{{ value_json.object.gnss_fix }}"
  expire_after: 600
  json_attributes_topic: application/00000000-0000-0000-0000-000000000002/device/xxxx/event/up
  json_attributes_template: |-
    {
        "battery": {{ 100.0 / 1.4 * ( value_json.object.battery - 2.5) }},
        {% if 'gnss_fix' in value_json.object
          and value_json.object.gnss_fix
          and 'accuracy' in value_json.object
          and 'latitude' in value_json.object
          and 'longitude' in value_json.object
        %}
          "accuracy": {{ value_json.object.accuracy }},
          "latitude": {{ value_json.object.latitude }},
          "longitude": {{ value_json.object.longitude }},
        {% endif %}
        {% if 'button' in value_json.object %}
          "button": {{ value_json.object.button | lower }},
        {% endif %}
        {% if 'mode' in value_json.object %}
          "mode": "{{ value_json.object.mode }}",
        {% endif %}
        {% if 'temperature' in value_json.object %}
          "temperature": {{ value_json.object.temperature }},
        {% endif %}
     "timestamp": "{{ value_json.time }}",
     "device_id": "xxxx"
    }

- name: tabs2_ack
  unique_id: tabs2_ack
  state_topic: application/00000000-0000-0000-0000-000000000002/device/xxxx/event/ack
  value_template: "{{ value_json.acknowledged }}"
  expire_after: 600
```

| ![Location sensor detail](homeassistant/location_sensor_1.png) | ![Location sensor attributes](homeassistant/location_sensor_2.png) |
|---|---|

## Turn the sensors into device trackers

Each location sensor is tied to a specific hardware tracker. Since trackers may be swapped between cats (e.g. for charging or cleaning), an `input_select` helper per cat (e.g. `input_select.minna_tracker`) stores which tracker is currently assigned. This allows switching the cat-to-tracker mapping from the HA UI without editing automations.

The automation below converts a location sensor into a `device_tracker` entity by calling `device_tracker.see` whenever new coordinates arrive. The resulting device tracker can then be attached to a `person` in Home Assistant, enabling zone-based automations and map display.

```
- id: '1749889994928'
  alias: Update Tabs2 device tracker
  description: ''
  triggers:
  - entity_id: sensor.tabs2_location
    attribute: timestamp
    trigger: state
  conditions:
  - and:
    - condition: numeric_state
      entity_id: sensor.tabs2_location
      attribute: latitude
      above: 0
    - condition: numeric_state
      entity_id: sensor.tabs2_location
      attribute: longitude
      above: 0
  actions:
  - data:
      dev_id: Tabs2
      gps:
      - '{{ state_attr(''sensor.tabs2_location'',''latitude'') }}'
      - '{{ state_attr(''sensor.tabs2_location'',''longitude'') }}'
      gps_accuracy: '{{ state_attr(''sensor.tabs2_location'',''accuracy'') }}'
      battery: '{{ state_attr(''sensor.tabs2_location'',''battery'') }}'
    action: device_tracker.see
  mode: single
```


# Using the downlink functionality

The automation below uses `encode_tabs_payload.py` (registered as a [pyscript](https://github.com/custom-components/pyscript) service action `pyscript.lora_tabs_encode`) to send an encoded downlink payload to a tracker via MQTT.

When a cat leaves a defined safe zone, both `moving_interval` and `stationary_interval` are set to **30 seconds**, increasing the GPS update frequency. The tracker applies the new settings on its next uplink and returns an acknowledgement, which is reflected in the ack sensor.

The `input_select` helper is used here to resolve the cat-to-tracker assignment dynamically: `states('input_select.'+cat_name+'_tracker')` looks up which tracker is currently assigned to the cat, and the sensor's `device_id` attribute is used to build the correct MQTT downlink topic. This way, automations always target the right tracker regardless of which physical device a cat is currently wearing.

```yaml
- id: '1'
  alias: Tracker - Increase interval on zone leave
  description: ''
  triggers:
  - trigger: zone
    entity_id: person.minna
    zone: zone.minnas_jagdgebiet
    event: leave
    variables:
      cat_name: minna
  conditions: []
  actions:
  - action: pyscript.lora_tabs_encode
    metadata: {}
    data:
      fPort: 204
      topic: application/00000000-0000-0000-0000-000000000002/device/{{ state_attr("sensor."+states('input_select.'+cat_name+'_tracker')+"_location",
        "device_id") }}/command/down
      command: moving_interval
      value: 30
  - action: pyscript.lora_tabs_encode
    metadata: {}
    data:
      fPort: 204
      topic: application/00000000-0000-0000-0000-000000000002/device/{{ state_attr("sensor."+states('input_select.'+cat_name+'_tracker')+"_location",
        "device_id") }}/command/down
      command: stationary_interval
      value: 30
  mode: single
```
