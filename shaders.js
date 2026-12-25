// All shader code. GLSL is shared through small blocks, joined in world.js.
const GLSL = {};

GLSL.head = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
#define PI 3.14159265
#define sat(x) clamp(x,0.,1.)
`;

// ---- hashes and tiling noise, used once at start to fill the noise textures
GLSL.noise = `
float h1(vec2 p){ p = fract(p*vec2(.1031,.1030)); p += dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
vec2 h2(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q += dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float grad(vec2 p, float per){ vec2 i=floor(p), f=p-i, u=f*f*f*(f*(f*6.-15.)+10.); float r[4];
  for(int k=0;k<4;k++){ vec2 o=vec2(k&1,k>>1); vec2 g=h2(mod(i+o,per)+per*7.)*2.-1.; r[k]=dot(g,f-o); }
  return mix(mix(r[0],r[1],u.x),mix(r[2],r[3],u.x),u.y); }
float cell(vec2 p, float per){ vec2 i=floor(p), f=p-i; float d=1.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o=vec2(x,y), v=o+h2(mod(i+o,per)+per*3.)-f; d=min(d,dot(v,v)); } return sqrt(d); }
float fbm(vec2 u, float per, int n){ float a=.5,s=0.; for(int i=0;i<n;i++){ s+=a*grad(u*per,per); per*=2.; a*=.5; } return s; }
float ridge(vec2 u, float per, int n){ float a=.5,s=0.,w=1.; for(int i=0;i<n;i++){ float r=1.-abs(grad(u*per,per))*2.2; r*=r*w; w=sat(r*1.6); s+=a*r; per*=2.; a*=.5; } return s; }
float billow(vec2 u, float per, int n){ float a=.5,s=0.; for(int i=0;i<n;i++){ s+=a*(1.-cell(u*per,per)); per*=2.; a*=.5; } return s; }
`;

// ---- where the heights live. Two maps: 49 km around the crest, 261 km for the horizon, and one computed close-up map
GLSL.height = `
uniform sampler2D nearH, farH, closeH; uniform vec4 closeBox; // x, z of the middle, half size, on/off
const float NEAR=24462., FARX=130464., FARZ0=-212004., FARZ1=48924.;
float two(vec4 t){ return t.r+t.g; }
float farHeight(vec2 p){ return two(texture(farH, vec2((p.x+FARX)/(2.*FARX), (p.y-FARZ0)/(FARZ1-FARZ0)))); }
float demHeight(vec2 p){ float e=max(abs(p.x),abs(p.y)); if(e>NEAR) return farHeight(p); float n=two(texture(nearH,p/(2.*NEAR)+.5)); return e<NEAR-1800. ? n : mix(n,farHeight(p),smoothstep(NEAR-1800.,NEAR-60.,e)); }
float closeMask(vec2 p){ vec2 d=abs(p-closeBox.xy)/closeBox.z; return closeBox.w*(1.-smoothstep(.86,.985,max(d.x,d.y))); }
float height(vec2 p){ float m=closeMask(p); if(m<=0.) return demHeight(p); float c=two(texture(closeH,(p-closeBox.xy)/(2.*closeBox.z)+.5)); return m>=1.? c : mix(demHeight(p),c,m); }
`;

// ---- gullies: waves that always run downhill, so slopes break up the way water breaks them up
GLSL.gully = `
vec3 gully(vec2 p, vec2 dir){ vec2 i=floor(p), f=p-i; vec3 s=vec3(0); float wt=0.;
  for(int y=-1;y<=2;y++) for(int x=-1;x<=2;x++){ vec2 o=vec2(x,y), v=f-o-(h2(i+o)-.5)*.9; float w=exp(-2.2*dot(v,v)), a=dot(v,dir)*6.2832; s+=vec3(cos(a),-sin(a)*dir)*w; wt+=w; }
  return s/wt; }
float carve(vec2 p, float h, vec2 g){ // g: slope of the real terrain
  float steep=length(g), on=smoothstep(.10,.60,steep), amp=62., size=430.; vec2 d=g; float add=0.;
  for(int k=0;k<5;k++){ vec2 dir=vec2(-d.y,d.x)/max(length(d),.25); vec3 e=gully(p/size,dir); add+=(.55-abs(e.x)*1.5)*amp*on; d+=e.yz*amp/size*5.*on; amp*=.50; size*=.47; }
  return add; }
`;

// ---- the air. Rayleigh, Mie and ozone, integrated along the view for a small sky map each frame
GLSL.air = `
const float RG=6360., RT=6460.; const vec3 BR=vec3(5.802,13.558,33.1)*1e-3, BO=vec3(.65,1.881,.085)*1e-3; const float BM=3.996e-3;
vec2 hitS(vec3 o, vec3 d, float r){ float b=dot(o,d), c=dot(o,o)-r*r, q=b*b-c; if(q<0.) return vec2(-1); q=sqrt(q); return vec2(-b-q,-b+q); }
vec3 dens(float h){ return vec3(exp(-h/8.), exp(-h/1.2), max(0.,1.-abs(h-25.)/15.)); }
vec3 ext(vec3 od, float haze){ return BR*od.x+BM*1.11*haze*od.y+BO*od.z; }
vec3 sunT(vec3 p, vec3 s, float haze){ vec2 g=hitS(p,s,RG-.5); float t=hitS(p,s,RT).y; vec3 od=vec3(0); float dt=t/10.; for(int i=0;i<10;i++){ vec3 q=p+s*dt*(float(i)+.5); od+=dens(max(0.,length(q)-RG))*dt; }
  float up=dot(normalize(p),s), dip=-sqrt(max(0.,1.-pow(RG/length(p),2.))); return exp(-ext(od,haze))*smoothstep(-.012,.012,up-dip); }
`;

GLSL.sky = `
uniform sampler2D skyMap; uniform vec3 sun; uniform vec2 sunFlat;
vec2 skyUV(vec3 d){ float e=asin(clamp(d.y,-1.,1.)), v=.5+.5*sign(e)*sqrt(abs(e)/(PI*.5)); vec2 f=normalize(d.xz+1e-6); return vec2(acos(clamp(dot(f,sunFlat),-1.,1.))/PI, v); }
vec3 skyAt(vec3 d){ vec2 u=skyUV(d); return texture(skyMap, vec2(mix(.5/128.,1.-.5/128.,u.x), u.y)).rgb; }
`;

// ---- ground: snow, rock, forest and low fields, chosen by height, steepness and noise
GLSL.ground = `
uniform sampler2D detail, noiseT; uniform vec3 key, sunCol, skyTop, skySide; uniform float time, snowLine, night;
uniform vec4 lampPos[4]; uniform vec3 lampCol[4];
float cloudShade(vec3 P){ vec2 q=(P.xz-key.xz/max(key.y,.12)*2500.*.4)/9000.+time*.0016; float n=texture(noiseT,q).r*.7+texture(noiseT,q*2.7+.3).r*.3; return mix(1.,.36,smoothstep(.52,.68,n)); }
float hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float towns(vec2 p){ return pow(smoothstep(.47,.80,texture(noiseT,p/6100.).b*.6+texture(noiseT,p/1900.).b*.4),1.6); }
vec3 homes(vec3 P, float steep, float dist){ // warm windows in the low valleys after dark
  float low=smoothstep(2050.,1250.,P.y)*smoothstep(.34,.10,steep); if(low*night<.01) return vec3(0); float much=towns(P.xz)*low; vec2 q=P.xz/62., i=floor(q), f=q-i-.5; float r=hh(i), on=step(1.-much*.62,r), size=max(.05,dist*.0000115); vec2 o=(vec2(hh(i+7.),hh(i+31.))-.5)*.6; float g=exp(-dot(f-o,f-o)/(size*size))*.0024/(size*size), far=much*.62*.0075; return mix(vec3(1.,.55,.22),vec3(1.,.80,.55),hh(i+3.))*mix(on*g,far,smoothstep(16000.,42000.,dist))*night*(7.+26.*hh(i+17.)); }
vec3 ground(vec3 P, vec3 N, float ao, float lit, float dist, vec3 V){
  vec4 n1=texture(noiseT,P.xz/5200.), n2=texture(noiseT,P.xz/870.), n3=texture(noiseT,P.xz/160.);
  float nearK=exp(-dist/2600.), midK=exp(-dist/9000.);
  vec4 d1=texture(detail,P.xz/210.), d2=texture(detail,P.xz/47.), d3=texture(detail,P.xz/9.);
  vec3 bump=vec3((d1.xy-.5)*1.5*midK+(d2.xy-.5)*1.5*nearK+(d3.xy-.5)*.8*exp(-dist/700.),0.).xzy;
  float steep=1.-N.y, h=P.y+(n1.r-.5)*900.+(n2.r-.5)*260.;
  float snow=smoothstep(snowLine-320.,snowLine+260.,h+N.z*-140.)*smoothstep(.335,.245,steep+(n3.r-.5)*.20+(d1.z-.5)*.30*midK+(d2.z-.5)*.26*nearK);
  snow=max(snow,smoothstep(snowLine+100.,snowLine+900.,h)*smoothstep(.43,.33,steep+(n2.b-.5)*.18+(d1.z-.5)*.34*midK+(d2.z-.5)*.3*nearK));
  float wood=smoothstep(1250.,1650.,h)*smoothstep(3150.,2750.,h)*smoothstep(.62,.42,steep)*smoothstep(.40,.56,n2.r*.55+n1.g*.5+(N.z<0.?.06:0.));
  float strata=texture(noiseT,vec2(P.y/420.+n2.r*.25,(P.x+P.z)/2600.)).r, fine=texture(noiseT,vec2(P.y/64.+n3.r*.2,(P.x-P.z)/900.)).g;
  vec3 rock=mix(vec3(.085,.078,.072),vec3(.23,.205,.18),strata*.75+n3.r*.35)*mix(1.,(.5+.9*d1.z)*(.62+.7*fine),midK);
  vec3 grass=mix(vec3(.105,.098,.045),vec3(.17,.135,.075),n2.g)*(.7+.6*n3.r);
  vec3 col=mix(grass,rock,smoothstep(.20,.42,steep+(n3.r-.5)*.25));
  col=mix(col,rock,smoothstep(3000.,3500.,h));
  float tree=texture(noiseT,P.xz/61.).b; vec3 pine=vec3(.017,.027,.018)*(.55+1.1*tree);
  col=mix(col,pine,wood*(.72+.28*step(.35,tree))); col=mix(col,vec3(.62,.66,.70),wood*snow*.32*tree);
  float sn=snow*(1.-wood*.72); vec3 white=vec3(.86,.89,.93)*(.93+.07*d1.z); col=mix(col,white,sn);
  N=normalize(N+bump*mix(1.,.34,sn)+vec3(n3.g-.5,0.,n3.b-.5)*wood*.9);
  float nl=dot(N,key), dif=mix(sat(nl),sat(nl*.8+.2),sn*.6);
  vec3 amb=mix(skySide,skyTop,sat(N.y*.5+.5))*mix(1.,ao,.92)*(1.-wood*.35);
  vec3 bounce=sunCol*.055*sat(-N.y*.5+.6)*ao*smoothstep(0.,.2,key.y);
  vec3 L=sunCol*dif*lit; vec3 R=reflect(-V,N);
  vec3 o=col*(L+amb+bounce);
  o+=sunCol*lit*sn*(pow(sat(dot(R,key)),24.)*.10+pow(sat(dot(V,-key)),6.)*.10*sat(nl+.4));
  o+=homes(P,steep,dist);
  for(int i=0;i<4;i++){ vec3 l=lampPos[i].xyz-P; float r=lampPos[i].w; if(r<=0.) continue; float q=dot(l,l)/(r*r); o+=col*lampCol[i]*sat(dot(N,normalize(l))*.6+.4)/(1.+q*9.)*smoothstep(1.,.2,q*.25); }
  return o; }
vec3 airOn(vec3 c, float dist, vec3 V, vec3 P, float camY, float haze){ // what the air between does to it
  float dy=P.y-camY, a=exp(-max(camY,0.)/7600.), k=abs(dy)<1.?1.:(1.-exp(-dy/7600.))/(dy/7600.), od=dist*a*k;
  float am=exp(-max(camY-600.,0.)/1500.), km=abs(dy)<1.?1.:(1.-exp(-dy/1500.))/(dy/1500.), om=dist*am*max(km,0.)*haze;
  vec3 T=exp(-(vec3(5.802,13.558,33.1)*1e-6*1.15*od+vec3(1.1e-5)*om)); vec3 d=V; d.y=max(d.y,.012); d=normalize(d);
  return c*T+skyAt(d)*(1.-T)*mix(vec3(1.),vec3(.92,.96,1.05),.5); }
`;

GLSL.full = `out vec2 uv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); uv=p; gl_Position=vec4(p*2.-1.,1.,1.); }`;

/* ======================= passes that run once ======================= */
GLSL.bakeNoise = `in vec2 uv; out vec4 o; void main(){ float a=fbm(uv,4.,7)*.95+.5, b=billow(uv+.13,6.,5), r=ridge(uv+.37,5.,6); o=vec4(sat(a),sat(r*.95),sat(b*1.15),h1(floor(uv*512.)+7.)); }`;
GLSL.bakeDetail = `in vec2 uv; out vec4 o; float f(vec2 u){ return ridge(u,4.,6)*.55+fbm(u+.21,9.,5)*.8+.1; } void main(){ float e=1./512., h=f(uv); vec2 g=vec2(f(uv+vec2(e,0))-h,f(uv+vec2(0,e))-h)*13.; o=vec4(sat(.5-g*.5),sat(h),h1(floor(uv*512.))); }`;
GLSL.bakeClose = `in vec2 uv; out vec4 o; void main(){ vec2 p=closeBox.xy+(uv*2.-1.)*closeBox.z; float e=70., h=demHeight(p); vec2 g=vec2(demHeight(p+vec2(e,0))-demHeight(p-vec2(e,0)),demHeight(p+vec2(0,e))-demHeight(p-vec2(0,e)))/(2.*e);
  h+=carve(p,h,g); float hi=floor(h/64.)*64.; o=vec4(hi,h-hi,0,1); }`;
// normal (xz), openness to the sky, and the two horizon angles: east and west
GLSL.bakeLight = `in vec2 uv; out vec4 o; uniform vec4 box; uniform float px; uniform vec2 east, west; uniform int what;
  float H(vec2 p){ return height(p); }
  float horizon(vec2 p, float h, vec2 d){ float m=-.2, t=px*1.2; for(int i=0;i<44;i++){ m=max(m,(H(p+d*t)-h-t*t/14600000.)/t); t*=1.145; } return atan(m); }
  void main(){ vec2 p=mix(box.xy,box.zw,uv); float h=H(p);
    if(what==0){ vec2 g=vec2(H(p+vec2(px,0))-H(p-vec2(px,0)),H(p+vec2(0,px))-H(p-vec2(0,px)))/(2.*px); vec3 n=normalize(vec3(-g.x,1.,-g.y)); o=vec4(n.xz*.5+.5,0,1); }
    else { float a=0.; for(int k=0;k<8;k++){ float q=float(k)*.7854+.3; vec2 d=vec2(cos(q),sin(q)); float m=0.,t=px*2.; for(int i=0;i<12;i++){ m=max(m,(H(p+d*t)-h)/t); t*=1.55; } a+=1.-m/sqrt(1.+m*m); }
      o=vec4((horizon(p,h,east)+.2)/1.6,(horizon(p,h,west)+.2)/1.6,a/8.,1); } }`;

/* ======================= every frame ======================= */
GLSL.skyMap = `in vec2 uv; out vec4 o; uniform vec3 sun; uniform float haze, camKm, night; 
  void main(){ float x=(uv.x-.5/128.)/(1.-1./128.), s=uv.y*2.-1., e=sign(s)*s*s*PI*.5, a=x*PI; vec3 f=vec3(cos(a)*cos(e),sin(e),sin(a)*cos(e)), S=vec3(length(sun.xz),sun.y,0.), p=vec3(0,RG+camKm,0);
    vec2 g=hitS(p,f,RG), t=hitS(p,f,RT); float end=g.x>0.?g.x:t.y, mu=dot(f,S); vec3 L=vec3(0), T=vec3(1); float t0=0.;
    float pr=3./(16.*PI)*(1.+mu*mu), gm=.80, pm=3./(8.*PI)*((1.-gm*gm)*(1.+mu*mu))/((2.+gm*gm)*pow(max(1.+gm*gm-2.*gm*mu,1e-3),1.5));
    for(int i=0;i<30;i++){ float t1=end*pow((float(i)+1.)/30.,1.7), dt=t1-t0; vec3 q=p+f*(t0+dt*.5); t0=t1; vec3 d=dens(max(0.,length(q)-RG)); vec3 st=exp(-ext(d,haze)*dt); vec3 sT=sunT(q,S,haze);
      float day=smoothstep(-.16,.25,dot(normalize(q),S)); vec3 ms=vec3(.085,.105,.135)*day*day; vec3 sc=BR*d.x*(sT*pr+ms)+BM*haze*d.y*(sT*pm+ms); vec3 k=max(BR*d.x+BM*1.11*haze*d.y+BO*d.z,1e-7); L+=T*sc*(1.-st)/k; T*=st; }
    L*=20.; if(g.x>0.) L+=T*vec3(.10,.10,.11)*sunT(p,S,haze)*max(S.y,0.)*20./PI*.6;
    float tw=smoothstep(-.24,-.05,S.y)*smoothstep(.10,-.05,S.y); L+=tw*(mix(vec3(.075,.125,.25),vec3(.018,.045,.13),sat(f.y*1.9))+vec3(.62,.27,.10)*pow(sat(mu*.5+.52),7.)*exp(-max(f.y,0.)*7.5)*(.35+.65*smoothstep(-.16,-.03,S.y)))*(f.y>-.2?1.:.3); L+=vec3(.0016,.0026,.0052)*night*(.5+.7*exp(-abs(f.y)*3.5)); o=vec4(L,1); }`;

GLSL.landV = `layout(location=0) in vec2 g; layout(location=1) in vec4 node; uniform mat4 VP; uniform vec3 cam; uniform float grid, reach; out vec3 P; out float vd;
  void main(){ float s=node.z; vec2 q=node.xy+g*s; float d=distance(vec3(q.x,height(q),q.y),cam), hi=reach*s, k=sat((d/hi-.62)/.33); if(node.w<.5) k=0.; vec2 i=g*grid; q=node.xy+(i-fract(i*.5)*2.*k)/grid*s;
    float h=height(q); P=vec3(q.x,h,q.y); vec2 r=q-cam.xz; vd=dot(r,r); vec3 w=P; w.y-=vd/14600000.; gl_Position=VP*vec4(w-cam,1.); }`;
GLSL.landF = `in vec3 P; in float vd; out vec4 o; uniform vec3 cam; uniform sampler2D nearN, nearL, farN, farL, closeN, closeL; uniform float haze, eastness, soft;
  void main(){ vec2 un=P.xz/(2.*NEAR)+.5, uf=vec2((P.x+FARX)/(2.*FARX),(P.z-FARZ0)/(FARZ1-FARZ0)), uc=(P.xz-closeBox.xy)/(2.*closeBox.z)+.5; float e=max(abs(P.x),abs(P.z)), kn=1.-smoothstep(NEAR-1800.,NEAR-60.,e), kc=closeMask(P.xz);
    vec2 n=texture(farN,uf).xy; vec3 l=texture(farL,uf).xyz; n=mix(n,texture(nearN,un).xy,kn); l=mix(l,texture(nearL,un).xyz,kn); n=mix(n,texture(closeN,uc).xy,kc); l=mix(l,texture(closeL,uc).xyz,kc);
    n=n*2.-1.; vec3 N=vec3(n.x,sqrt(max(.02,1.-dot(n,n))),n.y); float hor=mix(l.y,l.x,eastness)*1.6-.2, el=asin(key.y), lit=smoothstep(-soft,soft,el-hor)*cloudShade(P);
    vec3 w=P; w.y-=vd/14600000.; vec3 V=w-cam; float dist=length(V); V/=dist; vec3 c=airOn(ground(P,N,l.z,lit,dist,V),dist,V,P,cam.y,haze); float end=min(FARX-abs(P.x),min(FARZ1-P.z,P.z-FARZ0)); c=mix(skyAt(normalize(vec3(V.x,max(V.y,.006),V.z))),c,smoothstep(0.,17000.,end)); o=vec4(c,1./(1.+dist*.001)); }`;   // the map ends in haze, not in an edge

GLSL.skyF = `in vec2 uv; out vec4 o; uniform mat4 IVP; uniform float aspect; uniform vec3 sunDisk; uniform sampler2D noiseT; uniform float time, night, aurora; uniform vec3 cirCol; uniform float cirrus; uniform sampler2D spec;
  float star(vec3 d){ vec3 a=abs(d); vec2 p=a.y>max(a.x,a.z)?d.xz/a.y:a.x>a.z?d.yz/a.x+7.:d.xy/a.z+13.; p*=95.; vec2 i=floor(p); vec2 r=h2(i+91.); float m=h1(i+5.); vec2 v=p-i-.2-.6*r; return smoothstep(.93,1.,m)*exp(-dot(v,v)*170.)*(.25+2.6*pow(fract(m*57.),9.)); }
  vec3 curtain(vec3 d){ // light standing in the high air. Along it, brightness and height follow the spectrum
    vec3 s=vec3(0); if(d.y<.015) return s; float j=h1(gl_FragCoord.xy+fract(time*7.3)*97.);
    for(int i=0;i<34;i++){ float y=.72+pow((float(i)+j)/34.,1.35)*1.9; vec3 q=d*(y/(d.y*1.05+.18)); float u=q.x/1.39+.5; if(u<=0.||u>=1.) continue;
      float fold=(texture(noiseT,vec2(q.x*.085+time*.0021,.31)).r-.5)*2.2+(texture(noiseT,vec2(q.x*.36-time*.004,.77)).r-.5)*.32; float z=-q.z-2.35-fold; float I=texture(spec,vec2(u,.5)).r; float band=exp(-z*z*26.);
      float ray=.55+.9*texture(noiseT,vec2(q.x*1.4+time*.006,.12)).r; float top=.30+I*1.5, v=(y-.72)/top; float a=band*I*ray*smoothstep(0.,.05,v)*exp(-v*2.7); vec3 tint=mix(vec3(.16,1.,.52),mix(vec3(.30,.45,1.),vec3(1.,.20,.46),sat(u*1.5-.25)),sat(v*1.5)); s+=a*tint; }
    return s*.42; }
  void main(){ vec2 q=uv*2.-1.; vec4 w=IVP*vec4(q,1.,1.); vec3 d=normalize(w.xyz/w.w); vec3 c=skyAt(normalize(vec3(d.x,max(d.y,.006),d.z))); float m=dot(d,sun); float gl=sat(m); c+=sunDisk*(smoothstep(.999962,.999988,m)*.35+.012*pow(gl,26000.)+.0011*pow(gl,2600.)+.00022*pow(gl,260.))*(d.y>-.02?1.:0.);
    if(night>.01){ c+=vec3(.82,.9,1.)*star(d)*night*.5*sat(d.y*7.); float mw=texture(noiseT,vec2(atan(d.x,-d.z)*.35,d.y*.6)).r; c+=vec3(.010,.011,.016)*night*smoothstep(.45,.8,mw)*exp(-pow((d.y-.45-d.x*.45)*3.,2.)); }
    if(d.y>.01){ vec2 q2=d.xz/(d.y+.09)*.55; float s1=texture(noiseT,q2*vec2(.11,.23)+time*.00035).r, s2=texture(noiseT,q2*vec2(.35,1.1)+s1*.12).r, s3=texture(noiseT,q2*vec2(.9,4.1)+s2*.10).r; float ci=smoothstep(.50,.86,s1*.60+s2*.32+s3*.18)*smoothstep(.02,.16,d.y)*cirrus; float mu=max(m,0.); vec3 lit=cirCol*(.35+.65*mu*mu+2.2*pow(mu,14.)); c=mix(c,c*.55+lit,ci*.62); }
    if(aurora>.001) c+=curtain(d)*aurora; o=vec4(c,0.); }`;

// fog as a volume, at low resolution: valley fog and low cloud, lit by the sun, shadowed by the mountains
GLSL.fogF = `in vec2 uv; out vec4 o; uniform sampler2D scene; uniform mat4 IVP; uniform vec3 cam; uniform vec4 fog; uniform vec4 fog2; uniform float eastness, soft; uniform sampler2D nearL; uniform int steps; uniform float frame, keep; uniform sampler2D was; uniform mat4 VP0; uniform vec3 cam0; 
  float dens(vec3 p, out float up){ vec2 w=vec2(time*7.,time*3.); float a=texture(noiseT,(p.xz+w)/11000.).r, b=texture(noiseT,(p.xz+w*1.7)/3100.+a*.12).b, c=texture(noiseT,(p.xz-w*.6+vec2(p.y*1.3,p.y*.7))/980.).b; float top=fog.x+(a-.5)*fog.z*2.4+(b-.5)*fog.z*1.5+(c-.45)*fog.z*.55; up=top-p.y; return smoothstep(0.,fog.z*.55,up)*(.45+.9*c)+fog2.x*exp(-max(p.y-fog2.y,0.)/fog2.z); }
  void main(){ vec2 uw=uv+(fract(frame*vec2(.6180,.7549))-.5)/vec2(textureSize(was,0)); float a=texture(scene,uw).a; vec4 w=IVP*vec4(uw*2.-1.,1.,1.); vec3 d=normalize(w.xyz/w.w); float dist=a<.0009?1e6:(1./a-1.)*1000.; float roof=fog.x+fog.z*2.2, t0=0., t1=min(dist,fog.w); 
    if(cam.y>roof){ if(d.y>=-.002){ o=vec4(0,0,0,1); return; } t0=(roof-cam.y)/d.y; } else if(d.y>.002) t1=min(t1,(roof-cam.y)/d.y); if(t0>=t1){ o=vec4(0,0,0,1); return; } t1=min(t1,t0+34000.);
    float mid=0.; float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+frame*5.588,vec2(.06711056,.00583715)))), T=1.; vec3 L=vec3(0); float mu=dot(d,key), ph=mix(.55,1.,sat(mu*.5+.5))+2.4*pow(sat(mu),7.); float el=asin(key.y), n=float(steps), tp=t0; vec3 amb=mix(skySide,skyTop,.62);
    for(int i=0;i<steps;i++){ float k=(float(i)+j)/n, t=t0+(t1-t0)*k*k*(.3+.7*k), dt=t-tp; tp=t; vec3 p=cam+d*t; p.y+=t*t/14600000.; float up, D=dens(p,up)*fog.y; if(D<1e-7) continue; float hor=mix(texture(nearL,p.xz/(2.*NEAR)+.5).y,texture(nearL,p.xz/(2.*NEAR)+.5).x,eastness)*1.6-.2; float gh=demHeight(p.xz); float s=max(abs(p.x),abs(p.z))>NEAR?1.:smoothstep(-soft*1.5,soft*2.5,el-hor+sat((p.y-gh)/2500.)*.55);
      float self=exp(-max(up,0.)*D*1.6*(1.-sat(key.y)*.6)), tr=exp(-D*dt); vec3 c=sunCol*s*self*ph*.30+amb*(.62+.38*exp(-max(up,0.)/260.)); if(night>.01) c+=vec3(1.,.47,.17)*towns(p.xz)*smoothstep(2050.,1250.,gh)*night*.085*exp(-max(p.y-gh,0.)/420.)*smoothstep(38000.,9000.,t); for(int q=0;q<4;q++){ if(lampPos[q].w<=0.) continue; vec3 v=lampPos[q].xyz-p; c+=lampCol[q]*.10/(1.+dot(v,v)/(lampPos[q].w*lampPos[q].w)*9.); }
      L+=T*c*(1.-tr); T*=tr; if(mid==0.&&T<.6) mid=t; if(T<.01) break; }
    vec3 dd=d; dd.y=max(dd.y,.012); vec3 A=exp(-vec3(5.802,13.558,33.1)*1e-6*(t0+min(t1-t0,9000.)*.5)*.62); A*=1.-smoothstep(14000.,75000.,t0); L=L*A+skyAt(normalize(dd))*(1.-A)*(1.-T); o=vec4(L,T);
    if(keep>0.){ vec3 w0=cam+d*(mid>0.?mid:t1); vec4 h=VP0*vec4(w0-cam0,1.); vec2 q=h.xy/h.w*.5+.5; if(h.w>0.&&q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){ vec4 k=texture(was,q); if(!any(isnan(k))) o=mix(o,k,keep); } } if(any(isnan(o))) o=vec4(0,0,0,1); }`;

GLSL.mixF = `in vec2 uv; out vec4 o; uniform sampler2D scene, fogT; uniform vec2 fpx; void main(){ vec4 s=texture(scene,uv); vec2 q=uv/fpx-.5, i=floor(q), f=q-i; vec4 F=vec4(0); float W=0.; for(int k=0;k<4;k++){ vec2 t=vec2(k&1,k>>1), c=(i+t+.5)*fpx; float a=texture(scene,c).a, w=(abs(1.-t.x-f.x)+.02)*(abs(1.-t.y-f.y)+.02)/(.0006+abs(a-s.a)*(a<.0012!=s.a<.0012?60.:1.)); F+=texture(fogT,c)*w; W+=w; } F/=W; o=vec4(s.rgb*F.a+F.rgb, s.a); }`;
GLSL.downF = `in vec2 uv; out vec4 o; uniform sampler2D src; uniform vec2 px; uniform float cut; void main(){ vec3 c=vec3(0); for(int y=-1;y<=1;y+=2) for(int x=-1;x<=1;x+=2){ vec3 s=texture(src,uv+vec2(x,y)*px).rgb; if(any(isnan(s))) s=vec3(0); s=min(s,vec3(60.)); c+=s/(1.+cut*max(s.r,max(s.g,s.b))); } c*=.25; c/=max(1e-4,1.-cut*max(c.r,max(c.g,c.b))); o=vec4(max(c,0.),1); }`;
GLSL.upF = `in vec2 uv; out vec4 o; uniform sampler2D src; uniform vec2 px; uniform float gain; void main(){ vec3 c=texture(src,uv).rgb*4.; for(int k=0;k<4;k++){ vec2 a=vec2(k&1,k>>1)*2.-1.; c+=texture(src,uv+a*px).rgb+2.*texture(src,uv+vec2(k==0?1:k==1?-1:0,k==2?1:k==3?-1:0)*px).rgb; } o=vec4(c/16.*gain,1); }`;
GLSL.finalF = `in vec2 uv; out vec4 o; uniform sampler2D scene, bloom; uniform float expo, time, white, line; uniform vec2 px; uniform vec3 lineCol; uniform vec4 shade; 
  vec3 film(vec3 c){ c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c; c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081); return sat(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c); }
  void main(){ vec4 s=texture(scene,uv); vec3 c=mix(s.rgb,texture(bloom,uv).rgb,.085); 
    if(line>.001&&texture(scene,uv+vec2(0,px.y*2.2)).a<.0012){ float m=.0012, a=0., q[4]; for(int k=0;k<4;k++){ q[k]=texture(scene,uv-vec2(0,px.y*(float(k)+1.))).a; m=max(m,q[k]); } for(int k=0;k<4;k++) a+=(m>.0012?q[k]/m:0.)*(k==0?.55:k==1?.35:.12); c=mix(c,lineCol,sat(a*(1.-sat(s.a/m)*.8))*line); }
    vec2 q=uv-.5; c*=1.-dot(q,q)*.42; c=film(c*expo*1.6); c=pow(c,vec3(1./2.2)); c=mix(c,vec3(.93,.95,.97),white); float g=fract(sin(dot(gl_FragCoord.xy+fract(time)*61.,vec2(12.9898,78.233)))*43758.5453)-.5; c+=g*.018; o=vec4(c,1); }`;

/* ======================= things that stand in the world ======================= */
// glass plates: thin slabs, content glowing inside the glass
GLSL.plateV = `const vec3 C[8]=vec3[8](vec3(-1,0,-1),vec3(1,0,-1),vec3(1,1,-1),vec3(-1,1,-1),vec3(-1,0,1),vec3(1,0,1),vec3(1,1,1),vec3(-1,1,1)); const int I[36]=int[36](4,5,6,4,6,7, 1,0,3,1,3,2, 5,1,2,5,2,6, 0,4,7,0,7,3, 7,6,2,7,2,3, 0,1,5,0,5,4);
  uniform mat4 VP; uniform vec3 cam, at, size; uniform float turn; out vec3 P, L; flat out vec3 N;
  void main(){ int f=gl_VertexID/6; vec3 c=C[I[gl_VertexID]]; L=c; vec3 q=c*size, n=f==0?vec3(0,0,1):f==1?vec3(0,0,-1):f==2?vec3(1,0,0):f==3?vec3(-1,0,0):f==4?vec3(0,1,0):vec3(0,-1,0); float s=sin(turn), k=cos(turn); mat3 R=mat3(k,0,-s, 0,1,0, s,0,k); N=R*n; P=at+R*q; gl_Position=VP*vec4(P-cam,1.); }`;
GLSL.plateF = `in vec3 P, L; flat in vec3 N; out vec4 o; uniform vec3 cam, size; uniform sampler2D face; uniform float glow, haze, shown; uniform vec3 edge;
  void main(){ vec3 V=P-cam; float dist=length(V); V/=dist; float nv=abs(dot(N,V)); vec3 n=dot(N,V)>0.?-N:N; float fr=.04+.96*pow(1.-nv,5.); vec3 R=reflect(V,n); R.y=abs(R.y); vec3 rf=skyAt(normalize(R)); float a=.10+fr*.8; vec3 c=rf*fr+vec3(.55,.8,.75)*(skySide*.012);
    bool broad=abs(L.z)>.999; if(broad){ vec2 u=vec2(L.x*.5*sign(dot(N,V)<0.?1.:-1.)*sign(L.z)+.5,1.-L.y); vec4 t=dot(N,V)<0.?texture(face,u):vec4(0); c+=t.rgb*t.rgb*glow*shown; a=max(a,t.a*.80*shown); vec2 e=min(u,1.-u)*vec2(size.x*2.,size.y); float rim=exp(-min(e.x,e.y)/1.3); c+=edge*rim*glow*.5; a=max(a,rim*.6); float grime=texture(noiseT,u*vec2(1.6,1.)).r; c+=skySide*.02*smoothstep(.55,.8,grime); }
    else { c=edge*glow*(1.1+.7*texture(noiseT,P.xy*.05).r)+rf*.4; a=.95; }
    c+=sunCol*pow(sat(dot(R,key)),700.)*6.*fr; c=airOn(c,dist,V,P,cam.y,haze); o=vec4(c*1.,a); o.rgb*=1.; }`;
// a thin beam of laser light
GLSL.beamV = `uniform mat4 VP; uniform vec3 cam, a, b; uniform float wide; out vec2 u; out vec3 P; void main(){ vec2 c=vec2(gl_VertexID&1,(gl_VertexID>>1)&1); vec3 p=mix(a,b,c.y), d=normalize(b-a), s=normalize(cross(d,p-cam)); float w=max(wide,length(p-cam)*.0019); p+=s*w*(c.x*2.-1.); u=c; P=p; gl_Position=VP*vec4(p-cam,1.); }`;
GLSL.beamF = `in vec2 u; in vec3 P; out vec4 o; uniform vec3 beamCol, cam; uniform sampler2D noiseT; uniform float time, reachB; void main(){ float x=u.x*2.-1.; float core=exp(-x*x*22.), halo=exp(-x*x*3.5)*.10; float dust=.45+1.1*texture(noiseT,P.xz/900.+time*.012+P.y/700.).b; o=vec4(beamCol*(core+halo)*dust*smoothstep(reachB,reachB-.06,u.y),0.); }`;
// the range a visitor draws: their line is the crest, the rest is worked out the way water would leave it
GLSL.drawnMap = `in vec2 uv; out vec4 o; uniform sampler2D ridgeT; uniform vec4 span; uniform vec3 fwd, rgt, org; uniform float rise; 
  float crest(float u){ return texture(ridgeT,vec2(u,.5)).r*4200.; }
  void main(){ float x=(uv.x*2.-1.)*span.x, z=(uv.y*2.-1.)*span.y; vec2 w=org.xz+rgt.xz*x+fwd.xz*z; float wob=(texture(noiseT,w/2600.).r-.5)*620.; float c=crest(uv.x+(texture(noiseT,w/1900.+.4).r-.5)*.035*smoothstep(0.,700.,abs(z))), e=.004, cx=(crest(uv.x+e)-crest(uv.x-e))/(4.*e*span.x), zz=abs(z+wob*smoothstep(0.,900.,abs(z)));
    float h=c-zz*(.62+.25*texture(noiseT,w/3300.).r)-smoothstep(200.,1500.,zz)*120.; vec2 g=rgt.xz*cx-fwd.xz*sign(z)*.70; h+=carve(w,h,g)*smoothstep(80.,600.,c)*(.35+.65*smoothstep(0.,160.,zz)); h=h*rise-(1.-rise)*500.; o=vec4(floor(h/64.)*64.,h-floor(h/64.)*64.,0,1); }`;
GLSL.drawnLight = `in vec2 uv; out vec4 o; uniform sampler2D drawnH; uniform vec4 span; uniform vec3 fwd, rgt, key; float H(vec2 u){ vec2 t=texture(drawnH,u).rg; return t.r+t.g; }
  void main(){ vec2 px=vec2(1./1024.,1./384.); float h=H(uv); float gx=(H(uv+vec2(px.x,0))-H(uv-vec2(px.x,0)))/(4.*px.x*span.x), gz=(H(uv+vec2(0,px.y))-H(uv-vec2(0,px.y)))/(4.*px.y*span.y); vec3 n=normalize(vec3(-gx,1.,-gz)), N=n.x*rgt+n.z*fwd+vec3(0,n.y,0);
    vec2 d=normalize(vec2(dot(key,rgt),dot(key,fwd))+1e-5); float m=-.3, t=14., ao=0.; for(int i=0;i<30;i++){ vec2 q=uv+d*t/(2.*span.xy); m=max(m,(H(q)-h)/t); t*=1.18; } for(int k=0;k<6;k++){ float a=float(k)*1.047; float mm=0.; for(int j=1;j<5;j++){ float r=float(j*j)*26.; mm=max(mm,(H(uv+vec2(cos(a),sin(a))*r/(2.*span.xy))-h)/r); } ao+=1.-mm/sqrt(1.+mm*mm); }
    o=vec4(normalize(N).xz*.5+.5,(atan(m)+.3)/1.6,ao/6.); }`;
GLSL.drawnV = `layout(location=0) in vec2 g; uniform mat4 VP; uniform vec3 cam, fwd, rgt, org; uniform vec4 span; uniform sampler2D drawnH; uniform vec2 cellN; out vec3 P; out vec2 u; void main(){ vec2 c=vec2(gl_InstanceID%int(cellN.x),gl_InstanceID/int(cellN.x)); u=(c+g)/cellN; vec2 t=texture(drawnH,u).rg; P=org+rgt*(u.x*2.-1.)*span.x+fwd*(u.y*2.-1.)*span.y; P.y=org.y+t.r+t.g; vec3 w=P-cam; w.y-=dot(w.xz,w.xz)/14600000.; gl_Position=VP*vec4(w,1.); }`;
GLSL.drawnF = `in vec3 P; in vec2 u; out vec4 o; uniform sampler2D drawnL, ridgeT; uniform vec3 cam, lineCol; uniform float haze, soft, hot; uniform vec4 span; void main(){ vec4 l=texture(drawnL,u); vec2 n=l.xy*2.-1.; vec3 N=vec3(n.x,sqrt(max(.03,1.-dot(n,n))),n.y); float lit=smoothstep(-soft*2.,soft*2.,asin(key.y)-(l.z*1.6-.3)); vec3 V=P-cam; float dist=length(V); V/=dist; vec3 c=ground(P,N,l.w,lit,dist,V); float z=abs(u.y*2.-1.)*span.y; c+=lineCol*hot*exp(-z/26.); o=vec4(airOn(c,dist,V,P,cam.y,haze),1./(1.+dist*.001)); }`;
