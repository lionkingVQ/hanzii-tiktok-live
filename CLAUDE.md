# Hanzii Live

Game đố từ vựng tiếng Trung (HSK) phát trên TikTok LIVE để kéo người xem về app **Hanzii** (từ điển & học tiếng Trung của eUp).
Fork của Migii TOEIC Live (`../Live Git/migii-toeic-tiktok-live-migii-toeic-live`, bản tiếng Anh), vốn fork từ `tiktok-live-quiz` (bản Jaemy, tiếng Hàn).
Commit đầu tiên của repo này là bản Migii nguyên gốc: xem lại cách Migii làm bằng `git show <commit đầu>:<file>`.

- Cách chạy, khung chơi, vai trò file: [README.md](README.md).
- Việc còn thiếu trước khi lên live: [CAN-CUNG-CAP.md](CAN-CUNG-CAP.md). Xong mục nào thì cập nhật file đó.

## Phần riêng của bản Hanzii

- `zh.js`: chuẩn hoá và chấm bình luận. Pinyin nhận có dấu, số thanh, không dấu, có/không dấu cách; ü gõ v / u: / u đều được.
  Chữ Hán: chỉ so các chữ Hán trong bình luận. Nghĩa tiếng Việt: so với mọi nghĩa trong `vi`, có dấu hay không dấu.
  Sai nghĩa **không** hiện ✗ (nghĩa có nhiều cách nói, tránh bắt lỗi oan).
- Kho: sổ tay Google Sheets "Từ vựng HSK n" của Hanzii, chép về `data/zh/sheet/hsk<n>.json` → `npm run build:zh` (`build_zh.js` + `sheet_zh.js`) →
  `data/zh/bank.json` + `data/zh/word-hsk<n>.json`. Không sửa tay file sinh ra. **Sổ Google Sheets của người dùng chỉ được đọc, không bao giờ sửa.**
  `data/zh/mau-hsk.tsv` là kho mẫu cũ (AI soạn), chỉ dùng với `--in`.
- Kênh chủ đề (Giấc ngủ, Món ăn, Con vật): `data/zh/topic/kenh.json` (mã → tên, sổ, link), nguồn `data/zh/topic/src/<mã>.json`,
  `node build_zh.js --topic <mã>` → `data/zh/topic/<mã>/`. Server `--topic <mã>`: kho, file Word, `--level all`, tag điểm theo mã; `publicState.topic` = tên chủ đề
  (đầu màn "Chủ đề: …", màn chờ). Dòng sai trong sổ: `data/zh/topic/bo-qua.tsv` (không sửa sổ gốc).
  Làm dễ kênh: `<mã>-chon.txt` (danh sách từ lên live), `them-nghia.tsv` (nghĩa thêm / hiển thị / pinyin sửa); dựng kho sinh `<mã>/danh-sach.md` để duyệt.
  Kênh `doi-song` (Đời sống hằng ngày, 08/12/2026): người dùng muốn độ khó thấp, chỉ từ HSK 1–2. Nguồn `src/doi-song.json` = hai sổ HSK 1 + HSK 2 (`data/zh/sheet`) ghép lại,
  `doi-song-chon.txt` chọn 142 từ cụ thể; bảng từ gửi người dùng ở Google Sheets "Hanzii Live · Từ vựng kênh Đời sống hằng ngày (HSK 1–2)" (bản sao để đọc, kho thật vẫn là file trong repo).
  Hình minh hoạ (08/12/2026): `data/zh/topic/<mã>-hinh.tsv` (chữ Hán → emoji | file ảnh trong `public/img/zh/<mã>/` | `#chữ`; nhiều lựa chọn cách dấu cách, vd `yi.png 1️⃣`: ảnh chưa có file thì dùng lựa chọn sau, kiểm tra lúc gửi nên ảnh mới lên game không cần khởi động lại), server đọc thẳng (`PICS`, `picFor`) và gửi `s.q.pic`
  chỉ lúc công bố (khung pinyin: cả lúc hỏi, vì đã cho sẵn nghĩa; hiện sớm ở khung khác sẽ lộ đáp án). Màn live: `renderPic` + `#pic` (nhãn tròn góc phải, ẩn khi `racefull`).
  Ảnh thiếu emoji tạo bằng Canva AI (tài khoản Canva của người dùng, kiểu "flat cartoon icon, plain white background"); trang duyệt: artifact "Hình minh hoạ · Đời sống hằng ngày".
  Làm từng chủ đề một, chủ đề trước được người dùng duyệt mới sang chủ đề sau (Con vật xong trước, rồi Giấc ngủ, Món ăn).
  `word.json` đổi thứ tự đáp án mỗi lần dựng: chỉ commit file của kênh vừa sửa.
