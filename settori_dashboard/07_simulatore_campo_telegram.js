/**
 * AgriAi — Dashboard Titolare
 * Modulo: 07_simulatore_campo_telegram.js
 * Settore: 📲 Simulatore Raccolta in Campo & Bot Telegram (sector-simulatore-campo)
 * Descrizione: Simula l'operatività quotidiana degli operai e capisquadra in campo:
 *              - Simulazione temporale con modifica del calendario e della data di oggi
 *              - Rilevamento in tempo reale di quali campi sono attivamente in raccolta alla data scelta
 *              - Scheda dedicata per ciascun campo aziendale
 *              - Parametri, KPI, chat e registri riferiti ESCLUSIVAMENTE al campo selezionato e alla raccolta in corso
 *              - Calcolo immediato del peso teorico in kg e quintali e avanzamento sulla resa stimata
 *              - Simulazione dell'invio via messaggio di testo o nota vocale al Bot Telegram
 *              - Ricezione in tempo reale e parsing AI da parte di AgriAi Bot con ricevuta
 */

const STORAGE_SIM_LOGS_KEY = 'agriagent_sim_harvest_logs_v1';
const STORAGE_TG_CHAT_KEY = 'agriagent_tg_chat_history_v1';
const STORAGE_TG_CONFIG_KEY = 'agriagent_tg_bot_config_v1';
const STORAGE_SIM_DATE_KEY = 'agriagent_sim_current_date_v1';

let simHarvestLogs = loadSimHarvestLogs();
let simTelegramChat = loadSimTelegramChat();
let simRealTelegramConfig = loadRealTelegramConfig();

// Stato temporaneo interfaccia operaio e simulatore
let simState = {
  currentDate: loadSimDate(),
  selectedFieldId: '',
  selectedCycleId: '',
  selectedCropId: '',
  selectedWorker: 'Squadra A (Alb/IT) - Mario Rossi',
  containerCount: 20,
  messageMode: 'text', // 'text' o 'voice'
  logFilter: 'current_field', // 'current_field' o 'all'
  notes: '',
  isVoiceRecording: false,
  isSending: false
};

function loadSimDate() {
  try {
    const saved = localStorage.getItem(STORAGE_SIM_DATE_KEY);
    if (saved && /^\d{4}-\d{2}-\d{2}$/.test(saved)) return saved;
  } catch (e) {}
  // Default data simulata coerente con il piano colturale
  return '2026-11-25';
}

function getSimDate() {
  return simState.currentDate || '2026-11-25';
}

function setSimDate(dateStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return;
  simState.currentDate = dateStr;
  try {
    localStorage.setItem(STORAGE_SIM_DATE_KEY, dateStr);
  } catch (e) {}

  // Sincronizza globalmente con refDate
  const rIn = document.getElementById('refDateInput');
  if (rIn) rIn.value = dateStr;

  // Auto-sincronizza la raccolta in corso del campo aperto
  syncFieldActiveHarvestWithDate();

  renderFieldSimulatorSection();
  showToast(`Data simulazione impostata al ${formatDateItalian(dateStr)}`);
}

function adjustSimDateDays(days) {
  const cur = getSimDate();
  const [y, m, d] = cur.split('-').map(Number);
  const dt = new Date(y, m - 1, d + Number(days));
  const newY = dt.getFullYear();
  const newM = String(dt.getMonth() + 1).padStart(2, '0');
  const newD = String(dt.getDate()).padStart(2, '0');
  setSimDate(`${newY}-${newM}-${newD}`);
}

function setSimDateTodayReal() {
  const dt = new Date();
  const newY = dt.getFullYear();
  const newM = String(dt.getMonth() + 1).padStart(2, '0');
  const newD = String(dt.getDate()).padStart(2, '0');
  setSimDate(`${newY}-${newM}-${newD}`);
}

function formatDateItalian(dateStr) {
  if (!dateStr) return '';
  const parts = String(dateStr).split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

// Determina lo stato della raccolta di un campo alla data specificata
function getFieldHarvestStatusAtDate(field, dateStr) {
  ensureFieldHarvestCycles(field);
  const cycles = field.harvestCycles || [];
  const targetDate = dateStr || getSimDate();

  // Verifica se un ciclo copre esattamente la data bersaglio
  for (let i = 0; i < cycles.length; i++) {
    const cy = cycles[i];
    const start = cy.startDate;
    const end = cy.endDate || (typeof addWeeksToDate === 'function' ? addWeeksToDate(start, cy.harvestWeeks || 4) : start);
    
    if (start && end && targetDate >= start && targetDate <= end) {
      const crop = harvests.find(c => c.id === cy.cropId) || { id: cy.cropId, name: cy.cropId, icon: '🌾' };
      const dStart = new Date(start);
      const dTarget = new Date(targetDate);
      const diffDays = Math.max(0, Math.floor((dTarget - dStart) / (1000 * 60 * 60 * 24)));
      const currentWeek = Math.min(cy.harvestWeeks || 4, Math.floor(diffDays / 7) + 1);

      return {
        isHarvesting: true,
        status: 'active',
        cycle: cy,
        crop: crop,
        currentWeek: currentWeek,
        totalWeeks: cy.harvestWeeks || 4,
        startDate: start,
        endDate: end,
        badgeText: `In Raccolta: ${crop.icon} ${crop.name}`,
        detailText: `Settimana ${currentWeek} di ${cy.harvestWeeks || 4} (${formatDateItalian(start)} → ${formatDateItalian(end)})`
      };
    }
  }

  // Se non in raccolta, cerca il prossimo ciclo futuro
  const futureCycles = cycles
    .filter(cy => cy.startDate && cy.startDate > targetDate)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));

  if (futureCycles.length > 0) {
    const nextCy = futureCycles[0];
    const crop = harvests.find(c => c.id === nextCy.cropId) || { id: nextCy.cropId, name: nextCy.cropId, icon: '🌾' };
    const dNext = new Date(nextCy.startDate);
    const dTarget = new Date(targetDate);
    const diffDays = Math.max(1, Math.ceil((dNext - dTarget) / (1000 * 60 * 60 * 24)));

    return {
      isHarvesting: false,
      status: 'upcoming',
      cycle: nextCy,
      crop: crop,
      daysToStart: diffDays,
      startDate: nextCy.startDate,
      badgeText: `A Riposo`,
      detailText: `Prossima raccolta: ${crop.icon} ${crop.name} tra ${diffDays} gg (${formatDateItalian(nextCy.startDate)})`
    };
  }

  // Cicli già conclusi o campo senza raccolti
  const pastCycles = cycles
    .filter(cy => cy.endDate && cy.endDate < targetDate)
    .sort((a, b) => b.endDate.localeCompare(a.endDate));

  if (pastCycles.length > 0) {
    const lastCy = pastCycles[0];
    const crop = harvests.find(c => c.id === lastCy.cropId) || { id: lastCy.cropId, name: lastCy.cropId, icon: '🌾' };
    return {
      isHarvesting: false,
      status: 'past',
      cycle: lastCy,
      crop: crop,
      badgeText: `A Riposo`,
      detailText: `Ultimo ciclo (${crop.name}) completato il ${formatDateItalian(lastCy.endDate)}`
    };
  }

  return {
    isHarvesting: false,
    status: 'idle',
    badgeText: `A Riposo`,
    detailText: `Nessuna raccolta pianificata a questa data`
  };
}

// Sincronizza il ciclo/prodotto selezionato con lo stato attivo alla data corrente
function syncFieldActiveHarvestWithDate() {
  const currField = farmFields.find(f => f.id === simState.selectedFieldId) || farmFields[0];
  if (!currField) return;
  const status = getFieldHarvestStatusAtDate(currField, getSimDate());
  if (status.isHarvesting && status.cycle) {
    simState.selectedCycleId = status.cycle.id;
    simState.selectedCropId = status.cycle.cropId;
  }
}

