/* === FINAL SCRIPT.JS REWRITE WITH LOCAL STORAGE HISTORY === */

const USER_ID = "1220756593327603823";
const LANYARD_WS = "wss://api.lanyard.rest/socket";
const WEBHOOK_URL =
  "https://discord.com/api/webhooks/1329744112722907136/Iyjk-zjuZtx1Dn7S0miuES8xuVCiRqfZGlvumLcFtQOFv5IFMJ39TqUuZJGyIcTBlqjo";

const STATUS_DOTS = {
  online: `
    <div class="status-dot online">
      <svg width="100%" height="100%" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
        <circle cx="12" cy="12" r="12" fill="#23a559" />
      </svg>
    </div>`,
  idle: `
    <div class="status-dot idle">
      <svg width="100%" height="100%" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
        <mask id="discord-idle-mask">
          <rect width="24" height="24" fill="white" />
          <circle cx="6" cy="6" r="9" fill="black" />
        </mask>
        <circle cx="12" cy="12" r="12" fill="#ffc04e" mask="url(#discord-idle-mask)" />
      </svg>
    </div>`,
  dnd: `
    <div class="status-dot dnd">
      <svg width="100%" height="100%" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
        <mask id="discord-dnd-mask">
          <rect width="24" height="24" fill="white" />
          <rect x="3" y="9" width="18" height="6" fill="black" rx="3" />
        </mask>
        <circle cx="12" cy="12" r="12" fill="#f23f43" mask="url(#discord-dnd-mask)" />
      </svg>
    </div>`,
  offline: `
    <div class="status-dot offline">
      <svg width="100%" height="100%" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
        <mask id="discord-offline-mask">
          <rect width="24" height="24" fill="white" />
          <circle cx="12" cy="12" r="7" fill="black" />
        </mask>
        <circle cx="12" cy="12" r="12" fill="#80848e" mask="url(#discord-offline-mask)" />
      </svg>
    </div>`,
};

let ws;
let activityTimer = null;
let spotifyData = null;

// Lanyard WebSocket Connection
function connectLanyard() {
  ws = new WebSocket(LANYARD_WS);
  ws.onopen = () =>
    ws.send(JSON.stringify({ op: 2, d: { subscribe_to_id: USER_ID } }));
  ws.onmessage = (event) => {
    const data = JSON.parse(event.data);
    if (data.t === "INIT_STATE" || data.t === "PRESENCE_UPDATE") {
      updateProfile(data.d);
    }
  };
  ws.onclose = () => setTimeout(connectLanyard, 5000);
}

// Update Status Icon
function updateProfile(data) {
  const iconBox = document.getElementById("status-icon");
  if (iconBox) {
    iconBox.innerHTML =
      STATUS_DOTS[data.discord_status] || STATUS_DOTS["offline"];
  }
  renderActivity(data.activities);
}