- Live trên Windows: `live.ps1` (PowerShell 5.1: tên biến không phân biệt hoa thường, vòng lặp server truyền bằng `-EncodedCommand`, log ghi qua `cmd` để giữ UTF-8).
  Trường kho: `w` chữ Hán, `r` pinyin (âm tiết cách nhau dấu cách), `m` nghĩa chính, `vi` mọi nghĩa chấm đúng, `cid` cấp HSK.
- Khung mới trong `server.js` (`ZH_SEGS`): `zhpinyin`, `zhhanzi`, `zhnghia` (mode `zhtype`, `startZhQuestion`, gợi ý `zhSlots`) và `zhnghe`
  (mode `mcq`, `wq.t = 'zhnghe'`). Khung `word` dùng chung, thêm loại câu `py` (chữ Hán → chọn pinyin; nhiễu = đổi thanh).
  Màn live: `renderZh` và nhánh `py` / `zhnghe` trong `renderMcq` (`public/index.html`); luật màn chờ ở `SEG_RULES`, lời đọc đủ luật ở `SEG_INTRO`,
  lời đọc gọn ở `khung.<id>` trong `public/kich-ban.js`.
  Chương trình các kênh: `word,zhpinyin,zhnghe,zhnghia`. **Không đưa `zhhanzi` (gõ chữ Hán) lên live** (người dùng chốt 06/12/2026):
  nhiều người xem không có bàn phím tiếng Trung. Câu trả lời phải gõ được bằng A–D, pinyin không dấu hoặc tiếng Việt.
- Giọng nữ (người dùng chốt 06/12/2026); tốc độ lời dẫn tăng lên bình thường 07/12/2026 (edge-tts +0%, chữ Hán -15%; trình duyệt 1.0). Giọng trình duyệt: `pickVoice` trong `public/index.html` (ưu tiên giọng nữ; không có giọng đúng ngôn ngữ thì im, không đọc bằng giọng tiếng Anh).
  `edge_tts.js`: giọng nữ Microsoft (HoaiMy tiếng Việt, Xiaoxiao tiếng Trung) qua `python -m pip install edge-tts`; server live chỉ dùng khi `EDGE_TTS=1`
  (từ máy này mỗi câu mất 3–14 giây, hay bị ngắt). Bản demo tĩnh (`make_demo.js`, link claude.ai) tạo sẵn file tiếng bằng edge-tts.
- Không để lời đọc đè sang cảnh sau (người dùng chốt 06/12/2026): màn live báo `{type:'voice', busy}` qua WebSocket, `tick()` trong `server.js`
  chờ giọng đọc xong mới rời màn đáp án / vinh danh / nghỉ (tối đa `--voice-hold` giây, mặc định 15; màn câu hỏi chỉ chờ tối đa 5 giây và 4 giây cuối không bắt đầu lời phụ). Bản demo phát lại cũng chờ y vậy.
  Câu bị bỏ (chờ file tiếng quá lâu, lỗi) thì `playNext` dừng hẳn file đó (`stopEl`), để file edge-tts về muộn không phát chồng lên câu sau (07/12/2026).
  Lời có số điểm phải khớp màn: câu báo dẫn đầu (`dan_dau`) không đọc số, đến lượt đọc mà người đó mất ngôi đầu thì bỏ (`say(..., { still })`).
