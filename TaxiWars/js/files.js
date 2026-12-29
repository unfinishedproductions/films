// Where the pictures, models and map data are.
// Everything the game loads that is not code lies in three folders beside js: models, textures, map-data.
const folder = name => f => new URL(`../${name}/${f}`, import.meta.url).href;
const modelFile = folder('models'), textureFile = folder('textures'), mapFile = folder('map-data'), soundFile = folder('sounds');

export { mapFile, modelFile, soundFile, textureFile };
