// Dựng bản demo tĩnh để gửi người khác xem (không cần server): phát lại một phiên đã ghi.
//
//   1. Ghi phiên: chạy server --sim (vd kênh con-vat, mỗi khung 4 câu, --autostart), rồi
//      node make_demo.js rec <cổng> <số giây> demo/rec.json   → ghi mọi tin WebSocket màn live nhận được
//   2. Dựng:   node make_demo.js build demo/rec.json demo/out [giây cắt]  → index.html + theme-light.css + kich-ban.js + ảnh + rec.json
//
// Trang demo thay WebSocket bằng bộ phát lại rec.json theo đúng nhịp thời gian đã ghi, hết thì chạy lại từ đầu.
// Giọng đọc / phát âm chữ Hán dùng giọng của trình duyệt (không có server /api/tts, /api/say).
const fs = require('fs');
const path = require('path');
const [cmd, a, b, c] = process.argv.slice(2);

if (cmd === 'rec') {
  const WS = require('ws');
  const out = [], t0 = Date.now();
  const ws = new WS(`ws://localhost:${a}/`);
  ws.on('message', (d) => out.push([Date.now() - t0, d.toString()]));
  setTimeout(() => { fs.writeFileSync(c, JSON.stringify(out)); console.log(`${c}: ${out.length} tin`); process.exit(0); }, +b * 1000);
} else if (cmd === 'build') {
  const pub = path.join(__dirname, 'public'), OUT = b;
  fs.mkdirSync(path.join(OUT, 'img/nen'), { recursive: true });
  // chỉ ảnh màn live Hanzii dùng
  for (const f of fs.readdirSync(path.join(pub, 'img'))) if (/^(appicon|hanzii-logo|panda-[a-z-]+)\.png$|\.svg$/.test(f)) fs.copyFileSync(path.join(pub, 'img', f), path.join(OUT, 'img', f));
  for (const f of fs.readdirSync(path.join(pub, 'img/nen'))) if (/\.(png|svg)$/.test(f)) fs.copyFileSync(path.join(pub, 'img/nen', f), path.join(OUT, 'img/nen', f));
  fs.mkdirSync(path.join(OUT, 'fonts'), { recursive: true });
  fs.copyFileSync(path.join(pub, 'fonts/MigiiSerif-Bold.ttf'), path.join(OUT, 'fonts/MigiiSerif-Bold.ttf'));
  fs.copyFileSync(path.join(pub, 'theme-light.css'), path.join(OUT, 'theme-light.css'));
  fs.copyFileSync(path.join(pub, 'kich-ban.js'), path.join(OUT, 'kich-ban.js'));

  // Bản ghi: bỏ tin trùng hệt tin trước (giảm dung lượng), đưa mốc đầu về 0
  const rec = JSON.parse(fs.readFileSync(a, 'utf8'));
  const keep = []; let prev = null;
  const CUT = (+c || Infinity) * 1000; // giây: cắt bản ghi (vd hết một vòng chương trình)
  for (const [t, s] of rec) { if (t - rec[0][0] > CUT) break; const k = s.replace(/"now":\d+,?/, ''); if (k !== prev) keep.push([t - rec[0][0], s]); prev = k; }
  fs.writeFileSync(path.join(OUT, 'rec.json'), '[\n' + keep.map((x) => JSON.stringify(x)).join(',\n') + '\n]\n');

  const replay = `<script>
// ---- Bản demo: phát lại phiên đã ghi thay cho WebSocket tới server ----
(() => {
  const REC = fetch('rec.json').then((r) => r.json());
  let go; window.__demoGo = new Promise((r) => (go = r));
  window.__demoStart = () => { document.getElementById('demoIntro').remove(); try { unlockAudio(); } catch {} go(); };
  class Replay {
    constructor() { this.readyState = 0; Promise.all([REC, window.__demoGo]).then(([rec]) => this.play(rec)); }
    play(rec) {
      this.readyState = 1; this.onopen && this.onopen();
      const t0 = performance.now(); let i = 0;
      const step = () => {
        const now = performance.now() - t0;
        while (i < rec.length && rec[i][0] <= now) { const d = rec[i++][1]; try { this.onmessage && this.onmessage({ data: d }); } catch (e) { console.error(e); } }
        if (i >= rec.length) return setTimeout(() => this.play(rec), 2000); // hết bản ghi: chạy lại từ đầu
        setTimeout(step, Math.min(200, rec[i][0] - now));
      };
      step();
    }
    send() {} close() {}
  }
  window.WebSocket = Replay;
  // Không có server: bỏ qua /api/tts (giọng dẫn đọc bằng trình duyệt)
  const f = window.fetch; window.fetch = (u, o) => (/^(api\\/|skin\\.json|music\\.mp3)/.test(String(u)) ? Promise.resolve(new Response('', { status: 404 })) : f(u, o));
})();
</script>`;
  const intro = `<div id="demoIntro" onclick="__demoStart()" style="position:fixed;inset:0;z-index:99999;display:grid;place-items:center;background:rgba(20,40,70,.55);backdrop-filter:blur(6px);cursor:pointer;font-family:'Be Vietnam Pro',system-ui,sans-serif">
  <div style="background:#fff;border-radius:28px;padding:36px 40px;max-width:min(88vw,560px);text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.3)">
    <img src="img/panda-chao.png" alt="" style="width:120px;height:120px;object-fit:contain">
    <div style="font-size:28px;font-weight:900;color:#2C416D;margin:8px 0 6px">Demo game live Hanzii</div>
    <div style="font-size:17px;color:#445;line-height:1.5">Kênh <b>Con vật</b>: đố từ vựng tiếng Trung trên TikTok LIVE.<br>Người xem trả lời bằng bình luận (A–D, pinyin, nghĩa tiếng Việt).<br>Bản này phát lại một phiên chơi với khán giả ảo.</div>
    <div style="margin-top:22px;display:inline-block;background:#BA2127;color:#fff;font-size:20px;font-weight:800;padding:14px 34px;border-radius:999px">▶ Xem demo (bật tiếng)</div>
  </div></div>`;
  let html = fs.readFileSync(path.join(pub, 'index.html'), 'utf8');
  html = html.replace('<title>Đố từ vựng tiếng Trung · Hanzii</title>', '<title>Demo Hanzii Live · Con vật</title>');
  html = html.replace('<script src="kich-ban.js"></script>', replay + '\n<script src="kich-ban.js"></script>');
  html = html.replace(/<body([^>]*)>/, (m) => m + '\n' + intro);
  fs.writeFileSync(path.join(OUT, 'index.html'), html);
  const kb = (fs.readdirSync(OUT, { recursive: true }).map((f) => path.join(OUT, f)).filter((f) => fs.statSync(f).isFile()).reduce((s, f) => s + fs.statSync(f).size, 0) / 1024) | 0;
  console.log(`${OUT}: ${keep.length}/${rec.length} tin, ${kb} KB`);
} else console.log('node make_demo.js rec <cổng> <giây> <file> | build <rec.json> <thư mục ra>');
