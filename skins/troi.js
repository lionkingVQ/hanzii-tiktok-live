// Phong cách BẦU TRỜI (bản 2, sau góp ý 04/12/2026): chỉ màu xanh da trời, không mặt trời; tượng Nữ thần Tự do mờ, nhỏ ở nền (học tiếng Anh).
// Bộ giao diện của GAME THẬT (skin.js đọc, bật bằng --skin troi) và của trang so sánh design/src/man_cho_2.js.
const { rnd, range } = require('./util');

// Hình bóng tượng Nữ thần Tự do: Wikimedia Commons "Silhouette of the Statue of Liberty in New York.svg", giấy phép CC0 (đã lược còn 5 path).
const LIB = 'img/nen/tuong-tu-do.svg'; // public/img/nen/
const P1 = 'M-80 640 C 240 420, 560 800, 1160 470', P2 = 'M1160 1040 C 800 880, 380 1150, -80 930';
const plane = '<svg viewBox="0 0 64 48"><path d="M2 22L62 2 40 46 28 30z" fill="#fff"/><path d="M28 30L62 2 22 26z" fill="#d6e9fb"/><path d="M28 30l-2 14 8-8z" fill="#b5d5f5"/></svg>';
const clouds = [ // [ảnh, top, rộng, thời gian trôi (s), lệch (s), độ mờ]
  [2, 250, 460, 78, -10, .95], [3, 430, 260, 55, -30, .8], [1, 690, 520, 92, -60, .9], [3, 900, 300, 64, -8, .7],
  [2, 1180, 420, 84, -44, .75], [1, 1560, 760, 110, -20, 1], [2, 1650, 700, 96, -70, 1], [1, 1740, 820, 120, -95, 1],
];

exports.id = 'troi';
exports.name = 'Bầu trời';
exports.note = 'Chỉ màu xanh da trời, bỏ mặt trời: mây trôi, phi cơ giấy bay để lại vệt, chim bay, tượng Nữ thần Tự do mờ ở nền. Đếm ngược là khinh khí cầu.';

// Đổi bảng màu xanh ngọc của game sang xanh da trời (áp lên toàn bộ CSS của màn chơi).
exports.map = {
  '1c7a6c': '1565c0', '48bcaa': '3d9df2', 'd3eee8': 'd4e8fd', 'e4edea': 'e3eefa', 'edf3f1': 'e8f3fd', '0f4f46': '0d3c78', '06201c': '04213f',
  '10201e': '0f2238', '3b524e': '38506b', '506762': '4b6482', '7a8d89': '7890a8', 'cfdcd8': 'cfe0ef', 'b9d0ca': 'b9d2ea', '2c5750': '2b5580', '0e2b27': '0e2a48', 'dfe5e3': 'dbe6f1',
};
exports.rgb = { '72,188,170': '61,157,242', '28,122,108': '21,101,192', '16,32,30': '15,34,56' };