function loadSimHarvestLogs() {
  try {
    const raw = localStorage.getItem(STORAGE_SIM_LOGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        parsed.forEach(m => {
          if (m.text) m.text = m.text.replace(/AgriAgent AI/g, 'AgriAi').replace(/AgriAgent/g, 'AgriAi');
        });
        return parsed;
      }
    }
  } catch (e) {}
  return [
    {
      id: 'log_1',
      timeStr: '08:45',
      dateStr: '2026-11-25',
      worker: 'Squadra A (Alb/IT) - Mario Rossi',
      fieldId: 'ff_1795627611746',
      fieldName: 'Campo 1',
      cropId: 'fragole',
      cropName: 'Fragole',
      cropIcon: '🍓',
      container: 'Cartone',
      containerWeight: 5,
      count: 35,
      totalKg: 175,
      channel: 'text',
      notes: 'Prima passata filari 1-4, grado brix eccellente'
    },
    {
      id: 'log_2',
      timeStr: '09:20',
      dateStr: '2026-11-25',
      worker: 'Squadra A (Alb/IT) - Mario Rossi',
      fieldId: 'ff_1795627611746',
      fieldName: 'Campo 1',
      cropId: 'fragole',
      cropName: 'Fragole',
      cropIcon: '🍓',
      container: 'Cartone',
      containerWeight: 5,
      count: 40,
      totalKg: 200,
      channel: 'voice',
      notes: 'Seconda passata tunnel centrale'
    },
    {
      id: 'log_3',
      timeStr: '10:15',
      dateStr: '2026-11-25',
      worker: 'Squadra B (Rum/IT) - Ahmed Benali',
      fieldId: 'ff_1795628321466',
      fieldName: 'Campo 2',
      cropId: 'datterino',
      cropName: 'Pomodoro Datterino / Ciliegino',
      cropIcon: '🍅',
      container: 'Cassa',
      containerWeight: 5,
      count: 50,
      totalKg: 250,
      channel: 'voice',
      notes: 'Nota vocale trascritta via Whisper ASR'
    },
    {
      id: 'log_4',
      timeStr: '11:00',
      dateStr: '2027-05-15',
      worker: 'Squadra C (IT) - Elena Conti',
      fieldId: 'ff_1795628345418',
      fieldName: 'Campo 3',
      cropId: 'pomodoro_normale',
      cropName: 'Pomodoro Normale / da Tavola',
      cropIcon: '🍅',
      container: 'Cassa',
      containerWeight: 20,
      count: 30,
      totalKg: 600,
      channel: 'text',
      notes: 'Raccolta bancali settore sud'
    },
    {
      id: 'log_5',
      timeStr: '11:30',
      dateStr: '2027-04-25',
      worker: 'Squadra D (Ara/IT) - Tarik Mansour',
      fieldId: 'ff_1795628359962',
      fieldName: 'Campo 4',
      cropId: 'fagiolini',
      cropName: 'Fagiolini',
      cropIcon: '🌱',
      container: 'Cassa',
      containerWeight: 5,
      count: 45,
      totalKg: 225,
      channel: 'voice',
      notes: 'Fagiolini prima scelta freschissimi'
    },
    {
      id: 'log_6',
      timeStr: '12:10',
      dateStr: '2027-07-15',
      worker: 'Squadra B (Rum/IT) - Ahmed Benali',
      fieldId: 'ff_1795977677937',
      fieldName: 'Campo 5',
      cropId: 'zucchine',
      cropName: 'Zucchine',
      cropIcon: '🥒',
      container: 'Cassa',
      containerWeight: 10,
      count: 40,
      totalKg: 400,
      channel: 'text',
      notes: 'Zucchine scure con fiore intatto'
    }
  ];
}

function loadSimTelegramChat() {
  try {
    const raw = localStorage.getItem(STORAGE_TG_CHAT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        parsed.forEach(m => {
          if (m.text) m.text = m.text.replace(/AgriAgent AI/g, 'AgriAi').replace(/AgriAgent/g, 'AgriAi');
        });
        return parsed;
      }
    }
  } catch (e) {}
  return [
    {
      id: 'msg_1',
      sender: 'system',
      fieldId: 'all',
      text: '🤖 *AgriAi Field Bot* online.\nPronto a ricevere report di raccolta da tutte le squadre in campo.',
      time: '08:00'
    },
    {
      id: 'msg_2',
      sender: 'worker',
      fieldId: 'ff_1795627611746',
      fieldName: 'Campo 1',
      cropId: 'fragole',
      workerName: 'Mario Rossi (Squadra A)',
      text: 'Buongiorno! Inizio raccolta su Campo 1, completati primi 35 cartoni di fragole.',
      time: '08:45',
      channel: 'text'
    },
    {
      id: 'msg_3',
      sender: 'bot',
      fieldId: 'ff_1795627611746',
      fieldName: 'Campo 1',
      cropId: 'fragole',
      text: '✅ *RACCOLTA REGISTRATA!*\n📍 *Campo:* Campo 1\n🍓 *Prodotto:* Fragole\n📦 *Quantità:* 35 Cartoni (5 kg)\n⚖️ *Peso Stimato:* 175,0 kg (~1,75 Q.li)\n👤 *Squadra:* Squadra A (Mario Rossi)\n\n📦 *Stoccaggio:* Notificato al magazzino di banchina.',
      time: '08:45'
    },
    {
      id: 'msg_4',
      sender: 'worker',
      fieldId: 'ff_1795628321466',
      fieldName: 'Campo 2',
      cropId: 'datterino',
      workerName: 'Ahmed Benali (Squadra B)',
      text: '🎙️ *Nota Vocale (0:08)*:\n_"Qui squadra B da Campo 2, caricate 50 casse di pomodoro datterino!"_',
      time: '10:15',
      channel: 'voice'
    },
    {
      id: 'msg_5',
      sender: 'bot',
      fieldId: 'ff_1795628321466',
      fieldName: 'Campo 2',
      cropId: 'datterino',
      text: '✅ *RACCOLTA REGISTRATA VIA WHISPER VOCALE!*\n📍 *Campo:* Campo 2\n🍅 *Prodotto:* Pomodoro Datterino\n📦 *Quantità:* 50 Casse (5 kg)\n⚖️ *Peso Stimato:* 250,0 kg (~2,50 Q.li)\n👤 *Squadra:* Squadra B (Ahmed Benali)',
      time: '10:15'
    }
  ];
}

function loadRealTelegramConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_TG_CONFIG_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {}
  return { botToken: '', chatId: '', isEnabled: false };
}

function saveSimState() {
  try {
    localStorage.setItem(STORAGE_SIM_LOGS_KEY, JSON.stringify(simHarvestLogs));
    localStorage.setItem(STORAGE_TG_CHAT_KEY, JSON.stringify(simTelegramChat));
    localStorage.setItem(STORAGE_TG_CONFIG_KEY, JSON.stringify(simRealTelegramConfig));
    localStorage.setItem(STORAGE_SIM_DATE_KEY, getSimDate());
  } catch (e) {}
}

