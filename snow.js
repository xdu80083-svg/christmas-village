const canvas = document.getElementById('snowCanvas');
const ctx = canvas.getContext('2d');
let score = 0;
const ACC_KEYS = ['hat', 'scarf', 'nose', 'arms', 'buttons', 'lights'];
let snowmanState = { height: 165, accessories: { hat: true, scarf: true, nose: true, arms: false, buttons: false, lights: false } };
let snowmanUpdatedAt = 0;
const knownSnowPeers = new Set();

const flakes = Array.from({ length: 75 }, () => ({ x: Math.random() * 1000, y: Math.random() * 600, r: 1.5 + Math.random() * 3, speed: 0.6 + Math.random() * 1.4, drift: Math.random() * 6 }));
const elves = [
  { name: '糖霜小精靈', x: 140, y: 430, vx: 1.4, color: '#ff6b6b', stunned: 0 },
  { name: '鈴鐺小精靈', x: 640, y: 455, vx: -1.6, color: '#4ecdc4', stunned: 0 },
  { name: '薑餅小精靈', x: 260, y: 495, vx: 1.1, color: '#ffd166', stunned: 0 }
];
const snowballs = [], splashes = [];

function resizeCanvas() {
  canvas.width = canvas.parentElement.clientWidth;
  canvas.height = canvas.parentElement.clientHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function addSnowFeed(msg) {
  const f = document.getElementById('snowFeed');
  const d = document.createElement('div');
  d.textContent = msg;
  f.prepend(d);
  if (f.children.length > 15) f.lastChild.remove();
}

function updateSnowmanUI() {
  document.getElementById('snowmanHeight').textContent = snowmanState.height;
  document.getElementById('snowmanBar').style.width = Math.min(100, Math.round((snowmanState.height / 300) * 100)) + '%';
  document.getElementById('snowmanStageLabel').textContent =
    snowmanState.height >= 260 ? 'Lv.4 傳說巨神雪人' :
    snowmanState.height >= 210 ? 'Lv.3 三層大雪人' :
    snowmanState.height >= 130 ? 'Lv.2 雙層雪球' : 'Lv.1 迷你小雪人';
  document.querySelectorAll('.acc-btn').forEach(btn => btn.classList.toggle('equipped', !!snowmanState.accessories[btn.dataset.acc]));
}

function broadcastSnowmanUpdate() {
  snowmanUpdatedAt = Math.max(Date.now(), snowmanUpdatedAt + 1);
  const payload = { state: snowmanState, updatedAt: snowmanUpdatedAt };
  channel.postMessage({ type: 'SNOWMAN_UPDATE', ...payload, actor: playerName });
  if (window.npState) window.npState.save('snowman', payload);
}

function sendSnowmanSync() {
  if (snowmanUpdatedAt > 0) {
    channel.postMessage({ type: 'SNOWMAN_SYNC', state: snowmanState, updatedAt: snowmanUpdatedAt });
  }
}

function applySnowmanState(state) {
  const nextHeight = Math.max(80, Math.min(300, Number(state.height) || 165));
  const nextAcc = { ...snowmanState.accessories };
  if (state.accessories && typeof state.accessories === 'object') {
    ACC_KEYS.forEach(k => {
      if (k in state.accessories) nextAcc[k] = !!state.accessories[k];
    });
  }
  snowmanState = { height: nextHeight, accessories: nextAcc };
  updateSnowmanUI();
}

document.getElementById('rollSnowBtn').onclick = () => {
  if (snowmanState.height < 300) {
    snowmanState.height += 5;
    updateSnowmanUI();
    addSnowFeed(`⛄ ${playerName} 滾雪球疊高到 ${snowmanState.height} cm！`);
    broadcastSnowmanUpdate();
  }
};

document.getElementById('meltSnowBtn').onclick = () => {
  if (snowmanState.height > 80) {
    snowmanState.height -= 5;
    updateSnowmanUI();
    addSnowFeed(`☀️ ${playerName} 讓雪人融化下降到 ${snowmanState.height} cm！`);
    broadcastSnowmanUpdate();
  }
};

document.querySelectorAll('.acc-btn').forEach(btn => {
  btn.onclick = () => {
    const k = btn.dataset.acc;
    snowmanState.accessories[k] = !snowmanState.accessories[k];
    updateSnowmanUI();
    addSnowFeed(`✨ ${playerName} 調整了「${btn.textContent.trim()}」`);
    broadcastSnowmanUpdate();
  };
});

function throwSnowball(tx, ty, remote = false) {
  if (canvas.width <= 0 || canvas.height <= 0) return;
  snowballs.push({ sx: canvas.width / 2 + (Math.random() * 140 - 70), sy: canvas.height - 15, tx, ty, progress: 0, remote });
  if (!remote) channel.postMessage({ type: 'THROW_SNOWBALL', rx: tx / canvas.width, ry: ty / canvas.height });
}

canvas.onpointerdown = e => {
  const r = canvas.getBoundingClientRect();
  throwSnowball(e.clientX - r.left, e.clientY - r.top);
};

function renderLoop() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const hy = canvas.height * 0.64;
  ctx.fillStyle = '#e8f4ff';
  ctx.beginPath(); ctx.moveTo(0, hy); ctx.quadraticCurveTo(canvas.width * 0.5, hy - 28, canvas.width, hy); ctx.lineTo(canvas.width, canvas.height); ctx.lineTo(0, canvas.height); ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  flakes.forEach(f => {
    f.y += f.speed; f.x += Math.sin(f.drift += 0.02) * 0.5;
    if (f.y > canvas.height) { f.y = -5; f.x = Math.random() * canvas.width; }
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
  });

  const cx = canvas.width * 0.5, baseY = hy + 85;
  const scaleFit = Math.min(1, canvas.height / 520);
  const s = (snowmanState.height / 180) * scaleFit;
  const r1 = 54 * s, r2 = 38 * s, r3 = 26 * s;
  const y1 = baseY - r1 * 0.85, y2 = y1 - r1 * 0.85 - r2 * 0.75, y3 = y2 - r2 * 0.85 - r3 * 0.75;

  if (snowmanState.accessories.arms) {
    ctx.strokeStyle = '#6b4226'; ctx.lineWidth = 4 * s;
    ctx.beginPath(); ctx.moveTo(cx - r2 * 0.85, y2); ctx.lineTo(cx - r2 * 1.85, y2 - 28 * s); ctx.moveTo(cx + r2 * 0.85, y2); ctx.lineTo(cx + r2 * 1.85, y2 - 28 * s); ctx.stroke();
  }
  [{ y: y1, r: r1 }, { y: y2, r: r2 }, { y: y3, r: r3 }].forEach(b => {
    const g = ctx.createRadialGradient(cx - b.r * 0.3, b.y - b.r * 0.3, 4, cx, b.y, b.r);
    g.addColorStop(0, '#fff'); g.addColorStop(1, '#cbe3fa');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, b.y, b.r, 0, Math.PI * 2); ctx.fill();
  });
  if (snowmanState.accessories.lights) {
    const cols = ['#ff595e', '#ffca3a', '#8ac926', '#1982c4'];
    for (let i = -3; i <= 3; i++) {
      ctx.fillStyle = cols[Math.abs(i + Math.floor(Date.now() / 300)) % 4];
      ctx.beginPath(); ctx.arc(cx + i * (r2 * 0.25), y2 + Math.abs(i) * 3, 4.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  if (snowmanState.accessories.buttons) {
    ctx.fillStyle = '#1e293b';
    [-10, 8].forEach(dy => { ctx.beginPath(); ctx.arc(cx, y2 + dy * s, 4 * s, 0, Math.PI * 2); ctx.fill(); });
  }
  if (snowmanState.accessories.scarf) {
    ctx.fillStyle = '#e63946';
    ctx.fillRect(cx - r3 * 0.85, y3 + r3 * 0.65, r3 * 1.7, 10 * s);
    ctx.fillRect(cx + r3 * 0.25, y3 + r3 * 0.65, 11 * s, 28 * s);
  }
  ctx.fillStyle = '#0f172a';
  ctx.beginPath(); ctx.arc(cx - 8 * s, y3 - 5 * s, 3.2 * s, 0, Math.PI * 2); ctx.arc(cx + 8 * s, y3 - 5 * s, 3.2 * s, 0, Math.PI * 2); ctx.fill();
  if (snowmanState.accessories.nose) {
    ctx.fillStyle = '#f97316';
    ctx.beginPath(); ctx.moveTo(cx, y3 + s); ctx.lineTo(cx + 22 * s, y3 + 5 * s); ctx.lineTo(cx, y3 + 8 * s); ctx.fill();
  }
  if (snowmanState.accessories.hat) {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(cx - r3 * 1.05, y3 - r3 * 0.98, r3 * 2.1, 6 * s);
    ctx.fillRect(cx - r3 * 0.65, y3 - r3 * 1.85, r3 * 1.3, r3 * 0.9);
    ctx.fillStyle = '#e63946';
    ctx.fillRect(cx - r3 * 0.65, y3 - r3 * 1.15, r3 * 1.3, 5 * s);
  }

  const maxElfX = Math.max(50, canvas.width - 50);
  elves.forEach(e => {
    const drawY = Math.min(Math.max(e.y, hy + 28), Math.max(hy + 28, canvas.height - 38));
    if (e.stunned > 0) {
      e.stunned--;
    } else {
      e.x += e.vx;
      if (e.x < 50) { e.x = 50; e.vx = Math.abs(e.vx); }
      else if (e.x > maxElfX) { e.x = maxElfX; e.vx = -Math.abs(e.vx); }
    }
    e._drawY = drawY;
    ctx.fillStyle = e.color; ctx.beginPath(); ctx.arc(e.x, drawY, 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e63946'; ctx.beginPath(); ctx.moveTo(e.x - 14, drawY - 10); ctx.lineTo(e.x + 14, drawY - 10); ctx.lineTo(e.x, drawY - 34); ctx.fill();
    ctx.fillStyle = '#0f172a'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(e.stunned > 0 ? '💫 暈眩中!' : e.name, e.x, drawY + 30);
  });

  for (let i = snowballs.length - 1; i >= 0; i--) {
    const b = snowballs[i]; b.progress += 0.055; const t = b.progress;
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(b.sx + (b.tx - b.sx) * t, b.sy + (b.ty - b.sy) * t - Math.sin(t * Math.PI) * 90, Math.max(4, 14 * (1 - t * 0.45)), 0, Math.PI * 2); ctx.fill();
    if (t >= 1) {
      for (let k = 0; k < 10; k++) { const a = (Math.PI * 2 * k) / 10; splashes.push({ x: b.tx, y: b.ty, vx: Math.cos(a) * 2.5, vy: Math.sin(a) * 2.5, life: 24 }); }
      if (!b.remote) elves.forEach(e => { if (Math.hypot(e.x - b.tx, (e._drawY || e.y) - b.ty) < 34) { e.stunned = 70; score += 10; document.getElementById('snowScore').textContent = score; addSnowFeed(`🎯 ${playerName} 擊中「${e.name}」(+10分)！`); } });
      snowballs.splice(i, 1);
    }
  }
  for (let i = splashes.length - 1; i >= 0; i--) {
    const p = splashes[i]; p.x += p.vx; p.y += p.vy; p.life--;
    ctx.fillStyle = `rgba(255,255,255,${p.life / 24})`; ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill();
    if (p.life <= 0) splashes.splice(i, 1);
  }
  requestAnimationFrame(renderLoop);
}

function handleRemoteSnowman(data, label) {
  if (!data || !data.state || !data.state.accessories) return;
  const ts = Number(data.updatedAt) || 0;
  if (label === 'update') {
    if (ts > 0 && ts < snowmanUpdatedAt) return;
    snowmanUpdatedAt = Math.max(snowmanUpdatedAt, ts);
    applySnowmanState(data.state);
    addSnowFeed(`📡 [同步] ${data.actor || '隊友'} 更新了雪人！`);
  } else if (ts > snowmanUpdatedAt) {
    snowmanUpdatedAt = ts;
    applySnowmanState(data.state);
    addSnowFeed(`📡 [同步] 已載入大家目前堆的雪人（${snowmanState.height} cm）！`);
  }
}

channel.addEventListener('message', e => {
  const d = e.data;
  if (!d || typeof d !== 'object') return;
  if (d.type === 'SNOWMAN_UPDATE') {
    handleRemoteSnowman(d, 'update');
  } else if (d.type === 'SNOWMAN_SYNC') {
    handleRemoteSnowman(d, 'sync');
  } else if (d.type === 'SNOWMAN_REQ') {
    sendSnowmanSync();
  } else if (d.type === 'HB' && d.id && !knownSnowPeers.has(d.id)) {
    knownSnowPeers.add(d.id);
    sendSnowmanSync();
  } else if (d.type === 'BYE' && d.id) {
    knownSnowPeers.delete(d.id);
  } else if (d.type === 'THROW_SNOWBALL' && Number.isFinite(d.rx) && Number.isFinite(d.ry)) {
    const rx = Math.max(0, Math.min(1, d.rx));
    const ry = Math.max(0, Math.min(1, d.ry));
    throwSnowball(rx * canvas.width, ry * canvas.height, true);
  }
});

if (window.npState) {
  window.npState.onLoad('snowman', data => handleRemoteSnowman(data, 'sync'));
}

updateSnowmanUI();
channel.postMessage({ type: 'SNOWMAN_REQ' });
renderLoop();