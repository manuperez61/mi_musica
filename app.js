const CLIENT_ID = "978823119683-78rs1b7f1vne1acp3feg67qa4adrvtck.apps.googleusercontent.com";
const FOLDER_ID = "1xAAs-wg-8PIWoFi7UVnXCdncJI1ABnZJ";
const SCOPES = "https://www.googleapis.com/auth/drive.readonly";

const STORAGE_TOKEN_KEY = "mimusica_gd_token";
const STORAGE_EXP_KEY = "mimusica_gd_exp";

const PLAY_SVG = `<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>`;
const PAUSE_SVG = `<svg viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>`;
const DEFAULT_COVER = "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><rect width="300" height="300" fill="#222"/><path d="M180 70v105.5c-5.9-3.4-12.7-5.5-20-5.5-22.1 0-40 17.9-40 40s17.9 40 40 40 40-17.9 40-40V110h40V70h-60z" fill="#555"/></svg>`
);

let tokenClient;
let accessToken = null;
let allTracks = [];
let filteredTracks = [];
let currentTrackId = null;
let currentBlobUrl = null;
let currentCoverUrl = DEFAULT_COVER;
let isShuffle = false;
let isRepeat = false;

const loginBtn = document.getElementById("loginBtn");
const statusEl = document.getElementById("status");
const searchInput = document.getElementById("searchInput");
const trackList = document.getElementById("trackList");
const audio = document.getElementById("audio");

const miniPlayer = document.getElementById("miniPlayer");
const miniCover = document.getElementById("miniCover");
const miniTitle = document.getElementById("miniTitle");
const miniArtist = document.getElementById("miniArtist");
const miniPlayBtn = document.getElementById("miniPlayBtn");
const miniProgressFill = document.getElementById("miniProgressFill");

const fullPlayer = document.getElementById("fullPlayer");
const closePlayerBtn = document.getElementById("closePlayerBtn");
const fpAlbumTop = document.getElementById("fpAlbumTop");
const fpCover = document.getElementById("fpCover");
const fpTitle = document.getElementById("fpTitle");
const fpSubtitle = document.getElementById("fpSubtitle");

const playPauseBtn = document.getElementById("playPauseBtn");
const prevBtn = document.getElementById("prevBtn");
const nextBtn = document.getElementById("nextBtn");
const shuffleBtn = document.getElementById("shuffleBtn");
const repeatBtn = document.getElementById("repeatBtn");
const seekBar = document.getElementById("seekBar");
const currentTimeEl = document.getElementById("currentTime");
const durationEl = document.getElementById("duration");

window.onload = async () => {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");

  miniCover.src = DEFAULT_COVER;
  fpCover.src = DEFAULT_COVER;
  setPlayIcons(false);

  const initOAuth = () => {
    if (!window.google?.accounts?.oauth2) {
      setTimeout(initOAuth, 150);
      return;
    }

    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPES,
      callback: async (tokenResponse) => {
        if (tokenResponse.error) {
          statusEl.textContent = "Error de autenticación: " + tokenResponse.error;
          loginBtn.style.display = "inline-block";
          return;
        }
        saveToken(tokenResponse.access_token, tokenResponse.expires_in);
        loginBtn.style.display = "none";
        await loadTracks();
      },
    });
  };
  initOAuth();

  loginBtn.addEventListener("click", () => {
    if (tokenClient) tokenClient.requestAccessToken({ prompt: "" });
  });

  miniPlayer.addEventListener("click", () => fullPlayer.classList.add("open"));
  closePlayerBtn.addEventListener("click", () => fullPlayer.classList.remove("open"));

  miniPlayBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    togglePlay();
  });

  playPauseBtn.addEventListener("click", togglePlay);
  prevBtn.addEventListener("click", playPrev);
  nextBtn.addEventListener("click", playNext);

  shuffleBtn.addEventListener("click", () => {
    isShuffle = !isShuffle;
    shuffleBtn.classList.toggle("active", isShuffle);
  });

  repeatBtn.addEventListener("click", () => {
    isRepeat = !isRepeat;
    repeatBtn.classList.toggle("active", isRepeat);
  });

  searchInput.addEventListener("input", () => {
    const q = searchInput.value.toLowerCase().trim();
    filteredTracks = allTracks.filter((t) => t.name.toLowerCase().includes(q));
    renderList();
  });

  audio.addEventListener("play", () => setPlayIcons(true));
  audio.addEventListener("pause", () => setPlayIcons(false));
  audio.addEventListener("ended", () => {
    if (isRepeat) {
      audio.currentTime = 0;
      audio.play().catch(() => {});
    } else {
      playNext();
    }
  });

  audio.addEventListener("timeupdate", () => {
    if (!isNaN(audio.duration) && audio.duration > 0) {
      const pct = (audio.currentTime / audio.duration) * 100;
      seekBar.value = pct;
      miniProgressFill.style.width = `${pct}%`;
      currentTimeEl.textContent = formatTime(audio.currentTime);
      durationEl.textContent = formatTime(audio.duration);
    }
  });

  seekBar.addEventListener("input", () => {
    if (!isNaN(audio.duration) && audio.duration > 0) {
      audio.currentTime = (seekBar.value / 100) * audio.duration;
    }
  });

  const savedToken = getValidSavedToken();
  if (savedToken) {
    accessToken = savedToken;
    loginBtn.style.display = "none";
    await loadTracks();
  }
};

