let gifts = [
  { id: 1, emoji: '🎮', title: '限量復古掌上遊戲機', note: '祝你每天都像過聖誕節一樣快樂！', sender: '系統禮盒', owner: null, clicks: 0, steals: 0, updatedAt: 0 },
  { id: 2, emoji: '🧸', title: '100cm 超軟抱抱泰迪熊', note: '寒流來襲也不怕冷啦～', sender: '系統禮盒', owner: null, clicks: 0, steals: 0, updatedAt: 0 },
  { id: 3, emoji: '☕', title: '北極星光變色馬克杯', note: '裝熱水會出現極光圖案喔！', sender: '系統禮盒', owner: null, clicks: 0, steals: 0, updatedAt: 0 }
];
let giftLogs = ['🎁 禮物池已就緒，點擊禮盒連點撕開包裝！'];
let giftsUpdatedAt = 0;
const knownGiftPeers = new Set();

function escapeGiftHtml(str) {
  return String(str).replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]));
}

function sanitizeGift(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = Number(raw.id);
  if (!Number.isFinite(id)) return null;
  return {
    id,
    emoji: String(raw.emoji || '🎁').slice(0, 8),
    title: String(raw.title || '神秘禮物').slice(0, 40),
    note: String(raw.note || '').slice(0, 120),
    sender: String(raw.sender || '神秘精靈').slice(0, 20),
    owner: raw.owner ? String(raw.owner).slice(0, 20) : null,
    clicks: Math.max(0, Math.min(4, Number(raw.clicks) || 0)),
    steals: Math.max(0, Math.min(2, Number(raw.steals) || 0)),
    updatedAt: Number(raw.updatedAt) || 0
  };
}

function sortGiftsList(list) {
  return list.sort((a, b) => {
    const aSys = a.id <= 3;
    const bSys = b.id <= 3;
    if (aSys !== bSys) return aSys ? 1 : -1;
    if (aSys && bSys) return a.id - b.id;
    return b.id - a.id;
  });
}

function renderGifts() {
  document.getElementById('giftGrid').innerHTML = gifts.map(g => {
    const safeId = Number(g.id);
    if (!Number.isFinite(safeId)) return '';
    return g.clicks < 4 ? `
    <div class="gift-card wrapped" onclick="tearGift(${safeId})">
      <div style="font-size:0.78rem;color:#ffd166;">來自：${escapeGiftHtml(g.sender)}</div>
      <div style="font-size:2.6rem;margin:6px 0;">🎁</div>
      <div style="font-weight:700;">神秘聖誕禮盒</div>
      <div class="tear-bar"><div class="tear-fill" style="width:${(g.clicks / 4) * 100}%"></div></div>
      <div style="font-size:0.8rem;">連點撕開包裝 (${g.clicks}/4)</div>
    </div>` : `
    <div class="gift-card">
      <span class="steal-badge">${g.steals >= 2 ? '🔒 已鎖定' : `可搶 ${2 - g.steals} 次`}</span>
      <div style="font-size:2.6rem;margin:6px 0;">${escapeGiftHtml(g.emoji)}</div>
      <div style="font-weight:700;color:#ffd166;">${escapeGiftHtml(g.title)}</div>
      <div style="font-size:0.8rem;color:#cbd5e1;margin:6px 0;">「${escapeGiftHtml(g.note)}」</div>
      <div style="font-size:0.82rem;margin-bottom:10px;">持有者：<strong style="color:#4ade80;">${escapeGiftHtml(g.owner || '')}</strong></div>
      <button class="btn-primary" style="width:100%;padding:7px;" ${g.owner === playerName || g.steals >= 2 ? 'disabled' : ''} onclick="stealGift(${safeId})">
        ${g.owner === playerName ? '👑 你目前持有中' : g.steals >= 2 ? '🛡️ 達搶奪上限' : '⚡ 發動搶奪 (Steal!)'}
      </button>
    </div>`;
  }).join('');

  document.getElementById('giftLogs').innerHTML = giftLogs.map(l => `<div class="log-item">${escapeGiftHtml(l)}</div>`).join('');
}

window.tearGift = id => {
  const g = gifts.find(x => x.id === id);
  if (!g || g.clicks >= 4) return;
  g.clicks++;
  if (g.clicks >= 4) {
    g.owner = playerName;
    giftLogs.unshift(`🎉 ${playerName} 獲得【${g.title}】！`);
  }
  giftsUpdatedAt = Math.max(Date.now(), giftsUpdatedAt + 1);
  g.updatedAt = giftsUpdatedAt;
  syncGifts();
};

