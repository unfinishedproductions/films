// The neighborhoods in 1928: houses, streets, landmarks.
// Sections (search for the name): House parts | House styles | Neighborhood landmarks | Neighborhoods, all together

import { mapFile, textureFile, modelFile } from './files.js';
import { pavingMaterial, mountRails } from './city.js';
import { createVerges, createRutted, RUTS_TO, vergeMaterial, vergeMesh } from './roads.js';

/* ============ House parts =================================================================================================== */
// Geometry kit for real neighborhood buildings. Local or map feet: x east, y north, z up. No three.js needed here.
// Every surface is a quad or triangle that shows one named tile (a photo cut-out of known size in feet), repeated.
(function(root){
const T={list:[],by:{}};                                   // tiles: {n:name,w:feet,h:feet,l:layer}
function setTiles(list){T.list=list;T.by={};list.forEach((t,i)=>{T.by[t.n]={...t,l:i};});}
const tile=n=>{const t=T.by[n];if(t)return t;throw Error('No tile '+n)},has=n=>!!T.by[n];
const hex=c=>typeof c=='string'?[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255):c;
class Geo{
 constructor(){this.p=[];this.u=[];this.l=[];this.c=[];this.i=[];this.n=0;this.M=null;}
 // frame: put(x,y,z,yaw) makes later calls local. +x along the front (left to right seen from the street), +y into the lot, z up
 put(x,y,z,yaw){const c=Math.cos(yaw),s=Math.sin(yaw);this.M=(a)=>[x+a[0]*c-a[1]*s,y+a[0]*s+a[1]*c,z+a[2]];return this}
 world(){this.M=null;return this}
 v(a,u,v,l,c){const q=this.M?this.M(a):a;this.p.push(q[0],q[1],q[2]);this.u.push(u,v);this.l.push(l);this.c.push(c[0],c[1],c[2]);return this.n++}
 // corners: bottom-left, bottom-right, top-right, top-left as seen from outside. ru, rv: how many times the tile repeats
 quad(a,b,c,d,name,o={}){const t=tile(name),k=hex(o.c||[1,1,1]),u0=o.u||0,v0=o.v||0,L=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]),H=Math.hypot(d[0]-a[0],d[1]-a[1],d[2]-a[2]),ru=o.ru??L/t.w,rv=o.rv??H/t.h;
  const s=this.v(a,u0,v0,t.l,k);this.v(b,u0+ru,v0,t.l,k);this.v(c,u0+ru,v0+rv,t.l,k);this.v(d,u0,v0+rv,t.l,k);this.i.push(s,s+1,s+2,s,s+2,s+3);return this}
 tri(a,b,c,name,o={}){const t=tile(name),k=hex(o.c||[1,1,1]),L=Math.hypot(b[0]-a[0],b[1]-a[1])||1,m=((c[0]-a[0])*(b[0]-a[0])+(c[1]-a[1])*(b[1]-a[1]))/L,h=Math.hypot(c[0]-a[0]-(b[0]-a[0])*m/L,c[1]-a[1]-(b[1]-a[1])*m/L,c[2]-a[2]);
  const s=this.v(a,0,0,t.l,k);this.v(b,L/t.w,0,t.l,k);this.v(c,m/t.w,h/t.h,t.l,k);this.i.push(s,s+1,s+2);return this}
 // upright wall from p to q (x,y), z0 to z1. fit:true rounds the repeats so windows are never cut
 wall(p,q,z0,z1,name,o={}){const t=tile(name),L=Math.hypot(q[0]-p[0],q[1]-p[1]),ru=o.ru??(o.fit?Math.max(1,Math.round(L/t.w)):L/t.w),rv=o.rv??(o.fit?Math.max(1,Math.round((z1-z0)/t.h)):(z1-z0)/t.h);return this.quad([p[0],p[1],z0],[q[0],q[1],z0],[q[0],q[1],z1],[p[0],p[1],z1],name,{...o,ru,rv})}
 // box: x0<x1, y0<y1, z0<z1. sides, top: tile names (top:null leaves it open)
 box(x0,y0,z0,x1,y1,z1,sides,top=sides,o={}){const P=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];for(let i=0;i<4;i++)if(!o.skip||!o.skip.includes(i))this.wall(P[i],P[(i+1)%4],z0,z1,sides,o);if(top)this.flat(P,z1,top,o);return this}
 // level polygon (counter-clockwise, x,y pairs)
 flat(P,z,name,o={}){const t=tile(name),k=hex(o.c||[1,1,1]),s=this.n;P.forEach(p=>this.v([p[0],p[1],z],p[0]/t.w,p[1]/t.h,t.l,k));for(const[a,b,c]of earcut(P))this.i.push(s+a,s+b,s+c);return this}
 // walls round a polygon (counter-clockwise from above)
 ring(P,z0,z1,name,o={}){P.forEach((p,i)=>this.wall(p,P[(i+1)%P.length],z0,z1,name,o));return this}
 cyl(x,y,r0,r1,z0,z1,n,name,o={}){const a=(i,r)=>[x+r*Math.cos(i/n*2*Math.PI),y+r*Math.sin(i/n*2*Math.PI)];for(let i=0;i<n;i++){const A=a(i,r0),B=a(i+1,r0),C=a(i+1,r1),D=a(i,r1);if(r1<.02)this.tri([...A,z0],[...B,z0],[x,y,z1],name,o);else this.quad([...A,z0],[...B,z0],[...C,z1],[...D,z1],name,o);}if(o.cap)this.flat(Array.from({length:n},(_,i)=>a(i,r1)),z1,o.cap,o);return this}
 // projecting course (cornice, belt course) along p to q; the wall's outside is on the right-hand side walking p to q
 course(p,q,z0,z1,out,name,o={}){const L=Math.hypot(q[0]-p[0],q[1]-p[1])||1,ux=(q[0]-p[0])/L,uy=(q[1]-p[1])/L,nx=uy,ny=-ux,e0=o.e0??out,e1=o.e1??out,f=(u,v)=>[p[0]+ux*u+nx*v,p[1]+uy*u+ny*v],A=f(-e0,out),B=f(L+e1,out),a=f(0,0),b=f(L,0),zb=o.slope?z0-o.slope:z0;
  this.quad([...A,z0],[...B,z0],[...B,z1],[...A,z1],name,{...o,rv:1});this.quad([...a,zb],[...b,zb],[...B,z0],[...A,z0],o.under||name,{...o,rv:.3});this.quad([...A,z1],[...B,z1],[...b,z1],[...a,z1],o.top||name,{...o,rv:.3});
  this.quad([...a,zb],[...A,z0],[...A,z1],[...a,z1],name,{...o,ru:.2,rv:1});this.quad([...B,z0],[...b,zb],[...b,z1],[...B,z1],name,{...o,ru:.2,rv:1});return this}
 // pitched roofs over a box. axis 'y': the gable faces the street; 'x': the slope does. ov: overhang
 gable(x0,y0,x1,y1,z,h,axis,roof,end,o={}){const v=o.ov??1.3,dz=-v*h/((axis=='y'?x1-x0:y1-y0)/2);if(axis=='y'){const m=(x0+x1)/2;this.quad([x0-v,y1+v,z+dz],[x0-v,y0-v,z+dz],[m,y0-v,z+h],[m,y1+v,z+h],roof,o).quad([x1+v,y0-v,z+dz],[x1+v,y1+v,z+dz],[m,y1+v,z+h],[m,y0-v,z+h],roof,o);if(end)this.tri([x0,y0,z],[x1,y0,z],[m,y0,z+h],end,{c:o.ec}).tri([x1,y1,z],[x0,y1,z],[m,y1,z+h],end,{c:o.ec});}
  else {const m=(y0+y1)/2;this.quad([x0-v,y0-v,z+dz],[x1+v,y0-v,z+dz],[x1+v,m,z+h],[x0-v,m,z+h],roof,o).quad([x1+v,y1+v,z+dz],[x0-v,y1+v,z+dz],[x0-v,m,z+h],[x1+v,m,z+h],roof,o);if(end)this.tri([x1,y0,z],[x1,y1,z],[x1,m,z+h],end,{c:o.ec}).tri([x0,y1,z],[x0,y0,z],[x0,m,z+h],end,{c:o.ec});}return this}
 hip(x0,y0,x1,y1,z,h,roof,o={}){const v=o.ov??1.8;x0-=v;y0-=v;x1+=v;y1+=v;const w=x1-x0,d=y1-y0,r=Math.min(w,d)/2,A=d>=w?[(x0+x1)/2,y0+r]:[x0+r,(y0+y1)/2],B=d>=w?[(x0+x1)/2,y1-r]:[x1-r,(y0+y1)/2],Z=z+h,a=[x0,y0,z],b=[x1,y0,z],c=[x1,y1,z],e=[x0,y1,z],P=[...A,Z],Q=[...B,Z];
  if(d>=w)this.tri(a,b,P,roof,o).quad(b,c,Q,P,roof,o).tri(c,e,Q,roof,o).quad(e,a,P,Q,roof,o);else this.quad(a,b,Q,P,roof,o).tri(b,c,Q,roof,o).quad(c,e,P,Q,roof,o).tri(e,a,P,roof,o);return this}
}
function earcut(P){const n=P.length,I=[...Array(n).keys()],R=[],ar=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);let g=0;while(I.length>3&&g++<4000){let ok=0;for(let k=0;k<I.length;k++){const a=I[(k+I.length-1)%I.length],b=I[k],c=I[(k+1)%I.length];if(ar(P[a],P[b],P[c])<=1e-9)continue;let bad=0;for(const j of I)if(j!=a&&j!=b&&j!=c&&ar(P[a],P[b],P[j])>=0&&ar(P[b],P[c],P[j])>=0&&ar(P[c],P[a],P[j])>=0){bad=1;break}if(bad)continue;R.push([a,b,c]);I.splice(k,1);ok=1;break}if(!ok){I.splice(0,1);}}if(I.length==3)R.push(I);return R}
const LM={};                                               // landmark models: LM['name']=(g,K,rec)=>{...}
root.NBKit={Geo,setTiles,tile,has,T,LM,hex,earcut};
})(typeof window=='undefined'?globalThis:window);

