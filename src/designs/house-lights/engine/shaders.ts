import { ROOM } from './journey'
import { RIBS } from './formations'

const f = (n: number) => n.toFixed(4)

/** sRGB hex to the linear colour the shaders work in. */
export function lin(hex: string) {
  const c = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return `vec3(${c.map((v) => v.toFixed(5)).join(',')})`
}

const OXBLOOD = lin('#6e1418')
const CIRCUS = lin('#9e1b1f')
const BONE = lin('#e2d6bf')
const BULB = 'vec3(1.0,0.62,0.24)'

/** Noise, and the light every surface in the room shares: red wash, mirror ball spots, follow spot and fog. */
export const COMMON = /* glsl */ `
precision highp float;
uniform float uTime, uBall, uSpin, uWash, uStage, uSpotOn;
uniform vec3 uBallPos, uSpotPos, uSpotDir;
#define TAU 6.2831853
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), u = fract(p); u = u*u*(3.-2.*u);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y); }
float fbm(vec2 p){ return .55*noise(p) + .3*noise(p*2.1+7.) + .15*noise(p*4.3+19.); }

vec3 ballSpots(vec3 P, vec3 N){
  if (uBall < .01) return vec3(0.);
  vec3 d = P - uBallPos; float r = length(d); d /= r;
  float c = cos(uSpin), s = sin(uSpin); vec3 q = vec3(c*d.x - s*d.z, d.y, s*d.x + c*d.z);
  float rows = 26.; float v = asin(clamp(q.y,-1.,1.)) / 3.14159 * rows; float row = floor(v);
  float cols = max(5., floor(cos((row+.5)/rows*3.14159) * rows * 1.5));
  float h = (atan(q.z, q.x) / TAU + .5) * cols + hash(vec2(row, 3.)) ;
  vec2 cell = vec2(mod(floor(h), cols), row); float k = hash(cell + 11.);
  vec2 p = vec2(fract(h), fract(v)) - .5 + (vec2(hash(cell+2.), hash(cell+5.)) - .5) * .35;
  float dotMask = smoothstep(.24, .1, length(p * vec2(1., 1.15))) * step(.42, k);
  vec3 tint = mix(vec3(1.,.14,.1), vec3(1.,.72,.42), step(.72, k));
  float facing = .25 + .75 * max(dot(N, -d), 0.);
  return tint * dotMask * facing * uBall * (.5 + k) * 26. / (18. + r*r*.35);
}
float spotPool(vec3 P){
  vec3 d = P - uSpotPos; float a = dot(normalize(d), uSpotDir);
  return uSpotOn * (smoothstep(.9925, .9965, a) + .18 * smoothstep(.97, .997, a));
}
vec3 roomLight(vec3 P, vec3 N){
  vec3 wash = vec3(1.,.07,.05) * uWash * (.035 + .3 * exp(-abs(P.y - 6.) * .11) * exp(-length(P.xz) * .018));
  vec3 toStage = vec3(0., 3.5, ${f(ROOM.stageZ)}) - P; float ds = length(toStage);
  wash += vec3(1.,.16,.08) * uStage * max(dot(N, toStage/ds)*.6+.4, 0.) * 11. / (36. + ds*ds);
  return wash + ballSpots(P, N) + vec3(1.,.8,.56) * spotPool(P) * (.35 + .65*max(dot(N, -uSpotDir),0.));
}
vec3 haze(vec3 col, vec3 P){
  float d = distance(P, cameraPosition);
  vec3 air = vec3(.05,.0035,.004) * (.25 + uWash) + vec3(.05,.008,.004) * uStage * exp(-distance(P.xz, vec2(0.,${f(ROOM.stageZ)}))*.06);
  return mix(col, air, 1. - exp(-d * d * .00055));
}
`

/** Passes the world position and normal on to the fragment shader. */
export const SURFACE_VERT = /* glsl */ `
varying vec3 vP, vN; varying vec2 vUv;
void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.); vP = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w; }`

