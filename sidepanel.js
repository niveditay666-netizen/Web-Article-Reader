// ── State ──────────────────────────────────────────────
let apiKey = '';
let chunks = [];
let currentIndex = 0;
let isLoading = false;
let articleTitle = '';
let resumeIndex = -1; // tracks where we were when a question interrupted reading

// ── TTS ────────────────────────────────────────────────
let ttsEnabled = true;
let voices = [];
let utteranceGeneration = 0;
let currentSentences = [];
let currentSentenceIdx = 0;
let pausedSentenceIdx = 0;

function cancelSpeech() {
  utteranceGeneration++;
  speechSynthesis.cancel();
}

function initTTS() {
  const voiceSelect = document.getElementById('voice-select');
  const speedSelect = document.getElementById('speed-select');
  const muteBtn    = document.getElementById('mute-btn');
  const stopBarBtn = document.getElementById('stop-btn');


  function populateVoices() {
    voices = speechSynthesis.getVoices();
    const englishVoices = voices.filter(v => v.lang.startsWith('en'));
    voiceSelect.innerHTML = '';
    (englishVoices.length ? englishVoices : voices).forEach((v, i) => {
      const opt = document.createElement('option');
      opt.value = i;
      opt.textContent = v.name.replace(/Microsoft |Google /, '');
      voiceSelect.appendChild(opt);
    });
    const preferred = ['Samantha', 'Karen', 'Daniel', 'Moira', 'Fiona', 'Allison'];
    for (const name of preferred) {
      const pool = englishVoices.length ? englishVoices : voices;
      const idx = pool.findIndex(v => v.name.includes(name));
      if (idx >= 0) { voiceSelect.value = idx; break; }
    }
  }

  populateVoices();
  if (speechSynthesis.onvoiceschanged !== undefined) {
    speechSynthesis.onvoiceschanged = populateVoices;
  }

  muteBtn.addEventListener('click', () => {
    ttsEnabled = !ttsEnabled;
    muteBtn.textContent = ttsEnabled ? '🔊' : '🔇';
    muteBtn.classList.toggle('muted', !ttsEnabled);
    if (!ttsEnabled) cancelSpeech();
  });

  stopBarBtn.addEventListener('click', () => { cancelSpeech(); setPaused(false); setStatus('Stopped'); });
}

function speak(text, onEnd) {
  if (!ttsEnabled || !text) return;
  const gen = ++utteranceGeneration;
  speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  const voiceSelect = document.getElementById('voice-select');
  const speedSelect = document.getElementById('speed-select');
  const englishVoices = voices.filter(v => v.lang.startsWith('en'));
  const pool = englishVoices.length ? englishVoices : voices;
  if (pool[voiceSelect.value]) utter.voice = pool[voiceSelect.value];
  utter.rate = parseFloat(speedSelect.value) || 1;
  utter.pitch = 1;
  utter.onend = () => { if (gen === utteranceGeneration && onEnd) onEnd(); };
  speechSynthesis.speak(utter);
}

function splitSentences(text) {
  const parts = text.replace(/([.!?])\s+/g, '$1\n').split('\n');
  return parts.map(s => s.trim()).filter(Boolean);
}

function speakFromSentence(sentences, idx, onDone) {
  if (idx >= sentences.length) { if (onDone) onDone(); return; }
  currentSentenceIdx = idx;
  speak(sentences[idx], () => {
    if (!isPaused) speakFromSentence(sentences, idx + 1, onDone);
  });
}

// ── Pause / Resume ──────────────────────────────────────
let isPaused = false;

function doPause() {
  pausedSentenceIdx = currentSentenceIdx;
  cancelSpeech();
  setPaused(true);
  setStatus('Paused');
}

function doResume() {
  setPaused(false);
  if (currentSentences.length > 0) {
    speakFromSentence(currentSentences, pausedSentenceIdx, () => { if (!isPaused) readNextChunk(); });
  } else {
    readNextChunk();
  }
  setStatus(`${chunks.length - currentIndex} sections remaining`);
}

function setPaused(state) {
  isPaused = state;
  const pauseBtn = document.getElementById('pause-btn');
  if (!pauseBtn) return;
  pauseBtn.classList.remove('btn-primary', 'btn-secondary');
  if (isPaused) {
    pauseBtn.textContent = '▶ Resume';
    pauseBtn.classList.add('btn-primary');
  } else {
    pauseBtn.textContent = '⏸ Pause';
    pauseBtn.classList.add('btn-secondary');
  }
}

