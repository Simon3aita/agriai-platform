/**
 * AiGrario — Dashboard Titolare
 * Modulo: 14_pianificazione_raccolti.js
 * Settore: 🗺️ Pianificazione Raccolti per Campo (sector-raccolti)
 * Descrizione: Pianificazione operativa incentrata sui campi aziendali con rotazione colturale:
 *              - Gestione di molteplici raccolti / cicli nel corso dell'anno per singolo campo
 *              - Fino a 4 o più raccolti anche di prodotti diversi sullo stesso appezzamento
 *              - Calcolo automatico del fabbisogno d'impianto (piantine o seme) basato sul sesto agronomico
 *              - Stima delle rese in campo (quintali, kg e colli di raccolta stoccaggio)
 *              - Finestra temporale di raccolta per ciascun ciclo (inizio + settimane -> fine calcolata)
 */

function getRefDate() {
  const el = document.getElementById('refDateInput');
  return (el && el.value) ? el.value : '2026-11-25';
}

let activeFieldTab = '';

function setActiveFieldTab(tabId) {
  activeFieldTab = tabId;
  renderFieldTabs();
  renderHarvestCards();
}

function renderFieldTabs() {
  const container = document.getElementById('fieldTabsContainer');
  if (!container) return;

  if (!activeFieldTab || !farmFields.some(f => f.id === activeFieldTab)) {
    activeFieldTab = farmFields.length > 0 ? farmFields[0].id : '';
  }

  let html = `<div class="field-tabs-bar" style="width:100%; display:flex; align-items:stretch; gap:6px; padding:5px; margin-bottom:20px; box-sizing:border-box; flex-wrap:wrap;">`;

  farmFields.forEach(ff => {
    ensureFieldDimensions(ff);
    ensureFieldHarvestCycles(ff);
    const isAct = (activeFieldTab === ff.id);
    const typeIcon = ff.type === 'Serra / Tunnel' ? '🏠' : (ff.type === 'Irriguo' ? '💧' : (ff.type === 'Rete / Ombraio' ? '⛺' : '🌤️'));
    const haVal = (ff.sqm / 10000).toFixed(2).replace('.', ',');

    html += `
      <button type="button" class="field-tab-btn ${isAct ? 'active' : ''}" onclick="setActiveFieldTab('${ff.id}')" style="flex:1 1 120px; display:inline-flex; align-items:center; justify-content:center; gap:6px; padding:8px 8px; text-align:center;">
        <span style="font-size:13px; font-weight:800; white-space:nowrap;">${typeIcon} ${ff.name}</span>
        <span style="font-size:10.5px; font-weight:700; padding:2px 6px; border-radius:5px; white-space:nowrap; ${isAct ? 'background:rgba(4,47,46,0.3); color:#042F2E;' : 'background:rgba(255,255,255,0.06); color:#94A3B8;'}">
          ${ff.sqm.toLocaleString('it-IT')} m² (${haVal} ha)
        </span>
      </button>
    `;
  });

  html += `</div>`;
  container.innerHTML = html;
}

function renderFilterPills() {
  renderFieldTabs();
}

