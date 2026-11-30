/**
 * AgriAi — Dashboard Titolare
 * Modulo: 07_simulatore_campo_telegram.js
 * Settore: 🌾 Raccolta nei Campi Aziendali (sector-simulatore-campo)
 * Descrizione: Monitoraggio in tempo reale dei carichi raccolti nei campi tramite Telegram Bot:
 *              - Ricezione reale dei messaggi e note vocali (Gemini AI multilingua)
 *              - Rilevamento in tempo reale dei campi attivi e colli raccolti
 *              - Schede dedicate per ciascun campo aziendale
 *              - Registro ufficiale lotti generati, pesi stimati e notifica magazzino
 *              - Auto-sincronizzazione in tempo reale con il server ogni 4 secondi
 */

// Stato locale modulo raccolta
let harvestMonitorState = {
  selectedFieldId: '',
  selectedCropId: '',
  logFilter: 'all', // 'all' (mostra tutti i carichi di default) | 'current_field'
  isSyncing: false,
  lastSyncTime: null,
  activeDateFilter: 'today', // 'today' | 'all'
  pollingInterval: null
};

// Data odierna reale
function getRealTodayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatItalianLongDate(dateStr) {
  if (!dateStr) return '';
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const d = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
      return d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    }
  } catch (e) {}
  return dateStr;
}

// Inizializza o recupera i lotti reali memorizzati
function getRealHarvestLots() {
  if (Array.isArray(window.lottiRaccolto)) {
    return window.lottiRaccolto;
  }
  const saved = localStorage.getItem('agri_lotti_raccolto');
  if (saved !== null) {
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        window.lottiRaccolto = parsed;
        return window.lottiRaccolto;
      }
    } catch (e) {}
  }
  window.lottiRaccolto = [];
  return window.lottiRaccolto;
}

// Inizializza o recupera il feed dei messaggi Telegram reali
function getRealTelegramFeed() {
  if (Array.isArray(window.telegramFeed)) {
    return window.telegramFeed;
  }
  const saved = localStorage.getItem('agri_telegram_feed');
  if (saved !== null) {
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        window.telegramFeed = parsed;
        return window.telegramFeed;
      }
    } catch (e) {}
  }
  window.telegramFeed = [];
  return window.telegramFeed;
}

// Recupera configurazione bot campo da window o JSON
function getBotCampoConfig() {
  const tb = (window.telegramBots && window.telegramBots.botCampo) ? window.telegramBots.botCampo : {};
  return {
    name: tb.name || 'RossiCampo_bot',
    token: tb.token || '',
    active: tb.active !== false
  };
}

// Inizializza o recupera la lista dei capisquadra aziendali (da Personale & Ruoli)
function getCapisquadraList() {
  if (Array.isArray(window.personale) && window.personale.length > 0) {
    return window.personale.filter(p => p.reparto === 'campo');
  }
  const savedPers = localStorage.getItem('agri_personale');
  if (savedPers) {
    try {
      const parsed = JSON.parse(savedPers);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.filter(p => p.reparto === 'campo');
      }
    } catch (e) {}
  }
  if (Array.isArray(window.capisquadra) && window.capisquadra.length > 0) {
    return window.capisquadra;
  }
  const saved = localStorage.getItem('agri_capisquadra');
  if (saved !== null) {
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        window.capisquadra = parsed;
        return window.capisquadra;
      }
    } catch (e) {}
  }
  return [];
}

