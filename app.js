const CLIENT_ID = "978823119683-78rs1b7f1vne1acp3feg67qa4adrvtck.apps.googleusercontent.com";
const FOLDER_ID = "1xAAs-wg-8PIWoFi7UVnXCdncJI1ABnZJ";
const SCOPES = "https://www.googleapis.com/auth/drive.readonly";

const STORAGE_TOKEN_KEY = "mimusica_gd_token";
const STORAGE_EXP_KEY = "mimusica_gd_exp";
const STORAGE_THEME_KEY = "mimusica_theme";
const STORAGE_FAVS_KEY = "mimusica_favorites";
const STORAGE_PLAYLISTS_KEY = "mimusica_playlists";
const STORAGE_RECENT_PL_KEY = "mimusica_recent_playlists";
const STORAGE_EQ_KEY = "mimusica_eq";
const STORAGE_AVATAR_KEY = "mimusica_avatar";
const STORAGE_META_CACHE_KEY = "mimusica_track_meta_v1";
const STORAGE_PLAYBACK_KEY = "mimusica_playback_cfg";
const STORAGE_STATS_KEY = "mimusica_stats_v1";
const STORAGE_RECENT_SEARCHES_KEY = "mimusica_recent_searches_v1";

const LIKED_PLAYLIST_ID = "__liked__";
const QUEUE_BATCH_SIZE = 20;
const EQ_FREQS = [60, 230, 910, 3600, 14000];
const EQ_PRESETS = { flat: [0, 0, 0, 0, 0], rock: [4, 1, -1, 3, 4], bass: [6, 3, 0, 0, 1], treble: [-1, 0, 1, 4, 6], vocal: [-2, 1, 4, 3, 1] };

// Ventana deslizante: 1 anterior, la actual y hasta 2 siguientes
const WINDOW_PREV_COUNT = 1;
const WINDOW_NEXT_COUNT = 2;