// ========================================================
// RENDERING PRINCIPALE SETTORE SIMULATORE
// ========================================================
function renderFieldSimulatorSection() {
  const container = document.getElementById('fieldSimulatorContainer');
  if (!container) return;

  const simDate = getSimDate();

  // Assicura campo selezionato valido
  if (!simState.selectedFieldId || !farmFields.some(f => f.id === simState.selectedFieldId)) {
    simState.selectedFieldId = farmFields.length > 0 ? farmFields[0].id : '';
  }
  const currField = farmFields.find(f => f.id === simState.selectedFieldId) || farmFields[0];
  if (!currField) {
    container.innerHTML = `<div class="card" style="text-align:center; padding:30px; color:var(--muted);">Nessun campo registrato in azienda.</div>`;
    return;
  }

  ensureFieldDimensions(currField);
  ensureFieldHarvestCycles(currField);
  const cycles = currField.harvestCycles || [];

  // Rileva lo stato di raccolta di questo campo alla data specificata
  const fieldStatusAtDate = getFieldHarvestStatusAtDate(currField, simDate);

  // Seleziona la raccolta in corso (o quella attiva alla data selezionata)
  if (fieldStatusAtDate.isHarvesting && fieldStatusAtDate.cycle) {
    simState.selectedCycleId = fieldStatusAtDate.cycle.id;
    simState.selectedCropId = fieldStatusAtDate.cycle.cropId;
  } else if (cycles.length > 0) {
    if (!simState.selectedCycleId || !cycles.some(cy => cy.id === simState.selectedCycleId)) {
      simState.selectedCycleId = cycles[0].id;
      simState.selectedCropId = cycles[0].cropId;
    } else {
      const matched = cycles.find(cy => cy.id === simState.selectedCycleId);
      if (matched) simState.selectedCropId = matched.cropId;
    }
  } else {
    simState.selectedCycleId = '';
    if (!simState.selectedCropId || !harvests.some(h => h.id === simState.selectedCropId)) {
      simState.selectedCropId = harvests[0]?.id || 'fragole';
    }
  }

  const currCrop = harvests.find(c => c.id === simState.selectedCropId) || harvests[0];
  const containerName = currCrop ? (currCrop.harvestContainer || 'Cassa') : 'Cassa';
  const containerKg = currCrop ? (currCrop.harvestContainerWeight || 5) : 5;
  const totalWeightKg = (simState.containerCount * containerKg).toFixed(1);
  const totalWeightQli = (totalWeightKg / 100).toFixed(2).replace('.', ',');

  // Mappatura dello stato di tutti i campi alla data simulata
  const allFieldsStatus = farmFields.map(ff => ({
    field: ff,
    status: getFieldHarvestStatusAtDate(ff, simDate)
  }));
  const harvestingFields = allFieldsStatus.filter(x => x.status.isHarvesting);

  // Filtraggio metriche riferite al campo e coltura attiva
  const fieldCropLogs = simHarvestLogs.filter(l => 
    (l.fieldId === currField.id || l.fieldName === currField.name) &&
    (!currCrop || l.cropId === currCrop.id || l.cropName === currCrop.name)
  );

  const fieldTotalUnits = fieldCropLogs.reduce((sum, l) => sum + (Number(l.count) || 0), 0);
  const fieldTotalKg = fieldCropLogs.reduce((sum, l) => sum + (Number(l.totalKg) || 0), 0);

  // Calcolo resa attesa dai parametri di piantumazione
  let plantStats = { estKg: 1000, estHarvestUnits: 200, estUnits: 200 };
  if (typeof computePlantingStats === 'function' && currCrop) {
    plantStats = computePlantingStats(currCrop, currField.sqm);
  }
  const estYieldKg = Math.max(1, plantStats.estKg || 1000);
  const estTotalUnits = plantStats.estHarvestUnits || plantStats.estUnits || Math.ceil(estYieldKg / containerKg);
  const pctYield = Math.min(100, (fieldTotalKg / estYieldKg) * 100);

  // Badge sidebar
  const badgeSim = document.getElementById('navBadgeSimulatore');
  if (badgeSim) {
    badgeSim.textContent = `${harvestingFields.length} campi in raccolta`;
  }

  // Costruzione HTML
  let html = `
    <!-- BARRA CALENDARIO: DATA DI OGGI (SIMULAZIONE OPERATIVA) -->
    <div class="sim-calendar-bar">
      <div class="sim-cal-left">
        <span class="sim-cal-icon">📅</span>
        <div>
          <div class="sim-cal-title">
            <span>Data di Oggi (Simulazione Operativa):</span>
            <span style="color:#38BDF8; font-size:16px; font-weight:900;">${formatDateItalian(simDate)}</span>
          </div>
          <div class="sim-cal-sub">
            Modifica la data per simulare l'avanzamento stagionale e vedere in tempo reale quali campi stanno raccogliendo
          </div>
        </div>
      </div>

      <div class="sim-cal-controls">
        <button type="button" class="action-btn" onclick="adjustSimDateDays(-7)" title="-1 settimana">◀ -7 gg</button>
        <button type="button" class="action-btn" onclick="adjustSimDateDays(-1)" title="-1 giorno">◀ -1 gg</button>
        <input type="date" id="simCurrentDateInput" class="sim-cal-input" value="${simDate}" onchange="setSimDate(this.value)">
        <button type="button" class="action-btn" onclick="adjustSimDateDays(1)" title="+1 giorno">+1 gg ▶</button>
        <button type="button" class="action-btn" onclick="adjustSimDateDays(7)" title="+1 settimana">+7 gg ▶</button>
        <button type="button" class="action-btn teal" onclick="setSimDateTodayReal()" title="Ripristina a oggi reale">Oggi Reale</button>
      </div>
    </div>

    <!-- PANORAMICA RAPIDA CAMPI IN RACCOLTA ALLA DATA -->
    <div style="background:var(--surface); border:1px solid rgba(255,255,255,0.07); border-radius:12px; padding:10px 16px; margin-bottom:18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
      <div style="display:flex; align-items:center; gap:8px; font-size:12.5px; font-weight:800; color:white;">
        <span>🌾 Stato Raccolte al ${formatDateItalian(simDate)}:</span>
        <span style="background:rgba(34,197,94,0.18); color:#4ADE80; border:1px solid rgba(34,197,94,0.3); padding:2px 8px; border-radius:6px; font-size:12px;">
          🟢 ${harvestingFields.length} / ${farmFields.length} Campi Attivi in Raccolta
        </span>
      </div>

      <!-- Scorciatoie Stagioni di Raccolta -->
      <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
        <span style="font-size:11px; color:var(--muted); font-weight:700;">Salta a stagione:</span>
        <button type="button" class="action-btn" onclick="setSimDate('2026-11-25')" style="font-size:11px; padding:3px 8px;">25 Nov 2026 (Autunno)</button>
        <button type="button" class="action-btn" onclick="setSimDate('2027-04-25')" style="font-size:11px; padding:3px 8px;">25 Apr 2027 (Fragole &amp; Fagiolini)</button>
        <button type="button" class="action-btn" onclick="setSimDate('2027-07-15')" style="font-size:11px; padding:3px 8px;">15 Lug 2027 (Picco Estivo)</button>
        <button type="button" class="action-btn" onclick="setSimDate('2027-10-25')" style="font-size:11px; padding:3px 8px;">25 Ott 2027 (Finocchi)</button>
      </div>
    </div>

    <!-- HEADER NAVIGAZIONE SCHEDE CAMPI CON STATO RACCOLTA ALLA DATA -->
    <div class="field-tabs-bar" style="margin-bottom:16px;">
      ${allFieldsStatus.map(({ field: ff, status }) => {
        const isAct = (ff.id === currField.id);
        return `
          <button type="button" class="field-tab-btn ${isAct ? 'active' : ''}" onclick="onSimFieldTabClick('${ff.id}')">
            <span>${ff.name}</span>
            ${status.isHarvesting 
              ? `<span class="harvest-live-pill" title="${status.badgeText} - ${status.detailText}">
                   <span class="harvest-pulse-dot"></span>
                   <span>${status.crop.icon} ${status.crop.name}</span>
                 </span>`
              : `<span class="idle-pill" title="${status.detailText}">⏸️ Riposo</span>`
            }
          </button>
        `;
      }).join('')}
    </div>

    <!-- BARRA DATI DEL CAMPO SELEZIONATO & RACCOLTA IN CORSO -->
    <div style="background:var(--surface); border:1px solid var(--border); border-radius:14px; padding:12px 18px; margin-bottom:20px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; box-shadow:0 3px 12px rgba(0,0,0,0.25);">
      <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
        <div style="font-size:16px; font-weight:800; color:white; display:flex; align-items:center; gap:8px;">
          <span>📍 ${currField.name}</span>
          <span style="font-size:12px; font-weight:700; color:#93C5FD; background:rgba(59,130,246,0.15); border:1px solid rgba(59,130,246,0.3); padding:2px 8px; border-radius:6px;">${currField.type || 'Serra'}</span>
          <span style="font-size:12px; color:var(--muted); font-weight:600;">📐 ${currField.sqm.toLocaleString('it-IT')} m² (${(currField.sqm / 10000).toFixed(2).replace('.', ',')} ha)</span>
          ${fieldStatusAtDate.isHarvesting 
            ? `<span class="harvest-live-pill" style="font-size:12px; padding:3px 10px;">🟢 IN RACCOLTA ORA (${fieldStatusAtDate.crop.name})</span>`
            : `<span class="idle-pill" style="font-size:12px; padding:3px 10px;">⏸️ A RIPOSO AL ${formatDateItalian(simDate)}</span>`
          }
        </div>
      </div>

      <!-- Cicli e Selezione Raccolta -->
      <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
        <span style="font-size:11px; font-weight:800; color:#38BDF8; text-transform:uppercase; letter-spacing:0.5px;">🌾 Cicli Colturale:</span>
        ${cycles.length > 0 ? cycles.map((cy, idx) => {
          const cr = harvests.find(h => h.id === cy.cropId) || { name: cy.cropId, icon: '🌾' };
          const isCur = (currCrop && currCrop.id === cy.cropId);
          const isLiveNow = (fieldStatusAtDate.isHarvesting && fieldStatusAtDate.cycle && fieldStatusAtDate.cycle.id === cy.id);
          return `
            <button type="button" class="action-btn ${isCur ? 'teal' : ''}" onclick="onSimCycleSelect('${cy.cropId}', '${cy.id}')" style="font-size:12px; font-weight:800; padding:5px 12px; border-radius:8px; cursor:pointer;">
              <span>${idx + 1}° ${cr.icon} ${cr.name}</span>
              ${isLiveNow ? '<span style="font-size:9px; background:#22C55E; color:#052E16; padding:1px 5px; border-radius:4px; margin-left:5px; font-weight:900;">ATTIVO ORA</span>' : ''}
            </button>
          `;
        }).join('') : `
          <span style="font-size:12px; color:var(--muted); font-weight:700;">Nessun ciclo pianificato (${currCrop.icon} ${currCrop.name})</span>
        `}
      </div>
    </div>

    <!-- KPI RIFERITI ESCLUSIVAMENTE A QUESTO CAMPO E RACCOLTA -->
    <div class="kpi-grid" style="margin-bottom:22px;">
      <div class="kpi teal">
        <div class="kpi-lbl">Colli Raccolti (${currField.name})</div>
        <div class="kpi-num">${fieldTotalUnits.toLocaleString('it-IT')} colli</div>
        <div class="kpi-sub">${fieldCropLogs.length} report Telegram registrati per ${currCrop.name}</div>
      </div>

      <div class="kpi green">
        <div class="kpi-lbl">Peso Registrato (${currCrop.name})</div>
        <div class="kpi-num">${(fieldTotalKg / 100).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} Q.li</div>
        <div class="kpi-sub">${fieldTotalKg.toLocaleString('it-IT')} kg stoccati in magazzino</div>
      </div>

      <div class="kpi amber">
        <div class="kpi-lbl">Avanzamento Resa Attesa</div>
        <div class="kpi-num">${pctYield.toFixed(1).replace('.', ',')}% raccolto</div>
        <div class="kpi-sub">su ${(estYieldKg / 100).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} Q.li (${estTotalUnits.toLocaleString('it-IT')} ${containerName.toLowerCase()} stimati)</div>
      </div>

      <div class="kpi purple">
        <div class="kpi-lbl">Stato Campo al ${formatDateItalian(simDate)}</div>
        <div class="kpi-num" style="display:flex; align-items:center; gap:6px; font-size:17px;">
          ${fieldStatusAtDate.isHarvesting 
            ? `<span style="color:#4ADE80;">🟢 Sett. ${fieldStatusAtDate.currentWeek} di ${fieldStatusAtDate.totalWeeks}</span>`
            : `<span style="color:#94A3B8;">⏸️ A Riposo</span>`
          }
        </div>
        <div class="kpi-sub">${fieldStatusAtDate.detailText}</div>
      </div>
    </div>

    <!-- AVVISO CONTESTUALE SE IL CAMPO E' A RIPOSO ALLA DATA INDICATA -->
    ${!fieldStatusAtDate.isHarvesting ? `
      <div style="background:rgba(234,179,8,0.12); border:1.5px solid rgba(234,179,8,0.35); border-radius:12px; padding:12px 18px; margin-bottom:20px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
        <div style="display:flex; align-items:center; gap:10px;">
          <span style="font-size:22px;">ℹ️</span>
          <div>
            <div style="font-size:13.5px; font-weight:800; color:#FDE047;">
              In data ${formatDateItalian(simDate)}, ${currField.name} non è attivamente in raccolta.
            </div>
            <div style="font-size:12px; color:#FEF08A;">
              ${fieldStatusAtDate.detailText}
            </div>
          </div>
        </div>
        ${fieldStatusAtDate.startDate ? `
          <button type="button" class="action-btn teal" onclick="setSimDate('${fieldStatusAtDate.startDate}')" style="font-size:12px; font-weight:800; padding:6px 14px;">
            📅 Salta alla data di inizio raccolta (${formatDateItalian(fieldStatusAtDate.startDate)})
          </button>
        ` : ''}
      </div>
    ` : ''}

    <!-- LAYOUT PRINCIPALE: TERMINALE OPERAIO (SX) vs CHAT TELEGRAM BOT (DX) -->
    <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 460px), 1fr)); gap:22px; margin-bottom:24px;">

      <!-- COLONNA SINISTRA: TERMINALE OPERAIO IN CAMPO -->
      <div style="background:var(--surface); border:1.5px solid var(--border); border-radius:16px; padding:20px; box-shadow:0 4px 20px rgba(0,0,0,0.25); display:flex; flex-direction:column; justify-content:space-between;">
        <div>
          <!-- Header Dispositivo Mobile -->
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(255,255,255,0.08); padding-bottom:12px; margin-bottom:16px;">
            <div style="display:flex; align-items:center; gap:10px;">
              <span style="font-size:24px; background:rgba(56,189,248,0.15); border:1px solid rgba(56,189,248,0.3); border-radius:10px; padding:4px 8px;">📱</span>
              <div>
                <h3 style="margin:0; font-size:16px; color:white; font-weight:800; letter-spacing:-0.2px;">Terminale Operaio — ${currField.name}</h3>
                <div style="font-size:11px; color:#38BDF8; font-weight:700;">Segnalazione Raccolto ➔ Bot Telegram</div>
              </div>
            </div>
            <div style="display:flex; align-items:center; gap:6px; font-size:11px; background:${fieldStatusAtDate.isHarvesting ? 'rgba(34,197,94,0.14)' : 'rgba(148,163,184,0.14)'}; border:1px solid ${fieldStatusAtDate.isHarvesting ? 'rgba(34,197,94,0.3)' : 'rgba(148,163,184,0.3)'}; color:${fieldStatusAtDate.isHarvesting ? '#4ADE80' : '#94A3B8'}; border-radius:20px; padding:3px 10px; font-weight:800;">
              <span style="width:7px; height:7px; border-radius:50%; background:${fieldStatusAtDate.isHarvesting ? '#22C55E' : '#94A3B8'}; display:inline-block;"></span>
              <span>${fieldStatusAtDate.isHarvesting ? 'GPS: RACCOLTA ATTIVA' : 'GPS: CAMPO A RIPOSO'}</span>
            </div>
          </div>

          <!-- Selezione Squadra / Operaio -->
          <div style="margin-bottom:14px;">
            <label style="display:block; font-size:11px; font-weight:800; color:var(--muted); text-transform:uppercase; letter-spacing:0.5px; margin-bottom:5px;">
              👤 Squadra / Operaio Capo:
            </label>
            <select id="simWorkerSelect" onchange="onSimWorkerChange(this.value)" style="width:100%; font-size:13.5px; font-weight:700; padding:8px 12px; border-radius:8px; background:var(--surface-2); color:white; border:1px solid var(--border);">
              <option value="Squadra A (Alb/IT) - Mario Rossi" ${simState.selectedWorker.includes('Mario Rossi') ? 'selected' : ''}>👨‍🌾 Squadra A (Alb/IT) - Mario Rossi</option>
              <option value="Squadra B (Rum/IT) - Ahmed Benali" ${simState.selectedWorker.includes('Ahmed Benali') ? 'selected' : ''}>👨‍🌾 Squadra B (Rum/IT) - Ahmed Benali</option>
              <option value="Squadra C (IT) - Elena Conti" ${simState.selectedWorker.includes('Elena Conti') ? 'selected' : ''}>👩‍🌾 Squadra C (IT) - Elena Conti</option>
              <option value="Squadra D (Ara/IT) - Tarik Mansour" ${simState.selectedWorker.includes('Tarik Mansour') ? 'selected' : ''}>👨‍🌾 Squadra D (Ara/IT) - Tarik Mansour</option>
            </select>
          </div>

          <!-- Badge Campo e Coltura Riferiti (Bloccati su questo Campo) -->
          <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px; margin-bottom:14px;">
            <div style="background:var(--surface-2); border:1px solid rgba(255,255,255,0.08); border-radius:8px; padding:10px 12px;">
              <span style="display:block; font-size:10px; font-weight:800; color:var(--muted); text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px;">
                📍 Campo:
              </span>
              <div style="font-size:14px; font-weight:900; color:white; display:flex; align-items:center; gap:6px;">
                <span>${currField.name}</span>
                <span style="font-size:11px; color:#38BDF8; font-weight:700;">(${currField.type || 'Serra'})</span>
              </div>
            </div>

            <div style="background:var(--surface-2); border:1px solid rgba(255,255,255,0.08); border-radius:8px; padding:10px 12px;">
              <span style="display:block; font-size:10px; font-weight:800; color:var(--muted); text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px;">
                🌾 Coltura:
              </span>
              <div style="font-size:14px; font-weight:900; color:var(--teal); display:flex; align-items:center; gap:6px;">
                <span>${currCrop.icon}</span>
                <span>${currCrop.name}</span>
              </div>
            </div>
          </div>

          <!-- Contenitore & Peso Unitario -->
          <div style="background:rgba(10,28,19,0.6); border:1px solid var(--border); border-radius:10px; padding:10px 14px; margin-bottom:16px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
            <div>
              <span style="font-size:10.5px; color:var(--muted); font-weight:700; text-transform:uppercase;">Contenitore di Stoccaggio:</span>
              <div style="font-size:14px; font-weight:800; color:white; display:flex; align-items:center; gap:6px;">
                <span>📦</span>
                <span>${containerName}</span>
                <span style="color:var(--amber); font-size:12px;">(${containerKg} kg/collo)</span>
              </div>
            </div>
            <div style="text-align:right;">
              <span style="font-size:10.5px; color:var(--muted); font-weight:700; text-transform:uppercase;">Peso Calcolato:</span>
              <div style="font-size:15px; font-weight:900; color:var(--green);">
                ${totalWeightKg} kg <span style="font-size:11.5px; color:#94A3B8;">(~${totalWeightQli} Q.li)</span>
              </div>
            </div>
          </div>

          <!-- Contatore Quantità di Contenitori Riempiti -->
          <div style="background:var(--surface-2); border:1.5px solid rgba(56,189,248,0.3); border-radius:12px; padding:16px; margin-bottom:16px; text-align:center;">
            <label style="display:block; font-size:12px; font-weight:800; color:#38BDF8; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:10px;">
              📦 Numero ${containerName} Riempiti:
            </label>
            
            <div style="display:flex; justify-content:center; align-items:center; gap:16px; margin-bottom:12px;">
              <button type="button" class="action-btn" onclick="adjustSimCount(-1)" style="font-size:20px; font-weight:900; width:44px; height:44px; border-radius:50%; display:flex; align-items:center; justify-content:center; background:#1E293B;">-</button>
              <input type="number" id="simCountInput" value="${simState.containerCount}" min="1" max="10000" step="1" oninput="setSimCount(this.value)" style="width:130px; font-size:28px; font-weight:900; color:var(--teal); text-align:center; padding:6px 12px; border-radius:10px; background:#0B1120; border:2px solid var(--teal); box-shadow:0 0 12px rgba(20,184,166,0.2);">
              <button type="button" class="action-btn teal" onclick="adjustSimCount(1)" style="font-size:20px; font-weight:900; width:44px; height:44px; border-radius:50%; display:flex; align-items:center; justify-content:center;">+</button>
            </div>

            <!-- Chips per Aggiunta Rapida -->
            <div style="display:flex; justify-content:center; gap:6px; flex-wrap:wrap;">
              <button type="button" class="action-btn" onclick="adjustSimCount(5)" style="padding:4px 10px; font-size:11.5px; font-weight:700;">+5</button>
              <button type="button" class="action-btn" onclick="adjustSimCount(10)" style="padding:4px 10px; font-size:11.5px; font-weight:700;">+10</button>
              <button type="button" class="action-btn" onclick="adjustSimCount(20)" style="padding:4px 10px; font-size:11.5px; font-weight:700;">+20</button>
              <button type="button" class="action-btn" onclick="adjustSimCount(50)" style="padding:4px 10px; font-size:11.5px; font-weight:700;">+50</button>
              <button type="button" class="action-btn" onclick="adjustSimCount(100)" style="padding:4px 10px; font-size:11.5px; font-weight:700;">+100</button>
            </div>
          </div>

          <!-- Canale d'Invio Telegram: Testo vs Vocale -->
          <div style="margin-bottom:14px;">
            <label style="display:block; font-size:11px; font-weight:800; color:var(--muted); text-transform:uppercase; letter-spacing:0.5px; margin-bottom:6px;">
              📡 Canale d'Invio Telegram:
            </label>
            <div style="display:grid; grid-template-columns: 1fr 1fr; gap:8px;">
              <button type="button" class="action-btn ${simState.messageMode === 'text' ? 'teal' : ''}" onclick="setSimMessageMode('text')" style="justify-content:center; padding:8px 12px; font-weight:800; font-size:12.5px;">
                💬 Messaggio Testo
              </button>
              <button type="button" class="action-btn ${simState.messageMode === 'voice' ? 'teal' : ''}" onclick="setSimMessageMode('voice')" style="justify-content:center; padding:8px 12px; font-weight:800; font-size:12.5px;">
                🎙️ Nota Vocale (Whisper)
              </button>
            </div>
          </div>

          <!-- Anteprima Testo del Messaggio Telegram -->
          <div style="background:var(--surface); border:1px solid var(--border); border-radius:10px; padding:12px; margin-bottom:16px;">
            <div style="font-size:10.5px; color:#94A3B8; font-weight:700; margin-bottom:4px; display:flex; justify-content:space-between;">
              <span>ANTEPRIMA RIFERITA AL ${formatDateItalian(simDate)}:</span>
              <span>${simState.messageMode === 'voice' ? '🎙️ Trascrizione Vocale' : '💬 Testo Rapido'}</span>
            </div>
            <div style="font-size:13px; color:white; font-family:monospace; line-height:1.4;">
              "${simState.containerCount} ${containerName.toLowerCase()} di ${currCrop.name.toLowerCase()} dal ${currField.name} [Data: ${formatDateItalian(simDate)}]"
            </div>
          </div>
        </div>

        <!-- Pulsante Principale Invio a Telegram -->
        <div>
          <button type="button" class="action-btn teal" onclick="sendHarvestToTelegram()" style="width:100%; justify-content:center; padding:12px 18px; font-size:15px; font-weight:900; background:linear-gradient(135deg, #0EA5E9, #0284C7); border:none; color:white; box-shadow:0 4px 14px rgba(14,165,233,0.4); cursor:pointer;">
            <span>🚀 Invia Messaggio Raccolta al Bot Telegram</span>
          </button>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:8px; font-size:11px; color:var(--muted);">
            <span>Registra alla data del ${formatDateItalian(simDate)} e aggiorna magazzino</span>
            <button type="button" onclick="triggerRandomHarvestDemo()" style="background:none; border:none; color:#38BDF8; text-decoration:underline; cursor:pointer; font-size:11px; font-weight:700;">
              🎲 Simula report casuale
            </button>
          </div>
        </div>
      </div>

      <!-- COLONNA DESTRA: CHAT TELEGRAM AGRIAI BOT (DEDICATA AL CAMPO) -->
      <div style="background:var(--surface); border:1.5px solid var(--border); border-radius:16px; display:flex; flex-direction:column; height:600px; box-shadow:0 4px 20px rgba(0,0,0,0.3); overflow:hidden;">
        
        <!-- Header Chat Telegram Dark Mode -->
        <div style="background:#17212B; padding:12px 18px; border-bottom:1px solid rgba(255,255,255,0.08); display:flex; justify-content:space-between; align-items:center;">
          <div style="display:flex; align-items:center; gap:12px;">
            <div style="width:40px; height:40px; border-radius:50%; background:linear-gradient(135deg, #0EA5E9, #2563EB); display:flex; align-items:center; justify-content:center; font-size:20px; box-shadow:0 2px 8px rgba(14,165,233,0.3);">
              🌾
            </div>
            <div>
              <div style="font-size:14.5px; font-weight:800; color:white; display:flex; align-items:center; gap:6px;">
                <span>AgriAi Field Bot</span>
                <span style="font-size:10px; background:#0284C7; color:white; padding:1px 5px; border-radius:4px; font-weight:700;">BOT</span>
              </div>
              <div style="font-size:11.5px; color:#4ADE80; font-weight:600;">online • Canale dedicato ${currField.name} (${currCrop.name})</div>
            </div>
          </div>

          <div style="display:flex; align-items:center; gap:8px;">
            <button type="button" class="action-btn" onclick="openRealTelegramModal()" style="font-size:11.5px; padding:4px 8px;" title="Configura Bot Token reale per Telegram">
              ⚙️ Token
            </button>
            <button type="button" class="action-btn" onclick="clearFieldTelegramChat()" style="font-size:11.5px; padding:4px 8px;" title="Svuota cronologia messaggi di questo campo">
              🗑️ Svuota
            </button>
          </div>
        </div>

        <!-- Finestra Messaggi Chat Telegram filtrata per questo Campo -->
        <div id="telegramChatBox" style="flex:1; overflow-y:auto; padding:18px; display:flex; flex-direction:column; gap:12px; background:radial-gradient(circle at 50% 50%, #0E261B 0%, #06140D 100%);">
          ${renderTelegramFieldMessages(currField, currCrop, containerName, containerKg)}
        </div>

        <!-- Barra Inferiore Chat con Indicatore Digitazione -->
        <div style="background:#17212B; padding:10px 16px; border-top:1px solid rgba(255,255,255,0.08); display:flex; align-items:center; justify-content:space-between; font-size:12px; color:#94A3B8;">
          <div id="telegramTypingIndicator" style="display:none; align-items:center; gap:6px; color:#38BDF8; font-weight:700;">
            <span style="display:inline-block; width:6px; height:6px; border-radius:50%; background:#38BDF8;"></span>
            <span>AgriAi Bot sta registrando su ${currField.name}...</span>
          </div>
          <div style="margin-left:auto; font-size:11px; opacity:0.75;">
            Canale crittografato Telegram • ${currField.name}
          </div>
        </div>
      </div>
    </div>

    <!-- SEZIONE INFERIORE: REGISTRO STORICO RACCOLTE (RIFERITO AL CAMPO) -->
    <div class="card" style="margin-top:20px;">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:16px;">
        <div>
          <h3 style="margin-bottom:2px;">📋 Registro Raccolte: ${currField.name} — ${currCrop.name}</h3>
          <p style="font-size:12px; color:var(--muted); margin:0;">Elenco dei carichi inviati via Telegram riferiti a questo specifico campo per la raccolta in corso.</p>
        </div>
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <div style="display:inline-flex; background:#0B1120; border:1px solid var(--border); border-radius:8px; padding:3px; gap:4px;">
            <button type="button" class="action-btn ${simState.logFilter === 'current_field' ? 'teal' : ''}" onclick="setSimLogFilter('current_field')" style="font-size:11px; padding:4px 10px; border-radius:6px;">
              📍 Solo ${currField.name} (${fieldCropLogs.length})
            </button>
            <button type="button" class="action-btn ${simState.logFilter === 'all' ? 'teal' : ''}" onclick="setSimLogFilter('all')" style="font-size:11px; padding:4px 10px; border-radius:6px;">
              🌐 Tutti i Campi (${simHarvestLogs.length})
            </button>
          </div>
          <button class="action-btn" onclick="exportHarvestLogsCSV()">📥 Esporta CSV</button>
          <button class="action-btn red" onclick="clearHarvestLogs()">🗑️ Pulisci</button>
        </div>
      </div>

      <div style="overflow-x:auto;">
        <table>
          <thead>
            <tr>
              <th>Data/Ora</th>
              <th>Campo</th>
              <th>Squadra / Operaio</th>
              <th>Prodotto</th>
              <th>Contenitore</th>
              <th>Quantità</th>
              <th>Peso Stimato</th>
              <th>Canale</th>
              <th>Note Campo</th>
            </tr>
          </thead>
          <tbody>
            ${renderLogRows(currField, currCrop, fieldCropLogs)}
          </tbody>
        </table>
      </div>
    </div>
  `;

  container.innerHTML = html;

  // Auto-scroll in fondo alla chat
  const chatBox = document.getElementById('telegramChatBox');
  if (chatBox) chatBox.scrollTop = chatBox.scrollHeight;
}

