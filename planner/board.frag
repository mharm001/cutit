in vec3 point, world, normal;
flat in vec3 sizes;
flat in vec4 info;
flat in float turn;
uniform sampler2D noiseMap;
uniform vec4 finishes[3]; // Case, front, box. The last channel controls the grain.
layout(location=0) out vec4 color;
layout(location=1) out vec4 surface;

float noise(vec2 p) {
  return texture(noiseMap,(p+.5)/256.).r-.5;
}
float veneer(vec2 p){
  // A board has longitudinal fibers, slower changes in growth rings, and
  // large tangential cuts. Sample in inches to keep scale constant on zoom.
  float slow = noise(p*vec2(.09,.4));
  float sweep = .48*noise(p*vec2(.035,.13)) + .068*slow;
  float v = p.y + sweep + .015*noise(p*vec2(.28,1.4));
  vec2 q=vec2(p.x,v);
  float stripe = noise(q*vec2(.115,1.35));
  float core=sin(v*.48+p.x*.017+noise(p*.055)*.89);
  float radius=sqrt(.09+core*core+.63*(.5+.42*sin(p.x*.163+v*.33)));
  float ring = 58.*radius+v*9.1+1.17*stripe;
  float fine = .17*noise(q*vec2(.26,8.))+.17*noise(q*vec2(.65,24.))+.24*noise(q*vec2(2.,55.));
  float late = (.17*pow(.5+.5*sin(ring),5.)+.065*sin(ring*.5))*(1.-smoothstep(.45,3.,fwidth(ring)));
  return fine + .095*stripe + .14*slow - late + .026;
}

void main() {
  int grain=int(info.x), ply=int(info.y), across=3-grain-ply;
  float id=info.w, kind=info.z;
  bool face = kind==1. || kind==2.;
  bool edge = abs(normal[ply]) < .92;
  vec4 finish = finishes[face ? 1 : kind==3. ? 2 : 0];
  bool layered = edge && kind!=2. && finish.a>0.;
  vec2 uv=vec2(point[grain],point[across]);
  uv+=vec2(8.51*id,12.83*id);
  float fiber=finish.a * veneer(uv*vec2(.9+finish.a*.22,1.6-finish.a));
  vec3 tint = finish.rgb;
  if(layered) {
    float t=point[ply]/sizes[ply]+.5;
    float count=max(3.,2.*floor(sizes[ply]*7.)+1.);
    float plyLine=(t*count+.016*sin(uv.x*3.))*3.14159;
    float glue=pow(abs(cos(plyLine)),18.);
    float bands=.21*sin(plyLine)-.37*glue;
    float contrast=1.-smoothstep(1.3,6.5,fwidth(plyLine));
    tint *= (.92+bands*contrast+.10*fiber)*vec3(1.0,.985,.945);
  } else {
    tint *= 1.+fiber;
    if(edge) tint*=.88;
  }
  // A very small eased edge catches the studio light at each joint.
  vec3 fromEdge = sizes*.5-abs(point);
  vec3 side = (1.-abs(normal))*(1.-smoothstep(vec3(0.),vec3(.052),fromEdge));
  float amount=max(side.x,max(side.y,side.z));
  vec3 n=normalize(normal+.73*sign(point)*side);
  mat2 rotation=mat2(cos(turn),sin(turn),-sin(turn),cos(turn));
  n.xy=rotation*n.xy;
  vec3 key=light[2];
  float lit=dot(key,n);
  float ambient= .745+.145*n.z+.027*n.x;
  float occlusion=shadow(world+n*(lightSpan*.00094),1.);
  float diffuse=ambient + .39*max(0.,lit)*(1.-occlusion)-.20*occlusion;
  vec3 lightDir = normalize(key+basis[2]+.38*(focus-world)/lightSpan);
  float spec=pow(max(0.,dot(n,lightDir)),18.);
  float sheen=pow(max(0.,dot(n,lightDir)),5.)*(.8+fiber);
  float rim=pow(1.-clamp(dot(n,basis[2]),0.,1.),4.);
  vec3 result = tint*diffuse + vec3(.99,.94,.86)*((.108*spec+.065*sheen)*(1.-occlusion)+.1*rim);
  result+=amount*.045;
  color=vec4(result,1.);
  vec3 flatNormal=normal;
  flatNormal.xy=rotation*flatNormal.xy;
  surface=vec4((flatNormal*basis).xy*.5+.5,mod(id,256.)/255.,floor(id/256.)/255.);
}
