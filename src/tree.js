import * as THREE from 'three';
import { mulberry32, gaussFn, rgbArr, smoothstep, elasticOut, radialTexture, flareTexture } from './util.js';

const TAU = Math.PI * 2;

export const TREE_DEFAULTS = {
  seed: 1225,
  height: 4.35,
  radius: 1.66,
  turns: 6.2,
  flare: 0.44,
  ribbons: [
    { phase: 0, count: 8600, gain: 1.0, glow: 0x5b9bff, core: 0xd8ecff },
    { phase: Math.PI, count: 3400, gain: 0.45, glow: 0x86b4ff, core: 0xe6f2ff },
  ],
  dust: 9600,
  dustColor: 0xd6e8ff,
  sparkles: 220,
  sparkleColor: 0xf6faff,
  floaters: 380,
  floaterColor: 0xc6e0ff,
  vortexCount: 3200,
  vortexColor: 0x8fc4ff,
  wireColor: 0xeaf6ff,
  hazeColor: 0x5f8fe6,
  haloColor: 0x9cc4ff,
  starColor: 0xffffff,
  accent: 0x8fc0ff,
};

const VERT = /* glsl */ `
uniform float uTime, uGrow, uLag, uFlash, uProj, uScatter;
attribute vec3 aColor;
attribute vec3 aScatter;
attribute vec4 aData; // birth, size, seed, type (0 dust/vortex, 1 ribbon, 2 sparkle/bokeh, 3 floater)
varying vec3 vColor;
varying float vAlpha;
varying float vType;
void main() {
  float birth = aData.x, size = aData.y, seed = aData.z, type = aData.w;
  vec3 p = position;
  float k;
  if (type > 2.5) {
    float rr = length(p.xz);
    float ang = atan(p.z, p.x) + uTime * (0.08 + 0.12 * fract(seed * 7.31));
    float yy = mod(p.y + uTime * (0.1 + 0.12 * fract(seed * 3.7)), 5.6);
    float wob = 1.0 + 0.08 * sin(uTime * 0.7 + seed * 30.0);
    p = vec3(cos(ang) * rr * wob, yy, sin(ang) * rr * wob);
    k = smoothstep(birth, birth + 0.25, uGrow) * smoothstep(0.0, 0.5, yy) * (1.0 - smoothstep(4.4, 5.6, yy));
  } else {
    float win = max(uGrow - uLag, 0.006);
    k = birth > uGrow ? 0.0 : clamp((uGrow - birth) / win, 0.0, 1.0);
  }
  if (k <= 0.0) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vAlpha = 0.0; vColor = vec3(0.0); vType = 0.0;
    return;
  }
  float e = 1.0 - pow(1.0 - k, 3.0);
  if (type < 2.5) {
    float a = (1.0 - e) * 1.5;
    float s = sin(a), c = cos(a);
    p.xz = mat2(c, s, -s, c) * p.xz * (1.0 + (1.0 - e) * 0.45);
    p.y += (1.0 - e) * 0.2;
  }
  p += 0.012 * vec3(sin(uTime * 1.3 + seed * 40.0), sin(uTime * 1.7 + seed * 23.0), cos(uTime * 1.1 + seed * 31.0));

  // P3 粒子炸开散成漫天星河（uScatter: 0 聚成圣诞树 -> 1 炸裂散开成星海）
  if (uScatter > 0.001) {
    float sc = smoothstep(0.0, 1.0, uScatter);
    float swirl = sc * (2.6 + seed * 2.2) + sc * uTime * (0.12 + 0.16 * fract(seed * 9.7));
    float cs = cos(swirl), sn = sin(swirl);
    vec3 target = aScatter;
    target.xz = mat2(cs, -sn, sn, cs) * target.xz;
    target.y += sin(uTime * 0.8 + seed * 25.0) * 0.24 * sc;
    // 中间段带一点爆发扩张感
    float burstArc = sin(sc * 3.14159) * (0.55 + seed * 0.65);
    vec3 outDir = normalize(target + vec3(0.001));
    p = mix(p, target, sc) + outDir * burstArc;
  }

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;

  float tw;
  if (type > 1.5 && type < 2.5) {
    tw = 0.28 + 0.72 * pow(0.5 + 0.5 * sin(uTime * (0.9 + 2.4 * fract(seed * 5.3)) + seed * 20.0), 3.2);
  } else {
    tw = 0.72 + 0.28 * sin(uTime * (1.5 + 3.0 * fract(seed * 3.1)) + seed * 50.0);
  }
  float flash = type < 2.5 ? pow(1.0 - k, 1.5) * uFlash : 0.0;
  float scatterBoost = 1.0 + uScatter * (type > 1.5 ? 0.85 : 0.45);
  vAlpha = (type > 2.5 ? k : smoothstep(0.0, 0.3, k)) * tw * (1.0 + flash * 1.4) * (1.0 + uScatter * 0.22);
  vColor = mix(aColor, vec3(1.0), flash * 0.55);
  vType = type;
  gl_PointSize = size * (1.0 + flash * 0.5) * scatterBoost * uProj / max(0.8, -mv.z);
}`;

const FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying float vType;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d2 = dot(c, c) * 4.0;
  float a;
  if (vType > 1.5 && vType < 2.5) {
    vec2 q = abs(c) * 2.0;
    float spikes = exp(-q.x * 20.0) * exp(-q.y * 3.0) + exp(-q.y * 20.0) * exp(-q.x * 3.0);
    a = spikes * 0.85 + exp(-d2 * 14.0) + exp(-d2 * 3.2) * 0.24;
  } else {
    a = exp(-d2 * 4.6);
  }
  a *= vAlpha;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vColor * a, 1.0);
}`;

const WIRE_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const WIRE_FRAG = /* glsl */ `
uniform float uGrow, uTime, uScatter;
uniform vec3 uColor;
varying vec2 vUv;
void main() {
  if (vUv.x > uGrow) discard;
  float headGlow = exp(-max(0.0, uGrow - vUv.x) * 26.0);
  float pulse = 0.72 + 0.28 * sin(vUv.x * 38.0 - uTime * 3.2);
  float edge = smoothstep(0.0, 0.03, vUv.x) * (1.0 - smoothstep(0.97, 1.0, vUv.x));
  float fadeScatter = clamp(1.0 - uScatter * 2.4, 0.0, 1.0);
  float a = (0.62 * pulse + headGlow * 1.15) * edge * fadeScatter;
  if (a < 0.01) discard;
  vec3 col = mix(uColor, vec3(1.0), 0.45 + headGlow * 0.55);
  gl_FragColor = vec4(col * a, 1.0);
}`;

export class LightTree {
  constructor(uProj, params = {}) {
    this.p = { ...TREE_DEFAULTS, ...params };
    this.group = new THREE.Group();
    this.grow = 0;
    this.target = 0;
    this.dGrow = 0;
    this.hand = 1;
    this.spinBoost = 0;
    this.starOn = false;
    this.starT = 0;
    this.onComplete = null;
    this.lag = 0;
    this.scatter = 0;
    this.scatterTarget = 0;
    this.uniforms = {
      uTime: { value: 0 },
      uGrow: { value: 0 },
      uLag: { value: 0 },
      uFlash: { value: 0 },
      uScatter: { value: 0 },
      uProj,
    };
    this._tables();
    this._points();
    this._spiralWire();
    this._groundRipples();
    this._sprites();
  }

  ribbonR(s) {
    const p = this.p;
    const f = 1 + p.flare * Math.pow(Math.max(0, 1 - s / 0.17), 2);
    return p.radius * (1 - s) * f + 0.02;
  }

  ribbonAt(s, phase, out) {
    const p = this.p;
    const r = this.ribbonR(s);
    const th = phase - p.turns * TAU * s;
    out.x = r * Math.cos(th);
    out.y = p.height * s;
    out.z = r * Math.sin(th);
    return out;
  }

  _tables() {
    const N = 2048;
    this.N = N;
    const L = new Float32Array(N + 1);
    const a = { x: 0, y: 0, z: 0 }, b = { x: 0, y: 0, z: 0 };
    this.ribbonAt(0, 0, a);
    for (let i = 1; i <= N; i++) {
      this.ribbonAt(i / N, 0, b);
      L[i] = L[i - 1] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      a.x = b.x; a.y = b.y; a.z = b.z;
    }
    const tot = L[N];
    this.Lnorm = L.map((x) => x / tot);
    this.G = new Float32Array(N + 1);
    for (let i = 0; i <= N; i++) this.G[i] = 0.55 * this.Lnorm[i] + 0.45 * (i / N);
  }

  progressOf(s) {
    const f = Math.min(1, Math.max(0, s)) * this.N;
    const i = Math.min(this.N - 1, f | 0);
    const u = f - i;
    return this.G[i] * (1 - u) + this.G[i + 1] * u;
  }

  _invert(arr, v) {
    if (v <= 0) return 0;
    if (v >= 1) return 1;
    let lo = 0, hi = this.N;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (arr[mid] <= v) lo = mid; else hi = mid;
    }
    const u = (v - arr[lo]) / Math.max(1e-9, arr[hi] - arr[lo]);
    return (lo + u) / this.N;
  }

  sOfProgress(g) { return this._invert(this.G, g); }
  sOfLength(u) { return this._invert(this.Lnorm, u); }

  _points() {
    const p = this.p;
    const rnd = mulberry32(p.seed);
    const gauss = gaussFn(rnd);
    const ornamentCount = 190;
    const vortexCount = p.vortexCount ?? 3200;
    const cap = p.ribbons.reduce((s, r) => s + r.count, 0)
      + p.dust + p.sparkles + 40 + p.floaters + vortexCount + ornamentCount;

    const pos = new Float32Array(cap * 3);
    const col = new Float32Array(cap * 3);
    const sca = new Float32Array(cap * 3);
    const dat = new Float32Array(cap * 4);
    let n = 0;

    const push = (x, y, z, birth, size, type, c, gain) => {
      pos[n * 3] = x; pos[n * 3 + 1] = y; pos[n * 3 + 2] = z;
      col[n * 3] = c[0] * gain; col[n * 3 + 1] = c[1] * gain; col[n * 3 + 2] = c[2] * gain;
      dat[n * 4] = birth; dat[n * 4 + 1] = size; dat[n * 4 + 2] = rnd(); dat[n * 4 + 3] = type;

      // 生成 P3 风格的 3D 银河炸开坐标（满屏旋转星云分布，有近有远有光晕层次）
      const theta = rnd() * TAU;
      const phi = Math.acos(2 * rnd() - 1);
      const rad = 1.6 + Math.pow(rnd(), 0.58) * 7.8;
      const sx = Math.sin(phi) * Math.cos(theta) * rad * 1.28;
      const sy = 2.4 + Math.cos(phi) * rad * 0.62;
      const sz = Math.sin(phi) * Math.sin(theta) * rad * 0.92;
      sca[n * 3] = sx; sca[n * 3 + 1] = sy; sca[n * 3 + 2] = sz;
      n++;
    };

    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const white = [1, 1, 1];
    const tmp = { x: 0, y: 0, z: 0 };

    // 1. 主螺旋星光带
    for (const R of p.ribbons) {
      const cGlow = rgbArr(R.glow), cCore = rgbArr(R.core);
      for (let k = 0; k < R.count; k++) {
        const s = this.sOfLength(rnd());
        this.ribbonAt(s, R.phase, tmp);
        const th = R.phase - p.turns * TAU * s;
        const rx = Math.cos(th), rz = Math.sin(th);
        const kind = rnd();
        let dr, dy, size, c, gain;
        let birth = this.progressOf(s);
        if (kind < 0.5) {
          dr = gauss() * 0.02; dy = gauss() * 0.025;
          size = 0.045 + rnd() * 0.035; c = mix(cGlow, cCore, 0.72); gain = 0.62 * R.gain;
        } else if (kind < 0.78) {
          dr = gauss() * 0.07; dy = gauss() * 0.06;
          size = 0.11 + rnd() * 0.085; c = cGlow; gain = 0.25 * R.gain;
        } else {
          dr = gauss() * 0.05 - 0.015; dy = -Math.pow(rnd(), 1.7) * 0.44 - 0.02;
          size = 0.024 + rnd() * 0.036; c = mix(cGlow, white, 0.48); gain = 0.5 * R.gain;
          birth += 0.012 + rnd() * 0.02;
        }
        push(tmp.x + rx * dr, Math.max(0.02, tmp.y + dy), tmp.z + rz * dr, birth, size, 1, c, gain);
      }
    }

    // 2. P1 风格分层松枝粒子轮廓（能清晰看出层层松树枝叶的星尘质感）
    const cDust = rgbArr(p.dustColor);
    const cAccent = rgbArr(p.accent);
    for (let k = 0; k < p.dust; k++) {
      let s = 0, th = 0;
      for (let tries = 0; tries < 5; tries++) {
        s = 1 - Math.sqrt(1 - rnd() * 0.988);
        th = rnd() * TAU;
        const near = 0.5 + 0.5 * Math.cos(th + p.turns * TAU * s);
        if (rnd() < 0.42 + 0.58 * near * near) break;
      }
      // 分层松枝波浪轮廓（8 层松枝）
      const tierPhase = (s * 8.0) % 1;
      const tierFlare = 0.88 + 0.24 * Math.pow(1 - tierPhase, 1.45);
      const boughLobe = 0.92 + 0.12 * Math.sin(th * 7.0 + Math.floor(s * 8.0) * 1.3);
      const rr = p.radius * (1 - s) * tierFlare * boughLobe * (0.28 + 0.72 * Math.pow(rnd(), 0.42));
      const y = Math.max(0.03, p.height * s - (1 - tierPhase) * 0.05 + gauss() * 0.022);
      const colMix = rnd() < 0.25 ? mix(cDust, cAccent, 0.55) : cDust;
      push(Math.cos(th) * rr, y, Math.sin(th) * rr, this.progressOf(s) + 0.015 + rnd() * 0.03, 0.022 + rnd() * 0.036, 0, colMix, 0.24 + rnd() * 0.36);
    }

    // 3. P1 + P2 树底流光漩涡星环（地面旋转星尘盘）
    const cVortex = rgbArr(p.vortexColor ?? p.accent);
    for (let k = 0; k < vortexCount; k++) {
      const arm = k % 3;
      const u = Math.pow(rnd(), 0.62);
      const r = 0.9 + u * 3.35;
      const ang = arm * (TAU / 3) + u * 5.2 + gauss() * 0.32;
      const y = 0.02 + Math.exp(-r * 0.55) * 0.14 + rnd() * 0.05;
      const c = rnd() < 0.32 ? mix(cVortex, white, 0.55) : cVortex;
      push(
        Math.cos(ang) * r,
        y,
        Math.sin(ang) * r,
        0.02 + u * 0.32,
        0.026 + rnd() * 0.042,
        0,
        c,
        (0.28 + rnd() * 0.36) * (1 - u * 0.45),
      );
    }

    // 4. P3 彩色光斑彩球粒子（在树上是点点彩灯，炸开后成为漫天五彩星海光斑）
    const bokehPalette = [
      rgbArr(0xffd27a),
      rgbArr(0xff96c0),
      rgbArr(0x88dcff),
      rgbArr(0xffffff),
      rgbArr(0xc4a2ff),
    ];
    for (let k = 0; k < ornamentCount; k++) {
      const s = 0.05 + Math.pow(rnd(), 0.85) * 0.88;
      const th = rnd() * TAU;
      const rr = p.radius * (1 - s) * (0.86 + rnd() * 0.24);
      const bc = bokehPalette[k % bokehPalette.length];
      push(Math.cos(th) * rr, p.height * s, Math.sin(th) * rr, this.progressOf(s) + 0.02, 0.11 + rnd() * 0.14, 2, bc, 0.85);
    }

    // 5. 四角星芒闪烁粒子
    const cSp = rgbArr(p.sparkleColor);
    for (let k = 0; k < p.sparkles; k++) {
      const s = Math.pow(rnd(), 0.85) * 0.96;
      const th = rnd() * TAU;
      const rr = p.radius * (1 - s) * (0.82 + rnd() * 0.42);
      push(Math.cos(th) * rr, p.height * s, Math.sin(th) * rr, this.progressOf(s) + 0.02, 0.09 + Math.pow(rnd(), 3) * 0.36, 2, cSp, 0.78 + rnd() * 0.22);
    }
    for (let k = 0; k < 40; k++) {
      const s = 0.72 + rnd() * 0.3;
      const th = rnd() * TAU;
      const rr = 0.2 + rnd() * 0.9;
      push(Math.cos(th) * rr, p.height * s + rnd() * 0.6, Math.sin(th) * rr, 0.9 + rnd() * 0.1, 0.06 + rnd() * 0.14, 2, cSp, 0.8);
    }

    // 6. 上升漂浮星尘
    const cFl = rgbArr(p.floaterColor);
    for (let k = 0; k < p.floaters; k++) {
      const th = rnd() * TAU;
      const rr = 0.5 + Math.pow(rnd(), 0.6) * 2.8;
      push(Math.cos(th) * rr, rnd() * 5.6, Math.sin(th) * rr, 0.1 + rnd() * 0.6, 0.025 + rnd() * 0.038, 3, cFl, 0.52);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, n * 3), 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col.subarray(0, n * 3), 3));
    geo.setAttribute('aScatter', new THREE.BufferAttribute(sca.subarray(0, n * 3), 3));
    geo.setAttribute('aData', new THREE.BufferAttribute(dat.subarray(0, n * 4), 4));
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
    this.group.add(this.points);
    this.count = n;
  }

  /** P1 标志性的锐利高亮螺旋流光丝带 */
  _spiralWire() {
    const pts = [];
    const segs = 260;
    const tmp = new THREE.Vector3();
    for (let i = 0; i <= segs; i++) {
      const s = i / segs;
      this.ribbonAt(s, 0, tmp);
      const out = 1.07 + 0.04 * (1 - s);
      pts.push(new THREE.Vector3(tmp.x * out, Math.max(0.05, tmp.y), tmp.z * out));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, 260, 0.014, 6, false);
    this.wireUniforms = {
      uGrow: this.uniforms.uGrow,
      uTime: this.uniforms.uTime,
      uScatter: this.uniforms.uScatter,
      uColor: { value: new THREE.Color(this.p.wireColor ?? this.p.accent) },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.wireUniforms,
      vertexShader: WIRE_VERT,
      fragmentShader: WIRE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.wire = new THREE.Mesh(geo, mat);
    this.wire.renderOrder = 5;
    this.group.add(this.wire);
  }

  /** P1 树底冰面/雪地同心发光波纹环 */
  _groundRipples() {
    this.ripples = [];
    const radii = [1.85, 2.55, 3.35];
    for (let i = 0; i < radii.length; i++) {
      const r = radii[i];
      const geo = new THREE.RingGeometry(r - 0.018, r + 0.018, 96);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color: this.p.wireColor ?? this.p.accent,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = 0.03 + i * 0.004;
      mesh.renderOrder = 2;
      this.group.add(mesh);
      this.ripples.push({ mesh, baseR: r, phase: i * 1.9 });
    }
  }

  _sprites() {
    const p = this.p;
    const glowTex = radialTexture(128, [
      [0, 'rgba(255,255,255,1)'], [0.18, 'rgba(210,230,255,0.55)'], [0.5, 'rgba(140,185,255,0.12)'], [1, 'rgba(0,0,0,0)'],
    ]);
    const hazeTex = radialTexture(256, [
      [0, 'rgba(255,255,255,0.9)'], [0.35, 'rgba(255,255,255,0.35)'], [0.7, 'rgba(255,255,255,0.08)'], [1, 'rgba(0,0,0,0)'],
    ]);
    const flare = flareTexture(512);
    const add = (map, color, opacity) => new THREE.SpriteMaterial({
      map, color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });

    this.haze = new THREE.Sprite(add(hazeTex, p.hazeColor, 0));
    this.haze.scale.set(5.4, 7.0, 1);
    this.haze.position.set(0, p.height * 0.42, 0);
    this.haze.renderOrder = 3;

    this.starHalo = new THREE.Sprite(add(glowTex, p.haloColor, 0));
    this.starHalo.position.set(0, p.height + 0.14, 0);
    this.star = new THREE.Sprite(add(flare, p.starColor, 1));
    this.star.position.copy(this.starHalo.position);
    this.star.scale.setScalar(0.001);
    this.star.renderOrder = 6;
    this.starHalo.renderOrder = 5;

    this.head = new THREE.Group();
    this.headGlow = new THREE.Sprite(add(glowTex, p.accent, 0.9));
    this.headGlow.scale.setScalar(0.6);
    this.headFlare = new THREE.Sprite(add(flare, 0xffffff, 0.9));
    this.headFlare.scale.setScalar(0.55);
    this.head.add(this.headGlow, this.headFlare);
    this.head.renderOrder = 6;

    this.group.add(this.haze, this.starHalo, this.star, this.head);
  }

  setScatter(v) {
    this.scatterTarget = Math.max(0, Math.min(1, v));
  }

  dispose() {
    this.group.removeFromParent();
    this.points.geometry.dispose();
    this.points.material.dispose();
    this.wire.geometry.dispose();
    this.wire.material.dispose();
    for (const r of this.ripples) {
      r.mesh.geometry.dispose();
      r.mesh.material.dispose();
    }
    for (const s of [this.haze, this.starHalo, this.star, this.headGlow, this.headFlare]) {
      s.material.map?.dispose();
      s.material.dispose();
    }
  }

  starWorld(out = new THREE.Vector3()) {
    return this.group.localToWorld(out.copy(this.star.position));
  }

  headWorld(out = new THREE.Vector3()) {
    return this.group.localToWorld(out.copy(this.head.position));
  }

  get glow() {
    return smoothstep(0, 1, this.grow) * (1 - this.scatter * 0.45);
  }

  addGrowth(dg, dir = 0) {
    if (dir && this.target < 0.015 && this.grow < 0.015) {
      this.hand = dir > 0 ? 1 : -1;
      this.group.scale.x = this.hand;
    }
    this.target = Math.min(1, this.target + dg);
  }

  addSpin(dAng) {
    this.spinBoost = Math.max(-3.5, Math.min(3.5, this.spinBoost + dAng * 0.9));
  }

  reset() {
    this.target = 0;
    this.scatterTarget = 0;
  }

  update(dt, t) {
    const prev = this.grow;
    const rate = this.target < this.grow ? 2.4 : 3.2;
    this.grow += (this.target - this.grow) * (1 - Math.exp(-rate * dt));
    if (Math.abs(this.target - this.grow) < 5e-4) this.grow = this.target;
    this.dGrow = this.grow - prev;
    this.lag += (this.grow - this.lag) * (1 - Math.exp(-dt * 6));
    if (this.lag > this.grow) this.lag = this.grow;

    // 粒子炸开/聚拢平滑过渡
    const scRate = this.scatterTarget > this.scatter ? 2.6 : 3.4;
    this.scatter += (this.scatterTarget - this.scatter) * (1 - Math.exp(-scRate * dt));
    if (Math.abs(this.scatterTarget - this.scatter) < 5e-4) this.scatter = this.scatterTarget;

    this.uniforms.uGrow.value = this.grow;
    this.uniforms.uLag.value = this.lag;
    this.uniforms.uFlash.value = Math.min(1, (this.grow - this.lag) / 0.025);
    this.uniforms.uScatter.value = this.scatter;
    this.uniforms.uTime.value = t;

    this.spinBoost *= Math.exp(-dt * 1.15);
    this.group.rotation.y += (0.15 * this.hand + this.spinBoost) * dt;

    // 地面同心光环轻柔呼吸扩散
    const ripVis = smoothstep(0.08, 0.55, this.grow) * Math.max(0, 1 - this.scatter * 2.0);
    for (let i = 0; i < this.ripples.length; i++) {
      const r = this.ripples[i];
      const wave = 1 + 0.035 * Math.sin(t * 1.1 + r.phase);
      r.mesh.scale.setScalar(wave);
      r.mesh.material.opacity = ripVis * (0.28 - i * 0.065) * (0.75 + 0.25 * Math.sin(t * 1.5 + r.phase));
    }

    // 笔尖光点
    const s = this.sOfProgress(Math.min(this.grow, 0.9999));
    this.ribbonAt(s, 0, this.head.position);
    this.head.position.y = Math.max(0.05, this.head.position.y);
    const drawing = this.dGrow > 1e-4;
    const pulse = 0.75 + 0.25 * Math.sin(t * 3.2);
    const headVis = (this.grow < 0.985 ? 1 : Math.max(0, 1 - (this.grow - 0.985) / 0.015)) * Math.max(0, 1 - this.scatter * 3);
    const k = (drawing ? 1.0 : pulse) * headVis;
    this.headGlow.material.opacity = 0.85 * headVis;
    this.headGlow.scale.setScalar(0.55 * k + 0.001);
    this.headFlare.scale.setScalar((drawing ? 0.75 : 0.45 + 0.12 * pulse) * headVis + 0.001);
    this.headFlare.material.rotation = t * 0.6;

    // 氛围光晕
    this.haze.material.opacity = 0.16 * smoothstep(0.05, 0.8, this.grow) * Math.max(0.15, 1 - this.scatter * 0.85);

    // 树顶星芒（炸开成星河时柔和收缩，聚成树时璀璨点亮）
    if (!this.starOn && this.grow > 0.985) {
      this.starOn = true;
      this.starT = 0;
      this.onComplete?.();
    }
    if (this.starOn && this.target < 0.9) this.starOn = false;
    this.starT += dt;
    let sc;
    if (this.starOn) sc = elasticOut(Math.min(1, this.starT / 1.1)) * (1 + 0.05 * Math.sin(t * 2.1));
    else sc = Math.max(0, this.star.scale.x / 1.75 - dt * 2.5);
    sc *= Math.max(0.001, 1 - this.scatter * 0.82);
    this.star.scale.setScalar(Math.max(0.001, sc * 1.75));
    this.star.material.rotation = 0.04 * Math.sin(t * 0.5);
    this.starHalo.scale.setScalar(Math.max(0.001, sc * 3.5));
    this.starHalo.material.opacity = 0.34 * Math.min(1, sc) * (0.85 + 0.15 * Math.sin(t * 1.7));
  }
}