/* ============ House styles ================================================================================================== */
// Turns one real building record into geometry. Outline, floors, year, homes and address are the city's; the surfaces are cut from
// photographs of buildings of the same kind and age nearby, chosen by record number, so a building always looks the same.
(function(root){
const K=root.NBKit,{Geo,tile,has,LM}=K;
const rng=s=>{let a=(s*2654435761)>>>0;return ()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}};
const pickw=(o,r)=>{let s=0;for(const k in o)s+=o[k];r*=s;for(const k in o)if((r-=o[k])<0)return k;return Object.keys(o)[0]};
const vars=n=>[n,n+'_b',n+'_c'].filter(has),one=(n,r)=>{const v=vars(n);return v[Math.floor(r*v.length)]};
const TINT={frame:['#fbf6e6','#f1ecdc','#e2d3a0','#a9b59a','#a3b0b8','#b98f72','#8a8f80','#d8c7b0','#a08c74','#fffaf0','#c9b06f'],shake:['#d9c6a6','#b99c78','#a08a6c','#8a7660','#8f9a86','#b7ac98'],tudor:['#ffffff','#efe6d2'],buff:['#ffffff','#f6e6c8','#e6d3b0','#d9cbb4','#fff2d8'],red:['#ffffff','#e6c8bc','#c9a298','#f2dccf','#b9958c'],brown:['#ffffff','#e2cdb8','#cdbba9','#f0dcc4','#b9a694'],grey:['#ffffff','#e4dfd2','#cbc6bb','#f3ecdb'],hotel:['#ffffff','#f0e2cc'],terra:['#ffffff','#f3ead6','#e4e4dc'],loft:['#ffffff','#dcc8b6','#e9d9c6']};
const SIDE=['#f0d2b4','#dcb795','#c9a388','#e6c3a2','#b79480','#d3b59c','#e8cdb0'];   // Chicago common brick, clean to sooty
// shares of materials by part of town, from the notes; ordinary houses have no recorded material, so this is the guess
const Z={lva:{red:40,grey:12,buff:13,brown:5,frame:22,shake:8},lvb:{red:38,grey:27,buff:18,brown:7,frame:7,shake:3},lvc:{red:25,grey:20,buff:30,brown:23,frame:1,tudor:1},lvd:{red:22,grey:22,buff:33,brown:22,tudor:4,shake:2},ev:{frame:42,shake:14,tudor:18,red:14,buff:8,grey:4},bw:{brown:45,buff:28,red:22,frame:5},hpk:{red:30,buff:15,brown:5,grey:10,frame:10,shake:15,tudor:15},hpw:{red:40,grey:25,frame:25,buff:10},hpf:{red:28,buff:30,brown:27,grey:15},hpp:{red:45,brown:15,buff:15,tudor:10,frame:10,grey:5},hph:{frame:40,red:30,shake:10,buff:10,brown:10}};
const byYear=(s,y,house)=>{const o={};for(const k in s){let v=s[k];if(k=='brown')v*=y>=1916?3:y>=1910?1.3:.1;if(k=='buff')v*=y>=1908?1.5:y<1895?.25:.8;if(k=='grey')v*=y>=1914?.25:y<1888?.5:1.3;if(k=='red')v*=y>=1916?.5:1.1;if(k=='tudor')v*=y>=1905&&house?1.5:0;if((k=='frame'||k=='shake')&&!house)v*=.25;if(k=='frame'&&y<1895)v*=1.6;o[k]=v;}return o};
function kind(b,r){ // style shares: see landmarks/*_notes.md
 const side=b.cls>3,ar=b.w*b.d,y=b.yr,q=r();
 if(b.st>=6)return {t:'hotel',f:'hotel'};
 if(!side&&b.st<=4&&!(b.un>2&&b.un<=8&&q<.45&&b.st>2)&&b.bk<4){if(ar>5200&&b.st<=2)return {t:'loft',f:q<.45?'loft':'terra'};return {t:'shop',f:b.st==1?(q<.6?'terra':'loft'):pickw(y<1905?{red:5,grey:2,buff:2}:y<1916?{buff:5,red:4,grey:1,terra:1}:{brown:5,buff:3,terra:3},q)}}
 if(b.un<=2&&b.st<=2&&b.w<46&&!(b.un==2&&y>=1908&&q<.72)){if(b.st==1)return {t:'bung',f:y>1910?(q<.7?'brown':'buff'):'frame'};if(b.z){const f=pickw(byYear(Z[b.z],y,1),r());return {t:f=='grey'||b.un==2&&f!='frame'&&f!='shake'&&f!='tudor'?'flat':'house',f}}if(b.un==2&&q<.45)return {t:'flat',f:pickw(y<1900?{grey:4,red:5,buff:1}:{buff:4,red:4,grey:3},q/.45)};return {t:'house',f:pickw(y<1903?{frame:7,shake:3,red:1.5,grey:.6}:{frame:5,shake:2,tudor:1.6,buff:1.6,brown:1.2,red:.8},(q-(b.un==2?.45:0))/(b.un==2?.55:1))}}
 if(b.st==1)return {t:'loft',f:'loft'};
 if(b.z)return {t:'flat',f:pickw(byYear(Z[b.z],y,0),r())};
 return {t:'flat',f:pickw(y<1902?{grey:5,red:5,buff:2}:y<1916?{buff:5,red:4,grey:2.2,brown:1}:{brown:6,buff:4,red:2},q)}}
const CT=['stone','copper'],CC=['#7d8a72','#5e564a','#8f8672','#6a5a4c','#a89f88','#56604f','#4c4640'];   // painted sheet-metal cornices; only a few are bare copper
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
function inside(P,x,y){let r=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const[a,b]=P[i],[c,d]=P[j];if((b>y)!=(d>y)&&x<(c-a)*(y-b)/(d-b)+a)r=!r;}return r}
function build(g,b,z,lo){
 const r=rng(b.id),P=[];for(let i=0;i<b.p.length;i+=2)P.push([b.p[i],b.p[i+1]]);
 let ar=0;P.forEach((p,i)=>{const q=P[(i+1)%P.length];ar+=p[0]*q[1]-q[0]*p[1];});if(ar<0)P.reverse();
 const n=b.n,yaw=Math.atan2(n[0],-n[1]);                       // x axis along the front, y axis into the lot
 if(b.lm&&LM[b.lm]){g.put(b.f[0],b.f[1],z,yaw);try{LM[b.lm](g,K,b,lo||0);}catch(e){console.error(b.lm,e.message);}g.world();return}
 const S=kind(b,r),f=S.f,T=TINT[f],c=T[Math.floor(r()*T.length)],ux=[-n[1],n[0]];
 // work in the building's own frame
 const c0=b.f,L=P.map(p=>{const a=[p[0]-c0[0],p[1]-c0[1]];return [dot(a,ux),-dot(a,n)]});g.put(c0[0],c0[1],z,yaw);
 let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;for(const p of L){x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);y0=Math.min(y0,p[1]);y1=Math.max(y1,p[1]);}
 const w=x1-x0,d=y1-y0,N=k=>one(f+'_'+k,r()),win=N('win'),win2=N('win2'),bay=N('bay'),plain=has(f+'_plain')?f+'_plain':'common',gnd=N('gnd'),door=N('door'),cor=N('cor');
 const shop=S.t=='shop'||(S.t=='loft'&&f=='terra'),house=S.t=='house'||S.t=='bung',fh=house?9.4:S.t=='hotel'?10.2:10.4,sh='shop'+(1+Math.floor(r()*6));
 let hg=shop?tile(sh).h:tile(gnd).h;if(house)hg=Math.min(hg,12.4);const par=house?0:b.st==1?2.6:3.4,top=hg+(b.st-1)*fh+par,big=w>66&&d>66;
 if(lo==2)return far(g,b,S,L,{x0,x1,y0,y1,w,d,top,house,fh,c,win,plain});
 const cside=b.cor?(dot(ux,b.n[0]==0&&0?[1,0]:along(b))*b.cor>0?1:-1):0;
 const o={c},E=L.map((p,i)=>{const q=L[(i+1)%L.length],l=Math.hypot(q[0]-p[0],q[1]-p[1])||1e-6,nx=(q[1]-p[1])/l,ny=-(q[0]-p[0])/l,mx=(p[0]+q[0])/2,my=(p[1]+q[1])/2;
  let k=ny<-.35&&(my<y0+d*.45||big)?'F':cside&&nx*cside>.8&&(cside>0?mx>x0+w*.55:mx<x0+w*.45)?'C':ny>.75?'R':'S';
  if(k=='S'&&big&&Math.abs(nx)>.6&&my<y1-22){let hit=0;for(const t of [14,24,38])if(inside(L,mx+nx*t,my+ny*t))hit=1;if(hit)k='F';}
  return {p,q,l,nx,ny,k,my}});
 let D=null;for(const e of E)if(e.k=='F'&&e.ny<-.8&&e.l>9&&(!D||e.l-(e.my-y0)*.12>D.l-(D.my-y0)*.12))D=e;
 const wallw=(e,a,bb,z0,z1,t,rv)=>{const at=u=>[e.p[0]+(e.q[0]-e.p[0])*u/e.l,e.p[1]+(e.q[1]-e.p[1])*u/e.l];g.wall(at(a),at(bb),z0,z1,t,{c,ru:Math.max(1,Math.round((bb-a)/tile(t).w)),rv:rv||1});};
 const zt=top-(house?0:Math.min(tile(cor).h,par+.6));
 for(const e of E){
  if(e.k=='F'||e.k=='C'){const small=e.l<3,narrow=e.l<6.4;
   if(small||(e.k=='C'&&e.l<7)){g.wall(e.p,e.q,-3,top,plain,o);continue}
   // ground floor
   if(shop&&(e.ny<-.5||e.k=='C')&&!narrow){const C=e.k=='C',sl=C?Math.min(22,e.l):e.l,tw=tile(sh).w;
     if(C){const near=e.p[1]<e.q[1];const a=near?0:e.l-sl,bb=near?sl:e.l;wallw(e,a,bb,0,hg,sh);const a2=near?sl:0,b2=near?e.l:e.l-sl;if(b2-a2>4)wallw(e,a2,b2,0,hg,b2-a2>8?gnd:plain);}
     else {const m=Math.max(1,Math.round(e.l/tw));if(m==1)wallw(e,0,e.l,0,hg,sh);else for(let i=0;i<m;i++)wallw(e,e.l*i/m,e.l*(i+1)/m,0,hg,'shop'+(1+((b.id+i*5)%6)));}}
   else if(narrow)g.wall(e.p,e.q,0,hg,bay,{c,ru:1,rv:hg/tile(bay).h});
   else if(e==D){const dw=Math.min(tile(door).w,e.l*.62),wide=e.l>dw+30,s=wide?(e.l-dw)/2:r()<.5?.0:e.l-dw;
     if(s>1)wallw(e,0,s,0,hg,s>5?gnd:plain);wallw(e,s,s+dw,0,hg,door);if(e.l-s-dw>1)wallw(e,s+dw,e.l,0,hg,e.l-s-dw>5?gnd:plain);
     if(!lo&&!house){const t=(s+dw/2)/e.l,cx=e.p[0]+(e.q[0]-e.p[0])*t,cy=e.p[1]+(e.q[1]-e.p[1])*t;for(let i=0;i<3;i++)g.box(cx-3.6,cy-3.4+i*1.1,-1,cx+3.6,cy,.75*(i+1),'stone','stone',{skip:[2]});}}
   else wallw(e,0,e.l,0,hg,gnd);
   // upper floors
   if(b.st>1){const z1=house?top:zt,m=b.st-1;if(narrow)g.wall(e.p,e.q,hg,z1,bay,{c,ru:1,rv:m});
    else {const t=e.l>10.5&&e.l<17?win2:e.k=='C'&&e.l>30?win:e.l>=17&&e.l<34&&(b.id&1)?win2:win;
     if(house&&f!='buff'&&f!='brown'&&e.l>17&&e.l<34){const a=e.l/3;wallw(e,0,a,hg,z1,win,m);wallw(e,a,2*a,hg,z1,plain,m*1.6);wallw(e,2*a,e.l,hg,z1,win,m);}else wallw(e,0,e.l,hg,z1,t,m);}}
   if(!house){g.wall(e.p,e.q,zt,top,cor,{c,rv:1});if(!lo&&(e.l>5||f!='brown'))g.course(e.p,e.q,top-1.1,top-.1,b.yr<1914?1.7:.6,CT[b.id%9==0?1:0],{e0:0,e1:0,slope:b.yr<1914?.9:0,c:b.yr>=1914?'#e8dfcb':b.id%9==0?'#a8b0a0':f=='grey'?'#d8d2c4':CC[(b.id>>3)%CC.length]});if(!lo&&f=='brown'&&e.l>8)g.course(e.p,e.q,hg-.7,hg,.25,'stone',{e0:0,e1:0});}
   }
  else {const t=house||f=='frame'?plain:'common',tw=house?win:'commonwin',k=t=='common'?SIDE[(b.id>>2)%SIDE.length]:c,wd=e.l>15,m=wd?Math.max(1,Math.floor(e.l/(e.k=='R'?11:17))):0;
   const h1=b.st*fh+(house?2.6:2.4),z1=house?top:Math.max(top-1,h1);
   if(!wd||lo&&!house){g.wall(e.p,e.q,-3,z1,!wd?t:tw,{c:k,...(wd?{ru:m,rv:Math.round(z1/fh)}:{})});}
   else { // a window here and there between blank stretches, as on real side walls
    const s=e.l/m,at=u=>[e.p[0]+(e.q[0]-e.p[0])*u/e.l,e.p[1]+(e.q[1]-e.p[1])*u/e.l],ww=Math.min(tile(tw).w,s);g.wall(e.p,e.q,-3,2.2,t,{c:k});for(let i=0;i<m;i++){const a=i*s,q=a+(s-ww)*((b.id>>i&1)?.75:.25);if(q-a>.4)g.wall(at(a),at(q),2.2,2.2+b.st*fh,t,{c:k});g.wall(at(q),at(q+ww),2.2,2.2+b.st*fh,tw,{c:k,ru:1,rv:b.st});if(a+s-q-ww>.4)g.wall(at(q+ww),at(a+s),2.2,2.2+b.st*fh,t,{c:k});}g.wall(e.p,e.q,2.2+b.st*fh,z1,t,{c:k});}}
 }
 const rt=['#ffffff','#c9b8a8','#a8b0a2','#b59c8c','#9ba3ad'][b.id%5];
 if(house){ // roof over the main body: gable to the street for the older narrow frame houses, hipped for foursquares and bungalows
  const inn=(a,q)=>a+(q-a)*.02,gab=S.t!='bung'&&(b.yr<1906?b.id%4!=0:b.id%3==0)&&f!='buff'&&f!='brown',rise=S.t=='bung'?w*.26:gab?w*.46:w*.3;g.flat(L,top-.05,'tar');
  if(gab){g.gable(inn(x0,x1),y0+.4,inn(x1,x0),y1-.4,top,rise,'y','shingler',plain,{c:rt,ec:c,ov:1.5});if(!lo){const m=(x0+x1)/2;g.wall([m-3.4,y0+.3],[m+3.4,y0+.3],top+1.2,top+Math.min(9,rise*.72),win,{c,ru:1,rv:1});}}
  else {g.hip(x0,y0,x1,y1,top,rise,'shingler',{c:rt});if(!lo){const m=(x0+x1)/2,q=Math.min(3.8,w*.17),yy=y0+w*.16,zz=top+rise*.12;g.box(m-q,yy,zz,m+q,yy+9,zz+4.6,plain,null,{c,skip:[2]}).wall([m-q+.4,yy-.06],[m+q-.4,yy-.06],zz+.5,zz+4.4,win,{c,ru:1,rv:.9}).hip(m-q,yy,m+q,yy+10,zz+4.6,2.6,'shingler',{c:rt,ov:.9});}}
  g.box(x0+w*.68,y0+d*.5,top,x0+w*.68+2.6,y0+d*.5+2.2,top+rise+3.4,'common','tar',{c:'#c08a78'});
  if(b.bk>=6.5&&!lo){ // front porch where the lot leaves room for one
   const pw=(b.id%3?w*.94:w*.56)/2,m=b.id%3?(x0+x1)/2:x0+pw+w*.03,dp=Math.min(7.2,b.bk-.6),z0=2.7,z1=10.6,pc=f=='frame'||f=='shake'?'#f2ecdc':'#ddd3bd';
   g.box(m-pw,y0-dp,0,m+pw,y0,z0,f=='frame'||f=='shake'?'wood':'rough','wood',{skip:[2],c:'#d8d2c4'});const np=pw>8?4:2;for(let i=0;i<np;i++){const x=m-pw+.6+(2*pw-1.2)*i/(np-1);g.box(x-.35,y0-dp+.2,z0,x+.35,y0-dp+.9,z1,'stone',null,{c:pc});}
   g.quad([m-pw-.8,y0-dp-.8,z1],[m+pw+.8,y0-dp-.8,z1],[m+pw+.8,y0,z1+2.7],[m-pw-.8,y0,z1+2.7],'shingler',{c:rt}).box(m-pw,y0-dp+.1,z1-1,m+pw,y0-dp+.6,z1,'stone',null,{c:pc});
   g.quad([m-pw+.6,y0-dp+.5,z0],[m+pw-.6,y0-dp+.5,z0],[m+pw-.6,y0-dp+.5,z0+2.5],[m-pw+.6,y0-dp+.5,z0+2.5],'rail',{c:pc,rv:1});
   const sx=m+pw*.5;for(let i=0;i<4;i++)g.box(sx-2.2,y0-dp-1-i*.85,-.5,sx+2.2,y0-dp-i*.85,z0-.55*(i+1),'wood','wood',{skip:[2]});}
 }else {
  g.flat(L,top-2.4,b.id%2?'tar':'gravel');
  if(!lo){const q=(x,y,h)=>inside(L,x,y)&&inside(L,x+3,y+2.4)&&g.box(x,y,top-2.4,x+3,y+2.4,top+h,'common','tar',{c:'#e0c4b4'});q(x0+1.2,y0+d*(.3+r()*.15),3.5);q(x1-4.4,y0+d*(.62+r()*.15),4.4);if(b.st>=3&&w>24&&inside(L,(x0+x1)/2-4,y0+d*.7)&&inside(L,(x0+x1)/2+4,y0+d*.7+8))g.box((x0+x1)/2-4,y0+d*.7,top-2.4,(x0+x1)/2+4,y0+d*.7+8,top+5,'common','tar');}
  if(shop&&!lo&&D&&r()<.62){const aw=r()<.5?'awnA':'awnB',k=['#ffffff','#7f9a7c','#a8695c','#c9b98c'][Math.floor(r()*4)],a=1.2,m=Math.max(1,Math.round(D.l/22));for(let i=0;i<m;i++){if(m>1&&r()<.35)continue;const s0=D.l*i/m+a,s1=D.l*(i+1)/m-a,Y=D.p[1],X=D.p[0];g.quad([X+s0,Y-5,7.6],[X+s1,Y-5,7.6],[X+s1,Y,10.8],[X+s0,Y,10.8],aw,{c:k,rv:1});}}
  // grey wooden back porches and stairs
  let R=null;for(const e of E)if(e.k=='R'&&e.l>12&&(!R||e.l>R.l))R=e;
  if(!lo&&R&&(S.t=='flat'||S.t=='shop')&&b.st>=2&&b.st<=4)porches(g,R,b.st,fh,hg,b.id);}
 g.world();}
