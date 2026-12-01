/**
 * AiGrario — Dashboard Titolare
 * Modulo: 02_schede_parametri_raccolta.js
 * Settore: 🌾 Schede Parametri Raccolta (sector-piantumazione)
 * Descrizione: Gestione dettagliata delle schede per ciascun prodotto agricolo:
 *              - Calcolo periodo di raccolta (data inizio + settimane -> data fine calcolata)
 *              - Calcolo fabbisogno piantine/seme, densità d'impianto e rese stimate
 *              - Parametri di raccolta (contenitore di campo) e confezionamento di vendita
 *              - Filtro schede e visualizzazione responsive con colonna selettore rapido
 */

// ========================================================
// CALCOLO E AGGIORNAMENTO DEL PERIODO DI RACCOLTA
// ========================================================
function computeCropHarvestPeriod(c) {
  const p = getPlantingObj(c);
  const start = c.startDate || (p && p.plantDate) || '2026-09-15';
  let weeks = Number(c.harvestWeeks || (p && p.harvestWeeks));
  if (!weeks || weeks < 1) {
    if (c.startDate && c.endDate) {
      const s = new Date(c.startDate + 'T00:00:00');
      const e = new Date(c.endDate + 'T00:00:00');
      const diffDays = Math.round((e - s) / 86400000);
      weeks = Math.max(1, Math.round(diffDays / 7));
    } else {
      weeks = 8;
    }
  }
  const end = addWeeksToDate(start, weeks);
  return {
    startDate: start,
    weeks: weeks,
    endDate: end,
    days: weeks * 7,
    label: `Dal ${formatDateIt(start)} al ${formatDateIt(end)} (${weeks} sett. • ${weeks * 7} gg)`
  };
}

function updateCropHarvestWeeks(cropId, val) {
  const crop = harvests.find(c => c.id === cropId);
  if (!crop) return;
  const weeks = Math.max(1, parseInt(val, 10) || 1);
  crop.harvestWeeks = weeks;
  const p = getPlantingObj(crop);
  if (p) p.harvestWeeks = weeks;
  if (crop.startDate) {
    crop.endDate = addWeeksToDate(crop.startDate, weeks);
  }

  markUnsavedChanges();
  updatePlantingCardStats(cropId);
}

function updateCropHarvestPeriod(cropId, field, val) {
  if (field === 'weeks') {
    updateCropHarvestWeeks(cropId, val);
    return;
  }
  const crop = harvests.find(c => c.id === cropId);
  if (!crop) return;
  const p = getPlantingObj(crop);

  let start = crop.startDate || (p && p.plantDate) || '2026-09-15';
  let weeks = Number(crop.harvestWeeks || (p && p.harvestWeeks) || 8);

  if (field === 'startDate') {
    start = val;
  }

  const end = addWeeksToDate(start, weeks);
  crop.startDate = start;
  crop.endDate = end;
  crop.harvestWeeks = weeks;
  if (p) {
    p.plantDate = start;
    p.harvestWeeks = weeks;
  }

  markUnsavedChanges();
  updatePlantingCardStats(cropId);
}

// ========================================================
// REGOLE AGRONOMICHE, FABBISOGNO E DENSITÀ
// ========================================================
function isTransplantOnly(c) {
  if (!c) return false;
  const id = c.id || '';
  const nm = String(c.name || '').toLowerCase();
  return ['fragole', 'fragole_industria', 'datterino', 'pomodoro_normale', 'pomodoro_industria', 'finocchi', 'melanzane', 'zucchine', 'peperoni'].includes(id)
    || nm.includes('fragol')
    || nm.includes('pomodor')
    || nm.includes('datterin')
    || nm.includes('finocch')
    || nm.includes('melanzan')
    || nm.includes('zucchin')
    || nm.includes('peperon');
}

function isBauleOnly(c) {
  if (!c) return false;
  const id = c.id || '';
  const nm = String(c.name || '').toLowerCase();
  return ['fragole', 'fragole_industria', 'datterino', 'pomodoro_normale', 'pomodoro_industria', 'finocchi', 'melanzane', 'zucchine', 'peperoni'].includes(id)
    || nm.includes('fragol')
    || nm.includes('pomodor')
    || nm.includes('datterin')
    || nm.includes('finocch')
    || nm.includes('melanzan')
    || nm.includes('zucchin')
    || nm.includes('peperon');
}

function isSeedOnly(c) {
  if (!c) return false;
  const id = c.id || '';
  const nm = String(c.name || '').toLowerCase();
  return ['fagiolini', 'piselli'].includes(id)
    || nm.includes('fagiolin')
    || nm.includes('pisell');
}

function getPlantingObj(c) {
  if (!c.planting) {
    c.planting = { method: 'piantina', bedType: 'fila', rowCm: 120, plantCm: 40, rowsPerBed: 1, seedKg1000: 1.5, yieldVal: 2.0, plantDate: '2026-09-01' };
  }
  if (isTransplantOnly(c)) {
    c.planting.method = 'piantina';
  } else if (isSeedOnly(c)) {
    c.planting.method = 'seme';
  }
  if (isBauleOnly(c)) {
    c.planting.bedType = 'baule';
  }
  return c.planting;
}