const PLAY_SVG = `<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>`;
const PAUSE_SVG = `<svg viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>`;
const MUSIC_NOTE_SVG = `<svg viewBox="0 0 24 24"><path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></svg>`;
const HEART_SVG = `<svg viewBox="0 0 24 24"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`;
const TRASH_SVG = `<svg viewBox="0 0 24 24"><path d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>`;
const DRAG_SVG = `<svg viewBox="0 0 24 24"><path d="M3 9h18v2H3zm0 4h18v2H3z"/></svg>`;
const DEFAULT_COVER = "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><rect width="300" height="300" fill="#222"/><path d="M180 70v105.5c-5.9-3.4-12.7-5.5-20-5.5-22.1 0-40 17.9-40 40s17.9 40 40 40 40-17.9 40-40V110h40V70h-60z" fill="#555"/></svg>`);
const DEFAULT_AVATAR = "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#27272a"/><circle cx="60" cy="46" r="22" fill="#a1a1aa"/><path d="M22 108c4-22 22-34 38-34s34 12 38 34" fill="#a1a1aa"/></svg>`);

const THEMES = [
  { id: "green-spotify", color: "#1db954" }, { id: "green-mint", color: "#34d399" }, { id: "green-lime", color: "#a3e635" }, { id: "green-forest", color: "#15803d" },
  { id: "teal", color: "#14b8a6" }, { id: "cyan", color: "#06b6d4" }, { id: "blue-sky", color: "#38bdf8" }, { id: "blue-royal", color: "#3b82f6" },
  { id: "indigo", color: "#6366f1" }, { id: "purple", color: "#a855f7" }, { id: "pink", color: "#ec4899" }, { id: "rose", color: "#fb7185" },
  { id: "red-crimson", color: "#ef4444" }, { id: "orange", color: "#f97316" }, { id: "amber", color: "#f59e0b" }, { id: "yellow", color: "#eab308" },
  { id: "brown", color: "#b45309" }, { id: "slate", color: "#64748b" }, { id: "silver", color: "#cbd5e1" }, { id: "white", color: "#f8fafc" },
];

let tokenClient, accessToken = null;
let allTracks = [], recentUploads = [], activeQueue = [];
let trackMetaCache = loadJson(STORAGE_META_CACHE_KEY, {});
let currentTrackId = null, currentArtworkBlobUrl = null, prevArtworkBlobUrl = null;
let isShuffle = false, isRepeat = false, currentPlaylistId = null, currentAlbumName = null, searchFilterMode = "all";

let favorites = loadJson(STORAGE_FAVS_KEY, []);
let playlists = loadJson(STORAGE_PLAYLISTS_KEY, []);
let recentPlaylistIds = loadJson(STORAGE_RECENT_PL_KEY, []);
let statsData = loadJson(STORAGE_STATS_KEY, { totalPlays: 0, playsById: {} });
let recentSearches = loadJson(STORAGE_RECENT_SEARCHES_KEY, []);
let eqState = loadJson(STORAGE_EQ_KEY, { enabled: false, preset: "flat", gains: [0, 0, 0, 0, 0] });
let playbackCfg = loadJson(STORAGE_PLAYBACK_KEY, { crossfade: false, crossfadeSec: 3, wave: false, dynamicBg: false });

let fadeTimer = null, isFading = false, audioCtx = null, mediaSource = null, eqFilters = [], waveTimer = null;
let speechRecognition = null, ripplesBound = false, toastTimer = null, searchSaveTimer = null;
let driveThrottleUntil = 0;
let metaScanRunning = false;
const headerScanDone = new Set();

// Map<trackId, { url: string, promise?: Promise<string|null>, lastUsed: number }>
const audioWindowCache = new Map();
let windowSyncTimer = null;

const $ = (id) => document.getElementById(id);
const audio = $("audio");

function isIosDevice() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function loadJson(key, fallback) { try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; } catch (_) { return fallback; } }
function saveJson(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {} }
function formatTrackCount(n) { return `${n} ${n === 1 ? "canción" : "canciones"}`; }

function normalizeTrackKey(raw) {
  return String(raw || "")
    .replace(/\.[^/.]+$/, "")
    .replace(/^\s*\d{1,2}[\s._-]+/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function findReplacementTrackId(oldId) {
  const oldMeta = trackMetaCache[oldId];
  const oldTitleKey = normalizeTrackKey(oldMeta?.title || "");
  if (!oldTitleKey) return null;
  const oldArtistKey = normalizeTrackKey(oldMeta?.artist || "");

  const exact = allTracks.find((t) => {
    const m = trackMetaCache[t.id];
    const tKey = normalizeTrackKey(m?.title || t.name);
    const aKey = normalizeTrackKey(m?.artist || "");
    if (tKey !== oldTitleKey) return false;
    if (oldArtistKey && aKey && oldArtistKey !== "google drive" && oldArtistKey !== "artista desconocido") {
      return aKey === oldArtistKey;
    }
    return true;
  });
  if (exact) return exact.id;

  const byName = allTracks.find((t) => normalizeTrackKey(t.name) === oldTitleKey);
  return byName ? byName.id : null;
}

function repairStoredReferences() {
  const validIds = new Set(allTracks.map((t) => t.id));
  let changed = false;

  const remapIds = (ids) => {
    const seen = new Set();
    const out = [];
    ids.forEach((id) => {
      let target = validIds.has(id) ? id : findReplacementTrackId(id);
      if (!target) {
        out.push(id);
        return;
      }
      if (target !== id) changed = true;
      if (!seen.has(target)) {
        seen.add(target);
        out.push(target);
      }
    });
    return out;
  };

  favorites = remapIds(favorites);
  playlists.forEach((pl) => {
    pl.tracks = remapIds(pl.tracks || []);
  });

  if (changed) {
    saveJson(STORAGE_FAVS_KEY, favorites);
    saveJson(STORAGE_PLAYLISTS_KEY, playlists);
  }
}

function cleanMissingTracksInPlaylist(playlistId) {
  const pl = playlists.find((p) => p.id === playlistId);
  if (!pl) return;
  const validIds = new Set(allTracks.map((t) => t.id));
  const before = pl.tracks.length;
  pl.tracks = pl.tracks.filter((tid) => validIds.has(tid));
  const removed = before - pl.tracks.length;
  saveJson(STORAGE_PLAYLISTS_KEY, playlists);
  renderPlaylistDetail(pl.id);
  renderLibraryPlaylists();
  renderRecentPlaylists();
  showToast(removed > 0 ? `Quitadas ${removed} no disponibles` : "No había pistas pendientes");
}

function parseTrackNumber(rawTrack) {
  if (!rawTrack) return 999;
  const match = String(rawTrack).match(/\d+/);
  return match ? Number(match[0]) : 999;
}

function extractTrackNumber(track, meta) {
  if (meta?.trackNo && meta.trackNo !== 999) return Number(meta.trackNo);
  const match = track.name.match(/^\s*(\d{1,2})[\s._-]/);
  return match ? Number(match[1]) : 999;
}

function showToast(message) {
  const el = $("toast"); el.textContent = message; el.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 2000);
}

window.onload = async () => {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  $("miniCover").src = DEFAULT_COVER; $("fpCover").src = DEFAULT_COVER;
  setPlayIcons(false); initWaveBars();

  const savedAvatar = localStorage.getItem(STORAGE_AVATAR_KEY) || DEFAULT_AVATAR;
  $("headerAvatarImg").src = savedAvatar; $("drawerAvatarImg").src = savedAvatar;

  renderThemePalette(); applyTheme(localStorage.getItem(STORAGE_THEME_KEY) || "green-spotify");
  renderPlaybackUI(); renderEqUI(); renderStatsScreen(); renderDiagInfo();
  renderRecentPlaylists(); renderLibraryPlaylists(); renderRecentSearches(); updateLikedCount();

  const initOAuth = () => {
    if (!window.google?.accounts?.oauth2) return setTimeout(initOAuth, 150);
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID, scope: SCOPES,
      callback: async (res) => {
        if (res.error) {
          $("loginBtn").style.display = "inline-block";
          $("status").textContent = "Error de acceso: " + res.error;
          return;
        }
        saveToken(res.access_token, res.expires_in);
        $("loginBtn").style.display = "none";
        await loadTracks();
      },
    });
  };
  initOAuth(); bindEvents();

  const savedToken = getValidSavedToken();
  if (savedToken) {
    accessToken = savedToken;
    $("loginBtn").style.display = "none";
    await loadTracks();
  } else {
    $("loginBtn").style.display = "inline-block";
    $("status").textContent = "Sesión no iniciada. Pulsa Conectar Drive.";
  }
};

function bindEvents() {
  bindPressRipples();
  $("loginBtn").onclick = () => {
    if (!tokenClient) { showToast("Cargando acceso de Google..."); return; }
    tokenClient.requestAccessToken({ prompt: "" });
  };
  $("clearSessionBtn").onclick = () => {
    clearAudioWindowCache();
    clearSavedToken();
    $("loginBtn").style.display = "inline-block";
    $("status").textContent = "Sesión cerrada.";
  };

  $("avatarBtn").onclick = () => { $("drawer").classList.add("open"); $("drawerBackdrop").classList.add("open"); };
  $("drawerBackdrop").onclick = closeDrawer;

  $("themesAccordionBtn").onclick = () => $("themesAccordion").classList.toggle("open");
  $("playbackAccordionBtn").onclick = () => $("playbackAccordion").classList.toggle("open");
  $("eqAccordionBtn").onclick = () => $("eqAccordion").classList.toggle("open");
  $("backupAccordionBtn").onclick = () => { renderDiagInfo(); $("backupAccordion").classList.toggle("open"); };

  $("exportBackupBtn").onclick = exportBackupJson;
  $("importBackupInput").onchange = importBackupJson;
  $("rescanMetaBtn").onclick = () => {
    headerScanDone.clear();
    scanAlbumHeaders(allTracks, { maxItems: 60, pauseAudioPriority: false, showToastWhenDone: true });
  };

  $("avatarFileInput").onchange = async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    const dataUrl = await fileToCompressedDataUrl(file, 220);
    localStorage.setItem(STORAGE_AVATAR_KEY, dataUrl); $("headerAvatarImg").src = dataUrl; $("drawerAvatarImg").src = dataUrl;
  };

  document.querySelectorAll(".tab-btn").forEach((btn) => btn.onclick = () => switchTab(btn.dataset.tab));
  $("openCreatePlaylistRow").onclick = openCreatePlaylistSheet;
  $("openLikedRow").onclick = () => openLikedDetail();
  $("backToLibraryBtn").onclick = () => { currentPlaylistId = null; $("playlistDetail").style.display = "none"; $("libraryMenu").style.display = "block"; renderLibraryPlaylists(); renderRecentPlaylists(); };

  $("plAddTracksBtn").onclick = () => { if (currentPlaylistId) openAddTracksPicker(currentPlaylistId); };
  $("plMenuBtn").onclick = () => { if (currentPlaylistId) openPlaylistOptionsSheet(currentPlaylistId); };
  $("plEditBtn").onclick = () => { if (currentPlaylistId) openEditPlaylistSheet(currentPlaylistId); };
  $("plCoverFileInput").onchange = async (e) => {
    const file = e.target.files?.[0]; if (!file || !currentPlaylistId) return;
    const pl = playlists.find((p) => p.id === currentPlaylistId); if (!pl) return;
    pl.cover = await fileToCompressedDataUrl(file, 420); saveJson(STORAGE_PLAYLISTS_KEY, playlists);
    renderPlaylistDetail(pl.id); renderLibraryPlaylists(); renderRecentPlaylists(); e.target.value = "";
  };

  $("searchInput").onfocus = () => { $("recentSearchesPanel").classList.add("open"); renderRecentSearches(); };
  $("searchInput").oninput = () => {
    const q = $("searchInput").value;
    renderSearchResults(q);
    clearTimeout(searchSaveTimer);
    if (q.trim().length >= 2) searchSaveTimer = setTimeout(() => recordSearchQuery(q.trim()), 900);
  };
  $("clearRecentSearchesBtn").onclick = () => {
    recentSearches = []; saveJson(STORAGE_RECENT_SEARCHES_KEY, recentSearches); renderRecentSearches();
  };
  document.querySelectorAll("#searchFilterChips .chip-btn").forEach((btn) => {
    btn.onclick = () => { searchFilterMode = btn.dataset.filter; document.querySelectorAll("#searchFilterChips .chip-btn").forEach((b) => b.classList.toggle("active", b === btn)); renderSearchResults($("searchInput").value); };
  });
  setupVoiceSearch();

  $("backFromAlbumBtn").onclick = () => {
    currentAlbumName = null;
    $("albumDetailView").style.display = "none";
    $("searchMainView").style.display = "block";
    renderSearchResults($("searchInput").value);
  };

  $("openStatsScreenBtn").onclick = () => {
    $("searchMainView").style.display = "none";
    $("albumDetailView").style.display = "none";
    $("statsScreenView").style.display = "block";
    renderStatsScreen();
  };
  $("backFromStatsBtn").onclick = () => {
    $("statsScreenView").style.display = "none";
    $("searchMainView").style.display = "block";
  };
  $("resetStatsBtn").onclick = () => {
    statsData = { totalPlays: 0, playsById: {} };
    saveJson(STORAGE_STATS_KEY, statsData);
    renderStatsScreen();
    showToast("Estadísticas reiniciadas");
  };

  $("startRadioBtn").onclick = startRandomRadio;

  $("miniPlayer").onclick = () => $("fullPlayer").classList.add("open");
  $("closePlayerBtn").onclick = () => $("fullPlayer").classList.remove("open");
  $("miniPrevBtn").onclick = (e) => { e.stopPropagation(); playPrev(); };
  $("miniPlayBtn").onclick = (e) => { e.stopPropagation(); togglePlay(); };
  $("miniNextBtn").onclick = (e) => { e.stopPropagation(); playNext(); };

  $("outputBtn").onclick = openAudioOutputSheet;
  $("queueBtn").onclick = openQueueSheet;
  $("fpFavBtn").onclick = () => { if (currentTrackId) openAddToPlaylistsSheet(currentTrackId); };
  $("moreOptionsBtn").onclick = () => { if (currentTrackId) openAddToPlaylistsSheet(currentTrackId); };
  $("sheetBackdrop").onclick = (e) => { if (e.target === $("sheetBackdrop")) closeSheet(); };

  $("playPauseBtn").onclick = () => togglePlay();
  $("prevBtn").onclick = () => playPrev();
  $("nextBtn").onclick = () => playNext();
  $("shuffleBtn").onclick = toggleShuffleQueue;
  $("repeatBtn").onclick = () => { isRepeat = !isRepeat; $("repeatBtn").classList.toggle("active", isRepeat); };

  audio.onplay = () => {
    setPlayIcons(true);
    startWaveLoop();
    if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "playing";
    if (eqState.enabled && audioCtx?.state === "suspended") audioCtx.resume().catch(() => {});
  };
  audio.onpause = () => {
    setPlayIcons(false);
    stopWaveLoop();
    if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "paused";
  };
  audio.onended = () => { stopWaveLoop(); if (isRepeat) { audio.currentTime = 0; audio.play().catch(() => {}); } else playNext(); };
  audio.ontimeupdate = () => {
    if (!isNaN(audio.duration) && audio.duration > 0) {
      const pct = (audio.currentTime / audio.duration) * 100;
      $("seekBar").value = pct; $("miniProgressFill").style.width = `${pct}%`;
      $("currentTime").textContent = formatTime(audio.currentTime); $("duration").textContent = formatTime(audio.duration);
      const remaining = audio.duration - audio.currentTime;
      if (playbackCfg.crossfade && !isRepeat && !isFading && remaining > 0 && remaining <= playbackCfg.crossfadeSec) triggerCrossfadeNext();
    }
  };
  $("seekBar").oninput = () => { if (!isNaN(audio.duration) && audio.duration > 0) audio.currentTime = ($("seekBar").value / 100) * audio.duration; };

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && eqState.enabled && audioCtx?.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
  });
}

function getPlaybackSource() {
  if (activeQueue.length) return activeQueue;
  if (allTracks.length) {
    activeQueue = [...allTracks];
    return activeQueue;
  }
  return [];
}

function getWindowTrackIds(centerId) {
  const src = getPlaybackSource();
  const idx = src.findIndex((t) => t.id === centerId);
  if (idx < 0) return centerId ? [centerId] : [];
  const ids = new Set([centerId]);
  for (let offset = -WINDOW_PREV_COUNT; offset <= WINDOW_NEXT_COUNT; offset++) {
    if (offset === 0) continue;
    const targetIdx = (idx + offset + src.length) % src.length;
    ids.add(src[targetIdx].id);
  }
  return Array.from(ids);
}

function clearAudioWindowCache() {
  for (const [, entry] of audioWindowCache.entries()) {
    if (entry?.url) {
      try { URL.revokeObjectURL(entry.url); } catch (_) {}
    }
  }
  audioWindowCache.clear();
}

function pruneAudioWindowCache(keepIds) {
  const keepSet = new Set(keepIds);
  for (const [id, entry] of audioWindowCache.entries()) {
    if (!keepSet.has(id)) {
      if (entry?.url) {
        try { URL.revokeObjectURL(entry.url); } catch (_) {}
      }
      audioWindowCache.delete(id);
    }
  }
}

async function fetchTrackBlobUrl(track) {
  if (!accessToken) return null;
  const now = Date.now();
  if (now < driveThrottleUntil) return null;

  const existing = audioWindowCache.get(track.id);
  if (existing?.url) {
    existing.lastUsed = now;
    return existing.url;
  }
  if (existing?.promise) return existing.promise;

  const promise = (async () => {
    try {
      const res = await fetch(`https://www.googleapis.com/drive/v3/files/${track.id}?alt=media`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (res.status === 401) {
        clearSavedToken();
        $("loginBtn").style.display = "inline-block";
        $("status").textContent = "Sesión caducada. Conecta Drive de nuevo.";
        return null;
      }
      if (res.status === 429 || res.status === 403) {
        driveThrottleUntil = Date.now() + 25000;
        showToast("Drive limitando peticiones; espera unos segundos");
        return null;
      }
      if (!res.ok) return null;
      const blob = new Blob([await res.blob()], { type: inferAudioMime(track) });
      const url = URL.createObjectURL(blob);
      audioWindowCache.set(track.id, { url, lastUsed: Date.now() });
      readId3FromBlob(track, blob);
      return url;
    } catch (_) {
      return null;
    } finally {
      const item = audioWindowCache.get(track.id);
      if (item && item.promise) delete item.promise;
    }
  })();

  audioWindowCache.set(track.id, { url: null, promise, lastUsed: now });
  return promise;
}

function scheduleSlidingWindowSync(centerId) {
  clearTimeout(windowSyncTimer);
  windowSyncTimer = setTimeout(async () => {
    const windowIds = getWindowTrackIds(centerId);
    pruneAudioWindowCache(windowIds);

    const src = getPlaybackSource();
    const idx = src.findIndex((t) => t.id === centerId);
    if (idx < 0 || !accessToken) return;

    const orderedOffsets = [1, 2, -1];
    for (const off of orderedOffsets) {
      if (off > 0 && off > WINDOW_NEXT_COUNT) continue;
      if (off < 0 && Math.abs(off) > WINDOW_PREV_COUNT) continue;
      if (Date.now() < driveThrottleUntil) break;
      const target = src[(idx + off + src.length) % src.length];
      if (!target || audioWindowCache.has(target.id)) continue;
      await fetchTrackBlobUrl(target);
    }
  }, 350);
}

