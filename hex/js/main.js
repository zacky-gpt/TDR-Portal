// ============================================================
// main.js — ゲームループ / イベントハンドラ
// ============================================================
'use strict';

const g = new GameState();

function cue(event, details) {
  document.dispatchEvent?.(new CustomEvent('hex:sound', { detail: { event, ...details } }));
}

// ------------------------------------------------------------
// 起動・画面遷移
// ------------------------------------------------------------
function setupDifficulty() {
  const choices = document.querySelectorAll('input[name="difficulty"]');
  function select(choice) {
    g.hard = choice.value === 'hard';
    UI.$('btn-continue').disabled = !GameState.hasSave(g.hard);
    UI.$('difficulty-note').textContent = g.hard
      ? '敵が強くなります。通常とは別に保存します。'
      : '難易度ごとに冒険を保存します。';
    UI.$('screen-create').querySelector('.hard-label').hidden = !g.hard;
    UI.$('screen-game').classList.toggle('hard-mode', g.hard);
  }
  for (const choice of choices) {
    choice.closest('label').querySelector('small').hidden = !GameState.hasSave(choice.value === 'hard');
    choice.addEventListener('change', () => select(choice));
    if (choice.checked) select(choice);
  }
}

function init() {
  setupDifficulty();
  UI.$('btn-newgame').addEventListener('click', showCreate);
  UI.$('btn-continue').addEventListener('click', () => {
    if (!g.load()) return;
    g.phase = 'explore';
    enterGame();
    UI.log('冒険を再開した。');
    if (!startFloorBoss()) afterEventSettled();
  });
  UI.$('btn-start').addEventListener('click', startNewGame);
  UI.$('modal-close').addEventListener('click', UI.closeModal);
  UI.$('log-toggle').addEventListener('click', toggleLog);

  // コマンドの段数が増えてログが縮んでも最新の行を残す。
  const log = UI.$('log');
  new ResizeObserver(() => {
    if (!log.classList.contains('expanded')) log.scrollTop = log.scrollHeight;
  }).observe(log);

  const partyDetail = UI.$('party-detail');
  UI.$('party').addEventListener('click', (event) => {
    const card = event.target.closest('.party-card');
    if (!card) return;
    partyDetail.dataset.member = card.dataset.member;
    UI.renderPartyDetail(g, Number(card.dataset.member));
    partyDetail.showModal();
  });
  partyDetail.addEventListener('close', () => {
    if (UI.$('modal').classList.contains('on')) return;
    UI.$('party').querySelector('[data-member="' + partyDetail.dataset.member + '"]')?.focus({ preventScroll: true });
  });
  UI.$('party-change-job').addEventListener('click', () => {
    if (g.phase !== 'explore') return;
    partyDetail.close();
    openJobModal(Number(partyDetail.dataset.member));
  });
  UI.$('party-change-row').addEventListener('click', () => {
    if (g.phase === 'explore') toggleRow(Number(partyDetail.dataset.member));
  });

  buildCreateForm();
  UI.show('screen-title');
}

function showCreate() { UI.show('screen-create'); }

// 初期配分はプリセット・自由設定ともに50±20。冒険中の軸変動には適用しない。
const CREATE_MIN = 30;
const CREATE_MAX = 70;
const CREATE_CENTER = 50;
const CREATE_LIMIT = 40;
const CREATE_KEYS = ['T', 'D', 'R'];

function createCost(axes) {
  return CREATE_KEYS.reduce((sum, key) => sum + Math.abs(axes[key] - CREATE_CENTER), 0);
}

// 操作中の軸を除いた残り。入力制限とトラックの表示で共有する。
function createAllowance(axes, key) {
  return CREATE_LIMIT - createCost(axes) + Math.abs(axes[key] - CREATE_CENTER);
}

function buildCreateForm() {
  const box = UI.$('create-rows');
  box.innerHTML = '';
  UI.$('create-limit').textContent = CREATE_LIMIT;
  UI.$('create-limits').textContent = CREATE_MIN + '〜' + CREATE_MAX;
  const defaults = [
    { name: 'Alto', preset: 'fighter', row: 'front' },
    { name: 'Blume', preset: 'thief', row: 'front' },
    { name: 'Ciel', preset: 'mage', row: 'back' },
  ];
  defaults.forEach((d, i) => {
    const row = document.createElement('div');
    row.className = 'create-row';
    let presetBtns = '';
    for (const p of DATA.PRESETS) {
      presetBtns += '<button class="preset-btn" data-i="' + i + '" data-p="' + p.id + '" title="' +
        p.desc + '">' + p.name + '</button>';
    }
    let sliders = '';
    for (const key of CREATE_KEYS) {
      const info = DATA.AXIS_INFO[key];
      const label = '魂' + (i + 1) + ' ' + key;
      const control = (action, text, description) =>
        `<button class="axis-button" data-key="${key}" data-action="${action}"
          aria-label="${label}を${description}">${text}</button>`;
      sliders += `
        <div class="slider-row ax-${key}">
          <span class="sl-pole low ${UI.sc(info.lowKey)}">${info.low}</span>
          ${control('decrease', '−', '1下げる')}
          <span class="axis-track">
            <span class="axis-fence low" aria-hidden="true"></span>
            <span class="axis-fence high" aria-hidden="true"></span>
            <input type="range" aria-label="${label} ${info.lowKey}と${info.highKey}の配分"
              aria-describedby="create-rule cr-cost-${i}" min="${CREATE_MIN}" max="${CREATE_MAX}"
              id="cr-${key}-${i}" data-i="${i}" data-key="${key}" class="axis-slider">
          </span>
          ${control('increase', '＋', '1上げる')}
          <span class="sl-pole high ${UI.sc(info.highKey)}">${info.high}</span>
          <span class="sl-val"><em>${key}</em><b id="cr-val-${key}-${i}"></b><small></small></span>
          ${control('center', '50へ', '中央の50に戻す')}
        </div>`;
    }
    row.innerHTML =
      '<div class="create-head">' +
      '<span class="create-no">' + (i + 1) + '</span>' +
      '<input type="text" aria-label="魂' + (i + 1) + 'の名前" id="cr-name-' + i + '" value="' + d.name + '" maxlength="10">' +
      '<select aria-label="魂' + (i + 1) + 'の隊列" id="cr-row-' + i + '">' +
      '<option value="front"' + (d.row === 'front' ? ' selected' : '') + '>前衛</option>' +
      '<option value="back"' + (d.row === 'back' ? ' selected' : '') + '>後衛</option></select>' +
      '<span class="preset-group">' + presetBtns + '</span>' +
      '</div>' +
      `<div class="create-budget">
        <output id="cr-cost-${i}" aria-label="魂${i + 1}の配分"></output>
        <span class="cost-track" aria-hidden="true"></span>
        <button class="reset-axes" aria-label="魂${i + 1}の初期配分に戻す">初期配分に戻す</button>
      </div>
      <div class="slider-box">${sliders}</div>
      <div class="create-preview" id="cr-prev-${i}"></div>
      <details class="skill-hints">
        <summary>スキル習得のヒント</summary>
        <div id="cr-hints-${i}"></div>
      </details>`;
    box.appendChild(row);
    row.querySelector('.reset-axes').addEventListener('click', () => applyCreatePreset(i, d.preset));
    for (const btn of row.querySelectorAll('.preset-btn')) {
      btn.addEventListener('click', () => applyCreatePreset(i, btn.dataset.p));
    }
    for (const slider of row.querySelectorAll('.axis-slider')) {
      slider.addEventListener('input', () => changeCreateAxis(i, slider.dataset.key, slider.valueAsNumber));
    }
    for (const btn of row.querySelectorAll('.axis-button')) {
      const { key, action } = btn.dataset;
      btn.addEventListener('click', () => {
        const step = action === 'increase' ? 1 : -1;
        changeCreateAxis(i, key, action === 'center' ? CREATE_CENTER : readCreateAxes(i)[key] + step);
      });
    }
    applyCreatePreset(i, d.preset);
  });
}

// 他の2軸の消費量を固定し、操作した軸だけを残りの範囲で止める。
function changeCreateAxis(i, key, value) {
  const available = createAllowance(readCreateAxes(i), key);
  const requested = Math.max(CREATE_MIN, Math.min(CREATE_MAX, value)) - CREATE_CENTER;
  const delta = Math.max(-available, Math.min(available, requested));
  UI.$('cr-' + key + '-' + i).value = CREATE_CENTER + delta;
  updateCreatePreview(i, Math.abs(requested - delta));
}

function applyCreatePreset(i, id) {
  const preset = DATA.PRESETS.find(p => p.id === id);
  for (const key of CREATE_KEYS) UI.$('cr-' + key + '-' + i).value = preset.axes[key];
  updateCreatePreview(i);
}