function computePlantingStats(c, sqm) {
  ensureCropPackagingParams(c);
  const p = getPlantingObj(c);
  const area = Math.max(0, Number(sqm) || 0);
  const raccWeight = Math.max(0.1, Number(c.harvestContainerWeight || c.unitWeight) || 5);
  const vendWeight = Math.max(0.1, Number(c.saleContainerWeight || c.unitWeight) || 5);
  const confWeight = Math.max(0.01, Number(c.salePackageWeight) || 0.5);

  if (p.method === 'seme') {
    const seedKg1000 = Math.max(0.05, Number(p.seedKg1000) || 1.5);
    const yieldSqm = Math.max(0.05, Number(p.yieldVal) || 1.2);
    const totalSeedKg = (area / 1000) * seedKg1000;
    const seedPerHa = seedKg1000 * 10;
    const estKg = Math.round(area * yieldSqm);
    return {
      isSeed: true,
      sestoLabel: `SEME • ${seedKg1000.toString().replace('.', ',')} kg / 1.000 m² (${seedPerHa.toFixed(1).replace('.', ',')} kg/ha)`,
      reqText: `${totalSeedKg.toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} kg seme`,
      densityText: `${seedPerHa.toFixed(1).replace('.', ',')} kg seme/ha`,
      totalPlants: 0,
      totalSeedKg,
      estKg,
      estUnits: Math.ceil(estKg / raccWeight),
      estHarvestUnits: Math.ceil(estKg / raccWeight),
      estSaleUnits: Math.ceil(estKg / vendWeight),
      estRetailPackages: Math.ceil(estKg / confWeight),
      estRevenue: Math.round(estKg * c.priceKg)
    };
  } else {
    const rowCm = Math.max(10, Number(p.rowCm) || 120);
    const plantCm = Math.max(5, Number(p.plantCm) || 30);
    const rowsPerBed = Math.max(1, parseInt(p.rowsPerBed) || 1);
    const yieldPlant = Math.max(0.05, Number(p.yieldVal) || 1.5);
    const baseM2 = (rowCm / 100) * (plantCm / 100);
    const plantsPerM2 = baseM2 > 0 ? (rowsPerBed / baseM2) : 0;
    const totalPlants = Math.round(area * plantsPerM2);
    const plantsPerHa = Math.round(10000 * plantsPerM2);
    const estKg = Math.round(totalPlants * yieldPlant);
    const prefix = p.bedType === 'baule' ? `Baule ${rowCm} cm` : `Interfila ${rowCm} cm`;
    const fileTxt = `${rowsPerBed} ${rowsPerBed === 1 ? 'fila' : 'file'}`;
    return {
      isSeed: false,
      sestoLabel: `${prefix} × ${plantCm} cm (${fileTxt})`,
      reqText: `${totalPlants.toLocaleString('it-IT')} piantine`,
      densityText: `${plantsPerM2.toFixed(2).replace('.', ',')} p/m² (${plantsPerHa.toLocaleString('it-IT')} p/ha)`,
      totalPlants,
      totalSeedKg: 0,
      estKg,
      estUnits: Math.ceil(estKg / raccWeight),
      estHarvestUnits: Math.ceil(estKg / raccWeight),
      estSaleUnits: Math.ceil(estKg / vendWeight),
      estRetailPackages: Math.ceil(estKg / confWeight),
      estRevenue: Math.round(estKg * c.priceKg)
    };
  }
}

function setPlantingFilter(filter) {
  activePlantingFilter = filter;
  renderPlantingSection();
}

function jumpToPlantingCard(cropId) {
  activePlantingFilter = 'prod:' + cropId;
  openSectorById('piantumazione');
  renderPlantingSection();
}