async function fetchTrackHeaderSlice(track) {
  if (!accessToken || !window.jsmediatags) return;
  if (headerScanDone.has(track.id)) return;
  if (Date.now() < driveThrottleUntil) return;

  headerScanDone.add(track.id);
  try {
    const res = await fetch(`https://www.googleapis.com/drive/v3/files/${track.id}?alt=media`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Range: "bytes=0-262143",
      },
    });
    if (res.status === 429 || res.status === 403) {
      driveThrottleUntil = Date.now() + 25000;
      return;
    }
    if (!res.ok) return;
    const blob = new Blob([await res.blob()], { type: inferAudioMime(track) });
    await new Promise((resolve) => {
      window.jsmediatags.read(blob, {
        onSuccess: (tag) => {
          const t = tag.tags || {};
          const fallback = track.name.replace(/\.[^/.]+$/, "");
          const prev = trackMetaCache[track.id] || {};
          let cover = prev.cover || DEFAULT_COVER;
          if (cover === DEFAULT_COVER && t.picture?.data?.length) {
            const bytes = new Uint8Array(t.picture.data);
            let bin = "";
            for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
            cover = `data:${t.picture.format || "image/jpeg"};base64,${btoa(bin)}`;
          }
          trackMetaCache[track.id] = {
            title: t.title || prev.title || fallback,
            artist: t.artist || prev.artist || "Artista desconocido",
            album: t.album || prev.album || "",
            trackNo: parseTrackNumber(t.track) || prev.trackNo || 999,
            cover,
          };
          saveTextMetaCache();
          resolve();
        },
        onError: () => resolve(),
      });
    });
  } catch (_) {}
}

async function scanAlbumHeaders(tracks, { maxItems = 40, pauseAudioPriority = true, showToastWhenDone = false } = {}) {
  if (metaScanRunning || !accessToken || !tracks.length) return;
  const pending = tracks
    .filter((t) => !headerScanDone.has(t.id) && !(trackMetaCache[t.id]?.album))
    .slice(0, maxItems);
  if (!pending.length) {
    if (showToastWhenDone) showToast("Álbumes ya escaneados");
    return;
  }
  metaScanRunning = true;
  try {
    for (const track of pending) {
      if (!accessToken || Date.now() < driveThrottleUntil) break;
      if (pauseAudioPriority && !audio.paused && audioWindowCache.size > 1) {
        await new Promise((r) => setTimeout(r, 700));
      }
      await fetchTrackHeaderSlice(track);
      refreshAllTrackLists();
      renderDiagInfo();
      await new Promise((r) => setTimeout(r, 220));
    }
    if (showToastWhenDone) showToast("Etiquetas de álbumes actualizadas");
  } finally {
    metaScanRunning = false;
  }
}

function readId3FromBlob(track, blob) {
  if (!window.jsmediatags || !blob) return;
  const fallback = track.name.replace(/\.[^/.]+$/, "");
  window.jsmediatags.read(blob, {
    onSuccess: (tag) => {
      const t = tag.tags || {};
      let cover = DEFAULT_COVER;
      if (t.picture?.data?.length) {
        const bytes = new Uint8Array(t.picture.data);
        let bin = "";
        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        cover = `data:${t.picture.format || "image/jpeg"};base64,${btoa(bin)}`;
      }
      const title = t.title || fallback;
      const artist = t.artist || "Artista desconocido";
      const album = t.album || "";
      trackMetaCache[track.id] = { title, artist, album, trackNo: parseTrackNumber(t.track), cover };
      saveTextMetaCache();
      if (track.id === currentTrackId) {
        updateMetadataUI(title, artist, album, cover);
      }
      refreshAllTrackLists();
      renderDiagInfo();
      if (currentPlaylistId) renderPlaylistDetail(currentPlaylistId);
      renderLibraryPlaylists();
      renderRecentPlaylists();
      renderRecentSearches();
    },
    onError: () => {
      trackMetaCache[track.id] = { title: fallback, artist: "Google Drive", album: "", trackNo: 999, cover: DEFAULT_COVER };
      saveTextMetaCache();
    },
  });
}

