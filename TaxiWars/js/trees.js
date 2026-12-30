// Trees: how they grow, sway, are climbed, and look from afar.
// Sections (search for the name): Light on the trees | Leaf and bark pictures | Growing a tree | Limbs: how a tree moves in the wind | Trees through the years | Trees of Past Cary, planted here | Woods far away | Forest | Climbing trees | Trees, joined to the land

import { textureFile, mapFile } from './files.js';
import * as THREE from 'three';
import { HABIT, BARK, FOL, drawSprig, barkTexture, atlasTexture, growTree, treeMesh } from './endless-country.js';

/* ============ Light on the trees ============================================================================================ */
// One light, one air, one film for everything drawn before 1830. Sun from the south-west, same as the main map.
// Every material here is made by LIGHT.material(...) so leaves, logs, bark houses and ground share sun, shadow, haze and tone.
(function(root){
const GLSL=`precision highp float;
uniform vec3 cameraPosition_;uniform float T;uniform vec4 WN;uniform vec2 WO;uniform highp sampler2D shMap;uniform mat4 shM;uniform float shOn;uniform vec4 HZ;
const vec3 SUN=normalize(vec3(-.42,.66,.62));const vec3 SUNC=vec3(2.55,2.22,1.72);
float hsh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vns(vec2 p){vec2 i=floor(p),f=fract(p);f*=f*(3.-2.*f);return mix(mix(hsh(i),hsh(i+vec2(1,0)),f.x),mix(hsh(i+vec2(0,1)),hsh(i+1.),f.x),f.y);}
// gusts are patches of stronger air that travel across the land with the wind
float gust(vec2 p){vec2 q=p-WO;return WN.z*(.30+.95*smoothstep(.30,.86,vns(q*.0052)*.65+vns(q*.017+7.)*.35));}
//FRAG
float shadow(vec3 w,float nl);float shadowF(vec3 w,float nl,float fb){if(shOn<.5)return fb;vec4 c=shM*vec4(w,1.);vec3 p=c.xyz*.5+.5;vec2 e=abs(p.xy-.5);float k=smoothstep(.43,.5,max(e.x,e.y));if(k>=1.||p.z>1.)return fb;float s=0.,a=hsh(gl_FragCoord.xy)*6.283;for(int i=0;i<6;i++){float r=sqrt((float(i)+.5)/6.)*.0013,t=a+float(i)*2.4;s+=step(p.z-.0012-.001*(1.-nl),texture2D(shMap,p.xy+r*vec2(cos(t),sin(t))).r);}return mix(s/6.,fb,k);}float shadow(vec3 w,float nl){return shadowF(w,nl,1.);}
vec3 skyL(vec3 n){float u=n.y*.5+.5;return mix(vec3(.20,.17,.10),mix(vec3(.46,.50,.50),vec3(.50,.62,.80),smoothstep(.4,1.,u)),smoothstep(.12,.72,u));}
#define BNC vec3(.17,.23,.10)
#define AO(x) (x)
vec3 skyC(vec3 d){float h=max(d.y,0.);vec3 c=mix(vec3(.86,.83,.74),vec3(.33,.50,.74),pow(h,.48));float s=max(dot(d,SUN),0.);return c+vec3(1.,.82,.52)*(pow(s,7.)*.20+pow(s,60.)*.35);}
vec3 film(vec3 c){c*=.80+HZ.y;c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);c=pow(clamp(c,0.,1.),vec3(1./2.2));float l=dot(c,vec3(.3,.59,.11));return mix(vec3(l),c,.94);}
vec3 air(vec3 c,vec3 w){vec3 v=w-cameraPosition;float d=length(v);vec3 r=v/d;float f=1.-exp(-pow(d*HZ.x,1.25));return mix(c,skyC(normalize(vec3(r.x,max(r.y,.02),r.z)))*.93,f);}
vec3 lit(vec3 alb,vec3 n,vec3 w,float ao,float sh){return alb*(SUNC*max(dot(n,SUN),0.)*sh+skyL(n)*ao);}
#define FINISH(c,w) gl_FragColor=vec4(film(air(c,w)),1.)
`;
const U={T:{value:0},WN:{value:null},WO:{value:null},shMap:{value:null},shM:{value:null},shOn:{value:0},HZ:{value:null}};
function init(THREE){U.WN.value=new THREE.Vector4(.86,.51,.55,0);U.WO.value=new THREE.Vector2();U.shM.value=new THREE.Matrix4();U.HZ.value=new THREE.Vector4(1/9000,0,0,0);return U}
// surface material: geometry carries position, normal, uv (in feet), tint (vec3) and ao (float); map tiles every "size" feet
function surface(THREE,o){return new THREE.ShaderMaterial({side:o.side??THREE.DoubleSide,uniforms:{...U,map:{value:o.map||null},nmap:{value:o.nmap||null},hasN:{value:o.nmap?1:0},hasM:{value:o.map?1:0},sz:{value:o.size||4},base:{value:new THREE.Vector3(...(o.base||[1,1,1]))},gloss:{value:o.gloss||0}},
 vertexShader:'attribute vec3 tint;attribute float ao;varying vec3 w,n,tn;varying vec2 q;varying float a;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;n=normalize(mat3(modelMatrix)*normal);q=uv;tn=tint;a=ao;gl_Position=projectionMatrix*viewMatrix*p;}',
 fragmentShader:GLSL+`uniform sampler2D map,nmap;uniform float hasN,hasM,sz,gloss;uniform vec3 base;varying vec3 w,n,tn;varying vec2 q;varying float a;void main(){vec3 N=normalize(n);if(!gl_FrontFacing)N=-N;vec3 c=base*tn;if(hasM>.5){vec3 t=texture2D(map,q/sz).rgb;c*=pow(t,vec3(2.2))*2.;}
 if(hasN>.5){vec3 dx=dFdx(w),dy=dFdy(w);vec2 ux=dFdx(q),uy=dFdy(q);vec3 t=normalize(dx*uy.y-dy*ux.y+1e-6),b=normalize(dy*ux.x-dx*uy.x+1e-6);vec3 m=texture2D(nmap,q/sz).xyz*2.-1.;N=normalize(N*m.z+t*m.x+b*m.y);}
 float sh=shadow(w,max(dot(N,SUN),0.));vec3 o=lit(c,N,w,a,sh);if(gloss>0.){vec3 h=normalize(SUN+normalize(cameraPosition-w));o+=gloss*pow(max(dot(N,h),0.),40.)*sh*SUNC*.5;}FINISH(o,w);}`.replace('uniform vec3 cameraPosition_;','')})}
// The same shaders under someone else's sun and sky: linear light in, three.js tone mapping and colour space out.
//   env={haze:'GLSL with applyHaze(color, toPoint)', uniforms:{sunDir,sunColor,ambUp,ambDown,noiseTex,...}, sun:DirectionalLight}
function envGLSL(e){let g=GLSL.replace('uniform vec3 cameraPosition_;','');const cut=(a,b,v)=>{const i=g.indexOf(a),j=g.indexOf(b,i);if(i<0||j<0)throw Error('light.js: '+a);g=g.slice(0,i)+v+g.slice(j);};
 cut('const vec3 SUN=','float hsh','uniform vec3 sunDir,sunColor,ambUp,ambDown;\n#define SUN sunDir\n#define SUNC (sunColor*.3183)\n#define BNC ((ambUp*.30+sunColor*.020)*vec3(.80,1.10,.50))\n#define AO(x) (.40+1.0*(x))\n#ifdef SHADE_AT\n#define OPEN(w) openAt(w)\n#else\n#define OPEN(w) 1.\n#endif\n');
 cut('float shadow(vec3 w,float nl);','vec3 skyL',`uniform sampler2D noiseTex;${e.haze}
#ifdef CLOUD_AT
float cloudSh(vec2 p){return cloudAt(p);}      // the page's own clouds, as on the ground
#else
float cloudSh(vec2 p){float c=texture2D(noiseTex,p/9200.+.13).r*.7+texture2D(noiseTex,p/3700.+.4).g*.3;return mix(.34,1.,smoothstep(.40,.56,c));}
#endif
float unpk(vec4 v){return dot(v,vec4(255./256./16777216.,255./256./65536.,255./256./256.,255./256.));}
float shadowF(vec3 w,float nl,float fb){
#ifdef SHADE_AT
float cs=lightAt(w);
#else
float cs=cloudSh(vec2(w.x,-w.z));
#endif
if(shOn<.5)return fb*cs;vec4 c=shM*vec4(w,1.);vec3 p=c.xyz/c.w;vec2 e=abs(p.xy-.5);float k=smoothstep(.43,.5,max(e.x,e.y));if(k>=1.||p.z>1.)return fb*cs;float s=0.,a=hsh(gl_FragCoord.xy)*6.283;for(int i=0;i<6;i++){float r=sqrt((float(i)+.5)/6.)*.0022,t=a+float(i)*2.4;s+=step(p.z-.0009-.0008*(1.-nl),unpk(texture2D(shMap,p.xy+r*vec2(cos(t),sin(t)))));}return mix(s/6.,fb,k)*cs;}float shadow(vec3 w,float nl){return shadowF(w,nl,1.);}
`);
 cut('vec3 skyL(','#define FINISH',`vec3 skyL(vec3 n){return mix(ambDown,ambUp,smoothstep(-.15,1.,n.y)*.8+.2*step(0.,n.y));}
vec3 film(vec3 c){
#ifdef TONE_MAPPING
 c=toneMapping(c);
#endif
 return linearToOutputTexel(vec4(c,1.)).rgb;}
vec3 lit(vec3 alb,vec3 n,vec3 w,float ao,float sh){return alb*(SUNC*max(dot(n,SUN),0.)*sh+(skyL(n)*AO(ao)+BNC*.6)*OPEN(w));}
vec3 air(vec3 c,vec3 w){return applyHaze(c,w-cameraPosition);}
`);return g}
root.LIGHT={envGLSL,GLSL:GLSL.replace('uniform vec3 cameraPosition_;',''),U,init,surface};})(window);

/* ============ Leaf and bark pictures ======================================================================================== */
// The pictures of leaves and bark, by number. leaf: colour and shape of a twig; bark and barkN: colour and relief.
const at = f => textureFile('trees/' + f);
window.FOREST_TEX = {
  leaf: ['leaf-1.webp', 'leaf-2.webp', 'leaf-3.webp', 'leaf-4.webp', 'leaf-5.webp'].map(at),
  bark: ['bark-1.jpg', 'bark-2.jpg', 'bark-3.jpg', 'bark-4.jpg'].map(at),
  barkN: ['bark-normal-1.jpg', 'bark-normal-2.jpg', 'bark-normal-3.jpg', 'bark-normal-4.jpg'].map(at)
};

