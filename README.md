# 🚂 RailMap VN — Bản đồ Đường sắt Việt Nam (Open Source)

Bản đồ tương tác mã nguồn mở toàn bộ mạng lưới **Đường sắt Việt Nam (ĐSVN)** — chạy thuần tĩnh (`HTML / CSS / JS + Leaflet`), không cần backend, có thể bật **GitHub Pages** miễn phí trong 1 phút.

## ✨ Tính năng nổi bật
- **2.195 đoạn tuyến đường ray ĐSVN** (đã lọc bỏ tuyến metro/đường sắt đô thị, giữ nguyên mạng lưới đường sắt quốc gia).
- **264 nhà ga** kèm tọa độ GPS, tên tuyến, khu đoạn và **lý trình Km chuẩn** (Km từ Hà Nội, Km từ ga đầu tuyến và khoảng cách tới ga kế cận).
- **4 lớp bản đồ nền**: Carto Voyager sáng, Carto Dark tối, Ảnh vệ tinh Esri, lớp tín hiệu OpenRailwayMap.
- **Tìm kiếm ga tức thì**, lọc theo tuyến đường sắt và thanh nhảy nhanh tới các ga đầu mối lớn.
- **Thuần tĩnh 100%**: không chứa bất kỳ mật khẩu, token hay dữ liệu riêng tư nào.

## 🚀 Cách chạy trên máy tính
```bash
# Cách 1: Dùng Python có sẵn
python -m http.server 8080
# Sau đó mở trình duyệt tại: http://127.0.0.1:8080
```

## 🌐 Cách xuất bản miễn phí lên GitHub Pages
1. Tạo 1 kho (Repository) **Public** mới trên GitHub (ví dụ: `railmap-vn`).
2. Tải toàn bộ các file trong thư mục này lên nhánh `main`.
3. Vào **Settings → Pages → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**.
4. Chờ ~1 phút là có link web công khai dạng `https://<tên-github>.github.io/railmap-vn/`.

## 📂 Cấu trúc dự án
- `index.html` — Giao diện bản đồ RailMap VN
- `style.css` — Giao diện responsive cho máy tính & điện thoại
- `railmap.js` — Logic Leaflet, tìm kiếm ga, lọc tuyến và hiển thị lý trình
- `vietnam_rail_data.json` — Bộ dữ liệu 2.195 đoạn tuyến ray & 264 nhà ga ĐSVN
- `LICENSE` — Giấy phép mã nguồn mở MIT

## 📜 Nguồn dữ liệu & Giấy phép
- **Hạ tầng bản đồ:** Dữ liệu mở từ © OpenStreetMap contributors, CARTO, Esri, OpenRailwayMap và lý trình đường sắt công khai.
- **Vị trí đoàn tàu (tham khảo):**
  - **Chế độ Free:** Hiển thị các đoàn tàu khách ước tính theo lịch trình chạy tàu công khai kết hợp mô phỏng tốc độ theo thời gian thực.
  - **Chế độ Pro (Đăng nhập):** Hiển thị đầy đủ tàu khách và tàu hàng tổng hợp từ cộng đồng yêu đường sắt (railfan) dọc tuyến kết hợp mô phỏng tốc độ ước tính.
  - *Bản đồ phục vụ mục đích tham khảo, nghiên cứu và cộng đồng yêu thích đường sắt; dữ liệu có thể có sai số nhỏ so với thực tế vận hành.*
- **Giấy phép:** Mã nguồn dự án phát hành theo giấy phép **MIT License** (tự do sử dụng, chỉnh sửa và đóng góp).