function getAlbumsFromCache() {
  const map = new Map();
  allTracks.forEach((track) => {
    const m = trackMetaCache[track.id];
    const albumName = (m?.album || "").trim();
    if (!albumName) return;
    if (!map.has(albumName)) {
      map.set(albumName, { name: albumName, artist: m.artist || "Artista desconocido", cover: m.cover || DEFAULT_COVER, tracks: [] });
    }
    const entry = map.get(albumName);
    entry.tracks.push(track);
    if (entry.cover === DEFAULT_COVER && m.cover && m.cover !== DEFAULT_COVER) entry.cover = m.cover;
  });
  return Array.from(map.values())
    .map((alb) => ({
      ...alb,
      tracks: [...alb.tracks].sort((a, b) => {
        const diff = extractTrackNumber(a, trackMetaCache[a.id]) - extractTrackNumber(b, trackMetaCache[b.id]);
        return diff !== 0 ? diff : a.name.localeCompare(b.name);
      }),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function renderSearchAlbums(query) {
  const q = (query || "").toLowerCase().trim();
  const albums = getAlbumsFromCache().filter((a) => !q || `${a.name} ${a.artist}`.toLowerCase().includes(q));
  const heading = $("albumsHeading"), grid = $("searchAlbumsGrid");
  grid.innerHTML = "";
  if (!albums.length) { heading.style.display = "none"; return; }
  heading.style.display = "block";
  albums.forEach((alb) => {
    const card = document.createElement("div"); card.className = "album-card";
    card.innerHTML = `<img class="album-card-cover" src="${alb.cover}" alt="" /><div class="album-card-title">${escapeHtml(alb.name)}</div><div class="album-card-sub">${escapeHtml(alb.artist)} · ${formatTrackCount(alb.tracks.length)}</div>`;
    card.onclick = () => openAlbumDetail(alb.name);
    grid.appendChild(card);
  });
}

async function openAlbumDetail(albumName) {
  const alb = getAlbumsFromCache().find((a) => a.name === albumName);
  if (!alb) return;
  currentAlbumName = albumName;
  $("searchMainView").style.display = "none"; $("statsScreenView").style.display = "none"; $("albumDetailView").style.display = "block";
  const renderCurrentAlbum = () => {
    const currentAlb = getAlbumsFromCache().find((a) => a.name === albumName) || alb;
    $("albumHeroCover").innerHTML = currentAlb.cover && currentAlb.cover !== DEFAULT_COVER ? `<img src="${currentAlb.cover}" alt="" />` : MUSIC_NOTE_SVG;
    $("albumHeroTitle").textContent = currentAlb.name;
    $("albumHeroDesc").textContent = `${currentAlb.artist} · ${formatTrackCount(currentAlb.tracks.length)}`;
    $("playAlbumBtn").onclick = () => { if (!currentAlb.tracks.length) return; activeQueue = [...currentAlb.tracks]; playTrackById(currentAlb.tracks[0].id); };
    renderTrackList($("albumTracksList"), currentAlb.tracks, currentAlb.tracks);
  };
  renderCurrentAlbum();

  // Completa cabeceras de pistas sin álbum en segundo plano al abrir el álbum
  const artistKey = normalizeTrackKey(alb.artist);
  const candidates = allTracks.filter((t) => {
    if (trackMetaCache[t.id]?.album) return false;
    const nameKey = normalizeTrackKey(t.name);
    return artistKey && nameKey.includes(artistKey);
  });
  const fallbackPool = candidates.length ? candidates : allTracks.filter((t) => !trackMetaCache[t.id]?.album).slice(0, 30);
  if (fallbackPool.length) {
    await scanAlbumHeaders(fallbackPool, { maxItems: 30, pauseAudioPriority: false });
    if (currentAlbumName === albumName) renderCurrentAlbum();
  }
}

function recordSearchQuery(text) {
  recentSearches = [{ type: "query", label: text, value: text }, ...recentSearches.filter((x) => !(x.type === "query" && x.value.toLowerCase() === text.toLowerCase()))].slice(0, 6);
  saveJson(STORAGE_RECENT_SEARCHES_KEY, recentSearches); renderRecentSearches();
}
function recordRecentTrackSearch(track) {
  const title = trackMetaCache[track.id]?.title || track.name.replace(/\.[^/.]+$/, "");
  recentSearches = [{ type: "track", label: title, trackId: track.id }, ...recentSearches.filter((x) => !(x.type === "track" && x.trackId === track.id))].slice(0, 6);
  saveJson(STORAGE_RECENT_SEARCHES_KEY, recentSearches); renderRecentSearches();
}
function recordRecentPlaylistSearch(pl) {
  recentSearches = [{ type: "playlist", label: pl.name, playlistId: pl.id }, ...recentSearches.filter((x) => !(x.type === "playlist" && x.playlistId === pl.id))].slice(0, 6);
  saveJson(STORAGE_RECENT_SEARCHES_KEY, recentSearches); renderRecentSearches();
}

function renderRecentSearches() {
  const wrap = $("recentSearchesList"), panel = $("recentSearchesPanel"); wrap.innerHTML = "";
  if (!recentSearches.length) { panel.classList.remove("open"); return; }
  panel.classList.add("open");
  recentSearches.forEach((item) => {
    const row = document.createElement("div"); row.className = "recent-search-item";
    let thumb = MUSIC_NOTE_SVG, sub = "Texto buscado";
    if (item.type === "track") { sub = "Canción"; const cover = trackMetaCache[item.trackId]?.cover; if (cover && cover !== DEFAULT_COVER) thumb = `<img src="${cover}" alt="" />`; }
    else if (item.type === "playlist") { sub = "Playlist"; const pl = playlists.find((p) => p.id === item.playlistId); if (pl) { const c = getPlaylistCover(pl); if (c.type === "img") thumb = `<img src="${c.src}" alt="" />`; } }
    row.innerHTML = `<div class="recent-search-meta"><div class="recent-search-thumb">${thumb}</div><div style="min-width:0;flex:1;"><div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(item.label)}</div><div style="font-size:0.74rem;color:var(--muted);">${sub}</div></div></div><span style="color:var(--muted);">›</span>`;
    row.onclick = () => {
      if (item.type === "query") { $("searchInput").value = item.value; renderSearchResults(item.value); }
      else if (item.type === "track") { activeQueue = [...allTracks]; playTrackById(item.trackId); }
      else if (item.type === "playlist") { switchTab("library"); openPlaylistDetail(item.playlistId); }
    };
    wrap.appendChild(row);
  });
}

function renderStatsScreen() {
  const totalPlays = statsData.totalPlays || 0, playsById = statsData.playsById || {};
  const uniquePlayed = Object.keys(playsById).length, coveragePct = allTracks.length ? Math.round((uniquePlayed / allTracks.length) * 100) : 0;
  const topTracks = Object.entries(playsById).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const artistCounts = {}, albumCounts = {};
  Object.entries(playsById).forEach(([id, count]) => {
    const m = trackMetaCache[id];
    if (m?.artist && m.artist !== "Google Drive" && m.artist !== "Artista desconocido") artistCounts[m.artist] = (artistCounts[m.artist] || 0) + count;
    if (m?.album) albumCounts[m.album] = (albumCounts[m.album] || 0) + count;
  });
  const topArtists = Object.entries(artistCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const topAlbums = Object.entries(albumCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const renderRankList = (title, entries, resolver) => {
    if (!entries.length) return `<div class="panel"><div style="font-weight:700;margin-bottom:6px;">${title}</div><div style="font-size:0.84rem;color:var(--muted);">Sin datos todavía.</div></div>`;
    return `<div class="panel"><div style="font-weight:700;margin-bottom:6px;">${title}</div>${entries.map(([k, v], i) => `<div class="stats-row"><span>${i + 1}. ${escapeHtml(resolver(k))}</span><strong style="color:var(--accent);">${v}</strong></div>`).join("")}</div>`;
  };
  $("statsScreenBody").innerHTML = `
    <div class="stats-grid-kpi"><div class="kpi-card"><div class="kpi-val">${totalPlays}</div><div class="kpi-label">Reproducciones</div></div><div class="kpi-card"><div class="kpi-val">${coveragePct}%</div><div class="kpi-label">Biblioteca escuchada</div></div></div>
    ${renderRankList("Top 5 canciones", topTracks, (id) => trackMetaCache[id]?.title || allTracks.find((t) => t.id === id)?.name.replace(/\.[^/.]+$/, "") || id)}
    ${renderRankList("Artistas más escuchados", topArtists, (a) => a)}
    ${renderRankList("Álbumes más escuchados", topAlbums, (a) => a)}
  `;
}

function togglePlay() {
  if (!audio.src) {
    if (!allTracks.length) { showToast("Conecta Drive primero"); return; }
    const baseQueue = activeQueue.length ? activeQueue : [...allTracks];
    const picked = baseQueue[Math.floor(Math.random() * baseQueue.length)];
    activeQueue = [picked, ...baseQueue.filter((t) => t.id !== picked.id)];
    isShuffle = true; $("shuffleBtn").classList.add("active"); playTrackById(picked.id); return;
  }
  audio.paused ? audio.play().catch(() => {}) : audio.pause();
}

function toggleShuffleQueue() {
  isShuffle = !isShuffle; $("shuffleBtn").classList.toggle("active", isShuffle);
  const source = activeQueue.length ? [...activeQueue] : [...allTracks]; if (!source.length) return;
  if (isShuffle) {
    const currentIdx = source.findIndex((t) => t.id === currentTrackId), currentTrack = currentIdx >= 0 ? source[currentIdx] : null;
    const rest = source.filter((_, idx) => idx !== currentIdx);
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    activeQueue = currentTrack ? [currentTrack, ...rest] : rest; showToast("Aleatorio activado (canción actual primera)");
  } else { activeQueue = [...allTracks]; showToast("Orden normal restaurado"); }
  refreshAllTrackLists();
  if (currentTrackId) scheduleSlidingWindowSync(currentTrackId);
}

function openQueueSheet() {
  let visibleLimit = QUEUE_BATCH_SIZE;
  openSheet(`
    <div style="display:flex;gap:8px;margin-bottom:10px;"><button type="button" class="pill-btn" id="shuffleQueueBtn">Mezclar resto</button><button type="button" class="pill-btn" id="resetQueueBtn">Restablecer carpeta</button></div>
    <div style="font-size:0.75rem;color:var(--muted);margin-bottom:8px;">Desliza a la izquierda para quitar · Arrastra el asa para reordenar</div>
    <div class="queue-scroll-area" id="queueScrollArea"><div id="queueItems"></div><button type="button" class="btn-ghost" id="loadMoreQueueBtn" style="width:100%;margin-top:8px;display:none;">Cargar más canciones</button></div>
  `, { title: "Cola de reproducción", subtitle: formatTrackCount(activeQueue.length) });

  const renderQ = () => {
    const sub = $("sheetContent").querySelector(".sheet-header-row > div:nth-child(2)");
    if (sub) sub.textContent = formatTrackCount(activeQueue.length);
    const wrap = $("queueItems"), moreBtn = $("loadMoreQueueBtn"); wrap.innerHTML = "";
    const slice = activeQueue.slice(0, visibleLimit);
    moreBtn.style.display = activeQueue.length > visibleLimit ? "block" : "none";
    moreBtn.textContent = `Cargar más (${activeQueue.length - visibleLimit} restantes)`;

    slice.forEach((track, idx) => {
      const meta = trackMetaCache[track.id], coverSrc = meta?.cover || DEFAULT_COVER;
      const rowWrap = document.createElement("div"); rowWrap.className = "queue-swipe-wrap" + (track.id === currentTrackId ? " current" : ""); rowWrap.dataset.index = String(idx);
      rowWrap.innerHTML = `<div class="queue-delete-bg">${TRASH_SVG}<span>Quitar</span></div><div class="queue-content"><img class="queue-thumb" src="${coverSrc}" alt="" /><div style="min-width:0;flex:1;cursor:pointer;"><div style="font-size:0.9rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(meta?.title || track.name.replace(/\.[^/.]+$/, ""))}</div><div style="font-size:0.74rem;color:var(--muted);">${escapeHtml(meta?.artist || "Drive")}</div></div><button type="button" class="queue-drag-handle" aria-label="Reordenar">${DRAG_SVG}</button></div>`;
      const content = rowWrap.querySelector(".queue-content");
      content.children[1].onclick = () => { playTrackById(track.id); closeSheet(); };

      let swipeStartX = 0, swipeStartY = 0, swipeDx = 0, swiping = false;
      content.addEventListener("pointerdown", (e) => { if (e.target.closest(".queue-drag-handle")) return; swiping = true; swipeStartX = e.clientX; swipeStartY = e.clientY; swipeDx = 0; rowWrap.classList.add("dragging"); });
      content.addEventListener("pointermove", (e) => { if (!swiping) return; const dx = e.clientX - swipeStartX, dy = e.clientY - swipeStartY; if (Math.abs(dy) > Math.abs(dx) && Math.abs(dx) < 12) return; swipeDx = Math.min(0, Math.max(-150, dx)); content.style.transform = `translateX(${swipeDx}px)`; });
      const finishSwipe = () => {
        if (!swiping) return; swiping = false; rowWrap.classList.remove("dragging");
        if (swipeDx <= -90) { const [removed] = activeQueue.splice(idx, 1); refreshAllTrackLists(); renderQ(); showToast(removed ? `"${removed.name.replace(/\.[^/.]+$/, "")}" eliminado de la cola` : "Eliminado de la cola"); }
        else content.style.transform = "";
      };
      content.addEventListener("pointerup", finishSwipe); content.addEventListener("pointercancel", finishSwipe);

      const handle = rowWrap.querySelector(".queue-drag-handle");
      handle.addEventListener("pointerdown", (e) => {
        e.preventDefault(); const originIndex = idx; rowWrap.classList.add("reorder-active");
        const onMove = (ev) => {
          const targetRow = Array.from(wrap.querySelectorAll(".queue-swipe-wrap")).find((r) => { const rect = r.getBoundingClientRect(); return ev.clientY >= rect.top && ev.clientY <= rect.bottom; });
          if (!targetRow) return; const targetIndex = Number(targetRow.dataset.index); if (targetIndex === originIndex) return;
          const [moved] = activeQueue.splice(originIndex, 1); activeQueue.splice(targetIndex, 0, moved); cleanup(); renderQ();
        };
        const cleanup = () => { rowWrap.classList.remove("reorder-active"); window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", cleanup); window.removeEventListener("pointercancel", cleanup); };
        window.addEventListener("pointermove", onMove); window.addEventListener("pointerup", cleanup, { once: true }); window.addEventListener("pointercancel", cleanup, { once: true });
      });
      wrap.appendChild(rowWrap);
    });
  };
  const scrollArea = $("queueScrollArea");
  scrollArea.onscroll = () => { if (scrollArea.scrollTop + scrollArea.clientHeight >= scrollArea.scrollHeight - 40 && visibleLimit < activeQueue.length) { visibleLimit = Math.min(activeQueue.length, visibleLimit + QUEUE_BATCH_SIZE); renderQ(); } };
  $("loadMoreQueueBtn").onclick = () => { visibleLimit = Math.min(activeQueue.length, visibleLimit + QUEUE_BATCH_SIZE); renderQ(); };
  renderQ();
  $("shuffleQueueBtn").onclick = () => {
    const currentIdx = activeQueue.findIndex((t) => t.id === currentTrackId), currentTrack = currentIdx >= 0 ? activeQueue[currentIdx] : null;
    const rest = activeQueue.filter((_, idx) => idx !== currentIdx);
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    activeQueue = currentTrack ? [currentTrack, ...rest] : rest; isShuffle = true; $("shuffleBtn").classList.add("active"); renderQ(); showToast("Cola mezclada manteniendo la canción actual");
  };
  $("resetQueueBtn").onclick = () => { activeQueue = [...allTracks]; visibleLimit = QUEUE_BATCH_SIZE; renderQ(); showToast("Cola restablecida"); };
}

function playNext(fromFade = false) {
  if (!fromFade) { clearInterval(fadeTimer); isFading = false; audio.volume = 1; }
  const src = getPlaybackSource();
  if (!src.length) { showToast("No hay canciones en la cola"); return; }
  const i = src.findIndex((t) => t.id === currentTrackId);
  const nextIndex = i >= 0 ? (i + 1) % src.length : 0;
  if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "playing";
  playTrackById(src[nextIndex].id);
}

function playPrev() {
  if (audio.currentTime > 3) { audio.currentTime = 0; audio.play().catch(() => {}); return; }
  const src = getPlaybackSource();
  if (!src.length) { showToast("No hay canciones en la cola"); return; }
  const i = src.findIndex((t) => t.id === currentTrackId);
  const prevIndex = i >= 0 ? (i - 1 + src.length) % src.length : 0;
  if ("mediaSession" in navigator) navigator.mediaSession.playbackState = "playing";
  playTrackById(src[prevIndex].id);
}

function openAudioOutputSheet() {
  let pickedNative = false;
  if (typeof audio.webkitShowPlaybackTargetPicker === "function") { try { audio.webkitShowPlaybackTargetPicker(); pickedNative = true; } catch (_) {} }
  openSheet(`<div class="sheet-option" style="cursor:default;"><span>Salida actual</span><span style="color:var(--accent);font-weight:700;">Este dispositivo</span></div><p style="font-size:0.82rem;color:var(--muted);margin:8px 0 0;">${pickedNative ? "Se ha solicitado el selector nativo del sistema." : "En Safari/iOS el cambio de ruta Bluetooth o altavoz se controla desde el Centro de control o AirPlay."}</p>`, { title: "Salida de audio" });
}

function artworkDataUrlToBlobUrl(dataUrl) {
  if (prevArtworkBlobUrl) { URL.revokeObjectURL(prevArtworkBlobUrl); prevArtworkBlobUrl = null; }
  prevArtworkBlobUrl = currentArtworkBlobUrl;
  currentArtworkBlobUrl = null;
  if (!dataUrl || !dataUrl.startsWith("data:")) return dataUrl || DEFAULT_COVER;
  try {
    const [header, b64] = dataUrl.split(",");
    const mime = header.match(/data:([^;]+);base64/)?.[1] || "image/jpeg";
    const binary = atob(b64), bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    currentArtworkBlobUrl = URL.createObjectURL(new Blob([bytes], { type: mime }));
    return currentArtworkBlobUrl;
  } catch (_) { return dataUrl; }
}

function updateMetadataUI(title, artist, album, coverUrl) {
  $("miniCover").src = coverUrl; $("fpCover").src = coverUrl;
  $("miniTitle").textContent = title; $("miniAlbum").textContent = album || artist;
  $("fpTitle").textContent = title; $("fpSubtitle").textContent = album ? `${artist} • ${album}` : artist;
  $("fpAlbumTop").textContent = album || "MI MÚSICA";
  applyDynamicCoverBg(coverUrl);
  if ("mediaSession" in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title, artist, album,
      artwork: [{ src: artworkDataUrlToBlobUrl(coverUrl), sizes: "512x512", type: "image/jpeg" }],
    });
    const safeSet = (action, fn) => { try { navigator.mediaSession.setActionHandler(action, fn); } catch (_) {} };
    safeSet("play", async () => {
      try {
        if (!audio.src && currentTrackId) { await playTrackById(currentTrackId); return; }
        await audio.play();
        navigator.mediaSession.playbackState = "playing";
      } catch (_) { if (currentTrackId) playTrackById(currentTrackId); }
    });
    safeSet("pause", () => { audio.pause(); navigator.mediaSession.playbackState = "paused"; });
    safeSet("previoustrack", () => { navigator.mediaSession.playbackState = "playing"; playPrev(); });
    safeSet("nexttrack", () => { navigator.mediaSession.playbackState = "playing"; playNext(); });
  }
}

function recordTrackPlay(trackId) { statsData.totalPlays = (statsData.totalPlays || 0) + 1; statsData.playsById[trackId] = (statsData.playsById[trackId] || 0) + 1; saveJson(STORAGE_STATS_KEY, statsData); renderStatsScreen(); }
function exportBackupJson() { const payload = { version: 1, exportedAt: new Date().toISOString(), theme: localStorage.getItem(STORAGE_THEME_KEY) || "green-spotify", favorites, playlists, recentPlaylistIds, recentSearches, eqState, playbackCfg, statsData }; const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }); const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = "mi-musica-backup.json"; a.click(); URL.revokeObjectURL(url); }
function importBackupJson(e) {
  const file = e.target.files?.[0]; if (!file) return; const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(String(r.result || "{}"));
      if (Array.isArray(d.favorites)) { favorites = d.favorites; saveJson(STORAGE_FAVS_KEY, favorites); }
      if (Array.isArray(d.playlists)) { playlists = d.playlists; saveJson(STORAGE_PLAYLISTS_KEY, playlists); }
      if (Array.isArray(d.recentPlaylistIds)) { recentPlaylistIds = d.recentPlaylistIds; saveJson(STORAGE_RECENT_PL_KEY, recentPlaylistIds); }
      if (Array.isArray(d.recentSearches)) { recentSearches = d.recentSearches; saveJson(STORAGE_RECENT_SEARCHES_KEY, recentSearches); }
      if (d.eqState) { eqState = d.eqState; saveJson(STORAGE_EQ_KEY, eqState); renderEqUI(); }
      if (d.playbackCfg) { playbackCfg = d.playbackCfg; saveJson(STORAGE_PLAYBACK_KEY, playbackCfg); renderPlaybackUI(); }
      if (d.statsData) { statsData = d.statsData; saveJson(STORAGE_STATS_KEY, statsData); renderStatsScreen(); }
      if (d.theme) applyTheme(d.theme);
      renderLibraryPlaylists(); renderRecentPlaylists(); renderRecentSearches(); updateLikedCount(); refreshAllTrackLists(); showToast("Copia importada");
    } catch (_) { showToast("JSON no válido"); }
  };
  r.readAsText(file); e.target.value = "";
}
function renderDiagInfo() {
  const withCover = Object.values(trackMetaCache).filter((m) => m?.cover && m.cover !== DEFAULT_COVER).length;
  $("diagInfo").textContent = `Pistas: ${allTracks.length} · Portadas: ${withCover} · Ventana activa: ${audioWindowCache.size}`;
}
function renderPlaybackUI() {
  $("crossfadeEnabled").checked = !!playbackCfg.crossfade; $("crossfadeSeconds").value = playbackCfg.crossfadeSec || 3; $("crossfadeVal").textContent = `${playbackCfg.crossfadeSec || 3} s`;
  $("waveEnabled").checked = !!playbackCfg.wave; $("dynamicBgEnabled").checked = !!playbackCfg.dynamicBg; $("waveBars").classList.toggle("enabled", !!playbackCfg.wave);
  $("crossfadeEnabled").onchange = () => { playbackCfg.crossfade = $("crossfadeEnabled").checked; saveJson(STORAGE_PLAYBACK_KEY, playbackCfg); };
  $("crossfadeSeconds").oninput = () => { playbackCfg.crossfadeSec = Number($("crossfadeSeconds").value); $("crossfadeVal").textContent = `${playbackCfg.crossfadeSec} s`; saveJson(STORAGE_PLAYBACK_KEY, playbackCfg); };
  $("waveEnabled").onchange = () => { playbackCfg.wave = $("waveEnabled").checked; saveJson(STORAGE_PLAYBACK_KEY, playbackCfg); $("waveBars").classList.toggle("enabled", !!playbackCfg.wave); if (playbackCfg.wave && !audio.paused) startWaveLoop(); else stopWaveLoop(); };
  $("dynamicBgEnabled").onchange = () => { playbackCfg.dynamicBg = $("dynamicBgEnabled").checked; saveJson(STORAGE_PLAYBACK_KEY, playbackCfg); applyDynamicCoverBg($("fpCover").src); };
}
function initWaveBars() { const w = $("waveBars"); w.innerHTML = ""; for (let i = 0; i < 24; i++) { const b = document.createElement("div"); b.className = "wave-bar"; w.appendChild(b); } }
function startWaveLoop() { stopWaveLoop(); if (!playbackCfg.wave) return; const bars = Array.from($("waveBars").children); waveTimer = setInterval(() => { bars.forEach((b, i) => { b.style.height = `${audio.paused ? 16 : 18 + Math.round(Math.abs(Math.sin(Date.now() * 0.008 + i * 0.6)) * 78)}%`; }); }, 110); }
function stopWaveLoop() { if (waveTimer) { clearInterval(waveTimer); waveTimer = null; } }
function applyDynamicCoverBg(coverUrl) {
  const fp = $("fullPlayer"); if (!playbackCfg.dynamicBg || !coverUrl || coverUrl === DEFAULT_COVER) { fp.style.removeProperty("--fp-bg"); return; }
  const img = new Image(); img.crossOrigin = "anonymous";
  img.onload = () => { try { const c = document.createElement("canvas"); c.width = 16; c.height = 16; const ctx = c.getContext("2d"); ctx.drawImage(img, 0, 0, 16, 16); const d = ctx.getImageData(8, 8, 1, 1).data; fp.style.setProperty("--fp-bg", `linear-gradient(180deg, rgba(${d[0]},${d[1]},${d[2]},0.62) 0%, #0a0a0a 72%)`); } catch (_) { fp.style.removeProperty("--fp-bg"); } };
  img.src = coverUrl;
}
function triggerCrossfadeNext() { if (isFading) return; isFading = true; const steps = 12, stepMs = Math.max(60, (playbackCfg.crossfadeSec * 1000) / steps); let s = 0; clearInterval(fadeTimer); fadeTimer = setInterval(() => { s++; audio.volume = Math.max(0.05, 1 - s / steps); if (s >= steps) { clearInterval(fadeTimer); playNext(true); } }, stepMs); }
function bindPressRipples() {
  if (ripplesBound) return; ripplesBound = true;
  const selector = ".icon-btn, .fav-quick, .pill-btn, .tab-btn, .btn-accent, .btn-ghost, .sheet-option, .chip-btn";
  document.addEventListener("pointerdown", (e) => {
    const target = e.target.closest(selector); if (!target) return;
    const rect = target.getBoundingClientRect(); const x = e.clientX ? e.clientX - rect.left : rect.width / 2, y = e.clientY ? e.clientY - rect.top : rect.height / 2;
    if (getComputedStyle(target).position === "static") target.style.position = "relative";
    const r = document.createElement("span"); r.className = "press-ripple";
    r.style.setProperty("--ripple-x", `${x}px`); r.style.setProperty("--ripple-y", `${y}px`);
    target.appendChild(r); r.addEventListener("animationend", () => r.remove(), { once: true });
  });
}
function openSheet(innerHtml, { title = "", subtitle = "" } = {}) {
  const sheet = $("sheetContent"); sheet.style.setProperty("--drag-x", "0px"); sheet.style.setProperty("--drag-y", "0px");
  sheet.innerHTML = `<div class="sheet-drag-handle" id="sheetDragHandle"><div class="drag-bar"></div><div class="sheet-header-row"><div style="font-weight:700;font-size:1.02rem;">${escapeHtml(title)}</div>${subtitle ? `<div style="font-size:0.82rem;color:var(--muted);margin-top:2px;">${escapeHtml(subtitle)}</div>` : ""}</div></div><div id="sheetBody">${innerHtml}</div>`;
  $("sheetBackdrop").classList.add("open"); bindSheetDrag(sheet);
}
function closeSheet() { $("sheetBackdrop").classList.remove("open"); const s = $("sheetContent"); s.style.setProperty("--drag-x", "0px"); s.style.setProperty("--drag-y", "0px"); }
function bindSheetDrag(sheet) {
  const handle = sheet.querySelector("#sheetDragHandle"); if (!handle) return;
  let dragging = false, sx = 0, sy = 0, cx = 0, cy = 0;
  const down = (e) => { dragging = true; const p = e.touches ? e.touches[0] : e; sx = p.clientX - cx; sy = p.clientY - cy; };
  const move = (e) => { if (!dragging) return; const p = e.touches ? e.touches[0] : e; cx = Math.max(-220, Math.min(220, p.clientX - sx)); cy = Math.max(-180, Math.min(180, p.clientY - sy)); sheet.style.setProperty("--drag-x", `${cx}px`); sheet.style.setProperty("--drag-y", `${cy}px`); };
  const up = () => { dragging = false; };
  handle.onmousedown = down; window.addEventListener("mousemove", move); window.addEventListener("mouseup", up, { once: true });
  handle.addEventListener("touchstart", down, { passive: true }); window.addEventListener("touchmove", move, { passive: true }); window.addEventListener("touchend", up, { once: true });
}
function closeDrawer() { $("drawer").classList.remove("open"); $("drawerBackdrop").classList.remove("open"); }
function switchTab(tab) {
  const titles = { home: "Inicio", search: "Buscar", radio: "Radio", library: "Biblioteca" };
  $("viewTitle").textContent = titles[tab] || "Inicio";
  document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  document.querySelectorAll(".section").forEach((s) => s.classList.toggle("active", s.id === `view-${tab}`));
  if (tab === "home") renderRecentPlaylists();
  if (tab === "search") { currentAlbumName = null; $("albumDetailView").style.display = "none"; $("statsScreenView").style.display = "none"; $("searchMainView").style.display = "block"; renderRecentSearches(); renderSearchResults($("searchInput").value); }
  if (tab === "library") { currentPlaylistId = null; $("playlistDetail").style.display = "none"; $("libraryMenu").style.display = "block"; renderLibraryPlaylists(); updateLikedCount(); }
}
function startRandomRadio() { if (!allTracks.length) return; isShuffle = true; $("shuffleBtn").classList.add("active"); activeQueue = [...allTracks].sort(() => Math.random() - 0.5); renderTrackList($("radioTrackList"), activeQueue, activeQueue); playTrackById(activeQueue[0].id); }
function getPlaylistCover(pl) { if (pl.cover) return { type: "img", src: pl.cover }; const lastCover = trackMetaCache[pl.tracks[pl.tracks.length - 1]]?.cover; if (lastCover && lastCover !== DEFAULT_COVER) return { type: "img", src: lastCover }; return { type: "icon" }; }
function recordRecentPlaylist(id) { recentPlaylistIds = [id, ...recentPlaylistIds.filter((x) => x !== id)].slice(0, 6); saveJson(STORAGE_RECENT_PL_KEY, recentPlaylistIds); renderRecentPlaylists(); }
function renderRecentPlaylists() {
  const grid = $("recentPlaylistsGrid"); grid.innerHTML = "";
  const entries = recentPlaylistIds.map((id) => (id === LIKED_PLAYLIST_ID ? { id: LIKED_PLAYLIST_ID, name: "Canciones que te gustan", isLiked: true } : playlists.find((p) => p.id === id))).filter(Boolean).slice(0, 6);
  if (!entries.length && favorites.length) entries.push({ id: LIKED_PLAYLIST_ID, name: "Canciones que te gustan", isLiked: true });
  if (!entries.length) { grid.innerHTML = `<div style="grid-column:1/-1;font-size:0.84rem;color:var(--muted);">Abre una playlist o añade favoritos para verlos aquí.</div>`; return; }
  entries.forEach((item) => {
    const card = document.createElement("div"); card.className = "recent-pl-card";
    let thumb = MUSIC_NOTE_SVG; if (item.isLiked) thumb = HEART_SVG; else { const c = getPlaylistCover(item); if (c.type === "img") thumb = `<img src="${c.src}" alt="" />`; }
    card.innerHTML = `<div class="recent-pl-thumb">${thumb}</div><div class="recent-pl-name">${escapeHtml(item.name)}</div>`;
    card.onclick = () => { switchTab("library"); if (item.isLiked) openLikedDetail(); else openPlaylistDetail(item.id); }; grid.appendChild(card);
  });
}
function openAddToPlaylistsSheet(trackId) {
  const track = allTracks.find((t) => t.id === trackId); const title = trackMetaCache[trackId]?.title || track?.name.replace(/\.[^/.]+$/, "") || "Canción";
  const selected = new Set(favorites); if (!selected.has(trackId)) selected.add(trackId);
  const selectedPlaylists = new Set(playlists.filter((pl) => pl.tracks.includes(trackId)).map((pl) => pl.id));
  openSheet(`<div id="multiSelectList"></div><div class="sheet-footer"><button type="button" class="btn-ghost" id="cancelMultiBtn">Cancelar</button><button type="button" class="btn-accent" id="confirmMultiBtn">Listo</button></div>`, { title: "Guardar en playlists", subtitle: title });
  const listEl = $("multiSelectList");
  const likedRow = document.createElement("div"); const isLiked = selected.has(trackId);
  likedRow.className = "picker-row" + (isLiked ? " checked" : ""); likedRow.dataset.checked = isLiked ? "1" : "0";
  likedRow.innerHTML = `<div class="picker-thumb">${HEART_SVG}</div><div style="min-width:0;flex:1;"><div style="font-weight:600;">Canciones que te gustan</div><div style="font-size:0.75rem;color:var(--muted);">${formatTrackCount(favorites.length)}</div></div><div class="check-square">${isLiked ? "✓" : ""}</div>`;
  likedRow.onclick = () => { const n = !(likedRow.dataset.checked === "1"); likedRow.dataset.checked = n ? "1" : "0"; likedRow.classList.toggle("checked", n); likedRow.querySelector(".check-square").textContent = n ? "✓" : ""; };
  listEl.appendChild(likedRow);
  playlists.forEach((pl) => {
    const chk = selectedPlaylists.has(pl.id), c = getPlaylistCover(pl), thumb = c.type === "img" ? `<img src="${c.src}" alt="" />` : MUSIC_NOTE_SVG;
    const row = document.createElement("div"); row.className = "picker-row" + (chk ? " checked" : ""); row.dataset.id = pl.id; row.dataset.checked = chk ? "1" : "0";
    row.innerHTML = `<div class="picker-thumb">${thumb}</div><div style="min-width:0;flex:1;"><div style="font-weight:600;">${escapeHtml(pl.name)}</div><div style="font-size:0.75rem;color:var(--muted);">${formatTrackCount(pl.tracks.length)}</div></div><div class="check-square">${chk ? "✓" : ""}</div>`;
    row.onclick = () => { const n = !(row.dataset.checked === "1"); row.dataset.checked = n ? "1" : "0"; row.classList.toggle("checked", n); row.querySelector(".check-square").textContent = n ? "✓" : ""; };
    listEl.appendChild(row);
  });
  $("cancelMultiBtn").onclick = closeSheet;
  $("confirmMultiBtn").onclick = () => {
    const wantLiked = likedRow.dataset.checked === "1";
    favorites = wantLiked ? Array.from(new Set([...favorites, trackId])) : favorites.filter((id) => id !== trackId);
    saveJson(STORAGE_FAVS_KEY, favorites); if (wantLiked) recordRecentPlaylist(LIKED_PLAYLIST_ID);
    listEl.querySelectorAll(".picker-row[data-id]").forEach((row) => {
      const pl = playlists.find((p) => p.id === row.dataset.id); if (!pl) return;
      const wantInPl = row.dataset.checked === "1"; if (wantInPl && !pl.tracks.includes(trackId)) pl.tracks.push(trackId); if (!wantInPl) pl.tracks = pl.tracks.filter((id) => id !== trackId);
    });
    saveJson(STORAGE_PLAYLISTS_KEY, playlists); updateLikedCount(); refreshAllTrackLists(); renderLibraryPlaylists(); renderRecentPlaylists();
    if (currentPlaylistId) renderPlaylistDetail(currentPlaylistId); closeSheet();
  };
}
function openCreatePlaylistSheet() {
  openSheet(`<input type="text" class="field" id="sheetPlaylistName" placeholder="Nombre de la playlist" /><input type="text" class="field" id="sheetPlaylistDesc" placeholder="Descripción (opcional)" /><label style="display:block;font-size:0.84rem;color:var(--muted);margin-bottom:6px;">Imagen de portada (opcional)</label><input type="file" class="field" id="sheetPlaylistCover" accept="image/*" /><div class="sheet-footer"><button type="button" class="btn-ghost" id="cancelCreatePlBtn">Cancelar</button><button type="button" class="btn-accent" id="sheetSavePlaylistBtn">Crear</button></div>`, { title: "Nueva playlist" });
  $("cancelCreatePlBtn").onclick = closeSheet;
  $("sheetSavePlaylistBtn").onclick = async () => {
    const name = $("sheetPlaylistName").value.trim(); if (!name) return;
    const cover = $("sheetPlaylistCover").files?.[0] ? await fileToCompressedDataUrl($("sheetPlaylistCover").files[0], 420) : "";
    const id = String(Date.now()); playlists.push({ id, name, description: $("sheetPlaylistDesc").value.trim(), cover, tracks: [] });
    saveJson(STORAGE_PLAYLISTS_KEY, playlists); renderLibraryPlaylists(); closeSheet(); openPlaylistDetail(id);
  };
}
function openEditPlaylistSheet(id) {
  const pl = playlists.find((p) => p.id === id); if (!pl) return;
  openSheet(`<input type="text" class="field" id="editPlName" value="${escapeHtml(pl.name)}" placeholder="Nombre" /><input type="text" class="field" id="editPlDesc" value="${escapeHtml(pl.description || "")}" placeholder="Descripción" /><div class="sheet-footer"><button type="button" class="btn-ghost" id="cancelEditPlBtn">Cancelar</button><button type="button" class="btn-accent" id="savePlEditBtn">Listo</button></div>`, { title: "Editar playlist" });
  $("cancelEditPlBtn").onclick = closeSheet;
  $("savePlEditBtn").onclick = () => { const n = $("editPlName").value.trim(); if (n) pl.name = n; pl.description = $("editPlDesc").value.trim(); saveJson(STORAGE_PLAYLISTS_KEY, playlists); renderPlaylistDetail(pl.id); renderLibraryPlaylists(); renderRecentPlaylists(); closeSheet(); };
}
function openPlaylistOptionsSheet(id) {
  const pl = playlists.find((p) => p.id === id); if (!pl) return; openSheet(`<div id="plOptsList"></div>`, { title: pl.name }); const wrap = $("plOptsList");
  const add = document.createElement("button"); add.className = "sheet-option"; add.innerHTML = `<span>Añadir canciones</span><span>+</span>`; add.onclick = () => openAddTracksPicker(id);
  const edit = document.createElement("button"); edit.className = "sheet-option"; edit.innerHTML = `<span>Editar nombre y descripción</span><span>✎</span>`; edit.onclick = () => openEditPlaylistSheet(id);
  const photo = document.createElement("button"); photo.className = "sheet-option"; photo.innerHTML = `<span>${pl.cover ? "Cambiar foto" : "Elegir foto"}</span><span>🖼</span>`; photo.onclick = () => { closeSheet(); $("plCoverFileInput").click(); };
  const clear = document.createElement("button"); clear.className = "sheet-option"; clear.innerHTML = `<span>Quitar foto (usar canción o icono)</span><span>×</span>`; clear.onclick = () => { pl.cover = ""; saveJson(STORAGE_PLAYLISTS_KEY, playlists); renderPlaylistDetail(id); renderLibraryPlaylists(); renderRecentPlaylists(); closeSheet(); };
  wrap.append(add, edit, photo, clear);
}
function openAddTracksPicker(playlistId) {
  const pl = playlists.find((p) => p.id === playlistId); if (!pl) return; const draft = new Set(pl.tracks);
  openSheet(`<input type="text" class="field" id="pickerSearch" placeholder="Buscar por canción, artista o álbum..." /><div id="pickerList"></div><div class="sheet-footer"><button type="button" class="btn-ghost" id="cancelPickerBtn">Cancelar</button><button type="button" class="btn-accent" id="savePickerBtn">Listo</button></div>`, { title: `Añadir a ${pl.name}` });
  const renderPicker = (q = "") => {
    const query = q.toLowerCase().trim(), wrap = $("pickerList"); wrap.innerHTML = "";
    allTracks.filter((t) => { const m = trackMetaCache[t.id] || {}; return !query || `${t.name} ${m.title || ""} ${m.artist || ""} ${m.album || ""}`.toLowerCase().includes(query); }).forEach((track) => {
      const chk = draft.has(track.id), m = trackMetaCache[track.id] || {};
      const row = document.createElement("div"); row.className = "picker-row" + (chk ? " checked" : "");
      row.innerHTML = `<div style="min-width:0;flex:1;"><div style="font-size:0.92rem;font-weight:600;">${escapeHtml(m.title || track.name.replace(/\.[^/.]+$/, ""))}</div><div style="font-size:0.76rem;color:var(--muted);">${escapeHtml(m.artist || "Biblioteca Drive")}</div></div><div class="check-square">${chk ? "✓" : ""}</div>`;
      row.onclick = () => { if (draft.has(track.id)) draft.delete(track.id); else draft.add(track.id); renderPicker($("pickerSearch").value); }; wrap.appendChild(row);
    });
  };
  renderPicker(""); $("pickerSearch").oninput = (e) => renderPicker(e.target.value);
  $("cancelPickerBtn").onclick = closeSheet; $("savePickerBtn").onclick = () => { pl.tracks = Array.from(draft); saveJson(STORAGE_PLAYLISTS_KEY, playlists); renderPlaylistDetail(pl.id); renderLibraryPlaylists(); renderRecentPlaylists(); closeSheet(); };
}
function updateLikedCount() { $("likedCountSub").textContent = formatTrackCount(favorites.length); }
function renderLibraryPlaylists() {
  const wrap = $("libraryPlaylistsList"); wrap.innerHTML = "";
  playlists.forEach((pl) => {
    const c = getPlaylistCover(pl), thumb = c.type === "img" ? `<img src="${c.src}" alt="" />` : MUSIC_NOTE_SVG;
    const row = document.createElement("div"); row.className = "library-row";
    row.innerHTML = `<div class="library-thumb">${thumb}</div><div class="library-meta"><div class="library-title">${escapeHtml(pl.name)}</div><div class="library-sub">${formatTrackCount(pl.tracks.length)}</div></div>`;
    row.onclick = () => { recordRecentPlaylistSearch(pl); openPlaylistDetail(pl.id); }; wrap.appendChild(row);
  });
}
function openPlaylistDetail(id) { const pl = playlists.find((p) => p.id === id); if (!pl) return; currentPlaylistId = id; recordRecentPlaylist(id); $("libraryMenu").style.display = "none"; $("playlistDetail").style.display = "block"; $("plTopbarActions").style.display = "flex"; $("plHeroBtns").style.display = "flex"; renderPlaylistDetail(id); }
function openLikedDetail() { currentPlaylistId = null; recordRecentPlaylist(LIKED_PLAYLIST_ID); $("libraryMenu").style.display = "none"; $("playlistDetail").style.display = "block"; $("plTopbarActions").style.display = "none"; $("plHeroBtns").style.display = "none"; $("plHeroCover").innerHTML = HEART_SVG; $("plHeroTitle").textContent = "Canciones que te gustan"; $("plHeroDesc").textContent = formatTrackCount(favorites.length); const tracks = allTracks.filter((t) => favorites.includes(t.id)); renderTrackList($("playlistTracksList"), tracks, tracks); }
function renderPlaylistDetail(id) {
  const pl = playlists.find((p) => p.id === id);
  if (!pl) return;
  const c = getPlaylistCover(pl);
  $("plHeroCover").innerHTML = c.type === "img" ? `<img src="${c.src}" alt="" />` : MUSIC_NOTE_SVG;
  $("plHeroTitle").textContent = pl.name;
  const tracks = pl.tracks.map((tid) => allTracks.find((t) => t.id === tid)).filter(Boolean);
  const missingCount = pl.tracks.length - tracks.length;
  const baseDesc = pl.description || formatTrackCount(pl.tracks.length);
  $("plHeroDesc").textContent = missingCount > 0
    ? `${baseDesc} · ${missingCount} no ${missingCount === 1 ? "disponible" : "disponibles"} en Drive`
    : baseDesc;
  $("plCoverBtnLabel").textContent = pl.cover ? "Cambiar foto" : "Elegir foto";

  const btnsWrap = $("plHeroBtns");
  let cleanBtn = $("plCleanMissingBtn");
  if (missingCount > 0) {
    if (!cleanBtn) {
      cleanBtn = document.createElement("button");
      cleanBtn.type = "button";
      cleanBtn.id = "plCleanMissingBtn";
      cleanBtn.className = "pill-btn";
      cleanBtn.textContent = "Limpiar no disponibles";
      btnsWrap.appendChild(cleanBtn);
    }
    cleanBtn.onclick = () => cleanMissingTracksInPlaylist(pl.id);
  } else if (cleanBtn) {
    cleanBtn.remove();
  }

  renderTrackList($("playlistTracksList"), tracks, tracks, { playlistId: pl.id });
}
function setupVoiceSearch() { const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return ($("micBtn").style.opacity = "0.35"); speechRecognition = new SR(); speechRecognition.lang = "es-ES"; speechRecognition.onresult = (e) => { const t = e.results?.[0]?.[0]?.transcript || ""; $("searchInput").value = t; renderSearchResults(t); if (t.trim()) recordSearchQuery(t.trim()); }; speechRecognition.onend = () => $("micBtn").classList.remove("listening"); $("micBtn").onclick = () => { try { $("micBtn").classList.add("listening"); speechRecognition.start(); } catch (_) { $("micBtn").classList.remove("listening"); } }; }
function renderSearchResults(query) {
  const q = (query || "").toLowerCase().trim();
  renderSearchAlbums(q);
  const matches = allTracks.filter((t) => {
    const m = trackMetaCache[t.id] || {};
    if (searchFilterMode === "favorites" && !favorites.includes(t.id)) return false;
    if (searchFilterMode === "tagged" && (!m.artist || m.artist === "Google Drive" || m.artist === "Artista desconocido")) return false;
    if (searchFilterMode === "untagged" && m.artist && m.artist !== "Google Drive" && m.artist !== "Artista desconocido") return false;
    return !q || `${t.name} ${m.title || ""} ${m.artist || ""} ${m.album || ""}`.toLowerCase().includes(q);
  });
  renderTrackList($("searchTrackList"), matches, matches, { recordSearchTrack: true });
}
function fileToCompressedDataUrl(file, maxSize) { return new Promise((resolve) => { const r = new FileReader(); r.onload = () => { const img = new Image(); img.onload = () => { const c = document.createElement("canvas"); const s = Math.min(1, maxSize / Math.max(img.width, img.height)); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); resolve(c.toDataURL("image/jpeg", 0.8)); }; img.src = r.result; }; r.readAsDataURL(file); }); }
function renderThemePalette() { const p = $("themePalette"); p.innerHTML = ""; const cur = localStorage.getItem(STORAGE_THEME_KEY) || "green-spotify"; THEMES.forEach((t) => { const b = document.createElement("button"); b.type = "button"; b.className = "theme-swatch-btn" + (t.id === cur ? " active" : ""); b.dataset.theme = t.id; b.style.setProperty("--swatch-color", t.color); b.onclick = () => applyTheme(t.id); p.appendChild(b); }); }
function applyTheme(theme) { const v = THEMES.some((t) => t.id === theme) ? theme : "green-spotify"; document.documentElement.setAttribute("data-theme", v); localStorage.setItem(STORAGE_THEME_KEY, v); document.querySelectorAll(".theme-swatch-btn").forEach((b) => b.classList.toggle("active", b.dataset.theme === v)); }
function saveToken(token, expSec = 3600) { accessToken = token; localStorage.setItem(STORAGE_TOKEN_KEY, token); localStorage.setItem(STORAGE_EXP_KEY, String(Date.now() + Math.max(60, Number(expSec) - 60) * 1000)); }
function clearSavedToken() { accessToken = null; localStorage.removeItem(STORAGE_TOKEN_KEY); localStorage.removeItem(STORAGE_EXP_KEY); }
function getValidSavedToken() { const t = localStorage.getItem(STORAGE_TOKEN_KEY), exp = Number(localStorage.getItem(STORAGE_EXP_KEY) || 0); return t && Date.now() < exp ? t : null; }
function setPlayIcons(p) { const s = p ? PAUSE_SVG : PLAY_SVG; $("playPauseBtn").innerHTML = s; $("miniPlayBtn").innerHTML = s; }