function saveToken(token, expiresInSec = 3600) {
  accessToken = token;
  const expTime = Date.now() + Math.max(60, Number(expiresInSec) - 60) * 1000;
  try {
    localStorage.setItem(STORAGE_TOKEN_KEY, token);
    localStorage.setItem(STORAGE_EXP_KEY, String(expTime));
  } catch (_) {}
}

function clearSavedToken() {
  accessToken = null;
  try {
    localStorage.removeItem(STORAGE_TOKEN_KEY);
    localStorage.removeItem(STORAGE_EXP_KEY);
  } catch (_) {}
}

function getValidSavedToken() {
  try {
    const token = localStorage.getItem(STORAGE_TOKEN_KEY);
    const exp = Number(localStorage.getItem(STORAGE_EXP_KEY) || 0);
    if (token && Date.now() < exp) return token;
  } catch (_) {}
  return null;
}

function setPlayIcons(isPlaying) {
  const icon = isPlaying ? PAUSE_SVG : PLAY_SVG;
  playPauseBtn.innerHTML = icon;
  miniPlayBtn.innerHTML = icon;
}

function togglePlay() {
  if (!audio.src) return;
  if (audio.paused) audio.play().catch(() => {});
  else audio.pause();
}

async function loadTracks() {
  statusEl.textContent = "Cargando canciones de Google Drive...";
  const query = `'${FOLDER_ID}' in parents and trashed = false and (mimeType contains 'audio/' or name contains '.mp3' or name contains '.m4a' or name contains '.flac')`;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name,mimeType)&pageSize=500`;

  try {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (res.status === 401) {
      clearSavedToken();
      loginBtn.style.display = "inline-block";
      statusEl.textContent = "Sesión caducada. Pulsa Conectar Drive.";
      return;
    }

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = await res.json();
    if (!data.files || data.files.length === 0) {
      statusEl.textContent = "No se encontraron archivos de audio en la carpeta.";
      return;
    }

    allTracks = data.files.sort((a, b) => a.name.localeCompare(b.name));
    filteredTracks = [...allTracks];
    statusEl.textContent = `${allTracks.length} canciones en tu biblioteca`;
    searchInput.style.display = "block";
    renderList();
  } catch (err) {
    statusEl.textContent = `Error al cargar la biblioteca: ${err.message}`;
  }
}

function renderList() {
  trackList.innerHTML = "";
  filteredTracks.forEach((track, i) => {
    const li = document.createElement("li");
    if (track.id === currentTrackId) li.className = "active";

    const indexSpan = document.createElement("span");
    indexSpan.className = "track-index";
    indexSpan.textContent = track.id === currentTrackId ? "♪" : i + 1;

    const titleDiv = document.createElement("div");
    titleDiv.className = "track-title";
    titleDiv.textContent = track.name.replace(/\.[^/.]+$/, "");

    li.appendChild(indexSpan);
    li.appendChild(titleDiv);
    li.onclick = () => playTrackById(track.id);
    trackList.appendChild(li);
  });
}

function inferAudioMime(track) {
  if (track.mimeType && track.mimeType.startsWith("audio/")) return track.mimeType;
  const lower = track.name.toLowerCase();
  if (lower.endsWith(".m4a") || lower.endsWith(".aac")) return "audio/mp4";
  if (lower.endsWith(".flac")) return "audio/flac";
  if (lower.endsWith(".ogg")) return "audio/ogg";
  return "audio/mpeg";
}

async function playTrackById(id) {
  const track = allTracks.find((t) => t.id === id);
  if (!track) return;

  currentTrackId = track.id;
  const fallbackName = track.name.replace(/\.[^/.]+$/, "");
  updateMetadataUI(fallbackName, "Cargando...", "", DEFAULT_COVER);
  renderList();

  try {
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${track.id}?alt=media`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );

    if (res.status === 401) {
      clearSavedToken();
      loginBtn.style.display = "inline-block";
      updateMetadataUI(fallbackName, "Sesión caducada", "", DEFAULT_COVER);
      return;
    }

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const rawBlob = await res.blob();
    const mime = inferAudioMime(track);
    const blob = new Blob([rawBlob], { type: mime });

    if (currentBlobUrl) URL.revokeObjectURL(currentBlobUrl);
    currentBlobUrl = URL.createObjectURL(blob);

    audio.src = currentBlobUrl;
    audio.load();
    await audio.play();

    if (window.jsmediatags) {
      window.jsmediatags.read(blob, {
        onSuccess: (tag) => {
          const t = tag.tags || {};
          const title = t.title || fallbackName;
          const artist = t.artist || "Artista desconocido";
          const album = t.album || "Álbum desconocido";
          let cover = DEFAULT_COVER;

          if (t.picture && t.picture.data && t.picture.data.length) {
            const { data, format } = t.picture;
            const bytes = new Uint8Array(data);
            let binary = "";
            const chunkSize = 0x8000;
            for (let i = 0; i < bytes.length; i += chunkSize) {
              binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
            }
            cover = `data:${format || "image/jpeg"};base64,${window.btoa(binary)}`;
          }
          updateMetadataUI(title, artist, album, cover);
        },
        onError: () => updateMetadataUI(fallbackName, "Google Drive", "", DEFAULT_COVER),
      });
    } else {
      updateMetadataUI(fallbackName, "Google Drive", "", DEFAULT_COVER);
    }
  } catch (err) {
    console.error(err);
    updateMetadataUI(fallbackName, `Error: ${err.message}`, "", DEFAULT_COVER);
  }
}

