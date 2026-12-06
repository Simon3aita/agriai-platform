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
// ORDINAMENTO ALFABETICO & HELPER UI PRODOTTI
// ========================================================
const PRODUCT_ICON_CHOICES = [
  '🌱', '🍓', '🍅', '🥬', '🥒', '🍆', '🫑', '🥕', '🥔', '🧅', '🧄', '🥦', '🌽',
  '🍉', '🍈', '🍋', '🍊', '🍎', '🍑', '🍒', '🍇', '🍐', '🥝', '🫒', '🌾', '🥫'
];

function _escProdHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sortHarvestsAlphabetically() {
  if (!Array.isArray(harvests)) return;
  harvests.sort((a, b) => String((a && a.name) || '').localeCompare(String((b && b.name) || ''), 'it', { sensitivity: 'base' }));
}
window.sortHarvestsAlphabetically = sortHarvestsAlphabetically;

// ========================================================
// MODALE POP-UP: CREA NUOVO PRODOTTO O MODIFICA PARAMETRI
// ========================================================
function _renderProductModalForm({ isNew, cropId, name, icon, weeks, container, weight }) {
  const idIn = document.getElementById('modalCropId');
  if (idIn) idIn.value = isNew ? '__NEW__' : cropId;

  const titleEl = document.getElementById('cropPlantingModalTitle');
  if (titleEl) {
    titleEl.innerHTML = isNew
      ? '➕ Nuovo Prodotto Aziendale'
      : `${_escProdHtml(icon)} Imposta Parametri: <strong>${_escProdHtml(name)}</strong>`;
  }

  const saveBtn = document.getElementById('cropPlantingModalSaveBtn');
  if (saveBtn) {
    saveBtn.textContent = isNew ? '➕ Crea Prodotto' : '💾 Applica Parametri';
  }

  const bodyEl = document.getElementById('cropPlantingModalBody');
  if (!bodyEl) return;

  const currentIcon = PRODUCT_ICON_CHOICES.includes(icon) ? icon : '🌱';
  const iconOptionsHtml = PRODUCT_ICON_CHOICES.map(ic =>
    `<option value="${ic}" ${ic === currentIcon ? 'selected' : ''}>${ic}</option>`
  ).join('');

  const allowedList = Array.isArray(window.prodottiRaccoltoConfig) ? window.prodottiRaccoltoConfig : [];
  const allowedOptionsHtml = allowedList
    .slice()
    .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'it', { sensitivity: 'base' }))
    .map(p => `<option value="${_escProdHtml(p.name)}" data-icon="${_escProdHtml(p.icon || '🌱')}" ${String(p.name || '').toLowerCase() === String(name || '').toLowerCase() ? 'selected' : ''}>${_escProdHtml((p.icon || '🌱') + ' ' + p.name)}</option>`)
    .join('');

  bodyEl.innerHTML = `
    <!-- SEZIONE 1: IDENTITA PRODOTTO -->
    <div style="background:var(--surface-2); border:1px solid var(--border); border-radius:12px; padding:14px; margin-bottom:14px;">
      <div style="font-size:11.5px; font-weight:800; text-transform:uppercase; color:#34D399; letter-spacing:0.5px; margin-bottom:10px; display:flex; align-items:center; gap:6px;">
        <span>🌿</span>
        <span>Identità Prodotto</span>
      </div>
      <div style="display:grid; grid-template-columns: 96px 1fr; gap:12px;">
        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px; display:block;">Icona</label>
          <select id="modalCropIcon" style="width:100%; font-size:20px; text-align:center; padding:5px 6px; color:#FFFFFF;">
            ${iconOptionsHtml}
          </select>
        </div>
        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px; display:block;">Nome Prodotto *</label>
          ${isNew
            ? `<select id="modalCropName" onchange="const opt=this.options[this.selectedIndex]; const ic=opt&&opt.getAttribute('data-icon'); const icEl=document.getElementById('modalCropIcon'); if(ic&&icEl){icEl.value=ic;}" style="width:100%; font-weight:700; font-size:14px; color:#FFFFFF; padding:7px 10px;">${allowedOptionsHtml}</select>`
            : `<input type="text" id="modalCropName" value="${_escProdHtml(name)}" readonly style="width:100%; font-weight:700; font-size:14px; color:#FFFFFF; padding:7px 10px; opacity:0.85;">`
          }
        </div>
      </div>
    </div>

    <!-- SEZIONE 2: DURATA PERIODO DI RACCOLTA -->
    <div style="background:var(--surface-2); border:1px solid var(--border); border-radius:12px; padding:14px; margin-bottom:14px;">
      <div style="font-size:11.5px; font-weight:800; text-transform:uppercase; color:#34D399; letter-spacing:0.5px; margin-bottom:8px; display:flex; align-items:center; gap:6px;">
        <span>⏱️</span>
        <span>Durata Periodo di Raccolta</span>
      </div>
      <div style="display:flex; align-items:center; gap:10px;">
        <input type="number" id="modalHarvestWeeks" value="${weeks}" min="1" max="52" step="1" oninput="onModalHarvestWeeksChange(this.value)" style="width:85px; font-size:15px; font-weight:900; color:#FFFFFF; text-align:center; padding:6px 10px;">
        <span style="font-size:13px; font-weight:800; color:#FFFFFF;">settimane</span>
        <span id="modalHarvestDaysTip" style="font-size:11.5px; color:#94A3B8; font-weight:600;">(~${weeks * 7} giorni di raccolta continua)</span>
      </div>
    </div>

    <!-- SEZIONE 3: CONTENITORE PER LA RACCOLTA NEI CAMPI -->
    <div style="background:var(--surface-2); border:1px solid var(--border); border-radius:12px; padding:14px;">
      <div style="font-size:11.5px; font-weight:800; text-transform:uppercase; color:#34D399; letter-spacing:0.5px; margin-bottom:10px; display:flex; align-items:center; gap:6px;">
        <span>🌾</span>
        <span>Contenitore per la raccolta nei campi</span>
      </div>
      <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px;">
        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px; display:block;">Contenitore</label>
          <select id="modalHarvestContainer" style="width:100%; font-weight:700; font-size:13px; padding:6px 10px; color:#FFFFFF;">
            <option value="Cartone" ${container === 'Cartone' ? 'selected' : ''}>📦 Cartone</option>
            <option value="Cassa" ${container === 'Cassa' ? 'selected' : ''}>🍅 Cassa (Plastica)</option>
            <option value="Cassetta" ${container === 'Cassetta' ? 'selected' : ''}>🧺 Cassetta</option>
            <option value="Platoncino" ${container === 'Platoncino' ? 'selected' : ''}>🍓 Platoncino</option>
            <option value="Cassone (Bins)" ${container === 'Cassone (Bins)' ? 'selected' : ''}>🥬 Cassone (Bins)</option>
          </select>
        </div>
        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px; display:block;">Peso lordo (kg)</label>
          <input type="number" id="modalHarvestContainerWeight" value="${weight}" min="0.1" step="0.5" style="width:100%; font-weight:800; font-size:14px; color:#FFFFFF; padding:6px 10px;">
        </div>
      </div>
    </div>
  `;

  const overlay = document.getElementById('cropPlantingModalOverlay');
  if (overlay) overlay.classList.add('open');

  if (isNew) {
    setTimeout(() => {
      const nameIn = document.getElementById('modalCropName');
      if (nameIn) nameIn.focus();
    }, 40);
  }
}

