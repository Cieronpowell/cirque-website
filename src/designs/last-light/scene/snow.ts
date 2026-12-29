import * as THREE from 'three'

/** Snow in a box that follows the camera, so there is always some, however far you travel. */
export function makeSnow(count: number, box: number, size: number) {
  const seed = new Float32Array(count * 3)
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random()
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(seed, 3))
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      time: { value: 0 },
      box: { value: box },
      size: { value: size },
      amount: { value: 1 },
      tint: { value: new THREE.Vector3(1, 0.9, 0.8) },
      eye: { value: new THREE.Vector3() },
    },
    vertexShader: /* glsl */ `
      uniform float time,box,size,amount; uniform vec3 eye; varying float vA;
      void main(){
        float k=fract(position.x*91.7+position.z*13.3);
        vec3 p=position*box;
        p.y-=time*box*(.05+.05*k);
        p.x+=sin(time*.5+k*40.)*box*.02+time*box*.018;
        p=mod(p-eye,box)-box*.5;
        vec4 v=viewMatrix*vec4(p+eye,1.);
        float d=-v.z/box;
        vA=smoothstep(.0,.05,d)*smoothstep(.5,.3,d)*step(k,amount)*.8;
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(size*(.5+k)/max(d,.02),1.,60.);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 tint; varying float vA;
      void main(){ float d=length(gl_PointCoord-.5); float a=smoothstep(.5,.05,d)*vA; if(a<.01) discard; gl_FragColor=vec4(tint,a); }`,
  })
  const points = new THREE.Points(geometry, material)
  points.frustumCulled = false
  return { points, material }
}