// ── DOM refs ────────────────────────────────────────────
const apiScreen     = document.getElementById('api-screen');
const readerScreen  = document.getElementById('reader-screen');
const apiKeyInput   = document.getElementById('api-key-input');
const saveKeyBtn    = document.getElementById('save-key-btn');
const contentArea   = document.getElementById('content-area');
const continueBtn   = document.getElementById('continue-btn');
const pauseBtn      = document.getElementById('pause-btn');
const askBtn        = document.getElementById('ask-btn');
const questionArea  = document.getElementById('question-area');
const questionInput = document.getElementById('question-input');
const cancelAskBtn  = document.getElementById('cancel-ask-btn');
const submitAskBtn  = document.getElementById('submit-ask-btn');
const restartBtn    = document.getElementById('restart-btn');
const statusText    = document.getElementById('status-text');
const progressBar   = document.getElementById('progress-bar');
const articleTitleEl= document.getElementById('article-title');

pauseBtn.addEventListener('click', () => {
  if (isPaused) { doResume(); } else { doPause(); }
});

// ── Init ────────────────────────────────────────────────
chrome.storage.local.get(['apiKey'], (result) => {
  if (result.apiKey) {
    apiKey = result.apiKey;
    showReaderScreen();
    loadArticle();
  } else {
    showApiScreen();
  }
});

// ── API Key ─────────────────────────────────────────────
saveKeyBtn.addEventListener('click', () => {
  const key = apiKeyInput.value.trim();
  if (!key.startsWith('sk-ant-')) {
    alert('Please enter a valid Anthropic API key (starts with sk-ant-)');
    return;
  }
  apiKey = key;
  chrome.storage.local.set({ apiKey }, () => {
    showReaderScreen();
    loadArticle();
  });
});

// ── Load Article ─────────────────────────────────────────
async function loadArticle() {
  setStatus('Extracting article...');
  continueBtn.disabled = true;

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const response = await chrome.tabs.sendMessage(tab.id, { type: 'EXTRACT_CONTENT' });

    if (!response || response.error) {
      setStatus('Could not extract article. Try reloading the page first.');
      return;
    }

    // Skip images entirely
    chunks = (response.chunks || []).filter(c => c.type !== 'image');
    articleTitle = response.title || 'Article';
    articleTitleEl.textContent = articleTitle;

    if (!chunks.length) {
      setStatus('No readable content found on this page.');
      return;
    }

    currentIndex = 0;
    contentArea.innerHTML = '';
    setStatus(`Article loaded — ${chunks.length} sections found`);
    document.getElementById('audio-controls').classList.remove('hidden');
    continueBtn.disabled = false;
    continueBtn.textContent = '▶ Start Reading';
    updateProgress();

  } catch (err) {
    setStatus('Error loading page. Reload the tab then try again.');
    console.error(err);
  }
}

// ── Continue Reading ─────────────────────────────────────
continueBtn.addEventListener('click', async () => {
  if (isLoading) return;
  await readNextChunk();
});

async function readNextChunk() {
  if (currentIndex >= chunks.length) {
    setStatus('🎉 End of article!');
    continueBtn.disabled = true;
    continueBtn.textContent = '✓ Done';
    restartBtn.classList.remove('hidden');
    askBtn.style.display = 'none';
    return;
  }

  const chunk = chunks[currentIndex];
  currentIndex++;
  updateProgress();

  isLoading = true;
  continueBtn.disabled = true;
  continueBtn.textContent = '▶ Continue';

  const card = document.createElement('div');
  card.className = 'chunk-card';

  const labelEl = document.createElement('div');
  labelEl.className = 'chunk-label';
  labelEl.textContent = `Section ${currentIndex} of ${chunks.length}`;
  card.appendChild(labelEl);

  const sourceEl = document.createElement('div');
  sourceEl.className = 'chunk-source';
  if (chunk.type === 'title')   sourceEl.classList.add('title-style');
  if (chunk.type === 'heading') sourceEl.classList.add('heading-style');
  sourceEl.textContent = chunk.text;
  card.appendChild(sourceEl);

  contentArea.appendChild(card);
  card.scrollIntoView({ behavior: 'smooth', block: 'start' });

  pauseBtn.disabled = false;

  if (currentIndex >= chunks.length) {
    currentSentences = splitSentences(chunk.text);
    speakFromSentence(currentSentences, 0);
    setStatus('🎉 End of article!');
    continueBtn.disabled = true;
    continueBtn.textContent = '✓ Done';
    pauseBtn.disabled = true;
    restartBtn.classList.remove('hidden');
    askBtn.style.display = 'none';
  } else {
    setStatus(`${chunks.length - currentIndex} sections remaining`);
    continueBtn.disabled = false;
    continueBtn.textContent = '⏭ Skip';
    currentSentences = splitSentences(chunk.text);
    speakFromSentence(currentSentences, 0, () => { if (!isPaused) readNextChunk(); });
  }

  isLoading = false;
}

