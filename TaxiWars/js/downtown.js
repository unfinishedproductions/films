// Downtown in 1928: blocks, streets, river walls and bridges.
import { mapFile, textureFile, modelFile } from './files.js';
import { moment } from './moment.js';

// Downtown Chicago in 1928 for the shared land. Built by pack.py from the photo map; the numbers in t/ and tex/ are its finished surfaces.
// Ground, water, sky, light and plants belong to the page. See README.md.
const FAC = /* glsl */`
float cv(float d,float h,float e){return clamp((h-abs(d))/e+.5,0.,1.)*min(1.,2.*h/e+.15);}               // coverage of a thin line
float bx(float x,float a,float b,float e){return clamp((x-a)/e+.5,0.,1.)*clamp((b-x)/e+.5,0.,1.);}
float h1(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.13);}
vec3 wallc(float sty,float s){if(sty>1.5)return sty>2.5?vec3(.42,.40,.37):vec3(.50,.47,.40);
 if(sty<.5)return s<.34?vec3(.47,.27,.21):s<.6?vec3(.53,.33,.25):s<.78?vec3(.40,.24,.20):s<.9?vec3(.60,.47,.34):vec3(.44,.36,.31);
 return s<.35?vec3(.78,.73,.63):s<.6?vec3(.70,.64,.53):s<.8?vec3(.66,.52,.38):vec3(.60,.42,.33);}
// what the rooms behind the windows send out, linear; each window has its own number, near and far. dot e, spacing s, half a window h, middle of the first one m, how many n
vec3 dtLit;
#ifdef WINDOW_LIGHT
vec3 windowLight(vec2 id,float kind);vec3 windowMean(float kind); // from js/sky.js, farther down in the shader
#endif
void lights(vec2 p,vec2 e,vec2 s,vec2 h,vec2 m,vec2 n,vec2 k,float seed,float area,float kind){
#ifdef WINDOW_LIGHT
 vec3 all=windowMean(kind);if(all.r<=0.||area<=0.)return;vec2 q=(p-m)/s,i0=floor(q+.5);float far=max(e.x/s.x,e.y/s.y);vec3 sum=vec3(0.);e=max(e,.05);
 if(far<2.){vec2 r=step(s-2.*h,e);for(float a=-r.x;a<=r.x;a++)for(float b=-r.y;b<=r.y;b++){vec2 i=i0+vec2(a,b);if(i.x<0.||i.y<0.||i.x>=n.x||i.y>=n.y)continue;
   if(k.x>1.5&&(h1(vec2(i.x+seed,3.))<(k.y>8.?.52:.76)||h1(vec2(i.x+seed,i.y))<.10))continue;
   vec2 c=abs(p-m-i*s),o=clamp(min(c+e*.5,h)-max(c-e*.5,-h),0.,1e3)/e;sum+=o.x*o.y*windowLight(vec2(i.x+floor(seed*5.),i.y*3.+floor(seed)),kind);}}
 dtLit=mix(sum,all*area,smoothstep(1.,2.,far));
#endif
}
// the lit room behind a window, seen from where one stands: ceiling with its lamp, walls, picture and door, and whatever stands along the wall; about .8 on average
float room(vec2 q,vec3 v,float W,float C,float D,vec2 id){
 vec3 d=vec3(v.xy,max(-v.z,.05));d+=vec3(equal(d,vec3(0.)))*1e-4;q.x=clamp(q.x,-W,W);float tx=((d.x>0.?W:-W)-q.x)/d.x,ty=((d.y>0.?C:0.)-q.y)/d.y,tz=D/d.z,t=min(tx,min(ty,tz)),r=h1(id+3.7),r2=h1(id*1.3+8.1);vec3 h=vec3(q,0.)+d*t;
 float lamp=length((h-vec3(0.,C,D*.5))*vec3(1.,.8,1.)),o=.52+1.5/(1.+lamp*lamp*.16);
 if(t==ty)return d.y>0.?o*1.3+1.5*smoothstep(1.5,.9,lamp):o*.5;
 float u=t==tx?h.z-D*.5:h.x,wd=t==tx?D*.5:W;o*=t==tx?.72:.86;o*=.78+.22*smoothstep(0.,C,h.y);
 float e=.12,pic=bx(u,(r-.6)*wd,(r-.6)*wd+1.6+1.4*r2,e)*bx(h.y,4.6,6.8,e),low=bx(u,-wd*(.2+.7*r2),wd*(.1+.8*r),e)*bx(h.y,-1.,2.6+2.6*step(.55,r2)*r+.6*step(.5,fract(u*.9+r)),e);
 return 1.38*o*(1.-.45*pic)*(1.-.62*low)*(1.-.35*smoothstep(1.2,0.,wd-abs(u)));
}
// ---- streets that go down (the same slopes as DIPS in riverfront.js): the houses along them were there before the drive, so their own fronts stand on the low street
vec2 dO,dT;float dB,dK=0.,dS=0.,dX=0.;int dR=0; // dK: how far the street lies below the foot of this wall as it was built, dS its slope (raise)
float zE(float t){t=clamp(t,0.,1.);const float r=.24,m=1./(1.-r);return t<r?m*t*t/(2.*r):t>1.-r?1.-m*(1.-t)*(1.-t)/(2.*r):m*(t-r*.5);}
bool inB(vec2 q,float x0,float y0,float x1,float y1){return q.x>x0&&q.x<x1&&q.y>y0&&q.y<y1;}
int lowStreet(vec2 q){if(q.x>430.||q.x<-2690.||q.y<-640.||q.y>525.)return 0;
 if(q.x>312.&&q.y<111.){if(inB(q,312.,-271.,403.,-179.))return 6;float e=q.y>0.?390.5:q.y>-338.?394.8-.0185*q.y:402.5-.0418*(q.y+341.);return q.x>e&&q.x<e+6.?6:0;}if(q.y<-206.)return 0;
 if(q.y<107.){if(inB(q,39.,-206.,73.,106.)||inB(q,-178.,-65.,41.,-30.))return 1;if(inB(q,-471.,-80.,-441.,105.)||inB(q,-613.,-78.,-272.,-30.)||inB(q,-491.,-78.,-440.,-9.))return 2;
  if(inB(q,-1337.,-79.,-1304.,103.)||inB(q,-1466.,-90.,-1144.,-41.)||inB(q,-1249.,-109.,-1223.,-75.)||inB(q,-1360.,-36.,-1336.,-10.))return 3;if(inB(q,-2549.,-93.,-2523.,85.)||inB(q,-2677.,-93.,-2349.,-60.))return 4;return 0;}
 if(inB(q,312.,111.,389.,172.))return 6;
 if(inB(q,-52.,271.5,57.,335.)||inB(q,31.,174.,56.6,372.)||inB(q,120.,489.,188.,522.))return 5;vec2 a=vec2(dot(q-vec2(57.2,365.),vec2(.5277,.8494)),dot(q-vec2(57.2,365.),vec2(-.8494,.5277))),b=vec2(dot(q-vec2(-52.,275.),vec2(-.831,.556)),dot(q-vec2(-52.,275.),vec2(.556,.831)));
 return (a.x>-110.&&a.x<146.&&a.y>1.&&a.y<38.)||(b.x>-12.&&b.x<104.&&b.y>1.&&b.y<21.5)?5:0;}
float lowRel(float px){if(dR==0)return min(0.,dK+dS*(px-dX));vec2 q=dO+dT*px;float x=q.x,y=q.y,s=0.;
 if(dR==1){s=mix(20.26+(59.7-x)*.0175*(1.-zE((y+203.)/60.)),6.3,zE((y+203.)/306.));if(x<40.)s=mix(s,20.47,zE((40.-x)/215.));}
 else if(dR==2){s=mix(16.2,6.3,zE((y+34.)/134.));if(x<-470.&&y<-5.)s=mix(s,18.81,zE((-489.-x)/122.));else if(x>-440.&&y<0.)s=mix(s,20.28,zE((x+439.)/164.));}
 else if(dR==3){s=mix(15.6,6.3,zE((y+34.)/134.));if(x<-1337.&&y<-7.)s=mix(s,18.33,zE((-1361.-x)/103.));else if(x>-1303.&&y<0.)s=mix(s,18.29,zE((x+1303.)/152.));}
 else if(dR==4){s=mix(16.4,6.3,zE((y+54.)/136.));if(x<-2549.&&y<-57.)s=mix(s,18.85,zE((-2549.-x)/125.));else if(x>-2523.&&y<-40.)s=mix(s,18.51,zE((x+2520.)/158.));}
 else if(dR==5){float u=max(0.,y-173.),r=5.7*(1.-exp(-u*u/(u+14.)/62.));s=6.5+r+(9.85-r)*zE((x-106.)/83.);}
 else s=y<60.?7.:6.4;
 return min(0.,s-dB);}
vec3 facade(vec2 p,float L,float H,float cls,float sty,float seed,float nf,vec2 fe,vec3 vd,float near){
 float s1=h1(vec2(seed,1.7)),s2=h1(vec2(seed,9.1)),s3=h1(vec2(seed,4.3)),s4=h1(vec2(seed,6.6));
 float ex=max(fwidth(p.x),.004),ey=max(fwidth(p.y),.004);vec3 wc=wallc(sty,s1),trim=sty<.5?mix(vec3(.66,.60,.50),wc*1.12,step(.6,s2)):wc*1.09;
 vec3 iron=vec3(.10,.095,.09);float gz=step(.5,sty)*step(sty,1.5)*step(.5,cls)*step(cls,1.5);if(gz>.5){wc=mix(vec3(.74,.67,.52),vec3(.66,.61,.52),s1);trim=vec3(.60,.55,.48);}
 // masonry: coursing close up, slow weathering at any range
 float br=(sty<.5||gz>.5)?.23:1.5;float cr=1.-smoothstep(br*.10,br*.34,ey);wc*=1.-.16*cr*step(.84,fract(p.y/br));wc*=.94+.10*h1(floor(vec2(p.x*(sty<.5?1.4:.35),p.y/br)))*cr+.05*h1(floor(p*vec2(.12,.07)))-.05*cr;
 float rs=step(fe.x,-1.5);float g=rs>.5?3.2:nf>1.5?(cls<.5?15.5:13.):min(H-3.,14.),fh=rs>.5?(H-3.8)/nf:nf>1.5?(H-3.6-g)/(nf-1.):12.4;
 float top=H-3.4,glow=.66;vec3 c=wc,shop=vec3(0.);
 float up=step(g,p.y),kf=lowRel(p.x),kd=smoothstep(-3.,-1.,kf);
 // window grid
 float chi=step(.5,sty)*step(.55,s3)*step(cls,.5);float bw=chi>.5?17.:mix(8.6,11.8,s2);float nb=max(1.,floor(L/bw+.5)),b=L/nb;
 float ix=floor(p.x/b),fx=(fract(p.x/b)-.5)*b;if(up<.5&&kf<-3.&&nf>1.5&&rs<.5&&L>6.5&&g+floor((p.y-g)/fh)*fh+2.2>lowRel((ix+.5)*b)+(cls<.5?14.4:11.2))up=1.;float iy=up>.5?floor((p.y-g)/fh):-1.;float fy=up>.5?p.y-g-iy*fh:p.y;
 float hw=chi>.5?b*.385:cls>.5?1.75:b*mix(.19,.235,s4),y0=2.7,y1=up>.5?min(fh-1.9,y0+mix(6.2,7.4,s4)):0.;
 float have=up*step(6.5,L)*step(p.y,top);if(cls>1.5)have*=step(nf>8.?.52:.76,h1(vec2(ix+seed,3.)))*step(.10,h1(vec2(ix+seed,iy)));if(nf<1.5&&rs<.5)have=0.;
 float arch=(sty<.5&&s4>.52&&cls<.5)?1.15:0.;float yt=y1-arch*(fx/hw)*(fx/hw);
 float w=bx(fx,-hw,hw,ex)*bx(fy,y0,yt,ey)*have;
 float cov=have*(2.*hw/b)*((y1-y0)/fh);
 if(w>.001){ // look into the opening: jamb, sill and head first, then sash and glass set back in the wall
  float d=(sty<.5?.62:.85);vec2 q=vec2(fx,fy)+clamp(vd.xy/max(-vd.z,.12),-3.,3.)*d*near;
  float inx=bx(q.x,-hw,hw,ex*1.5),iny=bx(q.y,y0,yt,ey*1.5);vec3 rev=wc*(q.y>yt?.42:q.y<y0?.95:.62);
  float rr=h1(vec2(ix*3.1+seed,iy*7.7+2.)),sh=step(.35,rr)*(rr*.75)*(y1-y0);
  vec3 gl=mix(vec3(.085,.095,.10),vec3(.30,.33,.34),.18+.35*clamp(vd.y*1.2+.3,0.,1.)*h1(vec2(iy,ix+seed)));
  gl=mix(gl,vec3(.60,.56,.44)*(.75+.3*h1(vec2(ix,iy+seed))),bx(q.y,yt-sh,yt+1.,ey)*.85);
  float fr=max(cv(q.y-(y0+y1)*.5,.13,ey),max(1.-bx(q.x,-hw+.2,hw-.2,ex),1.-bx(q.y,y0+.2,yt-.2,ey)));
  if(chi>.5)fr=max(fr,max(cv(q.x-hw*.5,.17,ex),cv(q.x+hw*.5,.17,ex)));else if(s2>.5)fr=max(fr,cv(q.x,.08,ex));
  vec3 fc=sty<.5?mix(vec3(.62,.58,.48),vec3(.20,.23,.19),step(.5,s3)):vec3(.28,.26,.22);gl=mix(gl,fc,fr*.9);
  vec3 o=mix(rev,gl,inx*iny);c=mix(c,o,w);
  float shade=bx(q.y,yt-sh,yt+1.,ey);glow=mix(inx*iny*(1.-fr*.9)*mix(near>0.?room(q,vd,min(hw+2.2,b*.5-.3),fh-1.1,12.,vec2(ix+seed,iy)):.8,.50+.16*smoothstep(yt-sh,yt,q.y),shade),.66,1.-near*(1.-smoothstep(.10,.45,max(ex,ey))));}
 if(gz>.5&&nf>4.){float b4=mod(p.y-g,fh*4.);c=mix(c,trim*1.05,bx(b4,fh*4.-1.5,fh*4.-.1,ey)*up*step(p.y,top));c=mix(c,trim*.7,cv(b4-fh*4.+1.6,.12,ey)*up*step(p.y,top));}
 // sill, lintel and the shadow they throw
 float sill=bx(fx,-hw-.45,hw+.45,ex)*have;c=mix(c,trim,sill*bx(fy,y0-.55,y0,ey)*.9);c=mix(c,c*.72,sill*bx(fy,y0-1.0,y0-.55,ey));
 c=mix(c,trim*.97,bx(fx,-hw-.3,hw+.3,ex)*have*bx(fy,arch>0.?yt:y1,(arch>0.?yt:y1)+.75,ey)*step(.3,s3)*.85);
 if(cls>.5&&cls<1.5&&sty<.5&&s3<.45){float sx=abs(fx)-hw-.95;c=mix(c,vec3(.19,.22,.19),bx(sx,-.85,.85,ex)*bx(fy,y0,y1,ey)*have*.9);}  // iron shutters on alley walls
 // piers on the tall 1920s fronts, belt course above the shops, panelled frieze under the cornice
 if(sty>.5&&nf>9.&&cls<.5)c*=1.+.07*bx(abs(fx),b*.40,b*.5,ex)*up;
 float belt=cv(p.y-g+.5,.55,ey)*step(1.5,nf)*step(cls,.5)*kd;c=mix(c,trim*1.03,belt);c=mix(c,c*.7,cv(p.y-g+1.4,.35,ey)*step(1.5,nf)*step(cls,.5)*kd);
 if(nf>5.5&&cls<.5)c=mix(c,trim,cv(p.y-(H-3.6-fh)+.2,.35,ey)*.8);
 // ground floor: shop fronts on streets, loading doors on alleys
 if(rs<.5&&up<.5&&nf>1.5&&cls<1.5&&L>9.){float nb2=max(1.,floor(L/(cls<.5?18.:26.)+.5)),b2=L/nb2,i2=floor(p.x/b2),x2=(fract(p.x/b2)-.5)*b2,r2=h1(vec2(i2+seed,3.3)),hw2=b2*.5-1.15,py=p.y-lowRel((i2+.5)*b2);
  if(cls<.5){float in2=bx(x2,-hw2,hw2,ex);vec3 sg=mix(vec3(.13,.15,.13),vec3(.35,.12,.10),step(.6,r2));sg=mix(sg,vec3(.55,.48,.33),step(.85,r2));
   vec3 gls=mix(vec3(.12,.125,.12),vec3(.40,.37,.29),.25+.45*h1(vec2(floor(p.x*.7),i2+seed))*smoothstep(1.,7.,py));
   gls=mix(gls,vec3(.30,.27,.22),max(cv(py-8.6,.16,ey),max(cv(abs(x2)-hw2*.42,.12,ex),1.-bx(py,2.,11.,ey)*1.)*1.));
   float door=bx(x2,-1.7,1.7,ex)*bx(py,0.,8.6,ey);gls=mix(gls,vec3(.10,.085,.07),door*.85);
   vec3 sf=mix(gls,sg,bx(py,11.,13.7,ey));float lt=step(.45,h1(vec2(floor(p.x*1.15),i2*7.+seed)))*bx(py,11.9,12.9,ey)*(1.-smoothstep(.12,.5,ex));sf=mix(sf,vec3(.80,.74,.58),lt*.8);
   c=mix(c,sf,in2*bx(py,.6,13.7,ey));
#ifdef WINDOW_LIGHT
   shop=windowLight(vec2(i2+floor(seed*5.),977.),2.)*in2*bx(py,2.,11.,ey)*(1.-door*.7)*(1.-.85*max(cv(py-8.6,.16,ey),cv(abs(x2)-hw2*.42,.12,ex)))*mix(.42,room(vec2(x2,py),vd,hw2+.6,11.6,9.,vec2(i2,seed)),near*(1.-smoothstep(.25,.9,max(ex,ey))));
#endif
  }
  else{float in2=bx(x2,-min(hw2,4.6),min(hw2,4.6),ex)*bx(py,.5,10.5,ey);c=mix(c,vec3(.17,.17,.15)*(1.-.25*cv(fract(x2)-.5,.06,ex)),in2*step(.25,r2)*.92);}}
 if(rs<.5&&nf<1.5&&cls<1.5){float b3=L/max(1.,floor(L/16.+.5)),x3=(fract(p.x/b3)-.5)*b3,py=p.y-lowRel((floor(p.x/b3)+.5)*b3);c=mix(c,vec3(.17,.17,.15),bx(x3,-b3*.33,b3*.33,ex)*bx(py,1.,min(9.5,H-4.),ey)*.85);}
 // blind when the grid gets finer than the screen: same average tone, no shimmer
 if(rs>.5&&cls<.5){float dx=p.x-L*(s3<.5?.76:.24);c=mix(c,trim,bx(dx,-2.9,2.9,ex)*bx(p.y,0.,11.6,ey));c=mix(c,vec3(.12,.09,.07),bx(dx,-1.7,1.7,ex)*bx(p.y,3.4,10.6,ey));}
 // too small to be drawn one by one: the average of wall, glass, shades, frames and sills, so that a front keeps its tone at any distance
 float chance=cls>1.5?(nf>8.?.43:.22):1.,area=chance*step(6.5,L)*(nf<1.5&&rs<.5?0.:1.)*(2.*hw/b)*((y1-y0-arch*.33)/fh);
 vec3 pane=mix(vec3(.085,.095,.10),vec3(.30,.33,.34),.18+.17*clamp(vd.y*1.2+.3,0.,1.));pane=mix(mix(pane,vec3(.54,.50,.40),.28),sty<.5?vec3(.40,.40,.34):vec3(.28,.26,.22),.21);
 vec3 avg=pow(mix(mix(pow(wc,vec3(2.2)),pow(pane,vec3(2.2)),area),pow(trim,vec3(2.2)),min(.4,area*.20)),vec3(1./2.2));c=mix(c,avg,smoothstep(.30,.62,max(ex/b,ey/fh))*up*step(p.y,top));
 lights(p,vec2(ex,ey),vec2(b,fh),vec2(hw,(y1-y0)*.5),vec2(b*.5,g+(y0+y1)*.5),vec2(nb,floor((top-g-y0)/fh)+1.),vec2(cls,nf),seed,area,s3>.82?3.:1.);dtLit=dtLit*glow*up+shop;
 // fire escape and balcony, painted flat; close by the real ironwork stands in front of it
 if(fe.x>=0.&&p.y>g-1.){float du=p.x-fe.x,k=0.;float n_=floor((p.y-g)/fh),fq=p.y-g-n_*fh;if(p.y<top){k=max(cv(fq-2.1,.22,ey)*bx(du,-6.,6.,ex),max(cv(fq-5.0,.10,ey)*bx(du,-6.,6.,ex),cv(abs(du)-5.95,.09,ex)*bx(fq,2.1,5.,ey)));
   float dir=mod(n_,2.)<.5?1.:-1.;k=max(k,cv((fq-2.1)-(dir*du+5.)/10.*fh*1.0,.30,ey+ex)*bx(du,-5.,5.,ex)*.85);k=max(k,.16*bx(fq,2.1,5.,ey)*bx(du,-6.,6.,ex));}
   c=mix(c,iron,k*.95);}
 if(fe.y>.5){float n_=floor((p.y-g)/fh);if(n_==1.||n_==nf-3.){float m=1.-step(.5,mod(ix+.5*mod(nb,2.)+.25,3.)-1.0)*0.;float on=step(abs(mod(ix-floor(nb*.5),3.)),.1);c=mix(c,trim*1.05,on*bx(fx,-hw-1.,hw+1.,ex)*bx(fy,1.6,2.3,ey)*1.);c=mix(c,c*.55,on*bx(fx,-hw-1.,hw+1.,ex)*bx(fy,.9,1.6,ey));}}
 return c;}
vec3 solid(float k,vec3 p){float e=max(fwidth(p.y),.01);if(k<10.5)return vec3(.66,.61,.52);if(k<11.5)return vec3(.36,.29,.22)*(1.-.3*cv(fract((p.x+p.z)*.8)-.5,.08,e*2.));if(k<12.5)return vec3(.20,.20,.19);if(k<13.5)return vec3(.47,.31,.25);if(k<14.5)return vec3(.27,.26,.24);if(k<15.5)return vec3(.56,.52,.44);return vec3(.45,.46,.43)*(1.-.12*cv(fract(p.y*.8)-.5,.1,e*2.));}`;
const DECK = /* glsl */`uniform sampler2D lm,nz;uniform float dk,dd;varying vec3 wp;varying vec4 cc;
float soot(vec3 p,float d){float a=texture2D(nz,p.xz*.0043+p.y*.0021).r,b=texture2D(nz,vec2((p.x+p.z)*.021,p.y*.0032)).g,c=texture2D(nz,vec2((p.x-p.z)*.047,p.y*.041)).b;return 1.+.20*(a-.5)+(.22*(b-.5)+.20*(c-.5))*exp(-d/700.);}
float hs(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
vec3 lin(vec3 c){return pow(clamp(c,0.,1.),vec3(2.2));}
`;
// landmark towers by the river: q.x along the wall, q.y its length, q.z which tower. Up close 1..7 get their own windows, counted on their photographed walls; 9 keeps the photo with firmer edges
const TOWER = /* glsl */`vec3 dtLit;
#ifdef WINDOW_LIGHT
vec3 windowLight(vec2 id,float kind);vec3 windowMean(float kind);
#endif
float bic(vec2 u){vec2 S=vec2(textureSize(a,0)),p=u*S-.5,f=fract(p);p-=f;vec2 A=f*f,B=A*f,w0=(1.-3.*f+3.*A-B)/6.,w1=(4.-6.*A+3.*B)/6.,w3=B/6.,w2=1.-w0-w1-w3,s0=w0+w1,s1=w2+w3,p0=(p-.5+w1/s0)/S,p1=(p+1.5+w3/s1)/S;return s0.y*(s0.x*textureLod(a,p0,0.).r+s1.x*textureLod(a,vec2(p1.x,p0.y),0.).r)+s1.y*(s0.x*textureLod(a,vec2(p0.x,p1.y),0.).r+s1.x*textureLod(a,p1,0.).r);}
float bx(float d,float h,float e){return clamp((h-abs(d))/max(e,.02)+.5,0.,1.);}
float hw(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
float crisp(float t,vec2 u,float d){float n=1.-smoothstep(260.,700.,d);if(n<.01)return t;float s=bic(u),b=textureLod(a,u,3.2).r,e=s-b,w=max(.02,fwidth(e)*.9);return mix(t,mix(min(s,b-.05)*.80,max(s,b*.98),smoothstep(-w,w,e+.012)),n*.7);}
float tower(float t,vec2 u,vec3 q,float z,float d){int I=int(q.z+.5);if(I<1)return t;if(I>8)return crisp(t,u,d);
float B=16.6,N=2.,ww=5.,wh=7.2,fh=12.,c0=222.,lo=85.,hi=236.,sd=.80,pd=.10,ba=.56,gp=6.6;
if(I==2){B=14.6;N=3.;ww=2.9;wh=7.;fh=11.7;c0=236.;lo=62.;hi=462.;sd=.96;pd=.05;ba=.64;gp=4.;}
if(I==3){B=16.;N=3.;ww=3.7;wh=6.8;fh=11.2;c0=312.;lo=112.;hi=402.;sd=.90;pd=.06;ba=.60;gp=4.9;}
if(I==4){B=8.1;N=1.;ww=4.1;wh=6.6;fh=10.9;c0=240.;lo=92.;hi=294.;sd=.90;pd=.06;ba=.60;gp=0.;}
if(I==5){B=14.2;N=2.;ww=4.3;wh=7.8;fh=12.4;c0=259.;lo=92.;hi=344.;sd=.66;pd=.16;ba=.50;gp=5.1;}
if(I==6){B=8.3;N=1.;ww=3.8;wh=6.;fh=11.6;c0=123.;lo=20.;hi=462.;sd=1.;pd=0.;ba=.66;gp=0.;if(z>137.&&z<176.)return crisp(t,u,d);}
if(I==7){B=8.9;N=1.;ww=4.3;wh=6.4;fh=10.35;c0=217.;lo=88.;hi=290.;sd=.94;pd=.04;ba=.56;gp=0.;}
if(z>hi)return mix(min(.62,textureLod(a,u,5.).r*1.1),t,.12)*(1.-.10*(1.-bx(fract(z/1.3)-.5,.47,fwidth(z)/1.3))*(1.-smoothstep(.05,.35,fwidth(z))));
float ex=fwidth(q.x),ez=fwidth(z),nb=max(1.,floor(q.y/B+.5)),b=q.y/nb,i=floor(q.x/b),x=q.x-(i+.5)*b,b0=mix(ba,textureLod(a,u,5.).r*1.12,.45),o=max(b0,.34);
o*=1.+.05*(hw(floor(vec2(q.x/2.6+.5*mod(floor(z/1.3),2.),z/1.3)))-.5)*(1.-smoothstep(60.,260.,d));o*=1.-.10*(1.-bx(fract(z/1.3)-.5,.47,ez/1.3))*(1.-smoothstep(.05,.35,ez));
if(z>lo){float zz=z-c0+fh*.5,f=floor(zz/fh),y=zz-(f+.5)*fh,W=0.,S=0.,k=0.,xw=0.;for(float j=0.;j<N;j++){float m=x-(j-(N-1.)*.5)*gp,e=bx(m,ww*.5*min(1.,b/B),ex);if(e>W){W=e;xw=m;k=j;}}
float in_=bx(x,b*.5-2.,ex);if(N>1.)o=mix(o*(1.+pd),o*sd,in_*(1.-0.));if(N>1.){for(float j=0.;j<N-1.;j++){float m=x-(j-(N-2.)*.5)*gp;o*=1.+.16*bx(m,.55,ex);}}
o*=1.-.22*bx(x+b*.5-2.35,.35,ex)*step(1.5,N);W*=step(lo,c0+(f-.5)*fh);float V=bx(y,wh*.5,ez),r=hw(vec2(i*7.+k+q.y,f)),g=.13+.10*r+.06*(y/wh);float bl=step(.45,fract(r*7.3));g=mix(g,.42+.16*fract(r*3.7),bl*bx(y-wh*.5,wh*(.18+.55*fract(r*5.1)),ez));
g=mix(g,.36,max(bx(y,.16,ez),bx(abs(xw)-ww*.5,.18,ex)));g*=1.-.45*max(bx(y-wh*.5,.55,ez),bx(xw+ww*.5,.4,ex));o*=1.+.20*W*bx(y+wh*.5+.45,.4,ez)-.18*W*bx(y+wh*.5+1.15,.35,ez);W*=step(lo,c0+(f-.5)*fh)*step(c0+(f+.5)*fh,hi+3.);float sx=N>1.?gp:b,kx=smoothstep(.35,.8,ex/sx),kz=smoothstep(.35,.8,ez/fh),mx=min(1.,N*ww/b);W=mix(W,mx*step(lo,z),kx);V=mix(V,wh/fh,kz);g=mix(g,.27,max(kx,kz));o=mix(o,g,W*V);
#ifdef WINDOW_LIGHT
vec3 all_=windowMean(1.);if(all_.r>0.){float far=max(ex/b,ez/fh);vec3 S_=vec3(0.);vec2 e_=max(vec2(ex,ez),.05);if(far<2.)for(float j=0.;j<N;j++){vec2 c_=abs(vec2(x-(j-(N-1.)*.5)*gp,y)),h_=vec2(ww*min(1.,b/B),wh)*.5,o_=clamp(min(c_+e_*.5,h_)-max(c_-e_*.5,-h_),0.,1e3)/e_;S_+=o_.x*o_.y*windowLight(vec2(i*7.+j+floor(q.y),f*3.+q.z*97.),1.);}
dtLit=mix(S_,all_*mx*wh/fh,smoothstep(.8,1.8,far))*.66*step(lo,c0+(f-.5)*fh);}
#endif

o*=1.+.14*bx(z-lo-2.,1.4,ez)-.20*bx(z-lo+.3,.9,ez);}
else{float s=16.;nb=max(1.,floor(q.y/s+.5));b=q.y/nb;i=floor(q.x/b);x=q.x-(i+.5)*b;float top=lo-9.,W=bx(x,b*.33,ex);for(float j=0.;j<8.;j++){float a0=j<.5?16.:34.+(j-1.)*15.,a1=j<.5?30.:a0+11.;if(a1>top)break;float y=z-(a0+a1)*.5,h=(a1-a0)*.5,r=hw(vec2(i+q.y,j+91.)),g=.13+.10*r;g=mix(g,.38,max(max(bx(abs(x)-b*.11,.2,ex),bx(y-h*.35,.2,ez)),bx(abs(x)-b*.33,.25,ex)));g*=1.-.4*bx(y-h,.7,ez);o=mix(o,g,W*bx(y,h,ez));}o*=1.-.16*bx(z-32.,.8,ez)+.10*bx(z-33.6,.8,ez);}
return o;}`;
// each returns the painted colour (as on a photograph) of one kind of surface; g is the way it faces, d how far off it is
const KIND = {
  F: { at: { fa: [4, 'Int16', 8], fb: [4, 'Int16', 16], fc: [4, 'Int16', 24], fe: [4, 'Int16', 32] }, head: FAC + 'uniform sampler2D a,c,a2,c2;varying vec4 A,C;flat varying vec4 B,F;varying float kR;', vary: 'attribute vec4 fa,fb,fc,fe;varying vec4 A,C;flat varying vec4 B,F;varying float kR;',
    set: 'A=fa/8.;B=fb/64.;C=vec4(fc.xy/32767.,fc.z/64.,fc.w/32767.);F=vec4(fe.x/32767.,fe.yz/8.,0.);kR=fe.w/64.;{vec2 q=vec2(wp.x,-wp.z);if(wp.y>6.&&wp.y<19.7&&((q.y<108.&&q.y>-207.&&((q.x>-180.&&q.x<78.)||(q.x>-615.&&q.x<-270.)||(q.x>-1468.&&q.x<-1142.)||(q.x>-2679.&&q.x<-2347.)))||(q.y>170.&&q.y<526.&&q.x>-142.&&q.x<192.)||(q.y>105.&&q.y<178.&&q.x>308.&&q.x<392.))){wp.y-=12.;A.y-=12.;mvPosition.xyz-=(viewMatrix*vec4(0.,12.,0.,0.)).xyz;gl_Position=projectionMatrix*mvPosition;}}',
    col: `float cls=floor(B.x+.5);vec2 N=vec2(C.w,F.x);if(cls<8.5)g=vec3(N.x,0.,-N.y);bool in_=false;if(dot(g,v)<0.){g=-g;in_=cls<8.5;}float near=1.-smoothstep(420.,900.,d);
if(cls<8.5){vec3 t=vec3(-N.y,0.,-N.x),vd=vec3(dot(-v/d,t),-v.y/d,dot(-v/d,g));dT=vec2(-N.y,N.x);dO=vec2(w.x,-w.z)-dT*A.x;dB=w.y-A.y;dR=in_?0:lowStreet(vec2(w.x,-w.z)+N*3.);{float a=dFdx(A.x),b=dFdy(A.x);dK=kR;dX=A.x;dS=max(abs(a),abs(b))<1e-6?0.:clamp(abs(a)>abs(b)?dFdx(kR)/a:dFdy(kR)/b,-.3,.3);}col=in_?wallc(B.y,.5)*.8:facade(A.xy,A.z,A.w,cls,floor(B.y+.5),B.z,floor(B.w+.5),F.yz,vd,near);float fo=A.y-lowRel(A.x);col*=.84+.16*smoothstep(0.,26.,fo);if(dR>0)col*=1.-.30*smoothstep(3.2,0.,fo+.9*hs(floor(w.xz*.8)));}
else if(cls<9.5){float n=hs(floor(w.xz*.7)),k=exp(-d/300.),e=max(fwidth(w.x),fwidth(w.z));col=vec3(.33,.31,.285)*(1.+.22*(B.z*2.-1.))*(.96+.09*n*k);col*=1.-.18*cv(fract(w.x/19.)-.5,.012,e/19.)-.10*cv(fract(w.z/31.)-.5,.008,e/31.);}
else col=solid(cls,w);
if(C.x>=0.){bool s2=C.z>.5,wl=cls<8.5;float ph=s2?texture2D(a2,C.xy).r:texture2D(a,C.xy).r,av=s2?textureLod(a2,C.xy,5.).r:textureLod(a,C.xy,5.).r,lf=s2?textureLod(a2,C.xy,3.).r:textureLod(a,C.xy,3.).r,k=.5,ct=floor((C.z>.5?texture2D(c2,C.xy).r:texture2D(c,C.xy).r)*255./20.+.5);if(ct>.5&&wl){ph=min(1.,ph*clamp(.42/max(av,.05),1.,2.4));col*=mix(1.,clamp(lf/max(av,.05),.72,1.25),.6);} // the camera's shade is lifted, and near by the photo only stains the drawn wall
if(ct>.5&&!wl)col=mix(col,wallc(B.y,.45)*(.24+1.18*ph)*1.25,.35+.55*k);}` },
  P: { at: { pu: [2, 'Uint16', 8, 1], pc: [4, 'Uint8', 12] }, head: 'uniform sampler2D a,gu,gl;varying vec2 u;varying vec4 q;', vary: 'attribute vec2 pu;attribute vec4 pc;varying vec2 u;varying vec4 q;', set: 'u=pu;q=vec4(pc.rgb/255.,pc.a);',
    col: `float k=floor(q.w+.5),t=texture2D(a,u).r;bool under=g.y<-.5;if(k>5.5)t=mix(.36*(.93+.10*hs(floor(w.xz*.7))),t,.45);
else if(g.y>.6&&k>1.5){vec2 gp=vec2((w.x+3140.)/4240.,(-w.z+320.)/2280.);bool low=k>3.5||(k<2.5&&w.y<30.);float gt=low?texture2D(gl,gp).r:texture2D(gu,gp).r;gt*=.97+.06*hs(floor(w.xz*3.));if(k>4.5||(k<3.5&&w.y>30.))gt*=1.-.10*exp(-d/160.)*max(step(.985,fract(w.x/5.)),step(.985,fract(w.z/5.)))*step(.5,gt);t=gt;}
col=under?vec3(.30):q.rgb*(.24+1.18*t);` },
  C: { at: { cq: [2, 'Int16', 8], cr: [4, 'Uint8', 12] }, head: 'uniform highp sampler2DArray ma;uniform sampler2D gp;varying vec2 q;varying vec4 b;', vary: 'attribute vec2 cq;attribute vec4 cr;varying vec2 q;varying vec4 b;',
    set: 'q=cq/16.;b=vec4(cr.rgb/255.,cr.a);', bias: 'float kb=cr.a;if(kb>29.5){float s_=kb>39.5&&kb<40.5?.57:1.,W_=gl_Position.w;gl_Position.z-=s_*min(.00028*W_,-projectionMatrix[3][2]*min(9.,.6+W_*.004)/W_);}',
    fn: `float cvr(float d,float h,float e){return clamp((h-abs(d))/e+.5,0.,1.);}float ln(float d,float a){float e=fwidth(d);return clamp((a-abs(d))/max(e,.01)+.5,0.,1.)*min(1.,2.*a/max(e,.01));}
vec3 dt(vec3 p,vec3 g,float L,float s,float d){float n=1.-smoothstep(70.,320.,d);vec2 u=abs(g.y)>.6?p.xz:abs(g.x)>abs(g.z)?p.zy:p.xy;vec3 a=L<.5?vec3(.50,.36,.29):L<2.5?vec3(.70,.67,.60):L<3.5?vec3(.55,.53,.49):vec3(.55,.53,.47);return mix(vec3(1.),texture(ma,vec3(u/s,L)).rgb/a,n*.85);}
vec3 slabs(vec2 q,vec3 w,float d){ // walks and the ground up to the house fronts: slabs of 5 ft, no two of one tone, worn and stained
float e=max(fwidth(q.x),fwidth(q.y)),n=exp(-d/260.),a=texture2D(nz,w.xz*.0061).r,b_=texture2D(nz,w.xz*.043).g,c=texture2D(nz,w.xz*.31).b;vec3 o=vec3(.60,.578,.53)*(.93+.12*hs(floor(q/5.))*n)*(.92+.16*a)*(1.+.12*(c-.5)*n);
o=mix(o,o*vec3(.74,.72,.69),smoothstep(.56,.84,b_*.7+c*.3)*.5);return o*(1.-.34*(1.-smoothstep(.1,.9,e))*max(step(.975,fract(q.y/5.)),step(.975,fract(abs(q.x)/5.))));}
vec3 road(float x,float s,float k,vec3 w,float D){float near=exp(-D/260.),n=hs(floor(w.xz*2.2));vec3 o;
if(k>6.5){ // the boulevard's asphalt: worn pale by wheels, dark with oil between them, mended in patches, dirt along the curb
float a=texture2D(nz,w.xz*.0061).r,b_=texture2D(nz,w.xz*.043).g,c=texture2D(nz,w.xz*.31).b,l=abs(x),lane=abs(mod(l,9.5)-4.75);o=vec3(.41,.395,.365)*(.88+.24*a+.08*b_)*(1.+.22*(c-.5)*near);
o*=1.+.05*(1.-smoothstep(.4,1.5,abs(lane-2.6)))-.06*(1.-smoothstep(.2,1.5,lane))*(.3+1.2*b_)*(.35+.65*near);vec2 q=vec2(floor(w.x/11.),floor(w.z/23.)),f=vec2(fract(w.x/11.)*11.,fract(w.z/23.)*23.);float r=hs(q+7.),e=max(fwidth(w.x),fwidth(w.z));
float fine=1.-smoothstep(.03,.14,e),g1=hs(floor(w.xz*9.)),g2=hs(floor(w.xz*23.)),cr=abs(texture2D(nz,w.xz*.013+.21*b_).b-.5)+abs(texture2D(nz,w.xz*.09).r-.5)*.12;o*=1.+fine*(.16*(g1-.5)+.20*(g2-.5))-.45*(1.-smoothstep(.004,.012+.05*e,cr))*(1.-smoothstep(.06,.4,e));
if(r>.93){vec2 m=min(f-1.,vec2(4.+6.*hs(q),6.+15.*hs(q+3.))-f);float i_=smoothstep(0.,.1+e,min(m.x,m.y));o*=mix(1.,.78+.3*hs(q+5.),i_*.8);}
return mix(o,vec3(.30,.27,.22),(.30+.35*b_)*smoothstep(33.5,37.6,l));}
if(k>4.5&&k<5.5){o=vec3(.56,.53,.47)*(.96+.06*n*near);return mix(o,vec3(.22),ln(x,.35)*.6);}if(k>5.5){o=vec3(.50,.45,.36)*(.92+.12*n*near);return o*(1.-.18*ln(abs(x)-3.4,1.4));}
vec2 c=vec2(x,s)*vec2(1.6,.8);c.x+=.5*mod(floor(c.y),2.);float j=max(step(.90,fract(c.x)),step(.90,fract(c.y)))*(1.-smoothstep(.15,.6,fwidth(x)));o=(k<3.5?vec3(.30,.285,.255):vec3(.33,.315,.285))*(.92+.14*hs(floor(c))*near)*(1.-.25*j);o*=1.-.13*ln(abs(x)-(k<3.5?12.:8.),2.2);
if(k<3.5)o=mix(o,vec3(.60,.58,.54),max(ln(abs(abs(x)-5.2)-2.35,.15+.0002*D),0.)*(1.-smoothstep(500.,2600.,D)));return mix(o,vec3(.46,.43,.37),ln(abs(x)-(k<2.5?22.6:k<3.5?18.6:15.6),.5));}`,
    col: `float k=floor(b.w+.5);if(k==3.&&g.y>.8&&b.r<.9)col=slabs(w.xz,w,d);
else if(k<19.5){vec3 dd=(k==5.||k==1.||k==7.)?vec3(1.):dt(w,g,k==3.||k==9.?3.:k==2.||k==4.||k==10.?5.:k==6.?0.:2.,k==3.||k==9.?20.:k==6.?12.:8.,d);if(k==2.)dd=mix(vec3(1.),dd,.6);col=b.rgb*dd*1.02;}
else if(k<29.5){float cr=(1.-smoothstep(.15,.6,fwidth(w.y)))*step(abs(g.y),.4)*step(b.g,b.r);col=b.rgb*(1.-.10*cr*step(.86,fract(w.y/1.5)));}
else if(k<30.5){float ex=max(fwidth(q.x),.01),ey=max(fwidth(q.y),.01);col=vec3(.34,.31,.27)*(.9+.2*hs(floor(w.xz*2.5))*exp(-d/140.));float tie=cvr(fract(q.y/1.9)-.5,.2,ey/1.9)*cvr(q.x,4.1,ex);col=mix(col,vec3(.17,.135,.105),mix(tie,.42*cvr(q.x,4.1,ex),smoothstep(.35,.9,ey))*.9);float hw=max(.13,.42*ex);col=mix(col,vec3(.55,.53,.49),max(cvr(q.x-2.35,hw,ex),cvr(q.x+2.35,hw,ex))*(ex<.3?.25:.8)*(1.-smoothstep(3.,9.,ex)*.55));}
else if(k<32.5)col=k>31.5?vec3(.20,.16,.13):vec3(.50,.49,.46);
else if(k<40.5)col=slabs(q,w,d);
else if(k<41.5)col=road(q.x,q.y,floor(b.r*255.+.5),w,d);
else if(k<42.5){float a=abs(q.x)-7.,e=fwidth(q.y);col=vec3(.34,.31,.27);col=mix(col,vec3(.18,.14,.11),step(abs(a),4.2)*mix(step(.5,fract(q.y/2.)),.5,smoothstep(.4,1.2,e))*.9);col=mix(col,vec3(.55,.53,.49),ln(abs(a)-2.35,.16+.00022*d));}
else if(k<50.5){float t=texture2D(gp,vec2((w.x-380.)/2140.,(-2900.+w.z)/3800.)).r,lawn=1.-smoothstep(.46,.60,t+.10*(texture2D(nz,w.xz*.031).g-.5));if(lawn>.5&&w.y<17.5)discard;col=vec3(1.06,1.,.88)*t*(.95+.08*hs(floor(w.xz*1.4))*exp(-d/240.));}
else if(k<51.5)col=vec3(.275,.25,.215)*(.88+.24*hs(floor(w.xz*1.4))*exp(-d/240.));
else{float j=step(.93,fract(w.y/3.))*(1.-smoothstep(.3,1.2,fwidth(w.y)));col=vec3(.55,.52,.46)*(1.-.16*j);}` },
  L: { at: { lu: [4, 'Int16', 8], lt: [4, 'Uint8', 16], lx: [4, 'Uint8', 20] }, head: 'uniform highp sampler2DArray ma;uniform sampler2D li;varying vec2 q;varying vec3 T;varying vec4 e;', vary: 'attribute vec4 lu,lt,lx;varying vec2 q;varying vec3 T;varying vec4 e;',
    set: 'q=lu.xy/(lt.a>6.5&&lt.a<7.5?16000.:200.);e=vec4(lu.z/32.,lu.w/8.,lt.a,lx.x);T=lt.rgb/255.*1.275;',
    col: `int L=int(e.z+.5);float sd=e.y*.137,up=w.y-e.x;if(L==8)col=vec3(1.);else if(L==7){col=texture2D(li,q).rgb;if(col.g>.75&&col.r<.42&&col.b<.42)discard;col.g=min(col.g,max(col.r,col.b)+.10);}
else{vec2 qq=L==4?vec2(w.x,-w.z)/11.:q+vec2(sd,sd*1.7);vec4 t=texture(ma,vec3(qq,float(L)));col=t.rgb*T;if(L==2&&e.w>.5){vec2 s=vec2(q.x*8.,q.y*8.);float r=floor(s.y/2.),x=s.x+mod(r,2.)*2.+.3*fract(sin(r*12.9+sd)*4375.);vec2 z=vec2(abs(fract(x/4.)-.5)*4.,abs(fract(s.y/2.)-.5)*2.);col*=.95+.11*hs(vec2(floor(x/4.),r)+sd);col*=1.-.55*max(smoothstep(1.955,1.985,z.x),smoothstep(.955,.985,z.y))*(1.-smoothstep(120.,400.,d));}}
if(abs(g.y)<.5){vec2 hp=vec2(abs(g.x)>abs(g.z)?w.z:w.x,w.y);vec4 n=texture2D(nz,hp*vec2(.019,.023)+.37),s=texture2D(nz,vec2(hp.x*.11,hp.y*.007)+.11);col=mix(col,vec3(.13,.115,.10),clamp(smoothstep(2.6+2.4*n.r,0.,up)*.6,0.,.62));col*=(1.-.30*smoothstep(.52,.78,s.g*.72+n.b*.34))*(.86+.27*n.r);}else if(L!=8)col*=.84+.30*texture2D(nz,w.xz*.021).g;` },
  T: { at: { tu: [2, 'Int16', 8], tc: [4, 'Uint8', 12] }, head: 'uniform sampler2D ms;uniform vec4 rc[24];varying vec2 q;varying vec3 b;flat varying float id;', vary: 'attribute vec2 tu;attribute vec4 tc;varying vec2 q;varying vec3 b;flat varying float id;', set: 'q=tu/1700.;b=tc.rgb/127.5;id=tc.a;',
    col: `col=b;if(id<254.){vec4 r=rc[int(id+.5)];bool rep=id>19.5||id==2.;vec2 z=rep?fract(q):clamp(q,0.,1.);col*=textureGrad(ms,r.xy+z*r.zw,dFdx(q)*r.zw,dFdy(q)*r.zw).rgb;}` },
};
// lite: lighter stonework near by, small trim only within `trim`, and the full lower level only from below the street
const LEVEL = [{ lite: true, trim: 1300, near: 260, far: 60000, tex: 512, sheet: .5, lamps: 60, jobs: 1 }, { near: 1100, far: 75000, tex: 1024, sheet: 1, lamps: 260, jobs: 2 }, { near: 2000, far: 90000, tex: 1024, sheet: 1, lamps: 700, jobs: 3 }];