async function listAudioFilesInFolder(folderId, depth = 0, maxDepth = 2) {
  const collected = [];
  const audioQuery = `'${folderId}' in parents and trashed = false and (mimeType contains 'audio/' or name contains '.mp3' or name contains '.m4a' or name contains '.flac' or name contains '.ogg' or name contains '.opus' or name contains '.wav')`;

  let pageToken = "";
  do {
    const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(audioQuery)}&fields=nextPageToken,files(id,name,mimeType,createdTime)&pageSize=500${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ""}`;
    const audioRes = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (audioRes.status === 401) return { unauthorized: true, files: [], status: 401 };
    if (!audioRes.ok) return { unauthorized: false, files: collected, status: audioRes.status };
    const audioData = await audioRes.json();
    collected.push(...(audioData.files || []));
    pageToken = audioData.nextPageToken || "";
  } while (pageToken);

  if (depth < maxDepth) {
    const folderQuery = `'${folderId}' in parents and trashed = false and mimeType = 'application/vnd.google-apps.folder'`;
    const folderRes = await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(folderQuery)}&fields=files(id,name)&pageSize=200`, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (folderRes.ok) {
      for (const sub of ((await folderRes.json()).files || [])) {
        const subResult = await listAudioFilesInFolder(sub.id, depth + 1, maxDepth);
        if (subResult.unauthorized) return { unauthorized: true, files: [], status: 401 };
        collected.push(...subResult.files);
      }
    }
  }
  return { unauthorized: false, files: collected, status: 200 };
}

