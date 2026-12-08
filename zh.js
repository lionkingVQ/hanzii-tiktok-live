// Tiếng Trung cho bản Hanzii: chuẩn hoá pinyin / chữ Hán / nghĩa tiếng Việt và chấm bình luận của các khung gõ.
//
// Người xem gõ trên điện thoại, nhiều người không có bàn phím pinyin có dấu thanh, nên:
//   - pinyin: nhận cả "xuéxí", "xue2 xi2", "xuexi", "xue xi" (bỏ dấu thanh, bỏ số thanh, bỏ dấu cách); ü gõ "v", "u:" hay "u" đều được.
//   - chữ Hán: chỉ so các chữ Hán trong bình luận (bỏ dấu cách, dấu câu, chữ La-tinh đi kèm).
//   - nghĩa tiếng Việt: so với mọi nghĩa trong kho, có dấu hay không dấu đều được, không phân biệt hoa thường.
const MARKS = {
  a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', ü: 'ǖǘǚǜ',
};
const MARKED = {}; // 'á' → ['a', 2]
for (const [v, s] of Object.entries(MARKS)) [...s].forEach((ch, k) => (MARKED[ch] = [v, k + 1]));

const HAN = /\p{Script=Han}/u;
const isHan = (s) => HAN.test(String(s || ''));
const hanOnly = (s) => [...String(s || '')].filter((c) => HAN.test(c)).join('');

// "Xué xí" → "xuexi" (ü → v). Dùng cho cả đáp án lẫn bình luận.
function toneless(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/u:/g, 'ü')
    .replace(/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/g, (c) => (MARKED[c][0] === 'ü' ? 'v' : MARKED[c][0]))
    .replace(/ü/g, 'v')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // dấu thanh gõ bằng ký tự kết hợp
    .replace(/[1-5]/g, '')
    .replace(/[^a-z]/g, '');
}
// ü gõ thành u cũng nhận (nǚ → "nu"): so thêm bản đã đổi v → u
const looseVU = (s) => s.replace(/v/g, 'u');

// Âm tiết của pinyin trong kho: kho ghi cách nhau dấu cách ("xué xí")
const syllables = (py) => String(py || '').trim().split(/\s+/).filter(Boolean);
const pyShow = (py) => syllables(py).join(' ');

// Đổi thanh của một âm tiết: tone 1..4. Âm tiết không có dấu (thanh nhẹ) thì giữ nguyên.
function retone(syl, tone) {
  return [...syl].map((c) => (MARKED[c] ? MARKS[MARKED[c][0]][tone - 1] : c)).join('');
}
const toneOf = (syl) => { for (const c of syl) if (MARKED[c]) return MARKED[c][1]; return 0; };

// Pinyin nhiễu cho câu "chọn pinyin đúng": đổi thanh 1 hoặc 2 âm tiết (người học hay nhầm thanh nhất)
function toneVariants(py) {
  const sy = syllables(py), out = new Set();
  const idx = sy.map((s, i) => (toneOf(s) ? i : -1)).filter((i) => i >= 0);
  for (const i of idx) for (let t = 1; t <= 4; t++) {
    if (t === toneOf(sy[i])) continue;
    out.add(sy.map((s, k) => (k === i ? retone(s, t) : s)).join(' '));
  }
  if (idx.length >= 2) for (let t = 1; t <= 4; t++) for (let u = 1; u <= 4; u++) {
    if (t === toneOf(sy[idx[0]]) || u === toneOf(sy[idx[1]])) continue;
    out.add(sy.map((s, k) => (k === idx[0] ? retone(s, t) : k === idx[1] ? retone(s, u) : s)).join(' '));
  }
  out.delete(sy.join(' '));
  return [...out];
}

// Nghĩa tiếng Việt: chữ thường, bỏ dấu câu và phần trong ngoặc; bản "phẳng" bỏ cả dấu tiếng Việt (gõ không dấu vẫn tính)
const viNorm = (s) => String(s || '').toLowerCase().normalize('NFC').replace(/\(.*?\)/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const viFlat = (s) => viNorm(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');

// Chấm một bình luận. kind: pinyin | hanzi | nghia. x = từ trong kho { w, r (pinyin), vi: [nghĩa…] }.
// Trả về 'ok' (đúng), 'try' (rõ là một lần trả lời nhưng sai: màn hiện ✗, gõ lại được) hoặc null (tán gẫu).
function check(kind, msg, x) {
  const t = String(msg || '').trim();
  if (!t) return null;
  if (kind === 'hanzi') {
    const h = hanOnly(t);
    if (!h) return null;
    return h === x.w ? 'ok' : h.length <= x.w.length + 2 ? 'try' : null;
  }
  if (kind === 'pinyin') {
    if (isHan(t)) return null; // gõ lại chữ Hán trên màn: tán gẫu
    const a = toneless(x.r), g = toneless(t);
    if (!g) return null;
    if (g === a || looseVU(g) === looseVU(a)) return 'ok';
    // chỉ chữ La-tinh, số thanh, dấu cách, cùng chữ cái đầu và dài gần bằng đáp án → coi là một lần đoán pinyin
    // (tán gẫu tiếng Việt không dấu như "hay qua" không bị hiện ✗)
    return /^[\p{Script=Latin}\s1-5:']+$/u.test(t) && g[0] === a[0] && Math.abs(g.length - a.length) <= 2 ? 'try' : null;
  }
  if (kind === 'nghia') {
    if (isHan(t)) return null;
    const n = viNorm(t), f = viFlat(t);
    if (!n) return null;
    // "con rùa" = "rùa", "chim sẻ" = "sẻ": bỏ chữ loại từ đầu ở cả bình luận lẫn đáp án
    const bare = (s) => s.replace(/^(con|chim|cai|cái) /, '');
    // gõ nguyên cả dòng nghĩa trên màn ('Truyền hình; tv') cũng đúng, kẻo dòng đó hiện ra như tán gẫu và lộ đáp án cho người khác chép
    for (const m of [...(x.vi || [x.m]), ...(x.m ? [x.m] : []), ...(x.vi && x.vi.length > 1 ? [x.vi.join(' ')] : [])]) {
      if (viNorm(m) === n || viFlat(m) === f) return 'ok';
      if (bare(viNorm(m)) === bare(n) || bare(viFlat(m)) === bare(f)) return 'ok';
    }
    return null; // nghĩa có nhiều cách nói: sai thì coi như tán gẫu, không hiện ✗ kẻo bắt lỗi oan
  }
  return null;
}

module.exports = { isHan, hanOnly, toneless, syllables, pyShow, retone, toneOf, toneVariants, viNorm, viFlat, check };
