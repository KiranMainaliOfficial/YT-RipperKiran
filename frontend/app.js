/* ═══════════════════════════════════════════════════════
   YT-RIPPER — app.js
   Kiran Mainali · BCA Student · Music Producer
═══════════════════════════════════════════════════════ */

/* ─── STATE ─────────────────────────────────────────── */
let mode = 'video';           // 'video' | 'playlist'
let allFormats = [];
let currentFilter = null;
let currentSort = { key: null, dir: 'desc' };
let currentVideoMeta = null;
let bestFormatId = null;
let ws = null;
let playlistVideos = [];
let activeCardUrl = null;

const BASE = '';

/* ─── DOM REFS ──────────────────────────────────────── */
const urlInput = document.getElementById('urlInput');
const fetchBtn = document.getElementById('fetchBtn');
const statusBadge = document.getElementById('statusBadge');
const metaSection = document.getElementById('metaSection');
const tableSection = document.getElementById('tableSection');
const formatBody = document.getElementById('formatBody');
const tableCount = document.getElementById('tableCount');
const emptyState = document.getElementById('emptyState');
const errorState = document.getElementById('errorState');
const errorText = document.getElementById('errorText');
const progressSection = document.getElementById('progressSection');
const progressBar = document.getElementById('progressBar');
const progressPercent = document.getElementById('progressPercent');
const progressSize = document.getElementById('progressSize');
const progressSpeed = document.getElementById('progressSpeed');
const progressEta = document.getElementById('progressEta');
const progressStatus = document.getElementById('progressStatus');
const progressFormatId = document.getElementById('progressFormatId');
const footerFormats = document.getElementById('footerFormats');
const darkToggle = document.getElementById('darkToggle');
const searchInput = document.getElementById('searchInput');
const playlistSection = document.getElementById('playlistSection');
const plGrid = document.getElementById('plGrid');
const inlineFormats = document.getElementById('inlineFormats');
const inlineFmtBody = document.getElementById('inlineFmtBody');
const inlineFmtTitle = document.getElementById('inlineFmtTitle');
const inlineLoading = document.getElementById('inlineLoading');
const inlineFmtTableWrap = document.getElementById('inlineFmtTableWrap');

/* ─── NAVIGATION ────────────────────────────────────── */
function navigate(page) {
  document.querySelectorAll('.main').forEach(m => m.classList.add('hidden'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(`page${page.charAt(0).toUpperCase() + page.slice(1)}`).classList.remove('hidden');
  document.querySelector(`[data-page="${page}"]`).classList.add('active');
}

/* ─── THEME ─────────────────────────────────────────── */
darkToggle.addEventListener('click', () => document.body.classList.toggle('light'));

/* ─── MODE TOGGLE ───────────────────────────────────── */
function setMode(m) {
  mode = m;
  document.getElementById('modeVideo').classList.toggle('active', m === 'video');
  document.getElementById('modePlaylist').classList.toggle('active', m === 'playlist');

  const hint = document.getElementById('modeHint');
  const label = document.getElementById('inputLabel');
  const prefix = document.getElementById('urlPrefix');
  const videoQA = document.getElementById('videoQuickActions');
  const plRange = document.getElementById('playlistRange');

  if (m === 'video') {
    hint.textContent = 'Single video URL — paste and analyze';
    label.textContent = 'VIDEO URL';
    prefix.textContent = '▶';
    urlInput.placeholder = 'https://youtube.com/watch?v=...';
    videoQA.classList.remove('hidden');
    plRange.classList.add('hidden');
  } else {
    hint.textContent = 'Playlist URL — optionally set a video range';
    label.textContent = 'PLAYLIST URL';
    prefix.textContent = '≡';
    urlInput.placeholder = 'https://youtube.com/playlist?list=...';
    videoQA.classList.add('hidden');
    plRange.classList.remove('hidden');
  }
  hideAll();
  emptyState.classList.remove('hidden');
}

/* ─── FETCH ─────────────────────────────────────────── */
fetchBtn.addEventListener('click', () => mode === 'video' ? fetchFormats() : fetchPlaylist());
urlInput.addEventListener('keydown', e => { if (e.key === 'Enter') mode === 'video' ? fetchFormats() : fetchPlaylist(); });

function setBtnLoading(on) {
  fetchBtn.disabled = on;
  fetchBtn.querySelector('.btn-text').classList.toggle('hidden', on);
  fetchBtn.querySelector('.btn-spinner').classList.toggle('hidden', !on);
}

/* ─── VIDEO MODE ────────────────────────────────────── */
async function fetchFormats() {
  const url = urlInput.value.trim();
  if (!url) { showError('Please enter a URL.'); return; }
  setStatus('loading', 'ANALYZING…');
  setBtnLoading(true);
  hideAll();
  try {
    const res = await fetch(`${BASE}/api/formats`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url })
    });
    if (!res.ok) throw new Error((await res.json()).detail || `HTTP ${res.status}`);
    const data = await res.json();
    currentVideoMeta = data;
    allFormats = data.formats || [];
    currentFilter = null;
    bestFormatId = pickBestId(allFormats);
    renderMeta(data);
    renderTable(allFormats);
    setStatus('active', 'READY');
    footerFormats.textContent = `${allFormats.length} FORMATS`;
  } catch (err) {
    showError(err.message);
    setStatus('error', 'ERROR');
  } finally {
    setBtnLoading(false);
  }
}

