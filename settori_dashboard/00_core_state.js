/**
 * AiGrario — Dashboard Titolare
 * Modulo: 00_core_state.js
 * Descrizione: Gestione dello stato globale, sincronizzazione JSON con server locale,
 *              persistenza LocalStorage, notifiche toast e navigazione generale tra settori.
 */

const STORAGE_KEY = 'agriagent_titolare_prodotti_v5';
const STORAGE_FIELDS_KEY = 'agriagent_titolare_campi_azienda_v5';
const STORAGE_TIMESTAMP_KEY = 'agriagent_last_saved_timestamp_v5';
const STORAGE_MAGAZZINO_SETUP_KEY = 'agriagent_magazzino_setup_v1';

// Formatta il nome di un operatore come "Nome I." (es. "Aldo Gagliardo" -> "Aldo G.")
function _formatShortPersonName(fullName) {
  const raw = String(fullName || '').trim();
  if (!raw || raw.toLowerCase() === 'da assegnare' || raw === '—') return raw;
  const suffixMatch = raw.match(/(\s*\([^)]*\))\s*$/);
  const suffix = suffixMatch ? suffixMatch[1] : '';
  const base = suffix ? raw.slice(0, raw.length - suffix.length).trim() : raw;
  const parts = base.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return (parts[0] || base) + suffix;
  const firstName = parts[0];
  const lastInitial = parts[parts.length - 1].charAt(0).toUpperCase();
  return `${firstName} ${lastInitial}.${suffix}`;
}

// Anagrafica iniziale reale dei Campi dell'Azienda Agricola (sincronizzata con dati_azienda_agriagent.json)
const DEFAULT_FARM_FIELDS = [
  { id: 'ff_1795627611746', name: 'Campo 1', type: 'Serra / Tunnel', widthM: 80,  lengthM: 150, sqm: 12000, notes: '' },
  { id: 'ff_1795628321466', name: 'Campo 2', type: 'Pieno Campo',    widthM: 100, lengthM: 200, sqm: 20000, notes: '' },
  { id: 'ff_1795628345418', name: 'Campo 3', type: 'Serra / Tunnel', widthM: 80,  lengthM: 100, sqm: 8000,  notes: '' },
  { id: 'ff_1795628359962', name: 'Campo 4', type: 'Serra / Tunnel', widthM: 50,  lengthM: 100, sqm: 5000,  notes: '' }
];

function ensureFieldDimensions(ff) {
  let w = Number(ff.widthM);
  let l = Number(ff.lengthM);
  const sqm = Number(ff.sqm) || 1000;
  if (!w || !l || w <= 0 || l <= 0) {
    if (ff.type === 'Serra / Tunnel') {
      w = (sqm >= 10000) ? 80 : (sqm >= 4000 ? 40 : 24);
      l = Math.max(1, Math.round(sqm / w));
    } else if (ff.type === 'Irriguo') {
      w = (sqm >= 10000) ? 80 : (sqm >= 4000 ? 40 : 25);
      l = Math.max(1, Math.round(sqm / w));
    } else if (ff.type === 'Rete / Ombraio') {
      w = (sqm >= 6000) ? 60 : 30;
      l = Math.max(1, Math.round(sqm / w));
    } else {
      w = (sqm >= 15000) ? 100 : (sqm >= 5000 ? 50 : 35);
      l = Math.max(1, Math.round(sqm / w));
    }
    ff.widthM = w;
    ff.lengthM = l;
  }
  return { widthM: ff.widthM, lengthM: ff.lengthM };
}

function ensureFieldHarvestCycles(ff) {
  if (!Array.isArray(ff.harvestCycles)) {
    ff.harvestCycles = [];
  }

  // Normalizza campi di ciascun ciclo
  ff.harvestCycles.forEach((cy, idx) => {
    if (!cy.id) cy.id = 'cy_' + ff.id + '_' + (idx + 1) + '_' + Math.random().toString(36).substr(2, 6);
    if (!cy.harvestWeeks || isNaN(Number(cy.harvestWeeks))) cy.harvestWeeks = 8;
    cy.harvestWeeks = Math.max(1, parseInt(cy.harvestWeeks) || 8);
    if (!cy.startDate) cy.startDate = '2027-03-15';
    if (!cy.endDate) cy.endDate = addWeeksToDate(cy.startDate, cy.harvestWeeks);
  });
}

const TEAMS = ['Squadra A (Alb/IT)', 'Squadra B (Rum/IT)', 'Squadra C (IT)', 'Squadra D (Ara/IT)'];

