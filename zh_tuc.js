// Che từ tục / xúc phạm / nhạy cảm bằng tiếng Trung trong bình luận hiện lên màn live (ô Câu trả lời). dict.che gọi file này.
//
// Chấm điểm vẫn dùng bình luận gốc (zh.js); chỉ chữ HIỆN lên màn bị thay bằng *****. Ba lớp:
//   1. Chữ Hán: tìm từ cấm trong dãy chữ Hán của bình luận, bỏ qua dấu cách / dấu chấm chen giữa ("操.你.妈", "傻 逼" cũng bị che).
//   2. Pinyin: viết tắt hay gõ ("cnm", "nmsl", "wcnm") và cụm pinyin ("cao ni ma", "sha bi"), không phân biệt dấu thanh / số thanh.
//   3. Viết dính: pinyin dài, dính liền ("caonima", "shabi") che nếu chứa cụm cấm đủ dài để không trùng từ thường.
//
// Nguyên tắc: KHÔNG đưa chữ đơn hay từ thường gặp trong giáo trình (死, 滚, 笨, 垃圾, 鬼…) vì người học gõ đúng từ vựng HSK cũng bị che oan.
// Chỉ đưa từ chửi, từ tục, từ tình dục, bạo lực nhắm vào người, và vài tên nhạy cảm (phát xít, tà giáo bị cấm).
// `node check_zh_tuc.js` kiểm tra không từ nào trong kho HSK (chữ Hán, pinyin, nghĩa) bị che. Thêm dần khi đọc nhật ký bình luận (npm run binh-luan).
const HAN = /\p{Script=Han}/u;

// ---- 1. Chữ Hán (chuỗi Hán liền nhau, đã bỏ dấu cách chen giữa) ----
const HAN_TUC = [
  // chửi mẹ, chửi bậy
  '操你妈', '操你妹', '操你', '草你妈', '草泥马', '艹你', '日你妈', '日你', '肏', '干你娘', '干你妈', '幹你娘', '他妈的', '他媽的', '妈的', '媽的', '你妈的', '你媽的',
  '妈逼', '妈比', '我操', '我草', '特么', '特麼', '他娘的', '他奶奶的', '去你妈', '滚蛋', '滾蛋', '滚你妈', '滚开', '给我滚',
  // bộ phận, tình dục
  '鸡巴', '雞巴', '鸡鸡', '屌', '屄', '傻逼', '傻比', '傻屄', '煞笔', '煞筆', '沙比', '装逼', '裝逼', '牛逼', '婊子', '妓女', '妓院', '嫖娼', '嫖客', '做爱', '做愛',
  '性交', '强奸', '強姦', '轮奸', '輪姦', '约炮', '約炮', '一夜情', '色情', '黄色网站', '成人影片', '成人电影', '自慰', '手淫', '乳房', '阴茎', '阴道', '阴蒂', '精液', '淫荡', '淫蕩',
  '骚货', '騷貨', '荡妇', '蕩婦', '贱人', '賤人', '贱货', '賤貨', '骚逼',
  // xúc phạm, nhắm vào người
  '王八蛋', '王八', '混蛋', '混账', '混賬', '狗屎', '狗日的', '狗娘养的', '狗東西', '狗东西', '畜生', '畜牲', '杂种', '雜種', '白痴', '白癡', '脑残', '腦殘', '智障', '弱智', '低能儿',
  '废物', '廢物', '蠢货', '蠢貨', '蠢猪', '蠢豬', '猪头', '豬頭', '傻子', '神经病', '贱种', '賤種', '败类', '敗類', '丑八怪', '醜八怪',
  '死全家', '全家死光', '死妈', '死媽', '去死', '你去死', '快去死', '死开', '死開', '杀了你', '殺了你', '弄死你', '搞死你', '砍死', '打死你', '捅死', '自杀', '自殺', '去跳楼', '跳楼吧',
  // kỳ thị, phát xít, nhạy cảm
  '黑鬼', '黑奴', '支那', '棒子', '小日本', '日本鬼子', '鬼子', '纳粹', '納粹', '希特勒', '法轮功', '法輪功', '邪教', '恐怖分子', '恐怖袭击', '恐怖襲擊', '毒品', '吸毒', '贩毒', '販毒',
];
// 傻B / 煞B / SB 等ký tự Latin dính chữ Hán
const HAN_LATIN = /[傻煞沙装裝牛][bB]\b|[bB]\s?[逼比屄]/gu;

// Bỏ mục trùng, dài trước ngắn (để "操你妈" ăn hết cụm thay vì chỉ "操你")
const LIST = [...new Set(HAN_TUC)].map((w) => [...w]).sort((a, b) => b.length - a.length);
const GAP = /^[\s.,;:_*\-~·、，。！!？?​　]{0,2}$/; // chen giữa hai chữ Hán

