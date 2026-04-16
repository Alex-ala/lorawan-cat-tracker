# MQTT Broker

[Eclipse Mosquitto](https://mosquitto.org/) is used as the central MQTT broker. It is configured with **TLS** (client certificate authentication) to secure all connections.

## Connected Services

| Service | Purpose |
|---------|---------|
| ChirpStack Gateway Bridge | Publishes raw gateway data |
| ChirpStack | Consumes raw data, publishes decoded device data |
| Home Assistant | Subscribes to decoded device data for automations and dashboards |
