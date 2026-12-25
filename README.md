# dungeon-revealer

[![Build Status](https://github.com/ACoullard/dungeon-revealer/actions/workflows/build-ci.yml/badge.svg)](https://github.com/ACoullard/dungeon-revealer/actions/workflows/build-ci.yml)

A maintained fork of [dungeon-revealer](https://github.com/dungeon-revealer/dungeon-revealer), which is no longer developed. The map renderer was rewritten on PixiJS (large maps load as tiles) and the interface on shadcn/ui.

Dungeon Revealer is an open source self-hosted app for playing pen and paper such as Dungeon and Dragons or Cyberpunk or other tabletop games together.

The main features include revealing game maps to players, moving around tokens on a map, a dice roll chat and sharing notes and images.

Dungeon Revealer supports both desktop clients and mobile clients, such as tablets or phones. It can be used for in person gaming on a local network or for online gaming via the internet.

The original project's [wiki](https://github.com/dungeon-revealer/dungeon-revealer/wiki) has a detailed walkthrough, and its [Discord server](https://discord.gg/dS5khqk) is where the community met. The screenshots below show the original interface.

## What the DM Sees

![alt text](https://user-images.githubusercontent.com/14338007/83942937-68312280-a7f8-11ea-9a63-8307f1c12d50.png "DM's View")

You can protect the DM area by setting a password.

## What the players see

![alt text](https://user-images.githubusercontent.com/14338007/83942940-6e270380-a7f8-11ea-9eb5-ec440ea57c83.png "Player's view")

## Getting Started

### Running with Docker

Images for `linux/amd64` and `linux/arm64` are published to the GitHub Container Registry.

```
docker run -e DM_PASSWORD=<password> -e PC_PASSWORD=<password> -p <PORT>:3000 -v <DATA_DIR>:/usr/src/app/data -d ghcr.io/acoullard/dungeon-revealer:latest
```

- Replace `<password>` with your chosen passwords. Leaving a variable out disables authentication for that section.
- Replace `<PORT>` with your preferred port.
- `<DATA_DIR>` is the directory on the host filesystem in which you want to store the maps and settings. `<DATA_DIR>` **must be an absolute path.** One way to achieve this in linux is to navigate to the directory you want in the terminal and then use `$PWD/data` as `<DATA_DIR>`.

In your browser, go to `<YOUR_IPADDRESS>:<PORT>/dm`. If your players are on the local network, have them go to `<YOUR_IPADDRESS>:<PORT>`.

The `latest` tag follows releases, `dev` follows the master branch. Data directories from dungeon-revealer 1.17 can be used as they are.

### Running from source

With Node.js 24 installed:

```
npm ci
npm run build
DM_PASSWORD=<password> PC_PASSWORD=<password> npm start
```

The server listens on port 3000 and stores its data in `./data` (set `DATA_DIRECTORY` to change it). See [CONTRIBUTING.md](CONTRIBUTING.md) for development.

### Using the app

The app is separated into two sections. One for the dungeon master and one for the players.

#### Dungeon Master

To use dungeon-revealer, the game master and the players must be on the same local network (usually a wifi network). The game master will start the server (see Getting Started), navigate to the server's URL in a web browser, click on the Dungeon Master link, and then enter a password if it is set. At this point, they will be prompted to upload an image file of the map to share with the other players. The other players will navigate to the server using their own browsers (laptop, tablet, or phone) and will remain at the home page. The connection information is displayed in command prompt for convenience.

To clear areas of the map, click and draw on the map. You can switch the brush mode by clicking the "Reveal" or "Shroud" button. Alternatively, you can select an area to clear or shroud by clicking the "Select Area" button. Whenever the game master clears some of the fog of war from the map and it is ready to share with the players, they will click "Send" and the revealed areas of the map will appear in the players' browsers. What appears as a shadow to the DM will appear as pure blackness to players, thus only revealing the cleared sections of the map to them. The "Mark" button will display a circle for a period of time to indicate a point of interest.

To switch to a different map, click "Map Library", and then select one of the maps you have already uploaded and click "Load". The "Live" indicator in the bottom toolbar indicates if the map currently on the dungeon master page is being presented on the player page. the "Stop Sharing" button will blank the player page in preparation for a new map to be loaded.

You can add tokens with the "Token" tool. Click anywhere on the map to place it. Selecting tokens (click, Ctrl+click for several, or with the "Move" tool Shift+drag a box around them; Ctrl+Shift+drag adds to the selection) opens a panel for changing their label, color, size, image, visibility, linked note, linked stat block and DM-only notes; it also shows a short id to tell identical tokens apart. Dragging a selected token moves the whole selection. Right-click a token for copy, paste and delete.

##### Monster compendium

The "Compendium" button opens a browser for monster stat blocks from data in the [5etools](https://5e.tools) JSON format, either an export of its data or homebrew in the same format. No game content ships with dungeon-revealer: in the "Data" tab of the Compendium dialog, choose a folder on the server for 5e (2014) and for 5.5e (2024), e.g. the `data` folder of a copy of 5etools, then import it. With Docker, mount the folders into the container first. Re-import a folder after changing its files. All data types are stored, but only D&D 5e monsters can be browsed, including their `_copy` and template variants, lore and lair actions.

Monsters from books written for the 2024 rules ("5.5e") are shown in the layout of the 2024 books, and folders containing them are marked "5.5e (2024)". With folders of both editions imported, the Data tab shows a "Rules edition" switch: searches and linked stat blocks then use only the folders of the chosen edition. In 5.5e mode, older monsters that have a 2024 reprint in the same folder are left out of searches, as on 5e.tools.

Tokens can be linked to a monster in the token panel. Linking can also set the token's title, size (from the creature size) and image (the creature's 5etools token art, downloaded once into the token image library). A linked token shows a summary in its panel and opens the full stat block in a movable window. Stat blocks are only visible to the DM. Monster art and token images are loaded from 5e.tools, so they need an internet connection.

The "Token Bag" in the bottom toolbar holds tokens to reuse across maps. Right-click a token to add it to the bag, or create one with "New". Right-clicking a monster in the compendium, a stat block window or an open note adds it as a template: a monster's template links its stat block and takes its name, size and token art, and a note's template links the note. There are two kinds:

- **Templates** are stamps: click a template in the bag, then click the map to place as many independent copies as you like (optionally numbered, e.g. "Goblin 1", "Goblin 2"). Each copy can then be edited on its own. Press `Esc` to stop stamping.
- **Unique tokens** are single figures, such as player characters or a recurring villain. Drag one from the bag onto a map to take it out; it can be on several maps, once per map. Its title, color, image, linked note, stat block and DM notes are the same on every map, so editing them on one map updates all others, while position, size, visibility and locks are set per map. "Unlink" in the token panel turns a token back into an ordinary one.

##### Table display

For a TV or monitor that everyone at the table watches, open the server's URL followed by `/display` on it (it uses the player password, which can also be given as `?password=`). It shows the live map as players see it, without toolbars or chat, and can't be panned or zoomed by hand. To choose what it shows, frame the map on your screen and press `G` ("To Display" in the bottom toolbar). The display shows your view cropped to its own aspect ratio, so it never shows more of the map than your screen did. An outline on your map marks what each connected display shows. Each map remembers its last view; until one is sent, displays show the whole map.

##### Shortcuts

| Key                       | Functionality                                                |
| ------------------------- | ------------------------------------------------------------ |
| `V`                       | select move tool.                                            |
| `B`                       | select brush tool.                                           |
| `M`                       | select area tool.                                            |
| `P`                       | select mark tool.                                            |
| `T`                       | select token tool.                                           |
| `X`                       | switch between reveal and shroud.                            |
| `[` / `]`                 | decrease / increase the brush size.                          |
| `W` `A` `S` `D` / arrows  | pan the map while held.                                      |
| Hold `Space` or `Alt`     | drag to pan the map with any tool.                           |
| `Ctrl/Cmd + +` / `-`      | zoom in / out.                                               |
| `Ctrl/Cmd + 0`            | fit the map to the screen.                                   |
| `Shift` + drag            | select the tokens inside a box (move tool).                  |
| `Ctrl/Cmd + Shift` + drag | add the tokens inside a box to the selection.                |
| `Ctrl/Cmd + C`            | copy the selected tokens.                                    |
| `Ctrl/Cmd + V`            | paste the copied tokens at the mouse pointer or view center. |
| `Delete` / `Backspace`    | delete the selected tokens.                                  |
| `Ctrl/Cmd + S`            | push map to players.                                         |
| `G`                       | show the current view on the table displays (live map only). |
| `Esc`                     | cancel the current brush stroke, area or box selection.      |
| `Esc`                     | stop stamping a Token Bag template.                          |

Shortcuts are ignored while typing in a text field or while a dialog is open. Toolbar tooltips show them too.

#### Players

Navigate to the server using a web browser and wait at the home page. (The connection information is displayed in command prompt for convenience.) When the dungeon master is ready, they will push a map to your webpage. You will see either a black screen or a partially covered image. You can zoom in/out and pan the map, also with `W` `A` `S` `D` or the arrow keys, `Ctrl/Cmd + +` / `-` and `Ctrl/Cmd + 0`. On a long click you will place a "point of interest" on the map that will show as a red circle.

## Contributing

See the [CONTRIBUTING.md](CONTRIBUTING.md).
