// Sun, moon, clouds, weather, rain and snow, shade and sunbeams.
// Sections (search for the name): Sky drawing | Clouds | Where the sun and moon stand | Sun, moon and stars | Sky | Climate of Chicago | Weather | Rain, snow and lightning | Shade | Sunbeams | Sky, joined to the land | Shade, joined to the game

import * as THREE from 'three';
import { mapFile, textureFile } from './files.js';

/* ============ Sky drawing =================================================================================================== */
// Shared GLSL. Lengths in kilometres, y = height above the lake, xz = three.js x and z. The Earth's curve is carried as a height offset.
const VERT = 'out vec2 vUv; void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy, 0., 1.); }';

const ATMO = /* glsl */`
precision highp float; precision highp sampler2D; precision highp sampler3D;
#define PI 3.14159265
#define RG 6371.
#define RT 6471.
#define SKYGAIN 1.8
#define NIGHTSKY vec3(.62,.50,.36)
uniform float uHaze;
const vec3 RAY = vec3(5.802e-3, 13.558e-3, 33.1e-3), OZ = vec3(.65e-3, 1.881e-3, .085e-3);
void air(float h, out vec3 ray, out float mie, out vec3 ext){
  float r = exp(-h/8.), m = exp(-h/1.25)*uHaze;
  ray = RAY*r; mie = 3.996e-3*m;
  ext = ray + 4.44e-3*m + OZ*max(0., 1.-abs(h-25.)/15.);
}
float phR(float c){ return .0596831*(1.+c*c); }
float hg(float c, float g){ float g2=g*g; return .0795775*(1.-g2)/pow(max(1.+g2-2.*g*c,1e-4),1.5); }
float phM(float c){ return mix(hg(c,.76), hg(c,.90), .30); }
// transmittance to space, Bruneton mapping
vec2 trUV(float h, float mu){
  h=clamp(h,0.,99.9); float r=RG+h, H=sqrt(RT*RT-RG*RG), rho=sqrt(max(r*r-RG*RG,0.));
  float d=max(0.,-r*mu+sqrt(max(r*r*(mu*mu-1.)+RT*RT,0.)));
  float a=RT-r, b=rho+H; return vec2((d-a)/(b-a), rho/H);
}
`;
const TRANS_READ = /* glsl */`
uniform sampler2D tTrans, tMS;
vec3 transTo(float h, float mu){
  h=max(h,0.); float hz=-sqrt(max(1.-(RG/(RG+h))*(RG/(RG+h)),0.));
  // the disc (half a degree, widened a little by refraction) going under the horizon
  float vis=smoothstep(hz-.0062,hz+.0062,mu);
  return vis<=0.? vec3(0.) : textureLod(tTrans,trUV(h,max(mu,hz+.0005)),0.).rgb*vis;
}
vec3 msAt(float h, float mu){ return textureLod(tMS,vec2(mu*.5+.5,clamp(h/100.,0.,1.))*(31./32.)+.5/32.,0.).rgb*1.35; }
`;
const TRANS_FRAG = ATMO + /* glsl */`
in vec2 vUv; out vec4 O;
void main(){
  float H=sqrt(RT*RT-RG*RG), rho=H*vUv.y, r=sqrt(rho*rho+RG*RG), a=RT-r, b=rho+H, d=a+vUv.x*(b-a);
  float mu=d<=0.?1.:(H*H-rho*rho-d*d)/(2.*r*d); mu=clamp(mu,-1.,1.);
  vec3 od=vec3(0.), ray, e; float m; const int N=48;
  for(int i=0;i<N;i++){ float t=d*(float(i)+.5)/float(N); float h=sqrt(r*r+t*t+2.*r*mu*t)-RG; air(h,ray,m,e); od+=e*d/float(N); }
  O=vec4(exp(-od),1.);
}`;
const MS_FRAG = ATMO + 'uniform sampler2D tTrans;' + /* glsl */`
in vec2 vUv; out vec4 O;
void main(){
  vec2 q=clamp((vUv-.5/32.)*(32./31.),0.,1.); float muS=q.x*2.-1., h0=max(q.y*100.,.01), r0=RG+h0; vec3 S=vec3(sqrt(max(1.-muS*muS,0.)),muS,0.);
  vec3 L=vec3(0.), F=vec3(0.);
  for(int k=0;k<64;k++){
    float a=(float(k)+.5)/64., ph=float(k)*2.399963, c=1.-2.*a, s=sqrt(1.-c*c); vec3 d=vec3(s*cos(ph),c,s*sin(ph));
    float disc=r0*r0*(c*c-1.)+RG*RG; bool g=c<0.&&disc>0.; float tm=g? -r0*c-sqrt(disc) : -r0*c+sqrt(r0*r0*(c*c-1.)+RT*RT);
    vec3 T=vec3(1.);
    for(int i=0;i<20;i++){ float t=tm*(float(i)+.5)/20., dt=tm/20.; vec3 p=vec3(0.,r0,0.)+d*t; float r=length(p), h=r-RG; vec3 ray,e; float m; air(h,ray,m,e);
      vec3 st=exp(-e*dt), sc=ray+m; vec3 in1=(1.-st)/max(e,1e-7); float ms=dot(p,S)/r; float hz=-sqrt(max(1.-RG*RG/(r*r),0.));
      vec3 tr=ms>hz? textureLod(tTrans,trUV(h,ms),0.).rgb:vec3(0.); L+=T*sc*tr*in1*.0795775; F+=T*sc*in1; T*=st; }
    if(g){ vec3 p=vec3(0.,r0,0.)+d*tm; float ms=dot(p,S)/length(p); if(ms>0.) L+=T*textureLod(tTrans,trUV(0.,ms),0.).rgb*ms*.12/PI; }
  }
  L/=64.; F/=64.; O=vec4(L/(1.-F),1.);
}`;
// one row per elevation (dense at the horizon), one column per azimuth; sun and moon together
const SKYMAP = /* glsl */`
vec2 skyUV(vec3 d, float dip){ float el=asin(clamp(d.y,-1.,1.))+dip; float v=.5+.5*sign(el)*sqrt(min(abs(el)/(PI*.5),1.)); return vec2(atan(d.z,d.x)/(2.*PI)+.5, v); }
vec3 skyDir(vec2 uv, float dip){ float s=uv.y*2.-1.; float el=sign(s)*s*s*PI*.5-dip; float a=(uv.x-.5)*2.*PI; return vec3(cos(a)*cos(el),sin(el),sin(a)*cos(el)); }
`;
const SKY_FRAG = ATMO + TRANS_READ + SKYMAP + /* glsl */`
in vec2 vUv; out vec4 O; uniform float uAlt, uDip; uniform vec3 uSun, uMoon, uSunE, uMoonE, uGlowAmb; uniform sampler2D tTown; uniform float uTown;
vec3 town(vec3 d){ return uTown>0.?textureLod(tTown,vec2(atan(d.z,d.x)/(2.*PI)+.5,sqrt(max(asin(clamp(d.y,-1.,1.)),0.)/(PI*.5))),0.).rgb*uTown:vec3(0.); }      // js/night.js works it out for the place where the eye is
void main(){
  vec3 d=skyDir(vUv,uDip); float r0=RG+max(uAlt,.002), c=d.y; float disc=r0*r0*(c*c-1.)+RG*RG; bool g=c<0.&&disc>0.;
  float tm=g? -r0*c-sqrt(disc) : -r0*c+sqrt(r0*r0*(c*c-1.)+RT*RT);
  vec3 T=vec3(1.),L=vec3(0.); float cs=dot(d,uSun), cm=dot(d,uMoon); float rs=phR(cs), ms=phM(cs), rm=phR(cm), mm=phM(cm);
  const int N=36; float pt=0.;
  for(int i=0;i<N;i++){ float u=(float(i)+1.)/float(N), t1=tm*u*u, t=mix(pt,t1,.5), dt=t1-pt; pt=t1; vec3 p=vec3(0.,r0,0.)+d*t; float r=length(p),h=r-RG; vec3 ray,e; float m; air(h,ray,m,e);
    float a=dot(p,uSun)/r, b=dot(p,uMoon)/r; vec3 st=exp(-e*dt);
    vec3 S=uSunE*((ray*rs+m*ms)*transTo(h,a)+(ray+m)*msAt(h,a)) + uMoonE*NIGHTSKY*((ray*rm+m*mm)*transTo(h,b)+(ray+m)*msAt(h,b)) + (ray+m)*uGlowAmb*exp(-h/3.);
    L+=T*S*(1.-st)/max(e,1e-7); T*=st; }
  O=vec4(L*SKYGAIN+(g?vec3(0.):town(d)),g?0.:1.);
}`;

const NOISE = /* glsl */`
uvec3 pcg(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 h33(ivec3 p){ return vec3(pcg(uvec3(p+4096)))/4294967295.; }
float worley(vec3 p, int n){ p*=float(n); ivec3 i=ivec3(floor(p)); vec3 f=fract(p); float d=1e9;
  for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec3 g=ivec3(x,y,z); vec3 o=h33(((i+g)%n+n)%n+n*37); vec3 v=vec3(g)+o-f; d=min(d,dot(v,v)); } return 1.-min(sqrt(d),1.); }
float perlin(vec3 p, int n){ p*=float(n); ivec3 i=ivec3(floor(p)); vec3 f=fract(p), u=f*f*f*(f*(f*6.-15.)+10.); float r[8];
  for(int k=0;k<8;k++){ ivec3 g=ivec3(k&1,(k>>1)&1,k>>2); vec3 q=h33(((i+g)%n+n)%n+n*91)*2.-1.; r[k]=dot(normalize(q+1e-5),f-vec3(g)); }
  return mix(mix(mix(r[0],r[1],u.x),mix(r[2],r[3],u.x),u.y),mix(mix(r[4],r[5],u.x),mix(r[6],r[7],u.x),u.y),u.z); }
float pfbm(vec3 p, int n, int o){ float a=1.,s=0.,w=0.; for(int i=0;i<o;i++){ s+=a*perlin(p,n); w+=a; a*=.5; n*=2; } return s/w; }
`;
// 3D: rounded billows at three sizes, and a soft low one
const VOL_FRAG = 'precision highp float; precision highp int; in vec2 vUv; out vec4 O; uniform float uZ;' + NOISE + /* glsl */`
void main(){ vec3 p=vec3(vUv,uZ);
  vec3 w=p+vec3(perlin(p+.13,5),perlin(p+.47,5),perlin(p+.81,5))*.035;
  float a=worley(w,5), b=worley(w+.31,11), c=worley(w+.67,23), l=pfbm(p,3,4)*.9+.5;
  O=vec4(clamp(l*.65+a*.35,0.,1.), a, b, c); }`;
// 2D, tiling: where clouds stand (R), slow relief (G), cells and ripples for mackerel sky (B), combed ice streaks (A)
const MAP_FRAG = 'precision highp float; precision highp int; in vec2 vUv; out vec4 O;' + NOISE + /* glsl */`
float eq(float x, float s){ x/=s; return .5+.5*sign(x)*sqrt(max(1.-exp(-x*x*(1.2732+.147*x*x)/(1.+.147*x*x)),0.)); }  // bell curve to even spread
void main(){ vec3 p=vec3(vUv,.37), q=vec3(vUv,.71);
  vec3 w=p+vec3(pfbm(p+.2,8,3),pfbm(p+.6,8,3),0.)*.030;
  float cell=worley(vec3(w.xy,.5),13)*.55+worley(vec3(w.xy+.3,.5),27)*.30+worley(vec3(w.xy+.7,.5),53)*.15;
  float n=pfbm(p,6,5)*1.55+(cell-.52)*1.25;
  float big=pfbm(q,3,4);
  vec3 v=vec3(vUv,.13)+vec3(pfbm(p+.9,5,3),pfbm(p+.4,5,3),0.)*.05;
  float ac=worley(vec3(v.xy,.5),44)*.62+worley(vec3(v.xy+.4,.5),90)*.38; float pat=pfbm(q+.33,5,4);
  float roll=.5+.5*sin((v.x*88.+v.y*31.+pat*2.6+pfbm(p+.11,9,3)*2.2)*6.2831853);     // whole numbers of waves, so it tiles
  float mac=mix(ac,ac*(.55+.62*roll),smoothstep(-.10,.25,pfbm(q+.77,4,2)));
  vec3 s=vec3(vUv,.57); s.xy+=vec2(pfbm(q+.15,3,4),pfbm(q+.55,3,4))*.11;
  float f=0.,am=1.; for(int i=0;i<5;i++){ float k=float(1<<i); f+=am*perlin(vec3(fract(s.x*k*1.),fract(s.y*k*6.),.11+.17*float(i)),4); am*=.62; }
  O=vec4(eq(n,.36), eq(big,.33), mac, clamp(.5+f*.62+pat*.55,0.,1.)); }`;

/* ============ Clouds ======================================================================================================== */
// The clouds. Every cloud is a rounded solid (distance to its skin in km, positive inside) pushed in and out by billows,
// so empty air is crossed in long strides and only the skin is looked at closely.

const FIELD = /* glsl */`
uniform sampler3D tVol; uniform sampler2D tMap, tStormA, tStormB, tShadow, tGlow;
uniform vec4 uLow, uLow2, uMid, uHigh;            // cover,type,base,top | extinction, tile km, storms?, billow | cover,type,height
uniform vec4 uOff, uOffH; uniform vec3 uStormMap; // drift km: low.xy mid.zw | high.xy churn.z | storm map centre xz, 1/size
uniform vec3 uCam; uniform float uTime, uPix;     // camera in km, radians per pixel
uniform vec3 uKey, uKeyE; uniform vec4 uShMap; uniform vec3 uShDir;
float sat(float x){ return clamp(x,0.,1.); }
const mat3 TURN=mat3(.80,.36,-.48,-.60,.48,-.64,0.,.80,.60);
int gMode=0;                                      // 0 everything, 1 the low layer only, 2 thunderheads only
struct Skin { float f, amp, big, edge, up; };     // skin distance, billow size, storm billow size, softness, 0 base..1 top
Skin coarse(vec3 P, float lod){
  Skin s; float h=P.y; s.f=-max(max(h-(uLow.w+(uLow.w-uLow.z)*.6+uLow2.w),uLow.z-.15-h),uLow.x>.004?.1:9.)-uLow2.w*1.35; if(gMode>1) s.f=-30.; s.amp=uLow2.w; s.big=0.; s.up=0.; float ty=uLow.y; s.edge=mix(.15,.045,smoothstep(.1,.6,ty));
  vec4 A=vec4(99.),B=vec4(0.,1.,0.,0.); vec2 sv=(P.xz-uStormMap.xy)*uStormMap.z+.5;
  bool st=gMode!=1&&uLow2.z>0.&&all(lessThan(abs(sv-.5),vec2(.5)));
  if(uLow2.z>-.5&&all(lessThan(abs(sv-.5),vec2(.5)))) B=textureLod(tStormB,sv,0.);
  float cov=uLow.x*B.y;
  float th0=uLow.w-uLow.z;
  if(gMode<2 && cov>.004 && h<uLow.w+th0*.6+uLow2.w && h>uLow.z-.15){
    vec4 m=textureLod(tMap,(P.xz-uOff.xy)/uLow2.y,max(lod-1.,0.));
    float c0=1.-cov, cu=smoothstep(.2,.75,ty);
    float tower=smoothstep(.55,1.,ty)*smoothstep(.80,.97,m.g)*.55;
    float core=sat((m.r-c0)/mix(.62,.40,cu));
    float th=th0*(mix(.80,.42,cu)+mix(.12,.22,cu)*m.g+mix(.08,.36,cu)*core+tower);
    float hf=(h-uLow.z)/th; s.up=sat(hf);
    float cut=c0+mix(.03,.42,cu)*min(cov,.6)*hf*abs(hf);
    float lat=(m.r-cut)*uLow2.y*.082;
    float top=uLow.z+th*mix(1.,sqrt(core),cu*.8)-h;
    s.f=min(min(lat,top),(h-uLow.z)+.015);
    s.amp*=mix(.30,1.,smoothstep(.0,.22,h-uLow.z));
  }
  if(st){
    A=textureLod(tStormA,sv,0.);
    s.f=max(s.f,-max(min(A.x,A.y)*.8,0.)-.6);
    if(A.x<9.||A.y<5.){ float hs=h/A.z, r=A.w;
      float d=A.x+r*((.10+.24*B.z)*smoothstep(.08,.55,hs)-.20*smoothstep(.62,.88,hs));
      float cq=sat((A.x+r)/r); float cap=A.z*(1.04-mix(.50,.20,B.z)*cq*cq)-h; float bs=max(uLow.z,.5)-.10;
      float tr=min(min(-d,cap),(h-bs)+.02);
      float half_=A.z*.085*sqrt(sat(-A.y/(1.9*r)))*B.z; float an=min(-A.y*.35,half_-abs(h-A.z*(.875+.02*sat(-A.y/r)))*mix(1.,1.5,step(A.z*.88,h)));
      if(B.z<.05) an=-9.;
      float k=max(tr,an); if(k>s.f){ s.f=k; s.up=sat(hs); s.big=an>tr? .42 : 1.05*smoothstep(0.,.8,h-bs); s.amp=an>tr? .10:.20; s.edge=an>tr? .55:.075; }
      }
  }
  return s;
}
float fine(vec3 P, float t, inout Skin s, float lod, bool close, out float bil){
  bil=.5; float f=s.f; vec3 q=TURN*vec3(P.x-uOff.x,P.y-uOffH.z,P.z-uOff.y);
  if(s.big>0.){ vec4 b=textureLod(tVol,q/15.,max(lod-2.2,0.)); float w=b.g*.58+b.b*.30+b.a*.12; f+=s.big*(w-.52)*2.3; bil=w; }
  vec4 m=textureLod(tVol,q/3.7,lod); float w=m.g*.48+m.b*.33+m.a*.19; f+=s.amp*(w-.54)*2.9+s.amp*(m.r-.5)*.7; bil=mix(bil,w,s.big>0.?.45:1.);
  if(close&&t<9.){ vec4 k=textureLod(tVol,q.yzx/.71,max(log2(t*uPix*180.),0.)); float fa=smoothstep(9.,3.,t); f+=fa*.13*((k.g*.5+k.b*.32+k.a*.18)-.5)*smoothstep(-.12,.02,f)*smoothstep(.35,.0,f); }
  return f;
}
// how much of the light reaches a point past whatever cloud stands further along the beam
float beam(vec3 P){ float ow=mix(1.,uShMap.w,sat((uLow.w+.05-P.y)/max(uLow.w-uLow.z,.05))); vec2 g=P.xz-uShDir.xz/uShDir.y*P.y; vec2 uv=(g-uShMap.xy)*uShMap.z+.5; vec2 e=abs(uv-.5); if(max(e.x,e.y)>.499) return ow;
  float o=0.; vec2 l=normalize(uShDir.xz+1e-5)*uShMap.z*.55; for(int i=-1;i<=1;i++){ vec4 s=textureLod(tShadow,uv+l*float(i),0.); o+=pow(max(s.r,1e-6),sat((s.g-P.y)/max(s.g-s.b,.02))); }
  return mix(o/3.,ow,smoothstep(.42,.499,max(e.x,e.y))); }
`;

const STORM_FRAG = /* glsl */`
precision highp float; precision highp sampler2D; in vec2 vUv; layout(location=0) out vec4 A; layout(location=1) out vec4 B; uniform sampler2D tMap;
uniform vec4 uCell[8]; uniform vec4 uCell2[8]; uniform int uCells; uniform vec3 uStormMap; uniform vec2 uAloft; uniform vec4 uSpat, uSpat2;
void main(){ vec2 p=(vUv-.5)/uStormMap.z+uStormMap.xy; A=vec4(99.,99.,1.,1.); B=vec4(0.,1.,0.,0.); vec2 w=normalize(uAloft+1e-4);
  for(int i=0;i<uCells;i++){ vec4 c=uCell[i], e=uCell2[i]; vec2 d=p-c.xy; float r=c.z; vec4 nz=textureLod(tMap,(d+e.w*13.)/(r*9.),2.); float D=length(d)-r*(.72+.5*nz.r);
    // two shoulders make the trunk uneven
    vec2 s=vec2(cos(e.w*37.),sin(e.w*37.))*r*.8; D=min(D,length(d-s)-r*.62); D=min(D,length(d+s.yx*vec2(1.,-1.)*.9)-r*.55);
    vec2 q=d-w*r*1.9; float al=dot(q,w), ac=dot(q,vec2(-w.y,w.x)); float fb=textureLod(tMap,vec2(ac/(r*3.)+e.w,al/(r*26.)),1.).r; float an=length(vec2(al/1.75,ac))-r*(1.65+.9*nz.g+.75*fb)*e.x;
    if(D<A.x){ A.x=D; A.z=c.w; A.w=r; B.z=e.x; B.w=e.z; } A.y=min(A.y,an);
    B.x=max(B.x,e.y*smoothstep(r*.35,-r*.5,D)); }
  // clear strip by the lake, clear west, and a front: x east
  float east=(p.x-uSpat.x); B.y*=1.-uSpat.y*smoothstep(-3.,3.,east-uSpat.z); 
  B.y*=1.-uSpat.w*smoothstep(-18.,-75.,p.x-uSpat2.x);
  B.y*=mix(1.,smoothstep(.30,.62,.5+.5*sin(dot(p,vec2(.72,.69))*.95+sin(dot(p,vec2(-.69,.72))*.11)*1.7)),uSpat2.y);
}`;

const SHADOW_FRAG = ATMO + FIELD + /* glsl */`
in vec2 vUv; out vec4 O; uniform float uShTop, uShBot;
void main(){ vec2 g=(vUv-.5)/uShMap.z+uShMap.xy; const int N=34; float tau=0., a=0., b=0.; vec2 sl=uShDir.xz/uShDir.y; float dh=(uShTop-uShBot)/float(N), ds=dh/uShDir.y; float w0=0.;
  float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
  for(int i=0;i<N;i++){ float h=uShTop-(float(i)+j)*dh; vec3 P=vec3(g.x+sl.x*h,h,g.y+sl.y*h); Skin s=coarse(P,2.5); float am=s.amp+s.big; if(s.f<-am) continue; float bl; float f=fine(P,99.,s,2.5,false,bl);
    float d=sat(f/s.edge); if(d>0.){ float q=d*ds*uLow2.x*.42; tau+=q; a+=q*h; b+=q*h*h; } }
  if(tau>0.){ float m0=a/tau, sd=sqrt(max(b/tau-m0*m0,0.))*1.6+dh*.6; a=m0+sd; b=m0-sd; }
  float m=textureLod(tMap,((g+sl*uMid.z)-uOff.zw)/24.,3.).b; tau+=uMid.x*mix(1.1,1.6*m,uMid.y);
  if(a<=0.&&tau>0.) { a=uMid.z; b=uMid.z-.3; }
  O=vec4(exp(-min(tau,13.)),a,b,1.); }`;

const FROX_FRAG = ATMO + TRANS_READ + FIELD + /* glsl */`
in vec2 vUv; layout(location=0) out vec4 A; layout(location=1) out vec4 B;
uniform mat4 uInvP; uniform mat3 uCamR; uniform vec3 uFrox, uSun, uMoon, uSunE, uMoonE, uGlowAmb, uAmbFog; uniform vec2 uFog; uniform vec4 uSmoke; uniform vec2 uTownAt; uniform float uFrame, uKeyMoon, uFar, uSteps, uWetAir;
void main(){ float x=vUv.x*uFrox.z; float k=floor(x); vec2 uv=vec2(fract(x),vUv.y); float T1=uFar*pow((k+1.)/uFrox.z,2.);
  vec4 v=uInvP*vec4(uv*2.-1.,1.,1.); vec3 d=normalize(uCamR*(v.xyz/v.w)); float cs=dot(d,uSun),cm=dot(d,uMoon); float ps=phM(cs),pm=phM(cm),rs=phR(cs),rm=phR(cm);
  float gs=mix(hg(cs,.80),.0796,.45), gm=mix(hg(cm,.80),.0796,.45);
  if(d.y<0.){ float a=dot(d.xz,d.xz)/(2.*RG), q=d.y*d.y-4.*a*max(uCam.y,.0005); if(q>0.) T1=min(T1,max((-d.y-sqrt(q))/(2.*a),.01)); }
  int N=int(max(6.,uSteps*(k+1.)/uFrox.z)); float j=.5;
  vec3 T=vec3(1.),L=vec3(0.),D=vec3(0.); float fT=1.,pt=0.;
  for(int i=0;i<N;i++){ float u=(float(i)+1.)/float(N), t1=T1*u*u, dt=t1-pt, t=pt+dt*j; pt=t1; vec3 p=uCam+d*t; float h=max(p.y+t*t*dot(d.xz,d.xz)/(2.*RG),0.); p.y=h; vec3 ray,e; float m; air(h,ray,m,e);
    float fg=uFog.x*exp(-max(h-uFog.y*.6,0.)/max(uFog.y*.28,.01))+uWetAir*.10*smoothstep(uLow.z+.3,uLow.z-.2,h);
    { vec2 w=(p.xz-uTownAt)/uSmoke.w; fg+=(uSmoke.x+uSmoke.y*exp(-dot(w,w)))*exp(-h/uSmoke.z); }      // dust and damp over the country, coal smoke over the town
    vec3 up=normalize(vec3(p.x-uCam.x,RG,p.z-uCam.z)); float a=dot(up,uSun),b=dot(up,uMoon); float S=beam(p);
    vec3 ts=uSunE*transTo(h,a), tm=uMoonE*NIGHTSKY*transTo(h,b); float ss=mix(S,1.,uKeyMoon), sm=mix(1.,S,uKeyMoon);
    float dim=mix(1.,.35,(1.-uShMap.w)*smoothstep(uLow.z+.2,uLow.z-.2,h));
    vec3 dS=ts*(ray*rs+m*ps), dM=tm*(ray*rm+m*pm), ms=(uSunE*msAt(h,a)+uMoonE*NIGHTSKY*msAt(h,b)+uGlowAmb*exp(-h/3.))*(ray+m); dS*=SKYGAIN; dM*=SKYGAIN; ms*=SKYGAIN;
    vec3 full=dS+dM+ms, got; float cv=(1.-dim)/.65; vec3 mg=dot(ms,vec3(.3,.45,.25))*vec3(.95,1.,1.06); got=dS*ss+dM*sm+mix(ms,mg,cv*.85)*dim; vec3 fl=fg*(ts*ss*gs+tm/NIGHTSKY*sm*gm+uAmbFog+uGlowAmb); got+=fl;
    vec3 ex=e+fg; vec3 st=exp(-ex*dt), iv=(1.-st)/max(ex,1e-7); L+=T*got*iv; D+=T*(got-full)*iv; T*=st; fT*=exp(-fg*dt); }
  A=vec4(L,dot(T,vec3(.3,.5,.2))); B=vec4(D,fT); }`;

const FROX_READ = /* glsl */`
uniform sampler2D tFroxA, tFroxB; uniform vec3 uFrox; uniform float uFar;
vec4 frox(sampler2D s, vec2 uv, float t){ float z=sqrt(clamp(t/uFar,0.,1.))*uFrox.z-1.; vec2 q=clamp(uv,.5/uFrox.xy,1.-.5/uFrox.xy);
  float k=floor(max(z,0.)); float k1=min(k+1.,uFrox.z-1.); vec4 a=textureLod(s,vec2((k+q.x)/uFrox.z,q.y),0.), b=textureLod(s,vec2((k1+q.x)/uFrox.z,q.y),0.); vec4 r=mix(a,b,sat01(z-k));
  return z<0.? mix(vec4(0.,0.,0.,1.),a,(z+1.)*(z+1.)) : r; }
`;

const MARCH_FRAG = ATMO + TRANS_READ + FIELD + /* glsl */`
float sat01(float x){ return clamp(x,0.,1.); }
in vec2 vUv; layout(location=0) out vec4 A;
#ifndef PANO
layout(location=1) out vec4 Z;
#endif
uniform sampler2D tDepth; uniform mat4 uInvP; uniform mat3 uCamR; uniform vec3 uAmbUp, uAmbHz, uAmbDn, uHalo; uniform float uFrame, uSteps, uLightN, uReach, uHasDepth, uKeyY; uniform vec2 uJit, uRes;
uniform mat4 uGlowM; uniform vec3 uGlowC; uniform float uThrough; uniform vec4 uLit; uniform float uRain, uWetAir; uniform vec4 uCell[8]; uniform vec4 uCell2[8]; uniform int uCells; uniform vec2 uAloft;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec3 keyAt(vec3 P){ vec3 up=normalize(vec3(P.x-uCam.x,RG,P.z-uCam.z)); return uKeyE*transTo(P.y,dot(up,uKey)); }
vec3 cityGlow(vec3 P){ vec2 u=(uGlowM*vec4(P/3.048e-4,1.)).xy; if(max(abs(u.x-.5),abs(u.y-.5))>.5) return vec3(0.); float g=textureLod(tGlow,u,4.6).a*.75+textureLod(tGlow,u,6.6).a*.25; return uGlowC*g*(.6+2.6*g); }      // brightest over the Loop, weak over the last houses
// Like a hand over a flashlight: what lies under the cloud is not seen, but its light fills the cloud. It widens on its way up (high: distance from the ground, in: way inside the cloud, km)
// and fades slowly with the depth of cloud it has come through, for the drops throw it about more than they swallow it. The power .9 is by eye, after a photograph from an airplane over Atlanta
// (Asteralee, 10 December 2025, Wikimedia Commons): bright patches over the busiest streets, nearly dark cloud between.
vec3 fromBelow(vec3 P,float in1,float od){ vec2 u=(uGlowM*vec4(P/3.048e-4,1.)).xy; if(max(abs(u.x-.5),abs(u.y-.5))>.5) return vec3(0.); float wide=max(.12*P.y+.21*in1,.05)/.0619, l=max(log2(wide)-.6,0.), o=.55*wide/512.; vec3 c=vec3(0.);
  for(int i=0;i<4;i++) c+=textureLod(tGlow,u+o*vec2((i&1)*2-1,(i>>1)*2-1)*(i<2?vec2(1.,.42):vec2(.42,1.)),l).rgb; c*=.25; return uGlowC*c*pow(max(c.r,1e-4)*.125,.9)*uThrough/(1.+.45*od)*mix(vec3(1.),vec3(1.12,.88,.60),clamp(od,0.,1.)); }
float P3(float c, float o){ return mix(hg(c,.86*o),hg(c,-.18*o),.36); }
vec4 sheet(vec3 rd, float t, vec3 P, bool ice){
  float up=P.y>uCam.y?1.:-1.; vec3 loc=normalize(vec3(P.x-uCam.x,RG,P.z-uCam.z)); float mu=dot(loc,uKey), cv=max(abs(dot(rd,loc)),.02); float c=dot(rd,uKey);
  vec2 q=ice? (P.xz-uOffH.xy)/78. : (P.xz-uOff.zw)/24.; float fw=t*uPix/cv*512.; float lod=log2(max(fw/(ice?78.:24.),1.));
  vec4 W=ice? uHigh:uMid; vec2 ld=uKey.xz/max(length(uKey.xz),.05); float dl=ice?.9:.22;
  vec4 m=textureLod(tMap,q,lod), m2=textureLod(tMap,q+ld*dl/(ice?78.:24.),lod+.5), g=textureLod(tMap,q*(ice?.61:.37)+.23,max(lod-1.,0.));
  float tau,rel;
  if(ice){ float z=mix(g.g,g.r,.35); float cm=textureLod(tMap,q*vec2(2.7,3.3)+.41,lod+1.5).a; float wisp=sat01((m.a*.68+cm*.32-.40+(W.x-.5)*.35)*1.55); wisp*=wisp*(1.6)*smoothstep(1.-W.x-.45,1.-W.x+.5,z); float veil=(.45+.55*m.a)*smoothstep(1.-W.x-.35,1.-W.x+.2,g.g);
    float rip=wisp*(.45+.9*textureLod(tMap,q*3.1,lod+1.6).b); float w1=smoothstep(.0,.5,W.y); tau=mix(veil*.55,mix(wisp*1.0,rip,smoothstep(.5,1.,W.y)),w1); rel=(m2.a-m.a)*.55; }
  else { float z=smoothstep(1.-W.x-.22,1.-W.x+.22,mix(g.g,g.r,.4)); float n=smoothstep(0.,1.,(m.b-mix(.58,.16,z))/.50)*z; float n2=smoothstep(0.,1.,(m2.b-mix(.58,.16,z))/.50)*z; float cells=n*4.5; float shf=(2.2+2.4*g.r)*smoothstep(1.-W.x-.3,1.-W.x+.15,g.g)*(.75+.5*textureLod(tMap,q*.8,lod+1.).a); tau=mix(shf,cells,W.y); rel=mix((m2.a-m.a)*.7,(n2-n)*1.15,W.y); }
  float near=smoothstep(.05,1.2,t); tau*=near; if(tau<=.0005) return vec4(0.,0.,0.,1.);
  float a=1.-exp(-tau/mix(cv,1.,.25)); vec3 E=uKeyE*transTo(P.y,mu)*beam(P+uKey*.3);
  float same=smoothstep(-.05,.05,-mu*up);             // lit on the side we look at
  float shade=exp(-max(rel,0.)*2.2)*(1.+max(-rel,0.)*1.3);
  float refl=.21*(1.-exp(-tau*.9))/max(a,.02)*shade, trn=(P3(c,1.)*exp(-tau*.9)+.115*exp(-tau*.28))*mix(1.,shade,.6);
  vec3 L=E*mix(trn,refl+P3(c,.8)*.35,same);
  if(ice){ float an=degrees(acos(clamp(c,-1.,1.))); L=E*(P3(c,.95)*.9+.05)*mix(1.,shade,.5); L+=E*uHalo*(1.-smoothstep(.0,.35,uHigh.y))*(vec3(.10,.085,.075)*smoothstep(21.4,22.2,an)*smoothstep(25.5,22.2,an)); }
  L+=mix(uAmbDn+uAmbHz*.25,uAmbUp,up>0.?.55:.9);
  L+=cityGlow(P)*exp(-P.y*.55)*(up>0.?1.:.25);
  return vec4(L*a,1.-a);
}
void main(){
  #ifdef PANO
  vec2 uv=vUv; float pa=(uv.x-.5)*6.2831853, pe=uv.y*uv.y*1.5707963; vec3 rd=vec3(cos(pe)*cos(pa),sin(pe),cos(pe)*sin(pa));
  #else
  vec2 uv=(floor(gl_FragCoord.xy)+.5+uJit)/uRes; vec4 v=uInvP*vec4(uv*2.-1.,1.,1.); vec3 rd=normalize(uCamR*(v.xyz/v.w));
  #endif
  float tS=1e6; if(uHasDepth>.5){ vec2 o=.25/uRes; float d=0.; for(int i=0;i<4;i++){ d=max(d,textureLod(tDepth,uv+o*vec2((i&1)*2-1,(i>>1)*2-1),0.).r); }
    if(d<1.){ vec4 q=uInvP*vec4(uv*2.-1.,d*2.-1.,1.); if(length(q.xyz/q.w)*3.048e-4<8.) for(int i=0;i<8;i++){ float a=float(i)*.7854; d=max(d,textureLod(tDepth,uv+vec2(cos(a),sin(a))*1.6/uRes,0.).r); } }      // a big dot beside open sky keeps the clouds behind the wall, or the wall's edge gets a rim of blue sky
    if(d<1.){ vec4 q=uInvP*vec4(uv*2.-1.,d*2.-1.,1.); tS=length(q.xyz/q.w)*3.048e-4; } }
  float k=dot(rd.xz,rd.xz)/(2.*RG);                    // height along the ray = cam + rd.y t + k t^2
  float a=max(k,1e-9), dq; float cy=max(uCam.y,.001);
  #define HIT(H) dq=rd.y*rd.y-4.*a*(cy-(H)); float s0=dq>0.?sqrt(dq):0.; 
  float loH=uRain>0.? 0. : max(uLow.z-.06,0.), hiH=uLow.x>.003? uLow.w+(uLow.w-uLow.z)*.55+uLow2.w : 0.; if(uLow2.z>0.) hiH=max(hiH,uLow2.z+.6);
  if(uLow2.z>0.&&uLow.x<=.003) loH=min(loH,.4);
  float t0=0.,t1=0.; bool vol=hiH>0.;
  if(vol){
    float qH=rd.y*rd.y-4.*a*(cy-hiH), qL=rd.y*rd.y-4.*a*(cy-loH);
    if(cy>hiH){ if(rd.y>=0.||qH<=0.) vol=false; else { t0=2.*(cy-hiH)/(-rd.y+sqrt(qH)); t1=qL>0.? 2.*(cy-loH)/(-rd.y+sqrt(qL)) : (-rd.y+sqrt(qH))/(2.*a); } }
    else if(cy<loH){ t0=(-rd.y+sqrt(qL))/(2.*a); if(rd.y>0.) t0=2.*(loH-cy)/(rd.y+sqrt(qL)); t1=rd.y>0.? 2.*(hiH-cy)/(rd.y+sqrt(qH)) : (-rd.y+sqrt(qH))/(2.*a);
      float gq=rd.y*rd.y-4.*a*cy; if(rd.y<0.&&gq>0.) vol=false; }
    else { t0=0.; t1=rd.y>0.? 2.*(hiH-cy)/(rd.y+sqrt(qH)) : (qL>0.? 2.*max(cy-loH,0.)/(-rd.y+sqrt(qL)) : (-rd.y+sqrt(qH))/(2.*a)); }
  }
  float t1x=t1; t1=min(t1,min(tS,uReach)); 
  vec3 L=vec3(0.); float T=1., zs=0., zw=0.; float c=dot(rd,uKey);
  float ph0=P3(c,1.),ph1=P3(c,.55),ph2=P3(c,.25);
  float fr=fract(ign(gl_FragCoord.xy)+uFrame*.61803399);
  if(vol&&t0<t1){
    float t=t0, pw=log2(max(uPix,1e-5)*128.);
    float mn=.028+t0*.0035; t+=mn*fr*2.; int N=int(uSteps); float hit=0.; float prevF=-1.;
    // stretches of the ray that can meet a far thunderhead; those get steps of their own
    float s0=1e6,s1=0.; const float NEAR=22.; if(uLow2.z>0.){ float hl=max(length(rd.xz),1e-4); vec2 hd=rd.xz/hl, w=normalize(uAloft+1e-4);
      for(int i=0;i<uCells;i++){ vec4 c=uCell[i]; float big=max(uCell2[i].x,.05); vec2 o=c.xy+w*c.z*1.9*step(.06,big)-uCam.xz; float R=c.z*mix(1.8,5.6,smoothstep(.03,.6,big)); float al=dot(o,hd), q=R*R-(dot(o,o)-al*al); if(q<=0.) continue; q=sqrt(q); if(al+q<NEAR) continue; s0=min(s0,max(al-q,NEAR)/hl); s1=max(s1,(al+q)/hl); }
      s0=max(s0,t0); s1=min(s1,min(tS,min(t1x,230.))); }
    int N2=s0<s1? N+int(max(uSteps*.6,50.)):N; int far2=0; float fN=0.; if(uCells==0) gMode=1;
    for(int i=0;i<N2;i++){
      if(T<.012) break;
      if(far2==0&&(t>t1||i>=N)){ if(s0>=s1) break; far2=1; gMode=2; t=s0+fr*(.2+s0*.004); fN=float(i); }
      if(far2==1&&t>s1) break; if(far2==0&&uCells>0) gMode=t<NEAR?0:1;
      vec3 P=uCam+rd*t; P.y=cy+rd.y*t+k*t*t; float lod=clamp(pw+log2(t/3.7+1e-4),0.,5.);
      Skin s=coarse(P,lod); float am=s.amp*1.25+s.big*1.15; float ii=float(i)-fN; float grow=1.+ii*ii*.00035*(96./uSteps)*(96./uSteps);
      float fi=ii/(far2==1?max(uSteps,60.):uSteps); float st=(.030+t*(.010+.075*fi*fi))*grow; if(far2==1) st=.10+t*(.0045+.012*fi);
      if(s.f>-am){ float bl; float f=fine(P,t,s,lod,true,bl); float dn=sat01(f/(s.edge+t*(far2==1?.0012:.0022)));
        if(dn>.004){
          float ex=uLow2.x*dn; st=(.022+t*(.0050+.020*fi*fi))*grow; if(s.big>0.) st=far2==1? .09+t*.0032 : st*1.7;
          // light through the cloud toward the sun or moon
          float od=0., ls=max(.045,1.222/(pow(2.3,uLightN)-1.)), lt=0.; int LN=int(uLightN);   // fewer samples, longer strides, same depth
          for(int j=0;j<LN;j++){ float q=lt+ls*(.5+.0*fr); lt+=ls; vec3 Q=P+uKey*q; Skin s2=coarse(Q,lod+.5); if(s2.f>-(s2.amp+s2.big)){ float b2; float f2=fine(Q,99.,s2,min(lod+.4+float(j)*.5,5.),false,b2); od+=sat01(f2/s2.edge)*ls; } ls*=2.3; }
          od*=uLow2.x; float far=beam(P+uKey*lt); vec3 E=keyAt(P);
          float lit=ph0*exp(-od)+.78*ph1*exp(-od*.32)+.62*ph2*exp(-od*.10);
          vec3 S=E*lit*mix(.10,1.,far)*1.75*mix(.72,1.08,sat01(bl*2.2-.62));
          float dep=sat01(f/.35); float ao=mix(.30,1.,sat01(bl*2.2-.62))*mix(1.,.55,dep);
          vec3 am2=mix(uAmbDn+uAmbHz*.30,uAmbUp,mix(.12,1.,s.up))*ao*mix(.55,1.,far*.5+.5);
          S+=am2; { float hb=max(P.y-uLow.z,0.); if(uGlowC.x>0.){ float od2=0., dn1=hb/3.; for(int j=0;j<3;j++){ vec3 Q=P; Q.y-=dn1*(float(j)+.5); Skin s3=coarse(Q,lod+1.); od2+=sat01(s3.f/s3.edge)*dn1; }
            od2*=uLow2.x; vec3 un=cityGlow(P), up=fromBelow(P,hb,od2)*1.72; float hi=smoothstep(.2,uLow.z,uCam.y), cap=mix(1.3,7.,hi)*un.r; up*=cap/(up.r+cap+1e-9);      // from the ground never brighter than the underside; an eye up here, away from the lamps, opens and sees more
            S+=mix(up,un*(1.3*exp(-hb*3.2)+.42*exp(-hb*.9)),exp(-od2*mix(.7,2.2,hi)))*mix(.45,1.,sat01(bl*2.2-.62))*(1.-.5*dep); } }      // the town's lamps from below: the underside most, then the billows' sides, folds stay dark
          if(uLit.w>0.){ float ld=length(P-uLit.xyz); S+=vec3(.72,.80,1.)*uLit.w*exp(-ld*.34)/(ld*ld*.16+.5); }
          float a1=1.-exp(-ex*st); L+=T*a1*S; zs+=T*a1*t; zw+=T*a1; T*=1.-a1; }
        else st=max(st,-f*.55)*(.78+.22*fract(fr*7.+ii*.754878));   // uneven strides, or neighbouring rays miss the same billows and leave stripes
      } else st=max(st,(-s.f-am)*.55+st)*(far2==1?1.:.80+.20*fract(fr*7.+ii*.754878));
      if(uRain>0.&&P.y<uLow.z+.2&&(far2==1||t<NEAR||uWetAir>0.)){ vec2 sv=(P.xz-uStormMap.xy)*uStormMap.z+.5; float rn=textureLod(tStormB,sv,0.).x; if(max(abs(sv.x-.5),abs(sv.y-.5))>.5) rn=0.;
        if(rn>.01){ st=min(st,.6+t*.02); vec2 q=P.xz-uOff.xy-uOffH.xy*.0+P.y*vec2(.35,.2); float sk=textureLod(tMap,q/9.,1.5).r*.7+textureLod(tMap,q/2.7,1.).b*.3; float e2=rn*uRain*.30*smoothstep(.25,.85,sk+rn*.35); float a1=1.-exp(-e2*st);
          vec3 S=keyAt(P)*beam(P)*(hg(c,.7)*.5+.04)+mix(uAmbHz,uAmbUp,.4)*.55; L+=T*a1*S; zs+=T*a1*t; zw+=T*a1; T*=1.-a1; } }
      t+=st;
    }
  }
  // the thin layers above, sorted against what was already found
  for(int i=0;i<2;i++){ vec4 W=i==0?uMid:uHigh; if(W.x<.01) continue; float H=W.z; float qH=rd.y*rd.y-4.*a*(cy-H); if(qH<=0.) continue; float t;
    if(cy<H) t=rd.y>0.? 2.*(H-cy)/(rd.y+sqrt(qH)) : (-rd.y+sqrt(qH))/(2.*a); else { if(rd.y>=0.) continue; t=2.*(cy-H)/(-rd.y+sqrt(qH)); }
    float gq=rd.y*rd.y-4.*a*cy; if(cy<H&&rd.y<0.&&gq>0.) continue; if(t>tS||t>420.) continue;
    vec3 P=uCam+rd*t; P.y=H; vec4 s=sheet(rd,t,P,i==1); float al=1.-s.a; if(al<=0.) continue; float fd=smoothstep(420.,240.,t); s.rgb*=fd; al*=fd;
    float zm=zw>1e-3? zs/zw:1e6; if(t>zm){ L+=T*s.rgb; zs+=T*al*t; zw+=T*al; T*=1.-al; } else { L=s.rgb+(1.-al)*L; zs=zs*(1.-al)+al*t; zw=zw*(1.-al)+al; T*=1.-al; } }
  if(T<.012) T=0.;
  #ifdef PANO
  // the whole upper sky as one picture, for water to mirror; same layout as (atan, sqrt(elevation)); air in front of far cloud included
  vec3 sky=textureLod(tSky,skyUV(rd,uDip),0.).rgb; float zc=zw>1e-4? zs/zw:0.; vec3 f=exp(-zc*(vec3(.006,.011,.020)+.005*uHaze)); A=vec4(sky*T+L*f+sky*(1.-f)*(1.-T),0.);
  #else
  A=vec4(L,T); Z=vec4(zw>1e-4? zs/zw : min(tS,60.),0.,0.,1.);
  #endif
}`;

const TAA_FRAG = /* glsl */`
precision highp float; precision highp sampler2D; in vec2 vUv; layout(location=0) out vec4 A; layout(location=1) out vec4 Z;
uniform sampler2D tNew, tNewZ, tOld, tOldZ; uniform mat4 uInvP, uPrevVP; uniform mat3 uCamR; uniform vec3 uMove; uniform vec2 uRes, uJit, uHRes; uniform float uKeep, uPhase;
vec3 tm(vec3 c){ return c/(1.+dot(c,vec3(.3,.5,.2))); } vec3 itm(vec3 c){ return c/max(1.-dot(c,vec3(.3,.5,.2)),1e-3); }
void main(){ vec2 uv=vUv; vec2 nu=uv-uJit/uRes; vec4 c=textureLod(tNew,nu,0.); float z=textureLod(tNewZ,nu,0.).r; c.rgb=tm(c.rgb);
  vec4 m1=vec4(0.),m2=vec4(0.); float zn=1e9; ivec2 ip=ivec2(floor(nu*uRes)), mx=ivec2(uRes)-1;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec2 q=clamp(ip+ivec2(x,y),ivec2(0),mx); vec4 s=texelFetch(tNew,q,0); s.rgb=tm(s.rgb); m1+=s; m2+=s*s; zn=min(zn,texelFetch(tNewZ,q,0).r); }
  m1/=9.; vec4 sd=sqrt(max(m2/9.-m1*m1,0.)); 
  vec4 v=uInvP*vec4(uv*2.-1.,1.,1.); vec3 rd=normalize(uCamR*(v.xyz/v.w)); vec4 p=uPrevVP*vec4(rd*mix(z,zn,.5)+uMove,1.); vec2 pu=p.xy/p.w*.5+.5;
  float w=uKeep; if(p.w<=0.||any(lessThan(pu,vec2(0.)))||any(greaterThan(pu,vec2(1.)))) w=0.;
  vec4 h=textureLod(tOld,pu,0.); h.rgb=tm(h.rgb); vec4 lo=m1-sd*1.25, hi=m1+sd*1.25; vec4 hc=clamp(h,min(lo,c),max(hi,c));
  // the quarter of pixels measured exactly this frame count for more
  vec2 o=abs(fract(nu*uRes)-.5); float hitp=1.-smoothstep(.15,.45,max(o.x,o.y)); w*=mix(1.,.90,hitp); 
  vec4 r=mix(c,hc,w); r.rgb=itm(r.rgb); A=max(r,vec4(0.)); Z=vec4(mix(z,textureLod(tOldZ,pu,0.).r,w*.8),0.,0.,1.); }`;

const COMP_FRAG = (ns) => ATMO + TRANS_READ + SKYMAP + `float sat01(float x){ return clamp(x,0.,1.); }` + FROX_READ + ns + /* glsl */`
in vec2 vUv; out vec4 O; uniform sampler2D tColor, tDepth, tSky, tCloud, tCloudZ; uniform mat4 uInvP; uniform mat3 uCamR; uniform float uPix, uDip, uCamH; uniform vec3 uFwd, uSunE; uniform vec4 uSpace; uniform vec2 uCRes; uniform sampler2D tRoof; uniform vec3 uCam;
// smoke and haze under a street get no sun: x is the place under a deck (light.webp of the lower streets), y how much of the day reaches it. p in feet, up: it is looked at from below
vec2 roof(vec3 p, bool up){ vec2 q=vec2((p.x+3200.)/3680.,(660.-p.z)/2640.); if(q.x<=.002||q.x>=.998||q.y<=.002||q.y>=.998) return vec2(0.,1.); float v=q.y/3., z=textureLod(tRoof,vec2(q.x,v+.66667),0.).r*48.; float in_=smoothstep(8.,24.,z)*(up?smoothstep(-3.,-1.8,z-p.y):smoothstep(.25,1.9,z-p.y)); return vec2(in_,textureLod(tRoof,vec2(q.x,v),0.).r); }
// The sky stands behind everything: tColor holds the scene alone on black, its alpha how much of the dot the scene covers (createSky, "cover"). Haze and clouds go over each part by itself, so an edge has no rim
void main(){ vec4 C=textureLod(tColor,vUv,0.); float d=textureLod(tDepth,vUv,0.).r, k=clamp(C.a,0.,1.);
  if(d>=1.&&k>.002){ vec2 o=1./vec2(textureSize(tDepth,0)); d=min(min(textureLod(tDepth,vUv+vec2(o.x,0.),0.).r,textureLod(tDepth,vUv-vec2(o.x,0.),0.).r),min(textureLod(tDepth,vUv+vec2(0.,o.y),0.).r,textureLod(tDepth,vUv-vec2(0.,o.y),0.).r)); }      // the edge's own distance is its neighbour's
  vec4 v=uInvP*vec4(vUv*2.-1.,d*2.-1.,1.); v.xyz/=v.w; vec4 vf=uInvP*vec4(vUv*2.-1.,1.,1.); vec3 rd=normalize(uCamR*(vf.xyz/vf.w));
  vec4 cl=textureLod(tCloud,vUv,0.); float cz=textureLod(tCloudZ,vUv,0.).r; vec4 fa=frox(tFroxA,vUv,cz); vec3 veil=cl.rgb*fa.a+fa.rgb*(1.-cl.a), c=vec3(0.);
  if(k<.998){ vec4 fb=frox(tFroxB,vUv,uFar); vec3 sky=textureLod(tSky,skyUV(rd,uDip),0.).rgb; vec3 Tr=transTo(uCamH,rd.y); float pa=uPix*pow(max(dot(rd,uFwd),.2),1.5);
    float ho=smoothstep(-uDip-.002,-uDip+.001,rd.y); vec3 sp=vec3(0.);
    if(ho>0.&&cl.a>.002){ vec4 mo=nsMoon(rd,pa); sp=mo.rgb*vec3(.80,.97,1.14)*uSpace.y+nsSunDisc(rd,pa)*(1.-mo.a)*uSpace.z; if(uSpace.x>1e-5) sp+=nsStars(rd,pa)*(1.-mo.a)*uSpace.x; }
    c=((sky*fb.a+max(fb.rgb,-sky*fb.a*.92)+sp*Tr*ho*fb.a)*cl.a+veil)*(1.-k); }
  if(k>.002){ float t=d<1.?length(v.xyz)*3.048e-4:8.; vec4 f=frox(tFroxA,vUv,t); vec3 c0=uCam/3.048e-4; if(c0.y<300.){ float ft=max(t/3.048e-4,1.); vec2 a=roof(c0,false), b=roof(c0+uCamR*v.xyz,rd.y>0.);
      f.rgb*=mix(mix(1.,1.-(1.-b.y)*min(.5,40./ft),b.x),mix(1.-(1.-a.y)*min(.9,80./ft),.5*(a.y+b.y),b.x),a.x); }
    vec3 bg=C.rgb*f.a+f.rgb*k; if(!(t<cz*.92&&t<8.)) bg=bg*cl.a+veil*k;      // a cloud behind a wall must not leak over its edge
    c+=bg; }
  O=vec4(clamp(c,0.,6e4),1.); }`;

const DOWN_FRAG = /* glsl */`
precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 O; uniform sampler2D tSrc; uniform vec2 uTex; uniform float uFirst, uCeil;
vec3 g(vec2 o){ vec3 c=textureLod(tSrc,vUv+o*uTex,0.).rgb; if(uFirst>.5){ c=min(c,vec3(uCeil)); c/=1.+max(c.r,max(c.g,c.b))*.02/uCeil; } return c; }
void main(){ O=vec4((g(vec2(-1.,-1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.))+g(vec2(1.,1.)))*.125+(g(vec2(-2.,0.))+g(vec2(2.,0.))+g(vec2(0.,2.))+g(vec2(0.,-2.)))*.0625+g(vec2(0.))*.25,1.); }`;
const UP_FRAG = /* glsl */`
precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 O; uniform sampler2D tSrc, tAdd; uniform vec2 uTex; uniform float uMix;
void main(){ vec3 c=vec3(0.); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++) c+=textureLod(tSrc,vUv+vec2(x,y)*uTex,0.).rgb*float((2-abs(x))*(2-abs(y))); O=vec4(mix(textureLod(tAdd,vUv,0.).rgb,c/16.,uMix),1.); }`;
const TONE_FRAG = /* glsl */`
precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 O; uniform sampler2D tSrc, tBloom, tWide; uniform float uExp, uBloom, uWide, uFrame, uNight, uGlow; 
vec3 soft(sampler2D s, vec2 uv){ vec2 z=vec2(textureSize(s,0)), p=uv*z-.5, f=fract(p), i=floor(p)+.5; vec2 f2=f*f, f3=f2*f; vec2 a=(1.-f)*(1.-f)*(1.-f)/6., b=(4.-6.*f2+3.*f3)/6., c=(1.+3.*f+3.*f2-3.*f3)/6., d=f3/6., g0=a+b, g1=c+d; vec2 h0=i-1.+b/g0, h1=i+1.+d/g1;
  return (textureLod(s,h0/z,0.).rgb*g0.x+textureLod(s,vec2(h1.x,h0.y)/z,0.).rgb*g1.x)*g0.y+(textureLod(s,vec2(h0.x,h1.y)/z,0.).rgb*g0.x+textureLod(s,h1/z,0.).rgb*g1.x)*g1.y; }   // round halo from a tiny picture
vec3 aces(vec3 v){ v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v; v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.); }
void main(){ vec3 c=mix(textureLod(tSrc,vUv,0.).rgb,soft(tBloom,vUv),uBloom); c=(c+soft(tWide,vUv)*mix(vec3(1.),vec3(.62,1.,1.22),min(uNight,1.))*uWide)*uExp; vec3 gw=vec3(0.); if(uGlow>.002){ gw=soft(tWide,vUv)*uExp; c=mix(c,gw,.5*uGlow); }
  float y=dot(c,vec3(.2126,.7152,.0722)); c=mix(c,y*vec3(.72,1.02,1.30),uNight*.30*exp(-y*1.2));      // eyes lose colour in the dark
  c=aces(c); c=mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,c));
  if(uGlow>.002) c=1.-(1.-c)*(1.-uGlow*(.22+.58*smoothstep(.15,2.8,dot(gw,vec3(.2126,.7152,.0722)))));      // out of the dark: white glare over everything, most round what is bright (createEye)
  float n=fract(52.98*fract(dot(gl_FragCoord.xy+uFrame*5.6,vec2(.0671,.00584)))); O=vec4(c+(n-.5)/255.,1.); }`;
const EYE_FRAG = /* glsl */`
precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 O; uniform sampler2D tSrc; uniform float uMeter;
// how bright the picture is to an eye used to the open air: the middle of the logarithms, so that a bright opening in a dark place does not count for everything. The middle of the view counts more
void main(){ float s=0., n=0.; for(int j=0;j<6;j++) for(int i=0;i<8;i++){ vec2 u=(vec2(float(i),float(j))+.5)/vec2(8.,6.), q=u*2.-1.; float w=1.25-.6*dot(q,q)*.5, l=dot(textureLod(tSrc,u,0.).rgb,vec3(.2126,.7152,.0722))*uMeter; s+=w*log2(clamp(l,.0009765625,1.)); n+=w; }
  float v=clamp(s/n*.1+1.,0.,1.)*255.; O=vec4(floor(v)/255.,fract(v),0.,1.); }`;
const COPY_FRAG = 'precision highp float; precision highp sampler2D; in vec2 vUv; out vec4 O; uniform sampler2D tSrc; void main(){ O=textureLod(tSrc,vUv,0.); }';

const PANO_FRAG = '#define PANO\n' + ATMO + SKYMAP + 'uniform sampler2D tSky; uniform float uDip;\n' + MARCH_FRAG.slice(ATMO.length);

/* ============ Where the sun and moon stand ================================================================================== */
// Sun, Moon and sidereal frame for Chicago. No dependencies, no three.js.
// Methods: Meeus, Astronomical Algorithms (2nd ed.) ch. 7, 10, 12, 13, 16, 21, 22, 25, 40, 47, 48, 53.
// three.js axes: x east, y up, z south.

const D = Math.PI / 180;
const sin = Math.sin, cos = Math.cos;
const SITE = { lat: 41.88, lon: -87.63, utcOffset: -6, height: 180 };
const AU = 149597870.7;             // km
const R_SUN = 695700, R_MOON = 1737.4, R_EARTH = 6378.14;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const unit = a => scale(a, 1 / len(a));
const obj = a => ({ x: a[0], y: a[1], z: a[2] });
// 3x3 matrices are arrays of rows
const mulV = (m, v) => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
const mulM = (a, b) => a.map(r => [0, 1, 2].map(j => r[0] * b[0][j] + r[1] * b[1][j] + r[2] * b[2][j]));
// rotation of the coordinate frame about x / z by angle t
const rotX = t => [[1, 0, 0], [0, cos(t), sin(t)], [0, -sin(t), cos(t)]];
const rotY = t => [[cos(t), 0, -sin(t)], [0, 1, 0], [sin(t), 0, cos(t)]];
const rotZ = t => [[cos(t), sin(t), 0], [-sin(t), cos(t), 0], [0, 0, 1]];

// Gregorian calendar date -> Julian Day (UT). `hour` may be fractional or outside 0..24.
function julianDay(year, month, day, hourUT) {
  let y = year, m = month;
  if (m <= 2) { y--; m += 12; }
  const a = Math.floor(y / 100), b = 2 - a + Math.floor(a / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + b - 1524.5 + hourUT / 24;
}

// TT - UT in seconds (Espenak & Meeus polynomials), 1600..2150
function deltaT(y) {
  let t;
  const p = (x, ...c) => c.reduceRight((s, k) => s * x + k, 0);
  if (y < 1700) { t = y - 1600; return p(t, 120, -0.9808, -0.01532, 1 / 7129); }
  if (y < 1800) { t = y - 1700; return p(t, 8.83, 0.1603, -0.0059285, 0.00013336, -1 / 1174000); }
  if (y < 1860) { t = y - 1800; return p(t, 13.72, -0.332447, 0.0068612, 0.0041116, -0.00037436, 0.0000121272, -0.0000001699, 0.000000000875); }
  if (y < 1900) { t = y - 1860; return p(t, 7.62, 0.5737, -0.251754, 0.01680668, -0.0004473624, 1 / 233174); }
  if (y < 1920) { t = y - 1900; return p(t, -2.79, 1.494119, -0.0598939, 0.0061966, -0.000197); }
  if (y < 1941) { t = y - 1920; return p(t, 21.20, 0.84493, -0.0761, 0.0020936); }
  if (y < 1961) { t = y - 1950; return p(t, 29.07, 0.407, -1 / 233, 1 / 2547); }
  if (y < 1986) { t = y - 1975; return p(t, 45.45, 1.067, -1 / 260, -1 / 718); }
  if (y < 2005) { t = y - 2000; return p(t, 63.86, 0.3345, -0.060374, 0.0017275, 0.000651814, 0.00002373599); }
  // Measured since 2005: nearly flat at 69 s. Extrapolated gently, not by the old (too steep) polynomial.
  if (y < 2020) return 64.7 + (y - 2005) * 0.31;
  return 69.3 + 0.0035 * (y - 2020) ** 2;
}

// Meeus table 47.A: D, M, M', F, longitude (1e-6 deg), distance (1e-3 km)
const LR = [
  0,0,1,0,6288774,-20905355, 2,0,-1,0,1274027,-3699111, 2,0,0,0,658314,-2955968, 0,0,2,0,213618,-569925,
  0,1,0,0,-185116,48888, 0,0,0,2,-114332,-3149, 2,0,-2,0,58793,246158, 2,-1,-1,0,57066,-152138,
  2,0,1,0,53322,-170733, 2,-1,0,0,45758,-204586, 0,1,-1,0,-40923,-129620, 1,0,0,0,-34720,108743,
  0,1,1,0,-30383,104755, 2,0,0,-2,15327,10321, 0,0,1,2,-12528,0, 0,0,1,-2,10980,79661,
  4,0,-1,0,10675,-34782, 0,0,3,0,10034,-23210, 4,0,-2,0,8548,-21636, 2,1,-1,0,-7888,24208,
  2,1,0,0,-6766,30824, 1,0,-1,0,-5163,-8379, 1,1,0,0,4987,-16675, 2,-1,1,0,4036,-12831,
  2,0,2,0,3994,-10445, 4,0,0,0,3861,-11650, 2,0,-3,0,3665,14403, 0,1,-2,0,-2689,-7003,
  2,0,-1,2,-2602,0, 2,-1,-2,0,2390,10056, 1,0,1,0,-2348,6322, 2,-2,0,0,2236,-9884,
  0,1,2,0,-2120,5751, 0,2,0,0,-2069,0, 2,-2,-1,0,2048,-4950, 2,0,1,-2,-1773,4130,
  2,0,0,2,-1595,0, 4,-1,-1,0,1215,-3958, 0,0,2,2,-1110,0, 3,0,-1,0,-892,3258,
  2,1,1,0,-810,2616, 4,-1,-2,0,759,-1897, 0,2,-1,0,-713,-2117, 2,2,-1,0,-700,2354,
  2,1,-2,0,691,0, 2,-1,0,-2,596,0, 4,0,1,0,549,-1423, 0,0,4,0,537,-1117,
  4,-1,0,0,520,-1571, 1,0,-2,0,-487,-1739, 2,1,0,-2,-399,0, 0,0,2,-2,-381,-4421,
  1,1,1,0,351,0, 3,0,-2,0,-340,0, 4,0,-3,0,330,0, 2,-1,2,0,327,0,
  0,2,1,0,-323,1165, 1,1,-1,0,299,0, 2,0,3,0,294,0, 2,0,-1,-2,0,8752];
// Meeus table 47.B: D, M, M', F, latitude (1e-6 deg)
const B = [
  0,0,0,1,5128122, 0,0,1,1,280602, 0,0,1,-1,277693, 2,0,0,-1,173237, 2,0,-1,1,55413, 2,0,-1,-1,46271,
  2,0,0,1,32573, 0,0,2,1,17198, 2,0,1,-1,9266, 0,0,2,-1,8822, 2,-1,0,-1,8216, 2,0,-2,-1,4324,
  2,0,1,1,4200, 2,1,0,-1,-3359, 2,-1,-1,1,2463, 2,-1,0,1,2211, 2,-1,-1,-1,2065, 0,1,-1,-1,-1870,
  4,0,-1,-1,1828, 0,1,0,1,-1794, 0,0,0,3,-1749, 0,1,-1,1,-1565, 1,0,0,1,-1491, 0,1,1,1,-1475,
  0,1,1,-1,-1410, 0,1,0,-1,-1344, 1,0,0,-1,-1335, 0,0,3,1,1107, 4,0,0,-1,1021, 4,0,-1,1,833,
  0,0,1,-3,777, 4,0,-2,1,671, 2,0,0,-3,607, 2,0,2,-1,596, 2,-1,1,-1,491, 2,0,-2,1,-451,
  0,0,3,-1,439, 2,0,2,1,422, 2,0,-3,-1,421, 2,1,-1,1,-366, 2,1,0,1,-351, 4,0,0,1,331,
  2,-1,1,1,315, 2,-2,0,-1,302, 0,0,1,3,-283, 2,1,1,-1,-229, 1,1,0,-1,223, 1,1,0,1,223,
  0,1,-2,-1,-220, 2,1,-1,-1,-220, 1,0,1,1,-185, 2,-1,-2,-1,181, 0,1,2,1,-177, 4,0,-2,-1,176,
  4,-1,-1,-1,166, 1,0,1,-1,-164, 4,0,1,-1,132, 1,0,-1,-1,-119, 4,-1,0,-1,115, 2,-2,0,1,107];

// Geocentric ecliptic of date, mean equinox (no nutation). lon, lat in degrees, dist in km. T = Julian centuries TT.
function moonEcliptic(T) {
  const L = 218.3164477 + 481267.88123421 * T - 0.0015786 * T * T + T ** 3 / 538841 - T ** 4 / 65194000;
  const d = (297.8501921 + 445267.1114034 * T - 0.0018819 * T * T + T ** 3 / 545868 - T ** 4 / 113065000) * D;
  const m = (357.5291092 + 35999.0502909 * T - 0.0001536 * T * T + T ** 3 / 24490000) * D;
  const mp = (134.9633964 + 477198.8675055 * T + 0.0087414 * T * T + T ** 3 / 69699 - T ** 4 / 14712000) * D;
  const f = (93.2720950 + 483202.0175233 * T - 0.0036539 * T * T - T ** 3 / 3526000 + T ** 4 / 863310000) * D;
  const A1 = (119.75 + 131.849 * T) * D, A2 = (53.09 + 479264.290 * T) * D, A3 = (313.45 + 481266.484 * T) * D;
  const e = 1 - 0.002516 * T - 0.0000074 * T * T, E = [1, e, e * e];
  let l = 0, r = 0, b = 0;
  for (let i = 0; i < LR.length; i += 6) {
    const a = LR[i] * d + LR[i + 1] * m + LR[i + 2] * mp + LR[i + 3] * f, k = E[Math.abs(LR[i + 1])];
    l += LR[i + 4] * k * sin(a); r += LR[i + 5] * k * cos(a);
  }
  for (let i = 0; i < B.length; i += 5)
    b += B[i + 4] * E[Math.abs(B[i + 1])] * sin(B[i] * d + B[i + 1] * m + B[i + 2] * mp + B[i + 3] * f);
  const Lr = L * D;
  l += 3958 * sin(A1) + 1962 * sin(Lr - f) + 318 * sin(A2);
  b += -2235 * sin(Lr) + 382 * sin(A3) + 175 * sin(A1 - f) + 175 * sin(A1 + f) + 127 * sin(Lr - mp) - 115 * sin(Lr + mp);
  return { lon: L + l / 1e6, lat: b / 1e6, dist: 385000.56 + r / 1e3 };
}

// Geocentric apparent longitude of the Sun without nutation, degrees; distance in km (ch. 25, about 0.01 deg)
function sunEcliptic(T) {
  const L = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
  const M = (357.52911 + 35999.05029 * T - 0.0001537 * T * T) * D;
  const e = 0.016708634 - 0.000042037 * T - 0.0000001267 * T * T;
  const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * sin(M) + (0.019993 - 0.000101 * T) * sin(2 * M) + 0.000289 * sin(3 * M);
  // largest planetary terms (ch. 25 low-precision companion): Venus, Jupiter, Moon
  const A = (153.23 + 22518.7541 * T) * D, Bv = (216.57 + 45037.5082 * T) * D, Cj = (312.69 + 32964.3577 * T) * D,
    Dm = (350.74 + 445267.1142 * T - 0.00144 * T * T) * D, Eg = (231.19 + 20.20 * T) * D;
  const p = 0.00134 * cos(A) + 0.00154 * cos(Bv) + 0.00200 * cos(Cj) + 0.00179 * sin(Dm) + 0.00178 * sin(Eg);
  const r = 1.000001018 * (1 - e * e) / (1 + e * cos(M + C * D));
  return { lon: L + C + p - 0.00569 / r, dist: r * AU };
}

function nutation(T) {
  const O = (125.04452 - 1934.136261 * T) * D, L = (280.4665 + 36000.7698 * T) * D, Lm = (218.3165 + 481267.8813 * T) * D;
  const dpsi = (-17.20 * sin(O) - 1.32 * sin(2 * L) - 0.23 * sin(2 * Lm) + 0.21 * sin(2 * O)) / 3600;
  const deps = (9.20 * cos(O) + 0.57 * cos(2 * L) + 0.10 * cos(2 * Lm) - 0.09 * cos(2 * O)) / 3600;
  const eps0 = 23.4392911 - (46.8150 * T + 0.00059 * T * T - 0.001813 * T ** 3) / 3600;
  return { dpsi, deps, eps0, eps: eps0 + deps, node: O };
}

// Refraction in degrees for a true altitude in degrees (Saemundsson, 1010 hPa 10 C). Smoothly let go well below the horizon.
function refraction(h) {
  const hh = Math.max(h, -1.9);
  const r = 1.02 / Math.tan((hh + 10.3 / (hh + 5.11)) * D) / 60 + 0.0019279 / 60;
  if (h >= -1.9) return Math.max(r, 0);
  const k = Math.min(1, (-1.9 - h) / 6);
  return r * (1 - k * k * (3 - 2 * k));
}

// v: true topocentric unit vector in three.js axes -> apparent. Also the local vertical squash of a disc.
function refract(v) {
  const h = Math.asin(Math.max(-1, Math.min(1, v[1]))) / D;
  const a = h + refraction(h), c = Math.hypot(v[0], v[2]) || 1e-9, k = cos(a * D) / c;
  const squash = 1 + (refraction(h + 0.15) - refraction(h - 0.15)) / 0.3;
  return { dir: [v[0] * k, sin(a * D), v[2] * k], alt: a, trueAlt: h, squash };
}

const sph = (lon, lat) => [cos(lat * D) * cos(lon * D), cos(lat * D) * sin(lon * D), sin(lat * D)];

/**
 * date: {year, month 1-12, day, hour 0..24 (fractional)} Central Standard Time (UTC-6), Gregorian calendar.
 * All vectors are {x,y,z} unit vectors in three.js axes (x east, y up, z south).
 */
function bodies(date) {
  const jd = julianDay(date.year, date.month, date.day ?? 1, (date.hour ?? 0) - SITE.utcOffset);
  const Tu = (jd - 2451545) / 36525, T = Tu + deltaT(date.year + (date.month - 0.5) / 12) / 86400 / 36525;
  const N = nutation(T);

  // local apparent sidereal time, degrees
  const gmst = 280.46061837 + 360.98564736629 * (jd - 2451545) + 0.000387933 * Tu * Tu - Tu ** 3 / 38710000;
  const lst = (((gmst + N.dpsi * cos(N.eps * D) + SITE.lon) % 360) + 360) % 360;
  const t = lst * D, p = SITE.lat * D;
  // true equatorial of date -> three.js axes
  const H = [[-sin(t), cos(t), 0],
  [cos(p) * cos(t), cos(p) * sin(t), sin(p)],
  [sin(p) * cos(t), sin(p) * sin(t), -cos(p)]];
  // J2000 -> mean of date (ch. 21) -> true of date
  const as = D / 3600, z1 = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T ** 3) * as,
    z2 = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T ** 3) * as, th = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T ** 3) * as;
  const P = mulM(rotZ(-z2), mulM(rotY(th), rotZ(-z1)));
  const Nu = mulM(rotX(-N.eps * D), mulM(rotZ(-N.dpsi * D), rotX(N.eps0 * D)));
  const eq = mulM(H, mulM(Nu, P));

  // ecliptic of date (true equinox) -> three.js axes
  const E = mulM(H, rotX(-N.eps * D));
  const s = sunEcliptic(T), m = moonEcliptic(T);
  // observer, km, from the Earth's centre (flattened Earth, ch. 11)
  const u = Math.atan(0.99664719 * Math.tan(p)), hk = SITE.height / 1000;
  const oz = R_EARTH * 0.99664719 * sin(u) + hk * sin(p), ox = R_EARTH * cos(u) + hk * cos(p);
  const obs = mulV(H, [ox * cos(t), ox * sin(t), oz]);
  const sunV = sub(scale(mulV(E, sph(s.lon + N.dpsi, 0)), s.dist), obs);
  const moonV = sub(scale(mulV(E, sph(m.lon + N.dpsi, m.lat)), m.dist), obs);
  const sunDist = len(sunV), moonDist = len(moonV);
  const sunT = unit(sunV), moonT = unit(moonV);
  const S = refract(sunT), M = refract(moonT);

  // Moon's spin axis from Cassini's laws, ecliptic of date
  const I = 1.54242 * D, on = N.node + N.dpsi * D + Math.PI / 2;
  const pole = mulV(E, [sin(I) * cos(on), sin(I) * sin(on), cos(I)]);
  // Disc frame as seen by the observer: z toward the viewer, y lunar north on the disc, x lunar east (Mare Crisium side)
  const frame = zAxis => { const y = unit(sub(pole, scale(zAxis, dot(pole, zAxis)))); return [cross(y, zAxis), y, zAxis]; };
  const F = frame(scale(moonT, -1));
  const toSun = unit(sub(sunV, moonV));
  const lightLocal = mulV(F, toSun);                  // Sun as seen from the Moon, in the disc frame
  const G = frame(scale(M.dir, -1));                  // same frame at the refracted place
  const phaseAngle = Math.acos(Math.max(-1, Math.min(1, lightLocal[2])));
  // Position angle of the bright limb: from celestial north, counterclockwise (toward celestial east); and from the zenith
  const ang = up => {
    const y = unit(sub(up, scale(moonT, dot(up, moonT)))), x = cross(y, scale(moonT, -1));   // x right on the sky
    return Math.atan2(-dot(toSun, x), dot(toSun, y));
  };
  const north = [H[0][2], H[1][2], H[2][2]];
  // waxing or waning: Moon's elongation in longitude
  const elong = ((((m.lon - s.lon) % 360) + 360) % 360);

  // Magnitude (Allen): full Moon at mean distance = -12.73
  const a = phaseAngle / D, moonMag = -12.73 + 0.026 * a + 4e-9 * a ** 4 + 5 * Math.log10(moonDist / 384400) ;

  return {
    jd, T, lst,
    sunDir: obj(S.dir), sunDirTrue: obj(sunT), sunAlt: S.alt, sunTrueAlt: S.trueAlt, sunAz: azOf(sunT),
    sunDistance: sunDist, sunAngularRadius: Math.asin(R_SUN / sunDist), sunSquash: S.squash,
    moonDir: obj(M.dir), moonDirTrue: obj(moonT), moonAlt: M.alt, moonTrueAlt: M.trueAlt, moonAz: azOf(moonT),
    moonDistance: moonDist, moonGeocentricDistance: m.dist, moonAngularRadius: Math.asin(R_MOON / moonDist), moonSquash: M.squash,
    moonPhase: (1 + cos(phaseAngle)) / 2,             // lit fraction 0..1
    moonPhaseAngle: phaseAngle,                       // radians, 0 = full
    moonAge: elong / 360,                             // 0 new, .25 first quarter, .5 full, .75 last quarter
    moonWaxing: elong < 180,
    moonMagnitude: moonMag,
    moonBrightLimbAngle: ang(north),                  // radians, from celestial north, counterclockwise on the sky
    moonBrightLimbFromZenith: ang([0, 1, 0]),         // radians, same sense, from straight up
    moonAxisX: obj(G[0]), moonAxisY: obj(G[1]), moonAxisZ: obj(G[2]),
    moonLightLocal: obj(lightLocal),                  // direction to the Sun in (X, Y, Z) of the disc frame
    equatorialToWorld: eq,                            // rows; world = M * j2000, x to RA 0h, z to the north pole
    siderealElements: [eq[0][0], eq[1][0], eq[2][0], eq[0][1], eq[1][1], eq[2][1], eq[0][2], eq[1][2], eq[2][2]], // column-major
  };
}

const azOf = v => ((Math.atan2(v[0], -v[2]) / D) + 360) % 360;   // degrees from north through east

/* ============ Sun, moon and stars =========================================================================================== */
// Sun, Moon, stars and Milky Way for the sky. See NOTES.md for units, sources and licences.

const CELLS = 64;               // cells per cube face side in the star lookup
const REACH = 0.6 * Math.PI / 180;      // no star may paint further than this; faint stars only half as far
const FAINT = 5.13e-5 * 10 ** (-0.4 * 5.5);
const LIST_W = 256;
const MOON_K = 0.984;           // disc radius / half the moon picture
const MOON_MEAN = 0.31431; // mean linear luminance of the moon picture over the disc

// J2000 equatorial -> galactic (IAU), rows
const GAL = [-0.0548755604, -0.8734370902, -0.4838350155, 0.4941094279, -0.4448296300, 0.7469822445, -0.8676661490, -0.1980763734, 0.4559837762];

const glsl = /* glsl */`
uniform highp sampler2D nsStarCells;     // 6 cube faces side by side: r = first star, g = count
uniform highp sampler2D nsStarList;      // rg = place on the face plane, b = flux, a = packed colour
uniform sampler2D nsMilkyWay;
uniform sampler2D nsMoonMap;
uniform sampler2D nsMoonRelief;
uniform mat3 nsWorldFromEq;
uniform mat3 nsGalFromEq;
uniform vec3 nsMoonC, nsMoonX, nsMoonY;  // centre; disc axes (already divided by the refraction squash)
uniform vec3 nsMoonLight;                // toward the Sun in the disc frame
uniform vec4 nsMoonP;                    // sin(radius), phase gain, lunar-Lambert weight, lit part of the Earth
uniform vec3 nsSunC, nsSunX, nsSunY;
uniform float nsSunR;
uniform float nsMoonScale, nsSunScale;
uniform float nsStarGain, nsMilkyWayGain, nsEarthshine, nsMoonReliefGain;
uniform float nsTwinkle, nsTime;

vec3 nsStars(vec3 dir, float pixelAngle) {
  vec3 q = dir * nsWorldFromEq;                       // = transpose(M) * dir, J2000
  // --- Milky Way
  vec3 g = nsGalFromEq * q;
  vec2 guv = vec2(0.5 - atan(g.y, g.x) * 0.15915494, 0.5 + asin(clamp(g.z, -1.0, 1.0)) * 0.31830989);
  float glod = max(0.0, log2(pixelAngle * 325.95));   // 2048 texels round the sky
  vec3 mw = pow(textureLod(nsMilkyWay, guv, glod).rgb, vec3(2.6));
  vec3 sky = mw * (0.0266 * nsMilkyWayGain);
  vec3 sum = vec3(0.0);
  // --- stars: find the cube face and cell
  vec3 a = abs(q); float face; vec3 f;                // f = (u, v, w), w along the face axis
  if (a.x >= a.y && a.x >= a.z) { face = q.x > 0.0 ? 0.0 : 1.0; f = vec3(q.y, q.z, a.x); }
  else if (a.y >= a.z)          { face = q.y > 0.0 ? 2.0 : 3.0; f = vec3(q.z, q.x, a.y); }
  else                          { face = q.z > 0.0 ? 4.0 : 5.0; f = vec3(q.x, q.y, a.z); }
  vec2 cell = clamp(floor((f.xy / f.z * 0.5 + 0.5) * ${CELLS}.0), 0.0, ${CELLS - 1}.0);
  vec2 run = texelFetch(nsStarCells, ivec2(int(cell.x) + int(face) * ${CELLS}, int(cell.y)), 0).rg;
  int first = int(run.x + 0.5), n = int(run.y + 0.5);
  float px2 = pixelAngle * pixelAngle;
  
  for (int i = 0; i < 48; i++) {
    if (i >= n) break;
    int k = first + i;
    vec4 s = texelFetch(nsStarList, ivec2(k % ${LIST_W}, k / ${LIST_W}), 0);
    float reach = min(8.0 * pixelAngle, s.b < ${FAINT.toExponential(5)} ? ${(REACH / 2).toFixed(6)} : ${REACH.toFixed(6)}), reach2 = reach * reach;
    vec3 d = f - normalize(vec3(s.xy, 1.0));
    float r2 = dot(d, d);
    if (r2 > reach2) continue;
    float x = r2 / px2;
    // Point spread: a core of sigma 0.55 px (its sum over the pixel grid is constant to 1%, so stars do not
    // flicker as the camera turns) and faint lens wings that only bright stars show. Both sum to 1.
    float wing = 1.0 - r2 / reach2;
    float psf = 0.86 * 0.52613 * exp(-x * 1.6529) + 0.14 * 0.1415 * pow(1.0 + x * 0.444, -2.0) * wing * wing;
    vec3 c = vec3(floor(s.a / 65536.0), mod(floor(s.a / 256.0), 256.0), mod(s.a, 256.0)) / 128.0;
    float e = s.b * psf / px2;
    if (nsTwinkle > 0.0) {
      float ph = fract(sin(dot(s.xy, vec2(127.1, 311.7))) * 4375.85) * 6.2832;
      float low = mix(1.0, 0.22, sqrt(clamp(dir.y, 0.0, 1.0)));
      vec3 w = sin(vec3(0.0, 0.35, 0.7) + nsTime * 11.3 + ph) + sin(vec3(0.0, 0.5, 1.0) + nsTime * 17.9 + ph * 3.7) + 0.7 * sin(nsTime * 5.1 + ph * 7.3);
      c *= max(vec3(0.0), 1.0 + nsTwinkle * low * 0.37 * w);
    }
    sum += c * e;
  }
  return sky + sum * nsStarGain;
}

vec4 nsMoon(vec3 dir, float pixelAngle) {
  float R = nsMoonP.x * nsMoonScale;
  vec3 d = dir - nsMoonC;
  if (dot(d, d) > 2.2 * (R + pixelAngle) * (R + pixelAngle)) return vec4(0.0);
  vec2 p = vec2(dot(d, nsMoonX), dot(d, nsMoonY)) / R;
  float aa = pixelAngle / R, rr = length(p);
  float cov = clamp((1.0 - rr) / aa + 0.5, 0.0, 1.0);
  if (cov <= 0.0) return vec4(0.0);
  p *= min(1.0, 0.998 / max(rr, 1e-4));
  vec3 n = vec3(p, sqrt(max(0.0, 1.0 - dot(p, p))));
  vec2 uv = 0.5 + 0.5 * ${MOON_K} * p;
  float lod = max(0.0, log2(aa * ${(512 * MOON_K).toFixed(1)}));
  vec3 alb = textureLod(nsMoonMap, uv, lod).rgb / ${MOON_MEAN};
  // slope toward lunar east, measured from low-Sun orbiter pictures
  float slope = (textureLod(nsMoonRelief, uv, lod).r - 0.5) * 3.2 * nsMoonReliefGain
    * smoothstep(0.0, 0.25, 1.0 - nsMoonLight.z);     // no shadows at full moon
  vec3 east = vec3(n.z, 0.0, -n.x) / max(1e-3, sqrt(1.0 - n.y * n.y));
  float el = dot(east, nsMoonLight);
  // tilt the ground by the slope; Sun direction and view both see it
  float inv = inversesqrt(1.0 + slope * slope);
  float mu0 = (dot(n, nsMoonLight) + slope * el) * inv;
  float mu = max(0.03, (n.z + slope * east.z) * inv);
  // the Sun is half a degree wide and one pixel covers a range of ground: soften the terminator
  float w = 0.006 + 0.35 * min(aa, 0.2);
  mu0 = 0.5 * (mu0 + sqrt(mu0 * mu0 + w * w)) - 0.5 * w * smoothstep(0.0, -0.2, dot(n, nsMoonLight));
  mu0 = max(mu0, 0.0) * smoothstep(-0.16, 0.02, dot(n, nsMoonLight));
  // Lommel-Seeliger (flat at full moon) sliding to Lambert at large phase angles (McEwen)
  float disc = nsMoonP.z * 2.0 * mu0 / (mu0 + mu) + (1.0 - nsMoonP.z) * mu0;
  vec3 c = alb * (disc * nsMoonP.y + vec3(0.78, 0.93, 1.12) * (nsEarthshine * nsMoonP.w));
  return vec4(c * cov, cov);
}

vec3 nsSunDisc(vec3 dir, float pixelAngle) {
  float R = nsSunR * nsSunScale;
  vec3 d = dir - nsSunC;
  if (dot(d, d) > 2.2 * (R + pixelAngle) * (R + pixelAngle)) return vec3(0.0);
  float rr = length(vec2(dot(d, nsSunX), dot(d, nsSunY))) / R;
  float cov = clamp((1.0 - rr) * R / pixelAngle + 0.5, 0.0, 1.0);
  float mu = sqrt(max(1e-4, 1.0 - min(rr * rr, 1.0)));
  vec3 a = vec3(0.397, 0.503, 0.652);                 // I = mu^a, mean 2 / (a + 2)
  return pow(vec3(mu), a) * (a + 2.0) * 0.5 * cov;
}
`;

// linear sRGB (luminance 1) of a star of colour index B-V
function starColour(bv) {
  const T = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));      // Ballesteros
  // black body -> CIE xy (Kim et al.), 1667..25000 K
  const t = Math.min(25000, Math.max(1700, T)), a = 1e3 / t;
  const x = t < 4000 ? -0.2661239 * a ** 3 - 0.2343589 * a * a + 0.8776956 * a + 0.17991 : -3.0258469 * a ** 3 + 2.1070379 * a * a + 0.2226347 * a + 0.24039;
  const y = t < 2222 ? -1.1063814 * x ** 3 - 1.3481102 * x * x + 2.18555832 * x - 0.20219683
    : t < 4000 ? -0.9549476 * x ** 3 - 1.37418593 * x * x + 2.09137015 * x - 0.16748867
      : 3.081758 * x ** 3 - 5.8733867 * x * x + 3.75112997 * x - 0.37001483;
  const X = x / y, Z = (1 - x - y) / y;
  const c = [3.2406 * X - 1.5372 - 0.4986 * Z, -0.9689 * X + 1.8758 + 0.0415 * Z, 0.0557 * X - 0.204 + 1.057 * Z].map(v => Math.max(0, v));
  const L = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return c.map(v => v / L);
}

// stars.bin -> { cells: Float32Array(rg), list: Float32Array(rgba), listH, max }
function buildStarTables(buf) {
  const b = new Uint8Array(buf), n = b.length >> 3, D = Math.PI / 180;
  const cells = Array.from({ length: 6 * CELLS * CELLS }, () => null);
  for (let i = 0; i < n; i++) {
    const o = i * 8, ra = (b[o] | b[o + 1] << 8 | b[o + 2] << 16) / 16777216 * 360 * D, de = ((b[o + 3] | b[o + 4] << 8 | b[o + 5] << 16) / 16777215 * 180 - 90) * D;
    const mag = b[o + 6] / 25 - 2, bv = b[o + 7] / 80 - 0.5;
    // units: 1 = 1e-5 of the mean surface brightness of the full Moon; flux of magnitude 0 in those units times steradians
    const flux = 5.13e-5 * 10 ** (-0.4 * mag);
    const c = starColour(bv).map(v => Math.min(255, Math.round(v * 128))), pack = c[0] * 65536 + c[1] * 256 + c[2];
    const x = Math.cos(de) * Math.cos(ra), y = Math.cos(de) * Math.sin(ra), z = Math.sin(de);
    const F = [[y, z, x], [y, z, -x], [z, x, y], [z, x, -y], [x, y, z], [x, y, -z]];
    for (let f = 0; f < 6; f++) {
      const [p, q, w] = F[f];
      if (w < 0.5) continue;
      const u = p / w, v = q / w;
      // the gnomonic plane stretches by 1/w^2 radially: a safe margin
      const m = (flux < FAINT ? REACH / 2 : REACH) / (w * w) * 1.03;
      const at = t => Math.floor((t * 0.5 + 0.5) * CELLS);
      const x0 = Math.max(0, at(u - m)), x1 = Math.min(CELLS - 1, at(u + m)), y0 = Math.max(0, at(v - m)), y1 = Math.min(CELLS - 1, at(v + m));
      for (let j = y0; j <= y1; j++) for (let i2 = x0; i2 <= x1; i2++) (cells[(j * 6 + f) * CELLS + i2] ||= []).push(u, v, flux, pack);
    }
  }
  let total = 0, max = 0;
  for (const c of cells) if (c) { total += c.length / 4; max = Math.max(max, c.length / 4); }
  const listH = Math.max(1, Math.ceil(total / LIST_W)), list = new Float32Array(LIST_W * listH * 4), idx = new Float32Array(cells.length * 2);
  let k = 0;
  cells.forEach((c, i) => { idx[i * 2] = k; if (c) { list.set(c, k * 4); idx[i * 2 + 1] = c.length / 4; k += c.length / 4; } });
  return { cells: idx, list, listH, max, count: n, entries: total };
}

const V0 = a => 10 ** (-0.4 * (0.026 * a + 4e-9 * a ** 4));        // Moon's brightness against phase angle (deg), 1 at full
const lunarLambert = a => Math.min(1, Math.max(0, 1 - 0.019 * a + 0.242e-3 * a * a - 1.46e-6 * a ** 3));
// mean of the disc function over the whole disc, for a uniform Moon
function discMean(alpha, L) {
  const N = 24; let s = 0;
  const a0 = alpha - Math.PI / 2, span = Math.PI - alpha;
  if (span <= 1e-4) return 0;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const lon = a0 + span * (i + 0.5) / N, lat = (j + 0.5) / N * Math.PI / 2;
    const mu = Math.cos(lat) * Math.cos(lon), mu0 = Math.cos(lat) * Math.cos(lon - alpha);
    s += (L * 2 * mu0 / (mu0 + mu) + (1 - L) * mu0) * mu * Math.cos(lat);
  }
  return s * span / N * (Math.PI / 2) / N * 2 / Math.PI;
}

/**
 * createNightSky({THREE, assets?}) -> { glsl, uniforms, update(bodies), ready, dispose }
 * assets: optional { moon, relief, milkyway, stars } URLs (data: or blob: URLs work), or a base URL string.
 */
function createNightSky({ THREE, assets } = {}) {
  const url = (k, f) => assets?.[k] || (k === 'stars' ? mapFile : textureFile)('sky/' + f);
  const dot1 = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
  const float = (data, w, h, format) => {
    const t = new THREE.DataTexture(data, w, h, format, THREE.FloatType);
    t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t;
  };
  const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), u = value => ({ value });
  const uniforms = {
    nsStarCells: u(float(new Float32Array(2), 1, 1, THREE.RGFormat)), nsStarList: u(float(new Float32Array(4), 1, 1, THREE.RGBAFormat)),
    nsMilkyWay: u(dot1(0, 0, 0)), nsMoonMap: u(dot1(60, 58, 54)), nsMoonRelief: u(dot1(128, 128, 128)),
    nsWorldFromEq: u(new THREE.Matrix3()), nsGalFromEq: u(new THREE.Matrix3().set(...GAL)),
    nsMoonC: u(v3(0, -1, 0)), nsMoonX: u(v3(1)), nsMoonY: u(v3(0, 0, 1)), nsMoonLight: u(v3(0, 0, 1)), nsMoonP: u(new THREE.Vector4(0.0045, 1, 1, 0)),
    nsSunC: u(v3(0, 1, 0)), nsSunX: u(v3(1)), nsSunY: u(v3(0, 0, 1)), nsSunR: u(0.00465),
    nsMoonScale: u(1), nsSunScale: u(1), nsStarGain: u(0.5), nsMilkyWayGain: u(1), nsEarthshine: u(0.0012), nsMoonReliefGain: u(0.36),
    nsTwinkle: u(0.25), nsTime: u(0),
  };
  const swap = (k, t) => { const old = uniforms[k].value; uniforms[k].value = t; old.dispose(); };
  const picture = (k, href, srgb, wrap) => new THREE.TextureLoader().loadAsync(href).then(t => {
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true;
    if (wrap) t.wrapS = THREE.RepeatWrapping;
    t.needsUpdate = true; swap(k, t);
  });
  const stats = {};
  const ready = Promise.all([
    picture('nsMoonMap', url('moon', 'moon.webp'), true),
    picture('nsMoonRelief', url('relief', 'moon_relief.webp'), false),
    picture('nsMilkyWay', url('milkyway', 'milkyway.webp'), false, true),
    fetch(url('stars', 'stars.dat')).then(r => { if (!r.ok) throw new Error('stars.dat ' + r.status); return r.arrayBuffer(); }).then(buf => {
      const t = buildStarTables(buf);
      swap('nsStarCells', float(t.cells, 6 * CELLS, CELLS, THREE.RGFormat));
      swap('nsStarList', float(t.list, LIST_W, t.listH, THREE.RGBAFormat));
      Object.assign(stats, { stars: t.count, entries: t.entries, max: t.max });
    }),
  ]).then(() => stats);

  // disc axes with the vertical squash of refraction folded in: (dir - centre) . axis gives the unsquashed offset
  const cx = v3(), cu = v3();
  const axes = (outC, outX, outY, dir, x, y, squash) => {
    cx.copy(dir); outC.copy(cx);
    cu.set(0, 1, 0).addScaledVector(cx, -cx.y);
    const l = cu.length(), k = 1 / squash - 1;
    outX.copy(x); outY.copy(y);
    if (l > 1e-3) { cu.divideScalar(l); outX.addScaledVector(cu, k * cu.dot(outX)); outY.addScaledVector(cu, k * cu.dot(outY)); }
  };
  const sx = v3(), sy = v3();
  function update(b) {
    const U = uniforms;
    U.nsWorldFromEq.value.fromArray(b.siderealElements);
    axes(U.nsMoonC.value, U.nsMoonX.value, U.nsMoonY.value, b.moonDir, b.moonAxisX, b.moonAxisY, b.moonSquash);
    U.nsMoonLight.value.copy(b.moonLightLocal);
    const deg = b.moonPhaseAngle * 180 / Math.PI, L = lunarLambert(deg), m = discMean(b.moonPhaseAngle, L);
    U.nsMoonP.value.set(Math.sin(b.moonAngularRadius), m > 0 ? Math.min(1, V0(deg) / m) : 0, L, 1 - b.moonPhase);
    // any perpendicular pair will do for the Sun
    sx.set(-b.sunDir.z, 0, b.sunDir.x); if (sx.lengthSq() < 1e-8) sx.set(1, 0, 0); sx.normalize();
    sy.crossVectors(sx, cx.copy(b.sunDir)).normalize();
    axes(U.nsSunC.value, U.nsSunX.value, U.nsSunY.value, b.sunDir, sx, sy, b.sunSquash);
    U.nsSunR.value = Math.sin(b.sunAngularRadius);
  }
  const dispose = () => { for (const k of ['nsStarCells', 'nsStarList', 'nsMilkyWay', 'nsMoonMap', 'nsMoonRelief']) uniforms[k].value.dispose(); };
  return { glsl, uniforms, update, ready, dispose, stats };
}

/* ============ Sky =========================================================================================================== */
// Sky, clouds, light and haze. See ../CONTRACT.md. Works on three r160 and r185, WebGL2 only.

const KM = 3.048e-4, RGCoreSky = 6371;
const QUALITYCoreSky = {   // march = share of the screen each way, hist = remembered picture, steps through cloud, light samples
  // phone, and lite for graphics built into the processor (Intel UHD 620 class); pixels = largest scene target to use with them
  phone:  { march: .26, hist: .52, steps: 30, light: 2, frox: [18, 20, 18], fsteps: 7, reach: 70, shadow: 128, every: 8, sky: 6, bloom: 2, pixels: 3.3e5 },
  lite:   { march: .24, hist: .48, steps: 38, light: 3, frox: [24, 16, 20], fsteps: 8, reach: 80, shadow: 160, every: 8, sky: 4, bloom: 2, pixels: 7.5e5 },
  low:    { march: .22, hist: .44, steps: 46, light: 3, frox: [32, 20, 24], fsteps: 10, reach: 90,  shadow: 192, every: 6 },
  medium: { march: .33, hist: .66, steps: 66, light: 4, frox: [48, 28, 28], fsteps: 14, reach: 130, shadow: 256, every: 4 },
  high:   { march: .50, hist: 1,   steps: 96, light: 5, frox: [80, 45, 32], fsteps: 18, reach: 170, shadow: 384, every: 3 },
  ultra:  { march: 1,   hist: 1,   steps: 140, light: 6, frox: [96, 54, 40], fsteps: 26, reach: 200, shadow: 512, every: 2 },
};
// a first guess from the name of the graphics chip; measure frame time after that and step down if it is slow
function guessQuality(renderer) {
  const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), n = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  if (/mali|adreno|powervr|videocore|xclipse|immortalis/i.test(n) || (/apple/i.test(n) && navigator.maxTouchPoints > 1) || (navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 700)) return 'phone';
  if (/swiftshader|llvmpipe|basic render/i.test(n)) return 'lite';
  if (/intel/i.test(n)) return /\barc\b/i.test(n) ? 'medium' : /iris.*xe/i.test(n) ? 'low' : 'lite';
  if (/rtx|radeon.*rx|apple m\d+ (pro|max|ultra)/i.test(n)) return 'high';
  if (/radeon.*(graphics|vega)/i.test(n)) return 'low';
  return 'medium';
}
const ssCoreSky = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, mixCoreSky = (a, b, t) => a + (b - a) * t;

// the same air as the shader, on the CPU, for the light everything else in the scene uses
const RAY = [5.802e-3, 13.558e-3, 33.1e-3], OZ = [.65e-3, 1.881e-3, .085e-3];
function trans(h, mu, haze) {
  h = Math.max(h, 0); const r = RGCoreSky + h, hz = -Math.sqrt(1 - (RGCoreSky / r) ** 2), vis = ssCoreSky(hz - .0062, hz + .0062, mu); if (!vis) return [0, 0, 0];
  mu = Math.max(mu, hz + .0005); const d = -r * mu + Math.sqrt(r * r * (mu * mu - 1) + 6471 ** 2), od = [0, 0, 0]; let p = 0;
  for (let i = 1; i <= 32; i++) { const t = d * (i / 32) ** 2, m = (t + p) / 2, dt = t - p; p = t; const H = Math.sqrt(r * r + m * m + 2 * r * mu * m) - RGCoreSky, a = Math.exp(-H / 8), b = 4.44e-3 * Math.exp(-H / 1.25) * haze, o = Math.max(0, 1 - Math.abs(H - 25) / 15); for (let k = 0; k < 3; k++) od[k] += dt * (RAY[k] * a + b + OZ[k] * o); }
  return od.map(x => vis * Math.exp(-x));
}

function createSkyCoreSky({ THREE, renderer, quality = 'medium', assets, pano = false }) {
  const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), V4 = (x = 0, y = 0, z = 0, w = 0) => new THREE.Vector4(x, y, z, w), V2 = (x = 0, y = 0) => new THREE.Vector2(x, y);
  const { HalfFloatType: HF, LinearFilter: LF, RepeatWrapping: RW, ClampToEdgeWrapping: CE } = THREE;
  const night = createNightSky(assets ? { THREE, assets } : { THREE }), gl = renderer.getContext();
  const rt = (w, h, n = 1, o = {}) => { const t = new THREE.WebGLRenderTarget(w, h, { type: HF, depthBuffer: false, minFilter: LF, magFilter: LF, ...(n > 1 ? { count: n } : {}), ...o });
    if (n > 1 && !t.textures && !Array.isArray(t.texture)) { t.dispose(); return new THREE.WebGLMultipleRenderTargets(w, h, n, { type: HF, depthBuffer: false, minFilter: LF, magFilter: LF, ...o }); } return t; };
  const tex = (t, i = 0) => t.textures ? t.textures[i] : Array.isArray(t.texture) ? t.texture[i] : t.texture;
  const env = { hour: 12, month: 7, day: 15, year: 1928, sunDir: V3(0, 1, 0), moonDir: V3(0, -1, 0), keyDir: V3(0, 1, 0), keyColor: new THREE.Color(), keyIsMoon: 0, keyShade: 1, skyColor: new THREE.Color(), horizonColor: new THREE.Color(), groundColor: new THREE.Color(),
    wind: V2(), gust: 0, windTime: V2(), windSpeed: 0, windMean: 0, windFrom: 0, sea: V2(), skyPano: null, hazeColor: new THREE.Color(), hazeDensity: 1e-6, cloudShadow: { texture: null, matrix: new THREE.Matrix4() }, cover: 0, rain: 0, snowfall: 0, fog: 0, storm: 0, wet: 0, snow: 0, puddle: 0, frost: 0, lightning: { power: 0, pos: V3() }, exposure: 1 };
  const PW = 256, PH = 128, ROWS = 16; let row = -1;
  const T = { ...(pano ? { pano: rt(PW, PH, 1, { wrapS: RW, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }) } : {}), trans: rt(256, 64), ms: rt(32, 32), sky: rt(256, 160), map: rt(1024, 1024, 1, { wrapS: RW, wrapT: RW, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }), storm: rt(256, 256, 2) };
  tex(T.sky).wrapS = RW;
  const vol = new THREE.WebGL3DRenderTarget(128, 128, 128, { depthBuffer: false }); Object.assign(vol.texture, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, minFilter: LF, magFilter: LF, wrapS: RW, wrapT: RW, wrapR: RW });
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
  const f = v => ({ value: v }), U = {
    uHaze: f(1), tTrans: f(tex(T.trans)), tMS: f(tex(T.ms)), tSky: f(tex(T.sky)), tMap: f(tex(T.map)), tVol: f(vol.texture), tStormA: f(tex(T.storm, 0)), tStormB: f(tex(T.storm, 1)), tShadow: f(null), tGlow: f(black), tTown: f(black), uTown: f(0),
    uAlt: f(0), uDip: f(0), uCamH: f(0), uSun: f(V3()), uMoon: f(V3()), uSunE: f(V3()), uMoonE: f(V3()), uGlowAmb: f(V3()), uZ: f(0),
    uLow: f(V4()), uLow2: f(V4()), uMid: f(V4()), uHigh: f(V4()), uOff: f(V4()), uOffH: f(V4()), uStormMap: f(V3(0, 0, 1 / 260)), uCam: f(V3()), uTime: f(0), uPix: f(1e-3), uKey: f(V3(0, 1, 0)), uKeyE: f(V3()), uShMap: f(V4()), uShDir: f(V3(0, 1, 0)), uShTop: f(3), uShBot: f(0),
    uCell: f(Array.from({ length: 8 }, () => V4())), uCell2: f(Array.from({ length: 8 }, () => V4())), uCells: f(0), uAloft: f(V2(1, 0)), uSpat: f(V4()), uSpat2: f(V4()),
    uInvP: f(new THREE.Matrix4()), uCamR: f(new THREE.Matrix3()), uFrox: f(V3()), uFar: f(140), uFog: f(V2()), uSmoke: f(new THREE.Vector4(0, 0, .45, 3.4)), uTownAt: f(V2(-600 * KM, 800 * KM)), uFrame: f(0), uKeyMoon: f(0), uSteps: f(64), uRain: f(0), uWetAir: f(0), tRoof: f(black), tFroxA: f(null), tFroxB: f(null),
    tDepth: f(null), tColor: f(null), uAmbUp: f(V3()), uAmbFog: f(V3()), uAmbHz: f(V3()), uAmbDn: f(V3()), uHalo: f(V3(1, 1, 1)), uLightN: f(5), uReach: f(150), uHasDepth: f(1), uKeyY: f(1), uJit: f(V2()), uRes: f(V2()), uGlowM: f(new THREE.Matrix4()), uGlowC: f(V3()), uThrough: f(0), uLit: f(V4()), uViewRows: f(new THREE.Matrix3()),
    tNew: f(null), tNewZ: f(null), tOld: f(null), tOldZ: f(null), uPrevVP: f(new THREE.Matrix4()), uMove: f(V3()), uHRes: f(V2()), uKeep: f(.93), uPhase: f(0), tCloud: f(null), tCloudZ: f(null), uFwd: f(V3()), uSpace: f(V4(9, 1.6, 900, 0)), uCRes: f(V2()),
    tSrc: f(null), tAdd: f(null), tBloom: f(null), tWide: f(null), uWide: f(0), uTex: f(V2()), uFirst: f(0), uCeil: f(60), uMix: f(.6), uExp: f(1), uBloom: f(.05), uNight: f(0), ...night.uniforms };
  const froxSteps = f(16), scene = new THREE.Scene(), cam = new THREE.Camera(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; scene.add(quad);
  const M = (frag, extra) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: extra ? { ...U, ...extra } : U, vertexShader: VERT, fragmentShader: frag, depthTest: false, depthWrite: false, toneMapped: false });
  const mats = { trans: M(TRANS_FRAG), ms: M(MS_FRAG), sky: M(SKY_FRAG), vol: M(VOL_FRAG), map: M(MAP_FRAG), storm: M(STORM_FRAG), shadow: M(SHADOW_FRAG), frox: M(FROX_FRAG, { uSteps: froxSteps }), march: M(MARCH_FRAG), taa: M(TAA_FRAG), comp: M(COMP_FRAG(night.glsl)), down: M(DOWN_FRAG), up: M(UP_FRAG), ...(pano ? { pano: M(PANO_FRAG, { uHasDepth: { value: 0 }, uPix: { value: .02 }, uSteps: { value: 34 }, uLightN: { value: 2 }, uReach: { value: 60 }, uJit: { value: V2() } }) } : {}), tone: M(TONE_FRAG), copy: M(COPY_FRAG), eye: M(EYE_FRAG) }, eye = createEye(renderer, new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })); U.uMeter = f(1); mats.eye.uniforms.uMeter = U.uMeter; U.uGlow = f(0); mats.tone.uniforms.uGlow = U.uGlow;
  const pass = (m, target, layer = 0) => { quad.material = m; m.uniformsNeedUpdate = true; renderer.setRenderTarget(target, layer); renderer.render(scene, cam); };
  const stormAt = V3(0, 0, 1 / 260); let Q, qName, S = null, size = V2(), frame = 0, lastHaze = -1, built = false, prev = null, cut = true;

  function build() { built = true; const old = renderer.getRenderTarget();
    for (let z = 0; z < 128; z++) { U.uZ.value = (z + .5) / 128; pass(mats.vol, vol, z); }
    mips(); pass(mats.map, T.map); renderer.setRenderTarget(old); }
  function mips() { renderer.setRenderTarget(null); const h = renderer.properties.get(vol.texture).__webglTexture; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, h); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAX_LEVEL, 7); gl.generateMipmap(gl.TEXTURE_3D); gl.bindTexture(gl.TEXTURE_3D, null); renderer.resetState(); }
  function setQuality(n) { qName = n; Q = QUALITYCoreSky[n]; size.set(0, 0); }
  function resize(w, h) { size.set(w, h); if (S) for (const t of S.all) t.dispose(); const c = (k, m = 1) => Math.max(8, Math.ceil(k * m)); S = {};
    const mw = c(w, Q.march), mh = c(h, Q.march), hw = c(w, Q.hist), hh = c(h, Q.hist); S.march = rt(mw, mh, 2); S.hist = [rt(hw, hh, 2), rt(hw, hh, 2)]; S.frox = rt(Q.frox[0] * Q.frox[2], Q.frox[1], 2); S.shadow = rt(Q.shadow, Q.shadow); S.hdr = rt(w, h); S.bloom = []; S.up = [];
    for (let i = 0, k = Q.bloom || 1, x = w / k | 0, y = h / k | 0; i < 6; i++) { x = Math.max(2, x >> 1); y = Math.max(2, y >> 1); S.bloom.push(rt(x, y)); S.up.push(rt(x, y)); }
    S.all = [S.march, ...S.hist, S.frox, S.shadow, S.hdr, ...S.bloom, ...S.up]; cut = true;
    U.uRes.value.set(mw, mh); U.uHRes.value.set(hw, hh); U.uFrox.value.set(...Q.frox); froxSteps.value = Q.fsteps; U.uSteps.value = Q.steps; U.uLightN.value = Q.light; U.uReach.value = Q.reach; U.tShadow.value = tex(S.shadow); U.tFroxA.value = tex(S.frox, 0); U.tFroxB.value = tex(S.frox, 1); env.cloudShadow.texture = tex(S.shadow); }

  const sky = { env, night, eye, params: { haze: 1, smoke: 0, exposure: 1, bloom: 1, moonlight: 1, moonSize: 1, nightTint: 1, stars: 1, autoExposure: true, wind: null }, uniforms: U, timing: {}, get quality() { return qName; }, setQuality, cut() { cut = true; } };
  const ex = { v: 0 }; let drift = { l: V2(), m: V2(), h: V2(), churn: 0 };

  // W = weather.now (CONTRACT.md); date = {year, month, day, hour}; spatial = weather.spatial
  sky.update = (dt, camera, date, W, spatial = {}) => {
    const B = bodies(date); sky.bodies = B; Object.assign(env, date); env.sunDir.copy(B.sunDir); env.moonDir.copy(B.moonDir); night.update(B); if (night.uniforms.nsTime) night.uniforms.nsTime.value += dt;
    const haze = mixCoreSky(.8, 6, W.haze ** 1.4), cy = Math.max(camera.position.y * KM, .002), sy = B.sunDir.y, my = B.moonDir.y; U.uHaze.value = haze;
    const phase = 10 ** (-.4 * (B.moonMagnitude + 12.73)), dark = ssCoreSky(-.07, -.17, sy), sunE = 10, moonE = .62 * Math.min(1.1, phase ** .7) * dark * sky.params.moonlight;
    U.uSunE.value.set(sunE, sunE * .97, sunE * .93); { const w = 1 - ssCoreSky(.07, .30, my); U.uMoonE.value.set(moonE * (.42 + .45 * w), moonE * (.82 - .09 * w), moonE * (1.14 - .54 * w)); }      // high up its light looks blue to an eye used to the dark; near the horizon the air reddens it like the sun's (blue light through that much air came out green)
    U.uSun.value.copy(env.sunDir); U.uMoon.value.copy(env.moonDir); const isMoon = sy < -.085 ? 1 : 0; env.keyIsMoon = isMoon; U.uKeyMoon.value = isMoon;
    env.keyDir.copy(isMoon ? env.moonDir : env.sunDir); U.uKey.value.copy(env.keyDir); U.uKeyE.value.copy(isMoon ? U.uMoonE.value : U.uSunE.value);
    U.uShDir.value.copy(env.keyDir); if (U.uShDir.value.y < .17) { const k = U.uShDir.value; const l = Math.hypot(k.x, k.z) || 1, c = Math.sqrt(1 - .17 * .17) / l; k.set(k.x * c, .17, k.z * c); }
    // air wind, the ground's memory
    const ow = sky.params.wind, wx = ow ? -Math.sin(ow.from * Math.PI / 180) * ow.speed : W.wind.x, wz = ow ? Math.cos(ow.from * Math.PI / 180) * ow.speed : -W.wind.y, gu = .5 + .5 * Math.sin(U.uTime.value * .53 + Math.sin(U.uTime.value * .19) * 3) * Math.sin(U.uTime.value * .31 + 1.7); U.uTime.value += dt;
    env.gust = (ow?.gust ?? W.wind.gust) * gu; env.wind.set(wx, wz).multiplyScalar(1 + env.gust * .8);
    env.windSpeed = env.wind.length(); env.windMean = Math.hypot(wx, wz); env.windFrom = (Math.atan2(-wx, wz) / Math.PI * 180 + 360) % 360;   // compass bearing the wind comes from; three.js z points south
    { const k = cut ? 1 : 1 - Math.exp(-dt / 40); env.sea.x += (wx - env.sea.x) * k; env.sea.y += (wz - env.sea.y) * k; }   /* waves take their time to build and to die down */ env.windTime.x += env.wind.x * dt; env.windTime.y += env.wind.y * dt;
    const ax = W.wind.aloftX, az = -W.wind.aloftY; drift.l.x += mixCoreSky(wx, ax, .45) * KM * dt; drift.l.y += mixCoreSky(wz, az, .45) * KM * dt; drift.m.x += ax * .8 * KM * dt; drift.m.y += az * .8 * KM * dt; drift.h.x += ax * 1.2 * KM * dt; drift.h.y += az * 1.2 * KM * dt; drift.churn += .0011 * dt * (1 + 2 * W.low.type);
    U.uOff.value.set(drift.l.x, drift.l.y, drift.m.x, drift.m.y); U.uOffH.value.set(drift.h.x, drift.h.y, drift.churn, 0); U.uAloft.value.set(ax, az);
    const L = W.low, base = Math.max(.12, L.base * KM), top = Math.max(base + .12, L.top * KM), cells = W.cells || [];
    U.uLow.value.set(L.cover, L.type, base, top); let cellTop = 0; cells.forEach(c => cellTop = Math.max(cellTop, c.top * KM));
    U.uLow2.value.set(mixCoreSky(15, 34, L.type) * mixCoreSky(.5, 1.15, L.density), 36 * (L.scale || 1), cells.length ? cellTop : 0, mixCoreSky(.07, .24, ssCoreSky(.05, .6, L.type)) * Math.min(1.3, (top - base) / .7));
    U.uMid.value.set(W.mid.cover, W.mid.type, W.mid.height * KM, 0); U.uHigh.value.set(W.high.cover, W.high.type, W.high.height * KM, 0);
    const cx = camera.position.x * KM, cz = camera.position.z * KM; stormAt.set(Math.round(cx / 2.03125) * 2.03125, Math.round(cz / 2.03125) * 2.03125, 1 / 260); /* whole texels, so nothing shifts */ U.uCells.value = Math.min(8, cells.length); let near = 0;
    cells.slice(0, 8).forEach((c, i) => { U.uCell.value[i].set(c.x * KM, -c.y * KM, Math.max(.6, c.r * KM), Math.max(base + .6, c.top * KM)); U.uCell2.value[i].set(c.anvil, c.rain, c.lightning, (typeof c.id === 'number' ? c.id : i) * .137 % 7); near = Math.max(near, Math.exp(-Math.max(0, Math.hypot(c.x * KM - cx, -c.y * KM - cz) - c.r * KM) / 12)); });
    U.uSpat.value.set((spatial.shoreX ?? 4000) * KM, (spatial.lakeBreeze || 0), ((spatial.frontX ?? 0) - (spatial.shoreX ?? 4000)) * KM * (spatial.lakeBreeze ? 1 : 0), spatial.clearWest || 0); U.uSpat2.value.set(cx, spatial.lakeEffect || 0, 0, 0);
    U.uRain.value = Math.max(W.rain, W.snowfall, cells.reduce((a, c) => Math.max(a, c.rain), 0)); U.uWetAir.value = Math.max(W.rain, W.snowfall); U.uFog.value.set(W.fog.density ** 2 * 14, Math.max(.03, W.fog.top * KM));
    // haze by the weather, per km: on a clear day the towers show from the hills far out, on a muggy one they fade within a few miles. params.smoke = 0 before the town burned coal
    const damp = Math.max(0, W.haze - .1), town_ = Math.hypot(camera.position.x + 600, camera.position.z - 800) * KM / 3.4; U.uSmoke.value.x = (.002 + .10 * damp) * sky.params.haze; U.uSmoke.value.y = (.12 + .50 * damp) * sky.params.smoke * sky.params.haze;
    // light for everything else
    const above = ssCoreSky(base + (top - base) * .5, top, cy), shadeC = 1 - (1 - above) * ssCoreSky(.55, 1, L.cover) * .93, thin = 1 - .55 * W.mid.cover * (1 - W.mid.type * .5) - .15 * W.high.cover; env.keyShade = Math.max(.03, (1 - (1 - above) * L.cover * .92) * thin);
    const k = trans(cy, env.keyDir.y, haze), E = U.uKeyE.value; env.keyColor.setRGB(E.x * k[0], E.y * k[1], E.z * k[2]);
    // sky brightness from two rings of single scattering with a lift for the rest
    const lum = (el) => { const o = [0, 0, 0], n = 7, s = Math.sin(el), path = Math.min(1 / Math.max(s, .035), 26); for (let i = 0; i < n; i++) { const H = cy + (i + .5) * 2.4, dh = 2.4 * path; for (const [e, m] of [[U.uSunE.value, sy], [U.uMoonE.value, my]]) { const tr = trans(H, m, haze), mm = ssCoreSky(-.11, .12, m) ; const r = Math.exp(-H / 8), a = 3.996e-3 * haze * Math.exp(-H / 1.25);
      const ep = [e.x, e.y, e.z]; for (let c = 0; c < 3; c++) { const sc = (RAY[c] * r + a * .8), at = Math.exp(-(RAY[c] * 8 * (Math.exp(-cy / 8) - r) + 4.44e-3 * haze * 1.25 * (Math.exp(-cy / 1.25) - Math.exp(-H / 1.25))) * path); o[c] += ep[c] * sc * dh * at * (tr[c] * .075 + mm * mm * [.010, .017, .030][c]); } } } return o; };
    const up = lum(1.1).map(x => x * 2.6), hz = lum(.12).map(x => x * 1.7), key = [E.x * k[0], E.y * k[1], E.z * k[2]], gy = Math.max(env.keyDir.y, 0), town = sky.glow ? sky.glow.amb : 0, air = [.0014, .0024, .0040].map(x => x * dark);
    const grey = 1 - shadeC, cl = key.map((e, i) => (e * gy * .10 + up[i] * .55 + hz[i] * .12) * (1 - .35 * near)); { const g = (cl[0] + cl[1] + cl[2]) / 3; for (let i = 0; i < 3; i++) cl[i] = mixCoreSky(cl[i], g * [.94, 1, 1.07][i], .8); }   // underside of a full deck
    const tn = sky.glow?.zenith || [0, 0, 0], th = sky.glow?.horizon || tn, A = up.map((u, i) => mixCoreSky(u, cl[i], grey) + air[i] + tn[i] * (1 + 1.5 * grey)), H = hz.map((u, i) => mixCoreSky(u, cl[i] * .9, grey) + air[i] + th[i] * (1 + grey));      // clouds send the town's light back down
    env.skyColor.setRGB(...A); env.horizonColor.setRGB(...H); const alb = mixCoreSky(.13, .62, W.snow); const gr = A.map((u, i) => alb * (u * .8 + H[i] * .2 + key[i] * gy * env.keyShade / Math.PI)); env.groundColor.setRGB(gr[0] * 1.05, gr[1], gr[2] * .85);
    const fill = 1 + 1.8 * Math.min(1, moonE * Math.max(my, 0) * 6);   // moonlight passed on from cloud to cloud
    U.uAmbUp.value.set(...up.map((u, i) => u * .8 + hz[i] * .25 + air[i] * fill)); U.uAmbHz.value.set(...hz.map((u, i) => u + air[i] * fill)); const lowc = above > .5 ? up.map((u, i) => alb * u * .8 + key[i] * gy * .03) : gr; U.uAmbDn.value.set(...lowc);
    U.uAmbFog.value.set(...A.map((v, i) => v * .5 + H[i] * .5)); env.hazeColor.setRGB(...H); env.hazeDensity = (4.4e-3 * haze + .012 + U.uFog.value.x + (U.uSmoke.value.x + U.uSmoke.value.y * Math.exp(-town_ * town_)) * Math.exp(-cy / U.uSmoke.value.z)) * KM; env.cover = Math.max(L.cover, W.mid.cover * .8); env.rain = W.rain; env.snowfall = W.snowfall; env.fog = W.fog.density; env.storm = near; for (const n of ['wet', 'snow', 'puddle', 'frost']) env[n] = W[n];
    const lt = env.lightning; U.uLit.value.set(lt.pos.x * KM, lt.pos.y * KM, lt.pos.z * KM, lt.power * 7 / Math.max(1, env.exposure * .6));
    if (sky.glow) { U.tGlow.value = sky.glow.texture; U.uGlowM.value.copy(sky.glow.matrix); U.uGlowC.value.set(...sky.glow.color); U.uThrough.value = sky.glow.through ?? 0; U.uGlowAmb.value.set(sky.glow.color[0], sky.glow.color[1], sky.glow.color[2]).multiplyScalar(.10 * (sky.glow.here ?? .3)); }
    // the eye: how bright a grey card would be, and how far the eye bothers to adapt
    const Y = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2], see = Y(key) * Math.max(gy, .12) * env.keyShade / Math.PI * .5 + Y(A) * .55 + Y(H) * .45 + 6e-4; const moonlit = isMoon * ssCoreSky(.02, .25, moonE * Math.max(my, 0) * 3); const want = Math.min(mixCoreSky(20, mixCoreSky(8, 2.6, moonlit), dark), .50 * (1 + 1.1 * grey) / see ** .80 * .9); ex.v = ex.v && !cut ? mixCoreSky(ex.v, want, 1 - Math.exp(-dt * 1.2)) : want; env.exposure = ex.v * sky.params.exposure; if (cut) eye.cut(); env.eye = eye.update(dt, env.exposure, 1 - dark, camera.position); U.uExp.value = env.exposure * env.eye; U.uGlow.value = eye.glow; /* the light of the place and the eye in it: see createEye */ env.lampGain = Math.min(1, 4.2 / env.exposure); U.uNight.value = isMoon * dark * Math.max(sky.params.nightTint, 1.5 * moonlit); /* by moonlight the land goes pale and blue, even under the glow of the town */ U.uBloom.value = mixCoreSky(.04, .16, dark) * sky.params.bloom; U.uWide.value = mixCoreSky(.0, .30, dark) * sky.params.bloom;
    night.uniforms.nsMoonScale.value = sky.params.moonSize; U.uSpace.value.set(.0055 * mixCoreSky(.25, 1.5, 1 - Math.min(1, phase) * ssCoreSky(-.10, .12, my)) * dark * sky.params.stars, 7 * mixCoreSky(.045, 1, ssCoreSky(.10, -.12, sy)), 2600, 0);
  };

  // the finished picture and the scene's depth as one target without extra samples: for small lights by day, the signals at the crossings
  let level__ = null, overlay_ = null; const level_ = scene_ => { if (level__?.depthTexture !== scene_.depthTexture || level__.texture !== S.hdr.texture) { const keep = S.hdr; if (level__) { level__.depthTexture = null; level__.texture = new THREE.Texture(); level__.dispose(); } level__ = new THREE.WebGLRenderTarget(scene_.width, scene_.height, { type: HF, depthTexture: scene_.depthTexture }); level__.texture = keep.texture; renderer.setRenderTarget(level__); /* making it empties the picture it shares */ pass(mats.comp, keep); overlay_.light(keep); } return level__; };

  // reads sceneTarget (linear HDR colour + depthTexture), writes the finished picture to outTarget (null = screen).
  // overlay.light(target): beams of light, laid flat on the picture; overlay.stands(): is there anything to be drawn with the scene's depth? overlay.draw(target): draw it, rain, snow and bolts, with the scene's depth bound.
  const aim = (camera, h) => { camera.updateMatrixWorld(); const cp = camera.position, cy = Math.max(cp.y * KM, .002); U.uCam.value.set(cp.x * KM, cy, cp.z * KM); U.uCamR.value.setFromMatrix4(camera.matrixWorld); U.uInvP.value.copy(camera.projectionMatrixInverse); U.uPix.value = 2 / camera.projectionMatrix.elements[5] / h; U.uFwd.value.set(0, 0, -1).applyMatrix3(U.uCamR.value); U.uAlt.value = cy; U.uCamH.value = cy; U.uDip.value = Math.acos(RGCoreSky / (RGCoreSky + cy)); return cy; };
  sky.render = (sceneTarget, camera, outTarget = null, overlay = null) => {
    const w = sceneTarget.width, h = sceneTarget.height, auto = renderer.autoClear, xr = renderer.xr.enabled; renderer.autoClear = false; renderer.xr.enabled = false; if (!built) build(); if (size.x !== w || size.y !== h) resize(w, h);
    const cp = camera.position, cy = aim(camera, h); U.uFrame.value = frame % 1024;
    U.tDepth.value = sceneTarget.depthTexture; U.tColor.value = sceneTarget.texture;
    if (Math.abs(U.uHaze.value - lastHaze) > .01) { lastHaze = U.uHaze.value; pass(mats.trans, T.trans); pass(mats.ms, T.ms); }
    if (cut || frame % (Q.sky || 1) === 0) pass(mats.sky, T.sky);
    if (cut || frame % Q.every === 1) { U.uStormMap.value.copy(stormAt); pass(mats.storm, T.storm); }   // the map and its place change together
    if (cut || frame % Q.every === ((Q.every >> 1) + 1) % Q.every) { const L = U.uLow.value, any = U.uLow2.value.z > 0, tp = any ? Math.max(U.uLow2.value.z * .8, L.w) : L.w + (L.w - L.z) * .4; U.uShTop.value = tp; U.uShBot.value = L.z * .95; const sz = any ? 90 : 56, tx = sz / Q.shadow, sl = U.uShDir.value, sx = cp.x * KM - sl.x / sl.y * cy, sz2 = cp.z * KM - sl.z / sl.y * cy, gx = Math.round(sx / tx) * tx, gz = Math.round(sz2 / tx) * tx;
      U.uShMap.value.set(gx, gz, 1 / sz, Math.max(.06, 1 - L.x * .9)); pass(mats.shadow, S.shadow);
      const m = 1 / sz * KM; env.cloudShadow.matrix.set(m, -m * sl.x / sl.y, 0, .5 - gx / sz, 0, -m * sl.z / sl.y, m, .5 - gz / sz, 0, 0, 0, 0, 0, 0, 0, 1); }
    pass(mats.frox, S.frox);
    if (pano) { const p = T.pano; if (cut || row < 0) { p.scissorTest = false; pass(mats.pano, p); row = 0; } else { p.scissorTest = true; p.scissor.set(0, row * PH / ROWS, PW, PH / ROWS); pass(mats.pano, p); row = (row + 1) % ROWS; } env.skyPano = tex(p); }
    const J = [[-.25, -.25], [.25, .25], [.25, -.25], [-.25, .25]][frame & 3], full = Q.march === Q.hist; U.uJit.value.set(full ? 0 : J[0], full ? 0 : J[1]); pass(mats.march, S.march);
    const vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, new THREE.Matrix4().copy(camera.matrixWorld).setPosition(0, 0, 0).invert()), pos = V3(cp.x * KM - drift.l.x, cy, cp.z * KM - drift.l.y), o = S.hist[frame & 1], n = S.hist[1 - (frame & 1)];
    const far = prev && pos.distanceTo(prev.pos) > 1.5; U.uKeep.value = cut || !prev || far ? 0 : .935; if (prev) { U.uPrevVP.value.copy(prev.vp); U.uMove.value.subVectors(pos, prev.pos); }
    U.tNew.value = tex(S.march, 0); U.tNewZ.value = tex(S.march, 1); U.tOld.value = tex(o, 0); U.tOldZ.value = tex(o, 1); pass(mats.taa, n); prev = { vp, pos }; U.tCloud.value = tex(n, 0); U.tCloudZ.value = tex(n, 1);
    pass(mats.comp, S.hdr); let src = S.hdr;
    if (overlay) { const late = overlay.lamps() && overlay.stands(); /* the discs of far lamps look at the picture without beams while they are laid on it */ if (!late) overlay.light(S.hdr); if (overlay.stands()) { U.tSrc.value = tex(S.hdr); pass(mats.copy, sceneTarget); if (late) overlay.light(sceneTarget); overlay.draw(sceneTarget); src = sceneTarget; } else if (overlay.small()) { overlay_ = overlay; overlay.draw(level_(sceneTarget)); } }
    let t = src; U.uFirst.value = 1; U.uCeil.value = 26 / U.uExp.value; for (const b of S.bloom) { U.tSrc.value = tex(t); { const k = t === src ? (Q.bloom || 1) * .75 + .25 : 1; U.uTex.value.set(k / t.width, k / t.height); } pass(mats.down, b); U.uFirst.value = 0; t = b; }
    let u = S.bloom[5]; for (let i = 4; i >= 0; i--) { U.tSrc.value = tex(u); U.tAdd.value = tex(S.bloom[i]); U.uTex.value.set(1 / u.width, 1 / u.height); U.uMix.value = .70; pass(mats.up, S.up[i]); u = S.up[i]; }
    U.tBloom.value = tex(u); U.tWide.value = tex(S.up[Q.bloom ? 2 : 3]); U.tSrc.value = tex(src); pass(mats.tone, outTarget); eye.look(t => { U.uMeter.value = env.exposure; U.tSrc.value = tex(S.bloom[5]); pass(mats.eye, t); }); renderer.setRenderTarget(null); renderer.autoClear = auto; renderer.xr.enabled = xr; frame++; cut = false; };
  // Build everything in small pieces so that the page, and the phone, stay alive. Await it before the first frame; step(0..1) reports progress.
  sky.prepare = async (step = () => {}) => {
    const breathe = () => new Promise(r => { let d = 0; const go = () => d++ || r(); requestAnimationFrame(() => setTimeout(go)); setTimeout(go, 120); });
    const drained = async () => { const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); for (let i = 0; i < 400; i++) { await breathe(); if (gl.isContextLost() || gl.clientWaitSync(s, 0, 0) !== gl.TIMEOUT_EXPIRED) break; } gl.deleteSync(s); };
    const into = (t, f) => { const o = renderer.getRenderTarget(), a = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(t); f(); renderer.setRenderTarget(o); renderer.autoClear = a; };
    const all = Object.entries(mats); for (let i = 0; i < all.length; i++) { const [k, m] = all[i]; let p; into(k === 'tone' ? null : T.trans, () => { quad.material = m; p = renderer.compileAsync ? renderer.compileAsync(scene, cam) : renderer.compile(scene, cam); }); await p; await breathe(); step(.6 * (i + 1) / all.length); }
    for (let z = 0, n = 1; z < 128;) { const t = performance.now(), e = Math.min(128, z + n); into(null, () => { for (; z < e; z++) { U.uZ.value = (z + .5) / 128; pass(mats.vol, vol, z); } }); await drained(); if (performance.now() - t < 40) n = Math.min(16, n * 2); step(.6 + .3 * z / 128); }
    into(null, mips); const N = 16, m = T.map; m.texture.generateMipmaps = false; m.scissorTest = true; for (let i = 0; i < N; i++) { m.scissor.set(0, i * 1024 / N, 1024, 1024 / N); if (i === N - 1) m.texture.generateMipmaps = true; into(null, () => pass(mats.map, m)); await drained(); step(.9 + .1 * (i + 1) / N); } m.scissorTest = false;
    built = true; };
  sky.dispose = () => { for (const t of [...Object.values(T), vol, ...(S ? S.all : [])]) t.dispose(); for (const m of Object.values(mats)) m.dispose(); quad.geometry.dispose(); night.dispose(); black.dispose(); };
  sky.__r = renderer; sky.__T = T; sky.ready = night.ready; setQuality(quality); return sky;
}

/* ============ The eye ======================================================================================================= */
// env.exposure is the eye out in the open: it follows sun, clouds and night. This part is what happens to it in the dark by day: under a street, in a shed, a room, a thick wood.
// The finished picture is measured; where most of it stays dark the eye opens, over some seconds; back in the light all is too bright for a moment and settles within a second.
// One eye for the whole game: nobody else may open or close it. Lamps keep one true strength (divide them by env.exposure as before, never by env.eye): against daylight they are dim points, to an open eye they light the place.
// open: how many times wider than outside. sky.eye.under(x, y, z): the game says whether there is a roof over that place.
const EYE = { dim: .085, power: .85, most: 13, outside: 1.5, open: 3.6, close: .7, glow: 2 };      // dim: middle brightness under which it opens; most: widest exposure of all, that of the city by night; outside: how far it may open under the open sky; open, close: seconds; glow: seconds in which the white glare goes
function createEye(renderer, target) {
  const gl = renderer.getContext(), px = new Uint8Array(4); let buf = null, fence = null, frame = 0, turn = 0, was = null, roof = false, now = 2;
  const eye = { open: 1, want: 1, glow: 0, seen: null, hold: null, under: null, params: EYE, get roof() { return roof; }, cut() { now = 2; was = null; },
    /** after the picture is finished: ask for its brightness, without waiting for the answer */
    look(draw) { if (fence) { const s = gl.clientWaitSync(fence, 0, 0); if (s === gl.TIMEOUT_EXPIRED) return; gl.deleteSync(fence); fence = null; if (s !== gl.WAIT_FAILED) { gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); eye.seen = 2 ** (((px[0] + px[1] / 255) / 255 - 1) * 10); eye.fresh = true; } }
      if (frame++ % 3 && !now) return; draw(target); if (!buf) { buf = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf); gl.bufferData(gl.PIXEL_PACK_BUFFER, 4, gl.STREAM_READ); } else gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buf);
      renderer.setRenderTarget(target); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); },
    /** base: exposure out in the open; day: 0 at night, whose look stays as it is under the open sky */
    update(dt, base, day, p) { if (!(turn++ % 6) || now) roof = !!eye.under?.(p.x, -p.z, p.y); if (eye.seen === null) return eye.open;
      if (eye.fresh) { eye.fresh = false; was = was === null || now ? eye.seen : was + (eye.seen - was) * .5; const far = Math.max(1, EYE.most / Math.max(base, .01)), cap = roof ? far : Math.min(far, 1 + (EYE.outside - 1) * day); eye.want = Math.min(cap, Math.max(1, (EYE.dim / Math.max(was, 1e-4)) ** EYE.power)); if (now) { now--; eye.open = eye.hold ?? eye.want; } }
      const a = Math.log(eye.open), b = Math.log(eye.hold ?? eye.want); const glare = day * Math.min(1, Math.max(0, Math.exp(a - b) - 1.15) / 2.6); eye.glow = Math.max(glare, eye.glow * Math.exp(-dt / EYE.glow)); if (eye.glow < .003 || now) eye.glow = 0; eye.open = Math.exp(a + (b - a) * (1 - Math.exp(-dt / (b > a ? EYE.open : EYE.close)))); return eye.open; } };
  return eye;
}

/* ============ Climate of Chicago ============================================================================================ */
// Chicago climate by month (index 0 = January). Pure data. Source keys are in SOURCES.
const SOURCES = {
  nws_normals: 'https://www.weather.gov/lot/ord%5Frfd%5Fmonthly%5Fyearly%5Fnormals',
  lcd6190: 'https://encyclopedia.com/environment/encyclopedias-almanacs-transcripts-and-maps/2001-chicago-ohare-international-airport-illinois-ord',
  isc_chicago: 'https://stateclimatologist.isws.illinois.edu/climate-of-illinois/climate-of-chicago/',
  wiki_climate: 'https://en.wikipedia.org/wiki/Climate_of_Chicago',
  rose_jan: 'https://climate.isws.illinois.edu/statecli/roses/ord_freq_01.pdf',
  rose_apr: 'https://climate.isws.illinois.edu/statecli/roses/ord_freq_04.pdf',
  rose_jul: 'https://climate.isws.illinois.edu/statecli/roses/ord_freq_07.pdf',
  rose_oct: 'https://climate.isws.illinois.edu/statecli/roses/ord_freq_10.pdf',
  severe_hours: 'https://weather.gov/lot/SevereWeatherClimatologyNew',
  lake_breeze: 'https://scilit.com/publications/4fe719f55ee686e5811b3225db4d3182',
  cloud_base: 'https://en.wikipedia.org/wiki/Cloud_base',
  sunset: 'https://www.spc.noaa.gov/publications/corfidi/sunset',
  fire1871: 'https://www.weather.gov/lot/1871fire',
  temp_records: 'https://www.weather.gov/lot/Chicago_temperature_records',
  precip_records: 'https://www.weather.gov/lot/chicago_precipitation_records',
  jan12_1918: 'https://www.usdeadlyevents.com/?p=3480',
  top20: 'https://www.weather.gov/lot/top20events_1900to1999',
  tornado_list: 'https://www.weather.gov/media/lot/severe/chitorlist.pdf',
  blizzard67: 'https://www.weather.gov/lot/67blizzard',
  blizzard67_wiki: 'https://en.wikipedia.org/wiki/1967_Chicago_blizzard',
  top4snow: 'https://www.weather.gov/lot/chicagos_top_four_snowstorms',
  norther_wu: 'https://www.wunderground.com/blog/weatherhistorian/nov-10th-a-day-of-weather-infamy-for-the-great-lake-states-and-the-u.html',
};

const CLIMATE = {
  // 1991-2020 normals, F [nws_normals]
  high: [31.6, 35.7, 47.0, 59.0, 70.5, 80.4, 84.5, 82.5, 75.5, 62.7, 48.4, 36.6],
  low: [18.8, 21.8, 31.0, 40.3, 50.6, 60.8, 66.4, 65.1, 57.1, 45.4, 34.1, 24.4],
  // inches [nws_normals]
  precipIn: [1.99, 1.97, 2.45, 3.75, 4.49, 4.10, 3.71, 4.25, 3.19, 3.43, 2.42, 2.11],
  snowIn: [11.3, 10.7, 5.5, 1.3, 0, 0, 0, 0, 0, 0.2, 1.8, 7.6],
  // days with >= .1 in snow, >= .01 in precipitation, 1991-2020 [wiki_climate, quoting NOAA]
  snowDays: [8.5, 6.4, 4.0, 1.0, 0, 0, 0, 0, 0, 0.2, 1.6, 6.1],
  precipDays: [11.0, 9.4, 10.8, 12.3, 12.5, 11.1, 9.7, 9.4, 8.5, 10.5, 10.0, 10.6],
  // O'Hare Local Climatological Data, 1961-90 table [lcd6190]
  thunderDays: [0.3, 0.5, 2.0, 4.0, 5.1, 6.6, 5.9, 6.0, 4.2, 1.7, 1.1, 0.6],
  heavyFogDays: [1.7, 1.8, 2.2, 0.9, 1.2, 0.6, 0.5, 0.7, 0.4, 0.8, 1.3, 1.9],
  clearDays: [6.8, 6.0, 4.9, 6.0, 7.2, 7.3, 8.0, 8.6, 8.5, 8.6, 5.2, 5.7],
  cloudyDays: [18.0, 15.7, 17.6, 16.4, 13.9, 11.2, 10.1, 10.4, 11.2, 13.3, 17.7, 18.5],
  windMph: [11.6, 11.4, 11.9, 12.0, 10.5, 9.4, 8.6, 8.4, 9.0, 10.2, 11.1, 11.0],
  windFromDeg: [270, 290, 290, 40, 40, 210, 230, 230, 180, 190, 210, 270],
  rh: [72, 72, 70, 65, 64, 66, 68, 71, 71, 69, 72, 76],
  pressureIn: 30.05, // annual mean sea-level pressure [lcd6190]
  // Percent of hours, direction FROM, N clockwise: N NNE NE ENE E ESE SE SSE S SSW SW WSW W WNW NW NNW.
  // The source tables order NW and NNW inconsistently, so those two may be swapped.
  roses: {
    0: [4.07, 2.15, 2.26, 1.56, 1.42, 2.08, 2.87, 3.77, 7.99, 9.29, 9.90, 12.92, 14.25, 9.78, 6.05, 7.93],
    3: [5.57, 9.08, 8.84, 4.90, 4.72, 4.70, 3.73, 4.93, 9.10, 7.12, 7.23, 6.34, 6.97, 5.64, 3.89, 4.86],
    6: [4.27, 8.33, 7.83, 3.92, 3.16, 3.02, 3.35, 4.58, 9.18, 9.10, 11.49, 8.34, 6.36, 4.89, 2.75, 4.00],
    9: [3.97, 3.81, 4.15, 2.44, 2.11, 2.56, 3.46, 6.52, 12.88, 11.08, 9.14, 7.96, 7.84, 7.43, 4.56, 6.54],
  },
};
const DAYS = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
// INFERRED: mean sky cover from clear (0-3 tenths, taken .12), partly cloudy (.55) and cloudy (8-10 tenths, .93) days.
// Annual result .635; the same source reports 5.1 oktas = .64 sunrise to sunset.
CLIMATE.skyCover = CLIMATE.clearDays.map((c, i) => {
  const k = CLIMATE.cloudyDays[i];
  return (c * .12 + (DAYS[i] - c - k) * .55 + k * .93) / DAYS[i];
});

// Dated real weather. segs: [hour offset from t0's midnight, regime]; last entry [hour, null] ends the script.
// temps: [hour offset, F], eased between. `verified` lists what the sources say, `inferred` what was filled in.
const EVENTS = [
  { id: 'fire-1871', date: [1871, 10, 8], label: 'Great Chicago Fire: drought and south-west gale',
    segs: [[0, 'dry-gale'], [39, 'cold-front'], [42, 'stratocumulus'], [54, null]],
    temps: [[-6, 62], [5, 62], [15, 83], [29, 67], [38, 78], [54, 47]], rain: .25,
    sources: ['fire1871'],
    verified: '8 Oct highs low to mid 80s, RH 35-40%, SW wind peaking 35-45 mph; 9 Oct highs upper 70s, still windy, light rain in the evening after the front; 10 Oct below 50 F. 3.55 in rain since 7 July (dry ground).',
    inferred: 'night lows, front at about 15:00 on the 9th, clear sky' },
  { id: 'norther-1911', date: [1911, 11, 11], label: 'Great Blue Norther: 74 F to 13 F',
    segs: [[0, 'warm-sector'], [15, 'squall-line'], [19.5, 'cold-front'], [23, 'stratocumulus'], [32, 'arctic-high'], [56, null]],
    temps: [[-6, 52], [5, 58], [13, 74], [16, 72], [24, 32], [32, 14], [36, 13], [48, 20], [56, 20]],
    sources: ['temp_records', 'norther_wu'],
    verified: 'high/low 74/32 on the 11th and 32/13 on the 12th (NWS); 74 at 1 pm (Weather Underground, which also says 13 by midnight; the NWS daily figures rule that out and are used here).',
    inferred: 'time of the front, thunder, cloud, hours of the 13 F low' },
  { id: 'cold-1912', date: [1912, 1, 7], label: 'Ten days at or below zero',
    segs: [[-24, 'arctic-high'], [48, null]], temps: [[-24, -3], [-16, 6], [7, -16], [15, 3], [31, -8], [39, 6], [48, 0]],
    sources: ['temp_records'], verified: 'low -16 F on 7 Jan 1912; lows at or below zero 4-13 Jan.', inferred: 'daytime temperatures, sky, wind' },
  { id: 'heat-1916', date: [1916, 7, 26], label: 'Heat wave, nights in the 80s',
    segs: [[0, 'hot-haze'], [120, null]],
    temps: [[-6, 78], [5, 81], [15, 96], [29, 81], [39, 98], [53, 81], [63, 100], [77, 81], [87, 102], [101, 81], [111, 98], [120, 82]],
    sources: ['top20'], verified: '26-30 July 1916: five straight nights with minimums in the 80s, highs 89 to 102.', inferred: 'which day had which high' },
  { id: 'blizzard-1918', date: [1918, 1, 6], label: 'Blizzard of January 1918',
    segs: [[-6, 'altostratus'], [1, 'blizzard'], [26, 'stratocumulus'], [44, null]], snowIn: 14.9,
    temps: [[-6, 24], [12, 25], [26, 18], [44, 10]], sources: ['precip_records', 'top20'],
    verified: '14.4 in on 6 Jan, 14.9 in for 6-7 Jan; below freezing 28 Dec to 24 Jan; 42.5 in for the month.', inferred: 'wind, exact temperature and hours' },
  { id: 'blizzard-1918b', date: [1918, 1, 11], label: 'Second blizzard and -14 F',
    segs: [[10, 'blizzard'], [27, 'arctic-high'], [60, null]], snowIn: 9.9,
    temps: [[6, 15], [14, 14], [31, -14], [39, 0], [55, -5], [60, 0]], wind: [310, 32], sources: ['jan12_1918'],
    verified: '-14 F on 12 Jan, sharp north-west wind, about two feet of snow lying, city cut off by rail. Snow total 9.9 in is from a forum transcription (americanwx.com), weaker source.', inferred: 'hours, wind speed' },
  { id: 'palm-1920', date: [1920, 3, 28], label: 'Palm Sunday tornado outbreak',
    segs: [[0, 'warm-sector'], [10.5, 'supercell'], [15.5, 'cold-front'], [19, 'stratocumulus'], [30, null]],
    temps: [[-6, 48], [5, 52], [12, 68], [15, 64], [24, 42], [30, 38]], sources: ['tornado_list', 'top20'],
    verified: 'tornadoes at 12:05 pm (La Fox-Elgin-Wauconda, F3, 8 killed) and 12:15 pm (Channahon-Maywood-Melrose Park-Wilmette, F4, 20 killed).', inferred: 'temperature, cloud, later cold front. Tornadoes themselves are not modelled' },
  { id: 'heat-1934', date: [1934, 7, 24], label: 'Chicago\'s hottest day, 105 F',
    segs: [[0, 'hot-haze'], [28, null]], temps: [[-6, 88], [5, 80], [15, 105], [28, 80]], sources: ['top20', 'temp_records'],
    verified: '105 F at the official University of Chicago station.', inferred: 'night temperature, haze' },
  { id: 'blizzard-1967', date: [1967, 1, 26], label: 'The Big Snow, 23.0 inches',
    segs: [[-48, 'warm-sector'], [-34, 'squall-line'], [-29.5, 'cold-front'], [-25, 'stratocumulus'], [-4, 'altostratus'], [5, 'blizzard'], [34, 'stratocumulus'], [56, null]], snowIn: 23,
    temps: [[-48, 45], [-34, 65], [-14, 31], [5, 28], [20, 28], [34, 25], [56, 17]], wind: [35, 30], sources: ['blizzard67', 'blizzard67_wiki', 'top4snow'],
    verified: '65 F and thunder on the 24th; 31 F by the morning of the 25th; snow 5:02 am 26th to 10:10 am 27th, 23.0 in, gusts 53 mph, forecast wind NE 15-25 mph.', inferred: 'temperatures during the storm, hour of the front' },
  { id: 'oaklawn-1967', date: [1967, 4, 21], label: 'Oak Lawn tornado outbreak',
    segs: [[4, 'warm-sector'], [14.5, 'supercell'], [19.5, 'cold-front'], [23, 'stratocumulus'], [32, null]], temps: [[2, 54], [15, 73], [19, 66], [32, 42]],
    sources: ['tornado_list', 'top20'], verified: 'F4 through Palos Hills, Oak Lawn and the South Side, 33 killed.', inferred: 'hour (late afternoon), temperature, cloud' },
  { id: 'cold-1985', date: [1985, 1, 20], label: 'Chicago\'s coldest, -27 F',
    segs: [[-12, 'arctic-high'], [36, null]], temps: [[-12, 5], [7, -27], [15, -5], [30, -15], [36, -5]], sources: ['top20'],
    verified: 'all-time low -27 F on 20 Jan 1985.', inferred: 'the other hours' },
];

/* ============ Weather ======================================================================================================= */
// Chicago weather. No rendering, no dependencies. See NOTES.md.
// The sky at time t is a pure function of (seed, t, forced layers); only ground memory is integrated,
// on a fixed 10-minute grid, so the size of dt in update() does not matter.

const MI = 5280, MPH = 5280 / 3600, GRID = 1 / 6, DAY = 24;
const c01 = x => x < 0 ? 0 : x > 1 ? 1 : x;
const clampWeather = (x, a, b) => x < a ? a : x > b ? b : x;
const lerpWeather = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { x = c01((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const ease = x => { x = c01(x); return x * x * x * (x * (x * 6 - 15) + 10); };

// ---- random numbers -------------------------------------------------------
function hash(a, b = 0, c = 0) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15 | 0, 0xc2b2ae35) ^ Math.imul(c + 0x165667b1 | 0, 0x27d4eb2f);
  h = Math.imul(h ^ h >>> 15, 0x2c1b3c6d); h = Math.imul(h ^ h >>> 12, 0x297a2d39);
  return ((h ^ h >>> 15) >>> 0) / 4294967296;
}
const rng = (a, b) => { let i = 0; return () => hash(a, b, ++i); };
const noise = (s, x) => { const i = Math.floor(x), f = x - i; return lerpWeather(hash(s, i), hash(s, i + 1), f * f * (3 - 2 * f)); }; // 0..1
function seedInt(s) { s = String(s ?? 1); let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h | 0; }

// ---- time: hours since 1970-01-01 00:00 local clock -----------------------
const hoursOf = (y, m, d, h = 0) => { const D = new Date(0); D.setUTCFullYear(y, m - 1, d); return D.getTime() / 36e5 + h; };
function dateOf(t) {
  const D = new Date(t * 36e5);
  return { year: D.getUTCFullYear(), month: D.getUTCMonth() + 1, day: D.getUTCDate(), hour: ((t % DAY) + DAY) % DAY };
}
const YEARH = 365.2425 * DAY;
const yearPos = t => { const x = t / YEARH; return (x - Math.floor(x)) * 12; };       // 0..12
function monthly(arr, yp) { const x = yp - .5 + 12, i = Math.floor(x), f = x - i; return lerpWeather(arr[i % 12], arr[(i + 1) % 12], f); }
function sunSin(t) { // sine of the sun's height at 41.88 N
  const dec = -.4091 * Math.cos((yearPos(t) / 12 + 10 / 365) * 2 * Math.PI), h = (((t % 24) + 24) % 24 - 11.85) / 24 * 2 * Math.PI;
  return .6676 * Math.sin(dec) + .7446 * Math.cos(dec) * Math.cos(h);
}
function sunsetHour(t) { const dec = -.4091 * Math.cos((yearPos(t) / 12 + 10 / 365) * 2 * Math.PI); return 11.85 + Math.acos(-.8966 * Math.tan(dec)) * 12 / Math.PI; }

// ---- humidity -------------------------------------------------------------
const esat = F => { const c = (F - 32) / 1.8; return 6.112 * Math.exp(17.62 * c / (243.12 + c)); };
function dewFrom(F, rh) { const g = Math.log(esat(F) * clampWeather(rh, 8, 100) / 611.2); return 243.12 * g / (17.62 - g) * 1.8 + 32; }
const feetOfSpread = F => 222 * F;   // cloud base from temperature - dew point

// ---- regimes ----------------------------------------------------------------
// l/m/h = low, middle, high cloud: c cover, t type, b base, th thickness, d density, s scale, h height.
// ws = wind as a multiple of the month's mean, wd = direction from (null = drawn from Chicago's wind rose),
// al/ad = wind aloft mph/from. pr precipitation, nc number of storm cells, line/sup/dist kind of cells.
// dT = warmer/colder than the day's normal, rh = RH points above normal, dia = day-night swing, pa = pressure.
// lcl = how far the base follows temperature - dew point, conv = how far the cloud follows the heat of the day.
// tr = [min,max] F believable range: used when forced; `cap` regimes use it always.
const D0 = { lc: 0, lt: .5, lb: 3500, lth: 1200, ld: .5, ls: 1, mc: 0, mt: .5, mh: 13000, hc: 0, ht: .5, hh: 28000,
  fog: 0, ft: 300, haze: .15, ws: 1, wd: null, gust: .2, al: 32, ad: 265, pr: 0, hail: 0, nc: 0, line: 0, sup: 0, dist: 0,
  dT: 0, rh: 0, dia: 1, pa: 0, lcl: 0, conv: 0, brz: 0, eff: 0, west: 0, warm: 0 };
const RG = {
  'clear':          ['Clear', { hc: .05, haze: .1, rh: -5, dia: 1.2, pa: .15, ws: .8 }],
  'fair-cumulus':   ['Fair-weather cumulus', { lc: .32, lt: .62, lb: 4200, lth: 2200, ld: .6, hc: .06, haze: .12, rh: -3, dia: 1.1, pa: .12, lcl: 1, conv: 1, tr: [35, 95] }],
  'mackerel':       ['Mackerel sky (altocumulus)', { mc: .62, mt: 1, mh: 12500, hc: .2, ht: 1, haze: .15, dT: 1, rh: 1 }],
  'cirrus':         ['High cirrus day', { hc: .5, ht: .5, hh: 30000, haze: .13, dT: 1, rh: -3, pa: .08, dia: 1.1 }],
  'cirrostratus':   ['Milky veil, ring round the sun', { mc: .1, mt: .2, hc: .85, ht: .05, hh: 26000, haze: .2, wd: 130, ws: .95, dT: 1, rh: 2, pa: -.02, dia: .8 }],
  'altostratus':    ['Grey altostratus, storm coming', { lc: .15, lt: .2, lb: 5000, lth: 1000, mc: .95, mt: .05, mh: 10500, hc: .8, ht: 0, hh: 25000, haze: .25, wd: 115, ws: 1.05, al: 40, ad: 235, rh: 6, pa: -.12, dia: .45 }],
  'stratocumulus':  ['Stratocumulus deck', { lc: .88, lt: .35, lb: 2900, lth: 1700, ld: .7, mc: .1, haze: .2, ws: 1.05, gust: .25, rh: 6, dT: -1, dia: .5 }],
  'stratus':        ['Low stratus and drizzle', { lc: .99, lt: .04, lb: 650, lth: 1900, ld: .75, mc: .2, fog: .16, ft: 800, haze: .45, wd: 90, ws: .75, gust: .1, pr: .075, rh: 20, dT: 0, pa: -.1, dia: .3, tr: [36, 62] }],
  'warm-front-rain':['Warm-front rain', { lc: .97, lt: .08, lb: 1100, lth: 7500, ld: .9, mc: 1, mt: 0, mh: 11000, hc: 1, ht: 0, hh: 25000, fog: .08, ft: 1200, haze: .45, wd: 100, ws: 1.15, gust: .3, al: 45, ad: 225, pr: .28, rh: 20, dT: 1, pa: -.28, dia: .2, tr: [40, 66] }],
  'warm-sector':    ['Warm sector, muggy south wind', { lc: .42, lt: .62, lb: 2600, lth: 3200, ld: .6, mc: .25, mt: .7, hc: .3, haze: .38, wd: 200, ws: 1.35, gust: .45, al: 48, ad: 235, rh: 6, dT: 10, pa: -.25, dia: .85, lcl: .7, tr: [50, 90] }],
  'cold-front':     ['Cold front, rain and wind shift', { lc: .93, lt: .5, lb: 1900, lth: 9000, ld: .85, mc: .7, mt: .3, hc: .6, ht: .2, haze: .28, wd: 300, ws: 1.5, gust: .65, al: 50, ad: 245, pr: .33, rh: 12, dT: 1, pa: -.22, dia: .4, tr: [40, 72] }],
  'squall-line':    ['Squall line', { lc: .6, lt: .85, lb: 2400, lth: 8000, ld: .85, mc: .5, mt: .4, hc: .75, ht: .1, hh: 34000, haze: .35, wd: 215, ws: 1.35, gust: .55, al: 38, ad: 300, nc: 7, line: 1, hail: .25, rh: 10, dT: 7, pa: -.27, dia: .7, tr: [62, 88] }],
  'supercell':      ['Lone supercell with anvil', { lc: .25, lt: .7, lb: 3300, lth: 4500, ld: .7, hc: .35, ht: .3, hh: 36000, haze: .3, wd: 165, ws: 1.25, gust: .4, al: 30, ad: 250, nc: 1, sup: 1, hail: .8, rh: 6, dT: 6, pa: -.2, dia: .95, lcl: .6, tr: [66, 90] }],
  'storms':         ['Scattered afternoon thunderstorms', { lc: .45, lt: .85, lb: 3600, lth: 6500, ld: .75, mc: .2, mt: .8, hc: .45, ht: .25, hh: 34000, haze: .38, wd: 215, ws: .9, gust: .3, al: 20, ad: 255, nc: 5, hail: .15, rh: 7, dT: 3, pa: -.05, lcl: .7, tr: [68, 92] }],
  'lake-breeze':    ['Lake-breeze day', { lc: .28, lt: .62, lb: 4300, lth: 2600, ld: .6, hc: .06, haze: .18, wd: 70, ws: .95, gust: .12, al: 14, rh: 0, dT: -4, pa: .15, dia: .8, lcl: .8, conv: 1, brz: 1, tr: [58, 82] }],
  'lake-effect-snow':['Lake-effect snow bands', { lc: .78, lt: .75, lb: 2100, lth: 5200, ld: .75, ls: 1.4, haze: .2, wd: 30, ws: 1.35, gust: .45, al: 24, ad: 20, pr: .24, rh: 8, dT: -8, pa: .1, dia: .5, eff: 1, cap: 1, tr: [8, 29] }],
  'steady-snow':    ['Steady snow', { lc: .97, lt: .06, lb: 1300, lth: 6500, ld: .8, mc: 1, mt: 0, mh: 10500, hc: .9, ht: 0, hh: 24000, fog: .1, ft: 1500, haze: .35, wd: 80, ws: 1, gust: .25, al: 45, ad: 240, pr: .17, rh: 14, dT: -1, pa: -.18, dia: .25, cap: 1, tr: [12, 31.5] }],
  'blizzard':       ['Blizzard', { lc: 1, lt: .1, lb: 800, lth: 9500, ld: 1, mc: 1, mt: 0, mh: 11000, hc: 1, ht: 0, hh: 24000, fog: .45, ft: 2500, haze: .4, wd: 35, ws: 2.4, gust: .85, al: 55, ad: 230, pr: .6, rh: 16, dT: -4, pa: -.5, dia: .15, cap: 1, tr: [5, 28] }],
  'fog-dawn':       ['Radiation fog at dawn', { lc: .04, lt: 0, lb: 900, lth: 300, fog: .85, ft: 180, haze: .4, ws: .22, gust: .02, al: 12, rh: 22, dT: -3, pa: .15, dia: 1.2, tr: [34, 66] }],
  'fog-lake':       ['Fog rolling off the lake', { lc: .5, lt: 0, lb: 450, lth: 700, ld: .7, fog: .75, ft: 550, haze: .45, wd: 65, ws: .6, gust: .05, al: 20, rh: 25, dT: -5, dia: .3, pa: .02, tr: [36, 62] }],
  'hot-haze':       ['Hot hazy day', { lc: .12, lt: .6, lb: 5000, lth: 1500, ld: .4, mc: .05, hc: .12, haze: .75, wd: 215, ws: .95, gust: .2, al: 16, rh: -1, dT: 11, pa: .02, lcl: 1, conv: 1, tr: [70, 98], warm: 1 }],
  'arctic-high':    ['Arctic high, bitter and clear', { hc: .04, haze: .04, wd: 300, ws: .95, gust: .3, al: 40, ad: 310, rh: -2, dT: -15, pa: .5, dia: 1.1, cap: 1, tr: [-22, 20] }],
  'moonlit-sea':    ['Moonlit sea of cloud', { lc: .9, lt: .42, lb: 2800, lth: 2700, ld: .8, haze: .07, ws: .6, wd: 240, gust: .1, al: 14, nc: 2, dist: 1, rh: 5, dia: .6, pa: .08, tr: [30, 72] }],
  'burning-sunset': ['Burning sunset', { lc: .05, lt: .6, lb: 5000, lth: 1000, mc: .5, mt: .85, mh: 14000, hc: .6, ht: .55, hh: 29000, haze: .08, wd: 290, ws: .8, gust: .2, al: 40, ad: 270, rh: -5, pa: .05, west: 1 }],
  'dry-gale':       ['Dry south-west gale', { lc: 0, hc: .15, haze: .5, wd: 222, ws: 2.45, gust: .8, al: 45, ad: 225, rh: -22, dT: 12, pa: -.15, dia: 1.15, tr: [60, 90] }],
};
const KEYS = Object.keys(D0).concat(['wx', 'wy', 'ax', 'ay', 'rmin', 'rmax', 'rw']);
const LINEAR = KEYS.filter(k => !['lt', 'lb', 'lth', 'ld', 'ls', 'mt', 'mh', 'ht', 'hh', 'wd', 'ws', 'al', 'ad'].includes(k));

function roseDir(mi, r, r2) {
  const near = [0, 3, 6, 9], x = mi / 3, i = Math.floor(x), rose = CLIMATE.roses[near[(r2 < x - i ? i + 1 : i) % 4]];
  let s = r * rose.reduce((a, b) => a + b, 0), k = 0; while (k < 15 && (s -= rose[k]) > 0) k++;
  return k * 22.5;
}
/** Turn a regime name into numbers. R = random function, f = forced from the menu. */
function resolve(name, t, R, f, extra) {
  const p = { ...D0, ...RG[name][1], ...extra }, mi = Math.floor(yearPos(t)) % 12, sea = name === 'moonlit-sea';
  const j = a => 1 + (R() - .5) * 2 * a, k = sea ? .03 : .15;
  p.lc = sea ? .85 + .1 * R() : c01(p.lc * j(p.lc > .9 ? .02 : .15)); p.mc = c01(p.mc * j(p.mc > .9 ? .03 : .2)); p.hc = c01(p.hc * j(.2));
  p.lb *= j(k); p.lth *= j(k); p.mh *= j(.12); p.hh *= j(.08); p.lt = c01(p.lt * j(.1)); p.ls *= j(.15);
  p.dT += (R() - .5) * 4; p.pa *= j(.3);
  if (!f) { p.pr *= j(.4); if (p.dist && (mi < 4 || mi > 8)) p.nc = 0; }
  const wd = ((p.wd ?? roseDir(mi, R(), R())) + (R() - .5) * 34) * Math.PI / 180, ad = (p.ad + (R() - .5) * 24) * Math.PI / 180;
  const v = p.ws * j(.18) * CLIMATE.windMph[mi] * MPH, a = p.al * j(.2) * (1 + .35 * Math.cos(yearPos(t) / 6 * Math.PI)) * MPH;
  p.wx = -Math.sin(wd) * v; p.wy = -Math.cos(wd) * v; p.ax = -Math.sin(ad) * a; p.ay = -Math.cos(ad) * a;
  const tr = p.tr; p.rw = tr && (f || p.cap) ? 1 : 0; p.rmin = tr ? tr[0] : 0; p.rmax = tr ? tr[1] : 100;
  if (p.cap && !f) p.rmin = -30;
  p.wd = p.wd ?? 0;
  return p;
}
function mix(a, b, w) {
  if (w <= 0) return a; if (w >= 1) return b;
  const o = {}; for (const k of LINEAR) o[k] = a[k] + (b[k] - a[k]) * w;
  // heights and types follow whichever layer actually has cloud, so a deck does not sink while it fades
  const part = (c, ks) => { const wa = (1 - w) * (a[c] + .02), wb = w * (b[c] + .02), u = wb / (wa + wb); for (const k of ks) o[k] = a[k] + (b[k] - a[k]) * u; };
  part('lc', ['lt', 'lb', 'lth', 'ld', 'ls']); part('mc', ['mt', 'mh']); part('hc', ['ht', 'hh']);
  const ra = (1 - w) * a.rw, rb = w * b.rw; if (ra + rb > 0) { const u = rb / (ra + rb); o.rmin = lerpWeather(a.rmin, b.rmin, u); o.rmax = lerpWeather(a.rmax, b.rmax, u); }
  return o;
}

// ---- the calendar of weather ----------------------------------------------
// TUNED (not data): chance of each kind of spell by month, so the simulated year matches climate.js.
const TUNE = {
  //          J    F    M    A    M    J    J    A    S    O    N    D
  cyclone: [.24, .25, .34, .36, .34, .30, .26, .26, .26, .28, .34, .26],
  weak:    [.10, .11, .14, .16, .18, .20, .20, .20, .18, .16, .14, .10],
  clipper: [.15, .10, .05, .01, 0, 0, 0, 0, 0, 0, .03, .10],
  gloom:   [.24, .20, .22, .20, .12, .06, .04, .04, .08, .14, .30, .32],
  ridge:   [.16, .18, .16, .22, .32, .42, .48, .50, .46, .40, .18, .13],
  thunder: [.10, .14, .42, .68, .68, .82, .92, .85, .75, .38, .25, .14], // a cyclone's cold front has a squall line
  storms:  [0, 0, .03, .12, .20, .27, .17, .19, .13, .03, .01, 0],       // storms in a warm afternoon
  fogDawn: [.08, .08, .10, .05, .06, .04, .03, .05, .05, .07, .08, .10],
  breeze:  [0, 0, .05, .2, .36, .40, .36, .30, .2, .06, 0, 0],
  snow:    [.52, .46, .2, .06, 0, 0, 0, 0, 0, .01, .09, .46],             // a cyclone passes to the south: snow, not rain
  bias:    [2.3, 4.5, 2.7, 2.2, 1.1, .8, 1.4, .5, .2, 0, .7, 1.7],                         // F
  range:   [.85, .95, .97, .94, .97, .94, .86, .88, .92, .94, 1, .82],
  wind:    [1.08, 1.08, 1.05, 1.07, 1.13, 1.12, 1.17, 1.15, 1.13, 1.08, 1.08, 1.07],
  rh:      [-6, -5, -5.5, -6, -4.5, -4.5, -3, -3, -3.5, -5, -6, -4],
};
function buildYear(seed, y, historic) { // from 1 July y to 1 July y+1
  const t0 = hoursOf(y, 7, 1), tEnd = hoursOf(y + 1, 7, 1), R = rng(seed, y), segs = [];
  let t = t0;
  const mi = () => Math.floor(yearPos(t)) % 12, hr = () => ((t % 24) + 24) % 24;
  const U = (a, b) => a + (b - a) * R(), P = p => R() < p;
  const add = (name, dur, extra) => {
    dur = Math.max(2, dur); const l = segs[segs.length - 1];
    if (l && l.name === name && !RG[name][1].nc) { l.t1 = t += dur; return; }
    segs.push({ name, t0: t, t1: t + dur, id: Math.floor(t * 4), p: resolve(name, t, R, false, extra) }); t += dur;
  };
  const until = (h, min = 2) => { let d = h - hr(); while (d < min) d += 24; return d; };
  function fineDay(warm, dT = 0) { // one day of settled weather, up to about 5 in the morning
    const m = mi(), x = { dT: 0 }, set = sunsetHour(t), W = (n) => ({ dT: (RG[n][1].dT || 0) + dT });
    const cold = m < 2 || m === 11;
    let h = hr(); const left = (b) => b - hr();
    if (h > 21) { add(P(.12) ? 'moonlit-sea' : 'clear', until(4), W('clear')); h = hr(); }
    if (h < 5) { if (left(5) >= 2) add(P(.3) ? 'cirrus' : 'clear', left(4), W('clear')); }
    if (hr() < 7 && P(TUNE.fogDawn[m])) add(P(m > 2 && m < 6 ? .35 : .15) ? 'fog-lake' : 'fog-dawn', left(U(8.3, 9.8)), W('fog-dawn'));
    let day = 'fair-cumulus'; const r = R();
    if (cold && P(.25)) day = 'arctic-high';
    else if (r < TUNE.breeze[m]) day = 'lake-breeze';
    else if (warm && m > 4 && m < 9 && P(.3)) day = 'hot-haze';
    else { const q = R(); day = q < .48 ? 'fair-cumulus' : q < .62 ? 'clear' : q < .78 ? 'mackerel' : q < .9 ? 'cirrus' : 'stratocumulus'; }
    const st = day !== 'lake-breeze' && day !== 'arctic-high' && P(TUNE.storms[m]) ? U(13, 16.5) : 0;
    const eve = P(.24) ? set - 1.7 : 0;
    const xD = day === 'arctic-high' ? {} : W(day);
    if (st && hr() < st - 2) {
      add(day, left(st), xD); add(P(.16) ? 'supercell' : 'storms', U(4.5, 6.5));
    } else if (eve && hr() < eve - 2) { add(day, left(eve), xD); add('burning-sunset', U(2.6, 3.3)); }
    else add(day, Math.max(2, left(set + U(-.5, 1.5))), xD);
    if (hr() > 12) { const q = R(); add(q < .14 ? 'moonlit-sea' : q < .3 ? 'cirrus' : q < .42 ? 'stratocumulus' : 'clear', until(U(3, 5)), W('clear')); }
  }
  const pick = m => { const n = ['cyclone', 'weak', 'clipper', 'gloom', 'ridge']; let s = R() * n.reduce((a, k) => a + TUNE[k][m], 0); for (const k of n) if ((s -= TUNE[k][m]) <= 0) return k; return 'ridge'; };
  while (t < tEnd) {
    const m = mi(), winter = m < 2 || m === 11, cool = m < 3 || m > 9, k = pick(m);
    if (k === 'cyclone') {
      add('cirrus', U(5, 10)); add('cirrostratus', U(4, 8)); add('altostratus', U(4, 7));
      const pSnow = TUNE.snow[m];
      if (P(pSnow)) { // the low passes south of the city: all snow
        if (P(.13)) add('blizzard', U(12, 24)); else add('steady-snow', U(7, 13));
        if (P(.28)) add('lake-effect-snow', U(7, 15));
        add('stratocumulus', U(8, 22), { dT: -5 });
        if (P(.5)) add('arctic-high', U(18, 40));
      } else {
        add('warm-front-rain', U(4, 10)); if (P(.6)) add('stratus', U(3, 8));
        const sq = P(TUNE.thunder[m]);
        add('warm-sector', sq && P(.8) ? until(U(13, 19), 4) : U(5, 14));
        if (sq) add('squall-line', 4.5); else add('cold-front', U(3, 6));
        if (cool || P(.35)) add('stratocumulus', cool ? U(8, 24) : U(3, 8), { dT: cool ? -7 : -4, wd: 305 });
        if (winter && P(.4)) add('arctic-high', U(20, 48));
        else add(sunSin(t + 2) > .15 ? 'fair-cumulus' : 'clear', U(5, 10), { dT: -6, wd: 310, ws: 1.15 });
      }
    } else if (k === 'weak') {
      add(P(.5) ? 'mackerel' : 'cirrostratus', U(5, 10)); if (P(.5)) add('altostratus', U(3, 6));
      if (P(TUNE.storms[m] * 1.5)) add('storms', U(4, 7)); else if (P(.55)) add('cold-front', U(2.5, 4), { pr: .25, ws: 1.2 });
      add('stratocumulus', U(4, 14), { dT: -4, wd: 320 }); fineDay(false, -4);
    } else if (k === 'clipper') {
      add('altostratus', U(4, 8), { wd: 190 }); add('steady-snow', U(4, 9), { wd: 160 });
      if (P(.25)) add('lake-effect-snow', U(6, 14)); add('stratocumulus', U(8, 24), { dT: -5, wd: 310 });
      if (P(.45)) add('arctic-high', U(16, 40)); else add('clear', U(6, 14), { dT: -5 });
    } else if (k === 'gloom') {
      add('stratocumulus', U(14, 40)); if (P(.45)) add('stratus', U(6, 16)); if (P(.3)) add('fog-lake', U(3, 7));
      add('stratocumulus', U(6, 24)); if (P(.6)) add('mackerel', U(4, 8));
    } else { const n = 1 + Math.floor(R() * (m > 3 && m < 10 ? 3.4 : 1.6)), warm = P(.6); for (let i = 0; i < n; i++) fineDay(warm, warm ? i * 1.2 : -1); }
  }
  segs[segs.length - 1].t1 = tEnd; while (segs.length > 1 && segs[segs.length - 1].t0 >= tEnd - 2) segs.pop(); segs[segs.length - 1].t1 = tEnd;
  if (historic) for (const e of EVENTS) {
    const b = hoursOf(...e.date), a = b + e.segs[0][0], z = b + e.segs[e.segs.length - 1][0];
    if (a < t0 || z > tEnd) continue;
    const keep = segs.filter(s => s.t1 <= a - 2 || s.t0 >= z + 2 || s.t0 < a - 2 && (s.t1 = a, true) || s.t1 > z + 2 && (s.t0 = z, true));
    const ER = rng(seed, hash(b) * 1e9 | 0), mid = [];
    for (let i = 0; i < e.segs.length - 1; i++) {
      const [h, name] = e.segs[i], h1 = e.segs[i + 1][0], x = { ...eventExtra(e, name, h1 - h) };
      mid.push({ name, t0: b + h, t1: b + h1, id: Math.floor((b + h) * 4), p: resolve(name, b + h, ER, true, x), event: e });
      mid[mid.length - 1].p.rw = 0;
    }
    const at = keep.findIndex(s => s.t0 >= a); keep.splice(at < 0 ? keep.length : at, 0, ...mid);
    for (let i = 1; i < keep.length; i++) keep[i].t0 = keep[i - 1].t1 = Math.max(keep[i - 1].t1, keep[i].t0 > keep[i - 1].t1 ? keep[i].t0 : keep[i - 1].t1);
    segs.length = 0; segs.push(...keep);
  }
  return segs;
}
const SNOW_K = 1.75, snowRate = s => SNOW_K * Math.pow(s, 1.5), rainRate = r => 1.25 * r * r; // inches per hour
const snowFor = inHr => Math.pow(inHr / SNOW_K, 2 / 3);
function eventExtra(e, name, hours) {
  const x = {};
  if (name === 'blizzard') { x.pr = snowFor(1.36 * e.snowIn / (hours - 1)); if (e.wind) { x.wd = e.wind[0]; x.ws = e.wind[1] / 11.6; } }
  if (name === 'cold-front' && e.rain) x.pr = e.rain;
  return x;
}
const EVENT0 = EVENTS.map(e => hoursOf(...e.date));
function eventTemp(t) { // recorded temperature v and its weight w, faded over 8 h at both ends
  for (let n = 0; n < EVENTS.length; n++) {
    const h = t - EVENT0[n], K = EVENTS[n].temps; if (h < K[0][0] - 8 || h > K[K.length - 1][0] + 8) continue;
    let v = K[0][1]; for (let i = 1; i < K.length; i++) if (h > K[i - 1][0]) v = lerpWeather(K[i - 1][1], K[i][1], ss(K[i - 1][0], K[i][0], h));
    return { v, w: ss(K[0][0] - 8, K[0][0], h) * (1 - ss(K[K.length - 1][0], K[K.length - 1][0] + 8, h)) };
  }
  return null;
}

// ---- API --------------------------------------------------------------------
/** @param {{seed?:string|number, start?:object|Date|number, historic?:boolean, shoreX?:number, focus?:{x:number,y:number}}} o */
function createWeather({ seed = 1, start = { year: 1915, month: 6, day: 15, hour: 9 }, historic = true, shoreX = 4000, focus } = {}) {
  const S = seedInt(seed), years = new Map();
  const toT = s => typeof s === 'number' ? s / 36e5 : s instanceof Date ? s.getTime() / 36e5 : hoursOf(s.year, s.month, s.day ?? 1, s.hour ?? 0);
  let t = 0, layers = [], anchors = new Map(), lid = 0, g0, g1, gi;

  const yearSegs = y => { let s = years.get(y); if (!s) { if (years.size > 4) years.clear(); years.set(y, s = buildYear(S, y, historic)); } return s; };
  const seasonOf = t => { const d = dateOf(t); return d.month >= 7 ? d.year : d.year - 1; };
  function around(t) { // previous, current and next spell
    const y = seasonOf(t), s = yearSegs(y); let a = 0, b = s.length - 1;
    while (a < b) { const m = a + b + 1 >> 1; if (s[m].t0 <= t) a = m; else b = m - 1; }
    let p = s[a - 1], n = s[a + 1];
    if (!p) { const q = yearSegs(y - 1); p = q[q.length - 1]; } if (!n) n = yearSegs(y + 1)[0];
    return [p, s[a], n];
  }
  const half = (a, b) => { // half the width of a change, hours
    const w = Math.min((a.t1 - a.t0) / 2, (b.t1 - b.t0) / 2);
    const quick = b.name === 'squall-line' || b.name === 'cold-front' || a.name === 'squall-line' || b.name === 'supercell' || b.name === 'burning-sunset' || b.name === 'storms';
    return Math.min(w, quick ? 1 : 2.2);
  };
  /** the scheduled weather: parameters, and the spells in play with their weights */
  function natural(t) {
    const nb = around(t), [p, s, n] = nb, h0 = half(p, s), h1 = half(s, n);
    if (t < s.t0 + h0) { const w = ease((t - s.t0 + h0) / (2 * h0)); return { P: mix(p.p, s.p, w), src: [[p, 1 - w], [s, w]], nb }; }
    if (t > s.t1 - h1) { const w = ease((t - s.t1 + h1) / (2 * h1)); return { P: mix(s.p, n.p, w), src: [[s, 1 - w], [n, w]], nb }; }
    return { P: s.p, src: [[s, 1]], nb };
  }
  function full(t) {
    let N = natural(t), P = N.P, src = N.src, nw = 1;
    for (const L of layers) {
      const w = ease((t - L.t0) / L.blend); if (w <= 0) continue;
      if (L.name) { P = mix(P, L.p, w); src = src.map(([s, q]) => [s, q * (1 - w)]); src.push([L, w]); nw *= 1 - w; }
      else { P = mix(P, N.P, w); src = src.map(([s, q]) => [s, q * (1 - w)]); src.push(...N.src.map(([s, q]) => [s, q * w])); nw = lerpWeather(nw, 1, w); }
    }
    src = src.filter(s => s[1] > 1e-4);
    return { P, src, nb: N.nb, nw };
  }

  // Storm cells. Each spell owns its own cells on its own clock; a cell keeps the focus point it was born with.
  function cellsAt(t, src, keep) {
    const out = [], F = W.focus, seen = new Map();
    let front = 0; // 0..1 nearness of a squall line's leading edge
    for (const [s, w0] of src) {
      const p = s.p; if (!p.nc) continue; const w = seen.has(s) ? 0 : src.reduce((a, q) => q[0] === s ? a + q[1] : a, 0); seen.set(s, 1); if (!w) continue;
      const v = Math.hypot(p.ax, p.ay), ux = p.ax / v, uy = p.ay / v, warmth = ss(35, 75, monthly(CLIMATE.high, yearPos(t)));
      const one = (i, kid, u, x, y, big, st) => {
        const dx = x - F.x, dy = y - F.y, d = Math.hypot(dx, dy); st *= 1 - ss(56 * MI, 64 * MI, d); if (st < .004) return;
        const h = hash(S, kid, 7), env = ss(0, .38, u) * (1 - ss(.72, 1, u)), k = env * st; if (k < .004) return;
        const r = lerpWeather(2.1, 4.2, h) * MI * (big ? 1.45 : 1) * (.25 + .75 * env) * c01(k / .85);
        const top = 4500 + c01(k / .85) * (lerpWeather(6000, lerpWeather(30000, 44000, warmth) * lerpWeather(.9, 1.15, hash(S, kid, 8)) + (big ? 6000 : 0), ss(0, .42, u) * (1 - .25 * ss(.8, 1, u))) - 4500);
        const ripe = ss(.2, .42, u) * (1 - ss(.75, .98, u)) * st * c01(k * 5);
        out.push({ x, y, r, top, anvil: ss(.28, .6, u) * c01(k * 2.5), rain: ripe * lerpWeather(.7, 1, h), lightning: ripe * lerpWeather(3, 14, hash(S, kid, 9)) * (big ? 2 : 1) * lerpWeather(.35, 1, warmth), age: u, id: kid, big: big ? 1 : 0 });
      };
      const anchor = (kid, die) => { let a = anchors.get(kid); if (!a) { a = { x: F.x, y: F.y, die }; if (keep) anchors.set(kid, a); } return a; };
      const base = (s.id * 2 + (s.layer ? 1 : 0)) * 1024;
      for (let i = 0; i < p.nc; i++) {
        const st = c01((w * (p.nc + 2) - i) / 3); if (st <= 0) continue;
        if (p.line) {
          const T = 4.5, tau = t - s.t0 + (s.layer ? 0 : 0), k = Math.floor(tau / T), a = anchor(base + k * 16 + 15, s.t0 + (k + 1) * T), kid = base + k * 16 + i;
          const dist = v * 3600 * (tau - k * T - T / 2), off = i - (p.nc - 1) / 2, jx = (hash(S, kid, 1) - .5) * 7 * MI, jy = (hash(S, kid, 2) - .5) * 6 * MI;
          const nrm = dist - off * off * 1.1 * MI + jx, lat = off * 12.5 * MI + jy, u = .5 + (tau - k * T - T / 2) / T * .92 + (hash(S, kid, 3) - .5) * .06;
          one(i, kid, c01(u), a.x + ux * nrm - uy * lat, a.y + uy * nrm + ux * lat, 0, st);
          if (i === 0) { const rel = dist + (a.x - F.x) * ux + (a.y - F.y) * uy; front = Math.max(front, w * Math.exp(-Math.pow(rel / (7 * MI), 2))); }
        } else {
          const T = p.sup ? 5 : p.dist ? 4 + hash(S, s.id, i) * 2 : 1.9 + hash(S, s.id, i) * 1.3, ph = p.sup ? .12 : .1 + .8 * ((i * .382 + hash(S, s.id, 50)) % 1);
          const q = (t - s.t0) / T + ph, k = Math.floor(q), u = q - k, kid = base + (k % 100) * 8 + i, a = anchor(kid, s.t0 + (k + 1 - ph) * T);
          const spd = p.dist ? .5 : p.sup ? .9 : 1, turn = (hash(S, kid, 4) - .5);
          let ang, d; // born up-wind, then drifts past
          if (p.dist) { ang = Math.atan2(uy, ux) + (hash(S, kid, 5) - .5) * 5; d = lerpWeather(34, 48, hash(S, kid, 6)); }
          else if (p.sup) { ang = Math.atan2(-uy, -ux) + turn * .5; d = lerpWeather(38, 50, hash(S, kid, 6)); }
          else { ang = Math.atan2(-uy, -ux) + turn * 3.4; d = lerpWeather(7, 46, hash(S, kid, 6)); }
          const run = v * 3600 * spd * u * T, rot = turn * .3, cx = ux * Math.cos(rot) - uy * Math.sin(rot), cy = ux * Math.sin(rot) + uy * Math.cos(rot);
          one(i, kid, u, a.x + Math.cos(ang) * d * MI + cx * run, a.y + Math.sin(ang) * d * MI + cy * run, p.sup, st);
        }
      }
    }
    if (out.length > 8) { // only 8 are allowed: the rest shrink out of sight instead of vanishing
      out.sort((a, b) => b.r - a.r); const r9 = out[8].r; out.length = 8;
      for (const c of out) { const q = ss(0, 5000, c.r - r9); c.r *= q; c.top = 4500 + (c.top - 4500) * q; c.rain *= q; c.lightning *= q; c.anvil *= q; }
    }
    return { cells: out, front };
  }

  /** Everything except ground memory, at time t. */
  function sample(t, keep) {
    const { P, src, nb, nw } = full(t), yp = yearPos(t), h = ((t % 24) + 24) % 24;
    const { cells, front } = src.some(s => s[0].p.nc) ? cellsAt(t, src, keep) : { cells: [], front: 0 };
    let core = 0, hail = 0, near = 0;
    for (const c of cells) { const d = Math.hypot(c.x - W.focus.x, c.y - W.focus.y), k = 1 - ss(.35, 1.15, d / c.r); core = Math.max(core, k * c.rain); hail = Math.max(hail, k * k * c.rain); near = Math.max(near, (1 - ss(c.r * .8, c.r * 2.4, d)) * c.rain); }
    // temperature
    const hi = monthly(CLIMATE.high, yp), lo = monthly(CLIMATE.low, yp), sig = 5.5 + 3.5 * Math.cos((yp - .5) / 6 * Math.PI);
    const slow = (noise(S ^ 11, t / 74) + noise(S ^ 12, t / 41) - 1) * 2 * sig * (1 - P.rw * .75);
    const dayT = (hi + lo) / 2 + monthly(TUNE.bias, yp) + P.dT + slow;
    // shape: coldest near 5, warmest near 15
    const sw = h >= 5 && h < 15 ? -Math.cos((h - 5) / 10 * Math.PI) : Math.cos((h < 5 ? h + 9 : h - 15) / 14 * Math.PI);
    let T = dayT + sw * (hi - lo) / 2 * monthly(TUNE.range, yp) * P.dia, Td = dayT;
    T -= 14 * core * ss(45, 75, T) + 5 * front;
    if (P.rw > 0) { // keep a regime in its believable range, softly
      const soft = (x, a, b) => { const m = (a + b) / 2, r = (b - a) / 2; return m + r * Math.tanh((x - m) / r); };
      const f = x => P.rmin < -29 ? P.rmax - 5 * Math.log1p(Math.exp((P.rmax - x) / 5)) : soft(x, P.rmin, P.rmax);
      T = lerpWeather(T, f(T), P.rw); Td = lerpWeather(Td, f(Td), P.rw);
    }
    const ev = historic && nw > 0 ? eventTemp(t) : null; if (ev) { const w = ev.w * nw; T = lerpWeather(T, ev.v, w); Td = lerpWeather(Td, ev.v - sw * 5, w); }
    const rh0 = clampWeather(monthly(CLIMATE.rh, yp) + monthly(TUNE.rh, yp) + P.rh, 12, 98);
    let dew = dewFrom(Td, rh0); dew = dew - Math.log1p(Math.exp((dew - T + 1) * 1.5)) / 1.5;   // never above T - 1
    dew = Math.min(dew, T - .2);
    const RH = 100 * esat(dew) / esat(T);
    // precipitation
    const burst = .45 + .75 * noise(S ^ 21, t * 1.6) * lerpWeather(1, 1.3, P.eff) + .25 * (noise(S ^ 22, t * 5) - .5), pr = c01(P.pr * burst);
    const cold = 1 - ss(31.5, 36, T); // share falling as snow
    const wetp = c01(Math.max(pr, core, front * .75)), rain = wetp * (1 - cold), snowfall = c01(wetp * cold);
    // clouds
    const heat = lerpWeather(.35, 1.15, ss(8, 12.5, h) * (1 - ss(16, 20, h))), lc = c01(P.lc * lerpWeather(1, heat, P.conv));
    const base = Math.max(250, lerpWeather(P.lb, clampWeather(feetOfSpread(T - dew), 1300, 9500), P.lcl)), thick = P.lth * lerpWeather(1, lerpWeather(.6, 1.1, (heat - .35) / .8), P.conv);
    // wind
    const wf = monthly(TUNE.wind, yp) * lerpWeather(.76, 1.24, ss(6, 13, h) * (1 - ss(16, 22, h))) * (.78 + .44 * noise(S ^ 31, t / 2.3)), blow = 1 + 1.1 * front + .5 * near;
    const br = P.brz * (1 - ss(8, 10.5, h) * (1 - ss(17, 20, h))); // before and after the lake breeze: light south-west air
    let wx = lerpWeather(P.wx, 5, br) * wf * blow, wy = lerpWeather(P.wy, 4, br) * wf * blow; const turn = (noise(S ^ 32, t / 5) - .5) * .5, cs = Math.cos(turn), sn = Math.sin(turn);
    [wx, wy] = [wx * cs - wy * sn, wx * sn + wy * cs];
    const mph = Math.hypot(wx, wy) / MPH;
    // fog burns off as the sun climbs, unless it comes from the lake or snow
    const elev = sunSin(t);
    const o = {
      low: { cover: lc, type: c01(P.lt), base, top: base + thick, density: c01(P.ld), scale: P.ls },
      mid: { cover: c01(P.mc), type: c01(P.mt), height: P.mh }, high: { cover: c01(P.hc), type: c01(P.ht), height: P.hh },
      cells, fog: { density: c01(P.fog * (.85 + .3 * noise(S ^ 41, t / 1.7)) + .25 * core), top: P.ft },
      haze: c01(P.haze + .12 * ss(75, 100, RH) * ss(35, 70, T)),
      wind: { x: wx, y: wy, aloftX: P.ax, aloftY: P.ay, gust: c01(P.gust + .5 * front + .35 * near + (noise(S ^ 33, t * 1.3) - .5) * .12) },
      rain, snowfall, hail: c01(P.hail * hail * ss(45, 60, T)), temp: T, dew, pressure: CLIMATE.pressureIn + P.pa + (noise(S ^ 51, t / 50) - .5) * .3 + .02 * front,
    };
    return { o, P, src, nb, nw, mph, RH, elev, core, near };
  }

  // ground memory ---------------------------------------------------------------
  const G0 = () => ({ wet: 0, puddle: 0, depth: 0, frost: 0 });
  function stepGround(g, tm, dt) {
    const { o, mph, RH, elev } = sample(tm, false), T = o.temp, tot = 1 - (1 - o.low.cover) * (1 - o.mid.cover * .8) * (1 - o.high.cover * .35);
    const sun = Math.max(0, elev) * (1 - .8 * tot), mix = (x, to, k) => to + (x - to) * Math.exp(-k * dt), n = {};
    // drying, per hour: about .8 on a warm sunny breezy afternoon (dry in 2-3 h), .03 on a raw overcast night
    const dry = (.012 + 1.1 * sun + .012 * mph) * (1.05 - c01(RH / 100)) * 1.9 * clampWeather((T + 5) / 70, .1, 1.3);
    // snow, inches: falls, settles, sublimes, melts by warmth, sun and rain
    const melt = (Math.max(0, T - 32) * .045 + sun * .28 * ss(20, 34, T) + o.rain * .5 * ss(33, 45, T));
    let d = g.depth + snowRate(o.snowfall) * dt; d *= Math.exp(-(.0022 + .004 * ss(4, 20, d)) * dt); const m = Math.min(d, melt * dt); n.depth = d - m;
    const water = o.rain * 9 + (m / dt) * 2.2 + o.snowfall * ss(29, 34, T) * 2 + o.fog.density * ss(.6, 1, o.fog.density) * .08;
    n.wet = c01(mix(g.wet, water / (water + dry + 1e-6), water + dry));
    const fill = Math.max(0, o.rain - .16) * 1.7 + m / dt * .5, drain = .09 + dry * .55; n.puddle = c01(mix(g.puddle, fill / (fill + drain), fill + drain));
    // the ground cools below the air on clear calm nights
    const Tg = T - 7 * (1 - tot) * ss(.12, -.08, elev) * (1 - ss(3, 12, mph)) + 9 * sun, grow = ss(33, 29, Tg) * ss(-1, 3, o.dew - Tg + 1.5) * .55 * (1 - o.snowfall), lose = Math.max(0, Tg - 32) * .12 + sun * 1.4 + o.rain * 3 + .015;
    n.frost = c01(mix(g.frost, grow / (grow + lose), grow + lose));
    return n;
  }
  function ground(t) {
    const i = Math.floor(t / GRID);
    if (gi === undefined || i < gi) { // start: live through the 45 days before
      gi = i - 6 * 24 * 45; g0 = G0(); g1 = stepGround(g0, (gi + .5) * GRID, GRID);
    }
    while (gi < i) { gi++; g0 = g1; g1 = stepGround(g0, (gi + .5) * GRID, GRID); }
    const f = t / GRID - i, r = {}; for (const k in g0) r[k] = lerpWeather(g0[k], g1[k], f); return r;
  }

  function refresh() {
    for (const [k, a] of anchors) if (a.die < t - .5) anchors.delete(k);
    while (layers.length > 1 && layers.some((L, i) => i > 0 && t - L.t0 >= L.blend)) layers.shift(); // fully covered layers
    if (layers.length && !layers[layers.length - 1].name && t - layers[layers.length - 1].t0 >= layers[layers.length - 1].blend) layers = [];
    const s = sample(t, true), g = ground(t), { o, P } = s, now = W.now, top = s.src.reduce((a, b) => b[1] > a[1] ? b : a);
    for (const c of o.cells) delete c.big;
    Object.assign(now, { name: top[0].name, label: RG[top[0].name][0] }, o, { wet: g.wet, puddle: g.puddle, snow: 1 - Math.exp(-g.depth / 3), frost: g.frost });
    W.snowDepthIn = g.depth; W.rh = s.RH; W.date = dateOf(t); W.hours = t;
    const ev = s.nb[1].event; W.event = ev && s.nw > .5 ? W.events.find(e => e.id === ev.id) : null;
    Object.assign(W.spatial, { lakeBreeze: P.brz * (1 - ss(17.5, 20, W.date.hour)) * ss(9, 11, W.date.hour), frontX: shoreX - lerpWeather(1, 12, ss(9, 16, W.date.hour)) * MI, shoreX, lakeEffect: P.eff, clearWest: P.west });
    return now;
  }
  const W = {
    now: {}, spatial: {}, focus: focus ? { ...focus } : { x: 0, y: 0 },
    names: Object.keys(RG).map(name => ({ name, label: RG[name][0] })),
    events: EVENTS.map(e => ({ id: e.id, date: e.date, label: e.label, sources: e.sources, verified: e.verified, inferred: e.inferred })),
    snowDepthIn: 0, rh: 0, date: null, hours: 0, event: null,
    update(dtHours) {
      if (!(dtHours > 0)) return W.now;
      t += dtHours; if (W.focus && !(Number.isFinite(W.focus.x) && Number.isFinite(W.focus.y))) W.focus = { x: 0, y: 0 };
      return refresh();
    },
    /** Hold a regime (or, with null, go back to the natural weather) over blendHours. */
    force(name, blendHours = .5) {
      if (name != null && !RG[name]) throw new Error('unknown weather: ' + name);
      if (name == null && !layers.length) return W.now;
      lid++; const blend = Math.max(1 / 60, blendHours); // at least a game minute, so nothing jumps
      const L = { name: name ?? null, layer: 1, id: 5e6 + lid, t0: t, blend };
      if (name) L.p = resolve(name, t, rng(S ^ 77, lid), true);
      layers.push(L); return W.now;
    },
    /** Jump the clock (a cut, not a change: values do jump). Same seed and date always give the same weather. */
    setDate(d) { t = toT(d); layers = []; anchors.clear(); gi = undefined; return refresh(); },
    /** Jump to a date; if history recorded that day, its weather is played. Returns the event or null. */
    forceDate(y, m, d, hour = 12) {
      if (!historic) { historic = true; years.clear(); }
      W.setDate({ year: y, month: m, day: d, hour });
      const b = hoursOf(y, m, d), e = W.event ?? EVENTS.find(e => { const a = hoursOf(...e.date); return b + DAY > a + e.segs[0][0] && b < a + e.segs[e.segs.length - 1][0]; });
      return e ? W.events.find(x => x.id === e.id) : null;
    },
  };
  W.setDate(start);
  return W;
}
const _test = { rainRate, snowRate, RG };

/* ============ Rain, snow and lightning ====================================================================================== */
// Rain, snow, hail and lightning. Units: feet; three.js axes (x, up, -north).
// Everything is drawn premultiplied / additive into a linear HDR target. No fog, no tone mapping here.
// Draw `group` AFTER clouds and haze have been laid over the scene (and before bloom), with the scene depth still bound:
// drops have no depth of their own, so a cloud pass that runs later would paint over them.

const TAU = Math.PI * 2;
const CLASSES = 8;
const QUALITY = {
  low:    { rain: 5000,  snow: 5000,  blow: 1000,  splash: 450, hail: 200, shells: 3, drift: 2 },
  medium: { rain: 16000, snow: 16000, blow: 4000,  splash: 1100, hail: 500, shells: 4, drift: 3 },
  high:   { rain: 40000, snow: 40000, blow: 10000, splash: 2200, hail: 900, shells: 4, drift: 4 },
};
// box edge in feet (x,z), height, share of the particles, visibility gain (one far streak stands for several drops)
const RAIN_BOX = [ { L: 24, H: 18, share: .12, gain: 7 }, { L: 64, H: 40, share: .4, gain: 48 }, { L: 150, H: 84, share: .48, gain: 170 } ];
const SNOW_BOX = [ { L: 18, H: 13, share: .1, gain: 1.1 }, { L: 50, H: 32, share: .42, gain: 5 }, { L: 130, H: 70, share: .48, gain: 24 } ];

const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const pmod = (a, n) => a - n * Math.floor(a / n);

function mulberry(seed) {
  let a = (seed * 4294967296 ^ seed * 7919) >>> 0 || 1;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

/* ------------------------------------------------------------------ GLSL */

const LIGHT = /* glsl */`
uniform vec3 uKeyDir, uKey, uSky, uHorizon, uGround, uFlash;
// forward lobe of a water drop (wide refraction lobe + narrow diffraction-ish core), average 1 over the sphere
float hg(float c, float g){ float k = 1.0 + g*g - 2.0*g*c; return (1.0 - g*g) / (k*sqrt(k)); }
vec3 dropLight(vec3 dir){          // dir: from the eye to the drop, world
  float c = dot(dir, uKeyDir);
  float ph = 0.72*hg(c, 0.78) + 0.28*hg(c, 0.2);
  float up = dir.y*0.5 + 0.5;      // a drop is a fisheye lens: it shows nearly the whole half-space behind it, upside down
  vec3 amb = uSky*0.42 + uHorizon*0.44 + uGround*0.14;
  return amb*mix(0.95, 1.08, up) + uKey*ph*0.0796 + uFlash;
}
vec3 snowLight(vec3 dir){
  float c = dot(dir, uKeyDir);
  vec3 amb = uSky*0.45 + uHorizon*0.35 + uGround*0.2;
  return (amb + uKey*(0.17 + 0.35*0.0796*hg(c, 0.7)) + uFlash)*0.93;
}`;

const PARTICLE_VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aSeed;
uniform vec3 uBox, uCentre, uOrigin, uOmega;
uniform vec3 uDrift[${CLASSES}], uVel[${CLASSES}];
uniform float uDia[${CLASSES}];
uniform float uExposure, uF, uAspectFix, uGain, uAperture, uTime, uInner, uOpacity, uCeil;
uniform vec2 uWind;
varying vec2 vQ; varying float vLen, vAlpha, vSharp; varying vec4 vRnd; varying vec3 vCol;
#ifdef BLOW
uniform sampler2D uGrid; uniform vec3 uGridInfo; uniform vec3 uCamPos;
#endif
${LIGHT}
void main(){
  int k = int(aSeed.w*${CLASSES}.0);
  float r = fract(aSeed.w*${CLASSES}.0);
  vec4 rnd = fract(vec4(r*7.13 + aSeed.x*3.1, r*13.7 + aSeed.y*5.3, r*29.1 + aSeed.z*7.7, r));
  vec3 rel = mod(aSeed.xyz*uBox + uDrift[k] - uOrigin, uBox) - 0.5*uBox;
  vec3 e = abs(rel)/(0.5*uBox);
  float fade = (1.0 - smoothstep(0.8, 1.0, e.x))*(1.0 - smoothstep(0.8, 1.0, e.y))*(1.0 - smoothstep(0.8, 1.0, e.z));
  rel += uCentre;
  vec3 vel = uVel[k];
  float D = uDia[k];
#ifdef SNOW
  // each flake swings on its own slightly irregular helix, and the air carries neighbours together
  float w1 = 1.3 + 2.6*rnd.x, w2 = 0.6 + 1.5*rnd.y, a1 = 0.10 + 0.28*rnd.z;
  float p1 = uTime*w1 + rnd.y*6.28, p2 = uTime*w2 + rnd.x*6.28;
  vec3 sw = vec3(sin(p1)*a1 + sin(p2)*0.35, 0.12*sin(2.0*p1), cos(p1)*a1 + cos(p2*0.83)*0.35);
  vec3 sv = vec3(cos(p1)*a1*w1 + cos(p2)*0.35*w2, 0.24*w1*cos(2.0*p1), -sin(p1)*a1*w1 - sin(p2*0.83)*0.29*w2);
  vec3 q = (aSeed.xyz*6.28)*vec3(1.0, 1.0, 1.0);
  float gs = 0.12*length(uWind);
  vec3 ed = vec3(sin(uTime*0.9 + q.z + q.y), 0.5*sin(uTime*0.7 + q.x), cos(uTime*0.8 + q.x + q.y));
  rel += sw + ed*gs*0.5; vel += sv + ed.zyx*gs*0.45;
  D *= 0.6 + 0.8*rnd.z*rnd.z + 0.5*rnd.x;
#else
  D *= 0.75 + 0.5*rnd.z;
#endif
#ifdef BLOW
  // saltating snow: density falls off exponentially above the ground, slower close to it
  float hgt = 0.12 - 1.5*log(1.0 - 0.985*rnd.y)*(0.5 + 0.5*rnd.x);
  vec2 wp = uCamPos.xz + rel.xz;
  vec2 cell = wp/uGridInfo.x;
  float gy = texture2D(uGrid, (cell + 0.5)/uGridInfo.y).r;
  hgt += 0.25*sin(uTime*(3.0 + 5.0*rnd.z) + rnd.x*6.28);
  rel.y = gy + max(hgt, 0.05) - uCamPos.y;
  fade = (1.0 - smoothstep(0.8, 1.0, e.x))*(1.0 - smoothstep(0.8, 1.0, e.z));
  vel.y = 1.2*cos(uTime*(3.0 + 5.0*rnd.z) + rnd.x*6.28);
  // travelling clumps: grains come in snaking gusts
  fade *= smoothstep(0.35, 0.8, 0.5 + 0.5*sin(dot(wp, vec2(-uWind.y, uWind.x)/(length(uWind) + 1e-3))*0.35 + 2.0*sin(uTime*0.6 + wp.x*0.05)));
#endif
  float dist = length(rel);
  fade *= smoothstep(uInner, uInner + 0.8, dist)*smoothstep(0.0, 30.0, uCeil - rel.y);
  mat3 R = mat3(viewMatrix);
  vec3 vp = R*rel, vv = R*vel - cross(uOmega, vp);
  vec3 a = vp - vv*uExposure*0.5, b = vp + vv*uExposure*0.5;
  const float zn = -0.35;
  if (fade <= 0.001 || (a.z > zn && b.z > zn)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (a.z > zn) a = mix(b, a, (b.z - zn)/(b.z - a.z));
  if (b.z > zn) b = mix(a, b, (a.z - zn)/(a.z - b.z));
  vec2 sa = a.xy/-a.z*uF, sb = b.xy/-b.z*uF;
  vec2 d = sb - sa; float len = length(d);
  d = len > 1e-3 ? d/len : vec2(0.0, 1.0);
  float t = position.y*0.5 + 0.5;
  float zc = -mix(a.z, b.z, 0.5);
  float zv = mix(a.z, b.z, t);
  float defocus = uAperture*abs(1.0 - zc/24.0)*step(zc, 24.0);   // lens focused some 25 ft out: near things melt
  float Dpx = D*uF/zc;
  float Wpx = max(sqrt(D*D + defocus*defocus)*uF/zc, 1.05);
  float hw = 0.5*Wpx*FEATHER;
  // coverage: the share of the exposure for which the particle hides each pixel of its streak
  float cov = (Dpx*Dpx)/(Wpx*(Wpx + len));
  vec2 s = mix(sa, sb, t) + (vec2(-d.y, d.x)*position.x + d*position.y)*hw;
  vec3 pv = vec3(s*(-zv)/uF, zv);
  gl_Position = projectionMatrix*vec4(pv, 1.0);
  #include <logdepthbuf_vertex>
  vLen = len/hw; vQ = vec2(position.x, t*vLen + position.y);
  vRnd = rnd;
  vSharp = clamp(D/max(defocus, 1e-4)*0.5, 0.0, 1.0)*clamp(1.4 - len/(Dpx + 1.0)*0.5, 0.0, 1.0)*smoothstep(1.5, 4.0, Dpx);
  vec3 dir = rel/dist;
  float grazing = 1.0;
#ifdef SNOW
  vAlpha = min(cov*uGain*1.35, 0.95)*fade*uOpacity;
  float turn = 0.5 + 0.5*sin(uTime*(2.0 + 5.0*rnd.x) + rnd.z*6.28);    // tumbling: broadside, edge-on
  vCol = snowLight(dir)*(0.72 + 0.5*turn*rnd.y + 0.12*rnd.z);
  vAlpha *= 0.65 + 0.35*turn;
#else
  float lum = 0.25 + 2.1*rnd.x*rnd.x*rnd.x + 0.5*rnd.y;                // most streaks are faint, a few catch the light
  vAlpha = min(cov*uGain*lum, 0.42)*fade*uOpacity;
  vCol = dropLight(dir)*(0.85 + 0.5*rnd.z);
#endif
}`;

const PARTICLE_FS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vQ; varying float vLen, vAlpha, vSharp; varying vec4 vRnd; varying vec3 vCol;
void main(){
  #include <logdepthbuf_fragment>
  float y = vQ.y - clamp(vQ.y, 0.0, vLen);
#ifdef SNOW
  vec2 p = vec2(vQ.x, y);
  float d = length(p);
  float th = atan(p.y, p.x);
  // clumped crystals: a lumpy outline, not a disc
  float lump = 0.20*sin(2.0*th + vRnd.x*6.28) + 0.16*sin(3.0*th + vRnd.y*12.6) + 0.12*sin(5.0*th + vRnd.z*18.8) + 0.08*sin(9.0*th + vRnd.w*25.0);
  d *= 1.0 + vSharp*(0.22 + lump);
  float soft = exp(-2.6*d*d) - 0.074;
  float crisp = (1.0 - smoothstep(0.42, 0.72, d))*(0.78 + 0.22*sin(p.x*9.0 + vRnd.x*6.0)*sin(p.y*8.0 + vRnd.y*6.0));
  float bok = 1.0 - smoothstep(0.35, 0.98, d);                      // out-of-focus flakes: flat blurred disc
  float a = mix(mix(soft*1.1, bok*0.7, vRnd.w*0.4), crisp, vSharp*vSharp);
#else
  float d = length(vec2(vQ.x, y));
  float a = exp(-3.2*d*d) - 0.041;
  float s = clamp(vQ.y/max(vLen, 0.001), 0.0, 1.0);
  // a falling drop wobbles while the shutter is open, so its image beads unevenly along the streak
  a *= smoothstep(0.0, 0.18 + 0.2*vRnd.x, s)*smoothstep(0.0, 0.12 + 0.25*vRnd.y, 1.0 - s)*1.25;
  a *= 0.72 + 0.28*sin(s*(7.0 + 16.0*vRnd.z) + vRnd.x*6.28)*sin(s*(3.0 + 5.0*vRnd.y) + vRnd.z*6.28);
#endif
  a = clamp(a, 0.0, 1.0)*vAlpha;
  if (a < 0.0004) discard;
  gl_FragColor = vec4(vCol*a, a);
}`;

const SHELL_VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec2 aShell; varying vec3 vDir; varying vec2 vShell;
void main(){
  vDir = position; vShell = aShell;
  gl_Position = projectionMatrix*vec4(mat3(viewMatrix)*(position*aShell.x), 1.0);
  #include <logdepthbuf_vertex>
}`;
const SHELL_FS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vDir; varying vec2 vShell;
uniform sampler2D uNoise; uniform vec3 uE1, uE2, uAxis; uniform vec2 uLean, uWindOff, uWindN; uniform vec3 uCamP;
uniform float uRain, uSnow, uTime, uStreakT, uCeil, uGroundY;
${LIGHT}
void main(){
  #include <logdepthbuf_fragment>
  vec3 dir = normalize(vDir);
  vec3 p = dir*vShell.x;
  float h = uCamP.y + p.y - uGroundY;
  vec2 col = uCamP.xz + p.xz + uLean*p.y - uWindOff;                 // follow the slanted rain down to a common level
  float c1 = textureLod(uNoise, col/1900.0 + vShell.y, 0.0).r;
  float c2 = textureLod(uNoise, col/520.0 + vShell.y*3.1, 0.0).g;
  float c3 = textureLod(uNoise, col/150.0 + vShell.y*5.7, 0.0).b;
  float sheet = smoothstep(0.42, 0.78, c1*0.45 + c2*0.35 + c3*0.2);
  // threads: meridians about the axis along which rain seems to come (wind + own motion)
  float ct = dot(dir, uAxis);
  float phi = atan(dot(dir, uE1), dot(dir, uE2))/6.2831853;
  float pole = 1.0 - ct*ct;
  float th = acos(clamp(ct, -1.0, 1.0));
  float f1 = textureLod(uNoise, vec2(phi*30.0 + vShell.y, 3.0*(th - uStreakT*28.0/vShell.x) + vShell.y), 0.0).a;
  float f2 = textureLod(uNoise, vec2(phi*13.0 + vShell.y*2.3, 1.4*(th - uStreakT*28.0/vShell.x)), 0.0).a;
  float thread = mix(1.0, 0.45 + 1.1*f1*f1 + 0.35*f2, smoothstep(0.02, 0.25, pole));
  float aR = uRain*(0.018 + 0.17*uRain*sheet*(0.4 + 0.6*uRain))*thread;
  // snow: billows, no threads
  vec2 g = uCamP.xz + p.xz - uWindOff;
  vec3 q = vec3(dot(g, uWindN), h, dot(g, vec2(-uWindN.y, uWindN.x)))*(1.0 + 60.0/vShell.x);
  float b1 = textureLod(uNoise, vec2(q.x/330.0, q.y/130.0 + q.z/410.0) + vShell.y, 0.0).g;
  float b2 = textureLod(uNoise, vec2(q.z/170.0 + q.y/600.0, q.x/290.0 - q.y/500.0) + vShell.y, 0.0).b;
  b1 = b1*0.55 + b2*0.45; b2 = textureLod(uNoise, vec2(q.x/120.0, (q.y*1.6 + q.z*0.7)/60.0), 0.0).b;
  float aS = uSnow*uSnow*(0.2 + 0.8*smoothstep(0.25, 0.8, b1*0.7 + b2*0.3)*(0.35 + 0.65*sheet))*(0.55 + 0.45*exp(-max(h, 0.0)/90.0));
  aR = min(aR + uRain*uRain*0.45*(1.0 - smoothstep(20.0, 90.0, uCamP.y - uGroundY))*exp(-max(h, 0.0)/(3.0 + vShell.x*0.008))*(0.6 + 0.6*c3), 0.75);     // spray thrown up along the ground
  float ceilF = smoothstep(0.0, 120.0, uCeil - p.y);
  // a shell stands for the air before it: thin it out where the ground is about to cut it, or the cut shows as a ring
  if (dir.y < 0.0) ceilF *= mix(1.0, smoothstep(1.0, 1.8, (uCamP.y - uGroundY)/(-dir.y*vShell.x)), max(smoothstep(12.0, 60.0, uCamP.y - uGroundY), 1.0 - smoothstep(190.0, 400.0, vShell.x)));
  aR *= ceilF; aS *= ceilF;
  vec3 veil = mix(uHorizon, uSky, clamp(dir.y*1.2, 0.0, 1.0)*0.6);
  float c = dot(dir, uKeyDir);
  vec3 Lr = veil*0.93 + uKey*0.0796*(0.7*hg(c, 0.8) + 0.3) + uFlash;
  vec3 Ls = mix(veil, snowLight(dir), 0.5);
  float a = 1.0 - (1.0 - aR)*(1.0 - aS);
  if (a < 0.0005) discard;
  gl_FragColor = vec4((Lr*aR + Ls*aS)/(aR + aS)*a, a);
}`;

const SPLASH_VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aHit; attribute vec2 aRnd;
uniform vec3 uOff; uniform float uTime, uF, uOpacity, uPuddle;
varying vec2 vP; varying float vAge, vKind, vA, vPx; varying vec2 vR; varying vec3 vCol;
${LIGHT}
void main(){
  float age = uTime - aHit.w; if (age < -2048.0) age += 4096.0;
  float flat_ = position.z;                                       // 1: ring lying on the ground, 0: crown standing up
  float life = flat_ > 0.5 ? 0.30 : 0.17;
  vec3 rel = aHit.xyz + uOff;
  float dist = length(rel);
  vAge = age/life; vKind = flat_; vR = aRnd;
  float size = mix(0.075, 0.20, aRnd.x*aRnd.x)*(flat_ > 0.5 ? 1.25 : 1.0);
  vec3 vp = mat3(viewMatrix)*rel;
  if (age < 0.0 || vAge > 1.0 || vp.z > -0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 off;
  if (flat_ > 0.5) off = vec3(position.x, 0.02/size, position.y)*size;
  else {
    vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), rel));
    off = (side*position.x + vec3(0.0, position.y + 0.9, 0.0))*size;
  }
  vPx = size*uF/dist;
  vp = (vp + mat3(viewMatrix)*off)*0.993;
  gl_Position = projectionMatrix*vec4(vp, 1.0);
  #include <logdepthbuf_vertex>
  vP = position.xy;
  vec3 dir = rel/dist;
  float graze = pow(1.0 - clamp(-dir.y, 0.0, 1.0), 3.0);
  vA = uOpacity*(1.0 - smoothstep(55.0, 95.0, dist))*(flat_ > 0.5 ? (0.10 + 0.5*graze)*mix(0.25, 1.0, uPuddle)*smoothstep(2.0, 7.0, vPx) : 0.55*(0.35 + 0.65*aRnd.y));
  vCol = flat_ > 0.5 ? uHorizon*0.6 + uSky*0.4 + uFlash : dropLight(dir);
}`;
const SPLASH_FS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vP; varying float vAge, vKind, vA, vPx; varying vec2 vR; varying vec3 vCol;
float h1(float n){ return fract(sin(n*91.17 + vR.x*37.0 + vR.y*17.3)*4375.85); }
void main(){
  #include <logdepthbuf_fragment>
  float px = 1.0/vPx, a = 0.0;
  if (vKind > 0.5) {
    float r = length(vP), R = 0.12 + 0.8*sqrt(vAge);
    float w = max(0.05, px*0.8);
    a = exp(-pow((r - R)/w, 2.0)) + 0.5*exp(-pow((r - R*0.62)/w, 2.0));
    a *= (1.0 - vAge)*(1.0 - vAge)*(0.6 + 0.4*sin(atan(vP.y, vP.x)*2.0 + vR.x*6.28))*0.05/w;
  } else {
    // a thin torn crown and a handful of thrown droplets on real arcs
    float t = vAge;
    for (int i = 0; i < 7; i++) {
      float fi = float(i);
      float vx = (h1(fi) - 0.5)*2.1, vy = 1.3 + 2.4*h1(fi + 9.0);
      vec2 c = vec2(vx*t*(1.0 + 0.3*h1(fi + 3.0)), -0.88 + vy*t - 2.9*t*t);
      float w = max(0.045 + 0.07*h1(fi + 5.0), px*0.6);
      vec2 q = vP - c; q.y *= 0.75;
      a += exp(-dot(q, q)/(w*w))*(0.05*0.05/(w*w)*3.0 + 0.12)*(0.5 + h1(fi + 11.0));
    }
    float wid = 0.10 + 0.5*sqrt(t), hh = 0.75*sin(min(t*2.2, 1.0)*3.1416)*(0.7 + 0.6*vR.y);
    float x = vP.x/wid, y = (vP.y + 0.9)/max(hh, 0.02);
    float rim = 0.75 + 0.35*sin(vP.x*31.0 + vR.x*40.0)*sin(vP.x*17.0 + vR.y*30.0);
    a += 0.33*smoothstep(1.15, 0.55, abs(x))*step(0.0, y)*smoothstep(rim, rim*0.35, y)*(0.35 + 0.65*abs(x))*(1.0 - t);
    a *= smoothstep(-1.0, -0.86, vP.y)*(1.0 - smoothstep(0.8, 1.0, max(abs(vP.x), abs(vP.y))));
  }
  a = min(a, 1.0)*vA;
  if (a < 0.001) discard;
  gl_FragColor = vec4(vCol*a, a);
}`;

const HAIL_VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aHit; attribute vec4 aRnd4;
uniform vec3 uOff, uWind3, uCamVel; uniform float uTime, uF, uExposure;
varying vec2 vQ; varying float vLen, vA, vSpin; varying vec4 vR; varying vec3 vDir;
void main(){
  float age = uTime - aHit.w; if (age < -2048.0) age += 4096.0;
  float D = mix(0.022, 0.085, aRnd4.x*aRnd4.x);
  float v0 = 34.0 + 260.0*D;
  vec3 rel = aHit.xyz + uOff, vel = vec3(uWind3.x*0.5, -v0, uWind3.z*0.5);
  float A = 1.0;
  if (age < 0.0) rel += vel*age;
  else {
    // three shrinking bounces, thrown sideways off rough ground
    float ang = aRnd4.y*6.2831853, vy = 5.0 + 11.0*aRnd4.z, vh = 1.0 + 5.0*aRnd4.w, t = age; vec2 xz = vec2(0.0); float y = 0.0;
    vel = vec3(0.0);
    for (int i = 0; i < 4; i++) {
      float T = 2.0*vy/32.2;
      vec2 hv = vec2(cos(ang), sin(ang))*vh;
      if (t < T) { xz += hv*t; y = vy*t - 16.1*t*t; vel = vec3(hv.x, vy - 32.2*t, hv.y); break; }
      xz += hv*T; t -= T; vy *= 0.38; vh *= 0.55; ang += (aRnd4.x - 0.5)*2.6;
    }
    rel += vec3(xz.x, y, xz.y);
    D *= 1.0 - smoothstep(3.0, 6.0, age);
  }
  rel.y += D*0.42;
  float dist = length(rel);
  vec3 vp = mat3(viewMatrix)*rel, vv = mat3(viewMatrix)*(vel - uCamVel);
  vec3 a = vp - vv*uExposure*0.5, b = vp + vv*uExposure*0.5;
  if (age < -1.2 || age > 6.0 || D < 0.001 || a.z > -0.4 || b.z > -0.4) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 sa = a.xy/-a.z*uF, sb = b.xy/-b.z*uF, d = sb - sa; float len = length(d);
  d = len > 0.6 ? d/len : vec2(0.0, 1.0); if (len <= 0.6) { len = 0.0; sa = sb = vp.xy/-vp.z*uF; }
  float Dpx = D*uF/-vp.z, W = max(Dpx, 1.2), hw = 0.5*W*1.15, t = position.y*0.5 + 0.5, zv = mix(a.z, b.z, t)*0.993;     // same pixel, a touch nearer: never lost in the depth steps of the ground
  vec2 s = mix(sa, sb, t) + (vec2(-d.y, d.x)*position.x + d*position.y)*hw;
  gl_Position = projectionMatrix*vec4(s*(-zv)/uF, zv, 1.0);
  #include <logdepthbuf_vertex>
  vLen = len/hw; vQ = vec2(position.x, t*vLen + position.y);
  vA = A*min(1.0, Dpx*Dpx/(W*(W + len))*(len > 0.0 ? 2.2 : 1.0))*(1.0 - smoothstep(60.0, 90.0, dist));
  vR = aRnd4; vDir = rel/dist; vSpin = d.x;
}`;
const HAIL_FS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vQ; varying float vLen, vA, vSpin; varying vec4 vR; varying vec3 vDir;
${LIGHT}
void main(){
  #include <logdepthbuf_fragment>
  vec2 p = vec2(vQ.x, vQ.y - clamp(vQ.y, 0.0, vLen))*1.15;
  float th = atan(p.y, p.x);
  float r = length(p)*(1.0 + 0.05*sin(3.0*th + vR.y*20.0) + 0.04*sin(5.0*th + vR.z*30.0));
  if (r > 1.15) discard;
  float still = 1.0 - smoothstep(0.0, 1.5, vLen);
  float nz = sqrt(max(0.0, 1.0 - r*r));
  vec3 vN = normalize(vec3(p, nz + 0.05));
  vec3 n = normalize(mat3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0], viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1], viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])*vN);
  // cloudy ice: light soaks through (wrapped), milky core, clearer rim, small wet highlight
  float milk = 0.55 + 0.35*nz + 0.08*sin(p.x*7.0 + vR.x*40.0)*sin(p.y*6.0 + vR.w*40.0);
  vec3 amb = mix(uGround, uSky, 0.5 + 0.5*n.y)*0.75 + uHorizon*0.25;
  vec3 L = amb*milk + uKey*0.3183*(0.35 + 0.65*max(0.0, dot(n, uKeyDir)*0.6 + 0.4))*milk + uFlash*milk;
  vec3 h = normalize(uKeyDir - vDir);
  L += uKey*pow(max(dot(n, h), 0.0), 90.0)*0.9*still + uSky*pow(1.0 - nz, 4.0)*0.12;
  float a = (1.0 - smoothstep(0.82, 1.12, r))*vA*mix(1.0, 0.96, still);
  gl_FragColor = vec4(L*a, a);
}`;

const DRIFT_VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aLayer;
uniform sampler2D uGrid; uniform vec3 uGridInfo, uCamPos; uniform float uHalf;
varying vec3 vRel; varying vec2 vW; varying float vLayer, vEdge;
void main(){
  vec2 cell = floor(uCamPos.xz/uGridInfo.x) + position.xy;
  vec2 wp = cell*uGridInfo.x;
  float gy = texture2D(uGrid, (cell + 0.5)/uGridInfo.y).r;
  float lift = 0.12 + aLayer*aLayer*2.2;
  vec3 rel = vec3(wp.x, gy + lift, wp.y) - uCamPos;
  vRel = rel; vW = wp; vLayer = aLayer;
  vEdge = 1.0 - smoothstep(0.55, 0.95, length(position.xy)/uHalf);
  gl_Position = projectionMatrix*vec4(mat3(viewMatrix)*rel, 1.0);
  #include <logdepthbuf_vertex>
}`;
const DRIFT_FS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uNoise; uniform vec2 uWindN, uScroll; uniform float uAmount, uTime;
varying vec3 vRel; varying vec2 vW; varying float vLayer, vEdge;
${LIGHT}
void main(){
  #include <logdepthbuf_fragment>
  // stream coordinates: long down wind, narrow across, meandering
  vec2 w = vec2(dot(vW, uWindN), dot(vW, vec2(-uWindN.y, uWindN.x)));
  float s = w.x - uScroll.x*(1.0 + 0.12*vLayer);
  float me = (texture2D(uNoise, vec2(s/260.0, w.y/190.0)).r - 0.5)*10.0 + (texture2D(uNoise, vec2(s/70.0 + 0.3, w.y/60.0)).g - 0.5)*2.5;
  float a1 = texture2D(uNoise, vec2(s/150.0 + vLayer*0.13, (w.y + me)/21.0)).g;
  float a2 = texture2D(uNoise, vec2(s/46.0, (w.y + me*1.2)/6.5 + vLayer*0.21)).b;
  float a3 = texture2D(uNoise, vec2(s/420.0, w.y/330.0) + 0.41).r;
  float a4 = texture2D(uNoise, vec2(s/17.0, (w.y + me*1.1)/2.3 + vLayer*0.37)).b;
  float f = a1*0.42 + a2*0.36 + a4*0.22;
  float wisp = smoothstep(0.38 + 0.10*vLayer, 0.92, f)*smoothstep(0.22, 0.66, a3);
  vec3 dir = normalize(vRel);
  float path = clamp(0.35/max(abs(dir.y), 0.05), 0.5, 3.0);           // a thin layer seen edge-on is denser
  float a = 1.0 - exp(-wisp*path*uAmount*mix(0.75, 0.2, vLayer));
  a *= vEdge*smoothstep(1.0, 9.0, length(vRel));
  if (a < 0.002) discard;
  gl_FragColor = vec4(snowLight(dir)*a, a);
}`;

const BOLT_VS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aP0, aP1, aP2, aP3;          // previous, start, end, next; w: luminance, front time at start, at end, 1 on the main channel
uniform vec3 uOff; uniform float uF, uWidth;
varying float vX, vT, vLum, vMain;
vec3 toView(vec3 p){ return mat3(viewMatrix)*(p + uOff); }
void main(){
  vec3 v0 = toView(aP0.xyz), v1 = toView(aP1.xyz), v2 = toView(aP2.xyz), v3 = toView(aP3.xyz);
  const float zn = -2.0;
  if (v1.z > zn && v2.z > zn) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (v1.z > zn) { v1 = mix(v2, v1, (v2.z - zn)/(v2.z - v1.z)); v0 = v1; }
  if (v2.z > zn) { v2 = mix(v1, v2, (v1.z - zn)/(v1.z - v2.z)); v3 = v2; }
  v0.z = min(v0.z, zn); v3.z = min(v3.z, zn);
  vec2 s0 = v0.xy/-v0.z*uF, s1 = v1.xy/-v1.z*uF, s2 = v2.xy/-v2.z*uF, s3 = v3.xy/-v3.z*uF;
  vec2 d = s2 - s1; float dl = length(d);
  if (dl < 1.2) d = mix(s3 - s0, d, smoothstep(0.5, 1.2, dl));                // pieces shorter than a pixel have no usable direction of their own
  float dd = length(d); d = dd > 1e-4 ? d/dd : vec2(0.0, 1.0);
  vec2 e = position.y < 0.0 ? s1 - s0 : s3 - s2; float el = length(e); e = el > 0.8 ? e/el : d;
  if (dot(e, d) < -0.2) e = d;
  vec2 n = vec2(-d.y, d.x), m = n + vec2(-e.y, e.x); float ml = length(m);
  m = ml > 0.3 ? m/ml : n;
  float mit = min(1.0/max(dot(m, n), 0.3), 1.7);
  vec3 v = position.y < 0.0 ? v1 : v2;
  float lum = aP0.w, tw = uWidth*mix(0.35 + 0.4*lum, 1.0, aP3.w);
  float want = tw*uF/-v.z, W = max(want, mix(1.2, 1.4, aP3.w));      // never thinner than this on screen; light spread instead
  vec2 s = (position.y < 0.0 ? s1 : s2) + m*mit*position.x*W*2.4;
  gl_Position = projectionMatrix*vec4(s*(-v.z)/uF, v.z, 1.0);
  #include <logdepthbuf_vertex>
  vX = position.x*2.4; vMain = aP3.w; vT = position.y < 0.0 ? aP1.w : aP2.w;
  vLum = lum*pow(clamp(want/W, 0.0, 1.0), 0.4);
}`;
const BOLT_FS = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor; uniform float uFront, uLeader, uMain, uBranch;
varying float vX, vT, vLum, vMain;
void main(){
  #include <logdepthbuf_fragment>
  float prof = exp(-vX*vX*5.5) + 0.035*exp(-abs(vX)*2.4);          // hot core, thin halo of its own so the edge never steps
  float ahead = uFront - vT;
  float shown = step(0.0, ahead);
  float lead = uLeader*shown*(0.12*vLum + 1.6*exp(-ahead*45.0));
  float I = lead + mix(uBranch*vLum, uMain*vLum, vMain)*shown;
  if (I < 1e-4) discard;
  gl_FragColor = vec4(uColor*I*prof*(1.0 - smoothstep(1.9, 2.4, abs(vX))), 0.0);
}`;

/* ------------------------------------------------------------------ helpers */

function noiseTexture(THREE, N = 128) {      // r,g,b: tiling smooth noise, coarse to fine; a: streak noise (fine across, long down)
  const rnd = mulberry(.3717), data = new Uint8Array(N * N * 4), tmp = new Float32Array(N * N);
  const layer = (cx, cy, oct, ch) => {
    tmp.fill(0); let amp = 1;
    for (let o = 0; o < oct; o++, cx *= 2, cy *= 2, amp *= .55) {
      if (cx > N) break; cy = Math.min(cy, N);
      const g = new Float32Array(cx * cy).map(rnd);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const fx = x * cx / N, fy = y * cy / N, ix = fx | 0, iy = fy | 0, u = fx - ix, v = fy - iy, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
        const jx = (ix + 1) % cx, jy = (iy + 1) % cy;
        tmp[y * N + x] += amp * lerp(lerp(g[iy * cx + ix], g[iy * cx + jx], su), lerp(g[jy * cx + ix], g[jy * cx + jx], su), sv);
      }
    }
    let lo = 1e9, hi = -1e9; for (const v of tmp) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    for (let i = 0; i < N * N; i++) data[i * 4 + ch] = 255 * (tmp[i] - lo) / (hi - lo);
  };
  layer(4, 4, 5, 0); layer(6, 6, 5, 1); layer(9, 9, 4, 2); layer(64, 4, 2, 3);
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/* ------------------------------------------------------------------ lightning channel */

// Returns Float32Array of 16 floats per segment. Leader heading changes follow Hill's (1968) statistics: about 16 degrees mean,
// at every scale, so a coarse walk is refined by midpoint displacement with the same relative roughness.
function buildChannel({ from, to, seed, kind, minSeg = 12, maxSeg = 2600 }) {
  const rnd = mulberry(seed || .5), gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(TAU * rnd());
  const crawl = kind === 'crawler', out = [], O = from;
  const T = [to.x - O.x, to.y - O.y, to.z - O.z], D = Math.hypot(...T);
  const flat = crawl ? .4 : 1;
  const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return v; };
  const walk = (start, head, len, n, sigma, bias, pull, target) => {
    const P = [start.slice()], h = norm(head.slice()), st = len / n, slow = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const p = P[P.length - 1], f = i / n;
      let goal = bias;
      if (target) goal = norm([target[0] - p[0], target[1] - p[1], target[2] - p[2]]);
      const k = target ? pull + .7 * f * f * f : pull;
      for (let a = 0; a < 3; a++) { slow[a] = slow[a] * .86 + gauss() * sigma * .34; h[a] = h[a] * (1 - k) + goal[a] * k + (slow[a] * .5 + gauss() * sigma) * (a === 1 ? flat : 1); }
      if (!crawl && h[1] > .12) h[1] = .12 * rnd();                    // a downward leader seldom climbs
      norm(h);
      P.push([p[0] + h[0] * st, p[1] + h[1] * st, p[2] + h[2] * st]);
    }
    if (target) { const e = P[n], d = [target[0] - e[0], target[1] - e[1], target[2] - e[2]]; for (let i = 1; i <= n; i++) for (let a = 0; a < 3; a++) P[i][a] += d[a] * i / n; }
    return P;
  };
  const refine = (P, min) => {
    for (let g = 0; g < 5; g++) {
      const l = Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]);
      if (l < min * 1.8) break;
      const Q = [P[0]];
      for (let i = 1; i < P.length; i++) {
        const a = P[i - 1], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), amp = L * (rnd() < .16 ? .24 : .10);
        const f = .38 + .24 * rnd();
        Q.push([lerp(a[0], b[0], f) + gauss() * amp, lerp(a[1], b[1], f) + gauss() * amp * .8, lerp(a[2], b[2], f) + gauss() * amp], b);
      }
      P = Q;
    }
    return P;
  };
  const emit = (P, l0, l1, t0, t1, main) => {
    const n = P.length - 1;
    let sw = 1; const swell = () => sw = clamp(sw + gauss() * .05 + (1 - sw) * .04, .5, 1.3);       // a real channel is not evenly bright
    for (let i = 0; i < n && out.length < maxSeg * 16; i++) {
      const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n, i + 2)], f = i / n;
      out.push(a[0], a[1], a[2], main ? (crawl ? smooth(0, .1, f) * (1 - .97 * smooth(.6, 1, f)) : .06 + .94 * smooth(0, .09, f)) * swell() : lerp(l0, l1, Math.pow(f, .7)), b[0], b[1], b[2], lerp(t0, t1, f), c[0], c[1], c[2], lerp(t0, t1, (i + 1) / n), d[0], d[1], d[2], main);
    }
  };
  const nm = Math.max(18, Math.min(72, Math.round(D / (crawl ? 300 : 120))));
  let first = norm(T.slice());
  if (!crawl) first = norm([first[0] + gauss() * .5, first[1], first[2] + gauss() * .5]);
  const coarse = walk([0, 0, 0], first, D * 1.06, nm, crawl ? .34 : .33, null, .13, T);
  emit(refine(coarse, minSeg), 1, 1, 0, 1, 1);
  const jobs = [];
  const sprout = (P, level, len, l0, t0, t1) => {
    const n = P.length - 1, dens = (crawl ? [.8, .5, .3, .15] : [.62, .34, .2, .1])[level] ?? 0;
    for (let i = 1; i < n; i++) {
      const f = i / n;
      // to ground: the leader branches most in its upper two thirds
      const here = dens * (crawl ? 1 : level ? 1 : smooth(0, .12, f) * (1 - .75 * smooth(.6, 1, f)));
      if (rnd() > here) continue;
      const dir = norm([P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1], P[i + 1][2] - P[i][2]]);
      // direction: 25 to 60 degrees off the parent, down and away
      let ax = [gauss(), gauss() * flat, gauss()]; const dp = ax[0] * dir[0] + ax[1] * dir[1] + ax[2] * dir[2];
      ax = norm([ax[0] - dp * dir[0], ax[1] - dp * dir[1], ax[2] - dp * dir[2]]);
      const an = (crawl ? .5 : .4) + .65 * rnd(), hd = [0, 1, 2].map(a => dir[a] * Math.cos(an) + ax[a] * Math.sin(an));
      if (!crawl && hd[1] > -.12) hd[1] = -.12 - .3 * rnd();
      if (crawl) hd[1] *= .3;
      norm(hd);
      const u = rnd(), L = len * (crawl ? .06 + .5 * u * u : (.05 + .5 * u * u) * (level ? .8 : 1.05 - .55 * f));
      const bias = norm(crawl ? [hd[0] * .8 + first[0] * .25, .14 * gauss(), hd[2] * .8 + first[2] * .25] : [hd[0] * .75, hd[1] * .6 - .5, hd[2] * .75]);
      const big = L / len, lum = l0 * clamp((crawl ? .32 : .2) + 1.1 * big * (.4 + .8 * rnd()), 0, crawl ? .8 : .65);
      jobs.push({ s: P[i], hd, L, bias, level: level + 1, lum, t0: lerp(t0, t1, f), t1: lerp(t0, t1, f) + (t1 - t0) * big * .9 });
    }
  };
  sprout(coarse, 0, D, 1, 0, 1);
  while (jobs.length && out.length < maxSeg * 16) {
    jobs.sort((a, b) => b.L - a.L); const j = jobs.shift();
    if (j.L < minSeg * 2.5) continue;
    const n = Math.max(4, Math.min(34, Math.round(j.L / (crawl ? 220 : 90)))), P = walk(j.s, j.hd, j.L, n, crawl ? .28 : .32, j.bias, crawl ? .24 : .14, null);
    emit(refine(P, minSeg * 1.15), j.lum, j.lum * .1, j.t0, j.t1, 0);
    sprout(P, j.level, j.L, j.lum, j.t0, j.t1);
  }
  return new Float32Array(out);
}

/* ------------------------------------------------------------------ main */

function createPrecip({ THREE, env, quality = 'high' }) {
  const group = new THREE.Group(); group.name = 'precip';
  const trash = [];
  const keep = o => (trash.push(o), o);
  const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  let Q = QUALITY[quality] || QUALITY.high;
  const MAX = QUALITY.high, rnd = mulberry(.61803);
  const size = new THREE.Vector2(1920, 1080);

  const L = { uKeyDir: { value: V3(0, 1, 0) }, uKey: { value: V3() }, uSky: { value: V3() }, uHorizon: { value: V3() }, uGround: { value: V3() }, uFlash: { value: V3() } };
  const S = { uTime: { value: 0 }, uF: { value: 900 }, uExposure: { value: 1 / 60 }, uOmega: { value: V3() }, uCeil: { value: 1e9 }, uInner: { value: 0 }, uWind: { value: new THREE.Vector2() }, uCamPos: { value: V3() } };
  const snowExp = { value: 1 / 200 };          // flakes are photographed quicker than rain, else they smear into sausages
  const noise = keep(noiseTexture(THREE));

  const readF = (renderer, scene, camera) => {   // pixel focal length of whatever target is being drawn into
    const rt = renderer.getRenderTarget(); let h;
    if (rt) h = rt.viewport ? rt.viewport.w : rt.height; else h = renderer.getDrawingBufferSize(size).y;
    S.uF.value = camera.projectionMatrix.elements[5] * .5 * h;
  };
  const material = (vs, fs, uniforms, extra = {}) => {
    const { defines, ...rest } = extra;
    return keep(new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: { ...L, ...S, ...uniforms }, defines: defines || {}, transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, toneMapped: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, ...rest }));
  };
  const add = (geo, mat, order, parent = group) => {
    const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false; m.visible = false; m.onBeforeRender = readF; parent.add(m); return m;
  };
  const quad = keep(new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)), quadIx = new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1);
  const inst = (attrs) => { const g = keep(new THREE.InstancedBufferGeometry()); g.setAttribute('position', quad); g.setIndex(quadIx); for (const k in attrs) g.setAttribute(k, attrs[k]); g.instanceCount = 0; return g; };
  delete quad.dispose; trash.splice(trash.indexOf(quad), 1);

  // one seed buffer serves every box
  const seeds = new Float32Array(Math.ceil(MAX.rain * .5) * 4); for (let i = 0; i < seeds.length; i++) seeds[i] = Math.min(rnd(), .999999);
  const seedAttr = new THREE.InstancedBufferAttribute(seeds, 4);

  const arr3 = () => Array.from({ length: CLASSES }, () => V3());
  const cloud = (boxes, defines, order) => boxes.map((b, i) => {
    const u = { uBox: { value: V3(b.L, b.H, b.L) }, uCentre: { value: V3() }, uOrigin: { value: V3() }, uDrift: { value: arr3() }, uVel: { value: arr3() }, uDia: { value: new Float32Array(CLASSES) }, uGain: { value: b.gain }, uAperture: { value: .02 }, uOpacity: { value: 1 } };
    if (defines.SNOW) u.uExposure = snowExp;
    const mesh = add(inst({ aSeed: seedAttr }), material(PARTICLE_VS, PARTICLE_FS, u, { defines }), order + 2 - i);
    return { ...b, mesh, u, drift: Array.from({ length: CLASSES }, () => [0, 0, 0]) };
  });
  const rain = cloud(RAIN_BOX, { FEATHER: '1.9' }, 20);
  const snow = cloud(SNOW_BOX, { SNOW: 1, FEATHER: '1.7' }, 20);

  // ground heights on a toroidal grid, filled a few rows at a time as the camera moves
  const GN = 64, GC = 6, grid = new Float32Array(GN * GN), gridKey = new Int32Array(GN * GN * 2).fill(0x7fffffff);
  const gridTex = keep(new THREE.DataTexture(grid, GN, GN, THREE.RedFormat, THREE.FloatType)); gridTex.wrapS = gridTex.wrapT = THREE.RepeatWrapping; gridTex.magFilter = gridTex.minFilter = THREE.NearestFilter;
  const gridU = { uGrid: { value: gridTex }, uGridInfo: { value: V3(GC, GN, 0) } };
  let gcx = NaN, gcy = NaN;
  function fillGrid(cam, height) {
    const cx = Math.floor(cam.x / GC), cz = Math.floor(cam.z / GC); if (cx === gcx && cz === gcy) return; gcx = cx; gcy = cz;
    let dirty = false;
    for (let j = -GN / 2; j < GN / 2; j++) for (let i = -GN / 2; i < GN / 2; i++) {
      const X = cx + i, Z = cz + j, k = pmod(Z, GN) * GN + pmod(X, GN);
      if (gridKey[k * 2] === X && gridKey[k * 2 + 1] === Z) continue;
      gridKey[k * 2] = X; gridKey[k * 2 + 1] = Z; grid[k] = height(X * GC, -Z * GC) || 0; dirty = true;
    }
    if (dirty) gridTex.needsUpdate = true;
  }

  const blowU = { uBox: { value: V3(110, 10, 110) }, uCentre: { value: V3() }, uOrigin: { value: V3() }, uDrift: { value: arr3() }, uVel: { value: arr3() }, uDia: { value: new Float32Array(CLASSES).map((_, i) => .006 + .0013 * i) }, uGain: { value: 9 }, uAperture: { value: .02 }, uOpacity: { value: 1 }, ...gridU };
  const blow = { L: 110, H: 10, u: blowU, drift: Array.from({ length: CLASSES }, () => [0, 0, 0]), mesh: add(inst({ aSeed: seedAttr }), material(PARTICLE_VS, PARTICLE_FS, blowU, { defines: { SNOW: 1, BLOW: 1, FEATHER: '1.7' } }), 19) };

  // drifting snow: a few sheets draped just over the ground
  const dn = 28, dpos = [], dix = [];
  for (let j = -dn; j <= dn; j++) for (let i = -dn; i <= dn; i++) dpos.push(i, j, 0);
  for (let j = 0; j < 2 * dn; j++) for (let i = 0; i < 2 * dn; i++) { const a = j * (2 * dn + 1) + i, b = a + 2 * dn + 1; dix.push(a, b, a + 1, a + 1, b, b + 1); }
  const dg = keep(new THREE.InstancedBufferGeometry()); dg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(dpos), 3)); dg.setIndex(dix);
  dg.setAttribute('aLayer', new THREE.InstancedBufferAttribute(new Float32Array([0, .4, .7, 1]), 1)); dg.instanceCount = 0;
  const driftU = { ...gridU, uHalf: { value: dn }, uNoise: { value: noise }, uWindN: { value: new THREE.Vector2(1, 0) }, uScroll: { value: new THREE.Vector2() }, uAmount: { value: 0 } };
  const drift = add(dg, material(DRIFT_VS, DRIFT_FS, driftU), 18);

  // distant sheets of rain or snow
  const sg0 = new THREE.SphereGeometry(1, 40, 20), sg = keep(new THREE.InstancedBufferGeometry()); sg.setAttribute('position', sg0.attributes.position); sg.setIndex(sg0.index); sg0.dispose();
  sg.setAttribute('aShell', new THREE.InstancedBufferAttribute(new Float32Array([1500, .13, 520, .47, 190, .81, 75, .29]), 2)); sg.instanceCount = 0;
  const shellU = { uNoise: { value: noise }, uE1: { value: V3(1) }, uE2: { value: V3(0, 0, 1) }, uAxis: { value: V3(0, 1, 0) }, uLean: { value: new THREE.Vector2() }, uWindOff: { value: new THREE.Vector2() }, uWindN: driftU.uWindN, uCamP: { value: V3() }, uRain: { value: 0 }, uSnow: { value: 0 }, uStreakT: { value: 0 }, uGroundY: { value: 0 } };
  const shell = add(sg, material(SHELL_VS, SHELL_FS, shellU), 17);
  const windOff = [0, 0];

  // splashes and hail live in ring buffers; positions are kept in doubles and sent relative to an anchor near the camera
  const anchor = V3(1e12);
  const ring = (n, extra, k) => { const hit = new Float32Array(n * 4), r = new Float32Array(n * k), world = new Float64Array(n * 3); for (let i = 0; i < n; i++) hit[i * 4 + 3] = -1500; for (let i = 0; i < r.length; i++) r[i] = rnd();
    const a = new THREE.InstancedBufferAttribute(hit, 4); a.setUsage(THREE.DynamicDrawUsage); return { n, hit, world, attr: a, head: 0, owed: 0, attrs: { aHit: a, [extra]: new THREE.InstancedBufferAttribute(r, k) } }; };
  const sp = ring(MAX.splash, 'aRnd', 2), ha = ring(MAX.hail, 'aRnd4', 4);
  const off = { value: V3() };
  const spg = keep(new THREE.InstancedBufferGeometry());
  spg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1]), 3)); spg.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  for (const k in sp.attrs) spg.setAttribute(k, sp.attrs[k]); spg.instanceCount = 0;
  const splash = add(spg, material(SPLASH_VS, SPLASH_FS, { uOff: off, uOpacity: { value: 1 }, uPuddle: { value: 0 } }), 16);
  const hail = add(inst(ha.attrs), material(HAIL_VS, HAIL_FS, { uOff: off, uWind3: { value: V3() }, uCamVel: { value: V3() } }), 21);
  let hailLeft = 0;

  function setAnchor(cam) {
    if (Math.abs(cam.x - anchor.x) + Math.abs(cam.y - anchor.y) + Math.abs(cam.z - anchor.z) > 1500) {
      anchor.set(Math.round(cam.x), Math.round(cam.y), Math.round(cam.z));
      for (const r of [sp, ha]) { for (let i = 0; i < r.n; i++) { r.hit[i * 4] = r.world[i * 3] - anchor.x; r.hit[i * 4 + 1] = r.world[i * 3 + 1] - anchor.y; r.hit[i * 4 + 2] = r.world[i * 3 + 2] - anchor.z; } r.attr.needsUpdate = true; }
    }
    off.value.set(anchor.x - cam.x, anchor.y - cam.y, anchor.z - cam.z);
  }
  function spawn(r, limit, count, radius, cam, fwd, vel, height, delay, dt) {
    count = Math.min(count, limit);
    for (let c = 0; c < count; c++) {
      const i = r.head; r.head = (r.head + 1) % limit;
      // even over a disc pushed ahead of the camera, thicker close by
      const a = Math.atan2(fwd.z, fwd.x) + (rnd() - .5) * 2.7, d = 2.5 + radius * Math.pow(rnd(), .75), lead = delay + .08;
      const x = cam.x + Math.cos(a) * d + vel.x * lead, z = cam.z + Math.sin(a) * d + vel.z * lead, y = height(x, -z);
      if (!Number.isFinite(y)) continue;
      r.world[i * 3] = x; r.world[i * 3 + 1] = y; r.world[i * 3 + 2] = z;
      r.hit[i * 4] = x - anchor.x; r.hit[i * 4 + 1] = y - anchor.y; r.hit[i * 4 + 2] = z - anchor.z; r.hit[i * 4 + 3] = pmod(clock + delay - rnd() * dt, 4096);
    }
    if (count) r.attr.needsUpdate = true;
  }

  /* ---- lightning ---- */
  const boltGroup = new THREE.Group(); boltGroup.name = 'bolts'; group.add(boltGroup);
  const SLOTS = 5, MAXSEG = 2600, lastCam = V3();
  let lastHeight = () => 0;
  const slots = Array.from({ length: SLOTS }, () => {
    const data = new THREE.InstancedInterleavedBuffer(new Float32Array(MAXSEG * 16), 16); data.setUsage(THREE.DynamicDrawUsage);
    const attrs = {}; for (let i = 0; i < 4; i++) attrs['aP' + i] = new THREE.InterleavedBufferAttribute(data, 4, i * 4);
    const u = { uOff: { value: V3() }, uWidth: { value: 7 }, uColor: { value: V3(.80, .84, 1) }, uFront: { value: 0 }, uLeader: { value: 0 }, uMain: { value: 0 }, uBranch: { value: 0 } };
    const mesh = add(inst(attrs), material(BOLT_VS, BOLT_FS, u, { blending: THREE.CustomBlending, blendDst: THREE.OneFactor, blendDstAlpha: THREE.OneFactor }), 15, boltGroup);
    return { data, mesh, u, live: false, age: 0, end: 0, from: V3(), pos: V3(), power: 0 };
  });
  const bolts = {
    group: boltGroup, power: 0, pos: V3(), intensity: 24, onStrike: null,
    // hot-spot of the whole flash; the sky puts a point light there
    strike({ from, to, seed = rnd(), kind = 'ground' }) {
      const s = slots.find(q => !q.live) || slots.reduce((a, b) => a.age / a.end > b.age / b.end ? a : b), r = mulberry(pmod(seed * .7548776662, 1) + .0137);
      s.live = true; s.age = 0; s.kind = kind; s.from.copy(from);
      const mid = kind === 'ground' ? .12 : .5; s.pos.lerpVectors(from, to, mid); s.a = V3().copy(from); s.b = V3().copy(to);
      s.leader = kind === 'ground' ? .03 + .03 * r() : kind === 'crawler' ? .35 + .45 * r() : .02;
      const n = kind === 'cloud' ? 3 + (r() * 6 | 0) : kind === 'crawler' ? 1 + (r() * 3 | 0) : 2 + (r() * 4 | 0);
      const span = kind === 'cloud' ? .25 + .8 * r() : .2 + .6 * r();
      s.strokes = [{ t: s.leader, p: 1, tau: kind === 'ground' ? .045 : .09 }];
      for (let i = 1; i < n; i++) s.strokes.push({ t: s.leader + span * (i - .35 + .7 * r()) / n, p: kind === 'cloud' ? .25 + .75 * r() : .3 + .5 * r(), tau: .02 + .035 * r() + (r() < .25 ? .1 : 0) });
      s.end = s.leader + span + .35; s.jump = r;
      const g = s.mesh.geometry;
      if (kind === 'cloud') g.instanceCount = 0;                      // inside the cloud: only its light shows, through bolts.pos/power
      else {
        // nearest approach of the channel to the camera decides how fine its kinks are cut
        const d = Math.max(200, Math.min(from.distanceTo(lastCam), to.distanceTo(lastCam), V3().lerpVectors(from, to, .5).distanceTo(lastCam)));
        const seg = buildChannel({ from, to, seed: pmod(seed * .6180339887 + .1, 1) + .01, kind, minSeg: clamp(d * .0021, 5, 60), maxSeg: MAXSEG });
        s.data.array.set(seg); s.data.needsUpdate = true; g.instanceCount = seg.length / 16;
        s.u.uWidth.value = kind === 'crawler' ? 6 : 7;
      }
      s.u.uOff.value.copy(from).sub(lastCam); evaluate(s, 0); collect();
      if (bolts.onStrike) bolts.onStrike({ kind, from, to, pos: s.pos, distance: s.pos.distanceTo(lastCam) });
      return s;
    },
    // cells as in W.now.cells (game feet); cloudBase in feet above ground
    fromCells(cells, dt, rng = Math.random, cloudBase = 3000) {
      if (!cells) return;
      for (const c of cells) {
        if (!(c.lightning > 0) || rng() > 1 - Math.exp(-c.lightning / 60 * dt)) continue;
        const a = rng() * TAU, d = Math.sqrt(rng()) * c.r * .6, x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d, gz = lastHeight(x, y) || 0, base = gz + cloudBase, top = gz + (c.top || cloudBase + 25000);
        const u = rng(), b = rng() * TAU, seed = rng();
        if (u < .2) {
          const R = 600 + 5200 * rng() * rng(), X = x + Math.cos(b) * R, Y = y + Math.sin(b) * R;
          bolts.strike({ kind: 'ground', seed, from: V3(x, base + 350, -y), to: V3(X, lastHeight(X, Y) || 0, -Y) });
        } else if (u < .2 + .12 * (.4 + (c.anvil || 0))) {
          const R = c.r * (.8 + .9 * rng()), h = base - 60;
          bolts.strike({ kind: 'crawler', seed, from: V3(x, h, -y), to: V3(x + Math.cos(b) * R, h + 300 * (rng() - .5), -(y + Math.sin(b) * R)) });
        } else {
          const R = c.r * .5 * rng(), h0 = lerp(base, top, .15 + .3 * rng()), h1 = lerp(base, top, .3 + .5 * rng());
          bolts.strike({ kind: 'cloud', seed, from: V3(x, h0, -y), to: V3(x + Math.cos(b) * R, h1, -(y + Math.sin(b) * R)) });
        }
      }
    },
  };
  function evaluate(s, dt) {
    // light is averaged over the frame, so a stroke shorter than a frame is not missed or doubled
    const t1 = s.age + dt; let p = 0, br = 0;
    const seen = Math.max(dt, .004);
    for (let i = 0; i < s.strokes.length; i++) {
      const k = s.strokes[i], a = Math.max(t1 - seen, k.t), b = t1; if (b <= k.t) continue;
      const v = k.p * k.tau * (Math.exp(-(a - k.t) / k.tau) - Math.exp(-(b - k.t) / k.tau)) / Math.max(b - a, 1e-5);
      p += v; if (i === 0) { br += v * Math.exp(-(t1 - k.t) / .05) + (s.kind === 'crawler' ? v * .8 : 0); }
    }
    // continuing current: the channel keeps glowing weakly between strokes
    const cont = t1 > s.leader ? .035 * Math.exp(-(t1 - s.leader) / .22) : 0;
    const lead = t1 < s.leader ? 1 : 0;
    s.power = Math.min(1, p + cont * 2 + (lead ? (s.kind === 'crawler' ? .22 : .04) : 0));
    if (s.kind === 'cloud' && dt) s.pos.lerpVectors(s.a, s.b, .5 + .5 * Math.sin(s.age * 9 + s.from.x));
    const I = bolts.intensity * (s.kind === 'crawler' ? .45 : 1), U = s.u;
    U.uFront.value = lead ? Math.pow(t1 / s.leader, .85) : 2; U.uLeader.value = lead ? I * (s.kind === 'crawler' ? .35 : .05) : 0;
    U.uMain.value = I * (p + cont); U.uBranch.value = I * (s.kind === 'crawler' ? 1 : .5) * Math.min(1, br * 1.1);
    s.age = t1; if (s.age > s.end) { s.live = false; s.power = 0; }
    s.mesh.visible = s.live && s.kind !== 'cloud' && s.mesh.geometry.instanceCount > 0;
  }
  function collect() {
    let best = null, none = 1; for (const s of slots) if (s.live) { none *= 1 - s.power; if (!best || s.power > best.power) best = s; }
    bolts.power = 1 - none; if (best) bolts.pos.copy(best.pos); if (bolts.power < .001) bolts.power = 0;
  }

  /* ---- per frame ---- */
  let clock = 0, first = true;
  const prev = V3(), prevQ = new THREE.Quaternion(), camVel = V3(), fwd = V3(), tmpV = V3(), camPos = V3(), q = new THREE.Quaternion(), dq = new THREE.Quaternion(), scl = V3(), axis = V3(0, 1, 0);

  function place(b, cam, dt, vels, dias, count, groundY, squash) {
    // push the box ahead of the lens; on the ground, keep it from wasting drops below the surface
    const c = b.u.uCentre.value.set(fwd.x * b.L * .4, fwd.y * b.H * .4, fwd.z * b.L * .4);
    if (!squash) c.y = Math.max(c.y, Math.min(groundY - cam.y + b.H * .5 - 1.5, b.H * .3)); else c.y = 0;
    b.u.uOrigin.value.set(pmod(cam.x + c.x - b.L / 2, b.L), pmod(cam.y + c.y - b.H / 2, b.H), pmod(cam.z + c.z - b.L / 2, b.L));   // corner, in doubles
    for (let k = 0; k < CLASSES; k++) {
      const d = b.drift[k], v = vels[k];
      d[0] = pmod(d[0] + v[0] * dt, b.L); d[1] = pmod(d[1] + v[1] * dt, b.H); d[2] = pmod(d[2] + v[2] * dt, b.L);
      b.u.uDrift.value[k].set(d[0] + b.L, d[1] + b.H, d[2] + b.L);
      b.u.uVel.value[k].set(v[0] - camVel.x, v[1] - camVel.y, v[2] - camVel.z);
      if (dias) b.u.uDia.value[k] = dias[k];
    }
    b.mesh.geometry.instanceCount = Math.min(count | 0, seedAttr.count); b.mesh.visible = count >= 1;
  }
  const MM = .00328084, rv = arr3().map(() => [0, 0, 0]), rd = new Float32Array(CLASSES), sv = arr3().map(() => [0, 0, 0]), sd = new Float32Array(CLASSES), bv = arr3().map(() => [0, 0, 0]);
  const base = [1.0, 1.35, 1.7, 2.1, 2.5, 3.0, 3.7, 4.6];

  const P = {
    group, bolts,
    exposure: 1 / 60,        // shutter time, seconds: length of every streak
    hail: null,              // 0..1; set from W.now.hail (env has no such field). null reads env.hail if somebody adds it
    ceiling: Infinity,       // height (three.js y) of the cloud base; nothing falls above it
    innerRadius: 0,          // hide drops closer than this, e.g. from inside a cab
    stats: { drawCalls: 0, instances: 0 },
    setQuality(name) { Q = QUALITY[name] || Q; for (const r of [sp, ha]) { r.head = 0; } },

    update(dt, camera, surfaceHeight) {
      dt = clamp(dt || 0, 0, .1);
      const height = surfaceHeight || (() => 0); lastHeight = height;
      camera.updateMatrixWorld(); camera.matrixWorld.decompose(camPos, q, scl); lastCam.copy(camPos);
      if (first) { prev.copy(camPos); prevQ.copy(q); first = false; }
      if (dt > 0) {
        tmpV.subVectors(camPos, prev).divideScalar(dt); if (tmpV.length() > 1500) tmpV.copy(camVel);
        camVel.lerp(tmpV, 1 - Math.exp(-dt * 25));
        dq.copy(prevQ).invert().multiply(q); const sgn = dq.w < 0 ? -1 : 1;       // rotation of the camera, in its own frame
        S.uOmega.value.set(dq.x, dq.y, dq.z).multiplyScalar(2 * sgn / dt); if (S.uOmega.value.length() > 3) S.uOmega.value.setLength(3);
        prev.copy(camPos); prevQ.copy(q);
      }
      clock = (clock + dt) % 4096;
      S.uTime.value = clock; S.uExposure.value = P.exposure; snowExp.value = P.exposure * .3; S.uCeil.value = Math.min(P.ceiling - camPos.y, 1e9); S.uInner.value = P.innerRadius; S.uCamPos.value.copy(camPos);
      camera.getWorldDirection(fwd);
      const wx = env.wind ? env.wind.x : 0, wz = env.wind ? env.wind.y : 0, ws = Math.hypot(wx, wz); S.uWind.value.set(wx, wz);
      const set = (u, c) => c && u.value.set(c.r, c.g, c.b);
      if (env.keyDir) L.uKeyDir.value.copy(env.keyDir); set(L.uKey, env.keyColor); set(L.uSky, env.skyColor); set(L.uHorizon, env.horizonColor); set(L.uGround, env.groundColor);

      for (const s of slots) if (s.live) { evaluate(s, dt); s.u.uOff.value.copy(s.from).sub(camPos); }
      collect();
      const dFlash = bolts.pos.distanceTo(camPos), fl = bolts.power * 1.6 / (1 + (dFlash / 6000) ** 2); L.uFlash.value.set(.8, .86, 1).multiplyScalar(fl);

      const rainAmt = clamp(env.rain || 0), snowAmt = clamp(env.snowfall || 0), hailAmt = clamp(P.hail ?? env.hail ?? 0);
      const under = P.ceiling > camPos.y - 200 ? 1 : 0, groundY = height(camPos.x, -camPos.z) || 0, agl = camPos.y - groundY;
      setAnchor(camPos);

      // rain: bigger, faster drops as it gets heavier
      const grow = .5 + .62 * Math.pow(rainAmt, .6); let fall = 0;
      for (let k = 0; k < CLASSES; k++) {
        const mm = Math.min(base[k] * grow, 5.2), v = Math.max(4, 3.28084 * (9.65 - 10.3 * Math.exp(-.6 * mm)));     // Atlas et al. terminal speed
        rd[k] = mm * MM; rv[k][0] = wx; rv[k][1] = -v; rv[k][2] = wz; fall += v / CLASSES;
      }
      const rN = under * Q.rain * Math.min(1, .05 * smooth(0, .03, rainAmt) + .95 * Math.pow(rainAmt, 1.15));
      for (const b of rain) if (rN >= 1) place(b, camPos, dt, rv, rd, rN * b.share, groundY); else b.mesh.visible = false;

      // snow: small dry crystals to big clumps
      for (let k = 0; k < CLASSES; k++) {
        const f = k / (CLASSES - 1), sp_ = 2.2 + 2.6 * f; sd[k] = (3 + 4 * f + 9 * f * f * f) * MM * lerp(1, .55, smooth(18, 45, ws));
        sv[k][0] = wx * (1 - .06 * f); sv[k][1] = -sp_; sv[k][2] = wz * (1 - .06 * f);
      }
      const sN = under * Q.snow * Math.min(1, .03 * smooth(0, .03, snowAmt) + .97 * Math.pow(snowAmt, 1.1));
      for (const b of snow) if (sN >= 1) place(b, camPos, dt, sv, sd, sN * b.share, groundY); else b.mesh.visible = false;

      // blowing snow needs loose snow on the ground and wind above some 20 ft/s
      const loose = Math.max(snowAmt, (env.snow || 0) * .7) * (1 - .8 * clamp(env.wet || 0)), blowAmt = under * loose * smooth(17, 48, ws * (1 + .25 * (env.gust || 0)));
      const low = 1 - smooth(60, 220, agl);
      if (blowAmt * low > .01) {
        fillGrid(camPos, height);
        for (let k = 0; k < CLASSES; k++) { const f = .55 + .05 * k; bv[k][0] = wx * f; bv[k][1] = 0; bv[k][2] = wz * f; }
        blow.u.uOpacity.value = Math.min(1, .3 + blowAmt); place(blow, camPos, dt, bv, null, Q.blow * blowAmt * low, groundY, true);
        driftU.uScroll.value.x = pmod(driftU.uScroll.value.x + ws * .75 * dt, 163800); driftU.uAmount.value = blowAmt * low * 1.5;
        dg.instanceCount = Q.drift; drift.visible = true;
      } else { blow.mesh.visible = false; drift.visible = false; }

      // distant sheets
      if (ws > .5) driftU.uWindN.value.set(wx / ws, wz / ws);
      windOff[0] = pmod(windOff[0] + wx * dt, 1900 * 520); windOff[1] = pmod(windOff[1] + wz * dt, 1900 * 520);
      const sheetSnow = snowAmt * smooth(.25, .9, snowAmt) * (.35 + .65 * smooth(15, 50, ws));
      shell.visible = under && (rainAmt > .04 || sheetSnow > .02);
      if (shell.visible) {
        sg.instanceCount = Q.shells;
        tmpV.set(camVel.x - wx, camVel.y + fall, camVel.z - wz).normalize(); axis.lerp(tmpV, 1 - Math.exp(-dt * 4) || (clock ? 0 : 1)).normalize();
        shellU.uAxis.value.copy(axis); const e1 = shellU.uE1.value.set(1, 0, 0); if (Math.abs(axis.x) > .8) e1.set(0, 0, 1); e1.addScaledVector(axis, -e1.dot(axis)).normalize(); shellU.uE2.value.crossVectors(axis, e1);
        shellU.uLean.value.set(wx / fall, wz / fall); shellU.uWindOff.value.set(windOff[0], windOff[1]);
        shellU.uCamP.value.copy(camPos); shellU.uGroundY.value = groundY; shellU.uRain.value = rainAmt; shellU.uSnow.value = sheetSnow; shellU.uStreakT.value = pmod(clock, 512);
      }

      // splashes
      const near = under * (1 - smooth(45, 90, agl)), rate = Q.splash / .3 * Math.min(1, rainAmt * 1.1) * near;
      sp.owed = Math.min(sp.owed + rate * dt, Q.splash); const nS = Math.floor(sp.owed); sp.owed -= nS;
      if (nS) spawn(sp, Q.splash, nS, 80, camPos, fwd, camVel, height, 0, dt);
      splash.visible = rate > 0; spg.instanceCount = Q.splash; splash.material.uniforms.uOpacity.value = lerp(.6, 1, rainAmt); splash.material.uniforms.uPuddle.value = Math.max(clamp(env.puddle || 0), .6 * clamp(env.wet || 0));

      // hail
      ha.owed = Math.min(ha.owed + Q.hail / 5 * Math.pow(hailAmt, .8) * near * dt, Q.hail); const nH = Math.floor(ha.owed); ha.owed -= nH;
      if (nH) { spawn(ha, Q.hail, nH, 60, camPos, fwd, camVel, height, .9, dt); hailLeft = 7; }
      hailLeft -= dt; hail.visible = hailLeft > 0; hail.geometry.instanceCount = Q.hail; hail.material.uniforms.uWind3.value.set(wx, 0, wz); hail.material.uniforms.uCamVel.value.copy(camVel);

      let dc = 0, n = 0; group.traverse(o => { if (o.isMesh && o.visible) { dc++; n += o.geometry.instanceCount; } }); P.stats.drawCalls = dc; P.stats.instances = n;
    },
    dispose() { group.removeFromParent(); for (const t of trash) t.dispose(); trash.length = 0; group.clear(); boltGroup.clear(); },
  };
  P.setQuality(quality);
  return P;
}

/* ============ Shade ========================================================================================================= */
// One shade for near and far. From above, the page's own buildings, hills and tree crowns are drawn into a map of heights; a few cheap passes
// then work out, for every spot, how high the shadow standing on it reaches. Whatever is lower than that is in the shade: ground, wall, tree, car,
// close up or two miles off, on every picture level. Drawn again only when the sun has moved, the eye has gone far, or buildings have loaded.
// Three maps: A round the eye, sharp (6 ft); B out to two miles (40 ft); C the whole country, where a dot is wider than a house and its shadow: C holds how much stands there (width of walls, their height, crowns),
// and from that and the sun's height the share of the ground, walls and leaves that lies in shade. So a town or a wood is as dark from ten miles off as when you come down in it. C lies in the same picture as B, above it.

// three copies the uniforms of its own materials when it builds them. These say "me" when asked for a copy, so every material goes on reading the one shade. The pictures therefore never change place, only what is on them.
const one = v => { v.clone = () => v; return v; }, sheet = (type, n = 4) => { const t = new THREE.WebGLRenderTarget(n, n, { type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); t.texture.isRenderTargetTexture = false; one(t.texture); return t; };
const OUT = sheet(THREE.HalfFloatType), FLOOR = sheet(THREE.UnsignedByteType), SHARP = [0, 1].map(() => one(new THREE.DepthTexture(1, 1))), CLOUDShade = sheet(THREE.HalfFloatType, 256);
const shadeUniforms = { shA: { value: OUT.texture }, shGA: { value: FLOOR.texture }, shPk: { value: one(new THREE.Vector4(1, 1, 1, 1)) }, shS0: { value: SHARP[0] }, shS1: { value: SHARP[1] }, shM0: { value: one(new THREE.Matrix4()) }, shM1: { value: one(new THREE.Matrix4()) }, shTx: { value: one(new THREE.Vector4()) }, shCl: { value: CLOUDShade.texture }, shClM: { value: one(new THREE.Matrix4()) }, shBoxA: { value: one(new THREE.Vector4()) }, shBoxB: { value: one(new THREE.Vector4()) }, shBoxC: { value: one(new THREE.Vector4(1e9, 1e9, 1, 0)) }, shSun: { value: one(new THREE.Vector4(0, 1, 0, 0)) }, shNear: { value: one(new THREE.Vector2()) }, shEye: { value: one(new THREE.Vector2()) }, shLamp: { value: one(new THREE.Vector4()) }, unT: { value: one(new THREE.Texture()) }, unA: { value: one(new THREE.Vector4(0, 0, 0, -1)) } };

/** sunAt(w): 0..1 sun at a point of the scene. openAt(w): 0..1 sky seen from there. sunGround / openGround(p): the same on the ground at map feet (x east, y north) */
const SHADE = /* glsl */`
#ifndef SHADE_AT
#define SHADE_AT
uniform sampler2D shA, shGA; uniform highp sampler2DShadow shS0, shS1; uniform mat4 shM0, shM1; uniform vec4 shPk, shTx; uniform vec4 shBoxA, shBoxB, shBoxC, shSun, shLamp; uniform vec2 shNear, shEye;
#define shTA(t,a) textureLod(t,(a)*shPk.xy,0.)
#define shTB(t,b) textureLod(t,vec2(shPk.x+(b).x*shPk.z,(b).y*shPk.w),0.)
#define shTC(t,u) textureLod(t,vec2(shPk.x+((u).x+.5)*shPk.z,((u).y+1.5)*shPk.w),0.)
   // shPk: A lies left in the picture, B right below, C right above. shS0, shS1: what stands round the eye, seen from the sun; shTx: feet a dot in each of the two, 0 = not there.   // shNear.y: light under a deck as a share of the sky's. Fourth part of shA, shB: share of crowns, or minus the height of a deck with a street under it
   // shLamp: lamplight against the light of the night sky (0 by day), height of the street, share of the lamps lit, hour. box: middle x, z, 1 / size, feet a cell. shSun: to the sun, 1 = on
float shH(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float shN(vec2 p){ vec2 i=floor(p), f=fract(p); f*=f*(3.-2.*f); return mix(mix(shH(i),shH(i+vec2(1.,0.)),f.x),mix(shH(i+vec2(0.,1.)),shH(i+1.),f.x),f.y); }
// holes between the leaves, the same all along a ray of the sun: the light spots on the ground, on a trunk and in the air belong together
float shGaps(vec3 w, float d){ vec2 q=mod(w.xz-shSun.xz*(w.y/max(shSun.y,.12)),4096.); float n=shN(q/9.)*.62+shN(q/3.1+17.)*.38; return mix(smoothstep(.60,.74,n),.13,smoothstep(120.,420.,d)); }
float shFar(vec2 xz, vec4 box){ vec2 u=abs((xz-box.xy)*box.z), e=abs((xz-shEye)*box.z); return max(smoothstep(.44,.49,max(u.x,u.y)),smoothstep(.27,.365,max(e.x,e.y))); }   // how far a place is on the way out of a map of the shade: counted from the eye, so nothing shows when a map moves on
void shRead(vec2 xz, out vec4 m, out float cell){ vec2 a=(xz-shBoxA.xy)*shBoxA.z+.5, b=(xz-shBoxB.xy)*shBoxB.z+.5; float k=shFar(xz,shBoxA); cell=mix(shBoxA.w,shBoxB.w,k); m=vec4(-1e4,-1e4,-1e4,0.); if(k<1.) m=shTA(shA,a); if(k>0.){ vec4 n=max(abs(b.x-.5),abs(b.y-.5))<.496?shTB(shA,b):vec4(-1e4,-1e4,-1e4,0.); m=k<1.?mix(m,n,k):n; } }
float shTan(){ return shSun.y/max(length(shSun.xz),.02); }
// the map of the country: width of walls on each square foot, top of what stands there, height of the walls round about, share under crowns
vec4 shWide(vec2 xz){ vec2 u=(xz-shBoxC.xy)*shBoxC.z; return max(abs(u.x),abs(u.y))<.498?shTC(shA,u):vec4(0.,-1e4,-1e4,0.); }
float shCrowns(float c, float t){ return 1.-pow(max(1.-c,.001),1.+.7/t); }      // share of the ground a wood of this cover shades
float shWideSun(vec4 m, float y){ float t=max(shTan(),.08); return exp(-m.x*max(m.y-y,0.)/t)*(1.-.87*shCrowns(m.w,t)*smoothstep(0.,18.,m.y-y)); }
// The straight edges: real corners of real buildings, seen once from the sun and kept. Five looks a little apart make the edge soft, no finer than a dot of the screen. k: how far this place belongs to the coarser maps
float shLook(highp sampler2DShadow t, vec3 q, float r){ q.z-=r*(.35+.4*min(length(shSun.xz)/max(shSun.y,.02),6.)); float s=texture(t,q); s+=texture(t,q+vec3(r*.92,r*.38,0.)); s+=texture(t,q+vec3(-r*.38,r*.92,0.)); s+=texture(t,q+vec3(-r*.92,-r*.38,0.)); s+=texture(t,q+vec3(r*.38,-r*.92,0.)); return s*.2; }
float shSharp(vec3 w, float d, out float k){ k=1.; if(shTx.y<=0.) return 1.; float s=1., r=.10+d*.0009; vec3 b=(shM1*vec4(w,1.)).xyz; float e=max(abs(b.x-.5),abs(b.y-.5)); if(e<.497&&b.z<.999){ k=smoothstep(.45,.49,e); s=shLook(shS1,b,max(r,.75*shTx.y)*shTx.w); }
  if(shTx.x>0.){ vec3 a=(shM0*vec4(w,1.)).xyz; float f=max(abs(a.x-.5),abs(a.y-.5)); if(f<.495&&a.z<.999){ f=smoothstep(.44,.49,f); k*=f; s=mix(shLook(shS0,a,max(r,.75*shTx.x)*shTx.z),s,f); } } return s; }
// x sun past walls and hills, y sun past the crowns
vec2 shSunMap(vec3 w, float d){ float l=length(shSun.xz), t=shTan(); vec4 m; float c; shRead(w.xz,m,c); vec2 h=shSun.xz/max(l,.02)*1.5*c; vec3 p=w+vec3(h.x,1.5*c*min(t,3.),h.y); shRead(p.xz,m,c); float s=1.+.5*c*min(t,3.); return vec2(smoothstep(-s,s,p.y-m.x),smoothstep(-s-3.,s+3.,p.y-m.y)); }
vec2 shSun2(vec3 w, float d){ float k, s=shSharp(w,d,k); vec2 m=shSunMap(w,d); return vec2(mix(s,m.x,k),m.y); }
float sunAt(vec3 w){ if(shSun.w<.5) return 1.; float d=distance(w,cameraPosition), f=shFar(w.xz,shBoxB), r=1.; if(f<1.){ vec2 s=shSun2(w,d); float g=mix(shGaps(w,d),1.,s.y); r=s.x*mix(g,1.,shNear.x*(1.-smoothstep(90.,160.,d))); } if(f>0.) r=mix(r,shWideSun(shWide(w.xz),w.y),f); return r; }
// street lamps on ground and walls, as a share of the light of the night sky, so that every surface that asks for the sky gets it
float shLampAt(vec3 w){ if(shLamp.x<=0.) return 0.; vec2 xz=w.xz, a=(w.xz-shBoxA.xy)*shBoxA.z+.5, b=(w.xz-shBoxB.xy)*shBoxB.z+.5; float k=shFar(xz,shBoxA), m=0.; if(k<1.) m=shTA(shGA,a).a*(1.-k); if(k>0.) m+=shTB(shGA,b).a*(1.-shFar(xz,shBoxB))*k; return m*shLamp.x*exp(-max(w.y-shLamp.y-10.,0.)/14.); }
/** light of a lit window, linear, 0 by day. id: two numbers that belong to this window for good. kind: 0 home, 1 office, 2 shop or lobby, 3 hotel or club */
float windowShare(float kind){ float h=shLamp.w<12.?shLamp.w+24.:shLamp.w; return kind<.5?mix(.62,.05,smoothstep(20.8,24.6,h))+.25*smoothstep(28.8,30.5,h):kind<1.5?mix(.62,.13,smoothstep(17.6,20.5,h))*mix(1.,.35,smoothstep(23.,26.,h)):kind<2.5?mix(.92,.22,smoothstep(21.,24.,h)):mix(.55,.16,smoothstep(22.,26.,h)); }
vec3 windowLight(vec2 id, float kind){ if(shLamp.z<=0.) return vec3(0.); float a=shH(id+.37), b=shH(id*1.7+91.3), s=windowShare(kind);
  float lit=smoothstep(-.01,.01,s-a)*smoothstep(b*.8,b*.8+.1,shLamp.z); return lit*mix(vec3(1.,.50,.17),vec3(1.,.70,.38),shH(id+5.1))*mix(.09,.46,b*b)*(kind>1.5&&kind<2.5?1.6:1.); }
/** the mean of many such windows, for walls so far off that a window is smaller than a dot */
vec3 windowMean(float kind){ return windowShare(kind)*shLamp.z*vec3(.213,.128,.0585)*(kind>1.5&&kind<2.5?1.6:1.); }
float shOpen(float wall, float crown){ return mix(1.,.34,crown)*max(.42,1./(1.+max(wall,0.)/110.)); }
float openAt(vec3 w){ if(shSun.w<.5) return 1.; vec4 m; float c, f=shFar(w.xz,shBoxB); shRead(w.xz,m,c); float o=shOpen(m.z-w.y,max(m.w,0.)*smoothstep(12.,-12.,w.y-m.y)); if(f>0.){ vec4 n=shWide(w.xz); o=mix(o,shOpen(n.z-w.y,n.w*smoothstep(12.,-12.,w.y-n.y)),f); } o+=shLampAt(w); return m.w<-12.?mix(o,shNear.y,smoothstep(1.5,6.,-m.w-w.y)):o; }
// red walls, green crowns, blue sky seen, all for a point on the ground
vec3 shGround(vec2 xz){ vec2 a=(xz-shBoxA.xy)*shBoxA.z+.5, b=(xz-shBoxB.xy)*shBoxB.z+.5; float k=shFar(xz,shBoxA); vec3 m=vec3(1.); if(k<1.) m=shTA(shGA,a).rgb; if(k>0.){ float f=shFar(xz,shBoxB); vec3 n=vec3(1.); if(f<1.) n=shTB(shGA,b).rgb; if(f>0.){ vec2 u=(xz-shBoxC.xy)*shBoxC.z; n=mix(n,max(abs(u.x),abs(u.y))<.498?shTC(shGA,u).rgb:vec3(1.),f); } m=mix(m,n,k); } return m; }
float shGy=-1e5;      // a ground that knows its height says so here and gets the straight edges too
float sunGround(vec2 p){ if(shSun.w<.5) return 1.; vec3 m=shGround(vec2(p.x,-p.y)); if(shGy>-9e4){ float k, s=shSharp(vec3(p.x,shGy,-p.y),distance(vec3(p.x,shGy,-p.y),cameraPosition),k); m.r=mix(s,m.r,k); } vec3 w=vec3(p.x,cameraPosition.y,-p.y); float d=distance(w,cameraPosition); return m.r*mix(mix(shGaps(vec3(p.x,0.,-p.y),d),1.,m.g),1.,shNear.x*(1.-smoothstep(90.,160.,d))); }
float openGround(vec2 p){ return shSun.w<.5?1.:shGround(vec2(p.x,-p.y)).b+shLampAt(vec3(p.x,shLamp.y,-p.y)); }
#endif
`;
// Light under streets, decks and bridges: rays followed from every spot there through the real openings to the sky, and to the lamps, and on from wall to wall (tools/under-light). The picture holds what arrives
// there from ten sides at three heights, daylight and lamplight apart, so a wall that turns its back to the openings is dark by itself, and a car or a hat gets the same light as the stone beside it.
// Blocks of 16 x 16 spots of 2.5 ft, each block 21 pieces of 18 x 18 dots (10 sides by day, 10 for the lamps, 1 with floor, ceiling, roof); the first 66 rows say which block stands where.
const UNDER = /* glsl */`
#ifndef UNDER_AT
#define UNDER_AT
uniform sampler2D unT; uniform vec4 unA;   // unA: light an open place gets from the sky and what the sun lights, lamps
vec3 unPiece(int b, int l, vec2 f){ int k=b*21+l; return textureLod(unT,(vec2(ivec2(k%113,k/113)*18)+vec2(1.,67.)+f)/vec2(textureSize(unT,0)),0.).rgb; }
int unBlock(vec2 q, out vec2 f){ ivec2 k=ivec2(floor(q/16.)); f=q-vec2(k)*16.; if(k.x<0||k.y<0||k.x>=92||k.y>=66) return -1; vec3 e=texelFetch(unT,k,0).rgb; return e.b<.5?-1:int(e.r*255.+.5)+256*int(e.g*255.+.5); }
/** rgb: light on a surface at w that looks to n, a: how much of a roof it has over it */
vec4 underLight(vec3 w, vec3 n){ if(unA.w<0.||w.y>42.||w.y<-6.) return vec4(0.); vec2 q=(vec2(w.x+3200.,660.-w.z)+vec2(n.x,-n.z)*3.)/2.5, f; int b=unBlock(q,f); if(b<0) return vec4(0.);
  vec3 Z=unPiece(b,20,f); float top=Z.g*48., y=w.y+n.y*1.4, a=smoothstep(.35,.75,Z.b)*smoothstep(top+1.,top+.2,y-1.2*(1.-abs(n.y)));      // walls and beams run on a little above the lowest ceiling beside them
  if(a>.003){ vec4 dk; float dc; shRead(w.xz,dk,dc); if(dk.w<-12.){ float up=max(-dk.w-1.6,(top-dk.w)*.5); a*=1.-smoothstep(up-.1,up+.15,w.y); } }      // what stands on top of the deck has the open sky: feet of posts, curbs and walls there were black
  if(a<.003) return vec4(0.);
  q-=vec2(n.x,-n.z)*.64; b=unBlock(q,f); if(b<0) return vec4(0.);
  float t=clamp((y-Z.r*48.-1.)/max(top-Z.r*48.-2.,1.)*2.,0.,2.); vec3 k=max(vec3(0.),1.-abs(vec3(t)-vec3(0.,1.,2.))); float d=atan(-n.z,n.x)*1.2732395; if(d<0.) d+=8.; int i=int(d)%8, j=(i+1)%8, v=n.y>0.?8:9; d=fract(d); float up=n.y*n.y;
  vec2 h=vec2(dot(mix(unPiece(b,i,f),unPiece(b,j,f),d),k),dot(mix(unPiece(b,i+10,f),unPiece(b,j+10,f),d),k)), g=vec2(dot(unPiece(b,v,f),k),dot(unPiece(b,v+10,f),k)); h=h*h*h*(1.-up)+g*g*g*up;
  return vec4(unA.rgb*h.x+vec3(1.12,.85,.56)*unA.w*h.y,a); }
#endif
`;
/** three's own materials: sun and sky light of every Lambert, Phong and Standard surface. Call once, after installHaze() */
function patchThree() { const C = THREE.ShaderChunk, W = 'vec3 shW=cameraPosition-vViewPosition*mat3(viewMatrix);'; let s = C.lights_fragment_begin;
  C.lights_pars_begin += '\n#ifdef USE_FOG\nuniform sampler2D shCl; uniform mat4 shClM; float shCloud(vec3 w){ if(shSun.w<.5) return 1.; vec2 u=(shClM*vec4(w,1.)).xy, e=abs(u-.5); return mix(.42,1.,mix(textureLod(shCl,u,0.).r,1.,smoothstep(.44,.5,max(e.x,e.y)))); }\n' + UNDER + '\n#endif';
  s = s.replace('vec3 geometryNormal = normal;', `vec3 geometryNormal = normal;\n#ifdef USE_FOG\n ${W} float shS=sunAt(shW)*shCloud(shW), shO=openAt(shW); vec4 shU=underLight(shW,inverseTransformDirection(normal,viewMatrix)); shS*=1.-shU.a;\n#endif`)
    .replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n#ifdef USE_FOG\n directLight.color*=shS;\n#endif')
    .replace('#if defined( RE_IndirectSpecular )', '#if defined( RE_IndirectDiffuse ) && defined( USE_FOG )\n irradiance=mix(irradiance*shO,shU.rgb*PI,shU.a);\n#endif\n#if defined( RE_IndirectSpecular )');
  C.lights_fragment_end = `#if defined( RE_IndirectSpecular ) && defined( USE_FOG )
 if(shU.a>.003){ vec3 shR=reflect(-geometryViewDir,normal); radiance=mix(radiance,underLight(shW,inverseTransformDirection(shR,viewMatrix)).rgb,shU.a);
 #ifdef USE_CLEARCOAT
 clearcoatRadiance=mix(clearcoatRadiance,radiance,shU.a);
 #endif
 }      // paint and nickel under a deck mirror the dark street round them, not the sky
#endif
` + C.lights_fragment_end;
  if (!s.includes('*=shS') || !s.includes('irradiance*shO')) console.warn('shade: three.js changed, its own materials stay as they were'); C.lights_fragment_begin = s; }

const VSShade = 'varying vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', LOW = -10000;
/**
 * height(x, y): the land in map feet; solids(): the groups whose meshes throw shade; trees(x, y, r): [{x, y, z, h, r}] crowns; wood(x, y): 0..1 tree cover where no single tree is known (null inside the planted ring)
 */
function createShade({ renderer, height, pits = () => [], solids = () => [], trees = () => [], wood = () => 0, stands = null, blocks = null, level = 1 }) {
  const HF = THREE.HalfFloatType, MAX = { blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true, depthTest: false, depthWrite: false };
  let time = 0; const log = {}; const flat = new THREE.Scene(), eye = new THREE.Camera(), quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))); quad.frustumCulled = false; flat.add(quad);
  const mat = (f, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VSShade, fragmentShader: 'precision highp float; varying vec2 vU;' + f, depthTest: false, depthWrite: false, blending: THREE.NoBlending }), u = v => ({ value: v });
  const G = 65, soil = mat(`uniform sampler2D g; uniform vec2 at; uniform float size; uniform vec4 pit[4]; uniform float pz[4]; float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){ vec2 e=texture2D(g,(vU*${G - 1}.+.5)/${G}.).rg, w=at+(vU-.5)*size; vec2 p=w/26.; for(int k=0;k<4;k++) if(w.x>pit[k].x&&-w.y>pit[k].y&&w.x<pit[k].z&&-w.y<pit[k].w) e=vec2(pz[k],0.); vec2 i=floor(p), f=fract(p)-.5; float r=h2(i); float c=step(r,e.g*1.15)*step(length(f),.58); gl_FragColor=vec4(e.r,c>.5?e.r+34.+26.*h2(i+7.)-24.*dot(f,f):${LOW}.,e.r,0.); }`, { g: u(null), at: u(new THREE.Vector2()), size: u(1), pit: u([0, 1, 2, 3].map(() => new THREE.Vector4(1, 1, 0, 0))), pz: u([0, 0, 0, 0]) });
  const sweep = mat('uniform sampler2D t; uniform vec2 o; uniform float dz; void main(){ vec4 a=texture2D(t,vU); vec2 q=vU+o; if(q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.) a.rg=max(a.rg,texture2D(t,q).rg-dz); gl_FragColor=a; }', { t: u(null), o: u(new THREE.Vector2()), dz: u(0) });
  // how much stands round about: the middle height of the walls within some 90 ft, and the share of that ground under crowns
  const round = mat(`uniform sampler2D t; uniform float r; void main(){ vec4 a=texture2D(t,vU); float s=0., c=0.; for(int i=0;i<20;i++){ float k=sqrt((float(i)+.5)/20.)*r, b=float(i)*2.39996; vec4 q=texture2D(t,vU+k*vec2(cos(b),sin(b))); s+=min(q.r,a.b+420.); c+=smoothstep(8.,22.,q.g-q.b); } gl_FragColor=vec4(a.r,a.g,s/20.,c/20.); }`, { t: u(null), r: u(0) });
  const none = new THREE.DataTexture(new Uint8Array(4), 1, 1); none.needsUpdate = true; const join = mat('uniform sampler2D t, r, deck; uniform vec3 at; uniform float low; uniform vec4 dk[2]; uniform float dh[2]; void main(){ vec4 a=texture2D(t,vU), b=texture2D(r,vU); vec2 p=at.xy+(vU-.5)*at.z; for(int k=0;k<2;k++) if(p.x>dk[k].x&&-p.y>dk[k].y&&p.x<dk[k].z&&-p.y<dk[k].w) b.a=-dh[k]; vec2 q=vec2((p.x+3200.)/3680.,(660.-p.y)/2640.); if(q.x>.002&&q.y>.002&&q.x<.998&&q.y<.998){ float h=texture2D(deck,vec2(q.x,(q.y+2.)/3.)).r*48.; if(h>12.) b.a=-h; } gl_FragColor=vec4(max(a.rg,low),b.ba); }', { t: u(null), r: u(null), low: u(-60), at: u(new THREE.Vector3()), deck: u(none), dk: u([0, 1].map(() => new THREE.Vector4(1, 1, 0, 0))), dh: u([0, 0]) });      // no shade: a little under the ground, so that a shadow can rise softly
  const onGround = mat(`uniform sampler2D t, h; uniform vec4 d; uniform float cell; void main(){ float g=texture2D(h,vU).b+3.; vec2 o=d.xz*1.5; vec4 m=texture2D(t,vU+o), n=texture2D(t,vU); float l=1.5*cell*min(d.y,3.), s=2.+.5*cell*min(d.y,3.); float cr=max(n.a,0.), e=12./(cell*float(textureSize(t,0).x)), z=g-3., mid=smoothstep(4.,8.,-n.a-z), roof=mid*.4; for(int i=0;i<4;i++){ vec2 v=i<2?vec2(float(i*2-1),0.):vec2(0.,float(i*2-5)); roof+=.15*smoothstep(4.,8.,-texture2D(t,vU+v*e).a-z); }      // ground under a bridge: dark in the middle, softly lighter to its edges, a little shade beside it
 gl_FragColor=vec4(smoothstep(-s,s,g+l-m.r)*(1.-mid),smoothstep(-s-3.,s+3.,g+l-m.g),mix(1.,.34,cr)*max(.42,1./(1.+max(n.b-g,0.)/110.))*(1.-.86*roof),cr); }`, { t: u(null), h: u(null), d: u(new THREE.Vector4()), cell: u(1) });
  const copy = mat('uniform sampler2D t; void main(){ gl_FragColor=texture2D(t,vU); }', { t: u(null) }), SOFT = .6, CREEP = 30;      // seconds a new shade takes to come in; and one that only follows the sun
  const slide = mat('uniform sampler2D t, fresh; uniform vec2 o; uniform vec4 part; void main(){ vec2 q=vU+o; gl_FragColor=q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.?texture2D(t,part.xy+clamp(q,.001,.999)*part.zw):texture2D(fresh,vU); }', { t: u(null), fresh: u(null), o: u(new THREE.Vector2()), part: u(new THREE.Vector4()) });
  const over = mat('uniform sampler2D t; void main(){ gl_FragColor=texture2D(t,vU); }', { t: u(null) }); Object.assign(over, { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor, blendSrcAlpha: THREE.ConstantAlphaFactor, blendDstAlpha: THREE.OneMinusConstantAlphaFactor });
  // a small copy of the ground's light for the page itself: how dark it is where the eye stands
  const MN = 96, mini = new THREE.WebGLRenderTarget(MN, MN, { depthBuffer: false }), small = new Uint8Array(MN * MN * 4), box = { x: 1e9, z: 1e9 };
  const roof = new THREE.ShaderMaterial({ ...MAX, side: THREE.DoubleSide, vertexShader: 'varying float y; void main(){ vec4 p=vec4(position,1.);\n#ifdef USE_INSTANCING\n p=instanceMatrix*p;\n#endif\n p=modelMatrix*p; y=p.y; gl_Position=projectionMatrix*viewMatrix*p; }', fragmentShader: `varying float y; void main(){ gl_FragColor=vec4(y,${LOW}.,${LOW}.,0.); }` });
  const slab = new THREE.ShaderMaterial({ ...MAX, side: THREE.DoubleSide, vertexShader: 'attribute vec4 at; attribute vec2 wd; varying float y; void main(){ float c=cos(at.w), s=sin(at.w); vec2 q=position.xy*wd, p=at.xy+vec2(-s,c)*q.x+vec2(c,s)*q.y; y=at.z; gl_Position=projectionMatrix*viewMatrix*vec4(p.x,y,-p.y,1.); }', fragmentShader: `varying float y; void main(){ gl_FragColor=vec4(y,${LOW}.,${LOW}.,0.); }` });
  const crown = new THREE.ShaderMaterial({ ...MAX, uniforms: { px: u(1) }, vertexShader: 'attribute vec2 hr; uniform float px; varying vec2 k; void main(){ k=vec2(position.y,hr.x); gl_PointSize=max(1.5,hr.y*2.*px); gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: `varying vec2 k; void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); if(r>1.) discard; gl_FragColor=vec4(${LOW}.,k.x+k.y*(.55+.45*sqrt(1.-r)),${LOW}.,0.); }` });
  const rt = (n, o = {}) => new THREE.WebGLRenderTarget(n, n, { type: HF, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o }), draw = (m, to) => { const a = renderer.autoClear; if (to.sheet) { to.sheet.viewport.set(to.x, to.y, to.n, to.n); renderer.autoClear = false; } quad.material = m; renderer.setRenderTarget(to.sheet || to); renderer.render(flat, eye); renderer.autoClear = a; };      // sheet: a part of the one picture that holds A, B and C
  const N = [level > 1 ? 1536 : level ? 1024 : 512, 512], SIZE = [level > 1 ? 12288 : level ? 9216 : 6144, 20480], CROWN = [1, 0], sun = new THREE.Vector3(0, 1, 0), spare = {}, moving = new WeakSet(), eyeNow = new THREE.Vector3();
  const SW = N[0] + 512, SH = Math.max(N[0], 1024); for (const t of [OUT, FLOOR]) t.setSize(SW, SH); shadeUniforms.shPk.value.set(N[0] / SW, N[0] / SH, 512 / SW, 512 / SH); const part = (sheet, k) => ({ sheet, x: k ? N[0] : 0, y: k > 1 ? 512 : 0, n: k ? 512 : N[0], get at() { return new THREE.Vector4(this.x / SW, this.y / SH, this.n / SW, this.n / SH); } });
  const pair = n => spare[n] ||= [rt(n), rt(n)];
  const proxies = new THREE.Scene(); proxies.matrixWorldAutoUpdate = false;
  /** every still mesh of the solids, looked through once for all maps, at most every 1.4 seconds */
  let roll = [], rolled = -9, rests = false; const spot = new THREE.Vector3(1e9, 0, 0), ball = new THREE.Vector3(), home = o => { while (o.parent) o = o.parent; return o; };
  const census = () => { if (time - rolled < 1.4 && roll.length) return roll; const first = rolled < 0; rolled = time; roll = []; rests = spot.distanceToSquared(eyeNow) < 9; spot.copy(eyeNow); const look = o => { /* hidden ones too: a building behind the eye still throws its shade. Only the spare versions of the neighborhoods' houses are left out */
      if (!(!o.visible && o.userData.lod || !o.isMesh || !o.geometry?.attributes.position || o.geometry.isInstancedBufferGeometry || o.userData.street || o.userData.noShade && !o.userData.shadeNear || moving.has(o))) { const m = Array.isArray(o.material) ? o.material[0] : o.material; if (m && !m.transparent && !(m.isShaderMaterial && !o.userData.shade)) { const e = o.matrixWorld.elements, at = e[12] + e[14] * 3;
        if (o.userData.shAt !== undefined && Math.abs(o.userData.shAt - at) > .5) moving.add(o); else { const old = o.userData.shAt; o.userData.shAt = at; if (o.isInstancedMesh) { const now = o.count + ' ' + o.instanceMatrix.version; if (o.userData.shN !== now) { if (o.userData.shN && rests && (o.userData.shC = (o.userData.shC || 0) + 1) > 1) { moving.add(o); /* horses, wagons, people, gulls: their places change while the eye rests, so they are no part of what stands. three.js draws their shade near the eye */ for (const c of o.children) look(c); return; } o.userData.shN = now; } } if (o.isInstancedMesh) roll.push({ o, x: 0, y: 0, z: 0, r: -1, near: !!o.userData.shadeNear /* only the ones round the eye are in it: for the nearest map */ }); else { const b = o.geometry.boundingSphere || (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere); ball.copy(b.center).applyMatrix4(o.matrixWorld); roll.push({ o, x: ball.x, y: ball.y, z: ball.z, r: b.radius * o.matrixWorld.getMaxScaleOnAxis() }); if (old !== undefined && o.castShadow) o.castShadow = false; /* it stands still: the sharp map holds its shade, three.js need not draw it again for every picture */ } } } }
      for (const c of o.children) look(c); };
    for (const g of solids()) if (g) { if (first) g.updateMatrixWorld?.(); /* later the picture itself keeps the places up to date */ look(g); } return roll; };
  /** those that touch the square */
  const gather = (x, z, r) => { const L = []; for (const q of census()) if (q.r < 0 && !q.near || q.r >= 3 && Math.abs(q.x - x) <= r + q.r && Math.abs(q.z - z) <= r + q.r) L.push(q.o); return L; };
  const count = o => { const g = o.geometry, n = g.index ? g.index.count : g.attributes.position.count; return Math.min(n, g.drawRange.count) / 3 * (o.isInstancedMesh ? o.count : 1); };
  /** is it on the graphics card already? three.js listens for the end of everything it has put there */
  const onCard = o => !!o._listeners?.dispose?.length, lent = [], ANY = new THREE.Sphere(new THREE.Vector3(), 1e9);      /* no need to measure a stand-in, it is always drawn */
  /** a shape for the shade map. One that is on the card anyway is used as it is. All others (hidden houses, spare versions, whole districts behind the eye) lend only their corners, for this one picture: before, the shade map put every hidden building onto the card with all its colors and patterns, for good */
  const stand = g => { const P = g.attributes.position; if (onCard(g) || !P.array || P.isInterleavedBufferAttribute || g.morphAttributes.position) return g; const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.BufferAttribute(P.array, P.itemSize, P.normalized)); if (g.index) s.setIndex(new THREE.BufferAttribute(g.index.array, 1)); s.setDrawRange(g.drawRange.start, g.drawRange.count); s.boundingSphere = ANY; lent.push(s); return s; };
  const mark = (x, z, r) => { let n = 0; const L = gather(x, z, r); for (const o of L) n = (n * 31 + o.geometry.id + (o.isInstancedMesh && o.count ? 7 : 0)) % 1e9; return { L, n }; };

  function map(k) { const n = N[k], size = SIZE[k], cell = size / n, H = rt(n, { minFilter: THREE.LinearFilter }), data = new Float32Array(G * G * 2), half = new Uint16Array(G * G * 2), ground = new THREE.DataTexture(half, G, G, THREE.RGFormat, HF); ground.minFilter = ground.magFilter = THREE.LinearFilter;
    const M = { k, n, size, cell, x: 1e9, z: 1e9, out: rt(n), floor: rt(n, { type: THREE.UnsignedByteType }), seen: [part(OUT, k), part(FLOOR, k)], left: 0, sun: new THREE.Vector3(0, -1, 0), stamp: -1, stale: true, looked: 0 };      // out and floor: the newest shade; seen: what the picture shows, on its way there
    // heights, in small steps: land, crowns, then the buildings a few at a time
    M.heights = function* (x, z) { const step = size / (G - 1); for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const X = x + (i - (G - 1) / 2) * step, Y = -(z + (j - (G - 1) / 2) * step), a = (j * G + i) * 2; data[a] = height(X, Y); data[a + 1] = wood(X, Y, k); half[a] = THREE.DataUtils.toHalfFloat(data[a]); half[a + 1] = THREE.DataUtils.toHalfFloat(data[a + 1]); if ((i & 7) === 7) yield 1; }
      ground.needsUpdate = true; soil.uniforms.g.value = ground; soil.uniforms.at.value.set(x, z); soil.uniforms.size.value = size; pits().slice(0, 4).forEach((q, i) => { soil.uniforms.pit.value[i].set(q[0], q[1], q[2], q[3]); soil.uniforms.pz.value[i] = q[4]; }); const T = pair(n)[0]; draw(soil, T); yield 1;
      if (k && blocks) { const Q = yield* blocks(x, -z, size * .71); if (Q) { const cam = new THREE.OrthographicCamera(-size / 2, size / 2, size / 2, -size / 2, 1, 9000); cam.position.set(x, 5000, z); cam.up.set(0, 0, 1); cam.lookAt(x, 0, z); cam.updateMatrixWorld(); cam.projectionMatrix.elements[0] *= -1; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
        const at_ = Q.at, wd = Q.wide, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('at', new THREE.InstancedBufferAttribute(at_, 4)); g.setAttribute('wd', new THREE.InstancedBufferAttribute(wd, 2)); g.instanceCount = wd.length / 2; const m = new THREE.Mesh(g, slab); m.frustumCulled = false; const S1 = new THREE.Scene(); if (g.instanceCount) S1.add(m); if (Q.town) { const t = new THREE.Mesh(Q.town, roof); t.frustumCulled = false; S1.add(t); }
        const a = renderer.autoClear, s = renderer.shadowMap.enabled; renderer.shadowMap.enabled = false; renderer.autoClear = false; renderer.setRenderTarget(T); renderer.render(S1, cam); renderer.autoClear = a; renderer.shadowMap.enabled = s; g.dispose(); yield 9; } }
      // seen from above: picture x = east, picture y = south, so that the map's uv grow with x and z
      const cam = new THREE.OrthographicCamera(-size / 2, size / 2, size / 2, -size / 2, 1, 9000); cam.position.set(x, 5000, z); cam.up.set(0, 0, 1); cam.lookAt(x, 0, z); cam.updateMatrixWorld(); cam.projectionMatrix.elements[0] *= -1; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      const { L, n: stamp } = mark(x, z, size / 2); let tri = 0, few = 0; const flush = () => { if (!proxies.children.length) return; const a = renderer.autoClear, s = renderer.shadowMap.enabled; renderer.shadowMap.enabled = false; renderer.autoClear = false; renderer.setRenderTarget(T); renderer.render(proxies, cam); renderer.autoClear = a; renderer.shadowMap.enabled = s; proxies.clear(); for (const q of lent) q.dispose(); lent.length = 0; };
      for (const o of L) { if (!o.geometry.attributes.position || !home(o).isScene) continue; const g = stand(o.geometry), p = o.isInstancedMesh ? new THREE.InstancedMesh(g, roof, 0) : new THREE.Mesh(g, roof); if (o.isInstancedMesh) { p.boundingSphere = ANY; p.instanceMatrix = o.instanceMatrix; if (!onCard(o)) { p.instanceMatrix = new THREE.InstancedBufferAttribute(o.instanceMatrix.array, 16); lent.push(p); } p.count = o.count; p.frustumCulled = false; } p.matrixAutoUpdate = p.matrixWorldAutoUpdate = false; p.matrixWorld.copy(o.matrixWorld); p.frustumCulled = false; proxies.add(p); tri += count(o); if (tri > (level ? 150000 : 60000) || ++few > 48) { flush(); tri = few = 0; yield 9; } } flush(); yield 9;
      const C = trees(x, -z, size * .71, k); if (C.length) { const P = new Float32Array(C.length * 3), Q = new Float32Array(C.length * 2); C.forEach((t, i) => { P.set([t.x, t.z, -t.y], i * 3); Q.set([t.h, t.r], i * 2); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('hr', new THREE.BufferAttribute(Q, 2)); crown.uniforms.px.value = 1 / cell; const p = new THREE.Points(g, crown); p.frustumCulled = false; proxies.add(p); flush(); g.dispose(); }
      round.uniforms.t.value = T.texture; round.uniforms.r.value = Math.max(90, cell * 2.2) / size; draw(round, H); yield 9; Object.assign(M, { nx: x, nz: z, stamp, ready: true, fresh_: true }); };
    // the shadow of everything, by doubling: after ten passes each spot knows the highest thing on its way to the sun
    M.cast = function* () { const [A, B] = pair(n), d = sun.clone(), creep = M.sun.angleTo(d) < .06 && M.x === M.nx && M.z === M.nz && !M.fresh_, l = Math.max(Math.hypot(d.x, d.z), .02), tan = Math.max(d.y, .02) / l, ux = d.x / l / n, uz = d.z / l / n; let from = H, to = A; for (let s = 1; s < n; s *= 2) { sweep.uniforms.t.value = from.texture; sweep.uniforms.o.value.set(ux * s, uz * s); sweep.uniforms.dz.value = tan * cell * s; draw(sweep, to); from = to; to = to === A ? B : A; if (s & 0x2a) yield 9; }
      join.uniforms.t.value = from.texture; join.uniforms.r.value = H.texture; join.uniforms.low.value = -10 * cell; join.uniforms.at.value.set(M.nx, M.nz, size); join.uniforms.deck.value = api.decks?.value || none; pits().slice(0, 2).forEach((q, i) => { if (q[9]) { join.uniforms.dk.value[i].set(q[5], q[6], q[7], q[8]); join.uniforms.dh.value[i] = q[9]; } }); draw(join, M.out); const q = onGround.uniforms; q.t.value = M.out.texture; q.h.value = soilOf(); q.d.value.set(ux, tan, uz, 0); q.cell.value = cell; draw(onGround, M.floor); const mx = (M.nx - M.x) / size, mz = (M.nz - M.z) / size; M.x = M.nx; M.z = M.nz; M.fresh_ = false; M.sun.copy(d); if (!k) { copy.uniforms.t.value = M.floor.texture; draw(copy, mini); renderer.readRenderTargetPixels(mini, 0, 0, MN, MN, small); box.x = M.x; box.z = M.z; } api.lamps?.(M, cell);      // js/night.js puts the street lamps into the fourth part
      // the shade in the picture moves along with the map and then turns softly into the new one: nothing gets its shade from one moment to the next
      const far = Math.max(Math.abs(mx), Math.abs(mz)) > .5; M.seen.forEach((t, i) => { const to = i ? M.floor : M.out; if (far) { copy.uniforms.t.value = to.texture; draw(copy, t); } else if (mx || mz) { slide.uniforms.t.value = t.sheet.texture; slide.uniforms.fresh.value = to.texture; slide.uniforms.o.value.set(mx, mz); slide.uniforms.part.value.copy(t.at); draw(slide, pair(n)[0]); copy.uniforms.t.value = pair(n)[0].texture; draw(copy, t); } }); M.left = M.over = far ? 0 : creep ? CREEP : SOFT; M.owed = 0; show(M); };
    M.soften = dt => { if (M.left <= 0) return; if (M.over > 5) { M.owed += dt; if (M.owed < .5) return; dt = M.owed; M.owed = 0; } const a = renderer.autoClear, part = Math.min(1, dt / M.left); renderer.autoClear = false; M.seen.forEach((t, i) => { over.uniforms.t.value = (i ? M.floor : M.out).texture; over.blendAlpha = part; draw(over, t); }); renderer.autoClear = a; M.left -= dt; };
    const soilOf = () => { soil.uniforms.g.value = ground; soil.uniforms.at.value.set(M.nx, M.nz); soil.uniforms.size.value = size; const [A, B] = pair(n), t = join.uniforms.t.value === A.texture ? B : A; draw(soil, t); return t.texture; };
    M.dispose = () => { for (const t of [H, M.out, M.floor]) t.dispose(); ground.dispose(); }; return M; }
  // ---- the sharp maps: what stands near the eye, seen from the sun, corner to corner. Drawn into a spare picture a little at a time and then swapped in; drawn again only when the eye has moved on, something has been built or the sun has gone on by about a dot
  const sharp = (() => { const n = level > 1 ? 3072 : level ? 2048 : 1024, SPAN = [level > 1 ? 1100 : level ? 800 : 480, level > 1 ? 6400 : 5000], make = () => new THREE.WebGLRenderTarget(n, n, { format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: Object.assign(new THREE.DepthTexture(n, n, THREE.UnsignedShortType), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, compareFunction: THREE.LessEqualCompare }) });
    const store = [make(), make(), make()], X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), scene = new THREE.Scene(), cam = new THREE.Camera(); scene.matrixWorldAutoUpdate = false;
    const lay = new THREE.ShaderMaterial({ uniforms: { m: u(new THREE.Matrix4()) }, side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2, vertexShader: 'uniform mat4 m; void main(){ vec4 p=vec4(position,1.);\n#ifdef USE_INSTANCING\n p=instanceMatrix*p;\n#endif\n p=m*(modelMatrix*p); gl_Position=vec4(p.xy*2.-1.,max(p.z*2.-1.,-1.),1.); }', fragmentShader: 'void main(){ gl_FragColor=vec4(1.); }' });
    // the plain boxes far houses are drawn as, in the same place and size
    const crate = new THREE.ShaderMaterial({ uniforms: lay.uniforms, side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2, vertexShader: 'uniform mat4 m; attribute vec4 at; attribute vec2 wd; void main(){ float c=cos(at.w), s=sin(at.w); vec2 q=position.xy*wd, p=at.xy+vec2(-s,c)*q.x+vec2(c,s)*q.y; vec4 w=m*vec4(p.x,at.z-40.*position.z,-p.y,1.); gl_Position=vec4(w.xy*2.-1.,max(w.z*2.-1.,-1.),1.); }', fragmentShader: 'void main(){ gl_FragColor=vec4(1.); }' });
    const K = [0, 1].map(k => ({ k, m: new THREE.Matrix4(), sun: new THREE.Vector3(0, -1, 0), a: 1e9, b: 1e9, span: SPAN[k], stamp: -1, looked: -9, ready: false, target: null })), U = [shadeUniforms.shM0.value, shadeUniforms.shM1.value], T = shadeUniforms.shTx.value;
    let eyeAt = new THREE.Vector3(), foot = 0; const axes = d => { Z.copy(d); if (Z.y < .02) Z.y = .02; Z.normalize(); X.set(-Z.z, 0, Z.x).normalize(); Y.crossVectors(Z, X); };
    /** where the map should lie for this eye */ const aim = q => { const up = Math.max(0, eyeAt.y - foot), span = q.k ? SPAN[1] * (up > 2400 ? 2.6 : up > 900 ? 1.6 : 1) : SPAN[0], y = Math.min(eyeAt.y, foot + (q.k ? 60 : 120)); return { x: eyeAt.x, y: -eyeAt.z, span, a: eyeAt.x * X.x + y * X.y + eyeAt.z * X.z, b: eyeAt.x * Y.x + y * Y.y + eyeAt.z * Y.z, c: eyeAt.x * Z.x + y * Z.y + eyeAt.z * Z.z, off: q.k ? up > 7000 : up > 700 }; };
    const inside = (q, g) => { const L = []; let n = 0; const h = g.span / 2; for (const c of census()) { if (c.near && q.k) continue; if (c.r >= 0) { if (c.r < (q.k ? 3 : .4) || Math.abs(c.x * X.x + c.y * X.y + c.z * X.z - g.a) > h + c.r || Math.abs(c.x * Y.x + c.y * Y.y + c.z * Y.z - g.b) > h + c.r) continue; } L.push(c.o); n = (n * 31 + c.o.geometry.id + (c.o.isInstancedMesh && c.o.count ? 7 : 0)) % 1e9; } return { L, n }; };
    function* draw_(q, g) { const d = Z.clone(), cell = g.span / n, a = Math.round(g.a / cell) * cell, b = Math.round(g.b / cell) * cell, range = g.span * 3, t = store.find(t => t !== K[0].target && t !== K[1].target), m = new THREE.Matrix4().set(X.x / g.span, X.y / g.span, X.z / g.span, .5 - a / g.span, Y.x / g.span, Y.y / g.span, Y.z / g.span, .5 - b / g.span, -Z.x / range, -Z.y / range, -Z.z / range, .5 + g.c / range, 0, 0, 0, 1), { L, n: stamp } = inside(q, g);
      const clear = () => { const A = renderer.autoClear, C = renderer.getClearAlpha(); renderer.autoClear = true; renderer.setRenderTarget(t); renderer.clear(true, true, false); renderer.autoClear = A; }; clear(); let tri = 0, few = 0;
      const flush = () => { if (!scene.children.length) return; const A = renderer.autoClear, s = renderer.shadowMap.enabled; renderer.shadowMap.enabled = false; renderer.autoClear = false; lay.uniforms.m.value.copy(m); renderer.setRenderTarget(t); renderer.render(scene, cam); renderer.autoClear = A; renderer.shadowMap.enabled = s; scene.clear(); for (const w of lent) w.dispose(); lent.length = 0; };
      for (const o of L) { if (!o.geometry.attributes.position || !home(o).isScene) continue; const w = stand(o.geometry), p = o.isInstancedMesh ? new THREE.InstancedMesh(w, lay, 0) : new THREE.Mesh(w, lay); if (o.isInstancedMesh) { p.boundingSphere = ANY; p.instanceMatrix = o.instanceMatrix; if (!onCard(o)) { p.instanceMatrix = new THREE.InstancedBufferAttribute(o.instanceMatrix.array, 16); lent.push(p); } p.count = o.count; } p.matrixAutoUpdate = p.matrixWorldAutoUpdate = false; p.matrixWorld.copy(o.matrixWorld); p.frustumCulled = false; scene.add(p); tri += count(o); if (tri > (level ? 150000 : 60000) || ++few > 48) { flush(); tri = few = 0; yield 9; } } flush();
      if (q.k && blocks) { const Q = yield* blocks(g.x, g.y, Math.min(9000, g.span * .5 / Math.max(d.y, .3) + 200), true); if (Q?.wide.length) { const G = new THREE.InstancedBufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0, -.5, -.5, 1, .5, -.5, 1, .5, .5, 1, -.5, .5, 1], 3)); G.setIndex([0, 1, 2, 0, 2, 3, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]); G.setAttribute('at', new THREE.InstancedBufferAttribute(Q.at, 4)); G.setAttribute('wd', new THREE.InstancedBufferAttribute(Q.wide, 2)); G.instanceCount = Q.wide.length / 2; const b_ = new THREE.Mesh(G, crate); b_.frustumCulled = false; scene.add(b_); lent.push(G); flush(); yield 9; } }
      // swap it in: every material keeps its own two pictures, only what they show changes
      const P = renderer.properties; P.get(SHARP[q.k]).__webglTexture = P.get(t.depthTexture).__webglTexture; q.target = t; q.m.copy(m); U[q.k].copy(m); q.sun.copy(d); Object.assign(q, { a, b, span: g.span, stamp, ready: true }); T.setComponent(q.k, cell); T.setComponent(q.k + 2, 1 / g.span); }
    return { K, next(eye_) { eyeAt.copy(eye_); foot = height(eye_.x, -eye_.z); axes(sun); for (const q of [K[0], K[1]]) { const g = aim(q); if (g.off) { if (q.ready) { q.ready = false; T.setComponent(q.k, 0); } continue; } const cell = g.span / n; let go = !q.ready || q.span !== g.span || q.sun.angleTo(Z) > (q.k ? .004 : .0016) || Math.max(Math.abs(q.a - g.a), Math.abs(q.b - g.b)) > g.span * .13; if (!go && time - q.looked > 1.5) { q.looked = time; const k = inside(q, { ...g, a: q.a, b: q.b }); go = k.n !== q.stamp; } if (go) { log['S' + q.k] = (log['S' + q.k] || 0) + 1; return draw_(q, g); } } return null; },
      dispose() { for (const t of store) t.dispose(); lay.dispose(); crate.dispose(); T.set(0, 0, 0, 0); } }; })();
  const S = shadeUniforms, show = M => { S['shBox' + (M.k ? 'B' : 'A')].value.set(M.x, M.z, 1 / M.size, M.cell); };
  S.shBoxA.value.set(1e9, 1e9, 1, 8); S.shBoxB.value.set(1e9, 1e9, 1, 40);
  const maps = [map(0), map(1)]; let job = null, on = true, more = false;
  // ---- C, the country as a whole. stands: { stamp() what is known by now, each(put) what stands: put(x, y, ground it covers, height, width seen from the side, ground under its leaves) }
  const wide = !stands ? null : (() => { const n = 512, size = 120000, cell = size / n, what = new THREE.DataTexture(new Float32Array(n * n * 4), n, n, THREE.RGBAFormat, THREE.FloatType), rise = new THREE.DataTexture(new Float32Array(n * n * 4), n, n, THREE.RGBAFormat, THREE.FloatType), W = { n, size, x: 1e9, z: 1e9, stamp: '', sun: new THREE.Vector3(0, -1, 0), what, rise };
    const lay = mat('uniform sampler2D t; void main(){ gl_FragColor=texture2D(t,vU); }', { t: u(what) }), light = mat(`uniform sampler2D t; uniform float tn; void main(){ vec4 m=texture2D(t,vU); float t0=max(tn,.08); gl_FragColor=vec4(exp(-m.x*m.y/t0),pow(max(1.-m.w,.001),1.+.7/t0),mix(1.,.34,m.w)*max(.42,1./(1.+m.z/110.)),0.); }`, { t: u(rise), tn: u(1) });
    /** where the map should lie: the middle of the land, or round an eye that has left it */ const at = (x, z) => Math.max(Math.abs(x + 16000), Math.abs(z - 2000)) < 46000 ? [-16000, 2000] : [Math.round(x / 30000) * 30000, Math.round(z / 30000) * 30000];
    const home_ = (x, z) => { const [a, b] = at(x, z); return a === -16000 && b === 2000 && stands.baked ? stands.baked() : null; };      // the whole country of the year the game opens in lies ready in a file (map-data/shade): nothing to count, no wait for the houses
    W.old = (x, z) => { const k = home_(x, z); if (k) return k.data ? W.stamp !== k.name : false; const [a, b] = at(x, z); return a !== W.x || b !== W.z || stands.stamp() !== W.stamp; };
    W.survey = function* (ex, ez) { const ready_ = home_(ex, ez); if (ready_?.data) { const [x, z] = at(ex, ez), A = what.image.data, B = rise.image.data, D = ready_.data, M = new Float32Array(D.buffer.slice(D.byteOffset, D.byteOffset + 20)), P = D.subarray(20), N = n * n, v = (c, k) => (P[c * N + k] / 255) ** 2 * M[c]; if (!ready_.open) for (let c = 0; c < 5; c++) for (let j = 0; j < n; j++) for (let i = 1, k = c * N + j * n + 1; i < n; i++, k++) P[k] += P[k - 1]; ready_.open = true;
      for (let k = 0, q = 0; k < N; k++, q += 4) { const g = v(4, k) - 60; A[q] = B[q] = v(0, k); B[q + 1] = v(1, k); A[q + 1] = g + B[q + 1]; B[q + 2] = v(2, k); A[q + 2] = g + B[q + 2]; A[q + 3] = B[q + 3] = v(3, k); } what.needsUpdate = rise.needsUpdate = true; Object.assign(W, { x, z, stamp: ready_.name }); draw(lay, part(OUT, 2)); W.light(); S.shBoxC.value.set(x, z, 1 / size, cell); return; }
      const [x, z] = at(ex, ez), stamp = stands.stamp(), F = new Float32Array(n * n * 4), G2 = cell * cell, one = (X, Y, a, h, f, l) => { const i = Math.floor((X - x) / cell + n / 2), j = Math.floor((-Y - z) / cell + n / 2); if (i < 0 || j < 0 || i >= n || j >= n) return; const q = (j * n + i) * 4; F[q] += f; F[q + 1] += a * h; F[q + 2] += (a + l) * h; F[q + 3] += l; F2[j * n + i] += a + l; }, F2 = new Float32Array(n * n);
      const put = (X, Y, a, h, f, l = 0) => { const s = Math.sqrt(a + l), m = Math.ceil(s / cell); if (m < 2) return one(X, Y, a, h, f, l); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) one(X + ((i + .5) / m - .5) * s, Y + ((j + .5) / m - .5) * s, a / m / m, h, f / m / m, l / m / m); };
      yield* stands.each(put); const A = what.image.data, B = rise.image.data;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const X = x + (i + .5 - n / 2) * cell, Y = -(z + (j + .5 - n / 2) * cell), g = height(X, Y), k = j * n + i, q = k * 4, e = Math.min(1, Math.min(i, j, n - 1 - i, n - 1 - j) / 14), w = stands.wood(X, Y), leaf = 1 - (1 - w) * Math.exp(-F[q + 3] / G2), area = F2[k] + w * G2, top = area > 1 ? (F[q + 2] + w * G2 * 38) / area : 0;      // the middle height of what stands here, by the ground it covers
        A[q] = B[q] = F[q] / G2 * e; A[q + 1] = g + top; B[q + 1] = top; A[q + 2] = g + F[q + 1] / G2 * e; B[q + 2] = F[q + 1] / G2 * e; A[q + 3] = B[q + 3] = leaf * e; if ((i & 15) === 15) yield 1; }
      what.needsUpdate = rise.needsUpdate = true; Object.assign(W, { x, z, stamp }); draw(lay, part(OUT, 2)); W.light(); S.shBoxC.value.set(x, z, 1 / size, cell); };
    W.light = () => { W.sun.copy(sun); light.uniforms.tn.value = Math.max(sun.y, .02) / Math.max(Math.hypot(sun.x, sun.z), .02); draw(light, part(FLOOR, 2)); };
    W.dispose = () => { what.dispose(); rise.dispose(); S.shBoxC.value.set(1e9, 1e9, 1, 0); }; return W; })(); let survey = null;
  function* work(M, x, z, move) { if (move) yield* M.heights(x, z); yield* M.cast(); }
  const next = (x, z) => { for (const M of maps) { const g = M.size / 32, X = Math.round(x / g) * g, Z = Math.round(z / g) * g, far = !M.ready || Math.max(Math.abs(X - M.nx), Math.abs(Z - M.nz)) > M.size / 9; let load = false; if (!far && time - M.looked > (M.k ? 5 : 1.5) /* houses that have just been built get their shade at once: before, whole blocks lay in the sun beside shaded ones */) { M.looked = time; const k = mark(M.nx, M.nz, M.size / 2); load = k.n !== M.stamp; }
      if (far || load || M.stale) { const w = 'AB'[M.k] + (far ? ' moved' : load ? ' built' : ' stale'); log[w] = (log[w] || 0) + 1; M.stale = false; return work(M, far ? X : M.nx, far ? Z : M.nz, true); } if (M.sun.angleTo(sun) > .012) return work(M, 0, 0, false); } return null; };
  let eyes = 1; const at = (x, z) => { const i = Math.floor(((x - box.x) / SIZE[0] + .5) * MN), j = Math.floor(((z - box.z) / SIZE[0] + .5) * MN); if (i < 0 || j < 0 || i >= MN || j >= MN) return null; const q = (j * MN + i) * 4; return { sun: small[q] / 255, open: small[q + 2] / 255, crown: small[q + 3] / 255 }; };
  /** how far the eye opens up between walls: 1 in the open .. about 2 in a deep shaded street. Under trees it stays, woods are dark */
  const adapt = (dt, p) => { const q = at(p.x, p.z), high = THREE.MathUtils.smoothstep(p.y, 90, 260); let w = 1; if (q) w = 1 + (1 - high) * (1.15 * Math.min(1, (1 - q.open / (1 - .66 * q.crown)) / .5) * (1 - .45 * q.sun) + .15 * (1 - q.sun)); eyes += (w - eyes) * (dt ? 1 - Math.exp(-dt / 1.4) : 1); };
  const api = { at, get eyes() { return eyes; }, settle(p) { adapt(0, p); }, uniforms: S, maps, get on() { return on; }, set on(v) { on = v; }, /** trees or land have changed */ refresh(k = 2) { for (const M of maps) if (M.k < k) M.stale = true; },
    /** camera, direction to the sun or moon; ms = time to spend, Infinity = finish now */ update(dt, camera, dir, clouds = null, ms = level ? 2 : 1.2) { time += dt; if (!on) { S.shSun.value.w = 0; eyes = 1; return; } adapt(dt, camera.position); eyeNow.copy(camera.position); sun.copy(dir); const t0 = performance.now(), old = renderer.getRenderTarget(), all = ms === Infinity; let n = 0; S.shEye.value.set(camera.position.x, camera.position.z);
      if (clouds?.texture) { copy.uniforms.t.value = clouds.texture; draw(copy, CLOUDShade); S.shClM.value.copy(clouds.matrix); }
      if (wide && wide.x < 1e8 && wide.sun.angleTo(sun) > .012) wide.light();
      if (all) rolled = -9; do { job ||= sharp.next(camera.position) || next(camera.position.x, camera.position.z); if (!job) { if (survey || wide?.old(camera.position.x, camera.position.z) && (survey = wide.survey(camera.position.x, camera.position.z))) { more = true; if (survey.next().done) survey = null; continue; } break; } more = true; const r = job.next(); if (r.done) job = null; else if (r.value > 1 && !all) break; } while (all ? n++ < 400000 : performance.now() - t0 < ms); for (const M of maps) M.soften(dt); renderer.setRenderTarget(old);
      S.shSun.value.set(dir.x, Math.max(dir.y, .02), dir.z, maps[0].x < 1e8 ? 1 : 0); },
    /** the first shade, all of it but one piece at a time: `pause` lets the page and the graphics card catch up after each. Done when nothing is left to do */
    async first(camera, dir, clouds, pause, tell = () => {}) { rolled = -9; let n = 0, still = 0; while (still < 2 && n < 6000) { more = false; piece(0, camera, dir, clouds, 6); if (more) { still = 0; tell(++n); } else still++; await pause(); } },
    wide, sharp, log, dispose() { maps.forEach(m => m.dispose()); sharp.dispose(); wide?.dispose(); for (const k in spare) spare[k].forEach(t => t.dispose()); } }, piece = api.update;
  return api;
}

/* ============ Sunbeams ====================================================================================================== */
// Sunbeams. Near: the air under crowns and between walls is lit where the sun gets in (the same holes that make the light spots on the ground).
// Far: rays from the sun or the moon through the gaps of the clouds. One small picture, a quarter of the screen each way, laid over the finished sky.
const VS = 'varying vec2 vU; void main(){ vU=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
/** dome = the sky ("Sky"); shade = { glsl, uniforms } or null for clouds only; cloud = GLSL with cloudThrough(vec3) */
function createBeams({ renderer, dome, shade = null, level = 1 }) {
  const D = dome.uniforms, u = v => ({ value: v }), scene = new THREE.Scene(), eye = new THREE.Camera(), quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))); quad.frustumCulled = false; scene.add(quad);
  const U = { ...(shade?.uniforms || {}), tDepth: D.tDepth, tCloud: D.tCloud, inv: u(new THREE.Matrix4()), eyeAt: u(new THREE.Vector3()), key: u(new THREE.Vector4()), keyDir: u(new THREE.Vector3()), keyCol: u(new THREE.Vector3()), near: u(1), far: u(1), aspect: u(1) };
  const steps = level ? 22 : 14, taps = level ? 20 : 12;
  const march = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VS, depthTest: false, depthWrite: false, blending: THREE.NoBlending, fragmentShader: `precision highp float; varying vec2 vU; uniform highp sampler2D tDepth; uniform sampler2D tCloud; uniform mat4 inv; uniform vec3 eyeAt, keyDir, keyCol; uniform vec4 key; uniform float near, far, aspect;
${shade ? shade.glsl.replaceAll('cameraPosition', 'eyeAt') : ''}
float order(vec2 p){ p=mod(floor(p),4.); float a=mod(p.x+p.y,2.), b=mod(floor(p.x*.5)+floor(p.y*.5),2.), c=mod(p.y,2.), d=mod(floor(p.y*.5),2.); return (a*8.+b*2.+c*4.+d+.5)/16.; }
void main(){ float z=texture2D(tDepth,vU).r; vec4 a=inv*vec4(vU*2.-1.,1.,1.), h=inv*vec4(vU*2.-1.,z*2.-1.,1.); vec3 rd=normalize(a.xyz/a.w-eyeAt); float dist=z>=1.?1e9:length(h.xyz/h.w-eyeAt), c=max(dot(rd,keyDir),0.), j=order(gl_FragCoord.xy); vec3 o=vec3(0.);
${shade ? `  if(near>.001){ float R=min(dist,620.), pt=0., L=0.; for(int i=0;i<${steps};i++){ float s=(float(i)+j)/${steps}., t=R*s*s, dt=2.*R*(s+.02)/${steps}.; vec3 w=eyeAt+rd*t; vec4 m; float cl; shRead(w.xz,m,cl); if(m.w<-2.&&w.y<1.-m.w) continue; float in_=1.-mix(1.,.34,max(m.w,0.)*smoothstep(12.,-12.,w.y-m.y))/(1.+max(m.z-w.y,0.)/40.); if(in_<.03) continue;
    vec2 q=shSunMap(w,t); vec2 g=mod(w.xz-shSun.xz*(w.y/max(shSun.y,.12)),4096.); float hole=smoothstep(.56,.72,shN(g/9.)*.7+shN(g/4.2+17.)*.3); L+=q.x*mix(hole*1.5,1.,q.y)*in_*in_*dt*smoothstep(2.,26.,t)*(1.-smoothstep(480.,620.,t)); }
    o+=keyCol*L*(.075+.10*pow(c,3.)+.32*pow(c,14.))*.0060*near; }` : ''}
  if(z>=1.&&key.z>0.&&far>.001){ vec2 d=key.xy-vU; float l=length(d*vec2(aspect,1.)); d*=min(1.,.62/max(l,1e-3)); float s=0., n=0., v=0.; for(int i=0;i<${taps};i++){ float k=(float(i)+j)/${taps}.; vec2 p=vU+d*k; if(p.x<0.||p.y<0.||p.x>1.||p.y>1.) continue; float e=1.-.55*k, T=texture2D(tCloud,p).a*step(.99999,texture2D(tDepth,p).r); vec2 b=(key.xy-p)*vec2(aspect,1.); float g=exp(-dot(b,b)*9.); s+=T*g*e; v+=T*e; n+=e; }
    n=max(n,1e-3); s/=n; v/=n; float mixd=smoothstep(.02,.35,v*(1.-v)*2.4); o+=keyCol*s*mixd*exp(-l*1.7)*far*key.z; }
  gl_FragColor=vec4(o,1.); }` });
  const lay = new THREE.ShaderMaterial({ uniforms: { t: u(null), px: u(new THREE.Vector2()) }, vertexShader: VS, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, fragmentShader: 'varying vec2 vU; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++) for(int k=0;k<4;k++) c+=texture2D(t,vU+(vec2(float(i),float(k))-1.5)*px).rgb; gl_FragColor=vec4(min(c/16.,vec3(60.)),0.); }' });
  let rt = null; const v = new THREE.Vector3(), f = new THREE.Vector3(), vp = new THREE.Matrix4();
  return { strength: 1, clouds: 1, uniforms: U,
    /** call as (part of) the sky's overlay: draws into target, which already holds the finished picture in linear light */
    render(target, camera) { const w = Math.ceil(target.width / 4), h = Math.ceil(target.height / 4), e = dome.env; if (!rt || rt.width !== w || rt.height !== h) { rt?.dispose(); rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }); }
      camera.getWorldDirection(f); vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); U.inv.value.copy(vp).invert(); U.eyeAt.value.copy(camera.position); U.keyDir.value.copy(e.keyDir); const front = f.dot(e.keyDir), k = e.keyColor; v.copy(camera.position).addScaledVector(e.keyDir, 1e5).applyMatrix4(vp); U.key.value.set(v.x * .5 + .5, v.y * .5 + .5, THREE.MathUtils.smoothstep(front, .1, .45), 0); U.keyCol.value.set(k.r, k.g, k.b); U.aspect.value = camera.aspect;
      const air = .75 + 1.2 * Math.min(1, (e.fog || 0) + (e.wet || 0) * .3); U.near.value = shade?.on?.() === false ? 0 : this.strength * air * (.25 + .75 * (e.keyShade ?? 1)); U.far.value = this.clouds * (e.keyIsMoon ? .16 : .045);
      const a = renderer.autoClear; renderer.autoClear = false; quad.material = march; renderer.setRenderTarget(rt); renderer.render(scene, eye); lay.uniforms.t.value = rt.texture; lay.uniforms.px.value.set(1 / w, 1 / h); quad.material = lay; renderer.setRenderTarget(target); renderer.render(scene, eye); renderer.autoClear = a; },
    dispose() { rt?.dispose(); march.dispose(); lay.dispose(); quad.geometry.dispose(); } };
}

/* ============ Sky, joined to the land ======================================================================================= */
// Joins the weather thread's sky (weather/) to this page. The scene is drawn in linear HDR to a target; the sky adds haze, clouds, rain,
// glow, exposure and film tone at the end. This file hands sun, ambient light and cloud shade to every material under the names they use.
const C = THREE.ShaderChunk, v3 = (x = 0, y = 0, z = 0) => ({ x, y, z }), blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true;

// hz0 = colour of the air at the horizon; hzSun.y = 1 / feet to the last ring of ground, which melts into that colour
const haze = { hz0: { value: v3() }, hzSun: { value: v3(0, 1 / 122880, 0) } };
const shared = { cloudTex: { value: blank }, cloudMat: { value: new THREE.Matrix4() }, ...shadeUniforms };
/** cloudAt(p): 0..1 sunlight getting through the clouds above map point p (x east, y north) */
const CLOUD = SHADE + /* glsl */`
#ifndef CLOUD_AT
#define CLOUD_AT
uniform sampler2D cloudTex; uniform mat4 cloudMat;
float cloudThrough(vec3 w){ vec2 u = (cloudMat * vec4(w, 1.)).xy; vec2 e = abs(u - .5); return mix(textureLod(cloudTex, u, 0.).r, 1., smoothstep(.44, .5, max(e.x, e.y))); }
float cloudAt(vec2 p){ return mix(.42, 1., cloudThrough(vec3(p.x, 0., -p.y))) * sunGround(p); }
float lightAt(vec3 w){ return mix(.42, 1., cloudThrough(w)) * sunAt(w); }
#endif
`;
const HAZE_PARS = CLOUD + /* glsl */`
uniform vec3 hz0, hzSun;
vec3 hazeColor(vec3 dir){ return hz0; }
vec3 hazeThrough(vec3 v){ return vec3(1. - smoothstep(.55, .97, length(v.xz) * hzSun.y)); }
vec3 applyHaze(vec3 c, vec3 toPoint){ return mix(hz0, c, hazeThrough(toPoint)); }`;
/** skyColor(direction, blur): the sky as water and wet ground mirror it, with the real clouds of the moment */
const SKY_PARS = CLOUD + /* glsl */`
uniform sampler2D skyLUT; uniform vec3 sunDir, sunColor, cloudTint; uniform float cloudBase, skyDip;
vec3 airColor(vec3 d){ float el = asin(clamp(d.y, -1., 1.)) + skyDip; return texture2D(skyLUT, vec2(atan(d.z, d.x) / 6.2831853 + .5, .5 + .5 * sign(el) * sqrt(abs(el) / 1.5707963))).rgb; }
vec3 skyColor(vec3 d, float blur){ d.y = max(d.y, .004); vec3 a = airColor(d); float t = max(cloudBase - cameraPosition.y, 200.) / d.y; float c = 1. - cloudThrough(cameraPosition + d * t); c *= 1. - smoothstep(60000., 160000., t); float m = max(dot(d, sunDir), 0.); return mix(a, cloudTint * (1. + 1.4 * pow(m, 6.)), clamp(c * 1.05, 0., 1.)); }`;

function installHaze() {
  for (const u of [THREE.UniformsLib.fog, ...Object.values(THREE.ShaderLib).map(s => s.uniforms)]) Object.assign(u, haze, shared);
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vToPoint;\n#endif'; C.fog_vertex = '#ifdef USE_FOG\n vToPoint = mvPosition.xyz * mat3(viewMatrix);\n#endif';
  C.fog_pars_fragment = `#ifdef USE_FOG\n varying vec3 vToPoint;\n${HAZE_PARS}\n#endif`; C.fog_fragment = '';
  C.tonemapping_fragment = '#ifdef USE_FOG\n gl_FragColor.rgb = applyHaze(gl_FragColor.rgb, vToPoint);\n#endif\n'; patchThree();
}

/** level 0..2 as the page's picture level */
/** the two sharp shade pictures must be real depth pictures from the first drawing on, long before the shade itself is ready: a graphics card refuses to draw anything whose material looks for one and finds none (the far pictures of the trees are taken while the city loads) */
const primeSharp = renderer => { const g = renderer.getContext(); for (const t of SHARP) { const Q = renderer.properties.get(t); if (Q.__webglTexture) continue; const x = g.createTexture(); renderer.state.activeTexture(g.TEXTURE0); renderer.state.bindTexture(g.TEXTURE_2D, x); g.texStorage2D(g.TEXTURE_2D, 1, g.DEPTH_COMPONENT16, 1, 1); for (const [k, v] of [[g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE], [g.TEXTURE_COMPARE_FUNC, g.LEQUAL], [g.TEXTURE_MIN_FILTER, g.NEAREST], [g.TEXTURE_MAG_FILTER, g.NEAREST], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); Q.__webglTexture = x; } renderer.state.unbindTexture(); };
async function createSky(renderer, scene, { level = 1, height = () => 0 } = {}) { primeSharp(renderer);
  const LV = [matchMedia('(pointer:coarse)').matches ? 'phone' : 'lite', 'medium', 'high'], dome = createSkyCoreSky({ THREE, renderer, quality: LV[level], pano: true }), env = dome.env, over = new THREE.Scene(), P = createPrecip({ THREE, env, quality: LV[level] }); over.add(P.group); await dome.ready; await dome.prepare?.();
  const date = { year: 1790, month: 9, day: 14, hour: 16.4 }, W = createWeather({ seed: 1790, start: { ...date }, historic: false });
  const uniforms = { skyLUT: { value: dome.uniforms.tSky.value }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunColor: { value: new THREE.Vector3() }, ambUp: { value: new THREE.Vector3() }, ambDown: { value: new THREE.Vector3() }, cloudTint: { value: new THREE.Vector3() }, cloudBase: { value: 3000 }, skyDip: dome.uniforms.uDip, ...haze, ...shared };
  const sun = new THREE.DirectionalLight(0xffffff, 1), probe = new THREE.LightProbe(); scene.add(sun, sun.target, probe); scene.fog = new THREE.Fog(0xffffff, 1, 2);
  let target = null, wx = 'fair-cumulus', hurry = 0; const samples = level ? 4 : 2, bufferSize = new THREE.Vector2();
  // drawn last in the scene, before its samples are smoothed: alpha 1 wherever something stands, nothing at all where the sky is. So the sky can be put behind every edge exactly (COMP_FRAG)
  const cover = new THREE.Group(); for (const there of [true, false]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthFunc: there ? THREE.GreaterDepth : THREE.EqualDepth, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: there ? THREE.OneFactor : THREE.ZeroFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor, vertexShader: 'void main(){ gl_Position=vec4(position.xy,1.,1.); }', fragmentShader: `void main(){ gl_FragColor=vec4(0.,0.,0.,${there ? '1.' : '0.'}); }` })); m.frustumCulled = false; m.renderOrder = 1e9; m.raycast = () => {}; cover.add(m); }
  // the samples are smoothed as soon as the scene is drawn. After that nobody needs them: a phone's graphics card then never has to write them out to memory
  const forget = () => { const f = renderer.properties.get(target).__webglMultisampledFramebuffer, gl = renderer.getContext(), st = renderer.state; if (!f) return; st.bindFramebuffer(gl.READ_FRAMEBUFFER, f); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); st.bindFramebuffer(gl.READ_FRAMEBUFFER, null); };
  const veil = { camera: null, light(t) { beams.render(t, this.camera); }, lamps: () => !!beams.lamps?.(), stands: () => !(P.stats && !P.stats.drawCalls && !over.children.some(c => c !== P.group && c.visible && !c.userData.small)), small: () => over.children.some(c => c.visible && c.userData.small), draw(t) { renderer.setRenderTarget(t); renderer.autoClear = false; renderer.patient(() => renderer.render(over, this.camera)); if (t === target) forget(); } };
  const beams = createBeams({ renderer, dome, shade: { glsl: SHADE, uniforms: shadeUniforms, on: () => shadeUniforms.shSun.value.w > .5 }, level });
  const sky = { eye: dome.eye, beams, over, pixels: QUALITYCoreSky[LV[level]].pixels || Infinity, uniforms, sun, probe, env, date, weather: W, dome, precip: P, rate: 1, shade: 0, exposure: 1.45,
    times: { dawn: 6.1, morning: 8, noon: 12.2, late: 16.4, sunset: 18, night: 22.5, moon: 22.5 },
    use(name) { if (name in sky.times) { date.hour = sky.times[name]; date.day = name === 'moon' ? 22 : 14; /* the 14th: the moon is down by night. The 22nd: it stands full, high in the south */ W.setDate({ ...date }); sky.setWeather(wx, true); } },
    /** name from weather.names, or null to let the season decide */
    setWeather(name, now = false) { wx = name || null; W.force(wx, now ? 0.02 : 0.2); if (now) { W.update(0.35); dome.cut(); } else hurry = 4; },
    cut() { dome.cut(); },
    update(dt, camera) {
      date.hour += sky.rate * dt / 3600; if (date.hour >= 24) date.hour -= 24; W.focus.x = camera.position.x; W.focus.y = -camera.position.z; if (dt) W.update(Math.max(sky.rate, hurry > 0 ? 260 : 1) * dt / 3600); hurry -= dt;
      const N = W.now; if (N.cells.length) P.bolts.fromCells(N.cells, dt, Math.random, N.low.base); env.lightning.power = P.bolts.power; env.lightning.pos.copy(P.bolts.pos);
      dome.params.exposure = sky.exposure * (1 + 0.30 * sky.shade) * (sky.eyes || 1); dome.update(dt, camera, date, N, W.spatial); P.hail = N.hail; P.ceiling = dome.eye.roof ? -1e5 : N.low.base;      /* neither rain nor snow falls under a roof */ P.update(dt, camera, height);
      const K = env.keyColor, A = env.skyColor, H = env.horizonColor, G = env.groundColor, u = uniforms; u.sunDir.value.copy(env.keyDir); u.sunColor.value.set(K.r, K.g, K.b); u.ambUp.value.set(A.r * 0.7 + H.r * 0.3, A.g * 0.7 + H.g * 0.3, A.b * 0.7 + H.b * 0.3); u.ambDown.value.set(G.r, G.g, G.b);
      { const w = Math.max(env.keyDir.y, 0) * 0.05; u.ambUp.value.multiplyScalar(1.25); u.ambUp.value.x += K.r * w; u.ambUp.value.y += K.g * w; u.ambUp.value.z += K.b * w; if (dome.glow?.hue > 0) { const v = u.ambUp.value, h = dome.glow.hue, l = (1 + 1.1 * h) * (.2126 * v.x + .7152 * v.y + .0722 * v.z) / .63; v.x += (l - v.x) * h; v.y += (l * .60 - v.y) * h; v.z += (l * .26 - v.z) * h; } if (env.keyIsMoon) u.ambUp.value.multiplyScalar(1 + 2.4 * (1 - Math.min(1, (dome.glow?.hue || 0)))); /* starlight for eyes used to the dark; in town the lamps set the color of the night */ }        // bright clouds light the shade too, and take the blue out of it
      haze.hz0.value.x = H.r; haze.hz0.value.y = H.g; haze.hz0.value.z = H.b; const y = Math.max(env.keyDir.y, 0), up = u.ambUp.value; u.cloudTint.value.set(K.r * (0.10 + 0.05 * y) + up.x * 0.7, K.g * (0.10 + 0.05 * y) + up.y * 0.7, K.b * (0.10 + 0.05 * y) + up.z * 0.7); u.cloudBase.value = N.low.base;
      shared.cloudTex.value = env.cloudShadow.texture || blank; shared.cloudMat.value.copy(env.cloudShadow.matrix);
      shadeUniforms.shNear.value.y = .010 + .022 / Math.max(.2126 * up.x + .7152 * up.y + .0722 * up.z, 1e-4);      // under the decks: a breath of daylight, and the lamps
      { const v = shadeUniforms.unA.value, w = .10 * y; v.x = up.x + K.r * w; v.y = up.y + K.g * w; v.z = up.z + K.b * w; }      // what comes in under a deck: the sky, and streets, water and walls in the sun
      const m = Math.max(K.r, K.g, K.b, 1e-5); sun.color.setRGB(K.r / m, K.g / m, K.b / m, THREE.LinearSRGBColorSpace); sun.intensity = m;
      const sh = probe.sh; sh.zero(); sh.coefficients[0].copy(up).add(u.ambDown.value).multiplyScalar(1.7725); sh.coefficients[1].copy(up).sub(u.ambDown.value).multiplyScalar(1.535);
    },
    fit() { renderer.getDrawingBufferSize(bufferSize); const w = bufferSize.x, h = bufferSize.y;
      if (!target || target.width !== w || target.height !== h) { target?.depthTexture?.dispose(); target?.dispose(); target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, depthTexture: new THREE.DepthTexture(w, h, THREE.FloatType) }); } },
    /** has the graphics card translate the programs of everything in the scene before the first picture: a few at a time, what stands in view first. Nobody waits for a single slow one (a desktop stopped at 3%, user, 2 January), and after `most` ms the door opens anyway: js/programs.js brings in the rest while the game runs */
    async warm(camera, { tell = () => {}, pause = () => new Promise(f => setTimeout(f, 4)), many = 3, most = 25000 } = {}) { if (!renderer.compileAsync) return; sky.fit(); const F = renderer.programs_, jobs = [], seen = new Map(), eye = new THREE.Frustum(); camera.updateMatrixWorld(); scene.updateMatrixWorld(); eye.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); scene.add(cover);
      const shown = o => { for (let q = o; q; q = q.parent) if (!q.visible) return false; try { return !o.frustumCulled || !o.geometry?.attributes.position || eye.intersectsObject(o); } catch { return true; } };
      for (const from of [scene, over]) from.traverse(o => { if (!o.material) return; const M = Array.isArray(o.material) ? o.material : [o.material], k = (o.isInstancedMesh ? 1 : 0) + (o.isSkinnedMesh ? 2 : 0) + (o.instanceColor ? 4 : 0) + (o.geometry?.attributes?.color ? 8 : 0); const old = seen.get(M[0].uuid + k); if (old && M.every(m => seen.has(m.uuid + k))) { if (old[2] && shown(o)) { old[1] = o; old[2] = 0; } return; } const j = [from, o, shown(o) ? 0 : 1]; for (const m of M) seen.set(m.uuid + k, j); jobs.push(j); }); scene.remove(cover); jobs.sort((a, b) => a[2] - b[2]);
      const make = ([from, o]) => { const old = renderer.getRenderTarget(), one = { traverse: f => f(o), traverseVisible() {} }; if (F) F.by = [].concat(o.material)[0].name || o.name || o.parent?.name || ''; renderer.setRenderTarget(target); try { renderer.compile(one, camera, from); } catch (e) { console.warn('programs:', e.message); } renderer.setRenderTarget(old); if (F) F.by = ''; };
      if (!F?.side) { let n = 0; const known = new Set(renderer.info.programs); for (const j of jobs) { make(j); for (const p of renderer.info.programs) if (!known.has(p)) { known.add(p); try { p.getUniforms(); } catch { /* it says so when it is drawn */ } await pause(); } tell(++n / jobs.length); if (n % 24 === 0) await pause(); } return; }      // a browser that cannot say whether a program is done
      const t0 = performance.now(); let n = 0, asked = performance.now(); const late = () => performance.now() - t0 > most, say = () => { const w = F.oldest(); tell(Math.max(0, n - F.pending.size) / jobs.length, w && w.ms > 3000 ? w.name : ''); };
      while (n < jobs.length && !late()) { while (!F.room(many) && !late()) { while (F.sweep()) await pause(); say(); await pause(); } if (late()) break; make(jobs[n++]); if (performance.now() - asked > 30) { asked = performance.now(); say(); await pause(); } }
      while (F.pending.size && !late()) { while (F.sweep()) await pause(); say(); await pause(); }
      F.later(jobs.slice(n), make); },
    /** puts the shapes and pictures of the first picture on the graphics card, a few megabytes at a time, instead of all of them in that picture */
    async carry(camera, pause, tell = () => {}, most = 6e6) { camera.updateMatrixWorld(); scene.updateMatrixWorld(); const see = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)), L = [], T = new Set(), P = renderer.properties, tiny = new THREE.WebGLRenderTarget(4, 4), plain = new THREE.MeshBasicMaterial({ visible: false /* three.js puts a shape on the card before it asks whether it is to be drawn */ }), box = new THREE.Scene(); box.matrixWorldAutoUpdate = false;
      const card = a => (a?.isInterleavedBufferAttribute ? a.data : a)?.array?.byteLength || 0, shapes = new Set();
      const look = o => { if (!o.visible) return; if (o.isMesh && o.geometry?.attributes.position && (!o.frustumCulled || see.intersectsObject(o))) { L.push(o); for (const m of Array.isArray(o.material) ? o.material : [o.material]) { const U = P.get(m).uniforms || m.uniforms || {}; for (const v of [m.map, m.normalMap, m.alphaMap, ...Object.values(U).map(u => u?.value)]) for (const t of Array.isArray(v) ? v : [v]) if (t?.isTexture && !t.isRenderTargetTexture && t.version > 0 && !P.get(t).__webglTexture && t.image) T.add(t); } } for (const c of o.children) look(c); }; look(scene);
      let n = 0, sum = 0, lot = []; const all = L.length + T.size, go = async () => { if (!lot.length) return; box.children = lot; const old = renderer.getRenderTarget(); renderer.setRenderTarget(tiny); try { renderer.render(box, camera); } finally { renderer.setRenderTarget(old); box.children = []; lot = []; sum = 0; } tell(n / all); await pause(); };
      for (const t of T) { n++; try { renderer.initTexture(t); } catch (e) { console.warn('picture:', e.message); } sum += (t.image.width || 1) * (t.image.height || 1) * (t.image.depth || 1) * 4; if (sum > most) { sum = 0; tell(n / all); await pause(); } } sum = 0;
      for (const o of L) { n++; if (!shapes.has(o.geometry) && !o.geometry._listeners?.dispose?.length /* not there yet */) { shapes.add(o.geometry); for (const k in o.geometry.attributes) sum += card(o.geometry.attributes[k]); sum += card(o.geometry.index); } lot.push(Object.create(o, { children: { value: [] }, material: { value: plain } })); if (sum > most || lot.length > 60) await go(); } await go(); tiny.dispose(); plain.dispose(); },
    render(camera) {
      sky.fit(); renderer.setRenderTarget(target); renderer.setClearColor(0, 0); renderer.clear(); scene.add(cover); renderer.patient(() => renderer.render(scene, camera)); scene.remove(cover); sky.after?.(target, camera);
      if (!veil.stands()) forget(); dome.render(target, camera, null, Object.assign(veil, { camera }));
    },
  };
  sky.setWeather(wx, true); return sky;
}

/* ============ Shade, joined to the game ===================================================================================== */
// Joins the shade to the land page: tells it what stands there.
function joinShade({ renderer, land, sky, city, people, mods, level }) {
  const F = () => mods.trees?.forest, S = {}, streets = []; for (const m of city?.mods || []) m.onTrees?.(L => streets.push(L));
  const ring = level ? 3000 : 1500; let eye = { x: 0, y: 0 };
  // what stands in the country, for the map of the shade as a whole: every house of the neighborhoods, every building of downtown, every street tree; the woods come from land.canopy
  const far = () => city?.mods?.find(m => m.houses?.chunks); let town = null; if (city) fetch(mapFile('downtown/buildings.dat')).then(r => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json()).then(async d => { const { GONE_OLD } = await import('./downtown-buildings.js'); town = d.b.filter((_, i) => !GONE_OLD.has(i)); }).catch(e => console.warn('shade of downtown from afar:', e.message));
  const Q0 = new URLSearchParams(location.search); let baked = null; if (land.year === 1928) { baked = { name: 'baked 1928', data: null }; fetch(mapFile('shade/country-1928.dat')).then(r => { if (!r.ok) throw new Error(r.status); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }).then(b => { baked.data = new Uint8Array(b); }).catch(e => { console.warn('shade of the country:', e.message); baked = null; }); }
  function* each(put) { const H = far()?.houses, T = far()?.trees.list; if (H?.on) for (const c of H.chunks.values()) { H.ready(c); const [a, b] = c.one.A; for (let i = 0, q = 0; i < c.one.n; i++, q += 4) put(a[q], a[q + 1], b[q] * b[q + 1] / 100, (b[q + 2] + b[q + 3] * .5) / 10, (b[q] + b[q + 1]) * .064); yield 1; }
    for (const h of town || []) { let A = 0, P = 0, X = 0, Y = 0; const n = h.length; for (let i = 2; i < n; i += 2) { const j = i + 2 < n ? i + 2 : 2; A += h[i] * h[j + 1] - h[j] * h[i + 1]; P += Math.hypot(h[j] - h[i], h[j + 1] - h[i + 1]); X += h[i]; Y += h[i + 1]; } const m = (n - 2) / 2 * 10; put(X / m, Y / m, Math.abs(A) / 200, (h[1] - h[0]) / 10, P / 10 / Math.PI); } yield 1;
    const now = ((land.year ?? 1928) - 1800) * 10; for (const c of T || []) { for (let q = 0; q < c.A.length; q += 4) if (c.A[q + 3] <= now) { const h = c.A[q + 2]; put(c.A[q], c.A[q + 1], 0, h, 0, h * h * .28); } yield 1; } }
  /** every house and block of the lists that touches a circle, standing or not yet built by the page: middle, top, direction; width and depth. Downtown comes as roofs in their true outline */
  let roofs = null; const outline = () => { if (roofs || !town) return roofs; const P = [], I = []; for (const h of town) { const n = (h.length - 2) / 2, L = [], o = P.length / 3; let zl = 0; for (let i = 0; i < n; i++) L.push(new THREE.Vector2(h[2 + i * 2] / 10, h[3 + i * 2] / 10)); zl = h[1] / 10; for (const v of L) P.push(v.x, zl, -v.y); if (n === 4) I.push(o, o + 1, o + 2, o, o + 2, o + 3); else for (const t of THREE.ShapeUtils.triangulateShape(L, [])) I.push(o + t[0], o + t[1], o + t[2]); } roofs = new THREE.BufferGeometry(); roofs.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); roofs.setIndex(I); return roofs; };
  function* blocks(x, y, r, boxes = false /* only the houses that are drawn as plain boxes, not those that stand in full */) { const H = far()?.houses; if (land.year !== undefined && land.year !== 1928 || !H?.on) return null; const A = [], B = []; for (const c of H.chunks.values()) { if (Math.abs(c.x - x) > r + 1400 || Math.abs(c.y - y) > r + 1400 || boxes && H.near(c.i, c.j)) continue; H.ready(c); const [a, b] = c.one.A; for (let i = 0, q = 0; i < c.one.n; i++, q += 4) if (Math.abs(a[q] - x) < r && Math.abs(a[q + 1] - y) < r) { A.push(a[q], a[q + 1], a[q + 2] + (b[q + 2] + b[q + 3] * .5) / 10, a[q + 3]); B.push(b[q] / 10, b[q + 1] / 10); } yield 1; } const t = boxes ? null : outline(); yield 1; return { at: new Float32Array(A), wide: new Float32Array(B), town: t }; }
  const trees = (x, y, r, k) => { const o = [], f = F(); if (f) for (const q of f.nearby(eye.x, eye.y, k ? Math.min(r, ring + 400) : ring + 400)) { const H = q.k.H * q.s; if (H > 9 && q.k.sp !== 'log' && q.k.sp !== 'snag') o.push({ x: q.x, y: q.y, z: q.z, h: H, r: Math.max(4, (q.k.R || H * .35) * q.s * .85) }); }
    if (!k) for (const L of streets) { if (!L.length || Math.abs(L[0][0] - x) > r + 3000 || Math.abs(L[0][1] - y) > r + 3000) continue; for (const t of L) if (Math.abs(t[0] - x) < r && Math.abs(t[1] - y) < r) o.push({ x: t[0], y: t[1], z: land.raw.height(t[0], t[1]), h: 34 * t[2], r: 12 * t[2] }); } return o; };
  const lower = city?.mods?.find(m => m.lower)?.lower; if (city) sky.eye.under = (x, y, z) => city.top(x, y, 1e4) > z + 5 || city.floor?.(x, y, z) > z - 14;      // the eye asks whether it stands under a street or in a room
  const shade = createShade({ renderer, level, pits: () => land.pits || [], height: (x, y) => { const s = land.sample(x, y, 32, S); return s.d < 0 ? Math.max(s.h, s.level) : s.h; }, solids: () => [...(city?.mods || []).map(m => m.group), people?.group, ...(land.shade?.extra || [])], trees, blocks: city ? blocks : null,
    wood: (x, y) => land.canopy && Math.hypot(x - eye.x, y - eye.y) > ring ? land.canopy(x, y, 128) : 0, stands: { baked: () => land.year === 1928 && !Q0.has('survey') ? baked : null, stamp: () => [land.year, +!!far()?.houses.on, far()?.trees.list?.length || 0, +!!town, +!!land.canopy].join(), wood: (x, y) => land.canopy ? land.canopy(x, y, 128) : 0, each } });
  shade.uniforms.shNear.value.x = level ? 1 : 0; F()?.ready?.then?.(() => shade.refresh()); let n = -1, wait = 0;
  const step = shade.update; shade.update = (dt, camera, all) => { eye = { x: camera.position.x, y: -camera.position.z }; wait += dt; const c = F()?.cells?.size ?? 0; if (c !== n && wait > 4) { n = c; wait = 0; shade.refresh(1); /* single trees stand in the near map only */ } step(dt, camera, sky.env.keyDir, sky.env.cloudShadow, all ? Infinity : undefined); sky.eyes = shade.eyes; };
  if (lower) { fetch(textureFile('downtown/under.webp')).then(r => r.blob()).then(b => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })).then(im => { const t = shadeUniforms.unT.value; t.image = im; t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; renderer.initTexture(t); t.image = { width: im.width, height: im.height }; im.close?.(); /* the page's copy goes, 20 MB */ shadeUniforms.unA.value.w = lower.lamps.value; }).catch(e => console.warn('light under the streets:', e.message));
    shade.decks = lower.light; const up = shade.update, R = sky.dome.uniforms.tRoof; shade.update = (...a) => { if (lower.light.value) R.value = lower.light.value; if (shadeUniforms.unA.value.w >= 0) shadeUniforms.unA.value.w = lower.lamps.value; up(...a); }; } const whole = shade.first; shade.first = async (camera, pause, tell) => { shade.update(0, camera); await whole(camera, sky.env.keyDir, sky.env.cloudShadow, pause, tell); shade.update(0, camera); }; land.shade = shade; return shade;
}

const shadeJoined = {
__proto__: null,
joinShade
};

export { HAZE_PARS, SKY_PARS, createSky, installHaze, shadeJoined, shadeUniforms };