// a building seen from far away: its outline (or its box, when the outline is fiddly), one window picture per floor, and the right roof
function far(g,b,S,L,q){const{x0,x1,y0,y1,w,top,house,fh,c,win}=q,P=L.length>7?[[x0,y0],[x1,y0],[x1,y1],[x0,y1]]:L,k=SIDE[(b.id>>2)%SIDE.length],n=Math.max(1,b.st);
 P.forEach((p,i)=>{const e=P[(i+1)%P.length],l=Math.hypot(e[0]-p[0],e[1]-p[1]);if(l<1)return;const front=(e[0]-p[0])/l>.5&&p[1]<y0+q.d*.45,t=front||house?win:'commonwin';g.wall(p,e,-3,top,t,{c:front||house?c:k,ru:Math.max(1,Math.round(l/(front?tile(t).w:15))),rv:n});});
 const rt=['#ffffff','#c9b8a8','#a8b0a2','#b59c8c','#9ba3ad'][b.id%5];
 if(house){if(S.t!='bung'&&(b.yr<1906?b.id%4!=0:b.id%3==0)&&S.f!='buff'&&S.f!='brown')g.gable(x0,y0+.4,x1,y1-.4,top,w*.46,'y','shingler',q.plain,{c:rt,ec:c,ov:.5});else g.hip(x0,y0,x1,y1,top,w*(S.t=='bung'?.26:.3),'shingler',{c:rt});}else g.flat(P,top-.3,b.id%2?'tar':'gravel');g.world();}
const along=b=>{const n=b.n;return Math.abs(n[0])>Math.abs(n[1])?[0,1]:[1,0]};
function porches(g,e,st,fh,hg,id){const cnt=e.l>58?2:1,W=Math.min(20,e.l-2);for(let k=0;k<cnt;k++){const cx=cnt==1?(id%2?W/2+1:e.l-W/2-1):e.l*(k?.75:.25),X=e.p[0]-cx,Y=Math.max(e.p[1],e.q[1]),x0=X-W/2,x1=X+W/2,D=6.2,G='#c8c4ba';
 for(let s=1;s<=st;s++){const z=3+(s-1)*fh;g.box(x0,Y,z-.5,x1,Y+D,z,'wood','wood',{c:G,skip:[0]});g.quad([x1,Y+D,z],[x0,Y+D,z],[x0,Y+D,z+3],[x1,Y+D,z+3],'rail',{c:G,rv:1});g.quad([x0,Y+D,z],[x0,Y,z],[x0,Y,z+3],[x0,Y+D,z+3],'rail',{c:G,rv:1});
  const up=s%2,a=up?x0+3:x1-3,b=up?x1-3:x0+3,z0=s==1?0:z-fh,ys=Y+D+.2;g.quad([Math.min(a,b),ys,a<b?z0:z],[Math.max(a,b),ys,a<b?z:z0],[Math.max(a,b),ys+3.2,a<b?z:z0],[Math.min(a,b),ys+3.2,a<b?z0:z],'steps',{c:G,rv:1});g.quad([Math.max(a,b),ys+3.2,a<b?z:z0],[Math.min(a,b),ys+3.2,a<b?z0:z],[Math.min(a,b),ys+3.2,(a<b?z0:z)+3],[Math.max(a,b),ys+3.2,(a<b?z:z0)+3],'rail',{c:G,rv:1});}
 const zt=3+(st-1)*fh+8;for(const x of [x0,X,x1])g.box(x-.3,Y+D-.5,0,x+.3,Y+D+.1,zt,'wood',null,{c:G});g.quad([x1+.5,Y+D+.8,zt],[x0-.5,Y+D+.8,zt],[x0-.5,Y,zt+1],[x1+.5,Y,zt+1],'tar');}}
K.build=build;K.kind=(b)=>kind(b,rng(b.id));
})(typeof window=='undefined'?globalThis:window);

/* ============ Neighborhood landmarks ======================================================================================== */
// Buildings of Lincoln Park and the lake front, each made after its own photographs. Feet, seen from the street:
// x runs along the front from left to right (0 = middle), y goes back into the lot, z is up from the pavement. lo: 0 near, 1 plain, 2 far.
const { LM } = window.NBKit, INFO = window.NBKit.INFO = {};
/** a round limb through the points P with the radii R: for bronze figures. The bronze was new and still brown in 1928 */
const tube = (g, P, R, n = 8, name = 'conc', o = { c: '#a07b4e' }) => { if (n > 9) { const Q = [], S = [], C = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3), at = (L, i) => L[Math.min(L.length - 1, Math.max(0, i))]; for (let i = 0; i + 1 < P.length; i++) for (let k = 0; k < 3; k++) { const f = (L, j) => { const v = q => j < 0 ? at(L, q) : at(L, q)[j]; return C(v(i - 1), v(i), v(i + 1), v(i + 2), k / 3); }; Q.push([0, 1, 2].map(j => f(P, j))); S.push(Math.max(.02, f(R, -1))); } Q.push(P[P.length - 1]); S.push(R[R.length - 1]); P = Q; R = S; }
  const rings = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, t = d.map(v => v / l), up = Math.abs(t[2]) > .9 ? [1, 0, 0] : [0, 0, 1], u = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]], m = Math.hypot(...u), s = u.map(v => v / m), w = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]];
    return Array.from({ length: n }, (_, k) => { const e = k / n * 2 * Math.PI, c = Math.cos(e) * R[i], q = Math.sin(e) * R[i]; return [p[0] + s[0] * c + w[0] * q, p[1] + s[1] * c + w[1] * q, p[2] + s[2] * c + w[2] * q]; }); });
  for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < n; j++) g.quad(rings[i][j], rings[i][(j + 1) % n], rings[i + 1][(j + 1) % n], rings[i + 1][j], name, { ...o, ru: 0.1, rv: 0.1 }); for (const [r, p] of [[rings[0], P[0]], [rings[rings.length - 1], P[P.length - 1]]]) for (let j = 0; j < n; j++) g.tri(r[j], r[(j + 1) % n], p, name, o); };
const mirror = f => { f(-1); f(1); };

/* Belmont Hotel, 1923. Fronts cut from the photograph by R. W. Trowbridge (Chicago History Museum, ICHi-080046) */
LM['Belmont Hotel'] = (g, K, b, lo) => {
  const W = b.w / 2, w = 52, D = b.d, C = D - 52, base = 26, belt = base + 77, top = belt + 28, stone = { c: '#e9e2d2' };
  // a brick wall with whole window bays and the quoined strips at its ends
  const face = (p, q, z0 = 0) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(2, Math.floor((L - 5) / 11.1)), e = (L - n * 11.1) / 2, at = u => [p[0] + (q[0] - p[0]) * u / L, p[1] + (q[1] - p[1]) * u / L];
    if (!z0) { g.wall(p, q, -3, base / 2, 'hotel_gnd', { fit: true, rv: 1, c: stone.c }); g.wall(p, q, base / 2, base, 'hotel_win', { ru: n, rv: 1, c: stone.c }); }
    g.wall(at(e), at(L - e), base, belt, 'bel_win', { ru: n / 2, rv: 4 }); g.wall(at(e), at(L - e), belt, top, 'bel_top', { ru: n / 2, rv: 1 });
    for (const [a, c] of [[0, e], [L - e, L]]) { g.wall(at(a), at(c), base, belt, 'bel_edge', { ru: 1, rv: 4 }); g.wall(at(a), at(c), belt, top, 'bel_tend', { ru: 1, rv: 1 }); }
    if (lo < 2) { g.course(p, q, top - 2, top + 0.6, 2.6, 'stone', { slope: 1.2, ...stone }); if (!z0) g.course(p, q, base - 1.6, base, 0.9, 'stone', stone); if (!lo) g.course(p, q, belt - 0.5, belt + 0.5, 0.45, 'stone', stone); }
    if (!lo) for (let u = 3; u < L; u += 5.5) { const a = at(u), k = 1.6, nx = (q[1] - p[1]) / L, ny = -(q[0] - p[0]) / L, x = a[0] + nx * k, y = a[1] + ny * k; g.cyl(x, y, 0.75, 0.02, top + 0.6, top + 2.4, 4, 'copper', { c: '#7a7264' }); } };
  const P = [[-W, 0], [-W + w, 0], [-W + w, C], [W - w, C], [W - w, 0], [W, 0], [W, D], [-W, D]];
  P.forEach((p, i) => face(p, P[(i + 1) % 8])); g.flat(P, top - 1.5, 'tar');
  // the low entrance hall across the court, with its arch and balustrade
  const x = W - w; g.box(-x, 3, -3, x, C, 17, 'hotel_gnd', 'gravel', { skip: [1, 2, 3], c: stone.c }); g.course([-x, 3], [x, 3], 15.4, 17, 1.2, 'stone', stone); g.wall([-x, 3.2], [x, 3.2], 17, 20, 'rail', { rv: 1, c: '#d8d2c4' });
  if (lo < 2) { g.box(-9, -1, -1, 9, 3, 19.5, 'stone', 'stone', { skip: [2], ...stone }); g.wall([-5.5, -1.1], [5.5, -1.1], 0, 14, 'hotel_door', { ru: 1, rv: 1 }); }
  // housing for tanks and lifts over the link, and a balustrade with urns in front
  g.box(-14, D - 34, top - 2, 14, D - 12, top + 12, 'bel_brick', 'tar'); if (lo < 2) { g.wall([-x + 1, C + 1], [x - 1, C + 1], top + 0.6, top + 3.6, 'rail', { rv: 1, c: '#d8d2c4' }); for (let i = 0; i < 4; i++) { const u = -x + 3 + i * (2 * x - 6) / 3; g.box(u - 1, C + 0.2, top, u + 1, C + 2.2, top + 4, 'stone', 'stone', stone); g.cyl(u, C + 1.2, 0.5, 1.1, top + 4, top + 6.6, 6, 'stone', { cap: 'stone', ...stone }); } }
};
INFO['Belmont Hotel'] = 'Built 1923 to plans by Fugard and Knapp. Its walls and rich top floors are cut from a photograph of the 1920s, the shape is checked with an Army air photograph of about 1926. The court is narrower and the wings are shorter than the real ones, because the blocks are shortened here.';

