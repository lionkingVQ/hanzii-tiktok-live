// Ghi lại ảnh chụp trạng thái (state) của từng màn từ server chạy --sim → public/gallery.json, cho trang /gallery.
// Dùng: node server.js --sim --port 8791 --program-order word,zhpinyin,zhnghe,zhnghia --questions 5 --level mid
//       node gallery_rec.js [cổng]
const WebSocket = require('ws'); const fs = require('fs'); const path = require('path');
const port = process.argv[2] || 8791;
const ws = new WebSocket(`ws://localhost:${port}/`);
const cmd = (c, x = {}) => fetch(`http://localhost:${port}/cmd`, { method: 'POST', body: JSON.stringify({ cmd: c, ...x }) }).catch(() => {});
const snaps = {}, first = {}; let feed = null, cur = null, lastKey = '';
const DELAY = { question: 2200, reveal: 1800, podium: 3500, break: 1500 }; // chờ sim trả lời / hiệu ứng vào xong mới chụp
const LABEL = { question: 'Câu hỏi', reveal: 'Đáp án', podium: 'Bục vinh danh', break: 'Nghỉ giữa lượt' };
ws.on('message', (d) => {
  const m = JSON.parse(d);
  if (m.type === 'feed') { feed = m.feed; return; }
  if (m.type !== 'state' || !m.seg) return;
  const g = m.game, fin = g && g.total && g.qNo === g.total;
  const key = `${m.seg.id}|${m.phase}${m.phase === 'question' || m.phase === 'reveal' ? (fin ? '|cuoi' : '') : ''}`;
  if (key !== lastKey) { lastKey = key; first[key] = Date.now(); }
  cur = { key, m, fin };
  if (!snaps[key] && DELAY[m.phase] != null && Date.now() - first[key] >= DELAY[m.phase]) {
    snaps[key] = { key, seg: m.seg.name, segId: m.seg.id, phase: m.phase, final: !!fin, label: m.phase === 'break' ? 'Màn chờ / nghỉ giữa lượt' : `${m.seg.name} · ${LABEL[m.phase]}${fin && m.phase !== 'podium' && m.phase !== 'break' ? ' (câu cuối)' : ''}`, state: { ...m, feed } };
    console.log('ghi', key);
  }
});
ws.on('open', async () => {
  const _need = (id) => ['question', 'question|cuoi', 'reveal', 'reveal|cuoi', 'podium', 'break'].map((k) => k.replace(/^(\w+)/, `${id}|$1`));
  const segs = ['word', 'zhpinyin', 'zhnghe', 'zhnghia'];
  const done = () => segs.every((s) => ['question', 'question|cuoi', 'reveal', 'reveal|cuoi', 'podium'].every((k) => snaps[`${s}|${k}`]) || (snaps[`${s}|podium`]));
  await cmd('endGame'); await new Promise((r) => setTimeout(r, 800)); await cmd('startGame');
  const t0 = Date.now();
  const iv = setInterval(async () => {
    if (cur && (cur.m.phase === 'question' || cur.m.phase === 'reveal') && snaps[cur.key]) await cmd('next');
    if (cur && cur.m.phase === 'podium' && snaps[cur.key]) await cmd('next');
    if (cur && cur.m.phase === 'break' && snaps[cur.key]) await cmd('next');
    if (Date.now() - t0 > 20000 && Math.floor((Date.now() - t0) / 1000) % 20 === 0) console.log('đang có', Object.keys(snaps).join(' '), '| màn hiện tại', cur && cur.key);
    if (done() || Date.now() - t0 > 600000) {
      clearInterval(iv);
      const list = Object.values(snaps), order = { word: 0, zhpinyin: 1, zhnghe: 2, zhnghia: 3 }, po = { question: 0, reveal: 1, podium: 2, break: 3 };
      list.sort((a, b) => (order[a.segId] - order[b.segId]) || (po[a.phase] - po[b.phase]) || (a.final - b.final));
      const out = path.join(__dirname, 'public', 'gallery.json');
      fs.writeFileSync(out, JSON.stringify({ made: new Date().toISOString().slice(0, 10), shots: list }));
      console.log('xong', list.length, 'màn →', out); process.exit(0);
    }
  }, 700);
});
