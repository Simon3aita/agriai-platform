/**
 * AiGrario — Dashboard Titolare
 * Modulo: 04_magazzino.js
 * Settore: 📦 Magazzino (sector-magazzino)
 * Descrizione: Navigazione a 2 grandi badge (Pesate & Bilancia / Stoccaggio in Frigorifero)
 *              con pannelli dedicati, dati live dei carichi dai campi e filtri per cella frigo.
 */

window._activeMagazzinoSection = 'hub';
window._selectedMagFrigoCell = 'ALL';

function _getTodayIsoLocalMag() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function _escapeMagHtml(val) {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function _getMagazzinoLiveStats() {
  const todayStr = _getTodayIsoLocalMag();
  const lots = Array.isArray(window.realHarvestLots)
    ? window.realHarvestLots
    : (typeof getRealHarvestLots === 'function' ? getRealHarvestLots() : []);
  const feed = Array.isArray(window.realTelegramFeed)
    ? window.realTelegramFeed
    : (typeof getRealTelegramFeed === 'function' ? getRealTelegramFeed() : []);

  const todayLoads = lots.filter(l => {
    if (!l || !l.timestamp) return false;
    const d = new Date(l.timestamp);
    if (isNaN(d.getTime())) return false;
    const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return ds === todayStr;
  });

  const todayMagMsgs = feed.filter(m => {
    if (!m) return false;
    const isMag = String(m.role || '').toLowerCase() === 'magazzino' ||
      String(m.reparto || '').toLowerCase() === 'magazzino' ||
      String(m.channel || '').toLowerCase().includes('magazzino');
    if (!isMag) return false;
    if (!m.timestamp) return true;
    const d = new Date(m.timestamp);
    if (isNaN(d.getTime())) return true;
    const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return ds === todayStr;
  });

  const todayLoadsKg = todayLoads.reduce((acc, l) => acc + (Number(l.kgStimati || l.totalKg) || 0), 0);
  return { todayLoads, todayMagMsgs, todayLoadsKg };
}

function _renderMagPesateLivePanel() {
  const { todayLoads, todayMagMsgs, todayLoadsKg } = _getMagazzinoLiveStats();

  const kCarichi = document.getElementById('kpiMagCarichiOggi');
  if (kCarichi) kCarichi.textContent = String(todayLoads.length);
  const kCarichiSub = document.getElementById('kpiMagCarichiOggiSub');
  if (kCarichiSub) {
    kCarichiSub.textContent = todayLoads.length > 0
      ? `~${Math.round(todayLoadsKg).toLocaleString('it-IT')} kg stimati dai campi`
      : 'Nessun carico registrato finora oggi';
  }
  const kPesate = document.getElementById('kpiMagPesateOggi');
  if (kPesate) kPesate.textContent = String(todayMagMsgs.length);

  const hubPesateBadge = document.getElementById('magHubBadge_pesate');
  if (hubPesateBadge) {
    hubPesateBadge.textContent = todayLoads.length > 0
      ? `⚖️ ${todayLoads.length} carichi oggi (~${Math.round(todayLoadsKg).toLocaleString('it-IT')} kg) • ${todayMagMsgs.length} pesate`
      : `⚖️ Riscontro Bilancia Live • 1 anomalia`;
  }

  const cont = document.getElementById('magPesateLiveContainer');
  if (!cont) return;

  if (todayLoads.length === 0 && todayMagMsgs.length === 0) {
    cont.innerHTML = `
      <div style="text-align:center; padding:18px 14px; background:rgba(0,0,0,0.22); border:1px dashed rgba(52,211,153,0.28); border-radius:10px; color:#94A3B8; font-size:12.5px;">
        Nessun carico dai campi o pesatura vocale registrata oggi. Appena un caposquadra invia un carico o il magazziniere comunica la pesata su Telegram, apparirà qui in tempo reale.
      </div>
    `;
    return;
  }

  const rowsHtml = [];

  todayMagMsgs.slice(0, 10).forEach(m => {
    const dt = m.timestamp ? new Date(m.timestamp) : null;
    const timeStr = (dt && !isNaN(dt.getTime()))
      ? dt.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
      : '--:--';
    const text = _escapeMagHtml(m.aiSummary || m.text || 'Pesata registrata');
    const sender = _escapeMagHtml(m.sender || 'Magazziniere');
    rowsHtml.push(`
      <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; background:rgba(16,185,129,0.08); border:1px solid rgba(52,211,153,0.32); border-radius:10px; padding:10px 12px;">
        <div style="min-width:0; flex:1;">
          <div style="font-size:12.5px; font-weight:800; color:#F8FAFC;">⚖️ Pesata confermata — ${sender}</div>
          <div style="font-size:12px; color:#CBD5E1; margin-top:2px;">${text}</div>
        </div>
        <span class="badge b-green" style="white-space:nowrap;">✅ ${timeStr}</span>
      </div>
    `);
  });

  todayLoads.slice().reverse().slice(0, 12).forEach(l => {
    const dt = l.timestamp ? new Date(l.timestamp) : null;
    const timeStr = (dt && !isNaN(dt.getTime()))
      ? dt.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
      : '--:--';
    const campo = _escapeMagHtml(l.campo || 'Campo');
    const coltura = _escapeMagHtml(l.coltura || 'Prodotto');
    const unita = Number(l.unita || l.count || 0);
    const contName = _escapeMagHtml(l.contenitore || 'cartoni');
    const kg = Number(l.kgStimati || l.totalKg || 0);
    const kgTxt = kg > 0 ? ` (~${kg.toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kg stimati)` : '';
    const capo = _escapeMagHtml(l.caposquadra || l.operatore || 'Caposquadra');
    rowsHtml.push(`
      <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.08); border-radius:10px; padding:10px 12px;">
        <div style="min-width:0; flex:1;">
          <div style="font-size:12.5px; font-weight:800; color:#F8FAFC;">
            🚚 ${campo} • ${coltura} <span style="color:#34D399;">(${unita} ${contName}${kgTxt})</span>
          </div>
          <div style="font-size:11.5px; color:#94A3B8; margin-top:2px;">
            Caposquadra: ${capo} • Ore ${timeStr}
          </div>
        </div>
        <span class="badge b-amber" style="white-space:nowrap;">⏳ In attesa pesata</span>
      </div>
    `);
  });

  cont.innerHTML = `<div style="display:flex; flex-direction:column; gap:8px;">${rowsHtml.join('')}</div>`;
}

function _renderMagFrigoFilters() {
  const filtersEl = document.getElementById('magFrigoCellFilters');
  const tbody = document.getElementById('magFrigoTableBody');
  if (!filtersEl || !tbody) return;

  const rows = Array.from(tbody.querySelectorAll('tr[data-cella]'));
  const cells = ['ALL'];
  rows.forEach(tr => {
    const c = tr.getAttribute('data-cella');
    if (c && !cells.includes(c)) cells.push(c);
  });

  filtersEl.innerHTML = cells.map(c => {
    const active = window._selectedMagFrigoCell === c;
    const label = c === 'ALL' ? 'Tutte le Celle' : c;
    return `
      <button type="button" onclick="filtraCellaFrigoMagazzino('${_escapeMagHtml(c)}')"
        style="padding:5px 11px; border-radius:8px; font-size:11.5px; font-weight:800; cursor:pointer; transition:all 0.15s ease; ${active
          ? 'background:rgba(16,185,129,0.22); border:1px solid #34D399; color:#6EE7B7;'
          : 'background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.14); color:#94A3B8;'}">
        ${_escapeMagHtml(label)}
      </button>
    `;
  }).join('');

  rows.forEach(tr => {
    const c = tr.getAttribute('data-cella');
    tr.style.display = (window._selectedMagFrigoCell === 'ALL' || c === window._selectedMagFrigoCell) ? '' : 'none';
  });
}

function filtraCellaFrigoMagazzino(cella) {
  window._selectedMagFrigoCell = cella || 'ALL';
  _renderMagFrigoFilters();
}
window.filtraCellaFrigoMagazzino = filtraCellaFrigoMagazzino;

function openMagazzinoHub() {
  window._activeMagazzinoSection = 'hub';
  const hub = document.getElementById('magazzinoHubView');
  const detail = document.getElementById('magazzinoDetailView');
  const backBtn = document.getElementById('magazzinoHeaderBackBtn');
  const title = document.getElementById('magazzinoHeaderTitle');
  const sub = document.getElementById('magazzinoHeaderSubtitle');

  if (hub) hub.style.display = 'block';
  if (detail) detail.style.display = 'none';
  if (backBtn) backBtn.style.display = 'none';
  if (title) title.textContent = '📦 Settore Magazzino';
  if (sub) sub.textContent = 'Scegli una delle due sezioni per gestire le pesature in ingresso dai campi oppure lo stoccaggio nelle celle frigorifere.';

  ['pesate', 'frigo'].forEach(k => {
    const p = document.getElementById('magSub_' + k);
    if (p) p.style.display = 'none';
  });

  refreshMagazzinoUI();
}
window.openMagazzinoHub = openMagazzinoHub;

function openMagazzinoSection(sectionKey) {
  const key = (sectionKey === 'frigo') ? 'frigo' : 'pesate';
  window._activeMagazzinoSection = key;

  const hub = document.getElementById('magazzinoHubView');
  const detail = document.getElementById('magazzinoDetailView');
  const backBtn = document.getElementById('magazzinoHeaderBackBtn');
  const title = document.getElementById('magazzinoHeaderTitle');
  const sub = document.getElementById('magazzinoHeaderSubtitle');

  if (hub) hub.style.display = 'none';
  if (detail) detail.style.display = 'block';
  if (backBtn) backBtn.style.display = 'inline-flex';

  ['pesate', 'frigo'].forEach(k => {
    const p = document.getElementById('magSub_' + k);
    if (p) p.style.display = (k === key) ? 'block' : 'none';
  });

  if (key === 'pesate') {
    if (title) title.textContent = '⚖️ Magazzino — Pesate & Bilancia';
    if (sub) sub.textContent = 'Controllo carichi dai campi, riscontro peso reale in bilancia (1. Conta ➔ 2. Pesa) e verifica scostamenti.';
  } else {
    if (title) title.textContent = '❄️ Magazzino — Stoccaggio in Frigorifero';
    if (sub) sub.textContent = 'Giacenze live suddivise per cella frigorifera e prodotto, ingombro pedane/bins e priorità freschezza FEFO.';
  }

  refreshMagazzinoUI();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
window.openMagazzinoSection = openMagazzinoSection;

function refreshMagazzinoUI() {
  _renderMagPesateLivePanel();
  _renderMagFrigoFilters();
}
window.refreshMagazzinoUI = refreshMagazzinoUI;