function updateMetadataUI(title, artist, album, coverUrl) {
  currentCoverUrl = coverUrl;
  miniCover.src = coverUrl;
  fpCover.src = coverUrl;

  miniTitle.textContent = title;
  miniArtist.textContent = artist;

  fpTitle.textContent = title;
  fpSubtitle.textContent = album ? `${artist} • ${album}` : artist;
  fpAlbumTop.textContent = album || "MI MÚSICA";

  if ("mediaSession" in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title,
      artist,
      album,
      artwork: [{ src: coverUrl, sizes: "512x512", type: "image/jpeg" }],
    });
    navigator.mediaSession.setActionHandler("previoustrack", playPrev);
    navigator.mediaSession.setActionHandler("nexttrack", playNext);
  }
}

function playNext() {
  if (allTracks.length === 0) return;
  if (isShuffle) {
    const randomTrack = allTracks[Math.floor(Math.random() * allTracks.length)];
    playTrackById(randomTrack.id);
    return;
  }
  const idx = allTracks.findIndex((t) => t.id === currentTrackId);
  playTrackById(allTracks[(idx + 1) % allTracks.length].id);
}

function playPrev() {
  if (allTracks.length === 0) return;
  if (audio.currentTime > 3) {
    audio.currentTime = 0;
    return;
  }
  const idx = allTracks.findIndex((t) => t.id === currentTrackId);
  playTrackById(allTracks[(idx - 1 + allTracks.length) % allTracks.length].id);
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}