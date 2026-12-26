/* RailMap VN — Open Source Interactive Vietnam National Railway Map (MIT License) */
(function () {
  "use strict";

  const MAJOR_HUBS = new Set([
    "ha noi",
    "giap bat",
    "ninh binh",
    "thanh hoa",
    "vinh",
    "dong hoi",
    "hue",
    "da nang",
    "tam ky",
    "quang ngai",
    "dieu tri",
    "tuy hoa",
    "nha trang",
    "thap cham",
    "binh thuan",
    "bien hoa",
    "song than",
    "sai gon",
    "yen vien",
    "yen bai",
    "lao cai",
    "dong dang",
    "hai phong",
    "ha long",
    "cai lan",
    "quan trieu",
  ]);

  function normStr(s) {
    return String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/gi, "d")
      .replace(/ð/gi, "d")
      .toLowerCase()
      .trim();
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  const map = L.map("map", {
    center: [15.9, 106.8],
    zoom: 6,
    zoomControl: true,
  });

  const cartoLight = L.tileLayer(
    "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    { maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" }
  );
  const cartoDark = L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
    { maxZoom: 16, attribution: "&copy; Esri" }
  );
  const esriSat = L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    { maxZoom: 18, attribution: "&copy; Esri" }
  );
  const openRailwayTiles = L.tileLayer(
    "https://{s}.tiles.openrailwaymap.org/standard/{z}/{x}/{y}.png",
    { maxZoom: 19, opacity: 0.85, attribution: "&copy; OpenRailwayMap" }
  );

  cartoLight.addTo(map);

  const API_BASE = "https://gps-train-pro-3.onrender.com";
  const LIVE_TRAINS_API = `${API_BASE}/api/public/railmap-trains`;

  function getDeviceId() {
    let id = localStorage.getItem("rm_device_id");
    if (!id) {
      id = "RMDEV-" + Math.random().toString(36).slice(2, 10).toUpperCase() + "-" + Date.now().toString(36).toUpperCase();
      localStorage.setItem("rm_device_id", id);
    }
    return id;
  }

  let authToken = localStorage.getItem("rm_pro_token") || "";
  let renewFlowToken = "";

  const vectorTracksLayer = L.layerGroup().addTo(map);
  const hubLayer = L.layerGroup().addTo(map);
  const minorDotLayer = L.layerGroup().addTo(map);
  const minorLabelLayer = L.layerGroup();
  // Ẩn các ô mác tàu khi nhìn toàn cảnh — chỉ tự hiện khi zoom gần (>= 9) giống GPS Pro!
  const liveTrainsLayer = L.layerGroup();

  L.control
    .layers(
      {
        "Bản đồ sáng (Carto)": cartoLight,
        "Bản đồ tối (Dark)": cartoDark,
        "Ảnh vệ tinh (Esri)": esriSat,
      },
      {
        "Tàu đang di chuyển (Live)": liveTrainsLayer,
        "Tuyến ray ĐSVN (Vector)": vectorTracksLayer,
        "Tín hiệu OpenRailwayMap": openRailwayTiles,
        "Ga lớn / đầu mối": hubLayer,
        "Ga dọc tuyến": minorDotLayer,
        "Nhãn ga nhỏ": minorLabelLayer,
      },
      { collapsed: true }
    )
    .addTo(map);

  let allStations = [];
  let baseStatsLabel = "";
  const stationIndex = new Map();
  const fullStationCoords = new Map();

  function renderLiveTrains(trains) {
    liveTrainsLayer.clearLayers();
    if (!Array.isArray(trains) || !trains.length) return;

    // Gom theo ga để xếp tầng gọn gàng nếu nhiều tàu cùng đi qua 1 ga
    const byStation = new Map();
    trains.forEach((tr) => {
      const stNorm = normStr(tr.station).replace(/^ga\s+/, "").trim();
      const st = fullStationCoords.get(stNorm);
      if (!st) return;
      if (!byStation.has(stNorm)) byStation.set(stNorm, { st, list: [] });
      byStation.get(stNorm).list.push(tr);
    });

    byStation.forEach(({ st, list }) => {
      list.forEach((tr, idx) => {
        const isUp = tr.dir === "up";
        const dirSymbol = isUp ? "↑" : "↓";
        const dirText = isUp ? "Hướng ra Bắc (Nam → Bắc ↑)" : "Hướng vào Nam (Bắc → Nam ↓)";
        const dirCls = isUp ? "map-dir-up" : "map-dir-down";
        const typeCls = tr.is_passenger ? "is-passenger" : "is-freight";
        const timeText = tr.time ? tr.time : "Đang qua ga";

        // Nhích nhẹ vĩ độ khi có nhiều tàu ở cùng 1 ga để không đè lên nhau
        const latOffset = idx * 0.045;
        const icon = L.divIcon({
          className: "",
          iconSize: null,
          iconAnchor: [38, 14],
          html: `
            <div class="map-train-pill ${typeCls}" title="${escapeHtml(tr.train)} · ${dirText}">
              <span class="map-train-arrow ${dirCls}">${dirSymbol}</span>
              <span class="map-train-code">${escapeHtml(tr.train)}</span>
              ${tr.time ? `<span class="map-train-time">⏱ ${escapeHtml(tr.time)}</span>` : ""}
            </div>
          `,
        });

        const popupHtml = `
          <div style="min-width:190px;font-family:Segoe UI,Arial,sans-serif;">
            <div style="font-size:15px;font-weight:900;color:#0f172a;">
              ${dirSymbol} Mác tàu ${escapeHtml(tr.train)}
            </div>
            <div style="font-size:12px;color:#334155;margin-top:4px;">
              <strong>Vị trí:</strong> Ga ${escapeHtml(st.name)}
            </div>
            <div style="font-size:12px;color:#1d4ed8;font-weight:700;margin-top:2px;">
              ⏱ Qua ga: ${escapeHtml(timeText)}
            </div>
            <div style="font-size:11.5px;color:${isUp ? "#15803d" : "#dc2626"};font-weight:700;margin-top:2px;">
              ${dirText}
            </div>
          </div>
        `;

        L.marker([st.lat + latOffset, st.lon], { icon, zIndexOffset: 600 })
          .bindPopup(popupHtml)
          .addTo(liveTrainsLayer);
      });
    });
  }

  function updateAuthHeader(mode, user) {
    const modeBadge = document.getElementById("modeBadge");
    const btnOpenAuth = document.getElementById("btnOpenAuth");
    const userChip = document.getElementById("userChip");
    const userChipName = document.getElementById("userChipName");

    if (mode === "pro" && user) {
      if (modeBadge) {
        modeBadge.textContent = "⭐ PRO · TÀU KHÁCH & HÀNG";
        modeBadge.classList.add("is-pro");
      }
      if (btnOpenAuth) btnOpenAuth.classList.add("hidden");
      if (userChip) userChip.classList.remove("hidden");
      if (userChipName) userChipName.textContent = `⭐ ${user.username || "PRO"}`;
    } else {
      if (modeBadge) {
        modeBadge.textContent = "FREE · TÀU KHÁCH";
        modeBadge.classList.remove("is-pro");
      }
      if (btnOpenAuth) btnOpenAuth.classList.remove("hidden");
      if (userChip) userChip.classList.add("hidden");
    }
  }

  async function refreshLiveTrains() {
    try {
      const headers = {};
      if (authToken) headers["Authorization"] = `Bearer ${authToken}`;
      const url = `${LIVE_TRAINS_API}?device_id=${encodeURIComponent(getDeviceId())}`;
      const res = await fetch(url, { cache: "no-store", headers });
      if (!res.ok) return;
      const data = await res.json();
      if (!data.ok || !Array.isArray(data.trains)) return;
      if (data.mode !== "pro" && authToken) {
        // Phiên hết hạn hoặc bị thu hồi -> tự quay về chế độ FREE
        authToken = "";
        localStorage.removeItem("rm_pro_token");
      }
      updateAuthHeader(data.mode, data.user);
      renderLiveTrains(data.trains);
      if (baseStatsLabel) {
        const modeTxt = data.mode === "pro" ? "PRO (Khách+Hàng)" : "FREE (Tàu khách)";
        document.getElementById("statsText").textContent = `${baseStatsLabel} · 🚆 ${data.trains.length} tàu (${modeTxt})`;
      }
    } catch {
      // Giữ bản đồ hoạt động bình thường nếu tạm mất kết nối
    }
  }

  function renderStations(filterLine) {
    hubLayer.clearLayers();
    minorDotLayer.clearLayers();
    minorLabelLayer.clearLayers();
    stationIndex.clear();

    allStations.forEach((st) => {
      if (st.lat == null || st.lon == null) return;
      if (filterLine && filterLine !== "all" && st.line !== filterLine) return;

      const stNorm = normStr(st.name);
      const isHub = MAJOR_HUBS.has(stNorm);
      const isFilled = st.source !== "osm";

      const kmLine =
        st.km_from_hanoi != null
          ? `<div style="font-size:11.5px;color:#1d4ed8;font-weight:700;margin-top:3px;">Lý trình: Km ${st.km_from_hanoi} (cách SG ${st.km_from_start} km${st.step_km ? ` · cách ga kế ${st.step_km} km` : ""})</div>`
          : st.km_from_start != null
          ? `<div style="font-size:11.5px;color:#1d4ed8;font-weight:700;margin-top:3px;">Lý trình tuyến: Km ${st.km_from_start}${st.step_km ? ` · cách ga kế ${st.step_km} km` : ""}</div>`
          : "";

      const popupHtml = `
        <div style="min-width:205px;font-family:Segoe UI,Arial,sans-serif;">
          <div style="font-size:14px;font-weight:800;color:#0f172a;">Ga ${escapeHtml(st.name)}</div>
          <div style="font-size:11.5px;color:#475569;margin-top:2px;">
            Tuyến: <strong>${escapeHtml(st.line || "")}</strong>${st.seg ? ` (${escapeHtml(st.seg)})` : ""}
          </div>
          ${kmLine}
          <div style="font-size:11px;color:#64748b;margin-top:3px;">
            Tọa độ: ${st.lat.toFixed(5)}, ${st.lon.toFixed(5)} ·
            ${isFilled ? '<span style="color:#b45309;font-weight:700;">Bổ sung lý trình</span>' : '<span style="color:#15803d;">OpenStreetMap</span>'}
          </div>
        </div>
      `;

      const marker = L.circleMarker([st.lat, st.lon], {
        radius: isHub ? 6.5 : 3.8,
        color: "#ffffff",
        weight: isHub ? 2 : 1.2,
        fillColor: isFilled ? "#f59e0b" : isHub ? "#dc2626" : "#2563eb",
        fillOpacity: 0.95,
      }).bindPopup(popupHtml);

      stationIndex.set(stNorm, { st, marker });

      if (isHub) {
        marker.addTo(hubLayer);
        L.marker([st.lat, st.lon], {
          interactive: false,
          icon: L.divIcon({
            className: "",
            iconSize: null,
            html: `<div class="st-label-hub">${escapeHtml(st.name)}</div>`,
            iconAnchor: [-8, 10],
          }),
        }).addTo(hubLayer);
      } else {
        marker.addTo(minorDotLayer);
        L.marker([st.lat, st.lon], {
          interactive: false,
          icon: L.divIcon({
            className: "",
            iconSize: null,
            html: `<div class="st-label-minor ${isFilled ? "st-label-filled" : ""}">${escapeHtml(st.name)}</div>`,
            iconAnchor: [-6, 8],
          }),
        }).addTo(minorLabelLayer);
      }
    });
  }

  let showAllMinorLabels = false;
  function syncMinorLabelsByZoom() {
    const z = map.getZoom();
    const shouldShowMinor = showAllMinorLabels || z >= 9;
    if (shouldShowMinor) {
      if (!map.hasLayer(minorLabelLayer)) minorLabelLayer.addTo(map);
    } else {
      if (map.hasLayer(minorLabelLayer)) map.removeLayer(minorLabelLayer);
    }
    if (z >= 9) {
      if (!map.hasLayer(liveTrainsLayer)) liveTrainsLayer.addTo(map);
    } else {
      if (map.hasLayer(liveTrainsLayer)) map.removeLayer(liveTrainsLayer);
    }
  }
  map.on("zoomend", syncMinorLabelsByZoom);

  function focusStation(name) {
    const hit = stationIndex.get(normStr(name));
    if (!hit) return;
    map.flyTo([hit.st.lat, hit.st.lon], 12, { duration: 0.8 });
    setTimeout(() => hit.marker.openPopup(), 450);
  }

  // Load dataset
  fetch("./vietnam_rail_data.json")
    .then((r) => {
      if (!r.ok) throw new Error("Không tải được vietnam_rail_data.json");
      return r.json();
    })
    .then((data) => {
      const tracks = data.tracks || [];
      allStations = data.stations || [];

      tracks.forEach((pts) => {
        L.polyline(pts, {
          color: "#dc2626",
          weight: 2.5,
          opacity: 0.88,
        }).addTo(vectorTracksLayer);
      });

      const lineSelect = document.getElementById("lineFilter");
      const uniqueLines = Array.from(new Set(allStations.map((s) => s.line).filter(Boolean))).sort();
      uniqueLines.forEach((ln) => {
        const opt = document.createElement("option");
        opt.value = ln;
        opt.textContent = ln;
        lineSelect.appendChild(opt);
      });

      allStations.forEach((st) => {
        if (st.lat != null && st.lon != null) {
          fullStationCoords.set(normStr(st.name), st);
        }
      });

      baseStatsLabel = `${allStations.length} nhà ga · ${tracks.length.toLocaleString("vi-VN")} đoạn tuyến ray ĐSVN`;
      document.getElementById("statsText").textContent = baseStatsLabel;
      renderStations("all");
      syncMinorLabelsByZoom();
      refreshLiveTrains();
      setInterval(refreshLiveTrains, 30000);

      lineSelect.addEventListener("change", () => {
        renderStations(lineSelect.value);
      });
    })
    .catch((err) => {
      document.getElementById("statsText").textContent = `Lỗi tải dữ liệu: ${err.message}`;
    });

  // Search box
  const searchInput = document.getElementById("stationSearch");
  const searchResults = document.getElementById("searchResults");

  searchInput.addEventListener("input", () => {
    const q = normStr(searchInput.value);
    if (!q) {
      searchResults.classList.add("hidden");
      searchResults.innerHTML = "";
      return;
    }
    const matches = allStations
      .filter((st) => normStr(st.name).includes(q) || normStr(st.line).includes(q))
      .slice(0, 12);

    if (!matches.length) {
      searchResults.innerHTML = `<div class="search-item"><small>Không tìm thấy ga phù hợp</small></div>`;
    } else {
      searchResults.innerHTML = matches
        .map(
          (st) => `
          <div class="search-item" data-name="${escapeHtml(st.name)}">
            <strong>Ga ${escapeHtml(st.name)}</strong>
            <small>${escapeHtml(st.line || "")}${st.km_from_hanoi != null ? ` · Km ${st.km_from_hanoi}` : ""}</small>
          </div>
        `
        )
        .join("");
    }
    searchResults.classList.remove("hidden");
  });

  searchResults.addEventListener("click", (e) => {
    const item = e.target.closest(".search-item[data-name]");
    if (!item) return;
    const name = item.dataset.name;
    searchInput.value = name;
    searchResults.classList.add("hidden");
    focusStation(name);
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".search-box")) {
      searchResults.classList.add("hidden");
    }
  });

  document.getElementById("quickHubs").addEventListener("click", (e) => {
    const regBtn = e.target.closest("button[data-region]");
    if (regBtn) {
      const r = regBtn.dataset.region;
      if (r === "sg_dn") map.fitBounds([[10.7, 106.5], [16.15, 109.4]]);
      if (r === "dn_hn") map.fitBounds([[16.0, 105.4], [21.1, 108.3]]);
      if (r === "north") map.fitBounds([[20.6, 103.8], [22.6, 107.4]]);
      return;
    }
    const btn = e.target.closest("button[data-hub]");
    if (!btn) return;
    focusStation(btn.dataset.hub);
  });

  const btnToggleLabels = document.getElementById("btnToggleLabels");
  if (btnToggleLabels) {
    btnToggleLabels.addEventListener("click", () => {
      showAllMinorLabels = !showAllMinorLabels;
      btnToggleLabels.textContent = showAllMinorLabels ? "🏷️ Đang hiện tất cả tên ga" : "🏷️ Hiện tất cả tên ga";
      syncMinorLabelsByZoom();
    });
  }

  document.getElementById("btnResetView").addEventListener("click", () => {
    map.flyTo([15.9, 106.8], 6, { duration: 0.8 });
  });

  // ===== Modal Đăng nhập / Đăng ký dùng chung tài khoản GPS Pro =====
  const authModal = document.getElementById("authModal");
  const rmTabLogin = document.getElementById("rmTabLogin");
  const rmTabReg = document.getElementById("rmTabReg");
  const rmLoginView = document.getElementById("rmLoginView");
  const rmRegView = document.getElementById("rmRegView");
  const rmLoginStep1 = document.getElementById("rmLoginStep1");
  const rmRenewStep = document.getElementById("rmRenewStep");
  const rmLoginErr = document.getElementById("rmLoginErr");
  const rmRegErr = document.getElementById("rmRegErr");

  async function postAuth(path, body) {
    const res = await fetch(`${API_BASE}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return res.json();
  }

  function openAuthModal() {
    rmLoginErr.textContent = "";
    rmRegErr.textContent = "";
    rmLoginStep1.classList.remove("hidden");
    rmRenewStep.classList.add("hidden");
    authModal.classList.remove("hidden");
  }

  document.getElementById("btnOpenAuth").addEventListener("click", openAuthModal);
  document.getElementById("btnCloseAuth").addEventListener("click", () => authModal.classList.add("hidden"));
  authModal.addEventListener("click", (e) => {
    if (e.target === authModal) authModal.classList.add("hidden");
  });

  rmTabLogin.addEventListener("click", () => {
    rmTabLogin.classList.add("active");
    rmTabReg.classList.remove("active");
    rmLoginView.classList.remove("hidden");
    rmRegView.classList.add("hidden");
    rmLoginErr.textContent = "";
  });
  rmTabReg.addEventListener("click", () => {
    rmTabReg.classList.add("active");
    rmTabLogin.classList.remove("active");
    rmRegView.classList.remove("hidden");
    rmLoginView.classList.add("hidden");
    rmRegErr.textContent = "";
  });
  document.getElementById("rmBtnBackLogin").addEventListener("click", () => {
    rmLoginStep1.classList.remove("hidden");
    rmRenewStep.classList.add("hidden");
    rmLoginErr.textContent = "";
  });

  async function doRmLogin() {
    rmLoginErr.textContent = "";
    const data = await postAuth("/api/auth/fast-login", {
      identifier: document.getElementById("rmLoginIdent").value,
      password: document.getElementById("rmLoginPass").value,
      device_id: getDeviceId(),
    });
    if (data.need_renew_key && data.flow_token) {
      renewFlowToken = data.flow_token;
      document.getElementById("rmRenewKey").value = "";
      document.getElementById("rmRenewNote").innerHTML = data.new_device
        ? "📱 <strong>Phát hiện thiết bị mới!</strong><br/>Nhập mã Key do Quản trị cấp để mở khóa thêm máy này (không đăng xuất máy cũ):"
        : "⏳ <strong>Tài khoản đã hết hạn Key!</strong><br/>Nhập mã Key mới để gia hạn và mở khóa PRO:";
      rmLoginStep1.classList.add("hidden");
      rmRenewStep.classList.remove("hidden");
      return;
    }
    if (!data.ok || !data.auth_token) {
      rmLoginErr.textContent = data.error || "Đăng nhập thất bại.";
      return;
    }
    authToken = data.auth_token;
    localStorage.setItem("rm_pro_token", authToken);
    authModal.classList.add("hidden");
    refreshLiveTrains();
  }

  document.getElementById("rmBtnLogin").addEventListener("click", doRmLogin);
  document.getElementById("rmLoginPass").addEventListener("keydown", (e) => {
    if (e.key === "Enter") doRmLogin();
  });

  document.getElementById("rmBtnRenew").addEventListener("click", async () => {
    rmLoginErr.textContent = "";
    const data = await postAuth("/api/auth/fast-renew", {
      flow_token: renewFlowToken,
      key_code: document.getElementById("rmRenewKey").value,
      device_id: getDeviceId(),
    });
    if (!data.ok || !data.auth_token) {
      rmLoginErr.textContent = data.error || "Key không hợp lệ.";
      return;
    }
    authToken = data.auth_token;
    localStorage.setItem("rm_pro_token", authToken);
    authModal.classList.add("hidden");
    refreshLiveTrains();
  });

  document.getElementById("rmBtnReg").addEventListener("click", async () => {
    rmRegErr.textContent = "";
    const data = await postAuth("/api/auth/fast-register", {
      gmail: document.getElementById("rmRegGmail").value,
      password: document.getElementById("rmRegPass").value,
      key_code: document.getElementById("rmRegKey").value,
      username: document.getElementById("rmRegUser").value,
      device_id: getDeviceId(),
    });
    if (!data.ok || !data.auth_token) {
      rmRegErr.textContent = data.error || "Đăng ký thất bại.";
      return;
    }
    authToken = data.auth_token;
    localStorage.setItem("rm_pro_token", authToken);
    authModal.classList.add("hidden");
    refreshLiveTrains();
  });

  document.getElementById("btnLogout").addEventListener("click", () => {
    authToken = "";
    localStorage.removeItem("rm_pro_token");
    updateAuthHeader("free", null);
    refreshLiveTrains();
  });
})();
