import * as THREE from 'three';
import { createWorld } from './world.js';
import { LightTree } from './tree.js';
import { Snow } from './snow.js';
import { Gifts } from './gifts.js';
import { Sparks } from './fx.js';
import { CircleDetector, TUNING } from './circle-detector.js';
import { PRESETS, randomTree } from './presets.js';
import { clamp } from './util.js';
import { FRIEND_NAME, SENDER_NAME, SUBTITLE, PHOTOS, MEMORY_GIFTS, LETTER } from './memories.js';
import { PhotoOrnaments, getDemoPhotoDataUrl } from './photos.js';
import { MusicBox } from './audio.js';
import { Aurora } from './aurora.js';
import { HandGestureController } from './gestures.js';
import { IntroParticles } from './intro-particles.js';

const $ = (id) => document.getElementById(id);
const TAU = Math.PI * 2;

/* ---------- renderer, camera ---------- */
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x02030a, 1);
let pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 1500);
const CAM = { dist: 10.4, height: 1.6, targetY: 2.7 };
const camBase = new THREE.Vector3(0, CAM.height, CAM.dist);
const camTarget = new THREE.Vector3(0, CAM.targetY, 0);
const uProj = { value: 800 };

/* ---------- world (hidden inside christmasGroup until particle opening bursts!) ---------- */
const christmasGroup = new THREE.Group();
christmasGroup.visible = false;
scene.add(christmasGroup);

const world = createWorld(christmasGroup, uProj);
let tree = null;
const dyingTrees = [];
const fx = new Sparks(scene, uProj, 2600);
const snow = new Snow(christmasGroup, world.groundAt, uProj);
const gifts = new Gifts(christmasGroup, world.heightAt, fx);
const photos = new PhotoOrnaments(christmasGroup, renderer.capabilities.getMaxAnisotropy());
const aurora = new Aurora(christmasGroup);
const introParticles = new IntroParticles(scene, uProj, 15000);
const audio = new MusicBox();

scene.add(new THREE.HemisphereLight(0xc4d2f2, 0x2a3354, 1.4));
const moon = new THREE.DirectionalLight(0xd6e0ff, 1.1);
moon.position.set(-6, 8, -10);
const fill = new THREE.DirectionalLight(0xffe4cc, 1.5);
fill.position.set(2, 3, 10);
const treeLight = new THREE.PointLight(0xffca68, 0, 9, 1.4);
treeLight.position.set(0, 1.3, 0);
scene.add(moon, fill, treeLight);

/* ---------- overlay (pointer trails and gift ripples) ---------- */
const overlay = $('overlay');
const octx = overlay.getContext('2d');
let W = 1, H = 1, odpr = 1;

function frameCamera() {
  const portrait = camera.aspect < 0.9;
  const shortLandscape = W > H && W <= 1100 && H <= 500;
  camera.fov = portrait ? 50 : 38;
  camTarget.y = portrait ? 1.2 : CAM.targetY;
  if (shortLandscape) {
    const stackedControls = W < 640;
    camera.fov = stackedControls ? 52 : 38;
    camTarget.y = stackedControls ? 0.9 : 1.9;
  }
  const halfV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  let d = CAM.dist;
  const needHalfWidth = portrait ? 2.4 : 3.0;
  if (halfV * camera.aspect * d < needHalfWidth) d = needHalfWidth / (halfV * camera.aspect);
  camBase.set(0, CAM.height + (d - CAM.dist) * 0.1, d);
}

function setProj(bufferHeight) {
  uProj.value = bufferHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
}

function resize() {
  W = window.innerWidth;
  H = window.innerHeight;
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  frameCamera();
  camera.updateProjectionMatrix();
  setProj(H * pixelRatio);
  odpr = Math.min(window.devicePixelRatio || 1, 2);
  overlay.width = Math.round(W * odpr);
  overlay.height = Math.round(H * odpr);
}
window.addEventListener('resize', resize);
resize();

const ray = new THREE.Raycaster();
const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const ndc = new THREE.Vector2();
function screenToWorld(sx, sy, zPlane, out = new THREE.Vector3()) {
  ndc.set(sx * 2 - 1, -(sy * 2 - 1));
  ray.setFromCamera(ndc, camera);
  plane.constant = -zPlane;
  if (!ray.ray.intersectPlane(plane, out)) out.set(0, 2, zPlane);
  return out;
}
function rayFromClient(clientX, clientY) {
  ndc.set((clientX / W) * 2 - 1, -((clientY / H) * 2 - 1));
  ray.setFromCamera(ndc, camera);
  return ray;
}

/* ---------- state ---------- */
const state = {
  sealed: true,
  intro: true,
  autoGrow: false,
  snowDemo: 4.0, // 开屏雪夜就自带轻柔飘雪氛围
  keys: {},
  ripples: [],
  mouseTrail: [],
  mouseRotT: -9,
  pointer: { x: 0.5, y: 0.5 },
  parallax: 0,
  trailAcc: 0,
  greetingTimer: 0,
  styleIdx: 0,
  auto: null,
  openedMemories: new Set(),
  finaleTriggered: false,
  currentPhotoIdx: 0,
  wishes: [], // flying shooting stars
  meteors: [], // golden meteor shower for 6/6 finale
  photosOn: false, // 独立交互：点击「🪐 照片环绕」才开启 360° 环绕圣诞树
  scattered: false, // P3 粒子炸开成星河状态
  auroraOn: true,
  zoom: 0, // 双指捏合 / 滚轮缩放偏移
  zoomTarget: 0,
  orbitYaw: 0, // 双指滑动旋转视角
  orbitYawTarget: 0,
};
const tmpV = new THREE.Vector3();