// ---------- nền động dùng chung cho màn chờ và màn chơi (.skinbg). Tên class có tiền tố sb- để không đụng CSS của game.
exports.bgCss = `
.skinbg{position:absolute;inset:0;z-index:0;overflow:hidden;pointer-events:none;background:linear-gradient(180deg,#3f9bea 0%,#62b1f2 30%,#8ccbf8 62%,#b4defb 100%)}
.skinbg i,.skinbg b{display:block;font-style:normal}
.sb-glow{position:absolute;left:-200px;right:-200px;top:-260px;height:900px;background:radial-gradient(50% 50% at 50% 50%,rgba(255,255,255,.5),transparent 70%);animation:sbGlow 9s ease-in-out infinite alternate}
@keyframes sbGlow{from{transform:translateX(-160px)}to{transform:translateX(160px)}}
.sb-lib{position:absolute;left:640px;top:1490px;width:570px;height:978px;transition:left .8s,top .8s;background:linear-gradient(180deg,#fff,#cfe6fb);-webkit-mask:url(${LIB}) center/contain no-repeat;mask:url(${LIB}) center/contain no-repeat;opacity:.5;animation:sbLib 7s ease-in-out infinite alternate}
@keyframes sbLib{from{opacity:.36}to{opacity:.58}}
.skinbg.cho .sb-lib,#stage:has(#breakScr.on) .sb-lib{left:-120px;top:290px}
.sb-cl{position:absolute;left:0;animation:sbDrift var(--d) linear var(--t) infinite;opacity:var(--o)}
.sb-cl b{background:center/contain no-repeat;animation:sbBob 5s ease-in-out var(--t) infinite alternate}
.skinbg .sb-m1{background-image:url(img/nen/may-1.png)}.skinbg .sb-m2{background-image:url(img/nen/may-2.png)}.skinbg .sb-m3{background-image:url(img/nen/may-3.png)}
@keyframes sbDrift{from{transform:translateX(-860px)}to{transform:translateX(1160px)}}
@keyframes sbBob{from{transform:translateY(-10px)}to{transform:translateY(12px)}}
.sb-sky{position:absolute;inset:0;width:1080px;height:1920px}
.sb-tr{fill:none;stroke:#fff;stroke-width:6;stroke-linecap:round;stroke-dasharray:20 200;opacity:.85;animation:sbTrail var(--d) linear var(--t) infinite}
@keyframes sbTrail{from{stroke-dashoffset:20}to{stroke-dashoffset:-80}}
.sb-pl{position:absolute;left:0;top:0;width:84px;height:62px;margin:-31px 0 0 -42px;offset-rotate:auto;animation:sbFly var(--d) linear var(--t) infinite;filter:drop-shadow(0 8px 10px rgba(13,60,120,.3))}
.sb-pl svg{width:100%;height:100%;display:block}
@keyframes sbFly{from{offset-distance:0%}to{offset-distance:100%}}
.sb-bd{position:absolute;left:0;animation:sbBird var(--d) linear var(--t) infinite}
.sb-bd b{width:var(--s);height:calc(var(--s)*.5);animation:sbBob 1.6s ease-in-out infinite alternate}
.sb-bd b::before,.sb-bd b::after{content:'';position:absolute;top:0;width:50%;height:100%;border-top:4px solid #fff;border-radius:50% 50% 0 0;animation:sbFlap .5s ease-in-out infinite alternate}
.sb-bd b::before{left:0;transform-origin:100% 0}.sb-bd b::after{right:0;transform-origin:0 0;animation-name:sbFlap2}
@keyframes sbFlap{from{transform:rotate(18deg)}to{transform:rotate(-22deg)}}
@keyframes sbFlap2{from{transform:rotate(-18deg)}to{transform:rotate(22deg)}}
@keyframes sbBird{from{transform:translateX(-120px)}to{transform:translateX(1200px)}}
.sb-st{position:absolute;width:var(--s);height:var(--s);background:#fff;clip-path:polygon(50% 0,58% 42%,100% 50%,58% 58%,50% 100%,42% 58%,0 50%,42% 42%);animation:sbTw var(--d) ease-in-out var(--t) infinite}
@keyframes sbTw{0%,100%{transform:scale(0) rotate(0);opacity:0}50%{transform:scale(1) rotate(45deg);opacity:.9}}
`;
exports.bg = (cls = '') => `<div class="skinbg ${cls}"><i class="sb-glow"></i><i class="sb-lib"></i>
${clouds.map(([m, top, w, d, t, o]) => `<i class="sb-cl" style="top:${top}px;--d:${d}s;--t:${t}s;--o:${o}"><b class="sb-m${m}" style="width:${w}px;height:${Math.round(w * .52)}px"></b></i>`).join('')}
<svg class="sb-sky" viewBox="0 0 1080 1920"><path class="sb-tr" pathLength="100" d="${P1}" style="--d:11s;--t:-2s"/><path class="sb-tr" pathLength="100" d="${P2}" style="--d:14s;--t:-9s"/></svg>
<i class="sb-pl" style="offset-path:path('${P1}');--d:11s;--t:-2s">${plane}</i><i class="sb-pl" style="offset-path:path('${P2}');--d:14s;--t:-9s">${plane}</i>
${range(4, (i) => `<i class="sb-bd" style="top:${[330, 380, 1560, 1250][i]}px;--d:${[26, 31, 36, 42][i]}s;--t:-${[3, 9, 20, 30][i]}s"><b style="position:relative;--s:${[46, 34, 40, 30][i]}px"></b></i>`)}
${range(12, (i) => `<i class="sb-st" style="left:${Math.round(20 + rnd(i, 2) * 1020)}px;top:${Math.round(170 + rnd(i, 4) * 1500)}px;--s:${Math.round(16 + rnd(i, 6) * 26)}px;--d:${(2.2 + rnd(i, 8) * 2.6).toFixed(1)}s;--t:-${(rnd(i, 3) * 4).toFixed(1)}s"></i>`)}
</div>`;

