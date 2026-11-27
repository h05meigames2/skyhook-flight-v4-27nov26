/* SKYHOOK — Aurora Fjord Run
 * config.js — every tunable number and the shared fjord height function.
 * The height function is the single source of truth for terrain shape,
 * collision, the runway pad and the water line, so world.js and
 * aircraft.js can never disagree about where the ground is. */
(function () {
  'use strict';

  // Deterministic value-noise: no Math.random in terrain, so the fjord is
  // identical on every load and every screenshot.
  function hash2(ix, iz) {
    var s = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453;
    return s - Math.floor(s);
  }
  function smooth(t) { return t * t * (3 - 2 * t); }
  function noise2(x, z) {
    var ix = Math.floor(x), iz = Math.floor(z);
    var fx = x - ix, fz = z - iz;
    var a = hash2(ix, iz), b = hash2(ix + 1, iz);
    var c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
    var u = smooth(fx), v = smooth(fz);
    return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
  }
  function fbm(x, z) {
    return noise2(x * 0.011, z * 0.011) * 0.62
      + noise2(x * 0.031 + 7.3, z * 0.031 + 2.9) * 0.26
      + noise2(x * 0.083 + 3.1, z * 0.083 + 9.4) * 0.12;
  }

  // The fjord runs along Z. x = 0 is the water channel. Ridges rise with
  // |x|; the channel floor sinks below the water line. The two flattened
  // plateaus (town + runway, clinic pad) are applied AFTER the sink, so
  // they stay dry and level — this function is the single source of truth
  // for terrain shape, collision and the runway pad.
  function fjordHeight(x, z) {
    var ax = Math.abs(x);
    var channel = Math.max(0, (ax - 150) / 260);           // 0 inside channel
    var ridge = 26 + 150 * channel * channel + 60 * fbm(x, z) * channel;
    var along = 14 * noise2(z * 0.02, 5.5) * channel;      // rolling ridges
    var h = ridge + along;
    if (ax < 150) {                                          // channel floor
      var t = ax / 150;
      h = h + (-14 - h) * (1 - t * t);
    }
    // Flatten the home plateau (town + runway) around z = -950: flat 10
    // within 200 m, blending out by 460 m.
    var dTown = Math.sqrt(x * x + (z + 950) * (z + 950));
    var flat = Math.max(0, Math.min(1, 1 - (dTown - 200) / 260));
    flat = flat * flat * (3 - 2 * flat);
    h = h * (1 - flat) + 10 * flat;
    // Flatten the clinic island pad around z = +1150: flat 8 within 120 m.
    var dPad = Math.sqrt((x - 40) * (x - 40) + (z - 1150) * (z - 1150));
    var flat2 = Math.max(0, Math.min(1, 1 - (dPad - 120) / 160));
    flat2 = flat2 * flat2 * (3 - 2 * flat2);
    h = h * (1 - flat2) + 8 * flat2;
    return h;
  }

  window.SKYHOOK = {
    // World
    WATER_Y: 0,
    WORLD_HALF: 1900,          // terrain spans -1900..1900 on X and Z
    RUNWAY: { x: 0, z: -950, heading: 0, length: 340, width: 34 },
    TOWN: { x: 150, z: -950 },
    LIGHTHOUSE: { x: 235, z: -430 },
    CLINIC: { x: 40, z: 1150 },
    // Flight model
    MAX_SPEED: 96,             // m/s at full throttle
    MIN_SPEED: 24,             // below this the wing stops flying
    CRUISE_SPEED: 58,
    PITCH_RATE: 0.55,          // rad/s at full stick
    ROLL_RATE: 1.35,
    TURN_RATE: 0.42,           // heading rad/s per unit bank
    THROTTLE_RATE: 0.55,
    FUEL_BURN: 0.55,           // %/s at full throttle (plus base 0.06)
    FUEL_TANK: 100,
    // Damage
    CRASH_VSPEED: 9,           // m/s descent that bends the hull on touchdown
    HARD_LANDING_VSPEED: 5.5,
    // Scoring
    RING_SCORE: 100,
    DROP_MAX_SCORE: 300,
    LANDING_MAX_SCORE: 200,
    CONTRACT_BONUS: 150,
    COMBO_WINDOW: 8,           // seconds to keep the combo alive
    // Wind
    WIND_BASE: 6,              // kt
    WIND_GUST: 14,
    // Helpers
    fjordHeight: fjordHeight,
    noise2: noise2,
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; }
  };
})();
