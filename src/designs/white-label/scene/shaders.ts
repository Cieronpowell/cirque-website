import { INNER } from './path'
import { LOOP } from '../tune'

/** Grooves next to each other are this many beats apart, so their kicks line up without being copies. */
export const TURN_BEATS = LOOP * 11 + 4
/** Most words that can be on the record at once. */
export const SLOTS = 5

const shared = /* glsl */ `
#define SLOTS ${SLOTS}
uniform float uBeat, uNeedle, uTime, uFog, uKick, uSnare, uHaze, uBumps, uLamp, uFront, uBurn, uFollow;
uniform sampler2D uCut, uWords;
/** Per word: distance along the record, half width, half height, how far risen. */
uniform vec4 uWord[SLOTS];
/** Per word: its row on the sheet, and one row's share of it. */
uniform vec2 uRow[SLOTS];
const float TAU = 6.2831853;

vec4 cutAt(float beat) { return texture2D(uCut, vec2(beat / ${LOOP}.0, 0.5)); }

float wordsAt(float across, float along) {
  float m = 0.0;
  for (int i = 0; i < SLOTS; i++) {
    vec4 w = uWord[i];
    vec2 p = vec2(across / w.y, (along - w.x) / w.z) * 0.5 + 0.5;
    if (w.w > 0.001 && p.x > 0.0 && p.x < 1.0 && p.y > 0.0 && p.y < 1.0)
      m = max(m, w.w * texture2D(uWords, vec2(p.x, 1.0 - (uRow[i].x + 1.0 - p.y) * uRow[i].y)).r);
  }
  return m;
}

vec3 haze(vec3 dir) {
  float low = exp(-abs(dir.y) * 5.0);
  vec3 c = mix(vec3(0.012, 0.006, 0.008), vec3(0.085, 0.008, 0.011) * (0.7 + 0.8 * uKick), low);
  return c * uHaze * uLamp;
}
`

export const vinylVertex = /* glsl */ `
${shared}
uniform float uBack, uSpan, uBunch, uDetail;
varying vec3 vWorld;
varying float vU, vBeat, vTilt, vAlong, vNear;

/** How far a wall leans over at this beat: long swings for bass, tight ones for drums. */
float lean(float beat, float fine) {
  vec4 c = cutAt(beat);
  return uBumps * c.a * 0.13 * sin(beat * TAU * 2.0) + fine * (c.g * 0.1 * sin(beat * TAU * 4.0) + c.b * 0.045 * sin(beat * TAU * 7.0));
}

void main() {
  float groove = position.x, side = position.y, t = position.z;
  // The land ends on the next groove's lip, so it has to move with that groove, not this one.
  if (side > 0.5) {
    groove += 1.0;
    side = -0.36;
  }
  float angle = -uBack + uSpan * pow(t, uBunch);
  float base = float(${INNER}) + 0.5 + groove;
  float along = angle * uNeedle;
  // Wobbles too small for the spacing of the points would only flicker.
  float fine = uDetail * (1.0 - smoothstep(10.0, 34.0, abs(along)));
  float beat = uBeat + angle * ${(TURN_BEATS / (Math.PI * 2)).toFixed(5)} + mod(groove * 4.0, ${LOOP}.0);
  vec4 c = cutAt(beat);
  float shift = lean(beat, fine);
  float wide = 1.0 + 0.2 * c.r * uBumps;
  float r = base + side * wide + shift;
  float deep = abs(side) < 0.1 ? (-0.74 - 0.2 * c.r) * max(0.1, uBumps) : 0.0;
  float m = wordsAt(r - uNeedle, along);
  vec3 p = vec3(r * cos(angle), deep * (1.0 - 0.5 * m) + m * 3.6, -r * sin(angle));
  vTilt = (lean(beat + 0.03, fine) - shift) / (0.03 * 4.2);
  vWorld = p;
  vU = groove + side;
  vBeat = beat;
  vAlong = along;
  vNear = angle;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`

