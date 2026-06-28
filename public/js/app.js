import API from './api.js';

/* ==========================================
   STATE
   ========================================== */
let books = [];
let chatBook = null;
let chatHistory = [];

/* ==========================================
   HELPERS
   ========================================== */
const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);
const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

function toast(msg, type = 'info', ms = 3000) {
  const c = $('#toast-container');
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  const icons = { success: 'fa-circle-check', error: 'fa-circle-exclamation', info: 'fa-circle-info', warning: 'fa-triangle-exclamation' };
  t.innerHTML = `<i class="fa-solid ${icons[type] || icons.info}"></i> ${msg}`;
  c.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; setTimeout(() => t.remove(), 300); }, ms);
}

/* ==========================================
   TAB SWITCHING
   ========================================== */
$$('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    $$('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    $$('.tab-panel').forEach(p => p.classList.remove('active'));
    $(`#panel-${btn.dataset.tab}`).classList.add('active');
  });
});

/* ==========================================
   SETTINGS DRAWER
   ========================================== */
$('#settings-toggle').onclick = () => { $('#settings-drawer').classList.add('open'); $('#settings-overlay').classList.add('open'); };
$('#drawer-close').onclick = () => { $('#settings-drawer').classList.remove('open'); $('#settings-overlay').classList.remove('open'); };
$('#settings-overlay').onclick = () => { $('#settings-drawer').classList.remove('open'); $('#settings-overlay').classList.remove('open'); };

$('#eye-btn').onclick = () => {
  const inp = $('#api-key-input');
  const isP = inp.type === 'password';
  inp.type = isP ? 'text' : 'password';
  $('#eye-btn').innerHTML = isP ? '<i class="fa-solid fa-eye-slash"></i>' : '<i class="fa-solid fa-eye"></i>';
};

$('#btn-save-key').onclick = () => {
  API.saveApiKey($('#api-key-input').value);
  API.saveModel($('#model-select').value);
  toast('Settings saved!', 'success');
  $('#settings-drawer').classList.remove('open');
  $('#settings-overlay').classList.remove('open');
};

// Load saved settings
$('#api-key-input').value = API.getApiKey();
$('#model-select').value = API.getModel();

/* ==========================================
   UPLOAD & LIBRARY
   ========================================== */
const dropZone = $('#drop-zone');
const fileInput = $('#file-input');

$('#btn-browse').addEventListener('click', e => { e.stopPropagation(); fileInput.click(); });
dropZone.addEventListener('click', () => fileInput.click());
dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('dragover'); });
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
dropZone.addEventListener('drop', e => { e.preventDefault(); dropZone.classList.remove('dragover'); if (e.dataTransfer.files[0]) upload(e.dataTransfer.files[0]); });
fileInput.addEventListener('change', () => { if (fileInput.files[0]) upload(fileInput.files[0]); });

async function upload(file) {
  const ok = file.name.match(/\.(pdf|txt)$/i);
  if (!ok) return toast('Only PDF or TXT files are supported.', 'error');

  const card = $('#progress-card');
  card.classList.remove('hidden');
  $('#progress-name').textContent = `Uploading ${file.name}…`;
  $('#progress-pct').textContent = '0%';
  $('#progress-fill').style.width = '0%';

  try {
    await API.uploadBook(file, pct => {
      $('#progress-pct').textContent = `${pct}%`;
      $('#progress-fill').style.width = `${pct}%`;
      if (pct === 100) $('#progress-name').textContent = 'Extracting text…';
    });
    toast(`"${file.name}" uploaded!`, 'success');
    loadBooks();
  } catch (e) { toast(e.message, 'error'); }
  finally { setTimeout(() => card.classList.add('hidden'), 1500); }
}

async function loadBooks() {
  try {
    const r = await API.getBooks();
    books = r.books || [];
    renderBooks();
    fillSelects();
  } catch (e) { toast(e.message, 'error'); }
}

