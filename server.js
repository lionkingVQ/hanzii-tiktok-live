// Game live TikTok "Đố từ vựng tiếng Trung" cho app Hanzii — người xem gõ đáp án vào bình luận.
// (Fork từ tiktok-live-quiz của Jaemy; remote `upstream` trỏ về repo gốc để kéo bản sửa lỗi.)
//
//   node server.js --sim                 # chạy thử với khán giả ảo, không cần TikTok
//   node server.js --user <tiktok_id>    # đọc chat live thật của @tiktok_id
//
// Màn livestream:  http://localhost:8788/          (khung 1080×1920 cho OBS / LIVE Studio / điện thoại)
// Màn điều khiển:  http://localhost:8788/control   (chỉ mở được từ máy chạy server, hoặc ?key=CONTROL_KEY)
//
// Vòng chơi: nghỉ giữa lượt (luật + bảng vàng) → N câu → vinh danh top 3 → nghỉ → lượt mới …
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const tts = require('./tts');
const enAudio = require('./en_audio');
const dict = require('./dict');
const zh = require('./zh'); // bản Hanzii: pinyin, chữ Hán, nghĩa tiếng Việt
const zhAudio = require('./zh_audio');

const args = process.argv.slice(2);
const arg = (name, def) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return def;
  const v = args[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
};

const PORT = Number(arg('port', process.env.PORT || 8788)); // 8788: không đụng bản Jaemy (8787) nếu chạy chung máy
const TIKTOK_USER = arg('user', null);
const SIM = !!arg('sim', false);
const AUTOSTART = !!arg('autostart', false); // tự bắt đầu lượt đầu sau giờ nghỉ (bản thử nhiều game, không có người bấm); mặc định đứng chờ người dẫn bấm Bắt đầu
const TAG = String(arg('tag', typeof arg('topic') === 'string' ? arg('topic') : '')) // kênh chủ đề: mặc định tag = mã chủ đề (điểm riêng từng kênh)
  .replace(/[^a-z0-9_-]/gi, ''); // chạy nhiều tiến trình thử cùng lúc (gateway.js): mỗi tiến trình ghi file điểm / từ đã hỏi riêng
// Bộ giao diện của kênh (skin.js): troi = Bầu trời, bien = Đại dương; bỏ trống = giao diện thường. Người dùng chốt 04/12/2026 mỗi bản một kênh,
// live nhiều kênh cùng lúc mỗi kênh một giao diện. Bật bằng --skin (hoặc SKIN); đổi được lúc đang chạy trên màn điều khiển (setSkin, có hiệu lực ngay).
// Lựa chọn trên màn điều khiển lưu ở data/giao-dien-<cổng>[-<tag>].json, mỗi server một file: server tự bật lại giữa buổi live vẫn giữ giao diện đó.
// Bật lại với --skin / SKIN KHÁC lúc lưu thì theo cờ mới (người chạy đã đổi ý).
const skin = require('./skin');
const SKIN_ARG = String(arg('skin', process.env.SKIN || ''));
let SKIN = SKIN_ARG;
// Màn chuyển "VỀ ĐÍCH" của bộ giao diện dài gấp đôi chuyển cảnh thường (người dùng chốt 04/12/2026, ~6,5 giây, skins/*.js `fin.total`) → câu / bảng / ván
// về đích cho đồng hồ đứng ít nhất chừng đó (base = số giây đứng sẵn của khung đó, dùng khi không có bộ giao diện), để màn chuyển không ăn vào giờ chơi.
const finWait = (base) => Math.max(base, Math.ceil((skin.SKINS[SKIN]?.fin?.total || 0) / 1000));
if (SKIN && !skin.has(SKIN)) { console.error(`--skin không hợp lệ: "${SKIN}" (chọn ${Object.keys(skin.SKINS).join(' · ')})`); process.exit(1); }
const SKIN_FILE = path.join(__dirname, 'data', `giao-dien-${PORT}${TAG ? '-' + TAG : ''}.json`);
try {
  const saved = JSON.parse(fs.readFileSync(SKIN_FILE, 'utf8'));
  if (saved.arg === SKIN_ARG && (saved.skin === '' || skin.has(saved.skin))) SKIN = saved.skin;
} catch {}
const skinName = (id) => skin.SKINS[id]?.name || 'Thường';
function setSkin(id) {
  id = String(id || '');
  if (id && !skin.has(id)) return false;
  SKIN = id;
  try { fs.mkdirSync(path.dirname(SKIN_FILE), { recursive: true }); fs.writeFileSync(SKIN_FILE, JSON.stringify({ skin: id, arg: SKIN_ARG, at: new Date().toISOString() })); } catch {}
  console.log(`🎨 Giao diện: ${skinName(id)}`);
  return true;
}
// Mở màn điều khiển từ điện thoại cùng Wi-Fi cần khoá; không đặt trong .env thì tự sinh mỗi lần chạy.
// --mute: chạy thử im lặng tuyệt đối (trang live không phát giọng/nhạc/hiệu ứng) — dùng khi đang có phiên live thật trên máy
const MUTE = !!arg('mute', false);
const CONTROL_KEY = process.env.CONTROL_KEY || crypto.randomBytes(4).toString('hex');

// Mức độ theo mức từ vựng trong app (cid = level): 1 Basic · 2 500–650 · 3 650–800 · 4 800+.
// Bản Hanzii: cid = cấp HSK. easy = HSK 1 · mid = HSK 1–2 · hard = HSK 3–4 · top = HSK 5–6
const LEVELS = {
  easy: ['1'],
  mid: ['1', '2'],
  hard: ['3', '4'],
  top: ['5', '6'],
};
// data/exclude.json (tuỳ chọn, tự tạo): [{ "w": "từ" }, …] — từ không muốn đưa lên sóng.
let EXCLUDE = new Set();
try {
  EXCLUDE = new Set(require('./data/exclude.json').map((x) => x.w));
} catch {}
// Bản Hanzii: kho tiếng Trung dựng bằng build_zh.js (--bank-file để đổi)
// --topic <mã>: kênh theo chủ đề (mã trong data/zh/topic/kenh.json, kho dựng bằng node build_zh.js --topic <mã>).
// Tự dùng data/zh/topic/<mã>/bank.json + word.json và --level all; màn live hiện tên chủ đề thay cho "HSK".
const TOPIC_ID = typeof arg('topic') === 'string' ? arg('topic') : '';
let TOPIC = '';
if (TOPIC_ID) {
  const k = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/zh/topic/kenh.json'), 'utf8'))[TOPIC_ID];
  if (!k) { console.error(`Không có kênh chủ đề "${TOPIC_ID}" trong data/zh/topic/kenh.json`); process.exit(1); }
  TOPIC = k.ten;
}
const BANK_FILE = path.resolve(__dirname, String(arg('bank-file', TOPIC_ID ? `data/zh/topic/${TOPIC_ID}/bank.json` : 'data/zh/bank.json')));
const BANK_ALL = JSON.parse(fs.readFileSync(BANK_FILE, 'utf8')).filter((x) => !EXCLUDE.has(x.w));
const bankFor = (level) => (level === 'all' ? BANK_ALL : BANK_ALL.filter((x) => LEVELS[level]?.includes(x.cid)));