/* ---------- modals & letter init ---------- */
function initLetter() {
  $('letterSalutation').textContent = LETTER.salutation;
  const bodyEl = $('letterBody');
  bodyEl.innerHTML = '';
  for (const p of LETTER.paragraphs) {
    const el = document.createElement('p');
    el.textContent = p;
    bodyEl.appendChild(el);
  }
  $('letterSignature').textContent = LETTER.signature;
  $('letterDate').textContent = LETTER.date;
}
initLetter();

function isAnyModalOpen() {
  return Boolean(document.querySelector('.modal.open'));
}
function openModal(id) {
  const el = $(id);
  if (!el) return;
  el.classList.add('open');
  el.setAttribute('aria-hidden', 'false');
}
function closeModal(id) {
  const el = $(id);
  if (!el) return;
  const wasOpen = el.classList.contains('open');
  el.classList.remove('open');
  el.setAttribute('aria-hidden', 'true');
  if (wasOpen && id === 'giftModal' && state.openedMemories.size >= 6 && !state.finaleTriggered) {
    state.finaleTriggered = true;
    triggerMeteorShowerFinale();
  }
}
document.querySelectorAll('[data-close]').forEach((el) => {
  el.addEventListener('click', () => closeModal(el.dataset.close));
});

/* ---------- photo lightbox ---------- */
function showPhoto(idx) {
  const n = PHOTOS.length;
  state.currentPhotoIdx = ((idx % n) + n) % n;
  const p = PHOTOS[state.currentPhotoIdx];
  $('photoImg').src = p.src || getDemoPhotoDataUrl(p);
  $('photoCaption').textContent = p.caption;
  $('photoCounter').textContent = `${state.currentPhotoIdx + 1} / ${n}`;
  openModal('photoModal');
  audio.playPhotoClick();
}
$('photoPrev').addEventListener('click', () => showPhoto(state.currentPhotoIdx - 1));
$('photoNext').addEventListener('click', () => showPhoto(state.currentPhotoIdx + 1));

/* ---------- memory gift modal ---------- */
function updateGiftProgress() {
  const count = state.openedMemories.size;
  $('giftProgress').textContent = count >= 6
    ? `已集齐全部 6 个回忆彩蛋 ✨`
    : `已拆开回忆彩蛋 ${count} / 6`;
}
function showMemoryGift(gift) {
  gifts.openGift(gift);
  audio.playGiftOpen();
  const idx = gift.memoryIdx % MEMORY_GIFTS.length;
  const mem = MEMORY_GIFTS[idx];
  if (idx < 6) {
    state.openedMemories.add(idx);
    updateGiftProgress();
  }
  $('giftTag').textContent = mem.tag;
  $('giftIcon').textContent = mem.icon;
  $('giftTitle').textContent = mem.title;
  $('giftBody').textContent = mem.body;
  $('giftFooter').textContent = mem.footer;
  openModal('giftModal');
}

/* ---------- fireworks & wish shooting star ---------- */
function launchFireworks() {
  aurora.pulse(1.1);
  const top = tree.starWorld(new THREE.Vector3());
  const bursts = [
    { delay: 0, offset: new THREE.Vector3(0, 0.1, 0), c1: 0xfff8dc, c2: tree.p.accent, count: 160 },
    { delay: 320, offset: new THREE.Vector3(-1.55, 0.55, -0.4), c1: 0xffd18a, c2: 0xff9ec4, count: 110 },
    { delay: 620, offset: new THREE.Vector3(1.55, 0.7, -0.3), c1: 0xffeeb8, c2: 0x9fd0ff, count: 110 },
    { delay: 980, offset: new THREE.Vector3(0.2, 1.05, -0.6), c1: 0xffffff, c2: 0xffca68, count: 130 },
  ];
  for (const b of bursts) {
    setTimeout(() => {
      const p = top.clone().add(b.offset);
      fx.emit(p, {
        count: b.count, speed: 2.8, color: b.c1, color2: b.c2,
        size: 0.085, sizeVar: 0.1, life: 1.5, lifeVar: 0.9, gravity: 0.35, drag: 1.15,
      });
    }, b.delay);
  }
}

function launchWishStar(text) {
  const starPos = tree.starWorld(new THREE.Vector3());
  const start = new THREE.Vector3(-4.2 + Math.random() * 1.4, 1.2 + Math.random() * 0.8, 1.8);
  const ctrl = new THREE.Vector3((start.x + starPos.x) * 0.4, starPos.y + 1.4, 2.2);
  state.wishes.push({
    start, ctrl, end: starPos, t: 0, dur: 1.45, text,
  });
  audio.playWish();
  toast(`🌠 愿望「${text}」正飞向圣诞树顶的星星…`, 4200);
}