// ========================================================
// RENDERING PRINCIPALE MONITOR RACCOLTA REALE
// ========================================================
function renderFieldSimulatorSection() {
  const container = document.getElementById('fieldSimulatorContainer');
  if (!container) return;

  const todayStr = getRealTodayStr();
  const botCfg = getBotCampoConfig();
  const allLots = getRealHarvestLots();
  const allFeed = getRealTelegramFeed();
  const capisquadraList = getCapisquadraList();

  // Assicura campo selezionato valido: se presente un carico recente, seleziona direttamente quel campo
  if (!harvestMonitorState.selectedFieldId || !farmFields.some(f => f.id === harvestMonitorState.selectedFieldId)) {
    if (allLots && allLots.length > 0 && allLots[0].campo) {
      const matchF = farmFields.find(f => f.name === allLots[0].campo || f.id === allLots[0].campo);
      if (matchF) {
        harvestMonitorState.selectedFieldId = matchF.id;
      }
    }
    if (!harvestMonitorState.selectedFieldId) {
      harvestMonitorState.selectedFieldId = farmFields.length > 0 ? farmFields[0].id : '';
    }
  }
  const currField = farmFields.find(f => f.id === harvestMonitorState.selectedFieldId) || farmFields[0];
  if (!currField) {
    container.innerHTML = `<div class="card" style="text-align:center; padding:30px; color:var(--muted);">Nessun campo censito nell'anagrafica aziendale.</div>`;
    return;
  }

  ensureFieldDimensions(currField);
  ensureFieldHarvestCycles(currField);
  const cycles = currField.harvestCycles || [];

  // Seleziona la coltura del campo
  if (cycles.length > 0) {
    if (!harvestMonitorState.selectedCropId || !cycles.some(cy => cy.cropId === harvestMonitorState.selectedCropId)) {
      harvestMonitorState.selectedCropId = cycles[0].cropId;
    }
  } else {
    if (!harvestMonitorState.selectedCropId || !harvests.some(h => h.id === harvestMonitorState.selectedCropId)) {
      harvestMonitorState.selectedCropId = harvests[0]?.id || 'fragole';
    }
  }

  const currCrop = harvests.find(c => c.id === harvestMonitorState.selectedCropId) || harvests[0];
  const containerName = currCrop ? (currCrop.harvestContainer || 'Cassa') : 'Cassa';
  const containerKg = currCrop ? (currCrop.harvestContainerWeight || 5) : 5;

  // Helper per matching flessibile del nome campo (es: "Campo 2", "campo 2", "2")
  const fieldMatches = (lCampo, f) => {
    if (!lCampo || !f) return false;
    const c1 = String(lCampo).toLowerCase().replace(/\s+/g, '').replace('@', '');
    const c2 = String(f.name || '').toLowerCase().replace(/\s+/g, '');
    const c3 = String(f.id || '').toLowerCase().replace(/\s+/g, '');
    return c1 === c2 || c1 === c3;
  };

  // Lotti registrati per il campo selezionato
  const fieldLots = allLots.filter(l => 
    (fieldMatches(l.campo, currField) || l.fieldId === currField.id)
  );

  const isAllView = (harvestMonitorState.logFilter === 'all');
  const targetLots = isAllView ? allLots : fieldLots;

  // Calcolo KPI reali da Telegram (su vista attuale)
  const targetTotalUnits = targetLots.reduce((sum, l) => sum + (Number(l.unita || l.count) || 0), 0);
  const targetTotalKg = targetLots.reduce((sum, l) => sum + (Number(l.kgStimati || l.totalKg) || 0), 0);
  const targetTotalQli = (targetTotalKg / 100).toFixed(2).replace('.', ',');

  // Calcolo Raccolti Ultima Settimana (ultimi 7 giorni)
  const nowTs = Date.now();
  const sevenDaysAgo = nowTs - (7 * 24 * 60 * 60 * 1000);
  const weekLots = targetLots.filter(l => {
    if (!l.timestamp) return true;
    const t = new Date(l.timestamp).getTime();
    return !isNaN(t) && t >= sevenDaysAgo;
  });
  const targetWeekUnits = weekLots.reduce((sum, l) => sum + (Number(l.unita || l.count) || 0), 0);

  // Calcolo Raccolti Oggi
  const todayLots = targetLots.filter(l => {
    if (!l.timestamp) return false;
    const d = new Date(l.timestamp);
    if (isNaN(d.getTime())) return false;
    const ds = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    return ds === todayStr;
  });
  const targetTodayUnits = todayLots.reduce((sum, l) => sum + (Number(l.unita || l.count) || 0), 0);

  // Calcolo resa agronomica attesa / Peso previsto
  let plantStats = { estKg: 1000, estHarvestUnits: 200, estUnits: 200 };
  if (typeof computePlantingStats === 'function' && currCrop) {
    plantStats = computePlantingStats(currCrop, currField.sqm);
  }
  const estYieldKg = Math.max(1, plantStats.estKg || 1000);
  const estYieldQli = (estYieldKg / 100).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const estTotalUnits = plantStats.estHarvestUnits || plantStats.estUnits || Math.ceil(estYieldKg / containerKg);
  const pctYield = Math.min(100, (targetTotalKg / estYieldKg) * 100);

  // Feed filtrato per il campo o globale
  const filteredFeed = harvestMonitorState.logFilter === 'all' 
    ? allFeed 
    : allFeed.filter(m => !m.campo || fieldMatches(m.campo, currField));

  // Tabella lotti filtrata
  const displayedLots = harvestMonitorState.logFilter === 'all' ? allLots : fieldLots;

  // Ultimo carico registrato
  const lastLot = targetLots.length > 0 ? targetLots[0] : null;
  let lastLotText = 'Nessun carico oggi';
  if (lastLot) {
    const t = lastLot.timestamp ? new Date(lastLot.timestamp).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '';
    lastLotText = `${lastLot.unita} ${lastLot.contenitore} alle ${t} (${lastLot.operaio || 'Operaio'})`;
  }

  // Costruzione HTML moderna, pulita e reattiva con Colonna Campi a Destra
  let html = `
    <!-- CONTENITORE PRINCIPALE CON COLONNA CAMPI A DESTRA -->
    <div style="display:grid; grid-template-columns: minmax(0, 1fr) 290px; gap:20px; align-items:start;">

      <!-- AREA SINISTRA/CENTRALE: KPI, LIVE FEED TELEGRAM & REGISTRO CARICHI -->
      <div style="min-width:0; display:flex; flex-direction:column; gap:18px;">

    <!-- KPI REALI DA TELEGRAM PER QUESTO CAMPO -->
    <div class="kpi-grid" style="margin-bottom:18px;">
      <div class="kpi teal">
        <div class="kpi-lbl">${isAllView ? 'Colli Raccolti (Tutti i Campi)' : 'Colli Raccolti Totali'}</div>
        <div class="kpi-num">${targetTotalUnits.toLocaleString('it-IT')} colli</div>
        <div class="kpi-sub">${targetLots.length} carichi registrati ${isAllView ? '(Tutti i Campi)' : `(${currField.name})`}</div>
      </div>

      <div class="kpi blue">
        <div class="kpi-lbl">${isAllView ? 'Raccolti Settimana (Tutti)' : 'Raccolti Ultima Settimana'}</div>
        <div class="kpi-num">${targetWeekUnits.toLocaleString('it-IT')} colli</div>
        <div class="kpi-sub">${weekLots.length} carichi negli ultimi 7 giorni</div>
      </div>

      <div class="kpi green">
        <div class="kpi-lbl">${isAllView ? 'Raccolti Oggi (Tutti)' : 'Raccolti Oggi'}</div>
        <div class="kpi-num">${targetTodayUnits.toLocaleString('it-IT')} colli</div>
        <div class="kpi-sub">${todayLots.length} carichi registrati oggi</div>
      </div>

      <div class="kpi amber">
        <div class="kpi-lbl">Peso Previsto</div>
        <div class="kpi-num">${estYieldQli} Q.li</div>
        <div class="kpi-sub">${estYieldKg.toLocaleString('it-IT')} kg stima resa (${currCrop.name})</div>
      </div>
    </div>

    <!-- BLOCCO 1: REGISTRO UFFICIALE CARICHI REALI (TABELLA A TUTTA LARGHEZZA) -->
    <div style="background:var(--surface); border:1.5px solid var(--border); border-radius:14px; padding:16px 18px; box-shadow:0 4px 18px rgba(0,0,0,0.3);">
      
      <!-- Intestazione Tabella e Filtri -->
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; flex-wrap:wrap; gap:10px;">
        <div>
          <h3 style="font-size:16px; font-weight:800; color:white; margin:0; display:flex; align-items:center; gap:8px;">
            <span>📋</span>
            <span>Registro Carichi Ufficiali Telegram</span>
            <span style="font-size:11px; background:rgba(16,185,129,0.18); color:#34D399; padding:2px 8px; border-radius:10px; font-weight:700;">${displayedLots.length} carichi</span>
          </h3>
          <div style="font-size:11.5px; color:var(--muted); margin-top:2px;">
            Carichi ricevuti dal bot Telegram, assegnati al campo e notificati alla bilancia magazzino.
          </div>
        </div>

        <div style="display:flex; align-items:center; gap:8px;">
          <!-- FILTRI VISTA: TUTTI I CAMPI vs CAMPO SELEZIONATO -->
          <div style="display:flex; align-items:center; gap:4px; background:rgba(0,0,0,0.3); padding:3px; border-radius:8px; border:1px solid rgba(255,255,255,0.08); margin-right:4px;">
            <button type="button" onclick="setHarvestLogFilter('all')" style="font-size:11px; font-weight:700; padding:4px 9px; border-radius:6px; cursor:pointer; border:none; ${harvestMonitorState.logFilter === 'all' ? 'background:#0284C7; color:white;' : 'background:transparent; color:#94A3B8;'}">
              Tutti i Campi (${allLots.length})
            </button>
            <button type="button" onclick="setHarvestLogFilter('current_field')" style="font-size:11px; font-weight:700; padding:4px 9px; border-radius:6px; cursor:pointer; border:none; ${harvestMonitorState.logFilter === 'current_field' ? 'background:#0284C7; color:white;' : 'background:transparent; color:#94A3B8;'}">
              Solo ${currField.name} (${fieldLots.length})
            </button>
          </div>

          <button type="button" class="action-btn" onclick="exportHarvestLotsCsv()" style="font-size:11px; padding:5px 10px; font-weight:700;">
            📥 Esporta CSV
          </button>
          <button type="button" class="action-btn" onclick="svuotaTuttiCarichi()" style="font-size:11px; padding:5px 11px; font-weight:700; background:rgba(239,68,68,0.18); border:1px solid rgba(239,68,68,0.45); color:#FCA5A5; display:inline-flex; align-items:center; gap:5px; border-radius:8px; cursor:pointer;" title="Cancella tutti i carichi registrati nel registro di raccolta">
            <span>🗑️</span>
            <span>Cancella Carichi</span>
          </button>
        </div>
      </div>

      <!-- Tabella Carichi Reali -->
      <div style="overflow-x:auto; border-radius:8px; border:1px solid rgba(255,255,255,0.08);">
        <table style="width:100%; border-collapse:collapse; font-size:12.5px; text-align:left;">
          <thead>
            <tr style="background:#0F172A; color:#94A3B8; font-weight:700; border-bottom:1px solid rgba(255,255,255,0.1); font-size:11.5px; text-transform:uppercase; letter-spacing:0.4px;">
              <th style="padding:10px 12px;">Ora / Data</th>
              <th style="padding:10px 12px;">Operaio / Mittente</th>
              <th style="padding:10px 12px;">Quantità</th>
              <th style="padding:10px 12px;">Peso Stimato</th>
              <th style="padding:10px 12px;">Canale</th>
              <th style="padding:10px 12px;">Stato Magazzino</th>
              <th style="padding:10px 12px; text-align:center;">Azioni</th>
            </tr>
          </thead>
          <tbody>
            ${displayedLots.length === 0 ? `
              <tr>
                <td colspan="7" style="text-align:center; padding:30px; color:#94A3B8;">
                  Nessun carico registrato per questo campo. Invia un messaggio su Telegram per iniziare!
                </td>
              </tr>
            ` : displayedLots.map(renderHarvestLotRow).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <!-- BLOCCO 2: STORICO LIVE FEED TELEGRAM (SOTTO AL REGISTRO CARICHI) -->
    <div style="background:var(--surface); border:1.5px solid var(--border); border-radius:14px; overflow:hidden; box-shadow:0 4px 18px rgba(0,0,0,0.3); display:flex; flex-direction:column;">
      
      <!-- Header Chat Telegram Reale -->
      <div style="background:#17212B; padding:12px 16px; border-bottom:1px solid rgba(255,255,255,0.08); display:flex; justify-content:space-between; align-items:center;">
        <div style="display:flex; align-items:center; gap:10px;">
          <div style="width:36px; height:36px; border-radius:50%; background:linear-gradient(135deg, #0EA5E9, #2563EB); display:flex; align-items:center; justify-content:center; font-size:18px;">
            🌾
          </div>
          <div>
            <div style="font-size:13.5px; font-weight:800; color:white; display:flex; align-items:center; gap:6px;">
              <span>Storico Chat & Feed Vocali Telegram</span>
              <span style="font-size:9.5px; background:#0284C7; color:white; padding:1px 5px; border-radius:4px; font-weight:700;">@${botCfg.name}</span>
            </div>
            <div style="font-size:11px; color:#4ADE80; font-weight:600;">Messaggi vocali e testuali degli operai interpretati in tempo reale dall'AI</div>
          </div>
        </div>

        <!-- Filtro Feed -->
        <div style="display:flex; align-items:center; gap:6px;">
          <span style="font-size:11px; color:#94A3B8; font-weight:600; margin-right:4px;">Mostra:</span>
          <button type="button" onclick="setHarvestLogFilter('current_field')" style="font-size:10.5px; font-weight:700; padding:4px 9px; border-radius:6px; cursor:pointer; background:${harvestMonitorState.logFilter === 'current_field' ? '#0284C7' : 'rgba(255,255,255,0.08)'}; color:white; border:none;">
            ${currField.name}
          </button>
          <button type="button" onclick="setHarvestLogFilter('all')" style="font-size:10.5px; font-weight:700; padding:4px 9px; border-radius:6px; cursor:pointer; background:${harvestMonitorState.logFilter === 'all' ? '#0284C7' : 'rgba(255,255,255,0.08)'}; color:white; border:none;">
            Tutti i Campi
          </button>
        </div>
      </div>

      <!-- Area Scorrevole Feed Messaggi Reali -->
      <div id="telegramFeedScrollArea" style="padding:16px; overflow-y:auto; max-height:440px; display:flex; flex-direction:column; gap:12px; background:#0E1621;">
        ${filteredFeed.length === 0 ? `
          <div style="text-align:center; padding:30px 15px; color:#94A3B8;">
            <div style="font-size:28px; margin-bottom:8px;">📡</div>
            <div style="font-size:13px; font-weight:700; color:white;">In attesa di messaggi da Telegram</div>
            <div style="font-size:11.5px; margin-top:4px; line-height:1.4;">
              Gli operai possono inviare note vocali o messaggi al bot Telegram.<br>
              I carichi appariranno qui automaticamente in pochi secondi!
            </div>
          </div>
        ` : filteredFeed.map(renderTelegramFeedBubble).join('')}
      </div>

      <!-- Footer Istruzioni & Link per gli Operai -->
      <div style="background:#17212B; padding:10px 16px; border-top:1px solid rgba(255,255,255,0.08); font-size:11.5px; color:#94A3B8; line-height:1.4; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
        <div style="display:flex; align-items:center; gap:8px;">
          <strong style="color:#38BDF8;">Come usano il Bot gli operai:</strong>
          <span>Gli operai possono inviare una nota vocale libera in qualsiasi lingua (es. <em>"Turno chiuso campo 2, fatte 123 casse"</em>).</span>
        </div>
        <span style="font-size:10.5px; background:rgba(52,211,153,0.15); color:#34D399; padding:2px 8px; border-radius:6px; font-weight:700;">🌐 Multilingua Nativo (Audio/Testo)</span>
      </div>
    </div>
    </div> <!-- Fine Area Sinistra (KPI + Feed + Tabella) -->

    <!-- COLONNA DESTRA: SELEZIONE VERTICALE DEI CAMPI AZIENDALI -->
    <div style="background:var(--surface); border:1.5px solid var(--border); border-radius:14px; padding:16px; box-shadow:0 4px 18px rgba(0,0,0,0.3); position:sticky; top:20px;">
      
      <!-- Intestazione Colonna Destra -->
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; padding-bottom:10px; border-bottom:1px solid rgba(255,255,255,0.08);">
        <div style="font-size:14px; font-weight:800; color:#FFFFFF; display:flex; align-items:center; gap:8px;">
          <span style="font-size:18px;">🌱</span>
          <span>Campi Aziendali</span>
        </div>
        <span style="font-size:11px; font-weight:700; background:rgba(45,212,191,0.15); color:#2DD4BF; padding:2px 8px; border-radius:10px;">
          ${farmFields.length} Campi
        </span>
      </div>

      <!-- Lista Verticale Campi -->
      <div style="display:flex; flex-direction:column; gap:10px;">
        ${farmFields.map(ff => {
          const isAct = (ff.id === currField.id);
          const lotsCount = allLots.filter(l => (l.campo === ff.name || l.campo === ff.id || l.fieldId === ff.id)).length;
          const cyc = (ff.harvestCycles && ff.harvestCycles.length > 0) ? ff.harvestCycles[0] : null;
          const crp = cyc ? (harvests.find(h => h.id === cyc.cropId) || { icon: '🌾', name: cyc.cropId }) : null;
          
          return `
            <button type="button" 
              onclick="onHarvestFieldTabClick('${ff.id}')"
              style="
                display:flex;
                flex-direction:column;
                gap:8px;
                padding:12px 14px;
                border-radius:10px;
                cursor:pointer;
                text-align:left;
                width:100%;
                transition:all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
                ${isAct ? `
                  background: linear-gradient(135deg, rgba(13,148,136,0.32) 0%, rgba(20,184,166,0.48) 100%);
                  border: 2px solid #2DD4BF;
                  box-shadow: 0 0 16px rgba(45,212,191,0.35);
                ` : `
                  background: rgba(8, 28, 18, 0.75);
                  border: 1px solid rgba(255, 255, 255, 0.1);
                `}
              "
              onmouseenter="if(!${isAct}){ this.style.borderColor='rgba(52,211,153,0.5)'; this.style.background='rgba(16,185,129,0.12)'; }"
              onmouseleave="if(!${isAct}){ this.style.borderColor='rgba(255,255,255,0.1)'; this.style.background='rgba(8,28,18,0.75)'; }"
            >
              <!-- Riga Superiore: Nome Campo + Numero Lotti -->
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <span style="font-size:14px; font-weight:800; ${isAct ? 'color:#FFFFFF;' : 'color:#E2E8F0;'} letter-spacing:0.3px;">
                  ${ff.name}
                </span>
                ${lotsCount > 0 ? `
                  <span style="
                    font-size:10.5px;
                    font-weight:900;
                    padding:2px 7px;
                    border-radius:10px;
                    ${isAct ? 'background:#042F2E; color:#2DD4BF;' : 'background:rgba(34,197,94,0.2); color:#4ADE80;'}
                  ">
                    ${lotsCount} lotti
                  </span>
                ` : ''}
              </div>

              <!-- Coltura Attiva Evidenziata -->
              ${crp 
                ? `<div style="
                     display:inline-flex;
                     align-items:center;
                     gap:6px;
                     font-size:12px;
                     font-weight:800;
                     padding:4px 9px;
                     border-radius:6px;
                     width:fit-content;
                     ${isAct ? `
                       background:#2DD4BF;
                       color:#042F2E;
                       box-shadow:0 2px 8px rgba(0,0,0,0.3);
                     ` : `
                       background:rgba(16, 185, 129, 0.22);
                       border:1.5px solid #10B981;
                       color:#ECFDF5;
                       box-shadow:0 1px 6px rgba(16,185,129,0.25);
                     `}
                   " title="Coltura attiva: ${crp.name}">
                     <span>${crp.icon}</span>
                     <span style="line-height:1.2;">${crp.name}</span>
                   </div>`
                : `<div style="
                     font-size:11px;
                     font-weight:700;
                     padding:3px 8px;
                     border-radius:6px;
                     background:rgba(148, 163, 184, 0.12);
                     border:1px solid rgba(148, 163, 184, 0.25);
                     color:#94A3B8;
                     width:fit-content;
                   ">
                     💤 A Riposo
                   </div>`
              }
            </button>
          `;
        }).join('')}
      </div>
    </div>

  </div> <!-- Fine Grid Principale con Colonna Campi a Destra -->

  <!-- MODALE MODIFICA CARICO REGISTRATO DALL'AI -->
  <div id="modalModificaCarico" style="display:none; position:fixed; top:0; left:0; width:100vw; height:100vh; background:rgba(0,0,0,0.8); z-index:9999; align-items:center; justify-content:center; backdrop-filter:blur(5px);">
    <div style="background:#0F2319; border:1.5px solid var(--border); border-radius:14px; width:92%; max-width:440px; padding:22px; box-shadow:0 12px 36px rgba(0,0,0,0.7); display:flex; flex-direction:column; gap:16px;">
      
      <!-- Intestazione Modale -->
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(255,255,255,0.08); padding-bottom:12px;">
        <h3 style="font-size:16px; font-weight:800; color:white; margin:0; display:flex; align-items:center; gap:8px;">
          <span>✏️</span>
          <span>Modifica Carico Registrato</span>
        </h3>
        <button type="button" onclick="chiudiModaleModificaCarico()" style="background:transparent; border:none; color:#94A3B8; font-size:18px; cursor:pointer; padding:4px;">✕</button>
      </div>

      <input type="hidden" id="editLotId" />

      <!-- Unità / Colli -->
      <div style="display:flex; flex-direction:column; gap:6px;">
        <label style="font-size:12px; font-weight:700; color:#CBD5E1;">Numero Colli / Unità:</label>
        <input type="number" id="editLotUnita" min="1" oninput="aggiornaKgModificaAutomatica()" style="background:#06140D; border:1px solid rgba(255,255,255,0.15); color:white; padding:9px 12px; border-radius:8px; font-size:14px; font-weight:700; outline:none;" />
      </div>

      <!-- Tipo Contenitore -->
      <div style="display:flex; flex-direction:column; gap:6px;">
        <label style="font-size:12px; font-weight:700; color:#CBD5E1;">Tipo Contenitore:</label>
        <select id="editLotContenitore" onchange="aggiornaKgModificaAutomatica()" style="background:#06140D; border:1px solid rgba(255,255,255,0.15); color:white; padding:9px 12px; border-radius:8px; font-size:13.5px; outline:none;">
          <option value="casse">casse</option>
          <option value="platoncini">platoncini</option>
          <option value="padelline">padelline</option>
          <option value="bins">bins / cassoni</option>
          <option value="colli">colli generici</option>
        </select>
      </div>

      <!-- Peso Stimato Totale (kg) -->
      <div style="display:flex; flex-direction:column; gap:6px;">
        <label style="font-size:12px; font-weight:700; color:#CBD5E1;">Peso Stimato Totale (kg):</label>
        <input type="number" step="0.5" id="editLotKg" style="background:#06140D; border:1px solid rgba(255,255,255,0.15); color:#FCD34D; padding:9px 12px; border-radius:8px; font-size:14px; font-weight:800; outline:none;" />
      </div>

      <!-- Note Operatore -->
      <div style="display:flex; flex-direction:column; gap:6px;">
        <label style="font-size:12px; font-weight:700; color:#CBD5E1;">Note Operatore / Correzioni:</label>
        <input type="text" id="editLotNote" placeholder="Es: conteggio verificato a mano dal titolare" style="background:#06140D; border:1px solid rgba(255,255,255,0.15); color:white; padding:9px 12px; border-radius:8px; font-size:13px; outline:none;" />
      </div>

      <!-- Azioni Modale -->
      <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:10px; padding-top:10px; border-top:1px solid rgba(255,255,255,0.08);">
        <button type="button" onclick="chiudiModaleModificaCarico()" style="background:rgba(255,255,255,0.08); border:none; color:white; padding:8px 15px; border-radius:8px; font-size:12.5px; font-weight:700; cursor:pointer;">
          Annulla
        </button>
        <button type="button" id="btnSalvaModifica" onclick="confermaSalvaModificaCarico()" style="background:linear-gradient(135deg, #0EA5E9, #0284C7); border:none; color:white; padding:8px 18px; border-radius:8px; font-size:12.5px; font-weight:800; cursor:pointer;">
          💾 Salva Modifiche
        </button>
      </div>

    </div>
  </div>
`;

  container.innerHTML = html;

  // Avvia polling in tempo reale se non ancora attivo
  ensureRealtimeTelegramPolling();
}