/* ============ Growing a tree ================================================================================================ */
// Trees for the land before the city. Each tree is grown, not modelled: twigs reach for open light inside the crown
// (space colonisation, Runions 2007), then every limb is given the thickness needed to feed the twigs beyond it.
// Units are feet. Local axes: x, y up, z.
(function(root){
const TAU=Math.PI*2,{sin,cos,sqrt,max,min,abs,floor,hypot,pow,exp,atan2,PI}=Math;
const rng=s=>{let a=s>>>0;return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}};
const h3=(i,j,k,s)=>{let n=Math.imul(i,374761393)^Math.imul(j,668265263)^Math.imul(k,1274126177)^Math.imul(s,951274213);n=Math.imul(n^n>>>13,1274126177);return ((n^n>>>16)>>>0)/4294967296};
const sm=t=>t*t*(3-2*t),mix=(a,b,t)=>a+(b-a)*t;
const n3=(x,y,z,s)=>{const i=floor(x),j=floor(y),k=floor(z),u=sm(x-i),v=sm(y-j),w=sm(z-k),q=(a,b,c)=>h3(i+a,j+b,k+c,s);return mix(mix(mix(q(0,0,0),q(1,0,0),u),mix(q(0,1,0),q(1,1,0),u),v),mix(mix(q(0,0,1),q(1,0,1),u),mix(q(0,1,1),q(1,1,1),u),v),w)*2-1};
const dome=(c,w)=>t=>sqrt(max(0,1-pow((t-c)/w,2)));
const vase=t=>(.22+.78*sin(min(1,t*1.25)*PI/2))*(t>.62?sqrt(max(0,1-pow((t-.62)/.385,2))):1);
// H height, R crown radius, bole clear trunk, tr trunk radius at breast height, lead how far the main stem carries through the crown,
// N light points, cards leaf sprays, cs spray size, leaf/bark sheet number, tint leaf colour, stiff resistance to wind
const SP={
 bur_oak:{name:'Bur oak',H:60,R:37,bole:8.5,tr:1.95,lead:.36,env:dome(.36,.66),N:1500,cards:3000,cs:3.5,leaf:0,bark:0,tint:[.80,.86,.62],crook:.62,up:.02,stiff:.75,n:2.35},
 white_oak:{name:'White oak',H:88,R:25,bole:33,tr:1.55,lead:.66,env:dome(.44,.58),N:1350,cards:2700,cs:3.4,leaf:0,bark:3,tint:[.88,1.0,.78],crook:.42,up:.07,stiff:.85,n:2.35},
 black_oak:{name:'Black oak',H:64,R:21,bole:17,tr:1.05,lead:.60,env:dome(.42,.60),N:1150,cards:2200,cs:3.2,leaf:0,bark:0,tint:[.70,.86,.60],crook:.52,up:.05,stiff:.9,n:2.3},
 cottonwood:{name:'Cottonwood',H:94,R:31,bole:20,tr:2.05,lead:.56,env:dome(.52,.56),N:1450,cards:3000,cs:3.4,leaf:1,bark:3,tint:[.92,1.06,.80],crook:.34,up:.16,stiff:1.2,n:2.35,vine:.35},
 elm:{name:'American elm',H:84,R:35,bole:17,tr:1.6,lead:.20,env:vase,N:1450,cards:2900,cs:3.3,leaf:2,bark:3,tint:[.78,.86,.62],crook:.26,up:.14,stiff:1.05,n:2.3,vine:.45},
 birch:{name:'Paper birch',H:54,R:11.5,bole:13,tr:.5,lead:.86,env:dome(.36,.67),N:850,cards:1350,cs:2.5,leaf:1,bark:1,tint:[1.0,1.12,.80],crook:.22,up:.18,stiff:1.35,n:2.2},
 white_pine:{name:'White pine',H:104,R:16,bole:26,tr:1.5,con:'white',cards:2500,cs:3.9,leaf:3,bark:2,tint:[.62,.80,.72],crook:.1,stiff:.7,n:2.2},
 jack_pine:{name:'Jack pine',H:42,R:10.5,bole:7,tr:.5,con:'jack',cards:1200,cs:2.7,leaf:3,bark:2,tint:[.80,.86,.52],crook:.4,stiff:.9,n:2.2},
 cedar:{name:'Red cedar',H:23,R:5,bole:.8,tr:.42,con:'cedar',cards:1500,cs:1.9,leaf:3,bark:3,tint:[.52,.62,.46],crook:.1,stiff:.8,n:2.2},
 willow:{name:'Dwarf willow',H:15,R:9.5,bole:.4,tr:.2,stems:8,lead:.35,env:dome(.5,.62),N:650,cards:1400,cs:2.1,leaf:4,bark:3,tint:[.98,1.05,.88],crook:.25,up:.22,stiff:1.6,n:2.1},
 hazel:{name:'Hazel',H:8.5,R:5.6,bole:.3,tr:.1,stems:9,lead:.3,env:dome(.5,.62),N:360,cards:620,cs:1.7,leaf:2,bark:3,tint:[.92,1.05,.70],crook:.25,up:.2,stiff:1.4,n:2.1},
 ash:{name:'Green ash',H:70,R:19,bole:20,tr:1.0,lead:.55,env:dome(.44,.58),N:1050,cards:2100,cs:3.2,leaf:2,bark:3,tint:[.84,.98,.66],crook:.24,up:.12,stiff:1.05,n:2.3,vine:.5},
 hickory:{name:'Shagbark hickory',H:78,R:17,bole:27,tr:1.05,lead:.78,env:dome(.46,.56),N:1050,cards:2100,cs:3.5,leaf:2,bark:2,barkTint:[.72,.80,.84],tint:[.96,1.02,.56],crook:.42,up:.04,stiff:.9,n:2.3},
 maple:{name:'Sugar maple',H:82,R:22,bole:22,tr:1.3,lead:.5,env:dome(.42,.6),N:1350,cards:3000,cs:3.1,leaf:1,bark:3,tint:[.84,.98,.70],crook:.28,up:.10,stiff:.95,n:2.35},
 basswood:{name:'Basswood',H:80,R:20,bole:20,tr:1.35,lead:.62,env:dome(.40,.62),N:1200,cards:2500,cs:3.6,leaf:1,bark:3,tint:[.74,.96,.66],crook:.25,up:.08,stiff:1.0,n:2.35,vine:.7},
 shrub_dune:{name:'Sand cherry',H:5.5,R:4.6,bole:.2,tr:.08,stems:9,lead:.3,env:dome(.5,.62),N:300,cards:520,cs:1.35,leaf:2,bark:3,tint:[.86,.98,.90],crook:.3,up:.12,stiff:1.3,n:2.1},
 shrub_wet:{name:'Red-osier dogwood',H:8.5,R:6.2,bole:.3,tr:.09,stems:11,lead:.35,env:dome(.52,.6),N:380,cards:680,cs:1.75,leaf:1,bark:3,barkTint:[1.7,.55,.45],tint:[.80,1.0,.76],crook:.18,up:.25,stiff:1.5,n:2.1},
 sapling:{name:'Oak sapling',H:15,R:4.6,bole:3.2,tr:.13,lead:.8,env:dome(.42,.6),N:260,cards:380,cs:2.0,leaf:0,bark:3,tint:[.92,1.05,.70],crook:.3,up:.12,stiff:1.5,n:2.1},
 snag:{name:'Dead oak',H:44,R:22,bole:13,tr:1.4,lead:.7,env:dome(.4,.62),N:260,cards:0,cs:1,leaf:0,bark:3,tint:[1,1,1],crook:.46,up:.03,stiff:.4,n:2.5,dead:1}};
function broad(s,r,seed){const ROOTS=[],X=[],Y=[],Z=[],P=[],add=(x,y,z,p)=>{X.push(x);Y.push(y);Z.push(z);P.push(p);return X.length-1};
 const D=s.H*.0175+.12,cb=s.bole*.86,ch=s.H-cb,A=[],lump=(a,t)=>.80+.34*n3(cos(a)*1.7+5,t*2.6,sin(a)*1.7+5,seed)+.12*n3(cos(a)*4+9,t*6,sin(a)*4,seed+1);
 let g=0;while(A.length<s.N&&g++<s.N*40){const t=r(),a=r()*TAU,q=sqrt(r()),R=s.env(t)*s.R*lump(a,t);if(r()>.16+.84*pow(q,1.7)||R<.3)continue;
  // foliage gathers in clumps with sky between them
  const x=cos(a)*q*R,z=sin(a)*q*R,y=cb+t*ch*(1-.10*pow(q,2)*(1-t));if(n3(x/s.R*3.1+3,y/s.R*3.1,z/s.R*3.1+7,seed+5)<-.17)continue;A.push([x,y,z,-1,1e9]);}
 const st=s.stems||1;for(let k=0;k<st;k++){const a=k/st*TAU+r()*.7,o=st>1?.35+r()*.5:0;let p=add(cos(a)*o,-1.2,sin(a)*o,-1),lx=st>1?cos(a)*(.25+.4*r()):(r()-.5)*.10,lz=st>1?sin(a)*(.25+.4*r()):(r()-.5)*.10,top=(s.bole+(s.H-s.bole)*s.lead)*(st>1?.6+.5*r():1),y=-1.2;
  while(y<top){const f=y/s.H,c=s.crook*.22;const dx=lx+n3(y*.11,k*3.3,1.5,seed)*c,dz=lz+n3(y*.11,k*3.3,9.5,seed)*c,l=hypot(dx,1,dz);y+=D/l;p=add(X[p]+dx/l*D,y,Z[p]+dz/l*D,p);}}
 const di=max(s.R*.46,s.stems?6:9),dk=D*2.05,near=(a,i)=>{const d=hypot(a[0]-X[i],a[1]-Y[i],a[2]-Z[i]);if(d<a[4]){a[4]=d;a[3]=i;}};
 for(const a of A)for(let i=0;i<X.length;i++)near(a,i);let live=A.filter(a=>a[4]>dk);
 for(let it=0;it<170&&live.length;it++){const G=new Map();for(const a of live)if(a[4]<di||it<6&&a[4]<di*2.2){const i=a[3],d=a[4],v=G.get(i)||G.set(i,[0,0,0]).get(i);v[0]+=(a[0]-X[i])/d;v[1]+=(a[1]-Y[i])/d;v[2]+=(a[2]-Z[i])/d;}
  if(!G.size)break;const n0=X.length;for(const[i,v]of G){let l=hypot(...v)||1;const c=s.crook,f=.16,pp=P[i],bx=pp<0?0:X[i]-X[pp],by=pp<0?1:Y[i]-Y[pp],bz=pp<0?0:Z[i]-Z[pp];
    let dx=v[0]/l+bx/D*.42+n3(X[i]*f,Y[i]*f,Z[i]*f,seed+11)*c,dy=v[1]/l+by/D*.42+s.up+n3(X[i]*f+31,Y[i]*f,Z[i]*f,seed+12)*c*.8,dz=v[2]/l+bz/D*.42+n3(X[i]*f,Y[i]*f+47,Z[i]*f,seed+13)*c;l=hypot(dx,dy,dz)||1;add(X[i]+dx/l*D,Y[i]+dy/l*D,Z[i]+dz/l*D,i);}
  if(X.length>7000)break;live=live.filter(a=>{for(let i=n0;i<X.length;i++)near(a,i);return a[4]>dk});}
 if(!s.stems&&s.tr>.9){const m=5+floor(r()*3);for(let k=0;k<m;k++){const a0=k/m*TAU+r()*.7;let a=a0,q=0,l=s.tr*(4.2+5.6*r()),x=0,z=0,p=0;for(let j=.0;j<l;j+=.8){a+=(r()-.5)*.5;x+=cos(a)*.8;z+=sin(a)*.8;p=add(x,mix(.34*s.tr,-.55-s.tr*.22,pow(min(1,(j+.8)/l),.75))+(r()-.5)*.14,z,j==0?1:p);ROOTS.push(p);}}}
 return {X,Y,Z,P,D,ROOTS}}
function conifer(s,r,seed){const X=[],Y=[],Z=[],P=[],add=(x,y,z,p)=>{X.push(x);Y.push(y);Z.push(z);P.push(p);return X.length-1},k=s.con,D=k=='cedar'?.7:1.35,T=[];let p=add(0,-1.2,0,-1);
 for(let y=-1.2+D;y<s.H;y+=D){const c=k=='jack'?1.5:.5;p=add(n3(y*.07,2,0,seed)*c*min(1,y/12),y,n3(y*.07,8,0,seed)*c*min(1,y/12),p);T.push(p);}
 const gap=k=='white'?2.9:k=='jack'?1.9:.75;let az=r()*TAU;for(let y=s.bole;y<s.H-1;y+=gap*(.7+.6*r())){const t=(y-s.bole)/(s.H-s.bole),n=k=='cedar'?4:k=='white'?5:3+floor(r()*2);az+=1.1;const base=T[min(T.length-1,floor((y+1.2)/D))];
  for(let i=0;i<n;i++){if(r()<(k=='jack'?.22:k=='white'?.14:.05))continue;const a=az+i/n*TAU+(r()-.5)*.7,R=s.R*(k=='white'?(t<.25?.62+1.5*t:pow(1-t,.62)*1.10)*(.62+.55*r()):k=='jack'?(.45+.9*sin(PI*min(1,t*.8+.22)))*(.5+.6*r()):pow(1-t,.72)*(.78+.35*r()));
   let q=base,l=0,el=k=='white'?mix(-.05,.55,t):k=='jack'?mix(.05,.8,t):mix(.75,1.15,t),aa=a;while(l<R){const u=l/R;el+=(k=='white'?.055:.03)*D+(r()-.5)*(k=='jack'?.35:.10);aa+=(r()-.5)*(k=='jack'?.4:.14);q=add(X[q]+cos(aa)*cos(el)*D,Y[q]+sin(el)*D-(k=='white'?.05*D*(1-u):0),Z[q]+sin(aa)*cos(el)*D,q);l+=D;
     if(u>.18&&k!='cedar'||u>.3)for(const sd of [-1,1]){if(r()<.18)continue;let m=q,L=(1-u*.72)*R*.40*(.6+.7*r()),b=aa+sd*(.75+.35*r()),e2=el+.08;for(let j=0;j<L;j+=D){e2+=.07;m=add(X[m]+cos(b)*cos(e2)*D,Y[m]+sin(e2)*D,Z[m]+sin(b)*cos(e2)*D,m);}}}}}
 return {X,Y,Z,P,D}}
// wild grape and Virginia creeper up some trunks
function T_vine(s,r,seed,g,L){if(!s.vine||seed%2)return;const V=(x,y,z,dx,dy,dz,q,i)=>{const m=hypot(dx,dy,dz)||1;L.push({x,y,z,dx:dx/m,dy:dy/m,dz:dz/m,s:q,roll:(r()-.5)*1.1,c:g.chain[i],i,ph:r(),v:1});};
 // a coat of leaves on the trunk, thickest low down and on one side
 for(const i of g.C[0].n){const y=g.Y[i];if(y<.3||y>s.H*.6)continue;const m=44*s.vine*(1.25-y/s.H/.62);for(let k=0;k<m;k++){const a=n3(y*.09,1,1,seed)*2+(r()-.5)*(3.2+2.6*exp(-y/9)),c=cos(a),e=sin(a),R=g.rad[i]*(1+.5*exp(-y/2));V(g.X[i]+c*R*1.02,y+(r()-.5)*1.6,g.Z[i]+e*R*1.02,c*.62-e*(r()-.5)*.9,.25-.9*r(),e*.62+c*(r()-.5)*.9,1.7+r()*1.9,i);}}
 // along the lower limbs, with strands hanging free
 for(let i=0;i<g.X.length;i++){const c=g.chain[i];if(c<0||!g.C[c].depth||g.Y[i]>s.H*.62||g.rad[i]<.13||g.rad[i]>1||r()>.75*s.vine)continue;for(let k=0;k<4;k++){const a=r()*TAU;V(g.X[i]+cos(a)*g.rad[i],g.Y[i]+(r()-.3)*g.rad[i],g.Z[i]+sin(a)*g.rad[i],cos(a),-.7,sin(a),1.0+r()*1.1,i);}
  if(r()<.30){const l=min(g.Y[i]-5,3+r()*13);for(let y=.4;y<l;y+=.75)V(g.X[i]+(r()-.5)*.5+n3(y*.3,i,1,seed)*.7,g.Y[i]-y,g.Z[i]+(r()-.5)*.5+n3(y*.3,i,5,seed)*.7,(r()-.5)*1.2,-1,(r()-.5)*1.2,(1.5+r()*1.2)*(1-.45*y/l),i);}}}
function grow(id,seed){const s=SP[id],r=rng(seed*7919+13),S=s.con?conifer(s,r,seed):broad(s,r,seed),{X,Y,Z,P,D}=S,n=X.length;
 const w=new Float32Array(n),ch=Array.from({length:n},()=>[]);for(let i=n-1;i>=0;i--){if(!ch[i].length)w[i]=1;if(P[i]>=0){ch[P[i]].push(i);w[P[i]]+=w[i];}}
 const isR=new Uint8Array(n);for(const i of S.ROOTS||[])isR[i]=1;if(S.ROOTS&&S.ROOTS.length){w.fill(0);for(let i=n-1;i>=0;i--){if(isR[i])continue;if(!ch[i].some(c=>!isR[c]))w[i]=1;if(P[i]>=0)w[P[i]]+=w[i];}for(const i of S.ROOTS)w[i]=.001;}
 // relax kinks left by the growth steps
 for(let k=0;k<3;k++)for(let i=0;i<n;i++)if(P[i]>=0&&ch[i].length&&!isR[i]){let m=ch[i][0];for(const c of ch[i])if(w[c]>w[m])m=c;const a=P[i];X[i]+=((X[a]+X[m])/2-X[i])*.34;Y[i]+=((Y[a]+Y[m])/2-Y[i])*.34;Z[i]+=((Z[a]+Z[m])/2-Z[i])*.34;}
 const root=[];for(let i=0;i<n;i++)if(P[i]<0)root.push(i);const rad=new Float32Array(n);let wr=0;for(const i of root)wr=max(wr,w[i]);for(let i=0;i<n;i++){let q=max(.028,s.tr*pow(w[i]/wr,1/s.n));if(s.con&&X[i]*X[i]+Z[i]*Z[i]<4&&P[i]<ch.length&&i<s.H/D)q=max(q,s.tr*pow(max(0,1-Y[i]/s.H),.85));rad[i]=isR[i]?0:q;}
 // no limb leaves its parent thicker than nature allows
 for(let i=0;i<n;i++)if(P[i]>=0&&!isR[i]){let m=-1;for(const c of ch[P[i]])if(m<0||w[c]>w[m])m=c;rad[i]=min(rad[i],rad[P[i]]*(i==m?1:.62));}
 if(S.ROOTS)for(const i of S.ROOTS){let k=0,j=i;while(isR[P[j]]){k++;j=P[j];}let m=0;j=i;while(ch[j].length){m++;j=ch[j][0];}rad[i]=s.tr*.40*(1-k/(k+m+1.2))+.05;}
 // chains: the thickest child carries on, the others start limbs of their own
 const C=[],chain=new Int32Array(n).fill(-1);const start=(i,par)=>{const c={n:[i],par,depth:par<0?0:C[par].depth+1,from:P[i],id:C.length};c.limb=c.depth==0?-1:c.depth==1?c.id:C[par].limb;C.push(c);return c};
 const stack=root.map(i=>[i,-1]);while(stack.length){const[i0,par]=stack.pop();const c=start(i0,par);let i=i0;chain[i]=c.id;while(ch[i].length){let m=ch[i][0];for(const q of ch[i])if(w[q]>w[m])m=q;for(const q of ch[i])if(q!=m)stack.push([q,c.id]);i=m;chain[i]=c.id;c.n.push(i);}}
 for(const c of C){c.len=0;c.d=[];let a=c.from>=0?c.from:c.n[0];for(const i of c.n){c.len+=hypot(X[i]-X[a],Y[i]-Y[a],Z[i]-Z[a]);c.d.push(c.len);a=i;}const pd=c.from>=0&&C[c.par]?C[c.par].d[C[c.par].n.indexOf(c.from)]:0;c.base=c.depth>1?C[c.par].base+pd:0;if(s.dead&&c.depth)c.n.forEach((i,k)=>rad[i]*=1-.72*(k+1)/c.n.length);c.ph=r();c.lp=c.limb>=0?(c.limb==c.id?c.ph:C[c.limb].lp):0;}
 // leaf sprays on the outer twigs
 const cand=[];for(let i=0;i<n;i++)if(!isR[i]&&P[i]>=0&&w[i]<=(s.con?2.5:2.2)&&rad[i]<.3&&(!s.con||hypot(X[i],Z[i])>s.R*.10))cand.push(i);const L=[];
 const NC=floor(s.cards*1.3);if(NC)for(let k=0;k<NC;k++){const i=cand[floor((k+r())/NC*cand.length)],a=P[i];let dx=X[i]-X[a],dy=Y[i]-Y[a],dz=Z[i]-Z[a],l=hypot(dx,dy,dz)||1;const j=s.con?.42:1.05;dx=dx/l+(r()-.5)*2*j;dy=dy/l+(r()-.5)*2*j*(s.con?.6:.8)+(s.con?.16:.12);dz=dz/l+(r()-.5)*2*j;l=hypot(dx,dy,dz)||1;const t=r();L.push({x:mix(X[a],X[i],t),y:mix(Y[a],Y[i],t),z:mix(Z[a],Z[i],t),dx:dx/l,dy:dy/l,dz:dz/l,s:s.cs*1.14*(.68+.62*r()),roll:r()*TAU,c:chain[i],i,ph:r()});}
 T_vine(s,r,seed,{X,Y,Z,P,w,rad,C,chain},L);
 // daylight inside the crown, measured through a coarse grid of the leaves
 const g=max(1.1,s.R/11),gn=26,gy=ceil((s.H+6)/g),G=new Float32Array(gn*gn*gy),gi=(x,y,z)=>{const i=floor(x/g+gn/2),j=floor(z/g+gn/2),k=floor(y/g);return i<0||j<0||k<0||i>=gn||j>=gn||k>=gy?-1:(k*gn+j)*gn+i};for(const l of L){const q=gi(l.x+l.dx*l.s*.5,l.y+l.dy*l.s*.5,l.z+l.dz*l.s*.5);if(q>=0)G[q]+=l.s*l.s*.42/(g*g);}
 const DR=[[0,1,0]];for(let i=0;i<6;i++)DR.push([cos(i*TAU/6)*.8,.6,sin(i*TAU/6)*.8],[cos((i+.5)*TAU/6),.12,sin((i+.5)*TAU/6)]);
 const light=(x,y,z)=>{let o=0,ws=0;for(const d of DR){let t=0;for(let k=1;k<9;k++){const q=gi(x+d[0]*g*k,y+d[1]*g*k,z+d[2]*g*k);if(q<0)break;t+=G[q];}const v=.35+d[1];o+=v*exp(-t*.40);ws+=v;}return o/ws};
 return {id,s,X,Y,Z,P,rad,w,ch,C,chain,L,light,D,seed}}
const ceil=Math.ceil;
// ---- turn a grown tree into triangles at a chosen level of detail
function mesh(T,o){const{s,X,Y,Z,P,rad,C}=T,pos=[],nor=[],uv=[],wi=[],ao=[],idx=[];const kr=o.rmin||0;let trunk=null;
 const lv=(c,k)=>{const d=c.base+c.d[k],lw=c.depth?min(1,d/(s.R*1.1)):0;return [lw,c.lp,c.depth>1?min(1,c.d[k]/6):c.depth==1?min(.4,c.d[k]/40):0,c.ph]};
 for(const c of C){if(rad[c.n[0]]<kr)continue;const pts=[];if(c.from>=0)pts.push([c.from,-1]);let lx=0,ly=0,lz=0;c.n.forEach((i,k)=>{if(rad[i]<kr&&k>1)return;const a=pts.length?pts[pts.length-1][0]:-1;if(a>=0&&k<c.n.length-1&&pts.length>1){const b=c.n[k+1];let ux=X[i]-X[a],uy=Y[i]-Y[a],uz=Z[i]-Z[a],l=hypot(ux,uy,uz),vx=X[b]-X[i],vy=Y[b]-Y[i],vz=Z[b]-Z[i],m=hypot(vx,vy,vz);if((ux*vx+uy*vy+uz*vz)/(l*m)>(o.bend||.985)&&l<(o.seg||5)&&abs(rad[a]-rad[i])<.12*rad[a]&&Y[i]>5)return}pts.push([i,k]);});if(pts.length<2)continue;
  const r0=rad[c.n[0]],sg=max(3,Math.round((r0>1?14:r0>.45?10:r0>.18?7:r0>.08?5:3)*(o.rad||1))),rep=max(1,Math.round(r0*TAU/(s.bark==1?3:4.2)));let nx=1,ny=0,nz=0,vv=c.ph*7,b0=-1;if(!pos.length&&c.depth==0)trunk={sides:sg,rings:pts.length};
  pts.forEach(([i,k],q)=>{const a=pts[max(0,q-1)][0],b=pts[min(pts.length-1,q+1)][0];let tx=X[b]-X[a],ty=Y[b]-Y[a],tz=Z[b]-Z[a],l=hypot(tx,ty,tz)||1;tx/=l;ty/=l;tz/=l;let d=nx*tx+ny*ty+nz*tz;nx-=d*tx;ny-=d*ty;nz-=d*tz;l=hypot(nx,ny,nz);if(l<.01){nx=ty;ny=-tx;nz=0;l=hypot(nx,ny,nz)||1;}nx/=l;ny/=l;nz/=l;const bx=ty*nz-tz*ny,by=tz*nx-tx*nz,bz=tx*ny-ty*nx;
   let R=k<0?r0*1.05:rad[i];if(k==0&&c.from>=0)R*=1.12;if(q)vv+=hypot(X[i]-X[a],Y[i]-Y[a],Z[i]-Z[a]);const W=k<0?lv(c,0).map((v,j)=>j%2?v:0):lv(c,k);if(k<0&&c.depth>1){const pc=C[c.par],pk=pc.n.indexOf(c.from),q2=lv(pc,max(0,pk));W[0]=q2[0];W[2]=0;}const br=pos.length/3,li=T.light(X[i],Y[i],Z[i]);
   for(let j=0;j<=sg;j++){const t=j/sg*TAU,cs=cos(t),sn=sin(t);let rr=R;if(c.depth==0){const y=max(0,Y[i]);rr*=1+(s.stems?0:.62)*exp(-y/(s.tr*1.15))*(1+.55*sin(t*5+c.ph*9)+.3*sin(t*3+2))+.055*n3(cs*2+3,y*.35,sn*2+3,T.seed);}else if(r0>.3)rr*=1+.07*n3(cs*2+X[i]*.3,Y[i]*.4,sn*2+Z[i]*.3,T.seed);const px=nx*cs+bx*sn,py=ny*cs+by*sn,pz=nz*cs+bz*sn;pos.push(X[i]+px*rr,Y[i]+py*rr,Z[i]+pz*rr);nor.push(px,py,pz);uv.push(j/sg*rep,vv/(s.bark==1?3:4.2));wi.push(...W);ao.push(li*(Y[i]<3?.72+.09*max(0,Y[i]):1));}
   if(q)for(let j=0;j<sg;j++)idx.push(b0+j,br+j,b0+j+1,b0+j+1,br+j,br+j+1);b0=br;});}
 const wood={pos,nor,uv,wi,ao,idx,trunk};const lp=[],ln=[],lu=[],lw=[],la=[],lx=[],lf=[],cy=s.bole*.6+s.H*.4,st=o.leaf||1,ls=o.ls||1;
 for(let q=0;q<T.L.length;q+=st){const l=T.L[q],S=l.s*ls,c=C[l.c],k=c.n.indexOf(l.i),W=lv(c,max(0,k)),{dx,dy,dz}=l;let ax=dy*0-dz*1,ay=dz*0-dx*0,az=dx*1-dy*0;ax=-dz;ay=0;az=dx;let m=hypot(ax,az)||1;ax/=m;az/=m;const bx=dy*az-dz*ay,by=dz*ax-dx*az,bz=dx*ay-dy*ax,cr=cos(l.roll),sr=sin(l.roll),ux=ax*cr+bx*sr,uy=ay*cr+by*sr,uz=az*cr+bz*sr,fx=dy*uz-dz*uy,fy=dz*ux-dx*uz,fz=dx*uy-dy*ux;
  const X0=l.x-dx*S*.06,Y0=l.y-dy*S*.06,Z0=l.z-dz*S*.06,mx=l.x+dx*S*.5,my=l.y+dy*S*.5,mz=l.z+dz*S*.5;let ox=mx,oy=(my-cy)*.9,oz=mz,ol=hypot(ox,oy,oz)||1;ox/=ol;oy=oy/ol+.18;oz/=ol;const li=T.light(mx,my,mz),bs=lp.length/3;
  for(const[u,v]of [[0,0],[.5,0],[1,0],[0,1],[.5,1],[1,1]]){const f=(u==.5?-.10:.07)*S-v*v*.10*S,e=(u-.5)*S;lp.push(X0+dx*S*v+ux*e+fx*f,Y0+dy*S*v+uy*e+fy*f-v*v*S*.07,Z0+dz*S*v+uz*e+fz*f);const sg=fx*ox+fy*oy+fz*oz<0?-1:1;let a=ox*.74+fx*sg*.40+ux*(u-.5)*.5,b=oy*.74+fy*sg*.40+uy*(u-.5)*.5,d=oz*.74+fz*sg*.40+uz*(u-.5)*.5,k_=hypot(a,b,d)||1;ln.push(a/k_,b/k_,d/k_);lu.push(u,v);lw.push(W[0],W[1],max(W[2],.5),l.ph);la.push(li*(.86+.14*v));lf.push(v);}
  lx.push(bs,bs+1,bs+4,bs,bs+4,bs+3,bs+1,bs+2,bs+5,bs+1,bs+5,bs+4);}
 return {wood,leaf:{pos:lp,nor:ln,uv:lu,wi:lw,ao:la,idx:lx}}}
root.TREES={SP,grow,mesh,rng,n3};if(typeof module!='undefined')module.exports=root.TREES;})(typeof window!='undefined'?window:globalThis);

const { hypot, min, max, cos, sin, floor, sqrt, PI, pow: pow_ } = Math;
/* ============ Limbs: how a tree moves in the wind =========================================================================== */
// A grown tree is taken apart into its limbs: 0 is the trunk, then every big limb, then the branches that sit on it (at most 250).
// Each limb turns about the point where it grows out of its parent, on its own beat: long thin limbs swing slowly, short stiff ones quickly.
// A branch is carried by its limb, the limb by the trunk, and the leaves swing on their stems. Gusts run across the land and through the crown.
// The graphics chip reads the limbs of a kind of tree from three rows of one small picture (LIMB_ROWS), felling.js reads the same list.
const LIMB_MAX = 250, LIMB_ROWS = 3;
/** t: a tree of growTree. whip: how limber this kind is, 1 = maple. -> { id, at: limb of each node and how far along it (0..1), list, lean, beat } */
function takeApart(t, whip = 1) {
  const { X, Y, Z, PA, cnt, main, N, shrub, S } = t, id = new Int32Array(N), way = new Float32Array(N), at = new Float32Array(N), rank = new Uint8Array(N), len = i => hypot(X[i] - X[PA[i]], Y[i] - Y[PA[i]], Z[i] - Z[PA[i]]);
  let list;
  for (let small = 5; ; small += 2) {      // parents always come before their children in the list of nodes
    list = [{ parent: 0, node: 0, nodes: [] }]; const start = (i, parent, r) => { rank[i] = r; id[i] = list.length; list.push({ parent, node: i, nodes: [] }); };
    for (let i = 0; i < N; i++) {
      const p = PA[i]; way[i] = 0;
      if (p < 0) { if (shrub) start(i, 0, 1); else id[i] = rank[i] = 0; } else if (main[p] === i || rank[p] === 2 || cnt[i] < small) { id[i] = id[p]; rank[i] = rank[p]; way[i] = way[p] + len(i); } else { start(i, id[p], rank[p] + 1); way[i] = len(i); }
      list[id[i]].nodes.push(i);
    }
    if (list.length <= LIMB_MAX) break;
  }
  list.forEach((L, k) => {
    const n = L.node, p = PA[n], from = p < 0 ? n : p; let far = .5, x = 0, y = 0, z = 0; for (const i of L.nodes) { far = max(far, way[i]); x += X[i]; y += Y[i]; z += Z[i]; } const m = L.nodes.length; x = x / m - X[from]; y = y / m - Y[from]; z = z / m - Z[from]; const l = hypot(x, y, z) || 1;
    L.pivot = k ? [X[from], Y[from], Z[from]] : [0, 0, 0]; L.axis = k ? [x / l, y / l, z / l] : [0, 1, 0]; L.reach = far; L.r = t.rad(n); L.on = 0; for (const i of L.nodes) at[i] = k ? way[i] / far : 0; if (k && L.parent) L.on = way[from] / list[L.parent].reach;
    L.beat = min(3.2, max(.42, 1500 * L.r / (far * far))); L.flex = min(.24, max(.022, .0016 * far / L.r)) * whip; L.phase = (k * .618034) % 1;
  });
  const H = S.H, tr = shrub ? .12 : S.trunk;
  return { id, at, list, lean: shrub ? .006 : .00030 * H / tr * whip, beat: shrub ? .9 : min(1.1, max(.17, 1150 * tr / (H * H))) };
}
/** writes the limbs into rows row*3 .. row*3+2 of a picture 256 wide */
function writeLimbs(data, row, L) {
  L.list.forEach((q, k) => { const o = n => (row * LIMB_ROWS + n) * 1024 + k * 4; data.set([...q.pivot, q.reach], o(0)); data.set([...q.axis, q.beat], o(1)); data.set([q.parent, q.on, q.flex, q.phase], o(2)); });
}
// The movement itself, for the graphics chip. wi: limb, how far along it, own beat of the leaf, colour. tk: row, lean, beat, length of a leaf spray
const SWAY = `uniform highp sampler2D limbs;uniform vec4 tk;
vec3 turnBy(vec3 p,vec3 c,vec3 w){vec3 r=p-c,k=cross(w,r);return p+k+.5*cross(w,k);}
vec3 limbTurn(vec3 ax,float beat,float flex,float ph,vec3 W,float E,float s){float q=sqrt(E),w=T*6.2832*beat/sqrt(s),p=ph*6.2832,m=.5+.5*sin(w*.19+p*2.3);
 return flex*(cross(ax,W)*(E*.85+q*m*.45*sin(w+p))+cross(ax,vec3(0,1,0))*q*(.10+.42*m)*sin(w*1.07+p*1.7)+vec3(0,1,0)*q*.34*m*sin(w*.83+p*3.1));}
vec3 sway(vec3 p,float tip,inout vec3 n){vec2 cs=normalize(iQ.xy);vec3 W=vec3(WN.x*cs.x-WN.y*cs.y,0.,WN.x*cs.y+WN.y*cs.x);float s=iP.w,ph=iQ.z,E=0.;int k=int(wi.x*255.+.5),row=int(tk.x+.5)*3;
 if(k>0){vec4 A=texelFetch(limbs,ivec2(k,row),0),B=texelFetch(limbs,ivec2(k,row+1),0),C=texelFetch(limbs,ivec2(k,row+2),0);E=push(iP.xz+rotY(A.xyz).xz*s);
  vec3 w=limbTurn(B.xyz,B.w,C.z,C.w+ph,W,E,s)*(.3+.7*wi.y);p=turnBy(p,A.xyz,w);n+=cross(w,n);int m=int(C.x+.5);
  if(m>0){A=texelFetch(limbs,ivec2(m,row),0);B=texelFetch(limbs,ivec2(m,row+1),0);vec4 D=texelFetch(limbs,ivec2(m,row+2),0);w=limbTurn(B.xyz,B.w,D.z,D.w+ph,W,E,s)*(.3+.7*C.y);p=turnBy(p,A.xyz,w);n+=cross(w,n);}}
 if(tip>0.){if(k==0)E=push(iP.xz);float q=sqrt(E),a=wi.z*40.;vec3 f=vec3(sin(T*5.3+a),sin(T*6.1+a*1.6),cos(T*4.7+a*1.3));p+=tip*tk.w*(W*.30*min(E,1.6)+q*.11*f);n+=q*.42*f.yzx;}
 vec3 l=lean(p.y*s,hs.x*s,tk.y,tk.z,ph,push(iP.xz),s),d=vec3(l.x*cs.x-l.z*cs.y,0.,l.x*cs.y+l.z*cs.x);vec3 t=d*1.6/max(p.y*s,1.);n+=vec3(t.x,0.,t.z)*n.y-vec3(0.,dot(t,n),0.);return p+(d-vec3(0.,dot(t,p*s),0.))/s;}
`;
// Shared by the near trees and their pictures. push: how hard the air presses, the square of its speed, less in a storm because a crown folds up and lets it through. lean: how far the trunk is bent at height y, in feet
const LEAN = `float push(vec2 p){float g=gust(p),e=1.45*g*g;return e/(1.+.12*e);}
vec3 lean(float y,float H,float far,float beat,float ph,float E,float s){float u=clamp(y/H,0.,1.3),q=sqrt(E),w=T*6.2832*beat/s+ph*40.,m=.58+.42*sin(w*.17+ph*70.),k=pow(u,1.6)*H*far,a=E+.62*q*m*sin(w),b=.34*q*m*sin(w*1.06+1.3);return vec3(WN.x*a-WN.y*b,0.,WN.y*a+WN.x*b)*k;}
`;

/* ============ Trees through the years ======================================================================================= */
// A square of the woods carries one tree after another. Its dice say how long each of them lives and where in that life the square was in the
// year 0, so any year can be asked for, forward or back, and always gives the same woods. The graphics chip throws the same dice (LIFE).
const DIE = (i, j, k) => { let n = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177); n = Math.imul(n ^ n >>> 13, 1274126177); n = Math.imul(n ^ n >>> 15, 2246822519); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
/** (i, j) the tree's square, low: undergrowth. -> 0 (not there) to 1 (full grown); below 0: dead and bare, but standing */
function growth(i, j, low, year) {
  const span = low ? 28 + 34 * DIE(i, j, 40) : 200 + 260 * DIE(i, j, 40), u = year / span + DIE(i, j, 41), left = (1 - (u - floor(u))) * span, age = span - left - (low ? 1 : 3 + 5 * DIE(i, j, 42)); if (age <= 0) return 0;
  const g = Math.pow(1 - Math.exp(-age / (low ? 3 : 24 + 14 * DIE(i, j, 44))), 1.35); return !low && left < 4 + 6 * DIE(i, j, 45) ? -g : g;
}
const LIFE = `float dice(ivec2 p,int k){uint n=(uint(p.x)*374761393u)^(uint(p.y)*668265263u)^(uint(k)*1274126177u);n=(n^(n>>13))*1274126177u;n=(n^(n>>15))*2246822519u;return float(n^(n>>16))*2.3283064365386963e-10;}
float growth(ivec2 id,bool low,float year){float span=low?28.+34.*dice(id,40):200.+260.*dice(id,40),u=year/span+dice(id,41),left=(1.-fract(u))*span,age=span-left-(low?1.:3.+5.*dice(id,42));if(age<=0.)return 0.;
float g=pow(1.-exp(-age/(low?3.:24.+14.*dice(id,44))),1.35);return !low&&left<4.+6.*dice(id,45)?-g:g;}
`;
const SLIM = g => .70 + .30 * g;      // young trees reach for the light: narrower than they will be

/* ============ Trees of Past Cary, planted here ============================================================================== */
// Past Cary's own trees in the living forest: the same growing code, the same leaves and bark (endless-country.js ("Trees and plants of Past Cary"), nothing redrawn here).
// This file only hands them to forest.js in the form it plants, sways, climbs and photographs trees in. Dead oaks and fallen trunks are his oaks without leaves and twigs. Only the pines stay from "Growing a tree": Past Cary has none.
const TREESCary = window.TREES;

