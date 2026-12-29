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

const LIKED_PLAYLIST_ID = "__liked__";
const EQ_FREQS = [60, 230, 910, 3600, 14000];
const EQ_PRESETS = {
  flat: [0, 0, 0, 0, 0],
  rock: [4, 1, -1, 3, 4],
  bass: [6, 3, 0, 0, 1],
  treble: [-1, 0, 1, 4, 6],
  vocal: [-2, 1, 4, 3, 1],
};

const PLAY_SVG = `<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>`;
const PAUSE_SVG = `<svg viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>`;
const MUSIC_NOTE_SVG = `<svg viewBox="0 0 24 24"><path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></svg>`;
const HEART_SVG = `<svg viewBox="0 0 24 24"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`;
const DEFAULT_COVER = "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><rect width="300" height="300" fill="#222"/><path d="M180 70v105.5c-5.9-3.4-12.7-5.5-20-5.5-22.1 0-40 17.9-40 40s17.9 40 40 40 40-17.9 40-40V110h40V70h-60z" fill="#555"/></svg>`
);
const DEFAULT_AVATAR = "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#27272a"/><circle cx="60" cy="46" r="22" fill="#a1a1aa"/><path d="M22 108c4-22 22-34 38-34s34 12 38 34" fill="#a1a1aa"/></svg>`
);

const THEMES = [
  { id: "green-spotify", color: "#1db954" }, { id: "green-mint", color: "#34d399" },
  { id: "green-lime", color: "#a3e635" }, { id: "green-forest", color: "#15803d" },
  { id: "teal", color: "#14b8a6" }, { id: "cyan", color: "#06b6d4" },
  { id: "blue-sky", color: "#38bdf8" }, { id: "blue-royal", color: "#3b82f6" },
  { id: "indigo", color: "#6366f1" }, { id: "purple", color: "#a855f7" },
  { id: "pink", color: "#ec4899" }, { id: "rose", color: "#fb7185" },
  { id: "red-crimson", color: "#ef4444" }, { id: "orange", color: "#f97316" },
  { id: "amber", color: "#f59e0b" }, { id: "yellow", color: "#eab308" },
  { id: "brown", color: "#b45309" }, { id: "slate", color: "#64748b" },
  { id: "silver", color: "#cbd5e1" }, { id: "white", color: "#f8fafc" },
];

let tokenClient, accessToken = null;
let allTracks = [], recentUploads = [], activeQueue = [];
let trackMetaCache = loadJson(STORAGE_META_CACHE_KEY, {});
let currentTrackId = null, currentBlobUrl = null;
let isShuffle = false, isRepeat = false;
let currentPlaylistId = null;
let searchFilterMode = "all";

let favorites = loadJson(STORAGE_FAVS_KEY, []);
let playlists = loadJson(STORAGE_PLAYLISTS_KEY, []);
let recentPlaylistIds = loadJson(STORAGE_RECENT_PL_KEY, []);
let statsData = loadJson(STORAGE_STATS_KEY, { totalPlays: 0, playsById: {} });
let eqState = loadJson(STORAGE_EQ_KEY, { enabled: false, preset: "flat", gains: [0, 0, 0, 0, 0] });
let playbackCfg = loadJson(STORAGE_PLAYBACK_KEY, { crossfade: false, crossfadeSec: 3, wave: false, dynamicBg: false });

let fadeTimer = null, isFading = false;
let audioCtx = null, mediaSource = null, eqFilters = [], waveTimer = null;
let speechRecognition = null, ripplesBound = false;

const $ = (id) => document.getElementById(id);
const audio = $("audio");

function loadJson(key, fallback) { try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; } catch (_) { return fallback; } }
function saveJson(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {} }
function formatTrackCount(n) { return `${n} ${n === 1 ? "canción" : "canciones"}`; }

window.onload = async () => {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
  $("miniCover").src = DEFAULT_COVER; $("fpCover").src = DEFAULT_COVER;
  setPlayIcons(false); initWaveBars();

  const savedAvatar = localStorage.getItem(STORAGE_AVATAR_KEY) || DEFAULT_AVATAR;
  $("headerAvatarImg").src = savedAvatar; $("drawerAvatarImg").src = savedAvatar;

  renderThemePalette();
  applyTheme(localStorage.getItem(STORAGE_THEME_KEY) || "green-spotify");
  renderPlaybackUI(); renderEqUI(); renderStatsUI(); renderDiagInfo();
  renderRecentPlaylists(); renderLibraryPlaylists(); updateLikedCount();

  const initOAuth = () => {
    if (!window.google?.accounts?.oauth2) return setTimeout(initOAuth, 150);
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID, scope: SCOPES,
      callback: async (res) => {
        if (res.error) return ($("status").textContent = "Error: " + res.error);
        saveToken(res.access_token, res.expires_in);
        $("loginBtn").style.display = "none";
        await loadTracks();
      },
    });
  };
  initOAuth();
  bindEvents();

  const savedToken = getValidSavedToken();
  if (savedToken) { accessToken = savedToken; $("loginBtn").style.display = "none"; await loadTracks(); }
};

function bindEvents() {
  bindPressRipples();
  $("loginBtn").onclick = () => tokenClient?.requestAccessToken({ prompt: "" });
  $("clearSessionBtn").onclick = () => { clearSavedToken(); $("loginBtn").style.display = "inline-block"; $("status").textContent = "Sesión cerrada."; };

  $("avatarBtn").onclick = () => { $("drawer").classList.add("open"); $("drawerBackdrop").classList.add("open"); };
  $("drawerBackdrop").onclick = closeDrawer;

  $("themesAccordionBtn").onclick = () => $("themesAccordion").classList.toggle("open");
  $("playbackAccordionBtn").onclick = () => $("playbackAccordion").classList.toggle("open");
  $("eqAccordionBtn").onclick = () => $("eqAccordion").classList.toggle("open");
  $("backupAccordionBtn").onclick = () => { renderDiagInfo(); $("backupAccordion").classList.toggle("open"); };
  $("statsAccordionBtn").onclick = () => { renderStatsUI(); $("statsAccordion").classList.toggle("open"); };

  $("exportBackupBtn").onclick = exportBackupJson;
  $("importBackupInput").onchange = importBackupJson;
  $("rescanMetaBtn").onclick = () => {
    Object.keys(trackMetaCache).forEach((id) => { delete trackMetaCache[id].artist; });
    prefetchTracksMetadata(recentUploads, 2);
  };

  $("avatarFileInput").onchange = async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    const dataUrl = await fileToCompressedDataUrl(file, 220);
    localStorage.setItem(STORAGE_AVATAR_KEY, dataUrl);
    $("headerAvatarImg").src = dataUrl; $("drawerAvatarImg").src = dataUrl;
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
    pl.cover = await fileToCompressedDataUrl(file, 420);
    saveJson(STORAGE_PLAYLISTS_KEY, playlists);
    renderPlaylistDetail(pl.id); renderLibraryPlaylists(); renderRecentPlaylists(); e.target.value = "";
  };

  $("searchInput").oninput = () => renderSearchResults($("searchInput").value);
  document.querySelectorAll("#searchFilterChips .chip-btn").forEach((btn) => {
    btn.onclick = () => {
      searchFilterMode = btn.dataset.filter;
      document.querySelectorAll("#searchFilterChips .chip-btn").forEach((b) => b.classList.toggle("active", b === btn));
      renderSearchResults($("searchInput").value);
    };
  });
  setupVoiceSearch();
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

  $("playPauseBtn").onclick = togglePlay;
  $("prevBtn").onclick = playPrev;
  $("nextBtn").onclick = playNext;
  $("shuffleBtn").onclick = () => { isShuffle = !isShuffle; $("shuffleBtn").classList.toggle("active", isShuffle); };
  $("repeatBtn").onclick = () => { isRepeat = !isRepeat; $("repeatBtn").classList.toggle("active", isRepeat); };

  audio.onplay = () => { setPlayIcons(true); startWaveLoop(); };
  audio.onpause = () => { setPlayIcons(false); stopWaveLoop(); };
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
}

function openAudioOutputSheet() {
  let pickedNative = false;
  if (typeof audio.webkitShowPlaybackTargetPicker === "function") {
    try { audio.webkitShowPlaybackTargetPicker(); pickedNative = true; } catch (_) {}
  }
  openSheet(`
    <div class="sheet-option" style="cursor:default;">
      <span>Salida actual</span>
      <span style="color:var(--accent);font-weight:700;">Este dispositivo</span>
    </div>
    <p style="font-size:0.82rem;color:var(--muted);margin:8px 0 0;">
      ${pickedNative
        ? "Se ha solicitado el selector nativo de AirPlay/dispositivos del sistema."
        : "En iOS/Safari, para cambiar entre altavoz o Bluetooth usa el Centro de control o AirPlay del sistema."}
    </p>
  `, { title: "Salida de audio" });
}

function recordTrackPlay(trackId) {
  statsData.totalPlays = (statsData.totalPlays || 0) + 1;
  statsData.playsById[trackId] = (statsData.playsById[trackId] || 0) + 1;
  saveJson(STORAGE_STATS_KEY, statsData);
  renderStatsUI();
}

function renderStatsUI() {
  const top = Object.entries(statsData.playsById || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  let rowsHtml = `<div class="stats-row"><span>Reproducciones totales</span><strong>${statsData.totalPlays || 0}</strong></div>`;
  if (!top.length) {
    rowsHtml += `<div class="stats-row"><span style="color:var(--muted);">Aún no hay reproducciones registradas.</span></div>`;
  } else {
    top.forEach(([id, count], i) => {
      const track = allTracks.find((t) => t.id === id);
      const name = trackMetaCache[id]?.title || track?.name.replace(/\.[^/.]+$/, "") || id;
      rowsHtml += `<div class="stats-row"><span>${i + 1}. ${escapeHtml(name)}</span><strong style="color:var(--accent);">${count}</strong></div>`;
    });
  }
  $("statsBody").innerHTML = rowsHtml;
}

function exportBackupJson() {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    theme: localStorage.getItem(STORAGE_THEME_KEY) || "green-spotify",
    favorites,
    playlists,
    recentPlaylistIds,
    eqState,
    playbackCfg,
    statsData,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "mi-musica-backup.json";
  a.click();
  URL.revokeObjectURL(url);
}

function importBackupJson(e) {
  const file = e.target.files?.[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const d = JSON.parse(String(reader.result || "{}"));
      if (Array.isArray(d.favorites)) { favorites = d.favorites; saveJson(STORAGE_FAVS_KEY, favorites); }
      if (Array.isArray(d.playlists)) { playlists = d.playlists; saveJson(STORAGE_PLAYLISTS_KEY, playlists); }
      if (Array.isArray(d.recentPlaylistIds)) { recentPlaylistIds = d.recentPlaylistIds; saveJson(STORAGE_RECENT_PL_KEY, recentPlaylistIds); }
      if (d.eqState) { eqState = d.eqState; saveJson(STORAGE_EQ_KEY, eqState); renderEqUI(); }
      if (d.playbackCfg) { playbackCfg = d.playbackCfg; saveJson(STORAGE_PLAYBACK_KEY, playbackCfg); renderPlaybackUI(); }
      if (d.statsData) { statsData = d.statsData; saveJson(STORAGE_STATS_KEY, statsData); renderStatsUI(); }
      if (d.theme) applyTheme(d.theme);
      renderLibraryPlaylists(); renderRecentPlaylists(); updateLikedCount(); refreshAllTrackLists();
      $("diagInfo").textContent = "Copia importada correctamente.";
    } catch (_) {
      $("diagInfo").textContent = "El archivo JSON no es válido.";
    }
  };
  reader.readAsText(file);
  e.target.value = "";
}

function renderDiagInfo() {
  const withCover = Object.values(trackMetaCache).filter((m) => m?.cover && m.cover !== DEFAULT_COVER).length;
  $("diagInfo").textContent = `Pistas: ${allTracks.length} · Portadas en memoria: ${withCover}`;
}

function renderPlaybackUI() {
  $("crossfadeEnabled").checked = !!playbackCfg.crossfade;
  $("crossfadeSeconds").value = playbackCfg.crossfadeSec || 3;
  $("crossfadeVal").textContent = `${playbackCfg.crossfadeSec || 3} s`;
  $("waveEnabled").checked = !!playbackCfg.wave;
  $("dynamicBgEnabled").checked = !!playbackCfg.dynamicBg;
  $("waveBars").classList.toggle("enabled", !!playbackCfg.wave);
  $("crossfadeEnabled").onchange = () => { playbackCfg.crossfade = $("crossfadeEnabled").checked; saveJson(STORAGE_PLAYBACK_KEY, playbackCfg); };
  $("crossfadeSeconds").oninput = () => { playbackCfg.crossfadeSec = Number($("crossfadeSeconds").value); $("crossfadeVal").textContent = `${playbackCfg.crossfadeSec} s`; saveJson(STORAGE_PLAYBACK_KEY, playbackCfg); };
  $("waveEnabled").onchange = () => { playbackCfg.wave = $("waveEnabled").checked; saveJson(STORAGE_PLAYBACK_KEY, playbackCfg); $("waveBars").classList.toggle("enabled", !!playbackCfg.wave); if (playbackCfg.wave && !audio.paused) startWaveLoop(); else stopWaveLoop(); };
  $("dynamicBgEnabled").onchange = () => { playbackCfg.dynamicBg = $("dynamicBgEnabled").checked; saveJson(STORAGE_PLAYBACK_KEY, playbackCfg); applyDynamicCoverBg($("fpCover").src); };
}

function initWaveBars() { const w = $("waveBars"); w.innerHTML = ""; for (let i = 0; i < 24; i++) { const b = document.createElement("div"); b.className = "wave-bar"; w.appendChild(b); } }
function startWaveLoop() { stopWaveLoop(); if (!playbackCfg.wave) return; const bars = Array.from($("waveBars").children); waveTimer = setInterval(() => { bars.forEach((b, i) => { b.style.height = `${audio.paused ? 16 : 18 + Math.round(Math.abs(Math.sin(Date.now() * 0.008 + i * 0.6)) * 78)}%`; }); }, 110); }
function stopWaveLoop() { if (waveTimer) { clearInterval(waveTimer); waveTimer = null; } }

function applyDynamicCoverBg(coverUrl) {
  const fp = $("fullPlayer");
  if (!playbackCfg.dynamicBg || !coverUrl || coverUrl === DEFAULT_COVER) { fp.style.removeProperty("--fp-bg"); return; }
  const img = new Image(); img.crossOrigin = "anonymous";
  img.onload = () => {
    try {
      const c = document.createElement("canvas"); c.width = 16; c.height = 16;
      const ctx = c.getContext("2d"); ctx.drawImage(img, 0, 0, 16, 16);
      const d = ctx.getImageData(8, 8, 1, 1).data;
      fp.style.setProperty("--fp-bg", `linear-gradient(180deg, rgba(${d[0]},${d[1]},${d[2]},0.62) 0%, #0a0a0a 72%)`);
    } catch (_) { fp.style.removeProperty("--fp-bg"); }
  };
  img.src = coverUrl;
}