// Cấu hình đổi được lúc chạy từ màn điều khiển. Số câu / mức từ áp dụng từ lượt sau.
const clamp = (v, lo, hi, def) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, Math.round(+v))) : def);
const CFG = {
  questions: clamp(arg('questions', 10), 5, 50, 10), // số câu mỗi lượt (mỗi khung chương trình)
  roundSec: clamp(arg('round', 10), 5, 60, 10), // giây mỗi câu (Word, Đố nhanh…). 11/11: người chơi thử thấy 15 giây dài, giảm còn 10
  revealSec: clamp(arg('reveal', 3), 2, 20, 3), // giây dừng giữa 2 câu: hiện đáp án + đọc, rồi chuyển câu
  podiumSec: clamp(arg('podium', 15), 5, 60, 15), // giây màn vinh danh
  breakSec: clamp(arg('break', 25), 5, 180, 25), // giây nghỉ trước lượt mới (25: đủ đọc hết lời giới thiệu luật khung mới, giọng đọc chậm)
  // Giây NGẦM nhận thêm bình luận sau khi đồng hồ trên màn về 0 (xem setPhase). 20/11/2026: người dùng đo màn live TikTok trễ ~4 giây so với server.
  lateSec: clamp(arg('late', 4), 0, 8, 4),
  level: ['easy', 'mid', 'hard', 'top', 'all'].includes(arg('level')) ? arg('level') : TOPIC_ID ? 'all' : 'easy',
  autoNext: true, // tắt = hết vinh danh thì chờ người dẫn bấm "Bắt đầu lượt"
  music: 0.25, // âm lượng nhạc nền 0..1 (0 = tắt)
  voice: true, // giọng đọc câu hỏi / cảm ơn / lời dẫn
  ai: !arg('no-ai', false), // AI "Panda Hanzii" trả lời bình luận (ai.js)
  // mcq = trắc nghiệm: hiện từ tiếng Anh (+ đọc), chọn nghĩa 1–4 bằng bình luận; type = nghe + gõ từ tiếng Anh
  mode: arg('mode') === 'type' ? 'type' : 'mcq',
  // người chơi ảo 🤖 mỗi câu (bots.js), chỉ ở live thật. 12/11/2026 người dùng chốt cần bot để mọi khung chạy được lúc mới mở live
  // → mặc định 6 (tự giảm khi đông người thật, tối thiểu 2). Tên không gắn nhãn trên màn live. Tắt: --bots 0 hoặc kéo thanh trên màn điều khiển.
  bots: clamp(arg('bots', 6), 0, 12, 6),
  // style: quiz = đố liên tục · class = LỚP HỌC: Panda giảng nhóm từ cùng bài (teach) rồi kiểm tra từng từ, gọi tên học sinh,
  // người xem bình luận/vào live được xếp chỗ ngồi trong lớp. Bật: --class hoặc đổi trong màn điều khiển (áp dụng từ lượt sau).
  // program = CHƯƠNG TRÌNH XOAY VÒNG (04/11): mỗi lượt một khung khác nhau (giờ học ↔ giải trí), giữa các khung có vinh danh.
  style: arg('class', false) ? 'class' : arg('quiz', false) ? 'quiz' : 'program',
  teachSec: clamp(arg('teach', 12), 5, 30, 12), // giây giảng mỗi từ
  group: clamp(arg('group', 3), 2, 5, 3), // số từ mỗi nhóm giảng → kiểm tra
};
// Các khung của chương trình xoay vòng. kind: 'học' | 'giải trí' (màn chờ báo "Giờ học" / "Giờ giải trí").
const SEGMENTS = {
  // sec: 15 = giữ nhịp cũ cho Giờ học và 2 khung nghe. 11/11 thời gian mặc định (--round) giảm 15 → 10 cho Word và các khung trắc nghiệm nhanh,
  // người dùng không đổi giờ các khung này.
  class: { icon: '📖', name: 'Giờ học', kind: 'học', rule: 'Panda dạy 3 từ mới rồi kiểm tra, gọi tên từng bạn', sec: 15 },
  quiz: { icon: '⚡', name: 'Đố nhanh', kind: 'giải trí', rule: 'Gõ số 1–4 chọn nghĩa đúng, nhanh nhất +10' },
  reverse: { icon: '🔁', name: 'Chọn từ tiếng Anh', kind: 'học', rule: 'Nhìn nghĩa tiếng Việt, gõ số 1–4 chọn đúng từ tiếng Anh' },
  listen: { icon: '🎧', name: 'Luyện tai', kind: 'học', rule: 'Nghe Panda đọc (không hiện chữ), gõ số 1–4 chọn nghĩa', sec: 15 },
  team: { icon: '🥊', name: 'So găng 2 đội', kind: 'giải trí', rule: 'Gõ tên đội để vào đội · trả lời đúng & tặng quà kéo điểm cho đội' },
  type: { icon: '✍️', name: 'Nghe & gõ chính tả', kind: 'học', rule: 'Nghe đọc + nhìn nghĩa, gõ từ tiếng Anh — gợi ý chữ cái mở dần', sec: 15 },
  // Khung `word` và bốn khung tiếng Trung bên dưới tính điểm riêng: nhanh nhất +10, hạng 2 +5, hạng 3 +3, người đúng sau đó +1.
  word: { icon: '🔤', name: 'Đố Nhanh', kind: 'học', rule: 'Đua máy bay: gõ A, B, C hoặc D, trả lời đúng thì máy bay tăng tốc, nhanh nhất +10 km/h; câu cuối về đích', reveal: 10 },
  // ---- Bản Hanzii (tiếng Trung) ----
  // Word dùng chung khung 'word' (câu làm sẵn data/zh/word-hsk<n>.json): w2m chữ Hán → nghĩa · m2w nghĩa → chữ Hán · py chữ Hán → pinyin đúng.
  // reveal 10 giây (06/12/2026): lời công bố (đáp án, phát âm, nghĩa, tên người đúng) dài 9–12 giây, ngắn hơn thì câu sau đè lên.
  // Ba khung gõ dùng mode 'zhtype' (chấm ở zh.js), khung nghe dùng 'mcq' với 4 chữ Hán. Điểm 10/5/3/1, câu cuối về đích ×2.
  zhpinyin: { icon: '🔤', name: 'Gõ pinyin', kind: 'học', rule: 'Nhìn chữ Hán, gõ pinyin vào bình luận (không cần dấu thanh, sai được gõ lại); chữ cái gợi ý mở dần', sec: 15, total: 10, reveal: 10 },
  zhhanzi: { icon: '✍️', name: 'Viết chữ Hán', kind: 'học', rule: 'Nhìn nghĩa và pinyin, gõ chữ Hán vào bình luận (sai được gõ lại)', sec: 20, total: 8, reveal: 10 },
  zhnghia: { icon: '💬', name: 'Đoán nghĩa', kind: 'giải trí', rule: 'Nhìn chữ Hán, gõ nghĩa tiếng Việt vào bình luận (có dấu hay không dấu đều được)', sec: 15, total: 10, reveal: 10 },
  zhnghe: { icon: '🎧', name: 'Nghe chọn chữ', kind: 'học', rule: 'Nghe đọc, chọn chữ Hán đúng: gõ A, B, C hoặc D', sec: 12, total: 8, reveal: 10 },
};
const ZH_SEGS = ['zhpinyin', 'zhhanzi', 'zhnghia', 'zhnghe'];
// Mặc định = chương trình các kênh Hanzii (word, zhpinyin, zhnghe, zhnghia). Khung xoay vòng theo thứ tự này.
const PROGRAM = String(arg('program-order', 'word,zhpinyin,zhnghe,zhnghia')).split(',').filter((k) => SEGMENTS[k]);
// Số câu mỗi lượt riêng từng khung, vd --seg-total word=20,zhpinyin=10.
// Khung không đặt thì giữ `total` ở SEGMENTS, không có thì theo --questions. Đổi lúc đang chạy: /cmd {"cmd":"config","cfg":{"segTotal":{…}}}.
function setSegTotals(m) {
  for (const [k, n] of Object.entries(m || {})) if (SEGMENTS[k]) SEGMENTS[k].total = clamp(n, 1, 50, SEGMENTS[k].total);
}
setSegTotals(Object.fromEntries(String(arg('seg-total', '')).split(',').map((x) => x.split('=')).filter(([k, n]) => k && n)));
let progIdx = 0;
const segFor = () => (CFG.style === 'program' ? PROGRAM[progIdx % PROGRAM.length] : CFG.style); // khung của lượt KẾ TIẾP
const curSeg = () => (game && phase !== 'break' ? game.seg : segFor());
// fin: chỉ khi lượt có từ 2 câu / bảng (markFinish cũng vậy), để màn giới thiệu không hứa "về đích" ở lượt 1 câu
const segPub = (id) => ({ id, ...SEGMENTS[id], ...(FINISH_SEGS.has(id) && ((SEGMENTS[id].total || CFG.questions) > 1) && { fin: { mult: FINISH_MULT, unit: finUnit(id) } }) });
// So găng: mỗi lượt một cặp đội; gõ tên đội để chọn (không gõ thì tự xếp vào đội ít người hơn khi trả lời đúng/tặng quà)
const TEAM_PAIRS = [
  [['🎧', 'Listening', 'listening|listen|nghe'], ['📖', 'Reading', 'reading|read|đọc|doc']],
  [['☕', 'Cà phê', 'cà phê|ca phe|cafe|coffee'], ['🧋', 'Trà sữa', 'trà sữa|tra sua|milk tea|milktea']],
  [['🐯', 'Hổ', 'hổ|ho|cọp|tiger'], ['🐻', 'Gấu', 'gấu|gau|bear']],
  [['🍓', 'Dâu', 'dâu|dau'], ['🍑', 'Đào', 'đào|dao']],
];
let teamPairNo = 0;
function makeTeams() {
  const pair = TEAM_PAIRS[teamPairNo++ % TEAM_PAIRS.length];
  return pair.map(([icon, name, re], i) => ({ i, icon, name, re: new RegExp(`^\\s*(?:đội|doi|team|vào|vao)?\\s*(?:${re})\\s*[!.~]*$`, 'i'), score: 0, members: new Map() }));
}
function teamOf(user, text) {
  const T = game?.teams;
  if (!T) return null;
  let t = game.teamOf.get(user.uid);
  const chosen = text ? T.find((x) => x.re.test(text)) : null;
  if (chosen && t == null) t = chosen.i; // chọn 1 lần, không đổi phe giữa chừng
  if (t == null) t = T[0].members.size <= T[1].members.size ? 0 : 1;
  game.teamOf.set(user.uid, t);
  const m = upsert(T[t].members, user, { score: 0, gift: 0 });
  if (user.bot) m.bot = true;
  return { team: T[t], m, chosen: !!chosen };
}
const teamPub = (t) => ({ icon: t.icon, name: t.name, score: t.score, n: t.members.size,
  top: [...t.members.values()].sort((a, b) => b.score - a.score).slice(0, 6).map(({ name, avatar, score, gift }) => ({ name, avatar, score, gift: gift > 0 })) });

let BANK = bankFor(CFG.level);
if (!BANK.length) throw new Error(`Kho rỗng với --level ${CFG.level}`);

// ---------- khung 🔤 Word và 🎯 Start or End (mốc 300) ----------
// Word: câu hỏi làm sẵn trong data/word-300.json (build_word_300.js): w2m cho từ chọn nghĩa · m2w cho nghĩa chọn từ · syn đồng nghĩa · ant trái nghĩa.
// Mỗi loại một túi xáo trộn, rút hết túi mới xáo lại; loại câu luân phiên ngẫu nhiên, không lặp loại vừa ra.
// --word-file nhận nhiều file cách nhau dấu phẩy (kênh dưới 450 = word-300 + word-400, kênh 800+ = word-800 + word-900): gộp câu hỏi và danh sách từ
const WORD_FILES = String(arg('word-file', TOPIC_ID ? `data/zh/topic/${TOPIC_ID}/word.json` : 'data/zh/word-hsk1.json,data/zh/word-hsk2.json')).split(',').map((f) => path.resolve(__dirname, f.trim())).filter(Boolean);
let WORDQ = null;
function loadWordQ() {
  if (WORDQ) return WORDQ;
  const ds = WORD_FILES.map((f) => JSON.parse(fs.readFileSync(f, 'utf8')));
  const questions = ds.flatMap((d) => d.questions), seen = new Set(), list = [];
  for (const d of ds) for (const x of d.words) if (!seen.has(x.w)) { seen.add(x.w); list.push(x); }
  const byT = {};
  for (const q of questions) (byT[q.t] ||= []).push(q);
  WORDQ = { byT, bag: {}, last: null, pos: new Map(list.map((x) => [x.w, x.pos])), py: new Map(list.map((x) => [x.w, x.py || ''])), words: list.map((x) => x.w), list };
  console.log(`🔤 Word: ${questions.length} câu từ ${WORD_FILES.map((f) => path.relative(__dirname, f)).join(' + ')} (${Object.entries(byT).map(([t, a]) => `${t} ${a.length}`).join(' · ')})`);
  return WORDQ;
}
const shuffle = (a) => {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
};
function pickWordQ() {
  const W = loadWordQ();
  const types = Object.keys(W.byT);
  const pool = types.length > 1 ? types.filter((x) => x !== W.last) : types;
  const t = pool[Math.floor(Math.random() * pool.length)];
  W.last = t;
  if (!W.bag[t]?.length) W.bag[t] = shuffle(W.byT[t]);
  return W.bag[t].pop();
}
// Khung Word / Start or End: nhanh nhất +10, hạng 2 +5, hạng 3 +3, những người đúng sau đó +1. Khung khác: 10, 8, 6, 4… tối thiểu 3.
const RANK_PTS = [10, 5, 3];
const ptsFor = (seg, rank) => ([...ZH_SEGS, 'word'].includes(seg) ? RANK_PTS[rank] ?? 1 : Math.max(3, 10 - 2 * rank));