// Dataset iniziale per i 10 prodotti agricoli dell'azienda (sincronizzato con dati_azienda_agriagent.json)
const DEFAULT_HARVESTS = [
  {
    id: 'fragole', name: 'Fragole', icon: '🍓', color: '#FB7185',
    planting: { method: 'piantina', bedType: 'baule', rowCm: 120, plantCm: 30, rowsPerBed: 2, yieldVal: 0.7, plantDate: '2026-09-15' },
    harvestContainer: 'Cartone', harvestContainerWeight: 5.0,
    saleContainer: 'Cartone', saleContainerWeight: 5.0,
    salePackage: 'Vaschetta 500 g', salePackageWeight: 0.50,
    container: 'Cartone', unitWeight: 5.0, salePack: 'Vaschetta 500 g', priceKg: 4.50,
    startDate: '2026-11-05', endDate: '2026-12-28',
    fields: [
      { fieldId: 'ff_1795627611746', name: 'Campo 1', type: 'Serra / Tunnel', sqm: 12000, team: 'Squadra A (Alb/IT)', unitsToday: 0 }
    ]
  },
  {
    id: 'fragole_industria', name: 'Fragole per Industria', icon: '🍓', color: '#E11D48',
    planting: { method: 'piantina', bedType: 'baule', rowCm: 120, plantCm: 30, rowsPerBed: 2, yieldVal: 0.85, plantDate: '2026-09-15' },
    harvestContainer: 'Cassone (Bins)', harvestContainerWeight: 25.0,
    saleContainer: 'Cassone (Bins)', saleContainerWeight: 25.0,
    salePackage: 'Sfuso conferimento industria', salePackageWeight: 25.00,
    container: 'Cassone (Bins)', unitWeight: 25.0, salePack: 'Sfuso conferimento industria', priceKg: 1.20,
    startDate: '2026-11-05', endDate: '2026-12-31',
    fields: []
  },
  {
    id: 'datterino', name: 'Pomodoro Datterino / Ciliegino', icon: '🍅', color: '#EF4444',
    planting: { method: 'piantina', bedType: 'baule', rowCm: 180, plantCm: 30, rowsPerBed: 2, yieldVal: 3.5, plantDate: '2026-08-20' },
    harvestContainer: 'Cassa', harvestContainerWeight: 5.0,
    saleContainer: 'Cassetta / Cartone', saleContainerWeight: 5.0,
    salePackage: 'Cestino 500 g', salePackageWeight: 0.50,
    container: 'Cassa', unitWeight: 5.0, salePack: 'Cestino 500 g', priceKg: 1.80,
    startDate: '2026-10-20', endDate: '2026-12-15',
    fields: []
  },
  {
    id: 'pomodoro_normale', name: 'Pomodoro Normale / da Tavola', icon: '🍅', color: '#F97316',
    planting: { method: 'piantina', bedType: 'baule', rowCm: 180, plantCm: 30, rowsPerBed: 2, yieldVal: 4.0, plantDate: '2026-08-10' },
    harvestContainer: 'Cassa', harvestContainerWeight: 20.0,
    saleContainer: 'Cassetta', saleContainerWeight: 10.0,
    salePackage: 'Alveolo / Strato', salePackageWeight: 1.00,
    container: 'Cassa', unitWeight: 20.0, salePack: 'Alveolo / Strato', priceKg: 1.40,
    startDate: '2026-10-15', endDate: '2026-11-30',
    fields: []
  },
  {
    id: 'pomodoro_industria', name: 'Pomodoro da Industria', icon: '🥫', color: '#DC2626',
    planting: { method: 'piantina', bedType: 'baule', rowCm: 180, plantCm: 30, rowsPerBed: 2, yieldVal: 2.8, plantDate: '2026-05-15' },
    harvestContainer: 'Cassone (Bins)', harvestContainerWeight: 25.0,
    saleContainer: 'Cassone (Bins)', saleContainerWeight: 25.0,
    salePackage: 'Sfuso conferimento', salePackageWeight: 25.00,
    container: 'Cassone (Bins)', unitWeight: 25.0, salePack: 'Sfuso conferimento', priceKg: 0.22,
    startDate: '2026-08-10', endDate: '2026-10-25',
    fields: []
  },
  {
    id: 'finocchi', name: 'Finocchi', icon: '🥬', color: '#10B981',
    planting: { method: 'piantina', bedType: 'baule', rowCm: 100, plantCm: 25, rowsPerBed: 1, yieldVal: 0.9, plantDate: '2026-09-01' },
    harvestContainer: 'Cassone (Bins)', harvestContainerWeight: 35.0,
    saleContainer: 'Cassetta', saleContainerWeight: 5.0,
    salePackage: 'Bauletto / Sfuso', salePackageWeight: 1.00,
    container: 'Cassone (Bins)', unitWeight: 35.0, salePack: 'Bauletto / Sfuso', priceKg: 1.10,
    startDate: '2026-11-01', endDate: '2027-01-20',
    fields: []
  },
  {
    id: 'fagiolini', name: 'Fagiolini', icon: '🌱', color: '#22C55E',
    planting: { method: 'seme', bedType: 'fila', rowCm: 50, plantCm: 10, rowsPerBed: 1, seedKg1000: 1.5, yieldVal: 1.4, plantDate: '2026-09-10' },
    harvestContainer: 'Cassa', harvestContainerWeight: 5.0,
    saleContainer: 'Cartone', saleContainerWeight: 4.0,
    salePackage: 'Vaschetta 500 g', salePackageWeight: 0.50,
    container: 'Cassa', unitWeight: 5.0, salePack: 'Vaschetta 500 g', priceKg: 2.80,
    startDate: '2026-11-10', endDate: '2026-12-10',
    fields: []
  },
  {
    id: 'piselli', name: 'Piselli', icon: '🌱', color: '#38BDF8',
    planting: { method: 'seme', bedType: 'fila', rowCm: 45, plantCm: 8, rowsPerBed: 1, seedKg1000: 8.0, yieldVal: 1.1, plantDate: '2026-09-25' },
    harvestContainer: 'Cassa', harvestContainerWeight: 10.0,
    saleContainer: 'Cassetta', saleContainerWeight: 5.0,
    salePackage: 'Vaschetta / Busta 500 g', salePackageWeight: 0.50,
    container: 'Cassa', unitWeight: 10.0, salePack: 'Vaschetta / Busta 500 g', priceKg: 2.60,
    startDate: '2026-11-28', endDate: '2026-12-30',
    fields: []
  },
  {
    id: 'melanzane', name: 'Melanzane', icon: '🍆', color: '#A78BFA',
    planting: { method: 'piantina', bedType: 'baule', rowCm: 120, plantCm: 50, rowsPerBed: 1, yieldVal: 5.0, plantDate: '2026-08-05' },
    harvestContainer: 'Cassa', harvestContainerWeight: 20.0,
    saleContainer: 'Cassetta', saleContainerWeight: 10.0,
    salePackage: 'Alveolo / Strato', salePackageWeight: 1.00,
    container: 'Cassa', unitWeight: 20.0, salePack: 'Alveolo / Strato', priceKg: 1.30,
    startDate: '2026-10-25', endDate: '2026-12-08',
    fields: []
  },
  {
    id: 'zucchine', name: 'Zucchine', icon: '🥒', color: '#2DD4BF',
    planting: { method: 'piantina', bedType: 'baule', rowCm: 120, plantCm: 80, rowsPerBed: 1, yieldVal: 3.2, plantDate: '2026-09-05' },
    harvestContainer: 'Cassa', harvestContainerWeight: 10.0,
    saleContainer: 'Cassetta', saleContainerWeight: 5.0,
    salePackage: 'Vassoio filmato 1 kg', salePackageWeight: 1.00,
    container: 'Cassa', unitWeight: 10.0, salePack: 'Vassoio filmato 1 kg', priceKg: 1.50,
    startDate: '2026-11-02', endDate: '2026-12-18',
    fields: []
  },
  {
    id: 'peperoni', name: 'Peperoni', icon: '🫑', color: '#F59E0B',
    planting: { method: 'piantina', bedType: 'baule', rowCm: 120, plantCm: 40, rowsPerBed: 1, yieldVal: 4.2, plantDate: '2026-08-12' },
    harvestContainer: 'Cassa', harvestContainerWeight: 20.0,
    saleContainer: 'Cassetta', saleContainerWeight: 10.0,
    salePackage: 'Tricolore Flowpack 1 kg', salePackageWeight: 1.00,
    container: 'Cassa', unitWeight: 20.0, salePack: 'Tricolore Flowpack 1 kg', priceKg: 1.40,
    startDate: '2026-10-28', endDate: '2026-12-05',
    fields: []
  }
];

