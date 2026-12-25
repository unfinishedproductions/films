function makeFloorFinish(T,renderer,type,mobile,config,root) {
  const mirror=new T.PerspectiveCamera();
  const basis=new T.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);
  const plane=new T.Plane(), lower=new T.Plane(), eye=new T.Vector3(), look=new T.Vector3(), up=new T.Vector3();
  const lastEye=new T.Vector3(),lastDirection=new T.Vector3(),lastSun=new T.Vector3();
  const orientation=new T.Quaternion(),clip=new T.Vector4(),edge=new T.Vector4();
  const floors=new Set();
  const uniforms={
    landmarkFloorTexture:{value:null}, landmarkFloorMatrix:{value:new T.Matrix4()},landmarkFloorOn:{value:0},
    landmarkFloorSourceZ:{value:config.sourceZ}, landmarkFloorNormal:{value:new T.Vector3(0,1,0)}
  };
  let target=null,width=2,heightPixels=2,lastAt=-Infinity;
  const visible=mesh=>{
    for(let parent=mesh;parent;parent=parent.parent)if(!parent.visible)return false;
    return true;
  };
  function update(scene,cam,blend,sun){
    uniforms.landmarkFloorOn.value=0;
    if(blend<.03||!floors.size)return;
    const active=[...floors].filter(visible);
    if(!active.length)return;
    cam.updateMatrixWorld();
    cam.getWorldPosition(eye);
    cam.getWorldDirection(look);
    root?.updateWorldMatrix(true,false);
    plane.setComponents(0,1,0,-config.floor);
    if(root)plane.applyMatrix4(root.matrixWorld);
    if(plane.distanceToPoint(eye)<.12)return;
    const now=performance.now();
    const changed=lastEye.distanceToSquared(eye)>.0005||lastDirection.distanceToSquared(look)>.00045||
        (sun&&lastSun.distanceToSquared(sun)>.00001);
    if(!target||changed&&now-lastAt>(mobile?162:94)){
      if(!target){
        target=new T.WebGLRenderTarget(width,heightPixels,{type,depthBuffer:true,
            minFilter:T.LinearFilter,magFilter:T.LinearFilter});
        uniforms.landmarkFloorTexture.value=target.texture;
      }
      const n=plane.normal;
      uniforms.landmarkFloorNormal.value.copy(n);
      lastEye.copy(eye);lastDirection.copy(look);
      if(sun)lastSun.copy(sun);
      eye.addScaledVector(n,-2*plane.distanceToPoint(eye));
      look.reflect(n).add(eye);
      cam.getWorldQuaternion(orientation);up.set(0,1,0).applyQuaternion(orientation).reflect(n);
      mirror.position.copy(eye);mirror.up.copy(up);
      mirror.near=cam.near;mirror.far=cam.far;mirror.lookAt(look);
      mirror.updateMatrixWorld();
      mirror.projectionMatrix.copy(cam.projectionMatrix);
      uniforms.landmarkFloorMatrix.value.copy(basis).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse);
      lower.copy(plane);lower.constant-=.011;
      lower.applyMatrix4(mirror.matrixWorldInverse);
      clip.set(lower.normal.x,lower.normal.y,lower.normal.z,lower.constant);
      const m=mirror.projectionMatrix.elements;
      edge.set((Math.sign(clip.x)+m[8])/m[0],(Math.sign(clip.y)+m[9])/m[5],-1,(1+m[10])/m[14]);
      const divisor=clip.dot(edge);
      if(Math.abs(divisor)<.00001)return;
      clip.multiplyScalar(2/divisor);
      m[2]=clip.x;m[6]=clip.y;m[10]=clip.z+1-.002;m[14]=clip.w;
      mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
      const previous=renderer.getRenderTarget();
      const shadows=renderer.shadowMap.needsUpdate;
      const children=scene.children;
      if(root?.parent===scene)scene.children=children.filter(o=>o===root||o.isLight||
        (o.userData.twg&&o.position.distanceToSquared(cam.position)<75**2));
      for(const mesh of active)mesh.visible=false;
      renderer.shadowMap.needsUpdate=false;
      try{renderer.setRenderTarget(target);renderer.render(scene,mirror);}
      finally{
        scene.children=children;
        renderer.shadowMap.needsUpdate=shadows;
        for(const mesh of active)mesh.visible=true;
        renderer.setRenderTarget(previous);
      }
      lastAt=now;
    }
    uniforms.landmarkFloorOn.value=Number.isFinite(lastAt)*blend;
  }
  function resize(w,h){
    width=mobile?300:480;
    heightPixels=Math.max(128,Math.min(mobile?540:850,Math.round(width*h/Math.max(1,w))));
    target?.setSize(width,heightPixels);
    lastAt=-Infinity;
    lastEye.set(1e9,1e9,1e9);
  }
  function shade(shader){
    Object.assign(shader.uniforms,uniforms);
    shader.fragmentShader=`
      uniform sampler2D landmarkFloorTexture;
      uniform mat4 landmarkFloorMatrix;
      uniform vec3 landmarkFloorNormal;
      uniform float landmarkFloorOn,landmarkFloorSourceZ;
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 marble=(worldToLandmark*vec4(lightP,1.)).xyz;
      marble.z+=landmarkFloorSourceZ;
      vec2 tileUV=vec2(marble.x+marble.z,marble.z-marble.x)*.79;
      vec2 cell=floor(tileUV),joint=min(fract(tileUV),1.-fract(tileUV));
      float hash=fract(sin(dot(cell,vec2(53.3,91.7)))*4234.2);
      float grout=1.-smoothstep(0.,max(.015,fwidth(tileUV.x)+fwidth(tileUV.y)),min(joint.x,joint.y));
      vec3 floorTone=vec3(.84,.80,.72)*mix(.82,1.03,hash);
      float x=abs(marble.x);
      float inlay=max(1.-smoothstep(.035,.061,abs(x-1.36)),1.-smoothstep(.065,.092,abs(x-1.54)));
      floorTone=mix(floorTone,vec3(.19,.23,.20),inlay);
      floorTone=mix(floorTone,vec3(.29,.28,.24),grout*.67);
      diffuseColor.rgb*=floorTone;
    `).replace('#include <opaque_fragment>',`
      if(landmarkFloorOn>.01){
        vec4 projected=landmarkFloorMatrix*vec4(lightP,1.);
        vec2 ruv=projected.xy/max(.0001,projected.w);
        vec2 ripple=vec2(sin(marble.z*19.+marble.x*11.),sin(marble.z*13.-marble.x*8.))*.0007;
        vec3 reflected=texture2D(landmarkFloorTexture,ruv+ripple).rgb*.48+
            texture2D(landmarkFloorTexture,ruv+vec2(.0018,.0014)+ripple).rgb*.28+
            texture2D(landmarkFloorTexture,ruv-vec2(.0016,.0012)).rgb*.24;
        float grazing=pow(1.-clamp(dot(normalize(cameraPosition-lightP),landmarkFloorNormal),0.,1.),2.3);
        outgoingLight=mix(outgoingLight,reflected,clamp(.065+.36*grazing,0.,.42)*landmarkFloorOn);
      }
      #include <opaque_fragment>
    `);
  }
  return {add:mesh=>floors.add(mesh),shade,resize,update,dispose:()=>target?.dispose()};
}

/**
 * Indoor lighting for the WebGL landmark viewer.
 * Sun vectors point toward the sun. Probe coordinates are in landmark meters.
 */
