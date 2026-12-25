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
    "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
    { maxZoom: 19, attribution: "&copy; OpenStreetMap &copy; CARTO" }
  );
  const cartoDark = L.tileLayer(
    "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
    { maxZoom: 19, attribution: "&copy; OpenStreetMap &copy; CARTO" }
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

  const LIVE_TRAINS_API = "https://gps-train-pro-3.onrender.com/api/public/railmap-trains";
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

  async function refreshLiveTrains() {
    try {
      const res = await fetch(LIVE_TRAINS_API, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (!data.ok || !Array.isArray(data.trains)) return;
      renderLiveTrains(data.trains);
      if (baseStatsLabel) {
        document.getElementById("statsText").textContent = `${baseStatsLabel} · 🚆 Đang chạy: ${data.trains.length} tàu`;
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

  function syncMinorLabelsByZoom() {
    const isZoomedIn = map.getZoom() >= 9;
    if (isZoomedIn) {
      if (!map.hasLayer(minorLabelLayer)) minorLabelLayer.addTo(map);
      if (!map.hasLayer(liveTrainsLayer)) liveTrainsLayer.addTo(map);
    } else {
      if (map.hasLayer(minorLabelLayer)) map.removeLayer(minorLabelLayer);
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
    const btn = e.target.closest("button[data-hub]");
    if (!btn) return;
    focusStation(btn.dataset.hub);
  });

  document.getElementById("btnResetView").addEventListener("click", () => {
    map.flyTo([15.9, 106.8], 6, { duration: 0.8 });
  });
})();