// our kind -> Past Cary's species and its habits, one for each variant forest.js asks for; k: grown smaller
const other = (sp, how) => ({ ...HABIT[sp][0], seed: 7, ...how });      // a second tree of the same habit
const KIND = { bur_oak: { sp: 0, v: [0, 1, 2], n: 'Bur oak' }, white_oak: { sp: 1, v: [1, 0], n: 'White oak' }, black_oak: { sp: 2, v: [0, other(2, { H: 54, R: 16, trunk: .95 })], n: 'Black oak' }, cottonwood: { sp: 3, v: [0, 1], n: 'Cottonwood' }, elm: { sp: 4, v: [0, 1], n: 'American elm' }, ash: { sp: 5, v: [0, 1], n: 'Silver maple' }, willow: { sp: 6, v: [0, 1], n: 'Willow' },
  maple: { sp: 7, v: [0], n: 'Sugar maple' }, basswood: { sp: 8, v: [0, other(8, { H: 66, R: 18.5, base: .3, trunk: 1.15 })], n: 'Basswood' }, hickory: { sp: 9, v: [0], n: 'Shagbark hickory' }, cedar: { sp: 10, v: [0], n: 'Red cedar' }, hazel: { sp: 11, v: [0], n: 'Hazel' }, shrub_wet: { sp: 12, v: [0], n: 'Dogwood' }, sapling: { sp: 13, v: [0], n: 'Sumac' }, shrub_dune: { sp: 11, v: [0], n: 'Sand cherry', k: .68 }, snag: { sp: 0, v: [1, 2], n: 'Dead oak', dead: 1 } };
// Young trees have a shape of their own: a straight thin stem, a narrow crown, leaves as big as those of a grown tree
const YOUNG = { young_oak: { sp: 0, n: 'Young oak', S: { H: 21, R: 6.2, base: .2, lead: .8, trunk: .23, crook: .5, up: .16, lobes: 13, card: 2.6, branch: { stem: .9, widths: [.85, 1, .8, .55, .25], lift: .6, bend: .3, twist: .6, limbs: 15, forks: 4, shoots: 4, dome: .5 } } }, young_elm: { sp: 4, n: 'Young elm', S: { H: 22, R: 6.6, base: .24, lead: .62, trunk: .2, crook: .3, up: .28, lobes: 13, card: 2.6, droop: .2, branch: { stem: .86, widths: [.6, .9, 1, .8, .35], arch: .15, lift: .85, droop: .4, bend: .25, twist: .5, limbs: 14, forks: 4, shoots: 4, dome: .3 } } }, young_maple: { sp: 7, n: 'Young maple', S: { H: 22, R: 5.4, base: .22, lead: .88, trunk: .2, crook: .2, up: .26, lobes: 13, card: 2.6, branch: { stem: .92, widths: [.9, 1, .8, .5, .2], lift: .75, droop: .15, bend: .2, twist: .4, limbs: 15, forks: 4, shoots: 4, dome: .5 } } }, young_poplar: { sp: 3, n: 'Young cottonwood', S: { H: 23, R: 5, base: .16, lead: .92, trunk: .22, crook: .22, up: .34, lobes: 14, card: 2.6, branch: { stem: .93, widths: [.8, 1, .85, .5, .2], lift: .85, droop: .15, bend: .2, twist: .4, limbs: 16, forks: 4, shoots: 4, dome: .4 } } } };
for (const id in YOUNG) { const { sp, n, S } = YOUNG[id]; S.young = 1; S.seed = 40 + sp; S.env = t => pow_(sin(PI * min(1, .16 + t * .84)), .8) * (1 - .25 * t); KIND[id] = { sp, v: [S], n }; }
const GROWS_FROM = { bur_oak: 'young_oak', white_oak: 'young_oak', black_oak: 'young_oak', hickory: 'young_maple', maple: 'young_maple', basswood: 'young_maple', elm: 'young_elm', ash: 'young_elm', cottonwood: 'young_poplar' };
// how limber the wood is, 1 = maple; and how far a spray of leaves swings, as a share of its length
const LIMBER = { bur_oak: .8, white_oak: .85, black_oak: .9, cottonwood: 1.3, elm: 1.25, ash: 1.2, willow: 1.8, maple: 1, basswood: 1.05, hickory: .75, cedar: .9, young_oak: 1.2, young_elm: 1.6, young_maple: 1.4, young_poplar: 1.7 }, SWINGS = { willow: 1.7, cottonwood: 1.35, ash: 1.2, cedar: .5 };
const HUE = .08;      // each spray leans this much to yellow or to blue
for (const id in KIND) { const { sp, v, n, k = 1 } = KIND[id], S = HABIT[sp][v[0]] || v[0]; TREESCary.SP[id] = { name: n, cary: sp, H: S.H * k, R: S.R * k, tr: S.trunk * k, bole: S.base * S.H * k, stems: S.stems || 0, stiff: 1, leaf: 0, bark: 0, tint: [1, 1, 1], barkTint: BARK[sp].map(c => c * 1.35), con: sp === 10 ? 'cedar' : undefined, k, dead: KIND[id].dead, ...(KIND[id].dead ? { barkTint: [.46, .43, .39] } : {}) }; }

let tex = null;
/** leaf sheet and bark, drawn once */
function sheets(THREE) {
  if (tex) return tex; const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(2048, 1024) : Object.assign(document.createElement('canvas'), { width: 2048, height: 1024 }), g = c.getContext('2d', { willReadFrequently: true });
  for (const fine of [0, 1]) FOL.forEach((F, i) => { g.save(); g.translate((i % 4) * 256 + fine * 1024, Math.floor(i / 4) * 256); g.beginPath(); g.rect(3, 3, 250, 250); g.clip(); drawSprig(g, F, i, fine); g.restore(); });
  return tex = { leaf: atlasTexture(THREE, c, 256, 256), bark: barkTexture(THREE) };
}

const grow0 = TREESCary.grow, mesh0 = TREESCary.mesh;
TREESCary.grow = (id, seed) => {
  const K = KIND[id]; if (!K) return grow0(id, seed); const s = TREESCary.SP[id], t = growTree(K.sp, K.v[(seed - 1) % K.v.length]), n = t.N, k = s.k, X = t.X.map(v => v * k), Y = t.Y.map(v => v * k), Z = t.Z.map(v => v * k), P = t.PA, rad = new Float32Array(n), ch = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++) { rad[i] = t.rad(i) * k; if (P[i] >= 0) ch[P[i]].push(i); }
  // limbs as chains of nodes, for climbing: the thickest branch carries on, the others start limbs of their own
  const C = [], chain = new Int32Array(n).fill(-1), root = []; for (let i = 0; i < n; i++) if (P[i] < 0) root.push([i, -1]);
  while (root.length) { const [i0, par] = root.pop(), c = { n: [i0], par, depth: par < 0 ? 0 : C[par].depth + 1, id: C.length }; C.push(c); let i = i0; chain[i] = c.id; while (ch[i].length) { const m = t.main[i] >= 0 ? t.main[i] : ch[i][0]; for (const q of ch[i]) if (q !== m) root.push([q, c.id]); i = m; chain[i] = c.id; c.n.push(i); } }
  return { id, s, X, Y, Z, P, rad, ch, C, chain, L: [], seed, cary: t, limbs: takeApart(k === 1 ? t : { ...t, X, Y, Z, rad: i => rad[i], S: { ...t.S, H: t.S.H * k } }, LIMBER[id] || 1) };
};
/** The wood of a tree as tubes along its limbs. o: { thin: thinnest wood drawn, in feet; skip: nodes left out between two rings; sides } -> lists for forest.js and the node of every point */
function woodOf(T, o) {
  const { X, Y, Z, P, rad, ch, cary: t, s } = T, { main, N, y0, shrub, sp } = t, k = s.k, H = s.H, foot = shrub ? 0 : s.tr, pos = [], nor = [], uv = [], ao = [], node = [], idx = [], line0 = { sides: 0, rings: 0 }, toes = 6 + sp % 2;
  for (let a = 0; a < N; a++) {
    if (P[a] >= 0 && main[P[a]] === a) continue; const r0 = rad[a]; if (r0 < o.thin || s.dead && a && (r0 < .1 || reachOf(T, P[a]))) continue;      // a limb begins here
    const snapped = s.dead && a ? .34 + .5 * DIE(a, sp, 47) : 9, reach = T.limbs.at, line = [], from = P[a], put = (i, r) => line.push([X[i], Y[i], Z[i], r, i]); if (from >= 0) put(from, min(rad[from] * .8, r0 * 1.25));
    for (let i = a, n = 0; i >= 0; i = main[i], n++) { const broken = n > 1 && (T.limbs.id[i] ? reach[i] > snapped : s.dead && Y[i] > H * .74), end = main[i] < 0 || broken; if (end || n % o.skip === 0 || !shrub && Y[i] < y0 * k * .2) put(i, broken ? rad[i] * .3 : end ? .01 : rad[i]); if (rad[i] < o.thin * .6 || broken) break; } if (line.length < 2) continue;
    const trunk = r0 > .8, sides = trunk ? !pos.length && o.sides > 8 && foot ? toes * 2 : o.sides : r0 > .28 ? o.limb || max(4, ceil_(o.sides * .55)) : 3, rep = max(1, Math.round(r0 * 1.6)), base = pos.length / 3, last = line.length - 1; if (!base) Object.assign(line0, { sides, rings: line.length }); let ux = 1, uy = 0, uz = 0, v = 0;
    for (let q = 0; q <= last; q++) {
      const [x, y, z, r, i] = line[q], A = line[max(0, q - 1)], B = line[min(last, q + 1)]; let dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], l = hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
      let wx = dy * uz - dz * uy, wy = dz * ux - dx * uz, wz = dx * uy - dy * ux; l = hypot(wx, wy, wz); if (l < .1) { wx = dy; wy = -dx; wz = 0; l = hypot(wx, wy) || 1; } wx /= l; wy /= l; wz /= l; ux = wy * dz - wz * dy; uy = wz * dx - wx * dz; uz = wx * dy - wy * dx;
      if (q) v += hypot(x - line[q - 1][0], y - line[q - 1][1], z - line[q - 1][2]); const dim = .62 + .38 * soft((.9 - (y - y0 * k) / (t.CH * k) * .8) / .8), root = trunk && foot ? .62 * exp_(-max(0, y + .2) / (foot * .62)) : 0;
      for (let e = 0; e <= sides; e++) {
        const f = e / sides * 6.2831853, c = cos(f), n = sin(f), h = .5 + .5 * cos(toes * f), R = r * (1 + root * (.25 + .55 * h * (.8 + .5 * sin(sp + e * 2.4)))), lean = root * .55 * .5 * toes * sin(toes * f) / (1 + root); let nx = wx * c + ux * n, ny = wy * c + uy * n, nz = wz * c + uz * n; pos.push(x + nx * R, y + ny * R, z + nz * R);
        nx += (ux * c - wx * n) * lean; ny += (uy * c - wy * n) * lean; nz += (uz * c - wz * n) * lean; const m = hypot(nx, ny, nz) || 1; nor.push(nx / m, ny / m, nz / m); uv.push(e / sides * rep, v / (5 * k)); ao.push(dim * (1 - .35 * root * (1 - h))); node.push(q ? i : from >= 0 ? a : i);
      }
      if (q) for (let e = 0; e < sides; e++) { const m = base + (q - 1) * (sides + 1) + e, n = m + sides + 1; idx.push(m, m + 1, n, n, m + 1, n + 1); }
    }
  }
  return { pos, nor, uv, ao, node, idx, /* the trunk is the first tube: so many sides, so many rings */ trunk: line0 };
}
/** on a dead tree: is this node past the place where its limb broke off */
const reachOf = (T, i) => { for (; i > 0; i = T.P[i]) { const a = headOf(T, i); if (T.limbs.id[i] && a && T.limbs.at[i] > .34 + .5 * DIE(a, T.cary.sp, 47)) return true; } return false; }, headOf = (T, i) => { while (T.P[i] >= 0 && T.cary.main[T.P[i]] === i) i = T.P[i]; return i; };
const ceil_ = Math.ceil, exp_ = Math.exp, soft = v => { v = min(1, max(0, v)); return v * v * (3 - 2 * v); };
// The same tree in three amounts of detail. Its sprigs of leaves stand in an order of which any first part covers the whole crown evenly: further off
// the later ones shrink away while the first grow, so the leaves keep their places, their gaps and the area they cover (sized() on the graphics chip).
// share: how many sprigs are left at the second and third level; grown: how much larger those have become
const LEVELS = { share: [1, .34, .115], grown: [1, 1.62, 2.55] };
/** -> { woods: the wood for each level, leaf: all sprigs; at: middle of its sprig and place in the order, for every corner } */
TREESCary.mesh = (T, o) => {
  if (!T.cary) return mesh0(T, o); const t = T.cary, sh = t.shrub, sp = t.sp, young = !!t.S.young, H = t.S.H, k = T.s.k, L = T.limbs, first = HABIT[sp][0] === t.S;
  const m = treeMesh(t, { thr: 1e9, skip: 9, sides: 3, scale: 1, cards: T.s.dead ? 0 : t.shoots ? 1e9 : sh ? 130 : sp === 10 ? 420 : first ? 1250 : 1000 }), n = m.position.length / 12;
  const leaf = { pos: [], nor: [], uv: [], wi: [], ao: [], node: [], at: [], idx: [] }, order = Array.from({ length: n }, (_, i) => i); if (!t.shoots) order.sort((a, b) => a * .618034 % 1 - b * .618034 % 1);
  // each spray belongs to the node it was grown on; the sign of its shade says which end of it swings free
  order.forEach((q, i) => {
    const mid = [0, 1, 2].map(a => { let v = 0; for (let e = 0; e < 4; e++) v += m.position[(q * 4 + e) * 3 + a] / 4; return v * k; });
    for (let e = 0; e < 4; e++) { const c = q * 4 + e, j = c * 3, C = m.color, b = m.node[c]; for (let a = 0; a < 3; a++) { leaf.pos.push(m.position[j + a] * k); leaf.nor.push(m.normal[j + a]); } leaf.uv.push(m.uv[c * 2], m.uv[c * 2 + 1]); leaf.ao.push(C[j + 1] / 1.5 * (e > 1 ? -1 : 1)); leaf.node.push(b); leaf.at.push(...mid, (i + .5) / n); leaf.wi.push(L.id[b] / 255, L.at[b], m.aL[j + 1], (C[j] / C[j + 1] - 1) / (2 * HUE) + .5); }
    leaf.idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
  });
  const dead = T.s.dead, woods = [{ thin: dead ? .06 : sh ? .018 : H * (o.lite ? .0030 : .0021), skip: o.lite ? 3 : 2, sides: o.lite ? 10 : 14 }, { thin: dead ? .12 : sh ? .03 : H * .0058, skip: 4, sides: 5 }, { thin: dead ? .2 : sh ? .05 : H * .010, skip: 7, sides: 4, limb: 3 }]
    .map(how => { const W = woodOf(T, how), wood = { ...W, wi: [] }; for (const q of wood.node) wood.wi.push(L.id[q] / 255, L.at[q], 0, 0); return wood; });
  return { woods, leaf };
};
window.CARY = { sheets, HUE, levels: LEVELS,
  sway: SWAY, lean: LEAN, life: LIFE, growth, slim: SLIM, young: GROWS_FROM, writeLimbs, rows: LIMB_ROWS, swings: SWINGS, die: DIE,
  // colour of one tree among the others, and sunlight on and through its leaves
  leaf: `vec3 caryHue(float h){return 1.28*mix(vec3(1.12,.98,.85),vec3(.90,1.02,1.),h)*(.86+.28*fract(h*7.3));}
vec3 caryLit(vec3 al,vec3 n,vec3 w,float ao,float sh){vec3 v=normalize(cameraPosition-w);float nl=dot(n,SUN),d=clamp((nl+.32)/1.7424,0.,1.),back=(.32+.95*pow(clamp(dot(-v,SUN),0.,1.),3.))*clamp(.55-.6*nl,0.,1.);return al*(SUNC*sh*(d+back*vec3(1.05,1.15,.45))+(skyL(n)+BNC*.6)*ao*OPEN(w));}
// how much open sky a leaf sees, from the shade its place in the crown was given
float caryAO(float a){return mix(.26,1.,smoothstep(.30,.78,a));}
` };

/* ============ Woods far away ================================================================================================ */
// Far woods. The graphics chip plants them itself, so they are there at once, however fast the eye flies.
// Two small maps round the eye say how high the ground is, how thick the woods are and which kinds grow there. Four nested rings read them:
//   1 the very trees that planting puts there close by, the strongest of every 38 ft square;  2 the strongest of every 76 ft square;
//   3 whole stands of forest as one picture;  4 broad stands, out to the horizon.
// Every ring keeps a part of the trees of the ring before it, at the same spot, of the same kind and size, so nothing jumps on the way in or out.
(function(root){
const {floor,min,max,hypot,ceil,sqrt}=Math,N=256,B=16,T=16,G1=19;
// the planting's own dice (forest.js h2), bit for bit
const DICE=`float h2(ivec2 p,int k){uint n=(uint(p.x)*374761393u)^(uint(p.y)*668265263u)^(uint(k)*1274126177u);n=(n^(n>>13))*1274126177u;n=(n^(n>>15))*2246822519u;return float(n^(n>>16))*2.3283064365386963e-10;}`;
const MAPS=farLand=>`uniform highp sampler2D mA,mB;uniform sampler2D mC;uniform vec4 mW[2];${farLand?'uniform highp sampler2D uFarH;uniform vec4 uFarBox;':''}
vec4 mt(int l,ivec2 c){ivec2 q=c&${N-1};return l==0?texelFetch(mA,q,0):texelFetch(mB,q,0);}
// which map knows this place: 0 fine, 1 coarse, -1 none
int lvl(vec2 p){vec2 e=abs(p-mW[0].xy);if(max(e.x,e.y)<mW[0].w)return 0;e=abs(p-mW[1].xy);return max(e.x,e.y)<mW[1].w?1:-1;}
// the banks of the waters, 30 ft fine: how thick the woods are there, where the fine map says so
float bankC(int l,vec2 p,float C){if(l>0)return C;vec2 s=texture(mC,p/mW[0].z/256.).rg;return s.r+C*(1.-s.g);}
// height of the ground, thickness of the woods, and the nearest square of the map
float look(int l,vec2 p,out float C,out vec4 n){vec2 g=p/mW[l].z-.5,f=fract(g);ivec2 c=ivec2(floor(g));vec4 a=mt(l,c),b=mt(l,c+ivec2(1,0)),d=mt(l,c+ivec2(0,1)),h=mt(l,c+ivec2(1,1));C=mix(mix(a.y,b.y,f.x),mix(d.y,h.y,f.x),f.y);n=f.x<.5?(f.y<.5?a:d):(f.y<.5?b:h);
 if(mod(floor(n.w/8.),2.)>.5)C=0.;if(n.y<=.01)n=a.y>.01?a:b.y>.01?b:d.y>.01?d:h;${farLand?'if(l==1)return texture(uFarH,(p-uFarBox.xy)/uFarBox.zw).r;':''}return mix(mix(a.x,b.x,f.x),mix(d.x,h.x,f.x),f.y);}
`;
/** The two maps. X: {eco, site, height, keep, byKey, farLand: {uFarH, uFarBox}: the land page's own far heights (optional)} */
function maps(THREE,X){
 const LV=[120,480].map((cell,l)=>{const data=new Float32Array(N*N*4),tex=new THREE.DataTexture(data,N,N,THREE.RGBAFormat,THREE.FloatType);tex.minFilter=tex.magFilter=THREE.NearestFilter;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.needsUpdate=true;return {l,cell,data,tex,has:new Map(),dirty:0,left:0}});
 const order=[];for(let a=-N/B/2;a<N/B/2;a++)for(let b=-N/B/2;b<N/B/2;b++)order.push([hypot(a+.5,b+.5),a,b]);order.sort((a,b)=>a[0]-b[0]);
 const wrap=v=>((v%N)+N)%N;
 // the banks: 4 by 4 dots for every square of the fine map. Red: thickness of the woods, green: 1 where red counts
 const FN=N*4,fine=new Uint8Array(FN*FN*2),texC=new THREE.DataTexture(fine,FN,FN,THREE.RGFormat,THREE.UnsignedByteType);texC.minFilter=texC.magFilter=THREE.LinearFilter;texC.wrapS=texC.wrapT=THREE.RepeatWrapping;texC.unpackAlignment=1;texC.needsUpdate=true;
 function shore(i,j,near){const u=wrap(i)*4,v=wrap(j)*4;for(let b=0;b<4;b++)for(let a=0;a<4;a++){const k=((v+b)*FN+u+a)*2;let c=0;if(near){const x=(i*4+a+.5)*30,y=(j*4+b+.5)*30,g=X.site(x,y,1);c=X.eco(g,x,y).c;if(c>.01&&X.keep(x,y))c=0;}fine[k]=c*255;fine[k+1]=near?255:0;}}
 // one square: ground height, how thick the woods are 0..1, three kinds in planting order, and packed: stand picture + 8 water + 16 where kind one ends + 4096 where kind two ends
 const one=[0,0,0,0];function ask(x,y){const g=X.site(x,y,1),E=X.eco(g,x,y);let C=E.c,code=0,st=0;one[0]=g.h??X.height(x,y);if(C>.01&&X.keep(x,y))C=0;
  if(C>.01){let t=0;const A=[];for(const s in E.W)if(E.W[s]>0){A.push({s,a:t,b:t+=E.W[s],w:E.W[s]});}const top=A.filter(q=>q.s!='snag').sort((p,q)=>q.w-p.w).slice(0,3).sort((p,q)=>p.a-q.a);
   if(!top.length)C=0;else {const k=i=>X.byKey[top[min(i,top.length-1)].s][0].li,end=i=>top[i+1]?floor(max(0,min(1,(top[i].b+top[i+1].a)/2/t))*255):255;code=k(0)+32*k(1)+1024*k(2);
    const W=E.W,wet=(W.elm||0)+(W.ash||0)+(W.cottonwood||0),con=(W.jack_pine||0)+(W.white_pine||0)+(W.cedar||0),rich=(W.maple||0)+(W.basswood||0);st=(con>t*.35?3:wet>t*.45?2:rich>t*.35?1:0)+16*end(0)+4096*(top[1]?end(1):255);}}
  one[1]=C;one[2]=code;one[3]=st+(g.d!==undefined&&g.d<0?8:0);return g.d!==undefined&&g.d<340&&g.d>-90&&!(g.lake>.4);}
 function*fill(L,bi,bj,step){const c=L.cell,D=L.data;for(let b=0;b<B;b+=step){for(let a=0;a<B;a+=step){const i=bi*B+a,j=bj*B+b;const by=ask((i+step/2)*c,(j+step/2)*c);if(!L.l)for(let q=0;q<step;q++)for(let p=0;p<step;p++)shore(i+p,j+q,by&&step==1);for(let q=0;q<step;q++)for(let p=0;p<step;p++)D.set(one,(wrap(j+q)*N+wrap(i+p))*4);if((a&3)==3||step>1)yield;}}}
 let job=null;const uniforms={mA:{value:LV[0].tex},mB:{value:LV[1].tex},mC:{value:texC},mW:{value:LV.map(()=>new THREE.Vector4())},...(X.farLand||{})};let up=0;
 // first every square roughly, sixteen at a time, then finely from the eye outward
 function update(x,y,ms){const t0=performance.now();let left=0;for(const L of LV)L.left=0;
  for(const step of [4,1])for(const L of LV){const s=L.cell*B,ci=Math.round(x/s),cj=Math.round(y/s);for(const[,a,b]of order){const i=ci+a,j=cj+b,slot=((i%16)+16)%16*16+((j%16)+16)%16,key=i*65536+j,h=L.has.get(slot);if(h&&h[0]===key&&h[1]<=step)continue;if(performance.now()-t0>ms){L.left++;continue}const id=L.l+':'+key+':'+step;if(!job||job.id!==id)job={id,g:fill(L,i,j,step)};let r;do r=job.g.next();while(!r.done&&performance.now()-t0<=ms);if(!r.done){L.left++;continue}job=null;L.has.set(slot,[key,step]);L.dirty++;}
   uniforms.mW.value[L.l].set(ci*s,cj*s,L.cell,(N/2-B/2-1)*L.cell);}
  // send a map when it is whole, or now and then while it grows
  up++;for(const L of LV){left+=L.left;if(L.dirty&&(!L.left||up%10==0)){L.tex.needsUpdate=true;if(!L.l)texC.needsUpdate=true;L.dirty=0;}}return left}
 return {LV,uniforms,glsl:MAPS(!!X.farLand),update,clear(){job=null;for(const L of LV)L.has.clear();},dispose(){for(const L of LV)L.tex.dispose();texC.dispose();}}}
/** The rings. X: {group, imat, smat: picture and shadow materials, maps, LT, RAD, stand: first layer of the stand pictures, open: the open groves among them, reach: {value: where planted trees end}, shade(): is there a sun} */
function create(THREE,X){const{LT,RAD}=X,M=X.maps,uM=M.uniforms;
 // ---- rings. m = planting squares per side (trees) or cell = feet (stands); a..A it comes in, b..B it goes out; s0..s1 its trees grow a little to close the gaps
 const R1=LT?3900:8200,R2=LT?9500:17000,R3=LT?25000:36000,R4=LT?56000:62000,f=.84;
 const RINGS=[{m:2,A:0,B:R1,s0:1,s1:1.16},{m:4,A:R1,B:R2,s0:1.16,s1:1.55},{cell:215,A:R2,B:R3,s0:1,s1:1},{cell:560,A:R3,B:R4,s0:2.5,s1:2.5}];
 const pos=[],cel=[],ix=[];for(let j=0;j<T;j++)for(let i=0;i<T;i++){const k=pos.length/3;for(const[p,q]of [[-1,-1],[1,-1],[1,1],[-1,1]]){pos.push(p,q,0);cel.push(i,j);}ix.push(k,k+1,k+2,k,k+2,k+3);}
 const aP=new THREE.Float32BufferAttribute(pos,3),aC=new THREE.Float32BufferAttribute(cel,2);
 const PLACE=m=>DICE+`attribute vec2 aC,aT;uniform vec4 rg;vec4 iP,iQ;
bool place(){ivec2 id=ivec2(aT+aC);`+(m?`vec2 mid=(vec2(id)+.5)*${(m*G1).toFixed(1)};int l=lvl(mid);if(l<0)return false;float C;vec4 n;look(l,mid,C,n);if(bankC(l,mid,C)<.004&&bankC(l,mid+20.,C)<.004&&bankC(l,mid-20.,C)<.004)return false;
 // the strongest tree of the square, by the planting's own order
 float bp=-1.,many=0.;ivec2 s=ivec2(0);for(int a=0;a<${m};a++)for(int b=0;b<${m};b++){ivec2 t=id*${m}+ivec2(a,b);if(h2(t,3)<bankC(l,(vec2(t)+.5)*${G1}.,C)){many++;float p=h2(t,5);if(p>bp){bp=p;s=t;}}}if(bp<0.)return false;
 vec2 p=(vec2(s)+.08+.84*vec2(h2(s,1),h2(s,2)))*${G1}.;float Cq;vec4 nq;float z=look(l,p,Cq,nq);if(bankC(l,p,Cq)<=.02)return false;
 float r=h2(s,4),h=h2(s,7),q=n.z,e=floor(n.w/16.),p1=(mod(e,256.)+.5)/255.,p2=(floor(e/256.)+.5)/255.,li=r<p1?mod(q,32.):r<p2?mod(floor(q/32.),32.):floor(q/1024.);li+=mod(floor(h*997.),texelFetch(inf,ivec2(int(li+.5),1),0).x);
 float d=distance(cameraPosition,vec3(p.x,z+30.,-p.y));iP=vec4(p.x,z-.25,-p.y,(.58+.50*h2(s,6)+(h2(s,10)>.90?.24:0.))*mix(rg.x,rg.y,smoothstep(rg.z,rg.w,d)));{float g=mix(rg.x,rg.y,smoothstep(rg.z,rg.w,d));crowd=max(1.,many/(g*g));}iQ=vec4(mod(h*81.6814089933,6.28318530718),li,h,h2(s,8));return true;}
`:`vec2 p=(vec2(id)+.08+.84*vec2(h2(id,71),h2(id,72)))*rg.x;int l=lvl(p);if(l<0)return false;float C;vec4 n;float z=look(l,p,C,n);C=bankC(l,p,C);if(C<.02)return false;bool open=C<.52;float r=h2(id,73);if(r>=(open?C*2.1:C*1.3))return false;
 float r5=h2(id,75),st=mod(n.w,8.);iP=vec4(p.x,z-3.,-p.y,rg.y*(open?.86+.24*r5:(.74+.34*C)*(.9+.2*r5)));iQ=vec4(floor(h2(id,76)*4.)*1.5708+.4*h2(id,74),${X.stand}.+(open?${X.open}.+(st>2.5?1.:0.):st),r5,.5);return true;}
`);
 const kit=s=>{const i=s.indexOf('void main(){');return [s.slice(0,i),s.slice(i+12)]};
 const put=(m,src)=>{const[h,b]=kit(src.replace('attribute vec4 iP,iQ;','').replace('/*MAPS*/',M.glsl));return h+PLACE(m)+'void main(){if(!place()){gl_Position=vec4(2.,2.,2.,1.);return;}'+b};
 // broad stands keep the height of real trees: only their width grows
 const change=(s,a,b)=>{if(!s.includes(a))throw Error('trees.js, far woods: '+a);return s.replace(a,b);},wide=s=>change(change(s,'l.xz*=wd;','l.xz*=wd;l.y/=max(1.,s*.8);'),'vec3 c=jP.xyz+vec3(0.,H*.5*s,0.)','vec3 c=jP.xyz+vec3(0.,H*.5*s/max(1.,s*.8),0.)');
 const keepBlend=(m,q)=>{for(const k of ['blending','blendSrc','blendDst','blendSrcAlpha','blendDstAlpha','blendEquation','alphaToCoverage','transparent','depthWrite','side'])m[k]=q[k];return m};
 const rings=RINGS.map((q,n)=>{const s=q.m?q.m*G1:q.cell,g=new THREE.InstancedBufferGeometry(),at=new THREE.InstancedBufferAttribute(new Float32Array(700*2),2);at.setUsage(THREE.DynamicDrawUsage);g.setAttribute('position',aP);g.setAttribute('aC',aC);g.setAttribute('aT',at);g.setIndex(ix);g.instanceCount=0;
  const own={...uM,far:{value:new THREE.Vector2(q.B*f,q.B)},nf:n?{value:new THREE.Vector2(q.A*f,q.A)}:X.reach,rg:{value:q.m?new THREE.Vector4(q.s0,q.s1,n?q.A*f:RAD,q.B*f):new THREE.Vector4(q.cell,q.s0,0,0)}},mk=src=>keepBlend(new THREE.ShaderMaterial({uniforms:{...src.uniforms,...own},vertexShader:q.m?put(q.m,src.vertexShader):wide(put(0,src.vertexShader)),fragmentShader:src.fragmentShader}),src);
  const add=(mat,o,nm)=>{const mesh=new THREE.Mesh(g,mat);mesh.frustumCulled=false;mesh.renderOrder=o;mesh.name=nm;X.group.add(mesh);return mesh};
  return {...q,s,g,at,n,mesh:add(mk(X.imat),3+n*.1,'far woods '+(n+1)),shade:q.m&&X.smat?add(mk(X.smat),X.smat.userData.order,'far shade '+(n+1)):null}});
 const sph=new THREE.Sphere(),st={tris:0,left:-1},L_=[];
 return {stats:st,rings,maps:M.LV,
  /** x, y, z: the eye; g: ground height below it; fr: its frustum; near: where planted trees end now */
  update(x,y,z,g,fr,ms,on,near,town=false){st.left=M.update(x,y,ms);st.tris=0;const up2=max(0,z-g-60)**2;for(const r of rings){const out=sqrt(max(0,r.B*r.B-up2)),inn=sqrt(max(0,((r.n?r.A*f:near*.8)-60)**2-(z-g+400)**2)),s=r.s*T,ci=floor(x/s),cj=floor(y/s),R=ceil(out/s);L_.length=0;
   if(on&&out>0&&!(town&&r.n))for(let i=ci-R;i<=ci+R;i++)for(let j=cj-R;j<=cj+R;j++){const mx=(i+.5)*s,my=(j+.5)*s,d=hypot(mx-x,my-y);if(d-s*.71>out||d+s*.71<inn)continue;sph.center.set(mx,g,-my);sph.radius=s*.71+(r.m?240:460);if(fr.intersectsSphere(sph))L_.push([d,i,j]);}
   L_.sort((a,b)=>a[0]-b[0]);const n=min(700,L_.length);for(let k=0;k<n;k++){r.at.array[k*2]=L_[k][1]*T;r.at.array[k*2+1]=L_[k][2]*T;}
   r.g.instanceCount=n;r.mesh.visible=n>0;if(r.shade)r.shade.visible=n>0&&X.shade()&&(!r.n||up2>8100);if(n){r.at.clearUpdateRanges();r.at.addUpdateRange(0,n*2);r.at.needsUpdate=true;}st.tris+=n*T*T*2;r.tiles=n;}},
  clear:M.clear,dispose(){for(const r of rings){X.group.remove(r.mesh);if(r.shade)X.group.remove(r.shade);r.g.dispose();r.mesh.material.dispose();}M.dispose();}}}
root.FARWOODS={maps,create};})(window);

