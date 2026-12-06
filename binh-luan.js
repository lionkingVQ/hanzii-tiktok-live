// Nhật ký bình luận của game live (người dùng chốt 04/12/2026): ghi NỘI DUNG + TÊN mọi bình luận của người xem thật ra
// data/binh-luan/<ngày>.jsonl để phân tích sau (ai gõ gì, lúc nào, ở game nào; vd tìm người chửi bậy). Khác stats.js (chỉ mã băm
// + loại sự kiện). File có tên người xem nên nằm ngoài git (.gitignore, repo public); file cũ hơn 30 ngày tự xoá lúc server bật.
//
// Mỗi dòng một bình luận { t, u, id, n, x, g, p, q }:
//   t giờ (ms) · u mã người băm, cùng muối và cùng cách với stats.js (data/stats/.salt) → nối được với data/stats/*.jsonl
//   id tên tài khoản TikTok (@…, không có thì bỏ) · n tên hiển thị · x nội dung nguyên văn (tối đa 500 ký tự)
//   g game đang chơi (id khung, null lúc nghỉ, như `s` của stats.js) · p pha (break/question/reveal/teach/podium/outro) · q số câu trong lượt
// Không ghi bot (bots.js) và bình luận thử từ màn điều khiển (test:) ở live thật, giống stats.js. Chạy --sim ghi file sim-…, --tag X ghi X-….
// Ghi gộp mỗi giây (không ghi từng dòng giữa game); xả nốt khi server thoát hoặc nhận SIGTERM (./go_live.sh stop).
//
// Đọc lại: npm run binh-luan -- [ngày | từ-ngày đến-ngày] [--nguoi <chuỗi>] [--tu <chuỗi>] [--game <id>] [--tag <x>] [--sim]
//   --nguoi  khớp tên hiển thị, @tài khoản hoặc mã băm · --tu  khớp nội dung · không phân biệt hoa thường, có dấu hay không ("dm" khớp "đm")
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DIR = path.join(__dirname, 'data', 'binh-luan');
const SALT = path.join(__dirname, 'data', 'stats', '.salt');
const VN = 7 * 3600e3; // giờ Việt Nam
const dayOf = (t) => new Date(t + VN).toISOString().slice(0, 10);
const addDay = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const KEEP_DAYS = 30;
const MAX_LEN = 500;
const FILE_RE = /^(sim-)?(?:(.+)-)?(\d{4}-\d{2}-\d{2})\.jsonl$/;

function loadSalt() {
  try {
    return fs.readFileSync(SALT, 'utf8').trim();
  } catch {
    fs.mkdirSync(path.dirname(SALT), { recursive: true });
    const s = crypto.randomBytes(16).toString('hex');
    fs.writeFileSync(SALT, s);
    return s;
  }
}

// Xoá file (live, chạy thử, mọi tag) có ngày cũ hơn KEEP_DAYS ngày
function prune(now = Date.now()) {
  const limit = dayOf(now - KEEP_DAYS * 864e5);
  for (const n of fs.readdirSync(DIR)) {
    const m = n.match(FILE_RE);
    if (m && m[3] < limit) fs.unlinkSync(path.join(DIR, n));
  }
}

// ---------- ghi ----------
// off: không ghi (cổng chạy thử 25 game, script xuất ảnh: toàn khán giả ảo), cùng điều kiện với stats.js
function create({ sim, tag = '', ctx = () => ({}), off = false }) {
  if (off) return { ghi() {}, flush() {} };
  fs.mkdirSync(DIR, { recursive: true });
  try {
    prune();
  } catch (err) {
    console.warn('Bình luận: không xoá được file cũ', err.message);
  }
  const salt = loadSalt();
  const hash = (uid) => crypto.createHash('sha256').update(salt + uid).digest('base64url').slice(0, 10);
  const prefix = `${sim ? 'sim-' : ''}${tag ? tag + '-' : ''}`;
  let buf = [];
  let bufDay = null;
  let warned = false;
  function flush() {
    if (!buf.length) return;
    const lines = buf.join('\n') + '\n';
    buf = [];
    try {
      fs.appendFileSync(path.join(DIR, `${prefix}${bufDay}.jsonl`), lines);
    } catch (err) {
      if (!warned) console.warn('Bình luận: không ghi được file', err.message);
      warned = true;
    }
  }
  function ghi(user, text) {
    const uid = user?.uid;
    if (uid == null || text == null || user.bot || /^bot:/.test(uid) || (!sim && /^test:/.test(uid))) return; // bot, bình luận thử
    const t = Date.now();
    const d = dayOf(t);
    if (d !== bufDay) flush(); // qua ngày: dòng cũ vào file ngày cũ
    bufDay = d;
    let c = {};
    try {
      c = ctx() || {};
    } catch {}
    buf.push(JSON.stringify({ t, u: hash(String(uid)), ...(user.uniqueId && { id: String(user.uniqueId) }), n: String(user.name ?? ''), x: String(text).slice(0, MAX_LEN), ...c }));
    if (buf.length >= 500) flush();
  }
  setInterval(flush, 1000).unref();
  process.on('exit', flush);
  process.once('SIGTERM', () => (flush(), process.exit(0)));
  // SIGINT chỉ bắt khi chạy tay ở Terminal (Ctrl-C). Chạy dưới go_live (nohup, log ra file) thì không bắt: gắn handler sẽ đè việc
  // bỏ qua SIGINT của tiến trình nền → server thoát rồi bật lại giữa live (xem chú thích SIGTERM ở stats.js).
  if (process.stdout.isTTY) process.once('SIGINT', () => (flush(), process.exit(130)));
  return { ghi, flush };
}

