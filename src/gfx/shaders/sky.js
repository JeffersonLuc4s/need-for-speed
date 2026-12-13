// Céu: gradiente com halo do sol, lua, estrelas, duas camadas de nuvem e clarão da cidade.
import { FRAME, SKYFN } from './common.js';

export const SKY_VS = FRAME + `uniform mat4 uInvView; uniform vec2 uFlip; out vec3 vD; void main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.; vD=mat3(uInvView)*vec3(q*uTan.xy,-1.); if(uFlip.x>.5) vD-=2.*dot(uPlane.xyz,vD)*uPlane.xyz; gl_Position=vec4(q,uFlip.y,1.); }`;
export const SKY_FS = FRAME + SKYFN + `in vec3 vD; out vec4 o; uniform sampler2D uNoise;
void main(){
  vec3 d=normalize(vD), c=skyGrad(d); float cl=uSkyT.w, day=1.-NIGHT; float sd=dot(d,uSun.xyz);
  if(d.y>-.01){
#ifndef SIMPLE
    if(uSkyH.w>0.){ // estrelas numa grade cúbica: pontos estáveis com leve cintilar
      vec3 a=abs(d), q=a.y>max(a.x,a.z)?d.xzy/d.y:a.x>a.z?d.yzx/d.x:d.xyz/d.z; vec2 g=q.xy*95., i=floor(g); vec4 r=h42(i+floor(q.z*3.)*19.); vec2 f=g-i-.2-.6*r.xy;
      float m=step(.86,r.z)*exp(-dot(f,f)*90.)*(.25+3.*pow(r.w,6.))*(.8+.2*sin(TIME*3.+r.x*40.)); c+=m*mix(vec3(1.,.86,.7),vec3(.75,.85,1.),r.x)*uSkyH.w*smoothstep(.02,.3,d.y)*.5;
    }
#endif
    float disk=NIGHT>.6?smoothstep(.99965,.99975,sd):smoothstep(.99955,.9998,sd);
    if(NIGHT>.6){ vec3 m=d-uSun.xyz; float cr=textureLod(uNoise,m.xy*14.+.3,1.).r; c+=(disk*vec3(1.5,1.6,1.75)*(.55+.7*cr)+vec3(.35,.45,.7)*(pow(max(sd,0.),900.)*.25+pow(max(sd,0.),60.)*.05))*sat(uSunC.b*4.); }
    else c+=disk*uSunC.rgb*9.+uSunC.rgb*pow(max(sd,0.),700.)*.6;
    vec2 u=d.xz/(d.y+.13), w=vec2(TIME*.0012,TIME*.0005);
    float n=textureLod(uNoise,u*.085+w,0.).r*.6+textureLod(uNoise,u*.21+w*1.7+.4,0.).g*.28+textureLod(uNoise,u*.62+w*2.4,0.).r*.12, hi=textureLod(uNoise,u*.05-w+vec2(.3,.7),0.).g;
    float cov=mix(.64,.2,cl), m=smoothstep(cov,cov+mix(.22,.42,cl),n)*smoothstep(0.,.14,d.y), edge=smoothstep(cov+.04,cov+.34,n);
    vec3 litc=uSunC.rgb*mix(.2,.1,cl)*(1.-edge*.75)*(1.+3.*pow(max(sd,0.),6.)*day)+uAmbS.rgb*mix(1.15,.95,edge)+uGlow.rgb*(NIGHT*.55*exp(-d.y*2.2)+day*pow(max(sd,0.),4.)*.5);
    c=mix(c,litc,m*mix(.82,.96,cl)); c+=uAmbS.rgb*smoothstep(.5,.85,hi)*.2*(1.-cl)*smoothstep(.04,.3,d.y);
  }
  c+=uAmbG.w*.5; vec4 f=fogAt(uCam.xyz+d*2600.); c=mix(c,f.rgb,f.a*(1.-smoothstep(0.,.16,d.y)));
  o=vec4(min(c,vec3(60.)),1.);
}`;
