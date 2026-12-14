const answers = [null, null, null];
let latestVerdict = null, scanTimer = null, hallRecords = [];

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
palmPad.onpointerdown = e => {
  e.preventDefault();
  if (answers.some(a => a === null)) return alert('請先完成上方 3 題聖誕問答！');
  palmPad.classList.add('scanning');
  document.getElementById('scanStatusText').textContent = '🔍 正在連線北極總部資料庫...';
  scanTimer = setTimeout(() => { palmPad.classList.remove('scanning'); generateCert(); }, 1500);
};
palmPad.onpointerup = palmPad.onpointerleave = () => { clearTimeout(scanTimer); palmPad.classList.remove('scanning'); };

function generateCert() {
  const total = answers.reduce((a, b) => a + b, 0), isNice = total >= 65;
  latestVerdict = { name: playerName, score: total, badge: isNice ? '🌟 乖寶寶' : '😈 淘氣鬼' };
  const c = document.getElementById('certCanvas'), cx = c.getContext('2d');
  const bg = cx.createLinearGradient(0, 0, 680, 420);
  bg.addColorStop(0, isNice ? '#102a43' : '#3b0d11');
  bg.addColorStop(1, isNice ? '#1d4e89' : '#69141d');
  cx.fillStyle = bg; cx.fillRect(0, 0, 680, 420);
  cx.strokeStyle = '#ffd166'; cx.lineWidth = 8; cx.strokeRect(16, 16, 648, 388);
  cx.fillStyle = '#ffd166'; cx.font = 'bold 26px sans-serif'; cx.textAlign = 'center'; cx.fillText('🎅 NORTH POLE OFFICIAL CERTIFICATE', 340, 76);
  cx.fillStyle = '#4cc9f0'; cx.font = 'bold 34px sans-serif'; cx.fillText(playerName, 340, 165);
  cx.fillStyle = isNice ? '#4ade80' : '#ff8fa3'; cx.font = 'bold 26px sans-serif';
  cx.fillText(isNice ? '🌟 榮譽頭號乖寶寶 (NICE LIST)' : '😈 可愛爆擊淘氣鬼 (NAUGHTY ELF)', 340, 225);
  cx.fillStyle = '#fff'; cx.font = '18px sans-serif'; cx.fillText(`年度乖巧指數：${total} / 100 分`, 340, 275);
  cx.strokeStyle = '#ff595e'; cx.lineWidth = 4; cx.beginPath(); cx.arc(560, 330, 44, 0, 7); cx.stroke();
  cx.fillStyle = '#ff595e'; cx.font = 'bold 14px sans-serif'; cx.fillText('SANTA', 560, 326); cx.fillText('APPROVED', 560, 344);
  document.getElementById('certResultBox').style.display = 'block';
  document.getElementById('scanStatusText').textContent = '🎉 審查完成！你的專屬官方認證書已生成';
}

document.getElementById('downloadCertBtn').onclick = () => {
  const a = document.createElement('a');
  a.download = `聖誕認證書_${playerName}.png`;
  a.href = document.getElementById('certCanvas').toDataURL();
  a.click();
};

document.getElementById('postHallBtn').onclick = () => {
  if (!latestVerdict) return;
  hallRecords.unshift(latestVerdict);
  renderHall();
  channel.postMessage({ type: 'HALL_SYNC', hallRecords });
};

function renderHall() {
  document.getElementById('hallList').innerHTML = hallRecords.length
    ? hallRecords.map(r => `<div class="hall-item"><strong>${r.name}</strong><br/><span style="color:#ffd166;">${r.badge}</span>（${r.score} 分）</div>`).join('')
    : '<div style="color:#94b8db;font-size:.85rem;">尚無人張貼，快成為第一位上榜者！</div>';
}

channel.addEventListener('message', e => {
  if (e.data.type === 'HALL_SYNC') { hallRecords = e.data.hallRecords; renderHall(); }
});
renderHall();