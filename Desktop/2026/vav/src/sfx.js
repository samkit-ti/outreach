// Tiny synthesised sound effects. No audio files.
let ac;

function tone(f, d, type = 'square', v = 0.05, to = null, delay = 0) {
  const t = ac.currentTime + delay;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(v, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(ac.destination);
  o.start(t);
  o.stop(t + d + 0.02);
}

function noise(d, v = 0.08) {
  const n = Math.floor(ac.sampleRate * d);
  const buf = ac.createBuffer(1, n, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = ac.createBufferSource();
  const g = ac.createGain();
  g.gain.value = v;
  src.buffer = buf;
  src.connect(g).connect(ac.destination);
  src.start();
}

export function sfx(name) {
  try {
    ac ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    switch (name) {
      case 'jump': tone(380, 0.09, 'square', 0.03, 620); break;
      case 'grab': tone(240, 0.05, 'triangle', 0.06); break;
      case 'swing': tone(260, 0.08, 'sawtooth', 0.03, 120); break;
      case 'clang': tone(1400, 0.12, 'square', 0.04, 900); tone(2100, 0.08, 'triangle', 0.04); break;
      case 'hit': noise(0.08, 0.07); tone(180, 0.1, 'square', 0.04, 90); break;
      case 'hurt': tone(170, 0.22, 'sawtooth', 0.06, 70); break;
      case 'crumble': noise(0.3, 0.09); break;
      case 'pickup': tone(660, 0.08, 'sine', 0.06); tone(990, 0.12, 'sine', 0.06, null, 0.08); break;
      case 'gate': tone(110, 0.2, 'square', 0.05, 70); break;
      case 'tick': tone(900, 0.03, 'square', 0.02); break;
      case 'wake': tone(70, 0.5, 'sawtooth', 0.07, 140); noise(0.25, 0.05); break;
      case 'ok': [523, 659, 784].forEach((f, i) => tone(f, 0.16, 'sine', 0.06, null, i * 0.1)); break;
      case 'bad': tone(200, 0.3, 'triangle', 0.06, 110); break;
      case 'die': tone(300, 0.6, 'sawtooth', 0.06, 50); break;
      case 'win': [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, 'sine', 0.06, null, i * 0.16)); break;
      default: break;
    }
  } catch (e) { /* audio is optional */ }
}