/* ============ Forest ======================================================================================================== */
// The living forest. Needs three.min.js (r160), light.js, forest-tex.js, trees.js.
//   const F=FOREST.create(THREE,renderer,{height:(x,y)=>z, site:(x,y)=>({wet,sand,shelter,slope,d}), radius:6000, keepOut:(x,y)=>bool});
//   env, vast: see README, for scenes with their own sun and sky, and woods to the horizon.
//   scene.add(F.group); each frame: F.update(camera,seconds)  before rendering the scene.
// x east, y north, z up in feet (map frame). three.js position is (x, z, -y).
// Distance chain: full tree -> reduced tree -> picture of that same tree from 64 directions (planted here as far as `radius`, then by the
// graphics chip in far.js, the same trees) -> one picture of a whole stand -> broad stands to the horizon.
(function(root){
const{SP}=TREES,grow=(...a)=>TREES.grow(...a),mesh=(...a)=>TREES.mesh(...a),PC=root.CARY||null,TAU=Math.PI*2,{floor,max,min,hypot,sin,cos}=Math;
// kinds as named from the 1830s records. 'ash' stands for the wet-ground maples and ashes, drawn as silver maple
const KEYS=['bur_oak','bur_oak:2','white_oak','white_oak:2','black_oak','black_oak:2','cottonwood','cottonwood:2','elm','elm:2','ash','ash:2','hickory','maple','basswood','basswood:2','willow:2','white_pine','jack_pine','cedar','willow','hazel','shrub_dune','shrub_wet','sapling','snag','log','young_oak','young_elm','young_maple','young_poplar']; // at most 32: the far maps keep a kind in five bits
// whole stands of forest as one picture, for the far woods (far.js): oak, maple and basswood, wet ground, pines on sand. [kind, share]
const STANDS=[[['white_oak',4],['bur_oak',2],['black_oak',2],['hickory',2]],[['maple',5],['basswood',3],['white_oak',1],['elm',1]],[['elm',3],['ash',3],['cottonwood',2],['willow',1]],[['jack_pine',3],['black_oak',2],['white_pine',2],['cedar',1]],[['bur_oak',5],['black_oak',2],['white_oak',1]],[['black_oak',3],['jack_pine',2],['cedar',2]]],OPEN=4,SR_=150,NL=KEYS.length+STANDS.length;
const h2=(i,j,k)=>{let n=Math.imul(i,374761393)^Math.imul(j,668265263)^Math.imul(k,1274126177);n=Math.imul(n^n>>>13,1274126177);n=Math.imul(n^n>>>15,2246822519);return ((n^n>>>16)>>>0)/4294967296};
const vn=(x,y,k)=>{const i=floor(x),j=floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g);return (h2(i,j,k)*(1-u)+h2(i+1,j,k)*u)*(1-v)+(h2(i,j+1,k)*(1-u)+h2(i+1,j+1,k)*u)*v};
const cl=(v,a,b)=>v<a?a:v>b?b:v,ss=(a,b,v)=>{v=cl((v-a)/(b-a),0,1);return v*v*(3-2*v)};
// ---- what grows where. Fire kept the open prairie clear; trees held on behind rivers, in ravines, on sand and on wet banks.
// g.wood, g.known (optional): tree cover from an old survey and how much to trust it here, both 0..1
// g.d: feet to the water's edge; g.half: half the width of the stream there; g.lake, g.man, g.cut 0..1: the great lake, made ground, a dug canal
/** Groves along the streams: a ragged belt of tall wood, 60 to 250 ft deep, broken by open reaches and thinner where the survey found prairie down to the water. low: the bank of a wide river, where only willows and shrubs stand so that the water stays in sight */
function banks(g,x,y,kn,wd){const o={belt:0,low:0};if(g.d===undefined||g.d>262||g.d<0||g.sand>.5||g.lake>.4)return o;
 const n=vn(x/560,y/560,41)*.6+vn(x/190,y/190,42)*.4,bare=kn*(1-wd),out=(60+190*ss(.32,.66,n))*(1-.45*bare),open=ss(.30,.46,vn(x/820,y/820,43)*.55+vn(x/240,y/240,44)*.45+.22*g.shelter-.10*bare);
 o.belt=(1-ss(out*.62,out,g.d))*open*(1-ss(.68,.80,g.wet))*(1-ss(.25,.6,g.man||0))*(1-.9*(g.cut||0));const back=25+15*n;o.low=ss(20,30,g.half||0)*(1-ss(back-7,back+7,g.d));return o}
function ecology(g,x,y){const w=g.wet,sd=g.sand,W={},kn=g.known||0,wd=kn?ss(.12,.62,g.wood+(vn(x/170,y/170,21)-.5)*.34*ss(0,.12,g.wood)):0,s=kn?g.shelter+(.04+.80*wd-g.shelter)*kn:g.shelter;if(g.d!==undefined&&g.d<3||w>.93)return {c:0,W,u:0,U:W};
 const grove=ss(.42,.62,vn(x/1500,y/1500,3)*.62+vn(x/420,y/420,4)*.38+(s-.35)*.55),dry=1-ss(.45,.68,w),bank=g.d!==undefined?1-ss(40,190,g.d):0;let c;
 if(sd>.5){const back=g.d!==undefined?ss(90,520,g.d):1;W.black_oak=2.6*back;W.jack_pine=1.5;W.white_pine=.6*back;W.cedar=1.1;W.cottonwood=.5*(1-back)+.12;c=(.10+.55*back)*(.35+.65*grove)*dry*(.55+.75*s);}
 else {const f=ss(.30,.72,s),m=ss(.72,.95,s)*dry;W.bur_oak=2.6*(1-f*.72)*dry;W.white_oak=2.7*f*dry;W.black_oak=1.2*f*dry+.3*dry;W.hickory=1.2*f*dry;W.maple=3.2*m;W.basswood=1.5*m;W.elm=.35*f+2.0*(1-dry)+1.1*bank;W.ash=.4*f+1.7*(1-dry)+.8*bank;W.cottonwood=.9*bank+.2*(1-dry);W.snag=.10+.12*f;c=(.30*grove*(1-f)+f*(.62+.38*grove)+bank*.45*ss(.15,.4,s))*(1-ss(.68,.80,w));}
 // willows hang over the water in loose rows with open bank between, also where the prairie runs down to it (Past Cary's rule: the nearer the water the more willow)
 const B=banks(g,x,y,kn,wd),lip=g.d!==undefined&&sd<.5?1-ss(16,48,g.d):0,row=lip>0?ss(.40,.66,vn(x/330,y/330,12)*.6+vn(x/95,y/95,13)*.4):0;if(B.belt>0){W.elm=(W.elm||0)+1.3*B.belt;W.ash=(W.ash||0)+1.1*B.belt;W.cottonwood=(W.cottonwood||0)+.7*B.belt;W.basswood=(W.basswood||0)+.5*B.belt;}if(B.low>0)for(const k in W)W[k]*=1-.96*B.low;if(lip>0)W.willow=4.5*lip*row;
 c*=1-kn*(1-max(wd,bank*.35));c=max(c,.92*B.belt)*(1-.93*B.low);c=max(c,.62*lip*row*(1-.45*B.low));c=max(c*.4,ss(.20,.55,c)*.97);const edge=c*(1-c)*4,U={hazel:1.4*dry*(1-sd),sapling:1.2*dry*(1-sd)*(.4+c),shrub_wet:2.2*(1-dry)*(1-sd)+(sd<.5?1.1*bank*(1-dry)+1.1*bank:0),shrub_dune:sd>.5?2.6:0,log:.16*c};
 const open=sd>.25&&g.d!==undefined?ss(110,300,g.d+70*(vn(x/90,y/90,8)-.5)):1;return {c:min(1,c)*(.25+.75*open),W,u:open*min(.85,.26*c+.42*edge+.62*bank*(1-ss(.8,.92,w))*(sd>.25?.12:1)*ss(.36,.68,vn(x/130,y/130,6)*.65+vn(x/46,y/46,7)*.35)+(sd>.5?.26*ss(.45,.75,vn(x/70,y/70,5)):0)),U}}
const pick=(W,r)=>{let t=0;for(const k in W)t+=W[k];r*=t;for(const k in W)if((r-=W[k])<0)return k;return null};
// built-in graphics chips and software drawing get the light forest
let weak_;function weak(){if(weak_!==undefined)return weak_;weak_=false;try{const g=document.createElement('canvas').getContext('webgl'),e=g.getExtension('WEBGL_debug_renderer_info'),n=String(g.getParameter(e?e.UNMASKED_RENDERER_WEBGL:g.RENDERER));weak_=/Intel(?!.*Arc)|SwiftShader|llvmpipe|Basic Render|Mali|PowerVR|Adreno|Radeon\(TM\) Graphics|Vega [1-9]\b/i.test(n);const l=g.getExtension('WEBGL_lose_context');if(l)l.loseContext();}catch(e){}return weak_}
function create(THREE,ren,o={}){const LT=!!o.lite;let budget=o.budget||(LT?170000:0),fit=1;if(LT)o={frame:96,views:6,ss:2,beams:false,shadow:1024,shadowEvery:20,shadowRadius:130,near:.9,mid:2.1,far:5.4,...o};
const L=LIGHT,V=o.env;if(!L.U.WN.value)L.init(THREE);const GL=(LT?'\n#define LITE\n':'')+(LT?(V?L.envGLSL(V):L.GLSL).replace('i<6;i++','i<2;i++').replace('+.5)/6.)*','+.5)/2.)*').replace('s/6.','s/2.'):V?L.envGLSL(V):L.GLSL),VS=GL.split('//FRAG')[0].replace('precision highp float;','')+'\n',U=V?{...V.uniforms,...L.U}:L.U,group=new THREE.Group(),tl=new THREE.TextureLoader();
const SUN=V?V.uniforms.sunDir.value:new THREE.Vector3(-.42,.66,.62).normalize(),height=o.height||(()=>0),site=o.site||(()=>({wet:.4,sand:0,shelter:.8})),eco=o.ecology||ecology,keep=o.keepOut||(()=>false),RAD=o.radius||6000,Q=o.quality??1;
let D0=(o.near||1.5)*Q,D1=(o.mid||3.6)*Q,D2=(o.far||8)*Q;const B0=D0,B1=D1,B2=D2; // switch distances in tree heights: all of the tree, less, least, picture
// ---- textures. Leaf cut-outs keep the same covered area at every size, so crowns do not thin out with distance
const leafT=[],white=new THREE.DataTexture(new Uint8Array([140,140,140,255]),1,1);white.needsUpdate=true;
const imgP=src=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=src;});
async function leafTex(src){const im=await imgP(src),c=document.createElement('canvas'),x=c.getContext('2d',{willReadFrequently:true}),mips=[];let cov=0;for(let n=512;n>=1;n>>=1){c.width=c.height=n;x.clearRect(0,0,n,n);let d;if(n==512){x.drawImage(im,0,0);d=x.getImageData(0,0,n,n).data;}else {const p=mips[mips.length-1].raw,m=n*2;d=new Uint8ClampedArray(n*n*4);for(let j=0;j<n;j++)for(let i=0;i<n;i++)for(let k=0;k<4;k++){const q=(j*2*m+i*2)*4+k;d[(j*n+i)*4+k]=(p[q]+p[q+4]+p[q+m*4]+p[q+m*4+4])/4;}}
  const raw=new Uint8Array(d);if(n==512){for(let i=3;i<raw.length;i+=4)cov+=raw[i]>127;cov/=n*n;}let a=1;if(n<512&&n>2){let lo=.5,hi=6;for(let q=0;q<12;q++){a=(lo+hi)/2;let k=0;for(let i=3;i<raw.length;i+=4)k+=raw[i]*a>127;k/n/n<cov?lo=a:hi=a;}}
  const out=new Uint8Array(raw);for(let i=3;i<out.length;i+=4)out[i]=min(255,raw[i]*a);const fl=new Uint8Array(out.length);for(let j=0;j<n;j++)fl.set(out.subarray(j*n*4,(j+1)*n*4),(n-1-j)*n*4);mips.push({data:fl,width:n,height:n,raw});}
 const t=new THREE.DataTexture(mips[0].data,512,512,THREE.RGBAFormat);t.mipmaps=mips;t.generateMipmaps=false;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.anisotropy=4;t.needsUpdate=true;return t}
const barkT=FOREST_TEX.bark.map(()=>null),barkN=FOREST_TEX.bark.map(()=>null);
async function wrapTex(s){const im=await imgP(s),t=new THREE.Texture(im);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;t.needsUpdate=true;return t}
// ---- bark close to the eye: which sheet each kind has, how rough it is, and how fine (1 or 2: sheets round per 3 ft of trunk)
const SHEETS=['oak','bur-oak','cottonwood','elm','hickory','maple'],BARKS={white_oak:[0,1,2],bur_oak:[1,1,1],black_oak:[1,.9,2],oak:[0,.5,2],cottonwood:[2,1,1],poplar:[2,.5,2],elm:[3,1,1],willow:[2,.9,1],hickory:[4,1,1],ash:[5,.8,2],maple:[5,.8,1],basswood:[5,.7,2],cedar:[0,.7,2],snag:[5,.45,1],log:[5,.45,1],hazel:[5,.4,2],shrub_dune:[5,.4,2],shrub_wet:[5,.3,2],sapling:[5,.5,2]},
  barkOf=sp=>new THREE.Vector3(...(BARKS[sp]||BARKS[sp.replace(/^young_/,'')]||BARKS.bur_oak)).multiply(new THREE.Vector3(1,/^young/.test(sp)?.5:1,1));
let barkSheets_=null;
/** the uniform with all the sheets. Each is made of two pictures (textures/trees/bark-close-*.jpg): tone and warmth, and the way the surface faces */
function barkSheets(){if(barkSheets_)return barkSheets_;const n=o.tiny?256:512,d=new Uint8Array(n*n*4*SHEETS.length).fill(128),t=new THREE.DataArrayTexture(d,n,n,SHEETS.length);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.minFilter=THREE.LinearMipmapLinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=true;t.anisotropy=LT?2:6;t.needsUpdate=true;
 const cv=document.createElement('canvas');cv.width=cv.height=n;const g=cv.getContext('2d',{willReadFrequently:true}),read=async name=>{g.drawImage(await imgP(textureFile('trees/bark-close-'+name+'.jpg')),0,0,n,n);return g.getImageData(0,0,n,n).data;};
 (async()=>{for(let l=0;l<SHEETS.length;l++){const color=await read(SHEETS[l]),way=await read('normal-'+SHEETS[l]);for(let i=0,b=l*n*n*4;i<n*n*4;i+=4){const tone=.3*color[i]+.59*color[i+1]+.11*color[i+2];d[b+i]=tone;d[b+i+1]=way[i];d[b+i+2]=way[i+1];d[b+i+3]=min(255,max(0,128+(color[i]-color[i+2])/max(tone,20)*166));}await new Promise(r=>setTimeout(r));}t.needsUpdate=true;})();
 return barkSheets_={value:t};}
