// Đổi emoji trong chữ hiển thị thành icon Hanzii (public/icons). Emoji không có trong bảng (👇 👋 🚪 …) chỉ là trang trí nên bị bỏ.
(function () {
  const MAP = {'💬':['fill_chat',0],'🏆':['fill_trophy',0],'🏅':['fill_trophy',0],'⚡':['fill_flash',0],'💥':['fill_flash',0],'🔥':['color_fire',1],'🎧':['fill_headphone',0],'🎁':['fill_voucher',0],'🎉':['fill_voucher',0],'🌹':['fill_voucher',0],'🍩':['fill_voucher',0],'🍦':['fill_voucher',0],'🧸':['fill_voucher',0],'🧴':['fill_voucher',0],'💸':['fill_voucher',0],'🎵':['fill_voucher',0],'💖':['fill_heart',0],'❤️':['fill_heart',0],'🫶':['fill_heart',0],'✅':['color_check',1],'💡':['fill_bulb',0],'🧠':['fill_bulb',0],'🤔':['fill_bulb',0],'✍️':['fill_pen',0],'✏️':['fill_pen',0],'📝':['fill_pen',0],'✂️':['fill_pen',0],'🔤':['fill_keyboard',0],'🔠':['fill_keyboard',0],'🔒':['fill_lock',0],'🔓':['fill_lock',0],'🔑':['fill_lock',0],'⏸':['fill_pause',0],'📲':['fill_phone',0],'📧':['fill_phone',0],'🏁':['fill_target',0],'🚩':['fill_target',0],'🎯':['fill_target',0],'🔎':['fill_search',0],'🔍':['fill_search',0],'⏱':['color_clock',1],'📖':['fill_book',0],'📚':['fill_book',0],'📘':['fill_book',0],'📄':['fill_book',0],'📊':['fill_vertical_chart',0],'🚀':['fill_plane',0],'🛩️':['fill_plane',0],'✈️':['fill_plane',0],'🏎️':['fill_plane',0],'📰':['fill_news',0],'📢':['fill_news',0],'⭐':['fill_star',0],'✨':['fill_star',0],'👑':['color_crown',1],'💎':['color_crown',1],'🔊':['fill_speaker',0],'💣':['fill_close',0],'🗣':['fill_speaker',0],'🐼':['mascot-face',1],'🦁':['mascot-face',1],'🐶':['mascot-face',1],'👤':['fill_user',0],'🙋':['fill_user',0],'🤝':['fill_user_group',0],'🥇':['fill_award',0],'🥈':['fill_award',0],'🥉':['fill_award',0]};
  const RANK = {'🥇':'g1','🥈':'g2','🥉':'g3'};
  const ANY = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF\u2B50\u2B06\u23E9-\u23FF\u2705\u274C\u267B\u265F\u2194-\u21AA]\uFE0F?/gu;
  const mk = (e) => {
    const m = MAP[e]; if (!m) return null;
    const i = document.createElement('i');
    i.className = 'hi' + (m[1] ? ' hcol' : '') + (RANK[e] ? ' ' + RANK[e] : '');
    i.style.setProperty('--hi', 'url(icons/' + m[0] + '.svg)');
    i.setAttribute('aria-hidden', 'true');
    return i;
  };
  const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'TITLE']);
  function fix(root) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), hit = [];
    // chỉ đụng vào nút chữ có emoji đổi được: bảng điều khiển giữ emoji lạ (EMOJI_KEEP), thay lại nút đó sẽ làm MutationObserver gọi fix mãi, treo trang
    for (let n = w.nextNode(); n; n = w.nextNode()) { if (!SKIP.has(n.parentNode.nodeName) && (n.nodeValue.match(ANY) || []).some((e) => MAP[e] || MAP[e.replace(/\uFE0F/g, '')] || !window.EMOJI_KEEP)) hit.push(n); }
    for (const n of hit) {
      const f = document.createDocumentFragment(); let last = 0; const s = n.nodeValue; ANY.lastIndex = 0;
      for (let m; (m = ANY.exec(s));) {
        if (m.index > last) f.appendChild(document.createTextNode(s.slice(last, m.index)));
        const k = MAP[m[0]] ? m[0] : m[0].replace(/\uFE0F/g, ''), e = MAP[k] ? mk(k) : null;
        if (e) f.appendChild(e); else if (window.EMOJI_KEEP) f.appendChild(document.createTextNode(m[0]));
        last = m.index + m[0].length;
      }
      if (last < s.length) f.appendChild(document.createTextNode(s.slice(last)));
      n.parentNode.replaceChild(f, n);
    }
  }
  let q = false;
  new MutationObserver(() => { if (q) return; q = true; queueMicrotask(() => { q = false; fix(document.body); }); })
    .observe(document.body, { childList: true, subtree: true, characterData: true });
  fix(document.body);
})();