- Phát âm chữ Hán: `zh_audio.js` (`/api/say?w=<chữ Hán>`). Chưa có `ZH_TALK_ID` thì trả 503 và màn live đọc bằng giọng zh-CN của trình duyệt
  (Chrome thật có giọng Google; trình duyệt nhúng có thể không có giọng nào).
- Thương hiệu: logo và gấu trúc lấy từ tài liệu "Hanzii — Giới thiệu sản phẩm" (`public/img/hanzii-logo.png`, `panda-*.png`, `appicon.png`).
  Lời đọc gọi linh vật là "Panda". Chuyển cảnh đổi màn (`dashFx` + `#dash` trong `theme-light.css`): gấu `panda-chao.png` nhảy / lộn bằng CSS, lá tre rơi. Màn "VỀ ĐÍCH" / điểm ×2 (`boostFx`, `#boost`) cũng dùng gấu này thay Ninja đỏ. Giao diện đã theo design system Hanzii: token ở `public/hanzii-tokens.css` (navy `#2C416D`, đỏ `#BA2127`, xanh phụ `#82BEEA`), ghi đè ở `public/theme-light.css`. Icon lấy từ hanzii-web-client: SVG ở `public/icons/`, CSS `public/hanzii-icons.css` (`.hi` đơn sắc, `.hi.hcol` nhiều màu), và đoạn quét cuối `index.html` đổi mọi emoji trong chữ hiển thị thành icon (emoji chưa ánh xạ bị bỏ). Đua máy bay: dải ngang `#strip`; câu cuối bật `#stage.fire` (nền navy, màn "VỀ ĐÍCH" gradient đỏ + hào quang như popup sale ở web); bục vinh danh / outro dùng máy bay và nền trời (`#stage.endsky`). `control.html` đã đổi màu theo token Hanzii và dùng `emoji-icons.js` với `EMOJI_KEEP` (giữ emoji chưa ánh xạ).
  Mã giảm giá app (người dùng chốt 08/12/2026): vé `#coupon` "Code giảm giá 50% app Hanzii · HOCHANZII", `placeCoupon` (index.html) chỉ hiện ở màn chờ giữa hai lượt, dưới thẻ app. **Không hiện lúc chơi** (người dùng thấy vướng).
  Panda đọc mã (`ma_giam` trong `kich-ban.js`) mỗi lần sang khung mới, sau lời giới thiệu khung (`LINES.intro`). Đổi mã thì sửa cả hai chỗ.
  Link giảm giá: `PROMO` trong `server.js` chèn dòng "Hanzii: Giảm giá 50% app Hanzii: https://link.eup.ai/v/wEL8NgR" vào ô Câu trả lời cứ `--promo-sec` giây (mặc định 90, 0 = tắt; chữ đổi bằng `--promo-text`).
  Chỉ hiện trên màn game; game không gửi được bình luận vào chat TikTok (chỉ đọc bình luận công khai).
  `ninja-*.png` / `ninja-luot.webp` còn lại vẫn là của Migii (chỉ còn trong bộ giao diện `skins/`, kênh Hanzii không bật).
- Điểm tương tác (`onEngage` trong `server.js`, người dùng chốt 06/12/2026): LIKE / SHARE / FOLLOW của TikTok cộng điểm có trần (`ENGAGE`),
  vào cả điểm ngày và điểm lượt, hiện trong ô Câu trả lời (`f.engage`). Khán giả ảo (`sim.js`) cũng thả tim / chia sẻ / theo dõi.
- Đã xoá (08/12/2026) mọi khung riêng của Migii: Bricky, Săn từ, Thế chữ, Đoán quốc kỳ, Hái từ, Nghe chép… cùng file dữ liệu, `gateway.js`, các `build_*.js` tiếng Anh, bot/sim/màn live/CSS của chúng. Cần xem lại thì `git show <commit đầu>:<file>`.
  Các khung chung của engine (`class` Lớp học, `quiz`, `reverse`, `listen`, `team` So găng, `type`) cũng đã xoá cùng chỗ ngồi, đội, chế độ `style` / `mode` và các ô chỉnh tương ứng ở `control.html`: server chỉ còn chương trình xoay vòng (`--program-order`), gồm `word`, `zhpinyin`, `zhhanzi`, `zhnghia`, `zhnghe`. `en_audio.js` và `dict.js` giữ lại vì `/api/say` đọc chữ không phải Hán và bộ che từ tục dùng `dict.che`.

