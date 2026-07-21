// Mic level (the 1px baseline in cue mode) + earcons.
// State is never color alone: every cue-state change also fires an earcon (DESIGN.md).

let ctx;
function audioCtx() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  return ctx;
}

export async function createLevelMeter(onLevel) {
  // echoCancellation: the browser's AEC is the whole reason the MVP is desktop web.
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true },
  });
  const ac = audioCtx();
  const src = ac.createMediaStreamSource(stream);
  const analyser = ac.createAnalyser();
  analyser.fftSize = 512;
  src.connect(analyser);
  const buf = new Uint8Array(analyser.frequencyBinCount);
  let raf;
  const tick = () => {
    analyser.getByteTimeDomainData(buf);
    let sum = 0;
    for (const v of buf) { const d = (v - 128) / 128; sum += d * d; }
    onLevel(Math.min(1, Math.sqrt(sum / buf.length) * 4));
    raf = requestAnimationFrame(tick);
  };
  tick();
  return {
    stop() {
      cancelAnimationFrame(raf);
      stream.getTracks().forEach((t) => t.stop());
    },
  };
}

function tone(freq, dur, gainV = 0.06) {
  const ac = audioCtx();
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.frequency.value = freq;
  osc.type = 'sine';
  gain.gain.setValueAtTime(gainV, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + dur);
}

export const earcon = {
  listening() { tone(660, 0.09); },        // your turn
  speaking() { tone(392, 0.07); },         // partner's turn
  fed() { tone(523, 0.06); setTimeout(() => tone(660, 0.06), 80); }, // line fed
  done() { tone(523, 0.1); setTimeout(() => tone(784, 0.14), 110); }, // scene complete
};
