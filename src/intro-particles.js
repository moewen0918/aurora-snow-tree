import * as THREE from 'three';
import { mulberry32, rgbArr } from './util.js';

const TAU = Math.PI * 2;

const INTRO_VERT = /* glsl */ `
uniform float uTime, uCharge, uBurst, uProj, uSpin;
attribute vec3 aColor;
attribute vec4 aSeed; // r0, theta0, y0, size
varying vec3 vColor;
varying float vAlpha;

void main() {
  float r0 = aSeed.x;
  float th0 = aSeed.y;
  float y0 = aSeed.z;
  float size = aSeed.w;

  // 1. 初始满屏黑夜漫天星尘位置（3D 深空分布）
  float driftAng = th0 + uTime * (0.06 + 0.08 * fract(r0 * 1.7));
  vec3 spreadPos = vec3(
    cos(driftAng) * r0 * 1.35,
    y0 + sin(uTime * 0.45 + th0 * 2.0) * 0.25,
    sin(driftAng) * r0 * 0.85 - 1.5
  );

  // 2. 转圈凝聚后的高能旋转星核位置（随 uCharge 0->1 从满屏向中心漩涡高速聚拢）
  float c = smoothstep(0.0, 1.0, uCharge);
  float spiralAng = th0 + uSpin * (1.2 + (1.0 / (0.35 + r0 * 0.25))) + c * (4.8 - r0 * 0.35) + uTime * (0.4 + c * 2.4);
  float coreR = mix(r0 * 1.1, 0.14 + pow(fract(r0 * 3.17), 1.6) * 1.35, c);
  float coreY = mix(y0, 2.35 + (y0 - 2.35) * (0.14 + 0.18 * fract(th0 * 2.3)), c);
  vec3 corePos = vec3(
    cos(spiralAng) * coreR,
    coreY + sin(spiralAng * 2.0 + uTime * 2.0) * 0.12 * c,
    sin(spiralAng) * coreR * 0.85
  );

  vec3 p = mix(spreadPos, corePos, c);

  // 3. 手势张开瞬间：凝聚星核超新星炸裂向外席卷全屏，露出圣诞世界！
  if (uBurst > 0.001) {
    float b = smoothstep(0.0, 1.0, uBurst);
    float bEase = 1.0 - pow(1.0 - b, 3.0);
    vec3 dir = normalize(vec3(cos(th0) * 1.25, (y0 - 2.35) * 0.55, sin(th0) + 0.35));
    float burstDist = (3.5 + fract(r0 * 5.31) * 11.0) * bEase;
    float twist = bEase * 1.6;
    float cs = cos(twist), sn = sin(twist);
    dir.xz = mat2(cs, -sn, sn, cs) * dir.xz;
    p += dir * burstDist;
  }

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;

  float tw = 0.62 + 0.38 * sin(uTime * (1.8 + 3.2 * fract(th0 * 4.1)) + r0 * 12.0);
  float hot = smoothstep(0.45, 1.0, c);
  float burstFade = 1.0 - smoothstep(0.32, 1.0, uBurst);
  float burstFlash = sin(min(1.0, uBurst * 2.4) * 3.14159) * 0.9;

  vColor = mix(aColor, vec3(1.0, 0.96, 0.86), hot * 0.52 + burstFlash * 0.45);
  vAlpha = tw * (0.72 + hot * 0.48 + burstFlash * 0.6) * burstFade;
  gl_PointSize = size * (1.0 + hot * 0.45 + burstFlash * 0.85) * uProj / max(1.0, -mv.z);
}
`;

