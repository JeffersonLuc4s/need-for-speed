// Passadas de imagem: ruídos e atlas assados na GPU, borrão do reflexo, bloom, composição, FXAA e tela de tubo.
const NOISE = `
float hs(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p, float n, float s){ vec2 i=floor(p), f=p-i; f=f*f*f*(f*(f*6.-15.)+10.); vec4 k=vec4(hs(mod(i,n)+s),hs(mod(i+vec2(1,0),n)+s),hs(mod(i+vec2(0,1),n)+s),hs(mod(i+vec2(1,1),n)+s)); return mix(mix(k.x,k.y,f.x),mix(k.z,k.w,f.x),f.y); }
float fb(vec2 p, float n, float s, int o){ float a=.5,r=0.,w=0.; for(int i=0;i<o;i++){ r+=a*vn(p*n,n,s+float(i)*31.); w+=a; a*=.55; n*=2.; } return r/w; }
`;
/** Ruído repetível: r, g = fbm suaves; b = fbm fino; a = ruído branco. */
export const NOISE_FS = NOISE + `in vec2 vT; out vec4 o; void main(){ o=vec4(smoothstep(.22,.78,fb(vT,4.,3.,7)),smoothstep(.22,.78,fb(vT,6.,91.,6)),smoothstep(.25,.75,fb(vT,24.,57.,4)),hs(floor(vT*512.))); }`;
/** Atlas 4x4 de partículas: linha 0 fumaça (rg normal, b espessura, a cobertura), 1 fogo, 2 respingo/estilhaço/brilho, 3 poeira. */
export const ATLAS_FS = NOISE + `in vec2 vT; out vec4 o;
float puff(vec2 q, float s){ float r=length(q), a=atan(q.y,q.x), n=fb(q*.5+.5+s*.17,3.,s*13.,5), e=fb(q*.5+.5,7.,s*29.+4.,4); return smoothstep(1.,.15,r+(n-.5)*.95+(e-.5)*.35)*smoothstep(.98,.8,r); }
void main(){
  vec2 g=vT*4., c=floor(g), q=(g-c)*2.-1.; float s=c.x+c.y*4.+1., r=length(q), a=0.; vec3 v=vec3(.5,.5,1.);
  if(c.y<.5||c.y>2.5){ float k=.04, h=puff(q,s); vec2 n=vec2(puff(q-vec2(k,0.),s)-puff(q+vec2(k,0.),s),puff(q-vec2(0.,k),s)-puff(q+vec2(0.,k),s))*3.+q*.8; n/=max(1.,length(n)); a=h; v=vec3(n*.5+.5,h); }
  else if(c.y<1.5){ vec2 w=q; w.x+=(fb(q*.5+.5,4.,s*7.,4)-.5)*.9*(.3+.7*(q.y*.5+.5)); float b=smoothstep(1.,.1,length(w*vec2(1.5+.5*q.y,1.))+fb(q*.5+.5,8.,s*3.,4)*.4-.15); a=b*smoothstep(1.,.75,r); v=vec3(a); }
  else if(c.x<.5){ a=exp(-r*r*5.)*smoothstep(1.,.7,r); v=vec3(a); }
  else if(c.x<1.5){ float m=0.; for(int i=0;i<14;i++){ float f=float(i); vec2 d=vec2(hs(vec2(f,2.)),hs(vec2(f,9.)))*1.7-.85; m=max(m,smoothstep(.16*hs(vec2(f,5.))+.05,0.,length((q-d)*vec2(1.,.7)))); } a=m; v=vec3(m); }
  else if(c.x<2.5){ float m=max(abs(q.x*.9+q.y*.35),abs(q.y*.8-q.x*.3)); a=smoothstep(.62,.55,m+.2*hs(floor(q*2.)+3.)); v=vec3(.5+.5*hs(floor(q*3.))); }
  else { float t=atan(q.y,q.x), b=pow(abs(cos(t*3.)),40.)*.6+pow(abs(cos(t*2.+.6)),70.)*.4; a=sat_(exp(-r*r*26.)+exp(-r*5.)*.35+b*exp(-r*4.)*.35)*smoothstep(1.,.5,r); v=vec3(a); }
  o=vec4(v,a);
}`.replace('void main(){', 'float sat_(float x){ return clamp(x,0.,1.); }\nvoid main(){');