const CROP_PACKAGING_DEFAULTS = {
  'fragole': { harvestContainer: 'Cartone', harvestContainerWeight: 5.0, saleContainer: 'Cartone', saleContainerWeight: 5.0, salePackage: 'Vaschetta 500 g', salePackageWeight: 0.50, priceKg: 4.50 },
  'fragole_industria': { harvestContainer: 'Cassone (Bins)', harvestContainerWeight: 25.0, saleContainer: 'Cassone (Bins)', saleContainerWeight: 25.0, salePackage: 'Sfuso conferimento industria', salePackageWeight: 25.00, priceKg: 1.20 },
  'datterino': { harvestContainer: 'Cassa', harvestContainerWeight: 5.0, saleContainer: 'Cassetta / Cartone', saleContainerWeight: 5.0, salePackage: 'Cestino 500 g', salePackageWeight: 0.50, priceKg: 1.80 },
  'pomodoro_normale': { harvestContainer: 'Cassa', harvestContainerWeight: 20.0, saleContainer: 'Cassetta', saleContainerWeight: 10.0, salePackage: 'Alveolo / Strato', salePackageWeight: 1.00, priceKg: 1.40 },
  'pomodoro_industria': { harvestContainer: 'Cassone (Bins)', harvestContainerWeight: 25.0, saleContainer: 'Cassone (Bins)', saleContainerWeight: 25.0, salePackage: 'Sfuso conferimento', salePackageWeight: 25.00, priceKg: 0.22 },
  'finocchi': { harvestContainer: 'Cassone (Bins)', harvestContainerWeight: 35.0, saleContainer: 'Cassetta', saleContainerWeight: 5.0, salePackage: 'Bauletto / Sfuso', salePackageWeight: 1.00, priceKg: 1.10 },
  'fagiolini': { harvestContainer: 'Cassa', harvestContainerWeight: 5.0, saleContainer: 'Cartone', saleContainerWeight: 4.0, salePackage: 'Vaschetta 500 g', salePackageWeight: 0.50, priceKg: 2.80 },
  'piselli': { harvestContainer: 'Cassa', harvestContainerWeight: 10.0, saleContainer: 'Cassetta', saleContainerWeight: 5.0, salePackage: 'Vaschetta / Busta 500 g', salePackageWeight: 0.50, priceKg: 2.60 },
  'melanzane': { harvestContainer: 'Cassa', harvestContainerWeight: 20.0, saleContainer: 'Cassetta', saleContainerWeight: 10.0, salePackage: 'Alveolo / Strato', salePackageWeight: 1.00, priceKg: 1.30 },
  'zucchine': { harvestContainer: 'Cassa', harvestContainerWeight: 10.0, saleContainer: 'Cassetta', saleContainerWeight: 5.0, salePackage: 'Vassoio filmato 1 kg', salePackageWeight: 1.00, priceKg: 1.50 },
  'peperoni': { harvestContainer: 'Cassa', harvestContainerWeight: 20.0, saleContainer: 'Cassetta', saleContainerWeight: 10.0, salePackage: 'Tricolore Flowpack 1 kg', salePackageWeight: 1.00, priceKg: 1.40 }
};

function addWeeksToDate(dateStr, weeks) {
  if (!dateStr) return '';
  const parts = String(dateStr).split('-').map(Number);
  if (parts.length !== 3 || isNaN(parts[0]) || isNaN(parts[1]) || isNaN(parts[2])) return dateStr;
  const dt = new Date(parts[0], parts[1] - 1, parts[2]);
  dt.setDate(dt.getDate() + (Number(weeks) || 1) * 7);
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function formatDateIt(dateStr) {
  if (!dateStr) return '—';
  const parts = String(dateStr).split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function ensureCropPackagingParams(c) {
  const d = CROP_PACKAGING_DEFAULTS[c.id] || {
    harvestContainer: c.container || 'Cassetta',
    harvestContainerWeight: c.unitWeight || 10,
    saleContainer: 'Cassetta',
    saleContainerWeight: c.unitWeight || 10,
    salePackage: c.salePack || 'Sfuso',
    salePackageWeight: 1.0,
    priceKg: c.priceKg || 1.50
  };

  if (!c.harvestContainer) c.harvestContainer = d.harvestContainer;
  if (!c.harvestContainerWeight) c.harvestContainerWeight = Number(d.harvestContainerWeight);
  if (!c.saleContainer) c.saleContainer = d.saleContainer;
  if (!c.saleContainerWeight) c.saleContainerWeight = Number(d.saleContainerWeight);
  if (!c.salePackage) c.salePackage = d.salePackage;
  if (!c.salePackageWeight) c.salePackageWeight = Number(d.salePackageWeight);

  // Sincronizza i campi legacy
  c.container = c.harvestContainer;
  c.unitWeight = c.harvestContainerWeight;
  c.salePack = c.salePackage;
  if (!c.priceKg) c.priceKg = d.priceKg;

  // Inizializza periodo di raccolta se non presente
  if (!c.harvestWeeks) {
    if (c.startDate && c.endDate) {
      const s = new Date(c.startDate + 'T00:00:00');
      const e = new Date(c.endDate + 'T00:00:00');
      c.harvestWeeks = Math.max(1, Math.round((e - s) / (7 * 86400000)));
    } else {
      c.harvestWeeks = 8;
    }
  }
  if (!c.startDate) {
    c.startDate = (c.planting && c.planting.plantDate) ? c.planting.plantDate : '2026-09-15';
  }
  if (!c.endDate && c.startDate) {
    c.endDate = addWeeksToDate(c.startDate, c.harvestWeeks);
  }
}

// Stato Globale dell'Applicazione
let farmFields = loadFarmFields();
let harvests = loadHarvests();
window.farmFields = farmFields;
window.harvests = harvests;
syncAssignedFieldsWithRegistry();

let activeCropFilter = 'all';
let activePlantingFilter = 'all';
let calYear = 2026;
let calMonth = 10; // 0-indexed: 10 = Novembre
let selectedCalDate = '2026-11-25';

let hasExistingLocalEdits = false;
const JSON_API_URL = (window.location.protocol === 'file:') ? 'http://127.0.0.1:8090/api/state' : '/api/state';
let jsonFileHandle = null;
let serverSyncAvailable = false;
let dismissedAlerts = [];
let trucksState = { t1: 'done', t2: 'transit', t3: 'prep' };
let hasUnsavedChanges = false;

function loadFarmFields() {
  try {
    const raw = localStorage.getItem(STORAGE_FIELDS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        hasExistingLocalEdits = true;
        parsed.forEach(ff => {
          ensureFieldDimensions(ff);
          ensureFieldHarvestCycles(ff);
        });
        return parsed;
      }
    }
  } catch (e) {}
  const list = JSON.parse(JSON.stringify(DEFAULT_FARM_FIELDS));
  list.forEach(ff => {
    ensureFieldDimensions(ff);
    ensureFieldHarvestCycles(ff);
  });
  return list;
}

function loadHarvests() {
  const defaultsById = new Map(DEFAULT_HARVESTS.map(d => [d.id, d]));
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        hasExistingLocalEdits = true;
        parsed.forEach(c => {
          if (!c.planting && defaultsById.has(c.id)) {
            c.planting = JSON.parse(JSON.stringify(defaultsById.get(c.id).planting));
          }
          ensureCropPackagingParams(c);
        });
        return parsed;
      }
    }
  } catch (e) {}
  const list = JSON.parse(JSON.stringify(DEFAULT_HARVESTS));
  list.forEach(ensureCropPackagingParams);
  return list;
}

function markUnsavedChanges() {
  hasUnsavedChanges = true;
  updateSaveButtonsUI();
}

function updateSaveButtonsUI() {
  const saveBtns = document.querySelectorAll('.btn-save-main');
  const floatingBar = document.getElementById('unsavedFloatingBar');
  const statusEl = document.getElementById('jsonSyncStatus');

  if (hasUnsavedChanges) {
    saveBtns.forEach(btn => {
      btn.classList.add('has-changes');
      btn.classList.remove('saved-success');
      btn.innerHTML = '💾 <strong>Salva Modifiche</strong> <span style="font-size:10px; padding:2px 5px; background:rgba(0,0,0,0.3); border-radius:4px; margin-left:3px;">● Non salvate</span>';
    });
    if (floatingBar) floatingBar.style.display = 'flex';
    if (statusEl) {
      statusEl.innerHTML = `<span style="color:var(--amber); font-weight:800;">🟡 Modifiche in Sospeso</span><br/><span style="font-size:10.5px;">Clicca su <strong>💾 Salva Modifiche</strong> (o premi Ctrl+S) per confermare.</span>`;
    }
  } else {
    saveBtns.forEach(btn => {
      btn.classList.remove('has-changes');
      btn.innerHTML = '💾 Salva Modifiche';
    });
    if (floatingBar) floatingBar.style.display = 'none';
  }
}

