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
let currentTrackId = null, currentBlobUrl = null;
let isShuffle = false, isRepeat = false;

let favorites = loadJson(STORAGE_FAVS_KEY, []);
let playlists = loadJson(STORAGE_PLAYLISTS_KEY, []);
let recentPlaylistIds = loadJson(STORAGE_RECENT_PL_KEY, []);
let eqState = loadJson(STORAGE_EQ_KEY, { enabled: false, preset: "flat", gains: [0, 0, 0, 0, 0] });

let audioCtx = null, mediaSource = null, eqFilters = [];
let speechRecognition = null;

const $ = (id) => document.getElementById(id);
const audio = $("audio");

function loadJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; } catch (_) { return fallback; }
}
function saveJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {}
}

window.onload = async () => {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
  $("miniCover").src = DEFAULT_COVER;
  $("fpCover").src = DEFAULT_COVER;
  setPlayIcons(false);

  const savedAvatar = localStorage.getItem(STORAGE_AVATAR_KEY) || DEFAULT_AVATAR;
  $("headerAvatarImg").src = savedAvatar;
  $("drawerAvatarImg").src = savedAvatar;

  renderThemePalette();
  applyTheme(localStorage.getItem(STORAGE_THEME_KEY) || "green-spotify");
  renderEqUI();
  renderRecentPlaylists();
  renderLibraryPlaylists();
  updateLikedCount();

  const initOAuth = () => {
    if (!window.google?.accounts?.oauth2) return setTimeout(initOAuth, 150);
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPES,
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
  if (savedToken) {
    accessToken = savedToken;
    $("loginBtn").style.display = "none";
    await loadTracks();
  }
};

function bindEvents() {
  $("loginBtn").onclick = () => tokenClient?.requestAccessToken({ prompt: "" });
  $("clearSessionBtn").onclick = () => { clearSavedToken(); $("loginBtn").style.display = "inline-block"; $("status").textContent = "Sesión cerrada."; };

  // Avatar -> Drawer
  $("avatarBtn").onclick = () => { $("drawer").classList.add("open"); $("drawerBackdrop").classList.add("open"); };
  $("drawerBackdrop").onclick = closeDrawer;

  // Acordeones plegables en Drawer
  $("themesAccordionBtn").onclick = () => $("themesAccordion").classList.toggle("open");
  $("eqAccordionBtn").onclick = () => $("eqAccordion").classList.toggle("open");

  $("avatarFileInput").onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await fileToCompressedDataUrl(file, 220);
    localStorage.setItem(STORAGE_AVATAR_KEY, dataUrl);
    $("headerAvatarImg").src = dataUrl;
    $("drawerAvatarImg").src = dataUrl;
  };

  // Tabs (4 secciones)
  document.querySelectorAll(".tab-btn").forEach((btn) => btn.onclick = () => switchTab(btn.dataset.tab));

  // Biblioteca
  $("openCreatePlaylistRow").onclick = openCreatePlaylistSheet;
  $("openLikedRow").onclick = () => openTracksDetail("Canciones que te gustan", allTracks.filter((t) => favorites.includes(t.id)));
  $("backToLibraryBtn").onclick = () => {
    $("playlistDetail").style.display = "none";
    $("libraryMenu").style.display = "block";
  };

  // Buscador + Micrófono
  $("searchInput").oninput = () => renderSearchResults($("searchInput").value);
  setupVoiceSearch();

  // Radio aleatoria
  $("startRadioBtn").onclick = startRandomRadio;

  // Mini-barra y reproductor
  $("miniPlayer").onclick = () => $("fullPlayer").classList.add("open");
  $("closePlayerBtn").onclick = () => $("fullPlayer").classList.remove("open");
  $("miniPrevBtn").onclick = (e) => { e.stopPropagation(); playPrev(); };
  $("miniPlayBtn").onclick = (e) => { e.stopPropagation(); togglePlay(); };
  $("miniNextBtn").onclick = (e) => { e.stopPropagation(); playNext(); };

  $("fpFavBtn").onclick = () => { if (currentTrackId) toggleFavorite(currentTrackId); };
  $("moreOptionsBtn").onclick = openMoreOptionsSheet;
  $("sheetBackdrop").onclick = (e) => { if (e.target === $("sheetBackdrop")) $("sheetBackdrop").classList.remove("open"); };

  $("playPauseBtn").onclick = togglePlay;
  $("prevBtn").onclick = playPrev;
  $("nextBtn").onclick = playNext;
  $("shuffleBtn").onclick = () => { isShuffle = !isShuffle; $("shuffleBtn").classList.toggle("active", isShuffle); };
  $("repeatBtn").onclick = () => { isRepeat = !isRepeat; $("repeatBtn").classList.toggle("active", isRepeat); };

  audio.onplay = () => setPlayIcons(true);
  audio.onpause = () => setPlayIcons(false);
  audio.onended = () => { if (isRepeat) { audio.currentTime = 0; audio.play().catch(() => {}); } else playNext(); };
  audio.ontimeupdate = () => {
    if (!isNaN(audio.duration) && audio.duration > 0) {
      const pct = (audio.currentTime / audio.duration) * 100;
      $("seekBar").value = pct;
      $("miniProgressFill").style.width = `${pct}%`;
      $("currentTime").textContent = formatTime(audio.currentTime);
      $("duration").textContent = formatTime(audio.duration);
    }
  };
  $("seekBar").oninput = () => {
    if (!isNaN(audio.duration) && audio.duration > 0) audio.currentTime = ($("seekBar").value / 100) * audio.duration;
  };
}

