import { MAX_FIRES, ROUGHNESS } from '@/lib/bill/fire'

export const VERTEX = `#version 300 es
in vec2 corner;
out vec2 uv;
void main() {
  uv = vec2(corner.x, 1.0 - corner.y);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`

/** Same sum as fieldAt in lib/bill/fire.ts, drawn small and then read many times by the main pass. */
export const FIELD = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D noise;
uniform vec2 size;
uniform float scroll;
uniform vec3 fires[${MAX_FIRES}];
void main() {
  vec2 p = uv * size;
  float n = texture(noise, p * 0.55).r - 0.5;
  float d = scroll > 0.0 ? size.y - p.y - scroll * (size.y + ${(ROUGHNESS * 1.6).toFixed(4)}) + ${(ROUGHNESS * 0.6).toFixed(4)} : 9.0;
  float rough = scroll * 6.0;
  for (int i = 0; i < ${MAX_FIRES}; i++) {
    if (fires[i].z > 0.0) d = min(d, distance(p, fires[i].xy) - fires[i].z);
    rough = max(rough, fires[i].z * 4.0);
  }
  d += n * ${ROUGHNESS.toFixed(4)} * min(rough, 1.0);
  color = vec4(clamp(d * 0.5 + 0.5, 0.0, 1.0), 0.0, 0.0, 1.0);
}`

export const WALL = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform sampler2D noise, field, printA, printB, dripA, dripB;
uniform int actA, actB;
uniform vec2 size;
uniform float time, ageA, ageB, burning, fade, calm;
uniform vec3 pointer;

const vec3 INK = vec3(0.051, 0.035, 0.035);
const vec3 BONE = vec3(0.92, 0.87, 0.77);
const vec3 RED = vec3(0.68, 0.10, 0.115);
const vec3 EMBER = vec3(0.93, 0.20, 0.17);
const vec3 BULB = vec3(1.0, 0.80, 0.46);

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p) { return texture(noise, p).r; }

/* THE CURTAIN: the print is dyed into heavy velvet that never quite hangs still. */
vec3 curtain(sampler2D print, vec2 q, float age) {
  float w = size.x;
  float folds = w > 1.0 ? 15.0 : 8.5;
  float sway = sin(time * 0.55 + q.y * 1.7) * 0.10 + sin(time * 0.31 + q.x * 2.0) * 0.12;
  float ph = q.x / w * folds * 6.2832 + n2(vec2(q.x * 0.35, 0.3)) * 7.0 + sway * (0.4 + q.y / size.y) * 3.0 + n2(vec2(q.x * 0.2, q.y * 0.12 + time * 0.012)) * 3.0;
  float fold = 0.5 + 0.5 * sin(ph);
  float slope = cos(ph);
  vec2 s = q + vec2(slope * 0.012, (fold - 0.5) * 0.018);
  vec3 ink = texture(print, s / size).rgb;
  float light = 0.10 + 0.90 * pow(fold, 1.7);
  float sheen = pow(1.0 - abs(slope), 6.0) * fold;
  /* Two follow spots wander over the cloth. */
  vec2 a = vec2(w * (0.5 + 0.34 * sin(time * 0.37)), size.y * (0.40 + 0.16 * cos(time * 0.29)));
  vec2 b = vec2(w * (0.5 - 0.38 * sin(time * 0.23 + 1.0)), size.y * (0.52 + 0.20 * sin(time * 0.33)));
  float spot = smoothstep(0.62, 0.30, distance(q, a)) + 0.8 * smoothstep(0.50, 0.22, distance(q, b));
  float lit = 0.55 + 0.66 * min(spot, 1.3);
  vec3 cloth = mix(vec3(0.10, 0.008, 0.014), vec3(0.62, 0.045, 0.065), light) + vec3(0.40, 0.07, 0.07) * sheen;
  cloth *= 0.92 + 0.16 * n2(q * vec2(9.0, 2.0));
  vec3 gold = mix(vec3(0.40, 0.17, 0.14), BONE * 1.12, light) + vec3(0.10, 0.07, 0.03) * sheen;
  float m = max(ink.r, ink.g);
  vec3 c = mix(cloth, gold, m);
  c = mix(c * lit, BONE, texture(print, q / size).b);
  return c * (1.0 - 0.45 * smoothstep(0.75, 1.0, q.y / size.y));
}

/* THE BALL: a mirror ball turns behind the name and throws its lights over everything. */
vec3 ball(sampler2D print, vec2 q, float age) {
  float w = size.x;
  vec2 c0 = vec2(w * 0.5, size.y * 0.47);
  float R = min(w, size.y) * (w > 1.0 ? 0.43 : 0.47);
  vec2 v = (q - c0) / R;
  float r = length(v);
  vec3 ink = texture(print, q / size).rgb;
  float m = max(ink.r, ink.g);
  float drop = max(textureLod(print, (q - vec2(0.016, 0.022)) / size, 2.0).r, textureLod(print, (q - vec2(0.016, 0.022)) / size, 2.0).g);

  /* Lights thrown on the wall: patches that wheel around the ball and spread as they fly out. */
  float ang = atan(v.y, v.x) + time * 0.10;
  float ring = log(max(r, 0.02)) * 3.4;
  vec2 g = vec2(ang * 3.5014, ring);
  g.x += floor(g.y) * 0.5;
  vec2 id = vec2(mod(floor(g.x), 22.0), floor(g.y));
  vec2 f = fract(g) - 0.5;
  float on = hash(id + 3.0);
  float patchy = smoothstep(0.34, 0.16, max(abs(f.x) * 1.15, abs(f.y))) * step(0.42, on) * (0.55 + 0.45 * sin(time * 1.1 + on * 40.0));
  /* Up close to the ball the patches are too small to read as light. */
  patchy *= smoothstep(0.55, 1.0, r);
  vec3 thrown = mix(EMBER, BONE, step(0.74, on)) * patchy;

  vec3 bg = mix(vec3(0.22, 0.022, 0.03), INK * 0.6, smoothstep(0.6, 2.1, r)) + thrown * 0.42;
  bg += vec3(0.55, 0.06, 0.06) * exp(-max(r - 1.0, 0.0) * 5.0) * 0.55;
  if (r < 1.0) {
    vec3 n = vec3(v, sqrt(1.0 - r * r));
    float lat = asin(clamp(n.y, -1.0, 1.0));
    float rows = 13.0;
    float row = floor(lat / 3.1416 * rows * 2.0);
    float latc = (row + 0.5) * 3.1416 / (rows * 2.0);
    float cols = max(4.0, floor(cos(latc) * rows * 4.0));
    float spin = time * 0.16;
    float lon = (atan(n.x, n.z) + spin) / 6.2832 * cols;
    float col = floor(lon);
    vec2 tile = vec2(fract(lon), fract(lat / 3.1416 * rows * 2.0));
    float lonc = (col + 0.5) / cols * 6.2832 - spin;
    vec3 fn = vec3(sin(lonc) * cos(latc), sin(latc), cos(lonc) * cos(latc));
    float h = hash(vec2(mod(col, cols), row));
    fn = normalize(fn + (vec3(h, fract(h * 7.3), fract(h * 13.7)) - 0.5) * 0.24);
    vec3 re = reflect(vec3(0.0, 0.0, -1.0), fn);
    float room = n2(re.xy * 0.35 + vec2(h * 0.08, time * 0.015));
    float l1 = pow(max(dot(re, normalize(vec3(-0.55, -0.75, 0.55))), 0.0), 9.0);
    float l2 = pow(max(dot(re, normalize(vec3(0.85, 0.15, 0.40))), 0.0), 7.0);
    float l3 = pow(max(dot(re, normalize(vec3(-0.6, 0.75, 0.2))), 0.0), 8.0);
    vec3 mirror = vec3(0.10, 0.03, 0.035) + mix(vec3(0.08, 0.01, 0.015), vec3(0.75, 0.13, 0.13), smoothstep(0.35, 0.75, room));
    mirror += BONE * l1 * 2.3 + EMBER * l2 * 1.9 + vec3(0.55, 0.08, 0.10) * l3 * 1.4;
    mirror += BONE * step(0.93, fract(h * 31.0 + time * 0.09)) * 0.9;
    vec2 edge = min(tile, 1.0 - tile);
    float grout = smoothstep(0.02, 0.12, min(edge.x, edge.y));
    bg = mirror * mix(0.10, 1.0, grout) * (0.30 + 0.75 * n.z);
  }
  bg *= 1.0 - 0.72 * drop;
  vec3 title = BONE * (0.98 + 0.30 * patchy);
  title = mix(title, EMBER * (0.98 + 0.5 * patchy), step(0.5, ink.g / max(m, 0.001)));
  vec3 c = mix(bg, title, m);
  return mix(c, BONE, ink.b);
}

/* WET INK: it was pasted up before it dried. The letters run, then the ink climbs back. */
vec3 melt(sampler2D print, sampler2D drip, vec2 q, float age) {
  float cycle = mod(age, 16.0);
  float run = calm > 0.5 ? 0.6 : smoothstep(0.2, 9.0, cycle) * (1.0 - smoothstep(12.5, 15.8, cycle));
  float sag = (n2(vec2(q.x * 0.9, 0.11 + age * 0.004)) - 0.35) * 0.07 * run;
  vec2 s = q - vec2(0.0, max(sag, 0.0));
  vec3 ink = texture(print, s / size).rgb;
  vec4 under = texture(drip, s / size);
  float away = under.r * size.y / 3.0;

  float lane = 0.0;
  float shine = 0.0;
  for (int k = 0; k < 2; k++) {
    float n = k == 0 ? 21.0 : 34.0;
    float cell = floor(q.x * n);
    float h = hash(vec2(cell, 7.0 + float(k)));
    float wide = (0.20 + 0.22 * fract(h * 9.1)) / n;
    float mid = (cell + 0.5 + (fract(h * 5.7) - 0.5) * 0.3) / n + sin(q.y * 9.0 + h * 20.0) * 0.0015;
    float len = run * (0.03 + 0.30 * pow(fract(h * 17.3), 1.8)) * step(0.30, h) * (0.8 + 0.2 * sin(age * 0.5 + h * 9.0));
    /* The date runs less, or it would drip over the line-up. */
    len *= 1.0 - 0.85 * step(0.5, under.g);
    float neck = wide * (0.62 + 0.9 * exp(-away * 45.0) + 0.38 * smoothstep(len - wide * 5.0, len - wide, away));
    float x = (q.x - mid) / neck;
    float tip = len - neck * (1.0 - sqrt(max(0.0, 1.0 - x * x)));
    float in_ = smoothstep(1.0, 0.86, abs(x)) * smoothstep(0.002, -0.002, away - tip);
    if (in_ > lane) { lane = in_; shine = smoothstep(0.26, 0.0, abs(x + 0.42)) * smoothstep(0.0, 0.03, away) * 0.55; }
  }
  float m = max(max(ink.r, ink.g), lane * step(away, 0.33));
  float red = max(ink.g, (1.0 - ink.r) * step(0.5, under.g));

  /* Wet: light catches the swell of each letter. */
  vec2 e = vec2(0.006, 0.0);
  #define BODY(p) dot(textureLod(print, (p) / size, 3.0).rg, vec2(1.0))
  vec2 grad = vec2(BODY(s + e.xy) - BODY(s - e.xy), BODY(s + e.yx) - BODY(s - e.yx));
  float gloss = pow(clamp(dot(normalize(vec3(-grad * 1.6, 0.8)), normalize(vec3(-0.45, -0.7, 0.55))), 0.0, 1.0), 14.0);
  float ripple = n2(q * vec2(0.8, 0.5) + vec2(0.0, -age * 0.01));
  vec3 paper = vec3(0.86, 0.79, 0.66) * (0.90 + 0.15 * n2(q * 0.7) + 0.05 * n2(q * 6.0));
  paper *= 1.0 - 0.28 * smoothstep(0.35, 0.9, distance(q / size, vec2(0.5)));
  float shade = textureLod(print, (s - vec2(0.008, 0.012)) / size, 2.0).r + textureLod(print, (s - vec2(0.008, 0.012)) / size, 2.0).g;
  paper *= 1.0 - 0.30 * shade;
  vec3 wet = mix(vec3(0.045, 0.028, 0.03), vec3(0.60, 0.05, 0.07), red);
  wet += (vec3(0.9, 0.82, 0.74) * (gloss * 0.75 + shine)) * (0.6 + 0.6 * smoothstep(0.4, 0.7, ripple));
  vec3 c = mix(paper, wet, clamp(m, 0.0, 1.0));
  float line = texture(print, q / size).b;
  vec2 dry = texture(print, q / size).rg;
  float clear = clamp(textureLod(print, q / size, 5.0).b * 5.0, 0.0, 1.0) * (1.0 - max(dry.r, dry.g));
  c = mix(c, paper, clear);
  return mix(c, vec3(0.10, 0.03, 0.03), line);
}

/* THE ECHO: the name keeps leaving the page towards you, again and again. */
vec3 echo(sampler2D print, vec2 q, float age) {
  vec2 c0 = size * vec2(0.5 + 0.10 * sin(time * 0.27), 0.46 + 0.07 * cos(time * 0.33));
  float flow = fract(time * 0.11) * 2.0;
  vec3 c = vec3(0.36, 0.03, 0.045);
  for (int k = 11; k >= 0; k--) {
    float depth = float(k) + flow;
    float zoom = 1.0 + depth * 0.052 + depth * depth * 0.004;
    float turn = sin(time * 0.4 - depth * 0.22) * 0.012 * depth;
    vec2 d = q - c0;
    d = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * d;
    vec2 at = (c0 + d / zoom) / size;
    vec3 ink = textureLod(print, at, 0.0).rgb;
    float m = max(ink.r, ink.g) * step(0.0, at.x) * step(at.x, 1.0) * step(0.0, at.y) * step(at.y, 1.0);
    float dim = exp(-depth * 0.10);
    vec3 tint = (k & 1) == 0 ? INK * 0.8 : mix(vec3(0.40, 0.03, 0.05), EMBER * 0.95, dim);
    c = mix(c, tint, m);
  }
  vec3 ink = texture(print, q / size).rgb;
  float edge = max(textureLod(print, (q - vec2(0.007)) / size, 1.0).r, textureLod(print, (q - vec2(0.007)) / size, 1.0).g);
  c = mix(c, INK * 0.7, edge * 0.8);
  c = mix(c, BONE, max(ink.r, ink.g));
  /* A dark band keeps the small print readable over the echoes. */
  float band = textureLod(print, q / size, 5.0).b;
  c = mix(c, INK, clamp(band * 4.0, 0.0, 0.85) * (1.0 - max(ink.r, ink.g)));
  return mix(c, BONE, ink.b);
}

/* THE BULBS: the last sheet is a wall of lamps. */
vec3 bulbs(sampler2D print, vec2 q, float age) {
  float n = 62.0;
  vec2 g = q * n;
  vec2 id = floor(g);
  vec2 f = fract(g) - 0.5;
  vec2 at = (id + 0.5) / n / size;
  float lit = smoothstep(0.35, 0.6, textureLod(print, at, 2.0).r);
  float h = hash(id);
  float wave = 0.80 + 0.20 * sin((id.x + id.y) * 0.22 - time * 2.2);
  float strike = calm > 0.5 ? 1.0 : smoothstep(h * 1.1, h * 1.1 + 0.12, age);
  float dead = step(0.985, h);
  float power = lit * wave * strike * (1.0 - dead);
  float r = length(f);
  float glass = smoothstep(0.42, 0.34, r);
  float core = smoothstep(0.34, 0.02, r);
  float halo = textureLod(print, q / size, 4.5).r * 0.30 + textureLod(print, q / size, 6.0).r * 0.45;
  vec3 c = vec3(0.075, 0.020, 0.022);
  c += vec3(0.62, 0.13, 0.05) * halo * (calm > 0.5 ? 1.0 : smoothstep(0.2, 1.3, age));
  vec3 off = vec3(0.13, 0.045, 0.045) + vec3(0.20, 0.12, 0.10) * smoothstep(0.13, 0.0, length(f - vec2(-0.12, -0.14)));
  vec3 lamp = mix(vec3(0.95, 0.42, 0.14), vec3(1.0, 0.93, 0.76), core) * (0.55 + 0.75 * power);
  c = mix(c, mix(off, lamp, clamp(power * 1.4, 0.0, 1.0)), glass);
  c += BULB * power * exp(-r * 4.5) * 0.35;
  float small = texture(print, q / size).b;
  float band = textureLod(print, q / size, 5.0).b;
  c = mix(c, INK, clamp(band * 5.0, 0.0, 0.95));
  return mix(c, BONE, small);
}

vec3 sheet(int act, sampler2D print, sampler2D drip, vec2 q, float age) {
  if (act == 0) return curtain(print, q, age);
  if (act == 1) return melt(print, drip, q, age);
  if (act == 2) return ball(print, q, age);
  if (act == 3) return echo(print, q, age);
  if (act == 4) return bulbs(print, q, age);
  return INK * 0.55;
}

/* The field was drawn into a texture, which stores its bottom row first. */
float edgeAt(vec2 p) { vec2 at = clamp(p / size, 0.0, 1.0); return (texture(field, vec2(at.x, 1.0 - at.y)).r - 0.5) * 2.0; }

void main() {
  vec2 p = uv * size;
  vec3 c;
  if (calm > 0.5) {
    c = sheet(actA, printA, dripA, p, ageA);
    if (fade > 0.0) c = mix(c, sheet(actB, printB, dripB, p, ageB), fade);
  } else if (burning < 0.5) {
    c = sheet(actA, printA, dripA, p, ageA);
  } else {
    float fine = n2(p * 2.3) - 0.5;
    float finer = n2(p * 7.0 + 0.3) - 0.5;
    float d = edgeAt(p) + fine * 0.035 + finer * 0.010;

    /* Flames: look down for the edge, drifting sideways as they climb. */
    float flame = 0.0;
    float jitter = (n2(p * 3.1 + vec2(0.0, time * 0.9)) - 0.5) * 2.2;
    for (int i = 0; i < 10; i++) {
      float up = max(0.0, float(i) + jitter) * 0.024;
      float lick = n2(vec2(p.x * 1.5, p.y * 0.75 + time * 0.62) + float(i) * 0.013);
      float side = (n2(vec2(p.x * 0.8 + 0.4, p.y * 0.6 + time * 0.40)) - 0.5) * up * 1.5;
      float near = edgeAt(p + vec2(side, up)) + (lick - 0.5) * 0.10;
      flame += exp(-abs(near) * 34.0) * (1.0 - float(i) / 10.5) * smoothstep(0.30, 0.72, lick + 0.16 - up * 0.9);
    }
    flame *= 0.52;

    vec2 haze = vec2(n2(p * 1.2 + vec2(0.0, time * 0.5)) - 0.5, 0.0) * 0.03 * clamp(flame * 1.5 + exp(-abs(d) * 9.0) * 0.5, 0.0, 1.0);
    float firelight = exp(-abs(d) * 5.5);
    if (d > 0.0) {
      /* Paper: it lifts and browns, then chars, then glows. */
      float curl = smoothstep(0.10, 0.0, d);
      c = sheet(actA, printA, dripA, p + haze + vec2(0.0, curl * curl * 0.030), ageA);
      c *= 1.0 + firelight * vec3(0.75, 0.22, 0.02) * (1.0 - 0.85 * dot(c, vec3(0.33)));
      float scorch = smoothstep(0.20, 0.045, d + fine * 0.07);
      c = mix(c, c * vec3(0.42, 0.20, 0.11), scorch);
      float charred = smoothstep(0.070, 0.026, d + finer * 0.03);
      c = mix(c, vec3(0.020, 0.012, 0.012), charred);
      float veins = smoothstep(0.60, 0.70, n2(p * 4.6 + vec2(time * 0.02, -time * 0.05))) * charred;
      c += EMBER * veins * 1.0;
    } else {
      /* The sheet behind, in the shadow of the one on top and lit by its edge. */
      c = sheet(actB, printB, dripB, p + haze, ageB);
      float open = smoothstep(0.0, 0.16, -d);
      c *= mix(0.30, 1.0, open);
      c += c * firelight * vec3(1.5, 0.50, 0.10) * (1.0 - 0.85 * dot(c, vec3(0.33)));
    }
    float glow = exp(-abs(d) * 85.0) * (0.75 + 0.7 * n2(p * 3.0 + time * 0.25));
    c += vec3(1.0, 0.42, 0.10) * glow * 1.5 + vec3(1.0, 0.80, 0.45) * pow(glow, 3.0);
    vec3 hot = vec3(1.0, 0.16, 0.05) * smoothstep(0.05, 0.55, flame) + vec3(0.9, 0.52, 0.10) * smoothstep(0.40, 1.0, flame) + vec3(0.5, 0.62, 0.45) * smoothstep(0.85, 1.7, flame);
    c = c * (1.0 - 0.35 * smoothstep(0.1, 0.8, flame)) + hot;
    c += vec3(0.42, 0.10, 0.02) * firelight * 0.32;
  }
  /* The pointer carries a warm light. */
  float near = distance(p, pointer.xy);
  c *= 1.0 + vec3(0.75, 0.46, 0.26) * pointer.z * exp(-near * near * 14.0) * (1.0 - 0.9 * clamp(dot(c, vec3(0.33)), 0.0, 1.0));
  color = vec4(c, 1.0);
}`

export const SPARK_VERTEX = `#version 300 es
in vec4 spark;
uniform vec2 size;
uniform float dot_;
out float heat;
void main() {
  heat = spark.w;
  gl_Position = vec4(spark.x / size.x * 2.0 - 1.0, 1.0 - spark.y / size.y * 2.0, 0.0, 1.0);
  gl_PointSize = spark.z * dot_;
}`

export const SPARK = `#version 300 es
precision highp float;
in float heat;
out vec4 color;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float a = (smoothstep(0.35, 0.0, r) + 0.35 * exp(-r * 3.5) * smoothstep(1.0, 0.6, r)) * min(heat * 1.6, 1.0);
  color = vec4(mix(vec3(0.95, 0.18, 0.04), vec3(1.0, 0.82, 0.5), heat) * a, a);
}`
