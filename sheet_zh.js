// Đọc dữ liệu sổ tay "Từ vựng HSK n" của Hanzii (Google Sheets, cột: Từ vựng | Pinyin | Nghĩa) đã chép về data/zh/sheet/hsk<n>.json
// (mảng các dòng [chữ Hán, pinyin, nghĩa], dòng đầu là tiêu đề). Sổ gốc chỉ đọc, không sửa.
//
// Sổ ghi pinyin liền ("bàngōngshì") hoặc cách lung tung ("bái sè"), nghĩa có nhãn từ loại "(động từ)" và nhiều dòng, nên ở đây:
//   - tách pinyin thành âm tiết bằng danh sách âm tiết chuẩn, sao cho số âm tiết = số chữ (儿 cuộn lưỡi gộp vào âm trước: "wánr");
//   - nghĩa hiển thị = dòng nghĩa đầu bỏ nhãn từ loại; nghĩa được chấm đúng = mọi mảnh tách theo dấu phẩy / chấm phẩy / xuống dòng;
//   - một chữ xuất hiện nhiều lần: cùng cách đọc thì gộp nghĩa, khác cách đọc (多音字) thì giữ cách đọc ghi trước; trùng giữa các cấp thì giữ cấp thấp.
const fs = require('fs');
const path = require('path');
const zh = require('./zh');
zh.toneOfAny = (py) => zh.syllables(py).some((s) => zh.toneOf(s) > 0);

// Âm tiết pinyin không thanh (ü viết v)
const SYL = new Set(`a ai an ang ao ba bai ban bang bao bei ben beng bi bian biao bie bin bing bo bu ca cai can cang cao ce cen ceng cha chai chan chang chao che chen cheng chi chong chou chu chua chuai chuan chuang chui chun chuo ci cong cou cu cuan cui cun cuo
da dai dan dang dao de dei den deng di dia dian diao die ding diu dong dou du duan dui dun duo e ei en eng er fa fan fang fei fen feng fo fou fu ga gai gan gang gao ge gei gen geng gong gou gu gua guai guan guang gui gun guo
ha hai han hang hao he hei hen heng hong hou hu hua huai huan huang hui hun huo ji jia jian jiang jiao jie jin jing jiong jiu ju juan jue jun ka kai kan kang kao ke kei ken keng kong kou ku kua kuai kuan kuang kui kun kuo
la lai lan lang lao le lei leng li lia lian liang liao lie lin ling liu lo long lou lu luan lun luo lv lve ma mai man mang mao me mei men meng mi mian miao mie min ming miu mo mou mu na nai nan nang nao ne nei nen neng ni nian niang niao nie nin ning niu nong nou nu nuan nuo nv nve o ou
pa pai pan pang pao pei pen peng pi pian piao pie pin ping po pou pu qi qia qian qiang qiao qie qin qing qiong qiu qu quan que qun ran rang rao re ren reng ri rong rou ru rua ruan rui run ruo
sa sai san sang sao se sen seng sha shai shan shang shao she shei shen sheng shi shou shu shua shuai shuan shuang shui shun shuo si song sou su suan sui sun suo ta tai tan tang tao te teng ti tian tiao tie ting tong tou tu tuan tui tun tuo
wa wai wan wang wei wen weng wo wu xi xia xian xiang xiao xie xin xing xiong xiu xu xuan xue xun ya yan yang yao ye yi yin ying yo yong you yu yuan yue yun za zai zan zang zao ze zei zen zeng zha zhai zhan zhang zhao zhe zhei zhen zheng zhi zhong zhou zhu zhua zhuai zhuan zhuang zhui zhun zhuo zi zong zou zu zuan zui zun zuo`.split(/\s+/));

// Chữ có dấu thanh → chữ gốc (giữ nguyên độ dài để cắt lại được chuỗi gốc)
const base = (c) => zh.toneless(c) || (c === 'ü' || c === 'Ü' ? 'v' : '');

// Tách một cụm pinyin liền thành đúng `n` âm tiết (trả null nếu không tách được). rOk: cho phép âm cuối có đuôi r (儿 cuộn lưỡi).
function splitRun(run, n, rOk) {
  const b = [...run].map(base).join('');
  if (b.length !== [...run].length) return null;
  const chars = [...run], memo = new Map();
  const go = (i, k) => {
    if (i === b.length) return k === 0 ? [] : null;
    if (k === 0) return null;
    const key = i + ',' + k;
    if (memo.has(key)) return memo.get(key);
    let res = null;
    for (let L = Math.min(6, b.length - i); L >= 1 && !res; L--) {
      const s = b.slice(i, i + L);
      const ok = SYL.has(s) || (rOk && i + L === b.length && s.length > 1 && s.endsWith('r') && SYL.has(s.slice(0, -1)));
      if (!ok) continue;
      const rest = go(i + L, k - 1);
      if (rest) res = [chars.slice(i, i + L).join(''), ...rest];
    }
    memo.set(key, res);
    return res;
  };
  return go(0, n);
}