function renderHarvestCards() {
  const container = document.getElementById('harvestCardsContainer');
  if (!container) return;

  if (!activeFieldTab || !farmFields.some(f => f.id === activeFieldTab)) {
    activeFieldTab = farmFields.length > 0 ? farmFields[0].id : '';
  }

  const filteredFields = farmFields.filter(ff => {
    ensureFieldDimensions(ff);
    ensureFieldHarvestCycles(ff);
    return ff.id === activeFieldTab;
  });

  if (filteredFields.length === 0) {
    container.innerHTML = `
      <div style="background: linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border: 1.5px solid rgba(52, 211, 153, 0.25); border-radius: 14px; padding: 32px 16px; text-align: center; color: #94A3B8;">
        Nessun campo disponibile.
      </div>
    `;
    return;
  }

  const sortedHarvests = [...harvests].sort((a, b) =>
    String((a && a.name) || '').localeCompare(String((b && b.name) || ''), 'it', { sensitivity: 'base' })
  );

  container.innerHTML = filteredFields.map(ff => {
    ensureFieldDimensions(ff);
    ensureFieldHarvestCycles(ff);
    const cycles = ff.harvestCycles || [];
    const safeName = String(ff.name).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    let typeBadgeHtml = '';
    if (ff.type === 'Serra / Tunnel') {
      typeBadgeHtml = `<span style="display:inline-flex; align-items:center; gap:5px; padding:4px 10px; border-radius:8px; font-size:12px; font-weight:750; background:rgba(96,165,250,0.14); color:#93C5FD; border:1px solid rgba(96,165,250,0.32);">🏠 Serra / Tunnel</span>`;
    } else if (ff.type === 'Irriguo') {
      typeBadgeHtml = `<span style="display:inline-flex; align-items:center; gap:5px; padding:4px 10px; border-radius:8px; font-size:12px; font-weight:750; background:rgba(56,189,248,0.14); color:#7DD3FC; border:1px solid rgba(56,189,248,0.32);">💧 Irriguo</span>`;
    } else if (ff.type === 'Rete / Ombraio') {
      typeBadgeHtml = `<span style="display:inline-flex; align-items:center; gap:5px; padding:4px 10px; border-radius:8px; font-size:12px; font-weight:750; background:rgba(251,191,36,0.14); color:#FCD34D; border:1px solid rgba(251,191,36,0.32);">⛺ Rete / Ombraio</span>`;
    } else {
      typeBadgeHtml = `<span style="display:inline-flex; align-items:center; gap:5px; padding:4px 10px; border-radius:8px; font-size:12px; font-weight:750; background:rgba(52,211,153,0.14); color:#6EE7B7; border:1px solid rgba(52,211,153,0.32);">🌤️ Pieno Campo</span>`;
    }

    return `
      <div id="fieldCard_${ff.id}">
        <!-- Barra Azione Superiore -->
        <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; margin-bottom:14px;">
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
            <span style="font-size:16px; font-weight:850; color:#F8FAFC;">${safeName}</span>
            ${typeBadgeHtml}
            <span style="font-size:13px; font-weight:750; color:#34D399;">${ff.sqm.toLocaleString('it-IT')} m²</span>
          </div>
          <button type="button" onclick="addFieldCycle('${ff.id}')" style="background:linear-gradient(135deg, #10B981, #059669); color:#042F2E; border:none; border-radius:10px; padding:9px 16px; font-size:13px; font-weight:850; cursor:pointer; display:inline-flex; align-items:center; gap:7px; box-shadow:0 4px 14px rgba(16,185,129,0.28);">
            <span>➕</span>
            <span>Aggiungi Raccolto</span>
          </button>
        </div>

        <!-- Tabella Semplificata Pianificazione Raccolti -->
        <div style="background: linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border: 1.5px solid rgba(52, 211, 153, 0.25); border-radius: 14px; overflow-x: auto; box-shadow: 0 8px 24px rgba(0,0,0,0.35);">
          <table style="width: 100%; border-collapse: collapse; min-width: 720px; text-align: left;">
            <thead>
              <tr style="background: rgba(0,0,0,0.35); border-bottom: 1px solid rgba(52,211,153,0.22);">
                <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #94A3B8; padding: 13px 16px; white-space: nowrap;">Coltura Destinata</th>
                <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #94A3B8; padding: 13px 16px; white-space: nowrap;">Data Inizio</th>
                <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #94A3B8; padding: 13px 16px; white-space: nowrap;">Durata</th>
                <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #94A3B8; padding: 13px 16px; white-space: nowrap;">Fine Raccolto</th>
                <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #94A3B8; padding: 13px 16px; white-space: nowrap; text-align: right;">Azioni</th>
              </tr>
            </thead>
            <tbody>
              ${cycles.length === 0 ? `
                <tr>
                  <td colspan="5" style="padding: 30px 16px; text-align: center; color: #94A3B8; font-size: 13.5px;">
                    Nessun raccolto pianificato su <strong style="color:#F8FAFC;">${safeName}</strong>. Clicca su <strong>➕ Aggiungi Raccolto</strong> per iniziare.
                  </td>
                </tr>
              ` : cycles.map((cy, idx) => {
                const crop = harvests.find(c => c.id === cy.cropId) || sortedHarvests[0] || { id: '', icon: '🌱', name: 'Coltura' };
                const weeks = Math.max(1, parseInt(cy.harvestWeeks, 10) || 8);
                const startVal = cy.startDate || '2027-03-15';
                const periodEnd = cy.endDate || addWeeksToDate(startVal, weeks);

                return `
                  <tr
                    style="border-bottom: 1px solid rgba(255,255,255,0.06); transition: background 0.18s ease;"
                    onmouseenter="this.style.background='rgba(52,211,153,0.06)';"
                    onmouseleave="this.style.background='transparent';"
                  >
                    <td style="padding: 12px 16px; white-space: nowrap;">
                      <div style="display: flex; align-items: center; gap: 10px;">
                        <span style="font-size: 11px; font-weight: 800; color: #34D399; background: rgba(52,211,153,0.12); border: 1px solid rgba(52,211,153,0.28); border-radius: 6px; padding: 3px 8px;">${idx + 1}°</span>
                        <select
                          onchange="updateFieldCycleCrop('${ff.id}', '${cy.id}', this.value)"
                          style="font-size: 13.5px; font-weight: 750; padding: 6px 10px; border-radius: 8px; background: rgba(0,0,0,0.35); color: #F8FAFC; border: 1px solid rgba(255,255,255,0.16); min-width: 220px;"
                        >
                          ${sortedHarvests.map(h => `<option value="${h.id}" ${h.id === crop.id ? 'selected' : ''}>${h.icon} ${h.name}</option>`).join('')}
                        </select>
                      </div>
                    </td>
                    <td style="padding: 12px 16px; white-space: nowrap;">
                      <input
                        type="date"
                        value="${startVal}"
                        onchange="updateFieldCycleDate('${ff.id}', '${cy.id}', 'startDate', this.value)"
                        style="font-size: 13px; font-weight: 750; padding: 6px 10px; border-radius: 8px; background: rgba(0,0,0,0.35); color: #F8FAFC; border: 1px solid rgba(255,255,255,0.16);"
                      >
                    </td>
                    <td style="padding: 12px 16px; white-space: nowrap;">
                      <div style="display: inline-flex; align-items: center; gap: 7px;">
                        <input
                          type="number"
                          min="1"
                          max="52"
                          value="${weeks}"
                          onchange="updateFieldCycleDate('${ff.id}', '${cy.id}', 'harvestWeeks', this.value)"
                          style="width: 58px; font-size: 13.5px; font-weight: 850; padding: 6px 8px; text-align: center; border-radius: 8px; background: rgba(0,0,0,0.35); color: #F8FAFC; border: 1px solid rgba(255,255,255,0.16);"
                        >
                        <span style="font-size: 12.5px; color: #94A3B8; font-weight: 600;">settimane (~${weeks * 7} gg)</span>
                      </div>
                    </td>
                    <td style="padding: 12px 16px; white-space: nowrap;">
                      <span style="font-size: 14.5px; font-weight: 850; color: #34D399;">${formatDateIt(periodEnd)}</span>
                    </td>
                    <td style="padding: 12px 16px; text-align: right; white-space: nowrap;">
                      <button
                        type="button"
                        onclick="removeFieldCycle('${ff.id}', '${cy.id}')"
                        style="padding: 6px 10px; font-size: 12px; font-weight: 750; background: rgba(239,68,68,0.10); border: 1px solid rgba(239,68,68,0.28); color: #FB7185; border-radius: 8px; cursor: pointer;"
                        title="Rimuovi questo raccolto dal campo"
                      >🗑️</button>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }).join('');
}

