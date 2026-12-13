/* ==========================================================================
   The Secret Cloud - Multiplayer Presence, Invites & Co-Presence Engine
   (experience/multiplayer.js)
   Features:
     - Passwordless Name / Email sign-in normalization (e.g. "Kellen", "Israel")
     - 3-Layer Realtime + Persistent Sync:
         1. Supabase Realtime Phoenix WebSocket (Presence + Broadcast) across
            any two phones anywhere on Earth (zero external CDN dependencies)
         2. Optional Supabase REST persistence (secret_cloud_invites /
            secret_cloud_presence) when migration 0003 is applied
         3. Same-device BroadcastChannel + localStorage + ?invite= deep link
     - 5-10 ft side landing placement, arrival flash & phase ("arriving" -> "landed")
   ========================================================================== */
(function () {
  "use strict";

  var SB_URL = "https://odcgntoecxmihaovxazf.supabase.co";
  var SB_WS_URL = "wss://odcgntoecxmihaovxazf.supabase.co/realtime/v1/websocket";
  var SB_KEY = "sb_publishable_TlFC5WKJwO1qEpljbe6fKg_SuDixWA-";

  var INVITES_STORAGE_KEY = "sc_mp_invites_v1";
  var FRIENDS_STORAGE_KEY = "sc_mp_friends_v1";
  var PRESENCE_STORAGE_KEY = "sc_mp_presence_v1";
  var CHANNEL_NAME = "secret-cloud-mp-v1";
  var REALTIME_TOPIC = "realtime:secret-cloud-field-v1";

  var STALE_ONLINE_MS = 45000;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function wrapAngle(a) {
    var x = ((a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    return x;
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

  function offsetLatLon(lat, lon, eastM, northM) {
    var dLat = northM / 111320;
    var dLon = eastM / (111320 * Math.cos((lat * Math.PI) / 180));
    return { lat: lat + dLat, lon: lon + dLon };
  }

  function capitalizeWord(str) {
    if (!str) return "";
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  function normalizeIdentity(rawInput) {
    var raw = String(rawInput || "").trim();
    if (!raw) {
      return { key: "traveler", name: "Traveler", email: "" };
    }
    var email = raw.indexOf("@") > 0 ? raw.toLowerCase() : "";
    var base = email ? raw.split("@")[0] : raw;
    var cleaned = base.replace(/[._-]+/g, " ").replace(/\s+/g, " ").trim();
    var lower = cleaned.toLowerCase();

    if (lower.indexOf("kellen") === 0 || lower.indexOf("ke11en") === 0) {
      return { key: "kellen", name: "Kellen", email: email };
    }
    if (lower.indexOf("israel") === 0) {
      return { key: "israel", name: "Israel", email: email };
    }

    var slug = lower.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32) || "traveler";
    var display = cleaned
      .split(" ")
      .slice(0, 2)
      .map(function (w) { return capitalizeWord(w); })
      .join(" ")
      .slice(0, 24) || "Traveler";

    return { key: slug, name: display, email: email };
  }

  function computeSideLandingCoord(hostLat, hostLon, hostHeading, seedVal) {
    // Place friend 6.0 to 9.2 feet (~1.85m - 2.80m) beside host, offset ~62 deg to their right-front
    var s = typeof seedVal === "number" ? seedVal : 0.48;
    var distM = 1.95 + (s % 1) * 0.85; // ~6.4 - 9.2 ft (strictly within 5-10 ft!)
    var baseHeading = typeof hostHeading === "number" && !isNaN(hostHeading) ? hostHeading : 0;
    var sideSign = (Math.floor(s * 10) % 2 === 0) ? 1 : -1;
    var worldAngle = wrapAngle(baseHeading + sideSign * 1.12); // ~64 deg to side so View turn is vivid!
    var eastM = Math.sin(worldAngle) * distM;
    var northM = Math.cos(worldAngle) * distM;
    var pos = offsetLatLon(hostLat, hostLon, eastM, northM);
    return { lat: pos.lat, lon: pos.lon, distM: distM, angle: worldAngle };
  }

  function encodeBase64Url(obj) {
    try {
      var json = JSON.stringify(obj);
      var bytes = new TextEncoder().encode(json);
      var bin = "";
      for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    } catch (_) {
      return "";
    }
  }

  function decodeBase64Url(str) {
    try {
      var b64 = String(str || "").replace(/-/g, "+").replace(/_/g, "/");
      while (b64.length % 4) b64 += "=";
      var bin = atob(b64);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch (_) {
      return null;
    }
  }

  window.normalizeSecretCloudIdentity = normalizeIdentity;

  window.createSecretCloudMultiplayer = function (opts) {
    var cfg = opts || {};
    var clientId = "sc_" + Math.random().toString(36).slice(2, 10) + "_" + Date.now().toString(36);
    var user = { key: "traveler", name: "Traveler", email: "" };
    var currentSpot = {
      lat: 35.86898,
      lon: -97.42686,
      heading: 0,
      regionId: "guthrie",
      regionName: "Mineral Wells"
    };

    var friendsDirectory = loadStoredFriends();
    var invites = loadStoredInvites();
    var peerPresence = new Map(); // userKey -> presence object
    var ws = null;
    var wsConnected = false;
    var wsJoined = false;
    var wsRefCounter = 1;
    var wsHeartbeatTimer = null;
    var wsReconnectTimer = null;
    var wsReconnectAttempts = 0;
    var restAvailable = null; // null = unknown, true = active, false = not created yet
    var restPollTimer = null;
    var lastPosSentAt = 0;
    var destroyed = false;

    var bc = null;
    try {
      if (typeof window.BroadcastChannel === "function") {
        bc = new window.BroadcastChannel(CHANNEL_NAME);
        bc.onmessage = function (ev) {
          if (!ev || !ev.data || ev.data.senderClientId === clientId) return;
          handleTransportMessage(ev.data.event, ev.data.payload);
        };
      }
    } catch (_) {
      bc = null;
    }

    function loadStoredFriends() {
      var defaults = [
        { key: "israel", name: "Israel", email: "" },
        { key: "kellen", name: "Kellen", email: "" }
      ];
      try {
        var raw = localStorage.getItem(FRIENDS_STORAGE_KEY);
        if (raw) {
          var parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            var map = new Map();
            defaults.concat(parsed).forEach(function (f) {
              if (f && f.key) map.set(f.key, { key: f.key, name: f.name || capitalizeWord(f.key), email: f.email || "" });
            });
            return Array.from(map.values());
          }
        }
      } catch (_) {}
      return defaults;
    }

    function saveStoredFriends() {
      try {
        localStorage.setItem(FRIENDS_STORAGE_KEY, JSON.stringify(friendsDirectory));
      } catch (_) {}
    }

    function loadStoredInvites() {
      try {
        var raw = localStorage.getItem(INVITES_STORAGE_KEY);
        if (raw) {
          var parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) return parsed;
        }
      } catch (_) {}
      return [];
    }

    function saveStoredInvites() {
      try {
        // Keep up to 40 most recent invites
        var trimmed = invites.slice(0, 40);
        invites = trimmed;
        localStorage.setItem(INVITES_STORAGE_KEY, JSON.stringify(trimmed));
      } catch (_) {}
    }

    function saveLocalPresenceSnapshot() {
      if (!user || !user.key || user.key === "traveler") return;
      try {
        var raw = localStorage.getItem(PRESENCE_STORAGE_KEY);
        var map = raw ? JSON.parse(raw) : {};
        if (!map || typeof map !== "object") map = {};
        map[user.key] = {
          userKey: user.key,
          name: user.name,
          lat: currentSpot.lat,
          lon: currentSpot.lon,
          heading: currentSpot.heading,
          regionId: currentSpot.regionId,
          regionName: currentSpot.regionName,
          ts: Date.now()
        };
        localStorage.setItem(PRESENCE_STORAGE_KEY, JSON.stringify(map));
      } catch (_) {}
    }

    function readLocalPresenceSnapshot() {
      try {
        var raw = localStorage.getItem(PRESENCE_STORAGE_KEY);
        if (!raw) return;
        var map = JSON.parse(raw);
        if (!map || typeof map !== "object") return;
        var now = Date.now();
        Object.keys(map).forEach(function (k) {
          if (k === user.key) return;
          var p = map[k];
          if (p && now - (p.ts || 0) < STALE_ONLINE_MS) {
            upsertPeerPresence(p, false);
          }
        });
      } catch (_) {}
    }

    function ensureFriendInDirectory(key, name, email) {
      if (!key || key === "traveler") return;
      for (var i = 0; i < friendsDirectory.length; i++) {
        if (friendsDirectory[i].key === key) {
          if (name && friendsDirectory[i].name !== name) {
            friendsDirectory[i].name = name;
            saveStoredFriends();
          }
          return;
        }
      }
      friendsDirectory.push({ key: key, name: name || capitalizeWord(key), email: email || "" });
      saveStoredFriends();
    }

    function notifyChange() {
      if (cfg.onStateChange) cfg.onStateChange();
    }

    function upsertInvite(inv, isIncomingLive) {
      if (!inv || !inv.id || !inv.toKey || !inv.fromKey) return null;
      ensureFriendInDirectory(inv.fromKey, inv.fromName, "");
      ensureFriendInDirectory(inv.toKey, inv.toName, "");

      var existing = null;
      for (var i = 0; i < invites.length; i++) {
        if (invites[i].id === inv.id) {
          existing = invites[i];
          break;
        }
      }

      if (existing) {
        // Respect forward-only status progression unless explicitly re-sent
        var rank = { pending: 1, dismissed: 2, accepted: 3, cleared: 4 };
        var nextRank = rank[inv.status] || 1;
        var curRank = rank[existing.status] || 1;
        if (nextRank >= curRank) {
          existing.status = inv.status || existing.status;
        }
        if (typeof inv.landLat === "number") existing.landLat = inv.landLat;
        if (typeof inv.landLon === "number") existing.landLon = inv.landLon;
        saveStoredInvites();
        notifyChange();
        return existing;
      }

      var item = {
        id: String(inv.id),
        fromKey: String(inv.fromKey),
        fromName: String(inv.fromName || capitalizeWord(inv.fromKey)),
        toKey: String(inv.toKey),
        toName: String(inv.toName || capitalizeWord(inv.toKey)),
        lat: Number(inv.lat),
        lon: Number(inv.lon),
        regionId: inv.regionId || "guthrie",
        regionName: inv.regionName || "Mineral Wells",
        status: inv.status || "pending",
        landLat: typeof inv.landLat === "number" ? inv.landLat : null,
        landLon: typeof inv.landLon === "number" ? inv.landLon : null,
        createdAt: inv.createdAt || Date.now()
      };
      invites.unshift(item);
      saveStoredInvites();

      if (isIncomingLive && item.toKey === user.key && item.status === "pending") {
        if (cfg.onIncomingInvite) cfg.onIncomingInvite(item);
      }
      notifyChange();
      return item;
    }

    function upsertPeerPresence(payload, preservePhase) {
      if (!payload || !payload.userKey || payload.userKey === user.key) return null;
      var k = String(payload.userKey);
      var name = String(payload.name || capitalizeWord(k));
      ensureFriendInDirectory(k, name, "");
      var existing = peerPresence.get(k);
      var now = Date.now();
      var lat = typeof payload.lat === "number" && !isNaN(payload.lat) ? payload.lat : (existing ? existing.lat : currentSpot.lat);
      var lon = typeof payload.lon === "number" && !isNaN(payload.lon) ? payload.lon : (existing ? existing.lon : currentSpot.lon);
      var heading = typeof payload.heading === "number" && !isNaN(payload.heading) ? payload.heading : (existing ? existing.heading : 0);

      var next = {
        key: k,
        name: name,
        online: payload.online !== false,
        lat: lat,
        lon: lon,
        renderLat: existing ? existing.renderLat : lat,
        renderLon: existing ? existing.renderLon : lon,
        heading: heading,
        regionId: payload.regionId || (existing ? existing.regionId : "guthrie"),
        regionName: payload.regionName || (existing ? existing.regionName : "Mineral Wells"),
        phase: preservePhase && existing ? existing.phase : (payload.phase || (existing ? existing.phase : "idle")),
        hostKey: payload.hostKey !== undefined ? payload.hostKey : (existing ? existing.hostKey : null),
        arrivalFlash: typeof payload.arrivalFlash === "number" ? payload.arrivalFlash : (existing ? existing.arrivalFlash : 0),
        arrivalStartedAt: payload.arrivalStartedAt || (existing ? existing.arrivalStartedAt : 0),
        simulated: Boolean(payload.simulated || (existing && existing.simulated && payload.simulated !== false)),
        lastSeen: now
      };
      peerPresence.set(k, next);
      return next;
    }

    function markPeerOffline(userKey) {
      var p = peerPresence.get(userKey);
      if (p && !p.simulated) {
        p.online = false;
        p.phase = "idle";
        notifyChange();
      }
    }

    function handleFriendArrivalEvent(payload) {
      if (!payload || !payload.fromKey) return;
      // Only react if this arrival is coming to US (or in our immediate spot)
      if (payload.toKey && payload.toKey !== user.key) return;
      var senderKey = String(payload.fromKey);
      if (senderKey === user.key) return;

      var now = Date.now();
      var existing = peerPresence.get(senderKey);
      var phase = payload.phase === "landed" ? "landed" : "arriving";
      var triggerFlash = !existing || existing.phase === "idle" || (phase === "landed" && now - (existing.arrivalStartedAt || 0) > 650);

      var updated = upsertPeerPresence({
        userKey: senderKey,
        name: payload.fromName || capitalizeWord(senderKey),
        online: true,
        lat: Number(payload.landLat),
        lon: Number(payload.landLon),
        heading: typeof payload.heading === "number" ? payload.heading : 0,
        regionId: payload.regionId || currentSpot.regionId,
        regionName: payload.regionName || currentSpot.regionName,
        phase: phase,
        hostKey: user.key,
        arrivalFlash: triggerFlash ? 1.0 : (existing ? existing.arrivalFlash : 0.8),
        arrivalStartedAt: triggerFlash ? now : (existing ? existing.arrivalStartedAt : now),
        simulated: Boolean(payload.simulated)
      }, false);

      if (payload.inviteId) {
        for (var i = 0; i < invites.length; i++) {
          if (invites[i].id === payload.inviteId) {
            invites[i].status = "accepted";
            invites[i].landLat = Number(payload.landLat);
            invites[i].landLon = Number(payload.landLon);
            saveStoredInvites();
            break;
          }
        }
      }

      if (updated && cfg.onFriendArrivingOrLanded) {
        cfg.onFriendArrivingOrLanded(updated, phase, triggerFlash);
      }
      notifyChange();
    }

    function handleTransportMessage(event, payload) {
      if (!payload || typeof payload !== "object") return;
      if (event === "invite") {
        if (payload.toKey === user.key && payload.fromKey !== user.key) {
          upsertInvite(payload, true);
        }
        return;
      }
      if (event === "invite_accept" || event === "friend_arrive") {
        handleFriendArrivalEvent(payload);
        return;
      }
      if (event === "pos" || event === "hello") {
        if (payload.userKey && payload.userKey !== user.key) {
          upsertPeerPresence(payload, true);
          notifyChange();
          // If this peer just came online and we have an unanswered invite for them, re-deliver it!
          if (event === "hello") {
            republishPendingInvitesFor(payload.userKey);
          }
        }
        return;
      }
    }

    function republishPendingInvitesFor(targetKey) {
      if (!targetKey || !user.key) return;
      for (var i = 0; i < invites.length; i++) {
        var inv = invites[i];
        if (inv.fromKey === user.key && inv.toKey === targetKey && (inv.status === "pending" || inv.status === "dismissed")) {
          broadcastEvent("invite", inv);
        }
      }
    }

    // -------------------------------------------------------------------------
    // Transport Layer 1: Native Supabase Realtime Phoenix WebSocket
    // -------------------------------------------------------------------------
    function sendWsFrame(topic, event, payload, ref) {
      if (!ws || ws.readyState !== 1) return;
      try {
        ws.send(JSON.stringify({
          topic: topic,
          event: event,
          payload: payload || {},
          ref: ref ? String(ref) : String(wsRefCounter++)
        }));
      } catch (_) {}
    }

    function trackRealtimePresence() {
      if (!wsJoined || !user.key || user.key === "traveler") return;
      sendWsFrame(REALTIME_TOPIC, "presence", {
        type: "presence",
        event: "track",
        payload: {
          userKey: user.key,
          name: user.name,
          lat: currentSpot.lat,
          lon: currentSpot.lon,
          heading: currentSpot.heading,
          regionId: currentSpot.regionId,
          regionName: currentSpot.regionName,
          clientId: clientId,
          ts: Date.now()
        }
      });
    }

    function applyPresenceMap(stateObj, isJoin) {
      if (!stateObj || typeof stateObj !== "object") return;
      Object.keys(stateObj).forEach(function (presKey) {
        var entry = stateObj[presKey];
        var metas = entry && Array.isArray(entry.metas) ? entry.metas : [];
        if (!metas.length) return;
        var m = metas[metas.length - 1];
        if (!m || !m.userKey || m.userKey === user.key) return;
        upsertPeerPresence(m, true);
        if (isJoin) {
          republishPendingInvitesFor(m.userKey);
        }
      });
      notifyChange();
    }

    function connectRealtime() {
      if (destroyed || !user.key || user.key === "traveler") return;
      if (ws && (ws.readyState === 0 || ws.readyState === 1)) return;
      if (typeof window.WebSocket !== "function") return;

      try {
        var url = SB_WS_URL + "?apikey=" + encodeURIComponent(SB_KEY) + "&vsn=1.0.0";
        ws = new window.WebSocket(url);
      } catch (_) {
        ws = null;
        return;
      }

      ws.onopen = function () {
        wsConnected = true;
        wsReconnectAttempts = 0;
        var joinRef = String(wsRefCounter++);
        sendWsFrame(REALTIME_TOPIC, "phx_join", {
          config: {
            broadcast: { self: false, ack: false },
            presence: { key: user.key }
          },
          access_token: SB_KEY
        }, joinRef);

        if (wsHeartbeatTimer) clearInterval(wsHeartbeatTimer);
        wsHeartbeatTimer = setInterval(function () {
          if (ws && ws.readyState === 1) {
            sendWsFrame("phoenix", "heartbeat", {});
          }
        }, 25000);
      };

      ws.onmessage = function (ev) {
        try {
          var msg = JSON.parse(ev.data);
          if (!msg || !msg.event) return;
          if (msg.event === "phx_reply" && msg.topic === REALTIME_TOPIC && msg.payload && msg.payload.status === "ok") {
            if (!wsJoined) {
              wsJoined = true;
              trackRealtimePresence();
              broadcastEvent("hello", {
                userKey: user.key,
                name: user.name,
                lat: currentSpot.lat,
                lon: currentSpot.lon,
                heading: currentSpot.heading,
                regionId: currentSpot.regionId,
                regionName: currentSpot.regionName
              });
            }
          } else if (msg.event === "presence_state") {
            applyPresenceMap(msg.payload, true);
          } else if (msg.event === "presence_diff" && msg.payload) {
            if (msg.payload.joins) applyPresenceMap(msg.payload.joins, true);
            if (msg.payload.leaves) {
              Object.keys(msg.payload.leaves).forEach(function (leftKey) {
                if (leftKey !== user.key) markPeerOffline(leftKey);
              });
            }
          } else if (msg.event === "broadcast" && msg.payload) {
            handleTransportMessage(msg.payload.event, msg.payload.payload);
          }
        } catch (_) {}
      };

      ws.onclose = function () {
        wsConnected = false;
        wsJoined = false;
        if (wsHeartbeatTimer) {
          clearInterval(wsHeartbeatTimer);
          wsHeartbeatTimer = null;
        }
        if (!destroyed && user.key && user.key !== "traveler") {
          var delay = Math.min(30000, 2200 * Math.pow(1.6, Math.min(6, wsReconnectAttempts++)));
          if (wsReconnectTimer) clearTimeout(wsReconnectTimer);
          wsReconnectTimer = setTimeout(connectRealtime, delay);
        }
      };

      ws.onerror = function () {
        // Silent graceful fallback to BroadcastChannel + localStorage when offline/sandboxed
      };
    }

    function disconnectRealtime() {
      wsConnected = false;
      wsJoined = false;
      if (wsHeartbeatTimer) { clearInterval(wsHeartbeatTimer); wsHeartbeatTimer = null; }
      if (wsReconnectTimer) { clearTimeout(wsReconnectTimer); wsReconnectTimer = null; }
      if (ws) {
        try { ws.onclose = null; ws.close(); } catch (_) {}
        ws = null;
      }
    }

    function broadcastEvent(event, payload) {
      if (bc) {
        try {
          bc.postMessage({ senderClientId: clientId, event: event, payload: payload });
        } catch (_) {}
      }
      if (wsJoined) {
        sendWsFrame(REALTIME_TOPIC, "broadcast", {
          type: "broadcast",
          event: event,
          payload: payload
        });
      }
    }

    // -------------------------------------------------------------------------
    // Transport Layer 2: Optional Supabase REST Persistence (Migration 0003)
    // -------------------------------------------------------------------------
    function restHeaders(extra) {
      var h = {
        "apikey": SB_KEY,
        "Authorization": "Bearer " + SB_KEY,
        "Content-Type": "application/json"
      };
      if (extra) {
        Object.keys(extra).forEach(function (k) { h[k] = extra[k]; });
      }
      return h;
    }

    function syncInvitesRestNow() {
      var url = SB_URL + "/rest/v1/secret_cloud_invites?to_key=eq." + encodeURIComponent(user.key) +
                "&status=in.(pending,dismissed)&order=created_at.desc&limit=20";
      window.fetch(url, { headers: restHeaders() })
        .then(function (res) { return res.ok ? res.json() : null; })
        .then(function (rows) {
          if (!Array.isArray(rows)) return;
          rows.forEach(function (r) {
            upsertInvite({
              id: r.invite_uid,
              fromKey: r.from_key,
              fromName: r.from_name,
              toKey: r.to_key,
              toName: r.to_name,
              lat: r.lat,
              lon: r.lon,
              regionId: r.region_id,
              regionName: r.region_name,
              status: r.status,
              landLat: r.land_lat,
              landLon: r.land_lon,
              createdAt: Date.parse(r.created_at) || Date.now()
            }, true);
          });
          upsertPresenceRest();
          pollPresenceRest();
        })
        .catch(function () {});
    }

    function probeAndSyncRest() {
      if (destroyed || !user.key || user.key === "traveler" || restAvailable === false) return;
      if (typeof window.fetch !== "function") {
        restAvailable = false;
        return;
      }
      if (restAvailable === true) {
        syncInvitesRestNow();
        return;
      }
      // REST persistence (migration 0003) activates cleanly once enabled via config/query;
      // live cross-device Presence & Broadcast run immediately over Supabase Realtime WebSocket with zero HTTP noise.
      var restOptIn = false;
      try {
        restOptIn = Boolean(window.SECRET_CLOUD_REST_MP) ||
          (window.location.search && window.location.search.indexOf("mpdb=1") !== -1);
      } catch (_) {}
      if (!restOptIn) {
        restAvailable = false;
        return;
      }
      restAvailable = true;
      syncInvitesRestNow();
    }

    function upsertPresenceRest() {
      if (restAvailable !== true || !user.key || user.key === "traveler") return;
      window.fetch(SB_URL + "/rest/v1/secret_cloud_presence?on_conflict=user_key", {
        method: "POST",
        headers: restHeaders({ "Prefer": "resolution=merge-duplicates,return=minimal" }),
        body: JSON.stringify({
          user_key: user.key,
          display_name: user.name,
          lat: currentSpot.lat,
          lon: currentSpot.lon,
          heading: currentSpot.heading,
          region_id: currentSpot.regionId,
          region_name: currentSpot.regionName,
          online: true,
          last_seen: new Date().toISOString()
        })
      }).catch(function () {});
    }

    function pollPresenceRest() {
      if (restAvailable !== true || !user.key || user.key === "traveler") return;
      var cutoff = new Date(Date.now() - STALE_ONLINE_MS).toISOString();
      var url = SB_URL + "/rest/v1/secret_cloud_presence?online=eq.true&last_seen=gte." + encodeURIComponent(cutoff) + "&limit=30";
      window.fetch(url, { headers: restHeaders() })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (rows) {
          if (!Array.isArray(rows)) return;
          rows.forEach(function (r) {
            if (r.user_key && r.user_key !== user.key) {
              upsertPeerPresence({
                userKey: r.user_key,
                name: r.display_name,
                lat: r.lat,
                lon: r.lon,
                heading: r.heading,
                regionId: r.region_id,
                regionName: r.region_name,
                online: true
              }, true);
            }
          });
          notifyChange();
        })
        .catch(function () {});
    }

    function persistInviteInsertRest(inv) {
      if (restAvailable !== true) return;
      window.fetch(SB_URL + "/rest/v1/secret_cloud_invites", {
        method: "POST",
        headers: restHeaders({ "Prefer": "return=minimal" }),
        body: JSON.stringify({
          invite_uid: inv.id,
          from_key: inv.fromKey,
          from_name: inv.fromName,
          to_key: inv.toKey,
          to_name: inv.toName,
          lat: inv.lat,
          lon: inv.lon,
          region_id: inv.regionId,
          region_name: inv.regionName,
          status: "pending"
        })
      }).catch(function () {});
    }

    function persistInviteUpdateRest(inv) {
      if (restAvailable !== true) return;
      var patch = { status: inv.status };
      if (typeof inv.landLat === "number") patch.land_lat = inv.landLat;
      if (typeof inv.landLon === "number") patch.land_lon = inv.landLon;
      window.fetch(SB_URL + "/rest/v1/secret_cloud_invites?invite_uid=eq." + encodeURIComponent(inv.id), {
        method: "PATCH",
        headers: restHeaders({ "Prefer": "return=minimal" }),
        body: JSON.stringify(patch)
      }).catch(function () {});
    }

    // Listen to localStorage changes across same-origin tabs as an extra rock-solid channel
    window.addEventListener("storage", function (ev) {
      if (!ev || !ev.key) return;
      if (ev.key === INVITES_STORAGE_KEY && ev.newValue) {
        try {
          var nextList = JSON.parse(ev.newValue);
          if (Array.isArray(nextList)) {
            nextList.forEach(function (inv) {
              if (inv && inv.toKey === user.key && inv.fromKey !== user.key) {
                upsertInvite(inv, inv.status === "pending");
              }
            });
          }
        } catch (_) {}
      } else if (ev.key === PRESENCE_STORAGE_KEY) {
        readLocalPresenceSnapshot();
        notifyChange();
      }
    });

    // Check URL query for ?invite=... on boot
    function ingestUrlInviteIfPresent(targetUserKey, targetUserName) {
      try {
        var params = new URLSearchParams(window.location.search);
        var encoded = params.get("invite");
        if (!encoded) return null;
        var data = decodeBase64Url(encoded);
        if (!data || !data.fk || typeof data.la !== "number" || typeof data.lo !== "number") return null;
        var inv = {
          id: data.id || ("url_" + data.fk + "_" + Math.round(data.la * 1e4)),
          fromKey: String(data.fk),
          fromName: String(data.fn || capitalizeWord(data.fk)),
          toKey: targetUserKey || String(data.tk || "kellen"),
          toName: targetUserName || String(data.tn || capitalizeWord(data.tk || "Kellen")),
          lat: Number(data.la),
          lon: Number(data.lo),
          regionId: data.ri || "guthrie",
          regionName: data.rn || "Mineral Wells",
          status: "pending",
          createdAt: data.ts || Date.now()
        };
        if (inv.fromKey === user.key) return null;
        return upsertInvite(inv, false);
      } catch (_) {
        return null;
      }
    }

    // -------------------------------------------------------------------------
    // Public API
    // -------------------------------------------------------------------------
    function setIdentity(rawInput, spot) {
      var nextId = normalizeIdentity(rawInput);
      var changed = nextId.key !== user.key;
      user = nextId;
      if (spot) {
        currentSpot.lat = spot.lat;
        currentSpot.lon = spot.lon;
        currentSpot.heading = spot.heading || 0;
        currentSpot.regionId = spot.regionId || currentSpot.regionId;
        currentSpot.regionName = spot.regionName || currentSpot.regionName;
      }

      // Reload latest localStorage invites (in case another tab wrote while we switched accounts)
      var fresh = loadStoredInvites();
      fresh.forEach(function (inv) { upsertInvite(inv, false); });
      readLocalPresenceSnapshot();
      if (user.key !== "traveler") {
        ingestUrlInviteIfPresent(user.key, user.name);
        saveLocalPresenceSnapshot();
      }

      if (changed) {
        disconnectRealtime();
        if (user.key !== "traveler") {
          connectRealtime();
          probeAndSyncRest();
        }
        if (restPollTimer) clearInterval(restPollTimer);
        if (user.key !== "traveler") {
          restPollTimer = setInterval(function () {
            saveLocalPresenceSnapshot();
            readLocalPresenceSnapshot();
            if (restAvailable === true) {
              probeAndSyncRest();
            }
          }, 12000);
        }
      } else if (wsJoined) {
        trackRealtimePresence();
      }
      notifyChange();
      return user;
    }

    function updateMySpot(spot, forceBroadcast) {
      if (!spot) return;
      currentSpot.lat = spot.lat;
      currentSpot.lon = spot.lon;
      currentSpot.heading = typeof spot.heading === "number" ? spot.heading : currentSpot.heading;
      if (spot.regionId) currentSpot.regionId = spot.regionId;
      if (spot.regionName) currentSpot.regionName = spot.regionName;

      var now = Date.now();
      if (!forceBroadcast && now - lastPosSentAt < 650) return;
      lastPosSentAt = now;
      if (user.key === "traveler") return;

      saveLocalPresenceSnapshot();
      broadcastEvent("pos", {
        userKey: user.key,
        name: user.name,
        lat: currentSpot.lat,
        lon: currentSpot.lon,
        heading: currentSpot.heading,
        regionId: currentSpot.regionId,
        regionName: currentSpot.regionName,
        ts: now
      });
    }

    function addFriend(rawInput) {
      var id = normalizeIdentity(rawInput);
      if (!id.key || id.key === "traveler" || id.key === user.key) return null;
      ensureFriendInDirectory(id.key, id.name, id.email);
      notifyChange();
      return id;
    }

    function buildInviteShareUrl(inv) {
      var payload = encodeBase64Url({
        id: inv.id,
        fk: inv.fromKey,
        fn: inv.fromName,
        tk: inv.toKey,
        tn: inv.toName,
        la: Number(inv.lat.toFixed(6)),
        lo: Number(inv.lon.toFixed(6)),
        ri: inv.regionId,
        rn: inv.regionName,
        ts: inv.createdAt
      });
      try {
        var base = window.location.origin + window.location.pathname;
        return base + "?invite=" + encodeURIComponent(payload);
      } catch (_) {
        return "";
      }
    }

    function sendInvite(toKey, toName, spot) {
      var target = normalizeIdentity(toName || toKey);
      if (!target.key || target.key === "traveler" || target.key === user.key) return null;
      ensureFriendInDirectory(target.key, target.name, target.email);
      var s = spot || currentSpot;

      // Deduplicate: if an unanswered invite to this exact friend already exists, refresh its spot & timestamp
      var existing = null;
      for (var i = 0; i < invites.length; i++) {
        if (invites[i].fromKey === user.key && invites[i].toKey === target.key && (invites[i].status === "pending" || invites[i].status === "dismissed")) {
          existing = invites[i];
          break;
        }
      }

      if (existing) {
        existing.lat = Number(s.lat);
        existing.lon = Number(s.lon);
        existing.regionId = s.regionId || currentSpot.regionId;
        existing.regionName = s.regionName || currentSpot.regionName;
        existing.status = "pending";
        existing.createdAt = Date.now();
        saveStoredInvites();
        broadcastEvent("invite", existing);
        persistInviteUpdateRest(existing);
        notifyChange();
        return { invite: existing, shareUrl: buildInviteShareUrl(existing) };
      }

      var inv = {
        id: "inv_" + user.key + "_" + target.key + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6),
        fromKey: user.key,
        fromName: user.name,
        toKey: target.key,
        toName: target.name,
        lat: Number(s.lat),
        lon: Number(s.lon),
        regionId: s.regionId || currentSpot.regionId,
        regionName: s.regionName || currentSpot.regionName,
        status: "pending",
        landLat: null,
        landLon: null,
        createdAt: Date.now()
      };
      upsertInvite(inv, false);
      broadcastEvent("invite", inv);
      persistInviteInsertRest(inv);
      return { invite: inv, shareUrl: buildInviteShareUrl(inv) };
    }

    function findInvite(inviteId) {
      for (var i = 0; i < invites.length; i++) {
        if (invites[i].id === inviteId) return invites[i];
      }
      return null;
    }

    function dismissInvite(inviteId) {
      var inv = findInvite(inviteId);
      if (!inv) return null;
      inv.status = "dismissed";
      saveStoredInvites();
      persistInviteUpdateRest(inv);
      notifyChange();
      return inv;
    }

    function clearInvite(inviteId) {
      var inv = findInvite(inviteId);
      if (!inv) return null;
      inv.status = "cleared";
      saveStoredInvites();
      persistInviteUpdateRest(inv);
      notifyChange();
      return inv;
    }

    function acceptInvite(inviteId) {
      var inv = findInvite(inviteId);
      if (!inv) return null;
      var hostPeer = peerPresence.get(inv.fromKey);
      var hostLat = hostPeer && hostPeer.online ? hostPeer.lat : inv.lat;
      var hostLon = hostPeer && hostPeer.online ? hostPeer.lon : inv.lon;
      var hostHeading = hostPeer ? hostPeer.heading : 0;

      var landing = computeSideLandingCoord(hostLat, hostLon, hostHeading, 0.42);
      inv.status = "accepted";
      inv.landLat = landing.lat;
      inv.landLon = landing.lon;
      saveStoredInvites();
      persistInviteUpdateRest(inv);

      // Show host standing right beside us on our map too!
      var hostNow = upsertPeerPresence({
        userKey: inv.fromKey,
        name: inv.fromName,
        online: true,
        lat: hostLat,
        lon: hostLon,
        heading: hostHeading,
        regionId: inv.regionId,
        regionName: inv.regionName,
        phase: "landed",
        hostKey: inv.fromKey,
        arrivalFlash: 1.0,
        arrivalStartedAt: Date.now()
      }, false);

      var arrivePayload = {
        inviteId: inv.id,
        fromKey: user.key,
        fromName: user.name,
        toKey: inv.fromKey,
        toName: inv.fromName,
        landLat: landing.lat,
        landLon: landing.lon,
        heading: wrapAngle(landing.angle + Math.PI),
        regionId: inv.regionId,
        regionName: inv.regionName,
        phase: "arriving",
        ts: Date.now()
      };
      broadcastEvent("invite_accept", arrivePayload);

      setTimeout(function () {
        if (destroyed) return;
        arrivePayload.phase = "landed";
        arrivePayload.ts = Date.now();
        broadcastEvent("invite_accept", arrivePayload);
      }, 950);

      if (cfg.onLocalArriveAtHost) {
        cfg.onLocalArriveAtHost({
          hostPeer: hostNow,
          hostLat: hostLat,
          hostLon: hostLon,
          landLat: landing.lat,
          landLon: landing.lon,
          regionId: inv.regionId,
          regionName: inv.regionName
        });
      }
      notifyChange();
      return { invite: inv, landing: landing, hostPeer: hostNow };
    }

    function goToOnlineFriend(friendKey) {
      var peer = peerPresence.get(friendKey);
      if (!peer || !peer.online) return null;
      var landing = computeSideLandingCoord(peer.lat, peer.lon, peer.heading || 0, 0.54);
      peer.arrivalFlash = 1.0;
      peer.arrivalStartedAt = Date.now();
      peer.phase = "landed";

      var payload = {
        inviteId: null,
        fromKey: user.key,
        fromName: user.name,
        toKey: peer.key,
        toName: peer.name,
        landLat: landing.lat,
        landLon: landing.lon,
        heading: wrapAngle(landing.angle + Math.PI),
        regionId: peer.regionId || currentSpot.regionId,
        regionName: peer.regionName || currentSpot.regionName,
        phase: "arriving",
        ts: Date.now()
      };
      broadcastEvent("friend_arrive", payload);
      setTimeout(function () {
        if (destroyed) return;
        payload.phase = "landed";
        payload.ts = Date.now();
        broadcastEvent("friend_arrive", payload);
      }, 950);

      if (cfg.onLocalArriveAtHost) {
        cfg.onLocalArriveAtHost({
          hostPeer: peer,
          hostLat: peer.lat,
          hostLon: peer.lon,
          landLat: landing.lat,
          landLon: landing.lon,
          regionId: peer.regionId,
          regionName: peer.regionName
        });
      }
      notifyChange();
      return { peer: peer, landing: landing };
    }

    // Solo preview helper (mirrors Preview Arrival Alert in Regions sheet)
    // Lets Israel or Kellen test the complete 5-10 ft arrival flash, alert, View turn & edge indicator solo!
    function previewFriendArrival(friendKey, spot) {
      var fKey = friendKey || (user.key === "kellen" ? "israel" : "kellen");
      var fName = fKey === "kellen" ? "Kellen" : fKey === "israel" ? "Israel" : capitalizeWord(fKey);
      for (var i = 0; i < friendsDirectory.length; i++) {
        if (friendsDirectory[i].key === fKey) {
          fName = friendsDirectory[i].name;
          break;
        }
      }
      var s = spot || currentSpot;
      // Place 7.5 ft (~2.3m) off to right-rear-side (~105 deg from current heading) so edge indicator & View turn shine!
      var sideAngle = wrapAngle((s.heading || 0) + 1.82);
      var distM = 2.28; // 7.5 feet
      var dest = offsetLatLon(s.lat, s.lon, Math.sin(sideAngle) * distM, Math.cos(sideAngle) * distM);

      handleFriendArrivalEvent({
        inviteId: null,
        fromKey: fKey,
        fromName: fName,
        toKey: user.key,
        toName: user.name,
        landLat: dest.lat,
        landLon: dest.lon,
        heading: wrapAngle(sideAngle + Math.PI),
        regionId: s.regionId || currentSpot.regionId,
        regionName: s.regionName || currentSpot.regionName,
        phase: "arriving",
        simulated: true
      });

      setTimeout(function () {
        if (destroyed) return;
        handleFriendArrivalEvent({
          inviteId: null,
          fromKey: fKey,
          fromName: fName,
          toKey: user.key,
          toName: user.name,
          landLat: dest.lat,
          landLon: dest.lon,
          heading: wrapAngle(sideAngle + Math.PI),
          regionId: s.regionId || currentSpot.regionId,
          regionName: s.regionName || currentSpot.regionName,
          phase: "landed",
          simulated: true
        });
      }, 950);
    }

    function step(dt) {
      var now = Date.now();
      peerPresence.forEach(function (p) {
        if (!p.simulated && p.online && now - p.lastSeen > STALE_ONLINE_MS) {
          p.online = false;
          p.phase = "idle";
        }
        if (p.arrivalFlash > 0) {
          p.arrivalFlash = Math.max(0, p.arrivalFlash - dt * 0.44);
        }
        var smooth = 1 - Math.exp(-8.5 * dt);
        p.renderLat = p.renderLat + (p.lat - p.renderLat) * smooth;
        p.renderLon = p.renderLon + (p.lon - p.renderLon) * smooth;
      });
    }

    function getPendingPopupInvite() {
      if (!user.key || user.key === "traveler") return null;
      for (var i = 0; i < invites.length; i++) {
        var inv = invites[i];
        if (inv.toKey === user.key && inv.status === "pending") {
          return inv;
        }
      }
      return null;
    }

    function getSavedInvites() {
      if (!user.key || user.key === "traveler") return [];
      return invites.filter(function (inv) {
        return inv.toKey === user.key && (inv.status === "pending" || inv.status === "dismissed");
      });
    }

    function getFriendsList(myLat, myLon) {
      var lat0 = typeof myLat === "number" ? myLat : currentSpot.lat;
      var lon0 = typeof myLon === "number" ? myLon : currentSpot.lon;
      var list = [];
      for (var i = 0; i < friendsDirectory.length; i++) {
        var f = friendsDirectory[i];
        if (f.key === user.key) continue;
        var p = peerPresence.get(f.key);
        var online = Boolean(p && p.online);
        var distM = p ? distanceMeters(lat0, lon0, p.lat, p.lon) : null;
        var isArrivingOrBeside = Boolean(
          online && p && (p.phase === "arriving" || (p.phase === "landed" && distM !== null && distM <= 180))
        );
        list.push({
          key: f.key,
          name: f.name,
          email: f.email || "",
          online: online,
          regionId: p ? p.regionId : "",
          regionName: p ? p.regionName : "",
          lat: p ? p.lat : null,
          lon: p ? p.lon : null,
          distM: distM,
          phase: p ? p.phase : "idle",
          canGoTo: online,
          canView: isArrivingOrBeside,
          arrivalFlash: p ? p.arrivalFlash : 0,
          simulated: Boolean(p && p.simulated)
        });
      }
      list.sort(function (a, b) {
        if (a.canView !== b.canView) return a.canView ? -1 : 1;
        if (a.online !== b.online) return a.online ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
      return list;
    }

    function getCoPresentFriends(myLat, myLon) {
      var out = [];
      peerPresence.forEach(function (p) {
        if (!p.online) return;
        var dM = distanceMeters(myLat, myLon, p.renderLat, p.renderLon);
        if (dM <= 650 || p.phase === "arriving" || p.phase === "landed") {
          out.push({
            key: p.key,
            name: p.name,
            lat: p.renderLat,
            lon: p.renderLon,
            heading: p.heading || 0,
            distM: dM,
            phase: p.phase,
            arrivalFlash: p.arrivalFlash || 0,
            regionName: p.regionName || ""
          });
        }
      });
      out.sort(function (a, b) { return a.distM - b.distM; });
      return out;
    }

    return {
      getUser: function () { return user; },
      setIdentity: setIdentity,
      updateMySpot: updateMySpot,
      addFriend: addFriend,
      sendInvite: sendInvite,
      acceptInvite: acceptInvite,
      dismissInvite: dismissInvite,
      clearInvite: clearInvite,
      goToOnlineFriend: goToOnlineFriend,
      previewFriendArrival: previewFriendArrival,
      getPendingPopupInvite: getPendingPopupInvite,
      getSavedInvites: getSavedInvites,
      getFriendsList: getFriendsList,
      getCoPresentFriends: getCoPresentFriends,
      isRealtimeConnected: function () { return wsJoined; },
      step: step,
      destroy: function () {
        destroyed = true;
        disconnectRealtime();
        if (restPollTimer) clearInterval(restPollTimer);
        if (bc) { try { bc.close(); } catch (_) {} }
      }
    };
  };
})();