export const vinylFragment = /* glsl */ `
${shared}
varying vec3 vWorld;
varying float vU, vBeat, vTilt, vAlong, vNear;
uniform vec3 uTint, uTip;
uniform float uTipGlow, uPrint;

vec3 room(vec3 r) {
  vec3 c = vec3(0.0);
  // A ring of bulbs round the room, smeared by the vinyl.
  float a = atan(r.z, r.x);
  float bulbs = pow(0.5 + 0.5 * cos(a * 24.0), 6.0);
  c += vec3(1.0, 0.62, 0.3) * bulbs * exp(-pow((r.y - 0.2) * 9.0, 2.0)) * (0.25 + 0.85 * uBumps);
  c += vec3(1.0, 0.16, 0.12) * pow(max(0.0, dot(r, normalize(vec3(-0.7, 0.45, -0.6)))), 10.0) * 1.5;
  c += vec3(1.0, 0.7, 0.46) * pow(max(0.0, dot(r, normalize(vec3(0.35, 0.7, -0.62)))), 40.0) * (2.4 + 3.0 * uSnare);
  return c * uLamp + haze(r);
}

/** How white the record has turned here: it spreads out from the needle when the big night lands. */
float whiteAt() {
  float d = length(vec2(length(vWorld.xz) - uNeedle, vAlong));
  return uFront < 1.0 ? 0.0 : 1.0 - smoothstep(uFront * 0.92 - 4.0, uFront, d);
}

vec3 lit(vec3 n, vec3 v, float thin, float pulse, float white) {
  float facing = max(0.0, dot(n, v));
  float gloss = 0.09 + 0.91 * pow(1.0 - facing, 5.0);
  vec3 c = room(reflect(-v, n)) * gloss * 2.8;
  // Red vinyl, lit from below: brightest where it's thinnest.
  c += uTint * thin * thin * (0.13 + 0.62 * pulse) * (0.4 + 0.6 * facing) * uLamp * (1.0 - white);
  // White vinyl doesn't let light through. It just catches it.
  float day = 0.25 + 0.75 * max(0.0, dot(n, normalize(vec3(0.45, 0.6, -0.5))));
  c += white * uLamp * vec3(0.86, 0.72, 0.55) * day * (0.5 + 0.4 * pulse) * (0.4 + 0.6 * thin);
  vec3 toTip = uTip - vWorld;
  float d2 = dot(toTip, toTip);
  c += uTipGlow * vec3(1.0, 0.27, 0.1) * max(0.0, dot(n, normalize(toTip)) * 0.7 + 0.3) / (1.0 + d2 * 3.4);
  return c;
}

void main() {
  vec3 v = normalize(cameraPosition - vWorld);
  vec3 outward = normalize(vec3(vWorld.x, 0.0, vWorld.z));
  vec3 along = vec3(outward.z, 0.0, -outward.x);
  float f = fract(vU + 0.5) - 0.5;
  vec4 c = cutAt(vBeat);
  // Spun fast, the drums would sweep past as flashes, so the glow evens out.
  float pulse = mix(0.3, c.r * 1.5 + c.g * 0.5, uFollow);

  float px = fwidth(vU);
  float blur = max(smoothstep(0.35, 1.1, px), 1.0 - uBumps);
  float edge = max(px, 0.015);
  float wall = 1.0 - smoothstep(0.36 - edge, 0.36 + edge, abs(f));
  vec3 up = vec3(0.0, 1.0, 0.0);
  // From far off the bumps blur away and the rings show instead, with a smooth gap between tracks.
  pulse *= mix(1.0, 0.25 * uBumps, blur);
  float ring = fract(sin(floor(vU + 0.5) * 78.233) * 43758.5);
  float gap = 1.0 - smoothstep(0.8, 1.6, abs(mod(vU + 21.0, 41.0) - 20.5));
  vec3 lean = along * vTilt * 0.8 * (1.0 - blur);
  vec3 inWall = normalize(outward * 0.9 + up * 0.42 + lean);
  vec3 outWall = normalize(-outward * 0.9 + up * 0.42 - lean);
  float depth = 1.0 - abs(f) / 0.36;

  // Fine lines left by the cutter, only worth drawing up close.
  float tool = 0.07 * sin(depth * 95.0) * (1.0 - smoothstep(0.0015, 0.007, px));
  inWall = normalize(inWall + up * tool);
  outWall = normalize(outWall + up * tool);

  float white = whiteAt();
  vec3 land = lit(up, v, mix(0.1, 1.0, white), pulse * 0.4, white);
  vec3 col;
  if (blur < 0.999) {
    vec3 side = lit(f < 0.0 ? inWall : outWall, v, 0.25 + 0.95 * clamp(depth, 0.0, 1.0) * (1.0 - 1.2 * white) + 0.6 * white, pulse, white);
    // A bright line along the lip, where the light catches.
    float lip = smoothstep(0.06, 0.0, abs(abs(f) - 0.37)) * (1.0 - blur);
    col = mix(land, side, wall) + lip * vec3(0.75, 0.2, 0.14) * (0.22 + pulse * 0.7) * uLamp * (1.0 - white);
  }
  // Too far away to see each groove: use the average of its walls, which gives a record its shine.
  vec3 all = (lit(inWall, v, 0.6, pulse, white) + lit(outWall, v, 0.6, pulse, white)) * 0.36 + land * 0.28;
  all = mix(all * (0.5 + 1.0 * ring), land * 1.6 + uTint * 0.03, gap);
  col = mix(col, all, blur);

  float m = wordsAt(length(vWorld.xz) - uNeedle, vAlong);
  if (m > 0.001) {
    float ridge = mix(1.0 - 0.8 * wall * (0.35 + 0.65 * clamp(depth, 0.0, 1.0)), 0.55, blur * 0.7);
    float glint = 0.72 + 0.5 * mix(0.2, c.r, uFollow) + 0.35 * pow(0.5 + 0.5 * sin(vAlong * 0.06 - uTime * 1.3 + vU * 0.05), 4.0);
    vec3 ink = mix(vec3(1.0, 0.88, 0.7) * 0.95, vec3(0.5, 0.012, 0.016) * 0.95, white);
    col = mix(col, ink * ridge * glint * uLamp, smoothstep(0.12, 0.6, m) * uPrint);
  }

  // The front of it burns as it goes.
  float rim = (length(vec2(length(vWorld.xz) - uNeedle, vAlong)) - uFront) / (3.0 + uFront * 0.04);
  col += vec3(1.0, 0.32, 0.12) * 2.4 * exp(-rim * rim) * uBurn * (1.0 - smoothstep(120.0, 420.0, uFront));

  float d = length(cameraPosition - vWorld) * uFog;
  col = mix(haze(-v), col, exp(-d * d));
  // The two ends of the strip meet in the dark behind the camera.
  gl_FragColor = vec4(col, 1.0);
}
`