## Giữ từ bản Migii

- Bot (`bots.js`) mặc định 6, không gắn nhãn trên màn. Tắt: `--bots 0`. Thêm khung mới thì thêm cách chơi cho bot.
  Bản Hanzii (người dùng chốt 08/12/2026): bot lên **bục vinh danh và bảng vàng ngày** như người thật (bỏ qua bot đang dẫn bảng điểm làm người xem nghi ngờ);
  đổi lại bot chơi kém và chậm: trắc nghiệm ~40% đúng, khung gõ ~30% đúng, ~35% câu bỏ qua, trả lời từ ~55–60% thời gian câu. Bot vẫn không được "nhanh nhất".
- Chữ bình luận hiện lên màn đi qua `dict.che` (che từ tục tiếng Anh / tiếng Việt / tiếng Trung). Tiếng Trung ở `zh_tuc.js`: chữ Hán (bỏ qua dấu cách chen giữa), pinyin viết tắt (`cnm`, `nmsl`), cụm pinyin, viết dính. Không đưa chữ đơn / từ thường trong giáo trình vào danh sách; sửa danh sách xong chạy `npm run check:tuc` (kho HSK không được bị che oan). Token toàn âm tiết pinyin (`die`, `hate`, `shitang`) được coi là pinyin, bỏ qua luật từ cấm tiếng Anh. Chấm điểm vẫn dùng bình luận gốc.
- Thống kê `stats.js`, nhật ký bình luận `binh-luan.js` (ngoài git), giao diện kênh `skin.js` / `skins/` dùng như bản Migii.

## Kiểm tra thay đổi

- `npm run demo` → `http://localhost:8788/` và `/control`. Thử nhanh một khung: `node server.js --sim --port 8790 --program-order zhpinyin --level mid`.
- Đổi màn: `curl -s -X POST localhost:8790/cmd -d '{"cmd":"startGame"}'` (`endGame`, `next`). Bình luận chữ Hán gửi bằng Node `fetch`
  (curl của Git Bash trên Windows làm hỏng mã hoá chữ Hán).
- Câu hỏi và đáp án nằm sát đầu thẻ `.bb` (không căn giữa), kết thúc trước y ~900: người xem điện thoại bật bàn phím để gõ thì nửa dưới bị che (08/12/2026). Đừng đẩy chúng xuống lại.
  Số đếm 3-2-1 (`#hurry`, `placeHurry`) đặt giữa dải đua máy bay, khung gõ thì ngay dưới hai bảng (tâm ≤ y 1620): sát đáy màn người dùng sợ lọt khỏi màn điện thoại.
- Duyệt mọi màn một lượt: `http://localhost:<cổng>/gallery` (lưới ảnh thu nhỏ, bấm để xem cỡ thật; mỗi ô là `index.html?g=<khoá>` dựng lại state đã ghi, đứng yên, không tiếng). Ảnh chụp state ở `public/gallery.json`; ghi lại bằng `node server.js --sim …` rồi `node gallery_rec.js <cổng>` (~6 phút) sau khi đổi dữ liệu / khung. Màn VỀ ĐÍCH là `?g=word|question|cuoi&boost=1`.
- Đổi giao diện thì chụp lại mọi khung bị ảnh hưởng ở 540×960; nội dung chính trong y 150–1600 (đổi theo khung 1080×1920).

## Git

- Remote: GitHub private `lionkingVQ/hanzii-tiktok-live` (tạo 08/12/2026), nhánh `main`. Người xem / sửa được: mời trong Settings → Collaborators. Commit message tiếng Việt như repo gốc. Không commit `.env`, `data/binh-luan/`, `data/scores-*.json`.