// 作成画面: スライダーの値からLv1ステータスを即時プレビュー
function readCreateAxes(i) {
  return {
    T: Number(UI.$('cr-T-' + i).value),
    D: Number(UI.$('cr-D-' + i).value),
    R: Number(UI.$('cr-R-' + i).value),
  };
}

function updateCreatePreview(i, shortage = 0) {
  const axes = readCreateAxes(i);
  const used = createCost(axes);
  const cost = UI.$('cr-cost-' + i);
  const budget = cost.parentElement;
  budget.classList.toggle('full', used === CREATE_LIMIT);
  budget.style.setProperty('--spent', (100 * used / CREATE_LIMIT) + '%');
  const status = shortage ? shortage + '点不足' : used === CREATE_LIMIT ? '上限' : '';
  cost.innerHTML = `使用 <b>${used} / ${CREATE_LIMIT}</b>　残り <b>${CREATE_LIMIT - used}</b> <strong>${status}</strong>`;
  for (const btn of document.querySelectorAll('.preset-btn[data-i="' + i + '"]')) {
    const preset = DATA.PRESETS.find(p => p.id === btn.dataset.p);
    const selected = CREATE_KEYS.every(key => axes[key] === preset.axes[key]);
    btn.classList.toggle('selected', selected);
    btn.setAttribute('aria-pressed', String(selected));
  }
  for (const key of CREATE_KEYS) {
    const value = UI.$('cr-val-' + key + '-' + i);
    value.textContent = axes[key];
    value.nextElementSibling.textContent = Math.abs(axes[key] - CREATE_CENTER) + ' pt';
    const row = value.closest('.slider-row');
    row.querySelector('[data-action="decrease"]').disabled = axes[key] === CREATE_MIN;
    row.querySelector('[data-action="increase"]').disabled = axes[key] === CREATE_MAX;
    const available = createAllowance(axes, key);
    const blocked = Math.max(0, CREATE_CENTER - CREATE_MIN - available);
    row.style.setProperty('--blocked', 100 * blocked / (CREATE_MAX - CREATE_MIN) + '%');
  }
  const ch = { level: 1, axes, race: 'human', job: 'novice' };
  const s = Logic.calcStats(ch);
  const hp = Logic.calcMaxHP(ch, s), mp = Logic.calcMaxMP(ch, s);
  const st = (k) => '<span class="' + UI.sc(k) + '">' + k + ' ' + s[k] + '</span>';
  const fit = Object.values(DATA.JOBS)
    .filter(j => j.priority === 2 && Logic.meetsReq(ch, j.req)).map(j => j.name);
  const { tSkill, dSkill, rSkill } = Logic.getSkills(ch);
  const skills = [tSkill, dSkill, rSkill, DATA.JOBS[ch.job].unique];
  UI.$('cr-prev-' + i).innerHTML =
    '<div class="create-stats"><span><b>HP</b> ' + hp + '</span><span><b>MP</b> ' + mp + '</span>' +
    ['STR', 'INT', 'VIT', 'AGI', 'DEX', 'MND'].map(st).join('') + '</div>' +
    '<div>習得済み　<b>' + skills.map(skill => skill.name).join(' / ') + '</b></div>' +
    '<div>転職できる基本職　<span class="prev-jobs">' + (fit.join(' / ') || 'なし') + '</span></div>';

  renderSkillHints(i, skills);
}

// 初期範囲内の習得条件だけを示し、現在の技を強調する。
function renderSkillHints(i, skills) {
  UI.$('cr-hints-' + i).innerHTML = CREATE_KEYS.map(key => {
    const list = key === 'D' ? DATA.DEFENSE_SKILLS : DATA.AXIS_SKILLS[key];
    return '<div class="hint-axis"><b>' + key + '</b>' + list.map((skill, n) => {
      const low = n ? list[n - 1].max + 1 : CREATE_MIN;
      const high = Math.min(skill.max, CREATE_MAX);
      const range = low === high ? low : low + '〜' + high;
      const active = skills.includes(skill) ? ' class="current"' : '';
      return `<span${active}><span>${range}</span> ${skill.name}</span>`;
    }).join('') + '</div>';
  }).join('');
}

function startNewGame() {
  if (GameState.hasSave(g.hard) && !confirm((g.hard ? 'ハード' : '通常') + 'の冒険を上書きします。新しく始めますか？')) return;
  const initialAxes = [0, 1, 2].map(readCreateAxes);
  if (initialAxes.some(axes => createCost(axes) > CREATE_LIMIT)) {
    alert('初期配分は一人' + CREATE_LIMIT + 'ポイント以内にしてください。');
    return;
  }
  g.reset();
  for (let i = 0; i < 3; i++) {
    const ch = GameState.makeCharacter(
      UI.$('cr-name-' + i).value.trim() || 'No.' + (i + 1),
      'balance',
      UI.$('cr-row-' + i).value);
    ch.axes = initialAxes[i];
    GameState.refreshStats(ch, true);
    g.party.push(ch);
  }
  g.phase = 'explore';
  for (const ch of g.party) g.checkUnlocks(ch, m => UI.log(m, 'sys'));
  enterGame();
  UI.log('=== 深淵の迷宮へようこそ ===', 'sys');
  UI.log('寿命 (Life) が尽きる前に B10F の主を討て。');
  g.save();
  showInitialJobGuide();
}

function enterGame() {
  cue('explore');
  UI.show('screen-game');
  renderAll();
  renderExploreCommands();
}

function renderAll(activeIdx) {
  UI.setGamePhase(g.phase);
  UI.renderHeader(g);
  UI.renderParty(g, activeIdx);
  UI.renderEnemies(g);
}

// ------------------------------------------------------------
// 探索フェーズ
// ------------------------------------------------------------
function renderExploreCommands() {
  const { EXPLORE_COST, REST_COST } = DATA.CONST;
  const btns = [
    { id: 'search', label: '探索する', kind: '寿命 −' + EXPLORE_COST, cls: 'primary', onClick: doExplore,
      title: '周囲を調べる。階段は探索2回目から見つかる。' },
    { id: 'rest', label: '休息する', kind: '寿命 −' + REST_COST, onClick: doRest,
      title: '生存者のHPとMPを回復する。回復量は各自のMNDに応じて増える。' },
  ];
  if (g.stairsFound) {
    btns.push({ id: 'descend', label: '▼ 降りる', cls: 'descend', onClick: doDescend });
  }
  btns.push({ id: 'items', label: 'アイテム', onClick: () => openItemMenu(null) });
  UI.renderCommands(btns, 'B' + g.floor + 'F — どうする？ (転職/隊列はキャラ枠から)', true, { menu: 'explore' });
}

function doExplore() {
  if (!g.spendLife(DATA.CONST.EXPLORE_COST)) return gameOver('寿命が尽きた...');
  g.tickTime();
  g.exploreCount++;

  if (!g.stairsFound && Math.random() < (g.exploreCount - 1) * DATA.EXPLORE.stairsPity) {
    g.stairsFound = true;
    UI.log('下り階段を発見した！', 'good');
  }

  const r = Math.random();
  const E = DATA.EXPLORE;
  if (r < E.battle) {
    startBattle(makeEncounter());
  } else if (r < E.battle + E.chest) {
    startChest();
  } else if (r < E.battle + E.chest + E.flux) {
    startFlux();
  } else {
    UI.log('……何も起こらなかった。 (Exp+5)');
    g.gainExp(5, m => UI.log(m, 'good'));
    afterEventSettled();
  }
  g.save();
  UI.renderHeader(g);
}

function doRest() {
  if (!g.spendLife(DATA.CONST.REST_COST)) return gameOver('寿命が尽きた...');
  g.tickTime();
  for (const ch of g.alive()) {
    const rec = Logic.restRecover(ch.stats);
    ch.hp = Math.min(ch.maxhp, ch.hp + rec.hp);
    ch.mp = Math.min(ch.maxmp, ch.mp + rec.mp);
  }
  cue('heal');
  UI.log('安全な場所で休息した。(寿命-' + DATA.CONST.REST_COST + ')');
  g.save();
  renderAll();
  renderExploreCommands();
}

function doDescend() {
  g.floor++;
  g.exploreCount = 0;
  g.stairsFound = false;
  UI.log('=== B' + g.floor + 'F へ降りた ===', 'sys');
  g.save();
  renderAll();
  if (!startFloorBoss()) renderExploreCommands();
}

function startFloorBoss() {
  const bossId = DATA.CONST.BOSS_FLOORS[g.floor];
  if (!bossId || g.bossDefeated[g.floor]) return false;
  UI.log('強大な気配……！', 'bad');
  startBattle([Logic.makeEnemy(bossId, g.floor, 1, g.hard)]);
  return true;
}