// ---------- chuẩn hoá đáp án ----------
const norm = (s) => String(s || '').toLowerCase().normalize('NFC').replace(/[\s\-'’.,!?~"]/g, '');


// ---------- trạng thái ----------
// Điểm cả ngày (bảng vàng): uid -> {uid, name, avatar, score, correct, wins}
const scores = new Map();
const boosts = new Map(); // uid -> số câu còn được x2 (từ quà), giữ qua các lượt
let phase = null; // 'break' | 'question' | 'reveal' | 'podium'
let timer = { startedAt: 0, endsAt: null }; // endsAt null = chờ người dẫn
let pausedAt = null;
let round = null; // câu hiện tại
let game = null; // lượt hiện tại / vừa xong
let gameNo = 0;
let podium = null; // kết quả lượt vừa xong (màn vinh danh)
let prev = null;
let outro = null; // màn cảm ơn cuối phiên: khi bật thì đứng yên
const sessionGifters = new Map();
let questionsTotal = 0;
let correctTotal = 0;
let sessionStart = Date.now();
let viewers = 0;
const controlFeed = []; // mọi bình luận/quà cho màn điều khiển
const tiktok = { mode: SIM ? 'sim' : TIKTOK_USER ? 'tiktok' : 'none', user: TIKTOK_USER, connected: false, roomId: null, error: null };
// Thống kê (stats.js): ghi bình luận / quà / like / follow / share / người vào kèm game, pha, số người xem lúc đó → trang /stats.
// Không ghi khi chạy sau cổng thử 25 game (gateway.js) hoặc có --no-stats (script xuất ảnh): toàn khán giả ảo, file phình nhanh.
const stats = require('./stats').create({
  sim: SIM, tag: TAG, program: PROGRAM, off: !!process.env.GATEWAY_TOKEN || !!arg('no-stats', false),
  ctx: () => ({ s: game && phase !== 'break' ? game.seg : null, p: outro ? 'outro' : phase, g: game?.no || 0, q: game?.qNo || 0, v: viewers, c: SIM || tiktok.connected ? 1 : 0 }),
  room: () => tiktok.roomId,
});
// Nhật ký bình luận (binh-luan.js): nội dung + tên mọi bình luận người thật → data/binh-luan/ (người dùng chốt 04/12/2026, tự xoá sau 30 ngày)
const binhLuan = require('./binh-luan').create({
  sim: SIM, tag: TAG, off: !!process.env.GATEWAY_TOKEN || !!arg('no-stats', false),
  ctx: () => ({ g: game && phase !== 'break' ? game.seg : null, p: outro ? 'outro' : phase, q: game?.qNo || 0 }),
});

// Chạy thử (--sim) ghi file riêng để điểm ảo không lẫn vào bảng điểm live thật.
const SCORE_FILE = path.join(__dirname, 'data', `scores-${SIM ? 'sim-' : ''}${TAG ? TAG + '-' : ''}${new Date().toISOString().slice(0, 10)}.json`);
try {
  for (const s of JSON.parse(fs.readFileSync(SCORE_FILE, 'utf8'))) scores.set(s.uid, { wins: 0, ...s });
  console.log(`Nạp ${scores.size} người chơi từ ${path.basename(SCORE_FILE)}`);
} catch {}

function saveScores() {
  fs.writeFile(SCORE_FILE, JSON.stringify([...scores.values()]), () => {});
}

// Từ đã hỏi được ghi ra file → không lặp lại giữa các lần chạy server. Chỉ khi đã hỏi hết kho của mức đang chọn
// mới quay vòng lại (mức easy 3,6k từ ≈ 146 lượt × 25 câu). Chạy thử --sim ghi file riêng để không ăn vào kho live.
const USED_FILE = path.join(__dirname, 'data', `used-words${SIM ? '-sim' : ''}${TAG ? '-' + TAG : ''}.json`);
let used = new Set();
try {
  used = new Set(JSON.parse(fs.readFileSync(USED_FILE, 'utf8')));
  console.log(`Đã hỏi ${used.size} từ ở các lần trước (${path.basename(USED_FILE)}) — bỏ qua các từ này`);
} catch {}
const saveUsed = () => fs.writeFile(USED_FILE, JSON.stringify([...used]), () => {});

// Nghe & gõ chính tả: 1 từ đơn 3–10 chữ (cụm từ có dấu cách khó gõ cho đúng)
const typeOK = (x) => /^[a-z]{3,10}$/i.test(x.w);
function pickWord(pred) {
  if (pred) {
    const p = BANK.filter((x) => !used.has(x.w) && pred(x));
    if (p.length) {
      const w = p[Math.floor(Math.random() * p.length)];
      used.add(w.w);
      saveUsed();
      return w;
    }
  }
  let pool = BANK.filter((x) => !used.has(x.w));
  if (!pool.length) {
    // Hết sạch kho mức này: xoá các từ của mức này khỏi danh sách đã hỏi rồi quay vòng
    console.log(`Đã hỏi hết ${BANK.length} từ mức ${CFG.level} → bắt đầu vòng mới`);
    for (const x of BANK) used.delete(x.w);
    pool = BANK;
  }
  const w = pool[Math.floor(Math.random() * pool.length)];
  used.add(w.w);
  saveUsed();
  return w;
}

// ---------- Lớp học ----------
const SEATS = 24; // 6 cột × 4 hàng
const seats = new Map(); // uid -> {uid, name, avatar, bot, idx, lastAt, stars}
function seat(user) {
  if (CFG.style === 'quiz' || !user?.uid) return null;
  let st = seats.get(user.uid);
  if (st) {
    st.lastAt = Date.now();
    st.name = user.name;
    if (user.avatar) st.avatar = user.avatar;
    return st;
  }
  const taken = new Set([...seats.values()].map((x) => x.idx));
  let idx = [...Array(SEATS).keys()].find((i) => !taken.has(i));
  if (idx == null) {
    // lớp đầy: mời bạn ảo trước, rồi người lâu không nói gì ra về nhường chỗ (người thật mới không bao giờ phải đứng)
    const out = [...seats.values()].sort((a, b) => (b.bot ? 1 : 0) - (a.bot ? 1 : 0) || a.lastAt - b.lastAt)[0];
    if (!user.bot || out.bot) {
      seats.delete(out.uid);
      idx = out.idx;
    } else return null;
  }
  st = { uid: user.uid, name: user.name, avatar: user.avatar || '', bot: !!user.bot, idx, lastAt: Date.now(), stars: 0 };
  seats.set(user.uid, st);
  return st;
}
const seatList = () => [...seats.values()].map(({ name, avatar, idx, stars, uid }) => ({ name, avatar, idx, stars, called: round?.called?.uid === uid }));
function pickGroup(n) {
  const fresh = BANK.filter((x) => !used.has(x.w));
  if (fresh.length < n) for (const x of BANK) used.delete(x.w);
  const first = pickWord();
  // cùng khoá + cùng bài → nhóm từ cùng chủ đề như một bài học thật
  const mates = BANK.filter((x) => !used.has(x.w) && x.cid === first.cid && x.lesson === first.lesson).sort(() => Math.random() - 0.5);
  const out = [first];
  for (const x of mates) {
    if (out.length >= n) break;
    used.add(x.w);
    out.push(x);
  }
  while (out.length < n) out.push(pickWord());
  saveUsed();
  return out;
}
// Gọi tên: ưu tiên người thật vừa hoạt động (3 phút) và lâu chưa được gọi; không có ai thì gọi một bạn ảo đang ngồi.
const lastCalled = new Map();
function pickCalled() {
  const list = [...seats.values()];
  const real = list.filter((x) => !x.bot && Date.now() - x.lastAt < 180000);
  const pool = real.length ? real : list.filter((x) => x.bot);
  if (!pool.length) return null;
  pool.sort((a, b) => (lastCalled.get(a.uid) || 0) - (lastCalled.get(b.uid) || 0) || Math.random() - 0.5);
  const c = pool[Math.floor(Math.random() * Math.min(2, pool.length))];
  lastCalled.set(c.uid, Date.now());
  return { uid: c.uid, name: c.name, avatar: c.avatar, bot: c.bot };
}

function upsert(map, user, extra) {
  let p = map.get(user.uid);
  if (!p) {
    p = { uid: user.uid, name: user.name, avatar: user.avatar, ...extra, ...(user.bot && { bot: true }) }; // bot: màn điều khiển đánh 🤖
    map.set(user.uid, p);
  }
  p.name = user.name || p.name;
  if (user.avatar) p.avatar = user.avatar;
  return p;
}
const dayPlayer = (u) => upsert(scores, u, { score: 0, correct: 0, wins: 0 });
const gamePlayer = (u) => upsert(game.players, u, { score: 0, correct: 0, first: 0 });

const pub = ({ name, avatar, score, correct, wins, first, uid, bot }) => ({ name, avatar, score, correct, wins, first, x2: boosts.get(uid) || 0, ...(bot && { bot: true }) });
const ranked = (map) => [...map.values()].sort((a, b) => b.score - a.score || b.correct - a.correct);
const dayBoard = (n = 8) => ranked(scores).slice(0, n).map(pub);
const gameBoard = (n = 8) => (game ? ranked(game.players).slice(0, n).map(pub) : []);
// Khung Word = đua phi cơ (người dùng chốt 20/11/2026): điểm giữ nguyên cách tính, màn live ghi kèm "km/h" và vẽ mỗi người một phi cơ,
// khoảng cách giữa các phi cơ theo điểm. Chỉ hiện ai TRÊN RACE_MIN điểm, tối đa RACE_MAX chiếc, người thật được ưu tiên chỗ trước bot.
// ok (chỉ gửi khi công bố): câu này trả lời đúng hay không (sai hoặc bỏ câu = hỏng động cơ, chỉ là hình ảnh, không trừ điểm) · fast: người thật đúng nhanh nhất.
const RACE_MIN = 2, RACE_MAX = 20, RACE_FINAL_GRACE = 4;
function raceState(rev) {
  const all = ranked(game.players).filter((p) => p.score > RACE_MIN);
  const list = [...all.filter((p) => !p.bot), ...all.filter((p) => p.bot)].slice(0, RACE_MAX).sort((a, b) => b.score - a.score || b.correct - a.correct);
  const ok = new Set(round.winners);
  return { no: game.qNo, total: game.total, final: !!round.final, more: all.length - list.length,
    planes: list.map((p) => ({ name: p.name, avatar: p.avatar || '', score: p.score, ...(boosts.get(p.uid) && { x2: true }), ...(p.bot && { bot: true }),
      ...(rev && { ok: ok.has(p.uid), ...(round.fastUid === p.uid && { fast: true }) }) })) };
}

const now = () => pausedAt || Date.now();
// Mức gợi ý theo thời gian: 0 = ô trống (biết số chữ cái), 1 = hiện chữ cái đầu, 2 = mở thêm 1 chữ.
function hintLevel() {
  const t = (now() - timer.startedAt) / (timer.endsAt - timer.startedAt);
  return t >= 0.7 ? 2 : t >= 0.35 ? 1 : 0;
}

function slots(level) {
  return [...round.word.w].map((ch, i) => {
    if (phase === 'reveal') return { ch, kind: 'full' };
    if ((level >= 1 && i === 0) || (level >= 2 && i === round.openIdx)) return { ch, kind: 'cho' };
    return { ch: '', kind: 'empty' };
  });
}

// Phát âm tiếng Anh: server lấy từ dịch vụ đọc của Migii (audio.eupgroup.net, cùng dịch vụ app dùng) rồi lưu cache
// ở data/en-audio/ — xem /api/say bên dưới. Lỗi thì trang tự đọc bằng giọng tiếng Anh của trình duyệt.
const audioUrl = (w) => `api/say?w=${encodeURIComponent(w)}`;
// Phiên bản giao diện (giờ sửa file trang): màn live thấy đổi thì tự tải lại lúc nghỉ giữa khung, khỏi chạy bản trang cũ sau khi sửa code
let UI_VER = { t: 0, v: '' };
function uiVer() {
  const n = Date.now();
  if (n - UI_VER.t > 2000) UI_VER = { t: n, v: ['index.html', 'theme-light.css'].map((f) => { try { return Math.round(fs.statSync(path.join(__dirname, 'public', f)).mtimeMs); } catch { return 0; } }).join('.') };
  return UI_VER.v;
}
const gameInfo = () => game && { no: game.no, qNo: game.qNo, total: game.total };

function outroState() {
  return {
    type: 'state',
    phase: 'outro',
    top: dayBoard(3),
    gifters: [...sessionGifters.values()].sort((a, b) => b.diamonds - a.diamonds).slice(0, 8),
    stats: { games: gameNo, rounds: questionsTotal, players: scores.size, correct: correctTotal, minutes: Math.round((Date.now() - sessionStart) / 60000) },
    next: outro.next || '',
  };
}

// Trạng thái gửi màn livestream — KHÔNG bao giờ chứa đáp án khi đang hỏi.
function publicState() {
  if (outro) return { ...outroState(), skin: SKIN };
  if (!phase) return { type: 'state', phase: 'idle', skin: SKIN, topic: TOPIC };
  const s = {
    type: 'state',
    topic: TOPIC, // tên chủ đề của kênh chủ đề ('' = kênh HSK)
    skin: SKIN, // bộ giao diện đang chọn (màn live tự thay khi giá trị này đổi)
    ui: uiVer(),
    phase,
    paused: !!pausedAt,
    startedAt: timer.startedAt,
    endsAt: timer.endsAt == null ? null : timer.endsAt - (phase === 'question' && round?.late ? round.late * 1000 : 0), // Thế chữ: giấu 3 giây chờ bình luận tới muộn
    pausedAt,
    now: Date.now(),
    game: gameInfo(),
    nextGame: gameNo + 1,
    cfg: { questions: CFG.questions, roundSec: CFG.roundSec, music: CFG.music, voice: CFG.voice, neu: tts.enabled, neuVoice: tts.VOICE, mode: CFG.mode, style: CFG.style, teachSec: CFG.teachSec, ...(MUTE && { mute: true }) },
    seg: segPub(curSeg()),
    next: segPub(segFor()),
    program: CFG.style === 'program' ? PROGRAM.map((k) => ({ id: k, icon: SEGMENTS[k].icon, name: SEGMENTS[k].name })) : null,
    players: phase === 'break' ? scores.size : game?.players.size || 0,
    viewers,
    live: tiktok.mode === 'sim' ? 'sim' : tiktok.connected ? 'live' : 'off',
  };
  if (curSeg() === 'class') s.seats = seatList();
  if (game?.teams && phase !== 'break') s.teams = game.teams.map(teamPub);
  if (phase === 'break') {
    s.board = dayBoard(3);
  } else if (phase === 'teach') {
    const L = game.lesson;
    const x = L.words[L.i];
    s.lesson = { title: `${x.course} · ${x.lesson}`, course: x.course, i: L.i, n: L.words.length, w: x.w, r: x.r, m: x.m, pos: x.pos, ex: x.ex, exm: x.exm,
      audio: audioUrl(x.w), done: L.words.slice(0, L.i).map((y) => ({ w: y.w, m: y.m })) };
    s.board = gameBoard();
  } else if (phase === 'podium') {
    s.podium = podium;
  } else {
    const rev = phase === 'reveal';
    // chặng về đích dùng chung (markFinish): first = câu mở màn chuyển, unit = "Câu" / "Bảng" / "Hàng" cho thanh trên và màn chuyển
    if (round.fin) s.fin = { mult: round.mult, first: !!round.finGrace, unit: finUnit(game.seg) };
    if (round.mode === 'mcq') {
      // Từ tiếng Anh + phiên âm hiện NGAY (đáp án là nghĩa). Câu "nghe": giấu chữ/phiên âm tới lúc công bố.
      const showWord = rev || !round.listen;
      s.q = {
        mode: 'mcq',
        listen: round.listen,
        rev: !!round.rev,
        mean: round.rev ? round.word.m : undefined,
        w: showWord && (!round.rev || rev) ? round.word.w : null,
        r: showWord ? round.word.r : null,
        pos: showWord && !round.rev ? round.word.pos : null,
        audio: audioUrl(round.word.w),
        options: round.options,
        answer: rev ? round.answerIdx : null,
        votes: rev ? round.votes : null,
        m: rev || round.rev ? round.word.m : null,
        // khung Word: đáp án hiện A–D; wq.t = w2m | m2w | syn | ant; ansAudio = phát âm đáp án (khi công bố)
        ...(round.wq && { wq: round.wq, ansAudio: rev && ['m2w', 'zhnghe'].includes(round.wq.t) ? audioUrl(round.options[round.answerIdx]) : rev && round.wq.t === 'py' ? audioUrl(round.word.w) : null }),
      };
      s.winners = round.winners.length;
      s.answered = round.answered.size;
      if (round.called) s.called = { name: round.called.name, avatar: round.called.avatar, result: rev ? round.called.result || 'none' : null };
      if (round.right) s.right = rev ? round.right : null; // tên người đúng (lớp học: tô xanh bàn)
      if (rev) s.wrongNames = round.feed.filter((f) => f.choice && !f.ok).map((f) => f.name);
      if (game.seg === 'word') s.race = raceState(rev);
      s.prev = prev;
      s.board = gameBoard();
      s.feed = round.feed.slice(-12);
      return s;
    }
    if (round.mode === 'zhtype') {
      // Khung gõ tiếng Trung: lúc hỏi chỉ gửi phần đề (chữ Hán / pinyin / nghĩa tuỳ khung), đáp án đủ gửi khi công bố
      const Z = round.zh, x = Z.x;
      s.q = { mode: 'zhtype', kind: Z.kind, n: [...x.w].length, slots: zhSlots(rev), audio: audioUrl(x.w), pos: x.pos || '',
        hz: Z.kind !== 'hanzi' || rev ? x.w : null, py: Z.kind !== 'pinyin' || rev ? x.r : null, m: Z.kind !== 'nghia' || rev ? x.m : null, vi: rev ? x.vi : null };
      s.winners = round.winners.length;
      s.prev = prev;
      s.board = gameBoard();
      s.feed = round.feed.slice(-12);
      return s;
    }
    s.q = {
      mode: 'type',
      m: round.word.m,
      pos: round.word.pos,
      course: round.word.course,
      slots: slots(hintLevel()),
      r: rev ? round.word.r : null,
      w: rev ? round.word.w : null,
      audio: audioUrl(round.word.w), // nghe & gõ: phát âm ngay từ đầu câu
    };
    s.winners = round.winners.length;
    s.prev = prev;
    s.board = gameBoard();
    s.feed = round.feed.slice(-12);
  }
  return s;
}

// Trạng thái cho màn điều khiển: có đáp án, cấu hình, trạng thái kết nối, bảng đầy đủ.
function controlState() {
  return {
    type: 'control',
    skin: SKIN, skins: [{ id: '', name: skinName('') }, ...Object.keys(skin.SKINS).map((id) => ({ id, name: skinName(id) }))],
    phase: outro ? 'outro' : phase,
    paused: !!pausedAt,
    startedAt: timer.startedAt,
    endsAt: timer.endsAt == null ? null : timer.endsAt - (phase === 'question' && round?.late ? round.late * 1000 : 0), // Thế chữ: giấu 3 giây chờ bình luận tới muộn
    pausedAt,
    now: Date.now(),
    game: gameInfo(),
    gameNo,
    answer: round && (phase === 'question' || phase === 'reveal')
      ? { ...round.word, winners: round.winners.length, hint: phase === 'question' && round.mode === 'type' ? hintLevel() : 2,
          mode: round.mode, options: round.options, answerIdx: round.answerIdx, votes: round.votes, listen: round.listen, answered: round.answered.size, called: round.called,
          wq: round.wq, demo: round.demo }
      : null,
    lesson: phase === 'teach' && game?.lesson ? (({ words, i }) => ({ i, n: words.length, w: words[i].w, m: words[i].m, title: words[i].lesson }))(game.lesson) : null,
    cfg: CFG,
    seg: segPub(curSeg()),
    next: segPub(segFor()),
    program: PROGRAM,
    teams: game?.teams ? game.teams.map(teamPub) : null,
    bankSize: BANK.length,
    bankLeft: BANK.filter((x) => !used.has(x.w)).length,
    tts: { enabled: tts.enabled, voice: tts.VOICE },
    ai: { ready: ai.ready, model: ai.model, enabled: CFG.ai, ...ai.stats },
    tiktok,
    viewers,
    gameBoard: gameBoard(15),
    dayBoard: dayBoard(15),
    dayPlayers: scores.size,
    podium,
    outroNext: outro?.next ?? null,
    feed: controlFeed.slice(-40),
    stats: { games: gameNo, questions: questionsTotal, correct: correctTotal, minutes: Math.round((Date.now() - sessionStart) / 60000) },
  };
}

function push() {
  broadcast(publicState());
  sendControl();
}

// ---------- vòng chơi ----------
function setPhase(p, sec) {
  phase = p;
  pausedAt = null;
  const t = Date.now();
  timer = { startedAt: t, endsAt: sec == null ? null : t + sec * 1000 };
  // Chốt đáp án trễ (20/11/2026): màn live TikTok trễ ~4 giây so với server, nên người xem thấy câu hỏi muộn và gõ ở giây cuối thì bình luận
  // tới server khi câu đã công bố → mất. Mọi câu có đếm giờ: server nhận thêm CFG.lateSec giây; màn live nhận endsAt đã trừ round.late
  // (publicState) nên đồng hồ vẫn về 0 đúng giờ rồi mới công bố. Thế chữ có nhịp riêng (CHAIN_LATE trong chainClock).
  if (p === 'question' && sec != null && round && CFG.lateSec > 0) {
    round.late = CFG.lateSec;
    timer.endsAt += CFG.lateSec * 1000;
  }
  if (p === 'question') markFinish();
  stats.rec('phase');
}

// ---------- chặng VỀ ĐÍCH dùng chung ----------
// Người dùng 20/11/2026: mọi game đều phải có chặng về đích màu đỏ. Word (đua phi cơ), Bricky (bảng cuối), Thế chữ (ván tăng tốc),
// Thêm bớt 1 chữ (3 câu cuối) có cách riêng; các khung trong FINISH_SEGS dùng chung luật này: câu / bảng CUỐI của lượt là về đích:
// màn chuyển Ninja đỏ "VỀ ĐÍCH" + giao diện lửa (#stage.fire), mọi điểm ×FINISH_MULT (kể cả quà x2 thì nhân tiếp), đồng hồ đứng
// FINISH_GRACE giây cho màn chuyển (round.finGrace; bots.js / sim.js chờ hết rồi mới gõ). Giải ô chữ: về đích = hàng cuối, hoặc vòng
// đoán từ khoá cuối nếu có (từ khoá lúc đó +100). Màn chuyển chạy một lần mỗi lượt (game.finShown), "Đổi từ khác" không chạy lại.
// Gắn ở setPhase('question') ngay sau khi câu mới vừa dựng xong (round.fin chưa đặt), trước push() / bot / mô phỏng.
const FINISH_SEGS = new Set([...ZH_SEGS]);
const FINISH_MULT = 2, FINISH_GRACE = 4;
function markFinish() {
  if (!round || !game || round.fin !== undefined || !FINISH_SEGS.has(game.seg) || CFG.style !== 'program') return;
  round.fin = game.total > 1 && game.qNo >= game.total;
  if (!round.fin) return;
  round.mult = FINISH_MULT;
  if (!game.finShown) {
    game.finShown = true;
    round.finGrace = finWait(FINISH_GRACE); // màn live: chưa tới startedAt thì đồng hồ đứng ở mức đầy
    timer.startedAt += round.finGrace * 1000;
    if (timer.endsAt != null) timer.endsAt += round.finGrace * 1000;
  }
}
const finUnit = () => 'Câu';

// hold = đứng ở màn chờ tới khi người dẫn bấm Bắt đầu (lúc mới bật server và sau "Chơi lại từ đầu")
let holdBreak = false;
function startBreak(hold = false) {
  round = null;
  holdBreak = hold;
  setPhase('break', CFG.autoNext && !hold ? CFG.breakSec : null);
  push();
}

function startGame() {
  BANK = bankFor(CFG.level);
  gameNo++;
  const seg = segFor();
  if (CFG.style === 'program') progIdx++;
  game = { no: gameNo, seg, total: SEGMENTS[seg]?.total || CFG.questions, qNo: 0, players: new Map(), gifters: new Map(), correct: 0, startedAt: Date.now() };
  if (seg === 'team') {
    game.teams = makeTeams();
    game.teamOf = new Map();
  }
  podium = null;
  prev = null;
  console.log(`▶ Lượt ${gameNo}: ${game.total} câu · ${SEGMENTS[seg]?.sec || CFG.roundSec}s/câu · mức ${CFG.level} · ${SEGMENTS[seg]?.icon || ''} ${SEGMENTS[seg]?.name || seg}`);
  stats.rec('game', { s: seg, n: game.total });
  if (seg === 'class') {
    game.style = 'class';
    if (!SIM && CFG.bots > 0) {
      const names = bots.names().sort(() => Math.random() - 0.5).slice(0, CFG.bots);
      for (const n of names) seat({ uid: `bot:${n}`, name: n, avatar: '', bot: true });
    }
    return startTeach();
  }
  startQuestion();
}

// Lớp học: giảng một nhóm từ (mỗi từ teachSec giây) rồi kiểm tra lần lượt các từ vừa học.
function startTeach() {
  const n = Math.min(CFG.group, game.total - game.qNo);
  if (n <= 0) return endGame();
  game.lesson = { words: pickGroup(n), i: 0 };
  round = null;
  setPhase('teach', CFG.teachSec);
  push();
}

// Tỉ lệ câu 🎧 nghe (giấu chữ). User bỏ 04/11 → 0; bật lại: --listen 0.3
const LISTEN_RATE = Math.min(1, Math.max(0, Number(arg('listen', 0)) || 0));

// 4 lựa chọn nghĩa: 1 đúng + 3 nhiễu (ưu tiên cùng từ loại + cùng mức, nghĩa khác hẳn, độ dài gần giống)
const nkey = (m) => String(m).toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}]/gu, '');
function makeOptions(word) {
  const seen = new Set([nkey(word.m)]);
  const pool = BANK.filter((x) => x.w !== word.w && !seen.has(nkey(x.m)));
  const same = pool.filter((x) => x.cid === word.cid && Math.abs(x.m.length - word.m.length) <= 10);
  const samePos = word.pos ? same.filter((x) => x.pos === word.pos) : [];
  const out = [];
  for (const src of [samePos, same, pool]) {
    for (let i = 0; i < 60 && out.length < 3; i++) {
      const x = src[Math.floor(Math.random() * src.length)];
      if (!x || seen.has(nkey(x.m))) continue;
      seen.add(nkey(x.m));
      out.push(x.m);
    }
  }
  const options = [word.m, ...out].map((m) => m.charAt(0).toUpperCase() + m.slice(1));
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return { options, answerIdx: options.findIndex((m) => nkey(m) === nkey(word.m)) };
}