function triggerCrossfadeNext() {
  if (isFading) return; isFading = true;
  const steps = 12, stepMs = Math.max(60, (playbackCfg.crossfadeSec * 1000) / steps);
  let s = 0; clearInterval(fadeTimer);
  fadeTimer = setInterval(() => { s++; audio.volume = Math.max(0.05, 1 - s / steps); if (s >= steps) { clearInterval(fadeTimer); playNext(true); } }, stepMs);
}

function openQueueSheet() {
  const queue = activeQueue.length ? activeQueue : allTracks;
  openSheet(`<div style="display:flex;gap:8px;margin-bottom:10px;"><button type="button" class="pill-btn" id="shuffleQueueBtn">Mezclar cola</button><button type="button" class="pill-btn" id="resetQueueBtn">Restablecer carpeta</button></div><div id="queueItems"></div>`, { title: "Cola de reproducción", subtitle: formatTrackCount(queue.length) });
  const renderQ = () => {
    const list = activeQueue.length ? activeQueue : allTracks, wrap = $("queueItems"); wrap.innerHTML = "";
    list.forEach((track, idx) => {
      const meta = trackMetaCache[track.id];
      const row = document.createElement("div"); row.className = "queue-row" + (track.id === currentTrackId ? " current" : "");
      row.innerHTML = `<div style="min-width:0;flex:1;cursor:pointer;"><div style="font-size:0.9rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(meta?.title || track.name.replace(/\.[^/.]+$/, ""))}</div><div style="font-size:0.74rem;color:var(--muted);">${escapeHtml(meta?.artist || "Drive")}</div></div><div class="queue-actions"><button type="button" class="fav-quick">↑</button><button type="button" class="fav-quick">↓</button><button type="button" class="fav-quick">×</button></div>`;
      row.children[0].onclick = () => { playTrackById(track.id); closeSheet(); };
      const [up, down, del] = row.querySelectorAll("button");
      up.onclick = () => { if (idx > 0) { const c = [...list]; [c[idx - 1], c[idx]] = [c[idx], c[idx - 1]]; activeQueue = c; renderQ(); } };
      down.onclick = () => { if (idx < list.length - 1) { const c = [...list]; [c[idx + 1], c[idx]] = [c[idx], c[idx + 1]]; activeQueue = c; renderQ(); } };
      del.onclick = () => { activeQueue = list.filter((_, i) => i !== idx); renderQ(); };
      wrap.appendChild(row);
    });
  };
  renderQ();
  $("shuffleQueueBtn").onclick = () => { activeQueue = [...(activeQueue.length ? activeQueue : allTracks)].sort(() => Math.random() - 0.5); renderQ(); };
  $("resetQueueBtn").onclick = () => { activeQueue = [...allTracks]; renderQ(); };
}

