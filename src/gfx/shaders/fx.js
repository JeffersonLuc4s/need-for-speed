// Shaders de efeitos: partículas, brilhos, decalques no chão, marcas de pneu, chuva e assado do mapa de luz dos postes.
import { FRAME, SKYFN, LIGHTFN } from './common.js';

const CORNER = `const vec2 Q[4]=vec2[4](vec2(-1,-1),vec2(1,-1),vec2(-1,1),vec2(1,1));\n`;
const AXES = `vec3 camR(){ return vec3(uView[0][0],uView[1][0],uView[2][0]); } vec3 camU(){ return vec3(uView[0][1],uView[1][1],uView[2][1]); } vec3 camF(){ return -vec3(uView[0][2],uView[1][2],uView[2][2]); }\n`;
const SCENE = `uniform sampler2D uDepth; float sceneDist(vec2 uv){ return uTan.z/(textureLod(uDepth,uv,0.).r+uTan.w); }\n`;

// Partícula: posição+tamanho | cor+cobertura | giro, célula do atlas, aditivo 0..1, maciez (m) | eixo de estiramento (m) + iluminada 0..1
export const PART_VS = CORNER + `layout(location=0) in vec4 a0; layout(location=1) in vec4 a1; layout(location=2) in vec4 a2; layout(location=3) in vec4 a3;
${FRAME}${AXES}${LIGHTFN}
out vec2 vT,vQ; out vec4 vC; flat out vec4 vI; flat out vec2 vR; out float vZ; flat out vec3 vL,vS;
void main(){
  vec2 q=Q[gl_VertexID]; float c=cos(a2.x), s=sin(a2.x); vec3 R=camR(), U=camU(), p=a0.xyz; float ln=length(a3.xyz);
  if(ln>.001){ vec3 ax=a3.xyz/ln, side=normalize(cross(ax,p-uCam.xyz)+1e-5); p+=side*q.x*a0.w+ax*(q.y*.5-.5)*ln; }
  else { vec2 r=vec2(q.x*c-q.y*s,q.x*s+q.y*c)*a0.w; p+=R*r.x+U*r.y; }
  vQ=q; vT=(vec2(mod(a2.y,4.),floor(a2.y/4.))+q*.49+.5)/4.; vC=a1; vI=a2; vR=vec2(c,s); vZ=dot(p-uCam.xyz,camF()); vL=vec3(1.); vS=vec3(0.);
  if(a3.w>0.){ vec3 g=a0.xyz; vL=mix(vec3(1.),mix(uAmbG.rgb,uAmbS.rgb,.7)*1.1+uSunC.rgb*.35+lampAt(g)*.55+lightsAt(g,vec3(0.,1.,0.),normalize(uCam.xyz-g),vec3(.9),vec3(0.),1.)+uAmbG.w,a3.w); vS=uSunC.rgb*a3.w; }
  gl_Position=uVP*vec4(p,1.);
}`;
export const PART_FS = FRAME + AXES + SKYFN + SCENE + `in vec2 vT,vQ; in vec4 vC; flat in vec4 vI; flat in vec2 vR; in float vZ; flat in vec3 vL,vS; out vec4 o; uniform sampler2D uAtlas;
void main(){
  vec4 t=texture(uAtlas,vT); float a=t.a*vC.a, d=sceneDist(gl_FragCoord.xy*uScr.zw)-vZ; a*=sat(d/max(vI.w,.02))*sat((vZ-.25)*1.6); if(a<.003) discard;
  vec3 c=vC.rgb; float row=floor(vI.y/4.);
  if(row<.5||row>2.5){ vec2 n=t.rg*2.-1.; n=vec2(n.x*vR.x-n.y*vR.y,n.x*vR.y+n.y*vR.x); vec3 N=normalize(camR()*n.x+camU()*n.y-camF()*.55); c*=vL*(.62+.38*N.y+.25*t.b)+vS*max(dot(N,uSun.xyz),0.)*.5; vec4 f=fogAt(uCam.xyz+camF()*vZ); c=mix(c,f.rgb,f.a); }
  else if(row<1.5) c*=.35+t.r*1.4; else c*=vL;
  o=vec4(c*a,a*(1.-vI.z));
}`;

