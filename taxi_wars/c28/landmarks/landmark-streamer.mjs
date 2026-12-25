/** A landmark uses a single world transform across all geometry tiers.
 * Feed update() from the game's existing tile scheduler or movement tick.
 */
export function createLandmarkStreamer({ root, loader, record, assetBase, baseURL, loadAsset, prepareScene }) {
  const slots = new Map();
  let disposed=false,activeExterior=null,activeRoom=null,wantsRoom=false,roomToken=0,transition=null;
  const urlFor = file => typeof assetBase==='function'?assetBase(file):new URL(file,baseURL||assetBase||import.meta.url).href;

  function disposeTree(obj) {
    const geometries = new Set(), materials = new Set(), textures = new Set();
    obj.traverse(o => {
      if(o.geometry)geometries.add(o.geometry);
      if(o.material)for(const m of [].concat(o.material))materials.add(m);
    });
    for(const m of materials){
      for(const t of Object.values(m))if(t?.isTexture)textures.add(t);
      m.dispose();
    }
    for(const t of textures){t.source?.data?.close?.();t.dispose();}
    for(const g of geometries)g.dispose();
  }
  function hide(layer){
    if(!layer)return;
    const {scene,fade,casters}=slots.get(layer);
    fade.value=1;
    for(const mesh of casters)mesh.castShadow=true;
    scene.visible=false;root.remove(scene);
  }
  function tick(dt){
    if(!transition)return;
    const {from,to}=transition,old=slots.get(from),next=slots.get(to);
    const t=transition.t=Math.min(1,transition.t+dt/.65);
    const p=t*t*(3-2*t);
    old.fade.value=p-1;next.fade.value=p;
    const shadowChanged=t>=.5&&!transition.shadowSwapped;
    if(shadowChanged){
      for(const mesh of old.casters)mesh.castShadow=false;
      for(const mesh of next.casters)mesh.castShadow=true;
      transition.shadowSwapped=true;
    }
    if(t===1){hide(from);transition=null;}
    return shadowChanged;
  }
  function attach(layer,entering=false){
    const slot=slots.get(layer);
    if(!slot?.scene) return;
    if(layer.startsWith('interior')){
      if(activeRoom===layer)return;
      hide(activeRoom);
      activeRoom=layer;root.add(slot.scene);slot.scene.visible=wantsRoom;return;
    }
    if(layer===activeExterior)return;
    if(transition){if(!entering)return;tick(.65);}
    if(activeExterior){
      transition={from:activeExterior,to:layer,t:0,shadowSwapped:false};
      slot.fade.value=0;
      for(const mesh of slot.casters)mesh.castShadow=false;
    }
    activeExterior=layer;root.add(slot.scene);slot.scene.visible=true;
  }
  function request(layer){
    if(disposed)return Promise.reject(new Error('Landmark was disposed'));
    if(slots.has(layer))return slots.get(layer).promise;
    const file=record.layers[layer].file, slot={scene:null, promise:null, fade:{value:1}, casters:[]};
    slots.set(layer,slot);
    slot.promise=Promise.resolve().then(()=>loadAsset?loadAsset(layer,file):loader.loadAsync(urlFor(file)))
      .then(async asset=>{
        const scene=asset.scene ?? asset;
        if(disposed){disposeTree(scene);throw new Error('Landmark was disposed during load');}
        scene.name=record.id+'/'+layer;
        const exterior=layer.startsWith('exterior'),seen=new Set();
        scene.visible=false;scene.traverse(o=>{
          if(!o.isMesh)return;
          const materials=[].concat(o.material||[]);
          const glass=/stained-glass/i.test(o.name)||materials.some(m=>m.userData?.pane||/stained-glass/i.test(m.name??''));
          o.castShadow=layer!=='exterior-far'&&!glass;
          o.receiveShadow=layer!=='exterior-far';
          if(o.castShadow)slot.casters.push(o);
          if(exterior)for(const material of materials){
            if(seen.has(material))continue;
            seen.add(material);
            const prior=material.onBeforeCompile,key=material.customProgramCacheKey();
            material.customProgramCacheKey=()=>key+'-church-lod-dither';
            material.onBeforeCompile=(shader,renderer)=>{
              prior.call(material,shader,renderer);
              shader.uniforms.churchLodFade=slot.fade;
              shader.fragmentShader='uniform float churchLodFade;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
                if(abs(churchLodFade)<1.0){
                  float d=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
                  if(churchLodFade<0.0 ? d<1.0+churchLodFade : d>=churchLodFade)discard;
                }`);
            };
          }
        });
        try{if(prepareScene)await prepareScene(scene,layer);}
        catch(error){disposeTree(scene);throw error;}
        if(disposed){disposeTree(scene);throw new Error('Landmark was disposed during prep');}
        slot.scene=scene;return scene;
      })
      .catch(error=>{slots.delete(layer);throw error;});
    return slot.promise;
  }
  async function show(layer){
    const scene=await request(layer);
    attach(layer);return scene;
  }
  function update({distance=Infinity,nearDistance=75,detailDistance=0}={}){
    if(disposed||wantsRoom)return Promise.resolve();
    const far='exterior-far',drive='exterior-drive',detail='exterior-detail';
    const target=detailDistance&&distance<detailDistance+(activeExterior===detail?8:0)?detail:
      distance<nearDistance+(activeExterior===drive?8:0)?drive:far;
    if(slots.get(target)?.scene)attach(target);
    else if(target===detail&&(!activeExterior||activeExterior===far)&&slots.get(drive)?.scene)attach(drive);
    if(!activeExterior&&!slots.has(far))request(far).then(()=>{if(!activeExterior)attach(far);}).catch(console.warn);
    if(distance<230&&!slots.get(drive)?.scene)return request(drive);
    if(detailDistance&&distance<85&&!slots.get(detail)?.scene)return request(detail);
    return Promise.resolve();
  }
  function interiorPair(quality){
    const room=quality==='walk'&&record.layers['interior-walk']?'interior-walk':'interior';
    return [room==='interior-walk'?'exterior-drive':'exterior-detail',room];
  }
  function preloadInterior({quality='detail'}={}){
    return Promise.all(interiorPair(quality).map(layer=>request(layer)));
  }
  async function enter({quality='detail',keepExterior=false}={}){
    wantsRoom=true;const token=++roomToken;
    const [exterior,layer]=interiorPair(quality);
    try{
      const pair=await preloadInterior({quality});
      if(wantsRoom&&token===roomToken){if(!keepExterior||!activeExterior||activeExterior==='exterior-far')attach(exterior,true);attach(layer);}
      return pair;
    }catch(error){if(token===roomToken)wantsRoom=false;throw error;}
  }
  async function leave(){
    wantsRoom=false;++roomToken;
    hide(activeRoom);activeRoom=null;
  }
  function releaseHidden(){
    if(transition)return false;
    for(const [layer,{scene}] of slots){
      if(!scene||layer===activeExterior||layer===activeRoom||layer==='exterior-far')continue;
      slots.delete(layer);disposeTree(scene);
    }
    return true;
  }
  function dispose(){
    disposed=true;
    for(const {scene} of slots.values())if(scene){root.remove(scene);disposeTree(scene);}
    slots.clear();
  }
  return {update, tick, preloadInterior, enter, leave, request, show, releaseHidden, dispose, get exterior(){return activeExterior;}};
}
