// Khán giả ảo để chạy thử game khi chưa lên live thật (node server.js --sim).
// Tên giống nick TikTok thật (người dùng 07/12/2026: đa dạng, kiểu "Công tử…", "Tiếng Trung siêu dễ"); giọng đọc đọc được
// (spokenName bỏ emoji, chữ Hán, dãy số dài) nên tên chủ yếu là chữ Việt.
const NAMES = [
  'Công tử Bạc Liêu', 'Tiếng Trung siêu dễ', 'Gấu trúc béo 🐼', 'Tiểu thư họ Lê', 'Học HSK mỗi ngày', 'Thu Trang', 'Mèo mập ú',
  'Đại ca xóm trọ', 'Hạ Vy 2k4', 'Trà sữa full topping', 'Tiểu Long Nữ', 'Nhím xù 🦔', 'Anh Ba Sài Gòn', 'Bé Na',
  'Cô giáo Hoa', 'Lão Tôn Ngộ Không', 'Mây lang thang', 'Hoàng Yến', 'Chị Mười bán bánh mì', 'Minh Khang', 'Cún con 2k5',
  'Mỹ Linh ❤️', 'Đi Trung Quốc du học', 'Tiểu Muội', 'Quang Huy', 'Nam Tiểu Tử', 'Sói già cô đơn', 'Bánh bao nhân thịt',
];
const CHATTER = ['hay quá', 'khó vậy', 'câu này dễ mà', 'ai biết không', '???', 'từ này học rồi mà quên', 'hihi', '😂😂', 'cho gợi ý đi',
  'mình đang ôn HSK 3', 'chữ này khó viết ghê', 'app tên gì vậy?', 'ad đọc lại được không', 'nghe giọng hay quá', 'mai thi HSK rồi 😭'];
// [tên, số xu, độ hay gặp]. Số xu lấy gần đúng theo bảng quà TikTok, chỉ để thử hiệu ứng.
// Chỉ giả lập 2 quà phổ biến nhất. Quà thật khác (tên lửa…) vẫn được cảm ơn theo mức xu ở trang game.
const GIFTS = [['Hoa hồng', 1, 70], ['Tim', 5, 30]];
exports.GIFTS = GIFTS;
const pickGift = () => {
  let r = Math.random() * GIFTS.reduce((s, g) => s + g[2], 0);
  for (const g of GIFTS) if ((r -= g[2]) <= 0) return g;
  return GIFTS[0];
};

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

const zhDecoy = (r, y) => (r.zh?.kind === 'pinyin' ? require('./zh').toneless(y.r) : r.zh?.kind === 'nghia' ? y.m : y.w); // bản Hanzii
exports.start = ({ onChat, onGift, onJoin, onEngage, bank }) => {
  const crowd = NAMES.map((name, i) => ({ uid: `sim:${i}`, name, avatar: '', skill: rand(0.15, 0.7) }));
  const timers = [];
  // finG = số giây đồng hồ đứng của câu về đích dùng chung (round.finGrace, server.js markFinish): mọi lịch gõ của câu đó dời theo
let finG = 0;
const later = (sec, fn) => timers.push(setTimeout(fn, (sec + finG) * 1000));

  setInterval(() => Math.random() < 0.3 && onJoin({ name: pick(NAMES) }), 4000);
  // bản Hanzii: khán giả ảo thả tim / chia sẻ / theo dõi để thấy điểm tương tác khi chạy thử
  if (onEngage) setInterval(() => {
    const u = pick(crowd), r = Math.random();
    onEngage(u, r < 0.8 ? 'like' : r < 0.93 ? 'share' : 'follow', r < 0.8 ? Math.ceil(rand(3, 20)) : 1);
  }, 4000);

  return {
    cancel() {
      timers.splice(0).forEach(clearTimeout);
    },
    onQuestion(round) {
      timers.splice(0).forEach(clearTimeout);
      finG = round.finGrace || 0;
      const { w } = round.word;
      const roundSec = round.sec;
      if (round.mode === 'mcq') {
        for (const u of crowd) {
          if (Math.random() < 0.15) continue;
          const right = Math.random() < u.skill + 0.3;
          const k = right ? round.answerIdx : pick([0, 1, 2, 3].filter((i) => i !== round.answerIdx));
          later(rand(2, roundSec - 1), () => onChat(u, String(k + 1)));
          if (Math.random() < 0.1) later(rand(1, roundSec), () => onChat(u, pick(CHATTER)));
        }
        return;
      }
      const g = round.grace || 0; // câu về đích đầu tiên: đồng hồ đứng g giây cho màn chuyển
      for (const u of crowd) {
        // Người giỏi trả lời sớm; người khác chờ gợi ý (35% / 70% thời gian).
        if (Math.random() < u.skill) {
          const at = Math.random() < 0.5 ? rand(3, roundSec * 0.4) : rand(roundSec * 0.35, roundSec * 0.95);
          later(g + at, () => onChat(u, w));
        } else if (Math.random() < 0.5) {
          // người chưa giỏi gõ sai (hiện ✗ chưa đúng)
          later(g + rand(2, roundSec * 0.9), () => onChat(u, zhDecoy(round, pick(bank()))));
        }
        if (Math.random() < 0.12) later(rand(1, roundSec), () => onChat(u, pick(CHATTER)));
      }
      if (Math.random() < 0.3) {
        const [g, d] = pickGift();
        // hoa hồng hay được tặng theo chuỗi
        const count = d === 1 && Math.random() < 0.4 ? 1 + Math.floor(Math.random() * 9) : 1;
        later(rand(2, roundSec - 2), () => onGift(pick(crowd), g, d, count));
      }
    },
  };
};