// ── Claude API calls ─────────────────────────────────────
async function getNarration(chunk) {
  const typeLabel = chunk.type === 'heading' ? 'heading' : chunk.type === 'title' ? 'article title' : 'paragraph';
  const messages = [{
    role: 'user',
    content: `We are reading an article called "${articleTitle}" together. Here is the next ${typeLabel}:\n\n"${chunk.text}"\n\nNarrate this naturally as if reading it aloud to someone, in 1-3 sentences. Paraphrase conversationally — don't just repeat it word for word. If it's a heading, say "Next section: [topic]". Be warm and clear.`
  }];
  return await callClaude(messages);
}

async function answerQuestion(question) {
  const readSoFar = chunks.slice(0, currentIndex).map(c => c.text).join('\n\n').slice(0, 3000);
  const messages = [{
    role: 'user',
    content: `We are reading an article called "${articleTitle}" together. We have read this far:\n\n---\n${readSoFar}\n---\n\nThe reader has a question: "${question}"\n\nAnswer clearly and helpfully in 2-4 sentences. End with "Ready to continue when you are!"`
  }];
  return await callClaude(messages);
}

async function callClaude(messages) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(
      { type: 'CALL_CLAUDE', apiKey, messages },
      (response) => {
        if (!response) return reject(new Error('No response from background'));
        if (!response.success) return reject(new Error(response.error || 'API error'));
        const text = response.data?.content?.[0]?.text;
        if (!text) return reject(new Error(response.data?.error?.message || 'Empty response'));
        resolve(text);
      }
    );
  });
}

// ── Q&A ──────────────────────────────────────────────────
askBtn.addEventListener('click', () => {
  questionArea.style.display = 'flex';
  askBtn.style.display = 'none';
  continueBtn.style.display = 'none';
  questionInput.focus();
});

cancelAskBtn.addEventListener('click', () => {
  questionArea.style.display = 'none';
  askBtn.style.display = '';
  continueBtn.style.display = '';
  questionInput.value = '';
});

submitAskBtn.addEventListener('click', async () => {
  const question = questionInput.value.trim();
  if (!question || isLoading) return;

  questionArea.style.display = 'none';
  askBtn.style.display = '';
  continueBtn.style.display = '';
  questionInput.value = '';

  // Remember where we were so we can resume
  resumeIndex = currentIndex;

  isLoading = true;
  continueBtn.disabled = true;
  setStatus('Claude is answering...');

  const qcard = document.createElement('div');
  qcard.className = 'question-card';
  qcard.innerHTML = `
    <div class="question-bubble">❓ ${question}</div>
    <div class="answer-bubble"><div class="loading-dots"><span></span><span></span><span></span></div></div>
  `;
  contentArea.appendChild(qcard);
  qcard.scrollIntoView({ behavior: 'smooth', block: 'start' });

  try {
    const answer = await answerQuestion(question);
    qcard.querySelector('.answer-bubble').innerHTML = answer;
    qcard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    speak(answer);
    setStatus('Question answered — say "go back" or click Resume to continue reading');
    // Show resume button
    showResumePrompt();
  } catch (err) {
    qcard.querySelector('.answer-bubble').innerHTML = `<em style="color:#c0392b">Error: ${err.message}</em>`;
    setStatus('Something went wrong.');
  }

  continueBtn.disabled = false;
  isLoading = false;
});

questionInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    submitAskBtn.click();
  }
});

// ── Voice Input ──────────────────────────────────────────
// Speech recognition runs in the content script (the article tab) which has
// reliable microphone access. Results are messaged back to the sidepanel.

