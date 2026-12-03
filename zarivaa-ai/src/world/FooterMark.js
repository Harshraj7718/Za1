// Footer: the ligature as a glowing 3D "zari thread" with the orange dot,
// floating over a fading grid plane. It tilts toward the cursor.
import * as THREE from 'three';
import { normalisedLigature, normalisedStub, toLig, DOT, LIG, LIGATURE_WIDTH } from '../brand/logo.js';

export class FooterMark {
  constructor(container) {
    this.el = container;
    this.visible = false;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.el.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    this.camera.position.set(0, 1.2, 9);

    const pts = normalisedLigature(160).map((p) => new THREE.Vector3(p.x * 2, -p.y * 2, 0));
    const curve = new THREE.CatmullRomCurve3(pts);
    this.mark = new THREE.Group();
    const thread = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 400, (LIGATURE_WIDTH / 2 / LIG.s) * 2, 24, false), // the logo's stroke weight
      new THREE.MeshPhysicalMaterial({ color: '#79d900', emissive: '#2f5a00', roughness: 0.28, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.2 })
    );
    const capGeo = new THREE.SphereGeometry((LIGATURE_WIDTH / 2 / LIG.s) * 2, 24, 16);
    [pts[0], pts[pts.length - 1]].forEach((p) => { const c = new THREE.Mesh(capGeo, thread.material); c.position.copy(p); this.mark.add(c); });
    const dot = new THREE.Mesh(
      new THREE.SphereGeometry((DOT.r / LIG.s) * 2, 48, 32),
      new THREE.MeshStandardMaterial({ color: '#ff9100', emissive: '#ff7a00', emissiveIntensity: 0.6, roughness: 0.35 })
    );
    const dn = toLig(DOT.x, DOT.y);
    dot.position.set(dn.x * 2, -dn.y * 2, 0.1);
    // the top of the stem, above the arm
    const stubPts = normalisedStub(6).map((p) => new THREE.Vector3(p.x * 2, -p.y * 2, 0));
    const stub = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(stubPts), 12, (LIGATURE_WIDTH / 2 / LIG.s) * 2, 24, false), thread.material);
    this.mark.add(stub);
    this.dot = dot;
    this.mark.add(thread, dot);
    this.mark.position.y = 0.55;
    this.mark.scale.setScalar(0.55);
    this.scene.add(this.mark);

    // grid floor
    const grid = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: { value: 0 } },
      vertexShader: `varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec3 vP;
        void main(){
          vec2 g = abs(fract(vP.xy * 1.0 - 0.5) - 0.5) / fwidth(vP.xy * 1.0);
          float line = 1.0 - min(min(g.x, g.y), 1.0);
          float fade = smoothstep(12.0, 1.0, length(vP.xy));
          float pulse = smoothstep(0.4, 0.0, abs(length(vP.xy) - mod(uTime * 2.5, 14.0))) * 0.8;
          vec3 col = mix(vec3(0.95,0.94,0.9), vec3(0.48,0.83,0.0), pulse);
          gl_FragColor = vec4(col, (line * 0.22 + pulse * line) * fade);
        }`,
    }));
    grid.rotation.x = -Math.PI / 2;
    grid.position.y = -1.4;
    this.grid = grid;
    this.scene.add(grid);

    this.scene.add(new THREE.HemisphereLight('#f2f1eb', '#0e0f0c', 1.1));
    const key = new THREE.DirectionalLight('#ffffff', 2.2); key.position.set(-3, 4, 5); this.scene.add(key);
    const rim = new THREE.PointLight('#79d900', 30, 20); rim.position.set(3, -1, -2); this.scene.add(rim);
    const warm = new THREE.PointLight('#ff9100', 18, 12); warm.position.set(2, 3, 2); this.scene.add(warm);

    this.mouse = new THREE.Vector2();
    window.addEventListener('pointermove', (e) => this.mouse.set(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5), { passive: true });
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  resize() {
    const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.position.z = w < 700 ? 14 : 10;
    this.camera.updateProjectionMatrix();
  }

  setVisible(v) { this.visible = v; }

  update(t) {
    this.mark.rotation.y += ((this.mouse.x * 0.9 + Math.sin(t * 0.4) * 0.25) - this.mark.rotation.y) * 0.05;
    this.mark.rotation.x += ((this.mouse.y * 0.4) - this.mark.rotation.x) * 0.05;
    this.mark.position.y = 0.55 + Math.sin(t * 1.1) * 0.08;
    this.dot.position.z = 0.1 + Math.sin(t * 1.7) * 0.12;
    this.grid.material.uniforms.uTime.value = t;
    this.camera.lookAt(0, 0.2, 0);
    this.renderer.render(this.scene, this.camera);
  }
}