// Rendering bolla feed Telegram
function renderTelegramFeedBubble(m) {
  const isVoice = (m.type === 'voice');
  const timeStr = m.timestamp ? new Date(m.timestamp).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '12:00';
  
  return `
    <div style="display:flex; flex-direction:column; gap:6px;">
      <!-- Messaggio dell'operaio -->
      <div style="align-self:flex-end; max-width:88%; background:#2B5278; color:white; border-radius:12px 12px 2px 12px; padding:10px 14px; box-shadow:0 2px 6px rgba(0,0,0,0.25);">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:4px; font-size:10.5px; color:#93C5FD; font-weight:700;">
          <span>👤 ${m.sender || 'Operaio'} ${m.username ? `@${m.username}` : ''}</span>
          <span>${isVoice ? '🎙️ Nota Vocale' : '💬 Testo'}</span>
        </div>
        <div style="font-size:12.5px; line-height:1.4; word-break:break-word;">
          ${m.text || m.rawText || ''}
        </div>
        <div style="font-size:10px; text-align:right; color:#93C5FD; margin-top:4px; font-weight:700;">
          ${timeStr} • <span>✓✓</span>
        </div>
      </div>

      <!-- Risposta automatica di AgriAi Bot -->
      ${m.reply ? `
        <div style="align-self:flex-start; max-width:88%; background:#182533; border:1px solid rgba(56,189,248,0.3); color:white; border-radius:12px 12px 12px 2px; padding:10px 14px; box-shadow:0 2px 6px rgba(0,0,0,0.25);">
          <div style="font-size:10.5px; font-weight:800; color:#38BDF8; margin-bottom:4px; display:flex; align-items:center; gap:4px;">
            <span>🤖 AgriAi Bot</span>
            ${m.campo ? `<span style="font-size:10px; color:#94A3B8; font-weight:600;">[${m.campo}]</span>` : ''}
            ${m.lottoId ? `<span style="font-size:9.5px; background:rgba(34,197,94,0.2); color:#4ADE80; padding:1px 5px; border-radius:4px; font-weight:700;">${m.lottoId}</span>` : ''}
          </div>
          <div style="font-size:12px; line-height:1.4; word-break:break-word;">
            ${m.reply}
          </div>
          <div style="font-size:10px; text-align:right; color:#94A3B8; margin-top:4px;">
            ${timeStr}
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

// Rendering singola riga carico
function renderHarvestLotRow(lot, idx) {
  const d = lot.timestamp ? new Date(lot.timestamp) : new Date();
  const dateStr = d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' });
  const timeStr = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  const isStoccato = (lot.stato && lot.stato.toLowerCase().includes('stoccato'));

  return `
    <tr style="border-bottom:1px solid rgba(255,255,255,0.05); background:${idx % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)'};">
      <td style="padding:10px 12px; font-weight:700; color:white;">
        <div>${timeStr}</div>
        <div style="font-size:10.5px; color:#94A3B8;">${dateStr}</div>
      </td>
      <td style="padding:10px 12px; color:#CBD5E1;">
        <div style="font-weight:700; color:white; display:flex; align-items:center; gap:6px;">
          <span>${lot.operaio || 'Operaio'}</span>
          ${lot.campo ? `<span style="font-size:10px; background:rgba(45,212,191,0.2); color:#2DD4BF; border:1px solid rgba(45,212,191,0.4); padding:1px 6px; border-radius:4px; font-weight:800;">${lot.campo}</span>` : ''}
        </div>
        ${lot.username ? `<div style="font-size:10px; color:#38BDF8;">@${lot.username}</div>` : ''}
      </td>
      <td style="padding:10px 12px; font-weight:800; color:white;">
        ${lot.unita} ${lot.contenitore || 'colli'}
      </td>
      <td style="padding:10px 12px; font-weight:800; color:#FCD34D;">
        ${lot.kgStimati} kg <span style="font-size:10.5px; color:#94A3B8;">(~${(lot.kgStimati / 100).toFixed(2).replace('.', ',')} Q)</span>
      </td>
      <td style="padding:10px 12px;">
        <span style="font-size:11px; padding:2px 7px; border-radius:6px; background:${lot.tipoCanale === 'voice' ? 'rgba(56,189,248,0.15)' : 'rgba(148,163,184,0.15)'}; color:${lot.tipoCanale === 'voice' ? '#38BDF8' : '#CBD5E1'}; font-weight:700;">
          ${lot.tipoCanale === 'voice' ? '🎙️ Vocale' : '💬 Testo'}
        </span>
      </td>
      <td style="padding:10px 12px;">
        <span style="font-size:11px; padding:3px 8px; border-radius:12px; font-weight:700; background:${isStoccato ? 'rgba(34,197,94,0.15)' : 'rgba(234,179,8,0.15)'}; color:${isStoccato ? '#4ADE80' : '#FDE047'}; border:1px solid ${isStoccato ? 'rgba(34,197,94,0.3)' : 'rgba(234,179,8,0.3)'};">
          ${isStoccato ? '📦 In Cella Frigo' : '🚚 In Viaggio'}
        </span>
      </td>
      <td style="padding:8px 12px; text-align:center; white-space:nowrap;">
        <button type="button" 
          onclick="apriModaleModificaCarico('${lot.id}', ${lot.unita}, '${lot.contenitore || 'casse'}', ${lot.kgStimati}, '${(lot.note || '').replace(/'/g, "\\'")}')" 
          style="background:rgba(56,189,248,0.18); border:1px solid rgba(56,189,248,0.45); color:#38BDF8; padding:4px 8px; border-radius:6px; cursor:pointer; font-size:11px; font-weight:700; margin-right:5px; transition:all 0.15s ease;"
          onmouseenter="this.style.background='rgba(56,189,248,0.3)';"
          onmouseleave="this.style.background='rgba(56,189,248,0.18)';"
          title="Modifica valori registrati dall'AI">
          ✏️ Modifica
        </button>
        <button type="button" 
          onclick="eliminaSingoloCarico('${lot.id}')" 
          style="background:rgba(239,68,68,0.18); border:1px solid rgba(239,68,68,0.45); color:#FCA5A5; padding:4px 8px; border-radius:6px; cursor:pointer; font-size:11px; font-weight:700; transition:all 0.15s ease;"
          onmouseenter="this.style.background='rgba(239,68,68,0.3)';"
          onmouseleave="this.style.background='rgba(239,68,68,0.18)';"
          title="Elimina definitivamente carico">
          🗑️
        </button>
      </td>
    </tr>
  `;
}

// ========================================================
// AZIONI UTENTE & GESTIONE SELEZIONI
// ========================================================
function onHarvestFieldTabClick(fieldId) {
  harvestMonitorState.selectedFieldId = fieldId;
  const f = farmFields.find(x => x.id === fieldId);
  if (f && Array.isArray(f.harvestCycles) && f.harvestCycles.length > 0) {
    harvestMonitorState.selectedCropId = f.harvestCycles[0].cropId;
  }
  renderFieldSimulatorSection();
}

function setHarvestLogFilter(filterType) {
  harvestMonitorState.logFilter = filterType;
  renderFieldSimulatorSection();
}

// Sincronizzazione manuale con il server
async function manualSyncRealtimeTelegram() {
  const lbl = document.getElementById('syncBtnLabel');
  if (lbl) lbl.textContent = 'Aggiornamento...';
  
  await fetchLiveTelegramUpdates();
  
  if (lbl) lbl.textContent = 'Aggiornato!';
  setTimeout(() => {
    if (lbl) lbl.textContent = 'Sincronizza Ora';
  }, 1500);
  
  renderFieldSimulatorSection();
}

// Polling in tempo reale (ogni 4 secondi)
async function fetchLiveTelegramUpdates() {
  try {
    const res = await fetch('/api/raccolte/live', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (data && data.ok) {
        let hasChanges = false;
        
        if (Array.isArray(data.lottiRaccolto)) {
          const prevCount = (window.lottiRaccolto || []).length;
          if (data.lottiRaccolto.length > 0) {
            window.lottiRaccolto = data.lottiRaccolto;
            localStorage.setItem('agri_lotti_raccolto', JSON.stringify(data.lottiRaccolto));
            if (data.lottiRaccolto.length !== prevCount) hasChanges = true;
          } else {
            // Protezione anti-azzeramento: se il server si è riavviato vuoto (es. redeploy Render),
            // preserva i carichi già salvati nel browser
            const localSaved = localStorage.getItem('agri_lotti_raccolto');
            if (localSaved) {
              try {
                const parsed = JSON.parse(localSaved);
                if (Array.isArray(parsed) && parsed.length > 0) {
                  window.lottiRaccolto = parsed;
                  if (parsed.length !== prevCount) hasChanges = true;
                }
              } catch(e) {}
            }
          }
        }
        
        if (Array.isArray(data.telegramFeed)) {
          const prevFeedCount = (window.telegramFeed || []).length;
          if (data.telegramFeed.length > 0) {
            window.telegramFeed = data.telegramFeed;
            localStorage.setItem('agri_telegram_feed', JSON.stringify(data.telegramFeed));
            if (data.telegramFeed.length !== prevFeedCount) hasChanges = true;
          } else {
            const localFeed = localStorage.getItem('agri_telegram_feed');
            if (localFeed) {
              try {
                const parsedF = JSON.parse(localFeed);
                if (Array.isArray(parsedF) && parsedF.length > 0) {
                  window.telegramFeed = parsedF;
                  if (parsedF.length !== prevFeedCount) hasChanges = true;
                }
              } catch(e) {}
            }
          }
        }

        if (Array.isArray(data.capisquadra) && data.capisquadra.length > 0) {
          window.capisquadra = data.capisquadra;
          localStorage.setItem('agri_capisquadra', JSON.stringify(data.capisquadra));
        }

        harvestMonitorState.lastSyncTime = new Date();
        return hasChanges;
      }
    }
  } catch (e) {}
  return false;
}

function ensureRealtimeTelegramPolling() {
  if (harvestMonitorState.pollingInterval) return;
  
  harvestMonitorState.pollingInterval = setInterval(async () => {
    // Polling solo se la pagina Raccolta nei Campi è visibile
    const page = document.getElementById('sector-simulatore-campo');
    if (!page || !page.classList.contains('active')) return;

    const hasNewData = await fetchLiveTelegramUpdates();
    if (hasNewData) {
      renderFieldSimulatorSection();
      if (typeof showToast === 'function') {
        showToast('🔔 Nuovo carico registrato da Telegram!');
      }
    }
  }, 4000);
}

// Modal per registrare manualmente un carico o fare test
function openQuickManualHarvestModal() {
  const currField = farmFields.find(f => f.id === harvestMonitorState.selectedFieldId) || farmFields[0];
  const currCrop = harvests.find(c => c.id === harvestMonitorState.selectedCropId) || harvests[0];
  const containerName = currCrop ? (currCrop.harvestContainer || 'Cassa') : 'Cassa';
  const containerKg = currCrop ? (currCrop.harvestContainerWeight || 5) : 5;

  let modal = document.getElementById('quickHarvestModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'quickHarvestModal';
    modal.style.position = 'fixed';
    modal.style.top = '0';
    modal.style.left = '0';
    modal.style.width = '100vw';
    modal.style.height = '100vh';
    modal.style.background = 'rgba(0,0,0,0.75)';
    modal.style.display = 'flex';
    modal.style.alignItems = 'center';
    modal.style.justifyContent = 'center';
    modal.style.zIndex = '99999';
    modal.style.backdropFilter = 'blur(4px)';
    document.body.appendChild(modal);
  }

  modal.innerHTML = `
    <div style="background:#0F172A; border:1.5px solid rgba(56,189,248,0.4); border-radius:16px; width:90%; max-width:500px; padding:24px; box-shadow:0 20px 40px rgba(0,0,0,0.6); color:white;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; border-bottom:1px solid rgba(255,255,255,0.1); padding-bottom:12px;">
        <h3 style="margin:0; font-size:17px; font-weight:800; color:#38BDF8; display:flex; align-items:center; gap:8px;">
          <span>📦</span>
          <span>Registra Carico Raccolta</span>
        </h3>
        <button type="button" onclick="closeQuickManualHarvestModal()" style="background:none; border:none; color:#94A3B8; font-size:20px; cursor:pointer; font-weight:bold;">&times;</button>
      </div>

      <div style="display:flex; flex-direction:column; gap:12px; margin-bottom:18px;">
        <div>
          <label style="display:block; font-size:11px; font-weight:800; color:#94A3B8; text-transform:uppercase; margin-bottom:4px;">Campo:</label>
          <select id="modalFieldSelect" style="width:100%; padding:8px 10px; border-radius:8px; background:#1E293B; color:white; border:1px solid rgba(255,255,255,0.15); font-weight:700;">
            ${farmFields.map(f => `<option value="${f.name}" ${f.id === currField.id ? 'selected' : ''}>${f.name} (${f.type || 'Serra'})</option>`).join('')}
          </select>
        </div>

        <div>
          <label style="display:block; font-size:11px; font-weight:800; color:#94A3B8; text-transform:uppercase; margin-bottom:4px;">Coltura:</label>
          <select id="modalCropSelect" style="width:100%; padding:8px 10px; border-radius:8px; background:#1E293B; color:white; border:1px solid rgba(255,255,255,0.15); font-weight:700;">
            ${harvests.map(h => `<option value="${h.name}" ${h.id === currCrop.id ? 'selected' : ''}>${h.icon} ${h.name}</option>`).join('')}
          </select>
        </div>

        <div style="display:grid; grid-template-columns: 1fr 1fr; gap:10px;">
          <div>
            <label style="display:block; font-size:11px; font-weight:800; color:#94A3B8; text-transform:uppercase; margin-bottom:4px;">Numero Colli:</label>
            <input type="number" id="modalUnitsInput" value="30" min="1" max="10000" style="width:100%; padding:8px 10px; border-radius:8px; background:#1E293B; color:#38BDF8; font-size:18px; font-weight:900; border:1px solid rgba(56,189,248,0.4); text-align:center;">
          </div>
          <div>
            <label style="display:block; font-size:11px; font-weight:800; color:#94A3B8; text-transform:uppercase; margin-bottom:4px;">Contenitore:</label>
            <input type="text" id="modalContainerInput" value="${containerName} (${containerKg} kg)" style="width:100%; padding:8px 10px; border-radius:8px; background:#1E293B; color:white; font-weight:700; border:1px solid rgba(255,255,255,0.15);">
          </div>
        </div>

        <div>
          <label style="display:block; font-size:11px; font-weight:800; color:#94A3B8; text-transform:uppercase; margin-bottom:4px;">Operaio / Caposquadra:</label>
          <input type="text" id="modalWorkerInput" value="Mario Rossi (Caposquadra)" style="width:100%; padding:8px 10px; border-radius:8px; background:#1E293B; color:white; font-weight:700; border:1px solid rgba(255,255,255,0.15);">
        </div>

        <div>
          <label style="display:block; font-size:11px; font-weight:800; color:#94A3B8; text-transform:uppercase; margin-bottom:4px;">Messaggio / Nota:</label>
          <input type="text" id="modalMsgInput" value="Raccolta filari completata e caricata su pallet" style="width:100%; padding:8px 10px; border-radius:8px; background:#1E293B; color:#CBD5E1; font-size:12px; border:1px solid rgba(255,255,255,0.15);">
        </div>
      </div>

      <div style="display:flex; justify-content:flex-end; gap:10px;">
        <button type="button" onclick="closeQuickManualHarvestModal()" class="action-btn" style="padding:8px 14px; font-weight:700;">Annulla</button>
        <button type="button" onclick="submitQuickManualHarvest()" class="action-btn teal" style="padding:8px 18px; font-weight:800; background:#0284C7; color:white;">💾 Salva Carico Reale</button>
      </div>
    </div>
  `;
  modal.style.display = 'flex';
}

function closeQuickManualHarvestModal() {
  const modal = document.getElementById('quickHarvestModal');
  if (modal) modal.style.display = 'none';
}

async function submitQuickManualHarvest() {
  const campo = document.getElementById('modalFieldSelect')?.value || 'Campo 1';
  const coltura = document.getElementById('modalCropSelect')?.value || 'Fragole';
  const unita = parseInt(document.getElementById('modalUnitsInput')?.value || 30);
  const contenitore = document.getElementById('modalContainerInput')?.value || 'Cassa';
  const operaio = document.getElementById('modalWorkerInput')?.value || 'Caposquadra';
  const messaggio = document.getElementById('modalMsgInput')?.value || '';
  
  // Stima peso
  let unitKg = 5;
  const matchKg = contenitore.match(/(\d+[\.,]?\d*)\s*kg/i);
  if (matchKg) unitKg = parseFloat(matchKg[1].replace(',', '.'));
  const kgStimati = unita * unitKg;

  const payload = {
    campo,
    coltura,
    unita,
    contenitore,
    kgStimati,
    operaio,
    messaggio,
    tipoCanale: 'text'
  };

  try {
    const res = await fetch('/api/raccolte/registra-manuale', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      const data = await res.json();
      if (data.lotto) {
        if (!Array.isArray(window.lottiRaccolto)) window.lottiRaccolto = [];
        window.lottiRaccolto.unshift(data.lotto);
      }
    }
  } catch (e) {
    // Fallback locale immediato
    const nowIso = new Date().toISOString();
    const fallbackLotto = {
      id: `LOT-${Date.now().toString().slice(-8)}`,
      timestamp: nowIso,
      campo,
      coltura,
      unita,
      contenitore,
      kgStimati,
      stato: "In Viaggio Verso Magazzino",
      operaio,
      tipoCanale: "text",
      testoTrascritto: messaggio
    };
    if (!Array.isArray(window.lottiRaccolto)) window.lottiRaccolto = [];
    window.lottiRaccolto.unshift(fallbackLotto);

    if (!Array.isArray(window.telegramFeed)) window.telegramFeed = [];
    window.telegramFeed.unshift({
      id: `tg_${Date.now()}`,
      timestamp: nowIso,
      role: "campo",
      sender: operaio,
      type: "text",
      text: messaggio,
      reply: `✅ Carico registrato con lotto ${fallbackLotto.id}`,
      campo,
      prodotto: coltura,
      quantita: `${unita} ${contenitore}`,
      kg: kgStimati,
      lottoId: fallbackLotto.id
    });
  }

  closeQuickManualHarvestModal();
  renderFieldSimulatorSection();
  if (typeof showToast === 'function') {
    showToast(`✅ Carico registrato con successo: ${unita} ${contenitore} di ${coltura}!`);
  }
}

// Esportazione CSV carichi reali
function exportHarvestLotsCsv() {
  const lots = getRealHarvestLots();
  if (!lots || lots.length === 0) {
    alert("Nessun carico registrato da esportare.");
    return;
  }

  let csv = "ID_Lotto;Data_Ora;Campo;Operaio;Account_Telegram;Coltura;Contenitore;Colli;Kg_Stimati;Canale;Stato_Magazzino\n";
  lots.forEach(l => {
    const dt = l.timestamp || '';
    csv += `"${l.id}";"${dt}";"${l.campo}";"${l.operaio || ''}";"${l.username || ''}";"${l.coltura}";"${l.contenitore}";${l.unita};${l.kgStimati};"${l.tipoCanale || ''}";"${l.stato || ''}"\n`;
  });

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Carichi_Raccolta_AgriAi_${getRealTodayStr()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// Cancellazione di tutti i carichi registrati
async function svuotaTuttiCarichi() {
  const lots = getRealHarvestLots() || [];
  if (lots.length === 0) {
    if (typeof showToast === 'function') {
      showToast('ℹ️ Nessun carico registrato da cancellare.');
    } else {
      alert('Nessun carico registrato da cancellare.');
    }
    return;
  }

  const ok = confirm(`Confermi di voler cancellare tutti i ${lots.length} carichi registrati? L'operazione azzererà il registro ufficiale e i totali raccolti.`);
  if (!ok) return;

  try {
    // Svuota array in memoria e localStorage
    window.lottiRaccolto = [];
    window.telegramFeed = [];
    localStorage.setItem('agri_lotti_raccolto', JSON.stringify([]));
    localStorage.setItem('agri_telegram_feed', JSON.stringify([]));

    // Notifica backend per svuotare lo stato salvato su disco
    try {
      await fetch('/api/raccolte/svuota', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ azione: 'svuota' })
      });
    } catch (e) {
      console.warn('Avviso sincronizzazione server:', e);
    }

    renderFieldSimulatorSection();

    if (typeof showToast === 'function') {
      showToast('🗑️ Tutti i carichi registrati sono stati cancellati.');
    }
  } catch (err) {
    console.error('Errore durante la cancellazione carichi:', err);
    alert('Errore durante la cancellazione: ' + err.message);
  }
}

