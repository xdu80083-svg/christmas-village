const answers = [null, null, null];
let latestVerdict = null, scanTimer = null, isScanning = false, hallRecords = [];
let hallUpdatedAt = 0;
const knownQuizPeers = new Set();

function escapeQuizHtml(str) {
  return String(str).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

document.querySelectorAll('.q-box').forEach(box => {
  const q = Number(box.dataset.q);
  box.querySelectorAll('.opt-btn').forEach(btn => {
    btn.onclick = () => {
      box.querySelectorAll('.opt-btn').forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      answers[q] = Number(btn.dataset.score);
      if (answers.every(a => a !== null)) {
        const st = document.getElementById('scanStatusText');
        st.textContent = '✅ 題目已完成！請長按下方掌紋區 1.5 秒進行魔法掃描';
        st.style.color = '#4ade80';
      }
    };
  });
});

const palmPad = document.getElementById('palmPad');
const postHallBtn = document.getElementById('postHallBtn');

const cancelScan = () => {
  clearTimeout(scanTimer);
  palmPad.classList.remove('scanning');
  if (isScanning) {
    isScanning = false;
    const st = document.getElementById('scanStatusText');
    st.textContent = '⚠️ 掃描中斷，請長按掌紋區滿 1.5 秒完成掃描';
    st.style.color = '#ffd166';
  }
};

palmPad.onpointerdown = e => {
  e.preventDefault();
  if (answers.some(a => a === null)) return alert('請先完成上方 3 題聖誕問答！');
  clearTimeout(scanTimer);
  isScanning = true;
  palmPad.classList.add('scanning');
  const st = document.getElementById('scanStatusText');
  st.textContent = '🔍 正在連線北極總部資料庫...';
  st.style.color = '#4cc9f0';
  scanTimer = setTimeout(() => {
    isScanning = false;
    palmPad.classList.remove('scanning');
    generateCert();
  }, 1500);
};
palmPad.onpointerup = palmPad.onpointerleave = palmPad.onpointercancel = cancelScan;
palmPad.oncontextmenu = e => e.preventDefault();

function generateCert() {
  const total = answers.reduce((a, b) => a + b, 0), isNice = total >= 65;
  latestVerdict = {
    id: Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    name: playerName,
    score: total,
    badge: isNice ? '🌟 乖寶寶' : '😈 淘氣鬼',
    ts: Date.now()
  };
  const c = document.getElementById('certCanvas'), cx = c.getContext('2d');
  const bg = cx.createLinearGradient(0, 0, 680, 420);
  bg.addColorStop(0, isNice ? '#102a43' : '#3b0d11');
  bg.addColorStop(1, isNice ? '#1d4e89' : '#69141d');
  cx.fillStyle = bg; cx.fillRect(0, 0, 680, 420);
  cx.strokeStyle = '#ffd166'; cx.lineWidth = 8; cx.strokeRect(16, 16, 648, 388);
  cx.fillStyle = '#ffd166'; cx.font = 'bold 26px sans-serif'; cx.textAlign = 'center'; cx.fillText('🎅 NORTH POLE OFFICIAL CERTIFICATE', 340, 76);
  cx.fillStyle = '#4cc9f0'; cx.font = 'bold 34px sans-serif'; cx.fillText(playerName, 340, 165, 580);
  cx.fillStyle = isNice ? '#4ade80' : '#ff8fa3'; cx.font = 'bold 26px sans-serif';
  cx.fillText(isNice ? '🌟 榮譽頭號乖寶寶 (NICE LIST)' : '😈 可愛爆擊淘氣鬼 (NAUGHTY ELF)', 340, 225, 580);
  cx.fillStyle = '#fff'; cx.font = '18px sans-serif'; cx.fillText(`年度乖巧指數：${total} / 100 分`, 340, 275);
  cx.strokeStyle = '#ff595e'; cx.lineWidth = 4; cx.beginPath(); cx.arc(560, 330, 44, 0, Math.PI * 2); cx.stroke();
  cx.fillStyle = '#ff595e'; cx.font = 'bold 14px sans-serif'; cx.fillText('SANTA', 560, 326); cx.fillText('APPROVED', 560, 344);
  document.getElementById('certResultBox').style.display = 'block';
  const st = document.getElementById('scanStatusText');
  st.textContent = '🎉 審查完成！你的專屬官方認證書已生成';
  st.style.color = '#4ade80';
  postHallBtn.disabled = false;
  postHallBtn.textContent = '📣 張貼到北極榮譽榜';
}

document.getElementById('downloadCertBtn').onclick = () => {
  const a = document.createElement('a');
  const safeName = String(playerName).replace(/[\\/:*?"<>|]/g, '_');
  a.download = `聖誕認證書_${safeName}.png`;
  a.href = document.getElementById('certCanvas').toDataURL();
  a.click();
};

function mergeHallRecords(incoming) {
  if (!Array.isArray(incoming)) return false;
  const byId = new Map();
  let changed = false;

  hallRecords.forEach(r => {
    if (!r || typeof r !== 'object') return;
    const key = r.id || `${r.name}_${r.score}_${r.badge}`;
    byId.set(key, r);
  });

  incoming.forEach(r => {
    if (!r || typeof r !== 'object') return;
    const name = String(r.name || '神秘精靈').slice(0, 20);
    const badge = String(r.badge || '').slice(0, 20);
    const score = Number(r.score) || 0;
    const ts = Number(r.ts) || 0;
    const id = r.id ? String(r.id) : `${name}_${score}_${badge}`;
    if (!byId.has(id)) {
      byId.set(id, { id, name, score, badge, ts });
      changed = true;
    }
  });

  if (changed) {
    hallRecords = Array.from(byId.values())
      .sort((a, b) => (Number(b.ts) || 0) - (Number(a.ts) || 0))
      .slice(0, 50);
  }
  return changed;
}

function sendHallSync() {
  if (hallRecords.length > 0) {
    channel.postMessage({ type: 'HALL_SYNC', hallRecords, updatedAt: hallUpdatedAt });
  }
}

postHallBtn.onclick = () => {
  if (!latestVerdict) return;
  if (hallRecords.some(r => r.id === latestVerdict.id)) return;
  hallRecords.unshift({ ...latestVerdict });
  hallRecords.sort((a, b) => (Number(b.ts) || 0) - (Number(a.ts) || 0));
  if (hallRecords.length > 50) hallRecords = hallRecords.slice(0, 50);
  hallUpdatedAt = Math.max(Date.now(), hallUpdatedAt + 1);
  postHallBtn.disabled = true;
  postHallBtn.textContent = '✅ 已張貼到榮譽榜';
  renderHall();
  sendHallSync();
  if (window.npState) window.npState.save('hall', { hallRecords, updatedAt: hallUpdatedAt });
};

function renderHall() {
  document.getElementById('hallList').innerHTML = hallRecords.length
    ? hallRecords.map(r => `<div class="hall-item"><strong>${escapeQuizHtml(r.name)}</strong><br/><span style="color:#ffd166;">${escapeQuizHtml(r.badge)}</span>（${Number(r.score) || 0} 分）</div>`).join('')
    : '<div style="color:#94b8db;font-size:.85rem;">尚無人張貼，快成為第一位上榜者！</div>';
}

channel.addEventListener('message', e => {
  const d = e.data;
  if (!d || typeof d !== 'object') return;
  if (d.type === 'HALL_SYNC') {
    if (mergeHallRecords(d.hallRecords)) {
      hallUpdatedAt = Math.max(hallUpdatedAt, Number(d.updatedAt) || 0);
      renderHall();
    }
  } else if (d.type === 'HALL_REQ') {
    sendHallSync();
  } else if (d.type === 'HB' && d.id && !knownQuizPeers.has(d.id)) {
    knownQuizPeers.add(d.id);
    sendHallSync();
  } else if (d.type === 'BYE' && d.id) {
    knownQuizPeers.delete(d.id);
  }
});

if (window.npState) {
  window.npState.onLoad('hall', data => {
    if (data && typeof data === 'object' && mergeHallRecords(data.hallRecords)) {
      hallUpdatedAt = Math.max(hallUpdatedAt, Number(data.updatedAt) || 0);
      renderHall();
    }
  });
}

renderHall();
channel.postMessage({ type: 'HALL_REQ' });