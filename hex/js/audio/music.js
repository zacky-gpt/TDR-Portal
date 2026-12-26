'use strict';

HexAudio.scores = (() => {
  const hz = midi => 440 * 2 ** ((midi - 69) / 12);
  const beat = 60 / 112;
  const bar = 2 * beat;

  // Dを軸に半音で迫る低弦と、反行する上声。1行が2/4の1小節。
  // [低音, 合唱下声, 合唱上声, 8分音符の弦 (0は休符)]
  const bars = [
    [38, 57, 65, [38, 45, 50, 45]],
    [39, 58, 67, [39,  0, 51, 50]],
    [38, 57, 69, [38, 45, 53, 50]],
    [36, 55, 63, [36, 48,  0, 43]],
    [34, 53, 62, [46, 41, 50, 53]],
    [31, 55, 58, [43, 50, 55, 53]],
    [33, 52, 62, [45, 40, 50, 45]],
    [33, 52, 61, [45,  0, 49, 37]],
  ];
  function battle({ strings, choir, drum, air, bell }) {
    drum(0, 55, 0.54);
    bell(0, 146.83, bar, 0.13);
    air(0, 180, 3200, bar, 0.28, bar * 0.86);
    [0, 0.5, 0.75].forEach((step, i) => {
      strings(beat * (1 + step), hz([33, 36, 37][i]), 0.22, 0.105);
    });

    bars.forEach(([root, low, high, notes], i) => {
      const t = (i + 1) * bar;
      const accent = i % 2 === 0;
      drum(t, accent ? 54 : 65, accent ? 0.49 : 0.36);
      drum(t + beat, 88, 0.25);
      if (i === 3 || i === 6) drum(t + beat * 1.5, 74, 0.23);
      if (accent) bell(t, hz(50), 1.7, 0.067, -0.36);
      air(t + beat, 3800, 970, 0.28, 0.21, 0.003, 0.35);
      bell(t + beat, 743, 0.48, 0.033, 0.32);

      strings(t, hz(root), bar, 0.115, -0.17);
      notes.forEach((note, j) => {
        if (note) strings(t + j * beat / 2, hz(note + 12), 0.26, j % 2 ? 0.065 : 0.09, 0.28);
      });
      choir(t, hz(low), bar, 0.116, -0.42);
      choir(t, hz(high), bar, i < 4 ? 0.08 : 0.105, 0.46);
    });
  }

  function victory({ strings, choir, drum, bell }) {
    // 戦闘曲と同じDから、最後に長三度を開く。
    for (const [t, note, length] of [[0, 38, 0.48], [0.48, 41, 0.23], [0.72, 43, 0.23],
      [0.96, 45, 0.48], [1.44, 37, 0.46], [1.92, 38, 2.06]]) {
      strings(t, hz(note), length, 0.142, -0.18);
      strings(t, hz(note + 12), length, 0.084, 0.26);
    }
    [0, 0.72, 0.96, 1.44, 1.92].forEach(t => drum(t, 58, t === 1.92 ? 0.55 : 0.34));
    for (const [t, notes, length] of [[0, [57, 65], 0.96], [0.96, [61, 69], 0.96], [1.92, [54, 57, 62, 74], 2.07]]) {
      notes.forEach((note, i) => choir(t, hz(note), length, 0.122, i % 2 ? 0.4 : -0.4));
      bell(t, hz(notes[notes.length - 1]), length, 0.105, 0.1);
    }
    bell(2.4, hz(81), 1.58, 0.047, -0.45);
  }

  function explore({ tone, choir, bell, air }) {
    // 鐘の後に空白を残し、石壁からの遅れた反射を左右に振る。
    for (const [t, note, side] of [[1.8, 50, -0.46], [15, 45, 0.5], [18.2, 51, 0.28]]) {
      bell(t, hz(note), 8, 0.073, side);
      bell(t + 0.52, hz(note) * 0.998, 6, 0.027, -side);
      bell(t + 1.36, hz(note), 5, 0.011, side);
    }
    tone(0, hz(38), 11, 0.072, 72.9, 0, 1.8, 0.5);
    tone(0, hz(45), 10, 0.033, 109, 0.3, 2.7, 0.45);
    air(3, 220, 680, 8, 0.063, 3, -0.54);
    choir(6, hz(53), 6, 0.025, 0.38);
    tone(12, hz(33), 14, 0.07, 54.6, 0, 2.5, 0.53);
    choir(13, hz(52), 9, 0.034, -0.4);
    choir(16, hz(58), 8, 0.022, 0.44);
    air(18, 510, 110, 9, 0.08, 4, 0.36);
  }

  return {
    battle: { intro: bar, duration: bars.length * bar, grid: beat / 2, loop: true, play: battle },
    victory: { duration: 4, quantize: true, play: victory },
    explore: { duration: 28, loop: true, play: explore },
  };
})();
