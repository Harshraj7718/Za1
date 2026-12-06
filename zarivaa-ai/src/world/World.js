// Hero world: a wide night landscape. The Zarivaa ligature is carved into it
// as huge stepped cliffs, lit from above through drifting volumetric haze,
// with glinting rims; a monolith stands where the orange dot sits.
// Every page of the site is a portal out in the land, far apart, joined by
// a lit path that spirals outward. Forests, rocks, standing stones, mist,
// fireflies and a cursor-stirred air trail fill the space between.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { normalisedLigature, normalisedStub, toLig, DOT, COLORS, LOGO_PATHS, LOGO_VIEWBOX, LOGO_BASELINE } from '../brand/logo.js';
import { NOISE_GLSL, fbm2, rng } from './noise.js';

const SIZE = 170;          // terrain width in world units
const HEIGHT = 13;         // height of the ligature cliffs
const MARK_SCALE = 38;     // logo-normalised units -> world units
const MAX_POOLS = 13;
const FOG = new THREE.Color('#0c130f');
const HAZE = new THREE.Color('#1d2c24');
const HAZE_LIT = new THREE.Color('#8aa592');
const LIME = new THREE.Color('#79d900');
const ORANGE = new THREE.Color('#ff9100');
const MOON_DIR = new THREE.Vector3(-0.72, 0.62, -0.36).normalize(); // side light from the left: shapes read, long shadows
const ISLAND = 0.468;      // radius of the land (in terrain widths); past it the cliffs drop into the mist

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/* ---------- where the places sit: an outward spiral ---------- */
function placeLayout(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = 0.35 + i * 0.93;
    const r = 19 + i * 3.4;
    out.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
  }
  return out;
}

/* ---------- heightmap texture from the logo ---------- */
function buildHeightmap(size = 1024) {
  const pts = normalisedLigature(260);
  const toPx = (x, y) => [(x * MARK_SCALE / SIZE + 0.5) * size, (y * MARK_SCALE / SIZE + 0.5) * size];
  const stub = normalisedStub(8);
  const dn = toLig(DOT.x, DOT.y);
  const dot = toPx(dn.x, dn.y);

  const layer = (lineWidth, blurTo, rings) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, size, size);
    g.strokeStyle = g.fillStyle = '#fff';
    g.lineCap = g.lineJoin = 'round';
    if (rings) {
      // echo rings: the signal spreading out from the mark
      g.globalAlpha = 0.14;
      for (let r = 0.1; r < 0.5; r += 0.055) {
        g.lineWidth = lineWidth * 0.5;
        g.beginPath();
        g.arc(size / 2, size / 2, r * size, 0, Math.PI * 2);
        g.stroke();
      }
      g.globalAlpha = 1;
    }
    g.lineWidth = lineWidth;
    g.beginPath();
    pts.forEach((p, i) => { const [x, y] = toPx(p.x, p.y); i ? g.lineTo(x, y) : g.moveTo(x, y); });
    g.stroke();
    g.beginPath();
    stub.forEach((p, i) => { const [x, y] = toPx(p.x, p.y); i ? g.lineTo(x, y) : g.moveTo(x, y); });
    g.stroke();
    g.beginPath();
    g.arc(dot[0], dot[1], lineWidth * 0.9, 0, Math.PI * 2);
    g.fill();
    // blur by down/up sampling (works in every browser)
    const s = document.createElement('canvas');
    s.width = s.height = blurTo;
    const sg = s.getContext('2d');
    sg.imageSmoothingQuality = 'high';
    sg.drawImage(c, 0, 0, blurTo, blurTo);
    g.clearRect(0, 0, size, size);
    g.imageSmoothingQuality = 'high';
    g.drawImage(s, 0, 0, size, size);
    return c;
  };

  const soft = layer(96, 70, true);
  const ridge = layer(58, 260, false);
  const out = document.createElement('canvas');
  out.width = out.height = size;
  const o = out.getContext('2d');
  o.drawImage(soft, 0, 0);
  o.globalCompositeOperation = 'lighter';
  o.globalAlpha = 0.85;
  o.drawImage(ridge, 0, 0);

  // green channel = a thin, crisp copy of the thread, used for the glow
  const thin = layer(9, 512, false);
  const img = o.getImageData(0, 0, size, size);
  const data = img.data;
  const td = thin.getContext('2d').getImageData(0, 0, size, size).data;
  for (let i = 0; i < data.length; i += 4) { data[i + 1] = td[i]; data[i + 2] = 0; data[i + 3] = 255; }
  o.globalCompositeOperation = 'copy';
  o.globalAlpha = 1;
  o.putImageData(img, 0, 0);

  // bilinear sample of a channel, u/v in 0..1 (v down the canvas = +z)
  const sample = (u, v, ch = 0) => {
    const fx = clamp01(u) * (size - 1), fy = clamp01(v) * (size - 1);
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const x1 = Math.min(size - 1, x0 + 1), y1 = Math.min(size - 1, y0 + 1);
    const tx = fx - x0, ty = fy - y0;
    const at = (x, y) => data[(y * size + x) * 4 + ch] / 255;
    return (at(x0, y0) * (1 - tx) + at(x1, y0) * tx) * (1 - ty) + (at(x0, y1) * (1 - tx) + at(x1, y1) * tx) * ty;
  };
  return { canvas: out, sample, pts, dot };
}