// Pinyin của sổ → các âm tiết, đúng số chữ của từ
function splitPinyin(w, py) {
  const clean = String(py).replace(/ɑ/g, 'a').replace(/[’'`]/g, ' ').replace(/[^\p{L}\s]/gu, ' ').trim();
  const runs = clean.split(/\s+/).filter(Boolean);
  const chars = [...w];
  // 儿 cuộn lưỡi: 儿 đứng sau chữ khác và pinyin không có âm "er" riêng cho nó
  const erhua = chars.filter((c, i) => c === '儿' && i > 0).length;
  for (const nEr of erhua ? [erhua, 0] : [0]) {
    const total = chars.length - nEr;
    // chia số âm tiết cho từng cụm: thử mọi cách (cụm ít, từ ngắn)
    const parts = [];
    const tryRuns = (ri, left) => {
      if (ri === runs.length) return left === 0;
      for (let k = 1; k <= left - (runs.length - ri - 1); k++) {
        const s = splitRun(runs[ri], k, nEr > 0);
        if (!s) continue;
        parts.push(...s);
        if (tryRuns(ri + 1, left - k)) return true;
        parts.splice(parts.length - s.length);
      }
      return false;
    };
    if (runs.length && tryRuns(0, total)) return parts;
  }
  return null;
}

const POS = { 'danh': 'n', 'động': 'v', 'tính': 'adj', 'phó': 'adv', 'lượng': 'm', 'giới': 'prep', 'trợ': 'part', 'đại': 'pron', 'liên': 'conj', 'số': 'num' };
const posOf = (s) => { const m = String(s).toLowerCase().match(/\((danh|động|tính|phó|lượng|giới|trợ|đại|liên|số)\b/); return m ? POS[m[1]] : ''; };
// Bỏ nhãn từ loại đầu dòng: "(động từ ly hợp) Giúp đỡ", "(Lượng) Phút", "(tính) an toàn"
const dropPos = (s) => s.replace(/^\s*\((?:danh|động|tính|phó|lượng|giới|trợ|đại|liên|số)[^)]*\)\s*/i, '').trim();
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function meanings(text) {
  const lines = String(text).split(/\n+/).map(dropPos).map((l) => l.replace(/[,;\s]+$/, '').trim()).filter(Boolean);
  const vi = [];
  for (const l of lines) {
    for (let p of l.split(/[,;]/)) {
      p = p.replace(/…|\.\.\./g, ' ').replace(/\s+/g, ' ').trim();
      if (!p) continue;
      vi.push(p);
      // "Lớp (học)" → chấm đúng cả "lớp học"
      if (/\(.+\)/.test(p)) vi.push(p.replace(/[()]/g, ''));
    }
  }
  return { m: lines.length ? cap(lines[0].replace(/\s+/g, ' ')) : '', vi: [...new Set(vi)] };
}

// Gom các dòng [chữ Hán, pinyin, nghĩa] của nhiều sổ; skip: tập chữ Hán bỏ qua (dòng sai trong sổ, ghi ở data/zh/topic/bo-qua.tsv)
function collect(sources, skip = new Map()) {
  const byW = new Map(), notes = [];
  for (const { rows, hsk } of sources) {
    for (const [w0, py0, vi0] of rows) {
      const w = String(w0 || '').trim();
      if (!w || !py0 || !vi0) continue;
      if (skip.has(w)) { notes.push(`bỏ (danh sách bỏ qua): ${w} — ${skip.get(w)}`); continue; }
      if (zh.hanOnly(w) !== w) { notes.push(`bỏ (không phải chữ Hán): ${w}`); continue; }
      const syl = splitPinyin(w, py0);
      if (!syl) { notes.push(`bỏ (không tách được pinyin): ${w} [${py0}]`); continue; }
      const py = syl.join(' ').toLowerCase(), { m, vi } = meanings(vi0);
      if (!vi.length) { notes.push(`bỏ (thiếu nghĩa): ${w}`); continue; }
      const old = byW.get(w);
      if (!old) { byW.set(w, { w, py, m, vi, pos: posOf(vi0), hsk }); continue; }
      if (old.py.replace(/\s/g, '') === py.replace(/\s/g, '')) {
        old.vi = [...new Set([...old.vi, ...vi])]; // nghĩa ghi ở cấp khác vẫn được chấm đúng
        if (old.hsk === hsk && !old.m.toLowerCase().includes(m.toLowerCase())) old.m += '; ' + m.charAt(0).toLowerCase() + m.slice(1);
      } else if (old.hsk === hsk && !zh.toneOfAny(old.py) && zh.toneOfAny(py)) {
        notes.push(`đổi sang cách đọc có thanh: ${w} [${py}] (bỏ [${old.py}])`);
        byW.set(w, { w, py, m, vi, pos: posOf(vi0), hsk });
      } else notes.push(`giữ cách đọc đầu: ${w} [${old.py}] (bỏ [${py}])`);
    }
  }
  return { raw: [...byW.values()], notes };
}
const readRows = (f) => JSON.parse(fs.readFileSync(f, 'utf8')).slice(1); // dòng đầu là tiêu đề

// Kênh HSK: data/zh/sheet/hsk<n>.json
function fromSheetDir(dir) {
  const files = fs.readdirSync(dir).filter((f) => /^hsk\d+\.json$/i.test(f)).sort((a, b) => parseInt(a.slice(3)) - parseInt(b.slice(3)));
  if (!files.length) throw new Error(`Không có hsk<n>.json trong ${dir}`);
  return collect(files.map((f) => ({ rows: readRows(path.join(dir, f)), hsk: parseInt(f.slice(3)) })));
}
// Kênh chủ đề: một sổ, mọi từ chung một mức (hsk = 1)
const fromSheetFile = (file, skip) => collect([{ rows: readRows(file), hsk: 1 }], skip);

module.exports = { fromSheetDir, fromSheetFile, splitPinyin, meanings };
