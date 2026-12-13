// Trechos GLSL comuns a mundo, modelos, céu e efeitos. O bloco `Frame` é preenchido em frame.js na mesma ordem.
export const FRAME = `
layout(std140) uniform Frame {
  mat4 uVP, uView;
  vec4 uCam;    // posição, tempo
  vec4 uSun;    // direção para o sol/lua, noite 0..1
  vec4 uSunC;   // cor, molhado 0..1
  vec4 uAmbS;   // ambiente do céu, chuva 0..1
  vec4 uAmbG;   // ambiente do chão, clarão (relâmpago)
  vec4 uSkyT;   // zênite, nuvens 0..1
  vec4 uSkyH;   // horizonte, estrelas 0..1
  vec4 uGlow;   // halo do sol / clarão da cidade, postes acesos 0..1
  vec4 uFog;    // névoa, densidade
  vec4 uLampR;  // mapa de luz: x0, z0, 1/largura, 1/profundidade
  vec4 uScr;    // alvo atual: w, h, 1/w, 1/h
  vec4 uPlane;  // plano do reflexo: dot(n,p)+d = altura sobre a pista
  vec4 uMisc;   // reflexo planar, cubemap, sombra, número de luzes
  vec4 uTan;    // tan(fov/2) em x e y; k0,k1: distância = k0/(profundidade+k1)
  vec4 uCasc;   // metros por texel de cada cascata, 1/resolução
  vec4 uCity;   // direção do centro (xz), peso, relógio do mundo
  mat4 uReflVP;
  mat4 uShM[3];
  vec4 uL[48];  // por luz: pos+raio | cor+tipo | direção+cosseno externo | cima+cosseno interno
};
#define TIME uCam.w
#define NIGHT uSun.w
#define WET uSunC.w
#define RAIN uAmbS.w
const float PI=3.14159265;
float sat(float x){ return clamp(x,0.,1.); }
float sq(float x){ return x*x; }
float luma(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
vec3 lin(vec3 c){ return c*(c*(c*.305306+.682171)+.012523); }
float h11(float n){ return fract(sin(n*127.1)*43758.5453); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec4 h42(vec2 p){ vec4 q=fract(vec4(p.xyxy)*vec4(.1031,.1030,.0973,.1099)); q+=dot(q,q.wzxy+33.33); return fract((q.xxyz+q.yzzw)*q.zywx); }
`;
export const SKYFN = `
vec3 skyGrad(vec3 d){
  float h=max(d.y,0.), g=max(dot(d,uSun.xyz),0.), az=mix(1.,.4+.6*dot(d.xz,uCity.xy),uCity.z);
  vec3 c=mix(uSkyH.rgb,uSkyT.rgb,h/(h+.2)*1.2);
  c+=uGlow.rgb*((pow(g,5.)*.2+pow(g,36.)*.45)*(1.-NIGHT)+exp(-h*8.)*NIGHT*az);
  return mix(c,uAmbG.rgb*.7+uFog.rgb*.25,smoothstep(.0,-.1,d.y));
}
vec4 fogAt(vec3 p){
  vec3 d=p-uCam.xyz; float L=length(d), k=.0075; d/=L; float dy=d.y*k*L, f=uFog.w*L*exp(-clamp(uCam.y,0.,260.)*k)*(abs(dy)>.001?(1.-exp(-dy))/dy:1.);
  return vec4(mix(uFog.rgb,skyGrad(normalize(vec3(d.x,max(d.y,.02),d.z))),.55),1.-exp(-f));
}
vec3 fogged(vec3 c, vec3 p){ vec4 f=fogAt(p); return mix(c,f.rgb,f.a); }
`;
// Sol com sombra, postes (mapa de luz) e luzes dinâmicas.
export const LIGHTFN = `
uniform sampler2D uLamp,uLampH; uniform sampler2DArrayShadow uShadow;
float tap(vec2 uv, float l, float z){ return textureGrad(uShadow,vec4(uv,l,z),vec2(0.),vec2(0.)); }
float sunShadow(vec3 p, vec3 n){
#ifdef SHADOWS
  if(uMisc.z<.5) return 1.;
  vec3 q; float l=-1.;
  for(int c=0;c<3;c++){ q=(uShM[c]*vec4(p+n*uCasc[c]*1.6,1.)).xyz; vec2 a=abs(q.xy-.5); if(max(a.x,a.y)<.485&&q.z<1.){ l=float(c); break; } }
  if(l<0.) return 1.;
  float e=uCasc.w, s=0.; vec2 f=h21(gl_FragCoord.xy)*vec2(.0)+q.xy;
#if SHADOWS>1
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) s+=tap(f+vec2(x,y)*e*1.15,l,q.z)*(x==0&&y==0?2.:1.);
  s/=10.;
#else
  s=(tap(f+vec2(-.6,-.6)*e,l,q.z)+tap(f+vec2(.6,-.6)*e,l,q.z)+tap(f+vec2(-.6,.6)*e,l,q.z)+tap(f+vec2(.6,.6)*e,l,q.z))*.25;
#endif
  vec2 b=abs(q.xy-.5); return l>1.5?mix(s,1.,smoothstep(.4,.485,max(b.x,b.y))):s;
#else
  return 1.;
#endif
}
vec3 lampAt(vec3 p){
  vec2 uv=(p.xz-uLampR.xy)*uLampR.zw, h=textureLod(uLampH,uv,0.).rg; float dh=h.g/max(h.r,1e-4)-p.y;
  return textureLod(uLamp,uv,0.).rgb*(smoothstep(-1.5,1.,dh)*smoothstep(26.,16.,dh)*uGlow.w);
}
float spec(vec3 N, vec3 V, vec3 L, float r){ vec3 H=normalize(V+L); float a=r*r, a2=a*a, nh=sat(dot(N,H)), lh=sat(dot(L,H)), d=nh*nh*(a2-1.)+1.00001; return min(a2/(d*d*max(.1,lh*lh)*(a*4.+2.)),40.); }
float beam(float x, float y){ // facho baixo: corte horizontal com degrau à direita e dois pontos quentes
  float cut=.012+.07*smoothstep(.05,.4,x); float lo=smoothstep(cut+.03,cut-.015,y);
  return lo*(exp(-x*x*2.6)*exp(min(y,0.)*2.2)*.5+(exp(-sq((x-.13)*4.2))+exp(-sq((x+.13)*4.2)))*exp(-sq(y*5.5))*.75)+exp(-x*x*3.-max(y,0.)*9.)*.03;
}
vec3 lightsAt(vec3 p, vec3 N, vec3 V, vec3 dif, vec3 F0, float r){
  vec3 o=vec3(0.);
#if LIGHTS>0
  int n=int(uMisc.w);
  for(int i=0;i<LIGHTS;i++){
    if(i>=n) break;
    vec4 A=uL[i*4]; vec3 L=A.xyz-p; float d2=dot(L,L); if(d2>A.w*A.w) continue;
    vec4 B=uL[i*4+1], C=uL[i*4+2], D=uL[i*4+3]; L*=inversesqrt(max(d2,1e-4));
    float at=sq(1.-d2/(A.w*A.w)), nl=dot(N,L);
    if(B.w>1.5){ float z=-dot(L,C.xyz); if(z<.05) continue; at*=beam(-dot(L,cross(C.xyz,D.xyz))/z,-dot(L,D.xyz)/z)/(1.+d2*.0026)*4.2; nl=nl*.75+.25; }
    else { at/=1.+d2*.12; if(B.w>.5) at*=smoothstep(C.w,D.w,-dot(L,C.xyz)); else nl=nl*.85+.15; }
    nl=sat(nl); if(nl*at<=0.) continue;
    o+=B.rgb*(at*nl)*(dif+F0*spec(N,V,L,max(r,.12)));
  }
#endif
  return o;
}
`;