/** Tent canvas: worn oxblood and dirty bone stripes, lit from inside. */
export const TENT_FRAG = /* glsl */ `${COMMON}
varying vec3 vP, vN; varying vec2 vUv;
void main(){
  vec3 N = normalize(vN); if (dot(N, cameraPosition - vP) < 0.) N = -N;
  float rib = vUv.x * ${f(RIBS)}; float stripe = mod(floor(rib), 2.); float inRib = fract(rib);
  float dirt = fbm(vec2(rib * 3., vUv.y * 22.)); float weave = .92 + .08 * noise(vec2(rib*120., vUv.y*900.));
  vec3 base = mix(${OXBLOOD} * .95, ${BONE} * .4, stripe) * (.35 + .9*dirt) * weave;
  base *= .55 + .45 * smoothstep(0., .1, min(inRib, 1.-inRib));
  float wall = step(vUv.y, .0);
  vec3 light = roomLight(vP, N);
  // The bulbs strung up the seams warm the cloth next to them.
  light += ${BULB} * .05 * exp(-min(inRib, 1.-inRib) * 14.);
  vec3 col = base * light * 3.8;
  gl_FragColor = vec4(haze(col, vP), 1.);
}`

/** Velvet: deep folds that bunch up as the curtain opens. `aSide` is which half. */
export const CURTAIN_VERT = /* glsl */ `
uniform float uOpen, uTime, uSway, uSide, uW, uH;
varying vec3 vP, vN; varying vec2 vUv; varying float vFold;
float folds(float x, float y, float amp){ 
  return (sin(x*2.35 + sin(x*.7)*1.3 + sin(y*.35+x*.4)*.35) * .62 + sin(x*5.1 + 1.7*sin(x*.9) + y*.12) * .24 ) * amp; }
vec3 place(vec2 g){
  // g.x: 0 at the middle of the doorway, 1 at the outside.
  float hang = 1. - g.y; // 0 at the rail, 1 at the hem
  float open = uOpen * (1. - .16*sin(hang*3.14159)) ;
  float x = mix(g.x * uW, 5.2 + g.x * (uW - 5.2), open) ;
  // The leading edge trails behind the rail as it is pulled.
  x += hang*hang * -1.7 * sin(uOpen*3.14159) * (1.-g.x);
  float amp = .42 + .5 * uOpen * (1.-g.x*.6);
  float s = g.x * uW * (1. + .55*uOpen);
  float z = folds(s, hang*uH, amp) + uSway * hang * .12 * sin(uTime*.7 + s*.35) + sin(uOpen*3.14159)*hang*hang*1.2*(1.-g.x);
  return vec3(uSide * x, g.y * uH, z);
}
void main(){
  vUv = uv; vec2 g = uv; vec3 p = place(g); float e = .0022;
  vec3 dx = place(g + vec2(e,0.)) - p, dy = place(g + vec2(0.,.01)) - p;
  vec3 n = normalize(cross(dx, dy)) * uSide;
  vFold = p.z;
  vec4 w = modelMatrix * vec4(p, 1.); vP = w.xyz; vN = n;
  gl_Position = projectionMatrix * viewMatrix * w;
}`
export const CURTAIN_FRAG = /* glsl */ `${COMMON}
uniform float uSign, uOpen; uniform vec3 uSignPos;
varying vec3 vP, vN; varying vec2 vUv; varying float vFold;
void main(){
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP); if (dot(N,V) < 0.) N = -N;
  vec3 velvet = ${lin('#8a1216')} * (.7 + .5*fbm(vP.xy*vec2(6.,1.5)));
  // The light board throws warm light on the cloth behind it.
  vec3 L = uSignPos + vec3(0.,0.,2.4) - vP; float d = length(L); L /= d;
  float diff = max(dot(N, L)*.75+.25, 0.);
  vec3 light = ${BULB} * diff * uSign * 26. / (6. + d*d);
  // Footlights along the hem.
  vec3 F = vec3(vP.x*.96, 0., vP.z + 3.) - vP; float df = length(F);
  light += vec3(1.,.2,.09) * max(dot(N, F/df)*.7+.3,0.) * 3.4 / (1.6 + df*df*.42) * (.35 + uWash);
  float rim = pow(1. - max(dot(N,V),0.), 3.);
  float ao = smoothstep(-1.1, .6, vFold);
  vec3 col = velvet * light * mix(.18, 1., ao) + velvet * rim * light * .9;
  col += velvet * roomLight(vP, N) * .5 * ao;
  // Gold trim at the hem.
  float hem = smoothstep(.034,.03, vUv.y) * step(.012, vUv.y);
  col = mix(col, ${lin('#b98a3e')} * light * (.4+.6*ao), hem * .8);
  gl_FragColor = vec4(haze(col, vP), 1.);
}`

