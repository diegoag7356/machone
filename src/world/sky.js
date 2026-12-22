// Cielo procedural: degradado, sol/luna, halo y estrellas.
import * as THREE from 'three';
import { mulberry32 } from '../core/rng.js';

export function createSky(opts) {
  const {
    top = 0x2f6fc4,
    horizon = 0xcfe3f2,
    bottom = 0x9fb6c9,
    sunColor = 0xfff0d8,
    sunDir = new THREE.Vector3(0.3, 0.4, -0.85),
    sunSize = 1,
    sunGlow = 0.5,
    stars = false,
    radius = 26000,
  } = opts;
  const dir = sunDir.clone().normalize();
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(top) },
      horizonColor: { value: new THREE.Color(horizon) },
      bottomColor: { value: new THREE.Color(bottom) },
      sunColor: { value: new THREE.Color(sunColor) },
      sunDir: { value: dir },
      sunSize: { value: sunSize },
      sunGlow: { value: sunGlow },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 topColor, horizonColor, bottomColor, sunColor, sunDir;
      uniform float sunSize, sunGlow;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.5));
        col = mix(col, bottomColor, smoothstep(0.0, -0.22, h));
        float s = max(dot(d, normalize(sunDir)), 0.0);
        // disco solar
        col += sunColor * smoothstep(0.9992 - 0.0006 * sunSize, 0.9997, s) * 6.0;
        // halo
        col += sunColor * pow(s, 20.0) * sunGlow * 0.55;
        col += sunColor * pow(s, 5.0) * sunGlow * 0.22 * (1.0 - smoothstep(0.0, 0.5, h));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 18), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;

  const group = new THREE.Group();
  group.add(mesh);

  if (stars) {
    const rnd = mulberry32(4242);
    const n = 700;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2;
      const y = 0.06 + rnd() * 0.94;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const R = radius * 0.92;
      pos[i * 3] = Math.cos(a) * r * R;
      pos[i * 3 + 1] = y * R;
      pos[i * 3 + 2] = Math.sin(a) * r * R;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const starsMat = new THREE.PointsMaterial({ color: 0xdfe8ff, size: 26, sizeAttenuation: true, transparent: true, opacity: 0.9, depthWrite: false, fog: false });
    const points = new THREE.Points(g, starsMat);
    points.frustumCulled = false;
    points.renderOrder = -9;
    group.add(points);
  }

  return { group, mesh, material, sunDir: dir };
}