function bindPressRipples() {
  if (ripplesBound) return; ripplesBound = true;
  const selector = ".icon-btn, .fav-quick, .pill-btn, .tab-btn, .btn-accent, .btn-ghost, .sheet-option, .chip-btn";
  document.addEventListener("pointerdown", (e) => {
    const target = e.target.closest(selector); if (!target) return;
    const rect = target.getBoundingClientRect();
    const x = e.clientX ? e.clientX - rect.left : rect.width / 2, y = e.clientY ? e.clientY - rect.top : rect.height / 2;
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
  const titles = { home: "Inicio", radio: "Radio", library: "Biblioteca", search: "Buscar" };
  $("viewTitle").textContent = titles[tab] || "Inicio";
  document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  document.querySelectorAll(".section").forEach((s) => s.classList.toggle("active", s.id === `view-${tab}`));
  const isSearch = tab === "search";
  $("searchBox").classList.toggle("visible", isSearch);
  $("searchFilterChips").classList.toggle("visible", isSearch);
  if (tab === "home") { renderRecentPlaylists(); renderStatsUI(); }
  if (tab === "library") { currentPlaylistId = null; $("playlistDetail").style.display = "none"; $("libraryMenu").style.display = "block"; renderLibraryPlaylists(); updateLikedCount(); }
  if (tab === "search") renderSearchResults($("searchInput").value);
}

function startRandomRadio() {
  if (!allTracks.length) return;
  isShuffle = true; $("shuffleBtn").classList.add("active");
  activeQueue = [...allTracks].sort(() => Math.random() - 0.5);
  renderTrackList($("radioTrackList"), activeQueue, activeQueue);
  playTrackById(activeQueue[0].id);
}

function getPlaylistCover(pl) {
  if (pl.cover) return { type: "img", src: pl.cover };
  const lastCover = trackMetaCache[pl.tracks[pl.tracks.length - 1]]?.cover;
  if (lastCover && lastCover !== DEFAULT_COVER) return { type: "img", src: lastCover };
  return { type: "icon" };
}

function recordRecentPlaylist(id) { recentPlaylistIds = [id, ...recentPlaylistIds.filter((x) => x !== id)].slice(0, 6); saveJson(STORAGE_RECENT_PL_KEY, recentPlaylistIds); renderRecentPlaylists(); }

function renderRecentPlaylists() {
  const grid = $("recentPlaylistsGrid"); grid.innerHTML = "";
  const entries = recentPlaylistIds.map((id) => (id === LIKED_PLAYLIST_ID ? { id: LIKED_PLAYLIST_ID, name: "Canciones que te gustan", isLiked: true } : playlists.find((p) => p.id === id))).filter(Boolean).slice(0, 6);
  if (!entries.length && favorites.length) entries.push({ id: LIKED_PLAYLIST_ID, name: "Canciones que te gustan", isLiked: true });
  if (!entries.length) { grid.innerHTML = `<div style="grid-column:1/-1;font-size:0.84rem;color:var(--muted);">Abre una playlist o añade favoritos para verlos aquí.</div>`; return; }
  entries.forEach((item) => {
    const card = document.createElement("div"); card.className = "recent-pl-card";
    let thumb = MUSIC_NOTE_SVG;
    if (item.isLiked) thumb = HEART_SVG; else { const c = getPlaylistCover(item); if (c.type === "img") thumb = `<img src="${c.src}" alt="" />`; }
    card.innerHTML = `<div class="recent-pl-thumb">${thumb}</div><div class="recent-pl-name">${escapeHtml(item.name)}</div>`;
    card.onclick = () => { switchTab("library"); if (item.isLiked) openLikedDetail(); else openPlaylistDetail(item.id); };
    grid.appendChild(card);
  });
}

function openAddToPlaylistsSheet(trackId) {
  const track = allTracks.find((t) => t.id === trackId);
  const title = trackMetaCache[trackId]?.title || track?.name.replace(/\.[^/.]+$/, "") || "Canción";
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
      const wantInPl = row.dataset.checked === "1";
      if (wantInPl && !pl.tracks.includes(trackId)) pl.tracks.push(trackId);
      if (!wantInPl) pl.tracks = pl.tracks.filter((id) => id !== trackId);
    });
    saveJson(STORAGE_PLAYLISTS_KEY, playlists);
    updateFavButtons(); updateLikedCount(); refreshAllTrackLists(); renderLibraryPlaylists(); renderRecentPlaylists();
    if (currentPlaylistId) renderPlaylistDetail(currentPlaylistId);
    closeSheet();
  };
}