/** Wet black floor. `uMirror` is the room upside down, rendered small. */
export const FLOOR_FRAG = /* glsl */ `${COMMON}
uniform sampler2D uMirror; uniform float uMirrorOn; uniform vec2 uScreen;
varying vec3 vP, vN; varying vec2 vUv;
void main(){
  vec3 V = normalize(cameraPosition - vP);
  float wet = smoothstep(.32, .68, fbm(vP.xz * .23 + 3.)); float grit = fbm(vP.xz * 5.);
  vec2 uv = gl_FragCoord.xy / uScreen; uv.y = uv.y;
  vec2 wob = (vec2(noise(vP.xz*3.), noise(vP.xz*3.+40.)) - .5) * mix(.035, .008, wet);
  vec3 refl = vec3(0.);
  if (uMirrorOn > .5) {
    refl = (texture2D(uMirror, uv + wob).rgb * .4 + texture2D(uMirror, uv + wob*1.7 + vec2(0.,.012)).rgb * .3 + texture2D(uMirror, uv + wob*2.3 - vec2(0.,.02)).rgb * .3);
  }
  float fres = mix(.16, .85, pow(1. - max(V.y, 0.), 3.));
  vec3 base = vec3(.022,.012,.011) * (.5 + grit);
  vec3 col = base * (roomLight(vP, vec3(0.,1.,0.)) * 9.) + refl * fres * mix(.45, 1.1, wet);
  gl_FragColor = vec4(haze(col, vP), 1.);
}`

/** Painted wood, metal and other solid props. */
export const PROP_FRAG = /* glsl */ `${COMMON}
uniform vec3 uColor, uStripe; uniform float uStripes, uGlow;
varying vec3 vP, vN; varying vec2 vUv;
void main(){
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP); if (dot(N,V) < 0.) N = -N;
  vec3 base = uStripes > 0. ? mix(uColor, uStripe, step(.5, fract(vUv.x * uStripes))) : uColor;
  base *= .5 + .8*fbm(vP.xy*2.3 + vP.z*1.7);
  float rim = pow(1. - max(dot(N,V),0.), 4.);
  vec3 col = base * (roomLight(vP, N) * 2.4 + uGlow) + rim * vec3(.5,.05,.03) * (uWash*.25 + uStage*.6);
  gl_FragColor = vec4(haze(col, vP), 1.);
}`

/** Printed cards: event posters hanging in the ring. */
export const POSTER_VERT = /* glsl */ `
uniform float uTime, uPhase, uSway; varying vec3 vP, vN; varying vec2 vUv;
void main(){ vUv = uv; vec3 p = position; float hang = 1. - uv.y;
  p.z += -.22 * p.x * p.x * .22 + uSway * sin(uTime*.8 + uPhase + p.x*.6) * .13 * hang;
  vec4 w = modelMatrix * vec4(p,1.); vP = w.xyz; vN = normalize(mat3(modelMatrix) * vec3(.1*p.x, 0., 1.));
  gl_Position = projectionMatrix * viewMatrix * w; }`
export const POSTER_FRAG = /* glsl */ `${COMMON}
uniform sampler2D uMap; uniform float uFront;
varying vec3 vP, vN; varying vec2 vUv;
void main(){
  vec3 N = normalize(vN); bool back = !gl_FrontFacing; if (back) N = -N;
  vec3 ink = back ? vec3(.05,.035,.028) : texture2D(uMap, vUv).rgb;
  // Its own row of bulbs lights the card from the top and sides.
  vec2 e = min(vUv, 1. - vUv); float edge = exp(-min(e.x*3., e.y*4.) * 3.2);
  vec3 col = ink * (roomLight(vP, N) * 1.5 + ${BULB} * (.3 + .55*edge) * (back ? .25 : 1.) + vec3(.34,.26,.2) * uFront);
  gl_FragColor = vec4(haze(col, vP), 1.);
}`

