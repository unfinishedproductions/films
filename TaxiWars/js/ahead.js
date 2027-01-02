// Asks for the files of the opening view all at once, as soon as the page is read. The game asks for the same files one part after the other: by then they lie in the browser's cache or are on their way.
// Only a list of what the start at the Michigan Avenue bridge in 1928 reads (test: a name that is missing or too much costs nothing but its own download). The game never waits for this file.
const YEAR = new URLSearchParams(location.search), asked = YEAR.get('year') || YEAR.get('era') || location.hash.slice(1).split('&')[0], root = new URL('../', import.meta.url).href;
const CODE = 'lib/three.module.min land sky street-ground in-sight pack water canals roads endless-country controls touch travel collisions hud files weapons lib/tree-branching city highways animals traffic neighborhoods downtown road-ends farmland laundry houses riverfront street-paving canal-bridges far-city landmarks lib/addons/loaders/GLTFLoader lib/addons/utils/BufferGeometryUtils city-railroads train-cars famous-buildings building-interiors downtown-buildings building-parts building-sites early-town train-yards service-wagons market-streets market-goods market-wagons figures body car-doors people joints soft-sounds ground plants trees felling corn night player';
const FILES = {
  'map-data/land': 'world.grid town.grid rivers_out.json canals.json places.json streams.json water_stretches.json canal-bridges.json',
  'map-data/shade': 'country-1928.dat',
  'textures': 'noise.png',
  'map-data/downtown': 'water_1928.png mask_1928.png height_1928.png trees.json ground.json tall-ids.json index.json top.dat paving.dat houses.json buildings.dat',
  'map-data/city/shore': 'patches.json north_water_1928.png north_mask_1928.png south_height_1928.png pier_height_1928.png south_mask_1928.png pier_water_1928.png south_water_1928.png pier_mask_1928.png navy_height_1928.png navy_water_1928.png navy_mask_1928.png park_height_1928.png park_water_1928.png park_mask_1928.png goose_water_1928.png goose_height_1928.png goose_mask_1928.png gpark_height_1928.png gpark_water_1928.png gpark_mask_1928.png north_height_1928.png spark_height_1928.png spark_mask_1928.png spark_water_1928.png gpark_lift_1928.png wacker_drop_1928.png city.json city.dat navy.json',
  'map-data/roads': 'outbound-1928.json places.json roads.json',
  'map-data/animals/trails': 'trails.json',
  'map-data/city': 'places.json park-roads.json',
  'textures/sky': 'milkyway.webp moon_relief.webp moon.webp',
  'map-data/sky': 'stars.dat',
  'map-data/city/railroad': 'ground.json rail.json',
  'map-data/city/south-branch': 'ground.json leave-out.json rail.json',
  'map-data/city/buildings': 'replaced.json',
  'map-data/neighborhoods': 'road-ends.dat index.json rails.json far-trees.dat far-houses.dat far-windows.dat',
  'map-data/farmland': 'farmland.json',
  'map-data/neighborhoods/houses': 'lines.dat houses_0_0.dat houses_-1_0.dat houses_-1_-1.dat houses_0_-1.dat',
  'models/downtown': 'lamp.mesh 2_0.mesh 2_-999.mesh 2_1.mesh 1_0.mesh 1_-998.mesh 1_1.mesh 1_2.mesh 1_1002.mesh 2_-1000.mesh 1_-1000.mesh 1_-1998.mesh 1_-999.mesh 2_1001.mesh 2_-1.mesh 2_-1001.mesh 2_-1999.mesh 1_1000.mesh 1_1001.mesh 1_2002.mesh 2_1000.mesh 1_-1.mesh 1_-1001.mesh 2_999.mesh 2_-998.mesh 2_2.mesh 1_-997.mesh 1_3.mesh 1_1003.mesh 2_1002.mesh 2_-2000.mesh 1_-1997.mesh 1_999.mesh 2_-1998.mesh 2_-2001.mesh 2_2001.mesh 2_-2.mesh 2_-1002.mesh 2_-2999.mesh 2_998.mesh 2_2000.mesh 2_-2002.mesh 2_-2998.mesh 2_-997.mesh 2_3.mesh 2_1003.mesh 2_-3000.mesh 2_-3001.mesh 2_-3.mesh 2_-1003.mesh 2_-3002.mesh 2_997.mesh 2_-2003.mesh 2_-3003.mesh 2_-4.mesh 2_-1004.mesh 2_996.mesh 2_-2004.mesh 2_-3004.mesh 2_-5.mesh 2_-1005.mesh 2_995.mesh 2_-2005.mesh 2_-3005.mesh',
  'textures/downtown': 'light.webp bridge-reliefs.webp atlas.webp count.png atlas2.webp count2.png gup.webp glo.webp park.webp stone.webp models.webp doors.webp under.webp',
  'models/churches': 'far.glb.gz holy-name-cathedral.glb.gz',
  'textures/trains': 'canvas.webp enamel.webp enamel-surface.webp brass.webp brass-surface.webp canvas-surface.webp mahogany.webp mahogany-surface.webp oak.webp floor.webp oak-surface.webp rubber-surface.webp headliner.webp rubber.webp floor-surface.webp mohair.webp rattan.webp headliner-surface.webp mohair-surface.webp rattan-surface.webp car-cards.webp',
  'models/trains': 'coach.glb.gz cars.json cars.mesh l-car.glb.gz',
  'map-data/city/lake-elevated': 'line.json',
  'models/cars': 'cars.json milk_wagon.mesh',
  'textures/cars': 'letters.png from-afar-large-color.webp from-afar-large-surface.webp from-afar-large-edges.webp',
  'models/cars-near': 't_touring.mesh milk_wagon.mesh',
  'models/market': 'horse.bin',
  'textures/market': 'market-mask.webp market.webp',
  'map-data/early-days/first-people': 'views.json',
  'map-data/early-days/early-town': 'views.json',
  'map-data/early-days/first-railroads': 'views.json',
  'map-data/animals': 'places.json herds.json',
  'textures/trees': 'leaf-4.webp bark-3.jpg bark-normal-3.jpg bark-close-oak.jpg bark-close-normal-oak.jpg bark-close-bur-oak.jpg bark-close-normal-bur-oak.jpg bark-close-cottonwood.jpg bark-close-normal-cottonwood.jpg bark-close-elm.jpg bark-close-normal-elm.jpg bark-close-hickory.jpg bark-close-normal-hickory.jpg bark-close-maple.jpg bark-close-normal-maple.jpg',
  'models/neighborhood-streets': 'streets_0_-1.mesh streets_-1_-1.mesh streets_0_0.mesh streets_-1_0.mesh streets_-1_1.mesh',
  'map-data/animals/research': 'species.json',
  'models/animals/full/bison': 'bison_cow.json bison_bull.json bison_calf.json',
  'models/animals/full/elk': 'elk_cow.json elk_bull.json',
  'models/animals/full/deer': 'deer_doe.json deer_buck.json deer_fawn.json',
  'models/animals/full/bear': 'bear.json',
  'models/animals/full/wolf': 'wolf.json',
  'models/animals/full/cow': 'cow_roan.json cow_holstein.json cow_red.json cow_jersey.json cow_calf_holstein.json cow_calf_red.json',
  'models/animals/full/beaver': 'beaver.json',
  'map-data/animals/farm': 'farms.json',
  'textures/animals': 'flat.json',
  'textures/ground': 'mud.webp crack.webp thatch.webp clay.webp gravel.webp packed.webp sand.webp crumb.webp litter.webp clay-h.webp sand-h.webp gravel-h.webp packed-h.webp litter-h.webp crumb-h.webp',
  'textures/debris': 'stones.webp stonesh.webp leaves.webp',
  'map-data/traffic/places': '-1_0.dat -1_1.dat 0_0.dat -1_-1.dat 0_-1.dat',
  'map-data/traffic': 'net.dat',
  'models/people': 'player.glb moves.glb.gz',
  'textures/hud': 'bat-stamp.png revolver-stamp.png tommy-stamp.png fist-stamp.png whistle-stamp.png fist.webp grenade-stamp.png',
};
if (YEAR.get('people') !== '0' && (!asked || !/^\d+$/.test(asked) || asked === '1928')) {
  for (const f of CODE.split(' ')) { const l = document.createElement('link'); l.rel = 'modulepreload'; l.href = `${root}js/${f}.js`; document.head.append(l); }
  // the light level of phones and weak graphics chips (as js/main.js decides it, or as it was last time) reads smaller car pictures, lighter animals and fewer pieces of downtown
  const kept = k => { try { return localStorage[k]; } catch { return undefined; } }, want = YEAR.get('q') ?? kept('landQuality') ?? 'auto', low = want === 'auto' ? matchMedia('(pointer:coarse)').matches || /iPhone|iPod|Android.*Mobile/.test(navigator.userAgent) || kept('landLevel') === '0' : !(+want > 0);
  const LESS = /models\/downtown\/1_(-1|-1000|-1001|-1997|-1998|-997|-999|1000|1001|1003|2002|3|999)\.mesh$|holy-name-cathedral|streets_-1_1\.mesh$|places\/-1_1\.dat$/, light = f => LESS.test(f) ? null : f.replace('from-afar-large-', 'from-afar-').replace('models/animals/full/', 'models/animals/light/');
  const all = Object.entries(FILES).flatMap(([d, l]) => l.split(' ').map(f => `${d}/${f}`)).map(f => low ? light(f) : f).filter(Boolean).map(f => root + f); let i = 0;
  // twenty-four at a time, in the order in which the game reads them; what comes is thrown away here, the browser keeps it
  const next = async () => { while (i < all.length) { const u = all[i++]; try { const r = await fetch(u); const b = r.body?.getReader(); if (b) while (!(await b.read()).done); } catch { /* the game asks again itself */ } } };
  for (let k = 0; k < 24; k++) next();
}