// ------------------------------------------------------------
// 磁場変動 (抑えめ仕様: ±3 / 予告して選択制)
// ------------------------------------------------------------
function startFlux() {
  cue('flux');
  const axes = ['T', 'D', 'R'];
  const alive = g.alive();
  g.pendingFlux = {
    axis: axes[Math.floor(Math.random() * 3)],
    delta: (Math.random() < 0.5 ? 1 : -1) * DATA.EXPLORE.fluxAmount,
    memberIdx: g.party.indexOf(alive[Math.floor(Math.random() * alive.length)]),
  };
  const f = g.pendingFlux;
  const ch = g.party[f.memberIdx];
  const next = fluxValue(ch, f);
  const change = fluxDescription(ch, f, next);
  const info = DATA.AXIS_INFO[f.axis];
  const stats = Logic.calcStats({ ...ch, axes: { ...ch.axes, [f.axis]: next } });
  const effects = [info.lowKey, info.highKey].filter(k => stats[k] !== ch.stats[k])
    .map(k => k + ' ' + ch.stats[k] + ' → ' + stats[k]);
  UI.log('磁場変動！ ' + ch.name + ' の' + change, 'flux');
  UI.renderCommands([
    {
      id: 'accept', label: '受け入れる', cls: 'primary', onClick: acceptFlux,
      title: change + '。' + (effects.join('、') || '現在の能力値は変わりません。'),
    },
    {
      id: 'resist', label: '踏ん張る (寿命-' + DATA.EXPLORE.fluxResistCost + ')', onClick: resistFlux,
      title: '寿命を消費して' + f.axis + '軸を' + ch.axes[f.axis] + 'に保つ',
    },
  ], '磁場変動 · ' + ch.name, true, { menu: 'flux' });
  UI.showFlux(ch, f, next, change);
}

// 上限・下限では抽選した変動量と実際の差が異なる。予告と結果は同じ値を示す。
function fluxDescription(ch, f, next) {
  const from = ch.axes[f.axis];
  const delta = next - from;
  if (!delta) return f.axis + '軸 ' + from + '（変化なし）';
  const info = DATA.AXIS_INFO[f.axis];
  const side = delta < 0 ? '左の' + info.lowKey : '右の' + info.highKey;
  return f.axis + '軸 ' + from + ' → ' + next + '（' + (delta > 0 ? '+' : '') + delta + '） ' + side + '側へ';
}

function fluxValue(ch, f) {
  return Math.max(0, Math.min(100, ch.axes[f.axis] + f.delta));
}

function acceptFlux() {
  const f = g.pendingFlux;
  const ch = g.party[f.memberIdx];
  const next = fluxValue(ch, f);
  const change = fluxDescription(ch, f, next);
  ch.axes[f.axis] = next;
  GameState.refreshStats(ch, false);
  g.checkUnlocks(ch, m => UI.log(m, 'good'));
  UI.log(ch.name + ' の' + change, 'flux');
  g.pendingFlux = null;
  g.save();
  renderAll();
  renderExploreCommands();
}

function resistFlux() {
  if (!g.spendLife(DATA.EXPLORE.fluxResistCost)) return gameOver('寿命が尽きた...');
  UI.log('魂を固定し、変動を退けた。');
  g.pendingFlux = null;
  g.save();
  renderAll();
  renderExploreCommands();
}

// ------------------------------------------------------------
// 宝箱
// ------------------------------------------------------------
function startChest() {
  g.chest = { trap: Math.random() < 0.4, inspected: false, revealed: null };
  UI.log('宝箱を発見した！', 'good');
  renderChestCommands();
}

// 生存者の最高値が同じなら残りMP、さらに同じなら隊列順で決める。
function chestActor(key) {
  return g.alive().reduce((best, ch) =>
    !best || ch.stats[key] > best.stats[key] ||
    (ch.stats[key] === best.stats[key] && ch.mp > best.mp) ? ch : best, null);
}

function renderChestCommands() {
  const c = g.chest;
  const safe = c.revealed === false;
  const info = safe ? '罠なし' : c.revealed ? '⚠ 罠がある！' : '罠の有無は不明';
  const cost = DATA.CONST.CHEST_MP;
  function command(id, label, key, onClick, help) {
    const actor = chestActor(key);
    const short = actor.mp < cost;
    return {
      id, label: label + ' (' + key + ')', onClick, disabled: short,
      kind: actor.name + (short ? ' · MP不足' : ' · MP −' + cost),
      title: actor.name + '（' + key + ' ' + actor.stats[key] + '）がMPを' + cost + '消費。' + help,
    };
  }
  const buttons = [];
  if (!c.inspected) buttons.push(command('inspect', '罠探知', 'INT', chestInspect, '罠の有無を一度だけ調べる。'));
  if (!safe) buttons.push(command('disarm', '罠解除', 'DEX', chestDisarm, '解除して開ける。罠がなくてもMPを使い、失敗すると罠が発動。'));
  buttons.push(
    { id: 'force', label: safe ? '開ける' : '強引に開ける', kind: 'MP消費なし', onClick: chestOpen,
      title: safe ? '安全に開けられる。' : '罠があれば必ず発動。' },
    { id: 'leave', label: '立ち去る', onClick: chestIgnore },
  );
  UI.renderCommands(buttons, '宝箱 — ' + info, true, { menu: 'chest' });
}

function payChestMP(key) {
  const actor = chestActor(key);
  const cost = DATA.CONST.CHEST_MP;
  if (!actor || actor.mp < cost) return null;
  actor.mp -= cost;
  UI.log(actor.name + ' が' + (key === 'INT' ? '罠探知' : '罠解除') + '（MP −' + cost + '）');
  return actor;
}

function chestInspect() {
  if (!g.chest || g.chest.inspected) return;
  const actor = payChestMP('INT');
  if (!actor) return;
  g.chest.inspected = true;
  const chance = Math.min(0.95, 0.3 + actor.stats.INT * 0.01);
  if (Math.random() < chance) {
    g.chest.revealed = g.chest.trap;
    UI.log('探知成功。' + (g.chest.trap ? '罠が仕掛けられている！' : '罠はないようだ。'));
  } else {
    UI.log('探知失敗……罠の有無は分からない。');
  }
  g.save();
  renderAll();
  renderChestCommands();
}

function chestDisarm() {
  if (!g.chest || g.chest.revealed === false) return;
  const actor = payChestMP('DEX');
  if (!actor) return;
  if (!g.chest.trap) {
    UI.log('罠はなかった。そのまま開けた。');
    return chestLoot();
  }
  const chance = Math.min(0.95, 0.3 + actor.stats.DEX * 0.01);
  if (Math.random() < chance) {
    UI.log('罠を解除した！', 'good');
    chestLoot();
  } else {
    UI.log('解除失敗！罠が発動した！', 'bad');
    triggerTrap();
    if (checkWipe()) return;
    chestLoot();
  }
}

function chestOpen() {
  if (g.chest.trap) {
    UI.log('罠が発動した！', 'bad');
    triggerTrap();
    if (checkWipe()) return;
  }
  chestLoot();
}

function chestIgnore() {
  UI.log('宝箱を無視して先へ進んだ。');
  g.chest = null;
  renderAll();
  renderExploreCommands();
}

function triggerTrap() {
  cue('trap');
  const alive = g.alive();
  const ch = alive[Math.floor(Math.random() * alive.length)];
  const dmg = 10 + g.floor * 5;
  applyDamage(ch, dmg, '罠');
  renderAll();
}

function recoverLifeFromClock(action) {
  const recovery = DATA.CONST.CLOCK_RECOVERY;
  g.life += recovery;
  UI.log('Clock を' + action + '。時を継ぎ足した…… (寿命+' + recovery + ')', 'good');
}

function chestLoot() {
  if (Math.random() < 0.15) {
    recoverLifeFromClock('見つけた');
  } else {
    const pool = Object.keys(DATA.ITEMS).filter(id => (g.items[id] || 0) < DATA.ITEMS[id].max);
    if (pool.length === 0) {
      UI.log('中身はあったが、これ以上持てない……。');
    } else {
      const id = pool[Math.floor(Math.random() * pool.length)];
      g.items[id] = (g.items[id] || 0) + 1;
      UI.log(DATA.ITEMS[id].name + ' を手に入れた！', 'good');
    }
  }
  g.chest = null;
  g.save();
  renderAll();
  renderExploreCommands();
}