// Chọn từ tiếng Anh: hiện nghĩa, 4 lựa chọn là 4 từ tiếng Anh (1 đúng + 3 nhiễu cùng từ loại/mức, nghĩa khác, độ dài gần giống)
function makeOptionsRev(word) {
  const seenW = new Set([word.w]), seenM = new Set([nkey(word.m)]);
  const pool = BANK.filter((x) => x.w !== word.w && !seenM.has(nkey(x.m)));
  const same = pool.filter((x) => x.cid === word.cid && Math.abs(x.w.length - word.w.length) <= 3);
  const samePos = word.pos ? same.filter((x) => x.pos === word.pos) : [];
  const out = [];
  for (const src of [samePos, same, pool]) {
    for (let i = 0; i < 60 && out.length < 3; i++) {
      const x = src[Math.floor(Math.random() * src.length)];
      if (!x || seenW.has(x.w) || seenM.has(nkey(x.m))) continue;
      seenW.add(x.w); seenM.add(nkey(x.m));
      out.push(x.w);
    }
  }
  const options = [word.w, ...out].sort(() => Math.random() - 0.5);
  return { options, answerIdx: options.indexOf(word.w) };
}

// Khung Word: câu làm sẵn, trả lời A–D. round.mode vẫn là 'mcq' nên chấm điểm, mô phỏng, bot dùng lại phần trắc nghiệm có sẵn.
function startWordQuestion() {
  const W = loadWordQ();
  const q = pickWordQ();
  game.qNo++;
  questionsTotal++;
  // m2w: đề là nghĩa tiếng Việt (round.rev như khung "Chọn từ tiếng Anh"); w2m/syn/ant: đề là từ tiếng Anh
  // Bản Hanzii: py = chữ Hán → chọn pinyin đúng (không hiện pinyin lúc hỏi); w2m / m2w hiện pinyin của chữ Hán
  const word =
    q.t === 'py' ? { w: q.q, m: W.list.find((x) => x.w === q.q)?.vi?.[0] || '', r: '', pos: W.pos.get(q.q) || '', py: q.a }
    : q.t === 'm2w' ? { w: q.a, m: q.q, r: W.py.get(q.a) || '', pos: W.pos.get(q.a) || '' }
    : q.t === 'w2m' ? { w: q.q, m: q.a, r: W.py.get(q.q) || '', pos: W.pos.get(q.q) || '' }
    : { w: q.q, m: `${q.a} (${q.t === 'syn' ? 'đồng nghĩa' : 'trái nghĩa'})`, r: '', pos: '' };
  const cap = (s) => (q.t === 'w2m' ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  if (q.t === 'py') word.py = q.a; // đáp án tiếng Việt viết hoa chữ đầu như các khung khác
  const options = shuffle([q.a, ...q.d]).map(cap);
  round = { word, sec: CFG.roundSec, winners: [], realWinners: 0, answered: new Set(), feed: [], lastHint: 0, mode: 'mcq',
    options, answerIdx: options.indexOf(cap(q.a)), votes: [0, 0, 0, 0], rev: q.t === 'm2w', listen: false, wq: { t: q.t }, secret: cap(q.a),
    final: game.total > 1 && game.qNo >= game.total }; // câu cuối của lượt = chặng về đích
  setPhase('question', CFG.roundSec);
  if (round.final) { timer.startedAt += finWait(RACE_FINAL_GRACE) * 1000; timer.endsAt += finWait(RACE_FINAL_GRACE) * 1000; } // đồng hồ đứng trong lúc chạy màn chuyển "VỀ ĐÍCH"
  push();
  sim?.onQuestion(round);
  botsAsk(round);
}


 // bảng cuối đang đứng đồng hồ: tỉ lệ âm → 0


// ---------- Khung tiếng Trung (bản Hanzii) ----------
// Gõ pinyin / Viết chữ Hán / Đoán nghĩa: round.word.w = đáp án người xem gõ (bot và khán giả ảo gõ đúng chuỗi này), round.zh.x = từ trong kho.
function startZhQuestion() {
  const seg = game.seg, S = SEGMENTS[seg], kind = seg.slice(2);
  const x = pickWord(kind === 'hanzi' ? (y) => [...y.w].length <= 4 : null);
  game.qNo++;
  questionsTotal++;
  const ans = kind === 'pinyin' ? zh.toneless(x.r) : kind === 'hanzi' ? x.w : x.m;
  round = { word: { w: ans, m: x.m, r: x.r, pos: x.pos || '' }, sec: S.sec, winners: [], realWinners: 0, answered: new Set(), feed: [], lastHint: 0,
    mode: 'zhtype', zh: { kind, x }, demo: ans };
  setPhase('question', S.sec);
  push();
  sim?.onQuestion(round);
  botsAsk(round);
}
// Nghe chọn chữ: phát âm, 4 chữ Hán cùng số chữ, không đồng âm (bỏ dấu thanh) với đáp án
function startZhNgheQuestion() {
  const x = pickWord(), S = SEGMENTS.zhnghe, n = [...x.w].length, tl = zh.toneless(x.r);
  const ok = (y) => y.w !== x.w && zh.toneless(y.r) !== tl;
  const others = [];
  for (const src of [shuffle(BANK_ALL.filter((y) => ok(y) && [...y.w].length === n)), shuffle(BANK_ALL.filter(ok))])
    for (const y of src) if (others.length < 3 && !others.includes(y.w)) others.push(y.w);
  const options = shuffle([x.w, ...others]);
  game.qNo++;
  questionsTotal++;
  round = { word: { w: x.w, m: x.m, r: x.r, pos: x.pos || '' }, sec: S.sec, winners: [], realWinners: 0, answered: new Set(), feed: [], lastHint: 0, mode: 'mcq',
    options, answerIdx: options.indexOf(x.w), votes: [0, 0, 0, 0], rev: false, listen: true, wq: { t: 'zhnghe' }, secret: x.w };
  setPhase('question', S.sec);
  push();
  sim?.onQuestion(round);
  botsAsk(round);
}
// Ô gợi ý của khung gõ (định dạng như Đoán emoji: mảng từ, mỗi từ là mảng ô { ch, kind }): 35% thời gian mở chữ đầu, 70% mở thêm
function zhSlots(rev) {
  const Z = round.zh, x = Z.x, lv = rev ? 3 : hintLevel();
  const open = (words, k) => words.map((w) => [...w].map((ch, i) => (rev ? { ch, kind: 'full' } : i < k ? { ch, kind: 'cho' } : { ch: '', kind: 'empty' })));
  if (Z.kind === 'pinyin') return rev ? open(zh.syllables(x.r), 9) : open(zh.syllables(x.r).map(zh.toneless), lv >= 2 ? 2 : lv);
  if (Z.kind === 'hanzi') return [[...x.w].map((ch, i) => (rev || (lv >= 2 && i === 0 && x.w.length > 1) ? { ch, kind: rev ? 'full' : 'cho' } : { ch: '', kind: 'empty' }))];
  // ô gợi ý theo nghĩa chính: "Lợn, heo" → "Lợn", "Chuột túi (kangaroo)" → "Chuột túi"
  const words = (x.m.split(/[,;(]/)[0].trim() || x.m).split(/\s+/);
  return rev ? open(words, 99) : open(words, lv >= 2 ? 2 : lv);
}

function startQuestion(replace = false) {
  if (game.seg === 'zhpinyin' || game.seg === 'zhhanzi' || game.seg === 'zhnghia') return startZhQuestion();
  if (game.seg === 'zhnghe') return startZhNgheQuestion();
  if (game.seg === 'word') return startWordQuestion();
  const cls = game.style === 'class';
  const seg = game.seg;
  const word = cls && !replace && game.quiz?.length ? game.quiz.shift() : seg === 'type' || (CFG.style !== 'program' && CFG.mode === 'type') ? pickWord(typeOK) : pickWord();
  if (!replace) {
    game.qNo++;
    questionsTotal++;
  }
  const sec = SEGMENTS[seg]?.sec || CFG.roundSec;
  round = { word, sec, openIdx: 1 + Math.floor(Math.random() * Math.max(1, [...word.w].length - 1)), winners: [], realWinners: 0, answered: new Set(), feed: [], lastHint: 0,
    mode: { listen: 'mcq', team: 'mcq', type: 'type', class: 'mcq', reverse: 'mcq', quiz: CFG.style === 'program' ? 'mcq' : CFG.mode }[seg] || CFG.mode };
  if (round.mode === 'mcq') {
    Object.assign(round, seg === 'reverse' ? makeOptionsRev(word) : makeOptions(word));
    round.rev = seg === 'reverse';
    round.votes = [0, 0, 0, 0];
    round.listen = seg === 'listen' || (seg === 'quiz' && Math.random() < LISTEN_RATE); // 🎧 nghe chọn nghĩa: giấu chữ, chỉ phát âm
  }
  if (cls) {
    round.mode = 'mcq';
    if (!round.options) {
      Object.assign(round, makeOptions(word));
      round.votes = [0, 0, 0, 0];
      round.listen = false;
    }
    round.right = [];
    round.called = pickCalled();
    // bạn ảo được gọi tên thì luôn giơ tay trả lời (70% đúng) — lớp học không bị im
    if (round.called?.bot) {
      const c = round.called, r = round;
      const k = Math.random() < 0.7 ? r.answerIdx : [0, 1, 2, 3].filter((i) => i !== r.answerIdx)[Math.floor(Math.random() * 3)];
      setTimeout(() => round === r && phase === 'question' && onChat({ uid: c.uid, name: c.name, avatar: '', bot: true }, String(k + 1)), (4 + Math.random() * 5) * 1000);
    }
  }
  setPhase('question', sec);
  push();
  sim?.onQuestion(round);
  botsAsk(round);
}

function reveal() {
  setPhase('reveal', SEGMENTS[game.seg]?.reveal || CFG.revealSec);
  prev = { w: round.word.w, m: round.word.m, n: round.winners.length };
  saveScores();
  push();
}

function endGame() {
  if (phase === 'teach') round = null;
  if (phase === 'question') prev = { w: round.word.w, m: round.word.m, n: round.winners.length };
  // Bot thắng thì vẫn lên bục (người dùng chốt 08/12/2026): người xem vừa thấy bot dẫn bảng điểm, bục bỏ qua thì trông như gian lận.
  // Bot cũng vào bảng vàng ngày (08/12/2026), chỉ không được "nhanh nhất" (first chỉ đếm người thật).
  const list = ranked(game.players);
  const top = list.slice(0, 3).map(pub);
  const fastest = list.filter((p) => p.first).sort((a, b) => b.first - a.first)[0];
  if (list[0]?.score > 0) dayPlayer(list[0]).wins++;
  podium = {
    no: game.no,
    top,
    fastest: fastest ? { name: fastest.name, avatar: fastest.avatar, first: fastest.first } : null,
    gifters: [...game.gifters.values()].sort((a, b) => b.diamonds - a.diamonds).slice(0, 8),
    // lượt đúng tính cả bot: người xem vừa thấy các lượt đúng đó trên màn, ghi 0 thì vô lý
    stats: { questions: game.qNo, players: game.players.size, correct: [...game.players.values()].reduce((a, p) => a + (p.correct || 0), 0) },
    last: prev,
    seg: segPub(game.seg),
  };
  if (game.teams) {
    const [a, b] = game.teams;
    const win = a.score === b.score ? null : a.score > b.score ? a : b;
    podium.teams = game.teams.map(teamPub);
    podium.teamWin = win ? win.i : null;
    // cả đội thắng (người thật) +10 điểm bảng vàng ngày
    if (win) for (const m of win.members.values()) if (!m.bot) dayPlayer(m).score += 10;
  }
  saveScores();
  round = null;
  console.log(`🏆 Hết lượt ${game.no}: ${top.map((p) => `${p.name} ${p.score}`).join(' · ') || 'không ai ghi điểm'}`);
  stats.rec('gameEnd', { s: game.seg, qs: game.qNo });
  setPhase('podium', CFG.podiumSec);
  push();
}

// Chuyển sang pha kế tiếp (hết giờ, hoặc người dẫn bấm "Tiếp").
function advance() {
  if (phase === 'break') return startGame();
  if (phase === 'teach') {
    const L = game.lesson;
    if (++L.i < L.words.length) {
      setPhase('teach', CFG.teachSec);
      return push();
    }
    game.quiz = [...L.words].sort(() => Math.random() - 0.5); // kiểm tra theo thứ tự xáo
    return startQuestion();
  }
  if (phase === 'question') return reveal();
  if (phase === 'reveal') {
    if (game.qNo >= game.total) return endGame();
    if (game.style === 'class') return game.quiz?.length ? startQuestion() : startTeach();
    return startQuestion();
  }
  if (phase === 'podium') return startBreak();
}

const VOICE_HOLD = clamp(arg('voice-hold', 15), 0, 60, 15);
function voiceBusy() {
  try { return [...wss.clients].some((c) => c.readyState === 1 && c.role !== 'control' && c.voiceBusy && Date.now() - c.voiceAt < 60000); } catch { return false; }
}
function tick() {
  if (outro || pausedAt) return;
  if (!phase) return startBreak(!AUTOSTART);
  if (timer.endsAt != null && Date.now() >= timer.endsAt) {
    // Hết giờ màn đáp án / vinh danh / nghỉ mà giọng dẫn trên màn live còn đang đọc → chờ đọc xong rồi mới chuyển cảnh
    // (người dùng chốt 06/12/2026: không để lời đọc đè sang cảnh sau). Tối đa VOICE_HOLD giây, phòng màn live treo.
    // Màn câu hỏi chỉ chờ tối đa 5 giây (đang đọc dở một câu; lâu hơn là cho thêm giờ trả lời).
    const hold = phase === 'question' ? Math.min(5, VOICE_HOLD) : phase === 'reveal' || phase === 'podium' || phase === 'break' ? VOICE_HOLD : 0;
    if (hold && voiceBusy() && Date.now() - timer.endsAt < hold * 1000) return;
    return advance();
  }
  if (phase === 'question' && round.mode === 'zhtype') {
    const lv = hintLevel();
    if (lv !== round.lastHint) {
      round.lastHint = lv;
      push();
    }
  }
  if (phase === 'question' && round.mode === 'type') {
    const lv = hintLevel();
    if (lv !== round.lastHint) {
      round.lastHint = lv;
      push();
    }
  }
}

// ---------- xử lý sự kiện từ live ----------
function logFeed(item) {
  controlFeed.push({ ...item, at: Date.now() });
  if (controlFeed.length > 200) controlFeed.splice(0, controlFeed.length - 200);
}

const realSeen = new Map(); // uid người thật -> số thứ tự câu gần nhất họ bình luận (để bớt bot)
function onChat(user, text) {
  if (!text) return;
  stats.user('chat', user);
  binhLuan.ghi(user, text);
  if (outro) return;
  if (!user.bot) realSeen.set(user.uid, questionsTotal);
  seat(user);
  const msg = String(text).slice(0, 80);
  // text = chữ hiện lên màn (ô Câu trả lời): từ / cụm cấm thành ***** (dict.che, người dùng chốt 04/12/2026). Chấm điểm vẫn dùng msg gốc.
  const item = { name: user.name, avatar: user.avatar, text: dict.che(msg), ...(user.bot && { bot: true }) };
  // So găng: gõ tên đội để vào đội (cả lúc đang hỏi lẫn công bố)
  if (game?.teams && !game.teamOf.has(user.uid) && ['question', 'reveal'].includes(phase) && game.teams.some((t) => t.re.test(msg))) {
    const r = teamOf(user, msg);
    logFeed({ ...item, text: `→ vào đội ${r.team.icon} ${r.team.name}` });
    broadcast({ type: 'teamJoin', name: user.name, avatar: user.avatar, team: r.team.i, icon: r.team.icon, tname: r.team.name });
    push();
    return;
  }
  if (phase === 'question' && round && !round.answered.has(user.uid)) {
    let byHangul = false, byRomaja = false;
    if (round.mode === 'mcq') {
      // "2", "số 2", "chọn 3", "đáp án 1", "B" … — mỗi người chỉ tính LẦN CHỌN ĐẦU (gõ cả 4 số không ăn gian được)
      const mm = msg.trim().replace(/([1-4])\uFE0F?\u20E3/g, '$1').match(/^(?:số|so|chọn|chon|đáp án|dap an|câu|cau)?\s*([1-4]|[abcd])\s*[.!~ạa nhé]*$/i);
      if (mm) {
        const idx = /\d/.test(mm[1]) ? +mm[1] - 1 : 'abcd'.indexOf(mm[1].toLowerCase());
        round.answered.add(user.uid);
        round.votes[idx]++;
        if (idx === round.answerIdx) byHangul = true;
        else {
          item.choice = idx + 1;
          if (round.called?.uid === user.uid) round.called.result = 'wrong';
          logFeed(item);
          round.feed.push(item);
          if (round.feed.length > 40) round.feed.splice(0, round.feed.length - 40);
          broadcast({ type: 'feed', feed: round.feed.slice(-12) });
          return;
        }
      }
    } else if (round.mode === 'zhtype') {
      // Khung gõ tiếng Trung (zh.js): đúng thì KHÔNG hiện chữ lên màn (không để người sau chép); 'try' = đoán sai rõ ràng (hiện ✗, gõ lại được)
      const c = zh.check(round.zh.kind, msg, round.zh.x);
      if (c === 'ok') {
        byHangul = true;
        item.text = '✓ đúng';
      } else if (c === 'try') {
        item.choice = msg.trim().slice(0, 24);
        logFeed(item);
        round.feed.push(item);
        if (round.feed.length > 40) round.feed.splice(0, round.feed.length - 40);
        broadcast({ type: 'feed', feed: round.feed.slice(-12) });
        return;
      }
    } else {
      // Nghe & gõ: phải đúng chính tả (không phân biệt hoa thường, bỏ dấu cách/dấu câu). byRomaja (½ điểm) không dùng ở bản tiếng Anh.
      byHangul = norm(msg) === norm(round.word.w);
    }
    if (byHangul || byRomaja) {
      if (round.mode === 'mcq') item.choice = round.answerIdx + 1;
      else round.answered.add(user.uid);
      const gp = gamePlayer(user);
      if (user.bot) gp.bot = true;
      // Bot 🤖 vào bảng vàng ngày như người thật (08/12/2026); người thật xếp hạng nhanh chỉ tính giữa người thật (bot không cướp điểm)
      const dp = dayPlayer(user);
      const rank = user.bot ? round.winners.length : round.realWinners++;
      // Đúng nhanh nhất +10, rồi 8, 6, 4… tối thiểu 3 (khung Word/Start or End: 10, 5, 3, rồi +1); gõ romaja được một nửa.
      let pts = ptsFor(game.seg, rank);
      if (round.mult > 1) pts *= round.mult; // chặng về đích: Thêm bớt 1 chữ và các khung dùng chung markFinish()
      if (byRomaja) pts = Math.ceil(pts / 2);
      const b = boosts.get(user.uid) || 0;
      if (b > 0) {
        pts *= 2;
        boosts.set(user.uid, b - 1);
      }
      // lớp học: bạn được cô gọi tên mà trả lời đúng → +5
      if (round.called?.uid === user.uid) {
        round.called.result = 'right';
        pts += 5;
        item.called = true;
      }
      if (round.right) round.right.push(user.name);
      const st = seats.get(user.uid);
      if (st) st.stars++;
      gp.score += pts;
      gp.correct++;
      const tm = teamOf(user);
      if (tm) {
        tm.team.score += pts;
        tm.m.score += pts;
        item.team = tm.team.i;
      }
      if (rank === 0 && !user.bot) { gp.first++; round.fastUid = user.uid; }
      dp.score += pts;
      dp.correct++;
      if (!user.bot) {
        game.correct++;
        correctTotal++;
      }
      round.winners.push(user.uid);
      Object.assign(item, { ok: true, pts, rank: rank + 1, romaja: byRomaja, bot: !!user.bot });
      round.feed.push(item);
      logFeed(item);
      broadcast({ type: 'correct', ...item });
      push();
      return;
    }
  }
  // Đoán quốc kỳ: người ĐÃ đúng gõ lại tên nước (tiếng Anh hay tiếng Việt) thì không hiện chữ, kẻo người sau chép
  // Bình luận sai/tán gẫu: chỉ hiện mờ trong feed; AI chọn câu đáng đáp.
  logFeed(item);
  if (!user.bot) ai.hear(user, msg);
  if (round && (phase === 'question' || phase === 'reveal')) {
    round.feed.push(item);
    if (round.feed.length > 40) round.feed.splice(0, round.feed.length - 40);
    broadcast({ type: 'feed', feed: round.feed.slice(-12) });
  }
}

const GIFT_BOOST = 3; // số câu được nhân đôi điểm sau khi tặng quà

function onGift(user, giftName, diamonds, count) {
  const total = diamonds * count;
  stats.user('gift', user, { d: total, n: count });
  // Trần 50 điểm: quà to không được át người trả lời giỏi (mất vui → người xem bỏ đi).
  const bonus = Math.min(50, 5 + total);
  dayPlayer(user).score += bonus;
  const inGame = game && (phase === 'question' || phase === 'reveal');
  if (inGame) gamePlayer(user).score += bonus;
  boosts.set(user.uid, (boosts.get(user.uid) || 0) + GIFT_BOOST);
  // So găng: quà kéo điểm cho đội (trần 100/lần — quà to vẫn không quyết định một mình)
  let teamBonus = 0, tm = null;
  if (inGame && game.teams) {
    tm = teamOf(user);
    teamBonus = Math.min(100, 10 + total * 2);
    tm.team.score += teamBonus;
    tm.m.score += teamBonus;
    tm.m.gift += total;
  }
  for (const map of inGame ? [sessionGifters, game.gifters] : [sessionGifters]) {
    const g = upsert(map, user, { diamonds: 0, count: 0 });
    g.diamonds += total;
    g.count += count;
  }
  logFeed({ name: user.name, gift: giftName, count, diamonds: total });
  broadcast({ type: 'gift', name: user.name, avatar: user.avatar, gift: giftName, count, diamonds: total, bonus, boost: GIFT_BOOST,
    ...(tm && { team: tm.team.i, teamIcon: tm.team.icon, teamName: tm.team.name, teamBonus }) });
  push();
}

// Điểm tương tác (bản Hanzii, người dùng chốt 06/12/2026): thả tim / chia sẻ / theo dõi trên live cũng được cộng điểm.
// Có trần để không át người trả lời đúng: tim 15 cái = +1, tối đa 5 điểm mỗi lượt; chia sẻ +3, tối đa 2 lần mỗi lượt; theo dõi +5, 1 lần mỗi phiên.
const ENGAGE = { likesPerPt: 15, likeMax: 5, sharePts: 3, shareMax: 2, followPts: 5 };
const followed = new Set();
let idleEngage = new Map(); // tương tác ngoài lượt chơi (màn chờ, vinh danh)
function onEngage(user, kind, n = 1) {
  stats.user(kind, user, kind === 'like' ? { n } : undefined);
  const inGame = game && (phase === 'question' || phase === 'reveal');
  const box = game ? (game.engage ||= new Map()) : idleEngage;
  const e = box.get(user.uid) || { likes: 0, likePts: 0, shares: 0 };
  box.set(user.uid, e);
  let pts = 0, text = '', show = true;
  if (kind === 'like') {
    e.likes += n;
    pts = Math.min(ENGAGE.likeMax - e.likePts, Math.floor(e.likes / ENGAGE.likesPerPt) - e.likePts);
    show = e.likePts === 0; // ô Câu trả lời hẹp: mỗi người chỉ hiện dòng tim lần đầu mỗi lượt, lần sau vẫn cộng điểm
    if (pts > 0) { e.likePts += pts; text = '❤️'; }
  } else if (kind === 'share' && e.shares < ENGAGE.shareMax) {
    e.shares++; pts = ENGAGE.sharePts; text = '🔗';
  } else if (kind === 'follow' && !followed.has(user.uid)) {
    followed.add(user.uid); pts = ENGAGE.followPts; text = '⭐';
  }
  if (pts <= 0) return;
  dayPlayer(user).score += pts;
  if (inGame) gamePlayer(user).score += pts;
  if (!show) return push();
  const item = { name: user.name, text, pts, engage: kind };
  logFeed(item); // màn điều khiển
  if (round && (phase === 'question' || phase === 'reveal')) { // ô Câu trả lời trên màn live
    round.feed.push(item);
    if (round.feed.length > 40) round.feed.splice(0, round.feed.length - 40);
    broadcast({ type: 'feed', feed: round.feed.slice(-12) });
  }
  broadcast({ type: 'engage', name: user.name, kind, pts });
  push();
}

function onJoin(user) {
  stats.user('join', user);
  if (seat(user)) push();
  broadcast({ type: 'join', name: user.name });
}

// ---------- lệnh từ màn điều khiển ----------
function resumeClock() {
  if (!pausedAt) return;
  const shift = Date.now() - pausedAt;
  timer.startedAt += shift;
  if (timer.endsAt != null) timer.endsAt += shift;
  pausedAt = null;
}

function applyConfig(c = {}) {
  if (c.questions != null) CFG.questions = clamp(c.questions, 5, 50, CFG.questions);
  if (c.segTotal && typeof c.segTotal === 'object') setSegTotals(c.segTotal); // áp dụng từ lượt sau của khung đó
  if (c.roundSec != null) CFG.roundSec = clamp(c.roundSec, 5, 60, CFG.roundSec);
  if (c.revealSec != null) CFG.revealSec = clamp(c.revealSec, 2, 20, CFG.revealSec);
  if (c.podiumSec != null) CFG.podiumSec = clamp(c.podiumSec, 5, 60, CFG.podiumSec);
  if (c.breakSec != null) CFG.breakSec = clamp(c.breakSec, 5, 180, CFG.breakSec);
  if (c.lateSec != null) CFG.lateSec = clamp(c.lateSec, 0, 8, CFG.lateSec); // áp dụng từ câu sau
  if (['easy', 'mid', 'hard', 'all'].includes(c.level) && bankFor(c.level).length) CFG.level = c.level;
  if (c.autoNext != null) CFG.autoNext = !!c.autoNext;
  if (c.music != null && Number.isFinite(+c.music)) CFG.music = Math.min(1, Math.max(0, +c.music));
  if (c.voice != null) CFG.voice = !!c.voice;
  if (c.ai != null) CFG.ai = !!c.ai;
  if (c.bots != null) CFG.bots = clamp(c.bots, 0, 12, CFG.bots);
  if (c.mode === 'mcq' || c.mode === 'type') CFG.mode = c.mode; // áp dụng từ câu sau
  if (['quiz', 'class', 'program'].includes(c.style)) CFG.style = c.style; // áp dụng từ lượt sau
  if (c.skipSeg && CFG.style === 'program') progIdx++; // bỏ qua khung kế tiếp (màn điều khiển)
  if (c.teachSec != null) CFG.teachSec = clamp(c.teachSec, 5, 30, CFG.teachSec);
  if (c.group != null) CFG.group = clamp(c.group, 2, 5, CFG.group);
  // Lượt đang chạy: chỉ được tăng/giảm tổng câu nhưng không thấp hơn câu hiện tại.
  if (game && (phase === 'question' || phase === 'reveal') && c.applyNow) game.total = Math.max(game.qNo, CFG.questions);
  // Đang nghỉ: bật/tắt tự chuyển lượt có hiệu lực ngay.
  if (phase === 'break' && !holdBreak) {
    if (!CFG.autoNext) timer.endsAt = null;
    else if (timer.endsAt == null) timer.endsAt = now() + CFG.breakSec * 1000;
  }
  console.log('Cấu hình:', JSON.stringify(CFG));
}

function command(m) {
  const c = m.cmd;
  if (c === 'pause') {
    if (!pausedAt && phase && !outro) pausedAt = Date.now();
  } else if (c === 'resume') {
    resumeClock();
  } else if (c === 'next') {
    if (phase === 'break') tryConnect();
    // Hỏi → công bố đáp án; đáp án → câu sau; vinh danh → nghỉ; nghỉ → bắt đầu lượt
    if (outro || !phase) return;
    resumeClock();
    return advance();
  } else if (c === 'replace') {
    if (phase !== 'question') return;
    return startQuestion(true);
  } else if (c === 'extend') {
    if (timer.endsAt != null) timer.endsAt += 10000;
    else if (phase === 'break' && !holdBreak) timer.endsAt = now() + 10000;
  } else if (c === 'endGame') {
    if (!game || !['question', 'reveal', 'teach'].includes(phase)) return;
    resumeClock();
    return endGame();
  } else if (c === 'startGame') {
    if (outro || phase === 'question' || phase === 'reveal' || phase === 'teach') return;
    tryConnect(); // chưa nối chat TikTok thì thử nối ngay lúc bấm Bắt đầu
    return startGame();
  } else if (c === 'connect') {
    tryConnect(true);
    return sendControl();
  } else if (c === 'config') {
    applyConfig(m.cfg);
  } else if (c === 'outro') {
    if (phase === 'question') reveal();
    saveScores();
    outro = { next: String(m.next ?? process.env.NEXT_LIVE ?? '').slice(0, 60) };
    stats.rec('phase');
  } else if (c === 'restart') {
    // Chơi lại từ đầu: bỏ lượt dở, đếm lại từ Lượt 1, về màn chờ. Từ đã hỏi vẫn giữ (không lặp câu).
    // clearDay: xoá luôn bảng vàng hôm nay (điểm, số 🏆, quà, x2).
    if (m.clearDay) {
      scores.clear();
      boosts.clear();
      sessionGifters.clear();
    }
    seats.clear();
    sim?.cancel(); // huỷ câu trả lời ảo còn chờ
    bots.cancel();
    game = null;
    round = null;
    podium = null;
    prev = null;
    outro = null;
    gameNo = 0;
    questionsTotal = 0;
    correctTotal = 0;
    sessionStart = Date.now();
    controlFeed.length = 0;
    saveScores();
    console.log(`↺ Chơi lại từ đầu${m.clearDay ? ' (xoá bảng vàng hôm nay)' : ''} — chờ bấm Bắt đầu`);
    return startBreak(true);
  } else if (c === 'resumeLive') {
    if (!outro) return;
    outro = null;
    return startBreak(true);
  } else if (c === 'reloadStage') {
    return broadcast({ type: 'reload' }); // màn live tải lại trang (sau khi sửa giao diện) — không cần đụng cửa sổ game
  } else if (c === 'skin') {
    if (!setSkin(m.skin)) return; // màn live thấy state.skin đổi thì tự thay bộ giao diện, không tải lại trang
  } else if (c === 'chat') {
    onChat({ uid: `test:${m.name}`, name: m.name || 'Bạn', avatar: '' }, m.text);
    return;
  } else if (c === 'gift') {
    onGift({ uid: `test:${m.name}`, name: m.name || 'Bạn', avatar: '' }, m.gift || 'Hoa hồng', Number(m.diamonds) || 1, Number(m.count) || 1);
    return;
  } else return;
  push();
}

// ---------- HTTP + WebSocket ----------
// Chạy sau cổng chung (gateway.js): cổng chuyển tiếp qua loopback nên phải tin địa chỉ khách mà cổng báo lại (kèm mã bí mật chỉ cổng và các tiến trình con biết)
const GW_TOKEN = process.env.GATEWAY_TOKEN || null;
const clientAddr = (req) => (GW_TOKEN && req.headers['x-gw-token'] === GW_TOKEN ? String(req.headers['x-gw-client'] || '') : req.socket.remoteAddress);
// Tunnel / reverse proxy chạy cùng máy (cloudflared, ngrok, nginx) làm mọi request đến từ 127.0.0.1: có header chuyển tiếp thì KHÔNG coi là máy local,
// bắt buộc dùng CONTROL_KEY. Cổng chung (gateway.js) đã gửi x-gw-token nên không bị ảnh hưởng.
const PROXY_HEADERS = ['x-forwarded-for', 'x-forwarded-host', 'x-real-ip', 'forwarded', 'cf-connecting-ip', 'cf-ray', 'x-forwarded-proto'];
const viaProxy = (req) => !(GW_TOKEN && req.headers['x-gw-token'] === GW_TOKEN) && PROXY_HEADERS.some((h) => req.headers[h] != null);
const isLocal = (req) => !viaProxy(req) && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(clientAddr(req));
const allowed = (req, key) => isLocal(req) || (CONTROL_KEY && key === CONTROL_KEY);

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  // API cũ (go_live.sh, curl): /chat {name,text|gift,diamonds,count}, /outro?next=…, /resume
  if (req.method === 'POST' && ['/chat', '/outro', '/resume', '/cmd'].includes(url.pathname)) {
    if (!allowed(req, url.searchParams.get('key'))) return res.writeHead(403).end('forbidden');
    let body = '', tooBig = false;
    req.on('data', (c) => { if ((body += c).length > 64 * 1024) { tooBig = true; req.destroy(); } }); // lệnh điều khiển chỉ vài trăm byte
    req.on('close', () => { if (tooBig && !res.writableEnded) res.writeHead(413).end('too large'); });
    req.on('end', () => {
      if (tooBig) return;
      try {
        if (url.pathname === '/outro') command({ cmd: 'outro', next: url.searchParams.get('next') || undefined });
        else if (url.pathname === '/resume') command({ cmd: 'resumeLive' });
        else if (url.pathname === '/cmd') command(JSON.parse(body));
        else {
          const { name = 'Bạn', text, gift, diamonds = 1, count = 1 } = JSON.parse(body);
          command(gift ? { cmd: 'gift', name, gift, diamonds, count } : { cmd: 'chat', name, text });
        }
      } catch (e) {
        console.warn(`${url.pathname}: lệnh không hợp lệ (${e.message})`);
        return res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }).end('bad request');
      }
      res.end('ok');
    });
    return;
  }
  if (url.pathname === '/stats' || url.pathname === '/stats.csv') {
    if (!allowed(req, url.searchParams.get('key'))) return res.writeHead(403).end('forbidden');
    return stats.handle(req, res, url, Object.fromEntries(Object.entries(SEGMENTS).map(([id, s]) => [id, `${s.icon} ${s.name}`])));
  }
  if (url.pathname === '/skin.json') { // màn live hỏi lúc tải trang; ?skin=<id> để xem thử bộ khác mà không bật lại server
    const want = url.searchParams.get('skin');
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(skin.build(want != null ? want : SKIN)));
  }
  if (url.pathname === '/api/tts') return tts.handle(req, res, url);
  if (url.pathname === '/api/say') return zh.isHan(url.searchParams.get('w')) ? zhAudio.handle(req, res, url) : enAudio.handle(req, res, url);
  if (url.pathname === '/gifts') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(require('./sim').GIFTS.map(([name, diamonds]) => ({ name, diamonds }))));
  }
  const file = url.pathname === '/' ? 'index.html' : ['/control', '/control.html'].includes(url.pathname) ? 'control.html' : ['/gallery', '/gallery/'].includes(url.pathname) ? 'gallery.html' : url.pathname.slice(1);
  const PUB = path.join(__dirname, 'public');
  let full;
  try { full = path.join(PUB, path.normalize(decodeURIComponent(file))); } catch { return res.writeHead(400).end(); }
  if (full !== PUB && !full.startsWith(PUB + path.sep)) return res.writeHead(403).end(); // có dấu / cuối: public-xyz không lọt
  fs.readFile(full, (err, data) => {
    if (err) return res.writeHead(404).end();
    const ext = path.extname(full).toLowerCase();
    const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
      '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon',
      '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg' }[ext];
    const isText = ['.html', '.js', '.css', '.json', '.svg'].includes(ext);
    // chữ (html/js/css) luôn lấy mới để sửa là thấy ngay; ảnh, font, âm thanh cho trình duyệt giữ 1 giờ (màn live mở lại mỗi khi đổi cảnh)
    res.writeHead(200, { 'Content-Type': type ? (isText ? `${type}; charset=utf-8` : type) : 'application/octet-stream', 'Cache-Control': isText ? 'no-store' : 'public, max-age=3600' });
    res.end(data);
  });
});

