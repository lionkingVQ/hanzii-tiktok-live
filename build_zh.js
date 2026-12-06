// Dựng kho từ tiếng Trung cho bản Hanzii:
//   data/zh/bank.json         — kho chung cho các khung gõ (Gõ pinyin, Viết chữ Hán, Đoán nghĩa, Nghe chọn chữ)
//   data/zh/word-hsk<n>.json  — câu hỏi làm sẵn cho khung Word (A–D), mỗi cấp HSK một file, cùng định dạng word-<mốc>.json của bản Migii
//
//   node build_zh.js                      # đọc sổ tay "Từ vựng HSK n" của Hanzii đã chép về data/zh/sheet/ (xem sheet_zh.js)
//   node build_zh.js --in data/zh/mau-hsk.tsv   # kho mẫu cũ do AI soạn
//   node build_zh.js --in <file.json>     # kho JSON
//
// Nguồn JSON (khi có dữ liệu Hanzii): mảng [{ "w": "学习", "py": "xué xí", "vi": ["học", "học tập"], "pos": "v", "hsk": 1 }, …].
// Chỉ cần đổi hàm `fromJson` bên dưới cho khớp tên trường của Hanzii; phần sinh câu hỏi giữ nguyên.
const fs = require('fs');
const path = require('path');
const zh = require('./zh');

const args = process.argv.slice(2);
const IN = path.resolve(__dirname, args.includes('--in') ? args[args.indexOf('--in') + 1] : 'data/zh/sheet');
const OUT = path.join(__dirname, 'data', 'zh');

function fromTsv(text) {
  return text.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#')).map((l, i) => {
    const [w, py, vi, pos, hsk] = l.split('\t').map((x) => (x || '').trim());
    if (!w || !py || !vi) throw new Error(`Dòng ${i + 1} thiếu cột: ${l}`);
    return { w, py, vi: vi.split('|').map((x) => x.trim()).filter(Boolean), pos, hsk: Number(hsk) || 1 };
  });
}
const fromJson = (arr) => arr.map((x) => ({ w: x.w, py: x.py, vi: [].concat(x.vi), pos: x.pos || '', hsk: Number(x.hsk) || 1 }));

let raw;
if (fs.statSync(IN).isDirectory()) {
  const r = require('./sheet_zh').fromSheetDir(IN);
  raw = r.raw;
  if (r.notes.length) { fs.writeFileSync(path.join(OUT, 'sheet-ghi-chu.txt'), r.notes.join('\n') + '\n'); console.log(`${r.notes.length} ghi chú (từ bỏ / gộp) → data/zh/sheet-ghi-chu.txt`); }
} else raw = IN.endsWith('.json') ? fromJson(JSON.parse(fs.readFileSync(IN, 'utf8'))) : fromTsv(fs.readFileSync(IN, 'utf8'));
for (const x of raw) x.m = x.m || x.vi[0]; // nghĩa hiển thị

// Kiểm kho: chữ Hán thật, pinyin có số âm tiết = số chữ, không trùng
const seen = new Set(), errs = [];
for (const x of raw) {
  if (seen.has(x.w)) errs.push(`trùng: ${x.w}`);
  seen.add(x.w);
  if (zh.hanOnly(x.w) !== x.w) errs.push(`không phải chữ Hán: ${x.w}`);
  const er = [...x.w].filter((c, i) => c === '儿' && i > 0).length; // 儿 cuộn lưỡi gộp vào âm trước
  if (![[...x.w].length, [...x.w].length - er].includes(zh.syllables(x.py).length)) errs.push(`số âm tiết pinyin ≠ số chữ: ${x.w} [${x.py}]`);
}
if (errs.length) { console.error(errs.join('\n')); process.exit(1); }

const shuffle = (a) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const viSet = (x) => new Set(x.vi.map(zh.viNorm));
const overlap = (a, b) => { const B = viSet(b); return [...viSet(a)].some((m) => B.has(m)); };