// ---------- màn chơi: phủ lên CSS thật của game. S = html[data-skin="troi"]
const S = 'html[data-theme="light"][data-skin="troi"]';
exports.css = `
${S},${S} body{background:#cfe6fb!important}
${S} #stage,${S} #stage[data-seg]{background:#a9d8fb!important}
${S} #stageBg,${S} #hsky{display:none!important}
${S} #stage.race #sky{background:transparent!important}${S} #sky .skc{display:none}
${S} .site{box-shadow:0 10px 30px rgba(13,60,120,.18)}
${S} #stage:not(.fire) .wrap:not(.room):not(.hunt) .bb,${S} #stage.race:not(.fire) .bb{background:rgba(255,255,255,.86)!important;border-radius:64px;box-shadow:0 0 0 3px rgba(255,255,255,.95),0 24px 60px rgba(13,60,120,.22)}
${S} #stage:not(.fire) .panel{box-shadow:0 0 0 3px rgba(255,255,255,.95),0 18px 40px rgba(13,60,120,.18)}
${S} .opt{box-shadow:0 6px 16px rgba(13,60,120,.10)}
${S} #stage:not(.fire) .footer{color:#0d3c78}
`;


// ================= VỀ ĐÍCH (#stage.fire): người dùng gợi ý 04/12/2026 "màn bầu trời thì mang phong cách mưa gió bão sấm chớp".
// Nền trời chuyển giông: mây đen lao nhanh, mưa xiên theo gió, vệt gió quét ngang, chớp loé cả màn + tia sét, tượng Nữ thần Tự do hiện bóng mỗi lần chớp.
// Bảng màu đỏ / cam của giao diện lửa trong game đổi sang chàm / xanh điện (fireRgb, man_cho_2.js chỉ áp lên các luật .fire); vàng giữ làm màu sét.
const hsl = (r, g, b) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; if (!d) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)); let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; if (h < 0) h += 360; return [h, s, l]; };
const rgb = (h, s, l) => { const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2; const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]; return [r, g, b].map((v) => Math.round((v + m) * 255)); };
exports.fireRgb = (r, g, b) => {
  let [h, s, l] = hsl(r, g, b);
  if (s < .22) return null;
  if (h >= 330) h -= 360;
  if (h > 42 || h < -30) return null;            // vàng (sét), xanh, tím: giữ nguyên
  return rgb(230 - ((h + 30) / 72) * 32, Math.min(1, s * .92), l); // đỏ thẫm → chàm, cam → xanh điện
};
const RAIN = (w, h, c) => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}'%3E%3Cpath d='M${w * .13} 0v${h * .27}M${w * .63} ${h * .46}v${h * .34}M${w * .87} ${h * .1}v${h * .2}M${w * .37} ${h * .72}v${h * .24}' stroke='${c}' stroke-width='3' stroke-linecap='round'/%3E%3C/svg%3E")`;
const BOLT = '<svg viewBox="0 0 100 300" preserveAspectRatio="none"><path d="M62 0L18 132h34L20 300l68-196H50L84 0z" fill="#fff8c2"/></svg>';
exports.bgCss += `
.skinbg .sb-f,.skinfg{display:none}
#stage.fire .skinbg .sb-f,#stage.fire .skinfg{display:block}
.skinfg{position:absolute;inset:0;z-index:40;overflow:hidden;pointer-events:none}
.skinfg i{display:block;font-style:normal}
#stage.fire .skinbg{background:linear-gradient(180deg,#081226 0%,#14264a 34%,#263c63 66%,#3a5176 100%)}
#stage.fire .sb-glow,#stage.fire .sb-pl,#stage.fire .sb-sky,#stage.fire .sb-bd,#stage.fire .sb-st{display:none}
#stage.fire .sb-cl{filter:brightness(.3) saturate(.5);animation-duration:calc(var(--d) / 5);opacity:1}
#stage.fire .sb-lib{opacity:.92;background:#040a17;animation:sbLibF 6s linear infinite}
@keyframes sbLibF{0%,40%,50%,100%{background:#040a17}41%,45%{background:#e6efff}43%{background:#3a4c70}}
.sb-rain{position:absolute;inset:-420px;transform:rotate(17deg);background-image:${RAIN(150, 260, '%23cfe2ff')};animation:sbRain .42s linear infinite;opacity:.75}
.sb-rain.b{background-image:${RAIN(230, 400, '%239fbfee')};animation-duration:.7s;opacity:.5}
.sb-rain.c{background-image:${RAIN(96, 170, '%23e6f0ff')};animation-duration:.3s;opacity:.4}
@keyframes sbRain{to{background-position:0 780px}}
.sb-rain.b{animation-name:sbRainB}@keyframes sbRainB{to{background-position:0 800px}}
.sb-rain.c{animation-name:sbRainC}@keyframes sbRainC{to{background-position:0 510px}}
.sb-wind{position:absolute;left:0;width:var(--w);height:4px;border-radius:4px;background:linear-gradient(90deg,transparent,rgba(220,235,255,.75),transparent);animation:sbWind var(--d) cubic-bezier(.4,0,.6,1) var(--t) infinite}
@keyframes sbWind{0%{transform:translate(-700px,0) rotate(-4deg);opacity:0}15%{opacity:1}100%{transform:translate(1500px,-90px) rotate(-4deg);opacity:0}}
.sb-flash{position:absolute;inset:0;background:radial-gradient(90% 60% at var(--x,30%) 0%,#fff,rgba(190,215,255,.75) 55%,rgba(120,160,255,.3));opacity:0;animation:sbFlash var(--d,6s) linear var(--t,0s) infinite}
@keyframes sbFlash{0%,40%,50%,100%{opacity:0}41%{opacity:var(--o,.95)}43%{opacity:.12}45%{opacity:var(--o,.95)}}
.sb-bolt{position:absolute;opacity:0;filter:drop-shadow(0 0 18px #fff) drop-shadow(0 0 46px #7fb0ff);animation:sbBolt var(--d,6s) linear var(--t,0s) infinite}
.sb-bolt svg{display:block;width:100%;height:100%}
@keyframes sbBolt{0%,40%,49%,100%{opacity:0}41%,45%{opacity:1}43%{opacity:.25}}
.sb-spl{position:absolute;width:26px;height:10px;border-radius:50%;border:3px solid rgba(215,232,255,.8);opacity:0;animation:sbSplash var(--d) ease-out var(--t) infinite}
@keyframes sbSplash{0%{transform:scale(.2);opacity:.9}60%,100%{transform:scale(2.2);opacity:0}}
.skinfg .sb-rain{opacity:.22}
.skinfg .sb-flash{--o:.34}
`;
const bg0 = exports.bg;
exports.bg = (cls = '') => bg0(cls).replace(/<\/div>$/, `
<i class="sb-f sb-rain b"></i><i class="sb-f sb-rain"></i><i class="sb-f sb-rain c"></i>
${range(7, (i) => `<i class="sb-f sb-wind" style="top:${Math.round(200 + rnd(i, 3) * 1600)}px;--w:${Math.round(260 + rnd(i, 5) * 380)}px;--d:${(1.1 + rnd(i, 7) * 1.3).toFixed(2)}s;--t:-${(rnd(i, 9) * 3).toFixed(2)}s"></i>`)}
${range(10, (i) => `<i class="sb-f sb-spl" style="left:${Math.round(30 + rnd(i, 2) * 1000)}px;top:${Math.round(1560 + rnd(i, 4) * 330)}px;--d:${(.5 + rnd(i, 6) * .5).toFixed(2)}s;--t:-${(rnd(i, 8)).toFixed(2)}s"></i>`)}
<i class="sb-f sb-flash"></i><i class="sb-f sb-flash" style="--x:78%;--d:9.5s;--t:-3s"></i>
<i class="sb-f sb-bolt" style="left:20px;top:-30px;width:150px;height:560px">${BOLT}</i>
<i class="sb-f sb-bolt" style="left:620px;top:1500px;width:130px;height:330px;transform:scaleX(-1)">${BOLT}</i>
<i class="sb-f sb-bolt" style="left:930px;top:120px;width:120px;height:470px;--d:9.5s;--t:-3s;transform:scaleX(-1)">${BOLT}</i>
<i class="sb-f sb-bolt" style="left:150px;top:1520px;width:110px;height:300px;--d:9.5s;--t:-3s">${BOLT}</i>
</div>`) + '<div class="skinfg"><i class="sb-rain"></i><i class="sb-flash"></i><i class="sb-flash" style="--x:78%;--d:9.5s;--t:-3s"></i></div>';
exports.css += `
${S} #stage.fire{background:#14264a!important}
${S} #stage.fire #embers{display:none!important}
${S} #stage.fire #sky .skl{filter:none;opacity:.3}
`;

