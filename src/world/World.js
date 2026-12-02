// Renderer, scene, camera and lighting.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export class World {
  constructor(canvas, settings) {
    this.canvas = canvas;
    this.settings = settings;
    const quality = this.resolveQuality();
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low', powerPreference: 'high-performance', stencil: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xa9d4ee);
    this.scene.fog = new THREE.Fog(0xcfe3ec, 80, 190);
    // Soft studio-style reflections for every PBR material (glossy floors, metal, glass, packaging).
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = this.envMap;
      this.scene.environmentIntensity = 0.42;
      pmrem.dispose();
    } catch (err) {
      console.warn('environment map unavailable', err);
    }
    this.buildSky();

    this.camera = new THREE.PerspectiveCamera(settings.fov || 70, 1, 0.05, 260);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.hemi = new THREE.HemisphereLight(0xfdfbf5, 0x7d7264, 1.05);
    this.scene.add(this.hemi);
    this.ambient = new THREE.AmbientLight(0xfff6ea, 0.25);
    this.scene.add(this.ambient);
    this.sun = new THREE.DirectionalLight(0xffeccc, 2.1);
    this.sun.position.set(25, 45, 18);
    this.sun.target.position.set(0, 0, -12);
    this.scene.add(this.sun, this.sun.target);
    const sc = this.sun.shadow.camera;
    sc.left = -34;
    sc.right = 34;
    sc.top = 34;
    sc.bottom = -34;
    sc.near = 5;
    sc.far = 120;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;

    this.applyQuality();
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resolveQuality() {
    const q = this.settings.quality;
    if (q && q !== 'auto') return q;
    const mobile = matchMedia('(pointer: coarse)').matches;
    return mobile ? 'low' : 'high';
  }

  applyQuality() {
    const q = this.resolveQuality();
    this.quality = q;
    const dpr = window.devicePixelRatio || 1;
    this.renderer.setPixelRatio(Math.min(dpr, q === 'high' ? 2 : q === 'medium' ? 1.5 : 1));
    const shadows = q === 'high' || q === 'medium';
    this.renderer.shadowMap.enabled = shadows;
    this.sun.castShadow = shadows;
    const size = q === 'high' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      if (this.sun.shadow.map) {
        this.sun.shadow.map.dispose();
        this.sun.shadow.map = null;
      }
    }
    this.scene.traverse((o) => {
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => (m.needsUpdate = true));
      }
    });
    this.resize();
  }

  setFov(f) {
    this.camera.fov = f;
    this.camera.updateProjectionMatrix();
  }

  // 0..1 day progress -> sky tint
  setDaylight(t, open) {
    const day = new THREE.Color(0x9fd3f5);
    const dusk = new THREE.Color(0xf4a46a);
    const night = new THREE.Color(0x1b2440);
    let c;
    if (t < 0.75) c = day;
    else if (t < 0.9) c = day.clone().lerp(dusk, (t - 0.75) / 0.15);
    else c = dusk.clone().lerp(night, Math.min(1, (t - 0.9) / 0.1));
    const top = c.clone().multiplyScalar(0.78);
    const horizon = c.clone().lerp(new THREE.Color(0xfff4e0), t < 0.85 ? 0.45 : 0.2);
    if (this.sky) {
      this.sky.material.uniforms.top.value.copy(top);
      this.sky.material.uniforms.bottom.value.copy(horizon);
    }
    this.scene.background.copy(horizon);
    this.scene.fog.color.copy(horizon);
    const k = t < 0.85 ? 1 : Math.max(0.35, 1 - (t - 0.85) * 4);
    this.sun.intensity = 2.1 * k;
    this.sun.color.setHex(t < 0.8 ? 0xffeccc : 0xffb27a);
    this.hemi.intensity = 1.05 * (0.75 + 0.25 * k);
    void open;
  }

  buildSky() {
    const geo = new THREE.SphereGeometry(220, 32, 16);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { top: { value: new THREE.Color(0x5f9fd6) }, bottom: { value: new THREE.Color(0xe8f1f2) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 bottom; varying vec3 vP;
void main(){ float h = clamp(vP.y * 1.6, 0.0, 1.0); gl_FragColor = vec4(mix(bottom, top, pow(h, 0.7)), 1.0);
#include <colorspace_fragment>
}`,    });
    this.sky = new THREE.Mesh(geo, mat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);
  }

  followSky(pos) {
    if (this.sky) this.sky.position.copy(pos);
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