// 3 đáp án nhiễu: ưu tiên cùng từ loại, nghĩa không trùng với đáp án và không trùng nhau
function distractors(x, pool, key, prefer) {
  const out = [], used = new Set([key(x)]);
  for (const src of [pool.filter(prefer), pool]) {
    for (const y of shuffle(src)) {
      if (out.length >= 3) break;
      if (y.w === x.w || overlap(x, y) || used.has(key(y)) || out.some((o) => overlap(o, y))) continue;
      used.add(key(y));
      out.push(y);
    }
  }
  return out;
}

function questionsFor(level, all) {
  const words = all.filter((x) => x.hsk === level), pool = all.filter((x) => x.hsk <= level + 1);
  const qs = [];
  for (const x of words) {
    const samePos = (y) => y.pos === x.pos;
    // w2m: chữ Hán → nghĩa
    const dm = distractors(x, pool, (y) => zh.viNorm(y.vi[0]), samePos);
    if (dm.length === 3) qs.push({ t: 'w2m', q: x.w, a: cap(x.m), d: dm.map((y) => cap(y.m)) });
    // m2w: nghĩa → chữ Hán (ưu tiên cùng số chữ để không đoán bằng độ dài)
    const dw = distractors(x, pool, (y) => y.w, (y) => samePos(y) && [...y.w].length === [...x.w].length);
    if (dw.length === 3) qs.push({ t: 'm2w', q: cap(x.m), a: x.w, d: dw.map((y) => y.w) });
    // py: chữ Hán → pinyin đúng (nhiễu = đổi thanh, rồi pinyin của từ khác cùng số âm tiết)
    const a = zh.pyShow(x.py), d = new Set(shuffle(zh.toneVariants(x.py)).slice(0, 2));
    for (const y of shuffle(pool)) {
      if (d.size >= 3) break;
      const p = zh.pyShow(y.py);
      if (y.w !== x.w && zh.syllables(p).length === zh.syllables(a).length && zh.toneless(p) !== zh.toneless(a)) d.add(p);
    }
    for (const v of zh.toneVariants(x.py)) { if (d.size >= 3) break; d.add(v); }
    d.delete(a);
    if (d.size >= 3) qs.push({ t: 'py', q: x.w, a, d: [...d].slice(0, 3) });
  }
  return { words, qs };
}

fs.mkdirSync(OUT, { recursive: true });
// Kho chung: r = pinyin (trường phiên âm của bản gốc), m = nghĩa chính, vi = mọi nghĩa được chấm đúng, cid = cấp HSK (lọc bằng --level)
const bank = raw.map((x) => ({ w: x.w, r: zh.pyShow(x.py), m: x.m, vi: x.vi, pos: x.pos, cid: String(x.hsk), course: `HSK ${x.hsk}`, lesson: '' }));
fs.writeFileSync(path.join(OUT, 'bank.json'), '[\n' + bank.map((x) => JSON.stringify(x)).join(',\n') + '\n]\n');
console.log(`data/zh/bank.json: ${bank.length} từ (nguồn ${path.relative(__dirname, IN)})`);

for (const lv of [...new Set(raw.map((x) => x.hsk))].sort()) {
  const { words, qs } = questionsFor(lv, raw);
  const by = qs.reduce((o, q) => ((o[q.t] = (o[q.t] || 0) + 1), o), {});
  const file = path.join(OUT, `word-hsk${lv}.json`);
  fs.writeFileSync(file, JSON.stringify({
    moc: `HSK ${lv}`, nguon: path.relative(__dirname, IN),
    words: words.map((x) => ({ w: x.w, pos: x.pos, vi: x.vi, py: zh.pyShow(x.py) })),
    questions: qs,
  }, null, 1));
  console.log(`${path.relative(__dirname, file)}: ${words.length} từ, ${qs.length} câu (${Object.entries(by).map(([t, n]) => `${t} ${n}`).join(' · ')})`);
}