const maryOpticalGLSL = "\nuniform vec3 solarDirection;\nuniform sampler2D paneTransmission;\nuniform float stainedPower;\nfloat archedOpening(vec2 uv,float cap){\n  vec2 shoulder=vec2((uv.x-.5)*2.,max(0.,(uv.y-1.+cap)/cap));\n  vec2 inset=min(uv,1.-uv);\n  return smoothstep(.0,.015,min(inset.x,inset.y))*(1.-smoothstep(.969,1.,dot(shoulder,shoulder)));\n}\nfloat roundOpening(vec2 uv){return 1.-smoothstep(.242,.25,dot(uv-.5,uv-.5));}\nvec3 paneColor(vec2 uv,float tile){\n  vec2 local=clamp(uv,.012,.988);\n  return texture2D(paneTransmission,(vec2(mod(tile,8.),3.-floor(tile/8.))+local)/vec2(8.,4.)).rgb;\n}\nvec4 paneAt(vec2 uv,float tile,float mask,float travel){\n  // The angular diameter of the sun widens the penumbra farther from the window.\n  vec2 blur=min(vec2(.029),vec2(.00085,.00065)*travel);\n  vec3 c=paneColor(uv,tile)*.54;\n  c+=.115*(paneColor(uv+blur,tile)+paneColor(uv-blur,tile)+paneColor(uv+vec2(blur.x,-blur.y),tile)+paneColor(uv+vec2(-blur.x,blur.y),tile));\n  return vec4(c,mask);\n}\nfloat insideChurch(vec3 p){\n  float halfWidth=p.z>=-1.2?13.085:(p.z>=-18.8?18.80:8.82);\n  float back=p.z< -30.7?8.82-length(vec2(p.x,p.z+30.7)):halfWidth-abs(p.x);\n  float footprint=min(min(halfWidth-abs(p.x),back),29.10-p.z);\n  return smoothstep(-.08,.14,footprint)*smoothstep(-.55,-.02,p.y)*(1.-smoothstep(39.,40.5,p.y));\n}\nvec4 transmittedSun(vec3 p){\n  vec3 sun=solarDirection;\n  if(sun.y<.012)return vec4(0.);\n  float side=sun.x<0.?-1.:1.,ax=abs(sun.x);\n  if(ax>.065){\n    float t=(side*8.365-p.x)/sun.x;\n    if(t>0.){\n      vec2 q=p.zy+sun.zy*t;\n      float j=clamp(floor((20.9-q.x)/6.2+.5),0.,3.);\n      float bay=20.9-6.2*j-(j>2.5?.2:0.);\n      vec2 uv=vec2(.5-side*(q.x-bay)/2.95,(q.y-12.56)/3.605);\n      float cover=archedOpening(uv,1.475/3.605);\n      if(cover>.0)return paneAt(uv,side<0.?17.:18.,cover,t);\n    }\n    t=(side*13.19-p.x)/sun.x;\n    if(t>0.){\n      vec2 q=p.zy+sun.zy*t;\n      float j=clamp(floor((26.9-q.x)/6.2+.5),0.,4.);\n      float bay=26.9-6.2*j+(j>.5&&j<3.5?.2:0.);\n      vec2 uv=vec2(.5-side*(q.x-bay)/2.75,(q.y-2.95)/5.55);\n      float cover=archedOpening(uv,1.375/5.55);\n      if(cover>.0)return paneAt(uv,side<0.?j:13.-j,cover,t);\n    }\n    t=(side*18.885-p.x)/sun.x;\n    if(t>0.){\n      vec2 q=p.zy+sun.zy*t;\n      vec2 uv=vec2(.5-side*(q.x+10.)/7.4,.5+(q.y-14.1)/7.4);\n      float cover=roundOpening(uv);\n      if(cover>.0)return paneAt(uv,side<0.?15.:16.,cover,t);\n    }\n    t=(side*8.89-p.x)/sun.x;\n    if(t>0.){\n      vec2 q=p.zy+sun.zy*t;\n      float j=q.x< -24.775?1.:0.;\n      vec2 uv=vec2(.5-side*(q.x+21.8+5.95*j)/2.6,(q.y-3.35)/5.9);\n      float cover=archedOpening(uv,1.30/5.9);\n      if(cover>.0)return paneAt(uv,side<0.?5.+j:8.-j,cover,t);\n    }\n  }\n  if(sun.z>.06){\n    float t=(28.878-p.z)/sun.z;\n    vec2 uv=.5+vec2(-(p.x+sun.x*t),p.y+sun.y*t-15.8)/4.76;\n    float cover=roundOpening(uv);\n    if(t>0.&&cover>.0)return paneAt(uv,14.,cover,t);\n  }\n  // Intersect the drum radially, then resolve the real planar face and its aperture.\n  vec2 rel=p.xz-vec2(0.,-10.),dir=sun.xz;\n  float a=dot(dir,dir),b=dot(rel,dir),disc=b*b-a*(dot(rel,rel)-8.72*8.72);\n  if(a>.035&&disc>0.){\n    float t=(-b+sqrt(disc))/a,y=p.y+t*sun.y;\n    if(t>0.&&y>23.5&&y<29.4){\n      vec2 hit=rel+t*dir;float stepAngle=.52359878;\n      float j=mod(floor(atan(hit.x,hit.y)/stepAngle+.5)+12.,12.);\n      vec2 outward=vec2(sin(j*stepAngle),cos(j*stepAngle));\n      float rate=dot(dir,outward);\n      if(rate>.1){\n        float tf=(8.72-dot(rel,outward))/rate;\n        vec2 q=rel+tf*dir;\n        vec2 uv=vec2(.5-dot(q,vec2(outward.y,-outward.x))/2.35,(p.y+tf*sun.y-24.15)/4.575);\n        float cover=archedOpening(uv,1.175/4.575);\n        if(tf>0.&&cover>.0)return paneAt(uv,20.+j,cover,tf);\n      }\n    }\n  }\n  return vec4(0.);\n}\n";
const maryVertexLightGLSL = "float roomWeight=insideChurch(churchPoint);\n      vec4 transmitted=vec4(0.);\n      if(roomWeight>.001)transmitted=transmittedSun(churchPoint);\n      vec3 windowFilter=mix(vec3(1.),transmitted.rgb*1.56,transmitted.a);\n      ";
const maryIndirectGLSL = "\n      #include <aomap_fragment>\n      if(roomWeight>.001){\n        vec3 wn=normalize(mat3(worldToChurch)*inverseTransformDirection(normal,viewMatrix));\n        float border=churchPoint.z>=-1.2?13.085:(churchPoint.z>=-18.8?18.80:8.82);\n        float inset=max(0.,border-abs(churchPoint.x));\n        float gallery=smoothstep(22.55,23.65,churchPoint.z)*(1.-smoothstep(4.6,6.,churchPoint.y));\n        float skyAccess=.23+.30*smoothstep(1.,17.,churchPoint.y)+.20*exp(-.30*inset);\n        skyAccess*=1.-.75*gallery;\n        reflectedLight.indirectDiffuse*=mix(vec3(1.),vec3(.74,.86,1.10)*skyAccess,roomWeight);\n        // Diffuse skylight admitted by the nearest leaded opening.\n        float bay=clamp(floor((26.9-churchPoint.z)/6.2+.5),0.,4.);\n        float zwin=26.9-6.2*bay+(bay>.5&&bay<3.5?.2:0.);\n        bool transept=churchPoint.z< -1.2&&churchPoint.z> -18.8;\n        bool choir=churchPoint.z<=-18.8;\n        float nearestSide=churchPoint.x<0.?-1.:1.;\n        float paneX=transept?18.88:(choir?8.88:13.18);\n        float paneY=transept?14.1:(choir?6.3:5.72);\n        float paneZ=transept?-10.:(choir?(churchPoint.z< -24.775?-27.75:-21.8):zwin);\n        vec3 toWindow=vec3(nearestSide*paneX,paneY,paneZ)-churchPoint;\n        float skyDiffuse=(.17+.83*max(0.,dot(wn,normalize(toWindow+vec3(.0001)))))/(1.+dot(toWindow,toWindow)*.078);\n        vec3 skylight=vec3(.27,.41,.65)*skyDiffuse;\n        // The low-frequency return from the nearby sunlit floor and stone keeps the shadow side legible.\n        vec3 bounce=transmitted.rgb*transmitted.a*vec3(.17,.155,.14)*stainedPower;\n        reflectedLight.indirectDiffuse+=roomWeight*diffuseColor.rgb*(skylight+bounce);\n      }";
const maryBeamGLSL = " vec3 beam(vec3 ray,float travel,vec3 origin,vec2 apertureSize,float tile,float cap,float extent,vec3 inward,vec3 along){\n   // In sheared window space a shaft is an ordinary box. Clip it against the\n   // scene depth before sampling any haze, so a foreground pier hides the beam.\n   float incidence=-dot(solarDirection,inward);if(incidence<.065)return vec3(0.);\n   vec2 shear=vec2(dot(solarDirection,along),solarDirection.y)/incidence;\n   vec3 offset=eye-origin;\n   float d0=dot(offset,inward),dv=dot(ray,inward);\n   vec3 p=vec3(vec2(dot(offset,along),offset.y)+d0*shear,d0);\n   vec3 v=vec3(vec2(dot(ray,along),ray.y)+dv*shear,dv);\n   vec3 inv=vec3(v.x<0.?-1.:1.,v.y<0.?-1.:1.,v.z<0.?-1.:1.)/max(abs(v),vec3(.00001));\n   vec3 tA=(vec3(-apertureSize*.5,.05)-p)*inv,tB=(vec3(apertureSize*.5,extent)-p)*inv;\n   vec3 tMin=min(tA,tB),tMax=max(tA,tB);\n   float inT=max(0.,max(tMin.x,max(tMin.y,tMin.z))),outT=min(travel,min(tMax.x,min(tMax.y,tMax.z)));\n   float span=outT-inT;if(!(span>.001))return vec3(0.);\n   vec3 sum=vec3(0.);\n   const int steps=MARY_AIR_STEPS;\n   for(int j=0;j<steps;j++){\n     float t=inT+(float(j)+.5)*span/float(steps);\n     vec3 b=p+t*v,world=eye+t*ray;vec2 uv=b.xy/apertureSize+.5;\n     float contour;\n     if(cap<0.)contour=1.-smoothstep(.217,.25,dot(uv-.5,uv-.5));\n     else{vec2 a=vec2(2.*(uv.x-.5),max(0.,(uv.y-1.+cap)/cap));vec2 edge=min(uv,1.-uv);contour=smoothstep(.0,.065,min(edge.x,edge.y))*(1.-smoothstep(.89,1.,dot(a,a)));}\n     vec2 atlasUV=(vec2(mod(tile,8.),3.-floor(tile/8.))+clamp(uv,.012,.988))/vec2(8.,4.);\n     vec3 dye=texture2D(stainedAtlas,atlasUV).rgb;\n     float fade=exp(-clamp(b.z,0.,extent)*.028)*smoothstep(.0,.3,world.y);\n     sum+=dye*contour*fade*sunVisibility(world);\n   }\n   return sum*min(span,50.)/float(steps);\n }\n";
const maryAtmosphereGLSL = "     float side=solarDirection.x<0.?-1.:1.;\n     vec3 inward=vec3(-side,0.,0.),along=vec3(0.,0.,-side);\n     vec3 shafts=beam(ray,path,vec3(side*18.885,14.1,-10.),vec2(7.4),side<0.?15.:16.,-1.,37.,inward,along);\n     for(int i=0;i<5;i++){\n       float id=float(i),z=26.9-6.2*id+(i>0&&i<4?.2:0.);\n       shafts+=beam(ray,path,vec3(side*13.19,5.725,z),vec2(2.75,5.55),side<0.?id:13.-id,1.375/5.55,26.,inward,along);\n       if(i>0)shafts+=beam(ray,path,vec3(side*8.365,14.3625,z),vec2(2.95,3.605),side<0.?17.:18.,1.475/3.605,32.,inward,along);\n     }\n     for(int k=0;k<2;k++){\n       float j=float(k);shafts+=beam(ray,path,vec3(side*8.89,6.3,-21.8-5.95*j),vec2(2.6,5.9),side<0.?5.+j:8.-j,1.3/5.9,18.,inward,along);\n     }\n     if(solarDirection.z>.065)shafts+=beam(ray,path,vec3(0.,15.8,28.878),vec2(4.76),14.,-1.,36.,vec3(0.,0.,-1.),vec3(-1.,0.,0.));\n     if(all(greaterThanEqual(shafts,vec3(0.)))&&all(lessThan(shafts,vec3(200.)))){\n       float phase=.70+.85*pow(max(0.,dot(ray,solarDirection)),3.);\n       color+=shafts*solarTint*air*(.054*phase);\n     }\n";