async function loadTracks() {
  $("status").textContent = "Cargando canciones y carpetas de álbumes...";
  try {
    const { unauthorized, files, status } = await listAudioFilesInFolder(FOLDER_ID, 0, 2);
    if (unauthorized) {
      clearSavedToken();
      $("loginBtn").style.display = "inline-block";
      $("status").textContent = "Sesión caducada. Pulsa Conectar Drive.";
      return;
    }
    if (status && status !== 200 && !files.length) {
      $("status").textContent = `Error de Drive (${status}) al listar canciones.`;
      return;
    }
    const uniqueById = new Map();
    files.forEach((f) => uniqueById.set(f.id, f));
    allTracks = Array.from(uniqueById.values()).sort((a, b) => a.name.localeCompare(b.name));
    recentUploads = [...allTracks].sort((a, b) => (b.createdTime || "").localeCompare(a.createdTime || ""));
    activeQueue = [...allTracks];

    repairStoredReferences();

    $("status").textContent = formatTrackCount(allTracks.length) + " en tu biblioteca";
    refreshAllTrackLists(); renderLibraryPlaylists(); renderRecentPlaylists(); renderStatsScreen(); renderDiagInfo(); updateLikedCount();

    // Escaneo suave de cabeceras para completar álbumes sin bloquear el arranque
    setTimeout(() => {
      scanAlbumHeaders(recentUploads, { maxItems: 50, pauseAudioPriority: true });
    }, 1200);
  } catch (err) {
    $("status").textContent = `Error cargando biblioteca: ${err.message}`;
  }
}