function maskHan(s) {
  s = s.replace(HAN_LATIN, '*****');
  const H = []; // chữ Hán: ký tự + vị trí trong chuỗi (theo đơn vị UTF-16)
  let i = 0;
  for (const ch of s) { if (HAN.test(ch)) H.push({ ch, i, j: i + ch.length }); i += ch.length; }
  if (!H.length) return s;
  const spans = [];
  for (let k = 0; k < H.length; k++) {
    for (const w of LIST) {
      if (k + w.length > H.length) continue;
      let ok = true;
      for (let n = 0; n < w.length && ok; n++) {
        const h = H[k + n];
        if (h.ch !== w[n]) ok = false;
        else if (n && !GAP.test(s.slice(H[k + n - 1].j, h.i))) ok = false;
      }
      if (ok) { spans.push([H[k].i, H[k + w.length - 1].j]); k += w.length - 1; break; }
    }
  }
  let out = '', pos = 0;
  for (const [a, b] of spans) { out += s.slice(pos, a) + '*****'; pos = b; }
  return (out + s.slice(pos)).replace(/(\*{5}[\s.,_-]*){2,}/g, (m) => '*****' + (/\s$/.test(m) ? ' ' : '')); // các từ cấm liền nhau gộp một *****
}

// ---- 2. Pinyin ----
// Viết tắt / một từ, so sau khi bỏ dấu thanh
const PY_TAT = new Set(('cnm cnmb wcnm nmsl nmb nmd nmlgb mlgb tmd tnnd wdnmd rnm rnmb gnn gnnd sb sbs sjb ' +
  'caonima caoni shabi wori ricao ricaoni tamade nimade nimasile gundan qusi nimasi wangbadan hundan jiba biaozi zuoai caonimade').split(' '));
// Cụm 2–3 âm tiết viết rời, âm tiết cách nhau dấu cách (đã bỏ dấu thanh)
const PY_CUM = new Set(['cao ni ma', 'cao ni', 'sha bi', 'wo ri', 'ri ni ma', 'ta ma de', 'ni ma de', 'ni ma si le', 'gun dan', 'ni qu si', 'si quan jia',
  'wang ba dan', 'hun dan', 'ji ba', 'bai chi', 'nao can', 'zhi zhang', 'biao zi', 'zuo ai', 'cao ni da ye', 'gan ni niang', 'gou ri de', 'gou ri']);
// Chuỗi dính liền đủ dài để không trùng từ thường (≥ 6 ký tự): token chứa là che
const PY_DINH = /caonima|shabi|wangbadan|nimasile|siquanjia|ganniang|wdnmd|nmlgb|wcnm|nmsl|gouri|cnmb/;

const fold = (s) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[0-5]/g, '').replace(/ü/g, 'v');
const pyTok = (low) => { const a = fold(low); return /^[a-z]+$/.test(a) && (PY_TAT.has(a) || (a.length >= 4 && PY_DINH.test(a))); };
const pyCum = (parts) => PY_CUM.has(parts.map(fold).join(' '));

// ---- Âm tiết pinyin (không thanh): token viết dính toàn âm tiết hợp lệ ("shitang", "hudie") là pinyin, không phải tiếng Anh ----
// Để dict.che không bỏ sót / che oan vì trùng chữ Anh: "die" (爹 / 蝶), "hate" (ha te), "shitang" chứa "shit". Lấy từ kho HSK + vài âm tiết chuẩn.
const SYL = new Set(('a ai an ang ao ba bai ban bang bao bei ben bi bian biao bie bing bo bu cai can cang cao cen ceng cha chan chang chao che chen cheng chi chong chou chu chua chuan chuang chui chun ci cong cu cui cuo da dai dan dang dao de dei deng di dia dian dianr diao die ding dong dou du duan dui dun dunr duo e ei en eng er fa fan fang fei fen feng fo fou fu ga gai gan gang gao ge gei gen geng gong gou gu gua guan guang gui guo ha hai hair han hang hao he hei hen hong hou hu hua huai huan huang huar hui huir hun huo huor ji jia jian jiang jiao jie jin jing jiu ju juan jue ka kai kan kang kao ke kei ken kong kongr kou ku kua kuai kuair kun la lai lan lang lao le lei leng li lia lian liang lie ling liu long lou lu lue lun luo lv lve ma mai man mang mao me mei men meng mi mian ming mo mu na nai nan nang nao nar ne nei neng ni nia nian niao nin ning niu nong nu nuan nue nuo nv nve ou pa pai pang pao pei pen peng pi pian piao ping po pou pu qi qia qian qiang qiao qie qin qing qiu qu quan que rai ran rang re ren reng ri rong rou ru rua ruan rui sa sai san se sei sen seng sha shan shang shao she shei shen sheng shi shir shou shu shua shuai shuang shui shun shuo si song su suan sui sun suo ta tai tan tang tao te tei teng ti tia tian tiao tiaor tie ting tong tou tu tuan tui tun tuo wa wai wan wang wanr wei wen weng wo wu xi xia xian xiang xiao xiar xie xin xing xiong xiu xu xuan xue xun ya yan yang yao ye yi yin ying yong you yu yuan yue yun zai zan zang zao zei zen zeng zha zhan zhang zhao zhe zhei zhen zheng zher zhi zhong zhou zhu zhua zhuang zhun zhuo zi zong zou zu zui zuo').split(' '));
function isPinyin(a) { // a: chữ thường a–z đã bỏ dấu; phân tách được hoàn toàn thành âm tiết thì đúng
  if (!/^[a-z]+$/.test(a) || a.length > 40) return false;
  const ok = new Array(a.length + 1).fill(false); ok[0] = true;
  for (let i = 1; i <= a.length; i++) for (let l = 1; l <= 6 && l <= i && !ok[i]; l++) if (ok[i - l] && SYL.has(a.slice(i - l, i))) ok[i] = true;
  return ok[a.length];
}

module.exports = { maskHan, pyTok, pyCum, isPinyin, HAN_TUC, PY_TAT, PY_CUM, PY_DINH };