// Render dei messaggi Telegram dedicati al campo
function renderTelegramFieldMessages(currField, currCrop, containerName, containerKg) {
  const fieldChat = simTelegramChat.filter(m => 
    !m.fieldId || m.fieldId === 'all' || m.fieldId === currField.id || m.fieldName === currField.name
  );

  if (fieldChat.length === 0) {
    return `
      <div style="align-self:center; background:rgba(30,41,59,0.85); border:1px solid rgba(255,255,255,0.06); border-radius:10px; padding:8px 16px; font-size:12px; color:#94A3B8; text-align:center; max-width:85%; line-height:1.4;">
        🤖 <strong>AgriAi Field Bot online su ${currField.name}</strong><br>
        Pronto a ricevere report per la raccolta di <strong>${currCrop.name}</strong> (${containerName} da ${containerKg} kg). Invia il primo report dal terminale!
      </div>
    `;
  }

  return fieldChat.map(m => renderTelegramMessageBubble(m)).join('');
}

// Render delle righe tabella registro
function renderLogRows(currField, currCrop, fieldCropLogs) {
  const displayedLogs = (simState.logFilter === 'all') 
    ? simHarvestLogs 
    : fieldCropLogs;

  if (displayedLogs.length === 0) {
    return `
      <tr>
        <td colspan="9" style="text-align:center; padding:24px; color:var(--muted);">
          Nessuna raccolta registrata per <strong>${currField.name}</strong> (${currCrop.name}). Invia un report dal simulatore qui sopra per iniziare!
        </td>
      </tr>
    `;
  }

  return displayedLogs.slice().reverse().map(l => `
    <tr>
      <td style="font-weight:800; color:white; font-size:12.5px;">
        <div>${l.timeStr}</div>
        <div style="font-size:10.5px; color:#94A3B8; font-weight:600;">${formatDateItalian(l.dateStr)}</div>
      </td>
      <td>
        <span style="font-weight:800; color:var(--teal); background:rgba(20,184,166,0.12); padding:2px 8px; border-radius:6px; border:1px solid rgba(20,184,166,0.25);">
          ${l.fieldName}
        </span>
      </td>
      <td style="font-size:12px; color:#CBD5E1;">${l.worker}</td>
      <td>
        <span style="font-weight:800; color:white;">${l.cropIcon || '🌾'} ${l.cropName}</span>
      </td>
      <td>${l.container} (${l.containerWeight} kg)</td>
      <td>
        <strong style="font-size:14px; color:#38BDF8; background:rgba(56,189,248,0.12); padding:2px 8px; border-radius:6px; border:1px solid rgba(56,189,248,0.25);">
          ${l.count} colli
        </strong>
      </td>
      <td>
        <strong style="color:var(--green); font-size:13.5px;">${l.totalKg.toLocaleString('it-IT')} kg</strong>
        <span style="font-size:11px; color:#94A3B8;">(~${(l.totalKg / 100).toFixed(1)} Q.li)</span>
      </td>
      <td>
        ${l.channel === 'voice' 
          ? `<span style="font-size:11px; background:rgba(167,139,250,0.15); color:#C084FC; border:1px solid rgba(167,139,250,0.3); border-radius:6px; padding:2px 7px; font-weight:700;">🎙️ Vocale</span>`
          : `<span style="font-size:11px; background:rgba(56,189,248,0.15); color:#38BDF8; border:1px solid rgba(56,189,248,0.3); border-radius:6px; padding:2px 7px; font-weight:700;">💬 Testo</span>`
        }
      </td>
      <td style="font-size:11.5px; color:var(--muted); max-width:200px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
        ${l.notes || '—'}
      </td>
    </tr>
  `).join('');
}

