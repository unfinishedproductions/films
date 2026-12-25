// Parallel JSON & manifest loader for Taxi Wars 1928 (modular GitHub build)
const MANIFEST = [
  [
    "TW_HORSEDATA",
    "./data/horse_data.json",
    true
  ],
  [
    "TW_FABRICS",
    "./data/fabrics_manifest.json",
    false
  ],
  [
    "SIGN_FALLS",
    "./data/sign_falls.json",
    true
  ],
  [
    "FADE",
    "./data/fade.json",
    false
  ],
  [
    "RAIL_NORTH",
    "./data/rail_north.json",
    false
  ],
  [
    "YARD_DESIGN",
    "./data/yard_design.json",
    false
  ],
  [
    "NET",
    "./data/net.json",
    false
  ],
  [
    "BLDG",
    "./data/bldg.json",
    false
  ],
  [
    "PARK",
    "./data/park.json",
    false
  ],
  [
    "DRAWN_DATA",
    "./data/drawn_data.json",
    false
  ],
  [
    "RECIPES",
    "./data/recipes.json",
    false
  ],
  [
    "COUNTRY",
    "./data/country.json",
    false
  ],
  [
    "hamlets",
    "./data/hamlets.json",
    false
  ]
];

export async function loadGameData(isCountrysideLab) {
  const out = {};
  await Promise.all(MANIFEST.map(async ([key, url, nullInLab]) => {
    if (isCountrysideLab && nullInLab) { out[key] = null; return; }
    const res = await fetch(url);
    if (!res.ok) throw new Error('Failed to load ' + url + ' (' + res.status + ')');
    out[key] = await res.json();
  }));
  return out;
}