// Brilho de luminária: um quad por poste, oclusão pelo centro, nunca menor que ~1,5 px (as luzes da cidade continuam visíveis ao longe).
export const GLOW_VS = CORNER + `layout(location=0) in vec4 a0; layout(location=1) in vec4 a1; layout(location=2) in vec4 a2; // pos+tamanho | cor+alcance | direção+liga
${FRAME}${AXES}${SKYFN}
#ifdef OCCLUDE
${SCENE}
#endif
out vec2 vQ; flat out vec3 vC; flat out float vK; uniform vec2 uOn; // x: escala por "postes acesos", y: corte abaixo do plano
void main(){
  vec3 p=a0.xyz, d=p-uCam.xyz; float L=length(d), on=mix(1.,uGlow.w,uOn.x); gl_Position=vec4(2.,2.,2.,1.); vQ=vec2(0.); vC=vec3(0.); vK=0.;
  if(on<.02||L>a1.w||(uOn.y>.5&&dot(uPlane.xyz,p)+uPlane.w<.3)) return;
  if(a2.w>.5) on*=smoothstep(-.05,.5,dot(a2.xyz,-d/L));
  vec4 k=uVP*vec4(p,1.); if(k.w<.1||on<.01) return; float vis=1.;
#ifdef OCCLUDE
  vec2 uv=k.xy/k.w*.5+.5; vis=0.; for(int i=0;i<5;i++){ vec2 j=i==0?vec2(0.):vec2((i&1)==0?1.:-1.,i>2?1.:-1.)*max(vec2(.16)/k.w/uTan.xy*.5,uScr.zw*1.5); vis+=step(k.w-.35-L*.012,sceneDist(clamp(uv+j,vec2(.001),vec2(.999))))*.2; } if(vis<=0.) return;
#endif
  float haze=1.+uFog.w*900., sz=a0.w*haze, px=sz*uScr.y/(2.*uTan.y*k.w), boost=min(1.,px/2.2); sz*=max(1.,2.2/px);
  vec4 f=fogAt(p); vC=a1.rgb*on*vis*(1.-f.a)*mix(boost,1.,.35)*smoothstep(a1.w,a1.w*.7,L)*smoothstep(.6,3.,L); vK=sat(px/60.)*.8; vQ=Q[gl_VertexID];
  gl_Position=k+vec4(vQ*sz/uTan.xy,0.,0.);
}`;
export const GLOW_FS = `in vec2 vQ; flat in vec3 vC; flat in float vK; out vec4 o; void main(){ float r=length(vQ); if(r>=1.) discard; float w=1.-r; float g=exp(-r*r*mix(9.,70.,vK))*mix(1.6,2.2,vK)+w*w*w*.11; o=vec4(vC*g,0.); }`;

// Decalque no chão: centro+força | frente(m)+tipo | direita(m)+x | cor. Tipo 0 = sombra de contato; 1 = facho no chão; 2 = halo redondo.
export const DECAL_VS = CORNER + `layout(location=0) in vec4 a0; layout(location=1) in vec4 a1; layout(location=2) in vec4 a2; layout(location=3) in vec4 a3;
${FRAME} out vec2 vQ; flat out vec4 vA; flat out float vK; out vec3 vP;
void main(){ vec2 q=Q[gl_VertexID]; vec3 p=a0.xyz+a1.xyz*q.y+a2.xyz*q.x; vQ=q; vA=vec4(a3.rgb,a0.w); vK=a1.w; vP=p; p+=(uCam.xyz-p)*.005; gl_Position=uVP*vec4(p,1.); }`;
export const DECAL_FS = FRAME + SKYFN + `in vec2 vQ; flat in vec4 vA; flat in float vK; in vec3 vP; out vec4 o;
void main(){
  vec2 q=vQ; float a=0.;
  if(vK<.5){ vec2 d=max(abs(q)-vec2(.5,.62),0.)/vec2(.5,.38); float r=length(d); a=sq(1.-sat(r))*vA.a; o=vec4(0.,0.,0.,a); return; }
  if(vK<1.5){ float z=q.y*.5+.5, w=.22+.78*z; a=exp(-sq(q.x/w)*3.2)*smoothstep(1.,.35,z)*smoothstep(0.,.12,z); }
  else a=sq(1.-sat(length(q)));
  vec4 f=fogAt(vP); o=vec4(vA.rgb*(a*vA.a*(1.-f.a)),0.);
}`;

export const SKID_VS = `layout(location=0) in vec3 aP; layout(location=1) in vec3 aK; // u, força, nascimento
${FRAME} out vec3 vP; out vec2 vK; void main(){ float age=TIME-aK.z; vK=vec2(aK.x,aK.y*smoothstep(110.,70.,age)); vec3 p=aP+(uCam.xyz-aP)*.0035; vP=aP; gl_Position=uVP*vec4(p,1.); }`;
export const SKID_FS = FRAME + SKYFN + `in vec3 vP; in vec2 vK; out vec4 o; uniform sampler2D uNoise; void main(){ float e=smoothstep(1.,.62,abs(vK.x)), n=textureGrad(uNoise,vP.xz*.9,dFdx(vP.xz)*.9,dFdy(vP.xz)*.9).b, rib=.82+.18*sin(vK.x*11.); float a=sat(vK.y*e*rib*(.55+.75*n)); if(a<.004) discard; vec4 f=fogAt(vP); o=vec4(vec3(.004)*a,a*.86*(1.-f.a)); }`;

