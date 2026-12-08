# Cần cung cấp và xác nhận trước khi lên live (bản Hanzii)

Bản này chạy được ở chế độ thử (`npm run demo`). Để lên live thật cần các mục dưới đây.

## A. Bắt buộc

| # | Cần gì | Ai cung cấp | Điền / làm ở đâu |
|---|---|---|---|
| 1 | ~~Kho từ vựng~~ **Đã có HSK 1–2** từ sổ tay Hanzii "Từ vựng HSK 1/2" (1252 từ, `data/zh/sheet/`). Còn: soát 6 chữ đa âm trong `data/zh/sheet-ghi-chu.txt` và vài lỗi gõ trong sổ (vd. 您 "thể hiệntrọng", 她 "(ngôi 3") — sửa ở sổ gốc rồi chép lại; HSK 3–6 có link trong sổ "Sổ tay" khi cần mở kênh | Đội Hanzii | sổ tay Google Sheets → `data/zh/sheet/hsk<n>.json` → `npm run build:zh` |
| 2 | **Xác nhận được dùng kho từ của app trên live công khai** | Pháp chế / đội Hanzii | — |
| 3 | **Phát âm tiếng Trung**: mã giọng tiếng Trung của dịch vụ đọc eUp (`audio.eupgroup.net`) mà app Hanzii dùng, hoặc dịch vụ khác. Không có thì phải dựa vào giọng của trình duyệt trên máy live | Đội Hanzii / kỹ thuật | `ZH_TALK_ID`, `ZH_AUDIO_URL` trong `.env` |
| 4 | **Tài khoản TikTok** có quyền LIVE Studio: chỉ cần tên @ (không gửi mật khẩu). Người phụ trách tự đăng nhập LIVE Studio trên máy live. Chạy 3 kênh chủ đề cùng lúc thì cần 3 tài khoản | Marketing | `TIKTOK_USER` / `TIKTOK_USER_GIAC_NGU`, `_MON_AN`, `_CON_VAT` trong `.env` |
| 5 | **Link tải app Hanzii cho mã QR** (link thông minh có tham số chiến dịch) | Marketing / growth | `APP_LINK`, rồi `npm run build:qr` |
| 6 | **Duyệt thương hiệu**: logo, gấu trúc (lấy từ tài liệu giới thiệu sản phẩm), câu "Từ điển & học tiếng Trung", tên linh vật đọc là "Panda", bảng màu. Hiện vẫn dùng màu teal của Migii | Design / marketing | `public/index.html`, `public/theme-light.css` |
| 7 | ~~Ảnh động gấu trúc~~ Chuyển cảnh đã đổi sang gấu Hanzii nhảy / lộn (CSS từ `panda-chao.png`). Muốn mượt hơn: designer vẽ 8–12 khung gấu chạy / lăn để thay | Design (tuỳ chọn) | `public/img/`, `#dash` trong `theme-light.css` |
| 8 | ~~Máy chạy live~~ Đã có `live.ps1` cho Windows (đã thử chạy / tắt với khán giả ảo, chưa thử với LIVE Studio thật) | IT / kỹ thuật | `.live.ps1 <kênh>` |

## B. Nên có

| # | Cần gì | Không có thì sao |
|---|---|---|
| 9 | Duyệt luật MC AI (`ai.js`) và token gateway AI | AI tự tắt |
| 10 | ~~Danh sách từ / cụm cấm tiếng Trung~~ **Đã có bản đầu** (`zh_tuc.js`, 09/12/2026): chữ Hán, pinyin, viết rời / viết dính, chạy trong `dict.che`; kiểm bằng `npm run check:tuc` (không từ HSK nào bị che oan). Cần đội Hanzii / người bản ngữ duyệt danh sách và thêm dần khi đọc nhật ký bình luận (`npm run binh-luan`) | Đội Hanzii | `zh_tuc.js` |
| 11 | Quyết định về bot không gắn nhãn (bản Migii bật mặc định 6 bot) | Giữ như Migii; tắt bằng `--bots 0` |
| 12a | **Soát kho 3 kênh chủ đề**: một số dòng nghĩa / pinyin sai đã bỏ (`data/zh/topic/bo-qua.tsv`), phần còn lại chưa ai soát. Kênh Con vật đã lọc còn 137 từ quen (`con-vat-chon.txt`), chờ duyệt danh sách `data/zh/topic/con-vat/danh-sach.md`. Giấc ngủ, Món ăn chưa lọc (làm sau khi Con vật được duyệt) | Đội Hanzii | `danh-sach.md`, `con-vat-chon.txt`, `them-nghia.tsv` |
| 12 | Kênh HSK 3–4, 5–6 (cần kho từ các cấp đó) và các khung tiếng Trung khác (ghép câu, đoán bộ thủ, thành ngữ…) | Chỉ có kênh HSK 1–2 |
| 13 | Khoá Euler Stream (ký request đọc chat TikTok) | Gói miễn phí bị giới hạn số lần nối/giờ |