function closeDrawer() { $("drawer").classList.remove("open"); $("drawerBackdrop").classList.remove("open"); }

function switchTab(tab) {
  const titles = { home: "Inicio", radio: "Radio", library: "Biblioteca", search: "Buscar" };
  $("viewTitle").textContent = titles[tab] || "Inicio";
  document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  document.querySelectorAll(".section").forEach((s) => s.classList.toggle("active", s.id === `view-${tab}`));
  $("searchBox").classList.toggle("visible", tab === "search");
  if (tab === "home") renderRecentPlaylists();
  if (tab === "library") {
    $("playlistDetail").style.display = "none";
    $("libraryMenu").style.display = "block";
    renderLibraryPlaylists();
    updateLikedCount();
  }
  if (tab === "search") renderSearchResults($("searchInput").value);
}

function startRandomRadio() {
  if (!allTracks.length) return;
  isShuffle = true;
  $("shuffleBtn").classList.add("active");
  activeQueue = [...allTracks].sort(() => Math.random() - 0.5);
  renderTrackList($("radioTrackList"), activeQueue, activeQueue);
  playTrackById(activeQueue[0].id);
}

function recordRecentPlaylist(id) {
  recentPlaylistIds = [id, ...recentPlaylistIds.filter((x) => x !== id)].slice(0, 6);
  saveJson(STORAGE_RECENT_PL_KEY, recentPlaylistIds);
  renderRecentPlaylists();
}

function renderRecentPlaylists() {
  const grid = $("recentPlaylistsGrid");
  grid.innerHTML = "";
  const recents = recentPlaylistIds
    .map((id) => playlists.find((p) => p.id === id))
    .filter(Boolean)
    .slice(0, 6);

  if (!recents.length) {
    grid.innerHTML = `<div style="grid-column:1/-1;font-size:0.84rem;color:var(--muted);">Abre una playlist para verla aquí.</div>`;
    return;
  }

  recents.forEach((pl) => {
    const card = document.createElement("div");
    card.className = "recent-pl-card";
    const thumb = pl.cover
      ? `<img src="${pl.cover}" alt="" />`
      : `<span style="font-weight:700;">♪</span>`;
    card.innerHTML = `<div class="recent-pl-thumb">${thumb}</div><div class="recent-pl-name">${escapeHtml(pl.name)}</div>`;
    card.onclick = () => {
      switchTab("library");
      const tracks = pl.tracks.map((id) => allTracks.find((t) => t.id === id)).filter(Boolean);
      openTracksDetail(pl.id, pl.name, tracks);
    };
    grid.appendChild(card);
  });
}

