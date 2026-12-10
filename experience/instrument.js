/* ==========================================================================
   The Secret Cloud — First-Person Harmonic Field Instrument (instrument.js)
   Choreographs:
     1. Immediate aerial dive through real satellite clouds to the Trailhead
     2. Street-level arrival as gender-neutral painterly gloved hands lift the
        octagonal aged-brass & obsidian harmonic field diviner (dual-alpha WebP)
     3. Seamless zoom straight through the instrument's glass aperture until zero
        gloved fingers remain in view and the ornate etched inner bezel locks
        flush as the inner border of the user's phone / desktop screen
     4. Real-time WebGL 3D satellite Earth ground projection + Sobel topographic
        contours + billowing curl-noise aurora plumes + flowing 3D river of light
        + live camera optical edge-alchemy (AR Lens) & pure sculpted 3D light
        instrument mode (Device) + Cymatic Earth-Lens Astrolabe guidance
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

  // Exact normalized inner-aperture coordinates of experience/assets/wrist-artifact.webp
  var APERTURE = {
    u0: 0.38574,
    v0: 0.40820,
    u1: 0.61328,
    v1: 0.58887,
    uw: 0.22754,
    vh: 0.18066,
    uc: 0.49951,
    vc: 0.49854
  };

  // Deterministic 360° park tree silhouettes for street-bg-canvas during wrist lift
  var PARK_TREES = (function () {
    var arr = [];
    var seed = 4217;
    function rnd() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }
    for (var i = 0; i < 42; i++) {
      var ang = (i / 42) * Math.PI * 2 + (rnd() - 0.5) * 0.11;
      var dist = 7 + rnd() * 46;
      if (Math.abs(wrapAngle(ang - 3.92)) < 0.24 && dist < 24) dist += 22;
      arr.push({
        angle: wrapAngle(ang),
        dist: dist,
        height: 5.8 + rnd() * 7.4,
        crownW: 3.4 + rnd() * 5.0,
        swayPhase: rnd() * Math.PI * 2
      });
    }
    arr.sort(function (a, b) { return b.dist - a.dist; });
    return arr;
  })();

  // ---------------------------------------------------------------------------
  // WebGL First-Person 3D Real-Earth + Volumetric Sound-Light + AR Shader
  // ---------------------------------------------------------------------------
  var FP_VERT_SRC = [
    "attribute vec2 a_pos;",
    "varying vec2 v_uv;",
    "void main() {",
    "  v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);",
    "  gl_Position = vec4(a_pos, 0.0, 1.0);",
    "}"
  ].join("\n");

  var FP_FRAG_SRC = [
    "precision highp float;",
    "varying vec2 v_uv;",
    "uniform sampler2D u_earth;",
    "uniform sampler2D u_camTex;",
    "uniform vec2 u_res;",
    "uniform vec2 u_earthSpanM;",
    "uniform vec2 u_earthStep;",
    "uniform float u_time;",
    "uniform float u_heading;",
    "uniform float u_horizonY;",
    "uniform float u_arMix;",
    "uniform float u_camMix;",
    "uniform float u_camMirror;",
    "uniform float u_walkPhase;",
    "uniform vec4 u_drops[6];",     // x: relAngle, y: distM, z: gain, w: outerM
    "uniform vec3 u_dropHues[6];",  // rgb 0..1
    "uniform vec4 u_guide;",        // x: relAngle, y: distM, z: alignLock, w: innerM
    "uniform vec3 u_guideHue;",

    "float hash(vec2 p) {",
    "  p = fract(p * vec2(127.1, 311.7));",
    "  p += dot(p, p + 34.23);",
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
    "    p = rot * p * 2.04 + vec2(13.7, 29.3);",
    "    a *= 0.5;",
    "  }",
    "  return v;",
    "}",

    "float luma(vec3 c) {",
    "  return dot(c, vec3(0.299, 0.587, 0.114));",
    "}",

    "float wrapA(float a) {",
    "  return mod(a + 3.14159265, 6.2831853) - 3.14159265;",
    "}",

    "void main() {",
    "  float aspect = u_res.x / max(1.0, u_res.y);",
    "  float fovTan = 0.6745;", // tan(34 deg)
    "  float xNorm = (v_uv.x - 0.5) * 2.0;",
    "  float viewAng = atan(xNorm * fovTan);",
    "  float worldAz = u_heading + viewAng;",
    "  float dy = v_uv.y - u_horizonY;",

    "  // ---- 1. SKY & LIVE CAMERA OPTICAL LAYER (AR LENS vs OBSIDIAN DEVICE) ----",
    "  float skyT = clamp(-dy / max(0.08, u_horizonY), 0.0, 1.0);",
    "  vec3 arSky = mix(vec3(0.095, 0.205, 0.228), vec3(0.022, 0.045, 0.068), pow(skyT, 0.72));",

    "  // Subtle world-locked celestial spores & high nocturnal aurora curtains",
    "  vec2 skyCoord = vec2(worldAz * 2.6, dy * 6.5);",
    "  float aurN = fbm(vec2(worldAz * 1.8 + u_time * 0.04, dy * 4.2 - u_time * 0.07));",
    "  float aurCurtain = smoothstep(0.46, 0.84, aurN) * smoothstep(0.0, 0.34, -dy) * (1.0 - smoothstep(0.24, 0.52, -dy));",
    "  vec3 aurTint = mix(vec3(0.24, 0.74, 0.62), u_guideHue, 0.45 + 0.35 * sin(worldAz * 2.0 + u_time * 0.4));",
    "  arSky += aurCurtain * aurTint * 0.24;",

    "  // Organic jittered sub-pixel pinpoint stars (zero square grid blocks)",
    "  vec2 sc = vec2(worldAz * 19.3, dy * 38.0);",
    "  vec2 si = floor(sc);",
    "  vec2 sf = fract(sc) - 0.5;",
    "  float sh = hash(si * vec2(1.37, 2.91) + 0.13);",
    "  vec2 sJit = (vec2(hash(si + 7.13), hash(si + 19.37)) - 0.5) * 0.62;",
    "  float sDist = length((sf - sJit) * vec2(1.0, 1.15));",
    "  float starTw = 0.45 + 0.55 * sin(u_time * 1.8 + sh * 43.0);",
    "  float pinpoint = smoothstep(0.095, 0.015, sDist) * step(0.915, sh) * smoothstep(0.05, 0.25, -dy);",
    "  arSky += pinpoint * starTw * vec3(0.95, 0.87, 0.68) * 0.72;",

    "  // Layered parallax botanical tree-canopy silhouettes along the Guthrie horizon",
    "  float farTreeH = 0.025 + 0.022 * fbm(vec2(worldAz * 4.5, 1.7)) + 0.012 * sin(worldAz * 7.0);",
    "  float nearSway = sin(u_time * 0.65 + worldAz * 3.0) * 0.004;",
    "  float trailClear = 1.0 - 0.58 * exp(-pow(wrapA(viewAng - u_guide.x) * 2.6, 2.0));",
    "  float midTreeH = (0.048 + 0.068 * pow(fbm(vec2(worldAz * 7.2 + nearSway, 4.3)), 1.35)) * trailClear;",
    "  float inFarCanopy = smoothstep(-farTreeH - 0.008, -farTreeH + 0.006, dy) * (1.0 - smoothstep(0.004, 0.02, dy));",
    "  float inMidCanopy = smoothstep(-midTreeH - 0.012, -midTreeH + 0.010, dy) * (1.0 - smoothstep(0.006, 0.028, dy));",
    "  float leafTex = fbm(vec2(worldAz * 26.0, dy * 42.0));",
    "  vec3 canopyCol = mix(vec3(0.035, 0.075, 0.082), vec3(0.085, 0.195, 0.178), leafTex);",
    "  arSky = mix(arSky, vec3(0.042, 0.085, 0.098), inFarCanopy * 0.85);",
    "  arSky = mix(arSky, canopyCol, inMidCanopy * 0.92);",

    "  // Live camera optical edge-alchemy when user activates Live Camera",
    "  if (u_camMix > 0.01) {",
    "    vec2 camUv = vec2(u_camMirror > 0.5 ? 1.0 - v_uv.x : v_uv.x, v_uv.y);",
    "    vec2 cStep = 1.5 / max(u_res, vec2(1.0));",
    "    vec3 camC = texture2D(u_camTex, camUv).rgb;",
    "    float cE = luma(texture2D(u_camTex, clamp(camUv + vec2(cStep.x, 0.0), 0.001, 0.999)).rgb);",
    "    float cW = luma(texture2D(u_camTex, clamp(camUv - vec2(cStep.x, 0.0), 0.001, 0.999)).rgb);",
    "    float cS = luma(texture2D(u_camTex, clamp(camUv + vec2(0.0, cStep.y), 0.001, 0.999)).rgb);",
    "    float cN = luma(texture2D(u_camTex, clamp(camUv - vec2(0.0, cStep.y), 0.001, 0.999)).rgb);",
    "    float camEdge = clamp(length(vec2(cE - cW, cS - cN)) * 3.6, 0.0, 1.0);",
    "    vec3 camGrade = pow(clamp(camC, 0.0, 1.0), vec3(1.06, 0.98, 0.94)) * vec3(0.74, 0.86, 0.88);",
    "    camGrade += smoothstep(0.10, 0.45, camEdge) * mix(vec3(0.32, 0.80, 0.68), u_guideHue, 0.5) * 0.42;",
    "    arSky = mix(arSky, camGrade, u_camMix);",
    "  }",

    "  // Pure Device Mode obsidian-phosphor void",
    "  float hBand = exp(-abs(dy) * 11.0);",
    "  vec3 devVoid = vec3(0.016, 0.030, 0.041) + hBand * mix(vec3(0.04, 0.13, 0.13), u_guideHue * 0.16, 0.45);",
    "  vec3 col = mix(devVoid, arSky, u_arMix);",

    "  // ---- 2. 3D PERSPECTIVE REAL SATELLITE EARTH GROUND UNDERLAY ----",
    "  float isGround = smoothstep(-0.006, 0.016, dy);",
    "  float eyeH = 1.65 + sin(u_walkPhase) * 0.035;",
    "  float safeDy = max(dy, 0.009);",
    "  float zFwd = min(135.0, eyeH / (safeDy * 1.75));",
    "  float xRight = xNorm * fovTan * zFwd;",
    "  float groundFog = exp(-zFwd * 0.021);",

    "  if (isGround > 0.005) {",
    "    float sinH = sin(u_heading);",
    "    float cosH = cos(u_heading);",
    "    float eastM = xRight * cosH + zFwd * sinH;",
    "    float northM = -xRight * sinH + zFwd * cosH;",
    "    vec2 eUv = vec2(0.5 + eastM / u_earthSpanM.x, 0.5 - northM / u_earthSpanM.y);",
    "    vec2 cUv = clamp(eUv, vec2(0.004), vec2(0.996));",

    "    vec3 e0 = texture2D(u_earth, cUv).rgb;",
    "    vec3 eN = texture2D(u_earth, clamp(cUv + vec2(0.0, -1.5) * u_earthStep, 0.002, 0.998)).rgb;",
    "    vec3 eS = texture2D(u_earth, clamp(cUv + vec2(0.0,  1.5) * u_earthStep, 0.002, 0.998)).rgb;",
    "    vec3 eE = texture2D(u_earth, clamp(cUv + vec2( 1.5, 0.0) * u_earthStep, 0.002, 0.998)).rgb;",
    "    vec3 eW = texture2D(u_earth, clamp(cUv + vec2(-1.5, 0.0) * u_earthStep, 0.002, 0.998)).rgb;",
    "    vec3 satAvg = (e0 * 2.0 + eN + eS + eE + eW) / 6.0;",
    "    float satLum = luma(satAvg);",
    "    float satEdge = clamp(length(vec2(luma(eE) - luma(eW), luma(eS) - luma(eN))) * 4.2, 0.0, 1.0);",
    "    float contour = smoothstep(0.09, 0.38, satEdge);",

    "    float greenDom = satAvg.g - max(satAvg.r * 0.93, satAvg.b * 0.90);",
    "    float foliage = smoothstep(-0.01, 0.075, greenDom);",
    "    float sunClearing = smoothstep(0.36, 0.74, satLum) * (1.0 - foliage * 0.55);",
    "    float mistN = fbm(vec2(eastM, northM) * 0.085 + vec2(u_time * 0.14, -u_time * 0.09));",
    "    float nearDetail = (fbm(vec2(eastM, northM) * 1.9) - 0.5) * (1.0 - smoothstep(2.0, 20.0, zFwd));",

    "    // AR Lens Ground: Bioluminescent real-Earth watercolor + glowing Sobel terrain contours + near-field botanical grain",
    "    vec3 arGround = mix(vec3(0.028, 0.062, 0.074), vec3(0.085, 0.225, 0.202), clamp(foliage * 0.75 + satLum * 0.35 + nearDetail * 0.38, 0.0, 1.0));",
    "    arGround = mix(arGround, satAvg * vec3(0.82, 0.96, 0.90), 0.34 * groundFog);",
    "    arGround = mix(arGround, vec3(0.18, 0.24, 0.23), sunClearing * 0.42);",
    "    arGround += contour * mix(vec3(0.24, 0.68, 0.58), vec3(0.92, 0.72, 0.38), sunClearing + 0.25) * (0.34 + 0.26 * smoothstep(3.0, 14.0, zFwd)) * groundFog;",
    "    arGround += smoothstep(0.46, 0.82, mistN) * vec3(0.14, 0.34, 0.32) * 0.22 * groundFog;",

    "    if (u_camMix > 0.01) {",
    "      // In live camera AR, weave glowing Earth topographic contours & mist over real floor",
    "      vec3 camFloor = arSky;",
    "      arGround = mix(camFloor, camFloor + contour * u_guideHue * 0.58 + arGround * 0.35, 0.82);",
    "    }",

    "    // Device Mode Ground: Sculpted 3D phosphor topographic isolines driven by real satellite relief",
    "    float reliefPhase = satLum * 22.0 + mistN * 3.8 + zFwd * 0.32;",
    "    float isoLine = smoothstep(0.82, 0.99, 0.5 + 0.5 * cos(reliefPhase));",
    "    float gridR = smoothstep(0.91, 0.995, 0.5 + 0.5 * cos(zFwd * 1.15 - u_time * 0.9));",
    "    vec3 devGround = vec3(0.015, 0.028, 0.036);",
    "    devGround += (contour * 0.62 + isoLine * 0.34 + gridR * 0.16) * mix(vec3(0.22, 0.68, 0.58), u_guideHue, 0.36) * groundFog;",

    "    vec3 groundMix = mix(devGround, arGround, u_arMix);",
    "    groundMix = mix(mix(devVoid, arSky * 0.72, u_arMix), groundMix, groundFog);",
    "    col = mix(col, groundMix, isGround);",
    "  }",

    "  // ---- 3. SINUOUS 3D RIVER OF LIGHT GUIDING FROM FEET TO TARGET SOUND ----",
    "  if (isGround > 0.01 && u_guide.y > 1.2) {",
    "    float rG = length(vec2(xRight, zFwd));",
    "    if (rG < u_guide.y + 4.0) {",
    "      float aG = atan(xRight, max(0.05, zFwd));",
    "      float reach = clamp(rG / max(3.5, min(34.0, u_guide.y * 0.88)), 0.0, 1.0);",
    "      float meander = sin(rG * 0.34 - u_time * 2.1) * 0.042 * (1.0 - reach * 0.5);",
    "      float targetAng = u_guide.x * pow(reach, 0.78) + meander;",
    "      float dLateralM = abs(wrapA(aG - targetAng)) * rG;",
    "      float ribbonCore = exp(-dLateralM * 2.35);",
    "      float ribbonHalo = exp(-dLateralM * 0.62);",
    "      float pulseWave = 0.55 + 0.45 * sin(rG * 0.92 - u_time * 4.8);",
    "      float endFade = 1.0 - smoothstep(u_guide.y * 0.85, u_guide.y + 3.5, rG);",
    "      float nearFade = smoothstep(0.65, 2.2, rG);",
    "      float riverMask = endFade * nearFade * groundFog * (0.72 + 0.28 * u_guide.z);",
    "      vec3 riverCol = mix(u_guideHue, vec3(1.0, 0.96, 0.86), ribbonCore * (0.55 + 0.45 * pulseWave));",
    "      col += riverCol * (ribbonCore * (0.55 + 0.42 * pulseWave) + ribbonHalo * 0.24) * riverMask * isGround;",
    "    }",
    "  }",

    "  // ---- 4. VOLUMETRIC GPU CURL-NOISE AURORA PLUMES & CYMATIC GROUND WAVES ----",
    "  for (int i = 0; i < 6; i++) {",
    "    vec4 dr = u_drops[i];",
    "    vec3 dHue = u_dropHues[i];",
    "    if (dr.w > 1.0) {",
    "      float relA = dr.x;",
    "      float distM = max(1.5, dr.y);",
    "      float gain = dr.z;",
    "      float inFront = smoothstep(-1.55, -0.95, -abs(relA));",

    "      // 4A. Ground-plane 3D cymatic standing rings around the drop's real GPS point",
    "      if (isGround > 0.02 && inFront > 0.01) {",
    "        vec2 dropGround = vec2(sin(relA), cos(relA)) * distM;",
    "        float dToDrop = length(vec2(xRight, zFwd) - dropGround);",
    "        float ringEnv = (1.0 - smoothstep(0.0, min(32.0, dr.w * 0.65), dToDrop)) * groundFog;",
    "        float cymatic = smoothstep(0.52, 0.98, 0.5 + 0.5 * sin(dToDrop * 1.45 - u_time * 3.6));",
    "        float corePool = exp(-dToDrop * 0.34);",
    "        col += dHue * (cymatic * 0.32 + corePool * 0.55) * ringEnv * isGround;",
    "      }",

    "      // 4B. Billowing vertical harmonic aurora column rising from ground into sky",
    "      float angDiff = wrapA(viewAng - relA);",
    "      float groundAnchorDy = (eyeH / max(2.2, distM * max(0.25, cos(relA)))) * 0.57;",
    "      float plumeBaseY = u_horizonY + min(0.36, groundAnchorDy);",
    "      float plumeHeight = clamp(5.8 / pow(distM, 0.68), 0.16, 0.62);",
    "      float halfWidthAng = clamp(2.35 / pow(distM, 0.78), 0.022, 0.24);",

    "      float vFrac = (plumeBaseY - v_uv.y) / max(0.05, plumeHeight);",
    "      if (vFrac > -0.18 && vFrac < 1.25 && abs(angDiff) < halfWidthAng * 3.6 && cos(relA) > 0.05) {",
    "        float curl = fbm(vec2(angDiff / halfWidthAng * 1.4, vFrac * 3.4 + u_time * 0.58 + float(i) * 2.1)) - 0.5;",
    "        float swayedAng = angDiff + curl * halfWidthAng * (0.28 + 0.75 * clamp(vFrac, 0.0, 1.0));",
    "        float xGauss = exp(-pow(swayedAng / halfWidthAng, 2.0) * 1.65);",
    "        float xWide = exp(-pow(angDiff / (halfWidthAng * 2.2), 2.0));",
    "        float yEnv = smoothstep(-0.14, 0.06, vFrac) * (1.0 - smoothstep(0.28, 1.18, vFrac));",
    "        float striation = 0.68 + 0.32 * sin(vFrac * 18.0 - u_time * 4.2 + curl * 6.0);",
    "        float distAtten = clamp(1.18 - distM / 210.0, 0.26, 1.0);",

    "        vec3 plumeCore = mix(dHue, vec3(1.0, 0.96, 0.88), xGauss * 0.62);",
    "        col += plumeCore * xGauss * yEnv * striation * distAtten * 0.78;",
    "        col += dHue * xWide * yEnv * distAtten * 0.26;",

    "        // In pure Device Mode, project dramatic 3D volumetric god-ray shafts toward listener",
    "        float devBeam = (1.0 - u_arMix) * xWide * exp(-abs(dy) * 3.6) * distAtten;",
    "        col += dHue * devBeam * 0.32;",
    "      }",

    "      // 4C. Immersive harmonic aurora wrap when physically standing inside a sound drop",
    "      if (gain > 0.15) {",
    "        float edgeBloom = smoothstep(0.18, 0.85, length(v_uv - 0.5) * 1.35);",
    "        float shimmer = 0.5 + 0.5 * sin(worldAz * 4.0 + u_time * 1.8 + float(i));",
    "        col += dHue * gain * edgeBloom * (0.09 + 0.09 * shimmer);",
    "      }",
    "    }",
    "  }",

    "  // ---- 5. PERIPHERAL DIRECTIONAL AURORA WHEN TARGET IS TO YOUR LEFT OR RIGHT ----",
    "  float offAxis = clamp((abs(u_guide.x) - 0.34) / 1.35, 0.0, 1.0);",
    "  if (offAxis > 0.01) {",
    "    float sideMask = u_guide.x < 0.0 ? (1.0 - smoothstep(0.0, 0.22, v_uv.x)) : smoothstep(0.78, 1.0, v_uv.x);",
    "    float sideWave = 0.65 + 0.35 * sin(v_uv.y * 9.0 - u_time * 3.4);",
    "    col += u_guideHue * sideMask * offAxis * sideWave * 0.34;",
    "  }",

    "  // Subtle optical glass vignette",
    "  float vig = 1.0 - smoothstep(0.45, 0.96, length((v_uv - 0.5) * vec2(1.05, 1.0)));",
    "  col *= (0.76 + 0.24 * vig);",
    "  // Gentle filmic tone curve so stacked aurora highlights stay creamy instead of clipping",
    "  col = col / (1.0 + col * 0.28);",
    "  gl_FragColor = vec4(clamp(col * 1.16, 0.0, 1.0), 1.0);",
    "}"
  ].join("\n");

  function createFPShaderRenderer(canvas) {
    var gl = canvas.getContext("webgl", { alpha: false, antialias: false, preserveDrawingBuffer: false });
    if (!gl) return null;

    function compile(type, src) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        console.warn("FP shader compile error:", gl.getShaderInfoLog(sh));
        return null;
      }
      return sh;
    }

    var vs = compile(gl.VERTEX_SHADER, FP_VERT_SRC);
    var fs = compile(gl.FRAGMENT_SHADER, FP_FRAG_SRC);
    if (!vs || !fs) return null;

    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn("FP shader link error:", gl.getProgramInfoLog(prog));
      return null;
    }
    gl.useProgram(prog);

    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    var aPos = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    function makeTex() {
      var t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([10, 22, 24, 255]));
      return t;
    }

    var earthTex = makeTex();
    var camTex = makeTex();

    var locs = {
      earth: gl.getUniformLocation(prog, "u_earth"),
      camTex: gl.getUniformLocation(prog, "u_camTex"),
      res: gl.getUniformLocation(prog, "u_res"),
      earthSpanM: gl.getUniformLocation(prog, "u_earthSpanM"),
      earthStep: gl.getUniformLocation(prog, "u_earthStep"),
      time: gl.getUniformLocation(prog, "u_time"),
      heading: gl.getUniformLocation(prog, "u_heading"),
      horizonY: gl.getUniformLocation(prog, "u_horizonY"),
      arMix: gl.getUniformLocation(prog, "u_arMix"),
      camMix: gl.getUniformLocation(prog, "u_camMix"),
      camMirror: gl.getUniformLocation(prog, "u_camMirror"),
      walkPhase: gl.getUniformLocation(prog, "u_walkPhase"),
      drops: gl.getUniformLocation(prog, "u_drops[0]"),
      dropHues: gl.getUniformLocation(prog, "u_dropHues[0]"),
      guide: gl.getUniformLocation(prog, "u_guide"),
      guideHue: gl.getUniformLocation(prog, "u_guideHue")
    };

    var dropVec = new Float32Array(24);
    var hueVec = new Float32Array(18);
    var lastEarthSeq = -1;

    function syncSize(cssW, cssH, dpr) {
      var capDpr = Math.min(dpr, 1.65);
      var tw = Math.max(160, Math.round(cssW * capDpr));
      var th = Math.max(160, Math.round(cssH * capDpr));
      if (Math.abs(canvas.width - tw) > 2 || Math.abs(canvas.height - th) > 2) {
        canvas.width = tw;
        canvas.height = th;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    }

    function render(params) {
      gl.useProgram(prog);

      var eW = 512, eH = 512;
      if (params.earthSurface && params.earthSurface.canvas) {
        var ec = params.earthSurface.canvas;
        eW = Math.max(1, ec.width);
        eH = Math.max(1, ec.height);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, earthTex);
        if (params.earthSurface.seq !== lastEarthSeq) {
          try {
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ec);
            lastEarthSeq = params.earthSurface.seq;
          } catch (_) {}
        }
      }

      if (params.camMix > 0.01 && params.video && params.video.readyState >= 2 && params.video.videoWidth > 0) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, camTex);
        try {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, params.video);
        } catch (_) {}
      }

      gl.uniform1i(locs.earth, 0);
      gl.uniform1i(locs.camTex, 1);
      gl.uniform2f(locs.res, params.w, params.h);
      gl.uniform2f(
        locs.earthSpanM,
        params.earthSurface ? params.earthSurface.spanEastM : 320,
        params.earthSurface ? params.earthSurface.spanNorthM : 320
      );
      gl.uniform2f(locs.earthStep, 1 / eW, 1 / eH);
      gl.uniform1f(locs.time, params.time);
      gl.uniform1f(locs.heading, params.heading);
      gl.uniform1f(locs.horizonY, params.horizonY);
      gl.uniform1f(locs.arMix, params.arMix);
      gl.uniform1f(locs.camMix, params.camMix);
      gl.uniform1f(locs.camMirror, params.camMirror ? 1.0 : 0.0);
      gl.uniform1f(locs.walkPhase, params.walkPhase);

      dropVec.fill(0);
      hueVec.fill(0);
      var list = params.drops || [];
      for (var i = 0; i < Math.min(6, list.length); i++) {
        var d = list[i];
        dropVec[i * 4] = d.relAngle;
        dropVec[i * 4 + 1] = d.distM;
        dropVec[i * 4 + 2] = d.gain;
        dropVec[i * 4 + 3] = d.ref.outerM || 56;
        hueVec[i * 3] = d.hue[0] / 255;
        hueVec[i * 3 + 1] = d.hue[1] / 255;
        hueVec[i * 3 + 2] = d.hue[2] / 255;
      }
      gl.uniform4fv(locs.drops, dropVec);
      gl.uniform3fv(locs.dropHues, hueVec);

      var g = params.guide;
      if (g) {
        var align = clamp(1 - Math.abs(g.relAngle) / 0.45, 0, 1);
        gl.uniform4f(locs.guide, g.relAngle, g.distM, align, g.ref.innerM || 15);
        gl.uniform3f(locs.guideHue, g.hue[0] / 255, g.hue[1] / 255, g.hue[2] / 255);
      } else {
        gl.uniform4f(locs.guide, 0, 0, 0, 15);
        gl.uniform3f(locs.guideHue, 0.92, 0.71, 0.36);
      }

      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    return { syncSize: syncSize, render: render };
  }

  // ---------------------------------------------------------------------------
  // Main First-Person Instrument Controller
  // ---------------------------------------------------------------------------
  window.createFirstPersonInstrument = function (bridge) {
    var fpLayer = document.getElementById("fp-layer");
    var streetCanvas = document.getElementById("street-bg-canvas");
    var streetCtx = streetCanvas.getContext("2d");
    var deviceWin = document.getElementById("device-window");
    var deviceGlCanvas = document.getElementById("device-gl-canvas");
    var deviceCanvas = document.getElementById("device-canvas");
    var devCtx = deviceCanvas.getContext("2d");
    var wristIllust = document.getElementById("wrist-illust");
    var arVideo = document.getElementById("ar-video");

    var exitSkyBtn = document.getElementById("fp-exit-sky");
    var headingText = document.getElementById("fp-heading-text");
    var modeArBtn = document.getElementById("mode-ar-btn");
    var modeDevBtn = document.getElementById("mode-device-btn");
    var arCamBtn = document.getElementById("ar-cam-btn");
    var arFlipBtn = document.getElementById("ar-flip-btn");
    var compassBtn = document.getElementById("fp-compass-btn");
    var targetNameEl = document.getElementById("fp-target-name");
    var targetDistEl = document.getElementById("fp-target-dist");
    var targetWarmthEl = document.getElementById("fp-target-warmth");
    var walkBtn = document.getElementById("fp-walk-btn");
    var walkLabel = document.getElementById("fp-walk-label");
    var guideBtn = document.getElementById("fp-guide-btn");
    var guideLabel = document.getElementById("fp-guide-label");
    var poemWhisper = document.getElementById("fp-poem-whisper");
    var poemEyebrow = document.getElementById("fp-poem-eyebrow");
    var poemTitle = document.getElementById("fp-poem-title");
    var poemLine = document.getElementById("fp-poem-line");
    var pipBtns = Array.prototype.slice.call(document.querySelectorAll(".fp-pip"));

    var glRenderer = deviceGlCanvas ? createFPShaderRenderer(deviceGlCanvas) : null;

    var fp = {
      active: false,
      phase: "idle", // "diving" | "wrist" | "zooming" | "locked"
      phaseStart: 0,
      lockedAt: 0,
      mode: "ar",
      arMixCurrent: 1.0,
      camMixCurrent: 0.0,
      heading: (224 * Math.PI) / 180,
      vHeading: 0,
      pitch: 0,
      vPitch: 0,
      walkingHeld: false,
      autoGuide: true,
      tunedDropIdx: 1, // Tune to II. Cottonwood Creek Pad first upon entering at Trailhead
      dwellTimer: 0,
      lastManualLookAt: -99999,
      lastWhisperDrop: null,
      whisperHideAt: 0,
      walkCycle: 0,
      vw: window.innerWidth,
      vh: window.innerHeight,
      dpr: Math.min(window.devicePixelRatio || 1, 2),
      camActive: false,
      camFacing: "environment",
      camStream: null,
      motionActive: false,
      chaptersRef: [],
      keys: {}
    };

    function resize() {
      fp.vw = window.innerWidth;
      fp.vh = window.innerHeight;
      fp.dpr = Math.min(window.devicePixelRatio || 1, 2);
      streetCanvas.width = Math.max(1, Math.round(fp.vw * fp.dpr));
      streetCanvas.height = Math.max(1, Math.round(fp.vh * fp.dpr));
      if (fp.phase === "locked") {
        syncCanvases(fp.vw, fp.vh);
      }
    }
    window.addEventListener("resize", resize, { passive: true });

    function syncCanvases(cssW, cssH) {
      var capW = Math.min(fp.vw, Math.max(180, cssW));
      var capH = Math.min(fp.vh, Math.max(180, cssH));
      var tw = Math.round(capW * fp.dpr);
      var th = Math.round(capH * fp.dpr);
      if (Math.abs(deviceCanvas.width - tw) > 2 || Math.abs(deviceCanvas.height - th) > 2) {
        deviceCanvas.width = tw;
        deviceCanvas.height = th;
      }
      if (glRenderer) {
        glRenderer.syncSize(capW, capH, fp.dpr);
      }
    }

    // Position the dual-alpha painted gloved wrist & brass housing around #device-window
    // with 100% 1:1 undistorted proportions and zero sub-pixel seam
    function placeWristPortal(imgSize, cx, cy, rotX, rotZ, padFrac, radiusPx) {
      var apW = imgSize * APERTURE.uw;
      var apH = imgSize * APERTURE.vh;
      var pad = imgSize * padFrac;
      var winW = apW + pad * 2;
      var winH = apH + pad * 2;
      var left = cx - winW * 0.5;
      var top = cy - winH * 0.5;

      deviceWin.style.left = left.toFixed(1) + "px";
      deviceWin.style.top = top.toFixed(1) + "px";
      deviceWin.style.width = winW.toFixed(1) + "px";
      deviceWin.style.height = winH.toFixed(1) + "px";
      deviceWin.style.borderRadius = radiusPx.toFixed(1) + "px";
      deviceWin.style.transform =
        "rotateX(" + rotX.toFixed(2) + "deg) rotateZ(" + rotZ.toFixed(2) + "deg)";

      if (wristIllust) {
        var imgLeft = pad - APERTURE.u0 * imgSize;
        var imgTop = pad - APERTURE.v0 * imgSize;
        wristIllust.style.width = imgSize.toFixed(1) + "px";
        wristIllust.style.height = imgSize.toFixed(1) + "px";
        wristIllust.style.left = imgLeft.toFixed(1) + "px";
        wristIllust.style.top = imgTop.toFixed(1) + "px";
      }

      syncCanvases(winW, winH);
    }

    // -------------------------------------------------------------------------
    // Poetic Field-Note Whisper & Sound-Drop Tuning Pips
    // -------------------------------------------------------------------------
    function showDropWhisper(drop, durationSec) {
      if (!drop || !poemWhisper) return;
      if (drop.eyebrow && poemEyebrow) poemEyebrow.textContent = drop.eyebrow;
      if (drop.title && poemTitle) poemTitle.textContent = drop.title;
      if (drop.line && poemLine) poemLine.textContent = drop.line;
      poemWhisper.classList.add("is-visible");
      fp.whisperHideAt = performance.now() + (durationSec || 5.2) * 1000;
    }

    function syncPipHighlight(activeDrop, allDrops) {
      for (var i = 0; i < pipBtns.length; i++) {
        var d = allDrops[i];
        pipBtns[i].classList.toggle("is-tuned", Boolean(d && activeDrop && d === activeDrop));
      }
    }

    function setAutoGuide(on) {
      fp.autoGuide = on;
      if (guideBtn) {
        guideBtn.setAttribute("aria-pressed", on ? "true" : "false");
      }
      if (guideLabel) {
        guideLabel.textContent = on ? "Guiding" : "Guide Me";
      }
    }

    if (guideBtn) {
      guideBtn.addEventListener("click", function () {
        fp.lastManualLookAt = -99999;
        setAutoGuide(!fp.autoGuide);
      });
    }

    pipBtns.forEach(function (btn, idx) {
      btn.addEventListener("click", function () {
        fp.tunedDropIdx = idx;
        fp.dwellTimer = 0;
        fp.lastManualLookAt = -99999;
        setAutoGuide(true);
        if (fp.chaptersRef[idx]) {
          fp.lastWhisperDrop = fp.chaptersRef[idx];
          showDropWhisper(fp.chaptersRef[idx], 4.8);
        }
      });
    });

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
        arCamBtn.textContent = "Twilight Lens (No Cam)";
        setTimeout(function () {
          if (!fp.camActive) arCamBtn.textContent = "\u25C9 Live Camera";
        }, 2400);
      });
    }

    arCamBtn.addEventListener("click", function () {
      if (fp.camActive) stopCamera();
      else startCamera(fp.camFacing);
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
        fp.heading = wrapAngle(fp.heading + wrapAngle(targetRad - fp.heading) * 0.22);
        fp.lastManualLookAt = performance.now();
      }
      if (typeof e.beta === "number") {
        var targetPitch = clamp((e.beta - 78) * -0.011, -0.32, 0.32);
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
    function enterFromTrailhead(aimDrop, chaptersList) {
      if (fp.active) return;
      fp.active = true;
      fp.phase = "diving";
      fp.phaseStart = performance.now();
      fp.vHeading = 0;
      fp.vPitch = 0;
      fp.pitch = 0.03;
      fp.dwellTimer = 0;
      fp.lastManualLookAt = -99999;
      fp.chaptersRef = chaptersList || [];
      fp.tunedDropIdx = fp.chaptersRef.length > 1 ? 1 : 0;
      fp.lastWhisperDrop = null;
      setAutoGuide(true);

      if (aimDrop) {
        var pos = bridge.getPosition();
        var dN = (aimDrop.lat - pos.lat) * 111320;
        var dE = (aimDrop.lon - pos.lon) * 111320 * Math.cos((pos.lat * Math.PI) / 180);
        if (Math.hypot(dE, dN) > 1) {
          fp.heading = Math.atan2(dE, dN);
        }
      }

      if (poemWhisper) poemWhisper.classList.remove("is-visible");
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
      walkBtn.classList.remove("is-walking");
      if (poemWhisper) poemWhisper.classList.remove("is-visible");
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
    // 360° Drag Look, Tap-Beacon-to-Tune & Manual Stride Controls
    // -------------------------------------------------------------------------
    var dragId = null;
    var lastX = 0;
    var lastY = 0;
    var dragDist = 0;
    var lastProjectedDrops = [];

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
      if (dragDist > 4) {
        fp.lastManualLookAt = performance.now();
      }
      fp.vHeading = -dx * 0.0046;
      fp.heading = wrapAngle(fp.heading + fp.vHeading);
      fp.vPitch = dy * 0.0022;
      fp.pitch = clamp(fp.pitch + fp.vPitch, -0.30, 0.30);
    });

    function releaseLook(e) {
      if (e.pointerId !== dragId) return;
      dragId = null;
      if (dragDist < 10 && fp.phase === "locked") {
        var rect = deviceCanvas.getBoundingClientRect();
        var tx = e.clientX - rect.left;
        var ty = e.clientY - rect.top;
        var picked = pickDropAtPoint(tx, ty);
        if (picked) {
          var idx = fp.chaptersRef.indexOf(picked);
          if (idx >= 0) fp.tunedDropIdx = idx;
          fp.dwellTimer = 0;
          fp.lastManualLookAt = -99999;
          setAutoGuide(true);
          fp.lastWhisperDrop = picked;
          showDropWhisper(picked, 4.8);
        }
      }
    }
    deviceCanvas.addEventListener("pointerup", releaseLook);
    deviceCanvas.addEventListener("pointercancel", releaseLook);

    deviceCanvas.addEventListener("wheel", function (e) {
      if (!fp.active || fp.phase !== "locked") return;
      e.preventDefault();
      fp.lastManualLookAt = performance.now();
      stepForwardMeters(-e.deltaY * 0.025);
    }, { passive: false });

    function setWalkHeld(on) {
      fp.walkingHeld = on;
      walkBtn.classList.toggle("is-walking", on);
      walkLabel.textContent = on ? "Striding..." : "Hold to Stride";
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
      fp.walkCycle += Math.abs(meters) * 2.15;
    }

    function pickDropAtPoint(x, y) {
      for (var i = 0; i < lastProjectedDrops.length; i++) {
        var p = lastProjectedDrops[i];
        if (p.rx !== undefined && Math.hypot(x - p.rx, y - p.ry) < 22) return p.ref;
        if (p.inFront && Math.abs(x - p.sx) < 48 && y > p.topY - 24 && y < p.groundY + 24) return p.ref;
      }
      return null;
    }

    // -------------------------------------------------------------------------
    // 60fps Frame Update: Choreography + Guided Walk + WebGL + Cymatic Astrolabe
    // -------------------------------------------------------------------------
    function update(now, dt, allDrops) {
      if (!fp.active) return false;
      var tSec = now * 0.001;
      var elapsed = (now - fp.phaseStart) * 0.001;
      fp.chaptersRef = allDrops;

      var vw = fp.vw;
      var vh = fp.vh;
      // Resting wrist geometry guarantees bottom of waxed cuffs extends below viewport edge
      var cyWrist = vh * (vw < 640 ? 0.635 : 0.56);
      var minCuffSize = (vh - cyWrist + 22) / (1 - APERTURE.vc);
      var imgSize0 = Math.max(minCuffSize, clamp(Math.min(vw * 1.04, vh * 0.92), 480, 760));

      var streetPitch = fp.pitch;
      var showStreetBg = false;

      if (fp.phase === "diving") {
        // 0.0s .. 1.05s: Plunge through clouds into street-level Trailhead
        showStreetBg = true;
        var fade = clamp((elapsed - 0.38) / 0.58, 0, 1);
        fpLayer.style.opacity = fade.toFixed(3);
        placeWristPortal(imgSize0 * 0.94, vw * 0.5, vh + imgSize0 * 0.48, 28, -5.5, 0.016, 22);

        if (elapsed >= 1.05) {
          fp.phase = "wrist";
          fp.phaseStart = now;
          fpLayer.style.opacity = "1";
          document.body.classList.add("is-fp");
          document.body.classList.remove("is-diving");
        }
      } else if (fp.phase === "wrist") {
        // 0.0s .. 1.72s: Gaze tilts down as gloved hands lift the brass harmonic diviner
        showStreetBg = true;
        var liftT = easeOutQuart(clamp(elapsed / 1.18, 0, 1));
        var leanIn = clamp((elapsed - 0.85) / 0.87, 0, 1) * 0.06;
        var breathY = Math.sin(tSec * 2.5) * 2.4 * liftT;
        streetPitch = lerp(0.03, -0.22, liftT);

        var curCy = lerp(vh + imgSize0 * 0.42, cyWrist, liftT) + breathY;
        var rotX = lerp(28, 12, liftT);
        var rotZ = lerp(-5.5, -1.4, liftT);
        placeWristPortal(imgSize0 * (1 + leanIn), vw * 0.5, curCy, rotX, rotZ, 0.016, 22);

        if (elapsed >= 1.72) {
          fp.phase = "zooming";
          fp.phaseStart = now;
        }
      } else if (fp.phase === "zooming") {
        // 0.0s .. 1.22s: Phone zooms straight into the glass aperture; gloved fingers sweep off all 4 screen edges
        showStreetBg = true;
        var zt = easeInOutCubic(clamp(elapsed / 1.22, 0, 1));
        var imgSize1 = Math.max(vw / APERTURE.uw, vh / APERTURE.vh) * 1.14;
        var curImg = lerp(imgSize0 * 1.06, imgSize1, zt);
        var zoomCy = lerp(cyWrist, vh * 0.5, zt);
        var zRotX = lerp(12, 0, zt);
        var zRotZ = lerp(-1.4, 0, zt);
        var zRad = lerp(22, 0, zt);

        streetPitch = lerp(-0.22, 0.0, zt);
        fp.pitch = streetPitch;
        placeWristPortal(curImg, vw * 0.5, zoomCy, zRotX, zRotZ, lerp(0.016, 0.002, zt), zRad);

        if (zt > 0.66) {
          fpLayer.classList.add("is-bezel-ready");
        }
        if (zt >= 1) {
          fp.phase = "locked";
          fp.lockedAt = now;
          fpLayer.classList.add("is-locked", "is-bezel-ready");
          deviceWin.style.left = "0px";
          deviceWin.style.top = "0px";
          deviceWin.style.width = "100vw";
          deviceWin.style.height = "100dvh";
          deviceWin.style.borderRadius = "0px";
          deviceWin.style.transform = "none";
          syncCanvases(vw, vh);

          var firstTarget = allDrops[clamp(fp.tunedDropIdx, 0, allDrops.length - 1)];
          if (firstTarget) {
            fp.lastWhisperDrop = firstTarget;
            showDropWhisper(firstTarget, 5.4);
          }
        }
      } else if (fp.phase === "locked") {
        // Smooth look & guided or manual walking across real Earth coordinates
        var turnKey = (fp.keys.arrowright || fp.keys.d ? 1 : 0) - (fp.keys.arrowleft || fp.keys.a ? 1 : 0);
        if (turnKey) {
          fp.heading = wrapAngle(fp.heading + turnKey * 1.5 * dt);
          fp.lastManualLookAt = now;
        } else if (dragId === null && !fp.motionActive) {
          fp.heading = wrapAngle(fp.heading + fp.vHeading);
          fp.vHeading *= 0.88;
          fp.pitch = clamp(fp.pitch + fp.vPitch, -0.30, 0.30);
          fp.vPitch *= 0.86;
        }

        var walkDir = (fp.walkingHeld || fp.keys.w || fp.keys.arrowup ? 1 : 0) - (fp.keys.s || fp.keys.arrowdown ? 0.75 : 0);
        if (walkDir !== 0) {
          stepForwardMeters(walkDir * 3.8 * dt);
        } else if (fp.autoGuide && dragId === null && now - fp.lockedAt > 650 && now - fp.lastManualLookAt > 2400) {
          var targetDrop = allDrops[clamp(fp.tunedDropIdx, 0, allDrops.length - 1)];
          if (targetDrop) {
            var pNow = bridge.getPosition();
            var dN = (targetDrop.lat - pNow.lat) * 111320;
            var dE = (targetDrop.lon - pNow.lon) * 111320 * Math.cos((pNow.lat * Math.PI) / 180);
            var distToTarget = Math.hypot(dE, dN);
            var desiredHeading = Math.atan2(dE, dN);
            var angErr = wrapAngle(desiredHeading - fp.heading);

            fp.heading = wrapAngle(fp.heading + angErr * Math.min(1, dt * 2.4));
            fp.pitch = lerp(fp.pitch, 0.0, Math.min(1, dt * 1.8));

            var stopRadius = Math.max(4.5, (targetDrop.innerM || 14) * 0.52);
            if (distToTarget > stopRadius) {
              if (Math.abs(angErr) < 0.72) {
                var speed = lerp(2.1, 3.8, clamp((distToTarget - stopRadius) / 28, 0, 1));
                stepForwardMeters(speed * dt * Math.cos(angErr * 0.7));
              }
            } else {
              // Inside the sound drop's heart: bathe in the stem, surface poem, then guide onward!
              if (fp.lastWhisperDrop !== targetDrop) {
                fp.lastWhisperDrop = targetDrop;
                showDropWhisper(targetDrop, 5.2);
              }
              fp.dwellTimer += dt;
              // Gentle meditative pan while inside the song
              fp.heading = wrapAngle(fp.heading + Math.sin(tSec * 0.5) * 0.08 * dt);
              if (fp.dwellTimer >= 4.8 && allDrops.length > 1) {
                fp.dwellTimer = 0;
                fp.tunedDropIdx = (fp.tunedDropIdx + 1) % allDrops.length;
                // Skip returning to Trailhead start post until full park circuit completes, or include gently
                if (fp.tunedDropIdx === 0 && allDrops.length > 2) {
                  fp.tunedDropIdx = 1;
                }
                var nextDrop = allDrops[fp.tunedDropIdx];
                if (nextDrop) {
                  fp.lastWhisperDrop = nextDrop;
                  showDropWhisper(nextDrop, 4.8);
                }
              }
            }
          }
        }
      }

      // Auto-fade gossamer poetic whisper after arrival reading window
      if (poemWhisper && fp.whisperHideAt > 0 && now > fp.whisperHideAt) {
        poemWhisper.classList.remove("is-visible");
        fp.whisperHideAt = 0;
      }

      // Smoothly morph shader mode mixes
      var targetArMix = fp.mode === "ar" ? 1.0 : 0.0;
      fp.arMixCurrent = lerp(fp.arMixCurrent, targetArMix, Math.min(1, dt * 5.5));
      var hasVideo = fp.camActive && arVideo.readyState >= 2 && arVideo.videoWidth > 0;
      fp.camMixCurrent = lerp(fp.camMixCurrent, hasVideo ? 1.0 : 0.0, Math.min(1, dt * 5.0));

      // Compute 3D metrics & binaural head-relative spatial audio
      var pos = bridge.getPosition();
      var metrics = computeDropMetrics(pos.lat, pos.lon, allDrops);
      bridge.updateAudio(metrics.audioList, metrics.stoneHush);

      if (metrics.guide) {
        syncPipHighlight(metrics.guide.ref, allDrops);
      }

      // Update Bezel Compass & Signal Strip Readouts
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
          targetWarmthEl.textContent = "INSIDE THE SOUND";
        } else if (absDeg < 15) {
          targetWarmthEl.textContent = fp.autoGuide ? "LOCKED · GUIDING IN" : "LOCKED · STRIDE AHEAD";
        } else if (absDeg < 42) {
          targetWarmthEl.textContent = "VEER " + (g.relAngle < 0 ? "LEFT" : "RIGHT");
        } else {
          targetWarmthEl.textContent = "TURN " + (g.relAngle < 0 ? "LEFT" : "RIGHT") + " " + Math.round(absDeg) + "°";
        }
      }

      // Fetch live satellite Earth surface centered on walker's real GPS position
      var earthSurface = bridge.getEarthSurface ? bridge.getEarthSurface(now) : null;

      // Render street-level twilight surroundings behind the gloved hands during wrist lift
      if (showStreetBg) {
        renderStreetBackdrop(streetCtx, vw, vh, fp.dpr, tSec, fp.heading, streetPitch, metrics.projected);
      }

      // Render 60fps WebGL First-Person Harmonic World + 2D Cymatic Astrolabe HUD
      var winW = Math.max(1, deviceCanvas.width / fp.dpr);
      var winH = Math.max(1, deviceCanvas.height / fp.dpr);
      var bobNorm = (Math.sin(fp.walkCycle) * 2.6) / Math.max(240, winH);
      var horizonNorm = clamp(lerp(0.36, 0.41, fp.arMixCurrent) + fp.pitch * 0.44 + bobNorm, 0.16, 0.62);

      if (glRenderer) {
        glRenderer.render({
          w: winW,
          h: winH,
          earthSurface: earthSurface,
          video: arVideo,
          time: tSec,
          heading: fp.heading,
          horizonY: horizonNorm,
          arMix: fp.arMixCurrent,
          camMix: fp.camMixCurrent,
          camMirror: fp.camFacing === "user",
          walkPhase: fp.walkCycle,
          drops: metrics.projected,
          guide: metrics.guide
        });
      }

      renderInstrumentHud(devCtx, winW, winH, fp.dpr, tSec, horizonNorm, metrics, earthSurface);
      return true;
    }

    function computeDropMetrics(lat, lon, allDrops) {
      var cosLat = Math.cos((lat * Math.PI) / 180);
      var audioList = [];
      var projected = [];
      var stoneHush = 0;
      var leftEar = 0;
      var rightEar = 0;

      var tunedRef = allDrops[clamp(fp.tunedDropIdx, 0, Math.max(0, allDrops.length - 1))] || null;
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

        var pan = clamp(Math.sin(relAngle) * (1 - gain * 0.22), -0.94, 0.94);
        leftEar += gain * (1 - Math.max(0, pan));
        rightEar += gain * (1 + Math.min(0, pan));

        audioList.push({
          ref: d,
          stem: d.stem,
          customVoice: d.customVoice,
          gain: gain,
          pan: pan
        });

        var item = {
          ref: d,
          idx: i,
          distM: distM,
          bearing: bearing,
          relAngle: relAngle,
          gain: gain,
          pan: pan,
          hue: d.hue || [235, 182, 91]
        };
        projected.push(item);

        if (d === tunedRef) {
          guide = item;
        }
        var score = -distM + Math.cos(relAngle) * 16 + (d.stem === "breeze" ? -120 : 0);
        if (!tunedRef && score > bestScore) {
          bestScore = score;
          guide = item;
        }
      }

      if (!guide && projected.length) guide = projected[0];

      return {
        audioList: audioList,
        projected: projected,
        stoneHush: stoneHush,
        guide: guide,
        leftEar: clamp(leftEar, 0, 1.6),
        rightEar: clamp(rightEar, 0, 1.6)
      };
    }

    // -------------------------------------------------------------------------
    // Street-Level Backdrop Renderer (Visible Around Gloved Hands During Lift)
    // -------------------------------------------------------------------------
    function renderStreetBackdrop(ctx, w, h, dpr, tSec, heading, pitch, drops) {
      ctx.save();
      ctx.scale(dpr, dpr);

      var horizonY = h * (0.44 + pitch * 0.5);
      var focal = (w * 0.5) / Math.tan((34 * Math.PI) / 180);
      var eyeY = 1.65;

      var sky = ctx.createLinearGradient(0, 0, 0, Math.max(40, horizonY + 24));
      sky.addColorStop(0, "#04080c");
      sky.addColorStop(0.6, "#0c1b23");
      sky.addColorStop(1, "#183339");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, Math.max(0, horizonY + 2));

      var ground = ctx.createLinearGradient(0, Math.max(0, horizonY), 0, h);
      ground.addColorStop(0, "#0f2226");
      ground.addColorStop(0.4, "#0a1619");
      ground.addColorStop(1, "#04090b");
      ctx.fillStyle = ground;
      ctx.fillRect(0, Math.max(0, horizonY), w, h - Math.max(0, horizonY));

      for (var i = 0; i < PARK_TREES.length; i++) {
        var tr = PARK_TREES[i];
        var rel = wrapAngle(tr.angle - heading);
        var zCam = tr.dist * Math.cos(rel);
        if (zCam <= 1.2) continue;
        var sx = w * 0.5 + ((tr.dist * Math.sin(rel)) / zCam) * focal;
        var crownPx = (tr.crownW / zCam) * focal;
        if (sx < -crownPx * 1.5 || sx > w + crownPx * 1.5) continue;

        var baseY = horizonY + (eyeY / zCam) * focal;
        var topY = horizonY - ((tr.height - eyeY) / zCam) * focal;
        var sway = Math.sin(tSec * 0.8 + tr.swayPhase) * (18 / Math.max(3, zCam));
        var fog = clamp(1 - tr.dist / 56, 0.16, 0.85);

        ctx.strokeStyle = "rgba(9, 18, 21, " + (fog * 0.9).toFixed(3) + ")";
        ctx.lineWidth = Math.max(1.4, (0.34 / zCam) * focal);
        ctx.beginPath();
        ctx.moveTo(sx, baseY);
        ctx.quadraticCurveTo(sx + sway * 0.4, (baseY + topY) * 0.5, sx + sway, topY + crownPx * 0.34);
        ctx.stroke();

        var cGrd = ctx.createRadialGradient(sx + sway, topY + crownPx * 0.3, 2, sx + sway, topY + crownPx * 0.34, crownPx * 0.85);
        cGrd.addColorStop(0, "rgba(32, 76, 68, " + (fog * 0.58).toFixed(3) + ")");
        cGrd.addColorStop(1, "rgba(8, 18, 20, 0)");
        ctx.fillStyle = cGrd;
        ctx.beginPath();
        ctx.arc(sx + sway, topY + crownPx * 0.32, crownPx * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }

      // Distant glowing aurora beacons through the trees before wrist fills view
      if (drops) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (var j = 0; j < drops.length; j++) {
          var d = drops[j];
          var zC = d.distM * Math.cos(d.relAngle);
          if (zC <= 1.2) continue;
          var bx = w * 0.5 + ((d.distM * Math.sin(d.relAngle)) / zC) * focal;
          var by = horizonY + (eyeY / zC) * focal;
          var bw = clamp((4.5 / zC) * focal, 18, 90);
          var bh = clamp((15 / zC) * focal, 70, 240);
          var g = ctx.createRadialGradient(bx, by - bh * 0.35, 2, bx, by - bh * 0.35, bw * 1.5);
          g.addColorStop(0, "rgba(" + d.hue[0] + "," + d.hue[1] + "," + d.hue[2] + ",0.32)");
          g.addColorStop(1, "rgba(" + d.hue[0] + "," + d.hue[1] + "," + d.hue[2] + ",0)");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.ellipse(bx, by - bh * 0.35, bw * 1.5, bh * 0.6, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // Crisp 2D Vector HUD: Cymatic Earth-Lens Astrolabe, Optical Reticle,
    // Off-Screen Divining Filament & Stereo Ear Bezel Ladders
    // -------------------------------------------------------------------------
    function renderInstrumentHud(ctx, w, h, dpr, tSec, horizonNorm, metrics, earthSurface) {
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      // Fallback dark base only if WebGL context was unavailable
      if (!glRenderer) {
        ctx.fillStyle = "#061015";
        ctx.fillRect(0, 0, w, h);
      }

      var horizonY = h * horizonNorm;
      var focal = (w * 0.5) / 0.6745; // tan(34 deg)
      var eyeY = 1.65;
      var isCompact = w < 320 || h < 260;
      lastProjectedDrops = [];

      // 1. Project 3D beacon coordinates for tap-picking & delicate etched horizon callouts
      var drops = metrics.projected;
      var guide = metrics.guide;

      for (var i = 0; i < drops.length; i++) {
        var d = drops[i];
        var zCam = d.distM * Math.cos(d.relAngle);
        if (zCam <= 1.0) continue;
        var sx = w * 0.5 + ((d.distM * Math.sin(d.relAngle)) / zCam) * focal;
        var groundY = clamp(horizonY + (eyeY / Math.max(2.2, zCam)) * focal * 0.55, horizonY + 4, h * 0.82);
        var plumeH = clamp(5.8 / Math.pow(Math.max(2, d.distM), 0.68), 0.16, 0.56) * h;
        var topY = groundY - plumeH;

        if (sx >= -80 && sx <= w + 80) {
          lastProjectedDrops.push({
            ref: d.ref,
            inFront: true,
            sx: sx,
            groundY: groundY,
            topY: topY
          });

          var isGuide = guide && guide.ref === d.ref;
          if (!isCompact && fp.phase === "locked") {
            drawBeaconReticleAndCallout(ctx, w, h, sx, groundY, topY, tSec, d, isGuide);
          }
        }
      }

      // 2. Eye-Level Curved Off-Screen Divining Filament when target sound is off-axis
      if (!isCompact && guide && Math.abs(guide.relAngle) > 0.44 && guide.distM > guide.ref.innerM) {
        drawOffAxisDiviningArc(ctx, w, h, horizonY, tSec, guide);
      }

      // 3. Cymatic Earth-Lens Astrolabe Dish (scales gracefully from wrist miniature to fullscreen)
      var isDevice = fp.arMixCurrent < 0.5;
      var astrolabeR;
      var astrolabeY;
      if (isCompact) {
        astrolabeR = clamp(Math.min(w, h) * 0.25, 28, 48);
        astrolabeY = h * 0.64;
      } else {
        var rAr = clamp(Math.min(w, h) * 0.155, 58, 82);
        var rDev = clamp(Math.min(w, h) * 0.215, 76, 112);
        astrolabeR = lerp(rDev, rAr, fp.arMixCurrent);
        var bottomClear = w < 640 ? 116 : 112;
        astrolabeY = clamp(h - bottomClear - astrolabeR, horizonY + astrolabeR * 0.65, h - astrolabeR - 86);
      }
      drawCymaticAstrolabe(ctx, w * 0.5, astrolabeY, astrolabeR, tSec, drops, guide, earthSurface, isDevice, isCompact);

      // 4. Fullscreen-only Etched Top Azimuth Tape & Left/Right Binaural Ear Tick-Ladders
      if (!isCompact && fp.phase === "locked") {
        drawTopAzimuthTape(ctx, w);
        drawBinauralBezelLadders(ctx, w, h, tSec, metrics.leftEar, metrics.rightEar);
      }

      ctx.restore();
    }

    function drawBeaconReticleAndCallout(ctx, w, h, sx, groundY, topY, tSec, d, isGuide) {
      var col = d.hue;
      var rgb = col[0] + ", " + col[1] + ", " + col[2];
      var heartY = lerp(groundY, topY, 0.42);
      var ft = Math.round(d.distM * 3.28084);
      var distAlpha = clamp(1.15 - d.distM / 220, 0.28, 0.92);

      ctx.save();

      if (isGuide) {
        // Etched brass & jade harmonic alignment reticle irising around the locked sound plume
        var alignLock = clamp(1 - Math.abs(d.relAngle) / 0.38, 0, 1);
        var retR = lerp(34, 21, alignLock) + Math.sin(tSec * 2.6) * 1.5;

        ctx.strokeStyle = "rgba(235, 182, 91, " + (0.35 + 0.45 * alignLock).toFixed(3) + ")";
        ctx.lineWidth = 1.15;
        for (var seg = 0; seg < 2; seg++) {
          var startA = tSec * 0.45 + seg * Math.PI - 0.52;
          ctx.beginPath();
          ctx.arc(sx, heartY, retR, startA, startA + 1.04);
          ctx.stroke();
        }

        // Counter-rotating inner jade phase ring
        ctx.strokeStyle = "rgba(" + rgb + ", " + (0.28 + 0.48 * alignLock).toFixed(3) + ")";
        ctx.lineWidth = 0.95;
        for (var seg2 = 0; seg2 < 3; seg2++) {
          var a2 = -tSec * 0.65 + (seg2 * Math.PI * 2) / 3;
          ctx.beginPath();
          ctx.arc(sx, heartY, retR * 0.68, a2, a2 + 0.65);
          ctx.stroke();
        }

        // 4 delicate cardinal cross-hair ticks
        for (var q = 0; q < 4; q++) {
          var qa = (q * Math.PI) * 0.5;
          ctx.beginPath();
          ctx.moveTo(sx + Math.cos(qa) * (retR + 3), heartY + Math.sin(qa) * (retR + 3));
          ctx.lineTo(sx + Math.cos(qa) * (retR + 8), heartY + Math.sin(qa) * (retR + 8));
          ctx.stroke();
        }
      } else {
        // Subtle diamond seed marker on secondary plumes
        ctx.strokeStyle = "rgba(" + rgb + ", " + (distAlpha * 0.55).toFixed(3) + ")";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx, heartY - 5);
        ctx.lineTo(sx + 5, heartY);
        ctx.lineTo(sx, heartY + 5);
        ctx.lineTo(sx - 5, heartY);
        ctx.closePath();
        ctx.stroke();
      }

      // Clean floating label with vertical gossamer stem (never clips against inner bezel edges)
      var edgeClear = Math.min(sx, w - sx);
      var edgeFade = isGuide ? clamp((edgeClear - 12) / 36, 0.25, 1.0) : clamp((edgeClear - 28) / 56, 0.0, 1.0);
      if (edgeFade > 0.02) {
        var whisperActive = poemWhisper && poemWhisper.classList.contains("is-visible");
        var minTopY = whisperActive ? 168 : 114;
        var labelY = clamp(topY - 12, minTopY, h - 252);
        ctx.strokeStyle = "rgba(" + rgb + ", " + (distAlpha * 0.32 * edgeFade).toFixed(3) + ")";
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(sx, labelY + 5);
        ctx.lineTo(sx, Math.max(labelY + 8, heartY - 26));
        ctx.stroke();

        ctx.font = (isGuide ? "500 10px" : "400 9.5px") + " 'DM Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillStyle = isGuide
          ? "rgba(248, 228, 184, " + (0.95 * edgeFade).toFixed(3) + ")"
          : "rgba(239, 234, 224, " + (distAlpha * 0.72 * edgeFade).toFixed(3) + ")";
        var numeral = d.ref.numeral ? d.ref.numeral + " · " : "";
        var labelText = numeral + d.ref.label.toUpperCase() + " · " + ft + " FT";
        var halfW = ctx.measureText(labelText).width * 0.5 + 16;
        var textX = halfW * 2 >= w ? w * 0.5 : clamp(sx, halfW, w - halfW);
        ctx.fillText(labelText, textX, labelY);
      }

      ctx.restore();
    }

    function drawOffAxisDiviningArc(ctx, w, h, horizonY, tSec, guide) {
      var isLeft = guide.relAngle < 0;
      var strength = clamp((Math.abs(guide.relAngle) - 0.44) / 1.1, 0, 1);
      var col = guide.hue;
      var rgb = col[0] + ", " + col[1] + ", " + col[2];
      var yMid = clamp(horizonY + 8, h * 0.34, h * 0.50);
      var edgeX = isLeft ? 34 : w - 34;
      var dir = isLeft ? -1 : 1;

      ctx.save();

      // Gossamer curved divining filament sweeping from center glass toward the singing edge
      var startX = w * 0.5 + dir * 24;
      var endX = isLeft ? 48 : w - 48;
      var ctrlX = (startX + endX) * 0.5;
      var ctrlY = yMid - 22 + Math.sin(tSec * 2.2) * 5;

      var grad = ctx.createLinearGradient(startX, yMid, endX, yMid);
      grad.addColorStop(0, "rgba(235, 182, 91, 0)");
      grad.addColorStop(0.55, "rgba(235, 182, 91, " + (0.35 * strength).toFixed(3) + ")");
      grad.addColorStop(1, "rgba(" + rgb + ", " + (0.78 * strength).toFixed(3) + ")");
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.3;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(startX, yMid + 12);
      ctx.quadraticCurveTo(ctrlX, ctrlY, endX, yMid);
      ctx.stroke();
      ctx.setLineDash([]);

      // 3 breathing harmonic crescents at the bezel edge pulsing toward the sound
      for (var c = 0; c < 3; c++) {
        var wave = ((tSec * 1.35 + c * 0.33) % 1);
        var cx = edgeX - dir * (wave * 18);
        var cr = 11 + wave * 12;
        var alpha = Math.sin(wave * Math.PI) * 0.68 * strength;
        ctx.strokeStyle = "rgba(" + rgb + ", " + alpha.toFixed(3) + ")";
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        if (isLeft) {
          ctx.arc(cx + cr * 0.6, yMid, cr, Math.PI * 0.68, Math.PI * 1.32);
        } else {
          ctx.arc(cx - cr * 0.6, yMid, cr, -Math.PI * 0.32, Math.PI * 0.32);
        }
        ctx.stroke();
      }

      // Quiet directional whisper beside the crescents
      ctx.font = "500 9.5px 'DM Mono', monospace";
      ctx.textAlign = isLeft ? "left" : "right";
      ctx.fillStyle = "rgba(248, 228, 184, " + (0.85 * strength).toFixed(3) + ")";
      var turnText = isLeft
        ? "\u2039 TURN LEFT · " + guide.ref.label.toUpperCase()
        : guide.ref.label.toUpperCase() + " · TURN RIGHT \u203A";
      ctx.fillText(turnText, isLeft ? 54 : w - 54, yMid - 14);

      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // Cymatic Earth-Lens Astrolabe Dish (Rotating Satellite Map + Chladni Crown
    // + Quivering Brass Divining Needle + Etched Stem Sigils)
    // -------------------------------------------------------------------------
    function drawCymaticAstrolabe(ctx, cx, cy, r, tSec, drops, guide, earthSurface, isDevice, isCompact) {
      var maxRangeM = 215;
      function radarNorm(meters) {
        return Math.pow(clamp(meters / maxRangeM, 0, 1), 0.72) * 0.88;
      }

      var totalGain = 0;
      for (var gIdx = 0; gIdx < drops.length; gIdx++) totalGain += drops[gIdx].gain;
      var alignLock = guide ? clamp(1 - Math.abs(guide.relAngle) / 0.32, 0, 1) : 0;

      ctx.save();

      // 1. Multi-Harmonic Chladni / Lissajous Standing-Wave Crown around outer brass rim
      var waveSteps = isCompact ? 64 : 112;
      var amp = (1.6 + Math.min(5.2, totalGain * 3.4) + alignLock * 2.2) * (isCompact ? 0.55 : 1.0);
      ctx.beginPath();
      for (var s = 0; s <= waveSteps; s++) {
        var th = (s / waveSteps) * Math.PI * 2;
        var standing = Math.cos(th * 8) * alignLock * amp * 0.85;
        var search = Math.sin(th * 7 + tSec * 3.8) * Math.cos(th * 3 - tSec * 2.4) * (1 - alignLock * 0.65) * amp;
        var rr = r * 1.06 + standing + search;
        var wx = cx + Math.cos(th) * rr;
        var wy = cy + Math.sin(th) * rr;
        if (s === 0) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.closePath();
      ctx.strokeStyle = alignLock > 0.55
        ? "rgba(235, 182, 91, " + (0.34 + alignLock * 0.34).toFixed(3) + ")"
        : "rgba(102, 205, 178, 0.34)";
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // 2. Astrolabe Obsidian-Glass Backing & Live Rotating Real-Earth Satellite Map Lens!
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();

      ctx.fillStyle = isDevice ? "rgba(5, 11, 15, 0.94)" : "rgba(6, 13, 17, 0.76)";
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

      if (earthSurface && earthSurface.canvas) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-fp.heading);
        ctx.globalAlpha = isDevice ? 0.28 : 0.38;
        // Scale earth canvas proportionally to cover radar range
        var mapDrawW = r * 2.35;
        var mapDrawH = mapDrawW * (earthSurface.spanNorthM / Math.max(1, earthSurface.spanEastM));
        ctx.drawImage(earthSurface.canvas, -mapDrawW * 0.5, -mapDrawH * 0.5, mapDrawW, mapDrawH);
        ctx.restore();

        // Duotone emerald-obsidian optical glass wash over the rotating satellite imagery
        var lensWash = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
        lensWash.addColorStop(0, "rgba(14, 38, 38, 0.28)");
        lensWash.addColorStop(0.7, "rgba(6, 15, 19, 0.54)");
        lensWash.addColorStop(1, "rgba(4, 9, 13, 0.88)");
        ctx.fillStyle = lensWash;
        ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      }

      // Forward 68° Field-of-View lantern cone pointing to 12 o'clock
      var fovHalf = (34 * Math.PI) / 180;
      var coneGrd = ctx.createRadialGradient(cx, cy, 2, cx, cy, r);
      coneGrd.addColorStop(0, "rgba(235, 182, 91, 0.26)");
      coneGrd.addColorStop(0.65, "rgba(102, 205, 178, 0.08)");
      coneGrd.addColorStop(1, "rgba(102, 205, 178, 0.01)");
      ctx.fillStyle = coneGrd;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r * 0.98, -Math.PI * 0.5 - fovHalf, -Math.PI * 0.5 + fovHalf);
      ctx.closePath();
      ctx.fill();

      // Etched Astrolabe Meridian Arcs & Range Circles
      ctx.strokeStyle = "rgba(235, 182, 91, 0.16)";
      ctx.lineWidth = 0.85;
      ctx.setLineDash([2, 4]);
      [0.34, 0.66].forEach(function (f) {
        ctx.beginPath();
        ctx.arc(cx, cy, r * f, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.setLineDash([]);

      // Subtle crosshair hairlines
      ctx.strokeStyle = "rgba(239, 234, 224, 0.08)";
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.88, cy);
      ctx.lineTo(cx + r * 0.88, cy);
      ctx.moveTo(cx, cy - r * 0.88);
      ctx.lineTo(cx, cy + r * 0.88);
      ctx.stroke();

      ctx.restore(); // End circular lens clip

      // 3. Double Etched Aged-Brass Bezel Rings & Rotating Compass Degree Ticks
      ctx.strokeStyle = "rgba(235, 182, 91, 0.62)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "rgba(235, 182, 91, 0.22)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2);
      ctx.stroke();

      var tickStep = isCompact ? 30 : 10;
      for (var deg = 0; deg < 360; deg += tickStep) {
        var rel = (deg * Math.PI) / 180 - fp.heading - Math.PI * 0.5;
        var isCard = deg % 90 === 0;
        var is30 = deg % 30 === 0;
        var rIn = r * (isCard ? 0.84 : is30 ? 0.89 : 0.935);
        ctx.strokeStyle = deg === 0
          ? "rgba(235, 182, 91, 0.95)"
          : isCard
            ? "rgba(239, 234, 224, 0.42)"
            : "rgba(239, 234, 224, 0.17)";
        ctx.lineWidth = isCard ? 1.35 : 0.8;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(rel) * rIn, cy + Math.sin(rel) * rIn);
        ctx.lineTo(cx + Math.cos(rel) * (r * 0.985), cy + Math.sin(rel) * (r * 0.985));
        ctx.stroke();

        if (isCard && !isCompact && r >= 58) {
          var lbl = deg === 0 ? "N" : deg === 90 ? "E" : deg === 180 ? "S" : "W";
          ctx.font = "500 8.5px 'DM Mono', monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillStyle = deg === 0 ? "#ebb65b" : "rgba(239, 234, 224, 0.52)";
          ctx.fillText(lbl, cx + Math.cos(rel) * (r * 0.76), cy + Math.sin(rel) * (r * 0.76));
        }
      }

      // 4. Angular Offset Phase Arc + Quivering Brass Magnetic Divining Needle toward Guide Drop
      if (guide) {
        var tremor = Math.sin(tSec * 11.7) * 0.016 * (1 - alignLock);
        var gTheta = guide.relAngle + tremor - Math.PI * 0.5;
        var gNorm = radarNorm(guide.distM);
        var gx = cx + Math.cos(gTheta) * (r * gNorm);
        var gy = cy + Math.sin(gTheta) * (r * gNorm);

        // Curved angular turn arc along r * 0.84 from 12 o'clock (-PI/2) to target bearing
        if (Math.abs(guide.relAngle) > 0.06) {
          ctx.strokeStyle = "rgba(235, 182, 91, 0.55)";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          if (guide.relAngle > 0) {
            ctx.arc(cx, cy, r * 0.84, -Math.PI * 0.5, -Math.PI * 0.5 + guide.relAngle, false);
          } else {
            ctx.arc(cx, cy, r * 0.84, -Math.PI * 0.5 + guide.relAngle, -Math.PI * 0.5, false);
          }
          ctx.stroke();
        }

        // Gossamer tether to target drop
        ctx.strokeStyle = "rgba(" + guide.hue[0] + "," + guide.hue[1] + "," + guide.hue[2] + ",0.55)";
        ctx.lineWidth = 1.1;
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(gx, gy);
        ctx.stroke();
        ctx.setLineDash([]);

        // Tapered antique-brass & ivory magnetic divining needle
        var needleLen = Math.min(r * 0.74, Math.max(r * 0.34, r * gNorm * 0.92));
        var tailLen = r * 0.19;
        var perp = gTheta + Math.PI * 0.5;
        var nw = isCompact ? 2.1 : 3.0;

        ctx.fillStyle = "#ebb65b";
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(gTheta) * needleLen, cy + Math.sin(gTheta) * needleLen);
        ctx.lineTo(cx + Math.cos(perp) * nw, cy + Math.sin(perp) * nw);
        ctx.lineTo(cx - Math.cos(perp) * nw, cy - Math.sin(perp) * nw);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "rgba(239, 234, 224, 0.38)";
        ctx.beginPath();
        ctx.moveTo(cx - Math.cos(gTheta) * tailLen, cy - Math.sin(gTheta) * tailLen);
        ctx.lineTo(cx + Math.cos(perp) * (nw * 0.75), cy + Math.sin(perp) * (nw * 0.75));
        ctx.lineTo(cx - Math.cos(perp) * (nw * 0.75), cy - Math.sin(perp) * (nw * 0.75));
        ctx.closePath();
        ctx.fill();
      }

      // 5. Sound Drop Wave-Blooms & Bespoke Etched Stem Sigils on the Astrolabe
      for (var i = 0; i < drops.length; i++) {
        var d = drops[i];
        var theta = d.relAngle - Math.PI * 0.5;
        var normD = radarNorm(d.distM);
        var bx = cx + Math.cos(theta) * (r * normD);
        var by = cy + Math.sin(theta) * (r * normD);
        var col = d.hue;
        var isG = guide && guide.ref === d.ref;

        for (var pIdx = 0; pIdx < lastProjectedDrops.length; pIdx++) {
          if (lastProjectedDrops[pIdx].ref === d.ref) {
            lastProjectedDrops[pIdx].rx = bx;
            lastProjectedDrops[pIdx].ry = by;
          }
        }
        if (!lastProjectedDrops.some(function (x) { return x.ref === d.ref; })) {
          lastProjectedDrops.push({ ref: d.ref, inFront: false, rx: bx, ry: by });
        }

        // Expanding ripple ring
        var waveFrac = (tSec * 0.75 + i * 0.23) % 1;
        var waveR = (3 + waveFrac * (isG ? 13 : 9)) * (isCompact ? 0.7 : 1);
        ctx.strokeStyle = "rgba(" + col[0] + "," + col[1] + "," + col[2] + "," + ((1 - waveFrac) * (isG ? 0.75 : 0.45)).toFixed(3) + ")";
        ctx.lineWidth = isG ? 1.2 : 0.9;
        ctx.beginPath();
        ctx.arc(bx, by, waveR, 0, Math.PI * 2);
        ctx.stroke();

        // Bespoke acoustic glyph
        drawStemGlyph(ctx, bx, by, d.ref.stem, col, isG, isCompact);
      }

      // Center brass pivot jewel
      ctx.fillStyle = "#081116";
      ctx.strokeStyle = "#ebb65b";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, isCompact ? 2.6 : 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 12 o'clock brass lubber pointer
      ctx.fillStyle = "#ebb65b";
      ctx.beginPath();
      ctx.moveTo(cx, cy - r + 2.5);
      ctx.lineTo(cx - 4.5, cy - r - 5.5);
      ctx.lineTo(cx + 4.5, cy - r - 5.5);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    function drawStemGlyph(ctx, x, y, stem, col, isGuide, isCompact) {
      var rgb = col[0] + "," + col[1] + "," + col[2];
      var s = (isGuide ? 4.4 : 3.2) * (isCompact ? 0.72 : 1.0);
      ctx.save();
      ctx.fillStyle = "rgba(" + rgb + ", 0.96)";
      ctx.strokeStyle = isGuide ? "#fff5dc" : "rgba(" + rgb + ", 0.95)";
      ctx.lineWidth = 1.15;

      if (stem === "violin") {
        // Resonant diamond harmonic sigil
        ctx.beginPath();
        ctx.moveTo(x, y - s * 1.25);
        ctx.lineTo(x + s * 1.05, y);
        ctx.lineTo(x, y + s * 1.25);
        ctx.lineTo(x - s * 1.05, y);
        ctx.closePath();
        ctx.fill();
        if (isGuide) ctx.stroke();
      } else if (stem === "stone") {
        // Concentric standing stone sigil
        ctx.beginPath();
        ctx.arc(x, y, s * 0.95, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, s * 1.55, 0, Math.PI * 2);
        ctx.stroke();
      } else if (stem === "voice") {
        // Botanical canopy eye sigil
        ctx.beginPath();
        ctx.ellipse(x, y, s * 1.25, s * 0.75, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, s * 0.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Luminous acoustic node (pad / breeze / custom planted drop)
        ctx.beginPath();
        ctx.arc(x, y, s * 0.92, 0, Math.PI * 2);
        ctx.fill();
        if (isGuide) {
          ctx.beginPath();
          ctx.arc(x, y, s * 1.5, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    function drawTopAzimuthTape(ctx, w) {
      var y0 = 49;
      var spanW = Math.min(250, w * 0.5);
      var xStart = (w - spanW) * 0.5;
      ctx.save();
      ctx.beginPath();
      ctx.rect(xStart, y0 - 4, spanW, 16);
      ctx.clip();

      var pxPerRad = spanW / 1.1;
      var baseDeg = Math.round(((fp.heading * 180) / Math.PI) / 10) * 10;
      for (var d = baseDeg - 50; d <= baseDeg + 50; d += 5) {
        var rad = (d * Math.PI) / 180;
        var diff = wrapAngle(rad - fp.heading);
        var tx = w * 0.5 + diff * pxPerRad;
        var major = ((d % 30) + 30) % 30 === 0;
        var mid = ((d % 10) + 10) % 10 === 0;
        ctx.strokeStyle = major
          ? "rgba(235, 182, 91, 0.58)"
          : mid
            ? "rgba(239, 234, 224, 0.24)"
            : "rgba(239, 234, 224, 0.11)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(tx, y0);
        ctx.lineTo(tx, y0 + (major ? 6.5 : mid ? 4 : 2.2));
        ctx.stroke();
      }
      ctx.restore();
    }

    // Left & Right Inner-Bezel Binaural Stereo Harmonic Ladders
    function drawBinauralBezelLadders(ctx, w, h, tSec, leftEar, rightEar) {
      var rungs = 13;
      var spanH = clamp(h * 0.28, 120, 210);
      var yTop = h * 0.5 - spanH * 0.5;
      var marginX = 18;

      ctx.save();
      for (var side = 0; side < 2; side++) {
        var isLeft = side === 0;
        var energy = clamp((isLeft ? leftEar : rightEar) * 0.85, 0.08, 1.0);
        var xBase = isLeft ? marginX : w - marginX;
        var dir = isLeft ? 1 : -1;

        for (var k = 0; k < rungs; k++) {
          var norm = 1 - Math.abs((k / (rungs - 1)) * 2 - 1); // Peak in center
          var y = yTop + (k / (rungs - 1)) * spanH;
          var wave = 0.65 + 0.35 * Math.sin(tSec * 4.1 + k * 0.7 + side * 1.9);
          var lit = norm * wave <= energy + 0.12;
          var len = (3.5 + norm * 6.5 * energy * wave);

          ctx.strokeStyle = lit
            ? "rgba(235, 182, 91, " + (0.28 + 0.52 * norm * energy).toFixed(3) + ")"
            : "rgba(239, 234, 224, 0.11)";
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(xBase, y);
          ctx.lineTo(xBase + dir * len, y);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    return {
      isActive: function () { return fp.active; },
      enterFromTrailhead: enterFromTrailhead,
      exitToSky: exitToSky,
      update: update
    };
  };
})();