// ------------------------------------------------------------
// 戦闘フェーズ
// ------------------------------------------------------------
function makeEncounter(includeClass2 = true, includeLateClass2 = includeClass2) {
  const table = DATA.FLOOR_TABLE[Math.min(g.floor, 10) - 1];
  // 序盤は敵の特性を1体ずつ学び、深層では組み合わせに対処する。
  const pairChance = Math.min(0.95, (g.floor - 1) * 0.14);
  const count = 1 + (Math.random() < pairChance ? 1 : 0) +
    (g.floor >= 6 && Math.random() < 0.35 ? 1 : 0);
  const ids = Array.from({ length: count }, () => pickRandom(table));
  if (includeClass2 && g.floor >= 6 && count >= 2) {
    const replacement = DATA.LATE_CLASS2_ENCOUNTERS[ids[1]];
    if (includeLateClass2 && replacement && g.floor >= replacement.floor) {
      ids[1] = replacement.id;
    } else {
      ids[0] = DATA.CLASS2_ENCOUNTERS[ids[0]] || ids[0];
      if (ids[0] === 'gate_sentinel' && ids[1] === 'magician') ids[1] = 'lantern_mendicant';
    }
  }
  return ids.map(id => Logic.makeEnemy(id, g.floor, ids.length, g.hard));
}

function startBattle(enemies) {
  cue('battle');
  g.phase = 'battle';
  // 同種の敵は倒れた後も、選択肢・予告・履歴で同じ記号を使う。
  for (const enemy of enemies) {
    const group = enemies.filter(other => other.id === enemy.id);
    if (group.length > 1) enemy.name = DATA.ENEMIES[enemy.id].name + ' ' + String.fromCharCode(65 + group.indexOf(enemy));
  }
  g.battle = { enemies, queue: [], round: 0 };
  UI.log('--- 戦闘開始: ' + enemies.map(e => e.name).join(', ') + ' ---', 'sys');
  for (const enemy of enemies) {
    if (enemy.ai.markedStrike && g.floor >= 8) markStrikeTarget(enemy, 2);
    if (enemy.ai.ward) enemy.ward = true;
  }
  renderAll();
  startRound();
}

function startRound() {
  const b = g.battle;
  if (!b) return;
  b.round++;
  if (b.round > 1) g.tickTime(); // バフ/CDはラウンド経過で進む (探索と同じ時計)
  const units = [];
  for (const ch of g.alive()) units.push(ch);
  for (const e of b.enemies) if (e.hp > 0) units.push(e);
  units.sort((a, b2) => b2.stats.AGI - a.stats.AGI);
  b.queue = units;
  processQueue();
}

// シミュレーターでは画面設定を読み込まないため、従来の等速を使う。
function battleDelay(ms) {
  return ms / (UI.battleSpeed || 1);
}

function processQueue() {
  const b = g.battle;
  if (!b) return;
  if (checkBattleEnd()) return;
  const unit = b.queue.shift();
  if (!unit) return startRound();
  if (unit.hp <= 0) return processQueue();
  if (unit.isEnemy) {
    renderAll();
    UI.showEnemyTurn?.(b.enemies.indexOf(unit));
    UI.renderCommands([], unit.name + ' の手番');
    setTimeout(() => { if (g.battle === b) enemyAct(unit); }, battleDelay(320));
  } else {
    unit.stance = null; // 防御姿勢は自分の手番開始で解除
    if (unit.iaiTarget != null) {
      const target = b.enemies[unit.iaiTarget];
      delete unit.iaiTarget;
      const skill = DATA.JOBS[unit.job].unique;
      return execAttack(unit, target?.hp > 0 ? target : aliveEnemies()[0], { ...skill, label: '居合' });
    }
    renderAll(g.party.indexOf(unit));
    renderBattleCommands(unit);
  }
}

// ---- プレイヤーの手番 ----
// 敵1体のときコマンドに命中率を添える (複数時は対象選択画面で表示)
function hitPct(ch, opts) {
  const es = aliveEnemies();
  if (es.length !== 1) return '';
  return ' 命中' + Math.round(Logic.hitChance(ch, es[0], opts) * 100) + '%';
}

function renderBattleCommands(ch) {
  const sk = Logic.getSkills(ch);
  const job = DATA.JOBS[ch.job];
  const uq = job.unique;
  const cdLeft = ch.cd[uq.id] || 0;
  const normalOpts = { atkType: 'normal', pwr: 1.0, label: '通常攻撃' };
  const tOpts = { atkType: sk.tSkill.atkType, sure: sk.tSkill.sure, accCap: sk.tSkill.accCap };
  const btns = [
    {
      id: 'normal', label: '通常攻撃' + hitPct(ch, normalOpts), cls: 'primary', kind: '複合', kindClass: 'mixed',
      title: '物理と魔法をT軸で分ける通常攻撃',
      help: 'STRとINTを足した力の60%を、T軸に応じて物理と魔法に分けます。物理は敵のMND、魔法は敵のSTRで別々に防がれ、最後に合計します。',
      onClick: () => selectTarget(ch, t => execAttack(ch, t, normalOpts), normalOpts),
    },
    {
      id: 't', skill: sk.tSkill, label: sk.tSkill.name + ' (MP' + sk.tSkill.mp + ')' + hitPct(ch, tOpts),
      kind: attackKind(sk.tSkill.atkType), kindClass: attackKindClass(sk.tSkill.atkType),
      disabled: ch.mp < sk.tSkill.mp, title: sk.tSkill.desc,
      onClick: () => selectTarget(ch, t => execAxisAttack(ch, t, sk.tSkill), tOpts),
    },
  ];
  // Rスキル
  const r = sk.rSkill;
  if (r.type === 'heal') {
    btns.push({
      id: 'r', skill: r, label: r.name + ' (MP' + r.mp + ')', kind: '回復', kindClass: 'heal',
      disabled: ch.mp < r.mp, title: r.desc,
      onClick: () => selectAlly(ch, a => execHeal(ch, a, r)),
    });
  } else if (r.type === 'buff') {
    btns.push({
      id: 'r', skill: r, label: r.name, kind: '補助', kindClass: 'support', title: r.desc,
      onClick: () => {
        ch.buffs.push({ id: 'focus', name: 'Focus', turns: 2 });
        UI.log(ch.name + ' は精神を統一した。(DEX×1.5・命中+35)');
        afterPlayerAction(ch);
      },
    });
  } else {
    const rOpts = { atkType: r.atkType, sure: r.sure };
    btns.push({
      id: 'r', skill: r, label: r.name + ' (MP' + r.mp + ')' + hitPct(ch, rOpts),
      kind: attackKind(r.atkType), kindClass: attackKindClass(r.atkType),
      disabled: ch.mp < r.mp, title: r.desc,
      onClick: () => selectTarget(ch, t => execAxisAttack(ch, t, r), rOpts),
    });
  }
  // D防御
  const d = sk.dSkill;
  btns.push({
    id: 'defend', skill: d, label: d.name, kind: '防御', kindClass: 'defense',
    title: d.desc + (d.id === 'guard' && (job.passive.cover || job.passive.resolve || job.passive.bash || job.passive.meditate) ? ' ' + job.desc : ''),
    onClick: () => {
      ch.stance = d.id;
      delete ch.meditated;
      delete ch.covered;
      if (d.id === 'evasion') ch.buffs.push({ id: 'evasion', name: 'Evasion', turns: 2 });
      UI.log(ch.name + ' は ' + d.name + ' の構えを取った。');
      afterPlayerAction(ch);
    },
  });
  // ジョブ固有技
  btns.push({
    id: 'unique', skill: uq, label: '★' + uq.name + (cdLeft > 0 ? ' (CD' + cdLeft + ')' : '') +
      (uq.type === 'attack' && uq.target !== 'all' && cdLeft === 0
        ? hitPct(ch, { atkType: uq.atkType, sure: uq.sure }) : ''),
    cls: 'unique', kind: uniqueKind(uq), kindClass: uniqueKindClass(uq),
    disabled: cdLeft > 0, title: uq.desc + '（CD ' + uq.cd + '）',
    onClick: () => execUnique(ch, uq),
  });
  btns.push({
    id: 'items', label: 'アイテム', kind: '道具', kindClass: 'item',
    help: '所持している道具を使います。戦闘中は手番を消費します。',
    onClick: () => openItemMenu(ch),
  });
  const isBoss = g.battle.enemies.some(e => e.boss);
  btns.push({
    id: 'run', label: '逃走', kind: '補助', kindClass: 'support', disabled: isBoss,
    title: isBoss ? 'ボスからは逃げられない' : 'AGIが高いほど成功しやすい。',
    onClick: () => tryRun(ch),
  });
  const effects = Object.values(ch.ready || {});
  if (Logic.hasBuff(ch, 'dance')) effects.push('鼓舞');
  if (Logic.hasBuff(ch, 'focus')) effects.push('集中');
  const caption = '▶ ' + ch.name + ' の手番' + (effects.length ? ' · ' + effects.join(' / ') : '');
  UI.renderCommands(btns, caption, true, { menu: 'battle', actor: ch });
}

