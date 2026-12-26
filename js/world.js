/* Lumen — canvas world renderer. Night courtyard, moon, dust, lanterns. */
(function (global) {
  'use strict';

  function LumenWorld(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.w = 0; this.h = 0; this.dpr = 1;
    this.cx = 0; this.cy = 0; this.R = 200;
    this.dust = [];
    this.stars = [];
    this.buildings = [];
    this.grain = null;
    this.t = 0;
    this.resize();
  }

  LumenWorld.prototype.resize = function () {
    var dpr = Math.min(2, global.devicePixelRatio || 1);
    var w = global.innerWidth, h = global.innerHeight;
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.cx = w / 2;
    this.cy = h / 2;
    this.R = Math.max(110, Math.min(w, h) * 0.5 - 34);
    this.seed();
  };

  LumenWorld.prototype.seed = function () {
    var i;
    this.dust = [];
    var count = Math.round(Math.min(90, (this.w * this.h) / 14000));
    for (i = 0; i < count; i++) {
      this.dust.push({ x: Math.random() * this.w, y: Math.random() * this.h, r: 0.6 + Math.random() * 1.8, s: 6 + Math.random() * 20, p: Math.random() * 6.28, a: 0.08 + Math.random() * 0.22 });
    }
    this.stars = [];
    for (i = 0; i < 70; i++) {
      this.stars.push({ x: Math.random(), y: Math.random() * 0.55, r: 0.4 + Math.random() * 1.1, p: Math.random() * 6.28, s: 0.6 + Math.random() * 1.6 });
    }
    this.buildings = [];
    var x = -10;
    while (x < this.w + 20) {
      var bw = 22 + Math.random() * 40;
      var bh = 40 + Math.random() * (this.h * 0.16);
      var wins = [];
      for (var k = 0; k < Math.floor(bw / 9); k++) {
        for (var j = 0; j < Math.floor(bh / 12); j++) {
          if (Math.random() < 0.22) wins.push({ x: 4 + k * 9, y: 6 + j * 12 });
        }
      }
      this.buildings.push({ x: x, w: bw, h: bh, wins: wins });
      x += bw + 2 + Math.random() * 6;
    }
    if (!this.grain) {
      var gc = document.createElement('canvas');
      gc.width = 128; gc.height = 128;
      var gx = gc.getContext('2d');
      var img = gx.createImageData(128, 128);
      for (var gi = 0; gi < img.data.length; gi += 4) {
        var v = 180 + Math.floor(Math.random() * 75);
        img.data[gi] = v; img.data[gi + 1] = v; img.data[gi + 2] = v;
        img.data[gi + 3] = Math.floor(Math.random() * 26);
      }
      gx.putImageData(img, 0, 0);
      this.grain = gc;
    }
  };

  LumenWorld.prototype.update = function (dt) {
    this.t += dt;
    for (var i = 0; i < this.dust.length; i++) {
      var d = this.dust[i];
      d.x += d.s * dt;
      d.y += Math.sin(this.t * 0.6 + d.p) * 6 * dt - 2 * dt;
      if (d.x > this.w + 6) { d.x = -6; d.y = Math.random() * this.h; }
      if (d.y < -6) d.y = this.h + 6;
    }
  };

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }

  LumenWorld.prototype.drawBackdrop = function () {
    var c = this.ctx, w = this.w, h = this.h, t = this.t;
    var sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0b0818');
    sky.addColorStop(0.45, '#1a1233');
    sky.addColorStop(0.78, '#3a1f3e');
    sky.addColorStop(1, '#5a2c35');
    c.fillStyle = sky; c.fillRect(0, 0, w, h);

    // stars
    for (var i = 0; i < this.stars.length; i++) {
      var s = this.stars[i];
      var a = 0.35 + 0.35 * Math.sin(t * s.s + s.p);
      c.fillStyle = 'rgba(255, 236, 200,' + a.toFixed(3) + ')';
      c.beginPath(); c.arc(s.x * w, s.y * h, s.r, 0, 6.283); c.fill();
    }

    // moon with halo
    var mx = w * 0.78, my = h * 0.2, mr = Math.max(26, Math.min(w, h) * 0.055);
    var halo = c.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 6);
    halo.addColorStop(0, 'rgba(255, 214, 150, 0.34)');
    halo.addColorStop(0.4, 'rgba(255, 170, 110, 0.10)');
    halo.addColorStop(1, 'rgba(255, 170, 110, 0)');
    c.fillStyle = halo; c.beginPath(); c.arc(mx, my, mr * 6, 0, 6.283); c.fill();
    c.fillStyle = '#ffe9c4'; c.beginPath(); c.arc(mx, my, mr, 0, 6.283); c.fill();
    c.fillStyle = 'rgba(214, 160, 110, 0.28)';
    c.beginPath(); c.arc(mx - mr * 0.3, my - mr * 0.15, mr * 0.22, 0, 6.283); c.fill();
    c.beginPath(); c.arc(mx + mr * 0.28, my + mr * 0.25, mr * 0.16, 0, 6.283); c.fill();

    // horizon haze
    var hz = c.createLinearGradient(0, h * 0.55, 0, h);
    hz.addColorStop(0, 'rgba(255, 142, 110, 0)');
    hz.addColorStop(1, 'rgba(255, 142, 110, 0.20)');
    c.fillStyle = hz; c.fillRect(0, h * 0.55, w, h * 0.45);

    // skyline silhouettes
    var base = h * 0.86;
    c.fillStyle = '#0e0a1d';
    for (var b = 0; b < this.buildings.length; b++) {
      var bl = this.buildings[b];
      c.fillRect(bl.x, base - bl.h, bl.w, bl.h + 4);
      c.fillStyle = 'rgba(255, 190, 110, 0.5)';
      for (var k = 0; k < bl.wins.length; k++) c.fillRect(bl.x + bl.wins[k].x, base - bl.h + bl.wins[k].y, 3, 4);
      c.fillStyle = '#0e0a1d';
    }
  };

  // Keeper — hooded lantern-bearer, ~44px tall, Harmattan palette.
  LumenWorld.prototype.drawKeeper = function (x, y, opts) {
    opts = opts || {};
    var c = this.ctx;
    var t = opts.t || 0;
    var face = opts.face || 1;
    var moving = !!opts.moving;
    var hurt = opts.hurt || 0;
    var dashing = !!opts.dashing;
    var bob = moving ? Math.sin(t * 9) * 1.8 : Math.sin(t * 1.8) * 0.6;
    var sway = Math.sin(t * 3.1) * 2.2 + (moving ? Math.sin(t * 9 + 1) * 1.4 : 0);
    var swing = Math.sin(t * 5.2) * 0.42;
    var i, g;

    function figure(alpha, ox, oy, squash) {
      c.save();
      c.globalAlpha = alpha;
      c.translate(x + ox, y + oy + bob);
      c.scale(face * (squash || 1), squash || 1);

      // cloak ground shadow
      c.fillStyle = 'rgba(10, 6, 20, 0.42)';
      c.beginPath(); c.ellipse(0, 20, 15, 4.5, 0, 0, 6.283); c.fill();

      // robe hem — flowing cloth
      c.beginPath();
      c.moveTo(-11 + sway * 0.5, 19);
      c.quadraticCurveTo(-13 + sway, 8, -9 + sway * 0.4, -4);
      c.quadraticCurveTo(-7, -14, 0, -19);
      c.quadraticCurveTo(7, -14, 9 + sway * 0.4, -4);
      c.quadraticCurveTo(13 + sway, 8, 11 + sway * 0.5, 19);
      c.quadraticCurveTo(4 + sway, 22, -2 + sway * 0.7, 20);
      c.quadraticCurveTo(-7 + sway * 0.6, 22, -11 + sway * 0.5, 19);
      c.closePath();
      g = c.createLinearGradient(-12, -18, 12, 20);
      g.addColorStop(0, '#3a2450');
      g.addColorStop(0.55, '#241634');
      g.addColorStop(1, '#150d24');
      c.fillStyle = g; c.fill();
      c.strokeStyle = 'rgba(255, 196, 110, 0.22)'; c.lineWidth = 1; c.stroke();

      // cloth folds catching warm light
      c.strokeStyle = 'rgba(255, 170, 110, 0.20)'; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(-3 + sway * 0.6, 18); c.quadraticCurveTo(-5 + sway * 0.5, 4, -2, -8); c.stroke();
      c.beginPath(); c.moveTo(4 + sway * 0.5, 18); c.quadraticCurveTo(6 + sway * 0.4, 5, 3, -6); c.stroke();

      // hood
      c.beginPath();
      c.moveTo(-8, -6);
      c.quadraticCurveTo(-9, -17, 0, -20);
      c.quadraticCurveTo(9, -17, 8, -6);
      c.quadraticCurveTo(5, -2, 0, -2);
      c.quadraticCurveTo(-5, -2, -8, -6);
      c.closePath();
      g = c.createLinearGradient(0, -20, 0, -2);
      g.addColorStop(0, '#4a2c5c');
      g.addColorStop(1, '#1c1128');
      c.fillStyle = g; c.fill();
      c.strokeStyle = 'rgba(255, 210, 140, 0.30)'; c.lineWidth = 1; c.stroke();

      // face in shadow with warm rim light
      c.beginPath(); c.ellipse(1, -9, 5.2, 5.8, 0, 0, 6.283);
      c.fillStyle = '#0b0616'; c.fill();
      g = c.createRadialGradient(5, -11, 0.5, 3, -9, 7);
      g.addColorStop(0, 'rgba(255, 196, 122, 0.72)');
      g.addColorStop(0.45, 'rgba(255, 142, 110, 0.22)');
      g.addColorStop(1, 'rgba(255, 142, 110, 0)');
      c.fillStyle = g; c.beginPath(); c.arc(4, -10, 7, 0, 6.283); c.fill();
      // faint eye glints
      c.fillStyle = 'rgba(255, 224, 168, 0.85)';
      c.beginPath(); c.arc(2.6, -9.6, 0.85, 0, 6.283); c.fill();
      c.beginPath(); c.arc(5.2, -9.2, 0.7, 0, 6.283); c.fill();

      // arm + lantern on a swinging pivot
      c.save();
      c.translate(8, -3);
      c.rotate(swing);
      c.strokeStyle = '#2c1a3c'; c.lineWidth = 3.2; c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, 0); c.lineTo(7, 4); c.stroke();
      c.strokeStyle = 'rgba(255, 196, 110, 0.35)'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(0.4, -1.2); c.lineTo(7, 2.8); c.stroke();
      var lx = 8, ly = 9;
      var fl = 0.78 + 0.22 * Math.sin(t * 7.3) * Math.sin(t * 3.4);
      g = c.createRadialGradient(lx, ly, 1, lx, ly, 26 * fl);
      g.addColorStop(0, 'rgba(255, 196, 110, 0.55)');
      g.addColorStop(0.5, 'rgba(255, 142, 110, 0.18)');
      g.addColorStop(1, 'rgba(255, 142, 110, 0)');
      c.fillStyle = g; c.beginPath(); c.arc(lx, ly, 26 * fl, 0, 6.283); c.fill();
      c.strokeStyle = '#1a1028'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(7, 4); c.lineTo(lx, ly - 4); c.stroke();
      c.fillStyle = '#ffd27a';
      c.beginPath(); c.moveTo(lx - 2.6, ly - 4); c.lineTo(lx + 2.6, ly - 4); c.lineTo(lx + 3.2, ly + 2); c.lineTo(lx - 3.2, ly + 2); c.closePath(); c.fill();
      c.fillStyle = '#fff2cc';
      c.beginPath(); c.arc(lx, ly - 0.8, 1.5, 0, 6.283); c.fill();
      c.fillStyle = '#1a1028';
      c.fillRect(lx - 3.4, ly - 5, 6.8, 1.4);
      c.fillRect(lx - 3.4, ly + 1.8, 6.8, 1.4);
      c.restore();

      c.restore();
    }

    // dash trail ghosts
    if (dashing) {
      for (i = 3; i >= 1; i--) {
        figure(0.16 * (4 - i) / 3, -face * i * 7, 0, 1 - i * 0.04);
      }
    }
    figure(1, 0, 0, 1);

    // hurt flash
    if (hurt > 0) {
      var a = Math.min(0.65, hurt);
      c.save();
      c.globalCompositeOperation = 'lighter';
      g = c.createRadialGradient(x, y + bob - 2, 2, x, y + bob - 2, 30);
      g.addColorStop(0, 'rgba(255, 220, 180,' + a.toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255, 120, 90, 0)');
      c.fillStyle = g; c.beginPath(); c.arc(x, y + bob - 2, 30, 0, 6.283); c.fill();
      c.restore();
    }
  };

  // Courtyard dressing inside the arena circle: stalls, wares, lantern strings.
  LumenWorld.prototype.drawCourtyard = function (t) {
    var c = this.ctx, cx = this.cx, cy = this.cy, R = this.R;
    if (t == null) t = this.t;
    var i, j, a, px, py, k;

    // rugs laid on the ground near the edge
    var rugs = [
      { a: 0.55, r: 0.78, w: 54, h: 26, c1: '#7a2c3a', c2: '#c98a3a' },
      { a: 2.55, r: 0.72, w: 48, h: 24, c1: '#2c4a6a', c2: '#d9a45a' },
      { a: 4.35, r: 0.80, w: 52, h: 24, c1: '#4a2c5c', c2: '#e0b070' }
    ];
    for (i = 0; i < rugs.length; i++) {
      var rg = rugs[i];
      px = cx + Math.cos(rg.a) * R * rg.r;
      py = cy + Math.sin(rg.a) * R * rg.r;
      c.save();
      c.translate(px, py);
      c.rotate(rg.a + 0.3);
      c.fillStyle = 'rgba(10, 6, 20, 0.35)';
      roundRect(c, -rg.w / 2 + 2, -rg.h / 2 + 3, rg.w, rg.h, 5); c.fill();
      c.fillStyle = rg.c1;
      roundRect(c, -rg.w / 2, -rg.h / 2, rg.w, rg.h, 5); c.fill();
      c.strokeStyle = rg.c2; c.lineWidth = 1.4;
      roundRect(c, -rg.w / 2 + 4, -rg.h / 2 + 4, rg.w - 8, rg.h - 8, 3); c.stroke();
      c.fillStyle = 'rgba(255, 210, 140, 0.28)';
      for (k = 0; k < 4; k++) c.fillRect(-rg.w / 2 + 8 + k * ((rg.w - 16) / 3) - 1.5, -3, 3, 6);
      c.restore();
    }

    // market stalls around the arena edge
    var stalls = [
      { a: 0.25, c1: '#ff8e6e', c2: '#ffe0b0', post: '#3a2440' },
      { a: 1.95, c1: '#d9a45a', c2: '#4a2c5c', post: '#2a1836' },
      { a: 3.65, c1: '#e0556a', c2: '#ffe6c0', post: '#3a2440' },
      { a: 5.25, c1: '#7a5ab0', c2: '#ffc47a', post: '#2a1836' }
    ];
    for (i = 0; i < stalls.length; i++) {
      var st = stalls[i];
      px = cx + Math.cos(st.a) * R * 0.86;
      py = cy + Math.sin(st.a) * R * 0.86;
      c.save();
      c.translate(px, py);
      c.rotate(st.a + 1.5708);
      var sw = 46, sh = 26;
      // ground shadow
      c.fillStyle = 'rgba(8, 5, 18, 0.4)';
      c.beginPath(); c.ellipse(0, 14, sw * 0.6, 8, 0, 0, 6.283); c.fill();
      // posts
      c.fillStyle = st.post;
      c.fillRect(-sw / 2, -10, 3.5, 24);
      c.fillRect(sw / 2 - 3.5, -10, 3.5, 24);
      // counter
      c.fillStyle = '#2a1a38';
      roundRect(c, -sw / 2 + 2, 4, sw - 4, 11, 2); c.fill();
      c.fillStyle = 'rgba(255, 190, 120, 0.22)';
      c.fillRect(-sw / 2 + 4, 5.5, sw - 8, 2);
      // striped awning
      var swayA = Math.sin(t * 1.6 + i * 1.7) * 1.2;
      c.beginPath();
      c.moveTo(-sw / 2 - 4 + swayA, -10);
      c.lineTo(sw / 2 + 4 + swayA, -10);
      c.lineTo(sw / 2 - 2 + swayA, -24);
      c.lineTo(-sw / 2 + 2 + swayA, -24);
      c.closePath();
      c.fillStyle = st.c2; c.fill();
      c.save(); c.clip();
      for (j = -4; j < 6; j++) {
        if (j % 2 === 0) {
          c.fillStyle = st.c1;
          c.beginPath();
          c.moveTo(j * 9 + swayA, -24); c.lineTo(j * 9 + 9 + swayA, -24);
          c.lineTo(j * 9 + 7 + swayA, -10); c.lineTo(j * 9 - 2 + swayA, -10);
          c.closePath(); c.fill();
        }
      }
      c.restore();
      // scalloped valance
      c.fillStyle = st.c1;
      for (j = 0; j < 5; j++) {
        c.beginPath();
        c.arc(-sw / 2 + 5 + j * ((sw - 10) / 4) + swayA, -10, 4.2, 0, 3.1416);
        c.fill();
      }
      // small warm glow under awning
      var gg = c.createRadialGradient(0, 0, 1, 0, 0, 30);
      gg.addColorStop(0, 'rgba(255, 196, 110, 0.28)');
      gg.addColorStop(1, 'rgba(255, 196, 110, 0)');
      c.fillStyle = gg; c.beginPath(); c.arc(0, 0, 30, 0, 6.283); c.fill();
      c.restore();
    }

    // crates and pots scattered near stalls
    var wares = [
      { a: 0.62, r: 0.70, type: 'crate' }, { a: 0.85, r: 0.62, type: 'pot' },
      { a: 2.30, r: 0.68, type: 'crate' }, { a: 2.10, r: 0.60, type: 'pot' },
      { a: 4.02, r: 0.72, type: 'crate' }, { a: 4.20, r: 0.62, type: 'pot' },
      { a: 5.55, r: 0.66, type: 'crate' }, { a: 5.75, r: 0.60, type: 'pot' },
      { a: 1.25, r: 0.88, type: 'crate' }, { a: 3.05, r: 0.88, type: 'pot' }
    ];
    for (i = 0; i < wares.length; i++) {
      var wr = wares[i];
      px = cx + Math.cos(wr.a) * R * wr.r;
      py = cy + Math.sin(wr.a) * R * wr.r;
      c.save(); c.translate(px, py);
      c.fillStyle = 'rgba(8, 5, 18, 0.38)';
      c.beginPath(); c.ellipse(1, 7, wr.type === 'crate' ? 9 : 7, 3, 0, 0, 6.283); c.fill();
      if (wr.type === 'crate') {
        c.fillStyle = '#4a3226';
        roundRect(c, -8, -4, 16, 12, 2); c.fill();
        c.strokeStyle = 'rgba(255, 196, 110, 0.28)'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(-8, 1); c.lineTo(8, 1); c.stroke();
        c.beginPath(); c.moveTo(-3, -4); c.lineTo(-3, 8); c.stroke();
        c.fillStyle = 'rgba(255, 214, 150, 0.18)';
        c.fillRect(-8, -4, 16, 2);
      } else {
        c.fillStyle = '#8a4a32';
        c.beginPath();
        c.moveTo(-5, 7); c.quadraticCurveTo(-8, 0, -4, -3);
        c.lineTo(4, -3); c.quadraticCurveTo(8, 0, 5, 7); c.closePath(); c.fill();
        c.fillStyle = '#2a1a28';
        c.beginPath(); c.ellipse(0, -3, 4.2, 1.6, 0, 0, 6.283); c.fill();
        c.strokeStyle = 'rgba(255, 196, 110, 0.32)'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(-6, 1); c.lineTo(6, 1); c.stroke();
      }
      c.restore();
    }

    // hanging lantern strings across the courtyard
    var strings = [
      { a1: 0.35, a2: 2.05, r: 0.58 },
      { a1: 2.10, a2: 3.80, r: 0.52 },
      { a1: 3.85, a2: 5.45, r: 0.58 },
      { a1: 5.50, a2: 0.30 + 6.283, r: 0.50 }
    ];
    for (i = 0; i < strings.length; i++) {
      var sg = strings[i];
      var x1 = cx + Math.cos(sg.a1) * R * sg.r, y1 = cy + Math.sin(sg.a1) * R * sg.r;
      var x2 = cx + Math.cos(sg.a2) * R * sg.r, y2 = cy + Math.sin(sg.a2) * R * sg.r;
      var mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      var dx = x2 - x1, dy = y2 - y1;
      var len = Math.sqrt(dx * dx + dy * dy) || 1;
      var nx = -dy / len, ny = dx / len;
      var sag = 14;
      var cx1 = mx + nx * sag, cy1 = my + ny * sag;
      c.strokeStyle = 'rgba(40, 24, 54, 0.9)'; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(x1, y1); c.quadraticCurveTo(cx1, cy1, x2, y2); c.stroke();
      for (j = 1; j <= 4; j++) {
        var u = j / 5;
        var iu = 1 - u;
        var bx = iu * iu * x1 + 2 * iu * u * cx1 + u * u * x2;
        var by = iu * iu * y1 + 2 * iu * u * cy1 + u * u * y2;
        var sw = Math.sin(t * 2.4 + i * 1.3 + j) * 0.18;
        c.save();
        c.translate(bx, by);
        c.rotate(sw);
        c.strokeStyle = 'rgba(40, 24, 54, 0.9)'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 6); c.stroke();
        var fl = 0.75 + 0.25 * Math.sin(t * 6.5 + i * 2.1 + j * 1.7);
        var lg = c.createRadialGradient(0, 11, 1, 0, 11, 20 * fl);
        lg.addColorStop(0, 'rgba(255, 196, 110, 0.55)');
        lg.addColorStop(1, 'rgba(255, 196, 110, 0)');
        c.fillStyle = lg; c.beginPath(); c.arc(0, 11, 20 * fl, 0, 6.283); c.fill();
        c.fillStyle = '#ffd27a';
        roundRect(c, -2.6, 7, 5.2, 7, 2); c.fill();
        c.fillStyle = '#1a1028';
        c.fillRect(-3, 6.2, 6, 1.4);
        c.fillRect(-3, 13.4, 6, 1.4);
        c.restore();
      }
    }
  };

  LumenWorld.prototype.drawArena = function () {
    var c = this.ctx, cx = this.cx, cy = this.cy, R = this.R, t = this.t;
    // ground disc
    var g = c.createRadialGradient(cx, cy, R * 0.05, cx, cy, R);
    g.addColorStop(0, 'rgba(74, 46, 82, 0.92)');
    g.addColorStop(0.7, 'rgba(46, 28, 62, 0.92)');
    g.addColorStop(1, 'rgba(26, 16, 40, 0.96)');
    c.fillStyle = g; c.beginPath(); c.arc(cx, cy, R, 0, 6.283); c.fill();

    // rings
    c.save();
    c.strokeStyle = 'rgba(255, 210, 122, 0.16)'; c.lineWidth = 1;
    [0.33, 0.66].forEach(function (k) { c.beginPath(); c.arc(cx, cy, R * k, 0, 6.283); c.stroke(); });
    c.setLineDash([5, 11]);
    c.strokeStyle = 'rgba(255, 210, 122, 0.34)'; c.lineWidth = 1.5;
    c.beginPath(); c.arc(cx, cy, R, 0, 6.283); c.stroke();
    c.setLineDash([]);
    // rotating ticks
    c.translate(cx, cy); c.rotate(t * 0.06);
    c.strokeStyle = 'rgba(255, 142, 110, 0.3)'; c.lineWidth = 2;
    for (var i = 0; i < 12; i++) {
      c.rotate(6.283 / 12);
      c.beginPath(); c.moveTo(R + 6, 0); c.lineTo(R + 16, 0); c.stroke();
    }
    c.restore();

    // central lantern sigil
    c.save();
    c.translate(cx, cy);
    c.strokeStyle = 'rgba(255, 210, 122, 0.22)'; c.lineWidth = 2;
    c.beginPath(); c.arc(0, 0, 26, 0, 6.283); c.stroke();
    c.rotate(-t * 0.25);
    c.fillStyle = 'rgba(255, 210, 122, 0.5)';
    for (var j = 0; j < 4; j++) {
      c.rotate(6.283 / 4);
      c.beginPath(); c.arc(26, 0, 3, 0, 6.283); c.fill();
    }
    c.restore();

    // lantern posts around rim
    for (var p = 0; p < 8; p++) {
      var a = (p / 8) * 6.283 + 0.4;
      var lx = cx + Math.cos(a) * (R + 22), ly = cy + Math.sin(a) * (R + 22);
      var fl = 0.75 + 0.25 * Math.sin(t * 7 + p * 2.1) * Math.sin(t * 3.1 + p);
      var lg = c.createRadialGradient(lx, ly - 18, 1, lx, ly - 18, 46 * fl);
      lg.addColorStop(0, 'rgba(255, 196, 110, 0.5)');
      lg.addColorStop(1, 'rgba(255, 196, 110, 0)');
      c.fillStyle = lg; c.beginPath(); c.arc(lx, ly - 18, 46 * fl, 0, 6.283); c.fill();
      c.strokeStyle = '#1a1028'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(lx, ly + 4); c.lineTo(lx, ly - 14); c.stroke();
      c.fillStyle = '#ffcf85';
      c.beginPath(); c.arc(lx, ly - 18, 4.2, 0, 6.283); c.fill();
    }
  };

  LumenWorld.prototype.drawDust = function () {
    var c = this.ctx;
    for (var i = 0; i < this.dust.length; i++) {
      var d = this.dust[i];
      c.fillStyle = 'rgba(255, 200, 150,' + d.a.toFixed(3) + ')';
      c.beginPath(); c.arc(d.x, d.y, d.r, 0, 6.283); c.fill();
    }
  };

  LumenWorld.prototype.drawVignette = function () {
    var c = this.ctx, w = this.w, h = this.h;
    var v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.72);
    v.addColorStop(0, 'rgba(8, 5, 16, 0)');
    v.addColorStop(1, 'rgba(8, 5, 16, 0.72)');
    c.fillStyle = v; c.fillRect(0, 0, w, h);
  };

  LumenWorld.prototype.drawGrain = function () {
    if (!this.grain) return;
    var c = this.ctx, w = this.w, h = this.h;
    var ox = Math.floor((this.t * 31) % 128), oy = Math.floor((this.t * 47) % 128);
    c.save();
    c.globalAlpha = 0.5;
    c.globalCompositeOperation = 'overlay';
    for (var y = -oy; y < h; y += 128) {
      for (var x = -ox; x < w; x += 128) c.drawImage(this.grain, x, y);
    }
    c.restore();
  };

  LumenWorld.prototype.drawGlow = function (x, y, r, color, alpha) {
    if (!isFinite(x)||!isFinite(y)||!isFinite(r)||r<=0) return;
    var c = this.ctx;
    var g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color.replace('A', String(alpha == null ? 0.55 : alpha)));
    g.addColorStop(1, color.replace('A', '0'));
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fill();
  };

  LumenWorld.prototype.clampToArena = function (x, y, pad) {
    var dx = x - this.cx, dy = y - this.cy;
    var max = this.R - (pad || 0);
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d > max) { x = this.cx + dx / d * max; y = this.cy + dy / d * max; }
    return { x: x, y: y };
  };

  LumenWorld.roundRect = roundRect;
  global.LumenWorld = LumenWorld;
})(window);