/* ─── PLAYLIST MODE ─────────────────────────────────── */
async function fetchPlaylist() {
  const url = urlInput.value.trim();
  if (!url) { showError('Please enter a playlist URL.'); return; }
  const start = parseInt(document.getElementById('rangeStart').value) || 1;
  const endVal = document.getElementById('rangeEnd').value.trim();
  const end = endVal ? parseInt(endVal) : null;

  setStatus('loading', 'FETCHING…');
  setBtnLoading(true);
  hideAll();
  try {
    const body = { url, start };
    if (end) body.end = end;
    const res = await fetch(`${BASE}/api/playlist`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error((await res.json()).detail || `HTTP ${res.status}`);
    const data = await res.json();
    playlistVideos = data.videos || [];
    renderPlaylist(data);
    setStatus('active', `${playlistVideos.length} VIDEOS`);
    footerFormats.textContent = `${playlistVideos.length} VIDEOS`;
  } catch (err) {
    showError(err.message);
    setStatus('error', 'ERROR');
  } finally {
    setBtnLoading(false);
  }
}

function renderPlaylist(data) {
  document.getElementById('plTitle').textContent = data.title || 'Playlist';
  document.getElementById('plUploader').textContent = data.uploader ? `👤 ${data.uploader}` : '';
  document.getElementById('plCount').textContent = `📋 ${data.video_count} videos${data.total_count ? ` of ${data.total_count}` : ''}`;
  const plThumb = document.getElementById('plThumb');
  if (data.thumbnail) { plThumb.src = data.thumbnail; plThumb.parentElement.style.display = ''; }
  else plThumb.parentElement.style.display = 'none';

  plGrid.innerHTML = playlistVideos.map((v, i) => {
    const dur = v.duration ? formatDuration(v.duration) : '';
    const thumbHtml = v.thumbnail
      ? `<img class="pl-card-thumb" src="${esc(v.thumbnail)}" alt="" loading="lazy" />`
      : `<div class="pl-card-thumb-placeholder">▶</div>`;
    return `<div class="pl-card" id="plcard-${i}" onclick="toggleInspect(${i})">
      ${thumbHtml}
      <div class="pl-card-body">
        <div class="pl-card-idx">#${v.index + 1}</div>
        <div class="pl-card-title">${esc(v.title)}</div>
        <div class="pl-card-meta">${dur}</div>
        <div class="pl-card-actions">
          <button class="btn-inspect" id="inspect-${i}" onclick="event.stopPropagation();inspectVideo(${i})">🔍 FORMATS</button>
          <button class="btn-quick-dl" onclick="event.stopPropagation();quickDownloadVideo(${i})">↓ DL</button>
        </div>
      </div>
    </div>`;
  }).join('');

  closeInlineFormats();
  playlistSection.classList.remove('hidden');
  emptyState.classList.add('hidden');
}

async function inspectVideo(idx) {
  const video = playlistVideos[idx];
  if (!video) return;

  // Mark active card
  document.querySelectorAll('.pl-card').forEach(c => c.classList.remove('active-card'));
  document.getElementById(`plcard-${idx}`).classList.add('active-card');
  activeCardUrl = video.url;

  // Show inline formats panel
  inlineFormats.classList.remove('hidden');
  inlineFmtTitle.textContent = video.title;
  inlineLoading.classList.remove('hidden');
  inlineFmtTableWrap.classList.add('hidden');
  inlineFmtBody.innerHTML = '';

  // Update inspect button
  const btn = document.getElementById(`inspect-${idx}`);
  if (btn) { btn.classList.add('loading-fmt'); btn.textContent = '⟳ Loading…'; }

  // Scroll to inline panel
  setTimeout(() => inlineFormats.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);

  try {
    const res = await fetch(`${BASE}/api/video-formats`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: video.url })
    });
    if (!res.ok) throw new Error((await res.json()).detail);
    const data = await res.json();
    renderInlineFormats(data.formats, video.url);
  } catch (err) {
    inlineLoading.textContent = `⚠ ${err.message}`;
  } finally {
    if (btn) { btn.classList.remove('loading-fmt'); btn.textContent = '🔍 FORMATS'; }
  }
}

