// Philosophy section: an illustrated "audience tower" in the illoca manner.
// Scene is lit normally with real shadows, then a post pass maps luminance to
// three inks: paper cream (lit), lime (shadow, hatched) and charcoal (lines).
// Pure-red materials are colour-keyed to the brand orange.
import * as THREE from 'three';

export const FLOORS = ['Identity', 'Audience', 'Authority', 'Legacy', 'Business', 'Life'];
const FLOOR_H = 0.9;
// colours used as-is in screen space (no linear conversion)
const raw = (hex) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace);

export class Tower {
  constructor(container, labelLayer) {
    this.el = container;
    this.labelLayer = labelLayer;
    this.progress = 0;
    this.visible = false;

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setClearColor(0xffffff, 0);
    this.el.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    this.rt = new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType });

    const white = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const red = new THREE.MeshLambertMaterial({ color: 0xff0000 });
    const lineMat = new THREE.LineBasicMaterial({ color: 0x000000 });
    const addEdges = (mesh, parent = mesh) => {
      const l = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 25), lineMat);
      l.position.copy(mesh.position); l.rotation.copy(mesh.rotation); l.scale.copy(mesh.scale);
      parent === mesh ? mesh.add(new THREE.LineSegments(l.geometry, lineMat)) : parent.add(l);
    };
    const box = (w, h, d, mat = white) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.castShadow = m.receiveShadow = true;
      addEdges(m);
      return m;
    };

    // site disc (a paper plinth with a hand-drawn site line)
    const site = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 0.12, 96), white);
    site.position.y = -0.06; site.receiveShadow = true;
    addEdges(site);
    this.scene.add(site);
    const ring = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(Array.from({ length: 120 }, (_, i) => {
        const a = (i / 120) * Math.PI * 2; const r = 4.1 + Math.sin(a * 7) * 0.03;
        return new THREE.Vector3(Math.cos(a) * r, 0.005, Math.sin(a) * r);
      })), new THREE.LineDashedMaterial({ color: 0x000000, dashSize: 0.12, gapSize: 0.1 }));
    ring.computeLineDistances();
    this.scene.add(ring);

    // trees
    const trunk = new THREE.CylinderGeometry(0.04, 0.05, 0.4, 6);
    const crown = new THREE.IcosahedronGeometry(0.34, 0);
    [[-3, 1.6], [-2.6, -2.2], [2.9, 1.9], [3.2, -1.2], [-1.2, 3.2], [1.4, -3.3], [-3.5, -0.4]].forEach(([x, z], i) => {
      const g = new THREE.Group();
      const t = new THREE.Mesh(trunk, white); t.position.y = 0.2; t.castShadow = true;
      const c = new THREE.Mesh(crown, white); c.position.y = 0.62; c.scale.setScalar(0.8 + (i % 3) * 0.2); c.castShadow = c.receiveShadow = true;
      addEdges(c, g); g.add(t, c);
      g.position.set(x, 0, z);
      this.scene.add(g);
    });

    // floors
    this.floors = FLOORS.map((name, i) => {
      const g = new THREE.Group();
      const w = 2.5 - i * 0.16, d = 2.0 - i * 0.12;
      const slab = box(w, FLOOR_H * 0.82, d);
      slab.position.y = FLOOR_H * 0.41;
      const plate = box(w + 0.24, 0.08, d + 0.24);
      plate.position.y = FLOOR_H * 0.86;
      g.add(slab, plate);
      // mullions on the long faces
      const n = 7 - Math.floor(i / 2);
      for (let k = 0; k < n; k++) {
        const x = -w / 2 + (w / (n - 1)) * k;
        [d / 2 + 0.03, -d / 2 - 0.03].forEach((z) => {
          const m = box(0.06, FLOOR_H * 0.8, 0.06); m.position.set(x, FLOOR_H * 0.41, z); g.add(m);
        });
      }
      // balcony boxes jutting out every other floor
      if (i % 2 === 0) { const b = box(0.7, 0.35, 0.5); b.position.set(w / 2 + 0.2, 0.2, 0.2); g.add(b); }
      g.userData = { finalY: i * FLOOR_H, rot: (i % 2 ? 1 : -1) * 0.12 * i, name, w, d };
      g.position.y = g.userData.finalY + 8;
      g.rotation.y = g.userData.rot;
      g.visible = false;
      this.scene.add(g);
      return g;
    });

    // founder on the roof, with the orange dot as head
    this.founder = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.3, 4, 12), white); body.position.y = 0.26; body.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 14), red); head.position.y = 0.6; head.castShadow = true;
    addEdges(body, this.founder);
    this.founder.add(body, head);
    this.founder.visible = false;
    this.scene.add(this.founder);

    // light
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    const sun = new THREE.DirectionalLight(0xffffff, 2.6);
    sun.position.set(-6, 9, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 9, bottom: -5, near: 1, far: 30 });
    sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02;
    this.scene.add(sun);

    // ink post pass
    this.post = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      transparent: true, premultipliedAlpha: true, depthTest: false,
      uniforms: {
        tScene: { value: this.rt.texture }, uRes: { value: new THREE.Vector2(1, 1) },
        uPaper: { value: raw('#f7f4ea') }, uLime: { value: raw('#79d900') },
        uInk: { value: raw('#1c1d19') }, uOrange: { value: raw('#ff9100') },
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `
        uniform sampler2D tScene; uniform vec2 uRes; uniform vec3 uPaper; uniform vec3 uLime; uniform vec3 uInk; uniform vec3 uOrange;
        varying vec2 vUv;
        float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){
          vec4 s = texture2D(tScene, vUv);
          if (s.a < 0.01) { gl_FragColor = vec4(0.0); return; }
          vec3 c = s.rgb / max(s.a, 0.001);
          float l = dot(c, vec3(0.299, 0.587, 0.114));
          float wobble = (rnd(floor(vUv * uRes / 3.0)) - 0.5) * 0.04;
          vec3 col;
          if (c.r - c.g > 0.25) {
            col = mix(uOrange * 0.78, uOrange, smoothstep(0.2, 0.35, l));
          } else {
            float lit = smoothstep(0.5 + wobble, 0.56 + wobble, l);
            vec2 px = vUv * uRes;
            float hatch = step(0.62, fract((px.x + px.y) / 7.0)) * 0.22;
            vec3 shade = mix(uLime, uLime * 0.72, hatch);
            col = mix(shade, uPaper, lit);
            col = mix(uInk, col, smoothstep(0.06, 0.16, l));
          }
          col *= 0.96 + rnd(vUv * 731.0) * 0.06;
          gl_FragColor = vec4(col * s.a, s.a);
        }`,
    }));
    this.postScene = new THREE.Scene();
    this.postScene.add(this.post);
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.labels = FLOORS.map((name, i) => {
      const d = document.createElement('div');
      d.className = 'tower-label';
      d.innerHTML = `<svg viewBox="0 0 70 20"><path d="M2 10 C20 4 40 16 66 10 M58 5 L66 10 L58 15"/></svg><span>${name}</span><b>0${i + 1}</b>`;
      this.labelLayer.appendChild(d);
      return d;
    });

    this.mouse = 0;
    window.addEventListener('pointermove', (e) => { this.mouse = e.clientX / window.innerWidth - 0.5; }, { passive: true });
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  resize() {
    const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    const pr = this.renderer.getPixelRatio();
    this.rt.setSize(w * pr, h * pr);
    this.post.material.uniforms.uRes.value.set(w * pr, h * pr);
    this.camera.aspect = w / h;
    this.mobile = w < 760;
    this.camera.updateProjectionMatrix();
  }

  setProgress(p) { this.progress = p; }
  setVisible(v) { this.visible = v; }

  update(t) {
    const p = this.progress;
    const n = this.floors.length;
    this.floors.forEach((f, i) => {
      const local = THREE.MathUtils.clamp((p * (n + 1.2) - i) / 1.0, 0, 1);
      const e = 1 - Math.pow(1 - local, 3);
      f.visible = local > 0;
      f.position.y = f.userData.finalY + (1 - e) * 6;
      f.rotation.y = f.userData.rot + (1 - e) * 1.2;
      this.labels[i].classList.toggle('is-on', local > 0.92);
    });
    const top = this.floors[n - 1];
    const fl = THREE.MathUtils.clamp((p * (n + 1.2) - n) / 0.8, 0, 1);
    this.founder.visible = fl > 0;
    this.founder.position.set(0, top.userData.finalY + FLOOR_H * 0.9 + (1 - fl) * 2, 0);
    this.founder.rotation.y = t * 0.6;

    // camera: rises and orbits as the tower grows
    const ang = -0.75 + p * 0.9 + this.mouse * 0.25;
    const r = this.mobile ? 17 : 14;
    const y = 4 + p * 4.5;
    const xOff = this.mobile ? 0 : -2.6;
    this.camera.position.set(Math.sin(ang) * r, y + 2.5, Math.cos(ang) * r);
    this.camera.lookAt(0, 1.6 + p * 1.6, 0);
    this.camera.setViewOffset(1000, 1000 / this.camera.aspect, xOff * 60, this.mobile ? -60 : 50, 1000, 1000 / this.camera.aspect);
    this.camera.updateProjectionMatrix();

    // labels: one tidy column to the right of the tower, each level with its floor's centre
    const w = this.el.clientWidth, h = this.el.clientHeight;
    let colX = 0;
    const ys = this.floors.map((f) => {
      const edge = new THREE.Vector3(2.1, f.userData.finalY, 0).project(this.camera);
      colX = Math.max(colX, (edge.x * 0.5 + 0.5) * w);
      const c = new THREE.Vector3(0, f.userData.finalY + FLOOR_H * 0.45, 0).project(this.camera);
      return (-c.y * 0.5 + 0.5) * h;
    });
    this.floors.forEach((f, i) => {
      this.labels[i].style.transform = `translate(${Math.min(colX + 10, w - 150)}px, ${ys[i] - 14}px)`;
    });

    this.renderer.setRenderTarget(this.rt);
    this.renderer.setClearColor(0xffffff, 0);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCam);
  }
}