function saveTextMetaCache() {
  const slim = {};
  Object.entries(trackMetaCache).forEach(([id, m]) => { if (m) slim[id] = { title: m.title || "", artist: m.artist || "", album: m.album || "", trackNo: m.trackNo ?? 999 }; });
  saveJson(STORAGE_META_CACHE_KEY, slim);
}

function refreshAllTrackLists() { renderTrackList($("recentUploadsList"), recentUploads, recentUploads); renderTrackList($("radioTrackList"), activeQueue, activeQueue); renderSearchResults($("searchInput").value); if (currentAlbumName) openAlbumDetail(currentAlbumName); }

function renderTrackList(container, list, queueSource, opts = {}) {
  container.innerHTML = "";
  list.forEach((track, i) => {
    const li = document.createElement("li"); li.className = "track-item" + (track.id === currentTrackId ? " active" : "");
    const idx = document.createElement("span"); idx.className = "track-index"; idx.textContent = track.id === currentTrackId ? "♪" : i + 1;

    const m = trackMetaCache[track.id];
    const thumb = document.createElement("img");
    thumb.className = "queue-thumb";
    thumb.src = (m?.cover && m.cover !== DEFAULT_COVER) ? m.cover : DEFAULT_COVER;
    thumb.alt = "";

    const metaDiv = document.createElement("div"); metaDiv.className = "track-meta";
    metaDiv.innerHTML = `<div class="track-title">${escapeHtml(m?.title || track.name.replace(/\.[^/.]+$/, ""))}</div>` + (m?.artist ? `<div class="track-sub">${escapeHtml(m.artist)}</div>` : "");
    const btn = document.createElement("button");
    if (opts.playlistId) { btn.className = "fav-quick"; btn.textContent = "×"; btn.onclick = (e) => { e.stopPropagation(); const pl = playlists.find((p) => p.id === opts.playlistId); if (!pl) return; pl.tracks = pl.tracks.filter((x) => x !== track.id); saveJson(STORAGE_PLAYLISTS_KEY, playlists); renderPlaylistDetail(pl.id); renderLibraryPlaylists(); renderRecentPlaylists(); }; }
    else { const isFav = favorites.includes(track.id); btn.className = "fav-quick" + (isFav ? " active" : ""); btn.textContent = isFav ? "♥" : "+"; btn.onclick = (e) => { e.stopPropagation(); openAddToPlaylistsSheet(track.id); }; }
    li.append(idx, thumb, metaDiv, btn);
    li.onclick = () => { if (opts.recordSearchTrack) recordRecentTrackSearch(track); activeQueue = [...queueSource]; playTrackById(track.id); };
    container.appendChild(li);
  });
}

