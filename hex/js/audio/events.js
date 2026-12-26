'use strict';

// ゲームから音への対応はここに集約。設定は冒険のセーブとは独立に保存する。
(() => {
  const key = 'tdr-hex.audio.v1';
  const settings = { bgm: 58, se: 65, muted: false };
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    for (const id of ['bgm', 'se']) {
      if (Number.isFinite(saved?.[id])) settings[id] = Math.max(0, Math.min(100, saved[id]));
    }
    settings.muted = saved?.muted === true;
  } catch { /* 保存不可でもセッション内では使える */ }

  let ctx, engine;
  const dialog = document.getElementById('sound-settings');
  const mute = document.getElementById('sound-mute');
  const buttons = document.querySelectorAll('.sound-open');
  function refresh(save = true) {
    for (const button of buttons) {
      button.classList.toggle('muted', settings.muted);
      button.title = settings.muted ? '音量設定（ミュート中）' : '音量設定';
      button.setAttribute('aria-label', button.title);
    }
    mute.checked = settings.muted;
    engine?.mix(settings);
    if (!save) return;
    try { localStorage.setItem(key, JSON.stringify(settings)); } catch { /* 任意 */ }
  }

  function unlock() {
    if (!ctx) {
      try {
        ctx = new AudioContext();
        engine = HexAudio.createEngine(ctx, HexAudio.scores, HexAudio.effects);
        engine.mix(settings);
      } catch (error) {
        console.warn('音声を利用できません', error);
        document.getElementById('sound-error').hidden = false;
        document.removeEventListener('click', onClick, true);
        return;
      }
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }

  function onClick(event) {
    if (!event.target.closest('button:enabled, summary')) return;
    unlock();
    if (!settings.muted) engine?.effect('select');
  }
  document.addEventListener('click', onClick, true);
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {});
    else unlock();
  });

  const icon = document.getElementById('sound-icon');
  for (const button of buttons) {
    button.append(icon.content.cloneNode(true));
    button.addEventListener('click', () => dialog.showModal());
  }
  for (const id of ['bgm', 'se']) {
    const slider = document.getElementById('sound-' + id);
    const value = document.getElementById('value-' + id);
    slider.value = settings[id];
    value.value = settings[id] + '%';
    slider.addEventListener('input', () => {
      settings[id] = Number(slider.value);
      value.value = slider.value + '%';
      refresh();
    });
    if (id === 'se') slider.addEventListener('change', () => engine?.effect('select'));
  }
  mute.addEventListener('change', () => {
    settings.muted = mute.checked;
    refresh();
    if (!settings.muted) engine?.effect('select');
  });
  refresh(false);

  document.addEventListener('hex:sound', ({ detail }) => {
    if (!engine) return;
    switch (detail.event) {
      case 'explore':
      case 'battle':
        engine.play(detail.event);
        break;
      case 'victory':
      case 'clear':
        engine.effect('finish');
        engine.play('victory', detail.event === 'victory' ? 'explore' : null);
        break;
      case 'defeat':
        engine.play(null);
        engine.effect('finish');
        break;
      case 'attack': {
        const { magic, enemy, hit, parried, counter } = detail;
        if (magic) engine.effect('spell');
        else if (!enemy || !hit) engine.effect('slash');
        if (parried) engine.effect('parry');
        else if (enemy && hit) engine.effect('hit', magic ? 0.2 : 0);
        if (counter) engine.effect(enemy ? 'slash' : 'hit', 0.12);
        break;
      }
      case 'trap': engine.effect('hit'); break;
      case 'bomb': engine.effect('spell'); break;
      case 'heal':
      case 'flux':
        engine.effect(detail.event);
        break;
    }
  });
})();
