// Shader das malhas dinâmicas (carros, garagem, peças): pintura em camadas com verniz, flocos e perolado; vidro; metal; emissivos.
import { FRAME, SKYFN, LIGHTFN } from './common.js';

export const MODEL_VS = `layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec2 aUV; layout(location=3) in vec4 aCol;
${FRAME}
uniform mat4 uM;
#ifdef DEPTH_ONLY
uniform mat4 uLVP;
#endif
out vec3 vP,vN,vO; out vec2 vUV; out vec4 vC;
void main(){ vec4 p=uM*vec4(aPos,1.); vP=p.xyz; vN=mat3(uM)*aNrm; vO=aPos; vUV=aUV; vC=aCol;
#ifdef DEPTH_ONLY
  gl_Position=uLVP*p;
#else
  gl_Position=uVP*p;
#endif
}`;
export const DEPTH_FS = `void main(){}`;

export const MODEL_FS = FRAME + SKYFN + LIGHTFN + `
in vec3 vP,vN,vO; in vec2 vUV; in vec4 vC; out vec4 o;
uniform vec3 uColor,uEmis; uniform vec4 uPbr; // metálico, rugosidade, verniz, flocos
uniform vec4 uPearl; // cor, liga
uniform vec4 uExt;   // opacidade, tem mapa, fosco, piso espelhado
uniform float uGlass,uAdd; uniform sampler2D uMap,uRefl,uReflB,uReflC,uNoise; uniform samplerCube uEnv;
vec3 env(vec3 R, float r){
  vec3 s=skyGrad(R);
#ifdef ENVMAP
  s=mix(s,textureLod(uEnv,R,r*6.).rgb,uMisc.y);
#endif
  return s;
}
void main(){
  vec3 p=vP, V=uCam.xyz-p; float dist=length(V); V/=dist;
#ifdef CLIP
  if(dot(uPlane.xyz,p)+uPlane.w<.02) discard;
#endif
  vec3 N=normalize(vN); if(dot(N,V)<0.&&!gl_FrontFacing) N=-N; float nv=sat(dot(N,V)), ao=vC.a;
  vec3 base=uColor*vC.rgb; float metal=uPbr.x, rough=uPbr.y, coat=uPbr.z*(1.-uExt.z), flake=uPbr.w, op=uExt.x;
  if(uPearl.w>.5) base=mix(base,uPearl.rgb*vC.rgb,smoothstep(.15,.95,1.-nv)*.85);
  if(uExt.y>.5){ vec4 t=texture(uMap,vUV); vec3 m=lin(t.rgb); base=mix(base,m,t.a); flake*=1.-t.a*.6; }
  rough=mix(rough,max(rough,.62),uExt.z); vec3 dn=fwidth(N); rough=sqrt(sat(rough*rough+min(dot(dn,dn)*.35,.18)));
  vec3 F0=mix(vec3(.04),base,metal), dif=base*(1.-metal), Nf=N; float spark=0.;
#ifndef SIMPLE
  if(flake>.01){ // flocos: normais aleatórias por célula, somem antes de virarem cintilação
    float fp=length(fwidth(vO)), k=flake*smoothstep(.006,.0015,fp); vec3 c=floor(vO*420.); vec4 r=h42(c.xy+c.z*37.); Nf=normalize(N+(r.xyz-.5)*.55*k); spark=k*step(.8,r.w);
  }
  float sh=sunShadow(p,normalize(vN));
#else
  float sh=1.;
#endif
  vec3 R=reflect(-V,N), Rf=reflect(-V,Nf);
  // postes: o mapa de luz dá a cor; a inclinação dele, a direção de onde a luz vem
  vec3 l0=lampAt(p+vec3(N.x,0.,N.z)*1.6), Ll=vec3(0.,1.,0.);
#ifndef SIMPLE
  vec2 e=uLampR.zw*3.5, u=(p.xz-uLampR.xy)*uLampR.zw; vec2 g=vec2(luma(textureLod(uLamp,u+vec2(e.x,0.),0.).rgb)-luma(textureLod(uLamp,u-vec2(e.x,0.),0.).rgb),luma(textureLod(uLamp,u+vec2(0.,e.y),0.).rgb)-luma(textureLod(uLamp,u-vec2(0.,e.y),0.).rgb));
  Ll=normalize(vec3(g*2.4/(luma(l0)+.08),1.).xzy);
#endif
  vec3 amb=mix(uAmbG.rgb,uAmbS.rgb,N.y*.5+.5)+uAmbS.rgb*(.42*NIGHT*(.45+.55*(1.-nv))); float nl=sat(dot(N,uSun.xyz)), ll=sat(dot(N,Ll)*.8+.2);
  vec3 sun=uSunC.rgb*sh, c=dif*((amb+l0*ll)*ao+sun*nl);
  // camada de base metálica: reflexo largo tingido
  float fb=pow(1.-nv,5.), keep=mix(1.,ao,.8); vec3 Fb=F0+(max(vec3(1.-rough),F0)-F0)*fb;
  c+=env(Rf,rough)*Fb*keep*(1.-.6*coat*(1.-metal));
  vec3 s=sun*nl*spec(Nf,V,uSun.xyz,max(rough,.12))+l0*ll*spec(Nf,V,Ll,max(rough,.2)); c+=F0*min(s,vec3(30.))*mix(1.,2.2,flake);
#ifndef SIMPLE
  if(spark>0.){ vec3 H=normalize(V+uSun.xyz), H2=normalize(V+Ll); c+=base*spark*(sun*pow(sat(dot(Nf,H)),60.)*5.+l0*pow(sat(dot(Nf,H2)),40.)*3.+env(Rf,.4)*.8); }
#endif
  float al=op; vec3 top=vec3(0.);
  if(coat>0.||uGlass>.5){ // verniz ou vidro: reflexo nítido com Fresnel
    float k=uGlass>.5?1.:coat, F=(.045+.955*fb)*k*mix(1.,ao,.6); vec3 cs=env(R,uGlass>.5?.03:.06)*F+(sun*spec(N,V,uSun.xyz,.1)*sat(nl*4.)+l0*spec(N,V,Ll,.16)*.6)*.045*k; c*=1.-F; top=cs; al=mix(op,1.,uGlass>.5?F:0.);
  }
#ifdef PLANAR
  if(uExt.w>0.&&uMisc.x>0.){ vec4 q=uReflVP*vec4(p+R*6.,1.); vec2 uv=q.xy/q.w*.5+.5; vec3 m=mix(textureLod(uRefl,uv,0.).rgb,mix(textureLod(uReflB,uv,0.).rgb,textureLod(uReflC,uv,0.).rgb,.35),sat(rough*1.8)); float F=uExt.w*(.06+.94*pow(1.-nv,4.)); c=mix(c,m,F); }
#endif
#ifndef SIMPLE
  vec3 li=lightsAt(p,N,V,dif*ao,F0,max(rough,.2)); if(coat>0.) li+=lightsAt(p,N,V,vec3(0.),vec3(.045*coat),.14); c+=li;
#endif
  c+=uAmbG.w*base; vec4 f=fogAt(p); top=top*(1.-f.a); c=mix(c,f.rgb,f.a)+uEmis*vC.rgb*(1.-f.a);
  o=uAdd>.5?vec4((c+top)*op,0.):vec4(min(c*(op<1.?al:1.)+top,vec3(60.)),op<1.?al:1.);
}`;
