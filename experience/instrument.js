/* ==========================================================================
   The Secret Cloud — Gloved-Wrist Diviner & Object Encounter Music Sculptor
   (experience/instrument.js)
   Supports two seamless first-person modes inside the dual-alpha wrist portal:
     A. Object Encounter & Music Sculptor: tap any real-world relic on the 3D
        field map to raise your instrument face-to-face with a floating kinetic
        cymatic sound sculpture; swipe it or turn its 4 DSP dials (Microcosm
        Grain, Filter Warmth, Harmonic Voicing, Ring Radius) to reshape the
        music at that spot, attune the relic, and read/leave Stones in the ground.
     B. Wayfinder Diviner: 360° AR Lens / Non-AR Device compass with 3D real
        satellite Earth terrain, sinuous river of light, volumetric aurora
        plumes, and Cymatic Earth-Lens Astrolabe guidance.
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

  var PITCH_VOICINGS = [
    { semitones: -12, label: "-12 Oct" },
    { semitones: -7, label: "-7 Fifth" },
    { semitones: -5, label: "-5 Fourth" },
    { semitones: 0, label: "Root" },
    { semitones: 2, label: "+2 Ninth" },
    { semitones: 4, label: "+4 Maj3" },
    { semitones: 7, label: "+7 Fifth" },
    { semitones: 9, label: "+9 Sixth" },
    { semitones: 12, label: "+12 Oct" }
  ];

  var ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX"];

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

  var PARK_TREES = (function () {
    var arr = [];
    var seed = 4217;
    function rnd() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }
    for (var i = 0; i < 38; i++) {
      var ang = (i / 38) * Math.PI * 2 + (rnd() - 0.5) * 0.11;
      var dist = 7 + rnd() * 44;
      if (Math.abs(wrapAngle(ang - 3.92)) < 0.24 && dist < 24) dist += 22;
      arr.push({
        angle: wrapAngle(ang),
        dist: dist,
        height: 5.8 + rnd() * 7.2,
        crownW: 3.4 + rnd() * 4.8,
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
    "uniform float u_encounterMix;",
    "uniform vec4 u_drops[6];",
    "uniform vec3 u_dropHues[6];",
    "uniform vec4 u_guide;",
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
    "  float fovTan = 0.6745;",
    "  float xNorm = (v_uv.x - 0.5) * 2.0;",
    "  float viewAng = atan(xNorm * fovTan);",
    "  float worldAz = u_heading + viewAng;",
    "  float dy = v_uv.y - u_horizonY;",

    "  float skyT = clamp(-dy / max(0.08, u_horizonY), 0.0, 1.0);",
    "  vec3 arSky = mix(vec3(0.095, 0.205, 0.228), vec3(0.022, 0.045, 0.068), pow(skyT, 0.72));",

    "  float aurN = fbm(vec2(worldAz * 1.8 + u_time * 0.04, dy * 4.2 - u_time * 0.07));",
    "  float aurCurtain = smoothstep(0.46, 0.84, aurN) * smoothstep(0.0, 0.34, -dy) * (1.0 - smoothstep(0.24, 0.52, -dy));",
    "  vec3 aurTint = mix(vec3(0.24, 0.74, 0.62), u_guideHue, 0.45 + 0.35 * sin(worldAz * 2.0 + u_time * 0.4));",
    "  arSky += aurCurtain * aurTint * 0.26;",

    "  vec2 sc = vec2(worldAz * 19.3, dy * 38.0);",
    "  vec2 si = floor(sc);",
    "  vec2 sf = fract(sc) - 0.5;",
    "  float sh = hash(si * vec2(1.37, 2.91) + 0.13);",
    "  vec2 sJit = (vec2(hash(si + 7.13), hash(si + 19.37)) - 0.5) * 0.62;",
    "  float sDist = length((sf - sJit) * vec2(1.0, 1.15));",
    "  float starTw = 0.45 + 0.55 * sin(u_time * 1.8 + sh * 43.0);",
    "  float pinpoint = smoothstep(0.095, 0.015, sDist) * step(0.915, sh) * smoothstep(0.05, 0.25, -dy);",
    "  arSky += pinpoint * starTw * vec3(0.95, 0.87, 0.68) * 0.72;",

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

    "  float hBand = exp(-abs(dy) * 11.0);",
    "  vec3 devVoid = vec3(0.016, 0.030, 0.041) + hBand * mix(vec3(0.04, 0.13, 0.13), u_guideHue * 0.16, 0.45);",
    "  vec3 col = mix(devVoid, arSky, u_arMix);",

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

    "    vec3 arGround = mix(vec3(0.028, 0.062, 0.074), vec3(0.085, 0.225, 0.202), clamp(foliage * 0.75 + satLum * 0.35 + nearDetail * 0.38, 0.0, 1.0));",
    "    arGround = mix(arGround, satAvg * vec3(0.82, 0.96, 0.90), 0.34 * groundFog);",
    "    arGround = mix(arGround, vec3(0.18, 0.24, 0.23), sunClearing * 0.42);",
    "    arGround += contour * mix(vec3(0.24, 0.68, 0.58), vec3(0.92, 0.72, 0.38), sunClearing + 0.25) * (0.34 + 0.26 * smoothstep(3.0, 14.0, zFwd)) * groundFog;",
    "    arGround += smoothstep(0.46, 0.82, mistN) * vec3(0.14, 0.34, 0.32) * 0.22 * groundFog;",

    "    if (u_camMix > 0.01) {",
    "      vec3 camFloor = arSky;",
    "      arGround = mix(camFloor, camFloor + contour * u_guideHue * 0.58 + arGround * 0.35, 0.82);",
    "    }",

    "    float reliefPhase = satLum * 22.0 + mistN * 3.8 + zFwd * 0.32;",
    "    float isoLine = smoothstep(0.82, 0.99, 0.5 + 0.5 * cos(reliefPhase));",
    "    float gridR = smoothstep(0.91, 0.995, 0.5 + 0.5 * cos(zFwd * 1.15 - u_time * 0.9));",
    "    vec3 devGround = vec3(0.015, 0.028, 0.036);",
    "    devGround += (contour * 0.62 + isoLine * 0.34 + gridR * 0.16) * mix(vec3(0.22, 0.68, 0.58), u_guideHue, 0.36) * groundFog;",

    "    vec3 groundMix = mix(devGround, arGround, u_arMix);",
    "    groundMix = mix(mix(devVoid, arSky * 0.72, u_arMix), groundMix, groundFog);",
    "    col = mix(col, groundMix, isGround);",
    "  }",

    "  // River of light (fades back softly during close-up Object Encounter so sculpture takes center stage)",
    "  float wayMix = 1.0 - u_encounterMix * 0.65;",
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
    "      float riverMask = endFade * nearFade * groundFog * (0.72 + 0.28 * u_guide.z) * wayMix;",
    "      vec3 riverCol = mix(u_guideHue, vec3(1.0, 0.96, 0.86), ribbonCore * (0.55 + 0.45 * pulseWave));",
    "      col += riverCol * (ribbonCore * (0.55 + 0.42 * pulseWave) + ribbonHalo * 0.24) * riverMask * isGround;",
    "    }",
    "  }",

    "  for (int i = 0; i < 6; i++) {",
    "    vec4 dr = u_drops[i];",
    "    vec3 dHue = u_dropHues[i];",
    "    if (dr.w > 1.0) {",
    "      float relA = dr.x;",
    "      float distM = max(1.5, dr.y);",
    "      float gain = dr.z;",
    "      float inFront = smoothstep(-1.55, -0.95, -abs(relA));",

    "      if (isGround > 0.02 && inFront > 0.01) {",
    "        vec2 dropGround = vec2(sin(relA), cos(relA)) * distM;",
    "        float dToDrop = length(vec2(xRight, zFwd) - dropGround);",
    "        float ringEnv = (1.0 - smoothstep(0.0, min(32.0, dr.w * 0.65), dToDrop)) * groundFog;",
    "        float cymatic = smoothstep(0.52, 0.98, 0.5 + 0.5 * sin(dToDrop * 1.45 - u_time * 3.6));",
    "        float corePool = exp(-dToDrop * 0.34);",
    "        col += dHue * (cymatic * 0.32 + corePool * 0.55) * ringEnv * isGround * wayMix;",
    "      }",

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
    "        float distAtten = clamp(1.18 - distM / 210.0, 0.26, 1.0) * (1.0 - u_encounterMix * 0.55);",
    "        vec3 plumeCore = mix(dHue, vec3(1.0, 0.96, 0.88), xGauss * 0.62);",
    "        col += plumeCore * xGauss * yEnv * striation * distAtten * 0.78;",
    "        col += dHue * xWide * yEnv * distAtten * 0.26;",
    "        float devBeam = (1.0 - u_arMix) * xWide * exp(-abs(dy) * 3.6) * distAtten;",
    "        col += dHue * devBeam * 0.32;",
    "      }",

    "      if (gain > 0.15) {",
    "        float edgeBloom = smoothstep(0.18, 0.85, length(v_uv - 0.5) * 1.35);",
    "        float shimmer = 0.5 + 0.5 * sin(worldAz * 4.0 + u_time * 1.8 + float(i));",
    "        col += dHue * gain * edgeBloom * (0.09 + 0.09 * shimmer);",
    "      }",
    "    }",
    "  }",

    "  // Encounter center aura behind the floating kinetic cymatic artifact",
    "  if (u_encounterMix > 0.01) {",
    "    vec2 eCenter = vec2(0.5, 0.32);",
    "    float eDist = length((v_uv - eCenter) * vec2(u_res.x / max(1.0, u_res.y), 1.0));",
    "    float eHalo = exp(-eDist * 4.2) * u_encounterMix;",
    "    float eSwirl = fbm(vec2(eDist * 8.0 - u_time * 0.6, atan(v_uv.y - eCenter.y, v_uv.x - eCenter.x) * 2.0));",
    "    col += u_guideHue * eHalo * (0.24 + 0.22 * eSwirl);",
    "  }",

    "  float offAxis = clamp((abs(u_guide.x) - 0.34) / 1.35, 0.0, 1.0) * (1.0 - u_encounterMix);",
    "  if (offAxis > 0.01) {",
    "    float sideMask = u_guide.x < 0.0 ? (1.0 - smoothstep(0.0, 0.22, v_uv.x)) : smoothstep(0.78, 1.0, v_uv.x);",
    "    float sideWave = 0.65 + 0.35 * sin(v_uv.y * 9.0 - u_time * 3.4);",
    "    col += u_guideHue * sideMask * offAxis * sideWave * 0.34;",
    "  }",

    "  float vig = 1.0 - smoothstep(0.45, 0.96, length((v_uv - 0.5) * vec2(1.05, 1.0)));",
    "  col *= (0.76 + 0.24 * vig);",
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
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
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
      encounterMix: gl.getUniformLocation(prog, "u_encounterMix"),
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
        params.earthSurface ? params.earthSurface.spanEastM : 300,
        params.earthSurface ? params.earthSurface.spanNorthM : 300
      );
      gl.uniform2f(locs.earthStep, 1 / eW, 1 / eH);
      gl.uniform1f(locs.time, params.time);
      gl.uniform1f(locs.heading, params.heading);
      gl.uniform1f(locs.horizonY, params.horizonY);
      gl.uniform1f(locs.arMix, params.arMix);
      gl.uniform1f(locs.camMix, params.camMix);
      gl.uniform1f(locs.camMirror, params.camMirror ? 1.0 : 0.0);
      gl.uniform1f(locs.walkPhase, params.walkPhase);
      gl.uniform1f(locs.encounterMix, params.encounterMix || 0.0);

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
  // Main First-Person Instrument & Encounter Controller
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

    var poemWhisper = document.getElementById("fp-poem-whisper");
    var poemEyebrow = document.getElementById("fp-poem-eyebrow");
    var poemTitle = document.getElementById("fp-poem-title");
    var poemLine = document.getElementById("fp-poem-line");

    // Wayfinder Cradle DOM
    var wayfinderCradle = document.getElementById("wayfinder-cradle");
    var targetNameEl = document.getElementById("fp-target-name");
    var targetDistEl = document.getElementById("fp-target-dist");
    var targetWarmthEl = document.getElementById("fp-target-warmth");
    var wayPipsWrap = document.getElementById("fp-way-pips");
    var walkBtn = document.getElementById("fp-walk-btn");
    var walkLabel = document.getElementById("fp-walk-label");
    var guideBtn = document.getElementById("fp-guide-btn");
    var guideLabel = document.getElementById("fp-guide-label");
    var openSculptBtn = document.getElementById("fp-open-sculpt-btn");

    // Object Encounter & Music Sculptor DOM
    var encounterPanel = document.getElementById("encounter-panel");
    var encKindTag = document.getElementById("enc-kind-tag");
    var encObjectName = document.getElementById("enc-object-name");
    var encTabSculpt = document.getElementById("enc-tab-sculpt");
    var encTabStones = document.getElementById("enc-tab-stones");
    var encStoneCount = document.getElementById("enc-stone-count");
    var encPaneSculpt = document.getElementById("enc-pane-sculpt");
    var encPaneStones = document.getElementById("enc-pane-stones");
    var sliderGranular = document.getElementById("param-granular");
    var sliderWarmth = document.getElementById("param-warmth");
    var sliderPitch = document.getElementById("param-pitch");
    var sliderRadius = document.getElementById("param-radius");
    var valGranular = document.getElementById("val-granular");
    var valWarmth = document.getElementById("val-warmth");
    var valPitch = document.getElementById("val-pitch");
    var valRadius = document.getElementById("val-radius");
    var attuneBtn = document.getElementById("attune-relic-btn");
    var attuneLabel = document.getElementById("attune-relic-label");
    var encSwitchWayfinderBtn = document.getElementById("enc-switch-wayfinder-btn");
    var stonesLog = document.getElementById("stones-log");
    var leaveStoneForm = document.getElementById("leave-stone-form");
    var stoneInput = document.getElementById("stone-input");

    var glRenderer = deviceGlCanvas ? createFPShaderRenderer(deviceGlCanvas) : null;

    var fp = {
      active: false,
      hasRevealedWristOnce: false,
      quickEntry: false,
      subMode: "wayfinder", // "wayfinder" | "encounter"
      encounterDrop: null,
      encounterMix: 0,
      attuneBurst: 0,
      sculptSparks: [],
      phase: "idle",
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
      tunedDropIdx: 1,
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
      dropsRef: [],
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
        wristIllust.style.width = imgSize.toFixed(1) + "px";
        wristIllust.style.height = imgSize.toFixed(1) + "px";
        wristIllust.style.left = (pad - APERTURE.u0 * imgSize).toFixed(1) + "px";
        wristIllust.style.top = (pad - APERTURE.v0 * imgSize).toFixed(1) + "px";
      }

      syncCanvases(winW, winH);
    }

    // -------------------------------------------------------------------------
    // Dynamic Sub-Mode Switching: Wayfinder vs Object Encounter Music Sculptor
    // -------------------------------------------------------------------------
    function ensureDropParams(d) {
      if (!d.params) {
        d.params = { granular: 38, warmth: 68, pitchIdx: 3 };
      }
      if (!d.stones) {
        d.stones = [
          { text: d.line || "Stood quiet in the grass while the chord opened.", author: "Curator", when: "Oct Drop" }
        ];
      }
      return d.params;
    }

    function kindLabelFor(d) {
      if (d.kind === "easter-egg") return "TIGHT-RADIUS EASTER EGG";
      if (d.kind === "show") return "SECRET SHOW INVITE RADIUS";
      if (d.kind === "loop") return "CURATED GROUND LOOP";
      return "MULTI-TRACK SOUNDSCAPE STEM";
    }

    function setEncounterTab(which) {
      var isSculpt = which === "sculpt";
      encTabSculpt.classList.toggle("is-active", isSculpt);
      encTabSculpt.setAttribute("aria-selected", isSculpt ? "true" : "false");
      encTabStones.classList.toggle("is-active", !isSculpt);
      encTabStones.setAttribute("aria-selected", !isSculpt ? "true" : "false");
      encPaneSculpt.hidden = !isSculpt;
      encPaneStones.hidden = isSculpt;
    }

    encTabSculpt.addEventListener("click", function () { setEncounterTab("sculpt"); });
    encTabStones.addEventListener("click", function () { setEncounterTab("stones"); });

    function renderStonesList(drop) {
      if (!stonesLog || !drop) return;
      ensureDropParams(drop);
      encStoneCount.textContent = String(drop.stones.length);
      stonesLog.innerHTML = "";
      for (var i = 0; i < drop.stones.length; i++) {
        var st = drop.stones[i];
        var item = document.createElement("div");
        item.className = "stone-entry";
        item.setAttribute("role", "listitem");
        var pText = document.createElement("p");
        pText.className = "stone-text";
        pText.textContent = "\u201C" + st.text + "\u201D";
        var pMeta = document.createElement("p");
        pMeta.className = "stone-meta";
        pMeta.textContent = (st.author || "Walker") + " · " + (st.when || "In the ground");
        item.appendChild(pText);
        item.appendChild(pMeta);
        stonesLog.appendChild(item);
      }
    }

    function syncEncounterUi(drop) {
      if (!drop) return;
      var p = ensureDropParams(drop);
      encKindTag.textContent = kindLabelFor(drop);
      encObjectName.textContent = drop.title || drop.label;

      sliderGranular.value = String(Math.round(p.granular));
      valGranular.textContent = Math.round(p.granular) + "%";

      sliderWarmth.value = String(Math.round(p.warmth));
      valWarmth.textContent = Math.round(p.warmth) + "%";

      var pIdx = clamp(Math.round(p.pitchIdx), 0, PITCH_VOICINGS.length - 1);
      sliderPitch.value = String(pIdx);
      valPitch.textContent = PITCH_VOICINGS[pIdx].label;

      var outerM = Math.round(drop.outerM || 48);
      sliderRadius.value = String(clamp(outerM, 10, 90));
      valRadius.textContent = Math.round(outerM * 3.28084) + " FT";

      var isShow = drop.kind === "show";
      attuneBtn.classList.toggle("is-attuned", Boolean(drop.attuned));
      if (drop.attuned) {
        attuneLabel.textContent = isShow ? "Checked In · Live Set Unlocked" : "Attuned in Your Satchel";
      } else {
        attuneLabel.textContent = isShow ? "I'm Here · Check In for Live Tape" : "Attune Relic to Satchel";
      }

      renderStonesList(drop);
    }

    function setSubMode(mode, targetDrop) {
      fp.subMode = mode;
      if (mode === "encounter" && targetDrop) {
        fp.encounterDrop = targetDrop;
        wayfinderCradle.hidden = true;
        encounterPanel.hidden = false;
        setEncounterTab("sculpt");
        syncEncounterUi(targetDrop);
        showDropWhisper(targetDrop, 4.0);
      } else {
        wayfinderCradle.hidden = false;
        encounterPanel.hidden = true;
      }
    }

    function applySculptChange() {
      var d = fp.encounterDrop;
      if (!d) return;
      var p = ensureDropParams(d);
      p.granular = Number(sliderGranular.value);
      p.warmth = Number(sliderWarmth.value);
      p.pitchIdx = clamp(Number(sliderPitch.value), 0, PITCH_VOICINGS.length - 1);
      var newOuter = clamp(Number(sliderRadius.value), 10, 90);
      var ratio = (d.innerM || 14) / Math.max(10, d.outerM || 48);
      d.outerM = newOuter;
      d.innerM = clamp(Math.round(newOuter * clamp(ratio, 0.22, 0.4)), 4, newOuter - 4);

      valGranular.textContent = Math.round(p.granular) + "%";
      valWarmth.textContent = Math.round(p.warmth) + "%";
      valPitch.textContent = PITCH_VOICINGS[p.pitchIdx].label;
      valRadius.textContent = Math.round(d.outerM * 3.28084) + " FT";

      if (bridge.onSculptDrop) bridge.onSculptDrop(d);
    }

    [sliderGranular, sliderWarmth, sliderPitch, sliderRadius].forEach(function (el) {
      el.addEventListener("input", applySculptChange);
    });

    attuneBtn.addEventListener("click", function () {
      var d = fp.encounterDrop;
      if (!d) return;
      d.attuned = true;
      fp.attuneBurst = 1.0;
      for (var s = 0; s < 26; s++) {
        var a = (s / 26) * Math.PI * 2;
        fp.sculptSparks.push({
          x: fp.vw * 0.5,
          y: fp.vh * 0.33,
          vx: Math.cos(a) * (70 + Math.random() * 110),
          vy: Math.sin(a) * (70 + Math.random() * 110),
          life: 1.0,
          hue: d.hue || [235, 182, 91]
        });
      }
      syncEncounterUi(d);
      if (bridge.onAttuneDrop) bridge.onAttuneDrop(d);
    });

    leaveStoneForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var d = fp.encounterDrop;
      var txt = (stoneInput.value || "").trim();
      if (!d || !txt) return;
      ensureDropParams(d);
      d.stones.unshift({
        text: txt,
        author: bridge.getWalkerName ? bridge.getWalkerName() : "Walker",
        when: "Just now"
      });
      stoneInput.value = "";
      renderStonesList(d);
      fp.attuneBurst = 0.7;
      if (bridge.onLeaveStone) bridge.onLeaveStone(d);
    });

    encSwitchWayfinderBtn.addEventListener("click", function () {
      setSubMode("wayfinder");
    });

    openSculptBtn.addEventListener("click", function () {
      var target = fp.dropsRef[clamp(fp.tunedDropIdx, 0, Math.max(0, fp.dropsRef.length - 1))];
      if (target) setSubMode("encounter", target);
    });

    // -------------------------------------------------------------------------
    // Dynamic Drop Tuning Pips & Poetic Whisper
    // -------------------------------------------------------------------------
    var lastPipCount = -1;
    function rebuildWayPips(allDrops, activeDrop) {
      if (!wayPipsWrap) return;
      if (allDrops.length !== lastPipCount) {
        lastPipCount = allDrops.length;
        wayPipsWrap.innerHTML = "";
        for (var i = 0; i < Math.min(8, allDrops.length); i++) {
          (function (idx) {
            var btn = document.createElement("button");
            btn.type = "button";
            btn.id = "fp-pip-" + idx;
            btn.className = "fp-pip";
            btn.textContent = ROMAN[idx] || String(idx + 1);
            btn.title = allDrops[idx].label;
            btn.addEventListener("click", function () {
              fp.tunedDropIdx = idx;
              fp.dwellTimer = 0;
              fp.lastManualLookAt = -99999;
              setAutoGuide(true);
              if (fp.dropsRef[idx]) {
                fp.lastWhisperDrop = fp.dropsRef[idx];
                showDropWhisper(fp.dropsRef[idx], 4.5);
              }
            });
            wayPipsWrap.appendChild(btn);
          })(i);
        }
      }
      var children = wayPipsWrap.children;
      for (var j = 0; j < children.length; j++) {
        children[j].classList.toggle("is-tuned", Boolean(allDrops[j] && allDrops[j] === activeDrop));
      }
    }

    function showDropWhisper(drop, durationSec) {
      if (!drop || !poemWhisper) return;
      if (poemEyebrow) poemEyebrow.textContent = drop.eyebrow || kindLabelFor(drop);
      if (poemTitle) poemTitle.textContent = drop.title || drop.label;
      if (poemLine) poemLine.textContent = drop.line || "";
      poemWhisper.classList.add("is-visible");
      fp.whisperHideAt = performance.now() + (durationSec || 4.8) * 1000;
    }

    function setAutoGuide(on) {
      fp.autoGuide = on;
      if (guideBtn) guideBtn.setAttribute("aria-pressed", on ? "true" : "false");
      if (guideLabel) guideLabel.textContent = on ? "Guiding" : "Guide";
    }

    if (guideBtn) {
      guideBtn.addEventListener("click", function () {
        fp.lastManualLookAt = -99999;
        setAutoGuide(!fp.autoGuide);
      });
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
        arCamBtn.textContent = "No Cam API";
        setTimeout(function () { arCamBtn.textContent = "\u25C9 Live Camera"; }, 2000);
        return;
      }
      fp.camFacing = facing || fp.camFacing;
      if (fp.camStream) fp.camStream.getTracks().forEach(function (t) { t.stop(); });
      arCamBtn.textContent = "Opening...";
      navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: fp.camFacing }, width: { ideal: 1280 }, height: { ideal: 720 } },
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
        arCamBtn.textContent = "Twilight Sim";
        setTimeout(function () {
          if (!fp.camActive) arCamBtn.textContent = "\u25C9 Live Camera";
        }, 2200);
      });
    }

    arCamBtn.addEventListener("click", function () {
      if (fp.camActive) stopCamera();
      else startCamera(fp.camFacing);
    });

    arFlipBtn.addEventListener("click", function () {
      startCamera(fp.camFacing === "environment" ? "user" : "environment");
    });

    function onDeviceOrientation(e) {
      if (!fp.motionActive || !fp.active) return;
      var headingDeg = null;
      if (typeof e.webkitCompassHeading === "number") headingDeg = e.webkitCompassHeading;
      else if (typeof e.alpha === "number") headingDeg = (360 - e.alpha) % 360;
      if (headingDeg !== null) {
        var targetRad = (headingDeg * Math.PI) / 180;
        fp.heading = wrapAngle(fp.heading + wrapAngle(targetRad - fp.heading) * 0.22);
        fp.lastManualLookAt = performance.now();
      }
      if (typeof e.beta === "number") {
        fp.pitch = lerp(fp.pitch, clamp((e.beta - 78) * -0.011, -0.3, 0.3), 0.18);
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
      if (!isAr && fp.camActive) stopCamera();
    }

    modeArBtn.addEventListener("click", function () { setMode("ar"); });
    modeDevBtn.addEventListener("click", function () { setMode("device"); });

    // -------------------------------------------------------------------------
    // Entry & Exit Choreography (Wayfinder Dive & Object Encounter Dive)
    // -------------------------------------------------------------------------
    function startPortalEntry(aimDrop, allDrops, subMode) {
      if (fp.active) {
        fp.dropsRef = allDrops || fp.dropsRef;
        if (subMode === "encounter" && aimDrop) setSubMode("encounter", aimDrop);
        else setSubMode("wayfinder");
        return;
      }

      fp.active = true;
      fp.dropsRef = allDrops || [];
      fp.quickEntry = fp.hasRevealedWristOnce && subMode === "encounter";
      fp.hasRevealedWristOnce = true;
      fp.phase = fp.quickEntry ? "wrist" : "diving";
      fp.phaseStart = performance.now();
      fp.vHeading = 0;
      fp.vPitch = 0;
      fp.pitch = 0.02;
      fp.dwellTimer = 0;
      fp.lastManualLookAt = -99999;

      if (aimDrop) {
        var idx = fp.dropsRef.indexOf(aimDrop);
        if (idx >= 0) fp.tunedDropIdx = idx;
        var pos = bridge.getPosition();
        var dN = (aimDrop.lat - pos.lat) * 111320;
        var dE = (aimDrop.lon - pos.lon) * 111320 * Math.cos((pos.lat * Math.PI) / 180);
        if (Math.hypot(dE, dN) > 0.5) {
          fp.heading = Math.atan2(dE, dN);
        }
      }

      setSubMode(subMode || "wayfinder", aimDrop);
      if (subMode !== "encounter") setAutoGuide(true);

      if (poemWhisper) poemWhisper.classList.remove("is-visible");
      document.body.classList.add(fp.quickEntry ? "is-fp" : "is-diving");
      fpLayer.classList.remove("is-locked", "is-bezel-ready");
      fpLayer.style.opacity = fp.quickEntry ? "1" : "0";
      fpLayer.hidden = false;
      resize();
    }

    function enterFromTrailhead(aimDrop, allDrops) {
      startPortalEntry(aimDrop, allDrops, "wayfinder");
    }

    function enterObjectEncounter(targetDrop, allDrops) {
      startPortalEntry(targetDrop, allDrops, "encounter");
    }

    function exitToSky() {
      if (!fp.active) return;
      stopCamera();
      fp.walkingHeld = false;
      walkBtn.classList.remove("is-walking");
      if (poemWhisper) poemWhisper.classList.remove("is-visible");
      fpLayer.classList.remove("is-locked", "is-bezel-ready");
      document.body.classList.remove("is-fp", "is-diving");
      fpLayer.style.transition = "opacity 0.42s ease";
      fpLayer.style.opacity = "0";
      setTimeout(function () {
        fp.active = false;
        fp.phase = "idle";
        fpLayer.hidden = true;
        fpLayer.style.transition = "";
        bridge.onReturnToSky();
      }, 430);
    }

    exitSkyBtn.addEventListener("click", exitToSky);

    // -------------------------------------------------------------------------
    // Direct Sculpture Gesture Bending (Encounter) & 360° Drag Look (Wayfinder)
    // -------------------------------------------------------------------------
    var dragId = null;
    var lastX = 0;
    var lastY = 0;
    var dragDist = 0;
    var sculptingGesture = false;
    var pitchAccumY = 0;
    var lastProjectedDrops = [];

    deviceCanvas.addEventListener("pointerdown", function (e) {
      if (fp.phase !== "locked") return;
      deviceCanvas.setPointerCapture(e.pointerId);
      dragId = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
      dragDist = 0;
      pitchAccumY = 0;

      // Check if user touched near the floating cymatic sound sculpture in Encounter mode
      if (fp.subMode === "encounter" && fp.encounterDrop) {
        var rect = deviceCanvas.getBoundingClientRect();
        var lx = e.clientX - rect.left;
        var ly = e.clientY - rect.top;
        var scY = rect.height * 0.31;
        sculptingGesture = Math.hypot(lx - rect.width * 0.5, ly - scY) < Math.min(rect.width, rect.height) * 0.34;
      } else {
        sculptingGesture = false;
      }
    });

    deviceCanvas.addEventListener("pointermove", function (e) {
      if (e.pointerId !== dragId) return;
      var dx = e.clientX - lastX;
      var dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      dragDist += Math.hypot(dx, dy);

      if (sculptingGesture && fp.encounterDrop) {
        // Direct touch-sculpting of the live music at this object!
        var p = ensureDropParams(fp.encounterDrop);
        p.granular = clamp(p.granular + dx * 0.34, 0, 100);
        p.warmth = clamp(p.warmth - dy * 0.30, 0, 100);
        pitchAccumY -= dy;
        if (Math.abs(pitchAccumY) > 36) {
          var step = pitchAccumY > 0 ? 1 : -1;
          p.pitchIdx = clamp(p.pitchIdx + step, 0, PITCH_VOICINGS.length - 1);
          pitchAccumY = 0;
        }
        sliderGranular.value = String(Math.round(p.granular));
        sliderWarmth.value = String(Math.round(p.warmth));
        sliderPitch.value = String(p.pitchIdx);
        applySculptChange();

        // Emit luminous audio sparks from the user's finger
        var rect = deviceCanvas.getBoundingClientRect();
        fp.sculptSparks.push({
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
          vx: dx * 2.4 + (Math.random() - 0.5) * 40,
          vy: dy * 2.4 - 20 - Math.random() * 35,
          life: 0.95,
          hue: fp.encounterDrop.hue || [235, 182, 91]
        });
        if (fp.sculptSparks.length > 48) fp.sculptSparks.shift();
        return;
      }

      if (dragDist > 4) fp.lastManualLookAt = performance.now();
      fp.vHeading = -dx * 0.0046;
      fp.heading = wrapAngle(fp.heading + fp.vHeading);
      fp.vPitch = dy * 0.0022;
      fp.pitch = clamp(fp.pitch + fp.vPitch, -0.30, 0.30);
    });

    function releasePointer(e) {
      if (e.pointerId !== dragId) return;
      dragId = null;
      if (dragDist < 10 && fp.phase === "locked") {
        var rect = deviceCanvas.getBoundingClientRect();
        var tx = e.clientX - rect.left;
        var ty = e.clientY - rect.top;
        if (fp.subMode === "encounter" && sculptingGesture && fp.encounterDrop) {
          // Gentle tap on the floating sculpture plucks a harmonic pulse
          fp.attuneBurst = Math.max(fp.attuneBurst, 0.48);
          if (bridge.onPluckDrop) bridge.onPluckDrop(fp.encounterDrop);
        } else {
          var picked = pickDropAtPoint(tx, ty);
          if (picked) {
            var idx = fp.dropsRef.indexOf(picked);
            if (idx >= 0) fp.tunedDropIdx = idx;
            if (picked.distM !== undefined && picked.distM <= (picked.outerM || 52)) {
              setSubMode("encounter", picked);
            } else {
              fp.dwellTimer = 0;
              fp.lastManualLookAt = -99999;
              setAutoGuide(true);
              showDropWhisper(picked, 4.5);
            }
          }
        }
      }
      sculptingGesture = false;
    }
    deviceCanvas.addEventListener("pointerup", releasePointer);
    deviceCanvas.addEventListener("pointercancel", releasePointer);

    function setWalkHeld(on) {
      fp.walkingHeld = on;
      walkBtn.classList.toggle("is-walking", on);
      walkLabel.textContent = on ? "Striding" : "Stride";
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
      if (document.activeElement && document.activeElement.tagName === "INPUT") return;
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
      bridge.setPosition(
        pos.lat + dN / 111320,
        pos.lon + dE / (111320 * Math.cos((pos.lat * Math.PI) / 180))
      );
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
    // 60fps Frame Update
    // -------------------------------------------------------------------------
    function update(now, dt, allDrops) {
      if (!fp.active) return false;
      var tSec = now * 0.001;
      var elapsed = (now - fp.phaseStart) * 0.001;
      fp.dropsRef = allDrops;

      var vw = fp.vw;
      var vh = fp.vh;
      var cyWrist = vh * (vw < 640 ? 0.635 : 0.56);
      var minCuffSize = (vh - cyWrist + 22) / (1 - APERTURE.vc);
      var imgSize0 = Math.max(minCuffSize, clamp(Math.min(vw * 1.04, vh * 0.92), 480, 760));

      var streetPitch = fp.pitch;
      var showStreetBg = false;

      if (fp.phase === "diving") {
        showStreetBg = true;
        var fade = clamp((elapsed - 0.28) / 0.55, 0, 1);
        fpLayer.style.opacity = fade.toFixed(3);
        placeWristPortal(imgSize0 * 0.94, vw * 0.5, vh + imgSize0 * 0.48, 28, -5.5, 0.016, 22);
        if (elapsed >= 0.88) {
          fp.phase = "wrist";
          fp.phaseStart = now;
          fpLayer.style.opacity = "1";
          document.body.classList.add("is-fp");
          document.body.classList.remove("is-diving");
        }
      } else if (fp.phase === "wrist") {
        showStreetBg = true;
        var wristDur = fp.quickEntry ? 0.36 : 1.45;
        var liftT = easeOutQuart(clamp(elapsed / (fp.quickEntry ? 0.32 : 1.05), 0, 1));
        var leanIn = clamp((elapsed - wristDur * 0.5) / (wristDur * 0.5), 0, 1) * 0.06;
        streetPitch = lerp(0.02, -0.20, liftT);
        var curCy = lerp(vh + imgSize0 * 0.38, cyWrist, liftT);
        placeWristPortal(imgSize0 * (1 + leanIn), vw * 0.5, curCy, lerp(26, 11, liftT), lerp(-5, -1.3, liftT), 0.016, 22);
        if (elapsed >= wristDur) {
          fp.phase = "zooming";
          fp.phaseStart = now;
        }
      } else if (fp.phase === "zooming") {
        showStreetBg = true;
        var zoomDur = fp.quickEntry ? 0.52 : 1.08;
        var zt = easeInOutCubic(clamp(elapsed / zoomDur, 0, 1));
        var imgSize1 = Math.max(vw / APERTURE.uw, vh / APERTURE.vh) * 1.14;
        var curImg = lerp(imgSize0 * 1.06, imgSize1, zt);
        streetPitch = lerp(-0.20, 0.0, zt);
        fp.pitch = streetPitch;
        placeWristPortal(curImg, vw * 0.5, lerp(cyWrist, vh * 0.5, zt), lerp(11, 0, zt), lerp(-1.3, 0, zt), lerp(0.016, 0.002, zt), lerp(22, 0, zt));

        if (zt > 0.64) fpLayer.classList.add("is-bezel-ready");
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

          var firstDrop = fp.subMode === "encounter"
            ? fp.encounterDrop
            : allDrops[clamp(fp.tunedDropIdx, 0, Math.max(0, allDrops.length - 1))];
          if (firstDrop) showDropWhisper(firstDrop, 4.6);
        }
      } else if (fp.phase === "locked") {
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

        if (fp.subMode === "wayfinder") {
          var walkDir = (fp.walkingHeld || fp.keys.w || fp.keys.arrowup ? 1 : 0) - (fp.keys.s || fp.keys.arrowdown ? 0.75 : 0);
          if (walkDir !== 0) {
            stepForwardMeters(walkDir * 4.0 * dt);
          } else if (fp.autoGuide && dragId === null && now - fp.lockedAt > 550 && now - fp.lastManualLookAt > 2400) {
            var targetDrop = allDrops[clamp(fp.tunedDropIdx, 0, Math.max(0, allDrops.length - 1))];
            if (targetDrop) {
              var pNow = bridge.getPosition();
              var dN = (targetDrop.lat - pNow.lat) * 111320;
              var dE = (targetDrop.lon - pNow.lon) * 111320 * Math.cos((pNow.lat * Math.PI) / 180);
              var distToTarget = Math.hypot(dE, dN);
              var desiredHeading = Math.atan2(dE, dN);
              var angErr = wrapAngle(desiredHeading - fp.heading);

              fp.heading = wrapAngle(fp.heading + angErr * Math.min(1, dt * 2.5));
              fp.pitch = lerp(fp.pitch, 0.0, Math.min(1, dt * 1.8));

              var stopRadius = Math.max(4.5, (targetDrop.innerM || 14) * 0.52);
              if (distToTarget > stopRadius) {
                if (Math.abs(angErr) < 0.75) {
                  var speed = lerp(2.2, 4.0, clamp((distToTarget - stopRadius) / 28, 0, 1));
                  stepForwardMeters(speed * dt * Math.cos(angErr * 0.7));
                }
              } else {
                if (fp.lastWhisperDrop !== targetDrop) {
                  fp.lastWhisperDrop = targetDrop;
                  showDropWhisper(targetDrop, 4.8);
                }
                fp.dwellTimer += dt;
                fp.heading = wrapAngle(fp.heading + Math.sin(tSec * 0.5) * 0.08 * dt);
                if (fp.dwellTimer >= 4.6 && allDrops.length > 1) {
                  fp.dwellTimer = 0;
                  fp.tunedDropIdx = (fp.tunedDropIdx + 1) % allDrops.length;
                  if (fp.tunedDropIdx === 0 && allDrops.length > 2) fp.tunedDropIdx = 1;
                  var nextDrop = allDrops[fp.tunedDropIdx];
                  if (nextDrop) {
                    fp.lastWhisperDrop = nextDrop;
                    showDropWhisper(nextDrop, 4.6);
                  }
                }
              }
            }
          }
        }
      }

      if (poemWhisper && fp.whisperHideAt > 0 && now > fp.whisperHideAt) {
        poemWhisper.classList.remove("is-visible");
        fp.whisperHideAt = 0;
      }

      fp.arMixCurrent = lerp(fp.arMixCurrent, fp.mode === "ar" ? 1.0 : 0.0, Math.min(1, dt * 5.5));
      var hasVideo = fp.camActive && arVideo.readyState >= 2 && arVideo.videoWidth > 0;
      fp.camMixCurrent = lerp(fp.camMixCurrent, hasVideo ? 1.0 : 0.0, Math.min(1, dt * 5.0));
      fp.encounterMix = lerp(fp.encounterMix, fp.subMode === "encounter" ? 1.0 : 0.0, Math.min(1, dt * 6.0));
      fp.attuneBurst = Math.max(0, fp.attuneBurst - dt * 1.4);

      for (var spIdx = fp.sculptSparks.length - 1; spIdx >= 0; spIdx--) {
        var sp = fp.sculptSparks[spIdx];
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.life -= dt * 1.35;
        if (sp.life <= 0) fp.sculptSparks.splice(spIdx, 1);
      }

      var pos = bridge.getPosition();
      var metrics = computeDropMetrics(pos.lat, pos.lon, allDrops);
      bridge.updateAudio(metrics.audioList, metrics.stoneHush);

      rebuildWayPips(allDrops, metrics.guide ? metrics.guide.ref : null);

      var deg = Math.round((((fp.heading * 180) / Math.PI) % 360 + 360) % 360);
      headingText.textContent = (deg < 10 ? "00" : deg < 100 ? "0" : "") + deg + "° " + cardinalFromDeg(deg);

      if (metrics.guide) {
        var g = metrics.guide;
        targetNameEl.textContent = g.ref.label.toUpperCase();
        targetDistEl.textContent = Math.round(g.distM * 3.28084) + " FT";
        var absDeg = Math.abs((g.relAngle * 180) / Math.PI);
        if (g.distM <= g.ref.innerM) {
          targetWarmthEl.textContent = "INSIDE · TAP SCULPT";
        } else if (absDeg < 15) {
          targetWarmthEl.textContent = fp.autoGuide ? "LOCKED · GUIDING" : "LOCKED · STRIDE";
        } else {
          targetWarmthEl.textContent = "TURN " + (g.relAngle < 0 ? "LEFT" : "RIGHT") + " " + Math.round(absDeg) + "°";
        }
      }

      var earthSurface = bridge.getEarthSurface ? bridge.getEarthSurface(now) : null;
      if (showStreetBg) {
        renderStreetBackdrop(streetCtx, vw, vh, fp.dpr, tSec, fp.heading, streetPitch, metrics.projected);
      }

      var winW = Math.max(1, deviceCanvas.width / fp.dpr);
      var winH = Math.max(1, deviceCanvas.height / fp.dpr);
      var bobNorm = (Math.sin(fp.walkCycle) * 2.4) / Math.max(240, winH);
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
          encounterMix: fp.encounterMix,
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

      var focusRef = fp.subMode === "encounter" && fp.encounterDrop
        ? fp.encounterDrop
        : allDrops[clamp(fp.tunedDropIdx, 0, Math.max(0, allDrops.length - 1))] || null;
      var guide = null;

      for (var i = 0; i < allDrops.length; i++) {
        var d = allDrops[i];
        var dN = (d.lat - lat) * 111320;
        var dE = (d.lon - lon) * 111320 * cosLat;
        var distM = Math.hypot(dE, dN);
        var bearing = Math.atan2(dE, dN);
        var relAngle = wrapAngle(bearing - fp.heading);

        var gain = 0;
        if (fp.subMode === "encounter" && fp.encounterDrop === d) {
          // When interacting face-to-face with an object in Encounter mode, bring its stem forward clearly so you hear every parameter bend!
          gain = 1.0;
        } else if (distM <= d.innerM) {
          gain = 1.0;
        } else if (distM < d.outerM) {
          var n = 1 - (distM - d.innerM) / Math.max(1, d.outerM - d.innerM);
          gain = n * n * (3 - 2 * n);
        }
        if (d.stem === "stone" && gain > stoneHush) stoneHush = gain;

        var pan = fp.subMode === "encounter" && fp.encounterDrop === d
          ? 0
          : clamp(Math.sin(relAngle) * (1 - gain * 0.22), -0.94, 0.94);

        leftEar += gain * (1 - Math.max(0, pan));
        rightEar += gain * (1 + Math.min(0, pan));

        audioList.push({ ref: d, stem: d.stem, customVoice: d.customVoice, gain: gain, pan: pan });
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
        if (d === focusRef) guide = item;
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

    function renderStreetBackdrop(ctx, w, h, dpr, tSec, heading, pitch) {
      ctx.save();
      ctx.scale(dpr, dpr);
      var horizonY = h * (0.44 + pitch * 0.5);
      var focal = (w * 0.5) / Math.tan((34 * Math.PI) / 180);
      var sky = ctx.createLinearGradient(0, 0, 0, Math.max(40, horizonY + 24));
      sky.addColorStop(0, "#04080c");
      sky.addColorStop(1, "#183339");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, Math.max(0, horizonY + 2));
      ctx.fillStyle = "#081417";
      ctx.fillRect(0, Math.max(0, horizonY), w, h - Math.max(0, horizonY));
      for (var i = 0; i < PARK_TREES.length; i++) {
        var tr = PARK_TREES[i];
        var rel = wrapAngle(tr.angle - heading);
        var zCam = tr.dist * Math.cos(rel);
        if (zCam <= 1.2) continue;
        var sx = w * 0.5 + ((tr.dist * Math.sin(rel)) / zCam) * focal;
        var crownPx = (tr.crownW / zCam) * focal;
        var topY = horizonY - ((tr.height - 1.65) / zCam) * focal;
        var fog = clamp(1 - tr.dist / 56, 0.14, 0.75);
        ctx.fillStyle = "rgba(24, 62, 56, " + (fog * 0.45).toFixed(3) + ")";
        ctx.beginPath();
        ctx.arc(sx, topY + crownPx * 0.3, crownPx * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // 2D Vector HUD + Floating 3D Kinetic Cymatic Object Sculpture Renderer
    // -------------------------------------------------------------------------
    function renderInstrumentHud(ctx, w, h, dpr, tSec, horizonNorm, metrics, earthSurface) {
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      var horizonY = h * horizonNorm;
      var focal = (w * 0.5) / 0.6745;
      var isCompact = w < 300 || h < 250;
      lastProjectedDrops = [];

      if (fp.subMode === "encounter" && fp.encounterDrop) {
        // Draw interactive floating 3D Kinetic Cymatic Sound Sculpture in upper-center AR/Device glass!
        var scR = isCompact ? Math.min(w, h) * 0.28 : clamp(Math.min(w, h * 0.52) * 0.28, 68, 126);
        var scY = isCompact ? h * 0.52 : clamp(h * 0.32, 130, h - 330);
        drawEncounterSculpture(ctx, w * 0.5, scY, scR, tSec, fp.encounterDrop);
      } else {
        var drops = metrics.projected;
        var guide = metrics.guide;
        for (var i = 0; i < drops.length; i++) {
          var d = drops[i];
          var zCam = d.distM * Math.cos(d.relAngle);
          if (zCam <= 1.0) continue;
          var sx = w * 0.5 + ((d.distM * Math.sin(d.relAngle)) / zCam) * focal;
          var groundY = clamp(horizonY + (1.65 / Math.max(2.2, zCam)) * focal * 0.55, horizonY + 4, h * 0.82);
          var plumeH = clamp(5.8 / Math.pow(Math.max(2, d.distM), 0.68), 0.16, 0.56) * h;
          var topY = groundY - plumeH;
          if (sx >= -80 && sx <= w + 80) {
            lastProjectedDrops.push({ ref: d.ref, inFront: true, sx: sx, groundY: groundY, topY: topY });
            if (!isCompact && fp.phase === "locked") {
              drawBeaconReticleAndCallout(ctx, w, h, sx, groundY, topY, tSec, d, guide && guide.ref === d.ref);
            }
          }
        }

        if (!isCompact && guide && Math.abs(guide.relAngle) > 0.44 && guide.distM > guide.ref.innerM) {
          drawOffAxisDiviningArc(ctx, w, h, horizonY, tSec, guide);
        }

        var isDevice = fp.arMixCurrent < 0.5;
        var astrolabeR = isCompact
          ? clamp(Math.min(w, h) * 0.25, 28, 46)
          : lerp(clamp(Math.min(w, h) * 0.21, 74, 108), clamp(Math.min(w, h) * 0.15, 56, 80), fp.arMixCurrent);
        var astrolabeY = isCompact
          ? h * 0.64
          : clamp(h - 114 - astrolabeR, horizonY + astrolabeR * 0.6, h - astrolabeR - 86);
        drawCymaticAstrolabe(ctx, w * 0.5, astrolabeY, astrolabeR, tSec, drops, guide, earthSurface, isDevice, isCompact);
      }

      // Render touch-sculpting sparks
      if (fp.sculptSparks.length) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (var s = 0; s < fp.sculptSparks.length; s++) {
          var sp = fp.sculptSparks[s];
          ctx.fillStyle = "rgba(" + sp.hue[0] + "," + sp.hue[1] + "," + sp.hue[2] + "," + clamp(sp.life, 0, 1).toFixed(3) + ")";
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 1.5 + sp.life * 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (!isCompact && fp.phase === "locked") {
        drawTopAzimuthTape(ctx, w);
        drawBinauralBezelLadders(ctx, w, h, tSec, metrics.leftEar, metrics.rightEar);
      }

      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // Floating 3D Kinetic Cymatic Sound Sculpture (Reacts Live to Granular,
    // Filter Warmth, Harmonic Voicing, and Direct Touch Swipes!)
    // -------------------------------------------------------------------------
    function drawEncounterSculpture(ctx, cx, cy, r, tSec, drop) {
      var p = ensureDropParams(drop);
      var col = drop.hue || [235, 182, 91];
      var rgb = col[0] + "," + col[1] + "," + col[2];
      var granNorm = p.granular / 100;
      var warmNorm = p.warmth / 100;
      var pitchFactor = 0.75 + (p.pitchIdx / 8) * 0.85;
      var hoverY = cy + Math.sin(tSec * 1.7) * 5;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      // Attune shockwave burst
      if (fp.attuneBurst > 0.01) {
        var bR = r * (1.0 + (1.0 - fp.attuneBurst) * 1.8);
        ctx.strokeStyle = "rgba(248, 228, 184, " + (fp.attuneBurst * 0.85).toFixed(3) + ")";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(cx, hoverY, bR, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 1. Radiant core nebula
      var aura = ctx.createRadialGradient(cx, hoverY, 4, cx, hoverY, r * (1.35 + granNorm * 0.45));
      aura.addColorStop(0, "rgba(255, 248, 228, " + (0.42 + warmNorm * 0.25).toFixed(3) + ")");
      aura.addColorStop(0.42, "rgba(" + rgb + ", " + (0.28 + warmNorm * 0.18).toFixed(3) + ")");
      aura.addColorStop(1, "rgba(" + rgb + ", 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, hoverY, r * (1.35 + granNorm * 0.45), 0, Math.PI * 2);
      ctx.fill();

      // 2. Orbiting Microcosm Granular Cloud Particles (density & orbit speed scale with Granular%)
      var grainCount = Math.round(10 + granNorm * 38);
      for (var g = 0; g < grainCount; g++) {
        var gAng = (g / grainCount) * Math.PI * 2 + tSec * (0.4 + granNorm * 1.3) * (g % 2 === 0 ? 1 : -0.7);
        var gTilt = Math.sin(g * 2.7 + tSec * 1.2) * 0.45;
        var gOrb = r * (0.55 + 0.65 * ((g * 0.618) % 1) + granNorm * 0.25);
        var gx = cx + Math.cos(gAng) * gOrb;
        var gy = hoverY + Math.sin(gAng) * gOrb * (0.48 + 0.4 * Math.abs(gTilt));
        var gAlpha = 0.25 + 0.65 * granNorm * (0.5 + 0.5 * Math.sin(tSec * 3.5 + g));
        ctx.fillStyle = g % 3 === 0
          ? "rgba(248, 228, 184, " + gAlpha.toFixed(3) + ")"
          : "rgba(" + rgb + ", " + gAlpha.toFixed(3) + ")";
        ctx.beginPath();
        ctx.arc(gx, gy, 1.2 + (g % 3) * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Multi-petal 3D Chladni Harmonic Standing-Wave Rings (harmonics scale with Pitch Voicing!)
      var lobes = 3 + Math.round(p.pitchIdx);
      for (var layer = 0; layer < 3; layer++) {
        var ringR = r * (0.52 + layer * 0.22);
        var waveAmp = r * (0.05 + warmNorm * 0.11) * (1 + layer * 0.2);
        var rotOff = tSec * (layer % 2 === 0 ? 0.7 : -0.55) * pitchFactor;
        ctx.beginPath();
        for (var a = 0; a <= 120; a++) {
          var th = (a / 120) * Math.PI * 2;
          var mod = Math.sin(th * lobes + rotOff * 3) * Math.cos(th * 2 - tSec * 1.6) * waveAmp;
          var rad = ringR + mod;
          var px = cx + Math.cos(th) * rad;
          var py = hoverY + Math.sin(th) * rad * (layer === 1 ? 0.74 : 1.0);
          if (a === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.strokeStyle = layer === 0
          ? "rgba(248, 232, 192, 0.86)"
          : "rgba(" + rgb + ", " + (0.72 - layer * 0.18).toFixed(3) + ")";
        ctx.lineWidth = layer === 0 ? 1.6 : 1.15;
        ctx.stroke();
      }

      // 4. Archetype-Specific Inner Sacred Artifact Core
      if (drop.kind === "easter-egg" || drop.stem === "stone") {
        // Levitating Inscribed Sandstone Monolith
        var mw = r * 0.44;
        var mh = r * 0.72;
        ctx.strokeStyle = "rgba(248, 224, 175, 0.92)";
        ctx.fillStyle = "rgba(226, 132, 92, 0.18)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cx, hoverY - mh);
        ctx.lineTo(cx + mw, hoverY - mh * 0.35);
        ctx.lineTo(cx + mw * 0.82, hoverY + mh * 0.85);
        ctx.lineTo(cx - mw * 0.82, hoverY + mh * 0.85);
        ctx.lineTo(cx - mw, hoverY - mh * 0.35);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Inner glowing prophetic rune rings
        ctx.beginPath();
        ctx.arc(cx, hoverY, mw * 0.46, 0, Math.PI * 2);
        ctx.stroke();
      } else if (drop.stem === "violin") {
        // Suspended Bowed-String Resonator with Vibrating Harmonic Strings
        var dh = r * 0.78;
        var dw = r * 0.46;
        ctx.strokeStyle = "rgba(248, 224, 172, 0.9)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx, hoverY - dh);
        ctx.lineTo(cx + dw, hoverY);
        ctx.lineTo(cx, hoverY + dh);
        ctx.lineTo(cx - dw, hoverY);
        ctx.closePath();
        ctx.stroke();

        for (var st = -2; st <= 2; st++) {
          var sxOff = st * (dw * 0.22);
          var vib = Math.sin(tSec * 18 * pitchFactor + st) * (2.5 + warmNorm * 5);
          ctx.strokeStyle = "rgba(255, 244, 212, 0.75)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(cx + sxOff * 0.3, hoverY - dh * 0.78);
          ctx.quadraticCurveTo(cx + sxOff + vib, hoverY, cx + sxOff * 0.3, hoverY + dh * 0.78);
          ctx.stroke();
        }
      } else if (drop.kind === "show") {
        // Secret-Show Transmission Prism
        for (var pRing = 0; pRing < 3; pRing++) {
          var pr = r * (0.25 + pRing * 0.22);
          ctx.save();
          ctx.translate(cx, hoverY);
          ctx.rotate(tSec * (0.5 + pRing * 0.3) * (pRing % 2 ? -1 : 1));
          ctx.strokeStyle = pRing === 0 ? "#f8e4b8" : "rgba(226, 88, 62, 0.85)";
          ctx.lineWidth = 1.4;
          ctx.strokeRect(-pr, -pr, pr * 2, pr * 2);
          ctx.restore();
        }
      } else {
        // Botanical / Ferrofluid Vessel Core with Vertical Harmonic Filaments
        for (var f = -3; f <= 3; f++) {
          var fx = cx + f * (r * 0.11);
          var fH = Math.sqrt(Math.max(0, 1 - Math.pow(f / 3.6, 2))) * r * 0.56;
          var sway = Math.sin(tSec * 5.2 * pitchFactor + f * 0.9) * (3 + granNorm * 6);
          ctx.strokeStyle = "rgba(248, 238, 210, 0.65)";
          ctx.lineWidth = 1.05;
          ctx.beginPath();
          ctx.moveTo(fx, hoverY - fH);
          ctx.quadraticCurveTo(fx + sway, hoverY, fx, hoverY + fH);
          ctx.stroke();
        }
      }

      ctx.restore();

      // Subtle etched caption below sculpture
      if (r > 54) {
        ctx.save();
        ctx.font = "500 9.5px 'DM Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillStyle = "rgba(248, 228, 184, 0.78)";
        var attTag = drop.attuned ? " · ATTUNED" : " · SWIPE RELIC TO BEND SOUND";
        ctx.fillText((PITCH_VOICINGS[p.pitchIdx].label + " · GRAIN " + Math.round(p.granular) + "%" + attTag).toUpperCase(), cx, hoverY + r * 1.18);
        ctx.restore();
      }
    }

    function drawBeaconReticleAndCallout(ctx, w, h, sx, groundY, topY, tSec, d, isGuide) {
      var col = d.hue;
      var rgb = col[0] + ", " + col[1] + ", " + col[2];
      var heartY = lerp(groundY, topY, 0.42);
      var ft = Math.round(d.distM * 3.28084);
      var distAlpha = clamp(1.15 - d.distM / 220, 0.28, 0.92);

      ctx.save();
      if (isGuide) {
        var alignLock = clamp(1 - Math.abs(d.relAngle) / 0.38, 0, 1);
        var retR = lerp(32, 20, alignLock) + Math.sin(tSec * 2.6) * 1.5;
        ctx.strokeStyle = "rgba(235, 182, 91, " + (0.35 + 0.45 * alignLock).toFixed(3) + ")";
        ctx.lineWidth = 1.15;
        for (var seg = 0; seg < 2; seg++) {
          var startA = tSec * 0.45 + seg * Math.PI - 0.52;
          ctx.beginPath();
          ctx.arc(sx, heartY, retR, startA, startA + 1.04);
          ctx.stroke();
        }
      } else {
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

      var edgeClear = Math.min(sx, w - sx);
      var edgeFade = isGuide ? clamp((edgeClear - 12) / 36, 0.25, 1.0) : clamp((edgeClear - 28) / 56, 0.0, 1.0);
      if (edgeFade > 0.02) {
        var whisperActive = poemWhisper && poemWhisper.classList.contains("is-visible");
        var labelY = clamp(topY - 12, whisperActive ? 168 : 114, h - 252);
        ctx.font = (isGuide ? "500 10px" : "400 9.5px") + " 'DM Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillStyle = isGuide
          ? "rgba(248, 228, 184, " + (0.95 * edgeFade).toFixed(3) + ")"
          : "rgba(239, 234, 224, " + (distAlpha * 0.72 * edgeFade).toFixed(3) + ")";
        var labelText = d.ref.label.toUpperCase() + " · " + ft + " FT";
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
      var dir = isLeft ? -1 : 1;

      ctx.save();
      var startX = w * 0.5 + dir * 24;
      var endX = isLeft ? 48 : w - 48;
      var grad = ctx.createLinearGradient(startX, yMid, endX, yMid);
      grad.addColorStop(0, "rgba(235, 182, 91, 0)");
      grad.addColorStop(1, "rgba(" + rgb + ", " + (0.78 * strength).toFixed(3) + ")");
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.3;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(startX, yMid + 12);
      ctx.quadraticCurveTo((startX + endX) * 0.5, yMid - 22, endX, yMid);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = "500 9.5px 'DM Mono', monospace";
      ctx.textAlign = isLeft ? "left" : "right";
      ctx.fillStyle = "rgba(248, 228, 184, " + (0.85 * strength).toFixed(3) + ")";
      ctx.fillText(
        isLeft ? "\u2039 TURN LEFT · " + guide.ref.label.toUpperCase() : guide.ref.label.toUpperCase() + " · TURN RIGHT \u203A",
        isLeft ? 52 : w - 52,
        yMid - 12
      );
      ctx.restore();
    }

    function drawCymaticAstrolabe(ctx, cx, cy, r, tSec, drops, guide, earthSurface, isDevice, isCompact) {
      var maxRangeM = 215;
      function radarNorm(meters) {
        return Math.pow(clamp(meters / maxRangeM, 0, 1), 0.72) * 0.88;
      }
      var alignLock = guide ? clamp(1 - Math.abs(guide.relAngle) / 0.32, 0, 1) : 0;

      ctx.save();
      var waveSteps = isCompact ? 56 : 96;
      var amp = (2.2 + alignLock * 2.2) * (isCompact ? 0.55 : 1.0);
      ctx.beginPath();
      for (var s = 0; s <= waveSteps; s++) {
        var th = (s / waveSteps) * Math.PI * 2;
        var rr = r * 1.06 + Math.cos(th * 8) * alignLock * amp + Math.sin(th * 7 + tSec * 3.8) * (1 - alignLock * 0.65) * amp * 0.7;
        var wx = cx + Math.cos(th) * rr;
        var wy = cy + Math.sin(th) * rr;
        if (s === 0) ctx.moveTo(wx, wy);
        else ctx.lineTo(wx, wy);
      }
      ctx.closePath();
      ctx.strokeStyle = alignLock > 0.55 ? "rgba(235, 182, 91, 0.55)" : "rgba(100, 203, 176, 0.34)";
      ctx.lineWidth = 1.1;
      ctx.stroke();

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = isDevice ? "rgba(5, 11, 15, 0.94)" : "rgba(6, 13, 17, 0.78)";
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);

      if (earthSurface && earthSurface.canvas) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-fp.heading);
        ctx.globalAlpha = 0.34;
        ctx.drawImage(earthSurface.canvas, -r * 1.15, -r * 1.15, r * 2.3, r * 2.3);
        ctx.restore();
      }

      var fovHalf = (34 * Math.PI) / 180;
      ctx.fillStyle = "rgba(235, 182, 91, 0.14)";
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r * 0.98, -Math.PI * 0.5 - fovHalf, -Math.PI * 0.5 + fovHalf);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = "rgba(235, 182, 91, 0.62)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      if (guide) {
        var gTheta = guide.relAngle - Math.PI * 0.5;
        var needleLen = Math.min(r * 0.74, Math.max(r * 0.34, r * radarNorm(guide.distM) * 0.92));
        var perp = gTheta + Math.PI * 0.5;
        var nw = isCompact ? 2.0 : 2.8;
        ctx.fillStyle = "#ebb65b";
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(gTheta) * needleLen, cy + Math.sin(gTheta) * needleLen);
        ctx.lineTo(cx + Math.cos(perp) * nw, cy + Math.sin(perp) * nw);
        ctx.lineTo(cx - Math.cos(perp) * nw, cy - Math.sin(perp) * nw);
        ctx.closePath();
        ctx.fill();
      }

      for (var i = 0; i < drops.length; i++) {
        var d = drops[i];
        var theta = d.relAngle - Math.PI * 0.5;
        var bx = cx + Math.cos(theta) * (r * radarNorm(d.distM));
        var by = cy + Math.sin(theta) * (r * radarNorm(d.distM));
        for (var pIdx = 0; pIdx < lastProjectedDrops.length; pIdx++) {
          if (lastProjectedDrops[pIdx].ref === d.ref) {
            lastProjectedDrops[pIdx].rx = bx;
            lastProjectedDrops[pIdx].ry = by;
          }
        }
        if (!lastProjectedDrops.some(function (x) { return x.ref === d.ref; })) {
          lastProjectedDrops.push({ ref: d.ref, inFront: false, rx: bx, ry: by });
        }
        ctx.fillStyle = "rgba(" + d.hue[0] + "," + d.hue[1] + "," + d.hue[2] + ",0.95)";
        ctx.beginPath();
        ctx.arc(bx, by, guide && guide.ref === d.ref ? 3.8 : 2.6, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = "#081116";
      ctx.strokeStyle = "#ebb65b";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(cx, cy, isCompact ? 2.5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    function drawTopAzimuthTape(ctx, w) {
      var y0 = 47;
      var spanW = Math.min(230, w * 0.48);
      ctx.save();
      ctx.beginPath();
      ctx.rect((w - spanW) * 0.5, y0 - 4, spanW, 14);
      ctx.clip();
      var pxPerRad = spanW / 1.1;
      var baseDeg = Math.round(((fp.heading * 180) / Math.PI) / 10) * 10;
      for (var d = baseDeg - 50; d <= baseDeg + 50; d += 10) {
        var diff = wrapAngle((d * Math.PI) / 180 - fp.heading);
        var tx = w * 0.5 + diff * pxPerRad;
        var major = ((d % 30) + 30) % 30 === 0;
        ctx.strokeStyle = major ? "rgba(235, 182, 91, 0.55)" : "rgba(239, 234, 224, 0.2)";
        ctx.beginPath();
        ctx.moveTo(tx, y0);
        ctx.lineTo(tx, y0 + (major ? 6 : 3.5));
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawBinauralBezelLadders(ctx, w, h, tSec, leftEar, rightEar) {
      var rungs = 11;
      var spanH = clamp(h * 0.24, 100, 180);
      var yTop = h * 0.46 - spanH * 0.5;
      ctx.save();
      for (var side = 0; side < 2; side++) {
        var isLeft = side === 0;
        var energy = clamp((isLeft ? leftEar : rightEar) * 0.85, 0.1, 1.0);
        var xBase = isLeft ? 17 : w - 17;
        var dir = isLeft ? 1 : -1;
        for (var k = 0; k < rungs; k++) {
          var norm = 1 - Math.abs((k / (rungs - 1)) * 2 - 1);
          var y = yTop + (k / (rungs - 1)) * spanH;
          var wave = 0.65 + 0.35 * Math.sin(tSec * 4.1 + k * 0.7 + side * 1.9);
          var len = 3 + norm * 6 * energy * wave;
          ctx.strokeStyle = "rgba(235, 182, 91, " + (0.16 + 0.48 * norm * energy).toFixed(3) + ")";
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
      enterObjectEncounter: enterObjectEncounter,
      exitToSky: exitToSky,
      update: update
    };
  };
})();
