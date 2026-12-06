// The Zarivaa kingdom: a floating island castle above a sunset sea of clouds.
// Scrolling flies you from a view of the whole kingdom, along the lamp-lit bridge, through the
// main gate (the portcullis lifts and the doors swing open), across the courtyard and through the
// keep's own doors into the throne room, where the king sits. Light floods in from the great window
// behind him and carries you on into the site.
// Everything is modelled and textured in code. Same interface as the old World class.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { NOISE_GLSL, fbm2, rng } from './noise.js';
import { PAGES } from '../sections.js';
import * as TX from './kingdomTextures.js';

const SUN = new THREE.Vector3(0.8, 0.24, 0.1).normalize();  // low sun on the right
const HORIZON = new THREE.Color(0.26, 0.29, 0.34);              // cold overcast haze
const STONE = ['#b4b0a8', '#a6a29a', '#c2bfb8'];               // weathered grey granite
const ROOF = ['#5d636c', '#52585f', '#676c73'];                 // dark slate
const SNOW_GLSL = `float snH(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float snN(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(snH(i), snH(i + vec2(1, 0)), u.x), mix(snH(i + vec2(0, 1)), snH(i + vec2(1, 1)), u.x), u.y); }`;
/** settles snow on every upward-facing surface of a material (lo..hi: how flat a surface must be) */
function snowify(mat, lo, hi) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSnN; varying vec3 vSnP;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vSnN = normalize((vec4(transformedNormal, 0.0) * viewMatrix).xyz);
        vec4 snp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          snp = instanceMatrix * snp;
        #endif
        vSnP = (modelMatrix * snp).xyz;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vSnN; varying vec3 vSnP;
        ${SNOW_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float snN0 = snN(vSnP.xz * 0.55) * 0.6 + snN(vSnP.xz * 2.9) * 0.4;
        float snow = smoothstep(${lo.toFixed(3)}, ${hi.toFixed(3)}, normalize(vSnN).y + (snN0 - 0.5) * 0.4);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.76, 0.83), snow);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n        roughnessFactor = mix(roughnessFactor, 0.6, snow);');
  };
  mat.customProgramCacheKey = () => `snow${lo}_${hi}`;
  return mat;
}
const IC = new THREE.Vector2(0, -12);                         // island centre (x, z)
const R0 = 45;                                                 // island radius
const WALL = { x: 22, front: 12, back: -40, h: 8, t: 2 };
const GATE = { w: 4.4, spring: 4.4, z: 12 };                   // arch: 4.4 wide, springs at 4.4, top 6.6
const BRIDGE = { z0: 28, z1: 74, w: 5.4, top: 0.25 };
const LANDING = new THREE.Vector3(0, 0, 81);
const KEEP = { z0: -18, z1: -40, hw: 7.5, h: 16, t: 0.9, dr: 1.8, ds: 4.2, tower: -44.5 }; // the hall that holds the throne room

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const islandR = (a, r0 = R0, seed = 0) => r0 * (1 + 0.07 * Math.sin(3 * a + 1.3 + seed) + 0.05 * Math.sin(5 * a + 0.4 + seed * 2) + 0.03 * Math.sin(9 * a + 2.1 + seed * 3));

/* ---------- geometry helpers ---------- */
const _n = new THREE.Vector3();
/** world-space box projection, so every surface tiles its texture at real scale */
function projectUV(geo, s) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    _n.fromBufferAttribute(n, i);
    const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z);
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    let u, v;
    if (ay >= ax && ay >= az) { u = x; v = z; } else if (ax >= az) { u = z; v = y; } else { u = x; v = y; }
    uv[i * 2] = u / s; uv[i * 2 + 1] = v / s;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
/** a batch of geometry for one material: transform, tile, tint, then merge once */
class Batch {
  constructor(tile) { this.tile = tile; this.parts = []; }
  add(geo, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], color = '#ffffff', tile } = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    _m.compose(_v.set(...pos), _q.setFromEuler(_e.set(...rot, 'YXZ')), _s.set(...scale));
    g.applyMatrix4(_m);
    if (!g.attributes.normal) g.computeVertexNormals();
    projectUV(g, tile || this.tile);
    const c = new THREE.Color(color), col = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < col.length; i += 3) { col[i] = c.r; col[i + 1] = c.g; col[i + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    this.parts.push(g);
    return this;
  }
  mesh(material, { cast = true, receive = true } = {}) {
    if (!this.parts.length) return new THREE.Group();
    const m = new THREE.Mesh(mergeGeometries(this.parts), material);
    m.castShadow = cast; m.receiveShadow = receive;
    this.parts = [];
    return m;
  }
}
/** a gable roof: ridge along x, gables facing ±x */
function gableGeo(w, d, h, ov = 0.35) {
  const s = new THREE.Shape();
  s.moveTo(-d / 2 - ov, 0); s.lineTo(d / 2 + ov, 0); s.lineTo(0, h); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: w + ov * 2, bevelEnabled: false });
  g.rotateY(Math.PI / 2);
  g.translate(-(w + ov * 2) / 2, 0, 0);
  return g;
}
const shapeArch = (s, cx, spring, r, from, to, cw) => s.absarc(cx, spring, r, from, to, cw);

