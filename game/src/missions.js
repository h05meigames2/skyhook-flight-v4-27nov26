/* SKYHOOK — Aurora Fjord Run
 * missions.js — the contract loop: three mission types in one sortie.
 * 1 RING RUN: thread 5 aurora rings down the fjord.
 * 2 SUPPLY DROP: carry the clinic crate, drop it low and slow on the pad.
 * 3 RESCUE LANDING: grease the plane onto the lit runway before the fuel
 *    gauge wins. Each success feeds the score and the combo; a full
 *    contract pays a bonus and starts the next, harder round. */
(function () {
  'use strict';
  var C = window.SKYHOOK;
  var THREE = window.THREE;

  // Ring gates snake down the fjord from the runway toward the clinic.
  var RING_SPOTS = [
    { x: -40, y: 70, z: -620 },
    { x: 90, y: 95, z: -260 },
    { x: -70, y: 80, z: 120 },
    { x: 120, y: 110, z: 480 },
    { x: 30, y: 75, z: 820 }
  ];

  function Missions(world, audio) {
    this.world = world;
    this.audio = audio;
    this.contract = 0;          // 0 rings, 1 drop, 2 landing
    this.round = 1;
    this.ringIndex = 0;
    this.ringMeshes = [];
    this.score = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.ringsDone = 0;
    this.dropsDone = 0;
    this.landingsDone = 0;
    this.hasCargo = false;
    this.crate = null;          // falling crate mesh
    this.crateVel = 0;
    this.crateState = 'none';   // none | carried | falling | delivered
    this.onEvent = null;        // (type, data) -> main.js for banners/sound
    this.resetRun();
  }

  Missions.prototype.resetRun = function () {
    this.contract = 0;
    this.ringIndex = 0;
    this.hasCargo = false;
    this.crateState = 'none';
    if (this.crate) { this.world.scene.remove(this.crate); this.crate = null; }
    this.buildRings();
    this.setRingVisuals();
  };

  Missions.prototype.buildRings = function () {
    var self = this;
    this.ringMeshes.forEach(function (g) { self.world.scene.remove(g); });
    this.ringMeshes = [];
    this.world.ringMeshes = [];
    RING_SPOTS.forEach(function (s) {
      var g = self.world.makeRing(s.x, s.y, s.z, 0);
      self.ringMeshes.push(g);
    });
  };

  Missions.prototype.setRingVisuals = function () {
    for (var i = 0; i < this.ringMeshes.length; i++) {
      var st = i < this.ringIndex ? 'done' : (i === this.ringIndex ? 'next' : 'far');
      this.world.setRingState(i, st);
    }
  };

  Missions.prototype.currentTarget = function () {
    if (this.contract === 0) {
      var s = RING_SPOTS[this.ringIndex];
      return { x: s.x, y: s.y, z: s.z, label: 'RING ' + (this.ringIndex + 1) + '/5' };
    }
    if (this.contract === 1) {
      return { x: C.CLINIC.x, y: 8, z: C.CLINIC.z, label: 'CLINIC PAD' };
    }
    return { x: C.RUNWAY.x, y: 11, z: C.RUNWAY.z, label: 'RUNWAY 27' };
  };

  Missions.prototype.contractName = function () {
    return ['RING RUN', 'SUPPLY DROP', 'RESCUE LANDING'][this.contract];
  };

  Missions.prototype.objectiveText = function () {
    if (this.contract === 0) return 'Fly through the glowing rings — ' + this.ringIndex + '/5 down';
    if (this.contract === 1) {
      if (!this.hasCargo) return 'Pick up the crate: land or taxi over the runway crate';
      if (this.crateState === 'falling') return 'Crate falling — watch the pad!';
      return 'Low and slow over the clinic pad, then press SPACE';
    }
    return 'Land on runway 27 before the fuel runs out';
  };

  Missions.prototype.emit = function (type, data) {
    if (this.onEvent) this.onEvent(type, data);
  };

  // Called when the plane touches down. Returns 'refuel' when the runway
  // landing also refuels/repairs (the only way to get fuel back).
  Missions.prototype.onTouchdown = function (plane, vspeed, ditched) {
    var R = C.RUNWAY;
    var onRunway = Math.abs(plane.pos.x - R.x) < R.width / 2 + 6
      && Math.abs(plane.pos.z - R.z) < R.length / 2 + 6;
    if (ditched) {
      this.emit('ditch', {});
      return 'ditch';
    }
    if (!onRunway) return 'rough';
    // Runway touchdown: score the landing quality.
    var quality = C.clamp(1 - vspeed / C.CRASH_VSPEED, 0, 1);
    var pts = Math.round(C.LANDING_MAX_SCORE * quality);
    this.addScore(pts);
    this.landingsDone++;
    this.emit('landing', { points: pts, quality: quality, vspeed: vspeed });
    if (this.contract === 2) {
      this.completeContract();
    } else if (this.contract === 1 && !this.hasCargo && this.crateState === 'none') {
      // Touching the runway in the drop contract picks the crate up.
      this.hasCargo = true;
      this.crateState = 'carried';
      this.emit('cargo', {});
    }
    return 'runway';
  };

  Missions.prototype.completeContract = function () {
    this.addScore(C.CONTRACT_BONUS);
    this.emit('contract', { name: this.contractName(), round: this.round });
    this.contract++;
    if (this.contract === 1) {
      // The ground crew loads the clinic crate while you are still rolling.
      this.hasCargo = true;
      this.crateState = 'carried';
      this.emit('cargo', {});
    }
    if (this.contract > 2) {
      // Full sortie done: harder round, wind picks up, rings reset.
      this.round++;
      this.contract = 0;
      this.ringIndex = 0;
      this.hasCargo = false;
      this.crateState = 'none';
      this.buildRings();
      this.emit('sortie', { round: this.round });
    }
    this.setRingVisuals();
  };

  Missions.prototype.addScore = function (pts) {
    this.score += pts * this.combo;
    this.comboTimer = C.COMBO_WINDOW;
  };

  Missions.prototype.bumpCombo = function () {
    this.combo = Math.min(this.combo + 1, 8);
    this.comboTimer = C.COMBO_WINDOW;
  };

  Missions.prototype.dropCargo = function (plane) {
    if (this.contract !== 1 || !this.hasCargo || this.crateState !== 'carried') return false;
    this.hasCargo = false;
    this.crateState = 'falling';
    var crate = new THREE.Group();
    var box = new THREE.Mesh(
      new THREE.BoxGeometry(3, 3, 3),
      new THREE.MeshStandardMaterial({ color: 0xd8a03c, roughness: 0.8 })
    );
    crate.add(box);
    var chute = new THREE.Mesh(
      new THREE.ConeGeometry(4.5, 2.5, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    chute.position.y = 4.2;
    crate.add(chute);
    crate.position.copy(plane.pos);
    crate.position.y -= 2;
    this.world.scene.add(crate);
    this.crate = crate;
    this.crateVel = 0;
    this.audio.dropWhistle();
    this.emit('drop', {});
    return true;
  };

  Missions.prototype.update = function (plane, dt) {
    // Combo decay.
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 1;
    }

    if (this.contract === 0) {
      // Ring pass: within the torus radius while roughly level with it.
      var s = RING_SPOTS[this.ringIndex];
      var dx = plane.pos.x - s.x, dy = plane.pos.y - s.y, dz = plane.pos.z - s.z;
      var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (dist < 17) {
        this.ringsDone++;
        var pts = C.RING_SCORE;
        this.addScore(pts);
        this.bumpCombo();
        this.audio.chime();
        this.emit('ring', { index: this.ringIndex + 1, points: pts, combo: this.combo });
        this.ringIndex++;
        if (this.ringIndex >= RING_SPOTS.length) this.completeContract();
        else this.setRingVisuals();
      }
    }

    if (this.contract === 1 && this.crateState === 'falling' && this.crate) {
      // Crate falls with a chute: slow descent, slight wind drift.
      this.crateVel = Math.min(this.crateVel + 6 * dt, 7);
      this.crate.position.y -= this.crateVel * dt;
      this.crate.position.x += Math.sin(this.crate.position.y * 0.05) * dt * 1.5;
      var ground = Math.max(C.fjordHeight(this.crate.position.x, this.crate.position.z), C.WATER_Y);
      if (this.crate.position.y <= ground + 1.6) {
        var miss = Math.hypot(this.crate.position.x - C.CLINIC.x, this.crate.position.z - C.CLINIC.z);
        var acc = C.clamp(1 - miss / 90, 0, 1);
        var pts = Math.round(C.DROP_MAX_SCORE * acc);
        this.addScore(pts);
        this.dropsDone++;
        this.audio.thud(false);
        this.emit('delivered', { points: pts, miss: Math.round(miss) });
        this.world.scene.remove(this.crate);
        this.crate = null;
        this.crateState = 'delivered';
        this.completeContract();
      }
    }
  };

  window.Missions = Missions;
})();
