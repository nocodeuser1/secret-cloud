/* ==========================================================================
   The Secret Cloud — Musician's Real-World Field Instrument & Park Discovery
   (experience/experience.js)
   Features:
     - Traveler Park-Discovery Notification (#park-arrival-banner): senses
       nearby park soundscapes via live GPS (or traveler preview) so people
       visiting any park see "Soundscape Nearby · Tap here to enter"
     - Welcoming Area-Entry Ceremony (#area-welcome-card + rising bioluminescent
       spores + 2.8s gradual perceptual dB volume & lowpass warmth swell)
     - Human Musical Activities in Real Ground:
         1. 3-Petal Harmonic Triad Gathering -> assemble the stems with your
            feet into The Perfect Spot to unveil the hidden Quiet Stone
         2. Live-Play D Maj9 Ethereal Granular Ribbon + 6-second GPS-Anchored
            Tape loop recording ("Weave") and spatial playback
     - Native Mobile GPS + Motion ON by default (AR Cam optional); Desktop
       Arrow keys / WASD + Mouse + Keys 1-7 default
   ========================================================================== */
(function () {
  "use strict";

  var TILE_SIZE = 256;
  var STORAGE_KEY = "secret_cloud_field_v4";
  var LISTENING_REACH_M = 36;
  var GHOST_LOOP_RADIUS_M = 32;
  var GHOST_LOOP_LEN_SEC = 7.5;
  var GUTHRIE_LAT = 35.86898;
  var GUTHRIE_LON = -97.42686;
  var TILE_URL = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

  var PITCH_SEMITONES = [-12, -7, -5, 0, 2, 4, 7, 9, 12];

  // D Major 9 / Lydian Mistake-Free Harmonic Ribbon Plates
  var RIBBON_DEGREES = [
    { note: "D",        sub: "I",  freq: 146.83, hue: [151, 149, 247] },
    { note: "E",        sub: "9",  freq: 164.81, hue: [188, 146, 238] },
    { note: "F\u266F",  sub: "3",  freq: 185.00, hue: [231, 148, 207]  },
    { note: "A",        sub: "5",  freq: 220.00, hue: [255, 158, 149] },
    { note: "B",        sub: "6",  freq: 246.94, hue: [255, 197, 130] },
    { note: "C\u266F",  sub: "7",  freq: 277.18, hue: [248, 165, 180]  },
    { note: "D'",       sub: "8",  freq: 293.66, hue: [186, 164, 255] }
  ];

  var isMobile = Boolean(
    (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) ||
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "")
  );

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

  function cardinalFromRad(rad) {
    var deg = (((rad * 180) / Math.PI) % 360 + 360) % 360;
    var dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    return dirs[Math.round(deg / 45) % 8];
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

  function bearingRad(lat1, lon1, lat2, lon2) {
    var dN = (lat2 - lat1) * 111320;
    var dE = (lon2 - lon1) * 111320 * Math.cos(((lat1 + lat2) * 0.5 * Math.PI) / 180);
    return Math.atan2(dE, dN);
  }

  function offsetLatLon(lat, lon, eastM, northM) {
    var cosLat = Math.cos((lat * Math.PI) / 180);
    return {
      lat: lat + northM / 111320,
      lon: lon + eastM / (111320 * Math.max(0.15, cosLat))
    };
  }

  // ---------------------------------------------------------------------------
  // 0B. IndexedDB Custom Audio Blob Store & Compact Shareable URL Codec
  // ---------------------------------------------------------------------------
  var audioBlobStore = (function () {
    var DB_NAME = "secret_cloud_audio_blobs_v1";
    var STORE_NAME = "blobs";

    function openDb(cb) {
      if (typeof indexedDB === "undefined") {
        cb(null);
        return;
      }
      try {
        var req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = function () {
          var db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: "id" });
          }
        };
        req.onsuccess = function () { cb(req.result); };
        req.onerror = function () { cb(null); };
      } catch (_) {
        cb(null);
      }
    }

    return {
      save: function (dropId, blob) {
        if (!dropId || !blob) return;
        openDb(function (db) {
          if (!db) return;
          try {
            var tx = db.transaction(STORE_NAME, "readwrite");
            tx.objectStore(STORE_NAME).put({ id: String(dropId), blob: blob, savedAt: Date.now() });
          } catch (_) {}
        });
      },
      remove: function (dropId) {
        if (!dropId) return;
        openDb(function (db) {
          if (!db) return;
          try {
            var tx = db.transaction(STORE_NAME, "readwrite");
            tx.objectStore(STORE_NAME).delete(String(dropId));
          } catch (_) {}
        });
      },
      loadAll: function (onRecord) {
        openDb(function (db) {
          if (!db) return;
          try {
            var tx = db.transaction(STORE_NAME, "readonly");
            var req = tx.objectStore(STORE_NAME).getAll();
            req.onsuccess = function () {
              var list = req.result || [];
              for (var i = 0; i < list.length; i++) {
                if (list[i] && list[i].id && list[i].blob) {
                  onRecord(list[i].id, list[i].blob);
                }
              }
            };
          } catch (_) {}
        });
      }
    };
  })();

  function copyTextToClipboard(text, onDone) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(text).then(function () {
        if (onDone) onDone(true);
      }).catch(function () {
        fallbackCopyText(text, onDone);
      });
      return;
    }
    fallbackCopyText(text, onDone);
  }

  function fallbackCopyText(text, onDone) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "readonly");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      if (onDone) onDone(Boolean(ok));
    } catch (_) {
      if (onDone) onDone(false);
    }
  }

  function encodeBase64UrlUtf8(str) {
    try {
      var bytes = new TextEncoder().encode(str);
      var bin = "";
      for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    } catch (_) {
      return "";
    }
  }

  function decodeBase64UrlUtf8(b64) {
    try {
      var norm = String(b64 || "").replace(/-/g, "+").replace(/_/g, "/");
      while (norm.length % 4) norm += "=";
      var bin = atob(norm);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return new TextDecoder().decode(bytes);
    } catch (_) {
      return "";
    }
  }

  function encodeCloudSharePayload(reg) {
    if (!reg) return "";
    var oLat = Number((reg.originLat || GUTHRIE_LAT).toFixed(5));
    var oLon = Number((reg.originLon || GUTHRIE_LON).toFixed(5));
    var cosLat = Math.max(0.15, Math.cos((oLat * Math.PI) / 180));
    var compactDrops = (reg.drops || []).slice(0, 12).map(function (d) {
      var eastM = Math.round((d.lon - oLon) * 111320 * cosLat);
      var northM = Math.round((d.lat - oLat) * 111320);
      var p = d.params || { granular: 48, warmth: 72, pitchIdx: 3 };
      var firstNote = (d.stones && d.stones[0] && d.stones[0].text) ? d.stones[0].text : (d.line || "");
      return [
        String(d.title || d.label || "Drop").slice(0, 32),
        String(d.label || d.title || "Drop").slice(0, 22),
        String(firstNote).slice(0, 96),
        d.kind || "stem",
        d.stem === "recorded" ? "pad" : (d.stem || "pad"),
        eastM,
        northM,
        Math.round(d.outerM || 44),
        Math.round(d.innerM || 12),
        Math.round(p.granular === undefined ? 48 : p.granular),
        Math.round(p.warmth === undefined ? 72 : p.warmth),
        Math.round(p.pitchIdx === undefined ? 3 : p.pitchIdx)
      ];
    });
    return encodeBase64UrlUtf8(JSON.stringify({
      v: 1,
      id: String(reg.id || ("shared-" + Date.now())).slice(0, 28),
      n: String(reg.name || "Shared Park Cloud").slice(0, 36),
      s: String(reg.shortName || (reg.name || "Shared Park").split(" · ")[0]).slice(0, 20),
      sub: String(reg.subtitle || "Shared Listening Cloud").slice(0, 36),
      o: [oLat, oLon],
      d: compactDrops
    }));
  }

  function decodeCloudSharePayload(encoded) {
    var jsonStr = decodeBase64UrlUtf8(encoded);
    if (!jsonStr) return null;
    try {
      var obj = JSON.parse(jsonStr);
      if (!obj || !Array.isArray(obj.o) || obj.o.length < 2 || !Array.isArray(obj.d) || !obj.d.length) {
        return null;
      }
      var oLat = clamp(Number(obj.o[0]) || GUTHRIE_LAT, -85, 85);
      var oLon = clamp(Number(obj.o[1]) || GUTHRIE_LON, -180, 180);
      var regId = String(obj.id || "shared-cloud");
      var drops = obj.d.map(function (row, idx) {
        var pt = offsetLatLon(oLat, oLon, Number(row[5]) || 0, Number(row[6]) || 0);
        var kind = row[3] || "stem";
        var hue = kind === "easter-egg"
          ? [232, 126, 88]
          : kind === "show"
            ? [226, 88, 62]
            : (row[4] === "violin" ? [242, 192, 102] : [100, 203, 176]);
        var line = String(row[2] || "Step inside the ring as the sound opens.");
        return {
          id: regId + "-sd-" + idx,
          eyebrow: (idx + 1) + " · SHARED FREQUENCY",
          title: String(row[0] || "Shared Stem"),
          label: String(row[1] || row[0] || "Shared Stem"),
          line: line,
          kind: kind,
          stem: row[4] || "pad",
          noteIdx: idx + 1,
          lat: pt.lat,
          lon: pt.lon,
          outerM: clamp(Number(row[7]) || 44, 10, 95),
          innerM: clamp(Number(row[8]) || 12, 4, 42),
          hue: hue,
          params: {
            granular: clamp(Number(row[9]) || 48, 0, 100),
            warmth: clamp(Number(row[10]) || 72, 0, 100),
            pitchIdx: clamp(Number(row[11]) || 3, 0, 8)
          },
          stones: [{ text: line, author: "Shared Cloud", when: "Field Link" }]
        };
      });
      return {
        id: regId,
        name: String(obj.n || "Shared Park Cloud"),
        shortName: String(obj.s || "Shared Park"),
        subtitle: String(obj.sub || "Shared Listening Cloud"),
        originLat: oLat,
        originLon: oLon,
        ghostLoops: [makeSeededGhostLoop(oLat, oLon, "Kellen")],
        drops: drops
      };
    } catch (_) {
      return null;
    }
  }

  // ---------------------------------------------------------------------------
  // 1. Park Soundscape Regions & Pre-Seeded Tape Loops
  // ---------------------------------------------------------------------------
  function makeSeededGhostLoop(lat, lon, author) {
    var spot = offsetLatLon(lat, lon, -9, -22);
    return {
      id: "seed-loop-" + Math.round(Math.abs(lat * 1000)),
      author: author || "Kellen",
      lat: spot.lat,
      lon: spot.lon,
      notes: [
        { offsetSec: 0.2, degreeIdx: 0, yNorm: 0.62, preset: "spores" },
        { offsetSec: 1.6, degreeIdx: 2, yNorm: 0.72, preset: "spores" },
        { offsetSec: 3.1, degreeIdx: 3, yNorm: 0.78, preset: "glass"  },
        { offsetSec: 4.5, degreeIdx: 5, yNorm: 0.68, preset: "spores" }
      ]
    };
  }

  function buildGuthrieRegion() {
    var oLat = GUTHRIE_LAT;
    var oLon = GUTHRIE_LON;
    var p0 = offsetLatLon(oLat, oLon, 8, 12);
    var p1 = offsetLatLon(oLat, oLon, -22, -18);
    var p2 = offsetLatLon(oLat, oLon, 18, -32);
    var p3 = offsetLatLon(oLat, oLon, -4, -44);
    var p4 = offsetLatLon(oLat, oLon, 28, -76);
    var p5 = offsetLatLon(oLat, oLon, -46, 22);

    return {
      id: "guthrie",
      name: "Guthrie · Mineral Wells",
      shortName: "Mineral Wells",
      subtitle: "Monthly Park Drop · Oct Dusk",
      originLat: oLat,
      originLon: oLon,
      ghostLoops: [makeSeededGhostLoop(oLat, oLon, "Kellen")],
      drops: [
        {
          id: "g-post",
          numeral: "I",
          eyebrow: "I · TRAILHEAD SIGN",
          title: "Timber Post Sign",
          label: "Trailhead Post",
          line: "A small printed card zip-tied to the post. Dry leaves and a faint harmonic bell welcoming you off the gravel.",
          kind: "loop",
          stem: "breeze",
          lat: p0.lat,
          lon: p0.lon,
          outerM: 38,
          innerM: 10,
          hue: [235, 182, 91],
          params: { granular: 34, warmth: 62, pitchIdx: 3 },
          stones: [
            { text: "Followed the short link on the post. Put one earbud in and stepped into the trees.", author: "Kellen", when: "Oct 19" }
          ]
        },
        {
          id: "g-creek",
          numeral: "II",
          eyebrow: "II · SOUNDSCAPE STEM",
          title: "Cottonwood Creek Pad",
          label: "Creek Pad",
          line: "Walk toward the water as the low Dmaj9 granular pad swells gradually around you.",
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
          title: "Hackberry Canopy Choir",
          label: "Canopy Voice",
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
            { text: "Someone else walked through the trees listening at the exact same moment.", author: "Listener", when: "Saturday" }
          ]
        },
        {
          id: "g-violin",
          numeral: "IV",
          eyebrow: "IV · THE PERFECT SPOT STEM",
          title: "Outcrop Bowed String",
          label: "Outcrop String",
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
          eyebrow: "V · QUIET STONE · TIGHT RADIUS",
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
            { text: "Stood by the warm stone for five minutes playing soft ninths into the wind.", author: "Listener", when: "Sunday" }
          ]
        },
        {
          id: "g-show",
          numeral: "VI",
          eyebrow: "VI · SECRET SHOW INVITE RING",
          title: "Blanket Set in the Woods",
          label: "Dusk Show Ring",
          line: "One iPad, granular guitar, and a blanket under the oaks. Stand inside this radius to unlock the live tape.",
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
            { text: "Followed the plain black QR card from the coffee shop board. Unforgettable dusk set.", author: "Listener", when: "Last Month" }
          ]
        }
      ]
    };
  }

  function buildAroundCenterRegion(id, name, subtitle, cLat, cLon, shortName) {
    var d0 = offsetLatLon(cLat, cLon, 18, 21);
    var d1 = offsetLatLon(cLat, cLon, -23, 18);
    var d2 = offsetLatLon(cLat, cLon, -5, 34);
    var d3 = offsetLatLon(cLat, cLon, 24, -18);
    var d4 = offsetLatLon(cLat, cLon, -26, -23);

    return {
      id: id,
      name: name,
      shortName: shortName || name.split(" · ")[0],
      subtitle: subtitle,
      originLat: cLat,
      originLon: cLon,
      ghostLoops: [makeSeededGhostLoop(cLat, cLon, "Israel")],
      drops: [
        {
          id: id + "-1",
          numeral: "I",
          eyebrow: "I · SOUNDSCAPE STEM",
          title: "Low Horizon Granular Pad",
          label: "Horizon Pad",
          line: "Anchored around where you stand. Walk north-east as the Dmaj9 foundation chord swells gently in.",
          kind: "stem",
          stem: "pad",
          lat: d0.lat,
          lon: d0.lon,
          outerM: 46,
          innerM: 13,
          hue: [100, 203, 176],
          params: { granular: 48, warmth: 70, pitchIdx: 3 },
          stones: [{ text: "Foundation pad tuned to real ground.", author: "Curator", when: "Live" }]
        },
        {
          id: id + "-2",
          numeral: "II",
          eyebrow: "II · SOUNDSCAPE STEM",
          title: "Wind Choir Harmonic",
          label: "Wind Choir",
          line: "Wordless vocal overtones drifting from the west side of your real-world listening field.",
          kind: "stem",
          stem: "voice",
          lat: d1.lat,
          lon: d1.lon,
          outerM: 46,
          innerM: 13,
          hue: [130, 218, 185],
          params: { granular: 42, warmth: 66, pitchIdx: 3 },
          stones: [{ text: "Walk between Pad, Choir, and String to find the Perfect Spot.", author: "Curator", when: "Live" }]
        },
        {
          id: id + "-3",
          numeral: "III",
          eyebrow: "III · THE PERFECT SPOT STEM",
          title: "Resonant Bowed String",
          label: "Bowed String",
          line: "Completes the stereo triad ahead of you. Tap Chime In to weave your own melody into the trees.",
          kind: "stem",
          stem: "violin",
          lat: d2.lat,
          lon: d2.lon,
          outerM: 46,
          innerM: 13,
          hue: [242, 192, 102],
          params: { granular: 45, warmth: 76, pitchIdx: 3 },
          stones: [{ text: "Bowed overtones shimmering in D Lydian.", author: "Curator", when: "Live" }]
        },
        {
          id: id + "-4",
          numeral: "IV",
          eyebrow: "IV · QUIET STONE · TIGHT RADIUS",
          title: "Quiet Boundary Stone",
          label: "Quiet Stone",
          line: "Tight 65-foot radius. Step close and the wide stems hush so a quiet spoken note can breathe.",
          kind: "easter-egg",
          stem: "stone",
          lat: d3.lat,
          lon: d3.lon,
          outerM: 20,
          innerM: 6,
          hue: [232, 126, 88],
          params: { granular: 62, warmth: 84, pitchIdx: 3 },
          stones: [{ text: "Stillness found right on the path you walk.", author: "Curator", when: "Planted" }]
        },
        {
          id: id + "-5",
          numeral: "V",
          eyebrow: "V · SECRET SHOW INVITE RING",
          title: "Dusk Lantern Set Ring",
          label: "Show Ring",
          line: "Stand inside this ring during a secret show window to unlock the live set tape in Echoes.",
          kind: "show",
          stem: "custom",
          noteIdx: 4,
          lat: d4.lat,
          lon: d4.lon,
          outerM: 34,
          innerM: 10,
          hue: [226, 88, 62],
          params: { granular: 56, warmth: 72, pitchIdx: 6 },
          stones: [{ text: "Invite-only field session radius.", author: "Israel & Kellen", when: "Dusk" }]
        }
      ]
    };
  }

  // ---------------------------------------------------------------------------
  // 2. Live Slippy-Map Satellite Earth Compositor (Dirty-Checked 640x640 Cache)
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
  // 3. 3D Ground Topology Perspective Living-Earth WebGL Shader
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
    "uniform float u_atmo;",
    "uniform float u_dreamMix;",
    "uniform float u_deviceMode;",
    "uniform float u_reachM;",
    "uniform float u_perfectGlow;",
    "uniform float u_playEnergy;",
    "uniform float u_welcomeBloom;",
    "uniform vec4 u_drops[8];",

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

    "  bool isZine = u_atmo > 2.5 && u_deviceMode < 0.5;",
    "  bool isRain = u_atmo > 1.5 && u_atmo <= 2.5;",
    "  bool isDusk = u_atmo > 0.5 && u_atmo <= 1.5;",

    "  vec3 skyTop = isZine ? vec3(0.89, 0.85, 0.77) : isDusk ? vec3(0.09, 0.05, 0.06) : isRain ? vec3(0.03, 0.06, 0.08) : vec3(0.085, 0.084, 0.18);",
    "  vec3 skyHor = isZine ? vec3(0.94, 0.91, 0.84) : isDusk ? vec3(0.28, 0.16, 0.11) : isRain ? vec3(0.11, 0.18, 0.22) : vec3(0.18, 0.165, 0.31);",
    "  if (u_deviceMode > 0.5) {",
    "    skyTop = vec3(0.012, 0.022, 0.030);",
    "    skyHor = vec3(0.025, 0.065, 0.070);",
    "  }",
    "  float skyGrad = clamp(-denom * 2.4, 0.0, 1.0);",
    "  vec3 skyCol = mix(skyHor, skyTop, pow(skyGrad, 0.7));",

    "  if (!isZine && denom < 0.06) {",
    "    float az = u_yaw + atan(nx);",
    "    float aur = fbm(vec2(az * 2.2 + u_time * 0.03, denom * 6.0));",
    "    vec3 aCol = isDusk ? vec3(0.92, 0.55, 0.28) : vec3(0.26, 0.74, 0.62);",
    "    skyCol += smoothstep(0.45, 0.85, aur) * (1.0 - skyGrad) * aCol * (0.22 + u_playEnergy * 0.18 + u_welcomeBloom * 0.34);",
    "  }",

    "  if (denom <= 0.008) {",
    "    gl_FragColor = vec4(skyCol, 1.0);",
    "    return;",
    "  }",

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

    "  float walkerAura = exp(-distFromWalker * 0.065) * 0.42;",
    "  float reachBand = exp(-abs(distFromWalker - u_reachM) * 0.85) * 0.45;",

    "  vec2 flow = vec2(fbm(vec2(eastM, northM) * 0.025 + u_time * 0.03) - 0.5,",
    "                   fbm(vec2(eastM, northM) * 0.025 - u_time * 0.025 + 4.1) - 0.5);",
    "  vec2 baseUv = vec2(0.5 + eastM / u_spanM, 0.5 - northM / u_spanM);",
    "  vec2 warpUv = clamp(baseUv + (flow * 1.6 + waveSum * 0.95) * u_texStep * u_dreamMix, vec2(0.003), vec2(0.997));",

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

    "  if (u_deviceMode > 0.5) {",
    "    float iso = smoothstep(0.84, 0.99, 0.5 + 0.5 * cos(lum * 22.0 + distFromWalker * 0.25));",
    "    groundCol = vec3(0.015, 0.028, 0.036) + (contour * 0.64 + iso * 0.28) * mix(vec3(0.22, 0.68, 0.58), vec3(0.92, 0.71, 0.36), wake);",
    "  } else if (isZine) {",
    "    vec3 vellum = mix(vec3(0.84, 0.79, 0.69), vec3(0.95, 0.92, 0.85), smoothstep(0.12, 0.76, lum));",
    "    groundCol = mix(vellum, vec3(0.18, 0.44, 0.37), foliage * 0.72);",
    "    groundCol = mix(groundCol, vec3(0.70, 0.28, 0.14), contour * 0.52);",
    "    groundCol -= max(0.0, waveSum) * vec3(0.06, 0.14, 0.12) * 0.25;",
    "  } else if (isDusk) {",
    "    vec3 dBase = mix(vec3(0.055, 0.042, 0.048), vec3(0.19, 0.13, 0.11), smoothstep(0.05, 0.68, lum));",
    "    vec3 dFoliage = mix(vec3(0.14, 0.22, 0.18), vec3(0.55, 0.42, 0.24), clamp(lum + nearGrain, 0.0, 1.0));",
    "    groundCol = mix(dBase, dFoliage, foliage * 0.75);",
    "    groundCol = mix(groundCol, satBrush * vec3(1.12, 0.96, 0.82), wake * 0.46);",
    "    groundCol += contour * vec3(0.94, 0.68, 0.34) * (0.32 + 0.35 * wake);",
    "    groundCol += max(0.0, waveSum) * vec3(0.95, 0.68, 0.34) * 0.22;",
    "  } else if (isRain) {",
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
    "    vec3 twBase = mix(vec3(0.064, 0.067, 0.16), vec3(0.28, 0.26, 0.40), smoothstep(0.05, 0.66, lum) + nearGrain);",
    "    vec3 twCanopy = mix(vec3(0.07, 0.11, 0.22), vec3(0.36, 0.55, 0.59), clamp(lum * 0.9 + 0.2, 0.0, 1.0));",
    "    groundCol = mix(twBase, twCanopy, foliage * (0.64 + 0.36 * wake));",
    "    groundCol = mix(groundCol, vec3(0.66, 0.39, 0.39), sunPath * 0.42);",
    "    groundCol = mix(groundCol, satBrush * vec3(0.90, 0.88, 1.12), 0.2 + wake * 0.18);",
    "    groundCol += contour * mix(vec3(0.28, 0.29, 0.46), vec3(0.98, 0.52, 0.37), clamp(wake + sunPath * 0.4, 0.0, 1.0)) * 0.46;",
    "    groundCol += max(0.0, waveSum) * mix(vec3(0.38, 0.80, 0.68), vec3(0.92, 0.72, 0.36), 0.5) * 0.20;",
    "  }",

    "  if (u_playEnergy > 0.01 || u_welcomeBloom > 0.01) {",
    "    float burst = max(u_playEnergy, u_welcomeBloom * 0.85);",
    "    float playWave = smoothstep(0.45, 0.98, 0.5 + 0.5 * sin(distFromWalker * 0.85 - u_time * 5.6));",
    "    groundCol += mix(vec3(0.39, 0.82, 0.70), vec3(0.92, 0.71, 0.36), playWave) * playWave * exp(-distFromWalker * 0.035) * burst * 0.45;",
    "  }",

    "  groundCol += reachBand * (isZine ? vec3(0.15, 0.42, 0.35) * -0.25 : vec3(0.38, 0.82, 0.70) * 0.24);",
    "  groundCol += u_perfectGlow * exp(-distFromWalker * 0.025) * vec3(0.42, 0.88, 0.74) * 0.26;",

    "  float effMix = u_deviceMode > 0.5 ? 1.0 : u_dreamMix;",
    "  vec3 dreamy = mix(skyCol, mix(satRaw, groundCol, effMix), clamp(horizonFog, 0.0, 1.0));",
    "  dreamy += (hash(floor(gl_FragCoord.xy)) - 0.5) * 0.052 * effMix;",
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
        console.warn("Ground shader error:", gl.getShaderInfoLog(sh));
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
      deviceMode: gl.getUniformLocation(prog, "u_deviceMode"),
      reachM: gl.getUniformLocation(prog, "u_reachM"),
      perfectGlow: gl.getUniformLocation(prog, "u_perfectGlow"),
      playEnergy: gl.getUniformLocation(prog, "u_playEnergy"),
      welcomeBloom: gl.getUniformLocation(prog, "u_welcomeBloom"),
      drops: gl.getUniformLocation(prog, "u_drops[0]")
    };

    var dropData = new Float32Array(32);
    var lastSeq = -1;

    function resize(vw, vh, dpr) {
      var scaleRatio = Math.min(dpr, 1.65);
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
      gl.uniform1f(locs.deviceMode, u.deviceMode || 0);
      gl.uniform1f(locs.reachM, LISTENING_REACH_M);
      gl.uniform1f(locs.perfectGlow, u.perfectGlow);
      gl.uniform1f(locs.playEnergy, u.playEnergy || 0);
      gl.uniform1f(locs.welcomeBloom, u.welcomeBloom || 0);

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
  // 4. Gradual-Swell Spatial Audio + Granular Pad + Spatial Tape Loop Playback
  // ---------------------------------------------------------------------------
  function createSoundscape() {
    var ctx = null;
    var master = null;
    var masterComp = null;
    var monitor = null;
    var monitorSamples = new Float32Array(1024);
    var uiFxBus = null;
    var uiFxWarmShelf = null;
    var grainBus = null;
    var velvetConvolver = null;
    var playDryOut = null;
    var playHallOut = null;
    var playGrainOut = null;
    var rainGain = null;
    var fieldAirGain = null;
    var muted = false;
    var started = false;
    var unlockedOnce = false;
    var onStateChangeHook = null;
    var onTapeStateHook = null;
    var onTapePluckHook = null;
    var dropVoices = new Map();
    var customBuffers = new Map();
    var pendingRawBlobs = new Map();
    var activeAudition = null;
    var lastSpatialAt = 0;
    var rainDropClock = 1.4;

    // Unlocked Secret-Show "Blanket Set in the Woods" Live Set Tape Player State (76 BPM)
    var liveTapeBus = null;
    var liveTapeActive = false;
    var liveTapeTimerId = null;
    var liveTapeStep = 0;
    var liveTapeNextTime = 0;

    // High-Fidelity Tactile Foley, Vinyl Dust & Soft Crackle State
    var typewriterBuffers = null;
    var crackleGrainBuf = null;
    var keyRobinIdx = 0;
    var vinylClock = 0.65;
    var lastSliderTickAt = 0;

    // Indie-Synth Intro Underscore State (Dmaj9 -> Bm11 -> Gmaj9(#11) -> A6sus4/Aadd9)
    var introBus = null;
    var introDryOut = null;
    var introKeys = null;
    var introHallSend = null;
    var introGrainSend = null;
    var introAirGain = null;
    var introTapeLfo = null;
    var introNoiseBuf = null;
    var introDesired = true;
    var introLevel = 1.0;
    var introTimerId = null;
    var introStopTimerId = null;
    var introStep = 0;
    var introCycleCount = 0;
    var introNextNoteTime = 0;

    var INTRO_STEP_SEC = 60 / 80 / 2; // 80 BPM eighth notes
    var INTRO_CHORDS = [
      {
        // I: Dmaj9
        bass: 73.42,
        fifth: 110.00,
        pickup: 92.50,
        pad: [146.83, 185.00, 220.00, 277.18, 329.63],
        arpA: [369.99, 440.00, 554.37, 659.25, 554.37, 440.00, 587.33, 440.00],
        arpB: [369.99, 440.00, 554.37, 880.00, 659.25, 554.37, 440.00, 369.99]
      },
      {
        // vi: Bm11
        bass: 61.74,
        fifth: 92.50,
        pickup: 73.42,
        pad: [123.47, 185.00, 220.00, 293.66, 329.63],
        arpA: [293.66, 369.99, 440.00, 554.37, 493.88, 440.00, 369.99, 440.00],
        arpB: [369.99, 440.00, 587.33, 659.25, 587.33, 440.00, 369.99, 329.63]
      },
      {
        // IV: Gmaj9(#11)
        bass: 49.00,
        fifth: 73.42,
        pickup: 55.00,
        pad: [98.00, 146.83, 185.00, 220.00, 277.18, 329.63],
        arpA: [369.99, 440.00, 493.88, 659.25, 554.37, 493.88, 440.00, 369.99],
        arpB: [392.00, 440.00, 554.37, 659.25, 739.99, 659.25, 554.37, 440.00]
      },
      {
        // V: A6(sus4) resolving warmly to Aadd9
        bass: 55.00,
        fifth: 82.41,
        pickup: 61.74,
        pad: [110.00, 164.81, 220.00, 293.66, 369.99],
        resolveIdx: 3,
        resolveFreq: 277.18,
        arpA: [329.63, 369.99, 440.00, 587.33, 440.00, 369.99, 554.37, 440.00],
        arpB: [329.63, 440.00, 493.88, 554.37, 659.25, 554.37, 493.88, 440.00]
      }
    ];

    // Live-Play Polyphonic Synth State
    var playVoicePreset = "pad";
    var playOctave = 0;
    var playGrainAmt = 0.68;
    var playSpaceAmt = 0.76;
    var activeNotes = new Map();
    var grainClock = 0;

    function configureIosPlaybackSession() {
      try {
        if (navigator.audioSession && navigator.audioSession.type !== "playback") {
          navigator.audioSession.type = "playback";
        }
      } catch (_) {}
    }

    function notifyAudioState() {
      var running = Boolean(ctx && ctx.state === "running");
      if (running) unlockedOnce = true;
      if (document.body) {
        document.body.classList.toggle("audio-unlocked", running);
      }
      if (typeof onStateChangeHook === "function") {
        onStateChangeHook(running, muted);
      }
    }

    function buildVelvetImpulseBuffer(audioCtx) {
      var dur = 3.0;
      var len = Math.floor(audioCtx.sampleRate * dur);
      var buf = audioCtx.createBuffer(2, len, audioCtx.sampleRate);
      var L = buf.getChannelData(0);
      var R = buf.getChannelData(1);
      var lpL = 0;
      var lpR = 0;
      for (var i = 0; i < len; i++) {
        var t = i / len;
        var env = Math.pow(1 - t, 2.75) * (0.35 + 0.65 * Math.min(1, i / (audioCtx.sampleRate * 0.035)));
        var nL = (Math.random() * 2 - 1) * env;
        var nR = (Math.random() * 2 - 1) * env;
        lpL = lpL * 0.62 + nL * 0.38;
        lpR = lpR * 0.62 + nR * 0.38;
        L[i] = lpL * 0.52;
        R[i] = lpR * 0.52;
      }
      var taps = [0.019, 0.037, 0.063, 0.094];
      for (var k = 0; k < taps.length; k++) {
        var idx = Math.floor(taps[k] * audioCtx.sampleRate);
        if (idx < len) {
          L[idx] += (k % 2 === 0 ? 0.22 : -0.16) * (1 - k * 0.18);
          R[idx] += (k % 2 === 0 ? -0.18 : 0.22) * (1 - k * 0.18);
        }
      }
      return buf;
    }

    // Physical-modeled vintage mechanical typewriter strike buffer builder:
    // 1) 0ms keycap/escapement catch -> 2) 3.3ms travel gap -> 3) damped platen/chassis thock
    //    + inked ribbon-on-paper snap + stamped-steel typebar spring -> 4) 23ms pawl lock + stereo desk air.
    function synthesizeTypewriterStrike(audioCtx, cfg) {
      var sr = audioCtx.sampleRate;
      var dur = cfg.dur || 0.068;
      var len = Math.floor(sr * dur);
      var mono = new Float32Array(len);
      var buf = audioCtx.createBuffer(2, len, sr);
      var L = buf.getChannelData(0);
      var R = buf.getChannelData(1);

      var seed = cfg.seed >>> 0;
      function nextRand() {
        seed = (seed + 0x6D2B79F5) >>> 0;
        var z = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        z ^= z + Math.imul(z ^ (z >>> 7), 61 | z);
        return (((z ^ (z >>> 14)) >>> 0) / 4294967296) * 2 - 1;
      }

      var prevNoise = 0;
      var bpPaper1 = 0;
      var bpPaper2 = 0;
      var thockPhase = 0;

      for (var i = 0; i < len; i++) {
        var t = i / sr;
        var w = nextRand();
        var hp = w - prevNoise * 0.82;
        prevNoise = w;

        var sample = 0;

        // 1. Keycap & escapement take-up click (0.0 - 2.6 ms)
        var capEnv = Math.exp(-t * cfg.capDecay);
        sample += (Math.sin(2 * Math.PI * cfg.capHz * t + w * 0.55) * 0.54 + hp * 0.46) * capEnv * cfg.capAmp;

        // 2. Typebar hammer-on-platen impact ("thock" + paper snap + stamped steel modes)
        if (t >= cfg.gapSec) {
          var dt = t - cfg.gapSec;
          var att = Math.min(1, dt / 0.00026);

          var instThockHz = cfg.thockEndHz + cfg.thockSweepHz * Math.exp(-dt * cfg.thockSweepRate);
          thockPhase += (2 * Math.PI * instThockHz) / sr;
          var platenThock = Math.sin(thockPhase) * Math.exp(-dt * cfg.thockDecay) * cfg.thockAmp;
          var woodBody = Math.sin(2 * Math.PI * cfg.woodHz * dt) * Math.exp(-dt * cfg.woodDecay) * cfg.woodAmp;

          // Two-band crisp inked-ribbon & paper impact transient
          bpPaper1 = bpPaper1 * 0.54 + hp * 0.46;
          bpPaper2 = bpPaper2 * 0.24 + (hp - bpPaper1 * 0.55) * 0.76;
          var paperSnap = (
            bpPaper1 * Math.sin(2 * Math.PI * 1940 * dt) * 0.72 +
            bpPaper2 * 0.92
          ) * Math.exp(-dt * cfg.snapDecay) * cfg.snapAmp;

          // Fast-damped inharmonic stamped-steel typebar & basket spring modes
          var steel = (
            Math.sin(2 * Math.PI * cfg.metalHz * dt) * Math.exp(-dt * 235) * 0.52 +
            Math.sin(2 * Math.PI * (cfg.metalHz * 1.63) * dt + 0.4) * Math.exp(-dt * 305) * 0.31 +
            Math.sin(2 * Math.PI * (cfg.metalHz * 2.57) * dt + 1.1) * Math.exp(-dt * 395) * 0.17
          ) * cfg.metalAmp;

          sample += att * (platenThock + woodBody + paperSnap + steel);
        }

        // 3. Escapement star-wheel pawl settle (rebound tooth catch ~22-25 ms)
        if (t >= cfg.pawlSec) {
          var pt = t - cfg.pawlSec;
          var pawlAtt = Math.min(1, pt / 0.00022);
          sample += pawlAtt * (
            Math.sin(2 * Math.PI * cfg.pawlHz * pt) * 0.58 + hp * 0.42
          ) * Math.exp(-pt * 1180) * cfg.pawlAmp;
        }

        // Optional carriage-return secondary ratchet tooth
        if (cfg.ratchetSec && t >= cfg.ratchetSec) {
          var rt = t - cfg.ratchetSec;
          sample += Math.min(1, rt / 0.00022) * (
            Math.sin(2 * Math.PI * (cfg.pawlHz * 0.86) * rt) * 0.62 + hp * 0.38
          ) * Math.exp(-rt * 1050) * (cfg.pawlAmp * 0.78);
        }

        // Warm analog preamp soft-knee saturation + zero-click cosine tail guard
        var sat = Math.tanh(sample * 1.52) * 0.86;
        if (t > dur - 0.007) {
          var tailNorm = (dur - t) / 0.007;
          sat *= 0.5 - 0.5 * Math.cos(Math.max(0, tailNorm) * Math.PI);
        }
        mono[i] = sat;
      }

      // Close-mic stereo Haas width + subtle wooden-table early reflections
      var haasSamples = Math.max(1, Math.round(sr * 0.00015));
      var er1 = Math.round(sr * 0.0042);
      var er2 = Math.round(sr * 0.0089);
      var er3 = Math.round(sr * 0.0148);
      for (var j = 0; j < len; j++) {
        var dryL = mono[j];
        var dryR = j >= haasSamples ? mono[j - haasSamples] : 0;
        L[j] = dryL
          + (j >= er1 ? mono[j - er1] * 0.13 : 0)
          - (j >= er2 ? mono[j - er2] * 0.075 : 0)
          + (j >= er3 ? mono[j - er3] * 0.04 : 0);
        R[j] = dryR * 0.98
          - (j >= er1 + 3 ? mono[j - er1 - 3] * 0.11 : 0)
          + (j >= er2 + 5 ? mono[j - er2 - 5] * 0.085 : 0)
          + (j >= er3 - 2 && j >= 0 ? mono[j - er3 + 2] * 0.042 : 0);
      }
      return buf;
    }

    function buildTypewriterBuffers(audioCtx) {
      return {
        keys: [
          synthesizeTypewriterStrike(audioCtx, {
            seed: 104729, dur: 0.064,
            capHz: 3360, capDecay: 1580, capAmp: 0.42,
            gapSec: 0.0032,
            thockEndHz: 126, thockSweepHz: 355, thockSweepRate: 345, thockDecay: 170, thockAmp: 0.64,
            woodHz: 278, woodDecay: 138, woodAmp: 0.24,
            snapDecay: 510, snapAmp: 0.58,
            metalHz: 2210, metalAmp: 0.068,
            pawlSec: 0.0218, pawlHz: 2820, pawlAmp: 0.155
          }),
          synthesizeTypewriterStrike(audioCtx, {
            seed: 224737, dur: 0.064,
            capHz: 3510, capDecay: 1640, capAmp: 0.40,
            gapSec: 0.0035,
            thockEndHz: 132, thockSweepHz: 340, thockSweepRate: 360, thockDecay: 178, thockAmp: 0.61,
            woodHz: 294, woodDecay: 144, woodAmp: 0.22,
            snapDecay: 535, snapAmp: 0.61,
            metalHz: 2340, metalAmp: 0.062,
            pawlSec: 0.0236, pawlHz: 2690, pawlAmp: 0.145
          }),
          synthesizeTypewriterStrike(audioCtx, {
            seed: 350377, dur: 0.064,
            capHz: 3220, capDecay: 1510, capAmp: 0.44,
            gapSec: 0.0030,
            thockEndHz: 121, thockSweepHz: 370, thockSweepRate: 332, thockDecay: 164, thockAmp: 0.66,
            woodHz: 266, woodDecay: 132, woodAmp: 0.25,
            snapDecay: 490, snapAmp: 0.56,
            metalHz: 2120, metalAmp: 0.072,
            pawlSec: 0.0248, pawlHz: 2910, pawlAmp: 0.165
          })
        ],
        carriage: synthesizeTypewriterStrike(audioCtx, {
          seed: 49979693, dur: 0.078,
          capHz: 2880, capDecay: 1420, capAmp: 0.45,
          gapSec: 0.0038,
          thockEndHz: 96, thockSweepHz: 285, thockSweepRate: 280, thockDecay: 134, thockAmp: 0.76,
          woodHz: 218, woodDecay: 112, woodAmp: 0.30,
          snapDecay: 455, snapAmp: 0.60,
          metalHz: 1680, metalAmp: 0.082,
          pawlSec: 0.0195, pawlHz: 2540, pawlAmp: 0.18,
          ratchetSec: 0.0335
        }),
        soft: synthesizeTypewriterStrike(audioCtx, {
          seed: 67867967, dur: 0.052,
          capHz: 3680, capDecay: 1780, capAmp: 0.30,
          gapSec: 0.0024,
          thockEndHz: 148, thockSweepHz: 290, thockSweepRate: 410, thockDecay: 215, thockAmp: 0.40,
          woodHz: 318, woodDecay: 175, woodAmp: 0.15,
          snapDecay: 620, snapAmp: 0.44,
          metalHz: 2480, metalAmp: 0.042,
          pawlSec: 0.0185, pawlHz: 3040, pawlAmp: 0.105
        })
      };
    }

    function playTypewriterClick(kind, forceAudible) {
      if (!started) init();
      if (!ctx || !uiFxBus || !typewriterBuffers) return;
      if (muted && !forceAudible) return;

      if (ctx.state === "suspended" || ctx.state === "interrupted") {
        ctx.resume().catch(function () {});
      }

      var buf;
      var gainAmt = 0.84;
      var rate = 1.0;
      if (kind === "return") {
        buf = typewriterBuffers.carriage;
        gainAmt = 0.92;
        rate = 0.985 + Math.random() * 0.03;
      } else if (kind === "soft") {
        buf = typewriterBuffers.soft;
        gainAmt = 0.66;
        rate = 0.97 + Math.random() * 0.06;
      } else {
        buf = typewriterBuffers.keys[keyRobinIdx % typewriterBuffers.keys.length];
        keyRobinIdx = (keyRobinIdx + 1) % 3;
        gainAmt = 0.82 + (Math.random() * 0.06 - 0.03);
        rate = 0.972 + Math.random() * 0.056;
      }

      var now = ctx.currentTime;
      if (forceAudible && muted) {
        uiFxBus.gain.cancelScheduledValues(now);
        uiFxBus.gain.setValueAtTime(0.94, now);
      }

      var src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.setValueAtTime(rate, now);

      var g = ctx.createGain();
      g.gain.setValueAtTime(gainAmt, now);

      if (ctx.createStereoPanner) {
        var pan = ctx.createStereoPanner();
        pan.pan.setValueAtTime((Math.random() * 2 - 1) * 0.08, now);
        src.connect(pan);
        pan.connect(g);
      } else {
        src.connect(g);
      }

      g.connect(uiFxBus);
      if (velvetConvolver) {
        var roomSend = ctx.createGain();
        roomSend.gain.setValueAtTime(0.045, now);
        g.connect(roomSend);
        roomSend.connect(velvetConvolver);
      }

      src.start(now);
    }

    // Soft pink-tinted micro-texture noise buffer shared across pops, vinyl specks, paper brush & footsteps
    function buildCrackleGrainBuffer(audioCtx) {
      var sr = audioCtx.sampleRate;
      var len = Math.floor(sr * 0.32);
      var buf = audioCtx.createBuffer(2, len, sr);
      var L = buf.getChannelData(0);
      var R = buf.getChannelData(1);
      var bL = 0;
      var bR = 0;
      for (var i = 0; i < len; i++) {
        var wL = Math.random() * 2 - 1;
        var wR = Math.random() * 2 - 1;
        bL = bL * 0.68 + wL * 0.32;
        bR = bR * 0.68 + wR * 0.32;
        // Inject occasional silky vinyl micro-impulse grains
        var dustL = Math.random() > 0.9965 ? (Math.random() * 2 - 1) * 0.85 : 0;
        var dustR = Math.random() > 0.9965 ? (Math.random() * 2 - 1) * 0.85 : 0;
        L[i] = clamp(bL * 0.72 + dustL, -1, 1);
        R[i] = clamp(bR * 0.72 + dustR, -1, 1);
      }
      return buf;
    }

    function spawnVinylCrackleSpeck(intensity, panPos, delaySec) {
      if (!ctx || !uiFxBus || muted || ctx.state !== "running") return;
      var now = ctx.currentTime + (delaySec || 0);
      var dur = 0.0022 + Math.random() * 0.0046;
      var len = Math.max(24, Math.floor(ctx.sampleRate * dur));
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var data = buf.getChannelData(0);
      var polarity = Math.random() > 0.5 ? 1 : -1;
      for (var i = 0; i < len; i++) {
        var t = i / len;
        var env = Math.sin(t * Math.PI) * Math.exp(-t * 3.8);
        data[i] = (polarity * 0.52 + (Math.random() * 2 - 1) * 0.48) * env;
      }

      var src = ctx.createBufferSource();
      src.buffer = buf;

      var bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(1650 + Math.random() * 2650, now);
      bp.Q.setValueAtTime(1.3 + Math.random() * 1.4, now);

      var g = ctx.createGain();
      var amp = clamp((intensity || 0.24) * (0.65 + Math.random() * 0.6), 0.015, 0.34);
      g.gain.setValueAtTime(amp, now);

      src.connect(bp);
      if (ctx.createStereoPanner) {
        var pan = ctx.createStereoPanner();
        pan.pan.setValueAtTime(clamp(panPos === undefined ? (Math.random() * 2 - 1) * 0.68 : panPos, -0.9, 0.9), now);
        bp.connect(pan);
        pan.connect(g);
      } else {
        bp.connect(g);
      }
      g.connect(uiFxBus);
      src.start(now);
    }

    function stepVinylTexture(dt, desiredLevel) {
      if (!started || !ctx || muted || ctx.state !== "running") return;
      var lvl = clamp(desiredLevel || 0, 0, 1);
      if (lvl < 0.04) return;
      vinylClock -= dt;
      if (vinylClock <= 0) {
        // Non-periodic organic exponential spacing like warm clean 180g vinyl
        var u = Math.max(0.05, Math.random());
        vinylClock = clamp((-Math.log(u) * 0.52) / Math.max(0.25, lvl), 0.14, 1.85);
        var pan = (Math.random() * 2 - 1) * 0.72;
        spawnVinylCrackleSpeck(0.095 * lvl, pan, 0);
        if (Math.random() < 0.28 * lvl) {
          spawnVinylCrackleSpeck(0.068 * lvl, clamp(pan + (Math.random() * 0.4 - 0.2), -0.9, 0.9), 0.022 + Math.random() * 0.036);
        }
      }
    }

    // Bespoke tactile analog foley suite harmonized in D Major 9:
    // "pop" | "popOff" | "crackle" | "tick" | "lens" | "sheetOpen" | "sheetClose" |
    // "curtainDim" | "curtainWake" | "step" | "anchor" | "typewriter"
    function playFoley(kind, opts) {
      var o = opts || {};
      if (kind === "typewriter") {
        playTypewriterClick(o.strike || "key", Boolean(o.forceAudible));
        return;
      }
      if (!started) init();
      if (!ctx || !uiFxBus) return;
      if (muted && !o.forceAudible) return;

      if (ctx.state === "suspended" || ctx.state === "interrupted") {
        ctx.resume().catch(function () {});
      }

      var now = ctx.currentTime;
      if (o.forceAudible && muted) {
        uiFxBus.gain.cancelScheduledValues(now);
        uiFxBus.gain.setValueAtTime(0.94, now);
      }

      function routeOut(node, panVal, roomAmt) {
        if (ctx.createStereoPanner && typeof panVal === "number") {
          var p = ctx.createStereoPanner();
          p.pan.setValueAtTime(clamp(panVal, -0.88, 0.88), now);
          node.connect(p);
          p.connect(uiFxBus);
          if (velvetConvolver && roomAmt > 0) {
            var rs = ctx.createGain();
            rs.gain.setValueAtTime(roomAmt, now);
            p.connect(rs);
            rs.connect(velvetConvolver);
          }
        } else {
          node.connect(uiFxBus);
          if (velvetConvolver && roomAmt > 0) {
            var rs2 = ctx.createGain();
            rs2.gain.setValueAtTime(roomAmt, now);
            node.connect(rs2);
            rs2.connect(velvetConvolver);
          }
        }
      }

      if (kind === "pop" || kind === "popOff") {
        // Warm rounded organic cork / bubble pop + whisper vinyl speck
        var isOff = kind === "popOff";
        var osc = ctx.createOscillator();
        osc.type = "sine";
        var fStart = isOff ? 430 : 250 + Math.random() * 28;
        var fPeak = isOff ? 210 : 540 + Math.random() * 48;
        osc.frequency.setValueAtTime(fStart, now);
        osc.frequency.exponentialRampToValueAtTime(fPeak, now + 0.022);
        osc.frequency.exponentialRampToValueAtTime(isOff ? 155 : 369.99, now + 0.056);

        var g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(isOff ? 0.14 : 0.175, now + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.064);

        osc.connect(g);
        routeOut(g, (Math.random() * 2 - 1) * 0.14, 0.06);
        osc.start(now);
        osc.stop(now + 0.072);

        // Subtle wooden transient + tiny vinyl crackle kiss
        if (crackleGrainBuf) {
          var nSrc = ctx.createBufferSource();
          nSrc.buffer = crackleGrainBuf;
          var bp = ctx.createBiquadFilter();
          bp.type = "bandpass";
          bp.frequency.setValueAtTime(isOff ? 1280 : 2100, now);
          bp.Q.setValueAtTime(2.0, now);
          var ng = ctx.createGain();
          ng.gain.setValueAtTime(0.0001, now);
          ng.gain.linearRampToValueAtTime(0.085, now + 0.002);
          ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);
          nSrc.connect(bp);
          bp.connect(ng);
          routeOut(ng, 0, 0.03);
          nSrc.start(now, Math.random() * 0.22, 0.024);
        }
        if (!isOff) {
          spawnVinylCrackleSpeck(0.11, (Math.random() * 2 - 1) * 0.35, 0.014);
        }
        return;
      }

      if (kind === "crackle") {
        // Cotton-paper brush + 3 delicately panned vinyl crackle specks (zine pages, QR card switches)
        if (crackleGrainBuf) {
          var pSrc = ctx.createBufferSource();
          pSrc.buffer = crackleGrainBuf;
          var pBp = ctx.createBiquadFilter();
          pBp.type = "bandpass";
          pBp.frequency.setValueAtTime(1450, now);
          pBp.frequency.exponentialRampToValueAtTime(2450, now + 0.055);
          pBp.Q.setValueAtTime(1.15, now);
          var pG = ctx.createGain();
          pG.gain.setValueAtTime(0.0001, now);
          pG.gain.linearRampToValueAtTime(0.095, now + 0.014);
          pG.gain.exponentialRampToValueAtTime(0.0001, now + 0.068);
          pSrc.connect(pBp);
          pBp.connect(pG);
          routeOut(pG, (Math.random() * 2 - 1) * 0.25, 0.07);
          pSrc.start(now, Math.random() * 0.18, 0.075);
        }
        spawnVinylCrackleSpeck(0.16, -0.32, 0.002);
        spawnVinylCrackleSpeck(0.12, 0.28, 0.019);
        spawnVinylCrackleSpeck(0.10, -0.14, 0.044);
        return;
      }

      if (kind === "tick") {
        // Throttled walnut/brass encoder detent rising musically with slider norm (0..1)
        var perfNow = performance.now();
        if (perfNow - lastSliderTickAt < 46) return;
        lastSliderTickAt = perfNow;

        var norm = clamp(typeof o.norm === "number" ? o.norm : 0.5, 0, 1);
        var freq = 370 + norm * 470;
        var tOsc = ctx.createOscillator();
        tOsc.type = "triangle";
        tOsc.frequency.setValueAtTime(freq, now);
        tOsc.frequency.exponentialRampToValueAtTime(freq * 0.62, now + 0.022);
        var tG = ctx.createGain();
        tG.gain.setValueAtTime(0.0001, now);
        tG.gain.linearRampToValueAtTime(0.095, now + 0.0025);
        tG.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);
        tOsc.connect(tG);
        routeOut(tG, (norm - 0.5) * 0.34, 0.03);
        tOsc.start(now);
        tOsc.stop(now + 0.032);
        spawnVinylCrackleSpeck(0.07, (norm - 0.5) * 0.4, 0.001);
        return;
      }

      if (kind === "arrivalFlash") {
        // Shimmering botanical arrival burst + velvet Dmaj9 harmonic bell bloom
        var freqs = [293.66, 440.0, 554.37, 659.25];
        for (var af = 0; af < freqs.length; af++) {
          var aOsc = ctx.createOscillator();
          aOsc.type = af % 2 === 0 ? "sine" : "triangle";
          var st = now + af * 0.032;
          aOsc.frequency.setValueAtTime(freqs[af], st);
          var aG = ctx.createGain();
          aG.gain.setValueAtTime(0.0001, st);
          aG.gain.linearRampToValueAtTime(0.068 / (1 + af * 0.2), st + 0.028);
          aG.gain.exponentialRampToValueAtTime(0.0001, st + 0.85);
          aOsc.connect(aG);
          routeOut(aG, (af - 1.5) * 0.26, 0.36);
          aOsc.start(st);
          aOsc.stop(st + 0.9);
        }
        spawnVinylCrackleSpeck(0.14, -0.24, 0.005);
        spawnVinylCrackleSpeck(0.12, 0.28, 0.045);
        return;
      }

      if (kind === "inviteChime") {
        // Luminous two-note invitation bell
        [554.37, 659.25].forEach(function (f, idx) {
          var iOsc = ctx.createOscillator();
          iOsc.type = "sine";
          var t0 = now + idx * 0.095;
          iOsc.frequency.setValueAtTime(f, t0);
          var iG = ctx.createGain();
          iG.gain.setValueAtTime(0.0001, t0);
          iG.gain.linearRampToValueAtTime(0.075, t0 + 0.016);
          iG.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.58);
          iOsc.connect(iG);
          routeOut(iG, idx === 0 ? -0.18 : 0.18, 0.28);
          iOsc.start(t0);
          iOsc.stop(t0 + 0.62);
        });
        return;
      }

      if (kind === "lens") {
        // Optical air focus sweep + velvet brass aperture click + micro vinyl speck
        var upward = o.dir !== "down";
        if (crackleGrainBuf) {
          var lSrc = ctx.createBufferSource();
          lSrc.buffer = crackleGrainBuf;
          var lFilt = ctx.createBiquadFilter();
          lFilt.type = "bandpass";
          lFilt.Q.setValueAtTime(2.2, now);
          lFilt.frequency.setValueAtTime(upward ? 540 : 1480, now);
          lFilt.frequency.exponentialRampToValueAtTime(upward ? 1620 : 480, now + 0.165);
          var lG = ctx.createGain();
          lG.gain.setValueAtTime(0.0001, now);
          lG.gain.linearRampToValueAtTime(0.11, now + 0.038);
          lG.gain.exponentialRampToValueAtTime(0.0001, now + 0.185);
          lSrc.connect(lFilt);
          lFilt.connect(lG);
          routeOut(lG, upward ? 0.12 : -0.12, 0.14);
          lSrc.start(now, Math.random() * 0.10, 0.20);
        }
        var lTone = ctx.createOscillator();
        lTone.type = "sine";
        lTone.frequency.setValueAtTime(upward ? 293.66 : 440.0, now);
        lTone.frequency.exponentialRampToValueAtTime(upward ? 440.0 : 293.66, now + 0.085);
        var lTg = ctx.createGain();
        lTg.gain.setValueAtTime(0.0001, now);
        lTg.gain.linearRampToValueAtTime(0.085, now + 0.012);
        lTg.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
        lTone.connect(lTg);
        routeOut(lTg, 0, 0.12);
        lTone.start(now);
        lTone.stop(now + 0.13);
        spawnVinylCrackleSpeck(0.12, upward ? 0.25 : -0.25, 0.018);
        return;
      }

      if (kind === "sheetOpen" || kind === "sheetClose") {
        var opening = kind === "sheetOpen";
        var sOsc = ctx.createOscillator();
        sOsc.type = "sine";
        sOsc.frequency.setValueAtTime(opening ? 261.63 : 392.0, now);
        sOsc.frequency.exponentialRampToValueAtTime(opening ? 392.0 : 220.0, now + 0.072);
        var sG = ctx.createGain();
        sG.gain.setValueAtTime(0.0001, now);
        sG.gain.linearRampToValueAtTime(opening ? 0.105 : 0.082, now + 0.010);
        sG.gain.exponentialRampToValueAtTime(0.0001, now + 0.105);
        sOsc.connect(sG);
        routeOut(sG, 0, 0.09);
        sOsc.start(now);
        sOsc.stop(now + 0.115);

        if (crackleGrainBuf) {
          var bSrc = ctx.createBufferSource();
          bSrc.buffer = crackleGrainBuf;
          var bLp = ctx.createBiquadFilter();
          bLp.type = "bandpass";
          bLp.Q.setValueAtTime(1.1, now);
          bLp.frequency.setValueAtTime(opening ? 620 : 1080, now);
          bLp.frequency.exponentialRampToValueAtTime(opening ? 1280 : 460, now + 0.088);
          var bG = ctx.createGain();
          bG.gain.setValueAtTime(0.0001, now);
          bG.gain.linearRampToValueAtTime(0.068, now + 0.022);
          bG.gain.exponentialRampToValueAtTime(0.0001, now + 0.096);
          bSrc.connect(bLp);
          bLp.connect(bG);
          routeOut(bG, 0, 0.08);
          bSrc.start(now, Math.random() * 0.15, 0.11);
        }
        spawnVinylCrackleSpeck(0.10, opening ? 0.22 : -0.22, 0.012);
        return;
      }

      if (kind === "curtainDim" || kind === "curtainWake") {
        var dim = kind === "curtainDim";
        var notes = dim ? [440.0, 369.99, 293.66] : [293.66, 440.0, 587.33];
        notes.forEach(function (freq, idx) {
          var oNode = ctx.createOscillator();
          oNode.type = "sine";
          var st = now + idx * 0.065;
          oNode.frequency.setValueAtTime(freq, st);
          var og = ctx.createGain();
          og.gain.setValueAtTime(0.0001, st);
          og.gain.linearRampToValueAtTime(dim ? 0.055 : 0.068, st + 0.045);
          og.gain.exponentialRampToValueAtTime(0.0001, st + (dim ? 0.58 : 0.48));
          oNode.connect(og);
          routeOut(og, (idx - 1) * 0.24, 0.28);
          oNode.start(st);
          oNode.stop(st + 0.62);
        });
        spawnVinylCrackleSpeck(0.11, -0.35, 0.02);
        spawnVinylCrackleSpeck(0.09, 0.35, 0.12);
        return;
      }

      if (kind === "step") {
        // Soft grounded grass/pine footstep + dry leaf micro-crunch
        var thud = ctx.createOscillator();
        thud.type = "sine";
        thud.frequency.setValueAtTime(112 + Math.random() * 14, now);
        thud.frequency.exponentialRampToValueAtTime(52, now + 0.058);
        var tg = ctx.createGain();
        tg.gain.setValueAtTime(0.0001, now);
        tg.gain.linearRampToValueAtTime(0.16, now + 0.006);
        tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.072);
        thud.connect(tg);
        routeOut(tg, (Math.random() * 2 - 1) * 0.12, 0.04);
        thud.start(now);
        thud.stop(now + 0.08);

        if (crackleGrainBuf) {
          var lS = ctx.createBufferSource();
          lS.buffer = crackleGrainBuf;
          var lBp = ctx.createBiquadFilter();
          lBp.type = "bandpass";
          lBp.frequency.setValueAtTime(1350 + Math.random() * 350, now);
          lBp.Q.setValueAtTime(1.4, now);
          var lg = ctx.createGain();
          lg.gain.setValueAtTime(0.0001, now);
          lg.gain.linearRampToValueAtTime(0.075, now + 0.012);
          lg.gain.exponentialRampToValueAtTime(0.0001, now + 0.068);
          lS.connect(lBp);
          lBp.connect(lg);
          routeOut(lg, (Math.random() * 2 - 1) * 0.22, 0.05);
          lS.start(now, Math.random() * 0.18, 0.075);
        }
        spawnVinylCrackleSpeck(0.13, (Math.random() * 2 - 1) * 0.32, 0.018);
        return;
      }

      if (kind === "anchor") {
        // Brass mechanical latch + vinyl bloom + Dmaj9 acoustic resonance chord
        playTypewriterClick("soft", false);
        spawnVinylCrackleSpeck(0.15, -0.36, 0.016);
        spawnVinylCrackleSpeck(0.13, 0.36, 0.052);
        var chord = o.freqs || [293.66, 369.99, 440.0, 554.37];
        chord.forEach(function (freq, idx) {
          var st = now + 0.025 + idx * 0.055;
          var oc = ctx.createOscillator();
          oc.type = idx === 0 ? "triangle" : "sine";
          oc.frequency.setValueAtTime(freq, st);
          var cg = ctx.createGain();
          cg.gain.setValueAtTime(0.0001, st);
          cg.gain.linearRampToValueAtTime(0.062, st + 0.028);
          cg.gain.exponentialRampToValueAtTime(0.0001, st + 0.78);
          oc.connect(cg);
          routeOut(cg, (idx - 1.5) * 0.22, 0.24);
          oc.start(st);
          oc.stop(st + 0.84);
        });
      }
    }

    // A short-lived output tap for the pocket recorder during entry.
    function readMonitor() {
      if (!ctx || muted || ctx.state !== "running" || !ctx.createAnalyser) return null;
      if (!monitor) {
        monitor = ctx.createAnalyser();
        monitor.fftSize = monitorSamples.length;
        (masterComp || master).connect(monitor);
      }
      monitor.getFloatTimeDomainData(monitorSamples);
      return monitorSamples;
    }

    function stopMonitor() {
      if (!monitor) return;
      (masterComp || master).disconnect(monitor);
      monitor = null;
    }

    // A soft electric key and a picked string share the same pitch and room.
    // The hammer or pick dies away much faster than the body of the note.
    function strikeNote(output, freq, time, level, position, picked) {
      var pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (pan) {
        pan.pan.value = position;
        pan.connect(output);
      }
      var partials = picked
        ? [[1, 1, 0.32], [2.004, 0.42, 0.16], [3.01, 0.23, 0.095], [5.02, 0.11, 0.054]]
        : [[1, 1, 0.46], [1.997, 0.21, 0.23], [3.015, 0.17, 0.12], [6.92, 0.052, 0.044]];
      partials.forEach(function (p) {
        var osc = ctx.createOscillator();
        var amp = ctx.createGain();
        var attack = picked ? 0.005 : 0.011;
        var end = time + attack + 6 * p[2];
        osc.frequency.value = freq * p[0];
        osc.detune.setValueAtTime(picked ? 11 : 3, time);
        osc.detune.exponentialRampToValueAtTime(0.1, time + 0.047);
        osc.detune.linearRampToValueAtTime(position * 7 - 2.5, time + 0.62);
        osc.detune.linearRampToValueAtTime(2.8, time + 1.55);
        amp.gain.setValueAtTime(0, time);
        amp.gain.linearRampToValueAtTime(level * p[1], time + attack);
        amp.gain.setTargetAtTime(0, time + attack, p[2]);
        amp.gain.setValueAtTime(0, end);
        osc.connect(amp);
        amp.connect(pan || output);
        osc.start(time);
        osc.stop(end + 0.01);
      });
    }

    // Dotted-eighth echoes alternate sides. The direct attack stays centered
    // and clear, with successively darker repeats and no feedback loop.
    function addTapeReturns(source, destination) {
      [0.26, 0.13].forEach(function (level, i) {
        var delay = ctx.createDelay(1.5);
        delay.delayTime.value = INTRO_STEP_SEC * 1.5 * (i + 1);
        var tone = ctx.createBiquadFilter();
        tone.type = "lowpass";
        tone.frequency.value = i ? 950 : 1750;
        var tap = ctx.createGain();
        tap.gain.value = level;
        source.connect(delay);
        delay.connect(tone);
        tone.connect(tap);
        if (ctx.createStereoPanner) {
          var pan = ctx.createStereoPanner();
          pan.pan.value = i ? 0.64 : -0.64;
          tap.connect(pan);
          pan.connect(destination);
        } else {
          tap.connect(destination);
        }
      });
    }

    function playRecorderChord() {
      if (!ctx || muted) return;
      // Let the lower keys settle before the picking comes into view.
      var start = ctx.currentTime + 0.06;
      var phrase = ctx.createGain();
      phrase.gain.value = 1.12;
      phrase.connect(master);
      var room = ctx.createGain();
      room.gain.value = 0.33;
      phrase.connect(room);
      room.connect(velvetConvolver);
      addTapeReturns(phrase, master);
      // Sustain a quiet low D and A through the turn into the park.
      scheduleChordPad({ pad: [73.42, 110, 146.83, 220] }, start + 0.12, 2.82, phrase);
      strikeNote(phrase, 146.83, start, 0.135, -0.16, false);
      strikeNote(phrase, 220, start + 0.062, 0.104, 0.13, false);
      strikeNote(phrase, 277.18, start + 0.14, 0.078, 0.26, false);
      strikeNote(phrase, 329.63, start + 0.72, 0.104, -0.35, true);
      strikeNote(phrase, 369.99, start + 1.10, 0.095, 0.33, true);
      strikeNote(phrase, 293.66, start + 1.66, 0.09, -0.14, true);
      strikeNote(phrase, 73.42, start + 1.69, 0.087, 0, false);
    }

    function scheduleChordPad(chord, time, durSec, output) {
      if (!ctx || !output) return;
      var chordFilt = ctx.createBiquadFilter();
      chordFilt.type = "lowpass";
      chordFilt.Q.setValueAtTime(1.22, time);
      chordFilt.frequency.setValueAtTime(380, time);
      chordFilt.frequency.exponentialRampToValueAtTime(1160, time + durSec * 0.54);
      chordFilt.frequency.exponentialRampToValueAtTime(490, time + durSec + 1.4);

      var chordGain = ctx.createGain();
      chordGain.gain.setValueAtTime(0.0001, time);
      chordGain.gain.linearRampToValueAtTime(0.155, time + 0.95);
      chordGain.gain.setValueAtTime(0.145, time + durSec - 0.35);
      chordGain.gain.exponentialRampToValueAtTime(0.0001, time + durSec + 1.55);

      chordFilt.connect(chordGain);
      chordGain.connect(output);

      // Subscribe this chord's voices to the 0.42 Hz analog tape-wow LFO, then detach cleanly on end
      var wowTap = ctx.createGain();
      wowTap.gain.setValueAtTime(3.6, time);
      if (introTapeLfo) introTapeLfo.connect(wowTap);

      var stopAt = time + durSec + 1.62;
      for (var i = 0; i < chord.pad.length; i++) {
        var freq = chord.pad[i];
        var vGain = ctx.createGain();
        vGain.gain.setValueAtTime(i === 0 ? 0.24 : 0.19, time);

        if (ctx.createStereoPanner) {
          var pan = ctx.createStereoPanner();
          pan.pan.setValueAtTime(((i / Math.max(1, chord.pad.length - 1)) - 0.5) * 0.56, time);
          vGain.connect(pan);
          pan.connect(chordFilt);
        } else {
          vGain.connect(chordFilt);
        }

        var oSaw = ctx.createOscillator();
        oSaw.type = "sawtooth";
        oSaw.frequency.setValueAtTime(freq, time);
        oSaw.detune.setValueAtTime(-5.2 + i * 0.7, time);

        var oTri = ctx.createOscillator();
        oTri.type = "triangle";
        oTri.frequency.setValueAtTime(freq, time);
        oTri.detune.setValueAtTime(5.4 - i * 0.6, time);

        // Warm indie-synth sus4 -> major 3rd glide halfway through the V chord
        if (chord.resolveIdx === i && chord.resolveFreq) {
          oSaw.frequency.setValueAtTime(freq, time + durSec * 0.48);
          oSaw.frequency.exponentialRampToValueAtTime(chord.resolveFreq, time + durSec * 0.56);
          oTri.frequency.setValueAtTime(freq, time + durSec * 0.48);
          oTri.frequency.exponentialRampToValueAtTime(chord.resolveFreq, time + durSec * 0.56);
        }

        wowTap.connect(oSaw.detune);
        wowTap.connect(oTri.detune);

        oSaw.connect(vGain);
        oTri.connect(vGain);
        oSaw.start(time);
        oTri.start(time);
        oSaw.stop(stopAt);
        oTri.stop(stopAt);

        if (i === 0) {
          oSaw.onended = function () {
            try {
              if (introTapeLfo) introTapeLfo.disconnect(wowTap);
              wowTap.disconnect();
              chordGain.disconnect();
            } catch (_) {}
          };
        }
      }
    }

    function scheduleIntroBassPluck(freq, time, durSec, accent) {
      if (!ctx || !introBus) return;
      var filt = ctx.createBiquadFilter();
      filt.type = "lowpass";
      filt.Q.setValueAtTime(1.75, time);
      var peakCut = accent ? 760 : 540;
      filt.frequency.setValueAtTime(peakCut, time);
      filt.frequency.exponentialRampToValueAtTime(165, time + durSec * 0.82);

      var g = ctx.createGain();
      var peakG = accent ? 0.195 : 0.145;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(peakG, time + 0.010);
      g.gain.exponentialRampToValueAtTime(0.0001, time + durSec);

      var oPulse = ctx.createOscillator();
      oPulse.type = "sawtooth";
      oPulse.frequency.setValueAtTime(freq, time);
      oPulse.detune.setValueAtTime(2.5, time);

      var oSub = ctx.createOscillator();
      oSub.type = "triangle";
      oSub.frequency.setValueAtTime(freq, time);

      oPulse.connect(filt);
      oSub.connect(filt);
      filt.connect(g);
      g.connect(introDryOut);

      oPulse.start(time);
      oSub.start(time);
      oPulse.stop(time + durSec + 0.02);
      oSub.stop(time + durSec + 0.02);
    }

    function scheduleIntroPercPocket(kind, time, vel) {
      if (!ctx || !introBus) return;
      if (kind === "kick") {
        var o = ctx.createOscillator();
        o.type = "sine";
        o.frequency.setValueAtTime(114, time);
        o.frequency.exponentialRampToValueAtTime(44, time + 0.088);
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, time);
        g.gain.linearRampToValueAtTime(0.135 * vel, time + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, time + 0.135);
        o.connect(g);
        g.connect(introDryOut);
        o.start(time);
        o.stop(time + 0.15);
        return;
      }
      if (!introNoiseBuf) return;
      var src = ctx.createBufferSource();
      src.buffer = introNoiseBuf;
      var filt = ctx.createBiquadFilter();
      var gN = ctx.createGain();
      if (kind === "rim") {
        filt.type = "bandpass";
        filt.frequency.setValueAtTime(930, time);
        filt.Q.setValueAtTime(5.2, time);
        gN.gain.setValueAtTime(0.0001, time);
        gN.gain.linearRampToValueAtTime(0.052 * vel, time + 0.002);
        gN.gain.exponentialRampToValueAtTime(0.0001, time + 0.044);
      } else {
        // Warm brushed analog tape hat/shaker
        filt.type = "bandpass";
        filt.frequency.setValueAtTime(3450, time);
        filt.Q.setValueAtTime(1.35, time);
        gN.gain.setValueAtTime(0.0001, time);
        gN.gain.linearRampToValueAtTime(0.028 * vel, time + 0.004);
        gN.gain.exponentialRampToValueAtTime(0.0001, time + 0.052);
      }
      src.connect(filt);
      filt.connect(gN);
      gN.connect(introBus);
      src.start(time, (introStep % 7) * 0.04, 0.075);
    }

    function scheduleIntroStepAt(stepIndex, time) {
      var chordIdx = Math.floor(stepIndex / 16) % INTRO_CHORDS.length;
      var local = stepIndex % 16; // 16 eighth-notes = 2 bars per chord
      var chord = INTRO_CHORDS[chordIdx];

      // 1. Analog tape-chorus polysynth chord bloom on beat 1 of each 2-bar chord
      if (local === 0) {
        scheduleChordPad(chord, time, INTRO_STEP_SEC * 16, introBus);
      }

      // 2. Syncopated Juno pulse/sub bass groove
      if (local === 0 || local === 8) {
        scheduleIntroBassPluck(chord.bass, time, INTRO_STEP_SEC * 1.85, true);
      } else if (local === 3 || local === 11) {
        scheduleIntroBassPluck(chord.bass, time, INTRO_STEP_SEC * 1.45, false);
      } else if (local === 6) {
        scheduleIntroBassPluck(chord.fifth, time, INTRO_STEP_SEC * 1.25, false);
      } else if (local === 14) {
        scheduleIntroBassPluck(chord.bass, time, INTRO_STEP_SEC * 0.95, false);
      } else if (local === 15) {
        scheduleIntroBassPluck(chord.pickup, time, INTRO_STEP_SEC * 0.95, false);
      }

      // 3. Roll open voicings over the pad. On the second bar, let the
      // suspended chord resolve and answer it with a softer voicing.
      if (local === 0 || local === 8) {
        var answer = local === 8;
        var notes = answer ? [1, 3, chord.pad.length - 1] : [0, 2, 3, chord.pad.length - 1];
        notes.forEach(function (index, i) {
          var f = answer && index === chord.resolveIdx ? chord.resolveFreq : chord.pad[index];
          strikeNote(introKeys, f, time + 0.028 * i, (answer ? 0.119 : 0.18) / (1 + 0.18 * i), (i - 1.4) * 0.19, false);
        });
      }
      var arpNotes = (introCycleCount + chordIdx) % 2 === 0 ? chord.arpA : chord.arpB;
      var arpMap = { 2: 0, 4: 1, 7: 3, 10: 4, 12: 5, 14: 7 };
      if (Object.prototype.hasOwnProperty.call(arpMap, local)) {
        var noteSlot = arpMap[local];
        var arpFreq = arpNotes[noteSlot % arpNotes.length];
        var isAccent = local === 4 || local === 12 || local === 7;
        var pan = ((noteSlot % 4) - 1.5) * 0.26;
        strikeNote(introKeys, arpFreq, time + (local % 2 ? 0.018 : 0), isAccent ? 0.133 : 0.096, pan, true);
      }

      // 4. Whisper-soft analog drum-machine heartbeat (CR-78 pocket)
      if (local === 0 || local === 8) {
        scheduleIntroPercPocket("kick", time, 1.0);
      } else if (local === 11 && chordIdx % 2 === 1) {
        scheduleIntroPercPocket("kick", time, 0.58);
      }
      if (local === 4 || local === 12) {
        scheduleIntroPercPocket("rim", time, 0.92);
      }
      if (local === 2 || local === 6 || local === 10 || local === 14) {
        scheduleIntroPercPocket("hat", time, 0.95);
      } else if (local === 7 || local === 15) {
        scheduleIntroPercPocket("hat", time, 0.48);
      }
    }

    function pumpIntroScheduler() {
      if (!started || !ctx || !introDesired) return;
      if (ctx.state !== "running") return;
      var now = ctx.currentTime;
      // Guard against stale backlog after tab suspension or iOS unlock
      if (introNextNoteTime < now - 0.12 || introNextNoteTime > now + 1.5) {
        introNextNoteTime = now + 0.035;
      }
      while (introNextNoteTime < now + 0.22) {
        scheduleIntroStepAt(introStep, introNextNoteTime);
        introNextNoteTime += INTRO_STEP_SEC;
        introStep = (introStep + 1) % (16 * INTRO_CHORDS.length);
        if (introStep === 0) introCycleCount++;
      }
    }

    function startIntroSchedulerIfReady() {
      if (!started || !ctx || !introBus || !introDesired) return;
      if (introStopTimerId !== null) {
        clearTimeout(introStopTimerId);
        introStopTimerId = null;
      }
      var now = ctx.currentTime;
      introBus.gain.cancelScheduledValues(now);
      introBus.gain.setTargetAtTime(0.66 * introLevel, now, 0.48);
      if (introAirGain) {
        introAirGain.gain.cancelScheduledValues(now);
        introAirGain.gain.setTargetAtTime(0.018 * introLevel, now, 0.65);
      }
      if (introTimerId === null && ctx.state === "running") {
        introNextNoteTime = ctx.currentTime + 0.04;
        pumpIntroScheduler();
        introTimerId = setInterval(pumpIntroScheduler, 75);
      }
    }

    function setIntroActive(active, levelScale) {
      var nextScale = typeof levelScale === "number" ? clamp(levelScale, 0.15, 1.2) : 1.0;
      introDesired = Boolean(active);
      introLevel = nextScale;
      if (!started || !ctx || !introBus) return;

      var now = ctx.currentTime;
      if (introDesired) {
        startIntroSchedulerIfReady();
      } else {
        // Smooth ~2.5s musical crossfade out as the listener steps into the real-world park
        introBus.gain.cancelScheduledValues(now);
        introBus.gain.setTargetAtTime(0.0001, now, 0.68);
        if (introAirGain) {
          introAirGain.gain.cancelScheduledValues(now);
          introAirGain.gain.setTargetAtTime(0.0001, now, 0.68);
        }
        if (introStopTimerId !== null) clearTimeout(introStopTimerId);
        introStopTimerId = setTimeout(function () {
          introStopTimerId = null;
          if (!introDesired && introTimerId !== null) {
            clearInterval(introTimerId);
            introTimerId = null;
            introStep = 0; // Reset cleanly to Dmaj9 downbeat if Field Guide is reopened later
          }
        }, 2600);
      }
    }

    function init() {
      configureIosPlaybackSession();
      if (started) {
        if (ctx && (ctx.state === "suspended" || ctx.state === "interrupted")) {
          ctx.resume().then(function () {
            notifyAudioState();
            if (introDesired) startIntroSchedulerIfReady();
          }).catch(function () {});
        }
        return;
      }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      ctx.onstatechange = function () {
        notifyAudioState();
        if (ctx && ctx.state === "running" && introDesired) {
          startIntroSchedulerIfReady();
        }
      };

      // Gentle mastering glue compressor prevents clipping while keeping analog warmth
      masterComp = ctx.createDynamicsCompressor ? ctx.createDynamicsCompressor() : null;
      if (masterComp) {
        masterComp.threshold.setValueAtTime(-14, ctx.currentTime);
        masterComp.knee.setValueAtTime(18, ctx.currentTime);
        masterComp.ratio.setValueAtTime(3.2, ctx.currentTime);
        masterComp.attack.setValueAtTime(0.012, ctx.currentTime);
        masterComp.release.setValueAtTime(0.22, ctx.currentTime);
        masterComp.connect(ctx.destination);
      }

      master = ctx.createGain();
      master.gain.setValueAtTime(0.0005, ctx.currentTime);
      // Bring up the first key even if the entry tap also unlocks audio.
      master.gain.setTargetAtTime(muted ? 0.0005 : 0.78, ctx.currentTime, 0.18);

      // Dedicated zero-latency warm analog foley bus so every pop, crackle, and click sounds velvety
      uiFxBus = ctx.createGain();
      uiFxBus.gain.setValueAtTime(muted ? 0.0001 : 0.94, ctx.currentTime);
      uiFxWarmShelf = ctx.createBiquadFilter();
      uiFxWarmShelf.type = "highshelf";
      uiFxWarmShelf.frequency.setValueAtTime(6500, ctx.currentTime);
      uiFxWarmShelf.gain.setValueAtTime(-2.5, ctx.currentTime);
      uiFxBus.connect(uiFxWarmShelf);
      uiFxWarmShelf.connect(masterComp || ctx.destination);

      typewriterBuffers = buildTypewriterBuffers(ctx);
      crackleGrainBuf = buildCrackleGrainBuffer(ctx);

      grainBus = ctx.createGain();
      grainBus.gain.value = 0.85;
      var dL = ctx.createDelay(1.5);
      var dR = ctx.createDelay(1.5);
      dL.delayTime.value = 0.27;
      dR.delayTime.value = 0.43;

      var grainLfo = ctx.createOscillator();
      grainLfo.frequency.value = 0.24;
      var grainLfoG = ctx.createGain();
      grainLfoG.gain.value = 0.013;
      grainLfo.connect(grainLfoG);
      grainLfoG.connect(dL.delayTime);
      grainLfo.start();

      var fb = ctx.createGain();
      fb.gain.value = 0.44;
      var shimmerBP = ctx.createBiquadFilter();
      shimmerBP.type = "bandpass";
      shimmerBP.frequency.value = 1420;
      shimmerBP.Q.value = 0.82;

      grainBus.connect(dL);
      dL.connect(dR);
      dR.connect(shimmerBP);
      shimmerBP.connect(fb);
      fb.connect(dL);
      shimmerBP.connect(master);

      velvetConvolver = ctx.createConvolver();
      velvetConvolver.buffer = buildVelvetImpulseBuffer(ctx);

      playDryOut = ctx.createGain();
      playHallOut = ctx.createGain();
      playGrainOut = ctx.createGain();
      syncPlayMacros();

      playDryOut.connect(master);
      velvetConvolver.connect(playHallOut);
      playHallOut.connect(master);
      playGrainOut.connect(grainBus);
      playGrainOut.connect(velvetConvolver);

      // Intro Indie-Synth Bus & Analog Tape-Wow LFO
      introBus = ctx.createGain();
      introBus.gain.setValueAtTime(introDesired ? 0.66 * introLevel : 0.0001, ctx.currentTime);
      introDryOut = ctx.createGain();
      introDryOut.gain.value = 0.90;
      introKeys = ctx.createGain();
      introKeys.gain.value = 1.16;
      introKeys.connect(introBus);
      addTapeReturns(introKeys, introBus);
      introHallSend = ctx.createGain();
      introHallSend.gain.value = 0.44;
      introGrainSend = ctx.createGain();
      introGrainSend.gain.value = 0.22;

      introBus.connect(introDryOut);
      introDryOut.connect(master);
      introBus.connect(introHallSend);
      introHallSend.connect(velvetConvolver);
      introBus.connect(introGrainSend);
      introGrainSend.connect(grainBus);

      introTapeLfo = ctx.createOscillator();
      introTapeLfo.type = "sine";
      introTapeLfo.frequency.value = 0.42;
      introTapeLfo.start();

      var nLen = Math.floor(ctx.sampleRate * 0.5);
      introNoiseBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
      var nData = introNoiseBuf.getChannelData(0);
      for (var ni = 0; ni < nLen; ni++) {
        nData[ni] = Math.random() * 2 - 1;
      }

      // Subtle warm analog cassette air floor while intro is active
      introAirGain = ctx.createGain();
      introAirGain.gain.setValueAtTime(introDesired ? 0.018 * introLevel : 0.0001, ctx.currentTime);
      var airSrc = ctx.createBufferSource();
      airSrc.buffer = introNoiseBuf;
      airSrc.loop = true;
      var airFilt = ctx.createBiquadFilter();
      airFilt.type = "bandpass";
      airFilt.frequency.value = 640;
      airFilt.Q.value = 0.65;
      airSrc.connect(airFilt);
      airFilt.connect(introAirGain);
      introAirGain.connect(master);
      airSrc.start();

      master.connect(masterComp || ctx.destination);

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

      // Gentle, non-tonal, non-repeating 7.5s seamless stereo nocturnal open-air ambiance
      // (Warm 290 Hz lowpass with 16-second slow organic breath; zero high pitch, zero repeating notes)
      fieldAirGain = ctx.createGain();
      fieldAirGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      var airDur = 7.5;
      var airSamples = Math.floor(ctx.sampleRate * airDur);
      var airRawL = new Float32Array(airSamples * 2);
      var airRawR = new Float32Array(airSamples * 2);
      var brL = 0;
      var brR = 0;
      for (var ai = 0; ai < airSamples * 2; ai++) {
        brL = clamp(brL * 0.986 + (Math.random() * 2 - 1) * 0.042, -0.95, 0.95);
        brR = clamp(brR * 0.986 + (Math.random() * 2 - 1) * 0.042, -0.95, 0.95);
        airRawL[ai] = brL * 0.55;
        airRawR[ai] = brR * 0.55;
      }
      var fieldAirBuf = ctx.createBuffer(2, airSamples, ctx.sampleRate);
      var faL = fieldAirBuf.getChannelData(0);
      var faR = fieldAirBuf.getChannelData(1);
      for (var fi = 0; fi < airSamples; fi++) {
        var xf = fi / airSamples;
        // Seamless equal-power crossfade loop so there is zero seam or detectable repeat
        var wA = Math.sin(xf * Math.PI * 0.5);
        var wB = Math.cos(xf * Math.PI * 0.5);
        faL[fi] = airRawL[fi] * wA + airRawL[fi + airSamples] * wB;
        faR[fi] = airRawR[fi] * wA + airRawR[fi + airSamples] * wB;
      }
      var fieldAirSrc = ctx.createBufferSource();
      fieldAirSrc.buffer = fieldAirBuf;
      fieldAirSrc.loop = true;
      var fieldAirLP = ctx.createBiquadFilter();
      fieldAirLP.type = "lowpass";
      fieldAirLP.frequency.value = 310;
      fieldAirLP.Q.value = 0.6;
      var fieldAirLfo = ctx.createOscillator();
      fieldAirLfo.type = "sine";
      fieldAirLfo.frequency.value = 0.062; // 16.1-second slow wind breath
      var fieldAirLfoG = ctx.createGain();
      fieldAirLfoG.gain.value = 85;
      fieldAirLfo.connect(fieldAirLfoG);
      fieldAirLfoG.connect(fieldAirLP.frequency);
      fieldAirLfo.start();
      fieldAirSrc.connect(fieldAirLP);
      fieldAirLP.connect(fieldAirGain);
      fieldAirGain.connect(master);
      fieldAirSrc.start();

      // Unlocked Secret-Show Live Set Tape Bus (routed to dry master + Velvet Hall + Microcosm Grain)
      liveTapeBus = ctx.createGain();
      liveTapeBus.gain.setValueAtTime(0.0001, ctx.currentTime);
      var tapeDry = ctx.createGain();
      tapeDry.gain.value = 0.78;
      var tapeHall = ctx.createGain();
      tapeHall.gain.value = 0.48;
      var tapeGrain = ctx.createGain();
      tapeGrain.gain.value = 0.26;
      liveTapeBus.connect(tapeDry);
      tapeDry.connect(master);
      liveTapeBus.connect(tapeHall);
      tapeHall.connect(velvetConvolver);
      liveTapeBus.connect(tapeGrain);
      tapeGrain.connect(grainBus);

      started = true;
      notifyAudioState();
      if (pendingRawBlobs.size > 0) {
        pendingRawBlobs.forEach(function (blob, dropId) {
          decodeAudioBlob(blob).then(function (buf) {
            if (buf) registerDropAudioBuffer(dropId, buf);
          }).catch(function () {});
        });
        pendingRawBlobs.clear();
      }
      if (ctx.state === "running" && introDesired) {
        startIntroSchedulerIfReady();
      }
    }

    function unlockFromGesture() {
      configureIosPlaybackSession();
      if (!started) {
        init();
      }
      if (!ctx) return;
      if (ctx.state !== "running") {
        // 1-sample silent buffer wake-up ensures iOS Safari immediately routes hardware playback
        try {
          var wakeBuf = ctx.createBuffer(1, 1, ctx.sampleRate);
          var wakeSrc = ctx.createBufferSource();
          wakeSrc.buffer = wakeBuf;
          wakeSrc.connect(ctx.destination);
          wakeSrc.start(0);
        } catch (_) {}
        ctx.resume().then(function () {
          notifyAudioState();
          if (introDesired) startIntroSchedulerIfReady();
        }).catch(function () {});
      } else {
        if (!unlockedOnce) notifyAudioState();
        if (introDesired && introTimerId === null) startIntroSchedulerIfReady();
      }
    }

    function resumeIfInterrupted() {
      if (started && ctx && (ctx.state === "suspended" || ctx.state === "interrupted")) {
        configureIosPlaybackSession();
        ctx.resume().then(function () {
          notifyAudioState();
          if (introDesired) startIntroSchedulerIfReady();
        }).catch(function () {});
      }
    }

    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") resumeIfInterrupted();
    });
    window.addEventListener("pageshow", resumeIfInterrupted);
    window.addEventListener("pointerdown", resumeIfInterrupted, { passive: true });

    function syncPlayMacros() {
      if (!ctx || !playDryOut) return;
      var now = ctx.currentTime;
      playDryOut.gain.setTargetAtTime(0.46 - playSpaceAmt * 0.16, now, 0.06);
      playHallOut.gain.setTargetAtTime(0.18 + playSpaceAmt * 0.95, now, 0.06);
      playGrainOut.gain.setTargetAtTime(0.08 + playGrainAmt * 0.85, now, 0.06);
    }

    function startLiveNote(voiceKey, degreeIdx, yNorm) {
      if (!started) init();
      if (!ctx) return;
      if (activeNotes.has(voiceKey)) {
        updateLiveNote(voiceKey, yNorm);
        return;
      }

      var deg = RIBBON_DEGREES[clamp(degreeIdx, 0, RIBBON_DEGREES.length - 1)];
      var baseFreq = deg.freq * Math.pow(2, playOctave);
      var now = ctx.currentTime;
      var y = clamp(yNorm === undefined ? 0.58 : yNorm, 0.05, 1.0);

      var filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      var cutoff = 280 + Math.pow(y, 1.45) * 3500;
      filter.frequency.setValueAtTime(cutoff, now);
      filter.Q.setValueAtTime(playVoicePreset === "glass" ? 2.6 : 1.35, now);

      var panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (panner) {
        panner.pan.setValueAtTime(((degreeIdx / 6) - 0.5) * 0.52, now);
      }

      var env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);

      if (panner) {
        filter.connect(panner);
        panner.connect(env);
      } else {
        filter.connect(env);
      }
      env.connect(playDryOut);
      env.connect(velvetConvolver);
      env.connect(playGrainOut);

      var oscs = [];
      var auxNodes = [];

      if (playVoicePreset === "pad") {
        // Even a very short tap gets a soft key attack before the pad swells.
        strikeNote(playDryOut, baseFreq, now, 0.11 + 0.14 * y, (degreeIdx - 3) * 0.085, false);
        [
          { type: "triangle", mult: 1.0,    gain: 0.20 },
          { type: "sawtooth", mult: 0.9962, gain: 0.10 },
          { type: "triangle", mult: 1.0038, gain: 0.12 },
          { type: "sine",     mult: 0.5,    gain: 0.13 },
          { type: "sine",     mult: 2.0,    gain: 0.05 * y }
        ].forEach(function (sp) {
          var o = ctx.createOscillator();
          o.type = sp.type;
          o.frequency.setValueAtTime(baseFreq * sp.mult, now);
          var g = ctx.createGain();
          g.gain.setValueAtTime(sp.gain, now);
          o.connect(g);
          g.connect(filter);
          o.start(now);
          oscs.push(o);
          auxNodes.push(g);
        });
        env.gain.linearRampToValueAtTime(0.29, now + 0.35);
      } else if (playVoicePreset === "glass") {
        var vib = ctx.createOscillator();
        vib.frequency.setValueAtTime(4.7, now);
        var vibG = ctx.createGain();
        vibG.gain.setValueAtTime(0.01, now);
        vibG.gain.linearRampToValueAtTime(baseFreq * 0.0075, now + 0.55);
        vib.connect(vibG);
        vib.start(now);
        oscs.push(vib);
        auxNodes.push(vibG);

        [
          { type: "sawtooth", mult: 1.0, gain: 0.13 },
          { type: "sine",     mult: 2.0, gain: 0.14 },
          { type: "sine",     mult: 3.0, gain: 0.055 }
        ].forEach(function (sp) {
          var o = ctx.createOscillator();
          o.type = sp.type;
          o.frequency.setValueAtTime(baseFreq * sp.mult, now);
          vibG.connect(o.frequency);
          var g = ctx.createGain();
          g.gain.setValueAtTime(sp.gain, now);
          o.connect(g);
          g.connect(filter);
          o.start(now);
          oscs.push(o);
          auxNodes.push(g);
        });
        env.gain.exponentialRampToValueAtTime(0.30, now + 0.42);
      } else {
        [
          { type: "triangle", mult: 1.0,   gain: 0.24 },
          { type: "sine",     mult: 2.0,   gain: 0.12 },
          { type: "sine",     mult: 2.997, gain: 0.05 }
        ].forEach(function (sp) {
          var o = ctx.createOscillator();
          o.type = sp.type;
          o.frequency.setValueAtTime(baseFreq * sp.mult, now);
          var g = ctx.createGain();
          g.gain.setValueAtTime(sp.gain, now);
          o.connect(g);
          g.connect(filter);
          o.start(now);
          oscs.push(o);
          auxNodes.push(g);
        });
        env.gain.exponentialRampToValueAtTime(0.38, now + 0.025);
        env.gain.setTargetAtTime(0.11 + playGrainAmt * 0.10, now + 0.035, 0.26);
        spawnMicroGrain(baseFreq, y, degreeIdx);
      }

      activeNotes.set(voiceKey, {
        degreeIdx: degreeIdx,
        baseFreq: baseFreq,
        yNorm: y,
        filter: filter,
        panner: panner,
        env: env,
        oscs: oscs,
        auxNodes: auxNodes
      });
    }

    function updateLiveNote(voiceKey, yNorm, tiltShimmer) {
      if (!ctx) return;
      var v = activeNotes.get(voiceKey);
      if (!v) return;
      var y = clamp(yNorm, 0.05, 1.0);
      v.yNorm = y;
      var tiltBoost = (tiltShimmer === undefined ? 0.5 : tiltShimmer) - 0.5;
      var effY = clamp(y + tiltBoost * 0.25, 0.05, 1.0);
      var cutoff = 260 + Math.pow(effY, 1.45) * 3800;
      v.filter.frequency.setTargetAtTime(cutoff, ctx.currentTime, 0.045);
    }

    function stopLiveNote(voiceKey) {
      if (!ctx) return;
      var v = activeNotes.get(voiceKey);
      if (!v) return;
      activeNotes.delete(voiceKey);

      var now = ctx.currentTime;
      var rel = playVoicePreset === "glass" ? 1.55 : playVoicePreset === "pad" ? 1.25 : 0.95;
      try {
        v.env.gain.cancelScheduledValues(now);
        v.env.gain.setValueAtTime(Math.max(0.0001, v.env.gain.value), now);
        v.env.gain.exponentialRampToValueAtTime(0.0001, now + rel);
      } catch (_) {}

      setTimeout(function () {
        v.oscs.forEach(function (o) {
          try { o.stop(); o.disconnect(); } catch (_) {}
        });
        v.auxNodes.forEach(function (n) {
          try { n.disconnect(); } catch (_) {}
        });
        try { v.filter.disconnect(); } catch (_) {}
        if (v.panner) {
          try { v.panner.disconnect(); } catch (_) {}
        }
        try { v.env.disconnect(); } catch (_) {}
      }, Math.round((rel + 0.12) * 1000));
    }

    function stopAllLiveNotes() {
      Array.from(activeNotes.keys()).forEach(stopLiveNote);
    }

    // Spatial playback for location-based tape loops
    function playSpatialGhostNote(degreeIdx, yNorm, preset, gainScale, panVal) {
      if (!started || !ctx || muted || gainScale < 0.02) return;
      var deg = RIBBON_DEGREES[clamp(degreeIdx, 0, RIBBON_DEGREES.length - 1)];
      var freq = deg.freq * 2; // Shimmering upper register so tape loops float above bass pads
      var now = ctx.currentTime;
      if (preset === "pad") {
        strikeNote(playDryOut, freq / 2, now, (0.11 + 0.14 * yNorm) * gainScale, panVal, false);
      }
      var dur = preset === "glass" ? 1.15 : 0.78;

      var o1 = ctx.createOscillator();
      var o2 = ctx.createOscillator();
      o1.type = preset === "glass" ? "sine" : "triangle";
      o2.type = "sine";
      o1.frequency.setValueAtTime(freq, now);
      o2.frequency.setValueAtTime(freq * 1.4983, now);

      var lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(520 + clamp(yNorm, 0.1, 1) * 2400, now);

      var g = ctx.createGain();
      var peak = clamp(gainScale * 0.12, 0.005, 0.14);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + (preset === "glass" ? 0.22 : 0.035));
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      var g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.28, now);
      o1.connect(lp);
      o2.connect(g2);
      g2.connect(lp);
      lp.connect(g);

      if (ctx.createStereoPanner) {
        var pan = ctx.createStereoPanner();
        pan.pan.setValueAtTime(clamp(panVal || 0, -0.92, 0.92), now);
        g.connect(pan);
        if (velvetConvolver) pan.connect(velvetConvolver);
        pan.connect(grainBus);
        setTimeout(function () {
          try { o1.disconnect(); o2.disconnect(); g2.disconnect(); lp.disconnect(); g.disconnect(); pan.disconnect(); } catch (_) {}
        }, Math.round((dur + 0.1) * 1000));
      } else {
        if (velvetConvolver) g.connect(velvetConvolver);
        g.connect(grainBus);
        setTimeout(function () {
          try { o1.disconnect(); o2.disconnect(); g2.disconnect(); lp.disconnect(); g.disconnect(); } catch (_) {}
        }, Math.round((dur + 0.1) * 1000));
      }

      o1.start(now);
      o2.start(now);
      o1.stop(now + dur + 0.04);
      o2.stop(now + dur + 0.04);
    }

    // Soft, gradual welcoming breath swell when crossing into an area (never piercing!)
    function playWelcomeBreath(freqs) {
      if (!started) init();
      if (!ctx || muted) return;
      var now = ctx.currentTime;
      freqs.forEach(function (f, i) {
        var o = ctx.createOscillator();
        o.type = "sine";
        o.frequency.setValueAtTime(f, now + i * 0.12);
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now + i * 0.12);
        // Slow 0.45s breath swell in + long 1.7s tail into Velvet Hall
        g.gain.linearRampToValueAtTime(0.065, now + i * 0.12 + 0.45);
        g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.12 + 1.85);
        o.connect(g);
        if (velvetConvolver) g.connect(velvetConvolver);
        g.connect(grainBus);
        o.start(now + i * 0.12);
        o.stop(now + i * 0.12 + 1.92);
      });
    }

    function spawnMicroGrain(baseFreq, yNorm, degreeIdx) {
      if (!ctx || muted || playGrainAmt < 0.04) return;
      var now = ctx.currentTime;
      var ratios = yNorm > 0.62 ? [1.0, 2.0, 2.0, 1.4983, 3.0] : [1.0, 2.0, 1.4983, 0.5];
      var mult = ratios[Math.floor(Math.random() * ratios.length)];
      var freq = clamp(baseFreq * mult, 95, 3600);
      var dur = 0.11 + Math.random() * 0.13;

      var osc = ctx.createOscillator();
      osc.type = Math.random() > 0.35 ? "sine" : "triangle";
      osc.frequency.setValueAtTime(freq * (1 + (Math.random() - 0.5) * 0.005), now);

      var gEnv = ctx.createGain();
      var peak = (0.035 + playGrainAmt * 0.095) * (0.65 + yNorm * 0.5);
      gEnv.gain.setValueAtTime(0.0001, now);
      gEnv.gain.linearRampToValueAtTime(peak, now + dur * 0.42);
      gEnv.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      if (ctx.createStereoPanner) {
        var pan = ctx.createStereoPanner();
        var centerBias = ((degreeIdx || 3) / 6 - 0.5) * 0.35;
        pan.pan.setValueAtTime(clamp(centerBias + (Math.random() * 2 - 1) * 0.78, -0.95, 0.95), now);
        osc.connect(gEnv);
        gEnv.connect(pan);
        pan.connect(velvetConvolver);
        pan.connect(grainBus);
        setTimeout(function () {
          try { osc.disconnect(); gEnv.disconnect(); pan.disconnect(); } catch (_) {}
        }, Math.round((dur + 0.08) * 1000));
      } else {
        osc.connect(gEnv);
        gEnv.connect(velvetConvolver);
        gEnv.connect(grainBus);
        setTimeout(function () {
          try { osc.disconnect(); gEnv.disconnect(); } catch (_) {}
        }, Math.round((dur + 0.08) * 1000));
      }

      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    function stepGranularCloud(dt, tiltNorm) {
      if (!started || !ctx || activeNotes.size === 0) return;
      activeNotes.forEach(function (v, k) {
        updateLiveNote(k, v.yNorm, tiltNorm);
      });
      if (playGrainAmt < 0.05) return;
      grainClock += dt;
      var interval = lerp(0.18, 0.042, playGrainAmt);
      if (grainClock >= interval) {
        grainClock = 0;
        var list = Array.from(activeNotes.values());
        var pick = list[Math.floor(Math.random() * list.length)];
        if (pick) {
          spawnMicroGrain(pick.baseFreq, pick.yNorm, pick.degreeIdx);
        }
      }
    }

    // --- Custom Recorded / Uploaded Audio Buffer Decoding & Auditioning ---
    function stopAudition() {
      if (!activeAudition) return;
      var cur = activeAudition;
      activeAudition = null;
      if (cur.timer) clearTimeout(cur.timer);
      if (ctx && cur.gain) {
        try {
          var now = ctx.currentTime;
          cur.gain.gain.cancelScheduledValues(now);
          cur.gain.gain.setTargetAtTime(0.0001, now, 0.03);
        } catch (_) {}
      }
      setTimeout(function () {
        try { cur.src.stop(); cur.src.disconnect(); cur.gain.disconnect(); } catch (_) {}
      }, 110);
      if (typeof cur.onState === "function") cur.onState(false);
    }

    function toggleAuditionBuffer(audioBuffer, onState) {
      if (!audioBuffer) return;
      if (activeAudition) {
        var wasSame = activeAudition.buffer === audioBuffer;
        stopAudition();
        if (wasSame) return;
      }
      unlockFromGesture();
      if (!ctx) return;

      var now = ctx.currentTime;
      var src = ctx.createBufferSource();
      src.buffer = audioBuffer;
      src.loop = true;
      var g = ctx.createGain();
      var rawDur = Number(audioBuffer.duration) || 4.0;
      var previewDur = rawDur < 4.0 ? 4.0 : Math.min(rawDur, 12.0);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.72, now + 0.045);
      g.gain.setValueAtTime(0.72, now + previewDur - 0.22);
      g.gain.exponentialRampToValueAtTime(0.0001, now + previewDur);

      src.connect(g);
      g.connect(master);
      if (velvetConvolver) {
        var hallTap = ctx.createGain();
        hallTap.gain.setValueAtTime(0.18, now);
        g.connect(hallTap);
        hallTap.connect(velvetConvolver);
      }

      var rec = { buffer: audioBuffer, src: src, gain: g, onState: onState, timer: null };
      activeAudition = rec;
      if (typeof onState === "function") onState(true);

      rec.timer = setTimeout(function () {
        if (activeAudition === rec) stopAudition();
      }, Math.round(previewDur * 1000) + 60);

      src.onended = function () {
        if (activeAudition === rec) stopAudition();
      };
      src.start(now, 0, previewDur + 0.04);
    }

    // --- Interactive Drop Studio Live Audition Bus (Synth, Mic & Audio Files through Live FX) ---
    var dropStudio = null;

    function stopDropStudioPreview() {
      if (!dropStudio) return;
      var st = dropStudio;
      dropStudio = null;
      if (st.pluckTimer !== null) {
        clearInterval(st.pluckTimer);
        st.pluckTimer = null;
      }
      if (st.shimmerTimer !== null) {
        clearInterval(st.shimmerTimer);
        st.shimmerTimer = null;
      }
      if (ctx && st.outGain) {
        try {
          var now = ctx.currentTime;
          st.outGain.gain.cancelScheduledValues(now);
          st.outGain.gain.setTargetAtTime(0.0001, now, 0.045);
        } catch (_) {}
      }
      setTimeout(function () {
        st.nodes.forEach(function (n) {
          try { if (typeof n.stop === "function") n.stop(); } catch (_) {}
          try { if (typeof n.disconnect === "function") n.disconnect(); } catch (_) {}
        });
      }, 180);
      if (typeof st.onState === "function") st.onState(false);
    }

    function updateDropStudioFx(warmthPct, spacePct) {
      if (!dropStudio || !ctx) return;
      var wNorm = clamp((Number(warmthPct) || 0) / 100, 0, 1);
      var sNorm = clamp((Number(spacePct) || 0) / 100, 0, 1);
      dropStudio.warmth = wNorm;
      dropStudio.space = sNorm;
      var now = ctx.currentTime;
      // Exponential perceptual lowpass filter sweep: 320 Hz (deep warm velvet) -> 11,500 Hz (crystalline open air)
      var cutoff = 320 * Math.pow(36, wNorm);
      dropStudio.filter.frequency.setTargetAtTime(cutoff, now, 0.04);
      dropStudio.filter.Q.setTargetAtTime(0.75 + (1 - wNorm) * 1.9, now, 0.06);
      // Wet velvet hall reverb send + subtle dry balance so dialing Space feels lush & wide
      if (dropStudio.wetGain) {
        dropStudio.wetGain.gain.setTargetAtTime(0.04 + sNorm * 0.88, now, 0.05);
      }
      if (dropStudio.dryGain) {
        dropStudio.dryGain.gain.setTargetAtTime(lerp(0.86, 0.56, sNorm), now, 0.05);
      }
    }

    function startDropStudioPreview(opts) {
      stopAudition();
      stopDropStudioPreview();
      unlockFromGesture();
      if (!ctx || !master) return false;

      var mode = opts && opts.mode === "buffer" ? "buffer" : "synth";
      if (mode === "buffer" && (!opts || !opts.buffer)) return false;

      var now = ctx.currentTime;
      var filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      var dryGain = ctx.createGain();
      var wetGain = ctx.createGain();
      var outGain = ctx.createGain();
      outGain.gain.setValueAtTime(0.0001, now);
      outGain.gain.linearRampToValueAtTime(0.72, now + 0.14);

      filter.connect(dryGain);
      dryGain.connect(outGain);
      if (velvetConvolver) {
        filter.connect(wetGain);
        wetGain.connect(velvetConvolver);
      }
      outGain.connect(master);

      var nodes = [filter, dryGain, wetGain, outGain];
      var st = {
        mode: mode,
        stem: (opts && opts.stem) || "pad",
        buffer: (opts && opts.buffer) || null,
        filter: filter,
        dryGain: dryGain,
        wetGain: wetGain,
        outGain: outGain,
        nodes: nodes,
        warmth: 0.72,
        space: 0.48,
        pluckTimer: null,
        shimmerTimer: null,
        onState: opts && opts.onState
      };

      if (mode === "buffer") {
        var src = ctx.createBufferSource();
        src.buffer = opts.buffer;
        src.loop = true;
        src.connect(filter);
        src.start(now);
        nodes.push(src);
      } else {
        var stem = st.stem;
        if (stem === "pluck") {
          // Crystalline D Maj9 bell/kalimba live loop so user hears filter & space immediately
          var pluckScale = [293.66, 369.99, 440.0, 554.37, 659.25, 587.33];
          var stepIdx = 0;
          function strikeBell() {
            if (dropStudio !== st || !ctx) return;
            var t0 = ctx.currentTime;
            var f = pluckScale[stepIdx % pluckScale.length];
            stepIdx++;
            var o1 = ctx.createOscillator();
            var o2 = ctx.createOscillator();
            var eg = ctx.createGain();
            o1.type = "triangle";
            o2.type = "sine";
            o1.frequency.setValueAtTime(f, t0);
            o2.frequency.setValueAtTime(f * 2.002, t0);
            eg.gain.setValueAtTime(0.0001, t0);
            eg.gain.linearRampToValueAtTime(0.24, t0 + 0.015);
            eg.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.35);
            o1.connect(eg);
            o2.connect(eg);
            eg.connect(filter);
            o1.start(t0);
            o2.start(t0);
            o1.stop(t0 + 1.45);
            o2.stop(t0 + 1.45);
          }
          strikeBell();
          st.pluckTimer = setInterval(strikeBell, 680);
        } else {
          // Warm sustained harmonic voice matching Pad, Bowed Violin, or Wind Choir
          var freqs = stem === "violin"
            ? [293.66, 440.0, 587.33]
            : stem === "voice"
              ? [220.0, 277.18, 329.63, 440.0]
              : [146.83, 220.0, 293.66, 369.99];
          var oscType = stem === "violin" ? "sawtooth" : stem === "voice" ? "triangle" : "sawtooth";
          var vibOsc = ctx.createOscillator();
          var vibGain = ctx.createGain();
          vibOsc.frequency.setValueAtTime(stem === "violin" ? 5.1 : 0.38, now);
          vibGain.gain.setValueAtTime(stem === "violin" ? 2.4 : 0.9, now);
          vibOsc.connect(vibGain);
          vibOsc.start(now);
          nodes.push(vibOsc, vibGain);

          freqs.forEach(function (fr, idx) {
            var o = ctx.createOscillator();
            var og = ctx.createGain();
            o.type = idx === 0 && stem === "pad" ? "triangle" : oscType;
            o.frequency.setValueAtTime(fr, now);
            o.detune.setValueAtTime((idx - 1.5) * (stem === "voice" ? 7.5 : 5.2), now);
            vibGain.connect(o.frequency);
            og.gain.setValueAtTime((stem === "violin" ? 0.085 : 0.115) / (1 + idx * 0.15), now);
            o.connect(og);
            og.connect(filter);
            o.start(now);
            nodes.push(o, og);
          });
        }
      }

      // Micro-granular crystalline shimmer spores triggered softly when Space & Grain > 24%
      var shimmerNotes = [587.33, 659.25, 739.99, 880.0, 1108.73];
      st.shimmerTimer = setInterval(function () {
        if (dropStudio !== st || !ctx || st.space < 0.24) return;
        var t0 = ctx.currentTime;
        var f = shimmerNotes[Math.floor(Math.random() * shimmerNotes.length)];
        var gOsc = ctx.createOscillator();
        var gEnv = ctx.createGain();
        gOsc.type = "sine";
        gOsc.frequency.setValueAtTime(f, t0);
        var amp = (st.space - 0.20) * 0.095 * (0.45 + 0.55 * st.warmth);
        gEnv.gain.setValueAtTime(0.0001, t0);
        gEnv.gain.linearRampToValueAtTime(amp, t0 + 0.06);
        gEnv.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.42);
        gOsc.connect(gEnv);
        gEnv.connect(filter);
        gOsc.start(t0);
        gOsc.stop(t0 + 0.48);
      }, 340);

      dropStudio = st;
      updateDropStudioFx(opts && opts.warmth !== undefined ? opts.warmth : 72, opts && opts.space !== undefined ? opts.space : 48);
      if (typeof st.onState === "function") st.onState(true);
      return true;
    }

    function isDropStudioPlaying() {
      return Boolean(dropStudio);
    }

    function decodeAudioBlob(blob) {
      if (!blob || typeof blob.arrayBuffer !== "function") {
        return Promise.reject(new Error("Invalid audio blob"));
      }
      if (!started) init();
      if (!ctx) return Promise.reject(new Error("AudioContext unavailable"));
      return blob.arrayBuffer().then(function (ab) {
        return new Promise(function (resolve, reject) {
          try {
            var p = ctx.decodeAudioData(
              ab.slice(0),
              function (decoded) { resolve(decoded); },
              function (err) { reject(err || new Error("Audio decode failed")); }
            );
            if (p && typeof p.then === "function") {
              p.then(resolve).catch(reject);
            }
          } catch (e) {
            reject(e);
          }
        });
      });
    }

    function attachCustomBufferToVoice(v, audioBuffer) {
      if (!ctx || !v || !audioBuffer) return;
      if (v.bufferSource) {
        try { v.bufferSource.stop(); v.bufferSource.disconnect(); } catch (_) {}
      }
      if (v.oscList && v.oscList.length) {
        v.oscList.forEach(function (o) {
          try { o.stop(); o.disconnect(); } catch (_) {}
        });
        v.oscList = [];
      }
      var bufSrc = ctx.createBufferSource();
      bufSrc.buffer = audioBuffer;
      bufSrc.loop = true;
      var bufGain = ctx.createGain();
      bufGain.gain.value = 0.88;
      bufSrc.connect(bufGain);
      bufGain.connect(v.filter);
      bufSrc.start();
      v.bufferSource = bufSrc;
    }

    function registerDropAudioBuffer(dropId, audioBuffer) {
      if (!dropId || !audioBuffer) return;
      var key = String(dropId);
      customBuffers.set(key, audioBuffer);
      if (dropVoices.has(key)) {
        attachCustomBufferToVoice(dropVoices.get(key), audioBuffer);
      }
    }

    function queueRawAudioBlob(dropId, blob) {
      if (!dropId || !blob) return;
      var key = String(dropId);
      if (started && ctx) {
        decodeAudioBlob(blob).then(function (buf) {
          if (buf) registerDropAudioBuffer(key, buf);
        }).catch(function () {});
      } else {
        pendingRawBlobs.set(key, blob);
      }
    }

    // --- Unlocked Show Reward: "Blanket Set in the Woods" Live Set Tape Player ---
    var TAPE_STEP_SEC = 60 / 76 / 2; // 76 BPM intimate eighth-note fingerpicking grid
    var TAPE_BARS = [
      {
        // I: Dadd9 (open D acoustic guitar tuning)
        pad: [146.83, 220.00, 293.66, 369.99],
        pick: [146.83, 220.00, 293.66, 369.99, 329.63, 293.66, 220.00, 369.99],
        violinFreq: 587.33,
        violinTo: 554.37
      },
      {
        // IV: G6(add9)
        pad: [98.00, 196.00, 246.94, 329.63],
        pick: [98.00, 196.00, 246.94, 329.63, 369.99, 329.63, 246.94, 293.66],
        violinFreq: 493.88,
        violinTo: 440.00
      },
      {
        // vi: Bm11
        pad: [123.47, 185.00, 246.94, 329.63],
        pick: [123.47, 185.00, 293.66, 369.99, 329.63, 293.66, 185.00, 246.94],
        violinFreq: 369.99,
        violinTo: 440.00
      },
      {
        // V: A6sus4 -> Aadd9
        pad: [110.00, 164.81, 220.00, 293.66],
        pick: [110.00, 220.00, 293.66, 329.63, 277.18, 220.00, 329.63, 277.18],
        violinFreq: 440.00,
        violinTo: 369.99
      }
    ];

    function notifyTapeState() {
      if (typeof onTapeStateHook === "function") {
        onTapeStateHook(liveTapeActive);
      }
    }

    function scheduleTapeGuitarPluck(freq, time, accent, panPos) {
      if (!ctx || !liveTapeBus) return;
      var dur = TAPE_STEP_SEC * (accent ? 2.6 : 2.1);
      var lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.Q.setValueAtTime(1.45, time);
      lp.frequency.setValueAtTime(accent ? 2150 : 1620, time);
      lp.frequency.exponentialRampToValueAtTime(340, time + dur);

      var g = ctx.createGain();
      var peak = accent ? 0.145 : 0.105;
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(peak, time + 0.009);
      g.gain.exponentialRampToValueAtTime(0.0001, time + dur);

      var o1 = ctx.createOscillator();
      o1.type = "triangle";
      o1.frequency.setValueAtTime(freq, time);
      var o2 = ctx.createOscillator();
      o2.type = "sawtooth";
      o2.frequency.setValueAtTime(freq * 1.0016, time);
      var g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.26, time);
      o2.connect(g2);

      o1.connect(lp);
      g2.connect(lp);

      if (ctx.createStereoPanner) {
        var pan = ctx.createStereoPanner();
        pan.pan.setValueAtTime(panPos, time);
        lp.connect(pan);
        pan.connect(g);
      } else {
        lp.connect(g);
      }
      g.connect(liveTapeBus);

      o1.start(time);
      o2.start(time);
      o1.stop(time + dur + 0.03);
      o2.stop(time + dur + 0.03);
    }

    function scheduleTapeWarmBlanketPad(freqs, time, durSec) {
      if (!ctx || !liveTapeBus) return;
      var lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(460, time);
      lp.frequency.linearRampToValueAtTime(720, time + durSec * 0.5);
      lp.frequency.linearRampToValueAtTime(420, time + durSec + 0.8);

      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.085, time + 0.65);
      g.gain.setValueAtTime(0.078, time + durSec - 0.25);
      g.gain.exponentialRampToValueAtTime(0.0001, time + durSec + 0.9);
      lp.connect(g);
      g.connect(liveTapeBus);

      for (var i = 0; i < freqs.length; i++) {
        var o = ctx.createOscillator();
        o.type = i === 0 ? "triangle" : "sine";
        o.frequency.setValueAtTime(freqs[i] * (1 + (i - 1.5) * 0.0014), time);
        o.connect(lp);
        o.start(time);
        o.stop(time + durSec + 0.95);
      }
    }

    function scheduleTapeBowedLine(fStart, fEnd, time, durSec) {
      if (!ctx || !liveTapeBus) return;
      var body = ctx.createBiquadFilter();
      body.type = "bandpass";
      body.frequency.setValueAtTime(720, time);
      body.Q.setValueAtTime(1.6, time);

      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, time);
      g.gain.linearRampToValueAtTime(0.056, time + durSec * 0.36);
      g.gain.setValueAtTime(0.050, time + durSec * 0.72);
      g.gain.exponentialRampToValueAtTime(0.0001, time + durSec + 0.45);

      var o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(fStart, time);
      o.frequency.exponentialRampToValueAtTime(fEnd, time + durSec * 0.66);

      var vib = ctx.createOscillator();
      vib.frequency.setValueAtTime(4.6, time);
      var vibG = ctx.createGain();
      vibG.gain.setValueAtTime(2.1, time);
      vib.connect(vibG);
      vibG.connect(o.frequency);

      o.connect(body);
      body.connect(g);
      if (ctx.createStereoPanner) {
        var pan = ctx.createStereoPanner();
        pan.pan.setValueAtTime(0.24, time);
        g.connect(pan);
        pan.connect(liveTapeBus);
      } else {
        g.connect(liveTapeBus);
      }

      vib.start(time);
      o.start(time);
      vib.stop(time + durSec + 0.5);
      o.stop(time + durSec + 0.5);
    }

    function pumpLiveTapeScheduler() {
      if (!started || !ctx || !liveTapeActive || ctx.state !== "running") return;
      var now = ctx.currentTime;
      if (liveTapeNextTime < now - 0.12 || liveTapeNextTime > now + 1.5) {
        liveTapeNextTime = now + 0.04;
      }
      while (liveTapeNextTime < now + 0.24) {
        var barIdx = Math.floor(liveTapeStep / 8) % TAPE_BARS.length;
        var slot = liveTapeStep % 8;
        var bar = TAPE_BARS[barIdx];
        if (slot === 0) {
          scheduleTapeWarmBlanketPad(bar.pad, liveTapeNextTime, TAPE_STEP_SEC * 8);
        }
        if (slot === 2) {
          scheduleTapeBowedLine(bar.violinFreq, bar.violinTo, liveTapeNextTime, TAPE_STEP_SEC * 5.6);
        }
        var pickFreq = bar.pick[slot % bar.pick.length];
        var pan = -0.22 + ((slot % 4) - 1.5) * 0.14;
        var isAccent = slot === 0 || slot === 3;
        scheduleTapeGuitarPluck(pickFreq, liveTapeNextTime, isAccent, pan);
        if (isAccent && typeof onTapePluckHook === "function") {
          (function (bIdx, sl, delayMs) {
            setTimeout(function () {
              if (liveTapeActive && typeof onTapePluckHook === "function") {
                onTapePluckHook(bIdx, sl);
              }
            }, Math.max(0, Math.round(delayMs)));
          })(barIdx, slot, (liveTapeNextTime - now) * 1000);
        }

        liveTapeNextTime += TAPE_STEP_SEC;
        liveTapeStep = (liveTapeStep + 1) % (8 * TAPE_BARS.length);
      }
    }

    function stopLiveSetTape() {
      if (!liveTapeActive && liveTapeTimerId === null) return;
      liveTapeActive = false;
      if (liveTapeTimerId !== null) {
        clearInterval(liveTapeTimerId);
        liveTapeTimerId = null;
      }
      if (ctx && liveTapeBus) {
        var now = ctx.currentTime;
        liveTapeBus.gain.cancelScheduledValues(now);
        liveTapeBus.gain.setTargetAtTime(0.0001, now, 0.18);
      }
      notifyTapeState();
    }

    function toggleLiveSetTape() {
      if (liveTapeActive) {
        stopLiveSetTape();
        return false;
      }
      unlockFromGesture();
      if (!ctx || !liveTapeBus) return false;
      if (muted) setMuted(false);
      liveTapeActive = true;
      liveTapeStep = 0;
      var now = ctx.currentTime;
      liveTapeNextTime = now + 0.05;
      liveTapeBus.gain.cancelScheduledValues(now);
      liveTapeBus.gain.setTargetAtTime(0.84, now, 0.32);
      pumpLiveTapeScheduler();
      if (liveTapeTimerId !== null) clearInterval(liveTapeTimerId);
      liveTapeTimerId = setInterval(pumpLiveTapeScheduler, 80);
      notifyTapeState();
      return true;
    }

    function triggerRainCanopyHarmonic() {
      if (!ctx || muted || !velvetConvolver) return;
      var notes = [587.33, 659.25, 739.99, 880.00, 1108.73, 1174.66];
      var freq = notes[Math.floor(Math.random() * notes.length)];
      var now = ctx.currentTime;
      var dur = 1.05 + Math.random() * 0.45;
      var o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(freq, now);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.025, now + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.connect(g);
      if (ctx.createStereoPanner) {
        var pan = ctx.createStereoPanner();
        pan.pan.setValueAtTime((Math.random() * 2 - 1) * 0.78, now);
        g.connect(pan);
        pan.connect(velvetConvolver);
        pan.connect(grainBus);
      } else {
        g.connect(velvetConvolver);
        g.connect(grainBus);
      }
      o.start(now);
      o.stop(now + dur + 0.04);
    }

    function createVoiceForDrop(drop) {
      if (!ctx) return null;
      var filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 320;
      filter.Q.value = 1.2;

      var panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      var gain = ctx.createGain();
      gain.gain.value = 0.0;

      var grainSend = ctx.createGain();
      grainSend.gain.value = 0.0;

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
      var dropKey = String(drop.id || drop.label);
      var customBuf = customBuffers.get(dropKey);
      var bufferSource = null;

      if (customBuf) {
        // Real recorded voice / guitar / uploaded loop buffer spatialized through filter -> panner -> dB ring gain!
        bufferSource = ctx.createBufferSource();
        bufferSource.buffer = customBuf;
        bufferSource.loop = true;
        var bufGain = ctx.createGain();
        bufGain.gain.value = 0.88;
        bufferSource.connect(bufGain);
        bufGain.connect(filter);
        bufferSource.start();
      } else if (stem === "breeze") {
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
        // Organic breathing tape-pad: slow 0.085 Hz (~11.8s) chorus drift & upper-harmonic swell
        var padLfo = ctx.createOscillator();
        padLfo.type = "sine";
        padLfo.frequency.value = 0.085;
        var padDriftG = ctx.createGain();
        padDriftG.gain.value = 3.2; // subtle +-3.2 cents analog tape wow
        var padSwellG = ctx.createGain();
        padSwellG.gain.value = 0.032;
        padLfo.connect(padDriftG);
        padLfo.connect(padSwellG);
        padLfo.start();

        baseFreqs = [73.42, 110.0, 146.83, 185.0, 329.63];
        baseFreqs.forEach(function (f, idx) {
          var o = ctx.createOscillator();
          o.type = idx < 2 ? "triangle" : "sine";
          o.frequency.value = f * (1 + (idx - 2) * 0.0018);
          if (idx >= 2) padDriftG.connect(o.detune);
          var g = ctx.createGain();
          g.gain.value = idx === 0 ? 0.15 : 0.076;
          if (idx >= 3) padSwellG.connect(g.gain);
          o.connect(g);
          g.connect(filter);
          o.start();
          oscList.push(o);
        });
      } else if (stem === "voice") {
        // Dual counter-moving vowel formants (oo <-> ah <-> eh) for organic wordless choir breathing
        var formantA = ctx.createBiquadFilter();
        formantA.type = "bandpass";
        formantA.frequency.value = 720;
        formantA.Q.value = 2.9;
        var formantB = ctx.createBiquadFilter();
        formantB.type = "bandpass";
        formantB.frequency.value = 1480;
        formantB.Q.value = 3.2;

        var lfoA = ctx.createOscillator();
        lfoA.frequency.value = 0.14;
        var lfoAG = ctx.createGain();
        lfoAG.gain.value = 210;
        lfoA.connect(lfoAG);
        lfoAG.connect(formantA.frequency);
        lfoA.start();

        var lfoB = ctx.createOscillator();
        lfoB.frequency.value = 0.095;
        var lfoBG = ctx.createGain();
        lfoBG.gain.value = -310;
        lfoB.connect(lfoBG);
        lfoBG.connect(formantB.frequency);
        lfoB.start();

        formantA.connect(filter);
        formantB.connect(filter);

        baseFreqs = [220.0, 277.18, 329.63];
        baseFreqs.forEach(function (f, idx) {
          var o = ctx.createOscillator();
          o.type = "sawtooth";
          o.frequency.value = f * (1 + idx * 0.0022);
          var g = ctx.createGain();
          g.gain.value = 0.056;
          o.connect(g);
          g.connect(formantA);
          g.connect(formantB);
          o.start();
          oscList.push(o);
        });
      } else if (stem === "violin") {
        // Expressive slow bow-pressure phrasing swell (0.125 Hz ~ 8s bow stroke) + body resonance
        var body = ctx.createBiquadFilter();
        body.type = "peaking";
        body.frequency.value = 540;
        body.Q.value = 2.2;
        body.gain.value = 5;
        body.connect(filter);

        var bowLfo = ctx.createOscillator();
        bowLfo.type = "sine";
        bowLfo.frequency.value = 0.125;
        var bowSwellG = ctx.createGain();
        bowSwellG.gain.value = 0.032;
        bowLfo.connect(bowSwellG);
        bowLfo.start();

        baseFreqs = [369.99, 554.37, 739.99];
        baseFreqs.forEach(function (f, idx) {
          var o = ctx.createOscillator();
          o.type = idx === 0 ? "sawtooth" : (idx === 1 ? "triangle" : "sine");
          o.frequency.value = f;
          var vib = ctx.createOscillator();
          vib.frequency.value = 4.4 + idx * 0.5;
          var vibG = ctx.createGain();
          vibG.gain.value = idx === 2 ? 1.4 : 2.1;
          vib.connect(vibG);
          vibG.connect(o.frequency);
          vib.start();
          var g = ctx.createGain();
          g.gain.value = idx === 0 ? 0.082 : (idx === 1 ? 0.036 : 0.018);
          if (idx === 0) bowSwellG.connect(g.gain);
          o.connect(g);
          g.connect(body);
          o.start();
          oscList.push(o);
        });
      } else if (stem === "pluck") {
        // Interlocking polyrhythmic felt-kalimba / harmonic bell droplets (gated 100% upstream of filter -> gain)
        baseFreqs = [293.66, 369.99, 440.0, 554.37, 659.25];
        var pulseRates = [0.58, 0.43, 0.71, 0.34, 0.51];
        baseFreqs.forEach(function (f, idx) {
          var o = ctx.createOscillator();
          o.type = idx % 2 === 0 ? "triangle" : "sine";
          o.frequency.value = f;
          var g = ctx.createGain();
          g.gain.value = 0.034;
          var pLfo = ctx.createOscillator();
          pLfo.type = "sine";
          pLfo.frequency.value = pulseRates[idx];
          var pLfoG = ctx.createGain();
          pLfoG.gain.value = 0.032;
          pLfo.connect(pLfoG);
          pLfoG.connect(g.gain);
          pLfo.start();
          o.connect(g);
          g.connect(filter);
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

      var shimmerOsc = ctx.createOscillator();
      shimmerOsc.type = "sine";
      var shimBase = (baseFreqs[0] || 293.66) * 2;
      shimmerOsc.frequency.value = shimBase;
      var shimmerGain = ctx.createGain();
      shimmerGain.gain.value = customBuf ? 0.0 : 0.008;
      shimmerOsc.connect(shimmerGain);
      // Route upstream through filter -> panner -> v.gain so outside a ring it is 100% silent!
      shimmerGain.connect(filter);
      shimmerOsc.start();

      return {
        filter: filter,
        panner: panner,
        gain: gain,
        grainSend: grainSend,
        oscList: oscList,
        baseFreqs: baseFreqs,
        bufferSource: bufferSource,
        shimmerOsc: shimmerOsc,
        shimBase: shimBase,
        shimmerGain: shimmerGain,
        entrySwell: 0.0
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
      if (v.bufferSource) {
        v.bufferSource.playbackRate.setTargetAtTime(clamp(ratio, 0.45, 2.2), now, 0.08);
      }
      for (var i = 0; i < v.oscList.length; i++) {
        v.oscList[i].frequency.setTargetAtTime(v.baseFreqs[i] * ratio, now, 0.08);
      }
      v.shimmerOsc.frequency.setTargetAtTime(v.shimBase * ratio, now, 0.08);

      var gran = clamp(p.granular / 100, 0, 1);
      v.shimmerGain.gain.setTargetAtTime(v.bufferSource ? 0.0 : gran * 0.022, now, 0.09);
      v.filter.Q.setTargetAtTime(0.8 + gran * 2.6, now, 0.1);
    }

    function playChime(freqs, durSec) {
      if (!started) init();
      if (!ctx || muted) return;
      var now = ctx.currentTime;
      freqs.forEach(function (f, i) {
        var o = ctx.createOscillator();
        o.type = "sine";
        o.frequency.setValueAtTime(f, now + i * 0.06);
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, now + i * 0.06);
        g.gain.exponentialRampToValueAtTime(0.085, now + i * 0.06 + 0.06);
        g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.06 + (durSec || 1.0));
        o.connect(g);
        if (velvetConvolver) g.connect(velvetConvolver);
        g.connect(master);
        o.start(now + i * 0.06);
        o.stop(now + i * 0.06 + (durSec || 1.0) + 0.05);
      });
    }

    function updateSpatial(dropsWithMetrics, stoneHush, isRain, isDusk) {
      if (!started || !ctx) return;
      var now = ctx.currentTime;
      var perfNow = performance.now();
      var dt = lastSpatialAt > 0 ? clamp((perfNow - lastSpatialAt) * 0.001, 0.005, 0.1) : 0.016;
      lastSpatialAt = perfNow;

      var activeKeys = new Set();

      if (rainGain) {
        rainGain.gain.setTargetAtTime(isRain ? 0.16 : 0.0001, now, 0.45);
      }

      // Delicate non-repeating raindrop bell harmonics on leaves during Rain Take
      if (isRain && !muted && !introDesired && !liveTapeActive) {
        rainDropClock -= dt;
        if (rainDropClock <= 0) {
          rainDropClock = 1.45 + Math.random() * 2.35;
          triggerRainCanopyHarmonic();
        }
      }

      // Gentle conversational ducking while chiming in live, auditioning a drop, or listening to Live Set Tape
      var playDuck = (activeNotes.size > 0 ? 0.80 : 1.0) * (liveTapeActive ? 0.28 : 1.0) * (dropStudio ? 0.24 : 1.0);
      var maxStemPresence = 0;

      for (var i = 0; i < dropsWithMetrics.length; i++) {
        var m = dropsWithMetrics[i];
        var d = m.ref;
        var key = d.id || d.label;
        activeKeys.add(key);

        // Lazy voice allocation: don't even allocate oscillators for distant drops until you walk near them!
        if (m.gain <= 0.001 && !dropVoices.has(key)) continue;

        var v = getVoice(d);
        if (!v) continue;

        // 2.8-second gradual temporal swell whenever stepping into a ring so audio NEVER jumps abruptly!
        if (m.gain > 0.005) {
          v.entrySwell = Math.min(1.0, v.entrySwell + dt / 2.8);
        } else {
          v.entrySwell = Math.max(0.0, v.entrySwell - dt / 1.5);
        }

        applyDropParams(d);
        var p = d.params || { granular: 40, warmth: 68, pitchIdx: 3 };
        var gran = clamp(p.granular / 100, 0, 1);
        var hush = d.stem === "stone" ? 1.0 : (1.0 - stoneHush * 0.65);
        var smoothSwell = v.entrySwell * v.entrySwell * (3 - 2 * v.entrySwell);
        var presenceLevel = clamp(m.gain * smoothSwell, 0, 1);
        if (presenceLevel > maxStemPresence) maxStemPresence = presenceLevel;

        var stemScale = v.bufferSource ? 0.62 : 0.40;
        var targetGain = presenceLevel < 0.0008 ? 0.0 : clamp(presenceLevel * hush * playDuck * stemScale, 0, 0.68);
        v.gain.gain.setTargetAtTime(targetGain, now, 0.25);

        // Strictly gate grainSend to 0 outside the soundscape ring so zero repeating delay drone leaks!
        var targetGrainSend = presenceLevel < 0.002 ? 0.0 : (0.04 + gran * 0.66) * presenceLevel;
        v.grainSend.gain.setTargetAtTime(targetGrainSend, now, 0.22);

        if (v.panner) {
          v.panner.pan.setTargetAtTime(clamp(m.pan || 0, -0.92, 0.92), now, 0.15);
        }

        var warmNorm = clamp(p.warmth / 100, 0, 1);
        var duskFactor = isDusk ? 0.76 : 1.0;
        var presence = 0.25 + 0.75 * presenceLevel;
        var cutoff = (230 + warmNorm * 3800) * presence * duskFactor;
        v.filter.frequency.setTargetAtTime(clamp(cutoff, 175, 6200), now, 0.26);
      }

      dropVoices.forEach(function (v, k) {
        if (!activeKeys.has(k)) {
          v.entrySwell = 0;
          v.gain.gain.setTargetAtTime(0.0, now, 0.28);
          v.grainSend.gain.setTargetAtTime(0.0, now, 0.24);
        }
      });

      // Consistent, peaceful low-frequency nocturnal air ambiance outside soundscapes or while driving
      if (fieldAirGain) {
        var airTarget = (introDesired || liveTapeActive || dropStudio) ? 0.0001 : lerp(0.026, 0.009, clamp(maxStemPresence * 1.4, 0, 1));
        fieldAirGain.gain.setTargetAtTime(airTarget, now, 0.65);
      }
    }

    function silenceAllSpatialStems() {
      stopAudition();
      stopDropStudioPreview();
      stopLiveSetTape();
      if (!started || !ctx) return;
      var now = ctx.currentTime;
      dropVoices.forEach(function (v) {
        v.entrySwell = 0;
        v.gain.gain.setTargetAtTime(0.0, now, 0.22);
        v.grainSend.gain.setTargetAtTime(0.0, now, 0.20);
      });
      if (fieldAirGain) {
        fieldAirGain.gain.setTargetAtTime(0.0001, now, 0.35);
      }
    }

    function removeDropVoice(dropId) {
      if (!dropId) return;
      var key = String(dropId);
      customBuffers.delete(key);
      pendingRawBlobs.delete(key);
      if (!ctx || !dropVoices.has(key)) return;
      var v = dropVoices.get(key);
      dropVoices.delete(key);
      var now = ctx.currentTime;
      try {
        v.gain.gain.cancelScheduledValues(now);
        v.gain.gain.setTargetAtTime(0.0, now, 0.08);
        v.grainSend.gain.setTargetAtTime(0.0, now, 0.08);
      } catch (_) {}
      setTimeout(function () {
        if (v.bufferSource) {
          try { v.bufferSource.stop(); v.bufferSource.disconnect(); } catch (_) {}
        }
        if (v.oscList) {
          v.oscList.forEach(function (o) {
            try { o.stop(); o.disconnect(); } catch (_) {}
          });
        }
        if (v.shimmerOsc) {
          try { v.shimmerOsc.stop(); v.shimmerOsc.disconnect(); } catch (_) {}
        }
        try { v.filter.disconnect(); v.gain.disconnect(); v.grainSend.disconnect(); } catch (_) {}
      }, 320);
    }

    function setMuted(m) {
      muted = Boolean(m);
      if (muted) {
        stopAudition();
        stopDropStudioPreview();
        stopLiveSetTape();
      }
      if (!started && !muted) init();
      if (ctx) {
        var now = ctx.currentTime;
        if (master) {
          master.gain.cancelScheduledValues(now);
          master.gain.setTargetAtTime(muted ? 0.0001 : 0.78, now, 0.16);
        }
        if (uiFxBus) {
          uiFxBus.gain.cancelScheduledValues(now);
          uiFxBus.gain.setTargetAtTime(muted ? 0.0001 : 0.94, now, 0.03);
        }
      }
      notifyAudioState();
    }

    return {
      init: init,
      unlockFromGesture: unlockFromGesture,
      playTypewriterClick: playTypewriterClick,
      playFoley: playFoley,
      stepVinylTexture: stepVinylTexture,
      readMonitor: readMonitor,
      stopMonitor: stopMonitor,
      setIntroActive: setIntroActive,
      isIntroDesired: function () { return introDesired; },
      silenceAllSpatialStems: silenceAllSpatialStems,
      removeDropVoice: removeDropVoice,
      isRunning: function () { return Boolean(ctx && ctx.state === "running"); },
      setOnStateChange: function (fn) { onStateChangeHook = fn; },
      setOnTapeStateChange: function (fn) { onTapeStateHook = fn; },
      setOnTapePluck: function (fn) { onTapePluckHook = fn; },
      decodeAudioBlob: decodeAudioBlob,
      registerDropAudioBuffer: registerDropAudioBuffer,
      queueRawAudioBlob: queueRawAudioBlob,
      toggleAuditionBuffer: toggleAuditionBuffer,
      stopAudition: stopAudition,
      startDropStudioPreview: startDropStudioPreview,
      updateDropStudioFx: updateDropStudioFx,
      stopDropStudioPreview: stopDropStudioPreview,
      isDropStudioPlaying: isDropStudioPlaying,
      toggleLiveSetTape: toggleLiveSetTape,
      stopLiveSetTape: stopLiveSetTape,
      isLiveTapePlaying: function () { return liveTapeActive; },
      updateSpatial: updateSpatial,
      applyDropParams: applyDropParams,
      playChime: playChime,
      playWelcomeBreath: playWelcomeBreath,
      playRecorderChord: playRecorderChord,
      playSpatialGhostNote: playSpatialGhostNote,
      setMuted: setMuted,
      isMuted: function () { return muted; },
      startLiveNote: startLiveNote,
      updateLiveNote: updateLiveNote,
      stopLiveNote: stopLiveNote,
      stopAllLiveNotes: stopAllLiveNotes,
      stepGranularCloud: stepGranularCloud,
      getActiveNoteCount: function () { return activeNotes.size; },
      setVoicePreset: function (preset) { playVoicePreset = preset; },
      getVoicePreset: function () { return playVoicePreset; },
      cycleOctave: function () {
        playOctave = playOctave === 0 ? 1 : playOctave === 1 ? -1 : 0;
        return playOctave;
      },
      setGrainAmount: function (norm) {
        playGrainAmt = clamp(norm, 0, 1);
        syncPlayMacros();
      },
      setSpaceAmount: function (norm) {
        playSpaceAmt = clamp(norm, 0, 1);
        syncPlayMacros();
      }
    };
  }

  // ---------------------------------------------------------------------------
  // 5. Persistent Musician State, Multi-Park Cloud Registry & Lens State
  // ---------------------------------------------------------------------------
  var stage = document.getElementById("world-stage");
  var glCanvas = document.getElementById("alchemy-canvas");
  var uiCanvas = document.getElementById("whisper-canvas");
  var uiCtx = uiCanvas.getContext("2d");
  var deviceBezelEl = document.getElementById("device-bezel");

  var earth = createEarthCompositor();
  var overworldGl = createOverworldRenderer(glCanvas);
  var sound = createSoundscape();

  function loadRegions() {
    var base = [
      buildGuthrieRegion(),
      buildAroundCenterRegion("river", "Riverbend Fog Archive", "OKC River · Dusk Loops", 35.4588, -97.5295, "Riverbend"),
      buildAroundCenterRegion("overlook", "Redbud Overlook · Trailhead", "Traveler Drop · Pine & Glass", 35.7342, -97.4812, "Redbud Trail")
    ];
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.regions) && parsed.regions.length >= 2) {
          parsed.regions.forEach(function (r) {
            if (!Array.isArray(r.ghostLoops)) {
              r.ghostLoops = [makeSeededGhostLoop(r.originLat, r.originLon, "Kellen")];
            }
            if (!r.shortName) {
              r.shortName = r.id === "guthrie" ? "Mineral Wells" : r.id === "river" ? "Riverbend" : (r.name || "").split(" · ")[0];
            }
          });
          return {
            walkerName: parsed.walkerName || "",
            regions: parsed.regions,
            activeRegionId: parsed.activeRegionId || "guthrie"
          };
        }
      }
    } catch (_) {}
    return { walkerName: "", regions: base, activeRegionId: "guthrie" };
  }

  var persisted = loadRegions();
  var regions = persisted.regions;

  // Restore any recorded voice/guitar or uploaded loop blobs from IndexedDB into the audio engine
  audioBlobStore.loadAll(function (dropId, blob) {
    sound.queueRawAudioBlob(dropId, blob);
  });

  // Parse shareable deep-links (?cloud=<base64url>, ?park=<id>, ?invite=show)
  var bootDeepLinkRegionId = null;
  var bootInviteShowModal = false;
  (function parseBootDeepLinks() {
    if (!window.location || !window.location.search) return;
    try {
      var sp = new URLSearchParams(window.location.search);
      var cloudParam = sp.get("cloud");
      var parkParam = sp.get("park");
      if (sp.get("invite") === "show") {
        bootInviteShowModal = true;
      }
      if (cloudParam) {
        var imported = decodeCloudSharePayload(cloudParam);
        if (imported) {
          var existingIdx = -1;
          for (var i = 0; i < regions.length; i++) {
            if (regions[i].id === imported.id) existingIdx = i;
          }
          if (existingIdx >= 0) regions[existingIdx] = imported;
          else regions.push(imported);
          persisted.activeRegionId = imported.id;
          bootDeepLinkRegionId = imported.id;
        }
      } else if (parkParam) {
        for (var j = 0; j < regions.length; j++) {
          if (regions[j].id === parkParam) {
            persisted.activeRegionId = parkParam;
            bootDeepLinkRegionId = parkParam;
            break;
          }
        }
      }
    } catch (_) {}
  })();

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
    pendingModulateDrop: null,
    footprints: []
  };

  var GROUND_FOLLOW_DIST_M = 96; // ~315 ft angled 3D drone-follow view turning with phone camera
  var GROUND_TOP_DIST_M = 288;   // ~945 ft top-down overhead view

  var viewCam = {
    distM: GROUND_FOLLOW_DIST_M,
    targetDistM: GROUND_FOLLOW_DIST_M,
    zoomRate: 4.8,
    yaw: (224 * Math.PI) / 180,
    vYaw: 0,
    cyRatio: 0.57,
    targetCyRatio: 0.57,
    sheetPitchBoost: 0
  };

  var state = {
    entered: false,
    walkerName: (persisted.walkerName && persisted.walkerName !== "Listener") ? persisted.walkerName : "Traveler",
    bootChoice: bootDeepLinkRegionId || (isMobile ? "my-gps" : "guthrie"),
    activeLens: "ground",
    playDeckOpen: false,
    playLatch: false,
    eyesUpOpen: false,
    eyesUpMode: "walk",
    region: initialReg,
    pendingArrivalRegion: null,
    gpsLive: false,
    gpsAcquiring: false,
    gpsLockTimer: null,
    gpsBestFix: null,
    gpsLockedAt: 0,
    gpsInitialAcc: Infinity,
    gpsWatchId: null,
    gpsSpeedMps: 0,
    lastGpsFixLat: null,
    lastGpsFixLon: null,
    lastGpsFixAt: 0,
    opticalMode: "ar",
    atmoMode: "twilight",
    atmoNum: 0,
    atmoCurrent: 0,
    dreamMix: 0.82,
    plantPreview: null,
    vw: window.innerWidth,
    vh: window.innerHeight,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
    projectedHitBoxes: [],
    archiveHitBoxes: [],
    loopHitBoxes: [],
    liveRipples: [],
    playEnergy: 0,
    tapeEnergy: 0,
    // Welcoming Area-Entry Ceremony State
    welcomeVisible: false,
    welcomeHideAt: 0,
    welcomeBloom: 0,
    welcomeHue: [100, 203, 176],
    welcomeTargetDrop: null,
    welcomeActionKind: "weave",
    insideDropSet: new Set(),
    lastDropWelcomeAt: new Map(),
    inPerfectSpot: false,
    // 7.5-second tape loop recording state
    weaveMode: "idle", // "idle" | "armed" | "recording"
    weaveStartAt: 0,
    weaveNotes: [],
    ghostClockSec: 0,
    projectedGhostLoops: []
  };

  var layerAnimTokens = new WeakMap();

  function isLayerOpen(el) {
    return Boolean(el && !el.hidden && el.dataset.closing !== "1");
  }

  function openAnimatedLayer(el) {
    if (!el) return;
    var tok = (layerAnimTokens.get(el) || 0) + 1;
    layerAnimTokens.set(el, tok);
    el.dataset.closing = "";
    el.hidden = false;
    if (el.classList.contains("bottom-sheet")) {
      // A sheet always looks onto terrain, including when opened from Horizon.
      if (state.activeLens !== "ground") {
        state.activeLens = "ground";
        if (fpInstrument) {
          fpInstrument.setLens("ground");
          viewCam.yaw = fpInstrument.getHeading();
        }
        syncDockButtons();
      }
      hideWelcomeCard();
      el.scrollTop = 0;
    }
    window.requestAnimationFrame(function () {
      if (layerAnimTokens.get(el) === tok) {
        el.classList.add("is-open");
      }
    });
  }

  function closeAnimatedLayer(el, durMs) {
    if (!el) return;
    var tok = (layerAnimTokens.get(el) || 0) + 1;
    layerAnimTokens.set(el, tok);
    el.classList.remove("is-open");
    if (el.hidden) {
      el.dataset.closing = "";
      return;
    }
    el.dataset.closing = "1";
    if (el === qrModal || el === eyesUpCurtain || el === invitePopupModal) {
      setTimeout(maybeShowPendingInvitePopup, durMs || 280);
    }
    setTimeout(function () {
      if (layerAnimTokens.get(el) === tok) {
        el.hidden = true;
        el.dataset.closing = "";
      }
    }, durMs || 280);
  }

  var vhProbeEl = document.getElementById("vh-probe");

  function isTextInputFocused() {
    var ae = document.activeElement;
    return Boolean(ae && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA" || ae.tagName === "SELECT"));
  }

  function blurActiveInputSafe() {
    var ae = document.activeElement;
    if (ae && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA" || ae.tagName === "SELECT")) {
      try { ae.blur(); } catch (_) {}
    }
  }

  function readAuthoritativeViewport() {
    var vv = window.visualViewport;
    var focused = isTextInputFocused();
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

  function handleResize() {
    var vp = readAuthoritativeViewport();
    state.vw = vp.w;
    state.vh = vp.h;
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    document.documentElement.style.setProperty("--app-vw", state.vw + "px");
    document.documentElement.style.setProperty("--app-vh", state.vh + "px");
    // Reassigning an unchanged canvas size clears the live rings during sheet transitions.
    var pixelWidth = Math.round(state.vw * state.dpr);
    var pixelHeight = Math.round(state.vh * state.dpr);
    if (uiCanvas.width !== pixelWidth || uiCanvas.height !== pixelHeight) {
      if (overworldGl) overworldGl.resize(state.vw, state.vh, state.dpr);
      uiCanvas.width = pixelWidth;
      uiCanvas.height = pixelHeight;
    }
    if (curtainCanvas && (curtainCanvas.width !== pixelWidth || curtainCanvas.height !== pixelHeight)) {
      curtainCanvas.width = pixelWidth;
      curtainCanvas.height = pixelHeight;
    }
    syncRibbonCanvasSize();
  }

  function scheduleViewportResync() {
    handleResize();
    setTimeout(handleResize, 80);
    setTimeout(handleResize, 240);
    setTimeout(handleResize, 540);
  }

  window.addEventListener("resize", handleResize, { passive: true });
  window.addEventListener("orientationchange", scheduleViewportResync, { passive: true });
  window.addEventListener("focusout", scheduleViewportResync, { passive: true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", handleResize, { passive: true });
    window.visualViewport.addEventListener("scroll", function () {
      if (!isTextInputFocused() && (window.scrollY !== 0 || window.scrollX !== 0)) {
        try { window.scrollTo(0, 0); } catch (_) {}
      }
      handleResize();
    }, { passive: true });
  }

  function getCameraParams() {
    var focal = Math.min(state.vw, state.vh) * 0.96;
    var cy0 = state.vh * viewCam.cyRatio;
    var zoomT = clamp((viewCam.distM - GROUND_FOLLOW_DIST_M) / (GROUND_TOP_DIST_M - GROUND_FOLLOW_DIST_M), 0, 1);
    var smoothT = zoomT * zoomT * (3 - 2 * zoomT);
    var pitch = clamp(lerp(0.64, 1.44, smoothT) + (viewCam.sheetPitchBoost || 0), 0.64, 1.44);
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
    if (tRay > 520) return null;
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
  // 6. DOM References, Traveler Park Notification & Welcoming Ceremony
  // ---------------------------------------------------------------------------
  var arrivalBanner = document.getElementById("park-arrival-banner");
  var arrivalTapBtn = document.getElementById("park-arrival-tap");
  var arrivalEyebrow = document.getElementById("arrival-eyebrow");
  var arrivalTitle = document.getElementById("arrival-title");
  var arrivalSub = document.getElementById("arrival-sub");
  var arrivalDismissBtn = document.getElementById("park-arrival-dismiss");

  var thresholdEl = document.getElementById("threshold");
  var bootSensorModeEl = document.getElementById("boot-sensor-mode");
  var bootAudioBtn = document.getElementById("boot-audio-btn");
  var bootAudioLabel = document.getElementById("boot-audio-label");
  var loginHandleInput = document.getElementById("login-handle");
  var presetIsraelBtn = document.getElementById("preset-israel");
  var presetKellenBtn = document.getElementById("preset-kellen");
  var bootRegBtns = Array.prototype.slice.call(document.querySelectorAll(".boot-reg-btn"));
  var listeningPass = document.getElementById("listening-pass");
  var bootGuideBtn = document.getElementById("boot-guide-btn");
  var bootScanQrBtn = document.getElementById("boot-scan-qr-btn");

  var regionPickerBtn = document.getElementById("region-picker-btn");
  var activeRegionLabel = document.getElementById("active-region-label");
  var openGuideBtn = document.getElementById("open-guide-btn");
  var triadCrestBtn = document.getElementById("triad-crest");
  var triadGems = [
    document.getElementById("triad-gem-0"),
    document.getElementById("triad-gem-1"),
    document.getElementById("triad-gem-2")
  ];
  var triadLabelEl = document.getElementById("triad-label");

  var gpsModeBtn = document.getElementById("gps-mode-btn");
  var gpsModeLabel = document.getElementById("gps-mode-label");
  var fpWalkBtn = document.getElementById("fp-walk-btn");
  var soundToggle = document.getElementById("sound-toggle");
  var soundIconOn = document.getElementById("sound-icon-on");
  var soundIconOff = document.getElementById("sound-icon-off");
  var desktopKeyHint = document.getElementById("desktop-key-hint");

  // Floating Ground Expand / Top-Down Control
  var groundExpandBtn = document.getElementById("ground-expand-btn");
  var groundExpandLabel = document.getElementById("ground-expand-label");
  var expandIcoOut = groundExpandBtn ? groundExpandBtn.querySelector(".expand-ico-out") : null;
  var expandIcoIn = groundExpandBtn ? groundExpandBtn.querySelector(".expand-ico-in") : null;

  // Welcoming Area-Entry Ceremony DOM
  var welcomeCard = document.getElementById("area-welcome-card");
  var welcomeEyebrow = document.getElementById("welcome-eyebrow");
  var welcomeTitle = document.getElementById("welcome-title");
  var welcomeLine = document.getElementById("welcome-line");
  var welcomeDepthFill = document.getElementById("welcome-depth-fill");
  var welcomeActivityBtn = document.getElementById("welcome-activity-btn");

  // 5-Tab Musician's Dock
  var tabHorizonBtn = document.getElementById("tab-horizon-btn");
  var tabGroundBtn = document.getElementById("tab-ground-btn");
  var tabPlayBtn = document.getElementById("tab-play-btn");
  var tabDropBtn = document.getElementById("tab-drop-btn");
  var tabEchoesBtn = document.getElementById("tab-echoes-btn");

  // Live-Play Granular Pad Deck & Tape Loop Recorder DOM
  var livePlayDeck = document.getElementById("live-play-deck");
  var closePlayDeckBtn = document.getElementById("close-play-deck-btn");
  var playScaleLabel = document.getElementById("play-scale-label");
  var voiceBtns = Array.prototype.slice.call(document.querySelectorAll(".voice-btn"));
  var playOctBtn = document.getElementById("play-oct-btn");
  var playLatchBtn = document.getElementById("play-latch-btn");
  var playWeaveBtn = document.getElementById("play-weave-btn");
  var playRibbonHint = document.getElementById("play-ribbon-hint");
  var weaveProgressBar = document.getElementById("weave-progress-bar");
  var playGrainSlider = document.getElementById("play-grain-slider");
  var playGrainVal = document.getElementById("play-grain-val");
  var playSpaceSlider = document.getElementById("play-space-slider");
  var playSpaceVal = document.getElementById("play-space-val");
  var harmonicRibbon = document.getElementById("harmonic-ribbon");
  var ribbonCtx = harmonicRibbon ? harmonicRibbon.getContext("2d") : null;

  // Region & Atmosphere Sheet DOM
  var regionSheet = document.getElementById("region-sheet");
  var closeRegionSheetBtn = document.getElementById("close-region-sheet");
  var regionListEl = document.getElementById("region-list");
  var simulateParkArrivalBtn = document.getElementById("simulate-park-arrival-btn");
  var shareRegionLinkBtn = document.getElementById("share-region-link-btn");
  var newRegionNameInput = document.getElementById("new-region-name");
  var createRegionBtn = document.getElementById("create-region-btn");
  var atmoBtns = Array.prototype.slice.call(document.querySelectorAll(".atmo-btn"));
  var weatherReadout = document.getElementById("weather-readout");
  var dreamBlendWrap = document.getElementById("dream-blend-wrap");

  // Interactive 3-Step Drop Studio DOM
  var plantSheet = document.getElementById("plant-sheet");
  var closePlantSheetBtn = document.getElementById("close-plant-sheet");
  var plantCoordPreview = document.getElementById("plant-coord-preview");
  var plantStepHeading = document.getElementById("plant-step-heading");
  var plantStepPills = Array.prototype.slice.call(document.querySelectorAll(".drop-step-pill"));
  var plantStepPanes = [
    document.getElementById("plant-step-1"),
    document.getElementById("plant-step-2"),
    document.getElementById("plant-step-3")
  ];
  var plantAuditionBar = document.getElementById("plant-audition-bar");
  var plantAuditionLabel = document.getElementById("plant-audition-label");
  var plantLiveToggleBtn = document.getElementById("plant-live-toggle-btn");
  var plantStep1Hint = document.getElementById("plant-step1-hint");
  var plantNextStep2Btn = document.getElementById("plant-next-step2-btn");
  var plantBackStep1Btn = document.getElementById("plant-back-step1-btn");
  var plantNextStep3Btn = document.getElementById("plant-next-step3-btn");
  var plantBackStep2Btn = document.getElementById("plant-back-step2-btn");
  var kindBtns = Array.prototype.slice.call(document.querySelectorAll(".kind-btn"));
  var plantAudioBadge = document.getElementById("plant-audio-badge");
  var plantSrcBtns = Array.prototype.slice.call(document.querySelectorAll(".src-tab-btn"));
  var plantSynthRow = document.getElementById("plant-synth-row");
  var plantTimbreBtns = Array.prototype.slice.call(document.querySelectorAll(".timbre-chip"));
  var plantMicRow = document.getElementById("plant-mic-row");
  var plantMicBtn = document.getElementById("plant-mic-btn");
  var plantAuditionBtn = document.getElementById("plant-audition-btn");
  var plantFileRow = document.getElementById("plant-file-row");
  var plantFileInput = document.getElementById("plant-file-input");
  var plantFilePickBtn = document.getElementById("plant-file-pick-btn");
  var plantFileAuditionBtn = document.getElementById("plant-file-audition-btn");
  var plantWarmthSlider = document.getElementById("plant-warmth-slider");
  var plantWarmthVal = document.getElementById("plant-warmth-val");
  var plantSpaceSlider = document.getElementById("plant-space-slider");
  var plantSpaceVal = document.getElementById("plant-space-val");
  var plantTitleInput = document.getElementById("plant-title-input");
  var plantNoteInput = document.getElementById("plant-note-input");
  var plantOuterSlider = document.getElementById("plant-outer-slider");
  var plantInnerSlider = document.getElementById("plant-inner-slider");
  var plantOuterVal = document.getElementById("plant-outer-val");
  var plantInnerVal = document.getElementById("plant-inner-val");
  var confirmPlantBtn = document.getElementById("confirm-plant-btn");

  // Echoes Sheet DOM (including Unlocked Live Tape Deck, Tape Loops & Eyes-Up)
  var echoesSheet = document.getElementById("echoes-sheet");
  var closeEchoesSheetBtn = document.getElementById("close-echoes-sheet");
  var echoesWalkerName = document.getElementById("echoes-walker-name");
  var echoesRegionHeading = document.getElementById("echoes-region-heading");
  var echoesLiveTapeBox = document.getElementById("echoes-live-tape-box");
  var liveTapeTitleEl = document.getElementById("live-tape-title");
  var playLiveTapeBtn = document.getElementById("play-live-tape-btn");
  var tapeGrassLightBtn = document.getElementById("tape-grass-light-btn");
  var nearbySignalList = document.getElementById("nearby-signal-list");
  var echoesLoopsSection = document.getElementById("echoes-loops-section");
  var echoesLoopsList = document.getElementById("echoes-loops-list");
  var dreamSlider = document.getElementById("dream-blend");
  var dreamReadout = document.getElementById("dream-readout");
  var openQrFromEchoes = document.getElementById("open-qr-from-echoes");
  var zoomArchiveBtn = document.getElementById("zoom-archive-btn");
  var openEyesUpBtn = document.getElementById("open-eyes-up-btn");
  var switchPassBtn = document.getElementById("switch-pass-btn");

  // Multiplayer Friends, Incoming Invite Modal, Arrival Alert, Edge Indicator & Map Labels DOM
  var friendsPillBtn = document.getElementById("friends-pill-btn");
  var friendsBadge = document.getElementById("friends-badge");
  var friendsSheet = document.getElementById("friends-sheet");
  var closeFriendsSheetBtn = document.getElementById("close-friends-sheet");
  var friendsSelfNameEl = document.getElementById("friends-self-name");
  var friendsSwitchUserBtn = document.getElementById("friends-switch-user-btn");
  var friendsInvitesSection = document.getElementById("friends-invites-section");
  var friendsInvitesCountEl = document.getElementById("friends-invites-count");
  var friendsInvitesListEl = document.getElementById("friends-invites-list");
  var friendsSyncStatusEl = document.getElementById("friends-sync-status");
  var friendsRosterListEl = document.getElementById("friends-roster-list");
  var addFriendForm = document.getElementById("add-friend-form");
  var addFriendInput = document.getElementById("add-friend-input");
  var previewFriendArrivalBtn = document.getElementById("preview-friend-arrival-btn");

  var friendArrivalAlert = document.getElementById("friend-arrival-alert");
  var friendAlertEyebrow = document.getElementById("friend-alert-eyebrow");
  var friendAlertTitle = document.getElementById("friend-alert-title");
  var friendAlertViewBtn = document.getElementById("friend-alert-view-btn");
  var friendAlertDismissBtn = document.getElementById("friend-alert-dismiss-btn");

  var friendEdgeIndicator = document.getElementById("friend-edge-indicator");
  var friendEdgeLabel = document.getElementById("friend-edge-label");

  var invitePopupModal = document.getElementById("invite-popup-modal");
  var invitePopupEyebrow = document.getElementById("invite-popup-eyebrow");
  var invitePopupTitle = document.getElementById("invite-popup-title");
  var invitePopupCopy = document.getElementById("invite-popup-copy");
  var inviteAcceptBtn = document.getElementById("invite-accept-btn");
  var inviteDismissBtn = document.getElementById("invite-dismiss-btn");

  var togglePlacesBtn = document.getElementById("toggle-places-btn");
  var toggleRoadsBtn = document.getElementById("toggle-roads-btn");
  var friendsTogglePlacesBtn = document.getElementById("friends-toggle-places-btn");
  var friendsToggleRoadsBtn = document.getElementById("friends-toggle-roads-btn");

  function useParkAtlas() {
    var region = state.region;
    return !state.gpsLive && (region.id === "guthrie" || region.id === "river" || region.id === "overlook") &&
      distanceMeters(walker.lat, walker.lon, region.originLat, region.originLon) < 180;
  }

  var mapLabels = window.createSecretCloudMapLabels ? window.createSecretCloudMapLabels(useParkAtlas) : null;
  var multiplayer = null;
  var activePopupInvite = null;
  var activeAlertFriendKey = null;
  var activeEdgeFriendKey = null;
  var friendAlertAutoHideTimer = null;
  var recentlyInvitedUntil = {};

  // 4-Style Secret-Show QR Invite Modal DOM
  var qrModal = document.getElementById("qr-modal");
  var qrCardSurface = document.getElementById("qr-card-surface");
  var qrStampText = document.getElementById("qr-stamp-text");
  var qrStyleBtns = Array.prototype.slice.call(document.querySelectorAll(".qr-style-btn"));
  var qrMatrixHost = document.getElementById("qr-matrix-host");
  var qrModalTitle = document.getElementById("qr-modal-title");
  var qrModalCopy = document.getElementById("qr-modal-copy");
  var copyQrLinkBtn = document.getElementById("copy-qr-link-btn");
  var closeQrModalBtn = document.getElementById("close-qr-modal");
  var qrJumpBeaconBtn = document.getElementById("qr-jump-beacon-btn");

  // Eyes-Up / Grass Light-Field OLED Curtain DOM
  var eyesUpCurtain = document.getElementById("eyes-up-curtain");
  var curtainCanvas = document.getElementById("curtain-canvas");
  var curtainCtx = curtainCanvas ? curtainCanvas.getContext("2d") : null;
  var curtainModeTag = document.getElementById("curtain-mode-tag");
  var curtainStatusLine = document.getElementById("curtain-status-line");

  // Illustrated Field Guide Zine Modal DOM (driven by experience/guide-content.js)
  var fieldGuideModal = document.getElementById("field-guide-modal");
  var guideCardEl = document.getElementById("guide-card");
  var guideStampEl = document.getElementById("guide-stamp");
  var guideEditionEl = document.getElementById("guide-edition");
  var guideAudioBtn = document.getElementById("guide-audio-btn");
  var guideAudioLabel = document.getElementById("guide-audio-label");
  var closeGuideBtn = document.getElementById("close-guide-btn");
  var guideSkipLabelEl = document.getElementById("guide-skip-label");
  var guideTabsEl = document.getElementById("guide-tabs");
  var guideArtPlateEl = document.getElementById("guide-art-plate");
  var guideEyebrowEl = document.getElementById("guide-eyebrow");
  var guideTitleEl = document.getElementById("guide-title");
  var guideLeadEl = document.getElementById("guide-lead");
  var guideBodyListEl = document.getElementById("guide-body-list");
  var guidePrevBtn = document.getElementById("guide-prev-btn");
  var guideDotsEl = document.getElementById("guide-dots");
  var guideNextBtn = document.getElementById("guide-next-btn");

  // Platform-specific boot defaults: leave name input blank for brand-new visitors so placeholder shines
  loginHandleInput.value = (persisted.walkerName && persisted.walkerName !== "Listener") ? persisted.walkerName : "";
  function syncResponsiveModeHints() {
    var mobileSized = isMobile || window.innerWidth <= 820;
    if (bootSensorModeEl) {
      var mobileHint = state.bootChoice === "my-gps" ? "GPS + compass" : "Tap Walk to explore";
      bootSensorModeEl.textContent = mobileSized ? mobileHint : "Arrows or WASD";
    }
    if (desktopKeyHint) {
      desktopKeyHint.hidden = mobileSized;
    }
  }
  syncResponsiveModeHints();
  window.addEventListener("resize", syncResponsiveModeHints, { passive: true });
  if (bootDeepLinkRegionId && !bootRegBtns.some(function (b) { return b.getAttribute("data-region") === bootDeepLinkRegionId; })) {
    var customBootBtn = bootRegBtns[2];
    if (customBootBtn) {
      var dlReg = findRegion(bootDeepLinkRegionId);
      customBootBtn.setAttribute("data-region", dlReg.id);
      var nmSpan = customBootBtn.querySelector(".boot-reg-name");
      var mtSpan = customBootBtn.querySelector(".boot-reg-meta");
      if (nmSpan) nmSpan.textContent = dlReg.shortName || dlReg.name;
      if (mtSpan) mtSpan.textContent = "Shared Link";
    }
  }
  bootRegBtns.forEach(function (btn) {
    var rId = btn.getAttribute("data-region");
    btn.setAttribute("aria-pressed", rId === state.bootChoice ? "true" : "false");
  });

  function gentleHaptic(pattern) {
    if (!state.entered) return;
    try {
      if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
      if (navigator.vibrate) navigator.vibrate(pattern);
    } catch (_) {}
  }

  // --- Traveler Park-Discovery Push Notification (#park-arrival-banner) ---
  var arrivalFrame = 0;
  function showParkArrivalNotification(opts) {
    if (!arrivalBanner) return;
    if (isLayerOpen(fieldGuideModal) || isLayerOpen(invitePopupModal)) return;
    state.pendingArrivalRegion = opts.region || null;
    if (arrivalEyebrow) arrivalEyebrow.textContent = opts.eyebrow || "SOUNDSCAPE NEARBY · LIVE FIELD";
    if (arrivalTitle) arrivalTitle.textContent = opts.title || "Guthrie · Mineral Wells";
    if (arrivalSub) arrivalSub.textContent = opts.sub || "Tap to tune in & walk the trees";
    arrivalBanner.hidden = false;
    window.cancelAnimationFrame(arrivalFrame);
    arrivalFrame = window.requestAnimationFrame(function () {
      arrivalBanner.classList.add("is-shown");
    });
    gentleHaptic([14, 45, 20]);
  }

  function hideParkArrivalNotification() {
    if (!arrivalBanner) return;
    window.cancelAnimationFrame(arrivalFrame);
    arrivalBanner.classList.remove("is-shown");
    setTimeout(function () {
      if (!arrivalBanner.classList.contains("is-shown")) {
        arrivalBanner.hidden = true;
      }
    }, 460);
  }

  function syncBootArrivalBanner() {
    // Keep #threshold uncluttered: reserve #park-arrival-banner strictly for live in-world park arrival & parked re-anchoring
    if (!state.entered) {
      hideParkArrivalNotification();
    }
  }

  if (arrivalDismissBtn) {
    arrivalDismissBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      hideParkArrivalNotification();
    });
  }

  if (arrivalTapBtn) {
    arrivalTapBtn.addEventListener("click", function () {
      hideParkArrivalNotification();
      if (!state.entered) {
        if (state.pendingArrivalRegion && state.pendingArrivalRegion !== "reanchor-here") {
          state.bootChoice = state.pendingArrivalRegion.id;
        }
        performEnterExperience();
        return;
      }
      if (state.pendingArrivalRegion === "reanchor-here") {
        reanchorWhereIStandHere();
        return;
      }
      if (state.pendingArrivalRegion) {
        sound.init();
        activateRegion(state.pendingArrivalRegion, true);
        triggerParkArrivalWelcome(state.pendingArrivalRegion);
      }
    });
  }

  if (simulateParkArrivalBtn) {
    simulateParkArrivalBtn.addEventListener("click", function () {
      closeAllSheets();
      syncDockButtons();
      // Pick another park cloud to simulate pulling up to a new park on a road trip!
      var candidates = regions.filter(function (r) { return r.id !== state.region.id; });
      var nextPark = candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : regions[0];
      showParkArrivalNotification({
        region: nextPark,
        eyebrow: "PARK NEARBY",
        title: nextPark.name,
        sub: nextPark.drops.length + " sounds to explore"
      });
    });
  }

  // --- Welcoming Area-Entry Visual & Audio Ceremony (#area-welcome-card) ---
  function hideWelcomeCard() {
    state.welcomeVisible = false;
    if (welcomeCard) welcomeCard.classList.remove("is-visible");
    if (deviceBezelEl) deviceBezelEl.classList.remove("is-welcoming");
  }

  function triggerWelcomeCeremony(opts) {
    if (!welcomeCard || isLayerOpen(invitePopupModal) || isLayerOpen(friendArrivalAlert)) return;
    state.welcomeVisible = true;
    state.welcomeHideAt = performance.now() + (opts.durationMs || 5600);
    state.welcomeBloom = 1.0;
    state.welcomeHue = opts.hue || [100, 203, 176];
    state.welcomeTargetDrop = opts.drop || null;
    state.welcomeActionKind = opts.actionKind || "weave";

    welcomeCard.querySelector(".cutout").className = "cutout art-" + (opts.drop ? soundArt(opts.drop) : "sun");
    if (welcomeEyebrow) welcomeEyebrow.textContent = opts.eyebrow;
    if (welcomeTitle) welcomeTitle.textContent = opts.title;
    if (welcomeLine) welcomeLine.textContent = opts.line;
    if (welcomeDepthFill) welcomeDepthFill.style.width = Math.round(clamp(opts.depthPct || 22, 12, 100)) + "%";
    if (welcomeActivityBtn) welcomeActivityBtn.innerHTML = opts.actionLabel || "Play along";

    welcomeCard.classList.add("is-visible");
    if (deviceBezelEl) deviceBezelEl.classList.add("is-welcoming");
    gentleHaptic([16, 40, 24]);
  }

  function triggerParkArrivalWelcome(reg) {
    sound.playWelcomeBreath([146.83, 220.0, 293.66, 369.99]);
    triggerWelcomeCeremony({
      eyebrow: "ENTERING THE PARK",
      title: reg.name,
      line: "Move toward a ring to hear it swell.",
      depthPct: 26,
      hue: [100, 203, 176],
      actionKind: "triad",
      actionLabel: "Find a stem",
      durationMs: 5800
    });
  }

  function triggerDropEntryWelcome(drop, distM) {
    var innerM = drop.innerM || 12;
    var outerM = Math.max(innerM + 2, drop.outerM || 48);
    var depthPct = (1 - clamp((distM - innerM) / Math.max(1, outerM - innerM), 0, 1)) * 88 + 12;

    if (drop.kind === "easter-egg") {
      sound.playWelcomeBreath([293.66, 440.0, 554.37]);
      triggerWelcomeCeremony({
        drop: drop,
        eyebrow: "QUIET STONE",
        title: drop.title,
        line: drop.line || "The surrounding stems hush here so a quiet word in the ground can speak.",
        depthPct: depthPct,
        hue: drop.hue || [232, 126, 88],
        actionKind: "stones",
        actionLabel: "Notes",
        durationMs: 6200
      });
    } else if (drop.kind === "show") {
      sound.playWelcomeBreath([293.66, 369.99, 554.37]);
      triggerWelcomeCeremony({
        drop: drop,
        eyebrow: "SECRET SHOW",
        title: drop.title,
        line: "Save tonight’s set to Echoes.",
        depthPct: depthPct,
        hue: drop.hue || [226, 88, 62],
        actionKind: "show",
        actionLabel: "Save tape",
        durationMs: 6000
      });
    } else {
      sound.playWelcomeBreath([146.83, 220.0, 369.99]);
      triggerWelcomeCeremony({
        drop: drop,
        eyebrow: "NOW PLAYING",
        title: drop.title,
        line: "Walk closer to turn it up.",
        depthPct: depthPct,
        hue: drop.hue || [100, 203, 176],
        actionKind: "weave",
        actionLabel: "Play along",
        durationMs: 5400
      });
    }
  }

  function triggerPerfectSpotWelcome() {
    sound.playWelcomeBreath([146.83, 220.0, 277.18, 369.99, 440.0]);
    triggerWelcomeCeremony({
      eyebrow: "\u2726 THE PERFECT SPOT · STEREO CONVERGENCE \u2726",
      title: "The Full Mix Lines Up Here",
      line: "Listen for a Quiet Stone just off the path.",
      depthPct: 100,
      hue: [235, 182, 91],
      actionKind: "weave",
      actionLabel: "Weave",
      durationMs: 6500
    });
  }

  if (welcomeCard) {
    welcomeCard.addEventListener("click", function (e) {
      if (welcomeActivityBtn && (e.target === welcomeActivityBtn || welcomeActivityBtn.contains(e.target))) {
        return;
      }
      sound.playFoley("crackle");
      hideWelcomeCard();
    });
  }

  if (welcomeActivityBtn) {
    welcomeActivityBtn.addEventListener("click", function (e) {
      e.stopPropagation();
      var kind = state.welcomeActionKind;
      var target = state.welcomeTargetDrop;
      hideWelcomeCard();
      sound.init();

      if (kind === "stones" && target && fpInstrument) {
        fpInstrument.openModulator(target, "stones");
      } else if (kind === "show" && target && fpInstrument) {
        fpInstrument.openModulator(target, "sculpt");
      } else if (kind === "triad") {
        guideNextTriadStep();
      } else {
        setPlayDeckOpen(true);
        armGhostLoopWeaver();
      }
    });
  }

  // --- 3-Petal Harmonic Triad Gathering Activity (#triad-crest) ---
  function getTriadStems(reg) {
    var stems = reg.drops.filter(function (d) { return d.kind === "stem"; });
    if (stems.length >= 3) return stems.slice(0, 3);
    return reg.drops.slice(0, 3);
  }

  function computePerfectSpotCenter(reg) {
    var stems = getTriadStems(reg);
    if (!stems.length) return { lat: reg.originLat, lon: reg.originLon };
    var sLat = 0;
    var sLon = 0;
    for (var i = 0; i < stems.length; i++) {
      sLat += stems[i].lat;
      sLon += stems[i].lon;
    }
    return { lat: sLat / stems.length, lon: sLon / stems.length };
  }

  function syncTriadCrestUi() {
    var stems = getTriadStems(state.region);
    var litCount = 0;
    for (var i = 0; i < 3; i++) {
      var lit = Boolean(stems[i] && stems[i].heard);
      if (lit) litCount++;
      if (triadGems[i]) triadGems[i].classList.toggle("is-lit", lit);
    }
    if (triadCrestBtn) {
      triadCrestBtn.classList.toggle("is-complete", litCount >= 3);
    }
    if (triadLabelEl) {
      triadLabelEl.textContent = state.inPerfectSpot
        ? "Perfect Spot \u2726"
        : litCount >= 3
          ? "Perfect Spot \u2192"
          : litCount > 0
            ? litCount + "/3 Stems"
            : "Walk 3 Stems";
      triadCrestBtn.setAttribute("aria-label", triadLabelEl.textContent + ". Find the next stem");
    }
  }

  function guideNextTriadStep() {
    if (!fpInstrument) return;
    sound.init();
    var stems = getTriadStems(state.region);
    var nextUnheard = null;
    for (var i = 0; i < stems.length; i++) {
      if (!stems[i].heard) {
        nextUnheard = stems[i];
        break;
      }
    }

    if (nextUnheard) {
      fpInstrument.pointTowardDrop(nextUnheard, true);
      viewCam.yaw = fpInstrument.getHeading();
      if (!state.gpsLive) {
        walker.targetLat = nextUnheard.lat;
        walker.targetLon = nextUnheard.lon;
        walker.pendingModulateDrop = null;
      }
      return;
    }

    // All 3 stems awakened! Guide the walker to The Perfect Spot (or to the unveiled Quiet Stone!)
    if (!state.inPerfectSpot) {
      var center = computePerfectSpotCenter(state.region);
      var bRad = bearingRad(walker.lat, walker.lon, center.lat, center.lon);
      fpInstrument.setHeading(bRad);
      viewCam.yaw = bRad;
      if (!state.gpsLive) {
        walker.targetLat = center.lat;
        walker.targetLon = center.lon;
        walker.pendingModulateDrop = null;
      }
      triggerWelcomeCeremony({
        eyebrow: "TRIAD AWAKENED · CONVERGENCE GUIDE",
        title: "Step Into The Perfect Spot",
        line: "Follow the golden bearing where all three stem rings overlap in stereo.",
        depthPct: 75,
        hue: [235, 182, 91],
        actionKind: "weave",
        actionLabel: "&#9834; Open Granular Pad",
        durationMs: 4400
      });
    } else {
      var stone = null;
      for (var k = 0; k < state.region.drops.length; k++) {
        if (state.region.drops[k].kind === "easter-egg") stone = state.region.drops[k];
      }
      if (stone) {
        fpInstrument.pointTowardDrop(stone, true);
        viewCam.yaw = fpInstrument.getHeading();
        if (!state.gpsLive) {
          walker.targetLat = stone.lat;
          walker.targetLon = stone.lon;
          walker.pendingModulateDrop = null;
        }
      }
    }
  }

  if (triadCrestBtn) {
    triadCrestBtn.addEventListener("click", guideNextTriadStep);
  }

  var lastFootprintAt = 0;
  function recordFootstep(lat, lon) {
    var now = performance.now();
    if (now - lastFootprintAt > 280) {
      lastFootprintAt = now;
      walker.footprints.unshift({ lat: lat, lon: lon, born: now });
      if (walker.footprints.length > 18) walker.footprints.length = 18;
    }
  }

  // Evaluate area-entry crossings in real time as GPS or footsteps move the user
  function evaluateAreaEntryTransitions(metrics) {
    if (!state.entered || !fpInstrument || !fpInstrument.isLocked()) return;
    var now = performance.now();
    var list = metrics && metrics.projected ? metrics.projected : [];

    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      var d = item.ref;
      var key = d.id || d.label;
      var outerM = d.outerM || 46;
      var isInside = item.distM <= outerM * 0.96;
      var wasInside = state.insideDropSet.has(key);

      if (isInside && !wasInside) {
        state.insideDropSet.add(key);
        var lastAt = state.lastDropWelcomeAt.get(key) || -99999;
        if (now - lastAt > 14000 && !isDropVeiled(d, state.region)) {
          state.lastDropWelcomeAt.set(key, now);
          triggerDropEntryWelcome(d, item.distM);
        }
      } else if (!isInside && wasInside && item.distM > outerM * 1.08) {
        // Hysteresis buffer prevents boundary flicker when standing right on a ring edge
        state.insideDropSet.delete(key);
      }

      // Update live depth bar if this is the active welcome drop
      if (state.welcomeVisible && state.welcomeTargetDrop === d && welcomeDepthFill) {
        var innerM = d.innerM || 12;
        var depthPct = (1 - clamp((item.distM - innerM) / Math.max(1, outerM - innerM), 0, 1)) * 88 + 12;
        welcomeDepthFill.style.width = Math.round(depthPct) + "%";
      }
    }

    var nowPerfect = Boolean(metrics && metrics.perfectSpot);
    if (nowPerfect && !state.inPerfectSpot) {
      state.inPerfectSpot = true;
      triggerPerfectSpotWelcome();
    } else if (!nowPerfect && state.inPerfectSpot && (!metrics || metrics.stemOverlap < 0.95)) {
      state.inPerfectSpot = false;
    }

    syncTriadCrestUi();
  }

  function reanchorWhereIStandHere() {
    sound.init();
    var targetLat = walker.targetLat !== null ? walker.targetLat : walker.lat;
    var targetLon = walker.targetLon !== null ? walker.targetLon : walker.lon;
    var rebuilt = rebuildGpsRegion(targetLat, targetLon, true);
    activateRegion(rebuilt, true);
    walker.lat = targetLat;
    walker.lon = targetLon;
    walker.targetLat = null;
    walker.targetLon = null;
    if (fpInstrument) {
      var aim = pickInitialTargetDrop(rebuilt);
      if (aim) fpInstrument.pointTowardDrop(aim, true);
      viewCam.yaw = fpInstrument.getHeading();
    }
    triggerParkArrivalWelcome(rebuilt);
  }

  function handleTapGhostLoop(glp) {
    if (!glp) return;
    sound.init();
    sound.playFoley("pop");
    sound.playChime([369.99, 440.0, 587.33], 0.72);
    if (fpInstrument) {
      fpInstrument.pointTowardCoord(glp.lat, glp.lon);
      viewCam.yaw = fpInstrument.getHeading();
      var noteCount = Array.isArray(glp.notes) ? glp.notes.length : 4;
      fpInstrument.showCustomWhisper(
        "TAPE LOOP",
        (glp.author || "Traveler") + "'s take",
        noteCount + " notes recorded here · manage in Echoes",
        4.2
      );
    }
    if (!state.gpsLive) {
      walker.targetLat = glp.lat;
      walker.targetLon = glp.lon;
      walker.pendingModulateDrop = null;
    }
  }

  function handleRemoveUserDrop(drop) {
    if (!drop || !state.region || !Array.isArray(state.region.drops)) return;
    var idx = state.region.drops.indexOf(drop);
    if (idx < 0) return;
    state.region.drops.splice(idx, 1);
    state.insideDropSet.delete(drop.id || drop.label);
    sound.removeDropVoice(drop.id);
    audioBlobStore.remove(drop.id);
    sound.playFoley("crackle");
    saveState();
    syncTriadCrestUi();
    if (fpInstrument && fpInstrument.showCustomWhisper) {
      fpInstrument.showCustomWhisper(
        "DROPPED PIN LIFTED",
        drop.title || drop.label || "Dropped Frequency",
        "Removed from " + (state.region.shortName || state.region.name) + " · your field stays clear",
        3.6
      );
    }
  }

  sound.setOnTapePluck(function (barIdx, slot) {
    state.tapeEnergy = slot === 0 ? 0.92 : 0.64;
    if (state.entered && !state.eyesUpOpen && slot === 0) {
      state.liveRipples.push({
        born: performance.now(),
        age: 0,
        degree: (barIdx * 2 + 1) % 7,
        bright: 0.72,
        hue: [235, 182, 91]
      });
      if (state.liveRipples.length > 14) state.liveRipples.shift();
    }
  });

  // These are also the icons in the dock, Drop Studio and Echoes. The two
  // sheets are both three by three. Draw directly at the current canvas DPR.
  var fieldIcons = new Image();
  var soundIcons = new Image();
  fieldIcons.src = "assets/field-icons.webp";
  soundIcons.src = "assets/sound-icons.webp";
  var cutouts = {
    keys: [fieldIcons, 2], tape: [fieldIcons, 4], dial: [fieldIcons, 6], swallow: [fieldIcons, 7],
    violin: [soundIcons, 0], song: [soundIcons, 1], bell: [soundIcons, 2],
    mic: [soundIcons, 3], stage: [soundIcons, 4], shell: [soundIcons, 5],
    trail: [soundIcons, 6], leaves: [soundIcons, 7], lamp: [soundIcons, 8]
  };

  function soundArt(d) {
    if (d.kind === "show") return "stage";
    if (d.kind === "easter-egg") return "shell";
    if (d.hasCustomAudio) return "mic";
    if (d.stem === "breeze") return d.id === "g-post" ? "trail" : "leaves";
    if (d.kind === "loop") return "tape";
    switch (d.stem) {
      case "pad": return "keys";
      case "violin": return "violin";
      case "voice": return "song";
      case "pluck": return "bell";
      default: return "lamp";
    }
  }

  function paintCutout(ctx, name, x, y, size) {
    var tile = cutouts[name];
    var img = tile[0];
    if (!img.complete || !img.naturalWidth) return false;
    var unit = img.naturalWidth / 3;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, (tile[1] % 3) * unit, Math.floor(tile[1] / 3) * unit, unit, unit,
      x - size / 2, y - size / 2, size, size);
    return true;
  }

  var fpInstrument = window.createFirstPersonInstrument
    ? window.createFirstPersonInstrument({
        paintCutout: paintCutout,
        soundArt: soundArt,
        readMonitor: sound.readMonitor,
        stopMonitor: sound.stopMonitor,
        getPosition: function () {
          return { lat: walker.lat, lon: walker.lon };
        },
        setPosition: function (lat, lon, isManualStep) {
          if (isManualStep) {
            walker.targetLat = null;
            walker.targetLon = null;
            walker.pendingModulateDrop = null;
          }
          walker.lat = lat;
          walker.lon = lon;
          recordFootstep(lat, lon);
          if (isLayerOpen(plantSheet)) syncPlantPreview();
        },
        getWalkerName: function () {
          return state.walkerName;
        },
        isWelcomeCardVisible: function () {
          return state.welcomeVisible;
        },
        isDrivingFast: function () {
          return state.gpsLive && state.gpsSpeedMps > 5.2;
        },
        isGpsAcquiring: function () {
          return Boolean(state.gpsAcquiring);
        },
        onRequestHorizonForAr: function () {
          switchPrimaryLens("horizon");
        },
        canReanchorHere: function (nearestDistM) {
          return state.region && state.region.id === "my-gps" && nearestDistM > 160;
        },
        onReanchorHere: function () {
          reanchorWhereIStandHere();
        },
        getEarthSurface: function () {
          var fpZoom = 17.85;
          var sq = earth.renderSquare(walker.lat, walker.lon, fpZoom);
          var spanM = Math.max(80, sq.sizePx * metersPerPixel(walker.lat, fpZoom));
          return { canvas: sq.canvas, seq: sq.seq, spanEastM: spanM, spanNorthM: spanM };
        },
        getLivePlayVisuals: function () {
          return {
            deckOpen: state.playDeckOpen,
            energy: state.playEnergy,
            tapeEnergy: state.tapeEnergy,
            atmo: state.atmoCurrent,
            atmoMode: state.atmoMode,
            dreamMix: state.dreamMix,
            welcomeVisible: state.welcomeVisible,
            welcomeBloom: state.welcomeBloom,
            welcomeHue: state.welcomeHue,
            ripples: state.liveRipples,
            ghostLoops: state.projectedGhostLoops
          };
        },
        updateAudio: function (audioList, stoneHush, fullMetrics) {
          sound.updateSpatial(audioList, stoneHush, state.atmoMode === "rain", state.atmoMode === "dusk");
          if (fullMetrics) evaluateAreaEntryTransitions(fullMetrics);
        },
        onAwakenDrop: function (drop) {
          if (drop && drop.kind === "stem") {
            sound.playChime([440, 554.37, 659.25], 0.82);
            gentleHaptic(18);
            syncTriadCrestUi();
          }
          saveState();
        },
        onInstrumentLocked: function () {
          // Seed initial insideDropSet
          state.insideDropSet.clear();
          var standingIn = null;
          for (var i = 0; i < state.region.drops.length; i++) {
            var d = state.region.drops[i];
            var dm = distanceMeters(walker.lat, walker.lon, d.lat, d.lon);
            if (dm <= (d.outerM || 46) * 0.96) {
              state.insideDropSet.add(d.id || d.label);
              if (!standingIn) standingIn = { drop: d, distM: dm };
            }
          }
          // Strict ordering: if a pending friend invitation is waiting, show it FIRST after instructions!
          var showedInvite = maybeShowPendingInvitePopup();
          if (!showedInvite) {
            if (standingIn) {
              triggerDropEntryWelcome(standingIn.drop, standingIn.distM);
            } else {
              triggerParkArrivalWelcome(state.region);
            }
          }
          syncTriadCrestUi();
        },
        getVisibleFriends: function () {
          if (!multiplayer) return [];
          var list = multiplayer.getCoPresentFriends(walker.lat, walker.lon);
          return list.map(function (f) {
            return {
              key: f.key,
              name: f.name,
              distM: f.distM,
              bearing: bearingRad(walker.lat, walker.lon, f.lat, f.lon),
              arrivalFlash: f.arrivalFlash || 0,
              phase: f.phase
            };
          });
        },
        onOpticalModeChange: function (m) {
          state.opticalMode = m;
          if (dreamBlendWrap) dreamBlendWrap.hidden = m === "device";
        },
        onRequestHorizonLens: function () {
          switchPrimaryLens("horizon");
        },
        onWillOpenModulator: function () {
          hideWelcomeCard();
          setPlayDeckOpen(false);
          closeAllSheets();
        },
        onCanvasInteract: function () {
          if (isLayerOpen(regionSheet) || isLayerOpen(echoesSheet) || isLayerOpen(plantSheet) || isLayerOpen(friendsSheet)) {
            closeAllSheets();
            syncDockButtons();
          }
        },
        onSculptDrop: function (drop) {
          sound.applyDropParams(drop);
          saveState();
        },
        onPluckDrop: function () {
          sound.playFoley("pop");
          sound.playChime([440, 554.37], 0.6);
        },
        onUnlockShowTape: function () {
          sound.playFoley("anchor", { freqs: [293.66, 369.99, 440, 554.37, 659.25] });
          saveState();
        },
        onOpenGrassLightField: function () {
          openEyesUpCurtain("grass");
        },
        onLeaveStone: function () {
          sound.playFoley("anchor", { freqs: [369.99, 440, 554.37] });
          saveState();
        },
        onTapGhostLoop: handleTapGhostLoop,
        onRemoveUserDrop: handleRemoveUserDrop,
        onPlayFoley: function (kind, opts) {
          sound.playFoley(kind, opts);
        }
      })
    : null;

  function countHeardDrops(reg) {
    var c = 0;
    for (var i = 0; i < reg.drops.length; i++) {
      if (reg.drops[i].heard || reg.drops[i].liveTapeUnlocked) c++;
    }
    return c;
  }

  function isDropVeiled(drop, reg) {
    if (drop.kind !== "easter-egg") return false;
    if (drop.heard) return false;
    if (countHeardDrops(reg) >= 2) return false;
    var distM = distanceMeters(walker.lat, walker.lon, drop.lat, drop.lon);
    return distM > 26;
  }

  function pickInitialTargetDrop(reg) {
    var best = null;
    var bestD = Infinity;
    for (var i = 0; i < reg.drops.length; i++) {
      var d = reg.drops[i];
      if (d.stem === "breeze" && reg.drops.length > 1) continue;
      var dm = distanceMeters(walker.lat, walker.lon, d.lat, d.lon);
      if (dm < bestD) {
        bestD = dm;
        best = d;
      }
    }
    return best || reg.drops[0] || null;
  }

  function activateRegion(reg, teleportWalker) {
    state.region = reg;
    if (!Array.isArray(reg.ghostLoops)) {
      reg.ghostLoops = [makeSeededGhostLoop(reg.originLat, reg.originLon, "Kellen")];
    }
    state.insideDropSet.clear();
    state.inPerfectSpot = false;
    activeRegionLabel.textContent = reg.shortName || (reg.name || "").split(" · ")[0] || reg.name;
    if (teleportWalker !== false) {
      walker.lat = reg.originLat;
      walker.lon = reg.originLon;
      walker.targetLat = null;
      walker.targetLon = null;
      walker.pendingModulateDrop = null;
      walker.footprints = [];
    }
    if (fpInstrument && fpInstrument.isActive()) {
      var aim = pickInitialTargetDrop(reg);
      if (aim) fpInstrument.pointTowardDrop(aim, false);
    }
    syncTriadCrestUi();
    syncWeaveButtonUi();
    saveState();
  }

  // ---------------------------------------------------------------------------
  // 7. Native Mobile GPS + Motion Activation & Geofence Park Sense
  // ---------------------------------------------------------------------------
  function syncPassName() {
    [presetIsraelBtn, presetKellenBtn].forEach(function (btn) {
      btn.setAttribute("aria-pressed", String(loginHandleInput.value.trim().toLowerCase() === btn.textContent.toLowerCase()));
    });
  }
  [presetIsraelBtn, presetKellenBtn].forEach(function (btn) {
    btn.addEventListener("click", function () {
      loginHandleInput.value = btn.textContent;
      syncPassName();
    });
  });
  loginHandleInput.addEventListener("input", syncPassName);
  syncPassName();

  bootRegBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var nextChoice = btn.getAttribute("data-region") || "guthrie";
      state.bootChoice = nextChoice;
      syncResponsiveModeHints();
      bootRegBtns.forEach(function (b) {
        b.setAttribute("aria-pressed", b === btn ? "true" : "false");
      });
      if (!state.entered && nextChoice !== "my-gps") {
        var previewReg = findRegion(nextChoice);
        if (previewReg && previewReg !== state.region) {
          activateRegion(previewReg, true);
        }
      }
      syncBootArrivalBanner();
    });
  });

  function rebuildGpsRegion(lat, lon, isRealFix) {
    var subtitle = isRealFix ? "Live GPS + Motion Soundscape" : "Local Walkable Soundscape";
    var next = buildAroundCenterRegion("my-gps", "Where I Stand", subtitle, lat, lon);
    next.gpsAnchored = isRealFix;
    var index = regions.findIndex(function (region) { return region.id === "my-gps"; });
    if (index < 0) {
      regions.splice(1, 0, next);
    } else {
      // Re-center the backing tracks without discarding the listener's tape loops.
      var previous = regions[index];
      var takes = previous.ghostLoops.filter(function (loop) { return loop.isUserWoven; });
      next.ghostLoops = next.ghostLoops.concat(takes).slice(-6);
      next.drops = next.drops.concat(previous.drops.filter(function (drop) {
        return drop.isUserDropped && distanceMeters(lat, lon, drop.lat, drop.lon) <= 180;
      }));
      regions[index] = next;
    }
    return next;
  }

  function ensureWhereIStandRegion(lat, lon, isRealFix) {
    if (isRealFix && distanceMeters(lat, lon, GUTHRIE_LAT, GUTHRIE_LON) < 800) {
      var guthrie = findRegion("guthrie");
      activateRegion(guthrie, false);
      walker.lat = lat;
      walker.lon = lon;
      return guthrie;
    }

    var existing = regions.find(function (region) { return region.id === "my-gps"; });
    if (!existing || (isRealFix && (!existing.gpsAnchored || distanceMeters(existing.originLat, existing.originLon, lat, lon) > 180))) {
      existing = rebuildGpsRegion(lat, lon, isRealFix);
    }
    activateRegion(existing, true);
    return existing;
  }

  var alertedRegionIds = new Set();
  function checkNearbyParksGeofence(lat, lon) {
    if (!state.entered) return;
    for (var i = 0; i < regions.length; i++) {
      var r = regions[i];
      if (r.id === state.region.id || r.id === "my-gps" || alertedRegionIds.has(r.id)) continue;
      var distM = distanceMeters(lat, lon, r.originLat, r.originLon);
      if (distM < 450) {
        alertedRegionIds.add(r.id);
        showParkArrivalNotification({
          region: r,
          eyebrow: "SOUNDSCAPE NEARBY · " + Math.round(distM * 3.28084) + " FT",
          title: r.name,
          sub: r.drops.length + " sounds to explore"
        });
        break;
      }
    }
  }

  function syncStepButtonVisibility() {
    if (fpWalkBtn) {
      fpWalkBtn.hidden = Boolean(state.gpsLive);
    }
  }

  function clearGpsLockTimer() {
    if (state.gpsLockTimer !== null) {
      clearTimeout(state.gpsLockTimer);
      state.gpsLockTimer = null;
    }
  }

  function setGpsLive(on, anchorWhereIStand) {
    clearGpsLockTimer();
    if (!on) {
      state.gpsLive = false;
      state.gpsAcquiring = false;
      state.gpsBestFix = null;
      state.gpsInitialAcc = Infinity;
      state.gpsSpeedMps = 0;
      if (state.gpsWatchId !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(state.gpsWatchId);
        state.gpsWatchId = null;
      }
      gpsModeBtn.classList.remove("is-acquiring");
      gpsModeBtn.setAttribute("aria-pressed", "false");
      gpsModeLabel.textContent = "GPS";
      syncStepButtonVisibility();
      return;
    }

    if (!navigator.geolocation) {
      gpsModeLabel.textContent = "Sim Walk";
      gpsModeBtn.classList.remove("is-acquiring");
      gpsModeBtn.setAttribute("aria-pressed", "false");
      state.gpsLive = false;
      state.gpsAcquiring = false;
      syncStepButtonVisibility();
      return;
    }

    if (state.gpsWatchId !== null) {
      navigator.geolocation.clearWatch(state.gpsWatchId);
      state.gpsWatchId = null;
    }

    // Hold completely steady (zero roaming) until one clean GPS fix is locked!
    walker.targetLat = null;
    walker.targetLon = null;
    walker.pendingModulateDrop = null;

    state.gpsLive = true;
    state.gpsAcquiring = true;
    state.gpsBestFix = null;
    state.gpsInitialAcc = Infinity;
    state.gpsSpeedMps = 0;
    state.lastGpsFixLat = null;
    state.lastGpsFixLon = null;
    state.lastGpsFixAt = 0;

    gpsModeBtn.setAttribute("aria-pressed", "true");
    gpsModeBtn.classList.add("is-acquiring");
    gpsModeLabel.textContent = "Locating";
    syncStepButtonVisibility();

    function commitInitialGpsLock(fix) {
      if (!fix || !state.gpsLive) return;
      clearGpsLockTimer();
      state.gpsAcquiring = false;
      state.gpsLockedAt = performance.now();
      state.gpsInitialAcc = fix.acc;
      state.gpsBestFix = null;
      gpsModeBtn.classList.remove("is-acquiring");
      gpsModeBtn.setAttribute("aria-pressed", "true");
      gpsModeLabel.textContent = "GPS Live";
      syncStepButtonVisibility();

      // Snap cleanly to one single spot (never roam/glide across the map on initial lock!)
      walker.lat = fix.lat;
      walker.lon = fix.lon;
      walker.targetLat = null;
      walker.targetLon = null;
      walker.pendingModulateDrop = null;
      walker.footprints = [];
      state.lastGpsFixLat = fix.lat;
      state.lastGpsFixLon = fix.lon;
      state.lastGpsFixAt = performance.now();

      checkNearbyParksGeofence(fix.lat, fix.lon);
      if (anchorWhereIStand) {
        ensureWhereIStandRegion(fix.lat, fix.lon, true);
        walker.lat = fix.lat;
        walker.lon = fix.lon;
        walker.targetLat = null;
        walker.targetLon = null;
        sound.playFoley("anchor");
      }
    }

    // Safety ceiling: if only coarse fixes arrive, commit best available after 5.5s
    state.gpsLockTimer = setTimeout(function () {
      state.gpsLockTimer = null;
      if (state.gpsAcquiring && state.gpsBestFix) {
        commitInitialGpsLock(state.gpsBestFix);
      }
    }, 5500);

    state.gpsWatchId = navigator.geolocation.watchPosition(
      function (pos) {
        if (!state.gpsLive) return;
        var lat = pos.coords.latitude;
        var lon = pos.coords.longitude;
        var acc = (typeof pos.coords.accuracy === "number" && !isNaN(pos.coords.accuracy) && pos.coords.accuracy > 0)
          ? pos.coords.accuracy
          : 35;
        var nowTs = performance.now();

        // Phase 1: Clean single-spot GPS acquisition (zero roaming!)
        if (state.gpsAcquiring) {
          if (!state.gpsBestFix || acc <= state.gpsBestFix.acc) {
            state.gpsBestFix = { lat: lat, lon: lon, acc: acc, ts: nowTs };
          }
          if (acc <= 28) {
            commitInitialGpsLock(state.gpsBestFix);
          } else {
            // Wait briefly (2.1s) after first coarse fix in case a tight satellite lock follows immediately
            clearGpsLockTimer();
            state.gpsLockTimer = setTimeout(function () {
              state.gpsLockTimer = null;
              if (state.gpsAcquiring && state.gpsBestFix) {
                commitInitialGpsLock(state.gpsBestFix);
              }
            }, 2100);
          }
          return;
        }

        // Phase 2: Post-lock refined snap if initial lock was coarse (>42m) and a tight fix (<20m) lands within 7s
        if (
          state.gpsInitialAcc > 42 &&
          acc <= 20 &&
          nowTs - state.gpsLockedAt < 7000 &&
          state.gpsSpeedMps < 2.2
        ) {
          state.gpsInitialAcc = acc;
          walker.lat = lat;
          walker.lon = lon;
          walker.targetLat = null;
          walker.targetLon = null;
          walker.footprints = [];
          state.lastGpsFixLat = lat;
          state.lastGpsFixLon = lon;
          state.lastGpsFixAt = nowTs;
          if (anchorWhereIStand) {
            ensureWhereIStandRegion(lat, lon, true);
            walker.lat = lat;
            walker.lon = lon;
          }
          return;
        }

        // Reject noisy indoor/cell-bounce spikes once locked
        if (acc > 55) {
          return;
        }

        // Estimate movement speed (m/s) from hardware GPS speed or fix delta so driving is peaceful
        var instSpeed = (typeof pos.coords.speed === "number" && !isNaN(pos.coords.speed) && pos.coords.speed >= 0)
          ? pos.coords.speed
          : null;
        if (instSpeed === null && state.lastGpsFixLat !== null && state.lastGpsFixAt > 0) {
          var dtSec = (nowTs - state.lastGpsFixAt) * 0.001;
          if (dtSec > 0.4 && dtSec < 25) {
            instSpeed = distanceMeters(state.lastGpsFixLat, state.lastGpsFixLon, lat, lon) / dtSec;
          }
        }
        if (instSpeed !== null) {
          state.gpsSpeedMps = lerp(state.gpsSpeedMps, clamp(instSpeed, 0, 45), 0.45);
        }
        state.lastGpsFixLat = lat;
        state.lastGpsFixLon = lon;
        state.lastGpsFixAt = nowTs;

        // If driving in a car (> ~13 mph) with the Play deck closed, release any forgotten latched chord drone
        if (state.gpsSpeedMps > 6.0 && !state.playDeckOpen && state.playLatch) {
          state.playLatch = false;
          if (playLatchBtn) playLatchBtn.setAttribute("aria-pressed", "false");
          latchedDegrees.forEach(function (info) {
            sound.stopLiveNote(info.voiceKey);
          });
          latchedDegrees.clear();
          sound.stopAllLiveNotes();
          syncPlayRibbonHint();
        }

        checkNearbyParksGeofence(lat, lon);

        // Accuracy-aware stationary deadband: prevents GPS drift from roaming while standing still!
        var dMove = distanceMeters(walker.lat, walker.lon, lat, lon);
        var deadbandM = clamp(Math.max(3.5, acc * 0.42), 3.5, 14.0);

        if (dMove < deadbandM) {
          // Standing still inside noise floor: keep exact position rock-steady
          walker.targetLat = null;
          walker.targetLon = null;
          state.gpsSpeedMps *= 0.55;
        } else if (dMove > 140) {
          // Large jump (e.g. emerged from tunnel / changed location): place cleanly in one spot instead of roaming
          walker.lat = lat;
          walker.lon = lon;
          walker.targetLat = null;
          walker.targetLon = null;
        } else {
          // Real human walking: smooth EMA target eliminates jitter while staying responsive
          walker.targetLat = lerp(walker.lat, lat, 0.72);
          walker.targetLon = lerp(walker.lon, lon, 0.72);
        }

        // If the listener drove > 240m away on 'Where I Stand' and has now come to a stop, offer a 1-tap arrival banner!
        if (state.gpsSpeedMps > 5.2) {
          state.wasDrivingSession = true;
        } else if (
          state.wasDrivingSession &&
          state.gpsSpeedMps < 1.35 &&
          state.entered &&
          state.region &&
          state.region.id === "my-gps" &&
          distanceMeters(lat, lon, state.region.originLat, state.region.originLon) > 240
        ) {
          state.wasDrivingSession = false;
          showParkArrivalNotification({
            region: "reanchor-here",
            eyebrow: "NEW GROUND REACHED · LIVE GPS",
            title: "Soundscape Where You Stopped",
            sub: "Tap here to anchor & walk this area"
          });
        }
      },
      function () {
        clearGpsLockTimer();
        state.gpsLive = false;
        state.gpsAcquiring = false;
        state.gpsSpeedMps = 0;
        gpsModeBtn.classList.remove("is-acquiring");
        gpsModeBtn.setAttribute("aria-pressed", "false");
        gpsModeLabel.textContent = "GPS";
        syncStepButtonVisibility();
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 }
    );
  }

  function requestScreenWakeLock() {
    if (navigator.wakeLock && typeof navigator.wakeLock.request === "function") {
      navigator.wakeLock.request("screen").catch(function () {});
    }
  }

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") {
      scheduleViewportResync();
      if (state.entered) requestScreenWakeLock();
    }
  });

  function syncIntroMusicState() {
    var guideVisible = isLayerOpen(fieldGuideModal);
    if (!state.entered) {
      sound.setIntroActive(true, 1.0);
    } else if (guideVisible) {
      sound.setIntroActive(true, 0.55);
    } else {
      sound.setIntroActive(false, 1.0);
    }
  }

  function syncAllSoundButtons() {
    var isMuted = sound.isMuted();
    var pressedStr = isMuted ? "false" : "true";
    var pillLabel = isMuted ? "Muted" : sound.isRunning() ? "Sound on" : "Play sound";
    if (soundToggle) soundToggle.setAttribute("aria-pressed", pressedStr);
    if (soundIconOn) soundIconOn.hidden = isMuted;
    if (soundIconOff) soundIconOff.hidden = !isMuted;
    if (bootAudioBtn) bootAudioBtn.setAttribute("aria-pressed", pressedStr);
    if (guideAudioBtn) guideAudioBtn.setAttribute("aria-pressed", pressedStr);
    if (plantAuditionBar && !plantAuditionBar.hidden) syncPlantAuditionBarUi();
    if (bootAudioLabel) bootAudioLabel.textContent = pillLabel;
    if (guideAudioLabel) guideAudioLabel.textContent = pillLabel;
  }
  sound.setOnStateChange(syncAllSoundButtons);

  function performEnterExperience() {
    blurActiveInputSafe();
    scheduleViewportResync();
    hideParkArrivalNotification();
    var rawLogin = (loginHandleInput.value || "").trim();
    var normalizedId = window.normalizeSecretCloudIdentity
      ? window.normalizeSecretCloudIdentity(rawLogin)
      : { key: (rawLogin || "traveler").toLowerCase(), name: rawLogin || "Traveler", email: "" };
    state.walkerName = normalizedId.name || "Traveler";
    loginHandleInput.value = normalizedId.key === "traveler" ? "" : state.walkerName;
    if (echoesWalkerName) echoesWalkerName.textContent = state.walkerName.toUpperCase();
    if (friendsSelfNameEl) friendsSelfNameEl.textContent = state.walkerName.toUpperCase();
    saveState();
    state.entered = true;
    document.body.classList.remove("is-threshold");
    thresholdEl.classList.add("is-entered");

    sound.init();
    syncIntroMusicState();
    sound.playRecorderChord();
    requestScreenWakeLock();

    if (isMobile && fpInstrument) {
      fpInstrument.enableNativeMotionFromGesture();
    }

    if (state.bootChoice === "my-gps") {
      ensureWhereIStandRegion(35.8704, -97.4252, false);
      setGpsLive(true, true);
    } else {
      // Destination parks enter walkable preview mode (with live compass Motion on mobile + Walk ↑)
      setGpsLive(false, false);
      activateRegion(findRegion(state.bootChoice), true);
    }

    // Make the angled 3D Ground follow view the common default home lens
    state.activeLens = "ground";
    viewCam.distM = GROUND_FOLLOW_DIST_M;
    viewCam.targetDistM = GROUND_FOLLOW_DIST_M;
    viewCam.zoomRate = 4.8;
    syncDockButtons();
    // Reduced-motion entry locks synchronously. Load invitations before that callback.
    if (multiplayer) {
      multiplayer.setIdentity(rawLogin || state.walkerName, {
        lat: walker.lat,
        lon: walker.lon,
        heading: fpInstrument ? fpInstrument.getHeading() : viewCam.yaw,
        regionId: state.region.id,
        regionName: state.region.shortName || state.region.name
      });
      syncFriendsPillUi();
    }
    if (fpInstrument) {
      var initialAim = pickInitialTargetDrop(state.region);
      fpInstrument.enterInstrument(initialAim, state.region.drops, "ground");
      viewCam.yaw = fpInstrument.getHeading();
    }
  }

  listeningPass.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!state.entered) performEnterExperience();
  });

  gpsModeBtn.addEventListener("click", function () {
    sound.init();
    if (state.gpsLive) {
      setGpsLive(false, false);
    } else {
      setGpsLive(true, true);
    }
  });

  // Track whether audio was already running prior to this pointer/touch gesture
  var audioWasRunningBeforePress = false;

  function handleAudioToggleButtonClick() {
    // On iOS Safari before first-touch unlock, tapping the pulsing sound icon should unlock & play rather than mute!
    if (!audioWasRunningBeforePress && !sound.isMuted()) {
      sound.unlockFromGesture();
      syncIntroMusicState();
      syncAllSoundButtons();
      return;
    }
    var nextMute = !sound.isMuted();
    sound.setMuted(nextMute);
    if (!nextMute) {
      sound.unlockFromGesture();
      syncIntroMusicState();
    }
    syncAllSoundButtons();
  }

  soundToggle.addEventListener("click", handleAudioToggleButtonClick);
  if (bootAudioBtn) bootAudioBtn.addEventListener("click", handleAudioToggleButtonClick);
  if (guideAudioBtn) guideAudioBtn.addEventListener("click", handleAudioToggleButtonClick);

  // --- Global Zero-Latency Tactile Analog Foley Delegation (Pops, Crackles, Lens, Detents) ---
  var lastFoleyAt = 0;
  var lastTouchGestureAt = 0;

  function classifyControlFoley(btnEl) {
    if (!btnEl || !btnEl.classList) return { kind: "pop", opts: {} };
    var id = btnEl.id || "";

    // Footstep crunch on Walk ↑
    if (id === "fp-walk-btn") {
      return { kind: "step", opts: {} };
    }

    // OLED curtain dim triggers
    if (id === "open-eyes-up-btn" || id === "tape-grass-light-btn" || id === "show-light-field-btn") {
      return { kind: "curtainDim", opts: {} };
    }

    // Optical lens & view mode transitions
    if (
      id === "tab-horizon-btn" ||
      id === "tab-ground-btn" ||
      id === "ground-expand-btn" ||
      id === "mode-ar-btn" ||
      id === "mode-device-btn" ||
      id === "zoom-archive-btn"
    ) {
      var dir;
      if (id === "ground-expand-btn") {
        dir = viewCam.targetDistM >= 185 ? "down" : "up";
      } else {
        dir = (id === "tab-ground-btn" || id === "mode-device-btn" || id === "zoom-archive-btn") ? "down" : "up";
      }
      return { kind: "lens", opts: { dir: dir } };
    }

    // Close / dismiss controls
    if (
      btnEl.classList.contains("sheet-close") ||
      btnEl.classList.contains("arrival-dismiss") ||
      btnEl.classList.contains("guide-skip-btn") ||
      id === "close-encounter-btn" ||
      id === "close-play-deck-btn"
    ) {
      return { kind: "sheetClose", opts: {} };
    }

    // Bottom sheets & play deck open/close toggle
    if (id === "tab-play-btn") {
      return { kind: state.playDeckOpen ? "sheetClose" : "sheetOpen", opts: {} };
    }
    if (id === "tab-drop-btn") {
      return { kind: isLayerOpen(plantSheet) ? "sheetClose" : "sheetOpen", opts: {} };
    }
    if (id === "tab-echoes-btn") {
      return { kind: isLayerOpen(echoesSheet) ? "sheetClose" : "sheetOpen", opts: {} };
    }
    if (id === "region-picker-btn") {
      return { kind: isLayerOpen(regionSheet) ? "sheetClose" : "sheetOpen", opts: {} };
    }
    if (id === "friends-pill-btn") {
      return { kind: isLayerOpen(friendsSheet) ? "sheetClose" : "sheetOpen", opts: {} };
    }
    if (id === "friend-alert-dismiss-btn" || id === "invite-dismiss-btn") {
      return { kind: "sheetClose", opts: {} };
    }
    if (id === "friend-alert-view-btn" || id === "friend-edge-indicator") {
      return { kind: "lens", opts: { dir: "up" } };
    }

    // Paper, zine & vinyl crackle controls (Field Guide flips, 4-style Invite Cards, Paper Zine take)
    if (
      btnEl.classList.contains("qr-style-btn") ||
      btnEl.classList.contains("guide-tab") ||
      id === "guide-prev-btn" ||
      (id === "guide-next-btn" && btnEl.textContent.indexOf("Next") !== -1) ||
      btnEl.getAttribute("data-atmo") === "herbarium" ||
      id === "boot-guide-btn" ||
      id === "open-guide-btn" ||
      id === "boot-scan-qr-btn" ||
      id === "open-qr-from-echoes"
    ) {
      return { kind: "crackle", opts: {} };
    }

    // Primary stamped card actions keep the physical vintage typewriter carriage strike
    if (
      id === "park-arrival-tap" ||
      id === "enter-field-btn" ||
      id === "create-region-btn" ||
      btnEl.type === "submit" ||
      btnEl.classList.contains("enter-btn") ||
      btnEl.classList.contains("guide-nav-primary") ||
      btnEl.classList.contains("sheet-cta-btn") ||
      btnEl.classList.contains("attune-btn") ||
      btnEl.classList.contains("welcome-activity-btn")
    ) {
      return { kind: "typewriter", opts: { strike: "return" } };
    }

    // Toggle switches play a warm settling popOff when turning OFF
    if (
      (id === "gps-mode-btn" ||
        id === "fp-compass-btn" ||
        id === "ar-cam-btn" ||
        id === "play-latch-btn" ||
        id === "play-live-tape-btn" ||
        btnEl.classList.contains("map-label-toggle")) &&
      btnEl.getAttribute("aria-pressed") === "true"
    ) {
      return { kind: "popOff", opts: {} };
    }

    // Warm organic bubble/cork pop + whisper vinyl speck for pills, park rows, weather takes & chips
    return { kind: "pop", opts: {} };
  }

  function handleInteractivePressGesture(e, isTouch) {
    audioWasRunningBeforePress = sound.isRunning();
    if (isTouch) lastTouchGestureAt = performance.now();
    else if (performance.now() - lastTouchGestureAt < 650) {
      // Ignore synthesized compatibility mousedown following a touchstart on mobile Safari
      return;
    }

    sound.unlockFromGesture();

    var rawTarget = e.target;
    var btn = rawTarget && rawTarget.closest
      ? rawTarget.closest("button, a.pass-link-btn, [role='tab'], .nearby-item, .region-item")
      : null;
    if (!btn || btn.disabled || btn.getAttribute("aria-disabled") === "true") return;

    var nowMs = performance.now();
    if (nowMs - lastFoleyAt < 48) return;
    lastFoleyAt = nowMs;

    var isAudioBtn = btn === soundToggle || btn === bootAudioBtn || btn === guideAudioBtn;
    var forceAudible = isAudioBtn && sound.isMuted();
    var spec = classifyControlFoley(btn);
    if (forceAudible) spec.opts.forceAudible = true;
    sound.playFoley(spec.kind, spec.opts);
  }

  window.addEventListener("touchstart", function (e) {
    handleInteractivePressGesture(e, true);
  }, { capture: true, passive: true });

  window.addEventListener("mousedown", function (e) {
    if (e.button !== 0) return;
    handleInteractivePressGesture(e, false);
  }, { capture: true, passive: true });

  // Backup iOS WebKit audio unlock on touchend & click
  window.addEventListener("touchend", function () {
    sound.unlockFromGesture();
  }, { capture: true, passive: true });

  window.addEventListener("click", function () {
    sound.unlockFromGesture();
  }, { capture: true, passive: true });

  window.addEventListener("keydown", function (e) {
    if (e.repeat) return;
    audioWasRunningBeforePress = sound.isRunning();
    sound.unlockFromGesture();

    var tgt = e.target;
    if (tgt && tgt.tagName === "INPUT" && tgt.type !== "range") {
      if (e.key === "Enter") {
        sound.playTypewriterClick("return", false);
      } else if (e.key === "Backspace" || e.key.length === 1) {
        sound.playTypewriterClick("soft", false);
      }
      return;
    }

    if ((e.key === "Enter" || e.key === " ") && tgt && tgt.closest) {
      var focusedBtn = tgt.closest("button, a.pass-link-btn, [role='tab']");
      if (focusedBtn && !focusedBtn.disabled) {
        var nowK = performance.now();
        if (nowK - lastFoleyAt >= 48) {
          lastFoleyAt = nowK;
          var specK = classifyControlFoley(focusedBtn);
          sound.playFoley(specK.kind, specK.opts);
        }
      }
    } else if (isLayerOpen(fieldGuideModal) && (e.key === "ArrowRight" || e.key === "ArrowLeft" || e.key === "Escape")) {
      sound.playFoley(e.key === "Escape" ? "sheetClose" : "crackle");
    }
  }, { capture: true });

  // Musical walnut/brass rotary micro-detents on ALL range sliders across the instrument
  document.addEventListener("input", function (e) {
    var tgt = e.target;
    if (tgt && tgt.tagName === "INPUT" && tgt.type === "range") {
      var min = Number(tgt.min || 0);
      var max = Number(tgt.max || 100);
      var val = Number(tgt.value || 0);
      var norm = max > min ? (val - min) / (max - min) : 0.5;
      sound.playFoley("tick", { norm: norm });
    }
  }, { passive: true });

  // ---------------------------------------------------------------------------
  // 8. Live-Play Ethereal Granular Pad & 7.5-Second GPS Tape Loop Recorder
  // ---------------------------------------------------------------------------
  var activePointers = new Map();
  var latchedDegrees = new Map();
  var activeKeyDegrees = new Map();
  var ribbonMotes = [];

  function syncRibbonCanvasSize() {
    if (!harmonicRibbon) return;
    var rect = harmonicRibbon.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    var tw = Math.round(rect.width * state.dpr);
    var th = Math.round(rect.height * state.dpr);
    if (Math.abs(harmonicRibbon.width - tw) > 2 || Math.abs(harmonicRibbon.height - th) > 2) {
      harmonicRibbon.width = tw;
      harmonicRibbon.height = th;
    }
  }

  function syncPlayRibbonHint() {
    if (!playRibbonHint) return;
    var hints = (window.SECRET_CLOUD_GUIDE && window.SECRET_CLOUD_GUIDE.hints) || {};
    var isRec = state.weaveMode === "recording" || state.weaveMode === "armed";
    playRibbonHint.classList.toggle("is-recording", isRec);
    if (state.weaveMode === "recording") {
      playRibbonHint.textContent = hints.ribbonRecording || "Recording. Tap Stop to finish early.";
    } else if (state.weaveMode === "armed") {
      playRibbonHint.textContent = hints.ribbonArmed || "Play a note to start your 7.5-second loop.";
    } else if (state.playLatch) {
      playRibbonHint.textContent = hints.ribbonHold || "Hold is active · tap plates to latch or release a hands-free chord drone while walking";
    } else {
      playRibbonHint.textContent = hints.ribbonIdle || "Glide up for shimmer. Tap Weave to cut a tape loop.";
    }
  }

  function syncWeaveButtonUi() {
    if (!playWeaveBtn) return;
    var loops = state.region.ghostLoops || [];
    var userLoops = loops.filter(function (l) { return l.isUserWoven; }).length;
    if (state.weaveMode === "armed") {
      playWeaveBtn.setAttribute("aria-pressed", "true");
      playWeaveBtn.classList.remove("has-loop");
      playWeaveBtn.textContent = "\u25CF Touch Note";
    } else if (state.weaveMode === "recording") {
      playWeaveBtn.setAttribute("aria-pressed", "true");
      playWeaveBtn.classList.remove("has-loop");
      playWeaveBtn.textContent = "\u25A0 Stop";
    } else {
      playWeaveBtn.setAttribute("aria-pressed", "false");
      playWeaveBtn.classList.toggle("has-loop", userLoops > 0);
      playWeaveBtn.textContent = userLoops > 0 ? "\u25CF Weave · " + loops.length : "\u25CF Weave";
      if (weaveProgressBar) weaveProgressBar.style.width = "0%";
    }
    syncPlayRibbonHint();
  }

  function armGhostLoopWeaver() {
    state.weaveMode = "armed";
    state.weaveNotes = [];
    if (weaveProgressBar) weaveProgressBar.style.width = "8%";
    syncWeaveButtonUi();
  }

  function finishGhostLoopRecording() {
    if (state.weaveNotes.length === 0) {
      state.weaveMode = "idle";
      syncWeaveButtonUi();
      return;
    }
    if (!Array.isArray(state.region.ghostLoops)) state.region.ghostLoops = [];
    var loopObj = {
      id: "loop-" + Date.now(),
      author: state.walkerName,
      isUserWoven: true,
      lat: walker.lat,
      lon: walker.lon,
      notes: state.weaveNotes.slice(),
      pulse: 1.0
    };
    state.region.ghostLoops.push(loopObj);
    if (state.region.ghostLoops.length > 6) state.region.ghostLoops.shift();

    state.weaveMode = "idle";
    state.weaveNotes = [];
    syncWeaveButtonUi();
    saveState();

    sound.playFoley("anchor", { freqs: [293.66, 440.0, 554.37, 659.25] });
    triggerWelcomeCeremony({
      eyebrow: "TAPE LOOP",
      title: "Take saved here",
      line: "Walk away to fade it out. Find it again in Echoes.",
      depthPct: 92,
      hue: [100, 203, 176],
      actionKind: "triad",
      actionLabel: "&#10022; Walk to Next Stem",
      durationMs: 4800
    });
  }

  if (playWeaveBtn) {
    playWeaveBtn.addEventListener("click", function () {
      sound.init();
      if (state.weaveMode === "idle") {
        armGhostLoopWeaver();
      } else if (state.weaveMode === "recording") {
        finishGhostLoopRecording();
      } else {
        state.weaveMode = "idle";
        syncWeaveButtonUi();
      }
    });
  }

  function recordNoteIntoWeave(degreeIdx, yNorm) {
    var now = performance.now();
    if (state.weaveMode === "armed") {
      state.weaveMode = "recording";
      state.weaveStartAt = now;
      state.weaveNotes = [];
      syncWeaveButtonUi();
    }
    if (state.weaveMode === "recording") {
      var off = clamp((now - state.weaveStartAt) * 0.001, 0, GHOST_LOOP_LEN_SEC - 0.05);
      if (state.weaveNotes.length < 24) {
        state.weaveNotes.push({
          offsetSec: Number(off.toFixed(3)),
          degreeIdx: degreeIdx,
          yNorm: Number(yNorm.toFixed(2)),
          preset: sound.getVoicePreset()
        });
      }
    }
  }

  function emitLiveRipple(degreeIdx, yNorm) {
    recordNoteIntoWeave(degreeIdx, yNorm);

    state.liveRipples.push({
      born: performance.now(),
      age: 0,
      degree: degreeIdx,
      bright: clamp(yNorm, 0.1, 1.0),
      hue: RIBBON_DEGREES[clamp(degreeIdx, 0, 6)].hue
    });
    if (state.liveRipples.length > 14) state.liveRipples.shift();

    for (var m = 0; m < 4; m++) {
      ribbonMotes.push({
        xNorm: (degreeIdx + 0.2 + Math.random() * 0.6) / 7,
        yNorm: clamp(1 - yNorm, 0.1, 0.9),
        vy: 0.22 + Math.random() * 0.35,
        vx: (Math.random() - 0.5) * 0.05,
        life: 1.0,
        hue: RIBBON_DEGREES[clamp(degreeIdx, 0, 6)].hue
      });
    }
    if (ribbonMotes.length > 48) ribbonMotes.splice(0, ribbonMotes.length - 48);
  }

  function setPlayDeckOpen(open) {
    state.playDeckOpen = Boolean(open);
    if (state.playDeckOpen) {
      hideWelcomeCard();
      if (fpInstrument && fpInstrument.isModulatorOpen()) {
        fpInstrument.closeModulator(true);
      }
      closeAllSheets();
      openAnimatedLayer(livePlayDeck);
      syncRibbonCanvasSize();
      syncWeaveButtonUi();
    } else {
      closeAnimatedLayer(livePlayDeck, 290);
      if (state.weaveMode === "recording" && state.weaveNotes.length > 0) {
        finishGhostLoopRecording();
      } else if (state.weaveMode === "armed") {
        state.weaveMode = "idle";
        syncWeaveButtonUi();
      }
      if (!state.playLatch) {
        activePointers.forEach(function (info) {
          sound.stopLiveNote(info.voiceKey);
        });
        activePointers.clear();
      }
    }
    syncDockButtons();
  }

  if (closePlayDeckBtn) {
    closePlayDeckBtn.addEventListener("click", function () {
      setPlayDeckOpen(false);
    });
  }

  voiceBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var preset = btn.getAttribute("data-voice") || "pad";
      sound.setVoicePreset(preset);
      voiceBtns.forEach(function (b) {
        b.setAttribute("aria-pressed", b === btn ? "true" : "false");
      });
      if (state.playLatch && latchedDegrees.size > 0) {
        var entries = Array.from(latchedDegrees.entries());
        entries.forEach(function (pair) {
          sound.stopLiveNote(pair[1].voiceKey);
          var newKey = "latch-" + pair[0] + "-" + Date.now();
          pair[1].voiceKey = newKey;
          sound.startLiveNote(newKey, pair[0], pair[1].yNorm);
        });
      }
    });
  });

  playOctBtn.addEventListener("click", function () {
    var oct = sound.cycleOctave();
    playOctBtn.textContent = oct > 0 ? "Oct +1" : oct < 0 ? "Oct -1" : "Oct 0";
    if (playScaleLabel) {
      playScaleLabel.textContent = oct > 0 ? "D MAJ9 +1" : oct < 0 ? "D MAJ9 -1" : "D MAJ9";
    }
  });

  playLatchBtn.addEventListener("click", function () {
    state.playLatch = !state.playLatch;
    playLatchBtn.setAttribute("aria-pressed", state.playLatch ? "true" : "false");
    if (!state.playLatch) {
      latchedDegrees.forEach(function (info) {
        sound.stopLiveNote(info.voiceKey);
      });
      latchedDegrees.clear();
    }
    syncPlayRibbonHint();
  });

  playGrainSlider.addEventListener("input", function () {
    var pct = Number(playGrainSlider.value);
    playGrainVal.textContent = pct + "%";
    sound.setGrainAmount(pct / 100);
  });

  playSpaceSlider.addEventListener("input", function () {
    var pct = Number(playSpaceSlider.value);
    playSpaceVal.textContent = pct + "%";
    sound.setSpaceAmount(pct / 100);
  });

  function pointerCoordsOnRibbon(e) {
    var rect = harmonicRibbon.getBoundingClientRect();
    var xNorm = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 0.9999);
    var yNorm = clamp(1 - (e.clientY - rect.top) / Math.max(1, rect.height), 0.05, 1.0);
    var degreeIdx = clamp(Math.floor(xNorm * 7), 0, 6);
    return { xNorm: xNorm, yNorm: yNorm, degreeIdx: degreeIdx };
  }

  if (harmonicRibbon) {
    harmonicRibbon.addEventListener("pointerdown", function (e) {
      e.preventDefault();
      sound.init();
      harmonicRibbon.setPointerCapture(e.pointerId);
      var pt = pointerCoordsOnRibbon(e);

      if (state.playLatch) {
        if (latchedDegrees.has(pt.degreeIdx)) {
          var old = latchedDegrees.get(pt.degreeIdx);
          sound.stopLiveNote(old.voiceKey);
          latchedDegrees.delete(pt.degreeIdx);
          return;
        }
        var lKey = "latch-" + pt.degreeIdx + "-" + Date.now();
        latchedDegrees.set(pt.degreeIdx, { yNorm: pt.yNorm, voiceKey: lKey });
        sound.startLiveNote(lKey, pt.degreeIdx, pt.yNorm);
        activePointers.set(e.pointerId, { degreeIdx: pt.degreeIdx, xNorm: pt.xNorm, yNorm: pt.yNorm, voiceKey: lKey, isLatch: true });
        emitLiveRipple(pt.degreeIdx, pt.yNorm);
        return;
      }

      var vKey = "ptr-" + e.pointerId;
      sound.startLiveNote(vKey, pt.degreeIdx, pt.yNorm);
      activePointers.set(e.pointerId, { degreeIdx: pt.degreeIdx, xNorm: pt.xNorm, yNorm: pt.yNorm, voiceKey: vKey, isLatch: false });
      emitLiveRipple(pt.degreeIdx, pt.yNorm);
    });

    harmonicRibbon.addEventListener("pointermove", function (e) {
      if (!activePointers.has(e.pointerId)) return;
      var info = activePointers.get(e.pointerId);
      var pt = pointerCoordsOnRibbon(e);
      info.xNorm = pt.xNorm;
      info.yNorm = pt.yNorm;

      if (pt.degreeIdx !== info.degreeIdx) {
        if (info.isLatch) {
          if (!latchedDegrees.has(pt.degreeIdx)) {
            var nlKey = "latch-" + pt.degreeIdx + "-" + Date.now();
            latchedDegrees.set(pt.degreeIdx, { yNorm: pt.yNorm, voiceKey: nlKey });
            sound.startLiveNote(nlKey, pt.degreeIdx, pt.yNorm);
            info.voiceKey = nlKey;
            info.degreeIdx = pt.degreeIdx;
            emitLiveRipple(pt.degreeIdx, pt.yNorm);
          }
        } else {
          sound.stopLiveNote(info.voiceKey);
          var nextKey = "ptr-" + e.pointerId + "-" + pt.degreeIdx + "-" + Date.now();
          info.voiceKey = nextKey;
          info.degreeIdx = pt.degreeIdx;
          sound.startLiveNote(nextKey, pt.degreeIdx, pt.yNorm);
          emitLiveRipple(pt.degreeIdx, pt.yNorm);
        }
      } else {
        sound.updateLiveNote(info.voiceKey, pt.yNorm);
        if (info.isLatch && latchedDegrees.has(info.degreeIdx)) {
          latchedDegrees.get(info.degreeIdx).yNorm = pt.yNorm;
        }
      }
    });

    function endRibbonPointer(e) {
      if (!activePointers.has(e.pointerId)) return;
      var info = activePointers.get(e.pointerId);
      activePointers.delete(e.pointerId);
      if (!info.isLatch) {
        sound.stopLiveNote(info.voiceKey);
      }
    }
    harmonicRibbon.addEventListener("pointerup", endRibbonPointer);
    harmonicRibbon.addEventListener("pointercancel", endRibbonPointer);
  }

  var KEY_TO_DEGREE = {
    "1": 0, "2": 1, "3": 2, "4": 3, "5": 4, "6": 5, "7": 6,
    "z": 0, "x": 1, "c": 2, "v": 3, "b": 4, "n": 5, "m": 6
  };

  window.addEventListener("keydown", function (e) {
    if (document.activeElement && document.activeElement.tagName === "INPUT") return;
    if (state.eyesUpOpen && !e.repeat) {
      if (e.key === "Escape" || e.key === " " || e.key === "Enter" || e.key.toLowerCase() === "e") {
        e.preventDefault();
        closeEyesUpCurtain();
        return;
      }
    }
    if (isLayerOpen(fieldGuideModal) || isLayerOpen(invitePopupModal)) return;
    if (isLayerOpen(qrModal)) {
      if (e.key === "Escape") {
        sound.playFoley("sheetClose");
        closeAnimatedLayer(qrModal, 280);
      }
      return;
    }
    if ((e.key === "?" || (e.key === "/" && e.shiftKey)) && !e.repeat) {
      e.preventDefault();
      if (fieldGuideApi) fieldGuideApi.open(0);
      return;
    }
    if (!state.entered || e.repeat) return;
    var k = e.key.toLowerCase();
    if (k === "e" && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      openEyesUpCurtain("walk");
      return;
    }
    if (Object.prototype.hasOwnProperty.call(KEY_TO_DEGREE, k)) {
      var degIdx = KEY_TO_DEGREE[k];
      if (!activeKeyDegrees.has(k)) {
        sound.init();
        var vKey = "kbd-" + k + "-" + Date.now();
        activeKeyDegrees.set(k, { degreeIdx: degIdx, voiceKey: vKey });
        sound.startLiveNote(vKey, degIdx, 0.68);
        emitLiveRipple(degIdx, 0.68);
      }
    } else if (e.key === "Escape") {
      hideWelcomeCard();
      closeAllSheets();
      if (state.playDeckOpen) setPlayDeckOpen(false);
      syncDockButtons();
    }
  });

  window.addEventListener("keyup", function (e) {
    var k = e.key.toLowerCase();
    if (activeKeyDegrees.has(k)) {
      var info = activeKeyDegrees.get(k);
      activeKeyDegrees.delete(k);
      if (!state.playLatch) {
        sound.stopLiveNote(info.voiceKey);
      } else if (!latchedDegrees.has(info.degreeIdx)) {
        latchedDegrees.set(info.degreeIdx, { yNorm: 0.68, voiceKey: info.voiceKey });
      }
    }
  });

  function isDegreeActive(degIdx) {
    var hit = { active: false, yNorm: 0.55 };
    latchedDegrees.forEach(function (v, k) {
      if (k === degIdx) { hit.active = true; hit.yNorm = v.yNorm; }
    });
    activePointers.forEach(function (v) {
      if (v.degreeIdx === degIdx) { hit.active = true; hit.yNorm = v.yNorm; }
    });
    activeKeyDegrees.forEach(function (v) {
      if (v.degreeIdx === degIdx) { hit.active = true; hit.yNorm = 0.68; }
    });
    return hit;
  }

  function renderHarmonicRibbon(tSec, dt) {
    if (!state.playDeckOpen || !harmonicRibbon || !ribbonCtx) return;
    syncRibbonCanvasSize();
    var w = harmonicRibbon.width / state.dpr;
    var h = harmonicRibbon.height / state.dpr;
    if (w < 10 || h < 10) return;

    var ctx = ribbonCtx;
    ctx.save();
    ctx.scale(state.dpr, state.dpr);
    ctx.clearRect(0, 0, w, h);

    var colW = w / 7;
    var density = Number(playGrainSlider.value) / 100;
    var hall = Number(playSpaceSlider.value) / 100;

    for (var r = 1; r <= 3; r++) {
      var gy = (r / 4) * h;
      ctx.strokeStyle = "rgba(239, 233, 220, 0.06)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    for (var i = 0; i < 7; i++) {
      var deg = RIBBON_DEGREES[i];
      var x0 = i * colW;
      var cx = x0 + colW * 0.5;
      var st = isDegreeActive(i);
      var rgb = deg.hue[0] + ", " + deg.hue[1] + ", " + deg.hue[2];

      // The idle strings reflect grain density and reverb spread before the first note.
      var halo = ctx.createRadialGradient(cx, h / 2, 0, cx, h / 2, colW * (0.38 + hall));
      halo.addColorStop(0, "rgba(" + rgb + ",0.26)");
      halo.addColorStop(1, "rgba(" + rgb + ",0)");
      ctx.fillStyle = halo;
      ctx.fillRect(x0 + 1, 0, colW - 2, h);
      ctx.fillStyle = "rgba(" + rgb + ",0.85)";
      for (var g = 0; g < Math.round(18 * density); g++) {
        var phase = i * 43 + g * 13.7;
        var gx = cx + Math.sin(phase + tSec * 0.6) * colW * 0.32;
        var grainY = 22 + (h - 52) * (0.5 + 0.49 * Math.cos(phase * 2 + tSec * 0.46));
        ctx.fillRect(gx, grainY, 1.4, 1.4);
      }
      if (st.active) {
        var touchY = clamp((1 - st.yNorm) * h, 10, h - 10);
        var grd = ctx.createRadialGradient(cx, touchY, 3, cx, touchY, Math.max(colW, h * 0.85));
        grd.addColorStop(0, "rgba(255, 246, 218, 0.42)");
        grd.addColorStop(0.38, "rgba(" + rgb + ", 0.24)");
        grd.addColorStop(1, "rgba(" + rgb + ", 0.02)");
        ctx.fillStyle = grd;
        ctx.fillRect(x0 + 1, 1, colW - 2, h - 2);
      }

      if (i > 0) {
        ctx.strokeStyle = "rgba(235, 182, 91, 0.18)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x0, 6);
        ctx.lineTo(x0, h - 6);
        ctx.stroke();
      }

      var amp = st.active ? (3.5 + st.yNorm * 6.5) : 1.8;
      var freqVis = 2 + i * 0.65;
      ctx.strokeStyle = st.active
        ? "rgba(255, 244, 212, 0.92)"
        : "rgba(" + rgb + ", 0.76)";
      ctx.lineWidth = st.active ? 1.65 : 1.0;
      ctx.beginPath();
      for (var sy = 10; sy <= h - 24; sy += 5) {
        var normY = (sy - 10) / Math.max(1, h - 34);
        var env = Math.sin(normY * Math.PI);
        var sway = Math.sin(tSec * (st.active ? 16 : 2) * (1 + i * 0.14) + normY * freqVis) * amp * env;
        if (sy === 10) ctx.moveTo(cx + sway, sy);
        else ctx.lineTo(cx + sway, sy);
      }
      ctx.stroke();

      if (st.active) {
        var nodeY = clamp((1 - st.yNorm) * (h - 28) + 10, 12, h - 26);
        ctx.strokeStyle = "rgba(248, 228, 184, 0.85)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(cx, nodeY, 6 + Math.sin(tSec * 8) * 1.5, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.textAlign = "center";
      ctx.font = "500 12px 'DM Mono', monospace";
      ctx.fillStyle = st.active ? "#fff5da" : "#fff2de";
      ctx.fillText(deg.note, cx, h - 9);

      ctx.font = "500 9px 'DM Mono', monospace";
      ctx.fillStyle = st.active ? "#fff5cd" : "#ffe2b6";
      ctx.fillText(deg.sub, cx, 13);
    }

    for (var m = ribbonMotes.length - 1; m >= 0; m--) {
      var mt = ribbonMotes[m];
      mt.yNorm -= mt.vy * dt;
      mt.xNorm += mt.vx * dt;
      mt.life -= dt * 0.92;
      if (mt.life <= 0 || mt.yNorm < 0) {
        ribbonMotes.splice(m, 1);
        continue;
      }
      ctx.fillStyle = "rgba(" + mt.hue[0] + "," + mt.hue[1] + "," + mt.hue[2] + "," + clamp(mt.life * 0.8, 0, 1).toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(mt.xNorm * w, mt.yNorm * h, 1.4 + mt.life * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // Advance tape loops in the active park
  function stepSpatialGhostLoops(now, dt) {
    if (!state.entered) return;
    if (state.weaveMode === "recording") {
      var recElapsed = (now - state.weaveStartAt) * 0.001;
      if (weaveProgressBar) {
        weaveProgressBar.style.width = clamp((recElapsed / GHOST_LOOP_LEN_SEC) * 100, 0, 100).toFixed(1) + "%";
      }
      if (recElapsed >= GHOST_LOOP_LEN_SEC) {
        finishGhostLoopRecording();
      }
    }

    var prevCursor = state.ghostClockSec;
    state.ghostClockSec = (state.ghostClockSec + dt) % GHOST_LOOP_LEN_SEC;
    var wrapped = state.ghostClockSec < prevCursor;

    var loops = state.region.ghostLoops || [];
    var heading = fpInstrument ? fpInstrument.getHeading() : viewCam.yaw;
    var cosLat = Math.cos((walker.lat * Math.PI) / 180);
    var projected = [];

    for (var i = 0; i < loops.length; i++) {
      var glp = loops[i];
      glp.pulse = Math.max(0, (glp.pulse || 0) - dt * 2.2);
      var eastM = (glp.lon - walker.lon) * 111320 * cosLat;
      var northM = (glp.lat - walker.lat) * 111320;
      var distM = Math.hypot(eastM, northM);
      var bearing = Math.atan2(eastM, northM);
      var relAngle = wrapAngle(bearing - heading);
      var pan = clamp(Math.sin(relAngle), -0.9, 0.9);
      var gainScale = distM <= 5 ? 1.0 : distM >= GHOST_LOOP_RADIUS_M ? 0 : Math.pow(1 - (distM - 5) / (GHOST_LOOP_RADIUS_M - 5), 1.5);

      var notes = glp.notes || [];
      for (var n = 0; n < notes.length; n++) {
        var nt = notes[n];
        var hit = wrapped
          ? (nt.offsetSec >= prevCursor || nt.offsetSec < state.ghostClockSec)
          : (nt.offsetSec >= prevCursor && nt.offsetSec < state.ghostClockSec);
        if (hit) {
          glp.pulse = 1.0;
          if (gainScale > 0.02 && state.weaveMode !== "recording") {
            sound.playSpatialGhostNote(nt.degreeIdx, nt.yNorm, nt.preset, gainScale, pan);
          }
        }
      }

      projected.push({
        ref: glp,
        author: glp.author || "Listener",
        eastM: eastM,
        northM: northM,
        distM: distM,
        bearing: bearing,
        pulse: glp.pulse
      });
    }

    state.projectedGhostLoops = projected;
  }

  // ---------------------------------------------------------------------------
  // 9. 5-Tab Musician's Dock, Region Cloud Seeder, + Drop & Echoes Sheets
  // ---------------------------------------------------------------------------
  function stopPlantCaptureAndAudition() {
    sound.stopAudition();
    sound.stopDropStudioPreview();
    if (plantAuditionBtn) plantAuditionBtn.textContent = "\u25B6 Play";
    if (plantFileAuditionBtn) plantFileAuditionBtn.textContent = "\u25B6 Play";
    if (plantAuditionBar) plantAuditionBar.classList.add("is-paused");
    if (micRecordTimerId !== null) {
      clearInterval(micRecordTimerId);
      micRecordTimerId = null;
    }
    if (activeMicRecorder && activeMicRecorder.state === "recording") {
      try { activeMicRecorder.stop(); } catch (_) {}
    }
    if (activeMicStream) {
      try {
        activeMicStream.getTracks().forEach(function (t) { t.stop(); });
      } catch (_) {}
      activeMicStream = null;
    }
    if (plantMicBtn) plantMicBtn.classList.remove("is-recording");
  }

  function closeAllSheets() {
    blurActiveInputSafe();
    if (isLayerOpen(plantSheet)) {
      stopPlantCaptureAndAudition();
    }
    closeAnimatedLayer(regionSheet, 290);
    closeAnimatedLayer(plantSheet, 290);
    closeAnimatedLayer(echoesSheet, 290);
    closeAnimatedLayer(friendsSheet, 290);
    regionPickerBtn.setAttribute("aria-expanded", "false");
    if (friendsPillBtn) friendsPillBtn.setAttribute("aria-expanded", "false");
    state.plantPreview = null;
    scheduleViewportResync();
  }

  function syncDockButtons() {
    var dropOpen = isLayerOpen(plantSheet);
    var echoesOpen = isLayerOpen(echoesSheet);
    var horizonActive = state.activeLens === "horizon" && !dropOpen && !echoesOpen;
    var groundActive = state.activeLens === "ground" && !dropOpen && !echoesOpen;

    [
      [tabHorizonBtn, horizonActive],
      [tabGroundBtn, groundActive],
      [tabPlayBtn, state.playDeckOpen],
      [tabDropBtn, dropOpen],
      [tabEchoesBtn, echoesOpen]
    ].forEach(function (pair) {
      if (!pair[0]) return;
      pair[0].classList.toggle("is-active", pair[1]);
      pair[0].setAttribute("aria-pressed", pair[1] ? "true" : "false");
    });
  }

  function syncGroundExpandUi() {
    if (!groundExpandBtn) return;
    var isExpanded = viewCam.targetDistM >= 185 || viewCam.distM >= 195;
    groundExpandBtn.classList.toggle("is-expanded", isExpanded);
    groundExpandBtn.setAttribute("aria-pressed", isExpanded ? "true" : "false");
    groundExpandBtn.title = isExpanded
      ? "Smoothly zoom back down to angled ground view"
      : "Smoothly zoom out to top-down overhead view";
    if (groundExpandLabel) {
      groundExpandLabel.textContent = isExpanded ? "Ground \u2193" : "Expand";
    }
    if (expandIcoOut) expandIcoOut.hidden = isExpanded;
    if (expandIcoIn) expandIcoIn.hidden = !isExpanded;
  }

  function zoomGroundToFollow() {
    viewCam.targetDistM = GROUND_FOLLOW_DIST_M;
    viewCam.zoomRate = 2.15;
    syncGroundExpandUi();
  }

  function zoomGroundToTopView() {
    viewCam.targetDistM = GROUND_TOP_DIST_M;
    viewCam.zoomRate = 1.85;
    syncGroundExpandUi();
  }

  if (groundExpandBtn) {
    groundExpandBtn.addEventListener("click", function () {
      hideWelcomeCard();
      if (state.activeLens !== "ground") {
        switchPrimaryLens("ground");
      }
      if (viewCam.targetDistM >= 185) {
        zoomGroundToFollow();
      } else {
        zoomGroundToTopView();
      }
    });
  }

  function switchPrimaryLens(lensName) {
    hideWelcomeCard();
    var wasGround = state.activeLens === "ground";
    closeAllSheets();
    if (state.playDeckOpen) {
      setPlayDeckOpen(false);
    }
    if (fpInstrument && fpInstrument.isModulatorOpen()) {
      fpInstrument.closeModulator(true);
    }
    state.activeLens = lensName === "ground" ? "ground" : "horizon";
    if (fpInstrument) {
      fpInstrument.setLens(state.activeLens);
      if (state.activeLens === "ground") {
        viewCam.yaw = fpInstrument.getHeading();
      }
    }
    if (state.activeLens === "ground" && (!wasGround || viewCam.targetDistM > 140 || viewCam.distM > 140)) {
      zoomGroundToFollow();
    }
    syncDockButtons();
    syncGroundExpandUi();
  }

  tabHorizonBtn.addEventListener("click", function () {
    switchPrimaryLens("horizon");
  });

  tabGroundBtn.addEventListener("click", function () {
    var overlaysOpen = hasAnyGroundOverlayOpen();
    if (state.activeLens === "ground" && !overlaysOpen) {
      hideWelcomeCard();
      // Tapping Ground again while zoomed out smoothly brings the camera back down to angled follow height
      zoomGroundToFollow();
      return;
    }
    switchPrimaryLens("ground");
  });

  tabPlayBtn.addEventListener("click", function () {
    sound.init();
    setPlayDeckOpen(!state.playDeckOpen);
  });

  tabDropBtn.addEventListener("click", function () {
    if (isLayerOpen(plantSheet)) {
      closeAllSheets();
      syncDockButtons();
      return;
    }
    hideWelcomeCard();
    setPlayDeckOpen(false);
    if (fpInstrument && fpInstrument.isModulatorOpen()) fpInstrument.closeModulator(true);
    closeAllSheets();
    state.activeLens = "ground";
    if (fpInstrument) {
      fpInstrument.setLens("ground");
      viewCam.yaw = fpInstrument.getHeading();
    }
    openPlantSheet();
    syncDockButtons();
  });

  tabEchoesBtn.addEventListener("click", function () {
    if (isLayerOpen(echoesSheet)) {
      closeAllSheets();
      syncDockButtons();
      return;
    }
    hideWelcomeCard();
    setPlayDeckOpen(false);
    if (fpInstrument && fpInstrument.isModulatorOpen()) fpInstrument.closeModulator(true);
    closeAllSheets();
    openEchoesSheet();
    syncDockButtons();
  });

  function rebuildRegionList() {
    regionListEl.innerHTML = "";
    regions.forEach(function (reg) {
      var curLat = walker.targetLat !== null ? walker.targetLat : walker.lat;
      var curLon = walker.targetLon !== null ? walker.targetLon : walker.lon;
      var movedFarOnMyGps = reg.id === "my-gps" && distanceMeters(curLat, curLon, reg.originLat, reg.originLon) > 85;

      var item = document.createElement("button");
      item.type = "button";
      item.className = "region-item" + (reg.id === state.region.id ? " is-current" : "");
      item.setAttribute("role", "listitem");

      var main = document.createElement("div");
      main.className = "item-main";
      var nm = document.createElement("span");
      nm.className = "item-name";
      nm.textContent = reg.name;
      var sb = document.createElement("span");
      sb.className = "item-sub";
      sb.textContent = movedFarOnMyGps
        ? "Moved to new ground · tap to anchor right here"
        : (reg.subtitle + " · " + reg.drops.length + " frequencies");
      main.appendChild(nm);
      main.appendChild(sb);

      var st = document.createElement("span");
      st.className = "item-status";
      st.textContent = movedFarOnMyGps
        ? "Tune Here"
        : (reg.id === state.region.id ? "Tuned" : "Enter Park");

      item.appendChild(main);
      item.appendChild(st);
      item.addEventListener("click", function () {
        closeAllSheets();
        syncDockButtons();
        if (reg.id === "my-gps" && movedFarOnMyGps) {
          reanchorWhereIStandHere();
          return;
        }
        if (reg.id === "my-gps") {
          setGpsLive(true, true);
        } else if (state.gpsLive && distanceMeters(curLat, curLon, reg.originLat, reg.originLon) > 450) {
          setGpsLive(false, false);
        }
        activateRegion(reg, true);
        triggerParkArrivalWelcome(reg);
      });
      regionListEl.appendChild(item);
    });
  }

  regionPickerBtn.addEventListener("click", function () {
    var opening = !isLayerOpen(regionSheet);
    hideWelcomeCard();
    setPlayDeckOpen(false);
    if (fpInstrument && fpInstrument.isModulatorOpen()) fpInstrument.closeModulator(true);
    closeAllSheets();
    if (opening) {
      if (dreamBlendWrap) dreamBlendWrap.hidden = state.opticalMode === "device";
      rebuildRegionList();
      openAnimatedLayer(regionSheet);
      regionPickerBtn.setAttribute("aria-expanded", "true");
    }
    syncDockButtons();
  });

  closeRegionSheetBtn.addEventListener("click", function () {
    closeAllSheets();
    syncDockButtons();
  });

  function buildBaseExperienceUrl() {
    var loc = window.location;
    return loc.origin + loc.pathname;
  }

  function buildParkShareUrl(reg) {
    var payload = encodeCloudSharePayload(reg || state.region);
    if (payload) {
      return buildBaseExperienceUrl() + "?cloud=" + payload;
    }
    return buildBaseExperienceUrl() + "?park=" + encodeURIComponent((reg || state.region).id);
  }

  function buildShowInviteUrl(reg) {
    var target = reg || state.region;
    var isBuiltIn = target.id === "guthrie" || target.id === "river" || target.id === "overlook";
    if (isBuiltIn && target.drops.length <= 6) {
      return buildBaseExperienceUrl() + "?park=" + encodeURIComponent(target.id) + "&invite=show";
    }
    var payload = encodeCloudSharePayload(target);
    return buildBaseExperienceUrl() + "?cloud=" + payload + "&invite=show";
  }

  if (shareRegionLinkBtn) {
    shareRegionLinkBtn.addEventListener("click", function () {
      var shareUrl = buildParkShareUrl(state.region);
      copyTextToClipboard(shareUrl, function () {
        sound.playFoley("anchor", { freqs: [440, 554.37, 659.25] });
        shareRegionLinkBtn.innerHTML = "&#10022; Park Link Copied";
        setTimeout(function () {
          shareRegionLinkBtn.innerHTML = "&#8599; Share Park Link";
        }, 2300);
      });
    });
  }

  createRegionBtn.addEventListener("click", function () {
    var rawName = (newRegionNameInput.value || "").trim() || "New Park Cloud";
    var newId = "cloud-" + Date.now();
    var seeded = buildAroundCenterRegion(newId, rawName, "Seeded by " + state.walkerName, walker.lat, walker.lon);
    regions.push(seeded);
    newRegionNameInput.value = "";
    activateRegion(seeded, false);
    closeAllSheets();
    syncDockButtons();
    triggerParkArrivalWelcome(seeded);
  });

  atmoBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var m = btn.getAttribute("data-atmo") || "twilight";
      state.atmoMode = m;
      state.atmoNum = m === "dusk" ? 1 : m === "rain" ? 2 : m === "herbarium" ? 3 : 0;
      atmoBtns.forEach(function (b) {
        b.setAttribute("aria-pressed", b === btn ? "true" : "false");
      });
      if (weatherReadout) {
        weatherReadout.textContent =
          m === "dusk" ? "Amber Dusk" : m === "rain" ? "Wet Slate Rain" : m === "herbarium" ? "Paper Zine" : "Nocturnal";
      }
      if (m === "twilight") document.documentElement.removeAttribute("data-atmo");
      else document.documentElement.setAttribute("data-atmo", m);
    });
  });

  // ---------------------------------------------------------------------------
  // 9A-1. Interactive 3-Step Drop Studio: Live Audition, Real-Time FX & 3D Rings
  // ---------------------------------------------------------------------------
  var plantStep = 1; // 1 = Sound | 2 = Shape & Ring | 3 = Place
  var selectedPlantKind = "stem";
  var selectedPlantSource = "synth"; // "synth" | "mic" | "file"
  var selectedSynthStem = "pad"; // "pad" | "violin" | "voice" | "pluck"
  var activeMicRecorder = null;
  var activeMicStream = null;
  var micRecordTimerId = null;
  var micRecordStartedAt = 0;
  var pendingMicBuffer = null;
  var pendingMicBlob = null;
  var pendingFileBuffer = null;
  var pendingFileBlob = null;
  var pendingFileLabel = "";

  var SYNTH_TIMBRE_META = {
    pad:    { label: "Warm Pad",     defaultTitle: "Cedar Granular Pad",    chime: [146.83, 220.0, 329.63] },
    violin: { label: "Bowed Violin", defaultTitle: "Outcrop Bowed Violin",  chime: [369.99, 554.37] },
    voice:  { label: "Wind Choir",   defaultTitle: "Canopy Wind Choir",     chime: [220.0, 277.18, 329.63] },
    pluck:  { label: "Bell Pluck",   defaultTitle: "Creek Harmonic Pluck",  chime: [293.66, 440.0, 659.25] }
  };

  var DEFAULT_PLANT_TITLES = {
    "Cedar Granular Pad": true,
    "Outcrop Bowed Violin": true,
    "Canopy Wind Choir": true,
    "Creek Harmonic Pluck": true,
    "Quiet Spoken Stone": true,
    "Woods Blanket Show Ring": true
  };

  var PLANT_STEP_TITLES = {
    1: "Choose a Sound",
    2: "Shape Sound & Ring",
    3: "Name & Anchor"
  };

  function hasPlantAudioReady() {
    if (selectedPlantSource === "synth") return true;
    if (selectedPlantSource === "mic") return Boolean(pendingMicBuffer);
    return Boolean(pendingFileBuffer);
  }

  function getPlantSoundDisplayName() {
    if (selectedPlantSource === "synth") {
      return (SYNTH_TIMBRE_META[selectedSynthStem] || SYNTH_TIMBRE_META.pad).label;
    }
    if (selectedPlantSource === "mic") {
      return pendingMicBuffer ? ("Mic Take (" + pendingMicBuffer.duration.toFixed(1) + "s)") : "Field Mic";
    }
    return pendingFileBuffer ? (pendingFileLabel || "Audio Loop") : "Audio File";
  }

  function syncPlantAuditionBarUi(playing) {
    var ready = hasPlantAudioReady();
    var isPlay = playing === undefined ? sound.isDropStudioPlaying() : Boolean(playing);
    if (plantAuditionBar) {
      plantAuditionBar.hidden = !ready;
      plantAuditionBar.classList.toggle("is-paused", !isPlay);
    }
    if (plantAuditionLabel) {
      var status = sound.isMuted() ? "Muted" : isPlay ? "Listening" : "Paused";
      plantAuditionLabel.textContent = status + " · " + getPlantSoundDisplayName();
    }
    if (plantLiveToggleBtn) {
      plantLiveToggleBtn.textContent = isPlay ? "\u25A0 Pause" : "\u25B6 Hear";
      plantLiveToggleBtn.setAttribute("aria-pressed", isPlay ? "true" : "false");
    }
    if (plantAuditionBtn && selectedPlantSource === "mic") {
      plantAuditionBtn.textContent = isPlay ? "\u25A0 Stop" : "\u25B6 Play";
    }
    if (plantFileAuditionBtn && selectedPlantSource === "file") {
      plantFileAuditionBtn.textContent = isPlay ? "\u25A0 Stop" : "\u25B6 Play";
    }
    if (state.plantPreview) {
      state.plantPreview.playing = isPlay;
    }
  }

  function startCurrentPlantStudioAudio() {
    if (!hasPlantAudioReady()) {
      sound.stopDropStudioPreview();
      syncPlantAuditionBarUi(false);
      return false;
    }
    var warmthVal = plantWarmthSlider ? Number(plantWarmthSlider.value) : 72;
    var spaceVal = plantSpaceSlider ? Number(plantSpaceSlider.value) : 48;
    var ok;
    if (selectedPlantSource === "synth") {
      ok = sound.startDropStudioPreview({
        mode: "synth",
        stem: selectedSynthStem,
        warmth: warmthVal,
        space: spaceVal,
        onState: syncPlantAuditionBarUi
      });
    } else {
      var buf = selectedPlantSource === "mic" ? pendingMicBuffer : pendingFileBuffer;
      ok = sound.startDropStudioPreview({
        mode: "buffer",
        buffer: buf,
        warmth: warmthVal,
        space: spaceVal,
        onState: syncPlantAuditionBarUi
      });
    }
    syncPlantAuditionBarUi(Boolean(ok));
    return Boolean(ok);
  }

  function syncPlantAudioBadge() {
    if (!plantAudioBadge) return;
    if (selectedPlantSource === "synth") {
      var meta = SYNTH_TIMBRE_META[selectedSynthStem] || SYNTH_TIMBRE_META.pad;
      plantAudioBadge.textContent = meta.label;
    } else if (selectedPlantSource === "mic") {
      plantAudioBadge.textContent = pendingMicBuffer
        ? ("Mic · " + pendingMicBuffer.duration.toFixed(1) + "s")
        : "20s Field Mic";
    } else {
      plantAudioBadge.textContent = pendingFileBuffer
        ? (pendingFileLabel + " · " + Math.round(pendingFileBuffer.duration) + "s")
        : "MP3 / WAV / M4A";
    }
  }

  function syncPlantStepUi() {
    var ready = hasPlantAudioReady();
    // Never allow viewing parameter/placement steps if there is no audible sound ready!
    if (!ready && plantStep > 1) {
      plantStep = 1;
    }

    plantSheet.dataset.step = String(plantStep);
    if (plantStepHeading) {
      plantStepHeading.textContent = PLANT_STEP_TITLES[plantStep] || "Choose a Sound";
    }

    plantStepPills.forEach(function (pill) {
      var num = Number(pill.getAttribute("data-drop-step")) || 1;
      var locked = num > 1 && !ready;
      pill.disabled = locked;
      pill.classList.toggle("is-current", num === plantStep);
      pill.classList.toggle("is-done", num < plantStep && ready);
      pill.setAttribute("aria-selected", num === plantStep ? "true" : "false");
    });

    plantStepPanes.forEach(function (pane, idx) {
      if (pane) pane.hidden = (idx + 1) !== plantStep;
    });

    if (plantNextStep2Btn) {
      plantNextStep2Btn.disabled = !ready;
    }

    if (plantStep1Hint) {
      if (selectedPlantSource === "synth") {
        plantStep1Hint.textContent = "Tap a voice to hear it here.";
      } else if (selectedPlantSource === "mic") {
        plantStep1Hint.textContent = ready
          ? "Your take is ready."
          : "Record a short take to start shaping it.";
      } else {
        plantStep1Hint.textContent = ready
          ? "Your loop is ready."
          : "Choose a loop to start shaping it.";
      }
    }

    syncPlantAudioBadge();
    syncPlantAuditionBarUi();
    syncPlantPreview();
  }

  function setPlantStep(nextStep) {
    var target = clamp(Number(nextStep) || 1, 1, 3);
    if (target > 1 && !hasPlantAudioReady()) return;
    plantStep = target;
    plantSheet.scrollTop = 0;
    if (plantStep === 2 && !sound.isDropStudioPlaying() && hasPlantAudioReady()) {
      startCurrentPlantStudioAudio();
    }
    syncPlantStepUi();
  }

  function setPlantSourceMode(srcMode) {
    stopPlantCaptureAndAudition();
    selectedPlantSource = srcMode === "mic" ? "mic" : srcMode === "file" ? "file" : "synth";
    plantSrcBtns.forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-src") === selectedPlantSource ? "true" : "false");
    });
    if (plantSynthRow) plantSynthRow.hidden = selectedPlantSource !== "synth";
    if (plantMicRow) plantMicRow.hidden = selectedPlantSource !== "mic";
    if (plantFileRow) plantFileRow.hidden = selectedPlantSource !== "file";
    if (hasPlantAudioReady() && isLayerOpen(plantSheet)) {
      startCurrentPlantStudioAudio();
    }
    syncPlantStepUi();
  }

  plantSrcBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      setPlantSourceMode(btn.getAttribute("data-src") || "synth");
    });
  });

  plantStepPills.forEach(function (pill) {
    pill.addEventListener("click", function () {
      var target = Number(pill.getAttribute("data-drop-step")) || 1;
      setPlantStep(target);
    });
  });

  if (plantNextStep2Btn) {
    plantNextStep2Btn.addEventListener("click", function () {
      setPlantStep(2);
    });
  }
  if (plantBackStep1Btn) {
    plantBackStep1Btn.addEventListener("click", function () {
      setPlantStep(1);
    });
  }
  if (plantNextStep3Btn) {
    plantNextStep3Btn.addEventListener("click", function () {
      setPlantStep(3);
    });
  }
  if (plantBackStep2Btn) {
    plantBackStep2Btn.addEventListener("click", function () {
      setPlantStep(2);
    });
  }

  if (plantLiveToggleBtn) {
    plantLiveToggleBtn.addEventListener("click", function () {
      if (sound.isDropStudioPlaying()) {
        sound.stopDropStudioPreview();
        syncPlantAuditionBarUi(false);
      } else {
        startCurrentPlantStudioAudio();
      }
    });
  }

  plantTimbreBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var st = btn.getAttribute("data-stem") || "pad";
      selectedSynthStem = SYNTH_TIMBRE_META[st] ? st : "pad";
      plantTimbreBtns.forEach(function (b) {
        b.setAttribute("aria-pressed", b === btn ? "true" : "false");
      });
      var meta = SYNTH_TIMBRE_META[selectedSynthStem];
      if (plantTitleInput && DEFAULT_PLANT_TITLES[plantTitleInput.value.trim()]) {
        plantTitleInput.value = meta.defaultTitle;
      }
      startCurrentPlantStudioAudio();
      syncPlantStepUi();
    });
  });

  function pickSupportedRecorderMime() {
    if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
      return "";
    }
    var types = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus"];
    for (var i = 0; i < types.length; i++) {
      if (MediaRecorder.isTypeSupported(types[i])) return types[i];
    }
    return "";
  }

  if (plantMicBtn) {
    plantMicBtn.addEventListener("click", function () {
      sound.stopAudition();
      sound.stopDropStudioPreview();
      if (activeMicRecorder && activeMicRecorder.state === "recording") {
        stopPlantCaptureAndAudition();
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === "undefined") {
        plantMicBtn.textContent = "Mic unavailable · use Synth or File";
        if (plantAudioBadge) plantAudioBadge.textContent = "No Mic API";
        return;
      }

      plantMicBtn.textContent = "Opening Mic...";
      navigator.mediaDevices.getUserMedia({ audio: true, video: false }).then(function (stream) {
        if (!isLayerOpen(plantSheet) || selectedPlantSource !== "mic") {
          stream.getTracks().forEach(function (t) { t.stop(); });
          return;
        }
        activeMicStream = stream;
        var mime = pickSupportedRecorderMime();
        var chunks = [];
        var rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
        activeMicRecorder = rec;
        micRecordStartedAt = performance.now();
        plantMicBtn.classList.add("is-recording");
        plantMicBtn.textContent = "\u25CF Recording 0.0s / 20s · Tap to Stop";

        rec.ondataavailable = function (ev) {
          if (ev.data && ev.data.size > 0) chunks.push(ev.data);
        };

        rec.onstop = function () {
          if (micRecordTimerId !== null) {
            clearInterval(micRecordTimerId);
            micRecordTimerId = null;
          }
          if (activeMicStream) {
            activeMicStream.getTracks().forEach(function (t) { t.stop(); });
            activeMicStream = null;
          }
          plantMicBtn.classList.remove("is-recording");
          if (!chunks.length) {
            plantMicBtn.textContent = "\u25CF Record Voice / Guitar (20s)";
            return;
          }
          var blob = new Blob(chunks, { type: rec.mimeType || mime || "audio/webm" });
          plantMicBtn.textContent = "Decoding Field Take...";
          sound.decodeAudioBlob(blob).then(function (audioBuf) {
            pendingMicBlob = blob;
            pendingMicBuffer = audioBuf;
            var dSec = audioBuf.duration.toFixed(1);
            plantMicBtn.classList.add("has-audio");
            plantMicBtn.textContent = "\u25CF Re-record Take (" + dSec + "s)";
            if (plantAuditionBtn) {
              plantAuditionBtn.hidden = false;
              plantAuditionBtn.textContent = "\u25A0 Stop";
            }
            if (plantTitleInput && DEFAULT_PLANT_TITLES[plantTitleInput.value.trim()]) {
              plantTitleInput.value = selectedPlantKind === "easter-egg" ? "Spoken Field Stone" : "Field Voice Loop";
            }
            sound.playFoley("pop");
            startCurrentPlantStudioAudio();
            syncPlantStepUi();
          }).catch(function () {
            plantMicBtn.textContent = "Decode error · tap to retry";
          });
        };

        rec.start(250);
        micRecordTimerId = setInterval(function () {
          var elapsed = (performance.now() - micRecordStartedAt) * 0.001;
          if (elapsed >= 20.0) {
            stopPlantCaptureAndAudition();
            return;
          }
          plantMicBtn.textContent = "\u25CF Recording " + elapsed.toFixed(1) + "s / 20s · Tap to Stop";
        }, 200);
      }).catch(function () {
        plantMicBtn.classList.remove("is-recording");
        plantMicBtn.textContent = "Mic blocked · use Synth or Audio File";
        if (plantAudioBadge) plantAudioBadge.textContent = "Mic Off";
      });
    });
  }

  if (plantAuditionBtn) {
    plantAuditionBtn.addEventListener("click", function () {
      if (!pendingMicBuffer) return;
      if (sound.isDropStudioPlaying()) {
        sound.stopDropStudioPreview();
        syncPlantAuditionBarUi(false);
      } else {
        startCurrentPlantStudioAudio();
      }
    });
  }

  if (plantFilePickBtn && plantFileInput) {
    plantFilePickBtn.addEventListener("click", function () {
      sound.stopAudition();
      sound.stopDropStudioPreview();
      plantFileInput.click();
    });

    plantFileInput.addEventListener("change", function () {
      var file = plantFileInput.files && plantFileInput.files[0];
      if (!file) return;
      if (file.size > 26 * 1024 * 1024) {
        plantFilePickBtn.textContent = "File > 25 MB · choose shorter loop";
        return;
      }
      var cleanBase = String(file.name || "Audio Loop").replace(/\.[^/.]+$/, "").slice(0, 22);
      plantFilePickBtn.textContent = "Decoding " + cleanBase + "...";
      sound.decodeAudioBlob(file).then(function (audioBuf) {
        pendingFileBlob = file;
        pendingFileBuffer = audioBuf;
        pendingFileLabel = cleanBase.slice(0, 14);
        plantFilePickBtn.classList.add("has-audio");
        plantFilePickBtn.textContent = "\u266B " + cleanBase + " (" + audioBuf.duration.toFixed(1) + "s)";
        if (plantFileAuditionBtn) {
          plantFileAuditionBtn.hidden = false;
          plantFileAuditionBtn.textContent = "\u25A0 Stop";
        }
        if (plantTitleInput && (DEFAULT_PLANT_TITLES[plantTitleInput.value.trim()] || !plantTitleInput.value.trim())) {
          plantTitleInput.value = cleanBase.slice(0, 28);
        }
        sound.playFoley("pop");
        startCurrentPlantStudioAudio();
        syncPlantStepUi();
      }).catch(function () {
        plantFilePickBtn.textContent = "Unsupported audio · try MP3 / WAV / M4A";
      });
    });
  }

  if (plantFileAuditionBtn) {
    plantFileAuditionBtn.addEventListener("click", function () {
      if (!pendingFileBuffer) return;
      if (sound.isDropStudioPlaying()) {
        sound.stopDropStudioPreview();
        syncPlantAuditionBarUi(false);
      } else {
        startCurrentPlantStudioAudio();
      }
    });
  }

  function syncPlantPreview() {
    var outerM = Number(plantOuterSlider.value);
    plantInnerSlider.max = Math.min(35, outerM - 3);
    var innerM = Math.min(outerM - 3, Number(plantInnerSlider.value));
    var warmthVal = plantWarmthSlider ? Number(plantWarmthSlider.value) : 72;
    var spaceVal = plantSpaceSlider ? Number(plantSpaceSlider.value) : 48;
    if (plantOuterVal) plantOuterVal.textContent = Math.round(outerM * 3.28084) + " FT";
    if (plantInnerVal) plantInnerVal.textContent = Math.round(innerM * 3.28084) + " FT";
    if (plantWarmthVal) plantWarmthVal.textContent = Math.round(warmthVal) + "%";
    if (plantSpaceVal) plantSpaceVal.textContent = Math.round(spaceVal) + "%";

    // Reach gently adds natural hall openness when sculpting on Step 2
    var reachSpace = clamp(spaceVal + ((outerM - 38) / 47) * 14, 0, 100);
    sound.updateDropStudioFx(warmthVal, reachSpace);

    state.plantPreview = {
      lat: walker.lat,
      lon: walker.lon,
      outerM: outerM,
      innerM: innerM,
      kind: selectedPlantKind,
      warmth: warmthVal,
      space: spaceVal,
      showRings: plantStep >= 2 && hasPlantAudioReady(),
      playing: sound.isDropStudioPlaying()
    };
  }

  function openPlantSheet() {
    plantStep = 1;
    plantCoordPreview.textContent = Math.abs(walker.lat).toFixed(4) + "° " + (walker.lat >= 0 ? "N" : "S");
    viewCam.targetCyRatio = 0.25;
    openAnimatedLayer(plantSheet);
    if (hasPlantAudioReady()) {
      startCurrentPlantStudioAudio();
    }
    syncPlantStepUi();
  }

  closePlantSheetBtn.addEventListener("click", function () {
    closeAllSheets();
    syncDockButtons();
  });

  kindBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      selectedPlantKind = btn.getAttribute("data-kind") || "stem";
      kindBtns.forEach(function (b) {
        b.setAttribute("aria-pressed", b === btn ? "true" : "false");
      });
      plantInnerSlider.max = 35;
      if (selectedPlantKind === "easter-egg") {
        plantOuterSlider.value = "20";
        plantInnerSlider.value = "6";
        if (plantTitleInput && DEFAULT_PLANT_TITLES[plantTitleInput.value.trim()]) {
          plantTitleInput.value = "Quiet Spoken Stone";
        }
      } else if (selectedPlantKind === "show") {
        plantOuterSlider.value = "36";
        plantInnerSlider.value = "11";
        if (plantTitleInput && DEFAULT_PLANT_TITLES[plantTitleInput.value.trim()]) {
          plantTitleInput.value = "Woods Blanket Show Ring";
        }
      } else if (selectedPlantKind === "stem") {
        plantOuterSlider.value = "48";
        plantInnerSlider.value = "14";
        var meta = SYNTH_TIMBRE_META[selectedSynthStem] || SYNTH_TIMBRE_META.pad;
        if (plantTitleInput && DEFAULT_PLANT_TITLES[plantTitleInput.value.trim()]) {
          plantTitleInput.value = meta.defaultTitle;
        }
      }
      syncPlantPreview();
    });
  });

  if (plantWarmthSlider) plantWarmthSlider.addEventListener("input", syncPlantPreview);
  if (plantSpaceSlider) plantSpaceSlider.addEventListener("input", syncPlantPreview);
  if (plantOuterSlider) plantOuterSlider.addEventListener("input", syncPlantPreview);
  if (plantInnerSlider) plantInnerSlider.addEventListener("input", syncPlantPreview);

  confirmPlantBtn.addEventListener("click", function () {
    if (!hasPlantAudioReady()) return;
    stopPlantCaptureAndAudition();
    sound.init();
    var outerM = Number(plantOuterSlider.value);
    var innerM = Number(plantInnerSlider.value);
    var warmthVal = plantWarmthSlider ? Number(plantWarmthSlider.value) : 72;
    var spaceVal = plantSpaceSlider ? Number(plantSpaceSlider.value) : 48;
    var title = (plantTitleInput.value || "Cedar Granular Pad").trim();
    var note = (plantNoteInput.value || "Step off the path where the low chord opens.").trim();
    var idx = state.region.drops.length + 1;

    var customBuf = selectedPlantSource === "mic"
      ? pendingMicBuffer
      : selectedPlantSource === "file"
        ? pendingFileBuffer
        : null;
    var customBlob = selectedPlantSource === "mic"
      ? pendingMicBlob
      : selectedPlantSource === "file"
        ? pendingFileBlob
        : null;

    var chosenStem = selectedPlantKind === "easter-egg"
      ? "stone"
      : (customBuf ? "recorded" : selectedSynthStem);

    var hue = selectedPlantKind === "easter-egg"
      ? [232, 126, 88]
      : selectedPlantKind === "show"
        ? [226, 88, 62]
        : chosenStem === "violin"
          ? [242, 192, 102]
          : chosenStem === "pluck"
            ? [235, 182, 91]
            : [100, 203, 176];

    var newId = state.region.id + "-p-" + Date.now();
    if (customBuf) {
      sound.registerDropAudioBuffer(newId, customBuf);
      if (customBlob) audioBlobStore.save(newId, customBlob);
    }

    var newDrop = {
      id: newId,
      eyebrow: (customBuf ? "FIELD AUDIO · " : "DROPPED BY ") + state.walkerName.toUpperCase(),
      title: title,
      label: title.slice(0, 20),
      line: note,
      kind: selectedPlantKind,
      stem: chosenStem,
      hasCustomAudio: Boolean(customBuf),
      isUserDropped: true,
      noteIdx: idx,
      lat: walker.lat,
      lon: walker.lon,
      outerM: outerM,
      innerM: innerM,
      hue: hue,
      heard: true,
      params: { granular: Math.round(spaceVal), warmth: Math.round(warmthVal), pitchIdx: 3 },
      stones: [{ text: note, author: state.walkerName, when: "Dropped just now" }]
    };

    state.region.drops.push(newDrop);
    saveState();
    closeAllSheets();
    syncDockButtons();
    sound.playFoley("anchor", { freqs: [293.66, 369.99, 440.0, 554.37] });
    triggerDropEntryWelcome(newDrop, 0);
  });

  // ---------------------------------------------------------------------------
  // 9A-2. Echoes Drawer: Unlocked Live Set Tape Deck, Frequencies & Tape Loops
  // ---------------------------------------------------------------------------
  function findUnlockedShowDrop() {
    var i, r, j, d;
    if (state.region && Array.isArray(state.region.drops)) {
      for (i = 0; i < state.region.drops.length; i++) {
        d = state.region.drops[i];
        if (d.kind === "show" && d.liveTapeUnlocked) return d;
      }
    }
    for (r = 0; r < regions.length; r++) {
      var ds = regions[r].drops || [];
      for (j = 0; j < ds.length; j++) {
        if (ds[j].kind === "show" && ds[j].liveTapeUnlocked) return ds[j];
      }
    }
    return null;
  }

  function syncLiveTapeButtonUi() {
    var playing = sound.isLiveTapePlaying();
    if (playLiveTapeBtn) {
      playLiveTapeBtn.textContent = playing ? "\u25A0 Stop Tape" : "\u25B6 Play Tape";
      playLiveTapeBtn.setAttribute("aria-pressed", playing ? "true" : "false");
    }
    if (tabEchoesBtn) {
      tabEchoesBtn.classList.toggle("is-tape-playing", playing);
    }
  }
  sound.setOnTapeStateChange(syncLiveTapeButtonUi);

  if (playLiveTapeBtn) {
    playLiveTapeBtn.addEventListener("click", function () {
      sound.toggleLiveSetTape();
      syncLiveTapeButtonUi();
    });
  }

  if (tapeGrassLightBtn) {
    tapeGrassLightBtn.addEventListener("click", function () {
      if (!sound.isLiveTapePlaying()) {
        sound.toggleLiveSetTape();
        syncLiveTapeButtonUi();
      }
      openEyesUpCurtain("grass");
    });
  }

  function renderEchoesTapeLoops() {
    if (!echoesLoopsSection || !echoesLoopsList) return;
    var loops = (state.region && Array.isArray(state.region.ghostLoops)) ? state.region.ghostLoops : [];
    echoesLoopsSection.hidden = loops.length === 0;
    echoesLoopsList.innerHTML = "";
    if (!loops.length) return;

    loops.forEach(function (glp) {
      var distM = distanceMeters(walker.lat, walker.lon, glp.lat, glp.lon);
      var bRad = bearingRad(walker.lat, walker.lon, glp.lat, glp.lon);
      var dir = cardinalFromRad(bRad);
      var ft = Math.round(distM * 3.28084);

      var wrap = document.createElement("div");
      wrap.className = "loop-chip-wrap";
      wrap.setAttribute("role", "listitem");

      var mainBtn = document.createElement("button");
      mainBtn.type = "button";
      mainBtn.className = "loop-chip-main";
      mainBtn.textContent = "\u2726 " + (glp.author || "Traveler") + " · " + ft + " FT " + dir;
      mainBtn.title = "Point toward this tape loop";
      mainBtn.addEventListener("click", function () {
        closeAllSheets();
        syncDockButtons();
        handleTapGhostLoop(glp);
      });
      wrap.appendChild(mainBtn);

      if (glp.isUserWoven) {
        var delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "loop-chip-del";
        delBtn.setAttribute("aria-label", "Remove tape loop");
        delBtn.title = "Remove your tape loop";
        delBtn.textContent = "\u2715";
        delBtn.addEventListener("click", function (ev) {
          ev.stopPropagation();
          var arr = state.region.ghostLoops || [];
          var idx = arr.indexOf(glp);
          if (idx >= 0) arr.splice(idx, 1);
          sound.playFoley("crackle");
          saveState();
          syncWeaveButtonUi();
          renderEchoesTapeLoops();
        });
        wrap.appendChild(delBtn);
      }

      echoesLoopsList.appendChild(wrap);
    });
  }

  function formatCleanDropName(d) {
    var title = String(d.title || "").trim();
    var label = String(d.label || "").trim();
    if (!title) return label || "Sound Stem";
    if (!label) return title;
    var tLow = title.toLowerCase();
    var lLow = label.toLowerCase();
    // Avoid awkward duplicates like "WIND CHOIR · Wind Choir Harmonic"
    if (tLow.indexOf(lLow) >= 0 || lLow.indexOf(tLow) >= 0) {
      return title.length >= label.length ? title : label;
    }
    return title;
  }

  function openEchoesSheet() {
    if (echoesWalkerName) echoesWalkerName.textContent = state.walkerName.toUpperCase();
    if (echoesRegionHeading) echoesRegionHeading.textContent = state.region.name;

    var unlockedShow = findUnlockedShowDrop();
    if (echoesLiveTapeBox) {
      echoesLiveTapeBox.hidden = !unlockedShow;
      if (unlockedShow && liveTapeTitleEl) {
        liveTapeTitleEl.textContent = (unlockedShow.title || "Blanket Set in the Woods") + " · Live Tape";
      }
      syncLiveTapeButtonUi();
    }

    nearbySignalList.innerHTML = "";
    var sorted = state.region.drops.slice().sort(function (a, b) {
      return distanceMeters(walker.lat, walker.lon, a.lat, a.lon) - distanceMeters(walker.lat, walker.lon, b.lat, b.lon);
    });

    sorted.forEach(function (d) {
      var distM = distanceMeters(walker.lat, walker.lon, d.lat, d.lon);
      var bRad = bearingRad(walker.lat, walker.lon, d.lat, d.lon);
      var dir = cardinalFromRad(bRad);
      var veiled = isDropVeiled(d, state.region);
      var inRing = !veiled && distM <= (d.outerM || 48);

      var row = document.createElement("button");
      row.type = "button";
      row.className = "nearby-item" + (inRing ? " is-audible" : "");
      var icon = document.createElement("span");
      icon.className = "cutout art-" + (veiled ? "leaves" : soundArt(d));
      icon.setAttribute("aria-hidden", "true");
      row.appendChild(icon);
      row.setAttribute("role", "listitem");

      var main = document.createElement("div");
      main.className = "item-main";
      var nm = document.createElement("span");
      nm.className = "item-name";
      nm.textContent = veiled ? "Quiet Ground Tremor" : formatCleanDropName(d);

      var sb = document.createElement("span");
      sb.className = "item-sub";
      var stoneNoteCount = d.stones ? d.stones.length : 0;
      var audioTag = d.hasCustomAudio ? " · field audio" : "";
      var distStr = Math.round(distM * 3.28084) + " FT " + dir;
      if (veiled) {
        sb.textContent = distStr + " · Walk closer to unveil";
      } else if (inRing) {
        sb.textContent = "Playing now · " + distStr + audioTag;
      } else {
        sb.textContent = distStr + " · " + stoneNoteCount + (stoneNoteCount === 1 ? " note" : " notes") + audioTag;
      }
      main.appendChild(nm);
      main.appendChild(sb);

      var st = document.createElement("span");
      st.className = "item-status";
      if (d.kind === "show" && d.liveTapeUnlocked) {
        st.textContent = "Live Tape";
      } else if (veiled) {
        st.textContent = dir;
      } else if (inRing) {
        st.textContent = "Shape";
      } else {
        st.textContent = "Face " + dir;
      }

      row.appendChild(main);
      row.appendChild(st);
      row.addEventListener("click", function () {
        closeAllSheets();
        syncDockButtons();
        focusOrApproachDrop(d);
      });
      nearbySignalList.appendChild(row);
    });

    renderEchoesTapeLoops();
    openAnimatedLayer(echoesSheet);
  }

  closeEchoesSheetBtn.addEventListener("click", function () {
    closeAllSheets();
    syncDockButtons();
  });

  if (dreamSlider) {
    dreamSlider.addEventListener("input", function () {
      var pct = Number(dreamSlider.value);
      state.dreamMix = clamp(pct / 100, 0, 1);
      if (dreamReadout) dreamReadout.textContent = pct + "%";
    });
  }

  if (zoomArchiveBtn) {
    zoomArchiveBtn.addEventListener("click", function () {
      switchPrimaryLens("ground");
      zoomGroundToTopView();
    });
  }

  // ---------------------------------------------------------------------------
  // 9A-2B. Multiplayer Friends, Invites, Arrival Alert, Edge Indicator & Map Labels
  // ---------------------------------------------------------------------------
  function syncMapLabelToggleButtons() {
    var placesOn = mapLabels ? mapLabels.getShowPlaces() : false;
    var roadsOn = mapLabels ? mapLabels.getShowRoads() : false;
    [togglePlacesBtn, friendsTogglePlacesBtn].forEach(function (btn) {
      if (btn) btn.setAttribute("aria-pressed", placesOn ? "true" : "false");
    });
    [toggleRoadsBtn, friendsToggleRoadsBtn].forEach(function (btn) {
      if (btn) btn.setAttribute("aria-pressed", roadsOn ? "true" : "false");
    });
  }

  function handleTogglePlaces() {
    if (!mapLabels) return;
    mapLabels.setShowPlaces(!mapLabels.getShowPlaces());
    syncMapLabelToggleButtons();
  }

  function handleToggleRoads() {
    if (!mapLabels) return;
    mapLabels.setShowRoads(!mapLabels.getShowRoads());
    syncMapLabelToggleButtons();
  }

  [togglePlacesBtn, friendsTogglePlacesBtn].forEach(function (btn) {
    if (btn) btn.addEventListener("click", handleTogglePlaces);
  });
  [toggleRoadsBtn, friendsToggleRoadsBtn].forEach(function (btn) {
    if (btn) btn.addEventListener("click", handleToggleRoads);
  });
  syncMapLabelToggleButtons();

  function canShowInvitePopupNow() {
    if (!state.entered || !invitePopupModal) return false;
    if (isLayerOpen(fieldGuideModal) || isLayerOpen(qrModal) || state.eyesUpOpen) return false;
    if (fpInstrument && !fpInstrument.isLocked()) return false;
    return true;
  }

  function openInvitePopup(inv) {
    if (!inv || !invitePopupModal) return false;
    activePopupInvite = inv;
    if (invitePopupEyebrow) {
      invitePopupEyebrow.textContent = "INCOMING FIELD INVITE · " + String(inv.regionName || "LIVE SPOT").toUpperCase();
    }
    if (invitePopupTitle) {
      invitePopupTitle.textContent = "Hey, you were just invited";
    }
    if (invitePopupCopy) {
      invitePopupCopy.textContent =
        (inv.fromName || "A friend") + " invited you to join them right where they stand at " +
        (inv.regionName || "their spot") + ".";
    }
    hideWelcomeCard();
    hideParkArrivalNotification();
    closeAllSheets();
    syncDockButtons();
    openAnimatedLayer(invitePopupModal);
    sound.playFoley("inviteChime");
    gentleHaptic(22);
    return true;
  }

  function closeInvitePopup() {
    activePopupInvite = null;
    closeAnimatedLayer(invitePopupModal, 260);
  }

  function maybeShowPendingInvitePopup() {
    if (!multiplayer || !canShowInvitePopupNow()) return false;
    if (isLayerOpen(invitePopupModal)) return true;
    var pending = multiplayer.getPendingPopupInvite();
    if (!pending) return false;
    return openInvitePopup(pending);
  }

  function hideFriendArrivalAlert() {
    activeAlertFriendKey = null;
    if (friendAlertAutoHideTimer) {
      clearTimeout(friendAlertAutoHideTimer);
      friendAlertAutoHideTimer = null;
    }
    closeAnimatedLayer(friendArrivalAlert, 240);
  }

  function showFriendArrivalAlert(peer, phase, withFlashSound) {
    if (!peer || !friendArrivalAlert) return;
    activeAlertFriendKey = peer.key;
    var distM = distanceMeters(walker.lat, walker.lon, peer.lat, peer.lon);
    var ft = Math.max(5, Math.round(distM * 3.28084));
    if (friendAlertEyebrow) {
      friendAlertEyebrow.textContent = phase === "arriving" ? "\u2726 FRIEND ARRIVING NOW" : "\u2726 FRIEND LANDED BESIDE YOU";
    }
    if (friendAlertTitle) {
      friendAlertTitle.textContent =
        phase === "arriving"
          ? peer.name + " is arriving · " + ft + " FT away"
          : peer.name + " landed beside you · " + ft + " FT";
    }
    hideWelcomeCard();
    openAnimatedLayer(friendArrivalAlert);
    if (withFlashSound) {
      sound.playFoley("arrivalFlash");
      gentleHaptic(28);
      state.welcomeBloom = Math.max(state.welcomeBloom, 0.92);
      state.welcomeHue = [100, 203, 176];
    }
    if (friendAlertAutoHideTimer) clearTimeout(friendAlertAutoHideTimer);
    friendAlertAutoHideTimer = setTimeout(function () {
      hideFriendArrivalAlert();
    }, 16000);
  }

  function turnToViewFriend(peer) {
    if (!peer || typeof peer.lat !== "number" || typeof peer.lon !== "number") return;
    closeAllSheets();
    if (state.playDeckOpen) setPlayDeckOpen(false);
    if (fpInstrument && fpInstrument.isModulatorOpen()) fpInstrument.closeModulator(true);
    syncDockButtons();
    hideFriendArrivalAlert();

    var targetBearing = bearingRad(walker.lat, walker.lon, peer.lat, peer.lon);
    if (state.activeLens === "ground") {
      zoomGroundToFollow();
    }
    if (fpInstrument && fpInstrument.lookTowardBearing) {
      fpInstrument.lookTowardBearing(targetBearing, 0.62);
    } else {
      viewCam.yaw = targetBearing;
    }
    sound.playFoley("lens", { dir: "up" });
  }

  function handleLocalArriveAtHost(info) {
    if (!info) return;
    closeInvitePopup();
    hideParkArrivalNotification();
    closeAllSheets();
    syncDockButtons();

    // Switch region if host is in a known park, otherwise stay/anchor right at their real GPS coordinates
    var targetReg = info.regionId ? findRegion(info.regionId) : null;
    if (targetReg && targetReg.id !== state.region.id && targetReg.id !== "my-gps") {
      activateRegion(targetReg, false);
    }
    setGpsLive(false, false);
    walker.lat = info.landLat;
    walker.lon = info.landLon;
    walker.targetLat = null;
    walker.targetLon = null;

    if (state.activeLens === "ground") {
      zoomGroundToFollow();
    }

    // Trigger arrival flash + chime and turn cleanly toward the host standing 5-10 ft beside us!
    state.welcomeBloom = 1.0;
    state.welcomeHue = [235, 182, 91];
    sound.playFoley("arrivalFlash");
    gentleHaptic(28);

    var bToHost = bearingRad(info.landLat, info.landLon, info.hostLat, info.hostLon);
    if (fpInstrument && fpInstrument.lookTowardBearing) {
      fpInstrument.lookTowardBearing(bToHost, 0.55);
    } else {
      viewCam.yaw = bToHost;
    }
    if (fpInstrument) {
      fpInstrument.showCustomWhisper(
        "ARRIVED BESIDE " + String((info.hostPeer && info.hostPeer.name) || "FRIEND").toUpperCase(),
        (info.regionName || state.region.shortName || "Shared Spot"),
        "You’re " + Math.round(distanceMeters(info.hostLat, info.hostLon, info.landLat, info.landLon) * 3.28084) + " ft apart. Open Friends for roads and places.",
        4.6
      );
    }
    if (multiplayer) {
      multiplayer.updateMySpot({
        lat: walker.lat,
        lon: walker.lon,
        heading: bToHost,
        regionId: state.region.id,
        regionName: state.region.shortName || state.region.name
      }, true);
    }
  }

  function syncFriendsPillUi() {
    if (!multiplayer || !friendsPillBtn) return;
    var friends = multiplayer.getFriendsList(walker.lat, walker.lon);
    var savedInvites = multiplayer.getSavedInvites();
    var onlineCount = 0;
    for (var i = 0; i < friends.length; i++) {
      if (friends[i].online) onlineCount++;
    }
    friendsPillBtn.classList.toggle("has-online", onlineCount > 0);
    friendsPillBtn.classList.toggle("has-invites", savedInvites.length > 0);
    if (friendsBadge) {
      if (savedInvites.length > 0) {
        friendsBadge.hidden = false;
        friendsBadge.textContent = String(savedInvites.length);
      } else {
        friendsBadge.hidden = true;
      }
    }
    if (friendsSelfNameEl) {
      friendsSelfNameEl.textContent = (multiplayer.getUser().name || state.walkerName || "TRAVELER").toUpperCase();
    }
    if (friendsSyncStatusEl) {
      friendsSyncStatusEl.textContent = onlineCount > 0
        ? (onlineCount + " Online")
        : (multiplayer.isRealtimeConnected() ? "Live Sync" : "Ready");
    }
    if (isLayerOpen(friendsSheet)) {
      renderFriendsSheet();
    }
  }

  function renderFriendsSheet() {
    if (!multiplayer || !friendsRosterListEl) return;
    var me = multiplayer.getUser();
    if (friendsSelfNameEl) friendsSelfNameEl.textContent = (me.name || state.walkerName || "TRAVELER").toUpperCase();

    // 1. Saved / Dismissed Invites (hidden when empty)
    var savedInvites = multiplayer.getSavedInvites();
    if (friendsInvitesSection && friendsInvitesListEl) {
      friendsInvitesSection.hidden = savedInvites.length === 0;
      if (friendsInvitesCountEl) friendsInvitesCountEl.textContent = String(savedInvites.length);
      friendsInvitesListEl.innerHTML = "";
      savedInvites.forEach(function (inv) {
        var row = document.createElement("div");
        row.className = "friend-row is-invite";
        row.setAttribute("role", "listitem");

        var meta = document.createElement("div");
        meta.className = "friend-meta";
        var dot = document.createElement("span");
        dot.className = "friend-online-dot is-online";
        var copy = document.createElement("div");
        copy.className = "friend-copy";
        var nm = document.createElement("span");
        nm.className = "friend-name";
        nm.textContent = inv.fromName + " invited you";
        var st = document.createElement("span");
        st.className = "friend-status";
        st.textContent = (inv.regionName || "Live spot") + " · tap Accept to join";
        copy.appendChild(nm);
        copy.appendChild(st);
        meta.appendChild(dot);
        meta.appendChild(copy);

        var actions = document.createElement("div");
        actions.className = "friend-actions";
        var accBtn = document.createElement("button");
        accBtn.type = "button";
        accBtn.className = "friend-action-btn is-view";
        accBtn.textContent = "Accept";
        accBtn.addEventListener("click", function () {
          multiplayer.acceptInvite(inv.id);
        });
        var clrBtn = document.createElement("button");
        clrBtn.type = "button";
        clrBtn.className = "friend-action-btn";
        clrBtn.textContent = "\u2715";
        clrBtn.setAttribute("aria-label", "Clear invite");
        clrBtn.addEventListener("click", function () {
          multiplayer.clearInvite(inv.id);
        });
        actions.appendChild(accBtn);
        actions.appendChild(clrBtn);

        row.appendChild(meta);
        row.appendChild(actions);
        friendsInvitesListEl.appendChild(row);
      });
    }

    // 2. Friends Roster (Online / Offline + Invite Here + conditional Go To / View)
    var friends = multiplayer.getFriendsList(walker.lat, walker.lon);
    friendsRosterListEl.innerHTML = "";
    friends.forEach(function (f) {
      var row = document.createElement("div");
      row.className = "friend-row" + (f.online ? " is-online" : "");
      row.setAttribute("role", "listitem");

      var meta = document.createElement("div");
      meta.className = "friend-meta";
      var dot = document.createElement("span");
      dot.className = "friend-online-dot" + (f.online ? " is-online" : "");

      var copy = document.createElement("div");
      copy.className = "friend-copy";
      var nm = document.createElement("span");
      nm.className = "friend-name";
      nm.textContent = f.name;
      var st = document.createElement("span");
      st.className = "friend-status";
      if (f.canView) {
        var ft = f.distM !== null ? Math.max(5, Math.round(f.distM * 3.28084)) : 7;
        st.textContent = (f.phase === "arriving" ? "Arriving now" : "Right beside you") + " · " + ft + " FT";
      } else if (f.online) {
        st.textContent = "Online · " + (f.regionName || "In the field");
      } else {
        st.textContent = "Offline · Invite for later";
      }
      copy.appendChild(nm);
      copy.appendChild(st);
      meta.appendChild(dot);
      meta.appendChild(copy);

      var actions = document.createElement("div");
      actions.className = "friend-actions";

      // View button ONLY when friend is arriving or landed beside you!
      if (f.canView) {
        var viewBtn = document.createElement("button");
        viewBtn.type = "button";
        viewBtn.className = "friend-action-btn is-view";
        viewBtn.textContent = "View";
        viewBtn.addEventListener("click", function () {
          turnToViewFriend(f);
        });
        actions.appendChild(viewBtn);
      }

      // Go To button ONLY when friend is online (and not already standing right beside you)!
      if (f.canGoTo && !f.canView) {
        var goBtn = document.createElement("button");
        goBtn.type = "button";
        goBtn.className = "friend-action-btn is-goto";
        goBtn.textContent = "Go To";
        goBtn.addEventListener("click", function () {
          multiplayer.goToOnlineFriend(f.key);
        });
        actions.appendChild(goBtn);
      }

      // Invite button (always available to invite them right to where you stand!)
      var isRecentlyInvited = Boolean(recentlyInvitedUntil[f.key] && recentlyInvitedUntil[f.key] > Date.now());
      var invBtn = document.createElement("button");
      invBtn.type = "button";
      invBtn.className = "friend-action-btn " + (isRecentlyInvited ? "is-goto" : "is-primary");
      invBtn.textContent = isRecentlyInvited ? "Invited \u2713" : "Invite";
      invBtn.addEventListener("click", function () {
        recentlyInvitedUntil[f.key] = Date.now() + 2600;
        var res = multiplayer.sendInvite(f.key, f.name, {
          lat: walker.lat,
          lon: walker.lon,
          regionId: state.region.id,
          regionName: state.region.shortName || state.region.name
        });
        sound.playFoley("inviteChime");
        if (res && res.shareUrl && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(res.shareUrl).catch(function () {});
        }
        renderFriendsSheet();
        setTimeout(function () {
          if (recentlyInvitedUntil[f.key] && recentlyInvitedUntil[f.key] <= Date.now()) {
            delete recentlyInvitedUntil[f.key];
            if (isLayerOpen(friendsSheet)) renderFriendsSheet();
          }
        }, 2700);
      });
      actions.appendChild(invBtn);

      row.appendChild(meta);
      row.appendChild(actions);
      friendsRosterListEl.appendChild(row);
    });
  }

  function openFriendsSheet() {
    closeAllSheets();
    if (state.playDeckOpen) setPlayDeckOpen(false);
    if (fpInstrument && fpInstrument.isModulatorOpen()) fpInstrument.closeModulator(true);
    syncDockButtons();
    syncMapLabelToggleButtons();
    renderFriendsSheet();
    if (friendsPillBtn) friendsPillBtn.setAttribute("aria-expanded", "true");
    openAnimatedLayer(friendsSheet);
  }

  if (friendsPillBtn) {
    friendsPillBtn.addEventListener("click", function () {
      if (isLayerOpen(friendsSheet)) {
        closeAllSheets();
      } else {
        openFriendsSheet();
      }
    });
  }

  if (closeFriendsSheetBtn) {
    closeFriendsSheetBtn.addEventListener("click", function () {
      closeAllSheets();
    });
  }

  if (friendsSwitchUserBtn) {
    friendsSwitchUserBtn.addEventListener("click", function () {
      closeAllSheets();
      hideFriendArrivalAlert();
      state.entered = false;
      document.body.classList.add("is-threshold");
      thresholdEl.classList.remove("is-entered");
      if (fpInstrument) fpInstrument.resetToThreshold();
      syncIntroMusicState();
      setTimeout(function () {
        if (loginHandleInput) {
          loginHandleInput.focus();
          loginHandleInput.select();
        }
      }, 240);
    });
  }

  if (addFriendForm) {
    addFriendForm.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!multiplayer || !addFriendInput) return;
      var raw = (addFriendInput.value || "").trim();
      if (!raw) return;
      var added = multiplayer.addFriend(raw);
      addFriendInput.value = "";
      blurActiveInputSafe();
      if (added) {
        sound.playFoley("pop");
        renderFriendsSheet();
      }
    });
  }

  if (previewFriendArrivalBtn) {
    previewFriendArrivalBtn.addEventListener("click", function () {
      if (!multiplayer) return;
      var me = multiplayer.getUser();
      var targetKey = me.key === "kellen" ? "israel" : "kellen";
      closeAllSheets();
      syncDockButtons();
      multiplayer.previewFriendArrival(targetKey, {
        lat: walker.lat,
        lon: walker.lon,
        heading: fpInstrument ? fpInstrument.getHeading() : viewCam.yaw,
        regionId: state.region.id,
        regionName: state.region.shortName || state.region.name
      });
    });
  }

  if (inviteAcceptBtn) {
    inviteAcceptBtn.addEventListener("click", function () {
      if (!multiplayer || !activePopupInvite) return;
      var invId = activePopupInvite.id;
      closeInvitePopup();
      multiplayer.acceptInvite(invId);
    });
  }

  if (inviteDismissBtn) {
    inviteDismissBtn.addEventListener("click", function () {
      if (multiplayer && activePopupInvite) {
        multiplayer.dismissInvite(activePopupInvite.id);
      }
      closeInvitePopup();
      syncFriendsPillUi();
    });
  }

  if (friendAlertViewBtn) {
    friendAlertViewBtn.addEventListener("click", function () {
      if (!multiplayer || !activeAlertFriendKey) return;
      var list = multiplayer.getCoPresentFriends(walker.lat, walker.lon);
      for (var i = 0; i < list.length; i++) {
        if (list[i].key === activeAlertFriendKey) {
          turnToViewFriend(list[i]);
          return;
        }
      }
    });
  }

  if (friendAlertDismissBtn) {
    friendAlertDismissBtn.addEventListener("click", hideFriendArrivalAlert);
  }

  if (friendEdgeIndicator) {
    friendEdgeIndicator.addEventListener("click", function () {
      if (!multiplayer || !activeEdgeFriendKey) return;
      var list = multiplayer.getCoPresentFriends(walker.lat, walker.lon);
      for (var i = 0; i < list.length; i++) {
        if (list[i].key === activeEdgeFriendKey) {
          turnToViewFriend(list[i]);
          return;
        }
      }
    });
  }

  function syncFriendEdgeIndicator(camP, coFriends) {
    if (!friendEdgeIndicator) return;
    if (!state.entered || state.eyesUpOpen || !coFriends || !coFriends.length) {
      friendEdgeIndicator.hidden = true;
      activeEdgeFriendKey = null;
      return;
    }

    // Prioritize arriving/landed friend or closest co-present friend
    var target = coFriends[0];
    for (var i = 0; i < coFriends.length; i++) {
      if (coFriends[i].phase === "arriving" || coFriends[i].phase === "landed") {
        target = coFriends[i];
        break;
      }
    }

    var activeHeading = state.activeLens === "horizon" && fpInstrument
      ? fpInstrument.getHeading()
      : (camP ? camP.yaw : viewCam.yaw);
    var bToFriend = bearingRad(walker.lat, walker.lon, target.lat, target.lon);
    var rel = wrapAngle(bToFriend - activeHeading);

    // Check if friend is cleanly IN VIEW right now -> if in view, hide directional indicator!
    var inView = false;
    if (state.activeLens === "horizon") {
      inView = Math.abs(rel) < 0.44;
    } else if (camP) {
      var cosLat = Math.cos((walker.lat * Math.PI) / 180);
      var fEast = (target.lon - walker.lon) * 111320 * cosLat;
      var fNorth = (target.lat - walker.lat) * 111320;
      var sp = project3D(camP, fEast, fNorth, 1.0);
      var inFrontCone = Math.abs(rel) < 0.62;
      var onScreen = Boolean(sp && sp.sx > 34 && sp.sx < state.vw - 34 && sp.sy > 84 && sp.sy < state.vh - 150);
      inView = inFrontCone && onScreen;
    }

    if (inView) {
      friendEdgeIndicator.hidden = true;
      activeEdgeFriendKey = null;
      return;
    }

    activeEdgeFriendKey = target.key;
    friendEdgeIndicator.setAttribute("data-side", rel < 0 ? "left" : "right");
    if (friendEdgeLabel) friendEdgeLabel.textContent = target.name || "Friend";
    friendEdgeIndicator.hidden = false;
  }

  // Instantiate Multiplayer Engine
  if (window.createSecretCloudMultiplayer) {
    multiplayer = window.createSecretCloudMultiplayer({
      onStateChange: function () {
        syncFriendsPillUi();
      },
      onIncomingInvite: function (inv) {
        syncFriendsPillUi();
        if (canShowInvitePopupNow() && !isLayerOpen(invitePopupModal)) {
          openInvitePopup(inv);
        }
      },
      onFriendArrivingOrLanded: function (peer, phase, triggerFlash) {
        syncFriendsPillUi();
        if (state.entered) {
          showFriendArrivalAlert(peer, phase, triggerFlash);
        }
      },
      onLocalArriveAtHost: handleLocalArriveAtHost
    });
    if (persisted.walkerName) {
      multiplayer.setIdentity(persisted.walkerName, {
        lat: walker.lat,
        lon: walker.lon,
        heading: viewCam.yaw,
        regionId: state.region.id,
        regionName: state.region.shortName || state.region.name
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 9A-3. Eyes-Up / Grass Light-Field OLED Curtain ("Phone gets out of the way")
  // ---------------------------------------------------------------------------
  var lastCurtainTextAt = 0;

  function updateCurtainLiveStatus(force) {
    if (!curtainStatusLine) return;
    var nowMs = performance.now();
    if (!force && nowMs - lastCurtainTextAt < 480) return;
    lastCurtainTextAt = nowMs;

    var tapePlaying = sound.isLiveTapePlaying();
    if (state.eyesUpMode === "grass") {
      curtainStatusLine.textContent = tapePlaying
        ? "Blanket Set tape playing · phones breathing in unison · tap anywhere to wake"
        : "Resting face-up on the grass · tap anywhere to wake screen";
      return;
    }

    if (tapePlaying) {
      curtainStatusLine.textContent = "Live Set Tape playing · " + (state.region.shortName || state.region.name) + " · tap to wake";
      return;
    }

    if (state.inPerfectSpot) {
      curtainStatusLine.textContent = "\u2726 Standing in The Perfect Spot · full stereo mix aligned · tap to wake";
      return;
    }

    var nearest = null;
    var bestD = Infinity;
    var drops = (state.region && state.region.drops) || [];
    for (var i = 0; i < drops.length; i++) {
      var dm = distanceMeters(walker.lat, walker.lon, drops[i].lat, drops[i].lon);
      if (dm < bestD) {
        bestD = dm;
        nearest = drops[i];
      }
    }

    if (nearest && bestD <= (nearest.outerM || 46)) {
      curtainStatusLine.textContent = "Inside " + (nearest.title || nearest.label) + " · tap to wake";
    } else if (nearest && bestD < 260) {
      curtainStatusLine.textContent = (nearest.label || "Next stem") + " " + Math.round(bestD * 3.28084) + " ft away · follow your ears · tap to wake";
    } else {
      curtainStatusLine.textContent = "Follow your ears through the trees · tap anywhere to wake screen";
    }
  }

  function openEyesUpCurtain(mode) {
    if (!eyesUpCurtain) return;
    state.eyesUpMode = mode === "grass" ? "grass" : "walk";
    state.eyesUpOpen = true;
    hideWelcomeCard();
    closeAllSheets();
    if (fpInstrument && fpInstrument.isModulatorOpen()) fpInstrument.closeModulator(true);
    syncDockButtons();
    sound.init();
    requestScreenWakeLock();

    if (curtainCanvas) {
      curtainCanvas.width = Math.max(1, Math.round(state.vw * state.dpr));
      curtainCanvas.height = Math.max(1, Math.round(state.vh * state.dpr));
    }
    if (curtainModeTag) {
      curtainModeTag.textContent = state.eyesUpMode === "grass"
        ? "GRASS LIGHT FIELD · FACE-UP BLANKET MODE"
        : "EYES-UP";
    }
    updateCurtainLiveStatus(true);
    openAnimatedLayer(eyesUpCurtain);
  }

  function closeEyesUpCurtain(silent) {
    if (!eyesUpCurtain) return;
    var wasOpen = state.eyesUpOpen;
    state.eyesUpOpen = false;
    closeAnimatedLayer(eyesUpCurtain, 500);
    if (wasOpen && !silent) {
      sound.playFoley("curtainWake");
    }
    scheduleViewportResync();
  }

  if (openEyesUpBtn) {
    openEyesUpBtn.addEventListener("click", function () {
      openEyesUpCurtain("walk");
    });
  }

  if (eyesUpCurtain) {
    eyesUpCurtain.addEventListener("click", function () {
      closeEyesUpCurtain(false);
    });
  }

  function renderEyesUpCurtain(tSec) {
    if (!state.eyesUpOpen || !curtainCanvas || !curtainCtx) return;
    updateCurtainLiveStatus(false);

    var w = state.vw;
    var h = state.vh;
    var ctx = curtainCtx;
    ctx.save();
    ctx.scale(state.dpr, state.dpr);
    ctx.fillStyle = "#020406";
    ctx.fillRect(0, 0, w, h);

    var isGrass = state.eyesUpMode === "grass";
    var tapePlaying = sound.isLiveTapePlaying();
    // Synchronized wall-clock breath so multiple phones on the grass breathe in unison!
    var wallSec = Date.now() * 0.001;
    var breathRate = isGrass ? (tapePlaying ? 0.95 : 0.72) : 0.84;
    var breath = 0.5 + 0.5 * Math.sin(wallSec * breathRate);
    var hue = isGrass
      ? [232, 148, 84]
      : state.inPerfectSpot
        ? [235, 182, 91]
        : [100, 203, 176];
    var rgb = hue[0] + ", " + hue[1] + ", " + hue[2];

    var cx = w * 0.5;
    var cy = h * 0.44;
    var baseR = Math.min(w, h) * (isGrass ? 0.28 : 0.21);
    var pulseR = baseR * (0.86 + breath * 0.24 + state.playEnergy * 0.14 + state.tapeEnergy * 0.16);

    var halo = ctx.createRadialGradient(cx, cy, 4, cx, cy, pulseR * 1.65);
    halo.addColorStop(0, "rgba(" + rgb + ", " + ((isGrass ? 0.22 : 0.13) * (0.55 + breath * 0.45 + state.tapeEnergy * 0.22)).toFixed(3) + ")");
    halo.addColorStop(0.55, "rgba(" + rgb + ", " + ((isGrass ? 0.09 : 0.05) * (0.5 + breath * 0.5)).toFixed(3) + ")");
    halo.addColorStop(1, "rgba(2, 4, 6, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, pulseR * 1.65, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(" + rgb + ", " + (0.16 + breath * 0.18 + state.tapeEnergy * 0.16).toFixed(3) + ")";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(cx, cy, pulseR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "rgba(" + rgb + ", " + (0.09 + breath * 0.11).toFixed(3) + ")";
    ctx.setLineDash([2, 6]);
    ctx.beginPath();
    ctx.arc(cx, cy, pulseR * 0.62, tSec * 0.12, tSec * 0.12 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }

  switchPassBtn.addEventListener("click", function () {
    closeEyesUpCurtain(true);
    hideWelcomeCard();
    closeAllSheets();
    setPlayDeckOpen(false);
    sound.stopAllLiveNotes();
    sound.silenceAllSpatialStems();
    if (fpInstrument) fpInstrument.resetToThreshold();
    state.entered = false;
    thresholdEl.classList.remove("is-entered");
    document.body.classList.add("is-threshold");
    syncIntroMusicState();
    syncBootArrivalBanner();
  });

  // ---------------------------------------------------------------------------
  // 9A-4. Secret-Show 4-Style Physical Invite Card & Deterministic QR Matrix
  // ---------------------------------------------------------------------------
  var QR_STYLE_META = {
    black: {
      stamp: "SECRET SHOW · INVITE ONLY",
      copy: "Pinned to a pole or slipped into a book. Walk physically inside the show radius during the window to unlock the live set recording."
    },
    stub: {
      stamp: "PERFORATED STUB · ADMIT ONE",
      copy: "Torn from a numbered pocket booklet at a local shop. Step inside the trees at dusk to hear the blanket set and keep the live tape."
    },
    riso: {
      stamp: "RISOGRAPH FLYER · TWO-INK RUN",
      copy: "Soy-ink half-sheet tacked to a community corkboard. No stage, no feed. Follow your ears into the radius before sundown."
    },
    note: {
      stamp: "FOLDED NOTE · TUCKED IN A BOOK",
      copy: "Hand-stamped vellum slip left between pages at a quiet table. Bring headphones or sit on the grass while the set unfolds."
    }
  };

  function renderQrMatrixSvg(url) {
    if (!qrMatrixHost) return;
    // Encode the exact link locally. Large custom parks can exceed QR capacity.
    try {
      var code = window.qrcode(0, url.length > 2000 ? "L" : "M");
      code.addData(url);
      code.make();
      qrMatrixHost.innerHTML = code.createSvgTag({ scalable: true, title: "Scan to open the show invitation" });
    } catch (_) {
      qrMatrixHost.textContent = "Too large for QR. Copy the invite link below.";
    }
  }

  function setQrCardStyle(styleKey) {
    var key = QR_STYLE_META[styleKey] ? styleKey : "black";
    if (qrCardSurface) qrCardSurface.setAttribute("data-card-style", key);
    if (qrStampText) qrStampText.textContent = QR_STYLE_META[key].stamp;
    if (qrModalCopy) qrModalCopy.textContent = QR_STYLE_META[key].copy;
    qrStyleBtns.forEach(function (b) {
      b.setAttribute("aria-pressed", b.getAttribute("data-qr-style") === key ? "true" : "false");
    });
  }

  qrStyleBtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
      setQrCardStyle(btn.getAttribute("data-qr-style") || "black");
    });
  });

  var qrTargetRegion;
  function openQrInviteModal() {
    var targetReg = state.entered ? state.region : findRegion(state.bootChoice === "my-gps" ? "guthrie" : state.bootChoice);
    var showDrop = null;
    for (var i = 0; i < targetReg.drops.length; i++) {
      if (targetReg.drops[i].kind === "show") showDrop = targetReg.drops[i];
    }
    if (qrModalTitle) {
      qrModalTitle.textContent = showDrop
        ? (showDrop.title + " · " + (targetReg.shortName || targetReg.name))
        : (targetReg.name + " · Secret Show Radius");
    }
    if (copyQrLinkBtn) {
      copyQrLinkBtn.innerHTML = "&#8599; Copy Invite Link";
    }
    qrTargetRegion = targetReg;
    qrJumpBeaconBtn.hidden = !showDrop;
    renderQrMatrixSvg(buildShowInviteUrl(targetReg));
    openAnimatedLayer(qrModal);
  }

  if (copyQrLinkBtn) {
    copyQrLinkBtn.addEventListener("click", function () {
      var targetReg = state.entered ? state.region : findRegion(state.bootChoice === "my-gps" ? "guthrie" : state.bootChoice);
      copyTextToClipboard(buildShowInviteUrl(targetReg), function () {
        sound.playFoley("anchor", { freqs: [440, 554.37, 659.25] });
        copyQrLinkBtn.innerHTML = "&#10022; Invite Link Copied";
        setTimeout(function () {
          copyQrLinkBtn.innerHTML = "&#8599; Copy Invite Link";
        }, 2300);
      });
    });
  }

  bootScanQrBtn.addEventListener("click", openQrInviteModal);
  openQrFromEchoes.addEventListener("click", openQrInviteModal);
  closeQrModalBtn.addEventListener("click", function () { closeAnimatedLayer(qrModal, 280); });
  qrModal.addEventListener("click", function (e) {
    if (e.target === qrModal) {
      sound.playFoley("sheetClose");
      closeAnimatedLayer(qrModal, 280);
    }
  });
  qrJumpBeaconBtn.addEventListener("click", function () {
    closeAnimatedLayer(qrModal, 260);
    if (!state.entered) {
      var choice = bootRegBtns.find(function (btn) { return btn.dataset.region === qrTargetRegion.id; });
      if (choice) choice.click();
      performEnterExperience();
    }
    closeAllSheets();
    syncDockButtons();
    var showDrop = null;
    for (var i = 0; i < state.region.drops.length; i++) {
      if (state.region.drops[i].kind === "show") showDrop = state.region.drops[i];
    }
    if (showDrop) focusOrApproachDrop(showDrop);
  });

  // ---------------------------------------------------------------------------
  // 9B. Illustrated Field Guide Zine Controller (100% driven by guide-content.js)
  // ---------------------------------------------------------------------------
  var GUIDE_SEEN_KEY = "secret_cloud_guide_seen";

  function buildGuideArtSvg(artKey) {
    if (artKey === "triad") {
      return (
        '<svg viewBox="0 0 360 116" fill="none" xmlns="http://www.w3.org/2000/svg">' +
          '<path d="M12 96 Q95 76 180 92 T348 84" stroke="rgba(239,233,220,0.12)" stroke-dasharray="3 4"/>' +
          '<circle class="guide-pulse" cx="142" cy="54" r="36" stroke="#64cbb0" stroke-opacity="0.72" stroke-width="1.3"/>' +
          '<circle cx="142" cy="54" r="14" stroke="#64cbb0" stroke-opacity="0.35" stroke-dasharray="2 3"/>' +
          '<circle cx="142" cy="54" r="3" fill="#64cbb0"/>' +
          '<circle class="guide-pulse" cx="204" cy="50" r="36" stroke="#ebb65b" stroke-opacity="0.75" stroke-width="1.3"/>' +
          '<circle cx="204" cy="50" r="14" stroke="#ebb65b" stroke-opacity="0.35" stroke-dasharray="2 3"/>' +
          '<circle cx="204" cy="50" r="3" fill="#ebb65b"/>' +
          '<circle class="guide-pulse" cx="174" cy="76" r="33" stroke="#e2845c" stroke-opacity="0.72" stroke-width="1.3"/>' +
          '<circle cx="174" cy="76" r="3" fill="#e2845c"/>' +
          '<polygon class="guide-float" points="174,50 181,58 174,66 167,58" fill="#ffe7ad" stroke="#ebb65b" stroke-width="1.2"/>' +
          '<text x="174" y="106" text-anchor="middle" fill="#f8e4b8" font-family="DM Mono, monospace" font-size="8.5" letter-spacing="1.4">\u2726 THE PERFECT SPOT (STEREO LOCK)</text>' +
          '<g opacity="0.88">' +
            '<polygon points="292,45 298,53 295,64 289,64 286,53" stroke="#e2845c" stroke-width="1.2" fill="rgba(226,132,92,0.18)"/>' +
            '<circle cx="292" cy="55" r="16" stroke="#e2845c" stroke-opacity="0.45" stroke-dasharray="2 3"/>' +
            '<text x="292" y="81" text-anchor="middle" fill="rgba(239,233,220,0.72)" font-family="DM Mono, monospace" font-size="7.5" letter-spacing="1">QUIET STONE</text>' +
          '</g>' +
        '</svg>'
      );
    }
    if (artKey === "weave") {
      var reel =
        '<circle r="23" fill="#171a32" stroke="#ffb47f" stroke-width="1.6"/>' +
        '<circle r="15" class="guide-reel" stroke="#ffe2ac" stroke-width="9" stroke-dasharray="20 11.416"/>' +
        '<circle r="4" fill="#ffb47f"/>';
      var strings = "";
      for (var i = 0; i < RIBBON_DEGREES.length; i++) {
        var sx = 34 + i * 21;
        var active = i === 2 || i === 4;
        strings +=
          '<line x1="' + sx + '" y1="22" x2="' + sx + '" y2="90" stroke="' + (active ? "#ebb65b" : "rgba(100,203,176,0.38)") + '" stroke-width="' + (active ? "1.8" : "1.1") + '"/>' +
          (active ? '<circle class="guide-pulse" cx="' + sx + '" cy="' + (i === 2 ? 46 : 38) + '" r="6" stroke="#ffe7ad" stroke-width="1.2"/>' : "") +
          '<text x="' + sx + '" y="102" text-anchor="middle" fill="' + (active ? "#f8e4b8" : "rgba(239,233,220,0.58)") + '" font-family="DM Mono, monospace" font-size="7.5">' + RIBBON_DEGREES[i].note + '</text>';
      }
      return (
        '<svg viewBox="0 0 360 116" fill="none" xmlns="http://www.w3.org/2000/svg">' +
          '<rect x="20" y="16" width="154" height="78" rx="8" stroke="rgba(235,182,91,0.36)" fill="rgba(6,13,17,0.7)"/>' +
          strings +
          '<path d="M184 53h26m-6-6 6 6-6 6" stroke="#8ce7cf" stroke-width="1.6" stroke-linecap="round"/>' +
          '<path d="M226 56 243 81H315L332 56" stroke="#ffb47f" stroke-width="2"/>' +
          '<g transform="translate(246 44)">' + reel + '</g>' +
          '<g transform="translate(312 44)">' + reel + '</g>' +
          '<path d="M261 77h36" stroke="#8ce7cf" stroke-width="4" stroke-linecap="round"/>' +
          '<text x="279" y="103" text-anchor="middle" fill="#ffe2ac" font-family="DM Mono, monospace" font-size="9" letter-spacing="0.8">7.5 SEC · TAPE LOOP</text>' +
        '</svg>'
      );
    }
    if (artKey === "legend") {
      return (
        '<svg viewBox="0 0 360 116" fill="none" xmlns="http://www.w3.org/2000/svg">' +
          '<rect x="36" y="8" width="288" height="100" rx="14" stroke="rgba(235,182,91,0.62)" stroke-width="1.3" fill="rgba(6,12,16,0.84)"/>' +
          '<rect x="48" y="16" width="68" height="16" rx="8" stroke="rgba(100,203,176,0.58)" fill="rgba(100,203,176,0.13)"/>' +
          '<text x="82" y="27" text-anchor="middle" fill="#8ce7cf" font-family="DM Mono, monospace" font-size="8.2">PARK \u25BE</text>' +
          '<rect x="192" y="16" width="96" height="16" rx="8" stroke="rgba(235,182,91,0.48)"/>' +
          '<text x="240" y="27" text-anchor="middle" fill="#f8e4b8" font-family="DM Mono, monospace" font-size="7.8">WORLD | RADAR</text>' +
          '<circle cx="302" cy="24" r="8" stroke="#ebb65b"/>' +
          '<text x="302" y="27.2" text-anchor="middle" fill="#ebb65b" font-family="Fraunces, serif" font-style="italic" font-size="10">?</text>' +
          '<circle class="guide-pulse" cx="180" cy="51" r="14" stroke="rgba(100,203,176,0.58)" stroke-dasharray="2 3"/>' +
          '<circle cx="180" cy="51" r="3.8" fill="#ebb65b"/>' +
          '<rect x="48" y="69" width="264" height="15" rx="7.5" stroke="rgba(235,182,91,0.32)"/>' +
          '<text x="122" y="79.5" text-anchor="middle" fill="rgba(239,233,220,0.84)" font-family="DM Mono, monospace" font-size="7.8">DISTANCE &amp; SWELL</text>' +
          '<text x="244" y="79.5" text-anchor="middle" fill="#ebb65b" font-family="DM Mono, monospace" font-size="8">SHAPE · WALK \u2191</text>' +
          '<rect x="48" y="87" width="264" height="15" rx="7.5" stroke="rgba(235,182,91,0.48)" fill="rgba(235,182,91,0.1)"/>' +
          '<text x="180" y="97.5" text-anchor="middle" fill="#f8eed9" font-family="DM Mono, monospace" font-size="7.8" letter-spacing="0.8">HORIZON · GROUND · PLAY · +DROP · ECHOES</text>' +
        '</svg>'
      );
    }
    return '<img src="assets/cloud-paper.webp" width="120" height="80" alt="">';
  }

  function createFieldGuideController() {
    var cfg = window.SECRET_CLOUD_GUIDE;
    if (!cfg || !Array.isArray(cfg.pages) || !cfg.pages.length || !fieldGuideModal) {
      return null;
    }

    var pages = cfg.pages;
    var header = cfg.header || {};
    var pageIdx = 0;
    var tabButtons = [];
    var dotEls = [];

    if (guideStampEl && header.stamp) guideStampEl.textContent = header.stamp;
    if (guideEditionEl && header.edition) guideEditionEl.textContent = header.edition;
    if (guideSkipLabelEl && header.skipLabel) guideSkipLabelEl.textContent = header.skipLabel;

    // Build chapter tabs & page indicator dots dynamically from guide-content.js
    if (guideTabsEl) {
      guideTabsEl.innerHTML = "";
      pages.forEach(function (pg, idx) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "guide-tab";
        btn.textContent = pg.tab || ("0" + (idx + 1));
        btn.addEventListener("click", function () {
          renderPage(idx);
        });
        guideTabsEl.appendChild(btn);
        tabButtons.push(btn);
      });
    }

    if (guideDotsEl) {
      guideDotsEl.innerHTML = "";
      pages.forEach(function (_, idx) {
        var dot = document.createElement("span");
        dot.className = "guide-dot";
        dot.dataset.idx = String(idx);
        guideDotsEl.appendChild(dot);
        dotEls.push(dot);
      });
    }

    function markSeen() {
      try {
        localStorage.setItem(GUIDE_SEEN_KEY, String(cfg.version || "1"));
      } catch (_) {}
    }

    var guideContentEl = guideCardEl ? guideCardEl.querySelector(".guide-zine-content") : null;

    function triggerPageTurnAnim() {
      [guideArtPlateEl, guideContentEl].forEach(function (el) {
        if (!el) return;
        el.classList.remove("is-turning");
        void el.offsetWidth;
        el.classList.add("is-turning");
      });
    }

    function renderPage(nextIdx, animateTurn) {
      pageIdx = clamp(nextIdx, 0, pages.length - 1);
      var pg = pages[pageIdx];

      tabButtons.forEach(function (b, i) {
        var active = i === pageIdx;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-current", active ? "step" : "false");
      });
      dotEls.forEach(function (d, i) {
        d.classList.toggle("is-active", i === pageIdx);
      });

      if (guideContentEl) guideContentEl.scrollTop = 0;
      if (guideArtPlateEl) {
        guideArtPlateEl.dataset.art = pg.art || pg.id;
        guideArtPlateEl.innerHTML = buildGuideArtSvg(pg.art || pg.id);
      }
      if (guideEyebrowEl) guideEyebrowEl.textContent = pg.eyebrow || "";
      if (guideTitleEl) guideTitleEl.innerHTML = pg.title || "";
      if (guideLeadEl) guideLeadEl.textContent = pg.lead || "";

      if (guideBodyListEl) {
        guideBodyListEl.innerHTML = "";
        if (Array.isArray(pg.steps) && pg.steps.length) {
          pg.steps.forEach(function (st, sIdx) {
            var row = document.createElement("div");
            row.className = "guide-step-row";

            var num = document.createElement("span");
            num.className = "guide-step-num";
            num.textContent = String(sIdx + 1);

            var copy = document.createElement("div");
            copy.className = "guide-step-copy";

            var kicker = document.createElement("span");
            kicker.className = "guide-step-kicker";
            kicker.textContent = st.kicker || "";

            var txt = document.createElement("p");
            txt.className = "guide-step-text";
            txt.textContent = st.text || "";

            copy.appendChild(kicker);
            copy.appendChild(txt);
            row.appendChild(num);
            row.appendChild(copy);
            guideBodyListEl.appendChild(row);
          });
        } else if (Array.isArray(pg.legend) && pg.legend.length) {
          var grid = document.createElement("div");
          grid.className = "guide-legend-grid";
          pg.legend.forEach(function (item) {
            var card = document.createElement("div");
            card.className = "guide-legend-card";

            var badge = document.createElement("span");
            badge.className = "guide-legend-badge";
            badge.textContent = item.badge || "";

            var desc = document.createElement("p");
            desc.className = "guide-legend-desc";
            desc.textContent = item.desc || "";

            card.appendChild(badge);
            card.appendChild(desc);
            grid.appendChild(card);
          });
          guideBodyListEl.appendChild(grid);
        }
      }

      if (guidePrevBtn) {
        guidePrevBtn.disabled = pageIdx === 0;
        guidePrevBtn.textContent = header.prevLabel || "\u2190 Back";
      }
      if (guideNextBtn) {
        var isLast = pageIdx === pages.length - 1;
        if (isLast) {
          guideNextBtn.textContent = state.entered
            ? (header.finishInsideAppLabel || "\u2726 Back to Instrument")
            : (header.finishBeforeEntryLabel || "\u2726 Tune In & Enter Soundscape");
        } else {
          guideNextBtn.textContent = header.nextLabel || "Next \u2192";
        }
      }
      if (animateTurn !== false) {
        triggerPageTurnAnim();
      }
    }

    function openGuide(startIdx) {
      blurActiveInputSafe();
      hideParkArrivalNotification();
      if (guideSkipLabelEl) {
        guideSkipLabelEl.textContent = state.entered
          ? (header.closeInsideLabel || "Close")
          : (header.skipLabel || "Choose Park");
      }
      renderPage(typeof startIdx === "number" ? startIdx : 0, false);
      openAnimatedLayer(fieldGuideModal);
      syncIntroMusicState();
      scheduleViewportResync();
    }

    function closeGuide() {
      markSeen();
      closeAnimatedLayer(fieldGuideModal, 300);
      syncIntroMusicState();
      scheduleViewportResync();
      if (!state.entered) {
        setTimeout(syncBootArrivalBanner, 320);
      } else {
        setTimeout(maybeShowPendingInvitePopup, 320);
      }
    }

    if (closeGuideBtn) {
      closeGuideBtn.addEventListener("click", function () {
        closeGuide();
      });
    }

    fieldGuideModal.addEventListener("click", function (e) {
      if (e.target === fieldGuideModal) {
        sound.playFoley("sheetClose");
        closeGuide();
      }
    });

    if (guidePrevBtn) {
      guidePrevBtn.addEventListener("click", function () {
        if (pageIdx > 0) renderPage(pageIdx - 1, true);
      });
    }

    if (guideNextBtn) {
      guideNextBtn.addEventListener("click", function () {
        if (pageIdx < pages.length - 1) {
          renderPage(pageIdx + 1, true);
        } else {
          closeGuide();
        }
      });
    }

    if (bootGuideBtn) {
      bootGuideBtn.addEventListener("click", function () {
        openGuide(0);
      });
    }

    if (openGuideBtn) {
      openGuideBtn.addEventListener("click", function () {
        openGuide(0);
      });
    }

    // Horizontal swipe navigation on mobile & touch devices
    if (guideCardEl) {
      var swipeStartX = null;
      var swipeStartY = null;
      guideCardEl.addEventListener("pointerdown", function (e) {
        swipeStartX = e.clientX;
        swipeStartY = e.clientY;
      });
      guideCardEl.addEventListener("pointerup", function (e) {
        if (swipeStartX === null) return;
        var dx = e.clientX - swipeStartX;
        var dy = e.clientY - swipeStartY;
        swipeStartX = null;
        swipeStartY = null;
        if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.35) {
          if (dx < 0 && pageIdx < pages.length - 1) {
            sound.playFoley("crackle");
            renderPage(pageIdx + 1, true);
          } else if (dx > 0 && pageIdx > 0) {
            sound.playFoley("crackle");
            renderPage(pageIdx - 1, true);
          }
        }
      });
    }

    // Keyboard navigation while Field Guide is open
    window.addEventListener("keydown", function (e) {
      if (!isLayerOpen(fieldGuideModal)) return;
      if (e.key === "Escape") {
        e.preventDefault();
        closeGuide();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (pageIdx < pages.length - 1) renderPage(pageIdx + 1, true);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (pageIdx > 0) renderPage(pageIdx - 1, true);
      }
    });

    // Auto-open on first visit (or whenever guide-content.js `version` is bumped, or `?guide=1`)
    var forceGuide = window.location.search.indexOf("guide=1") !== -1;
    var seenVersion = null;
    try {
      seenVersion = localStorage.getItem(GUIDE_SEEN_KEY);
    } catch (_) {}
    if (bootInviteShowModal) {
      openQrInviteModal();
    } else if (forceGuide || (cfg.autoShowOnFirstVisit && seenVersion !== String(cfg.version))) {
      openGuide(0);
    }

    return {
      open: openGuide,
      close: function () { closeGuide(); }
    };
  }

  var fieldGuideApi = createFieldGuideController();
  syncIntroMusicState();
  syncAllSoundButtons();
  syncStepButtonVisibility();
  syncPlayRibbonHint();

  // ---------------------------------------------------------------------------
  // 10. Ground Topology Interaction (Shared Heading Orbit, Pinch Zoom & Scouting)
  // ---------------------------------------------------------------------------
  function focusOrApproachDrop(drop) {
    if (!drop || !fpInstrument) return;
    sound.init();
    var distM = distanceMeters(walker.lat, walker.lon, drop.lat, drop.lon);
    var reach = Math.max(LISTENING_REACH_M, (drop.outerM || 46) * 0.95);
    fpInstrument.pointTowardDrop(drop, true);
    viewCam.yaw = fpInstrument.getHeading();

    if (distM <= reach || state.gpsLive) {
      fpInstrument.openModulator(drop);
    } else {
      walker.targetLat = drop.lat;
      walker.targetLon = drop.lon;
      walker.pendingModulateDrop = drop;
    }
  }

  function pickOverworldDropAt(sx, sy) {
    for (var i = state.projectedHitBoxes.length - 1; i >= 0; i--) {
      var hb = state.projectedHitBoxes[i];
      if (sx >= hb.x0 && sx <= hb.x1 && sy >= hb.y0 && sy <= hb.y1) {
        return hb.drop;
      }
    }
    return null;
  }

  function pickArchiveRegionAt(sx, sy) {
    for (var i = state.archiveHitBoxes.length - 1; i >= 0; i--) {
      var ab = state.archiveHitBoxes[i];
      if (sx >= ab.x0 && sx <= ab.x1 && sy >= ab.y0 && sy <= ab.y1) {
        return ab.region;
      }
    }
    return null;
  }

  function pickGroundLoopAt(sx, sy) {
    for (var i = state.loopHitBoxes.length - 1; i >= 0; i--) {
      var lb = state.loopHitBoxes[i];
      if (Math.hypot(sx - lb.sx, sy - lb.sy) <= lb.r) {
        return lb.loop;
      }
    }
    return null;
  }

  var pointers = new Map();
  var lastPinchDist = 0;
  var dragMoved = 0;
  var hadOpenOverlayOnDown = false;

  function hasAnyGroundOverlayOpen() {
    return (
      isLayerOpen(regionSheet) ||
      isLayerOpen(echoesSheet) ||
      isLayerOpen(plantSheet) ||
      isLayerOpen(friendsSheet) ||
      state.playDeckOpen ||
      Boolean(fpInstrument && fpInstrument.isModulatorOpen())
    );
  }

  function dismissAllGroundOverlays() {
    var hadSheet = isLayerOpen(regionSheet) || isLayerOpen(echoesSheet) || isLayerOpen(plantSheet) || isLayerOpen(friendsSheet) || state.playDeckOpen;
    closeAllSheets();
    if (state.playDeckOpen) setPlayDeckOpen(false);
    if (fpInstrument && fpInstrument.isModulatorOpen()) fpInstrument.closeModulator(hadSheet);
    if (hadSheet) sound.playFoley("sheetClose");
    syncDockButtons();
  }

  stage.addEventListener("pointerdown", function (e) {
    if (!state.entered || state.activeLens !== "ground") return;
    sound.init();
    if (pointers.size === 0) {
      hadOpenOverlayOnDown = hasAnyGroundOverlayOpen();
    }
    stage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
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
      viewCam.vYaw = -dx * 0.0062;
      var nextYaw = wrapAngle(viewCam.yaw + viewCam.vYaw);
      viewCam.yaw = nextYaw;
      if (fpInstrument) fpInstrument.setHeading(nextYaw);
      viewCam.zoomRate = 6.5;
      viewCam.targetDistM = clamp(viewCam.targetDistM + dy * 0.22, 34, 340);
      syncGroundExpandUi();
    } else if (pointers.size === 2) {
      var pts = Array.from(pointers.values());
      var dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (lastPinchDist > 10 && dist > 10) {
        var scale = lastPinchDist / dist;
        viewCam.zoomRate = 6.5;
        viewCam.targetDistM = clamp(viewCam.targetDistM * scale, 34, 340);
        syncGroundExpandUi();
      }
      lastPinchDist = dist;
    }
  });

  function endStagePointer(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) lastPinchDist = 0;
    if (pointers.size === 0 && dragMoved < 11) {
      var plantClosed = !isLayerOpen(plantSheet);
      var hitArchive = pickArchiveRegionAt(e.clientX, e.clientY);
      if (hitArchive && plantClosed) {
        dismissAllGroundOverlays();
        sound.playFoley("lens", { dir: "down" });
        zoomGroundToFollow();
        activateRegion(hitArchive, true);
        triggerParkArrivalWelcome(hitArchive);
        return;
      }
      var hitDrop = pickOverworldDropAt(e.clientX, e.clientY);
      var hitLoop = !hitDrop ? pickGroundLoopAt(e.clientX, e.clientY) : null;
      if (hadOpenOverlayOnDown) {
        hadOpenOverlayOnDown = false;
        if (hitDrop && plantClosed) {
          closeAllSheets();
          syncDockButtons();
          sound.playFoley("pop");
          focusOrApproachDrop(hitDrop);
        } else if (hitLoop && plantClosed) {
          closeAllSheets();
          syncDockButtons();
          handleTapGhostLoop(hitLoop);
        } else {
          dismissAllGroundOverlays();
        }
        return;
      }
      if (hitDrop) {
        sound.playFoley("pop");
        focusOrApproachDrop(hitDrop);
      } else if (hitLoop) {
        handleTapGhostLoop(hitLoop);
      } else if (!state.gpsLive) {
        var camP = getCameraParams();
        var g = screenToGroundMeters(camP, e.clientX, e.clientY);
        if (g) {
          sound.playFoley("step");
          var dest = offsetLatLon(walker.lat, walker.lon, g.eastM, g.northM);
          walker.targetLat = dest.lat;
          walker.targetLon = dest.lon;
          walker.pendingModulateDrop = null;
        }
      }
    }
    if (pointers.size === 0) {
      hadOpenOverlayOnDown = false;
    }
  }
  stage.addEventListener("pointerup", endStagePointer);
  stage.addEventListener("pointercancel", endStagePointer);

  stage.addEventListener("wheel", function (e) {
    if (!state.entered || state.activeLens !== "ground") return;
    e.preventDefault();
    viewCam.zoomRate = 6.5;
    viewCam.targetDistM = clamp(viewCam.targetDistM + e.deltaY * 0.14, 34, 340);
    syncGroundExpandUi();
  }, { passive: false });

  // ---------------------------------------------------------------------------
  // 11. 60fps Master Loop & Cymatic 3D Ground Topology Renderer
  // ---------------------------------------------------------------------------
  handleResize();
  syncTriadCrestUi();
  syncWeaveButtonUi();
  syncGroundExpandUi();
  var lastFrame = performance.now();

  function evaluateDropGainDb(distM, innerM, outerM) {
    var R = Math.max(innerM + 2, outerM);
    if (distM > R + 3.0) return 0;
    if (distM <= innerM) return 1.0;
    var t = clamp((distM - innerM) / Math.max(1, R - innerM), 0, 1);
    var db = -24.0 * Math.pow(t, 0.92);
    var edgeFade = distM > R ? 1 - (distM - R) / 3.0 : 1.0;
    return Math.pow(10, db / 20) * edgeFade;
  }

  function frame(now) {
    var dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    var tSec = now * 0.001;
    var drops = state.region.drops;

    // Self-heal viewport dimensions immediately if iOS Safari resized asynchronously after rotation/keyboard/camera
    var liveVp = readAuthoritativeViewport();
    if (liveVp.w !== state.vw || liveVp.h !== state.vh) {
      handleResize();
    }

    // 1. Decay Welcoming Ceremony Bloom & Auto-Dissolve Welcome Card
    state.welcomeBloom = Math.max(0, state.welcomeBloom - dt * 0.24);
    if (state.welcomeVisible && now > state.welcomeHideAt) {
      hideWelcomeCard();
    }

    // 2. Advance Live-Play Granular Cloud, 3D Tape Loops, Atmosphere & Vinyl Texture
    var tiltNorm = fpInstrument ? fpInstrument.getTiltNorm() : 0.5;
    sound.stepGranularCloud(dt, tiltNorm);
    stepSpatialGhostLoops(now, dt);

    state.atmoCurrent = lerp(state.atmoCurrent, state.atmoNum, Math.min(1, dt * 4.5));
    state.tapeEnergy = Math.max(0, state.tapeEnergy - dt * 1.45);

    var vinylBed = sound.isIntroDesired()
      ? 0.48
      : sound.isLiveTapePlaying()
      ? 0.68
      : (!state.gpsLive || state.gpsSpeedMps <= 5.2) && (state.atmoMode === "dusk" || state.atmoMode === "herbarium")
      ? 0.34
      : 0.0;
    sound.stepVinylTexture(dt, vinylBed);

    var targetPlayEnergy = clamp(sound.getActiveNoteCount() * 0.36, 0, 1);
    state.playEnergy = lerp(state.playEnergy, targetPlayEnergy, Math.min(1, dt * 6.5));

    for (var rIdx = state.liveRipples.length - 1; rIdx >= 0; rIdx--) {
      var rp = state.liveRipples[rIdx];
      rp.age = (now - rp.born) / 2300;
      if (rp.age >= 1) state.liveRipples.splice(rIdx, 1);
    }

    renderHarmonicRibbon(tSec, dt);

    // Keep the intro synth alive while the sleeve covers the WebGL scene.
    if (!state.entered) {
      window.requestAnimationFrame(frame);
      return;
    }

    // 3. Smooth GPS fix / indoor scout glide movement
    if (walker.targetLat !== null && walker.targetLon !== null) {
      var dN = (walker.targetLat - walker.lat) * 111320;
      var dE = (walker.targetLon - walker.lon) * 111320 * Math.cos((walker.lat * Math.PI) / 180);
      var remM = Math.hypot(dE, dN);
      var stopAt = walker.pendingModulateDrop ? Math.min(13, (walker.pendingModulateDrop.innerM || 12) * 0.85) : 0.45;

      if (remM > stopAt) {
        var glideSpeed = state.gpsLive ? clamp(remM * 2.4, 2.0, 28.0) : clamp(remM * 0.95, 6.5, 18.0);
        var step = Math.min(remM - stopAt + 0.15, glideSpeed * dt);
        var moved = offsetLatLon(walker.lat, walker.lon, (dE / remM) * step, (dN / remM) * step);
        walker.lat = moved.lat;
        walker.lon = moved.lon;
        recordFootstep(walker.lat, walker.lon);
        if (fpInstrument) fpInstrument.notifyStride(step);
        if (isLayerOpen(plantSheet)) syncPlantPreview();
      } else {
        var modDrop = walker.pendingModulateDrop;
        walker.targetLat = null;
        walker.targetLon = null;
        walker.pendingModulateDrop = null;
        if (modDrop && fpInstrument) {
          fpInstrument.openModulator(modDrop);
        }
      }
    }

    // 4. Update First-Person Instrument & Multiplayer Co-Presence
    var fpActive = fpInstrument && fpInstrument.isActive();
    if (fpActive) {
      fpInstrument.update(now, dt, drops);
    }

    var coFriends = [];
    if (multiplayer) {
      multiplayer.step(dt);
      if (state.entered) {
        multiplayer.updateMySpot({
          lat: walker.lat,
          lon: walker.lon,
          heading: fpInstrument ? fpInstrument.getHeading() : viewCam.yaw,
          regionId: state.region.id,
          regionName: state.region.shortName || state.region.name
        }, false);
        coFriends = multiplayer.getCoPresentFriends(walker.lat, walker.lon);
      }
    }

    document.body.classList.toggle("has-drawer-open", hasAnyGroundOverlayOpen());

    if (state.eyesUpOpen) {
      syncFriendEdgeIndicator(null, []);
      renderEyesUpCurtain(tSec);
      window.requestAnimationFrame(frame);
      return;
    }

    if (fpActive && fpInstrument.isLocked() && state.activeLens === "horizon") {
      syncFriendEdgeIndicator(null, coFriends);
      window.requestAnimationFrame(frame);
      return;
    }

    // 5. Sync 3D Ground Camera Heading 1:1 with Instrument Heading & Smooth Altitude Glide
    if (fpInstrument && pointers.size === 0) {
      var targetYaw = fpInstrument.getHeading();
      viewCam.yaw = wrapAngle(viewCam.yaw + wrapAngle(targetYaw - viewCam.yaw) * (1 - Math.exp(-10.5 * dt)));
    }

    var activeSheet = [plantSheet, echoesSheet, regionSheet, friendsSheet].find(isLayerOpen);
    var anySheetOpen = Boolean(activeSheet);
    var drawerOpen = state.playDeckOpen || (fpInstrument && fpInstrument.isModulatorOpen());
    var zoomFrac = clamp((viewCam.distM - GROUND_FOLLOW_DIST_M) / (GROUND_TOP_DIST_M - GROUND_FOLLOW_DIST_M), 0, 1);
    var smoothFrac = zoomFrac * zoomFrac * (3 - 2 * zoomFrac);

    // Lift & tilt Ground camera cleanly into the open upper window whenever ANY bottom sheet is open (zero solid green sky wall!)
    viewCam.sheetPitchBoost = lerp(viewCam.sheetPitchBoost || 0, anySheetOpen ? 0.28 : 0.0, 1 - Math.exp(-5.5 * dt));
    // Follow the usable map window as capture, settings and studio steps change height.
    if (activeSheet) {
      var windowBottom = activeSheet.offsetTop;
      viewCam.targetCyRatio = (windowBottom * 0.58 + 27) / state.vh;
    } else {
      viewCam.targetCyRatio = drawerOpen ? 0.35 : lerp(0.56, 0.48, smoothFrac);
    }

    viewCam.distM = lerp(viewCam.distM, viewCam.targetDistM, 1 - Math.exp(-viewCam.zoomRate * dt));
    viewCam.cyRatio = lerp(viewCam.cyRatio, viewCam.targetCyRatio, 1 - Math.exp(-(anySheetOpen ? 14 : 7) * dt));
    syncGroundExpandUi();

    // 6. Evaluate 3D Ground Drop Topology
    var cosLat = Math.cos((walker.lat * Math.PI) / 180);
    var dropMetrics = [];
    var stemOverlap = 0;
    var nearestInReach = null;
    var bestDist = Infinity;

    for (var i = 0; i < drops.length; i++) {
      var d = drops[i];
      var eastM = (d.lon - walker.lon) * 111320 * cosLat;
      var northM = (d.lat - walker.lat) * 111320;
      var distM = Math.hypot(eastM, northM);
      var veiled = isDropVeiled(d, state.region);
      var gain = veiled ? 0 : evaluateDropGainDb(distM, d.innerM || 12, d.outerM || 46);

      if (d.kind === "stem" && gain > 0.36) stemOverlap += gain;
      if (!veiled && distM <= Math.max(LISTENING_REACH_M, (d.outerM || 46) * 0.88) && distM < bestDist) {
        bestDist = distM;
        nearestInReach = d;
      }

      dropMetrics.push({
        ref: d,
        eastM: eastM,
        northM: northM,
        distM: distM,
        veiled: veiled,
        gain: gain
      });
    }

    var perfectGlow = clamp((stemOverlap - 1.05) / 1.1, 0, 1);

    var tileZoom = viewCam.distM > 180 ? 16.5 : 17.55;
    var sq = earth.renderSquare(walker.lat, walker.lon, tileZoom);
    var spanM = sq.sizePx * metersPerPixel(walker.lat, tileZoom);
    var camP = getCameraParams();

    syncFriendEdgeIndicator(camP, coFriends);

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
        deviceMode: state.opticalMode === "device" ? 1.0 : 0.0,
        perfectGlow: perfectGlow,
        playEnergy: Math.max(state.playEnergy, state.tapeEnergy * 0.85),
        welcomeBloom: state.welcomeBloom,
        drops: dropMetrics
      });
    }

    drawGroundTopologyOverlay(tSec, now, camP, dropMetrics, perfectGlow, Boolean(nearestInReach), coFriends, anySheetOpen);
    window.requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------------------
  // 12. Etched Cymatic Ground Presence Transducer, Co-Present Friends & Ring Nodes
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

  function drawGroundArc3D(ctx, camP, radiusM, startWorldRad, endWorldRad, steps) {
    var n = steps || 24;
    var started = false;
    var origin = project3D(camP, 0, 0, 0.05);
    if (!origin) return;
    ctx.beginPath();
    ctx.moveTo(origin.sx, origin.sy);
    for (var i = 0; i <= n; i++) {
      var a = lerp(startWorldRad, endWorldRad, i / n);
      var pt = project3D(camP, Math.sin(a) * radiusM, Math.cos(a) * radiusM, 0.05);
      if (!pt) continue;
      ctx.lineTo(pt.sx, pt.sy);
      started = true;
    }
    ctx.closePath();
    if (started) ctx.fill();
  }

  function drawCoPresentFriends3D(ctx, camP, tSec, vw, vh, isZine, coFriends, occupiedRects) {
    if (!coFriends || !coFriends.length) return;
    var cosLat = Math.cos((walker.lat * Math.PI) / 180);
    var myCenter = project3D(camP, 0, 0, 0.12);

    ctx.save();
    for (var i = 0; i < coFriends.length; i++) {
      var f = coFriends[i];
      var fEast = (f.lon - walker.lon) * 111320 * cosLat;
      var fNorth = (f.lat - walker.lat) * 111320;
      var footP = project3D(camP, fEast, fNorth, 0.08);
      var coreP = project3D(camP, fEast, fNorth, 3.6);
      if (!footP || !coreP) continue;

      var flash = f.arrivalFlash || 0;

      // 0. Interlocking Paired Vesica Piscis Ground Halo enclosing BOTH you & your friend when side by side!
      if (f.distM <= 18) {
        var pairR = Math.max(3.6, f.distM * 1.15);
        ctx.save();
        ctx.strokeStyle = isZine ? "rgba(179, 71, 34, 0.42)" : "rgba(235, 182, 91, 0.46)";
        ctx.lineWidth = 1.25;
        ctx.setLineDash([3, 4]);
        drawGroundCircle3D(ctx, camP, 0, 0, pairR, 36);
        ctx.strokeStyle = isZine ? "rgba(35, 107, 89, 0.46)" : "rgba(100, 203, 176, 0.52)";
        drawGroundCircle3D(ctx, camP, fEast, fNorth, pairR, 36);
        ctx.setLineDash([]);
        ctx.restore();
      }

      // 1. Radiant Arrival Flash shockwave & vertical light flare when friend lands 5-10 ft beside you
      if (flash > 0.02) {
        ctx.save();
        var waveR = lerp(1.8, 22, 1 - flash);
        ctx.strokeStyle = "rgba(255, 245, 214, " + (flash * 0.92).toFixed(3) + ")";
        ctx.lineWidth = 2.6;
        drawGroundCircle3D(ctx, camP, fEast, fNorth, waveR, 44);
        ctx.strokeStyle = "rgba(100, 203, 176, " + (flash * 0.72).toFixed(3) + ")";
        ctx.lineWidth = 1.6;
        drawGroundCircle3D(ctx, camP, fEast, fNorth, waveR * 0.62, 36);

        var flareR = 26 + (1 - flash) * 58;
        var fg = ctx.createRadialGradient(coreP.sx, coreP.sy, 2, coreP.sx, coreP.sy, flareR);
        fg.addColorStop(0, "rgba(255, 252, 236, " + (flash * 0.95).toFixed(3) + ")");
        fg.addColorStop(0.38, "rgba(235, 182, 91, " + (flash * 0.58).toFixed(3) + ")");
        fg.addColorStop(0.75, "rgba(100, 203, 176, " + (flash * 0.25).toFixed(3) + ")");
        fg.addColorStop(1, "rgba(100, 203, 176, 0)");
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(coreP.sx, coreP.sy, flareR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 2. Unique Artsy Paired Harmonic Resonance Arc connecting you & friend when standing together!
      if (myCenter && f.distM <= 42) {
        var dx = footP.sx - myCenter.sx;
        var dy = footP.sy - myCenter.sy;
        var segPx = Math.hypot(dx, dy);
        if (segPx > 6) {
          var nx = -dy / segPx;
          var ny = dx / segPx;
          for (var wv = 0; wv < 2; wv++) {
            ctx.beginPath();
            var steps = 22;
            for (var s = 0; s <= steps; s++) {
              var u = s / steps;
              var env = Math.sin(u * Math.PI);
              var phaseShift = wv === 0 ? tSec * 3.1 : -tSec * 2.6 + 1.4;
              var amp = (4.5 + state.playEnergy * 5 + flash * 8) * env;
              var off = Math.sin(u * Math.PI * 3.0 + phaseShift) * amp;
              var px = lerp(myCenter.sx, footP.sx, u) + nx * off;
              var py = lerp(myCenter.sy, footP.sy, u) + ny * off;
              if (s === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.strokeStyle = wv === 0
              ? (isZine ? "rgba(179, 71, 34, 0.52)" : "rgba(235, 182, 91, 0.58)")
              : (isZine ? "rgba(35, 107, 89, 0.52)" : "rgba(100, 203, 176, 0.62)");
            ctx.lineWidth = wv === 0 ? 1.45 : 1.15;
            ctx.stroke();
          }

          // Shared harmonic midpoint vesica diamond
          var midX = (myCenter.sx + footP.sx) * 0.5;
          var midY = (myCenter.sy + footP.sy) * 0.5;
          ctx.fillStyle = isZine ? "rgba(35, 107, 89, 0.82)" : "rgba(255, 246, 218, 0.88)";
          ctx.beginPath();
          ctx.moveTo(midX, midY - 3.6);
          ctx.lineTo(midX + 3.6, midY);
          ctx.lineTo(midX, midY + 3.6);
          ctx.lineTo(midX - 3.6, midY);
          ctx.closePath();
          ctx.fill();
        }
      }

      // 3. Friend's Ground Aura Ring & Rising Filament
      ctx.strokeStyle = isZine ? "rgba(35, 107, 89, 0.58)" : "rgba(100, 203, 176, 0.62)";
      ctx.lineWidth = 1.2;
      drawGroundCircle3D(ctx, camP, fEast, fNorth, 2.2 + Math.sin(tSec * 2.4 + i) * 0.25, 28);

      if (coreP.sx >= 10 && coreP.sx <= vw - 10 && coreP.sy >= 68 && coreP.sy <= vh - 132) {
        var sx = coreP.sx;
        var sy = coreP.sy;

        // Rising light stem from ground footprint to floating twin-ring spirit
        var beam = ctx.createLinearGradient(footP.sx, footP.sy, sx, sy);
        beam.addColorStop(0, "rgba(100, 203, 176, 0.22)");
        beam.addColorStop(1, "rgba(235, 182, 91, 0.78)");
        ctx.strokeStyle = beam;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(footP.sx, footP.sy);
        ctx.lineTo(sx, sy);
        ctx.stroke();

        // Twin interlocking orbital halos
        var halo = ctx.createRadialGradient(sx, sy, 1, sx, sy, 22 + flash * 16);
        halo.addColorStop(0, "rgba(255, 248, 228, 0.82)");
        halo.addColorStop(0.45, "rgba(100, 203, 176, 0.36)");
        halo.addColorStop(1, "rgba(100, 203, 176, 0)");
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(sx, sy, 22 + flash * 16, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = isZine ? "#236b59" : "#9ff2db";
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.ellipse(sx, sy, 11.5, 5.2, tSec * 0.9 + 0.4, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = isZine ? "#b34722" : "#f5c56c";
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        ctx.ellipse(sx, sy, 11.5, 5.2, -tSec * 0.75 - 0.4, 0, Math.PI * 2);
        ctx.stroke();

        // Glowing obsidian + diamond heart
        ctx.fillStyle = "#081217";
        ctx.strokeStyle = "#fff1cc";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(sx, sy - 6.2);
        ctx.lineTo(sx + 5.2, sy);
        ctx.lineTo(sx, sy + 6.2);
        ctx.lineTo(sx - 5.2, sy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Artsy friend tag pill (high priority in occupiedRects)
        var ft = Math.max(5, Math.round(f.distM * 3.28084));
        var fTag = "\u2726 " + String(f.name || "FRIEND").toUpperCase() + " · " + ft + "FT";
        ctx.font = "500 9.4px 'DM Mono', monospace";
        ctx.textAlign = "center";
        var tw = ctx.measureText(fTag).width + 14;
        var lx = clamp(sx, tw * 0.5 + 14, vw - tw * 0.5 - 14);
        var ly = clamp(sy - 18, 86, vh - 156);
        occupiedRects.push({ x0: lx - tw * 0.5 - 4, x1: lx + tw * 0.5 + 4, y0: ly - 11, y1: ly + 9 });

        ctx.fillStyle = isZine ? "rgba(244, 238, 224, 0.94)" : "rgba(7, 15, 20, 0.92)";
        ctx.strokeStyle = isZine ? "rgba(179, 71, 34, 0.78)" : "rgba(100, 203, 176, 0.84)";
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(lx - tw * 0.5, ly - 10, tw, 17, 8.5);
        else ctx.rect(lx - tw * 0.5, ly - 10, tw, 17);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isZine ? "#1c2428" : "#d8faf0";
        ctx.fillText(fTag, lx, ly + 1.5);
      }
    }
    ctx.restore();
  }

  function drawGroundTopologyOverlay(tSec, now, camP, dropMetrics, perfectGlow, hasInReach, coFriends, anySheetOpen) {
    var ctx = uiCtx;
    var vw = state.vw;
    var vh = state.vh;
    var isZine = state.atmoMode === "herbarium" && state.opticalMode !== "device";
    var isRadar = state.opticalMode === "device";
    var occupiedRects = [];

    ctx.save();
    ctx.scale(state.dpr, state.dpr);
    ctx.clearRect(0, 0, vw, vh);
    state.projectedHitBoxes = [];
    state.loopHitBoxes = [];

    // 0. Independent Artsy Road & Street Names Layer (projected cleanly on ground plane)
    if (mapLabels && mapLabels.getShowRoads()) {
      mapLabels.renderRoads3D(ctx, camP, project3D, walker.lat, walker.lon, vw, vh, isZine, isRadar, occupiedRects);
    }

    // A. Golden Triad Constellation Threads connecting the 3 primary stems
    ctx.save();
    ctx.strokeStyle = isZine ? "rgba(35, 107, 89, 0.28)" : "rgba(235, 182, 91, 0.22)";
    ctx.lineWidth = 1.15;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    var threadStarted = false;
    for (var ti = 0; ti < dropMetrics.length; ti++) {
      if (dropMetrics[ti].veiled || dropMetrics[ti].ref.kind !== "stem") continue;
      var tp = project3D(camP, dropMetrics[ti].eastM, dropMetrics[ti].northM, 0.15);
      if (!tp) continue;
      if (!threadStarted) {
        ctx.moveTo(tp.sx, tp.sy);
        threadStarted = true;
      } else {
        ctx.lineTo(tp.sx, tp.sy);
      }
    }
    if (threadStarted) ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // B. Subtle fading breadcrumb footsteps where you have walked
    var cosLat = Math.cos((walker.lat * Math.PI) / 180);
    for (var fi = 0; fi < walker.footprints.length; fi++) {
      var fpPt = walker.footprints[fi];
      var age = (now - fpPt.born) / 6000;
      if (age >= 1) continue;
      var fEast = (fpPt.lon - walker.lon) * 111320 * cosLat;
      var fNorth = (fpPt.lat - walker.lat) * 111320;
      var sp = project3D(camP, fEast, fNorth, 0.04);
      if (!sp) continue;
      ctx.fillStyle = "rgba(235, 182, 91, " + ((1 - age) * 0.42).toFixed(3) + ")";
      ctx.beginPath();
      ctx.arc(sp.sx, sp.sy, clamp(2.2 * sp.scale * 0.18, 1.3, 3.5), 0, Math.PI * 2);
      ctx.fill();
    }

    // C. Indoor scout tap-destination pulse
    if (walker.targetLat !== null && walker.targetLon !== null && !state.gpsLive) {
      var tEast = (walker.targetLon - walker.lon) * 111320 * cosLat;
      var tNorth = (walker.targetLat - walker.lat) * 111320;
      ctx.strokeStyle = "rgba(100, 203, 176, 0.72)";
      ctx.lineWidth = 1.3;
      drawGroundCircle3D(ctx, camP, tEast, tNorth, 2.0 + ((tSec * 3.2) % 2.4), 24);
    }

    // D. Live 3-Step Drop Studio Preview (Step 1: gentle spot halo; Steps 2-3: live warmth & space rings!)
    if (state.plantPreview) {
      var pp = state.plantPreview;
      ctx.save();
      if (!pp.showRings) {
        // Step 1: only a breathing ground spot target (no premature outer/inner reach rings!)
        var spotR = 4.2 + Math.sin(tSec * 3.0) * 0.9;
        ctx.strokeStyle = "rgba(100, 203, 176, 0.78)";
        ctx.lineWidth = 1.7;
        drawGroundCircle3D(ctx, camP, 0, 0, spotR, 36);
      } else {
        var warmN = clamp((typeof pp.warmth === "number" ? pp.warmth : 72) / 100, 0, 1);
        var spaceN = clamp((typeof pp.space === "number" ? pp.space : 48) / 100, 0, 1);
        var rC = Math.round(lerp(100, 245, warmN));
        var gC = Math.round(lerp(203, 186, warmN));
        var bC = Math.round(lerp(176, 88, warmN));
        if (pp.kind === "easter-egg") { rC = 232; gC = 132; bC = 92; }
        else if (pp.kind === "show") { rC = 112; gC = 224; bC = 194; }

        // Outer fade-in reach ring
        ctx.strokeStyle = "rgba(" + rC + "," + gC + "," + bC + ", 0.90)";
        ctx.lineWidth = 1.9;
        ctx.setLineDash([5, 5]);
        drawGroundCircle3D(ctx, camP, 0, 0, pp.outerM, 56);
        ctx.setLineDash([]);

        // Space & Grain responsive concentric aura ring
        var spaceRingM = pp.innerM + (pp.outerM - pp.innerM) * (0.18 + spaceN * 0.64);
        ctx.strokeStyle = "rgba(" + rC + "," + gC + "," + bC + ", " + (0.24 + spaceN * 0.42).toFixed(3) + ")";
        ctx.lineWidth = 1.2 + spaceN * 1.4;
        drawGroundCircle3D(ctx, camP, 0, 0, spaceRingM, 48);

        // Inner full-mix core ring
        ctx.strokeStyle = "rgba(100, 203, 176, 0.96)";
        ctx.lineWidth = 2.0;
        drawGroundCircle3D(ctx, camP, 0, 0, pp.innerM, 44);

        // Expanding live-audition pulse wave while listening
        if (pp.playing) {
          var pulseFrac = (tSec * 0.55) % 1;
          var pulseR = lerp(pp.innerM, pp.outerM, pulseFrac);
          ctx.strokeStyle = "rgba(255, 244, 212, " + ((1 - pulseFrac) * 0.68).toFixed(3) + ")";
          ctx.lineWidth = 1.5;
          drawGroundCircle3D(ctx, camP, 0, 0, pulseR, 44);
        }
      }
      ctx.restore();
    }

    // E. Live-Play Granular Synth Ripples & Welcome Threshold Wave on 3D Ground
    if (state.liveRipples.length || state.welcomeBloom > 0.05) {
      ctx.save();
      if (state.welcomeBloom > 0.05) {
        var wR = lerp(4, 52, 1 - state.welcomeBloom);
        ctx.strokeStyle = "rgba(" + state.welcomeHue[0] + "," + state.welcomeHue[1] + "," + state.welcomeHue[2] + "," + (state.welcomeBloom * 0.65).toFixed(3) + ")";
        ctx.lineWidth = 1.8;
        drawGroundCircle3D(ctx, camP, 0, 0, wR, 52);
      }
      for (var ri = 0; ri < state.liveRipples.length; ri++) {
        var rp = state.liveRipples[ri];
        var rAge = clamp(rp.age, 0, 1);
        var rM = lerp(3.5, 48, 1 - Math.pow(1 - rAge, 3));
        var rAlpha = (1 - rAge) * 0.65;
        ctx.strokeStyle = "rgba(" + rp.hue[0] + "," + rp.hue[1] + "," + rp.hue[2] + "," + rAlpha.toFixed(3) + ")";
        ctx.lineWidth = 1.6 - rAge * 0.8;
        drawGroundCircle3D(ctx, camP, 0, 0, rM, 48);
      }
      ctx.restore();
    }

    // F. Lights orbiting tape loop locations on the ground
    if (state.projectedGhostLoops.length) {
      ctx.save();
      for (var gi = 0; gi < state.projectedGhostLoops.length; gi++) {
        var glp = state.projectedGhostLoops[gi];
        var gp = project3D(camP, glp.eastM, glp.northM, 2.2);
        if (!gp || gp.sx < -60 || gp.sx > vw + 60) continue;
        var pulse = glp.pulse || 0;
        ctx.strokeStyle = "rgba(100, 203, 176, " + (0.24 + pulse * 0.45).toFixed(3) + ")";
        ctx.lineWidth = 1;
        drawGroundCircle3D(ctx, camP, glp.eastM, glp.northM, 6 + pulse * 3, 24);

        for (var orb = 0; orb < 4; orb++) {
          var oa = tSec * 1.8 + (orb / 4) * Math.PI * 2 + gi;
          var ox = gp.sx + Math.cos(oa) * (8 + pulse * 4);
          var oy = gp.sy + Math.sin(oa * 1.3) * 5;
          ctx.fillStyle = orb % 2 === 0 ? "rgba(255, 244, 210, 0.9)" : "rgba(100, 203, 176, 0.88)";
          ctx.beginPath();
          ctx.arc(ox, oy, 1.8 + pulse * 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
        state.loopHitBoxes.push({
          loop: glp.ref || glp,
          sx: gp.sx,
          sy: gp.sy,
          r: 24
        });
      }
      ctx.restore();
    }

    // G. Etched Cymatic Listener Presence Transducer at Your Exact GPS Standing Point
    drawListenerTransducer(ctx, camP, tSec, isZine, hasInReach, perfectGlow);

    // G2. Co-Present Friends Standing Beside You (5-10 ft) with Artsy Paired Harmonic Resonance & Arrival Flash!
    if (coFriends && coFriends.length) {
      drawCoPresentFriends3D(ctx, camP, tSec, vw, vh, isZine, coFriends, occupiedRects);
    }

    // H. Sort & Render 3D Spatial Sound Stems & dB Rings Back-to-Front, then Collision-Free Labels
    var drawList = [];
    for (var i = 0; i < dropMetrics.length; i++) {
      var dm = dropMetrics[i];
      var baseP = project3D(camP, dm.eastM, dm.northM, 0);
      if (!baseP || baseP.sx < -120 || baseP.sx > vw + 120 || baseP.sy < -80 || baseP.sy > vh + 120) continue;
      drawList.push({ metric: dm, baseP: baseP, zCam: baseP.zCam, labelSpec: null });
    }
    drawList.sort(function (a, b) { return b.zCam - a.zCam; });

    for (var k = 0; k < drawList.length; k++) {
      drawList[k].labelSpec = draw3DSoundNode(ctx, camP, drawList[k].metric, drawList[k].baseP, tSec, isZine, occupiedRects);
    }

    // Draw label pills front-to-back (closest stems claim priority) with vertical anti-collision
    if (camP.distM < 365 && !anySheetOpen) {
      for (var lk = drawList.length - 1; lk >= 0; lk--) {
        var spec = drawList[lk].labelSpec;
        if (spec) {
          drawGroundNodeLabelPill(ctx, spec, occupiedRects);
        }
      }
    }

    // H2. Independent Artsy Buildings, Downtown Businesses & Park Names Layer (collision-free!)
    if (mapLabels && mapLabels.getShowPlaces()) {
      mapLabels.renderPlaces3D(ctx, camP, project3D, walker.lat, walker.lon, vw, vh, tSec, isZine, isRadar, occupiedRects);
    }

    // I. Regional Archive Perimeter Compass (zoomed-out Overview > 205m: places & bearings only, zero counts)
    state.archiveHitBoxes = [];
    if (camP.distM > 205 && !anySheetOpen) {
      drawRegionalArchiveCompass(ctx, camP, vw, vh, isZine, occupiedRects);
    }

    ctx.restore();
  }

  function drawRegionalArchiveCompass(ctx, camP, vw, vh, isZine, occupiedRects) {
    var alpha = clamp((camP.distM - 205) / 48, 0, 1);
    if (alpha <= 0.02) return;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Outer archive horizon ring around the active park
    ctx.strokeStyle = isZine ? "rgba(35, 107, 89, 0.34)" : "rgba(235, 182, 91, 0.28)";
    ctx.lineWidth = 1.1;
    ctx.setLineDash([4, 7]);
    drawGroundCircle3D(ctx, camP, 0, 0, 118, 64);
    ctx.setLineDash([]);

    var cx = vw * 0.5;
    var cy = clamp(vh * 0.47, 165, vh - 205);
    var rx = Math.max(112, Math.min(vw * 0.44, 340));
    var ry = Math.max(112, Math.min(vh * 0.30, 235));

    // Top archive crest pill
    ctx.font = "500 8.8px 'DM Mono', monospace";
    ctx.textAlign = "center";
    var crest = "REGIONAL ARCHIVE · SISTER CLOUDS";
    var cw = ctx.measureText(crest).width + 16;
    var crestY = 123;
    ctx.fillStyle = isZine ? "rgba(244, 238, 224, 0.90)" : "rgba(7, 12, 16, 0.86)";
    ctx.strokeStyle = isZine ? "rgba(35, 107, 89, 0.55)" : "rgba(235, 182, 91, 0.45)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(cx - cw * 0.5, crestY - 10, cw, 16, 8);
    else ctx.rect(cx - cw * 0.5, crestY - 10, cw, 16);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isZine ? "#192227" : "#ebb65b";
    ctx.fillText(crest, cx, crestY + 1);
    occupiedRects.push({ x0: cx - cw * 0.5 - 4, x1: cx + cw * 0.5 + 4, y0: crestY - 12, y1: crestY + 9 });

    var archiveIdx = 0;
    for (var i = 0; i < regions.length; i++) {
      var r = regions[i];
      if (r.id === state.region.id || r.id === "my-gps") continue;
      var distM = distanceMeters(walker.lat, walker.lon, r.originLat, r.originLon);
      var bRad = bearingRad(walker.lat, walker.lon, r.originLat, r.originLon);
      var rel = wrapAngle(bRad - camP.yaw);
      var dir = cardinalFromRad(bRad);
      var miles = distM / 1609.344;
      var distLabel = miles >= 0.4 ? (miles.toFixed(1) + " MI " + dir) : (Math.round(distM * 3.28084) + " FT " + dir);
      var tag = "\u2197 " + (r.shortName || r.name).toUpperCase() + " · " + distLabel;

      ctx.font = "500 9px 'DM Mono', monospace";
      var tw = ctx.measureText(tag).width + 14;
      var minX = tw * 0.5 + 16;
      var maxX = Math.max(minX, vw - tw * 0.5 - 16);
      var minY = 147;
      var maxY = Math.max(minY + 20, vh - 218);

      var baseX = clamp(cx + Math.sin(rel) * rx, minX, maxX);
      var baseY = clamp(cy - Math.cos(rel) * ry, minY, maxY);
      var px = baseX;
      var py = baseY;
      var sideSign = (archiveIdx % 2 === 0 ? -1 : 1);
      archiveIdx++;

      var candidates = [
        [baseX, baseY],
        [clamp(baseX + sideSign * 36, minX, maxX), baseY],
        [baseX, clamp(baseY + (baseY >= cy ? 21 : -21), minY, maxY)],
        [clamp(baseX + sideSign * 44, minX, maxX), clamp(baseY - 21, minY, maxY)],
        [clamp(baseX - sideSign * 44, minX, maxX), clamp(baseY + 21, minY, maxY)],
        [sideSign < 0 ? minX : maxX, minY + (archiveIdx - 1) * 21],
        [sideSign < 0 ? minX : maxX, maxY - (archiveIdx - 1) * 21]
      ];

      var box = { x0: px - tw * 0.5 - 4, x1: px + tw * 0.5 + 4, y0: py - 12, y1: py + 9 };
      for (var cIdx = 0; cIdx < candidates.length; cIdx++) {
        px = candidates[cIdx][0];
        py = clamp(candidates[cIdx][1], minY, maxY);
        box.x0 = px - tw * 0.5 - 4;
        box.x1 = px + tw * 0.5 + 4;
        box.y0 = py - 12;
        box.y1 = py + 9;
        var overlap = false;
        for (var k = 0; k < occupiedRects.length; k++) {
          if (rectsOverlap(box, occupiedRects[k])) { overlap = true; break; }
        }
        if (!overlap) break;
      }
      occupiedRects.push(box);

      ctx.fillStyle = isZine ? "rgba(244, 238, 224, 0.92)" : "rgba(8, 16, 20, 0.90)";
      ctx.strokeStyle = isZine ? "rgba(179, 71, 34, 0.65)" : "rgba(100, 203, 176, 0.68)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(px - tw * 0.5, py - 10, tw, 17, 8.5);
      else ctx.rect(px - tw * 0.5, py - 10, tw, 17);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isZine ? "#1b282e" : "#9af0d9";
      ctx.fillText(tag, px, py + 1.5);

      state.archiveHitBoxes.push({
        region: r,
        x0: px - tw * 0.5 - 4,
        x1: px + tw * 0.5 + 4,
        y0: py - 14,
        y1: py + 12
      });
    }

    ctx.restore();
  }

  function drawListenerTransducer(ctx, camP, tSec, isZine, hasInReach, perfectGlow) {
    var center = project3D(camP, 0, 0, 0.05);
    if (!center) return;

    var heading = fpInstrument ? fpInstrument.getHeading() : viewCam.yaw;
    var fovHalf = (32 * Math.PI) / 180;

    ctx.save();

    var reachR = LISTENING_REACH_M + Math.sin(tSec * 2.0) * 0.7;
    ctx.strokeStyle = hasInReach
      ? "rgba(235, 182, 91, 0.58)"
      : isZine
        ? "rgba(35, 107, 89, 0.42)"
        : "rgba(100, 203, 176, 0.40)";
    ctx.lineWidth = 1.35;
    drawGroundCircle3D(ctx, camP, 0, 0, reachR, 56);

    ctx.fillStyle = isZine ? "rgba(179, 71, 34, 0.12)" : "rgba(235, 182, 91, 0.13)";
    drawGroundArc3D(ctx, camP, 24, heading - fovHalf, heading + fovHalf, 20);

    ctx.strokeStyle = isZine ? "rgba(25, 34, 39, 0.48)" : "rgba(235, 182, 91, 0.62)";
    ctx.lineWidth = 1.15;
    drawGroundCircle3D(ctx, camP, 0, 0, 8.5, 40);

    for (var d = 0; d < 12; d++) {
      var ang = (d / 12) * Math.PI * 2;
      var innerTick = d % 3 === 0 ? 6.6 : 7.4;
      var pA = project3D(camP, Math.sin(ang) * innerTick, Math.cos(ang) * innerTick, 0.05);
      var pB = project3D(camP, Math.sin(ang) * 8.5, Math.cos(ang) * 8.5, 0.05);
      if (pA && pB) {
        ctx.strokeStyle = d === 0
          ? "#64cbb0"
          : isZine
            ? "rgba(25, 34, 39, 0.42)"
            : "rgba(239, 233, 220, 0.36)";
        ctx.lineWidth = d % 3 === 0 ? 1.4 : 0.9;
        ctx.beginPath();
        ctx.moveTo(pA.sx, pA.sy);
        ctx.lineTo(pB.sx, pB.sy);
        ctx.stroke();
      }
    }

    var tip = project3D(camP, Math.sin(heading) * 12.5, Math.cos(heading) * 12.5, 0.1);
    if (tip) {
      ctx.strokeStyle = "#ebb65b";
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(center.sx, center.sy);
      ctx.lineTo(tip.sx, tip.sy);
      ctx.stroke();
    }

    if (perfectGlow > 0.12) {
      ctx.strokeStyle = "rgba(100, 203, 176, " + (perfectGlow * 0.72).toFixed(3) + ")";
      ctx.lineWidth = 1.5;
      drawGroundCircle3D(ctx, camP, 0, 0, 4.8 + Math.sin(tSec * 3.2) * 0.8, 32);
    }

    var glowR = 16 + state.playEnergy * 12 + state.welcomeBloom * 10;
    var g = ctx.createRadialGradient(center.sx, center.sy, 1, center.sx, center.sy, glowR);
    g.addColorStop(0, "rgba(255, 246, 218, 0.95)");
    g.addColorStop(0.42, "rgba(235, 182, 91, 0.48)");
    g.addColorStop(1, "rgba(235, 182, 91, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(center.sx, center.sy, glowR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#081116";
    ctx.strokeStyle = "#ebb65b";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(center.sx, center.sy, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  function rectsOverlap(a, b) {
    return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
  }

  function drawGroundNodeLabelPill(ctx, spec, occupiedRects) {
    ctx.save();
    ctx.font = (spec.inReach ? "500 12px" : "400 11px") + " 'Fraunces', Georgia, serif";
    ctx.textAlign = "center";
    var text = spec.tag;
    var tw = ctx.measureText(text).width + 13;
    var lx = clamp(spec.sx, tw * 0.5 + 16, state.vw - tw * 0.5 - 16);
    var minLabelY = state.welcomeVisible || isLayerOpen(friendArrivalAlert) ? 207 : 118;
    var ly = clamp(spec.idealY, minLabelY, state.vh - 164);

    var box = { x0: lx - tw * 0.5 - 3, x1: lx + tw * 0.5 + 3, y0: ly - 11, y1: ly + 8 };
    for (var attempt = 0; attempt < 5; attempt++) {
      var hit = false;
      for (var r = 0; r < occupiedRects.length; r++) {
        if (rectsOverlap(box, occupiedRects[r])) {
          hit = true;
          break;
        }
      }
      if (!hit) break;
      if (ly - 21 < minLabelY || attempt === 4) {
        ctx.restore();
        return;
      }
      ly -= 21;
      box.y0 = ly - 11;
      box.y1 = ly + 8;
    }
    occupiedRects.push(box);

    ctx.fillStyle = spec.inReach ? "#22142dea" : "#171426db";
    ctx.strokeStyle = spec.inReach ? "rgba(235, 182, 91, 0.75)" : "rgba(239, 233, 220, 0.22)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(lx - tw * 0.5, ly - 10, tw, 16, 8);
    else ctx.rect(lx - tw * 0.5, ly - 10, tw, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = spec.inReach ? "#f8e4b8" : "rgba(239, 233, 220, 0.86)";
    ctx.fillText(text, lx, ly + 1);
    ctx.restore();
  }

  function draw3DSoundNode(ctx, camP, dm, baseP, tSec, isZine, occupiedRects) {
    var d = dm.ref;
    var col = d.hue || [235, 182, 91];
    var rgb = isZine ? "35, 107, 89" : col[0] + ", " + col[1] + ", " + col[2];
    var inReach = !dm.veiled && dm.distM <= Math.max(LISTENING_REACH_M, (d.outerM || 46) * 0.88);
    var topMeters = dm.veiled ? 3.2 : (d.kind === "easter-egg" ? 5.2 : 8.2) + Math.sin(tSec * 1.8 + dm.eastM) * 0.55;
    var topP = project3D(camP, dm.eastM, dm.northM, topMeters) || { sx: baseP.sx, sy: baseP.sy - 26 };

    ctx.save();

    if (!dm.veiled) {
      ctx.strokeStyle = "rgba(" + rgb + ", " + (0.16 + dm.gain * 0.26 + (inReach ? 0.14 : 0)).toFixed(3) + ")";
      ctx.lineWidth = 1.05;
      ctx.setLineDash([3, 6]);
      drawGroundCircle3D(ctx, camP, dm.eastM, dm.northM, d.outerM, 44);

      ctx.setLineDash([]);
      ctx.strokeStyle = "rgba(" + rgb + ", " + (0.34 + dm.gain * 0.46).toFixed(3) + ")";
      ctx.lineWidth = inReach ? 1.6 : 1.15;
      drawGroundCircle3D(ctx, camP, dm.eastM, dm.northM, d.innerM, 32);
    } else {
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
    var rIcon = clamp(hPx * 0.39, 11, 17);

    if (!dm.veiled && sx >= 16 && sx <= state.vw - 16) {
      var beam = ctx.createLinearGradient(sx, sy, sx, ty - rIcon);
      beam.addColorStop(0, "rgba(" + rgb + ", " + (0.48 + dm.gain * 0.4).toFixed(3) + ")");
      beam.addColorStop(1, "rgba(" + rgb + ", 0)");
      ctx.strokeStyle = beam;
      ctx.lineWidth = clamp(rIcon * 0.42, 2, 6);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx, ty);
      ctx.stroke();
    }

    var crownY = ty;
    var labelSpec = null;
    var insideFrame = sx >= 16 && sx <= state.vw - 16 && crownY >= 78 && crownY <= state.vh - 140;

    if (dm.veiled && insideFrame) {
      ctx.fillStyle = "rgba(232, 126, 88, 0.26)";
      ctx.strokeStyle = "rgba(232, 126, 88, 0.65)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(sx, crownY, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = "500 9px 'DM Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(239, 233, 220, 0.65)";
      ctx.fillText("?", sx, crownY + 3);
      if (occupiedRects) {
        occupiedRects.push({ x0: sx - 10, x1: sx + 10, y0: crownY - 10, y1: crownY + 10 });
      }
    } else if (!dm.veiled && insideFrame) {
      if (inReach) {
        var halo = ctx.createRadialGradient(sx, crownY, 2, sx, crownY, rIcon * 2.2);
        halo.addColorStop(0, "rgba(255, 246, 218, 0.62)");
        halo.addColorStop(0.45, "rgba(" + rgb + ", 0.32)");
        halo.addColorStop(1, "rgba(" + rgb + ", 0)");
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(sx, crownY, rIcon * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.shadowColor = "#1c0d28";
      ctx.shadowBlur = 5;
      ctx.shadowOffsetY = 2;
      if (!paintCutout(ctx, soundArt(d), sx, crownY, rIcon * 2.25)) {
        ctx.beginPath();
        ctx.arc(sx, crownY, rIcon * 0.72, 0, Math.PI * 2);
        ctx.fillStyle = "rgb(" + rgb + ")";
        ctx.fill();
      }
      ctx.restore();
      if (d.heard || d.liveTapeUnlocked) {
        ctx.fillStyle = "#ffe6ab";
        ctx.font = "14px serif";
        ctx.textAlign = "center";
        ctx.fillText("\u2726", sx + rIcon, crownY - rIcon * .54);
      }

      if (occupiedRects) {
        occupiedRects.push({
          x0: sx - rIcon * 1.25,
          x1: sx + rIcon * 1.25,
          y0: crownY - rIcon * 1.25,
          y1: crownY + rIcon * 1.25
        });
      }

      var ft = Math.round(dm.distM * 3.28084);
      labelSpec = {
        sx: sx,
        idealY: crownY - rIcon * 1.35 - 11,
        inReach: inReach,
        tag: inReach ? "\u2726 " + d.label : d.label + " · " + ft + "FT"
      };
    }

    if (insideFrame) {
      var pad = Math.max(24, rIcon * 1.7);
      state.projectedHitBoxes.push({
        drop: d,
        x0: sx - pad,
        x1: sx + pad,
        y0: crownY - pad - 16,
        y1: sy + 14
      });
    }

    ctx.restore();
    return labelSpec;
  }

  window.requestAnimationFrame(frame);
})();
