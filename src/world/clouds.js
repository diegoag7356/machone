// Capas de nubes con billboards instanciados (3 draw calls por capa, no 1 por nube).
// Cada nube es un grupo de 3-4 puffs con deriva, balanceo y niebla atmosférica: más volumen y profundidad.
import * as THREE from 'three';
import { mulberry32 } from '../core/rng.js';
import { cloudTexture } from './textures.js';

export function createClouds({ count = 60, radius = 5000, minY = 900, maxY = 1800, scale = 520, color = 0xffffff, opacity = 0.9, seed = 1, wind = 8, flatten = 0.55, center = new THREE.Vector3(0, 0, 0) } = {}) {
  const rnd = mulberry32(seed);
  const group = new THREE.Group();
  const puffs = [[], [], []];
  const puffsPerCloud = 4;
  for (let i = 0; i < count; i++) {
    const a = rnd() * Math.PI * 2;
    const r = Math.sqrt(rnd()) * radius;
    const bx = center.x + Math.cos(a) * r;
    const bz = center.z + Math.sin(a) * r;
    // las nubes altas son algo más finas y claras
    const hFrac = rnd();
    const by = minY + hFrac * (maxY - minY);
    const sc = scale * (0.55 + rnd() * 0.95) * (0.82 + hFrac * 0.3);
    const drift = wind * (0.6 + rnd() * 0.8);
    const phase = rnd() * Math.PI * 2;
    const baseTint = 0.82 + rnd() * 0.18;
    for (let k = 0; k < puffsPerCloud; k++) {
      // puff principal centrado; los demás repartidos alrededor (más anchos que altos)
      const isCore = k === 0;
      const ox = isCore ? 0 : (rnd() - 0.5) * sc * 1.35;
      const oy = isCore ? 0 : (rnd() - 0.4) * sc * 0.26 * flatten;
      const oz = isCore ? 0 : (rnd() - 0.5) * sc * 0.95;
      const ks = isCore ? 1 : 0.5 + rnd() * 0.42;
      puffs[(i + k) % 3].push({
        x: bx + ox,
        y: by + oy,
        z: bz + oz,
        sx: sc * 1.5 * ks,
        sy: sc * flatten * ks,
        drift,
        phase: phase + k * 0.9,
        rot: (rnd() - 0.5) * 0.5,
        alpha: (isCore ? 1 : 0.78) * (0.78 + rnd() * 0.22) * baseTint,
      });
    }
  }

  const baseGeo = new THREE.PlaneGeometry(1, 1);
  const uCenter = { value: center.clone() };
  const uRadius = { value: radius };
  const uColor = { value: new THREE.Color(color) };
  const uOpacity = { value: opacity };
  const uTime = { value: 0 };
  const uGust = { value: 1 };
  const mats = [];
  const meshes = [];
  for (let vIdx = 0; vIdx < 3; vIdx++) {
    const list = puffs[vIdx];
    if (!list.length) continue;
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = baseGeo.index;
    geo.setAttribute('position', baseGeo.attributes.position);
    geo.setAttribute('uv', baseGeo.attributes.uv);
    const n = list.length;
    const aPos = new Float32Array(n * 3);
    const aSize = new Float32Array(n * 2);
    const aDrift = new Float32Array(n);
    const aPhase = new Float32Array(n);
    const aRot = new Float32Array(n);
    const aAlpha = new Float32Array(n);
    list.forEach((p, i) => {
      aPos[i * 3] = p.x;
      aPos[i * 3 + 1] = p.y;
      aPos[i * 3 + 2] = p.z;
      aSize[i * 2] = p.sx;
      aSize[i * 2 + 1] = p.sy;
      aDrift[i] = p.drift;
      aPhase[i] = p.phase;
      aRot[i] = p.rot;
      aAlpha[i] = p.alpha;
    });
    geo.setAttribute('iPos', new THREE.InstancedBufferAttribute(aPos, 3));
    geo.setAttribute('iSize', new THREE.InstancedBufferAttribute(aSize, 2));
    geo.setAttribute('iDrift', new THREE.InstancedBufferAttribute(aDrift, 1));
    geo.setAttribute('iPhase', new THREE.InstancedBufferAttribute(aPhase, 1));
    geo.setAttribute('iRot', new THREE.InstancedBufferAttribute(aRot, 1));
    geo.setAttribute('iAlpha', new THREE.InstancedBufferAttribute(aAlpha, 1));
    geo.instanceCount = n;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: true,
      side: THREE.DoubleSide,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          map: { value: cloudTexture(vIdx) },
          uColor: uColor,
          uOpacity: uOpacity,
          uTime: uTime,
          uCenter: uCenter,
          uRadius: uRadius,
          uGust: uGust,
        },
      ]),
      vertexShader: /* glsl */ `
        uniform float uTime, uRadius, uGust;
        uniform vec3 uCenter;
        attribute vec3 iPos;
        attribute vec2 iSize;
        attribute float iDrift, iPhase, iRot, iAlpha;
        varying vec2 vUv;
        varying float vAlpha;
        varying float vNear;
        #include <fog_pars_vertex>
        void main() {
          vUv = uv;
          vAlpha = iAlpha;
          float span = uRadius * 2.0;
          float x = iPos.x + uTime * iDrift * uGust;
          x = uCenter.x + mod(x - uCenter.x + uRadius, span) - uRadius;
          float y = iPos.y + sin(uTime * 0.12 + iPhase) * 14.0;
          vec3 wp = vec3(x, y + (uGust - 1.0) * 18.0 * sin(iPhase + uTime * 0.3), iPos.z);
          vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
          float ang = iRot + uTime * 0.012 + iPhase * 0.02;
          float c = cos(ang), s = sin(ang);
          vec2 p = vec2(position.x * iSize.x, position.y * iSize.y);
          mvPosition.xy += vec2(p.x * c - p.y * s, p.x * s + p.y * c);
          // al atravesar una nube, los puffs muy cercanos se desvanecen: paso suave, sin pared blanca
          vNear = smoothstep(10.0, 110.0, -mvPosition.z);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D map;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        varying float vAlpha;
        varying float vNear;
        #include <fog_pars_fragment>
        void main() {
          vec4 t = texture2D(map, vUv);
          // desvanece los bordes del quad: nunca se ve el rectángulo de la nube
          float edge = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x)) * smoothstep(0.0, 0.18, vUv.y) * (1.0 - smoothstep(0.82, 1.0, vUv.y));
          float a = t.a * uOpacity * vAlpha * edge * vNear;
          if (a < 0.01) discard;
          // sombra suave hacia la base de la nube para dar volumen
          float shade = 0.82 + 0.22 * smoothstep(0.15, 0.9, vUv.y);
          vec3 col = uColor * t.rgb * shade;
          gl_FragColor = vec4(col, a);
          #include <fog_fragment>
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    // Uniforms compartidas entre las 3 mallas (UniformsUtils.merge las clona)
    mat.uniforms.uColor = uColor;
    mat.uniforms.uOpacity = uOpacity;
    mat.uniforms.uTime = uTime;
    mat.uniforms.uCenter = uCenter;
    mat.uniforms.uRadius = uRadius;
    mat.uniforms.uGust = uGust;
    mats.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    group.add(mesh);
    meshes.push(mesh);
  }
  // compatibilidad: las variables de color/opacidad son compartidas
  uColor.value.set(color);
  uOpacity.value = opacity;
  return {
    group,
    items: [],
    meshes,
    update(time) {
      uTime.value = time;
      // ráfagas: la velocidad del viento oscila con el tiempo (simulación de ráfagas)
      uGust.value = 1 + 0.32 * Math.sin(time * 0.31) + 0.16 * Math.sin(time * 0.11 + 1.7);
    },
    dispose() {
      for (const m of meshes) {
        m.geometry.dispose();
        m.material.dispose();
      }
    },
  };
}