// ========================================================
// MODALE POP-UP: MODIFICA TUTTI I PARAMETRI DEL PRODOTTO
// ========================================================
function openPlantingModal(cropId) {
  const crop = harvests.find(c => c.id === cropId);
  if (!crop) return;
  const p = getPlantingObj(crop);
  const isSeed = (p.method === 'seme');

  const idIn = document.getElementById('modalCropId');
  if (idIn) idIn.value = crop.id;
  const titleEl = document.getElementById('cropPlantingModalTitle');
  if (titleEl) titleEl.innerHTML = `${crop.icon} Imposta Parametri: <strong>${crop.name}</strong>`;

  const bodyEl = document.getElementById('cropPlantingModalBody');
  if (!bodyEl) return;

  const currentWeeks = crop.harvestWeeks || (p && p.harvestWeeks) || 8;
  const currentContainer = crop.harvestContainer || 'Cartone';
  const currentWeight = crop.harvestContainerWeight || 2;

  let plantingFieldsHtml = '';
  if (isSeed) {
    plantingFieldsHtml = `
      <div style="background:var(--surface-2); border:1px solid var(--border); border-radius:10px; padding:12px 14px; margin-bottom:12px;">
        <span style="font-size:11px; font-weight:800; text-transform:uppercase; color:#34D399; letter-spacing:0.5px; display:block; margin-bottom:4px;">🌱 Metodo di Coltivazione</span>
        <div style="font-size:13px; font-weight:700; color:#FFFFFF;">Semina Diretta in Pieno Campo / Serra</div>
      </div>
      <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px; margin-bottom:12px;">
        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px; display:block;">Dose Seme (kg per 1.000 m²) *</label>
          <input type="number" id="modalPlantSeedKg" value="${p.seedKg1000 || 1.5}" min="0.1" step="0.1" oninput="onModalPlantingInput()" style="width:100%; font-weight:800; font-size:14px; color:#FFFFFF;">
          <div id="modalSeedPerHaTip" style="font-size:10.5px; color:#94A3B8; margin-top:3px;">${((p.seedKg1000 || 1.5) * 10).toFixed(1)} kg seme / ha</div>
        </div>
        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px; display:block;">Resa Attesa al m² (kg/m²) *</label>
          <input type="number" id="modalPlantYieldVal" value="${p.yieldVal || 1.2}" min="0.05" step="0.1" oninput="onModalPlantingInput()" style="width:100%; font-weight:800; font-size:14px; color:#FFFFFF;">
          <div id="modalYieldPerHaTip" style="font-size:10.5px; color:#94A3B8; margin-top:3px;">~${((p.yieldVal || 1.2) * 100).toFixed(0)} Q.li/ha stimati</div>
        </div>
      </div>
    `;
  } else {
    plantingFieldsHtml = `
      <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px; margin-bottom:12px;">
        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px; display:block;">Interfila / Larghezza Baule (cm) *</label>
          <input type="number" id="modalPlantRowCm" value="${p.rowCm || 120}" min="20" step="5" oninput="onModalPlantingInput()" style="width:100%; font-weight:800; font-size:14px; color:#FFFFFF;">
          <div style="font-size:10.5px; color:#94A3B8; margin-top:3px;">Distanza centro baule o interfila</div>
        </div>
        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px; display:block;">Distanza Piantine sulla Fila (cm) *</label>
          <input type="number" id="modalPlantPlantCm" value="${p.plantCm || 30}" min="5" step="5" oninput="onModalPlantingInput()" style="width:100%; font-weight:800; font-size:14px; color:#FFFFFF;">
          <div style="font-size:10.5px; color:#94A3B8; margin-top:3px;">Passo tra piante sulla fila</div>
        </div>
      </div>
      <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px; margin-bottom:12px;">
        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px; display:block;">Disposizione File per Baule *</label>
          <select id="modalPlantRowsBed" onchange="onModalPlantingInput()" style="width:100%; font-weight:700; font-size:13px; color:#FFFFFF;">
            <option value="1" ${p.rowsPerBed === 1 ? 'selected' : ''}>1 fila singola</option>
            <option value="2" ${p.rowsPerBed === 2 ? 'selected' : ''}>2 file bina</option>
            <option value="3" ${p.rowsPerBed === 3 ? 'selected' : ''}>3 file</option>
          </select>
        </div>
        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px; display:block;">Resa Attesa per Piantina (kg) *</label>
          <input type="number" id="modalPlantYieldVal" value="${p.yieldVal || 1.5}" min="0.05" step="0.1" oninput="onModalPlantingInput()" style="width:100%; font-weight:800; font-size:14px; color:#FFFFFF;">
          <div style="font-size:10.5px; color:#94A3B8; margin-top:3px;">Produzione stimata per singola pianta</div>
        </div>
      </div>
    `;
  }

  bodyEl.innerHTML = `
    <!-- SEZIONE 1: DURATA PERIODO DI RACCOLTA -->
    <div style="background:var(--surface-2); border:1px solid var(--border); border-radius:12px; padding:14px; margin-bottom:14px;">
      <div style="font-size:11.5px; font-weight:800; text-transform:uppercase; color:#34D399; letter-spacing:0.5px; margin-bottom:8px; display:flex; align-items:center; gap:6px;">
        <span>⏱️</span>
        <span>Durata Periodo di Raccolta</span>
      </div>
      <div style="display:flex; align-items:center; gap:10px;">
        <input type="number" id="modalHarvestWeeks" value="${currentWeeks}" min="1" max="52" step="1" oninput="onModalHarvestWeeksChange(this.value)" style="width:85px; font-size:15px; font-weight:900; color:#FFFFFF; text-align:center; padding:6px 10px;">
        <span style="font-size:13px; font-weight:800; color:#FFFFFF;">settimane</span>
        <span id="modalHarvestDaysTip" style="font-size:11.5px; color:#94A3B8; font-weight:600;">(~${currentWeeks * 7} giorni di raccolta continua)</span>
      </div>
    </div>

    <!-- SEZIONE 2: PARAMETRI DI PIANTUMAZIONE & RESA ATTESA -->
    <div style="background:var(--surface-2); border:1px solid var(--border); border-radius:12px; padding:14px; margin-bottom:14px;">
      <div style="font-size:11.5px; font-weight:800; text-transform:uppercase; color:#34D399; letter-spacing:0.5px; margin-bottom:10px; display:flex; align-items:center; gap:6px;">
        <span>🌱</span>
        <span>Sesto d'Impianto &amp; Resa Agronomica</span>
      </div>
      ${plantingFieldsHtml}
      <div id="modalPlantingPreviewBox" style="background:#0A1C14; border:1px solid var(--border); border-radius:10px; padding:12px; font-size:12px; line-height:1.5;">
        <div style="color:#34D399; font-weight:800; margin-bottom:2px;">📐 Calcolo Resa &amp; Densità:</div>
        <div id="modalPlantingPreviewText" style="color:#94A3B8;"></div>
      </div>
    </div>

    <!-- SEZIONE 3: PARAMETRI DI RACCOLTA IN CAMPO & STOCCAGGIO MAGAZZINO -->
    <div style="background:var(--surface-2); border:1px solid var(--border); border-radius:12px; padding:14px;">
      <div style="font-size:11.5px; font-weight:800; text-transform:uppercase; color:#34D399; letter-spacing:0.5px; margin-bottom:10px; display:flex; align-items:center; gap:6px;">
        <span>🌾</span>
        <span>Raccolta in Campo &amp; Stoccaggio Magazzino</span>
      </div>
      <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px;">
        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px; display:block;">Contenitore di Raccolta / Stoccaggio</label>
          <select id="modalHarvestContainer" style="width:100%; font-weight:700; font-size:13px; padding:6px 10px; color:#FFFFFF;">
            <option value="Cartone" ${currentContainer === 'Cartone' ? 'selected' : ''}>📦 Cartone</option>
            <option value="Cassa" ${currentContainer === 'Cassa' ? 'selected' : ''}>🍅 Cassa (Plastica)</option>
            <option value="Cassetta" ${currentContainer === 'Cassetta' ? 'selected' : ''}>🧺 Cassetta</option>
            <option value="Platoncino" ${currentContainer === 'Platoncino' ? 'selected' : ''}>🍓 Platoncino</option>
            <option value="Cassone (Bins)" ${currentContainer === 'Cassone (Bins)' ? 'selected' : ''}>🥬 Cassone (Bins)</option>
          </select>
        </div>
        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px; display:block;">Peso Netto Contenitore (kg)</label>
          <input type="number" id="modalHarvestContainerWeight" value="${currentWeight}" min="0.1" step="0.5" style="width:100%; font-weight:800; font-size:14px; color:#FFFFFF; padding:6px 10px;">
        </div>
      </div>
    </div>
  `;

  onModalPlantingInput();

  const overlay = document.getElementById('cropPlantingModalOverlay');
  if (overlay) overlay.classList.add('open');
}

