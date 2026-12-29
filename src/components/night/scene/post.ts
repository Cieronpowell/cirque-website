import * as THREE from 'three'

import { NOISE } from './glsl'

const quad = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }'

/** Glow around anything bright, then the film finish: curve, grain, weave and burnt edges. */
export function makePost(renderer: THREE.WebGLRenderer, samples: number) {
  const target = (depth = false, s = 0) =>
    new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: depth, samples: s, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
  const main = target(true, samples)
  const small = [target(), target()]
  const wide = [target(), target()]
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const scene = new THREE.Scene()
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  mesh.frustumCulled = false
  scene.add(mesh)

  const bright = new THREE.ShaderMaterial({
    depthTest: false,
    uniforms: { map: { value: null }, texel: { value: new THREE.Vector2() } },
    vertexShader: quad,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform sampler2D map; uniform vec2 texel;
      vec3 s(vec2 o){ vec3 c=min(texture2D(map,vUv+o*texel).rgb,vec3(9.)); float l=max(c.r,max(c.g,c.b)); return c*smoothstep(.55,1.5,l); }
      void main(){ gl_FragColor=vec4((s(vec2(-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.)))*.25,1.); }`,
  })
  const blur = new THREE.ShaderMaterial({
    depthTest: false,
    uniforms: { map: { value: null }, dir: { value: new THREE.Vector2() } },
    vertexShader: quad,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform sampler2D map; uniform vec2 dir;
      void main(){ vec3 c=texture2D(map,vUv).rgb*.227;
        c+=(texture2D(map,vUv+dir*1.385).rgb+texture2D(map,vUv-dir*1.385).rgb)*.316;
        c+=(texture2D(map,vUv+dir*3.231).rgb+texture2D(map,vUv-dir*3.231).rgb)*.0703;
        gl_FragColor=vec4(c,1.); }`,
  })
  const finish = new THREE.ShaderMaterial({
    depthTest: false,
    uniforms: {
      map: { value: main.texture },
      a: { value: small[0].texture },
      b: { value: wide[0].texture },
      time: { value: 0 },
      veil: { value: 0 },
      flakes: { value: 0 },
      veilTint: { value: new THREE.Vector3() },
      bloom: { value: 1 },
      aspect: { value: 1 },
    },
    vertexShader: quad,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform sampler2D map,a,b; uniform float time,veil,flakes,bloom,aspect; uniform vec3 veilTint; ${NOISE}
      vec3 film(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){
        vec2 c=vUv-.5; float edge=dot(c,c);
        vec2 split=c*edge*.012;
        vec3 col=vec3(texture2D(map,vUv+split).r,texture2D(map,vUv).g,texture2D(map,vUv-split).b);
        col+=(texture2D(a,vUv).rgb*.55+texture2D(b,vUv).rgb*.75)*bloom;
        if(veil>.001){
          vec2 q=vec2(vUv.x*aspect,vUv.y)*2.4;
          float n=fbm(q+vec2(time*.12,time*.3))*.6+fbm(q*2.7-vec2(time*.2,-time*.5))*.4;
          float v=smoothstep(1.-veil*1.25,1.35-veil*1.25,n+.12);
          vec3 cloud=veilTint*(.12+1.7*n*n);
          // Snow driving across in the squall.
          vec2 s=mat2(.94,-.34,.34,.94)*vec2(vUv.x*aspect,vUv.y);
          for(int i=0;i<3;i++){ float k=float(i); vec2 p=s*vec2(19.,14.)*(1.+k*.7)+vec2(time*(1.2+k),time*(5.+k*2.)); vec2 id=floor(p);
            float r=hash(id+k*31.); vec2 o=fract(p)-vec2(.2+.6*r,.5); cloud+=flakes*step(.72,r)*exp(-dot(o*vec2(1.,.42),o*vec2(1.,.42))*(60.+90.*fract(r*17.)))*smoothstep(.5,.3,abs(o.y))*vec3(.62,.52,.47); }
          col=mix(col,cloud,v);
        }
        col=film(max(col*1.08-.0022,0.));
        col=pow(col,vec3(1./2.2));
        // Lift the blacks towards oxblood ink, as on the posters.
        col=mix(vec3(.032,.021,.022),vec3(1.,.985,.95),col);
        float g=hash(gl_FragCoord.xy+fract(time)*vec2(61.,113.))-.5;
        col+=g*.055*(1.-.5*col);
        col*=1.-edge*.35;
        gl_FragColor=vec4(col,1.);
      }`,
  })

  const pass = (material: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) => {
    mesh.material = material
    renderer.setRenderTarget(to)
    renderer.render(scene, camera)
  }
  const soften = (pair: THREE.WebGLRenderTarget[], from: THREE.Texture, spread: number) => {
    const { width, height } = pair[0]
    blur.uniforms.map.value = from
    blur.uniforms.dir.value.set(spread / width, 0)
    pass(blur, pair[1])
    blur.uniforms.map.value = pair[1].texture
    blur.uniforms.dir.value.set(0, spread / height)
    pass(blur, pair[0])
  }

  return {
    main,
    finish: finish.uniforms,
    resize(w: number, h: number) {
      main.setSize(w, h)
      small.forEach((t) => t.setSize(Math.max(2, w >> 2), Math.max(2, h >> 2)))
      wide.forEach((t) => t.setSize(Math.max(2, w >> 4), Math.max(2, h >> 4)))
      bright.uniforms.texel.value.set(1 / w, 1 / h)
      finish.uniforms.aspect.value = w / h
    },
    render(time: number) {
      bright.uniforms.map.value = main.texture
      pass(bright, small[0])
      soften(small, small[0].texture, 1)
      soften(wide, small[0].texture, 1)
      soften(wide, wide[0].texture, 2)
      finish.uniforms.time.value = time
      pass(finish, null)
    },
    dispose() {
      ;[main, ...small, ...wide].forEach((t) => t.dispose())
      ;[bright, blur, finish].forEach((m) => m.dispose())
      mesh.geometry.dispose()
    },
  }
}