function renderBooks() {
  const list = $('#book-list');
  if (!books.length) {
    list.innerHTML = `<p style="text-align:center;color:var(--text3);padding:2rem;">No books yet — upload one above!</p>`;
    return;
  }
  list.innerHTML = books.map(b => {
    const mb = (b.size / 1048576).toFixed(1);
    const badge = b.summarized
      ? '<span class="badge badge-ok"><i class="fa-solid fa-check"></i> Guide Ready</span>'
      : '<span class="badge badge-wait"><i class="fa-solid fa-file-lines"></i> Parsed</span>';
    return `
      <div class="book-row">
        <div class="book-row-icon"><i class="fa-solid fa-book"></i></div>
        <div class="book-row-info">
          <div class="book-row-name" title="${esc(b.name)}">${esc(b.name)}</div>
          <div class="book-row-meta">${mb} MB · ${b.pages} pages · ${badge}</div>
        </div>
        <div class="book-row-actions">
          <button onclick="goSummary('${b.id}')"><i class="fa-solid fa-wand-magic-sparkles"></i> Study</button>
          <button onclick="goChat('${b.id}')"><i class="fa-solid fa-robot"></i> Ask</button>
          <button class="del-btn" onclick="delBook('${b.id}','${esc(b.name)}')"><i class="fa-solid fa-trash"></i></button>
        </div>
      </div>`;
  }).join('');
}

function fillSelects() {
  const opts = '<option value="">— select a book —</option>' + books.map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join('');
  $('#summary-book-select').innerHTML = opts;
  $('#chat-book-select').innerHTML = opts;
}

// Expose global actions for inline onclick
window.goSummary = id => {
  $$('.tab-btn').forEach(b => b.classList.remove('active'));
  $$('.tab-btn')[1].classList.add('active');
  $$('.tab-panel').forEach(p => p.classList.remove('active'));
  $('#panel-summary').classList.add('active');
  $('#summary-book-select').value = id;
  loadSummary(id);
};

window.goChat = id => {
  $$('.tab-btn').forEach(b => b.classList.remove('active'));
  $$('.tab-btn')[2].classList.add('active');
  $$('.tab-panel').forEach(p => p.classList.remove('active'));
  $('#panel-chat').classList.add('active');
  $('#chat-book-select').value = id;
  selectChatBook(id);
};

window.delBook = async (id, name) => {
  if (!confirm(`Delete "${name}"?`)) return;
  try { await API.deleteBook(id); toast('Deleted.', 'success'); loadBooks(); } catch (e) { toast(e.message, 'error'); }
};

/* ==========================================
   STUDY GUIDE (SUMMARY)
   ========================================== */
let activeBookForSummary = null;

$('#summary-book-select').addEventListener('change', e => {
  if (e.target.value) loadSummary(e.target.value);
  else resetSummary();
});

$('#btn-generate').addEventListener('click', () => {
  if (activeBookForSummary) generateSummary(activeBookForSummary);
});

function resetSummary() {
  activeBookForSummary = null;
  $('#summary-empty').classList.remove('hidden');
  $('#summary-loading').classList.add('hidden');
  $('#summary-content').classList.add('hidden');
  $('#btn-generate').disabled = true;
}

async function loadSummary(bookId) {
  activeBookForSummary = bookId;
  const book = books.find(b => b.id === bookId);
  if (!book) return;

  if (book.summarized) {
    $('#summary-empty').classList.add('hidden');
    $('#summary-loading').classList.remove('hidden');
    $('#summary-content').classList.add('hidden');
    try {
      const r = await API.getSummary(bookId);
      renderSummary(r.summary);
    } catch { showGenerateState(); }
  } else {
    showGenerateState();
  }
}

function showGenerateState() {
  $('#summary-empty').classList.remove('hidden');
  $('#summary-loading').classList.add('hidden');
  $('#summary-content').classList.add('hidden');
  $('#btn-generate').disabled = false;
  const book = books.find(b => b.id === activeBookForSummary);
  $('#summary-empty').querySelector('h3').textContent = 'No study guide yet';
  $('#summary-empty').querySelector('p').textContent = `"${book?.name || 'Book'}" is ready. Click Generate to create your study guide.`;
}

async function generateSummary(bookId) {
  if (!API.getApiKey()) { toast('Set your API key in Settings first!', 'warning'); return; }

  $('#summary-empty').classList.add('hidden');
  $('#summary-loading').classList.remove('hidden');
  $('#summary-content').classList.add('hidden');

  try {
    const r = await API.generateSummary(bookId);
    renderSummary(r.summary);
    toast('Study guide generated!', 'success');
    loadBooks();
  } catch (e) {
    toast(e.message, 'error');
    showGenerateState();
  }
}