function onModalHarvestWeeksChange(val) {
  const w = Math.max(1, parseInt(val, 10) || 1);
  const tip = document.getElementById('modalHarvestDaysTip');
  if (tip) tip.textContent = `(~${w * 7} giorni di raccolta continua)`;
}
window.onModalHarvestWeeksChange = onModalHarvestWeeksChange;

function onModalPlantingInput() {
  const cropId = document.getElementById('modalCropId').value;
  const crop = harvests.find(c => c.id === cropId);
  if (!crop) return;
  const p = getPlantingObj(crop);

  const prevText = document.getElementById('modalPlantingPreviewText');
  if (!prevText) return;

  if (p.method === 'seme') {
    const sIn = document.getElementById('modalPlantSeedKg');
    const yIn = document.getElementById('modalPlantYieldVal');
    const sKg = Math.max(0.1, parseFloat(sIn ? sIn.value : 1.5) || 1.5);
    const yVal = Math.max(0.05, parseFloat(yIn ? yIn.value : 1.2) || 1.2);
    const tipSeed = document.getElementById('modalSeedPerHaTip');
    if (tipSeed) tipSeed.textContent = `${(sKg * 10).toFixed(1)} kg seme / ha`;
    const tipYield = document.getElementById('modalYieldPerHaTip');
    if (tipYield) tipYield.textContent = `~${((yVal * 100).toFixed(0))} Q.li/ha stimati`;
    prevText.innerHTML = `<strong>Dose:</strong> ${sKg} kg / 1.000 m² (${(sKg * 10).toFixed(1)} kg/ha) • <strong>Resa attesa:</strong> ${yVal} kg/m² (~${((yVal * 100).toFixed(0))} Q.li/ha)`;
  } else {
    const rIn = document.getElementById('modalPlantRowCm');
    const pIn = document.getElementById('modalPlantPlantCm');
    const bIn = document.getElementById('modalPlantRowsBed');
    const yIn = document.getElementById('modalPlantYieldVal');

    const rowCm = Math.max(10, parseInt(rIn ? rIn.value : 120, 10) || 120);
    const plantCm = Math.max(5, parseInt(pIn ? pIn.value : 30, 10) || 30);
    const rowsBed = Math.max(1, parseInt(bIn ? bIn.value : 1, 10) || 1);
    const yieldPlant = Math.max(0.05, parseFloat(yIn ? yIn.value : 1.5) || 1.5);

    const baseM2 = (rowCm / 100) * (plantCm / 100);
    const plantsPerM2 = baseM2 > 0 ? (rowsBed / baseM2) : 0;
    const plantsPerHa = Math.round(10000 * plantsPerM2);
    const yieldHaQli = ((plantsPerHa * yieldPlant) / 100).toFixed(1);

    prevText.innerHTML = `
      <span style="color:#94A3B8;">Sesto:</span> <strong style="color:#FFFFFF;">${p.bedType === 'baule' ? 'Baule' : 'Interfila'} ${rowCm} cm × ${plantCm} cm (${rowsBed} ${rowsBed === 1 ? 'fila' : 'file'})</strong><br>
      <span style="color:#94A3B8;">Densità d'impianto:</span> <strong style="color:#FFFFFF;">${plantsPerM2.toFixed(2).replace('.', ',')} p/m²</strong> <span style="color:#94A3B8;">(${plantsPerHa.toLocaleString('it-IT')} piante/ha)</span><br>
      <span style="color:#94A3B8;">Resa potenziale stimata:</span> <strong style="color:#FFFFFF;">~${yieldHaQli} Q.li/ha</strong> <span style="color:#94A3B8;">(${yieldPlant} kg/pianta)</span>
    `;
  }
}

