// Mảnh dùng chung của các bộ giao diện (skins/*.js).
const rnd = (i, k = 1) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); }; // giả ngẫu nhiên: lần nào dựng cũng ra cùng hình
const range = (n, fn) => [...Array(n)].map((_, i) => fn(i)).join('');
module.exports = { rnd, range };