// ---- shaders
const wind=cary=>`attribute vec4 iP,iQ,iR;attribute vec4 wi;uniform vec2 cr;uniform vec2 hs;
// a tree going over: iR = the way it falls (x, z) and how far it has turned
vec3 going(vec3 r){if(iR.z==0.)return r;vec3 a=vec3(iR.y,0.,-iR.x);float c=cos(iR.z),s=sin(iR.z);return r*c+cross(a,r)*s+a*dot(a,r)*(1.-c);}
vec3 rotY(vec3 p){return vec3(p.x*iQ.x+p.z*iQ.y,p.y,-p.x*iQ.y+p.z*iQ.x);}
// trunk leans and recovers, limbs dip on their own beat, twigs shiver, leaves flutter
${cary?PC.lean+PC.sway:`vec3 sway(vec3 p,float flut,vec3 n){float g=gust(iP.xz)*hs.y,ph=iQ.z*40.,H=hs.x,k=pow(clamp(p.y/H,0.,1.),1.6);vec3 W=vec3(WN.x,0.,WN.y),X=vec3(-WN.y,0.,WN.x);
 vec3 q=W*k*H*.016*g*(.75+.45*sin(T*1.05+ph))+X*k*H*.005*g*sin(T*.83+ph*1.7);
 float a=T*1.9+wi.y*6.283+ph,l=wi.x*wi.x;q+=l*g*(vec3(0,1,0)*sin(a)*.95+W*(.55+.6*sin(a*.77+1.)));
 float b=T*4.1+wi.w*6.283+ph;q+=wi.z*g*(vec3(0,1,0)*sin(b)+X*sin(b*1.31))*.20;
 q+=flut*g*n*(sin(T*8.7+wi.w*31.+ph)*.11+sin(T*13.1+wi.w*57.)*.05);return q;}`}
`,WIND=wind(0),FADE=`vec2 oct(vec3 n){n/=abs(n.x)+abs(n.y)+abs(n.z);vec2 p=n.y>=0.?n.xz:(1.-abs(n.zx))*vec2(n.x<0.?-1.:1.,n.z<0.?-1.:1.);return p*.5+.5;}varying vec3 vF;float ign(vec2 p){return fract(52.9829189*fract(dot(floor(p),vec2(.06711056,.00583715))));}
void lod(){float r=ign(gl_FragCoord.xy);if(r>=vF.x||r<vF.y)discard;}`,
// ld: from where to where this amount of detail is shown, in heights of the tree (0: no end). Two that follow each other share the points of the screen between them.
VF=`uniform vec4 ld;varying vec3 vF;void fades(float d){float r=d/(hs.x*iP.w);vF=vec3(ld.y>0.?1.-smoothstep(ld.y*.86,ld.y,r):1.,ld.x>0.?1.-smoothstep(ld.x*.86,ld.x,r):0.,0.);}`,
// level: how far a tree has gone from all its sprigs (0) over fewer and larger ones (1) to the fewest (2). lv: which level this mesh is, and 1 to hold it there
SIZED=PC?`attribute vec4 at;uniform vec2 lv;varying float vL;const vec4 SH=vec4(${PC.levels.share[1].toFixed(4)},${PC.levels.share[2].toFixed(4)},${PC.levels.grown[1].toFixed(3)},${PC.levels.grown[2].toFixed(3)});
float level(float d){float r=d/(hs.x*iP.w);return lv.x+(lv.y>0.||lv.x>1.5||ld.y<=0.?0.:clamp((r/ld.y-.45)/.55,0.,1.));}
float sized(float rank,float l){bool a=l<1.;float m=a?l:l-1.,k=a?SH.x:SH.y,n=a?1.:SH.x,g=a?1.:SH.z,e=a?SH.z:SH.w;if(rank>=n)return 0.;if(rank<k)return sqrt(mix(g*g,e*e,clamp((m-.125)/.75,0.,1.)));float t=1.-(rank-k)/(n-k)*.75;return g*(1.-smoothstep(t-.25,t,m));}`:'',
LEAF=`vec3 leafLit(vec3 al,vec3 n,vec3 w,float ao,float sh){vec3 v=normalize(cameraPosition-w);float nd=dot(n,SUN);vec3 c=al*(SUNC*sh*(max(0.,nd+.32)/1.32)*.92+(skyL(n)*AO(ao)*1.05+BNC)*OPEN(w));
 // light coming through the leaf from behind
 float thr=pow(max(dot(-v,SUN),0.),3.);c+=pow(al,vec3(.82))*vec3(1.18,1.32,.42)*SUNC*sh*(.16*max(0.,.35-nd)+.62*thr)*(.35+.65*ao);
 float sp=pow(max(dot(reflect(-SUN,n),v),0.),14.);return c+sh*SUNC*sp*.030;}
vec3 vary(vec3 a,float h,float h2){a*=vec3(.80,.78,1.02)*mix(vec3(.58,.68,.86),vec3(1.28,1.12,.84),h*h*.6+h*.4);if(h2>.985)a=dot(a,vec3(.3,.59,.11))*vec3(3.1,1.75,.42);else if(h2>.955)a=mix(a,dot(a,vec3(.3,.59,.11))*vec3(1.9,1.65,.75),.65);return a;}${PC?PC.leaf:''}`;
const vWood=`attribute vec4 na;varying vec3 w,n;varying vec2 q;varying float ao,yy,hh;${''}`+VS+WIND+VF+`void main(){vec3 nn=na.xyz;vec3 p=position+sway(position,0.,nn)/iP.w;n=going(rotY(nn));w=going(rotY(p*iP.w))+iP.xyz;q=uv;ao=na.w;yy=position.y;hh=iQ.z;fades(distance(cameraPosition,iP.xyz+vec3(0.,hs.x*iP.w*.5,0.)));gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
const fWood=GL+FADE+`uniform sampler2D map,nmap;uniform vec3 tint;uniform float bake,moss,deep;varying vec3 w,n;varying vec2 q;varying float ao,yy,hh;
void main(){if(bake<.5)lod();vec3 N=normalize(n);vec3 t=texture2D(map,q).rgb;vec3 al=pow(t,vec3(2.2))*tint;vec3 dx=dFdx(w),dy=dFdy(w);vec2 ux=dFdx(q),uy=dFdy(q);vec3 tt=normalize(dx*uy.y-dy*ux.y+1e-7),b=normalize(dy*ux.x-dx*uy.x+1e-7),m=texture2D(nmap,q).xyz*2.-1.;float near=1.-smoothstep(60.,220.,distance(cameraPosition,w));vec3 G=N;N=normalize(N*(m.z+.001)+(tt*m.x+b*m.y)*1.35*near);
 // moss on the shaded north side and in the root hollows
 float mo=moss*smoothstep(.05,.75,-G.z*.8+G.y*.5+vns(q*3.1)*.7-.25+.5*exp(-max(yy,0.)/2.5))*exp(-max(yy,0.)/13.);al=mix(al,vec3(.075,.105,.022)*(.6+.8*t.g),clamp(mo,0.,.85));
 if(bake>.5){gl_FragColor=bake<1.5?vec4(sqrt(al),1.):vec4(oct(G),ao*(deep>0.?mix(.25,1.,smoothstep(.25,.85,w.y/deep)):1.),1.);return;}
 float sh=shadowF(w,max(dot(G,SUN),0.),smoothstep(.06,.6,ao));FINISH(lit(al,N,w,ao,sh),w);}`;
const vLeaf=`attribute vec4 na;varying vec3 w,n;varying vec2 q;varying float ao,hh,h2;`+VS+WIND+VF+`void main(){vec3 nn=na.xyz;vec3 p=position+sway(position,uv.y,nn)/iP.w;n=going(rotY(nn));w=going(rotY(p*iP.w))+iP.xyz;q=uv;ao=na.w;hh=fract(iQ.z*7.+wi.w*.35);h2=iQ.w;fades(distance(cameraPosition,iP.xyz+vec3(0.,hs.x*iP.w*.5,0.)));gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
const fLeaf=GL+FADE+LEAF+`uniform sampler2D map;uniform vec3 tint;uniform float bake,deep;varying vec3 w,n;varying vec2 q;varying float ao,hh,h2;
void main(){vec4 t=texture2D(map,q);if(bake>.5){if(t.a<.5)discard;gl_FragColor=bake<1.5?vec4(sqrt(pow(t.rgb,vec3(2.2))*tint*(.88+.24*hh)),1.):vec4(oct(normalize(n)),ao*(deep>0.?mix(.25,1.,smoothstep(.25,.85,w.y/deep)):1.),1.);return;}
 lod();float a=clamp((t.a-.5)/max(fwidth(t.a),.06)+.5,0.,1.);if(a<.08)discard;vec3 al=vary(pow(t.rgb,vec3(2.2))*tint,fract(hh),h2);vec3 N=normalize(n);
 float sh=shadowF(w,.4,smoothstep(.04,.52,ao));gl_FragColor=vec4(film(air(leafLit(al,N,w,ao,sh),w)),a);}`;
const fDepthV=`#include <packing>
uniform sampler2D map;uniform float cut;varying vec2 q;void main(){if(cut>.01&&texture2D(map,q).a<cut)discard;gl_FragColor=packDepthToRGBA(gl_FragCoord.z);}`,fDepth=`uniform sampler2D map;uniform float cut;varying vec2 q;void main(){if(cut>.01&&texture2D(map,q).a<cut)discard;gl_FragColor=vec4(1.);}`,vDepth=`varying vec2 q;`+VS+WIND+`void main(){vec3 p=position+sway(position,0.,vec3(0.))/iP.w;q=uv;gl_Position=projectionMatrix*viewMatrix*vec4(going(rotY(p*iP.w))+iP.xyz,1.);}`;
// Past Cary's trees: its movement, its leaves and bark, its light through the leaf, under this land's sun, air and shadow
const inC=v=>v.replace(WIND,()=>wind(1)).replace('position+sway(position,0.,nn)/iP.w','sway(position,0.,nn)').replace('vec3 p=position+sway(position,0.,vec3(0.))/iP.w;','vec3 nn=vec3(0.),p=sway(position,0.,nn);').replace('position+sway(position,uv.y,nn)/iP.w','sway(position,na.w<0.?1.:0.,nn)').replace('ao=na.w;','ao=abs(na.w);'),FINE=`
// Bark close to the eye. barks: a sheet for every kind of bark, tone, two slopes and warmth, .5 = the bark's own color. bark.x: which sheet, bark.y: how rough, bark.z: how fine.
// own: the color of this bark, far: its picture for further off, q: once round per whole number and 5 ft up. Two places of the sheet share the trunk, the ridges of one cutting into the other, so nothing repeats.
uniform mediump sampler2DArray barks;uniform vec3 bark;
#ifndef SHEET
#define SHEET(p,k) texture(barks,vec3(p,bark.x))
#endif
vec3 barkFine(vec3 own,vec3 far,vec2 q,vec2 qx,vec2 qy,inout vec3 N,vec3 w){float f=bark.y*(1.-smoothstep(50.,120.,distance(cameraPosition,w)));if(f<=.01)return own*far;
 vec2 A=bark.z*vec2(1.,1.3),B=bark.z*vec2(1.,1.15);vec4 t=SHEET(q*A,A),o=SHEET(q*B+vec2(.37,.61),B);float k=.5+.5*sin(6.2832*q.x+2.1*sin(q.y*2.3))*cos(q.y*3.1+1.);t=mix(t,o,smoothstep(.38,.62,k+(o.x-t.x)*.35));
 vec3 T=dFdx(w)*qy.y-dFdy(w)*qx.y;T*=sign(qx.x*qy.y-qy.x*qx.y);T=normalize(T-N*dot(T,N)+1e-6);vec2 g=(t.yz*2.-1.)*1.25*f;N=normalize(N+T*g.x+cross(N,T)*sign(dot(cross(N,T),dFdx(w)*-qy.x+dFdy(w)*qx.x)*(qx.x*qy.y-qy.x*qx.y))*-g.y);
 return own*mix(far,(1.104*t.x)*vec3(.62+.76*t.w,1.,1.38-.76*t.w),f);}
`,cWood=PC?GL+FADE+FINE+`uniform sampler2D map;uniform vec3 tint;uniform float bake,deep;varying vec3 w,n;varying vec2 q;varying float ao,yy,hh;
void main(){if(bake<.5)lod();vec3 N=normalize(n),al=tint*ao,far=texture2D(map,q).rgb;if(bake>.5){al*=far;gl_FragColor=bake<1.5?vec4(sqrt(al),1.):vec4(oct(N),.5*(deep>0.?mix(.25,1.,smoothstep(.25,.85,w.y/deep)):1.),1.);return;}
 al=barkFine(al,far,q,dFdx(q),dFdy(q),N,w);float nl=max(dot(N,SUN),0.),sh=shadowF(w,nl,.7);FINISH(al*(SUNC*nl*sh+(skyL(N)+BNC*.6)*.55),w);}`:'',cLeaf=PC?GL+FADE+LEAF+`uniform sampler2D map;uniform float bake,deep;varying vec3 w,n;varying vec2 q;varying float ao,hh,h2,vL;
void main(){vec4 t;if(vL<=0.)t=texture2D(map,q);else {t=texture2D(map,q+vec2(.5,0.));if(vL<1.){vec4 all=texture2D(map,q);if(ign(gl_FragCoord.yx+13.)>=vL)t=all;}}vec3 al=t.rgb*ao*1.5*vec3(.92+.16*hh,1.,1.08-.16*hh);if(bake>.5){if(t.a<.42)discard;gl_FragColor=bake<1.5?vec4(sqrt(al),1.):vec4(oct(normalize(n)),caryAO(ao)*(deep>0.?mix(.25,1.,smoothstep(.25,.85,w.y/deep)):1.),1.);return;}
 lod();vec3 fn=normalize(cross(dFdx(w),dFdy(w)));float A=t.a*smoothstep(.02,.22,abs(dot(fn,normalize(cameraPosition-w)))),a=clamp((A-.42)/max(fwidth(A),.06)+.5,0.,1.);if(a<.08)discard;
 gl_FragColor=vec4(film(air(caryLit(al*caryHue(h2),normalize(n),w,caryAO(ao),shadowF(w,.4,caryAO(ao))),w)),a);}`:'',cvLeaf=PC?inC(vLeaf).replace('hh=fract(iQ.z*7.+wi.w*.35)','hh=wi.w').replace('void main(){',()=>SIZED+`
void main(){float D=distance(cameraPosition,iP.xyz+vec3(0.,hs.x*iP.w*.5,0.));vL=level(D);if(lv.y<1.&&ld.x>0.&&D<ld.x*hs.x*iP.w){gl_Position=vec4(2.,2.,2.,1.);return;}vec3 full=at.xyz+(position-at.xyz)*sized(at.w,vL);`).replace('sway(position,','sway(full,').replace('fades(distance(cameraPosition,iP.xyz+vec3(0.,hs.x*iP.w*.5,0.)));','fades(D);vF.y=0.;if(lv.x<1.5)vF.x=1.;'):'';
// a tree that felling.js moves shows all its sprigs; the shadow is thrown by those of the second level
const ownLeaf=PC?inC(vLeaf).replace('hh=fract(iQ.z*7.+wi.w*.35)','hh=wi.w').replace('void main(){','varying float vL;void main(){vL=0.;'):'',cvDepth=PC?inC(vDepth).replace('void main(){',()=>'uniform vec4 ld;'+SIZED+'void main(){vL=level(1.);vec3 full=at.xyz+(position-at.xyz)*sized(at.w,vL);').replace('sway(position,','sway(full,'):'';
// soft edges must not leave the canvas see-through: colour is replaced, alpha only ever adds up to 1
const solid={blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.ZeroFactor,blendSrcAlpha:THREE.OneFactor,blendDstAlpha:THREE.OneFactor};
// ---- kinds
const kinds=KEYS.map((key,li)=>{const[sp,v]=key.split(':');const s=SP[sp=='log'?'snag':sp];return {key,sp,v:+(v||1),s,li,H:sp=='log'?7:s.H,R:sp=='log'?30:s.R,far:max(1,(sp=='log'?26:16)/(sp=='log'?7:s.H)),ready:0,tree:null}});const byKey={};kinds.forEach(k=>(byKey[k.sp]=byKey[k.sp]||[]).push(k));byKey.birch=byKey.ash; // older lists name birches
const pack=(m)=>{const g=new THREE.InstancedBufferGeometry(),n=m.pos.length/3,na=new Int8Array(n*4),wi=new Uint8Array(n*4);for(let i=0;i<n;i++){for(let k=0;k<3;k++)na[i*4+k]=m.nor[i*3+k]*127;na[i*4+3]=cl(m.ao[i],-1,1)*127;for(let k=0;k<4;k++)wi[i*4+k]=cl(m.wi[i*4+k],0,1)*255;}g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(m.pos),3));g.setAttribute('na',new THREE.BufferAttribute(na,4,true));g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(m.uv),2));g.setAttribute('wi',new THREE.BufferAttribute(wi,4,true));if(m.at)g.setAttribute('at',new THREE.BufferAttribute(new Float32Array(m.at),4));g.setIndex(new THREE.BufferAttribute(n>65535?new Uint32Array(m.idx):new Uint16Array(m.idx),1));return g};
const inst=n=>{const[P,Q,R]=[0,0,0].map(()=>{const a=new THREE.InstancedBufferAttribute(new Float32Array(n*4),4);a.setUsage(THREE.DynamicDrawUsage);return a});return {P,Q,R,n:0,max:n,turned:0}};
// the limbs of every kind of tree, three rows each
const limbD=new Float32Array(256*4*(PC?PC.rows:1)*kinds.length),limbT=new THREE.DataTexture(limbD,256,(PC?PC.rows:1)*kinds.length,THREE.RGBAFormat,THREE.FloatType);
const noDraw=V?new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:false}):null,shScene=new THREE.Scene(),MAXI=[48,260,900];
function lay(m){ // a dead oak on its side becomes a fallen trunk
 const f=(a,b)=>{for(let i=0;i<a.length;i+=3){const x=a[i],y=a[i+1];a[i]=y-(b?20:0);a[i+1]=-x*.55+(b?.75:0);if(b&&a[i+1]<-.6)a[i+1]=-.6-.02*x;}};f(m.pos,1);f(m.nor,0);for(let i=0;i<m.wi.length;i++)m.wi[i]=0;return m}
/** from where to where level l of n is shown, in heights of the tree */
const span=(l,n)=>l?l==n-1?[n>2?D1:D0,D2]:[D0,D1]:[0,D0];
/** keeps the levels of a tree at their own amount of detail however near the eye is, while pictures are taken */
const hold=(levels,on)=>{for(const I of levels)for(const m of I.mats)if(m.uniforms.lv)m.uniforms.lv.value.y=on;};
function ready(k){
 const s=k.s,T_=k.tree=grow(k.sp=='log'?'snag':k.sp,k.v+(k.sp=='log'?6:0)),small=s.H<17,pc=s.cary!==undefined,sheet=pc?PC.sheets(THREE):null,tk=new THREE.Vector4(),bt=s.barkTint||[1,1,1],V3=v=>({value:new THREE.Vector3(...v)});
 if(pc){PC.writeLimbs(limbD,k.li,T_.limbs);limbT.needsUpdate=true;tk.set(k.li,k.sp=='log'?0:T_.limbs.lean,T_.limbs.beat,T_.cary.S.card*s.k*(PC.swings[k.sp]||1));info.set([T_.limbs.lean,T_.limbs.beat,0,0],(NL*2+k.li)*4);}
 // the shapes: { wood, leaf } for every level. All levels of Past Cary's trees share their leaves; the pines have two shapes of their own
 let shapes;if(pc){const M=mesh(T_,{lite:LT});shapes=M.woods.map(wood=>({wood,leaf:M.leaf}));}
 else shapes=[mesh(T_,!LT?{}:small?{rmin:.06,rad:.6,leaf:3,ls:1.6,bend:.95,seg:8}:{rmin:.17,rad:.6,leaf:4,ls:1.8,bend:.95,seg:10}),mesh(T_,LT?(small?{rmin:.09,rad:.5,leaf:9,ls:2.6,bend:.92,seg:10}:{rmin:.34,rad:.42,leaf:13,ls:2.95,bend:.92,seg:16}):small?{rmin:.05,rad:.6,leaf:2,ls:1.36,bend:.96,seg:6}:{rmin:.13,rad:.55,leaf:3,ls:1.58,bend:.96,seg:9})];
 if(k.sp=='log')for(const m of shapes)lay(m.wood);
 const n=shapes.length,shadeShape=V&&!LT&&!pc?mesh(T_,small?{rmin:.08,rad:.5,leaf:6,ls:2.2,bend:.93,seg:9}:{rmin:.30,rad:.45,leaf:9,ls:2.55,bend:.93,seg:14}):shapes[1];if(shadeShape!==shapes[1]&&k.sp=='log')lay(shadeShape.wood);
 const share=l=>pc?Math.ceil(shapes[0].leaf.idx.length/6*PC.levels.share[l]-.5)*6:shapes[l].leaf.idx.length;
 const un=(c,ld)=>({...U,...c,hs:{value:new THREE.Vector2(k.H,s.stiff*(k.sp=='log'?0:1))},...(pc?{limbs:{value:limbT},tk:{value:tk}}:{}),ld:{value:new THREE.Vector4(ld[0]*k.far,ld[1]*k.far,0,0)},bake:{value:0},deep:{value:0}});
 const skin=leafy=>pc?leafy?{map:{value:sheet.leaf}}:{map:{value:sheet.bark},tint:V3(bt),barks:barkSheets(),bark:{value:barkOf(k.sp)}}
  :leafy?{map:{value:leafT[s.leaf]},tint:V3(s.tint)}:{map:{value:barkT[s.bark]},nmap:{value:barkN[s.bark]},tint:V3(s.dead?[1.12,1.04,.95]:bt),moss:{value:s.bark==1||s.stems?0:k.sp=='log'?1.6:s.dead?.5:.9}};
 const cut={leaf:pc?.42:.66,wood:0},only={},packed=(m,part)=>pc&&part=='leaf'?only.leaf||=pack(m.leaf):pack(m[part]);
 k.lod=[];k.mats=[];k.ms=[];k.sh=inst(300);k.sh.g=[];k.shTris=(shadeShape.wood.idx.length+(pc?share(1):shadeShape.leaf.idx.length))/3;
 /** the same corners once more, planted by another list of trees */
 const planted=(from,I)=>{const g=new THREE.InstancedBufferGeometry();for(const a in from.attributes)if(!/^i[PQR]$/.test(a))g.setAttribute(a,from.attributes[a]);g.setIndex(from.index);g.setAttribute('iP',I.P);g.setAttribute('iQ',I.Q);g.setAttribute('iR',I.R);g.instanceCount=0;return g;};
 shapes.forEach((m,l)=>{const I=inst(MAXI[l]);I.g=[];I.mats=[];k.lod.push(I);
  for(const part of ['wood','leaf']){if(!m[part].idx.length)continue;const leafy=part=='leaf',g=planted(packed(m,part),I);if(leafy&&pc)g.setDrawRange(0,share(l));
   const mat=new THREE.ShaderMaterial({uniforms:{...un(skin(leafy),span(l,n)),...(pc&&leafy?{lv:{value:new THREE.Vector2(l,0)}}:{})},vertexShader:pc?leafy?cvLeaf:inC(vWood):leafy?vLeaf:vWood,fragmentShader:pc?leafy?cLeaf:cWood:leafy?fLeaf:fWood,side:THREE.DoubleSide,...(leafy?{alphaToCoverage:true,...solid}:{})});
   mat.userData.l=l;const ms=new THREE.Mesh(g,mat);ms.frustumCulled=false;ms.renderOrder=leafy?2:1;group.add(ms);k.mats.push(mat);I.mats.push(mat);k.ms.push(ms);I.g.push(g);
   if(l!=1)continue;
   // what throws its shadow: the second level
   const G=planted(shadeShape===m?g:pack(shadeShape[part]),k.sh),sized=pc&&leafy;if(sized)G.setDrawRange(0,share(1));k.sh.g.push(G);
   const M=new THREE.Mesh(G,new THREE.ShaderMaterial({uniforms:{...un({map:{value:leafy?skin(1).map.value:white},cut:{value:cut[part]}},[0,0]),...(sized?{lv:{value:new THREE.Vector2(1,1)}}:{})},side:THREE.DoubleSide,vertexShader:pc?sized?cvDepth:inC(vDepth):vDepth,fragmentShader:V?fDepthV:fDepth}));M.frustumCulled=false;
   if(V){M.customDepthMaterial=M.material;M.material=noDraw;M.castShadow=true;M.onBeforeShadow=()=>{G.instanceCount=k.sh.n;};M.onAfterShadow=()=>{G.instanceCount=0;};group.add(M);}else shScene.add(M);}
  if(I.g.length<2&&pc&&!s.dead)throw Error('trees.js: '+k.key+' has no leaves');});
 // what felling.js needs to move this kind of tree by itself: the node every point belongs to, and its materials with another way to move
 const a=shapes[0];k.own={wood:a.wood.node&&Uint16Array.from(a.wood.node),leaf:a.leaf.node&&Uint16Array.from(a.leaf.node),trunk:a.wood.trunk};
 k.dress=(vertex,more,wood=f=>f)=>{const u=map=>({...un(map,[0,0]),...more}),mk=(uniforms,vs,fs,o)=>new THREE.ShaderMaterial({uniforms,vertexShader:vertex(vs),fragmentShader:fs,side:THREE.DoubleSide,...o}),dep=(map,c)=>V&&!LT?mk(u({map:{value:map},cut:{value:c}}),pc?inC(vDepth):vDepth,fDepthV):null;
  return {wood:mk(u({...skin(0),...(pc?{}:{moss:{value:.4}})}),pc?inC(vWood):vWood,wood(pc?cWood:fWood)),leaf:mk(u(skin(1)),pc?ownLeaf:vLeaf,pc?cLeaf:fLeaf,{alphaToCoverage:true,...solid}),shadeWood:dep(white,0),shadeLeaf:dep(skin(1).map.value,cut.leaf)};};
 k.tris=shapes.map((m,l)=>(m.wood.idx.length+share(l))/3);bake(k);k.ready=1;}
// ---- pictures of every tree from 64 directions over the upper half of the sphere
const NF=o.views||8,FP=o.frame||96,mkRT=(n)=>{const t=new THREE.WebGLArrayRenderTarget(n,n,NL,{format:THREE.RGBAFormat,type:THREE.UnsignedByteType,depthBuffer:true});t.texture.minFilter=THREE.LinearMipmapLinearFilter;t.texture.magFilter=THREE.LinearFilter;t.texture.generateMipmaps=false;return t},rA=mkRT(NF*FP),rN=mkRT(NF*FP/2);
const unhemi=(u,v)=>{const x=(u+v)/2,z=(u-v)/2;return new THREE.Vector3(x,1-Math.abs(x)-Math.abs(z),z).normalize()};
const SS=o.ss||3;let big_=new THREE.WebGLRenderTarget(NF*FP*SS,NF*FP*SS,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter}),dn=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{m:{value:big_.texture},k:{value:SS}},vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'uniform sampler2D m;uniform float k;void main(){ivec2 b=ivec2(gl_FragCoord.xy)*int(k);vec4 s=vec4(0.);for(int j=0;j<6;j++)for(int i=0;i<6;i++)if(float(i)<k&&float(j)<k)s+=texelFetch(m,b+ivec2(i,j),0);gl_FragColor=s/(k*k);}'}));dn.frustumCulled=false;const dnS=new THREE.Scene(),dnC=new THREE.Camera();dnS.add(dn);
function shoot(li,a,b,cy,ms){const R=hypot(a,b),c=new THREE.Vector3(0,cy,0),cam=new THREE.OrthographicCamera(-b,b,a,-a,.1,R*4),sc=new THREE.Scene(),old=ren.getRenderTarget(),oc=ren.autoClear,cc=new THREE.Color();ren.getClearColor(cc);const ca=ren.getClearAlpha();
 for(const m of ms){m.material.uniforms.bake.value=1;sc.add(m);}const wz=U.WN.value.z;U.WN.value.z=0;ren.autoClear=false;
 [rA,rN].forEach((out,pass)=>{const f=FP*SS,rt=big_;for(const m of ms)m.material.uniforms.bake.value=pass+1;ren.setClearColor(0,0);rt.viewport.set(0,0,NF*f,NF*f);rt.scissor.set(0,0,NF*f,NF*f);rt.scissorTest=false;ren.setRenderTarget(rt);ren.clear();
  for(let j=0;j<NF;j++)for(let i=0;i<NF;i++){const d=unhemi(i/(NF-1)*2-1,j/(NF-1)*2-1),r=d.y>.9999?new THREE.Vector3(1,0,0):new THREE.Vector3(0,1,0).cross(d).normalize(),u=new THREE.Vector3().crossVectors(d,r);cam.top=a*Math.sqrt(1-d.y*d.y)+b*d.y;cam.bottom=-cam.top;cam.updateProjectionMatrix();cam.matrixAutoUpdate=false;cam.matrix.makeBasis(r,u,d).setPosition(c.clone().addScaledVector(d,R*2));cam.matrixWorld.copy(cam.matrix);cam.matrixWorldInverse.copy(cam.matrix).invert();cam.matrixWorldAutoUpdate=false;rt.viewport.set(i*f,j*f,f,f);rt.scissor.set(i*f,j*f,f,f);rt.scissorTest=true;ren.setRenderTarget(rt);ren.render(sc,cam);}dn.material.uniforms.k.value=pass?SS*2:SS;ren.setRenderTarget(out,li);ren.render(dnS,dnC);});
 info[(NL*2+li)*4+2]=b;info[(NL*2+li)*4+3]=a;iTex.needsUpdate=true;for(const m of ms){group.add(m);m.geometry.instanceCount=0;m.material.uniforms.bake.value=0;}U.WN.value.z=wz;ren.setRenderTarget(old);ren.setClearColor(cc,ca);ren.autoClear=oc;}
