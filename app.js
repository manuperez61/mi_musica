const CLIENT_ID = "978823119683-78rs1b7f1vne1acp3feg67qa4adrvtck.apps.googleusercontent.com";
const FOLDER_ID = "1xAAs-wg-8PIWoFi7UVnXCdncJI1ABnZJ";
const SCOPES = "https://www.googleapis.com/auth/drive.readonly";

let tokenClient;
let accessToken = null;
let tracks = [];
let currentIndex = -1;
let currentBlobUrl = null;

const loginBtn = document.getElementById("loginBtn");
const statusEl = document.getElementById("status");
const trackList = document.getElementById("trackList");
const nowPlaying = document.getElementById("nowPlaying");
const audio = document.getElementById("audio");

window.onload = () => {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js");
  }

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

  loginBtn.addEventListener("click", () => {
    tokenClient.requestAccessToken();
  });

  audio.addEventListener("ended", () => {
    if (currentIndex + 1 < tracks.length) {
      playTrack(currentIndex + 1);
    }
  });
};

async function loadTracks() {
  statusEl.textContent = "Cargando canciones de Google Drive...";
  const query = `'${FOLDER_ID}' in parents and trashed = false and (mimeType contains 'audio/' or name contains '.mp3' or name contains '.m4a' or name contains '.flac')`;
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(query)}&fields=files(id,name,mimeType)&pageSize=200`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  const data = await res.json();

  if (!data.files || data.files.length === 0) {
    statusEl.textContent = "No se encontraron archivos de audio en la carpeta.";
    return;
  }

  tracks = data.files.sort((a, b) => a.name.localeCompare(b.name));
  statusEl.textContent = `${tracks.length} canciones encontradas.`;
  renderList();
}

function renderList() {
  trackList.innerHTML = "";
  tracks.forEach((track, i) => {
    const li = document.createElement("li");
    li.textContent = track.name.replace(/\.[^/.]+$/, "");
    li.className = i === currentIndex ? "active" : "";
    li.onclick = () => playTrack(i);
    trackList.appendChild(li);
  });
}

async function playTrack(index) {
  currentIndex = index;
  const track = tracks[index];
  const cleanName = track.name.replace(/\.[^/.]+$/, "");
  nowPlaying.textContent = `Cargando: ${cleanName}...`;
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
  nowPlaying.textContent = cleanName;

  if ("mediaSession" in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: cleanName, artist: "Google Drive" });
    navigator.mediaSession.setActionHandler("previoustrack", () => {
      if (currentIndex > 0) playTrack(currentIndex - 1);
    });
    navigator.mediaSession.setActionHandler("nexttrack", () => {
      if (currentIndex + 1 < tracks.length) playTrack(currentIndex + 1);
    });
  }
}