function toggleInspect(idx) {
  // clicking the card itself = inspect shortcut
  inspectVideo(idx);
}

function renderInlineFormats(formats, url) {
  inlineLoading.classList.add('hidden');
  inlineFmtTableWrap.classList.remove('hidden');
  if (!formats.length) {
    inlineFmtBody.innerHTML = '<tr><td colspan="10" style="text-align:center;color:var(--text3);padding:1.5rem;">No formats found</td></tr>';
    return;
  }
  const maxSize = Math.max(...formats.map(f => f.size_mb || 0), 1);
  inlineFmtBody.innerHTML = formats.map(f => buildRow(f, url, maxSize)).join('');
}

function buildRow(f, url, maxSize) {
  const typeLabel = f.type === 'video+audio' ? 'MUXED' : f.type.toUpperCase();
  const typeCls = f.type === 'video+audio' ? 'type-muxed' : f.type === 'audio' ? 'type-audio' : 'type-video';
  const codecHtml = f.codec ? `<span class="codec-tag codec-${(f.codec).replace(/[^a-z0-9]/g, '')}">${esc(f.codec)}</span>` : '<span class="codec-none">—</span>';
  const audioHtml = f.audio_codec ? `<span class="codec-tag codec-${(f.audio_codec).replace(/[^a-z0-9]/g, '')}">${esc(f.audio_codec)}</span>` : '<span class="codec-none">—</span>';
  const fpsHtml = f.fps ? `<span class="${f.fps >= 50 ? 'fps-hi' : ''}">${f.fps}</span>` : '—';
  const sizePct = f.size_mb ? Math.round((f.size_mb / maxSize) * 55) : 0;
  const sizeHtml = f.size_mb
    ? `<div class="size-bar-wrap"><div class="size-bar" style="width:${sizePct}px"></div><span class="size-text">${f.size_mb} MB</span></div>`
    : '<span class="size-text">—</span>';
  const isBest = f.id === bestFormatId;
  const dlClass = isBest ? 'btn-dl best' : 'btn-dl';
  const dlLabel = isBest ? '⚡ BEST' : '↓ DL';
  const safeUrl = url.replace(/'/g, "\\'");
  return `<tr>
    <td><span class="type-badge ${typeCls}">${typeLabel}</span></td>
    <td class="cell-quality">${esc(f.quality)}</td>
    <td class="cell-id">${esc(f.id)}</td>
    <td class="cell-ext">${esc(f.ext || '—')}</td>
    <td class="cell-codec">${codecHtml}</td>
    <td class="cell-audio">${audioHtml}</td>
    <td class="cell-fps">${fpsHtml}</td>
    <td class="cell-bitrate">${f.bitrate ? esc(f.bitrate) : '—'}</td>
    <td class="cell-size">${sizeHtml}</td>
    <td><button class="${dlClass}" onclick="startDownload('${esc(f.id)}','${safeUrl}')">${dlLabel}</button></td>
  </tr>`;
}

function closeInlineFormats() {
  inlineFormats.classList.add('hidden');
  document.querySelectorAll('.pl-card').forEach(c => c.classList.remove('active-card'));
  activeCardUrl = null;
}

function quickDownloadVideo(idx) {
  const video = playlistVideos[idx];
  if (!video) return;
  const quality = document.getElementById('globalQuality').value;
  startDownloadWithFormat(video.url, quality, `video #${idx + 1}`);
  console.log('Downloading:', video.url);
}

async function downloadAll() {

  const selected = playlistVideos;

  if (!selected.length) {
    alert("No videos selected");
    return;
  }

  const quality = document.getElementById('globalQuality')?.value || 'best';
  const dlAllBtn = document.getElementById('dlAllBtn');
  if (dlAllBtn) dlAllBtn.disabled = true;

  for (let i = 0; i < selected.length; i++) {
    const video = selected[i];
    const label = `[${i + 1}/${selected.length}] ${video.title}`;
    try {
      await downloadWithProgress(video.url, quality, label);
    } catch (err) {
      console.error("Error downloading:", video.title, err);
    }
  }

  if (dlAllBtn) dlAllBtn.disabled = false;
  progressStatus.textContent = `✓ All ${selected.length} videos downloaded`;
  setStatus('active', 'DONE');
}

function downloadWithProgress(url, formatId, label) {
  return new Promise((resolve) => {
    progressFormatId.textContent = label;
    progressSection.classList.remove('hidden');
    resetProgress();

    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const wsUrl = `${proto}://${location.host}/api/ws/download`;
    if (ws) { ws.close(); ws = null; }
    ws = new WebSocket(wsUrl);
    ws.onopen = () => ws.send(JSON.stringify({ url, format_id: formatId }));
    ws.onmessage = evt => {
      const msg = JSON.parse(evt.data);
      handleProgressMsg(msg);
      if (msg.type === 'finished') { ws.close(); ws = null; resolve(); }
      if (msg.type === 'error')    { ws.close(); ws = null; resolve(); }
    };
    ws.onerror = () => {
      progressStatus.textContent = 'WS error — falling back to HTTP…';
      downloadViaHttp(url, formatId).then(resolve).catch(resolve);
    };
  });
}

/* ─── RENDER META / TABLE (video mode) ──────────────── */
function renderMeta(data) {
  document.getElementById('metaTitle').textContent = data.title || 'Unknown';
  document.getElementById('metaUploader').textContent = data.uploader ? `👤 ${data.uploader}` : '';
  document.getElementById('metaDuration').textContent = data.duration ? `⏱ ${formatDuration(data.duration)}` : '';
  document.getElementById('metaViews').textContent = data.view_count ? `👁 ${fmtNum(data.view_count)}` : '';
  document.getElementById('metaCount').textContent = `📋 ${data.format_count} formats`;
  const thumb = document.getElementById('metaThumb');
  if (data.thumbnail) { thumb.src = data.thumbnail; thumb.parentElement.style.display = ''; }
  else thumb.parentElement.style.display = 'none';
  metaSection.classList.remove('hidden');
}

function renderTable(formats) {
  if (!formats.length) {
    tableSection.classList.add('hidden');
    emptyState.classList.remove('hidden');
    tableCount.textContent = '';
    return;
  }
  const maxSize = Math.max(...formats.map(f => f.size_mb || 0), 1);
  const url = urlInput.value.trim();
  formatBody.innerHTML = formats.map(f => buildRow(f, url, maxSize)).join('');
  tableCount.textContent = `${formats.length} / ${allFormats.length} FORMATS`;
  tableSection.classList.remove('hidden');
  emptyState.classList.add('hidden');
}

/* ─── SORT ──────────────────────────────────────────── */
function sortBy(key) {
  currentSort.dir = currentSort.key === key ? (currentSort.dir === 'asc' ? 'desc' : 'asc') : 'desc';
  currentSort.key = key;
  document.querySelectorAll('th.sortable').forEach(th => th.classList.remove('sort-asc', 'sort-desc'));
  applyFilters();
}

function getSortedFormats(formats) {
  if (!currentSort.key) return formats;
  return [...formats].sort((a, b) => {
    let av = a[currentSort.key] ?? (currentSort.dir === 'desc' ? -Infinity : Infinity);
    let bv = b[currentSort.key] ?? (currentSort.dir === 'desc' ? -Infinity : Infinity);
    if (typeof av === 'string') { av = av.toLowerCase(); bv = bv.toLowerCase(); }
    if (av < bv) return currentSort.dir === 'asc' ? -1 : 1;
    if (av > bv) return currentSort.dir === 'asc' ? 1 : -1;
    return 0;
  });
}

/* ─── FILTER / SEARCH ───────────────────────────────── */
function filterToggle(type) {
  currentFilter = currentFilter === type ? null : type;
  document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
  if (currentFilter) {
    const map = { video: 1, audio: 2, 'video+audio': 3 };
    const chips = document.querySelectorAll('#videoQuickActions .chip');
    if (chips[map[type]]) chips[map[type]].classList.add('active');
  }
  applyFilters();
}

function clearFilter() {
  currentFilter = null;
  searchInput.value = '';
  document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
  applyFilters();
}

function applyFilters() {
  let filtered = [...allFormats];
  if (currentFilter) filtered = filtered.filter(f => {
    if (currentFilter === 'video') return f.type === 'video';
    if (currentFilter === 'audio') return f.type === 'audio';
    if (currentFilter === 'video+audio') return f.type === 'video+audio';
    return true;
  });
  const q = searchInput.value.trim().toLowerCase();
  if (q) filtered = filtered.filter(f =>
    (f.quality || '').toLowerCase().includes(q) ||
    (f.id || '').toLowerCase().includes(q) ||
    (f.codec || '').toLowerCase().includes(q) ||
    (f.audio_codec || '').toLowerCase().includes(q) ||
    (f.ext || '').toLowerCase().includes(q) ||
    (f.type || '').toLowerCase().includes(q)
  );
  renderTable(getSortedFormats(filtered));
}

/* ─── AUTO-BEST ─────────────────────────────────────── */
function pickBest() {
  if (!bestFormatId) return;
  startDownload(bestFormatId, urlInput.value.trim());
}

function pickBestId(formats) {
  const candidates = formats.filter(f => f.type === 'video' || f.type === 'video+audio');
  return candidates.length ? candidates[0].id : null;
}

/* ─── DOWNLOAD ──────────────────────────────────────── */
function startDownload(formatId, url) {
  startDownloadWithFormat(url || urlInput.value.trim(), formatId, `format ${formatId}`);
}

function startDownloadWithFormat(url, formatId, label) {
  progressFormatId.textContent = label;
  progressSection.classList.remove('hidden');
  resetProgress();

  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const wsUrl = `${proto}://${location.host}/api/ws/download`;
  if (ws) { ws.close(); ws = null; }
  ws = new WebSocket(wsUrl);
  ws.onopen = () => ws.send(JSON.stringify({ url, format_id: formatId }));
  ws.onmessage = evt => handleProgressMsg(JSON.parse(evt.data));
  ws.onerror = () => { progressStatus.textContent = 'WS error — falling back to HTTP…'; downloadViaHttp(url, formatId); };
}

function handleProgressMsg(msg) {
  if (msg.type === 'started') {
    progressStatus.textContent = 'Download started…';
    setStatus('loading', 'DOWNLOADING');
  } else if (msg.type === 'progress') {
    const pct = msg.percent || 0;
    progressBar.style.width = `${pct}%`;
    progressPercent.textContent = `${pct.toFixed(1)}%`;
    progressSize.textContent = msg.total_mb ? `${msg.downloaded_mb} / ${msg.total_mb} MB` : `${msg.downloaded_mb} MB`;
    progressSpeed.textContent = msg.speed_kb ? `${msg.speed_kb} KB/s` : '—';
    progressEta.textContent = msg.eta_sec != null ? `ETA ${msg.eta_sec}s` : '';
    progressStatus.textContent = msg.filename ? shortFilename(msg.filename) : 'Downloading…';
  } else if (msg.type === 'finished') {
    progressBar.style.width = '100%';
    progressPercent.textContent = '100%';
    progressStatus.textContent = '✓ Saved to backend/downloads/';
    setStatus('active', 'DONE');
  } else if (msg.type === 'error') {
    progressStatus.textContent = `⚠ ${msg.message}`;
    setStatus('error', 'ERROR');
  }
}

async function downloadViaHttp(url, formatId) {
  try {
    const res = await fetch(`${BASE}/api/download`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, format_id: formatId })
    });
    if (!res.ok) throw new Error((await res.json()).detail);
    const data = await res.json();
    progressBar.style.width = '100%';
    progressPercent.textContent = '100%';
    progressStatus.textContent = `✓ Saved: ${data.file}`;
    setStatus('active', 'DONE');
  } catch (err) {
    progressStatus.textContent = `⚠ ${err.message}`;
    setStatus('error', 'ERROR');
  }
}

