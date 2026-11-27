/* SKYHOOK — Aurora Fjord Run
 * world.js — builds the whole fjord: dawn sky dome, aurora ribbons, stars,
 * snow-ridge terrain, dark water, the lit town of Skjervoy, its runway,
 * the lighthouse with a sweeping beam, the clinic pad, and the ring gates.
 * Everything is procedural; nothing is fetched. */
(function () {
  'use strict';
  var C = window.SKYHOOK;
  var THREE = window.THREE;

  function makeCanvasTexture(w, h, draw) {
    var cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    draw(cv.getContext('2d'), w, h);
    var tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function glowSprite(inner, outer) {
    return makeCanvasTexture(128, 128, function (g) {
      var grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
      grad.addColorStop(0, inner);
      grad.addColorStop(0.45, outer);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    });
  }

  function World(scene) {
    this.scene = scene;
    this.auroraMats = [];
    this.beam = null;
    this.beamLight = null;
    this.ringMeshes = [];
    this.propeller = null;
    this.time = 0;
    this.buildSky();
    this.buildTerrain();
    this.buildWater();
    this.buildTown();
    this.buildRunway();
    this.buildLighthouse();
    this.buildClinic();
    this.buildClouds();
  }

  // ---------- Sky: gradient dome, stars, low sun glow, aurora ----------
  World.prototype.buildSky = function () {
    var scene = this.scene;
    // Big inverted sphere with a vertical dawn gradient (deep indigo up top,
    // rose and amber at the horizon).
    var skyGeo = new THREE.SphereGeometry(4200, 32, 18);
    var skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        top: { value: new THREE.Color(0x0a1030) },
        mid: { value: new THREE.Color(0x274b73) },
        low: { value: new THREE.Color(0xe8835a) },
        sunDir: { value: new THREE.Vector3(0.75, 0.10, -0.55).normalize() }
      },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: [
        'varying vec3 vP;',
        'uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 sunDir;',
        'void main(){',
        '  vec3 d = normalize(vP);',
        '  float h = clamp(d.y, -0.08, 1.0);',
        '  vec3 col = mix(low, mid, smoothstep(0.0, 0.22, h));',
        '  col = mix(col, top, smoothstep(0.18, 0.65, h));',
        '  float sun = pow(max(dot(d, sunDir), 0.0), 18.0);',
        '  col += vec3(1.0, 0.55, 0.25) * sun * 0.9;',
        '  float sun2 = pow(max(dot(d, sunDir), 0.0), 4.0);',
        '  col += vec3(0.9, 0.35, 0.15) * sun2 * 0.25;',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n')
    });
    this.skyMesh = new THREE.Mesh(skyGeo, skyMat);
    scene.add(this.skyMesh);

    // Stars: only high in the sky, where the dawn has not washed them out.
    var starCount = 900;
    var pos = new Float32Array(starCount * 3);
    var col = new Float32Array(starCount * 3);
    for (var i = 0; i < starCount; i++) {
      var th = Math.random() * Math.PI * 2;
      var ph = Math.acos(1 - Math.random() * 0.75); // upper dome
      var r = 3800;
      pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = r * Math.cos(ph) + 120;
      pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
      var b = 0.35 + Math.random() * 0.65;
      col[i * 3] = b; col[i * 3 + 1] = b * 0.95; col[i * 3 + 2] = b;
    }
    var starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    var stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
      size: 5, sizeAttenuation: false, vertexColors: true, fog: false,
      transparent: true, opacity: 0.85, depthWrite: false
    }));
    scene.add(stars);

    // Aurora: five tall ribbons of curtain light across the sky — three over
    // the northern horizon (seen on the runway approach) and two high over
    // the southern fjord (seen flying down it).
    var auroraCols = [0x39ff88, 0x2fd8c8, 0x7a5cff];
    for (var a = 0; a < 5; a++) {
      var south = a >= 3;
      var ai = south ? a - 3 : a;
      var w = 1500 + ai * 420, h = 420 + ai * 90;
      var geo = new THREE.PlaneGeometry(w, h, 48, 1);
      var p = geo.attributes.position;
      for (var v = 0; v < p.count; v++) {
        var x = p.getX(v);
        p.setZ(v, Math.sin(x * 0.004 + a * 2.1) * 90 + Math.sin(x * 0.011 + a) * 34);
        p.setY(v, p.getY(v) + Math.sin(x * 0.003 + a * 1.3) * 40);
      }
      geo.computeVertexNormals();
      var mat = new THREE.ShaderMaterial({
        transparent: true, side: THREE.DoubleSide, depthWrite: false,
        blending: THREE.AdditiveBlending, fog: false,
        uniforms: {
          uTime: { value: 0 }, uPhase: { value: a * 2.4 },
          uColor: { value: new THREE.Color(auroraCols[a % 3]) }
        },
        vertexShader: [
          'varying vec2 vUv; uniform float uTime; uniform float uPhase;',
          'void main(){ vUv = uv;',
          '  vec3 p = position;',
          '  p.z += sin(uv.x * 6.0 + uTime * 0.35 + uPhase) * 26.0;',
          '  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }'
        ].join('\n'),
        fragmentShader: [
          'varying vec2 vUv; uniform float uTime; uniform float uPhase; uniform vec3 uColor;',
          'void main(){',
          '  float band = sin(vUv.x * 14.0 + uTime * 0.5 + uPhase) * 0.5 + 0.5;',
          '  float curtain = smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));',
          '  float bottom = smoothstep(0.0, 0.12, vUv.y);',
          '  float a = curtain * (0.25 + 0.55 * band) * bottom;',
          '  gl_FragColor = vec4(uColor, a * 0.85); }'
        ].join('\n')
      });
      var mesh = new THREE.Mesh(geo, mat);
      if (south) {
        mesh.position.set(-250 + ai * 520, 640 + ai * 60, 1050 + ai * 480);
        mesh.rotation.y = Math.PI + 0.1 * ai;
      } else {
        mesh.position.set(-350 + a * 420, 620 + a * 60, -2600 - a * 260);
        mesh.rotation.y = 0.12 * a;
      }
      scene.add(mesh);
      this.auroraMats.push(mat);
    }

    // Lights: cold ambient from the sky, warm low sun from the east.
    scene.add(new THREE.HemisphereLight(0x8fb4d8, 0x1a2b22, 0.85));
    var sun = new THREE.DirectionalLight(0xffb36b, 1.6);
    sun.position.set(1400, 260, -900);
    scene.add(sun);
    var fill = new THREE.DirectionalLight(0x4a6a9a, 0.5);
    fill.position.set(-800, 500, 1200);
    scene.add(fill);
    scene.fog = new THREE.Fog(0x2a3f58, 700, 3400);
  };

  // ---------- Terrain: displaced plane, vertex colours by height/slope ----------
  World.prototype.buildTerrain = function () {
    var size = C.WORLD_HALF * 2, seg = 190;
    var geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    var p = geo.attributes.position;
    var colors = new Float32Array(p.count * 3);
    var snow = new THREE.Color(0xeef4f8), rock = new THREE.Color(0x5d5648);
    var pine = new THREE.Color(0x1e3a26), sand = new THREE.Color(0x8a7a5c);
    var c = new THREE.Color();
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), z = p.getZ(i);
      var h = C.fjordHeight(x, z); // channel, ridges and plateaus in one place
      p.setY(i, h);
      // Colour: snow on high ground, rock on steep, pine low, sand at shore.
      if (h > 95) c.copy(snow);
      else if (h > 55) c.copy(snow).lerp(rock, (95 - h) / 40 * 0.8);
      else if (h > 18) c.copy(rock).lerp(pine, (55 - h) / 37 * 0.7);
      else if (h > 3) c.copy(pine);
      else c.copy(sand);
      // Slope darkening is added by the material's lighting; vary slightly.
      var n = 0.94 + 0.06 * C.noise2(x * 0.05, z * 0.05);
      colors[i * 3] = c.r * n; colors[i * 3 + 1] = c.g * n; colors[i * 3 + 2] = c.b * n;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    var mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = false;
    this.scene.add(mesh);
    this.terrainMesh = mesh;

    // Pine forest: instanced cones on low slopes near the shore.
    var treeGeo = new THREE.ConeGeometry(5, 16, 6);
    var treeMat = new THREE.MeshStandardMaterial({ color: 0x14301c, roughness: 1 });
    var trees = new THREE.InstancedMesh(treeGeo, treeMat, 420);
    var m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3();
    var placed = 0, guard = 0;
    while (placed < 420 && guard++ < 6000) {
      var tx = (Math.random() * 2 - 1) * 1500;
      var tz = (Math.random() * 2 - 1) * 1800;
      var th = C.fjordHeight(tx, tz);
      if (th < 6 || th > 60 || Math.abs(tx) < 170) continue;
      var dTown2 = Math.hypot(tx - C.TOWN.x, tz - C.TOWN.z);
      if (dTown2 < 260) continue;
      var sc = 0.7 + Math.random() * 0.9;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
      s.set(sc, sc * (0.9 + Math.random() * 0.5), sc);
      v.set(tx, th + 7 * s.y, tz);
      m.compose(v, q, s);
      trees.setMatrixAt(placed++, m);
    }
    trees.count = placed;
    this.scene.add(trees);
  };

  // ---------- Water: dark reflective plane + moving sparkle points ----------
  World.prototype.buildWater = function () {
    var geo = new THREE.PlaneGeometry(C.WORLD_HALF * 2, C.WORLD_HALF * 2, 1, 1);
    geo.rotateX(-Math.PI / 2);
    var mat = new THREE.MeshPhongMaterial({
      color: 0x0a2e4a, specular: 0xff9a50, shininess: 90,
      transparent: true, opacity: 0.94
    });
    var water = new THREE.Mesh(geo, mat);
    water.position.y = C.WATER_Y;
    this.scene.add(water);
    this.waterMat = mat;

    // Sun glitter: additive points drifting on the channel.
    var n = 260, pos = new Float32Array(n * 3);
    for (var i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() * 2 - 1) * 140;
      pos[i * 3 + 1] = 0.6;
      pos[i * 3 + 2] = (Math.random() * 2 - 1) * 1800;
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    var pts = new THREE.Points(g, new THREE.PointsMaterial({
      color: 0xffb36b, size: 3.2, sizeAttenuation: true, transparent: true,
      opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    this.scene.add(pts);
    this.glitter = pts;
  };

  // ---------- Town of Skjervoy: lit-window houses on the home plateau ----------
  World.prototype.buildTown = function () {
    var group = new THREE.Group();
    var winTex = makeCanvasTexture(64, 64, function (g) {
      g.fillStyle = '#1c2733'; g.fillRect(0, 0, 64, 64);
      g.fillStyle = '#ffd76a';
      g.fillRect(10, 12, 12, 10); g.fillRect(42, 12, 12, 10);
      g.fillRect(10, 38, 12, 10); g.fillRect(42, 38, 12, 10);
      g.fillStyle = '#7fd4ff'; g.fillRect(26, 22, 12, 14);
    });
    var wallMat = new THREE.MeshStandardMaterial({ map: winTex, emissive: 0xffffff, emissiveMap: winTex, emissiveIntensity: 0.9, roughness: 0.9 });
    var roofMat = new THREE.MeshStandardMaterial({ color: 0x2c2118, roughness: 1 });
    var boxGeo = new THREE.BoxGeometry(1, 1, 1);
    var roofGeo = new THREE.ConeGeometry(1, 1, 4);
    var placed = 0;
    for (var i = 0; i < 46; i++) {
      var hx = C.TOWN.x + (Math.random() * 2 - 1) * 150;
      var hz = C.TOWN.z + (Math.random() * 2 - 1) * 170;
      if (Math.abs(hx) < 60 && Math.abs(hz - C.RUNWAY.z) < 200) continue; // keep runway clear
      var hy = C.fjordHeight(hx, hz);
      var w = 14 + Math.random() * 10, hgt = 9 + Math.random() * 7, d = 12 + Math.random() * 8;
      var house = new THREE.Mesh(boxGeo, wallMat);
      house.scale.set(w, hgt, d);
      house.position.set(hx, hy + hgt / 2, hz);
      house.rotation.y = Math.random() * Math.PI;
      group.add(house);
      var roof = new THREE.Mesh(roofGeo, roofMat);
      roof.scale.set(w * 0.78, hgt * 0.55, d * 0.78);
      roof.position.set(hx, hy + hgt + hgt * 0.27, hz);
      roof.rotation.y = house.rotation.y + Math.PI / 4;
      group.add(roof);
      placed++;
    }
    // Warm street lamps along the town road.
    var lampTex = glowSprite('rgba(255,200,110,1)', 'rgba(255,160,60,0.35)');
    var lampMat = new THREE.SpriteMaterial({ map: lampTex, transparent: true, depthWrite: false });
    for (var l = 0; l < 10; l++) {
      var lx = C.TOWN.x - 120 + l * 28;
      var lz = C.TOWN.z + 60;
      var ly = C.fjordHeight(lx, lz) + 7;
      var spr = new THREE.Sprite(lampMat);
      spr.scale.set(16, 16, 1);
      spr.position.set(lx, ly, lz);
      group.add(spr);
    }
    this.scene.add(group);
  };

  // ---------- Runway: lit strip with edge lights and threshold bars ----------
  World.prototype.buildRunway = function () {
    var R = C.RUNWAY;
    var group = new THREE.Group();
    var y = 10.6;
    var strip = new THREE.Mesh(
      new THREE.PlaneGeometry(R.width, R.length),
      new THREE.MeshStandardMaterial({ color: 0x22262b, roughness: 0.9 })
    );
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(R.x, y, R.z);
    group.add(strip);
    // Centre dashes.
    var dashMat = new THREE.MeshBasicMaterial({ color: 0xf5f5f5 });
    for (var d = -150; d <= 150; d += 30) {
      var dash = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 16), dashMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(R.x, y + 0.1, R.z + d);
      group.add(dash);
    }
    // Edge lights: alternating blue-white glow sprites + small emissive posts.
    var edgeTex = glowSprite('rgba(160,220,255,1)', 'rgba(80,160,255,0.3)');
    var edgeMat = new THREE.SpriteMaterial({ map: edgeTex, transparent: true, depthWrite: false });
    var postGeo = new THREE.SphereGeometry(0.9, 8, 6);
    var postMat = new THREE.MeshBasicMaterial({ color: 0xbfe6ff });
    for (var e = -160; e <= 160; e += 32) {
      [-1, 1].forEach(function (side) {
        var spr = new THREE.Sprite(edgeMat);
        spr.scale.set(9, 9, 1);
        spr.position.set(R.x + side * (R.width / 2 + 1), y + 2.2, R.z + e);
        group.add(spr);
        var post = new THREE.Mesh(postGeo, postMat);
        post.position.set(R.x + side * (R.width / 2 + 1), y + 1, R.z + e);
        group.add(post);
      });
    }
    // Threshold bars (green) at both ends.
    var thMat = new THREE.MeshBasicMaterial({ color: 0x39ff88 });
    [-1, 1].forEach(function (side) {
      var bar = new THREE.Mesh(new THREE.PlaneGeometry(R.width * 0.8, 4), thMat);
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(R.x, y + 0.15, R.z + side * (R.length / 2 - 6));
      group.add(bar);
    });
    // "27" painted numbers, drawn on canvas.
    var numTex = makeCanvasTexture(128, 64, function (g) {
      g.fillStyle = 'rgba(0,0,0,0)'; g.clearRect(0, 0, 128, 64);
      g.fillStyle = '#ffffff'; g.font = 'bold 52px Arial'; g.textAlign = 'center';
      g.fillText('27', 64, 50);
    });
    var num = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 15),
      new THREE.MeshBasicMaterial({ map: numTex, transparent: true })
    );
    num.rotation.x = -Math.PI / 2;
    num.position.set(R.x, y + 0.12, R.z + 120);
    group.add(num);
    this.scene.add(group);
  };

  // ---------- Lighthouse on the headland, sweeping beam ----------
  World.prototype.buildLighthouse = function () {
    var L = C.LIGHTHOUSE;
    var gy = C.fjordHeight(L.x, L.z);
    var group = new THREE.Group();
    var bandTex = makeCanvasTexture(64, 128, function (g) {
      g.fillStyle = '#f2ede2'; g.fillRect(0, 0, 64, 128);
      g.fillStyle = '#c23b2e'; g.fillRect(0, 0, 64, 26); g.fillRect(0, 51, 64, 26); g.fillRect(0, 102, 64, 26);
    });
    var tower = new THREE.Mesh(
      new THREE.CylinderGeometry(5, 7, 34, 12),
      new THREE.MeshStandardMaterial({ map: bandTex, roughness: 0.8 })
    );
    tower.position.set(L.x, gy + 17, L.z);
    group.add(tower);
    var lampRoom = new THREE.Mesh(
      new THREE.CylinderGeometry(4.4, 4.4, 5, 12),
      new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.4, metalness: 0.6 })
    );
    lampRoom.position.set(L.x, gy + 36, L.z);
    group.add(lampRoom);
    var lampGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowSprite('rgba(255,240,180,1)', 'rgba(255,200,90,0.25)'),
      transparent: true, depthWrite: false
    }));
    lampGlow.scale.set(26, 26, 1);
    lampGlow.position.set(L.x, gy + 36, L.z);
    group.add(lampGlow);
    // Rotating beam: long translucent cone + a real spotlight.
    var beamGeo = new THREE.ConeGeometry(16, 320, 12, 1, true);
    beamGeo.rotateX(Math.PI / 2);
    beamGeo.translate(0, 0, -160);
    var beamMat = new THREE.MeshBasicMaterial({
      color: 0xffe9a8, transparent: true, opacity: 0.16,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, fog: false
    });
    var beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(L.x, gy + 36, L.z);
    group.add(beam);
    this.beam = beam;
    var spot = new THREE.SpotLight(0xffe9a8, 900, 700, 0.14, 0.5, 1.2);
    spot.position.set(L.x, gy + 36, L.z);
    this.beamTarget = new THREE.Object3D();
    this.beamTarget.position.set(L.x + 300, gy + 10, L.z);
    sceneAdd(this.scene, this.beamTarget);
    spot.target = this.beamTarget;
    this.scene.add(spot);
    this.beamLight = spot;
    this.scene.add(group);
    function sceneAdd(s, o) { s.add(o); }
  };

  // ---------- Clinic pad: red-cross helipad on the far island ----------
  World.prototype.buildClinic = function () {
    var P = C.CLINIC;
    var y = 8.6;
    var group = new THREE.Group();
    var pad = new THREE.Mesh(
      new THREE.CircleGeometry(26, 28),
      new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 0.9 })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(P.x, y, P.z);
    group.add(pad);
    var ring = new THREE.Mesh(
      new THREE.RingGeometry(22, 26, 28),
      new THREE.MeshBasicMaterial({ color: 0xffd76a })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(P.x, y + 0.1, P.z);
    group.add(ring);
    // Red cross, drawn on canvas.
    var crossTex = makeCanvasTexture(128, 128, function (g) {
      g.clearRect(0, 0, 128, 128);
      g.fillStyle = '#e23b2e';
      g.fillRect(52, 14, 24, 100); g.fillRect(14, 52, 100, 24);
    });
    var cross = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 30),
      new THREE.MeshBasicMaterial({ map: crossTex, transparent: true })
    );
    cross.rotation.x = -Math.PI / 2;
    cross.position.set(P.x, y + 0.15, P.z);
    group.add(cross);
    // Clinic hut with a warm window.
    var hut = new THREE.Mesh(
      new THREE.BoxGeometry(16, 9, 12),
      new THREE.MeshStandardMaterial({ color: 0xd8cfc0, roughness: 0.9 })
    );
    hut.position.set(P.x + 34, y + 4.5, P.z - 8);
    group.add(hut);
    var winGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowSprite('rgba(255,210,120,1)', 'rgba(255,170,60,0.3)'),
      transparent: true, depthWrite: false
    }));
    winGlow.scale.set(14, 14, 1);
    winGlow.position.set(P.x + 26, y + 5, P.z - 8);
    group.add(winGlow);
    this.scene.add(group);
  };

  // ---------- Clouds: soft billboard puffs catching the dawn ----------
  World.prototype.buildClouds = function () {
    var tex = glowSprite('rgba(255,190,150,0.9)', 'rgba(255,150,110,0.25)');
    var mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.5, depthWrite: false });
    this.clouds = [];
    for (var i = 0; i < 26; i++) {
      var spr = new THREE.Sprite(mat);
      var sx = 200 + Math.random() * 160;
      spr.scale.set(sx, sx * 0.32, 1);
      spr.position.set(
        (Math.random() * 2 - 1) * 1700,
        260 + Math.random() * 260,
        (Math.random() * 2 - 1) * 1800
      );
      this.scene.add(spr);
      this.clouds.push(spr);
    }
  };

  // ---------- Ring gates: glowing aurora torus + beacon ----------
  World.prototype.makeRing = function (x, y, z, heading) {
    var group = new THREE.Group();
    var torus = new THREE.Mesh(
      new THREE.TorusGeometry(16, 1.6, 12, 40),
      new THREE.MeshBasicMaterial({ color: 0x39ff88 })
    );
    group.add(torus);
    var glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowSprite('rgba(80,255,150,0.9)', 'rgba(40,200,120,0.25)'),
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    glow.scale.set(52, 52, 1);
    group.add(glow);
    group.position.set(x, y, z);
    group.rotation.y = heading || 0;
    this.scene.add(group);
    this.ringMeshes.push(group);
    return group;
  };

  World.prototype.setRingState = function (idx, state) {
    // state: 'next' (bright green, pulsing), 'done' (dim blue), 'far' (amber).
    var g = this.ringMeshes[idx];
    if (!g) return;
    var torus = g.children[0];
    var glow = g.children[1];
    if (state === 'next') {
      torus.material.color.set(0x39ff88);
      glow.material.color.set(0xffffff);
      glow.scale.set(64, 64, 1);
    } else if (state === 'done') {
      torus.material.color.set(0x2a6a9a);
      glow.scale.set(30, 30, 1);
    } else {
      torus.material.color.set(0xffb52e);
      glow.scale.set(44, 44, 1);
    }
  };

  World.prototype.update = function (dt, t) {
    this.time = t;
    for (var i = 0; i < this.auroraMats.length; i++) {
      this.auroraMats[i].uniforms.uTime.value = t;
    }
    // Lighthouse beam sweeps the fjord.
    if (this.beam) {
      var ang = t * 0.45;
      this.beam.rotation.y = ang;
      var L = C.LIGHTHOUSE;
      var gy = C.fjordHeight(L.x, L.z) + 36;
      this.beamTarget.position.set(L.x + Math.sin(ang) * 320, gy - 26, L.z - Math.cos(ang) * 320);
    }
    // Water glitter drifts slowly downstream.
    if (this.glitter) {
      var pos = this.glitter.geometry.attributes.position;
      for (var j = 0; j < pos.count; j++) {
        var z = pos.getZ(j) + dt * 6;
        if (z > 1800) z = -1800;
        pos.setZ(j, z);
      }
      pos.needsUpdate = true;
    }
    // Clouds drift with the wind.
    if (this.clouds) {
      for (var k = 0; k < this.clouds.length; k++) {
        var c = this.clouds[k];
        c.position.x += dt * 3;
        if (c.position.x > 1900) c.position.x = -1900;
      }
    }
    // Next ring pulses.
    for (var r = 0; r < this.ringMeshes.length; r++) {
      var torus = this.ringMeshes[r].children[0];
      if (torus.material.color.getHex() === 0x39ff88) {
        var s = 1 + Math.sin(t * 4) * 0.08;
        torus.scale.set(s, s, s);
      }
    }
  };

  window.World = World;
})();