function updateWishes(dt) {
  for (let i = state.wishes.length - 1; i >= 0; i--) {
    const w = state.wishes[i];
    w.t += dt;
    const u = Math.min(1, w.t / w.dur);
    const inv = 1 - u;
    const p = tmpV.set(
      inv * inv * w.start.x + 2 * inv * u * w.ctrl.x + u * u * w.end.x,
      inv * inv * w.start.y + 2 * inv * u * w.ctrl.y + u * u * w.end.y,
      inv * inv * w.start.z + 2 * inv * u * w.ctrl.z + u * u * w.end.z,
    );
    fx.emit(p, {
      count: 6, speed: 0.35, color: 0xfff8dc, color2: 0xffc66d,
      size: 0.09, sizeVar: 0.06, life: 0.75, lifeVar: 0.35, gravity: 0.12, drag: 1.3, spread: 0.03,
    });
    if (u >= 1) {
      fx.emit(w.end, {
        count: 140, speed: 2.6, color: 0xffffff, color2: 0xffd27a,
        size: 0.09, sizeVar: 0.09, life: 1.5, lifeVar: 0.7, gravity: 0.25, drag: 1.2,
      });
      toast('✨ 树顶的星星收到了你的愿望！一定会实现的', 4600);
      state.wishes.splice(i, 1);
    }
  }

  for (let i = state.meteors.length - 1; i >= 0; i--) {
    const m = state.meteors[i];
    m.delay -= dt;
    if (m.delay > 0) continue;
    m.t += dt;
    const u = Math.min(1, m.t / m.dur);
    tmpV.lerpVectors(m.start, m.end, u);
    fx.emit(tmpV, {
      count: 4, speed: 0.22, color: 0xfff8dc, color2: m.color,
      size: 0.095, sizeVar: 0.06, life: 0.65, lifeVar: 0.35, gravity: 0.08, drag: 1.2, spread: 0.025,
    });
    if (u >= 1) state.meteors.splice(i, 1);
  }
}

function triggerMeteorShowerFinale() {
  audio.playComplete();
  launchFireworks();
  state.snowDemo = Math.max(state.snowDemo, 6.5);
  const colors = [0xffcf70, 0xffe8a6, 0xffa8c8, 0xb8dcff];
  for (let i = 0; i < 14; i++) {
    const fromRight = i % 2 === 0;
    const x0 = fromRight ? 4.8 + Math.random() * 2.2 : -4.8 - Math.random() * 2.2;
    const y0 = 4.6 + Math.random() * 2.8;
    const z0 = -2.8 - Math.random() * 2.5;
    const dx = fromRight ? -(5.8 + Math.random() * 2.5) : (5.8 + Math.random() * 2.5);
    const dy = -(2.4 + Math.random() * 1.4);
    state.meteors.push({
      start: new THREE.Vector3(x0, y0, z0),
      end: new THREE.Vector3(x0 + dx, y0 + dy, z0 + 0.6),
      t: 0,
      dur: 0.72 + Math.random() * 0.35,
      delay: i * 0.16,
      color: colors[i % colors.length],
    });
  }
  toast('🌟 哇！已集齐全部 6 个回忆彩蛋！金色流星雨为你亮起…', 4600);
  setTimeout(() => {
    $('finaleBadge').classList.add('show');
    $('btnLetter').classList.remove('pulse');
    openModal('letterModal');
  }, 2600);
}