function openCreatePlaylistSheet() {
  openSheet(`<input type="text" class="field" id="sheetPlaylistName" placeholder="Nombre de la playlist" /><input type="text" class="field" id="sheetPlaylistDesc" placeholder="Descripción (opcional)" /><label style="display:block;font-size:0.84rem;color:var(--muted);margin-bottom:6px;">Imagen de portada (opcional)</label><input type="file" class="field" id="sheetPlaylistCover" accept="image/*" /><div class="sheet-footer"><button type="button" class="btn-ghost" id="cancelCreatePlBtn">Cancelar</button><button type="button" class="btn-accent" id="sheetSavePlaylistBtn">Crear</button></div>`, { title: "Nueva playlist" });
  $("cancelCreatePlBtn").onclick = closeSheet;
  $("sheetSavePlaylistBtn").onclick = async () => {
    const name = $("sheetPlaylistName").value.trim(); if (!name) return;
    const cover = $("sheetPlaylistCover").files?.[0] ? await fileToCompressedDataUrl($("sheetPlaylistCover").files[0], 420) : "";
    const id = String(Date.now());
    playlists.push({ id, name, description: $("sheetPlaylistDesc").value.trim(), cover, tracks: [] });
    saveJson(STORAGE_PLAYLISTS_KEY, playlists); renderLibraryPlaylists(); closeSheet(); openPlaylistDetail(id);
  };
}