async function manualSaveState() {
  if (typeof flushActiveCardInputs === 'function') {
    flushActiveCardInputs();
  }

  const nowIso = new Date().toISOString();
  const nowTimeStr = new Date().toLocaleTimeString('it-IT');

  // 1. Memorizza in LocalStorage come archivio principale persistente
  try {
    localStorage.setItem(STORAGE_FIELDS_KEY, JSON.stringify(farmFields));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(harvests));
    localStorage.setItem(STORAGE_TIMESTAMP_KEY, nowIso);
    if (typeof getMagazzinoSetupObj === 'function') {
      localStorage.setItem(STORAGE_MAGAZZINO_SETUP_KEY, JSON.stringify(getMagazzinoSetupObj()));
    } else if (window.magazzinoSetup) {
      localStorage.setItem(STORAGE_MAGAZZINO_SETUP_KEY, JSON.stringify(window.magazzinoSetup));
    }
  } catch (e) {
    console.error('Errore salvataggio localStorage:', e);
  }

  hasUnsavedChanges = false;
  updateSaveButtonsUI();

  // 2. Feedback visivo immediato su tutti i pulsanti di salvataggio
  const saveBtns = document.querySelectorAll('.btn-save-main');
  saveBtns.forEach(btn => {
    btn.classList.remove('has-changes');
    btn.classList.add('saved-success');
    btn.innerHTML = '✅ Modifiche Salvate!';
  });
  const floatingBar = document.getElementById('unsavedFloatingBar');
  if (floatingBar) floatingBar.style.display = 'none';

  // 3. Persistenza sincrona su disco (server_agriagent.py e File System API)
  await persistToJsonTargets();

  showToast('Parametri e dati salvati con successo!');

  // Ricarica coerente di tutti i settori con i nuovi dati memorizzati
  renderAll();

  setTimeout(() => {
    saveBtns.forEach(btn => {
      btn.classList.remove('saved-success');
      btn.innerHTML = '💾 Salva Modifiche';
    });
    updateSaveButtonsUI();
  }, 2500);
}

function buildFullJsonPayload() {
  return {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    refDate: getRefDate(),
    companyProfile: (typeof getCompanyProfileObj === 'function') ? getCompanyProfileObj() : null,
    farmFields,
    harvests,
    dismissedAlerts,
    trucks: trucksState,
    telegramBots: window.telegramBots || null,
    lottiRaccolto: window.lottiRaccolto || [],
    pesateMagazzino: window.pesateMagazzino || [],
    lavorazioniMagazzino: window.lavorazioniMagazzino || [],
    spedizioniLive: window.spedizioniLive || [],
    packagingTypesConfig: window.packagingTypesConfig || [],
    clientiAnagrafica: window.clientiAnagrafica || [],
    prodottiRaccoltoConfig: window.prodottiRaccoltoConfig || [],
    frigoProductsConfig: window.frigoProductsConfig || [],
    telegramFeed: window.telegramFeed || [],
    personale: (typeof getPersonaleList === 'function') ? getPersonaleList() : (window.personale || []),
    magazzinoSetup: (typeof getMagazzinoSetupObj === 'function') ? getMagazzinoSetupObj() : (window.magazzinoSetup || null)
  };
}

function updateJsonStatusUI(mode, timeStr) {
  const el = document.getElementById('jsonSyncStatus');
  if (!el) return;
  if (hasUnsavedChanges) {
    el.innerHTML = `<span style="color:var(--amber); font-weight:800;">🟡 Modifiche in Sospeso</span><br/><span style="font-size:10.5px;">Premi <strong>💾 Salva Modifiche</strong> per registrare su file e browser.</span>`;
    return;
  }
  if (mode === 'server') {
    el.innerHTML = `<span style="color:var(--green); font-weight:800;">🟢 Salvato su File JSON</span><br/>File: <code>parametri_piantumazione.json</code><br/><span style="font-size:10.5px;">Ultimo salvataggio: ${timeStr}</span>`;
  } else if (mode === 'handle') {
    el.innerHTML = `<span style="color:var(--teal); font-weight:800;">🟢 Scrittura Diretta Disco</span><br/>File collegato: <code>${jsonFileHandle ? jsonFileHandle.name : 'JSON'}</code><br/><span style="font-size:10.5px;">Salvato alle ${timeStr}</span>`;
  } else {
    el.innerHTML = `<span style="color:var(--teal); font-weight:800;">🟢 Salvato nel Browser</span><br/><span style="font-size:10.5px;">Ultimo salvataggio: ${timeStr}</span>`;
  }
}

function buildPlantingParamsPayload() {
  const prodotti = {};
  harvests.forEach(c => {
    ensureCropPackagingParams(c);
    const p = getPlantingObj(c);
    const vincoli = {};
    if (isTransplantOnly(c)) vincoli.metodoFisso = 'piantina';
    if (isSeedOnly(c)) vincoli.metodoFisso = 'seme';
    if (isBauleOnly(c)) vincoli.sistemazioneFissa = 'baule';
    const periodObj = computeCropHarvestPeriod(c);
    prodotti[c.id] = {
      id: c.id,
      name: c.name,
      icon: c.icon,
      vincoli,
      periodoRaccolta: {
        startDate: periodObj.startDate,
        durataSettimane: periodObj.weeks,
        endDate: periodObj.endDate,
        totaleGiorni: periodObj.days,
        descrizione: periodObj.label
      },
      piantumazione: p,
      raccoltaEVendita: {
        harvestContainer: c.harvestContainer || c.container,
        harvestContainerWeight: c.harvestContainerWeight || c.unitWeight,
        saleContainer: c.saleContainer || 'Cassetta',
        saleContainerWeight: c.saleContainerWeight || c.unitWeight,
        salePackage: c.salePackage || c.salePack,
        salePackageWeight: c.salePackageWeight || 1.0,
        container: c.harvestContainer || c.container,
        unitWeight: c.harvestContainerWeight || c.unitWeight,
        salePack: c.salePackage || c.salePack,
        priceKg: c.priceKg
      }
    };
  });
  return {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    prodotti
  };
}

function downloadPlantingParamsJson() {
  const payload = buildPlantingParamsPayload();
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'parametri_piantumazione.json';
  a.click();
  URL.revokeObjectURL(a.href);
  showToast('Scaricato parametri_piantumazione.json aggiornato.');
}

function importPlantingParamsFromFile(inputEl) {
  const file = inputEl.files && inputEl.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (parsed && parsed.prodotti && typeof parsed.prodotti === 'object') {
        harvests.forEach(c => {
          const entry = parsed.prodotti[c.id];
          if (entry) {
            if (entry.piantumazione) c.planting = entry.piantumazione;
            if (entry.raccoltaEVendita) {
              const rev = entry.raccoltaEVendita;
              c.harvestContainer = rev.harvestContainer || rev.container || c.harvestContainer;
              c.harvestContainerWeight = rev.harvestContainerWeight || rev.unitWeight || c.harvestContainerWeight;
              c.saleContainer = rev.saleContainer || c.saleContainer;
              c.saleContainerWeight = rev.saleContainerWeight || c.saleContainerWeight;
              c.salePackage = rev.salePackage || rev.salePack || c.salePackage;
              c.salePackageWeight = rev.salePackageWeight || c.salePackageWeight;
              c.container = c.harvestContainer;
              c.unitWeight = c.harvestContainerWeight;
              c.salePack = c.salePackage;
              if (rev.priceKg) c.priceKg = rev.priceKg;
            }
            ensureCropPackagingParams(c);
            getPlantingObj(c);
          }
        });
        saveHarvests();
        renderAll();
        showToast(`Parametri di raccolta & piantumazione importati da "${file.name}"!`);
      }
    } catch (e) {
      showToast('Errore nel caricamento di parametri_piantumazione.json.');
    }
  };
  reader.readAsText(file, 'utf-8');
  inputEl.value = '';
}