// Chuva: riscos por instância, posição por hash dentro de uma caixa que acompanha a câmera.
export const RAIN_VS = CORNER + `${FRAME}${AXES}${LIGHTFN}
uniform vec4 uVel; out vec2 vQ; flat out vec4 vC; out float vZ;
void main(){
  float id=float(gl_InstanceID); vec4 r=h42(vec2(id,id*.37+3.)); vec3 B=vec3(26.,15.,26.), v=vec3(1.2+r.w,-11.-3.*r.w,.8); vec3 p=r.xyz*B+v*TIME; p=mod(p-uCam.xyz+B*.5,B)-B*.5+uCam.xyz;
  vec3 ax=(v-uVel.xyz)*.026; vec2 q=Q[gl_VertexID]; float d=distance(p,uCam.xyz); vec3 side=normalize(cross(ax,p-uCam.xyz)); vQ=q; vec3 w=p+ax*q.y*.5+side*q.x*(.004+d*.00075);
  vec3 l=mix(uAmbG.rgb,uAmbS.rgb,.8)*.9+uSunC.rgb*.1+lampAt(p)*.35+lightsAt(p,normalize(uCam.xyz-p),vec3(0.,1.,0.),vec3(.35),vec3(0.),1.)+uAmbG.w; vC=vec4(l+.015,.42*smoothstep(13.,8.,d)*smoothstep(.5,1.6,d)); vZ=dot(w-uCam.xyz,camF()); gl_Position=uVP*vec4(w,1.);
}`;
export const RAIN_FS = FRAME + SCENE + `in vec2 vQ; flat in vec4 vC; in float vZ; out vec4 o; void main(){ float a=vC.a*(1.-vQ.x*vQ.x)*(1.-vQ.y*vQ.y); if(sceneDist(gl_FragCoord.xy*uScr.zw)<vZ) discard; o=vec4(vC.rgb*a,a*.35); }`;
// Respingos no chão: coroas curtas sobre o plano da pista.
export const DRIP_VS = CORNER + `${FRAME}${AXES}${LIGHTFN}
out vec2 vT; flat out vec4 vC; out float vZ;
void main(){
  float id=float(gl_InstanceID), h=h11(id*.731), t=TIME*(3.2+h)+h*9., a=fract(t), s=floor(t); vec4 r=h42(vec2(id,s)); vec2 B=vec2(34.), c=r.xy*B; c=mod(c-uCam.xz+B*.5,B)-B*.5+uCam.xz;
  vec3 p=vec3(c.x,-(uPlane.w+uPlane.x*c.x+uPlane.z*c.y)/uPlane.y+.01,c.y); vec2 q=Q[gl_VertexID]; float z=(.05+.09*r.z)*(.4+a); p+=camR()*q.x*z+vec3(0.,1.,0.)*(q.y*.5+.5)*z*1.5;
  vT=(vec2(1.,2.)+q*.49+.5)/4.; vC=vec4((mix(uAmbG.rgb,uAmbS.rgb,.8)+lampAt(p)*.5+lightsAt(p,vec3(0.,1.,0.),vec3(0.,1.,0.),vec3(.5),vec3(0.),1.)+uAmbG.w),(1.-a)*.6); vZ=dot(p-uCam.xyz,camF()); gl_Position=uVP*vec4(p,1.);
}`;
export const DRIP_FS = FRAME + SCENE + `in vec2 vT; flat in vec4 vC; in float vZ; out vec4 o; uniform sampler2D uAtlas; void main(){ float a=texture(uAtlas,vT).a*vC.a; if(a<.01||sceneDist(gl_FragCoord.xy*uScr.zw)<vZ-.06) discard; o=vec4(vC.rgb*a,a*.4); }`;

// Mapa de luz: um quad por poste somado num alvo visto de cima. HMAP grava (peso, peso*altura) em baixa resolução.
export const BAKE_VS = CORNER + `layout(location=0) in vec4 a0; layout(location=1) in vec4 a1; uniform vec4 uRect; uniform float uGrow; out vec2 vQ; flat out vec4 vA; flat out float vY;
void main(){ vec2 q=Q[gl_VertexID]; float r=a0.w*uGrow; vQ=q; vA=a1; vY=a0.y; gl_Position=vec4((a0.xz+q*r-uRect.xy)*uRect.zw*2.-1.,0.,1.); }`;
export const BAKE_FS = `in vec2 vQ; flat in vec4 vA; flat in float vY; out vec4 o; void main(){ float r2=dot(vQ,vQ); if(r2>=1.) discard;
#ifdef HMAP
  float w=(1.-r2)*dot(vA.rgb,vec3(.33))*vA.a; o=vec4(w,w*vY,0.,0.);
#else
  float w=1.-r2; o=vec4(vA.rgb*(vA.a*w*w*(.2+1.35/(1.+r2*9.))),0.);
#endif
}`;