/** LED screens behind the booth: resident DJs in red and black. */
export const SCREEN_FRAG = /* glsl */ `${COMMON}
uniform sampler2D uMap; uniform float uPhase;
varying vec3 vP, vN; varying vec2 vUv;
void main(){
  vec2 grid = vec2(78., 117.); vec2 cell = (floor(vUv*grid)+.5)/grid;
  float tear = step(.985, hash(vec2(floor(vUv.y*26.), floor(uTime*7.)+uPhase))) * .04;
  vec3 img = texture2D(uMap, mix(cell, vUv, smoothstep(.18, .5, fwidth(vUv.y) * grid.y)) + vec2(tear,0.)).rgb;
  float lum = dot(img, vec3(.3,.55,.15));
  vec3 col = mix(vec3(.9,.03,.025), vec3(1.,.55,.32), smoothstep(.15,.75,lum)) * (lum*3.2 + .06);
  // Up close you see the dots; from far away they blur together.
  vec2 led = fract(vUv*grid) - .5; float far = smoothstep(.18, .5, fwidth(vUv.y) * grid.y); col *= mix(smoothstep(.62,.2,length(led)) * 1.5, .75, far);
  col *= .8 + .2*sin(uTime*2.4 - vUv.y*9. + uPhase);
  gl_FragColor = vec4(haze(col * uStage + vec3(.004,.002,.002), vP), 1.);
}`

/** The light board's face: enamel letters with a worn outline. */
export const SIGN_FRAG = /* glsl */ `${COMMON}
uniform sampler2D uMap; uniform float uLit;
varying vec3 vP, vN; varying vec2 vUv;
void main(){
  vec4 t = texture2D(uMap, vUv); float dirt = .55 + .6*fbm(vUv*vec2(22.,14.));
  vec3 face = vec3(.012,.006,.006) * dirt;
  vec3 col = mix(face, ${CIRCUS} * .9 * dirt, t.r); col = mix(col, ${BONE} * dirt, t.g);
  col *= ${BULB} * (.12 + 1.15*uLit) * (1. + t.r*1.4) + roomLight(vP, vec3(0.,0.,1.));
  gl_FragColor = vec4(haze(col, vP), 1.);
}`

/** Every bulb in the room: one draw call that flies between two arrangements. */
export const BULB_VERT = /* glsl */ `
attribute vec4 aFrom, aTo; attribute float aSeed;
uniform float uMix, uTime, uPx, uTwinkle, uDust; varying float vLight, vSoft;
void main(){
  float late = aSeed * .45; float t = clamp((uMix - late) / .55, 0., 1.); t = t*t*(3.-2.*t);
  vec3 p = mix(aFrom.xyz, aTo.xyz, t); float air = sin(t * 3.14159);
  float a = aSeed * 97. + t * 4.5;
  p += air * vec3(cos(a) * 3.1, sin(a*1.7) * 1.9 + 1.2, sin(a) * 3.1) * (.35 + fract(aSeed*31.));
  float size = mix(aFrom.w, aTo.w, t);
  float dust = step(size, .055);
  p += dust * vec3(sin(uTime*.11 + a), sin(uTime*.07 + a*2.), cos(uTime*.09 + a)) * .9;
  vec4 mv = viewMatrix * vec4(p, 1.);
  float chase = .72 + .28 * sin(uTime * 5. - float(gl_VertexID % 3) * 2.094);
  float flick = step(.985, fract(sin(floor(uTime*9.) * 12.9 + aSeed*7331.) * 43758.5));
  vLight = mix(1., chase, uTwinkle) * (1. - .8*flick*uTwinkle) * mix(1., .25 * uDust, dust) * (1. + air*.7);
  // Bulbs right against the lens would white out the screen.
  vLight *= smoothstep(.5, 2.6, -mv.z);
  float px = size * uPx / max(-mv.z, .1);
  vSoft = clamp(px / 5., 0., 1.);
  gl_PointSize = clamp(px * 3., 1.6, 90.);
  vLight *= min(1., px * 3. / 1.6);
  gl_Position = projectionMatrix * mv;
}`
export const BULB_FRAG = /* glsl */ `
precision highp float; varying float vLight, vSoft;
void main(){
  float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard;
  float glass = smoothstep(.36, .27, r); float fil = exp(-r*r*70.); float glow = pow(1.-r, 3.) * .3;
  vec3 col = vec3(1.,.5,.15) * (glass * .95 + glow) + vec3(1.,.8,.5) * fil * 1.8;
  col = mix(vec3(1.,.55,.2) * pow(1.-r,1.4) * 1.25, col, vSoft);
  gl_FragColor = vec4(col * vLight * 1.5, 1.);
}`

