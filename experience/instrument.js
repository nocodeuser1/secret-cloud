/* ==========================================================================
   The Secret Cloud — First-Person Musician's Horizon Lens & Stem Modulator
   (experience/instrument.js)
   Operates inside the unified inner phone bezel (#device-bezel):
     - Pocket recorder display opens into the full-screen sound field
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

  // Visible glass on the 1254 px recorder artwork, inset just inside the brass trim.
  var DISPLAY = { width: 397 / 1254, height: 228 / 1254, radius: 39 / 1254 };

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
    "uniform sampler2D u_lake;",
    "uniform float u_lakeReady;",
    "uniform sampler2D u_camTex;",
    "uniform vec2 u_res;",
    "uniform vec2 u_earthSpanM;",
    "uniform vec2 u_earthStep;",
    "uniform float u_time;",
    "uniform float u_heading;",
    "uniform float u_pitch;",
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

    "// Join four views at the pines. Reflect alternate shores and vary",
    "// the slope of the hills so the treeline stays continuous on every bearing.",
    "vec3 lakePrint(float az, float elev) {",
    "  float angle = wrapA(az - 3.978);",
    "  float sector = angle * .63661977 + .5;",
    "  float across = 1. - 2. * abs(fract(sector * .5) * 2. - 1.);",
    "  float x = .5 + across * (.567 - .080 * across * across);",
    "  float v = .622 - elev * 1.16;",
    "  float night = smoothstep(.47, 1.25, abs(angle));",
    "  v += night * .055 * sin(az * 6. + elev) * smoothstep(.0,.18,elev);",
    "  vec3 scene = texture2D(u_lake, vec2(x,v)).rgb;",
    "  if (night > .0) {",
    "    // Leave a single sun and its reflection to the southwest.",
    "    float glow = 1. - smoothstep(.028,.084,abs(x - .706));",
    "    vec3 shade = texture2D(u_lake, vec2(x - .24, v)).rgb;",
    "    scene = mix(scene, shade, glow * night);",
    "    scene *= mix(vec3(1.), vec3(.61, .69, .92), night);",
    "  }",
    "  return scene;",
    "}",
    "void main() {",
    "  float tanHalfV = 0.64;",
    "  float aspect = u_res.x / max(1.0, u_res.y);",
    "  float cx = (v_uv.x - 0.5) * 2.0 * tanHalfV * aspect;",
    "  float cy = (0.5 - v_uv.y) * 2.0 * tanHalfV;",
    "  vec3 camRay = normalize(vec3(cx, cy, 1.0));",

    "  float cp = cos(u_pitch);",
    "  float sp = sin(u_pitch);",
    "  vec3 pRay = vec3(",
    "    camRay.x,",
    "    camRay.y * cp + camRay.z * sp,",
    "    camRay.z * cp - camRay.y * sp",
    "  );",

    "  float sh = sin(u_heading);",
    "  float ch = cos(u_heading);",
    "  vec3 rayDir = vec3(",
    "    pRay.x * ch + pRay.z * sh,",
    "    -pRay.x * sh + pRay.z * ch,",
    "    pRay.y",
    "  );",

    "  float elev = asin(clamp(rayDir.z, -1.0, 1.0));",
    "  float horizLen = length(rayDir.xy);",
    "  float worldAz = horizLen > 0.0005 ? atan(rayDir.x, rayDir.y) : u_heading;",
    "  float relViewAz = wrapA(worldAz - u_heading);",

    "  bool isZine = u_atmo > 2.5 && u_arMix > 0.5;",
    "  bool isRain = u_atmo > 1.5 && u_atmo <= 2.5;",
    "  bool isDusk = u_atmo > 0.5 && u_atmo <= 1.5;",

    "  float skyT = clamp(elev / 1.15, 0.0, 1.0);",
    "  vec3 skyHor = isZine ? vec3(0.93, 0.89, 0.81) : isDusk ? vec3(0.32, 0.165, 0.112) : isRain ? vec3(0.115, 0.195, 0.235) : vec3(0.8, 0.42, 0.38);",
    "  vec3 skyZen = isZine ? vec3(0.84, 0.80, 0.71) : isDusk ? vec3(0.068, 0.036, 0.055) : isRain ? vec3(0.022, 0.048, 0.068) : vec3(0.078, 0.085, 0.19);",
    "  vec3 arSky = mix(skyHor, skyZen, pow(skyT, 0.72));",

    "  float aurN = fbm(vec2(worldAz * 1.9 + u_time * 0.04, elev * 3.4 - u_time * 0.07));",
    "  float aurCurtain = smoothstep(0.45, 0.84, aurN) * smoothstep(0.02, 0.34, elev) * (1.0 - smoothstep(0.68, 1.32, elev));",
    "  vec3 aurBase = isDusk ? vec3(0.92, 0.54, 0.28) : isRain ? vec3(0.36, 0.74, 0.80) : vec3(0.24, 0.74, 0.62);",
    "  vec3 aurTint = mix(aurBase, u_guideHue, 0.45 + 0.35 * sin(worldAz * 2.0 + u_time * 0.4));",
    "  if (isZine) {",
    "    arSky = mix(arSky, vec3(0.76, 0.81, 0.75), aurCurtain * 0.36);",
    "  } else {",
    "    arSky += aurCurtain * aurTint * (0.28 + u_playEnergy * 0.22 + u_welcomeBloom * 0.36);",
    "  }",

    "  if (!isZine) {",
    "    vec2 starCoord = rayDir.xy / (1.0 + max(0.0, rayDir.z));",
    "    vec2 sc = starCoord * 28.0;",
    "    vec2 si = floor(sc);",
    "    vec2 sf = fract(sc) - 0.5;",
    "    float shH = hash(si * vec2(1.37, 2.91) + 0.13);",
    "    vec2 sJit = (vec2(hash(si + 7.13), hash(si + 19.37)) - 0.5) * 0.62;",
    "    float sDist = length(sf - sJit);",
    "    float starTw = 0.45 + 0.55 * sin(u_time * 1.8 + shH * 43.0);",
    "    float pinpoint = smoothstep(0.095, 0.015, sDist) * step(0.912, shH) * smoothstep(0.06, 0.28, elev);",
    "    arSky += pinpoint * starTw * (isDusk ? vec3(1.0, 0.84, 0.62) : vec3(0.95, 0.87, 0.68)) * (isRain ? 0.32 : 0.78);",
    "  }",

    // The sun and the two ridges stay fixed in the landscape as the listener turns.
    "  if (!isRain && !isZine && elev > 0.0) {",
    "    float disc = length(vec2(wrapA(worldAz - 4.26), elev - 0.215));",
    "    arSky = mix(arSky, vec3(1.,.71,.42), .40 * exp(-disc * 6.) + .60 * (1. - smoothstep(.054,.058,disc)));",
    "    float ridge = .115 + .045*sin(worldAz*5.) + .021*sin(worldAz*17.) + .08*fbm(vec2(worldAz*15.,7.));",
    "    arSky = mix(arSky, isDusk ? vec3(.34,.19,.18) : vec3(.30,.24,.40), .8 * (1. - smoothstep(ridge,ridge+.009,elev)));",
    "    float foothills = .088 + .028*cos(worldAz*9.) + .05*fbm(vec2(worldAz*24.,3.));",
    "    arSky = mix(arSky, isDusk ? vec3(.21,.12,.16) : vec3(.18,.15,.29), 1. - smoothstep(foothills,foothills+.005,elev));",
    "    arSky += .048 * (hash(floor(gl_FragCoord.xy))-.5);",
    "  }",
    "  float farTreeH = 0.036 + 0.030 * fbm(vec2(worldAz * 4.5, 1.7)) + 0.014 * sin(worldAz * 7.0);",
    "  float nearSway = sin(u_time * 0.65 + worldAz * 3.0) * 0.005;",
    "  float trailClear = 1.0 - 0.58 * exp(-pow(wrapA(relViewAz - u_guide.x) * 2.6, 2.0));",
    "  float midTreeH = (0.062 + 0.088 * pow(fbm(vec2(worldAz * 7.2 + nearSway, 4.3)), 1.35)) * trailClear;",
    "  float inFarCanopy = smoothstep(farTreeH + 0.012, farTreeH - 0.008, elev) * smoothstep(-0.025, 0.004, elev);",
    "  float inMidCanopy = smoothstep(midTreeH + 0.016, midTreeH - 0.012, elev) * smoothstep(-0.032, 0.006, elev);",
    "  float leafTex = fbm(vec2(worldAz * 26.0, elev * 34.0));",
    "  vec3 farCanCol = isZine ? vec3(0.55, 0.66, 0.60) : isDusk ? vec3(0.11, 0.072, 0.075) : isRain ? vec3(0.044, 0.088, 0.112) : vec3(0.18, 0.15, 0.28);",
    "  vec3 canopyDark = isZine ? vec3(0.16, 0.36, 0.31) : isDusk ? vec3(0.072, 0.056, 0.052) : isRain ? vec3(0.032, 0.078, 0.096) : vec3(0.066, 0.06, 0.13);",
    "  vec3 canopyLite = isZine ? vec3(0.28, 0.52, 0.44) : isDusk ? vec3(0.26, 0.18, 0.12) : isRain ? vec3(0.088, 0.215, 0.228) : vec3(0.14, 0.14, 0.24);",
    "  vec3 canopyCol = mix(canopyDark, canopyLite, leafTex);",
    "  arSky = mix(arSky, farCanCol, inFarCanopy * 0.85);",
    "  arSky = mix(arSky, canopyCol, inMidCanopy * 0.92);",

    "  float sunset = u_lakeReady * (1. - smoothstep(1.0, 1.5, u_atmo));",
    "  if (sunset > .001 && elev > -.04) {",
    "    vec3 printSky = lakePrint(worldAz, max(0.,elev));",
    "    printSky *= mix(vec3(1.04,.96,1.05),vec3(1.06,.72,.60),min(u_atmo,1.));",
    "    vec3 night = mix(vec3(.105,.092,.195), vec3(.062,.045,.13), skyT);",
    "    vec3 highSky = mix(night, arSky, .23);",
    "    vec3 sky = mix(highSky, printSky, 1. - smoothstep(.36,.53,elev));",
    "    sky += vec3(.038,.008,.032) * smoothstep(.18,.52,elev);",
    "    arSky = mix(arSky, sky, sunset);",
    "  }",
    "  float hBand = exp(-abs(elev) * 9.5);",
    "  vec3 devVoid = vec3(0.016, 0.030, 0.041) + hBand * mix(vec3(0.04, 0.13, 0.13), u_guideHue * 0.16, 0.45);",
    "  vec3 col = mix(devVoid, arSky, u_arMix);",

    "  float isGround = smoothstep(0.010, -0.014, rayDir.z);",
    "  float eyeH = 1.65 + sin(u_walkPhase) * 0.035;",
    "  float tGround = min(150.0, eyeH / max(0.011, -rayDir.z));",
    "  float eastM = rayDir.x * tGround;",
    "  float northM = rayDir.y * tGround;",
    "  float xRight = pRay.x * tGround;",
    "  float zFwd = pRay.z * tGround;",
    "  float rGround = length(vec2(eastM, northM));",
    "  float groundFog = exp(-rGround * 0.020);",

    "  if (isGround > 0.005) {",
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
    "    float nearDetail = (fbm(vec2(eastM, northM) * 1.9) - 0.5) * (1.0 - smoothstep(2.0, 20.0, rGround));",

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
    "      arGround += contour * vec3(0.95, 0.68, 0.34) * (0.36 + 0.26 * smoothstep(3.0, 14.0, rGround)) * groundFog;",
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
    "      arGround = mix(vec3(0.057, 0.066, 0.158), vec3(0.166, 0.19, 0.30), clamp(foliage * 0.75 + satLum * 0.35 + nearDetail * 0.38, 0.0, 1.0));",
    "      arGround = mix(arGround, satAvg * vec3(0.76, 0.76, 0.97), 0.34 * groundFog);",
    "      arGround = mix(arGround, vec3(0.18, 0.24, 0.23), sunClearing * 0.42);",
    "      arGround += contour * mix(vec3(0.24, 0.68, 0.58), vec3(0.92, 0.72, 0.38), sunClearing + 0.25) * (0.34 + 0.26 * smoothstep(3.0, 14.0, rGround)) * groundFog;",
    "      arGround += smoothstep(0.46, 0.82, mistN) * vec3(0.14, 0.34, 0.32) * 0.22 * groundFog;",
    "    }",

    "    // Short streaks catch the last light. The world bearing, not screen",
    "    // position, determines which part of the sky each ripple reflects.",
    "    if (sunset > .001) {",
    "      float depth = max(.0, -elev);",
    "      vec2 water = vec2(worldAz * 34., sqrt(depth + .002) * 197.);",
    "      float swell = noise(water + vec2(u_time*.26, -u_time*.65)) - .5;",
    "      float glint = noise(water * vec2(2.4,2.2) - vec2(u_time*.46,u_time*.31));",
    "      float drift = swell * (.036 + depth * .14);",
    "      float v = -.006 - min(.133,depth * .56) + .008 * swell;",
    "      vec3 lake = lakePrint(worldAz + drift, v);",
    "      float reflection = exp(-abs(wrapA(worldAz - 4.26 + drift))*13.);",
    "      lake *= (1. - smoothstep(.055,.54,depth)*.68);",
    "      lake += vec3(1.,.4,.26) * reflection * smoothstep(.48,.91,glint) * .52;",
    "      lake *= mix(vec3(1.,.91,1.02),vec3(1.11,.77,.61),min(u_atmo,1.));",
    "      lake += vec3(.05,.044,.108) + (glint-.5)*.056;",
    "      arGround = mix(arGround, lake, .96 * sunset);",
    "    }",
    "    if (u_camMix < 0.05) {",
    "      arGround = mix(satAvg, arGround, mix(u_dreamMix, 1. - pow(1. - u_dreamMix, 2.), sunset));",
    "    }",

    "    // Subtle glowing sanctuary ring right beneath your feet when you tilt down",
    "    float feetRing = exp(-abs(rGround - 1.45) * 4.5) * 0.38 + exp(-rGround * 1.1) * 0.22;",
    "    if (isZine) {",
    "      arGround = mix(arGround, vec3(0.72, 0.30, 0.14), feetRing * 0.42);",
    "    } else {",
    "      arGround += mix(vec3(0.39, 0.82, 0.70), u_guideHue, 0.45) * feetRing * 0.44;",
    "    }",

    "    // Live-play granular pad & Live Tape standing-wave shimmer across the earth around your feet",
    "    if (u_playEnergy > 0.01) {",
    "      float cymPlay = smoothstep(0.45, 0.98, 0.5 + 0.5 * sin(rGround * 1.25 - u_time * 6.2));",
    "      float playMask = exp(-rGround * 0.055) * u_playEnergy;",
    "      vec3 waveCol = isZine ? vec3(0.18, 0.48, 0.40) : mix(vec3(0.39, 0.82, 0.70), vec3(0.92, 0.71, 0.36), cymPlay);",
    "      arGround += waveCol * cymPlay * playMask * (isZine ? 0.26 : 0.46);",
    "    }",

    "    float reliefPhase = satLum * 22.0 + mistN * 3.8 + rGround * 0.32;",
    "    float isoLine = smoothstep(0.82, 0.99, 0.5 + 0.5 * cos(reliefPhase));",
    "    float gridR = smoothstep(0.91, 0.995, 0.5 + 0.5 * cos(rGround * 1.15 - u_time * 0.9));",
    "    vec3 devGround = vec3(0.015, 0.028, 0.036);",
    "    devGround += (contour * 0.62 + isoLine * 0.34 + gridR * 0.16) * mix(vec3(0.22, 0.68, 0.58), u_guideHue, 0.36) * groundFog;",

    "    vec3 groundMix = mix(devGround, arGround, u_arMix);",
    "    float skyHorizonDim = isZine ? 1.0 : mix(.74, 1., sunset);",
    "    float bankFog = mix(groundFog, smoothstep(.0, .002, -elev), sunset * u_arMix);",
    "    groundMix = mix(mix(devVoid, arSky * skyHorizonDim, u_arMix), groundMix, bankFog);",
    "    col = mix(col, groundMix, isGround);",
    "  }",

    "  // Thick, 100% Stylized Interactive AR Artistic Transformation over live iPhone camera",
    "  // Zero raw camera pass-through: extracts real-world structure, edges & light to paint a living world",
    "  if (u_camMix > 0.01 && u_arMix > 0.05) {",
    "    float viewAsp = max(0.2, u_res.x / max(1.0, u_res.y));",
    "    float cAsp = max(0.2, u_camAspect);",
    "    vec2 coverScale = viewAsp > cAsp ? vec2(1.0, cAsp / viewAsp) : vec2(viewAsp / cAsp, 1.0);",
    "    float rawX = u_camMirror > 0.5 ? 1.0 - v_uv.x : v_uv.x;",
    "    vec2 baseCamUv = (vec2(rawX, v_uv.y) - 0.5) * coverScale + 0.5;",

    "    vec2 flowSeed = baseCamUv * 4.6 + vec2(u_heading * 0.45 + u_time * 0.09, u_pitch * 0.55 - u_time * 0.06);",
    "    vec2 brushWarp = vec2(fbm(flowSeed) - 0.5, fbm(flowSeed + vec2(5.2, 1.3)) - 0.5);",
    "    float warpScale = (0.0062 + u_playEnergy * 0.010 + u_welcomeBloom * 0.011) * (0.68 + 0.32 * u_dreamMix);",
    "    vec2 camUv = clamp(baseCamUv + brushWarp * warpScale, vec2(0.004), vec2(0.996));",
    "    vec2 cStep = (2.4 / max(u_res, vec2(1.0))) * coverScale;",

    "    vec3 cC  = texture2D(u_camTex, camUv).rgb;",
    "    vec3 cN  = texture2D(u_camTex, clamp(camUv + vec2(0.0, -cStep.y), 0.002, 0.998)).rgb;",
    "    vec3 cS  = texture2D(u_camTex, clamp(camUv + vec2(0.0,  cStep.y), 0.002, 0.998)).rgb;",
    "    vec3 cE  = texture2D(u_camTex, clamp(camUv + vec2( cStep.x, 0.0), 0.002, 0.998)).rgb;",
    "    vec3 cW  = texture2D(u_camTex, clamp(camUv + vec2(-cStep.x, 0.0), 0.002, 0.998)).rgb;",
    "    vec3 cNE = texture2D(u_camTex, clamp(camUv + vec2( cStep.x, -cStep.y), 0.002, 0.998)).rgb;",
    "    vec3 cSW = texture2D(u_camTex, clamp(camUv + vec2(-cStep.x,  cStep.y), 0.002, 0.998)).rgb;",
    "    vec3 cNW = texture2D(u_camTex, clamp(camUv + vec2(-cStep.x, -cStep.y), 0.002, 0.998)).rgb;",
    "    vec3 cSE = texture2D(u_camTex, clamp(camUv + vec2( cStep.x,  cStep.y), 0.002, 0.998)).rgb;",

    "    vec3 paintAvg = (cC * 2.0 + cN + cS + cE + cW + (cNE + cNW + cSE + cSW) * 0.5) / 8.0;",
    "    float lumC = luma(paintAvg);",
    "    float gx = (luma(cNE) + 2.0 * luma(cE) + luma(cSE)) - (luma(cNW) + 2.0 * luma(cW) + luma(cSW));",
    "    float gy = (luma(cSW) + 2.0 * luma(cS) + luma(cSE)) - (luma(cNW) + 2.0 * luma(cN) + luma(cNE));",
    "    float edgeMag = clamp(length(vec2(gx, gy)) * 2.45, 0.0, 1.0);",
    "    float edgeLine = smoothstep(0.10, 0.42, edgeMag);",
    "    float fineEdge = smoothstep(0.05, 0.24, edgeMag);",
    "    float edgeAng = (abs(gx) + abs(gy)) > 0.0005 ? atan(gy, gx) : 0.0;",

    "    float camGreen = smoothstep(0.015, 0.14, paintAvg.g - max(paintAvg.r * 0.92, paintAvg.b * 0.90));",
    "    float camWarm = smoothstep(0.02, 0.18, paintAvg.r - paintAvg.b);",

    "    vec2 canvasPx = v_uv * u_res * 0.36;",
    "    float csA = cos(edgeAng + 1.5708);",
    "    float snA = sin(edgeAng + 1.5708);",
    "    vec2 strokeUv = vec2(canvasPx.x * csA - canvasPx.y * snA, canvasPx.x * snA + canvasPx.y * csA);",
    "    float impastoTex = fbm(strokeUv * vec2(0.045, 0.22) + vec2(u_time * 0.12, 0.0));",
    "    float linenGrain = (hash(floor(v_uv * u_res * 0.55) + floor(u_time * 6.0) * 0.03) - 0.5) * 0.085;",
    "    float hatchWave = 0.5 + 0.5 * sin(strokeUv.y * 0.85 + impastoTex * 4.5);",
    "    float shadowHatch = smoothstep(0.56, 0.12, lumC) * smoothstep(0.34, 0.82, hatchWave);",

    "    float ditherLum = clamp(lumC + (impastoTex - 0.5) * 0.17 + linenGrain, 0.0, 1.0);",
    "    float bandLum = mix(ditherLum, floor(ditherLum * 5.0 + 0.5) / 5.0, 0.64);",
    "    float isoContour = smoothstep(0.74, 0.98, 0.5 + 0.5 * sin(lumC * 24.0 - u_time * (2.2 + u_playEnergy * 3.8) + impastoTex * 3.8));",

    "    vec3 artCam;",
    "    if (isZine) {",
    "      vec3 paperCol = vec3(0.94, 0.89, 0.80);",
    "      vec3 forestInk = vec3(0.11, 0.32, 0.27);",
    "      vec3 terraInk = vec3(0.74, 0.30, 0.14);",
    "      vec3 deepInk = vec3(0.08, 0.12, 0.11);",
    "      artCam = mix(deepInk, forestInk, smoothstep(0.10, 0.44, bandLum));",
    "      artCam = mix(artCam, paperCol, smoothstep(0.40, 0.84, bandLum));",
    "      artCam = mix(artCam, vec3(0.20, 0.48, 0.39), camGreen * 0.56 * (1.0 - edgeLine));",
    "      artCam = mix(artCam, deepInk, shadowHatch * 0.48);",
    "      artCam = mix(artCam, terraInk, clamp(edgeLine * 0.90 + isoContour * (0.15 + u_playEnergy * 0.28), 0.0, 0.94));",
    "    } else if (isDusk) {",
    "      vec3 dShadow = vec3(0.06, 0.032, 0.052);",
    "      vec3 dMid = vec3(0.35, 0.148, 0.116);",
    "      vec3 dGlow = vec3(0.95, 0.64, 0.31);",
    "      vec3 dLeaf = vec3(0.26, 0.34, 0.21);",
    "      artCam = mix(dShadow, dMid, smoothstep(0.08, 0.52, bandLum));",
    "      artCam = mix(artCam, dGlow, smoothstep(0.48, 0.92, bandLum));",
    "      artCam = mix(artCam, dLeaf, camGreen * 0.48 * smoothstep(0.15, 0.72, lumC));",
    "      artCam *= (0.85 + 0.28 * impastoTex - shadowHatch * 0.24);",
    "      vec3 rimCol = mix(vec3(1.0, 0.78, 0.42), u_guideHue, 0.45);",
    "      artCam += rimCol * (edgeLine * (0.76 + u_playEnergy * 0.48) + fineEdge * 0.24);",
    "      artCam += mix(vec3(0.95, 0.54, 0.26), u_guideHue, 0.5) * isoContour * (0.18 + u_playEnergy * 0.38) * (0.4 + 0.6 * fineEdge);",
    "    } else if (isRain) {",
    "      vec3 rShadow = vec3(0.022, 0.048, 0.072);",
    "      vec3 rMid = vec3(0.095, 0.22, 0.27);",
    "      vec3 rHigh = vec3(0.62, 0.86, 0.90);",
    "      float dripWave = 0.55 + 0.45 * sin(v_uv.y * 44.0 - u_time * 8.5 + impastoTex * 6.0);",
    "      artCam = mix(rShadow, rMid, smoothstep(0.08, 0.54, bandLum));",
    "      artCam = mix(artCam, rHigh, smoothstep(0.52, 0.94, bandLum));",
    "      artCam = mix(artCam, vec3(0.12, 0.34, 0.32), camGreen * 0.46);",
    "      artCam *= (0.85 + 0.28 * impastoTex - shadowHatch * 0.22);",
    "      vec3 rainRim = mix(vec3(0.52, 0.92, 0.96), u_guideHue, 0.42);",
    "      artCam += rainRim * edgeLine * (0.62 + 0.46 * dripWave + u_playEnergy * 0.40);",
    "      artCam += rainRim * isoContour * (0.16 + u_playEnergy * 0.36);",
    "    } else {",
    "      vec3 tShadow = vec3(0.022, 0.048, 0.068);",
    "      vec3 tMid = vec3(0.078, 0.260, 0.248);",
    "      vec3 tHigh = vec3(0.92, 0.77, 0.48);",
    "      artCam = mix(tShadow, tMid, smoothstep(0.08, 0.54, bandLum));",
    "      artCam = mix(artCam, tHigh, smoothstep(0.50, 0.93, bandLum));",
    "      artCam = mix(artCam, vec3(0.14, 0.44, 0.35), camGreen * 0.54);",
    "      artCam = mix(artCam, vec3(0.58, 0.36, 0.22), camWarm * 0.26 * (1.0 - bandLum * 0.5));",
    "      artCam *= (0.84 + 0.30 * impastoTex - shadowHatch * 0.24);",
    "      vec3 bioEdge = mix(vec3(0.39, 0.88, 0.74), u_guideHue, 0.52);",
    "      artCam += bioEdge * (edgeLine * (0.80 + u_playEnergy * 0.50) + fineEdge * 0.24);",
    "      artCam += mix(vec3(0.95, 0.76, 0.40), bioEdge, 0.5) * isoContour * (0.18 + u_playEnergy * 0.40) * (0.42 + 0.58 * fineEdge);",
    "    }",

    "    float audioShimmer = 0.5 + 0.5 * sin(v_uv.x * 14.0 + v_uv.y * 9.0 - u_time * 3.4);",
    "    artCam += u_guideHue * (edgeLine * 0.36 + 0.08) * (u_playEnergy * 0.65 + u_welcomeBloom * 0.55) * audioShimmer;",
    "    artCam = clamp(artCam + linenGrain * 0.5, 0.0, 1.35);",
    "    col = mix(col, artCam, u_camMix * u_arMix);",
    "  }",

    "  float wayMix = 1.0 - u_encounterMix * 0.65;",
    "  if (isGround > 0.01 && u_guide.y > 1.2) {",
    "    if (rGround < u_guide.y + 4.0) {",
    "      float aG = length(vec2(xRight, zFwd)) > 0.001 ? atan(xRight, zFwd) : 0.0;",
    "      float reach = clamp(rGround / max(3.5, min(34.0, u_guide.y * 0.88)), 0.0, 1.0);",
    "      float meander = sin(rGround * 0.34 - u_time * 2.1) * 0.042 * (1.0 - reach * 0.5);",
    "      float targetAng = u_guide.x * pow(reach, 0.78) + meander;",
    "      float dLateralM = abs(wrapA(aG - targetAng)) * rGround;",
    "      float ribbonCore = exp(-dLateralM * 4.7);",
    "      float ribbonHalo = exp(-dLateralM * 0.62);",
    "      float pulseWave = 0.55 + 0.45 * sin(rGround * 0.92 - u_time * 4.8);",
    "      float endFade = 1.0 - smoothstep(u_guide.y * 0.85, u_guide.y + 3.5, rGround);",
    "      float nearFade = smoothstep(0.55, 2.0, rGround);",
    "      float riverMask = endFade * nearFade * groundFog * (0.72 + 0.28 * u_guide.z) * wayMix;",
    "      vec3 riverCol = isZine ? vec3(0.72, 0.30, 0.14) : mix(u_guideHue, vec3(1.0, 0.96, 0.86), ribbonCore * (0.55 + 0.45 * pulseWave));",
    "      if (isZine) {",
    "        col = mix(col, riverCol, clamp((ribbonCore * 0.72 + ribbonHalo * 0.24) * riverMask * isGround, 0.0, 0.85));",
    "      } else {",
    "        float flecks = noise(vec2(aG * 19., sqrt(rGround) * 55. - u_time * 1.7));",
    "        col += mix(riverCol,vec3(1.,.66,.34),.54) * (ribbonCore * (.34 + .41*pulseWave) + ribbonHalo*.09) * riverMask * isGround * (.18 + .92*flecks);",
    "      }",
    "    }",
    "  }",

    "  vec2 rHoriz = vec2(pRay.x, pRay.z);",
    "  float rHoriz2 = max(0.0001, dot(rHoriz, rHoriz));",

    "  for (int i = 0; i < 6; i++) {",
    "    vec4 dr = u_drops[i];",
    "    vec3 dHue = u_dropHues[i];",
    "    if (dr.w > 1.0) {",
    "      float relA = dr.x;",
    "      float distM = max(1.5, dr.y);",
    "      float gain = dr.z;",
    "      vec2 dropH = vec2(sin(relA), cos(relA)) * distM;",

    "      if (isGround > 0.02) {",
    "        float dToDrop = length(vec2(xRight, zFwd) - dropH);",
    "        float ringEnv = (1.0 - smoothstep(0.0, min(34.0, dr.w * 0.65), dToDrop)) * groundFog;",
    "        float cymatic = smoothstep(0.52, 0.98, 0.5 + 0.5 * sin(dToDrop * 1.45 - u_time * 3.6));",
    "        float corePool = exp(-dToDrop * 0.34);",
    "        if (isZine) {",
    "          col = mix(col, vec3(0.18, 0.45, 0.38), clamp((cymatic * 0.26 + corePool * 0.45) * ringEnv * isGround * wayMix, 0.0, 0.65));",
    "        } else {",
    "          col += dHue * (cymatic * 0.14 + corePool * 0.38) * ringEnv * isGround * wayMix;",
    "        }",
    "      }",

    "      float tH = dot(dropH, rHoriz) / rHoriz2;",
    "      if (tH > 0.6) {",
    "        float perpM = length(rHoriz * tH - dropH);",
    "        float hitY = eyeH + pRay.y * tH;",
    "        float colHeight = clamp(12.5 + distM * 0.14, 12.0, 28.0);",
    "        float colRad = clamp(0.64 + distM * 0.025, 0.84, 3.2);",
    "        float vFrac = hitY / colHeight;",
    "        if (vFrac > -0.10 && vFrac < 1.22 && perpM < colRad * 4.2) {",
    "          float curl = fbm(vec2((perpM / colRad) * 1.35, vFrac * 3.6 + u_time * 0.56 + float(i) * 2.1)) - 0.5;",
    "          float swayedPerp = abs(perpM + curl * colRad * (0.28 + 0.72 * clamp(vFrac, 0.0, 1.0)));",
    "          float xGauss = exp(-pow(swayedPerp / colRad, 2.0) * 1.60);",
    "          float xWide = exp(-pow(perpM / (colRad * 2.3), 2.0));",
    "          float yEnv = smoothstep(-0.08, 0.06, vFrac) * (1.0 - smoothstep(0.28, 1.18, vFrac));",
    "          float striation = 0.68 + 0.32 * sin(vFrac * 18.0 - u_time * 4.2 + curl * 6.0);",
    "          float distAtten = clamp(1.18 - distM / 210.0, 0.26, 1.0) * (1.0 - u_encounterMix * 0.55);",
    "          if (isZine) {",
    "            vec3 inkPlume = mix(vec3(0.16, 0.44, 0.37), vec3(0.72, 0.30, 0.14), xGauss * 0.58);",
    "            col = mix(col, inkPlume, clamp((xGauss * 0.68 + xWide * 0.22) * yEnv * striation * distAtten, 0.0, 0.82));",
    "          } else {",
    "            vec3 plumeCore = mix(dHue, vec3(1.0, 0.96, 0.88), xGauss * 0.62);",
    "            col += plumeCore * xGauss * yEnv * striation * distAtten * 0.39;",
    "            col += dHue * xWide * yEnv * distAtten * 0.105;",
    "            float devBeam = (1.0 - u_arMix) * xWide * exp(-abs(elev) * 3.4) * distAtten;",
    "            col += dHue * devBeam * 0.32;",
    "          }",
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
    "    col += (hash(floor(gl_FragCoord.xy)) - .5) * .046;",
    "    col = col / (1.0 + col * 0.23);",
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
    gl.activeTexture(gl.TEXTURE1);
    var camTex = makeTex();
    gl.activeTexture(gl.TEXTURE2);
    var lakeTex = makeTex();
    var lakeReady = false;
    var lake = new Image();
    lake.onload = function () {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, lakeTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, lake);
      lakeReady = true;
    };
    lake.src = "assets/lake.webp";

    var locs = {
      earth: gl.getUniformLocation(prog, "u_earth"),
      camTex: gl.getUniformLocation(prog, "u_camTex"),
      lake: gl.getUniformLocation(prog, "u_lake"),
      lakeReady: gl.getUniformLocation(prog, "u_lakeReady"),
      res: gl.getUniformLocation(prog, "u_res"),
      earthSpanM: gl.getUniformLocation(prog, "u_earthSpanM"),
      earthStep: gl.getUniformLocation(prog, "u_earthStep"),
      time: gl.getUniformLocation(prog, "u_time"),
      heading: gl.getUniformLocation(prog, "u_heading"),
      pitch: gl.getUniformLocation(prog, "u_pitch"),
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
      gl.uniform1i(locs.lake, 2);
      gl.uniform1f(locs.lakeReady, lakeReady ? 1 : 0);
      gl.uniform2f(locs.res, params.w, params.h);
      gl.uniform2f(
        locs.earthSpanM,
        params.earthSurface ? params.earthSurface.spanEastM : 300,
        params.earthSurface ? params.earthSurface.spanNorthM : 300
      );
      gl.uniform2f(locs.earthStep, 1 / eW, 1 / eH);
      gl.uniform1f(locs.time, params.time);
      gl.uniform1f(locs.heading, params.heading);
      gl.uniform1f(locs.pitch, params.pitch || 0.0);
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
    var encIcon = document.getElementById("enc-icon");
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
      hasSensorSample: false,
      hasCompassAlign: false,
      compassNorthOffset: 0,
      targetSensorHeading: (224 * Math.PI) / 180,
      targetSensorPitch: 0.0,
      viewTurnActive: false,
      viewTurnStart: 0,
      viewTurnTarget: 0,
      viewTurnElapsed: 0,
      viewTurnDuration: 0.62,
      awaitingMotionRecapture: false,
      recaptureAnchorSensorRad: null,
      recapturingMotion: false,
      vHeading: 0,
      pitch: 0.0,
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
      var capW = Math.min(fp.vw, Math.max(1, cssW));
      var capH = Math.min(fp.vh, Math.max(1, cssH));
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

    function placeRecorder(size, cy, tilt, roll, zoom) {
      // Stop expanding the live canvases once their edges are offscreen.
      var w = Math.min(size * DISPLAY.width, fp.vw + 4);
      var h = Math.min(size * DISPLAY.height, fp.vh + 4);
      deviceWin.style.left = ((fp.vw - w) / 2).toFixed(1) + "px";
      deviceWin.style.top = (cy - h / 2).toFixed(1) + "px";
      deviceWin.style.width = w.toFixed(1) + "px";
      deviceWin.style.height = h.toFixed(1) + "px";
      deviceWin.style.borderRadius = (size * DISPLAY.radius * (1 - zoom)).toFixed(1) + "px";
      deviceWin.style.transform = "rotateX(" + tilt.toFixed(2) + "deg) rotateZ(" + roll.toFixed(2) + "deg)";
      wristIllust.style.width = wristIllust.style.height = size.toFixed(1) + "px";
      syncCanvases(w, h);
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
        ? "Slide to hear your changes as you go."
        : "Swipe the wave or use the sliders to shape this sound.";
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
      encIcon.className = "cutout art-" + bridge.soundArt(drop);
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
      if (fp.camActive) {
        stopCamera();
      } else {
        if (fp.lens === "ground" && bridge.onRequestHorizonForAr) {
          bridge.onRequestHorizonForAr();
        }
        startCamera(fp.camFacing);
      }
    });

    arFlipBtn.addEventListener("click", function () {
      startCamera(fp.camFacing === "environment" ? "user" : "environment");
    });

    var DEG2RAD = Math.PI / 180;
    var MIN_PITCH_RAD = -1.26; // ~72 deg down toward your feet
    var MAX_PITCH_RAD = 1.18;  // ~68 deg up into canopy & stars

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

      var hasEuler =
        typeof e.alpha === "number" && !isNaN(e.alpha) &&
        typeof e.beta === "number" && !isNaN(e.beta) &&
        typeof e.gamma === "number" && !isNaN(e.gamma);

      var screenDeg = getScreenAngleDeg();
      var gyroHeading = null;
      var rawPitch = null;
      var fU = 0;

      if (hasEuler) {
        // Exact W3C Z-X'-Y'' rotation matrix -> 3D world ENU back-camera ray & screen-top ray
        // Eliminates gimbal lock across full 360° turns AND full straight-down to zenith tilt!
        var a = e.alpha * DEG2RAD;
        var b = e.beta * DEG2RAD;
        var g = e.gamma * DEG2RAD;
        var ca = Math.cos(a), sa = Math.sin(a);
        var cb = Math.cos(b), sb = Math.sin(b);
        var cg = Math.cos(g), sg = Math.sin(g);

        // Device -Z (back camera forward look vector) in world East-North-Up
        var fE = -ca * sg - sa * sb * cg;
        var fN = -sa * sg + ca * sb * cg;
        fU = -cb * cg;

        // Screen-top unit vector in device XY rotated into world East-North
        var sRad = -screenDeg * DEG2RAD;
        var tx = Math.sin(sRad);
        var ty = Math.cos(sRad);
        var x1 = tx * cg;
        var y1 = ty * cb + tx * sb * sg;
        var tE = ca * x1 - sa * y1;
        var tN = sa * x1 + ca * y1;

        // Singularity-free horizontal heading (never flips 180° even looking straight down or straight up!)
        var hE = fE - fU * tE;
        var hN = fN - fU * tN;
        if (Math.hypot(hE, hN) > 0.05) {
          gyroHeading = Math.atan2(hE, hN);
        }

        // True elevation angle: negative when tilting phone DOWN toward ground, positive when tilting UP toward sky!
        rawPitch = Math.asin(clamp(fU, -1, 1));
      } else if (typeof e.alpha === "number" && !isNaN(e.alpha)) {
        gyroHeading = (((360 - e.alpha + screenDeg) % 360 + 360) % 360) * DEG2RAD;
      }

      // Fuse iOS magnetic North compass smoothly into the jitter-free gyro frame (only when upright & valid)
      if (
        typeof e.webkitCompassHeading === "number" &&
        !isNaN(e.webkitCompassHeading) &&
        (typeof e.webkitCompassAccuracy !== "number" || e.webkitCompassAccuracy >= 0)
      ) {
        var compassRad = (((e.webkitCompassHeading + screenDeg) % 360 + 360) % 360) * DEG2RAD;
        if (gyroHeading !== null) {
          if (Math.abs(fU) < 0.72) {
            var desiredNorth = wrapAngle(compassRad - gyroHeading);
            if (!fp.hasCompassAlign) {
              fp.compassNorthOffset = desiredNorth;
              fp.hasCompassAlign = true;
            } else {
              fp.compassNorthOffset = wrapAngle(fp.compassNorthOffset + wrapAngle(desiredNorth - fp.compassNorthOffset) * 0.025);
            }
          }
        } else {
          gyroHeading = compassRad;
          fp.compassNorthOffset = 0;
        }
      }

      if (gyroHeading !== null) {
        var rawRad = wrapAngle(gyroHeading + fp.compassNorthOffset);
        fp.lastRawSensorRad = rawRad;
        if (fp.awaitingMotionRecapture) {
          if (fp.recaptureAnchorSensorRad === null) {
            fp.recaptureAnchorSensorRad = rawRad;
          } else if (Math.abs(wrapAngle(rawRad - fp.recaptureAnchorSensorRad)) > 0.085) {
            // User moved/turned their phone -> seamlessly recapture native phone motion!
            fp.awaitingMotionRecapture = false;
            fp.recapturingMotion = true;
            fp.viewTurnActive = false;
          }
        }
        fp.targetSensorHeading = wrapAngle(rawRad + fp.manualHeadingOffset);
        fp.hasSensorSample = true;
      }

      if (rawPitch !== null) {
        // 1:1 optical alignment when AR camera is active; gentle ~7° natural hand-hold offset otherwise
        var ergoOffset = fp.camActive ? 0.0 : 0.12;
        fp.targetSensorPitch = clamp(rawPitch + ergoOffset, MIN_PITCH_RAD, MAX_PITCH_RAD);
        fp.hasSensorSample = true;
        fp.tiltNorm = lerp(fp.tiltNorm, clamp((rawPitch + 0.95) / 1.85, 0, 1), 0.18);
      } else if (typeof e.beta === "number" && !isNaN(e.beta)) {
        // Fallback when gamma is unavailable: beta 90° = level, <90° = looking down (negative), >90° = looking up (positive)
        var fbPitch = clamp((e.beta - 84) * DEG2RAD, MIN_PITCH_RAD, MAX_PITCH_RAD);
        fp.targetSensorPitch = fbPitch;
        fp.hasSensorSample = true;
        fp.tiltNorm = lerp(fp.tiltNorm, clamp((e.beta - 25) / 110, 0, 1), 0.18);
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
      if (motionModeLabel) motionModeLabel.textContent = "Motion";
    }

    function attachMotionListeners() {
      fp.hasAbsoluteMotion = false;
      fp.hasCompassAlign = false;
      fp.hasSensorSample = false;
      window.addEventListener("deviceorientationabsolute", onDeviceOrientationAbsolute, true);
      window.addEventListener("deviceorientation", onDeviceOrientationStandard, true);
      setMotionUi(true);
    }

    function detachMotionListeners() {
      window.removeEventListener("deviceorientationabsolute", onDeviceOrientationAbsolute, true);
      window.removeEventListener("deviceorientation", onDeviceOrientationStandard, true);
      fp.hasSensorSample = false;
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
    // Recorder Lift & Lens Switching (Horizon <-> Ground)
    // -------------------------------------------------------------------------
    function pointTowardCoord(lat, lon) {
      var pos = bridge.getPosition();
      var dN = (lat - pos.lat) * 111320;
      var dE = (lon - pos.lon) * 111320 * Math.cos((pos.lat * Math.PI) / 180);
      if (Math.hypot(dE, dN) > 0.5) {
        var bearing = Math.atan2(dE, dN);
        if (fp.motionActive && fp.lastRawSensorRad !== null) {
          fp.manualHeadingOffset = wrapAngle(bearing - fp.lastRawSensorRad);
          fp.targetSensorHeading = bearing;
        }
        fp.heading = bearing;
      }
    }

    function pointTowardDrop(drop) {
      if (!drop) return;
      fp.tunedDrop = drop;
      pointTowardCoord(drop.lat, drop.lon);
    }

    function enterInstrument(aimDrop, allDrops, initialLens) {
      fp.dropsRef = allDrops || [];
      var targetLens = initialLens === "horizon" ? "horizon" : "ground";
      if (fp.active) {
        setLens(targetLens);
        if (aimDrop) {
          pointTowardDrop(aimDrop);
          showDropWhisper(aimDrop, 4.2);
        }
        return;
      }

      fp.active = true;
      fp.lens = targetLens;
      document.body.classList.remove("lens-ground");
      fp.phaseStart = performance.now();
      fp.vHeading = 0;
      fp.vPitch = 0;
      fp.pitch = 0.0;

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
        deviceWin.style.left = "0px";
        deviceWin.style.top = "0px";
        deviceWin.style.borderRadius = "0px";
        deviceWin.style.transform = "none";
        if (deviceBezel) {
          deviceBezel.classList.add("is-ready");
          deviceBezel.hidden = false;
        }
        if (fp.lens === "ground") {
          document.body.classList.add("lens-ground");
          fpLayer.hidden = true;
        } else {
          fpLayer.hidden = false;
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
      bridge.stopMonitor();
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

      fp.vHeading = -dx * 0.0052;
      if (fp.motionActive && fp.lastRawSensorRad !== null) {
        fp.manualHeadingOffset = wrapAngle(fp.manualHeadingOffset + fp.vHeading);
        fp.targetSensorHeading = wrapAngle(fp.lastRawSensorRad + fp.manualHeadingOffset);
      }
      fp.heading = wrapAngle(fp.heading + fp.vHeading);
      // Dragging finger DOWN pulls sky down into view (looking UP); dragging UP pulls ground into view (looking DOWN)
      fp.vPitch = dy * 0.0038;
      fp.pitch = clamp(fp.pitch + fp.vPitch, MIN_PITCH_RAD, MAX_PITCH_RAD);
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
      if (!fp.active || document.querySelector('[role="dialog"].is-open')) return;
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
      // Keep the sweater cuffs below the bottom edge on tall phones and wide screens.
      var size = Math.min(vw * 1.04, vh * 1.10);
      var raisedY = Math.max(vh * 0.60, vh - size * 0.495);
      var startY = vh + size * 0.36;
      var reveal = 1;

      if (fp.phase === "diving") {
        fpLayer.style.opacity = "1";
        placeRecorder(size, startY, 15, -4, 0);
        if (elapsed >= 0.48) {
          fp.phase = "wrist";
          fp.phaseStart = now;
          document.body.classList.add("is-fp");
          document.body.classList.remove("is-diving");
        }
      } else if (fp.phase === "wrist") {
        var lift = easeOutQuart(clamp(elapsed / 0.88, 0, 1));
        var settle = easeInOutCubic(clamp((elapsed - 0.58) / 0.87, 0, 1));
        reveal = 0;
        placeRecorder(size * (1 + 0.035 * settle), lerp(startY, raisedY, lift),
          lerp(15, 4, lift), lerp(-4, 0.8, lift) - 1.2 * settle, 0);
        if (elapsed >= 1.45) {
          fp.phase = "zooming";
          fp.phaseStart = now;
        }
      } else if (fp.phase === "zooming") {
        var zt = easeInOutCubic(clamp(elapsed / 1.02, 0, 1));
        var fullSize = Math.max(vw / DISPLAY.width, vh / DISPLAY.height) * 1.04;
        var startSize = size * 1.035;
        var currentSize = startSize * Math.pow(fullSize / startSize, zt);
        reveal = clamp(zt * 5, 0, 1);
        placeRecorder(currentSize, lerp(raisedY, vh * 0.5, zt), 4 * (1 - zt), -0.4 * (1 - zt), zt);

        if (zt >= 1) {
          bridge.stopMonitor();
          fp.phase = "locked";
          fp.lockedAt = now;
          fpLayer.style.opacity = "";
          fpLayer.classList.add("is-locked");
          if (deviceBezel) deviceBezel.classList.add("is-ready");
          deviceWin.style.left = "0px";
          deviceWin.style.top = "0px";
          deviceWin.style.width = vw + "px";
          deviceWin.style.height = vh + "px";
          deviceWin.style.borderRadius = "0px";
          deviceWin.style.transform = "none";
          syncCanvases(vw, vh);

          if (fp.lens === "ground") {
            setLens("ground");
          } else {
            fpLayer.hidden = false;
          }

          if (bridge.onInstrumentLocked) bridge.onInstrumentLocked();
        }
      } else if (fp.phase === "locked") {
        var turnKey = (fp.keys.arrowright || fp.keys.d ? 1 : 0) - (fp.keys.arrowleft || fp.keys.a ? 1 : 0);
        if (turnKey) {
          fp.viewTurnActive = false;
          fp.awaitingMotionRecapture = false;
          var turnStep = turnKey * 1.65 * dt;
          if (fp.motionActive && fp.lastRawSensorRad !== null) {
            fp.manualHeadingOffset = wrapAngle(fp.manualHeadingOffset + turnStep);
            fp.targetSensorHeading = wrapAngle(fp.lastRawSensorRad + fp.manualHeadingOffset);
          }
          fp.heading = wrapAngle(fp.heading + turnStep);
        } else if (fp.viewTurnActive && dragId === null) {
          fp.viewTurnElapsed += dt;
          var vt = clamp(fp.viewTurnElapsed / Math.max(0.15, fp.viewTurnDuration), 0, 1);
          // Smooth cubic ease-out onto friend bearing
          var ve = 1 - Math.pow(1 - vt, 3);
          var turnDelta = wrapAngle(fp.viewTurnTarget - fp.viewTurnStart);
          fp.heading = wrapAngle(fp.viewTurnStart + turnDelta * ve);
          if (fp.motionActive && fp.lastRawSensorRad !== null) {
            fp.manualHeadingOffset = wrapAngle(fp.heading - fp.lastRawSensorRad);
            fp.targetSensorHeading = fp.heading;
          }
          if (vt >= 1) {
            fp.viewTurnActive = false;
            fp.heading = wrapAngle(fp.viewTurnTarget);
            if (fp.motionActive) {
              fp.awaitingMotionRecapture = true;
              fp.recaptureAnchorSensorRad = fp.lastRawSensorRad;
            }
          }
        } else if (fp.motionActive && fp.hasSensorSample && dragId === null) {
          if (fp.recapturingMotion) {
            fp.manualHeadingOffset = wrapAngle(fp.manualHeadingOffset * Math.exp(-4.2 * dt));
            if (Math.abs(fp.manualHeadingOffset) < 0.015) {
              fp.manualHeadingOffset = 0;
              fp.recapturingMotion = false;
            }
            if (fp.lastRawSensorRad !== null) {
              fp.targetSensorHeading = wrapAngle(fp.lastRawSensorRad + fp.manualHeadingOffset);
            }
          }
          // Frame-rate-independent adaptive damping for butter-smooth 60/120Hz phone motion
          var hErr = wrapAngle(fp.targetSensorHeading - fp.heading);
          var pErr = fp.targetSensorPitch - fp.pitch;
          var hRate = Math.abs(hErr) > 0.14 ? 15.0 : 9.2;
          var pRate = Math.abs(pErr) > 0.12 ? 14.0 : 8.6;
          fp.heading = wrapAngle(fp.heading + hErr * (1 - Math.exp(-hRate * dt)));
          fp.pitch = clamp(fp.pitch + pErr * (1 - Math.exp(-pRate * dt)), MIN_PITCH_RAD, MAX_PITCH_RAD);
          fp.vHeading *= 0.80;
          fp.vPitch *= 0.80;
        } else if (dragId === null) {
          var dampH = Math.exp(-7.5 * dt);
          var dampP = Math.exp(-8.5 * dt);
          fp.heading = wrapAngle(fp.heading + fp.vHeading);
          fp.vHeading *= dampH;
          fp.pitch = clamp(fp.pitch + fp.vPitch, MIN_PITCH_RAD, MAX_PITCH_RAD);
          fp.vPitch *= dampP;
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
      var gpsAcquiringNow = bridge.isGpsAcquiring ? Boolean(bridge.isGpsAcquiring()) : false;
      if (gpsAcquiringNow) {
        if (proximityStrip) proximityStrip.classList.remove("is-inside");
        targetNameEl.textContent = "LOCATING GPS";
        targetDistEl.textContent = "LOCKING";
        targetWarmthEl.textContent = "Finding your exact spot · holding steady until GPS locks";
      } else if (metrics.guide) {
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

      var playVis = bridge.getLivePlayVisuals ? bridge.getLivePlayVisuals() : null;
      var playEnergy = playVis ? Math.max(playVis.energy || 0, (playVis.tapeEnergy || 0) * 0.85) : 0;
      var welcomeBloom = playVis ? (playVis.welcomeBloom || 0) : 0;
      var atmoVal = playVis && typeof playVis.atmo === "number" ? playVis.atmo : 0;
      var dreamMixVal = playVis && typeof playVis.dreamMix === "number" ? playVis.dreamMix : 0.82;

      var winW = Math.max(1, deviceCanvas.width / fp.dpr);
      var winH = Math.max(1, deviceCanvas.height / fp.dpr);
      var bobRad = Math.sin(fp.walkCycle) * 0.008;
      var activePitch = clamp(fp.pitch + bobRad, MIN_PITCH_RAD, MAX_PITCH_RAD);
      var horizonNorm = 0.5 + Math.tan(activePitch) / (2 * 0.64);

      if (glRenderer) {
        glRenderer.render({
          w: winW,
          h: winH,
          earthSurface: earthSurface,
          video: arVideo,
          time: tSec,
          heading: fp.heading,
          pitch: activePitch,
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

      if (fp.phase !== "locked") {
        drawRecorderTrace(devCtx, winW, winH, fp.dpr, 1 - reveal);
      } else {
        renderInstrumentHud(devCtx, winW, winH, fp.dpr, tSec, horizonNorm, activePitch, metrics, earthSurface, playVis);
      }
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

    // The recorder monitors the output mix. It never opens the microphone.
    function drawRecorderTrace(ctx, w, h, dpr, opacity) {
      var samples = opacity > 0.01 ? bridge.readMonitor() : null;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);
      if (samples) {
        ctx.globalAlpha = opacity;
        var fade = ctx.createLinearGradient(0, h * 0.42, 0, h);
        fade.addColorStop(0, "rgba(34, 14, 53, 0)");
        fade.addColorStop(1, "rgba(27, 10, 49, .88)");
        ctx.fillStyle = fade;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "#ffe2a3";
        ctx.lineWidth = Math.max(1.25, h / 100);
        ctx.lineJoin = "round";
        ctx.shadowBlur = 5;
        ctx.shadowColor = "#ff9272";
        ctx.beginPath();
        for (var i = 0; i < samples.length; i += 2) {
          var t = i / (samples.length - 2);
          var value = clamp(samples[i] * 4, -1, 1) * Math.sin(t * Math.PI);
          ctx.lineTo(w * (0.085 + t * 0.83), h * (0.73 - value * 0.17));
        }
        ctx.stroke();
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

      ctx.fillStyle = "rgba(31, 18, 44, " + (0.92 * alpha).toFixed(3) + ")";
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
    // 2D Vector HUD, Welcome Threshold Spores, Tape Loop Lights & Modulator
    // -------------------------------------------------------------------------
    function projectFirstPerson(relAngle, distM, upM, w, h, activePitch) {
      var tanHalfV = 0.64;
      var focalY = h / (2 * tanHalfV);
      var pX = Math.sin(relAngle) * distM;
      var pZ = Math.cos(relAngle) * distM;
      var pY = upM - 1.65;
      var cp = Math.cos(activePitch);
      var sp = Math.sin(activePitch);
      var camY = pY * cp - pZ * sp;
      var camZ = pZ * cp + pY * sp;
      if (camZ <= 0.35) return null;
      return {
        sx: w * 0.5 + (pX / camZ) * focalY,
        sy: h * 0.5 - (camY / camZ) * focalY,
        camZ: camZ
      };
    }

    function renderInstrumentHud(ctx, w, h, dpr, tSec, horizonNorm, activePitch, metrics, earthSurface, playVis) {
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, w, h);

      var horizonY = h * horizonNorm;
      var isCompact = w < 300 || h < 250;
      var playDeckOpen = Boolean(playVis && playVis.deckOpen);
      var welcomeOpen = Boolean(playVis && playVis.welcomeVisible);
      var bottomClearPx = playDeckOpen ? 426 : (w > 820 ? 183 : 164);
      lastProjectedDrops = [];
      lastProjectedLoops = [];

      // Subtle slanting silver rain streaks across the sky when Rain Take is active in World view
      if (!isCompact && playVis && playVis.atmoMode === "rain" && fp.mode === "ar") {
        drawHorizonRainStreaks(ctx, w, h, tSec);
      }

      // Lights rise on entering a sound area.
      if (!isCompact && playVis && playVis.welcomeBloom > 0.02) {
        drawWelcomeThresholdSpores(ctx, w, h, tSec, playVis.welcomeBloom, playVis.welcomeHue);
      }

      // Live-play cymatic standing waves pulsing into the 3D Horizon world
      if (!isCompact && playVis && playVis.ripples && playVis.ripples.length) {
        drawLivePlayHorizonWaves(ctx, w, h, horizonY, playVis.ripples, tSec);
      }

      // Show the lights marking nearby tape loops.
      if (!isCompact && playVis && playVis.ghostLoops && playVis.ghostLoops.length) {
        drawHorizonGhostLoops(ctx, w, h, activePitch, tSec, playVis.ghostLoops, bottomClearPx, !welcomeOpen);
      }

      // Co-present friends standing beside you (5-10 ft) with luminous arrival flash in Horizon / AR view!
      if (!isCompact && bridge.getVisibleFriends) {
        var visFriends = bridge.getVisibleFriends();
        if (visFriends && visFriends.length) {
          drawHorizonFriends(ctx, w, h, activePitch, tSec, visFriends, bottomClearPx);
        }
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
          var colH = clamp(12.5 + d.distM * 0.14, 12.0, 28.0);
          var pBase = projectFirstPerson(d.relAngle, d.distM, 0.2, w, h, activePitch);
          var pTop = projectFirstPerson(d.relAngle, d.distM, colH * 0.62, w, h, activePitch);
          var pMid = projectFirstPerson(d.relAngle, d.distM, colH * 0.30, w, h, activePitch);
          var anchor = pMid || pBase || pTop;
          if (!anchor) continue;
          var sx = anchor.sx;
          var groundY = pBase ? pBase.sy : anchor.sy + 60;
          var topY = pTop ? pTop.sy : anchor.sy - 60;
          if (sx >= -80 && sx <= w + 80 && Math.max(groundY, topY) > -40 && Math.min(groundY, topY) < h + 60) {
            var clampedGround = clamp(groundY, 56, h - bottomClearPx + 24);
            var clampedTop = clamp(topY, 64, Math.max(76, clampedGround - 24));
            lastProjectedDrops.push({ ref: d.ref, inFront: true, sx: sx, groundY: clampedGround, topY: clampedTop });
            if (!isCompact && fp.phase === "locked" && (!playDeckOpen || clampedGround < h - bottomClearPx)) {
              drawBeaconReticleAndCallout(ctx, w, h, sx, clampedGround, clampedTop, tSec, d, guide && guide.ref === d.ref, bottomClearPx, !welcomeOpen);
            }
          }
        }

        if (!isCompact && !welcomeOpen && !playDeckOpen && guide && guide.distM <= 220 && Math.abs(guide.relAngle) > 0.44 && guide.distM > (guide.ref.innerM || 14)) {
          drawOffAxisDiviningArc(ctx, w, h, clamp(horizonY, h * 0.28, h * 0.48), guide);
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
            : h - bottomClearPx - astrolabeR - 8;
          drawCymaticAstrolabe(ctx, w * 0.5, astrolabeY, astrolabeR, drops, guide, earthSurface, isDevice, isCompact);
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

    function drawHorizonGhostLoops(ctx, w, h, activePitch, tSec, ghostLoops, bottomClearPx, showLabels) {
      for (var i = 0; i < ghostLoops.length; i++) {
        var glp = ghostLoops[i];
        if (glp.distM > 140) continue;
        var rel = wrapAngle(glp.bearing - fp.heading);
        var pt = projectFirstPerson(rel, Math.max(2.0, glp.distM), 2.1, w, h, activePitch);
        if (!pt || pt.sx < -48 || pt.sx > w + 48 || pt.sy < 54 || pt.sy > h - bottomClearPx - 24) continue;
        var sx = pt.sx;
        var cy = pt.sy;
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

    function drawHorizonFriends(ctx, w, h, activePitch, tSec, friends, bottomClearPx) {
      for (var i = 0; i < friends.length; i++) {
        var f = friends[i];
        var rel = wrapAngle(f.bearing - fp.heading);
        var distM = Math.max(1.6, f.distM || 2.3);
        var ptFoot = projectFirstPerson(rel, distM, 0.2, w, h, activePitch);
        var ptCore = projectFirstPerson(rel, distM, 1.55, w, h, activePitch);
        if (!ptCore || ptCore.sx < -60 || ptCore.sx > w + 60) continue;

        var sx = ptCore.sx;
        var sy = clamp(ptCore.sy, 86, h - bottomClearPx - 58);
        var footY = ptFoot ? clamp(ptFoot.sy, sy + 20, h - bottomClearPx + 14) : sy + 52;
        var flash = f.arrivalFlash || 0;
        var baseR = clamp(32 / Math.pow(distM, 0.42), 11, 26);

        ctx.save();
        ctx.globalCompositeOperation = "lighter";

        // Arrival flash luminous shockwave & vertical light flare
        if (flash > 0.02) {
          var burstR = baseR * (1.2 + (1 - flash) * 5.2);
          var fGrad = ctx.createRadialGradient(sx, sy, 2, sx, sy, burstR);
          fGrad.addColorStop(0, "rgba(255, 250, 232, " + (flash * 0.92).toFixed(3) + ")");
          fGrad.addColorStop(0.35, "rgba(235, 182, 91, " + (flash * 0.62).toFixed(3) + ")");
          fGrad.addColorStop(0.7, "rgba(100, 203, 176, " + (flash * 0.34).toFixed(3) + ")");
          fGrad.addColorStop(1, "rgba(100, 203, 176, 0)");
          ctx.fillStyle = fGrad;
          ctx.beginPath();
          ctx.arc(sx, sy, burstR, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = "rgba(255, 244, 210, " + (flash * 0.85).toFixed(3) + ")";
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(sx, sy, burstR * 0.72, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Delicate rising harmonic filament connecting ground to twin-ring spirit
        var pillar = ctx.createLinearGradient(sx, footY, sx, sy - baseR * 2.2);
        pillar.addColorStop(0, "rgba(100, 203, 176, 0.14)");
        pillar.addColorStop(0.5, "rgba(235, 182, 91, 0.56)");
        pillar.addColorStop(1, "rgba(255, 244, 214, 0)");
        ctx.strokeStyle = pillar;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(sx, footY);
        ctx.lineTo(sx, sy - baseR * 2.1);
        ctx.stroke();

        // Twin interlocking vesica rings (unique artsy co-presence aura)
        var drift = Math.sin(tSec * 2.1 + i) * 3.5;
        ctx.strokeStyle = "rgba(136, 232, 208, 0.86)";
        ctx.lineWidth = 1.45;
        ctx.beginPath();
        ctx.ellipse(sx - baseR * 0.24, sy + drift, baseR * 0.74, baseR * 0.42, 0.35 + Math.sin(tSec * 0.9) * 0.18, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = "rgba(246, 198, 114, 0.88)";
        ctx.lineWidth = 1.45;
        ctx.beginPath();
        ctx.ellipse(sx + baseR * 0.24, sy - drift * 0.7, baseR * 0.74, baseR * 0.42, -0.35 - Math.sin(tSec * 0.9) * 0.18, 0, Math.PI * 2);
        ctx.stroke();

        // Glowing central vesica diamond core
        ctx.fillStyle = "rgba(255, 248, 228, 0.96)";
        ctx.beginPath();
        ctx.moveTo(sx, sy - 6.5);
        ctx.lineTo(sx + 5.2, sy);
        ctx.lineTo(sx, sy + 6.5);
        ctx.lineTo(sx - 5.2, sy);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        var ft = Math.max(1, Math.round(distM * 3.28084));
        var tag = "\u2726 " + (f.name || "FRIEND").toUpperCase() + " · " + ft + " FT";
        drawHudPillLabel(ctx, tag, clamp(sx, 62, w - 62), clamp(sy - baseR - 14, 96, h - bottomClearPx - 70), {
          font: "500 9.4px 'DM Mono', monospace",
          pillH: 18,
          padX: 8,
          color: "#fff3d1",
          border: "rgba(235, 182, 91, 0.78)"
        });
      }
    }

    function drawLivePlayHorizonWaves(ctx, w, h, horizonY, ripples, tSec) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      var baseY = clamp(horizonY + 84, h * 0.36, h * 0.62);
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
        var retR = lerp(30, 24, alignLock) + Math.sin(tSec * 2.6) * 1.5;
        ctx.shadowColor = "#331833d9";
        ctx.shadowBlur = 5;
        ctx.shadowOffsetY = 2;
        bridge.paintCutout(ctx, "swallow", sx, heartY, 37);
        ctx.shadowBlur = ctx.shadowOffsetY = 0;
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
        var labelY = clamp(Math.max(topY - 12, heartY - 57), minY, maxY);
        var fontSpec = (isGuide ? "500 11px" : "400 10px") + " 'DM Mono', monospace";
        ctx.save();
        ctx.font = fontSpec;
        var labelText = d.ref.label.toUpperCase() + " · " + ft + " FT";
        var halfW = ctx.measureText(labelText).width * 0.5 + 18;
        ctx.restore();
        var textX = halfW * 2 >= w ? w * 0.5 : clamp(sx, halfW, w - halfW);
        var pillAlpha = isGuide ? edgeFade : distAlpha * 0.85 * edgeFade;
        drawHudPillLabel(ctx, labelText, textX, labelY, {
          font: fontSpec,
          pillH: 21,
          padX: 9,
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

    function drawCymaticAstrolabe(ctx, cx, cy, r, drops, guide, earthSurface, isDevice, isCompact) {
      var maxRangeM = 215;
      function radarNorm(meters) {
        return Math.pow(clamp(meters / maxRangeM, 0, 1), 0.60) * 0.81;
      }
      ctx.save();
      ctx.save();
      ctx.shadowColor = "#12082499";
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;
      var painted = bridge.paintCutout(ctx, "dial", cx, cy, r * 2.12);
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r * .85, 0, Math.PI * 2);
      if (!painted) {
        ctx.fillStyle = "#221a36";
        ctx.strokeStyle = "#ffc580";
        ctx.fill();
        ctx.stroke();
      }
      ctx.clip();
      if (!isDevice && earthSurface && earthSurface.canvas) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-fp.heading);
        ctx.globalAlpha = 0.15;
        ctx.drawImage(earthSurface.canvas, -r * 1.15, -r * 1.15, r * 2.3, r * 2.3);
        ctx.restore();
      }

      // Etched distance rings keep the miniature compass legible at night.
      ctx.strokeStyle = "rgba(255,224,181,.32)";
      ctx.lineWidth = 0.8;
      for (var ring = 1; ring <= 3; ring++) {
        ctx.beginPath();
        ctx.arc(cx, cy, r * ring / 4, 0, Math.PI * 2);
        ctx.stroke();
      }
      var fovHalf = (34 * Math.PI) / 180;
      ctx.fillStyle = "rgba(235, 182, 91, 0.14)";
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r * 0.98, -Math.PI * 0.5 - fovHalf, -Math.PI * 0.5 + fovHalf);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // North moves with the map while the viewing wedge stays ahead.
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-fp.heading);
      ctx.fillStyle = "#fff1bf";
      ctx.beginPath();
      ctx.moveTo(0, -r * .95);
      ctx.lineTo(3.6, -r * .72);
      ctx.lineTo(0, -r * .76);
      ctx.lineTo(-3.6, -r * .72);
      ctx.fill();
      ctx.restore();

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
        var selected = guide && guide.ref === d.ref;
        ctx.arc(bx, by, selected ? 4 : 2.9, 0, Math.PI * 2);
        ctx.fill();
        if (selected) {
          ctx.strokeStyle = "#ffe5ac";
          ctx.lineWidth = 1;
          ctx.stroke();
        }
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
      getPitch: function () { return fp.pitch; },
      setHeading: function (rad) {
        var wrapped = wrapAngle(rad);
        fp.viewTurnActive = false;
        fp.awaitingMotionRecapture = false;
        if (fp.motionActive && fp.lastRawSensorRad !== null) {
          fp.manualHeadingOffset = wrapAngle(wrapped - fp.lastRawSensorRad);
          fp.targetSensorHeading = wrapped;
        }
        fp.heading = wrapped;
      },
      lookTowardBearing: function (targetRad, durationSec) {
        fp.viewTurnStart = fp.heading;
        fp.viewTurnTarget = wrapAngle(targetRad);
        fp.viewTurnElapsed = 0;
        fp.viewTurnDuration = durationSec || 0.62;
        fp.viewTurnActive = true;
        fp.awaitingMotionRecapture = false;
        fp.recapturingMotion = false;
        fp.recaptureAnchorSensorRad = fp.lastRawSensorRad;
        fp.vHeading = 0;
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