export const labelVertex = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`
export const labelFragment = /* glsl */ `
${shared}
varying vec2 vUv;
varying vec3 vWorld;
uniform sampler2D uMap;
uniform vec3 uTint;
void main() {
  vec3 print = texture2D(uMap, vUv).rgb;
  float r = length(vWorld.xz);
  vec3 v = normalize(cameraPosition - vWorld);
  float paper = 1.0 - smoothstep(99.5, 100.5, r);
  vec3 light = vec3(1.0, 0.86, 0.7) * (0.3 + 0.4 * smoothstep(150.0, -60.0, vWorld.z + vWorld.x * 0.4)) + vec3(0.5, 0.05, 0.05) * uKick * 0.3;
  vec3 h = normalize(v + normalize(vec3(0.35, 0.7, -0.62)));
  float shine = pow(max(0.0, h.y), 40.0);
  vec3 col = print * light * mix(1.3, 1.0, paper) + shine * mix(vec3(0.9, 0.5, 0.35), vec3(0.1), paper);
  col += (1.0 - paper) * uTint * 0.16;
  // A pressed edge, and the shallow ridge round the middle.
  col *= 1.0 - 0.55 * smoothstep(1.6, 0.0, abs(r - 100.5));
  float d = length(cameraPosition - vWorld) * uFog;
  col = mix(haze(-v), col, exp(-d * d));
  gl_FragColor = vec4(col, 1.0);
}
`

/** The metal turntable under the record, with the row of dots that DJs set the speed by. */
export const platterFragment = /* glsl */ `
${shared}
varying vec3 vWorld;
varying vec2 vUv;
uniform float uSpin;
void main() {
  float r = length(vWorld.xz), a = atan(vWorld.z, vWorld.x) + uSpin;
  vec3 v = normalize(cameraPosition - vWorld);
  float rim = smoothstep(278.0, 279.0, r) * (1.0 - smoothstep(303.0, 304.0, r));
  vec3 col = vec3(0.05, 0.035, 0.035) + rim * vec3(0.16, 0.12, 0.11);
  vec2 cell = vec2((fract(a / TAU * 150.0) - 0.5) * TAU * 291.0 / 150.0, r - 291.0);
  float dots = 1.0 - smoothstep(3.2, 4.2, length(cell));
  col += dots * vec3(1.0, 0.7, 0.42) * (0.7 + 1.6 * uKick);
  col += pow(max(0.0, dot(reflect(-v, vec3(0.0, 1.0, 0.0)), normalize(vec3(0.35, 0.7, -0.62)))), 14.0) * vec3(0.4, 0.2, 0.15);
  float d = length(cameraPosition - vWorld) * uFog;
  col = mix(haze(-v), col, exp(-d * d));
  col = mix(col, haze(-v), smoothstep(420.0, 900.0, r)) * mix(0.15, 1.0, uLamp);
  gl_FragColor = vec4(col, 1.0);
}
`

export const skyVertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
  gl_Position = p.xyww;
}
`
export const skyFragment = /* glsl */ `
${shared}
varying vec3 vDir;
void main() {
  vec3 dir = normalize(vDir);
  vec3 c = haze(dir);
  // Out-of-focus bulbs hung round the room.
  for (int row = 0; row < 3; row++) {
    float fr = float(row);
    float n = 26.0 + fr * 7.0;
    float a = atan(dir.z, dir.x) / TAU * n + fr * 0.37;
    float id = floor(a);
    float sag = 0.05 * sin(id * 1.7 + fr);
    vec2 p = vec2((fract(a) - 0.5) / n * TAU * sqrt(1.0 - dir.y * dir.y), dir.y - (0.13 + fr * 0.13 + sag));
    float size = 0.03 + 0.018 * fract(sin(id * 91.7 + fr * 3.1) * 437.5);
    float disc = 1.0 - smoothstep(size * 0.82, size, length(p));
    float ring = smoothstep(size * 0.55, size * 0.9, length(p));
    float on = 0.35 + 0.65 * fract(sin(id * 12.9 + fr * 78.2) * 4375.5);
    vec3 tone = mix(vec3(0.75, 0.08, 0.06), vec3(1.0, 0.55, 0.25), step(0.45, fract(id * 0.37 + fr * 0.2)));
    c += tone * disc * (0.5 + 0.5 * ring) * on * (0.2 + 0.28 * uKick) * uLamp;
  }
  gl_FragColor = vec4(c, 1.0);
}
`