function setupVoiceSearch() {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) return ($("micBtn").style.opacity = "0.35");
  speechRecognition = new SpeechRec();
  speechRecognition.lang = "es-ES";
  speechRecognition.onresult = (event) => {
    const transcript = event.results?.[0]?.[0]?.transcript || "";
    $("searchInput").value = transcript;
    renderSearchResults(transcript);
  };
  speechRecognition.onend = () => $("micBtn").classList.remove("listening");
  $("micBtn").onclick = () => {
    try { $("micBtn").classList.add("listening"); speechRecognition.start(); } catch (_) { $("micBtn").classList.remove("listening"); }
  };
}

function renderSearchResults(query) {
  const q = (query || "").toLowerCase().trim();
  const matches = q ? allTracks.filter((t) => t.name.toLowerCase().includes(q)) : allTracks;
  renderTrackList($("searchTrackList"), matches, matches);
}

function openCreatePlaylistSheet() {
  const sheet = $("sheetContent");
  sheet.innerHTML = `
    <div style="font-weight:700;margin-bottom:10px;">Nueva playlist</div>
    <input type="text" class="field" id="sheetPlaylistName" placeholder="Nombre de la playlist" />
    <label style="display:block;font-size:0.84rem;color:var(--muted);margin-bottom:6px;">Imagen de portada (opcional)</label>
    <input type="file" class="field" id="sheetPlaylistCover" accept="image/*" />
    <button type="button" class="btn-accent" id="sheetSavePlaylistBtn" style="width:100%;">Crear playlist</button>
  `;
  $("sheetBackdrop").classList.add("open");

  $("sheetSavePlaylistBtn").onclick = async () => {
    const name = $("sheetPlaylistName").value.trim();
    if (!name) return;
    const file = $("sheetPlaylistCover").files?.[0];
    const cover = file ? await fileToCompressedDataUrl(file, 300) : "";
    const id = String(Date.now());
    playlists.push({ id, name, cover, tracks: [] });
    saveJson(STORAGE_PLAYLISTS_KEY, playlists);
    renderLibraryPlaylists();
    $("sheetBackdrop").classList.remove("open");
  };
}

function updateLikedCount() {
  $("likedCountSub").textContent = `${favorites.length} ${favorites.length === 1 ? "canción" : "canciones"}`;
}

function renderLibraryPlaylists() {
  const container = $("libraryPlaylistsList");
  container.innerHTML = "";
  playlists.forEach((pl) => {
    const row = document.createElement("div");
    row.className = "library-row";
    const thumbHtml = pl.cover
      ? `<img src="${pl.cover}" alt="" />`
      : `<svg viewBox="0 0 24 24"><path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></svg>`;
    row.innerHTML = `
      <div class="library-thumb">${thumbHtml}</div>
      <div class="library-meta">
        <div class="library-title">${escapeHtml(pl.name)}</div>
        <div class="library-sub">${pl.tracks.length} canciones</div>
      </div>
    `;
    row.onclick = () => {
      const tracks = pl.tracks.map((id) => allTracks.find((t) => t.id === id)).filter(Boolean);
      openTracksDetail(pl.id, pl.name, tracks);
    };
    container.appendChild(row);
  });
}

function openTracksDetail(playlistId, title, tracks) {
  if (playlistId) recordRecentPlaylist(playlistId);
  $("libraryMenu").style.display = "none";
  $("playlistDetail").style.display = "block";
  $("playlistDetailTitle").textContent = title;
  renderTrackList($("playlistTracksList"), tracks, tracks);
}

