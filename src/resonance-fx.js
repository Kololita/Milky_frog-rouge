import * as T from 'three';

// A thin floor imprint and a single batch of floating crests. All animation runs on the GPU.
const floor = new T.PlaneGeometry(2,2).rotateX(-Math.PI/2);
const quad = new T.PlaneGeometry(1,1);
const styles={
 lantern:[0xec7421,0xffec92,8],metal:[0xb66c1e,0xffed97,12],
 water:[0x068fbe,0xbaffff,6],wood:[0x389451,0xe4ff8a,6],
 rage:[0xc1230c,0xffaa34,7],earth:[0x9f5122,0xffce6c,9],
};
const header=`
 uniform float clock, strength, teeth, styleId;
 uniform vec3 dark, light;
 varying vec2 p;
 float stroke(float d,float w){return 1.-smoothstep(w,w+max(fwidth(d),.002),abs(d));}
`;
const finish=`
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
export function resonance(parent,style){
 const [low,high,count]=styles[style];
 const uniforms={clock:{value:0},strength:{value:1},teeth:{value:count},
  dark:{value:new T.Color(low)},light:{value:new T.Color(high)}};
 const options={uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true};
 const root=new T.Group();
 root.name=style+'-resonance';root.visible=false;parent.add(root);
 const mode={lantern:0,metal:1,water:2,wood:3,rage:4,earth:5}[style];
 uniforms.styleId={value:mode};
 const seal=new T.Mesh(floor,new T.ShaderMaterial({...options,
  vertexShader:`varying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:header+`
   void main(){
    float r=length(p),a=atan(p.y,p.x+.00001),t=clock;
    if(styleId==5.){
     gl_FragColor=vec4(.044,.024,.013,.68*strength*exp(-r*r*7.));
     return;
    }
    float sector=6.2831853/teeth;
    float u=mod(a-t*.48+sector*.5,sector)-sector*.5;
    float beat=.5+.5*sin(a*3.+t*3.);
    float d=abs(u)*.68+abs(r-.795)*.72;
    float crest=stroke(d-.094,.011)+.86*stroke(d,.037);
    float band=stroke(r-.785,.011)*smoothstep(.11,.16,abs(u));
    float fine=stroke(r-.68,.005)*smoothstep(-.35,.05,cos(teeth*a+1.3*t));
    float ray=stroke(r-.893,.016)*smoothstep(.91,.995,cos(a*teeth*4.+t));
    float glow=exp(-15.*abs(r-.79))*(.22+.25*beat);
    float ink=crest+band+fine*.74+ray*.74;
    if(styleId==1.){
     float bars=smoothstep(.76,.96,cos(36.*a))*smoothstep(.48,.83,r);
     ink=stroke(r-.881,.013)+stroke(r-.826,.006)+bars*(1.-smoothstep(.83,.88,r));
     glow=.59*exp(-8.*abs(r-.86));
    }else if(styleId==2.){
     float wave=.79+.048*sin(a*4.+t*3.)+.025*cos(a*7.-t*3.);
     ink=stroke(r-wave,.011)+stroke(r-.70-.071*cos(a*3.-t*4.),.008)*beat;
     glow=.42*exp(-12.*abs(r-wave));
    }else if(styleId==4.){
     float lick=sin(a*13.+t*4.+1.6*sin(a*7.-t*5.));
     ink=stroke(r-.74-lick*.066,.016)*beat;
     glow=.65*exp(-8.*abs(r-.73-lick*.087));
    }
    vec3 color=mix(dark,light,clamp(ink*(.54+.45*beat),0.,1.));
    gl_FragColor=vec4(color,min(1.,ink*.86+glow)*strength*(1.-smoothstep(.954,1.,r)));
   `+finish
 }));
 seal.position.y=.038;
 if(style!=='wood')root.add(seal);
 const sparks=new T.InstancedMesh(quad,new T.ShaderMaterial({...options,
  vertexShader:`
   uniform float clock,styleId;
   varying vec2 p;varying float fade,seed;
   void main(){
    float i=float(gl_InstanceID);
    seed=fract(i*.618034);
    float h=fract(i*.372+clock*(.58+seed*.29));
    float a=i*2.39996+clock*.68+h*.65;
    float r=.75+.11*sin(h*4.+i);
    if(styleId==5.)r=.25+h*.75;
    float lift=styleId==5.?.36*sin(3.14159*h):h*.87;
    vec4 mv=modelViewMatrix*vec4(cos(a)*r,lift+.035,sin(a)*r,1.);
    fade=sin(3.14159*h);
    p=uv*2.-1.;
    mv.xy+=position.xy*vec2(.32,.38)*length(modelMatrix[0].xyz)*(.35+seed)*(.55+.45*fade);
    gl_Position=projectionMatrix*mv;
   }`,
  fragmentShader:header+`
   varying float fade,seed;
   void main(){
    float d=abs(p.x)+abs(p.y)*.75;
    float arrow=stroke(p.y-.18+abs(p.x)*.9,.067)*(1.-smoothstep(.36,.52,abs(p.x)));
    float core=seed>.72?arrow:stroke(d,.12);
    if(styleId!=0.&&styleId!=3.)core=stroke(d,.12);
    if(styleId==3.)core=stroke(length(p*vec2(1.6,1.)),.14);
    if(styleId==4.)core=stroke(abs(p.x)+abs(p.y)*.26,.096);
    if(styleId==5.){
     float grit=length(p)+.07*sin(11.*p.x+seed*6.)*cos(14.*p.y);
     core=.54*(1.-smoothstep(.0,.83,grit))+.25*stroke(grit,.085);
    }
    if(styleId==2.)core=stroke(length(p)-.23,.03);
    float glow=exp(-5.*length(p))*(1.-smoothstep(.65,1.,length(p)));
    gl_FragColor=vec4(mix(dark,light,min(1.,core+.2)),strength*fade*(.96*core+.62*glow));
   `+finish
 }),style==='metal'?36:17);
 sparks.frustumCulled=false;root.add(sparks);
 if(style==='water'){
  const flow=new T.InstancedMesh(new T.PlaneGeometry(1,1,56,1),new T.ShaderMaterial({...options,
   vertexShader:`uniform float clock;varying vec2 p;
    void main(){
     float n=float(gl_InstanceID);
     float a=n*3.141593+clock*2.7-uv.x*4.28;
     float h=.23+.15*sin(a*2.-clock)+uv.x*.39;
     float r=.74+.043*sin(a*3.+clock);
     p=uv;
     vec3 q=vec3(r*cos(a),h+position.y*.115*sin(uv.x*3.141593),r*sin(a));
     gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);
    }`,
   fragmentShader:header+`
    void main(){
     float foam=stroke(p.y-.83,.046)+stroke(p.y-.23,.023);
     float shine=.5+.5*sin(15.*p.x-clock*4.+p.y*2.);
     gl_FragColor=vec4(mix(dark,light,min(1.,foam+.6*shine)),strength*sin(p.x*3.14159)*(.29+.51*foam+.2*shine));
    `+finish
  }),2);
  flow.frustumCulled=false;root.add(flow);
 }
 return {root,sparks,update(visible,time,radius=1,height=1,opacity=1){
  root.visible=!!visible;
  if(!visible)return;
  uniforms.clock.value=time;uniforms.strength.value=opacity;
  root.scale.set(radius,height,radius);
  seal.position.y=.038/Math.max(.01,height);
 }};
}
