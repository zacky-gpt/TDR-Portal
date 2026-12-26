'use strict';

// 冒険や既存の音量設定とは別に、このブラウザの表示設定だけを保存する。
(() => {
  const key = 'tdr-hex.display.v1';
  const dialog = UI.$('sound-settings');
  const system = matchMedia('(prefers-reduced-motion: reduce)');
  const options = dialog.querySelectorAll('input[type=radio]');
  const preview = UI.$('motion-preview');
  let previewTimer;

  for (const button of document.querySelectorAll('.sound-open')) {
    button.append(UI.$('sound-icon').content.cloneNode(true));
    button.addEventListener('click', () => dialog.showModal());
  }

  try {
    const saved = JSON.parse(localStorage.getItem(key));
    for (const input of options) {
      if (saved?.[input.name] === input.value) input.checked = true;
    }
  } catch { /* 読み込めないときは自動・等速 */ }

  function apply(save) {
    const motion = dialog.querySelector('[name=motion]:checked').value;
    const speed = dialog.querySelector('[name=speed]:checked').value;
    const enabled = motion === 'auto' ? !system.matches : motion === 'on';
    document.documentElement.dataset.motion = enabled ? 'on' : 'off';
    UI.battleSpeed = Number(speed);
    document.documentElement.style.setProperty('--battle-speed', speed);
    UI.$('motion-status').textContent = motion === 'auto'
      ? '端末の設定で' + (enabled ? 'オン' : 'オフ')
      : enabled ? '端末の設定に関係なくオン' : '色と数値のみ表示';
    if (save) {
      try { localStorage.setItem(key, JSON.stringify({ motion, speed })); }
      catch { /* 保存できない場合もプレイ中は反映する */ }
    }
  }
  for (const input of options) input.addEventListener('change', () => apply(true));
  system.addEventListener('change', () => apply(false));
  apply(false);

  // 戦闘を開始せずに、選んだ速度で被弾の動きと色を確認できる。
  preview.addEventListener('click', () => {
    clearTimeout(previewTimer);
    preview.classList.remove('took-hit');
    void preview.offsetWidth;
    preview.classList.add('took-hit');
    previewTimer = setTimeout(() => preview.classList.remove('took-hit'), 780 / UI.battleSpeed);
  });
})();