/** Beams of light through haze: soft cards that always face the camera. */
export const BEAM_VERT = /* glsl */ `
attribute vec3 aOrigin, aDir, aTint; attribute vec2 aSize; attribute float aPower;
varying vec2 vB; varying vec3 vTint, vP; varying float vPower;
void main(){
  float along = position.y; vec3 c = aOrigin + aDir * along * aSize.y;
  vec3 side = normalize(cross(aDir, normalize(cameraPosition - c)) + 1e-5);
  vec3 p = c + side * position.x * mix(.22, aSize.x, along);
  vB = vec2(position.x, along); vTint = aTint; vPower = aPower; vP = p;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`
export const BEAM_FRAG = /* glsl */ `${COMMON}
varying vec2 vB; varying vec3 vTint, vP; varying float vPower;
void main(){
  float across = exp(-vB.x*vB.x*5.5) - .004; float fade = pow(1.-vB.y, 1.6) * (.42 + 1.1*exp(-vB.y*6.));
  float smoke = .45 + .95*fbm(vP.xy*.28 + vec2(uTime*.06, -uTime*.03) + vP.z*.2);
  float near = smoothstep(.6, 5., distance(vP, cameraPosition));
  gl_FragColor = vec4(vTint * across * fade * smoke * vPower * near, 1.);
}`

