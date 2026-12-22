// Mar procedural: olas animadas en el vértice, brillo solar y espuma simple.
import * as THREE from 'three';

export function createOcean({ size = 24000, seg = 96, y = 0, deep = 0x16406a, shallow = 0x2f7ea8, sky = 0xa8c8e8, sunDir = new THREE.Vector3(0.3, 0.4, -0.85), wave = 1 } = {}) {
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color(deep) },
      uShallow: { value: new THREE.Color(shallow) },
      uSky: { value: new THREE.Color(sky) },
      uSun: { value: new THREE.Color(0xfff2d8) },
      uSunDir: { value: sunDir.clone().normalize() },
      uWave: { value: wave },
      uFogColor: { value: new THREE.Color(sky) },
      uFogDensity: { value: 0.00006 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime, uWave;
      varying vec3 vWorld;
      varying float vH;
      void main() {
        vec3 p = position;
        vec4 wp0 = modelMatrix * vec4(p, 1.0);
        float w = sin(wp0.x * 0.012 + uTime * 1.1) * 0.6 + sin(wp0.z * 0.015 - uTime * 0.9) * 0.5 + sin((wp0.x + wp0.z) * 0.03 + uTime * 1.7) * 0.25;
        p.y += w * uWave;
        vH = w;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uDeep, uShallow, uSky, uSun, uSunDir, uFogColor;
      uniform float uTime, uFogDensity, uWave;
      varying vec3 vWorld;
      varying float vH;
      void main() {
        vec3 V = normalize(cameraPosition - vWorld);
        float dist = length(cameraPosition - vWorld);
        vec3 n = normalize(vec3(
          cos(vWorld.x * 0.012 + uTime * 1.1) * 0.012 + cos((vWorld.x + vWorld.z) * 0.03 + uTime * 1.7) * 0.008,
          1.0,
          cos(vWorld.z * 0.015 - uTime * 0.9) * 0.015 * 0.6 + cos((vWorld.x + vWorld.z) * 0.03 + uTime * 1.7) * 0.008
        ) * vec3(14.0, 1.0, 14.0));
        float fres = pow(1.0 - max(dot(V, n), 0.0), 4.0);
        vec3 col = mix(uDeep, uShallow, clamp(0.35 + vH * 0.35 + fres * 0.3, 0.0, 1.0));
        col = mix(col, uSky, clamp(fres * 0.9, 0.0, 0.72));
        vec3 H = normalize(V + normalize(uSunDir));
        float spec = pow(max(dot(n, H), 0.0), 420.0);
        col += uSun * spec * 1.3;
        float glit = pow(max(dot(n, H), 0.0), 24.0) * 0.08;
        col += uSun * glit;
        // espuma en crestas
        float foam = smoothstep(0.85, 1.3, vH + sin(vWorld.x * 0.2 + uTime * 3.0) * 0.15) * 0.22 * (1.0 - smoothstep(500.0, 2500.0, dist));
        col = mix(col, vec3(0.92, 0.96, 1.0), foam);
        float fogF = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = y;
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return {
    mesh,
    update(time) {
      mat.uniforms.uTime.value = time;
    },
    setFog(color, density) {
      mat.uniforms.uFogColor.value.set(color);
      mat.uniforms.uFogDensity.value = density;
    },
  };
}
