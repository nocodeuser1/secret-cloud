/* ==========================================================================
   The Secret Cloud — Living Earth Journey (experience.js)
   Real-time WebGL Earth-image reimaginer, slippy satellite tile compositor,
   fluid world-anchored spore currents, and Web Audio spatial soundscape.
   Zero external libraries.
   ========================================================================== */
(function () {
  "use strict";

  var TILE_SIZE = 256;
  var Z_REF = 18;
  var MIN_ZOOM = 13.4;
  var MAX_ZOOM = 18.75;
  var TILE_URL = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

  // Mineral Wells Park, Guthrie, Oklahoma (35.8690 N, 97.4269 W)
  var GUTHRIE_ORIGIN = { lat: 35.86898, lon: -97.42686, name: "Mineral Wells Park, Guthrie" };

  // Five narrative chapters & overlapping acoustic drops placed across the park
  function buildChaptersFor(origin, isCustom) {
    var oLat = origin.lat;
    var oLon = origin.lon;
    var placeLabel = isCustom ? "Your Living Ground" : "Mineral Wells Park, Guthrie";
    return [
      {
        numeral: "I",
        eyebrow: "I · THE TRAILHEAD",
        title: isCustom ? "Threshold on Your Ground" : placeLabel,
        line: "Gravel and dry leaves by the post. Off through the trees, one low chord keeps opening and fading with every step.",
        lat: oLat + 0.00088,
        lon: oLon + 0.00052,
        zoom: 17.65,
        outerM: 56,
        innerM: 14,
        stem: "breeze",
        label: "Trailhead Post",
        hue: [235, 182, 91]
      },
      {
        numeral: "II",
        eyebrow: "II · THE CREEK BEND",
        title: isCustom ? "Water & Low Pad" : "Cottonwood Creek Bend",
        line: "Two steps off the path and the granular pad swells warmer. Water and shade pull the earth colours awake beneath the mist.",
        lat: oLat + 0.00032,
        lon: oLon - 0.00048,
        zoom: 18.05,
        outerM: 68,
        innerM: 18,
        stem: "pad",
        label: "Creek Pad",
        hue: [102, 205, 178]
      },
      {
        numeral: "III",
        eyebrow: "III · UNDER THE CANOPY",
        title: isCustom ? "Canopy Harmonics" : "Under the Hackberry",
        line: "Long grass damp in the shade. A wordless voice weaves in from the left, drifting out of the living tree crowns.",
        lat: oLat - 0.00012,
        lon: oLon - 0.00018,
        zoom: 18.25,
        outerM: 64,
        innerM: 16,
        stem: "voice",
        label: "Hackberry Voice",
        hue: [130, 218, 185]
      },
      {
        numeral: "IV",
        eyebrow: "IV · THE PERFECT SPOT",
        title: "Where the Mix Lines Up",
        line: "One more step up the rise and a bowed string enters clean on the right, pad in the middle, voice wide on the left. You are standing inside a song.",
        lat: oLat - 0.00042,
        lon: oLon + 0.00028,
        zoom: 18.32,
        outerM: 62,
        innerM: 17,
        stem: "violin",
        label: "Violin at the Rock",
        hue: [242, 192, 102]
      },
      {
        numeral: "V",
        eyebrow: "V · TIGHT RADIUS",
        title: "The Stone on the Rise",
        line: "Warm grey stone in the sun. Step beside it and the wide music hushes back so an intimate quiet resonance can speak close.",
        lat: oLat - 0.00084,
        lon: oLon + 0.00066,
        zoom: 18.52,
        outerM: 28,
        innerM: 7,
        stem: "stone",
        label: "The Stone",
        hue: [232, 132, 92]
      }
    ];
  }

  // ---------------------------------------------------------------------------
  // 1. Web Mercator Geography Math
  // ---------------------------------------------------------------------------
  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function latLonToWorld(lat, lon, zoom) {
    var scale = TILE_SIZE * Math.pow(2, zoom);
    var x = ((lon + 180) / 360) * scale;
    var phi = (clamp(lat, -85.0511, 85.0511) * Math.PI) / 180;
    var y = ((1 - Math.log(Math.tan(phi) + 1 / Math.cos(phi)) / Math.PI) * 0.5) * scale;
    return { x: x, y: y };
  }

  function worldToLatLon(wx, wy, zoom) {
    var scale = TILE_SIZE * Math.pow(2, zoom);
    var lon = (wx / scale) * 360 - 180;
    var n = Math.PI - (2 * Math.PI * wy) / scale;
    var lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
    return { lat: lat, lon: lon };
  }

  function metersPerPixel(lat, zoom) {
    return (156543.03392 * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, zoom);
  }

  function distanceMeters(lat1, lon1, lat2, lon2) {
    var R = 6371000;
    var dLat = ((lat2 - lat1) * Math.PI) / 180;
    var dLon = ((lon2 - lon1) * Math.PI) / 180;
    var a =
      Math.sin(dLat * 0.5) * Math.sin(dLat * 0.5) +
      Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon * 0.5) * Math.sin(dLon * 0.5);
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  // ---------------------------------------------------------------------------
  // 2. Live Slippy-Map Satellite Earth Compositor (CORS-clean for WebGL)
  // ---------------------------------------------------------------------------
  function createEarthCompositor() {
    var canvas = document.createElement("canvas");
    var ctx = canvas.getContext("2d", { alpha: false });
    var sqCanvas = document.createElement("canvas");
    sqCanvas.width = 512;
    sqCanvas.height = 512;
    var sqCtx = sqCanvas.getContext("2d", { alpha: false });
    var cache = new Map();
    var maxEntries = 160;
    var width = 640;
    var height = 480;
    var tileGen = 1;
    var sqState = { lat: -999, lon: -999, zoom: -1, gen: -1, seq: 0 };

    function resize(vw, vh) {
      // Cap internal satellite raster to ~1280px max edge for sub-millisecond GPU upload
      var maxDim = 1280;
      var scale = Math.min(1, maxDim / Math.max(vw, vh, 1));
      width = Math.max(320, Math.round(vw * scale));
      height = Math.max(240, Math.round(vh * scale));
      canvas.width = width;
      canvas.height = height;
    }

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
      entry = {
        key: key,
        img: img,
        loaded: false,
        failed: false,
        loadedAt: 0,
        lastUsed: performance.now()
      };
      img.onload = function () {
        entry.loaded = true;
        entry.loadedAt = performance.now();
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

    function drawParentFallbackOn(targetCtx, z, tx, ty, dx, dy, dw, dh) {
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
          var sx = (tx - ptx * div) * subSize;
          var sy = (ty - pty * div) * subSize;
          targetCtx.drawImage(pEntry.img, sx, sy, subSize, subSize, dx, dy, dw + 0.6, dh + 0.6);
          return true;
        } else if (step === 2) {
          getTile(pz, ptx, pty);
        }
      }
      return false;
    }

    function render(lat, lon, zoom, now) {
      var grd = ctx.createLinearGradient(0, 0, width, height);
      grd.addColorStop(0, "#1d2b24");
      grd.addColorStop(0.5, "#263529");
      grd.addColorStop(1, "#1b2522");
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, width, height);

      var tileZ = clamp(Math.floor(zoom + 0.32), 13, 19);
      var zoomScale = Math.pow(2, zoom - tileZ);
      var viewScaleX = width / Math.max(1, window.innerWidth);
      var viewScaleY = height / Math.max(1, window.innerHeight);
      var effScaleX = zoomScale * viewScaleX;
      var effScaleY = zoomScale * viewScaleY;

      var centerWorld = latLonToWorld(lat, lon, tileZ);
      var halfTilesX = (width * 0.5) / (TILE_SIZE * effScaleX) + 1;
      var halfTilesY = (height * 0.5) / (TILE_SIZE * effScaleY) + 1;

      var centerTx = centerWorld.x / TILE_SIZE;
      var centerTy = centerWorld.y / TILE_SIZE;
      var minTx = Math.floor(centerTx - halfTilesX);
      var maxTx = Math.ceil(centerTx + halfTilesX);
      var minTy = Math.floor(centerTy - halfTilesY);
      var maxTy = Math.ceil(centerTy + halfTilesY);

      var drawW = TILE_SIZE * effScaleX;
      var drawH = TILE_SIZE * effScaleY;

      ctx.imageSmoothingEnabled = true;

      for (var ty = minTy; ty <= maxTy; ty++) {
        for (var tx = minTx; tx <= maxTx; tx++) {
          var dx = width * 0.5 + (tx * TILE_SIZE - centerWorld.x) * effScaleX;
          var dy = height * 0.5 + (ty * TILE_SIZE - centerWorld.y) * effScaleY;
          var tile = getTile(tileZ, tx, ty);
          if (!tile) continue;

          if (tile.loaded) {
            var age = now - tile.loadedAt;
            if (age < 420) {
              drawParentFallbackOn(ctx, tileZ, tx, ty, dx, dy, drawW, drawH);
              ctx.save();
              ctx.globalAlpha = clamp(age / 420, 0, 1);
              ctx.drawImage(tile.img, dx, dy, drawW + 0.6, drawH + 0.6);
              ctx.restore();
            } else {
              ctx.drawImage(tile.img, dx, dy, drawW + 0.6, drawH + 0.6);
            }
          } else {
            drawParentFallbackOn(ctx, tileZ, tx, ty, dx, dy, drawW, drawH);
          }
        }
      }
      return canvas;
    }

    // Fast 512x512 360-symmetric Earth patch for First-Person 3D terrain & Astrolabe dish
    function renderSquare(lat, lon, zoom) {
      var S = 512;
      if (
        Math.abs(lat - sqState.lat) < 0.0000032 &&
        Math.abs(lon - sqState.lon) < 0.0000032 &&
        Math.abs(zoom - sqState.zoom) < 0.01 &&
        tileGen === sqState.gen
      ) {
        return { canvas: sqCanvas, sizePx: S, seq: sqState.seq };
      }

      sqState.lat = lat;
      sqState.lon = lon;
      sqState.zoom = zoom;
      sqState.gen = tileGen;
      sqState.seq++;

      sqCtx.fillStyle = "#1d2b24";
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
            drawParentFallbackOn(sqCtx, tileZ, tx, ty, dx, dy, drawS, drawS);
          }
        }
      }
      return { canvas: sqCanvas, sizePx: S, seq: sqState.seq };
    }

    return { canvas: canvas, resize: resize, render: render, renderSquare: renderSquare };
  }

  // ---------------------------------------------------------------------------
  // 3. WebGL Real-Time Earth-Image Alchemy Shader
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
    "uniform vec2 u_texStep;",
    "uniform vec2 u_relCam;",
    "uniform float u_z18Scale;",
    "uniform float u_time;",
    "uniform float u_realm;",
    "uniform float u_dreamMix;",
    "uniform float u_cloudVeil;",
    "uniform vec2 u_cursor;",
    "uniform vec4 u_drops[8];",
    "uniform vec4 u_ripples[4];",

    "float hash(vec2 p) {",
    "  p = fract(p * vec2(123.34, 456.21));",
    "  p += dot(p, p + 45.32);",
    "  return fract(p.x * p.y);",
    "}",

    "float noise(vec2 p) {",
    "  vec2 i = floor(p);",
    "  vec2 f = fract(p);",
    "  vec2 u = f * f * (3.0 - 2.0 * f);",
    "  float a = hash(i);",
    "  float b = hash(i + vec2(1.0, 0.0));",
    "  float c = hash(i + vec2(0.0, 1.0));",
    "  float d = hash(i + vec2(1.0, 1.0));",
    "  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);",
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
    "  // World-locked coordinate in Z18 pixels relative to origin anchor",
    "  vec2 world = u_relCam + (v_uv - 0.5) * u_res * u_z18Scale;",

    "  // Organic curl-like flow locked to real Earth terrain",
    "  vec2 wSlow = world * 0.0026;",
    "  float n1 = fbm(wSlow + vec2(u_time * 0.028, -u_time * 0.019));",
    "  float n2 = fbm(wSlow * 1.7 + vec2(-u_time * 0.022, u_time * 0.031) + vec2(5.2, 1.3));",
    "  vec2 flow = vec2(n1 - 0.5, n2 - 0.5);",

    "  // Acoustic drop fields & phase waves",
    "  float fieldGlow = 0.0;",
    "  float waveSum = 0.0;",
    "  float harmonicOverlap = 0.0;",
    "  for (int i = 0; i < 8; i++) {",
    "    vec4 dr = u_drops[i];",
    "    if (dr.z > 1.0) {",
    "      float d = length(px - dr.xy);",
    "      float prox = 1.0 - smoothstep(0.0, dr.z * 1.18, d);",
    "      float inner = 1.0 - smoothstep(0.0, dr.z * 0.34, d);",
    "      float energy = 0.32 + 0.68 * dr.w;",
    "      fieldGlow += prox * prox * energy;",
    "      harmonicOverlap += prox * energy;",
    "      waveSum += sin(d * 0.095 - u_time * 2.4) * prox * (0.35 + 0.65 * inner) * energy;",
    "    }",
    "  }",
    "  fieldGlow = clamp(fieldGlow, 0.0, 1.45);",
    "  float perfectAurora = smoothstep(1.05, 2.1, harmonicOverlap);",

    "  // Interactive cursor & footstep water-ripples",
    "  float ripWave = 0.0;",
    "  for (int j = 0; j < 4; j++) {",
    "    vec4 rp = u_ripples[j];",
    "    if (rp.w > 0.005) {",
    "      float rd = length(px - rp.xy);",
    "      float band = exp(-abs(rd - rp.z) * 0.055);",
    "      ripWave += sin((rd - rp.z) * 0.16) * band * rp.w;",
    "    }",
    "  }",
    "  float curDist = length(px - u_cursor);",
    "  float curAura = exp(-curDist * 0.0055) * 0.45;",

    "  // Fluid refraction of the satellite imagery",
    "  vec2 warpUv = v_uv + (flow * 3.2 + vec2(waveSum, -waveSum) * 2.4 + ripWave * 5.0) * u_texStep * u_dreamMix;",
    "  warpUv = clamp(warpUv, vec2(0.001), vec2(0.999));",

    "  vec3 satRaw = texture2D(u_earth, v_uv).rgb;",
    "  vec3 c0 = texture2D(u_earth, warpUv).rgb;",
    "  vec3 cN = texture2D(u_earth, clamp(warpUv + vec2(0.0, -1.6) * u_texStep, 0.001, 0.999)).rgb;",
    "  vec3 cS = texture2D(u_earth, clamp(warpUv + vec2(0.0,  1.6) * u_texStep, 0.001, 0.999)).rgb;",
    "  vec3 cE = texture2D(u_earth, clamp(warpUv + vec2( 1.6, 0.0) * u_texStep, 0.001, 0.999)).rgb;",
    "  vec3 cW = texture2D(u_earth, clamp(warpUv + vec2(-1.6, 0.0) * u_texStep, 0.001, 0.999)).rgb;",

    "  // Watercolor brushed Earth sample + real-time Sobel topographic edges",
    "  vec3 satBrush = (c0 * 2.0 + cN + cS + cE + cW) / 6.0;",
    "  float lN = luma(cN), lS = luma(cS), lE = luma(cE), lW = luma(cW);",
    "  float edge = clamp(length(vec2(lE - lW, lS - lN)) * 3.8, 0.0, 1.0);",
    "  float fineContour = smoothstep(0.11, 0.42, edge);",

    "  // Semantic Earth classification from real satellite pixels",
    "  float lum = luma(satBrush);",
    "  float greenDom = satBrush.g - max(satBrush.r * 0.93, satBrush.b * 0.9);",
    "  float foliage = smoothstep(-0.012, 0.075, greenDom) * (1.0 - smoothstep(0.58, 0.86, lum));",
    "  float deepShadow = 1.0 - smoothstep(0.05, 0.27, lum);",
    "  float sunPath = smoothstep(0.36, 0.76, lum) * (1.0 - foliage * 0.65);",

    "  // ---- REALM 0: Twilight Veil (Indigo obsidian, seafoam-jade canopy, lantern amber) ----",
    "  vec3 twBase = mix(vec3(0.035, 0.062, 0.082), vec3(0.11, 0.17, 0.20), smoothstep(0.05, 0.65, lum));",
    "  vec3 twCanopy = mix(vec3(0.08, 0.24, 0.22), vec3(0.32, 0.72, 0.62), clamp(n1 * 0.7 + lum * 0.8, 0.0, 1.0));",
    "  vec3 twWarm = vec3(0.92, 0.71, 0.36);",
    "  vec3 r0 = mix(twBase, twCanopy, foliage * (0.62 + 0.38 * clamp(fieldGlow + curAura, 0.0, 1.0)));",
    "  r0 = mix(r0, vec3(0.19, 0.24, 0.26), sunPath * 0.48);",
    "  // Sound fields awaken the real Earth pigment & warm lantern light",
    "  float wake = clamp(fieldGlow * 0.75 + curAura + abs(ripWave) * 1.4, 0.0, 1.0);",
    "  r0 = mix(r0, satBrush * vec3(1.06, 1.08, 0.98) + twWarm * 0.14, wake * 0.48);",
    "  r0 += fineContour * mix(vec3(0.18, 0.34, 0.36), twWarm, clamp(wake + sunPath * 0.4, 0.0, 1.0)) * 0.42;",
    "  r0 += max(0.0, waveSum) * mix(vec3(0.35, 0.78, 0.68), twWarm, 0.55) * 0.19;",

    "  // ---- REALM 1: Oil & Etch (Mineral carbon photogravure + iridescent oil-slick refraction) ----",
    "  float etchTone = smoothstep(0.08, 0.78, lum);",
    "  vec3 r1 = mix(vec3(0.035, 0.038, 0.045), vec3(0.24, 0.23, 0.21), etchTone);",
    "  float phase = n1 * 3.4 + lum * 2.6 + waveSum * 1.5 - u_time * 0.18;",
    "  vec3 slick = 0.5 + 0.5 * cos(phase + vec3(0.0, 1.9, 3.7));",
    "  // Remap slick away from violet toward vermilion, gold, and glacial cyan",
    "  vec3 artSlick = mix(vec3(0.90, 0.34, 0.19), vec3(0.92, 0.78, 0.32), slick.r);",
    "  artSlick = mix(artSlick, vec3(0.32, 0.83, 0.88), slick.b * 0.65);",
    "  r1 = mix(r1, artSlick * (0.45 + 0.65 * etchTone), clamp(foliage * 0.55 + wake * 0.65, 0.0, 0.92));",
    "  r1 += fineContour * mix(vec3(0.75, 0.72, 0.65), artSlick, 0.6) * 0.58;",

    "  // ---- REALM 2: Pressed Herbarium (Sunlit vellum paper, woodblock sage & Prussian ink, sienna contours) ----",
    "  vec3 vellum = mix(vec3(0.84, 0.79, 0.69), vec3(0.95, 0.92, 0.85), smoothstep(0.15, 0.75, lum));",
    "  vec3 woodPine = mix(vec3(0.12, 0.29, 0.34), vec3(0.27, 0.50, 0.39), n2);",
    "  vec3 r2 = mix(vellum, woodPine, foliage * 0.78);",
    "  r2 = mix(r2, vec3(0.14, 0.26, 0.34), deepShadow * 0.42);",
    "  r2 = mix(r2, satBrush * 1.05, wake * 0.32);",
    "  r2 = mix(r2, vec3(0.70, 0.29, 0.15), fineContour * 0.46);",
    "  r2 -= max(0.0, waveSum) * vec3(0.05, 0.14, 0.12) * 0.25;",

    "  // ---- REALM 3: 16mm Living Earth (Warm analog satellite film + golden contour breath) ----",
    "  vec3 filmLift = pow(clamp(satBrush, 0.0, 1.0), vec3(0.92, 0.95, 1.02));",
    "  vec3 r3 = filmLift * vec3(1.06, 1.02, 0.93) + vec3(0.015, 0.022, 0.028);",
    "  r3 += fineContour * vec3(0.92, 0.75, 0.42) * (0.14 + 0.28 * wake);",
    "  r3 += max(0.0, waveSum) * vec3(0.92, 0.74, 0.40) * 0.15;",

    "  // Smoothly blend between the four visual alchemies",
    "  vec3 dreamCol = r0;",
    "  if (u_realm <= 1.0) {",
    "    dreamCol = mix(r0, r1, clamp(u_realm, 0.0, 1.0));",
    "  } else if (u_realm <= 2.0) {",
    "    dreamCol = mix(r1, r2, clamp(u_realm - 1.0, 0.0, 1.0));",
    "  } else {",
    "    dreamCol = mix(r2, r3, clamp(u_realm - 2.0, 0.0, 1.0));",
    "  }",

    "  // Perfect-spot harmonic alignment aurora across the real trees",
    "  vec3 aurora = mix(vec3(0.38, 0.84, 0.70), vec3(0.95, 0.75, 0.38), 0.5 + 0.5 * sin(n1 * 5.0 + u_time * 0.9));",
    "  dreamCol += perfectAurora * aurora * (0.12 + 0.12 * foliage);",
    "  dreamCol += ripWave * vec3(0.55, 0.85, 0.78) * 0.26;",

    "  // World-anchored drifting cloud veil (parts around active drops, cursor, and low altitude)",
    "  float cloudNoise = fbm(world * 0.00115 + vec2(u_time * 0.018, u_time * 0.011));",
    "  float cloudDetail = fbm(world * 0.0031 - vec2(u_time * 0.013, -u_time * 0.016));",
    "  float cloudMask = smoothstep(0.36, 0.78, cloudNoise * 0.68 + cloudDetail * 0.38);",
    "  float clearing = clamp(fieldGlow * 0.82 + curAura * 1.15, 0.0, 0.88);",
    "  float mistStrength = cloudMask * u_cloudVeil * (1.0 - clearing);",
    "  float isLightRealm = smoothstep(1.2, 2.0, u_realm) * (1.0 - smoothstep(2.0, 2.8, u_realm));",
    "  vec3 mistCol = mix(vec3(0.11, 0.17, 0.21), vec3(0.96, 0.94, 0.89), isLightRealm);",
    "  dreamCol = mix(dreamCol, mistCol, mistStrength * 0.62);",

    "  vec3 finalCol = mix(satRaw, dreamCol, u_dreamMix);",
    "  gl_FragColor = vec4(clamp(finalCol, 0.0, 1.0), 1.0);",
    "}"
  ].join("\n");

  function createAlchemyRenderer(canvas) {
    var gl = canvas.getContext("webgl", { alpha: false, antialias: false, preserveDrawingBuffer: false });
    if (!gl) return null;

    function compile(type, src) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        console.warn("Shader compile error:", gl.getShaderInfoLog(sh));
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
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn("Program link error:", gl.getProgramInfoLog(prog));
      return null;
    }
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
      texStep: gl.getUniformLocation(prog, "u_texStep"),
      relCam: gl.getUniformLocation(prog, "u_relCam"),
      z18Scale: gl.getUniformLocation(prog, "u_z18Scale"),
      time: gl.getUniformLocation(prog, "u_time"),
      realm: gl.getUniformLocation(prog, "u_realm"),
      dreamMix: gl.getUniformLocation(prog, "u_dreamMix"),
      cloudVeil: gl.getUniformLocation(prog, "u_cloudVeil"),
      cursor: gl.getUniformLocation(prog, "u_cursor"),
      drops: gl.getUniformLocation(prog, "u_drops[0]"),
      ripples: gl.getUniformLocation(prog, "u_ripples[0]")
    };

    var dropData = new Float32Array(32);
    var rippleData = new Float32Array(16);

    function resize(vw, vh, dpr) {
      var capDpr = Math.min(dpr, 1.75);
      canvas.width = Math.max(1, Math.round(vw * capDpr));
      canvas.height = Math.max(1, Math.round(vh * capDpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
    }

    function render(earthCanvas, uniforms) {
      gl.useProgram(prog);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, earthCanvas);
      } catch (_) {
        // Fallback if any frame occurs mid-stream
      }

      gl.uniform1i(locs.earth, 0);
      gl.uniform2f(locs.res, uniforms.vw, uniforms.vh);
      gl.uniform2f(locs.texStep, 1 / Math.max(1, earthCanvas.width), 1 / Math.max(1, earthCanvas.height));
      gl.uniform2f(locs.relCam, uniforms.relCamX, uniforms.relCamY);
      gl.uniform1f(locs.z18Scale, uniforms.z18Scale);
      gl.uniform1f(locs.time, uniforms.time);
      gl.uniform1f(locs.realm, uniforms.realm);
      gl.uniform1f(locs.dreamMix, uniforms.dreamMix);
      gl.uniform1f(locs.cloudVeil, uniforms.cloudVeil);
      gl.uniform2f(locs.cursor, uniforms.cursorX, uniforms.cursorY);

      dropData.fill(0);
      for (var i = 0; i < Math.min(8, uniforms.drops.length); i++) {
        var d = uniforms.drops[i];
        dropData[i * 4] = d.sx;
        dropData[i * 4 + 1] = d.sy;
        dropData[i * 4 + 2] = d.outerPx;
        dropData[i * 4 + 3] = d.gain;
      }
      gl.uniform4fv(locs.drops, dropData);

      rippleData.fill(0);
      for (var j = 0; j < Math.min(4, uniforms.ripples.length); j++) {
        var r = uniforms.ripples[j];
        rippleData[j * 4] = r.sx;
        rippleData[j * 4 + 1] = r.sy;
        rippleData[j * 4 + 2] = r.radiusPx;
        rippleData[j * 4 + 3] = r.alpha;
      }
      gl.uniform4fv(locs.ripples, rippleData);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    return { resize: resize, render: render };
  }

  // ---------------------------------------------------------------------------
  // 4. Generative Spatial Web Audio Soundscape (Zero MP3 Downloads)
  // ---------------------------------------------------------------------------
  function createSoundscape() {
    var ctx = null;
    var master = null;
    var muted = false;
    var started = false;
    var voices = {};
    var customVoices = [];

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
      master.gain.exponentialRampToValueAtTime(muted ? 0.001 : 0.72, ctx.currentTime + 1.8);

      // Gentle stereo space feedback delay for open-air park depth
      var delayL = ctx.createDelay(1.0);
      var delayR = ctx.createDelay(1.0);
      delayL.delayTime.value = 0.37;
      delayR.delayTime.value = 0.53;
      var fb = ctx.createGain();
      fb.gain.value = 0.28;
      var wet = ctx.createGain();
      wet.gain.value = 0.24;
      var wetFilter = ctx.createBiquadFilter();
      wetFilter.type = "lowpass";
      wetFilter.frequency.value = 2200;

      master.connect(ctx.destination);
      master.connect(delayL);
      delayL.connect(delayR);
      delayR.connect(wetFilter);
      wetFilter.connect(fb);
      fb.connect(delayL);
      wetFilter.connect(wet);
      wet.connect(ctx.destination);

      voices.breeze = buildBreezeStem();
      voices.pad = buildPadStem();
      voices.voice = buildChoirStem();
      voices.violin = buildViolinStem();
      voices.stone = buildStoneStem();
      started = true;
    }

    function makeSpatialChain(initialFreq) {
      var filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = initialFreq || 900;
      var panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      var gain = ctx.createGain();
      gain.gain.value = 0.0;
      if (panner) {
        filter.connect(panner);
        panner.connect(gain);
      } else {
        filter.connect(gain);
      }
      gain.connect(master);
      return { filter: filter, panner: panner, gain: gain };
    }

    function buildBreezeStem() {
      var chain = makeSpatialChain(1100);
      // Filtered pink-ish noise breeze + occasional wind-chime harmonic
      var len = ctx.sampleRate * 3;
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = buf.getChannelData(0);
      var b0 = 0, b1 = 0, b2 = 0;
      for (var i = 0; i < len; i++) {
        var w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        data[i] = (b0 + b1 + b2) * 0.24;
      }
      var noise = ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;
      var bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 520;
      bp.Q.value = 1.8;
      noise.connect(bp);
      bp.connect(chain.filter);
      noise.start();

      // Soft high harmonic bell drone (A4 + E5 very faint)
      [440, 659.25].forEach(function (f, idx) {
        var osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = f;
        var g = ctx.createGain();
        g.gain.value = idx === 0 ? 0.035 : 0.018;
        osc.connect(g);
        g.connect(chain.filter);
        osc.start();
      });
      return chain;
    }

    function buildPadStem() {
      // Warm Dmaj9 granular-style pad: D2, A2, F#3, E3
      var chain = makeSpatialChain(650);
      var freqs = [73.42, 110.0, 146.83, 185.0, 329.63];
      freqs.forEach(function (f, i) {
        var osc = ctx.createOscillator();
        osc.type = i < 2 ? "triangle" : "sine";
        osc.frequency.value = f * (1 + (i - 2) * 0.0018);
        var g = ctx.createGain();
        g.gain.value = i === 0 ? 0.16 : 0.09;
        osc.connect(g);
        g.connect(chain.filter);
        osc.start();
      });
      return chain;
    }

    function buildChoirStem() {
      // Wordless singing voice under the hackberry (formant-filtered A3, C#4, E4)
      var chain = makeSpatialChain(1400);
      var formant = ctx.createBiquadFilter();
      formant.type = "bandpass";
      formant.frequency.value = 780;
      formant.Q.value = 3.2;

      var lfo = ctx.createOscillator();
      lfo.frequency.value = 0.14;
      var lfoGain = ctx.createGain();
      lfoGain.gain.value = 240;
      lfo.connect(lfoGain);
      lfoGain.connect(formant.frequency);
      lfo.start();

      [220.0, 277.18, 329.63].forEach(function (f, idx) {
        var osc = ctx.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.value = f * (1 + idx * 0.002);
        var g = ctx.createGain();
        g.gain.value = 0.075;
        osc.connect(g);
        g.connect(formant);
        osc.start();
      });
      formant.connect(chain.filter);
      return chain;
    }

    function buildViolinStem() {
      // Bowed string at the rock: expressive slow evolving notes in D major
      var chain = makeSpatialChain(1800);
      var body = ctx.createBiquadFilter();
      body.type = "peaking";
      body.frequency.value = 540;
      body.Q.value = 2.4;
      body.gain.value = 5;

      var osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = 369.99; // F#4

      var vib = ctx.createOscillator();
      vib.frequency.value = 4.6;
      var vibGain = ctx.createGain();
      vibGain.gain.value = 2.4;
      vib.connect(vibGain);
      vibGain.connect(osc.frequency);

      var amp = ctx.createGain();
      amp.gain.value = 0.095;
      osc.connect(body);
      body.connect(amp);
      amp.connect(chain.filter);
      osc.start();
      vib.start();

      // Gentle melodic phrase cycle every 4.5s
      var notes = [369.99, 329.63, 277.18, 293.66, 440.0, 369.99];
      var step = 0;
      setInterval(function () {
        if (!ctx || ctx.state !== "running") return;
        step = (step + 1) % notes.length;
        var now = ctx.currentTime;
        osc.frequency.setTargetAtTime(notes[step], now, 0.45);
      }, 4400);

      return chain;
    }

    function buildStoneStem() {
      // Intimate warm close harmonic pulse at the stone on the rise
      var chain = makeSpatialChain(2400);
      [293.66, 440.0, 554.37].forEach(function (f, i) {
        var osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = f;
        var g = ctx.createGain();
        g.gain.value = i === 0 ? 0.14 : 0.07;
        osc.connect(g);
        g.connect(chain.filter);
        osc.start();
      });
      return chain;
    }

    function addCustomDropVoice(noteIdx) {
      if (!started) init();
      if (!ctx) return null;
      var scale = [369.99, 440.0, 493.88, 554.37, 659.25, 739.99];
      var freq = scale[noteIdx % scale.length];
      var chain = makeSpatialChain(2200);
      var osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      var osc2 = ctx.createOscillator();
      osc2.type = "triangle";
      osc2.frequency.value = freq * 0.5;
      var g = ctx.createGain();
      g.gain.value = 0.085;
      osc.connect(g);
      osc2.connect(g);
      g.connect(chain.filter);
      osc.start();
      osc2.start();
      customVoices.push(chain);
      return chain;
    }

    function updateSpatial(dropsWithMetrics, stoneHush) {
      if (!started || !ctx) return;
      var now = ctx.currentTime;
      for (var i = 0; i < dropsWithMetrics.length; i++) {
        var d = dropsWithMetrics[i];
        var voice = d.customVoice || voices[d.stem];
        if (!voice) continue;
        var hush = d.stem === "stone" ? 1.0 : (1.0 - stoneHush * 0.65);
        var targetGain = clamp(d.gain * hush * 0.42, 0, 0.48);
        voice.gain.gain.setTargetAtTime(targetGain, now, 0.12);
        if (voice.panner) {
          voice.panner.pan.setTargetAtTime(clamp(d.pan, -0.92, 0.92), now, 0.12);
        }
        var cutoff = 360 + Math.pow(clamp(d.gain, 0, 1), 1.3) * 4600;
        voice.filter.frequency.setTargetAtTime(cutoff, now, 0.15);
      }
    }

    function setMuted(m) {
      muted = m;
      if (!started && !muted) init();
      if (ctx && master) {
        master.gain.setTargetAtTime(muted ? 0.0001 : 0.72, ctx.currentTime, 0.18);
      }
    }

    return {
      init: init,
      updateSpatial: updateSpatial,
      addCustomDropVoice: addCustomDropVoice,
      setMuted: setMuted,
      isMuted: function () { return muted; }
    };
  }

  // ---------------------------------------------------------------------------
  // 5. Main Experience Controller, Fluid Physics, Spores & Open-World Controls
  // ---------------------------------------------------------------------------
  var stage = document.getElementById("world-stage");
  var glCanvas = document.getElementById("alchemy-canvas");
  var uiCanvas = document.getElementById("whisper-canvas");
  var uiCtx = uiCanvas.getContext("2d");

  var earth = createEarthCompositor();
  var alchemy = createAlchemyRenderer(glCanvas);
  var sound = createSoundscape();

  var origin = { lat: GUTHRIE_ORIGIN.lat, lon: GUTHRIE_ORIGIN.lon, name: GUTHRIE_ORIGIN.name };
  var originWorld18 = latLonToWorld(origin.lat, origin.lon, Z_REF);
  var chapters = buildChaptersFor(origin, false);
  var plantedDrops = [];

  // Camera starts floating high in the cloud canopy above Guthrie
  var cam = {
    lat: origin.lat + 0.00088,
    lon: origin.lon + 0.00052,
    zoom: 15.25,
    vLat: 0,
    vLon: 0,
    vZoom: 0
  };

  var state = {
    entered: false,
    drifting: true,
    chapterIdx: 0,
    chapterTimer: 0,
    flight: null,
    realmTarget: 0,
    realmCurrent: 0,
    dreamMix: 0.78,
    vw: window.innerWidth,
    vh: window.innerHeight,
    dpr: window.devicePixelRatio || 1,
    cursorX: window.innerWidth * 0.5,
    cursorY: window.innerHeight * 0.5,
    trail: [],
    ripples: [],
    spores: [],
    keys: {}
  };

  // Seed 180 world-anchored luminous wind spores around the park
  function seedSpores() {
    state.spores = [];
    for (var i = 0; i < 180; i++) {
      state.spores.push({
        rx: (Math.random() - 0.5) * 1800,
        ry: (Math.random() - 0.5) * 1800,
        size: 0.9 + Math.random() * 2.1,
        speed: 0.35 + Math.random() * 0.85,
        phase: Math.random() * Math.PI * 2,
        warm: Math.random() > 0.45
      });
    }
  }
  seedSpores();

  function handleResize() {
    state.vw = window.innerWidth;
    state.vh = window.innerHeight;
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    earth.resize(state.vw, state.vh);
    if (alchemy) alchemy.resize(state.vw, state.vh, state.dpr);
    uiCanvas.width = Math.round(state.vw * state.dpr);
    uiCanvas.height = Math.round(state.vh * state.dpr);
  }
  window.addEventListener("resize", handleResize, { passive: true });
  handleResize();

  function addRipple(sx, sy, maxR) {
    state.ripples.unshift({ sx: sx, sy: sy, radiusPx: 4, maxR: maxR || 170, alpha: 0.95 });
    if (state.ripples.length > 6) state.ripples.length = 6;
  }

  // Smooth flight spline to a geographic target
  function flyTo(lat, lon, zoom, durationMs) {
    state.flight = {
      sLat: cam.lat,
      sLon: cam.lon,
      sZoom: cam.zoom,
      tLat: lat,
      tLon: lon,
      tZoom: zoom,
      start: performance.now(),
      dur: durationMs || 3800
    };
    cam.vLat = 0;
    cam.vLon = 0;
    cam.vZoom = 0;
  }

  function selectChapter(idx, keepDrift, durationMs) {
    var c = chapters[clamp(idx, 0, chapters.length - 1)];
    state.chapterIdx = chapters.indexOf(c);
    state.chapterTimer = 0;
    if (!keepDrift) setDrifting(false);
    flyTo(c.lat, c.lon, c.zoom, durationMs || 4200);
    updateNarrativeDom(c);
    updateChapterButtons();
  }

  // DOM Elements
  var thresholdEl = document.getElementById("threshold");
  var enterBtn = document.getElementById("enter-field-btn");
  var enterSkyBtn = document.getElementById("enter-sky-btn");
  var coordReadout = document.getElementById("coord-readout");
  var zoomReadout = document.getElementById("zoom-readout");
  var placeEyebrow = document.getElementById("place-eyebrow");
  var placeName = document.getElementById("place-name");
  var placeLine = document.getElementById("place-line");
  var driftBtn = document.getElementById("drift-toggle");
  var lensToggle = document.getElementById("lens-toggle");
  var lensPanel = document.getElementById("lens-panel");
  var soundToggle = document.getElementById("sound-toggle");
  var soundIconOn = document.getElementById("sound-icon-on");
  var soundIconOff = document.getElementById("sound-icon-off");
  var dreamSlider = document.getElementById("dream-blend");
  var dreamReadout = document.getElementById("dream-readout");
  var realmReadout = document.getElementById("realm-readout");
  var jumpGuthrieBtn = document.getElementById("jump-guthrie");
  var jumpMyGroundBtn = document.getElementById("jump-my-ground");
  var startWalkBtn = document.getElementById("start-walk-btn");
  var startWalkStatus = document.getElementById("start-walk-status");
  var startWalkCta = document.getElementById("start-walk-cta");

  var wayButtons = Array.prototype.slice.call(document.querySelectorAll(".way-btn"));
  var realmButtons = Array.prototype.slice.call(document.querySelectorAll(".realm-btn"));

  var pendingTrailheadStart = false;
  var gpsWatchId = null;

  var fpInstrument = window.createFirstPersonInstrument
    ? window.createFirstPersonInstrument({
        getPosition: function () {
          return { lat: cam.lat, lon: cam.lon };
        },
        setPosition: function (lat, lon) {
          cam.lat = lat;
          cam.lon = lon;
        },
        getEarthSurface: function () {
          var fpZoom = 17.85;
          var sq = earth.renderSquare(cam.lat, cam.lon, fpZoom);
          var spanM = Math.max(80, sq.sizePx * metersPerPixel(cam.lat, fpZoom));
          return {
            canvas: sq.canvas,
            seq: sq.seq,
            spanEastM: spanM,
            spanNorthM: spanM
          };
        },
        updateAudio: function (audioList, stoneHush) {
          sound.updateSpatial(audioList, stoneHush);
        },
        onReturnToSky: function () {
          cam.zoom = 18.55;
          flyTo(cam.lat, cam.lon, 17.92, 1800);
        }
      })
    : null;

  function launchTrailheadFirstPerson() {
    if (!fpInstrument || fpInstrument.isActive()) return;
    pendingTrailheadStart = false;
    setDrifting(false);
    var th = chapters[0];
    flyTo(th.lat, th.lon, 18.68, 1080);
    fpInstrument.enterFromTrailhead(chapters[1] || chapters[0], chapters);
  }

  if (startWalkBtn) {
    startWalkBtn.addEventListener("click", function () {
      sound.init();
      var th = chapters[0];
      var dist = distanceMeters(cam.lat, cam.lon, th.lat, th.lon);
      if (dist <= 65) {
        launchTrailheadFirstPerson();
      } else {
        setDrifting(false);
        pendingTrailheadStart = true;
        updateNarrativeDom(th);
        state.chapterIdx = 0;
        updateChapterButtons();
        flyTo(th.lat, th.lon, 18.1, 1300);
      }
    });
  }

  function updateNarrativeDom(item) {
    if (!item) return;
    if (placeEyebrow.textContent !== item.eyebrow) placeEyebrow.textContent = item.eyebrow;
    if (placeName.textContent !== item.title) placeName.textContent = item.title;
    if (placeLine.textContent !== item.line) placeLine.textContent = item.line;
  }

  function updateChapterButtons() {
    wayButtons.forEach(function (btn, idx) {
      btn.classList.toggle("is-active", idx === state.chapterIdx);
    });
  }

  function setDrifting(on) {
    state.drifting = on;
    driftBtn.setAttribute("aria-pressed", on ? "true" : "false");
  }

  // Primary Enter CTA: immediately dive to Trailhead, raise gloved wrist tool, and zoom phone into the tool
  enterBtn.addEventListener("click", function () {
    state.entered = true;
    document.body.classList.remove("is-threshold");
    thresholdEl.classList.add("is-entered");
    sound.init();
    addRipple(state.vw * 0.5, state.vh * 0.5, 280);
    cam.lat = chapters[0].lat;
    cam.lon = chapters[0].lon;
    updateNarrativeDom(chapters[0]);
    launchTrailheadFirstPerson();
  });

  // Secondary whisper link: enter high aerial Living Earth map first
  if (enterSkyBtn) {
    enterSkyBtn.addEventListener("click", function () {
      state.entered = true;
      document.body.classList.remove("is-threshold");
      thresholdEl.classList.add("is-entered");
      sound.init();
      addRipple(state.vw * 0.5, state.vh * 0.5, 280);
      setDrifting(true);
      selectChapter(0, true, 3400);
    });
  }

  wayButtons.forEach(function (btn, idx) {
    btn.addEventListener("click", function () {
      sound.init();
      pendingTrailheadStart = false;
      selectChapter(idx, false, 3200);
    });
  });

  driftBtn.addEventListener("click", function () {
    sound.init();
    pendingTrailheadStart = false;
    var next = !state.drifting;
    setDrifting(next);
    if (next) {
      selectChapter(state.chapterIdx, true, 3400);
    } else {
      state.flight = null;
    }
  });

  // Visual Alchemy Realm Switcher
  var REALM_NAMES = ["Twilight", "Oil & Etch", "Herbarium", "16mm Earth"];
  realmButtons.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var r = Number(btn.getAttribute("data-realm")) || 0;
      state.realmTarget = r;
      realmReadout.textContent = REALM_NAMES[r] || "Twilight";
      realmButtons.forEach(function (b) {
        b.setAttribute("aria-pressed", b === btn ? "true" : "false");
      });
      if (r === 2) {
        document.documentElement.setAttribute("data-realm", "herbarium");
      } else {
        document.documentElement.removeAttribute("data-realm");
      }
    });
  });

  dreamSlider.addEventListener("input", function () {
    var pct = Number(dreamSlider.value);
    state.dreamMix = clamp(pct / 100, 0, 1);
    dreamReadout.textContent = pct + "%";
  });

  lensToggle.addEventListener("click", function () {
    var open = lensPanel.hidden;
    lensPanel.hidden = !open;
    lensToggle.setAttribute("aria-expanded", open ? "true" : "false");
  });

  soundToggle.addEventListener("click", function () {
    var nextMute = !sound.isMuted();
    sound.setMuted(nextMute);
    soundToggle.setAttribute("aria-pressed", nextMute ? "false" : "true");
    soundIconOn.hidden = nextMute;
    soundIconOff.hidden = !nextMute;
  });

  // Teleport between Guthrie Park and live browser Geolocation
  function resetGround(newOrigin, isCustom) {
    origin = newOrigin;
    originWorld18 = latLonToWorld(origin.lat, origin.lon, Z_REF);
    chapters = buildChaptersFor(origin, isCustom);
    plantedDrops = [];
    seedSpores();
    setDrifting(true);
    selectChapter(0, true, 3200);
  }

  jumpGuthrieBtn.addEventListener("click", function () {
    if (gpsWatchId !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(gpsWatchId);
      gpsWatchId = null;
    }
    jumpGuthrieBtn.setAttribute("aria-pressed", "true");
    jumpMyGroundBtn.setAttribute("aria-pressed", "false");
    resetGround({ lat: GUTHRIE_ORIGIN.lat, lon: GUTHRIE_ORIGIN.lon, name: GUTHRIE_ORIGIN.name }, false);
  });

  jumpMyGroundBtn.addEventListener("click", function () {
    if (!navigator.geolocation) return;
    jumpMyGroundBtn.textContent = "Locating...";
    navigator.geolocation.getCurrentPosition(
      function (pos) {
        jumpMyGroundBtn.textContent = "My GPS";
        jumpMyGroundBtn.setAttribute("aria-pressed", "true");
        jumpGuthrieBtn.setAttribute("aria-pressed", "false");
        resetGround({ lat: pos.coords.latitude, lon: pos.coords.longitude, name: "Your Ground" }, true);
        if (gpsWatchId !== null) navigator.geolocation.clearWatch(gpsWatchId);
        gpsWatchId = navigator.geolocation.watchPosition(
          function (livePos) {
            if (fpInstrument && fpInstrument.isActive()) {
              cam.lat = livePos.coords.latitude;
              cam.lon = livePos.coords.longitude;
            }
          },
          function () {},
          { enableHighAccuracy: true, maximumAge: 2000 }
        );
      },
      function () {
        jumpMyGroundBtn.textContent = "GPS unavailable";
        setTimeout(function () { jumpMyGroundBtn.textContent = "My GPS"; }, 2200);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  });

  // Plant a new living sound drop anywhere on Earth (double-click / double-tap)
  function plantDropAtScreen(sx, sy) {
    sound.init();
    var cWorld = latLonToWorld(cam.lat, cam.lon, cam.zoom);
    var targetWx = cWorld.x + (sx - state.vw * 0.5);
    var targetWy = cWorld.y + (sy - state.vh * 0.5);
    var ll = worldToLatLon(targetWx, targetWy, cam.zoom);
    var idx = plantedDrops.length + 1;
    var customVoice = sound.addCustomDropVoice(idx);
    plantedDrops.push({
      eyebrow: "PLANTED DROP · 0" + idx,
      title: "Living Echo 0" + idx,
      line: "A resonance you planted on the real ground. Walk out and back into its ring to hear it swell.",
      lat: ll.lat,
      lon: ll.lon,
      outerM: 46,
      innerM: 12,
      stem: "custom-" + idx,
      customVoice: customVoice,
      label: "Drop 0" + idx,
      hue: [235, 182, 91]
    });
    if (plantedDrops.length > 3) {
      var removed = plantedDrops.shift();
      if (removed && removed.customVoice && removed.customVoice.gain) {
        removed.customVoice.gain.gain.value = 0;
      }
    }
    addRipple(sx, sy, 240);
  }

  // ---------------------------------------------------------------------------
  // 6. Pointer, Touch Pinch & Keyboard Open-World Navigation
  // ---------------------------------------------------------------------------
  var pointers = new Map();
  var lastPinchDist = 0;
  var dragMoved = 0;
  var lastTapTime = 0;
  var glideFadeTimer = 0;

  function markGliding() {
    document.body.classList.add("is-gliding");
    clearTimeout(glideFadeTimer);
    glideFadeTimer = setTimeout(function () {
      document.body.classList.remove("is-gliding");
    }, 650);
  }

  function panByScreenDelta(dx, dy) {
    var cw = latLonToWorld(cam.lat, cam.lon, cam.zoom);
    var next = worldToLatLon(cw.x - dx, cw.y - dy, cam.zoom);
    cam.vLat = (next.lat - cam.lat) * 0.85;
    cam.vLon = (next.lon - cam.lon) * 0.85;
    cam.lat = next.lat;
    cam.lon = next.lon;
  }

  stage.addEventListener("pointerdown", function (e) {
    if (!state.entered) return;
    sound.init();
    stage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stage.classList.add("is-dragging");
    state.cursorX = e.clientX;
    state.cursorY = e.clientY;
    dragMoved = 0;
    state.flight = null;
    if (state.drifting) setDrifting(false);
    addRipple(e.clientX, e.clientY, 130);

    if (pointers.size === 2) {
      var pts = Array.from(pointers.values());
      lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
  });

  stage.addEventListener("pointermove", function (e) {
    state.cursorX = e.clientX;
    state.cursorY = e.clientY;
    if (!pointers.has(e.pointerId)) return;

    var prev = pointers.get(e.pointerId);
    var dx = e.clientX - prev.x;
    var dy = e.clientY - prev.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dragMoved += Math.hypot(dx, dy);

    if (pointers.size === 1) {
      panByScreenDelta(dx, dy);
      markGliding();
    } else if (pointers.size === 2) {
      var pts = Array.from(pointers.values());
      var dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (lastPinchDist > 10 && dist > 10) {
        var dz = Math.log2(dist / lastPinchDist);
        cam.zoom = clamp(cam.zoom + dz, MIN_ZOOM, MAX_ZOOM);
      }
      lastPinchDist = dist;
      markGliding();
    }
  });

  function endPointer(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) lastPinchDist = 0;
    if (pointers.size === 0) {
      stage.classList.remove("is-dragging");
      // Check double-tap on touch / click
      var now = performance.now();
      if (dragMoved < 10) {
        if (now - lastTapTime < 320) {
          plantDropAtScreen(e.clientX, e.clientY);
          lastTapTime = 0;
        } else {
          lastTapTime = now;
        }
      }
    }
  }
  stage.addEventListener("pointerup", endPointer);
  stage.addEventListener("pointercancel", endPointer);

  stage.addEventListener("wheel", function (e) {
    if (!state.entered) return;
    e.preventDefault();
    state.flight = null;
    if (state.drifting) setDrifting(false);
    var delta = -e.deltaY * 0.0016;
    cam.vZoom = clamp(cam.vZoom + delta * 0.38, -0.09, 0.09);
    markGliding();
  }, { passive: false });

  window.addEventListener("keydown", function (e) {
    state.keys[e.key.toLowerCase()] = true;
    if (e.key === "Escape" && !lensPanel.hidden) {
      lensPanel.hidden = true;
      lensToggle.setAttribute("aria-expanded", "false");
    }
  });
  window.addEventListener("keyup", function (e) {
    state.keys[e.key.toLowerCase()] = false;
  });

  // ---------------------------------------------------------------------------
  // 7. 60fps Animation, Spatial Acoustic Evaluation & Fluid 2D Whisper Overlay
  // ---------------------------------------------------------------------------
  var lastFrame = performance.now();
  var lastFootstep = 0;

  function formatCoord(lat, lon) {
    var ns = lat >= 0 ? "N" : "S";
    var ew = lon >= 0 ? "E" : "W";
    return Math.abs(lat).toFixed(4) + "° " + ns + " · " + Math.abs(lon).toFixed(4) + "° " + ew;
  }

  function altitudeWord(z) {
    if (z < 15.6) return "· CLOUD DECK";
    if (z < 17.2) return "· OVERLOOK";
    if (z < 18.15) return "· CANOPY";
    return "· FOOTPATH";
  }

  function frame(now) {
    var dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    var tSec = now * 0.001;
    var allDrops = chapters.concat(plantedDrops);
    var fpActive = fpInstrument && fpInstrument.isActive();

    // If locked in First-Person Street / Wrist Instrument mode (past initial aerial dive), run solely FP engine
    if (fpActive && document.body.classList.contains("is-fp")) {
      fpInstrument.update(now, dt, allDrops);
      coordReadout.textContent = formatCoord(cam.lat, cam.lon);
      window.requestAnimationFrame(frame);
      return;
    }

    // 1. Update camera physics / guided Drift spline
    if (state.flight) {
      var u = clamp((now - state.flight.start) / state.flight.dur, 0, 1);
      // Quintic smoothstep for fluid aerial movement
      var ease = u * u * u * (u * (u * 6 - 15) + 10);
      cam.lat = lerp(state.flight.sLat, state.flight.tLat, ease);
      cam.lon = lerp(state.flight.sLon, state.flight.tLon, ease);
      // Slight parabolic zoom breath on longer flights
      var arc = fpActive ? 0 : Math.sin(u * Math.PI) * 0.18;
      cam.zoom = clamp(lerp(state.flight.sZoom, state.flight.tZoom, ease) - arc, MIN_ZOOM, MAX_ZOOM);
      if (u >= 1) state.flight = null;
    } else if (state.entered && !fpActive) {
      // Keyboard WASD / Arrows gentle walking
      var keyDx = (state.keys.arrowright || state.keys.d ? 1 : 0) - (state.keys.arrowleft || state.keys.a ? 1 : 0);
      var keyDy = (state.keys.arrowdown || state.keys.s ? 1 : 0) - (state.keys.arrowup || state.keys.w ? 1 : 0);
      if (keyDx || keyDy) {
        if (state.drifting) setDrifting(false);
        panByScreenDelta(-keyDx * 210 * dt, -keyDy * 210 * dt);
        markGliding();
      } else if (pointers.size === 0) {
        cam.lat += cam.vLat;
        cam.lon += cam.vLon;
        cam.vLat *= 0.91;
        cam.vLon *= 0.91;
      }

      if (Math.abs(cam.vZoom) > 0.0001) {
        cam.zoom = clamp(cam.zoom + cam.vZoom, MIN_ZOOM, MAX_ZOOM);
        cam.vZoom *= 0.86;
      }

      // Guided Drift: gently breathe around active drop, then glide to next chapter
      if (state.drifting) {
        state.chapterTimer += dt;
        var targetC = chapters[state.chapterIdx];
        if (targetC) {
          var orbitR = 0.000045;
          cam.lat = lerp(cam.lat, targetC.lat + Math.sin(tSec * 0.35) * orbitR, dt * 0.7);
          cam.lon = lerp(cam.lon, targetC.lon + Math.cos(tSec * 0.28) * orbitR, dt * 0.7);
        }
        if (state.chapterTimer > 9.5) {
          var nextIdx = (state.chapterIdx + 1) % chapters.length;
          selectChapter(nextIdx, true, 4800);
        }
      }
    } else if (!fpActive) {
      // Pre-entry high cloud drift above Guthrie
      cam.lon += Math.cos(tSec * 0.15) * 0.000004;
      cam.lat += Math.sin(tSec * 0.12) * 0.000003;
    }

    // Check Trailhead physical proximity gate
    if (state.entered && !fpActive && chapters[0] && startWalkBtn) {
      var thDistM = distanceMeters(cam.lat, cam.lon, chapters[0].lat, chapters[0].lon);
      var thFt = Math.round(thDistM * 3.28084);
      var inZone = thDistM <= 58;
      startWalkBtn.classList.toggle("is-ready", inZone);
      if (inZone) {
        startWalkStatus.textContent = "In Trailhead Zone (" + thFt + " ft)";
        startWalkCta.textContent = "Raise Wrist Instrument";
        if (pendingTrailheadStart && thDistM <= 24) {
          launchTrailheadFirstPerson();
        }
      } else {
        startWalkStatus.textContent = "Trailhead " + thFt + " ft";
        startWalkCta.textContent = "Approach & Raise";
      }
    }

    // Smoothly morph visual alchemy realm
    state.realmCurrent = lerp(state.realmCurrent, state.realmTarget, Math.min(1, dt * 4.2));

    // Update telemetry text
    coordReadout.textContent = formatCoord(cam.lat, cam.lon);
    zoomReadout.textContent = altitudeWord(cam.zoom);

    // Record walker world trail & periodic footstep ripples
    var camW18 = latLonToWorld(cam.lat, cam.lon, Z_REF);
    var relCamX = camW18.x - originWorld18.x;
    var relCamY = camW18.y - originWorld18.y;
    var z18Scale = Math.pow(2, Z_REF - cam.zoom);

    var lastPt = state.trail[0];
    if (!lastPt || Math.hypot(relCamX - lastPt.rx, relCamY - lastPt.ry) > 6) {
      state.trail.unshift({ rx: relCamX, ry: relCamY, born: now });
      if (state.trail.length > 44) state.trail.length = 44;
      if (state.entered && now - lastFootstep > 680) {
        lastFootstep = now;
        addRipple(state.vw * 0.5, state.vh * 0.5, 125);
      }
    }

    // Update expanding ripples
    for (var rIdx = state.ripples.length - 1; rIdx >= 0; rIdx--) {
      var rp = state.ripples[rIdx];
      rp.radiusPx += dt * 115;
      rp.alpha = Math.max(0, 1 - rp.radiusPx / rp.maxR);
      if (rp.alpha <= 0.01) state.ripples.splice(rIdx, 1);
    }

    // 2. Evaluate all geographic drops (screen positions, acoustic gain, stereo pan)
    var mPerPx = metersPerPixel(cam.lat, cam.zoom);
    var activeDropMetrics = [];
    var strongestDrop = null;
    var strongestGain = 0.08;
    var stoneHush = 0;

    for (var i = 0; i < allDrops.length; i++) {
      var d = allDrops[i];
      var dw18 = latLonToWorld(d.lat, d.lon, Z_REF);
      var sx = state.vw * 0.5 + (dw18.x - camW18.x) / z18Scale;
      var sy = state.vh * 0.5 + (dw18.y - camW18.y) / z18Scale;
      var distM = distanceMeters(cam.lat, cam.lon, d.lat, d.lon);

      var gain = 0;
      if (distM <= d.innerM) {
        gain = 1.0;
      } else if (distM < d.outerM) {
        var norm = 1 - (distM - d.innerM) / Math.max(1, d.outerM - d.innerM);
        gain = norm * norm * (3 - 2 * norm);
      }

      if (d.stem === "stone") stoneHush = gain;

      // Stereo pan from horizontal world offset (-1 left ear .. +1 right ear)
      var pan = clamp(((sx - state.vw * 0.5) / Math.max(180, state.vw * 0.38)), -0.92, 0.92) * (1 - gain * 0.35);

      var metric = {
        ref: d,
        stem: d.stem,
        customVoice: d.customVoice,
        sx: sx,
        sy: sy,
        outerPx: d.outerM / mPerPx,
        innerPx: d.innerM / mPerPx,
        distM: distM,
        gain: gain,
        pan: pan
      };
      activeDropMetrics.push(metric);

      if (gain > strongestGain && !state.drifting) {
        strongestGain = gain;
        strongestDrop = d;
      }
    }

    if (strongestDrop && !state.drifting && !fpActive) {
      updateNarrativeDom(strongestDrop);
      var cIdx = chapters.indexOf(strongestDrop);
      if (cIdx > -1 && cIdx !== state.chapterIdx) {
        state.chapterIdx = cIdx;
        updateChapterButtons();
      }
    }

    if (!fpActive) {
      sound.updateSpatial(activeDropMetrics, stoneHush);
    }

    // 3. Render Real Satellite Earth + WebGL Alchemy Shader
    var earthRaster = earth.render(cam.lat, cam.lon, cam.zoom, now);
    var altVeil = clamp(0.26 + (17.9 - cam.zoom) * 0.24, 0.14, 0.88);
    if (!state.entered) altVeil = 0.78;

    if (alchemy) {
      alchemy.render(earthRaster, {
        vw: state.vw,
        vh: state.vh,
        relCamX: relCamX,
        relCamY: relCamY,
        z18Scale: z18Scale,
        time: tSec,
        realm: state.realmCurrent,
        dreamMix: state.dreamMix,
        cloudVeil: altVeil,
        cursorX: state.cursorX,
        cursorY: state.cursorY,
        drops: activeDropMetrics,
        ripples: state.ripples
      });
    }

    // 4. Render Fluid 2D Overlay (Spores, Calligraphic Wake, Harmonic Rings & Whispers)
    drawWhisperOverlay(tSec, dt, relCamX, relCamY, z18Scale, activeDropMetrics);

    // During initial 1.05s aerial dive, cross-fade FP street view on top
    if (fpActive) {
      fpInstrument.update(now, dt, allDrops);
    }

    window.requestAnimationFrame(frame);
  }

  function drawWhisperOverlay(tSec, dt, relCamX, relCamY, z18Scale, drops) {
    var ctx = uiCtx;
    var vw = state.vw;
    var vh = state.vh;
    var dpr = state.dpr;
    var isHerb = state.realmTarget === 2;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, vw, vh);

    var cx = vw * 0.5;
    var cy = vh * 0.5;

    // A. Gossamer geodesic thread connecting the 5 Guthrie chapters
    ctx.save();
    ctx.beginPath();
    for (var c = 0; c < chapters.length; c++) {
      var dm = drops[c];
      if (!dm) continue;
      if (c === 0) ctx.moveTo(dm.sx, dm.sy);
      else ctx.lineTo(dm.sx, dm.sy);
    }
    ctx.strokeStyle = isHerb ? "rgba(30, 73, 89, 0.20)" : "rgba(239, 234, 224, 0.13)";
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 7]);
    ctx.stroke();
    ctx.restore();

    // B. Acoustic drop fields & harmonic triangulation threads when inside radius
    var activeCount = 0;
    for (var i = 0; i < drops.length; i++) {
      var d = drops[i];
      if (d.gain > 0.05) activeCount++;
      var onScreen = d.sx > -d.outerPx && d.sx < vw + d.outerPx && d.sy > -d.outerPx && d.sy < vh + d.outerPx;

      if (!onScreen) {
        // Subtle edge horizon glow pointing gently toward distant singing drops
        var ang = Math.atan2(d.sy - cy, d.sx - cx);
        var ex = clamp(cx + Math.cos(ang) * (vw * 0.46), 18, vw - 18);
        var ey = clamp(cy + Math.sin(ang) * (vh * 0.46), 56, vh - 56);
        ctx.fillStyle = isHerb ? "rgba(179, 71, 34, 0.38)" : "rgba(235, 182, 91, 0.35)";
        ctx.beginPath();
        ctx.arc(ex, ey, 2.6, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      var col = d.ref.hue || [235, 182, 91];
      var rgb = isHerb ? "30, 73, 89" : col[0] + ", " + col[1] + ", " + col[2];
      var breath = 1 + Math.sin(tSec * 1.4 + i * 1.3) * 0.025;

      // Outer listening veil
      ctx.save();
      ctx.beginPath();
      ctx.arc(d.sx, d.sy, Math.max(8, d.outerPx * breath), 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(" + rgb + ", " + (0.16 + d.gain * 0.28).toFixed(3) + ")";
      ctx.lineWidth = 1.1;
      ctx.setLineDash([2, 6]);
      ctx.stroke();

      // Inner full-mix ring
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(d.sx, d.sy, Math.max(4, d.innerPx * (2 - breath)), 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(" + rgb + ", " + (0.30 + d.gain * 0.48).toFixed(3) + ")";
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // Core seed point
      ctx.beginPath();
      ctx.arc(d.sx, d.sy, 2.8 + d.gain * 2.2, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(" + rgb + ", " + (0.65 + d.gain * 0.35).toFixed(3) + ")";
      ctx.fill();

      // Harmonic filament connecting walker's ears to each audible instrument stem
      if (d.gain > 0.04 && state.entered) {
        ctx.beginPath();
        var midX = (cx + d.sx) * 0.5 + Math.sin(tSec * 1.8 + i) * 10 * d.gain;
        var midY = (cy + d.sy) * 0.5 + Math.cos(tSec * 1.5 + i) * 10 * d.gain;
        ctx.moveTo(cx, cy);
        ctx.quadraticCurveTo(midX, midY, d.sx, d.sy);
        ctx.strokeStyle = "rgba(" + rgb + ", " + (d.gain * 0.38).toFixed(3) + ")";
        ctx.lineWidth = 0.9 + d.gain * 0.9;
        ctx.stroke();
      }

      // World-anchored quiet label when zoomed into park level (fades behind bottom HUD text)
      if (cam.zoom > 16.6) {
        var hudGuard = (d.sy > vh - 165 && Math.abs(d.sx - cx) < 270) ? 0.0 : 1.0;
        var labelAlpha = clamp((cam.zoom - 16.6) * 0.75, 0, 0.82) * (0.55 + 0.45 * d.gain) * hudGuard;
        if (labelAlpha > 0.03) {
          ctx.font = "500 10px 'DM Mono', monospace";
          ctx.textAlign = "center";
          ctx.fillStyle = isHerb
            ? "rgba(24, 35, 40, " + labelAlpha.toFixed(3) + ")"
            : "rgba(239, 234, 224, " + labelAlpha.toFixed(3) + ")";
          ctx.fillText(d.ref.label.toUpperCase(), d.sx, d.sy - Math.max(14, d.innerPx + 8));
        }
      }
      ctx.restore();
    }

    // C. World-anchored drifting wind & sound spores
    for (var s = 0; s < state.spores.length; s++) {
      var sp = state.spores[s];
      var angField = Math.sin(sp.rx * 0.004 + tSec * 0.35) + Math.cos(sp.ry * 0.004 - tSec * 0.28);
      sp.rx += Math.cos(angField + sp.phase) * sp.speed * 18 * dt;
      sp.ry += Math.sin(angField + sp.phase) * sp.speed * 18 * dt;

      // Wrap spores smoothly around camera's Z18 neighborhood so open-world roaming never runs out
      var dxW = sp.rx - relCamX;
      var dyW = sp.ry - relCamY;
      var spanW = Math.max(vw, vh) * z18Scale * 0.75;
      if (dxW > spanW) sp.rx -= spanW * 2;
      else if (dxW < -spanW) sp.rx += spanW * 2;
      if (dyW > spanW) sp.ry -= spanW * 2;
      else if (dyW < -spanW) sp.ry += spanW * 2;

      var sxp = cx + (sp.rx - relCamX) / z18Scale;
      var syp = cy + (sp.ry - relCamY) / z18Scale;
      var twinkle = 0.28 + 0.55 * (0.5 + 0.5 * Math.sin(tSec * 1.9 + sp.phase));
      ctx.beginPath();
      ctx.arc(sxp, syp, sp.size, 0, Math.PI * 2);
      if (isHerb) {
        ctx.fillStyle = sp.warm
          ? "rgba(179, 71, 34, " + (twinkle * 0.55).toFixed(3) + ")"
          : "rgba(36, 104, 88, " + (twinkle * 0.5).toFixed(3) + ")";
      } else {
        ctx.fillStyle = sp.warm
          ? "rgba(235, 182, 91, " + (twinkle * 0.68).toFixed(3) + ")"
          : "rgba(115, 218, 190, " + (twinkle * 0.62).toFixed(3) + ")";
      }
      ctx.fill();
    }

    // D. Walker's calligraphic ribbon wake & breathing lantern core
    if (state.entered && state.trail.length > 1) {
      ctx.save();
      for (var k = 0; k < state.trail.length - 1; k++) {
        var p0 = state.trail[k];
        var p1 = state.trail[k + 1];
        var x0 = cx + (p0.rx - relCamX) / z18Scale;
        var y0 = cy + (p0.ry - relCamY) / z18Scale;
        var x1 = cx + (p1.rx - relCamX) / z18Scale;
        var y1 = cy + (p1.ry - relCamY) / z18Scale;
        var fade = 1 - k / state.trail.length;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.strokeStyle = isHerb
          ? "rgba(179, 71, 34, " + (fade * 0.42).toFixed(3) + ")"
          : "rgba(235, 182, 91, " + (fade * 0.48).toFixed(3) + ")";
        ctx.lineWidth = 1 + fade * 2.2;
        ctx.lineCap = "round";
        ctx.stroke();
      }

      // Presence core at center of listening field
      var corePulse = 4.2 + Math.sin(tSec * 2.6) * 0.9 + (activeCount >= 2 ? 1.5 : 0);
      ctx.beginPath();
      ctx.arc(cx, cy, corePulse * 2.8, 0, Math.PI * 2);
      ctx.fillStyle = isHerb ? "rgba(179, 71, 34, 0.14)" : "rgba(235, 182, 91, 0.16)";
      ctx.fill();

      ctx.beginPath();
      ctx.arc(cx, cy, corePulse, 0, Math.PI * 2);
      ctx.fillStyle = isHerb ? "#b34722" : "#f3c778";
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  window.requestAnimationFrame(frame);
})();