function openMoreOptionsSheet() {
  if (!currentTrackId) return;
  const sheet = $("sheetContent");
  const isFav = favorites.includes(currentTrackId);
  sheet.innerHTML = `<div style="font-weight:700;margin-bottom:10px;">Opciones de pista</div>`;

  const favOpt = document.createElement("button");
  favOpt.className = "sheet-option";
  favOpt.innerHTML = `<span>${isFav ? "Quitar de Canciones que te gustan" : "Añadir a Canciones que te gustan"}</span><span>♥</span>`;
  favOpt.onclick = () => { toggleFavorite(currentTrackId); $("sheetBackdrop").classList.remove("open"); };
  sheet.appendChild(favOpt);

  if (playlists.length) {
    const label = document.createElement("div");
    label.style = "font-size:0.82rem;color:var(--muted);margin:10px 0 6px;";
    label.textContent = "Añadir a playlist:";
    sheet.appendChild(label);

    playlists.forEach((pl) => {
      const exists = pl.tracks.includes(currentTrackId);
      const btn = document.createElement("button");
      btn.className = "sheet-option";
      btn.innerHTML = `<span>${escapeHtml(pl.name)}</span><span>${exists ? "✓" : "+"}</span>`;
      btn.onclick = () => {
        if (!exists) pl.tracks.push(currentTrackId);
        saveJson(STORAGE_PLAYLISTS_KEY, playlists);
        renderLibraryPlaylists();
        $("sheetBackdrop").classList.remove("open");
      };
      sheet.appendChild(btn);
    });
  }
  $("sheetBackdrop").classList.add("open");
}

function fileToCompressedDataUrl(file, maxSize) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.8));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function renderThemePalette() {
  const palette = $("themePalette");
  palette.innerHTML = "";
  const current = localStorage.getItem(STORAGE_THEME_KEY) || "green-spotify";
  THEMES.forEach((t) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "theme-swatch-btn" + (t.id === current ? " active" : "");
    btn.dataset.theme = t.id;
    btn.style.setProperty("--swatch-color", t.color);
    btn.onclick = () => applyTheme(t.id);
    palette.appendChild(btn);
  });
}

function applyTheme(theme) {
  const valid = THEMES.some((t) => t.id === theme) ? theme : "green-spotify";
  document.documentElement.setAttribute("data-theme", valid);
  localStorage.setItem(STORAGE_THEME_KEY, valid);
  document.querySelectorAll(".theme-swatch-btn").forEach((btn) => btn.classList.toggle("active", btn.dataset.theme === valid));
}

function saveToken(token, expSec = 3600) {
  accessToken = token;
  localStorage.setItem(STORAGE_TOKEN_KEY, token);
  localStorage.setItem(STORAGE_EXP_KEY, String(Date.now() + Math.max(60, Number(expSec) - 60) * 1000));
}
function clearSavedToken() { accessToken = null; localStorage.removeItem(STORAGE_TOKEN_KEY); localStorage.removeItem(STORAGE_EXP_KEY); }
function getValidSavedToken() {
  const t = localStorage.getItem(STORAGE_TOKEN_KEY);
  const exp = Number(localStorage.getItem(STORAGE_EXP_KEY) || 0);
  return t && Date.now() < exp ? t : null;
}

function setPlayIcons(playing) {
  const svg = playing ? PAUSE_SVG : PLAY_SVG;
  $("playPauseBtn").innerHTML = svg;
  $("miniPlayBtn").innerHTML = svg;
}
function togglePlay() { if (!audio.src) return; audio.paused ? audio.play().catch(() => {}) : audio.pause(); }

