import { CircleDetector, TUNING } from './circle-detector.js';

const MP_BUNDLE = '../vendor/mediapipe/vision_bundle.mjs';
const MP_WASM = './vendor/mediapipe/wasm';
const MP_MODEL = './vendor/mediapipe/hand_landmarker.task';

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

/**
 * P3 风格全能摄像头隔空手势控制器：
 * - 🖐 张开五指：粒子炸开，散成漫天星河 + 增强极光
 * - ✊ 握拳：粒子聚成圣诞树（并关闭照片弹窗）
 * - 👌 捏合（拇指+食指）：打开/拿起照片
 * - ✌️ 比耶 / 左右快速挥手：照片打开时切换下一张/上一张；未开照片时放飞流星烟花
 * - ☝️ 食指画圈：隔空画圈种出圣诞树
 * - ↔️ 手掌左右移动：丝滑转动圣诞树与照片环
 */
export class HandGestureController {
  constructor({
    videoEl, canvasEl, statusEl,
    onCircle, onTrail, onScatter, onGather,
    onPhotoOpen, onPhotoNext, onPhotoPrev, onPhotoClose,
    onMoveTurn, onPeace, onPointer, isPhotoOpen,
  }) {
    this.video = videoEl;
    this.canvas = canvasEl;
    this.ctx = canvasEl.getContext('2d');
    this.statusEl = statusEl;
    this.cb = {
      onCircle, onTrail, onScatter, onGather,
      onPhotoOpen, onPhotoNext, onPhotoPrev, onPhotoClose,
      onMoveTurn, onPeace, onPointer, isPhotoOpen,
    };

    this.active = false;
    this.loading = false;
    this.stream = null;
    this.landmarker = null;
    this.fallbackMode = false;
    this.rafId = 0;
    this.lastVideoTime = -1;

    this.circle = new CircleDetector({ ...TUNING, turnsToGrow: 4.2 });
    this.cooldown = { pinch: 0, peace: 0, swipe: 0, state: 0 };
    this.lastPalmX = null;
    this.swipeHist = []; // { x, t } 用于检测左右挥手切图
    this.stableGesture = '';
    this.stableFrames = 0;

    this.prevFrame = null;
    this.motionCanvas = document.createElement('canvas');
    this.motionCanvas.width = 64;
    this.motionCanvas.height = 48;
    this.motionCtx = this.motionCanvas.getContext('2d', { willReadFrequently: true });
  }

  _setStatus(text) {
    if (this.statusEl) this.statusEl.textContent = text;
  }