export class Kingdom {
  constructor(container, { onPortalHover, onPortalClick, onLandmarkClick, onCue, labels, landmarkLabel, safeArea } = {}) {
    this.onCue = onCue || (() => {});
    this.cued = {}; this.lastP = 0;
    this.el = container;
    this.onPortalHover = onPortalHover || (() => {});
    this.onPortalClick = onPortalClick || (() => {});
    this.onLandmarkClick = onLandmarkClick || (() => {});
    this.labels = labels || [];
    this.landmarkLabel = landmarkLabel || null;
    this.safeArea = safeArea || null;
    this.mobile = Math.min(innerWidth, innerHeight) < 700 || matchMedia('(pointer: coarse)').matches;
    this.mouse = new THREE.Vector2(0, 0);
    this.mouseS = new THREE.Vector2(0, 0);
    this.hovered = -1;
    this.focusIdx = -1;
    this.visible = true;
    this.zoom = 0; this.zoomS = 0;
    this.dragYaw = 0; this.dragVel = 0;
    this.clock = new THREE.Clock();
    this.frame = 0;

    const r = this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio, this.mobile ? 1.3 : 1.5));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 0.88;
    if (!this.mobile) { r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; }
    this.el.appendChild(r.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(new THREE.Color(0.24, 0.27, 0.32), 0.0036);
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.3, 2600);
    this.uniforms = { uTime: { value: 0 }, uIntro: { value: 0 }, uFlash: { value: 0 }, uFade: { value: 0 } };
    this.raycaster = new THREE.Raycaster();

    this.mats = {
      stone: snowify(new THREE.MeshStandardMaterial({ ...TX.stoneSet(), vertexColors: true, roughness: 0.9 }), 0.55, 0.75),
      roof: snowify(new THREE.MeshStandardMaterial({ ...TX.slateSet(), vertexColors: true, roughness: 0.45, metalness: 0.1 }), 0.22, 0.48),
      dark: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
      gold: new THREE.MeshStandardMaterial({ color: '#b8964a', metalness: 1, roughness: 0.35 }),
      timber: new THREE.MeshStandardMaterial({ map: TX.timberTexture(), vertexColors: true, roughness: 0.95 }),
      cobble: new THREE.MeshStandardMaterial({ map: TX.cobbleTexture(), vertexColors: true, roughness: 0.95 }),
      iron: new THREE.MeshStandardMaterial({ color: '#2a2726', roughness: 0.55, metalness: 0.6 }),
      wood: new THREE.MeshStandardMaterial({ color: '#5a3b26', roughness: 0.9 }),
      woodV: new THREE.MeshStandardMaterial({ color: '#7a5236', vertexColors: true, roughness: 0.85 }),
      paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }),
      glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      rock: snowify(new THREE.MeshStandardMaterial({ ...TX.rockSet(), vertexColors: true, roughness: 0.95 }), 0.5, 0.8),
      grass: snowify(new THREE.MeshStandardMaterial({ map: TX.meadowTexture(), vertexColors: true, roughness: 1 }), -0.25, 0.3),
    };

    snowify(this.mats.cobble, 0.6, 1.05); snowify(this.mats.timber, 0.6, 0.8); snowify(this.mats.woodV, 0.5, 0.8); snowify(this.mats.paint, 0.6, 0.9); snowify(this.mats.iron, 0.5, 0.8);
    this.addLights();
    this.buildSky();
    this.buildEnvironment();
    this.buildCloudSea();
    this.buildIsland();
    this.buildCastle();
    this.buildGate();
    this.buildBridge();
    this.buildThrone();
    this.buildCourt();
    this.buildTrees();
    this.buildWaterfall();
    this.buildPuffs();
    this.buildDistant();
    this.buildBirds();
    this.buildSnow();
    this.buildPost();
    this.bindEvents();
    this.resize();
  }

  /* ---------- light ---------- */
  addLights() {
    this.hemi = new THREE.HemisphereLight(new THREE.Color(0.55, 0.62, 0.74), new THREE.Color(0.14, 0.14, 0.17), 0.7);
    this.scene.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(new THREE.Color(0.78, 0.85, 1.0), 1.7);
    sun.position.copy(SUN).multiplyScalar(160).add(new THREE.Vector3(0, 0, -10));
    sun.target.position.set(0, 0, -10);
    this.scene.add(sun, sun.target);
    if (!this.mobile) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      const c = sun.shadow.camera; c.left = -72; c.right = 72; c.top = 72; c.bottom = -72; c.near = 40; c.far = 320;
      sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06;
    }
    // warm light spilling out of the street once the gate opens
    this.streetLight = new THREE.PointLight(new THREE.Color(1, 0.62, 0.3), 0, 40, 1.6);
    this.streetLight.position.set(0, 9, -6);
    this.hoverLight = new THREE.PointLight(new THREE.Color(1, 0.7, 0.35), 0, 12, 1.8);
    this.scene.add(this.streetLight, this.hoverLight);
  }

  /* ---------- sky: sunset gradient, sun, high streaky cloud ---------- */
  buildSky() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uSun: { value: SUN }, uTime: this.uniforms.uTime, uHor: { value: HORIZON } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `${NOISE_GLSL}
        uniform vec3 uSun; uniform float uTime; uniform vec3 uHor; varying vec3 vDir;
        void main(){
          vec3 d = normalize(vDir); float y = d.y;
          float mu = max(dot(d, uSun), 0.0);
          vec3 zen = vec3(0.035, 0.045, 0.06), mid = vec3(0.14, 0.16, 0.2);
          vec3 col = mix(uHor, mid, smoothstep(0.0, 0.2, y));
          col = mix(col, zen, smoothstep(0.16, 0.7, y));
          col = mix(col, vec3(0.3, 0.33, 0.38), smoothstep(0.0, -0.25, y));
          col += vec3(0.55, 0.6, 0.68) * pow(mu, 5.0) * 0.5 * (1.0 - smoothstep(0.0, 0.6, y));
          col += vec3(0.8, 0.85, 0.95) * pow(mu, 60.0) * 0.7;
          if (y > 0.0) {
            vec2 p = d.xz / (y + 0.1);
            float n = fbm(p * vec2(0.55, 2.4) + vec2(uTime * 0.004, 0.0));
            float s = smoothstep(0.52, 0.8, n) * smoothstep(0.015, 0.1, y) * (1.0 - smoothstep(0.35, 0.75, y));
            vec3 cc = mix(vec3(0.2, 0.22, 0.26), vec3(0.5, 0.54, 0.6), pow(mu, 2.0) * 0.8 + 0.2);
            col = mix(col, cc, s * 0.85);
          }
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 48, 24), mat);
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);
  }

  /** reflections for slate, ice and metal, taken from the overcast sky */
  buildEnvironment() {
    const pm = new THREE.PMREMGenerator(this.renderer), es = new THREE.Scene();
    es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), this.sky.material));
    this.scene.environment = pm.fromScene(es, 0.04).texture;
    this.scene.environmentIntensity = 0.6;
    pm.dispose();
  }

  /* ---------- falling snow, carried by the wind, always around the camera ---------- */
  buildSnow() {
    const N = this.mobile ? 1600 : 4200, BOX = 70, R = rng(5);
    const pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos[i * 3] = R() * BOX; pos[i * 3 + 1] = R() * BOX; pos[i * 3 + 2] = R() * BOX; seed[i] = R(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.snowMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: this.uniforms.uTime, uCam: { value: new THREE.Vector3() }, uBox: { value: BOX }, uScale: { value: 40 } },
      vertexShader: `attribute float aSeed; uniform float uTime; uniform vec3 uCam; uniform float uBox; uniform float uScale; varying float vA;
        void main(){
          vec3 p = position + vec3(uTime * 2.2 + sin(uTime * 0.7 + aSeed * 40.0) * 1.4, -uTime * (2.0 + aSeed * 1.8), uTime * 0.6 + cos(uTime * 0.5 + aSeed * 30.0) * 1.2);
          p = mod(p - uCam + uBox * 0.5, uBox) + uCam - uBox * 0.5;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = uScale * (0.5 + aSeed) / max(-mv.z, 0.5);
          vA = smoothstep(0.8, 3.0, -mv.z) * (1.0 - smoothstep(uBox * 0.3, uBox * 0.5, -mv.z));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(0.88, 0.92, 1.0, smoothstep(0.5, 0.08, d) * vA * 0.8); }`,
    });
    const pts = this.snowPts = new THREE.Points(g, this.snowMat);
    pts.frustumCulled = false; pts.renderOrder = 5;
    this.scene.add(pts);
  }

  /* ---------- the sea of clouds the kingdom floats over ---------- */
  buildCloudSea() {
    const mat = new THREE.ShaderMaterial({
      fog: false,
      uniforms: { uSun: { value: SUN }, uTime: this.uniforms.uTime, uHor: { value: HORIZON }, uCam: { value: new THREE.Vector3() } },
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `${NOISE_GLSL}
        uniform vec3 uSun; uniform float uTime; uniform vec3 uHor; uniform vec3 uCam; varying vec3 vW;
        float dens(vec2 p){ return fbm(p * 0.011 + vec2(uTime * 0.006, 0.0)) * 0.7 + fbm(p * 0.032 - vec2(0.0, uTime * 0.01)) * 0.3; }
        void main(){
          vec2 p = vW.xz;
          float d = dens(p);
          float ds = dens(p + uSun.xz * 22.0);
          float lit = clamp((d - ds) * 5.0 + 0.55, 0.0, 1.0);
          float body = smoothstep(0.32, 0.7, d);
          vec3 shade = vec3(0.08, 0.09, 0.12), sunc = vec3(0.34, 0.37, 0.42);
          vec3 col = mix(shade, sunc, lit) * (0.5 + 0.6 * body);
          float dist = length(p - uCam.xz);
          col = mix(col, uHor * 0.92, smoothstep(150.0, 1500.0, dist));
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.seaMat = mat;
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000, 1, 1), mat);
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -74;
    this.scene.add(sea);
  }

  /* ---------- floating islands: grassy top, hanging rock below ---------- */
  islandGeo({ cx, cz, r0, depth, seed = 0, rings = 34, segs = 128, rough = 1 }) {
    const pos = [], col = [], uv = [], idx = [];
    const grassA = new THREE.Color('#4e5240'), grassB = new THREE.Color('#6d6852'), earth = new THREE.Color('#4a4038');
    const topY = (x, z, u) => {
      const bump = (fbm2(x * 0.07 + seed, z * 0.07) - 0.45) * 2.6 * rough;
      const out = smooth(0.5, 0.78, u) * (1 - smooth(0.9, 1, u));
      const inCastle = r0 === R0 && Math.abs(x) < WALL.x + 2 && z < WALL.front + 2 && z > WALL.back - 2;
      const path = r0 === R0 && Math.abs(x) < 5 && z > WALL.front;
      return (inCastle || path ? 0 : bump * out) - smooth(0.9, 1, u) * 1.6;
    };
    // top: polar grid
    for (let i = 0; i <= rings; i++) {
      const u = i / rings;
      for (let j = 0; j <= segs; j++) {
        const a = (j / segs) * Math.PI * 2, R = islandR(a, r0, seed) * u;
        const x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R, y = topY(x, z, u);
        pos.push(x, y, z); uv.push(x / 10, z / 10);
        const n = fbm2(x * 0.05 + 3, z * 0.05);
        const c = grassA.clone().lerp(grassB, n).lerp(earth, smooth(0.92, 1, u) * 0.7);
        col.push(c.r, c.g, c.b);
      }
    }
    const row = segs + 1;
    for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) {
      const a = i * row + j, b = a + row;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    const top = new THREE.BufferGeometry();
    top.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    top.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    top.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    top.setIndex(idx); top.computeVertexNormals();

    // underside: rings down to a point, pushed in and out by noise, with rock strata
    const P = [], C = [], U = [], I = [];
    const NJ = 30, moss = new THREE.Color('#3a3f36'), rockA = new THREE.Color('#7e7a76'), rockB = new THREE.Color('#4a4b50');
    for (let k = 0; k <= NJ; k++) {
      const t = k / NJ;
      for (let j = 0; j <= segs; j++) {
        const a = (j / segs) * Math.PI * 2;
        const prof = Math.pow(1 - t, 0.75) * (1 + 0.16 * Math.sin(t * Math.PI));
        const n = fbm2(a * 2.2 + seed, t * 5);
        const R = islandR(a, r0, seed) * prof * (k === 0 ? 1 : 0.82 + 0.36 * n * rough);
        const y = -1.6 - depth * Math.pow(t, 1.1) + (k ? (fbm2(a * 4 + seed, t * 2) - 0.5) * 4 * t * rough : 0);
        const x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R;
        P.push(x, y, z); U.push((a * r0) / 14, y / 14);
        const c = rockA.clone().lerp(rockB, smooth(0.2, 0.9, t) * 0.8 + (fbm2(a * 6, y * 0.3) - 0.5) * 0.4).lerp(moss, 1 - smooth(0.0, 0.12, t));
        C.push(c.r, c.g, c.b);
      }
    }
    for (let k = 0; k < NJ; k++) for (let j = 0; j < segs; j++) {
      const a = k * row + j, b = a + row;
      I.push(a, a + 1, b, a + 1, b + 1, b);
    }
    const under = new THREE.BufferGeometry();
    under.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    under.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    under.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    under.setIndex(I); under.computeVertexNormals();
    return { top, under, topY };
  }

  buildIsland() {
    const main = this.islandGeo({ cx: IC.x, cz: IC.y, r0: R0, depth: 64 });
    this.topY = main.topY;
    const top = new THREE.Mesh(main.top, this.mats.grass); top.receiveShadow = true;
    const under = new THREE.Mesh(main.under, this.mats.rock); under.receiveShadow = true;
    this.scene.add(top, under);
    const land = this.islandGeo({ cx: LANDING.x, cz: LANDING.z, r0: 8, depth: 22, seed: 4, rings: 10, segs: 48, rough: 0.6 });
    this.scene.add(new THREE.Mesh(land.top, this.mats.grass), new THREE.Mesh(land.under, this.mats.rock));

    // vines and roots hanging from the rim, rocks hanging from the underside
    const R = rng(17);
    const vineN = this.mobile ? 160 : 320;
    const vines = new THREE.InstancedMesh(new THREE.ConeGeometry(0.22, 1, 6).rotateX(Math.PI).translate(0, -0.5, 0),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.12, metalness: 0.05, transparent: true, opacity: 0.88 }), vineN);
    const vc = [new THREE.Color('#c9dbe6'), new THREE.Color('#a9c3d3'), new THREE.Color('#e4eef4')];
    for (let i = 0; i < vineN; i++) {
      const a = R() * Math.PI * 2, t = R() * 0.22, rr = islandR(a) * Math.pow(1 - t, 0.75) * 0.99;
      const len = 1 + R() * R() * 9;
      _m.compose(_v.set(IC.x + Math.cos(a) * rr, -1.6 - 64 * t * 0.9, IC.y + Math.sin(a) * rr), _q.setFromEuler(_e.set((R() - 0.5) * 0.12, 0, (R() - 0.5) * 0.12)), _s.set(0.6 + R() * 1.4, len, 0.6 + R() * 1.4));
      vines.setMatrixAt(i, _m);
      vines.setColorAt(i, vc[(R() * 3) | 0]);
    }
    this.scene.add(vines);
    const stalN = 70;
    this.rockInst = new THREE.MeshStandardMaterial({ map: this.mats.rock.map, roughness: 1 });
    const stal = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 7).rotateX(Math.PI).translate(0, -0.5, 0), this.rockInst, stalN);
    const white = new THREE.Color('#8a7a70');
    for (let i = 0; i < stalN; i++) {
      const a = R() * Math.PI * 2, t = 0.15 + R() * 0.7;
      const rr = islandR(a) * Math.pow(1 - t, 0.75) * 0.82;
      const w = 1.5 + R() * 3.5;
      _m.compose(_v.set(IC.x + Math.cos(a) * rr, -1.6 - 64 * Math.pow(t, 1.1) + 2, IC.y + Math.sin(a) * rr), _q.identity(), _s.set(w, w * (2 + R() * 3), w));
      stal.setMatrixAt(i, _m); stal.setColorAt(i, white);
    }
    this.scene.add(stal);
    // small rocks drifting around the island
    const flN = 26;
    this.floaters = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), this.rockInst, flN);
    this.floaterData = [];
    for (let i = 0; i < flN; i++) {
      const a = R() * Math.PI * 2, d = 62 + R() * 90;
      this.floaterData.push({ x: Math.cos(a) * d, y: -36 + R() * 40, z: IC.y - 20 + Math.sin(a) * d * 0.8, s: 0.4 + R() * R() * 2, ph: R() * 6, rx: R() * 3 });
      this.floaters.setColorAt(i, new THREE.Color('#9a8778'));
    }
    this.scene.add(this.floaters);
  }

  /* ---------- castle: a gothic citadel of dressed limestone and dark slate ---------- */
  /** an octagonal tower: battered plinth, string courses, a corbelled parapet, a slate spire with dormers */
  tower(B, x, z, r, h, roofH, { roof = ROOF[0], stone = STONE[0], seg = 8, windows = 3, R, dormers = roofH > 6 } = {}) {
    const off = Math.PI / seg, apo = r * Math.cos(off);
    const cyl = (rt, rb, hh, y, col = stone) => B.stone.add(new THREE.CylinderGeometry(rt, rb, hh, seg, 1), { pos: [x, y, z], rot: [0, off, 0], color: col });
    cyl(r * 1.06, r * 1.22, 2.4, 1.2);
    cyl(r, r * 1.03, h, h / 2);
    for (let y = 6.5; y < h - 3.5; y += 6.5) cyl(r * 1.05, r * 1.05, 0.28, y, STONE[2]);
    // corbels carry the parapet out over the shaft
    for (let k = 0; k < seg * 2; k++) {
      const a = (k / (seg * 2)) * Math.PI * 2;
      B.stone.add(new THREE.BoxGeometry(0.28, 0.55, 0.42), { pos: [x + Math.sin(a) * (apo + 0.12), h - 0.35, z + Math.cos(a) * (apo + 0.12)], rot: [0, a, 0], color: STONE[2] });
    }
    cyl(r * 1.15, r * 1.15, 1.5, h + 0.75);
    for (let k = 0; k < seg; k++) {
      const a = ((k + 1) / seg) * Math.PI * 2, rr = r * 1.15 * Math.cos(off) - 0.18;
      B.stone.add(new THREE.BoxGeometry(r * 0.42, 0.75, 0.36), { pos: [x + Math.sin(a) * rr, h + 1.85, z + Math.cos(a) * rr], rot: [0, a, 0], color: stone });
    }
    // the spire rises from inside the parapet walk
    const sy = h + 1.2;
    B.roof.add(new THREE.ConeGeometry(r * 0.96, roofH, seg, 1), { pos: [x, sy + roofH / 2, z], rot: [0, off, 0], color: roof });
    if (dormers) {
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + (R() < 0.5 ? 0 : Math.PI / 4), y = sy + roofH * 0.22, rr = r * 0.96 * (1 - 0.22) * Math.cos(off) + 0.15;
        const px = x + Math.sin(a) * rr, pz = z + Math.cos(a) * rr;
        B.stone.add(new THREE.BoxGeometry(0.8, 1.1, 0.9), { pos: [px, y + 0.55, pz], rot: [0, a, 0], color: STONE[1] });
        B.roof.add(gableGeo(0.9, 0.8, 0.7, 0.1), { pos: [px, y + 1.1, pz], rot: [0, a + Math.PI / 2, 0], color: roof });
        this.windowAt(B, px + Math.sin(a) * 0.46, y + 0.25, pz + Math.cos(a) * 0.46, a, R() < 0.6, 0.38, 0.75);
      }
    }
    B.iron.add(new THREE.CylinderGeometry(0.035, 0.05, 2.6, 5), { pos: [x, sy + roofH + 1.1, z] });
    if (B.gold) B.gold.add(new THREE.SphereGeometry(0.16, 10, 8), { pos: [x, sy + roofH + 0.35, z] });
    this.spires.push(new THREE.Vector3(x, sy + roofH + 2.4, z));
    // tall lancet windows set into the facets, stacked like stair lights
    for (let k = 0; k < windows; k++) {
      const a = (Math.floor(R() * seg) / seg) * Math.PI * 2, y = 4 + R() * Math.max(0.5, h - 8);
      this.windowAt(B, x + Math.sin(a) * (apo + 0.04), y, z + Math.cos(a) * (apo + 0.04), a, R() < 0.7, 0.5, 1.5);
    }
  }
  /** a pointed (lancet) window in a dark stone reveal; lit ones glow warm, the rest are dark glass */
  windowAt(B, x, y, z, rotY, lit = true, w = 0.55, h = 1.5) {
    const key = `${w}|${h}`;
    this._lancets = this._lancets || {};
    if (!this._lancets[key]) {
      const s = new THREE.Shape();
      s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h - w * 0.7);
      s.quadraticCurveTo(w / 2, h - w * 0.15, 0, h); s.quadraticCurveTo(-w / 2, h - w * 0.15, -w / 2, h - w * 0.7); s.closePath();
      this._lancets[key] = new THREE.ShapeGeometry(s, 6);
    }
    const g = this._lancets[key];
    const c = lit && lit.isColor ? lit : lit ? new THREE.Color(2.3, 1.3, 0.55) : new THREE.Color(0.045, 0.05, 0.06);
    const n = [Math.sin(rotY), Math.cos(rotY)];
    B.dark.add(g, { pos: [x, y - h / 2 - 0.08, z], rot: [0, rotY, 0], scale: [1.35, 1.12, 1], color: '#2b2722' });
    B.glow.add(g, { pos: [x + n[0] * 0.012, y - h / 2, z + n[1] * 0.012], rot: [0, rotY, 0], color: c });
    // mullion
    B.dark.add(new THREE.PlaneGeometry(0.05, h * 0.85), { pos: [x + n[0] * 0.02, y - h * 0.05, z + n[1] * 0.02], rot: [0, rotY, 0], color: '#2b2722' });
  }
  /** a curtain wall: battered footing, buttresses, arrow slits, machicolations and a crenellated parapet */
  wall(B, x1, z1, x2, z2) {
    const dx = x2 - x1, dz = z2 - z1, L = Math.hypot(dx, dz), a = Math.atan2(dx, dz);
    const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2, { h, t } = WALL;
    let nx = Math.cos(a), nz = -Math.sin(a);
    if (nx * cx + nz * (cz - (WALL.front + WALL.back) / 2) < 0) { nx = -nx; nz = -nz; }
    const along = (s, off, y, geo, col = STONE[0]) => B.stone.add(geo, { pos: [cx + Math.sin(a) * s + nx * off, y, cz + Math.cos(a) * s + nz * off], rot: [0, a, 0], color: col });
    along(0, 0, h / 2, new THREE.BoxGeometry(t, h, L));
    along(0, 0.35, 0.8, new THREE.BoxGeometry(t + 0.7, 1.6, L), STONE[1]);
    along(0, t / 2 + 0.12, h + 0.55, new THREE.BoxGeometry(0.5, 1.5, L + 0.4), STONE[1]);
    along(0, -t / 2 + 0.2, h + 0.45, new THREE.BoxGeometry(0.4, 0.9, L));
    for (let s = -L / 2 + 0.5; s < L / 2 - 0.3; s += 0.95) along(s, t / 2 + 0.1, h - 0.35, new THREE.BoxGeometry(0.42, 0.6, 0.3), STONE[2]);
    for (let s = -L / 2 + 0.9; s < L / 2 - 0.5; s += 1.9) along(s, t / 2 + 0.12, h + 1.65, new THREE.BoxGeometry(0.5, 0.75, 1.05), STONE[0]);
    for (let s = -L / 2 + 3.5; s < L / 2 - 2; s += 7) {
      along(s, t / 2 + 0.45, h * 0.36, new THREE.BoxGeometry(0.9, h * 0.72, 1.1), STONE[1]);
      along(s, t / 2 + 0.25, h * 0.78, new THREE.BoxGeometry(0.5, h * 0.18, 0.9), STONE[1]);
    }
    for (let s = -L / 2 + 1.75; s < L / 2 - 1; s += 3.5) {
      const px = cx + Math.sin(a) * s + nx * (t / 2 + 0.01), pz = cz + Math.cos(a) * s + nz * (t / 2 + 0.01);
      B.dark.add(new THREE.PlaneGeometry(0.14, 1.1), { pos: [px, h * 0.55, pz], rot: [0, Math.atan2(nx, nz), 0], color: '#1d1a17' });
    }
  }
  /** a town house of rendered stone with a steep slate roof */
  house(B, x, z, w, d, h, { roof = ROOF[0], wall = STONE[1], rotY = 0, R } = {}) {
    const c = Math.cos(rotY), s = Math.sin(rotY);
    B.stone.add(new THREE.BoxGeometry(w, h, d), { pos: [x, h / 2, z], rot: [0, rotY, 0], color: wall });
    B.stone.add(new THREE.BoxGeometry(w + 0.12, 0.2, d + 0.12), { pos: [x, h - 0.1, z], rot: [0, rotY, 0], color: STONE[2] });
    const rh = Math.min(w, d) * 0.85 + 0.6;
    B.roof.add(gableGeo(w, d, rh, 0.25), { pos: [x, h, z], rot: [0, rotY, 0], color: roof });
    if (R() < 0.7) B.stone.add(new THREE.BoxGeometry(0.55, 1.8, 0.55), { pos: [x + c * w * 0.3, h + rh * 0.55, z - s * w * 0.3], color: STONE[2] });
    for (let k = 0; k < 2; k++) {
      const lx = (k ? 0.25 : -0.25) * w, ly = 2.2 + R() * Math.max(0.1, h - 3.6);
      this.windowAt(B, x + c * lx + s * (d / 2 + 0.02), ly, z - s * lx + c * (d / 2 + 0.02), rotY, R() < 0.55, 0.45, 1.1);
    }
  }

  buildCastle() {
    const R = rng(29);
    this.spires = [];
    const B = this.B = { stone: new Batch(4), roof: new Batch(3), glow: new Batch(1), iron: new Batch(1), cobble: new Batch(3), timber: new Batch(4), wood: new Batch(1), dark: new Batch(1), gold: new Batch(1), paint: new Batch(1) };
    const { x: wx, front, back } = WALL;
    this.wall(B, -wx, front, -8.6, front); this.wall(B, 8.6, front, wx, front);
    this.wall(B, -wx, front, -wx, back); this.wall(B, wx, front, wx, back);
    this.wall(B, -wx, back, wx, back);
    [[-wx, front], [wx, front], [-wx, back], [wx, back]].forEach(([x, z]) => this.tower(B, x, z, 3.3, 17, 11, { R, roof: ROOF[1] }));
    [[-wx, -14], [wx, -14]].forEach(([x, z]) => this.tower(B, x, z, 2.6, 14, 8, { R }));
    [-7, 7].forEach((x) => this.tower(B, x, front + 0.5, 2.9, 19, 12, { R, windows: 2, roof: ROOF[1] }));

    // the keep: a long buttressed gothic hall (the throne room inside), its own arched door, the great tower behind
    const { z0, z1, hw, h: hh, t, dr, ds } = KEEP, kz = (z0 + z1) / 2, hd = (z0 - z1) / 2;
    for (const sx of [-1, 1]) B.stone.add(new THREE.BoxGeometry(t, hh, hd * 2), { pos: [sx * (hw - t / 2), hh / 2, kz], color: STONE[0] });
    B.stone.add(new THREE.BoxGeometry(hw * 2, hh, t), { pos: [0, hh / 2, z1 + t / 2], color: STONE[0] });
    const fr = new THREE.Shape(); fr.moveTo(-hw, 0); fr.lineTo(hw, 0); fr.lineTo(hw, hh); fr.lineTo(-hw, hh); fr.closePath();
    const dh = new THREE.Path(); dh.moveTo(-dr, 0); dh.lineTo(dr, 0); dh.lineTo(dr, ds); dh.absarc(0, ds, dr, 0, Math.PI, false); dh.lineTo(-dr, 0);
    fr.holes.push(dh);
    B.stone.add(new THREE.ExtrudeGeometry(fr, { depth: t, bevelEnabled: false }), { pos: [0, 0, z0 - t], color: STONE[0] });
    // a deep portal: two stepped arches around the door
    for (const [rr, d, c] of [[dr + 0.5, 0.35, STONE[2]], [dr + 1.0, 0.2, STONE[1]]]) {
      const ring = new THREE.Shape(); ring.moveTo(-rr, 0); ring.lineTo(-dr, 0); ring.lineTo(-dr, ds); ring.absarc(0, ds, dr, Math.PI, 0, true); ring.lineTo(dr, 0); ring.lineTo(rr, 0); ring.lineTo(rr, ds); ring.absarc(0, ds, rr, 0, Math.PI, false); ring.closePath();
      B.stone.add(new THREE.ExtrudeGeometry(ring, { depth: d, bevelEnabled: false }), { pos: [0, 0, z0], color: c });
    }
    // footings outside the walls (the door stays clear)
    for (const sx of [-1, 1]) {
      B.stone.add(new THREE.BoxGeometry(0.8, 1.6, hd * 2 + 0.8), { pos: [sx * (hw + 0.2), 0.8, kz], color: STONE[1] });
      B.stone.add(new THREE.BoxGeometry(hw - dr - 1.0, 1.6, 0.8), { pos: [sx * (hw + dr + 1.4) / 2, 0.8, z0 + 0.2], color: STONE[1] });
    }
    B.stone.add(new THREE.BoxGeometry(hw * 2 + 0.8, 1.6, 0.8), { pos: [0, 0.8, z1 - 0.2], color: STONE[1] });
    const gable = new THREE.Shape(); gable.moveTo(-hw, 0); gable.lineTo(hw, 0); gable.lineTo(0, 9.5); gable.closePath();
    for (const gz of [z0 - 0.7, z1]) B.stone.add(new THREE.ExtrudeGeometry(gable, { depth: 0.7, bevelEnabled: false }), { pos: [0, hh, gz], color: STONE[0] });
    B.roof.add(gableGeo(hd * 2 - 0.4, hw * 2, 9.5, 0.3), { pos: [0, hh, kz], rot: [0, Math.PI / 2, 0], color: ROOF[0] });
    for (const bx of [-hw + 0.1, -3.3, 3.3, hw - 0.1]) {
      B.stone.add(new THREE.BoxGeometry(0.9, hh * 0.62, 1.5), { pos: [bx, hh * 0.31, z0 + 0.7], color: STONE[1] });
      B.stone.add(new THREE.BoxGeometry(0.7, hh * 0.38, 0.9), { pos: [bx, hh * 0.81, z0 + 0.4], color: STONE[1] });
      B.stone.add(new THREE.ConeGeometry(0.45, 2.2, 4), { pos: [bx, hh + 1.1, z0 + 0.4], rot: [0, Math.PI / 4, 0], color: STONE[2] });
    }
    // buttresses down the long sides
    for (let z = z0 - 4.1; z > z1 + 1; z -= 4) for (const sx of [-1, 1]) {
      B.stone.add(new THREE.BoxGeometry(1.4, hh * 0.7, 0.9), { pos: [sx * (hw + 0.6), hh * 0.35, z], color: STONE[1] });
      B.stone.add(new THREE.BoxGeometry(0.9, hh * 0.3, 0.7), { pos: [sx * (hw + 0.4), hh * 0.82, z], color: STONE[1] });
    }
    for (const x of [-5.4, 5.4]) this.windowAt(B, x, 8.5, z0 + 0.03, 0, true, 1.2, 6.5);
    this.windowAt(B, 0, 11.4, z0 + 0.03, 0, true, 1.6, 5.2);
    // rose window in the gable
    B.dark.add(new THREE.CircleGeometry(1.9, 24), { pos: [0, hh + 3.4, z0 + 0.02], color: '#2b2722' });
    B.glow.add(new THREE.CircleGeometry(1.6, 24), { pos: [0, hh + 3.4, z0 + 0.04], color: new THREE.Color(2.0, 1.15, 0.5) });
    for (let k = 0; k < 8; k++) B.dark.add(new THREE.PlaneGeometry(0.07, 3.2), { pos: [0, hh + 3.4, z0 + 0.05], rot: [0, 0, (k / 8) * Math.PI], color: '#2b2722' });
    // windows down the long sides, between the buttresses (the same ones glow inside)
    for (const z of [z0 - 6.1, z0 - 14.1]) for (const sx of [-1, 1]) this.windowAt(B, sx * (hw + 0.03), 8.6, z, (sx * Math.PI) / 2, R() < 0.85, 1.2, 5.2);
    [[-hw - 0.2, z0], [hw + 0.2, z0]].forEach(([x, z]) => this.tower(B, x, z, 1.35, 22, 7, { R, windows: 2, dormers: false }));
    this.tower(B, 0, KEEP.tower, 4.2, 38, 19, { R, windows: 7, roof: ROOF[1] });
    // flanking towers make the skyline
    this.tower(B, -12, -27, 2.4, 27, 12, { R });
    this.tower(B, 12, -29, 2.2, 23, 11, { R, roof: ROOF[2] });
    this.tower(B, -11, -42, 2.5, 32, 14, { R, roof: ROOF[1] });
    this.tower(B, 11, -42.5, 2.0, 35, 13, { R });
    this.tower(B, -16, -35.5, 1.8, 19, 8, { R, roof: ROOF[2] });
    this.tower(B, 16, -36, 1.9, 17, 8, { R });

    // town houses along the walls, leaving the courtyard open
    for (const side of [-1, 1]) {
      for (let zz = 8; zz > -24; zz -= 4.6) {
        for (const xx of [11.4, 15.4, 19.2]) {
          if (R() < 0.12 || (xx < 12 && zz < -12)) continue;
          const h = 4.5 + R() * 5 + (xx === 19 ? 1.5 : 0);
          this.house(B, side * xx + (R() - 0.5) * 0.8, zz + (R() - 0.5) * 0.8, 3.6, 3.8, h, { R, roof: ROOF[(R() * 3) | 0], wall: STONE[(R() * 3) | 0], rotY: R() < 0.5 ? 0 : Math.PI / 2 });
        }
      }
    }

    // paving inside the walls, and the path from the gate to the bridge
    B.cobble.add(new THREE.BoxGeometry(2 * wx - 2, 0.2, front - back - 2), { pos: [0, -0.08, (front + back) / 2], color: '#c9c3b8' });
    B.cobble.add(new THREE.BoxGeometry(5, 0.2, BRIDGE.z0 + 2 - front), { pos: [0, -0.06, (front + BRIDGE.z0 + 2) / 2], color: '#c2bcb0' });

    // the banner with the logo hangs on the great tower, above the hall roof
    const kb = this.carve(true, 3.1, 3.7);
    kb.position.set(0, 31.5, KEEP.tower + 4.2 * Math.cos(Math.PI / 8) + 0.03);
    this.scene.add(kb);
    this.keepPos = new THREE.Vector3(0, 30, kz);
    const keepHit = new THREE.Mesh(new THREE.BoxGeometry(17, 60, 30), new THREE.MeshBasicMaterial({ visible: false }));
    keepHit.position.set(0, 30, kz - 2);
    keepHit.userData.index = PAGES.length;
    this.keepHit = keepHit;
    this.scene.add(keepHit);
    this.landmark = { pos: new THREE.Vector3(0, 62, KEEP.tower), label: this.landmarkLabel, power: 0 };

    // lamp posts: along the path and on the bridge
    this.lamps = [];
    for (const z of [16, 21.5, 27]) for (const x of [-3, 3]) this.lamp(B, x, 0, z);
    for (let z = 33; z < BRIDGE.z1; z += 6.5) for (const x of [-2.5, 2.5]) this.lamp(B, x, BRIDGE.top + 0.9, z);
    for (const x of [-2.6, 2.6]) this.lamp(B, x, 0, LANDING.z - 3);
  }
  lamp(B, x, y, z, h = 2.6) {
    B.iron.add(new THREE.CylinderGeometry(0.05, 0.09, h, 8), { pos: [x, y + h / 2, z] });
    B.iron.add(new THREE.CylinderGeometry(0.16, 0.12, 0.08, 8), { pos: [x, y + h - 0.06, z] });
    B.iron.add(new THREE.ConeGeometry(0.24, 0.26, 8), { pos: [x, y + h + 0.42, z] });
    B.glow.add(new THREE.CylinderGeometry(0.13, 0.11, 0.34, 8), { pos: [x, y + h + 0.13, z], color: new THREE.Color(2.6, 1.6, 0.75) });
    this.lamps.push(new THREE.Vector3(x, y + h + 0.13, z));
  }

  /** the logo cut into a wall: a plane that sits on the stone (height 0 = size by width) */
  carve(mark, w, h) {
    const e = TX.engravedLogo(!mark);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h || w / e.aspect), new THREE.MeshStandardMaterial({ map: e.map, normalMap: e.normalMap, normalScale: new THREE.Vector2(1.4, 1.4), emissive: '#ffffff', emissiveMap: e.map, emissiveIntensity: 0.22, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.scene.add(m);
    return m;
  }

  /* ---------- the gatehouse, its portcullis and doors ---------- */
  buildGate() {
    const B = this.B, { w, spring } = GATE, r = w / 2, z = GATE.z;
    const s = new THREE.Shape();
    s.moveTo(-5.6, 0); s.lineTo(5.6, 0); s.lineTo(5.6, 13.5); s.lineTo(-5.6, 13.5); s.closePath();
    const hole = new THREE.Path();
    hole.moveTo(-r, 0); hole.lineTo(r, 0); hole.lineTo(r, spring); hole.absarc(0, spring, r, 0, Math.PI, false); hole.lineTo(-r, 0);
    s.holes.push(hole);
    const gh = new THREE.ExtrudeGeometry(s, { depth: 4.4, bevelEnabled: false });
    B.stone.add(gh, { pos: [0, 0, z - 2.2], color: STONE[0] });
    for (let k = 0; k < 7; k++) B.stone.add(new THREE.BoxGeometry(0.9, 1.1, 0.5), { pos: [-4.8 + k * 1.6, 14.05, z + 1.95], color: STONE[1] });
    // arch voussoirs: a darker ring around the opening
    const ring = new THREE.Shape(); ring.absarc(0, spring, r + 0.55, 0, Math.PI, false); ring.lineTo(-r, spring); ring.absarc(0, spring, r, Math.PI, 0, true); ring.closePath();
    B.stone.add(new THREE.ExtrudeGeometry(ring, { depth: 0.25, bevelEnabled: false }), { pos: [0, 0, z + 2.2], color: STONE[2] });
    // the banner with the full wordmark over the gate
    const ban = this.carve(false, 8.4, 0);
    ban.position.set(0, 9.4, z + 2.215);
    this.scene.add(ban);

    // the portcullis lifts first...
    const pc = new THREE.Group();
    const bars = [];
    for (let x = -2.0; x <= 2.01; x += 0.5) bars.push(new THREE.BoxGeometry(0.12, 6.8, 0.12).translate(x, 3.4, 0));
    for (let y = 0.8; y < 6.8; y += 1.1) bars.push(new THREE.BoxGeometry(4.3, 0.12, 0.12).translate(0, y, 0));
    for (let x = -2.0; x <= 2.01; x += 0.5) bars.push(new THREE.ConeGeometry(0.1, 0.35, 4).rotateX(Math.PI).translate(x, -0.15, 0));
    pc.add(new THREE.Mesh(mergeGeometries(bars.map((b) => b.toNonIndexed())), this.mats.iron));
    pc.position.set(0, 0, z + 1.4);
    pc.children[0].castShadow = true;
    this.portcullis = pc;
    // ...then the doors swing inward on their hinges
    const leaf = (sign, r = w / 2, spring = GATE.spring, z = GATE.z + 0.4) => {
      const sh = new THREE.Shape();
      if (sign < 0) { sh.moveTo(0, 0); sh.lineTo(r, 0); sh.lineTo(r, spring + r); sh.absarc(r, spring, r, Math.PI / 2, Math.PI, false); sh.lineTo(0, 0); }
      else { sh.moveTo(0, 0); sh.lineTo(-r, 0); sh.lineTo(-r, spring + r); sh.absarc(-r, spring, r, Math.PI / 2, 0, true); sh.lineTo(0, 0); }
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.32, bevelEnabled: false, curveSegments: 16 });
      g.translate(0, 0, -0.16);
      const p = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) uv.setXY(i, (sign < 0 ? p.getX(i) : -p.getX(i)) / r, p.getY(i) / (spring + r));
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: this.doorTex || (this.doorTex = TX.doorTexture()), roughness: 0.85 }));
      m.castShadow = true;
      const pivot = new THREE.Group();
      pivot.position.set(sign * r, 0, z);
      pivot.add(m);
      this.scene.add(pivot);
      return pivot;
    };
    this.doors = [leaf(-1), leaf(1)];
    // the keep's own doors, at the far side of the courtyard
    this.keepDoors = [leaf(-1, KEEP.dr, KEEP.ds, KEEP.z0 - KEEP.t / 2), leaf(1, KEEP.dr, KEEP.ds, KEEP.z0 - KEEP.t / 2)];
    this.scene.add(pc);
  }

  /* ---------- the arched stone bridge to the landing ---------- */
  buildBridge() {
    const B = this.B, L = BRIDGE.z1 - BRIDGE.z0, top = BRIDGE.top;
    const s = new THREE.Shape();
    s.moveTo(0, top); s.lineTo(L, top); s.lineTo(L, -5);
    const piers = [3, 14.5, 25.5, 36.5, L - 3];
    for (let k = piers.length - 1; k > 0; k--) {
      const b = piers[k] - (k === piers.length - 1 ? 0 : 1.2), a = piers[k - 1] + (k === 1 ? 0 : 1.2);
      const mid = (a + b) / 2, half = (b - a) / 2;
      for (let i = 0; i <= 16; i++) { const t = i / 16; s.lineTo(mid + half * Math.cos(Math.PI * t), -5 + 3.7 * Math.sin(Math.PI * t)); }
      if (k > 1) { s.lineTo(a, -11); s.lineTo(piers[k - 1], -14.5); s.lineTo(piers[k - 1] - 1.2, -11); s.lineTo(piers[k - 1] - 1.2, -5); }
    }
    s.lineTo(0, -5); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: BRIDGE.w, bevelEnabled: false, curveSegments: 4 });
    g.rotateY(-Math.PI / 2); g.translate(BRIDGE.w / 2, 0, BRIDGE.z0);
    B.stone.add(g, { color: STONE[0] });
    for (const x of [-1, 1]) {
      B.stone.add(new THREE.BoxGeometry(0.4, 0.9, L), { pos: [x * (BRIDGE.w / 2 - 0.2), top + 0.45, BRIDGE.z0 + L / 2], color: STONE[1] });
      for (let z = BRIDGE.z0 + 2; z < BRIDGE.z1; z += 3.25) B.stone.add(new THREE.BoxGeometry(0.55, 1.25, 0.55), { pos: [x * (BRIDGE.w / 2 - 0.2), top + 0.62, z], color: STONE[1] });
    }
    B.cobble.add(new THREE.BoxGeometry(BRIDGE.w - 0.8, 0.06, L), { pos: [0, top + 0.03, BRIDGE.z0 + L / 2], color: '#efe3d0' });
    // steps down to the landing
    for (let k = 0; k < 4; k++) B.stone.add(new THREE.BoxGeometry(BRIDGE.w, 0.24, 0.7), { pos: [0, top - 0.24 * (k + 0.5), BRIDGE.z1 + 0.35 + k * 0.7], color: STONE[1] });
  }

  /* ---------- the courtyard between the gate and the keep: a processional way lit by lamps ---------- */
  buildCourt() {
    const B = this.B;
    const BOX = (w, h, d) => new THREE.BoxGeometry(w, h, d), CYL = (a, b, h, s = 12) => new THREE.CylinderGeometry(a, b, h, s);
    // the processional way: a darker paved strip from the gate to the keep door
    B.cobble.add(BOX(4.6, 0.06, GATE.z - KEEP.z0 - 1), { pos: [0, 0.04, (GATE.z + KEEP.z0) / 2 - 0.5], color: '#9e978c' });
    for (const z of [7, 1, -5, -11]) for (const x of [-3.4, 3.4]) this.lamp(B, x, 0, z, 3.2);
    // stone knights guard the keep door, swords planted before them
    for (const sx of [-1, 1]) this.knight(B, sx * 3.7, KEEP.z0 + 3.4, 1.55, true);
    // standards on tall poles along the way
    const flag = this.flagMat || (this.flagMat = new THREE.MeshStandardMaterial({ map: TX.keepBanner(), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85, emissive: '#ffffff', emissiveIntensity: 0.08 }));
    if (!flag.emissiveMap) flag.emissiveMap = flag.map;
    for (const z of [4, -8]) for (const sx of [-1, 1]) {
      const fx = sx * 8.6;
      B.iron.add(CYL(0.07, 0.09, 9, 8), { pos: [fx, 4.5, z] });
      B.iron.add(BOX(1.9, 0.08, 0.08), { pos: [fx, 8.6, z + 0.1] });
      B.gold.add(new THREE.ConeGeometry(0.14, 0.5, 6), { pos: [fx, 9.25, z] });
      const f = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 4.5), flag);
      f.position.set(fx, 6.35, z + 0.14); f.castShadow = true;
      this.scene.add(f);
      (this.flags = this.flags || []).push(f);
    }

    // merge every batch into its mesh
    const add = (m) => { this.scene.add(m); return m; };
    this.stoneMesh = add(B.stone.mesh(this.mats.stone));
    add(B.roof.mesh(this.mats.roof));
    add(B.timber.mesh(this.mats.timber));
    add(B.iron.mesh(this.mats.iron));
    add(B.cobble.mesh(this.mats.cobble, { cast: false }));
    add(B.glow.mesh(this.mats.glow, { cast: false, receive: false }));
    add(B.wood.mesh(this.mats.woodV));
    add(B.paint.mesh(this.mats.paint));
    add(B.dark.mesh(this.mats.dark, { cast: false }));
    add(B.gold.mesh(this.mats.gold));
    this.hitTargets = [this.keepHit];
    this.occluders = [this.stoneMesh, ...this.doors.map((d) => d.children[0])];
    // halos around every lamp, brazier and candle
    const hp = new Float32Array(this.lamps.length * 3);
    this.lamps.forEach((l, k) => l.toArray(hp, k * 3));
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(hp, 3));
    this.halos = new THREE.Points(hg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uScale: { value: 300 } },
      vertexShader: 'uniform float uScale; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(uScale * 1.4 / -mv.z, 160.0); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(1.0 - d, 0.0), 2.2); gl_FragColor = vec4(vec3(1.0, 0.62, 0.28) * a * 0.9, 1.0); }',
    }));
    this.scene.add(this.halos);
  }

  /** an armoured figure: a statue in the courtyard or a guard in the hall */
  knight(B, x, z, s = 1, statue = false, rotY = 0) {
    const T = statue ? B.stone : B.iron, col = statue ? STONE[1] : '#ffffff';
    const c = Math.cos(rotY), sn = Math.sin(rotY);
    const at = (lx, y, lz) => [x + c * lx + sn * lz, y * s, z - sn * lx + c * lz];
    if (statue) B.stone.add(new THREE.BoxGeometry(1.4 * s, 0.9, 1.4 * s), { pos: [x, 0.45, z], color: STONE[2] });
    const y0 = statue ? 0.9 / s : 0;
    const part = (geo, lx, y, lz, rot = [0, 0, 0]) => T.add(geo.scale(s, s, s), { pos: at(lx * s, y + y0, lz * s), rot: [rot[0], rot[1] + rotY, rot[2]], color: col });
    part(new THREE.CylinderGeometry(0.22, 0.5, 1.3, 10), 0, 0.65, 0);           // skirt of mail
    part(new THREE.CylinderGeometry(0.34, 0.24, 0.8, 10), 0, 1.65, 0);          // breastplate
    part(new THREE.SphereGeometry(0.3, 10, 8), -0.36, 1.98, 0);                 // pauldrons
    part(new THREE.SphereGeometry(0.3, 10, 8), 0.36, 1.98, 0);
    part(new THREE.CylinderGeometry(0.2, 0.22, 0.42, 10), 0, 2.32, 0);          // great helm
    part(new THREE.ConeGeometry(0.2, 0.18, 10), 0, 2.62, 0);
    part(new THREE.BoxGeometry(0.1, 0.9, 0.12), -0.42, 1.45, 0.12, [0.25, 0, 0.05]); // arms reaching to the sword
    part(new THREE.BoxGeometry(0.1, 0.9, 0.12), 0.42, 1.45, 0.12, [0.25, 0, -0.05]);
    part(new THREE.BoxGeometry(0.75, 1.2, 0.08), 0, 1.25, -0.32);               // cloak
    // the sword, point down, hands on the pommel
    part(new THREE.BoxGeometry(0.09, 1.25, 0.03), 0, 0.68, 0.48);
    part(new THREE.BoxGeometry(0.5, 0.06, 0.07), 0, 1.33, 0.48);
    part(new THREE.CylinderGeometry(0.035, 0.035, 0.25, 6), 0, 1.48, 0.48);
  }

  /* ---------- the throne room inside the keep, and the king on his throne ---------- */
  buildThrone() {
    const { z0, z1, hw, h, t } = KEEP, kz = (z0 + z1) / 2, ix = hw - t, iz0 = z0 - t, iz1 = z1 + t;
    const B = this.B, R = rng(83);
    const I = {
      stone: new Batch(3), floor: new Batch(2.6), cloth: new Batch(1), wood: new Batch(1), gold: new Batch(1), iron: new Batch(1), glow: new Batch(1), skin: new Batch(1),
    };
    const BOX = (w, hh, d) => new THREE.BoxGeometry(w, hh, d), CYL = (a, b, hh, s = 14) => new THREE.CylinderGeometry(a, b, hh, s), SPH = (r, s = 14) => new THREE.SphereGeometry(r, s, Math.max(6, s * 0.7 | 0));
    const G = (r, g, b) => new THREE.Color(r, g, b);
    const limb = (bat, a, b, r0, r1, color) => {
      const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), d = Bv.clone().sub(A);
      const g = CYL(r1, r0, d.length(), 10);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
      g.translate((A.x + Bv.x) / 2, (A.y + Bv.y) / 2, (A.z + Bv.z) / 2);
      bat.add(g, { color });
    };

    // floor of polished dark flagstones, a long wine-red carpet with gold borders
    I.floor.add(BOX(ix * 2, 0.12, iz0 - iz1), { pos: [0, 0.06, kz], color: '#77726b' });
    const cz0 = iz0 - 0.4, cz1 = z1 + 4.6, cl = cz0 - cz1;
    I.cloth.add(BOX(2.8, 0.03, cl), { pos: [0, 0.135, (cz0 + cz1) / 2], color: '#5a1214' });
    for (const sx of [-1, 1]) I.gold.add(BOX(0.12, 0.035, cl), { pos: [sx * 1.32, 0.14, (cz0 + cz1) / 2] });

    // the dais: three broad steps up to the throne
    for (let k = 0; k < 3; k++) {
      const w = 9.5 - k * 2.2, d = 4.6 - k * 1.1;
      I.stone.add(BOX(w, 0.36, d), { pos: [0, 0.18 + k * 0.36, z1 + t + d / 2], color: k === 2 ? '#8a8379' : '#9a938a' });
      I.cloth.add(BOX(2.8, 0.37, 0.04), { pos: [0, 0.18 + k * 0.36, z1 + t + d + 0.01], color: '#5a1214' });
    }
    const top = 1.08, tz = z1 + t + 1.25; // the throne stands on the top step

    // pillars down both sides, with ribbed arches springing across the hall
    const pz = [];
    for (let z = iz0 - 3.2; z > z1 + 5.5; z -= 4) pz.push(z);
    for (const z of pz) for (const sx of [-1, 1]) {
      const x = sx * 4.4;
      I.stone.add(BOX(1.3, 0.6, 1.3), { pos: [x, 0.3, z], color: '#9a938a' });
      I.stone.add(CYL(0.44, 0.5, 11.4, 14), { pos: [x, 6.3, z], color: '#a8a198' });
      I.stone.add(BOX(1.15, 0.7, 1.15), { pos: [x, 12.3, z], color: '#8f887e' });
      // a pointed rib from each pillar up to the ridge
      const rib = new THREE.Shape(), w = 4.4, rise = 3;
      rib.moveTo(0, 0); rib.quadraticCurveTo(0, rise * 0.9, w, rise); rib.lineTo(w, rise + 0.45); rib.quadraticCurveTo(-0.45, rise + 0.3, -0.45, 0); rib.closePath();
      I.stone.add(new THREE.ExtrudeGeometry(rib, { depth: 0.4, bevelEnabled: false }), { pos: [x, 12.6, z - 0.2], scale: [-sx, 1, 1], color: '#8f887e' });
      // a rib down the side wall to meet the pillar head
      I.stone.add(BOX(Math.abs(ix - 4.4) + 0.2, 0.45, 0.4), { pos: [sx * (4.4 + ix) / 2, 12.55, z], color: '#8f887e' });
    }
    // timber ceiling and beams
    I.wood.add(BOX(ix * 2, 0.4, iz0 - iz1), { pos: [0, h - 0.2, kz], color: '#3a281c' });
    I.wood.add(BOX(0.5, 0.6, iz0 - iz1), { pos: [0, h - 0.6, kz], color: '#2f2016' });
    for (const z of pz) I.wood.add(BOX(ix * 2, 0.5, 0.45), { pos: [0, h - 0.6, z], color: '#2f2016' });

    // tall windows down both walls: cold winter light coming in
    const cold = G(0.55, 0.68, 0.95);
    const IW = { dark: I.iron, glow: I.glow };
    for (const z of [pz[0] - 2, pz[2] - 2]) for (const sx of [-1, 1]) this.windowAt(IW, sx * (ix - 0.02), 8.6, z, sx > 0 ? -Math.PI / 2 : Math.PI / 2, cold, 1.2, 5.2);
    // and the great window behind the throne, where the light pours in
    this.windowAt(IW, 0, 10.4, z1 + t + 0.02, 0, G(2.6, 2.55, 2.4), 3.4, 8.2);

    // banners: two long ones either side of the great window, and one between every window
    const flag = this.flagMat || (this.flagMat = new THREE.MeshStandardMaterial({ map: TX.keepBanner(), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85, emissive: '#ffffff', emissiveIntensity: 0.08 }));
    if (!flag.emissiveMap) flag.emissiveMap = flag.map;
    const hang = (x, y, z, ry, w, hh) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), flag);
      m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true;
      this.scene.add(m);
      I.iron.add(BOX(w + 0.4, 0.09, 0.09), { pos: [x, y + hh / 2 + 0.05, z], rot: [0, ry, 0] });
    };
    for (const sx of [-1, 1]) hang(sx * 3.9, 8.8, z1 + t + 0.08, 0, 2.2, 6.6);
    for (const z of [pz[0] + 1.6, pz[1] - 2]) for (const sx of [-1, 1]) hang(sx * (ix - 0.08), 8.2, z, sx > 0 ? -Math.PI / 2 : Math.PI / 2, 1.6, 4.8);

    // braziers down the carpet and beside the dais; their fire lights the room
    this.fires = [];
    const brazier = (x, z, s = 1, y = 0) => {
      I.iron.add(CYL(0.05 * s, 0.07 * s, 1.1 * s, 6), { pos: [x, y + 0.55 * s, z] });
      for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; I.iron.add(BOX(0.06, 0.7 * s, 0.06), { pos: [x + Math.cos(a) * 0.22 * s, y + 0.3 * s, z + Math.sin(a) * 0.22 * s], rot: [0, -a, 0.35 * (k % 2 ? 1 : -1)] }); }
      I.iron.add(CYL(0.55 * s, 0.25 * s, 0.4 * s, 12), { pos: [x, y + 1.25 * s, z] });
      for (let k = 0; k < 5; k++) {
        const a = R() * 6.28, d = k ? 0.18 * s : 0, hh = (k ? 0.35 + R() * 0.25 : 0.7) * s;
        I.glow.add(new THREE.ConeGeometry((k ? 0.1 : 0.2) * s, hh, 6), { pos: [x + Math.cos(a) * d, y + 1.45 * s + hh / 2, z + Math.sin(a) * d], rot: [(R() - 0.5) * 0.4, 0, (R() - 0.5) * 0.4], color: k ? G(1.9, 0.6, 0.12) : G(2.3, 1.05, 0.25) });
      }
      const L = new THREE.PointLight(G(1, 0.55, 0.22), 0, 18, 1.5);
      L.position.set(x, y + 2.3 * s, z);
      this.scene.add(L);
      this.fires.push({ L, base: 14 * s, ph: R() * 10 });
      this.lamps.push(new THREE.Vector3(x, y + 1.9 * s, z));
    };
    for (const z of [pz[0] - 2, pz[2] - 2]) for (const sx of [-1, 1]) brazier(sx * 2.4, z, 0.9);
    for (const sx of [-1, 1]) brazier(sx * 3.6, z1 + t + 3.2, 1.1, 0.72);

    // iron chandeliers on chains
    for (const z of [pz[1], pz[3]].filter((v) => v !== undefined)) {
      I.iron.add(new THREE.TorusGeometry(1.5, 0.06, 6, 28), { pos: [0, 10.5, z], rot: [Math.PI / 2, 0, 0] });
      I.iron.add(CYL(0.03, 0.03, h - 11, 4), { pos: [0, (h + 10.5) / 2, z] });
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2, x = Math.cos(a) * 1.5, zz = z + Math.sin(a) * 1.5;
        I.gold.add(CYL(0.05, 0.05, 0.3, 6), { pos: [x, 10.7, zz] });
        I.glow.add(new THREE.ConeGeometry(0.05, 0.16, 6), { pos: [x, 10.95, zz], color: G(3, 2, 0.8) });
      }
      this.lamps.push(new THREE.Vector3(0, 10.9, z));
    }

    // the throne: carved dark stone with a pointed gothic back, gold trim and finials
    const ts = '#4a4641';
    I.stone.add(BOX(2.1, 0.95, 1.6), { pos: [0, top + 0.475, tz], color: ts });
    I.cloth.add(BOX(1.7, 0.12, 1.3), { pos: [0, top + 1.0, tz + 0.05], color: '#3b0d10' });
    for (const sx of [-1, 1]) {
      I.stone.add(BOX(0.34, 0.6, 1.5), { pos: [sx * 1.0, top + 1.25, tz + 0.02], color: ts });
      I.gold.add(BOX(0.38, 0.06, 1.54), { pos: [sx * 1.0, top + 1.57, tz + 0.02] });
      I.gold.add(SPH(0.13, 10), { pos: [sx * 1.0, top + 1.62, tz + 0.78] });
    }
    const back = new THREE.Shape(), bw = 1.15, bh = 4.6;
    back.moveTo(-bw, 0); back.lineTo(bw, 0); back.lineTo(bw, bh - 1.2); back.quadraticCurveTo(bw, bh - 0.3, 0, bh); back.quadraticCurveTo(-bw, bh - 0.3, -bw, bh - 1.2); back.closePath();
    I.stone.add(new THREE.ExtrudeGeometry(back, { depth: 0.42, bevelEnabled: false }), { pos: [0, top + 0.9, tz - 0.8], color: ts });
    const inner = new THREE.Shape(), iw = 0.78, ih = 3.5;
    inner.moveTo(-iw, 0); inner.lineTo(iw, 0); inner.lineTo(iw, ih - 0.9); inner.quadraticCurveTo(iw, ih - 0.2, 0, ih); inner.quadraticCurveTo(-iw, ih - 0.2, -iw, ih - 0.9); inner.closePath();
    I.stone.add(new THREE.ShapeGeometry(inner, 8), { pos: [0, top + 1.1, tz - 0.37], color: '#6a645b' });
    for (const [x, y] of [[-bw, bh - 1.2], [bw, bh - 1.2], [0, bh]]) {
      I.gold.add(new THREE.ConeGeometry(0.1, 0.55, 6), { pos: [x, top + 0.9 + y + 0.27, tz - 0.6] });
      I.gold.add(SPH(0.08, 8), { pos: [x, top + 0.9 + y + 0.02, tz - 0.6] });
    }

    // the empty throne keeps its seat cushion; the logo is engraved into the back panel (below)
    const seat = top + 1.06, kzs = tz + 0.05;
    I.cloth.add(BOX(1.5, 0.22, 1.2), { pos: [0, top + 1.12, tz + 0.08], color: '#5a1214' });

    // two guards at the foot of the dais
    for (const sx of [-1, 1]) this.knight(I, sx * 3.2, z1 + t + 5.4, 1.05, false, 0);

    // merge: stone and floor without snow, polished floor
    const inStone = new THREE.MeshStandardMaterial({ ...TX.stoneSet(), vertexColors: true, roughness: 0.8 });
    const floor = new THREE.MeshStandardMaterial({ ...TX.stoneSet(), vertexColors: true, roughness: 0.32, metalness: 0.15 });
    const mats = {
      stone: inStone, floor,
      cloth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }),
      wood: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
      gold: this.mats.gold,
      iron: new THREE.MeshStandardMaterial({ vertexColors: true, color: '#3a3633', roughness: 0.45, metalness: 0.7 }),
      glow: this.mats.glow,
      skin: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
    };
    this.hall = new THREE.Group();
    for (const k of Object.keys(I)) if (I[k].parts.length) this.hall.add(I[k].mesh(mats[k], { cast: k !== 'glow' && k !== 'floor', receive: k !== 'glow' }));
    this.scene.add(this.hall);
    this.kingPos = new THREE.Vector3(0, seat + 1.4, kzs);
    // the Zarivaa mark, engraved in colour into the back of the throne
    const em = this.carve(true, 1.35, 1.64);
    em.position.set(0, top + 2.95, tz - 0.355);
    this.hallLight = new THREE.PointLight(G(1, 0.97, 0.92), 0, 40, 1.2);
    this.hallLight.position.set(0, 9, z1 + t + 1.5);
    this.scene.add(this.hallLight);
  }

  /* ---------- trees on the island: dark conifers, broadleaf clumps and undergrowth ---------- */
  buildTrees() {
    const R = rng(61), pts = [];
    for (let tries = 0; tries < 1400 && pts.length < (this.mobile ? 90 : 170); tries++) {
      const a = R() * Math.PI * 2, u = 0.25 + Math.sqrt(R()) * 0.68;
      const rr = islandR(a) * u, x = IC.x + Math.cos(a) * rr, z = IC.y + Math.sin(a) * rr;
      if (Math.abs(x) < WALL.x + 4 && z < WALL.front + 4 && z > WALL.back - 4) continue;
      if (Math.abs(x) < 7 && z > WALL.front) continue;
      const bush = R() < 0.3;
      pts.push({ x, z, y: this.topY(x, z, u), s: bush ? 0.35 + R() * 0.3 : 0.9 + R() * 0.9, kind: bush ? 2 : R() < 0.8 ? 0 : 1, c: R(), rot: R() * 6 });
    }
    // lumpy, smooth-shaded crowns: the vertices are pushed in and out by noise
    const lump = (g, amt, f) => {
      g.deleteAttribute('uv'); g.deleteAttribute('normal');
      g = mergeVertices(g);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i), l = Math.hypot(x, z) || 1;
        const n = (fbm2(x * f + y * 0.7, z * f - y * 0.9, 3) - 0.5) * amt;
        p.setXYZ(i, x + (x / l) * n, y + n * 0.4, z + (z / l) * n);
      }
      g.computeVertexNormals();
      return g;
    };
    const conifer = lump(mergeGeometries([0, 1, 2, 3, 4].map((k) => new THREE.ConeGeometry(1.15 - k * 0.2, 1.7 - k * 0.12, 12, 3).translate(0, 1.0 + k * 0.78, 0).toNonIndexed())), 0.5, 2.4);
    const broad = lump(mergeGeometries([[0, 1.9, 0, 1.15], [0.75, 1.5, 0.35, 0.8], [-0.65, 1.55, -0.2, 0.85], [0.1, 2.55, -0.35, 0.75], [-0.2, 1.4, 0.7, 0.7]]
      .map(([x, y, z, s]) => new THREE.IcosahedronGeometry(s, 2).translate(x, y, z))), 0.55, 2.0);
    const mat = snowify(new THREE.MeshStandardMaterial({ roughness: 0.92 }), 0.3, 0.85);
    const kinds = [conifer, broad, broad].map((g) => new THREE.InstancedMesh(g, mat, pts.length));
    const counts = [0, 0, 0];
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.18, 1.6, 6).translate(0, 0.8, 0), this.mats.wood, pts.length);
    const tones = [[new THREE.Color('#162018'), new THREE.Color('#223024')], [new THREE.Color('#34472a'), new THREE.Color('#56632f')], [new THREE.Color('#3b4a29'), new THREE.Color('#5e5f34')]];
    const tmp = new THREE.Color();
    let tk = 0;
    pts.forEach((p) => {
      const m = kinds[p.kind], k = counts[p.kind]++;
      const sy = p.kind === 0 ? 1.35 : 1;
      _m.compose(_v.set(p.x, p.y + (p.kind === 2 ? -1.1 * p.s : 0), p.z), _q.setFromEuler(_e.set(0, p.rot, 0)), _s.set(p.s, p.s * sy, p.s));
      m.setMatrixAt(k, _m);
      m.setColorAt(k, tmp.copy(tones[p.kind][0]).lerp(tones[p.kind][1], p.c));
      if (p.kind !== 2) { _m.compose(_v.set(p.x, p.y, p.z), _q.identity(), _s.set(p.s, p.s, p.s)); trunk.setMatrixAt(tk++, _m); }
    });
    kinds.forEach((m, i) => { m.count = counts[i]; m.castShadow = true; m.receiveShadow = true; this.scene.add(m); });
    trunk.count = tk; trunk.castShadow = true;
    this.scene.add(trunk);
  }

  /* ---------- the waterfall pouring off the island into the clouds ---------- */
  buildWaterfall() {
    const a = 2.25, rr = islandR(a) - 0.6;
    const ox = IC.x + Math.cos(a) * rr, oz = IC.y + Math.sin(a) * rr;
    const out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), across = new THREE.Vector3(-out.z, 0, out.x);
    const N = 40, pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, y = -0.4 - t * 78, o = 1.5 + Math.sqrt(t) * 9, w = 2.6 + t * 6;
      for (const s of [-1, 1]) {
        const p = new THREE.Vector3(ox, y, oz).addScaledVector(out, o).addScaledVector(across, s * w);
        pos.push(p.x, p.y, p.z); uv.push(s > 0 ? 1 : 0, t);
      }
      if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    // the stream that feeds it, across the grass
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.fallMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]),
      vertexShader: `#include <fog_pars_vertex>
        varying vec2 vUv;
        void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: `${NOISE_GLSL}
        #include <fog_pars_fragment>
        uniform float uTime; varying vec2 vUv;
        void main(){
          float x = vUv.x, t = vUv.y;
          float edge = smoothstep(0.0, 0.22, x) * smoothstep(1.0, 0.78, x);
          float s = vnoise(vec2(x * 22.0, t * 9.0 - uTime * 2.2)) * 0.6 + vnoise(vec2(x * 50.0, t * 20.0 - uTime * 3.5)) * 0.4;
          float a = edge * (0.35 + 0.65 * s) * (1.0 - smoothstep(0.55, 1.0, t)) * smoothstep(0.0, 0.03, t);
          vec3 col = vec3(0.74, 0.8, 0.88) * (0.75 + 0.5 * s);
          gl_FragColor = vec4(col, a * 0.85);
          #include <fog_fragment>
        }`,
    });
    this.fallMat.uniforms.uTime = this.uniforms.uTime;
    const fall = new THREE.Mesh(g, this.fallMat);
    fall.renderOrder = 2;
    this.scene.add(fall);
    this.fallTop = new THREE.Vector3(ox, 0, oz).addScaledVector(out, 2);
    this.fallBase = new THREE.Vector3(ox, -60, oz).addScaledVector(out, 9);
    // a pool and stream on top
    const pool = new THREE.Mesh(new THREE.CircleGeometry(3.2, 24), new THREE.MeshStandardMaterial({ color: '#8fb3c9', roughness: 0.15, metalness: 0.3 }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(ox - out.x * 4, 0.05, oz - out.z * 4);
    this.scene.add(pool);
  }

  /* ---------- cloud puffs around and under the island ---------- */
  buildPuffs() {
    const R = rng(71), N = this.mobile ? 140 : 260;
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index; g.attributes.position = base.attributes.position; g.attributes.uv = base.attributes.uv;
    const iPos = new Float32Array(N * 3), iScale = new Float32Array(N), iSeed = new Float32Array(N);
    let k = 0;
    const put = (x, y, z, s) => { if (k >= N) return; iPos.set([x, y, z], k * 3); iScale[k] = s; iSeed[k] = R(); k++; };
    // puffs hugging the island's underside and the waterfall's foot
    for (let i = 0; i < N * 0.3; i++) { const a = R() * Math.PI * 2, d = 20 + R() * 36; put(IC.x + Math.cos(a) * d, -62 + R() * 34, IC.y + Math.sin(a) * d, 18 + R() * 22); }
    for (let i = 0; i < 6; i++) put(this.fallBase.x + (R() - 0.5) * 14, -58 + R() * 14, this.fallBase.z + (R() - 0.5) * 14, 16 + R() * 10);
    // low fog banks drifting across the island's meadows, kept off the approach to the gate
    for (let i = 0; i < 40; i++) { const a = R() * Math.PI * 2, d = 30 + R() * 32, x = IC.x + Math.cos(a) * d, z = IC.y + Math.sin(a) * d; if ((z > 4 && Math.abs(x) < 18) || (Math.abs(x) < 16 && z < -10)) continue; put(x, -1 + R() * 7, z, 12 + R() * 16); }
    // a wide field of puffs rising out of the sea toward the horizon
    while (k < N) { const a = R() * Math.PI * 2, d = 70 + Math.pow(R(), 0.7) * 520; put(Math.cos(a) * d, -78 + R() * 36, IC.y + Math.sin(a) * d, 40 + R() * 90 + d * 0.08); }
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(iPos, 3));
    g.setAttribute('iScale', new THREE.InstancedBufferAttribute(iScale, 1));
    g.setAttribute('iSeed', new THREE.InstancedBufferAttribute(iSeed, 1));
    g.instanceCount = N;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { uMap: { value: TX.puffTexture() }, uSun: { value: SUN }, uHor: { value: HORIZON }, uTime: this.uniforms.uTime },
      vertexShader: `attribute vec3 iPos; attribute float iScale; attribute float iSeed;
        uniform float uTime; varying vec2 vUv; varying float vH; varying float vSide; varying float vDist; varying float vNear;
        void main(){
          vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 c = iPos + vec3(sin(uTime * 0.03 + iSeed * 20.0) * 4.0, 0.0, 0.0);
          vec3 w = c + (right * position.x + up * position.y * 0.62) * iScale;
          vUv = uv; vH = position.y + 0.5; vSide = dot(normalize(right * position.x), vec3(0.8, 0.24, 0.1));
          vec4 mv = viewMatrix * vec4(w, 1.0);
          vDist = -mv.z; vNear = smoothstep(iScale * 0.4, iScale * 1.2, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform sampler2D uMap; uniform vec3 uHor; varying vec2 vUv; varying float vH; varying float vSide; varying float vDist; varying float vNear;
        void main(){
          float a = texture2D(uMap, vUv).a;
          vec3 shade = vec3(0.13, 0.15, 0.18), lit = vec3(0.42, 0.45, 0.5);
          vec3 col = mix(shade, lit, clamp(vH * 0.9 + vSide * 0.35, 0.0, 1.0));
          col = mix(col, uHor * 0.95, smoothstep(150.0, 900.0, vDist));
          gl_FragColor = vec4(col, a * 0.9 * vNear);
        }`,
    });
    const puffs = new THREE.Mesh(g, mat);
    puffs.frustumCulled = false;
    puffs.renderOrder = 3;
    this.scene.add(puffs);
  }

  /* ---------- two small castles far away on their own islands ---------- */
  buildDistant() {
    const R = rng(97);
    const make = (cx, cy, cz, sc, seed) => {
      const grp = new THREE.Group();
      const isl = this.islandGeo({ cx: 0, cz: 0, r0: 14, depth: 26, seed, rings: 6, segs: 36, rough: 0.7 });
      grp.add(new THREE.Mesh(isl.top, this.mats.grass), new THREE.Mesh(isl.under, this.mats.rock));
      const B = { stone: new Batch(4), roof: new Batch(3), glow: new Batch(1), iron: new Batch(1), dark: new Batch(1) };
      const save = this.spires; this.spires = [];
      this.tower(B, 0, -2, 2.6, 20, 9, { R, windows: 3 });
      this.tower(B, -5, 1, 1.8, 13, 6, { R, windows: 1 });
      this.tower(B, 5, 0, 2, 15, 7, { R, windows: 2 });
      B.stone.add(new THREE.BoxGeometry(12, 6, 6), { pos: [0, 3, 2], color: '#e2d3b8' });
      this.spires = save;
      grp.add(B.stone.mesh(this.mats.stone, { cast: false }), B.roof.mesh(this.mats.roof, { cast: false }), B.glow.mesh(this.mats.glow, { cast: false, receive: false }), B.iron.mesh(this.mats.iron, { cast: false }), B.dark.mesh(this.mats.dark, { cast: false }));
      grp.position.set(cx, cy, cz); grp.scale.setScalar(sc);
      this.scene.add(grp);
      return grp;
    };
    this.distant = [make(-230, 26, -380, 1.1, 2), make(300, -6, -470, 0.9, 5)];
  }

  /* ---------- birds circling the towers ---------- */
  buildBirds() {
    const N = this.mobile ? 14 : 26, R = rng(13);
    const wing = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0.25), new THREE.Vector3(0, 0, -0.35), new THREE.Vector3(1.1, 0.05, -0.15)]);
    wing.computeVertexNormals();
    const mat = new THREE.MeshBasicMaterial({ color: '#2a1f2c', side: THREE.DoubleSide });
    this.wingL = new THREE.InstancedMesh(wing, mat, N);
    this.wingR = new THREE.InstancedMesh(wing, mat, N);
    this.birds = Array.from({ length: N }, (_, i) => {
      const flock = i % 3;
      return { r: [34, 52, 70][flock] + (R() - 0.5) * 8, y: [30, 40, 22][flock] + (R() - 0.5) * 5, sp: [0.11, -0.08, 0.06][flock] * (0.9 + R() * 0.2), ph: flock * 2.1 + R() * 0.5, fl: R() * 6, s: 0.8 + R() * 0.4 };
    });
    this.wingL.frustumCulled = this.wingR.frustumCulled = false;
    this.scene.add(this.wingL, this.wingR);
  }

  /* ---------- post: bloom, then a warm grade, vignette, grain and the intro fade ---------- */
  buildPost() {
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: this.mobile ? 0 : 4 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    if (!this.mobile) {
      this.ao = new GTAOPass(this.scene, this.camera, 512, 512);
      this.ao.blendIntensity = 0.9;
      this.ao.updateGtaoMaterial({ radius: 1.4, distanceExponent: 1.6, thickness: 2.5, scale: 1.1, samples: 12 });
      this.composer.addPass(this.ao);
    }
    this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.5, 0.6, 0.86);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.finalPass = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uIntro: { value: 0 }, uFlash: { value: 0 }, uFade: { value: 0 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform float uIntro; uniform float uFlash; uniform float uFade; varying vec2 vUv;
        float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime) * 43758.5453); }
        void main(){
          vec2 c = vUv - 0.5;
          vec3 col = texture2D(tDiffuse, vUv).rgb;
          float vig = smoothstep(1.0, 0.3, length(c * vec2(1.1, 1.0)));
          float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = mix(vec3(lum), col, 0.78);                                              // drained of colour
          col *= mix(vec3(0.86, 0.93, 1.06), vec3(1.04, 1.0, 0.95), smoothstep(0.05, 0.6, lum)); // cold shadows, faintly warm lights
          col = pow(max(col, 0.0), vec3(1.14));
          col *= mix(0.42, 1.0, vig);
          col += (rnd(vUv * 900.0) - 0.5) * 0.035;
          // the light from the great window floods the screen, then settles into the next section's green-black
          float glow = uFlash * (1.2 - length(c) * 0.5);
          col = mix(col, vec3(1.0, 0.985, 0.95), clamp(glow, 0.0, 1.0));
          col = mix(col, vec3(0.012, 0.082, 0.012), uFade);
          gl_FragColor = vec4(col * uIntro, 1.0);
        }`,
    });
    this.finalPass.uniforms.uTime = this.uniforms.uTime;
    this.finalPass.uniforms.uIntro = this.uniforms.uIntro;
    this.finalPass.uniforms.uFlash = this.uniforms.uFlash;
    this.finalPass.uniforms.uFade = this.uniforms.uFade;
    this.composer.addPass(this.finalPass);
  }

  /* ---------- interaction ---------- */
  bindEvents() {
    const el = this.renderer.domElement;
    const ndc = (e) => { const r = el.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1]; };
    const activate = (idx) => { if (idx === PAGES.length) this.onLandmarkClick(); else if (idx >= 0) this.onPortalClick(idx); };
    let dragging = false, last = null, moved = 0;
    this._onMove = (e) => {
      const [x, y] = ndc(e);
      this.mouse.set(x, y);
      this.mouseMoved = true;
      if (dragging && last) {
        const dx = e.clientX - last[0];
        this.dragVel = dx * 0.004;
        this.dragYaw = Math.max(-0.9, Math.min(0.9, this.dragYaw + this.dragVel));
        moved += Math.abs(dx) + Math.abs(e.clientY - last[1]);
        last = [e.clientX, e.clientY];
      }
    };
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      dragging = true; moved = 0; last = [e.clientX, e.clientY];
      this.el.classList.add('is-dragging');
      el.setPointerCapture(e.pointerId);
      this.onDragStart && this.onDragStart();
    });
    const end = () => {
      if (!dragging) return;
      dragging = false; last = null;
      this.el.classList.remove('is-dragging');
      if (moved < 6) activate(this.hovered);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    let tap = null;
    el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') tap = [e.clientX, e.clientY]; });
    el.addEventListener('pointerup', (e) => {
      if (e.pointerType !== 'touch' || !tap) return;
      const m = Math.abs(e.clientX - tap[0]) + Math.abs(e.clientY - tap[1]);
      tap = null;
      if (m > 10) return;
      const [x, y] = ndc(e);
      activate(this.pick(new THREE.Vector2(x, y)));
    });
    window.addEventListener('pointermove', this._onMove, { passive: true });
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
  }

  /** is the keep under a screen point (only in the overview) */
  pick(p) {
    this.raycaster.setFromCamera(p, this.camera);
    const hit = this.raycaster.intersectObjects(this.hitTargets, false)[0];
    if (!hit) return -1;
    const idx = hit.object.userData.index;
    if (idx === PAGES.length) return this.zoomS < 0.288 ? idx : -1;
    return -1;
  }

  focus(i) { this.focusIdx = i; }
  setZoom(z) { this.zoom = Math.min(1, Math.max(0, z)); }
  resetDive() {}
  start(quick = false) {
    this.started = true;
    this.introLen = quick ? 2.0 : 4.2;
    this.introStart = this.clock.getElapsedTime();
  }
  setVisible(v) { this.visible = v; }

  resize() {
    const w = this.el.clientWidth || innerWidth, h = this.el.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloom.resolution.set(w / 2, h / 2);
    this.camera.aspect = w / h;
    this.baseFov = this.camera.fov = w < 700 ? 52 : 40;
    this.camera.updateProjectionMatrix();
    this.halos.material.uniforms.uScale.value = h * this.renderer.getPixelRatio() * 0.08;
    if (this.snowMat) this.snowMat.uniforms.uScale.value = h * this.renderer.getPixelRatio() * 0.035;
    this.path = null;
  }

  /* ---------- the scroll journey ---------- */
  /** smallest distance along `dir` from `target` at which every point fits its screen box */
  fitDistance(target, dir, groups, lookUp = 0, fov = this.baseFov) {
    const cam = this.camera.clone(), v = new THREE.Vector3();
    cam.fov = fov; cam.updateProjectionMatrix();
    const ok = (d) => {
      cam.position.copy(target).addScaledVector(dir, d);
      cam.lookAt(target.x, target.y + lookUp, target.z);
      cam.updateMatrixWorld();
      for (const { pts, x, top, bottom } of groups) for (const p of pts) {
        v.copy(p).project(cam);
        if (v.z > 1 || Math.abs(v.x) > x || v.y > top || v.y < bottom) return false;
      }
      return true;
    };
    let lo = 4, hi = 1500;
    if (!ok(hi)) return null;
    for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (ok(m)) hi = m; else lo = m; }
    return hi;
  }

  buildPath() {
    const safe = this.safeArea ? this.safeArea() : { top: 0.1, bottom: 0.72 };
    const topN = 1 - 2 * Math.max(0.05, safe.top), botN = 1 - 2 * Math.min(0.95, safe.bottom);
    const mob = this.el.clientWidth < 700;
    // 1) the whole kingdom: skyline below the header, castle above the headline, island and bridge across the screen
    const sky = [...this.spires], castle = [new THREE.Vector3(0, 6, WALL.front + 2), new THREE.Vector3(-WALL.x, 0, WALL.front), new THREE.Vector3(WALL.x, 0, WALL.front)];
    const rim = [];
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, r = islandR(a); rim.push(new THREE.Vector3(IC.x + Math.cos(a) * r, -1.6, IC.y + Math.sin(a) * r), new THREE.Vector3(IC.x + Math.cos(a) * r * 0.6, -30, IC.y + Math.sin(a) * r * 0.6)); }
    rim.push(LANDING.clone().add(new THREE.Vector3(0, 0, 7)));
    let best = null;
    const dir0 = new THREE.Vector3(0.42, 0.22, 1).normalize();
    for (let ty = -6; ty <= 22; ty += 2) {
      const T = new THREE.Vector3(0, ty, -2);
      const d = this.fitDistance(T, dir0, [
        { pts: sky, x: 0.96, top: topN - 0.03, bottom: -2 },
        { pts: castle, x: 0.96, top: 2, bottom: botN + 0.04 },
        { pts: rim, x: mob ? 0.99 : 0.95, top: 2, bottom: -1.08 },
      ]);
      if (d && (!best || d < best.d)) best = { d, T };
    }
    if (!best) best = { d: mob ? 330 : 190, T: new THREE.Vector3(0, 8, -2) };
    const K0 = { pos: best.T.clone().addScaledVector(dir0, best.d), look: best.T.clone() };
    // 2) through the gate, across the courtyard, through the keep doors and down the hall to the king
    const kd = KEEP.z0, kb = KEEP.z1 + KEEP.t, K = this.kingPos;
    const keys = [
      { p: 0.0, ...K0 },
      { p: 0.16, pos: new THREE.Vector3(10, 15, mob ? 120 : 104), look: new THREE.Vector3(0, 9, 12) },
      { p: 0.3, pos: new THREE.Vector3(0, 4.6, 48), look: new THREE.Vector3(0, 5.6, 12) },
      { p: 0.42, pos: new THREE.Vector3(0, 3.9, 23), look: new THREE.Vector3(0, 4.2, 0) },
      { p: 0.52, pos: new THREE.Vector3(0, 3.6, 7), look: new THREE.Vector3(0, 6, kd) },
      { p: 0.6, pos: new THREE.Vector3(0, 3.0, kd + 12), look: new THREE.Vector3(0, 3.6, kd) },
      { p: 0.68, pos: new THREE.Vector3(0, 2.7, kd + 3.5), look: new THREE.Vector3(0, 2.9, kb) },
      { p: 0.76, pos: new THREE.Vector3(0, 2.6, kd - 2.5), look: new THREE.Vector3(0, 3.0, kb) },
      { p: 0.86, pos: new THREE.Vector3(0, 2.5, kd - (mob ? 9 : 10)), look: new THREE.Vector3(0, 3.2, K.z) },
      { p: 0.93, pos: new THREE.Vector3(0, 3.0, K.z + (mob ? 9 : 7.6)), look: new THREE.Vector3(0, K.y + 0.2, K.z) },
      { p: 1.0, pos: new THREE.Vector3(0, 4.0, K.z + 5.4), look: new THREE.Vector3(0, 10.5, kb) }, // eyes lift to the great window as the light comes
    ];
    this.path = {
      keys,
      pos: new THREE.CatmullRomCurve3(keys.map((k) => k.pos), false, 'centripetal'),
      look: new THREE.CatmullRomCurve3(keys.map((k) => k.look), false, 'centripetal'),
    };
  }
  sample(p, outPos, outLook) {
    const K = this.path.keys, n = K.length - 1;
    let i = 0; while (i < n - 1 && p > K[i + 1].p) i++;
    const t = Math.min(1, Math.max(0, (p - K[i].p) / (K[i + 1].p - K[i].p)));
    const e = t * t * (3 - 2 * t) * 0.5 + t * 0.5; // ease a little into and out of each stop
    const u = (i + e) / n;
    this.path.pos.getPoint(u, outPos);
    this.path.look.getPoint(u, outLook);
  }

  placeLabel(item, w, h, hide) {
    const lbl = item.label;
    if (!lbl) return;
    const v = item.pos.clone().project(this.camera);
    const on = !hide && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
    lbl.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px)`;
    lbl.classList.toggle('is-hidden', !on);
    lbl.classList.toggle('is-on', item.power > 0.3);
    const d = Math.round(this.camera.position.distanceTo(item.pos) / 5) * 5;
    if (d !== item.shown) {
      item.shown = d;
      const el = lbl.querySelector('.portal-label__dist');
      if (el) el.textContent = d < 12 ? 'here' : `${d * 10} m`;
    }
  }

  update() {
    const t = this.clock.getElapsedTime();
    this.uniforms.uTime.value = t;
    this.frame++;
    let k = this.started ? Math.min(1, (t - this.introStart) / this.introLen) : 0;
    const ease = 1 - Math.pow(1 - k, 4);
    this.uniforms.uIntro.value = Math.min(1, ease * 1.5);

    if (!this.path) this.buildPath();
    this.zoomS += (this.zoom - this.zoomS) * 0.09;
    // the scene plays out over the first 90% of the scroll; the page rises over the rest
    const p = Math.min(1, this.zoomS / 0.9);
    const pos = this._pos || (this._pos = new THREE.Vector3()), look = this._look || (this._look = new THREE.Vector3());
    this.sample(p, pos, look);
    // intro: drift down from higher and further out
    pos.y += (1 - ease) * 40; pos.z += (1 - ease) * 50;
    // drag turns the view around the kingdom (only in the overview), mouse adds a little parallax
    if (!this.el.classList.contains('is-dragging')) { this.dragVel *= 0.9; this.dragYaw *= 0.985; }
    const yaw = this.dragYaw * (1 - smooth(0, 0.25, p)) + Math.sin(t * 0.07) * 0.04 * (1 - smooth(0, 0.2, p));
    if (yaw) {
      const dx = pos.x - look.x, dz = pos.z - look.z, c = Math.cos(yaw), s = Math.sin(yaw);
      pos.x = look.x + dx * c + dz * s; pos.z = look.z - dx * s + dz * c;
    }
    this.mouseS.lerp(this.mouse, 0.05);
    const par = 1 - smooth(0.3, 0.75, p) * 0.6;
    this.camera.position.copy(pos);
    this.camera.lookAt(look);
    this.camera.position.addScaledVector(_v.set(1, 0, 0).applyQuaternion(this.camera.quaternion), this.mouseS.x * 1.6 * par);
    this.camera.position.y += this.mouseS.y * 0.8 * par;
    this.camera.lookAt(look);

    // sound cues as you pass each stage (only while scrolling steadily, never on a jump)
    for (const [n, th] of [['bridge', 0.05], ['portcullis', 0.26], ['gate', 0.37], ['keepDoors', 0.56], ['light', 0.82], ['fanfare', 0.94]]) {
      if (p > th && !this.cued[n]) { this.cued[n] = 1; if (this.started && Math.abs(p - this.lastP) < 0.15) this.onCue(n); } else if (p < th - 0.03) this.cued[n] = 0;
    }
    this.lastP = p;
    // the gate: portcullis rises, then the doors open
    const lift = smooth(0.26, 0.4, p), open = smooth(0.36, 0.54, p);
    this.portcullis.position.y = lift * 6.4;
    this.doors[0].rotation.y = open * 1.75;
    this.doors[1].rotation.y = -open * 1.75;
    this.streetLight.intensity = 12 * open;
    // the keep doors open as you cross the courtyard
    const kopen = smooth(0.55, 0.66, p);
    this.keepDoors[0].rotation.y = kopen * 1.7;
    this.keepDoors[1].rotation.y = -kopen * 1.7;
    // fires in the hall flicker; the great window's light swells, then floods the screen
    const inside = smooth(0.52, 0.7, p);
    this.fires.forEach((f) => { f.L.intensity = inside * f.base * (0.85 + 0.15 * Math.sin(t * 11 + f.ph) * Math.sin(t * 7.3 + f.ph * 2)); });
    this.hallLight.intensity = inside * (8 + 60 * smooth(0.76, 0.9, p));
    this.uniforms.uFlash.value = smooth(0.8, 0.92, p);
    this.uniforms.uFade.value = smooth(0.9, 0.98, p);
    this.snowPts.visible = this.camera.position.z > KEEP.z0 + 0.5;
    this.flags.forEach((fl, i) => { fl.rotation.y = Math.sin(t * 0.9 + i) * 0.18; });

    // hover (throttled; the camera keeps moving so re-pick every few frames)
    if (this.mouseMoved || this.frame % 4 === 0) {
      this.mouseMoved = false;
      const idx = this.el.matches(':hover') || this.el.classList.contains('is-dragging') ? this.pick(this.mouse) : -1;
      if (idx !== this.hovered) {
        this.hovered = idx;
        this.renderer.domElement.style.cursor = idx >= 0 ? 'pointer' : '';
        this.onPortalHover(idx < PAGES.length ? idx : -1);
      }
    }
    const w = this.el.clientWidth, h = this.el.clientHeight;
    const L = this.landmark;
    L.power += ((this.hovered === PAGES.length ? 1 : 0) - L.power) * 0.12;
    this.placeLabel(L, w, h, p > 0.32);

    // life: birds, drifting rocks, distant islands bobbing
    const B = this.birds;
    for (let i = 0; i < B.length; i++) {
      const b = B[i], a = t * b.sp + b.ph + i * 0.09;
      const x = Math.cos(a) * b.r, z = IC.y + Math.sin(a) * b.r, y = b.y + Math.sin(t * 0.6 + i) * 1.5;
      const sg = Math.sign(b.sp), yaw = Math.atan2(-Math.sin(a) * sg, Math.cos(a) * sg); // face along the flight
      const flap = Math.sin(t * 9 + b.fl) * 0.55 + 0.1;
      _q.setFromEuler(_e.set(0, yaw, 0));
      const qf = new THREE.Quaternion().setFromAxisAngle(_v.set(0, 0, 1), flap);
      _m.compose(_s.set(x, y, z), _q.clone().multiply(qf), new THREE.Vector3(b.s, b.s, b.s));
      this.wingL.setMatrixAt(i, _m);
      qf.setFromAxisAngle(_v.set(0, 0, 1), -flap);
      _m.compose(_s.set(x, y, z), _q.clone().multiply(qf), new THREE.Vector3(-b.s, b.s, b.s));
      this.wingR.setMatrixAt(i, _m);
    }
    this.wingL.instanceMatrix.needsUpdate = this.wingR.instanceMatrix.needsUpdate = true;
    this.floaterData.forEach((f, i) => {
      _m.compose(_v.set(f.x, f.y + Math.sin(t * 0.4 + f.ph) * 1.2, f.z), _q.setFromEuler(_e.set(f.rx + t * 0.05, t * 0.08 + f.ph, 0)), _s.setScalar(f.s));
      this.floaters.setMatrixAt(i, _m);
    });
    this.floaters.instanceMatrix.needsUpdate = true;
    this.distant[0].position.y = 26 + Math.sin(t * 0.25) * 2;
    this.distant[1].position.y = -6 + Math.sin(t * 0.2 + 2) * 2.5;

    this.sky.position.copy(this.camera.position);
    this.seaMat.uniforms.uCam.value.copy(this.camera.position);
    this.snowMat.uniforms.uCam.value.copy(this.camera.position);
    this.composer.render();
  }
}
