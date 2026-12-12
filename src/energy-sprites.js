import * as T from 'three';
import {createEffectInstances} from './effect-instances.js';

// Camera-facing cores retain their silhouettes when a shot flies straight at the viewer.
// A second quad follows the projected flight path, clipped to distance already travelled.
export function energySprites(root,capacity){
 const clock={value:0};
 const material=new T.ShaderMaterial({
  uniforms:{clock},transparent:true,depthWrite:false,toneMapped:false,
  vertexShader:`
   attribute vec4 centerSize,flight;
   attribute vec3 tint;
   varying vec2 p;
   varying vec3 hue;
   flat varying float kind,alpha,trail,seed;
   void main(){
    trail=float(gl_InstanceID%2);
    hue=tint;kind=flight.z;alpha=flight.w;seed=float(gl_InstanceID/2)*8.31;
    vec4 eye=modelViewMatrix*vec4(centerSize.xyz,1.);
    float size=centerSize.w;
    if(trail<.5){
     p=position.xy*2.45;eye.xy+=p*size;
    }else{
     vec3 dir=mat3(modelViewMatrix)*vec3(sin(flight.x),0.,cos(flight.x));
     float along=uv.x;
     vec2 axis=dir.xy-dir.z*eye.xy/min(-.01,eye.z);
     vec2 lateral=vec2(-axis.y,axis.x)/max(.001,length(axis));
     p=vec2(along,position.y*1.45);
     eye.xyz-=dir*along*flight.y;
     eye.xy+=lateral*p.y*size;
     alpha*=smoothstep(0.,.38,length(axis))*smoothstep(0.,.1,flight.y);
    }
    gl_Position=projectionMatrix*eye;
   }`,
  side:T.DoubleSide,forceSinglePass:true,
  fragmentShader:`
   uniform float clock;
   varying vec2 p;
   varying vec3 hue;
   flat varying float kind,alpha,trail,seed;
   float bell(float x){return exp(-x*x);}
   float line(float x,float w){return bell(x/max(w,fwidth(x)*.7));}
   void main(){
    float t=clock+seed;
    vec3 hot=mix(hue,vec3(1.),.82);
    float light=0.,mist=0.,body=0.;
    if(trail>.5){
     float x=p.x,y=p.y,fade=1.-x,phase=x*13.-t*17.;
     float wobble=sin(phase)*.12+sin(phase*2.31)*.044;
     float ribbon=y-wobble*x;
     float width=mix(.45,.045,x);
     if(kind==1.){
      ribbon+=.17*sin(x*28.-t*14.+y*5.)*x;
      width*=1.+.35*sin(phase+y*4.);
     }
     light=bell(ribbon/width)*fade;
     light+=.5*line(abs(y)-(.38+.16*cos(phase))*fade,.043);
     for(int i=0;i<6;i++){
      float n=float(i)+seed;
      float u=fract(t*(.75+.12*sin(n))+n*.618);
      light+=bell((x-u)*55.)*bell((y-sin(n*8.7)*(.45+u*.68)) *15.);
     }
     body=fade*fade*(.18+.68*light)*bell(y*.97);
     mist=.34*fade*bell(y*1.6);
     light*=fade;
    }else{
     float r=length(p),a=atan(p.y,p.x+.00001);
     float veins=sin(5.*a+7.*r-t*6.+sin(a*3.+t*4.));
     float filaments=sin(11.*a-r*14.+t*9.+veins*2.);
     float wave=.045*veins+.023*filaments;
     mist=.68*bell(r*.87);
     if(kind==2.){
      float gem=abs(p.x)*.77+abs(p.y)*1.34;
      body=1.-smoothstep(.88,1.,gem);
      light=.8*line(gem-.91,.052)+body*(.18+.48*step(0.,p.y)+.52*bell(p.y*11.));
      light+=line(abs(p.y)-abs(p.x)*.36,.03)*body*.55;
     }else if(kind==3.){
      float spokes=pow(abs(cos(4.*a+t*6.)),24.);
      body=(1.-smoothstep(.92,1.,r))*.74;
      light=line(r-.91,.052)+.66*line(r-.68,.026)+.64*spokes*body+.86*bell(r*3.);
      light+=line(r-1.1,.04)*smoothstep(.25,.95,sin(a*3.+t*6.));
     }else{
      float edge=r+wave*(kind==1.?2.2:.7);
      body=1.-smoothstep(.77,1.03,edge);
      light=bell(r*2.1)+.66*line(edge-.83,.057)+.36*line(veins+.46*filaments,.24)*body;
      light+=.54*line(r-1.08-wave,.028)*smoothstep(.1,.95,sin(3.*a-t*4.));
      for(int i=0;i<9;i++){
       float f=float(i),q=t*(1.6+.45*sin(f))+f*2.4;
       vec2 delta=p-(1.14+.39*fract(f*.71+t*.41))*vec2(cos(q),sin(q));
       light+=.86*bell(length(delta)*21.);
      }
     }
    }
    float opacity=clamp(body+mist+light,0.,1.)*alpha;
    vec3 rgb=mix(hue,hot,clamp(light,0.,1.));
    gl_FragColor=vec4(rgb,opacity);
    #include <colorspace_fragment>
   }`
 });
 const batch=createEffectInstances(root,{initialCapacity:capacity,copies:2,attributes:{centerSize:4,flight:4,tint:3},layers:[{geometry:new T.PlaneGeometry(2,2),material}]});
 let buffers;
 return {
  begin(count,time){clock.value=time;buffers=batch.ensure(count);},
  set(i,x,y,z,radius,color,heading,length,kind,opacity=1){
   buffers.centerSize.setXYZW(i,x,y,z,radius);
   buffers.flight.setXYZW(i,heading,length,kind,opacity);
   buffers.tint.setXYZ(i,color.r,color.g,color.b);
  },
  commit:batch.commit
 };
}
