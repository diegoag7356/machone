// Cabina 3D: paneles, HUD verde en el cristal, dos MFD (radar y mapa) y espejos retrovisores.
import * as THREE from 'three';
import { drawRadar, drawMap, radioTexture, gaugeTexture, panelTextures } from './cockpit-displays.js';
import { drawCockpitHud, HUD_TEX_SIZE } from './cockpit-hud.js';

export function createCockpit() {
  const group = new THREE.Group();
  const shellMat = new THREE.MeshStandardMaterial({ color: 0x262c33, roughness: 0.62, metalness: 0.4 });
  const panelMat = new THREE.MeshStandardMaterial({ color: 0x2c343c, roughness: 0.58, metalness: 0.4 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x4b5661, roughness: 0.5, metalness: 0.55 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x11151a, roughness: 0.85, metalness: 0.15 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1c2126, roughness: 0.92, metalness: 0.05 });
  const harnessMat = new THREE.MeshStandardMaterial({ color: 0x5c5236, roughness: 0.95 });
  const stripMat = new THREE.MeshBasicMaterial({ color: 0x6dffa6, toneMapped: false });
  const tex = panelTextures();

  // Luz corta para que la cabina no sea una losa negra
  const fill = new THREE.PointLight(0xb7d2ff, 0.55, 2.6, 1.6);
  fill.position.set(0, 0.12, 0.05);
  group.add(fill);

  // ---------- Panel de instrumentos (inclinado hacia el piloto) ----------
  const dash = new THREE.Group();
  dash.position.set(0, -0.46, -0.66);
  dash.rotation.x = -0.2;
  group.add(dash);

  const slab = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.58, 0.12), panelMat);
  slab.position.z = -0.06;
  dash.add(slab);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.74, 0.55), new THREE.MeshStandardMaterial({ map: tex.main, roughness: 0.62, metalness: 0.3 }));
  face.position.z = 0.001;
  dash.add(face);

  // Pantallas MFD
  const mfdW = 320;
  const mfdH = 240;
  const radarCanvas = document.createElement('canvas');
  radarCanvas.width = mfdW;
  radarCanvas.height = mfdH;
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = mfdW;
  mapCanvas.height = mfdH;
  const radarTex = new THREE.CanvasTexture(radarCanvas);
  const mapTex = new THREE.CanvasTexture(mapCanvas);
  radarTex.colorSpace = THREE.SRGBColorSpace;
  mapTex.colorSpace = THREE.SRGBColorSpace;
  const mfdMatL = new THREE.MeshBasicMaterial({ map: radarTex, toneMapped: false });
  const mfdMatR = new THREE.MeshBasicMaterial({ map: mapTex, toneMapped: false });
  const mfdGeo = new THREE.PlaneGeometry(0.34, 0.255);
  for (const [x, mat] of [[-0.42, mfdMatL], [0.42, mfdMatR]]) {
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.335, 0.04), darkMat);
    bezel.position.set(x, 0.0, 0.02);
    dash.add(bezel);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.395, 0.31, 0.046), trimMat);
    frame.position.set(x, 0.0, 0.021);
    dash.add(frame);
    const scr = new THREE.Mesh(mfdGeo, mat);
    scr.position.set(x, 0.0, 0.046);
    dash.add(scr);
    const btnGeo = new THREE.BoxGeometry(0.028, 0.016, 0.018);
    for (let i = 0; i < 5; i++) {
      const bx = x - 0.136 + i * 0.068;
      const top = new THREE.Mesh(btnGeo, panelMat);
      top.position.set(bx, 0.155, 0.04);
      dash.add(top);
      const bot = new THREE.Mesh(btnGeo, panelMat);
      bot.position.set(bx, -0.155, 0.04);
      dash.add(bot);
    }
    for (let i = 0; i < 3; i++) {
      const by = -0.08 + i * 0.08;
      for (const sx of [-1, 1]) {
        const sb = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.028, 0.018), panelMat);
        sb.position.set(x + sx * 0.192, by, 0.04);
        dash.add(sb);
      }
    }
    const glow = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.006, 0.01), stripMat);
    glow.position.set(x, 0.165, 0.03);
    dash.add(glow);
  }

  // Columna central: pantalla de radio + indicadores redondos
  const radioTex = new THREE.CanvasTexture(radioTexture());
  radioTex.colorSpace = THREE.SRGBColorSpace;
  const radioFrame = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.04), darkMat);
  radioFrame.position.set(0, 0.005, 0.02);
  dash.add(radioFrame);
  const radio = new THREE.Mesh(new THREE.PlaneGeometry(0.185, 0.185), new THREE.MeshBasicMaterial({ map: radioTex, toneMapped: false }));
  radio.position.set(0, 0.05, 0.043);
  dash.add(radio);
  const gaugeTex = new THREE.CanvasTexture(gaugeTexture());
  gaugeTex.colorSpace = THREE.SRGBColorSpace;
  const gauges = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), new THREE.MeshBasicMaterial({ map: gaugeTex, toneMapped: false }));
  gauges.position.set(0, -0.135, 0.043);
  dash.add(gauges);

  // Luces de aviso en los extremos del panel
  const warn = [0xff5a4a, 0xffc247, 0x6dffa6, 0x8fb6ff, 0xff8a4a];
  for (let i = 0; i < 5; i++) {
    for (const sx of [-1, 1]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.016, 0.012), new THREE.MeshBasicMaterial({ color: warn[i], toneMapped: false }));
      l.position.set(sx * 0.7, 0.2 - i * 0.05, 0.006);
      dash.add(l);
    }
  }

  // ---------- Capota (glareshield) con visera y proyector del HUD ----------
  const glareshield = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.075, 0.46), darkMat);
  glareshield.position.set(0, -0.155, -0.72);
  glareshield.rotation.x = 0.16;
  group.add(glareshield);
  const hoodLip = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.035, 0.06), trimMat);
  hoodLip.position.set(0, -0.185, -0.5);
  group.add(hoodLip);
  for (const sx of [-1, 1]) {
    const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.11, 0.3), shellMat);
    cowl.position.set(sx * 0.74, -0.11, -0.5);
    cowl.rotation.z = sx * 0.28;
    group.add(cowl);
  }
  const projector = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.055, 0.12), darkMat);
  projector.position.set(0, -0.12, -0.56);
  group.add(projector);
  const projGlass = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.004), new THREE.MeshBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: 0.45, toneMapped: false }));
  projGlass.position.set(0, -0.09, -0.5);
  projGlass.rotation.x = -0.6;
  group.add(projGlass);

  // ---------- HUD en el cristal (combiner) ----------
  const hudCanvas = document.createElement('canvas');
  hudCanvas.width = HUD_TEX_SIZE;
  hudCanvas.height = HUD_TEX_SIZE;
  const hudTex = new THREE.CanvasTexture(hudCanvas);
  hudTex.colorSpace = THREE.SRGBColorSpace;
  // Nítido al ampliarse: filtrado lineal simple, sin mipmaps y con anisotropía.
  hudTex.minFilter = THREE.LinearFilter;
  hudTex.magFilter = THREE.LinearFilter;
  hudTex.generateMipmaps = false;
  hudTex.anisotropy = 8;
  const hudMat = new THREE.MeshBasicMaterial({ map: hudTex, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, blending: THREE.NormalBlending, opacity: 1 });
  const hudGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.66, 0.5), hudMat);
  hudGlass.position.set(0, -0.03, -0.94);
  hudGlass.rotation.x = 0.11;
  hudGlass.renderOrder = 20;
  group.add(hudGlass);

  // ---------- Consolas laterales con palancas ----------
  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.5, 1.15), shellMat);
    side.position.set(sx * 0.86, -0.62, -0.38);
    side.rotation.z = sx * 0.32;
    group.add(side);
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.9), new THREE.MeshStandardMaterial({ map: tex.side, roughness: 0.7, metalness: 0.25 }));
    pad.position.set(sx * 0.782, -0.384, -0.38);
    pad.rotation.order = 'ZXY';
    pad.rotation.set(-Math.PI / 2, 0, sx * 0.32);
    group.add(pad);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.075, 1.35), trimMat);
    rail.position.set(sx * 0.74, -0.26, -0.42);
    group.add(rail);
    const rubber = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.03, 1.3), seatMat);
    rubber.position.set(sx * 0.74, -0.215, -0.42);
    group.add(rubber);
  }
  // Palanca de gases (izquierda) y palanca de mando (derecha)
  const throttle = new THREE.Group();
  const tBase = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.3), darkMat);
  throttle.add(tBase);
  for (const dz of [-0.06, 0.06]) {
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.16, 0.045), trimMat);
    lever.position.set(0, 0.085, dz);
    lever.rotation.x = -0.22;
    throttle.add(lever);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.065, 0.06), seatMat);
    grip.position.set(0, 0.175, dz - 0.02);
    throttle.add(grip);
  }
  throttle.position.set(-0.62, -0.38, -0.34);
  group.add(throttle);
  const stick = new THREE.Group();
  const sBase = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.05, 10), darkMat);
  sBase.rotation.x = Math.PI / 2;
  stick.add(sBase);
  const sBoot = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.04, 0.16, 8), seatMat);
  sBoot.rotation.x = Math.PI / 2;
  sBoot.position.z = 0.07;
  stick.add(sBoot);
  const sGrip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 0.07), darkMat);
  sGrip.position.set(0, 0.035, 0.16);
  sGrip.rotation.x = 0.25;
  stick.add(sGrip);
  stick.position.set(0.42, -0.52, -0.36);
  group.add(stick);

  // ---------- Asiento eyector: refuerzos, reposacabezas y arnés ----------
  for (const sx of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.34, 0.26), seatMat);
    cheek.position.set(sx * 0.285, -0.06, -0.12);
    cheek.rotation.z = sx * 0.07;
    group.add(cheek);
    const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 0.62), seatMat);
    bolster.position.set(sx * 0.42, -0.62, -0.18);
    group.add(bolster);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.33, 0.02), harnessMat);
    belt.position.set(sx * 0.25, -0.16, -0.255);
    belt.rotation.z = sx * 0.06;
    belt.rotation.x = -0.08;
    group.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.045, 0.03), trimMat);
    buckle.position.set(sx * 0.235, -0.31, -0.26);
    group.add(buckle);
  }
  const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.07), seatMat);
  headrest.position.set(0, 0.06, 0.05);
  group.add(headrest);

  // ---------- Cúpula: arco frontal, montantes y espejos ----------
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.009, 8, 44, Math.PI), trimMat);
  bow.position.set(0, -0.03, -0.98);
  bow.scale.set(1.08, 0.94, 1);
  group.add(bow);
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.95, 8), trimMat);
    post.position.set(sx * 0.79, -0.18, -0.62);
    post.rotation.x = -0.42;
    post.rotation.z = sx * 0.13;
    group.add(post);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.12), shellMat);
    foot.position.set(sx * 0.76, -0.31, -0.3);
    group.add(foot);
  }
  const bowMid = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, 0.05), trimMat);
  bowMid.position.set(0, 0.69, -0.98);
  group.add(bowMid);

  // Espejos retrovisores en los montantes
  const mirrorRT = new THREE.WebGLRenderTarget(192, 84, { depthBuffer: true });
  mirrorRT.texture.colorSpace = THREE.SRGBColorSpace;
  const mirrorFallback = (() => {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 42;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 42);
    gr.addColorStop(0, '#3d6fa6');
    gr.addColorStop(0.5, '#a9c4dd');
    gr.addColorStop(0.53, '#3f6a86');
    gr.addColorStop(1, '#163851');
    g.fillStyle = gr;
    g.fillRect(0, 0, 96, 42);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const mirrorMat = new THREE.MeshBasicMaterial({ map: mirrorRT.texture, toneMapped: false });
  for (const sx of [-1, 1]) {
    // Espejo retrovisor pequeño, colgado del arco de la cúpula y orientado al piloto
    const mx = sx * 0.715;
    const my = 0.42;
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.028), darkMat);
    housing.position.set(mx, my, -0.965);
    housing.rotation.y = -sx * 0.34;
    housing.rotation.x = -0.06;
    group.add(housing);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.104, 0.034), mirrorMat);
    glass.position.set(mx - sx * 0.005, my, -0.95);
    glass.rotation.y = -sx * 0.34;
    glass.rotation.x = -0.06;
    group.add(glass);
  }
  const rearCam = new THREE.PerspectiveCamera(58, 192 / 84, 1, 7000);

  let mfdTimer = 0;
  let mirrorFrame = 0;
  let mirrorsOn = true;
  const ctxR = radarCanvas.getContext('2d');
  const ctxM = mapCanvas.getContext('2d');
  const ctxH = hudCanvas.getContext('2d');

  function updateMFD(d, time, dt) {
    mfdTimer -= dt;
    if (mfdTimer > 0) return;
    mfdTimer = 0.08;
    drawRadar(ctxR, mfdW, mfdH, d, time);
    drawMap(ctxM, mfdW, mfdH, d);
    radarTex.needsUpdate = true;
    mapTex.needsUpdate = true;
  }

  function updateHUD(h) {
    drawCockpitHud(ctxH, h);
    hudTex.needsUpdate = true;
  }

  /** Renderiza la vista trasera en los espejos. */
  function renderMirrors(renderer, scene, playerPos, playerQuat) {
    if (!mirrorsOn) return;
    mirrorFrame++;
    if (mirrorFrame % 3 !== 0) return;
    const prevTone = renderer.toneMapping;
    const prevTarget = renderer.getRenderTarget();
    const wasVisible = group.visible;
    const prevCockpit = wasVisible;
    group.visible = false;
    rearCam.position.copy(playerPos);
    rearCam.position.y += 0.15;
    rearCam.quaternion.copy(playerQuat);
    rearCam.rotateY(Math.PI);
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = true;
    renderer.setRenderTarget(mirrorRT);
    renderer.clear();
    renderer.render(scene, rearCam);
    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = prevAutoClear;
    renderer.toneMapping = prevTone;
    group.visible = prevCockpit;
  }

  return {
    group,
    rearCam,
    updateMFD,
    updateHUD,
    renderMirrors,
    setMirrors(on) {
      mirrorsOn = on;
      mirrorMat.map = on ? mirrorRT.texture : mirrorFallback;
      mirrorMat.needsUpdate = true;
    },
    forceMFD() {
      mfdTimer = 0;
    },
  };
}
