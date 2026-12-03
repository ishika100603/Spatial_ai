# Mannahatta

A board-game simulation of growth and territory on the real shape of Manhattan.
Spatial AI, Columbia GSAPP, Fall 2026.

See [SEMANTIC_MODEL.md](SEMANTIC_MODEL.md) for how it works.

## Run it

Double-click `Start.bat` (needs Python), then open http://localhost:8123.

## Put it online (GitHub Pages)

1. On github.com, make a new public repository.
2. Choose **Add file > Upload files**, and drag in everything in this folder except the assignment PDF and `archive-v1`.
3. Open **Settings > Pages**, pick branch **main**, folder **/ (root)**, and save.
4. After a minute, your link is `https://<your-name>.github.io/<repository>/`.

## Use it

- **Play:** land, roll, move, gather, build. Press Rules for help.
  - **Play myself** or **Autoplay** (the robot explains each move); speed ½× to 4×.
  - **1 or 2 players** on one screen, taking turns.
  - **Hint** (3 per game) and **Undo** (3 per game, costs some happiness). On autoplay the robot uses its own hints and undos, and the end screen says when.
  - Under **More**: Show plan (the robot's value for every tile), Show memory (ours and the robbers'), Reveal map, Camera angle (3/4, plan, low) for screenshots.
  - Key **Space** rolls; key **H** hides the status panels.
  - **New rules** (all on, switch any off to compare with the classic game): roads from walking, robbers who learn, floods from real rain, seasons, trading, landmarks, fading fog. A link can choose them: `?rules=classic` or `?rules=roads,flood`.
- **Choose:** compare two boards played by a bot, seen from above; keep one, repeat.
- **Evolve:** let the computer improve the board, fairly: both versions play the same new dice each epoch, and the result is tested on years it never saw. **Change cost** makes every change to the land cost points, so it finds the cheapest land that works. The **i** button explains it.

## Folders

| Path | What |
|---|---|
| `src/board.js` | Makes boards |
| `src/game.js` | Rules, agents and scores |
| `src/view.js`, `src/pieces.js`, `src/textures.js` | 3D drawing |
| `src/app.js`, `src/chart.js` | Interface |
| `src/music.js` | Original folk loop |
| `tools/` | Data baking, tests, video recorder |
| `media/` | Screenshots and videos |

## Credits

- Elevation: AWS Terrain Tiles (Mapzen), including USGS and NOAA data
- Shoreline: NYC borough boundaries, via github.com/dwillis/nyc-maps
- Weather data by [Open-Meteo.com](https://open-meteo.com), CC BY 4.0
- [Three.js](https://threejs.org), MIT license

Art and music are original. Inspired by, and not affiliated with, the board games Catan and Carcassonne.
