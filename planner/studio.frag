uniform sampler2D albedo, normals, depths;
uniform float selected, hovered, ground, density;
out vec4 result;

float part(vec4 surface) {
  return round(surface.b*255.) + 256.*round(surface.a*255.);
}
vec3 studio(vec2 uv) {
  vec2 offset=uv-.5;
  float glow=1.-smoothstep(.08,.87,length(offset*vec2(1.,1.32)-vec2(-.06,.22)));
  vec3 bg=mix(vec3(.075,.127,.158),vec3(.208,.286,.313),glow);
  vec3 w=focus+basis*vec3(offset*resolution/pixels,0.);
  float planeDepth=(w.z-ground)/max(.001,basis[2].z);
  vec3 groundPoint=w-basis[2]*planeDepth;
  float show=smoothstep(.02,.25,basis[2].z);
  float fade=show*(1.-smoothstep(.24,.66,length(offset*vec2(1.,1.35))));
  vec2 g=groundPoint.xy/4.;
  vec2 line = abs(fract(g-.5)-.5)/max(vec2(.0001),fwidth(g));
  float grid=1.-min(min(line.x,line.y),1.);
  bg+=grid*.052*fade*smoothstep(2.,6.,pixels);
  float foot=shadow(groundPoint,2.8)*fade;
  return bg*(1.-.48*foot);
}

float contact(vec2 uv, float center, vec2 xy) {
  vec3 n=vec3(xy,sqrt(max(0.,1.-dot(xy,xy))));
  float angle=hash(gl_FragCoord.xy)*6.2832;
  vec2 d=vec2(cos(angle),sin(angle));
  float radius=clamp(2.*pixels,6.,54.*density);
  float total=0.;
  for(int i=0;i<18;i++) {
    float t=(float(i)+.5)/18.;
    vec2 v=d*(1.6+t*t*radius);
    float z=texture(depths,uv+v/resolution).r;
    vec3 delta=vec3(v, (center-z)*2.*farClip*pixels);
    float len=length(delta);
    float facing=dot(delta,n)/max(1.,len);
    total += max(0., facing-.08)*(1.-smoothstep(radius*.25, radius*1.85,len));
    d=mat2(-.73737,.67549,-.67549,-.73737)*d;
  }
  return 1.-clamp(total*(2.3/18.),0.,.61);
}

void main() {
  vec2 uv=gl_FragCoord.xy/resolution;
  vec4 surface=texture(normals,uv);
  float id=part(surface);
  vec3 c;
  if(id==0.) c=studio(uv);
  else {
    c=texture(albedo,uv).rgb;
    c*=contact(uv,texture(depths,uv).r,surface.xy*2.-1.);
    if(selected!=0. && id!=selected) c*=.83;
  }
  if(selected!=0. || hovered!=0.) {
    float emphasis = hovered!=0. && id==hovered ? hovered : selected;
    if(id!=0. && id==emphasis){
      c=mix(c,vec3(1.,.78,.48),.12);
    }
    for(int i=0;i<4;i++) {
      vec2 dir=i<2?vec2(1.,0.):vec2(0.,1.);
      float other=part(texture(normals,uv+dir*(i%2==0?1.:-1.)*density*1.3/resolution));
      if(other==id) continue;
      if(selected!=0. && (id==selected||other==selected)) c=vec3(1.,.837,.55);
      else if(hovered!=0. && (id==hovered||other==hovered)) c=vec3(.93,.962,.936);
    }
  }
  result=vec4(c+(hash(gl_FragCoord.xy)-.5)*.009,1.);
}