export const sparkVertex = /* glsl */ `
uniform float uTime, uSize, uRate, uLit;
uniform vec3 uTip;
varying float vLife;
void main() {
  // Each fleck repeats its own short flight, offset from the others.
  float life = fract(uTime * (0.7 + position.x * 0.9) + position.y);
  float turn = position.z * 6.2831 + floor(uTime * (0.7 + position.x * 0.9) + position.y) * 2.4;
  vec3 go = vec3(cos(turn) * 0.9, 1.0 + position.x * 1.7, 0.7 + sin(turn) * 0.7);
  vec3 p = uTip + go * life * 1.5 * uRate - vec3(0.0, 2.6, 0.0) * life * life * uRate;
  vLife = (1.0 - life) * uLit;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * (0.4 + position.x) * (1.0 - life * 0.6) / -mv.z;
}
`
export const sparkFragment = /* glsl */ `
varying float vLife;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(vec3(1.0, 0.6, 0.3) * 2.2 * vLife * exp(-d * d * 4.0), 1.0);
}
`

/** The arm and needle: dark metal that catches the room's lights. */
export const metalVertex = /* glsl */ `
varying vec3 vWorld, vNormal;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`
export const metalFragment = /* glsl */ `
${shared}
varying vec3 vWorld, vNormal;
uniform vec3 uColor, uTip;
uniform float uGlass, uTipGlow;
void main() {
  vec3 n = normalize(vNormal), v = normalize(cameraPosition - vWorld);
  if (dot(n, v) < 0.0) n = -n;
  vec3 r = reflect(-v, n);
  float rim = pow(1.0 - max(0.0, dot(n, v)), 3.0);
  vec3 c = uColor * (0.1 + 0.9 * uLamp) * (0.25 + 0.5 * max(0.0, dot(n, normalize(vec3(0.35, 0.7, -0.2)))));
  c += vec3(1.0, 0.8, 0.6) * pow(max(0.0, dot(r, normalize(vec3(0.35, 0.7, -0.62)))), 24.0) * 1.4 * uLamp;
  c += vec3(1.0, 0.12, 0.08) * (rim * 0.4 + pow(max(0.0, dot(r, normalize(vec3(-0.8, 0.1, 0.3)))), 8.0) * 0.6) * uLamp;
  vec3 toTip = uTip - vWorld;
  c += uTipGlow * vec3(1.0, 0.3, 0.14) * 0.45 * (0.3 + max(0.0, dot(n, normalize(toTip)))) / (1.0 + dot(toTip, toTip) * 0.5);
  // The diamond bends the light inside it into facets.
  vec3 q = refract(-v, n, 0.55);
  float facet = pow(0.5 + 0.5 * sin(q.x * 19.0 + q.y * 27.0 + q.z * 13.0), 3.0);
  c += uGlass * (vec3(1.0, 0.8, 0.62) * facet * (0.7 + uTipGlow * 0.5) + vec3(1.0, 0.3, 0.2) * rim);
  float d = length(cameraPosition - vWorld) * uFog * 0.7;
  gl_FragColor = vec4(mix(haze(-v), c, exp(-d * d)), 1.0);
}
`

