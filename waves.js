// Prism Satin Dunes · @moonshot, 21st.dev. One shared surface for the gallery.
(() => {
  'use strict';
  const page=document.getElementById('projects'),stage=page.querySelector('.showcase');
  const layer=stage.querySelector('.project-waves'),canvas=layer.querySelector('canvas');
  const themes={
  "barber": [
    "1d0503",
    "771b08",
    "e6420e",
    "ff893d",
    "ffe3ab"
  ],
  "race": [
    "030d30",
    "0a3299",
    "146afa",
    "64c2ff",
    "d4f7ff"
  ],
  "photo": [
    "240415",
    "74103b",
    "e52161",
    "ff7099",
    "ffe1ed"
  ],
  "space": [
    "120a2e",
    "3b1c7a",
    "7b4fd6",
    "c9a7ff",
    "f4ecff"
  ],
  "arch": [
    "021d19",
    "045442",
    "059978",
    "4be4af",
    "cefff1"
  ]
};
  const vertex=`attribute vec2 pos; void main(){gl_Position=vec4(pos,0.,1.);}`;
  const fragment=`// "Waves" — made with the 21st.dev Shader Builder
// Packed WebGL1 uniforms (the shader exposes readable u_* aliases as macros):
//   u_colors[8] (first 5 used)
//   vec3(0.071, 0.039, 0.180)
//   vec3(0.231, 0.110, 0.478)
//   vec3(0.482, 0.310, 0.839)
//   vec3(0.788, 0.655, 1.000)
//   vec3(0.957, 0.925, 1.000)
//   u_scene = vec4(canvas width, canvas height, seconds * 0.86, 5.0)
//   u_shape = vec4(1.50, 0.50, 0.50, 0.00)
//   u_surface = vec4(2.40, 1.05, 0.00, 1.00)
//   u_finish = vec4(0.00, 0.25, 0.000, 0.05)
//   u_transform = vec4(1.0, 0.00, 0.00, 1.0)
//   u_space = vec4(0.00, 0.00, pointer x, pointer y)
//   u_cursor = vec4(presence, 4.0, 0.00, 0.46)

#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec3 u_colors[8];
// Seven packed vectors + eight colour vectors = 15 fragment uniform vectors,
// one below WebGL1's guaranteed minimum. Macros preserve the public u_* API.
uniform vec4 u_scene;      // resolution.xy, time, colour count
uniform vec4 u_shape;      // scale, intensity, paramA, warp
uniform vec4 u_surface;    // detail, contrast, brightness, saturation
uniform vec4 u_finish;     // hue, vignette, blur, grain
uniform vec4 u_transform;  // seed, rotation, drift, OKLab toggle
uniform vec4 u_space;      // offset.xy, pointer.xy
uniform vec4 u_cursor;

#define u_resolution u_scene.xy
#define u_time u_scene.z
#define u_colorCount u_scene.w
#define u_scale u_shape.x
#define u_intensity u_shape.y
#define u_paramA u_shape.z
#define u_warp u_shape.w
#define u_detail u_surface.x
#define u_contrast u_surface.y
#define u_brightness u_surface.z
#define u_saturation u_surface.w
#define u_hue u_finish.x
#define u_vignette u_finish.y
#define u_blur u_finish.z
#define u_grain u_finish.w
#ifdef GL_FRAGMENT_PRECISION_HIGH
#define u_seed u_transform.x
#else
// Keep hash inputs inside mediump's guaranteed ±2^14 range.
#define u_seed mod(u_transform.x, 31.0)
#endif
#define u_rotate u_transform.y
#define u_drift u_transform.z
#define u_oklab u_transform.w
#define u_offset u_space.xy
#define u_mouse u_space.zw
#define u_cursorPresence u_cursor.x
#define u_cursorEffect u_cursor.y
#define u_cursorStrength u_cursor.z
#define u_cursorRadius u_cursor.w

float hash21(vec2 p) {
#ifndef GL_FRAGMENT_PRECISION_HIGH
  p = mod(p, 31.0);
#endif
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

// Even, un-structured white noise for film grain (Dave Hoskins hash12). The
// multiply hash above is fine for value noise but shows a faint axis-aligned
// mesh at integer fragment coords, which reads as a net over flat areas.
float grainHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
#ifndef GL_FRAGMENT_PRECISION_HIGH
  p = mod(p, 31.0);
#endif
  float n = sin(dot(p, vec2(41.0, 289.0)));
  return fract(vec2(15731.743, 7892.321) * n);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(17.0, 9.2);
    a *= 0.5;
  }
  return v;
}

// --- OKLab colour mixing (perceptual), gated by u_oklab -----------------------
vec3 srgbToLinear(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)),
    step(0.04045, c));
}
vec3 linearToSrgb(vec3 c) {
  // max() guards the sRGB branch: out-of-gamut OKLab interpolations can send a
  // channel negative, and pow(negative, …) is NaN which mix()/step() would
  // then propagate. The linear branch clips such channels to 0 downstream.
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055,
    step(0.0031308, c));
}
vec3 linToOklab(vec3 c) {
  float l = 0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b;
  float m = 0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b;
  float s = 0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b;
  l = pow(max(l, 0.0), 1.0 / 3.0);
  m = pow(max(m, 0.0), 1.0 / 3.0);
  s = pow(max(s, 0.0), 1.0 / 3.0);
  return vec3(
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s);
}
vec3 oklabToLin(vec3 c) {
  float l = c.x + 0.3963377774 * c.y + 0.2158037573 * c.z;
  float m = c.x - 0.1055613458 * c.y - 0.0638541728 * c.z;
  float s = c.x - 0.0894841775 * c.y - 1.2914855480 * c.z;
  l = l * l * l; m = m * m * m; s = s * s * s;
  return vec3(
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s);
}
vec3 mixColour(vec3 a, vec3 b, float t) {
  if (u_oklab > 0.5) {
    vec3 la = linToOklab(srgbToLinear(a));
    vec3 lb = linToOklab(srgbToLinear(b));
    return clamp(linearToSrgb(oklabToLin(mix(la, lb, t))), 0.0, 1.0);
  }
  return mix(a, b, t);
}

// Mix through the recipe colours; x is clamped to 0..1. WebGL1 forbids
// dynamic uniform indexing in fragment shaders, hence the constant loop.
vec3 palette(float x) {
  float n = max(u_colorCount - 1.0, 1.0);
  float f = clamp(x, 0.0, 1.0) * n;
  vec3 col = u_colors[0];
  for (int i = 0; i < 7; i++) {
    if (float(i) < n)
      col = mixColour(col, u_colors[i + 1],
        smoothstep(0.0, 1.0, clamp(f - float(i), 0.0, 1.0)));
  }
  return col;
}

vec3 hueRotate(vec3 col, float a) {
  const mat3 toYIQ = mat3(0.299, 0.596, 0.211,
                          0.587, -0.274, -0.523,
                          0.114, -0.322, 0.312);
  const mat3 toRGB = mat3(1.0, 1.0, 1.0,
                          0.956, -0.272, -1.106,
                          0.621, -0.647, 1.703);
  vec3 yiq = toYIQ * col;
  float ca = cos(a), sa = sin(a);
  yiq = vec3(yiq.x, yiq.y * ca - yiq.z * sa, yiq.y * sa + yiq.z * ca);
  return toRGB * yiq;
}

// Prism Satin Dunes: lit satin dunes roll in from a hazy horizon. Each crest catches a thin-film, prism-like sheen.
// The key light follows the cursor when "React to cursor" is on.
float crest(float x, float i, float t) {
  return 0.07 * sin(x * (1.1 + 0.25 * i) + t * (0.22 + 0.05 * i) + i * 1.7 + u_seed)
       + 0.035 * sin(x * (2.3 + 0.4 * i) - t * (0.31 + 0.04 * i) + i * 0.6)
       + 0.012 * sin(x * 5.1 + t * 0.4 + i);
}
vec3 shade(vec2 uv, vec2 p, float t) {
  float m = min(u_resolution.x, u_resolution.y);
  vec2 s = (gl_FragCoord.xy - 0.5 * u_resolution.xy) / m;
  vec2 light = mix(vec2(-0.35, 0.45), 0.5 * u_mouse * u_resolution.xy / m, clamp(u_cursorPresence, 0.0, 1.0));
  vec3 haze = palette(0.18) * 0.35;
  vec3 col = mix(vec3(0.012, 0.012, 0.02), haze, exp(-abs(s.y - 0.12) * 5.0));        // hazy horizon glow
  for (int k = 0; k < 7; k++) {                                                         // far → near
    float i = float(k);
    float depth = i / 6.0;
    float base = 0.13 - pow(depth, 1.35) * 0.62;
    float x = s.x * (1.0 + depth * 0.6);
    float c = base + crest(x, i, t) * (0.6 + depth * (0.6 + u_intensity));
    float slope = (crest(x + 0.01, i, t) - crest(x - 0.01, i, t)) / 0.02;
    float below = c - s.y;
    float soft = 0.004 + (1.0 - depth) * 0.02;                                          // far dunes are hazier
    float a = smoothstep(-soft, soft, below);
    vec2 n = normalize(vec2(-slope, 1.0));
    float diff = 0.5 + 0.5 * dot(n, normalize(light - vec2(s.x, c)));
    float rim = exp(-max(below, 0.0) * (18.0 + 30.0 * depth));                          // lit crest, shaded flank
    vec3 body = palette(0.2 + 0.65 * depth) * (0.25 + 0.75 * diff) * (0.45 + 0.55 * rim);
    float sheen = pow(diff, 14.0) * rim;
    vec3 film = 0.5 + 0.5 * cos(6.2831 * (slope * 0.6 + depth + vec3(0.0, 0.33, 0.67)));   // thin-film interference
    body += sheen * mix(vec3(1.0), film, 0.55 + 0.4 * u_paramA) * 0.55;
    body = mix(haze, body, 0.35 + 0.65 * depth);                                        // aerial perspective
    col = mix(col, body, a);
  }
  return col;
}


void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  vec2 screenUv = uv;
  vec2 p = (gl_FragCoord.xy - 0.5 * u_resolution.xy)
    / min(u_resolution.x, u_resolution.y);
  float cursorMask = 0.0;

  // Cursor modes 1–3 are local distortions. Push shifts the same screen-space
  // coordinates before field transforms, so Zoom/Rotate don't change its feel.
  if (u_cursorPresence > 0.001) {
    // u_mouse is normalized to -1..1 in canvas space. Convert it to the same
    // aspect-corrected screen space as p so effects stay under the cursor.
    vec2 cursor = (0.5 * u_mouse * u_resolution.xy)
      / min(u_resolution.x, u_resolution.y);
    vec2 cursorDelta = p - cursor;
    if (u_cursorEffect < 0.5) {
      p += cursor * u_cursorPresence * u_cursorStrength * 0.55;
    } else {
      float cursorDistance = length(cursorDelta);
      vec2 cursorDirection = cursorDelta / max(cursorDistance, 0.0001);
      cursorMask = u_cursorPresence
        * (1.0 - smoothstep(0.0, u_cursorRadius, cursorDistance));
      if (u_cursorEffect < 1.5) {
        p -= cursorDirection * cursorMask * u_cursorStrength * 0.24;
      } else if (u_cursorEffect < 2.5) {
        float cursorAngle = cursorMask * u_cursorStrength * 2.2;
        float cc = cos(cursorAngle), cs = sin(cursorAngle);
        p = cursor + mat2(cc, -cs, cs, cc) * cursorDelta;
      } else if (u_cursorEffect < 3.5) {
        float ripple = sin(
          cursorDistance / max(u_cursorRadius, 0.001) * 18.0 - u_time * 5.0);
        p -= cursorDirection * ripple * cursorMask * u_cursorStrength * 0.07;
      }
    }
  }

  // Keep presets that read uv (rather than p) in the same warped space.
  uv = p * min(u_resolution.x, u_resolution.y) / u_resolution.xy + 0.5;
  p *= u_scale;
  // Field transform: rotate, pan, pointer push, slow drift.
  if (abs(u_rotate) > 0.0001) {
    float cr = cos(u_rotate), sr = sin(u_rotate);
    p = mat2(cr, -sr, sr, cr) * p;
  }
  p += u_offset;
  if (u_drift > 0.0001)
    p += u_drift * vec2(sin(u_time * 0.31), cos(u_time * 0.23));
  // Organic domain warp.
  if (u_warp > 0.0) {
    p += u_warp * (vec2(
      fbm(p * u_detail + u_seed),
      fbm(p * u_detail + vec2(5.2, 1.3))) - 0.5);
  }
  // Shade, with an optional soft 5-tap blur.
  vec3 col;
  if (u_blur > 0.0) {
    float e = u_blur;
    float pe = e * u_scale;
    vec2 uvE = vec2(e) * min(u_resolution.x, u_resolution.y) / u_resolution.xy;
    col  = shade(uv, p, u_time) * 0.36;
    col += shade(uv + vec2(uvE.x, 0.0), p + vec2(pe, 0.0), u_time) * 0.16;
    col += shade(uv - vec2(uvE.x, 0.0), p - vec2(pe, 0.0), u_time) * 0.16;
    col += shade(uv + vec2(0.0, uvE.y), p + vec2(0.0, pe), u_time) * 0.16;
    col += shade(uv - vec2(0.0, uvE.y), p - vec2(0.0, pe), u_time) * 0.16;
  } else {
    col = shade(uv, p, u_time);
  }
  // Post: contrast, saturation, hue, brightness, vignette, grain.
  if (abs(u_contrast - 1.0) > 0.0001)
    col = (col - 0.5) * u_contrast + 0.5;
  if (abs(u_saturation - 1.0) > 0.0001) {
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(vec3(luma), col, u_saturation);
  }
  if (abs(u_hue) > 0.0001)
    col = hueRotate(col, u_hue);
  if (abs(u_brightness) > 0.0001)
    col += u_brightness;
  if (u_vignette > 0.0001) {
    float vd = length(screenUv - 0.5) * 1.41421356;
    col *= 1.0 - u_vignette * smoothstep(0.35, 1.0, vd);
  }
  if (u_cursorPresence > 0.001 && u_cursorEffect > 3.5)
    col += (vec3(0.18) + col * 0.12) * cursorMask * u_cursorStrength;
  if (u_grain > 0.0001)
    col += (grainHash(
      gl_FragCoord.xy + vec2(u_seed * 17.0, u_seed * 31.0)) - 0.5) * u_grain;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;
  let gl,unavailable=false;
  const context=()=>canvas.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'low-power'});
  let current='',clock=0,raf=0,last=0,near=false,program,timeUniform,colorUniform;
  const dialog=document.querySelector('#modal');
  function init(){
    if(!gl)return false;
    program=gl.createProgram();
    for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,src);gl.compileShader(shader);
      gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    gl.bindAttribLocation(program,0,'pos');gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))return false;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    const loc=name=>gl.getUniformLocation(program,name);
    timeUniform=loc('u_scene');colorUniform=loc('u_colors[0]');
    gl.uniform4f(loc('u_shape'),1.5,.5,.5,0);
    gl.uniform4f(loc('u_surface'),2.4,1.05,0,1);
    gl.uniform4f(loc('u_finish'),0,.25,0,.05);
    gl.uniform4f(loc('u_transform'),1,0,0,1);
    gl.uniform4f(loc('u_space'),0,0,0,0);
    gl.uniform4f(loc('u_cursor'),0,4,0,.46);
    return true;
  }
  let ready=false,retire=0;
  function draw(){
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.uniform4f(timeUniform,canvas.width,canvas.height,clock*.86,5);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  function frame(now){
    if(!last||now-last>=32){
      if(last)clock+=Math.min(.075,(now-last)/1000);
      last=now;draw();
    }
    raf=requestAnimationFrame(frame);
  }
  function sync(){
    const scene=page.dataset.scene||'barber';
    const visible=!document.documentElement.classList.contains("flinging")&&near&&!document.hidden&&!dialog.open&&stage.style.opacity!=='0';
    if(visible&&!gl&&!unavailable){
      gl=context();unavailable=!gl;ready=init();canvas.hidden=!ready;
      if(ready)current='';
    }
    if(!gl)return;
    if(visible&&ready){
      if(retire){clearTimeout(retire);retire=0}
      if(canvas.width<=1)sizeLayer();
    }else if(!retire&&canvas.width>1){
      retire=setTimeout(()=>{retire=0;canvas.width=canvas.height=1},600)
    }
    if(scene!==current){
      current=scene;
      if(ready){
        const palette=new Float32Array(24);
        palette.set(themes[scene].flatMap(hex=>hex.match(/../g).map(channel=>parseInt(channel,16)/255)));
        gl.uniform3fv(colorUniform,palette);
        if(visible)draw();
      }
    }
    if(!ready||!visible||document.documentElement.classList.contains('quiet')){
      cancelAnimationFrame(raf);raf=last=0;
      if(visible&&ready)draw();
    }else if(!raf)raf=requestAnimationFrame(frame);
  }
  let prevW=0,prevH=0;
  function sizeLayer(){
    const w=layer.clientWidth,h=layer.clientHeight;
    if(w===prevW&&Math.abs(h-prevH)<104&&canvas.width>1&&innerWidth<800)return;
    if(!w||!h||!ready)return;
    prevW=w;prevH=h;
    const ratio=Math.min(devicePixelRatio||1,2,Math.sqrt((innerWidth<800?360000:740000)/(w*h)));
    const width=Math.round(w*ratio),height=Math.round(h*ratio);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
  }
  function resize(){
    if(near&&stage.style.opacity!=='0'&&!dialog.open)sizeLayer()
    sync()
  }
  const changes=new MutationObserver(sync);
  for(const [el,key] of [[page,'data-scene'],[stage,'style'],[dialog,'open'],[document.documentElement,'class']])
    changes.observe(el,{attributeFilter:[key]});
  new IntersectionObserver(([entry])=>{near=entry.isIntersecting;sync()}).observe(layer);
  new ResizeObserver(resize).observe(layer);
  document.addEventListener('visibilitychange',sync);
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();ready=false;canvas.hidden=true;sync()});
  canvas.addEventListener('webglcontextrestored',()=>{ready=init();current='';canvas.hidden=!ready;resize()});
  canvas.width=canvas.height=1;canvas.hidden=true;
  resize();
})();
