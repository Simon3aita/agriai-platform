/**
 * AiGrario — Dashboard Titolare
 * Modulo: 06_spedizioni.js
 * Settore: 🚚 Spedizioni & Logistica (sector-spedizioni)
 * Descrizione: Gestione delle partenze dei mezzi, tracking consegne e stato dei camion.
 */

function applyTrucksUI() {
  let done = 0, transit = 0, prep = 0;
  Object.values(trucksState).forEach(st => {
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
