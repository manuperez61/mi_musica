const CLIENT_ID = "978823119683-78rs1b7f1vne1acp3feg67qa4adrvtck.apps.googleusercontent.com";
const FOLDER_ID = "1xAAs-wg-8PIWoFi7UVnXCdncJI1ABnZJ";
const SCOPES = "https://www.googleapis.com/auth/drive.readonly";

const STORAGE_META_CACHE_KEY = "mimusica_track_meta_v1";
const STORAGE_TOKEN_KEY = "mimusica_gd_token";
const STORAGE_EXP_KEY = "mimusica_gd_exp";
const STORAGE_THEME_KEY = "mimusica_theme";
const STORAGE_FAVS_KEY = "mimusica_favorites";
const STORAGE_PLAYLISTS_KEY = "mimusica_playlists";
const STORAGE_RECENT_PL_KEY = "mimusica_recent_playlists";
const STORAGE_EQ_KEY = "mimusica_eq";
const STORAGE_AVATAR_KEY = "mimusica_avatar";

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
let trackMetaCache = {};
let currentTrackId = null, currentBlobUrl = null;
let isShuffle = false, isRepeat = false;
let currentPlaylistId = null;

let favorites = loadJson(STORAGE_FAVS_KEY, []);
let playlists = loadJson(STORAGE_PLAYLISTS_KEY, []);
let recentPlaylistIds = loadJson(STORAGE_RECENT_PL_KEY, []);
let eqState = loadJson(STORAGE_EQ_KEY, { enabled: false, preset: "flat", gains: [0, 0, 0, 0, 0] });

let audioCtx = null, mediaSource = null, eqFilters = [];
let speechRecognition = null;
let ripplesBound = false;

const $ = (id) => document.getElementById(id);
const audio = $("audio");

function loadJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; } catch (_) { return fallback; }
}
function saveJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {}
}
function formatTrackCount(n) {
  return `${n} ${n === 1 ? "canción" : "canciones"}`;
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
  bindPressRipples();

  $("loginBtn").onclick = () => tokenClient?.requestAccessToken({ prompt: "" });
  $("clearSessionBtn").onclick = () => { clearSavedToken(); $("loginBtn").style.display = "inline-block"; $("status").textContent = "Sesión cerrada."; };

  $("avatarBtn").onclick = () => { $("drawer").classList.add("open"); $("drawerBackdrop").classList.add("open"); };
  $("drawerBackdrop").onclick = closeDrawer;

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

  document.querySelectorAll(".tab-btn").forEach((btn) => btn.onclick = () => switchTab(btn.dataset.tab));

  $("openCreatePlaylistRow").onclick = openCreatePlaylistSheet;
  $("openLikedRow").onclick = () => openLikedDetail();
  $("backToLibraryBtn").onclick = () => {
    currentPlaylistId = null;
    $("playlistDetail").style.display = "none";
    $("libraryMenu").style.display = "block";
    renderLibraryPlaylists();
    renderRecentPlaylists();
  };

  $("plAddTracksBtn").onclick = () => { if (currentPlaylistId) openAddTracksPicker(currentPlaylistId); };
  $("plMenuBtn").onclick = () => { if (currentPlaylistId) openPlaylistOptionsSheet(currentPlaylistId); };
  $("plEditBtn").onclick = () => { if (currentPlaylistId) openEditPlaylistSheet(currentPlaylistId); };
  $("plCoverFileInput").onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !currentPlaylistId) return;
    const pl = playlists.find((p) => p.id === currentPlaylistId);
    if (!pl) return;
    pl.cover = await fileToCompressedDataUrl(file, 420);
    saveJson(STORAGE_PLAYLISTS_KEY, playlists);
    renderPlaylistDetail(pl.id);
    renderLibraryPlaylists();
    renderRecentPlaylists();
    e.target.value = "";
  };

  $("searchInput").oninput = () => renderSearchResults($("searchInput").value);
  setupVoiceSearch();
  $("startRadioBtn").onclick = startRandomRadio;

  $("miniPlayer").onclick = () => $("fullPlayer").classList.add("open");
  $("closePlayerBtn").onclick = () => $("fullPlayer").classList.remove("open");
  $("miniPrevBtn").onclick = (e) => { e.stopPropagation(); playPrev(); };
  $("miniPlayBtn").onclick = (e) => { e.stopPropagation(); togglePlay(); };
  $("miniNextBtn").onclick = (e) => { e.stopPropagation(); playNext(); };

  $("fpFavBtn").onclick = () => { if (currentTrackId) openAddToPlaylistsSheet(currentTrackId); };
  $("moreOptionsBtn").onclick = () => { if (currentTrackId) openAddToPlaylistsSheet(currentTrackId); };
  $("sheetBackdrop").onclick = (e) => { if (e.target === $("sheetBackdrop")) closeSheet(); };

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