// Inizializza al caricamento
window.renderFieldSimulatorSection = renderFieldSimulatorSection;
window.onHarvestFieldTabClick = onHarvestFieldTabClick;
window.setHarvestLogFilter = setHarvestLogFilter;
window.manualSyncRealtimeTelegram = manualSyncRealtimeTelegram;
window.openQuickManualHarvestModal = openQuickManualHarvestModal;
window.closeQuickManualHarvestModal = closeQuickManualHarvestModal;
window.submitQuickManualHarvest = submitQuickManualHarvest;
window.exportHarvestLotsCsv = exportHarvestLotsCsv;
window.svuotaTuttiCarichi = svuotaTuttiCarichi;
window.apriModaleModificaCarico = apriModaleModificaCarico;
window.chiudiModaleModificaCarico = chiudiModaleModificaCarico;
window.aggiornaKgModificaAutomatica = aggiornaKgModificaAutomatica;
window.confermaSalvaModificaCarico = confermaSalvaModificaCarico;
window.eliminaSingoloCarico = eliminaSingoloCarico;

// ========================================================
// GESTIONE MODIFICA ED ELIMINAZIONE CARICHI AI
// ========================================================
function apriModaleModificaCarico(lotId, unita, contenitore, kgStimati, note) {
  const modal = document.getElementById('modalModificaCarico');
  if (!modal) return;
  
  document.getElementById('editLotId').value = lotId || '';
  document.getElementById('editLotUnita').value = unita || 1;
  document.getElementById('editLotContenitore').value = contenitore || 'casse';
  document.getElementById('editLotKg').value = kgStimati || 0;
  document.getElementById('editLotNote').value = note || '';
  
  modal.style.display = 'flex';
}

