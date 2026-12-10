/* ==========================================================================
   The Secret Cloud — First-Person Street, Gloved-Wrist & AR/Device Instrument
   (experience/instrument.js)
   Choreographs:
     1. Aerial dive into street-level Trailhead view
     2. First-person gaze tilting down as gloved hands lift the wrist instrument
     3. Seamless zoom through the gloved hands until the instrument's inner bezel
        locks flush as the phone/screen's inner border (no fingers in view)
     4. Dual live modes:
        - AR Lens: Live camera (or 360° twilight street view) + ethereal AR
          volumetric light pillars & ground streams guiding you to the sound + radar
        - Device Mode: Non-AR pure obsidian instrument with 3D volumetric light
          horizon & expanded acoustic astrolabe radar
   ========================================================================== */
(function () {
  "use strict";

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function easeOutQuart(t) {
    return 1 - Math.pow(1 - t, 4);
  }

  function cardinalFromDeg(deg) {
    var dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    var idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
    return dirs[idx];
  }

  // Deterministic pseudo-random park silhouettes for the 360° street-level panorama
  var PARK_TREES = (function () {
    var arr = [];
    var seed = 4217;
    function rnd() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }
    for (var i = 0; i < 44; i++) {
      // Leave a natural trail clearing around ~222 deg SW (approx -2.4 rad / +3.88 rad)
      var ang = (i / 44) * Math.PI * 2 + (rnd() - 0.5) * 0.11;
      var dist = 7 + rnd() * 48;
      // Keep immediate trail corridor clear
      if (Math.abs(wrapAngle(ang - 3.92)) < 0.22 && dist < 24) {
        dist += 22;
      }
      arr.push({
        angle: wrapAngle(ang),
        dist: dist,
        height: 5.5 + rnd() * 7.5,
        crownW: 3.2 + rnd() * 5.2,
        swayPhase: rnd() * Math.PI * 2,
        tint: rnd()
      });
    }
    arr.sort(function (a, b) { return b.dist - a.dist; });
    return arr;
  })();

  var LIGHT_MOTES = (function () {
    var arr = [];
    for (var i = 0; i < 64; i++) {
      arr.push({
        angle: (Math.random() - 0.5) * Math.PI * 2,
        dist: 2 + Math.random() * 26,
        y: 0.15 + Math.random() * 2.6,
        speed: 0.2 + Math.random() * 0.55,
        phase: Math.random() * Math.PI * 2,
        size: 1.0 + Math.random() * 2.0
      });
    }
    return arr;
  })();

  window.createFirstPersonInstrument = function (bridge) {
    var fpLayer = document.getElementById("fp-layer");
    var streetCanvas = document.getElementById("street-bg-canvas");
    var streetCtx = streetCanvas.getContext("2d");
    var deviceWin = document.getElementById("device-window");
    var deviceCanvas = document.getElementById("device-canvas");
    var devCtx = deviceCanvas.getContext("2d");
    var arVideo = document.getElementById("ar-video");

    var exitSkyBtn = document.getElementById("fp-exit-sky");
    var headingText = document.getElementById("fp-heading-text");
    var modeArBtn = document.getElementById("mode-ar-btn");
    var modeDevBtn = document.getElementById("mode-device-btn");
    var arCamBtn = document.getElementById("ar-cam-btn");
    var arFlipBtn = document.getElementById("ar-flip-btn");
    var compassBtn = document.getElementById("fp-compass-btn");
    var bezelSub = document.getElementById("bezel-sub");
    var targetNameEl = document.getElementById("fp-target-name");
    var targetDistEl = document.getElementById("fp-target-dist");
    var targetWarmthEl = document.getElementById("fp-target-warmth");
    var walkBtn = document.getElementById("fp-walk-btn");
    var walkLabel = document.getElementById("fp-walk-label");

    var fp = {
      active: false,
      phase: "idle", // "diving" | "wrist" | "zooming" | "locked" | "exiting"
      phaseStart: 0,
      mode: "ar", // "ar" | "device"
      heading: (224 * Math.PI) / 180, // Facing SW down the trail toward Cottonwood Creek
      vHeading: 0,
      pitch: 0,
      vPitch: 0,
      walkingHeld: false,
      autoWalkDrop: null,
      walkCycle: 0,
      vw: window.innerWidth,
      vh: window.innerHeight,
      dpr: Math.min(window.devicePixelRatio || 1, 2),
      camActive: false,
      camFacing: "environment",
      camStream: null,
      motionActive: false,
      keys: {}
    };

    function resize() {
      fp.vw = window.innerWidth;
      fp.vh = window.innerHeight;
      fp.dpr = Math.min(window.devicePixelRatio || 1, 2);
      streetCanvas.width = Math.max(1, Math.round(fp.vw * fp.dpr));
      streetCanvas.height = Math.max(1, Math.round(fp.vh * fp.dpr));
      if (fp.phase === "locked") {
        syncDeviceCanvasSize(fp.vw, fp.vh);
      }
    }
    window.addEventListener("resize", resize, { passive: true });

    function syncDeviceCanvasSize(cssW, cssH) {
      var targetW = Math.max(180, Math.round(cssW * fp.dpr));
      var targetH = Math.max(220, Math.round(cssH * fp.dpr));
      if (Math.abs(deviceCanvas.width - targetW) > 2 || Math.abs(deviceCanvas.height - targetH) > 2) {
        deviceCanvas.width = targetW;
        deviceCanvas.height = targetH;
      }
    }

    // -------------------------------------------------------------------------
    // Camera AR Stream & DeviceOrientation Sensors
    // -------------------------------------------------------------------------
    function stopCamera() {
      if (fp.camStream) {
        fp.camStream.getTracks().forEach(function (t) { t.stop(); });
        fp.camStream = null;
      }
      arVideo.srcObject = null;
      fp.camActive = false;
      arCamBtn.setAttribute("aria-pressed", "false");
      arCamBtn.textContent = "\u25C9 Live Camera";
      arFlipBtn.hidden = true;
    }

    function startCamera(facing) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        arCamBtn.textContent = "No Camera API";
        setTimeout(function () { arCamBtn.textContent = "\u25C9 Live Camera"; }, 2000);
        return;
      }
      fp.camFacing = facing || fp.camFacing;
      if (fp.camStream) {
        fp.camStream.getTracks().forEach(function (t) { t.stop(); });
      }
      arCamBtn.textContent = "Opening Lens...";
      navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: fp.camFacing },
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      }).then(function (stream) {
        if (!fp.active || fp.mode !== "ar") {
          stream.getTracks().forEach(function (t) { t.stop(); });
          return;
        }
        fp.camStream = stream;
        arVideo.srcObject = stream;
        arVideo.play().catch(function () {});
        fp.camActive = true;
        arCamBtn.setAttribute("aria-pressed", "true");
        arCamBtn.textContent = "\u25C9 Live AR On";
        arFlipBtn.hidden = false;
      }).catch(function () {
        fp.camActive = false;
        arCamBtn.setAttribute("aria-pressed", "false");
        arCamBtn.textContent = "Twilight Sim (Cam Denied)";
        setTimeout(function () {
          if (!fp.camActive) arCamBtn.textContent = "\u25C9 Live Camera";
        }, 2600);
      });
    }

    arCamBtn.addEventListener("click", function () {
      if (fp.camActive) {
        stopCamera();
      } else {
        startCamera(fp.camFacing);
      }
    });

    arFlipBtn.addEventListener("click", function () {
      var next = fp.camFacing === "environment" ? "user" : "environment";
      startCamera(next);
    });

    function onDeviceOrientation(e) {
      if (!fp.motionActive || !fp.active) return;
      var headingDeg = null;
      if (typeof e.webkitCompassHeading === "number") {
        headingDeg = e.webkitCompassHeading;
      } else if (typeof e.alpha === "number") {
        headingDeg = (360 - e.alpha) % 360;
      }
      if (headingDeg !== null) {
        var targetRad = (headingDeg * Math.PI) / 180;
        var diff = wrapAngle(targetRad - fp.heading);
        fp.heading = wrapAngle(fp.heading + diff * 0.22);
      }
      if (typeof e.beta === "number") {
        // Upright phone (~75-85 deg beta) -> level horizon pitch ~ 0
        var targetPitch = clamp((e.beta - 78) * -0.012, -0.38, 0.38);
        fp.pitch = lerp(fp.pitch, targetPitch, 0.18);
      }
    }

    compassBtn.addEventListener("click", function () {
      if (fp.motionActive) {
        fp.motionActive = false;
        window.removeEventListener("deviceorientation", onDeviceOrientation, true);
        compassBtn.setAttribute("aria-pressed", "false");
        return;
      }
      if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
        DeviceOrientationEvent.requestPermission().then(function (res) {
          if (res === "granted") {
            fp.motionActive = true;
            compassBtn.setAttribute("aria-pressed", "true");
            window.addEventListener("deviceorientation", onDeviceOrientation, true);
          }
        }).catch(function () {});
      } else if (typeof DeviceOrientationEvent !== "undefined") {
        fp.motionActive = true;
        compassBtn.setAttribute("aria-pressed", "true");
        window.addEventListener("deviceorientation", onDeviceOrientation, true);
      }
    });

    // Mode Toggle: AR Lens vs Non-AR Device Mode
    function setMode(m) {
      fp.mode = m;
      var isAr = m === "ar";
      modeArBtn.setAttribute("aria-pressed", isAr ? "true" : "false");
      modeDevBtn.setAttribute("aria-pressed", isAr ? "false" : "true");
      arCamBtn.hidden = !isAr;
      arFlipBtn.hidden = !isAr || !fp.camActive;
      if (!isAr && fp.camActive) {
        stopCamera();
      }
    }

    modeArBtn.addEventListener("click", function () { setMode("ar"); });
    modeDevBtn.addEventListener("click", function () { setMode("device"); });

    // -------------------------------------------------------------------------
    // Entry & Exit Choreography
    // -------------------------------------------------------------------------
    function enterFromTrailhead(aimDrop) {
      if (fp.active) return;
      fp.active = true;
      fp.phase = "diving";
      fp.phaseStart = performance.now();
      fp.vHeading = 0;
      fp.vPitch = 0;
      fp.pitch = 0.04;
      fp.autoWalkDrop = null;

      // Aim initial heading straight toward the nearest non-trailhead drop (Cottonwood Creek Pad)
      if (aimDrop) {
        var pos = bridge.getPosition();
        var dN = (aimDrop.lat - pos.lat) * 111320;
        var dE = (aimDrop.lon - pos.lon) * 111320 * Math.cos((pos.lat * Math.PI) / 180);
        if (Math.hypot(dE, dN) > 1) {
          fp.heading = Math.atan2(dE, dN);
        }
      }

      document.body.classList.add("is-diving");
      fpLayer.classList.remove("is-locked", "is-bezel-ready");
      fpLayer.style.opacity = "0";
      fpLayer.hidden = false;
      resize();
    }

    function exitToSky() {
      if (!fp.active) return;
      stopCamera();
      fp.walkingHeld = false;
      fp.autoWalkDrop = null;
      walkBtn.classList.remove("is-walking");
      fpLayer.classList.remove("is-locked", "is-bezel-ready");
      document.body.classList.remove("is-fp", "is-diving");
      fpLayer.style.transition = "opacity 0.55s ease";
      fpLayer.style.opacity = "0";
      setTimeout(function () {
        fp.active = false;
        fp.phase = "idle";
        fpLayer.hidden = true;
        fpLayer.style.transition = "";
        bridge.onReturnToSky();
      }, 560);
    }

    exitSkyBtn.addEventListener("click", exitToSky);

    // -------------------------------------------------------------------------
    // First-Person Look Drag, Radar Tap-to-Walk & Hold-to-Walk Controls
    // -------------------------------------------------------------------------
    var dragId = null;
    var lastX = 0;
    var lastY = 0;
    var dragDist = 0;
    var lastRadarCenter = { x: 0, y: 0, r: 0, scaleM: 65 };

    deviceCanvas.addEventListener("pointerdown", function (e) {
      if (fp.phase !== "locked") return;
      deviceCanvas.setPointerCapture(e.pointerId);
      dragId = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
      dragDist = 0;
    });

    deviceCanvas.addEventListener("pointermove", function (e) {
      if (e.pointerId !== dragId) return;
      var dx = e.clientX - lastX;
      var dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      dragDist += Math.hypot(dx, dy);
      // Dragging turns your gaze smoothly across the 360° field
      fp.vHeading = -dx * 0.0046;
      fp.heading = wrapAngle(fp.heading + fp.vHeading);
      fp.vPitch = dy * 0.0024;
      fp.pitch = clamp(fp.pitch + fp.vPitch, -0.36, 0.36);
    });

    function releaseLook(e) {
      if (e.pointerId !== dragId) return;
      dragId = null;
      // If user tapped a drop bloom on the radar or in 3D view, turn & walk gently toward it
      if (dragDist < 9 && fp.phase === "locked") {
        var rect = deviceCanvas.getBoundingClientRect();
        var tx = e.clientX - rect.left;
        var ty = e.clientY - rect.top;
        var picked = pickDropAtPoint(tx, ty);
        if (picked) {
          fp.autoWalkDrop = picked;
        }
      }
    }
    deviceCanvas.addEventListener("pointerup", releaseLook);
    deviceCanvas.addEventListener("pointercancel", releaseLook);

    deviceCanvas.addEventListener("wheel", function (e) {
      if (!fp.active || fp.phase !== "locked") return;
      e.preventDefault();
      fp.autoWalkDrop = null;
      stepForwardMeters(-e.deltaY * 0.022);
    }, { passive: false });

    function setWalkHeld(on) {
      fp.walkingHeld = on;
      if (on) fp.autoWalkDrop = null;
      walkBtn.classList.toggle("is-walking", on);
      walkLabel.textContent = on ? "Walking toward light..." : "Hold to walk forward";
    }

    walkBtn.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      walkBtn.setPointerCapture(e.pointerId);
      setWalkHeld(true);
    });
    walkBtn.addEventListener("pointerup", function () { setWalkHeld(false); });
    walkBtn.addEventListener("pointercancel", function () { setWalkHeld(false); });

    window.addEventListener("keydown", function (e) {
      if (!fp.active) return;
      fp.keys[e.key.toLowerCase()] = true;
      if (e.key === "Escape") exitToSky();
    });
    window.addEventListener("keyup", function (e) {
      fp.keys[e.key.toLowerCase()] = false;
    });

    function stepForwardMeters(meters) {
      var pos = bridge.getPosition();
      var dN = Math.cos(fp.heading) * meters;
      var dE = Math.sin(fp.heading) * meters;
      var nextLat = pos.lat + dN / 111320;
      var nextLon = pos.lon + dE / (111320 * Math.cos((pos.lat * Math.PI) / 180));
      bridge.setPosition(nextLat, nextLon);
      fp.walkCycle += Math.abs(meters) * 2.3;
    }

    var lastProjectedDrops = [];
    function pickDropAtPoint(x, y) {
      // Check radar blips first, then 3D beacons
      for (var i = 0; i < lastProjectedDrops.length; i++) {
        var p = lastProjectedDrops[i];
        if (p.rx !== undefined && Math.hypot(x - p.rx, y - p.ry) < 22) return p.ref;
        if (p.inFront && Math.abs(x - p.sx) < 42 && y > p.topY - 20 && y < p.groundY + 24) return p.ref;
      }
      return null;
    }

    // -------------------------------------------------------------------------
    // Frame Update: Transition Rig + 3D AR Light + Radar + Spatial Pan
    // -------------------------------------------------------------------------
    function update(now, dt, allDrops) {
      if (!fp.active) return false;
      var tSec = now * 0.001;
      var elapsed = (now - fp.phaseStart) * 0.001;

      var vw = fp.vw;
      var vh = fp.vh;
      var w0 = clamp(vw * 0.64, 244, 316);
      var h0 = clamp(vh * 0.48, 300, 396);

      // ---- Choreograph the 3-part transition ----
      var streetPitch = fp.pitch;
      var showStreetBg = false;

      if (fp.phase === "diving") {
        // 0.0s .. 1.05s: aerial plunge cross-fades into street-level view
        showStreetBg = true;
        var fade = clamp((elapsed - 0.45) / 0.55, 0, 1);
        fpLayer.style.opacity = fade.toFixed(3);
        // Keep wrist tucked below view until arrival on the trail
        deviceWin.style.width = w0 + "px";
        deviceWin.style.height = h0 + "px";
        deviceWin.style.borderRadius = "30px";
        deviceWin.style.transform = "translate3d(0, " + Math.round(vh * 0.92) + "px, 0) rotateX(32deg) rotateZ(-7deg)";
        syncDeviceCanvasSize(w0, h0);

        if (elapsed >= 1.05) {
          fp.phase = "wrist";
          fp.phaseStart = now;
          fpLayer.style.opacity = "1";
          document.body.classList.add("is-fp");
          document.body.classList.remove("is-diving");
        }
      } else if (fp.phase === "wrist") {
        // 0.0s .. 1.65s: first-person gaze tilts down & gloved hands lift wrist instrument up
        showStreetBg = true;
        var liftT = easeOutQuart(clamp(elapsed / 1.15, 0, 1));
        var breathY = Math.sin(tSec * 2.4) * 2.5 * liftT;
        streetPitch = lerp(0.04, -0.24, liftT); // View tilts down toward raised hands

        var yOff = lerp(vh * 0.82, vh * 0.045, liftT) + breathY;
        var rotX = lerp(32, 14, liftT);
        var rotZ = lerp(-7.5, -2.0, liftT);

        deviceWin.style.width = w0 + "px";
        deviceWin.style.height = h0 + "px";
        deviceWin.style.borderRadius = "30px";
        deviceWin.style.transform =
          "translate3d(0, " + yOff.toFixed(1) + "px, 0) rotateX(" + rotX.toFixed(2) + "deg) rotateZ(" + rotZ.toFixed(2) + "deg)";
        syncDeviceCanvasSize(w0, h0);

        if (elapsed >= 1.72) {
          fp.phase = "zooming";
          fp.phaseStart = now;
        }
      } else if (fp.phase === "zooming") {
        // 0.0s .. 1.12s: zoom straight into the glass; gloved fingers sweep off-screen; bezel locks to phone inner border
        showStreetBg = true;
        var zt = easeInOutCubic(clamp(elapsed / 1.12, 0, 1));
        var curW = lerp(w0, vw, zt);
        var curH = lerp(h0, vh, zt);
        var curY = lerp(vh * 0.045, 0, zt);
        var curRX = lerp(14, 0, zt);
        var curRZ = lerp(-2.0, 0, zt);
        var curRad = lerp(30, 0, zt);

        streetPitch = lerp(-0.24, 0.0, zt);
        fp.pitch = streetPitch;

        deviceWin.style.width = curW.toFixed(1) + "px";
        deviceWin.style.height = curH.toFixed(1) + "px";
        deviceWin.style.borderRadius = curRad.toFixed(1) + "px";
        deviceWin.style.transform =
          "translate3d(0, " + curY.toFixed(1) + "px, 0) rotateX(" + curRX.toFixed(2) + "deg) rotateZ(" + curRZ.toFixed(2) + "deg)";
        syncDeviceCanvasSize(curW, curH);

        if (zt > 0.62) {
          fpLayer.classList.add("is-bezel-ready");
        }
        if (zt >= 1) {
          fp.phase = "locked";
          fpLayer.classList.add("is-locked", "is-bezel-ready");
          deviceWin.style.width = "100vw";
          deviceWin.style.height = "100dvh";
          deviceWin.style.borderRadius = "0px";
          deviceWin.style.transform = "none";
          syncDeviceCanvasSize(vw, vh);
        }
      } else if (fp.phase === "locked") {
        // Interactive first-person exploration
        var turnKey = (fp.keys.arrowright || fp.keys.d ? 1 : 0) - (fp.keys.arrowleft || fp.keys.a ? 1 : 0);
        if (turnKey) {
          fp.heading = wrapAngle(fp.heading + turnKey * 1.45 * dt);
        } else if (dragId === null && !fp.motionActive) {
          fp.heading = wrapAngle(fp.heading + fp.vHeading);
          fp.vHeading *= 0.88;
          fp.pitch = clamp(fp.pitch + fp.vPitch, -0.36, 0.36);
          fp.vPitch *= 0.85;
        }

        var walkDir = (fp.walkingHeld || fp.keys.w || fp.keys.arrowup ? 1 : 0) - (fp.keys.s || fp.keys.arrowdown ? 0.7 : 0);
        if (walkDir !== 0) {
          stepForwardMeters(walkDir * 2.6 * dt);
        } else if (fp.autoWalkDrop) {
          var pNow = bridge.getPosition();
          var dN = (fp.autoWalkDrop.lat - pNow.lat) * 111320;
          var dE = (fp.autoWalkDrop.lon - pNow.lon) * 111320 * Math.cos((pNow.lat * Math.PI) / 180);
          var distToTarget = Math.hypot(dE, dN);
          var desiredHeading = Math.atan2(dE, dN);
          fp.heading = wrapAngle(fp.heading + wrapAngle(desiredHeading - fp.heading) * Math.min(1, dt * 3.8));
          if (distToTarget > Math.max(3, fp.autoWalkDrop.innerM * 0.55)) {
            stepForwardMeters(2.4 * dt);
          } else {
            fp.autoWalkDrop = null;
          }
        }
      }

      // Compute 3D metrics & head-relative spatial audio for all drops
      var pos = bridge.getPosition();
      var metrics = computeDropMetrics(pos.lat, pos.lon, allDrops);

      // Update spatial Web Audio stems using head-relative stereo panning!
      bridge.updateAudio(metrics.audioList, metrics.stoneHush);

      // Update Bezel HUD readouts
      var deg = Math.round((((fp.heading * 180) / Math.PI) % 360 + 360) % 360);
      var degStr = (deg < 10 ? "00" : deg < 100 ? "0" : "") + deg;
      headingText.textContent = degStr + "° " + cardinalFromDeg(deg);

      if (metrics.guide) {
        var g = metrics.guide;
        targetNameEl.textContent = g.ref.label.toUpperCase();
        var ft = Math.round(g.distM * 3.28084);
        targetDistEl.textContent = ft + " FT";
        var absDeg = Math.abs((g.relAngle * 180) / Math.PI);
        if (g.distM <= g.ref.innerM) {
          targetWarmthEl.textContent = "INSIDE SOUND";
        } else if (absDeg < 16) {
          targetWarmthEl.textContent = "LOCKED · WALK AHEAD";
        } else if (absDeg < 45) {
          targetWarmthEl.textContent = "WARMER · SLIGHT " + (g.relAngle < 0 ? "LEFT" : "RIGHT");
        } else {
          targetWarmthEl.textContent = "TURN " + (g.relAngle < 0 ? "LEFT" : "RIGHT");
        }
      }

      // Render surrounding street-level twilight backdrop when visible around wrist
      if (showStreetBg) {
        renderTwilightPanorama(streetCtx, vw, vh, fp.dpr, tSec, fp.heading, streetPitch, metrics.projected, 0.35);
      }

      // Render the live instrument display canvas (AR Lens or Pure Device Mode)
      var winW = deviceCanvas.width / fp.dpr;
      var winH = deviceCanvas.height / fp.dpr;
      renderInstrumentScreen(devCtx, winW, winH, fp.dpr, tSec, metrics);

      return true;
    }

    function computeDropMetrics(lat, lon, allDrops) {
      var cosLat = Math.cos((lat * Math.PI) / 180);
      var audioList = [];
      var projected = [];
      var stoneHush = 0;
      var guide = null;
      var bestScore = -Infinity;

      for (var i = 0; i < allDrops.length; i++) {
        var d = allDrops[i];
        var dN = (d.lat - lat) * 111320;
        var dE = (d.lon - lon) * 111320 * cosLat;
        var distM = Math.hypot(dE, dN);
        var bearing = Math.atan2(dE, dN);
        var relAngle = wrapAngle(bearing - fp.heading);

        var gain = 0;
        if (distM <= d.innerM) {
          gain = 1.0;
        } else if (distM < d.outerM) {
          var n = 1 - (distM - d.innerM) / Math.max(1, d.outerM - d.innerM);
          gain = n * n * (3 - 2 * n);
        }
        if (d.stem === "stone") stoneHush = gain;

        // First-person stereo pan: sin(relAngle) puts sound at 90 deg right into right ear!
        var pan = clamp(Math.sin(relAngle) * (1 - gain * 0.22), -0.94, 0.94);

        audioList.push({
          ref: d,
          stem: d.stem,
          customVoice: d.customVoice,
          gain: gain,
          pan: pan
        });

        var item = {
          ref: d,
          distM: distM,
          bearing: bearing,
          relAngle: relAngle,
          gain: gain,
          hue: d.hue || [235, 182, 91]
        };
        projected.push(item);

        // Guide the walker into the park's sound drops (skip the Trailhead start post unless it is the only drop)
        if (d.stem === "breeze" && allDrops.length > 1) continue;
        var alignBonus = Math.cos(relAngle) * 18;
        var unvisitedBonus = distM > d.innerM ? 25 : -40; // Once inside a drop, gently invite onward or hold while inside
        var score = -distM + alignBonus + (distM <= d.innerM ? 65 : unvisitedBonus) + (fp.autoWalkDrop === d ? 600 : 0);
        if (score > bestScore) {
          bestScore = score;
          guide = item;
        }
      }

      if (!guide && projected.length) guide = projected[0];

      return {
        audioList: audioList,
        projected: projected,
        stoneHush: stoneHush,
        guide: guide
      };
    }

    // -------------------------------------------------------------------------
    // 360° Twilight Street-Level Park Panorama Renderer
    // -------------------------------------------------------------------------
    function renderTwilightPanorama(ctx, w, h, dpr, tSec, heading, pitch, drops, dimPillars) {
      ctx.save();
      ctx.scale(dpr, dpr);

      var bobY = Math.sin(fp.walkCycle) * 3.2;
      var horizonY = h * (0.45 + pitch * 0.52) + bobY;
      var focal = (w * 0.5) / Math.tan((34 * Math.PI) / 180);
      var eyeY = 1.62 + Math.sin(fp.walkCycle) * 0.04;

      // Nocturnal twilight sky gradient
      var sky = ctx.createLinearGradient(0, 0, 0, Math.max(40, horizonY + 30));
      sky.addColorStop(0, "#050a0e");
      sky.addColorStop(0.62, "#0d1a22");
      sky.addColorStop(1, "#193036");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, Math.max(0, horizonY + 2));

      // Distant wooded Guthrie horizon ridge
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 4);
      for (var rx = 0; rx <= w; rx += 18) {
        var worldAng = heading + Math.atan2(rx - w * 0.5, focal);
        var ridgeH = 12 + Math.sin(worldAng * 5) * 6 + Math.cos(worldAng * 13) * 4;
        ctx.lineTo(rx, horizonY - ridgeH);
      }
      ctx.lineTo(w, horizonY + 4);
      ctx.closePath();
      ctx.fillStyle = "#0b161b";
      ctx.fill();

      // Ground meadow, twilight earth & drifting low creek mist (no hard polygons)
      var ground = ctx.createLinearGradient(0, Math.max(0, horizonY), 0, h);
      ground.addColorStop(0, "#102226");
      ground.addColorStop(0.35, "#0b181b");
      ground.addColorStop(1, "#050b0d");
      ctx.fillStyle = ground;
      ctx.fillRect(0, Math.max(0, horizonY), w, h - Math.max(0, horizonY));

      // Drifting low ground fog ribbons near the horizon
      for (var mBand = 0; mBand < 3; mBand++) {
        var bandY = horizonY + 14 + mBand * 26;
        var driftX = w * 0.5 + Math.sin(tSec * 0.22 + mBand * 2.1 - heading * 1.5) * (w * 0.24);
        var fogGrd = ctx.createRadialGradient(driftX, bandY, 8, driftX, bandY, w * 0.52);
        fogGrd.addColorStop(0, "rgba(102, 205, 178, 0.085)");
        fogGrd.addColorStop(0.55, "rgba(42, 92, 88, 0.045)");
        fogGrd.addColorStop(1, "rgba(10, 22, 24, 0)");
        ctx.fillStyle = fogGrd;
        ctx.fillRect(0, Math.max(0, horizonY - 12), w, h * 0.45);
      }

      // Layered 3D park trees with gentle wind sway
      for (var i = 0; i < PARK_TREES.length; i++) {
        var tr = PARK_TREES[i];
        var rel = wrapAngle(tr.angle - heading);
        var zCam = tr.dist * Math.cos(rel);
        if (zCam <= 1.1) continue;
        var xCam = tr.dist * Math.sin(rel);
        var sx = w * 0.5 + (xCam / zCam) * focal;
        var crownPx = (tr.crownW / zCam) * focal;
        if (sx < -crownPx * 1.5 || sx > w + crownPx * 1.5) continue;

        var baseY = horizonY + (eyeY / zCam) * focal;
        var topY = horizonY - ((tr.height - eyeY) / zCam) * focal;
        var sway = Math.sin(tSec * 0.8 + tr.swayPhase) * (4 / Math.max(2, zCam)) * 6;
        var fog = clamp(1 - tr.dist / 58, 0.16, 0.88);

        // Trunk
        var trunkW = Math.max(1.4, (0.36 / zCam) * focal);
        ctx.strokeStyle = "rgba(11, 20, 23, " + (fog * 0.92).toFixed(3) + ")";
        ctx.lineWidth = trunkW;
        ctx.beginPath();
        ctx.moveTo(sx, baseY);
        ctx.quadraticCurveTo(sx + sway * 0.4, (baseY + topY) * 0.5, sx + sway, topY + crownPx * 0.35);
        ctx.stroke();

        // Organic painterly canopy clusters
        var canopyGrd = ctx.createRadialGradient(
          sx + sway, topY + crownPx * 0.32, crownPx * 0.1,
          sx + sway, topY + crownPx * 0.36, crownPx * 0.85
        );
        canopyGrd.addColorStop(0, "rgba(32, 74, 66, " + (fog * 0.62).toFixed(3) + ")");
        canopyGrd.addColorStop(0.65, "rgba(16, 38, 38, " + (fog * 0.48).toFixed(3) + ")");
        canopyGrd.addColorStop(1, "rgba(10, 22, 24, 0)");
        ctx.fillStyle = canopyGrd;
        ctx.beginPath();
        ctx.arc(sx + sway, topY + crownPx * 0.34, crownPx * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }

      // Faint distant sound light pillars visible even before raising wrist
      if (dimPillars > 0 && drops) {
        draw3DSoundLights(ctx, w, h, horizonY, focal, eyeY, tSec, drops, null, dimPillars);
      }

      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // Main Instrument Screen Renderer (AR Lens Mode & Pure Device Mode)
    // -------------------------------------------------------------------------
    function renderInstrumentScreen(ctx, w, h, dpr, tSec, metrics) {
      ctx.save();
      ctx.scale(dpr, dpr);

      var bobY = Math.sin(fp.walkCycle) * 3.0;
      var horizonY = h * (0.44 + fp.pitch * 0.5) + bobY;
      var focal = (w * 0.5) / Math.tan((34 * Math.PI) / 180);
      var eyeY = 1.62 + Math.sin(fp.walkCycle) * 0.04;

      if (fp.mode === "ar") {
        // 1A. Live Camera Feed (with ethereal Secret Cloud optical tint) OR 360° Street Panorama
        if (fp.camActive && arVideo.readyState >= 2 && arVideo.videoWidth > 0) {
          var vw = arVideo.videoWidth;
          var vh = arVideo.videoHeight;
          var scale = Math.max(w / vw, h / vh);
          var dw = vw * scale;
          var dh = vh * scale;
          ctx.save();
          if (fp.camFacing === "user") {
            ctx.translate(w, 0);
            ctx.scale(-1, 1);
          }
          ctx.drawImage(arVideo, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);
          ctx.restore();

          // Ethereal indie art-film optical grade over live camera video
          var tint = ctx.createLinearGradient(0, 0, 0, h);
          tint.addColorStop(0, "rgba(8, 20, 26, 0.36)");
          tint.addColorStop(0.5, "rgba(14, 34, 36, 0.22)");
          tint.addColorStop(1, "rgba(7, 15, 19, 0.48)");
          ctx.fillStyle = tint;
          ctx.fillRect(0, 0, w, h);
        } else {
          ctx.restore();
          renderTwilightPanorama(ctx, w, h, dpr, tSec, fp.heading, fp.pitch, null, 0);
          ctx.save();
          ctx.scale(dpr, dpr);
        }

        // 1B. Full Volumetric AR Sound-Light Pillars, Ground Ellipses & Guiding Stream
        draw3DSoundLights(ctx, w, h, horizonY, focal, eyeY, tSec, metrics.projected, metrics.guide, 1.0);

        // 1C. Translucent AR Acoustic Radar Dial (lower-center above walk control)
        var arRadarR = clamp(Math.min(w, h) * 0.165, 58, 86);
        var arRadarY = h - Math.max(108, arRadarR + 88);
        drawAcousticRadar(ctx, w * 0.5, arRadarY, arRadarR, tSec, metrics.projected, metrics.guide, false);
      } else {
        // 2A. Non-AR Pure Device Mode: Deep Obsidian Phosphor Field + 3D Topographic Light Horizon
        ctx.fillStyle = "#04080b";
        ctx.fillRect(0, 0, w, h);

        var devHorizonY = clamp(h * 0.36 + fp.pitch * h * 0.28, h * 0.18, h * 0.52);
        drawDevice3DLightField(ctx, w, h, devHorizonY, focal, eyeY, tSec, metrics.projected, metrics.guide);

        // 2B. Expanded High-Precision Acoustic Radar Astrolabe
        var devRadarR = clamp(Math.min(w, h) * 0.235, 80, 128);
        var devRadarY = clamp(h - Math.max(118, devRadarR + 96), devHorizonY + devRadarR + 18, h - devRadarR - 80);
        drawAcousticRadar(ctx, w * 0.5, devRadarY, devRadarR, tSec, metrics.projected, metrics.guide, true);
      }

      // Top etched compass tick tape along inner glass
      drawTopCompassTicks(ctx, w, tSec);

      // Peripheral Bezel Aurora Flare when target sound is to your left or right
      if (metrics.guide) {
        drawPeripheralGuidanceFlare(ctx, w, h, tSec, metrics.guide);
      }

      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // 3D Volumetric AR Sound-Light Pillars, Ground Rings & Guiding Path Stream
    // -------------------------------------------------------------------------
    function draw3DSoundLights(ctx, w, h, horizonY, focal, eyeY, tSec, drops, guide, intensity) {
      lastProjectedDrops = [];
      var sorted = drops.slice().sort(function (a, b) { return b.distM - a.distM; });

      // Guiding light stream curving across the ground from your feet toward the target drop
      if (guide && intensity > 0.5) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        var steps = 18;
        var maxD = clamp(guide.distM, 3, 55);
        for (var s = 1; s <= steps; s++) {
          var frac = s / steps;
          var dStep = lerp(1.8, maxD, frac);
          // Curve gently from straight ahead (0) toward guide.relAngle
          var angStep = guide.relAngle * Math.pow(frac, 0.78);
          var zC = dStep * Math.cos(angStep);
          if (zC <= 0.6) continue;
          var xC = dStep * Math.sin(angStep);
          var px = w * 0.5 + (xC / zC) * focal;
          var py = horizonY + (eyeY / zC) * focal;
          if (py < horizonY - 10 || py > h + 30) continue;

          var flowPulse = 0.5 + 0.5 * Math.sin(frac * 9 - tSec * 3.8);
          var rDot = clamp((0.28 / zC) * focal, 1.5, 9) * (0.7 + 0.5 * flowPulse);
          var gCol = guide.hue;
          var grd = ctx.createRadialGradient(px, py, 0, px, py, rDot * 2.6);
          grd.addColorStop(0, "rgba(255, 244, 214, " + (0.55 * flowPulse * intensity).toFixed(3) + ")");
          grd.addColorStop(0.45, "rgba(" + gCol[0] + ", " + gCol[1] + ", " + gCol[2] + ", " + (0.32 * intensity).toFixed(3) + ")");
          grd.addColorStop(1, "rgba(" + gCol[0] + ", " + gCol[1] + ", " + gCol[2] + ", 0)");
          ctx.fillStyle = grd;
          ctx.beginPath();
          ctx.arc(px, py, rDot * 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Volumetric light pillars & perspective ground rings at each sound's real GPS spot
      for (var i = 0; i < sorted.length; i++) {
        var d = sorted[i];
        var col = d.hue;
        var zCam = d.distM * Math.cos(d.relAngle);
        var xCam = d.distM * Math.sin(d.relAngle);

        // If walker is physically inside this drop's inner ring, wrap view in soft ambient aurora
        if (d.distM < d.ref.innerM * 1.15 && intensity > 0.5) {
          var insideAlpha = clamp(1 - d.distM / (d.ref.innerM * 1.15), 0, 1) * 0.24 * intensity;
          var surround = ctx.createRadialGradient(w * 0.5, h * 0.45, w * 0.1, w * 0.5, h * 0.45, Math.max(w, h) * 0.65);
          surround.addColorStop(0, "rgba(" + col[0] + ", " + col[1] + ", " + col[2] + ", 0)");
          surround.addColorStop(1, "rgba(" + col[0] + ", " + col[1] + ", " + col[2] + ", " + insideAlpha.toFixed(3) + ")");
          ctx.fillStyle = surround;
          ctx.fillRect(0, 0, w, h);
        }

        if (zCam <= 0.9) continue;

        var sx = w * 0.5 + (xCam / zCam) * focal;
        var groundY = horizonY + (eyeY / zCam) * focal;
        var pillarW = clamp((3.6 / zCam) * focal, 14, w * 0.42);
        var pillarH = clamp((13.5 / zCam) * focal, 64, h * 0.82);
        var topY = groundY - pillarH;

        if (sx < -pillarW * 2 || sx > w + pillarW * 2) continue;

        var distFade = clamp(1.15 - d.distM / 195, 0.22, 1.0) * intensity;
        var isGuide = guide && guide.ref === d.ref;
        var pulse = 0.85 + 0.15 * Math.sin(tSec * 2.3 + i * 1.7);

        ctx.save();
        ctx.globalCompositeOperation = "lighter";

        // 1. Perspective Ground-Plane Acoustic Ripples
        var flatRatio = clamp((eyeY / Math.max(2, zCam)) * 0.55, 0.12, 0.42);
        for (var ringIdx = 0; ringIdx < 3; ringIdx++) {
          var waveProg = ((tSec * 0.45 + ringIdx / 3) % 1);
          var ringMeters = lerp(1.2, Math.min(26, d.ref.outerM * 0.55), waveProg);
          var rxPx = clamp((ringMeters / zCam) * focal, 6, w * 0.7);
          var ryPx = rxPx * flatRatio;
          var rAlpha = (1 - waveProg) * 0.36 * distFade * (isGuide ? 1.25 : 0.8);
          ctx.strokeStyle = "rgba(" + col[0] + ", " + col[1] + ", " + col[2] + ", " + rAlpha.toFixed(3) + ")";
          ctx.lineWidth = isGuide ? 1.5 : 1.0;
          ctx.beginPath();
          ctx.ellipse(sx, groundY, rxPx, ryPx, 0, 0, Math.PI * 2);
          ctx.stroke();
        }

        // 2. Wide Ethereal Light Bloom rising out of the ground
        var bloom = ctx.createRadialGradient(sx, groundY - pillarH * 0.28, 2, sx, groundY - pillarH * 0.28, pillarW * 1.7 * pulse);
        bloom.addColorStop(0, "rgba(255, 246, 220, " + (0.42 * distFade).toFixed(3) + ")");
        bloom.addColorStop(0.35, "rgba(" + col[0] + ", " + col[1] + ", " + col[2] + ", " + (0.28 * distFade).toFixed(3) + ")");
        bloom.addColorStop(1, "rgba(" + col[0] + ", " + col[1] + ", " + col[2] + ", 0)");
        ctx.fillStyle = bloom;
        ctx.beginPath();
        ctx.ellipse(sx, groundY - pillarH * 0.28, pillarW * 1.7 * pulse, pillarH * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();

        // 3. Vertical Luminous Harmonic Column
        var colGrd = ctx.createLinearGradient(sx, groundY, sx, topY);
        colGrd.addColorStop(0, "rgba(255, 245, 218, " + (0.68 * distFade).toFixed(3) + ")");
        colGrd.addColorStop(0.35, "rgba(" + col[0] + ", " + col[1] + ", " + col[2] + ", " + (0.38 * distFade).toFixed(3) + ")");
        colGrd.addColorStop(1, "rgba(" + col[0] + ", " + col[1] + ", " + col[2] + ", 0)");
        ctx.fillStyle = colGrd;
        ctx.beginPath();
        ctx.moveTo(sx - pillarW * 0.34, groundY);
        ctx.quadraticCurveTo(sx, groundY + 6, sx + pillarW * 0.34, groundY);
        ctx.lineTo(sx + pillarW * 0.06, topY);
        ctx.lineTo(sx - pillarW * 0.06, topY);
        ctx.closePath();
        ctx.fill();

        // Rising harmonic sparks inside the light column
        for (var m = 0; m < 5; m++) {
          var rise = ((tSec * 0.32 + m * 0.21 + i * 0.13) % 1);
          var my = groundY - rise * pillarH * 0.92;
          var mx = sx + Math.sin(rise * 7 + tSec * 2 + m) * pillarW * 0.22;
          var mAlpha = Math.sin(rise * Math.PI) * 0.65 * distFade;
          ctx.fillStyle = "rgba(255, 248, 228, " + mAlpha.toFixed(3) + ")";
          ctx.beginPath();
          ctx.arc(mx, my, 1.4 + (1 - rise) * 1.6, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();

        // Quiet floating distance & stem whisper above beacon when locked fullscreen
        if (intensity > 0.8 && fp.phase === "locked" && w > 300) {
          var ft = Math.round(d.distM * 3.28084);
          ctx.save();
          ctx.font = "500 10px 'DM Mono', monospace";
          ctx.textAlign = "center";
          ctx.fillStyle = "rgba(239, 234, 224, " + clamp(distFade * 0.85, 0.3, 0.88).toFixed(3) + ")";
          ctx.fillText(d.ref.label.toUpperCase() + " · " + ft + " FT", sx, clamp(topY - 8, 58, h - 180));
          ctx.restore();
        }

        lastProjectedDrops.push({
          ref: d.ref,
          inFront: true,
          sx: sx,
          groundY: groundY,
          topY: topY
        });
      }

      // Floating ambient air motes drifting past you in 3D space
      if (intensity > 0.5) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (var k = 0; k < LIGHT_MOTES.length; k++) {
          var lm = LIGHT_MOTES[k];
          var relM = wrapAngle(lm.angle - fp.heading);
          var zM = lm.dist * Math.cos(relM);
          if (zM <= 0.8) continue;
          var xM = lm.dist * Math.sin(relM);
          var mxP = w * 0.5 + (xM / zM) * focal;
          var myP = horizonY + ((eyeY - lm.y + Math.sin(tSec * lm.speed + lm.phase) * 0.35) / zM) * focal;
          if (mxP < 0 || mxP > w || myP < 0 || myP > h) continue;
          var tw = (0.3 + 0.7 * (0.5 + 0.5 * Math.sin(tSec * 2.1 + lm.phase))) * clamp(1 - zM / 28, 0.1, 0.65);
          ctx.fillStyle = "rgba(235, 198, 125, " + tw.toFixed(3) + ")";
          ctx.beginPath();
          ctx.arc(mxP, myP, clamp((lm.size / zM) * 8, 0.8, 2.8), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // -------------------------------------------------------------------------
    // Non-AR Pure Device Mode: Sculpted 3D Topographic Light Field
    // -------------------------------------------------------------------------
    function drawDevice3DLightField(ctx, w, h, horizonY, focal, eyeY, tSec, drops, guide) {
      var pos = bridge.getPosition();
      var seedX = pos.lon * 90000;
      var seedY = pos.lat * 90000;

      // Subtle atmospheric phosphor horizon glow
      var hGlow = ctx.createRadialGradient(w * 0.5, horizonY, 8, w * 0.5, horizonY, w * 0.75);
      hGlow.addColorStop(0, "rgba(102, 205, 178, 0.14)");
      hGlow.addColorStop(0.55, "rgba(235, 182, 91, 0.05)");
      hGlow.addColorStop(1, "rgba(4, 8, 11, 0)");
      ctx.fillStyle = hGlow;
      ctx.fillRect(0, 0, w, h);

      // 20 3D perspective contour lines deformed by real movement and nearby acoustic drops
      var rows = 20;
      for (var r = rows; r >= 1; r--) {
        var zDepth = 2.2 + Math.pow(r / rows, 1.85) * 86;
        var baseLineY = horizonY + (eyeY / zDepth) * focal * 0.72;
        if (baseLineY > h * 0.78) continue;

        var alpha = clamp(1 - r / (rows + 2), 0.10, 0.52);
        ctx.beginPath();
        var cols = 34;
        for (var c = 0; c <= cols; c++) {
          var u = (c / cols - 0.5) * 2.2;
          var xWorldOffset = u * zDepth;
          var wx = seedX + Math.sin(fp.heading) * zDepth + Math.cos(fp.heading) * xWorldOffset;
          var wy = seedY + Math.cos(fp.heading) * zDepth - Math.sin(fp.heading) * xWorldOffset;

          var waveH = Math.sin(wx * 0.14 + tSec * 0.6) * Math.cos(wy * 0.14 - tSec * 0.4) * 0.42;

          // Acoustic resonance lift near target drop direction
          if (guide) {
            var dZ = zDepth - guide.distM * Math.cos(guide.relAngle);
            var dX = xWorldOffset - guide.distM * Math.sin(guide.relAngle);
            var dGrid = Math.hypot(dX, dZ);
            if (dGrid < 28) {
              waveH += Math.cos(dGrid * 0.42 - tSec * 3.2) * (1 - dGrid / 28) * 1.25;
            }
          }

          var sx = w * 0.5 + (xWorldOffset / zDepth) * focal;
          var sy = baseLineY - (waveH / zDepth) * focal * 0.65;
          if (c === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.strokeStyle = "rgba(102, 205, 178, " + (alpha * 0.48).toFixed(3) + ")";
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Pure 3D Volumetric Directional Beams & Guiding Stream in Device Space
      draw3DSoundLights(ctx, w, h, horizonY, focal * 0.85, eyeY, tSec, drops, guide, 0.95);
    }

    // -------------------------------------------------------------------------
    // Acoustic Astrolabe Radar Renderer (Used in Both AR & Pure Device Modes)
    // -------------------------------------------------------------------------
    function drawAcousticRadar(ctx, cx, cy, r, tSec, drops, guide, isDeviceMode) {
      var maxRangeM = 215;
      function radarNorm(meters) {
        return Math.pow(clamp(meters / maxRangeM, 0, 1), 0.72) * 0.90;
      }
      lastRadarCenter = { x: cx, y: cy, r: r, scaleM: maxRangeM };

      ctx.save();

      // Instrument dial backing plate
      var dialBg = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r * 1.06);
      if (isDeviceMode) {
        dialBg.addColorStop(0, "rgba(11, 22, 27, 0.92)");
        dialBg.addColorStop(1, "rgba(5, 11, 15, 0.96)");
      } else {
        dialBg.addColorStop(0, "rgba(8, 16, 21, 0.56)");
        dialBg.addColorStop(1, "rgba(6, 12, 16, 0.74)");
      }
      ctx.fillStyle = dialBg;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.04, 0, Math.PI * 2);
      ctx.fill();

      // Outer etched brass/jade rim
      ctx.strokeStyle = isDeviceMode ? "rgba(235, 182, 91, 0.48)" : "rgba(235, 182, 91, 0.34)";
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      // Live audio-reactive harmonic perimeter ring in Device Mode
      if (isDeviceMode) {
        var totalGain = 0;
        for (var gIdx = 0; gIdx < drops.length; gIdx++) totalGain += drops[gIdx].gain;
        var amp = 1.5 + Math.min(5.5, totalGain * 3.8);
        ctx.beginPath();
        for (var a = 0; a <= 96; a++) {
          var theta = (a / 96) * Math.PI * 2;
          var rr = r + 5 + Math.sin(theta * 9 + tSec * 4.2) * Math.cos(theta * 4 - tSec * 2.5) * amp;
          var px = cx + Math.cos(theta) * rr;
          var py = cy + Math.sin(theta) * rr;
          if (a === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.strokeStyle = "rgba(102, 205, 178, 0.34)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // Concentric range rings (33%, 66%)
      ctx.strokeStyle = "rgba(239, 234, 224, 0.13)";
      ctx.lineWidth = 0.9;
      ctx.setLineDash([2, 5]);
      [0.34, 0.68].forEach(function (frac) {
        ctx.beginPath();
        ctx.arc(cx, cy, r * frac, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.setLineDash([]);

      // Forward 68° Field-of-View light cone pointing straight up (your facing direction)
      var fovHalf = (34 * Math.PI) / 180;
      var coneGrd = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
      coneGrd.addColorStop(0, "rgba(235, 182, 91, 0.22)");
      coneGrd.addColorStop(1, "rgba(235, 182, 91, 0.02)");
      ctx.fillStyle = coneGrd;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r * 0.98, -Math.PI * 0.5 - fovHalf, -Math.PI * 0.5 + fovHalf);
      ctx.closePath();
      ctx.fill();

      // Rotating compass ticks & N/E/S/W markers around rim
      for (var deg = 0; deg < 360; deg += 15) {
        var worldRad = (deg * Math.PI) / 180;
        var rel = worldRad - fp.heading - Math.PI * 0.5;
        var isCard = deg % 90 === 0;
        var rIn = r * (isCard ? 0.87 : 0.93);
        ctx.strokeStyle = deg === 0 ? "rgba(235, 182, 91, 0.85)" : "rgba(239, 234, 224, 0.22)";
        ctx.lineWidth = isCard ? 1.3 : 0.8;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(rel) * rIn, cy + Math.sin(rel) * rIn);
        ctx.lineTo(cx + Math.cos(rel) * (r * 0.98), cy + Math.sin(rel) * (r * 0.98));
        ctx.stroke();

        if (isCard && r >= 68) {
          var lbl = deg === 0 ? "N" : deg === 90 ? "E" : deg === 180 ? "S" : "W";
          ctx.font = "500 8.5px 'DM Mono', monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = deg === 0 ? "#ebb65b" : "rgba(239, 234, 224, 0.46)";
          ctx.fillText(lbl, cx + Math.cos(rel) * (r * 0.78), cy + Math.sin(rel) * (r * 0.78));
        }
      }

      // Guiding light vector thread on radar toward primary sound drop
      if (guide) {
        var gTheta = guide.relAngle - Math.PI * 0.5;
        var gDistNorm = radarNorm(guide.distM);
        var gx = cx + Math.cos(gTheta) * (r * gDistNorm);
        var gy = cy + Math.sin(gTheta) * (r * gDistNorm);

        ctx.strokeStyle = "rgba(235, 182, 91, 0.58)";
        ctx.lineWidth = 1.3;
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(gx, gy);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Sound drop pulsing wave-blooms on the radar
      for (var i = 0; i < drops.length; i++) {
        var d = drops[i];
        var theta = d.relAngle - Math.PI * 0.5;
        var normD = radarNorm(d.distM);
        var bx = cx + Math.cos(theta) * (r * normD);
        var by = cy + Math.sin(theta) * (r * normD);
        var col = d.hue;
        var isG = guide && guide.ref === d.ref;

        // Store radar coordinates so tapping a radar blip walks toward it
        for (var pIdx = 0; pIdx < lastProjectedDrops.length; pIdx++) {
          if (lastProjectedDrops[pIdx].ref === d.ref) {
            lastProjectedDrops[pIdx].rx = bx;
            lastProjectedDrops[pIdx].ry = by;
          }
        }
        if (!lastProjectedDrops.some(function (x) { return x.ref === d.ref; })) {
          lastProjectedDrops.push({ ref: d.ref, inFront: false, rx: bx, ry: by });
        }

        var waveR = (3.5 + ((tSec * 9 + i * 3) % 10)) * (isG ? 1.25 : 0.85);
        ctx.strokeStyle = "rgba(" + col[0] + ", " + col[1] + ", " + col[2] + ", " + (0.45 * (1 - (waveR % 12) / 13)).toFixed(3) + ")";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(bx, by, waveR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = "rgba(" + col[0] + ", " + col[1] + ", " + col[2] + ", 0.95)";
        ctx.beginPath();
        ctx.arc(bx, by, isG ? 3.8 : 2.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Center listener jewel
      ctx.fillStyle = "#efeae0";
      ctx.beginPath();
      ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Forward lubber triangle at 12 o'clock
      ctx.fillStyle = "#ebb65b";
      ctx.beginPath();
      ctx.moveTo(cx, cy - r + 2);
      ctx.lineTo(cx - 4, cy - r - 5);
      ctx.lineTo(cx + 4, cy - r - 5);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    function drawTopCompassTicks(ctx, w) {
      var y0 = 48;
      var spanW = Math.min(260, w * 0.56);
      var xStart = (w - spanW) * 0.5;
      ctx.save();
      ctx.beginPath();
      ctx.rect(xStart, y0 - 6, spanW, 18);
      ctx.clip();

      var pxPerRad = spanW / (1.15);
      var baseDeg = Math.round(((fp.heading * 180) / Math.PI) / 10) * 10;
      for (var d = baseDeg - 50; d <= baseDeg + 50; d += 10) {
        var rad = (d * Math.PI) / 180;
        var diff = wrapAngle(rad - fp.heading);
        var tx = w * 0.5 + diff * pxPerRad;
        var major = ((d % 30) + 30) % 30 === 0;
        ctx.strokeStyle = major ? "rgba(235, 182, 91, 0.45)" : "rgba(239, 234, 224, 0.18)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(tx, y0);
        ctx.lineTo(tx, y0 + (major ? 6 : 3.5));
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawPeripheralGuidanceFlare(ctx, w, h, tSec, guide) {
      var absA = Math.abs(guide.relAngle);
      if (absA < 0.52 || guide.distM <= guide.ref.innerM) return;

      var strength = clamp((absA - 0.52) / 1.4, 0, 1) * (0.28 + 0.12 * Math.sin(tSec * 3.1));
      var isLeft = guide.relAngle < 0;
      var col = guide.hue;
      var grd = ctx.createLinearGradient(isLeft ? 0 : w, 0, isLeft ? 74 : w - 74, 0);
      grd.addColorStop(0, "rgba(" + col[0] + ", " + col[1] + ", " + col[2] + ", " + strength.toFixed(3) + ")");
      grd.addColorStop(1, "rgba(" + col[0] + ", " + col[1] + ", " + col[2] + ", 0)");
      ctx.fillStyle = grd;
      ctx.fillRect(isLeft ? 0 : w - 74, 0, 74, h);
    }

    return {
      isActive: function () { return fp.active; },
      enterFromTrailhead: enterFromTrailhead,
      exitToSky: exitToSky,
      update: update
    };
  };
})();
