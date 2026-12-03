/**
 * AiGrario — Dashboard Titolare
 * Modulo: 04_magazzino.js
 * Settore: 📦 Magazzino (sector-magazzino)
 * Descrizione: Navigazione a 2 grandi badge (Pesate via Telegram / Stoccaggio in Frigorifero)
 *              con pannelli dedicati alimentati in tempo reale dai messaggi Telegram di
 *              magazzinieri, mulettisti e capisquadra (nessun sensore automatizzato).
 */

window._activeMagazzinoSection = 'hub';
window._selectedMagFrigoCell = 'ALL';
window._magazzinoPollTimer = null;

function _getTodayIsoLocalMag() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function _isSameDayLocalMag(isoStr, todayStr) {
  if (!isoStr) return false;
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return false;
  const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return ds === todayStr;
}

function _escapeMagHtml(val) {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function _formatMagKg(kg) {
  const n = Number(kg) || 0;
  if (n <= 0) return '0 kg';
  if (n >= 100) {
    return `${(n / 100).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Q.li (${Math.round(n).toLocaleString('it-IT')} kg)`;
  }
  return `${n.toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kg`;
}

function _getMagazzinoLiveStats() {
  const todayStr = _getTodayIsoLocalMag();
  const lots = (typeof getRealHarvestLots === 'function')
    ? getRealHarvestLots()
    : (Array.isArray(window.lottiRaccolto) ? window.lottiRaccolto : []);
  const feed = (typeof getRealTelegramFeed === 'function')
    ? getRealTelegramFeed()
    : (Array.isArray(window.telegramFeed) ? window.telegramFeed : []);
  const pesate = Array.isArray(window.pesateMagazzino) ? window.pesateMagazzino : [];

  const todayLoads = lots.filter(l => l && _isSameDayLocalMag(l.timestamp, todayStr));
  const todayLoadsKg = todayLoads.reduce((acc, l) => acc + (Number(l.kgStimati || l.totalKg) || 0), 0);

  const allMagMsgs = feed.filter(m => {
    if (!m) return false;
    return String(m.role || '').toLowerCase() === 'magazzino' ||
      String(m.reparto || '').toLowerCase() === 'magazzino' ||
      String(m.channel || '').toLowerCase().includes('magazzino');
  });

  const todayPesate = pesate.filter(p => p && _isSameDayLocalMag(p.timestamp, todayStr));
  const todayPesateKg = todayPesate.reduce((acc, p) => acc + (Number(p.pesoNetto ?? p.pesoLordo) || 0), 0);
  const totalPesateKg = pesate.reduce((acc, p) => acc + (Number(p.pesoNetto ?? p.pesoLordo) || 0), 0);

  return {
    todayLoads,
    todayLoadsKg,
    allMagMsgs,
    pesate,
    todayPesate,
    todayPesateKg,
    totalPesateKg
  };
}

function _renderMagPesateLivePanel() {
  const {
    todayLoads,
    todayLoadsKg,
    allMagMsgs,
    pesate,
    todayPesate,
    todayPesateKg,
    totalPesateKg
  } = _getMagazzinoLiveStats();

  // KPIs
  const kPesateOggi = document.getElementById('kpiMagPesateOggi');
  if (kPesateOggi) kPesateOggi.textContent = String(todayPesate.length);
  const kPesateOggiSub = document.getElementById('kpiMagPesateOggiSub');
  if (kPesateOggiSub) {
    kPesateOggiSub.textContent = todayPesate.length > 0
      ? 'Comunicate oggi via Telegram dai magazzinieri / mulettisti'
      : 'In attesa di messaggi sul Bot Magazzino';
  }

  const kKgOggi = document.getElementById('kpiMagKgOggi');
  if (kKgOggi) {
    kKgOggi.textContent = todayPesateKg >= 100
      ? `${(todayPesateKg / 100).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Q.li`
      : `${todayPesateKg.toLocaleString('it-IT', { maximumFractionDigits: 1 })} kg`;
  }

  const kCarichi = document.getElementById('kpiMagCarichiOggi');
  if (kCarichi) kCarichi.textContent = String(todayLoads.length);
  const kCarichiSub = document.getElementById('kpiMagCarichiOggiSub');
  if (kCarichiSub) {
    kCarichiSub.textContent = todayLoads.length > 0
      ? `~${Math.round(todayLoadsKg).toLocaleString('it-IT')} kg stimati dichiarati in campo`
      : 'Nessun carico dichiarato oggi dai campi';
  }

  const kTotPesate = document.getElementById('kpiMagPesateTotali');
  if (kTotPesate) kTotPesate.textContent = String(pesate.length);
  const kTotPesateSub = document.getElementById('kpiMagPesateTotaliSub');
  if (kTotPesateSub) {
    kTotPesateSub.textContent = pesate.length > 0
      ? `Totale registrato: ${_formatMagKg(totalPesateKg)}`
      : 'Storico comunicazioni Telegram Magazzino';
  }

  // Hub badge summary
  const hubPesateBadge = document.getElementById('magHubBadge_pesate');
  if (hubPesateBadge) {
    if (todayPesate.length > 0) {
      hubPesateBadge.textContent = `⚖️ ${todayPesate.length} pesate oggi (${Math.round(todayPesateKg).toLocaleString('it-IT')} kg) • ${todayLoads.length} carichi campo`;
    } else if (todayLoads.length > 0) {
      hubPesateBadge.textContent = `⚖️ ${todayLoads.length} carichi oggi dai campi • in attesa pesata Telegram`;
    } else {
      hubPesateBadge.textContent = `⚖️ Pesate via Telegram Live`;
    }
  }

  const countPill = document.getElementById('magPesateCountPill');
  if (countPill) {
    countPill.textContent = `${pesate.length} ${pesate.length === 1 ? 'pesata' : 'pesate'}`;
  }

  // 1. Colonna sinistra: Chat Messaggi Telegram Magazzino
  const chatCont = document.getElementById('magTelegramChatContainer');
  if (chatCont) {
    if (allMagMsgs.length === 0) {
      chatCont.innerHTML = `
        <div style="text-align:center; padding:26px 16px; background:rgba(0,0,0,0.22); border:1px dashed rgba(52,211,153,0.28); border-radius:10px; color:#94A3B8; font-size:12.5px; line-height:1.55;">
          <div style="font-size:26px; margin-bottom:6px;">💬</div>
          Nessun messaggio ricevuto sul <strong>Bot Magazzino</strong>.<br>
          Quando un magazziniere o mulettista invia una nota vocale o un messaggio Telegram con la pesata (es. <em>"Pesate 50 cassette fragole Campo 1, peso netto 102 kg in Cella 1"</em>), apparirà qui in tempo reale.
        </div>
      `;
    } else {
      chatCont.innerHTML = `
        <div style="display:flex; flex-direction:column; gap:10px; max-height:460px; overflow-y:auto; padding-right:4px;">
          ${allMagMsgs.slice(0, 25).map(m => {
            const dt = m.timestamp ? new Date(m.timestamp) : null;
            const timeStr = (dt && !isNaN(dt.getTime()))
              ? `${dt.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })} • ${dt.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' })}`
              : '';
            const isVoice = m.type === 'voice';
            const sender = _escapeMagHtml(m.sender || 'Magazziniere');
            const txt = _escapeMagHtml(m.text || m.aiSummary || 'Messaggio magazzino');
            const summary = m.aiSummary && m.aiSummary !== m.text ? _escapeMagHtml(m.aiSummary) : '';
            return `
              <div style="background:rgba(16,185,129,0.08); border:1px solid rgba(52,211,153,0.28); border-radius:11px; padding:10px 12px;">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:5px; flex-wrap:wrap;">
                  <span style="font-size:11.5px; font-weight:800; color:#6EE7B7;">
                    👤 ${sender} ${isVoice ? '• 🎙️ Nota Vocale' : '• 💬 Messaggio'}
                  </span>
                  <span style="font-size:10.5px; color:#94A3B8;">${timeStr}</span>
                </div>
                <div style="font-size:12.5px; color:#F8FAFC; line-height:1.45;">${txt}</div>
                ${summary ? `<div style="font-size:11px; color:#94A3B8; margin-top:5px; padding-top:5px; border-top:1px solid rgba(255,255,255,0.06);">🤖 ${summary}</div>` : ''}
              </div>
            `;
          }).join('')}
        </div>
      `;
    }
  }

  // 2. Colonna destra: Registro Pesate Comunicate via Telegram
  const tblWrap = document.getElementById('magPesateTableWrap');
  if (tblWrap) {
    if (pesate.length === 0) {
      tblWrap.innerHTML = `
        <div style="text-align:center; padding:26px 16px; background:rgba(0,0,0,0.22); border:1px dashed rgba(52,211,153,0.28); border-radius:10px; color:#94A3B8; font-size:12.5px; line-height:1.55;">
          <div style="font-size:26px; margin-bottom:6px;">⚖️</div>
          Nessuna pesata ancora registrata.<br>
          Tutte le pesate inviate via Telegram dai magazzinieri e mulettisti verranno elencate automaticamente in questa tabella.
        </div>
      `;
    } else {
      tblWrap.innerHTML = `
        <div style="overflow-x:auto;">
          <table>
            <thead>
              <tr>
                <th>Ora / Data</th>
                <th>Operatore</th>
                <th>Campo &amp; Prodotto</th>
                <th>Peso Comunicato</th>
                <th>Stoccaggio</th>
              </tr>
            </thead>
            <tbody>
              ${pesate.slice(0, 40).map(p => {
                const dt = p.timestamp ? new Date(p.timestamp) : null;
                const ora = (dt && !isNaN(dt.getTime())) ? dt.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '--:--';
                const data = (dt && !isNaN(dt.getTime())) ? dt.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' }) : '';
                const netto = p.pesoNetto != null ? `${Number(p.pesoNetto).toLocaleString('it-IT', { maximumFractionDigits: 1 })} kg` : '—';
                const lordoSub = p.pesoLordo != null
                  ? `<div style="font-size:10.5px; color:#94A3B8;">Lordo ${p.pesoLordo} kg${p.tara != null ? ` • Tara ${p.tara} kg` : ''}</div>`
                  : '';
                const colliSub = p.unita
                  ? `<div style="font-size:10.5px; color:#94A3B8;">${p.unita} ${_escapeMagHtml(p.contenitore || 'colli')}</div>`
                  : '';
                return `
                  <tr>
                    <td>
                      <div style="font-weight:800; color:#F8FAFC;">${ora}</div>
                      <div style="font-size:10.5px; color:#94A3B8;">${data}</div>
                    </td>
                    <td><strong>${_escapeMagHtml(p.operatore || 'Magazziniere')}</strong></td>
                    <td>
                      <div style="font-weight:750; color:#F8FAFC;">${_escapeMagHtml(p.campo || 'Magazzino')} • ${_escapeMagHtml(p.prodotto || 'Merce')}</div>
                      ${colliSub}
                    </td>
                    <td>
                      <span class="badge b-green">⚖️ ${netto}</span>
                      ${lordoSub}
                    </td>
                    <td><span class="badge b-blue">❄️ ${_escapeMagHtml(p.cellaStoccaggio || 'Da assegnare')}</span></td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;
    }
  }

  // 3. Carichi dichiarati oggi dai campi (riferimento per il magazziniere)
  const carichiCont = document.getElementById('magCarichiCampiOggiContainer');
  if (carichiCont) {
    if (todayLoads.length === 0) {
      carichiCont.innerHTML = `
        <div style="text-align:center; padding:16px 12px; background:rgba(0,0,0,0.2); border-radius:9px; color:#94A3B8; font-size:12.5px;">
          Nessun carico dichiarato oggi dai campi.
        </div>
      `;
    } else {
      carichiCont.innerHTML = `
        <div style="display:flex; flex-direction:column; gap:8px;">
          ${todayLoads.slice().reverse().map(l => {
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
            const capo = _escapeMagHtml(l.operaio || l.caposquadra || 'Caposquadra');
            const hasPesoReale = l.pesoNettoReale != null && Number(l.pesoNettoReale) > 0;
            const badgeHtml = hasPesoReale
              ? `<span class="badge b-green" style="white-space:nowrap;">✅ Pesato: ${Number(l.pesoNettoReale).toLocaleString('it-IT')} kg</span>`
              : `<span class="badge b-amber" style="white-space:nowrap;">⏳ In attesa messaggio pesata</span>`;
            return `
              <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.08); border-radius:10px; padding:10px 12px;">
                <div style="min-width:0; flex:1;">
                  <div style="font-size:12.5px; font-weight:800; color:#F8FAFC;">
                    🚚 ${campo} • ${coltura} <span style="color:#34D399;">(${unita} ${contName}${kgTxt})</span>
                  </div>
                  <div style="font-size:11.5px; color:#94A3B8; margin-top:2px;">
                    Caposquadra: ${capo} • Ore ${timeStr}
                  </div>
                </div>
                ${badgeHtml}
              </div>
            `;
          }).join('')}
        </div>
      `;
    }
  }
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

function _ensureMagazzinoLivePolling() {
  if (window._magazzinoPollTimer) return;
  window._magazzinoPollTimer = setInterval(async () => {
    const sec = document.getElementById('sector-magazzino');
    if (!sec || !sec.classList.contains('active')) return;
    if (typeof fetchLiveTelegramUpdates === 'function') {
      const changed = await fetchLiveTelegramUpdates();
      if (changed) refreshMagazzinoUI();
    }
  }, 4000);
}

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
  if (sub) sub.textContent = 'Scegli una delle due sezioni per gestire le pesate comunicate via Telegram oppure lo stoccaggio nelle celle frigorifere.';

  ['pesate', 'frigo'].forEach(k => {
    const p = document.getElementById('magSub_' + k);
    if (p) p.style.display = 'none';
  });

  refreshMagazzinoUI();
  _ensureMagazzinoLivePolling();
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
    if (title) title.textContent = '⚖️ Magazzino — Pesate via Telegram';
    if (sub) sub.textContent = 'Pesate comunicate tramite messaggio vocale o testuale dai magazzinieri e mulettisti su Telegram.';
  } else {
    if (title) title.textContent = '❄️ Magazzino — Stoccaggio in Frigorifero';
    if (sub) sub.textContent = 'Giacenze live suddivise per cella frigorifera e prodotto, ingombro pedane/bins e priorità freschezza FEFO.';
  }

  refreshMagazzinoUI();
  _ensureMagazzinoLivePolling();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
window.openMagazzinoSection = openMagazzinoSection;

function refreshMagazzinoUI() {
  _renderMagPesateLivePanel();
  _renderMagFrigoFilters();
}
window.refreshMagazzinoUI = refreshMagazzinoUI;
