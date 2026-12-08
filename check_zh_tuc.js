// Kiểm tra bộ lọc từ tục tiếng Trung (zh_tuc.js, dict.che):
//   1. KHÔNG từ nào trong kho (chữ Hán, pinyin có dấu / không dấu / dính liền, nghĩa) bị che oan.
//   2. Mẫu tục phải bị che (chữ Hán, pinyin, viết rời, viết dính).
// Chạy: node check_zh_tuc.js   (thoát mã 1 nếu có lỗi)
const fs = require('fs');
const path = require('path');
const dict = require('./dict');
const zh = require('./zh');

const files = [];
(function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/bank\.json$|word\.json$/.test(f.name) && p.includes(path.join('data', 'zh'))) files.push(p); } })('data/zh');
const seen = new Set(); const items = [];
for (const f of files) { let j; try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { continue; } for (const x of Array.isArray(j) ? j : (j.items || j.words || [])) if (x && x.w && !seen.has(f + x.w)) { seen.add(f + x.w); items.push(x); } }
const strip = (s) => zh.toneless(s);
let bad = 0, n = 0;
const test = (label, s) => { if (!s) return; n++; const o = dict.che(s); if (o !== s.normalize('NFC')) { bad++; if (bad <= 30) console.log(`CHE OAN [${label}] ${JSON.stringify(s)} → ${JSON.stringify(o)}`); } };
for (const x of items) {
  test('w', x.w);
  if (x.r) { test('r', x.r); test('r-dính', String(x.r).replace(/\s+/g, '')); test('r-thanh', strip(x.r)); test('r-thanh-cách', String(x.r).normalize('NFD').replace(/\p{M}/gu, '')); }
  if (x.m) test('m', x.m);
  for (const v of x.vi || []) test('vi', v);
}
console.log(`kho: ${items.length} mục, ${n} chuỗi kiểm, ${bad} bị che oan`);

const MUST = ['操你妈', '草泥马', '他妈的', '傻逼', '傻B', '操 你 妈', '操.你.妈', '你这个王八蛋', '去死吧', '做爱', '强奸', '纳粹', '法轮功',
  'cnm', 'nmsl', 'wcnm', 'caonima', 'cao ni ma', 'cào nǐ mā', 'cao3 ni3 ma1', 'sha bi', 'shabi', 'tmd', 'sb', 'c n m', 'WCNM', 'wangbadan', 'ni ma de'];
const SAFE = ['你好', '我是学生', '书店', '我喜欢吃苹果', 'xuexi', 'xué xí', '你妈妈好吗', '你们去哪儿', '我去学校', '妈妈', '垃圾桶在哪', '他很笨', '逼近', 'cao yuan', 'sha fa', 'ni hao', 'A', 'B', 'C', 'D'];
let miss = 0;
for (const s of MUST) if (!dict.che(s).includes('*****')) { miss++; console.log(`KHÔNG CHE: ${JSON.stringify(s)} → ${JSON.stringify(dict.che(s))}`); }
for (const s of SAFE) if (dict.che(s) !== s.normalize('NFC')) { miss++; console.log(`CHE OAN (mẫu an toàn): ${JSON.stringify(s)} → ${JSON.stringify(dict.che(s))}`); }
console.log(`mẫu: ${MUST.length} phải che, ${SAFE.length} phải giữ, ${miss} sai`);
process.exit(bad || miss ? 1 : 0);