function openEditPlaylistSheet(id) {
  const pl = playlists.find((p) => p.id === id); if (!pl) return;
  openSheet(`<input type="text" class="field" id="editPlName" value="${escapeHtml(pl.name)}" placeholder="Nombre" /><input type="text" class="field" id="editPlDesc" value="${escapeHtml(pl.description || "")}" placeholder="Descripción" /><div class="sheet-footer"><button type="button" class="btn-ghost" id="cancelEditPlBtn">Cancelar</button><button type="button" class="btn-accent" id="savePlEditBtn">Listo</button></div>`, { title: "Editar playlist" });
  $("cancelEditPlBtn").onclick = closeSheet;
  $("savePlEditBtn").onclick = () => {
    const n = $("editPlName").value.trim(); if (n) pl.name = n;
    pl.description = $("editPlDesc").value.trim();
    saveJson(STORAGE_PLAYLISTS_KEY, playlists); renderPlaylistDetail(pl.id); renderLibraryPlaylists(); renderRecentPlaylists(); closeSheet();
  };
}

function openPlaylistOptionsSheet(id) {
  const pl = playlists.find((p) => p.id === id); if (!pl) return;
  openSheet(`<div id="plOptsList"></div>`, { title: pl.name }); const wrap = $("plOptsList");
  const add = document.createElement("button"); add.className = "sheet-option"; add.innerHTML = `<span>Añadir canciones</span><span>+</span>`; add.onclick = () => openAddTracksPicker(id);
  const edit = document.createElement("button"); edit.className = "sheet-option"; edit.innerHTML = `<span>Editar nombre y descripción</span><span>✎</span>`; edit.onclick = () => openEditPlaylistSheet(id);
  const photo = document.createElement("button"); photo.className = "sheet-option"; photo.innerHTML = `<span>${pl.cover ? "Cambiar foto" : "Elegir foto"}</span><span>🖼</span>`; photo.onclick = () => { closeSheet(); $("plCoverFileInput").click(); };
  const clear = document.createElement("button"); clear.className = "sheet-option"; clear.innerHTML = `<span>Quitar foto (usar canción o icono)</span><span>×</span>`; clear.onclick = () => { pl.cover = ""; saveJson(STORAGE_PLAYLISTS_KEY, playlists); renderPlaylistDetail(id); renderLibraryPlaylists(); renderRecentPlaylists(); closeSheet(); };
  wrap.append(add, edit, photo, clear);
}

function openAddTracksPicker(playlistId) {
  const pl = playlists.find((p) => p.id === playlistId); if (!pl) return;
  const draft = new Set(pl.tracks);
  openSheet(`<input type="text" class="field" id="pickerSearch" placeholder="Buscar por canción, artista o álbum..." /><div id="pickerList"></div><div class="sheet-footer"><button type="button" class="btn-ghost" id="cancelPickerBtn">Cancelar</button><button type="button" class="btn-accent" id="savePickerBtn">Listo</button></div>`, { title: `Añadir a ${pl.name}` });
  const renderPicker = (q = "") => {
    const query = q.toLowerCase().trim(), wrap = $("pickerList"); wrap.innerHTML = "";
    allTracks.filter((t) => { const m = trackMetaCache[t.id] || {}; return !query || `${t.name} ${m.title || ""} ${m.artist || ""} ${m.album || ""}`.toLowerCase().includes(query); }).forEach((track) => {
      const chk = draft.has(track.id), m = trackMetaCache[track.id] || {};
      const row = document.createElement("div"); row.className = "picker-row" + (chk ? " checked" : "");
      row.innerHTML = `<div style="min-width:0;flex:1;"><div style="font-size:0.92rem;font-weight:600;">${escapeHtml(m.title || track.name.replace(/\.[^/.]+$/, ""))}</div><div style="font-size:0.76rem;color:var(--muted);">${escapeHtml(m.artist || "Biblioteca Drive")}</div></div><div class="check-square">${chk ? "✓" : ""}</div>`;
      row.onclick = () => { if (draft.has(track.id)) draft.delete(track.id); else draft.add(track.id); renderPicker($("pickerSearch").value); };
      wrap.appendChild(row);
    });
  };
  renderPicker(""); $("pickerSearch").oninput = (e) => renderPicker(e.target.value);
  $("cancelPickerBtn").onclick = closeSheet;
  $("savePickerBtn").onclick = () => { pl.tracks = Array.from(draft); saveJson(STORAGE_PLAYLISTS_KEY, playlists); renderPlaylistDetail(pl.id); renderLibraryPlaylists(); renderRecentPlaylists(); closeSheet(); };
}

