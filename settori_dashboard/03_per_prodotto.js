/**
 * AiGrario — Dashboard Titolare
 * Modulo: 03_per_prodotto.js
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
      <div class="card" style="text-align:center; color:var(--muted); padding:32px;">
        <div style="font-size:28px; margin-bottom:8px;">🗺️</div>
        <div>Nessun campo corrisponde al filtro selezionato.</div>
        <button class="action-btn" onclick="setActiveFieldTab('all')" style="margin-top:12px;">Mostra Tutti i Campi</button>
      </div>
    `;
    return;
  }

  container.innerHTML = filteredFields.map(ff => {
    ensureFieldDimensions(ff);
    ensureFieldHarvestCycles(ff);
    const cycles = ff.harvestCycles || [];
    const safeName = String(ff.name).replace(/"/g, '&quot;');
    const haVal = (ff.sqm / 10000).toFixed(2).replace('.', ',');

    let typeHelper = '';
    let typeBadgeHtml = '';
    if (ff.type === 'Serra / Tunnel') {
      const campate8m = Math.max(1, Math.round(ff.widthM / 8));
      typeHelper = `~${campate8m} campate (8m) × ${ff.lengthM}m`;
      typeBadgeHtml = `<span style="display:inline-flex; align-items:center; gap:5px; padding:3px 9px; border-radius:6px; font-size:11.5px; font-weight:700; background:rgba(52,211,153,0.12); color:#34D399; border:1px solid rgba(52,211,153,0.25);">🏠 Serra / Tunnel</span>`;
    } else if (ff.type === 'Irriguo') {
      typeHelper = `Settore ${ff.widthM}m × ${ff.lengthM}m`;
      typeBadgeHtml = `<span style="display:inline-flex; align-items:center; gap:5px; padding:3px 9px; border-radius:6px; font-size:11.5px; font-weight:700; background:rgba(52,211,153,0.12); color:#34D399; border:1px solid rgba(52,211,153,0.25);">💧 Irriguo</span>`;
    } else if (ff.type === 'Rete / Ombraio') {
      typeHelper = `Ombraio ${ff.widthM}m × ${ff.lengthM}m`;
      typeBadgeHtml = `<span style="display:inline-flex; align-items:center; gap:5px; padding:3px 9px; border-radius:6px; font-size:11.5px; font-weight:700; background:rgba(52,211,153,0.12); color:#34D399; border:1px solid rgba(52,211,153,0.25);">⛺ Rete / Ombraio</span>`;
    } else {
      typeHelper = `Appezz. ${ff.widthM}m × ${ff.lengthM}m`;
      typeBadgeHtml = `<span style="display:inline-flex; align-items:center; gap:5px; padding:3px 9px; border-radius:6px; font-size:11.5px; font-weight:700; background:rgba(52,211,153,0.12); color:#34D399; border:1px solid rgba(52,211,153,0.25);">🌤️ Pieno Campo</span>`;
    }

    // Calcolo totali annui del campo
    let fieldTotKg = 0;
    let fieldTotUnits = 0;
    const cropIcons = [];

    cycles.forEach(cy => {
      const crop = harvests.find(c => c.id === cy.cropId);
      if (crop) {
        if (!cropIcons.includes(crop.icon)) cropIcons.push(crop.icon);
        const calc = computePlantingStats(crop, ff.sqm);
        fieldTotKg += calc.estKg;
        fieldTotUnits += (calc.estHarvestUnits || calc.estUnits);
      }
    });

    // Barra Timeline / Sequenza Colturale Annua (se ci sono 2 o più cicli)
    let timelineHtml = '';
    if (cycles.length > 1) {
      timelineHtml = `
        <div style="background:rgba(6,20,13,0.5); border:1px solid rgba(255,255,255,0.07); border-radius:12px; padding:10px 14px; margin-bottom:14px; display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <span style="font-size:11px; font-weight:800; color:#34D399; text-transform:uppercase; letter-spacing:0.5px; display:flex; align-items:center; gap:5px;">
            <span>🔄</span>
            <span>Successione Annua Raccolti (${cycles.length}):</span>
          </span>
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            ${cycles.map((cy, idx) => {
              const crop = harvests.find(c => c.id === cy.cropId);
              const cName = crop ? `${crop.icon} ${crop.name}` : 'Coltura';
              const pEnd = cy.endDate || addWeeksToDate(cy.startDate, cy.harvestWeeks);
              return `
                <div style="display:inline-flex; align-items:center; gap:6px;">
                  <span style="background:rgba(10,28,19,0.7); border:1px solid rgba(255,255,255,0.08); border-radius:6px; padding:3px 9px; font-size:12px; font-weight:700; color:#FFFFFF; white-space:nowrap;">
                    <strong style="color:#34D399;">${idx + 1}°</strong> ${cName} <span style="font-size:10.5px; color:#94A3B8;">(${formatDateIt(cy.startDate)} ➔ ${formatDateIt(pEnd)})</span>
                  </span>
                  ${idx < cycles.length - 1 ? '<span style="color:#34D399; font-weight:900; font-size:13px;">➔</span>' : ''}
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }

    // Corpo: Lista dei Raccolti Pianificati nel corso dell'anno
    let cyclesBodyHtml = '';
    if (cycles.length === 0) {
      cyclesBodyHtml = `
        <div style="padding:22px; background:rgba(6,20,13,0.5); border:1px dashed rgba(255,255,255,0.1); border-radius:12px; font-size:13px; color:#94A3B8; text-align:center; margin-bottom:14px;">
          <div style="font-size:26px; margin-bottom:6px;">🟢</div>
          <div style="color:#FFFFFF; font-weight:800; font-size:14px; margin-bottom:4px;">${safeName} è attualmente libero per l'intero anno</div>
          <div style="font-size:12px; margin-bottom:14px; max-width:540px; margin-left:auto; margin-right:auto; line-height:1.4; color:#94A3B8;">
            Puoi pianificare molteplici raccolti nel corso dell'anno (es. Fragole in primavera, Pomodoro in estate, Finocchi in autunno).
          </div>
          <button type="button" class="action-btn" onclick="addFieldCycle('${ff.id}')" style="padding:7px 16px; font-weight:700; font-size:13px; display:inline-flex; align-items:center; gap:6px; background:#10B981; border:none; color:#FFFFFF; border-radius:8px; cursor:pointer;">
            <span>➕</span>
            <span>Pianifica 1° Raccolto su ${safeName}</span>
          </button>
        </div>
      `;
    } else {
      cyclesBodyHtml = `
        <div style="margin-bottom:14px;">
          ${cycles.map((cy, idx) => {
            const crop = harvests.find(c => c.id === cy.cropId) || harvests[0];
            const calc = computePlantingStats(crop, ff.sqm);
            const periodEnd = cy.endDate || addWeeksToDate(cy.startDate, cy.harvestWeeks);

            return `
              <div style="background:rgba(6,20,13,0.5); border:1px solid rgba(255,255,255,0.08); border-left:3px solid #10B981; border-radius:12px; padding:16px; margin-bottom:14px;">
                <!-- Testata del Ciclo: Ordinale, Selezione Coltura e Controlli -->
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px; padding-bottom:10px; border-bottom:1px solid rgba(255,255,255,0.06);">
                  <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                    <span style="font-size:11.5px; font-weight:800; text-transform:uppercase; color:#34D399; background:rgba(52,211,153,0.1); border:1px solid rgba(52,211,153,0.25); border-radius:6px; padding:3px 9px; letter-spacing:0.5px;">
                      🌾 ${idx + 1}° Raccolto Annuo
                    </span>
                    <div style="display:flex; align-items:center; gap:6px;">
                      <label style="font-size:11.5px; font-weight:600; color:#94A3B8;">Coltura Destinata:</label>
                      <select onchange="updateFieldCycleCrop('${ff.id}', '${cy.id}', this.value)" style="font-size:13px; font-weight:700; padding:5px 10px; border-radius:8px; background:var(--surface); color:#FFFFFF; border:1px solid rgba(255,255,255,0.15); min-width:200px;">
                        ${harvests.map(h => `<option value="${h.id}" ${h.id === crop.id ? 'selected' : ''}>${h.icon} ${h.name} (${h.harvestWeeks || 8} sett. • ${h.harvestContainer})</option>`).join('')}
                      </select>
                    </div>
                  </div>

                  <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                    <button type="button" class="action-btn" style="padding:5px 12px; font-size:11.5px; font-weight:700; background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.15); color:#FFFFFF; border-radius:6px; cursor:pointer;" onclick="openPlantingModal('${crop.id}')" title="Modifica sesto d'impianto o resa di ${crop.name}">⚙️ Parametri ${crop.name}</button>
                    <button type="button" class="action-btn" style="padding:5px 12px; font-size:11.5px; font-weight:700; background:rgba(239,68,68,0.08); border:1px solid rgba(239,68,68,0.25); color:#F87171; border-radius:6px; cursor:pointer;" onclick="removeFieldCycle('${ff.id}', '${cy.id}')" title="Rimuovi questo raccolto dal campo">🗑️ Rimuovi</button>
                  </div>
                </div>

                <!-- Finestra Temporale di Raccolta del Ciclo -->
                <div style="display:flex; align-items:center; gap:16px; flex-wrap:wrap; background:rgba(10,28,19,0.6); border:1px solid rgba(255,255,255,0.06); border-radius:8px; padding:10px 14px; margin-bottom:12px;">
                  <div style="display:flex; align-items:center; gap:8px;">
                    <span style="font-size:11.5px; color:#94A3B8; font-weight:600;">📅 Inizio Raccolta:</span>
                    <input type="date" value="${cy.startDate || '2027-03-15'}" onchange="updateFieldCycleDate('${ff.id}', '${cy.id}', 'startDate', this.value)" style="font-size:12.5px; font-weight:700; padding:4px 8px; border-radius:6px; background:var(--surface); color:#FFFFFF; border:1px solid rgba(255,255,255,0.15);">
                  </div>
                  <div style="display:flex; align-items:center; gap:6px;">
                    <span style="font-size:11.5px; color:#94A3B8; font-weight:600;">⏱️ Durata:</span>
                    <input type="number" min="1" max="52" value="${cy.harvestWeeks || 8}" onchange="updateFieldCycleDate('${ff.id}', '${cy.id}', 'harvestWeeks', this.value)" style="width:55px; font-size:12.5px; font-weight:800; padding:4px 6px; text-align:center; border-radius:6px; background:var(--surface); color:#FFFFFF; border:1px solid rgba(255,255,255,0.15);">
                    <span style="font-size:11.5px; font-weight:500; color:#94A3B8;">settimane (~${(cy.harvestWeeks || 8) * 7} gg)</span>
                  </div>
                  <div style="display:flex; align-items:center; gap:6px;">
                    <span style="font-size:11.5px; color:#94A3B8; font-weight:600;">🏁 Fine Raccolta Stimata:</span>
                    <span style="font-size:13px; font-weight:800; color:#FFFFFF;">${formatDateIt(periodEnd)}</span>
                  </div>
                </div>

                <!-- 4 Card delle Previsioni Agronomiche del Ciclo sul Campo -->
                <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr)); gap:10px;">
                  <!-- Fabbisogno Piantine / Seme -->
                  <div style="background:rgba(10,28,19,0.6); border:1px solid rgba(255,255,255,0.06); border-radius:8px; padding:10px 12px;">
                    <div style="font-size:10.5px; color:#34D399; font-weight:700; margin-bottom:3px; text-transform:uppercase; letter-spacing:0.5px;">🌱 Fabbisogno Impianto</div>
                    <div style="font-size:14px; color:#FFFFFF; font-weight:800;">${calc.reqText}</div>
                    <div style="font-size:10.5px; color:#94A3B8; margin-top:2px;">${calc.sestoLabel}</div>
                  </div>

                  <!-- Resa Stimata -->
                  <div style="background:rgba(10,28,19,0.6); border:1px solid rgba(255,255,255,0.06); border-radius:8px; padding:10px 12px;">
                    <div style="font-size:10.5px; color:#34D399; font-weight:700; margin-bottom:3px; text-transform:uppercase; letter-spacing:0.5px;">⚖️ Resa Stimata Ciclo</div>
                    <div style="font-size:14px; color:#FFFFFF; font-weight:800;">${(calc.estKg / 100).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} Q.li</div>
                    <div style="font-size:10.5px; color:#94A3B8; margin-top:2px;">${calc.estKg.toLocaleString('it-IT')} kg attesi</div>
                  </div>

                  <!-- Colli di Raccolta Previsti -->
                  <div style="background:rgba(10,28,19,0.6); border:1px solid rgba(255,255,255,0.06); border-radius:8px; padding:10px 12px;">
                    <div style="font-size:10.5px; color:#34D399; font-weight:700; margin-bottom:3px; text-transform:uppercase; letter-spacing:0.5px;">📦 Colli Raccolta / Stoccaggio</div>
                    <div style="font-size:14px; color:#FFFFFF; font-weight:800;">~${calc.estHarvestUnits.toLocaleString('it-IT')} colli</div>
                    <div style="font-size:10.5px; color:#94A3B8; margin-top:2px;">${crop.harvestContainer} da ${crop.harvestContainerWeight} kg</div>
                  </div>

                  <!-- Parametri Agronomici & Densità -->
                  <div style="background:rgba(10,28,19,0.6); border:1px solid rgba(255,255,255,0.06); border-radius:8px; padding:10px 12px;">
                    <div style="font-size:10.5px; color:#34D399; font-weight:700; margin-bottom:3px; text-transform:uppercase; letter-spacing:0.5px;">🌾 Parametri Agronomici</div>
                    <div style="font-size:14px; color:#FFFFFF; font-weight:800;">${crop.planting ? (crop.planting.method === 'seme' ? 'Semina Diretta' : 'Trapianto Piantina') : 'Standard'}</div>
                    <div style="font-size:10.5px; color:#94A3B8; margin-top:2px;">${calc.densityText}</div>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    return `
      <div class="harvest-card" id="fieldCard_${ff.id}" style="border: 1px solid rgba(255, 255, 255, 0.08); border-left: 4px solid #10B981; border-radius: 16px; padding: 22px 24px; background: var(--surface); margin-bottom: 20px;">
        <div class="hc-top" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:14px; padding-bottom:16px; border-bottom:1px solid rgba(255,255,255,0.08); margin-bottom:16px;">
          <div class="hc-title-wrap">
            <div class="hc-title">
              <h3 style="font-size:20px; font-weight:800; color:#FFFFFF; margin:0 0 4px 0;">${safeName}</h3>
              <div class="hc-meta" style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; font-size:12.5px; color:#94A3B8;">
                ${typeBadgeHtml}
                <span>${typeHelper}</span>
                <span>📐 <strong style="color:#FFFFFF;">${ff.sqm.toLocaleString('it-IT')} m²</strong> (${haVal} ha)</span>
              </div>
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <button type="button" class="action-btn" onclick="addFieldCycle('${ff.id}')" style="padding:7px 14px; font-size:12px; font-weight:700; display:inline-flex; align-items:center; gap:6px; cursor:pointer; background:#10B981; border:none; color:#FFFFFF; border-radius:8px;" title="Aggiungi un nuovo raccolto o ciclo colturale nel corso dell'anno su ${safeName}">
              <span>➕</span>
              <span>Aggiungi Raccolto</span>
            </button>
            <button type="button" class="action-btn" onclick="openSectorById('campi')" style="padding:7px 14px; font-size:12px; font-weight:700; display:inline-flex; align-items:center; gap:6px; cursor:pointer; background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.15); color:#FFFFFF; border-radius:8px;" title="Gestisci anagrafica e dimensioni in Campi Azienda">🗺️ Campi Azienda</button>
          </div>
        </div>

        ${timelineHtml}
        ${cyclesBodyHtml}

        <!-- Barra Riepilogo Totale Annuo del Campo -->
        <div style="background:rgba(6,20,13,0.5); border:1px solid rgba(255,255,255,0.07); border-radius:12px; padding:12px 16px; margin-top:14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
          <div style="display:flex; align-items:baseline; gap:8px; flex-wrap:wrap;">
            <span style="font-size:12.5px; color:#94A3B8; font-weight:600;">Totale Produzione Annua Stimata (${cycles.length} ${cycles.length === 1 ? 'raccolto' : 'raccolti'}):</span>
            <strong style="color:#FFFFFF; font-size:16px; font-weight:800;">${(fieldTotKg / 100).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} Q.li</strong>
            <span style="font-size:11.5px; color:#94A3B8;">(${fieldTotKg.toLocaleString('it-IT')} kg attesi • ~${fieldTotUnits.toLocaleString('it-IT')} colli raccolta)</span>
          </div>
          <button type="button" class="action-btn" onclick="addFieldCycle('${ff.id}')" style="font-weight:700; font-size:12px; padding:7px 14px; display:inline-flex; align-items:center; gap:6px; background:#10B981; border:none; color:#FFFFFF; border-radius:8px; cursor:pointer;">
            <span>➕</span>
            <span>Aggiungi Successivo Raccolto al Campo</span>
          </button>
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