function openNewProductModal() {
  const allowedList = Array.isArray(window.prodottiRaccoltoConfig) ? window.prodottiRaccoltoConfig : [];
  if (allowedList.length === 0) {
    showToast('Aggiungi prima i prodotti nella scheda "Prodotti Destinati al Raccolto".');
    return;
  }
  const first = allowedList[0];
  _renderProductModalForm({
    isNew: true,
    cropId: '__NEW__',
    name: first.name || '',
    icon: first.icon || '🌱',
    weeks: 8,
    container: 'Cassetta',
    weight: 10
  });
}

function openPlantingModal(cropId) {
  const crop = harvests.find(c => c.id === cropId);
  if (!crop) return;
  const p = getPlantingObj(crop);
  _renderProductModalForm({
    isNew: false,
    cropId: crop.id,
    name: crop.name || '',
    icon: crop.icon || '🌱',
    weeks: crop.harvestWeeks || (p && p.harvestWeeks) || 8,
    container: crop.harvestContainer || 'Cartone',
    weight: crop.harvestContainerWeight || 2
  });
}

function onModalHarvestWeeksChange(val) {
  const w = Math.max(1, parseInt(val, 10) || 1);
  const tip = document.getElementById('modalHarvestDaysTip');
  if (tip) tip.textContent = `(~${w * 7} giorni di raccolta continua)`;
}
window.onModalHarvestWeeksChange = onModalHarvestWeeksChange;

