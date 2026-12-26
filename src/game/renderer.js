// Renderizador: WebGL 2, tone mapping ACES, sombras, bloom contenido y calidad adaptativa.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { getSkyEnv } from '../world/env.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';

/** Graduación de color: contraste suave en S, saturación, luces cálidas / sombras frías y viñeta. */
const GradeShader = {
  name: 'GradeShader',
  uniforms: {
    tDiffuse: { value: null },
    uLift: { value: new THREE.Vector3(0.004, 0.006, 0.016) },
    uGain: { value: new THREE.Vector3(1.035, 1.0, 0.965) },
    uContrast: { value: 1.07 },
    uSat: { value: 1.08 },
    uVignette: { value: 0.2 },
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform vec3 uLift, uGain;
    uniform float uContrast, uSat, uVignette;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec3 col = c.rgb;
      // contraste S alrededor del gris medio
      vec3 g = col - 0.5;
      col = col + g * (uContrast - 1.0) * (1.0 - abs(g) * 1.3);
      // saturación
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSat);
      // lift / gain: sombras frías, luces cálidas
      col = col * uGain + uLift * (1.0 - col);
      // viñeta
      float d = distance(vUv, vec2(0.5));
      col *= 1.0 - smoothstep(0.36, 0.86, d) * uVignette;
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), c.a);
    }`,
};

export class ViewRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    // Móvil/táctil: densidad de píxeles contenida y sin MSAA (FXAA del composer o nada) para mantener 60 fps.
    this.isTouch = false;
    try {
      this.isTouch = window.matchMedia('(pointer: coarse)').matches || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '');
    } catch {
      /* sin matchMedia */
    }
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !this.isTouch, powerPreference: 'high-performance', alpha: false });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.4, 34000);
    this.camera.position.set(0, 1200, 600);
    this.composer = null;
    this.bloomPass = null;
    this.world = null;
    this.quality = { tier: 'media', shadows: true, bloom: true, pixelRatio: 1.4, quality: 1 };
    this.gradePass = null;
    this.fxaaPass = null;
    this.runtimeScale = 1;
    this.fillLight = null;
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

  /** Densidad de píxeles efectiva: en táctil nunca pasa de ~1.15 (0.85 en baja, 0.65 en ahorro). */
  _basePixelRatio(q) {
    const dpr = window.devicePixelRatio || 1;
    if (this.isTouch) {
      const cap = q.tier === 'baja' ? (q.ahorro ? 0.65 : 0.85) : Math.min(q.pixelRatio, 1.15);
      return Math.min(dpr, cap);
    }
    return Math.min(dpr, q.pixelRatio);
  }

  setWorld(world, q) {
    this.world = world;
    this._worldAt = typeof performance !== 'undefined' ? performance.now() : 0;
    this.quality = q;
    this.runtimeScale = 1;
    this.renderer.setPixelRatio(this._basePixelRatio(q));
    // En calidad baja (sin bloom) se levanta un poco la exposición para que el metal no quede plano.
    const flat = q.tier === 'baja' || !q.bloom;
    this.renderer.toneMappingExposure = (world.exposure || 1) * (flat ? 1.06 : 1);
    // Tras una degradada automática hay que volver a activar sombras y bloom al empezar partida.
    this.renderer.shadowMap.enabled = !!q.shadows && world.shadows !== false;
    if (world.sun) world.sun.castShadow = !!(q.shadows && world.shadows !== false);
    this._tuneShadow();
    // Reflejos del cielo y del sol en el cristal y en el metal (entorno generado del cielo).
    try {
      const env = getSkyEnv(world.sky);
      if (env) {
        world.scene.environment = env;
        world.scene.environmentIntensity = flat ? (world.night ? 0.75 : 1.05) : world.night ? 0.55 : 0.85;
      }
    } catch {
      /* sin entorno: el juego sigue igual */
    }
    // Luz de relleno barata (sin sombras) para que la silueta del avión se lea contra el cielo
    // cuando no hay bloom ni sombras (calidad baja o degradada).
    if (!this.fillLight) {
      this.fillLight = new THREE.DirectionalLight(0xffd2a8, 0);
      this.fillLight.position.set(-0.4, 0.55, 0.75);
    }
    if (this.fillLight.parent !== world.scene) {
      world.scene.add(this.fillLight);
      world.scene.add(this.fillLight.target);
    }
    this.fillLight.intensity = flat ? 0.55 : 0;
    this._setupComposer();
  }

  /** Resolución y sesgo de la sombra según calidad; afina el ruido de sombra al tamaño del mapa. */
  _tuneShadow() {
    const sun = this.world && this.world.sun;
    if (!sun || !sun.shadow) return;
    const tier = this.quality.tier;
    const size = tier === 'alta' ? 2048 : tier === 'media' ? 1024 : 512;
    if (sun.shadow.mapSize.x !== size) {
      sun.shadow.mapSize.set(size, size);
      if (sun.shadow.map) {
        sun.shadow.map.dispose();
        sun.shadow.map = null;
      }
    }
    sun.shadow.normalBias = tier === 'alta' ? 1.6 : 2.2;
    sun.shadow.bias = -0.0006;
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
      this.gradePass = null;
      this.fxaaPass = null;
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
    // Después de OutputPass (ya en sRGB): graduación de color + antialiasing FXAA barato
    try {
      const grade = new ShaderPass(GradeShader);
      grade.uniforms.uVignette.value = this.world.night ? 0.26 : this.quality.tier === 'alta' ? 0.2 : 0.14;
      grade.uniforms.uSat.value = this.world.night ? 1.02 : 1.08;
      grade.uniforms.uContrast.value = this.world.night ? 1.1 : 1.07;
      composer.addPass(grade);
      this.gradePass = grade;
      const fxaa = new FXAAPass();
      composer.addPass(fxaa);
      this.fxaaPass = fxaa;
    } catch {
      /* si falla la graduación, seguimos con bloom + salida */
    }
    this.composer = composer;
  }

  /** Reduce carga en cliente (calidad automática): baja resolución y luego bloom/sombras. Devuelve si aplicó el paso. */
  degrade(step) {
    // Margen de calentamiento: no se degrada en los primeros segundos de partida.
    if (typeof performance !== 'undefined' && performance.now() - (this._worldAt || 0) < 3800) return false;
    if (step === 1) {
      this.runtimeScale = 0.8;
      this.renderer.setPixelRatio(this._basePixelRatio(this.quality) * this.runtimeScale);
      if (this.composer) this.composer.setPixelRatio(this.renderer.getPixelRatio());
    } else if (step === 2) {
      if (this.fillLight) this.fillLight.intensity = Math.max(this.fillLight.intensity, 0.45);
      if (this.bloomPass) this.bloomPass.enabled = false;
      if (this.world && this.world.sun) this.world.sun.castShadow = false;
      this.renderer.shadowMap.enabled = false;
      this.runtimeScale = 0.68;
      this.renderer.setPixelRatio(this._basePixelRatio(this.quality) * this.runtimeScale);
      if (this.composer) this.composer.setPixelRatio(this.renderer.getPixelRatio());
    } else if (step >= 3) {
      // Último recurso del auto-degrade: baja todavía más la resolución interna.
      this.runtimeScale = 0.58;
      this.renderer.setPixelRatio(this._basePixelRatio(this.quality) * this.runtimeScale);
      if (this.composer) this.composer.setPixelRatio(this.renderer.getPixelRatio());
    }
    return true;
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