// Render di una singola bolla di messaggio Telegram
function renderTelegramMessageBubble(m) {
  if (m.sender === 'system') {
    return `
      <div style="align-self:center; background:rgba(30,41,59,0.85); border:1px solid rgba(255,255,255,0.06); border-radius:10px; padding:6px 14px; font-size:11.5px; color:#94A3B8; text-align:center; max-width:85%; line-height:1.4;">
        ${m.text.replace(/\*(.*?)\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>')}
      </div>
    `;
  }

  if (m.sender === 'worker') {
    return `
      <div style="align-self:flex-end; max-width:80%; background:#2B5278; color:white; border-radius:12px 12px 2px 12px; padding:10px 14px; box-shadow:0 2px 6px rgba(0,0,0,0.2);">
        <div style="font-size:10.5px; font-weight:800; color:#7DD3FC; margin-bottom:3px;">
          ${m.workerName || 'Operaio in Campo'} ${m.fieldName ? `• ${m.fieldName}` : ''}
        </div>
        <div style="font-size:13px; line-height:1.4; word-break:break-word;">
          ${m.text.replace(/\*(.*?)\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>')}
        </div>
        <div style="font-size:10px; text-align:right; color:#93C5FD; margin-top:4px; font-weight:700;">
          ${m.time || '12:00'} • <span>✓✓</span>
        </div>
      </div>
    `;
  }

  // Risposta del Bot AgriAi
  return `
    <div style="align-self:flex-start; max-width:82%; background:#182533; border:1px solid rgba(56,189,248,0.25); color:white; border-radius:12px 12px 12px 2px; padding:12px 16px; box-shadow:0 2px 8px rgba(0,0,0,0.25);">
      <div style="font-size:11px; font-weight:800; color:#38BDF8; margin-bottom:4px; display:flex; align-items:center; gap:5px;">
        <span>🤖</span>
        <span>AgriAi Bot</span>
        ${m.fieldName ? `<span style="font-size:10px; color:#94A3B8; font-weight:600;">[${m.fieldName}]</span>` : ''}
      </div>
      <div style="font-size:13px; line-height:1.45; word-break:break-word; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
        ${m.text.replace(/\*(.*?)\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>')}
      </div>
      <div style="font-size:10px; text-align:right; color:#94A3B8; margin-top:4px;">
        ${m.time || '12:00'}
      </div>
    </div>
  `;
}