function onModalPlantingInput() {
  // Mantenuta per compatibilità
}

function closeCropPlantingModal() {
  const overlay = document.getElementById('cropPlantingModalOverlay');
  if (overlay) overlay.classList.remove('open');
}

function _buildUniqueProductSlug(name) {
  const base = String(name || 'prodotto')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'prodotto';
  if (!harvests.some(c => c.id === base)) return base;
  let idx = 2;
  while (harvests.some(c => c.id === `${base}_${idx}`)) idx += 1;
  return `${base}_${idx}`;
}

function saveCropPlantingModal() {
  const cropId = (document.getElementById('modalCropId')?.value || '').trim();
  const name = (document.getElementById('modalCropName')?.value || '').trim();
  const icon = (document.getElementById('modalCropIcon')?.value || '🌱').trim() || '🌱';

  if (!name) {
    showToast('Inserisci il nome del prodotto.');
    const nameIn = document.getElementById('modalCropName');
    if (nameIn) nameIn.focus();
    return;
  }

  const weeks = Math.max(1, parseInt(document.getElementById('modalHarvestWeeks')?.value, 10) || 8);
  const container = document.getElementById('modalHarvestContainer')?.value || 'Cassetta';
  const weight = Math.max(0.1, parseFloat(document.getElementById('modalHarvestContainerWeight')?.value) || 5);

  const duplicate = harvests.find(c =>
    c.id !== cropId && String(c.name || '').trim().toLowerCase() === name.toLowerCase()
  );
  if (duplicate) {
    showToast(`Esiste già un prodotto chiamato "${duplicate.name}".`);
    return;
  }

  if (cropId === '__NEW__') {
    const startDate = '2026-09-15';
    const newCrop = {
      id: _buildUniqueProductSlug(name),
      name,
      icon,
      color: '#10B981',
      planting: {
        method: 'piantina',
        bedType: 'baule',
        rowCm: 120,
        plantCm: 30,
        rowsPerBed: 1,
        seedKg1000: 1.5,
        yieldVal: 2.0,
        plantDate: startDate,
        harvestWeeks: weeks
      },
      harvestWeeks: weeks,
      harvestContainer: container,
      harvestContainerWeight: weight,
      saleContainer: container,
      saleContainerWeight: weight,
      salePackage: 'Sfuso',
      salePackageWeight: 1.0,
      container,
      unitWeight: weight,
      salePack: 'Sfuso',
      priceKg: 1.50,
      startDate,
      endDate: addWeeksToDate(startDate, weeks),
      fields: []
    };
    ensureCropPackagingParams(newCrop);
    harvests.push(newCrop);
    sortHarvestsAlphabetically();
    closeCropPlantingModal();
    markUnsavedChanges();
    saveHarvests();
    renderAll();
    showToast(`✅ Prodotto "${name}" creato!`);
    return;
  }

  const crop = harvests.find(c => c.id === cropId);
  if (!crop) return;
  const p = getPlantingObj(crop);

  crop.name = name;
  crop.icon = icon;
  crop.harvestWeeks = weeks;
  if (p) p.harvestWeeks = weeks;
  if (crop.startDate) {
    crop.endDate = addWeeksToDate(crop.startDate, weeks);
  }
  crop.harvestContainer = container;
  crop.container = container;
  crop.harvestContainerWeight = weight;
  crop.unitWeight = weight;

  sortHarvestsAlphabetically();
  closeCropPlantingModal();
  markUnsavedChanges();
  saveHarvests();
  renderAll();
  showToast(`Parametri aggiornati per ${crop.name}.`);
}