const span = [1900, 1931];
async function mount({ THREE, renderer, scene, quality = 1, phone = false, rail = true, replaced = [], year = 1928, lift = null, lifts = [], falls = null, slabs = null }) {
  
  const cfg = { ...LEVEL[quality] }; if (phone) Object.assign(cfg, { lite: true, trim: 900, near: 120, far: 12000, tex: 384, sheet: .35, lamps: 40, jobs: 1 });
  const get = async f => { const r = await fetch(f); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r; }, index = await (await get(mapFile('downtown/index.json'))).json(), group = new THREE.Group(); group.name = 'downtown'; scene.add(group);
  let dead = false; const stats = { triangles: 0, calls: 0, mb: 0, tiles: 0 }, trash = [];
  /* ---------- pictures ---------- */
  const picture = async (f, o = {}) => createImageBitmap(await (await get(textureFile('downtown/' + f))).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', ...o });
  const dot = (v, fmt = THREE.RedFormat) => { const t = new THREE.DataTexture(new Uint8Array(fmt === THREE.RedFormat ? [v] : [v, v, v, 255]), 1, 1, fmt); t.needsUpdate = true; return t; };
  const slot = (v, fmt) => ({ value: dot(v, fmt) });
  const fill = (u, f, { grey = true, near = false, wrap = false, scale = 1, w = 0, h = 0 } = {}) => () => picture(f, scale < 1 ? { resizeWidth: Math.round(w * scale), resizeHeight: Math.round(h * scale), resizeQuality: 'high' } : {}).then(im => { if (dead) return im.close();
    const t = new THREE.Texture(im); t.flipY = false; t.format = grey ? THREE.RedFormat : THREE.RGBAFormat; t.colorSpace = THREE.NoColorSpace; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; if (near) { t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; } else t.anisotropy = 4;
    t.needsUpdate = true; stats.mb += im.width * im.height * (grey ? 1 : 4) * (near ? 1 : 1.33) / 1e6; t.onUpdate = () => { t.onUpdate = null; im.close(); }; renderer.initTexture(t); u.value.dispose(); u.value = t; trash.push(t); });
  const U = { dd: { value: 1 }, dk: { value: 1 }, /* lamps on the lower level against the opening of the eye */ a: slot(128), c: slot(0), a2: slot(128), c2: slot(0), gu: slot(110), gl: slot(110), lm: slot(0), nz: { value: noise(THREE) }, gp: slot(0), li: slot(90, THREE.RGBAFormat), ms: slot(150, THREE.RGBAFormat), ma: { value: null }, rc: { value: index.models.rects.map(r => new THREE.Vector4(r[0] / index.models.size[0], r[1] / index.models.size[1], r[2] / index.models.size[0], r[3] / index.models.size[1])) } };
  while (U.rc.value.length < 24) U.rc.value.push(new THREE.Vector4()); trash.push(U.nz.value);
  { const t = new THREE.DataArrayTexture(new Uint8Array([150, 130, 110, 255, 210, 208, 200, 255, 186, 178, 160, 255, 150, 146, 136, 255, 104, 100, 96, 255, 146, 142, 126, 255, 118, 98, 74, 255]), 1, 1, 7); t.needsUpdate = true; U.ma.value = t; }
  const stone = async () => { const im = await picture('stone.webp'); if (dead) return; const N = cfg.tex, c = document.createElement('canvas'), o = new Uint8Array(N * N * 4 * 7); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }); for (let l = 0; l < 7; l++) { g.drawImage(im, 0, l * 1024, 1024, 1024, 0, 0, N, N); o.set(g.getImageData(0, 0, N, N).data, l * N * N * 4); await new Promise(r => setTimeout(r)); } im.close();
    const t = new THREE.DataArrayTexture(o, N, N, 7); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; t.onUpdate = () => { t.onUpdate = null; t.image.data = null; }; stats.mb += N * N * 28 * 1.33 / 1e6; U.ma.value.dispose(); U.ma.value = t; trash.push(t); };
  const M_ = index.models.size, pictures = [fill(U.lm, 'light.webp', { grey: false }), fill(U.a, 'atlas.webp', phone ? { scale: .5, w: 4096, h: 3968 } : {}), fill(U.c, 'count.png', { near: true }), fill(U.a2, 'atlas2.webp', phone ? { scale: .5, w: 4096, h: 2176 } : {}), fill(U.c2, 'count2.png', { near: true }), fill(U.gu, 'gup.webp', { scale: .5, w: 4028, h: 2166 }), fill(U.gl, 'glo.webp', { scale: .5, w: 4028, h: 2166 }), fill(U.gp, 'park.webp'), stone, fill(U.ms, 'models.webp', { grey: false, scale: cfg.sheet, w: M_[0], h: M_[1] }), fill(U.li, 'doors.webp', { grey: false, scale: cfg.sheet, w: 2048, h: 2880 })];
  // pictures of ground that was made later wait until the year is there: Wacker Drive and the avenue bridge (gup, glo), the park
  const since = [0, 0, 0, 0, 0, 1920, 1920, 1904, 0, 0, 0], got = []; let line = Promise.resolve();
  const fetchPictures = y => pictures.forEach((p, i) => { if (got[i] || y < since[i]) return; got[i] = 1; line = line.then(() => dead ? 0 : p()).catch(e => console.warn('downtown picture:', e.message)); }); fetchPictures(year);
  /* ---------- surfaces: the page's own light on the photo map's colours ---------- */
  KIND.B ||= { at: { ...KIND.P.at, tw: [4, 'Int16', 16] }, head: KIND.P.head + 'varying vec3 tq;' + TOWER, vary: KIND.P.vary + 'attribute vec4 tw;varying vec3 tq;', set: KIND.P.set + 'tq=vec3(tw.xy/8.,tw.z);', col: 'float t=texture2D(a,u).r;if(abs(g.y)<.5)t=tower(t,u,tq,w.y,d);col=g.y<-.5?vec3(.30):q.rgb*(.24+1.18*t);' };
  KIND.A = KIND.F; // A: the houses of 1900 that later buildings replaced
  const mats = {}; for (const k in KIND) { const K = KIND[k], m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, flatShading: true }); m.name = 'downtown ' + k; if ((K.head || '').includes('dtLit') && /vec3 windowMean\(/.test(THREE.ShaderChunk.fog_pars_fragment)) m.defines = { WINDOW_LIGHT: 1 }; m.customProgramCacheKey = () => 'downtown' + k;
    m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
      s.vertexShader = K.vary + 'varying vec3 wp;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n#ifdef USE_INSTANCING\nwp=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;\n#else\nwp=(modelMatrix*vec4(transformed,1.)).xyz;\n#endif\n${K.set}${K.bias || ''}`);
      s.fragmentShader = (DECK.replace('varying vec4 cc;', '') + K.head + (K.fn || '') + '\n' + s.fragmentShader).replace('#include <map_fragment>', `{${K.head.includes('dtLit') ? 'dtLit=vec3(0.);' : ''}vec3 w=wp,v=cameraPosition-w,g=normalize(cross(dFdx(w),dFdy(w))),col=vec3(.5);float d=length(v);if(dot(g,v)<0.)g=-g;${K.col}\ndiffuseColor.rgb=lin(col*soot(w,d));}`)
        .replace('#include <emissivemap_fragment>', K.head.includes('dtLit') ? '#include <emissivemap_fragment>\ntotalEmissiveRadiance += dtLit;' : '#include <emissivemap_fragment>')
        
        .replace('#include <lights_fragment_end>', k === 'C' || k === 'P' ? `#include <lights_fragment_end>
{vec3 nG=normalize(cross(dFdx(wp),dFdy(wp))),iG=reflectedLight.indirectDiffuse;reflectedLight.indirectDiffuse=mix(iG,vec3(dot(iG,vec3(.3,.59,.11)))*vec3(1.03,1.,.95),.6*smoothstep(.6,.9,abs(nG.y)));} // paving in the shade is grey, not sky blue, as in riverfront.js` : '#include <lights_fragment_end>')
        .replace('#include <opaque_fragment>', `{\n#ifdef USE_FOG\nfloat unK=1.-shU.a;\n#else\nfloat unK=1.;\n#endif\n#if NUM_DIR_LIGHTS>0\nvec3 N_=normalize(cross(dFdx(wp),dFdy(wp)));if(dot(N_,cameraPosition-wp)<0.)N_=-N_;outgoingLight+=diffuseColor.rgb*directionalLights[0].color*.045*smoothstep(-.3,-.9,N_.y)*unK; // daylight thrown back up from water and paving\n#endif\n}\n#include <opaque_fragment>`); };
    mats[k] = m; trash.push(m); }
  mats.Q = mats.P;mats.H = mats.N = mats.D = mats.U = mats.W = mats.X = mats.Y = mats.C; KIND.H = KIND.N = KIND.D = KIND.U = KIND.W = KIND.X = KIND.Y = KIND.C; KIND.Q = KIND.P; mats.M = mats.V = mats.J = mats.L; KIND.M = KIND.V = KIND.J = KIND.L;
  /* ---------- tiles ---------- */
  let old = null; // the squares of before 1928 lie one after another in one file; at = [start, length]
  const unzip = async (f, at) => { let s; if (at) { old ||= get(f).then(r => r.blob()).catch(e => { old = null; throw e; }); s = (await old).slice(at[0], at[0] + at[1]).stream(); } else s = (await get(f)).body; return new Uint8Array(await new Response(s.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); };
  const TY = { Int16: Int16Array, Uint16: Uint16Array, Uint8: Uint8Array };
  const geometry = (K, u8, off, n, S) => { const g = new THREE.BufferGeometry(), B = {}; const buf = u8.buffer.slice(u8.byteOffset + off, u8.byteOffset + off + n * S), of = T => B[T] || (B[T] = new THREE.InterleavedBuffer(new TY[T](buf), S / TY[T].BYTES_PER_ELEMENT));
    const raw = new Uint16Array(buf), P = new THREE.InterleavedBuffer(raw, S / 2); B.Uint16 = P; g.setAttribute('position', new THREE.InterleavedBufferAttribute(P, 3, 0, true)); for (const a in K.at) { const [c, T, o, nm] = K.at[a]; g.setAttribute(a, new THREE.InterleavedBufferAttribute(of(T), c, o / TY[T].BYTES_PER_ELEMENT, !!nm)); } return g; };
  const STRIDE = { A: 40, B: 24, Q: 16, W: 16, X: 16, Y: 16, F: 40, P: 16, C: 16, H: 16, N: 16, D: 16, U: 16, L: 24, M: 24, V: 24, J: 24, T: 16 };
  const tiles = index.tiles.map(t => { const c = [(t.o[0] + t.m[0]) / 2, (t.o[1] + t.m[1]) / 2]; return { ...t, c, on: 0, g: null, tri: t.p.reduce((s, p) => s + p[2] / 3, 0) }; }), cell = l => l === 1 ? 800 : 1600;
  for (const t of tiles) { const S = cell(t.l), [i, j] = t.q; t.b = t.r || [i * S, j * S, i * S + S, j * S + S]; }
  const far = tiles.filter(t => t.l === 2), nearT = tiles.filter(t => t.l === 1);
  /* ---------- old buildings that a newer model replaces ---------- */
  // replaced: [{ outline: [[x, y], ...], ground: 14 }, ...] in feet. Everything of mine that stands inside an outline goes, and trim that hangs up to 8 ft over its edge; paving stays.
  let OUT = []; const setOut = list => { OUT = list.map(r => ({ P: r.outline, g: r.ground ?? 14, y: r.from ?? 1e9, only: r.only, above: r.above ?? -1e9, below: r.below ?? 1e9, clip: r.clip, surface: r.surface, sink: r.sink, lamps: r.lamps, move: r.move, b: [Math.min(...r.outline.map(p => p[0])) - 8, Math.min(...r.outline.map(p => p[1])) - 8, Math.max(...r.outline.map(p => p[0])) + 8, Math.max(...r.outline.map(p => p[1])) + 8] })); }, hits = (t, r) => { const e = t.e ||= [Math.min(t.b[0], t.o[0]), Math.min(t.b[1], t.o[1]), Math.max(t.b[2], t.m[0]), Math.max(t.b[3], t.m[1])]; /* a few tiles hold things that stand far outside their own square */ return r.b[0] < e[2] && r.b[2] > e[0] && r.b[1] < e[3] && r.b[3] > e[1]; }; setOut(replaced);
  const edge = (P, x, y) => { let d = 1e9, i = false; for (let a = 0, b = P.length - 1; a < P.length; b = a++) { const [x0, y0] = P[a], [x1, y1] = P[b], u = x1 - x0, v = y1 - y0, k = Math.max(0, Math.min(1, ((x - x0) * u + (y - y0) * v) / (u * u + v * v || 1))); d = Math.min(d, Math.hypot(x - x0 - k * u, y - y0 - k * v)); if ((y0 > y) !== (y1 > y) && x < x0 + (y - y0) / v * u) i = !i; } return i ? -d : d; }; // feet outside the outline, less than 0 inside
  // a tall wall of the old copy can stand up to 2 ft outside the newer outline (Wrigley, Mather)
  // things that stand out over the sidewalk: trim up to 9 ft, the cornice of a house front (class F, A) up to 5 ft
  const over = (r, k, d, tall, X, Y) => { const w = 'HNDUTM'.includes(k) ? 9 : 'FA'.includes(k) && tall < 9 ? 5 : 0; return d < w - .7 && X.every((q, j) => edge(r.P, q, Y[j]) < w); };
  // Outlines with `clip` (class letters): what these classes have inside is cut away exactly along the outline, so that new paving meets the old in one clean edge.
  // Gives back the tile part's new corners, triangles and square counts, or null where nothing changes.
  const clip = (t, k, u8, off, n, S, I, qd) => {
    const R = OUT.filter(r => r.clip?.includes(k) && hits(t, r)); if (!R.length) return null;
    for (const r of R) r.parts ||= THREE.ShapeUtils.triangulateShape(r.P.map(p => new THREE.Vector2(...p)), []).map(T => { const Q = T.map(i => r.P[i]), a = (Q[1][0] - Q[0][0]) * (Q[2][1] - Q[0][1]) - (Q[2][0] - Q[0][0]) * (Q[1][1] - Q[0][1]); return a < 0 ? Q.reverse() : Q; });
    const raw = new Uint16Array(u8.buffer.slice(u8.byteOffset + off, u8.byteOffset + off + n * S)), h = S / 2, types = [['Uint16', 3, 0], ...Object.values(KIND[k].at).map(([c, T, o]) => [T, c, o])], old = {}, rows = [], out = [], counts = [];
    for (const [T] of types) old[T] ||= new TY[T](raw.buffer);
    let whole = 0; const area = P => { let a = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) a += P[j][3] * P[i][4] - P[i][3] * P[j][4]; return Math.abs(a) * whole; };      // square feet, walls too: from the weights and the whole triangle
    // a point is [x, y, weights of the old triangle's three corners]
    const split = (P, a, b) => { const side = p => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]), In = [], Out = []; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], u = side(p), v = side(q); (u >= 0 ? In : Out).push(p); if (u >= 0 !== v >= 0) { const m = p.map((c, j) => c + (q[j] - c) * u / (u - v)); In.push(m); Out.push(m); } } return [In, Out]; };
    const minus = (P, T) => { const rest = []; let cur = P; for (let e = 0; e < 3; e++) { const [In, Out] = split(cur, T[e], T[(e + 1) % 3]); if (Out.length > 2 && area(Out) > .02) rest.push(Out); cur = In; if (cur.length < 3 || area(cur) < .02) return [P]; } return rest; };
    const corner = (tri, w) => { const row = new ArrayBuffer(S); for (const [T, c, o] of types) { const e = TY[T].BYTES_PER_ELEMENT, d = new TY[T](row, 0), s = old[T]; for (let q = 0; q < c; q++) d[o / e + q] = Math.round(w[0] * s[(tri[0] * S + o) / e + q] + w[1] * s[(tri[1] * S + o) / e + q] + w[2] * s[(tri[2] * S + o) / e + q]); } rows.push(new Uint8Array(row)); return n + rows.length - 1; };
    let i = 0, changed = false;
    for (const c of qd) { const n0 = out.length; for (const end = i + c; i < end; i += 3) { const tri = [I[i], I[i + 1], I[i + 2]]; if (tri[0] === tri[1]) continue;
        const X = tri.map(v => t.o[0] + raw[v * h] * t.s[0]), Y = tri.map(v => t.o[1] + raw[v * h + 1] * t.s[1]), Z = tri.map(v => t.o[2] + raw[v * h + 2] * t.s[2]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), full = [0, 1, 2].map(j => [X[j], Y[j], +(j === 0), +(j === 1), +(j === 2)]);
        let P = [full]; const u = [X[1] - X[0], Y[1] - Y[0], Z[1] - Z[0]], v = [X[2] - X[0], Y[2] - Y[0], Z[2] - Z[0]]; whole = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
        for (const r of R) { if (x1 < r.b[0] + 8 || x0 > r.b[2] - 8 || y1 < r.b[1] + 8 || y0 > r.b[3] - 8 || Math.max(...Z) < r.above || Math.min(...Z) > r.below) continue;
          for (const T of r.parts) if (Math.max(T[0][0], T[1][0], T[2][0]) > x0 && Math.min(T[0][0], T[1][0], T[2][0]) < x1 && Math.max(T[0][1], T[1][1], T[2][1]) > y0 && Math.min(T[0][1], T[1][1], T[2][1]) < y1) P = P.flatMap(f => minus(f, T)); }
        if (P.length === 1 && P[0] === full) { out.push(...tri); continue; } changed = true;
        for (const f of P) { const v = f.map(p => corner(tri, p.slice(2))); for (let q = 1; q + 1 < v.length; q++) out.push(v[0], v[q], v[q + 1]); } }
      counts.push(out.length - n0); }
    if (!changed) return null; const u = new Uint8Array((n + rows.length) * S); u.set(new Uint8Array(raw.buffer)); rows.forEach((r, q) => u.set(r, (n + q) * S));
    return { u, n: n + rows.length, I: n + rows.length > 65535 ? new Uint32Array(out) : new Uint16Array(out), qd: counts }; };
  const cut = (t, k, raw, S, I) => { const R = OUT.filter(r => !r.move && hits(t, r) && (k !== 'A' || r.y <= 1900)); if (!R.length) return; const n = S / 2, X = [0, 0, 0], Y = [0, 0, 0], Z = [0, 0, 0], sunk = new Set();
    for (let a = 0; a < I.length; a += 3) { for (let j = 0; j < 3; j++) { const v = I[a + j] * n; X[j] = t.o[0] + raw[v] * t.s[0]; Y[j] = t.o[1] + raw[v + 1] * t.s[1]; Z[j] = t.o[2] + raw[v + 2] * t.s[2]; } const x = (X[0] + X[1] + X[2]) / 3, y = (Y[0] + Y[1] + Y[2]) / 3, hi = Math.max(...Z), lo = Math.min(...Z);
      for (const r of R) { if (x < r.b[0] || x > r.b[2] || y < r.b[1] || y > r.b[3]) continue; if (r.surface) { /* these kinds of surface go, wherever they are: js/street-paving.js lays them anew */ if (k === 'C' && r.surface.includes(raw[I[a] * n + 7] >> 8)) { I[a + 1] = I[a + 2] = I[a]; break; } if (r.sink && (k === 'C' || k === 'H') && raw[I[a] * n + 7] >> 8 === 3 && hi < 34) { /* the ground at the house fronts sinks a little under the new walk */ const u = X[1] - X[0], v = Y[1] - Y[0], w = Z[1] - Z[0], e = X[2] - X[0], f = Y[2] - Y[0], g = Z[2] - Z[0], up = u * f - v * e; if (Math.abs(up) > .8 * Math.hypot(up, v * g - w * f, w * e - u * g)) for (let j = 0; j < 3; j++) { const q = I[a + j]; if (!sunk.has(q)) { sunk.add(q); raw[q * n + 2] = Math.max(0, raw[q * n + 2] - r.sink / t.s[2]); } } } continue; } if (r.only !== undefined) { if (r.only.includes(k) && hi > r.above && lo < r.below && edge(r.P, x, y) < 0) { I[a + 1] = I[a + 2] = I[a]; break; } continue; } /* only: just these classes go, whatever their height, where they reach over `above` and under `below` (the riverfront's own stonework) */ const d = edge(r.P, x, y); if (d < (hi > r.g + 100 ? 2.2 : 1) && (hi > r.g + 4 || hi - lo > 1.5) || lo > r.g + 9 && over(r, k, d, hi - lo, X, Y)) { I[a + 1] = I[a + 2] = I[a]; break; } } } };
  // Outlines with `move` [feet east, feet north]: the whole house in it stands there instead; move: 'gone' takes it away. All of a house is class F.
  // A wall between two houses belongs to the one behind it, seen from its face.
  const shift = (t, k, raw, S, I) => { if (k !== 'F') return; const R = OUT.filter(r => r.move && hits(t, r)); if (!R.length) return; const n = S / 2, X = [0, 0, 0], Y = [0, 0, 0], Z = [0, 0, 0], done = new Map();
    for (let a = 0; a < I.length; a += 3) { for (let j = 0; j < 3; j++) { const v = I[a + j] * n; X[j] = t.o[0] + raw[v] * t.s[0]; Y[j] = t.o[1] + raw[v + 1] * t.s[1]; Z[j] = t.o[2] + raw[v + 2] * t.s[2]; }
      let x = (X[0] + X[1] + X[2]) / 3, y = (Y[0] + Y[1] + Y[2]) / 3; { const u = (Y[1] - Y[0]) * (Z[2] - Z[0]) - (Z[1] - Z[0]) * (Y[2] - Y[0]), v = (Z[1] - Z[0]) * (X[2] - X[0]) - (X[1] - X[0]) * (Z[2] - Z[0]), l = Math.hypot(u, v); if (l) { x -= u / l; y -= v / l; } }
      const r = R.find(r => x > r.b[0] && x < r.b[2] && y > r.b[1] && y < r.b[3] && edge(r.P, x, y) < 0); if (!r) continue; if (r.move === 'gone') { I[a + 1] = I[a + 2] = I[a]; continue; }
      for (let j = 0; j < 3; j++) done.set(I[a + j], r.move); }
    for (const [v, m] of done) for (const e of [0, 1]) raw[v * n + e] = Math.max(0, Math.min(65535, raw[v * n + e] + Math.round(m[e] / t.s[e]))); };
  /* ---------- the years before 1928 ---------- */
  // index.later: what came after 1900, [{ p: outline, g: ground, y: first year, all: 1 when the ground itself was made then }]. Each triangle gets the year it came (class A: the year it went), and a year is shown by listing only the triangles that belong to it.
  let yr = year; const LATER = (index.later || []).map(e => ({ ...e, P: e.p, b: [Math.min(...e.p.map(p => p[0])) - 8, Math.min(...e.p.map(p => p[1])) - 8, Math.max(...e.p.map(p => p[0])) + 8, Math.max(...e.p.map(p => p[1])) + 8] })), LAST = Math.max(0, ...LATER.map(e => e.y)), OLD = 1928, /* by then the houses of 1900 are gone */ GROUND = LATER.filter(e => e.all), todo = []; let step = null;
  const label = function* (t, m) { const u = m.userData, k = m.name, R = LATER.filter(r => hits(t, r)); if (!R.length && k !== 'A') { u.lab = 0; return; } const I = u.I0, raw = m.geometry.attributes.position.data.array, n = STRIDE[k] / 2, L = new Float32Array(I.length / 3), X = [0, 0, 0], Y = [0, 0, 0], Z = [0, 0, 0];
    for (let a = 0; a < I.length; a += 3) { for (let j = 0; j < 3; j++) { const v = I[a + j] * n; X[j] = t.o[0] + raw[v] * t.s[0]; Y[j] = t.o[1] + raw[v + 1] * t.s[1]; Z[j] = t.o[2] + raw[v + 2] * t.s[2]; } const x = (X[0] + X[1] + X[2]) / 3, y = (Y[0] + Y[1] + Y[2]) / 3; let l = 0, near = 9;
      if (k === 'A') { for (const r of R) { if (r.all || x < r.b[0] || x > r.b[2] || y < r.b[1] || y > r.b[3]) continue; const d = edge(r.P, x, y); if (d < near) { near = d; l = r.y; } } if (!l) for (const r of R) if (r.all && r.y > l && edge(r.P, x, y) < 2) l = r.y; }
      else { const hi = Math.max(...Z), lo = Math.min(...Z); for (const r of R) { if (r.y <= l || x < r.b[0] || x > r.b[2] || y < r.b[1] || y > r.b[3]) continue; const d = edge(r.P, x, y); if (r.all ? d < 0 : d < 1 && (hi > r.g + 4 || hi - lo > 1.5) || lo > r.g + 9 && over(r, k, d, hi - lo, X, Y)) l = r.y; } }
      L[a / 3] = l; if (a % 1500 === 0) yield; } u.lab = L; };
  const dress = function* (t, m) { const u = m.userData; if (u.yr === yr) return; if (u.lab === undefined) { if (m.name !== 'A' && !LATER.some(r => r.y > yr && hits(t, r))) { u.yr = yr; return; } /* nothing here is still to come: drawn as it was loaded */ yield* label(t, m); } if (!u.lab) { u.yr = yr; return; } const Y = yr, a = m.geometry.index.array, I = u.I0, q = new Array(u.q0.length).fill(0), A = m.name === 'A'; let n = 0, i = 0, w = 0; for (let k = 0; k < q.length; k++) { const n0 = n; for (const e = i + u.q0[k]; i < e; i += 3) { const l = u.lab[i / 3]; if (A ? Y < l : l <= Y) { a[n++] = I[i]; a[n++] = I[i + 1]; a[n++] = I[i + 2]; } if (++w > 1500) { w = 0; yield; } } q[k] = n - n0; } u.q = q; u.yr = Y; m.geometry.index.needsUpdate = true; t.hide = -1; at = null; };
  const setYear = y => { if (y === yr) return; fetchPictures(y); const lo = Math.min(y, yr), hi = Math.max(y, yr), R = LATER.filter(e => e.y > lo && e.y <= hi); yr = y; at = null; if (!R.length) return; todo.length = 0; step = null; for (const t of tiles) if (t.on === 2) for (const m of t.g.children) todo.push([t, m]); };
  const qd0 = m => m.userData.q0.map(() => 0);
  // Ground that was raised or lowered after these files were made (land.lift): every corner goes along. The tile's scale of heights gets 12 ft more room at both ends for it.
  // The elevated railroad keeps its height over the street: columns, deck, stations and cars go down as one piece. Its middle line on Lake, Wells and Wabash; null elsewhere
  const elevated = (x, y) => { const l = -277.5 + (x + 2918) * .01094; if (Math.abs(y - l) < 31 && x < -170) return [x, l]; const w = -2319.3 - y * .0375, b = -220.5 - (y + 339) * .031; return y < 175 && Math.abs(x - w) < 31 ? [w, y] : y < l && Math.abs(x - b) < 31 ? [b, y] : null; };
  const lifted = t => [...lifts, ...(falls ? [falls.box] : [])].some(b => b[0] < t.b[2] && b[2] > t.b[0] && b[1] < t.b[3] && b[3] > t.b[1]), raise = (t, raw, S, s2, o2, k) => { const U8 = new Uint8Array(raw.buffer, raw.byteOffset, raw.length * 2), I16 = new Int16Array(raw.buffer, raw.byteOffset, raw.length); for (let i = 0, h = S / 2; i < raw.length; i += h) { const x = t.o[0] + raw[i] * t.s[0], y = t.o[1] + raw[i + 1] * t.s[1]; const z0 = t.o[2] + raw[i + 2] * t.s[2]; let z = z0 + lift(x, y, z0); if (slabs && k === 'C' && U8[i * 2 + 15] === 50 && z0 > 13.4 && z0 < 14.2 && slabs.some(b => x > b[0] && x < b[2] && y > b[1] && y < b[3]) && !(x > 1396 && x < 2110 && y > -4268 && y < -3422)) z -= 14;      // the old map's flat lawn lies buried where the ground has its real shape
      // the streets that fall to Lake Street (land.falls): what lies on them goes down with them, what is higher than a shop front stays; a wall's foot goes down to the street and the wall learns how deep that is
      if (falls) { let d = falls.drop(x, y); const rail = k !== 'F' && k !== 'A' && k !== 'P' && elevated(x, y); if (rail) z -= falls.drop(rail[0], rail[1]); else if (d > .02) { const s = falls.street(x, y), up = z - s - d, w = d * (1 - Math.min(1, Math.max(0, (up - 11.5) / 5.5)));
        if ((k === 'F' || k === 'A') && I16[i + 8] < 8.5 * 64) { const a = I16[i + 5] / 8, foot = z - a; I16[i + 19] = Math.round(64 * Math.max(-40, Math.min(0, s - foot))); if (a < 1.2 && up < 8) { const e = Math.max(0, Math.round(8 * (z - s + 1.5)) / 8); z -= e; I16[i + 5] -= 8 * e; } else z -= w; } else z -= w; } } raw[i + 2] = Math.max(0, Math.min(65535, Math.round((z - o2) / s2))); } };
  const load = async t => { t.on = 1; const id = t.id = (t.id || 0) + 1;      /* a tile given up while it was still being made must not come back in its old state */ try { const u = await unzip(modelFile('downtown/' + t.f), t.at); if (dead || t.on !== 1 || t.id !== id) return; let o = 0; const up = lift && lifted(t), s2 = up ? t.s[2] + 32 / 65535 : t.s[2], o2 = up ? t.o[2] - 16 : t.o[2]; const G = new THREE.Group(); const box = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(1, 1, 1));
      for (const [k, n, ni, w, qd] of t.p) { await moment(8); /* one kind of thing at a time: a whole tile took over a second */ if (dead || t.on !== 1 || t.id !== id) return; const S = STRIDE[k]; if (t.l === 1 && (cfg.lite ? phone ? 'HVJXM' : 'HVJX' : 'NULMY').includes(k) || !rail && 'QWXY'.includes(k)) { o += n * S + Math.ceil(ni * w / 4) * 4; continue; } let g = geometry(KIND[k], u, o, n, S), qs = qd; o += n * S; let I = w === 2 ? new Uint16Array(u.buffer, u.byteOffset + o, ni) : new Uint32Array(u.buffer, u.byteOffset + o, ni); if (OUT.length) { cut(t, k, g.attributes.position.data.array, S, I); const c = clip(t, k, u, o - n * S, n, S, I, qd); if (c) { g = geometry(KIND[k], c.u, 0, c.n, S); I = c.I; qs = c.qd; } } shift(t, k, g.attributes.position.data.array, S, I); if (up) raise(t, g.attributes.position.data.array, S, s2, o2, k); g.setIndex(new THREE.BufferAttribute(I.slice(), 1)); o += Math.ceil(ni * w / 4) * 4;
        g.boundingBox = box; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(.5, .5, .5), .87); const m = new THREE.Mesh(g, mats[k]); m.matrixAutoUpdate = false; m.name = k;
        // stored x east, y north, z up; turned to the page's x, up, -north
        m.matrix.set(t.s[0] * 65535, 0, 0, t.o[0], 0, 0, s2 * 65535, o2, 0, -t.s[1] * 65535, 0, -t.o[1], 0, 0, 0, 1); m.matrixWorldNeedsUpdate = true; m.userData.tri = I.length / 3; m.userData.q = m.userData.q0 = qs; m.userData.I0 = I; m.receiveShadow = quality > 0; G.add(m); stats.mb += 0; t.mb = (t.mb || 0) + (n * S + ni * w) / 1e6; }
      if (yr < LAST) { for (const m of G.children) { for (const it = dress(t, m); ;) { const a = performance.now(); let d; do d = it.next().done; while (!d && performance.now() - a < 2.5); if (d) break; await new Promise(r => setTimeout(r)); if (dead || t.on !== 1 || t.id !== id) return; } } } else for (const m of G.children) if (m.name === 'A') { m.userData.q = qd0(m); m.userData.yr = yr; }
      if (dead || t.on !== 1 || t.id !== id) return; stats.mb += t.mb; t.g = G; t.on = 2; for (const m of G.children) if (m.userData.yr !== yr && yr < LAST) todo.push([t, m]); G.visible = false; group.add(G); } catch (e) { t.on = 0; t.fail = (t.fail || 0) + 1; console.warn('downtown tile', t.f, e.message); } };
  // a tile's triangles lie sorted by 400 ft square: draw those for which want(square) holds
  const squares = (m, want, no = 0) => { const g = m.geometry, q = m.userData.q; g.clearGroups(); let s = 0, a = -1, n = 0, sum = 0, gap = 0;
    // `no` marks squares out of view: they are left out, but a short stretch of them between two drawn ones is drawn along, to save a call
    for (let k = 0; k < q.length; k++) { if (!q[k]) continue; const w = want(k), v = w && !(no >> k & 1); if (v) { if (a < 0) { a = s; gap = 0; } n += gap + q[k]; gap = 0; } else if (a >= 0) { if (w && gap + q[k] < 2100) gap += q[k]; else { g.addGroup(a, n, 0); sum += n; a = -1; n = gap = 0; } } s += q[k]; } if (n) { g.addGroup(a, n, 0); sum += n; } m.material = [mats[m.name]]; m.visible = sum > 0; m.userData.tri = sum / 3; };
  const drop = t => { if (t.g) { group.remove(t.g); for (const m of t.g.children) m.geometry.dispose(); t.g = null; stats.mb -= t.mb; t.mb = 0; } t.on = 0; t.hide = -1; };
  /* ---------- street lamps, one shape ---------- */
  // js/in-sight.js: which of the 400 ft squares can be seen. Each is a box as high as what stands on it, by top.dat (one height for every 10 ft) and 40 ft more for tanks, chimneys and signs
  let sight = null, saw = -1; const spots = new Map(), boxes = from => { const L = []; if (!TOP) return L; for (const t of far) { const n = (t.b[2] - t.b[0]) / 400; for (let k = 0; k < n * n; k++) { const X = t.b[0] + k % n * 400, Y = t.b[1] + Math.floor(k / n) * 400, id = X / 400 * 1000 + Y / 400; if (spots.has(id)) continue; let h = -1e9, holes = 0; for (let j = Math.max(0, Math.floor((TG.y1 - Y - 410) / TG.c)); j < Math.min(TG.h, (TG.y1 - Y + 10) / TG.c); j++) for (let i = Math.max(0, Math.floor((X - 10 - TG.x0) / TG.c)); i < Math.min(TG.w, (X + 410 - TG.x0) / TG.c); i++) { const v = TOP[j * TG.w + i]; if (v === -32768) holes++; else h = Math.max(h, v / 64); } if (h < -1e8) continue; spots.set(id, from + L.length); L.push([X - 10, Y - 10, X + 410, Y + 410, h + 40]); } } return L; };
  let lamps = null; const LP = lift ? index.lamps.map(p => [p[0], p[1], p[2] + lift(p[0], p[1]) - (falls ? falls.drop(p[0], p[1]) : 0)]) : index.lamps; unzip(modelFile('downtown/lamp.mesh')).then(u => { if (dead) return; const q = index.lamp, g = geometry(KIND.C, u, 0, q.n, 16); lamps = new THREE.InstancedMesh(g, mats.C, cfg.lamps); lamps.count = 0; lamps.frustumCulled = false; group.add(lamps); trash.push(g); at = null; }).catch(e => console.warn('downtown lamps:', e.message));
  const placeLamps = (x, y) => { if (yr < 1905) { lamps.count = 0; return; } const q = index.lamp, L = LP.map(p => [Math.hypot(p[0] - x, p[1] - y), p]).filter(p => p[0] < 1500 && !OUT.some(r => r.lamps && edge(r.P, p[1][0], p[1][1]) < 0)).sort((a, b) => a[0] - b[0]).slice(0, cfg.lamps), M = new THREE.Matrix4(), S = q.s.map(v => v * 65535); L.forEach(([, p], i) => { M.set(S[0], 0, 0, p[0] + q.o[0], 0, 0, S[2], p[2] + .3, 0, -S[1], 0, -p[1] - q.o[1], 0, 0, 0, 1); lamps.setMatrixAt(i, M); }); lamps.count = L.length; lamps.instanceMatrix.needsUpdate = true; };
  /* ---------- heights to walk and drive on ---------- */
  let TOP = null; unzip(mapFile('downtown/top.dat')).then(u => { TOP = new Int16Array(u.buffer, u.byteOffset, u.length / 2); if (lift) for (const b of lifts) for (let j = Math.max(0, Math.floor((TG.y1 - b[3]) / TG.c)); j < Math.min(TG.h, (TG.y1 - b[1]) / TG.c); j++) for (let i = Math.max(0, Math.floor((b[0] - TG.x0) / TG.c)); i < Math.min(TG.w, (b[2] - TG.x0) / TG.c); i++) { const k = j * TG.w + i; if (TOP[k] !== -32768) TOP[k] += Math.round(64 * lift(TG.x0 + (i + .5) * TG.c, TG.y1 - (j + .5) * TG.c, TOP[k] / 64)); }
    if (falls) { const b = falls.box; for (let j = Math.floor((TG.y1 - b[3]) / TG.c); j < (TG.y1 - b[1]) / TG.c; j++) for (let i = Math.floor((b[0] - TG.x0) / TG.c); i < (b[2] - TG.x0) / TG.c; i++) { const k = j * TG.w + i, x = TG.x0 + (i + .5) * TG.c, y = TG.y1 - (j + .5) * TG.c, d = falls.drop(x, y); if (d > .02 && TOP[k] !== -32768 && TOP[k] / 64 < falls.street(x, y) + d + 9) TOP[k] -= Math.round(64 * d); } } }).catch(() => {});
  const TG = index.top || { x0: -4250, y1: 5560, c: 10, w: 0, h: 0 };
  // top(x, y): the highest floor. top(x, y, z): the highest floor not more than 5 ft above z, for the ramp and low bays on Wacker Drive, which have one floor over another
  // top.dat knows one height for every 10 ft: on a slope or beside a curb a wheel would climb a step every 10 ft. Where a tile stands, the triangles that are drawn say how high the paving lies
  const BIN = 16, at800 = new Map(); for (const t of tiles) for (let i = t.b[0] / 800; i < t.b[2] / 800; i++) for (let j = t.b[1] / 800; j < t.b[3] / 800; j++) { const k = i * 1000 + j; at800.has(k) ? at800.get(k)[t.l === 1 ? 'unshift' : 'push'](t) : at800.set(k, [t]); }
  const plan = t => { if (t.g.floors?.yr === yr) return t.g.floors; const V = [], M = new Map(), P = [0, 0, 0, 0, 0, 0, 0, 0, 0]; for (const m of t.g.children) { if (m.name !== 'C' && m.name !== 'P') continue; const raw = m.geometry.attributes.position.data.array, n = STRIDE[m.name] / 2, I = m.geometry.index.array, N = m.userData.q.reduce((a, b) => a + b, 0), E = m.matrix.elements;
      for (let a = 0; a < N; a += 3) { for (let j = 0; j < 3; j++) { const v = I[a + j] * n; P[j * 3] = t.o[0] + raw[v] * t.s[0]; P[j * 3 + 1] = t.o[1] + raw[v + 1] * t.s[1]; P[j * 3 + 2] = E[13] + raw[v + 2] * E[9] / 65535; } const ux = P[3] - P[0], uy = P[4] - P[1], uz = P[5] - P[2], vx = P[6] - P[0], vy = P[7] - P[1], vz = P[8] - P[2], nz = ux * vy - uy * vx, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz; if (Math.abs(nz) < .1 || Math.abs(nz) < .7 * Math.hypot(nx, ny, nz)) continue;
        const k = V.length; { const v = I[a] * n, r = raw[v + 6] & 255; V.push(P[0], P[1], P[2], ux, uy, uz, vx, vy, vz, 1 / nz, m.name === 'C' && raw[v + 7] >> 8 === 41 && r > 1 && r < 5 ? 1 : 0); } const x0 = Math.floor(Math.min(P[0], P[3], P[6]) / BIN), x1 = Math.floor(Math.max(P[0], P[3], P[6]) / BIN), y0 = Math.floor(Math.min(P[1], P[4], P[7]) / BIN), y1 = Math.floor(Math.max(P[1], P[4], P[7]) / BIN); for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) { const q = i * 4096 + j; M.has(q) ? M.get(q).push(k) : M.set(q, [k]); } } }
    return t.g.floors = { yr, M, V: new Float32Array(V) }; };
  let setts = 0;      // the floor found last is paved with stone blocks
  /** the drawn floor nearest to height v; v itself where nothing is loaded */
  const drawn = (x, y, v) => { const L = at800.get(Math.floor(x / 800) * 1000 + Math.floor(y / 800)); if (!L) return v; let hi = -1e9, near = v, d = 3; setts = 0; const q = Math.floor(x / BIN) * 4096 + Math.floor(y / BIN); let l = 0;
    for (const t of L) { if (!t.g || l && t.l !== l) continue; l = t.l; const F = plan(t), B = F.M.get(q), V = F.V; if (!B) continue; for (const k of B) { const px = x - V[k], py = y - V[k + 1], a = (px * V[k + 7] - py * V[k + 6]) * V[k + 9], b = (py * V[k + 3] - px * V[k + 4]) * V[k + 9]; if (a < -1e-4 || b < -1e-4 || a + b > 1.0001) continue; const h = V[k + 2] + a * V[k + 5] + b * V[k + 8], e = Math.abs(h - v); if (e < 1.3) { if (h > hi) { hi = h; setts = V[k + 10]; } } else if (e < d) { d = e; near = h; } } }
    return hi > -1e8 ? hi : d < 3 ? near : even10(x, y, v); };
  /** no paving of ours there (the viaducts over the railroad yards): between the 10 ft points the height goes evenly from one to the next */
  const even10 = (x, y, v) => { const u = (x - TG.x0) / TG.c - .5, w = (TG.y1 - y) / TG.c - .5, i = Math.floor(u), j = Math.floor(w), a = u - i, b = w - j; let s = 0, n = 0; for (const [p, q, f] of [[i, j, (1 - a) * (1 - b)], [i + 1, j, a * (1 - b)], [i, j + 1, (1 - a) * b], [i + 1, j + 1, a * b]]) { if (p < 0 || q < 0 || p >= TG.w || q >= TG.h) continue; const h = TOP[q * TG.w + p]; if (h === -32768 || Math.abs(h / 64 - v) > 1.1) continue; s += h / 64 * f; n += f; } return n > .01 ? s / n : v; };
  const MI = index.mid, top = (x, y, z) => { const v = floor10(x, y, z); return v === -Infinity ? v : drawn(x, y, v); }, floor10 = (x, y, z) => { const v = top0(x, y); if (z === undefined || v < z + 5) return v; if (MI) { const i = Math.floor((x - MI.x0) / MI.c), j = Math.floor((MI.y1 - y) / MI.c); if (i >= 0 && j >= 0 && i < MI.w && j < MI.h) { for (const L of [MI.z, MI.low]) { const m = L[j * MI.w + i]; if (m !== null && m < z + 5) return m; } } } return -Infinity; };
  const top0 = (x, y) => { if (!TOP) return -Infinity; if (yr < LAST) for (const r of GROUND) if (yr < r.y && x > r.b[0] && x < r.b[2] && y > r.b[1] && y < r.b[3] && edge(r.P, x, y) < 0) return -Infinity; const i = Math.floor((x - TG.x0) / TG.c), j = Math.floor((TG.y1 - y) / TG.c); if (i < 0 || j < 0 || i >= TG.w || j >= TG.h) return -Infinity; const v = TOP[j * TG.w + i]; return v === -32768 ? -Infinity : v / 64; };
  /* ---------- every frame ---------- */
  const away = (t, x, y, z) => Math.hypot(Math.max(t.b[0] - x, 0, x - t.b[2]), Math.max(t.b[1] - y, 0, y - t.b[3]), Math.max(0, z - 60)); let at = null, busy = 0;
  // the 400 ft squares with a bridge over the river: its steel belongs to the small trim of the far tiles, but a bridge must never disappear, however far off it is
  const BRIDGES = new Set([[0, 1], [0, 2], [-3, 0], [-4, 0], [-5, 0], [-6, 0], [-7, 0], [-8, 0], [-8, 1], [-10, 2], [-9, -1], [-9, -3], [-9, -4], [-9, -5], [-9, -6], [-9, -7], [-9, -8], [-8, -8], [-8, -9], [-8, -11], [-8, -12], [-8, -13], [-7, -14], [-7, -15], [-7, -16], [-7, -17]].map(([i, j]) => i * 1000 + j));
  const F = new THREE.Vector3();
  const update = (dt, camera) => { if (todo.length) { const a = performance.now(); while (todo.length && performance.now() - a < 2) { const [t, m] = todo[0]; step ||= t.g ? dress(t, m) : [][Symbol.iterator](); if (step.next().done) { step = null; todo.shift(); } } } const x = camera.position.x, y = -camera.position.z, z = camera.position.y;
    // light levels draw only the 400 ft squares the camera can see, with 11 degrees to spare; turning by 8 degrees asks again
    camera.getWorldDirection(F); const yaw = Math.atan2(F.x, -F.z), turn = a => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))), vf = camera.fov * Math.PI / 360, cp = Math.hypot(F.x, F.z) - Math.tan(vf) * Math.abs(F.y), hf = cp > .25 ? Math.atan(Math.tan(vf) * camera.aspect / cp) : 9;
    const seen = c => { if (sight?.on && sight.bits && spots.has(c[0] * 1000 + c[1]) && !sight.sees(spots.get(c[0] * 1000 + c[1]))) return false; if (!cfg.lite || hf > 3) return true; const a = c[0] * 400 + 200 - x, b = c[1] * 400 + 200 - y, d = Math.hypot(a, b); return d < 450 || turn(Math.atan2(a, b) - yaw) < hf + Math.asin(Math.min(1, 420 / d)) + .2; };
    if (busy || !at || sight && sight.version !== saw || cfg.lite && (turn(yaw - at[3]) > .14 || Math.abs(hf - at[4]) > .1) || (cfg.lite && ((z < 32) !== (at[2] < 32) || (z < 60) !== (at[2] < 60))) || Math.hypot(x - at[0], y - at[1], z - at[2]) > 25) { at = [x, y, z, yaw, hf]; saw = sight?.version; const want = [];
      const past = yr < OLD; for (const t of tiles) if (t.old && !past && t.on === 2) drop(t);
      for (const t of far) { if (t.old && !past) continue; t.d = away(t, x, y, z); if (t.d < cfg.far) { if (!t.on && !(t.fail > 2)) want.push([t.d * .5, t]); } else if (t.on === 2 && t.d > cfg.far * 1.25) drop(t); }
      for (const t of nearT) { if (t.old && !past) continue; t.d = away(t, x, y, z); if (t.d < cfg.near) { if (!t.on && !(t.fail > 2)) want.push([t.d, t]); } else if (t.on === 2 && t.d > cfg.near * 1.5 + 150) drop(t); }
      want.sort((a, b) => a[0] - b[0]); let run = tiles.reduce((s, t) => s + (t.on === 1 ? 1 : 0), 0); for (const [, t] of want) { if (run >= cfg.jobs * 2) break; run++; load(t); } busy = want.length || run; stats.loading = want.length + todo.length;
      // every 400 ft square is drawn once: from its near tile when that is standing and close, else from its far tile
      const low = !cfg.lite || z < 32, flat = cfg.lite && z < 60, // from street level far roads and slabs cannot be seen
        shown = new Set(), sq = (t, k) => { const n = (t.b[2] - t.b[0]) / 400; return [t.b[0] / 400 + k % n, t.b[1] / 400 + Math.floor(k / n)]; }, id = c => c[0] * 1000 + c[1], off = c => away({ b: [c[0] * 400, c[1] * 400, c[0] * 400 + 400, c[1] * 400 + 400] }, x, y, z), reach = phone && z > 100 ? 0 : cfg.near * 1.1, /* phones in the air see the far squares only */ reachC = flat ? 2800 : phone && z < 300 ? 3200 : 1e9;
      const heavy = new Set(); if (phone) { const L = []; let sum = 0; for (const t of nearT) if (t.g) for (let k = 0; k < 4; k++) { const c = sq(t, k), d = off(c); if (d < reach) L.push([d, id(c), t.g.children.reduce((s, m) => s + (m.name === 'N' ? m.userData.q[k] / 3 : 0), 0)]); } L.sort((a, b) => a[0] - b[0]); for (const [, i, n] of L) if ((sum += n) > 20000 && n < sum) heavy.add(i); } // phones: at most 20,000 triangles of stonework up close, the nearest square first
      for (const t of nearT) if (t.g) { let h = 0; for (let k = 0; k < 4; k++) { const c = sq(t, k); if (off(c) < reach && !heavy.has(id(c))) { shown.add(id(c) + (t.old ? .5 : 0)); if (seen(c)) h |= 1 << k; } } const key = h | (low ? 16 : 0); if (key !== t.hide) { t.hide = key; t.g.visible = h > 0; for (const m of t.g.children) squares(m, k => h >> k & 1 && (low || (m.name !== 'L' && m.name !== 'U'))); } }
      for (const t of far) if (t.g) { let h = 0, tr = 0, fl = 0, no = 0; for (let k = 0; k < 16; k++) { const c = sq(t, k); if (!seen(c) || phone && off(c) > 3500) no |= 1 << k; if (shown.has(id(c) + (t.old ? .5 : 0))) h |= 1 << k; if (!cfg.lite || off(c) < cfg.trim || BRIDGES.has(id(c))) tr |= 1 << k; if (off(c) < reachC) fl |= 1 << k; } const key = [h, tr, fl, low, no].join(); if (key !== t.hide) { t.hide = key; t.g.visible = true; for (const m of t.g.children) { const trim = m.name === 'D' || m.name === 'M'; squares(m, k => !(h >> k & 1 && (low || m.name !== 'L') && !(phone && m.name === 'M')) && (!trim || tr >> k & 1) && ((m.name !== 'C' && m.name !== 'W') || fl >> k & 1), no); } } }
      if (lamps && z < 900) placeLamps(x, y); else if (lamps) lamps.count = 0;
      let tri = 0, calls = 0, n = 0; for (const t of tiles) if (t.g && t.g.visible) { n++; for (const m of t.g.children) if (m.visible) { tri += m.userData.tri; calls += m.geometry.groups.length || 1; } } stats.triangles = tri + (lamps ? lamps.count * 201 : 0); stats.calls = calls + 1; stats.tiles = n; } };
  const dispose = () => { dead = true; for (const t of tiles) drop(t); if (lamps) lamps.dispose(); for (const q of trash) q.dispose?.(); for (const k in U) U[k].value?.dispose?.(); scene.remove(group); };
  // replace(list): the same as `replaced`, later on; the squares it touches load again
  const replace = list => { const old = OUT; setOut(list); for (const t of tiles) if (t.on && [...old, ...OUT].some(r => hits(t, r))) drop(t); at = null; };
  return { group, update, top, boxes, spots, look(S) { sight = S; }, /** how rough the paving is for a tyre: 0 none .. .012 a dirt road */ grain: (x, y, z) => top(x, y, z) > -1e8 && setts ? .0035 : .0012, replace, setYear, dispose, stats, /** the lower level's lamps have one strength by day and by night, that for an eye used to the dark (sky.js, EYE.most): e = exposure in the open */ lampsBelow: e => { U.dk.value = 1.6 / Math.max(e || 1, 13); U.dd.value = Math.min(1.1, (1.1 / (e || 1)) ** 2); /* how bright the day outside is: next to nothing at night */ }, /** light on the lower streets, for everything that stands there: picture of daylight, lamps and height of the deck, and the strength of the lamps */ lower: { light: U.lm, lamps: U.dk, day: U.dd } };
}

function noise(THREE) { // four layers of soft clouds, the same on every machine
  const N = 256, o = new Uint8Array(N * N * 4); let s = 7; const rn = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 4; k++) { const f = new Float32Array(N * N); for (let e = 2, a = 1; e <= 6; e++, a *= .58) { const M = 1 << e, g = Array.from({ length: M * M }, rn); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x * M / N, v = y * M / N, i = u | 0, j = v | 0, p = u - i, q = v - j, P = p * p * (3 - 2 * p), Q = q * q * (3 - 2 * q), I = (i + 1) % M, J = (j + 1) % M; f[y * N + x] += a * ((g[j * M + i] * (1 - P) + g[j * M + I] * P) * (1 - Q) + (g[J * M + i] * (1 - P) + g[J * M + I] * P) * Q); } }
    let mn = 1e9, mx = -1e9; for (const v of f) { mn = Math.min(mn, v); mx = Math.max(mx, v); } for (let i = 0; i < N * N; i++) o[4 * i + k] = 255 * (f[i] - mn) / (mx - mn); }
  const t = new THREE.DataTexture(o, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }

export { mount, span };
