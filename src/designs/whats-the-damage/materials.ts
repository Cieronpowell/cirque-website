import * as THREE from 'three'

/** Shared by every surface, so the mirror ball's light lands on all of them alike. */
export type RoomUniforms = {
  uBall: { value: THREE.Vector3 }
  uTurn: { value: THREE.Matrix3 }
  uDots: { value: number }
  uTime: { value: number }
  uBeat: { value: number }
}

export const roomUniforms = (): RoomUniforms => ({
  uBall: { value: new THREE.Vector3() },
  uTurn: { value: new THREE.Matrix3() },
  uDots: { value: 1 },
  uTime: { value: 0 },
  uBeat: { value: 0 },
})

const NOISE = /* glsl */ `
float dHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float dNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(dHash(i), dHash(i+vec2(1,0)), f.x), mix(dHash(i+vec2(0,1)), dHash(i+vec2(1,1)), f.x), f.y); }
float dFbm(vec2 p){ float s=0., a=.5; for(int i=0;i<4;i++){ s+=a*dNoise(p); p=p*2.03+7.1; a*=.5; } return s; }
`

/** One spot of light for every tile on the ball, thrown out from its centre and turning with it. */
const DOTS = /* glsl */ `
uniform vec3 uBall; uniform mat3 uTurn; uniform float uDots;
varying vec3 vRoom;
vec3 ballLight(vec3 at, vec3 normalView){
  vec3 away = at - uBall; float far = length(away); vec3 d = away / far;
  vec3 l = uTurn * d;
  float rows = 17.; float lat = (asin(clamp(l.y,-1.,1.))/3.14159265+.5)*rows; float row = floor(lat);
  float cols = max(3., floor(2.*rows*cos(((row+.5)/rows-.5)*3.14159265)));
  float lon = (atan(l.z,l.x)/6.2831853+.5)*cols + row*.37; float col = mod(floor(lon), cols);
  float r1 = dHash(vec2(row+3., col+1.)), r2 = dHash(vec2(col+11., row+5.));
  vec2 f = vec2(fract(lon), fract(lat)) - .5 - (vec2(r1, r2)-.5)*.35;
  float spot = 1. - smoothstep(.13, .24, length(f*vec2(1.,1.15)));
  float facing = max(0., dot(normalView, -(viewMatrix*vec4(d,0.)).xyz));
  vec3 tint = r2 < .55 ? vec3(1.,.86,.66) : r2 < .85 ? vec3(1.,.16,.1) : vec3(1.,.2,.42);
  return tint * spot * step(.3, r1) * (.35+r1) * (.35+.65*facing) * uDots * 34. / (12.+far*far);
}
`

type Extra = { vertexHead?: string; vertex?: string; head?: string; colour?: string; glow?: string }

/** Caps glints, so one bright mirror can't wash out the whole picture through the bloom. */
const LIMIT = '#include <opaque_fragment>\ngl_FragColor.rgb = min(max(gl_FragColor.rgb, 0.), 7.);'
export function limited<M extends THREE.Material>(material: M): M {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', LIMIT)
  }
  return material
}

/** Adds the ball's light, and any extra paint, to one of three's own materials. */
export function lit<M extends THREE.Material>(material: M, room: RoomUniforms, extra: Extra = {}): M {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, room)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRoom;\n${extra.vertexHead ?? ''}`)
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 roomAt = vec4(transformed, 1.);
        #ifdef USE_BATCHING
          roomAt = batchingMatrix * roomAt;
        #endif
        #ifdef USE_INSTANCING
          roomAt = instanceMatrix * roomAt;
        #endif
        vRoom = (modelMatrix * roomAt).xyz;
        ${extra.vertex ?? ''}`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uTime; uniform float uBeat;\n${NOISE}${DOTS}${extra.head ?? ''}`)
      .replace('#include <color_fragment>', extra.colour ?? '#include <color_fragment>')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += ballLight(vRoom, normal) * (diffuseColor.rgb*.85+.05);\n${extra.glow ?? ''}`)
      .replace('#include <opaque_fragment>', LIMIT)
  }
  material.customProgramCacheKey = () => JSON.stringify(extra)
  return material
}

/** The sign: worn cream enamel on the front, oxblood sides, and cracks that glow like hot metal. */
export const signMaterial = (room: RoomUniforms) =>
  lit(new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.08, envMapIntensity: 0.55 }), room, {
    vertexHead: 'attribute float aKind; attribute vec2 aHome; varying float vKind; varying vec2 vHome; varying float vHeat;',
    // The batch colour's red channel carries how hot each piece still is.
    vertex: 'vKind = aKind; vHome = aHome;\n#ifdef USE_BATCHING_COLOR\n vHeat = vColor.r;\n#else\n vHeat = 0.;\n#endif',
    head: 'varying float vKind; varying vec2 vHome; varying float vHeat;',
    colour: /* glsl */ `
      float grime = dFbm(vHome*2.6); float scratch = smoothstep(.62,.7,dFbm(vHome*vec2(9.,1.6)+4.));
      vec3 enamel = mix(vec3(.70,.59,.43), vec3(.25,.14,.09), smoothstep(.46,.74,grime)*.85);
      enamel = mix(enamel, vec3(.16,.04,.03), scratch*.75);
      diffuseColor.rgb = vKind < .25 ? enamel : vKind < .75 ? vec3(.30,.025,.03) : vec3(.09,.03,.03);`,
    glow: /* glsl */ `if (vKind > .75) totalEmissiveRadiance += mix(vec3(.55,.02,.01), vec3(3.4,.62,.12), vHeat) * vHeat * .8;`,
  })

export const brickMaterial = (room: RoomUniforms) =>
  lit(new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, envMapIntensity: 0.25 }), room, {
    vertexHead: 'attribute vec2 aSeed; varying vec2 vSeed; varying vec3 vFace;',
    vertex: 'vSeed = aSeed; vFace = position;',
    head: 'varying vec2 vSeed; varying vec3 vFace;',
    colour: /* glsl */ `
      float rub = dFbm(vFace.xy*3.1 + vFace.zz*2. + vSeed*31.); float pit = smoothstep(.56,.72,dFbm(vFace.xy*9. + vFace.z*5. + vSeed*17.));
      vec3 brick = mix(vec3(.085,.026,.026), vec3(.17,.05,.045), rub) * (.65+.7*vSeed.x);
      diffuseColor.rgb = mix(brick, vec3(.02,.012,.012), pit*.7);`,
  })

/** Additive light with no hard edges: beams, haze and the glow at the back of the room. */
export const glowMaterial = (uniforms: Record<string, THREE.IUniform>, vertexShader: string, fragmentShader: string) =>
  new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader: NOISE + fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  })

/** The last pass: the lens kicks on a hit, then vignette and grain. */
export const lensShader = {
  uniforms: { tDiffuse: { value: null }, uKick: { value: 0 }, uFlash: { value: 0 }, uTime: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uKick, uFlash, uTime; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 c = vUv-.5; float r2 = dot(c,c); vec2 off = c*r2*(.012+uKick*.09);
      vec3 col = vec3(texture2D(tDiffuse, vUv+off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv-off).b);
      col *= 1.-smoothstep(.12,.62,r2)*.75;
      col += uFlash*vec3(1.,.72,.5);
      col += (h(vUv*917.+fract(uTime)*3.1)-.5)*.045;
      gl_FragColor = vec4(col,1.);
    }`,
}