function closeCropPlantingModal() {
  const overlay = document.getElementById('cropPlantingModalOverlay');
  if (overlay) overlay.classList.remove('open');
}

function saveCropPlantingModal() {
  const cropId = document.getElementById('modalCropId').value;
  const crop = harvests.find(c => c.id === cropId);
  if (!crop) return;
  const p = getPlantingObj(crop);

  // 1. Salva Durata Settimane Raccolta
  const hwIn = document.getElementById('modalHarvestWeeks');
  if (hwIn) {
    const weeks = Math.max(1, parseInt(hwIn.value, 10) || 8);
    crop.harvestWeeks = weeks;
    if (p) p.harvestWeeks = weeks;
    if (crop.startDate) {
      crop.endDate = addWeeksToDate(crop.startDate, weeks);
    }
  }

  // 2. Salva Parametri Piantumazione
  if (p.method === 'seme') {
    const sIn = document.getElementById('modalPlantSeedKg');
    const yIn = document.getElementById('modalPlantYieldVal');
    p.seedKg1000 = Math.max(0.1, parseFloat(sIn ? sIn.value : 1.5) || 1.5);
    p.yieldVal = Math.max(0.05, parseFloat(yIn ? yIn.value : 1.2) || 1.2);
  } else {
    const rIn = document.getElementById('modalPlantRowCm');
    const pIn = document.getElementById('modalPlantPlantCm');
    const bIn = document.getElementById('modalPlantRowsBed');
    const yIn = document.getElementById('modalPlantYieldVal');

    p.rowCm = Math.max(10, parseInt(rIn ? rIn.value : 120, 10) || 120);
    p.plantCm = Math.max(5, parseInt(pIn ? pIn.value : 30, 10) || 30);
    p.rowsPerBed = Math.max(1, parseInt(bIn ? bIn.value : 1, 10) || 1);
    p.yieldVal = Math.max(0.05, parseFloat(yIn ? yIn.value : 1.5) || 1.5);
  }

  // 3. Salva Contenitore & Peso
  const contIn = document.getElementById('modalHarvestContainer');
  if (contIn) crop.harvestContainer = contIn.value;
  const wIn = document.getElementById('modalHarvestContainerWeight');
  if (wIn) crop.harvestContainerWeight = Math.max(0.1, parseFloat(wIn.value) || 2);

  closeCropPlantingModal();
  markUnsavedChanges();
  saveHarvests();
  renderAll();
  showToast(`Parametri aggiornati per ${crop.name}.`);
}
window.openPlantingModal = openPlantingModal;
window.closeCropPlantingModal = closeCropPlantingModal;
window.saveCropPlantingModal = saveCropPlantingModal;
window.onModalPlantingInput = onModalPlantingInput;

function updatePlantingParam(cropId, prop, val) {
  const crop = harvests.find(c => c.id === cropId);
  if (!crop) return;
  const p = getPlantingObj(crop);

  if (['rowCm', 'plantCm', 'rowsPerBed'].includes(prop)) {
    p[prop] = Math.max(1, parseInt(val) || 1);
  } else if (['seedKg1000', 'yieldVal'].includes(prop)) {
    p[prop] = Math.max(0.05, parseFloat(String(val).replace(',', '.')) || 0.5);
  } else {
    p[prop] = val;
    if (prop === 'method') {
      p.yieldVal = (val === 'seme') ? 1.4 : 2.5;
    }
  }
  markUnsavedChanges();
  updatePlantingCardStats(cropId);
}

function updateProductMeta(cropId, prop, val, isLiveInput = false) {
  const crop = harvests.find(c => c.id === cropId);
  if (!crop) return;
  ensureCropPackagingParams(crop);

  if (prop === 'harvestContainerWeight' || prop === 'unitWeight') {
    const num = Math.max(0.1, parseFloat(String(val).replace(',', '.')) || 1);
    crop.harvestContainerWeight = num;
    crop.unitWeight = num;
  } else if (prop === 'harvestContainer' || prop === 'container') {
    crop.harvestContainer = val;
    crop.container = val;
  } else if (prop === 'saleContainerWeight') {
    crop.saleContainerWeight = Math.max(0.1, parseFloat(String(val).replace(',', '.')) || 1);
  } else if (prop === 'saleContainer') {
    crop.saleContainer = val;
  } else if (prop === 'salePackageWeight') {
    crop.salePackageWeight = Math.max(0.01, parseFloat(String(val).replace(',', '.')) || 0.5);
  } else if (prop === 'salePackage' || prop === 'salePack') {
    crop.salePackage = val;
    crop.salePack = val;
  } else if (prop === 'priceKg') {
    crop.priceKg = Math.max(0.05, parseFloat(String(val).replace(',', '.')) || 1);
  } else {
    crop[prop] = val;
  }

  markUnsavedChanges();
  updatePlantingCardStats(cropId);
}

