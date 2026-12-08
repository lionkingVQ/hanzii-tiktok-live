// KỊCH BẢN LỜI DẪN của Panda trên live Hanzii (giọng đọc; không hiện chữ lên màn). Gốc từ bản Migii TOEIC: lời của các khung
// tiếng Anh (Bricky, Săn từ…) vẫn giữ nhưng không dùng ở kênh Hanzii; lời dùng chung (quảng cáo, hỏi câu Word) đã đổi sang tiếng Trung.
//
// Mỗi mục là một danh sách câu. Game đọc hết danh sách theo thứ tự xáo ngẫu nhiên rồi mới quay lại câu cũ,
// nên mục nào nghe lặp thì thêm câu vào mục đó. Sửa lời ngay trong file này, không cần đụng index.html.
//
// Chỗ game tự điền: {ten} tên người chơi · {ds} vài tên nối bằng "và" · {n} con số · {d} số điểm · {qua} tên quà
//   {k} số người · {khung} tên khung chơi · {x} đáp án · {m} nghĩa tiếng Việt · {app} tên app · {toeic} chữ TOEIC
//   {chu_de} tên chủ đề của bảng Hái từ
//   ({app}, {toeic} viết theo cách đọc, đặt ở SAY_APP / SAY_TOEIC trong index.html.)
//
// Luật nội dung (CLAUDE.md, thuong-hieu.md): nói về điểm thi thì dùng "ước tính"; phần luyện miễn phí là Part 1, 2, 5;
//   không nói app được ETS xác nhận; không hứa kết quả; không gọi tên người chơi ảo.
window.KB = {
  // ---------- 1. Vào khung chơi (màn nghỉ giữa hai lượt) ----------
  // Lần đầu một khung xuất hiện (và cứ 5 lần một lần) Panda đọc đủ luật — lời đủ nằm ở SEG_INTRO trong index.html.
  // Các lần còn lại: một câu "sang_khung" + một câu luật gọn của khung đó.
  sang_khung: [
    'Đến giờ {khung}!',
    'Tiếp theo là {khung}!',
    'Mình sang {khung} nào cả nhà!',
    'Lượt mới: {khung}!',
    '{khung} quay lại rồi đây!',
    'Chuẩn bị nhé, {khung} sắp bắt đầu!',
    'Ai sẵn sàng cho {khung} chưa?',
    'Giờ mình chơi {khung} nha!',
  ],
  // ten: tên khung khi đọc · gon: luật gọn · chao: câu chỉ cách chơi cho người mới vào · moi: câu mời khi lâu không ai trả lời
  khung: {
    word: {
      ten: 'đố nhanh',
      gon: ['Gõ A, B, C hoặc D, ai đúng nhanh nhất thì máy bay bay xa nhất!', 'Có câu chọn nghĩa, có câu chọn chữ Hán, có câu chọn pinyin. Gõ chữ cái của đáp án nha!', 'Thấy đáp án là gõ A, B, C hay D liền nhé!', 'Trả lời đúng để máy bay của bạn bay nhanh hơn nha!', 'Câu cuối là chặng về đích, cố lên nhé!'],
      chao: ['Gõ A, B, C hoặc D vào bình luận để chơi cùng nha!', 'Vào chơi luôn nè, gõ chữ cái đáp án nhé!'],
      moi: ['Mọi người đang xem ơi, gõ A, B, C hoặc D vào bình luận để chơi cùng nha!', 'Ai đang xem thì thử một câu đi nào, chỉ cần gõ một chữ cái thôi!'],
    },
    // ---- Bản Hanzii ----
    zhpinyin: {
      ten: 'gõ pinyin',
      gon: ['Nhìn chữ Hán, gõ pinyin vào bình luận nhé, không cần dấu thanh!', 'Gõ pinyin không dấu là được, ví dụ xuexi nha!', 'Chữ cái gợi ý sẽ mở dần, gõ sai thì gõ lại nhé!'],
      chao: ['Nhìn chữ Hán trên màn hình rồi gõ pinyin để chơi cùng nha!'],
      moi: ['Mọi người đang xem ơi, chữ Hán này đọc thế nào? Gõ pinyin vào bình luận nhé!'],
    },
    zhhanzi: {
      ten: 'viết chữ Hán',
      gon: ['Nhìn nghĩa và pinyin, gõ chữ Hán vào bình luận nhé!', 'Bật bàn phím tiếng Trung lên và gõ chữ Hán nha!'],
      chao: ['Có bàn phím tiếng Trung thì vào gõ chữ Hán cùng nha!'],
      moi: ['Từ này viết chữ Hán thế nào? Gõ vào bình luận nhé!'],
    },
    zhnghia: {
      ten: 'đoán nghĩa',
      gon: ['Nhìn chữ Hán, gõ nghĩa tiếng Việt vào bình luận nhé!', 'Gõ không dấu cũng được tính nha!'],
      chao: ['Biết nghĩa chữ Hán này không? Gõ vào bình luận để chơi cùng nha!'],
      moi: ['Mọi người đang xem ơi, chữ Hán này nghĩa là gì? Gõ tiếng Việt vào bình luận nhé!'],
    },
    zhnghe: {
      ten: 'nghe chọn chữ',
      gon: ['Nghe Panda đọc rồi chọn chữ Hán đúng, gõ A, B, C hoặc D nhé!'],
      chao: ['Nghe từ tiếng Trung rồi gõ A, B, C hoặc D để chơi cùng nha!'],
      moi: ['Nghe kỹ nè, chữ Hán nào đúng? Gõ A, B, C hoặc D nhé!'],
    },
  },
  // Khung không có câu riêng ở trên thì dùng hai mục này.
  chao_cach_choi: ['Gõ số từ một đến bốn vào bình luận để chơi cùng nha!', 'Vào chơi luôn nè, gõ số một, hai, ba hoặc bốn nhé!', 'Trả lời đúng nhanh nhất được mười điểm đó!'],
  moi_choi: ['Mọi người đang xem ơi, gõ số một đến bốn vào bình luận để chơi cùng nha!', 'Ai đang xem thì thử sức đi nào, chỉ cần gõ một con số thôi!'],

  // ---------- 2. Trong lượt chơi ----------
  cau_dau: ['Lượt {n} bắt đầu!', 'Vào lượt {n} nào!', 'Lượt {n}, câu đầu tiên!', 'Bắt đầu lượt {n} nhé!'],
  cau_cuoi: ['Câu cuối cùng rồi!', 'Câu chót của lượt này!', 'Còn đúng một câu nữa thôi!', 'Câu cuối, cơ hội lật kèo đây!'],
  // Câu nhắc cách gõ: chỉ đọc ở câu 1, câu 2 và mỗi ba câu một lần (màn hình luôn có hướng dẫn).
  nhac_abcd: ['Gõ A, B, C hoặc D!', 'Chọn A, B, C hay D nhé!', 'Gõ chữ cái đáp án vào bình luận nha!', 'A, B, C hay D đây?'],
  // Lời vào câu hỏi theo từng kiểu câu.
  hoi_w2m: ['Câu tiếp theo nè!', 'Từ này nghĩa là gì?', 'Nghe nè!', 'Ai biết nghĩa từ này?', 'Từ này quen không cả nhà?', 'Từ tiếp theo đây!'],
  hoi_m2w: ['Chữ Hán nào mang nghĩa này?', 'Từ nào mang nghĩa này?', 'Ai chọn được từ đúng nào?', 'Nghĩa này là chữ nào nhỉ?', 'Chọn chữ Hán đúng nha!'],
  // chặng về đích dùng chung cho các khung chưa có cách riêng (server.js markFinish): {x} = "câu cuối" / "bảng cuối" / "hàng cuối" / "vòng từ khoá"
  ve_dich: ['Về đích rồi cả nhà! {x}, mọi điểm nhân đôi nhé!', 'Chặng về đích! {x} này điểm nhân đôi, cơ hội lật kèo đây!', 'Vào chặng về đích! {x}, ai đúng là được điểm gấp đôi!'],
  // Người thật trả lời đúng đầu tiên trong câu.
  dung_dau: [
    'Chính xác! {ten} trả lời đúng đầu tiên!',
    'Wow, {ten} nhanh quá!',
    '{ten} đã có đáp án đúng! Còn ai nữa không nào?',
    '{ten} mở điểm rồi!',
    'Nhanh như chớp, {ten} ơi!',
    '{ten} đúng rồi, ai theo kịp không?',
    'Có người đúng rồi, là {ten}!',
    '{ten} gõ nhanh ghê!',
  ],

  // ---------- 3. Công bố đáp án ----------
  dap_an: ['Đáp án là {x}', 'Đáp án đúng là {x}', 'Chính là {x}', 'Câu này chọn {x}'],
  // Gọi tên người thật sau mỗi câu.
  khen: ['Chúc mừng {ds}!', 'Giỏi lắm {ds}!', '{ds} đúng rồi nha!', 'Điểm về tay {ds}!', 'Chuẩn luôn {ds}!', 'Hay quá {ds}!'],
  khen_dong: ['{n} bạn đã đúng, chúc mừng {ds}!', '{n} bạn trả lời đúng, trong đó có {ds}!', 'Tới {n} bạn đúng luôn, giỏi lắm {ds}!'],
  nhanh_nhat: ['{ten} nhanh nhất!', 'Nhanh nhất câu này là {ten}!', '{ten} gõ nhanh nhất câu này!'],
  tiec: ['Tiếc quá {ds}, câu sau cố lên nhé!', '{ds} suýt đúng rồi, câu sau nha!', 'Không sao nha {ds}, câu sau gỡ lại!', '{ds} ơi, nhớ từ này nhé!'],
  chuoi: ['Quá đỉnh! {ten} đã đúng {n} câu liên tiếp!', '{ten} đúng liền {n} câu, ghê thật!', '{n} câu liên tiếp rồi {ten} ơi!', 'Chuỗi {n} câu đúng của {ten}, ai cản được đây?'],
  // Nhiều người cùng đạt chuỗi trong một câu: đọc một câu chung ({k} = số người)
  chuoi_nhieu: ['{ds} cùng đúng {n} câu liên tiếp!', 'Tới {k} bạn đúng liền {n} câu, có {ds}!', '{ds} đều đang có chuỗi {n} câu đúng!'],
  // Không đọc số điểm (06/12/2026): câu này phải chờ lượt đọc, đến lúc đọc thì điểm trên màn thường đã tăng → nghe lệch số
  dan_dau: ['{ten} đã vươn lên dẫn đầu!', '{ten} vượt lên dẫn đầu rồi!', 'Ngôi đầu đổi chủ! {ten} đang dẫn đầu!', 'Dẫn đầu bây giờ là {ten}!'],

  // ---------- 4. Vinh danh cuối lượt ----------
  vo_dich: [
    'Xin chúc mừng! {ten} vô địch lượt {n} với {d} điểm!',
    'Quán quân lượt {n} là {ten}, {d} điểm!',
    '{ten} về nhất lượt {n} với {d} điểm, quá giỏi!',
    'Lượt {n} gọi tên {ten}! {d} điểm!',
    'Vỗ tay cho {ten} nào! {d} điểm, đứng đầu lượt {n}!',
  ],
  buc_trong: ['Bục vinh danh đang chờ bạn đấy!', 'Lượt này chưa ai lên bục, lượt sau là của bạn!', 'Bục còn trống, ai lên trước nào?'],
  luot_sau: [
    'Lượt mới sắp bắt đầu rồi, chuẩn bị tinh thần nào!',
    'Nghỉ một chút rồi chơi tiếp nha!',
    'Ở lại chơi lượt sau nhé cả nhà!',
    'Lượt sau sắp tới rồi, đừng đi đâu nha!',
    'Ai chưa lên bục thì lượt sau phục thù nhé!',
  ],
  // Lời mời tải app: mỗi lần vinh danh đọc một câu.
  // mã giảm giá app HOCHANZII (08/12/2026), đọc lúc sang khung mới; chữ trên màn: #coupon trong index.html. Đọc "học {app}" (giọng Việt đọc HANZII không rõ)
  ma_giam: [
    'Tin vui cho cả nhà: nhập mã học {app}, viết liền không dấu, hai chữ i ở cuối, để được giảm giá năm mươi phần trăm app {app} nhé!',
    'Nhắc lại mã giảm giá năm mươi phần trăm app {app}: học {app}, viết liền không dấu, đang hiện trên màn hình đó!',
    'Muốn học tiếp sau live? Dùng mã học {app} trên màn hình để được giảm năm mươi phần trăm app {app} nha!',
    'Mã học {app} trên màn hình giúp cả nhà giảm giá năm mươi phần trăm app {app}. Đừng bỏ lỡ nhé!',
  ],
  quang_cao: [
    'Muốn ôn lại các từ vừa chơi? Tải app {app}, từ điển và học tiếng Trung trên điện thoại, có trên App Store và Google Play nhé!',
    'Các từ vừa rồi đều có trong app {app}. Tải về để ôn mỗi ngày nha!',
    'Thích học kiểu này thì tải app {app} nhé, học tiếng Trung ngay trên điện thoại!',
    'Chữ Hán nào chưa biết, tra ngay trong app {app}, có cả cách viết và phát âm. Tải về thử nha!',
    'Mỗi ngày vài phút ôn từ với app {app} nhé. Có trên App Store và Google Play!',
    'Chơi xong nhớ tải app {app} để ôn lại từ vựng nha cả nhà!',
  ],

  // ---------- 5. Quà và người mới vào ----------
  qua_nho: [
    'Cảm ơn {ten} đã tặng {qua}!',
    'Cảm ơn {ten} nha, {qua} đẹp quá!',
    '{ten} vừa tặng {qua}, cảm ơn bạn!',
    'Panda nhận được {qua} từ {ten} rồi, cảm ơn nhé!',
    'Cảm ơn {qua} của {ten}!',
  ],
  qua_to: [
    'Ôi! Cảm ơn {ten} đã tặng {qua}! Cảm ơn bạn rất nhiều!',
    'Trời ơi, {qua}! Cảm ơn {ten} nhiều lắm!',
    '{ten} chơi lớn quá! Cảm ơn {qua} của bạn!',
    'Cả nhà ơi, {ten} vừa tặng {qua}! Cảm ơn bạn rất nhiều!',
  ],
  // Chào người mới (gom 6 giây, tối đa một lần mỗi 20 giây); câu chỉ cách chơi đi kèm cách nhau ít nhất 45 giây.
  chao: ['Chào {ds}!', 'Xin chào {ds}!', 'Chào mừng {ds}!', '{ds} vào rồi kìa, xin chào!', 'Hello {ds}!', 'Chào {ds} nha!'],

  // ---------- 6. Mở đầu và kết thúc phiên ----------
  ket_thuc: [
    'Cảm ơn mọi người đã chơi cùng {app} hôm nay. Hẹn gặp lại các bạn ở phiên sau nhé!',
    'Phiên hôm nay tới đây thôi. Cảm ơn cả nhà đã chơi cùng {app}, hẹn gặp lại nhé!',
    'Cảm ơn cả nhà đã ở lại tới cuối! {app} hẹn mọi người phiên sau nha!',
  ],
};
