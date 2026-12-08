// Người chơi ảo (bot) cho live thật: lấp chỗ trống lúc mới mở live, khi còn ít người xem, để khung nào cũng chạy được
// (Thế chữ cần đủ 2 người mỗi đội mới bắt đầu; ô chữ cần có người giải hàng mới mở được từ khoá…).
// Chơi như người thật: lúc đúng lúc sai, có độ trễ, đôi khi gõ sai rồi sửa. Tên không gắn nhãn trên màn live, NHƯNG
// (server.js lo phần này): vào bục vinh danh và bảng vàng ngày như người thật (08/12/2026, nên bot chơi kém: xem mcq / typeWord), không được khen "nhanh nhất", không chiếm thứ hạng điểm
// của người thật, không làm MVP và không lập kỷ lục Thế chữ. Màn điều khiển đánh dấu 🤖 để người dẫn phân biệt.
// Số bot mỗi câu do server.js tính (botCtx): càng nhiều người thật bình luận thì càng ít bot.
// Khung "ai đúng trước thì ăn" (ô chữ, Thế chữ): khi có người thật thì bot trả lời muộn và ít hơn để nhường.
const NAMES = [
  'Bảo Ngọc', 'Công tử họ Trần', 'Học tiếng Trung cùng Mai', 'Tiểu Bảo', 'Linh Chi', 'Gà con lon ton', 'Phương Thảo', 'Hải Yến',
  'Thanh Tùng', 'Mập Mạp Vui Vẻ', 'Ngân Hà', 'Sinh viên năm nhất', 'Đức Anh', 'Kẹo bông gòn', 'Gia Bảo', 'Bé Bơ',
];
const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (a) => {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
};

// Gõ sai kiểu người thật: thiếu 1 chữ cái hoặc đảo 2 chữ cái
function typo(w) {
  const c = [...w];
  if (c.length < 2) return w + w;
  const i = Math.floor(Math.random() * (c.length - 1));
  if (Math.random() < 0.5) c.splice(i, 1);
  else [c[i], c[i + 1]] = [c[i + 1], c[i]];
  return c.join('');
}

// Săn lỗi: người nghi nhầm một từ đúng thường "sửa" nó sang dạng khác (thêm/bớt s, ed), không gõ ra chữ vô nghĩa
function misfix(w) {
  const opts = [w.endsWith('s') ? w.slice(0, -1) : w + 's', w.endsWith('ed') ? w.slice(0, -2) : w.endsWith('e') ? w + 'd' : w + 'ed'];
  return pick(opts);
}

// onChat(user, text): đưa bình luận vào game như bình luận TikTok. isLive(round): câu đó còn đang hỏi không
// (đã sang công bố / câu khác thì bot thôi gõ, để đáp án không rơi vào màn công bố).
const zhDecoy = (r, y) => (r.zh?.kind === 'pinyin' ? require('./zh').toneless(y.r) : r.zh?.kind === 'nghia' ? y.m : y.w); // bản Hanzii
exports.create = ({ onChat, isLive = () => true }) => {
  const timers = [];
  const clear = () => timers.splice(0).forEach(clearTimeout);
  const userOf = (n) => ({ uid: `bot:${n}`, name: n, avatar: '', bot: true });
  const crowd = (k, skip = new Set()) => shuffle(NAMES.filter((n) => !skip.has(`bot:${n}`))).slice(0, k).map(userOf);
  const later = (r, s, fn) => timers.push(setTimeout(() => isLive(r) && fn(), Math.max(0.3, s) * 1000));
  // r.finGrace = giây đồng hồ đứng của câu về đích dùng chung (server.js markFinish): bot chờ hết màn chuyển rồi mới gõ
  const at = (r, u, s, text) => later(r, s + (r.finGrace || 0), () => onChat(u, text));

  // Trắc nghiệm (Word, Điền từ, Đọc nhanh, Nghe – nghĩa, Đố nhanh…): ~40% đúng (08/12/2026, trước 60%), chỉ tính lần chọn đầu.
  // Khung mới ghi đáp án A–D (round.wq) thì bot gõ chữ cái; khung gốc ghi 1–4 thì gõ số.
  function mcq(r, users) {
    const sec = r.sec, letters = !!r.wq;
    for (const u of users) {
      if (Math.random() < 0.35) continue; // không phải bot nào cũng trả lời mọi câu
      const k = Math.random() < 0.4 ? r.answerIdx : pick([0, 1, 2, 3].filter((i) => i !== r.answerIdx));
      const label = letters ? (Math.random() < 0.7 ? 'ABCD' : 'abcd')[k] : String(k + 1);
      // 08/12/2026: chậm hơn để người thật kịp giành điểm nhanh (trước 40% bot trả lời ngay 30–60% thời gian câu)
      at(r, u, Math.random() < 0.2 ? rand(0.45, 0.65) * sec : rand(0.55 * sec, Math.max(0.6 * sec, sec - 1.5)), label);
    }
  }






  // Nghe & gõ chính tả: phần lớn đợi gợi ý; thỉnh thoảng gõ sai chính tả trước rồi sửa.
  // Dùng chung cho Thêm bớt 1 chữ ('oneletter'): r.grace = giây đồng hồ đứng của câu về đích đầu tiên (màn chuyển) → bot chờ hết rồi mới gõ;
  // gõ trật thì hay gõ lại nguyên chữ trên màn (r.one.q.s) như người thật.
  function typeWord(r, users, bank) {
    const sec = r.sec, { w } = r.word, g = r.grace || 0, shown = r.one?.q.s;
    const miss = () => (shown && Math.random() < 0.5 ? shown : typo(w));
    for (const u of users) {
      if (Math.random() < 0.35) continue;
      if (Math.random() < 0.3) { // 08/12/2026: ~30% gõ đúng (trước 50%), bot vào bảng vàng nên phải kém người thật
        if (Math.random() < 0.2) at(r, u, g + rand(0.3, 0.5) * sec, miss());
        at(r, u, g + rand(0.6 * sec, Math.max(0.65 * sec, sec - 1.5)), w); // 08/12/2026: gõ đúng muộn hơn (trước từ 40% thời gian câu)
      } else at(r, u, g + rand(0.2 * sec, sec - 1.5), Math.random() < 0.6 ? zhDecoy(r, pick(bank())) : miss());
    }
  }

  // Đoán quốc kỳ (26/11/2026): bot KHÔNG gõ đúng trước mốc 10 giây (FLAG_OPTS_SEC của server.js), để lúc chưa có người thật đoán đúng thì
  // 4 gợi ý vẫn hiện như luật người dùng đặt. Trước mốc chỉ có vài bot đoán trật sang nước khác (hiện ✗); sau mốc ~55% gõ đúng, số còn lại
  // gõ nhầm một trong 3 tên nhiễu. Có người thật đang chơi thì ít bot gõ đúng hơn và gõ muộn hơn.
  const FLAG_OPTS = 10;



  return {
    names: () => [...NAMES],
    cancel: clear,

    // ctx = { active: số bot câu này, real: số người thật đang chơi, bank(): kho từ }
    onQuestion(r, { active, bank, real = 0 }) {
      clear();
      if (active <= 0) return;
      const users = crowd(active);
      if (r.mode === 'mcq') return mcq(r, users);
      return typeWord(r, users, bank); // 'type', 'emoji', 'irrfill', 'oneletter' (Đoán emoji, Chia động từ, Thêm bớt 1 chữ: r.word.w là đáp án; Tìm bất quy tắc là 'mcq') và chế độ gõ từ cũ
    },


  };
};