// ================= MÀN CHỜ, VINH DANH, MÀN KẾT của game thật (#breakScr, #podiumScr, #outro): theo bản màn chờ người dùng chọn 04/12/2026.
// Nền các màn này trong suốt để thấy lớp nền động; tên game chữ trắng viền xanh, Ninja ngồi trên mây, đếm ngược là khinh khí cầu sọc xanh trắng
// (vòng tiến độ nằm giữa quả cầu, dòng chữ dưới vòng làm giỏ treo).
exports.css += `
${S} #stage .scr,${S} #stage[data-seg] .scr,${S} #outro{background:transparent!important}
${S} #breakScr h1{font-family:'Migii Serif',Georgia,serif;font-size:132px;line-height:1.05;color:#fff;text-shadow:0 5px 0 #1565c0,0 16px 30px rgba(13,60,120,.4);animation:skFloat 3.2s ease-in-out infinite alternate}
${S} #breakScr h1 span{color:#fff}
@keyframes skFloat{from{transform:translateY(-6px) rotate(-1deg)}to{transform:translateY(8px) rotate(1deg)}}
${S} .bhero{position:relative;gap:150px;margin-top:10px}
${S} .bhero::before{content:'';position:absolute;left:calc(50% - 420px);bottom:-34px;width:400px;height:150px;background:url(img/nen/may-3.png) center/contain no-repeat;animation:skFloat 3.6s ease-in-out infinite alternate}
${S} #breakScr .hero{animation:skFloat 3.6s ease-in-out infinite alternate}
${S} .bcd{position:relative;width:280px;gap:36px;transform-origin:50% 100%;animation:skBl 4.6s ease-in-out infinite}
@keyframes skBl{0%,100%{transform:translateY(0) rotate(-2.5deg)}50%{transform:translateY(-18px) rotate(2.5deg)}}
${S} #breakScr .count,${S} #breakScr.urgent .count{width:270px;height:284px;border-radius:50% 50% 50% 50% / 46% 46% 54% 54%;background:repeating-linear-gradient(90deg,#1565c0 0 34px,#fff 34px 68px,#3d9df2 68px 102px,#fff 102px 136px);box-shadow:inset -22px -18px 44px rgba(13,60,120,.35),inset 18px 14px 36px rgba(255,255,255,.5),0 20px 40px rgba(13,60,120,.3);animation:none}
${S} #breakScr .count::before{inset:auto;left:50%;top:50%;width:196px;height:196px;margin:-98px 0 0 -98px;background:conic-gradient(#3d9df2 var(--p,100%),#d4e8fd 0);box-shadow:0 8px 20px rgba(13,60,120,.3)}
${S} #breakScr.urgent .count::before{background:conic-gradient(#ff9a3d 0%,#e5484d var(--p,100%),#fbe3e6 0)}
${S} #breakScr .count b{width:164px;height:164px;border-radius:50%;background:#fff;display:grid;place-items:center;font-size:92px;line-height:1;color:#0d3c78}
${S} #breakScr.urgent .count b{color:#d33a49}
${S} #breakScr .count.wait b{font-size:30px;line-height:1.15;text-align:center;color:#1565c0}
${S} #breakScr .count-sub,${S} #breakScr.urgent .count-sub{position:relative;font-size:27px;font-weight:700;color:#fff;background:#0d3c78;border-radius:14px 14px 24px 24px;padding:8px 20px;box-shadow:0 10px 16px rgba(13,60,120,.3)}
${S} #breakScr.urgent .count-sub{background:#d33a49}
${S} #breakScr .count-sub::before,${S} #breakScr .count-sub::after{content:'';position:absolute;top:-42px;width:3px;height:46px;background:#0d3c78}
${S} #breakScr .count-sub::before{left:24%;transform:rotate(12deg)}${S} #breakScr .count-sub::after{right:24%;transform:rotate(-12deg)}
${S} #breakScr.urgent h1,${S} #breakScr.urgent h1 span{color:#fff;text-shadow:0 5px 0 #d33a49,0 16px 30px rgba(120,20,30,.4)}
${S} #breakScr .gold,${S} #breakScr .rules,${S} .scr .appcard{background:rgba(255,255,255,.92);box-shadow:0 0 0 3px rgba(255,255,255,.95),0 18px 40px rgba(13,60,120,.2)}
`;