const wss = new WebSocketServer({ server });
wss.on('connection', (ws, req) => {
  ws.send(JSON.stringify(publicState()));
  ws.on('message', (raw) => {
    let m;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (m.type === 'voice') { ws.voiceBusy = !!m.busy; ws.voiceAt = Date.now(); return; } // màn live: giọng dẫn đang đọc (xem tick)
    if (m.type === 'hello' && m.role === 'control') {
      if (!allowed(req, m.key)) return ws.send(JSON.stringify({ type: 'denied' }));
      ws.role = 'control';
      return ws.send(JSON.stringify(controlState()));
    }
    if (m.type === 'cmd' && ws.role === 'control') command(m);
  });
});
function broadcast(msg) {
  const s = JSON.stringify(msg);
  for (const c of wss.clients) if (c.readyState === 1 && c.role !== 'control') c.send(s);
}
function sendControl() {
  let s;
  for (const c of wss.clients) if (c.readyState === 1 && c.role === 'control') c.send((s ??= JSON.stringify(controlState())));
}

// ---------- nguồn sự kiện ----------
// Bản 2.5 trả object proto thô: user.id / nickname / avatarThumb.urlList, chat ở `content`.
const fromTikTok = (u = {}) => ({
  uid: u.id || u.userId || u.displayId || u.nickname,
  name: u.nickname || u.displayId || 'ẩn danh',
  avatar: u.avatarThumb?.urlList?.[0] || '',
  uniqueId: u.uniqueId || u.displayId || undefined, // @tài khoản: chỉ để ghi nhật ký bình luận (binh-luan.js)
});

