/** Shaders for the stage. `wave` must match waveAt in src/lib/ring/figure.ts. */
const WAVE = `
struct Fig { float folds; vec4 p; }; // p = k1, k2, mix, turn
// Height in x, slope in yz.
vec3 wave(Fig f, vec2 q) {
  vec3 s = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    if (float(i) >= f.folds) break;
    float t = 3.14159265 * float(i) / f.folds;
    vec2 d = vec2(cos(t), sin(t));
    float a = f.p.x * dot(q, d);
    s += vec3(cos(a), -sin(a) * f.p.x * d);
    d = vec2(cos(t + f.p.w), sin(t + f.p.w));
    a = f.p.y * dot(q, d);
    s += f.p.z * vec3(cos(a), -sin(a) * f.p.y * d);
  }
  return s / f.folds;
}
uniform float uFoldsA, uFoldsB, uMorph, uBend;
uniform vec4 uFigA, uFigB;
vec3 plate(vec2 q) {
  vec4 bend = vec4(uBend, uBend, 1.0, 1.0);
  return mix(wave(Fig(uFoldsA, uFigA * bend), q), wave(Fig(uFoldsB, uFigB * bend), q), uMorph);
}
`

/** Moves the sand. Runs on the graphics chip once a frame and writes back where each grain went. */
export const MOVE = `#version 300 es
precision highp float;
in vec4 aGrain; // place, speed
in vec2 aHome;  // where it sits when the sand spells something
in vec2 aRand;
out vec4 vGrain;
uniform float uDt, uTime, uShake, uKick, uText, uBurst, uPile;
uniform vec3 uFinger; // place, strength
${WAVE}
float rnd(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec2 p = aGrain.xy, v = aGrain.zw;
  vec2 seed = aRand * 917.0 + fract(uTime * 0.731) * 311.0;
  float a = rnd(seed) * 6.2831853, m = rnd(seed + 7.7);
  vec2 dir = vec2(cos(a), sin(a));
  float r = length(p);
  vec2 out2 = p / max(r, 0.001);

  if (aRand.x < uText) {
    vec2 to = aHome - p;
    v += to * 46.0 * uDt;
    v *= exp(-7.5 * uDt);
    v += dir * m * uShake * 0.35 * uDt;
    v += (out2 * 0.6 + dir) * uKick * 0.09 * m;
  } else {
    vec3 w = plate(p);
    vec2 pull = -w.x * w.yz;
    float len = length(pull);
    v += pull / max(len, 0.0001) * min(len * 1.7, 7.0) * uDt;
    v *= exp(-7.0 * uDt);
    // The plate throws sand hardest where it moves most, and hardly at all on the still lines.
    v += dir * abs(w.x) * m * (uShake * 7.0 * uDt + uKick * 0.62);
    // Grains pile up on each other, so a line is a ridge and not a thread.
    v += dir * m * (0.55 + aRand.y) * 1.9 * uDt * uPile;
    if (r > 1.0) v -= out2 * (r - 1.0) * 60.0 * uDt;
    // A few grains are always dropped back anywhere, so the lines never clump.
    if (rnd(seed + 3.1) < 0.35 * uDt) {
      float rr = sqrt(rnd(seed + 5.3)), t = rnd(seed + 9.9) * 6.2831853;
      p = rr * vec2(cos(t), sin(t)); v = vec2(0.0);
    }
  }
  v += (out2 * (0.4 + m) + dir * 0.8) * uBurst * (0.4 + aRand.y);

  vec2 f = p - uFinger.xy;
  float fd = length(f);
  float near = exp(-fd * fd * 26.0) * uFinger.z;
  v += (f / max(fd, 0.02) * 9.0 + vec2(-f.y, f.x) * 34.0) * near * uDt;

  vGrain = vec4(p + v * uDt, v);
}`

export const NOTHING = `#version 300 es
precision mediump float;
void main() {}`

export const GRAIN_VERT = `#version 300 es
precision highp float;
in vec4 aGrain;
in vec2 aRand;
uniform vec2 uView, uCentre; // css pixels
uniform float uRadius, uTilt, uDpr, uLift, uPhase, uKickAge, uText, uSize, uHouse, uDim;
uniform vec3 uLight;
out vec4 vColour;
${WAVE}
void main() {
  vec2 p = aGrain.xy;
  float r = length(p);
  float text = step(aRand.x, uText);
  float ring = exp(-pow((r - uKickAge * 2.1) * 7.0, 2.0)) * exp(-uKickAge * 3.2);
  float h = plate(p).x * sin(uPhase) * uLift * (1.0 - text) + ring * (0.12 - 0.07 * text);
  float c = cos(uTilt), s = sin(uTilt);
  vec3 w = vec3(p.x, p.y * c + h * s, p.y * s - h * c);
  float persp = 1.0 / (1.0 + w.z * 0.42);
  vec2 px = uCentre + vec2(w.x, -w.y) * uRadius * persp;
  px += p * vec2(1.0, -1.0) * ring * 0.16 * uRadius;
  gl_Position = vec4(px / uView * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
  gl_PointSize = max(1.0, uSize * uDpr * persp * (0.75 + aRand.y * 0.6 + ring * 0.8));

  vec3 bone = vec3(0.93, 0.87, 0.76);
  float heat = clamp(ring * 1.3 + length(aGrain.zw) * 0.35, 0.0, 1.0);
  vec3 sand = mix(uLight * 1.05 + 0.03, mix(vec3(1.0, 0.80, 0.48), bone, heat), clamp(heat * 0.85 + step(0.84, aRand.y) * 0.75, 0.0, 1.0));
  vec3 lit = mix(sand, bone, text);
  // With the house lights up the room is paper and the sand prints dark on it.
  vec3 ink = mix(vec3(0.43, 0.08, 0.09), vec3(0.11, 0.06, 0.05), text);
  float edge = 1.0 - smoothstep(1.02, 1.35, r);
  vColour = vec4(mix(lit, ink, uHouse), mix(mix(0.78, 0.96, text), 0.9, uHouse) * edge * uDim);
}`

