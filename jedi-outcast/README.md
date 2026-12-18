# Jedi Outcast (base for Jedi Outcast 2)

This folder runs the original **Star Wars Jedi Knight II: Jedi Outcast** single-player
campaign exactly as it shipped, on the open-source [OpenJK](https://github.com/JACoders/OpenJK)
engine (its Jedi Outcast build is called OpenJO). Nothing about the game is changed here:
this is the clean starting point for the Jedi Outcast 2 mods that come later.

Jedi Outcast is game #4 on the Adam X Eve Games hub (this repository's Base44 app,
AtomxEveGames): its tile opens `/jedi-outcast`, which lists the campaign and how to play.
Your player data (saves, settings and campaign progress) can be kept in that same app
with the sync tool in `base44-sync/`.

| Folder | What it is |
| - | - |
| `openjk.commit` | The OpenJK engine commit to build (`e0d2d8e`); the build scripts download OpenJK (GPLv2) into `openjk/`, which is not committed |
| `scripts/` | One-step build for Windows (`build-windows.ps1`) and Linux (`build-linux.sh`) |
| `base44-sync/` | Saves, settings and progress sync with Base44 |

## The game files stay on your PC

The game's own data (`assets0.pk3`, `assets1.pk3`, `assets2.pk3`, `assets5.pk3`) is
copyrighted and is **never** committed here; `.gitignore` blocks `.pk3` files, `base/`
folders and saves. You use the files from your own copy of the game (GOG or Steam).

## 1. Build the game (Windows)