function attackKind(atkType) {
  if (atkType === 'phys') return '物理';
  if (atkType === 'mag') return '魔法';
  return '複合';
}

function attackKindClass(atkType) {
  if (atkType === 'phys') return 'physical';
  if (atkType === 'mag') return 'magic';
  return 'mixed';
}

function uniqueKind(uq) {
  if (uq.type === 'healAll') return '回復';
  if (uq.type === 'buff') return '補助';
  return attackKind(uq.atkType);
}

function uniqueKindClass(uq) {
  if (uq.type === 'healAll') return 'heal';
  if (uq.type === 'buff') return 'support';
  return attackKindClass(uq.atkType);
}

function aliveEnemies() { return g.battle.enemies.filter(e => e.hp > 0); }

function selectTarget(ch, cb, opts) {
  const es = aliveEnemies();
  if (es.length === 1) return cb(es[0]);
  const btns = es.map(e => ({
    id: String(g.battle.enemies.indexOf(e)), target: e, label: e.name + ' (' + e.hp + '/' + e.maxhp + ')' +
      (opts ? ' 命中' + Math.round(Logic.hitChance(ch, e, opts) * 100) + '%' : ''),
    onClick: () => cb(e),
  }));
  btns.push({ id: 'cancel', label: 'キャンセル', onClick: () => renderBattleCommands(ch) });
  UI.renderCommands(btns, '対象を選択', false, { menu: 'enemy' });
}

function selectAlly(ch, cb, includeDead) {
  const list = g.party.filter(c => includeDead ? true : c.hp > 0);
  const btns = list.map(a => ({
    id: String(g.party.indexOf(a)), target: a, label: a.name + ' (HP' + Math.max(0, a.hp) + '/' + a.maxhp + ')',
    onClick: () => cb(a),
  }));
  btns.push({ id: 'cancel', label: 'キャンセル', onClick: () => (g.phase === 'battle' && ch) ? renderBattleCommands(ch) : renderExploreCommands() });
  UI.renderCommands(btns, '対象を選択', false, { menu: 'ally' });
}

// 次の攻撃まで保持する効果。重複せず、戦闘終了・戦闘不能時に解除する。
function prepareStrike(ch, id, label) {
  ch.ready ??= {};
  if (!ch.ready[id]) UI.log(ch.name + '：' + label, 'good');
  ch.ready[id] = label;
}

function restoreSkillHP(ch, amount) {
  const gain = Math.min(amount, ch.maxhp - ch.hp);
  ch.hp += gain;
  if (gain > 0 && DATA.JOBS[ch.job].passive.blessing) prepareStrike(ch, 'blessing', '次の物理技を強化');
  return gain;
}

function restoreMP(ch, amount) {
  const gain = Math.min(ch.maxmp - ch.mp, amount);
  if (gain > 0) {
    ch.mp += gain;
    UI.log(ch.name + ' MP+' + gain, 'good');
  }
}

// 敵の通常・物理行動の対象を決める。連牙は一連の攻撃を引き受ける。
function coverTarget(target) {
  if (!target || target.hp <= 0) return target;
  const lancer = g.alive().find(c => c.stance === 'intercept');
  const guard = lancer || g.alive().find(c => c !== target && c.stance === 'guard'
    && DATA.JOBS[c.job].passive.cover && !c.covered);
  if (!guard || guard === target) return target;
  guard.covered = true;
  UI.log(guard.name + ' が ' + target.name + ' をかばった！', 'good');
  return guard;
}

function onEnemyStrike(target, opts, result) {
  const passive = DATA.JOBS[target.job].passive;
  if (result.evaded) {
    if (target.stance === 'evasion') prepareStrike(target, 'precision', '次の攻撃の会心+20');
    if (passive.riposte) prepareStrike(target, 'riposte', '次の攻撃魔法を強化');
    if (passive.rhythm && target.rhythmRound !== g.battle.round) {
      target.rhythmRound = g.battle.round;
      for (const ch of g.alive()) restoreMP(ch, passive.rhythm);
    }
  } else if (result.hit) {
    if (passive.absorb) restoreMP(target, Math.min(6, Math.floor(Math.min(result.dmg, target.hp) * passive.absorb)));
    if (target.stance === 'parry' && opts.atkType !== 'mag') prepareStrike(target, 'parry', '次の攻撃の命中+25');
    if (target.stance === 'guard') {
      if (passive.resolve) prepareStrike(target, 'resolve', '次の攻撃は必中');
      if (passive.meditate && !target.meditated) {
        target.meditated = true;
        restoreMP(target, passive.meditate);
      }
    }
  }
  if (target.stance === 'intercept' && opts.atkType !== 'mag') {
    target.stance = null;
    // 敵の一撃を回避した場合も迎撃は成立する。
    if (result.evaded) result.counter = Math.floor(target.stats.VIT * passive.bash);
    result.counterLabel = '迎撃';
  }
}

function resolveCombatAttack(attacker, defender, opts) {
  const result = Logic.resolveAttack(attacker, defender, opts);
  const magic = opts.atkType === 'mag';
  cue('attack', {
    enemy: !!attacker.isEnemy, magic, hit: result.hit, counter: result.counter,
    parried: result.hit && !magic && defender.stance === 'parry',
  });
  return result;
}

// 回避と攻撃元を必ず続けて表示する。反撃は元の攻撃と逆向きの別の結果。
function logStrike(attacker, target, label, result) {
  UI.log(attacker.name + ' の' + label + ' → ' + target.name, attacker.isEnemy ? 'bad' : '');
  if (result.evaded) UI.log(target.name + ' は攻撃を回避した！', target.isEnemy ? '' : 'good');
  for (const line of result.log) UI.log(line);
}

function applyCounter(attacker, target, result) {
  if (result.counter) applyDamage(attacker, result.counter, target.name + ' の' + (result.counterLabel || '反撃'));
}

function resolvePlayerAttack(ch, target, opts) {
  const res = resolveCombatAttack(ch, target, opts);
  if (ch.ready) {
    delete ch.ready.resolve;
    delete ch.ready.precision;
    delete ch.ready.parry;
    delete ch.ready.rage;
    if (opts.atkType === 'phys') delete ch.ready.blessing;
    if (opts.atkType === 'mag' && !opts.moreHits) delete ch.ready.riposte;
  }
  if (opts.atkType === 'mag' && res.dmg > 0) {
    const ward = aliveEnemies().find(enemy => enemy.ward);
    if (ward) {
      ward.ward = false;
      res.dmg = Math.max(1, Math.floor(res.dmg * (1 - ward.ai.ward)));
      res.log.push(ward.name + ' の結界が魔法を弱めて消えた！');
    }
  }
  if (target.ai?.heal && opts.atkType !== 'mag' && res.dmg > 0) {
    const guard = aliveEnemies().find(enemy => enemy.ai.cover);
    if (guard) {
      res.dmg = Math.max(1, Math.floor(res.dmg * guard.ai.cover));
      res.log.push(guard.name + ' が ' + target.name + ' をかばった！');
    }
  }
  logStrike(ch, target, opts.label || '攻撃', res);
  if (res.evaded && DATA.JOBS[ch.job].passive.rage) prepareStrike(ch, 'rage', '次の一撃の命中+30');
  return res;
}

function execAttack(ch, target, opts) {
  const res = resolvePlayerAttack(ch, target, opts);
  if (res.hit) applyDamage(target, res.dmg);
  applyCounter(ch, target, res);
  afterPlayerAction(ch, opts.label || '攻撃', res.counter);
}

function execAxisAttack(ch, target, skill) {
  ch.mp -= skill.mp;
  execAttack(ch, target, {
    atkType: skill.atkType, pwr: skill.pwr, sure: skill.sure,
    accCap: skill.accCap, base: skill.base, label: skill.name,
  });
}

function execHeal(ch, ally, skill) {
  cue('heal');
  ch.mp -= skill.mp;
  const amount = restoreSkillHP(ally, Logic.healAmount(ch));
  UI.log(ch.name + ' の ' + skill.name + '！ ' + ally.name + ' のHPが ' + amount + ' 回復。', 'good');
  afterPlayerAction(ch);
}