async function loadTracks() {
  $("status").textContent = "Cargando canciones de Google Drive...";
  const q = `'${FOLDER_ID}' in parents and trashed = false and (mimeType contains 'audio/' or name contains '.mp3' or name contains '.m4a' or name contains '.flac')`;
  const res = await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name,mimeType,createdTime)&pageSize=500`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 401) { clearSavedToken(); $("loginBtn").style.display = "inline-block"; $("status").textContent = "Sesión caducada."; return; }
  const data = await res.json();
  allTracks = (data.files || []).sort((a, b) => a.name.localeCompare(b.name));
  recentUploads = [...allTracks].sort((a, b) => (b.createdTime || "").localeCompare(a.createdTime || ""));
  activeQueue = [...allTracks];
  $("status").textContent = `${allTracks.length} canciones en tu biblioteca`;

  renderTrackList($("recentUploadsList"), recentUploads, recentUploads);
  renderTrackList($("radioTrackList"), allTracks, allTracks);
  renderSearchResults($("searchInput").value);
  updateLikedCount();
}

function renderTrackList(container, list, queueSource) {
  container.innerHTML = "";
  list.forEach((track, i) => {
    const li = document.createElement("li");
    li.className = "track-item" + (track.id === currentTrackId ? " active" : "");

    const idx = document.createElement("span");
    idx.className = "track-index";
    idx.textContent = track.id === currentTrackId ? "♪" : i + 1;

    const title = document.createElement("span");
    title.className = "track-title";
    title.textContent = track.name.replace(/\.[^/.]+$/, "");

    const favBtn = document.createElement("button");
    const isFav = favorites.includes(track.id);
    favBtn.className = "fav-quick" + (isFav ? " active" : "");
    favBtn.textContent = isFav ? "♥" : "+";
    favBtn.onclick = (e) => { e.stopPropagation(); toggleFavorite(track.id); };

    li.append(idx, title, favBtn);
    li.onclick = () => { activeQueue = queueSource; playTrackById(track.id); };
    container.appendChild(li);
  });
}

function toggleFavorite(trackId) {
  favorites = favorites.includes(trackId) ? favorites.filter((id) => id !== trackId) : [...favorites, trackId];
  saveJson(STORAGE_FAVS_KEY, favorites);
  updateFavButtons();
  updateLikedCount();
  renderTrackList($("recentUploadsList"), recentUploads, recentUploads);
  renderSearchResults($("searchInput").value);
}

function updateFavButtons() {
  const isFav = currentTrackId && favorites.includes(currentTrackId);
  $("fpFavBtn").classList.toggle("active", !!isFav);
  $("fpFavBtn").textContent = isFav ? "♥" : "+";
}

function renderEqUI() {
  $("eqEnabled").checked = !!eqState.enabled;
  $("eqPresetSelect").value = EQ_PRESETS[eqState.preset] ? eqState.preset : "custom";

  $("eqEnabled").onchange = () => {
    eqState.enabled = $("eqEnabled").checked;
    saveJson(STORAGE_EQ_KEY, eqState);
    setupEqAudio();
  };

  $("eqPresetSelect").onchange = () => {
    const key = $("eqPresetSelect").value;
    if (!EQ_PRESETS[key]) return;
    eqState.preset = key;
    eqState.gains = [...EQ_PRESETS[key]];
    saveJson(STORAGE_EQ_KEY, eqState);
    renderEqUI();
    setupEqAudio();
  };

  const bandsEl = $("eqBands");
  bandsEl.innerHTML = "";
  EQ_FREQS.forEach((freq, i) => {
    const wrap = document.createElement("div");
    wrap.className = "eq-band";
    const val = eqState.gains[i] ?? 0;
    wrap.innerHTML = `<div class="eq-head"><span>${freq >= 1000 ? freq / 1000 + " kHz" : freq + " Hz"}</span><span id="eqVal${i}">${val} dB</span></div>`;
    const slider = document.createElement("input");
    slider.type = "range"; slider.min = -12; slider.max = 12; slider.step = 1; slider.value = val;
    slider.oninput = () => {
      eqState.gains[i] = Number(slider.value);
      eqState.preset = "custom";
      $("eqPresetSelect").value = "custom";
      $(`eqVal${i}`).textContent = `${slider.value} dB`;
      saveJson(STORAGE_EQ_KEY, eqState);
      if (eqFilters[i]) eqFilters[i].gain.value = eqState.enabled ? eqState.gains[i] : 0;
    };
    wrap.appendChild(slider);
    bandsEl.appendChild(wrap);
  });

  $("eqResetBtn").onclick = () => {
    eqState.preset = "flat";
    eqState.gains = [...EQ_PRESETS.flat];
    saveJson(STORAGE_EQ_KEY, eqState);
    renderEqUI();
    setupEqAudio();
  };
}

function setupEqAudio() {
  try {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
      mediaSource = audioCtx.createMediaElementSource(audio);
      eqFilters = EQ_FREQS.map((freq, i) => {
        const f = audioCtx.createBiquadFilter();
        f.type = i === 0 ? "lowshelf" : i === EQ_FREQS.length - 1 ? "highshelf" : "peaking";
        f.frequency.value = freq;
        f.Q.value = 1;
        return f;
      });
      let node = mediaSource;
      eqFilters.forEach((f) => { node.connect(f); node = f; });
      node.connect(audioCtx.destination);
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
    eqFilters.forEach((f, i) => { f.gain.value = eqState.enabled ? (eqState.gains[i] || 0) : 0; });
  } catch (_) {}
}

function inferAudioMime(track) {
  if (track.mimeType && track.mimeType.startsWith("audio/")) return track.mimeType;
  const n = track.name.toLowerCase();
  if (n.endsWith(".m4a") || n.endsWith(".aac")) return "audio/mp4";
  if (n.endsWith(".flac")) return "audio/flac";
  return "audio/mpeg";
}

async function playTrackById(id) {
  const track = allTracks.find((t) => t.id === id);
  if (!track) return;
  currentTrackId = track.id;
  updateFavButtons();
  const fallback = track.name.replace(/\.[^/.]+$/, "");
  updateMetadataUI(fallback, "Cargando...", "", DEFAULT_COVER);
  renderTrackList($("recentUploadsList"), recentUploads, recentUploads);

  try {
    const res = await fetch(`https://www.googleapis.com/drive/v3/files/${track.id}?alt=media`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (res.status === 401) { clearSavedToken(); $("loginBtn").style.display = "inline-block"; return; }
    const blob = new Blob([await res.blob()], { type: inferAudioMime(track) });
    if (currentBlobUrl) URL.revokeObjectURL(currentBlobUrl);
    currentBlobUrl = URL.createObjectURL(blob);
    audio.src = currentBlobUrl;
    audio.load();
    await audio.play();
    setupEqAudio();

    if (window.jsmediatags) {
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
          updateMetadataUI(t.title || fallback, t.artist || "Artista desconocido", t.album || "", cover);
        },
        onError: () => updateMetadataUI(fallback, "Google Drive", "", DEFAULT_COVER),
      });
    }
  } catch (err) {
    updateMetadataUI(fallback, `Error: ${err.message}`, "", DEFAULT_COVER);
  }
}