You need [Git](https://git-scm.com/download/win), [CMake](https://cmake.org/download/) and
[Visual Studio 2022 Community](https://visualstudio.microsoft.com/vs/community/) with the
**Desktop development with C++** workload.

```powershell
git clone https://github.com/lordemblemblue-cloud/fallen-sky.git
cd fallen-sky
powershell -ExecutionPolicy Bypass -File jedi-outcast\scripts\build-windows.ps1
```

The finished game lands in `jedi-outcast\dist\JediOutcast`. Instead of building, you can
also download the `OpenJO-windows-x64` file from the latest **Jedi Outcast (OpenJO) build**
run on the repository's Actions tab.

On Linux: `bash jedi-outcast/scripts/build-linux.sh` (the packages it needs are listed at the
top of the script).

## 2. Put it next to your game files

1. Open your Jedi Outcast install. For GOG it's usually
   `C:\GOG Games\Star Wars Jedi Knight II - Jedi Outcast\GameData`. It has a `base` folder
   holding `assets0.pk3`, `assets1.pk3`, `assets2.pk3` and `assets5.pk3`.
2. Copy **everything inside** `jedi-outcast\dist\JediOutcast` into that `GameData` folder,
   so `openjo_sp.x86_64.exe` sits next to the `base` folder. This adds files and replaces
   nothing of the original game.
3. Run `openjo_sp.x86_64.exe`.

If you play from a different folder, copy the four `.pk3` files into a `base` folder next to
`openjo_sp.x86_64.exe`.

Saves and settings are written to `Documents\My Games\OpenJO\base`
(`saves\*.sav` and `openjo_sp.cfg`).

## 3. Play-through checklist

Playing straight through from the main menu is the real test. To check a single mission
loads, open the console with **Shift + ~** and type the command, or start the game with it,
for example `openjo_sp.x86_64.exe +map kejim_post`. Jumping to a later map starts you with
that map's default weapons and Force powers, not your campaign loadout.

| # | Where | Console command | Works |
| - | - | - | - |
| 1 | Kejim | `map kejim_post` | ☐ |
| 2 | Kejim | `map kejim_base` | ☐ |
| 3 | Artus | `map artus_mine` | ☐ |
| 4 | Artus | `map artus_detention` | ☐ |
| 5 | Artus | `map artus_topside` | ☐ |
| 6 | Yavin 4 | `map yavin_temple` | ☐ |
| 7 | Yavin 4 | `map yavin_trial` | ☐ |
| 8 | Nar Shaddaa | `map ns_streets` | ☐ |
| 9 | Nar Shaddaa | `map ns_hideout` | ☐ |
| 10 | Nar Shaddaa | `map ns_starpad` | ☐ |
| 11 | Bespin | `map bespin_undercity` | ☐ |
| 12 | Bespin | `map bespin_streets` | ☐ |
| 13 | Bespin | `map bespin_platform` | ☐ |
| 14 | Cairn | `map cairn_bay` | ☐ |
| 15 | Cairn | `map cairn_assembly` | ☐ |
| 16 | Cairn | `map cairn_reactor` | ☐ |
| 17 | Cairn | `map cairn_dock1` | ☐ |
| 18 | Doomgiver | `map doom_comm` | ☐ |
| 19 | Doomgiver | `map doom_detention` | ☐ |
| 20 | Doomgiver | `map doom_shields` | ☐ |
| 21 | Yavin 4 | `map yavin_swamp` | ☐ |
| 22 | Yavin 4 | `map yavin_canyon` | ☐ |
| 23 | Yavin 4 | `map yavin_courtyard` | ☐ |
| 24 | Yavin 4 | `map yavin_final` | ☐ |

The OpenJK team rates its Jedi Outcast support as "works, needs attention". If a mission
breaks (a crash, a script that never fires, a door that won't open), note the map and what
happened; that's the first thing to fix before mods.

## 4. Keep player data in Base44

`base44-sync/sync.mjs` stores your player data in the **AtomxEveGames** Base44 app
(app id `6af625cd654fa5b8954442ce`), next to the other Adam X Eve games' data.
It needs [Node.js 18 or newer](https://nodejs.org/) and nothing else.

| On your PC | In Base44 |
| - | - |
| `saves\*.sav` | `JediOutcastSave` records (slot, map, size, SHA-256, time) with the file itself as a private upload |
| `openjo_sp.cfg`, `autoexec_sp.cfg` | `JediOutcastSettings` records |
| campaign progress | `JediOutcastProfile` (current map, missions completed, difficulty, play time, last played) |

Each record carries `player_id`, the signed-in Base44 user's id, and the app's
row-level security lets only that user read, change or delete it
(schemas in `base44/entities/JediOutcast*.jsonc`).

**Set up once**

```powershell
cd fallen-sky\jedi-outcast\base44-sync
copy config.example.json config.json
notepad config.json      # check appId, then set playerName and gameDir (your GameData folder)
node sync.mjs login      # signs in to the Base44 app; the token is saved in config.json
```

`config.json` is never committed. Instead of a file you can set environment variables:
`BASE44_APP_ID`, `BASE44_TOKEN`, `JO_PLAYER_NAME`, `JO_GAME_DIR`, `JO_HOME_PATH`
(`JO_HOME_PATH` is only needed if your saves aren't in `Documents\My Games\OpenJO\base`).
If you sign in to the app with Google rather than a password, set `BASE44_TOKEN` to a
token from a signed-in session instead of running `login`.

**Use it**

| Command | What it does |
| - | - |
| `node sync.mjs play` | Downloads newer saves and settings, starts the game, uploads when you quit and adds the play time. Extra words go to the game, e.g. `node sync.mjs play +map kejim_post` |
| `node sync.mjs status` | Shows what differs between this PC and Base44 |
| `node sync.mjs pull` / `push` | Download or upload only |
| `node sync.mjs played kejim_post` | Marks a mission complete in your profile |
| `node sync.mjs profile --difficulty jedi_knight` | Sets difficulty (`padawan`, `jedi`, `jedi_knight`, `jedi_master`) |

Nothing is overwritten blindly: a save only moves when the other side is missing it or is
older, a download is checked against its SHA-256 before it replaces anything, and any file
it replaces is copied to `My Games\OpenJO\base\base44-backup` first. Add `--force` to make
one side win when both changed.

## Updating the engine later

Put the new OpenJK commit hash in `jedi-outcast/openjk.commit` and run the build script
again; it downloads that commit. The engine source is kept out of this repository on
purpose, so the repository that the Base44 app (AtomxEveGames) builds from stays small and
holds no nested git repositories.

OpenJK is GPLv2 (see `openjk/LICENSE.txt`); mods built on it keep that license for engine code.