/* ---------- postcard export ---------- */
function savePostcard() {
  renderer.render(scene, camera);
  const out = document.createElement('canvas');
  const cw = Math.max(1200, Math.round(W * Math.min(window.devicePixelRatio || 1, 2)));
  const ch = Math.round(cw * (H / W));
  out.width = cw;
  out.height = ch;
  const ctx = out.getContext('2d');
  ctx.drawImage(canvas, 0, 0, cw, ch);

  // 柔和暗角与暖金边框
  const grad = ctx.createRadialGradient(cw * 0.5, ch * 0.45, cw * 0.2, cw * 0.5, ch * 0.5, cw * 0.72);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(4,8,24,0.45)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, cw, ch);

  const m = Math.round(Math.min(cw, ch) * 0.035);
  ctx.strokeStyle = 'rgba(255, 224, 166, 0.42)';
  ctx.lineWidth = Math.max(2, cw * 0.0018);
  ctx.strokeRect(m, m, cw - m * 2, ch - m * 2);

  // 标题与落款
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff9ec';
  ctx.shadowColor = 'rgba(255, 200, 110, 0.7)';
  ctx.shadowBlur = 24;
  ctx.font = `italic 500 ${Math.round(cw * 0.042)}px "Cormorant Garamond", Georgia, serif`;
  ctx.fillText(FRIEND_NAME ? `Merry Christmas, ${FRIEND_NAME}` : 'Merry Christmas', cw / 2, m + Math.round(ch * 0.095));

  ctx.shadowBlur = 10;
  ctx.fillStyle = 'rgba(255, 232, 188, 0.88)';
  ctx.font = `400 ${Math.round(cw * 0.014)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.fillText(`${SUBTITLE}${SENDER_NAME ? ` · From ${SENDER_NAME}` : ''}`, cw / 2, ch - m - Math.round(ch * 0.038));

  const link = document.createElement('a');
  link.download = 'Merry-Christmas-Postcard.png';
  link.href = out.toDataURL('image/png');
  link.click();
  toast('📷 专属圣诞明信片已保存！', 3400);
}

/* ---------- toast & greeting ---------- */
let toastTimer = 0;
function toast(msg, ms = 3400) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  if (ms > 0) toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}
function showGreeting() {
  $('greeting').classList.add('show');
  clearTimeout(state.greetingTimer);
  state.greetingTimer = setTimeout(() => $('greeting').classList.remove('show'), 11000);
}
function hideGreeting() {
  clearTimeout(state.greetingTimer);
  $('greeting').classList.remove('show');
}

function spawnCoreMemoryGifts() {
  const positions = [
    [0.24, 0.34], [0.34, 0.30], [0.44, 0.28],
    [0.56, 0.28], [0.66, 0.30], [0.76, 0.34],
  ];
  positions.forEach(([sx, sy], i) => {
    setTimeout(() => {
      if (gifts.list.filter((g) => g.dying < 0).length < 6) {
        dropGift(sx, sy, true);
      }
    }, 450 + i * 260);
  });
}

function onComplete() {
  launchFireworks();
  if (!state.intro) {
    audio.playComplete();
    showGreeting();
    $('btnLetter').classList.add('pulse');
    if (gifts.list.filter((g) => g.dying < 0).length === 0) {
      spawnCoreMemoryGifts();
      toast('🎄 圣诞树亮起啦！点击飘浮的照片或树下的礼物盒看看吧 ✨', 5200);
    }
  }
}

/* ---------- tree styles ---------- */
const row = $('stylesRow');
PRESETS.forEach((p, i) => {
  const b = document.createElement('button');
  b.className = 'sw';
  b.title = p.name;
  b.style.background = `radial-gradient(circle at 35% 35%, ${p.swatch[1]}, ${p.swatch[0]} 70%)`;
  b.addEventListener('click', () => { pickStyle(i); });
  row.appendChild(b);
});
const dice = document.createElement('button');
dice.className = 'sw dice';
dice.title = '随机生成一棵';
dice.textContent = '🎲';
dice.addEventListener('click', () => pickStyle(-1));
row.appendChild(dice);

function setTree(params, label, idx) {
  const rotY = tree ? tree.group.rotation.y : 0;
  if (tree) { tree.reset(); dyingTrees.push(tree); }
  tree = new LightTree(uProj, params);
  tree.group.position.y = 0.26;
  tree.group.rotation.y = rotY;
  tree.onComplete = onComplete;
  if (state.scattered) tree.setScatter(1);
  christmasGroup.add(tree.group);
  world.setTreeColor(tree.p.accent);
  aurora.setAccent(tree.p.accent);
  treeLight.color.set(tree.p.accent);
  state.styleIdx = idx;
  $('styleName').textContent = label;
  [...row.children].forEach((b, i) => b.classList.toggle('on', i === (idx < 0 ? PRESETS.length : idx)));
  hideGreeting();
}

function pickStyle(idx, seed) {
  if (idx >= 0) {
    setTree(PRESETS[idx].params, PRESETS[idx].name, idx);
    history.replaceState(null, '', location.pathname + location.search);
  } else {
    const s = seed ?? Math.floor(Math.random() * 99999);
    setTree(randomTree(s), `随机 No.${s}`, -1);
    history.replaceState(null, '', `#seed=${s}`);
  }
  gifts.clear();
  if (!state.auto) state.autoGrow = !state.sealed;
  else state.auto = { phase: 'grow', t: 0, gifts: 0 };
}

const hashSeed = /seed=(\d+)/.exec(location.hash);
if (hashSeed) pickStyle(-1, +hashSeed[1]); else pickStyle(0);

/* ---------- actions ---------- */
const cardTimers = {};
function flashCard(name, ms = 450) {
  const el = document.querySelector(`.g-card[data-g="${name}"]`);
  if (!el) return;
  el.classList.add('active');
  clearTimeout(cardTimers[name]);
  cardTimers[name] = setTimeout(() => el.classList.remove('active'), ms);
}

function dropGift(sx, sy, single = false) {
  const from = screenToWorld(sx, sy, 1.1);
  from.x = clamp(from.x, -3.6, 3.6);
  from.y = clamp(from.y, 0.7, 5.2);
  const side = sx < 0.42 ? -1 : sx > 0.58 ? 1 : 0;
  gifts.spawn(from, side);
  if (!single && Math.random() < 0.35) {
    const second = from.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.15, 0));
    setTimeout(() => gifts.spawn(second, side), 150);
  }
  state.ripples.push({ x: sx * W, y: sy * H, t: performance.now() / 1000 });
  audio.playGiftDrop();
  flashCard('gift');
}

function resetAll() {
  setAuto(false);
  tree.reset();
  gifts.clear();
  state.autoGrow = false;
  hideGreeting();
}

function setAuto(on) {
  state.auto = on ? { phase: 'grow', t: 0, gifts: 0 } : null;
  if (!on) state.autoGrow = false;
  $('btnAuto').classList.toggle('on', on);
  $('btnAuto').textContent = on ? '❚❚ 停止播放' : '▶ 自动播放';
}

function syncMusicBtn() {
  $('btnMusic').classList.toggle('on', audio.playing);
  $('btnMusic').textContent = audio.playing ? '♪ 音乐开' : '♪ 音乐关';
}

function syncPhotosBtn() {
  $('btnPhotosOn').classList.toggle('on', state.photosOn);
  $('btnPhotosOn').textContent = state.photosOn ? '🪐 照片环绕中' : '🪐 照片环绕';
}
function syncScatterBtn() {
  $('btnScatter').classList.toggle('on', state.scattered);
  $('btnScatter').textContent = state.scattered ? '🎄 聚成圣诞树' : '💥 散成星河';
}
function setScattered(on, silent = false) {
  if (state.scattered === on) return;
  state.scattered = on;
  if (on && tree.target < 0.85) {
    tree.target = 1;
  }
  tree.setScatter(on ? 1 : 0);
  syncScatterBtn();
  if (on) {
    aurora.pulse(1.2);
    state.snowDemo = Math.max(state.snowDemo, 3.5);
    audio.playWish();
    if (!silent) toast('✨ 粒子炸开，散成漫天星河！握拳或再点一次聚回圣诞树', 3800);
  } else {
    audio.playGiftOpen();
    if (!silent) toast('🎄 星尘聚拢，重新凝聚成圣诞树！', 3000);
  }
}
syncPhotosBtn();
syncScatterBtn();