/* Elks National Memorial, dedicated July 1926. Surfaces cut from a photograph by Marilyn Engwall (CC BY-SA 4.0) */
LM['Elks National Memorial'] = (g, K, b, lo) => {
  const R = 52, cy = R + 14, s = { c: '#f4ecdc' }, N = lo > 1 ? 16 : lo ? 24 : 48, W = b.w / 2, a = (i, r, n = N) => { const t = i / n * 2 * Math.PI - Math.PI / 2; return [r * Math.cos(t), cy + r * Math.sin(t)]; };
  // everything that belongs to the round hall is set out by its bearing from the middle (degrees, 0 = the door), so each stone turns with the wall
  const D = Math.PI / 180, at = (t, r, z, side = 0) => [r * Math.sin(t * D) + side * Math.cos(t * D), cy - r * Math.cos(t * D) + side * Math.sin(t * D), z], lime = { c: s.c, u: .38, v: .14, ru: .14, rv: .1 };
  const plain = (p, q, c, d, o) => g.quad(p, q, c, d, 'elk_col', { ...lime, ...o });
  /** a squared stone from radius r0 to r1, half as wide as w, turned to its bearing */ const block = (t, r0, r1, w, z0, z1, o) => { const P = (z, r, e) => at(t, r, z, e * w); plain(P(z0, r1, -1), P(z0, r1, 1), P(z1, r1, 1), P(z1, r1, -1), o); plain(P(z0, r0, 1), P(z0, r0, -1), P(z1, r0, -1), P(z1, r0, 1), o); for (const e of [-1, 1]) plain(P(z0, r1, e), P(z0, r0, e), P(z1, r0, e), P(z1, r1, e), o); for (const z of [z0, z1]) plain(P(z, r1, -1), P(z, r1, 1), P(z, r0, 1), P(z, r0, -1), o); };
  const gaps = lo ? [] : [47, 0, 3, 4, 5, 6, 41, 42, 43, 44];      // pieces of the wall that hold the door and the windows of the ground floor
  const drum = (r, z0, z1, name, o = {}) => { const t = K.tile(name), reps = Math.max(1, Math.round(2 * Math.PI * r / t.w)); for (let i = 0; i < N; i++) { if (o.gaps?.includes(i)) continue; g.wall(a(i, r), a(i + 1, r), z0, z1, name, { ru: reps / N, u: reps * i / N, rv: o.rv ?? 1, c: o.c || s.c }); } };
  const ledge = (r0, r1, z, z1 = z) => { for (let i = 0; i < N; i++) { const p = a(i, r0), q = a(i + 1, r0), c = a(i + 1, r1), d = a(i, r1); plain([...p, z], [...q, z], [...c, z1], [...d, z1]); } }, band = (r, z0, z1) => { for (let i = 0; i < N; i++) plain([...a(i, r), z0], [...a(i + 1, r), z0], [...a(i + 1, r), z1], [...a(i, r), z1]); };
  drum(R, -4, 19, 'elk_ashlar', { rv: 2, gaps }); drum(R, 19, 24.5, 'elk_frieze', { gaps: lo ? [] : [47, 0] }); band(R + 1.2, 24.5, 26); ledge(R, R + 1.2, 24.5); ledge(R + 1.2, 51.6, 26); band(51.6, 26, 27.2); ledge(51.6, 40, 27.2);
  // the wall behind the columns: smooth stone all round, carved panels and a band of coins above, one tall window in every second bay, the first above the door
  const rin = 41, bay = (i, u0, u1, z0, z1, name, o) => g.quad(at(i * 15 + 7.5 + u0, rin, z0), at(i * 15 + 7.5 + u1, rin, z0), at(i * 15 + 7.5 + u1, rin, z1), at(i * 15 + 7.5 + u0, rin, z1), name, o);
  for (let i = 0; i < 24; i++) { 
    for (const [u, e, q] of [[-7.5, 0, 0], [0, 7.5, 1]]) { bay(i + .5, u, e, 44.5, 58.5, 'elk_win', { c: s.c, u: q ? .98 : .34, ru: q ? -.64 : .64, v: .615, rv: .38 }); if (!(i % 2)) bay(i + .5, u, e, 27.2, 44.5, 'elk_col', lime); }
    if (i % 2) { const W = 3.9; for (const [u, e] of [[-7.5, -W], [W, 7.5]]) bay(i + .5, u, e, 27.2, 44.5, 'elk_col', lime); const t = i * 15 + 15, p = (e, r, z) => at(t + e, r, z); plain(p(-W, rin, 43.8), p(W, rin, 43.8), p(W, rin, 44.5), p(-W, rin, 44.5)); if (lo) { g.quad(p(-W, rin, 27.2), p(W, rin, 27.2), p(W, rin, 43.8), p(-W, rin, 43.8), 'elk_win', { u: .05, ru: .5, v: .03, rv: .5 }); continue; } g.quad(p(-W, rin - 1, 27.2), p(W, rin - 1, 27.2), p(W, rin - 1, 43.8), p(-W, rin - 1, 43.8), 'elk_win', { u: .05, ru: .5, v: .03, rv: .5 }); for (const e of [-W, W]) plain(p(e, rin, 27.2), p(e, rin - 1, 27.2), p(e, rin - 1, 43.8), p(e, rin, 43.8)); plain(p(-W, rin, 43.8), p(W, rin, 43.8), p(W, rin - 1, 43.8), p(-W, rin - 1, 43.8)); for (const e of [-1, 1]) { block(t + e * (W + .9), rin - .1, rin + .3, 1.28, 27.2, 45.1); block(t + e * W / 2, rin - .1, rin + .3, 2.8, 43.8, 45.1); } } }
  // the columns: square plate, swelling foot, smooth shaft, ring, cup and square plate again. Both plates turn with the ring of stone above and end flush under its edge (three photographs)
  const RC = 48.6, FACE = 50.9, n = lo > 1 ? 5 : lo ? 8 : 22, turn = [[27.7, 2.72], [28.25, 2.74], [28.55, 2.42], [29.2, 2.2], [40, 2.12], [55.6, 1.8], [55.65, 1.98], [55.95, 1.98], [56, 1.82], [56.8, 1.86], [57.75, 2.4]], line = lo ? [turn[3], turn[5]] : turn, wave = v => Math.abs(2 * v - 1);
  for (let i = 0; i < 24; i++) { const t = (i + .5) * 15, [x, y] = at(t, RC, 0); if (lo) line[0] = [27.2, 2.2], line[1] = [58.5, 1.8]; else { block(t, RC - (FACE - RC) - .45, FACE + .45, 2.85, 27.2, 27.7); block(t, RC - (FACE - RC), FACE, 2.4, 57.75, 58.5); block(t, rin - .2, RC - 1.6, 1.25, 57.2, 58.5); }
    for (let k = 0; k + 1 < line.length; k++) { const [z0, r0] = line[k], [z1, r1] = line[k + 1], shaft = z1 - z0 > 5; for (let q = 0; q < n; q++) { const A = q / n * 2 * Math.PI, B = (q + 1) / n * 2 * Math.PI, u = .3 + .36 * wave(q / n), e = .3 + .36 * wave((q + 1) / n), p = (f, r, z) => [x + r * Math.cos(f), y + r * Math.sin(f), z]; g.quad(p(A, r0, z0), p(B, r0, z0), p(B, r1, z1), p(A, r1, z1), 'elk_col', { c: s.c, u, ru: e - u, v: shaft ? .06 : .16, rv: shaft ? .8 * (z1 - z0) / 26 : .04 }); } } }
  ledge(rin, 51, 58.5); drum(51, 58.5, 65.2, 'elk_ent'); ledge(51, 54, 65.2, 65.8); band(54, 65.8, 66.8);
  // attic, drum, heavy moulding and dome: radii and heights measured in the photograph with its solved camera (off by 4 pixels at most)
  ledge(54, 50.5, 66.8); band(50.5, 66.8, 71.2); ledge(50.5, 39.5, 71.2); band(39.5, 71.2, lo ? 79 : 78); if (!lo) { ledge(39.5, 41.4, 78, 78.3); band(41.4, 78.3, 79); } ledge(lo ? 39.5 : 41.4, 42.2, 79); band(42.2, 79, 80); ledge(42.2, 40.2, 80, 80.4);
  const m = lo > 1 ? 3 : lo ? 4 : 8, A0 = Math.asin(5.3 / 23.8), dome = k => { const A = A0 + k / m * (Math.PI / 2 - A0); return [41.2 * Math.cos(A), 75.1 + 23.8 * Math.sin(A)]; }; for (let k = 0; k < m; k++) { const [r0, z0] = dome(k), [r1, z1] = dome(k + 1); for (let i = 0; i < N; i++) { const p = a(i, r0), q = a(i + 1, r0), c = a(i + 1, r1), d = a(i, r1); if (k === m - 1) g.tri([...p, z0], [...q, z0], [0, cy, 98.9], 'stone', s); else g.quad([...p, z0], [...q, z0], [...c, z1], [...d, z1], 'stone', { ru: Math.max(1, Math.round(2 * Math.PI * 40 / 9 / N)) * 0.5, rv: .5, c: '#e6dcc6' }); } }
  /** an opening cut into the round wall: t bearing, h half the wall piece it sits in (degrees), w half its width in feet, from z0 up to z1, deep; round = a half circle on top. The face stays on the curve, nothing stands out */
  const opening = (t, h, w, z0, z1, deep, round, back) => { const e = w / R / D, zs = round ? z1 - w : z1, wall = (t0, t1, A, B, C, E, name) => { const q = [at(t0, R, A), at(t1, R, B), at(t1, R, C), at(t0, R, E)]; name ? g.quad(...q, name, { c: s.c, ru: (t1 - t0) * D * R / 14.5, u: t0 * D * R / 14.5, rv: (C - B) / 11.5, v: (B + 4) / 11.5 }) : plain(...q); };
    const top = round ? 24.5 : 19, up = v => zs + (round ? Math.sqrt(Math.max(0, w * w - (v * w) ** 2)) : 0), k = round ? 14 : 2, V = Array.from({ length: k + 1 }, (_, i) => round ? -Math.cos(i / k * Math.PI) : i / k * 2 - 1);
    for (const q of [-1, 1]) { const x = t + q * e, y = t + q * h, L = Math.min(x, y), M = Math.max(x, y); wall(L, M, -4, -4, zs, zs, 'elk_ashlar'); wall(L, M, zs, zs, top, top, round ? null : 'elk_ashlar'); plain(at(x, R, z0), at(x, R - deep, z0), at(x, R - deep, zs), at(x, R, zs), { c: '#d9d0be' }); }
    if (z0 > -4) wall(t - e, t + e, -4, -4, z0, z0, 'elk_ashlar'); plain(at(t - e, R, z0), at(t + e, R, z0), at(t + e, R - deep, z0), at(t - e, R - deep, z0));
    for (let i = 0; i < k; i++) { const A = t + V[i] * e, B = t + V[i + 1] * e, p = up(V[i]), q = up(V[i + 1]); wall(A, B, p, q, top, top); plain(at(A, R, p), at(B, R, q), at(B, R - deep, q), at(A, R - deep, p), { c: '#cfc6b4' }); }
    if (round) for (let i = 0; i < k; i++) { const f = (v, d) => { const c = -v, z = Math.sqrt(1 - v * v); return at(t - c * (w + d) / R / D, R + .1, zs + z * (w + d)); }; plain(f(V[i], 0), f(V[i + 1], 0), f(V[i + 1], 1.1), f(V[i], 1.1), { c: '#fff8e8' }); }
    back(e, R - deep); };
  // low wings with tall windows, ending in pavilions with an arched niche
  mirror(k => { const B = (x0, x1, y0, y1, h, name, o) => g.box(k < 0 ? -x1 : x0, y0, -4, k < 0 ? -x0 : x1, y1, h, name, 'gravel', { ...s, ...o }); B(30, W - 26, cy - 22, cy + 22, 19, 'elk_win', { rv: 1, fit: true }); B(W - 26, W, cy - 32, cy + 36, 24, 'elk_ashlar'); if (!lo) { const x = k * (W - 13), y = cy - 32; const n = { c: '#a39c8c' }; g.wall([x - 6, y - 0.2], [x + 6, y - 0.2], 1, 12, 'stone', n); for (let i = 0; i < 8; i++) { const t = i / 8 * Math.PI, e = (i + 1) / 8 * Math.PI; g.tri([x, y - 0.2, 12], [x + 6 * Math.cos(t), y - 0.2, 12 + 6 * Math.sin(t)], [x + 6 * Math.cos(e), y - 0.2, 12 + 6 * Math.sin(e)], 'stone', n); } g.course([x - 13, y], [x + 13, y], 22.6, 24.4, 1.2, 'stone', s); g.box(x - 2, y - 1.6, 1, x + 2, y - 0.4, 5, 'stone', 'stone', s); for (const [u, h, r] of [[-1.7, 7, 0.75], [0, 8.6, 0.85], [1.7, 6.4, 0.75]]) { tube(g, [[x + u, y - 1, 5], [x + u * 0.9, y - 1.1, 5 + h * 0.45], [x + u * 0.8, y - 1, 5 + h * 0.8], [x + u * 0.8, y - 1, 5 + h * 0.86]], [r, r * 0.8, r * 0.95, r * 0.35], 6); tube(g, [[x + u * 0.8, y - 1.1, 5 + h * 0.84], [x + u * 0.8, y - 1.1, 5 + h * 0.92], [x + u * 0.8, y - 1.1, 5 + h]], [0.3, 0.46, 0.2], 6); } } });
  // door, lamps, broad steps and the two bronze elks
  const d = cy - R; if (lo > 1) { g.wall([-6, d - .3], [6, d - .3], 0.5, 21, 'elk_door', { ru: 1, rv: 1 }); return; }
  if (lo) for (let i = -2; i < 2; i++) g.wall(a(i * .21, R + .3), a((i + 1) * .21, R + .3), 1, 21, 'elk_door', { u: (i + 2) / 4, ru: .25, rv: 1 });
  else { opening(0, 7.5, 4.8, 1.8, 20, 1.6, true, (e, r) => g.quad(at(-e, r, 1.8), at(e, r, 1.8), at(e, r, 20), at(-e, r, 20), 'elk_door', { u: .085, ru: .83, v: 0, rv: .95 }));
    for (const q of [-1, 1]) { for (const [t, h] of [[30, 7.5], [45, 7.5]]) opening(q * t, h, 1.85, 7, 15.1, .9, false, (e, r) => g.quad(at(q * t - e, r, 7), at(q * t + e, r, 7), at(q * t + e, r, 15.1), at(q * t - e, r, 15.1), 'elk_win', { u: .04, ru: .5, v: .03, rv: .5 }));
      // the two bronze lanterns on their brackets
      const br = { c: '#8a6a42', ru: .1, rv: .1 }, [x, y] = at(q * 10, R + 1.5, 0); for (const [r0, r1, z0, z1] of [[.15, .55, 10.6, 11.2], [.62, .85, 11.2, 13.6], [1.05, 1.05, 13.6, 13.9], [.95, .3, 13.9, 14.7], [.12, .02, 14.7, 15.4]]) g.cyl(x, y, r0, r1, z0, z1, 6, z0 === 11.2 ? 'elk_win' : 'conc', z0 === 11.2 ? { c: '#d8c48e', u: .1, ru: .1, v: .1, rv: .3 } : br); block(q * 10, R - .1, R + 1.5, .14, 11.9, 12.3, { c: '#6b5a40' }); } }
  for (let i = 0; i < 5; i++) g.box(-24 - i * 1.2, d - 1 - i * 2.2, -2, 24 + i * 1.2, d + 8, 2 - i * 0.45, 'elk_col', 'elk_dome', { skip: [2], ...lime });
  mirror(k => { const x = k * 38, y = 6, n = lo ? 5 : 14; g.box(x - 6.5, y - 2.6, -2, x + 6.5, y + 2.6, 4.2, 'elk_col', 'elk_dome', lime); if (!lo) { g.box(x - 6.9, y - 3, -2, x + 6.9, y + 3, .2, 'elk_col', 'elk_dome', lime); g.box(x - 6.8, y - 2.9, 3.6, x + 6.8, y + 2.9, 4.2, 'elk_col', 'elk_dome', lime); g.quad([x - 3.4, y - 2.64, 1.2], [x + 3.4, y - 2.64, 1.2], [x + 3.4, y - 2.64, 2.8], [x - 3.4, y - 2.64, 2.8], 'conc', { c: '#8a6a42', ru: .2, rv: .1 }); } const T = (P, R) => tube(g, P.map(p => [x + p[0], y + p[1], 4.2 + p[2]]), R, n);
    T([[5.4, 0, 1.3], [4.4, 0, 1.9], [1.5, 0, 2.2], [-1.6, 0, 2.3], [-3.2, 0, 2.4]], [0.5, 1.5, 1.7, 1.75, 1]); T([[-2.2, 0, 2.6], [-3.6, 0, 4.4], [-4.3, 0, 6.2], [-5, 0, 6.7]], [1.5, 1.05, 0.72, 0.62]); T([[-4.4, 0, 6.8], [-5.8, 0, 6.5], [-6.9, 0, 6]], [0.66, 0.5, 0.26]);
    if (lo) return; for (const q of [-1, 1]) { T([[-2.4, q * 1.2, 1.4], [-4.6, q * 1.3, 0.5], [-2.8, q * 1.5, 0.3]], [0.55, 0.36, 0.25]); T([[3.8, q * 1.3, 1.3], [1.6, q * 1.8, 0.5], [3.6, q * 1.9, 0.3]], [0.8, 0.42, 0.25]); T([[-4.4, q * 0.4, 7.2], [-3.4, q * 1.5, 9], [-2, q * 2.4, 10.8], [-1.6, q * 2.2, 12.4]], [0.2, 0.17, 0.13, 0.04]); T([[-3.9, q * 0.9, 8], [-5.4, q * 1.3, 8.9]], [0.14, 0.03]); T([[-3.4, q * 1.5, 9], [-4.6, q * 1.9, 10.3]], [0.13, 0.03]); T([[-2.6, q * 2, 10], [-3.4, q * 2.6, 11.8]], [0.12, 0.03]); T([[-4.2, q * 0.6, 7], [-3.4, q * 1.2, 7.4]], [0.25, 0.05]); } });
};
INFO['Elks National Memorial'] = 'Dedicated 14 July 1926, architect Egerton Swartwout. The round hall has its true width; the wall surfaces are cut from a free photograph and the outline is on the city map. The low wings are shorter than the real ones, because the blocks are shortened here.';

