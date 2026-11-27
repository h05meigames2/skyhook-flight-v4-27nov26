/* SKYHOOK — Aurora Fjord Run
 * main.js — boots the game: renderer, chase camera, keyboard input, the
 * frame loop, wind gusts, state machine (title / flying / paused / over),
 * mission events into banners and sounds, and the ?shot= staging presets
 * the screenshots are taken from (real renders of this same code). */
(function () {
  'use strict';
  var C = window.SKYHOOK;
  var THREE = window.THREE;

  var canvas = document.getElementById('scene');
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.5, 9000);
  camera.position.set(0, 40, -1050);

  var world = new World(scene);
  var plane = new Aircraft(scene);
  var audio = new SkyAudio();
  var hud = new Hud();
  var missions = new Missions(world, audio);

  // ---- state ----
  var state = 'title'; // title | flying | paused | over
  var keys = {};
  var clock = new THREE.Clock();
  var elapsed = 0;
  var camPos = new THREE.Vector3(0, 40, -1050);
  var camLook = new THREE.Vector3(0, 14, -950);
  var windAngle = 0.6, windKt = C.WIND_BASE;
  var windVec = new THREE.Vector3();
  var warnState = '';
  var lowFuelBeeped = false;
  var shotMode = null;

  var params = new URLSearchParams(window.location.search);
  if (params.has('shot')) shotMode = params.get('shot');

  // ---- DOM wiring ----
  var titleEl = document.getElementById('title-screen');
  var pauseEl = document.getElementById('pause-screen');
  var endEl = document.getElementById('end-screen');
  var hudEl = document.getElementById('hud');
  document.getElementById('start-btn').addEventListener('click', startGame);
  document.getElementById('resume-btn').addEventListener('click', resumeGame);
  document.getElementById('again-btn').addEventListener('click', restartGame);

  window.addEventListener('resize', function () {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  window.addEventListener('keydown', function (e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].indexOf(e.key) >= 0) e.preventDefault();
    keys[e.key.toLowerCase()] = true;
    if (e.key === 'Enter' && state === 'title') startGame();
    if (e.key.toLowerCase() === 'p' && (state === 'flying' || state === 'paused')) {
      if (state === 'flying') pauseGame(); else resumeGame();
    }
    if (e.key.toLowerCase() === 'r' && (state === 'over' || state === 'paused' || state === 'flying')) restartGame();
    if (e.key.toLowerCase() === 'f' && state === 'flying') {
      plane.flaps = !plane.flaps;
      hud.toast(plane.flaps ? 'FLAPS DOWN — slower, steadier' : 'FLAPS UP');
    }
    if (e.key.toLowerCase() === 'g' && state === 'flying') {
      plane.gear = !plane.gear;
      hud.toast(plane.gear ? 'GEAR DOWN' : 'GEAR UP');
    }
    if (e.key === ' ' && state === 'flying') missions.dropCargo(plane);
    if (e.key.toLowerCase() === 'm') {
      var muted = audio.toggleMute();
      hud.toast(muted ? 'SOUND OFF' : 'SOUND ON');
    }
  });
  window.addEventListener('keyup', function (e) { keys[e.key.toLowerCase()] = false; });
  // Mouse: click-drag on the canvas banks the plane, wheel trims throttle.
  var dragging = false, lastX = 0;
  canvas.addEventListener('mousedown', function (e) { dragging = true; lastX = e.clientX; });
  window.addEventListener('mouseup', function () { dragging = false; });
  window.addEventListener('mousemove', function (e) {
    if (!dragging || state !== 'flying') return;
    keys._mouseRoll = C.clamp((e.clientX - lastX) / 40, -1, 1);
    lastX = e.clientX;
  });
  canvas.addEventListener('wheel', function (e) {
    if (state !== 'flying') return;
    e.preventDefault();
    plane.throttle = C.clamp(plane.throttle - Math.sign(e.deltaY) * 0.08, 0, 1);
  }, { passive: false });

  function startGame() {
    audio.ensure();
    titleEl.classList.add('hidden');
    endEl.classList.add('hidden');
    hudEl.classList.remove('hidden');
    state = 'flying';
    hud.banner('CONTRACT 1 — RING RUN', 'Thread all 5 aurora rings', 3000);
    hud.toast('W/S throttle · arrows fly · SPACE drops cargo when loaded');
  }

  function pauseGame() {
    state = 'paused';
    pauseEl.classList.remove('hidden');
    audio.update(0, 0, false);
  }
  function resumeGame() {
    pauseEl.classList.add('hidden');
    state = 'flying';
    clock.getDelta();
  }
  function restartGame() {
    plane.reset();
    missions.resetRun();
    missions.score = 0; missions.combo = 1; missions.comboTimer = 0;
    missions.ringsDone = 0; missions.dropsDone = 0; missions.landingsDone = 0;
    missions.round = 1;
    endEl.classList.add('hidden');
    pauseEl.classList.add('hidden');
    titleEl.classList.add('hidden');
    hudEl.classList.remove('hidden');
    state = 'flying';
    hud.banner('CONTRACT 1 — RING RUN', 'Thread all 5 aurora rings', 2600);
  }

  function endGame(title, text) {
    state = 'over';
    document.getElementById('end-title').textContent = title;
    document.getElementById('end-text').textContent = text;
    document.getElementById('end-score').textContent = missions.score;
    document.getElementById('end-rings').textContent = missions.ringsDone;
    document.getElementById('end-drops').textContent = missions.dropsDone;
    document.getElementById('end-landings').textContent = missions.landingsDone;
    endEl.classList.remove('hidden');
    audio.update(0, 0, false);
  }

  // ---- mission events -> feedback ----
  missions.onEvent = function (type, d) {
    if (type === 'ring') {
      hud.banner('RING ' + d.index + '/5  +' + d.points * d.combo, d.combo > 1 ? 'COMBO x' + d.combo : 'Clean through the gate', 1600);
    } else if (type === 'cargo') {
      hud.banner('CRATE LOADED', 'Clinic cargo aboard — fly low over the red-cross pad', 2600);
      hud.toast('Press SPACE over the clinic pad to drop the crate');
    } else if (type === 'drop') {
      hud.toast('Crate away — watch it fall…');
    } else if (type === 'delivered') {
      hud.banner('DELIVERED  +' + d.points, d.miss <= 12 ? 'DEAD CENTRE on the pad!' : 'Landed ' + d.miss + ' m from the cross', 2600);
      audio.fanfare();
    } else if (type === 'landing') {
      var q = d.quality >= 0.8 ? 'GREASED IT!' : d.quality >= 0.5 ? 'Firm but fair' : 'A bit of a thump';
      hud.banner('TOUCHDOWN  +' + d.points, q + ' · descent ' + d.vspeed.toFixed(1) + ' m/s', 2200);
      audio.thud(d.quality < 0.5);
    } else if (type === 'contract') {
      hud.banner('CONTRACT COMPLETE', d.name + ' · bonus +' + C.CONTRACT_BONUS, 2400);
    } else if (type === 'sortie') {
      hud.banner('SORTIE ' + d.round + ' — WIND RISING', 'The fjord gets gustier every round', 3000);
    } else if (type === 'ditch') {
      hud.banner('DITCHED IN THE FJORD', 'Floats held — taxi to the runway', 2400);
    }
  };

  // ---- wind: slow veer + gusts, stronger each round ----
  function updateWind(dt, t) {
    var gust = Math.sin(t * 0.31) * 0.5 + Math.sin(t * 0.83 + 1.7) * 0.5;
    windKt = C.WIND_BASE + missions.round * 2 + gust * C.WIND_GUST * 0.5 + C.WIND_GUST * 0.3;
    windKt = Math.max(2, windKt);
    windAngle += Math.sin(t * 0.05) * dt * 0.05;
    var wms = windKt * 0.514;
    windVec.set(Math.sin(windAngle) * wms, 0, Math.cos(windAngle) * wms);
  }

  function windWord(kt) {
    if (kt < 5) return 'CALM';
    if (kt < 12) return 'BREEZE';
    if (kt < 20) return 'GUSTY';
    return 'HOWLING';
  }

  // ---- chase camera: smooth follow, widens with speed ----
  function updateCamera(dt) {
    var fwd = plane.forward();
    var speed01 = C.clamp(plane.speed / C.MAX_SPEED, 0, 1);
    var dist = 15 + speed01 * 7;
    var height = 5.5 + speed01 * 2.5;
    var desired = new THREE.Vector3(
      plane.pos.x - fwd.x * dist,
      plane.pos.y + height,
      plane.pos.z - fwd.z * dist
    );
    var ground = C.fjordHeight(desired.x, desired.z);
    desired.y = Math.max(desired.y, Math.max(ground, C.WATER_Y) + 2.5);
    var k = Math.min(1, dt * 4.5);
    camPos.lerp(desired, k);
    var lookTarget = new THREE.Vector3(
      plane.pos.x + fwd.x * 22,
      plane.pos.y + 1.5,
      plane.pos.z + fwd.z * 22
    );
    camLook.lerp(lookTarget, Math.min(1, dt * 6));
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    camera.fov = 62 + speed01 * 10;
    camera.updateProjectionMatrix();
  }

  // ---- HUD snapshot ----
  function updateHud() {
    var t = missions.currentTarget();
    var dx = t.x - plane.pos.x, dy = t.y - plane.pos.y, dz = t.z - plane.pos.z;
    var dist = Math.round(Math.sqrt(dx * dx + dy * dy + dz * dz));
    var windDeg = ((Math.atan2(windVec.x, windVec.z) * 180 / Math.PI) + 360) % 360;
    hud.update({
      contractName: 'ROUND ' + missions.round + ' · ' + missions.contractName(),
      objective: missions.objectiveText(),
      targetLabel: t.label,
      targetDist: dist,
      score: missions.score,
      combo: missions.combo,
      fuel: plane.fuel,
      hull: plane.hull,
      windKt: Math.round(windKt),
      windDeg: Math.round(windDeg),
      windWord: windWord(windKt),
      alt: plane.altitudeM(),
      spd: plane.airspeedKt(),
      vsi: plane.vspeed,
      thr: plane.throttle,
      headingDeg: plane.headingDeg(),
      cargo: missions.hasCargo ? 'CLINIC CRATE' : (missions.crateState === 'falling' ? 'FALLING…' : 'NONE'),
      flaps: plane.flaps,
      gear: plane.gear
    });
  }

  // ---- crash / damage handling ----
  function handleFlightEvent(ev) {
    if (ev.touchedDown && ev.airTime > 2) {
      var res = missions.onTouchdown(plane, ev.touchdownVspeed, ev.ditched);
      if (res === 'runway') {
        // Home base: refuel and repair, always.
        plane.fuel = C.FUEL_TANK;
        plane.hull = Math.min(100, plane.hull + 25);
        lowFuelBeeped = false;
        hud.toast('Refuelled and patched up on runway 27');
      } else if (res === 'rough') {
        var dmg = ev.touchdownVspeed > C.HARD_LANDING_VSPEED
          ? Math.round((ev.touchdownVspeed - C.HARD_LANDING_VSPEED) * 6) : 4;
        plane.hull = Math.max(0, plane.hull - dmg);
        audio.thud(true);
        hud.toast('Rough ground — hull -' + dmg + '%');
        if (plane.hull <= 0) endGame('WRECKED', 'The hull gave out on rough ground. Score kept — fly again.');
      } else if (res === 'ditch') {
        plane.hull = Math.max(0, plane.hull - 18);
        audio.thud(true);
        if (plane.hull <= 0) endGame('SANK', 'The floats gave out in the fjord. Score kept — fly again.');
      }
      if (ev.crashed) {
        plane.hull = Math.max(0, plane.hull - 45);
        audio.thud(true);
        hud.banner('HARD IMPACT', 'Hull -45% — that one hurt', 2200);
        if (plane.hull <= 0) endGame('CRASHED', 'Came down too hard on the rock. Score kept — fly again.');
      }
    }
    if (ev.stalled && plane.altitudeM() < 120) {
      hud.warn('STALL — NOSE DOWN, ADD POWER');
    }
  }

  // ---- screenshot staging: deterministic cinematic states ----
  function applyShotPreset() {
    // All presets start the game immediately with the HUD lit.
    try { audio.ensure(); } catch (e) { /* headless has no audio device */ }
    titleEl.classList.add('hidden');
    hudEl.classList.remove('hidden');
    state = 'flying';
    if (shotMode === '1') {
      // COVER: chase view, first ring glowing dead ahead, aurora above,
      // town lights and runway below-left.
      plane.place(-40, 78, -760, 0, 62, 0.72);
      plane.fuel = 78; missions.score = 1240; missions.combo = 3;
      missions.ringIndex = 0; missions.setRingVisuals();
      hud.banner('RING 1/5', 'Thread the glowing gate', 60000);
    } else if (shotMode === '2') {
      // Low over the water past the lighthouse, crate aboard, clinic ahead.
      missions.contract = 1; missions.hasCargo = true; missions.crateState = 'carried';
      missions.ringIndex = 5; missions.setRingVisuals();
      plane.place(10, 58, -120, 0, 55, 0.6);
      plane.fuel = 61; missions.score = 2310; missions.combo = 2;
      hud.banner('SUPPLY DROP', 'Clinic pad ahead — SPACE to drop', 60000);
    } else if (shotMode === '3') {
      // Final approach to the lit runway at dawn, gear and flaps down.
      // Heading 180 flies south (-Z), back down the fjord to runway 27.
      missions.contract = 2; missions.ringIndex = 5; missions.setRingVisuals();
      plane.place(6, 42, -560, 180, 44, 0.34);
      plane.flaps = true; plane.gear = true;
      plane.fuel = 22; missions.score = 3480; missions.combo = 1;
      hud.banner('FINAL — RUNWAY 27', 'Grease it on the lights', 60000);
    } else if (shotMode === '4') {
      // Through a ring with the aurora overhead, high over the fjord.
      plane.place(90, 102, -300, 0, 68, 0.8);
      missions.ringIndex = 1; missions.setRingVisuals();
      plane.fuel = 84; missions.score = 1780; missions.combo = 4;
      hud.banner('RING 2/5  +400', 'COMBO x4', 60000);
    }
    // Snap the camera in behind the plane so the first frame is already framed.
    updateCamera(1);
  }

  // ---- main loop ----
  function animate() {
    requestAnimationFrame(animate);
    var dt = Math.min(clock.getDelta(), 0.05);
    elapsed += dt;
    updateWind(dt, elapsed);
    world.update(dt, elapsed);
    if (state === 'flying') {
      var pitchIn = 0, rollIn = 0;
      if (keys['arrowup']) pitchIn += 1;
      if (keys['arrowdown']) pitchIn -= 1;
      if (keys['arrowleft']) rollIn -= 1;
      if (keys['arrowright']) rollIn += 1;
      if (keys._mouseRoll) { rollIn += keys._mouseRoll; keys._mouseRoll *= 0.85; if (Math.abs(keys._mouseRoll) < 0.05) keys._mouseRoll = 0; }
      var thrDelta = 0;
      if (keys['w']) thrDelta += C.THROTTLE_RATE;
      if (keys['s']) thrDelta -= C.THROTTLE_RATE;
      var ev = plane.update({ pitch: pitchIn, roll: rollIn, throttleDelta: thrDelta }, windVec, dt);
      handleFlightEvent(ev);
      missions.update(plane, dt);
      // Warnings.
      var warn = '';
      if (plane.fuel <= 0 && plane.airborne) warn = 'FUEL EMPTY — GLIDE TO THE RUNWAY';
      else if (plane.fuel < 20) warn = 'LOW FUEL — ' + Math.round(plane.fuel) + '%';
      else if (plane.hull < 40) warn = 'HULL ' + Math.round(plane.hull) + '% — LAND AND REPAIR';
      else if (ev.stalled && plane.altitudeM() < 120) warn = 'STALL — NOSE DOWN, ADD POWER';
      if (warn !== warnState) { hud.warn(warn); warnState = warn; }
      if (plane.fuel < 20 && plane.fuel > 0 && !lowFuelBeeped) { audio.warnBeep(); lowFuelBeeped = true; }
      if (plane.fuel > 25) lowFuelBeeped = false;
      audio.update(plane.throttle, C.clamp(plane.speed / C.MAX_SPEED, 0, 1), plane.airborne);
      updateHud();
    } else if (state === 'title') {
      // Title screen: slow cinematic orbit over the fjord.
      var t = elapsed * 0.05;
      camera.position.set(Math.sin(t) * 500, 150 + Math.sin(t * 0.7) * 40, -950 + Math.cos(t) * 500);
      camera.lookAt(0, 40, -600);
    } else {
      // flying, paused and over: chase camera behind the plane.
      updateCamera(dt);
    }
    renderer.render(scene, camera);
  }

  // Boot: render one frame behind the title so the backdrop is alive.
  plane.reset();
  updateCamera(1);
  renderer.render(scene, camera);
  if (shotMode) applyShotPreset();
  animate();
})();