function renderEqUI() {
  $("eqEnabled").checked = !!eqState.enabled; $("eqPresetSelect").value = EQ_PRESETS[eqState.preset] ? eqState.preset : "custom";
  $("eqEnabled").onchange = () => {
    eqState.enabled = $("eqEnabled").checked;
    saveJson(STORAGE_EQ_KEY, eqState);
    if (eqState.enabled) {
      setupEqAudio();
    } else if (audioCtx && isIosDevice()) {
      showToast("En iOS, recarga la app para soltar el audio en segundo plano");
    } else {
      setupEqAudio();
    }
  };
  $("eqPresetSelect").onchange = () => { const k = $("eqPresetSelect").value; if (!EQ_PRESETS[k]) return; eqState.preset = k; eqState.gains = [...EQ_PRESETS[k]]; saveJson(STORAGE_EQ_KEY, eqState); renderEqUI(); setupEqAudio(); };
  const bandsEl = $("eqBands"); bandsEl.innerHTML = "";
  EQ_FREQS.forEach((freq, i) => {
    const wrap = document.createElement("div"); wrap.className = "eq-band"; const val = eqState.gains[i] ?? 0;
    wrap.innerHTML = `<div class="eq-head"><span>${freq >= 1000 ? freq / 1000 + " kHz" : freq + " Hz"}</span><span id="eqVal${i}">${val} dB</span></div>`;
    const slider = document.createElement("input"); slider.type = "range"; slider.min = -12; slider.max = 12; slider.step = 1; slider.value = val;
    slider.oninput = () => { eqState.gains[i] = Number(slider.value); eqState.preset = "custom"; $("eqPresetSelect").value = "custom"; $(`eqVal${i}`).textContent = `${slider.value} dB`; saveJson(STORAGE_EQ_KEY, eqState); if (eqFilters[i]) eqFilters[i].gain.value = eqState.enabled ? eqState.gains[i] : 0; };
    wrap.appendChild(slider); bandsEl.appendChild(wrap);
  });
  $("eqResetBtn").onclick = () => { eqState.preset = "flat"; eqState.gains = [...EQ_PRESETS.flat]; saveJson(STORAGE_EQ_KEY, eqState); renderEqUI(); setupEqAudio(); };
}

function setupEqAudio() {
  if (!eqState.enabled) {
    if (audioCtx && audioCtx.state === "running") audioCtx.suspend().catch(() => {});
    return;
  }
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext; audioCtx = new Ctx(); mediaSource = audioCtx.createMediaElementSource(audio);
      eqFilters = EQ_FREQS.map((freq, i) => { const f = audioCtx.createBiquadFilter(); f.type = i === 0 ? "lowshelf" : i === EQ_FREQS.length - 1 ? "highshelf" : "peaking"; f.frequency.value = freq; f.Q.value = 1; return f; });
      let node = mediaSource; eqFilters.forEach((f) => { node.connect(f); node = f; }); node.connect(audioCtx.destination);
    }
    if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    eqFilters.forEach((f, i) => { f.gain.value = eqState.gains[i] || 0; });
  } catch (_) {}
}

function inferAudioMime(track) { if (track.mimeType && track.mimeType.startsWith("audio/")) return track.mimeType; const n = track.name.toLowerCase(); if (n.endsWith(".m4a") || n.endsWith(".aac")) return "audio/mp4"; if (n.endsWith(".flac")) return "audio/flac"; return "audio/mpeg"; }

async function playTrackById(id) {
  const track = allTracks.find((t) => t.id === id);
  if (!track) {
    showToast("Conecta Drive para cargar la biblioteca");
    return;
  }
  clearInterval(fadeTimer); isFading = false; audio.volume = 1; currentTrackId = track.id; recordTrackPlay(track.id);
  const cached = trackMetaCache[track.id];
  const fallback = track.name.replace(/\.[^/.]+$/, "");
  updateMetadataUI(cached?.title || fallback, cached?.artist || "Cargando...", cached?.album || "", cached?.cover || DEFAULT_COVER);
  refreshAllTrackLists();

  try {
    const url = await fetchTrackBlobUrl(track);
    if (!url) {
      updateMetadataUI(fallback, "No se pudo cargar desde Drive", "", DEFAULT_COVER);
      return;
    }
    audio.src = url;
    audio.load();
    await audio.play();
    if (eqState.enabled) setupEqAudio();
    scheduleSlidingWindowSync(track.id);
  } catch (err) {
    updateMetadataUI(fallback, `Error: ${err.message}`, "", DEFAULT_COVER);
  }
}

function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m])); }
function formatTime(sec) { const m = Math.floor(sec / 60), s = Math.floor(sec % 60); return `${m}:${s < 10 ? "0" : ""}${s}`; }