function bindPressRipples() {
  if (ripplesBound) return;
  ripplesBound = true;
  const selector = ".icon-btn, .fav-quick, .pill-btn, .tab-btn, .btn-accent, .btn-ghost, .sheet-option";
  document.addEventListener("pointerdown", (e) => {
    const target = e.target.closest(selector);
    if (!target) return;

    const rect = target.getBoundingClientRect();
    const x = e.clientX ? e.clientX - rect.left : rect.width / 2;
    const y = e.clientY ? e.clientY - rect.top : rect.height / 2;

    if (getComputedStyle(target).position === "static") target.style.position = "relative";

    const ripple = document.createElement("span");
    ripple.className = "press-ripple";
    ripple.style.setProperty("--ripple-x", `${x}px`);
    ripple.style.setProperty("--ripple-y", `${y}px`);
    target.appendChild(ripple);
    ripple.addEventListener("animationend", () => ripple.remove(), { once: true });
  });
}

function openSheet(innerHtml, { title = "", subtitle = "" } = {}) {
  const sheet = $("sheetContent");
  sheet.style.setProperty("--drag-x", "0px");
  sheet.style.setProperty("--drag-y", "0px");
  sheet.innerHTML = `
    <div class="sheet-drag-handle" id="sheetDragHandle" title="Arrastra para mover">
      <div class="drag-bar"></div>
      <div class="sheet-header-row">
        <div style="font-weight:700;font-size:1.02rem;">${escapeHtml(title)}</div>
        ${subtitle ? `<div style="font-size:0.82rem;color:var(--muted);margin-top:2px;">${escapeHtml(subtitle)}</div>` : ""}
      </div>
    </div>
    <div id="sheetBody">${innerHtml}</div>
  `;
  $("sheetBackdrop").classList.add("open");
  bindSheetDrag(sheet);
}

function closeSheet() {
  $("sheetBackdrop").classList.remove("open");
  const sheet = $("sheetContent");
  sheet.style.setProperty("--drag-x", "0px");
  sheet.style.setProperty("--drag-y", "0px");
}