async function persistToJsonTargets() {
  const payload = buildFullJsonPayload();
  const nowTime = new Date().toLocaleTimeString('it-IT');

  // 1. Tentativo scrittura automatica sul server locale
  try {
    const res = await fetch(JSON_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      serverSyncAvailable = true;
      try {
        const jsonResp = await res.json();
        if (jsonResp && jsonResp.updatedAt) {
          localStorage.setItem(STORAGE_TIMESTAMP_KEY, jsonResp.updatedAt);
        }
      } catch (e) {}
      updateJsonStatusUI('server', nowTime);
      return;
    }
  } catch (e) {
    serverSyncAvailable = false;
  }

  // 2. Scrittura diretta tramite File System Access API
  if (jsonFileHandle) {
    try {
      const writable = await jsonFileHandle.createWritable();
      await writable.write(JSON.stringify(payload, null, 2));
      await writable.close();
      updateJsonStatusUI('handle', nowTime);
      return;
    } catch (e) {}
  }

  updateJsonStatusUI('local', nowTime);
}

async function connectLocalJsonFile() {
  if (!window.showSaveFilePicker) {
    downloadJsonSnapshot();
    return;
  }
  try {
    jsonFileHandle = await window.showSaveFilePicker({
      suggestedName: 'dati_azienda_agriagent.json',
      types: [{ description: 'File JSON AiGrario', accept: { 'application/json': ['.json'] } }]
    });
    await persistToJsonTargets();
    showToast('File JSON collegato! Tutte le modifiche verranno scritte automaticamente nel file.');
  } catch (e) {}
}

function downloadJsonSnapshot() {
  const payload = buildFullJsonPayload();
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'dati_azienda_agriagent.json';
  a.click();
  URL.revokeObjectURL(a.href);
  showToast('Scaricato dati_azienda_agriagent.json aggiornato.');
}

function applyLoadedState(data) {
  if (!data || typeof data !== 'object') return false;

  // Isolamento multi-azienda: se cambia aziendaId, svuota cache localStorage dell'azienda precedente
  if (data.aziendaId) {
    try {
      const prevAz = localStorage.getItem('aigrario_active_azienda_id');
      if (prevAz && prevAz !== data.aziendaId) {
        localStorage.removeItem(STORAGE_FIELDS_KEY);
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem('agriagent_company_profile_v1');
        localStorage.removeItem('agri_personale');
        localStorage.removeItem('agri_lotti_raccolto');
        localStorage.removeItem(STORAGE_MAGAZZINO_SETUP_KEY);
      }
      localStorage.setItem('aigrario_active_azienda_id', data.aziendaId);
    } catch (e) {}
  }

  if (data.companyProfile && typeof data.companyProfile === 'object') {
    try {
      localStorage.setItem('agriagent_company_profile_v1', JSON.stringify(data.companyProfile));
      if (typeof companyProfile !== 'undefined') companyProfile = data.companyProfile;
    } catch (e) {}
    if (typeof updateSidebarCompanyName === 'function') updateSidebarCompanyName();
  }
  if (Array.isArray(data.farmFields)) {
    farmFields = data.farmFields;
    window.farmFields = farmFields;
    farmFields.forEach(ff => {
      ensureFieldDimensions(ff);
      ensureFieldHarvestCycles(ff);
    });
  }
  if (Array.isArray(data.harvests)) {
    harvests = data.harvests;
    window.harvests = harvests;
    harvests.forEach(ensureCropPackagingParams);
  }
  if (Array.isArray(data.lottiRaccolto)) {
    window.lottiRaccolto = data.lottiRaccolto;
    try {
      localStorage.setItem('agri_lotti_raccolto', JSON.stringify(data.lottiRaccolto));
    } catch (e) {}
  }
  if (Array.isArray(data.pesateMagazzino)) {
    window.pesateMagazzino = data.pesateMagazzino;
  }
  if (Array.isArray(data.lavorazioniMagazzino)) {
    window.lavorazioniMagazzino = data.lavorazioniMagazzino;
  }
  if (data.frigoRettifiche && typeof data.frigoRettifiche === 'object') {
    window.frigoRettifiche = data.frigoRettifiche;
  }
  if (Array.isArray(data.spedizioniLive)) {
    window.spedizioniLive = data.spedizioniLive;
    if (typeof renderLiveSpedizioniFromMagazzino === 'function') {
      renderLiveSpedizioniFromMagazzino();
    }
  }
  if (Array.isArray(data.packagingTypesConfig)) {
    window.packagingTypesConfig = data.packagingTypesConfig;
  }
  if (Array.isArray(data.clientiAnagrafica)) {
    window.clientiAnagrafica = data.clientiAnagrafica;
    try { localStorage.setItem('agri_clienti_anagrafica', JSON.stringify(data.clientiAnagrafica)); } catch (e) {}
    if (typeof updateClientiSetupBadge === 'function') updateClientiSetupBadge();
  }
  if (Array.isArray(data.prodottiRaccoltoConfig)) {
    window.prodottiRaccoltoConfig = data.prodottiRaccoltoConfig;
  }
  if (Array.isArray(data.frigoProductsConfig)) {
    window.frigoProductsConfig = data.frigoProductsConfig;
  }
  if (typeof updateConfezionamentoSetupBadge === 'function') {
    updateConfezionamentoSetupBadge();
  }
  if (typeof updateProdottiRaccoltoSetupBadge === 'function') {
    updateProdottiRaccoltoSetupBadge();
  }
  if (data.magazzinoSetup && typeof data.magazzinoSetup === 'object') {
    if (typeof applyMagazzinoSetupFromState === 'function') {
      applyMagazzinoSetupFromState(data.magazzinoSetup);
    } else {
      window.magazzinoSetup = data.magazzinoSetup;
      try {
        localStorage.setItem(STORAGE_MAGAZZINO_SETUP_KEY, JSON.stringify(data.magazzinoSetup));
      } catch (e) {}
    }
  }
  if (Array.isArray(data.telegramFeed)) {
    window.telegramFeed = data.telegramFeed;
  }
  if (Array.isArray(data.personale)) {
    window.personale = data.personale;
    try {
      localStorage.setItem('agri_personale', JSON.stringify(data.personale));
    } catch (e) {}
    if (typeof updatePersonaleBadge === 'function') updatePersonaleBadge();
  }
  if (data.refDate) {
    const rIn = document.getElementById('refDateInput');
    if (rIn) rIn.value = data.refDate;
    selectedCalDate = data.refDate;
    const [y, m] = data.refDate.split('-').map(Number);
    if (y && m) { calYear = y; calMonth = m - 1; }
  }
  if (Array.isArray(data.dismissedAlerts)) {
    dismissedAlerts = data.dismissedAlerts;
    dismissedAlerts.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.style.display = 'none';
    });
  }
  if (data.trucks && typeof data.trucks === 'object') {
    trucksState = data.trucks;
    applyTrucksUI();
  }
  if (data.telegramBots && typeof data.telegramBots === 'object') {
    window.telegramBots = data.telegramBots;
    if (typeof updateTelegramBadge === 'function') updateTelegramBadge();
  }
  syncAssignedFieldsWithRegistry();
  try {
    localStorage.setItem(STORAGE_FIELDS_KEY, JSON.stringify(farmFields));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(harvests));
  } catch (e) {}
  if (typeof updateSidebarCompanyName === 'function') updateSidebarCompanyName();
  renderAll();
  if (typeof renderAziendaFatturazioneSection === 'function') renderAziendaFatturazioneSection();
  return true;
}