function execUnique(ch, uq) {
  if (ch.cd[uq.id] > 0) return;
  if (uq.type === 'buff') {
    ch.cd[uq.id] = uq.cd;
    if (uq.id === 'intercept') {
      ch.stance = 'intercept';
      UI.log(ch.name + ' は迎撃陣を展開した！', 'good');
    } else if (uq.id === 'dance') {
      for (const a of g.alive()) a.buffs.push({ id: 'dance', name: 'Dance', turns: uq.dur });
      UI.log(ch.name + ' の鼓舞の舞！ 命中+25・回避+10（3ラウンド）', 'good');
    } else if (uq.id === 'guts') {
      ch.buffs.push({ id: 'guts', name: 'Guts', turns: uq.dur + 1 });
      UI.log(ch.name + ' は食いしばりの構え！ (' + uq.dur + 'T)', 'good');
    } else if (uq.id === 'ironwall') {
      for (const a of g.alive()) a.buffs.push({ id: 'ironwall_party', name: 'IronWall', turns: uq.dur + 1 });
      UI.log(ch.name + ' の鉄壁！パーティの被ダメージ50%カット (' + uq.dur + 'T)', 'good');
    } else if (uq.id === 'mantra') {
      for (const a of g.alive()) a.buffs.push({ id: 'mantra_party', name: 'Mantra', turns: uq.dur + 1 });
      UI.log(ch.name + ' の真言！パーティの被ダメージ40%カット (' + uq.dur + 'T)', 'good');
    }
    afterPlayerAction(ch);
  } else if (uq.type === 'healAll') {
    cue('heal');
    ch.cd[uq.id] = uq.cd;
    const jm = (DATA.JOBS[ch.job].passive.heal || 1);
    UI.log(ch.name + ' の' + uq.name + ' → 生存中の味方全員', 'good');
    for (const a of g.alive()) {
      const hp = restoreSkillHP(a, Math.floor(a.maxhp * uq.ratio * jm));
      const mp = Math.min(a.maxmp - a.mp, uq.mpGain || 0);
      a.mp += mp;
      UI.log(a.name + ' HP+' + hp + (uq.mpGain ? ' MP+' + mp : ''), 'good');
    }
    afterPlayerAction(ch);
  } else if (uq.target === 'all') {
    ch.cd[uq.id] = uq.cd;
    let pwr = uq.pwr;
    if (uq.id === 'release') {
      const cost = Math.min(ch.mp, 10);
      ch.mp -= cost;
      pwr += cost * 0.07;
      UI.log(ch.name + ' の魔力解放 MP−' + cost);
    }
    for (const e of aliveEnemies()) {
      const res = resolvePlayerAttack(ch, e, { atkType: uq.atkType, pwr, sure: true, label: uq.name });
      applyDamage(e, res.dmg);
    }
    afterPlayerAction(ch, uq.name);
  } else {
    selectTarget(ch, t => {
      ch.cd[uq.id] = uq.cd;
      if (uq.id === 'iai') {
        ch.iaiTarget = g.battle.enemies.indexOf(t);
        UI.log(ch.name + ' は ' + t.name + ' に居合の構え。次の手番に抜刀！');
        return afterPlayerAction(ch);
      }
      const hits = uq.hits || 1;
      let counter = 0;
      for (let i = 0; i < hits && t.hp > 0 && ch.hp > 0; i++) {
        const res = resolvePlayerAttack(ch, t, {
          atkType: uq.atkType, pwr: uq.pwr, base: uq.base, sure: uq.sure, critBonus: uq.critBonus, forceCrit: uq.forceCrit,
          label: hits > 1 ? uq.name + '（' + (i + 1) + '/' + hits + '）' : uq.name, moreHits: i + 1 < hits,
        });
        if (res.hit) {
          applyDamage(t, res.dmg);
          if (uq.id === 'crusade') {
            cue('heal');
            const gains = g.alive().map(a => a.name + ' HP+' + restoreSkillHP(a, Math.floor(a.maxhp * 0.15)));
            UI.log('聖戦の回復　' + gains.join(' / '), 'good');
          }
        }
        applyCounter(ch, t, res);
        counter += res.counter || 0;
      }
      afterPlayerAction(ch, uq.name, counter);
    }, { atkType: uq.atkType, sure: uq.sure });
  }
}

function tryRun(ch) {
  const pAGI = g.alive().reduce((s, c) => s + c.stats.AGI, 0) / g.alive().length;
  const eAGI = aliveEnemies().reduce((s, e) => s + e.stats.AGI, 0) / aliveEnemies().length;
  const chance = Math.max(0.1, Math.min(0.95, 0.5 + (pAGI - eAGI) * 0.02));
  if (Math.random() < chance) {
    UI.log('うまく逃げ出した！', 'good');
    endBattle(false);
  } else {
    UI.log('逃げられなかった！', 'bad');
    afterPlayerAction(ch);
  }
}

function afterPlayerAction(ch, attackLabel, counter = 0) {
  renderAll();
  const battle = g.battle;
  if (attackLabel && battle && UI.showPartyImpact) {
    UI.renderCommands([], ch.name + ' の' + attackLabel + (counter ? ' → 反撃を受けた！' : ''));
    if (counter) UI.showPartyImpact(g.party.indexOf(ch), counter);
    setTimeout(() => { if (g.battle === battle) finishPlayerAction(ch); }, battleDelay(counter ? 950 : 350));
    return;
  }
  finishPlayerAction(ch);
}

function finishPlayerAction(ch) {
  if (checkBattleEnd()) return;
  if (checkWipe()) return;
  // AGI再行動判定
  if (ch.hp > 0 && !ch.stance && ch.iaiTarget == null && Math.random() < Logic.extraActChance(ch)) {
    UI.log('⚡ ' + ch.name + ' は再行動できる！', 'good');
    renderAll(g.party.indexOf(ch));
    renderBattleCommands(ch);
    return;
  }
  processQueue();
}

const pickRandom = (arr) => arr[Math.floor(Math.random() * arr.length)];

function lowestHealth(units) {
  return units.reduce((weakest, unit) => unit.hp / unit.maxhp < weakest.hp / weakest.maxhp ? unit : weakest);
}

function markStrikeTarget(enemy, round) {
  const target = lowestHealth(g.alive());
  enemy.marked = { memberIdx: g.party.indexOf(target), due: round };
  UI.log(enemy.name + ' が ' + target.name + ' に狙いを定めた。第' + round + 'ラウンドに狙撃！', 'bad');
}

// 発動した技は敵の手番を消費する。予告だけなら通常の行動を続ける。
function useEnemyTechnique(enemy, attack) {
  if (enemy.healing) {
    const target = enemy.healing;
    enemy.healing = null;
    if (target.hp > 0) {
      const amount = Math.min(target.maxhp - target.hp, Math.floor(target.maxhp * enemy.ai.heal));
      target.hp += amount;
      cue('heal');
      UI.log(enemy.name + ' の水灯が ' + target.name + ' のHPを ' + amount + ' 回復。', 'bad');
    } else {
      UI.log(enemy.name + ' の回復は対象を失った。');
    }
    return '水灯';
  }

  if (enemy.ai.heal) {
    const target = lowestHealth(aliveEnemies());
    if (target.hp <= target.maxhp * 0.9) {
      enemy.healing = target;
      UI.log(enemy.name + ' が ' + target.name + ' の回復を準備した！', 'bad');
    }
  }

  if (enemy.marked && enemy.marked.due <= g.battle.round) {
    const target = coverTarget(g.party[enemy.marked.memberIdx]);
    enemy.marked = null;
    if (target?.hp > 0) {
      attack(target, { atkType: 'phys', pwr: enemy.ai.markedStrike, base: 'DEX2', label: '紫針' });
    } else {
      UI.log(enemy.name + ' の狙撃は対象を失った。');
    }
    return '紫針';
  }

  if (enemy.ai.markedStrike && !enemy.marked && g.battle.round % 3 === 1) {
    markStrikeTarget(enemy, g.battle.round + 1);
  }
  if (enemy.ai.rune) {
    if (enemy.runeTarget) {
      const target = enemy.runeTarget;
      enemy.runeTarget = null;
      if (target.hp > 0) {
        attack(target, { atkType: 'mag', pwr: enemy.ai.rune, critBonus: 0.15, label: '刻印魔弾' });
      } else {
        UI.log(enemy.name + ' の刻印は対象を失った。');
      }
      return '刻印魔弾';
    }
    if (g.battle.round % 3 === 1) {
      enemy.runeTarget = lowestHealth(g.alive());
      UI.log(enemy.name + ' が ' + enemy.runeTarget.name + ' に刻印を刻んだ！', 'bad');
      return '刻印';
    }
  }

  if (enemy.ai.pounce && g.battle.round % 3 === 1) {
    const target = coverTarget(pickRandom(g.frontRow()));
    for (let hit = 0; hit < 2 && enemy.hp > 0 && target.hp > 0; hit++) {
      attack(target, { atkType: 'phys', pwr: enemy.ai.pounce, label: '熾火の連牙（' + (hit + 1) + '/2）' });
    }
    return '熾火の連牙';
  }

  if (enemy.ai.ward && !enemy.ward && g.battle.round % 3 === 0) {
    enemy.ward = true;
    UI.log(enemy.name + ' が魔法を防ぐ結界を張った。', 'bad');
    return '結界';
  }

  return false;
}

