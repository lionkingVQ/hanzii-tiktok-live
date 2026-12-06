// Phát âm tiếng Trung cho bản Hanzii: GET /api/say?w=学习 → audio/mpeg, cache ở data/zh-audio/.
//
// Chưa có ZH_TALK_ID thì đọc bằng giọng nữ Xiaoxiao của edge-tts (edge_tts.js); không có cả hai thì trả 503: màn live tự đọc bằng giọng zh-CN của trình duyệt.
// Có dịch vụ đọc của eUp (cùng giao thức với en_audio.js) thì điền ZH_TALK_ID (mã giọng tiếng Trung) trong .env,
// đổi máy chủ bằng ZH_AUDIO_URL. Hỏi đội Hanzii mã giọng app đang dùng.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TALK_ID = process.env.ZH_TALK_ID ? Number(process.env.ZH_TALK_ID) : null;
const BASE = (process.env.ZH_AUDIO_URL || 'https://audio.eupgroup.net').replace(/\/$/, '');
const CACHE = path.join(__dirname, 'data', 'zh-audio');
const pending = new Map();
const edge = require('./edge_tts');

// Chỉ đọc từ / cụm chữ Hán ngắn (server mở trong mạng LAN, không để thành proxy đọc chữ tuỳ ý)
const valid = (w) => typeof w === 'string' && w.length <= 12 && /^[\p{Script=Han}]+$/u.test(w);
const fileOf = (w) => path.join(CACHE, `${crypto.createHash('md5').update(`${TALK_ID}|${w}`).digest('hex')}.mp3`);

async function fetchAudio(w) {
  const form = new URLSearchParams({ text: w, talkID: String(TALK_ID), volume: '100', speed: '90', pitch: '100' });
  const r = await fetch(`${BASE}/tomcat/servlet/vt`, { method: 'POST', body: form, signal: AbortSignal.timeout(8000) });
  const body = (await r.text()).trim();
  const name = body.slice(body.indexOf('=') + 1);
  if (!r.ok || !/^[\w.-]+\.mp3$/.test(name)) throw new Error(`dịch vụ đọc trả về "${body.slice(0, 60)}"`);
  const a = await fetch(`${BASE}/audios/${name}`, { signal: AbortSignal.timeout(8000) });
  if (!a.ok) throw new Error(`tải audio ${a.status}`);
  const buf = Buffer.from(await a.arrayBuffer());
  if (buf.length < 500) throw new Error('audio rỗng');
  return buf;
}

function get(w) {
  if (!valid(w)) return Promise.reject(new Error('không phải chữ Hán'));
  if (!TALK_ID) return edge.synth(w, 'zh');
  const file = fileOf(w);
  if (fs.existsSync(file)) return Promise.resolve(file);
  if (pending.has(file)) return pending.get(file);
  const job = fetchAudio(w).then((buf) => {
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(file, buf);
    return file;
  });
  pending.set(file, job);
  job.finally(() => pending.delete(file)).catch(() => {});
  return job;
}

async function handle(req, res, url) {
  try {
    const file = await get(url.searchParams.get('w'));
    res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Content-Length': fs.statSync(file).size, 'Cache-Control': 'max-age=86400' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    if (TALK_ID || edge.available()) console.warn(`Phát âm "${url.searchParams.get('w')}": ${e.message}`);
    res.writeHead(503).end(); // màn live chuyển sang giọng tiếng Trung của trình duyệt
  }
}

module.exports = { get, handle, valid };
