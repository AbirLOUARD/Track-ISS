# TRACK / ISS

An interactive 3D ISS tracker powered by NASA orbital data.

[View project](https://abirlouard.github.io/Track-ISS/)

![Orbital Atlas](docs/orbital-atlas.png)

## About

A personal project to explore ISS orbital data through
an interactive globe, with altitude, speed, position
and trajectory visualization.

Orbital data is refreshed daily through GitHub Actions.

## Crew

![Crew Registry](docs/crew-registry.png)

Astronaut profiles with interactive identification cards
based on an Expedition 75 snapshot.

## Data

- [NASA ISS ephemeris](https://nasa-public-data.s3.amazonaws.com/iss-coords/current/ISS_OEM/ISS.OEM_J2K_EPH.xml)
- [NASA](https://www.nasa.gov/)
- [Natural Earth](https://www.naturalearthdata.com/)

Positions are calculated from orbital predictions.

## Stack

Python · JavaScript · Three.js · HTML/CSS · GitHub Actions

## Run locally

```bash
python3 atlas/refresh.py
python3 atlas/build.py
open atlas/Track-ISS.html
```