// ---- 敵の手番 ----
function enemyAct(e) {
  const battle = g.battle;
  if (!battle || e.hp <= 0) return processQueue();

  // 対象ごとに連撃を合算。全段回避はダメージ0と区別して表示する。
  const impacts = new Map();
  let strikes = 0;
  function attack(target, opts) {
    const result = resolveCombatAttack(e, target, opts);
    logStrike(e, target, opts.label, result);
    onEnemyStrike(target, opts, result);
    if (result.hit) applyDamage(target, result.dmg);
    applyCounter(e, target, result);
    strikes += result.counter ? 2 : 1;
    const index = g.party.indexOf(target);
    if (result.hit) impacts.set(index, (impacts.get(index) || 0) + result.dmg);
    else if (!impacts.has(index)) impacts.set(index, null);
  }
  const label = useEnemyTechnique(e, attack) || performEnemyAction(e, attack);
  renderAll();
  function finish() {
    if (g.battle === battle && !checkWipe()) processQueue();
  }
  if (!UI.showEnemyImpact) return finish(); // 画面のないシミュレーター
  UI.showEnemyImpact(battle.enemies.indexOf(e), e.name + ' の' + label, impacts);
  setTimeout(finish, battleDelay(strikes > 1 ? 1050 : 780));
}

function performEnemyAction(e, attack) {
  // ---- タメ攻撃の解放 (前ターンに予告済み) ----
  if (e.charging) {
    let tgt = g.party[e.charging.memberIdx];
    if (!tgt || tgt.hp <= 0) { // 狙いが倒れていたら前衛から選び直す
      const front = g.frontRow();
      tgt = front[Math.floor(Math.random() * front.length)];
    }
    e.charging = null;
    tgt = coverTarget(tgt);
    attack(tgt, { atkType: 'phys', pwr: 2.2, label: '渾身の一撃' });
    return '渾身の一撃';
  }

  const ai = e.ai || {};
  if (ai.regen && e.hp < e.maxhp) {
    const amount = Math.min(e.maxhp - e.hp, Math.ceil(e.maxhp * ai.regen));
    e.hp += amount;
    cue('heal');
    UI.log(e.name + ' は再生した。HP+' + amount, 'bad');
  }

  // ---- 全体魔法 / 単体魔法 (必中・回避もカウンターも起きない) ----
  if (ai.magic && Math.random() < ai.magic) {
    const targets = ai.aoe ? g.alive() : [pickRandom(g.alive())];
    const label = ai.aoe ? '滅びの波動' : '魔法弾';
    for (const tgt of targets) attack(tgt, { atkType: 'mag', pwr: ai.magicPwr || 1.2, label });
    return label;
  }

  // ---- タメ開始: 狙いを予告する ----
  if (ai.charge && Math.random() < ai.charge) {
    const tgt = pickRandom(g.frontRow());
    e.charging = { memberIdx: g.party.indexOf(tgt) };
    UI.log('⚠ ' + e.name + ' は大きく力を溜めている…… 狙い: ' + tgt.name, 'bad');
    return '溜め';
  }

  // ---- 物理系: 前衛優先 ----
  const target = coverTarget(pickRandom(g.frontRow()));
  const opts = (ai.strong && Math.random() < ai.strong)
    ? { atkType: 'phys', pwr: 1.6, label: '強撃' }
    : { atkType: 'normal', pwr: 1.0, label: '攻撃' };
  attack(target, opts);
  return opts.label;
}

// ---- ダメージ適用 (Guts判定込み) ----
function applyDamage(unit, dmg, sourceLabel) {
  unit.hp -= dmg;
  UI.log((sourceLabel ? sourceLabel + ' → ' : '') + unit.name + ' に ' + dmg + ' ダメージ', unit.isEnemy ? '' : 'bad');
  if (unit.hp <= 0) {
    if (!unit.isEnemy && Logic.hasBuff(unit, 'guts')) {
      unit.hp = 1;
      UI.log(unit.name + ' は食いしばった！ (HP1)', 'good');
    } else {
      unit.hp = 0;
      if (!unit.isEnemy) clearCombatEffects(unit);
      UI.log(unit.name + ' は倒れた！', unit.isEnemy ? 'good' : 'bad');
    }
  }
}

function checkBattleEnd() {
  if (!g.battle) return true;
  if (aliveEnemies().length) return false;
  if (!checkWipe()) victory();
  return true;
}

function checkWipe() {
  if (g.alive().length === 0) { gameOver('パーティは全滅した……'); return true; }
  return false;
}

function victory() {
  const b = g.battle;
  const exp = b.enemies.reduce((s, e) => s + Logic.expForKill(e.level), 0);
  const wasBossFloor = b.enemies.some(e => e.boss);
  UI.log('--- 勝利！ Exp+' + exp + ' ---', 'good');
  g.gainExp(exp, m => UI.log(m, 'good'));
  // 経験値とレベル回復は従来どおり生存者のみ。復帰はボス撃破・保存より先。
  for (const ch of g.party) {
    if (ch.hp > 0) continue;
    ch.hp = 1;
    UI.log(ch.name + ' は戦闘終了後にHP1で復帰した。', 'good');
  }
  // ドロップ
  if (Math.random() < 0.10) {
    recoverLifeFromClock('拾った');
  } else if (Math.random() < 0.30) {
    const pool = Object.keys(DATA.ITEMS).filter(id => (g.items[id] || 0) < DATA.ITEMS[id].max);
    if (pool.length) {
      const id = pool[Math.floor(Math.random() * pool.length)];
      g.items[id] = (g.items[id] || 0) + 1;
      UI.log(DATA.ITEMS[id].name + ' を拾った！', 'good');
    }
  }
  if (wasBossFloor) {
    g.bossDefeated[g.floor] = true;
    if (g.floor >= DATA.CONST.MAX_FLOOR) return gameClear();
    UI.log('この階層の主を討ち取った！', 'sys');
  }
  endBattle(true);
}

function clearCombatEffects(ch) {
  ch.stance = null;
  delete ch.ready;
  delete ch.iaiTarget;
  delete ch.covered;
  delete ch.rhythmRound;
  delete ch.meditated;
  ch.buffs = ch.buffs.filter(b => b.id !== 'dance');
}

function endBattle(won) {
  cue(won ? 'victory' : 'explore');
  g.battle = null;
  g.phase = 'explore';
  for (const ch of g.party) clearCombatEffects(ch);
  g.save();
  afterEventSettled();
}

// イベント終息後の共通処理: レベルアップのTDR成長選択を消化してから探索に戻る
function afterEventSettled() {
  processGrowthQueue(() => {
    renderAll();
    renderExploreCommands();
  });
}

// ------------------------------------------------------------
// TDR選択成長 (レベルアップごとに任意の軸を±2、または維持)
// ------------------------------------------------------------
function processGrowthQueue(done) {
  if (!g.pendingGrowth || g.pendingGrowth.length === 0) { UI.closeModal(); return done(); }
  const item = g.pendingGrowth[0];
  const ch = g.party[item.memberIdx];
  if (!ch) { g.pendingGrowth.shift(); return processGrowthQueue(done); }
  const step = DATA.CONST.GROWTH_STEP;
  const opts = ['T', 'D', 'R'].flatMap(axis => [{ axis, d: -step }, { axis, d: step }]);
  opts.push({ axis: null, d: 0 });
  showGrowthOptions(ch, opts, o => {
    if (o.axis) {
      ch.axes[o.axis] = Math.max(0, Math.min(100, ch.axes[o.axis] + o.d));
      UI.log(ch.name + ' の ' + o.axis + '軸 → ' + ch.axes[o.axis], 'flux');
      GameState.refreshStats(ch, false);
      g.checkUnlocks(ch, m => UI.log(m, 'good'));
    } else {
      UI.log(ch.name + ' は中庸を保った。');
    }
    g.pendingGrowth.shift();
    g.save();
    renderAll();
    processGrowthQueue(done);
  });
}