/** Mirror ball: each tile is a flat mirror. When it bursts, some tiles turn into photos. */
export const BALL_VERT = /* glsl */ `
attribute vec3 aHome, aGoal; attribute float aSeed, aPhoto;
uniform float uBurst, uSpin, uTile, uTime, uR; uniform vec3 uBallPos; uniform mat4 uFace; uniform vec2 uPhoto;
varying vec3 vP, vN; varying vec2 vUv; varying float vPhoto, vShow, vSeed;
void main(){
  float c = cos(uSpin), s = sin(uSpin); mat3 spin = mat3(c,0.,-s, 0.,1.,0., s,0.,c);
  vec3 n = spin * aHome; float late = aSeed*.35; float t = clamp((uBurst - late)/.65, 0., 1.); t = 1. - pow(1.-t, 3.);
  bool photo = aPhoto > -.5;
  vec3 up = normalize(vec3(0.,1.,0.) - n*n.y + 1e-4), right = cross(up, n);
  float flip = t * (6. + aSeed*18.) ;
  if (!photo && t > 0.) { vec3 r2 = right*cos(flip) + n*sin(flip); vec3 n2 = n*cos(flip) - right*sin(flip); right = r2; n = n2; }
  vec2 size = vec2(uTile);
  vec3 centre = uBallPos + spin * aHome * (uR + (photo ? 0. : t * (2.5 + aSeed*9.)));
  if (photo) {
    vec3 fr = uFace[0].xyz, fu = uFace[1].xyz, fn = uFace[2].xyz;
    vec3 goal = uBallPos + fr*aGoal.x + fu*(aGoal.y + sin(uTime*.5 + aSeed*20.)*.1) + fn*aGoal.z;
    centre = mix(centre, goal, t) + fn * sin(t*3.14159)*2.;
    float lean = (aSeed-.5)*.5*t; vec3 r3 = fr*cos(lean)+fu*sin(lean), u3 = fu*cos(lean)-fr*sin(lean);
    float roll = (1.-t)*5.; 
    right = normalize(mix(right, r3*cos(roll*t) + fn*sin(roll*t), t)); up = normalize(mix(up, u3, t)); n = normalize(cross(right, up));
    size = mix(size, uPhoto * (.8 + aSeed*.45), t);
  } else size *= 1. - .35*t;
  vec3 p = centre + right*position.x*size.x + up*position.y*size.y;
  vP = p; vN = n; vUv = position.xy + .5; vPhoto = aPhoto; vShow = photo ? smoothstep(.25,.8,t) : 0.; vSeed = aSeed;
  gl_Position = projectionMatrix * viewMatrix * vec4(p,1.);
}`
export const BALL_FRAG = /* glsl */ `${COMMON}
uniform sampler2D uAtlas; uniform float uGrid, uBurst;
varying vec3 vP, vN; varying vec2 vUv; varying float vPhoto, vShow, vSeed;
vec3 roomSeen(vec3 r){
  vec3 c = mix(vec3(.02,.002,.002), vec3(.3,.018,.014), smoothstep(-.7,.5,r.y)) * (.35 + uWash);
  float bands = noise(r.xy*5.+r.z*4.); c += vec3(.8,.05,.03) * pow(bands,5.) * 2.;
  c += vec3(1.,.82,.6) * 9. * pow(max(dot(r, normalize(vec3(.45,.5,.72))),0.), 60.);
  c += vec3(1.,.5,.3) * 5. * pow(max(dot(r, normalize(vec3(-.75,.12,.6))),0.), 45.);
  c += vec3(1.,.12,.08) * 5. * pow(max(dot(r, normalize(vec3(-.2,-.75,.5))),0.), 18.);
  c += vec3(1.,.25,.14) * 3. * pow(max(dot(r, normalize(vec3(.9,-.1,.1))),0.), 14.);
  return c;
}
void main(){
  vec3 N = normalize(vN), V = normalize(cameraPosition - vP); if (dot(N,V) < 0.) N = -N;
  N = normalize(N + (vec3(hash(vec2(vSeed,1.)), hash(vec2(vSeed,2.)), hash(vec2(vSeed,3.))) - .5) * .13);
  vec2 e = min(vUv, 1.-vUv); float bevel = smoothstep(.0,.07,min(e.x,e.y));
  vec3 col = roomSeen(reflect(-V, N)) * mix(.25, 1., bevel);
  if (vShow > 0.) {
    float n = floor(vPhoto + .5); // Interpolation can leave 3.9999.
    vec2 cell = vec2(mod(n, uGrid), floor(n / uGrid));
    vec2 m = vec2(.035); vec2 q = (vUv - m) / (1. - 2.*m);
    vec3 pic = texture2D(uAtlas, (cell + clamp(q,.01,.99)) / uGrid).rgb;
    float inside = step(m.x, e.x) * step(m.y, e.y);
    vec3 card = mix(${BONE} * .7, pic * vec3(1.35,1.02,.9), inside);
    float glint = pow(max(dot(reflect(-V,N), normalize(vec3(.3,.5,.8))),0.), 30.);
    col = mix(col, card + glint*.12, vShow);
    gl_FragColor = vec4(col, 1.); return;
  }
  gl_FragColor = vec4(haze(col, vP), 1.);
}`

/** Crowd: dark heads and shoulders against the stage. */
export const CROWD_VERT = /* glsl */ `
attribute vec4 aSpot; uniform float uTime, uSway; varying vec2 vUv; varying vec3 vP; varying float vPose;
void main(){ vPose = aSpot.w; vec3 c = aSpot.xyz; c.y += abs(sin(uTime*2.05*1.5 + aSpot.w*.6)) * .07 * uSway;
  vec3 look = normalize(vec3(cameraPosition.x-c.x,0.,cameraPosition.z-c.z)); vec3 side = vec3(look.z,0.,-look.x);
  vec3 p = c + side*position.x*1.25 + vec3(0.,position.y*2.5,0.); vUv = vec2(position.x+.5, position.y); vP = p;
  gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); }`