function renderSummary(data) {
  $('#summary-empty').classList.add('hidden');
  $('#summary-loading').classList.add('hidden');
  const container = $('#summary-content');
  container.classList.remove('hidden');
  container.innerHTML = '';

  // 1. Overview
  container.innerHTML += section('fa-circle-info', 'Overview',
    `<p>${marked.parse(data.executiveSummary || 'No overview available.')}</p>`
  );

  // 2. Key Concepts
  const concepts = (data.keyConcepts || []).map(c => `
    <div class="concept-chip">
      <div class="concept-chip-title"><i class="fa-solid fa-lightbulb"></i> ${esc(c.concept)}</div>
      <div class="concept-chip-desc">${esc(c.description)}</div>
      <div class="concept-chip-why"><b>Why it matters:</b> ${esc(c.importance)}</div>
    </div>
  `).join('');
  container.innerHTML += section('fa-brain', `Key Concepts (${data.keyConcepts?.length || 0})`,
    `<div class="concept-grid">${concepts || '<p>None found.</p>'}</div>`
  );

  // 3. Workflows
  const wfs = (data.workflows || []).map(w => `
    <div class="workflow-block">
      <div class="workflow-block-title"><i class="fa-solid fa-arrows-spin"></i> ${esc(w.title)}</div>
      <div class="wf-steps">${(w.steps||[]).map(s=>`<div class="wf-step">${esc(s)}</div>`).join('')}</div>
    </div>
  `).join('');
  container.innerHTML += section('fa-network-wired', 'Workflows', wfs || '<p>None found.</p>');

  // 4. Commands
  const rows = (data.commandCheatSheet || []).map((c, i) => `
    <tr>
      <td><span class="cmd-code" id="cmd-${i}">${esc(c.command)} <button class="copy-btn" onclick="copyCmd(${i})"><i class="fa-regular fa-copy" id="ci-${i}"></i></button></span></td>
      <td>${esc(c.purpose)}</td>
      <td>${esc(c.context)}</td>
    </tr>
  `).join('');
  container.innerHTML += section('fa-terminal', `Command Cheat Sheet (${data.commandCheatSheet?.length || 0})`, `
    <table class="cmd-table"><thead><tr><th>Command</th><th>Purpose</th><th>When to Use</th></tr></thead><tbody>${rows || '<tr><td colspan=3>No commands.</td></tr>'}</tbody></table>
  `);

  // 5. Quiz
  const quizHtml = (data.studyQuestions || []).map((q, qi) => `
    <div class="quiz-block" id="qb-${qi}">
      <div class="quiz-q">${qi+1}. ${esc(q.question)}</div>
      <div class="quiz-opts">
        ${(q.options||[]).map((o, oi) => `<button class="quiz-opt" onclick="answer(${qi},${oi})">${esc(o)}</button>`).join('')}
      </div>
      <div class="quiz-explain" id="qe-${qi}"><b>Explanation:</b> ${esc(q.explanation)}</div>
    </div>
  `).join('');
  container.innerHTML += section('fa-graduation-cap', `Practice Quiz (${data.studyQuestions?.length || 0})`, quizHtml || '<p>No questions.</p>');

  // Attach collapsible toggle
  container.querySelectorAll('.summary-section-head').forEach(head => {
    head.addEventListener('click', () => head.classList.toggle('collapsed'));
  });

  // Global quiz answer handler
  window._quizData = data.studyQuestions || [];
  window.answer = (qi, oi) => {
    const q = window._quizData[qi];
    const block = document.getElementById(`qb-${qi}`);
    const btns = block.querySelectorAll('.quiz-opt');
    btns.forEach(b => b.disabled = true);
    btns[oi].classList.add(oi === q.answerIndex ? 'right' : 'wrong');
    if (oi !== q.answerIndex) btns[q.answerIndex].classList.add('right');
    document.getElementById(`qe-${qi}`).style.display = 'block';
  };

  // Global copy command handler
  window.copyCmd = i => {
    const el = document.getElementById(`cmd-${i}`);
    const text = el?.childNodes[0]?.textContent?.trim();
    if (text) {
      navigator.clipboard.writeText(text);
      const icon = document.getElementById(`ci-${i}`);
      icon.className = 'fa-solid fa-check';
      icon.style.color = 'var(--green)';
      toast('Copied!', 'success', 1500);
      setTimeout(() => { icon.className = 'fa-regular fa-copy'; icon.style.color = ''; }, 1500);
    }
  };
}

function section(icon, title, body) {
  return `
    <div class="summary-section">
      <div class="summary-section-head"><i class="fa-solid ${icon}"></i> ${title} <i class="fa-solid fa-chevron-down chevron"></i></div>
      <div class="summary-section-body">${body}</div>
    </div>`;
}

