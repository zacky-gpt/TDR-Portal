'use strict';

// t と長さは秒、周波数は Hz。実時間の効果音とオフラインの楽曲で共用する。
HexAudio.instruments = function (ctx, output) {
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = HexAudio.random() * 2 - 1;

  function envelope(t, length, level, attack, hold, pan) {
    const amp = ctx.createGain();
    const stereo = ctx.createStereoPanner();
    stereo.pan.value = pan;
    amp.connect(stereo).connect(output);
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(level, t + attack);
    amp.gain.linearRampToValueAtTime(level * 0.78, t + Math.max(attack, length * hold));
    amp.gain.exponentialRampToValueAtTime(0.00001, t + length);
    return amp;
  }

  function filter(type, hz, q) {
    const node = ctx.createBiquadFilter();
    node.type = type;
    node.frequency.value = hz;
    node.Q.value = q;
    return node;
  }

  function oscillator(type, hz, t, length, dest) {
    const wave = ctx.createOscillator();
    wave.type = type;
    wave.frequency.setValueAtTime(hz, t);
    wave.connect(dest);
    wave.start(t);
    wave.stop(t + length);
    return wave;
  }

  function tone(t, hz, length, level, end = hz, pan = 0, attack = 0.004, hold = 0) {
    const amp = envelope(t, length, level, attack, hold, pan);
    const wave = oscillator('sine', hz, t, length, amp);
    wave.frequency.exponentialRampToValueAtTime(end, t + length * 0.65);
  }

  function air(t, hz, end, length, level, attack = 0.008, pan = 0, hold = 0) {
    const band = filter('bandpass', hz, 1.3);
    band.frequency.setValueAtTime(hz, t);
    band.frequency.exponentialRampToValueAtTime(end, t + length);
    band.connect(envelope(t, length, level, attack, hold, pan));
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    source.connect(band);
    source.start(t, HexAudio.random() * noise.duration);
    source.stop(t + length);
  }

  function strings(t, hz, length, level, pan = 0) {
    const bow = filter('lowpass', 1500, 0);
    bow.frequency.setValueAtTime(1550, t);
    bow.frequency.exponentialRampToValueAtTime(390, t + length * 0.7);
    bow.connect(envelope(t, length, level, 0.021, 0.48, pan));
    oscillator('sawtooth', hz * 0.996, t, length, bow);
    oscillator('sawtooth', hz * 1.004, t + 0.006, length, bow);
    oscillator('triangle', hz / 2, t, length, bow);
    air(t, 1250, 370, 0.12, level * 0.7, 0.015, pan);
  }

  // 母音の共鳴帯を重ね、声部ごとに少し速度の違うビブラートを付ける。
  function choir(t, hz, length, level, pan = 0) {
    const amp = envelope(t, length, level, length * 0.22, 0.62, pan);
    const mouth = filter('bandpass', 630, 3);
    const throat = filter('bandpass', 1030, 5);
    mouth.connect(amp);
    throat.connect(amp);
    for (const detune of [0.995, 1.006]) {
      const voice = oscillator('sawtooth', hz * detune, t, length, mouth);
      voice.connect(throat);
      const depth = ctx.createGain();
      depth.gain.value = 8;
      depth.connect(voice.detune);
      oscillator('sine', 4.7 + pan + (detune - 1) * 55, t, length, depth);
    }
    tone(t, hz, length, level * 0.38, hz, pan, length * 0.23, 0.58);
  }

  function drum(t, hz, level) {
    const wave = oscillator('sine', hz * 3.8, t, 0.65, envelope(t, 0.65, level, 0.003, 0.04, 0));
    wave.frequency.exponentialRampToValueAtTime(hz, t + 0.06);
    wave.frequency.exponentialRampToValueAtTime(hz * 0.68, t + 0.55);
    tone(t, hz * 2.2, 0.39, level * 0.43, hz * 1.45);
    air(t, 1800, 105, 0.32, level * 0.9, 0.002);
  }

  function bell(t, hz, length, level, pan = 0) {
    const partials = [1, 1.497, 2.012, 2.71, 4.08, 5.43];
    partials.forEach((ratio, i) => {
      tone(t, hz * ratio, length / (1 + i * 0.33), level / (1 + i), hz * ratio, pan);
    });
  }
  // 厚い鉄板の非整数倍の共鳴。打点の鋭さは短く、低い響きだけを残す。
  function iron(t, hz, length, level, pan = 0) {
    const modes = [
      // 周波数比、強さ、余韻の長さ
      [1, 0.85, 1], [1.43, 0.61, 0.81], [2.38, 0.52, 0.73],
      [2.41, 0.36, 0.62], [3.84, 0.33, 0.42], [6.12, 0.25, 0.27],
      [8.67, 0.17, 0.18],
    ];
    for (const [ratio, gain, decay] of modes) {
      const pitch = hz * ratio;
      tone(t, pitch, length * decay, level * gain, pitch, pan, 0.002);
    }
    air(t, hz * 7, hz, 0.16, level * 2.1, 0.001, pan);
  }

  // 鈍い衝撃。低域に加えて小さなスピーカーでも残る胴鳴りを作る。
  function impact(t, hz, level) {
    tone(t, hz * 1.32, 0.57, level, hz * 0.76, 0, 0.004, 0.076);
    tone(t, hz * 2.72, 0.3, level * 0.47, hz * 2.08);
    air(t, 520, 110, 0.4, level * 1.65, 0.003, 0, 0.06);
    air(t + 0.009, 1250, 290, 0.18, level * 0.72, 0.002);
  }

  return { tone, air, strings, choir, drum, bell, iron, impact };
};
