// Browser speech stack — zero API keys.
// TTS: speechSynthesis (per-character voice assignment).
// ASR: webkitSpeechRecognition (Chrome/Edge). Half-duplex guard lives in the
// cue loop: recognition pauses while TTS speaks, mic re-arms after a tail
// window (eng registry: "AI voice self-triggers cue" rescue).

export function asrSupported() {
  return typeof window !== 'undefined' && ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window);
}

export function pickVoices(characterNames) {
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'));
  const map = {};
  characterNames.forEach((name, i) => {
    map[name] = voices.length ? voices[i % voices.length] : null;
  });
  return map;
}

export function speak(text, voice, { rate = 1 } = {}) {
  return new Promise((resolve) => {
    const synth = window.speechSynthesis;
    const u = new SpeechSynthesisUtterance(text);
    if (voice) u.voice = voice;
    u.rate = rate;
    let settled = false;
    let guard, keepalive;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      clearInterval(keepalive);
      resolve();
    };
    u.onend = finish;
    u.onerror = finish; // degrade silently — rehearsal must never block
    // Chrome wedge #1: onend sometimes never fires. Hard guard scaled to length.
    guard = setTimeout(() => { synth.cancel(); finish(); }, 2500 + text.split(/\s+/).length * 450);
    // Chrome wedge #2: the synth queue silently pauses. Keepalive resume.
    keepalive = setInterval(() => { if (synth.paused) synth.resume(); }, 3000);
    synth.speak(u);
  });
}

export function stopSpeaking() {
  window.speechSynthesis.cancel();
}

/** Continuous recognizer with interim results. onText(fullTranscript, isFinal). */
export function createRecognizer(onText) {
  const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Ctor) return null;
  const rec = new Ctor();
  rec.continuous = true;
  rec.interimResults = true;
  rec.lang = 'en-US';
  let finalText = '';
  let active = false;

  rec.onresult = (e) => {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) finalText += t + ' ';
      else interim += t;
    }
    onText((finalText + interim).trim(), interim === '');
  };
  rec.onend = () => {
    // Chrome stops recognition on its own; auto-restart while armed
    // (eng registry: "StreamDrop → auto-reconnect with session resume").
    // Restart on a delay — a synchronous start() inside onend wedges Chrome.
    if (active) setTimeout(() => { if (active) { try { rec.start(); } catch { /* already starting */ } } }, 150);
  };
  rec.onerror = (e) => {
    // 'no-speech'/'aborted' are routine; onend fires next and restarts.
    if (e.error === 'not-allowed') active = false;
  };

  return {
    start() {
      finalText = '';
      active = true;
      try { rec.start(); } catch { /* already running */ }
    },
    stop() {
      active = false;
      try { rec.stop(); } catch { /* not running */ }
    },
    reset() { finalText = ''; },
  };
}
