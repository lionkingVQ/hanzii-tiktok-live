# Hanzii Live — game livestream TikTok đố từ vựng tiếng Trung

Trang web dọc 1080×1920 phát lên TikTok LIVE. Server đọc **bình luận và quà** của phiên live theo thời gian thực, tự chấm điểm,
đọc lời dẫn và vinh danh người chơi, không cần người dẫn. Có màn điều khiển riêng để can thiệp.

Fork từ Migii TOEIC Live (bản tiếng Anh): giữ nguyên lõi game (vòng chơi, chấm điểm, đọc chat TikTok, bot, thống kê, giao diện, hiệu ứng),
thay kho từ, khung chơi, thương hiệu sang tiếng Trung / Hanzii.

> **Trước khi lên live thật, đọc [CAN-CUNG-CAP.md](CAN-CUNG-CAP.md).**

## Chạy thử

Cần Node 18+ và Chrome. Không cần tài khoản TikTok.

```bash
npm install
npm start          # = npm run demo:hsk12, khán giả ảo tự bình luận
```

Mở `http://localhost:8788/` (màn live) và `http://localhost:8788/control` (màn điều khiển), bấm **▶ Bắt đầu**.

## Kênh HSK 1–2

| Khung | Cách chơi | Người xem gõ |
|---|---|---|
| 🔤 Word (đua phi cơ) | 3 kiểu đề xen kẽ: chữ Hán → nghĩa, nghĩa → chữ Hán, chữ Hán → chọn pinyin đúng (đáp án nhiễu là cùng từ đổi thanh). 10 giây/câu | `A`–`D` |
| 🔤 Gõ pinyin | Hiện chữ Hán + nghĩa, gõ pinyin. Không cần dấu thanh (`xuexi`, `xue2xi2`, `xué xí` đều đúng). Chữ cái gợi ý mở dần. 15 giây | pinyin |
| 🎧 Nghe chọn chữ | Phát âm 2 lần, chọn 1 trong 4 chữ Hán (không có từ đồng âm làm nhiễu). 12 giây | `A`–`D` |
| 💬 Đoán nghĩa | Hiện chữ Hán + pinyin, gõ nghĩa tiếng Việt, có dấu hay không dấu đều được. 15 giây | nghĩa tiếng Việt |
| ✍️ Viết chữ Hán | Hiện nghĩa + pinyin, gõ chữ Hán (cần bàn phím tiếng Trung). 20 giây | chữ Hán |

Điểm: đúng nhanh nhất +10, hạng 2 +5, hạng 3 +3, người đúng sau +1. Câu cuối mỗi lượt là **về đích**, điểm ×2. Khung gõ được gõ lại khi sai.
Tặng quà: +điểm (tối đa 50) và ×2 cho 3 câu tiếp. Giữa các khung có màn vinh danh top 3.

## Kho từ

```bash
npm run build:zh                         # kho mẫu data/zh/mau-hsk.tsv → data/zh/bank.json + word-hsk1/2.json
node build_zh.js --in <kho-hanzii.json>  # kho của app Hanzii
```

Kho mẫu có 256 từ HSK 1–2 do AI soạn, **chưa ai duyệt**: chỉ để chạy thử. Định dạng JSON của kho Hanzii ghi ở đầu `build_zh.js`.
Script kiểm trùng từ, chữ không phải chữ Hán, số âm tiết pinyin khác số chữ.

## Lên live

Giống bản Migii (script viết cho **macOS** và TikTok LIVE Studio): điền `.env` theo `.env.example`, chạy `./go_live.sh studio`,
trong LIVE Studio chọn nguồn chụp cửa sổ "Đố từ vựng tiếng Trung · Hanzii" (hoặc OBS Virtual Camera), bấm Go LIVE rồi bấm **▶ Bắt đầu**.
Trên Windows chưa có script: tự chạy `node server.js --user <tiktok_id> <tham số kênh hsk12 trong package.json>`, mở `http://localhost:8788/`
trong cửa sổ Chrome dọc và cho LIVE Studio chụp cửa sổ đó.

## Các file chính

| File | Vai trò |
|---|---|
| `server.js` | vòng chơi, chấm điểm, đọc chat TikTok, WebSocket cho màn live và màn điều khiển |
| `zh.js` | pinyin / chữ Hán / nghĩa tiếng Việt: chuẩn hoá, chấm bình luận, sinh pinyin đổi thanh |
| `zh_audio.js` | phát âm chữ Hán (dịch vụ đọc eUp nếu có `ZH_TALK_ID`, không thì giọng trình duyệt) |
| `build_zh.js`, `data/zh/` | dựng kho và câu hỏi Word từ kho mẫu / kho Hanzii |
| `public/index.html`, `public/kich-ban.js` | màn live và lời dẫn của Panda |
| `public/control.html` | màn điều khiển |
| `bots.js`, `sim.js` | người chơi ảo (live thật) và khán giả ảo (`--sim`) |
| `stats.js` | thống kê tương tác, trang `/stats` |
| `go_live.sh`, `obs/setup_obs.js` | bật/tắt live trên macOS, cấu hình OBS |
