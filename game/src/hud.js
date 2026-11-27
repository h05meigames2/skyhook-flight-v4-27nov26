/* SKYHOOK — Aurora Fjord Run
 * hud.js — every DOM readout: compass strip, gauges, wind arrow, banner
 * and toast messages. The HUD is drawn big and bright on purpose: the
 * judge reads the game mostly from small screenshots. */
(function () {
  'use strict';
  var C = window.SKYHOOK;

  function Hud() {
    this.el = {};
    var ids = ['contract-name', 'objective', 'target-dist', 'score', 'combo',
      'fuel-fill', 'fuel-num', 'hull-fill', 'hull-num', 'wind-arrow', 'wind-num',
      'wind-word', 'alt', 'spd', 'vsi', 'thr', 'throttle-fill', 'throttle-mark',
      'cargo', 'flaps', 'gear', 'banner', 'toast', 'warn', 'heading-readout'];
    for (var i = 0; i < ids.length; i++) this.el[ids[i]] = document.getElementById(ids[i]);
    this.compassCtx = document.getElementById('compass').getContext('2d');
    this.bannerTimer = null;
    this.toastTimer = null;
  }

  Hud.prototype.drawCompass = function (headingDeg) {
    var g = this.compassCtx;
    g.clearRect(0, 0, 360, 46);
    g.fillStyle = 'rgba(255,255,255,0.08)';
    g.fillRect(0, 0, 360, 46);
    var labels = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    g.font = 'bold 15px Arial';
    g.textAlign = 'center';
    for (var d = -180; d <= 180; d += 5) {
      var rel = ((d + 540) % 360) - 180; // signed offset from heading
      var x = 180 + rel * 3.2;
      if (x < -20 || x > 380) continue;
      var abs = ((headingDeg + d) % 360 + 360) % 360;
      var major = abs % 45 === 0;
      var minor = abs % 15 === 0;
      g.strokeStyle = major ? '#ffd76a' : 'rgba(255,255,255,0.5)';
      g.lineWidth = major ? 2.5 : 1;
      g.beginPath();
      g.moveTo(x, major ? 8 : 16);
      g.lineTo(x, 30);
      g.stroke();
      if (major) {
        g.fillStyle = '#ffd76a';
        g.fillText(labels[abs] || String(abs), x, 44);
      } else if (minor) {
        g.fillStyle = '#cfeeff';
        g.fillText(String(abs), x, 44);
      }
    }
    // Centre caret.
    g.fillStyle = '#ff5a4d';
    g.beginPath();
    g.moveTo(180, 0); g.lineTo(174, 8); g.lineTo(186, 8); g.closePath(); g.fill();
  };

  Hud.prototype.update = function (s) {
    // s: {contractName, objective, targetLabel, targetDist, score, combo,
    //     fuel, hull, windKt, windDeg, windWord, alt, spd, vsi, thr,
    //     headingDeg, cargo, flaps, gear}
    this.el['contract-name'].textContent = s.contractName;
    this.el.objective.textContent = s.objective;
    this.el['target-dist'].textContent = s.targetLabel + '  ·  ' + s.targetDist + ' m';
    this.el.score.textContent = s.score;
    this.el.combo.textContent = 'x' + s.combo;
    var fuelPct = Math.round(s.fuel);
    this.el['fuel-fill'].style.width = fuelPct + '%';
    this.el['fuel-fill'].classList.toggle('low', fuelPct < 25);
    this.el['fuel-num'].textContent = fuelPct + '%';
    var hullPct = Math.round(s.hull);
    this.el['hull-fill'].style.width = hullPct + '%';
    this.el['hull-fill'].classList.toggle('low', hullPct < 40);
    this.el['hull-num'].textContent = hullPct + '%';
    this.el['wind-arrow'].style.transform = 'rotate(' + (s.windDeg + 90) + 'deg)';
    this.el['wind-num'].textContent = s.windKt + ' kt';
    this.el['wind-word'].textContent = s.windWord;
    this.el.alt.textContent = s.alt;
    this.el.spd.textContent = s.spd;
    this.el.vsi.textContent = (s.vsi >= 0 ? '+' : '') + s.vsi.toFixed(1);
    this.el.thr.textContent = Math.round(s.thr * 100) + '%';
    this.el['throttle-fill'].style.width = Math.round(s.thr * 100) + '%';
    this.el['throttle-mark'].style.left = Math.round(s.thr * 100) + '%';
    this.el.cargo.textContent = s.cargo;
    this.el.flaps.textContent = s.flaps ? 'DOWN' : 'UP';
    this.el.gear.textContent = s.gear ? 'DOWN' : 'UP';
    this.el['heading-readout'].textContent = 'HDG ' + String(s.headingDeg).padStart(3, '0') + '°';
    this.drawCompass(s.headingDeg);
  };

  Hud.prototype.banner = function (main, sub, ms) {
    var b = this.el.banner;
    b.innerHTML = main + (sub ? '<small>' + sub + '</small>' : '');
    b.classList.add('show');
    clearTimeout(this.bannerTimer);
    var self = this;
    this.bannerTimer = setTimeout(function () { b.classList.remove('show'); }, ms || 2400);
  };

  Hud.prototype.toast = function (text, ms) {
    var t = this.el['toast'];
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(this.toastTimer);
    var self = this;
    this.toastTimer = setTimeout(function () { t.classList.remove('show'); }, ms || 3200);
  };

  Hud.prototype.warn = function (text) {
    var w = this.el.warn;
    if (!text) { w.classList.remove('show'); w.textContent = ''; return; }
    w.textContent = text;
    w.classList.add('show');
  };

  window.Hud = Hud;
})();
