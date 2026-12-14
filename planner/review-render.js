import common from "./studio.glsl?raw";
import surface from "./board.frag?raw";
import finish from "./studio.frag?raw";
import { axes, mesh, stride, viewBounds } from "./review-model.js";
import { finishUniforms } from "./finishes.js";

const boards = `
layout(location=0) in vec3 position;
layout(location=1) in vec3 face;
layout(location=2) in vec3 size;
layout(location=3) in vec4 board;
uniform sampler2D poses;
uniform vec2 visibleIds;
uniform bool casting;
out vec3 point, world, normal;
flat out vec3 sizes;
flat out vec4 info;
flat out float turn;
void main(){
  point=position; sizes=size; info=board; normal=face;
  int id=int(board.w);
  vec4 pose=texelFetch(poses,ivec2(id%1024,id/1024),0);
  turn=pose.w;
  mat2 rotation=mat2(cos(turn),sin(turn),-sin(turn),cos(turn));
  world=pose.xyz+vec3(rotation*point.xy,point.z);
  if(board.w<visibleIds.x || board.w>visibleIds.y) gl_Position=vec4(2.,2.,2.,1.);
  else if(casting) gl_Position=vec4((world-lightCenter)*light*vec3(2.,2.,-2.)/lightSpan,1.);
  else gl_Position=vec4((world-focus)*basis*vec3(2.*pixels/resolution,-1./farClip),1.);
}`;
const screen = `
void main() {
  gl_Position=vec4(gl_VertexID==1 ? 3. : -1.,gl_VertexID==2 ? 3. : -1.,0.,1.);
}`;

const light = axes(-0.64, 0.89),
  shadowSize = 1536;
