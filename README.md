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
updated daily from NASA's active expedition page.

## Data

- [NASA ISS ephemeris](https://nasa-public-data.s3.amazonaws.com/iss-coords/current/ISS_OEM/ISS.OEM_J2K_EPH.xml)
- [NASA crew and expedition roster](https://www.nasa.gov/international-space-station/)
- [Natural Earth](https://www.naturalearthdata.com/)

Positions are calculated from orbital predictions.

## Stack

Python · JavaScript · Three.js · HTML/CSS · GitHub Actions

## Run locally

```bash
python3 -m pip install -r atlas/requirements.txt
python3 atlas/refresh.py
python3 atlas/refresh_crew.py
python3 atlas/build.py
open atlas/Track-ISS.html
```