/* ==========================================
   CHAT (ASK AI)
   ========================================== */
$('#chat-book-select').addEventListener('change', e => {
  if (e.target.value) selectChatBook(e.target.value);
  else resetChat();
});

$('#btn-send').addEventListener('click', sendMsg);
$('#chat-input').addEventListener('keypress', e => { if (e.key === 'Enter') sendMsg(); });
$('#btn-clear-chat').addEventListener('click', () => {
  if (!confirm('Clear chat history?')) return;
  chatHistory = [];
  const w = $('#chat-window');
  w.innerHTML = '';
  addSysMsg(`Chat cleared. Still talking to the selected book.`);
});

function resetChat() {
  chatBook = null;
  chatHistory = [];
  $('#chat-input').disabled = true;
  $('#btn-send').disabled = true;
  $('#btn-clear-chat').disabled = true;
  $('#chat-window').innerHTML = `<div class="chat-welcome" id="chat-welcome">
    <i class="fa-solid fa-robot big-icon"></i><h3>Your AI Book Tutor</h3>
    <p>Select a book above, then ask anything.</p></div>`;
  $('#suggestion-chips').innerHTML = '';
}

function selectChatBook(bookId) {
  const book = books.find(b => b.id === bookId);
  if (!book) return;
  chatBook = book;
  chatHistory = [];

  $('#chat-input').disabled = false;
  $('#btn-send').disabled = false;
  $('#btn-clear-chat').disabled = false;

  const w = $('#chat-window');
  w.innerHTML = '';
  addSysMsg(`Now chatting with <b>${esc(book.name)}</b>. Ask me anything from the book.`);

  // Show suggestion chips
  const chips = [
    'What is the main focus of this book?',
    'List all tools mentioned in the text.',
    'Explain the reconnaissance phase.'
  ];
  $('#suggestion-chips').innerHTML = chips.map(c => `<button class="chip" onclick="useSuggestion('${esc(c)}')">${c}</button>`).join('');
  window.useSuggestion = txt => { $('#chat-input').value = txt; sendMsg(); };
}

function addSysMsg(html) {
  const d = document.createElement('div');
  d.className = 'sys-msg';
  d.innerHTML = html;
  $('#chat-window').appendChild(d);
}

function addMsg(role, text) {
  const d = document.createElement('div');
  d.className = `msg ${role === 'user' ? 'user' : 'bot'}`;
  d.innerHTML = `
    <div class="msg-avatar">${role === 'user' ? 'U' : 'AI'}</div>
    <div class="msg-bubble">${marked.parse(text)}</div>`;
  $('#chat-window').appendChild(d);
  $('#chat-window').scrollTop = $('#chat-window').scrollHeight;
}

async function sendMsg() {
  const text = $('#chat-input').value.trim();
  if (!text || !chatBook) return;
  if (!API.getApiKey()) { toast('Set your API key in Settings first!', 'warning'); return; }

  $('#chat-input').value = '';
  addMsg('user', text);
  $('#chat-input').disabled = true;
  $('#btn-send').disabled = true;

  // Loader
  const loader = document.createElement('div');
  loader.className = 'msg bot';
  loader.id = 'bot-loader';
  loader.innerHTML = `<div class="msg-avatar">AI</div><div class="msg-bubble"><i class="fa-solid fa-circle-notch fa-spin"></i> Reading book…</div>`;
  $('#chat-window').appendChild(loader);
  $('#chat-window').scrollTop = $('#chat-window').scrollHeight;

  try {
    const r = await API.chat(chatBook.id, text, chatHistory);
    loader.remove();
    if (r.success && r.answer) {
      addMsg('bot', r.answer);
      chatHistory.push({ role: 'user', parts: [{ text }] });
      chatHistory.push({ role: 'model', parts: [{ text: r.answer }] });
    }
  } catch (e) {
    loader.remove();
    addMsg('bot', `⚠️ **Error:** ${e.message}`);
    toast(e.message, 'error');
  } finally {
    $('#chat-input').disabled = false;
    $('#btn-send').disabled = false;
    $('#chat-input').focus();
  }
}

/* ==========================================
   BOOT
   ========================================== */
loadBooks();
if (!API.getApiKey()) {
  toast('Set your Gemini API key in Settings (gear icon) to get started.', 'warning', 6000);
}
