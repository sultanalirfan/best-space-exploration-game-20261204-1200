// HELIOGRAPH — synthesized sound only (WebAudio oscillators, no audio files).
// Everything degrades silently when AudioContext is unavailable.

export function createAudio() {
  const audio = { ctx: null, muted: false, hum: null, humGain: null };
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) audio.ctx = new AC();
  } catch {
    audio.ctx = null;
  }
  return audio;
}

function tone(audio, freq, seconds, type = 'sine', volume = 0.12, when = 0) {
  if (!audio.ctx || audio.muted) return;
  try {
    const t0 = audio.ctx.currentTime + when;
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain).connect(audio.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.05);
  } catch {
    // Sound is garnish; a failure here must never break the game.
  }
}

export const sfx = {
  click(audio) { tone(audio, 660, 0.08, 'square', 0.05); },
  scan(audio) { tone(audio, 880, 0.35, 'sine', 0.1); tone(audio, 1320, 0.3, 'sine', 0.06, 0.08); },
  find(audio) { tone(audio, 523, 0.18, 'sine', 0.1); tone(audio, 784, 0.3, 'sine', 0.1, 0.1); },
  chart(audio) { tone(audio, 392, 0.15, 'triangle', 0.09); tone(audio, 587, 0.25, 'triangle', 0.09, 0.09); },
  relic(audio) {
    [523, 659, 784, 1047].forEach((f, i) => tone(audio, f, 0.4, 'sine', 0.1, i * 0.11));
  },
  alarm(audio) { tone(audio, 220, 0.5, 'sawtooth', 0.06); tone(audio, 185, 0.5, 'sawtooth', 0.06, 0.25); },
  warp(audio) { tone(audio, 300, 0.5, 'sine', 0.1); tone(audio, 900, 0.45, 'sine', 0.07, 0.12); },
  buy(audio) { tone(audio, 740, 0.12, 'triangle', 0.09); tone(audio, 988, 0.2, 'triangle', 0.09, 0.08); },
};

export function setThrustHum(audio, on) {
  if (!audio.ctx || audio.muted) return;
  try {
    if (on && !audio.hum) {
      const osc = audio.ctx.createOscillator();
      const gain = audio.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(52, audio.ctx.currentTime);
      gain.gain.setValueAtTime(0.035, audio.ctx.currentTime);
      osc.connect(gain).connect(audio.ctx.destination);
      osc.start();
      audio.hum = osc;
      audio.humGain = gain;
    } else if (!on && audio.hum) {
      audio.hum.stop();
      audio.hum = null;
      audio.humGain = null;
    }
  } catch {
    audio.hum = null;
  }
}

export function setMuted(audio, muted) {
  audio.muted = muted;
  if (muted && audio.hum) {
    try { audio.hum.stop(); } catch { /* already stopped */ }
    audio.hum = null;
  }
}
