# tests/ – kiểm tra tự động (`npm test` chạy hết)

| | Kiểm tra đơn vị (`node --test`) | Kiểm tra giao diện (Playwright) |
|---|---|---|
| **[DÙNG CHUNG]** | `unit/shared/` – lõi điểm hẹn, mã băm engine | `e2e/shared/` – chơi qua mạng, bảo mật, trang chủ, cập nhật app, ôn tập và bài hằng ngày, chữ trên điện thoại, nhắc sao lưu, điểm trình độ |
| **[CỜ TƯỚNG]** | `unit/xiangqi/` – luật, lặp thế, dữ liệu | `e2e/xiangqi/` – app cờ tướng |
| **[CỜ VUA]** | `unit/chess/` – luật (perft), dữ liệu | `e2e/chess/` – app cờ vua |
| **[CỜ VÂY]** | `unit/go/` – luật, đếm điểm, SGF, bộ giải, máy chơi, bài học, bài bắt quân | `e2e/go/` – app cờ vây |

Kiểm tra chơi qua mạng trong `e2e/shared/` chạy trên trang cờ tướng nhưng kiểm tra phần mạng dùng chung;
chơi qua mạng của cờ vua kiểm tra trong `e2e/chess/play.spec.js`, của cờ vây trong `e2e/go/play.spec.js` và `e2e/go/net.spec.js`.
Kiểm tra giao diện chạy hai lần: Chromium (mọi bài) và WebKit, nhân của Safari (trừ bài chơi qua mạng, vì bản WebKit này không có WebRTC).
Chỉ chạy một trình duyệt: `npm run test:e2e -- --project=webkit`.
Hàm hỗ trợ dùng chung: `e2e/helpers.js`.