// Kết nối chat TikTok: tự thử lại liên tục (server thường bật TRƯỚC khi bấm Go LIVE). Bấm ▶ Bắt đầu hoặc
// "Nối TikTok ngay" trên màn điều khiển thì thử ngay, không chờ hết nhịp.
const RETRY_SEC = 10;
let liveConn = null;
let retryTimer = null;
let lastEventAt = 0; // lần cuối nhận được BẤT KỲ sự kiện nào từ TikTok (chat/quà/người vào/số người xem)
const alive = () => (lastEventAt = Date.now());

async function connectTikTok(uniqueId) {
  const { TikTokLiveConnection, WebcastEvent, ControlEvent } = require('tiktok-live-connector');
  try {
    liveConn?.disconnect();
  } catch {}
  const conn = new TikTokLiveConnection(uniqueId, {
    signApiKey: process.env.EULER_API_KEY || undefined,
    // 2 tuỳ chọn này cần ký request HTTP → Euler đòi gói Business. Tắt thì gói miễn phí vẫn đọc được chat/quà.
    enableExtendedGiftInfo: false,
    fetchRoomInfoOnConnect: false,
  });
  liveConn = conn;
  // Tắt fetchRoomInfoOnConnect thì connect() KHÔNG kiểm tra kênh còn phát: kênh từng live sẽ "nối" vào phòng cũ đã tắt,
  // màn điều khiển báo đã nối mà không có bình luận nào. Hỏi trạng thái trước (đọc trang TikTok, không tốn lượt Euler).
  // Không hỏi được thì cứ nối như cũ (còn chốt "im lặng 90s" bên dưới).
  if ((await conn.fetchIsLive().catch(() => null)) === false) throw new Error('offline: kênh chưa lên sóng');
  conn.on(WebcastEvent.CHAT, (d) => (alive(), onChat(fromTikTok(d.user), d.content ?? d.comment)));
  conn.on(WebcastEvent.GIFT, (d) => {
    alive();
    // Quà chuỗi (type 1) bắn nhiều lần — chỉ tính khi chuỗi kết thúc.
    const g = d.gift || {};
    if (g.type === 1 && !d.repeatEnd) return;
    onGift(fromTikTok(d.user), g.name || 'quà', g.diamondCount || 1, d.repeatCount || 1);
  });
  conn.on(WebcastEvent.MEMBER, (d) => (alive(), onJoin(fromTikTok(d.user))));
  conn.on(WebcastEvent.ROOM_USER, (d) => (alive(), (viewers = Number(d.total ?? d.viewerCount) || viewers)));
  // like / follow / share: cộng điểm tương tác (onEngage) + thống kê. Phòng đông TikTok có thể không gửi đủ like.
  conn.on(WebcastEvent.LIKE, (d) => (alive(), onEngage(fromTikTok(d.user), 'like', Number(d.likeCount) || 1)));
  conn.on(WebcastEvent.FOLLOW, (d) => (alive(), onEngage(fromTikTok(d.user), 'follow')));
  conn.on(WebcastEvent.SHARE, (d) => (alive(), onEngage(fromTikTok(d.user), 'share')));
  conn.on(ControlEvent.DISCONNECTED, () => {
    if (conn !== liveConn) return; // kết nối cũ đã bị thay
    console.warn('Mất kết nối TikTok, đang nối lại…');
    Object.assign(tiktok, { connected: false, error: 'mất kết nối, đang nối lại' });
    stats.rec('live', { on: 0 });
    push();
    scheduleConnect(3);
  });
  const state = await conn.connect();
  Object.assign(tiktok, { connected: true, roomId: state.roomId, error: null, since: Date.now() });
  stats.rec('live', { on: 1, r: String(state.roomId) });
  alive();
  push();
  console.log(`Đã nối live @${uniqueId}, roomId ${state.roomId}`);
}

