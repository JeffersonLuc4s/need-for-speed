// Shader do mundo: um programa por variante (opaco, recorte, reflexo/cubemap), todos os KIND por ramificação.
import { TEX } from '../../world/texnames.js';
import { KIND } from '../../core/meshbuilder.js';
import { FRAME, SKYFN, LIGHTFN } from './common.js';

const L = n => `#define L_${n.toUpperCase()} ${TEX[n]}.\n`;
const CONST = ['grass', 'rock', 'sand', 'dirt', 'shop_a', 'shop_c', 'house_wall', 'house_wall2'].map(L).join('') + Object.entries(KIND).map(([k, v]) => `#define K_${k} ${v}\n`).join('');

export const WORLD_VS = `layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; layout(location=2) in vec2 aUV; layout(location=3) in vec4 aCol; layout(location=4) in vec4 aMat; layout(location=5) in vec4 aI0; layout(location=6) in vec4 aI1;
${FRAME}
uniform vec2 uInst; // x: instanciado, y: distância em que as instâncias somem
#ifdef DEPTH_ONLY
uniform mat4 uLVP;
#endif
out vec3 vP,vN; out vec2 vUV; out vec4 vC; flat out vec4 vM;
void main(){
  vec3 p=aPos,n=aNrm.xyz; vC=aCol; vM=aMat;
  if(uInst.x>.5){
    float c=cos(aI0.w),s=sin(aI0.w),k=aI1.x; if(uInst.y>0.) k*=1.-smoothstep(uInst.y*.86,uInst.y,distance(aI0.xz,uCam.xz));
    p*=k; p=vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c)+aI0.xyz; n=vec3(n.x*c+n.z*s,n.y,-n.x*s+n.z*c); vC.rgb*=aI1.yzw; vM.w=mod(aMat.w+floor(h21(aI0.xz)*255.),256.);
    if(int(aMat.y)==${KIND.TRAFFIC}) vM.w=aMat.w;
  }
  if(int(aMat.y)==${KIND.FOLIAGE}&&aNrm.w>0.){ float t=TIME*(1.1+RAIN), a=p.x*.21+p.z*.17; p.xz+=vec2(sin(t+a)+.4*sin(t*2.7+a*3.),cos(t*.9+a*1.3)*.7)*aNrm.w*(.14+.16*RAIN); }
  vP=p; vN=n; vUV=aUV;
#ifdef DEPTH_ONLY
  gl_Position=uLVP*vec4(p,1.);
#else
  gl_Position=uVP*vec4(p,1.);
#endif
}`;

export const WORLD_DEPTH_FS = `in vec2 vUV; flat in vec4 vM; uniform sampler2DArray uTex; void main(){
#ifdef CUT
  if(texture(uTex,vec3(vUV,vM.x)).a<.45) discard;
#endif
}`;

