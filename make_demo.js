// Dựng bản demo tĩnh để gửi người khác xem (không cần server): phát lại một phiên đã ghi.
//
//   1. Ghi phiên: xoá điểm cũ của tag ghi (rm data/scores-sim-<tag>-*.json, không thì màn chờ đầu hiện "Bảng vàng"
//      của các lần ghi trước khi chưa ai chơi), chạy server --sim --tag <tag> (vd kênh con-vat, mỗi khung 4 câu, --autostart), rồi
//      node make_demo.js rec <cổng> <số giây> demo/rec.json   → ghi mọi tin WebSocket màn live nhận được
//   2. Dựng:   node make_demo.js build demo/rec.json demo/out [giây cắt]  → index.html + theme-light.css + kich-ban.js + ảnh + rec.json
//   3. Giọng nữ tạo sẵn (người dùng chốt 06/12/2026; cần python -m pip install edge-tts):
//      mở demo/out/index.html?capture qua một server tĩnh, gọi __demoStart(), chờ hết một vòng (window.__capDone),
//      lưu JSON.stringify(window.__cap) vào demo/cap.json, rồi
//      node make_demo.js audio demo/cap.json demo/tts   → mp3 HoaiMy / Xiaoxiao + demo/tts/manifest.json (chạy lại để thử câu lỗi)
//      và dựng lại (bước 2 chép demo/tts vào bản demo).
//
// Trang demo thay WebSocket bằng bộ phát lại rec.json theo đúng nhịp thời gian đã ghi, hết thì chạy lại từ đầu.
// Lời dẫn chọn ngẫu nhiên theo hạt giống cố định nên vòng nào cũng nói đúng các câu đã có file tiếng;
// câu nào thiếu file thì đọc bằng giọng trình duyệt.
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
  for (const f of fs.readdirSync(path.join(pub, 'img'))) if (/^(appicon|hanzii-logo|panda-[a-z-]+)\.png$|^hanzii-mark\.webp$|\.svg$/.test(f)) fs.copyFileSync(path.join(pub, 'img', f), path.join(OUT, 'img', f));
  for (const f of fs.readdirSync(path.join(pub, 'img/nen'))) if (/\.(png|svg)$/.test(f)) fs.copyFileSync(path.join(pub, 'img/nen', f), path.join(OUT, 'img/nen', f));
  fs.mkdirSync(path.join(OUT, 'fonts'), { recursive: true });
  for (const f of fs.readdirSync(path.join(pub, 'fonts'))) fs.copyFileSync(path.join(pub, 'fonts', f), path.join(OUT, 'fonts', f));
  for (const f of ['theme-light.css', 'hanzii-tokens.css', 'hanzii-icons.css', 'emoji-icons.js']) fs.copyFileSync(path.join(pub, f), path.join(OUT, f));
  fs.mkdirSync(path.join(OUT, 'icons'), { recursive: true });
  for (const f of fs.readdirSync(path.join(pub, 'icons'))) fs.copyFileSync(path.join(pub, 'icons', f), path.join(OUT, 'icons', f));
  fs.copyFileSync(path.join(pub, 'kich-ban.js'), path.join(OUT, 'kich-ban.js'));
  // Kênh chủ đề (DEMO_TOPIC=<mã>, mặc định con-vat): tên kênh ở màn giới thiệu + ảnh minh hoạ public/img/zh/<mã>/ (s.q.pic)
  const TOPIC = process.env.DEMO_TOPIC || 'con-vat';
  const KENH = (JSON.parse(fs.readFileSync(path.join(__dirname, 'data/zh/topic/kenh.json'), 'utf8'))[TOPIC] || {}).ten || TOPIC;
  const picDir = path.join(pub, 'img/zh', TOPIC);
  if (fs.existsSync(picDir)) fs.cpSync(picDir, path.join(OUT, 'img/zh', TOPIC), { recursive: true });

  // Bản ghi: bỏ tin trùng hệt tin trước (giảm dung lượng), đưa mốc đầu về 0
  const rec = JSON.parse(fs.readFileSync(a, 'utf8'));
  const keep = []; let prev = null;
  const CUT = (+c || Infinity) * 1000; // giây: cắt bản ghi (vd hết một vòng chương trình)
  for (const [t, s] of rec) { if (t - rec[0][0] > CUT) break; const k = s.replace(/"now":\d+,?/, ''); if (k !== prev) keep.push([t - rec[0][0], s]); prev = k; }
  // Lần nghỉ đầu bị bắt đầu sớm (bấm Bắt đầu tay lúc ghi) thì kéo cho đủ giờ đếm ngược: lời giới thiệu khung đầu đọc trọn
  const st = keep.map(([t, s], i) => [i, t, s.startsWith('{"type":"state"') ? JSON.parse(s) : null]).filter((x) => x[2]);
  const br = st.find((x) => x[2].phase === 'break' && x[2].endsAt), q1 = st.find((x) => x[2].phase === 'question');
  if (br && q1) {
    const pad = br[1] + (br[2].endsAt - br[2].now) - q1[1];
    if (pad > 500) { for (let i = q1[0]; i < keep.length; i++) keep[i][0] += pad; console.log(`nghỉ đầu: thêm ${(pad / 1000).toFixed(1)} giây`); }
  }
  // màn live đọc lời dẫn qua /api/tts (bản demo đổi sang file tạo sẵn) thay vì giọng trình duyệt
  // bỏ "ui" (phiên bản trang): sửa public/ trong lúc ghi thì server báo đổi phiên bản → trang demo tự tải lại giữa chừng
  const neu = (s) => s.replace(/"neu":false,"neuVoice":"[^"]*"/, '"neu":true,"neuVoice":"HoaiMy"').replace(/"ui":"[^"]*",?/, '');
  fs.writeFileSync(path.join(OUT, 'rec.json'), '[\n' + keep.map(([t, s]) => JSON.stringify([t, neu(s)])).join(',\n') + '\n]\n');

  const replay = `<script>
// ---- Bản demo: phát lại phiên đã ghi thay cho WebSocket tới server ----
(() => {
  const REC = fetch('rec.json').then((r) => r.json());
  // Giọng đọc tạo sẵn (edge-tts, giọng nữ), gộp một file: tts.json = { "vi|câu": [vị trí, độ dài], "zh|chữ Hán": … } trong tts.mp3 (các file mp3 nối liền, vẫn là một file mp3 hợp lệ)
  let aud = {};
  let bin = null; const blobs = {};
  const AUD = Promise.all([fetch('tts.json').then((r) => (r.ok ? r.json() : {})), fetch('tts.mp3').then((r) => (r.ok ? r.arrayBuffer() : null))])
    .then(([m, b]) => { aud = m; bin = b; }).catch(() => {});
  const CAP = /[?&]capture/.test(location.search); // ?capture: ghi lại mọi câu cần đọc (window.__cap) để tạo file tiếng
  window.__cap = [];
  window.__demoSrc = (src) => {
    const u = new URL(src, location.href);
    const k = /api\\/tts$/.test(u.pathname) ? 'vi|' + u.searchParams.get('text') : /api\\/say$/.test(u.pathname) ? 'zh|' + u.searchParams.get('w') : null;
    if (!k) return src;
    if (CAP) window.__cap.push(k);
    if (!aud[k] || !bin) return src;
    return (blobs[k] ||= URL.createObjectURL(new Blob([bin.slice(aud[k][0], aud[k][0] + aud[k][1])], { type: 'audio/mpeg' }))); // không có file → lỗi → màn live tự đọc câu đó bằng giọng trình duyệt
  };
  // Lời dẫn chọn ngẫu nhiên theo hạt giống cố định, đặt lại mỗi vòng: vòng nào cũng nói đúng những câu đã tạo sẵn tiếng
  let seed = 1;
  window.__rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  let go; window.__demoGo = new Promise((r) => (go = r));
  window.__demoStart = () => { document.getElementById('demoIntro')?.remove(); try { unlockAudio(); } catch {} go(); };
  class Replay {
    constructor() { this.readyState = 0; Promise.all([REC, window.__demoGo, AUD]).then(([rec]) => this.play(rec)); }
    play(rec) {
      seed = 1; window.__resetBags?.();
      this.readyState = 1; this.onopen && this.onopen();
      // Giống server live (tick trong server.js): rời màn đáp án / vinh danh / nghỉ khi giọng dẫn còn đọc thì dừng bản ghi chờ đọc xong (tối đa 15 giây)
      const t0 = performance.now(); let i = 0, shift = 0, hold = null, scene = null, ph = null;
      const step = () => {
        const now = performance.now() - t0 - shift;
        while (i < rec.length && rec[i][0] <= now) {
          const d = rec[i][1];
          let k = null, p = null;
          if (d.startsWith('{"type":"state"')) { const s = JSON.parse(d); p = s.phase; k = [s.phase, s.game?.no, s.game?.qNo].join('|'); }
          let held = false;
          if (k && scene && k !== scene && /^(question|reveal|podium|break)$/.test(ph)) {
            if (hold == null && this.busy) hold = performance.now();
            if (hold != null) {
              if (this.busy && performance.now() - hold < (ph === 'question' ? 5000 : 15000)) return setTimeout(step, 100);
              shift += performance.now() - hold; hold = null; held = true;
            }
          }
          if (k) { scene = k; ph = p; }
          i++;
          try { this.onmessage && this.onmessage({ data: d }); } catch (e) { console.error(e); }
          if (held) return setTimeout(step, 0); // tính lại mốc thời gian sau khi đã dừng chờ
        }
        if (i >= rec.length) { window.__capDone = true; return setTimeout(() => this.play(rec), 2000); } // hết bản ghi: chạy lại từ đầu
        setTimeout(step, Math.min(200, rec[i][0] - now));
      };
      step();
    }
    send(d) { try { const m = JSON.parse(d); if (m.type === 'voice') this.busy = m.busy; } catch {} } close() {}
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
    <div style="font-size:17px;color:#445;line-height:1.5">Kênh <b>${KENH}</b>: đố từ vựng tiếng Trung trên TikTok LIVE.<br>Người xem trả lời bằng bình luận (A–D, pinyin, nghĩa tiếng Việt).<br>Bản này phát lại một phiên chơi với khán giả ảo.</div>
    <div style="margin-top:22px;display:inline-block;background:#BA2127;color:#fff;font-size:20px;font-weight:800;padding:14px 34px;border-radius:999px">▶ Xem demo (bật tiếng)</div>
  </div></div>`;
  let html = fs.readFileSync(path.join(pub, 'index.html'), 'utf8');
  html = html.replace('<title>Đố từ vựng tiếng Trung · Hanzii</title>', `<title>Demo Hanzii Live · ${KENH}</title>`);
  html = html.replace('<script src="kich-ban.js"></script>', replay + '\n<script src="kich-ban.js"></script>');
  html = html.replace(/<body([^>]*)>/, (m) => m + '\n' + intro);
  // file tiếng tạo sẵn + lời dẫn chọn theo hạt giống (xem đoạn phát lại ở trên)
  const patch = (a, b) => { if (!html.includes(a)) throw new Error('index.html đổi, không vá được: ' + a.slice(0, 50)); html = html.replace(a, b); };
  patch('const mkAudio = (src) => {', 'const mkAudio = (src) => { src = window.__demoSrc ? __demoSrc(src) : src;');
  patch('const bags = {};\n  return (key, list) => {', 'let bags = {}; window.__resetBags = () => { bags = {}; };\n  return (key, list) => {');
  patch('const j = Math.floor(Math.random() * (i + 1)); [b.left[i], b.left[j]]', 'const j = Math.floor(__rnd() * (i + 1)); [b.left[i], b.left[j]]');
  // giọng tạo sẵn
  const tts = path.join(path.dirname(a), 'tts');
  fs.rmSync(path.join(OUT, 'tts'), { recursive: true, force: true });
  if (fs.existsSync(path.join(tts, 'manifest.json'))) {
    const man = JSON.parse(fs.readFileSync(path.join(tts, 'manifest.json'), 'utf8'));
    const idx = {}, parts = [], at = {}; let off = 0;
    for (const [k, f] of Object.entries(man)) {
      if (!(f in at)) { const b = fs.readFileSync(path.join(tts, f)); at[f] = [off, b.length]; parts.push(b); off += b.length; }
      idx[k] = at[f];
    }
    fs.writeFileSync(path.join(OUT, 'tts.mp3'), Buffer.concat(parts));
    fs.writeFileSync(path.join(OUT, 'tts.json'), JSON.stringify(idx));
    console.log(`giọng đọc: ${Object.keys(idx).length} câu, ${(off / 1048576).toFixed(1)} MB`);
  }
  fs.writeFileSync(path.join(OUT, 'index.html'), html);
  const kb = (fs.readdirSync(OUT, { recursive: true }).map((f) => path.join(OUT, f)).filter((f) => fs.statSync(f).isFile()).reduce((s, f) => s + fs.statSync(f).size, 0) / 1024) | 0;
  console.log(`${OUT}: ${keep.length}/${rec.length} tin, ${kb} KB`);
} else if (cmd === 'audio') {
  // node make_demo.js audio <cap.json> <thư mục tts>: tạo file tiếng giọng nữ cho mọi câu đã ghi bằng ?capture
  const edge = require('./edge_tts'), { clean } = require('./tts');
  edge.enable();
  if (!edge.available()) throw new Error('Chưa cài edge-tts: python -m pip install edge-tts');
  const keys = [...new Set(JSON.parse(fs.readFileSync(a, 'utf8')))];
  const DIR = b, MAN = path.join(DIR, 'manifest.json');
  fs.mkdirSync(DIR, { recursive: true });
  const man = fs.existsSync(MAN) ? JSON.parse(fs.readFileSync(MAN, 'utf8')) : {};
  let ok = 0, bad = [];
  (async () => {
    // mỗi lúc 3 câu (gửi hết một lần thì câu xếp hàng cuối bị tính quá giờ)
    const todo = [...keys];
    const one = async (k) => {
      if (man[k] && fs.existsSync(path.join(DIR, man[k]))) return ok++;
      const [lang, ...rest] = k.split('|'), text = rest.join('|');
      try {
        const f = await edge.synth(lang === 'vi' ? clean(text) : text, lang);
        fs.copyFileSync(f, path.join(DIR, path.basename(f)));
        man[k] = path.basename(f); ok++;
        if (ok % 10 === 0) process.stdout.write(`${ok}/${keys.length} `);
      } catch (e) { bad.push(k); }
    };
    await Promise.all([1, 2, 3].map(async () => { while (todo.length) await one(todo.shift()); }));
    fs.writeFileSync(MAN, JSON.stringify(man, null, 1));
    console.log(`\n${DIR}: ${ok}/${keys.length} câu có tiếng${bad.length ? `, lỗi ${bad.length} (chạy lại lệnh để thử tiếp)` : ''}`);
    process.exit(0);
  })();
} else console.log('node make_demo.js rec <cổng> <giây> <file> | build <rec.json> <thư mục ra>');
