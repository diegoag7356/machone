// Cabina 3D: paneles con desgaste, HUD verde en el cristal, dos MFD vivos (radar y mapa),
// pantalla de radio/datos, indicadores con agujas reales, cristal con reflejos, espejos y
// elementos animados (palancas, asiento, luces de aviso).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawRadar, drawMap, drawGauges, drawRadio, panelTextures } from './cockpit-displays.js';
import { drawCockpitHud, HUD_TEX_SIZE } from './cockpit-hud.js';

// Textura de desgaste para el interior (arañazos, polvo y remaches).
let _wearTex = null;
function interiorWear() {
  if (_wearTex) return _wearTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#c4c4c4';
  g.fillRect(0, 0, 256, 256);
  let seed = 991;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 140; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const r = 3 + rnd() * 18;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${rnd() < 0.5 ? 255 : 30},${rnd() < 0.5 ? 255 : 30},${rnd() < 0.5 ? 255 : 32},${0.03 + rnd() * 0.07})`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  }
  g.strokeStyle = 'rgba(255,255,255,0.22)';
  g.lineWidth = 1;
  for (let i = 0; i < 26; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rnd() - 0.5) * 60, y + (rnd() - 0.5) * 14);
    g.stroke();
  }
  g.fillStyle = 'rgba(30,30,30,0.35)';
  for (let y = 12; y < 256; y += 28) for (let x = 10; x < 256; x += 30) g.fillRect(x, y, 2.4, 2.4);
  _wearTex = new THREE.CanvasTexture(c);
  _wearTex.wrapS = THREE.RepeatWrapping;
  _wearTex.wrapT = THREE.RepeatWrapping;
  _wearTex.colorSpace = THREE.SRGBColorSpace;
  return _wearTex;
}

// Suciedad del cristal: polvo, chorretones y marcas de dedos en los bordes (el centro queda limpio).
let _glassDirt = null;
function glassDirt() {
  if (_glassDirt) return _glassDirt;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgb(64,64,64)';
  g.fillRect(0, 0, 256, 128);
  let seed = 4241;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const veil = g.createRadialGradient(128, 78, 26, 128, 78, 150);
  veil.addColorStop(0, 'rgba(64,64,64,0)');
  veil.addColorStop(1, 'rgba(214,214,214,0.6)');
  g.fillStyle = veil;
  g.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 26; i++) {
    const x = rnd() * 256;
    const y = rnd() * 46;
    const len = 18 + rnd() * 62;
    const dx = (rnd() - 0.5) * 12;
    const lg = g.createLinearGradient(x, y, x + dx, y + len);
    lg.addColorStop(0, 'rgba(238,238,238,0.34)');
    lg.addColorStop(1, 'rgba(238,238,238,0)');
    g.strokeStyle = lg;
    g.lineWidth = 0.8 + rnd() * 1.8;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + dx, y + len);
    g.stroke();
  }
  for (let i = 0; i < 16; i++) {
    g.strokeStyle = `rgba(240,240,240,${0.1 + rnd() * 0.16})`;
    g.lineWidth = 1.2;
    g.beginPath();
    g.ellipse(rnd() * 256, 20 + rnd() * 88, 4 + rnd() * 9, 7 + rnd() * 12, rnd() * 3, 0, Math.PI * 2);
    g.stroke();
  }
  for (let i = 0; i < 170; i++) {
    g.fillStyle = `rgba(232,232,232,${0.08 + rnd() * 0.2})`;
    g.fillRect(rnd() * 256, rnd() * 128, 1 + rnd() * 1.5, 1 + rnd() * 1.5);
  }
  _glassDirt = new THREE.CanvasTexture(c);
  return _glassDirt;
}

export function createCockpit() {
  const group = new THREE.Group();
  const wear = interiorWear();
  const shellMat = new THREE.MeshStandardMaterial({ color: 0x2b323a, roughness: 0.58, metalness: 0.42, map: wear, envMapIntensity: 0.9 });
  const panelMat = new THREE.MeshStandardMaterial({ color: 0x343d46, roughness: 0.55, metalness: 0.42, map: wear, envMapIntensity: 0.9 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x56626e, roughness: 0.42, metalness: 0.62, envMapIntensity: 1.1 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x11151a, roughness: 0.85, metalness: 0.15 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1c2126, roughness: 0.9, metalness: 0.05, map: wear });
  const harnessMat = new THREE.MeshStandardMaterial({ color: 0x5c5236, roughness: 0.95 });
  const stripMat = new THREE.MeshBasicMaterial({ color: 0x6dffa6, toneMapped: false });
  const hazardMat = new THREE.MeshStandardMaterial({ color: 0xe2b33c, roughness: 0.6, metalness: 0.2 });
  const tex = panelTextures();

  // Luz corta para que la cabina no sea una losa negra (cálida + azulada)
  const fill = new THREE.PointLight(0xb7d2ff, 0.62, 2.8, 1.6);
  fill.position.set(0, 0.12, 0.05);
  group.add(fill);
  const glowLight = new THREE.PointLight(0x6dffa6, 0.28, 1.7, 1.8);
  glowLight.position.set(0, -0.28, -0.62);
  group.add(glowLight);

  // ---------- Panel de instrumentos (inclinado hacia el piloto) ----------
  const dash = new THREE.Group();
  dash.position.set(0, -0.46, -0.66);
  dash.rotation.x = -0.2;
  group.add(dash);

  const slab = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.58, 0.12), panelMat);
  slab.position.z = -0.06;
  dash.add(slab);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.74, 0.55), new THREE.MeshStandardMaterial({ map: tex.main, roughness: 0.58, metalness: 0.32, envMapIntensity: 0.8 }));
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
  radarTex.minFilter = THREE.LinearFilter;
  mapTex.minFilter = THREE.LinearFilter;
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

  // Columna central: pantalla de radio viva + indicadores redondos vivos
  const radioCanvas = document.createElement('canvas');
  radioCanvas.width = 256;
  radioCanvas.height = 256;
  const gaugeCanvas = document.createElement('canvas');
  gaugeCanvas.width = 256;
  gaugeCanvas.height = 128;
  const radioTex = new THREE.CanvasTexture(radioCanvas);
  const gaugeTex = new THREE.CanvasTexture(gaugeCanvas);
  radioTex.colorSpace = THREE.SRGBColorSpace;
  gaugeTex.colorSpace = THREE.SRGBColorSpace;
  radioTex.minFilter = THREE.LinearFilter;
  gaugeTex.minFilter = THREE.LinearFilter;
  const radioFrame = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.04), darkMat);
  radioFrame.position.set(0, 0.005, 0.02);
  dash.add(radioFrame);
  const radio = new THREE.Mesh(new THREE.PlaneGeometry(0.185, 0.185), new THREE.MeshBasicMaterial({ map: radioTex, toneMapped: false }));
  radio.position.set(0, 0.05, 0.043);
  dash.add(radio);
  const gaugeBezel = new THREE.Mesh(new THREE.BoxGeometry(0.215, 0.112, 0.036), darkMat);
  gaugeBezel.position.set(0, -0.135, 0.018);
  dash.add(gaugeBezel);
  const gauges = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), new THREE.MeshBasicMaterial({ map: gaugeTex, toneMapped: false }));
  gauges.position.set(0, -0.135, 0.043);
  dash.add(gauges);

  // Luces de aviso en los extremos del panel (algunas vivas)
  const liveLights = {};
  const lightMeshes = [];
  const warnDefs = [
    ['master', 0xff5a4a, -0.83, 0.2],
    ['ab', 0xffc247, -0.83, 0.15],
    ['lock', 0x6dffa6, -0.83, 0.1],
    ['missile', 0xff3b2f, 0.83, 0.2],
    ['stall', 0xff8a4a, 0.83, 0.15],
    ['gear', 0x8fb6ff, 0.83, 0.1],
  ];
  for (const [key, col, x, y] of warnDefs) {
    const mat = new THREE.MeshBasicMaterial({ color: col, toneMapped: false, transparent: true, opacity: 0.22 });
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.018, 0.012), mat);
    l.position.set(x, y, 0.006);
    dash.add(l);
    liveLights[key] = mat;
    lightMeshes.push(l);
  }
  // Pilotos fijos: color ya mezclado con el panel (opacos y con material compartido por color → se fusionan)
  const annMats = [0xffc247, 0x6dffa6, 0x8fb6ff, 0xff8a4a].map((c) => {
    const col = new THREE.Color(c).multiplyScalar(0.4).add(new THREE.Color(0x343d46).multiplyScalar(0.6));
    return new THREE.MeshBasicMaterial({ color: col, toneMapped: false });
  });
  for (let i = 0; i < 4; i++) {
    for (const sx of [-1, 1]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.016, 0.012), annMats[i]);
      l.position.set(sx * 0.72, 0.2 - i * 0.05, 0.006);
      dash.add(l);
    }
  }
  // Teclado de interruptores bajo la pantalla de radio
  const swGeo = new THREE.BoxGeometry(0.02, 0.028, 0.016);
  for (let i = 0; i < 4; i++) {
    for (const sx of [-1, 1]) {
      const sw = new THREE.Mesh(swGeo, i % 2 ? hazardMat : trimMat);
      sw.position.set(sx * (0.06 + i * 0.0) + sx * 0.0 + sx * (i * 0.0), -0.255, 0.04);
      sw.position.x = sx * (0.03 + i * 0.045) * (sx > 0 ? 1 : -1);
      dash.add(sw);
    }
  }

  // ---------- Capota (glareshield) con visera y proyector del HUD ----------
  const glareshield = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.075, 0.46), darkMat);
  glareshield.position.set(0, -0.155, -0.72);
  glareshield.rotation.x = 0.16;
  group.add(glareshield);
  // canto acolchado y remaches de la visera
  const pad = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.022, 0.06), new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 0.95, metalness: 0.05 }));
  pad.position.set(0, -0.135, -0.5);
  group.add(pad);
  for (let i = -4; i <= 4; i++) {
    const rv = new THREE.Mesh(new THREE.SphereGeometry(0.011, 5, 4), trimMat);
    rv.position.set(i * 0.2, -0.12, -0.505);
    group.add(rv);
  }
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
  const projGlass = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.014, 0.004), new THREE.MeshBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: 0.3, toneMapped: false }));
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

  // Fogonazo cálido en el cristal al derribar (degradado suave, sin bordes)
  const fc = document.createElement('canvas');
  fc.width = fc.height = 64;
  const fg = fc.getContext('2d');
  const fgr = fg.createRadialGradient(32, 32, 2, 32, 32, 32);
  fgr.addColorStop(0, 'rgba(255,255,255,1)');
  fgr.addColorStop(0.45, 'rgba(255,255,255,0.42)');
  fgr.addColorStop(1, 'rgba(255,255,255,0)');
  fg.fillStyle = fgr;
  fg.fillRect(0, 0, 64, 64);
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffd49a, map: new THREE.CanvasTexture(fc), transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const killFlashPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 1.4), flashMat);
  killFlashPlane.position.set(0, -0.05, -0.9);
  killFlashPlane.renderOrder = 21;
  group.add(killFlashPlane);

  // ---------- Consolas laterales con palancas ----------
  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.5, 1.15), shellMat);
    side.position.set(sx * 0.86, -0.62, -0.38);
    side.rotation.z = sx * 0.32;
    group.add(side);
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.9), new THREE.MeshStandardMaterial({ map: tex.side, roughness: 0.7, metalness: 0.25, envMapIntensity: 0.7 }));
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
  // Palanca de gases (izquierda) — se mueve con el acelerador
  const throttle = new THREE.Group();
  const tBase = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.3), darkMat);
  throttle.add(tBase);
  const levers = [];
  for (const dz of [-0.06, 0.06]) {
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.16, 0.045), trimMat);
    lever.position.set(0, 0.085, dz);
    lever.rotation.x = -0.22;
    throttle.add(lever);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.065, 0.06), seatMat);
    grip.position.set(0, 0.175, dz - 0.02);
    throttle.add(grip);
    const btn = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.022, 0.022), hazardMat);
    btn.position.set(0, 0.212, dz - 0.02);
    throttle.add(btn);
    levers.push(lever, grip, btn);
  }
  throttle.position.set(-0.62, -0.38, -0.34);
  group.add(throttle);
  // Palanca de mando (derecha) — se inclina con cabeceo/alabeo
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
  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.03, 0.02), hazardMat);
  trigger.position.set(0, 0.075, 0.12);
  stick.add(trigger);
  stick.position.set(0.42, -0.52, -0.36);
  group.add(stick);

  // ---------- Asiento eyector: refuerzos, reposacabezas, arnés y asa de eyección ----------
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
  // asa de eyección (amarilla y negra) entre las rodillas
  const ejHandle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.014, 6, 12, Math.PI), hazardMat);
  ejHandle.position.set(0, -0.42, -0.3);
  ejHandle.rotation.x = Math.PI;
  group.add(ejHandle);
  // manguera de oxígeno y bolsa de mapas
  const hoseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.3, -0.02, -0.14),
    new THREE.Vector3(0.38, -0.2, -0.22),
    new THREE.Vector3(0.34, -0.42, -0.36),
    new THREE.Vector3(0.5, -0.55, -0.5),
  ]);
  const hose = new THREE.Mesh(new THREE.TubeGeometry(hoseCurve, 14, 0.016, 6, false), new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.9 }));
  group.add(hose);
  const mapCase = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.05), harnessMat);
  mapCase.position.set(-0.36, -0.42, -0.26);
  mapCase.rotation.z = 0.12;
  group.add(mapCase);
  // pedales del timón (abajo, solo visibles al mirar abajo)
  for (const sx of [-1, 1]) {
    const pedal = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.18), trimMat);
    pedal.position.set(sx * 0.18, -0.86, -0.64);
    pedal.rotation.x = -0.35;
    group.add(pedal);
  }

  // ---------- Cúpula: arco frontal, montantes, cristal con reflejos y espejos ----------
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
    // fijaciones del montante
    for (const ty of [-0.42, -0.02, 0.18]) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.024, 7), darkMat);
      bolt.position.set(sx * (0.79 + ty * 0.05), ty, -0.62 - (ty + 0.18) * 0.38);
      bolt.rotation.x = -0.42;
      group.add(bolt);
    }
  }
  const bowMid = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, 0.05), trimMat);
  bowMid.position.set(0, 0.69, -0.98);
  group.add(bowMid);

  // Cristal de la cúpula: refleja el cielo y el sol (scene.environment) con tinte azulado.
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x9cc6e8,
    metalness: 0.88,
    roughness: 0.06,
    transparent: true,
    opacity: 0.17,
    alphaMap: glassDirt(),
    depthWrite: false,
    envMapIntensity: 2.3,
    side: THREE.DoubleSide,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), glassMat);
  dome.scale.set(1.14, 1.08, 1.55);
  dome.position.set(0, 0.28, -0.3);
  dome.renderOrder = 6;
  group.add(dome);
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
  let liveTimer = 0;
  let mirrorFrame = 0;
  let mirrorsOn = true;
  const ctxR = radarCanvas.getContext('2d');
  const ctxM = mapCanvas.getContext('2d');
  const ctxH = hudCanvas.getContext('2d');
  const ctxRadio = radioCanvas.getContext('2d');
  const ctxGauge = gaugeCanvas.getContext('2d');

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
    // Pantallas vivas (radio/datos e indicadores) a 10 Hz
    liveTimer -= h.dt || 0.016;
    if (liveTimer <= 0 && h.throttle != null) {
      liveTimer = 0.1;
      drawGauges(ctxGauge, 256, 128, h);
      drawRadio(ctxRadio, 256, 256, h);
      gaugeTex.needsUpdate = true;
      radioTex.needsUpdate = true;
    }
    // Palancas animadas
    const thr = h.throttle ?? 0.8;
    throttle.position.z = -0.34 - thr * 0.07;
    for (const l of levers) l.rotation.x = -0.22 - thr * 0.24;
    stick.rotation.x = -(h.pitch || 0) * 0.22;
    stick.rotation.z = -(h.roll || 0) * 0.26;
    // Luces de aviso vivas
    const t = h.time || 0;
    const blink = Math.sin(t * 12) > 0;
    liveLights.master.opacity = (h.hpFrac != null && h.hpFrac < 0.35 && blink) || h.stalled ? 1 : 0;
    liveLights.ab.opacity = h.ab ? 1 : 0;
    liveLights.lock.opacity = h.locked ? 1 : 0;
    liveLights.missile.opacity = h.incoming ? (blink ? 1 : 0.2) : 0;
    liveLights.stall.opacity = h.stalled ? (blink ? 1 : 0.25) : 0;
    liveLights.gear.opacity = h.phase === 'launch' ? 1 : 0;
    // las luces apagadas no se dibujan (menos draw calls en cabina)
    for (const l of lightMeshes) l.visible = l.material.opacity > 0.01;
    // El proyector del HUD brilla más con postquemador
    projGlass.material.opacity = h.ab ? 0.5 : 0.28;
    // Fogonazo del cristal al derribar y tira de luces del panel con latido suave
    flashMat.opacity = (h.killFlash || 0) * 0.5;
    killFlashPlane.visible = flashMat.opacity > 0.01;
    const pulse = 0.84 + 0.16 * Math.sin(t * 5.2 + (h.ab ? 2.3 : 0));
    stripMat.color.setRGB(0.43 * pulse, pulse, 0.65 * pulse);
    fill.intensity = 0.62 + (h.hpFrac != null && h.hpFrac < 0.35 ? (blink ? 0.18 : 0) : 0);
    glowLight.intensity = 0.24 + (h.ab ? 0.12 : 0);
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

  // ---------- Fusión de piezas estáticas por material ----------
  // La cabina tenía ~250 mallas sueltas (tornillos, botones, remaches...). Al unirlas por
  // material en una sola geometría, la vista de cabina pasa de ~250 a ~20 draw calls
  // sin cambiar ni un pixel del resultado.
  group.updateMatrixWorld(true);
  const dyn = new Set([hudGlass, projGlass, dome, radio, gauges, killFlashPlane]);
  throttle.traverse((o) => dyn.add(o));
  stick.traverse((o) => dyn.add(o));
  for (const l of lightMeshes) dyn.add(l);
  const buckets = new Map();
  group.traverse((o) => {
    if (!o.isMesh || dyn.has(o)) return;
    const m = o.material;
    if (!m || m.transparent || Array.isArray(m)) return;
    if (!buckets.has(m)) buckets.set(m, []);
    buckets.get(m).push(o);
  });
  for (const [mat, list] of buckets) {
    if (list.length < 2) continue;
    const geos = [];
    for (const o of list) {
      const g = o.geometry.clone();
      g.applyMatrix4(o.matrixWorld);
      geos.push(g);
    }
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    for (const o of list) {
      o.parent.remove(o);
      o.geometry.dispose();
    }
    group.add(new THREE.Mesh(merged, mat));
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