/** Borrão do reflexo: longo na vertical, curto na horizontal. uDir = passo (u,v). */
export const STREAK_FS = `in vec2 vT; out vec4 o; uniform sampler2D uSrc; uniform vec4 uDir; void main(){ vec3 s=vec3(0.); float w=0.; for(int i=-5;i<=5;i++){ float f=float(i), k=exp(-f*f*.09); for(int j=-1;j<=1;j++){ float g=k*(j==0?1.:.45); s+=min(textureLod(uSrc,vT+uDir.xy*f+uDir.zw*float(j),0.).rgb,vec3(24.))*g; w+=g; } } o=vec4(s/w,1.); }`;

export const DOWN_FS = `in vec2 vT; out vec4 o; uniform sampler2D uSrc; uniform vec4 uPar; // texel xy, limiar, 1 na primeira passada
vec3 S(vec2 d){ return textureLod(uSrc,vT+d*uPar.xy,0.).rgb; }
float K(vec3 c){ return 1./(1.+max(c.r,max(c.g,c.b))); }
void main(){
  vec3 e=S(vec2(0.)), a=S(vec2(-1,-1)), b=S(vec2(1,-1)), c=S(vec2(-1,1)), d=S(vec2(1,1)), f=S(vec2(-2,-2)), g=S(vec2(0,-2)), h=S(vec2(2,-2)), i=S(vec2(-2,0)), j=S(vec2(2,0)), k=S(vec2(-2,2)), l=S(vec2(0,2)), m=S(vec2(2,2));
  vec3 q0=(a+b+c+d)*.25, q1=(f+g+i+e)*.25, q2=(g+h+e+j)*.25, q3=(i+e+k+l)*.25, q4=(e+j+l+m)*.25; vec3 r;
  if(uPar.w>.5){ float w0=K(q0)*.5, w1=K(q1)*.125, w2=K(q2)*.125, w3=K(q3)*.125, w4=K(q4)*.125; r=(q0*w0+q1*w1+q2*w2+q3*w3+q4*w4)/(w0+w1+w2+w3+w4); float x=max(r.r,max(r.g,r.b)), s=clamp(x-uPar.z*.5,0.,uPar.z); r*=max(s*s/(2.*uPar.z+1e-4),x-uPar.z)/max(x,1e-4); r=min(r,vec3(30.)); }
  else r=q0*.5+(q1+q2+q3+q4)*.125;
  o=vec4(max(r,vec3(0.)),1.);
}`;
export const UP_FS = `in vec2 vT; out vec4 o; uniform sampler2D uSrc; uniform vec4 uPar; vec3 S(float x, float y){ return textureLod(uSrc,vT+vec2(x,y)*uPar.xy,0.).rgb; }
void main(){ o=vec4((S(0.,0.)*4.+(S(-1.,0.)+S(1.,0.)+S(0.,-1.)+S(0.,1.))*2.+S(-1.,-1.)+S(1.,-1.)+S(-1.,1.)+S(1.,1.))/16.*uPar.z,1.); }`;

