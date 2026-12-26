'use strict';

// 楽曲は初回操作時に一度だけ合成。反復・切替は AudioContext の時計に任せる。
const HexAudio = {};

// ノイズ生成で本体の乱数列を進めない。
HexAudio.random = (() => {
  let seed = 112;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
})();

HexAudio.render = async function (score) {
  const rate = 32000;
  const intro = Math.round((score.intro || 0) * rate);
  const frames = intro + Math.round(score.duration * rate);
  const ctx = new OfflineAudioContext(2, frames, rate);
  score.play(HexAudio.instruments(ctx, ctx.destination));
  return ctx.startRendering();
};

HexAudio.createEngine = function (ctx, scores, effects) {
  const master = ctx.createGain();
  master.gain.value = 0;
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.knee.value = 8;
  limiter.ratio.value = 10;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.18;
  master.connect(limiter).connect(ctx.destination);

  // ステレオの残響はループの外で生成し、小節をまたいで自然に減衰させる。
  const room = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 2.8), ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = room.getChannelData(ch);
    for (let i = Math.floor(ctx.sampleRate * 0.035); i < data.length; i++) {
      data[i] = (HexAudio.random() * 2 - 1) * (1 - i / data.length) ** 3;
    }
  }
  function bus(wet) {
    const input = ctx.createGain();
    const volume = ctx.createGain();
    const reverb = ctx.createConvolver();
    const send = ctx.createGain();
    reverb.buffer = room;
    send.gain.value = wet;
    input.connect(volume).connect(master);
    input.connect(send).connect(reverb).connect(volume);
    return { input, volume };
  }
  const music = bus(0.42);
  const sfx = bus(0.23);
  const kit = HexAudio.instruments(ctx, sfx.input);
  const buffers = {};
  for (const [name, score] of Object.entries(scores)) {
    buffers[name] = HexAudio.render(score).catch(error => {
      console.warn('BGMを合成できませんでした', name, error);
      return null;
    });
  }

  let active = null;
  let request = 0;
  function fadeOut(time) {
    if (!active) return;
    const { source, gain } = active;
    source.onended = null;
    gain.gain.setTargetAtTime(0, time, 0.018);
    source.stop(time + 0.1);
    active = null;
  }

  async function play(name, next = null) {
    const id = ++request;
    if (!name) return fadeOut(ctx.currentTime);
    const buffer = await buffers[name];
    if (id !== request) return; // 合成中に別の場面へ移った
    if (!buffer) {
      fadeOut(ctx.currentTime);
      if (next) play(next);
      return;
    }
    const score = scores[name];
    let time = ctx.currentTime + 0.005;
    if (score.quantize && active?.grid) {
      const { start, grid } = active;
      time = start + Math.ceil((time - start) / grid) * grid;
    }
    fadeOut(time);
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = !!score.loop;
    source.loopStart = Math.round((score.intro || 0) * buffer.sampleRate) / buffer.sampleRate;
    source.loopEnd = buffer.duration;
    source.connect(gain).connect(music.input);
    source.onended = () => {
      if (id !== request) return;
      active = null;
      if (next) play(next);
    };
    source.start(time);
    // 丸めたサンプル数に同期し、長時間の反復でも拍からずれないようにする。
    const grid = score.grid && (buffer.duration - source.loopStart) / Math.round(score.duration / score.grid);
    active = { source, gain, start: time, grid };
  }

  const last = new Map();
  function effect(name, delay = 0) {
    const now = ctx.currentTime;
    // 全体攻撃で同じ効果音を対象人数分重ねない。
    if (now - last.get(name) < 0.045) return;
    last.set(name, now);
    effects[name](kit, now + delay);
  }

  function mix({ bgm, se, muted }) {
    const now = ctx.currentTime;
    master.gain.setTargetAtTime(muted ? 0 : 0.88, now, 0.008);
    music.volume.gain.setTargetAtTime(bgm / 100, now, 0.01);
    sfx.volume.gain.setTargetAtTime(se / 100, now, 0.01);
  }
  return { play, effect, mix };
};