// Render Activities (Game and Spotify Split)
function renderActivity(activities) {
  const playCard = document.getElementById("activity-card");
  const listenCard = document.getElementById("listening-card");

  if (!playCard || !listenCard) return;

  if (activityTimer) clearInterval(activityTimer);
  if (window.gameTimerId) clearInterval(window.gameTimerId);
  spotifyData = null;

  const spotifyAct = activities.find(
    (act) => act.id === "spotify:1" || act.name === "Spotify",
  );
  const gameAct = activities.find(
    (act) => act.type !== 4 && act.id !== "spotify:1" && act.name !== "Spotify",
  );

  // === 1. PLAYING RENDERING ===
  if (!gameAct) {
    playCard.innerHTML = `<div class="no-activity-text">NO ACTIVITY</div>`;
  } else {
    let largeImage = `https://cdn.discordapp.com/embed/avatars/0.png`;
    if (gameAct.assets?.large_image) {
      largeImage = gameAct.assets.large_image.startsWith("mp:")
        ? `https://media.discordapp.net/${gameAct.assets.large_image.replace("mp:", "")}`
        : `https://cdn.discordapp.com/app-assets/${gameAct.application_id}/${gameAct.assets.large_image}.png`;
    }

    let smallImage = null;
    if (gameAct.assets?.small_image) {
      smallImage = gameAct.assets.small_image.startsWith("mp:")
        ? `https://media.discordapp.net/${gameAct.assets.small_image.replace("mp:", "")}`
        : `https://cdn.discordapp.com/app-assets/${gameAct.application_id}/${gameAct.assets.small_image}.png`;
    }

    const imgHtml = `<div class="activity-image-wrapper"><img src="${largeImage}" class="large-image">${smallImage ? `<img src="${smallImage}" class="small-image">` : ""}</div>`;

    let detailsHtml = `<div class="activity-name">${gameAct.name}</div>`;
    if (gameAct.details)
      detailsHtml += `<div class="activity-state">${gameAct.details}</div>`;
    if (gameAct.state)
      detailsHtml += `<div class="activity-state">${gameAct.state}</div>`;

    if (gameAct.timestamps?.start) {
      const start = gameAct.timestamps.start;
      const updateGameTimer = () => {
        const elapsed = Date.now() - start;
        const h = Math.floor(elapsed / 3600000);
        const m = Math.floor((elapsed % 3600000) / 60000);
        const s = Math.floor((elapsed % 60000) / 1000);
        const timeStr =
          h > 0
            ? `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`
            : `${m}:${s.toString().padStart(2, "0")}`;
        const timerEl = document.getElementById("game-timer");
        if (timerEl) timerEl.innerText = timeStr;
      };
      detailsHtml += `<div class="game-time-text" id="game-timer"></div>`;
      setTimeout(updateGameTimer, 0);
      window.gameTimerId = setInterval(updateGameTimer, 1000);
    }

    playCard.innerHTML = `<div class="activity-body">${imgHtml}<div class="activity-details">${detailsHtml}</div></div>`;
  }

  // === 2. LISTENING RENDERING (WITH CACHING FOR HISTORY) ===
  if (spotifyAct) {
    // Lưu lại bài hát đang nghe vào bộ nhớ trình duyệt
    let largeImage = `https://cdn.discordapp.com/embed/avatars/0.png`;
    if (spotifyAct.assets?.large_image) {
      largeImage = `https://i.scdn.co/image/${spotifyAct.assets.large_image.replace("spotify:", "")}`;
    }

    const trackCache = {
      title: spotifyAct.details || "Unknown Song",
      artist: spotifyAct.state || "Unknown Artist",
      image: largeImage,
    };
    localStorage.setItem("last_played_spotify", JSON.stringify(trackCache));

    // Hiển thị giao diện nghe nhạc trực tiếp
    const imgHtml = `<div class="activity-image-wrapper"><img src="${largeImage}" class="large-image"></div>`;
    spotifyData = {
      start: spotifyAct.timestamps.start,
      end: spotifyAct.timestamps.end,
    };
    let detailsHtml = `
      <div class="activity-name">${trackCache.title}</div>
      <div class="activity-state">${trackCache.artist}</div>
      <div class="spotify-progress-row">
        <span class="spotify-time" id="spotify-curr">00:00</span>
        <div class="spotify-bar-bg"><div class="spotify-bar-fill" id="spotify-fill" style="width: 0%"></div></div>
        <span class="spotify-time" id="spotify-end">00:00</span>
      </div>`;

    listenCard.innerHTML = `<div class="activity-body">${imgHtml}<div class="activity-details">${detailsHtml}</div></div>`;
    updateSpotifyTimer();
    activityTimer = setInterval(updateSpotifyTimer, 500);
  } else {
    // Nếu không nghe nhạc trực tiếp -> Tìm trong bộ nhớ trình duyệt xem có bài nhạc cũ không
    const cachedData = localStorage.getItem("last_played_spotify");

    if (cachedData) {
      // Đã tìm thấy bài cũ
      const trackCache = JSON.parse(cachedData);

      const imgHtml = `<div class="activity-image-wrapper"><img src="${trackCache.image}" class="large-image" style="filter: grayscale(40%); opacity: 0.8;"></div>`;
      const detailsHtml = `
        <div class="activity-name" style="color: #949ba4;">${trackCache.title}</div>
        <div class="activity-state" style="color: #72767d;">${trackCache.artist}</div>
        <div class="spotify-progress-row">
          <span style="font-size: 11px; font-weight: 700; color: #1db954; text-transform: uppercase; letter-spacing: 0.5px; margin-top: 5px;">Recently Played</span>
        </div>`;
      listenCard.innerHTML = `<div class="activity-body">${imgHtml}<div class="activity-details">${detailsHtml}</div></div>`;
    } else {
      // Giao diện Not Listening
      const emptyImageSrc = "empty.png"; // <-- BẠN THAY LINK ẢNH EMPTY VÀO ĐÂY NHÉ

      // Đã đổi thành transparent để xóa nền xám
      const imgHtml = `<div class="activity-image-wrapper"><img src="${emptyImageSrc}" class="large-image" style="background-color: transparent; object-fit: cover;"></div>`;

      const detailsHtml = `
        <div class="activity-name" style="color: #f2f3f5; font-weight: 600; font-size: 14px;">Not Listening</div>
        <div class="activity-state" style="color: #949ba4; font-size: 13px;">No song currently playing.</div>
      `;
      listenCard.innerHTML = `<div class="activity-body">${imgHtml}<div class="activity-details">${detailsHtml}</div></div>`;
    }
  }
}

