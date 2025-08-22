// Гео‑фотокарта MVP — камера‑только (локальная версия)
(() => {
  const isSecure = window.isSecureContext;
  if (!isSecure) {
    console.warn("⚠ Для доступа к камере/геолокации нужен HTTPS или http://localhost");
    alert("⚠ Включи запуск через HTTPS или http://localhost. Иначе камера/гео могут не работать.");
  }

  // --- Карта ---
  const map = L.map('map', { zoomControl: true, minZoom: 2 }).setView([20, 0], 2);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);

  // Попытаться узнать местоположение на старте
  map.locate({ setView: true, maxZoom: 15, enableHighAccuracy: true });

  // --- Элементы UI ---
  const locateBtn = document.getElementById('locateBtn');
  const shootBtn = document.getElementById('shootBtn');
  const modal = document.getElementById('cameraModal');
  const closeModalBtn = document.getElementById('closeModal');
  const videoEl = document.getElementById('cameraVideo');
  const captureBtn = document.getElementById('captureBtn');

  let mediaStream = null;

  // Центрироваться по гео
  locateBtn.addEventListener('click', () => {
    if (!navigator.geolocation) {
      alert("Геолокация не поддерживается этим браузером");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        map.setView([latitude, longitude], 16);
      },
      (err) => {
        console.warn("Geolocation error:", err);
        alert("Не получилось получить геопозицию. Разреши доступ или попробуй позже.");
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  });

  // Открыть камеру (камера‑только)
  async function openCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      alert("Камера не поддерживается этим браузером");
      return;
    }
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
      videoEl.srcObject = mediaStream;
      modal.classList.remove('hidden');
    } catch (e) {
      console.error("getUserMedia error:", e);
      alert("Не удалось открыть камеру. Проверь разрешения.");
    }
  }

  function closeCamera() {
    if (mediaStream) {
      mediaStream.getTracks().forEach(t => t.stop());
      mediaStream = null;
    }
    videoEl.srcObject = null;
    modal.classList.add('hidden');
  }

  shootBtn.addEventListener('click', openCamera);
  closeModalBtn.addEventListener('click', closeCamera);

  // Сжать и получить Blob из кадра
  async function captureFrameToBlob(video, maxSide = 1280, quality = 0.85) {
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw || !vh) throw new Error("Видео не готово");
    let tw = vw, th = vh;
    if (Math.max(vw, vh) > maxSide) {
      const scale = maxSide / Math.max(vw, vh);
      tw = Math.round(vw * scale);
      th = Math.round(vh * scale);
    }
    const canvas = document.createElement('canvas');
    canvas.width = tw; canvas.height = th;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, tw, th);
    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality);
    });
  }

  // Добавить метку на карту с попапом
  function addPhotoMarker(lat, lng, blob, desc) {
    const url = URL.createObjectURL(blob);
    const time = new Date().toLocaleString();
    const safeDesc = (desc || "").toString().slice(0, 200);
    const popupHtml = `
      <div>
        <img src="${url}" alt="Снимок">
        ${safeDesc ? `<div style="margin-bottom:6px">${escapeHtml(safeDesc)}</div>` : ""}
        <small style="opacity:.7">${time}</small>
      </div>
    `;
    const marker = L.marker([lat, lng]).addTo(map);
    marker.bindPopup(popupHtml, { maxWidth: 300 }).openPopup();
  }

  // Экранирование HTML
  function escapeHtml(str) {
    return str.replace(/[&<>"']/g, (ch) => ({
      "&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#039;"
    }[ch]));
  }

  // Снимок → гео → метка
  captureBtn.addEventListener('click', async () => {
    try {
      const blob = await captureFrameToBlob(videoEl, 1280, 0.85);
      // Получаем координаты — сначала пробуем точные
      const placeMarker = (coords) => {
        const { latitude, longitude } = coords || {};
        const latlng = (latitude && longitude)
          ? [latitude, longitude]
          : map.getCenter(); // запасной вариант — центр карты
        const desc = prompt("Короткое описание (необязательно):") || "";
        addPhotoMarker(latlng.lat || latlng[0], latlng.lng || latlng[1], blob, desc);
        closeCamera();
      };

      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) => placeMarker(pos.coords),
          (err) => { console.warn("geo err", err); placeMarker(null); },
          { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
        );
      } else {
        placeMarker(null);
      }
    } catch (e) {
      console.error(e);
      alert("Не вышло сделать снимок. Подожди секунду и попробуй снова.");
    }
  });

})();