function addFieldCycle(fieldId, targetCropId) {
  const ff = farmFields.find(f => f.id === fieldId);
  if (!ff) return;
  ensureFieldHarvestCycles(ff);

  const selectedCropId = targetCropId || (harvests.length > 0 ? harvests[0].id : 'fragole');
  const crop = harvests.find(c => c.id === selectedCropId);
  const w = crop ? (crop.harvestWeeks || 8) : 8;

  // Suggerisci come data di inizio 2 settimane dopo la fine dell'ultimo ciclo, oppure data di riferimento
  let nextStartDate = '2027-03-15';
  if (ff.harvestCycles.length > 0) {
    const lastCycle = ff.harvestCycles[ff.harvestCycles.length - 1];
    if (lastCycle.endDate) {
      nextStartDate = addWeeksToDate(lastCycle.endDate, 2);
    }
  }

  const newCycle = {
    id: 'cy_' + ff.id + '_' + Date.now(),
    cropId: selectedCropId,
    startDate: nextStartDate,
    harvestWeeks: w,
    endDate: addWeeksToDate(nextStartDate, w),
    notes: ''
  };

  ff.harvestCycles.push(newCycle);
  syncAssignedFieldsWithRegistry();
  markUnsavedChanges();
  saveHarvests();
  renderAll();
  showToast(`Aggiunto nuovo raccolto (${crop ? crop.name : 'Coltura'}) su ${ff.name}!`);
}

