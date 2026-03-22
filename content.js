// ── Article content extraction ───────────────────────────
function extractArticleContent() {
  const selectors = ['article','[role="main"]','.article-body','.post-content',
    '.entry-content','.article-content','.story-body','main','.content'];
  let container = null;
  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (el) { container = el; break; }
  }
  if (!container) container = document.body;

  const chunks = [];
  const title = document.title || document.querySelector('h1')?.innerText || '';
  if (title) chunks.push({ type: 'title', text: title });

  const walker = document.createTreeWalker(container, NodeFilter.SHOW_ELEMENT, {
    acceptNode(node) {
      const tag = node.tagName?.toLowerCase();
      if (['script','style','nav','footer','header','aside','form','button'].includes(tag))
        return NodeFilter.FILTER_REJECT;
      if (['p','h1','h2','h3','h4','h5','h6','blockquote','li'].includes(tag))
        return NodeFilter.FILTER_ACCEPT;
      return NodeFilter.FILTER_SKIP;
    }
  });

  const seen = new Set();
  let node;
  while ((node = walker.nextNode())) {
    if (seen.has(node)) continue;
    seen.add(node);
    const tag = node.tagName.toLowerCase();
    let text = node.innerText?.trim();
    if (text && text.length > 20) {
      const isHeading = ['h1','h2','h3','h4','h5','h6'].includes(tag);
      if (tag === 'li' && node.closest('ol')) {
        const siblings = Array.from(node.closest('ol').querySelectorAll(':scope > li'));
        const num = siblings.indexOf(node) + 1;
        if (num > 0) text = `${num}. ${text}`;
      }
      chunks.push({ type: isHeading ? 'heading' : 'paragraph', text });
    }
  }

  return { title, chunks, url: window.location.href };
}

// ── Speech recognition ───────────────────────────────────
let recognition = null;
let speechActive = false;
let restartTimer = null;
let watchdogTimer = null;
let awaitingCommandSince = 0;
const WAKE_WORDS = [
  'hey claude', 'ok claude', 'okay claude',
  'hey cloud', 'hey clod', 'hey clawed', 'hey claud',
  'a claude', 'hey claw', 'hey clause'
];
let awaitingCommand = false;
let commandRecognition = null;

function startWatchdog() {
  clearInterval(watchdogTimer);
  watchdogTimer = setInterval(() => {
    if (!speechActive) return;
    if (awaitingCommand && awaitingCommandSince && (Date.now() - awaitingCommandSince) > 12000) {
      awaitingCommand = false;
      awaitingCommandSince = 0;
      try { commandRecognition?.abort(); } catch(e) {}
      clearTimeout(restartTimer);
      startWakeWord();
    }
  }, 5000);
}

function stopWatchdog() {
  clearInterval(watchdogTimer);
  watchdogTimer = null;
}

function startWakeWord() {
  if (!speechActive) return;
  clearTimeout(restartTimer);

  if (recognition) {
    recognition.onstart = null;
    recognition.onresult = null;
    recognition.onend = null;
    recognition.onerror = null;
    try { recognition.abort(); } catch(e) {}
  }

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return;

  const rec = new SR();
  recognition = rec;
  rec.continuous = false;
  rec.interimResults = false;
  rec.lang = 'en-US';
  rec.maxAlternatives = 1;

  rec.onresult = (event) => {
    if (rec !== recognition) return;
    const transcript = event.results[0][0].transcript.toLowerCase().trim();
    if (WAKE_WORDS.some(w => transcript.includes(w)) && !awaitingCommand) {
      awaitingCommand = true;
      awaitingCommandSince = Date.now();
      chrome.runtime.sendMessage({ type: 'SPEECH_WAKE' });
      setTimeout(startCommandListen, 800);
    }
  };

  rec.onend = () => {
    if (rec !== recognition) return;
    if (speechActive && !awaitingCommand) {
      restartTimer = setTimeout(startWakeWord, 150);
    }
  };

  rec.onerror = (e) => {
    if (rec !== recognition) return;
    if (e.error === 'not-allowed') {
      chrome.runtime.sendMessage({ type: 'SPEECH_ERROR', error: 'Mic permission denied' });
      speechActive = false;
      stopWatchdog();
    }
  };

  try {
    rec.start();
  } catch(e) {
    if (speechActive && !awaitingCommand) {
      restartTimer = setTimeout(startWakeWord, 500);
    }
  }
}

function startCommandListen() {
  if (!speechActive) return;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return;

  if (commandRecognition) {
    commandRecognition.onresult = null;
    commandRecognition.onend = null;
    commandRecognition.onerror = null;
    try { commandRecognition.abort(); } catch(e) {}
  }

  const cmd = new SR();
  commandRecognition = cmd;
  cmd.continuous = false;
  cmd.interimResults = false;
  cmd.lang = 'en-US';
  cmd.maxAlternatives = 1;

  cmd.onresult = (event) => {
    const transcript = event.results[0][0].transcript.toLowerCase().trim();
    chrome.runtime.sendMessage({ type: 'SPEECH_RESULT', transcript });
  };

  cmd.onend = () => {
    awaitingCommand = false;
    awaitingCommandSince = 0;
    if (speechActive) restartTimer = setTimeout(startWakeWord, 500);
  };

  cmd.onerror = () => {
    awaitingCommand = false;
    awaitingCommandSince = 0;
    chrome.runtime.sendMessage({ type: 'SPEECH_ERROR', error: "Didn't catch that, try again" });
    if (speechActive) restartTimer = setTimeout(startWakeWord, 500);
  };

  try {
    cmd.start();
  } catch(e) {
    awaitingCommand = false;
    awaitingCommandSince = 0;
    if (speechActive) restartTimer = setTimeout(startWakeWord, 500);
  }
}

// ── Message handler ──────────────────────────────────────
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'EXTRACT_CONTENT') {
    try { sendResponse(extractArticleContent()); }
    catch(e) { sendResponse({ error: e.message }); }
  }

  if (message.type === 'START_SPEECH') {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { sendResponse({ ok: false }); return; }
    speechActive = true;
    awaitingCommand = false;
    startWakeWord();
    startWatchdog();
    sendResponse({ ok: true });
  }

  if (message.type === 'LISTEN_ONCE') {
    clearTimeout(restartTimer);
    awaitingCommand = true;
    awaitingCommandSince = Date.now();
    startCommandListen();
    sendResponse({ ok: true });
  }

  if (message.type === 'STOP_SPEECH') {
    speechActive = false;
    awaitingCommand = false;
    clearTimeout(restartTimer);
    stopWatchdog();
    try { recognition?.abort(); } catch(e) {}
    try { commandRecognition?.abort(); } catch(e) {}
    sendResponse({ ok: true });
  }
});
