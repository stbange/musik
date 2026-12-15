in vec3 tint;
out vec4 frag;
uniform vec2 size;
uniform vec4 music;
#ifndef GL_ES
uniform sampler2D panel;
uniform vec2 panelSize;
#endif
float hash(vec2 p){
 vec3 p3=fract(vec3(p.xyx)*.1031);
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise(float x){
 float f=fract(x);
 return mix(hash(vec2(floor(x),0)),hash(vec2(floor(x)+1.,0)),f*f*(3.-2.*f));
}
float ridge(float x){
 return noise(x*5.)*.26+noise(x*19.)*.1+noise(x*52.)*.04+noise(x*150.)*.012;
}
vec3 sky(vec2 p){
 vec3 c=mix(vec3(1.,.51,.39),vec3(.39,.25,.52),smoothstep(.0,.32,p.y));
 c=mix(c,vec3(.075,.085,.23),smoothstep(.18,.7,p.y));
 float d=distance(p,vec2(0.,.19));
 // The lake reflects the same light as the sky on each attack.
 float arc=.48+.065*sin(p.x*4.+music.x*.21)+.02*sin(p.x*12.);
 float veil=max(0.,1.-abs(p.y-arc)*6.);
 c+=mix(vec3(.07,.19,.2),vec3(.17,.09,.23),.5+.5*sin(p.x*5.))*
    (.24+.76*music.w)*veil*veil*(.35+.65*noise(p.x*55.+music.x*.85));
 c+=vec3(.14,.078,.025)*music.w*max(0.,1.-2.*d);
 c+=vec3(.36,.14,.08)*exp(-d*3.);
 vec2 star=floor(p*160.);
 float h=hash(star);
 if(h>.993&&p.y>.24)c+=vec3(.85,.95,1.)*(.6+.3*sin(h*400.+music.x));
 float cloud=noise(p.x*.9+floor(p.y*50.)*32.+music.x*.008);
 if(cloud>.735&&p.y<.56)c+=vec3(.1,.048,.045);
 if(d<.165 && (p.y>.178 || mod(p.y*56.,1.)>.3))c=mix(vec3(1.,.44,.37),vec3(1.,.96,.68),smoothstep(.06,.32,p.y));
 float edge=smoothstep(.15,1.8,abs(p.x));
 if(p.y<ridge(p.x+5.)*.64+.22*edge-.055)c=vec3(.43,.285,.50)+.13*p.y;
 if(p.y<ridge(p.x-3.)*.55+.21*edge-.083)c=vec3(.245,.20,.405)+.14*p.y;
 if(p.y<ridge(p.x+12.)*.46+.15*edge-.09)c=vec3(.135,.135,.29);
 return c;
}
void main(){
#ifndef GL_ES
 if(panelSize.x>0.){
  ivec2 extent=textureSize(panel,0);
  ivec2 at=ivec2(gl_FragCoord.xy/panelSize.x)-ivec2(12);
  if(all(greaterThanEqual(at,ivec2(0)))&&all(lessThan(at,extent))){
   vec4 ink=texelFetch(panel,ivec2(at.x,extent.y-1-at.y),0);
   if(ink.a>.5){frag=ink;return;}
  }
 }
#endif
 if(tint.r>=0.){frag=vec4(tint,1.);return;}
 vec2 pixel=floor(gl_FragCoord.xy/max(1.,floor(size.y/150.)));
 vec2 p=(pixel+.5)*max(1.,floor(size.y/150.))/size-vec2(.5,.32);
 p.x*=size.x/size.y;
 vec3 c;
 if(p.y>=0.) c=sky(p);
 else {
  float wave=noise(floor(p.y*150.)*7.+music.x*.35+p.x*4.);
  vec2 q=vec2(p.x+(wave-.5)*.11,-p.y*.9);
  c=mix(sky(q)*vec3(.65,.58,.84),vec3(.055,.105,.23),.3-p.y*1.6);
  if(wave>.69)c+=vec3(.125,.1,.13);
  if(abs(p.x)<(.03+.16*wave)&&wave>.38)c+=vec3(.68,.32,.12)*(1.+2.*p.y);
 }
 float shore=.009+smoothstep(.4,1.95,abs(p.x))*.23+ridge(p.x+22.)*.28;
 float trunk=floor(p.x*24.);
 float ht=(.025+.15*hash(vec2(trunk,1.)))*smoothstep(.57,1.38,abs(p.x));
 float dy=p.y+.17-shore;
 if(dy<0.||dy<ht*(1.-abs(fract(p.x*24.)-.5)*1.9))c=vec3(.05,.057,.145);
 // Observatory on a rocky outcrop
 vec2 o=p-vec2(.74,-.023);
 if(abs(o.x)<.26&&o.y>=0.&&o.y<.068-.2*abs(o.x)+.014*noise(63.*o.x))c=vec3(.067,.07,.155);
 if(abs(o.x)<.105&&o.y>.04&&o.y<.18)c=vec3(.095,.092,.21)+step(.015,o.x)*vec3(-.03,-.03,-.07);
 if(abs(o.x)<.10&&o.y>.097&&o.y<.127&&fract((o.x+.2)*29.)>.56)c=vec3(1.,.67,.37);
 if(distance(o,vec2(0.,.18))<.108&&o.y>.17)c=vec3(.06,.071,.165)+max(0.,-o.x)*vec3(2.,1.,1.);
 if(abs(o.x)<.12&&abs(o.y-.17)<.009)c=vec3(.045,.047,.12);
 if(abs(o.x+.062-(o.y-.24)*.88)<.014&&o.y>.21&&o.y<.34)c=vec3(.065,.067,.135);
 // Twin ellipse paths carry the phase markers
 for(int i=0;i<2;i++){
  float r=i==0?.45:.61;
  vec2 q=(p-vec2(0.,.25))/min(1.,size.x/size.y/1.55);q.y-=q.x*(i==0?.21:-.16);
  float a=length(q/vec2(r,.144));
  vec3 tone=i==0?vec3(.51,1.,.91):vec3(1.,.73,.42);
  if(abs(a-1.)<.019)c=mix(c,tone,.57);
  float n=i==0?music.y:music.z;
  if(abs(a-1.)<.058&&abs(fract(atan(q.y/.144,q.x/r)*n/6.283185+.5)-.5)<.013*n)c=tone;
 }
 frag=vec4(c,1.);
}
