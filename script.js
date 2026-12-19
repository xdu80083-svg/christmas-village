const MQTT_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt'
];
const TOPIC_PREFIX = 'xmas-village-g8-xdu80083-2026/';
const STATE_PREFIX = TOPIC_PREFIX + 'state/';
const textDecoder = new TextDecoder();
const myId = Math.random().toString(36).slice(2);

let brokerIndex = 0;
let mqttClient = null;
let mqttConnected = false;
let mqttLoadingStarted = false;
let hasConnectedOnce = false;
let connectWatchdog = null;

const activeChannels = new Map();
const stateListeners = new Map();
const pendingPublishes = [];
const pendingStates = new Map();
const MAX_PENDING = 30;

function sanitizeTopicKey(name) {
  return String(name).replace(/[^a-zA-Z0-9_-]/g, '_');
}

function getTopic(name) {
  return TOPIC_PREFIX + sanitizeTopicKey(name);
}

function getStateTopic(key) {
  return STATE_PREFIX + sanitizeTopicKey(key);
}

function setConnectionStatus(state, text) {
  const countEl = document.getElementById('onlineCount');
  const pillEl = countEl ? countEl.closest('.online-pill') : null;
  const dotEl = document.querySelector('.dot-live');
  if (pillEl) pillEl.title = text;
  if (dotEl) {
    if (state === 'connected') {
      dotEl.style.backgroundColor = '#4ade80';
      dotEl.style.boxShadow = '0 0 8px #4ade80';
    } else if (state === 'connecting') {
      dotEl.style.backgroundColor = '#facc15';
      dotEl.style.boxShadow = '0 0 8px #facc15';
    } else {
      dotEl.style.backgroundColor = '#f87171';
      dotEl.style.boxShadow = '0 0 8px #f87171';
    }
  }
}

function getSubscribeTopics() {
  return Array.from(new Set([
    ...activeChannels.keys(),
    ...stateListeners.keys()
  ]));
}

function registerChannel(ch) {
  if (!activeChannels.has(ch._topic)) {
    activeChannels.set(ch._topic, new Set());
    if (mqttConnected && mqttClient) {
      mqttClient.subscribe(ch._topic);
    }
  }
  activeChannels.get(ch._topic).add(ch);
}

function unregisterChannel(ch) {
  const set = activeChannels.get(ch._topic);
  if (!set) return;
  set.delete(ch);
  if (set.size === 0) {
    activeChannels.delete(ch._topic);
    if (mqttConnected && mqttClient) {
      mqttClient.unsubscribe(ch._topic);
    }
  }
}

window.npState = {
  save(key, data) {
    const topic = getStateTopic(key);
    let payload;
    try {
      payload = JSON.stringify({ s: myId, d: data });
    } catch (e) {
      return;
    }
    if (mqttConnected && mqttClient) {
      mqttClient.publish(topic, payload, { qos: 0, retain: true });
    } else {
      pendingStates.set(topic, payload);
    }
  },
  onLoad(key, callback) {
    if (typeof callback !== 'function') return;
    const topic = getStateTopic(key);
    if (!stateListeners.has(topic)) {
      stateListeners.set(topic, new Set());
      if (mqttConnected && mqttClient) {
        mqttClient.subscribe(topic);
      }
    }
    stateListeners.get(topic).add(callback);
  }
};

function clearWatchdog() {
  if (connectWatchdog) {
    clearTimeout(connectWatchdog);
    connectWatchdog = null;
  }
}

