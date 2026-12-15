/**
 * 温柔的八音盒圣诞音乐与交互音效（纯 Web Audio API 合成，零外部依赖）。
 */
const NOTE_FREQ = {
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.00, A4: 440.00, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.00, B5: 987.77,
  C6: 1046.50, D6: 1174.66, E6: 1318.51, G6: 1567.98,
};

// We Wish You a Merry Christmas（八音盒温柔版，每项：[音名, 拍数, 伴奏低音(可选)]）
const MELODY = [
  ['G4', 1, null],
  ['C5', 1, 'C4'], ['C5', 0.5, null], ['D5', 0.5, null], ['C5', 0.5, null], ['B4', 0.5, null],
  ['A4', 1, 'F4'], ['A4', 1, null], ['A4', 1, null],
  ['D5', 1, 'D4'], ['D5', 0.5, null], ['E5', 0.5, null], ['D5', 0.5, null], ['C5', 0.5, null],
  ['B4', 1, 'G4'], ['G4', 1, null], ['G4', 1, null],
  ['E5', 1, 'E4'], ['E5', 0.5, null], ['F5', 0.5, null], ['E5', 0.5, null], ['D5', 0.5, null],
  ['C5', 1, 'A4'], ['A4', 1, null], ['G4', 0.5, null], ['G4', 0.5, null],
  ['A4', 1, 'F4'], ['D5', 1, 'G4'], ['B4', 1, null],
  ['C5', 2.5, 'C4'], [null, 0.5, null],
  // 第二段：轻柔星光过渡
  ['G4', 1, null],
  ['C5', 1, 'C4'], ['C5', 1, null], ['C5', 1, null],
  ['B4', 2, 'G4'], ['B4', 1, null],
  ['C5', 1, 'A4'], ['B4', 1, null], ['A4', 1, null],
  ['G4', 2, 'E4'], ['D5', 1, null],
  ['E5', 1, 'C4'], ['D5', 1, null], ['C5', 1, null],
  ['G5', 1, 'G4'], ['G4', 1, null], ['G4', 0.5, null], ['G4', 0.5, null],
  ['A4', 1, 'F4'], ['D5', 1, 'G4'], ['B4', 1, null],
  ['C5', 3, 'C4'], [null, 1, null],
];

const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.00, 1046.50, 1174.66, 1318.51];

export class MusicBox {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.playing = false;
    this.muted = false;
    this._timer = null;
    this._step = 0;
    this._lastChime = 0;
  }

  _ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.24;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return true;
  }

  _bell(freq, startTime, duration = 1.6, vol = 0.32) {
    if (!this.ctx || !freq || this.muted) return;
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const ovGain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(vol, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    ovGain.gain.setValueAtTime(0.0001, startTime);
    ovGain.gain.exponentialRampToValueAtTime(vol * 0.14, startTime + 0.01);
    ovGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.45);

    osc.connect(gain);
    overtone.connect(ovGain);
    ovGain.connect(gain);
    gain.connect(this.master);

    osc.start(startTime);
    overtone.start(startTime);
    osc.stop(startTime + duration + 0.05);
    overtone.stop(startTime + duration + 0.05);
  }

  start() {
    if (!this._ensure()) return;
    if (this.playing) return;
    this.playing = true;
    this.muted = false;
    this._scheduleNext();
  }

  stop() {
    this.playing = false;
    clearTimeout(this._timer);
    this._timer = null;
  }

  toggle() {
    if (this.playing) {
      this.stop();
      return false;
    }
    this.start();
    return true;
  }

  _scheduleNext() {
    if (!this.playing || !this.ctx) return;
    const [note, beats, bass] = MELODY[this._step % MELODY.length];
    this._step++;
    const now = this.ctx.currentTime + 0.02;
    const beatMs = 460;
    if (note && NOTE_FREQ[note]) this._bell(NOTE_FREQ[note], now, 1.5, 0.3);
    if (bass && NOTE_FREQ[bass]) this._bell(NOTE_FREQ[bass], now, 1.9, 0.14);
    this._timer = setTimeout(() => this._scheduleNext(), beats * beatMs);
  }

  playChime(progress = 0.5) {
    const nowMs = performance.now();
    if (nowMs - this._lastChime < 130) return;
    this._lastChime = nowMs;
    if (!this._ensure() || this.muted) return;
    const idx = Math.min(PENTATONIC.length - 1, Math.floor(progress * PENTATONIC.length));
    const freq = PENTATONIC[idx] * (0.995 + Math.random() * 0.01);
    this._bell(freq, this.ctx.currentTime, 0.8, 0.14);
  }

  playGiftDrop() {
    if (!this._ensure() || this.muted) return;
    const t = this.ctx.currentTime;
    this._bell(659.25, t, 0.45, 0.18);
    this._bell(880.00, t + 0.07, 0.55, 0.16);
  }

  playGiftOpen() {
    if (!this._ensure() || this.muted) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this._bell(f, t + i * 0.065, 1.1, 0.24);
    });
  }

  playPhotoClick() {
    if (!this._ensure() || this.muted) return;
    const t = this.ctx.currentTime;
    this._bell(987.77, t, 0.55, 0.16);
    this._bell(1318.51, t + 0.06, 0.7, 0.14);
  }

  playComplete() {
    if (!this._ensure() || this.muted) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51, 1567.98].forEach((f, i) => {
      this._bell(f, t + i * 0.09, 1.8, 0.24);
    });
  }

  playWish() {
    if (!this._ensure() || this.muted) return;
    const t = this.ctx.currentTime;
    [587.33, 783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => {
      this._bell(f, t + i * 0.08, 1.5, 0.22);
    });
  }
}
