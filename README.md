# THE SLIPSTREAM OF TIME

Designed and Made by Relic & Ember Studios

We wake worlds.

The Slipstream of Time is a persistent online role-playing game set in one world that slips between eras. Without warning, the whole sky tears and everyone in it drops together into a new age: medieval fantasy, post-apocalyptic ruin, far-future science fiction. The world is one object wearing many eras. Places keep their scars, people keep their souls, and the civilization living through it is slowly waking up to the fact that something is wrong with time. Players are natives of this world, and the long game goes from living with the slips, to understanding them, to steering them.

**Status:** Early development. This repository holds the design documentation and the first server scaffold.

[Read the founding design document](DESIGN.md).

## Repository layout

- `client/` — Single-page game shell and title screen.
- `client/js/` — Babylon.js bootstrap.
- `client/styles/` — Title screen styles.
- `server/` — Express entry point.
- `server/routes/` — Account and character API routes.
- `server/storage/` — SQLite data-access layer.
- `tests/` — Server integration tests.
- `.github/workflows/` — GitHub Actions CI.
- `data/` — Ignored local SQLite data directory.