/* warming shelter by the North Pond, 1912 */
LM['North Pond shelter'] = (g, K, b, lo) => { const w = b.w / 2, D = b.d, c = { c: '#cda68e' };
  g.box(-w, 0, -3, w, D, 3.4, 'rough', 'stone', { c: '#cfc4ae' }); g.box(-w + 2, 2, 3.4, w - 2, D - 2, 11, 'glass', null, { c: '#8f8a78' });
  const P = []; for (let i = 0; i < 6; i++) { const t = -w + 1.2 + i * (2 * w - 2.4) / 5; P.push([t, 1.2], [t, D - 1.2], [-w + 1.2, 1.2 + i * (D - 2.4) / 5], [w - 1.2, 1.2 + i * (D - 2.4) / 5]); } for (const [x, y] of P) g.box(x - 1.1, y - 1.1, 0, x + 1.1, y + 1.1, 11, 'brown_plain', null, c);
  g.hip(-w, 0, w, D, 11, 12, 'shingler', { ov: 5, c: '#a9a08c' }); if (!lo) { g.box(8, D * 0.55, 14, 11.5, D * 0.55 + 3.5, 26, 'brown_plain', 'stone', c); g.wall([-4, -0.1], [4, -0.1], 0.6, 9.6, 'hotel_door', { ru: 1, rv: 1 }); g.box(-5, -4, -1, 5, 0, 0.6, 'conc', 'conc', { skip: [2] }); } };
INFO['North Pond shelter'] = 'The park\'s warming shelter for skaters of 1912. Its place and size are on the 1926 survey, and an Army air photograph of about 1926 shows its wide low roof. Walls and windows are a guess.';

/* yacht club house in Belmont Harbor */
LM['Yacht club house'] = (g, K, b, lo) => { const L = b.w / 2, D = b.d, w = { c: '#ffffff' };
  g.box(-L, 0, -1, L, D, 0, 'wood', 'wood', { c: '#b9b2a2' }); const step = lo ? 22 : 11; if (lo < 2) for (let x = -L + 1; x <= L; x += step) for (const y of [1, D / 2, D - 1]) g.box(x - 0.6, y - 0.6, -26, x + 0.6, y + 0.6, -1, 'wood', null, { c: '#7d766a' });
  g.box(-L + 26, 7, 0, L - 7, D - 7, 12, 'frame_win', null, { fit: true, rv: 1, ...w }); g.hip(-L + 26, 7, L - 7, D - 7, 12, 8, 'shingler', { ov: 5, c: '#8d8a84' }); g.box(-L + 44, D / 2 - 6, 15, L - 24, D / 2 + 6, 21, 'frame_win', 'tar', { fit: true, rv: 1, ...w });
  g.box(-L + 2, 3, 0, -L + 26, D - 3, 22, 'frame_win', 'gravel', { fit: true, rv: 2, ...w });
  if (lo < 2) { g.ring([[-L, 0], [L, 0], [L, D], [-L, D]], 0, 3.2, 'rail', { rv: 1, ...w }); g.ring([[-L + 2, 3], [-L + 26, 3], [-L + 26, D - 3], [-L + 2, D - 3]], 22, 25, 'rail', { rv: 1, ...w }); }
  // the footbridge to the shore
  const E = -L - (b.un || 60); g.box(E, D / 2 - 5, -1, -L, D / 2 + 1, 0, 'wood', 'wood', { c: '#b9b2a2' }); if (lo < 2) { for (const y of [D / 2 - 5, D / 2 + 1]) g.wall([E, y], [-L, y], 0, 3.2, 'rail', { rv: 1, ...w }); for (let x = E + 4; x < -L; x += 14) for (const y of [D / 2 - 4.4, D / 2 + 0.4]) g.box(x - 0.5, y - 0.5, -26, x + 0.5, y + 0.5, -1, 'wood', null, { c: '#7d766a' }); } };
LM['Yacht club house'].piles = true;
INFO['Yacht club house'] = 'Stood on piles in Belmont Harbor about 1926 and is gone. Place, size and roofs are read from one Army air photograph; the windows and boards are a guess.';

/* Lincoln Park shops and stables north of Fullerton */
LM['Lincoln Park shops'] = (g, K, b, lo) => { const c = { c: '#c9907c' }, r = { c: '#b9806a' }, X = -b.w / 2;
  // the big brick house with its hipped roof, gables and corner turrets
  const x0 = X + 76, x1 = X + 206, D = 104; g.box(x0, 0, -4, x1, D, 14, 'red_win', null, { fit: true, rv: 1, ...c }); g.hip(x0, 0, x1, D, 14, 36, 'shingler', { ov: 4, ...r }); g.box(x0 + 50, D / 2 - 4, 44, x1 - 50, D / 2 + 4, 52, 'red_plain', 'tar', r);
  if (lo < 2) { const m = (x0 + x1) / 2; g.wall([m - 13, -0.6], [m + 13, -0.6], 0, 16, 'red_win', { fit: true, rv: 1, ...c }); g.tri([m - 15, -0.6, 16], [m + 15, -0.6, 16], [m, -0.6, 34], 'red_plain', c); g.quad([m - 17, -2, 14], [m, -2, 36], [m, 46, 36], [m - 17, 20, 14], 'shingler', r); g.quad([m, -2, 36], [m + 17, -2, 14], [m + 17, 20, 14], [m, 46, 36], 'shingler', r); for (const t of [x0, x1]) { g.cyl(t, 2, 9, 9, -4, 17, lo ? 6 : 12, 'red_plain', c); g.cyl(t, 2, 11, 0.01, 17, 34, lo ? 6 : 12, 'shingler', r); } g.box(m + 30, 26, 20, m + 34, 30, 46, 'common', 'stone', c); }
  // the long white shed by the pond, the two-storey shop behind the house, garages round the yard
  const wh = { c: '#f0ead8' }; g.box(X, 6, -5, X + 30, 366, 13, 'loft_win', 'gravel', { rv: 1, fit: true, ...wh }); g.box(x0 + 8, D, -4, x0 + 58, 316, 22, 'loft_win', 'gravel', { rv: 2, fit: true, ...wh }); g.box(x0 + 84, 214, -4, x0 + 134, 250, 12, 'garage', 'gravel', { rv: 1, fit: true, ...wh }); g.box(x0 + 60, 300, -4, x0 + 124, 330, 12, 'garage', 'tar', { rv: 1, fit: true, ...wh });
  if (lo < 2) { g.box(x1 - 4, D + 6, -3, x1 - 2, 214, 6, 'common', 'stone'); for (let i = 0; i < 4; i++) g.box(x0 + 14, D + 30 + i * 46, 22, x0 + 17, D + 33 + i * 46, 27, 'common', 'tar'); } };
INFO['Lincoln Park shops'] = 'The park\'s stables and workshops north of Fullerton. Place and outline come from the 1926 survey, roofs and sheds from an Army air photograph of about 1926; names of the parts and the windows are a guess.';
INFO['The Marlborough'] = 'Built about 1923 to plans by Robert S. DeGolyer: true outline and floors from city records. Walls and windows are a guess from similar buildings, no free photograph was found.';

/* ============ Neighborhoods, all together =================================================================================== */
// The neighborhoods on the real land in every year from 1872 to 1928: every street and house outside downtown, city wide.
// Real houses at their surveyed place, torn-down ones where the 1926 government survey shows a building, streets, kerbs, walks. Street and yard trees are only listed here (onPlant): the land's one tree set grows them.
// Nor does it draw any earth or grass: the strip between kerb and walk is told to the ground (onStreets, codes 5, 30, 31) and left open.
// Years: each house, street stretch, kerb, walk, car track and tree carries its own (README, "Years"); setYear(y) moves the slider.
// mount() returns at once; pieces load by distance. Rules it follows: land/CITY.md.
/** the years this module can show; outside them the page need not load it */
const span = [1872, 1929];
const K = window.NBKit, HOUSE = 600, WIDE = 1800, key = (i, j) => (i + 500) * 1000 + j + 500, { floor, ceil, max, min, hypot, abs } = Math;
const gap = (x, y, i, j, s, h = 0) => hypot(max(i * s - x, 0, x - i * s - s), max(j * s - y, 0, y - j * s - s), h);

/* ---------- light: the page's own sun, sky and air, for the parts that are not a standard three.js material ---------- */
const LIGHT = hazePars => `${hazePars}
uniform vec3 sunDir, sunColor, ambUp, ambDown;
vec3 lightOn(vec3 n, vec3 w, float open){ return sunColor * .3183 * max(dot(n, sunDir), 0.) * lightAt(w) * open + mix(ambDown, ambUp, n.y * .5 + .5) * openAt(w); }
vec3 air(vec3 c, vec3 w){ return applyHaze(c, w - cameraPosition); }`;

