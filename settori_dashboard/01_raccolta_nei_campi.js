/**
 * AiGrario — Dashboard Titolare
 * Modulo: 01_raccolta_nei_campi.js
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
  logFilter: 'current_field',
  activeView: 'overview', // 'overview' (schede per ogni campo) | 'detail' (dettaglio campo selezionato)
  isSyncing: false,
  lastSyncTime: null,
  activeDateFilter: 'today',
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

// Recupera configurazione bot centrale (con fallback a botCampo) da window o JSON
function getBotCampoConfig() {
  const tbRoot = window.telegramBots || {};
  const tbCent = tbRoot.botCentrale || {};
  const tb = ((tbCent.token || '').trim() || (tbCent.name || '').trim())
    ? tbCent
    : (tbRoot.botCampo || {});
  return {
    name: tb.name || 'AiGrario_bot',
    token: tb.token || '',
    active: tb.active !== false
  };
}

// Inizializza o recupera la lista dei capisquadra aziendali (da Personale & Ruoli)
function getCapisquadraList() {
  let list = [];
  if (Array.isArray(window.personale) && window.personale.length > 0) {
    list = window.personale.filter(p => p.reparto === 'campo');
  } else {
    const savedPers = localStorage.getItem('agri_personale');
    if (savedPers) {
      try {
        const parsed = JSON.parse(savedPers);
        if (Array.isArray(parsed) && parsed.length > 0) {
          list = parsed.filter(p => p.reparto === 'campo');
        }
      } catch (e) {}
    }
  }
  if (list.length === 0 && Array.isArray(window.capisquadra) && window.capisquadra.length > 0) {
    list = window.capisquadra;
  }
  if (list.length === 0) {
    const saved = localStorage.getItem('agri_capisquadra');
    if (saved !== null) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          list = parsed;
        }
      } catch (e) {}
    }
  }

  // Normalizza proprietà Telegram (chatId / telegramChatId e username / telegramUsername)
  return list.map(c => ({
    ...c,
    chatId: c.chatId || c.telegramChatId || '',
    telegramChatId: c.telegramChatId || c.chatId || '',
    username: c.username || c.telegramUsername || '',
    telegramUsername: c.telegramUsername || c.username || ''
  }));
}

// Helper per ottenere i capisquadra destinati/assegnati ad uno specifico campo
function getCapisquadraForField(field) {
  const capisquadra = getCapisquadraList();
  if (!field || !Array.isArray(capisquadra)) return [];
  
  const fieldMatchesLocal = (fVal, f) => {
    if (!fVal || !f) return false;
    const c2 = String(f.name || '').toLowerCase().replace(/\s+/g, '');
    const c3 = String(f.id || '').toLowerCase().replace(/\s+/g, '');
    const parts = String(fVal).split(',').map(s => s.trim()).filter(Boolean);
    return parts.some(part => {
      const c1 = part.toLowerCase().replace(/\s+/g, '').replace('@', '');
      return c1 === c2 || c1 === c3;
    });
  };

  return capisquadra.filter(cs => {
    const assignedField = cs.campoAssegnato || cs.assegnazione || cs.campo || cs.mansione || '';
    return fieldMatchesLocal(assignedField, field);
  });
}

// ========================================================
// RENDERING PRINCIPALE MONITOR RACCOLTA REALE
// ========================================================
function renderFieldSimulatorSection(forceOverview = false) {
  if (forceOverview === true) {
    harvestMonitorState.activeView = 'overview';
  }

  const container = document.getElementById('fieldSimulatorContainer');
  if (!container) return;

  if (harvestMonitorState.activeView === 'overview') {
    renderHarvestFieldsOverview();
  } else {
    renderHarvestFieldDetail();
  }
}

// --------------------------------------------------------
// VISTA 1: PANORAMICA SCHEDE CAMPI AZIENDALI
// --------------------------------------------------------
function renderHarvestFieldsOverview() {
  const container = document.getElementById('fieldSimulatorContainer');
  if (!container) return;

  // Aggiorna header: nasconde freccia indietro e resetta stato campo attivo
  const btnBack = document.getElementById('btnTornaPanoramicaCampiHeader');
  if (btnBack) btnBack.style.display = 'none';
  const pageTitle = document.getElementById('harvestPageTitle');
  if (pageTitle) {
    pageTitle.style.display = 'inline-flex';
    pageTitle.style.alignItems = 'center';
    pageTitle.style.gap = '10px';
    pageTitle.style.flexWrap = 'wrap';
    pageTitle.innerHTML = `<img src="/bot_avatars/icon_campo.jpg" alt="Campo" style="width:28px; height:28px; border-radius:8px; object-fit:cover; flex-shrink:0;" onerror="this.outerHTML='<span>🌾</span>';"><span>Raccolta nei Campi Aziendali</span><span style="font-size:12px; background:rgba(52,211,153,0.18); color:#34D399; border:1px solid rgba(52,211,153,0.32); padding:3px 11px; border-radius:999px; font-weight:800;">${farmFields.length} ${farmFields.length === 1 ? 'Campo Attivo' : 'Campi Attivi'}</span>`;
    pageTitle.style.cursor = 'default';
    pageTitle.onclick = null;
    pageTitle.title = '';
  }
  const pageSub = document.getElementById('harvestPageSubtitle');
  if (pageSub) pageSub.textContent = 'Seleziona un campo per monitorare i carichi raccolti e i messaggi Telegram in tempo reale.';
  const headerRight = document.getElementById('harvestHeaderRight');
  if (headerRight) {
    headerRight.innerHTML = '';
  }

  const todayStr = getRealTodayStr();
  const allLots = getRealHarvestLots();
  const nowTs = Date.now();
  const sevenDaysAgo = nowTs - (7 * 24 * 60 * 60 * 1000);

  const fieldMatches = (lCampo, f) => {
    if (!lCampo || !f) return false;
    const c1 = String(lCampo).toLowerCase().replace(/\s+/g, '').replace('@', '');
    const c2 = String(f.name || '').toLowerCase().replace(/\s+/g, '');
    const c3 = String(f.id || '').toLowerCase().replace(/\s+/g, '');
    return c1 === c2 || c1 === c3;
  };

  const totalUnitsAll = allLots.reduce((sum, l) => sum + (Number(l.unita || l.count) || 0), 0);
  const totalKgAll = allLots.reduce((sum, l) => sum + (Number(l.kgStimati || l.totalKg) || 0), 0);
  const totalQliAll = (totalKgAll / 100).toFixed(2).replace('.', ',');

  let html = `
    <!-- Tabella Campi Aziendali (Desktop) -->
    <div class="campi-desktop-table" style="background: linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border: 1.5px solid rgba(52, 211, 153, 0.25); border-radius: 14px; overflow-x: auto; box-shadow: 0 8px 24px rgba(0,0,0,0.35);">
      <table style="width: 100%; border-collapse: collapse; table-layout: auto; text-align: left;">
        <thead>
          <tr style="background: rgba(0,0,0,0.35); border-bottom: 1px solid rgba(52,211,153,0.22);">
            <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; color: #94A3B8; padding: 11px 10px 11px 14px; white-space: nowrap;">Campo</th>
            <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; color: #94A3B8; padding: 11px 10px; white-space: nowrap;">Destinato a</th>
            <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; color: #94A3B8; padding: 11px 10px; white-space: nowrap;">Caposquadra</th>
            <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; color: #94A3B8; padding: 11px 10px; white-space: nowrap; text-align: left;">Raccolto Oggi</th>
            <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; color: #94A3B8; padding: 11px 10px; white-space: nowrap; text-align: right;">Peso Previsto</th>
            <th style="font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; color: #94A3B8; padding: 11px 14px 11px 10px; white-space: nowrap; text-align: right;">Registro</th>
          </tr>
        </thead>
        <tbody>
          ${farmFields.length === 0 ? `
            <tr>
              <td colspan="6" style="padding: 32px 16px; text-align: center; color: #94A3B8; font-size: 13px;">Nessun campo configurato.</td>
            </tr>
          ` : farmFields.map(ff => {
            // Lotti del campo
            const fieldLots = allLots.filter(l => (fieldMatches(l.campo, ff) || l.fieldId === ff.id));
            
            // Raccolti Oggi
            const todayLots = fieldLots.filter(l => {
              if (!l.timestamp) return false;
              const d = new Date(l.timestamp);
              if (isNaN(d.getTime())) return false;
              const ds = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
              return ds === todayStr;
            });
            const todayUnits = todayLots.reduce((sum, l) => sum + (Number(l.unita || l.count) || 0), 0);

            // Coltura e Contenitore (priorità a Raccolto Destinato da Campi in Raccolta, valido solo se presente in Prodotti in Raccolta)
            const rawDestName = String(ff.raccoltoDestinato || '').trim();
            const prodList = Array.isArray(window.prodottiRaccoltoConfig) ? window.prodottiRaccoltoConfig : [];
            const prodMatch = rawDestName
              ? prodList.find(p => String(p.name || '').trim().toLowerCase() === rawDestName.toLowerCase())
              : null;
            const destName = (rawDestName && (prodList.length === 0 || prodMatch)) ? rawDestName : '';
            if (rawDestName && !destName) {
              ff.raccoltoDestinato = '';
            }
            const prefCont = String(ff.contenitoreRaccolta || '').trim().toLowerCase();
            const crp = destName
              ? (
                  (prefCont && harvests.find(h => String(h.name || '').trim().toLowerCase() === destName.toLowerCase() && String(h.harvestContainer || '').trim().toLowerCase() === prefCont))
                  || [...harvests].reverse().find(h => String(h.name || '').trim().toLowerCase() === destName.toLowerCase())
                )
              : null;
            const todayBreakdown = todayLots.reduce((acc, l) => {
              const b = _computeLotWeightBreakdown(l, crp);
              acc.netKg += b.netKg;
              acc.tareKg += b.tareKg;
              acc.grossKg += b.grossKg;
              return acc;
            }, { netKg: 0, tareKg: 0, grossKg: 0 });
            const todayKg = todayBreakdown.netKg;
            const todayQliStr = (todayKg / 100).toFixed(3).replace('.', ',') + ' Q.li';
            const todayGrossQliStr = (todayBreakdown.grossKg / 100).toFixed(3).replace('.', ',') + ' Q.li';
            const todayTareQliStr = (todayBreakdown.tareKg / 100).toFixed(3).replace('.', ',') + ' Q.li';
            const cropIcon = destName ? ((prodMatch && prodMatch.icon) || (crp && crp.icon) || '🌱') : '—';
            const cropName = destName || 'Da assegnare';
            const containerName = String(ff.contenitoreRaccolta || '').trim();
            const containerShortLabel = containerName
              ? containerName
                  .split(',')
                  .map(s => {
                    const clean = s.replace(/\s*\([^)]*\)/g, '').trim();
                    const low = clean.toLowerCase();
                    if (low === 'cst' || low === 'cts' || low.includes('cassa')) return 'CTS';
                    if (low.includes('bin') || low.includes('casson')) return 'BNS';
                    return clean;
                  })
                  .filter(Boolean)
                  .join(', ')
              : '';

            // Caposquadra assegnato
            const capis = getCapisquadraForField(ff);
            const capoDisplay = capis.length > 0 ? capis.map(c => _formatShortPersonName(c.nome)).join(', ') : 'Da assegnare';
            const isBotConnected = capis.some(c => !!(c.chatId || c.telegramChatId));

            const capoBadgeStyle = capis.length > 0
              ? (isBotConnected
                  ? 'background:rgba(56,189,248,0.16); color:#7DD3FC; border:1px solid rgba(56,189,248,0.38);'
                  : 'background:rgba(234,179,8,0.16); color:#FDE047; border:1px solid rgba(234,179,8,0.38);')
              : 'background:rgba(255,255,255,0.06); color:#94A3B8; border:1px solid rgba(255,255,255,0.12);';

            const capoTooltip = capis.length === 0
              ? 'Nessun caposquadra assegnato'
              : (isBotConnected ? `${capoDisplay} • Attivo su Telegram` : `${capoDisplay} • In attesa di attivazione`);

            const sortedProdsInline = [...prodList].sort((a, b) =>
              String(a.name || '').localeCompare(String(b.name || ''), 'it', { sensitivity: 'base' })
            );
            const cropSelectOpts = `<option value="">— Da assegnare</option>` +
              sortedProdsInline.map(p => {
                const sel = destName && String(p.name || '').trim().toLowerCase() === destName.toLowerCase() ? 'selected' : '';
                return `<option value="${String(p.name || '').replace(/"/g, '&quot;')}" ${sel}>${(p.icon || '🌱')} ${String(p.name || '')}</option>`;
              }).join('');

            const allPersInline = (typeof getPersonaleList === 'function')
              ? getPersonaleList()
              : (Array.isArray(window.personale) ? window.personale : []);
            const capisAllInline = allPersInline.filter(p => {
              if (!p) return false;
              const rep = (typeof _resolvePersonaleReparto === 'function')
                ? _resolvePersonaleReparto(p)
                : String(p.reparto || '').trim().toLowerCase();
              return rep === 'campo';
            });
            const assignedCapoIdInline = capis.length > 0 ? String(capis[0].id || '') : '';
            const capoSelectOpts = `<option value="">👤 Da assegnare</option>` +
              capisAllInline.map(p => {
                const pShort = (typeof _formatShortPersonName === 'function') ? _formatShortPersonName(p.nome) : p.nome;
                const sel = String(p.id || '') === assignedCapoIdInline ? 'selected' : '';
                return `<option value="${String(p.id || '').replace(/"/g, '&quot;')}" ${sel}>👤 ${String(pShort || '')}</option>`;
              }).join('');

            return `
              <tr
                style="cursor: default; border-bottom: 1px solid rgba(255,255,255,0.06); transition: background 0.18s ease;"
                onmouseenter="this.style.background='rgba(52,211,153,0.05)';"
                onmouseleave="this.style.background='transparent';"
              >
                <td style="padding: 10px 10px 10px 14px; white-space: nowrap;">
                  <div onclick="if(typeof openEditFieldModal==='function') openEditFieldModal('${ff.id}')" title="Clicca per modificare il nome del campo"
                    style="display: inline-flex; align-items: center; gap: 10px; cursor: pointer; padding: 3px 6px; margin: -3px -6px; border-radius: 8px; transition: background 0.15s ease;"
                    onmouseenter="this.style.background='rgba(52,211,153,0.14)';"
                    onmouseleave="this.style.background='transparent';">
                    <div style="width: 34px; height: 34px; flex-shrink: 0; border-radius: 10px; overflow: hidden; background: rgba(52,211,153,0.12); border: 1.5px solid rgba(52,211,153,0.35); display: flex; align-items: center; justify-content: center; box-shadow: 0 3px 8px rgba(0,0,0,0.28);">
                      <img src="/bot_avatars/icon_campo.jpg" alt="Campo" style="width: 100%; height: 100%; object-fit: cover; display: block;"
                        onerror="this.style.display='none'; this.parentElement.textContent='🌾';">
                    </div>
                    <span style="font-size: 15px; font-weight: 850; color: #FFFFFF;">${ff.name}</span>
                  </div>
                </td>
                <td style="padding: 10px 10px; white-space: nowrap;">
                  <div onclick="if(typeof openFieldCropPickerModal==='function') openFieldCropPickerModal('${ff.id}')" title="Clicca per cambiare il prodotto di raccolta"
                    style="display: inline-flex; align-items: center; gap: 6px; font-size: 13.5px; font-weight: 800; color: ${destName ? '#34D399' : '#94A3B8'}; cursor: pointer; padding: 5px 10px; margin: -5px -10px; border-radius: 8px; transition: background 0.15s ease;"
                    onmouseenter="this.style.background='rgba(52,211,153,0.14)';"
                    onmouseleave="this.style.background='transparent';">
                    <span>${cropIcon}</span>
                    <span>${cropName}</span>
                  </div>
                </td>
                <td style="padding: 10px 10px; white-space: nowrap;">
                  ${destName ? `
                    <button type="button" onclick="if(typeof openFieldCaposquadraModal==='function') openFieldCaposquadraModal('${ff.id}')" title="${capoTooltip} — Clicca per gestire il caposquadra"
                      style="display: inline-flex; align-items: center; gap: 6px; border-radius: 8px; padding: 6px 11px; font-size: 12.5px; font-weight: 800; cursor: pointer; transition: filter 0.15s ease; ${capoBadgeStyle}"
                      onmouseenter="this.style.filter='brightness(1.15)';"
                      onmouseleave="this.style.filter='none';">
                      <span>👤</span>
                      <span>${capoDisplay}</span>
                    </button>
                  ` : `
                    <button type="button" disabled title="Assegna prima un prodotto di raccolta a questo campo"
                      style="display: inline-flex; align-items: center; gap: 6px; border-radius: 8px; padding: 6px 11px; font-size: 12.5px; font-weight: 800; cursor: not-allowed; opacity: 0.45; background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.12); color: #64748B;">
                      <span>👤</span>
                      <span>Non in raccolta</span>
                    </button>
                  `}
                </td>
                <td style="padding: 10px 10px; text-align: left; cursor: default;">
                  <div style="display: inline-flex; align-items: center; justify-content: flex-start; gap: 8px;">
                    <span style="font-size: 17px; font-weight: 900; color: #F8FAFC;">${todayUnits.toLocaleString('it-IT')}</span>
                    ${destName ? `
                      <button type="button" onclick="event.stopPropagation(); if (typeof openFieldContainersMultiModal === 'function') openFieldContainersMultiModal('${ff.id}');"
                        title="Seleziona uno o più contenitori per la raccolta di ${ff.name}"
                        style="display: inline-flex; align-items: center; gap: 5px; background: rgba(16,185,129,0.14); border: 1px solid rgba(52,211,153,0.42); color: ${containerName ? '#A7F3D0' : '#94A3B8'}; border-radius: 7px; padding: 4px 8px; font-size: 11px; font-weight: 800; cursor: pointer; max-width: 190px; white-space: normal; text-align: left; line-height: 1.25;">
                        <span style="flex-shrink:0;">📦</span>
                        <span>${containerShortLabel || 'Seleziona contenitori'}</span>
                        <span style="font-size: 9px; opacity: 0.8; flex-shrink:0;">▾</span>
                      </button>
                    ` : `<span style="font-size: 11px; color: #64748B; font-weight: 600;">—</span>`}
                  </div>
                </td>
                <td style="padding: 10px 10px; text-align: right; white-space: nowrap; cursor: default;">
                  <div style="font-size: 17.5px; font-weight: 900; color: ${todayKg > 0 ? '#34D399' : '#64748B'};">Netto: ${todayQliStr}</div>
                  ${todayBreakdown.grossKg > 0 ? `
                    <div style="font-size: 10.5px; color: #94A3B8; font-weight: 700; margin-top: 2px;">
                      Lordo: <strong style="color:#E2E8F0;">${todayGrossQliStr}</strong> • Tara: <strong style="color:#FBBF24;">${todayTareQliStr}</strong>
                    </div>
                  ` : ''}
                </td>
                <td style="padding: 10px 14px 10px 10px; text-align: right; white-space: nowrap;">
                  ${destName ? `
                    <button type="button" onclick="event.stopPropagation(); apriDettaglioCampo('${ff.id}')"
                      style="background: rgba(16,185,129,0.16); border: 1px solid rgba(52,211,153,0.45); color: #34D399; font-weight: 800; font-size: 12px; padding: 6px 10px; border-radius: 8px; cursor: pointer; display: inline-flex; align-items: center; gap: 5px;">
                      <span>📋</span>
                      <span>Registro${fieldLots.length > 0 ? ` (${fieldLots.length})` : ''}</span>
                    </button>
                  ` : `
                    <button type="button" disabled title="Assegna prima un prodotto a questo campo"
                      style="background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.12); color: #64748B; font-weight: 800; font-size: 12px; padding: 7px 12px; border-radius: 8px; cursor: not-allowed; opacity: 0.55; display: inline-flex; align-items: center; gap: 6px;">
                      <span>📋</span>
                      <span>Registro</span>
                    </button>
                  `}
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>

    <!-- Card Campi Aziendali (Mobile <= 768px) -->
    <div class="campi-mobile-cards">
      ${farmFields.length === 0 ? `
        <div style="background: linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border: 1.5px solid rgba(52, 211, 153, 0.25); border-radius: 14px; padding: 24px; text-align: center; color: #94A3B8; font-size: 13px;">
          Nessun campo configurato in Setup Azienda.
        </div>
      ` : farmFields.map(ff => {
        const fieldLots = allLots.filter(l => (fieldMatches(l.campo, ff) || l.fieldId === ff.id));
        const todayLots = fieldLots.filter(l => {
          if (!l.timestamp) return false;
          const d = new Date(l.timestamp);
          if (isNaN(d.getTime())) return false;
          const ds = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
          return ds === todayStr;
        });
        const todayUnits = todayLots.reduce((sum, l) => sum + (Number(l.unita || l.count) || 0), 0);
        const rawDestName = String(ff.raccoltoDestinato || '').trim();
        const prodList = Array.isArray(window.prodottiRaccoltoConfig) ? window.prodottiRaccoltoConfig : [];
        const prodMatch = rawDestName ? prodList.find(p => String(p.name || '').trim().toLowerCase() === rawDestName.toLowerCase()) : null;
        const destName = (rawDestName && (prodList.length === 0 || prodMatch)) ? rawDestName : '';
        const prefCont = String(ff.contenitoreRaccolta || '').trim().toLowerCase();
        const crp = destName
          ? ((prefCont && harvests.find(h => String(h.name || '').trim().toLowerCase() === destName.toLowerCase() && String(h.harvestContainer || '').trim().toLowerCase() === prefCont))
             || [...harvests].reverse().find(h => String(h.name || '').trim().toLowerCase() === destName.toLowerCase()))
          : null;
        const todayKg = todayLots.reduce((sum, l) => sum + _computeLotNetEstimatedKg(l, crp), 0);
        const todayQliStr = (todayKg / 100).toFixed(3).replace('.', ',') + ' Q.li';
        const cropIcon = destName ? ((prodMatch && prodMatch.icon) || (crp && crp.icon) || '🌱') : '—';
        const cropName = destName || 'Da assegnare';
        const containerName = ff.contenitoreRaccolta || ((crp && crp.harvestContainer) ? crp.harvestContainer : 'Cassa');
        const capis = getCapisquadraForField(ff);
        const capoDisplay = capis.length > 0 ? capis.map(c => _formatShortPersonName(c.nome)).join(', ') : 'Da assegnare';
        const isBotConnected = capis.some(c => !!(c.chatId || c.telegramChatId));
        const capoBadgeStyle = capis.length > 0
          ? (isBotConnected
              ? 'background:rgba(56,189,248,0.16); color:#7DD3FC; border:1px solid rgba(56,189,248,0.38);'
              : 'background:rgba(234,179,8,0.16); color:#FDE047; border:1px solid rgba(234,179,8,0.38);')
          : 'background:rgba(255,255,255,0.06); color:#94A3B8; border:1px solid rgba(255,255,255,0.12);';

        return `
          <div style="background: linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border: 1.5px solid ${destName ? 'rgba(52, 211, 153, 0.35)' : 'rgba(255,255,255,0.10)'}; border-radius: 14px; padding: 14px; box-shadow: 0 6px 18px rgba(0,0,0,0.32);">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:12px;">
              <div onclick="if(typeof openEditFieldModal==='function') openEditFieldModal('${ff.id}')" style="display:flex; align-items:center; gap:10px; cursor:pointer; min-width:0;">
                <div style="width:34px; height:34px; flex-shrink:0; border-radius:10px; overflow:hidden; background:rgba(52,211,153,0.12); border:1.5px solid rgba(52,211,153,0.35); display:flex; align-items:center; justify-content:center;">
                  <img src="/bot_avatars/icon_campo.jpg" alt="Campo" style="width:100%; height:100%; object-fit:cover; display:block;" onerror="this.style.display='none'; this.parentElement.textContent='🌾';">
                </div>
                <span style="font-size:15.5px; font-weight:900; color:#FFFFFF;">${ff.name}</span>
              </div>
              <div onclick="if(typeof openFieldCropPickerModal==='function') openFieldCropPickerModal('${ff.id}')"
                style="display:inline-flex; align-items:center; gap:6px; font-size:13px; font-weight:800; color:${destName ? '#34D399' : '#94A3B8'}; background:${destName ? 'rgba(16,185,129,0.14)' : 'rgba(255,255,255,0.05)'}; border:1px solid ${destName ? 'rgba(52,211,153,0.38)' : 'rgba(255,255,255,0.12)'}; padding:5px 10px; border-radius:9px; cursor:pointer;">
                <span>${cropIcon}</span>
                <span>${cropName}</span>
              </div>
            </div>

            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; background:rgba(0,0,0,0.28); border:1px solid rgba(255,255,255,0.06); border-radius:10px; padding:10px 12px; margin-bottom:12px;">
              <div>
                <div style="font-size:10px; font-weight:800; text-transform:uppercase; color:#94A3B8;">Raccolto Oggi</div>
                <div style="font-size:17px; font-weight:900; color:#F8FAFC; margin-top:2px;">${todayUnits.toLocaleString('it-IT')}</div>
                <div style="font-size:10.5px; color:#94A3B8;">${containerName}</div>
              </div>
              <div style="text-align:right;">
                <div style="font-size:10px; font-weight:800; text-transform:uppercase; color:#94A3B8;">Peso Previsto</div>
                <div style="font-size:16px; font-weight:900; color:${todayKg > 0 ? '#34D399' : '#64748B'}; margin-top:4px;">${todayQliStr}</div>
              </div>
            </div>

            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
              ${destName ? `
                <button type="button" onclick="if(typeof openFieldCaposquadraModal==='function') openFieldCaposquadraModal('${ff.id}')"
                  style="flex:1; display:inline-flex; align-items:center; justify-content:center; gap:6px; border-radius:9px; padding:8px 10px; font-size:12.5px; font-weight:800; cursor:pointer; ${capoBadgeStyle}">
                  <span>👤</span><span>${capoDisplay}</span>
                </button>
                <button type="button" onclick="event.stopPropagation(); apriDettaglioCampo('${ff.id}')"
                  style="background:rgba(16,185,129,0.16); border:1px solid rgba(52,211,153,0.45); color:#34D399; font-weight:800; font-size:12.5px; padding:8px 13px; border-radius:9px; cursor:pointer; display:inline-flex; align-items:center; gap:6px;">
                  <span>📋</span><span>Registro${fieldLots.length > 0 ? ` (${fieldLots.length})` : ''}</span>
                </button>
              ` : `
                <button type="button" disabled
                  style="flex:1; display:inline-flex; align-items:center; justify-content:center; gap:6px; border-radius:9px; padding:8px 10px; font-size:12.5px; font-weight:800; cursor:not-allowed; opacity:0.45; background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.12); color:#64748B;">
                  <span>👤</span><span>Non in raccolta</span>
                </button>
                <button type="button" disabled
                  style="background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.12); color:#64748B; font-weight:800; font-size:12.5px; padding:8px 13px; border-radius:9px; cursor:not-allowed; opacity:0.5; display:inline-flex; align-items:center; gap:6px;">
                  <span>📋</span><span>Registro</span>
                </button>
              `}
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  container.innerHTML = html;
  ensureRealtimeTelegramPolling();
}

// --------------------------------------------------------
// VISTA 2: DETTAGLIO RACCOLTA CAMPO SELEZIONATO
// --------------------------------------------------------
function renderHarvestFieldDetail() {
  const container = document.getElementById('fieldSimulatorContainer');
  if (!container) return;

  const todayStr = getRealTodayStr();
  const botCfg = getBotCampoConfig();
  const allLots = getRealHarvestLots();
  const allFeed = getRealTelegramFeed();

  // Assicura campo selezionato valido
  if (!harvestMonitorState.selectedFieldId || !farmFields.some(f => f.id === harvestMonitorState.selectedFieldId)) {
    harvestMonitorState.selectedFieldId = farmFields.length > 0 ? farmFields[0].id : '';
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

  const destFieldName = String(currField.raccoltoDestinato || '').trim().toLowerCase();
  const currCrop = (destFieldName
    ? (harvests.find(c => String(c.name || '').trim().toLowerCase() === destFieldName && Number(c.harvestContainerWeight) > 0)
       || harvests.find(c => String(c.name || '').trim().toLowerCase() === destFieldName))
    : null) || harvests.find(c => c.id === harvestMonitorState.selectedCropId) || harvests[0];

  // Helper per matching flessibile del nome campo (es: "Campo 2", "campo 2", "2")
  const fieldMatches = (lCampo, f) => {
    if (!lCampo || !f) return false;
    const c1 = String(lCampo).toLowerCase().replace(/\s+/g, '').replace('@', '');
    const c2 = String(f.name || '').toLowerCase().replace(/\s+/g, '');
    const c3 = String(f.id || '').toLowerCase().replace(/\s+/g, '');
    return c1 === c2 || c1 === c3;
  };

  // Lotti registrati ESCLUSIVAMENTE per il campo selezionato
  const fieldLots = allLots.filter(l => 
    (fieldMatches(l.campo, currField) || l.fieldId === currField.id)
  );

  // Calcolo KPI reali da Telegram (solo per il campo selezionato)
  const containerName = currCrop?.harvestContainer || '';
  const containerSubLabel = containerName || '—';
  const unitW = Number(currCrop?.harvestContainerWeight || currCrop?.unitWeight || 2);
  const calcLotKg = (l) => _computeLotNetEstimatedKg(l, currCrop);
  const formatKgDisplay = (kg) => {
    if (!kg || kg === 0) return '0 Q.li';
    return (kg / 100).toLocaleString('it-IT', { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + ' Q.li';
  };

  const targetTotalUnits = fieldLots.reduce((sum, l) => sum + (Number(l.unita || l.count) || 0), 0);
  const targetTotalKg = fieldLots.reduce((sum, l) => sum + calcLotKg(l), 0);

  // Calcolo Raccolti Oggi per questo campo
  const todayLots = fieldLots.filter(l => {
    if (!l.timestamp) return false;
    const d = new Date(l.timestamp);
    if (isNaN(d.getTime())) return false;
    const ds = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    return ds === todayStr;
  });
  const targetTodayUnits = todayLots.reduce((sum, l) => sum + (Number(l.unita || l.count) || 0), 0);
  const targetTodayKg = todayLots.reduce((sum, l) => sum + _computeLotWeightBreakdown(l, fieldCrop).netKg, 0);

  // Capisquadra assegnati a questo campo specifico
  const capisquadraDelCampo = getCapisquadraForField(currField);
  const capoNames = capisquadraDelCampo.map(c => (c.nome || '').toLowerCase().trim()).filter(Boolean);
  const capoUsernames = capisquadraDelCampo.map(c => (c.username || '').replace('@', '').toLowerCase().trim()).filter(Boolean);
  const capoChatIds = capisquadraDelCampo.map(c => String(c.chatId || '')).filter(Boolean);
  const capoDisplay = capisquadraDelCampo.length > 0 
    ? capisquadraDelCampo.map(c => _formatShortPersonName(c.nome) + (c.username ? ` (@${c.username.replace('@','')})` : '')).join(', ')
    : 'Caposquadra';
  const capoNamesOnly = capisquadraDelCampo.length > 0
    ? capisquadraDelCampo.map(c => _formatShortPersonName(c.nome)).filter(Boolean).join(', ')
    : 'Caposquadra';

  // Filtra lo storico Telegram per mostrare SOLO i messaggi inviati dal caposquadra destinato/i a questo campo
  const filteredFeed = allFeed.filter(m => {
    if (!m) return false;

    // Escludi pesate del Mulettista/Magazzino dalla Chat Campo (appartengono a Bilancia & Pesate)
    if (m.role === 'magazzino' || m.intent === 'pesatura_stoccaggio') return false;

    // 1. Username del mittente corrisponde al caposquadra di questo campo
    if (m.username) {
      const u = m.username.replace('@', '').toLowerCase().trim();
      if (capoUsernames.includes(u)) return true;
    }

    // 2. Nome del mittente corrisponde al caposquadra di questo campo
    if (m.sender) {
      const s = m.sender.toLowerCase().trim();
      if (capoNames.some(cn => s === cn || s.includes(cn) || cn.includes(s))) return true;
    }

    // 3. Telegram Chat ID o From ID corrisponde al caposquadra di questo campo
    if (m.fromId && capoChatIds.includes(String(m.fromId))) return true;
    if (m.chatId && capoChatIds.includes(String(m.chatId))) return true;

    // 4. Notifica di turno consegnata specificamente al caposquadra di questo campo
    if (Array.isArray(m.inviati) && m.inviati.some(inv => capoNames.some(cn => inv.toLowerCase().trim() === cn))) {
      return true;
    }

    // 5. Messaggio esplicitamente taggato con questo campo (purché non provenga da un altro caposquadra noto)
    if (m.campo && fieldMatches(m.campo, currField)) {
      if (capoNames.length > 0 && m.sender) {
        const s = m.sender.toLowerCase().trim();
        const otherCapos = getCapisquadraList().filter(cs => !fieldMatches(cs.campoAssegnato || cs.assegnazione, currField));
        if (otherCapos.some(oc => (oc.nome || '').toLowerCase().trim() === s)) {
          return false;
        }
      }
      return true;
    }

    return false;
  });

  window._activeFieldChatClearContext = {
    fieldName: currField.name || '',
    fieldId: currField.id || '',
    msgIds: filteredFeed.map(m => m && m.id).filter(Boolean).map(String),
    timestamps: filteredFeed.map(m => m && m.timestamp).filter(Boolean).map(String),
    count: filteredFeed.length
  };

  // Aggiorna header: mostra freccia indietro prima del titolo dinamico del campo e rimuove il badge a destra
  const fieldName = (currField.name || '').trim();
  const fieldLabel = /^campo\b/i.test(fieldName) ? fieldName : `Campo ${fieldName}`.trim();
  const btnBack = document.getElementById('btnTornaPanoramicaCampiHeader');
  if (btnBack) btnBack.style.display = 'inline-flex';
  const pageTitle = document.getElementById('harvestPageTitle');
  if (pageTitle) {
    const destName = String(currField.raccoltoDestinato || '').trim();
    const prodList = Array.isArray(window.prodottiRaccoltoConfig) ? window.prodottiRaccoltoConfig : [];
    const prodMatch = destName
      ? prodList.find(p => String(p.name || '').trim().toLowerCase() === destName.toLowerCase())
      : null;
    const colturaInfo = window.getColturaInfoPerCampo ? window.getColturaInfoPerCampo(currField.name) : null;
    let activeCropName = destName || (currCrop && (currCrop.nome || currCrop.name)) || (colturaInfo && colturaInfo.nome) || '';
    if (activeCropName.toLowerCase() === 'pomodoro normale / da tavola') activeCropName = 'Pomodoro';
    const activeCropIcon = (prodMatch && prodMatch.icon) || (currCrop && currCrop.icon) || (colturaInfo && colturaInfo.icon) || '';
    const cropBadgeHtml = activeCropName
      ? `<span style="font-size:13px; font-weight:800; color:#34D399; background:rgba(52,211,153,0.15); border:1px solid rgba(52,211,153,0.3); padding:4px 12px; border-radius:999px; display:inline-flex; align-items:center; gap:5px;">${activeCropIcon ? `<span>${activeCropIcon}</span>` : ''}<span>${activeCropName}</span></span>`
      : '';
    const isCapoActive = capisquadraDelCampo.some(c => !!(c.chatId || c.telegramChatId));
    const capoBadgeHtml = capisquadraDelCampo.length > 0
      ? `<span title="${isCapoActive ? 'Attivo su Telegram' : 'In attesa di attivazione'}" style="font-size:13px; font-weight:800; ${isCapoActive ? 'color:#7DD3FC; background:rgba(56,189,248,0.16); border:1px solid rgba(56,189,248,0.38);' : 'color:#FDE047; background:rgba(234,179,8,0.16); border:1px solid rgba(234,179,8,0.38);'} padding:4px 12px; border-radius:999px; display:inline-flex; align-items:center; gap:5px;"><span>👤</span><span>${capoNamesOnly}</span></span>`
      : '';
    pageTitle.style.display = 'inline-flex';
    pageTitle.style.alignItems = 'center';
    pageTitle.style.gap = '10px';
    pageTitle.style.flexWrap = 'wrap';
    pageTitle.innerHTML = `<span>${activeCropIcon || '🌾'} Raccolto ${fieldLabel}</span>${cropBadgeHtml}${capoBadgeHtml}`;
    pageTitle.style.cursor = 'pointer';
    pageTitle.onclick = tornaAPanoramicaCampi;
    pageTitle.title = 'Torna alle Schede Campi';
  }
  const pageSub = document.getElementById('harvestPageSubtitle');
  if (pageSub) pageSub.textContent = `Registro dei carichi raccolti e comunicazioni Telegram per ${fieldLabel}.`;
  const headerRight = document.getElementById('harvestHeaderRight');
  if (headerRight) {
    headerRight.innerHTML = '';
  }

  // Costruzione HTML Dettaglio Campo (2 colonne: Sinistra = Raccolto di Oggi + Chat, Destra = Registro Carichi)
  let html = `
    <div class="campo-detail-grid" style="display:grid; grid-template-columns: 420px minmax(0, 1fr); gap:20px; align-items:stretch; height:calc(100vh - 150px); min-height:420px;">

      <!-- COLONNA SINISTRA: RACCOLTO DI OGGI + STORICO CHAT TELEGRAM -->
      <div style="display:flex; flex-direction:column; gap:16px; height:100%; min-height:0;">
        <div class="kpi green" style="flex-shrink:0;">
          <div class="kpi-lbl">Raccolto di Oggi</div>
          <div style="display:flex; align-items:flex-end; justify-content:space-between; gap:14px; flex-wrap:wrap; margin-top:10px;">
            <div>
              <div style="font-size:11px; color:var(--muted); font-weight:600;">${containerSubLabel}</div>
              <div class="kpi-num" style="margin:3px 0 0 0; font-size:25px; white-space:nowrap;">${targetTodayUnits.toLocaleString('it-IT')}</div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:11px; color:var(--muted); font-weight:600;">Peso previsto</div>
              <div class="kpi-num" style="margin:3px 0 0 0; font-size:25px; color:#A7F3D0; white-space:nowrap;">${formatKgDisplay(targetTodayKg)}</div>
            </div>
          </div>
        </div>

        <div style="background:var(--surface); border:1.5px solid var(--border); border-radius:14px; overflow:hidden; box-shadow:0 4px 18px rgba(0,0,0,0.3); display:flex; flex-direction:column; flex:1; min-height:0;">
        
        <!-- Header Chat Telegram -->
        <div style="background:#17212B; padding:12px 16px; border-bottom:1px solid rgba(255,255,255,0.08); display:flex; align-items:center; justify-content:space-between; gap:10px; flex-shrink:0;">
          <div style="display:flex; align-items:center; gap:10px; min-width:0;">
            <div style="width:36px; height:36px; border-radius:50%; background:linear-gradient(135deg, #0EA5E9, #2563EB); display:flex; align-items:center; justify-content:center; font-size:18px; flex-shrink:0;">
              💬
            </div>
            <div style="min-width:0;">
              <div style="font-size:14px; font-weight:800; color:white;">
                Chat ${fieldLabel}
              </div>
              <div style="font-size:12px; color:#34D399; font-weight:600; margin-top:2px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                ${capoNamesOnly}
              </div>
            </div>
          </div>
          ${filteredFeed.length > 0 ? `
            <button type="button" onclick="svuotaChatCampoCorrente()"
              title="Svuota i messaggi della chat di ${currField.name}"
              style="background:rgba(239,68,68,0.16); border:1px solid rgba(239,68,68,0.45); color:#FCA5A5; border-radius:8px; padding:5px 10px; font-size:11px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:5px; flex-shrink:0; transition:all 0.18s ease;"
              onmouseenter="this.style.background='rgba(239,68,68,0.28)'; this.style.borderColor='#F87171'; this.style.color='#FFFFFF';"
              onmouseleave="this.style.background='rgba(239,68,68,0.16)'; this.style.borderColor='rgba(239,68,68,0.45)'; this.style.color='#FCA5A5';">
              <span>🗑️</span>
              <span>Svuota chat</span>
            </button>
          ` : ''}
        </div>

        <!-- Area Scorrevole Feed Messaggi Reali -->
        <div id="telegramFeedScrollArea" style="padding:14px 16px; overflow-y:auto; flex:1; min-height:0; display:flex; flex-direction:column; gap:12px; background:#0E1621;">
          ${filteredFeed.length === 0 ? `
            <div style="text-align:center; padding:40px 18px; color:#94A3B8;">
              <div style="font-size:32px; margin-bottom:10px;">📡</div>
              <div style="font-size:14px; font-weight:800; color:white;">In attesa di messaggi da ${capoDisplay}</div>
              <div style="font-size:11.5px; margin-top:6px; line-height:1.5; color:#94A3B8;">
                I messaggi testuali e le note vocali inviate dal caposquadra a <b>@${botCfg.name}</b> per <b>${currField.name}</b> appariranno qui in tempo reale con trascrizione e sintesi AI.
              </div>
            </div>
          ` : filteredFeed.map(renderTelegramFeedBubble).join('')}
        </div>

        <!-- Footer Istruzioni -->
        <div style="background:#17212B; padding:10px 16px; border-top:1px solid rgba(255,255,255,0.08); font-size:11px; color:#94A3B8; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; flex-shrink:0;">
          <span>Trascrizione ed estrazione carichi in tempo reale</span>
          <span style="font-size:10px; background:rgba(52,211,153,0.15); color:#34D399; padding:2px 7px; border-radius:6px; font-weight:700;">Canale Attivo</span>
        </div>
        </div>
      </div>

      <!-- COLONNA DESTRA: REGISTRO CARICHI UFFICIALI TELEGRAM (SOLO CAMPO SELEZIONATO) -->
      <div style="background:var(--surface); border:1.5px solid var(--border); border-radius:14px; padding:16px 18px; box-shadow:0 4px 18px rgba(0,0,0,0.3); min-width:0; display:flex; flex-direction:column; height:100%; min-height:0; overflow:hidden;">
        
        <!-- Intestazione Tabella -->
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; flex-wrap:wrap; gap:10px; flex-shrink:0;">
          <div>
            <h3 style="font-size:16px; font-weight:800; color:white; margin:0; display:flex; align-items:center; gap:8px;">
              <span>📋</span>
              <span>Registro Carichi Ufficiali • ${currField.name}</span>
              <span style="font-size:11px; background:rgba(16,185,129,0.18); color:#34D399; padding:2px 8px; border-radius:10px; font-weight:700;">${fieldLots.length} carichi</span>
            </h3>
          </div>
          ${fieldLots.length > 0 ? `
            <button type="button"
              onclick="svuotaCarichiCampoCorrente('${String(currField.name || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'")}', '${String(currField.id || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'")}')"
              title="Cancella tutti i carichi nel registro di ${currField.name}"
              style="background:rgba(239,68,68,0.16); border:1px solid rgba(239,68,68,0.45); color:#FCA5A5; border-radius:8px; padding:6px 12px; font-size:11.5px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:6px; transition:all 0.18s ease;"
              onmouseenter="this.style.background='rgba(239,68,68,0.28)'; this.style.borderColor='#F87171'; this.style.color='#FFFFFF';"
              onmouseleave="this.style.background='rgba(239,68,68,0.16)'; this.style.borderColor='rgba(239,68,68,0.45)'; this.style.color='#FCA5A5';">
              <span>🗑️</span>
              <span>Cancella tutto</span>
            </button>
          ` : ''}
        </div>

        <!-- Tabella Carichi Reali (Desktop) -->
        <div class="campi-desktop-table" style="flex:1; min-height:0; overflow:auto; border-radius:8px; border:1px solid rgba(255,255,255,0.08);">
          <table style="width:100%; border-collapse:collapse; font-size:12px; text-align:left;">
            <thead style="position:sticky; top:0; z-index:2;">
              <tr style="background:#0F172A; color:#94A3B8; font-weight:700; border-bottom:1px solid rgba(255,255,255,0.1); font-size:11px; text-transform:uppercase; letter-spacing:0.4px;">
                <th style="padding:10px 12px;">Ora / Data</th>
                <th style="padding:10px 12px;">Caposquadra</th>
                <th style="padding:10px 12px;">Quantità</th>
                <th style="padding:10px 12px;">Peso Stimato</th>
                <th style="padding:10px 12px; text-align:center;">Azioni</th>
              </tr>
            </thead>
            <tbody>
              ${fieldLots.length === 0 ? `
                <tr>
                  <td colspan="5" style="text-align:center; padding:32px 16px; color:#94A3B8;">
                    <div style="font-size:24px; margin-bottom:6px;">📦</div>
                    <div style="font-weight:700; color:white; font-size:13px;">Nessun carico registrato per ${currField.name}</div>
                    <div style="font-size:11.5px; margin-top:3px; color:#94A3B8;">Quando il caposquadra invia un messaggio o nota vocale a Telegram, il carico apparirà qui.</div>
                  </td>
                </tr>
              ` : fieldLots.map((lot, idx) => renderHarvestLotRow(lot, idx, currCrop)).join('')}
            </tbody>
          </table>
        </div>

        <!-- Card Carichi Reali (Mobile <= 768px) -->
        <div class="campi-mobile-cards" style="margin-top:4px;">
          ${fieldLots.length === 0 ? `
            <div style="text-align:center; padding:24px 14px; color:#94A3B8; background:rgba(0,0,0,0.22); border:1px solid rgba(255,255,255,0.08); border-radius:12px;">
              <div style="font-size:22px; margin-bottom:4px;">📦</div>
              <div style="font-weight:700; color:white; font-size:13px;">Nessun carico registrato per ${currField.name}</div>
            </div>
          ` : fieldLots.map((lot) => {
            const dObj = lot.timestamp ? new Date(lot.timestamp) : null;
            const timeStr = (dObj && !isNaN(dObj.getTime()))
              ? dObj.toLocaleString('it-IT', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
              : '—';
            const capoRaw = lot.caposquadra || lot.operatore || 'Caposquadra';
            const capoShort = (typeof _formatShortPersonName === 'function') ? _formatShortPersonName(capoRaw) : capoRaw;
            const units = Number(lot.unita || lot.count) || 0;
            const contLbl = lot.contenitore || (currCrop && currCrop.harvestContainer) || 'casse';
            const kgEst = _computeLotNetEstimatedKg(lot, currCrop);
            const qliEst = (kgEst / 100).toFixed(3).replace('.', ',') + ' Q.li';
            const safeLotId = String(lot.id || '').replace(/'/g, "\\'");
            return `
              <div style="background:rgba(6,20,13,0.75); border:1px solid rgba(52,211,153,0.28); border-radius:12px; padding:12px 13px;">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:8px;">
                  <span style="font-size:12px; font-weight:800; color:#7DD3FC;">👤 ${capoShort}</span>
                  <span style="font-size:11px; font-weight:700; color:#94A3B8;">🕒 ${timeStr}</span>
                </div>
                <div style="display:flex; align-items:baseline; justify-content:space-between; gap:10px; background:rgba(0,0,0,0.28); border-radius:8px; padding:8px 10px; margin-bottom:10px;">
                  <div>
                    <div style="font-size:10px; font-weight:800; color:#94A3B8; text-transform:uppercase;">Quantità</div>
                    <div style="font-size:16px; font-weight:900; color:#F8FAFC;">${units.toLocaleString('it-IT')} <span style="font-size:12px; font-weight:700; color:#CBD5E1;">${contLbl}</span></div>
                  </div>
                  <div style="text-align:right;">
                    <div style="font-size:10px; font-weight:800; color:#94A3B8; text-transform:uppercase;">Peso Stimato</div>
                    <div style="font-size:15px; font-weight:900; color:#34D399;">${qliEst}</div>
                  </div>
                </div>
                <div style="display:flex; justify-content:flex-end; gap:8px;">
                  <button type="button" onclick="apriModaleModificaCarico('${safeLotId}')"
                    style="background:rgba(52,211,153,0.14); border:1px solid rgba(52,211,153,0.38); color:#34D399; border-radius:8px; padding:6px 12px; font-size:12px; font-weight:800; cursor:pointer;">✏️ Modifica</button>
                  <button type="button" onclick="eliminaCaricoSingolo('${safeLotId}')"
                    style="background:rgba(239,68,68,0.14); border:1px solid rgba(239,68,68,0.38); color:#FCA5A5; border-radius:8px; padding:6px 12px; font-size:12px; font-weight:800; cursor:pointer;">🗑️ Elimina</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

    </div> <!-- Fine Grid 2 Colonne (Sinistra Chat, Destra Carichi) -->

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
  ensureRealtimeTelegramPolling();
}

// Navigazione tra Schede Panoramica e Dettaglio
function apriDettaglioCampo(fieldId) {
  harvestMonitorState.selectedFieldId = fieldId;
  const f = farmFields.find(x => x.id === fieldId);
  if (f && Array.isArray(f.harvestCycles) && f.harvestCycles.length > 0) {
    harvestMonitorState.selectedCropId = f.harvestCycles[0].cropId;
  }
  harvestMonitorState.activeView = 'detail';
  renderFieldSimulatorSection();
}

function tornaAPanoramicaCampi() {
  harvestMonitorState.activeView = 'overview';
  renderFieldSimulatorSection();
}

function resetHarvestFieldsOverview() {
  harvestMonitorState.activeView = 'overview';
  renderFieldSimulatorSection();
}

// Rendering bolla feed Telegram
function renderTelegramFeedBubble(m) {
  if (m.tipo === 'notifica_inizio_turno') {
    const timeStr = m.timestamp ? new Date(m.timestamp).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '';
    const dateStr = m.timestamp ? new Date(m.timestamp).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' }) : '';
    return `
      <div style="background:linear-gradient(135deg, rgba(14,165,233,0.12) 0%, rgba(2,132,199,0.2) 100%); border:1px solid rgba(56,189,248,0.3); border-radius:12px; padding:10px 14px; box-shadow:0 2px 8px rgba(0,0,0,0.25);">
        <div style="display:flex; justify-content:space-between; align-items:center; font-size:10.5px; font-weight:800; color:#38BDF8; margin-bottom:4px;">
          <span>📢 Notifica Inizio Turno</span>
          <span>${timeStr} (${dateStr})</span>
        </div>
        <div style="font-size:12px; color:#E2E8F0; line-height:1.4; white-space:pre-line;">
          ${m.messaggio || m.text || ''}
        </div>
        ${Array.isArray(m.inviati) && m.inviati.length > 0 ? `
          <div style="font-size:10px; color:#34D399; margin-top:5px; font-weight:700;">
            ✓ Inviato a: ${m.inviati.join(', ')}
          </div>
        ` : ''}
      </div>
    `;
  }

  const isVoice = (m.type === 'voice');
  const timeStr = m.timestamp ? new Date(m.timestamp).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '12:00';
  const senderName = _formatShortPersonName(m.sender || 'Caposquadra');
  const usernameStr = m.username ? `@${m.username.replace('@','')}` : '';
  
  return `
    <div style="display:flex; flex-direction:column; gap:6px;">
      <!-- Messaggio del caposquadra -->
      <div style="align-self:flex-end; max-width:90%; background:#2B5278; color:white; border-radius:12px 12px 2px 12px; padding:10px 14px; box-shadow:0 2px 6px rgba(0,0,0,0.25);">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:4px; font-size:10.5px; color:#93C5FD; font-weight:700;">
          <span>👤 ${senderName} ${usernameStr}</span>
          <span>${isVoice ? '🎙️ Nota Vocale' : '💬 Testo'}</span>
        </div>
        <div style="font-size:12.5px; line-height:1.4; word-break:break-word;">
          ${m.text || m.rawText || ''}
        </div>
        <div style="font-size:10px; text-align:right; color:#93C5FD; margin-top:4px; font-weight:700;">
          ${timeStr} • <span>✓✓</span>
        </div>
      </div>

      <!-- Risposta automatica di AiGrario Bot -->
      ${m.reply ? `
        <div style="align-self:flex-start; max-width:90%; background:#182533; border:1px solid rgba(56,189,248,0.3); color:white; border-radius:12px 12px 12px 2px; padding:10px 14px; box-shadow:0 2px 6px rgba(0,0,0,0.25);">
          <div style="font-size:10.5px; font-weight:800; color:#38BDF8; margin-bottom:4px; display:flex; align-items:center; gap:4px;">
            <span>🤖 AiGrario</span>
            ${m.campo ? `<span style="font-size:10px; color:#94A3B8; font-weight:600;">[${m.campo}]</span>` : ''}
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
function _computeLotWeightBreakdown(lot, fallbackCrop) {
  if (!lot) return { netKg: 0, tareKg: 0, grossKg: 0 };
  const unita = Number(lot.unita || lot.count) || 0;

  // Snapshot storico congelato al momento della registrazione:
  // modifiche future ai pesi lordi o alle tare NON devono mai alterare le righe già registrate.
  if (lot.snapshotLocked && unita > 0 && (Number(lot.pesoLordoUnitKg) > 0 || lot.kgStimati != null)) {
    const frozenLordoUnit = Number(lot.pesoLordoUnitKg) || 0;
    const frozenTaraUnit = Number(lot.taraContenitoreUnitKg) || 0;
    if (frozenLordoUnit > 0) {
      const grossKg = Number((unita * frozenLordoUnit).toFixed(2));
      const tareKg = Number((unita * frozenTaraUnit).toFixed(2));
      const netKg = lot.kgStimati != null
        ? Number(Number(lot.kgStimati).toFixed(2))
        : Number(Math.max(0, grossKg - tareKg).toFixed(2));
      return { netKg, tareKg, grossKg };
    }
    const netKg = Number(Number(lot.kgStimati || 0).toFixed(2));
    const tareKg = Number((unita * frozenTaraUnit).toFixed(2));
    const grossKg = Number((netKg + tareKg).toFixed(2));
    return { netKg, tareKg, grossKg };
  }

  const cRaw = String(lot.contenitore || (fallbackCrop && fallbackCrop.harvestContainer) || '').toLowerCase();
  const isBinsLot = /bns|bnz|bin|casson/i.test(cRaw);
  const prodLow = String(lot.coltura || lot.prodotto || (fallbackCrop && fallbackCrop.name) || '').trim().toLowerCase();
  const _sameProd = (a, b) => {
    if (!a || !b) return false;
    if (a === b || a.includes(b) || b.includes(a)) return true;
    return a.length >= 4 && b.length >= 4 && a.slice(0, -1) === b.slice(0, -1);
  };

  // 1. Tara unitaria dal Setup Tare Contenitori per il Trasporto (magazzinoSetup.tareRighe)
  let tareUnitKg = Number(lot.taraContenitoreUnitKg) || 0;
  if (tareUnitKg <= 0 && unita > 0) {
    const tareRows = (typeof _getMagTareRows === 'function') ? (_getMagTareRows() || []) : [];
    const trMatch = tareRows.find(r => {
      if (!r || !_sameProd(String(r.prodotto || '').trim().toLowerCase(), prodLow)) return false;
      const rIsBin = /bns|bnz|bin|casson/i.test(String(r.contenitoreTipo || r.contenitore || r.mezzoTipo || ''));
      return rIsBin === isBinsLot;
    });
    if (trMatch && Number(trMatch.taraContenitoreKg) > 0) {
      tareUnitKg = Number(trMatch.taraContenitoreKg);
    } else if (isBinsLot) {
      tareUnitKg = 7;
    } else if (cRaw.includes('cass') || cRaw.includes('cst')) {
      tareUnitKg = 1.5;
    } else if (cRaw.includes('carton') || cRaw.includes('platon')) {
      tareUnitKg = 0.8;
    }
  }

  // 2. Peso lordo unitario dal Setup Contenitori Raccolta (harvests[].harvestContainerWeight)
  let lordoUnitKg = (Number(lot.taraContenitoreUnitKg) > 0 && Number(lot.pesoLordoUnitKg) > 0) ? Number(lot.pesoLordoUnitKg) : 0;
  const _harvestArr = (typeof harvests !== 'undefined' && Array.isArray(harvests)) ? harvests : [];
  if (lordoUnitKg <= 0 && unita > 0 && _harvestArr.length > 0) {
    const cropMatch = _harvestArr.find(c => {
      if (!c || !_sameProd(String(c.name || '').trim().toLowerCase(), prodLow)) return false;
      const cIsBin = /bns|bnz|bin|casson/i.test(String(c.harvestContainer || c.container || ''));
      return cIsBin === isBinsLot;
    });
    if (cropMatch && Number(cropMatch.harvestContainerWeight || cropMatch.unitWeight) > 0) {
      lordoUnitKg = Number(cropMatch.harvestContainerWeight || cropMatch.unitWeight);
    }
  }
  if (lordoUnitKg <= 0 && Number(lot.pesoLordoUnitKg) > 0) {
    lordoUnitKg = Number(lot.pesoLordoUnitKg);
  }

  if (lordoUnitKg > 0 && unita > 0) {
    const grossKg = Number((unita * lordoUnitKg).toFixed(2));
    const tareKg = Number((unita * tareUnitKg).toFixed(2));
    const netKg = Number(Math.max(0, grossKg - tareKg).toFixed(2));
    return { netKg, tareKg, grossKg };
  }

  const netKg = _computeLotNetEstimatedKg(lot, fallbackCrop);
  const tareKg = Number((unita * tareUnitKg).toFixed(2));
  const grossKg = Number((netKg + tareKg).toFixed(2));
  return { netKg, tareKg, grossKg };
}

function _computeLotNetEstimatedKg(lot, fallbackCrop) {
  if (!lot) return 0;
  // Snapshot storico congelato al momento della registrazione: non ricalcolare mai se bloccato
  if (lot.snapshotLocked && lot.kgStimati != null) {
    return Number(lot.kgStimati) || 0;
  }
  const unita = Number(lot.unita || lot.count) || 0;
  const rawKg = Number(lot.kgStimati || lot.totalKg) || 0;
  if (unita <= 0) return rawKg;

  const normCont = (s) => {
    const v = String(s || '').trim().toLowerCase();
    if (!v) return '';
    if (v.includes('cass')) return 'cassa';
    if (v.includes('carton')) return 'cartone';
    if (v.includes('bin')) return 'bin';
    return v;
  };

  const prodName = String((fallbackCrop && fallbackCrop.name) || lot.coltura || '').trim().toLowerCase();
  const contNorm = normCont(lot.contenitore || (fallbackCrop && fallbackCrop.harvestContainer) || '');

  // 1) Peso lordo unitario dal setup Contenitori per la raccolta nei campi (harvests)
  let lordoUnitKg = 0;
  const allCrops = (typeof harvests !== 'undefined' && Array.isArray(harvests)) ? harvests : [];
  if (prodName) {
    // Preferisci la scheda con harvestContainerWeight > 0 e stesso contenitore (esattamente come in Contenitori per la raccolta nei campi)
    const matchingCrops = allCrops.filter(h =>
      String((h && h.name) || '').trim().toLowerCase() === prodName &&
      Number(h.harvestContainerWeight) > 0
    );
    const exactCrop = matchingCrops.find(h => !contNorm || normCont(h.harvestContainer || h.container) === contNorm);
    const chosenCrop = exactCrop || matchingCrops[0] || allCrops.find(h =>
      String((h && h.name) || '').trim().toLowerCase() === prodName &&
      Number(h.harvestContainerWeight || h.unitWeight) > 0
    );
    if (chosenCrop) {
      lordoUnitKg = Number(chosenCrop.harvestContainerWeight || chosenCrop.unitWeight) || 0;
    }
  }
  if (!lordoUnitKg && fallbackCrop) {
    lordoUnitKg = Number(fallbackCrop.harvestContainerWeight || fallbackCrop.unitWeight) || 0;
  }
  if (!lordoUnitKg && rawKg > 0) {
    lordoUnitKg = rawKg / unita;
  }

  // 2) Tara contenitore raccolta da Setup Pesi & Tare Magazzino (_getMagTareRows)
  let taraKg = 0;
  if (typeof _getMagTareRows === 'function' && prodName) {
    const tareRows = _getMagTareRows() || [];
    const exactTare = tareRows.find(r =>
      String((r && r.prodotto) || '').trim().toLowerCase() === prodName &&
      (!contNorm || normCont(r.contenitoreTipo) === contNorm)
    );
    const anyTare = exactTare || tareRows.find(r => String((r && r.prodotto) || '').trim().toLowerCase() === prodName);
    if (anyTare) {
      taraKg = Number(anyTare.taraContenitoreKg) || 0;
    }
  }

  if (lordoUnitKg <= 0) return rawKg;
  const netUnitKg = Math.max(0, lordoUnitKg - taraKg);
  return Number((unita * netUnitKg).toFixed(2));
}

function renderHarvestLotRow(lot, idx, fallbackCrop) {
  const d = lot.timestamp ? new Date(lot.timestamp) : new Date();
  const dateStr = d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' });
  const timeStr = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  const rawOperaio = String(lot.operaio || 'Operaio').trim();
  const cleanCapoName = _formatShortPersonName(rawOperaio.replace(/\s*\(.*?\)\s*/g, ' ').trim() || rawOperaio);
  const wb = _computeLotWeightBreakdown(lot, fallbackCrop || null);
  const kgVal = wb.netKg;
  const qliStr = (kgVal / 100).toLocaleString('it-IT', { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + ' Q.li';
  const grossQliStr = (wb.grossKg / 100).toLocaleString('it-IT', { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + ' Q.li';
  const tareQliStr = (wb.tareKg / 100).toLocaleString('it-IT', { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + ' Q.li';

  const _shortLotCont = (raw) => {
    const s = String(raw || '').trim();
    const low = s.toLowerCase();
    if (/bns|bnz|bin|casson/i.test(low)) return 'BNS';
    if (/cts|cst|cassa|cassett/i.test(low)) return 'CTS';
    return s.replace(/\s*\([^)]*\)/g, '').trim() || 'colli';
  };
  const contCodeStr = _shortLotCont(lot.contenitore);

  return `
    <tr style="border-bottom:1px solid rgba(255,255,255,0.05); background:${idx % 2 === 0 ? 'transparent' : 'rgba(255,255,255,0.02)'};">
      <td style="padding:10px 12px; font-weight:700; color:white;">
        <div>${timeStr}</div>
        <div style="font-size:10.5px; color:#94A3B8;">${dateStr}</div>
      </td>
      <td style="padding:10px 12px; font-weight:700; color:white;">
        ${cleanCapoName}
      </td>
      <td style="padding:10px 12px; font-weight:800; color:white; white-space:nowrap;">
        ${lot.unita} ${contCodeStr}
      </td>
      <td style="padding:10px 12px; white-space:nowrap;">
        <div style="font-size:16px; font-weight:900; color:#34D399;">Netto: ${qliStr}</div>
        ${wb.grossKg > 0 ? `<div style="font-size:10.5px; color:#94A3B8; font-weight:700; margin-top:2px;">Lordo: <strong style="color:#E2E8F0;">${grossQliStr}</strong> • Tara: <strong style="color:#FBBF24;">${tareQliStr}</strong></div>` : ''}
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


// Sincronizzazione manuale con il server

// Polling in tempo reale (ogni 3 secondi)
async function fetchLiveTelegramUpdates() {
  const startedAt = Date.now();
  try {
    const res = await fetch('/api/raccolte/live', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      if (data && data.ok) {
        let hasChanges = false;
        let hasNewLot = false;
        let hasStaffChange = false;
        
        if (Array.isArray(data.lottiRaccolto)) {
          const makeLotsSig = (arr) => (arr || []).map(l => `${l.id || ''}:${l.unita || l.count || 0}:${l.kgStimati || 0}:${l.timestamp || ''}`).join('|');
          const prevSig = makeLotsSig(window.lottiRaccolto);
          if (data.lottiRaccolto.length > 0) {
            const nextSig = makeLotsSig(data.lottiRaccolto);
            window.lottiRaccolto = data.lottiRaccolto;
            localStorage.setItem('agri_lotti_raccolto', JSON.stringify(data.lottiRaccolto));
            if (nextSig !== prevSig) {
              hasChanges = true;
              hasNewLot = true;
            }
          } else {
            // Protezione anti-azzeramento: se il server si è riavviato vuoto (es. redeploy Render),
            // preserva i carichi già salvati nel browser
            const localSaved = localStorage.getItem('agri_lotti_raccolto');
            if (localSaved) {
              try {
                const parsed = JSON.parse(localSaved);
                if (Array.isArray(parsed) && parsed.length > 0) {
                  window.lottiRaccolto = parsed;
                  if (makeLotsSig(parsed) !== prevSig) {
                    hasChanges = true;
                    hasNewLot = true;
                  }
                }
              } catch(e) {}
            }
          }
        }
        
        if (Array.isArray(data.telegramFeed)) {
          const makeFeedSig = (arr) => (arr || []).map(m => `${m.id || ''}:${m.timestamp || ''}`).join('|');
          const prevFeedSig = makeFeedSig(window.telegramFeed);
          if (data.telegramFeed.length > 0) {
            const nextFeedSig = makeFeedSig(data.telegramFeed);
            window.telegramFeed = data.telegramFeed;
            localStorage.setItem('agri_telegram_feed', JSON.stringify(data.telegramFeed));
            if (nextFeedSig !== prevFeedSig) {
              hasChanges = true;
              hasNewLot = true;
            }
          } else {
            const localFeed = localStorage.getItem('agri_telegram_feed');
            if (localFeed) {
              try {
                const parsedF = JSON.parse(localFeed);
                if (Array.isArray(parsedF) && parsedF.length > 0) {
                  window.telegramFeed = parsedF;
                  if (makeFeedSig(parsedF) !== prevFeedSig) hasChanges = true;
                }
              } catch(e) {}
            }
          }
        }

        if (Array.isArray(data.pesateMagazzino)) {
          const makePesSig = (arr) => (arr || []).map(p => `${p.id || ''}:${p.pesoNetto ?? ''}:${p.timestamp || ''}`).join('|');
          const prevPesSig = makePesSig(window.pesateMagazzino);
          const nextPesSig = makePesSig(data.pesateMagazzino);
          window.pesateMagazzino = data.pesateMagazzino;
          if (nextPesSig !== prevPesSig) hasChanges = true;
        }

        if (Array.isArray(data.lavorazioniMagazzino)) {
          const makeLavSig = (arr) => (arr || []).map(o => `${o.id || ''}:${o.stato || ''}:${o.pesoNettoLavoratoKg ?? ''}:${o.pesoScartoKg ?? ''}:${o.updatedAt || ''}`).join('|');
          const prevLavSig = makeLavSig(window.lavorazioniMagazzino);
          const nextLavSig = makeLavSig(data.lavorazioniMagazzino);
          window.lavorazioniMagazzino = data.lavorazioniMagazzino;
          if (nextLavSig !== prevLavSig) hasChanges = true;
        }

        if (data.frigoRettifiche && typeof data.frigoRettifiche === 'object') {
          const prevFrigoSig = JSON.stringify(window.frigoRettifiche || {});
          const nextFrigoSig = JSON.stringify(data.frigoRettifiche);
          window.frigoRettifiche = data.frigoRettifiche;
          if (nextFrigoSig !== prevFrigoSig) hasChanges = true;
        }

        if (Array.isArray(data.spedizioniLive)) {
          const makeSpSig = (arr) => (arr || []).map(s => `${s.id || ''}:${s.stato || ''}:${s.pesoNettoKg ?? ''}:${s.updatedAt || ''}`).join('|');
          const prevSpSig = makeSpSig(window.spedizioniLive);
          const nextSpSig = makeSpSig(data.spedizioniLive);
          window.spedizioniLive = data.spedizioniLive;
          if (nextSpSig !== prevSpSig) {
            hasChanges = true;
            if (typeof applyTrucksUI === 'function') applyTrucksUI();
          }
        }

        const makePersSig = (arr) => (Array.isArray(arr) ? arr : [])
          .map(p => [
            String(p?.id || ''),
            String(p?.reparto || '').toLowerCase(),
            String(p?.campoAssegnato || p?.assegnazione || '').trim(),
            String(p?.nome || '').trim(),
            String(p?.telegramChatId || p?.chatId || '').trim(),
            String(p?.telegramUsername || p?.username || '').trim().toLowerCase(),
            p?.canaleRevocato === true ? '1' : '0',
            p?.attivo === false ? '0' : '1'
          ].join('|'))
          .sort()
          .join(';');

        if ((window._tgLastLocalMutationAt || 0) < startedAt - 1000) {
          if (Array.isArray(data.personale)) {
            const prevPersSig = makePersSig(window.personale);
            const nextPersSig = makePersSig(data.personale);
            if (nextPersSig !== prevPersSig) {
              window.personale = data.personale;
              localStorage.setItem('agri_personale', JSON.stringify(data.personale));
              hasStaffChange = true;
              hasChanges = true;
            }
          }
          if (Array.isArray(data.capisquadra)) {
            const prevCapSig = makePersSig(window.capisquadra);
            const nextCapSig = makePersSig(data.capisquadra);
            if (nextCapSig !== prevCapSig) {
              window.capisquadra = data.capisquadra;
              localStorage.setItem('agri_capisquadra', JSON.stringify(data.capisquadra));
              hasStaffChange = true;
              hasChanges = true;
            }
          }
        }

        harvestMonitorState._lastSyncHadNewLot = hasNewLot;
        harvestMonitorState._lastSyncHadStaffChange = hasStaffChange;
        harvestMonitorState.lastSyncTime = new Date();
        return hasChanges;
      }
    }
  } catch (e) {}
  return false;
}

async function _runFieldLiveSyncTick() {
  const page = document.getElementById('sector-simulatore-campo');
  if (!page || !page.classList.contains('active') || document.hidden) return;
  if (harvestMonitorState._liveSyncInFlight) return;
  harvestMonitorState._liveSyncInFlight = true;
  try {
    const hasNewData = await fetchLiveTelegramUpdates();
    if (hasNewData) {
      renderFieldSimulatorSection();
      if (harvestMonitorState._lastSyncHadNewLot && typeof showToast === 'function') {
        showToast('🔔 Nuovo carico registrato da Telegram!');
      }
    }
  } finally {
    harvestMonitorState._liveSyncInFlight = false;
  }
}

function ensureRealtimeTelegramPolling() {
  if (!window._harvestLiveVisibilityBound) {
    window._harvestLiveVisibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) _runFieldLiveSyncTick();
    });
    window.addEventListener('focus', () => {
      _runFieldLiveSyncTick();
    });
  }
  if (harvestMonitorState.pollingInterval) return;

  harvestMonitorState.pollingInterval = setInterval(_runFieldLiveSyncTick, 3000);
}

// Modal per registrare manualmente un carico o fare test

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
      reply: `✅ Carico registrato correttamente.`,
      campo,
      prodotto: coltura,
      quantita: `${unita} ${contenitore}`,
      kg: kgStimati
    });
  }

  closeQuickManualHarvestModal();
  renderFieldSimulatorSection();
  if (typeof showToast === 'function') {
    showToast(`✅ Carico registrato con successo: ${unita} ${contenitore} di ${coltura}!`);
  }
}

// Esportazione CSV carichi reali (per il campo selezionato)

// Cancellazione di tutti i carichi registrati

async function svuotaCarichiCampoCorrente(fieldName, fieldId = '') {
  const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, '').replace('@', '');
  const fNorm = norm(fieldName);
  const idNorm = norm(fieldId);
  const lots = getRealHarvestLots() || [];
  const isMatch = (l) => {
    if (!l) return false;
    const lc = norm(l.campo || l.fieldName);
    if (fNorm && lc === fNorm) return true;
    if (idNorm && (norm(l.fieldId) === idNorm || lc === idNorm)) return true;
    return false;
  };
  const matching = lots.filter(isMatch);
  if (matching.length === 0) {
    if (typeof showToast === 'function') {
      showToast('ℹ️ Nessun carico registrato per questo campo.');
    }
    return;
  }

  const ok = confirm(`Confermi di voler cancellare tutti i ${matching.length} carichi dal registro di "${fieldName}"?\n\nL'operazione azzererà i totali raccolti per questo campo.`);
  if (!ok) return;

  try {
    const lotIds = matching.map(l => l.id).filter(Boolean);
    const idSet = new Set(lotIds.map(String));
    const current = Array.isArray(window.lottiRaccolto) ? window.lottiRaccolto : lots;
    const updated = current.filter(l => !isMatch(l) && !(l && l.id && idSet.has(String(l.id))));
    window.lottiRaccolto = updated;
    localStorage.setItem('agri_lotti_raccolto', JSON.stringify(updated));

    try {
      await fetch('/api/raccolte/svuota', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          azione: 'svuota_campo',
          campo: fieldName,
          fieldId,
          lotIds
        })
      });
    } catch (e) {
      console.warn('Avviso sincronizzazione server:', e);
    }

    renderFieldSimulatorSection();
    if (typeof showToast === 'function') {
      showToast(`🗑️ Registro di ${fieldName} svuotato (${matching.length} carichi eliminati).`);
    }
  } catch (err) {
    console.error('Errore durante la cancellazione carichi campo:', err);
    alert('Errore durante la cancellazione: ' + err.message);
  }
}

async function svuotaChatCampoCorrente() {
  const ctx = window._activeFieldChatClearContext || {};
  if (!ctx.count) {
    if (typeof showToast === 'function') {
      showToast('ℹ️ Nessun messaggio in chat da svuotare.');
    }
    return;
  }

  const ok = confirm(`Confermi di voler svuotare la chat di "${ctx.fieldName}" (${ctx.count} messaggi)?\n\nI carichi presenti nel registro ufficiale non verranno cancellati.`);
  if (!ok) return;

  try {
    const idSet = new Set((ctx.msgIds || []).map(String));
    const tsSet = new Set((ctx.timestamps || []).map(String));
    const currentFeed = Array.isArray(window.telegramFeed) ? window.telegramFeed : [];
    const updatedFeed = currentFeed.filter(m => {
      if (!m) return false;
      if (m.id && idSet.has(String(m.id))) return false;
      if (m.timestamp && tsSet.has(String(m.timestamp))) return false;
      return true;
    });
    window.telegramFeed = updatedFeed;
    localStorage.setItem('agri_telegram_feed', JSON.stringify(updatedFeed));

    try {
      await fetch('/api/raccolte/svuota-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          campo: ctx.fieldName,
          msgIds: ctx.msgIds || [],
          timestamps: ctx.timestamps || []
        })
      });
    } catch (e) {
      console.warn('Avviso sincronizzazione svuotamento chat:', e);
    }

    renderFieldSimulatorSection();
    if (typeof showToast === 'function') {
      showToast(`🗑️ Chat di ${ctx.fieldName} svuotata.`);
    }
  } catch (err) {
    console.error('Errore durante lo svuotamento della chat:', err);
    alert('Errore durante lo svuotamento della chat: ' + err.message);
  }
}

// Inizializza al caricamento
window.renderFieldSimulatorSection = renderFieldSimulatorSection;
window.closeQuickManualHarvestModal = closeQuickManualHarvestModal;
window.submitQuickManualHarvest = submitQuickManualHarvest;
window.svuotaCarichiCampoCorrente = svuotaCarichiCampoCorrente;
window.svuotaChatCampoCorrente = svuotaChatCampoCorrente;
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
window.renderHarvestFieldsOverview = renderHarvestFieldsOverview;
window.renderHarvestFieldDetail = renderHarvestFieldDetail;
window.apriDettaglioCampo = apriDettaglioCampo;
window.tornaAPanoramicaCampi = tornaAPanoramicaCampi;
window.resetHarvestFieldsOverview = resetHarvestFieldsOverview;
window.closeQuickManualHarvestModal = closeQuickManualHarvestModal;
window.submitQuickManualHarvest = submitQuickManualHarvest;
window.svuotaCarichiCampoCorrente = svuotaCarichiCampoCorrente;
window.svuotaChatCampoCorrente = svuotaChatCampoCorrente;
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