function importJsonFromFile(inputEl) {
  const file = inputEl.files && inputEl.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (applyLoadedState(parsed)) {
        saveHarvests();
        showToast(`Caricato stato da "${file.name}" e sincronizzato!`);
      }
    } catch (err) {
      showToast('Errore: file JSON non valido.');
    }
  };
  reader.readAsText(file, 'utf-8');
  inputEl.value = '';
}

async function initFromJsonServer() {
  try {
    const res = await fetch(JSON_API_URL, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      serverSyncAvailable = true;

      // Il server restituisce sempre lo stato isolato dell'azienda autenticata (anche se vuoto/nuovo)
      if (data && (Array.isArray(data.farmFields) || Array.isArray(data.harvests) || data.companyProfile || data.isEmptyInitialized)) {
        applyLoadedState(data);
      }
      const t = data.updatedAt ? new Date(data.updatedAt).toLocaleTimeString('it-IT') : new Date().toLocaleTimeString('it-IT');
      updateJsonStatusUI('server', t);
      return;
    }
  } catch (e) {
    serverSyncAvailable = false;
  }
  updateJsonStatusUI('local', 'avvio');
}

function saveHarvests() {
  try {
    localStorage.setItem(STORAGE_FIELDS_KEY, JSON.stringify(farmFields));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(harvests));
    if (typeof getMagazzinoSetupObj === 'function') {
      localStorage.setItem(STORAGE_MAGAZZINO_SETUP_KEY, JSON.stringify(getMagazzinoSetupObj()));
    } else if (window.magazzinoSetup) {
      localStorage.setItem(STORAGE_MAGAZZINO_SETUP_KEY, JSON.stringify(window.magazzinoSetup));
    }
  } catch (e) {}
  persistToJsonTargets();
}

// Mantiene sempre allineati Nome, Tipologia e Metratura dei campi assegnati ai prodotti con l'Anagrafica Campi Azienda e sincronizza i cicli colturali
function syncAssignedFieldsWithRegistry() {
  if (!Array.isArray(farmFields) || !Array.isArray(harvests)) return;
  const byId = new Map(farmFields.map(ff => [ff.id, ff]));

  farmFields.forEach(ff => {
    ensureFieldDimensions(ff);
    ensureFieldHarvestCycles(ff);
    if (ff.harvestCycles.length === 0) {
      harvests.forEach(c => {
        const found = (c.fields || []).find(f => f.fieldId === ff.id);
        if (found) {
          const sDate = c.startDate || '2027-03-15';
          const w = Math.max(1, parseInt(c.harvestWeeks) || 8);
          ff.harvestCycles.push({
            id: 'cy_' + ff.id + '_' + c.id,
            cropId: c.id,
            startDate: sDate,
            harvestWeeks: w,
            endDate: c.endDate || addWeeksToDate(sDate, w),
            notes: ''
          });
        }
      });
    }
  });

  // Re-indicizza c.fields per ciascun prodotto in harvests in base ai cicli dei campi
  harvests.forEach(c => {
    c.fields = [];
  });

  farmFields.forEach(ff => {
    (ff.harvestCycles || []).forEach(cy => {
      const crop = harvests.find(c => c.id === cy.cropId);
      if (crop) {
        crop.fields.push({
          fieldId: ff.id,
          name: ff.name,
          type: ff.type || 'Pieno Campo',
          sqm: ff.sqm,
          cycleId: cy.id,
          startDate: cy.startDate,
          harvestWeeks: cy.harvestWeeks,
          endDate: cy.endDate
        });
      }
    });
  });
}

function resetCropsData() {
  farmFields = JSON.parse(JSON.stringify(DEFAULT_FARM_FIELDS));
  harvests = JSON.parse(JSON.stringify(DEFAULT_HARVESTS));
  window.farmFields = farmFields;
  window.harvests = harvests;
  dismissedAlerts = [];
  trucksState = { t1: 'done', t2: 'transit', t3: 'prep' };
  ['mag-alert-1', 'comm-alert-1'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'flex';
  });
  const rIn = document.getElementById('refDateInput');
  if (rIn) rIn.value = '2026-11-25';
  selectedCalDate = '2026-11-25';
  calYear = 2026;
  calMonth = 10;
  applyTrucksUI();
  saveHarvests();
  renderAll();
  showToast('Dati ripristinati ai valori iniziali e salvati nel file JSON.');
}

// Rendering KPI Generali Superiori
function renderTopKpis() {
  const usedFieldIds = new Set();
  let totalPlannedCycles = 0;
  let plannedFieldsSqm = 0;
  let totalFarmSqm = 0;
  let totalPredKg = 0;
  let totalPredUnits = 0;
  let totalPredVal = 0;

  farmFields.forEach(ff => {
    ensureFieldDimensions(ff);
    ensureFieldHarvestCycles(ff);
    const s = Number(ff.sqm) || 0;
    totalFarmSqm += s;

    const cycles = ff.harvestCycles || [];
    if (cycles.length > 0) {
      usedFieldIds.add(ff.id);
      plannedFieldsSqm += s;
      totalPlannedCycles += cycles.length;

      cycles.forEach(cy => {
        const crop = harvests.find(c => c.id === cy.cropId);
        if (crop) {
          const pred = computePlantingStats(crop, s);
          totalPredKg += pred.estKg;
          totalPredUnits += pred.estHarvestUnits || pred.estUnits;
          totalPredVal += pred.estRevenue;
        }
      });
    }
  });

  const plannedCount = usedFieldIds.size;
  const freeSqm = Math.max(0, totalFarmSqm - plannedFieldsSqm);

  const nbc = document.getElementById('navBadgeCrops');
  if (nbc) nbc.textContent = `${plannedCount} / ${farmFields.length} campi (${totalPlannedCycles} cicli)`;
  const nba = document.getElementById('navBadgeActive');
  if (nba) nba.textContent = `${totalPlannedCycles} raccolti`;

  const kActive = document.getElementById('kpiActiveHarvests');
  if (kActive) kActive.textContent = `${plannedCount} / ${farmFields.length}`;
  const kSub = document.getElementById('kpiActiveSub');
  if (kSub) kSub.textContent = `${totalPlannedCycles} raccolti complessivi nell'anno`;

  const kFields = document.getElementById('kpiTotalFields');
  if (kFields) kFields.textContent = `${(plannedFieldsSqm / 10000).toFixed(2).replace('.', ',')} ha`;
  const kSurf = document.getElementById('kpiTotalSurface');
  if (kSurf) kSurf.textContent = `${plannedFieldsSqm.toLocaleString('it-IT')} m² impegnati (${(freeSqm / 10000).toFixed(2).replace('.', ',')} ha liberi)`;

  const kKg = document.getElementById('kpiDailyKg');
  if (kKg) kKg.textContent = `${(totalPredKg / 100).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} Q.li`;
  const kUnits = document.getElementById('kpiDailyUnits');
  if (kUnits) kUnits.textContent = `${totalPredKg.toLocaleString('it-IT')} kg da parametri piantumazione`;

  const kVal = document.getElementById('kpiDailyValue');
  if (kVal) kVal.textContent = `${totalPredUnits.toLocaleString('it-IT')} colli`;

  // Badge Schede Setup Azienda
  const sbC = document.getElementById('setupBadge_campi');
  if (sbC) sbC.textContent = `${farmFields.length} campi`;
  const sbP = document.getElementById('setupBadge_piantumazione');
  if (sbP) sbP.textContent = `${harvests.length} schede`;
  const sbR = document.getElementById('setupBadge_raccolti');
  if (sbR) sbR.textContent = `${totalPlannedCycles} raccolti`;
}