function updateSpotifyTimer() {
  if (!spotifyData) return;
  const now = Date.now();
  const total = spotifyData.end - spotifyData.start;
  const progress = now - spotifyData.start;
  const percent = Math.min(100, Math.max(0, (progress / total) * 100));
  const currMin = Math.floor(progress / 60000);
  const currSec = Math.floor((progress % 60000) / 1000);
  const totalMin = Math.floor(total / 60000);
  const totalSec = Math.floor((total % 60000) / 1000);

  const fillEl = document.getElementById("spotify-fill");
  const currEl = document.getElementById("spotify-curr");
  const endEl = document.getElementById("spotify-end");

  if (fillEl) fillEl.style.width = `${percent}%`;
  if (currEl)
    currEl.innerText = `${currMin}:${currSec.toString().padStart(2, "0")}`;
  if (endEl)
    endEl.innerText = `${totalMin}:${totalSec.toString().padStart(2, "0")}`;
}

// Clock Setup
function startMainClock() {
  setInterval(() => {
    const now = new Date();
    const clockEl = document.getElementById("clock");
    const dateEl = document.getElementById("date");
    if (clockEl) {
      clockEl.innerHTML = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}<span>${String(now.getSeconds()).padStart(2, "0")}</span>`;
    }
    if (dateEl) {
      dateEl.innerText = now.toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    }
  }, 1000);
}

// Init
connectLanyard();
startMainClock();
document.addEventListener("contextmenu", (e) => e.preventDefault());

/* --- SEND ANONYMOUS MESSAGE --- */
const sendBtn = document.getElementById("send-secret-btn");
const msgInput = document.getElementById("secret-msg");

if (sendBtn && msgInput) {
  const basePlaceholder = "Send anything you want, I will read all";

  // 1. KHI BẤM VÀO Ô (FOCUS): Ẩn ngay chữ mờ đi để con trỏ chuột hiện ra sát mép
  msgInput.addEventListener("focus", () => {
    msgInput.setAttribute("placeholder", "");
  });

  // 2. KHI BẤM RA NGOÀI (BLUR): Nếu ô vẫn trống, hiện lại dòng chữ mờ
  msgInput.addEventListener("blur", () => {
    if (msgInput.value.trim() === "") {
      msgInput.setAttribute("placeholder", basePlaceholder);
    }
  });

  // 3. CHỨC NĂNG GỬI TIN NHẮN
  sendBtn.addEventListener("click", async () => {
    const message = msgInput.value.trim();

    if (message !== "") {
      const originalText = sendBtn.innerText;

      sendBtn.innerText = "Sending...";
      sendBtn.disabled = true;
      sendBtn.style.opacity = "0.7";

      try {
        const response = await fetch(WEBHOOK_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            content: `💌 **Someone just sent you an anonymous message, LastLife:**\n\n> ${message}`,
          }),
        });

        if (response.ok) {
          sendBtn.innerText = "Sent successfully! ❤️";
          sendBtn.style.backgroundColor = "#23a559";

          // Xóa nội dung và khôi phục lại chữ mờ ban đầu
          msgInput.value = "";
          msgInput.setAttribute("placeholder", basePlaceholder);
        } else {
          sendBtn.innerText = "Failed to send! ❌";
          sendBtn.style.backgroundColor = "#f23f43";
        }
      } catch (error) {
        console.error("Webhook Error:", error);
        sendBtn.innerText = "Network error! ❌";
        sendBtn.style.backgroundColor = "#f23f43";
      }

      setTimeout(() => {
        sendBtn.innerText = originalText;
        sendBtn.style.backgroundColor = "";
        sendBtn.style.opacity = "1";
        sendBtn.disabled = false;
      }, 3000);
    }
  });
}