function chiudiModaleModificaCarico() {
  const modal = document.getElementById('modalModificaCarico');
  if (modal) modal.style.display = 'none';
}

function aggiornaKgModificaAutomatica() {
  const unita = parseInt(document.getElementById('editLotUnita').value, 10) || 0;
  const cont = document.getElementById('editLotContenitore').value;
  let unitKg = 5.0; // default casse pomodoro/verdura
  if (cont === 'padelline' || cont === 'platoncini') unitKg = 2.5;
  if (cont === 'bins') unitKg = 300.0;
  
  const kgField = document.getElementById('editLotKg');
  if (kgField && unita > 0) {
    kgField.value = (unita * unitKg).toFixed(1);
  }
}

async function confermaSalvaModificaCarico() {
  const lotId = document.getElementById('editLotId').value;
  const unita = parseInt(document.getElementById('editLotUnita').value, 10) || 1;
  const contenitore = document.getElementById('editLotContenitore').value;
  const kgStimati = parseFloat(document.getElementById('editLotKg').value) || 0;
  const note = document.getElementById('editLotNote').value;
  
  const btn = document.getElementById('btnSalvaModifica');
  if (btn) btn.textContent = 'Salvataggio...';

  // 1. Aggiorna in memoria locale
  const lots = window.lottiRaccolto || [];
  const target = lots.find(l => l.id === lotId);
  if (target) {
    target.unita = unita;
    target.contenitore = contenitore;
    target.kgStimati = kgStimati;
    target.note = note;
  }
  localStorage.setItem('agri_lotti_raccolto', JSON.stringify(lots));

  // 2. Invia al backend e al database persistente
  try {
    await fetch('/api/raccolte/modifica', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: lotId,
        unita: unita,
        contenitore: contenitore,
        kgStimati: kgStimati,
        note: note
      })
    });
  } catch (err) {
    console.warn('[EDIT] Errore sincronizzazione backend:', err);
  }

  chiudiModaleModificaCarico();
  renderFieldSimulatorSection();
  
  if (typeof showToast === 'function') {
    showToast(`✅ Carico modificato: ${unita} ${contenitore} (~${kgStimati} kg)`);
  }
}