export const COMP_FS = `in vec2 vT; out vec4 o; uniform sampler2D uSrc,uSrc2,uNoise;
uniform vec4 uA; // exposição, bloom, borrão radial, aberração
uniform vec4 uB; // tempo, vinheta, dano, preto
uniform vec4 uC; // foco xy, proporção, pingos na lente
uniform vec4 uD; // matiz, contraste
uniform vec4 uE; // sombras, saturação
uniform vec4 uF; // grão, clarão, nitro, 0
vec3 filmic(vec3 c){ // ACES com entrada levemente cruzada: néon estoura para o branco em vez de achatar
  c=mat3(.597,.076,.0284,.3546,.9083,.1338,.0482,.0157,.8378)*c; vec3 a=c*(c+.0245786)-.000090537, b=c*(.983729*c+.432951)+.238081; c=a/b; return clamp(mat3(1.6047,-.1021,-.0033,-.5311,1.1081,-.0728,-.0737,-.0061,1.0760)*c,0.,1.);
}
void main(){
  vec2 uv=vT, q=uv-uC.xy; q.x*=uC.z; float r=length(q), drop=0.;
  if(uC.w>0.){ // pingos na lente: duas grades de gotas que escorrem e refratam
    vec2 off=vec2(0.); for(int i=0;i<2;i++){ float k=float(i); vec2 g=uv*vec2(uC.z,1.)*(7.+6.*k); vec2 c=floor(g); g.y+=uB.x*(.03+.22*hs(vec2(c.x,k*7.))); c=floor(g); vec4 h=vec4(hs(c+k),hs(c+9.1),hs(c+21.7),hs(c+3.3)); float life=fract(uB.x*.16*(h.z+.5)+h.w), sz=(.05+.13*h.z*h.z)*smoothstep(0.,.06,life)*smoothstep(1.,.4,life)*step(h.x,.3*uC.w); vec2 d=fract(g)-.5-(h.xy-.5)*.5; d.y*=.8; float m=sat_(1.-dot(d,d)/(sz*sz+1e-6)); off+=d*m/(7.+6.*k)*3.; drop+=m; }
    uv-=off; 
  }
  vec3 c=vec3(0.); float amt=uA.z*smoothstep(.16,.95,r);
  if(amt>.0005){ float j=hs(gl_FragCoord.xy+uB.x)-.5, w=0.; vec2 dir=(uv-uC.xy)*amt; float ca=uA.w*amt*6.; for(int i=0;i<10;i++){ float f=(float(i)+j+.5)/10.; vec2 u=uv-dir*f; vec3 s=min(textureLod(uSrc,u,0.).rgb,vec3(12.)); if(ca>.0) { s.r=min(textureLod(uSrc,u+dir*ca,0.).r,12.); s.b=min(textureLod(uSrc,u-dir*ca,0.).b,12.); } c+=s; w+=1.; } c/=w; }
  else c=textureLod(uSrc,uv,0.).rgb;
  vec3 b=textureLod(uSrc2,uv,0.).rgb; c=mix(c,b,uA.y*.13)+b*uA.y*.10*(1.+drop*.6); c+=vec3(.05,.35,.8)*uF.z*smoothstep(.35,1.1,r)*.06;
  c*=uA.x; float vg=1.-uB.y*smoothstep(.35,1.25,r); c*=vg; c+=uF.y;
  c*=uD.rgb; c=filmic(c*1.55); c=pow(c,vec3(1./2.2));
  float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,uE.w); c=(c-.42)*uD.w+.42; c=c+uE.rgb*(1.-c)*(1.-c);
  c=mix(c,vec3(l*.9,l*.25,l*.2),uB.z*smoothstep(.45,1.2,r)*.6);
  float n=hs(gl_FragCoord.xy+fract(uB.x)*173.)+hs(gl_FragCoord.yx+fract(uB.x*1.3)*97.)-1.; c+=n*(uF.x*(1.-.5*l)+1./255.);
  o=vec4(clamp(c,0.,1.)*(1.-uB.w),1.);
}`.replace('void main(){', 'float hs(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }\nfloat sat_(float x){ return clamp(x,0.,1.); }\nvoid main(){');

