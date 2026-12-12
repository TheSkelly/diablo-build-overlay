# Diablo Build Overlay

![Gear tab](docs/gear-paperdoll.jpg)

A floating HUD for Diablo IV. It lays a transparent layer over the game with one movable, tabbed window for a Maxroll build: Builds (the S and A tier list), Gear, Skills, Paragon, Talisman, Guide and Mercs. The skill tree and Paragon boards are drawn with the game's own icons, and everything has game-style hover tooltips.

It is read-only. It does not read game memory, inject into the game or send any input. Build data comes from Maxroll's guide pages, loaded in a hidden window.

## Download (Windows)

1. Go to **[Releases](https://github.com/TheSkelly/diablo-build-overlay/releases/latest)** and download `Diablo-Build-Overlay-Setup-x.y.z.exe`.
2. Run it. It installs for your user only (no admin) and starts the overlay. Windows may say "Windows protected your PC" because the app is not code-signed: click **More info**, then **Run anyway**.
3. In Diablo IV, set **Options > Graphics > Display Mode** to **Borderless Windowed**. In exclusive Fullscreen, Windows will not draw the overlay on top of the game.

**Updates are automatic.** The installed overlay checks GitHub for a new release when it starts and every few hours, downloads it in the background, and installs it the next time you close the overlay. A green **Update** button also appears in the window's title bar to restart and update right away. Settings also has **Check for updates**.

There is also a `Portable` exe on each release that runs without installing, but it does not update itself.

## Run from source

1. Install Node.js 22 or newer from https://nodejs.org.
2. Double-click `start.bat` (or run `npm install` then `npm start`).

## Publishing an update (maintainers)

1. Bump `version` in `package.json` (for example 1.0.1).
2. Commit and push to `main`. (Pushing a tag like `v1.0.1` works too.)
3. The **Release** workflow builds the installer on GitHub and publishes the release. Everyone's installed copy picks it up.

## How it works with the game

- The overlay covers the whole screen but is invisible except for the windows you open. Clicks anywhere else go straight to the game.
- It only shows while Diablo IV is the window in front. Switch to any other window and the overlay hides; switch back and it returns. Turn this off in Settings ("Only show over Diablo IV"). It checks only which program's window is in front.
- Gear, Skills, Paragon, Talisman, Guide, Mercs and Trade are tabs in one build window. There is no separate bar: the window's title shows the build and its version (click the version to switch), and its buttons are the crown (build picker; picking a build closes it), lock, settings, open on Maxroll, hide and close. Settings is its own window.
- Windows float freely: drag one by its title bar or tab strip, resize it from any edge or corner, close it with the X. If you close the build window, Ctrl+Shift+1 to 6 brings it back. Their positions are remembered.
- **Lock** (padlock button, or Ctrl+Shift+C) sends every click to the game, even over the window. The title bar shows "Locked" and its buttons hide; press Ctrl+Shift+C to unlock. Hover tooltips still work while locked.
- Typing in a box (the gear search, the build link) takes keyboard focus until you press Escape or click back into the game.

## Hotkeys

| Keys | What it does |
| --- | --- |
| Ctrl+Shift+B | Build picker (tier list) |
| Ctrl+Shift+1 | Gear |
| Ctrl+Shift+2 | Skills |
| Ctrl+Shift+3 | Paragon |
| Ctrl+Shift+4 | Talisman |
| Ctrl+Shift+5 | Guide |
| Ctrl+Shift+6 | Mercs |
| Ctrl+Shift+V | Next build variant |
| Ctrl+Shift+C | Lock on or off |
| Ctrl+Shift+X | Close all panels |
| Ctrl+Shift+O | Show or hide everything |
| Ctrl+Shift+Up / Down | More or less opaque |

A section hotkey opens the build window on that tab, or closes the window if that tab is already showing.

## The panels

- **Builds**: S and A tier builds from https://maxroll.gg/d4/tierlists/endgame-tier-list, with a class filter. Click one to load it.
- **Gear**: one card per slot with the item icon, rarity and stats. Hover a card for Maxroll's own item tooltip, copied from the guide page so every number matches the site: item power, quality, armor, affix values with their max rolls, tempers, the aspect or unique power, socketed runes, flavor text and where it drops. Until those load (a few seconds after the build), a simpler tooltip shows the build's affixes. The search box checks a drop: type a slot or affix and matching pieces light up.
- **Skills**: the skill bar, specialization and the full skill tree with the build's picks lit in gold and their ranks. Scroll to zoom, drag to move, double-click to fit. Hover any node for its description.
- **Paragon**: every board rotated and in place, with the nodes to take lit by type and glyphs labeled. Hover a node for its stats, a legendary node for its power, a socket for its glyph.
- **Talisman**, **Guide**, **Mercs**: the seal and charms, the guide summary, and the mercenary setup.
- **Trade**: the build's pieces, each with a Find button. diablo.trade opens in your web browser (its human check doesn't work inside apps) with the piece's name copied: click the site's search box and press Ctrl+V. Clicking a piece on the Gear tab does the same.
- The arrow button on a panel opens that section of the Maxroll page in its own window.
- The gear button in the window's title bar has panel opacity, size, the build link (paste any Maxroll Diablo 4 build guide link and press Load build), Refresh build, Reset layout and the hotkey list.

## Settings file

Everything is saved in `%APPDATA%\diablo-build-overlay\settings.json`. Edit it while the overlay is closed to change hotkeys (`hotkeys`, `sectionHotkeys`; Electron accelerator names such as `Alt+F1`) or pick another monitor (`display`). Delete the file to go back to the defaults.

## Files

- `src/main.js`: the HUD window, click-through, hotkeys, settings, the hidden Maxroll window
- `src/extract.js`: runs inside the Maxroll guide page and pulls out the build
- `src/tooltips.js`: runs inside the Maxroll guide page and copies its item tooltips
- `src/tiers.js`: reads the Maxroll tier list page
- `src/app.html`, `app.css`, `app.js`: the command bar, panels and tooltips
- `src/boards.js`: draws the skill tree and the Paragon map
- `src/isolate.js`: shows one section of the Maxroll page in its own window
- `src/fonts/`: Cinzel and Inter (SIL Open Font License)