function showGrowthOptions(ch, opts, choose) {
  const STEP = DATA.CONST.GROWTH_STEP;
  let html = '<p class="modal-note">' + UI.esc(ch.name) + ' Lv' + ch.level +
    ' — 動かす軸を1つ選ぶ (' + STEP + 'ずつ変化)</p>';
  // 左右対称の2列: 「減る側 ⇔ 増える側」を横に並べて対応関係を見せる
  html += '<div class="growth-grid">';
  for (let iLow = 0; iLow < opts.length - 1; iLow += 2) {
    const key = opts[iLow].axis;
    const info = DATA.AXIS_INFO[key];
    const v = ch.axes[key];
    const iHigh = iLow + 1;
    html +=
      '<button class="growth-pick g-low ' + UI.sc(info.lowKey) + '" data-g="' + iLow + '">' +
      '<b>◀ ' + info.low + '</b><span>' + key + ' ' + v + ' → ' + Math.max(0, v - STEP) + '</span></button>' +
      '<span class="g-axis ax-' + key + '">' + key + '<i>' + v + '</i></span>' +
      '<button class="growth-pick g-high ' + UI.sc(info.highKey) + '" data-g="' + iHigh + '">' +
      '<b>' + info.high + ' ▶</b><span>' + key + ' ' + v + ' → ' + Math.min(100, v + STEP) + '</span></button>';
  }
  html += '</div>';
  const iKeep = opts.length - 1;
  html += '<button class="growth-pick g-keep" data-g="' + iKeep + '"><b>変化なし (中庸を保つ)</b></button>';
  UI.modal('レベルアップ — 魂の成長', html);
  UI.$('modal-close').style.display = 'none'; // 選択必須
  for (const btn of document.querySelectorAll('.growth-pick')) {
    btn.addEventListener('click', () => {
      UI.$('modal-close').style.display = '';
      choose(opts[Number(btn.dataset.g)]);
    });
  }
}

// ------------------------------------------------------------
// アイテム
// ------------------------------------------------------------
function openItemMenu(battleActor) {
  const entries = Object.keys(DATA.ITEMS).filter(id => (g.items[id] || 0) > 0);
  const btns = entries.map(id => ({
    id, label: DATA.ITEMS[id].name + ' ×' + g.items[id],
    title: DATA.ITEMS[id].desc,
    onClick: () => useItem(id, battleActor),
  }));
  if (!entries.length) {
    btns.push({ id: 'empty', label: '(何も持っていない)', disabled: true, onClick: () => { } });
  }
  btns.push({
    id: 'back', label: '戻る',
    onClick: () => battleActor ? renderBattleCommands(battleActor) : renderExploreCommands(),
  });
  UI.renderCommands(btns, 'アイテム' + (battleActor ? ' (使用でターン消費)' : ' (探索中はターン消費なし)'), true, { menu: 'items' });
}

function useItem(id, battleActor) {
  const done = () => {
    renderAll();
    if (battleActor) afterPlayerAction(battleActor);
    else { g.save(); renderExploreCommands(); }
  };
  if (id === 'potion') {
    selectAlly(battleActor, (a) => {
      g.items.potion--;
      cue('heal');
      const revive = a.hp <= 0;
      const before = Math.max(0, a.hp);
      a.hp = Math.min(a.maxhp, before + 50);
      UI.log(a.name + ' に Potion を使った。HP+' + (a.hp - before) + (revive ? ' (蘇生！)' : ''), 'good');
      done();
    }, true);
  } else if (id === 'ether') {
    selectAlly(battleActor, (a) => {
      g.items.ether--;
      cue('heal');
      const before = a.mp;
      a.mp = Math.min(a.maxmp, before + 20);
      UI.log(a.name + ' に Ether を使った。MP+' + (a.mp - before), 'good');
      done();
    });
  } else if (id === 'bomb') {
    if (!g.battle) { UI.log('戦闘中しか使えない。'); return openItemMenu(null); }
    selectTarget(battleActor || g.alive()[0], (t) => {
      g.items.bomb--;
      cue('bomb');
      applyDamage(t, 50, 'Bomb (防御無視)');
      done();
    });
  }
}

// ------------------------------------------------------------
// 転職 / 隊列
// ------------------------------------------------------------
function openJobModal(idx) {
  const ch = g.party[idx];
  let html = '<p class="modal-note">' + UI.esc(ch.name) + ' Lv' + ch.level + ' — T:' +
    ch.axes.T + ' D:' + ch.axes.D + ' R:' + ch.axes.R + '</p>';
  // 職が増えても現在職・転職可能な職が一覧の先頭に来るようにする。
  const rank = job => job.id === ch.job ? 0 : Logic.meetsReq(ch, job.req) ? 1 : 2;
  for (const job of Object.values(DATA.JOBS).sort((a, b) => rank(a) - rank(b))) {
    const current = ch.job === job.id;
    const eligible = Logic.meetsReq(ch, job.req);
    const gaps = Logic.jobGaps(ch, job.req);
    const status = current ? ' (現在)' : '';
    const details = '<b>' + job.name + status + '</b>' +
      '<span>' + Logic.reqText(job.req) + '</span>' +
      (gaps.length ? '<span class="job-gap">必要な成長：' + gaps.join(' / ') + '</span>' : '') +
      '<span>' + job.desc + '</span>' +
      '<span>★' + job.unique.name + ' (CD' + job.unique.cd + ') — ' + job.unique.desc + '</span>';
    if (current || eligible) {
      html += '<button class="job-pick' + (current ? ' current' : '') + '" data-job="' + job.id +
        '"' + (current ? ' disabled' : '') + '>' + details + '</button>';
    } else {
      html += '<div class="job-pick locked">' + details + '</div>';
    }
  }
  UI.modal('クラスチェンジ', html);
  for (const btn of document.querySelectorAll('.job-pick[data-job]:enabled')) {
    btn.addEventListener('click', () => {
      if (changeJob(idx, btn.dataset.job)) UI.closeModal();
    });
  }
}

function changeJob(idx, id) {
  const c = g.party[idx];
  const job = DATA.JOBS[id];
  if (g.phase !== 'explore' || !job || !Logic.meetsReq(c, job.req)) return false;
  c.job = job.id;
  GameState.refreshStats(c, false);
  UI.log(c.name + ' は ' + job.name + ' になった！', 'sys');
  g.save();
  renderAll();
  if (g.chest) renderChestCommands();
  return true;
}

// 新規開始からのみ呼ぶため、既存セーブの再開で繰り返し表示されない。
function showInitialJobGuide() {
  const unlocked = g.unlockedJobs.filter(id => id !== 'novice' && DATA.JOBS[id]);
  const novices = g.party.filter(ch => ch.job === 'novice');
  if (!unlocked.length || !novices.length) return;
  const jobNames = unlocked.map(id => UI.esc(DATA.JOBS[id].name)).join(' / ');
  UI.modal('転職できます',
    '<p class="job-hint">解放されたジョブ：<b>' + jobNames + '</b></p>' +
    '<p>仲間の枠を開いて「転職」を押すと、その仲間が就ける職と各職の条件を確認できます。</p>');
}

function toggleRow(idx) {
  const ch = g.party[idx];
  ch.row = ch.row === 'front' ? 'back' : 'front';
  UI.log(ch.name + ' は' + (ch.row === 'front' ? '前衛' : '後衛') + 'に移動した。');
  g.save();
  renderAll();
}

function toggleLog() {
  const log = UI.$('log');
  const button = UI.$('log-toggle');
  const expanded = log.classList.toggle('expanded');
  button.textContent = expanded ? 'ログを短くする' : 'ログをすべて見る';
  button.setAttribute('aria-expanded', String(expanded));
  UI.$('screen-game').classList.toggle('is-log-expanded', expanded);
}

// ------------------------------------------------------------
// 終了処理
// ------------------------------------------------------------
function gameOver(reason) {
  cue('defeat');
  g.phase = 'gameover';
  g.battle = null;
  GameState.clearSave(g.hard);
  UI.$('end-title').textContent = g.hard ? 'GAME OVER · HARD' : 'GAME OVER';
  UI.$('end-msg').textContent = reason + ' — B' + g.floor + 'F / Lv' +
    Math.max(...g.party.map(c => c.level)) + ' の冒険だった。';
  UI.show('screen-end');
}

function gameClear() {
  cue('clear');
  g.phase = 'clear';
  g.battle = null;
  GameState.clearSave(g.hard);
  UI.$('end-title').textContent = '🏆 DUNGEON CLEAR' + (g.hard ? ' · HARD' : '');
  UI.$('end-msg').textContent = 'B10Fの主を討ち取った！ 残り寿命 ' + g.life +
    ' / 到達Lv' + Math.max(...g.party.map(c => c.level)) + '。見事な冒険だった。';
  UI.show('screen-end');
}

document.addEventListener('DOMContentLoaded', () => {
  init();
  UI.$('btn-restart').addEventListener('click', () => location.reload());
});
