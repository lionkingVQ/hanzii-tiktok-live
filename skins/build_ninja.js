#!/usr/bin/env node
// Ninja ĐỘNG nền trong suốt cho hiệu ứng chuyển cảnh của các bộ giao diện (người dùng yêu cầu 04/12/2026: "phần ninja làm lại bằng gif").
//
//   node skins/build_ninja.js      → public/img/ninja-luot.webp   (cần ffmpeg và img2webp: brew install ffmpeg webp)
//
// Nguồn: public/img/ninja-dash.gif (Ninja lướt qua đang dùng ở game, 12 khung, nền trắng caro #fbfbfb / #fdfdfd nên không đặt được lên cảnh).
// Lấy các khung Ninja ĐỨNG THẾ (khung 4–9, quầng xoáy dưới chân vẫn chuyển động), tách nền rồi ghép thành WebP động lặp mãi.
// Tách nền: loang từ mép ảnh qua các điểm sáng (min kênh ≥ 215) = nền; trong vùng nền và 1 điểm sát mép thì đổi "trắng → trong suốt"
// (alpha = 1 − min/255, trả màu về màu gốc), nên viền và vệt nhoè mờ dần đúng mức. Vùng trắng nằm TRONG hình (mắt, băng chân) không dính nền nên giữ nguyên.
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'public', 'img', 'ninja-dash.gif'), OUT = path.join(ROOT, 'public', 'img', 'ninja-luot.webp');
const W = 358, H = 357, N = 12, KEEP = [3, 4, 5, 6, 7, 8]; // khung giữ lại (tính từ 0)

const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', SRC, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 });
if (raw.length !== W * H * 3 * N) throw new Error(`Kích thước GIF khác dự kiến: ${raw.length} byte`);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ninja-'));
const files = [];
for (const k of KEEP) {
  const px = raw.subarray(k * W * H * 3, (k + 1) * W * H * 3), mn = new Uint8Array(W * H), bg = new Uint8Array(W * H), out = Buffer.alloc(W * H * 4);
  for (let i = 0; i < W * H; i++) mn[i] = Math.min(px[i * 3], px[i * 3 + 1], px[i * 3 + 2]);
  const st = [];
  const push = (i) => { if (!bg[i] && mn[i] >= 215) { bg[i] = 1; st.push(i); } };
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  while (st.length) { const i = st.pop(), x = i % W; if (x > 0) push(i - 1); if (x < W - 1) push(i + 1); if (i >= W) push(i - W); if (i < W * (H - 1)) push(i + W); }
  for (let i = 0; i < W * H; i++) {
    const x = i % W, y = (i / W) | 0;
    let near = bg[i];
    for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && xx < W && yy >= 0 && yy < H && bg[yy * W + xx]) { near = 1; break; } }
    let a = near ? 1 - mn[i] / 255 : 1;
    if (a < 0.07) a = 0; else if (a > 0.9) a = 1;
    for (let c = 0; c < 3; c++) out[i * 4 + c] = a ? Math.max(0, Math.min(255, Math.round((px[i * 3 + c] - (1 - a) * 255) / a))) : 0;
    out[i * 4 + 3] = Math.round(a * 255);
  }
  const f = path.join(tmp, `f${k}.png`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-i', '-', f], { input: out });
  files.push(f);
}
// đi tới rồi đi lui (4→9→4) cho vòng lặp liền mạch, 140 ms mỗi khung
const seq = [...files, ...files.slice(1, -1).reverse()];
execFileSync('img2webp', ['-loop', '0', '-d', '140', '-lossy', '-q', '88', ...seq, '-o', OUT]);
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`Đã ghi ${path.relative(ROOT, OUT)} (${seq.length} khung, ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)`);
