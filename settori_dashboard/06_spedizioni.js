/**
 * AiGrario — Dashboard Titolare
 * Modulo: 06_spedizioni.js
 * Settore: 🚚 Spedizioni & Logistica (sector-spedizioni)
 * Descrizione: Gestione delle partenze dei mezzi, tracking consegne e stato dei camion.
 */

function renderLiveSpedizioniFromMagazzino() {
  const wrap = document.getElementById('liveSpedizioniFromMagazzino');
  if (!wrap) return;
  const list = Array.isArray(window.spedizioniLive) ? window.spedizioniLive : [];
  if (list.length === 0) {
    wrap.style.display = 'none';
    wrap.innerHTML = '';
    return;
  }
  wrap.style.display = 'grid';
  const esc = (v) => String(v || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const fmtQli = (kg) => `${((Number(kg) || 0) / 100).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Q.li`;

  wrap.innerHTML = list.map((sp, idx) => {
    const st = sp.stato || 'prep';
    const righeTxt = (Array.isArray(sp.righe) ? sp.righe : [])
      .map(r => `${r.colli ? `${r.colli} ${esc(r.imballo || 'colli')} ` : ''}${esc(r.prodotto || '')}`.trim())
      .filter(Boolean)
      .join(' + ') || 'Carico misto';
    const badgeHtml = st === 'done'
      ? '<span class="badge b-green">🟢 Consegnato</span>'
      : (st === 'transit'
        ? '<span class="badge b-blue">🚚 In Consegna</span>'
        : '<span class="badge b-amber">📦 Pronto in Banchina (Magazzino)</span>');
    const actionHtml = st === 'done'
      ? '<div class="done-note" style="font-size:12.5px; color:var(--green); font-weight:700;">✅ Consegnato e firmato • Scaricato da Magazzino</div>'
      : (st === 'transit'
        ? `<button class="action-btn" onclick="completeLiveShipment('${esc(sp.id)}')">✓ Conferma Consegna Firmata</button>`
        : `<button class="action-btn blue" onclick="startLiveShipment('${esc(sp.id)}')">🚚 Segna come Partito</button>`);

    return `
      <div class="truck-card" style="border-color: rgba(52,211,153,0.45);">
        <div class="truck-top">
          <span class="truck-name">📦 Spedizione Lavorata #${idx + 1} — ${esc(sp.cliente || 'Cliente')}</span>
          ${badgeHtml}
        </div>
        <div style="font-size:13px; color:var(--muted);">
          Consegna: <strong>${esc(sp.dataConsegna || 'Oggi')}</strong> • Mezzo: <strong>${sp.pedane || 1}× ${esc(sp.mezzoTrasporto || 'Pedana in EPAL')}</strong>
        </div>
        <div class="truck-load">
          <strong>Carico:</strong> ${righeTxt}<br/>
          <strong>Peso Netto Spedibile:</strong> ${fmtQli(sp.pesoNettoKg)} • <strong>Scarto lavorazione:</strong> ${fmtQli(sp.pesoScartoKg)}
        </div>
        ${actionHtml}
      </div>
    `;
  }).join('');
}
window.renderLiveSpedizioniFromMagazzino = renderLiveSpedizioniFromMagazzino;

function startLiveShipment(spId) {
  const list = Array.isArray(window.spedizioniLive) ? window.spedizioniLive : [];
  const item = list.find(s => s && s.id === spId);
  if (!item) return;
  item.stato = 'transit';
  item.updatedAt = new Date().toISOString();
  applyTrucksUI();
  if (typeof saveHarvests === 'function') saveHarvests();
  if (typeof showToast === 'function') showToast('Spedizione segnata come partita!');
}
window.startLiveShipment = startLiveShipment;

function completeLiveShipment(spId) {
  const list = Array.isArray(window.spedizioniLive) ? window.spedizioniLive : [];
  const item = list.find(s => s && s.id === spId);
  if (!item) return;
  item.stato = 'done';
  item.updatedAt = new Date().toISOString();
  applyTrucksUI();
  if (typeof saveHarvests === 'function') saveHarvests();
  if (typeof showToast === 'function') showToast('Consegna cliente confermata!');
}
window.completeLiveShipment = completeLiveShipment;

function applyTrucksUI() {
  renderLiveSpedizioniFromMagazzino();
  const liveSp = Array.isArray(window.spedizioniLive) ? window.spedizioniLive : [];
  let done = 0, transit = 0, prep = 0;
  Object.values(trucksState).forEach(st => {
    if (st === 'done') done++;
    else if (st === 'transit') transit++;
    else prep++;
  });
  liveSp.forEach(s => {
    const st = (s && s.stato) || 'prep';
    if (st === 'done') done++;
    else if (st === 'transit') transit++;
    else prep++;
  });
  const kDone = document.getElementById('kpi-done');
  if (kDone) kDone.textContent = done;
  const kTransit = document.getElementById('kpi-transit');
  if (kTransit) kTransit.textContent = transit;
  const kPrep = document.getElementById('kpi-prep');
  if (kPrep) kPrep.textContent = prep;

  ['t2', 't3'].forEach(id => {
    const badge = document.getElementById('st-' + id);
    const card = badge ? badge.closest('.truck-card') : null;
    if (!badge || !card) return;
    const st = trucksState[id];
    const existingAction = card.querySelector('button, .done-note');
    if (st === 'done') {
      badge.className = 'badge b-green';
      badge.textContent = '🟢 Consegnato';
      if (existingAction) existingAction.outerHTML = '<div class="done-note" style="font-size:12.5px; color:var(--green); font-weight:700;">✅ Consegnato e firmato • DDT archiviato</div>';
    } else if (st === 'transit') {
      badge.className = 'badge b-blue';
      badge.textContent = '🚚 In Consegna';
      if (existingAction) existingAction.outerHTML = `<button class="action-btn" id="btn-${id}" onclick="completeTruck('${id}')">✓ Conferma Consegna Firmata</button>`;
    } else {
      badge.className = 'badge b-amber';
      badge.textContent = '📦 In Preparazione';
      if (existingAction) existingAction.outerHTML = `<button class="action-btn blue" id="btn-${id}" onclick="startTruck('${id}')">🚚 Segna come Partito</button>`;
    }
  });
}

function completeTruck(id) {
  trucksState[id] = 'done';
  applyTrucksUI();
  saveHarvests();
  showToast('Consegna confermata! Stato salvato nel file JSON.');
}

function startTruck(id) {
  trucksState[id] = 'transit';
  applyTrucksUI();
  saveHarvests();
  showToast('Mezzo partito! Stato salvato nel file JSON.');
}