function updateLikedCount() { $("likedCountSub").textContent = formatTrackCount(favorites.length); }

function renderLibraryPlaylists() {
  const wrap = $("libraryPlaylistsList"); wrap.innerHTML = "";
  playlists.forEach((pl) => {
    const c = getPlaylistCover(pl), thumb = c.type === "img" ? `<img src="${c.src}" alt="" />` : MUSIC_NOTE_SVG;
    const row = document.createElement("div"); row.className = "library-row";
    row.innerHTML = `<div class="library-thumb">${thumb}</div><div class="library-meta"><div class="library-title">${escapeHtml(pl.name)}</div><div class="library-sub">${formatTrackCount(pl.tracks.length)}</div></div>`;
    row.onclick = () => openPlaylistDetail(pl.id); wrap.appendChild(row);
  });
}

function openPlaylistDetail(id) {
  const pl = playlists.find((p) => p.id === id); if (!pl) return;
  currentPlaylistId = id; recordRecentPlaylist(id);
  $("libraryMenu").style.display = "none"; $("playlistDetail").style.display = "block";
  $("plTopbarActions").style.display = "flex"; $("plHeroBtns").style.display = "flex";
  renderPlaylistDetail(id);
}

function openLikedDetail() {
  currentPlaylistId = null; recordRecentPlaylist(LIKED_PLAYLIST_ID);
  $("libraryMenu").style.display = "none"; $("playlistDetail").style.display = "block";
  $("plTopbarActions").style.display = "none"; $("plHeroBtns").style.display = "none";
  $("plHeroCover").innerHTML = HEART_SVG; $("plHeroTitle").textContent = "Canciones que te gustan"; $("plHeroDesc").textContent = formatTrackCount(favorites.length);
  const tracks = allTracks.filter((t) => favorites.includes(t.id));
  renderTrackList($("playlistTracksList"), tracks, tracks);
}

function renderPlaylistDetail(id) {
  const pl = playlists.find((p) => p.id === id); if (!pl) return;
  const c = getPlaylistCover(pl);
  $("plHeroCover").innerHTML = c.type === "img" ? `<img src="${c.src}" alt="" />` : MUSIC_NOTE_SVG;
  $("plHeroTitle").textContent = pl.name; $("plHeroDesc").textContent = pl.description || formatTrackCount(pl.tracks.length);
  $("plCoverBtnLabel").textContent = pl.cover ? "Cambiar foto" : "Elegir foto";
  const tracks = pl.tracks.map((tid) => allTracks.find((t) => t.id === tid)).filter(Boolean);
  renderTrackList($("playlistTracksList"), tracks, tracks, { playlistId: pl.id });
}

function setupVoiceSearch() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return ($("micBtn").style.opacity = "0.35");
  speechRecognition = new SR(); speechRecognition.lang = "es-ES";
  speechRecognition.onresult = (e) => { const t = e.results?.[0]?.[0]?.transcript || ""; $("searchInput").value = t; renderSearchResults(t); };
  speechRecognition.onend = () => $("micBtn").classList.remove("listening");
  $("micBtn").onclick = () => { try { $("micBtn").classList.add("listening"); speechRecognition.start(); } catch (_) { $("micBtn").classList.remove("listening"); } };
}

function renderSearchResults(query) {
  const q = (query || "").toLowerCase().trim();
  const matches = allTracks.filter((t) => {
    const m = trackMetaCache[t.id] || {};
    if (searchFilterMode === "favorites" && !favorites.includes(t.id)) return false;
    if (searchFilterMode === "tagged" && (!m.artist || m.artist === "Google Drive" || m.artist === "Artista desconocido")) return false;
    if (searchFilterMode === "untagged" && m.artist && m.artist !== "Google Drive" && m.artist !== "Artista desconocido") return false;
    return !q || `${t.name} ${m.title || ""} ${m.artist || ""} ${m.album || ""}`.toLowerCase().includes(q);
  });
  renderTrackList($("searchTrackList"), matches, matches);
}

function fileToCompressedDataUrl(file, maxSize) {
  return new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => { const img = new Image(); img.onload = () => { const c = document.createElement("canvas"); const s = Math.min(1, maxSize / Math.max(img.width, img.height)); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); resolve(c.toDataURL("image/jpeg", 0.8)); }; img.src = r.result; };
    r.readAsDataURL(file);
  });
}

function renderThemePalette() { const p = $("themePalette"); p.innerHTML = ""; const cur = localStorage.getItem(STORAGE_THEME_KEY) || "green-spotify"; THEMES.forEach((t) => { const b = document.createElement("button"); b.type = "button"; b.className = "theme-swatch-btn" + (t.id === cur ? " active" : ""); b.dataset.theme = t.id; b.style.setProperty("--swatch-color", t.color); b.onclick = () => applyTheme(t.id); p.appendChild(b); }); }
function applyTheme(theme) { const v = THEMES.some((t) => t.id === theme) ? theme : "green-spotify"; document.documentElement.setAttribute("data-theme", v); localStorage.setItem(STORAGE_THEME_KEY, v); document.querySelectorAll(".theme-swatch-btn").forEach((b) => b.classList.toggle("active", b.dataset.theme === v)); }
function saveToken(token, expSec = 3600) { accessToken = token; localStorage.setItem(STORAGE_TOKEN_KEY, token); localStorage.setItem(STORAGE_EXP_KEY, String(Date.now() + Math.max(60, Number(expSec) - 60) * 1000)); }
function clearSavedToken() { accessToken = null; localStorage.removeItem(STORAGE_TOKEN_KEY); localStorage.removeItem(STORAGE_EXP_KEY); }
function getValidSavedToken() { const t = localStorage.getItem(STORAGE_TOKEN_KEY), exp = Number(localStorage.getItem(STORAGE_EXP_KEY) || 0); return t && Date.now() < exp ? t : null; }
function setPlayIcons(p) { const s = p ? PAUSE_SVG : PLAY_SVG; $("playPauseBtn").innerHTML = s; $("miniPlayBtn").innerHTML = s; }
function togglePlay() { if (!audio.src) return; audio.paused ? audio.play().catch(() => {}) : audio.pause(); }

