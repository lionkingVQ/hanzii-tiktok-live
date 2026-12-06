// Bộ giao diện theo kênh (người dùng chốt 04/12/2026: dùng cả Bầu trời lẫn Đại dương, mỗi bản một kênh cho người xem đỡ nhàm).
//   node server.js --skin troi | bien      (hoặc biến môi trường SKIN; go_live.sh đọc SKIN trong .env)
//   xem thử không cần bật lại server: http://localhost:8788/?skin=bien
// Không có --skin thì game giữ giao diện thường (theme-light.css), không tải thêm gì.
//
// Một bộ giao diện (skins/<id>.js) gồm:
//   map, rgb   đổi bảng màu xanh ngọc của game sang màu khác (áp lên TOÀN BỘ CSS của game: <style> trong public/index.html + theme-light.css)
//   fireRgb    đổi màu riêng giao diện lửa của màn về đích (các luật có .fire, #embers, #boost)
//   bgCss, bg  lớp nền động chèn vào đầu #stage (.skinbg, và .skinfg phủ trước nếu có); class có tiền tố sb- để không đụng CSS của game
//   css        luật phủ lên màn chơi, màn chờ, vinh danh, màn kết
//   tr, trCss, trHtml  hiệu ứng chuyển cảnh riêng (lớp .skintr, chạy khi có class .go); tr = { swap, total } tính bằng ms, xem skinHold ở public/index.html
//   fin, finCss, finHtml  màn chuyển sang VỀ ĐÍCH riêng (lớp .skinfin, thay #boost); fin = { swap, total } ms, xem skinFinHold ở public/index.html;
//              server.js cho đồng hồ câu về đích đứng ít nhất fin.total (finWait)
// Màu đổi lúc server trả /skin.json (đọc CSS hiện tại của game), nên sửa CSS game xong không phải dựng lại gì.
const fs = require('fs');
const path = require('path');
const PUB = path.join(__dirname, 'public');
const SKINS = { troi: require('./skins/troi'), bien: require('./skins/bien') };

// Đổi bảng màu: mã hex (#abc123, %23abc123 trong SVG nhúng) và rgb(a) viết rời.
function recolor(css, t) {
  for (const [a, b] of Object.entries(t.map || {})) css = css.replace(new RegExp(`(#|%23)${a}\\b`, 'gi'), `$1${b}`);
  for (const [a, b] of Object.entries(t.rgb || {})) css = css.replace(new RegExp(a.split(',').join('\\s*,\\s*'), 'g'), b);
  return css;
}
// Giao diện lửa của game: chỉ đổi màu trong các luật có .fire, #embers, #boost và keyframes lửa; fn(r, g, b) → [r, g, b] hoặc null (giữ nguyên).
function recolorFire(css, fn) {
  const hex2 = (n) => n.toString(16).padStart(2, '0');
  const conv = (block) => block
    .replace(/(#|%23)([0-9a-f]{6})\b/gi, (m, p, h) => { const c = fn(parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4), 16)); return c ? p + c.map(hex2).join('') : m; })
    .replace(/(rgba?\(\s*)(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/g, (m, p, r, g, b) => { const c = fn(+r, +g, +b); return c ? p + c.join(', ') : m; });
  return css.replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@keyframes\s+(fireRing|okFlashFire|emberUp|manaFire)\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, conv)
    .replace(/([^{}]+)\{([^{}]*)\}/g, (m, sel, body) => (/\.fire\b|#embers|#boost/.test(sel) ? sel + '{' + conv(body) + '}' : m));
}
// CSS của game sau khi đổi màu theo bộ giao diện ('' nếu bộ đó không đổi màu gì).
function gameCss(t, css) {
  if (!Object.keys(t.map || {}).length && !t.fireRgb) return '';
  css = recolor(css, t);
  return t.fireRgb ? recolorFire(css, t.fireRgb) : css;
}

// Màn chờ, vinh danh, màn kết vốn có nền đặc để che màn chơi nằm dưới. Bộ giao diện cho các màn đó trong suốt (để thấy lớp nền động),
// nên lúc chúng hiện thì giấu màn chơi đi.
const COMMON = `
html[data-skin] #stage.fly .wrap:not(.hunt) .bb{animation:skBb .5s ease-out var(--fly0,1.45s) backwards}
@keyframes skBb{from{opacity:0;transform:scale(.92)}}
html[data-skin] #stage:has(.scr.on) > :is(.wrap,#sky,#hsky,#embers),html[data-skin] #stage:has(#outro.on) > :is(.wrap,#sky,#hsky,#embers){visibility:hidden}
`;
const cache = new Map(); // id → { key, out }; key = thời điểm sửa các file nguồn, để sửa CSS lúc đang chạy thử là thấy ngay
function build(id) {
  const t = SKINS[id];
  if (!t) return { id: '' };
  const files = [path.join(PUB, 'index.html'), path.join(PUB, 'theme-light.css')];
  const key = files.map((f) => fs.statSync(f).mtimeMs).join(',');
  const hit = cache.get(id);
  if (hit && hit.key === key) return hit.out;
  const inline = (fs.readFileSync(files[0], 'utf8').match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '';
  const out = { id, name: t.name, css: gameCss(t, inline + '\n' + fs.readFileSync(files[1], 'utf8')) + COMMON + t.bgCss + t.css + (t.trCss || '') + (t.finCss || ''), bg: t.bg() + (t.trHtml ? t.trHtml() : '') + (t.finHtml ? t.finHtml() : ''), tr: t.tr || null, fin: t.fin || null };
  cache.set(id, { key, out });
  return out;
}

module.exports = { SKINS, build, recolor, recolorFire, gameCss, has: (id) => !!SKINS[id] };
