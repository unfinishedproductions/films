# Taxi Wars

Chicago in 3D, from the wild land of 1600 to the city of 1928. Built with three.js.

## Put it online with GitHub Desktop

1. In GitHub Desktop open the repository, then Repository, Show in Explorer. A folder opens.
2. Copy everything from the `game` folder into it: `index.html`, `README.md`, `CREDITS.md` and the folders `css`, `js`, `models`, `textures` and `map-data`. When a file is there already, replace it.
3. Back in GitHub Desktop write a word or two under Summary, press Commit to main, then Push origin.
4. Only the first time, on github.com: Settings, Pages, branch `main`, Save. GitHub shows the address of the game. After every push it takes a few minutes until the page is new; then press Ctrl and F5.

The game has to be opened from a web address. A double click on `index.html` on your own computer does not work, because browsers don't let a page on the disk read its own folders.

## Playing

Move the mouse to look around. W A S D to move or drive, Shift to run, F to fly, E to use things, Esc or M for the menu (years, places, weather, mouse look on or off).

## Folders

| Folder | What is in it |
|---|---|
| `index.html` | the page itself, nothing else |
| `css` | how the menu and the text on the screen look |
| `js` | all code, one file for each part of the game, see below |
| `models` | 3D models: `animals`, `birds`, `cab`, `cars`, `trains`, `early-days` (fort, camp, farms, canoes), `downtown`, `neighborhood-streets` |
| `textures` | pictures: `ground`, `trees`, `sky`, `animals`, `birds`, `cars`, `early-days`, `downtown`, `neighborhoods`, `debris` |
| `sounds` | recordings: `corn.mp3` |
| `map-data` | where things are: `land` and `relief` (heights, rivers), `roads`, `trails`, `early-days`, `city`, `downtown`, `neighborhoods`, `traffic`, `animals`, `sky` (stars) |

`js/files.js` is the one place that says where the four folders are.

## Which code file is which

| File in `js` | What is in it |
|---|---|
| `main.js` | loads the parts in order, walking and flying, years and places, the loop that draws every frame |
| `controls.js`, `touch.js` | mouse look and menu; fingers: the stick under the thumb, swipes on his body and on the car |
| `player.js`, `figures.js`, `body.js`, `joints.js` | the man: where he goes and the camera; his skeleton and recorded motion; blows, kicks, crouching and crawling made on the spot; how far every joint may go |
| `car-doors.js`, `people.js`, `soft-sounds.js` | getting into a car and out of it, doors, sitting at the wheel; the drivers who are pulled out; the sound of doors and blows |
| `land.js`, `ground.js`, `plants.js`, `trees.js`, `roads.js` | heights and rivers; soil, ruts, stones and dunes; grass, flowers and reeds; trees; dirt roads and trails |
| `endless-country.js` | the land past the edge of the map |
| `farmland.js`, `corn.js` | where fields and farms lie; the corn and vegetables that stand in them, the lanes a car leaves, their sound |
| `water.js`, `sky.js`, `animals.js` | water; sun, clouds, weather and shade; animals and birds |
| `early-days.js`, `early-town.js`, `first-railroads.js` | first people and Fort Dearborn; the town of 1830 to 1871; its railroads |
| `city.js`, `downtown.js`, `neighborhoods.js`, `city-railroads.js` | the city of 1928 and its parts |
| `building-parts.js`, `famous-buildings.js`, `building-interiors.js`, `landmarks.js` | windows and ornaments; the buildings of Michigan Avenue; their rooms; the church on LaSalle Street and the Water Tower |
| `traffic.js`, `cab.js` | cars and streets of 1928; driving the cab and any car taken from the street |
| `lib` | three.js, which draws everything (not ours) |

Every file begins with a list of its sections. Search for a section's name to jump to it.

`.webp`, `.png`, `.jpg` are pictures, `.js` is code, `.glb` and `.mesh` are 3D models, `.json` and `.dat` are lists of numbers.