// force: bỏ kết nối hiện tại, nối lại từ đầu (lấy phòng live MỚI — tắt/bật live trên TikTok là đổi roomId)
function tryConnect(force = false) {
  if (!TIKTOK_USER || tiktok.connecting) return;
  if (tiktok.connected && !force) return;
  if (force && tiktok.connected) {
    console.log(`↻ Nối lại TikTok (bỏ phòng ${tiktok.roomId})`);
    const old = liveConn;
    liveConn = null; // DISCONNECTED của kết nối cũ sẽ bị bỏ qua
    try {
      old?.disconnect();
    } catch {}
    Object.assign(tiktok, { connected: false, roomId: null });
    stats.rec('live', { on: 0 });
  }
  clearTimeout(retryTimer);
  tiktok.connecting = true;
  tiktok.attempts = (tiktok.attempts || 0) + 1;
  sendControl();
  connectTikTok(TIKTOK_USER)
    .catch((e) => {
      const msg = e.message || String(e);
      // "Room ID" = kênh chưa lên sóng → nói rõ cho người dẫn
      tiktok.error = /room ?id|offline|not.*live/i.test(msg) ? 'kênh chưa lên sóng' : msg.slice(0, 120);
      // Euler giới hạn số lần nối/giờ: bị chặn mà vẫn thử mỗi 10s thì càng bị chặn lâu → lùi 2 phút
      const limited = /rate.?limit|too many/i.test(msg);
      if (limited) tiktok.error = 'bị giới hạn số lần nối, chờ 2 phút';
      if (limited || tiktok.attempts % 6 === 1) console.warn(`Chưa nối được @${TIKTOK_USER} (${msg.slice(0, 90)}) — thử lại sau ${limited ? 120 : RETRY_SEC}s`);
      scheduleConnect(limited ? 120 : RETRY_SEC);
    })
    .finally(() => {
      tiktok.connecting = false;
      sendControl();
    });
}