async function mount({ THREE, renderer, scene, land, sky, quality = 1, phone = false, ground = null, soil = null, year = 1928 }) {
  const get = async (f, how) => { const r = await fetch(f); if (!r.ok) throw new Error(`Could not load ${f} (${r.status})`); return r[how](); };
  /** a packed file, unpacked by the browser */ const unzip = async (f, how) => new Response(new Blob([await get(f, 'arrayBuffer')]).stream().pipeThrough(new DecompressionStream('gzip')))[how]();
  const D = await get(mapFile('neighborhoods/index.json'), 'json'), SQ = D.square, CH = D.ch, group = new THREE.Group(); group.name = 'neighborhoods'; group.matrixAutoUpdate = false; scene.add(group);
  // how far each kind of picture reaches, in feet: full detail, plain, box shapes; streets with kerbs, streets at all
  const FAR = phone ? { hi: 95, lo: 300, deep: 1300, far: 4000, kerb: 90, full: 120, street: 1500, trees: 1700 } : quality ? { hi: 520, lo: 1700, deep: 4200, far: 12000, kerb: 700, full: 1100, street: 7000, trees: 6500 } : { hi: 220, lo: 620, deep: 1900, far: 6500, kerb: 260, full: 600, street: 3200, trees: 3000 };
  let dead = false;
  // the year shown. Shaders read it at once; pieces built for another year are made again bit by bit, nearest first
  const enc = y => max(0, min(1299, Math.round((y - 1800) * 10))), YEAR = { value: enc(min(year, span[1] - .1)) }; let now = min(year, span[1] - .1);
  const HERE = 'uniform float uYear; attribute vec2 life; ', GONE = ' if (uYear < life.x || uYear >= life.y) transformed = vec3(0., -9000., 0.);';

  /* ---------- street level: the natural ground, evened out, never under 8 ft above datum (streets here had been filled to that by 1928) ---------- */
  const GR = D.cell, nodes = new Map(), node = (i, j) => { const k = key(i, j); let v = nodes.get(k); if (v === undefined) { v = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) v += land.raw.height(i * GR + a * 80, j * GR + b * 80); nodes.set(k, v = max(8, v / 9)); } return v; };
  const level = (x, y) => { const u = x / GR, v = y / GR, i = floor(u), j = floor(v), a = u - i, b = v - j; return (node(i, j) * (1 - a) + node(i + 1, j) * a) * (1 - b) + (node(i, j + 1) * (1 - a) + node(i + 1, j + 1) * a) * b; };
  // street lines by place, for top()
  // every road without paving in the year shown is one of the rutted dirt roads: a road in open country always, a city street until it is paved. The drives of the city's parks (line flag 8) are macadam: a worn edge like the others, no ruts
  const dirtLine = (f, p, w, Y) => { if (f & 8 && Y && Y[2] > Y[0]) { dirtLine(f & ~8, p, w, [Y[0], Y[2], Y[2]]); Y = [Y[2], Y[1], Y[2]]; }      // a boulevard before its macadam: ruts
    const q = []; for (let i = 0; i + 1 < p.length; i += 2) q.push([p[i], p[i + 1]]); const L = { p: q, w: f & 2 ? w : w * .8 }; if (!(f & 2)) L.kind = 'street'; L.made = !!(f & 8); if (Y) { L.from = 1800 + Y[0] / 10; L.to = 1800 + min(Y[1], f & 2 ? Y[1] : Y[2]) / 10; } (ROADS.get(key(floor(p[0] / RB), floor(p[1] / RB))) || ROADS.set(key(floor(p[0] / RB), floor(p[1] / RB)), []).get(key(floor(p[0] / RB), floor(p[1] / RB)))).push(L); };
  // thousands of them: a road is handed to the ruts and verges when the eye comes within RR feet of its part of the city, all years at once
  const RB = 3000, RR = 4200, ROADS = new Map(), roadsNear = (x, y, until = Infinity) => { let left = false; for (let i = floor((x - RR) / RB); i <= floor((x + RR) / RB); i++) for (let j = floor((y - RR) / RB); j <= floor((y + RR) / RB); j++) { const l = ROADS.get(key(i, j)); if (!l?.length || gap(x, y, i, j, RB) > RR) continue; while (l.length) { if (performance.now() > until) return true; const L = l.pop(); verges.add(L); if (!L.made) rutted.add(L); } } return left; };
  const SEG = new Map(); const lines = unzip(mapFile('neighborhoods/houses/lines.dat'), 'json').then(L => { for (const [n, W, w, f, p, Y] of L) { for (let i = 0; i + 3 < p.length; i += 2) { const s = [p[i], p[i + 1], p[i + 2], p[i + 3], W, w, f, n, Y]; for (let a = floor((min(s[0], s[2]) - W) / 300); a <= floor((max(s[0], s[2]) + W) / 300); a++) for (let b = floor((min(s[1], s[3]) - W) / 300); b <= floor((max(s[1], s[3]) + W) / 300); b++) { const k = key(a, b); (SEG.get(k) || SEG.set(k, []).get(k)).push(s); } } if (f & 2 || Y && Y[2] > Y[0]) dirtLine(f, p, w, Y); } }).catch(e => console.warn(e.message));
  // Y = [from, to, first paved, old surface, 1928 surface from] of a stretch, years times ten since 1800
  const open_ = s => !s[8] || YEAR.value >= s[8][0] && YEAR.value < s[8][1], dirt = s => s[6] & 2 || s[8] && YEAR.value < s[8][2];
  const street = (x, y) => { let best = null; for (const s of SEG.get(key(floor(x / 300), floor(y / 300))) || []) { if (!open_(s)) continue; const u = s[2] - s[0], v = s[3] - s[1], t = max(0, min(1, ((x - s[0]) * u + (y - s[1]) * v) / (u * u + v * v || 1))), d = hypot(x - s[0] - u * t, y - s[1] - v * t); if (d < s[4] && (!best || d - s[5] < best.d - best.w)) best = { d, w: s[5], W: s[4], flag: (s[8] && YEAR.value < s[8][2] ? s[6] & ~8 : s[6]) | (dirt(s) ? 2 : 0), name: D.names[s[7]] }; } return best; };
  // edges of the park drives, which have no kerb (line flag 2): worked out from wheels, turf and rain, never a strip of even width
  const verges = createVerges({ level }), kerbed = (x, y) => { let d = 1e9; for (const s of SEG.get(key(floor(x / 300), floor(y / 300))) || []) { if (dirt(s) || !open_(s)) continue; const u = s[2] - s[0], v = s[3] - s[1], t = max(0, min(1, ((x - s[0]) * u + (y - s[1]) * v) / (u * u + v * v || 1))); d = min(d, hypot(x - s[0] - u * t, y - s[1] - v * t) - s[4]); } return d; };
  // feet to the carriageway of a street with a kerb, minus = on it. A street ends square, where its paving ends
  const paved = (x, y) => { let d = 1e9; for (const s of SEG.get(key(floor(x / 300), floor(y / 300))) || []) { if (dirt(s) || !open_(s)) continue; const u = s[2] - s[0], v = s[3] - s[1], l = hypot(u, v) || 1, a = ((x - s[0]) * u + (y - s[1]) * v) / l, p = abs((x - s[0]) * v - (y - s[1]) * u) / l - s[5], e = max(-a, a - l), m = max(p, e); d = min(d, m < 0 ? m : hypot(max(p, 0), max(e, 0))); } return d; };
  // what is laid there has the last word: 3 = drive, any other paving, walk or strip belongs to the street
  const dirtTo = (x, y) => { const c = ground?.code ? ground.code(x, y) : -1; return c === 3 ? max(.5, paved(x, y)) : c >= 0 ? -1 : paved(x, y); };
  // and their beds: the rutted dirt road, drawn by the ground itself near the eye
  const GO = {}, rutted = createRutted({ height: level, edge: (x, y) => verges.edge(x, y), stop: dirtTo, wet: (x, y) => (land.sample(x, y, 0, GO).wet || 0) * .5 });
  // at rounded corners and at the end of a street the paving reaches past half its width: near the eye the laid paving decides
  const roadway = c => c === 0 || c === 1 || c >= 7 && c <= 15;
  const top = (x, y) => { const s = street(x, y); if (!s) return -Infinity; const laid = roadway(ground?.code ? ground.code(x, y) : -1);
    if ((s.flag & 10) === 2 && s.d < s.w) return laid || paved(x, y) < 0 ? level(x, y) : rutted.surface(x, y);      // where a dirt road meets a paved one, the paving is on top
    return level(x, y) + (laid || s.d < s.w ? 0 : 0.5); };

  /* ---------- pictures ---------- */
  K.setTiles(D.tiles.map(t => ({ n: t[0], w: t[1], h: t[2] })));
  const photo = async () => { const S = phone || !quality ? 128 : 256, n = D.tiles.length, b = await createImageBitmap(await get(textureFile('neighborhoods/tiles.webp'), 'blob'), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), rows = ceil(n / D.cols), c = document.createElement('canvas'); c.width = S * D.cols; c.height = S; const x = c.getContext('2d', { willReadFrequently: true }), o = new Uint8Array(S * S * 4 * n);
    for (let r = 0; r < rows; r++) { x.drawImage(b, 0, r * b.height / rows, b.width, b.height / rows, 0, 0, c.width, S); const I = x.getImageData(0, 0, c.width, S).data; for (let q = 0; q < D.cols && r * D.cols + q < n; q++) { const l = r * D.cols + q, cut = D.cut.includes(l); for (let y = 0; y < S; y++) { const s = ((S - 1 - y) * c.width + q * S) * 4, e = (l * S + y) * S * 4; o.set(I.subarray(s, s + S * 4), e); if (cut) for (let k = 0; k < S; k++) o[e + k * 4 + 3] = I[s + k * 4] + I[s + k * 4 + 1] + I[s + k * 4 + 2] > 90 ? 255 : 0; } } await new Promise(k => setTimeout(k)); }
    b.close(); const t = new THREE.DataArrayTexture(o, S, S, n); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = quality ? 4 : 2; t.needsUpdate = true; return t; };
  /** a Lambert material whose colour is one picture out of the stack, times the paint of that wall */
  const wallMaterial = map => { const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, flatShading: true }); m.onBeforeCompile = s => { s.uniforms.stack = { value: map }; s.uniforms.uYear = YEAR;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + HERE + 'attribute vec2 tu; attribute vec4 tl; varying vec2 vTu; varying vec3 vTint; flat varying float vLay;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTu = tu; vTint = tl.rgb; vLay = tl.a * 255.;' + GONE);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform highp sampler2DArray stack; varying vec2 vTu; varying vec3 vTint; flat varying float vLay;').replace('#include <map_fragment>', 'vec4 ph = texture(stack, vec3(vTu, floor(vLay + .5))); if (ph.a < .45) discard; diffuseColor.rgb = min(ph.rgb * 1.55, vec3(.9)) * pow(vTint, vec3(1.8));'); }; m.customProgramCacheKey = () => 'neighborhood walls'; return m; };
  /** shadows of the houses that stand */ const shade = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); shade.onBeforeCompile = s => { s.uniforms.uYear = YEAR; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + HERE).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + GONE); };
  /** the street material of the streets thread, told which year it is: each corner knows when its street was opened, paved, paved again and closed */
  const byYear = m => { const make = m.onBeforeCompile, name = m.customProgramCacheKey(); m.onBeforeCompile = (s, g) => { make.call(m, s, g); s.uniforms.uYear = YEAR; s.vertexShader = s.vertexShader.split('st.x').join('kNow').replace('void main() {', 'uniform float uYear; attribute vec4 yr;\nvoid main() { float kOld = floor(st.x / 64. + .001), kNow = uYear < yr.z ? 3. : uYear < yr.w ? kOld : st.x - 64. * kOld;').replace('#include <project_vertex>', 'if (uYear < yr.x || uYear >= yr.y || abs(kNow - 3.) < .1) transformed = vec3(0., -9000., 0.);\n#include <project_vertex>').replace('attribute vec3 kNow', 'attribute vec3 st'); }; m.customProgramCacheKey = () => name + ' by year 2'; return m; };
  let walls = null; const paving = byYear(pavingMaterial({ THREE, ground, soil, verges, ruts: RUTS_TO })), vergeMat = vergeMaterial(THREE, verges, { from: RUTS_TO[0], stone: [[.052, .040, .028], [.128, .100, .070]] }), wide = new Map(), squares = new Map(), pave = new Map(), stats = { triangles: 0, calls: 0, mb: 0, houses: 0 };
  for (const k in D.files) { const [i, j] = k.split('_').map(Number); squares.set(k, { k, i, j, state: 0, trees: null }); }
  const packs = new Map(); for (const k in D.streets) { const [i, j] = k.split('_').map(Number); packs.set(k, { k, i, j, state: 0 }); }
  // others can listen: onStreets(fn) gets each 1800 ft street piece as it loads, onTrees(fn) the street trees of a square
  const hear = { streets: [], trees: [], dropped: [], plant: [] }, known = { trees: [] }, KIND = ['elm', 'elm', 'cottonwood', 'maple', 'silver_maple', 'basswood'];
  /** the trees of a square that stand in the year shown, as the land's lists have them: kinds, sizes and years follow the 1927 air photographs and the age of the houses; no single tree is on record */
  const orchard = q => { const X = q.i * SQ, Y = q.j * SQ, y = YEAR.value / 10, o = []; for (const t of q.trees) { const age = y - t[7]; if (age < 0) continue; o.push({ at: [X + t[0], Y + t[1]], kind: KIND[t[4]], h: t[2] / 2 * min(1, ((age + 2) / (130 - t[7])) ** .6), from: 1800 + t[7], guess: true }); } return o; };
  const planted = new Map(), PLANT = phone ? 2000 : quality ? 7000 : 3400;
  let loading = 0; const waiting = () => loading;

  /* ---------- houses ---------- */
  function unpack(q, v) { const X = q.i * SQ, Y = q.j * SQ; if (!q.grown) { q.trees = v.t; q.grown = true; planted.set(q.k, NaN); const L = v.t.map(t => rooted([X + t[0], Y + t[1], 0.6 + t[2] * 0.018], t[7])); known.trees.push(L); for (const fn of hear.trees) fn(L); }
    for (const a of v.b) { const n = a[10] / 1e4, x = X + a[11] / 10, y = Y + a[12] / 10, p = []; let sx = 0, sy = 0; for (let i = 17; i < a.length; i += 2) { const u = x + a[i] / 10, w = y + a[i + 1] / 10; p.push(u, w); sx += u; sy += w; } const m = p.length / 2, f = a[7];
      const b = { id: abs(a[0]), gone: a[0] < 0, no: a[1], street: v.s[a[2]], lm: K.LM[v.m[a[3]]] ? v.m[a[3]] : '', nm: v.m[a[3]] || '', yr: floor(1800 + a[15] / 10), rec: 1800 + a[4], from: a[15], to: a[16] || 32000, guess: f >> 8 & 1, st: a[5], un: a[6], cls: f & 7, cor: (f >> 3 & 3) - 1, how: f >> 5 & 3, works: f >> 7 & 1, bk: a[8] / 10, z: D.zones[a[9]], n: [Math.cos(n), Math.sin(n)], f: [x, y], w: a[13] / 10, d: a[14] / 10, p, x: sx / m, y: sy / m }; b.r = hypot(b.w, b.d) / 2;
      const i = floor(b.x / WIDE), j = floor(b.y / WIDE), k = key(i, j); let s = wide.get(k); if (!s) wide.set(k, s = { i, j, c: new Map() }); const ci = floor(b.x / HOUSE), cj = floor(b.y / HOUSE), ck = key(ci, cj); (s.c.get(ck) || s.c.set(ck, { i: ci, j: cj, b: [] }).get(ck)).b.push(b); if (s.far) drop(s, 'far'); stats.houses++; } }
  // a house stands level with its street; where the lot falls away behind it, the base wall goes down to the lowest corner
  const floorOf = b => { if (b.z0 === undefined) { b.z0 = level(b.f[0], b.f[1]) + 0.35; let lo = b.z0; for (let i = 0; i < b.p.length; i += 2) lo = min(lo, land.raw.height(b.p[i], b.p[i + 1])); b.dig = min(9, b.z0 - lo); } return b.z0; };
  // seen from far away, houses of one height side by side are one box
  function rows(list, loose) { const G = new Map(), out = []; for (const b of list) { if (b.lm) { out.push(b); continue; } const k = b.street + Math.round(Math.atan2(b.n[1], b.n[0]) * 6) + (loose ? '' : '|' + b.st + b.works); (G.get(k) || G.set(k, []).get(k)).push(b); }
    for (const L of G.values()) { const n = L[0].n, at = b => { let u = 1e9, v = -1e9, f = -1e9, r = 1e9; for (let i = 0; i < b.p.length; i += 2) { const t = -b.p[i] * n[1] + b.p[i + 1] * n[0], q = b.p[i] * n[0] + b.p[i + 1] * n[1]; u = min(u, t); v = max(v, t); f = max(f, q); r = min(r, q); } return { b, u, v, f, r, n: 1, st: b.st }; }; let run = null;
      const end = () => { if (!run) return; if (run.n === 1) out.push(run.b); else { const P = (t, q) => [n[0] * q - n[1] * t, n[1] * q + n[0] * t], p = [...P(run.u, run.f), ...P(run.u, run.r), ...P(run.v, run.r), ...P(run.v, run.f)]; out.push({ ...run.b, p, w: run.v - run.u, d: run.f - run.r, n, st: Math.round(run.st / run.n) }); } run = null; };
      for (const c of L.map(at).sort((a, b) => a.u - b.u)) { if (run && c.u - run.v < (loose ? 45 : 16) && abs(c.f - run.f) < (loose ? 22 : 9) && c.v - run.u < (loose ? 420 : 170) && abs(c.r - run.r) < (loose ? 90 : 40) && abs(c.b.st - run.b.st) < 3) { run.v = max(run.v, c.v); run.r = (run.r * run.n + c.r) / (run.n + 1); run.n++; run.st += c.b.st; } else { end(); run = c; } } end(); } return out; }
  // near pieces hold every house of a few years round the one shown (the shader picks), far rows exactly those that stand
  const SPAN = 40, stands = (b, y) => y >= b.from && y < b.to, old = m => { const d = abs(YEAR.value - m.userData.year); return d > (m.userData.exact ? 9 : SPAN); };
  function houses(list, lod) { const kind = 'houses ' + lod, y = YEAR.value, exact = lod > 2; list = list.filter(b => exact ? stands(b, y) : b.from <= y + SPAN && b.to > y - SPAN); if (exact) { list = rows(list, lod === 4); lod = 2; } const g = new K.Geo(), own = [], life = []; for (const b of list) { const z = floorOf(b), n0 = g.n; own.push([g.i.length / 3, b]); try { K.build(g, b, z, lod); } finally { life.push([n0, exact ? 0 : b.from, exact ? 32000 : b.to]); } if (b.dig > 2.6 && lod < 2 && !K.LM[b.lm]?.piles) { const P = []; for (let i = 0; i < b.p.length; i += 2) P.push([b.p[i], b.p[i + 1]]); g.ring(P, z - b.dig - 1, z - 2.6, 'rough'); } }
    if (!g.n) { g.p.push(0, 0, 0); g.u.push(0, 0); g.l.push(0); g.c.push(0, 0, 0); g.i.push(0, 0, 0); g.n = 1; } const lf = new Uint16Array(g.n * 2); life.forEach(([a, x, y_], i) => { for (let k = a, e = life[i + 1]?.[0] ?? g.n; k < e; k++) { lf[k * 2] = x; lf[k * 2 + 1] = y_; } });
    const n = g.n, p = new Float32Array(n * 3), t = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { p[3 * i] = g.p[3 * i]; p[3 * i + 1] = g.p[3 * i + 2]; p[3 * i + 2] = -g.p[3 * i + 1]; for (let k = 0; k < 3; k++) t[4 * i + k] = min(255, g.c[3 * i + k] * 255); t[4 * i + 3] = g.l[i]; }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(p, 3)); q.setAttribute('tu', new THREE.BufferAttribute(new Float32Array(g.u), 2)); q.setAttribute('tl', new THREE.BufferAttribute(t, 4, true)); q.setAttribute('life', new THREE.BufferAttribute(lf, 2)); q.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(g.i) : new Uint16Array(g.i), 1)); q.computeBoundingSphere();
    const o = put(q, walls, { own, lod: kind, year: y, exact }); if (!exact) o.customDepthMaterial = shade; return o; }
  const size = g => (Object.values(g.attributes).reduce((s, a) => s + a.array.byteLength, 0) + (g.index?.array.byteLength || 0)) / 1048576;
  const put = (g, m, data) => { const o = new THREE.Mesh(g, m); o.matrixAutoUpdate = false; o.visible = false; Object.assign(o.userData, data); group.add(o); stats.mb += size(g); return o; };
  const drop = (o, k) => { const m = o[k]; if (!m) return; group.remove(m); stats.mb -= size(m.geometry); m.geometry.dispose(); o[k] = null; }, show = (m, v) => { if (m) m.visible = v; };

  /* ---------- streets ---------- */
  // one file holds the street pieces of a square: a list, then for each piece columns of small steps (low bytes, high bytes)
  function open(P, buf) { const H = new Int32Array(buf, 0, 1)[0], L = new Int32Array(buf, 4, H * 7); let o = 4 + H * 28; for (let k = 0; k < H; k++) { const [i, j, nv, ni, nf, nt, ny] = L.subarray(k * 7, k * 7 + 7), far = nf === -1, q = { k: i + '_' + j, i, j, nv, ni, nf: max(0, nf), nt, ny, buf, o, pack: P }; o += (nv * 6 + ni + q.nf * 7 + nt * 8 + ny * 5) * 2; if (far) { pave.get(q.k).plain = q; continue; } pave.set(q.k, q); tell(q); } }
  function columns(q) { let o = q.o; const B = new Uint8Array(q.buf), col = (n, wide) => { const a = wide ? new Uint16Array(n) : new Int16Array(n); let v = 0; for (let i = 0; i < n; i++) { const z = B[o + i] | B[o + n + i] << 8; v += z >>> 1 ^ -(z & 1); a[i] = v; } o += n * 2; return a; }; const many = (k, n) => Array.from({ length: k }, () => col(n)); return { v: many(6, q.nv), I: col(q.ni, true), F: many(7, q.nf), T: many(8, q.nt), Y: many(5, q.ny) }; }
  /** what a stretch is in the year shown: 0 not there, 1 dirt, 2 its old surface, 3 the one of 1928 */ const state = (Y, i, y = YEAR.value) => y < Y[0][i] || y >= Y[1][i] ? 0 : y < Y[2][i] ? 1 : y < Y[4][i] ? 2 : 3;
  // the foot of a tree is bare earth only once the tree is there: a listener keeps these lists, so a tree not yet planted waits far outside the map
  const roots = new Map(), rooted = (t, y = 0) => { const k = floor(t[0] / CH) + '_' + floor(t[1] / CH), r = { t, x: t[0], h: t[2], y: y * 10 }; (roots.get(k) || roots.set(k, []).get(k)).push(r); grow(r); return t; }, grow = r => { const a = YEAR.value - r.y; r.t[0] = a < 0 ? 1e9 : r.x; r.t[2] = r.h * min(1, .3 + max(0, a) / 350); return a >= 0; };
  const table = q => { if (!q.Y) { const { Y } = columns(q); q.Y = Y; } return q.Y; }, look = q => { const Y = table(q); let h = 7; for (let i = 0; i < q.ny; i++) h = (h * 33 + state(Y, i)) | 0; let n = 0; for (const r of roots.get(q.k) || []) if (r.y <= YEAR.value) n++; return (h * 33 + (n >> 2)) | 0; };
  /** hands a piece to those who listen, as it is in the year shown */ const tell = q => { q.told = look(q); for (const r of roots.get(q.k) || []) grow(r); if (hear.streets.length) { const c = corners(q); for (const fn of hear.streets) fn(c); } };
  const corners = q => { const { v, I, Y } = columns(q), S = Array.from({ length: q.ny }, (_, i) => state(Y, i)), code = v[2].map((k, i) => { const e = S[v[5][i]]; return e === 1 ? 3 : e === 2 ? Y[3][v[5][i]] : k; }), J = []; for (let i = 0; i < I.length; i += 3) if (S[v[5][I[i]]]) J.push(I[i], I[i + 1], I[i + 2]); return { i: q.i, j: q.j, x0: q.i * CH, y0: q.j * CH, vx: v[0], vy: v[1], code, across: v[3], along: v[4], index: Uint16Array.from(J) }; };
  const old14 = K_ => K_;
  // earth and grass beside the streets (5 lawn strip, 6 old lawn, 30 worn, 31 planted) are the land's to draw
  const EARTH = k => k === 5 || k === 6 || k === 30 || k === 31, paved_ = (I, k) => { const o = new Uint16Array(I.length); let n = 0; for (let i = 0; i < I.length; i += 3) if (!EARTH(k[I[i]])) { o[n++] = I[i]; o[n++] = I[i + 1]; o[n++] = I[i + 2]; } return o.subarray(0, n); };
  function lay(q, kerb) { const { nv, nt } = q, { v: [vx, vy, vk, vc, vs, vy_], I: I0, F, T, Y: YT } = columns(q), I = paved_(I0, vk), ni = I.length, X = q.i * CH, Y = q.j * CH, nf = q.nf, per = kerb ? 8 : 4, n = nv + nf * per + nt * 16, p = new Float32Array(n * 3), s = new Float32Array(n * 3), no = new Int8Array(n * 3), yr = new Uint16Array(n * 4), ix = new (n > 65535 ? Uint32Array : Uint16Array)(ni + nf * per * 1.5 + nt * 24); ix.set(I);
    const when = (i, t) => { yr[i * 4] = YT[0][t]; yr[i * 4 + 1] = YT[1][t]; yr[i * 4 + 2] = YT[2][t]; yr[i * 4 + 3] = YT[4][t]; }, KO = old14(YT[3]);
    const up = (i, x, y) => { const e = 20; no[i * 3 + 1] = 127; no[i * 3] = max(-127, min(127, (level(x - e, y) - level(x + e, y)) / (2 * e) * 127)); no[i * 3 + 2] = max(-127, min(127, (level(x, y + e) - level(x, y - e)) / (2 * e) * 127)); };
    for (let i = 0; i < nv; i++) { const x = X + vx[i] / 10, y = Y + vy[i] / 10, k = vk[i]; p[i * 3] = x; p[i * 3 + 1] = level(x, y) + (k === 6 ? vc[i] / 4 : k === 2 || k >= 20 && k < 25 ? 0.5 : k === 5 || k === 30 || k === 31 ? 0.48 : 0); p[i * 3 + 2] = -y; s[i * 3] = k + 64 * KO[vy_[i]]; when(i, vy_[i]); s[i * 3 + 1] = vc[i] / 4; s[i * 3 + 2] = vs[i]; up(i, x, y); }
    let b = nv, e = ni; const quad = () => { ix[e++] = b; ix[e++] = b + 1; ix[e++] = b + 2; ix[e++] = b; ix[e++] = b + 2; ix[e++] = b + 3; b += 4; };
    // kerbs: the road is on the left of each piece, the stone 0.6 ft wide on its right
    for (let i = 0; i < nf; i++) { if (verges.edge(X + F[0][i] / 10, Y + F[1][i] / 10) < 4 && kerbed(X + F[0][i] / 10, Y + F[1][i] / 10) > -1) continue; const ax = X + F[0][i] / 10, ay = Y + F[1][i] / 10, bx = X + F[2][i] / 10, by = Y + F[3][i] / 10, l = hypot(bx - ax, by - ay) || 1, u = F[4][i] / 1e4, v = F[5][i] / 1e4, za = level(ax, ay), zb = level(bx, by), dir = Math.atan2(by - ay, bx - ax), wa = 0.6 / max(0.5, Math.cos(u - dir)), wb = 0.6 / max(0.5, Math.cos(v - dir));
      p.set([ax, za + 0.5, -ay, ax + Math.sin(u) * wa, za + 0.5, -(ay - Math.cos(u) * wa), bx + Math.sin(v) * wb, zb + 0.5, -(by - Math.cos(v) * wb), bx, zb + 0.5, -by], b * 3); for (let k = 0; k < 4; k++) { s[(b + k) * 3] = 4 + 64 * KO[F[6][i]]; when(b + k, F[6][i]); s[(b + k) * 3 + 2] = k > 1 ? l : 0; up(b + k, ax, ay); } quad();
      if (kerb) { p.set([ax, za - 0.1, -ay, ax, za + 0.5, -ay, bx, zb + 0.5, -by, bx, zb - 0.1, -by], b * 3); for (let k = 0; k < 4; k++) { s[(b + k) * 3] = 4 + 64 * KO[F[6][i]]; when(b + k, F[6][i]); s[(b + k) * 3 + 2] = k > 1 ? l : 0; no[(b + k) * 3] = -(by - ay) / l * 127; no[(b + k) * 3 + 2] = -(bx - ax) / l * 127; } quad(); } }
    // four rails to a pair of tracks
    for (let i = 0; i < nt; i++) { const ax = X + T[0][i] / 10, ay = Y + T[1][i] / 10, bx = X + T[2][i] / 10, by = Y + T[3][i] / 10, u = T[4][i] / 1e4, v = T[5][i] / 1e4, a = T[6][i], l = hypot(bx - ax, by - ay), za = level(ax, ay) + 0.05, zb = level(bx, by) + 0.05, su = Math.sin(u), cu = Math.cos(u), sv = Math.sin(v), cv = Math.cos(v);
      for (const m of [-7.45, -2.75, 2.75, 7.45]) { const h = m + 0.5, w = m - 0.5; p.set([ax - su * h, za, -(ay + cu * h), ax - su * w, za, -(ay + cu * w), bx - sv * w, zb, -(by + cv * w), bx - sv * h, zb, -(by + cv * h)], b * 3); for (let k = 0; k < 4; k++) { s[(b + k) * 3] = 8 + 64 * 8; when(b + k, T[7][i]); s[(b + k) * 3 + 1] = k === 0 || k === 3 ? 2 : -2; s[(b + k) * 3 + 2] = k > 1 ? a + l : a; up(b + k, ax, ay); } quad(); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(no, 3, true)); g.setAttribute('st', new THREE.BufferAttribute(s, 3)); g.setAttribute('yr', new THREE.BufferAttribute(yr, 4)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.computeBoundingSphere(); const m = put(g, paving, { street: 1 }); m.receiveShadow = true; return m; }

  const skirt = q => { const m = vergeMesh(THREE, verges, vergeMat, (x, y) => level(x, y) - .02, q.i * CH, q.j * CH, (q.i + 1) * CH, (q.j + 1) * CH); if (m) group.add(m); return m; };

  const fetchInto = (q, file, how, done) => { q.state = 1; loading++; unzip(file, how).then(v => { if (!dead) { done(v); q.state = 2; } }).catch(e => { console.warn(e.message); q.tries = (q.tries || 0) + 1; q.state = q.tries < 3 ? 0 : 3; }).finally(() => { loading--; }); };
  photo().then(t => { if (dead) t.dispose(); else walls = wallMaterial(t); }).catch(e => console.warn('Neighborhood houses are missing:', e.message));
  /** tells the land which trees to grow near the eye; again when the slider has moved three years, null when a square is far */
  function orchards(x, y, until) { let left = false; for (const [k, at] of planted) { const q = squares.get(k), d = gap(x, y, q.i, q.j, SQ), y1 = YEAR.value / 10; if (d > PLANT * 1.4) { if (at === at) { planted.set(k, NaN); for (const fn of hear.plant) fn(k, null); } continue; } if (d > PLANT || abs(at - y1) < 3 || at === y1 || !hear.plant.length) continue; if (performance.now() > until) { left = true; continue; } planted.set(k, y1); const L = orchard(q); for (const fn of hear.plant) fn(k, L); } return left; }

  let cut = 1;      // brought down when the page asks for less
  let fences = null; get(mapFile('neighborhoods/rails.json'), 'json').then(list => { if (!dead && list.length) fences = mountRails({ THREE, group, level, list, reach: phone ? 140 : quality ? 330 : 220 }); }).catch(() => {});
  /** x, y in game feet, h feet above the street. Does about ms milliseconds of work, nearest first; true while work is left. */
  function follow(x, y, h, ms) { const t0 = performance.now(), late = () => performance.now() - t0 > ms; let left = false; const reach = FAR.far * cut;
    if (loading < 4) { const Q = []; for (const q of squares.values()) if (!q.state) { const d = gap(x, y, q.i, q.j, SQ); if (d < reach + 200) Q.push([d, q, mapFile(`neighborhoods/houses/houses_${q.k}.dat`), 'json', v => unpack(q, v)]); } for (const q of packs.values()) if (!q.state) { const d = gap(x, y, q.i, q.j, SQ); if (d < FAR.street + 300) Q.push([d - 1, q, modelFile(`neighborhood-streets/streets_${q.k}.mesh`), 'arrayBuffer', v => open(q, v)]); } Q.sort((a, b) => a[0] - b[0]); for (const [, ...a] of Q.slice(0, 4 - loading)) fetchInto(...a); left = Q.length > 0; }
    for (const q of [...pave.values()].map(q => (q.d = gap(x, y, q.i, q.j, CH, h), q)).sort((a, b) => a.d - b.d)) { if (q.d > FAR.street * cut) { show(q.m, false); show(q.v, false); if (q.d > FAR.street * 1.5) { drop(q, 'm'); drop(q, 'v'); } continue; } const kerb = q.d < (q.kerb === 2 ? FAR.kerb + 150 : FAR.kerb) ? 2 : q.d < (q.kerb ? FAR.full + 150 : FAR.full) || !q.plain ? 1 : 0; if (q.y !== YEAR.value) { q.y = YEAR.value; const h = look(q); if (q.m && h !== q.sig) q.stale = true; if (h !== q.told) q.retell = true; } if (q.retell && q.d < 1500) { if (late()) left = true; else { q.retell = false; for (const fn of hear.dropped) fn(q.i, q.j); tell(q); } } if (!q.m || q.kerb !== kerb || q.stale) { if (late()) { left = true; if (!q.m) continue; } else { q.stale = false; q.sig = look(q); if (q.v) drop(q, 'v'); drop(q, 'm'); q.m = lay(kerb ? q : q.plain, kerb === 2); q.kerb = kerb; if (!q.v) { q.v = skirt(q); if (q.v) stats.mb += size(q.v.geometry); } } } show(q.m, true); show(q.v, q.d < 2300); }
    for (const q of packs.values()) if (q.state === 2 && gap(x, y, q.i, q.j, SQ) > FAR.street * 1.5 + 4000) { q.state = 0; for (const c of [...pave.values()]) if (c.pack === q) { drop(c, 'm'); pave.delete(c.k); for (const fn of hear.dropped) fn(c.i, c.j); } }
    for (const q of squares.values()) if (q.state === 2 && gap(x, y, q.i, q.j, SQ) > FAR.far * 1.4 + 4000) { q.state = 0; for (const [k, s] of [...wide]) if (floor(s.i * WIDE / SQ) === q.i && floor(s.j * WIDE / SQ) === q.j) { drop(s, 'far'); for (const c of s.c.values()) { drop(c, 'hi'); drop(c, 'lo'); drop(c, 'box'); stats.houses -= c.b.length; } wide.delete(k); } }
    if (!walls) return true;
    for (const s of [...wide.values()].map(s => (s.d = gap(x, y, s.i, s.j, WIDE, h), s)).sort((a, b) => a.d - b.d)) {
      if (s.d > reach) { show(s.far, false); for (const c of s.c.values()) { show(c.hi, false); show(c.lo, false); } if (s.d > reach * 1.4) { drop(s, 'far'); for (const c of s.c.values()) { drop(c, 'hi'); drop(c, 'lo'); } } continue; }
      // the square changes from box shapes to houses piece by piece: every 600 ft piece has its own box version
      for (const c of s.c.values()) { c.d = gap(x, y, c.i, c.j, HOUSE, h); const want = c.d < (c.hi?.visible ? FAR.hi + 90 : FAR.hi) ? 'hi' : c.d < (c.lo?.visible ? FAR.lo + 150 : FAR.lo) ? 'lo' : 'box'; c.want = want; }
      const all = [...s.c.values()], near = all.some(c => c.want !== 'box');
      if (!near) { const deep = s.d > FAR.deep + (s.deep ? 0 : 300); if (!s.far || s.deep !== deep || old(s.far)) { if (late()) { left = true; } else { drop(s, 'far'); s.far = houses(all.flatMap(c => c.b), deep ? 4 : 3); s.deep = deep; } } if (s.far) { show(s.far, true); for (const c of all) { show(c.hi, false); show(c.lo, false); show(c.box, false); if (s.d > FAR.lo * 1.6) { drop(c, 'hi'); drop(c, 'lo'); drop(c, 'box'); } } continue; } }
      let ready = true; for (const c of all) { if (!c[c.want] || old(c[c.want])) { if (late()) { left = true; if (!c.hi && !c.lo && !c.box) ready = false; } else { drop(c, c.want); c[c.want] = houses(c.b, c.want === 'hi' ? 0 : c.want === 'lo' ? 1 : 2); } } }
      if (!ready && s.far) { show(s.far, true); for (const c of all) { show(c.hi, false); show(c.lo, false); show(c.box, false); } continue; }
      show(s.far, false); for (const c of all) { const k = c[c.want] ? c.want : c.hi ? 'hi' : c.lo ? 'lo' : 'box'; show(c.hi, k === 'hi'); show(c.lo, k === 'lo'); show(c.box, k === 'box'); if (c.hi) c.hi.castShadow = quality > 0 && c.d < 200; if (c.hi && c.d > FAR.hi * 3) drop(c, 'hi'); } }
    return left; }

  await lines; verges.hook(land, { other: (x, y) => dirtTo(x, y) > 0 ? 9 : -9, dug: 'ruts' }); rutted.join(land);
  // a made drive is laid on the ground, so the ground lies a little under it; at its edge both meet
  { const c0 = land.carve; land.carve = (x, y, c = 0) => { const v = c0(x, y, c), s = SEG.has(key(floor(x / 300), floor(y / 300))) ? street(x, y) : null; if (!s || !(s.flag & 8)) return v; const d = s.w - s.d; return d < .8 ? v : v + .05 + .6 * min(1, (d - .8) / 3.5); }; }
  // the roads' ruts and edges follow once the slider rests a moment: working them out takes longer than a frame has
  let due = 1e9; verges.setYear(now); rutted.setYear(now);
  /** move the slider: at once for everything already built, the rest follows in update(), nearest first */
  const setYear = y => { now = min(span[1] - .1, max(span[0], y)); const v = enc(now); if (v === YEAR.value) return; YEAR.value = v; due = 0; };
  const api = { group, setYear, get year() { return now; }, verges, rutted, level, street, top, stats, FAR,
    onStreets(fn) { hear.streets.push(fn); for (const q of pave.values()) { q.told = look(q); fn(corners(q)); } }, /* fn(i, j) when a street piece is let go */ onDrop(fn) { hear.dropped.push(fn); }, onTrees(fn) { hear.trees.push(fn); known.trees.forEach(fn); },
    /** fn(id, list): the trees of one square for the year shown, [{ at, kind, h, from, guess }]; fn(id, null) when they are far away */ onPlant(fn) { hear.plant.push(fn); for (const k of planted.keys()) planted.set(k, NaN); },
    /** 1 = everything, less = shorter reach on a slow machine */ setAmount(a) { cut = a; },
    update(dt, camera, ms = window.__land?.hold ? 1e9 : 4) { const x = camera.position.x, y = -camera.position.z, h = max(0, camera.position.y - level(x, y) - 60); due += dt; if (due > .2 && due < 1e8) { due = 1e9; verges.setYear(now); rutted.setYear(now); } const more = roadsNear(x, y, performance.now() + min(ms, 1.5)); api.busy = follow(x, y, h * 0.8, ms) || more || due < 1; if (verges.update(x, y, min(ms, 1.5))) api.busy = true; if (due > 1e8 && orchards(x, y, performance.now() + min(ms, 2))) api.busy = true; fences?.update(x, y, h); if (loading) api.busy = true; stats.triangles = stats.calls = 0; group.traverseVisible(o => { if (o.geometry) { stats.calls++; stats.triangles += (o.geometry.index ? o.geometry.index.count : 0) / 3 * (o.geometry.instanceCount !== undefined && o.geometry.isInstancedBufferGeometry ? o.geometry.instanceCount : 1); } }); },
    /** what a tapped house is and how much of it is known */
    about(hit) { const o = hit.object.userData.own; if (!o) return null; let b = o[0][1]; for (const [s, q] of o) if (hit.faceIndex >= s) b = q; if (!stands(b, YEAR.value)) return null; const name = [b.nm, `${b.no || ''} ${b.street}`.trim()].filter(Boolean).join(', '), look = 'Walls, windows and porch are a guess from photographs of similar buildings.';
      return { name, text: K.INFO[b.nm] || (b.how === 3 ? `The government survey of 1899 draws this side of the street as built, but none of the houses the city still knows stood here then. So a house stood here that was gone by about ${floor(1800 + b.to / 10)}. That there was one is on record; its lot, its ${b.st} floor${b.st > 1 ? 's' : ''}, its look and both years are guesses.` : b.how === 1 ? `A building stood here in 1926 (government survey from air photographs) and is gone today. Its place and depth come from that map; how the row was divided, its ${b.st} floors and its front are guesses from the houses still standing nearby.` : b.how === 2 ? `True outline and place. The city has no year for it, but the 1926 survey shows a building here. ${look}` : `Built ${b.guess ? `about ${b.yr} (the city's record says ${b.rec}, a round figure)` : b.rec}, ${b.st} floor${b.st > 1 ? 's' : ''}: true outline and place from city records. ${look}`) }; },
    dispose() { dead = true; scene.remove(group); group.traverse(o => { o.geometry?.dispose(); }); walls?.dispose(); shade.dispose(); paving.dispose(); wide.clear(); } };
  return api;
}

export { LIGHT, mount, span };
