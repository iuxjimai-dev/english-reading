// 暮色天空：落日、雲海、像行星一樣升起的巨大唱片。只算一次，烤成環境貼圖（手機也跑得動）。
import * as THREE from 'three';
export const SUN = new THREE.Vector3(-.62, .2, -.76).normalize();
const FRAG = `varying vec3 vD; uniform vec3 sun;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*n(p);p=p*2.03+17.1;a*=.5;}return s;}
void main(){vec3 d=normalize(vD);float y=d.y;float sd=max(0.,dot(d,sun));
 vec3 hor=mix(vec3(1.0,.36,.17),vec3(.5,.2,.24),smoothstep(.95,-.6,dot(normalize(d.xz),normalize(sun.xz))));
 vec3 mid=vec3(.12,.1,.22),top=vec3(.012,.04,.085);
 vec3 c=mix(hor,mid,smoothstep(-.02,.26,y));c=mix(c,top,smoothstep(.12,.6,y));
 float st=step(.9975,h(floor(d.xz/(abs(y)+.35)*190.)))*smoothstep(.25,.7,y);c+=st*vec3(.9,.95,1.)*.9;
 // 唱片行星
 vec3 pc=normalize(vec3(.62,.36,-.7));vec3 pn=normalize(vec3(-.25,.62,.74));float dn=dot(d,pn);if(dn*dot(pc,pn)>0.){float t=dot(pc,pn)/dn;vec3 q=d*t-pc;float r=length(q);if(r<.42&&t>0.){vec3 u=normalize(cross(pn,vec3(0,1,0))),v=cross(pn,u);float a=atan(dot(q,v),dot(q,u));float gr=.5+.5*sin(r*520.);float shine=pow(abs(cos(a-.6)),18.)+.5*pow(abs(cos(a+1.1)),30.);vec3 rc=vec3(.012,.022,.04)+gr*.008+shine*vec3(.8,.36,.22)*(.5+.5*gr);
   if(r<.15){rc=mix(vec3(.75,.16,.08),vec3(.9,.55,.2),smoothstep(.05,.0,abs(r-.115)));rc*=.8+.25*sin(a*2.);}if(r<.012)rc=vec3(.02);float al=smoothstep(.42,.415,r);rc=mix(rc,c,.06+.4*smoothstep(.22,.0,d.y));c=mix(c,rc,al);}}
 c+=vec3(1.5,.55,.2)*pow(sd,10.)*.3+vec3(2.,1.05,.5)*pow(sd,160.)*.5+smoothstep(.9988,.9992,sd)*vec3(4.5,2.7,1.3);
 // 高空薄雲
 if(y>.01){vec2 p=d.xz/(y+.12);float k=fbm(p*vec2(.55,1.5)+3.);float w=smoothstep(.5,.86,k)*smoothstep(.0,.12,y)*smoothstep(.95,.3,y);vec3 cc=mix(vec3(.26,.14,.24),vec3(1.15,.46,.24),pow(sd,2.)*.8+.2);c=mix(c,cc,w*.55);}
 // 雲海
 float by=smoothstep(.055,-.06,y);if(by>0.){vec2 p=d.xz/(abs(y)+.14);float k=fbm(p*1.15),k2=fbm(p*2.6+k*2.);vec3 lo=vec3(.03,.055,.11),hi=mix(vec3(.26,.17,.27),vec3(1.05,.44,.24),pow(max(0.,dot(normalize(d.xz),normalize(sun.xz)))*.5+.5,3.));vec3 cs=mix(lo,hi,smoothstep(.3,.78,k*.6+k2*.5));cs=mix(cs,hor*.95,smoothstep(-.16,.02,y));c=mix(c,cs,by);c=mix(c,lo*.8,smoothstep(-.35,-1.,y));}
 gl_FragColor=vec4(c,1.);}`;
export function bakeSky(renderer, size = 768) {
  const scene = new THREE.Scene(), mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { sun: { value: SUN } }, vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: FRAG });
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), mat));
  const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cam = new THREE.CubeCamera(.1, 20, rt); cam.update(renderer, scene);
  const pm = new THREE.PMREMGenerator(renderer), env = pm.fromCubemap(rt.texture).texture; pm.dispose(); mat.dispose(); return { cube: rt.texture, env };
}
