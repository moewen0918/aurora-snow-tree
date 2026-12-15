import * as THREE from 'three';

/**
 * P1 风格高空流动极光幕布：
 * 翡翠绿、极光青与品红紫罗兰交织的丝绸光带，在深邃夜空上方大幅度蜿蜒波动，
 * 带有竖向极光幕帘流光、明亮光脊与柔和呼吸起伏。
 */
export class Aurora {
  constructor(scene) {
    this.group = new THREE.Group();
    this.visible = true;
    this.boost = 0;
    this.uniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 1.0 },
      uBoost: { value: 0.0 },
      uAccent: { value: new THREE.Color(0x8fc0ff) },
    };

    const vertexShader = /* glsl */ `
      uniform float uTime;
      uniform float uBoost;
      attribute float aLayer;
      varying vec2 vUv;
      varying float vLayer;
      varying float vRidge;

      void main() {
        vUv = uv;
        vLayer = aLayer;
        vec3 p = position;
        float t = uTime * (0.42 + aLayer * 0.14) + aLayer * 2.4;

        // 类似 P1 顶部大幅度 S 型弯曲波动的极光绸带
        float sCurve = sin(uv.x * 6.8 + t * 0.85) * 2.6 + cos(uv.x * 11.5 - t * 0.62) * 1.15;
        float flutter = sin(uv.x * 23.0 + t * 1.55 + uv.y * 3.0) * 0.42;
        float amp = (1.0 + uBoost * 0.55) * (0.35 + 0.65 * uv.y);

        p.z += (sCurve + flutter) * amp;
        p.y += sin(uv.x * 5.4 - t * 0.52 + aLayer * 1.3) * 1.85 * (0.4 + 0.6 * uv.y);
        p.x += cos(uv.x * 4.2 + t * 0.4) * 1.1 * uv.y;

        vRidge = sCurve * 0.25 + flutter * 0.5;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `;

    const fragmentShader = /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uBoost;
      uniform vec3 uAccent;
      varying vec2 vUv;
      varying float vLayer;
      varying float vRidge;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float s = 0.0, a = 0.5;
        for (int i = 0; i < 3; i++) {
          s += a * noise(p);
          p *= 2.04;
          a *= 0.5;
        }
        return s;
      }

      void main() {
        float t = uTime * (0.26 + vLayer * 0.08);
        float u = vUv.x;
        float v = vUv.y;

        // 流动的弯曲极光脊线（像 P1 右上角与左上角那样有层次分明的双色光带）
        float waveY = 0.34 + 0.16 * sin(u * 7.2 + t * 0.9 + vLayer * 2.1)
                           + 0.08 * cos(u * 13.5 - t * 0.7);
        float distToRidge = v - waveY;

        // 下缘锐利亮脊，向上拉出细腻丝绸幕帘
        float lowerCut = smoothstep(-0.22, 0.03, distToRidge);
        float upperFade = exp(-max(0.0, distToRidge) * 3.4);
        float ribbonCore = exp(-distToRidge * distToRidge * 38.0);

        // 竖向波动光帘纹理
        float n1 = fbm(vec2(u * 8.5 + t * 0.45 + vLayer * 1.9, v * 1.6 - t * 0.12));
        float n2 = fbm(vec2(u * 18.0 - t * 0.55, v * 2.4 + t * 0.08));
        float rays = 0.42 + 0.85 * pow(clamp(n1 * 0.65 + n2 * 0.55, 0.0, 1.0), 1.35);
        float fineCurtain = 0.72 + 0.28 * sin(u * 68.0 + n1 * 9.0 + t * 1.8);

        // 左右两端与上下边缘彻底柔化
        float edgeX = smoothstep(0.0, 0.16, u) * smoothstep(1.0, 0.84, u);
        float edgeY = smoothstep(0.0, 0.15, v) * smoothstep(1.0, 0.78, v);

        // P1 经典北极光配色：底脊亮翡翠绿/青绿 -> 中段电光青紫 -> 顶部梦幻品红/紫罗兰
        vec3 colEmerald = vec3(0.10, 0.96, 0.66);
        vec3 colTeal    = vec3(0.14, 0.78, 0.95);
        vec3 colViolet  = vec3(0.56, 0.26, 0.96);
        vec3 colMagenta = vec3(0.95, 0.30, 0.76);

        float zone = smoothstep(0.0, 1.0, 0.5 + 0.5 * sin(u * 4.2 + vLayer * 2.3 - t * 0.35));
        vec3 lowCol = mix(colEmerald, colTeal, zone * 0.45);
        vec3 highCol = mix(colViolet, colMagenta, 0.5 + 0.5 * sin(u * 5.8 - t * 0.4 + vLayer));

        float gradV = smoothstep(-0.04, 0.36, distToRidge);
        vec3 col = mix(lowCol, highCol, gradV);
        // 稍微融入当前树色，让整体和谐
        col = mix(col, uAccent, 0.12);
        // 光脊最亮处泛出清透星白
        col += lowCol * ribbonCore * 0.65;

        float curtainMask = lowerCut * upperFade * rays * fineCurtain + ribbonCore * 0.48 * n1;
        float alpha = curtainMask * edgeX * edgeY * (0.48 + uBoost * 0.34) * uOpacity;
        if (alpha < 0.003) discard;

        gl_FragColor = vec4(col * alpha, 1.0);
      }
    `;

    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });

    // 三条交错高空丝带：左上方紫绿极光、中央高空横贯光幕、右上方高亮绿紫主极光（呼应 P1 构图）
    const configs = [
      { radius: 26, arc: 1.85, height: 12.5, y: 12.4, rotY: 0.28, tiltZ: -0.09, layer: 0 },
      { radius: 32, arc: 2.05, height: 14.0, y: 14.2, rotY: -0.22, tiltZ: 0.08, layer: 1 },
      { radius: 38, arc: 2.25, height: 15.0, y: 15.8, rotY: 0.05, tiltZ: -0.04, layer: 2 },
    ];

    for (const c of configs) {
      const segX = 110;
      const segY = 22;
      const geo = new THREE.BufferGeometry();
      const positions = [];
      const uvs = [];
      const layers = [];
      const indices = [];

      for (let iy = 0; iy <= segY; iy++) {
        const v = iy / segY;
        const py = c.y + (v - 0.5) * c.height;
        for (let ix = 0; ix <= segX; ix++) {
          const u = ix / segX;
          const ang = (u - 0.5) * c.arc + c.rotY;
          const r = c.radius + Math.sin(u * Math.PI * 3.0 + c.layer * 1.4) * 3.0;
          const px = Math.sin(ang) * r;
          const pz = -Math.cos(ang) * r;
          positions.push(px, py + Math.sin(ang) * 3.5 * c.tiltZ * 10, pz);
          uvs.push(u, v);
          layers.push(c.layer);
        }
      }
      for (let iy = 0; iy < segY; iy++) {
        for (let ix = 0; ix < segX; ix++) {
          const a = iy * (segX + 1) + ix;
          const b = a + 1;
          const d = a + (segX + 1);
          const e = d + 1;
          indices.push(a, b, d, b, e, d);
        }
      }

      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setAttribute('aLayer', new THREE.Float32BufferAttribute(layers, 1));
      geo.setIndex(indices);

      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 0;
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }

    scene.add(this.group);
  }

  setAccent(hex) {
    this.uniforms.uAccent.value.set(hex);
  }

  setVisible(v) {
    this.visible = v;
  }

  pulse(amount = 1.0) {
    this.boost = Math.max(this.boost, amount);
  }

  update(dt, t) {
    this.uniforms.uTime.value = t;
    this.boost = Math.max(0, this.boost - dt * 0.5);
    this.uniforms.uBoost.value += (this.boost - this.uniforms.uBoost.value) * Math.min(1, dt * 4);
    const targetOp = this.visible ? 1.0 : 0.0;
    this.uniforms.uOpacity.value += (targetOp - this.uniforms.uOpacity.value) * Math.min(1, dt * 3);
    this.group.visible = this.uniforms.uOpacity.value > 0.01;
  }
}