async function loadTracks() {
  $("status").textContent = "Cargando canciones de Google Drive...";
  const q = `'${FOLDER_ID}' in parents and trashed = false and (mimeType contains 'audio/' or name contains '.mp3' or name contains '.m4a' or name contains '.flac')`;
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name,mimeType,createdTime)&pageSize=500`, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (res.status === 401) { clearSavedToken(); $("loginBtn").style.display = "inline-block"; $("status").textContent = "Sesión caducada."; return; }
  const data = await res.json();
  allTracks = (data.files || []).sort((a, b) => a.name.localeCompare(b.name));
  recentUploads = [...allTracks].sort((a, b) => (b.createdTime || "").localeCompare(a.createdTime || ""));
  activeQueue = [...allTracks];
  $("status").textContent = formatTrackCount(allTracks.length) + " en tu biblioteca";
  refreshAllTrackLists(); renderLibraryPlaylists(); renderRecentPlaylists(); renderStatsUI(); renderDiagInfo(); updateLikedCount();
  prefetchTracksMetadata(recentUploads, 2);
}

function saveTextMetaCache() { const slim = {}; Object.entries(trackMetaCache).forEach(([id, m]) => { if (m) slim[id] = { title: m.title || "", artist: m.artist || "", album: m.album || "" }; }); saveJson(STORAGE_META_CACHE_KEY, slim); }

async function prefetchTracksMetadata(tracks, concurrency = 2) {
  if (!accessToken || !window.jsmediatags || !tracks.length) return;
  const pending = tracks.filter((t) => !trackMetaCache[t.id]?.artist); if (!pending.length) return;
  let i = 0;
  async function worker() {
    while (i < pending.length) {
      const track = pending[i++]; if (!accessToken) return;
      try {
        const res = await fetch(`https://www.googleapis.com/drive/v3/files/${track.id}?alt=media`, { headers: { Authorization: `Bearer ${accessToken}` } });
        if (!res.ok) continue;
        const blob = new Blob([await res.blob()], { type: inferAudioMime(track) }), fallback = track.name.replace(/\.[^/.]+$/, "");
        await new Promise((resolve) => {
          window.jsmediatags.read(blob, {
            onSuccess: (tag) => { const t = tag.tags || {}, p = trackMetaCache[track.id] || {}; trackMetaCache[track.id] = { title: t.title || p.title || fallback, artist: t.artist || p.artist || "Artista desconocido", album: t.album || p.album || "", cover: p.cover || DEFAULT_COVER }; resolve(); },
            onError: () => { const p = trackMetaCache[track.id] || {}; trackMetaCache[track.id] = { title: p.title || fallback, artist: p.artist || "Google Drive", album: p.album || "", cover: p.cover || DEFAULT_COVER }; resolve(); },
          });
        });
        saveTextMetaCache(); refreshAllTrackLists(); renderDiagInfo();
      } catch (_) {}
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, pending.length) }, worker));
}

function refreshAllTrackLists() { renderTrackList($("recentUploadsList"), recentUploads, recentUploads); renderTrackList($("radioTrackList"), activeQueue.length ? activeQueue : allTracks, activeQueue.length ? activeQueue : allTracks); renderSearchResults($("searchInput").value); }

function renderTrackList(container, list, queueSource, opts = {}) {
  container.innerHTML = "";
  list.forEach((track, i) => {
    const li = document.createElement("li"); li.className = "track-item" + (track.id === currentTrackId ? " active" : "");
    const idx = document.createElement("span"); idx.className = "track-index"; idx.textContent = track.id === currentTrackId ? "♪" : i + 1;
    const m = trackMetaCache[track.id], metaDiv = document.createElement("div"); metaDiv.className = "track-meta";
    metaDiv.innerHTML = `<div class="track-title">${escapeHtml(m?.title || track.name.replace(/\.[^/.]+$/, ""))}</div>` + (m?.artist ? `<div class="track-sub">${escapeHtml(m.artist)}</div>` : "");
    const btn = document.createElement("button");
    if (opts.playlistId) {
      btn.className = "fav-quick"; btn.textContent = "×";
      btn.onclick = (e) => { e.stopPropagation(); const pl = playlists.find((p) => p.id === opts.playlistId); if (!pl) return; pl.tracks = pl.tracks.filter((x) => x !== track.id); saveJson(STORAGE_PLAYLISTS_KEY, playlists); renderPlaylistDetail(pl.id); renderLibraryPlaylists(); renderRecentPlaylists(); };
    } else {
      const isFav = favorites.includes(track.id);
      btn.className = "fav-quick" + (isFav ? " active" : ""); btn.textContent = isFav ? "♥" : "+";
      btn.onclick = (e) => { e.stopPropagation(); openAddToPlaylistsSheet(track.id); };
    }
    li.append(idx, metaDiv, btn); li.onclick = () => { activeQueue = queueSource; playTrackById(track.id); }; container.appendChild(li);
  });
}

