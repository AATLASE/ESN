/* Aatlase · planète en points (canvas 2D, sans dépendance)
   - Suit le curseur quand l'utilisateur bouge.
   - Reprend sa rotation et affiche ses orbites quand l'utilisateur reste immobile.
*/
(function () {
  'use strict';

  /* ---------- Bruit 3D (value noise + fbm) ---------- */
  function hash(x, y, z) {
    var h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1440662683);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967295;
  }
  function fade(t) { return t * t * (3 - 2 * t); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function vnoise(x, y, z) {
    var xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    var u = fade(x - xi), v = fade(y - yi), w = fade(z - zi);
    var c000 = hash(xi, yi, zi), c100 = hash(xi + 1, yi, zi);
    var c010 = hash(xi, yi + 1, zi), c110 = hash(xi + 1, yi + 1, zi);
    var c001 = hash(xi, yi, zi + 1), c101 = hash(xi + 1, yi, zi + 1);
    var c011 = hash(xi, yi + 1, zi + 1), c111 = hash(xi + 1, yi + 1, zi + 1);
    return lerp(
      lerp(lerp(c000, c100, u), lerp(c010, c110, u), v),
      lerp(lerp(c001, c101, u), lerp(c011, c111, u), v),
      w
    );
  }
  function fbm(x, y, z) {
    var s = 0, a = 0.5, f = 1;
    for (var i = 0; i < 5; i++) {
      s += a * vnoise(x * f + 17.3, y * f - 4.1, z * f + 9.7);
      f *= 2.07; a *= 0.5;
    }
    return s;
  }

  /* ---------- Planète ---------- */
  function Planet(canvas, opts) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.opts = opts || {};
    this.reduced = !!this.opts.reducedMotion;
    this.onFrame = this.opts.onFrame || null;

    this.yaw = 2.1;           // rotation propre
    this.tiltX = 0;           // inclinaison suivie (pointeur)
    this.tiltY = 0;
    this.targetX = 0;
    this.targetY = 0;
    this.idle = 0;            // 0 = actif, 1 = immobile (lissé)
    this.idleTarget = 0;
    this.time = 0;
    this.running = false;
    this.visible = true;
    this.last = 0;

    this.build();
    this.resize();

    var self = this;
    this._loop = function (t) { self.frame(t); };

    if ('ResizeObserver' in window) {
      new ResizeObserver(function () { self.resize(); self.drawIfStatic(); }).observe(canvas);
    } else {
      window.addEventListener('resize', function () { self.resize(); self.drawIfStatic(); });
    }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        self.visible = entries[0].isIntersecting;
        if (self.visible) self.start(); else self.stop();
      }).observe(canvas);
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) self.stop(); else self.start();
    });

    if (this.reduced) this.draw(); else this.start();
  }

  Planet.prototype.build = function () {
    var small = window.matchMedia('(max-width: 860px)').matches;
    var N = small ? 1700 : 3000;
    var golden = Math.PI * (3 - Math.sqrt(5));
    var pts = new Float32Array(N * 3);
    var vals = new Float32Array(N);
    for (var i = 0; i < N; i++) {
      var y = 1 - ((i + 0.5) / N) * 2;
      var r = Math.sqrt(1 - y * y);
      var phi = i * golden;
      var x = Math.cos(phi) * r, z = Math.sin(phi) * r;
      pts[i * 3] = x; pts[i * 3 + 1] = y; pts[i * 3 + 2] = z;
      vals[i] = fbm(x * 1.55, y * 1.55, z * 1.55);
    }
    // seuil adaptatif : ~34 % de terres émergées
    var sorted = Array.prototype.slice.call(vals).sort(function (a, b) { return a - b; });
    var thr = sorted[Math.floor(N * 0.66)];
    var land = new Uint8Array(N);
    var landIdx = [];
    for (var j = 0; j < N; j++) {
      if (vals[j] > thr) { land[j] = 1; landIdx.push(j); }
    }
    this.N = N;
    this.pts = pts;
    this.land = land;

    // balises (« points de visibilité ») posées sur des terres
    this.beacons = [];
    var picks = [0.18, 0.47, 0.73, 0.91];
    for (var k = 0; k < picks.length; k++) {
      var idx = landIdx[Math.floor(landIdx.length * picks[k])];
      if (idx !== undefined) this.beacons.push({ i: idx, phase: k * 0.9 });
    }
  };

  Planet.prototype.resize = function () {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var rect = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, rect.width);
    this.h = Math.max(1, rect.height);
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.R = Math.min(this.w / 3.1, this.h / 2.55);
    this.cx = this.w / 2;
    this.cy = this.h / 2;
  };

  Planet.prototype.setPointer = function (nx, ny) {
    // nx, ny dans [-1, 1]
    this.targetX = nx;
    this.targetY = ny;
  };

  Planet.prototype.setIdle = function (isIdle) {
    this.idleTarget = isIdle ? 1 : 0;
    if (this.reduced) { this.idle = this.idleTarget; this.draw(); }
  };

  Planet.prototype.start = function () {
    if (this.reduced || this.running || !this.visible || document.hidden) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this._loop);
  };
  Planet.prototype.stop = function () { this.running = false; };
  Planet.prototype.drawIfStatic = function () { if (!this.running) this.draw(); };

  Planet.prototype.frame = function (t) {
    if (!this.running) return;
    var dt = Math.min(0.05, (t - this.last) / 1000);
    this.last = t;
    this.time += dt;

    // lissage exponentiel
    var k = 1 - Math.exp(-dt * 2.4);
    this.idle += (this.idleTarget - this.idle) * (1 - Math.exp(-dt * (this.idleTarget ? 0.9 : 3.5)));
    var follow = 1 - this.idle;
    this.tiltX += (this.targetX * follow - this.tiltX) * k;
    this.tiltY += (this.targetY * follow - this.tiltY) * k;

    // rotation : à peine perceptible en mouvement, franche à l'arrêt
    var speed = 0.03 + this.idle * 0.17;
    this.yaw += speed * dt;

    this.draw();
    requestAnimationFrame(this._loop);
  };

  Planet.prototype.draw = function () {
    var ctx = this.ctx, R = this.R, cx = this.cx, cy = this.cy;
    var idle = this.idle;
    ctx.clearRect(0, 0, this.w, this.h);

    var yaw = this.yaw + this.tiltX * 0.55;
    var pitch = -0.38 + this.tiltY * 0.28;
    var cyw = Math.cos(yaw), syw = Math.sin(yaw);
    var cp = Math.cos(pitch), sp = Math.sin(pitch);

    /* atmosphère */
    var atm = ctx.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.55);
    atm.addColorStop(0, 'rgba(46, 50, 60, 0.10)');
    atm.addColorStop(0.35, 'rgba(46, 50, 60, 0.035)');
    atm.addColorStop(1, 'rgba(46, 50, 60, 0)');
    ctx.fillStyle = atm;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.55, 0, Math.PI * 2);
    ctx.fill();

    /* orbites : moitié arrière */
    var orbits = [
      { r: 1.42, roll: -0.42, alpha: 0.22 + 0.5 * idle, sat: 0.36, dash: false },
      { r: 1.82, roll: 0.22, alpha: 0.75 * idle, sat: -0.21, dash: true }
    ];
    var self = this;
    function orbitPass(front) {
      for (var o = 0; o < orbits.length; o++) {
        var ob = orbits[o];
        if (ob.alpha < 0.01) continue;
        self.drawOrbit(ob, cp, sp, front);
      }
    }
    orbitPass(false);

    /* disque (occultation) + volume */
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = 'rgb(249, 250, 251)';
    ctx.fill();
    var vol = ctx.createRadialGradient(cx - R * 0.45, cy - R * 0.5, R * 0.1, cx, cy, R * 1.05);
    vol.addColorStop(0, 'rgba(255, 255, 255, 0)');
    vol.addColorStop(0.7, 'rgba(36, 40, 48, 0.025)');
    vol.addColorStop(1, 'rgba(36, 40, 48, 0.09)');
    ctx.fillStyle = vol;
    ctx.fill();

    /* graticule */
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = 'rgba(30, 33, 40, 0.07)';
    var steps = 72, lat, lon, s, x, y, z, x1, z1, y2, z2, drawing;
    for (lat = -60; lat <= 60; lat += 30) {
      var la = lat * Math.PI / 180, ry = Math.sin(la), rr = Math.cos(la);
      ctx.beginPath(); drawing = false;
      for (s = 0; s <= steps; s++) {
        var ang = (s / steps) * Math.PI * 2;
        x = Math.cos(ang) * rr; z = Math.sin(ang) * rr; y = ry;
        x1 = x * cyw + z * syw; z1 = -x * syw + z * cyw;
        y2 = y * cp - z1 * sp; z2 = y * sp + z1 * cp;
        if (z2 > 0) {
          if (!drawing) { ctx.moveTo(cx + x1 * R, cy - y2 * R); drawing = true; }
          else ctx.lineTo(cx + x1 * R, cy - y2 * R);
        } else drawing = false;
      }
      ctx.stroke();
    }
    for (lon = 0; lon < 180; lon += 30) {
      var lo = lon * Math.PI / 180;
      ctx.beginPath(); drawing = false;
      for (s = 0; s <= steps; s++) {
        var t2 = (s / steps) * Math.PI * 2;
        x = Math.cos(t2) * Math.cos(lo); z = Math.cos(t2) * Math.sin(lo); y = Math.sin(t2);
        x1 = x * cyw + z * syw; z1 = -x * syw + z * cyw;
        y2 = y * cp - z1 * sp; z2 = y * sp + z1 * cp;
        if (z2 > 0) {
          if (!drawing) { ctx.moveTo(cx + x1 * R, cy - y2 * R); drawing = true; }
          else ctx.lineTo(cx + x1 * R, cy - y2 * R);
        } else drawing = false;
      }
      ctx.stroke();
    }

    /* points : regroupés par paliers d'opacité pour limiter les fill() */
    var B = 8, b;
    var landPaths = [], seaPaths = [];
    for (b = 0; b < B; b++) { landPaths.push(new Path2D()); seaPaths.push(new Path2D()); }
    var pts = this.pts, land = this.land, N = this.N;
    var dotLand = Math.max(1.05, R / 230), dotSea = Math.max(0.7, R / 400);
    for (var i = 0; i < N; i++) {
      x = pts[i * 3]; y = pts[i * 3 + 1]; z = pts[i * 3 + 2];
      x1 = x * cyw + z * syw; z1 = -x * syw + z * cyw;
      z2 = y * sp + z1 * cp;
      if (z2 <= 0.02) continue;
      y2 = y * cp - z1 * sp;
      var px = cx + x1 * R, py = cy - y2 * R;
      b = Math.min(B - 1, Math.floor(z2 * B));
      if (land[i]) {
        var rad = dotLand * (0.65 + 0.55 * z2);
        landPaths[b].moveTo(px + rad, py);
        landPaths[b].arc(px, py, rad, 0, Math.PI * 2);
      } else {
        seaPaths[b].moveTo(px + dotSea, py);
        seaPaths[b].arc(px, py, dotSea, 0, Math.PI * 2);
      }
    }
    for (b = 0; b < B; b++) {
      var depth = (b + 0.5) / B;
      ctx.fillStyle = 'rgba(28, 31, 38, ' + (0.04 + 0.14 * depth).toFixed(3) + ')';
      ctx.fill(seaPaths[b]);
      ctx.fillStyle = 'rgba(24, 27, 33, ' + (0.18 + 0.72 * depth).toFixed(3) + ')';
      ctx.fill(landPaths[b]);
    }

    /* balises */
    for (var q = 0; q < this.beacons.length; q++) {
      var bc = this.beacons[q], bi = bc.i;
      x = pts[bi * 3]; y = pts[bi * 3 + 1]; z = pts[bi * 3 + 2];
      x1 = x * cyw + z * syw; z1 = -x * syw + z * cyw;
      z2 = y * sp + z1 * cp;
      if (z2 <= 0.15) continue;
      y2 = y * cp - z1 * sp;
      var bx = cx + x1 * R, by = cy - y2 * R;
      var ph = ((this.time * 0.45 + bc.phase) % 1 + 1) % 1;
      var fadeEdge = Math.min(1, (z2 - 0.15) * 4);
      ctx.beginPath();
      ctx.arc(bx, by, 3 + ph * 16, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(226, 96, 58, ' + ((1 - ph) * 0.55 * fadeEdge).toFixed(3) + ')';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bx, by, 2.6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(226, 96, 58, ' + (0.95 * fadeEdge).toFixed(3) + ')';
      ctx.fill();
    }

    /* limbe */
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(28, 31, 38, 0.14)';
    ctx.stroke();

    orbitPass(true);

    if (this.onFrame) this.onFrame(this.yaw, idle);
  };

  Planet.prototype.drawOrbit = function (ob, cp, sp, front) {
    var ctx = this.ctx, R = this.R, cx = this.cx, cy = this.cy;
    var cr = Math.cos(ob.roll), sr = Math.sin(ob.roll);
    var steps = 160, i, t, x, y, z, xr, yr, y2, z2, prevFront = null;
    var rad = ob.r * R;

    function project(t) {
      x = Math.cos(t) * rad; y = 0; z = Math.sin(t) * rad;
      // roulis autour de l'axe z
      xr = x * cr - y * sr; yr = x * sr + y * cr;
      // tangage caméra
      y2 = yr * cp - z * sp; z2 = yr * sp + z * cp;
      return [cx + xr, cy - y2, z2];
    }

    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(28, 31, 38, ' + (ob.alpha * (front ? 0.55 : 0.28)).toFixed(3) + ')';
    if (ob.dash) ctx.setLineDash([2, 6]);
    ctx.beginPath();
    for (i = 0; i <= steps; i++) {
      t = (i / steps) * Math.PI * 2;
      var p = project(t);
      var isFront = p[2] >= 0;
      if (isFront === front) {
        if (prevFront !== front) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
      }
      prevFront = isFront;
    }
    ctx.stroke();
    ctx.restore();

    // satellite
    var st = this.time * ob.sat + (ob.sat > 0 ? 0.6 : 2.4);
    var sp3 = project(st);
    if ((sp3[2] >= 0) !== front) return;
    var a = ob.alpha;
    var g = ctx.createRadialGradient(sp3[0], sp3[1], 0, sp3[0], sp3[1], 14);
    var col = ob.dash ? '28, 31, 38' : '226, 96, 58';
    g.addColorStop(0, 'rgba(' + col + ', ' + (0.35 * a).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(' + col + ', 0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(sp3[0], sp3[1], 14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(' + col + ', ' + Math.min(1, a * 1.6).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(sp3[0], sp3[1], ob.dash ? 2.2 : 3.2, 0, Math.PI * 2); ctx.fill();
  };

  window.AatlasePlanet = Planet;
})();