function initMqttConnection() {
  if (mqttLoadingStarted) return;
  mqttLoadingStarted = true;

  setConnectionStatus('connecting', '多人同步伺服器連線中...');

  const urls = [
    'https://unpkg.com/mqtt/dist/mqtt.min.js',
    'https://cdn.jsdelivr.net/npm/mqtt/dist/mqtt.min.js'
  ];

  const loadScript = (i) => {
    if (window.mqtt) {
      connectBroker();
      return;
    }
    if (i >= urls.length) {
      setConnectionStatus('error', '多人同步元件載入失敗，請檢查網路或重新整理');
      console.error('[北極村] 無法載入 MQTT 套件');
      return;
    }
    const s = document.createElement('script');
    s.src = urls[i];
    s.onload = connectBroker;
    s.onerror = () => loadScript(i + 1);
    document.head.appendChild(s);
  };

  const switchToNextBroker = () => {
    clearWatchdog();
    if (hasConnectedOnce || brokerIndex >= MQTT_BROKERS.length - 1) return;
    if (mqttClient) {
      try { mqttClient.end(true); } catch (e) {}
      mqttClient = null;
    }
    mqttConnected = false;
    brokerIndex++;
    console.warn('[北極村] 切換至備援同步伺服器：', MQTT_BROKERS[brokerIndex]);
    connectBroker();
  };

  const connectBroker = () => {
    if (mqttClient) return;
    const brokerUrl = MQTT_BROKERS[brokerIndex];
    const client = window.mqtt.connect(brokerUrl, {
      clientId: 'np_' + myId + '_' + Math.random().toString(16).slice(2, 6),
      clean: true,
      connectTimeout: 6000,
      reconnectPeriod: 3000
    });
    mqttClient = client;

    clearWatchdog();
    if (!hasConnectedOnce) {
      connectWatchdog = setTimeout(() => {
        if (client !== mqttClient || hasConnectedOnce) return;
        if (brokerIndex < MQTT_BROKERS.length - 1) {
          switchToNextBroker();
        } else {
          setConnectionStatus('error', '同步伺服器連線逾時，正在持續重試...');
        }
      }, 6500);
    }

    client.on('connect', () => {
      if (client !== mqttClient) return;
      hasConnectedOnce = true;
      clearWatchdog();
      mqttConnected = true;
      setConnectionStatus('connected', `已連線：跨裝置即時同步中（${brokerIndex === 0 ? '主線路' : '備援線路'}）`);
      console.log('[北極村] 已連上跨裝置同步伺服器：', brokerUrl);

      const topics = getSubscribeTopics();
      const afterSubscribe = () => {
        if (client !== mqttClient) return;
        pendingStates.forEach((payload, topic) => {
          client.publish(topic, payload, { qos: 0, retain: true });
        });
        pendingStates.clear();

        while (pendingPublishes.length > 0) {
          const item = pendingPublishes.shift();
          client.publish(item.topic, item.payload, { qos: 0 });
        }
        if (typeof channel !== 'undefined' && channel && !channel._closed) {
          channel.postMessage({ type: 'HB', id: myId });
        }
      };

      if (topics.length > 0) {
        client.subscribe(topics, afterSubscribe);
      } else {
        afterSubscribe();
      }
    });

    client.on('message', (topic, message) => {
      if (client !== mqttClient) return;
      const text = typeof message === 'string' ? message : textDecoder.decode(message);
      if (!text) return;

      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch (e) {
        return;
      }
      if (!parsed || typeof parsed !== 'object' || !('s' in parsed) || !('d' in parsed)) {
        return;
      }

      if (topic.startsWith(STATE_PREFIX)) {
        if (parsed.s === myId) return;
        const listeners = stateListeners.get(topic);
        if (!listeners) return;
        listeners.forEach((fn) => {
          try {
            fn(parsed.d);
          } catch (e) {
            console.error(e);
          }
        });
        return;
      }

      const set = activeChannels.get(topic);
      if (!set || set.size === 0) return;
      set.forEach((ch) => {
        if (ch._closed || ch._instanceId === parsed.s) return;
        ch._dispatchMessage(parsed.d);
      });
    });

    client.on('reconnect', () => {
      if (client !== mqttClient) return;
      setConnectionStatus('connecting', '重新連線中...');
    });

    client.on('offline', () => {
      if (client !== mqttClient) return;
      mqttConnected = false;
      setConnectionStatus('error', '網路中斷，重新連線中...');
    });

    client.on('close', () => {
      if (client !== mqttClient) return;
      mqttConnected = false;
    });

    client.on('error', (err) => {
      if (client !== mqttClient) return;
      console.warn('[北極村] 連線異常：', err);
      if (!hasConnectedOnce && brokerIndex < MQTT_BROKERS.length - 1) {
        switchToNextBroker();
      }
    });
  };

  loadScript(0);
}