function updateFavButtons() { const isFav = currentTrackId && favorites.includes(currentTrackId); $("fpFavBtn").classList.toggle("active", !!isFav); $("fpFavBtn").textContent = isFav ? "♥" : "+"; }

function renderEqUI() {
  $("eqEnabled").checked = !!eqState.enabled; $("eqPresetSelect").value = EQ_PRESETS[eqState.preset] ? eqState.preset : "custom";
  $("eqEnabled").onchange = () => { eqState.enabled = $("eqEnabled").checked; saveJson(STORAGE_EQ_KEY, eqState); setupEqAudio(); };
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
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext; audioCtx = new Ctx(); mediaSource = audioCtx.createMediaElementSource(audio);
      eqFilters = EQ_FREQS.map((freq, i) => { const f = audioCtx.createBiquadFilter(); f.type = i === 0 ? "lowshelf" : i === EQ_FREQS.length - 1 ? "highshelf" : "peaking"; f.frequency.value = freq; f.Q.value = 1; return f; });
      let node = mediaSource; eqFilters.forEach((f) => { node.connect(f); node = f; }); node.connect(audioCtx.destination);
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
    eqFilters.forEach((f, i) => { f.gain.value = eqState.enabled ? (eqState.gains[i] || 0) : 0; });
  } catch (_) {}
}

function inferAudioMime(track) { if (track.mimeType && track.mimeType.startsWith("audio/")) return track.mimeType; const n = track.name.toLowerCase(); if (n.endsWith(".m4a") || n.endsWith(".aac")) return "audio/mp4"; if (n.endsWith(".flac")) return "audio/flac"; return "audio/mpeg"; }

async function playTrackById(id) {
  const track = allTracks.find((t) => t.id === id); if (!track) return;
  clearInterval(fadeTimer); isFading = false; audio.volume = 1;
  currentTrackId = track.id; updateFavButtons(); recordTrackPlay(track.id);
  const fallback = track.name.replace(/\.[^/.]+$/, "");
  updateMetadataUI(fallback, "Cargando...", "", DEFAULT_COVER); refreshAllTrackLists();
  try {
    const res = await fetch(`https://www.googleapis.com/drive/v3/files/${track.id}?alt=media`, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (res.status === 401) { clearSavedToken(); $("loginBtn").style.display = "inline-block"; return; }
    const blob = new Blob([await res.blob()], { type: inferAudioMime(track) });
    if (currentBlobUrl) URL.revokeObjectURL(currentBlobUrl);
    currentBlobUrl = URL.createObjectURL(blob);
    audio.src = currentBlobUrl; audio.load(); await audio.play(); setupEqAudio();
    if (window.jsmediatags) {
      window.jsmediatags.read(blob, {
        onSuccess: (tag) => {
          const t = tag.tags || {}; let cover = DEFAULT_COVER;
          if (t.picture?.data?.length) { const bytes = new Uint8Array(t.picture.data); let bin = ""; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); cover = `data:${t.picture.format || "image/jpeg"};base64,${btoa(bin)}`; }
          const title = t.title || fallback, artist = t.artist || "Artista desconocido", album = t.album || "";
          trackMetaCache[track.id] = { title, artist, album, cover };
          saveTextMetaCache(); updateMetadataUI(title, artist, album, cover); refreshAllTrackLists(); renderDiagInfo();
          if (currentPlaylistId) renderPlaylistDetail(currentPlaylistId);
          renderLibraryPlaylists(); renderRecentPlaylists();
        },
        onError: () => { trackMetaCache[track.id] = { title: fallback, artist: "Google Drive", album: "", cover: DEFAULT_COVER }; saveTextMetaCache(); updateMetadataUI(fallback, "Google Drive", "", DEFAULT_COVER); refreshAllTrackLists(); },
      });
    }
  } catch (err) { updateMetadataUI(fallback, `Error: ${err.message}`, "", DEFAULT_COVER); }
}

function updateMetadataUI(title, artist, album, coverUrl) {
  $("miniCover").src = coverUrl; $("fpCover").src = coverUrl;
  $("miniTitle").textContent = title; $("miniAlbum").textContent = album || artist;
  $("fpTitle").textContent = title; $("fpSubtitle").textContent = album ? `${artist} • ${album}` : artist;
  $("fpAlbumTop").textContent = album || "MI MÚSICA";
  applyDynamicCoverBg(coverUrl);
  if ("mediaSession" in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title, artist, album, artwork: [{ src: coverUrl, sizes: "512x512", type: "image/jpeg" }] });
    navigator.mediaSession.setActionHandler("previoustrack", playPrev);
    navigator.mediaSession.setActionHandler("nexttrack", playNext);
  }
}

function playNext(fromFade = false) { if (!fromFade) { clearInterval(fadeTimer); isFading = false; audio.volume = 1; } const src = activeQueue.length ? activeQueue : allTracks; if (!src.length) return; if (isShuffle) return playTrackById(src[Math.floor(Math.random() * src.length)].id); const i = src.findIndex((t) => t.id === currentTrackId); playTrackById(src[(i + 1) % src.length].id); }
function playPrev() { if (audio.currentTime > 3) { audio.currentTime = 0; return; } const src = activeQueue.length ? activeQueue : allTracks; if (!src.length) return; const i = src.findIndex((t) => t.id === currentTrackId); playTrackById(src[(i - 1 + src.length) % src.length].id); }
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m])); }
function formatTime(sec) { const m = Math.floor(sec / 60), s = Math.floor(sec % 60); return `${m}:${s < 10 ? "0" : ""}${s}`; }