function updateFieldCycleCrop(fieldId, cycleId, newCropId) {
  const ff = farmFields.find(f => f.id === fieldId);
  if (!ff) return;
  ensureFieldHarvestCycles(ff);
  const cy = ff.harvestCycles.find(c => c.id === cycleId);
  if (!cy) return;

  const crop = harvests.find(c => c.id === newCropId);
  cy.cropId = newCropId;
  if (crop && crop.harvestWeeks) {
    cy.harvestWeeks = crop.harvestWeeks;
    cy.endDate = addWeeksToDate(cy.startDate, cy.harvestWeeks);
  }

  syncAssignedFieldsWithRegistry();
  markUnsavedChanges();
  saveHarvests();
  renderAll();
  showToast(`Raccolto aggiornato a ${crop ? crop.name : 'Nuova coltura'} su ${ff.name}!`);
}

function updateFieldCycleDate(fieldId, cycleId, prop, val) {
  const ff = farmFields.find(f => f.id === fieldId);
  if (!ff) return;
  ensureFieldHarvestCycles(ff);
  const cy = ff.harvestCycles.find(c => c.id === cycleId);
  if (!cy) return;

  if (prop === 'startDate') {
    cy.startDate = val;
    cy.endDate = addWeeksToDate(val, cy.harvestWeeks || 8);
  } else if (prop === 'harvestWeeks') {
    const w = Math.max(1, parseInt(val) || 1);
    cy.harvestWeeks = w;
    cy.endDate = addWeeksToDate(cy.startDate, w);
  }

  syncAssignedFieldsWithRegistry();
  markUnsavedChanges();
  saveHarvests();
  renderAll();
  showToast(`Periodo di raccolta aggiornato per ${ff.name}.`);
}

function removeFieldCycle(fieldId, cycleId) {
  const ff = farmFields.find(f => f.id === fieldId);
  if (!ff) return;
  ensureFieldHarvestCycles(ff);

  const idx = ff.harvestCycles.findIndex(c => c.id === cycleId);
  if (idx === -1) return;
  const removed = ff.harvestCycles.splice(idx, 1)[0];
  const crop = harvests.find(c => c.id === removed.cropId);

  syncAssignedFieldsWithRegistry();
  markUnsavedChanges();
  saveHarvests();
  renderAll();
  showToast(`Raccolto rimosso da ${ff.name}.`);
}

function freeField(fieldId) {
  const ff = farmFields.find(f => f.id === fieldId);
  if (!ff) return;
  ff.harvestCycles = [];
  syncAssignedFieldsWithRegistry();
  markUnsavedChanges();
  saveHarvests();
  renderAll();
  showToast(`Tutti i raccolti rimossi da ${ff.name} (campo a riposo).`);
}

// Bind funzioni globali su window
window.addFieldCycle = addFieldCycle;
window.updateFieldCycleCrop = updateFieldCycleCrop;
window.updateFieldCycleDate = updateFieldCycleDate;
window.removeFieldCycle = removeFieldCycle;
window.freeField = freeField;
window.setActiveFieldTab = setActiveFieldTab;
window.renderFieldTabs = renderFieldTabs;
window.renderFilterPills = renderFilterPills;
window.renderHarvestCards = renderHarvestCards;
