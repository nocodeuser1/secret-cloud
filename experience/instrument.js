/* ==========================================================================
   The Secret Cloud — First-Person Musician's Horizon Lens & Stem Modulator
   (experience/instrument.js)
   Operates inside the unified inner phone bezel (#device-bezel):
     - Gloved-wrist astrolabe portal zoom into fullscreen Horizon sound-light
     - Native mobile Motion / Compass orientation (iOS & Android) + optional
       1-tap AR Camera optical overlay (off by default; World / Device modes)
     - In-place Stem Modulator & Quiet Stones drawer (#encounter-panel)
     - Live-Play Granular Synth cymatic standing-wave ripples across the horizon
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

  // Exact normalized inner-aperture bounds of experience/assets/wrist-artifact.webp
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
        crownW: 3.4 + rnd() * 4.8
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
    "uniform float u_camAspect;",
    "uniform float u_walkPhase;",
    "uniform float u_encounterMix;",
    "uniform float u_playEnergy;",
    "uniform float u_welcomeBloom;",
    "uniform float u_atmo;",
    "uniform float u_dreamMix;",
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

    "  bool isZine = u_atmo > 2.5 && u_arMix > 0.5;",
    "  bool isRain = u_atmo > 1.5 && u_atmo <= 2.5;",
    "  bool isDusk = u_atmo > 0.5 && u_atmo <= 1.5;",

    "  float skyT = clamp(-dy / max(0.08, u_horizonY), 0.0, 1.0);",
    "  vec3 skyHor = isZine ? vec3(0.93, 0.89, 0.81) : isDusk ? vec3(0.32, 0.165, 0.112) : isRain ? vec3(0.115, 0.195, 0.235) : vec3(0.095, 0.205, 0.228);",
    "  vec3 skyZen = isZine ? vec3(0.85, 0.81, 0.72) : isDusk ? vec3(0.075, 0.042, 0.058) : isRain ? vec3(0.026, 0.052, 0.072) : vec3(0.022, 0.045, 0.068);",
    "  vec3 arSky = mix(skyHor, skyZen, pow(skyT, 0.72));",

    "  float aurN = fbm(vec2(worldAz * 1.8 + u_time * 0.04, dy * 4.2 - u_time * 0.07));",
    "  float aurCurtain = smoothstep(0.46, 0.84, aurN) * smoothstep(0.0, 0.34, -dy) * (1.0 - smoothstep(0.24, 0.52, -dy));",
    "  vec3 aurBase = isDusk ? vec3(0.92, 0.54, 0.28) : isRain ? vec3(0.36, 0.74, 0.80) : vec3(0.24, 0.74, 0.62);",
    "  vec3 aurTint = mix(aurBase, u_guideHue, 0.45 + 0.35 * sin(worldAz * 2.0 + u_time * 0.4));",
    "  if (isZine) {",
    "    arSky = mix(arSky, vec3(0.76, 0.81, 0.75), aurCurtain * 0.36);",
    "  } else {",
    "    arSky += aurCurtain * aurTint * (0.26 + u_playEnergy * 0.22 + u_welcomeBloom * 0.36);",
    "  }",

    "  if (!isZine) {",
    "    vec2 sc = vec2(worldAz * 19.3, dy * 38.0);",
    "    vec2 si = floor(sc);",
    "    vec2 sf = fract(sc) - 0.5;",
    "    float sh = hash(si * vec2(1.37, 2.91) + 0.13);",
    "    vec2 sJit = (vec2(hash(si + 7.13), hash(si + 19.37)) - 0.5) * 0.62;",
    "    float sDist = length((sf - sJit) * vec2(1.0, 1.15));",
    "    float starTw = 0.45 + 0.55 * sin(u_time * 1.8 + sh * 43.0);",
    "    float pinpoint = smoothstep(0.095, 0.015, sDist) * step(0.915, sh) * smoothstep(0.05, 0.25, -dy);",
    "    arSky += pinpoint * starTw * (isDusk ? vec3(1.0, 0.84, 0.62) : vec3(0.95, 0.87, 0.68)) * (isRain ? 0.32 : 0.72);",
    "  }",

    "  float farTreeH = 0.025 + 0.022 * fbm(vec2(worldAz * 4.5, 1.7)) + 0.012 * sin(worldAz * 7.0);",
    "  float nearSway = sin(u_time * 0.65 + worldAz * 3.0) * 0.004;",
    "  float trailClear = 1.0 - 0.58 * exp(-pow(wrapA(viewAng - u_guide.x) * 2.6, 2.0));",
    "  float midTreeH = (0.048 + 0.068 * pow(fbm(vec2(worldAz * 7.2 + nearSway, 4.3)), 1.35)) * trailClear;",
    "  float inFarCanopy = smoothstep(-farTreeH - 0.008, -farTreeH + 0.006, dy) * (1.0 - smoothstep(0.004, 0.02, dy));",
    "  float inMidCanopy = smoothstep(-midTreeH - 0.012, -midTreeH + 0.010, dy) * (1.0 - smoothstep(0.006, 0.028, dy));",
    "  float leafTex = fbm(vec2(worldAz * 26.0, dy * 42.0));",
    "  vec3 farCanCol = isZine ? vec3(0.55, 0.66, 0.60) : isDusk ? vec3(0.11, 0.072, 0.075) : isRain ? vec3(0.044, 0.088, 0.112) : vec3(0.042, 0.085, 0.098);",
    "  vec3 canopyDark = isZine ? vec3(0.16, 0.36, 0.31) : isDusk ? vec3(0.072, 0.056, 0.052) : isRain ? vec3(0.032, 0.078, 0.096) : vec3(0.035, 0.075, 0.082);",
    "  vec3 canopyLite = isZine ? vec3(0.28, 0.52, 0.44) : isDusk ? vec3(0.26, 0.18, 0.12) : isRain ? vec3(0.088, 0.215, 0.228) : vec3(0.085, 0.195, 0.178);",
    "  vec3 canopyCol = mix(canopyDark, canopyLite, leafTex);",
    "  arSky = mix(arSky, farCanCol, inFarCanopy * 0.85);",
    "  arSky = mix(arSky, canopyCol, inMidCanopy * 0.92);",

    "  if (u_camMix > 0.01) {",
    "    float viewAsp = max(0.2, u_res.x / max(1.0, u_res.y));",
    "    float cAsp = max(0.2, u_camAspect);",
    "    vec2 coverScale = viewAsp > cAsp ? vec2(1.0, cAsp / viewAsp) : vec2(viewAsp / cAsp, 1.0);",
    "    float rawX = u_camMirror > 0.5 ? 1.0 - v_uv.x : v_uv.x;",
    "    vec2 camUv = clamp((vec2(rawX, v_uv.y) - 0.5) * coverScale + 0.5, vec2(0.002), vec2(0.998));",
    "    vec2 cStep = (1.5 / max(u_res, vec2(1.0))) * coverScale;",
    "    vec3 camC = texture2D(u_camTex, camUv).rgb;",
    "    float cE = luma(texture2D(u_camTex, clamp(camUv + vec2(cStep.x, 0.0), 0.001, 0.999)).rgb);",
    "    float cW = luma(texture2D(u_camTex, clamp(camUv - vec2(cStep.x, 0.0), 0.001, 0.999)).rgb);",
    "    float cS = luma(texture2D(u_camTex, clamp(camUv + vec2(0.0, cStep.y), 0.001, 0.999)).rgb);",
    "    float cN = luma(texture2D(u_camTex, clamp(camUv - vec2(0.0, cStep.y), 0.001, 0.999)).rgb);",
    "    float camEdge = clamp(length(vec2(cE - cW, cS - cN)) * 3.2, 0.0, 1.0);",
    "    vec3 camGrade = pow(clamp(camC, 0.0, 1.0), vec3(1.02, 0.97, 0.95)) * vec3(0.84, 0.93, 0.94);",
    "    camGrade += smoothstep(0.12, 0.48, camEdge) * mix(vec3(0.32, 0.80, 0.68), u_guideHue, 0.5) * 0.34;",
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

    "    vec3 arGround;",
    "    if (isZine) {",
    "      vec3 vellum = mix(vec3(0.83, 0.78, 0.68), vec3(0.94, 0.90, 0.82), clamp(satLum * 0.9 + 0.14 + nearDetail * 0.25, 0.0, 1.0));",
    "      arGround = mix(vellum, vec3(0.18, 0.44, 0.37), foliage * 0.74);",
    "      arGround = mix(arGround, vec3(0.70, 0.28, 0.14), contour * 0.52 * groundFog);",
    "    } else if (isDusk) {",
    "      vec3 dSoil = mix(vec3(0.055, 0.042, 0.048), vec3(0.21, 0.14, 0.11), clamp(satLum * 0.85 + 0.15 + nearDetail * 0.35, 0.0, 1.0));",
    "      vec3 dLeaf = mix(vec3(0.14, 0.22, 0.17), vec3(0.48, 0.34, 0.19), clamp(foliage * 0.8 + satLum * 0.35, 0.0, 1.0));",
    "      arGround = mix(dSoil, dLeaf, foliage * 0.74);",
    "      arGround = mix(arGround, satAvg * vec3(1.06, 0.92, 0.78), 0.32 * groundFog);",
    "      arGround += contour * vec3(0.95, 0.68, 0.34) * (0.36 + 0.26 * smoothstep(3.0, 14.0, zFwd)) * groundFog;",
    "      arGround += smoothstep(0.46, 0.82, mistN) * vec3(0.44, 0.24, 0.14) * 0.24 * groundFog;",
    "    } else if (isRain) {",
    "      vec3 rSoil = mix(vec3(0.025, 0.050, 0.070), vec3(0.095, 0.175, 0.225), clamp(satLum * 0.8 + 0.15 + nearDetail * 0.32, 0.0, 1.0));",
    "      arGround = mix(rSoil, vec3(0.085, 0.26, 0.27), foliage * 0.72);",
    "      arGround = mix(arGround, satAvg * vec3(0.78, 0.94, 1.02), 0.28 * groundFog);",
    "      float rainCell = hash(floor(vec2(eastM, northM) * 0.72));",
    "      float rainPhase = fract(u_time * 0.92 + rainCell * 13.7);",
    "      vec2 cellLocal = fract(vec2(eastM, northM) * 0.72) - 0.5;",
    "      float rainRing = exp(-abs(length(cellLocal) - rainPhase * 0.48) * 26.0) * (1.0 - rainPhase) * step(0.62, rainCell);",
    "      arGround += contour * vec3(0.36, 0.76, 0.84) * 0.38 * groundFog;",
    "      arGround += rainRing * vec3(0.58, 0.90, 0.95) * 0.52 * groundFog;",
    "      arGround += smoothstep(0.46, 0.82, mistN) * vec3(0.14, 0.34, 0.40) * 0.22 * groundFog;",
    "    } else {",
    "      arGround = mix(vec3(0.028, 0.062, 0.074), vec3(0.085, 0.225, 0.202), clamp(foliage * 0.75 + satLum * 0.35 + nearDetail * 0.38, 0.0, 1.0));",
    "      arGround = mix(arGround, satAvg * vec3(0.82, 0.96, 0.90), 0.34 * groundFog);",
    "      arGround = mix(arGround, vec3(0.18, 0.24, 0.23), sunClearing * 0.42);",
    "      arGround += contour * mix(vec3(0.24, 0.68, 0.58), vec3(0.92, 0.72, 0.38), sunClearing + 0.25) * (0.34 + 0.26 * smoothstep(3.0, 14.0, zFwd)) * groundFog;",
    "      arGround += smoothstep(0.46, 0.82, mistN) * vec3(0.14, 0.34, 0.32) * 0.22 * groundFog;",
    "    }",

    "    // Blend between crisp Raw Satellite imagery and Living Veil atmosphere",
    "    if (u_camMix < 0.05) {",
    "      arGround = mix(satAvg, arGround, clamp(u_dreamMix, 0.0, 1.0));",
    "    }",

    "    // Live-play granular pad & Live Tape standing-wave shimmer across the earth around your feet",
    "    if (u_playEnergy > 0.01) {",
    "      float rFeet = length(vec2(xRight, zFwd));",
    "      float cymPlay = smoothstep(0.45, 0.98, 0.5 + 0.5 * sin(rFeet * 1.25 - u_time * 6.2));",
    "      float playMask = exp(-rFeet * 0.055) * u_playEnergy;",
    "      vec3 waveCol = isZine ? vec3(0.18, 0.48, 0.40) : mix(vec3(0.39, 0.82, 0.70), vec3(0.92, 0.71, 0.36), cymPlay);",
    "      arGround += waveCol * cymPlay * playMask * (isZine ? 0.26 : 0.46);",
    "    }",

    "    if (u_camMix > 0.01) {",
    "      vec3 camFloor = arSky;",
    "      vec3 arCamFloor = camFloor + contour * u_guideHue * 0.16 * groundFog + arGround * 0.16;",
    "      arGround = mix(arGround, arCamFloor, u_camMix);",
    "    }",

    "    float reliefPhase = satLum * 22.0 + mistN * 3.8 + zFwd * 0.32;",
    "    float isoLine = smoothstep(0.82, 0.99, 0.5 + 0.5 * cos(reliefPhase));",
    "    float gridR = smoothstep(0.91, 0.995, 0.5 + 0.5 * cos(zFwd * 1.15 - u_time * 0.9));",
    "    vec3 devGround = vec3(0.015, 0.028, 0.036);",
    "    devGround += (contour * 0.62 + isoLine * 0.34 + gridR * 0.16) * mix(vec3(0.22, 0.68, 0.58), u_guideHue, 0.36) * groundFog;",

    "    vec3 groundMix = mix(devGround, arGround, u_arMix);",
    "    float skyHorizonDim = isZine ? 1.0 : mix(0.72, 0.98, u_camMix);",
    "    groundMix = mix(mix(devVoid, arSky * skyHorizonDim, u_arMix), groundMix, groundFog);",
    "    col = mix(col, groundMix, isGround);",
    "  }",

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
    "      vec3 riverCol = isZine ? vec3(0.72, 0.30, 0.14) : mix(u_guideHue, vec3(1.0, 0.96, 0.86), ribbonCore * (0.55 + 0.45 * pulseWave));",
    "      if (isZine) {",
    "        col = mix(col, riverCol, clamp((ribbonCore * 0.72 + ribbonHalo * 0.24) * riverMask * isGround, 0.0, 0.85));",
    "      } else {",
    "        col += riverCol * (ribbonCore * (0.55 + 0.42 * pulseWave) + ribbonHalo * 0.24) * riverMask * isGround;",
    "      }",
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
    "        if (isZine) {",
    "          col = mix(col, vec3(0.18, 0.45, 0.38), clamp((cymatic * 0.26 + corePool * 0.45) * ringEnv * isGround * wayMix, 0.0, 0.65));",
    "        } else {",
    "          col += dHue * (cymatic * 0.32 + corePool * 0.55) * ringEnv * isGround * wayMix;",
    "        }",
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
    "        if (isZine) {",
    "          vec3 inkPlume = mix(vec3(0.16, 0.44, 0.37), vec3(0.72, 0.30, 0.14), xGauss * 0.58);",
    "          col = mix(col, inkPlume, clamp((xGauss * 0.68 + xWide * 0.22) * yEnv * striation * distAtten, 0.0, 0.82));",
    "        } else {",
    "          vec3 plumeCore = mix(dHue, vec3(1.0, 0.96, 0.88), xGauss * 0.62);",
    "          col += plumeCore * xGauss * yEnv * striation * distAtten * 0.78;",
    "          col += dHue * xWide * yEnv * distAtten * 0.26;",
    "          float devBeam = (1.0 - u_arMix) * xWide * exp(-abs(dy) * 3.6) * distAtten;",
    "          col += dHue * devBeam * 0.32;",
    "        }",
    "      }",

    "      if (gain > 0.15 && !isZine) {",
    "        float edgeBloom = smoothstep(0.18, 0.85, length(v_uv - 0.5) * 1.35);",
    "        float shimmer = 0.5 + 0.5 * sin(worldAz * 4.0 + u_time * 1.8 + float(i));",
    "        col += dHue * gain * edgeBloom * (0.09 + 0.09 * shimmer);",
    "      }",
    "    }",
    "  }",

    "  if (u_encounterMix > 0.01) {",
    "    vec2 eCenter = vec2(0.5, 0.30);",
    "    float eDist = length((v_uv - eCenter) * vec2(u_res.x / max(1.0, u_res.y), 1.0));",
    "    float eHalo = exp(-eDist * 4.2) * u_encounterMix;",
    "    float eSwirl = fbm(vec2(eDist * 8.0 - u_time * 0.6, atan(v_uv.y - eCenter.y, v_uv.x - eCenter.x) * 2.0));",
    "    col += u_guideHue * eHalo * (0.24 + 0.22 * eSwirl);",
    "  }",

    "  float offAxis = clamp((abs(u_guide.x) - 0.34) / 1.35, 0.0, 1.0) * (1.0 - u_encounterMix);",
    "  if (offAxis > 0.01 && !isZine) {",
    "    float sideMask = u_guide.x < 0.0 ? (1.0 - smoothstep(0.0, 0.22, v_uv.x)) : smoothstep(0.78, 1.0, v_uv.x);",
    "    float sideWave = 0.65 + 0.35 * sin(v_uv.y * 9.0 - u_time * 3.4);",
    "    col += u_guideHue * sideMask * offAxis * sideWave * 0.34;",
    "  }",

    "  if (u_welcomeBloom > 0.01) {",
    "    float edgeDist = min(min(v_uv.x, 1.0 - v_uv.x), min(v_uv.y, 1.0 - v_uv.y));",
    "    float veilGlow = (1.0 - smoothstep(0.0, 0.24, edgeDist)) * u_welcomeBloom;",
    "    float veilWave = 0.65 + 0.35 * sin(v_uv.y * 12.0 - u_time * 3.2 + v_uv.x * 6.0);",
    "    col += mix(vec3(0.39, 0.82, 0.70), u_guideHue, 0.45) * veilGlow * veilWave * (isZine ? 0.22 : 0.42);",
    "  }",

    "  float vig = 1.0 - smoothstep(0.45, 0.96, length((v_uv - 0.5) * vec2(1.05, 1.0)));",
    "  if (isZine) {",
    "    col *= (0.91 + 0.09 * vig);",
    "    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);",
    "  } else {",
    "    col *= (0.76 + 0.24 * vig);",
    "    col = col / (1.0 + col * 0.28);",
    "    gl_FragColor = vec4(clamp(col * 1.16, 0.0, 1.0), 1.0);",
    "  }",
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
      camAspect: gl.getUniformLocation(prog, "u_camAspect"),
      walkPhase: gl.getUniformLocation(prog, "u_walkPhase"),
      encounterMix: gl.getUniformLocation(prog, "u_encounterMix"),
      playEnergy: gl.getUniformLocation(prog, "u_playEnergy"),
      welcomeBloom: gl.getUniformLocation(prog, "u_welcomeBloom"),
      atmo: gl.getUniformLocation(prog, "u_atmo"),
      dreamMix: gl.getUniformLocation(prog, "u_dreamMix"),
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

      var camAsp = 0.5625;
      if (params.camMix > 0.01 && params.video && params.video.readyState >= 2 && params.video.videoWidth > 0) {
        camAsp = params.video.videoWidth / Math.max(1, params.video.videoHeight);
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
      gl.uniform1f(locs.camAspect, camAsp);
      gl.uniform1f(locs.walkPhase, params.walkPhase);
      gl.uniform1f(locs.encounterMix, params.encounterMix || 0.0);
      gl.uniform1f(locs.playEnergy, params.playEnergy || 0.0);
      gl.uniform1f(locs.welcomeBloom, params.welcomeBloom || 0.0);
      gl.uniform1f(locs.atmo, params.atmo || 0.0);
      gl.uniform1f(locs.dreamMix, params.dreamMix === undefined ? 0.82 : params.dreamMix);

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
  // Main First-Person Horizon Lens & Stem Modulator Controller
  // ---------------------------------------------------------------------------
  window.createFirstPersonInstrument = function (bridge) {
    var fpLayer = document.getElementById("fp-layer");
    var deviceBezel = document.getElementById("device-bezel");
    var streetCanvas = document.getElementById("street-bg-canvas");
    var streetCtx = streetCanvas.getContext("2d");
    var deviceWin = document.getElementById("device-window");
    var deviceGlCanvas = document.getElementById("device-gl-canvas");
    var deviceCanvas = document.getElementById("device-canvas");
    var devCtx = deviceCanvas.getContext("2d");
    var wristIllust = document.getElementById("wrist-illust");
    var arVideo = document.getElementById("ar-video");

    var headingText = document.getElementById("fp-heading-text");
    var modeArBtn = document.getElementById("mode-ar-btn");
    var modeDevBtn = document.getElementById("mode-device-btn");
    var arCamBtn = document.getElementById("ar-cam-btn");
    var arFlipBtn = document.getElementById("ar-flip-btn");
    var compassBtn = document.getElementById("fp-compass-btn");
    var motionModeLabel = document.getElementById("motion-mode-label");

    var poemWhisper = document.getElementById("fp-poem-whisper");
    var poemEyebrow = document.getElementById("fp-poem-eyebrow");
    var poemTitle = document.getElementById("fp-poem-title");
    var poemLine = document.getElementById("fp-poem-line");

    // Live Telemetry & Proximity Strip DOM
    var proximityStrip = document.getElementById("proximity-strip");
    var targetNameEl = document.getElementById("fp-target-name");
    var targetDistEl = document.getElementById("fp-target-dist");
    var targetWarmthEl = document.getElementById("fp-target-warmth");
    var openModulateBtn = document.getElementById("open-modulate-btn");
    var walkBtn = document.getElementById("fp-walk-btn");

    // In-Place Stem Modulator & Quiet Stones Drawer DOM (#encounter-panel)
    var encounterPanel = document.getElementById("encounter-panel");
    var encKindTag = document.getElementById("enc-kind-tag");
    var encObjectName = document.getElementById("enc-object-name");
    var encTabSculpt = document.getElementById("enc-tab-sculpt");
    var encTabStones = document.getElementById("enc-tab-stones");
    var encStoneCount = document.getElementById("enc-stone-count");
    var closeEncounterBtn = document.getElementById("close-encounter-btn");
    var encPaneSculpt = document.getElementById("enc-pane-sculpt");
    var encPaneStones = document.getElementById("enc-pane-stones");
    var encGestureHint = document.getElementById("enc-gesture-hint");
    var sliderGranular = document.getElementById("param-granular");
    var sliderWarmth = document.getElementById("param-warmth");
    var sliderPitch = document.getElementById("param-pitch");
    var sliderRadius = document.getElementById("param-radius");
    var valGranular = document.getElementById("val-granular");
    var valWarmth = document.getElementById("val-warmth");
    var valPitch = document.getElementById("val-pitch");
    var valRadius = document.getElementById("val-radius");
    var showCheckinRow = document.getElementById("show-checkin-row");
    var checkinShowBtn = document.getElementById("checkin-show-btn");
    var showLightFieldBtn = document.getElementById("show-light-field-btn");
    var removeDropRow = document.getElementById("remove-drop-row");
    var removeDropBtn = document.getElementById("remove-drop-btn");
    var stonesLog = document.getElementById("stones-log");
    var leaveStoneForm = document.getElementById("leave-stone-form");
    var stoneInput = document.getElementById("stone-input");

    var glRenderer = deviceGlCanvas ? createFPShaderRenderer(deviceGlCanvas) : null;

    var fp = {
      active: false,
      lens: "horizon", // "horizon" | "ground"
      subMode: "wayfinder", // "wayfinder" | "encounter"
      encounterDrop: null,
      encounterMix: 0,
      attuneBurst: 0,
      sculptSparks: [],
      phase: "idle",
      phaseStart: 0,
      lockedAt: 0,
      mode: "ar", // "ar" = World optical mode, "device" = pure obsidian radar mode
      arMixCurrent: 1.0,
      camMixCurrent: 0.0,
      heading: (224 * Math.PI) / 180,
      manualHeadingOffset: 0,
      lastRawSensorRad: null,
      vHeading: 0,
      pitch: 0.01,
      vPitch: 0,
      tiltNorm: 0.5,
      walkingHeld: false,
      walkPressAt: 0,
      autoStepRemainingM: 0,
      tunedDrop: null,
      whisperHideAt: 0,
      walkCycle: 0,
      vw: window.innerWidth,
      vh: window.innerHeight,
      dpr: Math.min(window.devicePixelRatio || 1, 2),
      camActive: false,
      camFacing: "environment",
      camStream: null,
      motionActive: false,
      hasAbsoluteMotion: false,
      dropsRef: [],
      keys: {}
    };

    var vhProbeEl = document.getElementById("vh-probe");
    fp.remoteAuditionUntil = 0;

    function isInputFocused() {
      var ae = document.activeElement;
      return Boolean(ae && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA" || ae.tagName === "SELECT"));
    }

    function readViewportSize() {
      var vv = window.visualViewport;
      var focused = isInputFocused();
      if (!focused && (window.scrollY !== 0 || window.scrollX !== 0)) {
        try { window.scrollTo(0, 0); } catch (_) {}
      }
      var probeW = vhProbeEl ? vhProbeEl.offsetWidth : 0;
      var probeH = vhProbeEl ? vhProbeEl.offsetHeight : 0;
      var w = Math.round(vv && vv.width ? vv.width : (window.innerWidth || probeW || 390));
      var h;
      if (focused && vv && vv.height) {
        h = Math.round(vv.height);
      } else {
        h = Math.round(Math.max(window.innerHeight || 0, vv && vv.height ? vv.height : 0, probeH));
      }
      return { w: Math.max(240, w), h: Math.max(240, h) };
    }

    function resize() {
      var vp = readViewportSize();
      fp.vw = vp.w;
      fp.vh = vp.h;
      fp.dpr = Math.min(window.devicePixelRatio || 1, 2);
      document.documentElement.style.setProperty("--app-vw", fp.vw + "px");
      document.documentElement.style.setProperty("--app-vh", fp.vh + "px");
      streetCanvas.width = Math.max(1, Math.round(fp.vw * fp.dpr));
      streetCanvas.height = Math.max(1, Math.round(fp.vh * fp.dpr));
      if (fp.phase === "locked") {
        deviceWin.style.width = fp.vw + "px";
        deviceWin.style.height = fp.vh + "px";
        syncCanvases(fp.vw, fp.vh);
      }
    }

    function scheduleMultiPassResize() {
      resize();
      setTimeout(resize, 80);
      setTimeout(resize, 240);
      setTimeout(resize, 540);
    }

    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("orientationchange", scheduleMultiPassResize, { passive: true });
    window.addEventListener("focusout", scheduleMultiPassResize, { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", resize, { passive: true });
      window.visualViewport.addEventListener("scroll", function () {
        if (!isInputFocused() && (window.scrollY !== 0 || window.scrollX !== 0)) {
          try { window.scrollTo(0, 0); } catch (_) {}
        }
        resize();
      }, { passive: true });
    }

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
    // Stem Modulator & Quiet Stones Drawer (#encounter-panel)
    // -------------------------------------------------------------------------
    function ensureDropParams(d) {
      if (!d.params) {
        d.params = { granular: 44, warmth: 70, pitchIdx: 3 };
      }
      if (!d.stones) {
        d.stones = [
          { text: d.line || "Stood quiet in the grass while the chord opened.", author: "Curator", when: "Planted" }
        ];
      }
      return d.params;
    }

    function kindLabelFor(d) {
      if (d.kind === "easter-egg") return "QUIET STONE · TIGHT RADIUS";
      if (d.kind === "show") return "SECRET SHOW INVITE RING";
      if (d.kind === "loop") return "GRANULAR GROUND LOOP";
      return "SOUNDSCAPE STEM";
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
        pMeta.textContent = (st.author || "Listener") + " · " + (st.when || "In the ground");
        item.appendChild(pText);
        item.appendChild(pMeta);
        stonesLog.appendChild(item);
      }
    }

    function syncEncounterGestureHint() {
      if (!encGestureHint) return;
      encGestureHint.textContent = fp.lens === "ground"
        ? "Dial this ring's grain, warmth, voicing, and radius in real time:"
        : "Swipe the floating wave above or dial this stem's sound in the field:";
    }

    var encAnimToken = 0;

    function syncEncounterUi(drop) {
      if (!drop) return;
      var p = ensureDropParams(drop);
      var callsign = drop.label && drop.title && drop.label.toLowerCase() !== drop.title.toLowerCase()
        ? drop.label.toUpperCase() + " · "
        : "";
      var audioFlag = drop.hasCustomAudio ? " · \u266B FIELD AUDIO" : "";
      encKindTag.textContent = callsign + kindLabelFor(drop) + audioFlag;
      encObjectName.textContent = drop.title || drop.label;
      syncEncounterGestureHint();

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
      if (showCheckinRow && checkinShowBtn) {
        showCheckinRow.hidden = !isShow;
        checkinShowBtn.classList.toggle("is-attuned", Boolean(drop.liveTapeUnlocked));
        checkinShowBtn.innerHTML = drop.liveTapeUnlocked
          ? "<span>&#10022; Live Tape Unlocked in Echoes</span>"
          : "<span>&#10022; I'm Here · Unlock Live Set Tape</span>";
      }

      if (removeDropRow) {
        removeDropRow.hidden = !Boolean(drop.isUserDropped);
      }

      renderStonesList(drop);
    }

    function openModulator(targetDrop, initialTab) {
      if (!targetDrop) return;
      var wasOpen = fp.subMode === "encounter";
      if (bridge.onWillOpenModulator) bridge.onWillOpenModulator();
      fp.subMode = "encounter";
      fp.encounterDrop = targetDrop;
      fp.tunedDrop = targetDrop;
      fp.remoteAuditionUntil = performance.now() + 4200;
      encAnimToken++;
      encounterPanel.dataset.closing = "";
      encounterPanel.hidden = false;
      window.requestAnimationFrame(function () {
        if (fp.subMode === "encounter") {
          encounterPanel.classList.add("is-open");
        }
      });
      setEncounterTab(initialTab === "stones" ? "stones" : "sculpt");
      syncEncounterUi(targetDrop);
      showDropWhisper(targetDrop, 3.6);
      if (!wasOpen && bridge.onPlayFoley) {
        bridge.onPlayFoley("sheetOpen");
      }
    }

    function closeModulator(silent) {
      var wasOpen = fp.subMode === "encounter" || (!encounterPanel.hidden && encounterPanel.dataset.closing !== "1");
      if (stoneInput && document.activeElement === stoneInput) {
        try { stoneInput.blur(); } catch (_) {}
      }
      fp.subMode = "wayfinder";
      fp.encounterDrop = null;
      fp.remoteAuditionUntil = 0;
      encAnimToken++;
      var closeToken = encAnimToken;
      encounterPanel.classList.remove("is-open");
      if (!encounterPanel.hidden) {
        encounterPanel.dataset.closing = "1";
        setTimeout(function () {
          if (encAnimToken === closeToken) {
            encounterPanel.hidden = true;
            encounterPanel.dataset.closing = "";
          }
        }, 280);
      }
      if (wasOpen && !silent && bridge.onPlayFoley) {
        bridge.onPlayFoley("sheetClose");
      }
      scheduleMultiPassResize();
    }

    if (closeEncounterBtn) {
      closeEncounterBtn.addEventListener("click", function () {
        closeModulator(true);
      });
    }

    function applySculptChange() {
      var d = fp.encounterDrop;
      if (!d) return;
      fp.remoteAuditionUntil = performance.now() + 4200;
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
      if (el) el.addEventListener("input", applySculptChange);
    });

    if (checkinShowBtn) {
      checkinShowBtn.addEventListener("click", function () {
        var d = fp.encounterDrop;
        if (!d) return;
        d.liveTapeUnlocked = true;
        d.heard = true;
        fp.attuneBurst = 1.0;
        for (var s = 0; s < 26; s++) {
          var a = (s / 26) * Math.PI * 2;
          fp.sculptSparks.push({
            x: fp.vw * 0.5,
            y: fp.vh * 0.30,
            vx: Math.cos(a) * (70 + Math.random() * 110),
            vy: Math.sin(a) * (70 + Math.random() * 110),
            life: 1.0,
            hue: d.hue || [235, 182, 91]
          });
        }
        syncEncounterUi(d);
        if (bridge.onUnlockShowTape) bridge.onUnlockShowTape(d);
      });
    }

    if (showLightFieldBtn) {
      showLightFieldBtn.addEventListener("click", function () {
        if (bridge.onOpenGrassLightField) bridge.onOpenGrassLightField(fp.encounterDrop);
      });
    }

    if (removeDropBtn) {
      removeDropBtn.addEventListener("click", function () {
        var d = fp.encounterDrop;
        if (!d) return;
        closeModulator(true);
        if (bridge.onRemoveUserDrop) bridge.onRemoveUserDrop(d);
      });
    }

    leaveStoneForm.addEventListener("submit", function (e) {
      e.preventDefault();
      var d = fp.encounterDrop;
      var txt = (stoneInput.value || "").trim();
      if (!d || !txt) return;
      ensureDropParams(d);
      d.stones.unshift({
        text: txt,
        author: bridge.getWalkerName ? bridge.getWalkerName() : "Listener",
        when: "Just now"
      });
      stoneInput.value = "";
      try { stoneInput.blur(); } catch (_) {}
      renderStonesList(d);
      fp.attuneBurst = 0.7;
      if (bridge.onLeaveStone) bridge.onLeaveStone(d);
      scheduleMultiPassResize();
    });

    if (openModulateBtn) {
      openModulateBtn.addEventListener("click", function () {
        if (fp.canTuneHere && bridge.onReanchorHere) {
          bridge.onReanchorHere();
          return;
        }
        if (fp.subMode === "encounter") {
          closeModulator();
          return;
        }
        var target = fp.tunedDrop || fp.dropsRef[0];
        if (target) openModulator(target);
      });
    }

    function showDropWhisper(drop, durationSec) {
      if (!drop || !poemWhisper) return;
      if (bridge.isWelcomeCardVisible && bridge.isWelcomeCardVisible()) {
        poemWhisper.classList.remove("is-visible");
        return;
      }
      if (poemEyebrow) poemEyebrow.textContent = drop.eyebrow || kindLabelFor(drop);
      if (poemTitle) poemTitle.textContent = drop.title || drop.label;
      if (poemLine) poemLine.textContent = drop.line || "";
      poemWhisper.classList.add("is-visible");
      fp.whisperHideAt = performance.now() + (durationSec || 4.4) * 1000;
    }

    // -------------------------------------------------------------------------
    // Optional AR Camera Stream & Native Mobile DeviceOrientation Sensors
    // -------------------------------------------------------------------------
    function stopCamera() {
      if (fp.camStream) {
        fp.camStream.getTracks().forEach(function (t) { t.stop(); });
        fp.camStream = null;
      }
      arVideo.srcObject = null;
      fp.camActive = false;
      arCamBtn.setAttribute("aria-pressed", "false");
      arCamBtn.textContent = "\u25C9 AR Cam";
      arFlipBtn.hidden = true;
      scheduleMultiPassResize();
    }

    function startCamera(facing) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        arCamBtn.textContent = "No Cam API";
        setTimeout(function () { arCamBtn.textContent = "\u25C9 AR Cam"; }, 2000);
        return;
      }
      if (fp.lens !== "horizon") {
        if (bridge.onRequestHorizonLens) bridge.onRequestHorizonLens();
      }
      if (fp.mode !== "ar") setMode("ar");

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
        arCamBtn.textContent = "\u25C9 AR On";
        arFlipBtn.hidden = false;
        scheduleMultiPassResize();
      }).catch(function () {
        fp.camActive = false;
        arCamBtn.setAttribute("aria-pressed", "false");
        arCamBtn.textContent = "No Camera";
        scheduleMultiPassResize();
        setTimeout(function () {
          if (!fp.camActive) arCamBtn.textContent = "\u25C9 AR Cam";
        }, 2000);
      });
    }

    arCamBtn.addEventListener("click", function () {
      if (fp.camActive) stopCamera();
      else startCamera(fp.camFacing);
    });

    arFlipBtn.addEventListener("click", function () {
      startCamera(fp.camFacing === "environment" ? "user" : "environment");
    });

    function getScreenAngleDeg() {
      if (window.screen && window.screen.orientation && typeof window.screen.orientation.angle === "number") {
        return window.screen.orientation.angle;
      }
      if (typeof window.orientation === "number") {
        return window.orientation;
      }
      return 0;
    }

    function handleOrientationSample(e, isAbsoluteEvent) {
      if (!fp.motionActive || !fp.active) return;
      if (isAbsoluteEvent) fp.hasAbsoluteMotion = true;
      else if (fp.hasAbsoluteMotion && typeof e.webkitCompassHeading !== "number") return;

      var screenDeg = getScreenAngleDeg();
      var headingDeg = null;
      if (typeof e.webkitCompassHeading === "number" && !isNaN(e.webkitCompassHeading)) {
        headingDeg = (e.webkitCompassHeading + screenDeg + 360) % 360;
      } else if (typeof e.alpha === "number" && !isNaN(e.alpha)) {
        headingDeg = (360 - e.alpha + screenDeg + 360) % 360;
      }

      if (headingDeg !== null) {
        var rawRad = (headingDeg * Math.PI) / 180;
        fp.lastRawSensorRad = rawRad;
        var targetRad = wrapAngle(rawRad + fp.manualHeadingOffset);
        fp.heading = wrapAngle(fp.heading + wrapAngle(targetRad - fp.heading) * 0.24);
      }

      if (typeof e.beta === "number" && !isNaN(e.beta)) {
        fp.pitch = lerp(fp.pitch, clamp((e.beta - 74) * -0.010, -0.28, 0.28), 0.18);
        // Normalize phone tilt (35 deg flat-ish in hand -> 95 deg held high) into 0..1 synth shimmer
        fp.tiltNorm = lerp(fp.tiltNorm, clamp((e.beta - 30) / 62, 0, 1), 0.16);
      }
    }

    function onDeviceOrientationAbsolute(e) {
      handleOrientationSample(e, true);
    }

    function onDeviceOrientationStandard(e) {
      handleOrientationSample(e, false);
    }

    function setMotionUi(on) {
      fp.motionActive = on;
      compassBtn.setAttribute("aria-pressed", on ? "true" : "false");
      if (motionModeLabel) motionModeLabel.textContent = on ? "Motion On" : "Motion";
    }

    function attachMotionListeners() {
      fp.hasAbsoluteMotion = false;
      window.addEventListener("deviceorientationabsolute", onDeviceOrientationAbsolute, true);
      window.addEventListener("deviceorientation", onDeviceOrientationStandard, true);
      setMotionUi(true);
    }

    function detachMotionListeners() {
      window.removeEventListener("deviceorientationabsolute", onDeviceOrientationAbsolute, true);
      window.removeEventListener("deviceorientation", onDeviceOrientationStandard, true);
      setMotionUi(false);
    }

    // Must be called synchronously inside a direct user click/tap gesture on iOS 13+!
    function enableNativeMotionFromGesture() {
      if (fp.motionActive) return;
      if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
        try {
          DeviceOrientationEvent.requestPermission().then(function (res) {
            if (res === "granted") attachMotionListeners();
          }).catch(function () {});
        } catch (_) {}
      } else if (typeof DeviceOrientationEvent !== "undefined") {
        attachMotionListeners();
      }
    }

    compassBtn.addEventListener("click", function () {
      if (fp.motionActive) {
        detachMotionListeners();
      } else {
        enableNativeMotionFromGesture();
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
      if (bridge.onOpticalModeChange) bridge.onOpticalModeChange(m);
    }

    modeArBtn.addEventListener("click", function () { setMode("ar"); });
    modeDevBtn.addEventListener("click", function () { setMode("device"); });

    // -------------------------------------------------------------------------
    // Gloved-Wrist Portal Dive & Lens Switching (Horizon <-> Ground)
    // -------------------------------------------------------------------------
    function pointTowardCoord(lat, lon) {
      var pos = bridge.getPosition();
      var dN = (lat - pos.lat) * 111320;
      var dE = (lon - pos.lon) * 111320 * Math.cos((pos.lat * Math.PI) / 180);
      if (Math.hypot(dE, dN) > 0.5) {
        var bearing = Math.atan2(dE, dN);
        if (fp.motionActive && fp.lastRawSensorRad !== null) {
          fp.manualHeadingOffset = wrapAngle(bearing - fp.lastRawSensorRad);
        }
        fp.heading = bearing;
      }
    }

    function pointTowardDrop(drop) {
      if (!drop) return;
      fp.tunedDrop = drop;
      pointTowardCoord(drop.lat, drop.lon);
    }

    function enterInstrument(aimDrop, allDrops) {
      fp.dropsRef = allDrops || [];
      if (fp.active) {
        setLens("horizon");
        if (aimDrop) {
          pointTowardDrop(aimDrop);
          showDropWhisper(aimDrop, 4.2);
        }
        return;
      }

      fp.active = true;
      fp.lens = "horizon";
      document.body.classList.remove("lens-ground");
      fp.phaseStart = performance.now();
      fp.vHeading = 0;
      fp.vPitch = 0;
      fp.pitch = 0.02;

      if (aimDrop) {
        pointTowardDrop(aimDrop);
      } else if (fp.dropsRef.length) {
        pointTowardDrop(fp.dropsRef[0]);
      }

      closeModulator(true);
      if (poemWhisper) poemWhisper.classList.remove("is-visible");

      var reducedMotion = Boolean(
        window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
      );
      if (reducedMotion) {
        fp.phase = "locked";
        fp.lockedAt = fp.phaseStart;
        document.body.classList.add("is-fp");
        document.body.classList.remove("is-diving");
        fpLayer.classList.add("is-locked");
        fpLayer.style.opacity = "";
        fpLayer.hidden = false;
        deviceWin.style.left = "0px";
        deviceWin.style.top = "0px";
        deviceWin.style.borderRadius = "0px";
        deviceWin.style.transform = "none";
        if (deviceBezel) {
          deviceBezel.classList.add("is-ready");
          deviceBezel.hidden = false;
        }
        resize();
        if (bridge.onInstrumentLocked) bridge.onInstrumentLocked();
        return;
      }

      fp.phase = "diving";
      document.body.classList.add("is-diving");
      fpLayer.classList.remove("is-locked");
      fpLayer.style.opacity = "0";
      fpLayer.hidden = false;

      if (deviceBezel) {
        deviceBezel.classList.remove("is-ready");
        deviceBezel.hidden = false;
      }
      resize();
    }

    var lensHideTimer = null;

    function setLens(lensName) {
      fp.lens = lensName === "ground" ? "ground" : "horizon";
      var isGround = fp.lens === "ground";
      if (lensHideTimer !== null) {
        clearTimeout(lensHideTimer);
        lensHideTimer = null;
      }
      syncEncounterGestureHint();
      if (isGround && fp.camActive) {
        stopCamera();
      }
      if (fp.phase === "locked") {
        fpLayer.style.opacity = "";
        if (!isGround) {
          fpLayer.hidden = false;
          syncCanvases(fp.vw, fp.vh);
          window.requestAnimationFrame(function () {
            if (fp.lens === "horizon") {
              document.body.classList.remove("lens-ground");
            }
          });
        } else {
          document.body.classList.add("lens-ground");
          lensHideTimer = setTimeout(function () {
            lensHideTimer = null;
            if (fp.lens === "ground" && fp.phase === "locked") {
              fpLayer.hidden = true;
            }
          }, 440);
        }
      } else {
        document.body.classList.toggle("lens-ground", isGround);
      }
    }

    function resetToThreshold() {
      if (lensHideTimer !== null) {
        clearTimeout(lensHideTimer);
        lensHideTimer = null;
      }
      stopCamera();
      closeModulator(true);
      fp.walkingHeld = false;
      fp.autoStepRemainingM = 0;
      walkBtn.classList.remove("is-walking");
      walkBtn.textContent = "Walk \u2191";
      fp.active = false;
      fp.phase = "idle";
      document.body.classList.remove("is-fp", "is-diving", "lens-ground");
      fpLayer.classList.remove("is-locked");
      fpLayer.style.opacity = "";
      fpLayer.hidden = true;
      if (deviceBezel) {
        deviceBezel.classList.remove("is-ready", "is-welcoming");
        deviceBezel.hidden = true;
      }
    }

    // -------------------------------------------------------------------------
    // Direct Wave Gesture Bending (Modulate) & 360° Horizon Drag Look
    // -------------------------------------------------------------------------
    var dragId = null;
    var lastX = 0;
    var lastY = 0;
    var dragDist = 0;
    var sculptingGesture = false;
    var pitchAccumY = 0;
    var lastProjectedDrops = [];
    var lastProjectedLoops = [];

    deviceCanvas.addEventListener("pointerdown", function (e) {
      if (fp.phase !== "locked" || fp.lens !== "horizon") return;
      if (bridge.onCanvasInteract) bridge.onCanvasInteract();
      deviceCanvas.setPointerCapture(e.pointerId);
      dragId = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
      dragDist = 0;
      pitchAccumY = 0;

      if (fp.subMode === "encounter" && fp.encounterDrop) {
        var rect = deviceCanvas.getBoundingClientRect();
        var lx = e.clientX - rect.left;
        var ly = e.clientY - rect.top;
        var scY = clamp(rect.height * 0.29, 120, rect.height - 350);
        sculptingGesture = Math.hypot(lx - rect.width * 0.5, ly - scY) < Math.min(rect.width, rect.height) * 0.32;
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

      fp.vHeading = -dx * 0.0048;
      if (fp.motionActive && fp.lastRawSensorRad !== null) {
        fp.manualHeadingOffset = wrapAngle(fp.manualHeadingOffset + fp.vHeading);
      }
      fp.heading = wrapAngle(fp.heading + fp.vHeading);
      fp.vPitch = dy * 0.0022;
      fp.pitch = clamp(fp.pitch + fp.vPitch, -0.30, 0.30);
    });

    function releasePointer(e) {
      if (e.pointerId !== dragId) return;
      dragId = null;
      if (dragDist < 10 && fp.phase === "locked" && fp.lens === "horizon") {
        var rect = deviceCanvas.getBoundingClientRect();
        var tx = e.clientX - rect.left;
        var ty = e.clientY - rect.top;
        if (fp.subMode === "encounter" && sculptingGesture && fp.encounterDrop) {
          fp.attuneBurst = Math.max(fp.attuneBurst, 0.48);
          if (bridge.onPluckDrop) bridge.onPluckDrop(fp.encounterDrop);
        } else {
          var picked = pickDropAtPoint(tx, ty);
          if (picked) {
            fp.tunedDrop = picked;
            var pos = bridge.getPosition();
            var dN = (picked.lat - pos.lat) * 111320;
            var dE = (picked.lon - pos.lon) * 111320 * Math.cos((pos.lat * Math.PI) / 180);
            var distM = Math.hypot(dE, dN);
            if (distM <= Math.max(36, picked.outerM || 50)) {
              openModulator(picked);
            } else {
              showDropWhisper(picked, 4.4);
              if (bridge.onPlayFoley) bridge.onPlayFoley("pop");
            }
          } else {
            var pickedLoop = pickLoopAtPoint(tx, ty);
            if (pickedLoop && bridge.onTapGhostLoop) {
              bridge.onTapGhostLoop(pickedLoop);
            } else if (fp.subMode === "encounter") {
              closeModulator();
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
      var activeWalk = on || fp.autoStepRemainingM > 0.05;
      walkBtn.classList.toggle("is-walking", activeWalk);
      walkBtn.textContent = "Walk \u2191";
    }

    walkBtn.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      try { walkBtn.setPointerCapture(e.pointerId); } catch (_) {}
      fp.walkPressAt = performance.now();
      fp.autoStepRemainingM = Math.max(fp.autoStepRemainingM, 7.8);
      setWalkHeld(true);
    });
    walkBtn.addEventListener("pointerup", function () {
      setWalkHeld(false);
    });
    walkBtn.addEventListener("pointercancel", function () {
      setWalkHeld(false);
    });
    walkBtn.addEventListener("click", function () {
      if (!fp.walkingHeld && fp.autoStepRemainingM < 1.0 && performance.now() - fp.walkPressAt > 360) {
        fp.walkPressAt = performance.now();
        fp.autoStepRemainingM = 7.8;
        setWalkHeld(false);
      }
    });

    window.addEventListener("keydown", function (e) {
      if (!fp.active) return;
      if (document.activeElement && document.activeElement.tagName === "INPUT") return;
      fp.keys[e.key.toLowerCase()] = true;
      if (e.key === "Escape" && fp.subMode === "encounter") {
        closeModulator();
      }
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
        pos.lon + dE / (111320 * Math.cos((pos.lat * Math.PI) / 180)),
        true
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

    function pickLoopAtPoint(x, y) {
      for (var i = 0; i < lastProjectedLoops.length; i++) {
        var lp = lastProjectedLoops[i];
        if (Math.hypot(x - lp.sx, y - lp.cy) <= lp.r) return lp.ref;
      }
      return null;
    }

    // -------------------------------------------------------------------------
    // 60fps Frame Update (Runs for Both Horizon & Ground to Keep Bezel Synced)
    // -------------------------------------------------------------------------
    function update(now, dt, allDrops) {
      if (!fp.active) return false;
      var tSec = now * 0.001;
      var elapsed = (now - fp.phaseStart) * 0.001;
      fp.dropsRef = allDrops || [];

      var liveVp = readViewportSize();
      if (liveVp.w !== fp.vw || liveVp.h !== fp.vh) {
        resize();
      }

      var vw = fp.vw;
      var vh = fp.vh;
      var cyWrist = vh * (vw < 640 ? 0.635 : 0.56);
      var minCuffSize = (vh - cyWrist + 22) / (1 - APERTURE.vc);
      var imgSize0 = Math.max(minCuffSize, clamp(Math.min(vw * 1.04, vh * 0.92), 480, 760));

      var streetPitch = fp.pitch;
      var showStreetBg = false;

      if (fp.phase === "diving") {
        showStreetBg = true;
        var fade = clamp((elapsed - 0.22) / 0.50, 0, 1);
        fpLayer.style.opacity = fade.toFixed(3);
        placeWristPortal(imgSize0 * 0.94, vw * 0.5, vh + imgSize0 * 0.48, 28, -5.5, 0.016, 22);
        if (elapsed >= 0.76) {
          fp.phase = "wrist";
          fp.phaseStart = now;
          fpLayer.style.opacity = "";
          document.body.classList.add("is-fp");
          document.body.classList.remove("is-diving");
        }
      } else if (fp.phase === "wrist") {
        showStreetBg = true;
        var wristDur = 1.25;
        var liftT = easeOutQuart(clamp(elapsed / 0.92, 0, 1));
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
        var zoomDur = 0.98;
        var zt = easeInOutCubic(clamp(elapsed / zoomDur, 0, 1));
        var imgSize1 = Math.max(vw / APERTURE.uw, vh / APERTURE.vh) * 1.14;
        var curImg = lerp(imgSize0 * 1.06, imgSize1, zt);
        streetPitch = lerp(-0.20, 0.0, zt);
        fp.pitch = streetPitch;
        placeWristPortal(curImg, vw * 0.5, lerp(cyWrist, vh * 0.5, zt), lerp(11, 0, zt), lerp(-1.3, 0, zt), lerp(0.016, 0.002, zt), lerp(22, 0, zt));

        if (zt > 0.62 && deviceBezel) {
          deviceBezel.classList.add("is-ready");
        }
        if (zt >= 1) {
          fp.phase = "locked";
          fp.lockedAt = now;
          fpLayer.style.opacity = "";
          fpLayer.classList.add("is-locked");
          fpLayer.hidden = fp.lens === "ground";
          if (deviceBezel) deviceBezel.classList.add("is-ready");
          deviceWin.style.left = "0px";
          deviceWin.style.top = "0px";
          deviceWin.style.width = vw + "px";
          deviceWin.style.height = vh + "px";
          deviceWin.style.borderRadius = "0px";
          deviceWin.style.transform = "none";
          syncCanvases(vw, vh);

          if (bridge.onInstrumentLocked) bridge.onInstrumentLocked();
        }
      } else if (fp.phase === "locked") {
        var turnKey = (fp.keys.arrowright || fp.keys.d ? 1 : 0) - (fp.keys.arrowleft || fp.keys.a ? 1 : 0);
        if (turnKey) {
          var turnStep = turnKey * 1.65 * dt;
          if (fp.motionActive && fp.lastRawSensorRad !== null) {
            fp.manualHeadingOffset = wrapAngle(fp.manualHeadingOffset + turnStep);
          }
          fp.heading = wrapAngle(fp.heading + turnStep);
        } else if (dragId === null && (!fp.motionActive || fp.lastRawSensorRad === null)) {
          fp.heading = wrapAngle(fp.heading + fp.vHeading);
          fp.vHeading *= 0.88;
          fp.pitch = clamp(fp.pitch + fp.vPitch, -0.30, 0.30);
          fp.vPitch *= 0.86;
        }

        var walkDir = (fp.walkingHeld || fp.keys.w || fp.keys.arrowup ? 1 : 0) - (fp.keys.s || fp.keys.arrowdown ? 0.78 : 0);
        if (walkDir !== 0) {
          var manualStep = walkDir * 6.4 * dt;
          if (walkDir > 0) {
            fp.autoStepRemainingM = Math.max(0, fp.autoStepRemainingM - manualStep);
          } else {
            fp.autoStepRemainingM = 0;
          }
          stepForwardMeters(manualStep);
        } else if (fp.autoStepRemainingM > 0.01) {
          var glideStep = Math.min(fp.autoStepRemainingM, 7.4 * dt);
          fp.autoStepRemainingM -= glideStep;
          stepForwardMeters(glideStep);
          if (fp.autoStepRemainingM <= 0.01) {
            fp.autoStepRemainingM = 0;
            walkBtn.classList.remove("is-walking");
          }
        }
      }

      if (poemWhisper) {
        if ((bridge.isWelcomeCardVisible && bridge.isWelcomeCardVisible()) || (fp.whisperHideAt > 0 && now > fp.whisperHideAt)) {
          poemWhisper.classList.remove("is-visible");
          fp.whisperHideAt = 0;
        }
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
      var metrics = computeDropMetrics(pos.lat, pos.lon, fp.dropsRef, now);
      bridge.updateAudio(metrics.audioList, metrics.stoneHush, metrics);

      // Update live compass heading readout in top bezel
      var deg = Math.round((((fp.heading * 180) / Math.PI) % 360 + 360) % 360);
      headingText.textContent = (deg < 10 ? "00" : deg < 100 ? "0" : "") + deg + "° " + cardinalFromDeg(deg);

      // Update live proximity telemetry strip (driven by experience/guide-content.js hints)
      if (metrics.guide) {
        var g = metrics.guide;
        fp.tunedDrop = g.ref;
        var guideHints = (window.SECRET_CLOUD_GUIDE && window.SECRET_CLOUD_GUIDE.hints) || {};
        var isDrivingNow = bridge.isDrivingFast ? Boolean(bridge.isDrivingFast()) : false;
        var canReanchorHere = Boolean(bridge.canReanchorHere && bridge.canReanchorHere(g.distM));
        fp.canTuneHere = canReanchorHere && !isDrivingNow;

        if (openModulateBtn) {
          openModulateBtn.textContent = fp.canTuneHere ? "Tune Here" : "Shape";
          openModulateBtn.classList.toggle("is-tune-here", fp.canTuneHere);
        }

        var bDeg = Math.round((((g.bearing * 180) / Math.PI) % 360 + 360) % 360);
        var distFt = Math.round(g.distM * 3.28084);
        var distText = (distFt >= 5280 ? (distFt / 5280).toFixed(1) + " MI " : distFt + " FT ") + cardinalFromDeg(bDeg);
        var absDeg = Math.abs((g.relAngle * 180) / Math.PI);
        var innerM = g.ref.innerM || 14;
        var outerM = Math.max(innerM + 2, g.ref.outerM || 46);
        var insideRing = g.distM <= outerM * 0.96;
        if (proximityStrip) proximityStrip.classList.toggle("is-inside", insideRing);

        if (isDrivingNow && g.distM > 140) {
          targetNameEl.textContent = "TRAVELING · OPEN AIR";
          targetDistEl.textContent = distText;
          targetWarmthEl.textContent = "Peaceful air while moving · music wakes when you stop in a park";
        } else {
          targetNameEl.textContent = g.ref.label.toUpperCase();
          targetDistEl.textContent = distText;
          if (metrics.perfectSpot) {
            targetWarmthEl.textContent = guideHints.proxPerfect || "\u2726 Perfect Spot · full stereo mix aligned around you";
          } else if (g.distM <= innerM) {
            targetWarmthEl.textContent = guideHints.proxSanctuary || "In 0 dB sanctuary · tap Shape or Play along";
          } else if (insideRing) {
            var tNorm = clamp((g.distM - innerM) / Math.max(1, outerM - innerM), 0, 1);
            var approxDb = Math.max(-22, Math.min(-1, Math.round(-22 * Math.pow(tNorm, 0.92))));
            var swellTpl = guideHints.proxSwelling || "Music swelling ({db} dB) · walk deeper or tap Play";
            targetWarmthEl.textContent = swellTpl.replace("{db}", String(approxDb));
          } else if (fp.canTuneHere) {
            targetWarmthEl.textContent = "Outside previous spot · tap Tune Here to anchor around you";
          } else if (g.distM > 220) {
            targetWarmthEl.textContent = guideHints.proxOutsideArea || "Outside soundscape · quiet air (tap Park \u25BE to tune here)";
          } else if (absDeg < 18) {
            targetWarmthEl.textContent = guideHints.proxAhead || "Straight ahead · walk forward as sound fades in";
          } else {
            var turnTpl = guideHints.proxTurn || "Turn {dir} {deg}° toward the glowing stem";
            targetWarmthEl.textContent = turnTpl
              .replace("{dir}", g.relAngle < 0 ? "left" : "right")
              .replace("{deg}", String(Math.round(absDeg)));
          }
        }
      }

      if (fp.lens === "ground" && fp.phase === "locked" && fpLayer.hidden) {
        return true;
      }

      var earthSurface = bridge.getEarthSurface ? bridge.getEarthSurface(now) : null;
      if (showStreetBg) {
        renderStreetBackdrop(streetCtx, vw, vh, fp.dpr, tSec, fp.heading, streetPitch);
      }

      var playVis = bridge.getLivePlayVisuals ? bridge.getLivePlayVisuals() : null;
      var playEnergy = playVis ? Math.max(playVis.energy || 0, (playVis.tapeEnergy || 0) * 0.85) : 0;
      var welcomeBloom = playVis ? (playVis.welcomeBloom || 0) : 0;
      var atmoVal = playVis && typeof playVis.atmo === "number" ? playVis.atmo : 0;
      var dreamMixVal = playVis && typeof playVis.dreamMix === "number" ? playVis.dreamMix : 0.82;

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
          playEnergy: playEnergy,
          welcomeBloom: welcomeBloom,
          atmo: atmoVal,
          dreamMix: dreamMixVal,
          drops: metrics.projected,
          guide: metrics.guide
        });
      }

      renderInstrumentHud(devCtx, winW, winH, fp.dpr, tSec, horizonNorm, metrics, earthSurface, playVis);
      return true;
    }

    function computeDropMetrics(lat, lon, allDrops, perfNow) {
      var cosLat = Math.cos((lat * Math.PI) / 180);
      var audioList = [];
      var projected = [];
      var stoneHush = 0;
      var stemOverlap = 0;
      var leftEar = 0;
      var rightEar = 0;
      var isDrivingFast = bridge.isDrivingFast ? Boolean(bridge.isDrivingFast()) : false;
      var nowMs = perfNow || performance.now();

      var nearest = null;
      var nearestScore = Infinity;

      for (var i = 0; i < allDrops.length; i++) {
        var d = allDrops[i];
        var dN = (d.lat - lat) * 111320;
        var dE = (d.lon - lon) * 111320 * cosLat;
        var distM = Math.hypot(dE, dN);
        var bearing = Math.atan2(dE, dN);
        var relAngle = wrapAngle(bearing - fp.heading);

        var innerM = d.innerM || 12;
        var outerM = Math.max(innerM + 2, d.outerM || 48);
        var naturalGain = 0;
        if (distM <= innerM) {
          naturalGain = 1.0;
        } else if (distM <= outerM + 3.0) {
          var t = clamp((distM - innerM) / Math.max(1, outerM - innerM), 0, 1);
          // Smooth perceptual dB curve from 0 dB inner sanctuary down to -24 dB outer veil
          var db = -24.0 * Math.pow(t, 0.92);
          var edgeFade = distM > outerM ? 1 - (distM - outerM) / 3.0 : 1.0;
          naturalGain = Math.pow(10, db / 20) * edgeFade;
        }

        var gain = naturalGain;
        if (fp.subMode === "encounter" && fp.encounterDrop === d) {
          if (distM <= outerM * 1.35 && !isDrivingFast) {
            gain = 1.0;
          } else if (fp.remoteAuditionUntil > nowMs && !isDrivingFast) {
            var remSec = (fp.remoteAuditionUntil - nowMs) * 0.001;
            gain = Math.max(naturalGain, clamp(remSec / 1.4, 0, 0.85));
          }
        }

        if (gain >= 0.68 && !(fp.subMode === "encounter" && fp.encounterDrop === d)) {
          if (!d.heard) {
            d.heard = true;
            if (bridge.onAwakenDrop) bridge.onAwakenDrop(d);
          }
        }
        if (d.stem === "stone" && gain > stoneHush) stoneHush = gain;
        if (d.kind === "stem" && gain > 0.36 && !(fp.subMode === "encounter" && fp.encounterDrop === d)) {
          stemOverlap += gain;
        }

        var pan = fp.subMode === "encounter" && fp.encounterDrop === d
          ? 0
          : clamp(Math.sin(relAngle) * (1 - gain * 0.22), -0.94, 0.94);

        leftEar += gain * (1 - Math.max(0, pan));
        rightEar += gain * (1 + Math.min(0, pan));

        audioList.push({ ref: d, stem: d.stem, gain: gain, pan: pan, distM: distM });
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

        var lookWeight = 1 + Math.abs(relAngle) * 0.28;
        var score = distM * lookWeight;
        if (score < nearestScore) {
          nearestScore = score;
          nearest = item;
        }
      }

      var guide = null;
      if (fp.subMode === "encounter" && fp.encounterDrop) {
        for (var k = 0; k < projected.length; k++) {
          if (projected[k].ref === fp.encounterDrop) guide = projected[k];
        }
      } else if (fp.tunedDrop) {
        for (var j = 0; j < projected.length; j++) {
          if (projected[j].ref === fp.tunedDrop) {
            var nearestInFront = nearest && (Math.abs(nearest.relAngle) < 0.95 || nearest.distM <= (nearest.ref.innerM || 12));
            if (
              nearest &&
              nearestInFront &&
              nearest.distM < (nearest.ref.outerM || 46) * 0.78 &&
              nearest.distM + 10 < projected[j].distM
            ) {
              guide = nearest;
            } else {
              guide = projected[j];
            }
          }
        }
      }
      if (!guide) guide = nearest || projected[0] || null;

      return {
        audioList: audioList,
        projected: projected,
        stoneHush: stoneHush,
        stemOverlap: stemOverlap,
        perfectSpot: stemOverlap >= 1.15,
        guide: guide,
        leftEar: clamp(leftEar, 0, 1.6),
        rightEar: clamp(rightEar, 0, 1.6)
      };
    }

    function renderStreetBackdrop(ctx, w, h, dpr, tSec, heading, pitch) {
      ctx.save();
      ctx.scale(dpr, dpr);
      var horizonNorm = clamp(0.44 + pitch * 0.5, 0.16, 0.76);
      var horizonY = h * horizonNorm;
      var focal = (w * 0.5) / Math.tan((34 * Math.PI) / 180);

      // Single continuous full-height twilight gradient so no hard horizontal seam ever appears behind the wrist
      var skyGround = ctx.createLinearGradient(0, 0, 0, Math.max(80, h));
      skyGround.addColorStop(0, "#04080c");
      skyGround.addColorStop(clamp(horizonNorm - 0.16, 0.04, 0.84), "#0d1f24");
      skyGround.addColorStop(horizonNorm, "#173136");
      skyGround.addColorStop(clamp(horizonNorm + 0.14, 0.16, 0.94), "#0b191c");
      skyGround.addColorStop(1, "#050b0e");
      ctx.fillStyle = skyGround;
      ctx.fillRect(0, 0, w, h);

      var mist = ctx.createRadialGradient(w * 0.5, horizonY, 8, w * 0.5, horizonY, Math.max(w, h) * 0.62);
      mist.addColorStop(0, "rgba(100, 203, 176, 0.11)");
      mist.addColorStop(0.48, "rgba(24, 54, 58, 0.08)");
      mist.addColorStop(1, "rgba(5, 11, 14, 0)");
      ctx.fillStyle = mist;
      ctx.fillRect(0, 0, w, h);

      for (var i = 0; i < PARK_TREES.length; i++) {
        var tr = PARK_TREES[i];
        var rel = wrapAngle(tr.angle - heading);
        var zCam = tr.dist * Math.cos(rel);
        if (zCam <= 1.2) continue;
        var sx = w * 0.5 + ((tr.dist * Math.sin(rel)) / zCam) * focal;
        var crownPx = (tr.crownW / zCam) * focal;
        var topY = horizonY - ((tr.height - 1.65) / zCam) * focal;
        var fog = clamp(1 - tr.dist / 56, 0.14, 0.75);
        var treeGlow = ctx.createRadialGradient(sx, topY + crownPx * 0.3, crownPx * 0.08, sx, topY + crownPx * 0.3, crownPx * 0.95);
        treeGlow.addColorStop(0, "rgba(26, 66, 60, " + (fog * 0.42).toFixed(3) + ")");
        treeGlow.addColorStop(1, "rgba(12, 32, 30, 0)");
        ctx.fillStyle = treeGlow;
        ctx.beginPath();
        ctx.arc(sx, topY + crownPx * 0.3, crownPx * 0.95, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawHudPillLabel(ctx, text, x, baselineY, opts) {
      var o = opts || {};
      ctx.save();
      ctx.globalCompositeOperation = "source-over";
      ctx.font = o.font || "500 9.5px 'DM Mono', monospace";
      var align = o.align || "center";
      var tw = ctx.measureText(text).width;
      var padX = o.padX || 7;
      var pillH = o.pillH || 16;
      var rx = align === "left" ? x - padX : align === "right" ? x - tw - padX : x - tw * 0.5 - padX;
      var ry = baselineY - pillH * 0.72;
      var rw = tw + padX * 2;
      var rr = pillH * 0.5;
      var alpha = o.alpha === undefined ? 1 : clamp(o.alpha, 0, 1);

      ctx.fillStyle = "rgba(5, 10, 14, " + (0.74 * alpha).toFixed(3) + ")";
      ctx.strokeStyle = o.border || ("rgba(235, 182, 91, " + (0.34 * alpha).toFixed(3) + ")");
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(rx + rr, ry);
      ctx.lineTo(rx + rw - rr, ry);
      ctx.arcTo(rx + rw, ry, rx + rw, ry + rr, rr);
      ctx.arcTo(rx + rw, ry + pillH, rx + rw - rr, ry + pillH, rr);
      ctx.lineTo(rx + rr, ry + pillH);
      ctx.arcTo(rx, ry + pillH, rx, ry + pillH - rr, rr);
      ctx.arcTo(rx, ry, rx + rr, ry, rr);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = align;
      ctx.fillStyle = o.color || ("rgba(248, 228, 184, " + (0.95 * alpha).toFixed(3) + ")");
      ctx.fillText(text, x, baselineY);
      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // 2D Vector HUD, Welcome Threshold Spores, Ghost-Loop Fireflies & Modulator
    // -------------------------------------------------------------------------
    function renderInstrumentHud(ctx, w, h, dpr, tSec, horizonNorm, metrics, earthSurface, playVis) {
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      var horizonY = h * horizonNorm;
      var focal = (w * 0.5) / 0.6745;
      var isCompact = w < 300 || h < 250;
      var playDeckOpen = Boolean(playVis && playVis.deckOpen);
      var welcomeOpen = Boolean(playVis && playVis.welcomeVisible);
      var bottomClearPx = playDeckOpen ? 404 : 154;
      lastProjectedDrops = [];
      lastProjectedLoops = [];

      // Subtle slanting silver rain streaks across the sky when Rain Take is active in World view
      if (!isCompact && playVis && playVis.atmoMode === "rain" && fp.mode === "ar") {
        drawHorizonRainStreaks(ctx, w, h, tSec);
      }

      // Rising bioluminescent firefly spores when entering a sound area!
      if (!isCompact && playVis && playVis.welcomeBloom > 0.02) {
        drawWelcomeThresholdSpores(ctx, w, h, tSec, playVis.welcomeBloom, playVis.welcomeHue);
      }

      // Live-play cymatic standing waves pulsing into the 3D Horizon world
      if (!isCompact && playVis && playVis.ripples && playVis.ripples.length) {
        drawLivePlayHorizonWaves(ctx, w, h, horizonY, playVis.ripples, tSec);
      }

      // GPS-anchored woven Ghost-Loop Sound Fireflies hovering in the trees!
      if (!isCompact && playVis && playVis.ghostLoops && playVis.ghostLoops.length) {
        drawHorizonGhostLoops(ctx, w, h, horizonY, focal, tSec, playVis.ghostLoops, bottomClearPx, !welcomeOpen);
      }

      if (fp.subMode === "encounter" && fp.encounterDrop) {
        var scR = isCompact ? Math.min(w, h) * 0.26 : clamp(Math.min(w, h * 0.46) * 0.25, 58, 114);
        var scY = isCompact ? h * 0.50 : clamp(h * 0.28, 118, h - 362);
        drawEncounterSculpture(ctx, w * 0.5, scY, scR, tSec, fp.encounterDrop, w);
      } else {
        var drops = metrics.projected;
        var guide = metrics.guide;
        for (var i = 0; i < drops.length; i++) {
          var d = drops[i];
          var zCam = d.distM * Math.cos(d.relAngle);
          if (zCam <= 1.0) continue;
          var sx = w * 0.5 + ((d.distM * Math.sin(d.relAngle)) / zCam) * focal;
          var groundY = clamp(horizonY + (1.65 / Math.max(2.2, zCam)) * focal * 0.55, horizonY + 4, h - bottomClearPx - 14);
          var plumeH = clamp(5.8 / Math.pow(Math.max(2, d.distM), 0.68), 0.16, 0.52) * h;
          var topY = groundY - plumeH;
          if (sx >= -80 && sx <= w + 80) {
            lastProjectedDrops.push({ ref: d.ref, inFront: true, sx: sx, groundY: groundY, topY: topY });
            if (!isCompact && fp.phase === "locked") {
              drawBeaconReticleAndCallout(ctx, w, h, sx, groundY, topY, tSec, d, guide && guide.ref === d.ref, bottomClearPx, !welcomeOpen);
            }
          }
        }

        if (!isCompact && !welcomeOpen && !playDeckOpen && guide && guide.distM <= 220 && Math.abs(guide.relAngle) > 0.44 && guide.distM > (guide.ref.innerM || 14)) {
          drawOffAxisDiviningArc(ctx, w, h, horizonY, guide);
        }

        // Keep the open sky clear when Play deck is raised on mobile screens
        if (!playDeckOpen || h >= 790) {
          var isDevice = fp.arMixCurrent < 0.5;
          var astrolabeR = isCompact
            ? clamp(Math.min(w, h) * 0.25, 28, 46)
            : playDeckOpen
              ? clamp(Math.min(w, h) * 0.095, 38, 52)
              : lerp(clamp(Math.min(w, h) * 0.19, 64, 98), clamp(Math.min(w, h) * 0.138, 50, 72), fp.arMixCurrent);
          var astrolabeY = isCompact
            ? h * 0.64
            : clamp(h - bottomClearPx - astrolabeR - 8, horizonY + astrolabeR * 0.45, h - astrolabeR - bottomClearPx);
          drawCymaticAstrolabe(ctx, w * 0.5, astrolabeY, astrolabeR, tSec, drops, guide, earthSurface, isDevice, isCompact);
        }
      }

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
        var boost = playVis ? Math.max(playVis.energy || 0, (playVis.tapeEnergy || 0) * 0.8) * 0.55 : 0;
        if (!welcomeOpen) {
          drawTopAzimuthTape(ctx, w);
        }
        drawBinauralBezelLadders(ctx, w, h, tSec, metrics.leftEar + boost, metrics.rightEar + boost);
      }

      ctx.restore();
    }

    function drawHorizonRainStreaks(ctx, w, h, tSec) {
      ctx.save();
      ctx.strokeStyle = "rgba(162, 224, 236, 0.17)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (var i = 0; i < 34; i++) {
        var seed = (i * 0.618034) % 1;
        var speed = 290 + (i % 5) * 48;
        var x = ((seed * (w + 120) - tSec * 42 + i * 29) % (w + 120)) - 60;
        var y = ((tSec * speed + i * 73) % (h + 80)) - 40;
        var len = 14 + (i % 4) * 5;
        ctx.moveTo(x, y);
        ctx.lineTo(x - len * 0.22, y + len);
      }
      ctx.stroke();
      ctx.restore();
    }

    function drawWelcomeThresholdSpores(ctx, w, h, tSec, bloom, hue) {
      var col = hue || [100, 203, 176];
      var rgb = col[0] + "," + col[1] + "," + col[2];
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (var i = 0; i < 28; i++) {
        var side = i % 2 === 0 ? 0 : 1;
        var seed = (i * 0.618034) % 1;
        var bandX = side === 0
          ? 16 + seed * Math.min(82, w * 0.22)
          : w - 16 - seed * Math.min(82, w * 0.22);
        var driftX = Math.sin(tSec * 1.4 + i * 1.7) * 14;
        var rise = ((tSec * (26 + (i % 5) * 9) + i * 37) % (h * 0.82));
        var py = h * 0.88 - rise;
        var alpha = bloom * (0.28 + 0.52 * Math.sin((rise / (h * 0.82)) * Math.PI));
        var rad = 1.6 + (i % 3) * 1.1;

        var g = ctx.createRadialGradient(bandX + driftX, py, 0.5, bandX + driftX, py, rad * 4.2);
        g.addColorStop(0, "rgba(255, 246, 218, " + alpha.toFixed(3) + ")");
        g.addColorStop(0.45, "rgba(" + rgb + ", " + (alpha * 0.6).toFixed(3) + ")");
        g.addColorStop(1, "rgba(" + rgb + ", 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bandX + driftX, py, rad * 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawHorizonGhostLoops(ctx, w, h, horizonY, focal, tSec, ghostLoops, bottomClearPx, showLabels) {
      for (var i = 0; i < ghostLoops.length; i++) {
        var glp = ghostLoops[i];
        var rel = wrapAngle(glp.bearing - fp.heading);
        var zCam = Math.max(2.0, glp.distM) * Math.cos(rel);
        if (zCam <= 0.8 || Math.abs(rel) > 1.25 || glp.distM > 140) continue;
        var sx = w * 0.5 + ((Math.max(2.0, glp.distM) * Math.sin(rel)) / zCam) * focal;
        var cy = clamp(horizonY + (0.45 / Math.max(2.0, zCam)) * focal, horizonY - 24, h - bottomClearPx - 48);
        var orbScale = clamp(18 / Math.pow(Math.max(2.5, glp.distM), 0.55), 4, 18);
        var pulse = glp.pulse || 0;

        lastProjectedLoops.push({
          ref: glp.ref || glp,
          sx: sx,
          cy: cy,
          r: Math.max(26, orbScale + 18)
        });

        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (var n = 0; n < 5; n++) {
          var ang = tSec * 1.6 + (n / 5) * Math.PI * 2 + i;
          var ox = sx + Math.cos(ang) * orbScale * (1.2 + pulse * 0.5);
          var oy = cy + Math.sin(ang * 1.3) * orbScale * 0.65;
          var fg = ctx.createRadialGradient(ox, oy, 0.5, ox, oy, 7 + pulse * 6);
          fg.addColorStop(0, "rgba(255, 246, 214, " + (0.65 + pulse * 0.3).toFixed(3) + ")");
          fg.addColorStop(0.5, "rgba(100, 203, 176, 0.38)");
          fg.addColorStop(1, "rgba(100, 203, 176, 0)");
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(ox, oy, 7 + pulse * 6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        if (showLabels !== false) {
          drawHudPillLabel(
            ctx,
            ((glp.author || "ECHO") + " LOOP").toUpperCase(),
            clamp(sx, 54, w - 54),
            cy + orbScale + 15,
            {
              font: "500 8.5px 'DM Mono', monospace",
              pillH: 15,
              padX: 6,
              color: "rgba(164, 244, 221, 0.94)",
              border: "rgba(100, 203, 176, 0.42)"
            }
          );
        }
      }
    }

    function drawLivePlayHorizonWaves(ctx, w, h, horizonY, ripples, tSec) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      var baseY = clamp(horizonY + (h - horizonY) * 0.34, horizonY + 42, h * 0.62);
      for (var i = 0; i < ripples.length; i++) {
        var rp = ripples[i];
        var age = clamp(rp.age, 0, 1);
        var alpha = (1 - age) * (0.48 + rp.bright * 0.34);
        if (alpha <= 0.01) continue;
        var rx = lerp(26, w * 0.46, easeOutQuart(age));
        var ry = rx * 0.26;
        var lobes = 5 + rp.degree;
        ctx.beginPath();
        for (var s = 0; s <= 72; s++) {
          var a = (s / 72) * Math.PI * 2;
          var wob = 1 + Math.sin(a * lobes + tSec * 5.2) * 0.045 * (0.4 + rp.bright);
          var px = w * 0.5 + Math.cos(a) * rx * wob;
          var py = baseY + Math.sin(a) * ry * wob;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.strokeStyle = rp.degree % 2 === 0
          ? "rgba(100, 203, 176, " + alpha.toFixed(3) + ")"
          : "rgba(235, 182, 91, " + alpha.toFixed(3) + ")";
        ctx.lineWidth = 1.5 - age * 0.7;
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawEncounterSculpture(ctx, cx, cy, r, tSec, drop, viewW) {
      var p = ensureDropParams(drop);
      var col = drop.hue || [235, 182, 91];
      var rgb = col[0] + "," + col[1] + "," + col[2];
      var granNorm = p.granular / 100;
      var warmNorm = p.warmth / 100;
      var pitchFactor = 0.75 + (p.pitchIdx / 8) * 0.85;
      var hoverY = cy + Math.sin(tSec * 1.7) * 5;

      ctx.save();
      ctx.globalCompositeOperation = "lighter";

      if (fp.attuneBurst > 0.01) {
        var bR = r * (1.0 + (1.0 - fp.attuneBurst) * 1.8);
        ctx.strokeStyle = "rgba(248, 228, 184, " + (fp.attuneBurst * 0.85).toFixed(3) + ")";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(cx, hoverY, bR, 0, Math.PI * 2);
        ctx.stroke();
      }

      var aura = ctx.createRadialGradient(cx, hoverY, 4, cx, hoverY, r * (1.35 + granNorm * 0.45));
      aura.addColorStop(0, "rgba(255, 248, 228, " + (0.42 + warmNorm * 0.25).toFixed(3) + ")");
      aura.addColorStop(0.42, "rgba(" + rgb + ", " + (0.28 + warmNorm * 0.18).toFixed(3) + ")");
      aura.addColorStop(1, "rgba(" + rgb + ", 0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, hoverY, r * (1.35 + granNorm * 0.45), 0, Math.PI * 2);
      ctx.fill();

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

      if (drop.kind === "easter-egg" || drop.stem === "stone") {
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
        ctx.beginPath();
        ctx.arc(cx, hoverY, mw * 0.46, 0, Math.PI * 2);
        ctx.stroke();
      } else if (drop.stem === "violin") {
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

      if (r > 52) {
        var waveCaption = (viewW && viewW < 380)
          ? (PITCH_VOICINGS[p.pitchIdx].label + " · GRAIN " + Math.round(p.granular) + "% · SWIPE WAVE").toUpperCase()
          : (PITCH_VOICINGS[p.pitchIdx].label + " · GRAIN " + Math.round(p.granular) + "% · SWIPE WAVE TO SHAPE").toUpperCase();
        drawHudPillLabel(ctx, waveCaption, cx, hoverY + r * 1.15, {
          font: "500 9px 'DM Mono', monospace",
          pillH: 16,
          padX: 8
        });
      }
    }

    function drawBeaconReticleAndCallout(ctx, w, h, sx, groundY, topY, tSec, d, isGuide, bottomClearPx, showLabel) {
      var col = d.hue;
      var rgb = col[0] + ", " + col[1] + ", " + col[2];
      var heartY = lerp(groundY, topY, 0.42);
      var ft = Math.round(d.distM * 3.28084);
      var distAlpha = clamp(1.15 - d.distM / 220, 0.28, 0.92);

      ctx.save();
      if (isGuide) {
        var alignLock = clamp(1 - Math.abs(d.relAngle) / 0.38, 0, 1);
        var retR = lerp(30, 19, alignLock) + Math.sin(tSec * 2.6) * 1.5;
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
      ctx.restore();

      var edgeClear = Math.min(sx, w - sx);
      var edgeFade = isGuide ? clamp((edgeClear - 12) / 36, 0.25, 1.0) : clamp((edgeClear - 28) / 56, 0.0, 1.0);
      if (showLabel !== false && edgeFade > 0.02) {
        var whisperActive = poemWhisper && poemWhisper.classList.contains("is-visible");
        var minY = whisperActive ? 170 : 108;
        var maxY = Math.max(minY + 12, h - bottomClearPx - 110);
        var labelY = clamp(topY - 12, minY, maxY);
        var fontSpec = (isGuide ? "500 9.5px" : "400 9px") + " 'DM Mono', monospace";
        ctx.save();
        ctx.font = fontSpec;
        var labelText = d.ref.label.toUpperCase() + " · " + ft + " FT";
        var halfW = ctx.measureText(labelText).width * 0.5 + 18;
        ctx.restore();
        var textX = halfW * 2 >= w ? w * 0.5 : clamp(sx, halfW, w - halfW);
        var pillAlpha = isGuide ? edgeFade : distAlpha * 0.85 * edgeFade;
        drawHudPillLabel(ctx, labelText, textX, labelY, {
          font: fontSpec,
          pillH: 16,
          padX: 7,
          alpha: pillAlpha,
          color: isGuide
            ? "rgba(250, 234, 194, " + (0.97 * edgeFade).toFixed(3) + ")"
            : "rgba(239, 234, 224, " + (0.86 * pillAlpha).toFixed(3) + ")",
          border: isGuide
            ? "rgba(235, 182, 91, " + (0.48 * edgeFade).toFixed(3) + ")"
            : "rgba(" + rgb + ", " + (0.32 * pillAlpha).toFixed(3) + ")"
        });
      }
    }

    function drawOffAxisDiviningArc(ctx, w, h, horizonY, guide) {
      var isLeft = guide.relAngle < 0;
      var strength = clamp((Math.abs(guide.relAngle) - 0.44) / 1.1, 0, 1);
      var col = guide.hue;
      var rgb = col[0] + ", " + col[1] + ", " + col[2];
      var yMid = clamp(horizonY + 8, h * 0.30, h * 0.46);
      var dir = isLeft ? -1 : 1;

      ctx.save();
      var startX = w * 0.5 + dir * 24;
      var endX = isLeft ? 46 : w - 46;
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
      ctx.restore();

      drawHudPillLabel(
        ctx,
        isLeft ? "\u2039 TURN LEFT · " + guide.ref.label.toUpperCase() : guide.ref.label.toUpperCase() + " · TURN RIGHT \u203A",
        isLeft ? 50 : w - 50,
        yMid - 12,
        {
          font: "500 9px 'DM Mono', monospace",
          align: isLeft ? "left" : "right",
          pillH: 16,
          padX: 7,
          alpha: strength
        }
      );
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
      var y0 = 72;
      var spanW = Math.min(220, w * 0.46);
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
        ctx.strokeStyle = major ? "rgba(235, 182, 91, 0.52)" : "rgba(239, 234, 224, 0.2)";
        ctx.beginPath();
        ctx.moveTo(tx, y0);
        ctx.lineTo(tx, y0 + (major ? 5.5 : 3.2));
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawBinauralBezelLadders(ctx, w, h, tSec, leftEar, rightEar) {
      var rungs = 11;
      var spanH = clamp(h * 0.22, 92, 168);
      var yTop = h * 0.43 - spanH * 0.5;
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
          var len = 3 + norm * 6.5 * energy * wave;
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
      isLocked: function () { return fp.phase === "locked"; },
      getLens: function () { return fp.lens; },
      setLens: setLens,
      getHeading: function () { return fp.heading; },
      setHeading: function (rad) {
        if (fp.motionActive && fp.lastRawSensorRad !== null) {
          fp.manualHeadingOffset = wrapAngle(rad - fp.lastRawSensorRad);
        }
        fp.heading = wrapAngle(rad);
      },
      getTiltNorm: function () { return fp.tiltNorm; },
      getOpticalMode: function () { return fp.mode; },
      isMotionActive: function () { return fp.motionActive; },
      enableNativeMotionFromGesture: enableNativeMotionFromGesture,
      enterInstrument: enterInstrument,
      pointTowardCoord: pointTowardCoord,
      pointTowardDrop: function (drop, withWhisper) {
        pointTowardDrop(drop);
        if (withWhisper !== false && drop) showDropWhisper(drop, 4.0);
      },
      showCustomWhisper: function (eyebrow, title, line, durSec) {
        showDropWhisper({ eyebrow: eyebrow, title: title, line: line }, durSec || 3.8);
      },
      openModulator: openModulator,
      closeModulator: closeModulator,
      isModulatorOpen: function () { return fp.subMode === "encounter"; },
      notifyStride: function (meters) { fp.walkCycle += Math.abs(meters) * 2.15; },
      resetToThreshold: resetToThreshold,
      update: update
    };
  };
})();
