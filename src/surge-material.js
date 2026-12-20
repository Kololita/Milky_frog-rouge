import * as T from 'three';

// Two tileable turbulence fields shared by both actors and all droplets.
// Keep flow in rest coordinates so it stretches with the collision surface.
let flow,sky;
function field(){
 if(flow)return flow;
 const size=256,data=new Uint8Array(size*size*4);
 let seed=401;
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const smooth=x=>x*x*(3-2*x);
 for(let c=0;c<4;c++){
   const cells=new Float32Array(size*size);
   let sum=0;
   for(let m=c===3?16:4;m<=size;m*=2){
     const tile=Float32Array.from({length:m*m},rand),weight=(4/m)**(c===2?.46:.82);
     sum+=weight;
     for(let y=0;y<size;y++){
       const v=y*m/size,j=v|0,f=smooth(v-j),lo=m*j,hi=m*((j+1)%m);
       for(let x=0;x<size;x++){
         const u=x*m/size,i=u|0,k=(i+1)%m,g=smooth(u-i);
         const a=tile[lo+i]*(1-g)+tile[lo+k]*g,b=tile[hi+i]*(1-g)+tile[hi+k]*g;
         cells[y*size+x]+=weight*(a+(b-a)*f);
       }
     }
   }
   for(let k=0;k<cells.length;k++)data[k*4+c]=Math.round(255*cells[k]/sum);
 }
 flow=new T.DataTexture(data,size,size);
 flow.wrapS=flow.wrapT=T.RepeatWrapping;
 flow.magFilter=T.LinearFilter;flow.minFilter=T.LinearMipmapLinearFilter;
 flow.generateMipmaps=true;flow.needsUpdate=true;
 return flow;
}