export const GRAIN_FRAG = `#version 300 es
precision mediump float;
in vec4 vColour;
out vec4 o;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float a = vColour.a * smoothstep(0.5, 0.32, length(d));
  o = vec4(vColour.rgb * a, a);
}`

/** The bulbs round the rim: one pair for each of the bar's sixteen steps, chasing the beat. */
export const BULB_VERT = `#version 300 es
precision highp float;
in float aIndex;
uniform vec2 uView, uCentre;
uniform float uRadius, uTilt, uDpr, uStep, uOn, uHouse, uDim, uKickAge;
uniform vec3 uLight;
out vec4 vColour;
void main() {
  float t = 1.5707963 - (aIndex + 0.5) / 64.0 * 6.2831853;
  vec2 p = vec2(cos(t), sin(t)) * (1.07 + 0.035 * exp(-pow((1.07 - uKickAge * 2.1) * 7.0, 2.0)));
  float c = cos(uTilt), s = sin(uTilt);
  float persp = 1.0 / (1.0 + p.y * s * 0.42);
  vec2 px = uCentre + vec2(p.x, -p.y * c) * uRadius * persp;
  gl_Position = vec4(px / uView * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
  float behind = mod(uStep - floor(aIndex / 4.0) + 16.0, 16.0);
  float hot = uOn * exp(-behind * 0.75);
  float beat = step(mod(aIndex, 16.0), 0.5);
  gl_PointSize = uDpr * persp * (7.0 + beat * 4.0 + hot * 15.0);
  vec3 col = mix(vec3(0.95, 0.70, 0.38) * 0.85, vec3(1.0, 0.93, 0.78), hot);
  vColour = vec4(mix(col, vec3(0.43, 0.08, 0.09), uHouse), (0.62 + 0.38 * hot) * uDim);
}`

export const BULB_FRAG = `#version 300 es
precision mediump float;
in vec4 vColour;
out vec4 o;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = vColour.a * (smoothstep(0.5, 0.3, d) + 0.5 * pow(max(0.0, 1.0 - d), 2.0));
  o = vec4(vColour.rgb * a, a);
}`

export const ROOM_VERT = `#version 300 es
in vec2 aCorner;
out vec2 vUv;
void main() { vUv = aCorner * 0.5 + 0.5; gl_Position = vec4(aCorner, 0.0, 1.0); }`

/** Smoke and light beams behind the sand. Beats change its brightness gently: never a strobe. */
export const ROOM_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform vec2 uView, uCentre;
uniform float uRadius, uTime, uOpen, uPulse, uSweep, uHouse, uDim;
uniform vec3 uLight;
float rnd(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rnd(i), rnd(i + vec2(1, 0)), f.x), mix(rnd(i + vec2(0, 1)), rnd(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec2 px = vec2(vUv.x, 1.0 - vUv.y) * uView;
  float unit = min(uView.x, uView.y);
  vec2 q = (px - uCentre) / uRadius;
  float smoke = noise(px / unit * 2.6 + vec2(uTime * 0.05, -uTime * 0.03)) * 0.6 + noise(px / unit * 6.0 - uTime * 0.06) * 0.4;
  float glow = exp(-dot(q, q) * 0.9);
  float beams = 0.0;
  for (int i = 0; i < 6; i++) {
    float f = float(i);
    vec2 from = vec2(uView.x * (f + 0.5) / 6.0, -unit * 0.12);
    float ang = sin(uSweep * (0.55 + 0.11 * f) + f * 1.9) * 0.55;
    vec2 d = px - from;
    vec2 dir = vec2(sin(ang), cos(ang));
    float along = dot(d, dir), off = abs(d.x * dir.y - d.y * dir.x);
    float w = unit * 0.012 + along * 0.055;
    beams += exp(-pow(off / w, 2.0)) * exp(-along / (uView.y * 0.62)) * step(0.0, along);
  }
  vec3 ink = vec3(0.045, 0.030, 0.031);
  vec3 dark = ink + uLight * (glow * (0.10 + 0.26 * uOpen * uOpen + 0.06 * uPulse) * (0.55 + 0.75 * smoke));
  dark += uLight * beams * (0.35 + 0.65 * smoke) * (0.12 + 0.62 * uOpen * uOpen) * (0.8 + 0.2 * uPulse);
  dark = mix(ink, dark, 0.35 + 0.65 * uDim);
  vec3 paper = vec3(0.80, 0.735, 0.61) - 0.10 * smoothstep(0.3, 1.3, length(vUv - 0.5) * 1.6) + (smoke - 0.5) * 0.045;
  vec3 col = mix(dark, paper, uHouse) + (rnd(px + fract(uTime)) - 0.5) / 128.0;
  o = vec4(col, 1.0);
}`