async function eliminaSingoloCarico(lotId) {
  const ok = confirm(`Vuoi davvero eliminare definitivamente questo carico (${lotId})?`);
  if (!ok) return;

  // 1. Rimuovi dall'array locale
  window.lottiRaccolto = (window.lottiRaccolto || []).filter(l => l.id !== lotId);
  localStorage.setItem('agri_lotti_raccolto', JSON.stringify(window.lottiRaccolto));

  // 2. Elimina dal database persistente del server
  try {
    await fetch('/api/raccolte/elimina-singolo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: lotId })
    });
  } catch (err) {
    console.warn('[DELETE] Errore cancellazione server:', err);
  }

  renderFieldSimulatorSection();
  
  if (typeof showToast === 'function') {
    showToast(`🗑️ Carico ${lotId} eliminato con successo.`);
  }
}

// Inizializza al caricamento
window.renderFieldSimulatorSection = renderFieldSimulatorSection;
window.onHarvestFieldTabClick = onHarvestFieldTabClick;
window.setHarvestLogFilter = setHarvestLogFilter;
window.manualSyncRealtimeTelegram = manualSyncRealtimeTelegram;
window.openQuickManualHarvestModal = openQuickManualHarvestModal;
window.closeQuickManualHarvestModal = closeQuickManualHarvestModal;
window.submitQuickManualHarvest = submitQuickManualHarvest;
window.exportHarvestLotsCsv = exportHarvestLotsCsv;
window.svuotaTuttiCarichi = svuotaTuttiCarichi;
window.eliminaSingoloCarico = eliminaSingoloCarico;

// Sincronizzazione immediata automatica all'avvio
if (typeof fetchLiveTelegramUpdates === 'function') {
  fetchLiveTelegramUpdates().then(() => {
    if (typeof renderFieldSimulatorSection === 'function') {
      const sec = document.getElementById('settore-simulatore-campo');
      if (sec && sec.style.display !== 'none') {
        renderFieldSimulatorSection();
      }
    }
  });
}

// Sincronizzazione immediata automatica all'avvio
if (typeof fetchLiveTelegramUpdates === 'function') {
  fetchLiveTelegramUpdates().then(() => {
    if (typeof renderFieldSimulatorSection === 'function') {
      const sec = document.getElementById('settore-simulatore-campo');
      if (sec && sec.style.display !== 'none') {
        renderFieldSimulatorSection();
      }
    }
  });
}
