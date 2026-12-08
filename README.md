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
**Điểm tương tác** (live thật đọc từ TikTok): thả tim 15 cái = +1 (tối đa 5 điểm mỗi lượt), chia sẻ +3 (tối đa 2 lần mỗi lượt),
theo dõi kênh +5 (1 lần mỗi phiên). Hiện trong ô Câu trả lời bằng ❤️ / 🔗 / ⭐; tim chỉ hiện lần đầu mỗi lượt để không lấn câu trả lời.
Chuyển cảnh giữa các màn: gấu Hanzii nhảy, lộn một vòng qua màn, lá tre rơi theo (CSS, không cần ảnh động).

## Kênh chủ đề

Cùng 5 khung chơi như kênh HSK, kho từ lấy từ một sổ tay chủ đề của Hanzii. Màn live hiện "Chủ đề: …" ở đầu màn.

| Kênh (mã) | Sổ tay | Số từ | Chạy thử |
|---|---|---|---|
| Giấc ngủ (`giac-ngu`) | Từ vựng chủ đề giấc ngủ | 163 | `npm run demo:giac-ngu` |
| Món ăn (`mon-an`) | tu_vung_ve_mon_an | 429 | `npm run demo:mon-an` |
| Con vật (`con-vat`) | tu_vung_chu_de_con_vat_dong_vat | 137 (đã chọn lọc) | `npm run demo:con-vat` |
| Đời sống hằng ngày (`doi-song`) | Từ vựng HSK 1 + HSK 2 (chọn từ dễ) | 142 (HSK 1–2, đã chọn lọc) | `npm run demo:doi-song` |

Server: `--topic <mã>` tự dùng `data/zh/topic/<mã>/bank.json` + `word.json`, `--level all`, file điểm riêng từng kênh.
Thêm kênh: thêm dòng vào `data/zh/topic/kenh.json`, chép sổ (chỉ đọc) về `data/zh/topic/src/<mã>.json`, chạy `node build_zh.js --topic <mã>`,
rồi thêm kênh vào `live.ps1`, `go_live.sh` và `package.json`. Dòng sai nghĩa / pinyin trong sổ ghi vào `data/zh/topic/bo-qua.tsv` để bỏ khi dựng kho.

Làm dễ một kênh (người dùng chốt 06/12/2026: làm từng chủ đề, xong mới sang chủ đề sau; Con vật làm trước):
- `data/zh/topic/<mã>-chon.txt`: chỉ đưa lên live các từ trong danh sách (từ quen, người xem gọi được tên ngay). Dòng `# …` là tên nhóm.
- `data/zh/topic/them-nghia.tsv`: kênh, chữ Hán, nghĩa thêm (cách nhau |), nghĩa hiện trên màn, pinyin sửa. Thêm cách gọi người xem hay gõ (heo, sói, mực…).
- Nghĩa "Con rùa" hiện thành "Rùa"; chấm đúng cả khi thêm hay bớt "con" / "chim" / "cái" ở đầu. Ô gợi ý khung Đoán nghĩa chỉ theo phần trước dấu phẩy / ngoặc.
- Dựng kho sinh `data/zh/topic/<mã>/danh-sach.md` (bảng theo nhóm) để đội Hanzii duyệt.

## Bản demo gửi người xem

Trang tĩnh phát lại một phiên chơi với khán giả ảo, không cần server, giọng nữ tạo sẵn (edge-tts). Cách dựng ở đầu `make_demo.js`;
kết quả ở `demo/out/` (ngoài git), đăng lên link claude.ai. Đổi kho từ / giao diện thì ghi và dựng lại.

## Kho từ

```bash
npm run build:zh                          # dựng lại kho HSK và 3 kho chủ đề
node build_zh.js                          # chỉ kho HSK: data/zh/sheet/hsk<n>.json → data/zh/bank.json + word-hsk<n>.json
node build_zh.js --topic mon-an           # một kho chủ đề → data/zh/topic/mon-an/
node build_zh.js --in data/zh/mau-hsk.tsv  # kho mẫu cũ (AI soạn, 256 từ)
```

Nguồn: sổ tay Google Sheets "Từ vựng HSK 1", "Từ vựng HSK 2" của Hanzii (cột Từ vựng | Pinyin | Nghĩa; link trong sổ "Sổ tay"),
chép **chỉ đọc** về `data/zh/sheet/hsk<n>.json` (mảng dòng, dòng đầu là tiêu đề). Không sửa sổ gốc: lỗi trong sổ thì báo đội Hanzii sửa rồi chép lại.
`sheet_zh.js` tách pinyin liền thành âm tiết, bỏ nhãn từ loại trong nghĩa, gộp chữ trùng; chữ đa âm và từ bị bỏ ghi vào `data/zh/sheet-ghi-chu.txt`.
Hiện có 1252 từ (HSK 1: 504, HSK 2: 748).

## Lên live

Giống bản Migii (script viết cho **macOS** và TikTok LIVE Studio): điền `.env` theo `.env.example`, chạy `./go_live.sh studio`,
trong LIVE Studio chọn nguồn chụp cửa sổ "Đố từ vựng tiếng Trung · Hanzii" (hoặc OBS Virtual Camera), bấm Go LIVE rồi bấm **▶ Bắt đầu**.
**Trên Windows:** `.live.ps1 <kênh>` (kênh: `hsk12`, `giac-ngu`, `mon-an`, `con-vat`, `doi-song`). Script chạy server đọc bình luận của tài khoản TikTok
(`TIKTOK_USER` hoặc `TIKTOK_USER_MON_AN`… trong `.env`, chỉ cần tên @, không cần mật khẩu), mở cửa sổ game dọc và màn điều khiển.
Trong LIVE Studio chụp cửa sổ "Đố từ vựng tiếng Trung · Hanzii", bấm Go LIVE rồi bấm **▶ Bắt đầu**. Thử khung trước: `.live.ps1 mon-an -Sim`.
Tắt: `.live.ps1 mon-an -Stop` (hiện màn cảm ơn ~20 giây rồi tắt). Mỗi kênh một cổng (8788, 8801–8804) nên chạy được nhiều kênh cùng lúc,
nhưng mỗi kênh cần một tài khoản TikTok riêng.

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
| `live.ps1` | bật/tắt live trên Windows (LIVE Studio) |
| `go_live.sh`, `obs/setup_obs.js` | bật/tắt live trên macOS, cấu hình OBS |
| `sheet_zh.js`, `data/zh/topic/` | đọc sổ tay Google Sheets (HSK, chủ đề), kênh chủ đề |