// ========================================================
// AGGIORNAMENTO CHIRURGICO DEL DOM (SENZA PERDITA FOCUS / INPUT)
// ========================================================
function updatePlantingCardStats(cropId) {
  const crop = harvests.find(c => c.id === cropId);
  if (!crop) return;
  ensureCropPackagingParams(crop);

  const cropSqm = crop.fields.reduce((s, f) => s + (Number(f.sqm) || 0), 0);
  const calc = computePlantingStats(crop, cropSqm);
  const weeks = Number(crop.harvestWeeks) || 8;

  // 1. Meta in intestazione della scheda
  const metaEl = document.getElementById(`hcMeta_${cropId}`);
  if (metaEl) {
    metaEl.innerHTML = `
      <span>🌾 <strong>Contenitore Raccolta &amp; Stoccaggio:</strong> ${crop.harvestContainer} (${crop.harvestContainerWeight} kg)</span>
    `;
  }

  // 2. Anteprima giorni durata raccolta
  const daysEl = document.getElementById(`spanHarvestDays_${cropId}`);
  if (daysEl) {
    daysEl.textContent = `(~${weeks * 7} gg)`;
  }

  // 3. Badge sesto d'impianto
  const sestoEl = document.getElementById(`badgeSesto_${cropId}`);
  if (sestoEl) {
    sestoEl.textContent = calc.sestoLabel;
  }

  // 4. Badge contenitore nel filtro laterale rapido
  const pillBadge = document.getElementById(`pillContBadge_${cropId}`);
  if (pillBadge) {
    pillBadge.textContent = `📦 ${crop.harvestContainer || 'Cassa'}`;
  }
}

// ========================================================
// FLUSH DEI CAMPI LIVE PRIMA DEL SALVATAGGIO
// ========================================================
function flushActiveCardInputs() {
  harvests.forEach(c => {
    const elWeeks = document.getElementById('inputHarvestWeeks_' + c.id);
    if (elWeeks) {
      const w = parseInt(elWeeks.value, 10);
      if (!isNaN(w) && w >= 1) {
        c.harvestWeeks = w;
        const p = getPlantingObj(c);
        if (p) p.harvestWeeks = w;
        if (c.startDate) c.endDate = addWeeksToDate(c.startDate, w);
      }
    }

    const p = getPlantingObj(c);
    const elRowCm = document.getElementById('inputRowCm_' + c.id);
    if (elRowCm) {
      const v = parseInt(elRowCm.value, 10);
      if (!isNaN(v) && v > 0) p.rowCm = v;
    }
    const elPlantCm = document.getElementById('inputPlantCm_' + c.id);
    if (elPlantCm) {
      const v = parseInt(elPlantCm.value, 10);
      if (!isNaN(v) && v > 0) p.plantCm = v;
    }
    const elRowsBed = document.getElementById('selRowsBed_' + c.id);
    if (elRowsBed) {
      const v = parseInt(elRowsBed.value, 10);
      if (!isNaN(v) && v > 0) p.rowsPerBed = v;
    }
    const elYield = document.getElementById('inputYield_' + c.id);
    if (elYield) {
      const v = parseFloat(String(elYield.value).replace(',', '.'));
      if (!isNaN(v) && v > 0) p.yieldVal = v;
    }
    const elSeedKg = document.getElementById('inputSeedKg_' + c.id);
    if (elSeedKg) {
      const v = parseFloat(String(elSeedKg.value).replace(',', '.'));
      if (!isNaN(v) && v > 0) p.seedKg1000 = v;
    }

    const elHCont = document.getElementById('selHarvestCont_' + c.id);
    if (elHCont && elHCont.value) {
      c.harvestContainer = elHCont.value;
      c.container = elHCont.value;
    }

    const elHWeight = document.getElementById('inputHarvestWeight_' + c.id);
    if (elHWeight) {
      const v = parseFloat(String(elHWeight.value).replace(',', '.'));
      if (!isNaN(v) && v > 0) {
        c.harvestContainerWeight = v;
        c.unitWeight = v;
      }
    }

    ensureCropPackagingParams(c);
  });
}
window.flushActiveCardInputs = flushActiveCardInputs;