// Navigazione Setup Azienda (Hub 3 Bottoni & Schede Dedicate)
let activeSetupTab = 'hub';

function openSetupHub() {
  activeSetupTab = 'hub';
  try {
    localStorage.setItem('agriagent_setup_active_tab', 'hub');
  } catch (e) {}

  const hubView = document.getElementById('setupHubView');
  const detailView = document.getElementById('setupDetailView');
  if (hubView) hubView.style.display = 'block';
  if (detailView) detailView.style.display = 'none';

  // Gestione Header: Nascondi Torna a Setup Azienda e ripristina titolo
  const backBtn = document.getElementById('setupHeaderBackBtn');
  if (backBtn) backBtn.style.display = 'none';
  const title = document.getElementById('setupHeaderTitle');
  if (title) title.textContent = '⚙️ Setup Azienda';
  const sub = document.getElementById('setupHeaderSubtitle');
  if (sub) sub.textContent = 'Configura anagrafica campi, contenitori di raccolta, rotazioni, ragione sociale, personale e canali Telegram.';

  ['campi', 'piantumazione', 'raccolti', 'azienda_fatturazione', 'personale', 'telegram'].forEach(id => {
    const el = document.getElementById('setupSub_' + id);
    if (el) el.style.display = 'none';
  });
  if (typeof updatePersonaleBadge === 'function') updatePersonaleBadge();
  if (typeof updateTelegramBadge === 'function') updateTelegramBadge();
  if (typeof window.resetPersonaleRepartoView === 'function') window.resetPersonaleRepartoView();
}
window.openSetupHub = openSetupHub;

function openSetupDedicated(tabId) {
  if (tabId === 'telegram') {
    tabId = 'personale';
  }
  if (!['campi', 'piantumazione', 'raccolti', 'azienda_fatturazione', 'personale', 'confezionamento', 'prodotti_raccolto', 'clienti'].includes(tabId)) {
    tabId = 'campi';
  }
  activeSetupTab = tabId;
  try {
    localStorage.setItem('agriagent_setup_active_tab', tabId);
  } catch (e) {}

  const hubView = document.getElementById('setupHubView');
  const detailView = document.getElementById('setupDetailView');
  if (hubView) hubView.style.display = 'none';
  if (detailView) detailView.style.display = 'block';

  // Gestione Header: Mostra in alto a sinistra Torna a Setup Azienda e imposta titolo della scheda
  const backBtn = document.getElementById('setupHeaderBackBtn');
  if (backBtn) backBtn.style.display = 'inline-flex';
  const title = document.getElementById('setupHeaderTitle');
  const sub = document.getElementById('setupHeaderSubtitle');
  if (sub) sub.textContent = '';

  if (tabId === 'campi') {
    if (title) title.textContent = '🗺️ Campi in Raccolta';
    if (sub) sub.textContent = 'Gestisci i campi aziendali, la tipologia, il raccolto destinato e la superficie in metri quadrati.';
  } else if (tabId === 'piantumazione') {
    if (title) title.textContent = '🗃️ Contenitori per la raccolta nei campi';
    if (sub) sub.textContent = 'Imposta per ogni prodotto il contenitore di raccolta, il peso lordo e la durata del raccolto.';
  } else if (tabId === 'raccolti') {
    if (title) title.textContent = '📅 Pianificazione Rotazioni & Raccolti per Singolo Campo';
    if (sub) sub.textContent = 'Organizza la successione dei raccolti per campo con data di inizio, durata e fine stimata.';
  } else if (tabId === 'azienda_fatturazione') {
    if (title) title.textContent = '🏢 Ragione Sociale';
    if (sub) sub.textContent = 'Dati anagrafici, partita IVA, sede legale e coordinate di fatturazione aziendale.';
  } else if (tabId === 'personale') {
    if (title) title.textContent = '👥 Personale & Ruoli Operativi';
    if (sub) sub.textContent = 'Gestisci il personale suddiviso in Campo (Capisquadra), Magazzino (Mulettista e Magazziniere) e Direzione (Titolare e Ragioniere).';
  } else if (tabId === 'telegram') {
    if (title) title.textContent = '📡 Configurazione Canali di Comunicazione';
    if (sub) sub.textContent = 'Collega il canale Telegram Centrale aziendale e i permessi operativi dei collaboratori.';
  } else if (tabId === 'confezionamento') {
    if (title) title.textContent = '🧺 Tipologie di Confezionamento';
    if (sub) sub.textContent = 'Stabilisci per ogni prodotto le tipologie di confezione e il peso netto per calcolare in automatico il raccolto necessario.';
  } else if (tabId === 'prodotti_raccolto') {
    if (title) title.textContent = '🌱 Prodotti in Raccolta';
    if (sub) sub.textContent = 'Definisci e gestisci i prodotti in raccolta destinati alla raccolta aziendale.';
  } else if (tabId === 'clienti') {
    if (title) title.textContent = '🤝 Anagrafica Clienti';
    if (sub) sub.textContent = 'Elenco e anagrafica completa dei clienti da associare agli ordini di lavorazione.';
  }

  ['campi', 'piantumazione', 'raccolti', 'azienda_fatturazione', 'personale', 'confezionamento', 'prodotti_raccolto', 'clienti'].forEach(id => {
    const el = document.getElementById('setupSub_' + id);
    if (el) el.style.display = (id === tabId) ? 'block' : 'none';
  });

  if (tabId === 'campi' && typeof renderFarmFieldsSection === 'function') renderFarmFieldsSection();
  if (tabId === 'piantumazione' && typeof renderPlantingSection === 'function') renderPlantingSection();
  if (tabId === 'raccolti') {
    if (typeof renderFieldTabs === 'function') renderFieldTabs();
    if (typeof renderHarvestCards === 'function') renderHarvestCards();
  }
  if (tabId === 'azienda_fatturazione' && typeof renderAziendaFatturazioneSection === 'function') {
    renderAziendaFatturazioneSection();
  }
  if (tabId === 'personale') {
    if (typeof window.resetPersonaleRepartoView === 'function') {
      window.resetPersonaleRepartoView();
    } else if (typeof chiudiDettaglioReparto === 'function') {
      chiudiDettaglioReparto();
    }
    if (typeof renderTelegramSetupSection === 'function') {
      renderTelegramSetupSection();
    }
    if (typeof renderPersonaleSetupSection === 'function') {
      renderPersonaleSetupSection(true);
    }
  }
  if (tabId === 'confezionamento' && typeof renderConfezionamentoSetupSection === 'function') {
    renderConfezionamentoSetupSection();
  }
  if (tabId === 'prodotti_raccolto' && typeof renderProdottiRaccoltoSetupSection === 'function') {
    renderProdottiRaccoltoSetupSection();
  }
  if (tabId === 'clienti' && typeof renderClientiSetupSection === 'function') {
    renderClientiSetupSection();
  }
}
window.openSetupDedicated = openSetupDedicated;

