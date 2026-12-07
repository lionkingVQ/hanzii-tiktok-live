// Giọng đọc nữ tự nhiên qua edge-tts (giọng thần kinh của Microsoft Edge, cần mạng): lời dẫn tiếng Việt và phát âm chữ Hán.
// Người dùng chốt 06/12/2026: giọng nữ, đọc chậm hơn. Cài: python -m pip install edge-tts
//
//   EDGE_TTS=1              bật cho server live (mặc định tắt: từ máy này dịch vụ mất 3–14 giây mỗi câu, đọc trực tiếp sẽ trễ;
//                           bản demo tĩnh luôn dùng, tạo sẵn file trước — xem make_demo.js)
//   EDGE_PY=python          Python đã cài edge-tts
//   EDGE_VOICE_VI / EDGE_RATE_VI   mặc định vi-VN-HoaiMyNeural / +0% (07/12/2026: -10% nghe chậm, tăng lên)
//   EDGE_VOICE_ZH / EDGE_RATE_ZH   mặc định zh-CN-XiaoxiaoNeural / -15% (chậm hơn lời dẫn cho người học nghe rõ)
// File mp3 cache theo md5 ở data/edge-tts/ (dùng lại giữa các phiên; bản demo tĩnh chép từ đây, xem make_demo.js).
const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PY = process.env.EDGE_PY || 'python';
const CACHE = path.join(__dirname, 'data', 'edge-tts');
const LANG = {
  vi: { voice: process.env.EDGE_VOICE_VI || 'vi-VN-HoaiMyNeural', rate: process.env.EDGE_RATE_VI || '+0%' },
  zh: { voice: process.env.EDGE_VOICE_ZH || 'zh-CN-XiaoxiaoNeural', rate: process.env.EDGE_RATE_ZH || '-15%' },
};

let ok = null; // có edge-tts không (kiểm một lần)
let on = process.env.EDGE_TTS === '1';
const enable = () => { on = true; };
function available() {
  if (!on) return false;
  if (ok == null) ok = spawnSync(PY, ['-c', 'import edge_tts'], { stdio: 'ignore', timeout: 15000 }).status === 0;
  return ok;
}

const key = (lang, text) => crypto.createHash('md5').update(`${LANG[lang].voice}|${LANG[lang].rate}|${text}`).digest('hex').slice(0, 16);
const fileOf = (lang, text) => path.join(CACHE, `${key(lang, text)}.mp3`);

// Một tiến trình Python chạy suốt phiên (đỡ ~1–2 giây khởi động mỗi câu), sinh song song nhiều câu;
// mỗi câu thử tới 5 lần (dịch vụ thỉnh thoảng đóng kết nối trước khi gửi tiếng).
const WORKER = String.raw`
import sys, json, asyncio, os, edge_tts
async def one(r):
    tmp = r["out"] + ".tmp"
    for i in range(5):
        try:
            await edge_tts.Communicate(r["text"], r["voice"], rate=r["rate"]).save(tmp)
            if os.path.getsize(tmp) > 500:
                os.replace(tmp, r["out"]); return "OK"
        except Exception as e:
            err = str(e)[:80]
        await asyncio.sleep(0.4 * (i + 1))
    try: os.remove(tmp)
    except Exception: pass
    return "ERR"
async def main():
    loop = asyncio.get_running_loop()
    sem = asyncio.Semaphore(3)
    async def job(r):
        async with sem:
            res = await one(r)
        sys.stdout.write(json.dumps({"id": r["id"], "res": res}) + "\n"); sys.stdout.flush()
    while True:
        line = await loop.run_in_executor(None, sys.stdin.readline)
        if not line: break
        asyncio.ensure_future(job(json.loads(line)))
asyncio.run(main())
`;
let proc = null, seq = 0;
const waits = new Map();
function worker() {
  if (proc) return proc;
  // UTF-8 bắt buộc: Python trên Windows mặc định đọc stdin bằng cp1252 → chữ Hán / tiếng Việt bị méo
  proc = spawn(PY, ['-X', 'utf8', '-c', WORKER], { stdio: ['pipe', 'pipe', 'ignore'], env: { ...process.env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' } });
  require('readline').createInterface({ input: proc.stdout }).on('line', (l) => {
    try { const m = JSON.parse(l); const w = waits.get(m.id); waits.delete(m.id); w && (m.res === 'OK' ? w.res(w.out) : w.rej(new Error('edge-tts không sinh được tiếng'))); } catch {}
  });
  proc.on('exit', () => { proc = null; for (const w of waits.values()) w.rej(new Error('edge-tts dừng')); waits.clear(); });
  return proc;
}
function gen(lang, text, out) {
  return new Promise((res, rej) => {
    const id = ++seq;
    waits.set(id, { res, rej, out });
    worker().stdin.write(JSON.stringify({ id, text, out, voice: LANG[lang].voice, rate: LANG[lang].rate }) + '\n');
    setTimeout(() => { if (waits.delete(id)) rej(new Error('edge-tts quá 30 giây')); }, 30000);
  });
}
const pending = new Map();

// → đường dẫn file mp3 (sinh nếu chưa có)
function synth(text, lang = 'vi') {
  const t = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!t) return Promise.reject(new Error('câu rỗng'));
  if (!available()) return Promise.reject(new Error('chưa cài edge-tts'));
  const out = fileOf(lang, t);
  if (fs.existsSync(out)) return Promise.resolve(out);
  if (pending.has(out)) return pending.get(out);
  fs.mkdirSync(CACHE, { recursive: true });
  const job = gen(lang, t, out);
  pending.set(out, job);
  job.finally(() => pending.delete(out)).catch(() => {});
  return job;
}

async function send(res, text, lang) {
  try {
    const file = await synth(text, lang);
    res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Content-Length': fs.statSync(file).size, 'Cache-Control': 'max-age=86400' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    console.warn(`Giọng đọc "${String(text).slice(0, 40)}": ${e.message}`);
    res.writeHead(503).end();
  }
}

module.exports = { enable, available, synth, send, fileOf, LANG };
