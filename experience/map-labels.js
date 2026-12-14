/* ==========================================================================
   The Secret Cloud - Artsy Map Identifiers (Places/Buildings/Parks + Roads)
   (experience/map-labels.js)
   Two fully independent toggles:
     1. showPlaces -> Downtown buildings, businesses, landmarks & park names
     2. showRoads  -> Road names & street names (rotated along 3D road angle)
   Data combines instant 0ms curated Oklahoma park/downtown coordinates with
   cached live OpenStreetMap Overpass queries around any GPS point on Earth.
   ========================================================================== */
(function () {
  "use strict";

  var PLACES_PREF_KEY = "sc_label_places_v1";
  var ROADS_PREF_KEY = "sc_label_roads_v1";
  var OVERPASS_URL = "https://overpass-api.de/api/interpreter";

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function distanceMeters(lat1, lon1, lat2, lon2) {
    var R = 6371000;
    var p1 = (lat1 * Math.PI) / 180;
    var p2 = (lat2 * Math.PI) / 180;
    var dp = ((lat2 - lat1) * Math.PI) / 180;
    var dl = ((lon2 - lon1) * Math.PI) / 180;
    var a = Math.sin(dp * 0.5) * Math.sin(dp * 0.5) +
            Math.cos(p1) * Math.cos(p2) * Math.sin(dl * 0.5) * Math.sin(dl * 0.5);
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function rectsOverlap(a, b) {
    return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
  }

  // Curated authentic Oklahoma landmarks, parks, downtown buildings & street polylines
  // Ensures instant 0ms indie-atlas rendering at featured parks even offline
  var CURATED_PLACES = [
    // Guthrie · Mineral Wells Park & Downtown Edge (35.86898, -97.42686)
    { id: "p-mw-park", name: "Mineral Wells Park", sub: "PARK GROVE", kind: "park", lat: 35.86915, lon: -97.42692 },
    { id: "p-cw-creek", name: "Cottonwood Creek", sub: "PARK TRAIL", kind: "park", lat: 35.86852, lon: -97.42758 },
    { id: "p-mw-pav", name: "Mineral Wells Pavilion", sub: "LANDMARK", kind: "landmark", lat: 35.86934, lon: -97.42652 },
    { id: "p-stone-br", name: "Stone Creek Footbridge", sub: "ARCHWAY", kind: "landmark", lat: 35.86862, lon: -97.42718 },
    { id: "p-bandstand", name: "Old Spring Bandstand", sub: "STAGE", kind: "venue", lat: 35.86958, lon: -97.42736 },
    { id: "p-hoboken", name: "Hoboken Coffee Roasters", sub: "DOWNTOWN CAFE", kind: "cafe", lat: 35.87055, lon: -97.42585 },
    { id: "p-pollard", name: "Pollard Theatre", sub: "DOWNTOWN VENUE", kind: "venue", lat: 35.87092, lon: -97.42622 },
    { id: "p-apothecary", name: "Division St. Apothecary", sub: "SHOP", kind: "shop", lat: 35.87022, lon: -97.42542 },
    { id: "p-depot", name: "Guthrie Depot & Vinyl", sub: "BUILDING", kind: "building", lat: 35.86986, lon: -97.42815 },
    { id: "p-museum", name: "Territorial Glassworks", sub: "GALLERY", kind: "landmark", lat: 35.86812, lon: -97.42572 },

    // Riverbend · OKC River (35.4588, -97.5295)
    { id: "p-rb-park", name: "Riverbend Fog Woods", sub: "RIVER PARK", kind: "park", lat: 35.45892, lon: -97.52945 },
    { id: "p-rb-boat", name: "Boathouse Pavilion", sub: "LANDMARK", kind: "landmark", lat: 35.45945, lon: -97.52882 },
    { id: "p-rb-roast", name: "Riverfront Roastery", sub: "CAFE", kind: "cafe", lat: 35.45828, lon: -97.53028 },
    { id: "p-rb-hall", name: "Exchange Landing Studio", sub: "BUILDING", kind: "building", lat: 35.45968, lon: -97.53015 },
    { id: "p-rb-lawn", name: "Regatta Meadow", sub: "PARK", kind: "park", lat: 35.45812, lon: -97.52865 },

    // Redbud Overlook (35.7342, -97.4812)
    { id: "p-ro-park", name: "Redbud Trailhead", sub: "PARK RESERVE", kind: "park", lat: 35.73432, lon: -97.48115 },
    { id: "p-ro-shelt", name: "Timber Field Shelter", sub: "BUILDING", kind: "landmark", lat: 35.73468, lon: -97.48065 },
    { id: "p-ro-deck", name: "Cedar Overlook Deck", sub: "VIEWPOINT", kind: "landmark", lat: 35.73378, lon: -97.48172 }
  ];

  var CURATED_ROADS = [
    // Guthrie · Mineral Wells Park & Historic Downtown
    {
      id: "r-mw-div",
      name: "S Division St",
      points: [
        { lat: 35.86735, lon: -97.42555 },
        { lat: 35.86910, lon: -97.42552 },
        { lat: 35.87120, lon: -97.42548 }
      ]
    },
    {
      id: "r-mw-parkrd",
      name: "Mineral Wells Rd",
      points: [
        { lat: 35.86962, lon: -97.42855 },
        { lat: 35.86948, lon: -97.42695 },
        { lat: 35.86938, lon: -97.42552 }
      ]
    },
    {
      id: "r-mw-creek",
      name: "Cottonwood Trail",
      points: [
        { lat: 35.86805, lon: -97.42805 },
        { lat: 35.86862, lon: -97.42718 },
        { lat: 35.86918, lon: -97.42622 }
      ]
    },
    {
      id: "r-mw-2nd",
      name: "S 2nd St",
      points: [
        { lat: 35.86785, lon: -97.42792 },
        { lat: 35.86945, lon: -97.42790 },
        { lat: 35.87110, lon: -97.42786 }
      ]
    },
    {
      id: "r-mw-okla",
      name: "W Oklahoma Ave",
      points: [
        { lat: 35.87058, lon: -97.42860 },
        { lat: 35.87058, lon: -97.42685 },
        { lat: 35.87058, lon: -97.42490 }
      ]
    },
    {
      id: "r-mw-vilas",
      name: "W Vilas Ave",
      points: [
        { lat: 35.86820, lon: -97.42840 },
        { lat: 35.86820, lon: -97.42670 },
        { lat: 35.86820, lon: -97.42510 }
      ]
    },

    // Riverbend · OKC River
    {
      id: "r-rb-dr",
      name: "Riversport Dr",
      points: [
        { lat: 35.45935, lon: -97.53130 },
        { lat: 35.45928, lon: -97.52950 },
        { lat: 35.45920, lon: -97.52760 }
      ]
    },
    {
      id: "r-rb-trail",
      name: "Oklahoma River Path",
      points: [
        { lat: 35.45835, lon: -97.53120 },
        { lat: 35.45848, lon: -97.52940 },
        { lat: 35.45858, lon: -97.52770 }
      ]
    },
    {
      id: "r-rb-rob",
      name: "S Robinson Ave",
      points: [
        { lat: 35.45740, lon: -97.52845 },
        { lat: 35.45895, lon: -97.52842 },
        { lat: 35.46040, lon: -97.52840 }
      ]
    },

    // Redbud Overlook
    {
      id: "r-ro-rd",
      name: "Redbud Trailhead Rd",
      points: [
        { lat: 35.73495, lon: -97.48280 },
        { lat: 35.73448, lon: -97.48120 },
        { lat: 35.73395, lon: -97.47960 }
      ]
    },
    {
      id: "r-ro-ln",
      name: "Cedar Ridge Ln",
      points: [
        { lat: 35.73320, lon: -97.48190 },
        { lat: 35.73420, lon: -97.48145 },
        { lat: 35.73530, lon: -97.48110 }
      ]
    }
  ];

  function readBoolPref(key, fallback) {
    try {
      var v = localStorage.getItem(key);
      if (v === "1") return true;
      if (v === "0") return false;
    } catch (_) {}
    return Boolean(fallback);
  }

  function writeBoolPref(key, val) {
    try {
      localStorage.setItem(key, val ? "1" : "0");
    } catch (_) {}
  }

  function classifyOsmPlace(tags) {
    if (!tags) return null;
    if (tags.leisure === "park" || tags.leisure === "garden" || tags.leisure === "nature_reserve" || tags.boundary === "national_park") {
      return { kind: "park", sub: "PARK" };
    }
    if (tags.amenity === "cafe" || tags.amenity === "coffee_shop") {
      return { kind: "cafe", sub: "CAFE" };
    }
    if (tags.amenity === "restaurant" || tags.amenity === "bar" || tags.amenity === "pub" || tags.amenity === "brewery") {
      return { kind: "cafe", sub: String(tags.amenity).toUpperCase() };
    }
    if (tags.amenity === "theatre" || tags.amenity === "music_venue" || tags.amenity === "arts_centre" || tags.tourism === "museum" || tags.tourism === "gallery") {
      return { kind: "venue", sub: "CULTURE" };
    }
    if (tags.shop) {
      return { kind: "shop", sub: "SHOP" };
    }
    if (tags.historic || tags.tourism === "attraction" || tags.tourism === "hotel") {
      return { kind: "landmark", sub: "LANDMARK" };
    }
    if (tags.building && tags.building !== "no") {
      return { kind: "building", sub: "PLACE" };
    }
    if (tags.amenity) {
      return { kind: "building", sub: "PLACE" };
    }
    return null;
  }

  window.createSecretCloudMapLabels = function (useParkAtlas) {
    var showPlaces = readBoolPref(PLACES_PREF_KEY, false);
    var showRoads = readBoolPref(ROADS_PREF_KEY, false);

    var livePlaces = [];
    var liveRoads = [];
    var lastFetchLat = null;
    var lastFetchLon = null;
    var lastFetchAt = 0;
    var fetchInFlight = false;
    var unavailable = false;

    function maybeFetchOsmAround(lat, lon) {
      if (!showPlaces && !showRoads) return;
      // The featured park previews already ship with their own street and place plates.
      if (unavailable || (useParkAtlas && useParkAtlas())) return;
      if (typeof window.fetch !== "function") return;
      var now = Date.now();
      if (fetchInFlight) return;
      if (lastFetchLat !== null && distanceMeters(lat, lon, lastFetchLat, lastFetchLon) < 220 && now - lastFetchAt < 180000) {
        return;
      }
      if (now - lastFetchAt < 14000) return;

      lastFetchLat = lat;
      lastFetchLon = lon;
      lastFetchAt = now;
      fetchInFlight = true;

      var q =
        "[out:json][timeout:8];(" +
        'node(around:440,' + lat.toFixed(5) + "," + lon.toFixed(5) + ')["name"]["shop"];' +
        'node(around:440,' + lat.toFixed(5) + "," + lon.toFixed(5) + ')["name"]["amenity"];' +
        'way(around:440,' + lat.toFixed(5) + "," + lon.toFixed(5) + ')["name"]["building"];' +
        'way(around:480,' + lat.toFixed(5) + "," + lon.toFixed(5) + ')["name"]["leisure"~"park|garden|nature_reserve"];' +
        'way(around:440,' + lat.toFixed(5) + "," + lon.toFixed(5) + ')["name"]["highway"~"residential|secondary|tertiary|primary|unclassified|pedestrian|footway|path|service"];' +
        ");out geom 90;";

      window.fetch(OVERPASS_URL, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: "data=" + encodeURIComponent(q)
      })
        .then(function (r) {
          if (r.status === 403 || r.status === 429) unavailable = true;
          return r.ok ? r.json() : null;
        })
        .then(function (data) {
          fetchInFlight = false;
          if (data && data.error) unavailable = true;
          if (!data || !Array.isArray(data.elements)) return;
          var nextPlaces = [];
          var nextRoads = [];
          var seenPlaceNames = new Set();
          var seenRoadNames = new Set();

          for (var i = 0; i < data.elements.length; i++) {
            var el = data.elements[i];
            var tags = el.tags || {};
            var nm = String(tags.name || "").trim();
            if (!nm) continue;

            if (el.type === "way" && tags.highway && Array.isArray(el.geometry) && el.geometry.length >= 2) {
              var rKey = nm.toLowerCase();
              if (seenRoadNames.has(rKey)) continue;
              seenRoadNames.add(rKey);
              var pts = el.geometry.map(function (g) { return { lat: g.lat, lon: g.lon }; });
              nextRoads.push({ id: "osm_r_" + el.id, name: nm, points: pts });
              continue;
            }

            var cls = classifyOsmPlace(tags);
            if (!cls) continue;
            var pKey = nm.toLowerCase();
            if (seenPlaceNames.has(pKey)) continue;
            var pLat = typeof el.lat === "number" ? el.lat : (el.center ? el.center.lat : null);
            var pLon = typeof el.lon === "number" ? el.lon : (el.center ? el.center.lon : null);
            if (pLat === null && el.geometry && el.geometry.length) {
              // Geometry supplies street paths as well as the outlines of parks and buildings.
              var latSum = 0, lonSum = 0;
              el.geometry.forEach(function (pt) {
                latSum += pt.lat;
                lonSum += pt.lon;
              });
              pLat = latSum / el.geometry.length;
              pLon = lonSum / el.geometry.length;
            }
            if (pLat === null || pLon === null) continue;
            seenPlaceNames.add(pKey);
            nextPlaces.push({
              id: "osm_p_" + el.id,
              name: nm.slice(0, 28),
              sub: cls.sub,
              kind: cls.kind,
              lat: pLat,
              lon: pLon
            });
          }

          if (nextPlaces.length) livePlaces = nextPlaces;
          if (nextRoads.length) liveRoads = nextRoads;
        })
        .catch(function () {
          fetchInFlight = false;
        });
    }

    function getActiveRoadsNear(lat, lon) {
      var merged = [];
      var seen = new Set();
      var addIfNear = function (r) {
        if (!r || !r.points || r.points.length < 2) return;
        var mid = r.points[Math.floor(r.points.length * 0.5)];
        if (distanceMeters(lat, lon, mid.lat, mid.lon) > 540) return;
        var key = r.name.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        merged.push(r);
      };
      liveRoads.forEach(addIfNear);
      CURATED_ROADS.forEach(addIfNear);
      return merged;
    }

    function getActivePlacesNear(lat, lon) {
      var merged = [];
      var seen = new Set();
      var addIfNear = function (p) {
        if (!p) return;
        if (distanceMeters(lat, lon, p.lat, p.lon) > 480) return;
        var key = p.name.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        merged.push(p);
      };
      livePlaces.forEach(addIfNear);
      CURATED_PLACES.forEach(addIfNear);
      return merged;
    }

    function renderRoads3D(ctx, camP, project3D, walkerLat, walkerLon, vw, vh, isZine, isRadar, occupiedRects) {
      if (!showRoads) return;
      maybeFetchOsmAround(walkerLat, walkerLon);
      var roads = getActiveRoadsNear(walkerLat, walkerLon);
      if (!roads.length) return;

      var cosLat = Math.cos((walkerLat * Math.PI) / 180);
      ctx.save();

      for (var i = 0; i < roads.length; i++) {
        var r = roads[i];
        var screenPts = [];
        for (var j = 0; j < r.points.length; j++) {
          var pt = r.points[j];
          var eastM = (pt.lon - walkerLon) * 111320 * cosLat;
          var northM = (pt.lat - walkerLat) * 111320;
          var sp = project3D(camP, eastM, northM, 0.06);
          if (sp) screenPts.push(sp);
        }
        if (screenPts.length < 2) continue;

        // 1. Etched luminous cartographic road line
        ctx.strokeStyle = isZine
          ? "rgba(148, 72, 42, 0.34)"
          : isRadar
          ? "rgba(100, 203, 176, 0.32)"
          : "rgba(239, 233, 220, 0.28)";
        ctx.lineWidth = 1.65;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(screenPts[0].sx, screenPts[0].sy);
        for (var k = 1; k < screenPts.length; k++) {
          ctx.lineTo(screenPts[k].sx, screenPts[k].sy);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        // 2. Find best visible segment for upright rotated street typography
        var bestSeg = null;
        var bestLen = 28;
        for (var s = 0; s < screenPts.length - 1; s++) {
          var a = screenPts[s];
          var b = screenPts[s + 1];
          var mx = (a.sx + b.sx) * 0.5;
          var my = (a.sy + b.sy) * 0.5;
          if (mx < 36 || mx > vw - 36 || my < 84 || my > vh - 148) continue;
          var segLen = Math.hypot(b.sx - a.sx, b.sy - a.sy);
          if (segLen > bestLen) {
            bestLen = segLen;
            bestSeg = { a: a, b: b, mx: mx, my: my };
          }
        }
        if (!bestSeg) continue;

        var ang = Math.atan2(bestSeg.b.sy - bestSeg.a.sy, bestSeg.b.sx - bestSeg.a.sx);
        if (ang > Math.PI * 0.5 || ang < -Math.PI * 0.5) ang += Math.PI;

        var label = r.name.toUpperCase();
        ctx.font = "500 8.8px 'DM Mono', monospace";
        var tw = ctx.measureText(label).width + 14;
        var box = {
          x0: bestSeg.mx - tw * 0.45,
          x1: bestSeg.mx + tw * 0.45,
          y0: bestSeg.my - 10,
          y1: bestSeg.my + 10
        };
        var clash = false;
        for (var o = 0; o < occupiedRects.length; o++) {
          if (rectsOverlap(box, occupiedRects[o])) { clash = true; break; }
        }
        if (clash) continue;
        occupiedRects.push(box);

        ctx.save();
        ctx.translate(bestSeg.mx, bestSeg.my);
        ctx.rotate(ang);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        // Subtle pill ribbon aligned cleanly with street angle
        ctx.fillStyle = isZine
          ? "rgba(244, 238, 224, 0.84)"
          : "rgba(6, 12, 16, 0.78)";
        ctx.strokeStyle = isZine
          ? "rgba(148, 72, 42, 0.46)"
          : isRadar
          ? "rgba(100, 203, 176, 0.48)"
          : "rgba(235, 182, 91, 0.42)";
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(-tw * 0.5, -7.5, tw, 15, 7.5);
        else ctx.rect(-tw * 0.5, -7.5, tw, 15);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isZine ? "#2a201b" : isRadar ? "#a6f4df" : "#f2e5c6";
        ctx.fillText(label, 0, 0.5);
        ctx.restore();
      }

      ctx.restore();
    }

    function glyphForKind(kind) {
      if (kind === "park") return "\u2726";
      if (kind === "cafe") return "\u25C7";
      if (kind === "venue") return "\u266A";
      if (kind === "landmark") return "\u25C8";
      return "\u25AB";
    }

    function renderPlaces3D(ctx, camP, project3D, walkerLat, walkerLon, vw, vh, tSec, isZine, isRadar, occupiedRects) {
      if (!showPlaces) return;
      maybeFetchOsmAround(walkerLat, walkerLon);
      var places = getActivePlacesNear(walkerLat, walkerLon);
      if (!places.length) return;

      var cosLat = Math.cos((walkerLat * Math.PI) / 180);
      var items = [];
      for (var i = 0; i < places.length; i++) {
        var p = places[i];
        var eastM = (p.lon - walkerLon) * 111320 * cosLat;
        var northM = (p.lat - walkerLat) * 111320;
        var distM = Math.hypot(eastM, northM);
        var zM = p.kind === "park" ? 0.5 : 2.6;
        var sp = project3D(camP, eastM, northM, zM);
        if (!sp || sp.sx < 26 || sp.sx > vw - 26 || sp.sy < 74 || sp.sy > vh - 144) continue;
        items.push({ ref: p, sp: sp, distM: distM });
      }
      // Parks first, then closest buildings/businesses
      items.sort(function (a, b) {
        if ((a.ref.kind === "park") !== (b.ref.kind === "park")) return a.ref.kind === "park" ? -1 : 1;
        return a.distM - b.distM;
      });

      ctx.save();
      var renderedCount = 0;

      for (var idx = 0; idx < items.length && renderedCount < 11; idx++) {
        var it = items[idx];
        var p = it.ref;
        var sx = it.sp.sx;
        var sy = it.sp.sy;

        if (p.kind === "park") {
          // Poetic italic botanical atlas park title with clean vertical anti-collision nudging
          var parkTitle = "\u2726  " + p.name + "  \u2726";
          ctx.font = "italic 500 12.2px 'Fraunces', Georgia, serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          var pTw = ctx.measureText(parkTitle).width + 18;
          var px = clamp(sx, pTw * 0.5 + 14, vw - pTw * 0.5 - 14);
          var py = clamp(sy - 6, 86, vh - 154);

          var parkOffsets = [0, -24, 24, -46, 44];
          var placedPark = false;
          var pBox = null;
          for (var po = 0; po < parkOffsets.length; po++) {
            var tryY = clamp(py + parkOffsets[po], 86, vh - 154);
            var cand = { x0: px - pTw * 0.5 - 4, x1: px + pTw * 0.5 + 4, y0: tryY - 12, y1: tryY + 12 };
            var hitP = false;
            for (var r = 0; r < occupiedRects.length; r++) {
              if (rectsOverlap(cand, occupiedRects[r])) { hitP = true; break; }
            }
            if (!hitP) {
              py = tryY;
              pBox = cand;
              placedPark = true;
              break;
            }
          }
          if (!placedPark) continue;
          occupiedRects.push(pBox);
          renderedCount++;

          var halo = ctx.createRadialGradient(px, py, 2, px, py, pTw * 0.55);
          halo.addColorStop(0, isZine ? "rgba(244, 238, 224, 0.84)" : "rgba(5, 13, 16, 0.74)");
          halo.addColorStop(1, "rgba(5, 13, 16, 0)");
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.ellipse(px, py, pTw * 0.55, 14, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = isZine ? "#236b59" : "#9cf2da";
          ctx.fillText(parkTitle, px, py);
          continue;
        }

        // Architectural blueprint callout for downtown buildings, cafes, venues & businesses
        var glyph = glyphForKind(p.kind);
        var titleTxt = glyph + " " + p.name;
        ctx.font = "500 10.2px 'Newsreader', Georgia, serif";
        var wMain = ctx.measureText(titleTxt).width;
        var tagW = Math.max(54, wMain + 16);
        var stemH = 16;
        var lx = clamp(sx, tagW * 0.5 + 14, vw - tagW * 0.5 - 14);
        var baseLy = clamp(sy - stemH - 10, 84, vh - 156);

        var bOffsets = [0, -22, 26, -44];
        var placedB = false;
        var ly = baseLy;
        var bBox = null;
        for (var bo = 0; bo < bOffsets.length; bo++) {
          var tryBy = clamp(baseLy + bOffsets[bo], 82, vh - 156);
          var candB = { x0: lx - tagW * 0.5 - 3, x1: lx + tagW * 0.5 + 3, y0: tryBy - 11, y1: tryBy + 10 };
          var hitB = false;
          for (var o = 0; o < occupiedRects.length; o++) {
            if (rectsOverlap(candB, occupiedRects[o])) { hitB = true; break; }
          }
          if (!hitB) {
            ly = tryBy;
            bBox = candB;
            placedB = true;
            break;
          }
        }
        if (!placedB) continue;
        occupiedRects.push(bBox);
        renderedCount++;

        // Etched diamond rooftop anchor
        var accentRgb = isZine
          ? "179, 71, 34"
          : (p.kind === "cafe" || p.kind === "venue")
          ? "235, 182, 91"
          : "136, 218, 198";

        ctx.strokeStyle = "rgba(" + accentRgb + ", 0.55)";
        ctx.lineWidth = 0.95;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(lx, ly + 8);
        ctx.stroke();

        ctx.fillStyle = "rgba(" + accentRgb + ", 0.92)";
        ctx.beginPath();
        ctx.moveTo(sx, sy - 3.6);
        ctx.lineTo(sx + 3.6, sy);
        ctx.lineTo(sx, sy + 3.6);
        ctx.lineTo(sx - 3.6, sy);
        ctx.closePath();
        ctx.fill();

        // Editorial glass/parchment plaque
        ctx.fillStyle = isZine ? "rgba(245, 239, 226, 0.92)" : "rgba(7, 13, 18, 0.86)";
        ctx.strokeStyle = "rgba(" + accentRgb + ", 0.56)";
        ctx.lineWidth = 0.95;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(lx - tagW * 0.5, ly - 9, tagW, 18, 6);
        else ctx.rect(lx - tagW * 0.5, ly - 9, tagW, 18);
        ctx.fill();
        ctx.stroke();

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = isZine ? "#1c2428" : (isRadar ? "#dffaf2" : "#f5ebd5");
        ctx.fillText(titleTxt, lx, ly + 0.5);
      }

      ctx.restore();
    }

    return {
      getShowPlaces: function () { return showPlaces; },
      getShowRoads: function () { return showRoads; },
      setShowPlaces: function (on) {
        showPlaces = Boolean(on);
        writeBoolPref(PLACES_PREF_KEY, showPlaces);
        return showPlaces;
      },
      setShowRoads: function (on) {
        showRoads = Boolean(on);
        writeBoolPref(ROADS_PREF_KEY, showRoads);
        return showRoads;
      },
      renderRoads3D: renderRoads3D,
      renderPlaces3D: renderPlaces3D
    };
  };
})();