function handleSetupHeaderBack() {
  if (activeSetupTab === 'personale' && typeof window.isPersonaleRepartoDetailOpen === 'function' && window.isPersonaleRepartoDetailOpen()) {
    if (typeof chiudiDettaglioReparto === 'function') {
      chiudiDettaglioReparto();
      return;
    }
  }
  openSetupHub();
}
window.handleSetupHeaderBack = handleSetupHeaderBack;

function switchSetupTab(subTabId) {
  if (subTabId === 'hub') {
    openSetupHub();
  } else {
    openSetupDedicated(subTabId);
  }
}
window.switchSetupTab = switchSetupTab;

// Navigazione Settori & Azioni Generali Dashboard
function openSector(sectorId, btn) {
  let subTabToActivate = '';
  let magDirectSection = '';
  if (['campi', 'piantumazione', 'raccolti'].includes(sectorId)) {
    subTabToActivate = sectorId;
    sectorId = 'setup-azienda';
    btn = document.querySelector(`.sector-btn[data-sector="setup-azienda"]`);
  } else if (['magazzino-pesate', 'magazzino-frigo', 'magazzino-lavorazioni'].includes(sectorId)) {
    magDirectSection = sectorId.replace('magazzino-', '');
    btn = btn || document.querySelector(`.sector-btn[data-sector="${sectorId}"]`);
    sectorId = 'magazzino';
  }
  document.querySelectorAll('.sector-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.sector-page').forEach(p => p.classList.remove('active'));
  if (btn) btn.classList.add('active');
  const targetSec = document.getElementById('sector-' + sectorId);
  if (targetSec) targetSec.classList.add('active');

  if (sectorId === 'setup-azienda') {
    if (subTabToActivate) {
      openSetupDedicated(subTabToActivate);
    } else {
      openSetupHub();
    }
  } else if (sectorId === 'magazzino') {
    if (magDirectSection && typeof openMagazzinoSection === 'function') {
      window._magEntryDirect = true;
      window._magFromSetup = false;
      openMagazzinoSection(magDirectSection);
    } else if (typeof openMagazzinoHub === 'function') {
      window._magEntryDirect = false;
      openMagazzinoHub();
    }
    if (typeof fetchLiveTelegramUpdates === 'function') {
      fetchLiveTelegramUpdates().then(() => {
        if (typeof refreshMagazzinoUI === 'function') {
          refreshMagazzinoUI();
        }
      });
    }
  } else if (sectorId === 'spedizioni') {
    if (typeof openSpedizioniOverview === 'function') {
      openSpedizioniOverview();
    } else if (typeof renderSpedizioniPanel === 'function') {
      renderSpedizioniPanel();
    }
  } else if (sectorId === 'spedizioni-pronte') {
    if (typeof fetchOrdiniLavorazioneDB === 'function') {
      fetchOrdiniLavorazioneDB(true);
    }
    if (typeof renderSpedizioniProntePanel === 'function') {
      renderSpedizioniProntePanel();
    }
  } else if (sectorId === 'simulatore-campo') {
    if (typeof resetHarvestFieldsOverview === 'function') {
      resetHarvestFieldsOverview();
    } else if (typeof renderFieldSimulatorSection === 'function') {
      renderFieldSimulatorSection(true);
    }
    if (typeof fetchLiveTelegramUpdates === 'function') {
      fetchLiveTelegramUpdates().then(() => {
        if (typeof renderFieldSimulatorSection === 'function') {
          renderFieldSimulatorSection();
        }
      });
    }
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function openSectorById(sectorId) {
  if (['campi', 'piantumazione', 'raccolti'].includes(sectorId)) {
    const btn = document.querySelector(`.sector-btn[data-sector="setup-azienda"]`);
    openSector('setup-azienda', btn);
    openSetupDedicated(sectorId);
    return;
  }
  if (sectorId === 'magazzino') {
    openSector('magazzino', null);
    return;
  }
  const btn = document.querySelector(`.sector-btn[data-sector="${sectorId}"]`);
  openSector(sectorId, btn);
}

function showToast(msg) {
  const t = document.getElementById('toastBox');
  if (!t) return;
  t.textContent = '✅ ' + msg;
  t.style.display = 'block';
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => { t.style.display = 'none'; }, 3200);
}

function dismissEl(id, msg) {
  const el = document.getElementById(id);
  if (el) el.style.display = 'none';
  if (!dismissedAlerts.includes(id)) dismissedAlerts.push(id);
  saveHarvests();
  showToast(msg);
}

// Master Render Orchestrator
function renderAll() {
  syncAssignedFieldsWithRegistry();
  if (typeof renderFarmFieldsSection === 'function') renderFarmFieldsSection();
  if (typeof renderPlantingSection === 'function') renderPlantingSection();
  renderTopKpis();
  if (typeof renderFieldTabs === 'function') renderFieldTabs();
  if (typeof renderFilterPills === 'function') renderFilterPills();
  if (typeof renderHarvestCards === 'function') renderHarvestCards();
  if (typeof renderFieldSimulatorSection === 'function') renderFieldSimulatorSection();
  if (typeof refreshMagazzinoUI === 'function') refreshMagazzinoUI();
  if (typeof updateTelegramBadge === 'function') updateTelegramBadge();
  if (typeof updateSidebarCompanyName === 'function') updateSidebarCompanyName();
  const savedSub = localStorage.getItem('agriagent_setup_active_tab') || 'hub';
  if (savedSub === 'hub') {
    if (typeof openSetupHub === 'function') openSetupHub();
  } else {
    if (typeof openSetupDedicated === 'function') openSetupDedicated(savedSub);
  }

  // Imposta come pannello iniziale solo al primo avvio pagina: Raccolta nei Campi
  if (!window._initialSectorInitialized) {
    window._initialSectorInitialized = true;
    const btnSimulatore = document.querySelector('.sector-btn[data-sector="simulatore-campo"]');
    if (btnSimulatore && typeof openSector === 'function') {
      openSector('simulatore-campo', btnSimulatore);
    }
  }
}

// Gestione Logout Piattaforma
async function handleLogout() {
  try {
    await fetch('/api/logout', { method: 'POST' });
  } catch (e) {}
  localStorage.removeItem('agriai_token');
  localStorage.removeItem('agriai_master_token');
  localStorage.removeItem('agriai_session');
  localStorage.removeItem('aigrario_active_azienda_id');
  localStorage.removeItem(STORAGE_FIELDS_KEY);
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem('agriagent_company_profile_v1');
  localStorage.removeItem('agri_personale');
  localStorage.removeItem('agri_lotti_raccolto');
  localStorage.removeItem(STORAGE_MAGAZZINO_SETUP_KEY);
  document.cookie = "agriai_session=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;";
  window.location.href = '/login';
}
window.handleLogout = handleLogout;