export const FXAA_FS = `in vec2 vT; out vec4 o; uniform sampler2D uSrc; uniform vec4 uPar; // 1/w, 1/h, liga, nitidez
float L(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
void main(){
  vec2 e=uPar.xy; vec3 m=textureLod(uSrc,vT,0.).rgb; if(uPar.z<.5){ o=vec4(m,1.); return; }
  float lm=L(m), a=L(textureLod(uSrc,vT+vec2(-1,-1)*e,0.).rgb), b=L(textureLod(uSrc,vT+vec2(1,-1)*e,0.).rgb), c=L(textureLod(uSrc,vT+vec2(-1,1)*e,0.).rgb), d=L(textureLod(uSrc,vT+vec2(1,1)*e,0.).rgb);
  float mn=min(lm,min(min(a,b),min(c,d))), mx=max(lm,max(max(a,b),max(c,d))); if(mx-mn<max(.03,mx*.09)){ o=vec4(m,1.); return; }
  vec2 dir=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); float k=1./(min(abs(dir.x),abs(dir.y))+max((a+b+c+d)*.03125,.0078)); dir=clamp(dir*k,vec2(-8.),vec2(8.))*e;
  vec3 A=.5*(textureLod(uSrc,vT+dir*(1./3.-.5),0.).rgb+textureLod(uSrc,vT+dir*(2./3.-.5),0.).rgb), B=A*.5+.25*(textureLod(uSrc,vT-dir*.5,0.).rgb+textureLod(uSrc,vT+dir*.5,0.).rgb); float lb=L(B);
  o=vec4(lb<mn||lb>mx?A:B,1.);
}`;
/** Televisão de tubo: quantização 5:5:5 com dithering ordenado já feita na resolução interna; aqui varredura, máscara e curvatura. */
export const DITHER_FS = `in vec2 vT; out vec4 o; uniform sampler2D uSrc; uniform vec4 uPar; float bayer(ivec2 p){ p&=3; int m[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return float(m[p.y*4+p.x])/16.-.47; }
void main(){ vec3 c=textureLod(uSrc,vT,0.).rgb; float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.22); c=(c-.5)*1.06+.515; c=floor(clamp(c,0.,1.)*31.+bayer(ivec2(gl_FragCoord.xy))+.5)/31.; o=vec4(c,1.); }`;
export const CRT_FS = `in vec2 vT; out vec4 o; uniform sampler2D uSrc; uniform vec4 uPar; // resolução interna, altura da tela, tempo
vec3 S(vec2 u){ vec2 d=vec2(.55/uPar.x,0.); vec3 c=textureLod(uSrc,u,0.).rgb; return vec3(textureLod(uSrc,u-d*1.6,0.).r*.5+c.r*.5,(textureLod(uSrc,u-d,0.).g+textureLod(uSrc,u+d,0.).g)*.25+c.g*.5,textureLod(uSrc,u+d*1.6,0.).b*.5+c.b*.5); }
void main(){
  vec2 q=vT*2.-1.; q*=1.+dot(q,q)*vec2(.012,.018); vec2 u=q*.5+.5; vec2 m=smoothstep(vec2(0.),vec2(.004,.006),u)*smoothstep(vec2(0.),vec2(.004,.006),1.-u);
  float f=mod(floor(uPar.w*30.),2.)*.25/uPar.y; vec3 c=S(u+vec2(0.,f)); vec3 g=vec3(0.); for(int i=-2;i<=2;i++) g+=textureLod(uSrc,u+vec2(float(i)*2.5/uPar.x,float(i&1)*1.5/uPar.y),0.).rgb*.2; c+=g*g*.16;
  float y=fract(u.y*uPar.y), s=1.-.2*smoothstep(.15,.5,abs(y-.5))*step(uPar.y*1.7,uPar.z); int x=int(gl_FragCoord.x)%3; c*=s*(uPar.z>uPar.y*1.7?mix(vec3(1.),vec3(x==0?1.12:.95,x==1?1.12:.95,x==2?1.12:.95),.55):vec3(1.))*1.07;
  o=vec4(c*m.x*m.y*(1.-.16*dot(q,q)*.5),1.);
}`;
export const COPY_FS = `in vec2 vT; out vec4 o; uniform sampler2D uSrc; void main(){ o=textureLod(uSrc,vT,0.); }`;