function initMic() {
  const micBtn = document.getElementById('mic-btn');
  const micTranscript = document.getElementById('mic-transcript');
  let alwaysOnActive = false;
  let waitingForQuestion = false;

  async function listenOnce() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    chrome.tabs.sendMessage(tab.id, { type: 'LISTEN_ONCE' });
  }

  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === 'SPEECH_WAKE') {
      micBtn.classList.add('awake');
      micBtn.textContent = '🔴';
      micTranscript.textContent = '🔴 Listening...';
      cancelSpeech();
      speak('Yes?');
    }

    if (message.type === 'SPEECH_RESULT') {
      const t = message.transcript.toLowerCase().trim();
      micTranscript.textContent = '"' + t + '"';

      if (waitingForQuestion) {
        waitingForQuestion = false;
        micBtn.classList.remove('awake');
        micBtn.textContent = '👂';
        micTranscript.textContent = 'Say "Hey Claude"...';
        questionInput.value = t;
        if (questionArea.style.display !== 'flex') askBtn.click();
        setTimeout(() => submitAskBtn.click(), 100);
        return;
      }

      handleVoiceCommand(t, listenOnce);
      setTimeout(() => {
        if (alwaysOnActive && !waitingForQuestion) {
          micBtn.classList.remove('awake');
          micBtn.textContent = '👂';
          micTranscript.textContent = 'Say "Hey Claude"...';
        }
      }, 2000);
    }

    if (message.type === 'SPEECH_ERROR') {
      waitingForQuestion = false;
      micTranscript.textContent = message.error || 'Mic error — try again';
      setTimeout(() => { micTranscript.textContent = alwaysOnActive ? 'Say "Hey Claude"...' : ''; }, 3000);
    }
  });

  initMic._setWaitingForQuestion = (v) => { waitingForQuestion = v; };

  micBtn.addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (alwaysOnActive) {
      alwaysOnActive = false;
      micBtn.classList.remove('listening', 'awake');
      micBtn.textContent = '🎤';
      micTranscript.textContent = '';
      setStatus('Voice control off');
      chrome.tabs.sendMessage(tab.id, { type: 'STOP_SPEECH' });
    } else {
      alwaysOnActive = true;
      micBtn.classList.add('listening');
      micBtn.textContent = '👂';
      micTranscript.textContent = 'Starting mic...';
      setStatus('Voice on — say "Hey Claude" to give a command');
      chrome.tabs.sendMessage(tab.id, { type: 'START_SPEECH' }, (resp) => {
        if (chrome.runtime.lastError || !resp?.ok) {
          alwaysOnActive = false;
          micBtn.classList.remove('listening');
          micBtn.textContent = '🎤';
          micTranscript.textContent = '';
          setStatus('Mic unavailable — try reloading the page');
        } else {
          micTranscript.textContent = 'Say "Hey Claude"...';
        }
      });
    }
  });
}

function showResumePrompt() {
  // Remove any existing resume prompt
  const existing = document.getElementById('resume-prompt');
  if (existing) existing.remove();

  if (resumeIndex < 0) return;

  const prompt = document.createElement('div');
  prompt.id = 'resume-prompt';
  prompt.style.cssText = `
    margin: 10px 0;
    padding: 10px 12px;
    background: #1a1410;
    color: #f7f3ed;
    border-radius: 4px;
    font-size: 12px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    animation: fadeUp 0.3s ease both;
  `;
  prompt.innerHTML = `
    <span style="font-style:italic;opacity:0.8">Paused at section ${resumeIndex} of ${chunks.length}</span>
    <button id="resume-btn" style="
      background:#c0392b;color:white;border:none;border-radius:4px;
      padding:5px 12px;cursor:pointer;font-size:12px;font-family:inherit;
      white-space:nowrap;
    ">▶ Resume reading</button>
  `;
  contentArea.appendChild(prompt);
  prompt.scrollIntoView({ behavior: 'smooth', block: 'end' });

  document.getElementById('resume-btn').addEventListener('click', () => {
    resumeReading();
  });
}

function resumeReading() {
  const prompt = document.getElementById('resume-prompt');
  if (prompt) prompt.remove();
  if (!continueBtn.disabled) continueBtn.click();
}

function handleVoiceCommand(transcript, listenOnce) {
  if (transcript.includes('pause')) {
    if (!isPaused) doPause();
    return;
  }

  if (transcript.includes('resume')) {
    if (isPaused) doResume();
    return;
  }

  if (transcript.includes('skip')) {
    if (!continueBtn.disabled) continueBtn.click();
    return;
  }

  if (transcript.includes('question')) {
    if (!isPaused) doPause();
    initMic._setWaitingForQuestion(true);
    speak("What's your question?", () => listenOnce());
    setStatus('Listening for your question...');
    return;
  }

  speak('Say pause, resume, skip, or question.');
}

// ── Restart ───────────────────────────────────────────────
restartBtn.addEventListener('click', () => {
  currentIndex = 0;
  contentArea.innerHTML = '';
  restartBtn.classList.add('hidden');
  askBtn.style.display = '';
  continueBtn.style.display = '';
  continueBtn.disabled = false;
  continueBtn.textContent = '▶ Start Reading';
  setStatus('Restarted');
  updateProgress();
});

// ── Helpers ───────────────────────────────────────────────
function showApiScreen() {
  apiScreen.style.display = 'flex';
  readerScreen.style.display = 'none';
}

function showReaderScreen() {
  apiScreen.style.display = 'none';
  readerScreen.style.display = 'flex';
  setPaused(false);
  initTTS();
  initMic();
}

function setStatus(text) {
  statusText.textContent = text;
}

function updateProgress() {
  const pct = chunks.length ? (currentIndex / chunks.length) * 100 : 0;
  progressBar.style.width = pct + '%';
}
