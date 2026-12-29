import * as THREE from 'three'

import { NOISE, PASS_UV } from './glsl'

/** Draws the name as wood type: red is the face of the letters, green the block they're cut from. */
export function letterTexture(lines: { text: string; size: number }[], width: number, height: number, font: string) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, width, height)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  const pad = width * 0.03
  const total = lines.reduce((s, l) => s + l.size, 0)
  const room = height - pad * 2
  let y = pad
  const depth = Math.round(width * 0.016)
  const jobs = lines.map(({ text, size }) => {
    const h = (room * size) / total
    ctx.font = `400 400px ${font}`
    const m = ctx.measureText(text)
    const inkH = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent
    const inkW = m.actualBoundingBoxLeft + m.actualBoundingBoxRight
    const sy = (h * 0.94) / inkH
    // The big line fills the width; a small one keeps its natural shape.
    const sx = size === Math.max(...lines.map((l) => l.size)) ? (width - pad * 2 - depth) / inkW : sy * 1.15
    const job = { text, sx, sy, x: width / 2 - depth / 2 - ((m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2) * sx, y: y + m.actualBoundingBoxAscent * sy }
    y += h
    return job
  })
  const draw = (color: string, dx: number, dy: number) => {
    ctx.fillStyle = color
    for (const j of jobs) {
      ctx.setTransform(j.sx, 0, 0, j.sy, j.x + dx, j.y + dy)
      ctx.fillText(j.text, 0, 0)
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0)
  }
  for (let d = depth; d > 0; d--) draw('#0f0', d, d * 0.7)
  draw('#f00', 0, 0)
  const tex = new THREE.CanvasTexture(canvas)
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.anisotropy = 4
  return tex
}

/** The sign: painted letters by day, a board of bulbs that comes alive once the light goes. */
export function lettersMaterial(map: THREE.Texture, columns: number, aspect: number) {
  return new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    uniforms: {
      map: { value: map },
      grid: { value: new THREE.Vector2(columns, Math.round(columns / aspect)) },
      time: { value: 0 },
      /** 0 dark, 1 every bulb lit. Bulbs come on in a wave. */
      power: { value: 0 },
      face: { value: new THREE.Vector3(1, 1, 1) },
      faceTop: { value: new THREE.Vector3(1, 1, 1) },
      block: { value: new THREE.Vector3(0, 0, 0) },
      bulb: { value: new THREE.Vector3(2.3, 0.98, 0.3) },
      opacity: { value: 1 },
    },
    vertexShader: PASS_UV,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform sampler2D map; uniform vec2 grid; uniform float time,power,opacity;
      uniform vec3 face,faceTop,block,bulb; ${NOISE}
      void main(){
        vec4 m=texture2D(map,vUv);
        float worn=.72+.5*noise(vUv*vec2(90.,60.))*noise(vUv*vec2(23.,17.)+4.);
        vec3 c=mix(block, mix(face,faceTop,smoothstep(.1,.95,vUv.y))*worn, m.r);
        float a=max(m.r,m.g);
        vec2 g=vUv*grid; g.x+=.5*mod(floor(g.y),2.);
        vec2 id=floor(g), f=fract(g)-.5;
        vec2 centre=(id+.5-vec2(.5*mod(id.y,2.),0.))/grid;
        float inside=smoothstep(.55,.9,textureLod(map,centre,0.).r);
        float r=hash(id+3.1);
        float wave=centre.x*.55+centre.y*.1+r*.3;
        float on=smoothstep(wave,wave+.03,power*1.02);
        // A few loose bulbs flutter as they catch, then settle.
        on*=mix(step(.35,fract(sin(floor(time*9.)+r*40.)*43.7)),1.,smoothstep(wave+.04,wave+.2,power+.12));
        on*=.82+.18*sin(time*(.6+r)+r*30.);
        float d=length(f);
        float glass=smoothstep(.34,.2,d), halo=exp(-d*d*9.);
        vec3 lit=bulb*(glass*1.5+halo*.3);
        c=mix(c,c*.55,inside*glass*(1.-on));
        c+=lit*inside*on + bulb*.1*m.r*on;
        gl_FragColor=vec4(c,a*opacity);
      }`,
  })
}
