# LoRaWAN Stack

Self-hosted [ChirpStack](https://www.chirpstack.io/) v4 setup running in Docker Compose, used to receive and process data from LoRaWAN-based pet trackers in the EU868 band.

## Architecture Overview

```
                    LoRaWAN
Pet Trackers  ─────────────────────────►  RAK7268 Gateway
                                              │
                                              │ Semtech UDP
                                              ▼
                                     Packet Multiplexer (:8017/udp)
                                        │              │
                          Semtech UDP   │              │  Semtech UDP
                                        ▼              ▼
                                  Gateway Bridge    TTN (eu1.cloud)
                                        │
                                        │ MQTT (raw gateway data)
                                        ▼
                                   MQTT Broker
                                        │
                                        │ MQTT (raw)
                                        ▼
                                    ChirpStack
                                        │
                                        │ MQTT (parsed)
                                        ▼
                                   MQTT Broker
```

## Components

### RAK7268 Gateway

The physical LoRaWAN gateway receiving packets from pet tracker devices over the air is a RAKwireless WisGate Edge Lite 2.

The only mentionable configuration on the gateway is the **Semtech UDP Packet Forwarder**, pointing to the packet multiplexer's address on port `8017/udp`.

### Packet Multiplexer

Receives Semtech UDP packets from the gateway and forwards them to multiple backends simultaneously:

- **ChirpStack Gateway Bridge** — the primary backend for local processing
- **The Things Network** (`eu1.cloud.thethings.network`) — To also serve as a TTN seed

This allows sharing a single gateway across multiple network servers.

Config: `LoRaWAN/packet-multiplexer/chirpstack-packet-multiplexer.toml`

### ChirpStack Gateway Bridge

Translates the Semtech UDP protocol into MQTT messages. It receives raw UDP packets from the multiplexer and publishes them to the MQTT broker under the topic prefix `eu868/gateway/`.

- Listens on `0.0.0.0:1700` (UDP)
- Publishes to MQTT
- Topic structure: `eu868/gateway/<GatewayID>/event/<EventType>`

Config: `LoRaWAN/gateway-bridge/chirpstack-gateway-bridge.toml`

### MQTT Broker

Central message bus connecting the gateway bridge and ChirpStack. Further described in `MQTT.md`.

Two types of data are being sent through MQTT:

1. **Raw gateway data** — published by the gateway bridge, consumed by ChirpStack
2. **Parsed application data** — published by ChirpStack after decoding, available for downstream consumers (e.g. Home Assistant)

### ChirpStack

The LoRaWAN network server handling all protocol logic — device activation (OTAA/ABP), frame decryption, deduplication, MAC commands, and ADR.

- All pet tracker devices are registered in ChirpStack
- A **custom payload codec** is configured to encode/decode the tracker-specific data format
- Decoded data is published back to MQTT in a structured, readable JSON format usint topics prefixed with `application/<app_id>/<device>/<device_id>/*`
- Chirpstack is managed via a WebUI

Config: `LoRaWAN/chirpstack/chirpstack.toml`, `LoRaWAN/chirpstack/region_eu868.toml`

### Supporting Services

- **PostgreSQL** — persistent storage for ChirpStack (devices, gateways, configuration)
- **Redis** — session and cache storage for ChirpStack

## Data Flow Summary

| Step | From | To | Protocol | Content |
|------|------|----|----------|---------|
| 1 | Pet Trackers | RAK7268 | LoRa (RF) | Encoded sensor data |
| 2 | RAK7268 | Packet Multiplexer | Semtech UDP | Raw LoRa frames |
| 3 | Packet Multiplexer | Gateway Bridge | Semtech UDP | Raw LoRa frames |
| 4 | Gateway Bridge | MQTT Broker | MQTT (TLS) | Raw events |
| 5 | MQTT Broker | ChirpStack | MQTT (TLS) | Raw events |
| 6 | ChirpStack | MQTT Broker | MQTT (TLS) | Decoded/parsed JSON |

## Running

The added configration files and docker-compose.yml pose a guideline on how to set this stack up. They are not functioning out of the box.