export const WORLD_FS = CONST + FRAME + SKYFN + LIGHTFN + `
in vec3 vP,vN; in vec2 vUV; in vec4 vC; flat in vec4 vM; out vec4 o;
uniform sampler2DArray uTex; uniform sampler2D uNoise,uRefl,uReflB,uReflC; uniform samplerCube uEnv;
vec3 env(vec3 R, float r){
  vec3 s=skyGrad(R);
#if defined(FULL) && defined(ENVMAP)
  s=mix(s,textureLod(uEnv,R,r*6.).rgb,uMisc.y);
#endif
  return s;
}
// Inclina a normal pela diferença de altura entre pixels vizinhos (dispensa tangentes).
vec3 bump(vec3 N, vec3 dx, vec3 dy, float hx, float hy){ vec3 a=cross(dy,N), b=cross(N,dx); float d=dot(dx,a); return normalize(abs(d)*N-sign(d)*(hx*a+hy*b)); }
// Janela acesa: cor e intensidade por célula. r = quatro sorteios.
vec3 lampColor(float x){ return x<.46?vec3(1.,.62,.3):x<.72?vec3(1.,.8,.55):x<.9?vec3(.72,.88,1.):x<.96?vec3(.3,.5,1.):vec3(1.,.35,.55); }
// Cômodo falso atrás do vidro: raio no espaço da janela até as paredes de uma caixa.
vec3 room(vec2 f, vec3 vt, vec4 r, vec3 lc){
  vec3 dir=vec3(vt.xy,max(vt.z,.12)), pos=vec3(f,0.), t=(step(vec3(0.),dir)-pos)/(dir+1e-5); t.z=1.15/dir.z; float k=min(t.x,min(t.y,t.z)); vec3 h=pos+dir*k;
  vec3 wall=mix(vec3(.75,.68,.58),vec3(.5,.62,.66),r.w)*(.55+.45*r.z), c=k==t.z?wall*.85:k==t.y?(dir.y>0.?vec3(1.):vec3(.3,.22,.16)):wall*.65;
  if(k==t.z){ vec2 q=abs(h.xy-vec2(.3+.4*r.x,.42)); if(q.x<.16&&q.y<.2) c=mix(vec3(.12,.1,.09),vec3(.3,.12,.08),r.y); if(h.y<.22+.1*r.z) c*=.35; }
  float lamp=1./(.25+dot(h-vec3(.5,.95,.5),h-vec3(.5,.95,.5))*1.8); return c*lc*lamp*.42;
}
void main(){
  int K=int(vM.y+.5); vec3 p=vP, V=uCam.xyz-p; float dist=length(V); V/=dist;
#ifdef CLIP
  if(dot(uPlane.xyz,p)+uPlane.w<.1+dist*.012) discard;
#endif
  vec2 ux=dFdx(vUV), uy=dFdy(vUV); vec3 px=dFdx(p), py=dFdy(p);
  vec4 t=textureGrad(uTex,vec3(vUV,vM.x),ux,uy);
#ifdef CUT
  if(K==K_FOLIAGE||t.a<.99){ // limiar corrigido pelo mip: copa distante não some nem cintila
    float lod=max(0.,.5*log2(max(dot(ux,ux),dot(uy,uy))*262144.)), a=t.a*(1.+lod*.22);
#ifdef A2C
    t.a=sat((a-.5)/max(fwidth(a),.08)+.5); if(t.a<.04) discard;
#else
    if(a<.5) discard;
#endif
  }
  float cover=t.a;
#endif
  vec3 Ng=normalize(gl_FrontFacing?vN:-vN), N=Ng; float ao=vM.z/255., rough=.88, f0=.03, reflK=0.; vec3 alb=lin(t.rgb)*(K==K_TERRAIN?vec3(1.):lin(vC.rgb)), emi=vec3(0.), refl=vec3(0.);
  float glow=vC.a; float outdoor=smoothstep(.2,.55,ao);
#ifdef FULL
  float foot=max(length(px),length(py)); // metros por pixel
#else
  float foot=1.;
#endif
  bool ground=K==K_ROAD||(K==K_STD&&Ng.y>.8);
  if(ground){
    vec2 w=p.xz; vec4 n1=textureGrad(uNoise,w/67.,px.xz/67.,py.xz/67.), n2=textureGrad(uNoise,w/11.3,px.xz/11.3,py.xz/11.3); float h=luma(t.rgb), smo=t.a;
    float flat_=smoothstep(.93,.99,Ng.y), strong=K==K_ROAD?1.:.7, wet=WET*strong*outdoor;
    alb*=.66+.5*n1.r+.22*n2.g; rough=mix(.95,.6,smo);
    float pud=wet>0.?flat_*smoothstep(.72-.34*wet,.86-.3*wet,n1.g*.6+n2.r*.4+(.35-h)*.15)*smoothstep(0.,.25,wet):0.;
#ifdef FULL
    if(foot<.05){ float e=K==K_ROAD?.011:.006, hx=luma(textureGrad(uTex,vec3(vUV+ux,vM.x),ux,uy).rgb)-h, hy=luma(textureGrad(uTex,vec3(vUV+uy,vM.x),ux,uy).rgb)-h; N=bump(Ng,px,py,hx*e,hy*e); N=normalize(mix(N,Ng,smoothstep(.02,.05,foot))); }
#endif
    N=normalize(mix(N,Ng,max(pud*.97,wet*.45)));
    alb*=mix(1.,.58,wet*.85); alb*=1.-.35*pud; rough=mix(rough,.3,wet*.9); rough=mix(rough,.05,pud);
    float film=max(pud,wet*(.5+.35*n2.b));
    if(RAIN>.02&&foot<.04&&flat_>.5){ // anéis dos pingos nas poças
      vec2 g=w*2.6; for(int i=0;i<2;i++){ vec2 c=floor(g), f=fract(g)-.5; vec4 r=h42(c+float(i)*17.); float a=fract(TIME*(.9+r.z*.5)+r.w), d=length(f-(r.xy-.5)*.5), s=sin((d-a*.42)*46.)*smoothstep(.09,0.,abs(d-a*.42))*(1.-a); N.xz+=normalize(f+1e-4)*s*.2*RAIN*film; g=g*1.31+5.3; } N=normalize(N);
    }
    float nv=sat(dot(N,V)), F=.035+.965*pow(1.-nv,4.2); vec3 R=reflect(-V,N); R.y=abs(R.y);
    reflK=film*F;
#ifdef FULL
    vec3 er=env(R,.35);
#ifdef PLANAR
    if(uMisc.x>.0&&reflK>.002){
      float off=abs(dot(uPlane.xyz,p)+uPlane.w), k=uMisc.x*smoothstep(6.,2.,off);
      if(k>0.){
        vec4 q=uReflVP*vec4(p+R*26.,1.); vec2 uv=q.xy/q.w*.5+.5; float b=1.-pud; b=sat(b*(.85+.3*n2.a));
        vec3 s0=textureLod(uRefl,uv,0.).rgb, s1=textureLod(uReflB,uv,0.).rgb, s2=textureLod(uReflC,uv,0.).rgb;
        vec3 s=mix(mix(s0,s1,.4)+s2*.12,s1*.38+s2*.95,b); er=mix(er,s,k);
      }
    }
#endif
    refl=er;
#else
    refl=skyGrad(R);
#endif
  } else if(K==K_STD||K==K_FOLIAGE){
#ifdef FULL
    if(K==K_STD&&foot<.04){ float h=luma(t.rgb), e=.008, hx=luma(textureGrad(uTex,vec3(vUV+ux,vM.x),ux,uy).rgb)-h, hy=luma(textureGrad(uTex,vec3(vUV+uy,vM.x),ux,uy).rgb)-h; N=normalize(mix(bump(Ng,px,py,hx*e,hy*e),Ng,smoothstep(.015,.04,foot))); }
#endif
    if(K==K_STD){ float g=textureLod(uNoise,(p.xz+p.yy*vec2(.7,.4))/23.,1.).r; alb*=.82+.36*g; rough=mix(.95,.55,t.a)-.2*WET*outdoor; }
    else alb*=.75+.5*h11(vM.w*.37);
  } else if(K==K_FACADE){
    bool shop=vM.x>=L_SHOP_A&&vM.x<=L_SHOP_C, house=vM.x==L_HOUSE_WALL||vM.x==L_HOUSE_WALL2; float sd=vM.w, win=t.a;
    vec2 cells=shop?vec2(4.,1.):house?vec2(2.):vec2(4.), w=vUV*cells, id=floor(w), f=w-id; float fw=max(length(ux*cells),length(uy*cells)), far_=smoothstep(.35,1.1,fw);
    vec4 r=h42(id+vec2(sd*7.31,sd*3.17)+.5); float bh=h11(sd+.5), occ=shop?.92:house?.5:mix(.1,.5,bh*bh), fl=h21(vec2(id.y+.5,sd+9.));
    if(!shop&&!house&&fl>.93) occ=.85; float lit=mix(step(1.-occ,r.x),occ,far_), on=smoothstep(.12,.7,NIGHT);
    vec3 lc=mix(lampColor(fract(r.y+(bh>.6?.3:0.))),vec3(.95,.72,.46),far_); float br=mix(.35+1.1*r.z*r.z,.75,far_); if(shop){ lc=mix(vec3(1.,.82,.58),lampColor(h11(sd*3.+id.x)),.45); br=1.25; }
    float curtain=step(.45,r.w); vec3 inner=lc*br; 
#ifdef FULL
#ifdef INTERIOR
    if(fw<.12&&win>.3){
      vec3 T=normalize(cross(vec3(0.,1.,0.),Ng)); float s=dot(px,T)*ux.x+dot(py,T)*uy.x<0.?-1.:1.; vec3 D=-V, vt=vec3(dot(D,T)*s,D.y,-dot(D,Ng));
      vec3 rm=room(f,vt,r,lc)*1.6*br, cu=lc*br*(.5+.12*sin(f.x*70.+r.x*9.))*(shop?0.:1.); float cm=shop?0.:curtain*smoothstep(.012,0.,(r.x*.6+.15)-abs(f.x-.5)*1.2)+(r.z>.8?1.:0.)*step(.5,f.y); inner=mix(mix(rm,cu,sat(cm)),inner,smoothstep(.05,.12,fw));
    }
#endif
#endif
    vec3 tilt=(r.xyz-.5)*.03*(1.-far_); vec3 R=reflect(-V,normalize(Ng+tilt)); float F=.05+.95*pow(1.-sat(dot(Ng,V)),5.); vec3 sk=env(R,.12);
    float clutter=textureLod(uNoise,vec2(atan(R.x,R.z)*.9,.2),2.).r*.5; sk=mix(sk*.35,sk,smoothstep(clutter-.12,clutter+.1,R.y+.08)); // silhueta dos prédios em frente
    float glassy=vM.x<L_SHOP_A&&luma(t.rgb)<.35?.45:.22; refl=sk; reflK=win*max(F,glassy*(1.-NIGHT*.6));
    alb=mix(alb*(.8+.4*textureLod(uNoise,vec2(p.x+p.z,p.y)/31.,1.).r),alb*.4,win); emi=inner*(win*lit*on*1.35); rough=mix(.9,.15,win); glow*=NIGHT;
  } else if(K==K_EMISSIVE||K==K_BLINK||K==K_TRAFFIC){
    float k=1.; vec3 e=alb;
    if(K==K_BLINK) k=pow(.5+.5*sin(TIME*2.4+vM.w*.4),6.)*1.6;
    else if(K==K_TRAFFIC){ int s=int(vM.w+.5), lens=s&3, arm=(s>>2)&1; float ph=mod(uCity.w/12.+float(s>>3)/16.,2.); int cur=arm==int(ph)?(fract(ph)>.85?1:0):2; k=lens==3?step(.5,fract(uCity.w*.9)):lens==cur?1.:0.; e=lens==0?vec3(.06,1.,.45):lens==2?vec3(1.,.05,.03):vec3(1.,.5,.04); alb=e*.06; glow=k; k=k>0.?1.25:0.; }
    else if(vM.w>249.) k=step(.12,fract(sin(floor(TIME*13.)*12.9+vM.w)*437.)); // tubo falhando
    emi=e*(glow*k*5.*mix(.32,1.,NIGHT)); alb*=.5; glow=0.; rough=.4;
  } else if(K==K_TERRAIN){
    vec2 w=p.xz; vec3 m=vC.rgb; float rest=sat(1.-m.r-m.g-m.b); vec4 n1=textureGrad(uNoise,w/143.,px.xz/143.,py.xz/143.), n2=textureGrad(uNoise,w/29.,px.xz/29.,py.xz/29.);
    vec2 a=w/9., ax=px.xz/9., ay=py.xz/9.; mat2 rt=mat2(.6,.8,-.8,.6)*.31;
    vec3 c0=lin(textureGrad(uTex,vec3(a,vM.x),ax,ay).rgb), cr=vec3(0.), cs=vec3(0.), cd=vec3(0.);
#ifdef FULL
    c0=mix(c0,lin(textureGrad(uTex,vec3(rt*a,vM.x),rt*ax,rt*ay).rgb),.45);
#endif
    float s=m.g+smoothstep(.86,.7,Ng.y)*.8, wr=s, ws=m.b, wd=rest+m.r*smoothstep(.62,.8,n2.r*.6+n1.g*.5)*.8;
    if(wr>.02){ vec3 an=abs(Ng); vec2 q=an.y>.75?w:an.x>an.z?p.zy:p.xy, qx=an.y>.75?px.xz:an.x>an.z?px.zy:px.xy, qy=an.y>.75?py.xz:an.x>an.z?py.zy:py.xy; cr=lin(textureGrad(uTex,vec3(q/14.,L_ROCK),qx/14.,qy/14.).rgb); }
    if(ws>.02) cs=lin(textureGrad(uTex,vec3(w/8.,L_SAND),px.xz/8.,py.xz/8.).rgb);
    if(wd>.02) cd=lin(textureGrad(uTex,vec3(w/8.,L_DIRT),px.xz/8.,py.xz/8.).rgb);
    vec4 k=vec4(m.r*(.35+luma(c0)*3.),wr*(.5+luma(cr)*2.),ws*(.6+luma(cs)),wd*(.4+luma(cd)*2.)); k*=k; k/=dot(k,vec4(1.))+1e-4; alb=c0*k.x+cr*k.y+cs*k.z+cd*k.w;
    alb*=mix(vec3(.62,.72,.6),vec3(1.28,1.16,.9),sat(n1.r*1.5-.25+(n2.g-.5)*.5));
    // Acalma a saturação da grama, especialmente sob postes à noite (evita verde-néon artificial)
    if(k.x>.05){ float lg=luma(alb); alb=mix(alb,mix(vec3(lg),alb*vec3(.92,.82,.78),.55),k.x*(.28+.48*NIGHT)); }
    alb*=mix(1.,.62,WET*.8); rough=.95-.25*WET; glow=0.;
  } else if(K==K_WATER){
    // Quatro escalas e direções rotacionadas + leve warp para eliminar listras/repetição vistas do alto
    vec2 w=p.xz; float tm=TIME;
    mat2 r1=mat2(.9205,-.3907,.3907,.9205), r2=mat2(.4848,.8746,-.8746,.4848), r3=mat2(-.6428,.7660,-.7660,-.6428);
    vec2 w0=w/211.+tm*vec2(.0035,-.0022), w1=(r1*w)/83.+tm*vec2(-.007,.005);
    vec4 s0=textureGrad(uNoise,w0,px.xz/211.,py.xz/211.);
    vec2 wp=(s0.rg-.5)*14.;
    vec4 s1=textureGrad(uNoise,w1+wp/83.,(r1*px.xz)/83.,(r1*py.xz)/83.);
    vec4 s2=textureGrad(uNoise,(r2*(w+wp*.6))/29.+tm*vec2(.015,.011),(r2*px.xz)/29.,(r2*py.xz)/29.);
    vec4 s3=textureGrad(uNoise,(r3*w)/8.7+tm*vec2(-.038,.029),(r3*px.xz)/8.7,(r3*py.xz)/8.7);
    float f3=smoothstep(220.,25.,dist), f2=smoothstep(700.,90.,dist), f1=smoothstep(1800.,180.,dist), f0=smoothstep(3200.,350.,dist);
    vec2 sl=(s0.rg-.5)*.22*f0+(s1.bg-.5)*.26*f1+(s2.rg-.5)*.30*f2+(s3.rg-.5)*.28*f3;
    N=normalize(vec3(sl.x,2.6+dist*.0038,sl.y));
    float F=.02+.98*pow(1.-sat(dot(N,V)),5.); vec3 R=reflect(-V,N); R.y=abs(R.y);
    refl=skyGrad(R); reflK=F;
    alb=mix(vec3(.007,.026,.038),vec3(.018,.052,.06),s0.r*.55+s1.g*.45);
    float foam=smoothstep(.76,.88,s3.b*.45+s2.a*.3+s1.r*.35)*f2;
    alb=mix(alb,vec3(.58),foam*.22*glow); glow=0.; rough=.14+.22*(1.-f1);
  } else { // METAL: metal polido e vidro escuro
    vec3 R=reflect(-V,N); float F=mix(luma(alb)*.9+.1,1.,pow(1.-sat(dot(N,V)),5.)); refl=env(R,mix(.5,.08,t.a))*mix(vec3(1.),alb*1.6+.1,.6); reflK=sat(F*.75); rough=mix(.5,.2,t.a); alb*=.5; f0=.3;
  }
#ifdef SIMPLE
  float sh=outdoor;
#else
  float sh=sunShadow(p,Ng)*outdoor;
#endif
  float nl=dot(N,uSun.xyz); if(K==K_FOLIAGE) nl=max(nl*.7+.3,-nl*.45+.1); nl=sat(nl);
  vec3 amb=mix(uAmbG.rgb,uAmbS.rgb,N.y*.5+.5)*ao, sun=uSunC.rgb*(nl*sh);
  vec3 lp=K==K_WATER?vec3(0.):lampAt(p+vec3(Ng.x,0.,Ng.z)*2.2)*mix(ground?1.:K==K_TERRAIN?.62:.62,K==K_TERRAIN?.66:1.,max(N.y,0.))*mix(.35,1.,ao);
  vec3 c=alb*(amb+sun+lp); if(K==K_FOLIAGE) c+=alb*vec3(.9,1.1,.4)*uSunC.rgb*sh*pow(sat(dot(-V,uSun.xyz)),4.)*.5;
  c=c*(1.-reflK)+refl*reflK+emi+lin(vC.rgb)*lin(t.rgb)*glow*4.*NIGHT;
#ifdef FULL
  if(nl*sh>0.) c+=sun*(f0+.02*reflK)*spec(N,V,uSun.xyz,K==K_WATER?.16:max(rough,.18));
  c+=lightsAt(p,N,V,alb,vec3(f0+reflK*.12),rough);
#endif
  c+=alb*uAmbG.w; c=fogged(c,p);
  o=vec4(min(c,vec3(60.)),1.);
#if defined(CUT) && defined(A2C)
  o.a=cover;
#endif
}`;