function mips(){const gl=ren.getContext();for(const rt of [rA,rN]){ren.state.activeTexture(gl.TEXTURE0);ren.state.bindTexture(gl.TEXTURE_2D_ARRAY,ren.properties.get(rt.texture).__webglTexture);gl.generateMipmap(gl.TEXTURE_2D_ARRAY);}ren.state.unbindTexture();}
const meshesOf=I=>group.children.filter(m=>I.g&&I.g.includes(m.geometry));
// taken from the last amount of detail, the one that turns into it
function bake(k){const I=k.lod.at(-1);let a=k.H/2,b=k.R*.5;
 // how far this level really reaches, larger sprigs included
 for(const g of I.g){const p=g.attributes.position,at=g.attributes.at,n=min(p.count,g.drawRange.count*2/3),z=at?PC.levels.grown[2]:1;for(let i=0;i<n;i++){const v=[0,1,2].map(e=>{const w=p.array[i*3+e],m=at?at.array[i*4+e]:w;return m+(w-m)*z});a=max(a,v[1]-k.H/2);b=max(b,hypot(v[0],v[2]));}}
 a=k.H/2+(a-k.H/2)*1.0+k.H*.02;b*=1.03;k.rad=hypot(a,b);hold(k.lod,1);I.P.array.set([0,0,0,1]);I.Q.array.set([1,0,0,0]);I.P.needsUpdate=I.Q.needsUpdate=true;const ms=meshesOf(I);for(const m of ms)m.geometry.instanceCount=1;shoot(k.li,a,b,k.H/2,ms);hold(k.lod,0);if(made%6==5)mips();}
// about thirty trees close together, darker toward the ground, as one picture
function bakeStand(q){const L=STANDS[q],open=q>=OPEN,tot=L.reduce((a,b)=>a+b[1],0),use=new Map(),put=[];let top=0;for(let i=0;i<260&&put.length<(open?15:44);i++){const a=h2(i,q,61)*TAU,r=Math.sqrt(h2(i,q,62))*SR_*.92,x=cos(a)*r,z=sin(a)*r;let w=h2(i,q,63)*tot,sp=L[0][0];for(const[n,v]of L)if((w-=v)<0){sp=n;break}const k=kindOf(sp,h2(i,q,64)),s=(.74+.34*h2(i,q,65))*(k.H<30?1.2:1);if(put.some(p=>hypot(p.x-x,p.z-z)<(p.r+k.R*s)*(open?.72+.9*h2(i,q,67):.56)))continue;put.push({x,z,k,s,r:k.R*s,h:h2(i,q,66)});top=max(top,k.H*s);}
 for(const p of put){const I=p.k.lod.at(-1);if(!use.has(I)){use.set(I,0);hold(p.k.lod,1);}const n=use.get(I);if(n>=I.max)continue;I.P.array.set([p.x,0,p.z,p.s],n*4);I.Q.array.set([cos(p.h*TAU),sin(p.h*TAU),p.h,.3],n*4);use.set(I,n+1);}
 const ms=[];for(const[I,n]of use){I.P.needsUpdate=I.Q.needsUpdate=true;for(const m of meshesOf(I)){m.geometry.instanceCount=n;m.material.uniforms.deep.value=open?0:top;ms.push(m);}}const li=KEYS.length+q,R=hypot(top*.54,SR_+12);shoot(li,top*.54,SR_+12,top/2,ms);for(const m of ms){m.material.uniforms.deep.value=0;if(m.material.uniforms.lv)m.material.uniforms.lv.value.y=0;}info.set([top,R,.4,1],li*4);iTex.needsUpdate=true;}