// ========================================================
// AZIONI OPERATIVE DEL SIMULATORE
// ========================================================
function onSimFieldTabClick(fieldId) {
  simState.selectedFieldId = fieldId;
  const f = farmFields.find(x => x.id === fieldId);
  const status = getFieldHarvestStatusAtDate(f, getSimDate());
  if (status.isHarvesting && status.cycle) {
    simState.selectedCycleId = status.cycle.id;
    simState.selectedCropId = status.cycle.cropId;
  } else if (f && Array.isArray(f.harvestCycles) && f.harvestCycles.length > 0) {
    simState.selectedCycleId = f.harvestCycles[0].id;
    simState.selectedCropId = f.harvestCycles[0].cropId;
  } else {
    simState.selectedCycleId = '';
    simState.selectedCropId = harvests[0]?.id || 'fragole';
  }
  renderFieldSimulatorSection();
}

function onSimCycleSelect(cropId, cycleId) {
  simState.selectedCropId = cropId;
  simState.selectedCycleId = cycleId;
  renderFieldSimulatorSection();
}

function onSimWorkerChange(worker) {
  simState.selectedWorker = worker;
}

function setSimLogFilter(filterType) {
  simState.logFilter = filterType;
  renderFieldSimulatorSection();
}

function setSimCount(val) {
  simState.containerCount = Math.max(1, parseInt(val) || 1);
  renderFieldSimulatorSection();
}

