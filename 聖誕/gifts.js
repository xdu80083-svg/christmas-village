let gifts = [
  { id: 1, emoji: '🎮', title: '限量復古掌上遊戲機', note: '祝你每天都像過聖誕節一樣快樂！', sender: '系統禮盒', owner: null, clicks: 0, steals: 0 },
  { id: 2, emoji: '🧸', title: '100cm 超軟抱抱泰迪熊', note: '寒流來襲也不怕冷啦～', sender: '系統禮盒', owner: null, clicks: 0, steals: 0 },
  { id: 3, emoji: '☕', title: '北極星光變色馬克杯', note: '裝熱水會出現極光圖案喔！', sender: '系統禮盒', owner: null, clicks: 0, steals: 0 }
];
let giftLogs = ['🎁 禮物池已就緒，點擊禮盒連點撕開包裝！'];

function renderGifts() {
  document.getElementById('giftGrid').innerHTML = gifts.map(g => g.clicks < 4 ? `
    <div class="gift-card wrapped" onclick="tearGift(${g.id})">
      <div style="font-size:0.78rem;color:#ffd166;">來自：${g.sender}</div>
      <div style="font-size:2.6rem;margin:6px 0;">🎁</div>
      <div style="font-weight:700;">神秘聖誕禮盒</div>
      <div class="tear-bar"><div class="tear-fill" style="width:${(g.clicks / 4) * 100}%"></div></div>
      <div style="font-size:0.8rem;">連點撕開包裝 (${g.clicks}/4)</div>
    </div>` : `
    <div class="gift-card">
      <span class="steal-badge">${g.steals >= 2 ? '🔒 已鎖定' : `可搶 ${2 - g.steals} 次`}</span>
      <div style="font-size:2.6rem;margin:6px 0;">${g.emoji}</div>
      <div style="font-weight:700;color:#ffd166;">${g.title}</div>
      <div style="font-size:0.8rem;color:#cbd5e1;margin:6px 0;">「${g.note}」</div>
      <div style="font-size:0.82rem;margin-bottom:10px;">持有者：<strong style="color:#4ade80;">${g.owner}</strong></div>
      <button class="btn-primary" style="width:100%;padding:7px;" ${g.owner === playerName || g.steals >= 2 ? 'disabled' : ''} onclick="stealGift(${g.id})">
        ${g.owner === playerName ? '👑 你目前持有中' : g.steals >= 2 ? '🛡️ 達搶奪上限' : '⚡ 發動搶奪 (Steal!)'}
      </button>
    </div>`).join('');

  document.getElementById('giftLogs').innerHTML = giftLogs.map(l => `<div class="log-item">${l}</div>`).join('');
}

window.tearGift = id => {
  const g = gifts.find(x => x.id === id);
  g.clicks++;
  if (g.clicks >= 4) {
    g.owner = playerName;
    giftLogs.unshift(`🎉 ${playerName} 獲得【${g.title}】！`);
  }
  syncGifts();
};

window.stealGift = id => {
  const g = gifts.find(x => x.id === id);
  const prev = g.owner;
  g.owner = playerName;
  g.steals++;
  giftLogs.unshift(`⚡ ${playerName} 從 ${prev} 搶走了【${g.title}】！`);
  syncGifts();
};

function syncGifts() {
  renderGifts();
  channel.postMessage({ type: 'GIFTS_SYNC', gifts, giftLogs });
}

document.getElementById('addGiftForm').onsubmit = e => {
  e.preventDefault();
  gifts.unshift({
    id: Date.now(),
    emoji: document.getElementById('giftEmoji').value,
    title: document.getElementById('giftTitle').value.trim(),
    note: document.getElementById('giftNote').value.trim(),
    sender: playerName, owner: null, clicks: 0, steals: 0
  });
  giftLogs.unshift(`🎁 ${playerName} 投入了新禮物！`);
  document.getElementById('giftTitle').value = '';
  document.getElementById('giftNote').value = '';
  syncGifts();
};

channel.addEventListener('message', e => {
  if (e.data.type === 'GIFTS_SYNC') {
    gifts = e.data.gifts;
    giftLogs = e.data.giftLogs;
    renderGifts();
  }
});

renderGifts();