function resetProgress() {
  progressBar.style.width = '0%';
  progressPercent.textContent = '0%';
  progressSize.textContent = '— / —';
  progressSpeed.textContent = '—';
  progressEta.textContent = 'ETA —';
  progressStatus.textContent = 'Connecting…';
}

function closeProgress() {
  progressSection.classList.add('hidden');
  if (ws) { ws.close(); ws = null; }
}

/* ─── STATUS ────────────────────────────────────────── */
function setStatus(type, label) {
  statusBadge.textContent = label;
  statusBadge.className = 'badge';
  if (type) statusBadge.classList.add(type);
}

/* ─── SHOW/HIDE ─────────────────────────────────────── */
function hideAll() {
  metaSection.classList.add('hidden');
  tableSection.classList.add('hidden');
  playlistSection.classList.add('hidden');
  emptyState.classList.add('hidden');
  errorState.classList.add('hidden');
}

function showError(msg) {
  hideAll();
  errorText.textContent = msg;
  errorState.classList.remove('hidden');
}

function hideError() {
  errorState.classList.add('hidden');
  emptyState.classList.remove('hidden');
}

/* ─── HELPERS ───────────────────────────────────────── */
function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function formatDuration(secs) {
  const h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60), s = secs % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

function fmtNum(n) {
  if (n >= 1e9) return (n / 1e9).toFixed(1) + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
  return String(n);
}

function shortFilename(p) { return p.split(/[\\/]/).pop().slice(0, 60); }

/* ─── INIT ──────────────────────────────────────────── */
emptyState.classList.remove('hidden');