function runAuto(dt) {
  const a = state.auto;
  a.t += dt;
  if (a.phase === 'grow') {
    if (tree.target < 1) tree.addGrowth(dt * 0.16, 1);
    else if (tree.grow > 0.99) { a.phase = 'snow'; a.t = 0; state.snowDemo = 5.0; }
  } else if (a.phase === 'snow' && a.t > 2.5) {
    a.phase = 'gifts'; a.t = 0;
  } else if (a.phase === 'gifts') {
    if (a.t > 0.55) {
      a.t = 0;
      a.gifts++;
      if (gifts.list.filter((g) => g.dying < 0).length < 6) {
        dropGift(0.24 + (a.gifts / 7) * 0.52, 0.28 + Math.random() * 0.1, true);
      }
    }
    if (a.gifts >= 6) { a.phase = 'hold'; a.t = 0; }
  } else if (a.phase === 'hold' && a.t > 10) {
    gifts.clear();
    const next = state.styleIdx < 0 || state.styleIdx + 1 >= PRESETS.length ? (state.styleIdx === -1 ? 0 : -1) : state.styleIdx + 1;
    pickStyle(next);
  }
}

/* ---------- Pure Black 15,000-Particle Opening (swirl to condense -> open hand to burst!) ---------- */
function syncOpeningMeter() {
  const pct = Math.round(introParticles.chargeTarget * 100);
  const pctEl = $('openingPct');
  const fillEl = $('openingFill');
  const statusEl = $('openingStatus');
  if (pctEl) pctEl.textContent = `${pct}%`;
  if (fillEl) fillEl.style.width = `${pct}%`;
  if (statusEl && state.sealed) {
    if (pct >= 80) {
      statusEl.textContent = '✨ 星尘已凝聚！张开五指（或轻点画面）绽放圣诞惊喜';
      statusEl.classList.add('ready');
    } else if (pct > 0) {
      statusEl.textContent = '继续转圈凝聚星尘… 随时张开五指也可直接绽放';
      statusEl.classList.remove('ready');
    }
  }
}

function revealChristmasWorld() {
  if (!state.sealed) return;
  state.sealed = false;
  state.intro = false;
  audio.playComplete();
  audio.start();
  syncMusicBtn();
  $('openingOverlay').classList.add('hide');

  introParticles.triggerBurst(() => {
    christmasGroup.visible = true;
    aurora.pulse(1.4);
    state.snowDemo = 6.0;
    document.body.classList.add('started');
    state.autoGrow = true;
    $('openingOverlay').style.display = 'none';
    toast('🎄 Merry Christmas！点「🪐 照片环绕」或「💥 散成星河」试试吧 ✨', 5400);
  });
}

$('btnOpenGift').addEventListener('click', revealChristmasWorld);
$('btnOpenGesture').addEventListener('click', async () => {
  const st = $('openingStatus');
  if (st) st.textContent = '🖐 请对着镜头转圈凝聚星尘，再「张开五指」绽放惊喜…';
  await toggleGesture(false);
});

/* ---------- button bindings ---------- */
$('btnAuto').addEventListener('click', () => setAuto(!state.auto));
$('btnReset').addEventListener('click', resetAll);
$('btnFull').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.();
});
$('btnLetter').addEventListener('click', () => {
  $('btnLetter').classList.remove('pulse');
  openModal('letterModal');
});
$('btnGallery').addEventListener('click', () => showPhoto(state.currentPhotoIdx));
$('btnPhotosOn').addEventListener('click', () => {
  state.photosOn = !state.photosOn;
  photos.setVisible(state.photosOn);
  syncPhotosBtn();
  if (state.photosOn) {
    audio.playGiftOpen();
    toast('🪐 20 张回忆照片已围绕圣诞树展开环绕，点击任意照片可放大浏览 ✨', 4200);
  } else {
    toast('已收起环绕照片，欣赏纯净粒子圣诞树', 2600);
  }
});
$('btnScatter').addEventListener('click', () => {
  if (state.auto && !state.intro) setAuto(false);
  setScattered(!state.scattered);
});
$('btnAurora').addEventListener('click', () => {
  state.auroraOn = !state.auroraOn;
  aurora.setVisible(state.auroraOn);
  $('btnAurora').classList.toggle('on', state.auroraOn);
  $('btnAurora').textContent = state.auroraOn ? '🌌 极光' : '🌌 极光关';
  if (state.auroraOn) aurora.pulse(0.9);
});