function updateMetadataUI(title, artist, album, coverUrl) {
  $("miniCover").src = coverUrl; $("fpCover").src = coverUrl;
  $("miniTitle").textContent = title;
  $("miniAlbum").textContent = album || artist;
  $("fpTitle").textContent = title;
  $("fpSubtitle").textContent = album ? `${artist} • ${album}` : artist;
  $("fpAlbumTop").textContent = album || "MI MÚSICA";
  if ("mediaSession" in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title, artist, album, artwork: [{ src: coverUrl, sizes: "512x512", type: "image/jpeg" }] });
    navigator.mediaSession.setActionHandler("previoustrack", playPrev);
    navigator.mediaSession.setActionHandler("nexttrack", playNext);
  }
}

function playNext() {
  const src = activeQueue.length ? activeQueue : allTracks;
  if (!src.length) return;
  if (isShuffle) return playTrackById(src[Math.floor(Math.random() * src.length)].id);
  const i = src.findIndex((t) => t.id === currentTrackId);
  playTrackById(src[(i + 1) % src.length].id);
}

function playPrev() {
  if (audio.currentTime > 3) { audio.currentTime = 0; return; }
  const src = activeQueue.length ? activeQueue : allTracks;
  if (!src.length) return;
  const i = src.findIndex((t) => t.id === currentTrackId);
  playTrackById(src[(i - 1 + src.length) % src.length].id);
}

function escapeHtml(s) { return s.replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m])); }
function formatTime(sec) { const m = Math.floor(sec / 60), s = Math.floor(sec % 60); return `${m}:${s < 10 ? "0" : ""}${s}`; }