// ---------- đọc (npm run binh-luan) ----------
const fold = (s) => String(s ?? '').toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[̀-ͯ]/g, '');

function load({ sim, from, to, tag }) {
  let names = [];
  try {
    names = fs.readdirSync(DIR);
  } catch {}
  const rows = [];
  for (const n of names) {
    const m = n.match(FILE_RE);
    if (!m || !!m[1] !== !!sim || (tag && m[2] !== tag) || m[3] < from || m[3] > addDay(to, 1)) continue; // file theo ngày lúc ghi: lấy dư 1 ngày
    for (const line of fs.readFileSync(path.join(DIR, n), 'utf8').split('\n')) {
      if (!line) continue;
      try {
        const x = JSON.parse(line);
        const d = dayOf(x.t);
        if (d >= from && d <= to) rows.push({ ...x, tag: m[2] || '' });
      } catch {}
    }
  }
  return rows.sort((a, b) => a.t - b.t);
}

function cli(argv) {
  const has = (k) => argv.includes(`--${k}`);
  const val = (k) => {
    const i = argv.indexOf(`--${k}`);
    return i < 0 ? null : argv[i + 1] ?? '';
  };
  const days = argv.filter((a) => /^\d{4}-\d{2}-\d{2}$/.test(a)).sort();
  const from = days[0] || dayOf(Date.now());
  const to = days[days.length - 1] || from;
  const sim = has('sim');
  const nguoi = val('nguoi') != null ? fold(val('nguoi')) : null;
  const tu = val('tu') != null ? fold(val('tu')) : null;
  const gameId = val('game');
  const all = load({ sim, from, to, tag: val('tag') });
  const range = from === to ? from : `${from} → ${to}`;
  if (!all.length) {
    console.log(`Chưa có bình luận ${sim ? 'chạy thử ' : ''}nào ngày ${range} (thư mục ${path.relative(process.cwd(), DIR) || DIR}).`);
    return;
  }
  const rows = all.filter((r) => (!nguoi || fold(r.n).includes(nguoi) || fold(r.id).includes(nguoi) || r.u === val('nguoi')) && (!tu || fold(r.x).includes(tu)) && (!gameId || r.g === gameId));
  const tags = new Set(all.map((r) => r.tag)).size > 1;
  const hms = (t) => new Date(t + VN).toISOString().slice(11, 19);
  const where = (r) => (r.g ? `${r.g}${r.q ? ' c' + r.q : ''}` : { break: 'nghỉ', outro: 'kết' }[r.p] || r.p || '—');
  let day = null;
  for (const r of rows) {
    const d = dayOf(r.t);
    if (d !== day) {
      day = d;
      console.log(`\n── ${d} ──`);
    }
    const who = `${r.n}${r.id ? ` @${r.id}` : ''}`;
    console.log(`${hms(r.t)}  ${tags ? `[${r.tag || 'live'}] ` : ''}${who.padEnd(28)}  ${where(r).padEnd(12)}  ${String(r.x).replace(/\s*\n\s*/g, ' ⏎ ')}`);
  }
  const loc = nguoi != null || tu != null || gameId ? ` (lọc từ ${all.length})` : '';
  console.log(`\n${rows.length} bình luận${loc} · ${new Set(rows.map((r) => r.u)).size} người · ${range}${sim ? ' · chạy thử' : ''}`);
}

if (require.main === module) cli(process.argv.slice(2));

module.exports = { create, load, DIR };
