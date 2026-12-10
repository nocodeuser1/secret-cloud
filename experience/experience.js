/* ==========================================================================
   The Secret Cloud — Mobile-First Real-World Field Walker & Soundscape Engine
   (experience/experience.js)
   Features:
     - Underground Club Pass & Region Frequency Boot Login (persisted locally)
     - 3D Over-the-Shoulder Tilted Perspective Living Earth Overworld (exact
       camera-ray inverse shared between WebGL satellite shader & 3D totems)
     - Real-world GPS live walker tracking + Tap-Ground / Tap-Relic thumb walk
     - Multi-Region Clouds (Guthrie Park, My Real GPS auto-spawner, Riverbend
       Archive, and + Create New Region / + Plant Sound Relic with live 3D
       Outer & Inner Radius Ring handles)
     - Per-Object Sculptable Spatial Web Audio (Microcosm Granular Shimmer,
       Analog Filter Warmth, Quantized Harmonic Voicing, dB Ring Curve, and
       Dusk / Rain atmosphere layers)
   ========================================================================== */
(function () {
  "use strict";

  var TILE_SIZE = 256;
  var STORAGE_KEY = "secret_cloud_field_v2";
  var LISTENING_REACH_M = 36;
  var TILE_URL = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

  var PITCH_SEMITONES = [-12, -7, -5, 0, 2, 4, 7, 9, 12];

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

  function latLonToWorld(lat, lon, zoom) {
    var scale = TILE_SIZE * Math.pow(2, zoom);
    var x = ((lon + 180) / 360) * scale;
    var phi = (clamp(lat, -85.0511, 85.0511) * Math.PI) / 180;
    var y = ((1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) * 0.5) * scale;
    return { x: x, y: y };
  }

  function metersPerPixel(lat, zoom) {
    return (156543.03392 * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, zoom);
  }

  function distanceMeters(lat1, lon1, lat2, lon2) {
    var dN = (lat2 - lat1) * 111320;
    var dE = (lon2 - lon1) * 111320 * Math.cos(((lat1 + lat2) * 0.5 * Math.PI) / 180);
    return Math.hypot(dE, dN);
  }

  function offsetLatLon(lat, lon, eastM, northM) {
    var cosLat = Math.cos((lat * Math.PI) / 180);
    return {
      lat: lat + northM / 111320,
      lon: lon + eastM / (111320 * Math.max(0.15, cosLat))
    };
  }

  // ---------------------------------------------------------------------------
  // 1. Default Region Clouds & Dynamic "Spawn Around My Real GPS" Builder
  // ---------------------------------------------------------------------------
  function buildGuthrieRegion() {
    var oLat = 35.86898;
    var oLon = -97.42686;
    var p0 = offsetLatLon(oLat, oLon, 8, 12);
    var p1 = offsetLatLon(oLat, oLon, -22, -18);
    var p2 = offsetLatLon(oLat, oLon, 18, -32);
    var p3 = offsetLatLon(oLat, oLon, -4, -44);
    var p4 = offsetLatLon(oLat, oLon, 28, -76);
    var p5 = offsetLatLon(oLat, oLon, -46, 22);

    return {
      id: "guthrie",
      name: "Guthrie · Mineral Wells",
      subtitle: "Monthly Drop · Oct Dusk",
      originLat: oLat,
      originLon: oLon,
      drops: [
        {
          id: "g-post",
          numeral: "I",
          eyebrow: "I · TRAILHEAD SIGN",
          title: "Timber Post Sign",
          label: "Trailhead Post",
          line: "A small printed card zip-tied to the post. Dry leaves and a faint harmonic bell in the wind.",
          kind: "loop",
          stem: "breeze",
          lat: p0.lat,
          lon: p0.lon,
          outerM: 38,
          innerM: 10,
          hue: [235, 182, 91],
          params: { granular: 34, warmth: 62, pitchIdx: 3 },
          stones: [
            { text: "Followed the short link on the post. Put one earbud in and stepped off the gravel.", author: "Kellen", when: "Oct 19" }
          ]
        },
        {
          id: "g-creek",
          numeral: "II",
          eyebrow: "II · SOUNDSCAPE STEM",
          title: "Cottonwood Creek Vessel",
          label: "Creek Vessel",
          line: "Two steps toward the water and the low Dmaj9 granular pad opens wider beneath the trees.",
          kind: "stem",
          stem: "pad",
          lat: p1.lat,
          lon: p1.lon,
          outerM: 54,
          innerM: 15,
          hue: [100, 203, 176],
          params: { granular: 52, warmth: 72, pitchIdx: 3 },
          stones: [
            { text: "Dialed the granular shimmer up by the bend. Sounds like mist coming off the creek.", author: "Israel", when: "Oct 21" }
          ]
        },
        {
          id: "g-canopy",
          numeral: "III",
          eyebrow: "III · SOUNDSCAPE STEM",
          title: "Hackberry Canopy Harp",
          label: "Hackberry Voice",
          line: "Long damp grass in the shade. A wordless singing voice weaves down from the hackberry crown.",
          kind: "stem",
          stem: "voice",
          lat: p2.lat,
          lon: p2.lon,
          outerM: 52,
          innerM: 15,
          hue: [128, 218, 186],
          params: { granular: 44, warmth: 68, pitchIdx: 3 },
          stones: [
            { text: "Someone else walked through the trees listening at the exact same moment.", author: "Walker 04", when: "Saturday" }
          ]
        },
        {
          id: "g-violin",
          numeral: "IV",
          eyebrow: "IV · THE PERFECT SPOT STEM",
          title: "Outcrop Bowed String",
          label: "Violin at the Rock",
          line: "Stand between creek, canopy, and rock and the bowed violin locks the full stereo record mix into place.",
          kind: "stem",
          stem: "violin",
          lat: p3.lat,
          lon: p3.lon,
          outerM: 52,
          innerM: 15,
          hue: [242, 192, 102],
          params: { granular: 40, warmth: 78, pitchIdx: 3 },
          stones: [
            { text: "Right between the three rings the whole song lined up like standing inside a record.", author: "Kellen", when: "Oct 24" }
          ]
        },
        {
          id: "g-stone",
          numeral: "V",
          eyebrow: "V · TIGHT-RADIUS EASTER EGG",
          title: "The Stone on the Rise",
          label: "The Stone",
          line: "Warm grey stone in the grass. Step beside it and the wide music hushes so a quiet close word can speak.",
          kind: "easter-egg",
          stem: "stone",
          lat: p4.lat,
          lon: p4.lon,
          outerM: 22,
          innerM: 6,
          hue: [232, 126, 88],
          params: { granular: 64, warmth: 84, pitchIdx: 3 },
          stones: [
            { text: "Peace over the one who climbed the rise today. You were meant to find this quiet spot.", author: "Curator", when: "Planted" },
            { text: "My hand was on the warm stone for five minutes. Needed this more than I knew.", author: "Walker 12", when: "Sunday" }
          ]
        },
        {
          id: "g-show",
          numeral: "VI",
          eyebrow: "VI · SECRET SHOW BEACON",
          title: "Blanket Set in the Woods",
          label: "Dusk Show Ring",
          line: "One iPad, granular guitar, and a blanket under the oaks. Check in inside this radius for the live tape.",
          kind: "show",
          stem: "custom",
          noteIdx: 2,
          lat: p5.lat,
          lon: p5.lon,
          outerM: 36,
          innerM: 11,
          hue: [226, 88, 62],
          params: { granular: 58, warmth: 74, pitchIdx: 5 },
          stones: [
            { text: "Followed the black QR card from the coffee shop board. Unforgettable dusk set.", author: "Walker 09", when: "Last Month" }
          ]
        }
      ]
    };
  }

  function buildAroundCenterRegion(id, name, subtitle, cLat, cLon) {
    var d0 = offsetLatLon(cLat, cLon, 14, 16);
    var d1 = offsetLatLon(cLat, cLon, -20, 14);
    var d2 = offsetLatLon(cLat, cLon, -6, 28);
    var d3 = offsetLatLon(cLat, cLon, 24, -18);
    var d4 = offsetLatLon(cLat, cLon, -26, -24);

    return {
      id: id,
      name: name,
      subtitle: subtitle,
      originLat: cLat,
      originLon: cLon,
      drops: [
        {
          id: id + "-1",
          numeral: "I",
          eyebrow: "I · SOUNDSCAPE STEM",
          title: "Low Horizon Granular Pad",
          label: "Horizon Pad",
          line: "Placed right on your local ground. Walk north-east to feel the warm foundation chord swell.",
          kind: "stem",
          stem: "pad",
          lat: d0.lat,
          lon: d0.lon,
          outerM: 46,
          innerM: 13,
          hue: [100, 203, 176],
          params: { granular: 48, warmth: 70, pitchIdx: 3 },
          stones: [{ text: "First stem anchored on this ground.", author: "Curator", when: "Live" }]
        },
        {
          id: id + "-2",
          numeral: "II",
          eyebrow: "II · SOUNDSCAPE STEM",
          title: "Wind Choir Harmonic",
          label: "Wind Choir",
          line: "Wordless vocal overtones drifting from the west side of your listening field.",
          kind: "stem",
          stem: "voice",
          lat: d1.lat,
          lon: d1.lon,
          outerM: 46,
          innerM: 13,
          hue: [130, 218, 185],
          params: { granular: 42, warmth: 66, pitchIdx: 3 },
          stones: [{ text: "Walk between Pad, Choir, and String to stand in the Perfect Spot.", author: "Curator", when: "Live" }]
        },
        {
          id: id + "-3",
          numeral: "III",
          eyebrow: "III · THE PERFECT SPOT STEM",
          title: "Resonant Bowed String",
          label: "Bowed String",
          line: "Completes the stereo triad just ahead of your starting ground.",
          kind: "stem",
          stem: "violin",
          lat: d2.lat,
          lon: d2.lon,
          outerM: 46,
          innerM: 13,
          hue: [242, 192, 102],
          params: { granular: 45, warmth: 76, pitchIdx: 3 },
          stones: [{ text: "Swipe the floating string relic to shift its harmonic interval.", author: "Curator", when: "Live" }]
        },
        {
          id: id + "-4",
          numeral: "IV",
          eyebrow: "IV · TIGHT-RADIUS EASTER EGG",
          title: "Hidden Boundary Stone",
          label: "Hidden Stone",
          line: "Tight 65-foot radius. Attune two stems or walk right up to awaken its quiet spoken resonance.",
          kind: "easter-egg",
          stem: "stone",
          lat: d3.lat,
          lon: d3.lon,
          outerM: 20,
          innerM: 6,
          hue: [232, 126, 88],
          params: { granular: 62, warmth: 84, pitchIdx: 3 },
          stones: [{ text: "Stillness found right in your own neighborhood.", author: "Curator", when: "Hidden" }]
        },
        {
          id: id + "-5",
          numeral: "V",
          eyebrow: "V · SECRET SHOW BEACON",
          title: "Local Lantern Invite Ring",
          label: "Show Beacon",
          line: "Check in inside the crimson ring to test secret-show live set unlocking on your ground.",
          kind: "show",
          stem: "custom",
          noteIdx: 4,
          lat: d4.lat,
          lon: d4.lon,
          outerM: 34,
          innerM: 10,
          hue: [226, 88, 62],
          params: { granular: 56, warmth: 72, pitchIdx: 6 },
          stones: [{ text: "Local show check-in ring ready.", author: "Band Account", when: "Tonight" }]
        }
      ]
    };
  }

  // ---------------------------------------------------------------------------
  // 2. Live Slippy-Map Satellite Earth Compositor (CORS-Clean + 512x512 Cache)
  // ---------------------------------------------------------------------------
  function createEarthCompositor() {
    var sqCanvas = document.createElement("canvas");
    sqCanvas.width = 640;
    sqCanvas.height = 640;
    var sqCtx = sqCanvas.getContext("2d", { alpha: false });
    var cache = new Map();
    var maxEntries = 180;
    var tileGen = 1;
    var sqState = { lat: -999, lon: -999, zoom: -1, gen: -1, seq: 0 };

    function getTile(z, x, y) {
      var maxIdx = Math.pow(2, z);
      if (y < 0 || y >= maxIdx) return null;
      var wx = ((x % maxIdx) + maxIdx) % maxIdx;
      var key = z + "/" + wx + "/" + y;
      var entry = cache.get(key);
      if (entry) {
        entry.lastUsed = performance.now();
        return entry;
      }
      var img = new Image();
      img.crossOrigin = "anonymous";
      entry = { key: key, img: img, loaded: false, failed: false, lastUsed: performance.now() };
      img.onload = function () {
        entry.loaded = true;
        tileGen++;
      };
      img.onerror = function () {
        entry.failed = true;
      };
      img.src = TILE_URL.replace("{z}", z).replace("{y}", y).replace("{x}", wx);
      cache.set(key, entry);

      if (cache.size > maxEntries) {
        var oldestKey = null;
        var oldestTime = Infinity;
        cache.forEach(function (val, k) {
          if (val.lastUsed < oldestTime) {
            oldestTime = val.lastUsed;
            oldestKey = k;
          }
        });
        if (oldestKey) cache.delete(oldestKey);
      }
      return entry;
    }

    function drawParentFallback(targetCtx, z, tx, ty, dx, dy, ds) {
      for (var step = 1; step <= 4; step++) {
        var pz = z - step;
        if (pz < 11) break;
        var div = Math.pow(2, step);
        var ptx = Math.floor(tx / div);
        var pty = Math.floor(ty / div);
        var maxIdx = Math.pow(2, pz);
        var wx = ((ptx % maxIdx) + maxIdx) % maxIdx;
        var pEntry = cache.get(pz + "/" + wx + "/" + pty);
        if (pEntry && pEntry.loaded) {
          var subSize = TILE_SIZE / div;
          targetCtx.drawImage(
            pEntry.img,
            (tx - ptx * div) * subSize,
            (ty - pty * div) * subSize,
            subSize,
            subSize,
            dx,
            dy,
            ds + 0.6,
            ds + 0.6
          );
          return true;
        } else if (step === 2) {
          getTile(pz, ptx, pty);
        }
      }
      return false;
    }

    function renderSquare(lat, lon, zoom) {
      var S = 640;
      if (
        Math.abs(lat - sqState.lat) < 0.0000028 &&
        Math.abs(lon - sqState.lon) < 0.0000028 &&
        Math.abs(zoom - sqState.zoom) < 0.008 &&
        tileGen === sqState.gen
      ) {
        return { canvas: sqCanvas, sizePx: S, seq: sqState.seq };
      }

      sqState.lat = lat;
      sqState.lon = lon;
      sqState.zoom = zoom;
      sqState.gen = tileGen;
      sqState.seq++;

      sqCtx.fillStyle = "#1a2721";
      sqCtx.fillRect(0, 0, S, S);

      var tileZ = clamp(Math.floor(zoom + 0.32), 13, 19);
      var effScale = Math.pow(2, zoom - tileZ);
      var centerWorld = latLonToWorld(lat, lon, tileZ);
      var halfTiles = (S * 0.5) / (TILE_SIZE * effScale) + 1;
      var centerTx = centerWorld.x / TILE_SIZE;
      var centerTy = centerWorld.y / TILE_SIZE;
      var minTx = Math.floor(centerTx - halfTiles);
      var maxTx = Math.ceil(centerTx + halfTiles);
      var minTy = Math.floor(centerTy - halfTiles);
      var maxTy = Math.ceil(centerTy + halfTiles);
      var drawS = TILE_SIZE * effScale;

      sqCtx.imageSmoothingEnabled = true;
      for (var ty = minTy; ty <= maxTy; ty++) {
        for (var tx = minTx; tx <= maxTx; tx++) {
          var dx = S * 0.5 + (tx * TILE_SIZE - centerWorld.x) * effScale;
          var dy = S * 0.5 + (ty * TILE_SIZE - centerWorld.y) * effScale;
          var tile = getTile(tileZ, tx, ty);
          if (!tile) continue;
          if (tile.loaded) {
            sqCtx.drawImage(tile.img, dx, dy, drawS + 0.6, drawS + 0.6);
          } else {
            drawParentFallback(sqCtx, tileZ, tx, ty, dx, dy, drawS);
          }
        }
      }
      return { canvas: sqCanvas, sizePx: S, seq: sqState.seq };
    }

    return { renderSquare: renderSquare };
  }

  // ---------------------------------------------------------------------------
  // 3. 3D Over-the-Shoulder Perspective Living-Earth WebGL Shader
  //    Shares exact camera projection with 2D 3D-Totems & Walker Avatar!
  // ---------------------------------------------------------------------------
  var VERT_SRC = [
    "attribute vec2 a_pos;",
    "varying vec2 v_uv;",
    "void main() {",
    "  v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);",
    "  gl_Position = vec4(a_pos, 0.0, 1.0);",
    "}"
  ].join("\n");

  var FRAG_SRC = [
    "precision highp float;",
    "varying vec2 v_uv;",
    "uniform sampler2D u_earth;",
    "uniform vec2 u_res;",
    "uniform float u_focal;",
    "uniform float u_cy0;",
    "uniform float u_camDist;",
    "uniform float u_pitch;",
    "uniform float u_yaw;",
    "uniform float u_spanM;",
    "uniform float u_texStep;",
    "uniform float u_time;",
    "uniform float u_atmo;",       // 0: twilight, 1: dusk, 2: rain, 3: paper zine
    "uniform float u_dreamMix;",
    "uniform float u_reachM;",
    "uniform float u_perfectGlow;",
    "uniform vec4 u_drops[8];",    // x: eastM, y: northM, z: outerM, w: gain

    "float hash(vec2 p) {",
    "  p = fract(p * vec2(123.34, 456.21));",
    "  p += dot(p, p + 45.32);",
    "  return fract(p.x * p.y);",
    "}",

    "float noise(vec2 p) {",
    "  vec2 i = floor(p);",
    "  vec2 f = fract(p);",
    "  vec2 u = f * f * (3.0 - 2.0 * f);",
    "  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),",
    "             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);",
    "}",

    "float fbm(vec2 p) {",
    "  float v = 0.0;",
    "  float a = 0.5;",
    "  mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);",
    "  for (int i = 0; i < 4; i++) {",
    "    v += a * noise(p);",
    "    p = rot * p * 2.03 + vec2(17.1, 31.7);",
    "    a *= 0.5;",
    "  }",
    "  return v;",
    "}",

    "float luma(vec3 c) {",
    "  return dot(c, vec3(0.299, 0.587, 0.114));",
    "}",

    "void main() {",
    "  vec2 px = v_uv * u_res;",
    "  float cx = u_res.x * 0.5;",
    "  float nx = (px.x - cx) / u_focal;",
    "  float ny = (u_cy0 - px.y) / u_focal;",
    "  float sinP = sin(u_pitch);",
    "  float cosP = cos(u_pitch);",
    "  float denom = sinP - ny * cosP;",

    "  bool isZine = u_atmo > 2.5;",
    "  bool isRain = u_atmo > 1.5 && u_atmo <= 2.5;",
    "  bool isDusk = u_atmo > 0.5 && u_atmo <= 1.5;",

    "  // Atmospheric horizon sky above tilted 3D Earth plane",
    "  vec3 skyTop = isZine ? vec3(0.89, 0.85, 0.77) : isDusk ? vec3(0.09, 0.05, 0.06) : isRain ? vec3(0.03, 0.06, 0.08) : vec3(0.02, 0.04, 0.06);",
    "  vec3 skyHor = isZine ? vec3(0.94, 0.91, 0.84) : isDusk ? vec3(0.28, 0.16, 0.11) : isRain ? vec3(0.11, 0.18, 0.22) : vec3(0.08, 0.18, 0.20);",
    "  float skyGrad = clamp(-denom * 2.4, 0.0, 1.0);",
    "  vec3 skyCol = mix(skyHor, skyTop, pow(skyGrad, 0.7));",

    "  // Subtle horizon aurora & pinpoint stars in dark realms",
    "  if (!isZine && denom < 0.06) {",
    "    float az = u_yaw + atan(nx);",
    "    float aur = fbm(vec2(az * 2.2 + u_time * 0.03, denom * 6.0));",
    "    vec3 aCol = isDusk ? vec3(0.92, 0.55, 0.28) : vec3(0.26, 0.74, 0.62);",
    "    skyCol += smoothstep(0.45, 0.85, aur) * (1.0 - skyGrad) * aCol * 0.22;",
    "  }",

    "  if (denom <= 0.008) {",
    "    gl_FragColor = vec4(skyCol, 1.0);",
    "    return;",
    "  }",

    "  // Exact 3D ground intersection in meters relative to Walker Avatar",
    "  float Dz = u_camDist * sinP;",
    "  float Dy = u_camDist * cosP;",
    "  float tRay = Dz / denom;",
    "  float rightM = tRay * nx;",
    "  float fwdM = -Dy + tRay * (ny * sinP + cosP);",
    "  float cosY = cos(u_yaw);",
    "  float sinY = sin(u_yaw);",
    "  float eastM = rightM * cosY + fwdM * sinY;",
    "  float northM = -rightM * sinY + fwdM * cosY;",
    "  float distFromWalker = length(vec2(eastM, northM));",
    "  float horizonFog = exp(-max(0.0, tRay - u_camDist * 0.4) * (0.0068 / max(0.35, sinP)));",

    "  // Acoustic ground fields & wave rings in true 3D ground meters",
    "  float fieldGlow = 0.0;",
    "  float waveSum = 0.0;",
    "  for (int i = 0; i < 8; i++) {",
    "    vec4 dr = u_drops[i];",
    "    if (dr.z > 1.0) {",
    "      float dM = length(vec2(eastM - dr.x, northM - dr.y));",
    "      float prox = 1.0 - smoothstep(0.0, dr.z * 1.15, dM);",
    "      float energy = 0.35 + 0.65 * dr.w;",
    "      fieldGlow += prox * prox * energy;",
    "      waveSum += sin(dM * 0.52 - u_time * 2.6) * prox * energy;",
    "    }",
    "  }",
    "  fieldGlow = clamp(fieldGlow, 0.0, 1.5);",

    "  // Walker's own Listening Action Ring glow on the ground",
    "  float walkerAura = exp(-distFromWalker * 0.065) * 0.42;",
    "  float reachBand = exp(-abs(distFromWalker - u_reachM) * 0.85) * 0.45;",

    "  // Sample live 640x640 symmetric satellite Earth patch around Walker",
    "  vec2 flow = vec2(fbm(vec2(eastM, northM) * 0.025 + u_time * 0.03) - 0.5,",
    "                   fbm(vec2(eastM, northM) * 0.025 - u_time * 0.025 + 4.1) - 0.5);",
    "  vec2 baseUv = vec2(0.5 + eastM / u_spanM, 0.5 - northM / u_spanM);",
    "  vec2 warpUv = clamp(baseUv + (flow * 2.2 + waveSum * 1.4) * u_texStep * u_dreamMix, vec2(0.003), vec2(0.997));",

    "  vec3 satRaw = texture2D(u_earth, clamp(baseUv, vec2(0.003), vec2(0.997))).rgb;",
    "  vec3 c0 = texture2D(u_earth, warpUv).rgb;",
    "  vec3 cN = texture2D(u_earth, clamp(warpUv + vec2(0.0, -1.5) * u_texStep, 0.002, 0.998)).rgb;",
    "  vec3 cS = texture2D(u_earth, clamp(warpUv + vec2(0.0,  1.5) * u_texStep, 0.002, 0.998)).rgb;",
    "  vec3 cE = texture2D(u_earth, clamp(warpUv + vec2( 1.5, 0.0) * u_texStep, 0.002, 0.998)).rgb;",
    "  vec3 cW = texture2D(u_earth, clamp(warpUv + vec2(-1.5, 0.0) * u_texStep, 0.002, 0.998)).rgb;",

    "  vec3 satBrush = (c0 * 2.0 + cN + cS + cE + cW) / 6.0;",
    "  float edge = clamp(length(vec2(luma(cE) - luma(cW), luma(cS) - luma(cN))) * 4.0, 0.0, 1.0);",
    "  float contour = smoothstep(0.10, 0.40, edge);",
    "  float lum = luma(satBrush);",
    "  float foliage = smoothstep(-0.01, 0.075, satBrush.g - max(satBrush.r * 0.93, satBrush.b * 0.9));",
    "  float sunPath = smoothstep(0.35, 0.75, lum) * (1.0 - foliage * 0.6);",
    "  float nearGrain = (fbm(vec2(eastM, northM) * 0.9) - 0.5) * 0.14;",

    "  float wake = clamp(fieldGlow * 0.75 + walkerAura, 0.0, 1.0);",
    "  vec3 groundCol;",

    "  if (isZine) {",
    "    // Risograph Paper Zine Overworld",
    "    vec3 vellum = mix(vec3(0.84, 0.79, 0.69), vec3(0.95, 0.92, 0.85), smoothstep(0.12, 0.76, lum));",
    "    groundCol = mix(vellum, vec3(0.18, 0.44, 0.37), foliage * 0.72);",
    "    groundCol = mix(groundCol, vec3(0.70, 0.28, 0.14), contour * 0.52);",
    "    groundCol -= max(0.0, waveSum) * vec3(0.06, 0.14, 0.12) * 0.25;",
    "  } else if (isDusk) {",
    "    // Dusk Version: warm amber & sienna twilight oil wash",
    "    vec3 dBase = mix(vec3(0.055, 0.042, 0.048), vec3(0.19, 0.13, 0.11), smoothstep(0.05, 0.68, lum));",
    "    vec3 dFoliage = mix(vec3(0.14, 0.22, 0.18), vec3(0.55, 0.42, 0.24), clamp(lum + nearGrain, 0.0, 1.0));",
    "    groundCol = mix(dBase, dFoliage, foliage * 0.75);",
    "    groundCol = mix(groundCol, satBrush * vec3(1.12, 0.96, 0.82), wake * 0.46);",
    "    groundCol += contour * vec3(0.94, 0.68, 0.34) * (0.32 + 0.35 * wake);",
    "    groundCol += max(0.0, waveSum) * vec3(0.95, 0.68, 0.34) * 0.22;",
    "  } else if (isRain) {",
    "    // Rain Version: wet slate-indigo ground + concentric raindrop ripples",
    "    vec3 rBase = mix(vec3(0.028, 0.052, 0.072), vec3(0.10, 0.17, 0.22), smoothstep(0.05, 0.65, lum));",
    "    groundCol = mix(rBase, vec3(0.09, 0.28, 0.28), foliage * 0.72);",
    "    float rainCell = hash(floor(vec2(eastM, northM) * 0.65));",
    "    float rainPhase = fract(u_time * 0.85 + rainCell * 13.7);",
    "    vec2 cellLocal = fract(vec2(eastM, northM) * 0.65) - 0.5;",
    "    float rainRing = exp(-abs(length(cellLocal) - rainPhase * 0.48) * 28.0) * (1.0 - rainPhase) * step(0.65, rainCell);",
    "    groundCol += contour * vec3(0.36, 0.76, 0.82) * 0.42;",
    "    groundCol += rainRing * vec3(0.55, 0.88, 0.92) * 0.48;",
    "    groundCol += max(0.0, waveSum) * vec3(0.38, 0.82, 0.78) * 0.2;",
    "  } else {",
    "    // Default Nocturnal Photogravure & Bioluminescent Canopy",
    "    vec3 twBase = mix(vec3(0.030, 0.054, 0.070), vec3(0.11, 0.17, 0.19), smoothstep(0.05, 0.66, lum) + nearGrain);",
    "    vec3 twCanopy = mix(vec3(0.07, 0.22, 0.20), vec3(0.28, 0.68, 0.58), clamp(lum * 0.9 + 0.2, 0.0, 1.0));",
    "    groundCol = mix(twBase, twCanopy, foliage * (0.64 + 0.36 * wake));",
    "    groundCol = mix(groundCol, vec3(0.18, 0.23, 0.25), sunPath * 0.48);",
    "    groundCol = mix(groundCol, satBrush * vec3(1.04, 1.06, 0.96), wake * 0.45);",
    "    groundCol += contour * mix(vec3(0.20, 0.42, 0.42), vec3(0.92, 0.72, 0.36), clamp(wake + sunPath * 0.4, 0.0, 1.0)) * 0.46;",
    "    groundCol += max(0.0, waveSum) * mix(vec3(0.38, 0.80, 0.68), vec3(0.92, 0.72, 0.36), 0.5) * 0.20;",
    "  }",

    "  // SubtleListening Reach Ring shimmer & Perfect-Spot stereo convergence bloom",
    "  groundCol += reachBand * (isZine ? vec3(0.15, 0.42, 0.35) * -0.25 : vec3(0.38, 0.82, 0.70) * 0.24);",
    "  groundCol += u_perfectGlow * exp(-distFromWalker * 0.025) * vec3(0.42, 0.88, 0.74) * 0.24;",

    "  vec3 dreamy = mix(skyCol, mix(satRaw, groundCol, u_dreamMix), clamp(horizonFog, 0.0, 1.0));",
    "  gl_FragColor = vec4(clamp(dreamy, 0.0, 1.0), 1.0);",
    "}"
  ].join("\n");

  function createOverworldRenderer(canvas) {
    var gl = canvas.getContext("webgl", { alpha: false, antialias: false, preserveDrawingBuffer: false });
    if (!gl) return null;

    function compile(type, src) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        console.warn("Overworld shader error:", gl.getShaderInfoLog(sh));
        return null;
      }
      return sh;
    }

    var vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    var fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return null;

    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    gl.useProgram(prog);

    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    var aPos = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    var locs = {
      earth: gl.getUniformLocation(prog, "u_earth"),
      res: gl.getUniformLocation(prog, "u_res"),
      focal: gl.getUniformLocation(prog, "u_focal"),
      cy0: gl.getUniformLocation(prog, "u_cy0"),
      camDist: gl.getUniformLocation(prog, "u_camDist"),
      pitch: gl.getUniformLocation(prog, "u_pitch"),
      yaw: gl.getUniformLocation(prog, "u_yaw"),
      spanM: gl.getUniformLocation(prog, "u_spanM"),
      texStep: gl.getUniformLocation(prog, "u_texStep"),
      time: gl.getUniformLocation(prog, "u_time"),
      atmo: gl.getUniformLocation(prog, "u_atmo"),
      dreamMix: gl.getUniformLocation(prog, "u_dreamMix"),
      reachM: gl.getUniformLocation(prog, "u_reachM"),
      perfectGlow: gl.getUniformLocation(prog, "u_perfectGlow"),
      drops: gl.getUniformLocation(prog, "u_drops[0]")
    };

    var dropData = new Float32Array(32);
    var lastSeq = -1;
    var scaleRatio = 1;

    function resize(vw, vh, dpr) {
      scaleRatio = Math.min(dpr, 1.65);
      canvas.width = Math.max(1, Math.round(vw * scaleRatio));
      canvas.height = Math.max(1, Math.round(vh * scaleRatio));
      gl.viewport(0, 0, canvas.width, canvas.height);
    }

    function render(earthSq, u) {
      gl.useProgram(prog);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      if (earthSq.seq !== lastSeq) {
        try {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, earthSq.canvas);
          lastSeq = earthSq.seq;
        } catch (_) {}
      }

      gl.uniform1i(locs.earth, 0);
      gl.uniform2f(locs.res, u.vw, u.vh);
      gl.uniform1f(locs.focal, u.focal);
      gl.uniform1f(locs.cy0, u.cy0);
      gl.uniform1f(locs.camDist, u.camDist);
      gl.uniform1f(locs.pitch, u.pitch);
      gl.uniform1f(locs.yaw, u.yaw);
      gl.uniform1f(locs.spanM, u.spanM);
      gl.uniform1f(locs.texStep, 1 / Math.max(1, earthSq.sizePx));
      gl.uniform1f(locs.time, u.time);
      gl.uniform1f(locs.atmo, u.atmo);
      gl.uniform1f(locs.dreamMix, u.dreamMix);
      gl.uniform1f(locs.reachM, LISTENING_REACH_M);
      gl.uniform1f(locs.perfectGlow, u.perfectGlow);

      dropData.fill(0);
      for (var i = 0; i < Math.min(8, u.drops.length); i++) {
        var d = u.drops[i];
        dropData[i * 4] = d.eastM;
        dropData[i * 4 + 1] = d.northM;
        dropData[i * 4 + 2] = d.veiled ? 0 : d.ref.outerM;
        dropData[i * 4 + 3] = d.gain;
      }
      gl.uniform4fv(locs.drops, dropData);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    return { resize: resize, render: render };
  }

  // ---------------------------------------------------------------------------
  // 4. Sculptable Spatial Web Audio Engine (Microcosm Grain + Filter + Pitch + Rain)
  // ---------------------------------------------------------------------------
  function createSoundscape() {
    var ctx = null;
    var master = null;
    var grainBus = null;
    var rainGain = null;
    var muted = false;
    var started = false;
    var dropVoices = new Map();

    function init() {
      if (started) {
        if (ctx && ctx.state === "suspended") ctx.resume();
        return;
      }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.setValueAtTime(0.001, ctx.currentTime);
      master.gain.exponentialRampToValueAtTime(muted ? 0.001 : 0.74, ctx.currentTime + 1.4);

      // Microcosm-inspired multi-tap shimmering granular delay bus
      grainBus = ctx.createGain();
      grainBus.gain.value = 0.85;
      var dL = ctx.createDelay(1.5);
      var dR = ctx.createDelay(1.5);
      dL.delayTime.value = 0.31;
      dR.delayTime.value = 0.47;

      // Subtle LFO modulating delay grain time for shimmering chorus drift
      var grainLfo = ctx.createOscillator();
      grainLfo.frequency.value = 0.23;
      var grainLfoG = ctx.createGain();
      grainLfoG.gain.value = 0.012;
      grainLfo.connect(grainLfoG);
      grainLfoG.connect(dL.delayTime);
      grainLfo.start();

      var fb = ctx.createGain();
      fb.gain.value = 0.42;
      var shimmerHP = ctx.createBiquadFilter();
      shimmerHP.type = "bandpass";
      shimmerHP.frequency.value = 1350;
      shimmerHP.Q.value = 0.85;

      grainBus.connect(dL);
      dL.connect(dR);
      dR.connect(shimmerHP);
      shimmerHP.connect(fb);
      fb.connect(dL);
      shimmerHP.connect(master);

      master.connect(ctx.destination);

      // Optional Rain Version ambient layer
      rainGain = ctx.createGain();
      rainGain.gain.value = 0.0;
      var rLen = ctx.sampleRate * 2;
      var rBuf = ctx.createBuffer(1, rLen, ctx.sampleRate);
      var rData = rBuf.getChannelData(0);
      var rb = 0;
      for (var i = 0; i < rLen; i++) {
        var w = Math.random() * 2 - 1;
        rb = 0.94 * rb + w * 0.08;
        rData[i] = rb * 0.35;
      }
      var rSrc = ctx.createBufferSource();
      rSrc.buffer = rBuf;
      rSrc.loop = true;
      var rFilt = ctx.createBiquadFilter();
      rFilt.type = "bandpass";
      rFilt.frequency.value = 1150;
      rFilt.Q.value = 0.7;
      rSrc.connect(rFilt);
      rFilt.connect(rainGain);
      rainGain.connect(master);
      rSrc.start();

      started = true;
    }

    function createVoiceForDrop(drop) {
      if (!ctx) return null;
      var filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 1400;
      filter.Q.value = 1.2;

      var panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      var gain = ctx.createGain();
      gain.gain.value = 0.0;

      var grainSend = ctx.createGain();
      grainSend.gain.value = 0.25;

      if (panner) {
        filter.connect(panner);
        panner.connect(gain);
      } else {
        filter.connect(gain);
      }
      gain.connect(master);
      gain.connect(grainSend);
      grainSend.connect(grainBus);

      var oscList = [];
      var baseFreqs = [];
      var stem = drop.stem || "custom";

      if (stem === "breeze") {
        var len = ctx.sampleRate * 2;
        var buf = ctx.createBuffer(1, len, ctx.sampleRate);
        var data = buf.getChannelData(0);
        var b0 = 0, b1 = 0;
        for (var i = 0; i < len; i++) {
          var w = Math.random() * 2 - 1;
          b0 = 0.995 * b0 + w * 0.03;
          b1 = 0.96 * b1 + w * 0.04;
          data[i] = (b0 + b1) * 0.25;
        }
        var noise = ctx.createBufferSource();
        noise.buffer = buf;
        noise.loop = true;
        var bp = ctx.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.value = 540;
        bp.Q.value = 1.8;
        noise.connect(bp);
        bp.connect(filter);
        noise.start();

        baseFreqs = [440, 659.25];
        baseFreqs.forEach(function (f, idx) {
          var o = ctx.createOscillator();
          o.type = "sine";
          o.frequency.value = f;
          var g = ctx.createGain();
          g.gain.value = idx === 0 ? 0.045 : 0.024;
          o.connect(g);
          g.connect(filter);
          o.start();
          oscList.push(o);
        });
      } else if (stem === "pad") {
        baseFreqs = [73.42, 110.0, 146.83, 185.0, 329.63];
        baseFreqs.forEach(function (f, idx) {
          var o = ctx.createOscillator();
          o.type = idx < 2 ? "triangle" : "sine";
          o.frequency.value = f * (1 + (idx - 2) * 0.0018);
          var g = ctx.createGain();
          g.gain.value = idx === 0 ? 0.16 : 0.085;
          o.connect(g);
          g.connect(filter);
          o.start();
          oscList.push(o);
        });
      } else if (stem === "voice") {
        var formant = ctx.createBiquadFilter();
        formant.type = "bandpass";
        formant.frequency.value = 780;
        formant.Q.value = 2.8;
        var lfo = ctx.createOscillator();
        lfo.frequency.value = 0.16;
        var lfoG = ctx.createGain();
        lfoG.gain.value = 220;
        lfo.connect(lfoG);
        lfoG.connect(formant.frequency);
        lfo.start();
        formant.connect(filter);

        baseFreqs = [220.0, 277.18, 329.63];
        baseFreqs.forEach(function (f, idx) {
          var o = ctx.createOscillator();
          o.type = "sawtooth";
          o.frequency.value = f * (1 + idx * 0.002);
          var g = ctx.createGain();
          g.gain.value = 0.08;
          o.connect(g);
          g.connect(formant);
          o.start();
          oscList.push(o);
        });
      } else if (stem === "violin") {
        var body = ctx.createBiquadFilter();
        body.type = "peaking";
        body.frequency.value = 540;
        body.Q.value = 2.2;
        body.gain.value = 5;
        body.connect(filter);

        baseFreqs = [369.99, 554.37];
        baseFreqs.forEach(function (f, idx) {
          var o = ctx.createOscillator();
          o.type = idx === 0 ? "sawtooth" : "triangle";
          o.frequency.value = f;
          var vib = ctx.createOscillator();
          vib.frequency.value = 4.5 + idx;
          var vibG = ctx.createGain();
          vibG.gain.value = 2.2;
          vib.connect(vibG);
          vibG.connect(o.frequency);
          vib.start();
          var g = ctx.createGain();
          g.gain.value = idx === 0 ? 0.095 : 0.035;
          o.connect(g);
          g.connect(body);
          o.start();
          oscList.push(o);
        });
      } else if (stem === "stone") {
        baseFreqs = [293.66, 440.0, 554.37, 880.0];
        baseFreqs.forEach(function (f, idx) {
          var o = ctx.createOscillator();
          o.type = "sine";
          o.frequency.value = f;
          var g = ctx.createGain();
          g.gain.value = idx === 0 ? 0.14 : 0.06 / (idx + 0.5);
          o.connect(g);
          g.connect(filter);
          o.start();
          oscList.push(o);
        });
      } else {
        var scale = [293.66, 329.63, 369.99, 440.0, 493.88, 554.37, 659.25];
        var root = scale[(drop.noteIdx || 1) % scale.length];
        baseFreqs = [root, root * 0.5, root * 1.498];
        baseFreqs.forEach(function (f, idx) {
          var o = ctx.createOscillator();
          o.type = idx === 1 ? "triangle" : "sine";
          o.frequency.value = f;
          var g = ctx.createGain();
          g.gain.value = idx === 0 ? 0.10 : 0.055;
          o.connect(g);
          g.connect(filter);
          o.start();
          oscList.push(o);
        });
      }

      // Shimmering high octave grain harmonic oscillator controlled by params.granular
      var shimmerOsc = ctx.createOscillator();
      shimmerOsc.type = "sine";
      var shimBase = (baseFreqs[0] || 293.66) * 2;
      shimmerOsc.frequency.value = shimBase;
      var shimmerGain = ctx.createGain();
      shimmerGain.gain.value = 0.015;
      shimmerOsc.connect(shimmerGain);
      shimmerGain.connect(grainSend);
      shimmerOsc.start();

      return {
        filter: filter,
        panner: panner,
        gain: gain,
        grainSend: grainSend,
        oscList: oscList,
        baseFreqs: baseFreqs,
        shimmerOsc: shimmerOsc,
        shimBase: shimBase,
        shimmerGain: shimmerGain
      };
    }

    function getVoice(drop) {
      if (!started || !ctx) return null;
      var key = drop.id || drop.label;
      var v = dropVoices.get(key);
      if (!v) {
        v = createVoiceForDrop(drop);
        if (v) dropVoices.set(key, v);
      }
      return v;
    }

    function applyDropParams(drop) {
      if (!started || !ctx || !drop) return;
      var v = getVoice(drop);
      if (!v) return;
      var p = drop.params || { granular: 40, warmth: 68, pitchIdx: 3 };
      var now = ctx.currentTime;

      var st = PITCH_SEMITONES[clamp(Math.round(p.pitchIdx), 0, PITCH_SEMITONES.length - 1)] || 0;
      var ratio = Math.pow(2, st / 12);
      for (var i = 0; i < v.oscList.length; i++) {
        v.oscList[i].frequency.setTargetAtTime(v.baseFreqs[i] * ratio, now, 0.08);
      }
      v.shimmerOsc.frequency.setTargetAtTime(v.shimBase * ratio, now, 0.08);

      var gran = clamp(p.granular / 100, 0, 1);
      v.grainSend.gain.setTargetAtTime(0.06 + gran * 0.92, now, 0.09);
      v.shimmerGain.gain.setTargetAtTime(gran * 0.075, now, 0.09);
      v.filter.Q.setTargetAtTime(0.8 + gran * 3.2, now, 0.1);
    }

    function playChime(freqs, durSec) {
      if (!started) init();
      if (!ctx || muted) return;
      var now = ctx.currentTime;
      freqs.forEach(function (f, i) {
        var o = ctx.createOscillator();
        o.type = "sine";
        o.frequency.setValueAtTime(f, now + i * 0.055);
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now + i * 0.055);
        g.gain.exponentialRampToValueAtTime(0.11, now + i * 0.055 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.055 + (durSec || 0.85));
        o.connect(g);
        g.connect(master);
        o.start(now + i * 0.055);
        o.stop(now + i * 0.055 + (durSec || 0.85) + 0.05);
      });
    }

    function updateSpatial(dropsWithMetrics, stoneHush, isRain, isDusk) {
      if (!started || !ctx) return;
      var now = ctx.currentTime;
      var activeKeys = new Set();

      if (rainGain) {
        rainGain.gain.setTargetAtTime(isRain ? 0.16 : 0.0001, now, 0.35);
      }

      for (var i = 0; i < dropsWithMetrics.length; i++) {
        var m = dropsWithMetrics[i];
        var d = m.ref;
        var key = d.id || d.label;
        activeKeys.add(key);
        var v = getVoice(d);
        if (!v) continue;

        applyDropParams(d);
        var p = d.params || { granular: 40, warmth: 68, pitchIdx: 3 };
        var hush = d.stem === "stone" ? 1.0 : (1.0 - stoneHush * 0.65);
        var targetGain = clamp(m.gain * hush * 0.44, 0, 0.50);
        v.gain.gain.setTargetAtTime(targetGain, now, 0.12);

        if (v.panner) {
          v.panner.pan.setTargetAtTime(clamp(m.pan || 0, -0.92, 0.92), now, 0.12);
        }

        var warmNorm = clamp(p.warmth / 100, 0, 1);
        var duskFactor = isDusk ? 0.78 : 1.0;
        var cutoff = (240 + warmNorm * 3800) * (0.35 + 0.65 * clamp(m.gain, 0, 1)) * duskFactor;
        v.filter.frequency.setTargetAtTime(clamp(cutoff, 180, 6200), now, 0.12);
      }

      // Silence drops from inactive regions smoothly
      dropVoices.forEach(function (v, k) {
        if (!activeKeys.has(k)) {
          v.gain.gain.setTargetAtTime(0.0, now, 0.15);
        }
      });
    }

    function setMuted(m) {
      muted = m;
      if (!started && !muted) init();
      if (ctx && master) {
        master.gain.setTargetAtTime(muted ? 0.0001 : 0.74, ctx.currentTime, 0.16);
      }
    }

    return {
      init: init,
      updateSpatial: updateSpatial,
      applyDropParams: applyDropParams,
      playChime: playChime,
      setMuted: setMuted,
      isMuted: function () { return muted; }
    };
  }

  // ---------------------------------------------------------------------------
  // 5. Persistent Walker State, Multi-Region Clouds & Overworld Controller
  // ---------------------------------------------------------------------------
  var stage = document.getElementById("world-stage");
  var glCanvas = document.getElementById("alchemy-canvas");
  var uiCanvas = document.getElementById("whisper-canvas");
  var uiCtx = uiCanvas.getContext("2d");

  var earth = createEarthCompositor();
  var overworldGl = createOverworldRenderer(glCanvas);
  var sound = createSoundscape();

  function loadRegions() {
    var base = [
      buildGuthrieRegion(),
      buildAroundCenterRegion("river", "Riverbend Fog Archive", "OKC River · Dusk Loops", 35.4588, -97.5295)
    ];
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.regions) && parsed.regions.length >= 2) {
          return {
            walkerName: parsed.walkerName || "Walker 01",
            regions: parsed.regions,
            activeRegionId: parsed.activeRegionId || "guthrie"
          };
        }
      }
    } catch (_) {}
    return { walkerName: "Walker 01", regions: base, activeRegionId: "guthrie" };
  }

  var persisted = loadRegions();
  var regions = persisted.regions;

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        walkerName: state.walkerName,
        activeRegionId: state.region.id,
        regions: regions
      }));
    } catch (_) {}
  }

  function findRegion(id) {
    for (var i = 0; i < regions.length; i++) {
      if (regions[i].id === id) return regions[i];
    }
    return regions[0];
  }

  var initialReg = findRegion(persisted.activeRegionId);

  var walker = {
    lat: initialReg.originLat,
    lon: initialReg.originLon,
    targetLat: null,
    targetLon: null,
    pendingEncounterDrop: null,
    heading: 0,
    stridePhase: 0,
    isMoving: false,
    footprints: []
  };

  var viewCam = {
    distM: 76,
    targetDistM: 76,
    yaw: 0.22,
    vYaw: 0,
    cyRatio: 0.60,
    targetCyRatio: 0.60
  };

  var state = {
    entered: false,
    walkerName: persisted.walkerName || "Walker 01",
    bootChoice: "guthrie",
    region: initialReg,
    gpsLive: false,
    gpsWatchId: null,
    atmoMode: "twilight", // "twilight" | "dusk" | "rain" | "herbarium"
    atmoNum: 0,
    atmoCurrent: 0,
    dreamMix: 0.82,
    plantPreview: null,
    vw: window.innerWidth,
    vh: window.innerHeight,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
    projectedHitBoxes: [],
    keys: {}
  };

  function handleResize() {
    state.vw = window.innerWidth;
    state.vh = window.innerHeight;
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (overworldGl) overworldGl.resize(state.vw, state.vh, state.dpr);
    uiCanvas.width = Math.max(1, Math.round(state.vw * state.dpr));
    uiCanvas.height = Math.max(1, Math.round(state.vh * state.dpr));
  }
  window.addEventListener("resize", handleResize, { passive: true });
  handleResize();

  // Exact 3D Overworld Camera Projection & Inverse Ground Ray
  function getCameraParams() {
    var focal = Math.min(state.vw, state.vh) * 0.96;
    var cy0 = state.vh * viewCam.cyRatio;
    var pitch = lerp(0.58, 1.28, clamp((viewCam.distM - 135) / 195, 0, 1));
    return {
      cx: state.vw * 0.5,
      cy0: cy0,
      focal: focal,
      distM: viewCam.distM,
      pitch: pitch,
      yaw: viewCam.yaw
    };
  }

  function project3D(camP, eastM, northM, upM) {
    var cosY = Math.cos(camP.yaw);
    var sinY = Math.sin(camP.yaw);
    var rightM = eastM * cosY - northM * sinY;
    var fwdM = eastM * sinY + northM * cosY;
    var sinP = Math.sin(camP.pitch);
    var cosP = Math.cos(camP.pitch);
    var Dy = camP.distM * cosP;
    var Dz = camP.distM * sinP;
    var dy = fwdM + Dy;
    var dz = (upM || 0) - Dz;
    var zCam = dy * cosP - dz * sinP;
    if (zCam <= 1.5) return null;
    var yCam = dy * sinP + dz * cosP;
    return {
      sx: camP.cx + (rightM / zCam) * camP.focal,
      sy: camP.cy0 - (yCam / zCam) * camP.focal,
      zCam: zCam,
      scale: camP.focal / zCam
    };
  }

  function screenToGroundMeters(camP, sx, sy) {
    var nx = (sx - camP.cx) / camP.focal;
    var ny = (camP.cy0 - sy) / camP.focal;
    var sinP = Math.sin(camP.pitch);
    var cosP = Math.cos(camP.pitch);
    var denom = sinP - ny * cosP;
    if (denom <= 0.015) return null;
    var Dz = camP.distM * sinP;
    var Dy = camP.distM * cosP;
    var tRay = Dz / denom;
    if (tRay > 340) return null;
    var rightM = tRay * nx;
    var fwdM = -Dy + tRay * (ny * sinP + cosP);
    var cosY = Math.cos(camP.yaw);
    var sinY = Math.sin(camP.yaw);
    return {
      eastM: rightM * cosY + fwdM * sinY,
      northM: -rightM * sinY + fwdM * cosY
    };
  }

  // ---------------------------------------------------------------------------
  // 6. DOM References, Boot Pass Login, Sheets & First-Person Instrument Bridge
  // ---------------------------------------------------------------------------
  var thresholdEl = document.getElementById("threshold");
  var loginHandleInput = document.getElementById("login-handle");
  var presetIsraelBtn = document.getElementById("preset-israel");
  var presetKellenBtn = document.getElementById("preset-kellen");
  var bootRegBtns = Array.prototype.slice.call(document.querySelectorAll(".boot-reg-btn"));
  var enterBtn = document.getElementById("enter-field-btn");
  var bootScanQrBtn = document.getElementById("boot-scan-qr-btn");

  var regionPickerBtn = document.getElementById("region-picker-btn");
  var activeRegionLabel = document.getElementById("active-region-label");
  var gpsModeBtn = document.getElementById("gps-mode-btn");
  var gpsModeLabel = document.getElementById("gps-mode-label");
  var compassResetBtn = document.getElementById("compass-reset-btn");
  var compassNeedleEl = document.getElementById("overworld-compass-needle");
  var soundToggle = document.getElementById("sound-toggle");
  var soundIconOn = document.getElementById("sound-icon-on");
  var soundIconOff = document.getElementById("sound-icon-off");

  var proxBanner = document.getElementById("proximity-banner");
  var proxEyebrow = document.getElementById("prox-eyebrow");
  var proxTitle = document.getElementById("prox-title");
  var proxActionBtn = document.getElementById("prox-action-btn");

  var dockRoamBtn = document.getElementById("dock-roam-btn");
  var dockDivinerBtn = document.getElementById("dock-diviner-btn");
  var dockPlantBtn = document.getElementById("dock-plant-btn");
  var dockSatchelBtn = document.getElementById("dock-satchel-btn");
  var satchelBadge = document.getElementById("satchel-count-badge");

  var regionSheet = document.getElementById("region-sheet");
  var closeRegionSheetBtn = document.getElementById("close-region-sheet");
  var regionListEl = document.getElementById("region-list");
  var newRegionNameInput = document.getElementById("new-region-name");
  var createRegionBtn = document.getElementById("create-region-btn");
  var atmoBtns = Array.prototype.slice.call(document.querySelectorAll(".atmo-btn"));
  var weatherReadout = document.getElementById("weather-readout");

  var plantSheet = document.getElementById("plant-sheet");
  var closePlantSheetBtn = document.getElementById("close-plant-sheet");
  var plantCoordPreview = document.getElementById("plant-coord-preview");
  var kindBtns = Array.prototype.slice.call(document.querySelectorAll(".kind-btn"));
  var plantTitleInput = document.getElementById("plant-title-input");
  var plantNoteInput = document.getElementById("plant-note-input");
  var plantOuterSlider = document.getElementById("plant-outer-slider");
  var plantInnerSlider = document.getElementById("plant-inner-slider");
  var plantOuterVal = document.getElementById("plant-outer-val");
  var plantInnerVal = document.getElementById("plant-inner-val");
  var confirmPlantBtn = document.getElementById("confirm-plant-btn");

  var satchelSheet = document.getElementById("satchel-sheet");
  var closeSatchelSheetBtn = document.getElementById("close-satchel-sheet");
  var satchelWalkerName = document.getElementById("satchel-walker-name");
  var satchelRegionHeading = document.getElementById("satchel-region-heading");
  var breadcrumbStatus = document.getElementById("breadcrumb-status");
  var nearbyRelicList = document.getElementById("nearby-relic-list");
  var dreamSlider = document.getElementById("dream-blend");
  var dreamReadout = document.getElementById("dream-readout");
  var openQrFromSatchel = document.getElementById("open-qr-from-satchel");
  var zoomArchiveBtn = document.getElementById("zoom-archive-btn");
  var switchPassBtn = document.getElementById("switch-pass-btn");

  var qrModal = document.getElementById("qr-modal");
  var closeQrModalBtn = document.getElementById("close-qr-modal");
  var qrJumpBeaconBtn = document.getElementById("qr-jump-beacon-btn");

  loginHandleInput.value = state.walkerName;

  var fpInstrument = window.createFirstPersonInstrument
    ? window.createFirstPersonInstrument({
        getPosition: function () {
          return { lat: walker.lat, lon: walker.lon };
        },
        setPosition: function (lat, lon) {
          walker.lat = lat;
          walker.lon = lon;
        },
        getWalkerName: function () {
          return state.walkerName;
        },
        getEarthSurface: function () {
          var fpZoom = 17.85;
          var sq = earth.renderSquare(walker.lat, walker.lon, fpZoom);
          var spanM = Math.max(80, sq.sizePx * metersPerPixel(walker.lat, fpZoom));
          return { canvas: sq.canvas, seq: sq.seq, spanEastM: spanM, spanNorthM: spanM };
        },
        updateAudio: function (audioList, stoneHush) {
          sound.updateSpatial(audioList, stoneHush, state.atmoMode === "rain", state.atmoMode === "dusk");
        },
        onSculptDrop: function (drop) {
          sound.applyDropParams(drop);
          saveState();
        },
        onPluckDrop: function () {
          sound.playChime([440, 554.37], 0.55);
        },
        onAttuneDrop: function () {
          sound.playChime([293.66, 440, 554.37, 659.25], 1.1);
          updateSatchelBadge();
          saveState();
        },
        onLeaveStone: function () {
          sound.playChime([369.99, 554.37], 0.7);
          saveState();
        },
        onReturnToSky: function () {
          setActiveDock("roam");
        }
      })
    : null;

  function countAttuned(reg) {
    var c = 0;
    for (var i = 0; i < reg.drops.length; i++) {
      if (reg.drops[i].attuned) c++;
    }
    return c;
  }

  function isDropVeiled(drop, reg) {
    if (drop.kind !== "easter-egg") return false;
    if (drop.attuned) return false;
    if (countAttuned(reg) >= 2) return false;
    var distM = distanceMeters(walker.lat, walker.lon, drop.lat, drop.lon);
    return distM > 25;
  }

  function updateSatchelBadge() {
    var att = countAttuned(state.region);
    satchelBadge.textContent = att + "/" + state.region.drops.length;
  }

  function activateRegion(reg, teleportWalker) {
    state.region = reg;
    activeRegionLabel.textContent = reg.name;
    if (teleportWalker !== false) {
      walker.lat = reg.originLat;
      walker.lon = reg.originLon;
      walker.targetLat = null;
      walker.targetLon = null;
      walker.pendingEncounterDrop = null;
      walker.footprints = [];
    }
    updateSatchelBadge();
    saveState();
  }

  // Boot Pass Login Controls
  presetIsraelBtn.addEventListener("click", function () {
    loginHandleInput.value = "Israel";
    presetIsraelBtn.classList.add("is-selected");
    presetKellenBtn.classList.remove("is-selected");
  });

  presetKellenBtn.addEventListener("click", function () {
    loginHandleInput.value = "Kellen";
    presetKellenBtn.classList.add("is-selected");
    presetIsraelBtn.classList.remove("is-selected");
  });

  bootRegBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      state.bootChoice = btn.getAttribute("data-region") || "guthrie";
      bootRegBtns.forEach(function (b) {
        b.setAttribute("aria-pressed", b === btn ? "true" : "false");
      });
    });
  });

  function spawnOrActivateMyGpsRegion(onReady) {
    function finishWithCoords(lat, lon, liveLocked) {
      var existing = null;
      for (var i = 0; i < regions.length; i++) {
        if (regions[i].id === "my-gps") existing = regions[i];
      }
      if (!existing) {
        existing = buildAroundCenterRegion(
          "my-gps",
          "My Real-Life Ground",
          liveLocked ? "Live Phone GPS Soundscape" : "Local Walkable Soundscape",
          lat,
          lon
        );
        regions.splice(1, 0, existing);
      } else if (distanceMeters(existing.originLat, existing.originLon, lat, lon) > 250) {
        var rebuilt = buildAroundCenterRegion("my-gps", "My Real-Life Ground", "Live Phone GPS Soundscape", lat, lon);
        var idx = regions.indexOf(existing);
        regions[idx] = rebuilt;
        existing = rebuilt;
      }
      activateRegion(existing, true);
      if (liveLocked) setGpsLive(true);
      if (onReady) onReady();
    }

    if (!navigator.geolocation) {
      finishWithCoords(35.8715, -97.4242, false);
      return;
    }
    gpsModeLabel.textContent = "Locating...";
    navigator.geolocation.getCurrentPosition(
      function (pos) {
        finishWithCoords(pos.coords.latitude, pos.coords.longitude, true);
      },
      function () {
        gpsModeLabel.textContent = "Tap-Walk";
        finishWithCoords(35.8715, -97.4242, false);
      },
      { enableHighAccuracy: true, timeout: 6500 }
    );
  }

  enterBtn.addEventListener("click", function () {
    state.walkerName = (loginHandleInput.value || "Walker 01").trim() || "Walker 01";
    satchelWalkerName.textContent = state.walkerName.toUpperCase();
    state.entered = true;
    document.body.classList.remove("is-threshold");
    thresholdEl.classList.add("is-entered");
    sound.init();
    sound.playChime([293.66, 440.0, 554.37], 0.9);

    if (state.bootChoice === "my-gps") {
      spawnOrActivateMyGpsRegion();
    } else {
      var targetReg = findRegion(state.bootChoice);
      activateRegion(targetReg, true);
    }
  });

  // Live Phone GPS Toggle
  function setGpsLive(on) {
    if (!on) {
      state.gpsLive = false;
      if (state.gpsWatchId !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(state.gpsWatchId);
        state.gpsWatchId = null;
      }
      gpsModeBtn.setAttribute("aria-pressed", "false");
      gpsModeLabel.textContent = "Tap-Walk";
      return;
    }
    if (!navigator.geolocation) return;
    gpsModeLabel.textContent = "GPS...";
    state.gpsWatchId = navigator.geolocation.watchPosition(
      function (pos) {
        state.gpsLive = true;
        gpsModeBtn.setAttribute("aria-pressed", "true");
        gpsModeLabel.textContent = "GPS Live";
        walker.targetLat = pos.coords.latitude;
        walker.targetLon = pos.coords.longitude;
      },
      function () {
        setGpsLive(false);
      },
      { enableHighAccuracy: true, maximumAge: 1500 }
    );
  }

  gpsModeBtn.addEventListener("click", function () {
    sound.init();
    if (state.gpsLive) {
      setGpsLive(false);
    } else {
      spawnOrActivateMyGpsRegion();
    }
  });

  compassResetBtn.addEventListener("click", function () {
    viewCam.yaw = 0;
    viewCam.vYaw = 0;
  });

  soundToggle.addEventListener("click", function () {
    var nextMute = !sound.isMuted();
    sound.setMuted(nextMute);
    soundToggle.setAttribute("aria-pressed", nextMute ? "false" : "true");
    soundIconOn.hidden = nextMute;
    soundIconOff.hidden = !nextMute;
  });

  // Bottom Sheets & Dock Management
  function closeAllSheets() {
    regionSheet.hidden = true;
    plantSheet.hidden = true;
    satchelSheet.hidden = true;
    regionPickerBtn.setAttribute("aria-expanded", "false");
    state.plantPreview = null;
    viewCam.targetCyRatio = 0.60;
  }

  function setActiveDock(which) {
    closeAllSheets();
    [
      [dockRoamBtn, "roam"],
      [dockDivinerBtn, "diviner"],
      [dockPlantBtn, "plant"],
      [dockSatchelBtn, "satchel"]
    ].forEach(function (pair) {
      var active = pair[1] === which;
      pair[0].classList.toggle("is-active", active);
      pair[0].setAttribute("aria-pressed", active ? "true" : "false");
    });

    if (which === "diviner") {
      sound.init();
      if (fpInstrument) {
        var nearest = pickClosestStemOrDrop();
        fpInstrument.enterFromTrailhead(nearest, state.region.drops);
      }
    } else if (which === "plant") {
      openPlantSheet();
    } else if (which === "satchel") {
      openSatchelSheet();
    }
  }

  dockRoamBtn.addEventListener("click", function () { setActiveDock("roam"); });
  dockDivinerBtn.addEventListener("click", function () { setActiveDock("diviner"); });
  dockPlantBtn.addEventListener("click", function () {
    if (!plantSheet.hidden) setActiveDock("roam");
    else setActiveDock("plant");
  });
  dockSatchelBtn.addEventListener("click", function () {
    if (!satchelSheet.hidden) setActiveDock("roam");
    else setActiveDock("satchel");
  });

  // Region & Atmosphere Sheet
  function renderRegionList() {
    regionListEl.innerHTML = "";
    regions.forEach(function (reg) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "region-item" + (reg.id === state.region.id ? " is-current" : "");
      btn.setAttribute("role", "listitem");

      var main = document.createElement("div");
      main.className = "item-main";
      var nm = document.createElement("span");
      nm.className = "item-name";
      nm.textContent = reg.name;
      var sb = document.createElement("span");
      sb.className = "item-sub";
      sb.textContent = (reg.subtitle || "Curated Cloud") + " · " + reg.drops.length + " Relics";
      main.appendChild(nm);
      main.appendChild(sb);

      var st = document.createElement("span");
      st.className = "item-status";
      st.textContent = countAttuned(reg) + "/" + reg.drops.length + " Attuned";

      btn.appendChild(main);
      btn.appendChild(st);
      btn.addEventListener("click", function () {
        activateRegion(reg, true);
        setActiveDock("roam");
      });
      regionListEl.appendChild(btn);
    });

    // Quick "Spawn Around My Real GPS" row if not yet created
    if (!regions.some(function (r) { return r.id === "my-gps"; })) {
      var gpsBtn = document.createElement("button");
      gpsBtn.type = "button";
      gpsBtn.className = "region-item";
      gpsBtn.innerHTML = '<div class="item-main"><span class="item-name">Spawn Around My Real GPS</span><span class="item-sub">Generate walkable soundscape at your phone location</span></div><span class="item-status">GPS</span>';
      gpsBtn.addEventListener("click", function () {
        spawnOrActivateMyGpsRegion(function () { setActiveDock("roam"); });
      });
      regionListEl.appendChild(gpsBtn);
    }
  }

  regionPickerBtn.addEventListener("click", function () {
    var open = regionSheet.hidden;
    closeAllSheets();
    if (open) {
      renderRegionList();
      regionSheet.hidden = false;
      regionPickerBtn.setAttribute("aria-expanded", "true");
    }
  });
  closeRegionSheetBtn.addEventListener("click", function () { setActiveDock("roam"); });

  createRegionBtn.addEventListener("click", function () {
    var title = (newRegionNameInput.value || "").trim() || ("Cloud " + (regions.length + 1));
    var id = "cloud-" + Date.now();
    var created = buildAroundCenterRegion(id, title, "Curated by " + state.walkerName, walker.lat, walker.lon);
    regions.push(created);
    newRegionNameInput.value = "";
    activateRegion(created, true);
    sound.playChime([329.63, 440, 659.25], 0.9);
    setActiveDock("roam");
  });

  var ATMO_MAP = {
    twilight: { num: 0, label: "Nocturnal" },
    dusk: { num: 1, label: "Dusk Take" },
    rain: { num: 2, label: "Rain Take" },
    herbarium: { num: 3, label: "Paper Zine" }
  };

  atmoBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var m = btn.getAttribute("data-atmo") || "twilight";
      state.atmoMode = m;
      state.atmoNum = ATMO_MAP[m].num;
      weatherReadout.textContent = ATMO_MAP[m].label;
      atmoBtns.forEach(function (b) {
        b.setAttribute("aria-pressed", b === btn ? "true" : "false");
      });
      if (m === "herbarium") document.documentElement.setAttribute("data-atmo", "herbarium");
      else document.documentElement.removeAttribute("data-atmo");
    });
  });

  // Curator Drop & Live Radius Ring Sculptor Sheet
  var selectedPlantKind = "stem";
  function syncPlantPreview() {
    var outerM = Number(plantOuterSlider.value);
    var innerM = Math.min(outerM - 3, Number(plantInnerSlider.value));
    plantOuterVal.textContent = Math.round(outerM * 3.28084) + " FT (" + outerM + " M)";
    plantInnerVal.textContent = Math.round(innerM * 3.28084) + " FT (" + innerM + " M)";
    state.plantPreview = {
      lat: walker.lat,
      lon: walker.lon,
      outerM: outerM,
      innerM: innerM,
      kind: selectedPlantKind
    };
  }

  function openPlantSheet() {
    plantCoordPreview.textContent = Math.abs(walker.lat).toFixed(4) + "° N";
    viewCam.targetCyRatio = 0.36; // Shift avatar & live 3D rings cleanly into open upper half of screen!
    syncPlantPreview();
    plantSheet.hidden = false;
  }

  closePlantSheetBtn.addEventListener("click", function () { setActiveDock("roam"); });

  kindBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      selectedPlantKind = btn.getAttribute("data-kind") || "stem";
      kindBtns.forEach(function (b) {
        b.setAttribute("aria-pressed", b === btn ? "true" : "false");
      });
      if (selectedPlantKind === "easter-egg") {
        plantOuterSlider.value = "20";
        plantInnerSlider.value = "6";
      } else if (selectedPlantKind === "stem") {
        plantOuterSlider.value = "48";
        plantInnerSlider.value = "14";
      }
      syncPlantPreview();
    });
  });

  plantOuterSlider.addEventListener("input", syncPlantPreview);
  plantInnerSlider.addEventListener("input", syncPlantPreview);

  confirmPlantBtn.addEventListener("click", function () {
    sound.init();
    var outerM = Number(plantOuterSlider.value);
    var innerM = Math.min(outerM - 3, Number(plantInnerSlider.value));
    var title = (plantTitleInput.value || "Planted Sound Relic").trim();
    var note = (plantNoteInput.value || "Planted on real ground.").trim();
    var idx = state.region.drops.length + 1;
    var hue = selectedPlantKind === "easter-egg"
      ? [232, 126, 88]
      : selectedPlantKind === "show"
        ? [226, 88, 62]
        : [100, 203, 176];

    var newDrop = {
      id: state.region.id + "-p-" + Date.now(),
      eyebrow: "PLANTED BY " + state.walkerName.toUpperCase(),
      title: title,
      label: title,
      line: note,
      kind: selectedPlantKind,
      stem: selectedPlantKind === "easter-egg" ? "stone" : "custom",
      noteIdx: idx,
      lat: walker.lat,
      lon: walker.lon,
      outerM: outerM,
      innerM: innerM,
      hue: hue,
      attuned: true,
      params: { granular: 48, warmth: 74, pitchIdx: 3 },
      stones: [{ text: note, author: state.walkerName, when: "Planted just now" }]
    };

    state.region.drops.push(newDrop);
    updateSatchelBadge();
    saveState();
    sound.playChime([293.66, 440, 554.37, 739.99], 1.0);
    setActiveDock("roam");
  });

  // Walker Satchel & Nearby Radar Sheet
  function openSatchelSheet() {
    satchelWalkerName.textContent = state.walkerName.toUpperCase();
    satchelRegionHeading.textContent = state.region.name;
    var att = countAttuned(state.region);
    breadcrumbStatus.textContent = att >= 2
      ? "Breadcrumb chain active: tight-radius Easter Egg Stones are now unveiled on your field map."
      : "Attune " + (2 - att) + " more sound " + (2 - att === 1 ? "relic" : "relics") + " in the field to unveil hidden Easter Egg Stones.";

    nearbyRelicList.innerHTML = "";
    var sorted = state.region.drops.slice().sort(function (a, b) {
      return distanceMeters(walker.lat, walker.lon, a.lat, a.lon) - distanceMeters(walker.lat, walker.lon, b.lat, b.lon);
    });

    sorted.forEach(function (d) {
      var distM = distanceMeters(walker.lat, walker.lon, d.lat, d.lon);
      var veiled = isDropVeiled(d, state.region);
      var row = document.createElement("button");
      row.type = "button";
      row.className = "nearby-item";
      row.setAttribute("role", "listitem");

      var main = document.createElement("div");
      main.className = "item-main";
      var nm = document.createElement("span");
      nm.className = "item-name";
      nm.textContent = veiled ? "Unveiled Mystery Signal" : d.title;
      var sb = document.createElement("span");
      sb.className = "item-sub";
      sb.textContent = Math.round(distM * 3.28084) + " FT · Radius " + Math.round(d.outerM * 3.28084) + " FT";
      main.appendChild(nm);
      main.appendChild(sb);

      var st = document.createElement("span");
      st.className = "item-status" + (veiled ? " is-locked-egg" : "");
      st.textContent = veiled ? "Veiled" : d.attuned ? "Attuned" : distM <= Math.max(LISTENING_REACH_M, d.outerM) ? "Sculpt" : "Walk To";

      row.appendChild(main);
      row.appendChild(st);
      row.addEventListener("click", function () {
        setActiveDock("roam");
        walkToOrEncounterDrop(d);
      });
      nearbyRelicList.appendChild(row);
    });

    satchelSheet.hidden = false;
  }

  closeSatchelSheetBtn.addEventListener("click", function () { setActiveDock("roam"); });

  dreamSlider.addEventListener("input", function () {
    var pct = Number(dreamSlider.value);
    state.dreamMix = clamp(pct / 100, 0, 1);
    dreamReadout.textContent = pct + "% Dream";
  });

  zoomArchiveBtn.addEventListener("click", function () {
    setActiveDock("roam");
    viewCam.targetDistM = 285;
  });

  switchPassBtn.addEventListener("click", function () {
    closeAllSheets();
    thresholdEl.classList.remove("is-entered");
    document.body.classList.add("is-threshold");
  });

  // Secret-Show QR Pass Modal
  bootScanQrBtn.addEventListener("click", function () { qrModal.hidden = false; });
  openQrFromSatchel.addEventListener("click", function () { qrModal.hidden = false; });
  closeQrModalBtn.addEventListener("click", function () { qrModal.hidden = true; });
  qrJumpBeaconBtn.addEventListener("click", function () {
    qrModal.hidden = true;
    if (!state.entered) enterBtn.click();
    setActiveDock("roam");
    var showDrop = null;
    for (var i = 0; i < state.region.drops.length; i++) {
      if (state.region.drops[i].kind === "show") showDrop = state.region.drops[i];
    }
    if (showDrop) walkToOrEncounterDrop(showDrop);
  });

  // ---------------------------------------------------------------------------
  // 7. Real-World Field Interaction: Tap Relic to Encounter, Tap Ground to Walk,
  //    Drag to Orbit 3D Camera 360°, Pinch / Wheel to Zoom Street <-> Archive
  // ---------------------------------------------------------------------------
  function pickClosestStemOrDrop() {
    var best = null;
    var bestD = Infinity;
    for (var i = 0; i < state.region.drops.length; i++) {
      var d = state.region.drops[i];
      if (d.stem === "breeze" && state.region.drops.length > 1) continue;
      var dm = distanceMeters(walker.lat, walker.lon, d.lat, d.lon);
      if (dm < bestD) {
        bestD = dm;
        best = d;
      }
    }
    return best || state.region.drops[0];
  }

  function walkToOrEncounterDrop(drop) {
    if (!drop || !fpInstrument) return;
    sound.init();
    var distM = distanceMeters(walker.lat, walker.lon, drop.lat, drop.lon);
    var reach = Math.max(LISTENING_REACH_M, drop.outerM * 0.92);
    if (distM <= reach) {
      walker.targetLat = null;
      walker.targetLon = null;
      walker.pendingEncounterDrop = null;
      fpInstrument.enterObjectEncounter(drop, state.region.drops);
    } else {
      // Walk avatar smoothly across the field into the relic's ring, then open Encounter!
      walker.targetLat = drop.lat;
      walker.targetLon = drop.lon;
      walker.pendingEncounterDrop = drop;
    }
  }

  proxActionBtn.addEventListener("click", function () {
    if (nearestInReachDrop) {
      walkToOrEncounterDrop(nearestInReachDrop);
    }
  });

  function pickOverworldDropAt(sx, sy) {
    for (var i = state.projectedHitBoxes.length - 1; i >= 0; i--) {
      var hb = state.projectedHitBoxes[i];
      if (sx >= hb.x0 && sx <= hb.x1 && sy >= hb.y0 && sy <= hb.y1) {
        return hb.drop;
      }
    }
    return null;
  }

  var pointers = new Map();
  var lastPinchDist = 0;
  var dragMoved = 0;

  stage.addEventListener("pointerdown", function (e) {
    if (!state.entered) return;
    sound.init();
    if (!regionSheet.hidden || !satchelSheet.hidden) {
      setActiveDock("roam");
    }
    stage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stage.classList.add("is-dragging");
    dragMoved = 0;

    if (pointers.size === 2) {
      var pts = Array.from(pointers.values());
      lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  });

  stage.addEventListener("pointermove", function (e) {
    if (!pointers.has(e.pointerId)) return;
    var prev = pointers.get(e.pointerId);
    var dx = e.clientX - prev.x;
    var dy = e.clientY - prev.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dragMoved += Math.hypot(dx, dy);

    if (pointers.size === 1) {
      // 1-finger drag orbits the 3D camera 360 deg around your Walker Avatar + tilts zoom slightly
      viewCam.vYaw = -dx * 0.0065;
      viewCam.yaw = wrapAngle(viewCam.yaw + viewCam.vYaw);
      viewCam.targetDistM = clamp(viewCam.targetDistM + dy * 0.22, 36, 340);
    } else if (pointers.size === 2) {
      var pts = Array.from(pointers.values());
      var dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (lastPinchDist > 10 && dist > 10) {
        var scale = lastPinchDist / dist;
        viewCam.targetDistM = clamp(viewCam.targetDistM * scale, 36, 340);
      }
      lastPinchDist = dist;
    }
  });

  function endStagePointer(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) lastPinchDist = 0;
    if (pointers.size === 0) {
      stage.classList.remove("is-dragging");
      if (dragMoved < 11) {
        var hitDrop = pickOverworldDropAt(e.clientX, e.clientY);
        if (hitDrop) {
          walkToOrEncounterDrop(hitDrop);
        } else {
          // Tap on 3D ground -> walk avatar smoothly to that real-world coordinate!
          var camP = getCameraParams();
          var g = screenToGroundMeters(camP, e.clientX, e.clientY);
          if (g) {
            var dest = offsetLatLon(walker.lat, walker.lon, g.eastM, g.northM);
            walker.targetLat = dest.lat;
            walker.targetLon = dest.lon;
            walker.pendingEncounterDrop = null;
          }
        }
      }
    }
  }
  stage.addEventListener("pointerup", endStagePointer);
  stage.addEventListener("pointercancel", endStagePointer);

  stage.addEventListener("wheel", function (e) {
    if (!state.entered) return;
    e.preventDefault();
    viewCam.targetDistM = clamp(viewCam.targetDistM + e.deltaY * 0.14, 36, 340);
  }, { passive: false });

  window.addEventListener("keydown", function (e) {
    if (document.activeElement && document.activeElement.tagName === "INPUT") return;
    state.keys[e.key.toLowerCase()] = true;
    if (e.key === "Escape") closeAllSheets();
  });
  window.addEventListener("keyup", function (e) {
    state.keys[e.key.toLowerCase()] = false;
  });

  // ---------------------------------------------------------------------------
  // 8. 60fps Overworld Frame Loop, dB Gain Math & 3D Avatar / Totem Renderer
  // ---------------------------------------------------------------------------
  var lastFrame = performance.now();
  var lastFootprintAt = 0;
  var nearestInReachDrop = null;

  // Israel's dB gain curve: L(d) = L_in + (L_out - L_in) * clamp((d - r0)/(R - r0), 0, 1)
  function evaluateDropGainDb(distM, innerM, outerM) {
    var R = Math.max(innerM + 2, outerM);
    if (distM > R + 2.5) return 0;
    if (distM <= innerM) return 1.0;
    var t = clamp((distM - innerM) / Math.max(1, R - innerM), 0, 1);
    var db = 0 + (-18.5 - 0) * t; // 0 dB at inner ring, -18.5 dB at outer ring
    var edgeFade = distM > R ? 1 - (distM - R) / 2.5 : 1.0;
    return Math.pow(10, db / 20) * edgeFade;
  }

  function frame(now) {
    var dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    var tSec = now * 0.001;
    var drops = state.region.drops;
    var fpActive = fpInstrument && fpInstrument.isActive();

    if (fpActive && document.body.classList.contains("is-fp")) {
      fpInstrument.update(now, dt, drops);
      window.requestAnimationFrame(frame);
      return;
    }

    // 1. Camera orbit inertia & smooth zoom/sheet framing
    if (pointers.size === 0) {
      viewCam.yaw = wrapAngle(viewCam.yaw + viewCam.vYaw);
      viewCam.vYaw *= 0.89;
    }
    if (!state.entered) {
      viewCam.yaw = wrapAngle(viewCam.yaw + 0.06 * dt);
    }
    viewCam.distM = lerp(viewCam.distM, viewCam.targetDistM, Math.min(1, dt * 6.5));
    viewCam.cyRatio = lerp(viewCam.cyRatio, viewCam.targetCyRatio, Math.min(1, dt * 6.0));
    compassNeedleEl.style.transform = "rotate(" + ((-viewCam.yaw * 180) / Math.PI).toFixed(1) + "deg)";

    // 2. Walker movement (Keyboard WASD, Tap-to-Walk target, or Live GPS)
    walker.isMoving = false;
    if (state.entered && !fpActive) {
      var kx = (state.keys.d || state.keys.arrowright ? 1 : 0) - (state.keys.a || state.keys.arrowleft ? 1 : 0);
      var ky = (state.keys.w || state.keys.arrowup ? 1 : 0) - (state.keys.s || state.keys.arrowdown ? 1 : 0);
      if (kx || ky) {
        walker.targetLat = null;
        walker.targetLon = null;
        walker.pendingEncounterDrop = null;
        var moveYaw = viewCam.yaw + Math.atan2(kx, ky);
        var stepM = 9.5 * dt;
        var next = offsetLatLon(walker.lat, walker.lon, Math.sin(moveYaw) * stepM, Math.cos(moveYaw) * stepM);
        walker.lat = next.lat;
        walker.lon = next.lon;
        walker.heading = moveYaw;
        walker.stridePhase += stepM * 1.4;
        walker.isMoving = true;
      } else if (walker.targetLat !== null && walker.targetLon !== null) {
        var dN = (walker.targetLat - walker.lat) * 111320;
        var dE = (walker.targetLon - walker.lon) * 111320 * Math.cos((walker.lat * Math.PI) / 180);
        var remM = Math.hypot(dE, dN);
        var stopAt = walker.pendingEncounterDrop ? Math.min(14, walker.pendingEncounterDrop.innerM * 0.85) : 0.8;

        if (remM > stopAt) {
          walker.heading = Math.atan2(dE, dN);
          var walkSpeed = clamp(remM * 0.85, 6.5, 18.0);
          var step = Math.min(remM - stopAt + 0.2, walkSpeed * dt);
          var moved = offsetLatLon(walker.lat, walker.lon, (dE / remM) * step, (dN / remM) * step);
          walker.lat = moved.lat;
          walker.lon = moved.lon;
          walker.stridePhase += step * 1.35;
          walker.isMoving = true;
          if (!plantSheet.hidden) syncPlantPreview();
        } else {
          var toOpen = walker.pendingEncounterDrop;
          walker.targetLat = null;
          walker.targetLon = null;
          walker.pendingEncounterDrop = null;
          if (toOpen && fpInstrument) {
            fpInstrument.enterObjectEncounter(toOpen, drops);
          }
        }
      }

      if (walker.isMoving && now - lastFootprintAt > 260) {
        lastFootprintAt = now;
        walker.footprints.unshift({ lat: walker.lat, lon: walker.lon, born: now });
        if (walker.footprints.length > 18) walker.footprints.length = 18;
      }
    }

    // 3. Evaluate all sound objects relative to Walker Avatar
    var cosLat = Math.cos((walker.lat * Math.PI) / 180);
    var dropMetrics = [];
    var stoneHush = 0;
    var stemOverlap = 0;
    nearestInReachDrop = null;
    var bestInReachDist = Infinity;

    for (var i = 0; i < drops.length; i++) {
      var d = drops[i];
      var eastM = (d.lon - walker.lon) * 111320 * cosLat;
      var northM = (d.lat - walker.lat) * 111320;
      var distM = Math.hypot(eastM, northM);
      var veiled = isDropVeiled(d, state.region);
      var gain = veiled ? 0 : evaluateDropGainDb(distM, d.innerM || 12, d.outerM || 46);

      if (d.stem === "stone" && gain > stoneHush) stoneHush = gain;
      if (d.kind === "stem" && gain > 0.36) stemOverlap += gain;

      var relBearing = wrapAngle(Math.atan2(eastM, northM) - viewCam.yaw);
      var pan = clamp(Math.sin(relBearing) * (1 - gain * 0.25), -0.9, 0.9);

      if (!veiled && distM <= Math.max(LISTENING_REACH_M, d.outerM * 0.88) && distM < bestInReachDist) {
        bestInReachDist = distM;
        nearestInReachDrop = d;
      }

      dropMetrics.push({
        ref: d,
        eastM: eastM,
        northM: northM,
        distM: distM,
        veiled: veiled,
        gain: gain,
        pan: pan
      });
    }

    var perfectGlow = clamp((stemOverlap - 1.05) / 1.1, 0, 1);

    if (!fpActive) {
      sound.updateSpatial(dropMetrics, stoneHush, state.atmoMode === "rain", state.atmoMode === "dusk");
    }

    // Update Proximity Banner above Mobile Dock
    if (perfectGlow > 0.45 && nearestInReachDrop) {
      proxBanner.className = "proximity-banner is-perfect";
      proxEyebrow.textContent = "\u2726 THE PERFECT SPOT · STEREO ALIGNMENT";
      proxTitle.textContent = nearestInReachDrop.title + " (" + Math.round(bestInReachDist * 3.28084) + " ft)";
      proxActionBtn.hidden = false;
      proxActionBtn.textContent = "Sculpt";
    } else if (nearestInReachDrop) {
      proxBanner.className = "proximity-banner is-in-range";
      proxEyebrow.textContent = "IN YOUR RING · " + Math.round(bestInReachDist * 3.28084) + " FT";
      proxTitle.textContent = nearestInReachDrop.title + " · Tap to interact & bend music";
      proxActionBtn.hidden = false;
      proxActionBtn.textContent = nearestInReachDrop.kind === "show" ? "Check In" : "Sculpt";
    } else {
      proxBanner.className = "proximity-banner";
      proxEyebrow.textContent = "LISTENING RING · " + Math.round(LISTENING_REACH_M * 3.28084) + " FT";
      proxTitle.textContent = "Tap ground to walk · tap any relic to approach";
      proxActionBtn.hidden = true;
    }

    // 4. Render 3D Tilted Overworld WebGL Shader
    state.atmoCurrent = lerp(state.atmoCurrent, state.atmoNum, Math.min(1, dt * 4.5));
    var tileZoom = viewCam.distM > 180 ? 16.5 : 17.55;
    var sq = earth.renderSquare(walker.lat, walker.lon, tileZoom);
    var spanM = sq.sizePx * metersPerPixel(walker.lat, tileZoom);
    var camP = getCameraParams();

    if (overworldGl) {
      overworldGl.render(sq, {
        vw: state.vw,
        vh: state.vh,
        focal: camP.focal,
        cy0: camP.cy0,
        camDist: camP.distM,
        pitch: camP.pitch,
        yaw: camP.yaw,
        spanM: spanM,
        time: tSec,
        atmo: state.atmoCurrent,
        dreamMix: state.dreamMix,
        perfectGlow: perfectGlow,
        drops: dropMetrics
      });
    }

    // 5. Render 2D Vector 3D Totems, Concentric Ground Rings & Walker Avatar
    drawOverworldEntities(tSec, now, camP, dropMetrics, perfectGlow);

    if (fpActive) {
      fpInstrument.update(now, dt, drops);
    }

    window.requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------------------
  // 9. 3D Perspective Ground Rings, Sculptural Sound Relics & Lantern Walker
  // ---------------------------------------------------------------------------
  function drawGroundCircle3D(ctx, camP, eastM, northM, radiusM, segments) {
    var steps = segments || 44;
    var started = false;
    ctx.beginPath();
    for (var i = 0; i <= steps; i++) {
      var a = (i / steps) * Math.PI * 2;
      var pt = project3D(camP, eastM + Math.cos(a) * radiusM, northM + Math.sin(a) * radiusM, 0);
      if (!pt) continue;
      if (!started) {
        ctx.moveTo(pt.sx, pt.sy);
        started = true;
      } else {
        ctx.lineTo(pt.sx, pt.sy);
      }
    }
    if (started) ctx.stroke();
  }

  function drawOverworldEntities(tSec, now, camP, dropMetrics, perfectGlow) {
    var ctx = uiCtx;
    var vw = state.vw;
    var vh = state.vh;
    var isZine = state.atmoMode === "herbarium";

    ctx.save();
    ctx.scale(state.dpr, state.dpr);
    ctx.clearRect(0, 0, vw, vh);
    state.projectedHitBoxes = [];

    // A. Breadcrumb constellation thread connecting unlocked soundscape stems
    ctx.save();
    ctx.strokeStyle = isZine ? "rgba(35, 107, 89, 0.24)" : "rgba(239, 233, 220, 0.14)";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    var threadStarted = false;
    for (var ti = 0; ti < dropMetrics.length; ti++) {
      if (dropMetrics[ti].veiled) continue;
      var tp = project3D(camP, dropMetrics[ti].eastM, dropMetrics[ti].northM, 0.2);
      if (!tp) continue;
      if (!threadStarted) {
        ctx.moveTo(tp.sx, tp.sy);
        threadStarted = true;
      } else {
        ctx.lineTo(tp.sx, tp.sy);
      }
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // B. glowing walker footprints on real ground
    var cosLat = Math.cos((walker.lat * Math.PI) / 180);
    for (var fi = 0; fi < walker.footprints.length; fi++) {
      var fpPt = walker.footprints[fi];
      var age = (now - fpPt.born) / 5500;
      if (age >= 1) continue;
      var fEast = (fpPt.lon - walker.lon) * 111320 * cosLat;
      var fNorth = (fpPt.lat - walker.lat) * 111320;
      var sp = project3D(camP, fEast, fNorth, 0.05);
      if (!sp) continue;
      ctx.fillStyle = "rgba(235, 182, 91, " + ((1 - age) * 0.45).toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(sp.sx, sp.sy, clamp(2.4 * sp.scale * 0.18, 1.4, 3.8), 0, Math.PI * 2);
      ctx.fill();
    }

    // C. Tap-to-walk destination ripple beacon
    if (walker.targetLat !== null && walker.targetLon !== null && !state.gpsLive) {
      var tEast = (walker.targetLon - walker.lon) * 111320 * cosLat;
      var tNorth = (walker.targetLat - walker.lat) * 111320;
      var destP = project3D(camP, tEast, tNorth, 0);
      if (destP) {
        ctx.strokeStyle = "rgba(100, 203, 176, 0.72)";
        ctx.lineWidth = 1.4;
        drawGroundCircle3D(ctx, camP, tEast, tNorth, 2.2 + ((tSec * 3.5) % 2.4), 24);
      }
    }

    // D. Curator Live Radius Ring Preview when #plant-sheet is open!
    if (state.plantPreview) {
      ctx.save();
      ctx.strokeStyle = "rgba(235, 182, 91, 0.85)";
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 5]);
      drawGroundCircle3D(ctx, camP, 0, 0, state.plantPreview.outerM, 56);
      ctx.setLineDash([]);
      ctx.strokeStyle = "rgba(100, 203, 176, 0.95)";
      ctx.lineWidth = 2.0;
      drawGroundCircle3D(ctx, camP, 0, 0, state.plantPreview.innerM, 44);
      ctx.restore();
    }

    // E. Walker's Own 3D Listening Action Ring & Perfect-Spot Convergence Mandala
    ctx.save();
    var ringPulse = LISTENING_REACH_M + Math.sin(tSec * 2.1) * 0.8;
    ctx.strokeStyle = nearestInReachDrop
      ? "rgba(235, 182, 91, 0.62)"
      : isZine
        ? "rgba(35, 107, 89, 0.45)"
        : "rgba(100, 203, 176, 0.44)";
    ctx.lineWidth = 1.5;
    drawGroundCircle3D(ctx, camP, 0, 0, ringPulse, 56);

    if (perfectGlow > 0.15) {
      ctx.strokeStyle = "rgba(100, 203, 176, " + (perfectGlow * 0.65).toFixed(3) + ")";
      ctx.lineWidth = 1.4;
      drawGroundCircle3D(ctx, camP, 0, 0, 7.5 + Math.sin(tSec * 3) * 1.2, 36);
    }
    ctx.restore();

    // F. Sort all 3D Sound Relics + Walker Avatar back-to-front by camera depth (zCam)
    var drawList = [{ isAvatar: true, zCam: camP.distM }];
    for (var i = 0; i < dropMetrics.length; i++) {
      var dm = dropMetrics[i];
      var baseP = project3D(camP, dm.eastM, dm.northM, 0);
      if (!baseP || baseP.sx < -120 || baseP.sx > vw + 120 || baseP.sy < -80 || baseP.sy > vh + 120) continue;
      drawList.push({ isAvatar: false, metric: dm, baseP: baseP, zCam: baseP.zCam });
    }
    drawList.sort(function (a, b) { return b.zCam - a.zCam; });

    for (var k = 0; k < drawList.length; k++) {
      var item = drawList[k];
      if (item.isAvatar) {
        drawWalkerAvatar(ctx, camP, tSec, isZine);
      } else {
        draw3DSoundRelic(ctx, camP, item.metric, item.baseP, tSec, isZine);
      }
    }

    ctx.restore();
  }

  function drawWalkerAvatar(ctx, camP, tSec, isZine) {
    var feet = project3D(camP, 0, 0, 0);
    if (!feet) return;
    var bob = walker.isMoving ? Math.abs(Math.sin(walker.stridePhase)) * 3.5 : Math.sin(tSec * 2.0) * 1.2;
    var s = clamp(camP.focal / Math.max(32, camP.distM) * 0.085, 0.55, 1.45);
    var x = feet.sx;
    var y = feet.sy - bob;

    ctx.save();

    // Directional listening cone on ground facing walker.heading
    var relHead = walker.heading - camP.yaw;
    var coneTip = project3D(camP, Math.sin(walker.heading) * 10, Math.cos(walker.heading) * 10, 0.1);
    if (coneTip) {
      var cGrd = ctx.createRadialGradient(x, feet.sy, 2, x, feet.sy, 42 * s);
      cGrd.addColorStop(0, "rgba(235, 182, 91, 0.34)");
      cGrd.addColorStop(1, "rgba(235, 182, 91, 0)");
      ctx.fillStyle = cGrd;
      ctx.beginPath();
      ctx.arc(x, feet.sy, 40 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ground shadow ellipse
    ctx.fillStyle = "rgba(3, 7, 10, 0.55)";
    ctx.beginPath();
    ctx.ellipse(x, feet.sy + 2, 11 * s, 4.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Enigmatic gender-neutral hooded field-cloak silhouette
    var h = 34 * s;
    var w = 12 * s;
    ctx.fillStyle = isZine ? "#192227" : "#0d161b";
    ctx.strokeStyle = "#ebb65b";
    ctx.lineWidth = 1.25;

    ctx.beginPath();
    ctx.moveTo(x, y - h); // Hood peak
    ctx.quadraticCurveTo(x + w * 0.75, y - h * 0.72, x + w, y - 3 * s);
    ctx.quadraticCurveTo(x, y + 2 * s, x - w, y - 3 * s);
    ctx.quadraticCurveTo(x - w * 0.75, y - h * 0.72, x, y - h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing amber field lantern suspended slightly toward facing side
    var lx = x + Math.sin(relHead) * 11 * s + (Math.sin(relHead) >= 0 ? 4 * s : -4 * s);
    var ly = y - h * 0.44 + Math.sin(tSec * 3.2) * 1.2;
    var lGlow = ctx.createRadialGradient(lx, ly, 1, lx, ly, 16 * s);
    lGlow.addColorStop(0, "rgba(255, 245, 210, 0.95)");
    lGlow.addColorStop(0.35, "rgba(235, 182, 91, 0.55)");
    lGlow.addColorStop(1, "rgba(235, 182, 91, 0)");
    ctx.fillStyle = lGlow;
    ctx.beginPath();
    ctx.arc(lx, ly, 16 * s, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fff4d2";
    ctx.beginPath();
    ctx.arc(lx, ly, 2.5 * s, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function draw3DSoundRelic(ctx, camP, dm, baseP, tSec, isZine) {
    var d = dm.ref;
    var col = d.hue || [235, 182, 91];
    var rgb = isZine ? "35, 107, 89" : col[0] + ", " + col[1] + ", " + col[2];
    var inReach = !dm.veiled && dm.distM <= Math.max(LISTENING_REACH_M, d.outerM * 0.88);
    var topMeters = dm.veiled ? 3.2 : (d.kind === "easter-egg" ? 5.5 : 8.8) + Math.sin(tSec * 1.9 + dm.eastM) * 0.65;
    var topP = project3D(camP, dm.eastM, dm.northM, topMeters) || { sx: baseP.sx, sy: baseP.sy - 28 };

    ctx.save();

    // 1. 3D Perspective Outer Ring (L_out) & Inner Full-Mix Ring (L_in)
    if (!dm.veiled) {
      ctx.strokeStyle = "rgba(" + rgb + ", " + (0.16 + dm.gain * 0.25 + (inReach ? 0.14 : 0)).toFixed(3) + ")";
      ctx.lineWidth = 1.05;
      ctx.setLineDash([3, 6]);
      drawGroundCircle3D(ctx, camP, dm.eastM, dm.northM, d.outerM, 44);

      ctx.setLineDash([]);
      ctx.strokeStyle = "rgba(" + rgb + ", " + (0.34 + dm.gain * 0.46).toFixed(3) + ")";
      ctx.lineWidth = inReach ? 1.6 : 1.15;
      drawGroundCircle3D(ctx, camP, dm.eastM, dm.northM, d.innerM, 32);
    } else {
      // Faint cryptic tremor ring for veiled Easter Egg Stone
      ctx.strokeStyle = "rgba(232, 126, 88, 0.24)";
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 5]);
      drawGroundCircle3D(ctx, camP, dm.eastM, dm.northM, 8 + Math.sin(tSec * 2.5) * 1.5, 24);
      ctx.setLineDash([]);
    }

    var sx = baseP.sx;
    var sy = baseP.sy;
    var ty = topP.sy;
    var hPx = Math.max(16, sy - ty);
    var rIcon = clamp(hPx * 0.28, 7, 19);

    // 2. Vertical Luminous Plume & Pedestal Stem
    if (!dm.veiled) {
      var beam = ctx.createLinearGradient(sx, sy, sx, ty - rIcon);
      beam.addColorStop(0, "rgba(" + rgb + ", " + (0.48 + dm.gain * 0.4).toFixed(3) + ")");
      beam.addColorStop(1, "rgba(" + rgb + ", 0)");
      ctx.strokeStyle = beam;
      ctx.lineWidth = clamp(rIcon * 0.45, 2, 7);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx, ty);
      ctx.stroke();
    }

    // 3. Floating Sculptural Totem Crown
    var crownY = ty;
    if (dm.veiled) {
      ctx.fillStyle = "rgba(232, 126, 88, 0.28)";
      ctx.strokeStyle = "rgba(232, 126, 88, 0.65)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(sx, crownY, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = "500 9px 'DM Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(239, 233, 220, 0.65)";
      ctx.fillText("?", sx, crownY + 3);
    } else {
      // Glowing radial aura when inside Walker's Listening Ring
      if (inReach) {
        var halo = ctx.createRadialGradient(sx, crownY, 2, sx, crownY, rIcon * 2.3);
        halo.addColorStop(0, "rgba(255, 246, 218, 0.65)");
        halo.addColorStop(0.45, "rgba(" + rgb + ", 0.34)");
        halo.addColorStop(1, "rgba(" + rgb + ", 0)");
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(sx, crownY, rIcon * 2.3, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = "rgba(8, 14, 18, 0.85)";
      ctx.strokeStyle = inReach ? "#fff2cf" : "rgba(" + rgb + ", 0.92)";
      ctx.lineWidth = inReach ? 1.8 : 1.3;

      if (d.kind === "easter-egg") {
        // Inscribed Monolith Stone
        ctx.beginPath();
        ctx.moveTo(sx, crownY - rIcon * 1.15);
        ctx.lineTo(sx + rIcon * 0.85, crownY - rIcon * 0.2);
        ctx.lineTo(sx + rIcon * 0.68, crownY + rIcon);
        ctx.lineTo(sx - rIcon * 0.68, crownY + rIcon);
        ctx.lineTo(sx - rIcon * 0.85, crownY - rIcon * 0.2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (d.kind === "show") {
        // Rotating Secret-Show Beacon Square
        ctx.save();
        ctx.translate(sx, crownY);
        ctx.rotate(tSec * 0.9);
        ctx.fillRect(-rIcon * 0.8, -rIcon * 0.8, rIcon * 1.6, rIcon * 1.6);
        ctx.strokeRect(-rIcon * 0.8, -rIcon * 0.8, rIcon * 1.6, rIcon * 1.6);
        ctx.restore();
      } else if (d.stem === "violin") {
        // Bowed-String Resonant Diamond
        ctx.beginPath();
        ctx.moveTo(sx, crownY - rIcon * 1.2);
        ctx.lineTo(sx + rIcon * 0.9, crownY);
        ctx.lineTo(sx, crownY + rIcon * 1.2);
        ctx.lineTo(sx - rIcon * 0.9, crownY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        // Cymatic Vessel Sphere + Orbiting Ring
        ctx.beginPath();
        ctx.arc(sx, crownY, rIcon * 0.88, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(sx, crownY, rIcon * 1.35, rIcon * 0.5, Math.sin(tSec + dm.eastM) * 0.4, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Inner jewel core
      ctx.fillStyle = d.attuned ? "#ebb65b" : "rgba(" + rgb + ", 0.98)";
      ctx.beginPath();
      ctx.arc(sx, crownY, rIcon * 0.32, 0, Math.PI * 2);
      ctx.fill();

      // Label chip above totem crown
      if (camP.distM < 250) {
        var ft = Math.round(dm.distM * 3.28084);
        var tag = d.attuned ? "\u2713 " + d.label : inReach ? "\u2726 " + d.label : d.label + " · " + ft + "ft";
        ctx.font = (inReach ? "500 10px" : "400 9.2px") + " 'DM Mono', monospace";
        ctx.textAlign = "center";
        var tw = ctx.measureText(tag).width + 12;
        var lx = clamp(sx, tw * 0.5 + 8, state.vw - tw * 0.5 - 8);
        var ly = crownY - rIcon * 1.35 - 10;

        ctx.fillStyle = inReach ? "rgba(10, 18, 22, 0.88)" : "rgba(7, 12, 16, 0.68)";
        ctx.strokeStyle = inReach ? "rgba(235, 182, 91, 0.72)" : "rgba(239, 233, 220, 0.18)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(lx - tw * 0.5, ly - 10, tw, 16, 8);
        else ctx.rect(lx - tw * 0.5, ly - 10, tw, 16);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = inReach ? "#f8e4b8" : "rgba(239, 233, 220, 0.82)";
        ctx.fillText(tag.toUpperCase(), lx, ly + 1);
      }
    }

    // Register generous touch hit-box for mobile thumb tapping
    var pad = Math.max(24, rIcon * 1.7);
    state.projectedHitBoxes.push({
      drop: d,
      x0: sx - pad,
      x1: sx + pad,
      y0: crownY - pad - 16,
      y1: sy + 14
    });

    ctx.restore();
  }

  updateSatchelBadge();
  window.requestAnimationFrame(frame);
})();