function deleteCropProduct(cropId) {
  if (!Array.isArray(harvests) || harvests.length <= 1) {
    showToast('Deve rimanere almeno un prodotto configurato in azienda.');
    return;
  }
  const crop = harvests.find(c => c.id === cropId);
  if (!crop) return;
  if (!confirm(`Vuoi eliminare il prodotto "${crop.name}" dall'anagrafica aziendale?`)) {
    return;
  }
  harvests = harvests.filter(c => c.id !== cropId);
  if (Array.isArray(farmFields)) {
    farmFields.forEach(ff => {
      if (Array.isArray(ff.harvestCycles)) {
        ff.harvestCycles = ff.harvestCycles.filter(cy => cy.cropId !== cropId);
      }
    });
  }
  if (typeof syncAssignedFieldsWithRegistry === 'function') {
    syncAssignedFieldsWithRegistry();
  }
  sortHarvestsAlphabetically();
  markUnsavedChanges();
  saveHarvests();
  renderAll();
  showToast(`🗑️ Prodotto "${crop.name}" eliminato.`);
}

window.openNewProductModal = openNewProductModal;
window.openPlantingModal = openPlantingModal;
window.closeCropPlantingModal = closeCropPlantingModal;
window.saveCropPlantingModal = saveCropPlantingModal;
window.deleteCropProduct = deleteCropProduct;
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
  sortHarvestsAlphabetically();

  const allowedSet = new Set(
    (Array.isArray(window.prodottiRaccoltoConfig) ? window.prodottiRaccoltoConfig : [])
      .map(p => String(p.name || '').trim().toLowerCase())
      .filter(Boolean)
  );
  const visibleHarvests = harvests.filter(c => allowedSet.has(String(c.name || '').trim().toLowerCase()));

  const badgePlanting = document.getElementById('navBadgePlanting');
  if (badgePlanting) badgePlanting.textContent = `${visibleHarvests.length} prodotti`;
  const setupBadge = document.getElementById('setupBadge_piantumazione');
  if (setupBadge) setupBadge.textContent = `${visibleHarvests.length} ${visibleHarvests.length === 1 ? 'scheda' : 'schede'}`;

  const container = document.getElementById('plantingCardsContainer');
  if (!container) return;

  container.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; margin-bottom:14px;">
      <span style="font-size:12px; font-weight:800; color:#34D399; background:rgba(52,211,153,0.12); border:1px solid rgba(52,211,153,0.28); padding:5px 12px; border-radius:999px;">🌿 ${visibleHarvests.length} Prodotti in ordine alfabetico</span>
      <button type="button" onclick="openNewProductModal()" style="background:linear-gradient(135deg, #10B981, #059669); color:#042F2E; border:none; border-radius:10px; padding:9px 16px; font-size:13px; font-weight:850; cursor:pointer; display:inline-flex; align-items:center; gap:7px; box-shadow:0 4px 14px rgba(16,185,129,0.28);">
        <span>➕</span>
        <span>Nuovo Prodotto</span>
      </button>
    </div>

    <!-- Tabella Prodotti e Parametri Raccolta -->
    <div style="background: linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border: 1.5px solid rgba(52, 211, 153, 0.25); border-radius: 14px; overflow-x: auto; box-shadow: 0 8px 24px rgba(0,0,0,0.35);">
      <table style="width: 100%; border-collapse: collapse; min-width: 720px; text-align: left;">
        <thead>
          <tr style="background: rgba(0,0,0,0.35); border-bottom: 1px solid rgba(52,211,153,0.22);">
            <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #94A3B8; padding: 13px 16px; white-space: nowrap;">Prodotto</th>
            <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #94A3B8; padding: 13px 16px; white-space: nowrap;">Contenitore</th>
            <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #94A3B8; padding: 13px 16px; white-space: nowrap;">Peso lordo</th>
            <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #94A3B8; padding: 13px 16px; white-space: nowrap;">Durata Raccolta</th>
            <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; color: #94A3B8; padding: 13px 16px; white-space: nowrap; text-align: right;">Azioni</th>
          </tr>
        </thead>
        <tbody>
          ${visibleHarvests.length === 0 ? `
            <tr>
              <td colspan="5" style="padding: 32px 16px; text-align: center; color: #94A3B8; font-size: 13px;">Nessun prodotto configurato. Inserisci prima i prodotti in <strong>Prodotti Destinati al Raccolto</strong> e poi clicca <strong>➕ Nuovo Prodotto</strong>.</td>
            </tr>
          ` : visibleHarvests.map(c => {
            ensureCropPackagingParams(c);
            const weeks = Number(c.harvestWeeks) || 8;
            const safeId = _escProdHtml(c.id);
            return `
              <tr
                onclick="openPlantingModal('${safeId}')"
                style="cursor: pointer; border-bottom: 1px solid rgba(255,255,255,0.06); transition: background 0.18s ease;"
                onmouseenter="this.style.background='rgba(52,211,153,0.08)';"
                onmouseleave="this.style.background='transparent';"
              >
                <td style="padding: 13px 16px; white-space: nowrap;">
                  <div style="display: flex; align-items: center; gap: 10px;">
                    <div style="width: 34px; height: 34px; flex-shrink: 0; border-radius: 10px; background: rgba(16,185,129,0.16); border: 1px solid rgba(52,211,153,0.4); display: flex; align-items: center; justify-content: center; font-size: 18px;">
                      ${_escProdHtml(c.icon || '🌱')}
                    </div>
                    <span style="font-size: 15px; font-weight: 850; color: #F8FAFC;">${_escProdHtml(c.name || c.id)}</span>
                  </div>
                </td>
                <td style="padding: 13px 16px; font-size: 13.5px; font-weight: 700; color: #CBD5E1; white-space: nowrap;">
                  📦 ${_escProdHtml(c.harvestContainer)}
                </td>
                <td style="padding: 13px 16px; white-space: nowrap;">
                  <span style="font-size: 14.5px; font-weight: 850; color: #34D399;">${c.harvestContainerWeight} kg</span>
                  <span style="font-size: 12px; color: #94A3B8;"> / collo</span>
                </td>
                <td style="padding: 13px 16px; white-space: nowrap;">
                  <span style="font-size: 14px; font-weight: 800; color: #F8FAFC;">${weeks} settimane</span>
                  <span style="font-size: 12px; color: #94A3B8;"> (~${weeks * 7} gg)</span>
                </td>
                <td style="padding: 13px 16px; text-align: right; white-space: nowrap;">
                  <button type="button" onclick="event.stopPropagation(); openPlantingModal('${safeId}')" style="padding: 6px 12px; font-size: 12px; font-weight: 750; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.15); color: #F8FAFC; border-radius: 8px; cursor: pointer;" title="Modifica parametri di ${_escProdHtml(c.name)}">⚙️ Imposta Parametri</button>
                  <button type="button" onclick="event.stopPropagation(); deleteCropProduct('${safeId}')" style="margin-left: 6px; padding: 6px 9px; font-size: 12px; background: rgba(239,68,68,0.10); border: 1px solid rgba(239,68,68,0.28); color: #FB7185; border-radius: 8px; cursor: pointer;" title="Elimina prodotto">🗑️</button>
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}
