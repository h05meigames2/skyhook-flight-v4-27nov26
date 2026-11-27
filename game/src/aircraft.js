/* SKYHOOK — Aurora Fjord Run
 * aircraft.js — the bush plane: built from primitives (orange-and-cream
 * livery, spinning prop, floats, nav lights, landing light) and the arcade
 * flight model: throttle, pitch, bank-to-turn, stall, wind drift, ground
 * and water collision, runway touchdown quality. */
(function () {
  'use strict';
  var C = window.SKYHOOK;
  var THREE = window.THREE;

  function buildPlaneModel() {
    var plane = new THREE.Group();
    var orange = new THREE.MeshStandardMaterial({ color: 0xe8622a, roughness: 0.55, metalness: 0.15 });
    var cream = new THREE.MeshStandardMaterial({ color: 0xf2e8d5, roughness: 0.6, metalness: 0.1 });
    var dark = new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.7, metalness: 0.3 });
    var glass = new THREE.MeshStandardMaterial({ color: 0x1a3a52, roughness: 0.15, metalness: 0.7 });

    // Fuselage: nose cone + body + tail cone, nose points -Z (forward).
    var nose = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.2, 12), orange);
    nose.rotation.x = -Math.PI / 2;
    nose.position.set(0, 0, -3.4);
    plane.add(nose);
    var body = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.55, 4.6, 12), cream);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0, -0.6);
    plane.add(body);
    var tail = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.6, 10), orange);
    tail.rotation.x = Math.PI / 2;
    tail.position.set(0, 0.15, 3.0);
    plane.add(tail);
    // Cabin glass.
    var cabin = new THREE.Mesh(new THREE.SphereGeometry(0.78, 12, 10), glass);
    cabin.scale.set(1, 0.75, 1.5);
    cabin.position.set(0, 0.55, -0.9);
    plane.add(cabin);
    // Main wing (high wing, bush-plane style) + struts.
    var wing = new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.18, 1.9), orange);
    wing.position.set(0, 0.75, -0.7);
    plane.add(wing);
    var wingTipL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 1.9), cream);
    wingTipL.position.set(-4.7, 0.75, -0.7);
    plane.add(wingTipL);
    var wingTipR = wingTipL.clone();
    wingTipR.position.x = 4.7;
    plane.add(wingTipR);
    [-1, 1].forEach(function (s) {
      var strut = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.1, 0.12), dark);
      strut.position.set(s * 1.6, 0.25, -0.7);
      strut.rotation.z = s * 0.5;
      plane.add(strut);
    });
    // Tail: horizontal stabiliser + vertical fin.
    var stab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 1.1), cream);
    stab.position.set(0, 0.35, 3.9);
    plane.add(stab);
    var fin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.5, 1.4), orange);
    fin.position.set(0, 0.9, 3.9);
    plane.add(fin);
    // Floats: this is a fjord plane, it lands on water too.
    [-1, 1].forEach(function (s) {
      var fl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 4.4, 8), dark);
      fl.rotation.x = Math.PI / 2;
      fl.position.set(s * 1.1, -1.05, -0.4);
      plane.add(fl);
      var leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.8, 0.12), dark);
      leg.position.set(s * 1.1, -0.6, -0.4);
      plane.add(leg);
    });
    // Propeller: hub + two blades, spins in update().
    var prop = new THREE.Group();
    var hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.5, 10), dark);
    hub.rotation.x = Math.PI / 2;
    prop.add(hub);
    var bladeGeo = new THREE.BoxGeometry(0.34, 3.4, 0.1);
    var bladeMat = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 0.5 });
    var b1 = new THREE.Mesh(bladeGeo, bladeMat);
    var b2 = new THREE.Mesh(bladeGeo, bladeMat);
    b2.rotation.z = Math.PI / 2;
    prop.add(b1); prop.add(b2);
    prop.position.set(0, 0, -4.6);
    plane.add(prop);
    // Nav lights: red left, green right, white tail strobe.
    var navL = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2a2a }));
    navL.position.set(-4.8, 0.75, -0.7);
    plane.add(navL);
    var navR = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshBasicMaterial({ color: 0x2aff66 }));
    navR.position.set(4.8, 0.75, -0.7);
    plane.add(navR);
    var strobe = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    strobe.position.set(0, 0.4, 4.3);
    plane.add(strobe);
    // Landing light: a real spotlight aimed forward-down, on at dawn.
    var lamp = new THREE.SpotLight(0xffe9b0, 350, 260, 0.32, 0.55, 1.4);
    lamp.position.set(0, -0.6, -4.2);
    var lampTarget = new THREE.Object3D();
    lampTarget.position.set(0, -14, -90);
    plane.add(lampTarget);
    lamp.target = lampTarget;
    plane.add(lamp);

    plane.traverse(function (o) { if (o.isMesh) o.castShadow = false; });
    return { group: plane, prop: prop, strobe: strobe };
  }

  function Aircraft(scene) {
    var built = buildPlaneModel();
    this.group = built.group;
    this.prop = built.prop;
    this.strobe = built.strobe;
    scene.add(this.group);
    this.reset();
  }

  Aircraft.prototype.reset = function () {
    var R = C.RUNWAY;
    this.pos = new THREE.Vector3(R.x, 12, R.z + 60); // on the runway, facing north (+Z)
    this.heading = 0;      // 0 = +Z (north, down the fjord toward the clinic)
    this.pitch = 0;
    this.roll = 0;
    this.speed = 0;
    this.throttle = 0;
    this.vspeed = 0;       // vertical speed, m/s
    this.flaps = false;
    this.gear = true;
    this.fuel = C.FUEL_TANK;
    this.hull = 100;
    this.airborne = false;
    this.grounded = true;
    this.airTime = 0;       // seconds continuously airborne (gates landing score)
    this.strobePhase = 0;
    this.updateModel(0);
  };

  // Place the plane anywhere (used by screenshot staging).
  Aircraft.prototype.place = function (x, y, z, headingDeg, speed, throttle) {
    this.pos.set(x, y, z);
    this.heading = headingDeg * Math.PI / 180;
    this.speed = speed;
    this.throttle = throttle;
    this.pitch = 0; this.roll = 0;
    this.airborne = y > C.fjordHeight(x, z) + 3;
    this.grounded = !this.airborne;
    this.updateModel(0);
  };

  Aircraft.prototype.forward = function () {
    return new THREE.Vector3(-Math.sin(this.heading), 0, Math.cos(this.heading));
  };

  // input: {pitch:-1..1 (up positive), roll:-1..1, throttleDelta, dt}
  // wind: THREE.Vector3 in m/s. Returns an event object for the frame.
  Aircraft.prototype.update = function (input, wind, dt) {
    var ev = { touchedDown: false, touchdownVspeed: 0, crashed: false, ditched: false, stalled: false };
    this.throttle = C.clamp(this.throttle + input.throttleDelta * dt, 0, 1);
    var targetSpeed = this.throttle * C.MAX_SPEED * (this.flaps ? 0.82 : 1);
    var accel = this.grounded ? 14 : 9;
    this.speed += C.clamp(targetSpeed - this.speed, -accel * dt, accel * dt);

    // Attitude follows the stick, eased toward level when released.
    var pitchTarget = input.pitch * 0.42;
    var rollTarget = input.roll * 0.85;
    this.pitch += (pitchTarget - this.pitch) * Math.min(1, dt * 3.2);
    this.roll += (rollTarget - this.roll) * Math.min(1, dt * 3.0);
    if (Math.abs(input.pitch) < 0.05) this.pitch *= Math.max(0, 1 - dt * 1.4);
    if (Math.abs(input.roll) < 0.05) this.roll *= Math.max(0, 1 - dt * 1.2);

    // Bank turns the nose; pitch trades speed for climb.
    this.heading -= Math.sin(this.roll) * C.TURN_RATE * dt * C.clamp(this.speed / C.CRUISE_SPEED, 0.2, 1.4);
    var climb = -Math.sin(this.pitch) * this.speed;
    var stallFactor = C.clamp((this.speed - C.MIN_SPEED * 0.6) / (C.MIN_SPEED * 0.6), 0, 1);
    if (this.speed < C.MIN_SPEED) {
      climb -= (C.MIN_SPEED - this.speed) * 0.55; // sink when slow
      ev.stalled = this.airborne;
    }
    climb *= stallFactor * 0.9 + 0.1;
    this.vspeed = climb;

    var fwd = this.forward();
    this.pos.x += (fwd.x * this.speed + wind.x) * dt;
    this.pos.z += (fwd.z * this.speed + wind.z) * dt;
    this.pos.y += climb * dt;

    // World bounds: soft turn-back at the fjord ends.
    if (Math.abs(this.pos.x) > 1850 || Math.abs(this.pos.z) > 1850) {
      this.heading += Math.PI; // U-turn back into the fjord
      this.pos.x = C.clamp(this.pos.x, -1850, 1850);
      this.pos.z = C.clamp(this.pos.z, -1850, 1850);
    }
    if (this.pos.y > 420) { this.pos.y = 420; this.pitch = Math.min(this.pitch, 0); }

    // Ground / water contact.
    var ground = C.fjordHeight(this.pos.x, this.pos.z);
    var overWater = ground < 0.5;
    var floorY = overWater ? C.WATER_Y : ground;
    if (this.pos.y <= floorY + 1.4) {
      this.pos.y = floorY + 1.4;
      if (this.airborne) {
        ev.touchedDown = true;
        ev.airTime = this.airTime; // landing only counts after real flight
        ev.touchdownVspeed = -this.vspeed;
        if (overWater) ev.ditched = true;
        else if (-this.vspeed > C.CRASH_VSPEED) ev.crashed = true;
      }
      this.airTime = 0;
      this.airborne = false;
      this.grounded = true;
      this.vspeed = 0;
      this.pitch = 0; this.roll = 0;
      // Rolling on the ground bleeds speed unless throttling up.
      if (this.throttle < 0.25) this.speed = Math.max(0, this.speed - 22 * dt);
      else this.speed = Math.max(this.speed, 6);
    } else {
      this.airborne = true;
      this.grounded = false;
      this.airTime += dt;
    }

    // Fuel burns with throttle; empty tank kills the engine.
    if (this.throttle > 0.02 && this.fuel > 0) {
      this.fuel = Math.max(0, this.fuel - (0.06 + this.throttle * C.FUEL_BURN) * dt);
      if (this.fuel <= 0) this.throttle = 0;
    }
    this.updateModel(dt);
    return ev;
  };

  Aircraft.prototype.updateModel = function (dt) {
    this.group.position.copy(this.pos);
    this.group.rotation.set(0, 0, 0);
    this.group.rotateY(this.heading);
    this.group.rotateX(this.pitch);
    this.group.rotateZ(this.roll);
    // Propeller spins faster with throttle; strobe double-blinks.
    this.prop.rotation.z += dt * (4 + this.throttle * 46);
    this.strobePhase += dt;
    var blink = (this.strobePhase % 1.2) < 0.08 || ((this.strobePhase % 1.2) > 0.2 && (this.strobePhase % 1.2) < 0.28);
    this.strobe.material.color.set(blink ? 0xffffff : 0x334455);
  };

  Aircraft.prototype.airspeedKt = function () { return Math.round(this.speed * 1.944); };
  Aircraft.prototype.altitudeM = function () {
    var g = C.fjordHeight(this.pos.x, this.pos.z);
    return Math.max(0, Math.round(this.pos.y - Math.max(g, C.WATER_Y)));
  };
  Aircraft.prototype.headingDeg = function () {
    var d = ((-this.heading * 180 / Math.PI) % 360 + 360) % 360;
    return Math.round(d);
  };

  window.Aircraft = Aircraft;
})();
