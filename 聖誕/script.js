const myId = Math.random().toString(36).slice(2);
const channel = new BroadcastChannel('north_pole_multi_file');
const peers = new Map([[myId, Date.now()]]);

function updateOnlineCount() {
  const now = Date.now();
  peers.forEach((t, k) => {
    if (k !== myId && now - t > 4000) peers.delete(k);
  });
  const el = document.getElementById('onlineCount');
  if (el) el.textContent = peers.size;
}

setInterval(() => {
  peers.set(myId, Date.now());
  channel.postMessage({ type: 'HB', id: myId });
  updateOnlineCount();
}, 1500);

window.addEventListener('beforeunload', () => channel.postMessage({ type: 'BYE', id: myId }));
channel.postMessage({ type: 'HB', id: myId });

const names = ['雪花精靈', '馴鹿魯道夫', '薑餅人騎士', '熱可可熊', '極光旅人', '糖果拐杖貓'];
let playerName = localStorage.getItem('np_player_name') ||
  names[Math.floor(Math.random() * names.length)] + '#' + Math.floor(10 + Math.random() * 89);

const nameDisplay = document.getElementById('playerNameDisplay');
if (nameDisplay) nameDisplay.textContent = playerName;

const nameBtn = document.getElementById('playerNameBtn');
if (nameBtn) {
  nameBtn.onclick = () => {
    const next = prompt('請輸入你的聖誕精靈暱稱：', playerName);
    if (next && next.trim()) {
      playerName = next.trim().slice(0, 14);
      localStorage.setItem('np_player_name', playerName);
      nameDisplay.textContent = playerName;
    }
  };
}

channel.addEventListener('message', (e) => {
  const d = e.data;
  if (d.type === 'HB') {
    if (!peers.has(d.id)) {
      peers.set(d.id, Date.now());
      channel.postMessage({ type: 'HB', id: myId });
    } else {
      peers.set(d.id, Date.now());
    }
    updateOnlineCount();
  } else if (d.type === 'BYE') {
    peers.delete(d.id);
    updateOnlineCount();
  }
});