/* ---------- webcam hand gestures (P3 full control) ---------- */
const gestureCtrl = new HandGestureController({
  videoEl: $('gestureVideo'),
  canvasEl: $('gestureCanvas'),
  statusEl: $('gestureStatus'),
  isPhotoOpen: () => $('photoModal').classList.contains('open'),
  onPointer: (nx, ny) => {
    state.pointer.x = nx;
    state.pointer.y = ny;
  },
  onTrail: (nx, ny, t) => {
    state.mouseTrail.push({ x: nx * W, y: ny * H, t });
  },
  onCircle: (d) => {
    // 黑屏粒子开屏阶段：手势转圈直接凝聚 15,000 颗漫天星尘！
    if (state.sealed) {
      introParticles.addSwirl(d);
      audio.playChime(introParticles.chargeTarget);
      syncOpeningMeter();
      return;
    }
    if (state.auto && !state.intro) setAuto(false);
    if (state.scattered) setScattered(false, true);
    tree.addGrowth(Math.abs(d) / TAU / TUNING.turnsToGrow, Math.sign(d));
    tree.addSpin(d * 0.7);
    state.mouseRotT = performance.now() / 1000;
    audio.playChime(tree.target);
    aurora.pulse(0.45);
  },
  onScatter: () => {
    // 黑屏粒子开屏阶段：对着镜头「🖐 张开五指」超新星炸裂揭示圣诞世界！
    if (state.sealed) {
      revealChristmasWorld();
      return;
    }
    if (state.intro) return;
    if (state.auto) setAuto(false);
    setScattered(true, true);
    aurora.pulse(0.9);
    state.snowDemo = Math.max(state.snowDemo, 1.4);
  },
  onGather: () => {
    if (state.sealed) {
      introParticles.addSwirl(0.18);
      syncOpeningMeter();
      return;
    }
    if (state.intro) return;
    if (tree.target < 1) tree.addGrowth(0.08, 1);
    setScattered(false, true);
  },
  onMoveTurn: (delta) => {
    if (state.sealed) {
      introParticles.addSwirl(delta * 0.35);
      syncOpeningMeter();
      return;
    }
    tree.addSpin(delta * 0.65);
    photos.addSpin(delta * 0.35);
    state.orbitYawTarget += delta * 0.08;
  },
  onPhotoOpen: () => {
    if (state.intro) return;
    if (!state.photosOn) {
      state.photosOn = true;
      photos.setVisible(true);
      syncPhotosBtn();
    }
    const idx = photos.getFrontmostIndex(camera);
    showPhoto(idx);
  },
  onPhotoNext: () => showPhoto(state.currentPhotoIdx + 1),
  onPhotoPrev: () => showPhoto(state.currentPhotoIdx - 1),
  onPhotoClose: () => closeModal('photoModal'),
  onPeace: () => {
    if (state.intro) return;
    if ($('photoModal').classList.contains('open')) {
      showPhoto(state.currentPhotoIdx + 1);
    } else if (state.photosOn) {
      showPhoto(state.currentPhotoIdx + 1);
    } else {
      launchWishStar('永远开心，圣诞快乐');
      launchFireworks();
    }
  },
});

async function toggleGesture(forceOff = false) {
  const dock = $('gestureDock');
  const btn = $('btnGesture');
  if (gestureCtrl.active || forceOff) {
    gestureCtrl.stop();
    dock.classList.remove('open');
    dock.setAttribute('aria-hidden', 'true');
    btn.classList.remove('on');
    btn.textContent = '🖐 隔空手势';
    return;
  }
  dock.classList.add('open');
  dock.setAttribute('aria-hidden', 'false');
  btn.classList.add('on');
  btn.textContent = '🖐 手势开启中';
  try {
    await gestureCtrl.start();
    btn.textContent = '🖐 隔空手势开';
    toast('🖐 隔空手势已开启：☝️画圈种树 · 🖐下雪极光 · 👌放礼物 · ✌️放流星', 5200);
  } catch {
    dock.classList.remove('open');
    btn.classList.remove('on');
    btn.textContent = '🖐 隔空手势';
    toast('未获得摄像头权限，仍可直接用鼠标/触屏双指手势操作哦 ✨', 4200);
  }
}
$('btnGesture').addEventListener('click', () => toggleGesture(false));
$('btnGestureClose').addEventListener('click', () => toggleGesture(true));
$('btnWish').addEventListener('click', () => {
  openModal('wishModal');
  setTimeout(() => $('wishInput').focus(), 120);
});
$('btnSendWish').addEventListener('click', () => {
  const val = $('wishInput').value.trim() || '新的一年平安顺遂、永远开心';
  $('wishInput').value = '';
  closeModal('wishModal');
  launchWishStar(val);
});
$('wishInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') $('btnSendWish').click();
});
$('btnPostcard').addEventListener('click', savePostcard);
$('btnMusic').addEventListener('click', () => {
  audio.toggle();
  syncMusicBtn();
});

document.querySelectorAll('.g-card').forEach((el) => {
  el.addEventListener('click', () => {
    const g = el.dataset.g;
    if (g === 'grow') {
      if (tree.target >= 1) resetAll();
      setTimeout(() => { state.autoGrow = true; }, tree.grow > 0.05 ? 900 : 0);
    } else if (g === 'snow') {
      state.snowDemo = 5.5;
    } else if (g === 'gift') {
      dropGift(0.28 + Math.random() * 0.44, 0.3 + Math.random() * 0.14, true);
    }
  });
});

/* ---------- pointer, touch multi-finger gestures, and keyboard controls ---------- */
const mouseCircle = new CircleDetector(TUNING);
let mouseDown = null;
const activePointers = new Map();
let pinchState = null;

