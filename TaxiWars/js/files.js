// Where the pictures, models and map data are.
// Everything the game loads that is not code lies in three folders beside js: models, textures, map-data.
const folder = name => f => new URL(`../${name}/${f}`, import.meta.url).href;
const modelFile = folder('models'), textureFile = folder('textures'), mapFile = folder('map-data'), soundFile = folder('sounds');

/** 3D models that also lie there packed (.glb.gz, made with gzip -9 -k -n FILE.glb; pack a model again after changing it). loadModel(loader, address): like loader.loadAsync(address), with a good third less to download */
const PACKED = /\/(churches\/[\w-]+|people\/moves|trains\/(coach|l-car|streetcar)|cab\/cab|animals\/(full|light)\/.+)\.glb$/;
async function loadModel(loader, url) {
  if (PACKED.test(url) && typeof DecompressionStream !== 'undefined') try {
    const [r, now] = await Promise.all([fetch(url + '.gz'), fetch(url, { method: 'HEAD' }).then(q => q.headers.get('content-length')).catch(() => null)]);
    if (r.ok) { let b = await r.arrayBuffer(); if (new Uint8Array(b, 0, 2)[0] === 31) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); /* some servers unpack it on the way */ if (!now || +now === b.byteLength) return await loader.parseAsync(b, url.slice(0, url.lastIndexOf('/') + 1)); }
  } catch (e) { console.warn('packed model:', url, e); }
  return loader.loadAsync(url);
}

export { loadModel, mapFile, modelFile, soundFile, textureFile };