export const CROWD_FRAG = /* glsl */ `${COMMON}
varying vec2 vUv; varying vec3 vP; varying float vPose;
float seg(vec2 p, vec2 a, vec2 b, float r){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.))-r; }
void main(){
  vec2 p = vec2((vUv.x-.5)*1.25, vUv.y*2.5); float k = hash(vec2(vPose, 4.));
  float d = length((p-vec2(0.,1.6))*vec2(1.12,1.))-.135;
  d = min(d, seg(p, vec2(0.,1.42), vec2(0.,1.3), .06));
  d = min(d, seg(p, vec2(-.17,1.2), vec2(.17,1.2), .1)); d = min(d, seg(p, vec2(0.,1.1), vec2(0.,0.), .23));
  float sway = sin(uTime*3.07 + vPose)*.05;
  if (k > .62) { d = min(d, seg(p, vec2(.22,1.22), vec2(.36,1.6), .055)); d = min(d, seg(p, vec2(.36,1.6), vec2(.3+sway,2.02), .042)); d = min(d, length(p-vec2(.3+sway,2.08))-.055); }
  if (k > .84) { d = min(d, seg(p, vec2(-.22,1.22), vec2(-.38,1.62), .055)); d = min(d, seg(p, vec2(-.38,1.62), vec2(-.32+sway,2.), .042)); d = min(d, length(p-vec2(-.32+sway,2.06))-.055); }
  if (d > 0.) discard;
  vec3 col = vec3(.005,.001,.001);
  gl_FragColor = vec4(haze(col, vP), 1.);
}`

/* ---- Camera film: glow, grain and lens ---- */
export const QUAD_VERT = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`
export const BRIGHT_FRAG = /* glsl */ `precision highp float; varying vec2 vUv; uniform sampler2D uTex; uniform vec2 uStep;
void main(){ vec3 c = vec3(0.); for (int x=0;x<2;x++) for (int y=0;y<2;y++) { vec3 s = texture2D(uTex, vUv + (vec2(x,y)-.5)*uStep*2.).rgb; c += min(s, vec3(7.)); }
  c *= .25; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(.35, 1.3, l), 1.); }`
export const BLUR_FRAG = /* glsl */ `precision highp float; varying vec2 vUv; uniform sampler2D uTex; uniform vec2 uStep;
void main(){ vec3 c = texture2D(uTex, vUv).rgb * .227;
  c += (texture2D(uTex, vUv+uStep*1.385).rgb + texture2D(uTex, vUv-uStep*1.385).rgb) * .316;
  c += (texture2D(uTex, vUv+uStep*3.231).rgb + texture2D(uTex, vUv-uStep*3.231).rgb) * .0703; gl_FragColor = vec4(c,1.); }`
export const FILM_FRAG = /* glsl */ `precision highp float; varying vec2 vUv; uniform sampler2D uTex, uNear, uWide; uniform float uTime, uRush, uAspect;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main(){
  vec2 c = vUv - .5; float r = dot(c, c); vec2 off = c * (r * .012 + uRush * .008);
  vec3 col = vec3(texture2D(uTex, vUv + off).r, texture2D(uTex, vUv).g, texture2D(uTex, vUv - off).b);
  if (uRush > .02) { float j = hash(gl_FragCoord.xy); for (int i = 0; i < 6; i++) col += texture2D(uTex, vUv - c * uRush * .02 * (float(i) + j)).rgb; col /= 7.; }
  col += texture2D(uNear, vUv).rgb * .5 + texture2D(uWide, vUv).rgb * .55;
  col = max(col, 0.); col = (col * (2.51*col + .03)) / (col * (2.43*col + .59) + .14);
  col = pow(clamp(col, 0., 1.), vec3(1./2.2));
  col *= 1. - smoothstep(.12, .62, r * mix(1.25, 1., step(1., uAspect))) * .6;
  col += (hash(gl_FragCoord.xy + fract(uTime)*91.) - .5) * .05;
  gl_FragColor = vec4(max(col, vec3(.02,.012,.012)), 1.);
}`
