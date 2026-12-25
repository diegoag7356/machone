// Mar procedural: olas en el vértice y normales de detalle en el fragmento, con Fresnel, brillo solar y espuma.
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
      // estela bajo el avión cuando vuela bajo sobre el agua
      uWake: { value: new THREE.Vector3(0, 9999, 0) },
      uWakeK: { value: 0 },
      // pulso de "hydrate" (F/retorno a puerto): la superficie se aquieta y aclara
      uHydrate: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime, uWave;
      varying vec3 vWorld;
      varying float vH;
      // ruido de valor barato para desplazar olas con turbulencia
      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      float swell(vec2 p, float t) {
        return sin(p.x * 0.011 + t * 1.0) * 0.62 + sin(p.y * 0.014 - t * 0.85) * 0.5 + sin((p.x + p.y) * 0.027 + t * 1.6) * 0.26 + sin((p.x - p.y * 0.6) * 0.06 - t * 2.2) * 0.1;
      }
      float displacedSwell(vec2 p, float t) {
        // domain warp: el ruido desvía la dirección del oleaje antes de sumar los trenes
        vec2 warp = vec2(vnoise(p * 0.004 + t * 0.05), vnoise(p * 0.004 - t * 0.04 + 7.3)) - 0.5;
        vec2 q = p + warp * 190.0;
        return swell(q, t) + (vnoise(q * 0.02 + t * 0.35) - 0.5) * 0.35;
      }
      void main() {
        vec3 p = position;
        vec4 wp0 = modelMatrix * vec4(p, 1.0);
        float w = displacedSwell(wp0.xz, uTime);
        // cerca de la cámara las olas tienen algo de volumen; lejos, el plano queda casi liso
        float closeK = 1.0 - smoothstep(900.0, 5200.0, length(cameraPosition - wp0.xyz));
        p.y += w * uWave * mix(0.35, 1.0, closeK);
        vH = w;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uDeep, uShallow, uSky, uSun, uSunDir, uFogColor, uWake;
      uniform float uTime, uFogDensity, uWave, uWakeK, uHydrate;
      varying vec3 vWorld;
      varying float vH;
      float swell(vec2 p, float t) {
        return sin(p.x * 0.011 + t * 1.0) * 0.62 + sin(p.y * 0.014 - t * 0.85) * 0.5 + sin((p.x + p.y) * 0.027 + t * 1.6) * 0.26 + sin((p.x - p.y * 0.6) * 0.06 - t * 2.2) * 0.1;
      }
      // ruido de valor para las cáusticas (mismo que usa el vértice)
      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
      }

      // Normal de detalle con varias escalas de olas (analíticas, baratas)
      vec3 waveNormal(vec2 p, float t) {
        vec2 d = vec2(0.0);
        // 4 trenes de olas
        vec2 d1 = vec2(0.011, 0.006); d += d1 * cos(dot(p, d1) + t * 1.0) * 0.62;
        vec2 d2 = vec2(-0.005, 0.014); d += d2 * cos(dot(p, d2) - t * 0.85) * 0.5;
        vec2 d3 = vec2(0.027, 0.027); d += d3 * cos(dot(p, d3) + t * 1.6) * 0.26;
        vec2 d4 = vec2(0.06, -0.036); d += d4 * cos(dot(p, d4) - t * 2.2) * 0.1;
        // rizado fino (se apaga con la distancia para evitar aliasing)
        float dist = length(cameraPosition - vWorld);
        float closeK = 1.0 - smoothstep(240.0, 1600.0, dist);
        vec2 d5 = vec2(0.19, 0.11); d += d5 * cos(dot(p, d5) + t * 3.4) * 0.07 * closeK;
        vec2 d6 = vec2(-0.14, 0.23); d += d6 * cos(dot(p, d6) - t * 4.1) * 0.05 * closeK;
        // rizado muy fino solo a pocos cientos de metros (se ve desde la cabina al volar bajo)
        float close2 = 1.0 - smoothstep(70.0, 460.0, dist);
        vec2 d7 = vec2(0.42, -0.31); d += d7 * cos(dot(p, d7) + t * 5.6) * 0.036 * close2;
        vec2 d8 = vec2(-0.37, 0.46); d += d8 * cos(dot(p, d8) - t * 6.3) * 0.028 * close2;
        return normalize(vec3(-d.x * uWave * 3.2, 1.0, -d.y * uWave * 3.2));
      }

      void main() {
        vec3 V = normalize(cameraPosition - vWorld);
        float dist = length(cameraPosition - vWorld);
        float closeK = 1.0 - smoothstep(200.0, 1800.0, dist);
        vec3 n = waveNormal(vWorld.xz, uTime);
        float r1 = 0.5 + 0.5 * sin(vWorld.x * 0.21 + vWorld.z * 0.13 + uTime * 1.7) * sin(vWorld.z * 0.17 - uTime * 1.1);
        float r2 = 0.5 + 0.5 * sin(vWorld.x * -0.12 + vWorld.z * 0.23 + uTime * 2.1);
        float fadeRipple = 1.0 - smoothstep(1500.0, 6000.0, dist);
        n = normalize(n + vec3((r1 - 0.5) * 0.24, 0.0, (r2 - 0.5) * 0.24) * fadeRipple);
        // cerca del avión el agua se ve más picada (manchas de rizo y espuma fina)
        float closeNear = 1.0 - smoothstep(70.0, 460.0, dist);
        n = normalize(n + vec3((r1 - 0.5) * 0.13, 0.0, (r2 - 0.5) * 0.13) * closeNear);

        float ndv = clamp(dot(n, V), 0.0, 1.0);
        float fres = 0.02 + 0.62 * pow(max(1.0 - ndv, 0.0), 4.0);
        // color del agua: profundo en el valle, más claro en la cresta y de cara a la luz
        vec3 L = normalize(uSunDir);
        float lam = clamp(dot(n, L) * 0.5 + 0.5, 0.0, 1.0);
        vec3 body = mix(uDeep, uShallow, clamp(0.18 + lam * 0.42, 0.0, 0.85));
        body *= 0.62 + 0.34 * lam;
        // reflejo del cielo (fresnel contenido: el mar mantiene su azul desde arriba)
        vec3 refl = uSky * (0.36 + 0.18 * lam);
        vec3 col = mix(body, refl, clamp(fres, 0.0, 0.5));

        // brillo solar: destello ancho + camino de destellos + chispa
        vec3 H = normalize(V + L + vec3(0.0, 0.0001, 0.0));
        float ndh = clamp(dot(n, H), 0.0, 1.0);
        // reflejo del sol suave: camino cálido ancho y un punto de brillo contenido (sin manchas blancas)
        float path = pow(max(ndh, 1e-3), 26.0) * 0.075;
        float spec = pow(max(ndh, 1e-3), 600.0) * 0.05;
        float sparkle = pow(max(dot(n, H) + (r1 - 0.5) * 0.2, 1e-3), 420.0) * 0.018 * closeK;
        col += uSun * (spec + path + sparkle) * (0.2 + 0.5 * lam);

        // espuma fina en las crestas: se calcula por fragmento (analítica) para que sea encaje, no manchas
        float sw = swell(vWorld.xz, uTime) + (r1 - 0.5) * 0.9 + (r2 - 0.5) * 0.55;
        float crest = smoothstep(1.02, 1.5, sw);
        float foam = crest * crest * 0.085 * (1.0 - smoothstep(120.0, 700.0, dist));
        // velos de espuma fina en la superficie cercana
        foam += closeNear * smoothstep(0.68, 0.9, r1 * 0.62 + r2 * 0.38) * 0.03;

        // estela del avión al volar bajo: revuelo circular que crece detrás y espuma en los bordes
        if (uWakeK > 0.001) {
          vec2 dw = vWorld.xz - uWake.xz;
          float r = length(dw);
          float k = uWakeK * exp(-r / 85.0);
          float ang = atan(dw.y, dw.x);
          float swirl = 0.5 + 0.5 * sin(r * 0.42 - uTime * 6.5 + ang * 3.0);
          float rim = smoothstep(0.0, 16.0, r) * (0.55 + 0.45 * swirl);
          col += vec3(0.05, 0.07, 0.08) * k * (0.4 + swirl * 0.6);
          // frente de ola circular que se abre bajo el avión
          float bow = exp(-pow((r - 88.0) / 22.0, 2.0)) * uWakeK * (0.55 + 0.45 * swirl);
          float wakeFoam = (k * rim * rim * 1.3 + bow * 0.7) * (0.65 + 0.35 * (r1 - 0.5) * 2.0);
          col = mix(col, vec3(0.92, 0.96, 1.0), clamp(foam + wakeFoam, 0.0, 0.85));
          // el agua alrededor se pone picada
          n = normalize(n + vec3(dw.x, 0.0, dw.y) / max(r, 8.0) * 0.45 * k * swirl);
        } else {
          col = mix(col, vec3(0.9, 0.95, 1.0), foam);
        }

        // cáusticas: red pentagonal animada en las aulas poco profundas (cerca de la costa y de día)
        float cI = vnoise(vWorld.xz * 0.09 + uTime * 0.35);
        float cA = vnoise(vWorld.xz * 0.11 - uTime * 0.3 + cI * 1.6);
        float cB = vnoise(vWorld.xz * 0.13 + uTime * 0.22 + cA * 1.6);
        float caustic = pow(1.0 - abs(cA - cB) * 2.0, 6.0);
        caustic *= closeNear * (1.0 - smoothstep(260.0, 900.0, dist)) * 0.55;
        col += uSun * vec3(0.55, 0.78, 0.7) * caustic;

        // refracción: desplaza muestras de color por la normal del agua (tinte y distorsión sutiles)
        vec3 refractCol = mix(uShallow, vec3(0.55, 0.82, 0.78), 0.35);
        float rimRefr = (1.0 - ndv) * 0.35;
        col = mix(col, refractCol * (0.55 + 0.45 * lam), rimRefr * 0.35 + (1.0 - ndv) * 0.18);

        // hidratación (F de "hydrate"): el mar se calma y aclara
        float hyd = clamp(uHydrate, 0.0, 1.0);
        col = mix(col, col * vec3(0.8, 1.0, 1.08) + vec3(0.06, 0.1, 0.12), hyd * 0.35);
        foam *= 1.0 - hyd * 0.8;

        // bruma hacia el horizonte
        float fogF = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
        col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
        // límite de seguridad para el búfer HDR (evita desbordes con bloom)
        gl_FragColor = vec4(clamp(col, 0.0, 2.0), 1.0);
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
    update(time, focus) {
      mat.uniforms.uTime.value = time;
      if (focus) {
        const h = focus.y - y;
        // solo hay estela si el avión está bajo y por encima del agua
        const k = h > 0 ? 1 - Math.min(1, Math.max(0, (h - 22) / 150)) : 0;
        mat.uniforms.uWake.value.set(focus.x, y, focus.z);
        mat.uniforms.uWakeK.value = k * k;
      }
    },
    /** Corriente "hydrate": 0 agua normal, 1 mar calmado y claro. */
    setHydrate(k) {
      mat.uniforms.uHydrate.value = Math.max(0, Math.min(1, k || 0));
    },
    setFog(color, density) {
      mat.uniforms.uFogColor.value.set(color);
      mat.uniforms.uFogDensity.value = density;
    },
  };
}