// Body and ejecta use the same lighting and element weights, even in fusion.
export function gel(){
 if(!sky){
   sky=new T.TextureLoader().load('./textures/reed-field/valley.webp');
   sky.colorSpace=T.SRGBColorSpace;sky.wrapS=T.RepeatWrapping;
 }
 return new T.ShaderMaterial({
  uniforms:{field:{value:field()},sky:{value:sky},weights:{value:new T.Vector3(1,0,0)},
   timer:{value:0},charge:{value:0},hit:{value:0},bud:{value:0}},
  vertexShader:`
   varying vec3 norm,w;
   varying vec2 skin;
   void main(){
    vec4 p=modelMatrix*vec4(position,1.);
    norm=mat3(modelMatrix)*normal;w=p.xyz;skin=uv;
    gl_Position=projectionMatrix*viewMatrix*p;
   }`,
  fragmentShader:`
   uniform sampler2D field,sky;
   uniform float timer,charge,hit,bud;
   uniform vec3 weights;
   varying vec3 norm,w;
   varying vec2 skin;
   float sat(float x){return clamp(x,0.,1.);}
   float sq(float x){return x*x;}
   vec2 twist(vec2 p,float a){
    float c=cos(a),s=sin(a);
    return mat2(c,s,-s,c)*p;
   }
   vec3 bubble(vec2 q,vec2 center,float radius){
    vec2 p=(q-center)/radius;
    float d=length(p);
    float rim=smoothstep(.58,1.,d)*(1.-smoothstep(.89,1.08,d));
    float glint=1.-smoothstep(.06,.31,length(p-vec2(.32,.52)));
    return vec3(.56,.89,1.)*(rim*(.27+.2*p.y)+glint*.98);
   }
   vec3 water(vec2 p,float h,float t,float edge){
    // Curl the crest over a pocket of deeper, slow-moving gel.
    float x=p.x+.138*sin(t*.83);
    vec2 pivot=vec2(.37,.521+.046*sin(t));
    vec2 u=vec2(x,h)-pivot;
    vec2 q=pivot+twist(u,-1.48*exp(-dot(u,u)*21.));
    vec4 current=texture2D(field,vec2(q.x*.5-t*.052,q.y*.49+t*.021));
    q+=(current.xy-.5)*vec2(.21,.16);
    float surf=.466+.181*sin(2.24*q.x)+.023*cos(7.*q.x+t);
    float d=q.y-surf;
    vec4 frost=texture2D(field,vec2(q.x*.85-t*.12,d*1.9));
    float chop=(frost.z-.5)*.195+(frost.a-.5)*.083;
    float crest=1.-smoothstep(.001,.031+.044*frost.y,abs(d+chop));
    float mist=exp(-sq((d+chop*.5)/.122));
    float skirt=exp(-sq((h-.128+.015*sin(8.*x+t))/.149));
    float wave=sin(86.*d+frost.x*6.+t*2.);
    vec3 deep=vec3(.0004,.018,.088),blue=vec3(.003,.114,.24);
    vec3 col=mix(deep,blue,sat(.27+.84*(current.x-.4)+.58*edge+.43*h*h));
    col+=vec3(.003,.33,.41)*skirt*(.73+frost.y*.54);
    col+=vec3(.008,.17,.24)*mist*(.74+.28*wave);
    col+=vec3(.47,.76,.91)*crest*(.24+frost.a)*(.74+charge);
    col+=vec3(.21,.57,.77)*exp(-abs(d+.081+.024*frost.r)*145.)*frost.y;
    vec2 bubbles=vec2(p.x+.018*sin(t+h*11.),h+.022*cos(t*1.22));
    col+=bubble(bubbles,vec2(.63,.29),.072)+bubble(bubbles,vec2(.47,.215),.032)
        +bubble(bubbles,vec2(.68,.394),.022)+bubble(bubbles,vec2(-.47,.24),.029);
    float flecks=smoothstep(.715,.842,texture2D(field,q*2.35+vec2(.0,-t*.083)).a);
    col+=vec3(.55,.85,1.)*flecks*(.28+mist);
    return col*(1.+.39*charge);
   }
   vec3 lava(vec2 p,float h,float t,float edge){
    // Broad convecting ribbons. Let the hot part widen as pressure builds.
    vec2 v=vec2(p.x+.09*sin(t*.9),h);
    vec2 c=vec2(-.17,.781+.037*sin(t*.65));
    v=c+twist(v-c,1.65*exp(-dot(v-c,v-c)*15.6));
    c=vec2(.46,.22);
    v=c+twist(v-c,1.28*exp(-dot(v-c,v-c)*15.6));
    vec4 convect=texture2D(field,v*.52+vec2(.031,-.063)*t);
    v+=(convect.rg-.5)*vec2(.32,.23);
    float run=v.y-.465+.246*sin(v.x*2.53+.27*sin(t*.64));
    vec4 ore=texture2D(field,vec2(.49*v.x+.087*t,run*1.15-.026*t));
    run+=(ore.x-.5)*.139+(ore.b-.5)*.046;
    float skirt=h-.087+.043*sin(6.*p.x+2.*t)+.091*(ore.g-.5);
    float d=min(abs(run),abs(skirt));
    float streaks=.48+.32*sin(run*111.+ore.y*15.+t*3.)+.21*cos(run*285.+ore.g*31.-t*4.);
    float heat=exp(-d/(.087+.044*charge))*(.76+.45*streaks+.18*charge);
    float sparks=smoothstep(.74,.86,ore.a);
    vec3 col=mix(vec3(.113,.003,.002),vec3(.414,.012,.001),
        sat(.14+.28*edge+.48*charge+1.18*(convect.r-.36)+.8*(ore.z-.52)));
    col+=vec3(1.38,.095,.002)*smoothstep(.04,.69,heat);
    col+=vec3(1.74,.54,.013)*smoothstep(.38,1.27,heat);
    col+=vec3(.74,.135,.005)*(sparks+(.41+.3*streaks)*exp(-abs(run-.19)*48.));
    return col;
   }
   float filament(vec2 p,vec2 endPoint,float width){
    float invL=1./dot(endPoint,endPoint);
    float u=sat(dot(p,endPoint)*invL);
    float d=length(p-endPoint*u);
    float aa=min(.014,fwidth(d)*.55);
    return 1.62*(1.-smoothstep(width*.46,width+aa,d))+.65*exp(-d*31.);
   }
   vec3 storm(vec2 p,float h,float t,float edge){
    vec2 q=p-vec2(.054*sin(t*2.64),.46+.047*sin(1.52*t));
    vec4 haze=texture2D(field,p*.53-vec2(.025,.048)*t);
    float beat=floor(t*9.)*.178;
    vec2 kink=texture2D(field,p*1.89+beat).rg-.5;
    vec2 jag=texture2D(field,p*6.45-beat).rg-.5;
    vec2 u=q+(.138*kink+.054*jag)*smoothstep(.0,.17,length(q));
    float fil=filament(u,vec2(-.54,.49),.011)+filament(u,vec2(.92,-.325),.011)
             +filament(u,vec2(-.47,-.469),.009);
    fil+=.48*(filament(u-vec2(.43,-.152),vec2(.54,.1),.006)
          +filament(u-vec2(-.307,.28),vec2(.015,.236),.006)
          +filament(u-vec2(-.275,-.27),vec2(-.41,-.106),.005));
    float core=exp(-dot(q,q)*576.);
    vec3 body=mix(vec3(.012,.004,.077),vec3(.082,.039,.32),
      sat(.13+.96*(haze.g-.4)+edge*.67+.28*charge));
    body+=vec3(.115,.045,.26)*exp(-sq((h-.13)/.16));
    float pulse=.87+.11*sin(t*14.)+.56*charge;
    return body+vec3(.42,.21,1.32)*fil*pulse+vec3(1.1,.92,1.43)*(smoothstep(.98,2.25,fil)+core*3.3);
   }
   void main(){
    vec3 n=normalize(norm),eye=normalize(cameraPosition-w);
    float edge=1.-sat(dot(n,eye));
    vec3 ref=reflect(-eye,n);
    float h=.5-.5*cos(skin.y*3.141593);
    float a=(skin.x-.5)*6.2831853;
    float t=timer+bud*.63;
    // Repeat on the back with a continuous turn at each flank.
    vec2 p=vec2(-sin(a+bud*1.51),h);
    vec3 balance=weights;
    if(min(weights.z,weights.x)>.001){
      // In fusion the three currents coil around each other. Pull them together
      // into one solid element during its wind-up to telegraph the next move.
      float phase=2.*a+4.8*h+.85*t+.55*sin(4.*a-1.2*t);
      vec3 streams=smoothstep(vec3(.12),vec3(.61),cos(vec3(phase)+vec3(0.,2.094,4.189)));
      streams/=max(.001,dot(streams,vec3(1.)));
      float fusion=min(min(weights.x/.45,weights.y/.21),weights.z/.34);
      balance+=fusion*(streams-vec3(.45,.21,.34));
    }
    vec3 col=vec3(0.);
    if(weights.x>.001)col+=balance.x*water(p,h,t,edge);
    if(weights.y>.001)col+=balance.y*lava(p,h,t,edge);
    if(weights.z>.001)col+=balance.z*storm(p,h,t,edge);
    vec3 key=normalize(vec3(-.58,.88,.42));
    float facing=dot(n,key);
    vec4 polish=texture2D(field,vec2(skin.x*6.,h*1.74-.04*t));
    float gloss=polish.b;
    vec2 env=vec2(.5+atan(ref.z,ref.x)*.159155,.5+asin(clamp(ref.y,-1.,1.))*.31831);
    vec3 valley=texture2D(sky,env+.047*(gloss-.5)).rgb;
    col*=.64+.19*facing+.24*gloss;
    vec3 sliver=normalize(vec3(.54,.57,-.41));
    float broken=smoothstep(.29,.69,gloss+.46*(polish.a-.5));
    col+=vec3(.53,.68,.82)*pow(sat(dot(ref,sliver)),22.)*(.064+.56*broken);
    col+=vec3(.49,.64,.88)*pow(sat(ref.y),7.)*(.017+.156*broken);
    col+=vec3(.66,.78,.95)*smoothstep(.936,1.,edge)*.38;
    col+=valley*(.007+.027*edge+.012*max(0.,ref.y));
    col+=vec3(.52,.77,.95)*pow(edge,3.7)*(.21+.19*gloss);
    float sun=sat(dot(ref,key)+.014*(gloss-.5));
    col+=vec3(1.,.949,.815)*(.047*pow(sun,13.)+(.46+broken*1.6)*pow(sun,159.));
    col*=.13+.87*smoothstep(.01,.184,h);
    float opacity=bud>.5?mix(.16,1.,smoothstep(1.15,3.85,distance(w,cameraPosition))):1.;
    gl_FragColor=vec4(mix(col,vec3(1.82,1.36,.88),hit),opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 });
}

// Restrict bounced light to the immediate contact patch, under attack warnings.
export function footLight(u){
 const mesh=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
   transparent:true,blending:T.AdditiveBlending,depthWrite:false,
   uniforms:{...u,strength:{value:1}},
   vertexShader:`
    varying vec2 p;
    void main(){p=(uv-.5)*3.22;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
   fragmentShader:`
    varying vec2 p;
    uniform sampler2D field;
    uniform vec3 weights;
    uniform float timer,strength,charge;
    void main(){
      float d=length(p);
      vec2 st=p*vec2(.83,2.18);
      vec4 noise=texture2D(field,st+.02*timer);
      float r=d+.052*(noise.r-.5);
      float light=exp(-abs(r-.945)*6.1)+.25*exp(-abs(r-1.061)*91.);
      light*=smoothstep(.45,.9,d)*(1.-smoothstep(1.22,1.55,d));
      vec3 tint=weights.x*vec3(.026,.57,.83)+weights.y*vec3(1.,.32,.028)+weights.z*vec3(.44,.22,.95);
      gl_FragColor=vec4(tint,light*strength*(.34+charge*.21)*(.32+1.25*noise.a));
      #include <colorspace_fragment>
    }`
 }));
 mesh.rotation.order='YXZ';mesh.rotation.x=-Math.PI/2;mesh.position.y=.021;
 mesh.renderOrder=2;
 return mesh;
}