export function renderer(gl) {
  const canvas = gl.canvas;
  const tex = gl.TEXTURE_2D;
  const target = gl.FRAMEBUFFER;
  const attachment = gl.COLOR_ATTACHMENT0;
  function program(vertex, fragment) {
    const handle = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ]) {
      const shader = gl.createShader(type);
      const stage = type === gl.FRAGMENT_SHADER ? "#define FRAGMENT\n" : "";
      gl.shaderSource(shader, "#version 300 es\n" + stage + common + source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(handle, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(handle);
    if (!gl.getProgramParameter(handle, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(handle));
    const uniforms = {};
    for (
      let i = 0;
      i < gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS);
      i++
    ) {
      const { name } = gl.getActiveUniform(handle, i);
      uniforms[name] = gl.getUniformLocation(handle, name);
    }
    return { handle, uniforms };
  }
  const depthProgram = program(boards, "void main(){}");
  const stockProgram = program(boards, surface);
  const filmProgram = program(screen, finish);
  // Hatch just the hidden portion of a selected board. Keep picking on the
  // nearest real surface, even when the selected part is behind a closed door.
  const hiddenProgram = program(
    boards,
    `
    flat in vec4 info;
    uniform sampler2D normals;
    uniform float density;
    out vec4 color;
    void main(){
      vec2 id=round(texelFetch(normals,ivec2(gl_FragCoord.xy),0).ba*255.);
      if(id.x+256.*id.y==info.w) discard;
      float stripe=fract((gl_FragCoord.x-gl_FragCoord.y)/(10.*density));
      color=vec4(1.,.835,.55,.12+.28*(1.-smoothstep(.045,.2,abs(stripe-.5))));
    }
  `,
  );

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  let offset = 0;
  [3, 3, 3, 4].forEach((n, i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, offset * 4);
    offset += n;
  });
  function texture() {
    const t = gl.createTexture();
    gl.bindTexture(tex, t);
    gl.texParameteri(tex, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(tex, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(tex, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(tex, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  const posesTexture = texture(),
    depth = texture(),
    albedo = texture(),
    normals = texture(),
    shadow = texture();
  const noise = texture();
  let seed = 307;
  const bytes = Uint8Array.from({ length: 256 * 256 }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed >>> 24;
  });
  gl.texImage2D(tex, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, bytes);
  gl.texParameteri(tex, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(tex, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(tex, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(tex, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.generateMipmap(tex);
  const cast = gl.createFramebuffer(),
    film = gl.createFramebuffer();
  function setup(fb, depthTexture, w, h, colors) {
    gl.bindFramebuffer(target, fb);
    gl.bindTexture(tex, depthTexture);
    gl.texImage2D(
      tex,
      0,
      gl.DEPTH_COMPONENT24,
      w,
      h,
      0,
      gl.DEPTH_COMPONENT,
      gl.UNSIGNED_INT,
      null,
    );
    gl.framebufferTexture2D(target, gl.DEPTH_ATTACHMENT, tex, depthTexture, 0);
    colors.forEach((color, i) => {
      gl.bindTexture(tex, color);
      gl.texImage2D(tex, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.framebufferTexture2D(target, attachment + i, tex, color, 0);
    });
    gl.drawBuffers(
      colors.length ? colors.map((_, i) => attachment + i) : [gl.NONE],
    );
    if (!colors.length) gl.readBuffer(gl.NONE);
    if (gl.checkFramebufferStatus(target) !== gl.FRAMEBUFFER_COMPLETE)
      throw Error("Cannot allocate the model viewport.");
  }
  setup(cast, shadow, shadowSize, shadowSize, []);
  let count = 0,
    positions,
    parts;
  function load(items) {
    parts = items;
    const data = mesh(items);
    count = data.length / stride;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const rows = Math.ceil((parts.length + 1) / 1024);
    positions = new Float32Array(rows * 1024 * 4);
    gl.bindTexture(tex, posesTexture);
    gl.texImage2D(tex, 0, gl.RGBA32F, 1024, rows, 0, gl.RGBA, gl.FLOAT, null);
  }

  // Context restoration keeps the canvas size but discards framebuffer storage.
  let filmReady = false;
  function draw(camera, poses, visible, selected, hovered, moving) {
    const { width, height, basis, focus, scale, far, ground } = camera;
    const density = Math.min(
      moving ? 1.25 : 2,
      Math.sqrt((moving ? 1050000 : 2400000) / (width * height)),
    );
    const w = Math.round(width * density),
      h = Math.round(height * density);
    if (!w || !h || gl.isContextLost()) return;
    if (!filmReady || canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      setup(film, depth, w, h, [albedo, normals]);
      filmReady = true;
    }
    const bounds = viewBounds(visible, poses, light);
    const span = Math.max(...bounds.span) * 1.55;
    for (const p of parts) positions.set(poses[p.index], 4 * p.index);
    gl.bindTexture(tex, posesTexture);
    gl.texSubImage2D(
      tex,
      0,
      0,
      0,
      1024,
      positions.length / 4096,
      gl.RGBA,
      gl.FLOAT,
      positions,
    );
    function use({ handle, uniforms: u }, textures) {
      gl.useProgram(handle);
      Object.entries(textures).forEach(([name, t], i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(tex, t);
        gl.uniform1i(u[name], i);
      });
      gl.uniformMatrix3fv(u.light, false, light.flat());
      gl.uniform3fv(u.lightCenter, bounds.center);
      gl.uniform1f(u.lightSpan, span);
      if (u.basis) {
        gl.uniformMatrix3fv(u.basis, false, basis.flat());
        gl.uniform3fv(u.focus, focus);
        gl.uniform1f(u.pixels, scale * density);
        gl.uniform1f(u.farClip, far);
        gl.uniform2f(u.resolution, w, h);
      }
      if (u.visibleIds)
        gl.uniform2f(u.visibleIds, visible[0].index, visible.at(-1).index);
      return u;
    }
    gl.enable(gl.DEPTH_TEST);
    gl.bindFramebuffer(target, cast);
    gl.viewport(0, 0, shadowSize, shadowSize);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniform1i(use(depthProgram, { poses: posesTexture }).casting, 1);
    gl.drawArrays(gl.TRIANGLES, 0, count);
    gl.viewport(0, 0, w, h);
    gl.bindFramebuffer(target, film);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const wood = use(stockProgram, {
      poses: posesTexture,
      noiseMap: noise,
      shadowDepth: shadow,
    });
    gl.uniform4fv(wood["finishes[0]"], finishUniforms);
    gl.drawArrays(gl.TRIANGLES, 0, count);
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(target, null);
    const u = use(filmProgram, {
      albedo,
      normals,
      depths: depth,
      shadowDepth: shadow,
    });
    gl.uniform1f(u.ground, ground - 0.025);
    gl.uniform1f(u.density, density);
    gl.uniform1f(u.selected, selected?.index ?? 0);
    gl.uniform1f(u.hovered, hovered?.index ?? 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (selected && visible.length > 1) {
      const overlay = use(hiddenProgram, { poses: posesTexture, normals });
      gl.uniform2f(overlay.visibleIds, selected.index, selected.index);
      gl.uniform1f(overlay.density, density);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(
        gl.SRC_ALPHA,
        gl.ONE_MINUS_SRC_ALPHA,
        gl.ZERO,
        gl.ONE,
      );
      gl.drawArrays(gl.TRIANGLES, 0, count);
      gl.disable(gl.BLEND);
    }
  }

  // Read the visible board ID from the same depth-tested pixel that was drawn.
  function pick(x, y) {
    const px = new Uint8Array(4);
    const sx = Math.floor((x * canvas.width) / canvas.clientWidth);
    const sy =
      canvas.height - 1 - Math.floor((y * canvas.height) / canvas.clientHeight);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, film);
    gl.readBuffer(attachment + 1);
    gl.readPixels(sx, sy, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    return parts[px[2] + 256 * px[3] - 1];
  }
  return { load, draw, pick };
}