/** The source church's daylight and atmosphere, evaluated in church space. */
function makeMaryOriginalLighting(T,renderer,{root,finish,maxPixelCount=530000}={}){
  const mobile=globalThis.matchMedia?.('(pointer: coarse)').matches??false;
  const hdr=renderer.extensions.has('EXT_color_buffer_float');
  const type=hdr?T.HalfFloatType:T.UnsignedByteType;
  const floor=makeFloorFinish(T,renderer,type,mobile,finish,root);
  const visible=new WeakMap();
  const target=new T.WebGLRenderTarget(2,2,{type,depthTexture:new T.DepthTexture(2,2,T.UnsignedIntType)});
  const shafts=new T.WebGLRenderTarget(2,2,{type,depthBuffer:false});
  const worldToLandmark=new T.Matrix4(), worldToChurch=new T.Matrix4(), churchToWorld=new T.Matrix4();
  const originShift=new T.Matrix4().makeTranslation(0,-1.38,finish.sourceZ);
  const basis=new T.Matrix4();
  const uvStep={value:new T.Vector2(1,1)};
  const state={
    colorView:{value:target.texture},depthView:{value:target.depthTexture},shaftView:{value:shafts.texture},
    solarDirection:{value:new T.Vector3(-.7,.6,-.4).normalize()},solarTint:{value:new T.Color(1,.82,.64)},
    paneTransmission:{value:null},stainedAtlas:{value:null},stainedPower:{value:0},opticsReady:{value:0},
    iVP:{value:new T.Matrix4()},eye:{value:new T.Vector3()},air:{value:0},
    sunDepth:{value:null},sunMatrix:{value:new T.Matrix4()},sunDepthReady:{value:0},
    worldToLandmark:{value:worldToLandmark},worldToChurch:{value:worldToChurch},
    stepUV:uvStep,clip:{value:new T.Vector2(.10,430)},airSize:{value:new T.Vector2(1,1)}
  };
  function useOriginalOptics(texture){
    state.paneTransmission.value?.image?.close?.();
    state.paneTransmission.value?.dispose();
    texture.colorSpace=T.SRGBColorSpace;
    texture.generateMipmaps=false;
    texture.minFilter=texture.magFilter=T.LinearFilter;
    texture.needsUpdate=true;
    state.paneTransmission.value=state.stainedAtlas.value=texture;
    state.opticsReady.value=1;
  }
  function attachGlass(material){
    const prior=material.onBeforeCompile,key=material.customProgramCacheKey();
    material.color.setRGB(1,1,1);
    material.customProgramCacheKey=()=>key+'-mary-original-glass';
    material.onBeforeCompile=(shader,r)=>{
      prior.call(material,shader,r);
      shader.uniforms.marySun=state.solarDirection;
      shader.uniforms.worldToChurch=state.worldToChurch;
      shader.fragmentShader=`
        uniform vec3 marySun;
        uniform mat4 worldToChurch;
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 srcEye=(worldToChurch*vec4(cameraPosition,1.)).xyz;
        float away=clamp(smoothstep(14.,25.,abs(srcEye.x))+smoothstep(29.,40.,srcEye.z)+smoothstep(39.,50.,-srcEye.z),0.,1.);
        float peak=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
        vec3 jewel=pow(clamp(outgoingLight/max(peak,.0001),0.,1.),vec3(1.16))*peak;
        float daylight=1.48+1.74*smoothstep(.005,.48,marySun.y);
        outgoingLight=mix(jewel*daylight,outgoingLight*vec3(.53,.60,.65),away);
        #include <opaque_fragment>
      `);
    };
    material.needsUpdate=true;
  }
  function attach(mesh,{portal=false}={}){
    for(const material of [].concat(mesh.material||[])){
      if(material.name==='floor'){floor.add(mesh);}
      if(visible.has(material))continue;
      visible.set(material,true);
      if(material.isMeshBasicMaterial&&material.map&&/stained-glass/i.test(mesh.name+' '+material.name)){
        attachGlass(material);
        continue;
      }
      if(!material.isMeshStandardMaterial)continue;
      const prior=material.onBeforeCompile,key=material.customProgramCacheKey(),isFloor=material.name==='floor';
      material.customProgramCacheKey=()=>key+'-mary-original-light-'+isFloor+'-'+portal;
      material.onBeforeCompile=(shader,r)=>{
        prior.call(material,shader,r);
        for(const name of ['worldToChurch','worldToLandmark','solarDirection','paneTransmission','stainedPower','opticsReady'])
          shader.uniforms[name]=state[name];
        shader.vertexShader='varying vec3 lightP;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',`
          #include <worldpos_vertex>
          vec4 localPosition=vec4(transformed,1.);
          #ifdef USE_BATCHING
            localPosition=batchingMatrix*localPosition;
          #endif
          #ifdef USE_INSTANCING
            localPosition=instanceMatrix*localPosition;
          #endif
          lightP=(modelMatrix*localPosition).xyz;
        `);
        const directional=T.ShaderChunk.lights_fragment_begin.replaceAll(
          'getDirectionalLightInfo( directionalLight, directLight );',
          'getDirectionalLightInfo( directionalLight, directLight );\n directLight.color *= mix(vec3(1.), windowFilter, roomWeight);'
        );
        const original=maryVertexLightGLSL.replace('if(roomWeight>.001)','if(roomWeight>.001&&opticsReady>.5)').replace(
          'mix(vec3(1.),transmitted.rgb*1.56,transmitted.a)',
          portal?'mix(vec3(.025+.34*exp(-abs(churchPoint.z-28.9)*.28)),transmitted.rgb*1.56,transmitted.a)':
                 'mix(vec3(1.),transmitted.rgb*1.56,transmitted.a)'
        );
        shader.fragmentShader='varying vec3 lightP; uniform mat4 worldToChurch,worldToLandmark; uniform float opticsReady;\n'+
          maryOpticalGLSL+shader.fragmentShader.replace('#include <lights_fragment_begin>',`
            vec3 churchPoint=(worldToChurch*vec4(lightP,1.)).xyz;
            `+original+directional).replace('#include <aomap_fragment>',maryIndirectGLSL);
        if(isFloor)floor.shade(shader);
      };
      material.needsUpdate=true;
    }
  }
  const vertexShader='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const atmosphere=new T.ShaderMaterial({
    uniforms:state,vertexShader,depthTest:false,depthWrite:false,toneMapped:false,
    fragmentShader:`
      #include <packing>
      varying vec2 vUv;
      uniform sampler2D depthView,stainedAtlas,sunDepth;
      uniform mat4 iVP,sunMatrix;
      uniform vec3 eye,solarDirection,solarTint;
      uniform float air,sunDepthReady;
      float sunVisibility(vec3 p){
        vec4 coord=sunMatrix*vec4(p,1.);vec3 uv=coord.xyz/coord.w;
        if(sunDepthReady<.5||min(uv.x,uv.y)<0.||max(uv.x,uv.y)>1.)return 1.;
        return smoothstep(-.00042,.00004,unpackRGBAToDepth(texture2D(sunDepth,uv.xy))-uv.z+.00022);
      }
      `+maryBeamGLSL.replaceAll('MARY_AIR_STEPS',mobile?'5':'8')+`
      void main(){
        float depth=texture2D(depthView,vUv).x;
        vec4 world=iVP*vec4(vUv*2.-1.,depth*2.-1.,1.);
        vec3 delta=world.xyz/max(world.w,.00001)-eye;
        float travel=length(delta);
        vec3 ray=delta/max(.0001,travel);
        float path=min(travel,95.);
        vec3 color=vec3(0.);
        `+maryAtmosphereGLSL+`
        gl_FragColor=vec4(color,1.);
      }
    `
  });
  const compose=new T.ShaderMaterial({
    uniforms:state,vertexShader,depthTest:false,depthWrite:false,
    fragmentShader:`
      varying vec2 vUv;
      uniform sampler2D colorView,depthView,shaftView;
      uniform vec2 stepUV,clip,airSize;
      uniform float air;
      float distanceAt(vec2 uv){
        float z=texture2D(depthView,uv).r;
        return clip.x*clip.y/(clip.y-z*(clip.y-clip.x));
      }
      void main(){
        vec3 color=texture2D(colorView,vUv).rgb;
        if(air>.001){
          vec2 grid=vUv*airSize-.5;
          vec2 f=fract(grid),cell=floor(grid)+.5;
          float reference=distanceAt(vUv),total=0.;
          vec3 scattering=vec3(0.);
          for(int i=0;i<4;i++){
            vec2 offset=vec2(mod(float(i),2.),floor(float(i)*.5));
            vec2 uv=(cell+offset)/airSize,w=mix(1.-f,f,offset);
            float range=abs(distanceAt(uv)-reference);
            float weight=w.x*w.y*exp(-range/max(.10,reference*.023));
            total+=weight;scattering+=weight*texture2D(shaftView,uv).rgb;
          }
          color+=scattering/max(.15,total);
        }
        vec3 glow=vec3(0.);
        for(int i=0;i<8;i++){
          float angle=float(i)*.7853982;
          vec2 offset=vec2(cos(angle),sin(angle))*stepUV;
          vec3 nearLight=texture2D(colorView,vUv+offset*2.4).rgb;
          vec3 farLight=texture2D(colorView,vUv+offset*6.5).rgb;
          glow+=max(nearLight-vec3(1.25),0.)*.007+max(farLight-vec3(1.7),0.)*.003;
        }
        gl_FragColor=vec4(color+glow,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const quad=new T.PlaneGeometry(2,2),camera=new T.Camera(),volumeScene=new T.Scene(),composeScene=new T.Scene();
  for(const [scene,material] of [[volumeScene,atmosphere],[composeScene,compose]]){
    const mesh=new T.Mesh(quad,material);mesh.frustumCulled=false;scene.add(mesh);
  }
  function resize(w,h){
    const factor=Math.min(1,Math.sqrt(maxPixelCount/Math.max(1,w*h)));
    const width=Math.max(2,Math.round(w*factor)),height=Math.max(2,Math.round(h*factor));
    const scale=mobile?.47:.59;
    target.setSize(width,height);shafts.setSize(Math.ceil(width*scale),Math.ceil(height*scale));
    uvStep.value.set(1/width,1/height);
    state.airSize.value.set(shafts.width,shafts.height);
    floor.resize(w,h);
  }
  function draw(scene,view,{sun,light,indoors=false,roomVisible=indoors,fullInterior=indoors,strength=0}={}){
    if(root)root.updateWorldMatrix(true,false);
    root?worldToLandmark.copy(root.matrixWorld).invert():worldToLandmark.identity();
    worldToChurch.multiplyMatrices(originShift,worldToLandmark);
    churchToWorld.copy(worldToChurch).invert();
    if(sun)state.solarDirection.value.copy(sun).transformDirection(worldToChurch);
    if(light)state.solarTint.value.copy(light.color);
    state.stainedPower.value=strength;
    state.air.value=roomVisible&&state.opticsReady.value?strength:0;
    floor.update(scene,view,fullInterior&&roomVisible?1:0,sun);
    if(!roomVisible){
      renderer.setRenderTarget(null);renderer.render(scene,view);
      return;
    }
    view.updateMatrixWorld();
    state.eye.value.setFromMatrixPosition(view.matrixWorld).applyMatrix4(worldToChurch);
    basis.multiplyMatrices(worldToChurch,view.matrixWorld);
    state.iVP.value.multiplyMatrices(basis,view.projectionMatrixInverse);
    state.clip.value.set(view.near,view.far);
    renderer.setRenderTarget(target);renderer.render(scene,view);
    const shadow=light?.shadow;
    state.sunDepth.value=shadow?.map?.texture??null;
    state.sunDepthReady.value=state.sunDepth.value?1:0;
    if(shadow)state.sunMatrix.value.multiplyMatrices(shadow.matrix,churchToWorld);
    if(state.air.value>.001){renderer.setRenderTarget(shafts);renderer.render(volumeScene,camera);}
    renderer.setRenderTarget(null);renderer.render(composeScene,camera);
  }
  return {attach,useOriginalOptics,draw,resize,useWindows(){},useProbes(texture){texture.dispose();},
    useReflection(texture){texture.dispose();},refreshAir(){},dispose(){
    floor.dispose();target.dispose();shafts.dispose();
    state.paneTransmission.value?.image?.close?.();state.paneTransmission.value?.dispose();
    atmosphere.dispose();compose.dispose();quad.dispose();
  }};
}

export function makeLandmarkEffects(T, renderer, {maxPixelCount=530000,maxApertures=10,finish=null,root=null}={}) {
  if(finish?.lighting==='original')
    return makeMaryOriginalLighting(T,renderer,{finish,root,maxPixelCount});

  const mobile=globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;
  const limit=Math.max(1,Math.min(16,maxApertures|0));
  const steps=mobile?7:11;
  const type=renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType;
  const floor=finish?.scheme==='mary'?makeFloorFinish(T,renderer,type,mobile,finish,root):null;
  const lit=new T.WebGLRenderTarget(1,1,{type,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)});
  const air=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false});
  const atlasCanvas=document.createElement('canvas');
  atlasCanvas.width=atlasCanvas.height=1024;
  const ctx=atlasCanvas.getContext('2d');
  const atlas=new T.CanvasTexture(atlasCanvas);
  atlas.colorSpace=T.SRGBColorSpace;
  atlas.generateMipmaps=false;
  atlas.minFilter=T.LinearFilter;
  const vectors=()=>({value:Array.from({length:limit},()=>new T.Vector4())});
  const u={
    beams:{value:0},centers:vectors(),normals:vectors(),axes:vectors(),glassAtlas:{value:atlas},
    sunlight:{value:new T.Vector3(.6,.3,.65).normalize()},sunColor:{value:new T.Color(1,.82,.64)},
    sunMap:{value:null},sunMatrix:{value:new T.Matrix4()},hasSunMap:{value:0},
    sunPower:{value:0},cameraPos:{value:new T.Vector3()},inverseViewProj:{value:new T.Matrix4()},
    sceneColor:{value:lit.texture},sceneDepth:{value:lit.depthTexture},fogColor:{value:air.texture},
    airSize:{value:new T.Vector2(1,1)},clip:{value:new T.Vector2(.12,430)},time:{value:0},
    airPower:{value:0},airOn:{value:0},probeMap:{value:null},probeReady:{value:0},lightingIndoors:{value:0},skyPower:{value:1},
    probeOrigin:{value:new T.Vector3()},probeInvStep:{value:new T.Vector3(1,1,1)},
    probeSize:{value:new T.Vector3(1,1,1)},worldToLandmark:{value:new T.Matrix4()}
  };
  let probeTexture=null,reflectionTarget=null;
  const reflectionUniforms={
    roomProbePosition:{value:new T.Vector3()},roomProbeMin:{value:new T.Vector3()},roomProbeMax:{value:new T.Vector3()}
  };
  function useReflection(image,layout){
    if(type!==T.HalfFloatType){image.dispose();return;}
    image.colorSpace=T.SRGBColorSpace;
    image.mapping=T.EquirectangularReflectionMapping;
    const prefilter=new T.PMREMGenerator(renderer);
    reflectionTarget?.dispose();
    reflectionTarget=prefilter.fromEquirectangular(image);
    prefilter.dispose();
    image.dispose();
    reflectionUniforms.roomProbePosition.value.fromArray(layout.position);
    reflectionUniforms.roomProbeMin.value.fromArray(layout.min);
    reflectionUniforms.roomProbeMax.value.fromArray(layout.max);
  }
  function useProbes(texture,layout,root) {
    probeTexture=texture;
    texture.colorSpace=T.NoColorSpace;
    texture.generateMipmaps=false;
    texture.minFilter=texture.magFilter=T.LinearFilter;
    texture.flipY=false;
    texture.needsUpdate=true;
    u.probeMap.value=texture;
    u.probeOrigin.value.fromArray(layout.origin);
    u.probeInvStep.value.set(...layout.step.map(v=>1/v));
    u.probeSize.value.fromArray(layout.size);
    if(root){
      root.updateWorldMatrix(true,false);
      u.worldToLandmark.value.copy(root.matrixWorld).invert();
    }else u.worldToLandmark.value.identity();
    u.probeReady.value=1;
  }
  const apertureGLSL=`
    uniform int beams;
    uniform vec4 centers[${limit}],normals[${limit}],axes[${limit}];
    uniform vec3 sunlight,sunColor;
    uniform sampler2D glassAtlas;
    float opening(vec2 p,vec2 size,float roundWindow,float spread){
      vec2 q=p/size*2.;
      float roof=max(.33,min(.94,1.28*size.x/size.y));
      vec2 arch=vec2(q.x,max(0.,(q.y-1.+roof)/roof));
      float ring=(1.-length(mix(arch,q,roundWindow)))*min(size.x,size.y)*.5;
      float sill=min(p.y+size.y*.5,size.y*.5-p.y);
      return smoothstep(-spread,spread,min(ring,sill));
    }
    vec3 dyeAt(vec2 p,vec2 size,float paneIndex,float spread){
      vec2 uv=p/size+.5;
      float index=abs(paneIndex)-1.;
      vec2 tile=vec2(mod(index,4.),floor(index*.25));
      vec2 blur=min(vec2(.11),vec2(spread)/size);
      vec2 inset=max(vec2(.008),blur+.006);
      uv=clamp(uv,inset,1.-inset);
      vec2 origin=(tile+uv)*.25;
      vec2 radius=blur*.25;
      vec3 dye=texture2D(glassAtlas,origin).rgb*.42;
      dye+=texture2D(glassAtlas,origin+radius).rgb*.145;
      dye+=texture2D(glassAtlas,origin-radius).rgb*.145;
      dye+=texture2D(glassAtlas,origin+vec2(radius.x,-radius.y)).rgb*.145;
      dye+=texture2D(glassAtlas,origin+vec2(-radius.x,radius.y)).rgb*.145;
      return dye*vec3(.84,.91,1.);
    }
  `;
  const shadowGLSL=`
    uniform sampler2D sunMap;
    uniform mat4 sunMatrix;
    uniform float hasSunMap;
    float solarVisibility(vec3 p){
      if(hasSunMap<.5)return 1.;
      vec4 h=sunMatrix*vec4(p,1.);
      vec3 uv=h.xyz/h.w;
      if(any(lessThanEqual(uv,vec3(0.)))||any(greaterThanEqual(uv,vec3(1.))))return 1.;
      float blocker=dot(texture2D(sunMap,uv.xy),(255./256.)/vec4(16777216.,65536.,256.,1.));
      return 1.-smoothstep(blocker+.0011,blocker+.0028,uv.z);
    }
  `;
  const directGLSL=`
    uniform float sunPower;
    vec3 stainedDirect(vec3 point,vec3 normal){
      if(sunPower<.002)return vec3(0.);
      float cosine=max(0.,dot(normal,sunlight));
      if(cosine<.001)return vec3(0.);
      vec3 result=vec3(0.);
      for(int i=0;i<${limit};i++){
        if(i>=beams)break;
        vec4 c=centers[i],f=normals[i],a=axes[i];
        float facing=dot(sunlight,f.xyz);
        if(facing<.08)continue;
        float t=dot(c.xyz-point,f.xyz)/facing;
        if(t<.02||t>48.)continue;
        vec3 q=point+sunlight*t-c.xyz;
        vec2 p=vec2(dot(q,a.xyz),q.y), size=vec2(c.w,f.w);
        float spread=.016+.009*t;
        if(any(greaterThan(abs(p),size*.5+spread)))continue;
        float frame=opening(p,size,float(a.w<0.),spread);
        float reveal=opening(p+vec2(dot(sunlight,a.xyz),sunlight.y)*(.15/facing),size,float(a.w<0.),spread);
        if(frame*reveal<.001)continue;
        result+=dyeAt(p,size,a.w,spread*.73)*frame*reveal*facing*exp(-t*.026);
      }
      return result*sunColor*(cosine*sunPower*solarVisibility(point+normal*.039));
    }
  `;
  const probeGLSL=`
    uniform sampler2D probeMap;
    uniform vec3 probeOrigin,probeInvStep,probeSize;
    uniform mat4 worldToLandmark;
    uniform float probeReady,lightingIndoors,skyPower;
    vec3 readProbe(vec3 p,float side){
      float y=floor(p.y);
      float next=min(y+1.,probeSize.y-1.);
      float row=probeSize.z*(y+side*probeSize.y)+p.z;
      float nextRow=probeSize.z*(next+side*probeSize.y)+p.z;
      vec2 atlasSize=vec2(probeSize.x,probeSize.y*probeSize.z*6.);
      vec2 uv=vec2(p.x+.5,row+.5)/atlasSize;
      vec2 uvNext=vec2(p.x+.5,nextRow+.5)/atlasSize;
      vec3 c=texture2D(probeMap,uv).rgb;
      vec3 d=texture2D(probeMap,uvNext).rgb;
      return mix(c*c,d*d,fract(p.y));
    }
    vec3 roomIrradiance(vec3 point,vec3 normal){
      if(probeReady*lightingIndoors<.001)return vec3(0.);
      vec3 n=normalize(mat3(worldToLandmark)*normal);
      vec3 local=(worldToLandmark*vec4(point+normal*.24,1.)).xyz;
      vec3 p=(local-probeOrigin)*probeInvStep;
      vec3 bound=min(p+.8,probeSize-.2-p);
      float cover=smoothstep(-.6,.4,min(min(bound.x,bound.y),bound.z));
      if(cover<.001)return vec3(0.);
      p=clamp(p,vec3(0.),probeSize-1.);
      vec3 weight=n*n;
      // Positive and negative cube lobes preserve the direction of the bounce.
      vec3 x=readProbe(p,n.x<0.?1.:0.);
      vec3 y=readProbe(p,n.y<0.?3.:2.);
      vec3 z=readProbe(p,n.z<0.?5.:4.);
      return (x*weight.x+y*weight.y+z*weight.z)*cover*skyPower*lightingIndoors;
    }
  `;
  const vertex='varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const airMat=new T.ShaderMaterial({
    uniforms:u,vertexShader:vertex,depthWrite:false,depthTest:false,toneMapped:false,
    fragmentShader:`
      `+apertureGLSL+shadowGLSL+`
      varying vec2 st;
      uniform sampler2D sceneDepth;
      uniform mat4 inverseViewProj;
      uniform vec3 cameraPos;
      uniform float airPower,time;
      float hashCell(vec3 p){
        p=fract(p*.1031);
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
      }
      float dust(vec3 p){
        // Large slow eddies plus sparse, soft concentrations anchored in the room.
        vec3 q=p+vec3(.031,.013,-.018)*time;
        float eddy=sin(dot(q,vec3(.61,.91,.42)))*sin(dot(q,vec3(-.82,.38,1.20)));
        float curl=sin(dot(q,vec3(2.61,-1.05,1.85)))*sin(dot(q,vec3(1.04,2.30,-2.42)));
        vec3 grain=q*2.8;
        float mote=smoothstep(.74,1.,hashCell(floor(grain)))*(1.-smoothstep(.06,.35,length(fract(grain)-.5)));
        return .82+eddy*.15+curl*.07+mote*.25;
      }
      vec3 scatterThroughWindow(vec3 ray,float travel,vec4 c,vec4 f,vec4 a){
        float facing=dot(sunlight,f.xyz);
        if(facing<.08)return vec3(0.);
        vec3 inward=-f.xyz,delta=cameraPos-c.xyz;
        vec2 size=vec2(c.w,f.w);
        vec2 slope=vec2(dot(sunlight,a.xyz),sunlight.y)/facing;
        float z=dot(delta,inward),stepZ=dot(ray,inward);
        vec3 p=vec3(vec2(dot(delta,a.xyz),delta.y)+z*slope,z);
        vec3 v=vec3(vec2(dot(ray,a.xyz),ray.y)+stepZ*slope,stepZ);
        vec3 inv=sign(v+1e-8)/max(abs(v),vec3(.00001));
        vec3 lo=(vec3(-size*.5-1.65,.018)-p)*inv;
        vec3 hi=(vec3(size*.5+1.65,33.)-p)*inv;
        vec3 nearT=min(lo,hi),farT=max(lo,hi);
        float t0=max(.06,max(max(nearT.x,nearT.y),nearT.z));
        float t1=min(travel,min(min(farT.x,farT.y),farT.z));
        if(t1-t0<.007)return vec3(0.);
        vec3 sum=vec3(0.);
        float stride=(t1-t0)/float(${steps});
        float viewTowardSun=dot(ray,sunlight);
        float phase=.65+.46/(1.13-.83*viewTowardSun);
        for(int j=0;j<${steps};j++){
          float t=t0+(float(j)+.5)*stride;
          vec3 s=p+t*v;
          float distanceFromGlass=s.z/max(.21,facing);
          float spread=.038+.046*distanceFromGlass;
          float edge=opening(s.xy,size,float(a.w<0.),spread);
          float throat=opening(s.xy+slope*.17,size,float(a.w<0.),spread*.92);
          if(edge*throat<.001)continue;
          vec3 world=cameraPos+t*ray;
          float visibility=solarVisibility(world);
          float fade=exp(-distanceFromGlass*.070)*(1.-smoothstep(14.,37.,distanceFromGlass));
          float airDensity=dust(world)*fade*exp(-.008*t);
          vec3 transmitted=dyeAt(s.xy,size,a.w,spread*.72);
          // As the solid shaft fades, the wide halo retains a little neutral skylight.
          transmitted=mix(transmitted,vec3(dot(transmitted,vec3(.26,.61,.13))),min(.44,distanceFromGlass*.024));
          sum+=transmitted*(edge*throat*airDensity*visibility);
        }
        return sum*stride*phase*facing;
      }
      void main(){
        float depth=texture2D(sceneDepth,st).x;
        vec4 p=inverseViewProj*vec4(st*2.-1.,depth*2.-1.,1.);
        vec3 off=p.xyz/p.w-cameraPos;
        float travel=min(62.,length(off)-.023);
        vec3 ray=normalize(off),sum=vec3(0.);
        for(int i=0;i<${limit};i++){
          if(i>=beams)break;
          sum+=scatterThroughWindow(ray,travel,centers[i],normals[i],axes[i]);
        }
        gl_FragColor=vec4(sum*sunColor*airPower,1.);
      }
    `
  });
  const postMat=new T.ShaderMaterial({
    uniforms:u,vertexShader:vertex,depthWrite:false,depthTest:false,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D sceneColor,sceneDepth,fogColor;
      uniform vec2 airSize,clip;
      uniform float airOn;
      float distanceAt(vec2 uv){
        float z=texture2D(sceneDepth,uv).r;
        return clip.x*clip.y/(clip.y-z*(clip.y-clip.x));
      }
      void main(){
        vec3 color=texture2D(sceneColor,st).rgb;
        if(airOn>.5){
          vec2 base=st*airSize-.5;
          vec2 f=fract(base),cell=floor(base)+.5;
          float reference=distanceAt(st);
          vec3 haze=vec3(0.);
          float weightSum=0.;
          for(int i=0;i<4;i++){
            vec2 offset=vec2(mod(float(i),2.),floor(float(i)*.5));
            vec2 uv=(cell+offset)/airSize;
            vec2 w=mix(1.-f,f,offset);
            float d=abs(distanceAt(uv)-reference);
            float weight=w.x*w.y*exp(-d/max(.10,reference*.023));
            weightSum+=weight;
            haze+=texture2D(fogColor,uv).rgb*weight;
          }
          color+=haze/max(.15,weightSum);
        }
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const quad=new T.PlaneGeometry(2,2),camera=new T.Camera(),airScene=new T.Scene(),compose=new T.Scene();
  for(const [stage,mat] of [[airScene,airMat],[compose,postMat]]){
    const mesh=new T.Mesh(quad,mat);mesh.frustumCulled=false;stage.add(mesh);
  }
  let registered=[],signature='',attached=new WeakSet(),indoors=false;
  function useWindows(windows){
    registered=windows.filter(w=>w.image&&w.normal&&w.widthDirection);
    signature='';
    u.beams.value=0;
  }
  function select(view){
    const sorted=registered.map(w=>{
      const distance=view.position.distanceTo(new T.Vector3().fromArray(w.center));
      const incidence=new T.Vector3().fromArray(w.normal).dot(u.sunlight.value);
      return {w,score:incidence>.086?Math.sqrt(w.width*w.height)*incidence/(6+distance*.10):0};
    }).filter(entry=>entry.score>0).sort((a,b)=>b.score-a.score).slice(0,limit).map(entry=>entry.w);
    const keys=sorted.map(w=>w.key??w.center.join(',')).join('|');
    if(keys===signature)return;
    ctx.clearRect(0,0,1024,1024);
    sorted.forEach((w,i)=>{
      ctx.drawImage(w.image,(i%4)*256,(3-Math.floor(i/4))*256,256,256);
      u.centers.value[i].set(...w.center,w.width);
      u.normals.value[i].set(...w.normal,w.height);
      u.axes.value[i].set(...w.widthDirection,(i+1)*(w.round?-1:1));
    });
    signature=keys;
    u.beams.value=sorted.length;
    atlas.needsUpdate=true;
  }
  function attachGlass(material){
    const prior=material.onBeforeCompile,key=material.customProgramCacheKey();
    material.color.setRGB(1,1,1);
    material.customProgramCacheKey=()=>key+'-mary-glass';
    material.onBeforeCompile=(shader,r)=>{
      prior.call(material,shader,r);
      shader.uniforms.paneSun=u.sunlight;
      shader.uniforms.paneInterior=u.lightingIndoors;
      shader.fragmentShader=`
        uniform vec3 paneSun;
        uniform float paneInterior;
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
        float peak=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));
        vec3 jewel=pow(clamp(outgoingLight/max(peak,.0001),0.,1.),vec3(1.16))*peak;
        float daylight=1.48+1.74*smoothstep(.005,.48,paneSun.y);
        outgoingLight=mix(outgoingLight*vec3(.53,.60,.65),jewel*daylight,paneInterior);
        #include <opaque_fragment>
      `);
    };
    material.needsUpdate=true;
  }
  function attach(mesh,{reflectRoom=true}={}){
    for(const material of [].concat(mesh.material||[])){
      const heritageFloor=floor&&material.name==='floor';
      if(heritageFloor)floor.add(mesh);
      if(attached.has(material))continue;
      if(floor&&material.isMeshBasicMaterial&&material.map&&/stained-glass/i.test(mesh.name+' '+material.name)){
        attachGlass(material);
        attached.add(material);
      }
      if(!material.isMeshStandardMaterial)continue;
      attached.add(material);
      const prior=material.onBeforeCompile,key=material.customProgramCacheKey();
      const paintedCeiling=material.name.startsWith('Painted_ceiling')||material.name.startsWith('Painted ceiling');
      const hasRoomProbe=!heritageFloor&&!paintedCeiling&&reflectRoom&&!!reflectionTarget&&!material.envMap;
      if(hasRoomProbe){
        material.envMap=reflectionTarget.texture;
        material.envMapIntensity=.90;
      }
      material.customProgramCacheKey=()=>key+'-landmark-irradiance-'+limit+'-'+hasRoomProbe+'-'+Boolean(heritageFloor)+'-'+paintedCeiling;
      material.onBeforeCompile=(shader,r)=>{
        prior.call(material,shader,r);
        for(const id of ['beams','centers','normals','axes','sunlight','sunColor','sunPower','sunMap','sunMatrix','hasSunMap','glassAtlas','probeMap','probeReady','lightingIndoors','skyPower','probeOrigin','probeSize','probeInvStep','worldToLandmark'])
          shader.uniforms[id]=u[id];
        shader.vertexShader='varying vec3 lightP;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',`
          #include <worldpos_vertex>
          vec4 lp=vec4(transformed,1.);
          #ifdef USE_BATCHING
            lp=batchingMatrix*lp;
          #endif
          #ifdef USE_INSTANCING
            lp=instanceMatrix*lp;
          #endif
          lightP=(modelMatrix*lp).xyz;
        `);
        shader.fragmentShader='varying vec3 lightP;\n'+apertureGLSL+shadowGLSL+directGLSL+probeGLSL+shader.fragmentShader.replace('#include <lights_fragment_end>',`
          #include <lights_fragment_end>
          vec3 worldNormal=normalize(inverseTransformDirection(normal,viewMatrix));
          vec3 indoorIrradiance=roomIrradiance(lightP,worldNormal);
          vec3 beamIrradiance=stainedDirect(lightP,worldNormal);
          reflectedLight.indirectDiffuse+=indoorIrradiance*BRDF_Lambert(material.diffuseColor)*${paintedCeiling?1.32:2.25};
          reflectedLight.directDiffuse+=beamIrradiance*BRDF_Lambert(material.diffuseColor);
        `);
        if(heritageFloor)floor.shade(shader);
        if(hasRoomProbe){
          Object.assign(shader.uniforms,reflectionUniforms);
          const functions=`
            uniform vec3 roomProbePosition,roomProbeMin,roomProbeMax;
            vec3 roomReflectionDirection(vec3 direction){
              vec3 local=(worldToLandmark*vec4(lightP,1.)).xyz;
              vec3 ray=normalize(mat3(worldToLandmark)*direction);
              vec3 start=clamp(local,roomProbeMin+.03,roomProbeMax-.03);
              vec3 divisor=sign(ray+1e-8)*max(abs(ray),vec3(.00001));
              vec3 forward=max((roomProbeMin-start)/divisor,(roomProbeMax-start)/divisor);
              float t=min(forward.x,min(forward.y,forward.z));
              return normalize(start+ray*t-roomProbePosition);
            }
          `;
          const chunk=T.ShaderChunk.envmap_physical_pars_fragment
            .replace('return PI * envMapColor.rgb * envMapIntensity;','return vec3(0.);')
            .replaceAll('textureCubeUV( envMap, reflectVec, roughness )','textureCubeUV( envMap, roomReflectionDirection(reflectVec), roughness )')
            .replaceAll('return envMapColor.rgb * envMapIntensity;','return envMapColor.rgb * envMapIntensity * skyPower;');
          shader.fragmentShader=shader.fragmentShader.replace('#include <envmap_physical_pars_fragment>',functions+chunk);
        }
      };
      material.needsUpdate=true;
    }
  }
  function resize(w,h){
    const cap=Math.min(1,Math.sqrt(maxPixelCount/(w*h)));
    const width=Math.max(2,Math.ceil(w*cap)),height=Math.max(2,Math.ceil(h*cap));
    lit.setSize(width,height);
    floor?.resize(w,h);
    const scale=mobile?.43:.54;
    air.setSize(Math.ceil(width*scale),Math.ceil(height*scale));
    u.airSize.value.set(air.width,air.height);
  }
  function refreshAir(){
    if(!indoors||!u.airOn.value)return;
    u.time.value=performance.now()*.001;
    renderer.setRenderTarget(air);
    renderer.render(airScene,camera);
    renderer.setRenderTarget(null);
    renderer.render(compose,camera);
  }
  function useSunShadow(light){
    const shadow=light?.shadow;
    if(shadow?.map&&renderer.shadowMap.type!==T.VSMShadowMap){
      u.sunMap.value=shadow.map.texture;
      u.sunMatrix.value=shadow.matrix;
      u.hasSunMap.value=1;
    }else u.hasSunMap.value=0;
  }
  function draw(scene,view,{indoors:inRoom=false,transition=inRoom?1:0,sun,light,strength=.23}={}){
    indoors=transition>.001;
    u.lightingIndoors.value=transition;
    if(root){
      root.updateWorldMatrix(true,false);
      u.worldToLandmark.value.copy(root.matrixWorld).invert();
    }
    if(!indoors){
      floor?.update(scene,view,0,sun);
      u.airOn.value=0;u.beams.value=0;u.sunPower.value=0;signature='';
      renderer.setRenderTarget(null);renderer.render(scene,view);return;
    }
    if(sun)u.sunlight.value.copy(sun).normalize();
    u.skyPower.value=.18+.82*T.MathUtils.smoothstep(u.sunlight.value.y,-.04,.36);
    if(light)u.sunColor.value.copy(light.color);
    u.sunPower.value=5.8*Math.min(1.15,strength/.21)*transition;
    u.airPower.value=strength*.55*transition;
    view.updateMatrixWorld();
    u.cameraPos.value.setFromMatrixPosition(view.matrixWorld);
    u.inverseViewProj.value.multiplyMatrices(view.matrixWorld,view.projectionMatrixInverse);
    u.clip.value.set(view.near,view.far);
    select(view);
    useSunShadow(light);
    floor?.update(scene,view,transition,sun);
    renderer.setRenderTarget(lit);renderer.render(scene,view);
    useSunShadow(light);
    u.airOn.value=u.beams.value>0&&strength>.01?1:0;
    if(u.airOn.value){refreshAir();return;}
    renderer.setRenderTarget(null);renderer.render(compose,camera);
  }
  return {attach,useWindows,useProbes,useReflection,draw,refreshAir,resize,dispose(){
    lit.dispose();air.dispose();atlas.dispose();floor?.dispose();probeTexture?.dispose();reflectionTarget?.dispose();quad.dispose();airMat.dispose();postMat.dispose();
  }};
}

export function matchApertureTextures(root, records) {
  const textures=new Map();
  root.updateWorldMatrix(true,true);
  const matrix=root.matrixWorld,worldOrigin=matrix.elements;
  root.traverse(o=>{
    if (!o.isMesh) return;
    for (const m of [].concat(o.material||[])) {
      const image=m.map?.image;
      if(image) {
        for(const name of [o.name,m.name])if(name)textures.set(name.toLowerCase().replaceAll('_','-'),image);
      }
    }
  });
  return records.flatMap((w,i)=>{
    const key=w.material.toLowerCase().replaceAll('_','-');
    const image=textures.get(key)??[...textures.entries()].find(([name])=>name.startsWith(key))?.[1];
    if(!image)return [];
    const point=(a,dir=false)=>{
      const [x,y,z]=a;
      const off=dir?0:1;
      const p=[worldOrigin[0]*x+worldOrigin[4]*y+worldOrigin[8]*z+worldOrigin[12]*off,worldOrigin[1]*x+worldOrigin[5]*y+worldOrigin[9]*z+worldOrigin[13]*off,worldOrigin[2]*x+worldOrigin[6]*y+worldOrigin[10]*z+worldOrigin[14]*off];
      return dir?p.map(n=>n/(Math.hypot(...p)||1)):p;
    };
    return [{...w,center:point(w.center),normal:point(w.normal,true),widthDirection:point(w.widthDirection,true),image,key:i}];
  });
}