// ================= CHUYỂN CẢNH (người dùng đặt 04/12/2026): Ninja cưỡi mây bay vào giữa màn → NHIỀU đám mây khác nhau từ bốn phía ùa vào che hết
// phía sau (trừ Ninja) → Ninja bay đi, mây tản ra để lộ màn mới. Bản đầu dùng hai khối mây trắng lớn, người dùng chê "gộp lại nhìn rất trống trải"
// nên đổi sang đám mây vẽ (img/nen/may-1…6.png, có bóng đổ); sau đó họ bảo "cho nhiều mây hơn che hết phần đằng sau" và Ninja to gấp 1,5:
// giờ là ~50 đám xếp 11 hàng so le chồng kín màn, lớp lót phía sau cùng màu lòng mây để khe hở (nếu có) vẫn là mây. Ninja là ảnh động img/ninja-luot.webp (skins/build_ninja.js).
// Lớp .skintr chạy khi có class .go (public/index.html: skinHold). swap = lúc đã che kín, trang mới dựng màn mới; total = hết hiệu ứng.
// Đổi nhịp thì sửa cả keyframes lẫn hai số này.
exports.tr = { swap: 1100, total: 3150 };
const MAY = { 1: 418 / 315, 2: 376 / 293, 3: 281 / 157, 4: 753 / 230, 5: 648 / 259, 6: 591 / 266 }; // tỉ lệ rộng / cao của từng ảnh mây
// Lưới mây phủ kín 1080×1920: 11 hàng so le (5 đám rồi 4 đám), đám nào cũng chồng lên đám bên cạnh; mỗi đám bay vào từ mép gần nó nhất.
const tcloud = () => {
  const out = [];
  for (let r = 0; r < 11; r++) {
    const xs = r % 2 ? [135, 405, 675, 945] : [0, 270, 540, 810, 1080];
    xs.forEach((x0, c) => {
      const i = out.length, m = [1, 5, 2, 6, 4, 1, 3, 6, 2, 5, 4, 1][(r * 3 + c * 5) % 12], w = Math.round(620 + rnd(i, 3) * 220), h = Math.round(Math.max(w / MAY[m], 320));
      const x = Math.round(x0 + rnd(i, 5) * 80 - 40), y = Math.round(10 + r * 190 + rnd(i, 7) * 60 - 30);
      const fx = (x < 540 ? -1 : 1) * Math.round(900 + rnd(i, 9) * 300), fy = y < 640 ? -520 : y > 1280 ? 520 : Math.round(rnd(i, 11) * 300 - 150);
      out.push('<i class="sb-tc" style="left:' + (x - w / 2) + 'px;top:' + (y - h / 2) + 'px;width:' + w + 'px;height:' + h + 'px;--fx:' + fx + 'px;--fy:' + fy + 'px;--r:' + Math.round(rnd(i, 13) * 40 - 20) + 'deg;--d:' + (.08 + rnd(i, 15) * .36).toFixed(2) + 's;--o:' + (rnd(i, 17) * .38).toFixed(2) + 's"><b style="background-image:url(img/nen/may-' + m + '.png)"></b></i>');
    });
  }
  return out.join('');
};
exports.trCss = `
.skintr{position:absolute;inset:0;z-index:60;overflow:hidden;pointer-events:none;display:none}
.skintr.go{display:block}
.skintr i,.skintr b,.skintr u{display:block;font-style:normal;text-decoration:none}
.sb-veil{position:absolute;inset:0;background:linear-gradient(180deg,#d3ecf6,#e9f6fb);opacity:0}
.skintr.go .sb-veil{animation:sbVeil 3s linear both}
@keyframes sbVeil{0%,18%{opacity:0}33%,66%{opacity:1}84%,100%{opacity:0}}
.sb-tc{position:absolute;opacity:0}
.sb-tc b{width:100%;height:100%;background:center/contain no-repeat;animation:sbTcBob 1.5s ease-in-out var(--d) infinite alternate}
@keyframes sbTcBob{from{transform:translateY(-12px) scale(1)}to{transform:translateY(12px) scale(1.06)}}
.skintr.go .sb-tc{animation:sbTcIn .72s cubic-bezier(.15,.85,.3,1) var(--d) both,sbTcOut .78s cubic-bezier(.6,0,.85,.35) calc(1.95s + var(--o)) forwards}
@keyframes sbTcIn{from{transform:translate(var(--fx),var(--fy)) scale(.6) rotate(var(--r));opacity:0}25%{opacity:1}to{transform:none;opacity:1}}
@keyframes sbTcOut{from{transform:none;opacity:1}75%{opacity:1}to{transform:translate(var(--fx),var(--fy)) scale(.6) rotate(var(--r));opacity:0}}
.sb-tn{position:absolute;left:300px;top:610px;width:480px;height:470px;scale:1.5;transform:translateX(-1300px)}
.sb-tn img{position:absolute;left:60px;top:0;width:360px;height:359px;transform:scaleX(-1)}
.sb-tn b{position:absolute;left:0;top:262px;width:480px;height:200px;background:url(img/nen/may-3.png) center/contain no-repeat;filter:drop-shadow(0 16px 18px rgba(13,60,120,.3))}
.skintr.go .sb-tn{animation:sbRide 3s both}
@keyframes sbRide{0%{transform:translateX(-1300px) rotate(-8deg);animation-timing-function:cubic-bezier(.1,.8,.3,1)}22%{transform:translateX(26px) rotate(5deg)}28%{transform:translateX(0) rotate(0)}40%{transform:translateY(-22px) rotate(-2deg)}50%{transform:translateY(0) rotate(0)}58%{transform:translateX(-40px) rotate(-6deg);animation-timing-function:cubic-bezier(.6,0,.9,.4)}78%,100%{transform:translateX(1350px) rotate(9deg)}}
html[data-skin="troi"] #stage{--fly0:1.1s}
`;
exports.trHtml = () => '<div class="skintr"><i class="sb-veil"></i>' + tcloud() + '<i class="sb-tn"><img src="img/ninja-luot.webp" alt=""><b></b></i></div>';

