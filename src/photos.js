import * as THREE from 'three';
import { PHOTOS } from './memories.js';
import { elasticOut } from './util.js';

const TAU = Math.PI * 2;
const demoUrlCache = new Map();

/**
 * 为开源示例生成高颜值冬日星夜拍立得插画（无需真实照片即可展示完整相册与 3D 环绕效果）。
 */
function createDemoPhotoCanvas(p) {
  const isWide = p.w > p.h;
  const cw = isWide ? 800 : 600;
  const ch = isWide ? 600 : 800;
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');

  const colors = p.demo?.bg || ['#101d42', '#2c4a7a', '#9ee8ff'];
  const grad = ctx.createLinearGradient(0, 0, cw * 0.35, ch);
  grad.addColorStop(0, colors[0]);
  grad.addColorStop(0.55, colors[1]);
  grad.addColorStop(1, colors[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, cw, ch);

  // 柔和极光弧光
  const glow = ctx.createRadialGradient(cw * 0.5, ch * 0.38, cw * 0.05, cw * 0.5, ch * 0.42, cw * 0.62);
  glow.addColorStop(0, 'rgba(255, 250, 232, 0.34)');
  glow.addColorStop(0.55, 'rgba(255, 232, 184, 0.10)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, cw, ch);

  // 细腻繁星点缀（基于 id 确定性分布）
  let seed = (p.id || 1) * 9301 + 49297;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 65; i++) {
    const x = rnd() * cw;
    const y = rnd() * ch * 0.85;
    const r = 0.8 + rnd() * 2.4;
    ctx.fillStyle = `rgba(255, 250, 238, ${0.25 + rnd() * 0.7})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }

  // 底部柔和雪丘剪影
  ctx.fillStyle = 'rgba(235, 244, 255, 0.14)';
  ctx.beginPath();
  ctx.moveTo(0, ch);
  ctx.lineTo(0, ch * 0.78);
  ctx.quadraticCurveTo(cw * 0.32, ch * 0.7, cw * 0.58, ch * 0.79);
  ctx.quadraticCurveTo(cw * 0.82, ch * 0.86, cw, ch * 0.76);
  ctx.lineTo(cw, ch);
  ctx.closePath();
  ctx.fill();

  // 中央主题图标与英文艺术字
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `${Math.round(cw * 0.22)}px "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
  ctx.fillText(p.demo?.icon || '❄️', cw * 0.5, ch * 0.42);

  ctx.fillStyle = 'rgba(255, 250, 240, 0.94)';
  ctx.font = `italic 500 ${Math.round(cw * 0.08)}px "Cormorant Garamond", Georgia, serif`;
  ctx.fillText(p.demo?.title || `Memory ${String(p.id).padStart(2, '0')}`, cw * 0.5, ch * 0.62);

  ctx.fillStyle = 'rgba(255, 242, 214, 0.72)';
  ctx.font = `400 ${Math.round(cw * 0.036)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.fillText(`NO.${String(p.id).padStart(2, '0')} · WINTER MEMORY`, cw * 0.5, ch * 0.70);

  return canvas;
}

export function getDemoPhotoDataUrl(p) {
  if (demoUrlCache.has(p.id)) return demoUrlCache.get(p.id);
  const url = createDemoPhotoCanvas(p).toDataURL('image/png');
  demoUrlCache.set(p.id, url);
  return url;
}

/**
 * 紧贴圣诞树轮廓、一层一层向上缩小的 360° 锥形环绕照片墙：
 * - 独立交互：默认收起，点击「🪐 照片环绕」或手势捏合时展开。
 * - 20 张照片按 4 层锥形排布（底层 7 张最宽 -> 6 张 -> 4 张 -> 顶层 3 张最窄），
 *   紧贴粒子圣诞树外缘并随高度逐渐缩小半径与尺寸，呈现精致的圣诞树照片光环。
 * - 当圣诞树进入 P3「散成星河」时，照片随之飘散在星河中。
 */
export class PhotoOrnaments {
  constructor(scene, maxAnisotropy = 8) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.position.y = 0.26;
    scene.add(this.group);

    this.items = [];
    this.pickables = [];
    this.hovered = null;
    this.visible = false;
    this.openProgress = 0;
    this.manualSpin = 0;

    const loader = new THREE.TextureLoader();

    const paperMat = new THREE.MeshStandardMaterial({
      color: 0xfffaf0,
      roughness: 0.7,
      metalness: 0.02,
      emissive: 0x2a1f10,
      emissiveIntensity: 0.22,
    });
    const backMat = new THREE.MeshStandardMaterial({
      color: 0xf4ead8,
      roughness: 0.85,
      metalness: 0.0,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xffd78a,
      roughness: 0.25,
      metalness: 0.7,
      emissive: 0x8a5a18,
      emissiveIntensity: 0.35,
    });

    // 4 层紧贴圣诞树锥形、逐层缩小的环绕布局（放大照片尺寸，同时清晰保持锥形逐层缩小）
    const tiers = [
      { count: 7, radius: 1.96, y: 0.86, scale: 1.04, phase: 0.0 },
      { count: 6, radius: 1.54, y: 1.74, scale: 0.96, phase: 0.48 },
      { count: 4, radius: 1.12, y: 2.58, scale: 0.88, phase: 0.95 },
      { count: 3, radius: 0.72, y: 3.36, scale: 0.80, phase: 1.4 },
    ];

    // 与 4 层锥形完全贴合的逐层缩小细金光环（强化“一层一层缩小围着树”的视觉结构）
    this.orbitRings = [];
    for (const tr of tiers) {
      const rGeo = new THREE.TorusGeometry(tr.radius, 0.006, 8, 96);
      rGeo.rotateX(Math.PI / 2);
      const rMat = new THREE.MeshBasicMaterial({
        color: 0xffe4a8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const rMesh = new THREE.Mesh(rGeo, rMat);
      rMesh.position.y = tr.y;
      rMesh.renderOrder = 3;
      this.group.add(rMesh);
      this.orbitRings.push(rMesh);
    }

    // 把 20 张照片分配到 4 层锥形槽位
    const slots = [];
    for (let ti = 0; ti < tiers.length; ti++) {
      const tr = tiers[ti];
      for (let si = 0; si < tr.count; si++) {
        slots.push({
          tierIdx: ti,
          radius: tr.radius,
          y: tr.y,
          tierScale: tr.scale,
          baseAngle: (si / tr.count) * TAU + tr.phase,
        });
      }
    }

    PHOTOS.forEach((p, i) => {
      const sl = slots[i % slots.length];
      const ratio = p.w / p.h;
      const baseH = ratio >= 1 ? 0.54 : 0.64;
      const photoH = baseH * sl.tierScale;
      const photoW = photoH * ratio;
      const pad = 0.042 * sl.tierScale;
      const bottomPad = 0.11 * sl.tierScale;
      const frameW = photoW + pad * 2;
      const frameH = photoH + pad + bottomPad;

      const holder = new THREE.Group();

      const frameGeo = new THREE.BoxGeometry(frameW, frameH, 0.02);
      const frameMesh = new THREE.Mesh(frameGeo, [
        paperMat, paperMat, paperMat, paperMat, paperMat, backMat,
      ]);
      frameMesh.renderOrder = 6;
      holder.add(frameMesh);

      const ringGeo = new THREE.TorusGeometry(0.028 * sl.tierScale, 0.006, 8, 16);
      const ringMesh = new THREE.Mesh(ringGeo, goldMat);
      ringMesh.position.set(0, frameH / 2 + 0.016 * sl.tierScale, 0);
      ringMesh.renderOrder = 6;
      holder.add(ringMesh);

      const photoMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        toneMapped: false,
      });

      if (p.src) {
        const loadPhotoTex = (attempt = 0) => {
          loader.load(
            p.src,
            (tex) => {
              tex.colorSpace = THREE.SRGBColorSpace;
              tex.generateMipmaps = true;
              tex.minFilter = THREE.LinearMipmapLinearFilter;
              tex.magFilter = THREE.LinearFilter;
              tex.anisotropy = maxAnisotropy;
              tex.needsUpdate = true;
              photoMat.map = tex;
              photoMat.needsUpdate = true;
            },
            undefined,
            () => {
              if (attempt < 3) setTimeout(() => loadPhotoTex(attempt + 1), 350 * (attempt + 1));
            },
          );
        };
        setTimeout(() => loadPhotoTex(0), i * 50);
      } else {
        const demoCanvas = createDemoPhotoCanvas(p);
        const tex = new THREE.CanvasTexture(demoCanvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.anisotropy = maxAnisotropy;
        photoMat.map = tex;
        photoMat.needsUpdate = true;
      }

      const photoGeo = new THREE.PlaneGeometry(photoW, photoH);
      const photoMesh = new THREE.Mesh(photoGeo, photoMat);
      photoMesh.position.set(0, (bottomPad - pad) * 0.5, 0.012);
      photoMesh.renderOrder = 7;
      holder.add(photoMesh);

      const hitGeo = new THREE.PlaneGeometry(frameW * 1.3, frameH * 1.3);
      const hitMat = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });
      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.userData.photoIndex = i;
      holder.add(hitMesh);
      this.pickables.push(hitMesh);

      // P3 散成星河时的漂浮星海坐标
      const gAng = sl.baseAngle * 1.15 + sl.tierIdx * 0.6;
      const gRad = 3.2 + (i % 5) * 0.72;
      const galaxyPos = new THREE.Vector3(
        Math.sin(gAng) * gRad * 1.18,
        1.0 + ((i * 7) % 10) * 0.36,
        Math.cos(gAng) * gRad * 0.85,
      );

      holder.scale.setScalar(0.0001);
      holder.visible = false;
      this.group.add(holder);

      this.items.push({
        index: i,
        holder,
        tierIdx: sl.tierIdx,
        y: sl.y,
        radius: sl.radius,
        baseAngle: sl.baseAngle,
        galaxyPos,
        delay: sl.tierIdx * 0.08 + (i % 7) * 0.018, // 自下而上一层一层绽放
        appear: 0,
        hoverScale: 1,
        bobPhase: i * 0.85,
      });
    });
  }

  setVisible(v) {
    this.visible = v;
  }

  addSpin(delta) {
    this.manualSpin += delta;
  }

  update(dt, t, treeGrow, treeRotY, camera, scatter = 0) {
    const targetOpen = this.visible ? 1 : 0;
    this.openProgress += (targetOpen - this.openProgress) * Math.min(1, dt * 3.6);

    const ringAlpha = this.openProgress * Math.max(0, 1 - scatter * 1.8) * 0.2;
    for (const rMesh of this.orbitRings) {
      rMesh.material.opacity = ringAlpha;
      rMesh.visible = ringAlpha > 0.005;
    }

    if (this.openProgress < 0.005 && !this.visible) {
      for (const item of this.items) item.holder.visible = false;
      return;
    }

    // 紧贴圣诞树同步公转（上层稍快一点点，呈现流动的锥形螺旋感）
    const baseOrbit = t * 0.24 + this.manualSpin;
    const sc = Math.max(0, Math.min(1, scatter));
    const tmpRing = new THREE.Vector3();

    for (const item of this.items) {
      const unlocked = this.visible && this.openProgress > item.delay;
      const targetAppear = unlocked ? 1 : 0;
      const speed = unlocked ? 2.8 : 5.2;
      item.appear += (targetAppear - item.appear) * Math.min(1, dt * speed);

      const isHover = this.hovered === item.index;
      item.hoverScale += ((isHover ? 1.32 : 1.0) - item.hoverScale) * Math.min(1, dt * 10);

      if (item.appear < 0.006) {
        item.holder.visible = false;
        continue;
      }
      item.holder.visible = true;

      const s = elasticOut(Math.min(1, item.appear)) * item.hoverScale;
      item.holder.scale.setScalar(Math.max(0.001, s));

      const tierSpeed = 1.0 + item.tierIdx * 0.08;
      const ang = item.baseAngle + baseOrbit * tierSpeed;
      const bob = Math.sin(t * 1.35 + item.bobPhase) * 0.04;

      tmpRing.set(
        Math.sin(ang) * item.radius,
        item.y + bob,
        Math.cos(ang) * item.radius,
      );

      if (sc > 0.001) {
        const gAng = t * 0.12 + this.manualSpin * 0.6;
        const cs = Math.cos(gAng), sn = Math.sin(gAng);
        const gx = item.galaxyPos.x * cs - item.galaxyPos.z * sn;
        const gz = item.galaxyPos.x * sn + item.galaxyPos.z * cs;
        const gy = item.galaxyPos.y + Math.sin(t * 0.9 + item.bobPhase) * 0.14;
        item.holder.position.set(
          tmpRing.x + (gx - tmpRing.x) * sc,
          tmpRing.y + (gy - tmpRing.y) * sc,
          tmpRing.z + (gz - tmpRing.z) * sc,
        );
        item.holder.lookAt(camera.position.x, item.holder.position.y + 0.26, camera.position.z);
      } else {
        item.holder.position.copy(tmpRing);
        // 保持优雅 3D 环绕层次的同时，正面照片几乎完全正对镜头，确保人脸极度清晰
        item.holder.lookAt(camera.position.x, item.y + 0.26 + bob, camera.position.z);
        const sideFactor = Math.sin(ang);
        item.holder.rotateY(sideFactor * 0.22);
        item.holder.rotateZ(-sideFactor * 0.035);
      }
    }
  }

  getFrontmostIndex(camera) {
    let bestIdx = 0;
    let bestDist = Infinity;
    const wp = new THREE.Vector3();
    for (const item of this.items) {
      if (!item.holder.visible) continue;
      item.holder.getWorldPosition(wp);
      const d = wp.distanceTo(camera.position);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = item.index;
      }
    }
    return bestIdx;
  }

  pick(raycaster) {
    if (!this.visible || this.openProgress < 0.2) return -1;
    const hits = raycaster.intersectObjects(this.pickables, false);
    for (const h of hits) {
      const idx = h.object.userData.photoIndex;
      if (idx != null && this.items[idx]?.holder.visible && this.items[idx].appear > 0.35) {
        return idx;
      }
    }
    return -1;
  }

  setHovered(idx) {
    this.hovered = idx;
  }
}
