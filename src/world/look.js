// Pasada visual barata (Fase 8): atardecer más presente en cielo, mar, nubes y metal.
// No añade mallas ni draw calls: solo retoca colores y trozos de shader ya existentes.
// En calidad baja además quita cáusticas del mar para compensar el brillo extra.

function swap(src, from, to) {
  return src.includes(from) ? src.replace(from, to) : src;
}

export function tuneWorldLook(world, q) {
  if (!world || !world.scene || world.__lookTuned) return world;
  world.__lookTuned = true;
  // Solo el escenario del atardecer (Japón) recibe esta pasada.
  if (world.key !== 'japon') return world;
  const low = !!(q && q.tier === 'baja');

  // ---------- Cielo: degradado más tendido y horizonte cálido ----------
  const sky = world.sky;
  if (sky && sky.material && sky.material.uniforms) {
    const u = sky.material.uniforms;
    if (u.topColor) u.topColor.value.setHex(0x2458b8);
    if (u.horizonColor) u.horizonColor.value.setHex(0xffbc86);
    if (u.bottomColor) u.bottomColor.value.setHex(0xd9a37a);
    if (u.sunColor) u.sunColor.value.setHex(0xffcf8a);
    if (u.sunGlow) u.sunGlow.value = 0.62;
    if (u.sunSize) u.sunSize.value = 1.15;
    let fs = sky.material.fragmentShader || '';
    fs = swap(fs, 'pow(clamp(h, 0.0, 1.0), 0.42)', 'pow(clamp(h, 0.0, 1.0), 0.55)');
    fs = swap(fs, 'col += horizonColor * 0.12 * exp(-abs(h) * 26.0);', 'col += mix(horizonColor, sunColor, 0.45) * 0.2 * exp(-abs(h) * 18.0);');
    sky.material.fragmentShader = fs;
    sky.material.needsUpdate = true;
  }

  // ---------- Nubes más suaves y mar con brillo solar y espuma ----------
  world.scene.traverse((obj) => {
    const mat = obj.material;
    if (!obj.isMesh || !mat || !mat.isShaderMaterial || !mat.uniforms) return;

    // Nubes: billboards instanciados con uColor/uOpacity compartidos.
    if (mat.uniforms.uColor && mat.uniforms.uOpacity) {
      mat.uniforms.uColor.value.setHex(0xffe7cf);
      mat.uniforms.uOpacity.value = Math.min(mat.uniforms.uOpacity.value, low ? 0.82 : 0.88);
      let cf = mat.fragmentShader || '';
      cf = swap(cf, 'smoothstep(0.0, 0.16, vUv.x)', 'smoothstep(0.0, 0.34, vUv.x)');
      cf = swap(cf, '(1.0 - smoothstep(0.84, 1.0, vUv.x))', '(1.0 - smoothstep(0.66, 1.0, vUv.x))');
      cf = swap(cf, 'smoothstep(0.0, 0.18, vUv.y)', 'smoothstep(0.0, 0.36, vUv.y)');
      cf = swap(cf, '(1.0 - smoothstep(0.82, 1.0, vUv.y))', '(1.0 - smoothstep(0.64, 1.0, vUv.y))');
      cf = swap(cf, 'float shade = 0.82 + 0.22 * smoothstep(0.15, 0.9, vUv.y);', 'float shade = 0.78 + 0.28 * smoothstep(0.12, 0.9, vUv.y);');
      mat.fragmentShader = cf;
      mat.needsUpdate = true;
      return;
    }

    // Mar: mismo shader, brillo solar más visible, espuma en crestas; en baja sin cáusticas.
    if (mat.uniforms.uDeep && mat.uniforms.uWave) {
      const u = mat.uniforms;
      u.uDeep.value.setHex(0x0c3254);
      u.uShallow.value.setHex(0x2f86ac);
      u.uSky.value.setHex(0xffc79a);
      u.uFogColor.value.setHex(0xffc79a);
      u.uSun.value.setRGB(1.5, 1.12, 0.72);
      let of = mat.fragmentShader || '';
      of = swap(of, 'float path = pow(max(ndh, 1e-3), 26.0) * 0.075;', 'float path = pow(max(ndh, 1e-3), 22.0) * 0.17;');
      of = swap(of, 'float spec = pow(max(ndh, 1e-3), 600.0) * 0.05;', 'float spec = pow(max(ndh, 1e-3), 420.0) * 0.11;');
      of = swap(of, 'float sparkle = pow(max(dot(n, H) + (r1 - 0.5) * 0.2, 1e-3), 420.0) * 0.018 * closeK;', 'float sparkle = pow(max(dot(n, H) + (r1 - 0.5) * 0.2, 1e-3), 320.0) * 0.035 * closeK;');
      of = swap(of, 'float crest = smoothstep(1.02, 1.5, sw);', 'float crest = smoothstep(0.86, 1.42, sw);');
      of = swap(of, 'float foam = crest * crest * 0.085 * (1.0 - smoothstep(120.0, 700.0, dist));', 'float foam = crest * crest * 0.16 * (1.0 - smoothstep(140.0, 900.0, dist));');
      of = swap(of, 'foam += closeNear * smoothstep(0.68, 0.9, r1 * 0.62 + r2 * 0.38) * 0.03;', 'foam += closeNear * smoothstep(0.6, 0.88, r1 * 0.62 + r2 * 0.38) * 0.055;');
      if (low) {
        // En calidad baja se saltan las cáusticas (3 muestras de ruido) para compensar el brillo extra.
        of = swap(of, 'float cI = vnoise(vWorld.xz * 0.09 + uTime * 0.35);', 'float cI = 0.0;');
        of = swap(of, 'float cA = vnoise(vWorld.xz * 0.11 - uTime * 0.3 + cI * 1.6);', 'float cA = 0.0;');
        of = swap(of, 'float cB = vnoise(vWorld.xz * 0.13 + uTime * 0.22 + cA * 1.6);', 'float cB = 0.0;');
        of = swap(of, 'float caustic = pow(1.0 - abs(cA - cB) * 2.0, 6.0);', 'float caustic = 0.0;');
      }
      mat.fragmentShader = of;
      mat.needsUpdate = true;
    }
  });

  // ---------- Luz de atardecer en el metal ----------
  if (world.sun) {
    world.sun.color.setHex(0xffd2a0);
    world.sun.intensity = Math.max(world.sun.intensity || 1, 2.45);
  }
  if (world.hemi) {
    world.hemi.color.setHex(0xffd9bd);
    world.hemi.groundColor.setHex(0x6e5a46);
    world.hemi.intensity = Math.max(world.hemi.intensity || 0.6, 0.82);
  }
  world.scene.traverse((o) => {
    if (o.isDirectionalLight && o !== world.sun && !o.castShadow) {
      // Luz de relleno cálida: antes azulada, ahora refleja el atardecer en la silueta del metal.
      o.color.setHex(0xffc79a);
      o.intensity = Math.max(o.intensity || 0.3, 0.45);
    }
  });
  if (world.scene.fog) world.scene.fog.color.setHex(0xecc09a);
  return world;
}
