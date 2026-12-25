// Cielo procedural: degradado atmosférico, sol/luna con halo, banda de horizonte y estrellas.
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

      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }

      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        // degradado principal: horizonte cálido -> azul profundo arriba (curva más natural)
        float t = pow(clamp(h, 0.0, 1.0), 0.42);
        vec3 col = mix(horizonColor, topColor, t);
        // segunda capa atmosférica: un poco más oscura justo encima del horizonte
        col = mix(col, topColor, smoothstep(0.12, 0.55, h) * 0.25);
        // banda de bruma en el horizonte
        col += horizonColor * 0.12 * exp(-abs(h) * 26.0);
        // suelo / mar por debajo del horizonte
        col = mix(col, bottomColor, 1.0 - smoothstep(-0.22, 0.0, h));
        // sol / luna
        vec3 sd = normalize(sunDir);
        float s = max(dot(d, sd), 0.0);
        // halo ancho que tiñe el cielo alrededor del sol
        float sg = max(s, 1e-4);
        float glow = pow(sg, 6.0) * 0.3 + pow(sg, 24.0) * 0.42 + pow(sg, 90.0) * 0.5;
        col += sunColor * glow * sunGlow * (0.5 + 0.9 * (1.0 - smoothstep(0.0, 0.45, abs(h))));
        // disco solar con borde suave (evita el punto quemado)
        float disc = smoothstep(0.99930 - 0.00045 * sunSize, 0.99978, s);
        col = mix(col, sunColor * (1.55 + 0.5 * smoothstep(0.9997, 0.99995, s)), disc * 0.92);
        // horizonte un poco más claro justo en la línea del sol
        col += sunColor * 0.1 * pow(sg, 3.0) * exp(-abs(h) * 14.0) * sunGlow;
        // luz volumétrica: haces (god rays) que salen del sol y se abren hacia el horizonte.
        // Barato: se calcula en el shader con ruido angular; sólo de día y con el sol bajo.
        float az = atan(d.z, d.x);
        float rays = 0.0;
        if (sunGlow > 0.05 && h > -0.02) {
          float nearSun = pow(max(s, 0.0), 2.2);
          float r1 = sin(az * 17.0 + 1.3) * 0.5 + 0.5;
          float r2 = sin(az * 41.0 - 0.7) * 0.5 + 0.5;
          float r3 = sin(az * 7.0 + 2.4) * 0.5 + 0.5;
          rays = (r1 * 0.55 + r2 * 0.3 + r3 * 0.15);
          rays = pow(rays, 2.2) * nearSun * exp(-abs(h) * 3.2) * 0.5;
        }
        col += sunColor * rays * sunGlow;
        // dispersión: cielo más pálido y cálido cerca del horizonte solar (subsurface del aire)
        col += mix(horizonColor, sunColor, 0.5) * pow(max(s, 0.0), 1.5) * exp(-abs(h) * 9.0) * 0.12 * sunGlow;
        // dithering suave para evitar bandas de color en el degradado
        col += (hash(gl_FragCoord.xy) - 0.5) * 0.008;
        gl_FragColor = vec4(max(col, 0.0), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 40, 22), material);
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
