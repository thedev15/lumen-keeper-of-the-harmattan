/* LUMEN — game loop, rules, input, HUD and screens. */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var canvas = $('game');
  var world = new LumenWorld(canvas);
  var audio = window.LumenAudio || { init: function () {}, unlock: function () {}, setMuted: function () {}, isMuted: function () { return false; }, startPad: function () {}, click: function () {}, setIntensity: function () {} };
  var SAVE_KEY = 'lumen.save.v1';
  var save = loadSave();

  function loadSave() {
    var base = { best: 0, bestWave: 1, muted: false, runs: 0, embers: 0, unlocks: {} };
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return base;
      var o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return base;
      base.best = Math.max(0, Number(o.best) || 0);
      base.bestWave = Math.max(1, Number(o.bestWave) || 1);
      base.muted = !!o.muted;
      base.runs = Math.max(0, Number(o.runs) || 0);
      base.embers = Math.max(0, Math.floor(Number(o.embers) || 0));
      if (o.unlocks && typeof o.unlocks === 'object') {
        Object.keys(o.unlocks).forEach(function (k) { if (o.unlocks[k]) base.unlocks[k] = true; });
      }
    } catch (e) {}
    return base;
  }
  function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }

  /* ---------- meta-progression (embers) ---------- */
  var UNLOCKS = [
    { id: 'lantern', at: 10, name: 'Amber Lantern' },
    { id: 'heart', at: 30, name: 'Sturdy Heart' },
    { id: 'swift', at: 60, name: 'Swift Start' },
    { id: 'golden', at: 100, name: 'Golden Chain' }
  ];
  function hasUnlock(id) { return !!(save && save.unlocks && save.unlocks[id]); }
  function applyUnlocks() {
    var fresh = [];
    UNLOCKS.forEach(function (u) {
      if (!save.unlocks[u.id] && save.embers >= u.at) { save.unlocks[u.id] = true; fresh.push(u.name); }
    });
    return fresh;
  }

  var TAU = Math.PI * 2;
  var rand = function (a, b) { return a + Math.random() * (b - a); };
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };

  /* ---------- courtyard stall obstacles ---------- */
  // Matches the four market stalls drawn in world.drawCourtyard (0.86R out, ~26px footprint).
  var STALL_DEFS = [
    { a: 0.25, r: 0.86, rad: 26 },
    { a: 1.95, r: 0.86, rad: 26 },
    { a: 3.65, r: 0.86, rad: 26 },
    { a: 5.25, r: 0.86, rad: 26 }
  ];
  function stallCircles() {
    return STALL_DEFS.map(function (s) {
      return { x: world.cx + Math.cos(s.a) * world.R * s.r, y: world.cy + Math.sin(s.a) * world.R * s.r, r: s.rad };
    });
  }
  function resolveStalls(ent) {
    var circles = stallCircles();
    for (var i = 0; i < circles.length; i++) {
      var c = circles[i];
      var dx = ent.x - c.x, dy = ent.y - c.y;
      var min = c.r + ent.r;
      var d = Math.hypot(dx, dy);
      if (d >= min) continue;
      if (d < 0.001) {
        var a = Math.atan2(world.cy - c.y, world.cx - c.x) || 0;
        dx = Math.cos(a); dy = Math.sin(a); d = 1;
      }
      var tx = c.x + (dx / d) * min, ty = c.y + (dy / d) * min;
      var cl = world.clampToArena(tx, ty, ent.r + 4);
      if (Math.hypot(cl.x - c.x, cl.y - c.y) < min - 0.5) {
        // no room on the outer side - slide toward the arena centre instead
        var inx = world.cx - c.x, iny = world.cy - c.y, im = Math.hypot(inx, iny) || 1;
        tx = c.x + (inx / im) * min; ty = c.y + (iny / im) * min;
        cl = world.clampToArena(tx, ty, ent.r + 4);
      }
      ent.x = cl.x; ent.y = cl.y;
    }
    return ent;
  }

  var AREAS = [
    { name: 'Night Market', tint: 28 },
    { name: 'Harmattan Rooftops', tint: 12 },
    { name: 'Old Well Quarter', tint: 190 },
    { name: 'Star Caravan Camp', tint: 270 },
    { name: 'The Long Dark Gate', tint: 300 }
  ];
  function areaIndex(wave) { return Math.max(0, Math.min(AREAS.length - 1, Math.floor((wave - 1) / 5))); }

  var state = 'title';
  var G = null;
  var last = 0;
  var shake = 0, hitstop = 0, slowmo = 0, flash = 0;

  /* ---------- screens ---------- */
  var screens = { title: $('screen-title'), how: $('screen-how'), pause: $('screen-pause'), over: $('screen-over') };
  function showScreen(name) {
    Object.keys(screens).forEach(function (k) { screens[k].classList.toggle('hidden', k !== name); });
    $('hud').classList.toggle('hidden', name !== null);
    $('touch-ui').classList.toggle('hidden', name !== null || !isTouch);
  }
  function setState(s) {
    state = s;
    if (s === 'title') { showScreen('title'); refreshTitle(); }
    else if (s === 'how') { showScreen('how'); }
    else if (s === 'play') { showScreen(null); }
    else if (s === 'choice') { showScreen(null); }
    else if (s === 'pause') { showScreen('pause'); }
    else if (s === 'over') { showScreen('over'); }
    syncSoundLabels();
  }
  function refreshTitle() {
    $('title-best').textContent = save.best;
    $('title-best-wave').textContent = save.bestWave;
    var el = document.getElementById('title-embers');
    if (el) {
      var owned = UNLOCKS.filter(function (u) { return hasUnlock(u.id); }).map(function (u) { return u.name; });
      el.textContent = save.embers + ' embers' + (owned.length ? ' \u2014 ' + owned.join(', ') : '');
    }
  }
  function syncSoundLabels() {
    var label = 'Sound: ' + (save.muted ? 'Off' : 'On');
    ['btn-sound-title', 'btn-sound-pause'].forEach(function (id) {
      var b = $(id); if (!b) return;
      b.textContent = label; b.setAttribute('aria-pressed', save.muted ? 'true' : 'false');
    });
    $('btn-mute').classList.toggle('muted', save.muted);
    $('btn-mute').textContent = save.muted ? '\u266a\u0338' : '\u266a';
  }

  /* ---------- input ---------- */
  var keys = {};
  var pointer = { active: false, x: 0, y: 0, id: null };
  var joy = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 };
  var isTouch = false;
  try { isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches; } catch (e) {}

  canvas.addEventListener('pointerdown', function (e) {
    audio.unlock();
    if (state === 'choice' && G) { choicePointer(e); return; }
    if (state !== 'play' || !G) return;
    if (e.pointerType === 'mouse') {
      if (e.button === 0) { pointer.active = true; pointer.id = e.pointerId; pointer.x = e.clientX; pointer.y = e.clientY; }
      else if (e.button === 2) doDash();
    } else {
      joy.active = true; joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; joy.x = 0; joy.y = 0;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    }
  });
  canvas.addEventListener('pointermove', function (e) {
    if (state === 'choice' && G) { choiceHover(e); return; }
    if (e.pointerType === 'mouse' && pointer.active && e.pointerId === pointer.id) { pointer.x = e.clientX; pointer.y = e.clientY; }
    if (e.pointerId === joy.id && joy.active) {
      var dx = e.clientX - joy.ox, dy = e.clientY - joy.oy, m = Math.hypot(dx, dy), max = 46;
      if (m > max) { dx = dx / m * max; dy = dy / m * max; }
      joy.x = dx / max; joy.y = dy / max;
    }
  });
  function endPointer(e) {
    if (e.pointerType === 'mouse' && e.pointerId === pointer.id) pointer.active = false;
    if (e.pointerId === joy.id) { joy.active = false; joy.x = 0; joy.y = 0; joy.id = null; }
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  window.addEventListener('keydown', function (e) {
    var k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].indexOf(e.key) >= 0) e.preventDefault();
    if (keys[k]) return;
    keys[k] = true;
    if (state === 'choice' && G) {
      if (k === '1' || k === '2' || k === '3') chooseOption(Number(k) - 1);
    } else if (state === 'play' && G) {
      if (k === ' ') doPulse();
      else if (k === 'Shift') doDash();
      else if (k === 'p' || k === 'Escape') pauseGame();
    } else if (state === 'pause' && (k === 'p' || k === 'Escape')) resumeGame();
    else if (state === 'how' && k === 'Escape') setState('title');
  });
  window.addEventListener('keyup', function (e) { var k = e.key.length === 1 ? e.key.toLowerCase() : e.key; keys[k] = false; });
  window.addEventListener('blur', function () { keys = {}; pointer.active = false; joy.active = false; if (state === 'play') pauseGame(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden && state === 'play') pauseGame(); });

  function moveVector() {
    var x = 0, y = 0;
    if (keys.a || keys.ArrowLeft) x -= 1;
    if (keys.d || keys.ArrowRight) x += 1;
    if (keys.w || keys.ArrowUp) y -= 1;
    if (keys.s || keys.ArrowDown) y += 1;
    if (joy.active) { x += joy.x; y += joy.y; }
    if (pointer.active && G) { var dx = pointer.x - G.p.x, dy = pointer.y - G.p.y, d = Math.hypot(dx, dy); if (d > 10) { x += dx / d; y += dy / d; } }
    var m = Math.hypot(x, y);
    if (m > 1) { x /= m; y /= m; }
    return { x: x, y: y };
  }

  /* ---------- game setup ---------- */
  function newGame() {
    G = {
      t: 0, score: 0, wave: 1, quota: 10, quotaDone: 0, waveBanner: 0, bannerText: '', area: 0, areaTint: 28,
      chain: 0, chainT: 0, mult: 1, hearts: 3 + (hasUnlock('heart') ? 1 : 0),
      p: { x: world.cx, y: world.cy, vx: 0, vy: 0, face: 1, r: 15, inv: 1.2, dashCd: 0, dashT: 0, dx: 0, dy: 0, pulseCd: 0, trail: [] },
      motes: [], gloom: [], boss: null, parts: [], rings: [], floats: [], streaks: [],
      power: { magnet: 0, slow: 0, wide: 0 }, dropEvery: 12, dropCount: 0,
      spawnT: 0, moteT: 0, overT: 0, hbT: 0, lastMult: 1,
      mods: { pulseBonus: 0, dashCdMul: hasUnlock('swift') ? 0.85 : 1, speedMul: 1, chainBonus: hasUnlock('golden') ? 0.5 : 0, scoreMul: 1 },
      choice: null
    };
    if (!document.getElementById('title-embers')) {
      addFloat(G.p.x, G.p.y - 52, 'Embers: ' + save.embers, '#ffd27a');
    }
    save.runs += 1; persist();
    startWave(1);
  }

  function startWave(n) {
    G.wave = n; G.quota = 8 + 2 * n; G.quotaDone = 0; G.spawnT = 0.6; G.moteT = 0;
    G.boss = null;
    var isBoss = n % 5 === 0;
    var area = areaIndex(n);
    G.area = area; G.areaTint = AREAS[area].tint;
    var areaBanner = (n - 1) % 5 === 0;
    if (areaBanner) G.bannerText = 'Wave ' + n + ' \u2014 ' + AREAS[area].name;
    else G.bannerText = isBoss ? 'Wave ' + n + ' \u2014 The Long Dark' : 'Wave ' + n;
    G.waveBanner = 2.2;
    if (isBoss) {
      var bossHp = 3 + area;
      G.boss = { x: world.cx + rand(-40, 40), y: world.cy - world.R * 0.45, r: 40, hp: bossHp, maxHp: bossHp, hit: 0, speed: 46 + n * 1.5, t: 0, trail: [],
        mode: 'chase', modeT: 2.2, dirx: 0, diry: 0, summoned: false, ringDone: false, ring: null };
      audio.boss();
    }
    audio.setIntensity(isBoss ? 3 : (n >= 3 ? 2 : 1));
    for (var i = 0; i < Math.min(12, G.quota); i++) spawnMote();
  }

  function spawnMote(x, y) {
    var a = Math.random() * TAU, r = world.R * Math.sqrt(Math.random()) * 0.9;
    G.motes.push({ x: x != null ? x : world.cx + Math.cos(a) * r, y: y != null ? y : world.cy + Math.sin(a) * r, r: 7, life: 16, t: Math.random() * TAU });
  }
  var ENEMY_TYPES = {
    gloom:    { r: 13, hp: 1, speedMul: 1.0,  score: 25, kb: 1.0 },
    dart:     { r: 11, hp: 1, speedMul: 0.95, score: 25, kb: 1.0 },
    splitter: { r: 15, hp: 1, speedMul: 0.8,  score: 25, kb: 1.0 },
    wraith:   { r: 12, hp: 1, speedMul: 1.1,  score: 25, kb: 1.0 },
    brute:    { r: 24, hp: 3, speedMul: 0.52, score: 75, kb: 0.22 },
    mini:     { r: 7,  hp: 1, speedMul: 1.55, score: 15, kb: 1.2 }
  };

  function pickGloomType() {
    var w = G.wave;
    var table = [['gloom', 10]];
    if (w >= 2) table.push(['dart', 6]);
    if (w >= 3) table.push(['splitter', 5]);
    if (w >= 4) table.push(['wraith', 5]);
    if (w >= 5) table.push(['brute', 3 + Math.min(4, Math.floor((w - 5) / 2))]);
    var total = 0, i;
    for (i = 0; i < table.length; i++) total += table[i][1];
    var roll = Math.random() * total;
    for (i = 0; i < table.length; i++) {
      roll -= table[i][1];
      if (roll <= 0) return table[i][0];
    }
    return 'gloom';
  }

  function makeGloom(type, x, y) {
    if (!ENEMY_TYPES[type]) type = 'gloom';
    var def = ENEMY_TYPES[type];
    var baseSpeed = Math.min(150, 46 + G.wave * 5 + rand(-6, 10)) * (1 + 0.06 * areaIndex(G.wave));
    if (x == null || y == null) {
      var a = Math.random() * TAU;
      x = world.cx + Math.cos(a) * (world.R - 8);
      y = world.cy + Math.sin(a) * (world.R - 8);
    }
    var g = {
      type: type, x: x, y: y, r: def.r, hp: def.hp, maxHp: def.hp,
      speed: baseSpeed * def.speedMul, baseSpeed: baseSpeed, score: def.score, kbMul: def.kb,
      t: Math.random() * TAU, wob: rand(0, TAU),
      kx: 0, ky: 0, flash: 0,
      mode: 'chase', modeT: rand(0.6, 1.8), dirx: 0, diry: 0,
      orbitDir: Math.random() < 0.5 ? 1 : -1, orbitAng: 0
    };
    if (type === 'dart') { g.mode = 'chase'; g.modeT = rand(0.9, 1.6); }
    else if (type === 'wraith') {
      g.mode = 'orbit'; g.modeT = rand(1.6, 2.6);
      g.orbitAng = Math.atan2(y - G.p.y, x - G.p.x);
    }
    G.gloom.push(g);
    return g;
  }

  function spawnGloom() {
    makeGloom(pickGloomType());
  }

  /* ---------- actions ---------- */
  function doPulse() {
    if (!G || state !== 'play' || G.p.pulseCd > 0) return;
    var p = G.p;
    var radius = 96 + G.mods.pulseBonus;
    if (G.power.wide > 0) { radius += 52; G.power.wide -= 1; }
    p.pulseCd = 0.85;
    G.rings.push({ x: p.x, y: p.y, r: 10, max: radius, t: 0, life: 0.42 });
    shake = Math.max(shake, 7);
    audio.pulse();
    var i, g, d;
    for (i = G.gloom.length - 1; i >= 0; i--) {
      g = G.gloom[i]; d = Math.hypot(g.x - p.x, g.y - p.y);
      if (d < radius + g.r) { burnGloom(i, g); }
    }
    if (G.boss) {
      d = Math.hypot(G.boss.x - p.x, G.boss.y - p.y);
      if (d < radius + G.boss.r && G.boss.hit <= 0) {
        G.boss.hp -= 1; G.boss.hit = 0.6; shake = 12; flash = 0.25;
        addFloat(G.boss.x, G.boss.y - G.boss.r, '-1', '#ffd27a');
        audio.burn();
        if (G.boss.hp <= 0) killBoss();
      }
    }
  }

  function doDash() {
    if (!G || state !== 'play' || G.p.dashCd > 0) return;
    var p = G.p, mv = moveVector();
    var dx = mv.x, dy = mv.y;
    if (dx === 0 && dy === 0) { var ang = Math.atan2(p.y - world.cy, p.x - world.cx) || 0; dx = Math.cos(ang); dy = Math.sin(ang); }
    var m = Math.hypot(dx, dy) || 1;
    p.dx = dx / m; p.dy = dy / m; p.dashT = 0.16; p.dashCd = 0.95 * G.mods.dashCdMul; p.inv = Math.max(p.inv, 0.28);
    // dash afterimage rings
    G.rings.push({ x: p.x, y: p.y, r: 8, max: 36, t: 0, life: 0.28 });
    G.rings.push({ x: p.x, y: p.y, r: 4, max: 24, t: 0, life: 0.22 });
    audio.dash();
  }

  function burnGloom(i, g) {
    if (g.hp > 1) {
      g.hp -= 1; g.flash = 0.3;
      var dx = g.x - G.p.x, dy = g.y - G.p.y, d = Math.hypot(dx, dy) || 1;
      var push = 300 * g.kbMul;
      g.kx += (dx / d) * push; g.ky += (dy / d) * push;
      shake = Math.max(shake, 4); hitstop = Math.max(hitstop, 0.03);
      addFloat(g.x, g.y - g.r - 8, '-1', '#ffd27a');
      burst(g.x, g.y, '#ffb347', 6);
      audio.burn();
      return;
    }
    G.gloom.splice(i, 1);
    addScore(g.score || 25);
    burst(g.x, g.y, g.type === 'brute' ? '#ffb347' : '#9b7bd4', g.type === 'brute' ? 18 : 10);
    audio.burn();
    if (g.type === 'splitter') {
      for (var k = 0; k < 2; k++) {
        var a = Math.random() * TAU;
        var m = makeGloom('mini', g.x + Math.cos(a) * 12, g.y + Math.sin(a) * 12);
        m.kx += Math.cos(a) * 190; m.ky += Math.sin(a) * 190;
      }
    }
  }
  function killBoss() {
    var b = G.boss;
    addScore(150);
    shake = 16; hitstop = 0.12; slowmo = 0.5; flash = 0.5;
    burst(b.x, b.y, '#ffb347', 26);
    G.rings.push({ x: b.x, y: b.y, r: 20, max: 220, t: 0, life: 0.6 });
    for (var k = 0; k < 2; k++) makeGloom('gloom', b.x + rand(-20, 20), b.y + rand(-20, 20));
    addFloat(b.x, b.y - 30, '+150', '#ffd27a');
    G.boss = null;
    audio.waveClear();
  }

  function addScore(base) { var pts = Math.round(base * G.mult * G.mods.scoreMul); G.score += pts; return pts; }
  function addFloat(x, y, text, color) { G.floats.push({ x: x, y: y, text: text, color: color || '#ffd27a', t: 0, life: 0.9 }); }
  function burst(x, y, color, n) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * TAU, s = rand(30, 160);
      G.parts.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: rand(1.5, 3.6), color: color, t: 0, life: rand(0.3, 0.7) });
    }
  }

  // wave-clear ember confetti burst
  function emberConfetti() {
    if (!G) return;
    var colors = ['#ffd27a', '#ffb347', '#ff8e6e', '#fff2cc'];
    for (var i = 0; i < 46; i++) {
      var a = rand(0, TAU), s = rand(60, 260);
      G.parts.push({
        x: world.cx + rand(-world.R * 0.5, world.R * 0.5),
        y: world.cy + rand(-world.R * 0.35, world.R * 0.2),
        vx: Math.cos(a) * s * 0.55, vy: Math.sin(a) * s - 46,
        r: rand(1.6, 3.8), color: colors[i % colors.length], t: 0, life: rand(0.7, 1.4)
      });
    }
    G.rings.push({ x: world.cx, y: world.cy, r: 20, max: world.R * 0.95, t: 0, life: 0.6 });
  }

  function addChain() {
    G.chain += 1; G.chainT = 2.5 + G.mods.chainBonus;
    G.mult = Math.min(8, 1 + Math.floor(G.chain / 4));
    if (G.mult > G.lastMult) {
      G.lastMult = G.mult;
      addFloat(G.p.x, G.p.y - 34, '\u00d7' + G.mult + ' chain', '#ff8e6e');
      G.rings.push({ x: G.p.x, y: G.p.y, r: 14, max: 52, t: 0, life: 0.34 });
      shake = Math.max(shake, 3);
      audio.combo(G.mult);
    }
  }
  function damage() {
    var p = G.p;
    if (p.inv > 0) return;
    G.hearts -= 1; p.inv = 1.2; G.chain = 0; G.mult = 1; G.chainT = 0;
    G.lastMult = 1;
    shake = 14; flash = 0.6; hitstop = 0.06; audio.hit();
    burst(p.x, p.y, '#ff8e6e', 14);
    if (G.hearts <= 0) endGame();
  }

  function endGame() {
    if (state !== 'play') return;
    audio.over();
    var isBest = G.score > save.best;
    if (isBest) save.best = G.score;
    if (G.wave > save.bestWave) save.bestWave = G.wave;
    var earned = Math.max(0, Math.floor(G.score / 100));
    save.embers += earned;
    var fresh = applyUnlocks();
    audio.setIntensity(0);
    persist();
    $('over-score').textContent = G.score;
    $('over-wave').textContent = G.wave;
    $('over-best').textContent = save.best;
    $('over-newbest').classList.toggle('hidden', !isBest);
    var oe = document.getElementById('over-embers');
    if (oe) oe.textContent = '+' + earned + ' embers' + (fresh.length ? ' \u2014 unlocked ' + fresh.join(', ') : '');
    setState('over');
  }

  function pauseGame() { if (state === 'play') { setState('pause'); audio.click(); } }
  function resumeGame() { if (state === 'pause') { setState('play'); audio.click(); last = 0; } }

  function grantPower() {
    var pick = Math.floor(Math.random() * 3);
    if (pick === 0) { G.power.magnet = 8; addFloat(G.p.x, G.p.y - 26, 'Magnet', '#7df0c8'); }
    else if (pick === 1) { G.power.wide = 3; addFloat(G.p.x, G.p.y - 26, 'Wide Pulse', '#ffd27a'); }
    else { G.power.slow = 6; addFloat(G.p.x, G.p.y - 26, 'Slow Dusk', '#9bd4ff'); }
    audio.power();
  }

  /* ---------- boons (between-wave choice) ---------- */
  var BOONS = [
    { id: 'heart', name: '+1 Heart', desc: 'Restore one heart. Up to 5.', color: '#ff8e6e', apply: function () { G.hearts = Math.min(5, G.hearts + 1); } },
    { id: 'pulse', name: 'Wider Pulse', desc: 'Pulse radius +18, permanent.', color: '#ffd27a', apply: function () { G.mods.pulseBonus += 18; } },
    { id: 'dash',  name: 'Fleet Dash', desc: 'Dash cooldown -25%.', color: '#9bd4ff', apply: function () { G.mods.dashCdMul *= 0.75; } },
    { id: 'swift', name: 'Swift Boots', desc: 'Move speed +12%.', color: '#7df0c8', apply: function () { G.mods.speedMul *= 1.12; } },
    { id: 'chain', name: 'Chain Keeper', desc: 'Chain timer +1 second.', color: '#ff8e6e', apply: function () { G.mods.chainBonus += 1; } },
    { id: 'ember', name: 'Ember Heart', desc: 'All score +25%.', color: '#ffb347', apply: function () { G.mods.scoreMul *= 1.25; } }
  ];
  var choiceHoverIdx = -1;

  function openChoice() {
    var pool = BOONS.filter(function (b) { return !(b.id === 'heart' && G.hearts >= 5); });
    var picks = [];
    while (picks.length < 3 && pool.length) picks.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    G.choice = picks;
    choiceHoverIdx = -1;
    audio.setIntensity(1);
    setState('choice');
  }

  function chooseOption(i) {
    if (state !== 'choice' || !G || !G.choice) return;
    var opt = G.choice[i];
    if (!opt) return;
    opt.apply();
    G.choice = null;
    choiceHoverIdx = -1;
    audio.power();
    addFloat(G.p.x, G.p.y - 34, opt.name, opt.color);
    setState('play');
    last = 0;
    startWave(G.wave + 1);
  }

  function choiceLayout() {
    var w = world.w, h = world.h, n = G && G.choice ? G.choice.length : 3, rects = [], i;
    if (w < 680) {
      var cw = Math.min(w - 28, 400), gap = 12;
      var ch = Math.max(74, Math.min(108, (h - 200) / n - gap));
      var totalH = n * ch + (n - 1) * gap;
      var top = Math.max(104, (h - totalH) / 2 + 24);
      for (i = 0; i < n; i++) rects.push({ x: (w - cw) / 2, y: top + i * (ch + gap), w: cw, h: ch });
    } else {
      var cw2 = Math.min(236, (w - 96) / n - 20), gap2 = 22;
      var ch2 = Math.min(280, h * 0.46);
      var totalW = n * cw2 + (n - 1) * gap2;
      var left = (w - totalW) / 2, top2 = (h - ch2) / 2 + 22;
      for (i = 0; i < n; i++) rects.push({ x: left + i * (cw2 + gap2), y: top2, w: cw2, h: ch2 });
    }
    return rects;
  }

  function choiceHit(x, y) {
    if (!G || !G.choice) return -1;
    var rects = choiceLayout();
    for (var i = 0; i < rects.length; i++) {
      var r = rects[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return i;
    }
    return -1;
  }
  function choicePointer(e) {
    var i = choiceHit(e.clientX, e.clientY);
    if (i >= 0) chooseOption(i);
  }
  function choiceHover(e) { choiceHoverIdx = choiceHit(e.clientX, e.clientY); }

  function roundRect(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function wrapLines(c, text, maxW) {
    var words = text.split(' '), lines = [], line = '';
    for (var i = 0; i < words.length; i++) {
      var test = line ? line + ' ' + words[i] : words[i];
      if (c.measureText(test).width > maxW && line) { lines.push(line); line = words[i]; }
      else line = test;
    }
    if (line) lines.push(line);
    return lines;
  }

  function drawChoice(c) {
    if (!G || !G.choice) return;
    var w = world.w, h = world.h, narrow = w < 680;
    var rects = choiceLayout();
    var cardTop = rects.length ? rects[0].y : 120;
    var titleY = Math.max(72, cardTop - 36);
    c.save();
    c.fillStyle = 'rgba(6,3,14,0.72)';
    c.fillRect(0, 0, w, h);
    c.textAlign = 'center';
    c.fillStyle = 'rgba(255,210,122,0.85)';
    c.font = '700 ' + Math.round(Math.min(16, w * 0.03)) + 'px ui-sans-serif, system-ui, sans-serif';
    c.fillText('WAVE ' + G.wave + ' CLEARED', w / 2, titleY - 30);
    c.fillStyle = '#ffd27a';
    c.font = '700 ' + Math.round(Math.min(36, w * 0.07)) + 'px Georgia, serif';
    c.fillText('Choose a boon', w / 2, titleY);
    for (var i = 0; i < G.choice.length; i++) {
      var opt = G.choice[i], r = rects[i], hot = i === choiceHoverIdx;
      // hover lift
      c.save();
      if (hot) c.translate(0, -6);
      c.save();
      if (hot) { c.shadowColor = 'rgba(255,210,122,0.55)'; c.shadowBlur = 22; }
      c.fillStyle = hot ? 'rgba(38,24,58,0.97)' : 'rgba(22,13,38,0.94)';
      roundRect(c, r.x, r.y, r.w, r.h, 14); c.fill();
      c.restore();
      c.strokeStyle = hot ? '#ffe3a8' : 'rgba(255,210,122,0.55)';
      c.lineWidth = hot ? 2.6 : 1.6;
      roundRect(c, r.x, r.y, r.w, r.h, 14); c.stroke();
      c.save();
      var badgeR = narrow ? 15 : 16;
      var bx = narrow ? r.x + 34 : r.x + 28;
      var by = narrow ? r.y + r.h / 2 : r.y + 32;
      c.beginPath(); c.arc(bx, by, badgeR, 0, TAU);
      c.fillStyle = 'rgba(255,210,122,0.14)'; c.fill();
      c.strokeStyle = 'rgba(255,210,122,0.75)'; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = '#ffd27a'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = '700 ' + Math.round(badgeR * 1.1) + 'px ui-sans-serif, system-ui, sans-serif';
      c.fillText(String(i + 1), bx, by + 1);
      c.textBaseline = 'alphabetic';
      var lines, l;
      if (narrow) {
        var tx = r.x + 62;
        c.textAlign = 'left';
        c.fillStyle = opt.color;
        c.font = '700 17px Georgia, serif';
        c.fillText(opt.name, tx, r.y + r.h / 2 - 4);
        c.fillStyle = 'rgba(247,236,217,0.78)';
        c.font = '13px ui-sans-serif, system-ui, sans-serif';
        lines = wrapLines(c, opt.desc, r.w - 78);
        for (l = 0; l < lines.length && l < 2; l++) c.fillText(lines[l], tx, r.y + r.h / 2 + 15 + l * 16);
      } else {
        c.textAlign = 'center';
        c.fillStyle = opt.color;
        c.font = '700 19px Georgia, serif';
        c.fillText(opt.name, r.x + r.w / 2, r.y + 78);
        c.fillStyle = 'rgba(247,236,217,0.8)';
        c.font = '13.5px ui-sans-serif, system-ui, sans-serif';
        lines = wrapLines(c, opt.desc, r.w - 34);
        for (l = 0; l < lines.length; l++) c.fillText(lines[l], r.x + r.w / 2, r.y + 108 + l * 19);
      }
      c.restore();
      c.restore();
    }
    c.textAlign = 'center';
    c.fillStyle = 'rgba(247,236,217,0.55)';
    c.font = '13px ui-sans-serif, system-ui, sans-serif';
    var lastR = rects[rects.length - 1];
    c.fillText('Press 1, 2 or 3  \u2022  or tap a card', w / 2, Math.min(h - 16, lastR.y + lastR.h + 30));
    c.restore();
  }

  /* ---------- update ---------- */
  function update(dt) {
    var p = G.p;
    G.t += dt;
    if (G.waveBanner > 0) G.waveBanner -= dt;
    if (p.inv > 0) p.inv -= dt;
    if (p.dashCd > 0) p.dashCd -= dt;
    if (p.pulseCd > 0) p.pulseCd -= dt;
    if (G.chainT > 0) { G.chainT -= dt; if (G.chainT <= 0) { G.chain = 0; G.mult = 1; } }
    if (G.power.magnet > 0) G.power.magnet -= dt;
    if (G.power.slow > 0) G.power.slow -= dt;

    var mv = moveVector();
    var speed = 235 * G.mods.speedMul;
    if (p.dashT > 0) { p.dashT -= dt; p.vx = p.dx * 760; p.vy = p.dy * 760; }
    else { p.vx += (mv.x * speed - p.vx) * Math.min(1, dt * 14); p.vy += (mv.y * speed - p.vy) * Math.min(1, dt * 14); }
    p.x += p.vx * dt; p.y += p.vy * dt;
    var cl = world.clampToArena(p.x, p.y, p.r + 4); p.x = cl.x; p.y = cl.y;
    resolveStalls(p);
    if (Math.abs(p.vx) > 20) p.face = p.vx > 0 ? 1 : -1;
    p.trail.push({ x: p.x, y: p.y, t: 0 });
    if (p.trail.length > 12) p.trail.shift();

    if (G.quotaDone + G.motes.length < G.quota && G.motes.length < 12 && Math.random() < dt * 0.9) spawnMote();
    for (var i = G.motes.length - 1; i >= 0; i--) {
      var m = G.motes[i]; m.t += dt; m.life -= dt;
      if (G.power.magnet > 0) { var mdx = p.x - m.x, mdy = p.y - m.y, md = Math.hypot(mdx, mdy) || 1; if (md < 260) { m.x += mdx / md * 180 * dt; m.y += mdy / md * 180 * dt; } }
      if (m.life <= 0) { G.motes.splice(i, 1); continue; }
      if (Math.hypot(m.x - p.x, m.y - p.y) < p.r + m.r + 6) {
        G.motes.splice(i, 1); addChain(); var pts = addScore(10); G.quotaDone += 1; G.dropCount += 1;
        addFloat(m.x, m.y - 10, '+' + pts, '#ffd27a'); burst(m.x, m.y, '#ffd27a', 6);
        G.streaks.push({ x1: m.x, y1: m.y, x2: p.x, y2: p.y, t: 0, life: 0.28 });
        audio.mote(G.chain);
        if (G.dropCount >= G.dropEvery) { G.dropCount = 0; grantPower(); }
      }
    }

    G.spawnT -= dt;
    if (G.spawnT <= 0 && G.gloom.length < 4 + G.wave && G.quotaDone < G.quota) {
      spawnGloom(); G.spawnT = Math.max(0.7, 2.4 - G.wave * 0.12) + rand(0, 0.5);
    }

    var gs = G.power.slow > 0 ? 0.45 : 1;
    if (G.hearts === 1) {
      G.hbT -= dt;
      if (G.hbT <= 0) { audio.heartbeat(); G.hbT = 0.9; }
    } else {
      G.hbT = 0;
    }
    for (i = G.gloom.length - 1; i >= 0; i--) {
      var g = G.gloom[i]; g.t += dt;
      if (g.flash > 0) g.flash -= dt;
      var dx = p.x - g.x, dy = p.y - g.y, d = Math.hypot(dx, dy) || 1;
      var mvx = 0, mvy = 0;
      if (g.type === 'dart') {
        if (g.mode === 'chase') {
          mvx = (dx / d) * g.speed; mvy = (dy / d) * g.speed;
          g.modeT -= dt * gs;
          if (g.modeT <= 0) {
            if (d < 280) { g.mode = 'tele'; g.modeT = 0.5; g.dirx = dx / d; g.diry = dy / d; }
            else g.modeT = 0.4;
          }
        } else if (g.mode === 'tele') {
          g.modeT -= dt * gs;
          if (g.modeT <= 0) { g.mode = 'lunge'; g.modeT = 0.26; }
        } else if (g.mode === 'lunge') {
          mvx = g.dirx * g.speed * 3.4; mvy = g.diry * g.speed * 3.4;
          g.modeT -= dt * gs;
          if (g.modeT <= 0) { g.mode = 'cool'; g.modeT = 0.85; }
        } else {
          mvx = (dx / d) * g.speed * 0.25; mvy = (dy / d) * g.speed * 0.25;
          g.modeT -= dt * gs;
          if (g.modeT <= 0) { g.mode = 'chase'; g.modeT = rand(0.9, 1.6); }
        }
      } else if (g.type === 'wraith') {
        if (g.mode === 'orbit') {
          var wantR = 135;
          g.orbitAng = Math.atan2(g.y - p.y, g.x - p.x) + g.orbitDir * (g.speed * 0.9 / wantR) * gs * dt;
          var tx = p.x + Math.cos(g.orbitAng) * wantR, ty = p.y + Math.sin(g.orbitAng) * wantR;
          g.x += (tx - g.x) * Math.min(1, dt * 6);
          g.y += (ty - g.y) * Math.min(1, dt * 6);
          g.modeT -= dt * gs;
          if (g.modeT <= 0) { g.mode = 'dive'; g.modeT = 0.6; }
        } else {
          mvx = (dx / d) * g.speed * 2.4; mvy = (dy / d) * g.speed * 2.4;
          g.modeT -= dt * gs;
          if (g.modeT <= 0) { g.mode = 'orbit'; g.modeT = rand(1.6, 2.6); }
        }
      } else if (g.type === 'brute') {
        mvx = (dx / d) * g.speed; mvy = (dy / d) * g.speed;
      } else {
        var wobAmp = g.type === 'mini' ? 20 : 12;
        mvx = (dx / d) * g.speed + Math.cos(g.t * 3 + g.wob) * wobAmp;
        mvy = (dy / d) * g.speed + Math.sin(g.t * 3 + g.wob) * wobAmp;
      }
      g.x += (mvx + g.kx) * dt; g.y += (mvy + g.ky) * dt;
      var kd = Math.exp(-dt * 7); g.kx *= kd; g.ky *= kd;
      var cg = world.clampToArena(g.x, g.y, g.r); g.x = cg.x; g.y = cg.y;
      resolveStalls(g);
      if (d < p.r + g.r - 2) damage();
    }

    if (G.boss) {
      var b = G.boss; b.t += dt; if (b.hit > 0) b.hit -= dt;
      var bdx = p.x - b.x, bdy = p.y - b.y, bd = Math.hypot(bdx, bdy) || 1;
      var enraged = b.hp * 2 < b.maxHp;
      var bSpd = b.speed * (enraged ? 1.4 : 1);
      if (!b.summoned && b.hp * 3 <= b.maxHp * 2) {
        b.summoned = true;
        for (var sg = 0; sg < 3; sg++) {
          var sa = Math.random() * TAU;
          makeGloom('gloom', b.x + Math.cos(sa) * 46, b.y + Math.sin(sa) * 46);
        }
        addFloat(b.x, b.y - b.r - 16, 'Summoned!', '#c79bff');
        shake = Math.max(shake, 8);
      }
      if (!b.ringDone && b.hp * 3 <= b.maxHp) {
        b.ringDone = true;
        b.mode = 'ringTele'; b.modeT = 0.8;
      }
      if (b.ring) {
        var br = b.ring;
        br.t += dt;
        if (br.tele > 0) br.tele -= dt;
        else {
          br.r += br.speed * dt;
          var pd = Math.hypot(p.x - br.cx, p.y - br.cy);
          if (Math.abs(pd - br.r) <= br.band * 0.5 + p.r && p.inv <= 0) damage();
          if (br.r >= br.max) b.ring = null;
        }
      }
      if (b.mode === 'chase') {
        b.x += (bdx / bd) * bSpd * gs * dt; b.y += (bdy / bd) * bSpd * gs * dt;
        b.modeT -= dt * gs;
        if (b.modeT <= 0) { b.mode = 'tele'; b.modeT = 0.6; b.dirx = bdx / bd; b.diry = bdy / bd; }
      } else if (b.mode === 'tele') {
        b.modeT -= dt;
        if (b.modeT <= 0) { b.mode = 'charge'; b.modeT = 0.38; shake = Math.max(shake, 6); }
      } else if (b.mode === 'charge') {
        b.x += b.dirx * bSpd * 4.6 * gs * dt; b.y += b.diry * bSpd * 4.6 * gs * dt;
        b.modeT -= dt * gs;
        if (b.modeT <= 0) { b.mode = 'cool'; b.modeT = 0.85; }
      } else if (b.mode === 'cool') {
        b.x += (bdx / bd) * bSpd * 0.35 * gs * dt; b.y += (bdy / bd) * bSpd * 0.35 * gs * dt;
        b.modeT -= dt * gs;
        if (b.modeT <= 0) { b.mode = 'chase'; b.modeT = rand(1.8, 2.8); }
      } else if (b.mode === 'ringTele') {
        b.modeT -= dt;
        if (b.modeT <= 0) {
          b.mode = 'chase'; b.modeT = 1.4;
          b.ring = { cx: b.x, cy: b.y, r: 0, max: world.R * 1.35, band: 30, speed: 300 + areaIndex(G.wave) * 25, tele: 0.35, t: 0 };
        }
      }
      var bc = world.clampToArena(b.x, b.y, b.r); b.x = bc.x; b.y = bc.y;
      resolveStalls(b);
      bd = Math.hypot(p.x - b.x, p.y - b.y) || 1;
      b.trail.push({ x: b.x, y: b.y, t: 0 }); if (b.trail.length > 16) b.trail.shift();
      if (bd < p.r + b.r - 6) damage();
    }

    for (i = G.parts.length - 1; i >= 0; i--) { var q = G.parts[i]; q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= 0.94; q.vy *= 0.94; if (q.t >= q.life) G.parts.splice(i, 1); }
    for (i = G.rings.length - 1; i >= 0; i--) { var r = G.rings[i]; r.t += dt; r.r = r.max * (1 - Math.pow(1 - Math.min(1, r.t / r.life), 2)); if (r.t >= r.life) G.rings.splice(i, 1); }
    for (i = G.floats.length - 1; i >= 0; i--) { var f = G.floats[i]; f.t += dt; f.y -= 34 * dt; if (f.t >= f.life) G.floats.splice(i, 1); }
    for (i = G.streaks.length - 1; i >= 0; i--) { var sk = G.streaks[i]; sk.t += dt; if (sk.t >= sk.life) G.streaks.splice(i, 1); }
    for (i = p.trail.length - 1; i >= 0; i--) { p.trail[i].t += dt; if (p.trail[i].t > 0.3) p.trail.splice(i, 1); }

    if (G.quotaDone >= G.quota && !G.boss && G.gloom.length === 0 && G.motes.length === 0) {
      var bonus = addScore(50 * G.wave); addFloat(p.x, p.y - 34, 'Wave clear +' + bonus, '#7df0c8');
      slowmo = 0.45; audio.waveClear();
      emberConfetti();
      if (G.wave > save.bestWave) save.bestWave = G.wave;
      persist();
      openChoice();
    }
  }

  /* ---------- draw ---------- */
  function draw() {
    var c = world.ctx;
    c.save();
    if (shake > 0.2) c.translate(rand(-shake, shake), rand(-shake, shake));
    world.drawBackdrop();
    world.drawArena();
    world.drawCourtyard(G ? G.t : world.t);
    if (G) {
      if (G.areaTint != null) {
        var ag = c.createRadialGradient(world.cx, world.cy, world.R * 0.08, world.cx, world.cy, world.R * 1.18);
        ag.addColorStop(0, 'hsla(' + G.areaTint + ',75%,58%,0.16)');
        ag.addColorStop(0.65, 'hsla(' + G.areaTint + ',75%,50%,0.07)');
        ag.addColorStop(1, 'hsla(' + G.areaTint + ',75%,45%,0)');
        c.fillStyle = ag;
        c.fillRect(0, 0, world.w, world.h);
      }
      G.rings.forEach(function (r) {
        var a = 1 - r.t / r.life;
        c.strokeStyle = 'rgba(255, 210, 122,' + (a * 0.9).toFixed(3) + ')';
        c.lineWidth = 2 + 5 * a;
        c.beginPath(); c.arc(r.x, r.y, r.r, 0, TAU); c.stroke();
      });
      G.streaks.forEach(function (sk) {
        var sa = 1 - sk.t / sk.life;
        c.strokeStyle = 'rgba(255, 226, 150,' + (sa * 0.85).toFixed(3) + ')';
        c.lineWidth = 1.4 + 2.2 * sa;
        c.beginPath(); c.moveTo(sk.x1, sk.y1); c.lineTo(sk.x2, sk.y2); c.stroke();
      });
      G.motes.forEach(function (m) {
        var pulse = 0.75 + 0.25 * Math.sin(m.t * 5);
        var fade = m.life < 3 ? m.life / 3 : 1;
        world.drawGlow(m.x, m.y, 30 * pulse, 'rgba(255,190,100,A)', 0.5 * fade);
        c.fillStyle = 'rgba(255,236,190,' + (0.95 * fade).toFixed(3) + ')';
        c.beginPath(); c.arc(m.x, m.y, m.r * pulse, 0, TAU); c.fill();
      });
      if (G.boss) {
        var b = G.boss;
        var bjx = 0, bjy = 0;
        if (b.mode === 'tele') {
          bjx = Math.sin(b.t * 70) * 3.2; bjy = Math.cos(b.t * 63) * 3.2;
          var ta = 0.45 + 0.35 * Math.sin(b.t * 36);
          c.strokeStyle = 'rgba(255,120,200,' + ta.toFixed(3) + ')';
          c.lineWidth = 3; c.setLineDash([12, 8]);
          c.beginPath(); c.moveTo(b.x + bjx, b.y + bjy);
          c.lineTo(b.x + b.dirx * 420, b.y + b.diry * 420); c.stroke();
          c.setLineDash([]);
        }
        if (b.mode === 'ringTele' || (b.ring && b.ring.tele > 0)) {
          var rp = b.mode === 'ringTele' ? (0.8 - b.modeT) / 0.8 : (0.35 - b.ring.tele) / 0.35;
          var rr = 34 + Math.max(0, Math.min(1, rp)) * 90;
          c.strokeStyle = 'rgba(190,90,255,0.75)'; c.lineWidth = 3; c.setLineDash([10, 7]);
          c.beginPath(); c.arc(b.x, b.y, rr, 0, TAU); c.stroke();
          c.setLineDash([]);
          c.fillStyle = 'rgba(150,60,220,0.12)';
          c.beginPath(); c.arc(b.x, b.y, rr, 0, TAU); c.fill();
        }
        if (b.ring && b.ring.tele <= 0) {
          c.strokeStyle = 'rgba(120,30,180,0.8)'; c.lineWidth = b.ring.band;
          c.beginPath(); c.arc(b.ring.cx, b.ring.cy, b.ring.r, 0, TAU); c.stroke();
          c.strokeStyle = 'rgba(230,170,255,0.85)'; c.lineWidth = 2;
          c.beginPath(); c.arc(b.ring.cx, b.ring.cy, b.ring.r, 0, TAU); c.stroke();
        }
        b.trail.forEach(function (tr) { c.fillStyle = 'rgba(40,10,50,0.22)'; c.beginPath(); c.arc(tr.x, tr.y, b.r * 0.7, 0, TAU); c.fill(); });
        c.save();
        c.translate(bjx, bjy);
        world.drawGlow(b.x, b.y, b.r * 3, 'rgba(150,60,180,A)', 0.35);
        c.fillStyle = b.hit > 0 ? '#f3d9ff' : (b.hp * 2 < b.maxHp ? '#3a1230' : '#1c0f2e');
        c.beginPath(); c.arc(b.x, b.y, b.r, 0, TAU); c.fill();
        c.strokeStyle = b.hp * 2 < b.maxHp ? 'rgba(255,110,160,0.85)' : 'rgba(255,210,122,0.7)'; c.lineWidth = 2; c.stroke();
        c.fillStyle = '#ffd27a';
        c.beginPath(); c.arc(b.x - 13, b.y - 5, 5, 0, TAU); c.arc(b.x + 13, b.y - 5, 5, 0, TAU); c.fill();
        for (var k = 0; k < b.maxHp; k++) {
          c.fillStyle = k < b.hp ? '#ff8e6e' : 'rgba(255,255,255,0.2)';
          c.beginPath(); c.arc(b.x - 18 + k * 18, b.y - b.r - 14, 5, 0, TAU); c.fill();
        }
        c.restore();
      }
      G.gloom.forEach(function (g) {
        var wob = Math.sin(g.t * 6 + g.wob) * 2;
        var flashOn = g.flash > 0;
        var baseCol = flashOn ? '#f3d9ff' : '#150c26';
        var eyeCol = 'rgba(247,236,217,0.9)';
        var j;
        if (g.type === 'dart') {
          var ang = (g.mode === 'tele' || g.mode === 'lunge') ? Math.atan2(g.diry, g.dirx) : Math.atan2(G.p.y - g.y, G.p.x - g.x);
          if (g.mode === 'tele') {
            var ta = 0.35 + 0.35 * Math.sin(g.t * 40);
            c.strokeStyle = 'rgba(255,142,110,' + ta.toFixed(3) + ')';
            c.lineWidth = 2; c.setLineDash([8, 6]);
            c.beginPath(); c.moveTo(g.x, g.y);
            c.lineTo(g.x + Math.cos(ang) * 170, g.y + Math.sin(ang) * 170); c.stroke();
            c.setLineDash([]);
          }
          var jx = g.mode === 'tele' ? Math.sin(g.t * 60) * 2.5 : 0;
          world.drawGlow(g.x, g.y, g.r * 2.6, 'rgba(255,120,90,A)', 0.3);
          c.save(); c.translate(g.x + jx, g.y); c.rotate(ang);
          c.fillStyle = flashOn ? '#f3d9ff' : (g.mode === 'tele' ? '#3a1420' : '#1a0d22');
          c.beginPath(); c.ellipse(0, 0, g.r * 1.75, g.r * 0.72, 0, 0, TAU); c.fill();
          c.fillStyle = eyeCol;
          c.beginPath(); c.arc(g.r * 0.8, -2.5, 2.2, 0, TAU); c.arc(g.r * 0.8, 2.5, 2.2, 0, TAU); c.fill();
          c.restore();
        } else if (g.type === 'splitter') {
          world.drawGlow(g.x, g.y, g.r * 2.8, 'rgba(120,200,160,A)', 0.3);
          c.fillStyle = baseCol;
          c.beginPath(); c.arc(g.x - g.r * 0.45, g.y + wob * 0.3, g.r * 0.72, 0, TAU); c.arc(g.x + g.r * 0.45, g.y - wob * 0.3, g.r * 0.72, 0, TAU); c.fill();
          c.strokeStyle = 'rgba(125,240,200,0.55)'; c.lineWidth = 1.6;
          c.beginPath(); c.arc(g.x, g.y, g.r * 0.55, 0, TAU); c.stroke();
          c.fillStyle = eyeCol;
          c.beginPath(); c.arc(g.x - 4.5, g.y - 2, 2.4, 0, TAU); c.arc(g.x + 4.5, g.y - 2, 2.4, 0, TAU); c.fill();
        } else if (g.type === 'wraith') {
          var wdx = G.p.x - g.x, wdy = G.p.y - g.y, wd = Math.hypot(wdx, wdy) || 1;
          world.drawGlow(g.x, g.y, g.r * 3, 'rgba(150,200,255,A)', 0.28);
          c.globalAlpha = 0.55; c.fillStyle = flashOn ? '#f3d9ff' : '#2a2340';
          c.beginPath(); c.arc(g.x, g.y + wob * 0.4, g.r, 0, TAU); c.fill();
          c.globalAlpha = 1;
          for (j = 0; j < 3; j++) {
            var tw = (g.t * 1.6 + j * 0.33) % 1;
            c.globalAlpha = 0.28 * (1 - tw); c.fillStyle = '#9bd4ff';
            c.beginPath(); c.arc(g.x - (wdx / wd) * tw * 26 + Math.sin(g.t * 5 + j * 2) * 4, g.y - (wdy / wd) * tw * 26 + Math.cos(g.t * 4 + j * 2) * 4, g.r * (0.5 - tw * 0.3), 0, TAU); c.fill();
          }
          c.globalAlpha = 1; c.fillStyle = eyeCol;
          c.beginPath(); c.arc(g.x - 4, g.y - 2, 2.3, 0, TAU); c.arc(g.x + 4, g.y - 2, 2.3, 0, TAU); c.fill();
        } else if (g.type === 'brute') {
          world.drawGlow(g.x, g.y, g.r * 2.5, 'rgba(200,110,60,A)', 0.34);
          c.fillStyle = baseCol;
          c.beginPath(); c.arc(g.x, g.y + wob * 0.3, g.r, 0, TAU); c.fill();
          c.strokeStyle = 'rgba(255,150,90,0.75)'; c.lineWidth = 2.4;
          c.beginPath(); c.arc(g.x, g.y + wob * 0.3, g.r - 1.5, 0, TAU); c.stroke();
          c.strokeStyle = 'rgba(255,120,70,0.6)'; c.lineWidth = 1.6;
          c.beginPath();
          c.moveTo(g.x - g.r * 0.55, g.y - g.r * 0.45); c.lineTo(g.x - g.r * 0.2, g.y - g.r * 0.05); c.lineTo(g.x - g.r * 0.5, g.y + g.r * 0.3);
          c.moveTo(g.x + g.r * 0.5, g.y - g.r * 0.5); c.lineTo(g.x + g.r * 0.18, g.y - g.r * 0.1); c.lineTo(g.x + g.r * 0.45, g.y + g.r * 0.35);
          c.stroke();
          c.fillStyle = '#ffd27a';
          c.beginPath(); c.arc(g.x - 7, g.y - 3, 3.4, 0, TAU); c.arc(g.x + 7, g.y - 3, 3.4, 0, TAU); c.fill();
          for (j = 0; j < g.maxHp; j++) {
            c.fillStyle = j < g.hp ? '#ff8e6e' : 'rgba(255,255,255,0.22)';
            c.beginPath(); c.arc(g.x - (g.maxHp - 1) * 5 + j * 10, g.y - g.r - 11, 4, 0, TAU); c.fill();
          }
        } else {
          var isMini = g.type === 'mini';
          world.drawGlow(g.x, g.y, g.r * (isMini ? 3 : 2.6), isMini ? 'rgba(255,150,110,A)' : 'rgba(140,90,200,A)', 0.32);
          c.fillStyle = baseCol;
          c.beginPath(); c.arc(g.x, g.y + wob * 0.4, g.r, 0, TAU); c.fill();
          c.fillStyle = eyeCol;
          c.beginPath(); c.arc(g.x - (isMini ? 2.6 : 4.5), g.y - 2 + wob * 0.4, isMini ? 1.7 : 2.6, 0, TAU); c.arc(g.x + (isMini ? 2.6 : 4.5), g.y - 2 + wob * 0.4, isMini ? 1.7 : 2.6, 0, TAU); c.fill();
        }
      });
      G.parts.forEach(function (q) {
        var a = 1 - q.t / q.life;
        c.globalAlpha = a; c.fillStyle = q.color;
        c.beginPath(); c.arc(q.x, q.y, q.r * a + 0.5, 0, TAU); c.fill();
      });
      c.globalAlpha = 1;
      var p = G.p;
      p.trail.forEach(function (tr) {
        var a = Math.max(0, 1 - tr.t / 0.3);
        world.drawGlow(tr.x, tr.y, 26 * a, 'rgba(255,180,90,A)', 0.22 * a);
      });
      var blink = p.inv > 0 ? (Math.sin(p.inv * 30) > 0 ? 0.45 : 1) : 1;
      c.globalAlpha = blink;
      world.drawGlow(p.x, p.y, 78, 'rgba(255,190,100,A)', 0.55);
      world.drawKeeper(p.x, p.y, { t: G.t, face: p.face || 1, moving: Math.hypot(p.vx, p.vy) > 30, hurt: p.inv > 0.9, dashing: p.dashT > 0, lantern: hasUnlock('lantern') });
      c.globalAlpha = 1;
      G.floats.forEach(function (f) {
        var a = 1 - f.t / f.life;
        c.globalAlpha = a; c.fillStyle = f.color; c.font = '700 15px ui-sans-serif, system-ui, sans-serif';
        c.textAlign = 'center'; c.fillText(f.text, f.x, f.y);
      });
      c.globalAlpha = 1;
      if (joy.active) {
        c.strokeStyle = 'rgba(255,210,122,0.5)'; c.lineWidth = 2;
        c.beginPath(); c.arc(joy.ox, joy.oy, 46, 0, TAU); c.stroke();
        c.fillStyle = 'rgba(255,210,122,0.35)';
        c.beginPath(); c.arc(joy.ox + joy.x * 46, joy.oy + joy.y * 46, 18, 0, TAU); c.fill();
      }
      if (G.waveBanner > 0) {
        var ba = Math.min(1, G.waveBanner / 0.4);
        c.globalAlpha = ba;
        c.fillStyle = '#ffd27a'; c.textAlign = 'center';
        var fs = Math.round(Math.min(44, world.w * 0.085));
        c.font = '700 ' + fs + 'px Georgia, serif';
        var maxW = world.w - 36;
        var tw = c.measureText(G.bannerText).width;
        if (tw > maxW) { fs = Math.max(16, Math.floor(fs * maxW / tw)); c.font = '700 ' + fs + 'px Georgia, serif'; }
        c.fillText(G.bannerText, world.cx, world.cy - world.R * 0.72);
        c.globalAlpha = 1;
      }
    }
    world.drawDust();
    world.drawVignette();
    // low-health red vignette pulse at 1 heart
    if (G && G.hearts === 1) {
      var lhp = 0.16 + 0.1 * Math.sin(G.t * 5.2);
      var lvg = c.createRadialGradient(world.w / 2, world.h / 2, Math.min(world.w, world.h) * 0.3, world.w / 2, world.h / 2, Math.max(world.w, world.h) * 0.72);
      lvg.addColorStop(0, 'rgba(255, 50, 40, 0)');
      lvg.addColorStop(1, 'rgba(255, 50, 40,' + lhp.toFixed(3) + ')');
      c.fillStyle = lvg; c.fillRect(0, 0, world.w, world.h);
    }
    world.drawGrain();
    if (flash > 0) { c.fillStyle = 'rgba(255,140,110,' + (flash * 0.35).toFixed(3) + ')'; c.fillRect(0, 0, world.w, world.h); }
    c.restore();
    if (state === 'choice' && G) drawChoice(world.ctx);
  }

  /* ---------- HUD ---------- */
  var hudCache = {};
  function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
  function updateHud() {
    if (!G) return;
    setText('score', String(G.score)); setText('wave', String(G.wave)); setText('mult', '\u00d7' + G.mult);
    setText('chain-count', String(G.chain)); setText('wave-quota-label', String(G.wave));
    setText('quota-text', G.quotaDone + '/' + G.quota);
    $('chain-bar').style.width = Math.round(clamp(G.chainT / (2.5 + G.mods.chainBonus), 0, 1) * 100) + '%';
    $('quota-bar').style.width = Math.round(clamp(G.quotaDone / G.quota, 0, 1) * 100) + '%';
    $('chain-box').classList.toggle('hot', G.mult >= 3);
    var hearts = $('hearts');
    var html = '';
    var slots = Math.max(3, Math.min(5, G.hearts));
    for (var i = 0; i < slots; i++) html += '<span class="heart' + (i < G.hearts ? '' : ' lost') + '"></span>';
    if (hudCache.hearts !== html) { hudCache.hearts = html; hearts.innerHTML = html; }
    var chips = '';
    if (G.power.magnet > 0) chips += '<span class="chip">Magnet ' + Math.ceil(G.power.magnet) + 's</span>';
    if (G.power.slow > 0) chips += '<span class="chip">Slow Dusk ' + Math.ceil(G.power.slow) + 's</span>';
    if (G.power.wide > 0) chips += '<span class="chip wide">Wide Pulse \u00d7' + G.power.wide + '</span>';
    if (G.mods.pulseBonus > 0) chips += '<span class="chip">Wide +' + G.mods.pulseBonus + '</span>';
    if (G.mods.dashCdMul < 1) chips += '<span class="chip">Dash -' + Math.round((1 - G.mods.dashCdMul) * 100) + '%</span>';
    if (G.mods.speedMul > 1) chips += '<span class="chip">Swift +' + Math.round((G.mods.speedMul - 1) * 100) + '%</span>';
    if (G.mods.chainBonus > 0) chips += '<span class="chip">Chain +' + G.mods.chainBonus + 's</span>';
    if (G.mods.scoreMul > 1) chips += '<span class="chip">Score +' + Math.round((G.mods.scoreMul - 1) * 100) + '%</span>';
    if (hudCache.chips !== chips) { hudCache.chips = chips; $('powerups').innerHTML = chips; }
  }

  /* ---------- loop ---------- */
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!last) last = ts;
    var raw = Math.min(0.05, (ts - last) / 1000); last = ts;
    var dt = raw;
    if (shake > 0) shake = Math.max(0, shake - 40 * dt);
    if (flash > 0) flash = Math.max(0, flash - dt * 2.2);
    if (hitstop > 0) { hitstop -= dt; dt = 0; }
    else if (slowmo > 0) { slowmo -= raw; dt = raw * 0.45; }
    world.update(raw * (state === 'play' ? 1 : 0.35));
    if (state === 'play' && G) { update(dt); updateHud(); }
    draw();
  }

  /* ---------- wiring ---------- */
  function startGame() { audio.init(); audio.startPad(); audio.click(); newGame(); last = 0; shake = 0; flash = 0; slowmo = 0; hitstop = 0; setState('play'); }
  function toTitle() { audio.click(); audio.setIntensity(0); G = null; setState('title'); }
  function toggleSound() { save.muted = !save.muted; audio.setMuted(save.muted); persist(); syncSoundLabels(); if (!save.muted) { audio.init(); audio.click(); } }

  $('btn-play').addEventListener('click', startGame);
  $('btn-how').addEventListener('click', function () { audio.click(); setState('how'); });
  $('btn-how-back').addEventListener('click', function () { audio.click(); setState('title'); });
  $('btn-pause').addEventListener('click', pauseGame);
  $('btn-resume').addEventListener('click', resumeGame);
  $('btn-restart').addEventListener('click', startGame);
  $('btn-quit').addEventListener('click', toTitle);
  $('btn-again').addEventListener('click', startGame);
  $('btn-title').addEventListener('click', toTitle);
  $('btn-sound-title').addEventListener('click', toggleSound);
  $('btn-sound-pause').addEventListener('click', toggleSound);
  $('btn-mute').addEventListener('click', toggleSound);
  $('btn-pulse').addEventListener('pointerdown', function (e) { e.preventDefault(); doPulse(); });
  $('btn-dash').addEventListener('pointerdown', function (e) { e.preventDefault(); doDash(); });
  window.addEventListener('resize', function () { world.resize(); if (G) { var cl = world.clampToArena(G.p.x, G.p.y, G.p.r); G.p.x = cl.x; G.p.y = cl.y; } });
  window.addEventListener('orientationchange', function () { setTimeout(function () { world.resize(); }, 200); });

  audio.setMuted(save.muted);
  setState('title');
  requestAnimationFrame(frame);

  window.Lumen = { get state() { return state; }, get G() { return G; } };
})();