function scheduleConnect(sec) {
  clearTimeout(retryTimer);
  tiktok.nextTry = Date.now() + sec * 1000;
  retryTimer = setTimeout(tryConnect, sec * 1000);
}

// ---------- AI dẫn chương trình ----------
const ai = require('./ai').create({
  getContext() {
    const b = gameBoard(3).map((p, i) => `${i + 1}. ${p.name} ${p.score}đ`).join(', ');
    let summary = 'đang nghỉ giữa lượt, sắp vào lượt mới';
    if (phase === 'question' && round.wq)
      summary = `đang đố câu ${game.qNo}/${game.total} khung Word (${{ w2m: 'cho từ chọn nghĩa', m2w: 'cho nghĩa chọn từ', syn: 'tìm từ đồng nghĩa', ant: 'tìm từ trái nghĩa', read: 'đọc nhanh một văn bản ngắn rồi trả lời một chi tiết', fill: 'điền từ còn thiếu trong câu', lm: 'nghe audio rồi chọn nghĩa tiếng Việt', irr: 'khung Tìm bất quy tắc: tìm động từ bất quy tắc trong bốn động từ tiếng Anh' }[round.wq.t]}): người xem gõ A, B, C hoặc D (đáp án BÍ MẬT, không được nói chữ cái hay từ đúng)`;
    else if (phase === 'question' && round.mode === 'mcq')
      summary = round.rev
        ? `đang đố câu ${game.qNo}/${game.total}: nghĩa "${round.word.m}" là từ tiếng Anh nào, người xem gõ số 1–4 (đáp án BÍ MẬT, không được nói từ tiếng Anh đúng hay số đúng)`
        : `đang đố câu ${game.qNo}/${game.total} lượt ${game.no}: từ ${round.listen ? '(nghe, giấu chữ)' : `"${round.word.w}"`} nghĩa là gì, người xem gõ số 1–4 chọn trong: ${round.options.map((o, i) => `${i + 1}. ${o}`).join('; ')} (đáp án đúng là BÍ MẬT, không được nói số hay nghĩa đúng)`;
    else if (phase === 'question') summary = `đang đố câu ${game.qNo}/${game.total} lượt ${game.no}: "${round.word.m}" tiếng Trung là gì, người xem gõ chữ Hán hoặc pinyin (đáp án BÍ MẬT, không được đánh vần hay gợi ý chữ cái)`;
    else if (phase === 'reveal') summary = `vừa công bố đáp án: "${round.word.m}" = ${round.word.w} (${round.word.r})`;
    else if (phase === 'teach') summary = `đang là LỚP HỌC: Panda đang giảng từ "${game.lesson.words[game.lesson.i].w}" = ${game.lesson.words[game.lesson.i].m} (${game.lesson.words[0].course}, ${game.lesson.words[0].lesson}), lát nữa kiểm tra trắc nghiệm`;
    else if (phase === 'podium') summary = `vừa hết lượt ${podium?.no}, đang vinh danh: ${podium?.top.map((p) => p.name).join(', ') || 'không ai'}`;
    return {
      enabled: CFG.ai && !outro,
      summary,
      board: b,
      // mcq thường: đáp án là nghĩa; mcq ngược / gõ / ghép chữ: đáp án là từ tiếng Anh
      secret: phase === 'question' && round ? (round.secret ? { w: round.secret } : round.mode === 'mcq' && !round.rev ? { w: round.word.m } : { w: round.word.w }) : null,
    };
  },
  onReply(r) {
    console.log(`🐼 → ${r.name}: ${r.reply}`);
    logFeed({ name: '🐼 Panda Hanzii', text: `@${r.name} ${r.reply}`, ai: true });
    broadcast({ type: 'ai', ...r });
    sendControl();
  },
  log: (m) => console.log(m),
});

// Người chơi ảo (bots.js), chỉ chạy ở live thật (--sim đã có khán giả ảo riêng). Số bot mỗi câu: CFG.bots khi chưa có ai,
// mỗi người thật bình luận trong 3 câu gần nhất thì bớt 1 bot, giữ tối thiểu MIN_BOTS khi đang bật. CFG.bots = 0 là tắt hẳn.
const MIN_BOTS = 2;
const bots = require('./bots').create({ onChat: (u, t) => onChat(u, t), isLive: (r) => round === r && phase === 'question' && !pausedAt });
function botCtx() {
  const real = [...realSeen.values()].filter((n) => questionsTotal - n <= 3).length;
  return { active: CFG.bots > 0 ? Math.max(Math.min(MIN_BOTS, CFG.bots), CFG.bots - real) : 0, real, bank: () => BANK };
}
function botsAsk(r) { if (!SIM) bots.onQuestion(r, botCtx()); }

let sim = null;
if (SIM) {
  sim = require('./sim').start({ onChat, onGift, onJoin, onEngage, bank: () => BANK });
  // số người xem giả (lên xuống trong khoảng 30–150) để màn điều khiển và trang thống kê có số mà xem
  viewers = 60;
  setInterval(() => (viewers = Math.max(30, Math.min(150, viewers + Math.round((Math.random() - 0.45) * 12)))), 5000).unref();
}

server.listen(PORT, () => {
  console.log(`Màn live:       http://localhost:${PORT}/`);
  console.log(`Màn điều khiển: http://localhost:${PORT}/control`);
  const lan = Object.values(require('os').networkInterfaces()).flat().find((n) => n?.family === 'IPv4' && !n.internal)?.address;
  if (lan) {
    console.log(`Máy khác trong mạng — màn live:  http://${lan}:${PORT}/`);
    console.log(`                  — điều khiển: http://${lan}:${PORT}/control?key=${CONTROL_KEY}`);
  }
  console.log(`Kho ${BANK.length} từ (đã loại ${EXCLUDE.size} từ lỗi) · mức ${CFG.level} · ${CFG.questions} câu/lượt · ${CFG.roundSec}s/câu`);
  tts.init();
  if (TIKTOK_USER) tryConnect();
  setInterval(tick, 250);
  setInterval(sendControl, 1000); // màn điều khiển: số người xem, đồng hồ, bình luận
  // Phòng "chết": báo đã nối mà 90s không có sự kiện nào (vd. đã tắt live rồi bật phiên mới → roomId đổi) → tự nối lại
  setInterval(() => {
    if (TIKTOK_USER && tiktok.connected && Date.now() - lastEventAt > 90000) {
      console.warn('TikTok im lặng 90s — có thể đang bám phòng live cũ, nối lại…');
      tryConnect(true);
    }
  }, 30000);
});