  async start() {
    if (this.active || this.loading) return true;
    this.loading = true;
    this._setStatus('正在请求摄像头权限…');

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } },
        audio: false,
      });
      this.video.srcObject = this.stream;
      await this.video.play();
    } catch (err) {
      this.loading = false;
      this._setStatus('无法访问摄像头');
      throw err;
    }

    if (!this.landmarker && !this.fallbackMode) {
      this._setStatus('正在加载 AI 手势模型…');
      try {
        const vision = await import(MP_BUNDLE);
        const fileset = await vision.FilesetResolver.forVisionTasks(MP_WASM);
        this.landmarker = await vision.HandLandmarker.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: MP_MODEL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      } catch {
        this.fallbackMode = true;
      }
    }

    this.active = true;
    this.loading = false;
    this.circle.reset();
    this.lastPalmX = null;
    this.swipeHist = [];
    this._setStatus(this.fallbackMode ? '已开启隔空挥手模式' : '请把手伸进镜头 ✨');
    this._loop();
    return true;
  }

  stop() {
    this.active = false;
    this.loading = false;
    cancelAnimationFrame(this.rafId);
    if (this.stream) {
      this.stream.getTracks().forEach((tr) => tr.stop());
      this.stream = null;
    }
    this.video.srcObject = null;
    this.prevFrame = null;
    this.lastPalmX = null;
    this.swipeHist = [];
  }

  _classify(lm) {
    const dist = (a, b) => Math.hypot(lm[a].x - lm[b].x, lm[a].y - lm[b].y);
    const palm = Math.max(0.05, dist(0, 9));

    const indexUp = dist(8, 0) > dist(6, 0) * 1.16;
    const middleUp = dist(12, 0) > dist(10, 0) * 1.16;
    const ringUp = dist(16, 0) > dist(14, 0) * 1.14;
    const pinkyUp = dist(20, 0) > dist(18, 0) * 1.14;

    // 捏合：拇指指尖(4)与食指指尖(8)靠近，且其他手指未全部攥成死拳
    const pinchDist = dist(4, 8);
    const isPinch = pinchDist < palm * 0.36 && (middleUp || ringUp || pinkyUp);
    const isFist = !indexUp && !middleUp && !ringUp && !pinkyUp;

    if (isPinch) return 'pinch';
    if (isFist) return 'fist';
    if (indexUp && middleUp && ringUp && pinkyUp) return 'open';
    if (indexUp && middleUp && !ringUp && !pinkyUp) return 'peace';
    if (indexUp && !middleUp && !ringUp) return 'point';
    return 'move';
  }

  _drawLandmarks(lm) {
    const w = this.canvas.width;
    const h = this.canvas.height;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    // P3 风格高对比度星白发光手部骨骼
    ctx.strokeStyle = 'rgba(220, 236, 255, 0.86)';
    ctx.lineWidth = 2;
    ctx.shadowColor = 'rgba(130, 200, 255, 0.8)';
    ctx.shadowBlur = 6;
    for (const [a, b] of HAND_CONNECTIONS) {
      ctx.beginPath();
      ctx.moveTo((1 - lm[a].x) * w, lm[a].y * h);
      ctx.lineTo((1 - lm[b].x) * w, lm[b].y * h);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    for (let i = 0; i < lm.length; i++) {
      const x = (1 - lm[i].x) * w;
      const y = lm[i].y * h;
      const tip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      ctx.fillStyle = tip ? '#ffffff' : 'rgba(165, 220, 255, 0.92)';
      ctx.beginPath();
      ctx.arc(x, y, tip ? 4.4 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _detectSwipe(palmX, nowSec) {
    this.swipeHist.push({ x: palmX, t: nowSec });
    while (this.swipeHist.length && nowSec - this.swipeHist[0].t > 0.32) {
      this.swipeHist.shift();
    }
    if (this.swipeHist.length < 4 || nowSec - this.cooldown.swipe < 0.75) return 0;
    const dx = palmX - this.swipeHist[0].x;
    if (Math.abs(dx) > 0.22) {
      this.cooldown.swipe = nowSec;
      this.swipeHist = [];
      return dx > 0 ? 1 : -1;
    }
    return 0;
  }

  _processFallback(nowSec) {
    const mw = this.motionCanvas.width;
    const mh = this.motionCanvas.height;
    this.motionCtx.drawImage(this.video, 0, 0, mw, mh);
    const data = this.motionCtx.getImageData(0, 0, mw, mh).data;
    if (this.prevFrame) {
      let sx = 0, sy = 0, cnt = 0;
      for (let y = 0; y < mh; y += 2) {
        for (let x = 0; x < mw; x += 2) {
          const idx = (y * mw + x) * 4;
          const diff = Math.abs(data[idx] - this.prevFrame[idx])
            + Math.abs(data[idx + 1] - this.prevFrame[idx + 1])
            + Math.abs(data[idx + 2] - this.prevFrame[idx + 2]);
          if (diff > 72) {
            sx += (1 - x / mw);
            sy += (y / mh);
            cnt++;
          }
        }
      }
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      if (cnt > 18) {
        const nx = sx / cnt;
        const ny = sy / cnt;
        this.cb.onPointer?.(nx, ny);
        this.cb.onTrail?.(nx, ny, nowSec);
        const d = this.circle.push(nx * 6, ny * 6, nowSec);
        if (d) this.cb.onCircle?.(d);
        this._setStatus('隔空挥手中 ✨');
        this.ctx.fillStyle = '#ffe59e';
        this.ctx.beginPath();
        this.ctx.arc(nx * this.canvas.width, ny * this.canvas.height, 7, 0, Math.PI * 2);
        this.ctx.fill();
      } else {
        this._setStatus('对着镜头挥手画圈 ✨');
      }
    }
    this.prevFrame = new Uint8ClampedArray(data);
  }

  _loop = () => {
    if (!this.active) return;
    this.rafId = requestAnimationFrame(this._loop);

    if (this.video.readyState < 2 || this.video.currentTime === this.lastVideoTime) return;
    this.lastVideoTime = this.video.currentTime;
    const nowMs = performance.now();
    const nowSec = nowMs / 1000;

    if (this.fallbackMode || !this.landmarker) {
      this._processFallback(nowSec);
      return;
    }

    const res = this.landmarker.detectForVideo(this.video, nowMs);
    if (!res.landmarks || res.landmarks.length === 0) {
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.circle.reset();
      this.lastPalmX = null;
      this.swipeHist = [];
      this.stableGesture = '';
      this.stableFrames = 0;
      this._setStatus('请把手伸进镜头 ✨');
      return;
    }

    const lm = res.landmarks[0];
    this._drawLandmarks(lm);

    const tipX = 1 - lm[8].x;
    const tipY = lm[8].y;
    const palmX = 1 - lm[9].x;
    this.cb.onPointer?.(tipX, tipY);

    const raw = this._classify(lm);
    if (raw === this.stableGesture) this.stableFrames++;
    else { this.stableGesture = raw; this.stableFrames = 1; }

    // 照片弹窗打开时的手势体验：左右挥手 / 比耶切下一张，握拳关闭照片！
    const photoOpen = Boolean(this.cb.isPhotoOpen?.());
    if (photoOpen) {
      const sw = this._detectSwipe(palmX, nowSec);
      if (sw !== 0) {
        if (sw > 0) this.cb.onPhotoPrev?.();
        else this.cb.onPhotoNext?.();
        this._setStatus(sw > 0 ? '👋 挥手：上一张照片' : '👋 挥手：下一张照片');
        this.lastPalmX = palmX;
        return;
      }
      if (raw === 'peace' && this.stableFrames >= 3 && nowSec - this.cooldown.peace > 0.95) {
        this.cooldown.peace = nowSec;
        this.cb.onPhotoNext?.();
        this._setStatus('✌️ 比耶：切换下一张照片');
        return;
      }
      if (raw === 'fist' && this.stableFrames >= 4) {
        this.cb.onPhotoClose?.();
        this.cb.onGather?.();
        this._setStatus('✊ 握拳：收起照片，聚成圣诞树');
        return;
      }
      this._setStatus('照片浏览中 · ✌️比耶/左右挥手切图 · ✊握拳关闭');
      this.lastPalmX = palmX;
      return;
    }

    // 常规 3D 场景中的手势左右移动 -> 转动圣诞树与照片环
    if (this.lastPalmX !== null && (raw === 'open' || raw === 'move')) {
      const dx = palmX - this.lastPalmX;
      if (Math.abs(dx) > 0.004 && Math.abs(dx) < 0.16) {
        this.cb.onMoveTurn?.(dx * 5.2);
      }
    }
    this.lastPalmX = palmX;

    if (raw === 'open' && this.stableFrames >= 3) {
      this.circle.reset();
      this.cb.onScatter?.();
      this._setStatus('🖐 张开五指：粒子炸开，散成星河 ✨');
    } else if (raw === 'fist' && this.stableFrames >= 3) {
      this.circle.reset();
      this.cb.onGather?.();
      this._setStatus('✊ 握拳：粒子聚拢，聚成圣诞树 🎄');
    } else if (raw === 'pinch' && this.stableFrames >= 3) {
      this.circle.reset();
      if (nowSec - this.cooldown.pinch > 1.1) {
        this.cooldown.pinch = nowSec;
        this.cb.onPhotoOpen?.();
      }
      this._setStatus('👌 捏合：拿起照片浏览');
    } else if (raw === 'peace' && this.stableFrames >= 3) {
      this.circle.reset();
      if (nowSec - this.cooldown.peace > 1.6) {
        this.cooldown.peace = nowSec;
        this.cb.onPeace?.();
      }
      this._setStatus('✌️ 比耶：放飞流星 & 切换照片');
    } else if (raw === 'point') {
      this.cb.onTrail?.(tipX, tipY, nowSec);
      const d = this.circle.push(tipX * 6.5, tipY * 6.5, nowSec);
      if (d) this.cb.onCircle?.(d);
      this._setStatus('☝️ 食指画圈：隔空种树 & 旋转');
    } else {
      this._setStatus('🖐散成星河 · ✊聚成树 · 👌看照片 · ✌️切图');
    }
  };
}