window.stealGift = id => {
  const g = gifts.find(x => x.id === id);
  if (!g || g.clicks < 4 || g.owner === playerName || g.steals >= 2) return;
  const prev = g.owner;
  g.owner = playerName;
  g.steals++;
  giftsUpdatedAt = Math.max(Date.now(), giftsUpdatedAt + 1);
  g.updatedAt = giftsUpdatedAt;
  giftLogs.unshift(`⚡ ${playerName} 從 ${prev} 搶走了【${g.title}】！`);
  syncGifts();
};

function syncGifts() {
  if (giftLogs.length > 30) giftLogs = giftLogs.slice(0, 30);
  renderGifts();
  const payload = { gifts, giftLogs, updatedAt: giftsUpdatedAt };
  channel.postMessage({ type: 'GIFTS_SYNC', ...payload });
  if (window.npState) window.npState.save('gifts', payload);
}

function sendGiftsSync() {
  if (giftsUpdatedAt > 0) {
    channel.postMessage({ type: 'GIFTS_SYNC', gifts, giftLogs, updatedAt: giftsUpdatedAt });
  }
}

function mergeGifts(incomingGifts, incomingLogs, incomingUpdatedAt) {
  if (!Array.isArray(incomingGifts)) return;
  const localMap = new Map(gifts.map(g => [g.id, g]));
  let changed = false;

  incomingGifts.forEach(raw => {
    const inc = sanitizeGift(raw);
    if (!inc) return;
    if (!localMap.has(inc.id)) {
      localMap.set(inc.id, inc);
      changed = true;
    } else {
      const local = localMap.get(inc.id);
      const tieBreakOwner =
        inc.clicks === local.clicks &&
        inc.steals === local.steals &&
        inc.updatedAt === local.updatedAt &&
        !!inc.owner &&
        (!local.owner || inc.owner < local.owner);
      const shouldReplace =
        inc.clicks > local.clicks ||
        (inc.clicks === local.clicks && inc.steals > local.steals) ||
        (inc.clicks === local.clicks && inc.steals === local.steals && inc.updatedAt > local.updatedAt) ||
        tieBreakOwner;
      if (shouldReplace) {
        Object.assign(local, inc);
        changed = true;
      }
    }
  });

  if (changed) {
    gifts = sortGiftsList(Array.from(localMap.values()));
  }

  const incTs = Number(incomingUpdatedAt) || 0;
  if (Array.isArray(incomingLogs) && incTs > giftsUpdatedAt) {
    giftLogs = incomingLogs.map(l => String(l)).slice(0, 30);
    giftsUpdatedAt = incTs;
    changed = true;
  }

  if (changed) renderGifts();
}

document.getElementById('addGiftForm').onsubmit = e => {
  e.preventDefault();
  const title = document.getElementById('giftTitle').value.trim();
  const note = document.getElementById('giftNote').value.trim();
  if (!title) return;
  const ts = Math.max(Date.now(), giftsUpdatedAt + 1);
  giftsUpdatedAt = ts;
  gifts.unshift({
    id: ts,
    emoji: document.getElementById('giftEmoji').value,
    title,
    note,
    sender: playerName,
    owner: null,
    clicks: 0,
    steals: 0,
    updatedAt: ts
  });
  gifts = sortGiftsList(gifts);
  giftLogs.unshift(`🎁 ${playerName} 投入了新禮物！`);
  document.getElementById('giftTitle').value = '';
  document.getElementById('giftNote').value = '';
  syncGifts();
};

channel.addEventListener('message', e => {
  const d = e.data;
  if (!d || typeof d !== 'object') return;
  if (d.type === 'GIFTS_SYNC') {
    mergeGifts(d.gifts, d.giftLogs, d.updatedAt);
  } else if (d.type === 'GIFTS_REQ') {
    sendGiftsSync();
  } else if (d.type === 'HB' && d.id && !knownGiftPeers.has(d.id)) {
    knownGiftPeers.add(d.id);
    sendGiftsSync();
  } else if (d.type === 'BYE' && d.id) {
    knownGiftPeers.delete(d.id);
  }
});

window.addEventListener('np-name-change', () => renderGifts());

if (window.npState) {
  window.npState.onLoad('gifts', data => {
    if (data && typeof data === 'object') {
      mergeGifts(data.gifts, data.giftLogs, data.updatedAt);
    }
  });
}

renderGifts();
channel.postMessage({ type: 'GIFTS_REQ' });