const CLIENT_ID = "978823119683-78rs1b7f1vne1acp3feg67qa4adrvtck.apps.googleusercontent.com";
const FOLDER_ID = "1xAAs-wg-8PIWoFi7UVnXCdncJI1ABnZJ";
const SCOPES = "https://www.googleapis.com/auth/drive.readonly";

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

window.onload = () => {
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");

  // Inicializar iconos y portadas por defecto
  miniCover.src = DEFAULT_COVER;
  fpCover.src = DEFAULT_COVER;
  setPlayIcons(false);

  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: CLIENT_ID,
    scope: SCOPES,
    callback: async (tokenResponse) => {
      if (tokenResponse.error) {
        statusEl.textContent = "Error de autenticación: " + tokenResponse.error;
        return;
      }
      accessToken = tokenResponse.access_token;
      loginBtn.style.display = "none";
      await loadTracks();
    },
  });

  loginBtn.addEventListener("click", () => tokenClient.requestAccessToken());

  // Abrir / cerrar reproductor completo
  miniPlayer.addEventListener("click", () => fullPlayer.classList.add("open"));
  closePlayerBtn.addEventListener("click", () => fullPlayer.classList.remove("open"));

  // Evitar que el botón de play de la mini-barra abra el reproductor completo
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
    filteredTracks = allTracks.filter(t => t.name.toLowerCase().includes(q));
    renderList();
  });

  audio.addEventListener("play", () => setPlayIcons(true));
  audio.addEventListener("pause", () => setPlayIcons(false));
  audio.addEventListener("ended", () => {
    if (isRepeat) {
      audio.currentTime = 0;
      audio.play();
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
};

function setPlayIcons(isPlaying) {
  const icon = isPlaying ? PAUSE_SVG : PLAY_SVG;
  playPauseBtn.innerHTML = icon;
  miniPlayBtn.innerHTML = icon;
}

function togglePlay() {
  if (!audio.src) return;
  if (audio.paused) audio.play();
  else audio.pause();
}

async function loadTracks() {
  statusEl.textContent = "Cargando canciones de Google Drive...";
  const query = `'${FOLDER_ID}' in parents and trashed = false and (mimeType contains 'audio/' or name contains '.mp3' or name contains '.m4a' or name contains '.flac')`;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name,mimeType)&pageSize=500`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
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
}

function renderList() {
  trackList.innerHTML = "";
  filteredTracks.forEach((track, i) => {
    const li = document.createElement("li");
    if (track.id === currentTrackId) li.className = "active";

    const indexSpan = document.createElement("span");
    indexSpan.className = "track-index";
    indexSpan.textContent = track.id === currentTrackId ? "♪" : (i + 1);

    const titleDiv = document.createElement("div");
    titleDiv.className = "track-title";
    titleDiv.textContent = track.name.replace(/\.[^/.]+$/, "");

    li.appendChild(indexSpan);
    li.appendChild(titleDiv);
    li.onclick = () => playTrackById(track.id);
    trackList.appendChild(li);
  });
}

async function playTrackById(id) {
  const track = allTracks.find(t => t.id === id);
  if (!track) return;

  currentTrackId = track.id;
  const fallbackName = track.name.replace(/\.[^/.]+$/, "");
  updateMetadataUI(fallbackName, "Cargando...", "", DEFAULT_COVER);
  renderList();

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${track.id}?alt=media`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  const blob = await res.blob();

  if (currentBlobUrl) URL.revokeObjectURL(currentBlobUrl);
  currentBlobUrl = URL.createObjectURL(blob);

  audio.src = currentBlobUrl;
  audio.play();

  // Extraer metadatos (título, artista, álbum y portada) si existen en el archivo
  if (window.jsmediatags) {
    window.jsmediatags.read(blob, {
      onSuccess: (tag) => {
        const t = tag.tags;
        const title = t.title || fallbackName;
        const artist = t.artist || "Artista desconocido";
        const album = t.album || "Álbum desconocido";
        let cover = DEFAULT_COVER;

        if (t.picture) {
          const { data, format } = t.picture;
          let base64 = "";
          for (let i = 0; i < data.length; i++) base64 += String.fromCharCode(data[i]);
          cover = `data:${format};base64,${window.btoa(base64)}`;
        }
        updateMetadataUI(title, artist, album, cover);
      },
      onError: () => updateMetadataUI(fallbackName, "Google Drive", "", DEFAULT_COVER),
    });
  } else {
    updateMetadataUI(fallbackName, "Google Drive", "", DEFAULT_COVER);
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
  const idx = allTracks.findIndex(t => t.id === currentTrackId);
  playTrackById(allTracks[(idx + 1) % allTracks.length].id);
}

function playPrev() {
  if (allTracks.length === 0) return;
  if (audio.currentTime > 3) {
    audio.currentTime = 0;
    return;
  }
  const idx = allTracks.findIndex(t => t.id === currentTrackId);
  playTrackById(allTracks[(idx - 1 + allTracks.length) % allTracks.length].id);
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}