/* ---------- volumetric haze: march through drifting fog lit from above ---------- */
class HazePass extends ShaderPass {
  constructor(steps, sceneRT, scene, camera) {
    super({
      uniforms: {
        tDiffuse: { value: null }, tDepth: { value: null },
        uProjInv: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uCamPos: { value: new THREE.Vector3() },
        uTime: { value: 0 }, uHaze: { value: HAZE }, uHazeLit: { value: HAZE_LIT }, uMoon: { value: MOON_DIR }, uDensity: { value: 0.055 },
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        #define STEPS ${steps}
        uniform sampler2D tDiffuse; uniform sampler2D tDepth;
        uniform mat4 uProjInv; uniform mat4 uCamWorld; uniform vec3 uCamPos;
        uniform float uTime; uniform vec3 uHaze; uniform vec3 uHazeLit; uniform vec3 uMoon; uniform float uDensity;
        varying vec2 vUv;
        float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
          return mix(mix(h21(i), h21(i+vec2(1,0)), u.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), u.x), u.y); }
        float fbm3(vec2 p){ return vn(p) * 0.55 + vn(p * 2.1 + 7.3) * 0.3 + vn(p * 4.3 + 1.7) * 0.15; }
        float density(vec3 p){
          float low = exp(-max(p.y + 0.5, 0.0) * 0.17);                  // thick in the valleys
          float deck = exp(-pow((p.y - 9.0) / 3.2, 2.0)) * 0.55;          // a cloud deck at mid height
          vec2 drift = vec2(uTime * 0.35, uTime * 0.2);
          float n = fbm3(p.xz * 0.045 + drift * 0.03 + p.y * 0.04);
          return (low + deck) * smoothstep(0.18, 0.85, n) * 1.6 + low * 0.12;
        }
        void main(){
          vec3 col = texture2D(tDiffuse, vUv).rgb;
          float d = texture2D(tDepth, vUv).x;
          vec4 v = uProjInv * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
          v /= v.w;
          vec3 wp = (uCamWorld * v).xyz;
          vec3 rd = wp - uCamPos;
          float len = length(rd);
          rd /= len;
          len = min(d >= 0.9999 ? 320.0 : len, 320.0);
          float stepL = len / float(STEPS);
          float jitter = h21(gl_FragCoord.xy + fract(uTime) * 37.0);
          float mu = max(dot(rd, uMoon), 0.0);
          vec3 light = mix(uHaze, uHazeLit, 0.25 + 0.75 * pow(mu, 5.0));
          float T = 1.0; vec3 acc = vec3(0.0);
          for (int i = 0; i < STEPS; i++) {
            vec3 p = uCamPos + rd * ((float(i) + jitter) * stepL);
            float a = 1.0 - exp(-density(p) * uDensity * stepL);
            vec3 c = light * (0.45 + 0.75 * smoothstep(-2.0, 18.0, p.y)); // brighter high up, lit from above
            acc += T * a * c;
            T *= 1.0 - a;
          }
          gl_FragColor = vec4(col * T + acc, 1.0);
        }`,
    }, 'tUnused'); // we feed tDiffuse ourselves, from the scene target
    this.sceneRT = sceneRT; this.scene = scene; this.camera = camera;
  }
  render(renderer, writeBuffer, readBuffer, deltaTime, maskActive) {
    renderer.setRenderTarget(this.sceneRT);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    this.uniforms.tDiffuse.value = this.sceneRT.texture;
    this.uniforms.tDepth.value = this.sceneRT.depthTexture;
    super.render(renderer, writeBuffer, readBuffer, deltaTime, maskActive);
  }
}

/** Draws the river after the haze, so the valley mist cannot smother it. It tests itself
 *  against the scene's depth by hand, so terrain in front still hides it. */
class WaterPass extends Pass {
  constructor(scene, camera) { super(); this.scene = scene; this.camera = camera; this.needsSwap = false; }
  render(renderer, writeBuffer, readBuffer) {
    const auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(readBuffer);
    renderer.render(this.scene, this.camera);
    renderer.autoClear = auto;
  }
}

export class World {
  constructor(container, { onPortalHover, onPortalClick, onLandmarkClick, labels, landmarkLabel, safeArea } = {}) {
    this.el = container;
    this.onPortalHover = onPortalHover || (() => {});
    this.onPortalClick = onPortalClick || (() => {});
    this.onLandmarkClick = onLandmarkClick || (() => {});
    this.labels = labels || [];
    this.labelLayer = this.labels[0] ? this.labels[0].parentElement : null;
    this.landmarkLabel = landmarkLabel || null;
    this.safeArea = safeArea || null;
    this.mobile = Math.min(innerWidth, innerHeight) < 700 || matchMedia('(pointer: coarse)').matches;
    this.mouse = new THREE.Vector2(0, 0);
    this.mouseUv = new THREE.Vector2(0.5, 0.5);
    this.mouseVel = new THREE.Vector2();
    this.hovered = -1;
    this.focusIdx = -1;
    this.visible = true;
    this.zoom = 0;     // 0 = the whole world, 1 = flown in (driven by scroll)
    this.zoomS = 0;
    this.clock = new THREE.Clock();

    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.el.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = FOG.clone();
    this.scene.fog = new THREE.FogExp2(FOG, 0.0118);
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.5, 800);

    this.target = new THREE.Vector3(0, 0, 4);
    this.targetGoal = this.target.clone();
    this.yaw = 0;

    this.hm = buildHeightmap();
    const dn = toLig(DOT.x, DOT.y);
    const dot = new THREE.Vector2(dn.x * MARK_SCALE, dn.y * MARK_SCALE);
    this.landmarkXZ = dot;
    this.placesXZ = placeLayout(this.labels.length);

    this.uniforms = { uTime: { value: 0 }, uIntro: { value: 0 } };
    this.buildSky();
    this.buildTerrain();
    this.buildRiver();
    this.buildBirds();
    this.buildLights();
    this.buildThread();
    this.buildPortals();
    this.buildLandmark();
    this.buildPath();
    this.buildRisingMark();
    this.buildSmoke();
    this.buildForest();
    this.buildRocks();
    this.mist = []; // the volumetric haze pass replaces the old mist sprites
    this.buildGlints();
    this.buildFireflies();
    this.buildTrail();
    this.buildPost();
    this.bindEvents();
    this.resize();
  }

  /* ---------- ground height (CPU) ---------- */
  rawHeight(x, z) {
    const u = x / SIZE + 0.5, v = z / SIZE + 0.5;
    const hm = this.hm.sample(u, v);
    const ru = Math.hypot(u - 0.5, v - 0.5);
    const edge = smooth(ISLAND, 0.33, ru); // 1 inside, 0 at the rim mountains
    const r = Math.hypot(x, z);
    const mass = smooth(0.34, 0.74, hm); // steep cliff walls along the stroke, flat tops
    const erosion = fbm2(x * 0.11 + 11, z * 0.11 - 3, 4);
    const rough = fbm2(x * 0.32, z * 0.32) * 0.6 + fbm2(x * 1.3 + 5, z * 1.3, 3) * 0.2;
    const hills = (Math.pow(fbm2(x * 0.038 + 7, z * 0.038 + 3, 4), 2) * 8 - 1.3) * smooth(18, 46, r);
    const mountains = Math.pow(fbm2(x * 0.05 + 2, z * 0.05 + 5, 4), 1.3) * 26 * (1 - edge);
    // the logo massif, stepped into ledges like eroded rock strata
    let m = mass * HEIGHT * (0.75 + erosion * 0.5);
    const step = 2.2, t = m / step, f = t - Math.floor(t);
    m = m * 0.35 + (Math.floor(t) + smooth(0.35, 0.92, f)) * step * 0.65;
    const h = m + hills + mountains - (1 - edge) * 0.5;
    const land = h + rough * (0.45 + mass * 0.9);
    // the world is a round island: its rim mountains break off in ragged cliffs into the mist
    const fall = smooth(ISLAND - 0.006, ISLAND + 0.022, ru + (fbm2(x * 0.09 + 3, z * 0.09 - 8, 3) - 0.5) * 0.03);
    return land * (1 - fall) - fall * 44;
  }

  groundHeight(x, z) {
    let h = this.carveRiver(x, z, this.rawHeight(x, z));
    // flatten a plateau under every portal and the monolith
    for (const f of this.flats) {
      const w = smooth(f.r1, f.r0, Math.hypot(x - f.x, z - f.z));
      if (w > 0) h = h * (1 - w) + f.h * w;
    }
    return h;
  }

  /** Height of the built mesh at x/z (bilinear on the grid). */
  heightAt(x, z) {
    const n = this.seg;
    const fx = clamp01(x / SIZE + 0.5) * n, fz = clamp01(z / SIZE + 0.5) * n;
    const c0 = Math.min(n - 1, Math.floor(fx)), r0 = Math.min(n - 1, Math.floor(fz));
    const tx = fx - c0, tz = fz - r0;
    const H = this.heights, w = n + 1;
    const a = H[r0 * w + c0], b = H[r0 * w + c0 + 1], c = H[(r0 + 1) * w + c0], d = H[(r0 + 1) * w + c0 + 1];
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  }

  /**
   * Moonlight and occlusion, baked once from the height grid: for each texel, march towards the
   * moon to see if a ridge blocks it (soft-edged), and compare the ground with its surroundings
   * to darken hollows and the feet of cliffs.
   */
  bakeLight() {
    const R = this.mobile ? 160 : 256, cell = SIZE / R;
    const data = new Uint16Array(R * R * 4);
    const half = THREE.DataUtils.toHalfFloat;
    const dx = MOON_DIR.x, dz = MOON_DIR.z, hl = Math.hypot(dx, dz), ux = dx / hl, uz = dz / hl, rise = MOON_DIR.y / hl;
    const dirs = Array.from({ length: 8 }, (_, k) => [Math.cos(k * Math.PI / 4), Math.sin(k * Math.PI / 4)]);
    for (let j = 0; j < R; j++) {
      for (let i = 0; i < R; i++) {
        const x = (i + 0.5) * cell - SIZE / 2, z = (j + 0.5) * cell - SIZE / 2;
        const h = this.heightAt(x, z);
        // the shadow line: how high a point here must be to see the moon over everything towards it
        let line = -99;
        for (let k = 1, d = 0.6; k <= 30; k++, d *= 1.16) {
          const sx = x + ux * d, sz = z + uz * d;
          if (Math.abs(sx) > SIZE / 2 || Math.abs(sz) > SIZE / 2) break;
          line = Math.max(line, this.heightAt(sx, sz) - d * rise);
        }
        let occ = 0;
        for (const r of [1.2, 3.5, 8]) {
          for (const [cx, cz] of dirs) occ += Math.max(0, Math.min(1, (this.heightAt(x + cx * r, z + cz * r) - h) / (r * 0.9)));
        }
        const ao = 1 - Math.min(1, occ / 12);
        const o = (j * R + i) * 4;
        data[o] = half(line); data[o + 1] = half(ao); data[o + 2] = half(h); data[o + 3] = half(1);
      }
    }
    const tex = new THREE.DataTexture(data, R, R, THREE.RGBAFormat, THREE.HalfFloatType);
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }

  slopeAt(x, z) {
    const h = this.heightAt(x, z);
    return Math.abs(this.heightAt(x + 0.6, z) - h) + Math.abs(this.heightAt(x, z + 0.6) - h);
  }

  /* ---------- sky with the orange dot as a moon ---------- */
  buildSky() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uTime: this.uniforms.uTime, uSun: { value: new THREE.Vector3(-0.35, 0.3, -1).normalize() } },
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        varying vec3 vDir; uniform float uTime; uniform vec3 uSun;
        float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
        void main(){
          float y = clamp(vDir.y, -0.2, 1.0);
          vec3 col = mix(vec3(0.07,0.10,0.06), vec3(0.012,0.016,0.01), smoothstep(-0.02, 0.6, y));
          vec3 cell = floor(vDir * 300.0);
          float s = step(0.9968, h(cell)) * smoothstep(0.04, 0.4, y);
          s *= 0.6 + 0.4 * sin(uTime * 2.0 + h(cell + 3.0) * 40.0);
          col += s * vec3(0.9, 0.95, 0.85);
          float d = distance(vDir, uSun);
          col += vec3(1.0,0.6,0.12) * (smoothstep(0.05, 0.04, d) * 2.4 + exp(-d * 9.0) * 0.35 + exp(-d * 2.2) * 0.08);
          col += vec3(0.25,0.45,0.0) * exp(-abs(vDir.y) * 18.0) * 0.12;
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), mat);
    this.sky.renderOrder = -1;
    this.scene.add(this.sky);
  }

  /* ---------- terrain (heights computed once on the CPU) ---------- */
  buildTerrain() {
    // plateaus first, so the land is shaped around the places
    this.flats = this.placesXZ.map((p) => ({ x: p.x, z: p.y, r0: 3.2, r1: 6.5, h: Math.max(0.8, this.rawHeight(p.x, p.y)) }));
    this.flats.push({ x: this.landmarkXZ.x, z: this.landmarkXZ.y, r0: 2.6, r1: 5, h: Math.max(1, this.rawHeight(this.landmarkXZ.x, this.landmarkXZ.y)) });
    this.planRiver();

    this.seg = this.mobile ? 256 : 480;
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, this.seg, this.seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    this.heights = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const h = this.groundHeight(pos.getX(i), pos.getZ(i));
      pos.setY(i, h);
      this.heights[i] = h;
    }
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    const lightTex = this.bakeLight();

    const tex = new THREE.CanvasTexture(this.hm.canvas);
    tex.flipY = false; // canvas rows run along +z, same as the CPU sampler
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearFilter;

    const pools = Array.from({ length: MAX_POOLS }, () => new THREE.Vector3(0, -99, 0));
    const poolCols = Array.from({ length: MAX_POOLS }, () => LIME.clone());
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.uniforms.uTime,
        uHeight: { value: tex },
        uSize: { value: SIZE },
        uFog: { value: FOG },
        uFogD: { value: 0.0108 },
        uLime: { value: LIME },
        uPools: { value: pools },
        uPoolCols: { value: poolCols },
        uPoolPow: { value: new Array(MAX_POOLS).fill(0) },
        uLight: { value: lightTex },
        uMoon: { value: MOON_DIR },
      },
      vertexShader: `
        ${NOISE_GLSL}
        uniform sampler2D uHeight; uniform float uSize;
        varying float vThread; varying vec3 vWorld; varying vec3 vN; varying float vRough;
        void main(){
          vec4 hs = texture2D(uHeight, position.xz / uSize + 0.5);
          vThread = hs.g;
          vN = normal;
          vRough = fbm(position.xz * 2.3);
          vec4 w = modelMatrix * vec4(position, 1.0);
          vWorld = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `
        ${NOISE_GLSL}
        #define POOLS ${MAX_POOLS}
        uniform float uTime; uniform vec3 uFog; uniform vec3 uLime; uniform float uFogD;
        uniform sampler2D uLight; uniform vec3 uMoon; uniform float uSize;
        uniform vec3 uPools[POOLS]; uniform vec3 uPoolCols[POOLS]; uniform float uPoolPow[POOLS];
        varying float vThread; varying vec3 vWorld; varying vec3 vN; varying float vRough;
        void main(){
          // fine rock detail: bump the normal with noise so cliffs read as eroded stone
          vec2 q = vWorld.xz * 1.4 + vec2(vWorld.y * 0.6, 0.0);
          float e = 0.12;
          float b0 = fbm(q), bx = fbm(q + vec2(e, 0.0)), bz = fbm(q + vec2(0.0, e));
          vec3 n = normalize(normalize(vN) + vec3(b0 - bx, 0.0, b0 - bz) * 2.2);
          float slope = 1.0 - n.y;
          float rad = length(vWorld.xz);
          if (rad > uSize * 0.5) discard;
          vec3 lt = texture2D(uLight, vWorld.xz / uSize + 0.5).rgb; // r: shadow line height, g: occlusion, b: ground height
          float shade = smoothstep(lt.r - 0.7, lt.r + 0.15, vWorld.y); // a little allowance so small bumps do not shadow themselves
          // occlusion belongs to the ground; up a wall it fades out
          float ao = mix(lt.g, 1.0, smoothstep(0.5, 4.0, vWorld.y - lt.b) * 0.6);
          // ground: moss and grass on the flats, soil where it tilts, bare stone on the walls,
          // frost on the high rim peaks; every patch varied by noise
          float v1 = fbm(vWorld.xz * 0.35), v2 = fbm(vWorld.xz * 3.1 + 7.0);
          vec3 grass = mix(vec3(0.030, 0.052, 0.024), vec3(0.062, 0.085, 0.034), v1);
          grass = mix(grass, vec3(0.075, 0.072, 0.040), smoothstep(0.55, 0.8, v2) * 0.5); // dry tufts
          vec3 soil = mix(vec3(0.060, 0.046, 0.032), vec3(0.085, 0.068, 0.046), v2);
          // stone textured from three sides, so steep walls stay crisp instead of smearing
          vec3 an = abs(normalize(vN)); an /= (an.x + an.y + an.z);
          float tri = fbm(vWorld.zy * 0.9) * an.x + fbm(vWorld.xy * 0.9) * an.z + fbm(vWorld.xz * 0.9) * an.y;
          float fine = fbm(vWorld.zy * 4.2) * an.x + fbm(vWorld.xy * 4.2) * an.z + fbm(vWorld.xz * 4.2) * an.y;
          float crack = smoothstep(0.035, 0.0, abs(fine - 0.5)) * 0.55;
          vec3 rock = mix(vec3(0.095, 0.094, 0.088), vec3(0.175, 0.168, 0.152), tri);
          rock *= (0.8 + 0.4 * fine) * (1.0 - crack);
          float rockMask = smoothstep(0.16, 0.4, slope + (v2 - 0.5) * 0.18);
          vec3 base = mix(grass, soil, smoothstep(0.07, 0.17, slope) * 0.7);
          base = mix(base, rock, rockMask);
          // strata bands on the cliff faces
          base *= 1.0 + smoothstep(0.6, 1.0, sin(vWorld.y * 5.5 + vRough * 4.0)) * rockMask * 0.22;
          float frost = smoothstep(11.0, 19.0, vWorld.y + v1 * 5.0) * smoothstep(48.0, 62.0, rad) * smoothstep(0.55, 0.15, slope);
          base = mix(base, vec3(0.42, 0.46, 0.50), frost * 0.85);
          // below the rim the cliffs fall away into the mist
          float under = smoothstep(-2.0, -30.0, vWorld.y);
          // light: cool directional moon with baked shadows, a dim sky dome, a little bounce
          vec3 moonCol = vec3(0.60, 0.70, 0.92);
          vec3 skyCol = vec3(0.075, 0.10, 0.14);
          float diff = max(dot(n, uMoon), 0.0);
          float wrap = max(dot(n, uMoon) * 0.5 + 0.5, 0.0) * 0.12; // soft light wrapping into the shade
          float hemi = 0.55 + 0.45 * n.y;
          vec3 light = moonCol * (diff * shade * 2.7 + wrap * (0.5 + 0.5 * shade) * 2.0) + skyCol * hemi * (0.35 + 0.65 * ao) * 3.0;
          vec3 col = base * light * mix(0.55, 1.0, ao);
          // a cold sheen on wet stone and frost facing the moon
          vec3 vdir = normalize(cameraPosition - vWorld);
          float spec = pow(max(dot(reflect(-uMoon, n), vdir), 0.0), 24.0) * shade;
          col += moonCol * spec * (rockMask * 0.05 + frost * 0.18);
          col = mix(col, uFog * 0.9, under);
          // the lime thread along the ligature
          float ridge = smoothstep(0.35, 0.85, vThread);
          float pulse = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(vWorld.z * 0.6 - vWorld.x * 0.2 - uTime * 1.6), 3.0);
          col += uLime * ridge * pulse * 0.34;
          // dark water in the lowest ground, with a cold shimmer
          float low = smoothstep(0.35, -0.4, vWorld.y) * smoothstep(-3.2, -1.8, vWorld.y); // pools only, not the cliffs below the rim
          float shimmer = smoothstep(0.62, 1.0, fbm(vWorld.xz * 1.4 + vec2(uTime * 0.15, 0.0)));
          col = mix(col, vec3(0.02, 0.035, 0.03) + vec3(0.06, 0.1, 0.07) * shimmer, low * 0.8);
          // every portal pools light on its plateau; more when it is active
          for (int i = 0; i < POOLS; i++) {
            float d = distance(vWorld.xz, uPools[i].xz);
            float ring = smoothstep(0.35, 0.0, abs(d - 3.0)) * 0.5;
            col += uPoolCols[i] * (exp(-d * 0.9) * (0.12 + uPoolPow[i] * 0.7) + ring * (0.08 + uPoolPow[i] * 0.3));
          }
          float dist = length(cameraPosition - vWorld);
          float fog = 1.0 - exp(-pow(dist * uFogD, 1.6));
          col = mix(col, uFog, clamp(fog, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.terrainMat = mat;
    this.terrain = new THREE.Mesh(geo, mat);
    this.scene.add(this.terrain);
  }

  /* ---------- the river: finds its own course from the back mountains to the front edge ---------- */
  planRiver() {
    // least-cost route over a coarse grid: low ground is cheap; the places, the logo massif are expensive
    const N = 86, cell = SIZE / N, at = (i) => (i + 0.5) * cell - SIZE / 2;
    const cost = new Float32Array(N * N);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const x = at(i), z = at(j), u = x / SIZE + 0.5, v = z / SIZE + 0.5;
        let c = 1 + Math.max(0, this.rawHeight(x, z)) * 0.3 + fbm2(x * 0.09 + 40, z * 0.09 - 12, 3) * 2.5;
        c += (x / 40) ** 2 * 6; // stay near the middle of the view, weaving between the places
        if (Math.hypot(u - 0.5, v - 0.5) > ISLAND - 0.012) c += 400; // never off the island
        if (this.hm.sample(u, v, 0) > 0.28) c += 40; // keep the mark readable
        for (const f of this.flats) {
          const d = Math.hypot(x - f.x, z - f.z), keep = f.r1 + 2.5;
          if (d < keep) c += 30 + 120 * (1 - d / keep);
        }
        cost[j * N + i] = c;
      }
    }
    // Dijkstra from the back rim until the front rim is reached
    const startCol = Math.round((22 + SIZE / 2) / cell);
    let startRow = 0; // the first cell inside the back rim
    while (Math.hypot(at(startCol) / SIZE, at(startRow) / SIZE) > ISLAND - 0.03) startRow++;
    const startI = startRow * N + startCol;
    const dist = new Float32Array(N * N).fill(Infinity), prev = new Int32Array(N * N).fill(-1);
    const heap = []; // [d, idx]
    const push = (d, k) => { heap.push([d, k]); let c = heap.length - 1; while (c) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = c * 2 + 1, r = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
    const s0 = startI; dist[s0] = 0; push(0, s0);
    let goal = -1;
    while (heap.length) {
      const [d, k] = pop();
      if (d > dist[k]) continue;
      const i = k % N, j = (k / N) | 0;
      if (at(j) > 0 && Math.hypot(at(i) / SIZE, at(j) / SIZE) > ISLAND - 0.03 && Math.abs(at(i)) < 30) { goal = k; break; }
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = i + di, nj = j + dj;
        if (ni < 1 || ni > N - 2 || nj < 0 || nj > N - 1) continue;
        const nk = nj * N + ni, nd = d + (cost[k] + cost[nk]) * 0.5 * Math.hypot(di, dj);
        if (nd < dist[nk]) { dist[nk] = nd; prev[nk] = k; push(nd, nk); }
      }
    }
    let route = [];
    for (let k = goal; k >= 0; k = prev[k]) route.push([at(k % N), at((k / N) | 0)]);
    route.reverse();
    // run it off both edges, then round the corners (Chaikin) and resample evenly
    { const [lx, lz] = route[route.length - 1]; const r = Math.hypot(lx, lz); route.push([lx / r * SIZE * 0.56, lz / r * SIZE * 0.56]); } // over the edge: a waterfall
    for (let it = 0; it < 4; it++) {
      const out = [route[0]];
      for (let k = 0; k < route.length - 1; k++) {
        const [ax, az] = route[k], [bx, bz] = route[k + 1];
        out.push([ax * 0.75 + bx * 0.25, az * 0.75 + bz * 0.25], [ax * 0.25 + bx * 0.75, az * 0.25 + bz * 0.75]);
      }
      out.push(route[route.length - 1]); route = out;
    }
    const step = 0.5, pts = [route[0]];
    let carry = 0;
    for (let k = 1; k < route.length; k++) {
      const [ax, az] = route[k - 1], [bx, bz] = route[k], L = Math.hypot(bx - ax, bz - az);
      let t = step - carry;
      while (t <= L) { pts.push([ax + (bx - ax) * t / L, az + (bz - az) * t / L]); t += step; }
      carry = L - (t - step);
    }
    // water level: follows the land, smoothed, and only ever runs downhill
    const raw = pts.map(([x, z]) => this.rawHeight(x, z));
    const sm = raw.map((_, i) => { let a = 0, w = 0; for (let k = -14; k <= 14; k++) { const v = Math.max(-1, raw[Math.min(raw.length - 1, Math.max(0, i + k))]), g = Math.exp(-(k * k) / 60); a += v * g; w += g; } return a / w; });
    const level = []; let lv = Infinity;
    // on the island it pools no lower than -1.1; past the edge it falls with the cliff
    sm.forEach((h, i) => { const off = Math.hypot(pts[i][0], pts[i][1]) > SIZE * (ISLAND - 0.004); lv = Math.max(off ? -60 : -1.1, Math.min(lv, (off ? raw[i] : h) - 0.45)); level.push(lv); });
    this.river = { pts, level, step, half: 2.4, bank: 7 };

    // stamp distance-to-river and water level into a fine grid for fast lookups
    const G = 340, gc = SIZE / G, R = 7;
    const gd = new Float32Array(G * G).fill(99), gl = new Float32Array(G * G);
    pts.forEach(([x, z], k) => {
      const ci = (x + SIZE / 2) / gc, cj = (z + SIZE / 2) / gc, rr = Math.ceil(R / gc);
      for (let j = Math.max(0, Math.floor(cj - rr)); j <= Math.min(G - 1, Math.ceil(cj + rr)); j++) {
        for (let i = Math.max(0, Math.floor(ci - rr)); i <= Math.min(G - 1, Math.ceil(ci + rr)); i++) {
          const d = Math.hypot((i + 0.5) * gc - SIZE / 2 - x, (j + 0.5) * gc - SIZE / 2 - z), q = j * G + i;
          if (d < gd[q]) { gd[q] = d; gl[q] = level[k]; }
        }
      }
    });
    this.riverGrid = { G, gc, gd, gl };
  }

  /** Distance from x/z to the river's centre line (99 far away). */
  riverDist(x, z) {
    const g = this.riverGrid; if (!g) return 99;
    const fx = (x + SIZE / 2) / g.gc - 0.5, fz = (z + SIZE / 2) / g.gc - 0.5;
    const i = Math.min(g.G - 2, Math.max(0, Math.floor(fx))), j = Math.min(g.G - 2, Math.max(0, Math.floor(fz)));
    const tx = clamp01(fx - i), tz = clamp01(fz - j), D = g.gd, G = g.G;
    return (D[j * G + i] * (1 - tx) + D[j * G + i + 1] * tx) * (1 - tz) + (D[(j + 1) * G + i] * (1 - tx) + D[(j + 1) * G + i + 1] * tx) * tz;
  }

  riverLevel(x, z) {
    const g = this.riverGrid;
    const i = Math.min(g.G - 1, Math.max(0, Math.floor((x + SIZE / 2) / g.gc))), j = Math.min(g.G - 1, Math.max(0, Math.floor((z + SIZE / 2) / g.gc)));
    return g.gl[j * g.G + i];
  }

  /** The river bed and its banks, cut into the land. */
  carveRiver(x, z, h) {
    if (!this.riverGrid) return h;
    const d = this.riverDist(x, z), { half, bank } = this.river;
    if (d > bank) return h;
    const wl = this.riverLevel(x, z);
    if (d < half) return Math.min(h, wl - 0.95 + (d / half) ** 2 * 0.8); // a rounded bed under the water
    const t = smooth(half, bank, d);
    let out = Math.min(h, wl + 0.3 + (d - half) * 0.55) * (1 - t) + h * t;
    if (d < half * 1.7) out = Math.max(out, wl + 0.14); // low banks never sit under the water line
    return out;
  }

  /** Top of the water at x/z, or -99 off the river. */
  waterTop(x, z) {
    return this.riverDist(x, z) < this.river.half + 0.6 ? this.riverLevel(x, z) : -99;
  }

  /* ---------- flowing water on the river ---------- */
  buildRiver() {
    const { pts, level, step, half } = this.river;
    const across = 8, n = pts.length, w = half + 0.4;
    const pos = new Float32Array(n * (across + 1) * 3), uv = new Float32Array(n * (across + 1) * 2), drop = new Float32Array(n * (across + 1));
    for (let k = 0; k < n; k++) {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)];
      let tx = b[0] - a[0], tz = b[1] - a[1]; const L = Math.hypot(tx, tz) || 1; tx /= L; tz /= L;
      const fall = (level[Math.max(0, k - 2)] - level[Math.min(n - 1, k + 2)]) / (4 * step);
      for (let j = 0; j <= across; j++) {
        const o = (j / across * 2 - 1) * w, q = k * (across + 1) + j;
        pos.set([pts[k][0] - tz * o, level[k], pts[k][1] + tx * o], q * 3);
        uv.set([j / across, k * step], q * 2);
        drop[q] = fall;
      }
    }
    const index = [];
    for (let k = 0; k < n - 1; k++) for (let j = 0; j < across; j++) {
      const a = k * (across + 1) + j, b = a + 1, c = a + across + 1, d = c + 1;
      index.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('aDrop', new THREE.BufferAttribute(drop, 1));
    geo.setIndex(index);
    geo.computeBoundingSphere();
    const tu = this.terrainMat.uniforms;
    this.waterMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide,
      uniforms: { uTime: this.uniforms.uTime, uFog: tu.uFog, uFogD: tu.uFogD, uPools: tu.uPools, uPoolCols: tu.uPoolCols, uPoolPow: tu.uPoolPow, uDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uHaze: { value: HAZE_LIT } },
      vertexShader: `
        attribute float aDrop; varying vec2 vUv; varying vec3 vWorld; varying float vDrop;
        void main(){ vUv = uv; vDrop = aDrop; vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `
        ${NOISE_GLSL}
        #define POOLS ${MAX_POOLS}
        uniform float uTime; uniform vec3 uFog; uniform float uFogD; uniform sampler2D uDepth; uniform vec2 uRes; uniform vec3 uHaze;
        uniform vec3 uPools[POOLS]; uniform vec3 uPoolCols[POOLS]; uniform float uPoolPow[POOLS];
        varying vec2 vUv; varying vec3 vWorld; varying float vDrop;
        void main(){
          if (gl_FragCoord.z > texture2D(uDepth, gl_FragCoord.xy / uRes).x + 0.00004) discard; // behind the land
          float rush = clamp(vDrop * 6.0, 0.0, 1.0);                 // rapids and falls where the level drops
          float flow = uTime * (0.9 + rush * 3.5);
          vec2 p = vec2(vUv.x * 2.4, vUv.y * 0.5 - flow);
          float n1 = fbm(p), n2 = fbm(p * 2.6 + vec2(3.1, -uTime * 0.35));
          vec3 nrm = normalize(vec3((n1 - 0.5) * 0.9, 1.0, (n2 - 0.5) * 0.9));
          vec3 V = normalize(cameraPosition - vWorld);
          float fres = pow(1.0 - max(dot(nrm, V), 0.0), 3.0);
          // dark, clear water that mirrors the hazy night sky
          vec3 col = mix(vec3(0.003, 0.011, 0.013), vec3(0.045, 0.07, 0.066), 0.2 + fres * 0.6);
          // a faint moonlit sheen down the middle of the current, so the river reads from high above
          col += vec3(0.012, 0.026, 0.024) * (1.0 - smoothstep(0.0, 0.8, abs(vUv.x * 2.0 - 1.0))) * (0.5 + 0.5 * n1);
          // moonlight glinting on the ripples, and a scatter of sparkles drifting downstream
          vec3 L = normalize(vec3(-0.5, 0.55, -0.7));
          col += vec3(0.8, 0.92, 0.86) * pow(max(dot(nrm, normalize(L + V)), 0.0), 80.0) * 0.8;
          col += vec3(0.75, 0.95, 0.85) * pow(fbm(vec2(vUv.x * 9.0, vUv.y * 2.2 - flow * 1.3)), 8.0) * 1.4;
          // white water along the banks and over the drops
          float side = abs(vUv.x * 2.0 - 1.0);
          float foam = smoothstep(0.7, 1.0, side) * smoothstep(0.45, 0.8, n2 + 0.1) + rush * smoothstep(0.4, 0.7, n1);
          col = mix(col, vec3(0.14, 0.18, 0.17), clamp(foam, 0.0, 1.0) * 0.4);
          // the places' lights reflected in the water
          for (int i = 0; i < POOLS; i++) {
            float d = distance(vWorld.xz, uPools[i].xz);
            col += uPoolCols[i] * exp(-d * 0.28) * (0.07 + uPoolPow[i] * 0.4) * (0.6 + 0.4 * n1);
          }
          float dist = length(cameraPosition - vWorld);
          col = mix(col, uFog, clamp(1.0 - exp(-pow(dist * uFogD, 1.6)), 0.0, 1.0));
          col = mix(col, uHaze * 0.05, clamp(dist / 320.0, 0.0, 0.45)); // a lighter veil of its own
          gl_FragColor = vec4(col, 0.94 * (1.0 - smoothstep(0.86, 1.0, side)));
        }`,
    });
    this.water = new THREE.Mesh(geo, this.waterMat);
    this.water.frustumCulled = false;
    this.waterScene = new THREE.Scene();
    this.waterScene.add(this.water);
  }

  buildLights() {
    this.scene.add(new THREE.HemisphereLight('#62765a', '#0a0c08', 1.25));
    const moon = new THREE.DirectionalLight('#dfe6cf', 1.1);
    moon.position.copy(MOON_DIR).multiplyScalar(50);
    this.scene.add(moon);
  }

  /* ---------- signal along the ligature ---------- */
  buildThread() {
    const pts = this.hm.pts.map((p) => {
      const x = p.x * MARK_SCALE, z = p.y * MARK_SCALE;
      return new THREE.Vector3(x, this.heightAt(x, z) + 0.45, z);
    });
    this.curve = new THREE.CatmullRomCurve3(pts);
    this.threadPts = this.makeSignal(this.curve, 70, LIME, 0.016);
  }

  makeSignal(curve, count, color, speed) {
    const geo = new THREE.BufferGeometry();
    const offs = new Float32Array(count);
    for (let i = 0; i < count; i++) offs[i] = i / count;
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geo.setAttribute('aOffset', new THREE.BufferAttribute(offs, 1));
    const pts = new THREE.Points(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: this.uniforms.uTime, uColor: { value: color } },
      vertexShader: `attribute float aOffset; varying float vA; uniform float uTime;
        void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0);
          vA = 0.35 + 0.65 * pow(fract(aOffset * 3.0 - uTime * 0.25), 6.0);
          gl_PointSize = (46.0 * vA + 12.0) / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColor; varying float vA;
        void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d);
          gl_FragColor = vec4(uColor * (1.2 + vA * 2.5), a * vA); }`,
    }));
    pts.frustumCulled = false;
    pts.userData = { curve, speed };
    this.scene.add(pts);
    (this.signals ||= []).push(pts);
    return pts;
  }

  /* ---------- the places (one portal per page) ---------- */
  buildPortals() {
    this.portals = [];
    this.hitTargets = [];
    const stones = [];
    const stoneGeo = new THREE.BoxGeometry(0.4, 1.8, 0.26);
    stoneGeo.translate(0, 0.7, 0);

    this.placesXZ.forEach((xz, i) => {
      const label = this.labels[i];
      const color = label && label.classList.contains('is-orange') ? ORANGE : LIME;
      const y = this.heightAt(xz.x, xz.y);
      const g = new THREE.Group();
      g.position.set(xz.x, y, xz.y);
      const inner = new THREE.Group();
      inner.scale.setScalar(2.1);
      g.add(inner);

      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 2), new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(3.2), toneMapped: false, fog: false }));
      core.position.y = 0.55;
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.018, 8, 64), new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(2.2), transparent: true, opacity: 0.85, toneMapped: false, fog: false }));
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.06;
      const hit = new THREE.Mesh(new THREE.SphereGeometry(2, 8, 8), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.y = 0.9;
      hit.userData.index = i;
      inner.add(core, halo, hit);
      this.scene.add(g);
      this.hitTargets.push(hit);
      this.portals.push({ group: g, inner, core, halo, color, power: 0, phase: i * 1.7, label, dist: 0 });

      // a ring of standing stones around each place
      const count = 7;
      for (let k = 0; k < count; k++) {
        const a = (k / count) * Math.PI * 2 + i;
        const sx = xz.x + Math.cos(a) * 4.4, sz = xz.y + Math.sin(a) * 4.4;
        stones.push({ x: sx, z: sz, y: this.heightAt(sx, sz), a, s: 0.85 + ((k * 7 + i * 3) % 5) * 0.12 });
      }
      this.terrainMat.uniforms.uPools.value[i].set(xz.x, y, xz.y);
      this.terrainMat.uniforms.uPoolCols.value[i].copy(color);
    });

    const stoneMesh = new THREE.InstancedMesh(stoneGeo, new THREE.MeshLambertMaterial({ color: '#59604f' }), stones.length);
    const m = new THREE.Object3D();
    stones.forEach((s, k) => {
      m.position.set(s.x, s.y - 0.15, s.z);
      m.rotation.set(Math.sin(k * 3.1) * 0.08, -s.a, Math.cos(k * 2.3) * 0.08);
      m.scale.set(1, s.s, 1);
      m.updateMatrix();
      stoneMesh.setMatrixAt(k, m.matrix);
    });
    this.scene.add(stoneMesh);
    this.raycaster = new THREE.Raycaster();
  }

  /* ---------- the monolith on the orange dot (plays the reel) ---------- */
  buildLandmark() {
    const { x, y: z } = this.landmarkXZ;
    const y = this.heightAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const stone = new THREE.MeshLambertMaterial({ color: '#2a2f26' });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.1, 0.7, 6), stone);
    base.position.y = 0.2;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.95, 8.5, 4), stone);
    shaft.rotation.y = Math.PI / 4;
    shaft.position.y = 4.6;
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 6.8, 1.25), new THREE.MeshBasicMaterial({ color: ORANGE.clone().multiplyScalar(2.2), toneMapped: false, fog: false }));
    seam.position.y = 4.4;
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 3), new THREE.MeshBasicMaterial({ color: ORANGE.clone().multiplyScalar(3), toneMapped: false, fog: false }));
    orb.position.y = 10.2;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.04, 8, 96), new THREE.MeshBasicMaterial({ color: ORANGE.clone().multiplyScalar(2), transparent: true, opacity: 0.8, toneMapped: false, fog: false }));
    halo.position.y = 10.2;
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 12, 8), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 5.5;
    hit.userData.index = this.portals.length; // one past the places
    g.add(base, shaft, seam, orb, halo, hit);
    this.scene.add(g);
    this.hitTargets.push(hit);
    this.landmark = { group: g, orb, halo, power: 0, label: this.landmarkLabel, dist: 0, top: 12.5 };
    const k = this.portals.length;
    if (k < MAX_POOLS) {
      this.terrainMat.uniforms.uPools.value[k].set(x, y, z);
      this.terrainMat.uniforms.uPoolCols.value[k].copy(ORANGE);
    }
  }

  /* ---------- lit smoke rising out of every light ---------- */
  buildSmoke() {
    const sources = [
      ...this.portals.map((p) => ({ pos: p.group.position, y: 1.2, color: p.color, scale: 1 })),
      { pos: this.landmark.group.position, y: 10.2, color: ORANGE, scale: 1.8 },
    ];
    const per = this.mobile ? 46 : 80;
    const n = sources.length * per;
    const base = new Float32Array(n * 3), col = new Float32Array(n * 3), seed = new Float32Array(n), idx = new Float32Array(n), scl = new Float32Array(n);
    const rand = rng(313);
    sources.forEach((src, si) => {
      for (let k = 0; k < per; k++) {
        const i = si * per + k;
        base.set([src.pos.x, src.pos.y + src.y, src.pos.z], i * 3);
        col.set([src.color.r, src.color.g, src.color.b], i * 3);
        seed[i] = rand(); idx[i] = si; scl[i] = src.scale;
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(base, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    geo.setAttribute('aIdx', new THREE.BufferAttribute(idx, 1));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scl, 1));
    this.smokePow = new Array(MAX_POOLS).fill(0);
    this.smokeMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: this.uniforms.uTime, uPow: { value: this.smokePow }, uViewH: { value: 800 } },
      vertexShader: `
        #define N ${MAX_POOLS}
        attribute vec3 aColor; attribute float aSeed; attribute float aIdx; attribute float aScale;
        uniform float uTime; uniform float uPow[N]; uniform float uViewH;
        varying vec3 vColor; varying float vA; varying float vLife; varying float vSeed;
        void main(){
          float pw = 0.0;
          for (int i = 0; i < N; i++) { if (float(i) == aIdx) pw = uPow[i]; }
          float speed = 0.11 + aSeed * 0.05 + pw * 0.08;
          float life = fract(uTime * speed + aSeed * 7.31);
          float rise = (5.0 + pw * 5.0) * aScale;
          vec3 p = position;
          // curl-ish drift: the column leans and twists as it rises
          float tw = uTime * 0.4 + aSeed * 6.28;
          float spread = (0.15 + life * 1.6) * aScale;
          p.x += sin(tw + life * 3.0) * spread + sin(uTime * 0.21 + aIdx) * life * 1.2 * aScale;
          p.z += cos(tw * 0.8 + life * 2.4) * spread;
          p.y += pow(life, 0.8) * rise;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float size = (0.5 + life * 2.6) * aScale * (1.0 + pw * 0.4);
          gl_PointSize = size * projectionMatrix[1][1] * uViewH * 0.5 / -mv.z;
          gl_Position = projectionMatrix * mv;
          vColor = aColor; vLife = life; vSeed = aSeed;
          vA = smoothstep(0.0, 0.08, life) * pow(1.0 - life, 1.6) * (0.35 + pw * 0.65);
        }`,
      fragmentShader: `
        varying vec3 vColor; varying float vA; varying float vLife; varying float vSeed;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
          return mix(mix(h(i), h(i+vec2(1,0)), u.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), u.x), u.y); }
        void main(){
          vec2 q = gl_PointCoord - 0.5;
          float r = length(q);
          // a soft, ragged puff rather than a disc
          float n = vn(q * 5.0 + vSeed * 40.0) * 0.6 + vn(q * 11.0 + vSeed * 13.0) * 0.4;
          float puff = smoothstep(0.5, 0.0, r + (n - 0.5) * 0.35);
          // hot and coloured near the light, cooling to pale smoke as it rises
          vec3 c = mix(vColor * 2.4, vec3(0.62, 0.68, 0.62), smoothstep(0.05, 0.75, vLife));
          gl_FragColor = vec4(c, puff * vA * 0.55);
        }`,
    });
    const smoke = new THREE.Points(geo, this.smokeMat);
    smoke.frustumCulled = false;
    this.scene.add(smoke);
  }

  /* ---------- the glowing wordmark that rises from behind the far mountains ---------- */
  buildRisingMark() {
    // the whole logo, filled from the exact traced outlines in logo.js (shape and colours untouched);
    // the glow is only light around the shapes
    const [vx, vy, vw, vh] = LOGO_VIEWBOX;
    const pad = 24, k = 2, W = (vw + pad * 2) * k, H = (vh + pad * 2) * k, c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    ctx.setTransform(k, 0, 0, k, (pad - vx) * k, (pad - vy) * k);
    const shapes = [
      [new Path2D(LOGO_PATHS.white), COLORS.white],
      [new Path2D(LOGO_PATHS.lime), COLORS.lime],
      [new Path2D(LOGO_PATHS.ai), COLORS.orange],
    ];
    const dotPath = new Path2D(); dotPath.arc(DOT.x, DOT.y, DOT.r, 0, Math.PI * 2);
    shapes.push([dotPath, COLORS.orange]);
    // outer glow passes first, then the shapes themselves, crisp and in their own colours
    for (const [blur, alpha] of [[26, 0.45], [9, 0.7]]) {
      for (const [path, color] of shapes) {
        ctx.save(); ctx.globalAlpha = alpha; ctx.shadowColor = color === COLORS.white ? COLORS.lime : color; ctx.shadowBlur = blur * k;
        ctx.fillStyle = color; ctx.fill(path, 'evenodd'); ctx.restore();
      }
    }
    for (const [path, color] of shapes) { ctx.fillStyle = color; ctx.fill(path, 'evenodd'); }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    this.markAspect = W / H;
    this.markBase = (LOGO_BASELINE - vy + pad) / (vh + pad * 2); // where the letters' baseline sits, from the top

    this.markSize = 112 / this.markAspect; // plane height; the width is the logo's
    this.mark = new THREE.Group();
    this.markReveal = { v: 0 };
    const common = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false };
    const markMat = new THREE.ShaderMaterial({
      ...common,
      uniforms: { uMap: { value: tex }, uTime: this.uniforms.uTime, uReveal: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        uniform sampler2D uMap; uniform float uTime; uniform float uReveal; varying vec2 vUv;
        void main(){
          vec4 tx = texture2D(uMap, vUv);
          // a bright line sweeps up the mark as it clears the ridge
          float sweep = smoothstep(0.08, 0.0, abs(vUv.y - uReveal * 1.15 + 0.05)) * (1.0 - smoothstep(0.85, 1.0, uReveal));
          float pulse = 0.88 + 0.12 * sin(uTime * 1.6);
          vec3 col = tx.rgb * (1.3 * pulse) + vec3(0.8, 1.0, 0.5) * sweep * tx.a * 2.0;
          gl_FragColor = vec4(col * tx.a * smoothstep(0.0, 0.35, uReveal), 1.0);
        }`,
    });
    const s = this.markSize;
    const markMesh = new THREE.Mesh(new THREE.PlaneGeometry(s * this.markAspect, s), markMat);
    // a soft dawn behind it, so the sky over the ridge lights up as it rises
    const haloMat = new THREE.ShaderMaterial({
      ...common,
      uniforms: { uReveal: markMat.uniforms.uReveal, uTime: this.uniforms.uTime },
      vertexShader: markMat.vertexShader,
      fragmentShader: `
        uniform float uReveal; uniform float uTime; varying vec2 vUv;
        void main(){
          vec2 q = (vUv - 0.5) * vec2(1.0, 1.3);
          float r = length(q) * 2.0;
          float g = exp(-r * r * 3.2) * 0.16 + exp(-r * 9.0) * 0.12;
          vec3 col = mix(vec3(0.48, 0.83, 0.0), vec3(1.0, 0.6, 0.12), 0.25 + smoothstep(0.0, 0.6, q.y) * 0.35); // warmer near the dot
          gl_FragColor = vec4(col * g * uReveal * (0.85 + 0.15 * sin(uTime * 0.9)), 1.0);
        }`,
    });
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(s * this.markAspect * 1.5, s * 3), haloMat);
    halo.position.set(0, s * 0.6, -12); // sits above the ridge, so the sky brightens before the mark appears
    this.mark.add(halo, markMesh);
    this.markMat = markMat;
    this.markHome = new THREE.Vector3(0, 0, -108);
    this.mark.position.copy(this.markHome);
    this.scene.add(this.mark);
  }

  /* ---------- the lit path joining every place, spiralling outward ---------- */
  buildPath() {
    const stops = [new THREE.Vector3(this.landmarkXZ.x, 0, this.landmarkXZ.y), ...this.placesXZ.map((p) => new THREE.Vector3(p.x, 0, p.y))];
    const flat = new THREE.CatmullRomCurve3(stops, false, 'centripetal');
    const pts = flat.getSpacedPoints(1100).map((p) => new THREE.Vector3(p.x, Math.max(this.heightAt(p.x, p.z), this.waterTop(p.x, p.z)) + 0.16, p.z));
    this.path = new THREE.CatmullRomCurve3(pts);
    this.path.arcLengthDivisions = 3000;
    const tube = new THREE.Mesh(new THREE.TubeGeometry(this.path, 2200, 0.07, 5, false), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uTime: this.uniforms.uTime, uColor: { value: LIME } },
      vertexShader: `varying vec2 vUv; varying float vD; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uColor; uniform float uTime; varying vec2 vUv; varying float vD;
        void main(){
          float dash = smoothstep(0.55, 1.0, fract(vUv.x * 160.0 - uTime * 0.5));
          float a = (0.16 + dash * 0.7) * exp(-vD * 0.006);
          gl_FragColor = vec4(uColor * 1.4, a);
        }`,
    }));
    this.scene.add(tube);
    this.makeSignal(this.path, this.mobile ? 60 : 110, LIME, 0.006);
  }

  /* ---------- forests ---------- */
  buildForest() {
    const trunk = new THREE.CylinderGeometry(0.06, 0.1, 0.6, 5); trunk.translate(0, 0.3, 0);
    const c1 = new THREE.ConeGeometry(0.62, 1.4, 6); c1.translate(0, 1.15, 0);
    const c2 = new THREE.ConeGeometry(0.46, 1.1, 6); c2.translate(0, 1.75, 0);
    const c3 = new THREE.ConeGeometry(0.28, 0.8, 6); c3.translate(0, 2.25, 0);
    const geo = mergeGeometries([trunk, c1, c2, c3]);
    const target = this.mobile ? 1100 : 2600;
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#060a04' }), target);
    const rand = rng(7);
    const m = new THREE.Object3D();
    const col = new THREE.Color();
    const avoid = [...this.placesXZ.map((p) => [p.x, p.y, 7]), [this.landmarkXZ.x, this.landmarkXZ.y, 7.5]];
    let n = 0;
    for (let tries = 0; tries < target * 14 && n < target; tries++) {
      const x = (rand() - 0.5) * 156, z = (rand() - 0.5) * 156;
      const density = fbm2(x * 0.06 + 3, z * 0.06 - 4, 3);
      if (rand() > smooth(0.38, 0.62, density)) continue; // forests grow in patches
      const u = x / SIZE + 0.5, v = z / SIZE + 0.5;
      if (this.hm.sample(u, v, 1) > 0.06 || this.hm.sample(u, v, 0) > 0.42) continue; // keep the mark readable
      const h = this.heightAt(x, z);
      if (h < 0.7 || h > 15) continue;
      if (this.slopeAt(x, z) > 0.75) continue;
      if (avoid.some(([ax, az, r]) => (x - ax) ** 2 + (z - az) ** 2 < r * r)) continue;
      if (this.riverDist(x, z) < this.river.half + 2.6) continue; // not in the river
      const s = 0.65 + rand() * 0.9 + density * 0.5;
      m.position.set(x, h - 0.05, z);
      m.rotation.set((rand() - 0.5) * 0.12, rand() * Math.PI * 2, (rand() - 0.5) * 0.12);
      m.scale.set(s, s * (0.85 + rand() * 0.5), s);
      m.updateMatrix();
      mesh.setMatrixAt(n, m.matrix);
      col.setHSL(0.22 + rand() * 0.08, 0.45 + rand() * 0.2, 0.07 + rand() * 0.07);
      if (rand() < 0.03) col.setHSL(0.24, 0.8, 0.18); // the odd lime-lit tree
      mesh.setColorAt(n, col);
      n++;
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.forest = mesh;
    this.scene.add(mesh);
  }

  /* ---------- scattered rocks and boulders ---------- */
  buildRocks() {
    const geo = new THREE.IcosahedronGeometry(1, 0);
    const target = this.mobile ? 260 : 560;
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true }), target);
    const rand = rng(23);
    const m = new THREE.Object3D();
    const col = new THREE.Color();
    let n = 0;
    for (let tries = 0; tries < target * 8 && n < target; tries++) {
      const x = (rand() - 0.5) * 158, z = (rand() - 0.5) * 158;
      const h = this.heightAt(x, z);
      if (h < -0.2) continue;
      if (this.placesXZ.some((p) => (x - p.x) ** 2 + (z - p.y) ** 2 < 16)) continue;
      if (this.riverDist(x, z) < this.river.half + 0.4) continue;
      const big = rand() < 0.08;
      const s = big ? 1.4 + rand() * 1.8 : 0.18 + rand() * 0.6;
      m.position.set(x, h - s * 0.3, z);
      m.rotation.set(rand() * 3, rand() * 3, rand() * 3);
      m.scale.set(s * (0.8 + rand() * 0.6), s * (0.5 + rand() * 0.5), s * (0.8 + rand() * 0.6));
      m.updateMatrix();
      mesh.setMatrixAt(n, m.matrix);
      col.setHSL(0.2 + rand() * 0.06, 0.08 + rand() * 0.1, 0.14 + rand() * 0.1);
      mesh.setColorAt(n, col);
      n++;
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.scene.add(mesh);
  }

  /* ---------- low mist drifting through the valleys ---------- */
  buildMist() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,0.9)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.35)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    const rand = rng(91);
    this.mist = [];
    const count = this.mobile ? 34 : 70;
    for (let tries = 0; tries < count * 10 && this.mist.length < count; tries++) {
      const x = (rand() - 0.5) * 150, z = (rand() - 0.5) * 150;
      const h = this.heightAt(x, z);
      if (h > 4) continue; // mist settles low
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: '#a9bf9f', transparent: true, opacity: 0.05 + rand() * 0.07, depthWrite: false }));
      const size = 14 + rand() * 22;
      s.scale.set(size, size * 0.38, 1);
      s.position.set(x, h + 1.2 + rand() * 1.5, z);
      s.userData = { x, z, seed: rand() * 100 };
      this.scene.add(s);
      this.mist.push(s);
    }
  }

  /* ---------- glints: tiny sparks catching the light along cliff rims ---------- */
  buildGlints() {
    const rand = rng(77);
    const target = this.mobile ? 2600 : 6500;
    const pos = [], seed = [];
    for (let tries = 0; tries < target * 30 && seed.length < target; tries++) {
      const x = (rand() - 0.5) * 150, z = (rand() - 0.5) * 150;
      const h = this.heightAt(x, z);
      const gx = this.heightAt(x + 0.5, z) - h, gz = this.heightAt(x, z + 0.5) - h;
      const g = Math.hypot(gx, gz);
      if (g < 0.32) continue;                                   // only on steep ground
      const up = this.heightAt(x + (gx / g) * 1.1, z + (gz / g) * 1.1);
      if (up - h > 0.28) continue;                               // ...right at the top edge of it
      pos.push(x, h + 0.06, z);
      seed.push(rand());
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
    const glints = new THREE.Points(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: this.uniforms.uTime, uPix: { value: this.renderer.getPixelRatio() } },
      vertexShader: `attribute float aSeed; uniform float uTime; uniform float uPix; varying float vA; varying float vSeed;
        void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float tw = pow(0.5 + 0.5 * sin(uTime * (1.5 + aSeed * 4.0) + aSeed * 90.0), 10.0);
          vA = (0.15 + tw) * exp(-(-mv.z) * 0.006); vSeed = aSeed;
          gl_PointSize = (1.6 + tw * 3.2) * uPix * (60.0 / max(-mv.z, 20.0));
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying float vA; varying float vSeed;
        void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d);
          vec3 c = mix(vec3(0.92, 0.96, 0.86), vec3(0.55, 0.9, 0.1), step(0.75, vSeed));
          gl_FragColor = vec4(c * 2.2, a * vA); }`,
    }));
    glints.frustumCulled = false;
    this.scene.add(glints);
  }

  /* ---------- fireflies ---------- */
  /* ---------- birds: loose flocks crossing the world, and a few soaring over the places ---------- */
  buildBirds() {
    // flight paths: centre (x, y, z), radius; then angular speed, start angle, ellipse, figure-eight
    const paths = [
      [[0, 20, -10, 42], [0.12, 0.0, 0.6, 0]],      // round the massif
      [[-20, 15, 22, 30], [-0.13, 2.1, 0.8, 1]],    // figure-eights over the river
      [[15, 29, -30, 55], [-0.08, 4.0, 0.5, 0]],    // high and wide, near the far mountains
    ];
    const flockSizes = this.mobile ? [8, 7, 6] : [13, 11, 9];
    // lone birds circling slowly above a few of the places, mostly gliding
    [2, 6, 9, 4].slice(0, this.mobile ? 2 : 4).forEach((k, i) => {
      const p = this.placesXZ[k % this.placesXZ.length];
      paths.push([[p.x, 24 + i * 2.5, p.y, 8 + i * 1.5], [0.26 * (i % 2 ? -1 : 1), i * 1.7, 1, 0]]);
      flockSizes.push(1);
    });

    // one bird: a slim body and two wings, each in an inner and an outer panel so the tips can lag
    const v = [], wing = [];
    const tri = (a, b, c) => { v.push(...a, ...b, ...c); [a, b, c].forEach((q) => wing.push(Math.abs(q[0]))); };
    tri([0, 0, 0.5], [-0.1, 0, -0.2], [0.1, 0, -0.2]);                       // head and body
    tri([-0.1, 0, -0.2], [0.1, 0, -0.2], [0, 0, -0.5]);                      // tail
    tri([-0.1, 0, -0.2], [0, 0, -0.5], [-0.16, 0, -0.52]);                   // forked tail tips
    tri([0.1, 0, -0.2], [0, 0, -0.5], [0.16, 0, -0.52]);
    for (const sx of [-1, 1]) {
      tri([sx * 0.06, 0, 0.26], [sx * 0.06, 0, -0.2], [sx * 0.46, 0, 0.16]);     // broad inner wing
      tri([sx * 0.06, 0, -0.2], [sx * 0.46, 0, -0.14], [sx * 0.46, 0, 0.16]);
      tri([sx * 0.46, 0, 0.16], [sx * 0.46, 0, -0.14], [sx * 0.95, 0, -0.18]);   // swept outer wing to the tip
      tri([sx * 0.46, 0, 0.16], [sx * 0.95, 0, -0.18], [sx * 0.82, 0, 0.0]);
    }
    const total = flockSizes.reduce((a, b) => a + b, 0);
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    geo.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 1));
    const flock = new Float32Array(total), off = new Float32Array(total * 3), seed = new Float32Array(total), size = new Float32Array(total);
    const rand = rng(919);
    let n = 0;
    flockSizes.forEach((count, f) => {
      for (let i = 0; i < count; i++, n++) {
        flock[n] = f;
        const lone = count === 1;
        // a loose, ragged cluster, longer than it is wide
        off.set(lone ? [0, 0, 0] : [(rand() - 0.5) * 7, (rand() - 0.5) * 2.4, (rand() - 0.5) * 9], n * 3);
        seed[n] = rand();
        size[n] = (lone ? 2.9 : 1.75) + rand() * 0.6;
      }
    });
    geo.setAttribute('aFlock', new THREE.InstancedBufferAttribute(flock, 1));
    geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 3));
    geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1));
    geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(size, 1));
    geo.instanceCount = total;
    const F = paths.length;
    this.birdMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, depthWrite: false, depthTest: false, transparent: true,
      uniforms: {
        uTime: this.uniforms.uTime,
        uC: { value: paths.map(([c]) => new THREE.Vector4(...c)) },
        uP: { value: paths.map(([, q]) => new THREE.Vector4(...q)) },
        uDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) },
        uFog: { value: FOG }, uHaze: { value: HAZE_LIT },
      },
      vertexShader: `
        #define F ${F}
        attribute float aWing; attribute float aFlock; attribute vec3 aOff; attribute float aSeed; attribute float aSize;
        uniform float uTime; uniform vec4 uC[F]; uniform vec4 uP[F];
        varying float vDist; varying float vTip;
        vec3 pathAt(int f, float t){
          vec4 c = uC[f], p = uP[f];
          float a = t * p.x + p.y;
          float zf = p.w > 0.5 ? sin(a * 2.0) : sin(a);       // a figure-eight or an ellipse
          return c.xyz + vec3(cos(a) * c.w, sin(a * 1.7 + p.y) * 1.8, zf * c.w * p.z);
        }
        void main(){
          int f = int(aFlock + 0.5);
          float t = uTime - aSeed * 0.8;                       // stragglers trail a little behind
          vec3 P = pathAt(f, t), P2 = pathAt(f, t + 0.08);
          vec3 fwd = normalize(P2 - P);
          vec3 right = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));
          vec3 up = cross(right, fwd);
          // each bird wanders around its place in the flock
          vec3 o = aOff + vec3(sin(uTime * 0.7 + aSeed * 20.0) * 0.9, sin(uTime * 1.1 + aSeed * 9.0) * 0.5, cos(uTime * 0.6 + aSeed * 13.0) * 1.1);
          vec3 centre = P + right * o.x + up * o.y + fwd * o.z;
          // bursts of flapping, then a glide; lone birds mostly soar
          bool lone = length(aOff) < 0.001;
          float flapping = smoothstep(-0.1, 0.45, sin(uTime * 0.4 + aSeed * 6.28)) * (lone ? 0.35 : 1.0);
          float beat = sin(uTime * (7.5 + aSeed * 3.0) + aSeed * 40.0 - aWing * 1.4);   // the tips lag the shoulders
          vec3 lp = position;
          lp.y += beat * aWing * 0.42 * flapping + aWing * 0.07 * (1.0 - flapping);    // a slight V while gliding
          lp.x *= 1.0 - abs(beat) * 0.06 * flapping;                                    // wings fold in on the stroke
          lp *= aSize;
          // bank into the turn
          float bank = clamp(dot(normalize(pathAt(f, t + 0.3) - P2), right) * 2.5, -0.6, 0.6);
          vec3 r2 = normalize(right * cos(bank) + up * sin(bank)), u2 = cross(r2, fwd);
          vec3 w = centre + r2 * lp.x + u2 * lp.y + fwd * lp.z;
          vec4 mv = viewMatrix * vec4(w, 1.0);
          vDist = -mv.z; vTip = aWing;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform sampler2D uDepth; uniform vec2 uRes; uniform vec3 uFog; uniform vec3 uHaze;
        varying float vDist; varying float vTip;
        void main(){
          if (gl_FragCoord.z > texture2D(uDepth, gl_FragCoord.xy / uRes).x) discard; // behind a hill
          // dark silhouettes, the wing edges catching a little moonlight
          vec3 col = vec3(0.004, 0.006, 0.005) + vec3(0.03, 0.04, 0.035) * smoothstep(0.5, 0.86, vTip);
          col = mix(col, uHaze * 0.08, clamp(vDist / 500.0, 0.0, 0.6));
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.birds = new THREE.Mesh(geo, this.birdMat);
    this.birds.frustumCulled = false;
    this.waterScene.add(this.birds); // drawn after the haze, like the river, so they stay crisp
  }

  buildFireflies() {
    const count = this.mobile ? 1400 : 2800;
    const pos = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    const rand = rng(5);
    for (let i = 0; i < count; i++) {
      const r = Math.sqrt(rand()) * 72;
      const a = rand() * Math.PI * 2;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      pos.set([x, this.heightAt(x, z) + 0.3 + rand() * 3.4, z], i * 3);
      seed[i] = rand();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    this.fireflies = new THREE.Points(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: this.uniforms.uTime, uLime: { value: LIME }, uOrange: { value: ORANGE }, uPix: { value: this.renderer.getPixelRatio() } },
      vertexShader: `attribute float aSeed; uniform float uTime; uniform float uPix; varying float vSeed; varying float vBlink; varying float vFar;
        void main(){ vec3 p = position;
          p.x += sin(uTime * 0.3 + aSeed * 40.0) * 0.6; p.z += cos(uTime * 0.25 + aSeed * 30.0) * 0.6;
          p.y += sin(uTime * 0.6 + aSeed * 20.0) * 0.35;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vSeed = aSeed; vBlink = 0.4 + 0.6 * pow(0.5 + 0.5 * sin(uTime * (1.0 + aSeed * 2.0) + aSeed * 60.0), 3.0);
          vFar = exp(-(-mv.z) * 0.012);
          gl_PointSize = (6.0 + aSeed * 10.0) * uPix * vBlink / -mv.z * 12.0;
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uLime; uniform vec3 uOrange; varying float vSeed; varying float vBlink; varying float vFar;
        void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.05, d);
          vec3 c = mix(uLime, uOrange, step(0.82, vSeed));
          gl_FragColor = vec4(c * 1.8, a * vBlink * 0.9 * (0.25 + 0.75 * vFar)); }`,
    }));
    this.fireflies.frustumCulled = false;
    this.scene.add(this.fireflies);
  }

  /* ---------- cursor trail (lightweight fluid) ---------- */
  buildTrail() {
    const opts = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.trailA = new THREE.WebGLRenderTarget(256, 256, opts);
    this.trailB = new THREE.WebGLRenderTarget(256, 256, opts);
    this.trailMat = new THREE.ShaderMaterial({
      uniforms: { uPrev: { value: null }, uMouse: { value: new THREE.Vector2(0.5, 0.5) }, uVel: { value: new THREE.Vector2() }, uAspect: { value: 1 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: `uniform sampler2D uPrev; uniform vec2 uMouse; uniform vec2 uVel; uniform float uAspect; varying vec2 vUv;
        void main(){
          vec4 prev = texture2D(uPrev, vUv - texture2D(uPrev, vUv).xy * 0.006);
          vec2 d = vUv - uMouse; d.x *= uAspect;
          float splat = exp(-dot(d, d) * 900.0);
          vec2 vel = prev.xy * 0.965 + uVel * splat * 6.0;
          float ink = prev.z * 0.955 + splat * length(uVel) * 30.0;
          gl_FragColor = vec4(vel, min(ink, 1.0), 1.0);
        }`,
    });
    this.trailScene = new THREE.Scene();
    this.trailCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.trailScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.trailMat));
  }

  buildPost() {
    // the scene renders into its own target that keeps depth, so the haze pass
    // knows how far away every pixel is; the haze then writes into the composer
    this.sceneRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(1, 1) });
    this.composer = new EffectComposer(this.renderer);
    this.hazePass = new HazePass(this.mobile ? 9 : 16, this.sceneRT, this.scene, this.camera);
    this.hazePass.uniforms.uTime = this.uniforms.uTime;
    this.composer.addPass(this.hazePass);
    this.waterMat.uniforms.uDepth.value = this.sceneRT.depthTexture;
    this.birdMat.uniforms.uDepth.value = this.sceneRT.depthTexture;
    this.composer.addPass(new WaterPass(this.waterScene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.75, 0.65, 0.86);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.finalPass = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uTrail: { value: null }, uTime: this.uniforms.uTime, uIntro: this.uniforms.uIntro, uDive: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform sampler2D tDiffuse; uniform sampler2D uTrail; uniform float uTime; uniform float uIntro; uniform float uDive; varying vec2 vUv;
        float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uTime) * 43758.5453); }
        void main(){
          vec4 tr = texture2D(uTrail, vUv);
          vec2 c = vUv - 0.5;
          vec2 uv = vUv - tr.xy * 0.045 - c * uDive * 0.12;   // zoom-blur pull while diving in
          float ca = 0.0016 + tr.z * 0.006 + uDive * 0.012;
          vec3 col = vec3(texture2D(tDiffuse, uv + vec2(ca, 0.0)).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - vec2(ca, 0.0)).b);
          col += vec3(0.48, 0.83, 0.0) * tr.z * 0.18;
          float vig = smoothstep(1.05, 0.28, length(c * vec2(1.15, 1.0)));
          col *= mix(0.45, 1.0, vig);
          col += (rnd(vUv * 900.0) - 0.5) * 0.05;
          col *= uIntro;
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    // ShaderPass clones its uniforms: re-link the shared ones
    this.finalPass.uniforms.uTime = this.uniforms.uTime;
    this.finalPass.uniforms.uIntro = this.uniforms.uIntro;
    this.composer.addPass(this.finalPass);
  }

  /* ---------- interaction ---------- */
  bindEvents() {
    const el = this.renderer.domElement;
    let dragging = false, last = null;
    this.velPan = new THREE.Vector2();
    const ndc = (e) => {
      const r = el.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1, (e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height];
    };
    const activate = (idx) => {
      if (idx === this.portals.length) this.onLandmarkClick();
      else if (idx >= 0) this.onPortalClick(idx);
    };
    this._onMove = (e) => {
      const [x, y, u, v] = ndc(e);
      this.mouseVel.set(u - this.mouseUv.x, v - this.mouseUv.y);
      this.mouse.set(x, y);
      this.mouseUv.set(u, v);
      if (dragging && last) {
        const dx = e.clientX - last[0], dy = e.clientY - last[1];
        this.velPan.set(dx, dy);
        this.pan(dx, dy);
        last = [e.clientX, e.clientY];
        this.moved = (this.moved || 0) + Math.abs(dx) + Math.abs(dy);
      }
    };
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return; // touch scrolls the page; drag is desktop-only
      dragging = true; this.moved = 0; last = [e.clientX, e.clientY];
      this.el.classList.add('is-dragging');
      el.setPointerCapture(e.pointerId);
      this.focusIdx = -1;
      this.onDragStart && this.onDragStart();
    });
    const end = () => {
      if (!dragging) return;
      dragging = false; last = null;
      this.el.classList.remove('is-dragging');
      if (this.moved < 6) activate(this.hovered);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    // touch: a tap raycasts at the tap point
    let tapStart = null;
    el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') tapStart = [e.clientX, e.clientY]; });
    el.addEventListener('pointerup', (e) => {
      if (e.pointerType !== 'touch' || !tapStart) return;
      const moved = Math.abs(e.clientX - tapStart[0]) + Math.abs(e.clientY - tapStart[1]);
      tapStart = null;
      if (moved > 10) return;
      const [x, y] = ndc(e);
      this.raycaster.setFromCamera(new THREE.Vector2(x, y), this.camera);
      const hit = this.raycaster.intersectObjects(this.hitTargets, false)[0];
      if (hit) activate(hit.object.userData.index);
    });
    window.addEventListener('pointermove', this._onMove, { passive: true });
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
  }

  pan(dx, dy) {
    const s = 0.06;
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, Math.sin(this.yaw));
    this.targetGoal.addScaledVector(right, -dx * s).addScaledVector(fwd, dy * s);
    const r = Math.hypot(this.targetGoal.x, this.targetGoal.z);
    if (r > 62) { this.targetGoal.x *= 62 / r; this.targetGoal.z *= 62 / r; }
  }

  /** Highlight a place from outside (the map list) and glide the camera to it. */
  focus(i) {
    this.focusIdx = i;
    if (i >= 0 && this.portals[i]) {
      const pos = this.portals[i].group.position;
      const side = this.el.clientWidth > 900 ? -10 : 0; // the index drawer is on the right: keep the place to its left
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, Math.sin(this.yaw));
      this.targetGoal.set(pos.x, 0, pos.z + 3).addScaledVector(right, -side);
    }
  }

  /** Fly down into a place; `onEnter` fires part-way, so the page wipe overlaps the flight. */
  dive(i, onEnter) {
    if (this.diving || !this.portals[i]) { onEnter && onEnter(); return; }
    this.focusIdx = i;
    const pos = this.portals[i].group.position;
    this.targetGoal.set(pos.x, 0, pos.z);
    this.diving = { i, t0: this.clock.getElapsedTime(), onEnter, fired: false };
  }

  /** 0 shows the whole world from high above; 1 is flown in close. */
  setZoom(z) { this.zoom = Math.min(1, Math.max(0, z)); }

  /** Back from a page via the browser's back button: undo the dive. */
  resetDive() {
    this.diving = null;
    this.focusIdx = -1;
    this.finalPass.uniforms.uDive.value = 0;
  }

  start(quick = false) {
    this.started = true;
    this.introLen = quick ? 2.2 : 4.4;
    this.introStart = this.clock.getElapsedTime();
  }

  resize() {
    const w = this.el.clientWidth || window.innerWidth;
    const h = this.el.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    const pr = this.renderer.getPixelRatio();
    this.sceneRT.setSize(Math.floor(w * pr), Math.floor(h * pr));
    this.camera.aspect = w / h;
    this.camera.fov = w < 700 ? 54 : 40;
    this.camera.updateProjectionMatrix();
    this.fit = null; // re-framed for the new size on the next frame
    this.trailMat.uniforms.uAspect.value = w / h;
    if (this.smokeMat) this.smokeMat.uniforms.uViewH.value = h * this.renderer.getPixelRatio();
  }

  /**
   * Frame the overview for this screen: find the camera distance, angle and aim that show the
   * whole world (its outer rim, every place-light and the rising sign) as large as possible,
   * keeping the lights clear of the header and the headline (the safe area from the page).
   */
  fitOverview() {
    const cam = this.camera.clone();
    const tx = this.target.x, tz = this.target.z;
    const ty = Math.max(0, this.heightAt(tx, tz)) * 0.7;
    const safe = this.safeArea ? this.safeArea() : { top: 0.1, bottom: 0.7 };
    const ndc = (f) => 1 - 2 * f;
    const topN = ndc(Math.max(0.04, safe.top)), lightBotN = ndc(Math.min(0.96, safe.bottom));
    // the rim of the world, the lights (and the air just above them) and the risen sign
    const rim = [], lights = [], sign = [];
    for (let i = 0; i < 40; i++) {
      // the rim peaks just inside the edge, and the cliff below the edge as it fades into the mist
      const a = (i / 40) * Math.PI * 2, r = SIZE * (ISLAND - 0.012), r2 = SIZE * (ISLAND + 0.01);
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      rim.push(new THREE.Vector3(x, Math.max(0, this.heightAt(x, z)) + 4, z), new THREE.Vector3(Math.sin(a) * r2, -12, Math.cos(a) * r2));
    }
    [...this.portals, this.landmark].filter(Boolean).forEach((p) => {
      const q = p.group.position;
      lights.push(new THREE.Vector3(q.x, q.y + 1, q.z), new THREE.Vector3(q.x, q.y + 5, q.z));
    });
    if (this.mark) {
      const ms = this.markSize, top = 12 + (this.markBase - 0.5) * ms + ms * 0.5, hw = ms * this.markAspect * 0.5;
      sign.push(new THREE.Vector3(this.markHome.x - hw, top, this.markHome.z), new THREE.Vector3(this.markHome.x + hw, top, this.markHome.z));
    }
    const v = new THREE.Vector3();
    const fits = (d, ratio, lz) => {
      for (const yaw of [-0.22, 0, 0.22]) {
        const cx = tx - Math.sin(yaw) * d, cz = tz + Math.cos(yaw) * d;
        const height = Math.max(d * ratio + ty, this.heightAt(cx, cz) + 5) - ty;
        cam.position.set(cx, ty + height, cz);
        cam.lookAt(tx, ty + 0.5, tz - 2 - lz);
        cam.updateMatrixWorld();
        for (const p of rim) { v.copy(p).project(cam); if (Math.abs(v.x) > (this.mobile ? 0.9 : 0.93) || v.y < -1 || v.y > topN) return false; }
        for (const p of lights) { v.copy(p).project(cam); if (Math.abs(v.x) > 0.9 || v.y < lightBotN || v.y > topN - 0.04) return false; }
        for (const p of sign) { v.copy(p).project(cam); if (Math.abs(v.x) > 0.99 || v.y > topN + 0.06) return false; }
      }
      return true;
    };
    const base = this.mobile ? 0.68 : 0.64;
    let best = null;
    for (const ratio of [base, 0.74, 0.86, 1.0]) {
      for (let lz = -40; lz <= 40; lz += 4) {
        let lo = 40, hi = 700;
        if (!fits(hi, ratio, lz)) continue;
        for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (fits(m, ratio, lz)) hi = m; else lo = m; }
        const score = hi * (1 + 0.6 * Math.abs(ratio - base)); // prefer the usual angle unless another frames much tighter
        if (!best || score < best.score) best = { score, d: hi, h: hi * ratio, lz };
      }
    }
    this.fit = best || { d: this.mobile ? 190 : 132, h: this.mobile ? 130 : 84, lz: this.mobile ? 0 : 20 };
  }

  setVisible(v) { this.visible = v; }

  placeLabel(item, top, near, w, h) {
    const lbl = item.label;
    if (!lbl) return;
    const v = item.group.position.clone();
    v.y += top;
    v.project(this.camera);
    const onScreen = v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15;
    lbl.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px)`; // the tag hangs above this point on a thin line
    lbl.classList.toggle('is-hidden', !onScreen);
    lbl.classList.toggle('is-on', item.power > 0.3 || near);
    lbl.classList.toggle('is-far', item.dist > 70);
    // distance from where you stand, in "metres" (1 unit = 10 m)
    const m = Math.round(item.dist * 10 / 10) * 10;
    if (m !== item.shown) {
      item.shown = m;
      const el = lbl.querySelector('.portal-label__dist');
      if (el) el.textContent = m < 60 ? 'here' : `${m} m`;
    }
  }

  update() {
    const t = this.clock.getElapsedTime();
    const dt = Math.min(Math.max(t - (this._lastT ?? t), 0.001), 0.05);
    this._lastT = t;
    this.uniforms.uTime.value = t;

    // intro: fade in and descend from high above
    let k = 0;
    if (this.started) k = Math.min(1, (t - this.introStart) / this.introLen);
    const ease = 1 - Math.pow(1 - k, 4);
    this.uniforms.uIntro.value = Math.min(1, ease * 1.4);

    // dive into a place
    let dive = 0;
    if (this.diving) {
      const dk = Math.min(1, (t - this.diving.t0) / 1.5);
      dive = dk * dk * (3 - 2 * dk);
      if (!this.diving.fired && dk > 0.42) { this.diving.fired = true; this.diving.onEnter && this.diving.onEnter(); }
    }
    this.finalPass.uniforms.uDive.value = dive;

    // inertia
    if (!this.el.classList.contains('is-dragging')) {
      this.velPan.multiplyScalar(0.92);
      if (this.velPan.lengthSq() > 0.01) this.pan(this.velPan.x * 0.5, this.velPan.y * 0.5);
    }
    this.target.lerp(this.targetGoal, this.diving ? 0.09 : 0.05);
    const ground = Math.max(0, this.heightAt(this.target.x, this.target.z));
    this.target.y += (ground * 0.7 - this.target.y) * 0.05;
    if (!this.diving) this.yaw += ((this.mouse.x * -0.1) + Math.sin(t * 0.05) * 0.16 - this.yaw) * 0.02;

    const mob = this.el.clientWidth < 700;
    // scroll zoom: from an overview of the whole world down to a closer flight
    this.zoomS += (this.zoom - this.zoomS) * 0.08;
    const z = this.zoomS * this.zoomS * (3 - 2 * this.zoomS);
    const lerp = (a, b) => a + (b - a) * z;
    const shrink = 1 - dive * 0.9;
    // z = 0: an angled view over the whole world; scrolling flies you down into it
    if (!this.fit) this.fitOverview();
    const F = this.fit;
    const dist = (lerp(F.d, mob ? 84 : 60) + (1 - ease) * 60) * shrink;
    let height = (lerp(F.h, mob ? 62 : 34) + (1 - ease) * 90 + this.mouse.y * -2) * (1 - dive * 0.93);
    // the haze pass carries the atmosphere; keep only a light distance fade here
    this.terrainMat.uniforms.uFogD.value = 0.0042;
    this.scene.fog.density = 0.0048;
    // portals read larger from far away
    const big = 1 + (1 - z) * 0.6 * (1 - dive);
    const cx = this.target.x - Math.sin(this.yaw) * dist;
    const cz = this.target.z + Math.cos(this.yaw) * dist;
    height = Math.max(height + this.target.y, this.heightAt(cx, cz) + 5) - this.target.y;
    this.camera.position.set(cx, this.target.y + height, cz);
    // on wide screens the overview tilts up a little, so there is sky over the far ridge for the mark
    const tilt = F.lz * (1 - z) * (1 - dive);
    this.camera.lookAt(this.target.x, this.target.y + 0.5 + dive * 1.5, this.target.z - 2 * shrink - tilt);

    // the glowing mark rises from behind the far mountains once the world opens
    if (this.mark) {
      const rk = this.started ? Math.min(1, Math.max(0, (t - this.introStart - this.introLen * 0.35) / (this.introLen * 0.9 + 1.2))) : 0;
      const re = 1 - Math.pow(1 - rk, 3);
      this.markMat.uniforms.uReveal.value = re;
      const ms = this.markSize;
            // from fully hidden to the letters' baseline sitting on the ridge (the ligature's tail dips behind it)
      const from = 2 - ms * 0.5, to = 12 + (this.markBase - 0.5) * ms;
      this.mark.position.set(this.markHome.x, from + (to - from) * re + Math.sin(t * 0.5) * 0.4, this.markHome.z);
      this.mark.rotation.y = Math.atan2(this.camera.position.x - this.mark.position.x, this.camera.position.z - this.mark.position.z);
    }

    // signals travelling the ligature and the path
    this.signals.forEach((s) => {
      const pos = s.geometry.attributes.position, offs = s.geometry.attributes.aOffset;
      const { curve, speed } = s.userData;
      for (let i = 0; i < pos.count; i++) {
        const p = curve.getPointAt((offs.array[i] + t * speed) % 1);
        pos.setXYZ(i, p.x, p.y + Math.sin(t * 2 + i) * 0.05, p.z);
      }
      pos.needsUpdate = true;
    });

    // hover
    this.raycaster.setFromCamera(this.mouse, this.camera);
    const hit = this.diving ? null : this.raycaster.intersectObjects(this.hitTargets, false)[0];
    const idx = hit ? hit.object.userData.index : -1;
    if (idx !== this.hovered) {
      this.hovered = idx;
      this.renderer.domElement.style.cursor = idx >= 0 ? 'pointer' : '';
      this.onPortalHover(idx < this.portals.length ? idx : -1);
    }

    const w = this.el.clientWidth, h = this.el.clientHeight;
    const pow = this.terrainMat.uniforms.uPoolPow.value;
    this.portals.forEach((p, i) => {
      const goal = i === this.hovered || i === this.focusIdx ? 1 : 0;
      p.power += (goal - p.power) * 0.1;
      pow[i] = p.power;
      const bob = Math.sin(t * 1.6 + p.phase) * 0.08;
      p.core.position.y = 0.55 + bob + p.power * 0.35;
      p.core.scale.setScalar(1 + p.power * 0.8 + Math.sin(t * 3 + p.phase) * 0.06);
      p.core.rotation.y = t + p.phase;
      p.halo.scale.setScalar(1 + p.power * 0.9 + ((t * 0.6 + p.phase) % 1) * 0.25);
      p.halo.material.opacity = 0.5 + p.power * 0.5;
      this.smokePow[i] = p.power;
      p.inner.scale.setScalar(2.1 * big);
      p.dist = Math.hypot(p.group.position.x - this.target.x, p.group.position.z - this.target.z);
      this.placeLabel(p, 1.6 * big, false, w, h);
    });

    const L = this.landmark;
    const lGoal = this.hovered === this.portals.length ? 1 : 0;
    L.power += (lGoal - L.power) * 0.1;
    if (this.portals.length < MAX_POOLS) pow[this.portals.length] = 0.25 + L.power;
    L.orb.position.y = 10.2 + Math.sin(t * 1.1) * 0.25;
    L.orb.scale.setScalar(1 + L.power * 0.35 + Math.sin(t * 2.2) * 0.04);
    L.halo.position.y = L.orb.position.y;
    L.halo.rotation.set(Math.PI / 2 + Math.sin(t * 0.5) * 0.3, t * 0.4, 0);
    L.halo.scale.setScalar(1 + L.power * 0.5);
    this.smokePow[this.portals.length] = L.power;
    L.dist = Math.hypot(L.group.position.x - this.target.x, L.group.position.z - this.target.z);
    this.placeLabel(L, 11.4, false, w, h);

    // mist drifts slowly
    this.mist.forEach((s) => {
      const d = s.userData;
      s.position.x = d.x + Math.sin(t * 0.03 + d.seed) * 4;
      s.position.z = d.z + Math.cos(t * 0.025 + d.seed) * 3;
    });

    // trail sim
    this.trailMat.uniforms.uPrev.value = this.trailA.texture;
    this.trailMat.uniforms.uMouse.value.copy(this.mouseUv);
    this.trailMat.uniforms.uVel.value.copy(this.mouseVel);
    this.mouseVel.multiplyScalar(0.5);
    this.renderer.setRenderTarget(this.trailB);
    this.renderer.render(this.trailScene, this.trailCam);
    this.renderer.setRenderTarget(null);
    [this.trailA, this.trailB] = [this.trailB, this.trailA];
    this.finalPass.uniforms.uTrail.value = this.trailA.texture;

    this.sky.position.copy(this.camera.position);
    this.camera.updateMatrixWorld();
    const hu = this.hazePass.uniforms;
    hu.uProjInv.value.copy(this.camera.projectionMatrixInverse);
    hu.uCamWorld.value.copy(this.camera.matrixWorld);
    hu.uCamPos.value.copy(this.camera.position);
    this.waterMat.uniforms.uRes.value.set(this.sceneRT.width, this.sceneRT.height);
    this.birdMat.uniforms.uRes.value.copy(this.waterMat.uniforms.uRes.value);
    this.composer.render(dt);
  }
}