function adjustSimCount(delta) {
  simState.containerCount = Math.max(1, (simState.containerCount || 10) + delta);
  renderFieldSimulatorSection();
}

function setSimMessageMode(mode) {
  simState.messageMode = mode;
  renderFieldSimulatorSection();
}

async function sendHarvestToTelegram() {
  if (simState.isSending) return;
  simState.isSending = true;

  const currField = farmFields.find(f => f.id === simState.selectedFieldId) || farmFields[0];
  const currCrop = harvests.find(c => c.id === simState.selectedCropId) || harvests[0];
  const containerName = currCrop ? (currCrop.harvestContainer || 'Cassa') : 'Cassa';
  const containerKg = currCrop ? (currCrop.harvestContainerWeight || 5) : 5;
  const count = simState.containerCount;
  const totalKg = count * containerKg;
  const now = new Date();
  const timeStr = now.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  const dateStr = getSimDate();

  // Testo inviato dall'operaio per questo campo
  let workerText = '';
  if (simState.messageMode === 'voice') {
    workerText = `🎙️ *Nota Vocale (0:0${Math.floor(Math.random() * 5) + 5})*:\n_"Abbiamo appena riempito ${count} ${containerName.toLowerCase()} di ${currCrop.name.toLowerCase()} dal ${currField.name}!"_`;
  } else {
    workerText = `Completata raccolta su ${currField.name}: ${count} ${containerName.toLowerCase()} di ${currCrop.name.toLowerCase()} pronte per il carico.`;
  }

  // 1. Inserisce messaggio operaio nella chat Telegram dedicata a questo campo
  simTelegramChat.push({
    id: 'msg_' + Date.now(),
    sender: 'worker',
    fieldId: currField.id,
    fieldName: currField.name,
    cropId: currCrop.id,
    workerName: simState.selectedWorker,
    text: workerText,
    time: timeStr,
    channel: simState.messageMode
  });

  // 2. Salva il log della raccolta riferito al campo e alla data simulata
  simHarvestLogs.push({
    id: 'log_' + Date.now(),
    timeStr,
    dateStr,
    worker: simState.selectedWorker,
    fieldId: currField.id,
    fieldName: currField.name,
    cropId: currCrop.id,
    cropName: currCrop.name,
    cropIcon: currCrop.icon,
    container: containerName,
    containerWeight: containerKg,
    count,
    totalKg,
    channel: simState.messageMode,
    notes: simState.messageMode === 'voice' ? 'Trascrizione automatica Whisper ASR' : 'Messaggio Telegram'
  });

  renderFieldSimulatorSection();

  // Mostra indicatore di digitazione del Bot
  const typingEl = document.getElementById('telegramTypingIndicator');
  if (typingEl) typingEl.style.display = 'flex';

  // 3. Risposta automatica AI del Bot Telegram per questo campo
  setTimeout(() => {
    if (typingEl) typingEl.style.display = 'none';

    const botResponseText = `✅ *RACCOLTA REGISTRATA CON SUCCESSO!*\n───────────────────────\n📍 *Campo:* ${currField.name} (${currField.type || 'Serra'})\n🌾 *Prodotto:* ${currCrop.icon} ${currCrop.name}\n📦 *Quantità:* ${count} ${containerName} (${containerKg} kg/cad)\n⚖️ *Peso Totale:* ${totalKg.toLocaleString('it-IT')} kg (~${(totalKg / 100).toFixed(1)} Q.li)\n👤 *Operaio:* ${simState.selectedWorker}\n⏱️ *Data/Ora:* ${formatDateItalian(dateStr)} ${timeStr}\n───────────────────────\n🚚 *Stoccaggio:* Carico registrato su ${currField.name} e notificato in magazzino!`;

    simTelegramChat.push({
      id: 'msg_' + Date.now(),
      sender: 'bot',
      fieldId: currField.id,
      fieldName: currField.name,
      cropId: currCrop.id,
      text: botResponseText,
      time: timeStr
    });

    saveSimState();
    simState.isSending = false;
    renderFieldSimulatorSection();
    showToast(`Messaggio inviato su ${currField.name}! Registrati ${count} colli di ${currCrop.name}.`);

    // Opzionale: inoltro a Telegram Reale se configurato
    if (simRealTelegramConfig.isEnabled && simRealTelegramConfig.botToken && simRealTelegramConfig.chatId) {
      sendToRealTelegramApi(simRealTelegramConfig.botToken, simRealTelegramConfig.chatId, `🌾 AGRIAI RACCOLTA\nCampo: ${currField.name}\nProdotto: ${currCrop.name}\nQuantità: ${count} ${containerName} (${totalKg} kg)\nData: ${formatDateItalian(dateStr)}\nOperaio: ${simState.selectedWorker}`);
    }
  }, 450);
}

