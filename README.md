<div align="center">

# TRACK / ISS

**An interactive orbital atlas of the International Space Station.**

Space exploration meets retro-futuristic design.

[Explore the atlas ↗](https://abirlouard.github.io/Track-ISS/)

[![Deployment](https://github.com/abirlouard/Track-ISS/actions/workflows/track-iss-pages.yml/badge.svg)](https://github.com/abirlouard/Track-ISS/actions/workflows/track-iss-pages.yml)

</div>

![Orbital Atlas](docs/orbital-atlas.png)

## Orbital Atlas

TRACK·ISS transforms NASA orbital data into an interactive
visual experience inspired by vintage space exploration
archives and spacecraft instrumentation.

- Interactive 3D Earth
- International Space Station tracking
- Altitude, velocity and geographic coordinates
- Orbital trajectory visualization
- Explore and Follow ISS modes
- Timeline navigation and variable playback speed

## Crew Registry

![Crew Registry](docs/crew-registry.png)

A collection of interactive astronaut identification badges,
inspired by retro-futuristic science fiction.

Each badge reveals the astronaut's mission details,
agency, nationality and launch information when flipped.

## Data & Methodology

Orbital data is sourced from NASA Johnson Space Center's
Orbit Ephemeris Message (OEM).

The processing pipeline:

1. Downloads the NASA orbital ephemeris.
2. Validates timestamps, coordinates, units and coverage.
3. Interpolates spacecraft state vectors using cubic Hermite interpolation.
4. Converts orbital positions into geographic coordinates.
5. Renders the trajectory and orbital metrics in the browser.

The displayed positions are estimates derived from NASA trajectory
predictions, rather than direct live telemetry.

The crew registry represents a curated Expedition 75 snapshot
and requires manual updates.

## Architecture

```mermaid
flowchart TD
    A[NASA Orbital Data] --> B[Python Ingestion]
    B --> C[Data Validation]
    C --> D[Orbital Ephemeris]
    D --> E[JavaScript Visualization]
    E --> F[GitHub Pages]