function beginPinch() {
  const pts = [...activePointers.values()];
  if (pts.length < 2) return;
  const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  const cx = (pts[0].x + pts[1].x) * 0.5;
  pinchState = { dist: Math.max(20, dist), cx, startZoom: state.zoomTarget, startYaw: state.orbitYawTarget };
  mouseDown = null;
  mouseCircle.reset();
}

canvas.addEventListener('pointerdown', (e) => {
  if (isAnyModalOpen()) return;
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  canvas.setPointerCapture(e.pointerId);
  if (activePointers.size >= 2) {
    beginPinch();
    return;
  }
  if (state.auto && !state.intro) setAuto(false);
  mouseDown = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 };
  mouseCircle.reset();
});
canvas.addEventListener('pointermove', (e) => {
  state.pointer.x = e.clientX / W;
  state.pointer.y = e.clientY / H;
  if (activePointers.has(e.pointerId)) {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  if (activePointers.size >= 2 && pinchState) {
    const pts = [...activePointers.values()];
    const dist = Math.max(20, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
    const cx = (pts[0].x + pts[1].x) * 0.5;
    state.zoomTarget = clamp(pinchState.startZoom + (pinchState.dist - dist) * 0.014, -3.4, 2.8);
    state.orbitYawTarget = pinchState.startYaw + (cx - pinchState.cx) * 0.008;
    return;
  }
  if (!mouseDown) {
    if (state.sealed) {
      canvas.style.cursor = introParticles.chargeTarget >= 0.45 ? 'pointer' : 'crosshair';
      return;
    }
    if (!state.intro && !isAnyModalOpen()) {
      const r = rayFromClient(e.clientX, e.clientY);
      const pIdx = photos.pick(r);
      photos.setHovered(pIdx);
      const gHit = pIdx < 0 ? gifts.pick(r) : null;
      canvas.style.cursor = (pIdx >= 0 || gHit) ? 'pointer' : 'crosshair';
    }
    return;
  }
  mouseDown.moved = Math.max(mouseDown.moved, Math.hypot(e.clientX - mouseDown.x, e.clientY - mouseDown.y));
  const unit = Math.min(W, H) * 0.12;
  const t = performance.now() / 1000;
  const d = mouseCircle.push(e.clientX / unit, e.clientY / unit, t);
  state.mouseTrail.push({ x: e.clientX, y: e.clientY, t });
  if (d) {
    if (state.sealed) {
      introParticles.addSwirl(d);
      audio.playChime(introParticles.chargeTarget);
      syncOpeningMeter();
    } else {
      tree.addGrowth(Math.abs(d) / TAU / TUNING.turnsToGrow, Math.sign(d));
      tree.addSpin(d * 0.6);
      state.mouseRotT = t;
      audio.playChime(tree.target);
      aurora.pulse(0.35);
    }
  }
});
const endPointer = (e) => {
  activePointers.delete(e.pointerId);
  if (activePointers.size < 2) pinchState = null;
  if (mouseDown && mouseDown.moved < 10 && performance.now() - mouseDown.t < 350 && !isAnyModalOpen()) {
    if (state.sealed) {
      if (introParticles.chargeTarget >= 0.45) revealChristmasWorld();
      mouseDown = null;
      return;
    }
    const r = rayFromClient(e.clientX, e.clientY);
    if (!state.intro) {
      const pIdx = photos.pick(r);
      if (pIdx >= 0) {
        showPhoto(pIdx);
      } else {
        const gHit = gifts.pick(r);
        if (gHit) {
          showMemoryGift(gHit);
        } else {
          dropGift(e.clientX / W, e.clientY / H);
        }
      }
    }
  }
  mouseDown = null;
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', (e) => {
  activePointers.delete(e.pointerId);
  if (activePointers.size < 2) pinchState = null;
  mouseDown = null;
});
canvas.addEventListener('wheel', (e) => {
  if (state.intro || isAnyModalOpen()) return;
  e.preventDefault();
  state.zoomTarget = clamp(state.zoomTarget + e.deltaY * 0.004, -3.4, 2.8);
}, { passive: false });

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    ['photoModal', 'giftModal', 'letterModal', 'wishModal'].forEach(closeModal);
    return;
  }
  if ($('photoModal').classList.contains('open')) {
    if (e.key === 'ArrowLeft') showPhoto(state.currentPhotoIdx - 1);
    if (e.key === 'ArrowRight') showPhoto(state.currentPhotoIdx + 1);
    return;
  }
  if (state.intro || isAnyModalOpen()) return;
  if (e.code === 'KeyS') state.keys.s = true;
  if (e.code === 'KeyG') state.keys.g = true;
  if (e.repeat) return;
  if (e.code === 'Space') { e.preventDefault(); dropGift(0.25 + Math.random() * 0.5, 0.25 + Math.random() * 0.2, true); }
  if (e.code === 'KeyR') resetAll();
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'KeyS') state.keys.s = false;
  if (e.code === 'KeyG') state.keys.g = false;
});

/* ---------- overlay drawing ---------- */
function drawTrail(tr, t, life) {
  if (tr.length < 2) return;
  octx.lineCap = 'round';
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 1; i < tr.length; i++) {
      const a = 1 - (t - tr[i].t) / life;
      if (a <= 0) continue;
      octx.strokeStyle = pass === 0 ? `rgba(255,196,110,${a * 0.18})` : `rgba(255,244,218,${a * 0.78})`;
      octx.lineWidth = pass === 0 ? 4 + a * 12 : 0.8 + a * 2.4;
      octx.beginPath();
      octx.moveTo(tr[i - 1].x, tr[i - 1].y);
      octx.lineTo(tr[i].x, tr[i].y);
      octx.stroke();
    }
  }
}