function triggerRandomHarvestDemo() {
  const currField = farmFields.find(f => f.id === simState.selectedFieldId) || farmFields[0];
  const cycles = currField.harvestCycles || [];
  let selectedCropId = simState.selectedCropId;
  if (cycles.length > 0) {
    selectedCropId = cycles[Math.floor(Math.random() * cycles.length)].cropId;
  }
  const workers = [
    'Squadra A (Alb/IT) - Mario Rossi',
    'Squadra B (Rum/IT) - Ahmed Benali',
    'Squadra C (IT) - Elena Conti',
    'Squadra D (Ara/IT) - Tarik Mansour'
  ];
  const w = workers[Math.floor(Math.random() * workers.length)];
  const count = [15, 25, 30, 40, 60][Math.floor(Math.random() * 5)];
  const mode = Math.random() > 0.5 ? 'voice' : 'text';

  simState.selectedCropId = selectedCropId;
  simState.selectedWorker = w;
  simState.containerCount = count;
  simState.messageMode = mode;

  sendHarvestToTelegram();
}

function clearFieldTelegramChat() {
  const currField = farmFields.find(f => f.id === simState.selectedFieldId) || farmFields[0];
  simTelegramChat = simTelegramChat.filter(m => m.fieldId !== currField.id && m.fieldName !== currField.name);
  saveSimState();
  renderFieldSimulatorSection();
  showToast(`Cronologia Telegram di ${currField.name} azzerata.`);
}

function clearHarvestLogs() {
  const currField = farmFields.find(f => f.id === simState.selectedFieldId) || farmFields[0];
  if (confirm(`Vuoi davvero azzerare il registro delle raccolte per ${currField.name}?`)) {
    simHarvestLogs = simHarvestLogs.filter(l => l.fieldId !== currField.id && l.fieldName !== currField.name);
    saveSimState();
    renderFieldSimulatorSection();
    showToast(`Registro raccolte di ${currField.name} azzerato.`);
  }
}

function exportHarvestLogsCSV() {
  const currField = farmFields.find(f => f.id === simState.selectedFieldId) || farmFields[0];
  const displayedLogs = (simState.logFilter === 'all')
    ? simHarvestLogs
    : simHarvestLogs.filter(l => l.fieldId === currField.id || l.fieldName === currField.name);

  if (displayedLogs.length === 0) {
    showToast('Nessuna raccolta da esportare.');
    return;
  }
  let csv = 'ID,Ora,Data,Campo,Squadra,Prodotto,Contenitore,PesoColloKg,QuantitaColli,KgTotali,Canale,Note\n';
  displayedLogs.forEach(l => {
    csv += `"${l.id}","${l.timeStr}","${l.dateStr}","${l.fieldName}","${l.worker}","${l.cropName}","${l.container}",${l.containerWeight},${l.count},${l.totalKg},"${l.channel}","${l.notes || ''}"\n`;
  });

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `raccolte_${currField.name.toLowerCase().replace(/\s+/g, '_')}_${getSimDate()}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
  showToast(`Registro raccolte di ${currField.name} scaricato in CSV.`);
}

// Configurazione opzionale per invio a Telegram Reale
function openRealTelegramModal() {
  const token = prompt('Inserisci il tuo TELEGRAM_BOT_TOKEN di @BotFather (lascia vuoto per disattivare):', simRealTelegramConfig.botToken || '');
  if (token === null) return;
  const cleanToken = token.trim();
  if (!cleanToken) {
    simRealTelegramConfig.botToken = '';
    simRealTelegramConfig.isEnabled = false;
    saveSimState();
    renderFieldSimulatorSection();
    showToast('Integrazione Telegram reale disattivata (modalità simulata attiva).');
    return;
  }

  const chatId = prompt('Inserisci il tuo CHAT_ID Telegram:', simRealTelegramConfig.chatId || '');
  if (!chatId || !chatId.trim()) return;

  simRealTelegramConfig.botToken = cleanToken;
  simRealTelegramConfig.chatId = chatId.trim();
  simRealTelegramConfig.isEnabled = true;
  saveSimState();
  renderFieldSimulatorSection();
  showToast('Configurazione Telegram reale salvata! I messaggi verranno inoltrati al tuo bot.');
}

async function sendToRealTelegramApi(token, chatId, text) {
  try {
    const url = `https://api.telegram.org/bot${token}/sendMessage`;
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text })
    });
  } catch (e) {
    console.warn('Invio Telegram reale non riuscito:', e);
  }
}

// Global window bindings
window.renderFieldSimulatorSection = renderFieldSimulatorSection;
window.getSimDate = getSimDate;
window.setSimDate = setSimDate;
window.adjustSimDateDays = adjustSimDateDays;
window.setSimDateTodayReal = setSimDateTodayReal;
window.getFieldHarvestStatusAtDate = getFieldHarvestStatusAtDate;
window.onSimFieldTabClick = onSimFieldTabClick;
window.onSimCycleSelect = onSimCycleSelect;
window.onSimWorkerChange = onSimWorkerChange;
window.setSimLogFilter = setSimLogFilter;
window.setSimCount = setSimCount;
window.adjustSimCount = adjustSimCount;
window.setSimMessageMode = setSimMessageMode;
window.sendHarvestToTelegram = sendHarvestToTelegram;
window.triggerRandomHarvestDemo = triggerRandomHarvestDemo;
window.clearFieldTelegramChat = clearFieldTelegramChat;
window.clearHarvestLogs = clearHarvestLogs;
window.exportHarvestLogsCSV = exportHarvestLogsCSV;
window.openRealTelegramModal = openRealTelegramModal;