class CloudBroadcastChannel {
  constructor(name) {
    this.name = String(name);
    this._topic = getTopic(this.name);
    this._instanceId = myId + '_' + Math.random().toString(36).slice(2);
    this._listeners = new Set();
    this._closed = false;
    this.onmessage = null;
    this.onmessageerror = null;

    registerChannel(this);
    initMqttConnection();
  }

  postMessage(message) {
    if (this._closed) return;
    let payload;
    try {
      payload = JSON.stringify({ s: this._instanceId, d: message });
    } catch (e) {
      console.warn('[北極村] 訊息無法序列化：', e);
      return;
    }

    if (mqttConnected && mqttClient) {
      mqttClient.publish(this._topic, payload, { qos: 0 });
    } else {
      pendingPublishes.push({ topic: this._topic, payload });
      if (pendingPublishes.length > MAX_PENDING) pendingPublishes.shift();
    }
  }

  addEventListener(type, listener) {
    if (type === 'message' && typeof listener === 'function') {
      this._listeners.add(listener);
    }
  }

  removeEventListener(type, listener) {
    if (type === 'message') {
      this._listeners.delete(listener);
    }
  }

  _dispatchMessage(data) {
    const evt = {
      type: 'message',
      data,
      origin: location.origin,
      source: null,
      target: this,
      currentTarget: this
    };
    if (typeof this.onmessage === 'function') {
      try {
        this.onmessage(evt);
      } catch (e) {
        console.error(e);
      }
    }
    this._listeners.forEach((fn) => {
      try {
        fn(evt);
      } catch (e) {
        console.error(e);
      }
    });
  }

  close() {
    if (this._closed) return;
    this._closed = true;
    this._listeners.clear();
    this.onmessage = null;
    unregisterChannel(this);
  }
}

window.BroadcastChannel = CloudBroadcastChannel;

const channel = new BroadcastChannel('north_pole_multi_file');
const peers = new Map([[myId, Date.now()]]);

function updateOnlineCount() {
  const now = Date.now();
  peers.forEach((t, k) => {
    if (k !== myId && now - t > 10000) peers.delete(k);
  });
  const el = document.getElementById('onlineCount');
  if (el) el.textContent = peers.size;
}

setInterval(() => {
  peers.set(myId, Date.now());
  if (mqttConnected) {
    channel.postMessage({ type: 'HB', id: myId });
  }
  updateOnlineCount();
}, 2500);

const sendBye = () => {
  if (mqttConnected && mqttClient) {
    channel.postMessage({ type: 'BYE', id: myId });
  }
};
window.addEventListener('beforeunload', sendBye);
window.addEventListener('pagehide', sendBye);
window.addEventListener('pageshow', () => {
  peers.set(myId, Date.now());
  updateOnlineCount();
  if (mqttConnected && mqttClient) {
    channel.postMessage({ type: 'HB', id: myId });
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    peers.set(myId, Date.now());
    if (mqttConnected && mqttClient) {
      channel.postMessage({ type: 'HB', id: myId });
    }
    updateOnlineCount();
  }
});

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
      if (nameDisplay) nameDisplay.textContent = playerName;
      window.dispatchEvent(new CustomEvent('np-name-change', { detail: playerName }));
    }
  };
}

channel.addEventListener('message', (e) => {
  const d = e.data;
  if (!d || typeof d !== 'object') return;
  if (d.type === 'HB' && typeof d.id === 'string' && d.id && d.id !== myId) {
    if (!peers.has(d.id)) {
      peers.set(d.id, Date.now());
      if (mqttConnected) channel.postMessage({ type: 'HB', id: myId });
    } else {
      peers.set(d.id, Date.now());
    }
    updateOnlineCount();
  } else if (d.type === 'BYE' && typeof d.id === 'string') {
    peers.delete(d.id);
    updateOnlineCount();
  }
});

updateOnlineCount();