const info=new Float32Array(NL*12);const iTex=new THREE.DataTexture(info,NL,3,THREE.RGBAFormat,THREE.FloatType);kinds.forEach(k=>{info[(NL+k.li)*4]=byKey[k.sp].length;info[(NL+k.li)*4+1]=k.s.cary!==undefined?1:0;const y=PC&&PC.young[k.sp];info[(NL+k.li)*4+2]=y?byKey[y][0].li:0;info[(NL+k.li)*4+3]=y?byKey.snag[0].li:0;info.set([.014*(k.s.stiff||1),.3,0,0],(NL*2+k.li)*4);});for(let q=KEYS.length;q<NL;q++)info[(NL+q)*4+1]=PC?1:0;
// where planted trees end and the graphics chip goes on with the same ones. Shorter while planting is behind, so the woods never have a hole
const REACH={value:new THREE.Vector2(RAD*.8,RAD)};
const LOOK=root.FARWOODS&&o.vast!==0?root.FARWOODS.maps(THREE,{eco,site,height,keep,byKey,farLand:o.farLand}):null;
const BAND=`vec2 band(float d,float h){float u=fract(h*57.3),a=mix(far.x,far.y,u),b=mix(nf.x,nf.y,u);return vec2(1.-smoothstep(a-max(30.,(far.y-far.x)*.07),a,d),smoothstep(b-max(30.,(nf.y-nf.x)*.07),b,d));}
`;
const YEAR={value:o.year??1800};
const imat=new THREE.ShaderMaterial({uniforms:{...U,year:YEAR,A:{value:rA.texture},N:{value:rN.texture},inf:{value:iTex},ld:{value:new THREE.Vector4(D2,0,0,0)},far:REACH,nf:{value:new THREE.Vector2(-2,-1)}},side:THREE.DoubleSide,alphaToCoverage:true,...solid,
vertexShader:VS+`precision highp sampler2D;attribute vec4 iP,iQ;uniform sampler2D inf;uniform vec4 ld;uniform vec2 far,nf;varying vec2 q,g;varying vec3 w;
/*MAPS*/flat varying float vM;float crowd=1.;flat varying float ry;flat varying vec2 ab;float high(vec3 d,vec2 k){return k.y*sqrt(max(0.,1.-d.y*d.y))+k.x*d.y;}
flat varying vec4 Y;flat varying vec3 vF;flat varying float ly;varying float hy;flat varying float vR;flat varying float pc;
${BAND}${PC?PC.lean+PC.life:'vec3 lean(float y,float H,float far,float beat,float ph,float E,float s){return vec3(0.);}float push(vec2 p){return 0.;}'}
uniform float year;vec4 jP,jQ;float wd;
// the tree as it stands in this year: jP, jQ as iP, iQ, wd how much narrower it still is. False: not there
bool grown(vec4 p,vec4 q){jP=p;jQ=q;wd=1.;float cut=floor(q.w);jQ.w=fract(q.w);if(p.w<0.){jP.w=-p.w;return true;}int k=int(q.y+.5);if(k>=${KEYS.length})return true;if(cut>0.&&year>=1500.+cut*.1)return false;
#define PGROW ${PC?1:0}
#if PGROW
vec4 I=texelFetch(inf,ivec2(k,0),0),J=texelFetch(inf,ivec2(k,1),0);bool low=I.x<17.;float g=growth(ivec2(floor(vec2(p.x,-p.z)/(low?14.:19.))),low,year),a=abs(g),h=a*I.x*p.w,o=g<0.?J.w:h<24.?J.z:0.;if(g==0.)return false;
if(o>0.){jQ.y=o+q.y-floor(q.y);jP.w=h/max(1.,texelFetch(inf,ivec2(int(o+.5),0),0).x);}else {jP.w=p.w*a;wd=.7+.3*a;}
#endif
return true;}
void main(){if(!grown(iP,iQ)){gl_Position=vec4(2.,2.,2.,1.);return;}vec4 I=texelFetch(inf,ivec2(int(jQ.y+.5),0),0);float H=I.x,s=jP.w;vec3 c=jP.xyz+vec3(0.,H*.5*s,0.),V=cameraPosition-c;float d=length(V);float f=smoothstep(ld.x*.86,ld.x,d/(H*s*I.w));vec2 o=band(d,jQ.z);float ca=cos(jQ.x),sa=sin(jQ.x);if(H<17.)o.x=min(o.x,1.-smoothstep(-60.,0.,d-${LT?'600.-300.':'1500.-900.'}*fract(jQ.z*57.3)));if(f<=0.||o.x<=0.||o.y<=0.||I.x<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
V/=d;vec3 D=vec3(V.x*ca-V.z*sa,max(V.y,.015),V.x*sa+V.z*ca);D=normalize(D);vec3 r=normalize(cross(vec3(0,1,0),D)),u=cross(D,r);vec4 K=texelFetch(inf,ivec2(int(jQ.y+.5),2),0);ry=high(D,K.zw);ab=K.zw;vec3 l=(r*position.x*K.z+u*position.y*ry)*s;l.xz*=wd;
// the whole crown leans with the passing gust
vec3 p=vec3(l.x*ca+l.z*sa,l.y,-l.x*sa+l.z*ca);if(K.x>0.)p+=lean(p.y+H*.5*s,H*s,K.x,K.y,jQ.z,push(jP.xz),s);
w=c+p;q=position.xy*.5+.5;vec3 a=D/(abs(D.x)+D.y+abs(D.z));g=(vec2(a.x+a.z,a.x-a.z)*.5+.5)*${NF-1}.;Y=vec4(ca,sa,jQ.z,jQ.w);ly=jQ.y;vM=crowd;vF=vec3(f,o);vR=I.y*s;pc=texelFetch(inf,ivec2(int(jQ.y+.5),1),0).y;hy=p.y+H*.5*s;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
fragmentShader:GL+LEAF+`
#define SHARP 2.4
uniform highp sampler2DArray A,N;varying vec2 q,g;varying vec3 w;flat varying vec4 Y;flat varying vec3 vF;flat varying float ly;varying float hy;flat varying float vR;flat varying float pc;float ign(vec2 p){return fract(52.9829189*fract(dot(floor(p),vec2(.06711056,.00583715))));}
flat varying float vM;/* how many trees this one stands for */flat varying float ry;flat varying vec2 ab;float high(vec3 d,vec2 k){return k.y*sqrt(max(0.,1.-d.y*d.y))+k.x*d.y;}
// where a point of the tree lies in the picture taken from view c
vec2 inView(vec2 c){vec2 p=c*${(2/(NF-1)).toFixed(6)}-1.;vec3 d=vec3((p.x+p.y)*.5,0.,(p.x-p.y)*.5);d.y=1.-abs(d.x)-abs(d.z);return vec2(q.x,.5+(q.y-.5)*ry/high(normalize(d),ab));}
vec4 smpA(vec2 c,vec2 dx,vec2 dy){return textureGrad(A,vec3((c+clamp(inView(c),.01,.99))/${NF}.,floor(ly+.5)),dx,dy);}
void main(){float r=ign(gl_FragCoord.xy);if(r<1.-vF.x||r>=vF.y||r<1.-vF.z)discard;vec2 dx=dFdx(q)/${NF}.,dy=dFdy(q)/${NF}.;vec2 b=min(floor(g),${NF-2}.),f=clamp(g-b,0.,1.);f=smoothstep(.40,.60,f);

#ifdef LITE
f=step(vec2(ign(gl_FragCoord.yx+17.),ign(gl_FragCoord.xy+41.)),f);vec4 t=smpA(b+f,dx,dy);
#else
vec4 a0=smpA(b,dx,dy),a1=smpA(b+vec2(1,0),dx,dy),a2=smpA(b+vec2(0,1),dx,dy),a3=smpA(b+1.,dx,dy);vec4 t=mix(mix(a0,a1,f.x),mix(a2,a3,f.x),f.y);
#endif
float px=max(length(dx),length(dy))*${NF*FP}.;
// t.a is how much of this point the leaves cover. Close by it is drawn sharp, from afar it stays what it is, so a crown never gets thicker or thinner
if(t.a<.015)discard;float S=max(1.,SHARP/max(px,1.)),a=clamp(((vM>1.?1.-pow(1.-min(t.a,1.),vM):t.a)-.5)*S+.5-.05*(S-1.),0.,1.);if(a<1.)a+=(ign(gl_FragCoord.yx+5.+floor(fract(Y.z*7.3+Y.w*3.1)*61.)*vec2(3.,7.))-.5)*${(1/(o.samples||4)).toFixed(3)};if(a<.01)discard;vec3 al=t.rgb/max(t.a,.05);al*=al;vec2 bn=b+step(.5,f),qn=inView(bn);vec4 m=textureGrad(N,vec3((bn+clamp(qn,.04,.96))/${NF}.,floor(ly+.5)),dx*1.3,dy*1.3);if(m.a<.04)m=textureLod(N,vec3((bn+clamp(qn,.08,.92))/${NF}.,floor(ly+.5)),2.);m/=max(m.a,.01);vec2 o=m.xy*2.-1.;vec3 n=vec3(o.x,1.-abs(o.x)-abs(o.y),o.y);if(n.y<0.)n.xz=(1.-abs(n.zx))*vec2(n.x<0.?-1.:1.,n.z<0.?-1.:1.);n=normalize(n+vec3(0.,.02,0.));n=vec3(n.x*Y.x+n.z*Y.y,n.y,-n.x*Y.y+n.z*Y.x);float ao=clamp(m.z,0.,1.);

#define PCARY ${PC?1:0}
#if PCARY
if(pc>.5){gl_FragColor=vec4(film(air(caryLit(al*caryHue(Y.w)*.86,n,w,ao*(.75+.25*smoothstep(0.,14.,hy)),shadowF(w+n*vR*.62+SUN*vR*.35,.4,ao)),w)),a);return;}
#endif
al=vary(al,fract(Y.z*7.+.17),al.g>al.r*1.02?Y.w:0.);float wd=smoothstep(.92,1.08,al.r/max(al.g,.001))*(1.-step(.985,Y.w));al*=mix(.84,.50,wd);float sh=shadowF(w+n*vR*.62+SUN*vR*.35,.4,smoothstep(.04,.52,ao));gl_FragColor=vec4(film(air(leafLit(al,n,w,ao*(.55+.45*smoothstep(0.,14.,hy)),sh),w)),a);}`});
const smat=root.FARWOODS&&o.vast!==0?new THREE.ShaderMaterial({uniforms:{...U,year:YEAR,A:{value:rA.texture},inf:{value:iTex},far:REACH,nf:{value:new THREE.Vector2(-2,-1)},sn:{value:new THREE.Vector2(...(V&&V.sun&&V.sun.castShadow?[120,165]:[-2,-1]))},...LOOK.uniforms},transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.ZeroFactor,blendDst:THREE.SrcColorFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor,
vertexShader:VS+`precision highp sampler2D;attribute vec4 iP,iQ;uniform sampler2D inf;uniform vec2 far,nf,sn;varying vec2 q;flat varying vec4 Y;flat varying float nb;varying vec3 w;
/*MAPS*/float crowd=1.;float high(vec3 d,vec2 k){return k.y*sqrt(max(0.,1.-d.y*d.y))+k.x*d.y;}float rise(vec2 p,vec2 b){int l=lvl(b);if(l<0||lvl(p)<0)return 0.;float C;vec4 n;return look(l,p,C,n)-look(l,b,C,n);}
${BAND}${PC?PC.lean+PC.life:'vec3 lean(float y,float H,float far,float beat,float ph,float E,float s){return vec3(0.);}float push(vec2 p){return 0.;}'}
uniform float year;vec4 jP,jQ;float wd;
// the tree as it stands in this year: jP, jQ as iP, iQ, wd how much narrower it still is. False: not there
bool grown(vec4 p,vec4 q){jP=p;jQ=q;wd=1.;float cut=floor(q.w);jQ.w=fract(q.w);if(p.w<0.){jP.w=-p.w;return true;}int k=int(q.y+.5);if(k>=${KEYS.length})return true;if(cut>0.&&year>=1500.+cut*.1)return false;
#define PGROW ${PC?1:0}
#if PGROW
vec4 I=texelFetch(inf,ivec2(k,0),0),J=texelFetch(inf,ivec2(k,1),0);bool low=I.x<17.;float g=growth(ivec2(floor(vec2(p.x,-p.z)/(low?14.:19.))),low,year),a=abs(g),h=a*I.x*p.w,o=g<0.?J.w:h<24.?J.z:0.;if(g==0.)return false;
if(o>0.){jQ.y=o+q.y-floor(q.y);jP.w=h/max(1.,texelFetch(inf,ivec2(int(o+.5),0),0).x);}else {jP.w=p.w*a;wd=.7+.3*a;}
#endif
return true;}
void main(){if(!grown(iP,iQ)){gl_Position=vec4(2.,2.,2.,1.);return;}vec4 I=texelFetch(inf,ivec2(int(jQ.y+.5),0),0);float H=I.x,s=jP.w,k=smoothstep(.07,.2,SUN.y);vec3 c=jP.xyz+vec3(0.,H*.5*s,0.);float d=distance(cameraPosition,c);vec2 o=band(d,jQ.z);float e=o.x*o.y*k*smoothstep(sn.x,sn.y,d);if(e<=0.||H<17.||I.x<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
float ca=cos(jQ.x),sa=sin(jQ.x);vec3 S=SUN,D=normalize(vec3(S.x*ca-S.z*sa,max(S.y,.015),S.x*sa+S.z*ca)),r=normalize(cross(vec3(0,1,0),D)),u=cross(D,r);vec4 K=texelFetch(inf,ivec2(int(jQ.y+.5),2),0);vec3 l=(r*position.x*K.z+u*position.y*high(D,K.zw))*s*vec3(wd,1.,wd),p=c+vec3(l.x*ca+l.z*sa,l.y,-l.x*sa+l.z*ca);float base=jP.y+.5;p-=S*((p.y-base)/max(S.y,.12));{vec3 m=c-S*((c.y-base)/max(S.y,.12));int l=lvl(vec2(m.x,-m.z));if(l>=0){float C;vec4 n;look(l,vec2(m.x,-m.z),C,n);e*=1.-smoothstep(.08,.55,C);}if(e<=.02){gl_Position=vec4(2.,2.,2.,1.);return;}}w=vec3(p.x,base+rise(vec2(p.x,-p.z),vec2(jP.x,-jP.z)),p.z);
q=position.xy*.5+.5;vec3 a=D/(abs(D.x)+D.y+abs(D.z));Y=vec4(floor((vec2(a.x+a.z,a.x-a.z)*.5+.5)*${NF-1}.+.5),floor(jQ.y+.5),e);nb=1.+max(0.,jQ.y-floor(jQ.y))*12./.45*.55;vec4 m=viewMatrix*vec4(w,1.);m.xyz*=1.-min(.02,2.2/max(d,1.)+.0025);gl_Position=projectionMatrix*m;}`,
fragmentShader:GL+`uniform highp sampler2DArray A;varying vec2 q;flat varying vec4 Y;flat varying float nb;varying vec3 w;void main(){if(any(greaterThan(abs(q-.5),vec2(.495))))discard;vec2 dx=dFdx(q)/${NF}.,dy=dFdy(q)/${NF}.;float a=textureGrad(A,vec3((Y.xy+q)/${NF}.,floor(Y.z+.5)),dx,dy).a;a=smoothstep(.12,.75,a)*Y.w;if(a<.02)discard;
vec3 up=skyL(vec3(0.,1.,0.))*1.5,sun=SUNC*SUN.y*1.15*${V?'cloudSh(vec2(w.x,-w.z))':'1.'};gl_FragColor=vec4(pow(mix(vec3(1.),up/(up+sun),a*.88),vec3(1./nb)),1.);}`}):null;if(smat){smat.userData.order=-5;}
const quad=new THREE.BufferGeometry();quad.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3));quad.setIndex([0,1,2,0,2,3]);
// ---- planting. The same place always grows the same trees, near or far
const G1=19,G2=14,slot=new Map();function big(i,j){const k=i*131071+j;let v=slot.get(k);if(v!==undefined)return v;const x=(i+.08+.84*h2(i,j,1))*G1,y=(j+.08+.84*h2(i,j,2))*G1;v=null;const E=eco(site(x,y),x,y);if(h2(i,j,3)<E.c&&!keep(x,y)){const sp=pick(E.W,h2(i,j,4));if(sp){const open=E.c<.5?1:.86;v={x,y,sp,pr:h2(i,j,5)+(SP[sp].tr>1.2?.25:0),s:(.58+.50*h2(i,j,6)+(h2(i,j,10)>.90?.24:0)),r:SP[sp].R*open*.60,h:h2(i,j,7),h2:h2(i,j,8)};}}if(slot.size>(LT?60000:300000))slot.clear();slot.set(k,v);return v}
function wins(i,j,v){for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++)if(a||b){const u=big(i+a,j+b);if(u&&u.pr>v.pr){const d=hypot(u.x-v.x,u.y-v.y);if(d<(u.r*u.s+v.r*v.s)*.66)return false}}return true}
const kindOf=(sp,h)=>{const a=byKey[sp];return a[floor(h*997)%a.length]};
function*trees_(ci,cj){const C=480,x0=ci*C,y0=cj*C,out=[];for(let i=Math.ceil(x0/G1-1);i*G1<x0+C;i++){for(let j=Math.ceil(y0/G1-1);j*G1<y0+C;j++){const v=big(i,j);if(!v||v.x<x0||v.x>=x0+C||v.y<y0||v.y>=y0+C||!wins(i,j,v))continue;out.push({x:v.x,y:v.y,z:height(v.x,v.y)-.25,k:kindOf(v.sp,v.h),i,j,s0:v.s,cut:cutBy.get(i+','+j)??cutYear(v.x,v.y,i,j),a:v.h*TAU*13%TAU,h:v.h,h2:v.h2});}yield;}
 for(const e of named.get(ci+','+cj)||[])out.push(e);for(const l of sown.get(ci+','+cj)?.values()||[])for(const e of l){e.z||=height(e.x,e.y)-.2;out.push(e);}return out}
function*brush_(ci,cj){const C=480,x0=ci*C,y0=cj*C,out=[];for(let i=Math.ceil(x0/G2-1);i*G2<x0+C;i++){for(let j=Math.ceil(y0/G2-1);j*G2<y0+C;j++){const x=(i+h2(i,j,11))*G2,y=(j+h2(i,j,12))*G2;if(x<x0||x>=x0+C||y<y0||y>=y0+C)continue;const E=eco(site(x,y),x,y);if(h2(i,j,13)>=E.u||keep(x,y))continue;const sp=pick(E.U,h2(i,j,14));if(!sp)continue;const h=h2(i,j,15);out.push({x,y,z:height(x,y)-.1,k:kindOf(sp,h),i,j,s0:.6+.6*h2(i,j,16),cut:cutBy.get('b'+i+','+j)??cutYear(x,y,i,j),a:h*TAU,h,h2:h2(i,j,17)*.95});}yield;}return out}
/** the year people cut the tree of a square, 0 = never. land.cleared(x, y, year): the share of the trees gone by then */
function cutYear(x,y,i,j){const c=o.cleared,d=h2(i,j,43);if(!c||!(c(x,y,1929)>d))return 0;let a=1500,b=1929;for(let n=0;n<13;n++){const m=(a+b)/2;c(x,y,m)>d?b=m:a=m;}return b}
/** Makes a listed tree what it is in the year shown: q.s size, q.k the model it has at that size, q.w how much narrower it still is, q.dead. False: nothing stands there. Only lists of trees that went through this may be drawn */
function live(q){if(q.of===YEAR.value&&q.up===undefined)return q.s>0;q.of=YEAR.value;const k=q.k0||=q.k;if(q.gone)return (q.s=0)>0;q.w=1;q.dead=false;let a=1;if(q.i!==undefined&&PC){if(q.cut&&YEAR.value>=q.cut)a=0;else {const g=PC.growth(q.i,q.j,k.H<17,YEAR.value);a=Math.abs(g);q.dead=g<0;}}
 if(q.up!==undefined)a*=q.up;const h=a*k.H*q.s0,y=q.i!==undefined&&PC?PC.young[k.sp]:null;if(q.dead&&y){q.k=byKey.snag[0];q.s=h/q.k.H;}else if(y&&h<24&&a){q.k=byKey[y][0];q.s=h/q.k.H;}else {q.k=k;q.s=a*q.s0;if(q.i!==undefined&&PC)q.w=PC.slim(a);}return q.s>0}
const whole=g=>{for(;;){const r=g.next();if(r.done)return r.value}};
// trees someone asked for by name: [{x,y,sp,s}]. They stand among the others close by, and in tiles of their own farther out
const named=new Map(),NT=1920,tiles=new Map();
function name(list){named.clear();for(const c of tiles.values())drop(c);tiles.clear();for(const e of list||[]){if(!byKey[e.sp])continue;const h=h2(e.x*7|0,e.y*7|0,21),q={x:e.x,y:e.y,k:kindOf(e.sp,h),s0:e.s||1,s:e.s||1,a:h*TAU*7%TAU,h,h2:e.h2??h*.9},put=(m,k)=>{let l=m.get(k);if(!l)m.set(k,l=m===tiles?{i:floor(e.x/NT),j:floor(e.y/NT),list:[]}:[]);(l.list||l).push(q);};Object.defineProperty(q,'z',{configurable:true,enumerable:true,get(){const z=height(this.x,this.y)-.2;Object.defineProperty(this,'z',{value:z,writable:true,enumerable:true});return z}});put(named,floor(e.x/480)+','+floor(e.y/480));if(q.k.H*q.s>17)put(tiles,floor(e.x/NT)+','+floor(e.y/NT));}}
// Trees that come and go with their part of a city: plant('id',[{at:[x,y],kind,h}]) puts them in or changes them, plant('id',null) takes them out. Kinds as in land/CITY.md, h = height in feet
const sown=new Map(),beds=new Map(),stale=new Set(),NAME={silver_maple:'ash',dogwood:'shrub_wet',sumac:'sapling'};
const listed=(x,y,kind,high)=>{const sp=NAME[kind]||kind;if(!byKey[sp])return null;const h=h2(x*7|0,y*7|0,21),k=kindOf(sp,h);return {x,y,z:0,k,s0:high/k.H,s:high/k.H,a:h*TAU*7%TAU,h,h2:h*.9}};
function plant(id,list){const by=new Map(),was=beds.get(id);for(const e of list||[]){const[x,y]=e.at,t=listed(x,y,e.kind,e.h),c=floor(x/480)+','+floor(y/480);if(!t)continue;let l=by.get(c);if(!l)by.set(c,l=[]);l.push(t);}
 for(const c of new Set([...was||[],...by.keys()])){let m=sown.get(c);const l=by.get(c);if(l){if(!m)sown.set(c,m=new Map());m.set(id,l);}else if(m){m.delete(id);if(!m.size)sown.delete(c);}full.delete(c);stale.add(c);const[i,j]=c.split(',').map(Number);for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)roof.delete((i+a)+','+(j+b));}rk='';if(by.size)beds.set(id,[...by.keys()]);else beds.delete(id);}
// crowns overhead, 0 open to 1 closed, kept as 8 ft squares per planted cell so it can be asked very often
const full=new Map(),roof=new Map(),RC=8,RN=60,cellList=(i,j)=>{const k=i+','+j;let l=full.get(k);if(!l)full.set(k,l=whole(trees_(i,j)));return l};
let rk='',rv=null;function roofOf(i,j){const k=i+','+j;let g=roof.get(k);if(g)return g;g=new Float32Array(RN*RN).fill(1);const x0=i*480,y0=j*480;for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const t of cellList(i+a,j+b)){if(!live(t)||t.k.H<17||t.k.sp=='snag'||t.k.sp=='log')continue;const R=t.k.R*t.s*1.08,u=t.x-x0,v=t.y-y0;if(u<-R||v<-R||u>480+R||v>480+R)continue;
  for(let q=max(0,floor((v-R)/RC));q<=min(RN-1,floor((v+R)/RC));q++)for(let p=max(0,floor((u-R)/RC));p<=min(RN-1,floor((u+R)/RC));p++){const d=hypot((p+.5)*RC-u,(q+.5)*RC-v)/R;if(d<1)g[q*RN+p]*=1-.88*(1-ss(.55,1,d));}}
 const o=new Uint8Array(RN*RN);for(let q=0;q<o.length;q++)o[q]=255*(1-g[q]);if(roof.size>900)roof.clear();roof.set(k,o);return o}
const roofAt=(p,q)=>{const i=floor(p/RN),j=floor(q/RN),k=i*65536+j;if(k!==rk){rk=k;rv=roofOf(i,j);}return rv[(q-j*RN)*RN+p-i*RN]};
function canopy(x,y,cell){if(cell>24||cell>4&&!roof.has(floor(x/480)+','+floor(y/480))){const E=eco(site(x,y,true),x,y);return E.c*WIDE}const u=x/RC-.5,v=y/RC-.5,p=floor(u),q=floor(v),a=u-p,b=v-q;return ((roofAt(p,q)*(1-a)+roofAt(p+1,q)*a)*(1-b)+(roofAt(p,q+1)*(1-a)+roofAt(p+1,q+1)*a)*b)/255}
const WIDE=.9;      // over wide cells, or where no crowns were laid out yet, the density of the woods is enough: no tree is planted just to be asked for its shade
// trunks within r feet: middle, radius at the ground, and how far their own roots already run
function trunks(x,y,r){const o=[];for(let i=floor((x-r)/480);i<=floor((x+r)/480);i++)for(let j=floor((y-r)/480);j<=floor((y+r)/480);j++)for(const t of cellList(i,j))if(live(t)&&t.k.H>17&&t.k.sp!='log'&&hypot(t.x-x,t.y-y)<r){const w=t.k.s.tr*t.s;o.push({x:t.x,y:t.y,r:w*1.6,roots:!t.k.s.con&&t.k.s.tr>.9?w*7:0,sp:t.k.sp});}return o}
const cells=new Map(),CS=480;const stats={trees:0,near:0,mid:0,far3d:0,cells:0,pending:0};
const drop=c=>{if(!c.mesh)return;group.remove(c.mesh);if(c.shade)group.remove(c.shade);const g=c.mesh.geometry;g.deleteAttribute('position');g.setIndex(null);g.dispose();/* the four corners belong to all tiles */c.mesh=c.shade=null;};
// Shadows of trees that stand together fall on the same ground, and shade does not get darker by being cast twice. How many share it goes into the fraction of the picture number: 0 alone .. .45 in thick woods.
const full_=t=>(t.k0||t.k),crowd=(list,t)=>{if(!smat||full_(t).H<17)return 0;if(t.nb===undefined){let n=0;for(const u of list){if(u===t||full_(u).H<17)continue;const d=hypot(u.x-t.x,u.y-t.y);if(d<110)n+=1-.6*d/110;}t.nb=.45*min(1,n/12);}return t.nb};
function setCell(c,list,CS=480,mt=imat,sh=smat){drop(c);c.list=list;if(!list.length)return;const n=list.length,g=new THREE.InstancedBufferGeometry(),P=new Float32Array(n*4),Q=new Float32Array(n*4);let lo=1e9,hi=-1e9;list.forEach((t,i)=>{P.set([t.x,t.z,-t.y,t.gone?1e-4:t.i===undefined?-t.s0:t.s0],i*4);Q.set([t.a,full_(t).li+crowd(list,t),t.h,min(.999,t.h2)+(t.cut?max(1,Math.round((t.cut-1500)*10)):0)],i*4);lo=min(lo,t.z);hi=max(hi,t.z);});g.setAttribute('position',quad.attributes.position);g.setIndex(quad.index);g.setAttribute('iP',new THREE.InstancedBufferAttribute(P,4));g.setAttribute('iQ',new THREE.InstancedBufferAttribute(Q,4));g.instanceCount=n;g.boundingSphere=new THREE.Sphere(new THREE.Vector3((c.i+.5)*CS,(lo+hi)/2+45,-(c.j+.5)*CS),CS*.72+150+(hi-lo)/2);const add=(m,o)=>{const q=new THREE.Mesh(g,m);q.renderOrder=o;group.add(q);return q};c.mesh=add(mt,3);if(sh)c.shade=add(sh,sh.userData.order);}
// The cells round the eye, nearest first, a few columns of trees at a time, so no frame waits for a whole cell. Undergrowth follows where it can be seen
let work=null,near_=RAD;const BR=min(RAD,LT?620:1500);
function stream(x,y,ms,up){const t0=performance.now(),late=()=>performance.now()-t0>ms,ci=floor(x/CS),cj=floor(y/CS),rad=Math.sqrt(max(0,RAD*RAD-up*up)),R=Math.ceil(rad/CS),todo=[];
 if(rad>0)for(let a=-R;a<=R;a++)for(let b=-R;b<=R;b++){const i=ci+a,j=cj+b,d=hypot((i+.5)*CS-x,(j+.5)*CS-y);if(d>rad+CS*.7)continue;const k=i+','+j,c=cells.get(k);if(!c)todo.push([d,k,i,j,0]);else if(!c.low&&d<BR+CS*.7&&up<BR)todo.push([d+300,k,i,j,1]);}todo.sort((a,b)=>a[0]-b[0]);
 for(const k of stale){if(late())break;stale.delete(k);const c=cells.get(k);if(!c)continue;const l=whole(trees_(c.i,c.j));full.set(k,l);c.low=0;setCell(c,l);}
 let done=0;for(const[d,k,i,j,low]of todo){if(late()&&done)break;const id=k+low;if(!low&&full.has(k)){const c={i,j};cells.set(k,c);setCell(c,full.get(k));done++;continue}if(!work||work.id!=id)work={id,g:low?brush_(i,j):trees_(i,j)};let r;do r=work.g.next();while(!r.done&&!late());if(!r.done){done=-1;break}work=null;done++;if(low){const c=cells.get(k);c.low=1;if(r.value.length)setCell(c,c.list.concat(r.value));}else {full.set(k,r.value);const c={i,j};cells.set(k,c);setCell(c,r.value);}}
 // where the planted trees end now: at once when planting falls behind, slowly when it catches up
 let first=RAD;stats.pending=0;for(const[d,k,,,low]of todo)if(!low&&!cells.has(k)){stats.pending++;first=min(first,d-CS*.72);}first=max(LT?260:420,min(RAD,Math.hypot(first,up)));near_=first<near_||ms==Infinity?first:min(first,near_+(LT?14:26));REACH.value.set(near_*.8,near_);
 for(const[k,c]of cells)if(hypot((c.i+.5)*CS-x,(c.j+.5)*CS-y)>RAD+CS*2){drop(c);cells.delete(k);}if(full.size>900)for(const k of full.keys()){const[i,j]=k.split(',');if(hypot(i*CS-x,j*CS-y)>RAD+2600)full.delete(k);}stats.cells=cells.size;
 // trees by name, beyond the planted cells
 for(const c of tiles.values()){const d=hypot((c.i+.5)*NT-x,(c.j+.5)*NT-y)-NT*.71,on=d<FARN;if(on&&!c.mesh&&!late()){setCell(c,c.list,NT,fmat,fsha);}else if(!on&&c.mesh&&d>FARN+3000)drop(c);}}
// by name and far away: they begin where the planted cells end
const FARN=LT?8000:14000,fu={far:{value:new THREE.Vector2(FARN*.84,FARN)},nf:REACH},twin=(m,to=fu)=>{if(!m)return null;const c=m.clone();c.uniforms={...m.uniforms,...to};c.userData={...m.userData};return c},fmat=twin(imat),fsha=twin(smat);name(o.extra);
// The same listed trees seen from beyond the planted cells, for a whole city: afar(id,{i,j,size,list:[[x,y,ground,kind,h]]}) draws a square of them as their pictures, from where the planted ones end out to afar.reach(feet, feet for their shade); afar(id,null) takes it away
const yon=new Map(),yonTo={far:{value:new THREE.Vector2(7600,9000)},nf:REACH},yonShade={far:{value:new THREE.Vector2(3400,4000)},nf:REACH},ymat=twin(imat,yonTo),ysha=twin(smat,yonShade);
function afar(id,c){const was=yon.get(id);if(was){drop(was);yon.delete(id);stats.streets-=was.list.length;}if(!c)return;const list=[];for(const[x,y,z,kind,h]of c.list){const t=listed(x,y,kind,h);if(!t||h<4)continue;t.z=z-.2;t.nb=.12;list.push(t);}const q={i:c.i,j:c.j};setCell(q,list,c.size,ymat,ysha);yon.set(id,q);stats.streets=(stats.streets||0)+list.length;}
afar.reach=(a,b)=>{yonTo.far.value.set(a*.62,a);yonShade.far.value.set(b*.84,b);};
function around(x,y,r){const o=[];for(let i=floor((x-r)/CS);i<=floor((x+r)/CS);i++)for(let j=floor((y-r)/CS);j<=floor((y+r)/CS);j++){const c=cells.get(i+','+j);if(c)for(const t of c.list)if(hypot(t.x-x,t.y-y)<r)o.push(t);}return o}
// ---- the years run while someone looks on. What was there and is gone goes over and is hauled away, what is new comes up out of the ground
const SEEN=900,leaving=[],coming=new Set(),redo=new Map();let told=null,lastYear=YEAR.value;
const nameOf=q=>q.i===undefined?'p'+Math.round(q.x)+','+Math.round(q.y):(q.k0||q.k).H<17?'b'+q.i+','+q.j:q.i+','+q.j;
/** a tree, or what is left of one, starts to go over after a while; pace: how much faster than in life */
function goOver(q,wait,pace){if(leaving.length>=26||!(q.s>0)||q.k.sp=='log')return;const a=h2(q.x*3|0,q.y*3|0,46)*TAU;leaving.push({...q,up:undefined,gone:false,going:{wait,pace,th:.02+.03*h2(q.x|0,q.y|0,47),om:0,rest:0,x:cos(a),z:sin(a)},tilt:[cos(a),sin(a),0,0]});}
/** one step of all the trees that go over: an upright beam that turns about its foot, held back by the air in its crown */
function goOn(dt){for(let i=leaving.length;i--;){const q=leaving[i],g=q.going,H=q.k.H*q.s,low=H<14;if((g.wait-=dt)>0)continue;const end=1.5-(low?.1:.07);
 if(!g.rest)for(let n=Math.ceil(dt/.03),d=dt/n*g.pace;n--&&!g.rest;){g.om+=(48/H*sin(g.th)-g.om*Math.abs(g.om)*(q.dead?.25:.8))*d;g.th+=g.om*d;if(g.th>end){g.th=end;if(g.om>.25)g.om*=-.16;else g.rest=1e-3;}}else {g.rest+=dt;if(g.rest>1.4)q.z-=dt*(low?2:5);if(g.rest>3.2){leaving.splice(i,1);continue}}q.tilt=[g.x,g.z,Math.max(1e-4,g.th),0];}
 for(const q of coming){q.up=min(1,q.up+dt/q.rise);if(q.up>=1){q.up=undefined;q.of=NaN;coming.delete(q);}}}
/** The land, the roads or the clearings of the year have changed: lists every planted square anew, a little in each frame and the nearest first, keeps the trees that are in both lists and plays the difference close by. Resolves when all is done */
function change({seconds=4,trees}={}){slot.clear();full.clear();roof.clear();rk='';bk='';work=null;if(trees){for(const c of tiles.values())drop(c);name(trees);}for(const[k,c]of cells)redo.set(k,{low:c.low,seconds});if(FAR)FAR.clear();return new Promise(r=>{const was=told;told=()=>{was?.();r();};if(!redo.size){told();told=null;}})}
let job_=null;function relist(x,y,late){if(!redo.size){if(told&&!leaving.length&&!coming.size){told();told=null;}return}
 let best=null,bd=1e18;for(const k of job_?[job_.k]:redo.keys()){const c=cells.get(k);if(!c){redo.delete(k);continue}const d=hypot((c.i+.5)*CS-x,(c.j+.5)*CS-y);if(d<bd){bd=d;best=k;}}if(best===null){job_=null;return}
 const c=cells.get(best),r=redo.get(best);if(!job_)job_={k:best,out:[],g:trees_(c.i,c.j),low:0};let s;do s=job_.g.next();while(!s.done&&!late());if(!s.done)return;job_.out=job_.out.concat(s.value);if(!job_.low){full.set(best,s.value);if(r.low){job_.low=1;job_.g=brush_(c.i,c.j);return}}
 const old=new Map(c.list.map(q=>[nameOf(q),q])),now=job_.out.map(q=>{const n=nameOf(q),o=old.get(n);if(o&&full_(o).li===full_(q).li){old.delete(n);o.z=q.z;o.cut=q.cut;o.s0=q.s0;o.of=NaN;o.nb=undefined;return o}if(hypot(q.x-x,q.y-y)<SEEN&&live(q)&&!o){q.up=.02;q.rise=max(1,r.seconds*(.35+.6*h2(q.x|0,q.y|0,48)));coming.add(q);}return q});
 if(bd<SEEN+CS)for(const q of old.values())if(hypot(q.x-x,q.y-y)<SEEN&&live(q))goOver(q,r.seconds*.8*h2(q.x|0,q.y|0,49),2);const f=full.get(best);if(f)full.set(best,now.slice(0,f.length));setCell(c,now);redo.delete(best);job_=null;}
/** when the clock has moved: the trees that died or were cut since the last frame */
function passing(x,y){const y1=YEAR.value;if(y1===lastYear)return;const fast=Math.abs(y1-lastYear)<12;lastYear=y1;if(!fast)return;for(const q of around(x,y,SEEN*.6)){const was=q.of===undefined?0:q.s,k=q.k,w=q.w,h=q.dead;if(!live(q)&&was>0&&!q.gone)goOver({...q,k,s:was,w,dead:h},.6*h2(q.x|0,q.y|0,49),2);}}
// ---- stumps: what the axe leaves. Two sloping faces meet in a ridge of torn wood; bright at first, grey after some years, gone after ROT
const ROT=25,STUMPS=LT?90:220,stumpP=new THREE.InstancedBufferAttribute(new Float32Array(STUMPS*4),4),stumpQ=new THREE.InstancedBufferAttribute(new Float32Array(STUMPS*4),4),stumpR=new THREE.InstancedBufferAttribute(new Float32Array(STUMPS*3),3);let stump=null;
function stumpShape(){const n=18,P=[],C=[],I=[],h=(x,z)=>1.75-.75*Math.abs(x-.14)+(Math.abs(x-.14)<.1?.16+.22*h2(x*50|0,z*9|0,3):0),ring=(f,wood)=>{const o=P.length/3;for(let i=0;i<=n;i++){const a=i%n/n*TAU,p=f(cos(a),sin(a),i%n);P.push(...p);C.push(wood,i/n*3,p[1]*.2);}return o},join=(a,b)=>{for(let i=0;i<n;i++)I.push(a+i,b+i,a+i+1,a+i+1,b+i,b+i+1);};
 const flare=(c,s,i,r,y)=>{const t=1+(r-1)*(.55+.9*(.5+.5*cos(i/n*TAU*5+.7)));return [c*t,y,s*t]},b=[[1.9,-.7],[1.55,0],[1.18,.5],[1.03,1.1]].map(([r,y])=>ring((c,s,i)=>flare(c,s,i,r,y),0));b.push(ring((c,s)=>[c,h(c,s),s],0));for(let i=1;i<b.length;i++)join(b[i-1],b[i]);
 const t=[1,.72,.42,.16].map(r=>ring((c,s)=>[c*r,h(c*r,s*r)-(r<1?.03*h2(c*40|0,s*40|0,5):0),s*r],1));for(let i=1;i<t.length;i++)join(t[i-1],t[i]);for(let i=1;i<n-1;i++)I.push(t[3],t[3]+i+1,t[3]+i);
 const g=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(P),3));g.setAttribute('kind',new THREE.BufferAttribute(new Float32Array(C),3));g.setIndex(I);g.computeVertexNormals();g.setAttribute('iP',stumpP);g.setAttribute('iQ',stumpQ);g.setAttribute('iR',stumpR);g.instanceCount=0;return g}
function stumps(x,y){if(!PC)return;const y1=YEAR.value,l=[];if(o.cleared||cutBy.size)for(const q of around(x,y,LT?260:420))if(q.cut&&!q.held&&!(o.grubbed&&o.grubbed(q.x,q.y,y1))&&y1>=q.cut&&y1<q.cut+ROT&&full_(q).H>17){const a=Math.abs(PC.growth(q.i,q.j,false,q.cut));if(a>.25)l.push([hypot(q.x-x,q.y-y),q,full_(q).s.tr*q.s0*a*PC.slim(a),y1-q.cut]);}
 if(!l.length){if(stump)stump.visible=false;return}if(!stump){stump=new THREE.Mesh(stumpShape(),new THREE.ShaderMaterial({uniforms:{...U,map:{value:PC.sheets(THREE).bark}},vertexShader:VS+`attribute vec3 kind;attribute vec4 iP,iQ;attribute vec3 iR;varying vec3 w,n,k,t;varying vec4 q;varying vec2 r;void main(){float c=cos(iQ.x),s=sin(iQ.x);vec3 p=position*vec3(iP.w,min(1.15,.45+iP.w*.45),iP.w);r=position.xz;t=iR;k=kind;q=iQ;n=normalize(vec3(normal.x*c+normal.z*s,normal.y*1.2,-normal.x*s+normal.z*c));w=vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c)+iP.xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,
  fragmentShader:GL+`uniform sampler2D map;varying vec3 w,n,k,t;varying vec4 q;varying vec2 r;void main(){vec3 N=normalize(n),al;float d=length(r),old=smoothstep(0.,12.,q.y);if(k.x>.5){float g=vns(r*9.+q.z*50.),a=.5+.5*sin(d*mix(34.,60.,q.z)+g*1.6);al=mix(vec3(.50,.33,.17),vec3(.30,.16,.08),smoothstep(.62,.56,d+g*.05)*.7)*(.80+.2*a)*(.8+.35*vns(r*vec2(3.,40.)+q.z*9.));al=mix(al,vec3(.17,.155,.135)*(.75+.5*g),old*.85);}else al=texture2D(map,k.yz).rgb*t*mix(vec3(1.),vec3(.8,.82,.78),old);
  al*=mix(.45,1.,smoothstep(-.2,.9,w.y-q.w));float nl=max(dot(N,SUN),0.),sh=shadowF(w,nl,.7);FINISH(al*(SUNC*nl*sh+(skyL(N)+BNC*.6)*.55),w);}`}));stump.frustumCulled=false;stump.renderOrder=1;group.add(stump);}
 l.sort((a,b)=>a[0]-b[0]);const n=min(STUMPS,l.length);for(let i=0;i<n;i++){const[,q,r,age]=l[i];stumpP.array.set([q.x,q.z+.25,-q.y,r],i*4);stumpQ.array.set([q.h*97%TAU,age,q.h2,q.z+.25],i*4);stumpR.array.set(full_(q).s.barkTint||[1,1,1],i*3);}stump.geometry.instanceCount=n;stump.visible=true;stumpP.needsUpdate=stumpQ.needsUpdate=stumpR.needsUpdate=true;stats.stumps=n;}
/** trees cut by hand: name of the square -> year. They stay cut when the land is listed anew */
const cutBy=new Map();
function nearby(x,y,r){const o=[];for(let i=floor((x-r)/CS);i<=floor((x+r)/CS);i++)for(let j=floor((y-r)/CS);j<=floor((y+r)/CS);j++){const c=cells.get(i+','+j);if(c)for(const t of c.list)if(hypot(t.x-x,t.y-y)<r&&live(t))o.push(t);}return o}
// ---- sun shadows around the viewer
const shRT=new THREE.WebGLRenderTarget(V?1:o.shadow||2048,V?1:o.shadow||2048,{depthBuffer:true});shRT.depthTexture=new THREE.DepthTexture(shRT.width,shRT.width,THREE.UnsignedIntType);const SR=o.shadowRadius||330,sCam=new THREE.OrthographicCamera(-SR,SR,SR,-SR,10,1800),dm=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,colorWrite:false});sCam.layers.enable(3);if(!V)U.shMap.value=shRT.depthTexture;
function shadows(cam,scene){const f=new THREE.Vector3();cam.getWorldDirection(f);f.y=0;f.normalize();const c=new THREE.Vector3(cam.position.x,height(cam.position.x,-cam.position.z)+10,cam.position.z).addScaledVector(f,SR*.55);sCam.up.set(0,1,0);sCam.position.copy(SUN).multiplyScalar(900).add(c);sCam.lookAt(c);sCam.updateMatrixWorld();const tx=2*SR/shRT.width,v=c.clone().applyMatrix4(sCam.matrixWorldInverse);const ox=v.x-Math.round(v.x/tx)*tx,oy=v.y-Math.round(v.y/tx)*tx;void ox;void oy;const rt=ren.getRenderTarget();U.shOn.value=0;ren.setRenderTarget(shRT);ren.clear();ren.render(shScene,sCam);if(scene){const ac=ren.autoClear,om=scene.overrideMaterial,m=sCam.layers.mask;ren.autoClear=false;scene.overrideMaterial=dm;sCam.layers.set(3);ren.render(scene,sCam);sCam.layers.mask=m;scene.overrideMaterial=om;ren.autoClear=ac;}ren.setRenderTarget(rt);U.shM.value.multiplyMatrices(sCam.projectionMatrix,sCam.matrixWorldInverse);U.shOn.value=1;}
// ---- sunlight standing in the air under the crowns: thin sheets along the sun's path, lit only where the shadow map lets light through
const BN=420,bG=new THREE.InstancedBufferGeometry(),bP=new THREE.InstancedBufferAttribute(new Float32Array(BN*4),4);bG.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,0,0,1,0,0,1,1,0,-1,1,0]),3));bG.setIndex([0,1,2,0,2,3]);bG.setAttribute('iP',bP);bG.instanceCount=0;
const beams=new THREE.Mesh(bG,new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcColorFactor,vertexShader:VS+`attribute vec4 iP;varying vec3 w;varying vec3 q;void main(){vec3 V=normalize(cameraPosition-iP.xyz),s=normalize(cross(SUN,V));w=iP.xyz+SUN*position.y*70.+s*position.x*(1.2+2.4*iP.w);float d=distance(cameraPosition.xz,iP.xz);q=vec3(position.xy,iP.w);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`,fragmentShader:GL+`varying vec3 w,q;void main(){float d=distance(cameraPosition,w);float e=(1.-q.x*q.x);float a=e*e*smoothstep(0.,.05,q.y)*(1.-smoothstep(.55,1.,q.y))*smoothstep(3.,16.,d)*(1.-smoothstep(80.,150.,d));if(a<.01||shOn<.5)discard;
 vec3 v=normalize(w-cameraPosition);float g=.22+1.5*pow(max(dot(v,SUN),0.),3.);float s=shadowF(w,1.,0.);float mote=.55+.75*vns(w.xz*.35+w.y*.22+vec2(T*.25,T*.1));a*=s*g*mote*.42;gl_FragColor=vec4(${V?'sunColor/max(sunColor.r,.01)*vec3(1.,.95,.86)*.8':'vec3(1.,.90,.62)'}*min(a,.6),1.);}`}));beams.frustumCulled=false;beams.renderOrder=6;group.add(beams);let bk='';
