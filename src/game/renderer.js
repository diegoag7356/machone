// Renderizador: WebGL 2, tone mapping ACES, sombras, bloom contenido y calidad adaptativa.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { getSkyEnv } from '../world/env.js';

export class ViewRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', alpha: false });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.4, 34000);
    this.camera.position.set(0, 1200, 600);
    this.composer = null;
    this.bloomPass = null;
    this.world = null;
    this.quality = { tier: 'media', shadows: true, bloom: true, pixelRatio: 1.4 };
    this.runtimeScale = 1;
    // Detecta renderizado por software (SwiftShader, llvmpipe) para bajar la calidad automáticamente.
    let rendererName = '';
    try {
      const gl = this.renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) rendererName = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
    } catch {
      /* sin información del renderizador */
    }
    this.software = /swiftshader|llvmpipe|software|basic render/i.test(rendererName);
    this.rendererName = rendererName;
  }

  setWorld(world, q) {
    this.world = world;
    this.quality = q;
    this.runtimeScale = 1;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
    this.renderer.toneMappingExposure = world.exposure || 1;
    // Tras una degradada automática hay que volver a activar sombras y bloom al empezar partida.
    this.renderer.shadowMap.enabled = !!q.shadows;
    if (world.sun) world.sun.castShadow = q.shadows;
    // Reflejos del cielo y del sol en el cristal y en el metal (entorno generado del cielo).
    try {
      const env = getSkyEnv(world.sky);
      if (env) {
        world.scene.environment = env;
        world.scene.environmentIntensity = world.night ? 0.55 : 0.85;
      }
    } catch {
      /* sin entorno: el juego sigue igual */
    }
    this._setupComposer();
  }

  _setupComposer() {
    if (this.composer) {
      try {
        this.composer.dispose();
      } catch {
        /* ignorar */
      }
      this.composer = null;
      this.bloomPass = null;
    }
    if (!this.quality.bloom || !this.world) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const composer = new EffectComposer(this.renderer);
    composer.setPixelRatio(this.renderer.getPixelRatio());
    composer.setSize(w, h);
    composer.addPass(new RenderPass(this.world.scene, this.camera));
    const b = this.world.bloom || { strength: 0.35, radius: 0.5, threshold: 0.85 };
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(Math.round(w / 2), Math.round(h / 2)), b.strength, b.radius, b.threshold);
    composer.addPass(this.bloomPass);
    composer.addPass(new OutputPass());
    this.composer = composer;
  }

  /** Reduce carga en caliente (calidad automática): baja resolución y luego bloom/sombras. */
  degrade(step) {
    if (step === 1) {
      this.runtimeScale = 0.8;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.quality.pixelRatio) * this.runtimeScale);
      if (this.composer) this.composer.setPixelRatio(this.renderer.getPixelRatio());
    } else if (step === 2) {
      if (this.bloomPass) this.bloomPass.enabled = false;
      if (this.world && this.world.sun) this.world.sun.castShadow = false;
      this.renderer.shadowMap.enabled = false;
      this.runtimeScale = 0.68;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1) * this.runtimeScale);
      if (this.composer) this.composer.setPixelRatio(this.renderer.getPixelRatio());
    }
  }

  setSize(w, h) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
      this.composer.setSize(w, h);
    }
  }

  render(dt) {
    if (!this.world) return;
    if (this.composer && this.quality.bloom) this.composer.render(dt);
    else {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.world.scene, this.camera);
    }
  }
}