const INTRO_FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d2 = dot(c, c) * 4.0;
  vec2 q = abs(c) * 2.0;
  float star = exp(-q.x * 16.0) * exp(-q.y * 3.4) + exp(-q.y * 16.0) * exp(-q.x * 3.4);
  float a = (exp(-d2 * 5.5) + star * 0.45) * vAlpha;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor * a, 1.0);
}
`;

/**
 * 纯黑深空 15,000 粒子开屏引擎：
 * - 开屏纯黑无任何剧透画面，满屏 15,000 颗璀璨星尘缓缓流动；
 * - 随着手势或鼠标转圈，粒子从四面八方螺旋高速凝聚成炙热星核；
 * - 手势张开五指（或点击）瞬间，凝聚星核超新星炸裂消散，盛大揭开圣诞雪夜与极光世界！
 */
export class IntroParticles {
  constructor(scene, uProj, count = 15000) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.state = 'idle'; // 'idle' | 'bursting' | 'done'
    this.charge = 0;
    this.chargeTarget = 0;
    this.spin = 0;
    this.spinVel = 0;
    this.burst = 0;
    this.onReveal = null;
    this._revealed = false;

    this.uniforms = {
      uTime: { value: 0 },
      uCharge: { value: 0 },
      uBurst: { value: 0 },
      uSpin: { value: 0 },
      uProj,
    };

    const rnd = mulberry32(20261224);
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const seed = new Float32Array(count * 4);

    // 丰富梦幻的星尘色板：香槟金、极光冰蓝、星白、玫瑰淡粉、微紫
    const palette = [
      rgbArr(0xfff5dc),
      rgbArr(0xffd27d),
      rgbArr(0x9ed8ff),
      rgbArr(0xffffff),
      rgbArr(0xffb4d2),
      rgbArr(0xb99eff),
    ];

    for (let i = 0; i < count; i++) {
      const r0 = 0.35 + Math.pow(rnd(), 0.62) * 8.2;
      const th0 = rnd() * TAU;
      const y0 = 2.35 + (rnd() - 0.5) * 8.4;
      const size = 0.028 + Math.pow(rnd(), 2.4) * 0.14;
      const c = palette[Math.floor(rnd() * palette.length)];
      const gain = 0.45 + rnd() * 0.65;

      pos[i * 3] = Math.cos(th0) * r0;
      pos[i * 3 + 1] = y0;
      pos[i * 3 + 2] = Math.sin(th0) * r0;

      col[i * 3] = c[0] * gain;
      col[i * 3 + 1] = c[1] * gain;
      col[i * 3 + 2] = c[2] * gain;

      seed[i * 4] = r0;
      seed[i * 4 + 1] = th0;
      seed[i * 4 + 2] = y0;
      seed[i * 4 + 3] = size;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));

    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: INTRO_VERT,
      fragmentShader: INTRO_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 20;
    this.group.add(this.points);
  }

  /** 转圈凝聚粒子（来自手势转圈或鼠标/触屏画圈） */
  addSwirl(dAng) {
    if (this.state !== 'idle') return;
    const mag = Math.abs(dAng);
    this.chargeTarget = Math.min(1, this.chargeTarget + mag / (TAU * 2.2));
    this.spinVel = Math.max(-6, Math.min(6, this.spinVel + dAng * 1.4));
  }

  /** 手势张开五指或点击触发超新星爆发，揭开圣诞世界 */
  triggerBurst(onReveal) {
    if (this.state !== 'idle') return false;
    this.state = 'bursting';
    this.onReveal = onReveal;
    this.chargeTarget = Math.max(this.chargeTarget, 0.92);
    return true;
  }

  update(dt, t) {
    if (this.state === 'done') return;

    this.uniforms.uTime.value = t;
    this.spinVel *= Math.exp(-dt * 2.2);
    this.spin += (0.25 + this.charge * 1.4 + this.spinVel) * dt;
    this.uniforms.uSpin.value = this.spin;

    const cRate = this.state === 'bursting' ? 9.0 : 3.6;
    this.charge += (this.chargeTarget - this.charge) * (1 - Math.exp(-cRate * dt));
    this.uniforms.uCharge.value = this.charge;

    if (this.state === 'bursting') {
      this.burst += dt * 0.82;
      this.uniforms.uBurst.value = Math.min(1, this.burst);
      // 爆发到 22% 时刚好是超新星强光巅峰，瞬间点亮整个圣诞雪夜世界！
      if (!this._revealed && this.burst >= 0.22) {
        this._revealed = true;
        this.onReveal?.();
      }
      if (this.burst >= 1.05) {
        this.state = 'done';
        this.group.visible = false;
      }
    }
  }

  dispose() {
    this.group.removeFromParent();
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