function bindSheetDrag(sheet) {
  const handle = sheet.querySelector("#sheetDragHandle");
  if (!handle) return;
  let dragging = false, startX = 0, startY = 0, currentX = 0, currentY = 0;

  const onDown = (e) => {
    dragging = true;
    const pt = e.touches ? e.touches[0] : e;
    startX = pt.clientX - currentX;
    startY = pt.clientY - currentY;
  };
  const onMove = (e) => {
    if (!dragging) return;
    const pt = e.touches ? e.touches[0] : e;
    const maxX = Math.max(80, window.innerWidth * 0.35);
    const maxY = Math.max(80, window.innerHeight * 0.3);
    currentX = Math.max(-maxX, Math.min(maxX, pt.clientX - startX));
    currentY = Math.max(-maxY, Math.min(maxY, pt.clientY - startY));
    sheet.style.setProperty("--drag-x", `${currentX}px`);
    sheet.style.setProperty("--drag-y", `${currentY}px`);
  };
  const onUp = () => { dragging = false; };

  handle.onmousedown = onDown;
  window.addEventListener("mousemove", onMove);
  window.addEventListener("mouseup", onUp, { once: true });
  handle.addEventListener("touchstart", onDown, { passive: true });
  window.addEventListener("touchmove", onMove, { passive: true });
  window.addEventListener("touchend", onUp, { once: true });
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
    currentPlaylistId = null;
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

function getPlaylistCover(pl) {
  if (pl.cover) return { type: "img", src: pl.cover };
  const lastTrackId = pl.tracks[pl.tracks.length - 1];
  const lastCover = lastTrackId && trackMetaCache[lastTrackId]?.cover;
  if (lastCover && lastCover !== DEFAULT_COVER) return { type: "img", src: lastCover };
  return { type: "icon" };
}

function recordRecentPlaylist(id) {
  recentPlaylistIds = [id, ...recentPlaylistIds.filter((x) => x !== id)].slice(0, 6);
  saveJson(STORAGE_RECENT_PL_KEY, recentPlaylistIds);
  renderRecentPlaylists();
}

function renderRecentPlaylists() {
  const grid = $("recentPlaylistsGrid");
  grid.innerHTML = "";

  const entries = recentPlaylistIds
    .map((id) => {
      if (id === LIKED_PLAYLIST_ID) return { id: LIKED_PLAYLIST_ID, name: "Canciones que te gustan", isLiked: true };
      const pl = playlists.find((p) => p.id === id);
      return pl ? { ...pl, isLiked: false } : null;
    })
    .filter(Boolean)
    .slice(0, 6);

  if (!entries.length && favorites.length) {
    entries.push({ id: LIKED_PLAYLIST_ID, name: "Canciones que te gustan", isLiked: true });
  }

  if (!entries.length) {
    grid.innerHTML = `<div style="grid-column:1/-1;font-size:0.84rem;color:var(--muted);">Abre una playlist o añade favoritos para verlos aquí.</div>`;
    return;
  }

  entries.forEach((item) => {
    const card = document.createElement("div");
    card.className = "recent-pl-card";
    let thumbHtml = MUSIC_NOTE_SVG;
    if (item.isLiked) thumbHtml = HEART_SVG;
    else {
      const cover = getPlaylistCover(item);
      if (cover.type === "img") thumbHtml = `<img src="${cover.src}" alt="" />`;
    }
    card.innerHTML = `<div class="recent-pl-thumb">${thumbHtml}</div><div class="recent-pl-name">${escapeHtml(item.name)}</div>`;
    card.onclick = () => {
      switchTab("library");
      if (item.isLiked) openLikedDetail();
      else openPlaylistDetail(item.id);
    };
    grid.appendChild(card);
  });
}

function openAddToPlaylistsSheet(trackId) {
  const track = allTracks.find((t) => t.id === trackId);
  const title = trackMetaCache[trackId]?.title || track?.name.replace(/\.[^/.]+$/, "") || "Canción";

  const selected = new Set(favorites);
  if (!selected.has(trackId)) selected.add(trackId);
  const selectedPlaylists = new Set(
    playlists.filter((pl) => pl.tracks.includes(trackId)).map((pl) => pl.id)
  );

  openSheet(`
    <div id="multiSelectList"></div>
    <div class="sheet-footer">
      <button type="button" class="btn-ghost" id="cancelMultiBtn">Cancelar</button>
      <button type="button" class="btn-accent" id="confirmMultiBtn">Listo</button>
    </div>
  `, { title: "Guardar en playlists", subtitle: title });

  const listEl = $("multiSelectList");

  const likedRow = document.createElement("div");
  const isLikedChecked = selected.has(trackId);
  likedRow.className = "picker-row" + (isLikedChecked ? " checked" : "");
  likedRow.dataset.checked = isLikedChecked ? "1" : "0";
  likedRow.innerHTML = `
    <div class="picker-thumb">${HEART_SVG}</div>
    <div style="min-width:0;flex:1;">
      <div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Canciones que te gustan</div>
      <div style="font-size:0.75rem;color:var(--muted);">${formatTrackCount(favorites.length)}</div>
    </div>
    <div class="check-square">${isLikedChecked ? "✓" : ""}</div>
  `;
  likedRow.onclick = () => {
    const next = !(likedRow.dataset.checked === "1");
    likedRow.dataset.checked = next ? "1" : "0";
    likedRow.classList.toggle("checked", next);
    likedRow.querySelector(".check-square").textContent = next ? "✓" : "";
  };
  listEl.appendChild(likedRow);

  playlists.forEach((pl) => {
    const checked = selectedPlaylists.has(pl.id);
    const cover = getPlaylistCover(pl);
    const thumbHtml = cover.type === "img" ? `<img src="${cover.src}" alt="" />` : MUSIC_NOTE_SVG;

    const row = document.createElement("div");
    row.className = "picker-row" + (checked ? " checked" : "");
    row.dataset.id = pl.id;
    row.dataset.checked = checked ? "1" : "0";
    row.innerHTML = `
      <div class="picker-thumb">${thumbHtml}</div>
      <div style="min-width:0;flex:1;">
        <div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(pl.name)}</div>
        <div style="font-size:0.75rem;color:var(--muted);">${formatTrackCount(pl.tracks.length)}</div>
      </div>
      <div class="check-square">${checked ? "✓" : ""}</div>
    `;
    row.onclick = () => {
      const next = !(row.dataset.checked === "1");
      row.dataset.checked = next ? "1" : "0";
      row.classList.toggle("checked", next);
      row.querySelector(".check-square").textContent = next ? "✓" : "";
    };
    listEl.appendChild(row);
  });

  $("cancelMultiBtn").onclick = closeSheet;
  $("confirmMultiBtn").onclick = () => {
    const wantLiked = likedRow.dataset.checked === "1";
    favorites = wantLiked
      ? Array.from(new Set([...favorites, trackId]))
      : favorites.filter((id) => id !== trackId);
    saveJson(STORAGE_FAVS_KEY, favorites);
    if (wantLiked) recordRecentPlaylist(LIKED_PLAYLIST_ID);

    listEl.querySelectorAll(".picker-row[data-id]").forEach((row) => {
      const pl = playlists.find((p) => p.id === row.dataset.id);
      if (!pl) return;
      const wantInPl = row.dataset.checked === "1";
      if (wantInPl && !pl.tracks.includes(trackId)) pl.tracks.push(trackId);
      if (!wantInPl) pl.tracks = pl.tracks.filter((id) => id !== trackId);
    });
    saveJson(STORAGE_PLAYLISTS_KEY, playlists);

    updateFavButtons();
    updateLikedCount();
    refreshAllTrackLists();
    renderLibraryPlaylists();
    renderRecentPlaylists();
    if (currentPlaylistId) renderPlaylistDetail(currentPlaylistId);
    closeSheet();
  };
}

function openCreatePlaylistSheet() {
  openSheet(`
    <input type="text" class="field" id="sheetPlaylistName" placeholder="Nombre de la playlist" />
    <input type="text" class="field" id="sheetPlaylistDesc" placeholder="Descripción (opcional)" />
    <label style="display:block;font-size:0.84rem;color:var(--muted);margin-bottom:6px;">Imagen de portada (opcional)</label>
    <input type="file" class="field" id="sheetPlaylistCover" accept="image/*" />
    <div class="sheet-footer">
      <button type="button" class="btn-ghost" id="cancelCreatePlBtn">Cancelar</button>
      <button type="button" class="btn-accent" id="sheetSavePlaylistBtn">Crear</button>
    </div>
  `, { title: "Nueva playlist" });

  $("cancelCreatePlBtn").onclick = closeSheet;
  $("sheetSavePlaylistBtn").onclick = async () => {
    const name = $("sheetPlaylistName").value.trim();
    if (!name) return;
    const description = $("sheetPlaylistDesc").value.trim();
    const file = $("sheetPlaylistCover").files?.[0];
    const cover = file ? await fileToCompressedDataUrl(file, 420) : "";
    const id = String(Date.now());
    playlists.push({ id, name, description, cover, tracks: [] });
    saveJson(STORAGE_PLAYLISTS_KEY, playlists);
    renderLibraryPlaylists();
    closeSheet();
    openPlaylistDetail(id);
  };
}

function openEditPlaylistSheet(id) {
  const pl = playlists.find((p) => p.id === id);
  if (!pl) return;
  openSheet(`
    <input type="text" class="field" id="editPlName" value="${escapeHtml(pl.name)}" placeholder="Nombre" />
    <input type="text" class="field" id="editPlDesc" value="${escapeHtml(pl.description || "")}" placeholder="Descripción" />
    <div class="sheet-footer">
      <button type="button" class="btn-ghost" id="cancelEditPlBtn">Cancelar</button>
      <button type="button" class="btn-accent" id="savePlEditBtn">Listo</button>
    </div>
  `, { title: "Editar playlist" });

  $("cancelEditPlBtn").onclick = closeSheet;
  $("savePlEditBtn").onclick = () => {
    const name = $("editPlName").value.trim();
    if (name) pl.name = name;
    pl.description = $("editPlDesc").value.trim();
    saveJson(STORAGE_PLAYLISTS_KEY, playlists);
    renderPlaylistDetail(pl.id);
    renderLibraryPlaylists();
    renderRecentPlaylists();
    closeSheet();
  };
}

function openPlaylistOptionsSheet(id) {
  const pl = playlists.find((p) => p.id === id);
  if (!pl) return;
  openSheet(`<div id="plOptsList"></div>`, { title: pl.name });
  const wrap = $("plOptsList");

  const addBtn = document.createElement("button");
  addBtn.className = "sheet-option";
  addBtn.innerHTML = `<span>Añadir canciones</span><span>+</span>`;
  addBtn.onclick = () => openAddTracksPicker(id);

  const editBtn = document.createElement("button");
  editBtn.className = "sheet-option";
  editBtn.innerHTML = `<span>Editar nombre y descripción</span><span>✎</span>`;
  editBtn.onclick = () => openEditPlaylistSheet(id);

  const photoBtn = document.createElement("button");
  photoBtn.className = "sheet-option";
  photoBtn.innerHTML = `<span>${pl.cover ? "Cambiar foto" : "Elegir foto"}</span><span>🖼</span>`;
  photoBtn.onclick = () => { closeSheet(); $("plCoverFileInput").click(); };

  const clearCoverBtn = document.createElement("button");
  clearCoverBtn.className = "sheet-option";
  clearCoverBtn.innerHTML = `<span>Quitar foto (usar canción o icono)</span><span>×</span>`;
  clearCoverBtn.onclick = () => {
    pl.cover = "";
    saveJson(STORAGE_PLAYLISTS_KEY, playlists);
    renderPlaylistDetail(id);
    renderLibraryPlaylists();
    renderRecentPlaylists();
    closeSheet();
  };

  wrap.append(addBtn, editBtn, photoBtn, clearCoverBtn);
}

function openAddTracksPicker(playlistId) {
  const pl = playlists.find((p) => p.id === playlistId);
  if (!pl) return;
  const draftTracks = new Set(pl.tracks);
  openSheet(`
    <input type="text" class="field" id="pickerSearch" placeholder="Buscar por canción, artista o álbum..." />
    <div id="pickerList"></div>
    <div class="sheet-footer">
      <button type="button" class="btn-ghost" id="cancelPickerBtn">Cancelar</button>
      <button type="button" class="btn-accent" id="savePickerBtn">Listo</button>
    </div>
  `, { title: `Añadir a ${pl.name}` });

  const renderPicker = (q = "") => {
    const query = q.toLowerCase().trim();
    const pickerList = $("pickerList");
    pickerList.innerHTML = "";

    allTracks
      .filter((t) => {
        const meta = trackMetaCache[t.id] || {};
        const hay = `${t.name} ${meta.title || ""} ${meta.artist || ""} ${meta.album || ""}`.toLowerCase();
        return !query || hay.includes(query);
      })
      .forEach((track) => {
        const checked = draftTracks.has(track.id);
        const meta = trackMetaCache[track.id] || {};
        const row = document.createElement("div");
        row.className = "picker-row" + (checked ? " checked" : "");
        row.innerHTML = `
          <div style="min-width:0;flex:1;">
            <div style="font-size:0.92rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(meta.title || track.name.replace(/\.[^/.]+$/, ""))}</div>
            <div style="font-size:0.76rem;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(meta.artist || "Biblioteca Drive")}</div>
          </div>
          <div class="check-square">${checked ? "✓" : ""}</div>
        `;
        row.onclick = () => {
          if (draftTracks.has(track.id)) draftTracks.delete(track.id);
          else draftTracks.add(track.id);
          renderPicker($("pickerSearch").value);
        };
        pickerList.appendChild(row);
      });
  };

  renderPicker("");
  $("pickerSearch").oninput = (e) => renderPicker(e.target.value);
  $("cancelPickerBtn").onclick = closeSheet;
  $("savePickerBtn").onclick = () => {
    pl.tracks = Array.from(draftTracks);
    saveJson(STORAGE_PLAYLISTS_KEY, playlists);
    renderPlaylistDetail(pl.id);
    renderLibraryPlaylists();
    renderRecentPlaylists();
    closeSheet();
  };
}

function updateLikedCount() {
  $("likedCountSub").textContent = formatTrackCount(favorites.length);
}

function renderLibraryPlaylists() {
  const container = $("libraryPlaylistsList");
  container.innerHTML = "";
  playlists.forEach((pl) => {
    const cover = getPlaylistCover(pl);
    const thumbHtml = cover.type === "img" ? `<img src="${cover.src}" alt="" />` : MUSIC_NOTE_SVG;
    const row = document.createElement("div");
    row.className = "library-row";
    row.innerHTML = `
      <div class="library-thumb">${thumbHtml}</div>
      <div class="library-meta">
        <div class="library-title">${escapeHtml(pl.name)}</div>
        <div class="library-sub">${formatTrackCount(pl.tracks.length)}</div>
      </div>
    `;
    row.onclick = () => openPlaylistDetail(pl.id);
    container.appendChild(row);
  });
}

function openPlaylistDetail(id) {
  const pl = playlists.find((p) => p.id === id);
  if (!pl) return;
  currentPlaylistId = id;
  recordRecentPlaylist(id);
  $("libraryMenu").style.display = "none";
  $("playlistDetail").style.display = "block";
  $("plTopbarActions").style.display = "flex";
  $("plHeroBtns").style.display = "flex";
  renderPlaylistDetail(id);
}

function openLikedDetail() {
  currentPlaylistId = null;
  recordRecentPlaylist(LIKED_PLAYLIST_ID);
  $("libraryMenu").style.display = "none";
  $("playlistDetail").style.display = "block";
  $("plTopbarActions").style.display = "none";
  $("plHeroBtns").style.display = "none";
  $("plHeroCover").innerHTML = HEART_SVG;
  $("plHeroTitle").textContent = "Canciones que te gustan";
  $("plHeroDesc").textContent = formatTrackCount(favorites.length);
  const tracks = allTracks.filter((t) => favorites.includes(t.id));
  renderTrackList($("playlistTracksList"), tracks, tracks);
}

function renderPlaylistDetail(id) {
  const pl = playlists.find((p) => p.id === id);
  if (!pl) return;
  const cover = getPlaylistCover(pl);
  $("plHeroCover").innerHTML = cover.type === "img" ? `<img src="${cover.src}" alt="" />` : MUSIC_NOTE_SVG;
  $("plHeroTitle").textContent = pl.name;
  $("plHeroDesc").textContent = pl.description || formatTrackCount(pl.tracks.length);
  $("plCoverBtnLabel").textContent = pl.cover ? "Cambiar foto" : "Elegir foto";
  const tracks = pl.tracks.map((tid) => allTracks.find((t) => t.id === tid)).filter(Boolean);
  renderTrackList($("playlistTracksList"), tracks, tracks, { playlistId: pl.id });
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
  const matches = q ? allTracks.filter((t) => {
    const m = trackMetaCache[t.id] || {};
    return `${t.name} ${m.title || ""} ${m.artist || ""} ${m.album || ""}`.toLowerCase().includes(q);
  }) : allTracks;
  renderTrackList($("searchTrackList"), matches, matches);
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
  $("status").textContent = formatTrackCount(allTracks.length) + " en tu biblioteca";

  refreshAllTrackLists();
  renderLibraryPlaylists();
  renderRecentPlaylists();
  updateLikedCount();
}

function refreshAllTrackLists() {
  renderTrackList($("recentUploadsList"), recentUploads, recentUploads);
  renderTrackList($("radioTrackList"), activeQueue.length ? activeQueue : allTracks, activeQueue.length ? activeQueue : allTracks);
  renderSearchResults($("searchInput").value);
}

function renderTrackList(container, list, queueSource, opts = {}) {
  container.innerHTML = "";
  list.forEach((track, i) => {
    const li = document.createElement("li");
    li.className = "track-item" + (track.id === currentTrackId ? " active" : "");

    const idx = document.createElement("span");
    idx.className = "track-index";
    idx.textContent = track.id === currentTrackId ? "♪" : i + 1;

    const meta = trackMetaCache[track.id];
    const metaDiv = document.createElement("div");
    metaDiv.className = "track-meta";
    metaDiv.innerHTML = `<div class="track-title">${escapeHtml(meta?.title || track.name.replace(/\.[^/.]+$/, ""))}</div>` +
      (meta?.artist ? `<div class="track-sub">${escapeHtml(meta.artist)}</div>` : "");

    const actionBtn = document.createElement("button");
    if (opts.playlistId) {
      actionBtn.className = "fav-quick";
      actionBtn.textContent = "×";
      actionBtn.title = "Quitar de la playlist";
      actionBtn.onclick = (e) => {
        e.stopPropagation();
        const pl = playlists.find((p) => p.id === opts.playlistId);
        if (!pl) return;
        pl.tracks = pl.tracks.filter((x) => x !== track.id);
        saveJson(STORAGE_PLAYLISTS_KEY, playlists);
        renderPlaylistDetail(pl.id);
        renderLibraryPlaylists();
        renderRecentPlaylists();
      };
    } else {
      const isFav = favorites.includes(track.id);
      actionBtn.className = "fav-quick" + (isFav ? " active" : "");
      actionBtn.textContent = isFav ? "♥" : "+";
      actionBtn.onclick = (e) => { e.stopPropagation(); openAddToPlaylistsSheet(track.id); };
    }

    li.append(idx, metaDiv, actionBtn);
    li.onclick = () => { activeQueue = queueSource; playTrackById(track.id); };
    container.appendChild(li);
  });
}

function updateFavButtons() {
  const isFav = currentTrackId && favorites.includes(currentTrackId);
  $("fpFavBtn").classList.toggle("active", !!isFav);
  $("fpFavBtn").textContent = isFav ? "♥" : "+";
}

function renderEqUI() {
  $("eqEnabled").checked = !!eqState.enabled;
  $("eqPresetSelect").value = EQ_PRESETS[eqState.preset] ? eqState.preset : "custom";
  $("eqEnabled").onchange = () => { eqState.enabled = $("eqEnabled").checked; saveJson(STORAGE_EQ_KEY, eqState); setupEqAudio(); };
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
  $("eqResetBtn").onclick = () => { eqState.preset = "flat"; eqState.gains = [...EQ_PRESETS.flat]; saveJson(STORAGE_EQ_KEY, eqState); renderEqUI(); setupEqAudio(); };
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
  refreshAllTrackLists();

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
          const title = t.title || fallback;
          const artist = t.artist || "Artista desconocido";
          const album = t.album || "";
          trackMetaCache[track.id] = { title, artist, album, cover };
          updateMetadataUI(title, artist, album, cover);
          refreshAllTrackLists();
          if (currentPlaylistId) renderPlaylistDetail(currentPlaylistId);
          renderLibraryPlaylists();
          renderRecentPlaylists();
        },
        onError: () => {
          trackMetaCache[track.id] = { title: fallback, artist: "Google Drive", album: "", cover: DEFAULT_COVER };
          updateMetadataUI(fallback, "Google Drive", "", DEFAULT_COVER);
          refreshAllTrackLists();
        },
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

function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m])); }
function formatTime(sec) { const m = Math.floor(sec / 60), s = Math.floor(sec % 60); return `${m}:${s < 10 ? "0" : ""}${s}`; }