export const screenVertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`
export const blurFragment = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uFrom;
uniform vec2 uStep;
uniform float uCutoff;
void main() {
  vec3 c = vec3(0.0);
  float total = 0.0;
  for (int i = -4; i <= 4; i++) {
    float w = exp(-float(i * i) / 8.0);
    vec3 s = min(texture2D(uFrom, vUv + uStep * float(i)).rgb, vec3(6.0));
    c += w * max(vec3(0.0), s - uCutoff);
    total += w;
  }
  gl_FragColor = vec4(c / total, 1.0);
}
`
export const finishFragment = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uFrom, uGlow, uGlowWide;
uniform float uRush, uFlash, uTime;
void main() {
  vec2 out_ = vUv - 0.5;
  // Speed streaks out from the middle, and the colours come apart.
  vec3 c = vec3(0.0);
  float split = 0.0022 + 0.012 * uRush;
  for (int i = 0; i < 6; i++) {
    float k = 1.0 - uRush * 0.16 * (float(i) + 0.5 * fract(sin(dot(vUv, vec2(12.9, 78.2)) + uTime) * 43758.5)) / 6.0;
    c.r += texture2D(uFrom, 0.5 + out_ * (k + split * dot(out_, out_) * 4.0)).r;
    c.g += texture2D(uFrom, 0.5 + out_ * k).g;
    c.b += texture2D(uFrom, 0.5 + out_ * (k - split * dot(out_, out_) * 4.0)).b;
    if (uRush < 0.01) { c *= 6.0; break; }
  }
  c /= 6.0;
  c += texture2D(uGlow, vUv).rgb * 0.5 + texture2D(uGlowWide, vUv).rgb * 0.55;
  c += vec3(1.0, 0.8, 0.6) * uFlash;
  c *= 0.82;
  c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
  gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(1.0 / 1.85)), 1.0);
}
`

/** Photos lying on the record as sleeves. */
export const sleeveFragment = /* glsl */ `
${shared}
varying vec2 vUv;
varying vec3 vWorld;
uniform sampler2D uMap;
void main() {
  vec3 v = normalize(cameraPosition - vWorld);
  vec3 col = pow(texture2D(uMap, vUv).rgb, vec3(1.6)) * vec3(1.0, 0.88, 0.76) * (0.62 + 0.3 * uKick);
  // The plastic over it catches the lamp as it comes round.
  col += vec3(1.0, 0.8, 0.6) * 0.14 * pow(0.5 + 0.5 * sin((vWorld.x * 0.8 + vWorld.z) * 0.022 + 1.0), 12.0);
  float d = length(cameraPosition - vWorld) * uFog;
  gl_FragColor = vec4(mix(haze(-v), col, exp(-d * d)), 1.0);
}
`