// ================= CHUYỂN SANG MÀN VỀ ĐÍCH (người dùng đặt 04/12/2026): vẫn là mây như chuyển cảnh thường, nhưng mây đen lại và ngả xanh thành mây giông,
// mưa xiên, chớp loé + tia sét, chữ "VỀ ĐÍCH" hiện trong ánh chớp; dài GẤP ĐÔI chuyển cảnh thường (người dùng chốt). Thay cho màn chuyển chung #boost
// (tia sáng xoay + Ninja đỏ). Lớp .skinfin chạy khi có class .go (public/index.html: skinFinHold, boostFx điền chữ vào .sb-fin-t / .sb-fin-s).
// swap = lúc mây đã che kín, trang mới dựng màn về đích; total = hết hiệu ứng. server.js cho đồng hồ câu về đích đứng ít nhất total (finWait).
exports.fin = { swap: 1300, total: 6300 };
exports.finCss = `
.skinfin{position:absolute;inset:0;z-index:61;overflow:hidden;pointer-events:none;display:none}
.skinfin.go{display:block}
.skinfin i,.skinfin u,.skinfin .sb-tc b,.skinfin .sb-fnj b{display:block;font-style:normal;text-decoration:none}
.sb-fveil{position:absolute;inset:0;background:linear-gradient(180deg,#d3ecf6,#e9f6fb);opacity:0}
.skinfin.go .sb-fveil{animation:sbFVeil 6.3s linear both}
@keyframes sbFVeil{0%,3%{opacity:0}15%,73%{opacity:1}90%,100%{opacity:0}}
.skinfin.go .sb-tc{animation:sbTcIn .8s cubic-bezier(.15,.85,.3,1) var(--d) both,sbTcOut .85s cubic-bezier(.6,0,.85,.35) calc(4.55s + var(--o)) forwards}
/* mây đen lại + ngả xanh: một lớp nhân màu phủ lên mây (rẻ hơn lọc màu từng đám), cuộn sáng tối như mây giông */
.sb-fdk{position:absolute;inset:-10%;background:radial-gradient(60% 40% at 30% 30%,#3d5e9c,transparent 70%),radial-gradient(50% 35% at 75% 70%,#36558f,transparent 70%),linear-gradient(180deg,#1b2642,#24396a 55%,#2e4d86);mix-blend-mode:multiply;opacity:0}
.skinfin.go .sb-fdk{animation:sbFDark 6.3s linear both,sbFRoll 2.2s ease-in-out infinite alternate}
@keyframes sbFDark{0%,18%{opacity:0}34%,72%{opacity:.92}92%,100%{opacity:0}}
@keyframes sbFRoll{from{transform:translate(-3%,-2%) scale(1)}to{transform:translate(3%,2%) scale(1.06)}}
.sb-frain{position:absolute;inset:-420px;transform:rotate(17deg);background-image:${RAIN(150, 260, '%23dbe9ff')};opacity:0;animation:sbRain .42s linear infinite}
.sb-frain.b{background-image:${RAIN(230, 400, '%23aac6f0')};animation:sbRainB .7s linear infinite}
.skinfin.go .sb-frain{animation:sbRain .42s linear infinite,sbFRain 6.3s linear both}
.skinfin.go .sb-frain.b{animation:sbRainB .7s linear infinite,sbFRain 6.3s linear both}
@keyframes sbFRain{0%,24%{opacity:0}34%,74%{opacity:.7}86%,100%{opacity:0}}
.sb-fflash{position:absolute;inset:0;background:radial-gradient(90% 60% at var(--x,50%) 10%,#fff,rgba(200,222,255,.8) 50%,rgba(130,170,255,.35));opacity:0}
.skinfin.go .sb-fflash{animation:sbFFlash 6.3s linear both}
@keyframes sbFFlash{0%,37%{opacity:0}38%{opacity:.95}40%{opacity:.12}42%{opacity:.85}47%,59%{opacity:0}60%{opacity:.7}62.5%,100%{opacity:0}}
.sb-fbolt{position:absolute;opacity:0;filter:drop-shadow(0 0 18px #fff) drop-shadow(0 0 46px #7fb0ff)}
.sb-fbolt svg{display:block;width:100%;height:100%}
.skinfin.go .sb-fbolt{animation:sbFBolt 6.3s linear both}
.skinfin.go .sb-fbolt.b{animation-name:sbFBolt2}
@keyframes sbFBolt{0%,37%{opacity:0}38%,41%{opacity:1}39.5%{opacity:.3}45%,100%{opacity:0}}
@keyframes sbFBolt2{0%,59%{opacity:0}60%,62%{opacity:1}64%,100%{opacity:0}}
/* Ninja cưỡi mây (ảnh động), to gấp 1,5 như chuyển cảnh thường */
.sb-fnj{position:absolute;left:300px;top:470px;width:480px;height:470px;scale:1.5;transform:translateX(-1300px)}
.sb-fnj img{position:absolute;left:60px;top:0;width:360px;height:359px;transform:scaleX(-1)}
.sb-fnj b{position:absolute;left:0;top:262px;width:480px;height:200px;background:url(img/nen/may-3.png) center/contain no-repeat;filter:brightness(.62) saturate(.8) drop-shadow(0 16px 18px rgba(5,15,40,.5))}
.skinfin.go .sb-fnj{animation:sbFRide 6.3s both}
@keyframes sbFRide{0%{transform:translateX(-1300px) rotate(-8deg);animation-timing-function:cubic-bezier(.1,.8,.3,1)}16%{transform:translateX(26px) rotate(5deg)}21%{transform:translateX(0) rotate(0)}38%{transform:translateY(-18px) rotate(-2deg)}39%{transform:translateY(8px) rotate(3deg)}45%,62%{transform:translateY(-14px) rotate(-1deg)}68%{transform:translateX(-40px) rotate(-6deg);animation-timing-function:cubic-bezier(.6,0,.9,.4)}80%,100%{transform:translateX(1350px) rotate(9deg)}}
/* chữ VỀ ĐÍCH: điện chớp xanh */
.sb-fin-t{position:absolute;left:0;right:0;top:1060px;text-align:center;font-size:172px;line-height:1;font-weight:900;font-style:italic;letter-spacing:-2px;white-space:nowrap;color:#fff;-webkit-text-stroke:10px #0d2a5e;paint-order:stroke fill;text-shadow:0 12px 0 #0d2a5e,0 0 40px #9cc4ff,0 0 90px #4d8dff;opacity:0}
.skinfin.go .sb-fin-t{animation:sbFTitle 6.3s linear both,sbFBuzz .12s steps(2) infinite}
@keyframes sbFTitle{0%,37.5%{opacity:0;transform:scale(1.8) rotate(-5deg)}41%{opacity:1;transform:scale(.94)}44%,69%{opacity:1;transform:none}74%,100%{opacity:0;transform:scale(1.15)}}
@keyframes sbFBuzz{50%{text-shadow:0 12px 0 #0d2a5e,0 0 60px #d6e6ff,0 0 120px #6fa6ff}}
.sb-fin-s{position:absolute;left:50%;top:1290px;transform:translateX(-50%);white-space:nowrap;padding:14px 40px;border-radius:999px;background:#0b1f45;color:#dbe9ff;font-size:44px;font-weight:700;box-shadow:0 0 0 3px #7fb0ff,0 0 40px rgba(110,160,255,.7);opacity:0}
.sb-fin-s b{color:#fff;font-weight:900}
.skinfin.go .sb-fin-s{animation:sbFSub 6.3s ease-out both}
@keyframes sbFSub{0%,43%{opacity:0;transform:translate(-50%,40px)}48%,69%{opacity:1;transform:translateX(-50%)}74%,100%{opacity:0;transform:translate(-50%,-20px)}}
`;
exports.finHtml = () => `<div class="skinfin"><i class="sb-fveil"></i>${tcloud()}<i class="sb-fdk"></i><i class="sb-frain b"></i><i class="sb-frain"></i>
<i class="sb-fflash"></i><i class="sb-fflash" style="--x:78%"></i>
<i class="sb-fbolt" style="left:40px;top:-40px;width:170px;height:640px">${BOLT}</i><i class="sb-fbolt" style="left:880px;top:-20px;width:150px;height:560px;transform:scaleX(-1)">${BOLT}</i>
<i class="sb-fbolt b" style="left:760px;top:1380px;width:150px;height:520px;transform:scaleX(-1)">${BOLT}</i><i class="sb-fbolt b" style="left:120px;top:1450px;width:130px;height:460px">${BOLT}</i>
<i class="sb-fnj"><img src="img/ninja-luot.webp" alt=""><b></b></i>
<b class="sb-fin-t">VỀ ĐÍCH</b><b class="sb-fin-s">Câu cuối · mọi điểm <em class="two">×2</em></b></div>`;