// ========================================================
// RENDERING SCHEDE PARAMETRI DI RACCOLTA (SECTOR-PIANTUMAZIONE)
// ========================================================
function renderPlantingSection() {
  const badgePlanting = document.getElementById('navBadgePlanting');
  if (badgePlanting) badgePlanting.textContent = `${harvests.length} schede`;

  // Filtri per singolo prodotto nella sezione Piantumazione (Colonna a Destra o Barra Superiore)
  const pBox = document.getElementById('plantingFilterPills');
  if (pBox) {
    let pHtml = `<button class="f-pill-v ${activePlantingFilter === 'all' ? 'active' : ''}" onclick="setPlantingFilter('all')">
      <span style="display:flex; align-items:center; gap:8px;">
        <span>🌐</span>
        <span>Tutte le Schede</span>
      </span>
      <span style="font-size:11px; font-weight:700; opacity:0.8;">(${harvests.length})</span>
    </button>`;
    harvests.forEach(c => {
      const act = (activePlantingFilter === 'prod:' + c.id);
      const containerBadge = `<span id="pillContBadge_${c.id}" style="font-size:10px; padding:2px 6px; border-radius:4px; background:rgba(167,139,250,0.18); color:var(--purple); font-weight:700; white-space:nowrap;">📦 ${c.harvestContainer || 'Cassa'}</span>`;
      pHtml += `<button class="f-pill-v ${act ? 'active' : ''}" onclick="setPlantingFilter('prod:${c.id}')" title="${c.name}">
        <span style="display:flex; align-items:center; gap:8px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; min-width:0;">
          <span style="font-size:14px; flex-shrink:0;">${c.icon}</span>
          <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${c.name}</span>
        </span>
        ${containerBadge}
      </button>`;
    });
    pBox.innerHTML = pHtml;
  }

  const sideBadge = document.getElementById('plantingSideBadge');
  if (sideBadge) sideBadge.textContent = `${harvests.length} schede`;

  const filtered = activePlantingFilter === 'all'
    ? harvests
    : harvests.filter(c => ('prod:' + c.id) === activePlantingFilter);

  const container = document.getElementById('plantingCardsContainer');
  if (!container) return;

  container.innerHTML = filtered.map(c => {
    const p = getPlantingObj(c);
    const cropSqm = c.fields.reduce((s, f) => s + (Number(f.sqm) || 0), 0);
    const calc = computePlantingStats(c, cropSqm);
    const period = computeCropHarvestPeriod(c);

    return `
      <div class="harvest-card" id="harvestCard_${c.id}" style="border: 1px solid rgba(255, 255, 255, 0.08); border-left: 4px solid #10B981; border-radius: 16px; padding: 22px 24px; background: var(--surface); margin-bottom: 20px;">
        <div class="hc-top" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:14px; padding-bottom:16px; border-bottom:1px solid rgba(255,255,255,0.08); margin-bottom:16px;">
          <div class="hc-title-wrap" style="display:flex; align-items:center; gap:14px;">
            <div class="hc-icon" style="font-size:32px; width:48px; height:48px; display:flex; align-items:center; justify-content:center; background:rgba(255,255,255,0.04); border-radius:12px; border:1px solid rgba(255,255,255,0.08);">${c.icon}</div>
            <div class="hc-title">
              <h3 style="font-size:20px; font-weight:800; color:#FFFFFF; margin:0 0 4px 0;">${c.name}</h3>
              <div class="hc-meta" id="hcMeta_${c.id}" style="font-size:12.5px; color:#94A3B8;">
                <span>Contenitore: <strong style="color:#FFFFFF;">${c.harvestContainer} (${c.harvestContainerWeight} kg)</strong></span>
              </div>
            </div>
          </div>
          <div style="display:flex; gap:12px; align-items:center; flex-wrap:wrap;">
            <div style="background:rgba(10,28,19,0.6); border:1px solid rgba(255,255,255,0.08); border-radius:10px; padding:8px 14px; min-width:0;">
              <div style="font-size:10.5px; color:#94A3B8; font-weight:700; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:2px;">
                Durata Periodo di Raccolta
              </div>
              <div style="display:flex; align-items:baseline; gap:6px;">
                <span style="font-size:15px; font-weight:800; color:#FFFFFF;">${c.harvestWeeks || 8} settimane</span>
                <span id="spanHarvestDays_${c.id}" style="font-size:11.5px; color:#94A3B8; font-weight:500;">(~${(c.harvestWeeks || 8) * 7} gg)</span>
              </div>
            </div>
            <button type="button" class="action-btn" onclick="openPlantingModal('${c.id}')" style="padding:8px 14px; font-size:12.5px; font-weight:700; display:inline-flex; align-items:center; gap:6px; cursor:pointer; background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.15); color:#FFFFFF; border-radius:8px;" title="Imposta tutti i parametri di questo prodotto nel pop-up">
              <span>⚙️</span>
              <span>Imposta Parametri</span>
            </button>
          </div>
        </div>

        <!-- Sezione 1: Parametri di Piantumazione & Resa Attesa -->
        <div style="background:rgba(6,20,13,0.5); border:1px solid rgba(255,255,255,0.07); border-radius:12px; padding:16px; margin-bottom:14px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
            <div style="font-size:12px; font-weight:800; text-transform:uppercase; color:#34D399; letter-spacing:0.5px;">
              🌱 Parametri di Piantumazione &amp; Resa Attesa
            </div>
            <div id="badgeSesto_${c.id}" style="font-size:11px; color:#FFFFFF; background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.1); border-radius:6px; padding:3px 8px; font-weight:700;">
              ${calc.sestoLabel}
            </div>
          </div>

          ${p.method === 'seme' ? `
            <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr)); gap:10px;">
              <div style="background:rgba(10,28,19,0.6); border:1px solid rgba(255,255,255,0.06); border-radius:8px; padding:10px 12px;">
                <div style="font-size:10.5px; color:#94A3B8; font-weight:700; margin-bottom:3px; text-transform:uppercase;">Metodo Impianto</div>
                <div style="font-size:14px; font-weight:800; color:#FFFFFF;">🌱 Semina Diretta</div>
              </div>
              <div style="background:rgba(10,28,19,0.6); border:1px solid rgba(255,255,255,0.06); border-radius:8px; padding:10px 12px;">
                <div style="font-size:10.5px; color:#94A3B8; font-weight:700; margin-bottom:3px; text-transform:uppercase;">Dose Seme</div>
                <div style="font-size:14px; font-weight:800; color:#FFFFFF;">${p.seedKg1000 || 1.5} kg / 1.000 m²</div>
                <div style="font-size:10.5px; color:#94A3B8; margin-top:2px;">~${((p.seedKg1000 || 1.5) * 10).toFixed(1)} kg seme / ha</div>
              </div>
              <div style="background:rgba(10,28,19,0.6); border:1px solid rgba(255,255,255,0.06); border-radius:8px; padding:10px 12px;">
                <div style="font-size:10.5px; color:#94A3B8; font-weight:700; margin-bottom:3px; text-transform:uppercase;">Resa Attesa al m²</div>
                <div style="font-size:14px; font-weight:800; color:#FFFFFF;">${p.yieldVal || 1.2} kg/m²</div>
                <div style="font-size:10.5px; color:#94A3B8; margin-top:2px;">~${((p.yieldVal || 1.2) * 100).toFixed(0)} Q.li/ha stimati</div>
              </div>
              <div style="background:rgba(10,28,19,0.6); border:1px solid rgba(255,255,255,0.06); border-radius:8px; padding:10px 12px;">
                <div style="font-size:10.5px; color:#94A3B8; font-weight:700; margin-bottom:3px; text-transform:uppercase;">Fabbisogno / Densità</div>
                <div style="font-size:14px; font-weight:800; color:#FFFFFF;">${calc.densityText}</div>
              </div>
            </div>
          ` : `
            <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 140px), 1fr)); gap:10px;">
              <div style="background:rgba(10,28,19,0.6); border:1px solid rgba(255,255,255,0.06); border-radius:8px; padding:10px 12px;">
                <div style="font-size:10.5px; color:#94A3B8; font-weight:700; margin-bottom:3px; text-transform:uppercase;">Interfila / Baule</div>
                <div style="font-size:14px; font-weight:800; color:#FFFFFF;">${p.rowCm || 120} cm</div>
                <div style="font-size:10.5px; color:#94A3B8; margin-top:2px;">larghezza o interfila</div>
              </div>
              <div style="background:rgba(10,28,19,0.6); border:1px solid rgba(255,255,255,0.06); border-radius:8px; padding:10px 12px;">
                <div style="font-size:10.5px; color:#94A3B8; font-weight:700; margin-bottom:3px; text-transform:uppercase;">Distanza Piantine</div>
                <div style="font-size:14px; font-weight:800; color:#FFFFFF;">${p.plantCm || 30} cm</div>
                <div style="font-size:10.5px; color:#94A3B8; margin-top:2px;">lungo la fila</div>
              </div>
              <div style="background:rgba(10,28,19,0.6); border:1px solid rgba(255,255,255,0.06); border-radius:8px; padding:10px 12px;">
                <div style="font-size:10.5px; color:#94A3B8; font-weight:700; margin-bottom:3px; text-transform:uppercase;">Disposizione File</div>
                <div style="font-size:14px; font-weight:800; color:#FFFFFF;">${p.rowsPerBed === 2 ? '2 file (bina)' : (p.rowsPerBed === 3 ? '3 file' : '1 fila singola')}</div>
                <div style="font-size:10.5px; color:#94A3B8; margin-top:2px;">per ogni baule</div>
              </div>
              <div style="background:rgba(10,28,19,0.6); border:1px solid rgba(255,255,255,0.06); border-radius:8px; padding:10px 12px;">
                <div style="font-size:10.5px; color:#94A3B8; font-weight:700; margin-bottom:3px; text-transform:uppercase;">Resa per Piantina</div>
                <div style="font-size:14px; font-weight:800; color:#FFFFFF;">${p.yieldVal || 1.5} kg / pianta</div>
                <div style="font-size:10.5px; color:#94A3B8; margin-top:2px;">~${calc.densityText}</div>
              </div>
            </div>
          `}
        </div>

        <!-- Sezione 2: Parametri di Raccolta in Campo & Stoccaggio Magazzino -->
        <div style="background:rgba(6,20,13,0.5); border:1px solid rgba(255,255,255,0.07); border-radius:12px; padding:16px; margin-bottom:0;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
            <div style="font-size:12px; font-weight:800; text-transform:uppercase; color:#34D399; letter-spacing:0.5px;">
              🌾 Parametri di Raccolta in Campo &amp; Stoccaggio Magazzino
            </div>
            <div style="font-size:11px; color:#94A3B8;">
              Utilizzati per le squadre in campo e l'ingresso stoccaggio
            </div>
          </div>

          <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr)); gap:12px;">
            <!-- CONTENITORE DI RACCOLTA / STOCCAGGIO -->
            <div style="background:rgba(10,28,19,0.6); border:1px solid rgba(255,255,255,0.06); border-radius:8px; padding:12px;">
              <div style="font-size:10.5px; color:#94A3B8; font-weight:700; margin-bottom:3px; text-transform:uppercase;">Contenitore di Raccolta / Stoccaggio</div>
              <div style="font-size:15px; font-weight:800; color:#FFFFFF;">📦 ${c.harvestContainer}</div>
            </div>

            <!-- PESO CONTENITORE RACCOLTA -->
            <div style="background:rgba(10,28,19,0.6); border:1px solid rgba(255,255,255,0.06); border-radius:8px; padding:12px;">
              <div style="font-size:10.5px; color:#94A3B8; font-weight:700; margin-bottom:3px; text-transform:uppercase;">Peso Netto Contenitore</div>
              <div style="font-size:15px; font-weight:800; color:#FFFFFF;">${c.harvestContainerWeight} kg <span style="font-size:11.5px; color:#94A3B8; font-weight:500;">/ collo</span></div>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');
}