function drawOverlay() {
  octx.setTransform(odpr, 0, 0, odpr, 0, 0);
  octx.clearRect(0, 0, W, H);
  octx.globalCompositeOperation = 'lighter';
  const mt = state.mouseTrail;
  const tm = performance.now() / 1000;
  while (mt.length && tm - mt[0].t > 0.5) mt.shift();
  drawTrail(mt, tm, 0.5);
  state.ripples = state.ripples.filter((r) => tm - r.t < 0.6);
  for (const r of state.ripples) {
    const k = (tm - r.t) / 0.6;
    octx.strokeStyle = `rgba(255,226,184,${(1 - k) * 0.8})`;
    octx.lineWidth = 2 * (1 - k) + 0.5;
    octx.beginPath(); octx.arc(r.x, r.y, 8 + k * 46, 0, TAU); octx.stroke();
  }
  octx.globalCompositeOperation = 'source-over';
}

/* ---------- UI sync ---------- */
const ui = { pct: '', grow: false, snow: false };
function syncUI(t, sprinkling) {
  const pct = `${Math.round(tree.target * 100)}%`;
  if (pct !== ui.pct) {
    ui.pct = pct;
    $('growPct').textContent = pct;
    $('growBar').style.width = pct;
  }
  const rotating = t - state.mouseRotT < 0.25 || state.autoGrow || state.keys.g || state.auto?.phase === 'grow';
  if (rotating !== ui.grow) { ui.grow = rotating; document.querySelector('.g-card[data-g="grow"]').classList.toggle('active', rotating); }
  if (sprinkling !== ui.snow) { ui.snow = sprinkling; document.querySelector('.g-card[data-g="snow"]').classList.toggle('active', sprinkling); }
}

/* ---------- main loop ---------- */
let last = performance.now();
const t0 = last;
let ftAvg = 16, perfCheck = 0;

function frame(now = performance.now()) {
  const rawDt = (now - last) / 1000;
  last = now;
  const dt = Math.min(0.05, Math.max(0, rawDt));
  const t = (now - t0) / 1000;

  if (state.auto && !state.intro) runAuto(dt);
  if (state.autoGrow) {
    if (tree.target < 1) tree.addGrowth(dt * 0.17, 1);
    else if (!state.intro) state.autoGrow = false;
  }
  if (state.keys.g) tree.addGrowth(dt * 0.25, 1);

  const sprinkling = Boolean(state.keys.s || state.snowDemo > 0 || state.sealed);
  state.snowDemo = Math.max(0, state.snowDemo - dt);
  snow.level = sprinkling ? Math.min(1, snow.level + dt * 0.55) : Math.max(0, snow.level - dt * 0.035);

  if (tree.dGrow > 2e-4) {
    state.trailAcc += dt * 50;
    while (state.trailAcc >= 1) {
      state.trailAcc -= 1;
      fx.emit(tree.headWorld(tmpV), {
        count: 1, speed: 0.25, up: 0.05, color: 0xffffff, color2: tree.p.accent, size: 0.05, sizeVar: 0.06,
        life: 0.9, lifeVar: 0.6, gravity: 0.15, drag: 0.8, spread: 0.04,
      });
    }
  }

  tree.update(dt, t);
  for (let i = dyingTrees.length - 1; i >= 0; i--) {
    const d = dyingTrees[i];
    d.update(dt, t);
    if (d.grow <= 0.002) { d.dispose(); dyingTrees.splice(i, 1); }
  }
  introParticles.update(dt, t);
  if (christmasGroup.visible) {
    photos.update(dt, t, tree.grow, tree.group.rotation.y, camera, tree.scatter);
    aurora.update(dt, t);
    snow.update(dt, t);
    gifts.update(dt);
    updateWishes(dt);
  }
  fx.update(dt);
  treeLight.intensity = christmasGroup.visible ? 6 * tree.glow : 0;

  const px = state.pointer.x;
  state.parallax += ((px - 0.5) * 2 - state.parallax) * (1 - Math.exp(-dt * 1.5));
  state.zoom += (state.zoomTarget - state.zoom) * (1 - Math.exp(-dt * 6));
  state.orbitYaw += (state.orbitYawTarget - state.orbitYaw) * (1 - Math.exp(-dt * 6));
  const dist = Math.max(5.5, camBase.z + state.zoom);
  const yaw = state.orbitYaw + Math.sin(t * 0.07) * 0.03 + state.parallax * 0.04;
  camera.position.set(
    Math.sin(yaw) * dist,
    camBase.y + Math.sin(t * 0.11) * 0.05,
    Math.cos(yaw) * dist,
  );
  camera.lookAt(camTarget);
  world.update(t, tree.glow, camera.position);

  renderer.render(scene, camera);
  drawOverlay();
  syncUI(t, sprinkling);

  if (document.visibilityState === 'visible' && rawDt < 0.25) {
    ftAvg = ftAvg * 0.95 + rawDt * 1000 * 0.05;
    perfCheck += dt;
    if (perfCheck > 3) {
      perfCheck = 0;
      if (ftAvg > 40 && pixelRatio > 1.5) { pixelRatio = Math.max(1.5, pixelRatio - 0.25); resize(); }
    }
  }
}
renderer.setAnimationLoop(frame);