function shafts(x,y){const G=13,ci=floor(x/G),cj=floor(y/G),k=ci+','+cj;if(k==bk)return;bk=k;let n=0;for(let i=-10;i<=10;i++)for(let j=-10;j<=10;j++){const a=ci+i,b=cj+j,px=(a+h2(a,b,31))*G,py=(b+h2(a,b,32))*G;if(n>=BN||hypot(px-x,py-y)>135)continue;const s=site(px,py);if(eco(s,px,py).c<.25||keep(px,py))continue;bP.array.set([px,height(px,py)-1,-py,h2(a,b,33)],n++*4);}bG.instanceCount=n;bP.needsUpdate=true;}
// with three's own sun: only what can throw a shadow into its picture
const sv=new THREE.Vector4();let sl=null;function casts(q,h){if(!sl)return false;sv.set(q.x,q.z+h*.5,-q.y,1).applyMatrix4(sl.shadow.matrix);const e=.5+h*.55/(sl.shadow.camera.right-sl.shadow.camera.left);return Math.abs(sv.x-.5)<e&&Math.abs(sv.y-.5)<e&&sv.z<1.05}
let dt_=1;function reach(){D0=B0*(.55+.45*dt_)*fit;D1=B1*(.4+.6*dt_)*fit;D2=B2*(.3+.7*dt_)*fit;for(const k of kinds)for(const m of k.mats||[])m.uniforms.ld.value.set(...span(m.userData.l,k.lod.length).map(v=>v*k.far),0,0);imat.uniforms.ld.value.x=D2;}
const clamp_=v=>v>0?min(v,.25):0;let lastT=0,FAR=null,up_=0,extra_=o.extra;const fr=new THREE.Frustum(),pm=new THREE.Matrix4(),sp=new THREE.Sphere();let made=0,frame=0,lsx=1e9,lsz=0;
const shade_=()=>!!smat&&SUN.y>.07;
const F={group,kinds,stats,imat,nearby,canopy,trunks,cells,U,get far(){return FAR},ready:null,imp:rA,impN:rN,ecology:eco,uniforms:U,
 year:YEAR,live,
 /** the wind of the game: x, z in feet a second (three.js axes), gusts included */ blow(wx,wz,dt){const W=U.WN.value,v=hypot(wx,wz),k=dt>1?1:1-Math.exp(-dt*.8),s=cl(.22+v/46,.22,2.1);if(v>.5){let x=W.x+(wx/v-W.x)*k,y=W.y+(wz/v-W.y)*k;const l=hypot(x,y)||1;W.x=x/l;W.y=y/l;}W.z+=(s-W.z)*k;const r=(14+v*.75)*min(dt,1);U.WO.value.x+=W.x*r;U.WO.value.y+=W.y*r;},
 /** The year shown, any fraction, every frame if need be: wild trees grow, die and come up by themselves, near and far */ setYear(y){YEAR.value=y;},
 update(cam,t,opt={}){U.T.value=t;const x=cam.position.x,y=-cam.position.z;const g0=height(x,y),up=max(0,cam.position.y-g0-60);{const t0=performance.now();relist(x,y,()=>performance.now()-t0>(opt.ms??5)*.7);passing(x,y);goOn(clamp_(t-lastT));lastT=t;stumps(x,y);}stream(x,y,opt.ms??5,up);cam.updateMatrixWorld();pm.multiplyMatrices(cam.projectionMatrix,pm.copy(cam.matrixWorld).invert());fr.setFromProjectionMatrix(pm);if(FAR&&o.vast!==0){FAR.update(x,y,cam.position.y,g0,fr,opt.ms==Infinity?Infinity:up_++<400?6:1.2,made>=kinds.length,near_,up<60&&!!F.inTown?.(x,y));stats.far=FAR.stats.tris;stats.farLeft=FAR.stats.left;stats.reach=near_;}
  {const on=shade_();for(const m of [cells,tiles])for(const c of m.values())if(c.shade)c.shade.visible=on;}
  for(const k of kinds){for(const l of k.lod||[])l.n=0;if(k.sh)k.sh.n=0;}
  const put=(I,q)=>{if(I.n>=I.max)return;I.P.array.set([q.x,q.z,-q.y,q.s],I.n*4);const w=q.w??1;I.Q.array.set([cos(q.a)*w,sin(q.a)*w,q.h,q.h2],I.n*4);if(q.tilt||I.turned){I.R.array.set(q.tilt||[0,0,0,0],I.n*4);I.R.needsUpdate=true;if(q.tilt)I.turned=2;}I.n++;};const N=nearby(x,y,D2*92);for(const q of leaving)N.push(q);N.forEach(q=>q.d=hypot(q.x-x,q.y-y,q.z+q.k.H*q.s*.5-cam.position.y));N.sort((a,b)=>a.d-b.d);
  for(const q of N){const k=q.k;if(!k.ready)continue;const h=k.H*q.s,r=q.d/h/k.far;if(V?(h>20||q.d<110)&&casts(q,h):q.d<SR*1.7+h&&r<14)put(k.sh,q);if(r>D2&&!q.tilt)continue;sp.center.set(q.x,q.z+h*.5,-q.y);sp.radius=hypot(h*.5,k.R*q.s)*1.1;if(!fr.intersectsSphere(sp))continue;if(r<D0||q.tilt)put(k.lod[0],q);if(q.tilt)continue;if(k.lod.length<3){if(r>D0*.86)put(k.lod[1],q);}else {if(r>D0*.86&&r<D1)put(k.lod[1],q);if(r>D1*.86)put(k.lod[2],q);}}
  stats.shadowTris=0;if(V)for(const k of kinds)if(k.ready)stats.shadowTris+=k.sh.n*k.shTris;const over=()=>{if(!budget)return;const q=stats.tris/budget,p=fit;fit=cl(fit*(q>1.3?Math.max(.6,q**-.5):q>1?.96:q<.75?1.03:1),LT?.45:.3,1);if(fit!==p)reach();};stats.near=stats.mid=stats.far3d=0;stats.tris=0;for(const k of kinds)if(k.ready){k.lod.forEach((I,l)=>{for(const g of I.g)g.instanceCount=I.n;I.P.needsUpdate=I.Q.needsUpdate=true;stats[['near','mid','far3d'][l]]+=I.n;stats.tris+=I.n*k.tris[l];});if(!V)for(const g of k.sh.g)g.instanceCount=k.sh.n;k.sh.P.needsUpdate=k.sh.Q.needsUpdate=true;}
  over();
  beams.visible=o.beams!==false&&cam.position.y-height(x,y)<90;if(beams.visible)shafts(x,y);
  if(V){const s=V.sun;sl=s&&s.castShadow&&s.shadow.map?s:null;if(sl){U.shMap.value=s.shadow.map.texture;U.shM.value=s.shadow.matrix;U.shOn.value=1;}else U.shOn.value=0;}else if(opt.shadow!==false&&(frame++%(o.shadowEvery||2)==0||opt.force||LT&&hypot(cam.position.x-lsx,cam.position.z-lsz)>14)){lsx=cam.position.x;lsz=cam.position.z;shadows(cam,opt.scene);}},
 /** how the wind moves a node of a tree, in feet before the tree is turned: the same as SWAY does on the graphics chip */
 swayAt(q,node,t){const T_=q.k.tree,W=U.WN.value;if(!T_.limbs)return [0,0,0];const L=T_.limbs,c=cos(q.a),s=sin(q.a),w=[W.x*c-W.y*s,0,W.x*s+W.y*c],push=(x,z)=>{const g=F.gust(x,-z,t),e=1.45*g*g;return e/(1+.12*e)},X=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];let p=[T_.X[node],T_.Y[node],T_.Z[node]],k=L.id[node],at=L.at[node],E=0;const p0=[...p],ph=q.h,rs=Math.sqrt(q.s);
  if(k){const v=L.list[k].pivot;E=push(q.x+(v[0]*c+v[2]*s)*q.s,-q.y+(-v[0]*s+v[2]*c)*q.s);}
  while(k){const l=L.list[k],Q=Math.sqrt(E),u=t*TAU*l.beat/rs,f=(l.phase+ph)*TAU,m=.5+.5*sin(u*.19+f*2.3),A=X(l.axis,w),B=X(l.axis,[0,1,0]),e1=E*.85+Q*m*.45*sin(u+f),e2=Q*(.10+.42*m)*sin(u*1.07+f*1.7),e3=Q*.34*m*sin(u*.83+f*3.1),g=l.flex*(.3+.7*at),o=[g*(A[0]*e1+B[0]*e2),g*(A[1]*e1+B[1]*e2+e3),g*(A[2]*e1+B[2]*e2)],r=[p[0]-l.pivot[0],p[1]-l.pivot[1],p[2]-l.pivot[2]],d=X(o,r),h=X(o,d);p=p.map((v,i)=>v+d[i]+.5*h[i]);at=l.on;k=l.parent;}
  const H=q.k.H*q.s,y=p[1]*q.s,K=Math.pow(cl(y/H,0,1.3),1.6)*H*L.lean,e=push(q.x,-q.y),Q=Math.sqrt(e),u=t*TAU*L.beat/q.s+ph*40,m=.58+.42*sin(u*.17+ph*70),a=e+.62*Q*m*sin(u),b=.34*Q*m*sin(u*1.06+1.3),lx=(W.x*a-W.y*b)*K,lz=(W.y*a+W.x*b)*K;return [(p[0]-p0[0])*q.s+lx*c-lz*s,(p[1]-p0[1])*q.s,(p[2]-p0[2])*q.s+lx*s+lz*c]},
 // call when height, site or keepOut have changed
 replant(){slot.clear();full.clear();roof.clear();rk='';bk='';work=null;for(const c of cells.values())drop(c);cells.clear();for(const c of tiles.values())drop(c);name(extra_);if(FAR)FAR.clear();},
 // the trees of one part of a city, in or out
 plant,afar,
 // other trees by name, for another year
 change,leaving,around,
 setNamed(list){extra_=list;F.replant();},
 // ---- for felling.js: one tree taken out of the forest and moved by hand
 /** hides a tree that somebody else draws now, near and from afar. back: gives it back as it was */
 hold(q,back){q.gone=!back;q.of=NaN;for(const c of cells.values()){const i=c.list.indexOf(q);if(i>=0&&c.mesh){const a=c.mesh.geometry.attributes.iP;a.setW(i,back?(q.i===undefined?-q.s0:q.s0):1e-4);a.needsUpdate=true;}}},
 /** the tree is down for good, from this year on; stump: leave the plain stump to the forest */
 fell(q){q.cut=YEAR.value;if(q.i!==undefined)cutBy.set(nameOf(q),q.cut);roof.clear();rk='';},
 /** brush under the axe: it lies down and is gone. d: the way it falls */
 topple(q,d){this.fell(q);const g={...q,cut:0,of:YEAR.value};goOver(g,0,1.3);const l=leaving.at(-1);if(d&&l){const n=hypot(d[0],d[2])||1;l.going.x=d[0]/n;l.going.z=d[2]/n;}this.hold(q);},
 cutBy,byKey,slim:PC?.slim,lay,paint:{GL,VS,FINE,U,V,LT,bark:()=>PC?.sheets(THREE).bark,barks:barkSheets,barkOf},
 // how far real trees reach, 1 = as built. Lower it on slow machines
 setDetail(v){dt_=v;reach();},
 // triangles the trees near the viewer may use; 0 = no limit
 /** true while the water's mirror is drawn: every tree as its picture, no leaves and branches */ mirror(on){for(const c of yon.values())if(c.mesh)c.mesh.visible=!on;for(const k of kinds)for(const m of k.ms||[])m.visible=!on;imat.uniforms.ld.value.x=on?.001:D2;beams.visible=!on&&beams.visible;if(FAR)for(const r of FAR.rings||[]){if(r.shade&&on)r.shade.visible=false;r.mesh.visible=!on&&r.g.instanceCount>0;}},
 setBudget(n){budget=n;fit=1;reach();},lite:LT,
 gust(x,y,t){const f=v=>v-floor(v),hs=(i,j)=>{let a=f(i*.1031),b=f(j*.1031),c=a;const d=a*(b+33.33)+b*(c+33.33)+c*(a+33.33);a+=d;b+=d;c+=d;return f((a+b)*c)},n=(x,y)=>{const i=floor(x),j=floor(y);let u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v);return (hs(i,j)*(1-u)+hs(i+1,j)*u)*(1-v)+(hs(i,j+1)*(1-u)+hs(i+1,j+1)*u)*v};const W=U.WN.value,O=U.WO.value,a=x-O.x,b=-y-O.y;return W.z*(.3+.95*ss(.3,.86,n(a*.0052,b*.0052)*.65+n(a*.017+7,b*.017+7)*.35))}};
F.ready=(async()=>{ren=await ren;const need=new Set(kinds.filter(k=>k.s.cary===undefined).map(k=>k.s.leaf)),bn=new Set(kinds.filter(k=>k.s.cary===undefined).map(k=>k.s.bark));for(let i=0;i<FOREST_TEX.leaf.length;i++)leafT.push(need.has(i)?await leafTex(FOREST_TEX.leaf[i]):white);for(let i=0;i<4;i++)if(bn.has(i)){barkT[i]=await wrapTex(FOREST_TEX.bark[i]);barkN[i]=await wrapTex(FOREST_TEX.barkN[i]);}for(const k of kinds){ready(k);info.set([k.H,k.rad,k.s.stiff,k.far],k.li*4);iTex.needsUpdate=true;if(made==kinds.length-1&&root.FARWOODS&&o.vast!==0){for(let q=0;q<STANDS.length;q++)bakeStand(q);}if(made==kinds.length-1){mips();big_.dispose();big_=null;for(const t of [rA,rN])t.texture.userData.baked=true;/* finished: js/pack.js may pack them */}made++;if(o.onProgress)o.onProgress(made/kinds.length);if(!o.sync)await new Promise(r=>setTimeout(r));}})();
if(root.FARWOODS&&o.vast!==0)FAR=root.FARWOODS.create(THREE,{group,imat,smat,maps:LOOK,LT,RAD,stand:KEYS.length,open:OPEN,reach:REACH,shade:shade_});
if(smat)for(const m of [smat,fsha,ysha])m.vertexShader=m.vertexShader.replace('/*MAPS*/',LOOK.glsl);
return F}
root.FOREST={create,weak,ecology,KEYS};})(window);

/* ============ Climbing trees ================================================================================================ */
// Climb any grown tree along its own limbs.  const C=CLIMB.create(F);  F = FOREST.create(...)
//   C.find(x,y) -> tree in reach or null;  C.start(tree,x,y,z);  C.step(dt,{fwd:-1..1,look:Vector3},t) -> {eye,limb,height};  C.stop()
// Eye and look are in three.js axes. The view rides the same wind that moves the branches.
(function(root){const{cos,sin,hypot,min,max,exp,abs}=Math,cl=(v,a,b)=>min(b,max(a,v)),sst=(a,b,v)=>{v=cl((v-a)/(b-a),0,1);return v*v*(3-2*v)};
function create(F){let q=null,T,a,b,u,eye=null,out=[1,0];const MINR=.15;
 const loc=i=>[T.X[i],T.Y[i],T.Z[i]],rot=p=>{const c=cos(q.a),s=sin(q.a);return [p[0]*c+p[2]*s,p[1],-p[0]*s+p[2]*c]},wp=i=>{const p=rot(loc(i));return [q.x+p[0]*q.s,q.z+p[1]*q.s,-q.y+p[2]*q.s]};
 const nb=i=>{const o=[];if(T.P[i]>=0&&T.Y[T.P[i]]>.4)o.push(T.P[i]);for(const c of T.ch[i])if(T.rad[c]*q.s>MINR&&T.Y[c]>.4)o.push(c);return o};
 const dir=(i,j)=>{const A=wp(i),B=wp(j),d=[B[0]-A[0],B[1]-A[1],B[2]-A[2]],l=hypot(...d)||1;return [d[0]/l,d[1]/l,d[2]/l,l]};
 const score=(d,f,k)=>k>0?d[0]*f.x+d[1]*f.y+d[2]*f.z+(f.y>-.45?.45*d[1]:0):-(d[0]*f.x+d[1]*f.y+d[2]*f.z)*.6-.75*d[1];
 return {get on(){return !!q},get tree(){return q},
 find(x,y,reach=5.5){let m=null,md=reach;for(const t of F.nearby(x,y,14)){if(!t.k.ready||t.k.H*t.s<22||t.k.sp=='log')continue;const d=hypot(t.x-x,t.y-y)-t.k.s.tr*t.s;if(d<md){md=d;m=t;}}return m},
 start(t,x,y,z){q=t;T=t.k.tree;let m=0,md=1e9;for(const i of T.C[0].n){const d=abs(T.Y[i]*t.s-4.5);if(d<md){md=d;m=i;}}a=m;b=-1;u=0;eye=[x,z,-y];},
 stop(){q=null;},
 step(dt,inp,t){const f=inp.look,k=inp.fwd;if(k){let go=dt*(inp.fast?9:5)*abs(k),guard=0;while(go>0&&guard++<30){if(b<0){let bs=.12,bn=-1;for(const n of nb(a)){const s=score(dir(a,n),f,k);if(s>bs){bs=s;bn=n;}}if(bn<0)break;b=bn;u=0;}
   const d=dir(a,b),L=d[3],s=score(d,f,k)>=score([-d[0],-d[1],-d[2]],f,k)?1:-1,m=min(go,s>0?L-u:u);u+=s*m;go-=m+1e-4;if(u>=L-1e-3){a=b;b=-1;u=0;}else if(u<=1e-3&&s<0){b=-1;u=0;}}}
  const A=wp(a),B=b>=0?wp(b):A,d=b>=0?dir(a,b):nb(a).length?dir(a,nb(a)[0]):[0,1,0,1],w=b>=0?u/d[3]:0,R=(T.rad[a]*(1-w)+(b>=0?T.rad[b]:T.rad[a])*w)*q.s,p=[0,1,2].map(i=>A[i]+(B[i]-A[i])*w),up=sst(.45,.8,abs(d[1]));
  // against the trunk you face the bark; out on a limb you crouch on top of it
  const fl=hypot(f.x,f.z)||1;let ox=-f.x/fl,oz=-f.z/fl;const m=1-exp(-dt*2.2);out[0]+=(ox-out[0])*m;out[1]+=(oz-out[1])*m;const ol=hypot(...out)||1,side=(R*1.25+1.15)*up;
  const S1=rot(F.swayAt(q,a,t)),S2=b>=0?rot(F.swayAt(q,b,t)):S1,e=[p[0]+out[0]/ol*side,p[1]+up*1.0+(1-up)*(R+3.4),p[2]+out[1]/ol*side],g=1-exp(-dt*7);for(let i=0;i<3;i++)eye[i]+=(e[i]-eye[i])*g;
  return {eye:eye.map((v,i)=>v+S1[i]*(1-w)+S2[i]*w),limb:up<.5,height:p[1]-q.z,radius:R}}}}
root.CLIMB={create};})(typeof window!='undefined'?window:globalThis);

/* ============ Trees, joined to the land ===================================================================================== */
// The living forest on the shared land. Same planting rules, trees, wind and climbing as the du Sable page.
// mountTrees(scene, land, camera, { keepOut }) -> { update(dt, time), replant(), nearby(x, y, r), climb, ready, group, forest }
// It works at once: trees appear as they finish growing (a few seconds). It takes light, haze and tone from land.gpu, and shadows from the sun light in the scene.


async function mountTrees(scene, land, camera, options = {}) {
  const group = new THREE.Group(); group.name = 'trees'; scene.add(group);
  const { hazePars, uniforms } = land.gpu, level = land.quality ?? 1;
  // planting reads the land often and close together, so nearby answers are shared
  const S = {}, seen = new Map();
  // woods of 1837-42 from the federal land survey (forest/woods.png, on the land's 40 ft world grid): R tree cover, B how far to trust it
  let woods = null; if (!land.surveyed) try { const b = await createImageBitmap(await (await fetch(mapFile('woods.png'))).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = document.createElement('canvas'); c.width = b.width; c.height = b.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); const d = g.getImageData(0, 0, b.width, b.height).data, w = b.width, h = b.height; woods = { w, h, cover: new Uint8Array(w * h), known: new Uint8Array(w * h) }; for (let i = 0; i < w * h; i++) { woods.cover[i] = d[i * 4]; woods.known[i] = d[i * 4 + 2]; } } catch (e) { console.warn('woods.png missing: trees follow the land only', e); }
  const survey = (x, y, s) => { if (!woods) return; const { w, h } = woods, u = (x + 60000) / 40 - 0.5, v = (56000 - y) / 40 - 0.5; if (u < 0 || v < 0 || u >= w - 1 || v >= h - 1) return; const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * w + i, f = A => ((A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + w] * (1 - a) + A[k + w + 1] * a) * b) / 255; s.wood = f(woods.cover); s.known = f(woods.known); }, grew = (x, y, s) => { survey(x, y, s); const w = land.woods?.(x, y, land.time?.at ?? land.year); if (w) { s.wood = w.wood; s.known = w.known; } };      // land.woods: where other records say more than the survey does
  const site = (x, y, coarse) => {
    const step = coarse ? 32 : 6, i = Math.round(x / step), j = Math.round(y / step), key = coarse ? 0 : i * 4194304 + j;
    let s = coarse ? null : seen.get(key); if (s) return s;
    const o = land.sample(i * step, j * step, coarse ? 32 : 8, S);
    s = { wet: o.wet, sand: o.sand, shelter: Math.max(o.shelter, (o.deep || 0) * 0.9), d: o.d, half: o.half, lake: o.lake, man: o.man, cut: o.cut, h: o.h, slope: Math.hypot(o.gx, o.gy) }; grew(x, y, s); if (s.slope > 0.42 && Math.sin(x * 0.31) + Math.sin(y * 0.27 + x * 0.09) < 1.1) s.d = -1;      // raw slumping bluff: almost nothing holds on
   
    if (!coarse) { if (seen.size > 60000) seen.clear(); seen.set(key, s); } return s;
  };
  // land.canopy(x, y) and land.trunks(x, y, r) are there once this resolves, before any tree is drawn
  let told; land.treesPlanted = new Promise(ok => { told = ok; });
  const api = { shade: 0, /* 0..1, how much crown is overhead: open the exposure with it */ group, forest: null, climb: null, nearby: () => [], replant() {}, stats: {}, ready: null,
    update(dt, time) { const F = api.forest; if (!F) return; const w = options.sky?.env?.wind || land.wind && { x: land.wind.x * 3.28, y: -land.wind.y * 3.28 }; F.blow(w ? w.x : 9, w ? w.y : -4, dt); F.update(camera, time, { ms: window.__land?.hold ? Infinity : 4 });
      let c = 0; const x = camera.position.x, y = -camera.position.z; for (const q of F.nearby(x, y, 45)) if (q.k.H > 30 && q.z + q.k.H * q.s > camera.position.y + 12) c += 1 - Math.hypot(q.x - x, q.y - y) / 45; api.shade += (Math.min(1, c / 1.6) * (api.fast ? 0.35 : 1) - api.shade) * Math.min(1, dt * 1.2); } };
  // the renderer is not handed over, so take it from the first frame
  const renderer = options.renderer || land.renderer ? Promise.resolve(options.renderer || land.renderer) : new Promise(ok => { const old = scene.onBeforeRender; scene.onBeforeRender = function (r, ...a) { scene.onBeforeRender = old; old.call(this, r, ...a); ok(r); }; });
  // fast level: picture level 0, or a built-in graphics chip unless the best picture was asked for
  const fast = options.fast ?? (level === 0 || (level < 2 && window.FOREST.weak()));
  let sun = null; scene.traverse(o => { if (o.isDirectionalLight) sun ??= o; });
  window.LIGHT.init(THREE).WN.value.set(0.932, -0.361, 0.55, 0);
  const F = window.FOREST.create(THREE, renderer, { height: land.height, site, year: land.time?.at ?? land.year ?? 1800, keepOut: (x, y) => (land.keepOut || options.keepOut)?.(x, y) || false, cleared: (x, y, y1) => land.cleared?.(x, y, y1) || 0, grubbed: (x, y, y1) => land.grubbed?.(x, y, y1) || false, extra: options.extra, samples: options.samples ?? (level ? 4 : 2), tiny: matchMedia('(pointer:coarse)').matches, env: { haze: hazePars, uniforms, sun },
    farLand: options.farLand, ...(fast ? { lite: true, budget: options.budget || 170000, radius: 1700 } : { budget: options.budget || 0, radius: 3400, ss: 2, near: level > 1 ? 2.4 : 2.0, mid: level > 1 ? 6.6 : 5.4, shadowRadius: 170, beams: false }) });
  { const c = F.change; F.change = o => { seen.clear(); return c(o); }; }      // the land has changed: what was asked about it is out of date
  Object.assign(api, { forest: F, climb: window.CLIMB.create(F), nearby: F.nearby, stats: F.stats, ready: F.ready, fast, setBudget: F.setBudget, replant() { seen.clear(); F.replant(); } }); group.add(F.group);
  land.canopy = F.canopy; land.trunks = F.trunks; land.forest = F; told();
  return api;
}

export { mountTrees };
