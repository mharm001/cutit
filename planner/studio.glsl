precision highp float;
precision highp int;
uniform mat3 basis;
uniform vec3 focus;
uniform float farClip, pixels;
uniform vec2 resolution;
uniform mat3 light;
uniform vec3 lightCenter;
uniform float lightSpan;
#ifdef FRAGMENT
uniform sampler2D shadowDepth;

float hash(vec2 p) {
  return fract(52.982 * fract(dot(p, vec2(0.06711,0.005837))));
}

// Widen the penumbra with the distance to the blocker.
float shadow(vec3 world, float softness) {
  vec3 p = .5 + (world-lightCenter)*light*vec3(1.,1.,-1.)/lightSpan;
  if (any(greaterThan(abs(p.xy-.5), vec2(.5)))) return 0.;
  float texel = 1./float(textureSize(shadowDepth,0).x);
  float angle = hash(gl_FragCoord.xy)*6.2832;
  vec2 d = vec2(cos(angle),sin(angle));
  mat2 spin = mat2(-.73737,.67549,-.67549,-.73737);
  float gap = 0.;
  float reach = .012*softness;
  for (int i=0;i<7;i++) {
    float z = texture(shadowDepth,p.xy+d*reach*(float(i)/7.)).r;
    if(z<.99999) gap = max(gap, p.z-z);
    d=spin*d;
  }
  float radius = clamp(gap*.078*softness,texel*1.45,reach*1.54);
  float sum=0.;
  for(int i=0;i<16;i++) {
    vec2 samplePos = p.xy + d*radius*sqrt((float(i)+.5)/16.);
    float closest = texture(shadowDepth,samplePos).r;
    sum += step(closest+texel*1.25, p.z)*(1.-step(.99999,closest));
    d=spin*d;
  }
  return sum/16.;
}
#endif
