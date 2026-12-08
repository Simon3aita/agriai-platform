/**
 * AiGrario — Dashboard Titolare
 * Modulo: 11_setup_personale_ruoli.js
 * Settore: 👥 Personale & Ruoli Operativi (Setup Azienda)
 * Descrizione: Gestione essenziale dei 3 Reparti Operativi dell'Azienda:
 *              1. 🌾 Campo (Caposquadra per campo)
 *              2. 📦 Magazzino (Mulettista, Responsabile Linea Trasformazione)
 *              3. 💼 Direzione (Titolare, Ragioniere)
 *              - Vista principale: solo le 3 Card con i nomi e ruoli assegnati
 *              - Vista dettaglio: apertura card con nomi, ruolo/campo, username Telegram e bot
 *              - Comunicazione Inizio Turno: notifica e invio canali Telegram operativi
 */

const REPARTO_RUOLI_OPTIONS = {
  campo: ['Caposquadra'],
  magazzino: ['Mulettista', 'Responsabile Linea Trasformazione'],
  direzione: ['Titolare', 'Ragioniere']
};

const DEFAULT_PERSONALE = [
  {
    id: "pers_1",
    reparto: "campo",
    nome: "Simone",
    ruolo: "Caposquadra Campo 1 - Raccolta Fragole",
    telegramUsername: "Simone_ti",
    telegramChatId: "197438584",
    assegnazione: "Campo 1",
    campoAssegnato: "Campo 1",
    telefono: "+39 340 1234567",
    attivo: true,
    note: "Responsabile raccolta giornaliera Fragole"
  },
  {
    id: "pers_2",
    reparto: "campo",
    nome: "Aldo",
    ruolo: "Caposquadra Campo 2 - Raccolta Pomodoro Datterino / Ciliegino",
    telegramUsername: "Aldo_gag",
    telegramChatId: "",
    assegnazione: "Campo 2",
    campoAssegnato: "Campo 2",
    telefono: "+39 347 7654321",
    attivo: true,
    note: "Responsabile Pomodoro Datterino"
  },
  {
    id: "pers_3",
    reparto: "magazzino",
    nome: "Antonio Esposito",
    ruolo: "Mulettista",
    telegramUsername: "esposito_magazzino",
    telegramChatId: "",
    assegnazione: "Mulettista",
    telefono: "+39 338 9988776",
    attivo: true,
    note: "Pesatura colli alla bilancia e movimentazione celle frigorifere"
  },
  {
    id: "pers_4",
    reparto: "magazzino",
    nome: "Luca Bianchi",
    ruolo: "Responsabile Linea Trasformazione",
    telegramUsername: "luca_trasformazione",
    telegramChatId: "",
    assegnazione: "Responsabile Linea Trasformazione",
    telefono: "+39 333 4455667",
    attivo: true,
    note: "Coordinamento linea di trasformazione e confezionamento"
  },
  {
    id: "pers_5",
    reparto: "direzione",
    nome: "Marco Romano",
    ruolo: "Titolare",
    telegramUsername: "romano_titolare",
    telegramChatId: "",
    assegnazione: "Titolare",
    telefono: "+39 349 1122334",
    attivo: true,
    note: "Direzione generale e supervisione aziendale"
  },
  {
    id: "pers_6",
    reparto: "direzione",
    nome: "Davide Moretti",
    ruolo: "Ragioniere",
    telegramUsername: "davide_ragioniere",
    telegramChatId: "",
    assegnazione: "Ragioniere",
    telefono: "+39 320 5566778",
    attivo: true,
    note: "Amministrazione, ordini clienti e contabilità"
  }
];

// Stato navigazione: null = mostra le 3 card principali; 'campo' | 'magazzino' | 'direzione' = dettaglio reparto
let activeRepartoView = null;

// Helper URL e chiamate API con fallback automatico (Local Server & AiGrario Cloud)
async function callPersonaleApi(endpoint, options = {}) {
  const isFile = (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:');
  const localBase = 'http://127.0.0.1:8090';
  const cloudBase = 'https://app.aigrario.it';

  const targets = isFile 
    ? [localBase + endpoint, cloudBase + endpoint]
    : [endpoint, cloudBase + endpoint];

  const fetchOpts = {
    credentials: 'same-origin',
    cache: 'no-store',
    ...options
  };

  let lastErr = null;
  for (let url of targets) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 7000);
      const res = await fetch(url, { ...fetchOpts, signal: controller.signal });
      clearTimeout(timeoutId);
      if (res.ok) {
        return res;
      }
    } catch (e) {
      lastErr = e;
      console.warn(`[PERSONALE API] Fallito tentativo su ${url}:`, e);
    }
  }
  throw lastErr || new Error(`Server non raggiungibile per ${endpoint}`);
}

// ========================================================
// RECUPERO STATO PERSONALE
// ========================================================

function _dedupePersonaleList(arr) {
  if (!Array.isArray(arr)) return [];
  const byKey = new Map();
  arr.forEach(p => {
    if (!p) return;
    const nome = String(p.nome || '').trim().toLowerCase();
    const rep = _resolvePersonaleReparto(p);
    const ass = String(p.assegnazione || p.campoAssegnato || p.ruolo || '').trim().toLowerCase();
    const key = `${nome}||${rep}||${ass}`;
    if (!nome) {
      byKey.set(`__anon_${p.id || Math.random()}`, p);
      return;
    }
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, p);
    } else {
      const existingActive = !!(existing.telegramChatId || existing.chatId);
      const currActive = !!(p.telegramChatId || p.chatId);
      if (currActive && !existingActive) {
        byKey.set(key, p);
      }
    }
  });
  return Array.from(byKey.values());
}

function getPersonaleList() {
  if (Array.isArray(window.personale)) {
    const deduped = _dedupePersonaleList(window.personale);
    if (deduped.length !== window.personale.length) {
      window.personale = deduped;
      try { localStorage.setItem('agri_personale', JSON.stringify(window.personale)); } catch (e) {}
    }
    return window.personale;
  }
  const saved = localStorage.getItem('agri_personale');
  if (saved !== null) {
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        window.personale = _dedupePersonaleList(parsed);
        return window.personale;
      }
    } catch (e) {}
  }
  window.personale = [];
  return window.personale;
}

function updatePersonaleBadge() {
  const badge = document.getElementById('setupBadge_personale');
  if (!badge) return;
  const list = getPersonaleList();
  badge.textContent = `${list.length} Addetti`;
}

async function syncPersonaleWithServer(userFeedback = false) {
  try {
    const res = await callPersonaleApi('/api/personale');
    if (res && res.ok) {
      const data = await res.json();
      if (Array.isArray(data.personale)) {
        const current = getPersonaleList();
        // Unisci i dati preservando e integrando i telegramChatId
        const merged = data.personale.map(serverP => {
          const localP = current.find(x =>
            String(x?.id ?? '') === String(serverP?.id ?? '') ||
            (serverP.telegramUsername && x.telegramUsername === serverP.telegramUsername)
          );
          if (!serverP.telegramChatId && localP && localP.telegramChatId) {
            serverP.telegramChatId = localP.telegramChatId;
          }
          return serverP;
        });

        window.personale = merged;
        localStorage.setItem('agri_personale', JSON.stringify(merged));
        updatePersonaleBadge();

        // Ridisegna la vista se siamo nel pannello
        if (typeof renderPersonaleSetupSection === 'function') {
          renderPersonaleSetupSection();
        }

        if (userFeedback && typeof showToast === 'function') {
          showToast('🔄 Stato collegamenti Bot Telegram sincronizzato!');
        }
      }
    }
  } catch (err) {
    console.warn('[PERSONALE] Fallita sincronizzazione server:', err);
    if (userFeedback && typeof showToast === 'function') {
      showToast('⚠️ Impossibile sincronizzare lo stato Bot dal server.');
    }
  }
}

// Helper di normalizzazione retrocompatibile reparti e ruoli
function _resolvePersonaleReparto(p) {
  if (!p || typeof p !== 'object') return 'campo';
  const rep = String(p.reparto || '').trim().toLowerCase();
  if (rep === 'campo') return 'campo';
  if (rep === 'magazzino') return 'magazzino';
  if (rep === 'direzione' || rep === 'titolare' || rep === 'supervisore') return 'direzione';
  if (rep === 'ordini' || rep === 'commerciale' || rep === 'spedizioni') {
    const txt = `${p.ruolo || ''} ${p.assegnazione || ''}`.toLowerCase();
    if (
      txt.includes('ragionier') ||
      txt.includes('titolar') ||
      txt.includes('direzion') ||
      txt.includes('amministr')
    ) {
      return 'direzione';
    }
    return 'magazzino';
  }
  return 'campo';
}

function _resolvePersonaleRuolo(p) {
  if (!p || typeof p !== 'object') return '';
  const rep = _resolvePersonaleReparto(p);
  const txt = `${p.ruolo || ''} ${p.assegnazione || ''}`.toLowerCase();
  if (rep === 'campo') {
    return p.campoAssegnato || p.assegnazione || 'Campo 1';
  }
  if (rep === 'magazzino') {
    if (
      txt.includes('trasformaz') ||
      txt.includes('linea') ||
      txt.includes('confezion') ||
      txt.includes('spedizion')
    ) {
      return 'Responsabile Linea Trasformazione';
    }
    if (
      txt.includes('mulett') ||
      txt.includes('bilancia') ||
      txt.includes('pesa') ||
      txt.includes('frigo') ||
      txt.includes('cella')
    ) {
      return 'Mulettista';
    }
    return p.ruolo || p.assegnazione || 'Mulettista';
  }
  if (rep === 'direzione') {
    if (txt.includes('ragionier') || txt.includes('contab') || txt.includes('amministr')) {
      return 'Ragioniere';
    }
    if (txt.includes('titolar') || txt.includes('direzion') || txt.includes('supervis')) {
      return 'Titolare';
    }
    return p.ruolo || p.assegnazione || 'Titolare';
  }
  return p.ruolo || p.assegnazione || '';
}

// Meta per i 3 Reparti
function _getCentralBotHandleForStaff() {
  const tb = window.telegramBots || {};
  const raw = (
    tb.botCentrale?.name ||
    tb.botCampo?.name ||
    tb.botTitolare?.name ||
    tb.botMagazzino?.name ||
    tb.botCommerciale?.name ||
    'AiGrario_bot'
  ).trim();
  const clean = raw.replace(/^@+/, '');
  return '@' + (clean || 'AiGrario_bot');
}

function getRepartoConfig(rep) {
  const centralHandle = _getCentralBotHandleForStaff();
  const centralClean = centralHandle.replace(/^@+/, '');
  const centralLink = `https://t.me/${centralClean}`;
  const normRep = (rep === 'ordini' || rep === 'commerciale' || rep === 'spedizioni')
    ? 'magazzino'
    : ((rep === 'titolare' || rep === 'supervisore') ? 'direzione' : rep);
  switch (normRep) {
    case 'campo':
      return {
        id: 'campo',
        icon: '🌾',
        title: 'Campo',
        subTitle: 'Caposquadra per campo',
        desc: 'Gestione dei capisquadra assegnati ai singoli campi aziendali e invio report carichi su Telegram.',
        ruoli: ['Caposquadra per campo'],
        color: '#34D399',
        bg: 'rgba(52,211,153,0.12)',
        border: 'rgba(52,211,153,0.35)',
        badgeBg: 'rgba(52,211,153,0.18)',
        botName: 'Telegram Centrale (Ruolo Campo)',
        botHandle: centralHandle,
        botLink: centralLink
      };
    case 'magazzino':
      return {
        id: 'magazzino',
        icon: '📦',
        title: 'Magazzino',
        subTitle: 'Mulettista • Responsabile Linea Trasformazione',
        desc: 'Pesatura colli alla bilancia e gestione celle (Mulettista) e coordinamento lavorazioni (Responsabile Linea Trasformazione).',
        ruoli: ['Mulettista', 'Responsabile Linea Trasformazione'],
        color: '#34D399',
        bg: 'rgba(52,211,153,0.12)',
        border: 'rgba(52,211,153,0.35)',
        badgeBg: 'rgba(52,211,153,0.18)',
        botName: 'Telegram Centrale (Ruolo Magazzino)',
        botHandle: centralHandle,
        botLink: centralLink
      };
    case 'direzione':
    default:
      return {
        id: 'direzione',
        icon: '🏢',
        title: 'Direzione',
        subTitle: 'Titolare • Ragioniere',
        desc: 'Direzione aziendale, ordini di lavorazione, amministrazione e supervisione completa dei reparti.',
        ruoli: ['Titolare', 'Ragioniere'],
        color: '#34D399',
        bg: 'rgba(52,211,153,0.12)',
        border: 'rgba(52,211,153,0.35)',
        badgeBg: 'rgba(52,211,153,0.18)',
        botName: 'Telegram Centrale (Ruolo Direzione)',
        botHandle: centralHandle,
        botLink: centralLink
      };
  }
}

// Helper di escaping e matching campo
function _escPersHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function _escPersJs(val) {
  return String(val ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'");
}

function _fieldMatchesPers(assignedVal, ff) {
  if (!assignedVal || !ff) return false;
  const c1 = String(assignedVal).toLowerCase().replace(/\s+/g, '').replace('@', '');
  const c2 = String(ff.name || '').toLowerCase().replace(/\s+/g, '');
  const c3 = String(ff.id || '').toLowerCase().replace(/\s+/g, '');
  if (!c1) return false;
  return c1 === c2 || (c3 && c1 === c3) || (c2 && (c1.includes(c2) || c2.includes(c1)));
}

function _getFarmFieldsListPers() {
  if (typeof farmFields !== 'undefined' && Array.isArray(farmFields)) return farmFields;
  if (Array.isArray(window.farmFields)) return window.farmFields;
  return [];
}

function _getHarvestsListPers() {
  if (typeof harvests !== 'undefined' && Array.isArray(harvests)) return harvests;
  if (Array.isArray(window.harvests)) return window.harvests;
  return [];
}

function _getCampoRaccoltoDisplay(ff) {
  if (!ff || typeof ff !== 'object') {
    return { nome: 'Da assegnare', icon: '—', assigned: false };
  }
  const prodList = Array.isArray(window.prodottiRaccoltoConfig) ? window.prodottiRaccoltoConfig : [];
  const hList = _getHarvestsListPers();

  const rawDest = String(ff.raccoltoDestinato || '').trim();
  if (rawDest) {
    const prodMatch = prodList.find(p => String(p?.name || '').trim().toLowerCase() === rawDest.toLowerCase());
    if (prodList.length === 0 || prodMatch) {
      const crp = hList.find(h => String(h?.name || '').trim().toLowerCase() === rawDest.toLowerCase());
      return {
        nome: rawDest,
        icon: (prodMatch && prodMatch.icon) || (crp && crp.icon) || '🌱',
        assigned: true
      };
    }
  }

  if (Array.isArray(ff.harvestCycles) && ff.harvestCycles.length > 0) {
    const cropId = ff.harvestCycles[0].cropId;
    const h = hList.find(x => x.id === cropId);
    if (h) {
      return { nome: h.name, icon: h.icon || '🌱', assigned: true };
    }
  }

  return { nome: 'Da assegnare', icon: '—', assigned: false };
}

// Helper per identificare la coltura/raccolto associata a un campo
function getColturaInfoPerCampo(campoNome) {
  if (!campoNome) return { nome: 'Ortaggi di stagione', icon: '🌱' };
  
  // 1. Cerca nei farmFields (raccoltoDestinato o harvestCycles)
  const fList = _getFarmFieldsListPers();
  const f = fList.find(x => 
    (x.name && x.name.toLowerCase() === campoNome.toLowerCase()) ||
    (x.id && x.id.toLowerCase() === campoNome.toLowerCase())
  );

  if (f) {
    const info = _getCampoRaccoltoDisplay(f);
    if (info.assigned) {
      return { nome: info.nome, icon: info.icon };
    }
  }

  // 2. Mappatura predefinita rapida per i campi aziendali
  const norm = campoNome.toLowerCase();
  if (norm.includes('campo 1') || norm.includes('fragol')) {
    return { nome: 'Fragole', icon: '🍓' };
  } else if (norm.includes('campo 2') || norm.includes('datterin') || norm.includes('ciliegin')) {
    return { nome: 'Pomodoro Datterino / Ciliegino', nomeBreve: 'Pomodoro Datterino', icon: '🍅' };
  } else if (norm.includes('campo 3') || norm.includes('tavola')) {
    return { nome: 'Pomodoro Normale / da Tavola', icon: '🍅' };
  } else if (norm.includes('campo 4') || norm.includes('fagiolin')) {
    return { nome: 'Fagiolini', icon: '🌱' };
  } else if (norm.includes('campo 5') || norm.includes('zucchin')) {
    return { nome: 'Zucchine', icon: '🥒' };
  }

  return { nome: 'Ortaggi di stagione', icon: '🌱' };
}

// Helper per formattare la mansione estesa ed esplicita (es. "Caposquadra Campo 1 - Raccolta Fragole")
function formatMansioneEstesa(p) {
  const rep = _resolvePersonaleReparto(p);
  if (rep === 'campo') {
    const campo = p.campoAssegnato || p.assegnazione || 'Campo 1';
    const coltura = getColturaInfoPerCampo(campo);
    const colturaTxt = coltura && coltura.nome ? ` - Raccolta ${coltura.nome}` : '';
    return `Caposquadra ${campo}${colturaTxt}`;
  }
  return _resolvePersonaleRuolo(p);
}

// ========================================================
// RENDERING PRINCIPALE
// ========================================================

function renderPersonaleSetupSection(forceOverview = false) {
  if (forceOverview === true) {
    activeRepartoView = null;
  }
  const tgContainer = document.getElementById('telegramSetupContainer');
  if (tgContainer) {
    tgContainer.style.display = activeRepartoView ? 'none' : 'block';
  }
  const container = document.getElementById('personaleSetupContainer');
  if (!container) return;

  const list = getPersonaleList();
  updatePersonaleBadge();

  // Se è attivo il dettaglio di un reparto, renderizziamo il pannello di dettaglio
  if (activeRepartoView) {
    renderRepartoDetailPanel(container, list, activeRepartoView);
    return;
  }

  // ALTRIMENTI: VISTA PRINCIPALE CON ESCLUSIVAMENTE LE 3 CARD REPARTO
  renderTreCardReparti(container, list);
}

// ========================================================
// 1. VISTA CON SOLO LE 3 CARD REPARTO (CON I NOMI ASSEGNATI)
// ========================================================

function renderTreCardReparti(container, list) {
  const reparti = ['campo', 'magazzino', 'direzione'];

  container.innerHTML = `
    <!-- GRIGLIA ESCLUSIVA CON LE 3 CARD REPARTO -->
    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(340px, 1fr)); gap:18px;">
      ${reparti.map(repKey => {
        const cfg = getRepartoConfig(repKey);
        const addettiRep = list.filter(p => _resolvePersonaleReparto(p) === repKey);

        return `
          <div onclick="apriDettaglioReparto('${cfg.id}')" style="background:linear-gradient(145deg, #0E261B 0%, #143526 100%); border:1.5px solid ${cfg.border}; border-radius:16px; padding:20px; cursor:pointer; transition:all 0.25s cubic-bezier(0.4, 0, 0.2, 1); box-shadow:0 8px 24px rgba(0,0,0,0.35); display:flex; flex-direction:column; justify-content:space-between; position:relative; overflow:hidden;" onmouseenter="this.style.transform='translateY(-3px)'; this.style.borderColor='${cfg.color}';" onmouseleave="this.style.transform='none'; this.style.borderColor='${cfg.border}';">
            
            <div>
              <!-- Header Card Reparto: Icona, Titolo e Badge Conteggio -->
              <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:12px;">
                <div style="display:flex; align-items:center; gap:12px;">
                  <div style="font-size:26px; background:${cfg.bg}; border:1px solid ${cfg.border}; width:48px; height:48px; border-radius:12px; display:flex; align-items:center; justify-content:center; overflow:hidden; flex-shrink:0;">
                    ${repKey === 'campo'
                      ? `<img src="/bot_avatars/icon_campo.jpg" alt="Campo" style="width:100%; height:100%; object-fit:cover; display:block;" onerror="this.style.display='none'; this.parentElement.textContent='🌾';">`
                      : cfg.icon}
                  </div>
                  <div>
                    <div style="font-size:16px; font-weight:800; color:white; line-height:1.2;">
                      ${cfg.title}
                    </div>
                    <div style="font-size:11.5px; font-weight:600; color:${cfg.color}; margin-top:2px;">
                      ${cfg.subTitle}
                    </div>
                  </div>
                </div>

                <span style="font-size:11.5px; font-weight:800; padding:4px 10px; border-radius:8px; background:${cfg.badgeBg}; color:${cfg.color}; border:1px solid ${cfg.border}; white-space:nowrap;">
                  ${addettiRep.length} Addetti
                </span>
              </div>

              <!-- Descrizione sintetica del reparto -->
              <div style="font-size:12px; color:#94A3B8; line-height:1.4; margin-bottom:10px;">
                ${cfg.desc}
              </div>

              <!-- Chip Ruoli Previsti nel Reparto -->
              <div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:12px;">
                ${(cfg.ruoli || []).map((rLabel, idx) => `
                  <span style="font-size:10.5px; font-weight:750; color:${cfg.color}; background:${cfg.bg}; border:1px solid ${cfg.border}; padding:3px 9px; border-radius:999px;">
                    ${String.fromCharCode(97 + idx)}. ${rLabel}
                  </span>
                `).join('')}
              </div>

              <!-- BOX IN EVIDENZA: TABELLA COLLABORATORI DESTINATI A QUESTO RUOLO -->
              <div style="background:rgba(8,28,18,0.85); border:1px solid rgba(255,255,255,0.08); border-radius:10px; padding:10px 12px; margin-bottom:14px;">
                ${repKey === 'campo' ? `
                  <!-- INTESTAZIONE 3 COLONNE: NOME - CAMPO - RACCOLTO -->
                  <div style="display:grid; grid-template-columns: 1fr 0.75fr 1.55fr; gap:6px; padding:0 8px 6px 8px; font-size:10px; font-weight:800; color:#94A3B8; text-transform:uppercase; letter-spacing:0.5px; border-bottom:1px solid rgba(255,255,255,0.08); margin-bottom:6px;">
                    <div>Nome</div>
                    <div style="text-align:center;">Campo</div>
                    <div style="text-align:left;">Raccolto</div>
                  </div>

                  <div style="display:flex; flex-direction:column; gap:6px;">
                    ${addettiRep.length > 0 ? addettiRep.map(p => {
                      const campo = p.campoAssegnato || p.assegnazione || 'Campo 1';
                      const coltura = getColturaInfoPerCampo(campo);
                      const labelRaccolto = coltura.nomeBreve || coltura.nome;
                      return `
                        <div style="display:grid; grid-template-columns: 1fr 0.75fr 1.55fr; gap:6px; align-items:center; padding:7px 8px; background:rgba(255,255,255,0.03); border-radius:8px; border:1px solid rgba(255,255,255,0.05);">
                          <!-- Colonna 1: Nome -->
                          <div style="display:flex; align-items:center; gap:6px; min-width:0;">
                            <span style="font-size:13px; flex-shrink:0;">👤</span>
                            <span style="font-size:12.5px; font-weight:800; color:#FFFFFF; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${_formatShortPersonName(p.nome)}</span>
                          </div>

                          <!-- Colonna 2: Campo -->
                          <div style="text-align:center; min-width:0;">
                            <span style="font-size:11px; font-weight:750; color:#38BDF8; background:rgba(56,189,248,0.12); border:1px solid rgba(56,189,248,0.25); padding:3px 7px; border-radius:6px; display:inline-block; white-space:nowrap;">
                              ${campo}
                            </span>
                          </div>

                          <!-- Colonna 3: Raccolto -->
                          <div style="min-width:0;">
                            <span style="font-size:11px; font-weight:750; color:#34D399; background:rgba(52,211,153,0.12); border:1px solid rgba(52,211,153,0.25); padding:3px 7px; border-radius:6px; display:inline-flex; align-items:center; gap:4px; max-width:100%; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${coltura.nome}">
                              <span style="font-size:12px; flex-shrink:0;">${coltura.icon}</span>
                              <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${labelRaccolto}</span>
                            </span>
                          </div>
                        </div>
                      `;
                    }).join('') : `
                      <div style="font-size:12px; color:#64748B; font-style:italic; padding:6px 0;">
                        Nessun collaboratore inserito per questo reparto.
                      </div>
                    `}
                  </div>
                ` : `
                  <!-- ALTRI REPARTI (MAGAZZINO, DIREZIONE) -->
                  <div style="display:flex; justify-content:space-between; align-items:center; padding:0 8px 6px 8px; font-size:10px; font-weight:800; color:#94A3B8; text-transform:uppercase; letter-spacing:0.5px; border-bottom:1px solid rgba(255,255,255,0.08); margin-bottom:6px;">
                    <div>Nome</div>
                    <div style="text-align:right;">Ruolo</div>
                  </div>

                  <div style="display:flex; flex-direction:column; gap:6px;">
                    ${addettiRep.length > 0 ? addettiRep.map(p => {
                      const ruoloLabel = _resolvePersonaleRuolo(p);
                      return `
                      <div style="display:flex; justify-content:space-between; align-items:center; padding:6px 10px; background:rgba(255,255,255,0.03); border-radius:8px; border:1px solid rgba(255,255,255,0.05); gap:10px;">
                        <div style="display:flex; align-items:center; gap:8px; min-width:80px;">
                          <span style="font-size:13px;">👤</span>
                          <span style="font-size:13px; font-weight:800; color:#FFFFFF;">${_formatShortPersonName(p.nome)}</span>
                        </div>
                        <span style="font-size:11px; font-weight:700; color:${cfg.color}; background:${cfg.badgeBg}; border:1px solid ${cfg.border}; padding:3px 9px; border-radius:6px; text-align:right; max-width:65%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${ruoloLabel}">
                          ${ruoloLabel}
                        </span>
                      </div>
                    `;
                    }).join('') : `
                      <div style="font-size:12px; color:#64748B; font-style:italic; padding:6px 0;">
                        Nessun collaboratore inserito per questo reparto.
                      </div>
                    `}
                  </div>
                `}
              </div>
            </div>

            <!-- Footer Card: Pulsante Apri Dettaglio -->
            <div style="border-top:1px solid rgba(255,255,255,0.08); padding-top:12px; display:flex; justify-content:flex-end; align-items:center; flex-wrap:wrap; gap:8px;">
              <div style="font-size:12px; font-weight:800; color:${cfg.color}; display:flex; align-items:center; gap:4px;">
                <span>Apri Scheda Reparto</span>
                <span>➔</span>
              </div>
            </div>

          </div>
        `;
      }).join('')}
    </div>
  `;
}

// ========================================================
// 2. PANNELLO DETTAGLIO REPARTO (NOMI, MANSIONE & TELEGRAM)
// ========================================================

function renderRepartoDetailPanel(container, list, repartoKey) {
  const normKey = (repartoKey === 'ordini' || repartoKey === 'commerciale' || repartoKey === 'spedizioni')
    ? 'magazzino'
    : ((repartoKey === 'titolare' || repartoKey === 'supervisore') ? 'direzione' : repartoKey);
  const cfg = getRepartoConfig(normKey);
  const addetti = list.filter(p => _resolvePersonaleReparto(p) === normKey);

  container.innerHTML = `
    ${normKey === 'campo' ? (() => {
      const fields = _getFarmFieldsListPers();
      const assignedIds = new Set();
      const rowsHtml = fields.map(ff => {
        const racInfo = _getCampoRaccoltoDisplay(ff);
        const capis = addetti.filter(p => _fieldMatchesPers(p.campoAssegnato || p.assegnazione, ff));
        capis.forEach(c => assignedIds.add(String(c.id)));
        const campoSafeHtml = _escPersHtml(ff.name);
        const campoSafeJs = _escPersJs(ff.name);

        return `
          <tr style="border-bottom:1px solid rgba(255,255,255,0.06); transition:background 0.16s ease;"
              onmouseenter="this.style.background='rgba(52,211,153,0.05)';"
              onmouseleave="this.style.background='transparent';">
            <td style="padding:14px 16px; white-space:nowrap;">
              <div style="display:flex; align-items:center; gap:10px;">
                <div style="width:36px; height:36px; flex-shrink:0; border-radius:10px; overflow:hidden; background:rgba(52,211,153,0.12); border:1.5px solid rgba(52,211,153,0.35); display:flex; align-items:center; justify-content:center;">
                  <img src="/bot_avatars/icon_campo.jpg" alt="Campo" style="width:100%; height:100%; object-fit:cover; display:block;"
                    onerror="this.style.display='none'; this.parentElement.textContent='🌾';">
                </div>
                <div>
                  <div style="font-size:14.5px; font-weight:850; color:#FFFFFF;">${campoSafeHtml}</div>
                  <div style="font-size:11.5px; color:#94A3B8; font-weight:600;">
                    ${_escPersHtml(ff.type || 'Serra')} • ${ff.sqm ? ff.sqm.toLocaleString('it-IT') + ' mq' : 'Appezzamento'}
                  </div>
                </div>
              </div>
            </td>
            <td style="padding:14px 16px; white-space:nowrap;">
              ${racInfo.assigned ? `
                <span style="display:inline-flex; align-items:center; gap:6px; font-size:12.5px; font-weight:800; color:#34D399; background:rgba(16,185,129,0.14); border:1px solid rgba(52,211,153,0.35); padding:5px 11px; border-radius:999px;">
                  <span>${racInfo.icon}</span>
                  <span>${_escPersHtml(racInfo.nome)}</span>
                </span>
              ` : `
                <span style="display:inline-flex; align-items:center; gap:6px; font-size:12px; font-weight:700; color:#94A3B8; background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.12); padding:5px 11px; border-radius:999px;">
                  Da assegnare
                </span>
              `}
            </td>
            <td style="padding:14px 16px;">
              ${capis.length > 0 ? `
                <div style="display:flex; flex-direction:column; gap:6px;">
                  ${capis.map(p => `
                      <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; background:rgba(8,28,18,0.85); border:1px solid rgba(52,211,153,0.28); border-radius:10px; padding:7px 10px;">
                        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; min-width:0;">
                          <span style="font-size:13px;">👤</span>
                          <span style="font-size:13px; font-weight:800; color:#FFFFFF;">${_escPersHtml(_formatShortPersonName(p.nome))}</span>
                          ${p.telegramChatId ? `
                            <span style="font-size:10.5px; font-weight:800; color:#34D399; background:rgba(52,211,153,0.14); border:1px solid rgba(52,211,153,0.32); padding:2px 7px; border-radius:6px;">🟢 Attivo</span>
                          ` : `
                            <span style="font-size:10.5px; font-weight:800; color:#F59E0B; background:rgba(245,158,11,0.14); border:1px solid rgba(245,158,11,0.3); padding:2px 7px; border-radius:6px;">🟡 In attesa</span>
                          `}
                        </div>
                        <div style="display:flex; align-items:center; gap:5px;">
                          <button type="button" onclick="invitaPersonaleSuWhatsApp('${_escPersJs(p.id)}')" style="background:rgba(37,211,102,0.18); border:1px solid rgba(37,211,102,0.5); color:#4ADE80; border-radius:6px; padding:3px 7px; font-size:10.5px; font-weight:800; cursor:pointer;" title="Invita via WhatsApp">📲 WA</button>
                          <button type="button" onclick="eliminaPersonaleConfirm('${_escPersJs(p.id)}')" style="background:rgba(239,68,68,0.12); border:1px solid rgba(239,68,68,0.25); color:#FCA5A5; border-radius:6px; padding:3px 7px; font-size:11px; cursor:pointer;" title="Rimuovi Addetto">🗑️</button>
                        </div>
                      </div>
                    `).join('')}
                </div>
              ` : `
                <span style="font-size:12px; font-weight:700; color:#94A3B8; background:rgba(255,255,255,0.05); border:1px dashed rgba(255,255,255,0.16); padding:5px 11px; border-radius:8px; display:inline-block;">
                  Nessun caposquadra assegnato
                </span>
              `}
            </td>
            <td style="padding:14px 16px; text-align:right; white-space:nowrap;">
              ${racInfo.assigned ? `
                <button type="button" onclick="openAssegnaCaposquadraModal('${campoSafeJs}')"
                  style="background:linear-gradient(135deg, #059669, #10B981); color:#FFFFFF; border:none; border-radius:8px; padding:8px 14px; font-size:12px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:6px; box-shadow:0 4px 12px rgba(16,185,129,0.28);">
                  <span>👤</span>
                  <span>Aggiungi Caposquadra</span>
                </button>
              ` : `
                <button type="button" disabled title="Assegna prima un prodotto in raccolta a questo campo"
                  style="background:rgba(255,255,255,0.07); color:#64748B; border:1px solid rgba(255,255,255,0.12); border-radius:8px; padding:8px 14px; font-size:12px; font-weight:800; opacity:0.65; cursor:not-allowed; display:inline-flex; align-items:center; gap:6px; box-shadow:none;">
                  <span>👤</span>
                  <span>Aggiungi Caposquadra</span>
                </button>
              `}
            </td>
          </tr>
        `;
      }).join('');

      const unmappedAddetti = addetti.filter(p => !assignedIds.has(String(p.id)));

      return `
        <div style="background:linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border:1.5px solid ${cfg.border}; border-radius:14px; overflow-x:auto; box-shadow:0 8px 24px rgba(0,0,0,0.35);">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; padding:14px 18px; border-bottom:1px solid rgba(52,211,153,0.2); background:rgba(0,0,0,0.22);">
            <div style="font-size:14px; font-weight:850; color:#F8FAFC; display:flex; align-items:center; gap:8px;">
              <span>🗺️</span>
              <span>Campi in Raccolta &amp; Assegnazione Capisquadra</span>
            </div>
            <span style="font-size:11.5px; font-weight:750; color:#34D399; background:rgba(16,185,129,0.14); border:1px solid rgba(52,211,153,0.3); padding:3px 10px; border-radius:999px;">
              ${fields.length} ${fields.length === 1 ? 'Campo' : 'Campi'}
            </span>
          </div>
          <table style="width:100%; border-collapse:collapse; min-width:760px; text-align:left;">
            <thead>
              <tr style="background:rgba(0,0,0,0.35); border-bottom:1px solid rgba(52,211,153,0.22);">
                <th style="font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.6px; color:#94A3B8; padding:12px 16px; white-space:nowrap;">Campo</th>
                <th style="font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.6px; color:#94A3B8; padding:12px 16px; white-space:nowrap;">Prodotto in Raccolta</th>
                <th style="font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.6px; color:#94A3B8; padding:12px 16px; white-space:nowrap;">Caposquadra Assegnato</th>
                <th style="font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.6px; color:#94A3B8; padding:12px 16px; white-space:nowrap; text-align:right;">Azione</th>
              </tr>
            </thead>
            <tbody>
              ${fields.length > 0 ? rowsHtml : `
                <tr>
                  <td colspan="4" style="padding:32px 16px; text-align:center; color:#94A3B8; font-size:13px;">
                    <div>Nessun campo in raccolta configurato.</div>
                    ${typeof openCampiColtivazioneModal === 'function' ? `
                      <button type="button" onclick="openCampiColtivazioneModal()" style="margin-top:12px; background:linear-gradient(135deg, #10B981, #059669); color:#042F2E; border:none; border-radius:8px; padding:8px 16px; font-size:12.5px; font-weight:900; cursor:pointer;">
                        🗺️ Configura Campi in Raccolta
                      </button>
                    ` : ''}
                  </td>
                </tr>
              `}
            </tbody>
          </table>
        </div>

        ${unmappedAddetti.length > 0 ? `
          <div style="margin-top:16px; background:rgba(8,28,18,0.85); border:1px solid rgba(255,255,255,0.12); border-radius:12px; padding:14px 16px;">
            <div style="font-size:12px; font-weight:800; color:#94A3B8; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:10px;">
              Altri Capisquadra non associati a un campo attivo (${unmappedAddetti.length})
            </div>
            <div style="display:flex; flex-direction:column; gap:8px;">
              ${unmappedAddetti.map(p => `
                <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; padding:8px 12px; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.08); border-radius:9px;">
                  <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                    <span>👤</span>
                    <span style="font-size:13px; font-weight:800; color:#FFFFFF;">${_escPersHtml(_formatShortPersonName(p.nome))}</span>
                    <span style="font-size:11px; color:#94A3B8;">(${_escPersHtml(p.campoAssegnato || p.assegnazione || 'Nessun campo')})</span>
                  </div>
                  <div style="display:flex; align-items:center; gap:6px;">
                    <button type="button" onclick="eliminaPersonaleConfirm('${_escPersJs(p.id)}')" style="background:rgba(239,68,68,0.12); border:1px solid rgba(239,68,68,0.25); color:#FCA5A5; border-radius:6px; padding:4px 8px; font-size:11.5px; cursor:pointer;" title="Rimuovi Addetto">🗑️</button>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      `;
    })() : ((normKey === 'magazzino' || normKey === 'direzione') ? (() => {
      const roleTablesConfig = {
        magazzino: {
          headerIcon: '📦',
          headerTitle: 'Ruoli Magazzino &amp; Assegnazione Addetti',
          hoverBg: 'rgba(52,211,153,0.05)',
          headBorder: 'rgba(52,211,153,0.22)',
          pillBorder: 'rgba(52,211,153,0.28)',
          btnGradient: 'linear-gradient(135deg, #059669, #10B981)',
          btnShadow: 'rgba(16,185,129,0.28)',
          roles: [
            {
              ruolo: 'Mulettista',
              icon: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#34D399" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="display:block;"><path d="M5 17H3v-5l2-4h5v9"/><path d="M10 17h4v-7h-4"/><path d="M14 5v12"/><path d="M14 15h7"/><path d="M14 17h7"/><rect x="16" y="10" width="5" height="5" rx="0.6" fill="rgba(52,211,153,0.22)"/><circle cx="6.5" cy="17.5" r="2" fill="#081C12"/><circle cx="12.5" cy="17.5" r="1.7" fill="#081C12"/></svg>',
              desc: 'Pesatura colli alla bilancia, controllo tara e movimentazione celle frigorifere',
              btnLabel: 'Aggiungi Mulettista'
            },
            {
              ruolo: 'Responsabile Linea Trasformazione',
              icon: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round" style="display:block;"><circle cx="9.2" cy="10.2" r="2.7" fill="#EF4444" stroke="#FCA5A5" stroke-width="1"/><circle cx="14.8" cy="10.2" r="2.7" fill="#EF4444" stroke="#FCA5A5" stroke-width="1"/><circle cx="12" cy="8.5" r="2.6" fill="#F87171" stroke="#FECACA" stroke-width="1"/><path d="M11.4 5.8c.4-.9 1.3-1.3 2-.9" stroke="#34D399" stroke-width="1.5"/><path d="M3.5 11.5h17l-1.6 7.2a1.8 1.8 0 0 1-1.76 1.3H6.86a1.8 1.8 0 0 1-1.76-1.3L3.5 11.5z" fill="rgba(16,185,129,0.22)" stroke="#34D399" stroke-width="1.8"/><rect x="8.5" y="14.2" width="7" height="3.2" rx="0.8" fill="#F8FAFC" opacity="0.9"/><line x1="10" y1="15.8" x2="14" y2="15.8" stroke="#065F46" stroke-width="1.2"/></svg>',
              desc: 'Coordinamento linea di trasformazione, lavorazioni ordini e confezionamento',
              btnLabel: 'Aggiungi Resp. Linea'
            }
          ]
        },
        direzione: {
          headerIcon: '🏢',
          headerTitle: 'Ruoli Direzione &amp; Assegnazione Addetti',
          hoverBg: 'rgba(52,211,153,0.05)',
          headBorder: 'rgba(52,211,153,0.22)',
          pillBorder: 'rgba(52,211,153,0.28)',
          btnGradient: 'linear-gradient(135deg, #059669, #10B981)',
          btnShadow: 'rgba(16,185,129,0.28)',
          roles: [
            {
              ruolo: 'Titolare',
              icon: '👔',
              desc: 'Direzione generale, supervisione aziendale e gestione ordini',
              btnLabel: 'Aggiungi Titolare'
            },
            {
              ruolo: 'Ragioniere',
              icon: '🧾',
              desc: 'Amministrazione, contabilità, ordini clienti e fatturazione',
              btnLabel: 'Aggiungi Ragioniere'
            }
          ]
        }
      };

      const tblCfg = roleTablesConfig[normKey];
      const repSafeJs = _escPersJs(normKey);

      const rowsHtml = tblCfg.roles.map(roleItem => {
        const assignedStaff = addetti.filter(p => _resolvePersonaleRuolo(p) === roleItem.ruolo);
        const countLabel = assignedStaff.length === 1 ? '1 addetto' : `${assignedStaff.length} addetti`;
        const ruoloSafeHtml = _escPersHtml(roleItem.ruolo);
        const ruoloSafeJs = _escPersJs(roleItem.ruolo);

        return `
          <tr style="border-bottom:1px solid rgba(255,255,255,0.06); transition:background 0.16s ease;"
              onmouseenter="this.style.background='${tblCfg.hoverBg}';"
              onmouseleave="this.style.background='transparent';">
            <td style="padding:14px 16px;">
              <div style="display:flex; align-items:center; gap:12px;">
                <div style="width:40px; height:40px; flex-shrink:0; border-radius:10px; background:${cfg.bg}; border:1.5px solid ${cfg.border}; display:flex; align-items:center; justify-content:center; font-size:20px;">
                  ${roleItem.icon}
                </div>
                <div>
                  <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                    <span style="font-size:14.5px; font-weight:850; color:#FFFFFF;">${ruoloSafeHtml}</span>
                    <span style="font-size:10.5px; font-weight:800; color:${cfg.color}; background:${cfg.badgeBg}; border:1px solid ${cfg.border}; padding:2px 8px; border-radius:999px;">
                      ${countLabel}
                    </span>
                  </div>
                  <div style="font-size:11.5px; color:#94A3B8; margin-top:3px; line-height:1.35;">
                    ${_escPersHtml(roleItem.desc)}
                  </div>
                </div>
              </div>
            </td>
            <td style="padding:14px 16px;">
              ${assignedStaff.length > 0 ? `
                <div style="display:flex; flex-direction:column; gap:6px;">
                  ${assignedStaff.map(p => `
                      <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; background:rgba(8,28,18,0.85); border:1px solid ${tblCfg.pillBorder}; border-radius:10px; padding:7px 10px;">
                        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; min-width:0;">
                          <span style="font-size:13px;">👤</span>
                          <span style="font-size:13px; font-weight:800; color:#FFFFFF;">${_escPersHtml(_formatShortPersonName(p.nome))}</span>
                          ${p.telegramChatId ? `
                            <span style="font-size:10.5px; font-weight:800; color:#34D399; background:rgba(52,211,153,0.14); border:1px solid rgba(52,211,153,0.32); padding:2px 7px; border-radius:6px;">🟢 Attivo</span>
                          ` : `
                            <span style="font-size:10.5px; font-weight:800; color:#F59E0B; background:rgba(245,158,11,0.14); border:1px solid rgba(245,158,11,0.3); padding:2px 7px; border-radius:6px;">🟡 In attesa</span>
                          `}
                        </div>
                        <div style="display:flex; align-items:center; gap:5px;">
                          <button type="button" onclick="invitaPersonaleSuWhatsApp('${_escPersJs(p.id)}')" style="background:rgba(37,211,102,0.18); border:1px solid rgba(37,211,102,0.5); color:#4ADE80; border-radius:6px; padding:3px 7px; font-size:10.5px; font-weight:800; cursor:pointer;" title="Invita via WhatsApp">📲 WA</button>
                          <button type="button" onclick="eliminaPersonaleConfirm('${_escPersJs(p.id)}')" style="background:rgba(239,68,68,0.12); border:1px solid rgba(239,68,68,0.25); color:#FCA5A5; border-radius:6px; padding:3px 7px; font-size:11px; cursor:pointer;" title="Rimuovi Addetto">🗑️</button>
                        </div>
                      </div>
                    `).join('')}
                </div>
              ` : `
                <span style="font-size:12px; font-weight:700; color:#94A3B8; background:rgba(255,255,255,0.05); border:1px dashed rgba(255,255,255,0.16); padding:5px 11px; border-radius:8px; display:inline-block;">
                  Nessun addetto assegnato
                </span>
              `}
            </td>
            <td style="padding:14px 16px; text-align:right; white-space:nowrap;">
              <button type="button" onclick="openAssegnaRuoloRepartoModal('${repSafeJs}', '${ruoloSafeJs}')"
                style="background:${tblCfg.btnGradient}; color:#FFFFFF; border:none; border-radius:8px; padding:8px 14px; font-size:12px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:6px; box-shadow:0 4px 12px ${tblCfg.btnShadow};">
                <span>➕</span>
                <span>${_escPersHtml(roleItem.btnLabel)}</span>
              </button>
            </td>
          </tr>
        `;
      }).join('');

      return `
        <div style="background:linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border:1.5px solid ${cfg.border}; border-radius:14px; overflow-x:auto; box-shadow:0 8px 24px rgba(0,0,0,0.35);">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; padding:14px 18px; border-bottom:1px solid ${tblCfg.headBorder}; background:rgba(0,0,0,0.22);">
            <div style="font-size:14px; font-weight:850; color:#F8FAFC; display:flex; align-items:center; gap:8px;">
              <span>${tblCfg.headerIcon}</span>
              <span>${tblCfg.headerTitle}</span>
            </div>
            <span style="font-size:11.5px; font-weight:750; color:${cfg.color}; background:${cfg.badgeBg}; border:1px solid ${cfg.border}; padding:3px 10px; border-radius:999px;">
              ${tblCfg.roles.length} Ruoli • ${addetti.length} ${addetti.length === 1 ? 'Addetto' : 'Addetti'}
            </span>
          </div>
          <table style="width:100%; border-collapse:collapse; min-width:740px; text-align:left;">
            <thead>
              <tr style="background:rgba(0,0,0,0.35); border-bottom:1px solid ${tblCfg.headBorder};">
                <th style="font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.6px; color:#94A3B8; padding:12px 16px; white-space:nowrap;">Ruolo</th>
                <th style="font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.6px; color:#94A3B8; padding:12px 16px; white-space:nowrap;">Addetti Assegnati</th>
                <th style="font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.6px; color:#94A3B8; padding:12px 16px; white-space:nowrap; text-align:right;">Azione</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
        </div>
      `;
    })() : `
      <!-- ELENCO DETTAGLIATO OPERATORI: NOMI, MANSIONE & USERNAME TELEGRAM -->
      <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(340px, 1fr)); gap:14px;">
        ${addetti.map(p => `
            <div style="background:linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border:1.5px solid ${cfg.border}; border-radius:14px; padding:16px 18px; display:flex; flex-direction:column; justify-content:space-between; gap:12px; box-shadow:0 6px 20px rgba(0,0,0,0.32);">
              
              <div>
                <!-- 1. Nome della Persona e Azioni Modifica/Elimina -->
                <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:6px;">
                  <div style="display:flex; align-items:center; gap:10px;">
                    <div style="font-size:20px; background:${cfg.bg}; border:1px solid ${cfg.border}; width:40px; height:40px; border-radius:10px; display:flex; align-items:center; justify-content:center;">
                      👤
                    </div>
                    <div>
                      <div style="font-size:15.5px; font-weight:800; color:white;">
                        ${_formatShortPersonName(p.nome)}
                      </div>
                      <div style="font-size:12px; font-weight:700; color:${cfg.color}; margin-top:2px;">
                        ${_resolvePersonaleRuolo(p)}
                      </div>
                    </div>
                  </div>

                  <div style="display:flex; align-items:center; gap:6px;">
                    <button type="button" onclick="invitaPersonaleSuWhatsApp('${p.id}')" style="background:rgba(37,211,102,0.18); border:1px solid rgba(37,211,102,0.5); color:#4ADE80; border-radius:6px; padding:4px 8px; font-size:11px; font-weight:800; cursor:pointer;" title="Genera link monouso e invita ${p.nome} via WhatsApp">
                      📲 WA
                    </button>
                    <button type="button" onclick="eliminaPersonaleConfirm('${p.id}')" style="background:rgba(239,68,68,0.12); border:1px solid rgba(239,68,68,0.25); color:#FCA5A5; border-radius:6px; padding:4px 8px; font-size:11.5px; cursor:pointer;" title="Rimuovi Addetto">
                      🗑️
                    </button>
                  </div>
                </div>

                <!-- 2. Ruolo / Campo Assegnato Oggi -->
                <div style="background:rgba(0,0,0,0.35); border:1px solid rgba(255,255,255,0.07); border-radius:10px; padding:10px 12px; margin:10px 0;">
                  <div style="margin-bottom:6px;">
                    <span style="font-size:10.5px; font-weight:800; color:#94A3B8; text-transform:uppercase; letter-spacing:0.5px;">
                      📍 Ruolo Operativo Assegnato:
                    </span>
                  </div>

                  <!-- Dropdown Rapido Ruolo per Magazzino / Direzione -->
                  <select onchange="onCambiaRuoloRapido('${p.id}', this.value)" style="width:100%; background:#081C12; border:1.5px solid ${cfg.border}; color:white; font-size:12.5px; font-weight:800; border-radius:7px; padding:6px 8px; cursor:pointer;">
                    ${(REPARTO_RUOLI_OPTIONS[normKey] || []).map(opt => {
                      const curRuolo = _resolvePersonaleRuolo(p);
                      const isSel = (curRuolo === opt);
                      return `<option value="${opt}" ${isSel ? 'selected' : ''}>${opt}</option>`;
                    }).join('')}
                  </select>
                </div>

                <!-- 3. Telefono & Note (se presenti) -->
                ${(p.telefono || p.note) ? `
                  <div style="display:flex; flex-direction:column; gap:4px; margin-bottom:8px;">
                    ${p.telefono ? `
                      <div style="font-size:11px; color:#94A3B8; display:flex; align-items:center; gap:5px;">
                        <span>📞</span>
                        <span style="font-weight:600; color:#CBD5E1;">${p.telefono}</span>
                      </div>
                    ` : ''}
                    ${p.note ? `
                      <div style="font-size:11px; color:#94A3B8; font-style:italic; line-height:1.3;">
                        "${p.note}"
                      </div>
                    ` : ''}
                  </div>
                ` : ''}
              </div>

              <!-- 4. Badge Canale Attivo -->
              <div style="border-top:1px solid rgba(255,255,255,0.08); padding-top:12px; display:flex; justify-content:flex-end; align-items:center; flex-wrap:wrap; gap:8px;">
                <!-- Badge Stato Canale Attivo -->
                <div>
                  ${p.telegramChatId ? `
                    <span style="font-size:11px; font-weight:800; color:#34D399; background:rgba(52,211,153,0.15); border:1px solid rgba(52,211,153,0.35); padding:4px 10px; border-radius:6px; display:inline-flex; align-items:center; gap:5px;" title="Canale Telegram attivo: ${p.telegramChatId}">
                      <span>🟢</span>
                      <span>Canale Attivo</span>
                    </span>
                  ` : `
                    <span style="font-size:11px; font-weight:800; color:#F59E0B; background:rgba(245,158,11,0.15); border:1px solid rgba(245,158,11,0.3); padding:4px 10px; border-radius:6px; display:inline-flex; align-items:center; gap:5px;" title="In attesa di attivazione canale">
                      <span>🟡</span>
                      <span>In attesa</span>
                    </span>
                  `}
                </div>
              </div>

            </div>
          `).join('')}
      </div>

      <!-- Nessun collaboratore in questo reparto -->
      ${addetti.length === 0 ? `
        <div style="background:var(--surface); border:1px dashed var(--border); border-radius:14px; padding:32px; text-align:center; color:#94A3B8; margin-top:16px;">
          <div style="font-size:32px; margin-bottom:8px;">👥</div>
          <div style="font-size:14px; font-weight:700; color:white;">Nessun collaboratore in ${cfg.title}</div>
          <div style="font-size:12px; margin-top:4px;">Clicca su "Aggiungi Addetto" per registrare il personale per questo reparto.</div>
        </div>
      ` : ''}
    `)}
  `;
}

// Navigazione tra le 3 card e il pannello
function apriDettaglioReparto(repartoKey) {
  activeRepartoView = repartoKey;
  renderPersonaleSetupSection();
}

function resetPersonaleRepartoView() {
  activeRepartoView = null;
}

function isPersonaleRepartoDetailOpen() {
  return Boolean(activeRepartoView);
}
window.isPersonaleRepartoDetailOpen = isPersonaleRepartoDetailOpen;

function chiudiDettaglioReparto() {
  activeRepartoView = null;
  renderPersonaleSetupSection();
}

// ========================================================
// 3. COMUNICAZIONE INIZIO TURNO (CANALI TELEGRAM & MANSIONI)
// ========================================================

// ========================================================
// 3. COMUNICAZIONE INIZIO TURNO PERSONALIZZATA PER CAPOSQUADRA
// ========================================================

let turnoModalActiveReparto = 'campo';
let turnoModalSelectedPersonId = null;

function generaMessaggioPersonalizzatoSingolo(p, notaExtra = '') {
  const d = new Date();
  const options = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };
  const dataOggiStr = d.toLocaleDateString('it-IT', options);
  const rep = _resolvePersonaleReparto(p);
  const cfg = getRepartoConfig(rep);
  const assegnazione = p.campoAssegnato || p.assegnazione || p.ruolo || 'Reparto Operativo';

  let msg = `☀️ <b>AiGrario — BRIEFING INIZIO TURNO</b>\n`;
  msg += `📅 <i>${dataOggiStr.charAt(0).toUpperCase() + dataOggiStr.slice(1)}</i>\n\n`;

  if (rep === 'campo') {
    const coltura = getColturaInfoPerCampo(assegnazione);
    msg += `🌾 Ciao <b>${_formatShortPersonName(p.nome)}</b>!\n`;
    msg += `📍 <b>Oggi ti occuperai esclusivamente di:</b>\n`;
    msg += `👉 <b>Caposquadra — ${assegnazione}</b>\n`;
    msg += `${coltura.icon} <b>Tipo di Raccolto:</b> <b>${coltura.nome}</b>\n\n`;
    msg += `🤖 <b>Canale Telegram per report & invio carichi:</b>\n${cfg.botHandle}\n`;
  } else if (rep === 'magazzino') {
    const ruoloMag = _resolvePersonaleRuolo(p);
    const attivitaMag = ruoloMag === 'Responsabile Linea Trasformazione'
      ? 'Coordinamento linea di trasformazione, lavorazioni ordini e confezionamento'
      : 'Pesatura colli alla bilancia, controllo tara e stoccaggio in cella frigorifera';
    msg += `📦 Ciao <b>${_formatShortPersonName(p.nome)}</b>!\n`;
    msg += `📍 <b>Ruolo assegnato oggi:</b>\n`;
    msg += `👉 <b>${ruoloMag}</b>\n`;
    msg += `⚙️ <b>Attività:</b> ${attivitaMag}\n\n`;
    msg += `🤖 <b>Canale Telegram per bilancia, celle e linea:</b>\n${cfg.botHandle}\n`;
  } else {
    const ruoloDir = _resolvePersonaleRuolo(p);
    msg += `💼 Ciao <b>${_formatShortPersonName(p.nome)}</b>!\n`;
    msg += `📍 <b>Ruolo Direzione:</b>\n`;
    msg += `👉 <b>${ruoloDir}</b>\n`;
    msg += `📊 <b>Attività:</b> Direzione operativa, ordini clienti e supervisione aziendale\n\n`;
    msg += `🤖 <b>Canale Telegram Direzione:</b>\n${cfg.botHandle}\n`;
  }

  if (notaExtra && notaExtra.trim()) {
    msg += `\n📢 <b>Istruzioni della Direzione:</b>\n<i>${notaExtra.trim()}</i>\n`;
  }

  msg += `\n💬 <i>Invia note vocali o messaggi al bot appena effettuata ogni operazione. Buon lavoro!</i>`;
  return msg;
}

function generaTestoInizioTurno(repartoTarget = null) {
  const list = getPersonaleList();
  const d = new Date();
  const options = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };
  const dataOggiStr = d.toLocaleDateString('it-IT', options);

  let msg = `☀️ <b>AiGrario — BRIEFING INIZIO TURNO</b>\n`;
  msg += `📅 <i>${dataOggiStr.charAt(0).toUpperCase() + dataOggiStr.slice(1)}</i>\n\n`;

  const compilaSezione = (repKey) => {
    const cfg = getRepartoConfig(repKey);
    const addetti = list.filter(p => _resolvePersonaleReparto(p) === repKey);
    if (addetti.length === 0) return '';

    let sec = `${cfg.icon} <b>${cfg.title.toUpperCase()}:</b>\n`;
    addetti.forEach(p => {
      const rep = _resolvePersonaleReparto(p);
      const crp = (rep === 'campo') ? getColturaInfoPerCampo(p.campoAssegnato || p.assegnazione) : null;
      const colturaTxt = crp ? ` (${crp.icon} ${crp.nome})` : '';
      const ruoloLabel = rep === 'campo' ? (p.campoAssegnato || p.assegnazione || 'Campo 1') : _resolvePersonaleRuolo(p);
      sec += `• <b>${_formatShortPersonName(p.nome)}</b>: ${ruoloLabel}${colturaTxt}\n`;
    });
    sec += `👉 <b>Canale Telegram per invio attività:</b> ${cfg.botHandle}\n\n`;
    return sec;
  };

  if (!repartoTarget || repartoTarget === 'all') {
    msg += compilaSezione('campo');
    msg += compilaSezione('magazzino');
    msg += compilaSezione('direzione');
  } else {
    msg += compilaSezione(repartoTarget);
  }

  msg += `💬 <i>Si ricorda di inviare note vocali o messaggi al rispettivo Bot appena completata ogni operazione. Buon lavoro!</i>`;
  return msg;
}

function openInizioTurnoModal(repartoPredefinito = null) {
  let modal = document.getElementById('inizioTurnoModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'inizioTurnoModal';
    modal.style.position = 'fixed';
    modal.style.top = '0';
    modal.style.left = '0';
    modal.style.width = '100vw';
    modal.style.height = '100vh';
    modal.style.background = 'rgba(0,0,0,0.8)';
    modal.style.display = 'flex';
    modal.style.alignItems = 'center';
    modal.style.justifyContent = 'center';
    modal.style.zIndex = '99999';
    modal.style.backdropFilter = 'blur(4px)';
    document.body.appendChild(modal);
  }

  turnoModalActiveReparto = repartoPredefinito || activeRepartoView || 'campo';
  if (turnoModalActiveReparto === 'ordini' || turnoModalActiveReparto === 'commerciale' || turnoModalActiveReparto === 'spedizioni') {
    turnoModalActiveReparto = 'magazzino';
  } else if (turnoModalActiveReparto === 'titolare' || turnoModalActiveReparto === 'supervisore') {
    turnoModalActiveReparto = 'direzione';
  }
  const list = getPersonaleList();
  const targetAddetti = (turnoModalActiveReparto === 'all') 
    ? list 
    : list.filter(p => _resolvePersonaleReparto(p) === turnoModalActiveReparto);

  turnoModalSelectedPersonId = (targetAddetti.length > 0) ? targetAddetti[0].id : null;

  renderInizioTurnoModalContent(modal);
  modal.style.display = 'flex';
}

function renderInizioTurnoModalContent(modalEl = null) {
  const modal = modalEl || document.getElementById('inizioTurnoModal');
  if (!modal) return;

  const list = getPersonaleList();
  const targetAddetti = (turnoModalActiveReparto === 'all') 
    ? list 
    : list.filter(p => _resolvePersonaleReparto(p) === turnoModalActiveReparto);

  // Seleziona la persona corrente per l'anteprima
  let personaSelezionata = targetAddetti.find(p => p.id === turnoModalSelectedPersonId);
  if (!personaSelezionata && targetAddetti.length > 0) {
    personaSelezionata = targetAddetti[0];
    turnoModalSelectedPersonId = personaSelezionata.id;
  }

  const notaInput = document.getElementById('turnoModalNotaGenerale');
  const notaGenerale = notaInput ? notaInput.value : '';

  let anteprimaTesto = '';
  if (personaSelezionata) {
    anteprimaTesto = generaMessaggioPersonalizzatoSingolo(personaSelezionata, notaGenerale).replace(/<[^>]*>?/gm, '');
  } else {
    anteprimaTesto = generaTestoInizioTurno(turnoModalActiveReparto).replace(/<[^>]*>?/gm, '');
  }

  modal.innerHTML = `
    <div style="background:#081C12; border:1.5px solid #38BDF8; border-radius:16px; width:92%; max-width:560px; padding:22px 24px; box-shadow:0 20px 50px rgba(0,0,0,0.7); color:white; font-family:inherit;">
      
      <!-- Intestazione Modale -->
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; border-bottom:1px solid rgba(255,255,255,0.1); padding-bottom:12px;">
        <h3 style="margin:0; font-size:16px; font-weight:800; color:#38BDF8; display:flex; align-items:center; gap:8px;">
          <span>📢</span>
          <span>Invia Comunicazione Inizio Turno</span>
        </h3>
        <button type="button" onclick="closeInizioTurnoModal()" style="background:none; border:none; color:#94A3B8; font-size:22px; cursor:pointer; font-weight:bold;">&times;</button>
      </div>

      <!-- Banner Informativo Notifica Indipendente -->
      <div style="background:rgba(52,211,153,0.12); border:1px solid rgba(52,211,153,0.3); border-radius:10px; padding:10px 14px; margin-bottom:14px; display:flex; align-items:center; gap:10px;">
        <span style="font-size:20px;">🎯</span>
        <div style="font-size:11.5px; color:#A7F3D0; line-height:1.4;">
          <b>Notifica Dedicata al Singolo Caposquadra:</b> Ciascun operatore riceverà via Telegram <u>esclusivamente il campo di cui si occuperà</u> oggi, senza visualizzare le assegnazioni altrui.
        </div>
      </div>

      <!-- Selezione Destinatari -->
      <div style="margin-bottom:12px;">
        <label style="display:block; font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:5px;">Destinatari del Messaggio:</label>
        <select id="turnoModalRepartoSelect" onchange="onCambiaDestinatariTurno(this.value)" style="width:100%; background:#0D2A1C; border:1.5px solid rgba(56,189,248,0.5); border-radius:8px; padding:8px 12px; color:white; font-size:13px; font-weight:700; outline:none; box-sizing:border-box; cursor:pointer;">
          <option value="campo" ${turnoModalActiveReparto === 'campo' ? 'selected' : ''}>🌾 Solo Campo (Capisquadra ➔ ${_getCentralBotHandleForStaff()})</option>
          <option value="magazzino" ${turnoModalActiveReparto === 'magazzino' ? 'selected' : ''}>📦 Solo Magazzino (Mulettista &amp; Resp. Linea Trasformazione ➔ ${_getCentralBotHandleForStaff()})</option>
          <option value="direzione" ${turnoModalActiveReparto === 'direzione' ? 'selected' : ''}>🏢 Solo Direzione (Titolare &amp; Ragioniere ➔ ${_getCentralBotHandleForStaff()})</option>
          <option value="all" ${turnoModalActiveReparto === 'all' ? 'selected' : ''}>🌐 Tutto il Personale (Campo, Magazzino, Direzione)</option>
        </select>
      </div>

      <!-- Switcher Pillole Collaboratori per Anteprima -->
      ${targetAddetti.length > 0 ? `
        <div style="margin-bottom:10px;">
          <label style="display:block; font-size:11px; font-weight:700; color:#94A3B8; margin-bottom:5px;">
            👁️ Clicca un collaboratore per vedere cosa riceverà sul suo Telegram:
          </label>
          <div style="display:flex; flex-wrap:wrap; gap:6px;">
            ${targetAddetti.map(p => {
              const isSel = (p.id === turnoModalSelectedPersonId);
              const rep = _resolvePersonaleReparto(p);
              const campoTxt = rep === 'campo' ? (p.campoAssegnato || p.assegnazione || 'Campo 1') : _resolvePersonaleRuolo(p);
              const crp = (rep === 'campo') ? getColturaInfoPerCampo(campoTxt) : null;
              const badgeTxt = crp ? `${campoTxt} (${crp.icon} ${crp.nome})` : campoTxt;
              return `
                <button type="button" onclick="onSelezionaPersonaAnteprima('${p.id}')" style="background:${isSel ? 'rgba(56,189,248,0.25)' : 'rgba(255,255,255,0.06)'}; border:1.5px solid ${isSel ? '#38BDF8' : 'rgba(255,255,255,0.12)'}; color:${isSel ? '#38BDF8' : '#CBD5E1'}; font-weight:${isSel ? '800' : '600'}; font-size:11.5px; padding:5px 10px; border-radius:7px; cursor:pointer; display:inline-flex; align-items:center; gap:5px;">
                  <span>👤</span>
                  <span>${_formatShortPersonName(p.nome)}</span>
                  <span style="font-size:10px; background:rgba(0,0,0,0.3); padding:1px 5px; border-radius:4px; color:${isSel ? '#7DD3FC' : '#94A3B8'};">
                    ${badgeTxt}
                  </span>
                </button>
              `;
            }).join('')}
          </div>
        </div>
      ` : ''}

      <!-- Box Anteprima Messaggio Individuale -->
      <div style="margin-bottom:12px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
          <label style="font-size:11.5px; font-weight:700; color:#94A3B8;">
            Anteprima Messaggio Telegram per <b>${personaSelezionata ? personaSelezionata.nome : 'Collaboratore'}</b>:
          </label>
          <span style="font-size:10px; color:#34D399; font-weight:700;">
            ${personaSelezionata && personaSelezionata.telegramChatId ? '🟢 BOT ATTIVO' : '🟡 IN ATTESA /START'}
          </span>
        </div>
        <textarea id="turnoModalTesto" rows="8" style="width:100%; background:#0A1C13; border:1px solid rgba(56,189,248,0.3); border-radius:8px; padding:10px 12px; color:#E2E8F0; font-size:12.5px; font-family:monospace; line-height:1.42; outline:none; box-sizing:border-box; resize:vertical;">${anteprimaTesto}</textarea>
      </div>

      <!-- Istruzioni / Note Aggiuntive Opzionali della Direzione -->
      <div style="margin-bottom:14px;">
        <label style="display:block; font-size:11px; font-weight:700; color:#94A3B8; margin-bottom:4px;">
          📢 Note / Istruzioni Speciali della Direzione (opzionale, aggiunte in calce a ciascun messaggio):
        </label>
        <input type="text" id="turnoModalNotaGenerale" value="${notaGenerale}" oninput="onAggiornaNotaGenerale(this.value)" placeholder="Es: Attenzione alla selezione calibro per bilico delle 13:00" style="width:100%; background:#0D2A1C; border:1px solid rgba(255,255,255,0.15); border-radius:8px; padding:7px 12px; color:white; font-size:12px; outline:none; box-sizing:border-box;">
      </div>

      <!-- Azioni Modale -->
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; border-top:1px solid rgba(255,255,255,0.1); padding-top:14px;">
        <button type="button" onclick="copiaMessaggioTurno()" style="background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.15); color:#CBD5E1; font-weight:700; font-size:12px; padding:8px 14px; border-radius:8px; cursor:pointer; display:inline-flex; align-items:center; gap:6px;">
          <span>📋</span>
          <span>Copia per WhatsApp</span>
        </button>

        <div style="display:flex; gap:8px;">
          <button type="button" onclick="closeInizioTurnoModal()" style="background:none; border:none; color:#94A3B8; font-weight:700; font-size:12px; padding:8px 14px; cursor:pointer;">
            Chiudi
          </button>
          <button type="button" onclick="inviaMessaggioTurnoTelegram()" style="background:linear-gradient(135deg, #0284C7, #38BDF8); border:none; color:white; font-weight:800; font-size:12.5px; padding:8px 18px; border-radius:8px; cursor:pointer; display:inline-flex; align-items:center; gap:6px; box-shadow:0 4px 12px rgba(56,189,248,0.35);">
            <span>🚀 Invia Notifiche Telegram (${targetAddetti.length})</span>
          </button>
        </div>
      </div>

    </div>
  `;
}

function onCambiaDestinatariTurno(nuovoRep) {
  turnoModalActiveReparto = nuovoRep;
  const list = getPersonaleList();
  const targetAddetti = (turnoModalActiveReparto === 'all') 
    ? list 
    : list.filter(p => _resolvePersonaleReparto(p) === turnoModalActiveReparto);
  turnoModalSelectedPersonId = (targetAddetti.length > 0) ? targetAddetti[0].id : null;
  renderInizioTurnoModalContent();
}

function onSelezionaPersonaAnteprima(pId) {
  turnoModalSelectedPersonId = pId;
  renderInizioTurnoModalContent();
}

function onAggiornaNotaGenerale(nuovaNota) {
  const list = getPersonaleList();
  const targetAddetti = (turnoModalActiveReparto === 'all') 
    ? list 
    : list.filter(p => _resolvePersonaleReparto(p) === turnoModalActiveReparto);
  const p = targetAddetti.find(x => x.id === turnoModalSelectedPersonId);
  const area = document.getElementById('turnoModalTesto');
  if (p && area) {
    area.value = generaMessaggioPersonalizzatoSingolo(p, nuovaNota).replace(/<[^>]*>?/gm, '');
  }
}

function closeInizioTurnoModal() {
  const modal = document.getElementById('inizioTurnoModal');
  if (modal) modal.style.display = 'none';
}

function copiaMessaggioTurno() {
  const area = document.getElementById('turnoModalTesto');
  if (!area) return;
  navigator.clipboard.writeText(area.value).then(() => {
    if (typeof showToast === 'function') {
      showToast('📋 Testo notifica copiato negli appunti!');
    } else {
      alert('Testo copiato negli appunti!');
    }
  }).catch(() => {
    area.select();
    document.execCommand('copy');
    if (typeof showToast === 'function') {
      showToast('📋 Testo notifica copiato!');
    }
  });
}

async function inviaMessaggioTurnoTelegram() {
  const list = getPersonaleList();
  const targetAddetti = (turnoModalActiveReparto === 'all') 
    ? list 
    : list.filter(p => _resolvePersonaleReparto(p) === turnoModalActiveReparto);

  const notaInput = document.getElementById('turnoModalNotaGenerale');
  const notaExtra = notaInput ? notaInput.value : '';

  // Costruisci le notifiche individuali mirate: ciascuno riceve SOLO il proprio campo
  const notificheIndividuali = targetAddetti.map(p => ({
    id: p.id,
    nome: p.nome,
    reparto: p.reparto,
    campo: p.campoAssegnato || p.assegnazione,
    telegramChatId: p.telegramChatId,
    telegramUsername: p.telegramUsername,
    messaggio: generaMessaggioPersonalizzatoSingolo(p, notaExtra)
  }));

  try {
    const res = await callPersonaleApi('/api/personale/notifica-turno', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reparto: turnoModalActiveReparto,
        notaGenerale: notaExtra,
        notificheIndividuali: notificheIndividuali,
        timestamp: new Date().toISOString()
      })
    });
    if (res && res.ok) {
      const data = await res.json();
      closeInizioTurnoModal();

      if (data.totaleInviati > 0 && data.totaleFalliti === 0) {
        if (typeof showToast === 'function') {
          showToast(`🚀 Notifiche mirate inviate con successo su Telegram a: ${data.inviati.join(', ')}!`);
        } else {
          alert(`🚀 Notifiche mirate inviate con successo su Telegram a: ${data.inviati.join(', ')}!`);
        }
      } else if (data.totaleInviati > 0 && data.totaleFalliti > 0) {
        const fallitiTxt = data.falliti.map(f => `• ${f.nome}: ${f.motivo}`).join('\n');
        alert(`✅ Notifiche consegnate su Telegram a:\n${data.inviati.join(', ')}\n\n⚠️ Non consegnate a:\n${fallitiTxt}\n\n👉 NOTA: Ciascun collaboratore deve aver avviato il Bot Centrale (${_getCentralBotHandleForStaff()}) con /start per ricevere la notifica.`);
      } else {
        const fallitiTxt = data.falliti && data.falliti.length > 0 
          ? data.falliti.map(f => `• ${f.nome}: ${f.motivo}`).join('\n')
          : 'Nessun addetto ha il Chat ID Telegram collegato.';
        alert(`⚠️ ATTENZIONE: Nessun messaggio recapitato su Telegram!\n\nMotivo:\n${fallitiTxt}\n\n👉 COME RISOLVERE:\nCiascun collaboratore deve aprire il Bot Centrale (${_getCentralBotHandleForStaff()}) e premere AVVIA (/start).`);
      }
      return;
    }
  } catch (err) {
    console.warn('[NOTIFICA TURNO] Errore invio server:', err);
  }

  closeInizioTurnoModal();
  if (typeof showToast === 'function') {
    showToast('⚠️ Errore di connessione durante l\'invio Telegram.');
  }
}

// ========================================================
// 4. CAMBIO RAPIDO ASSEGNAZIONE
// ========================================================

async function onCambiaAssegnazioneRapida(pId, nuovaAssegnazione) {
  const list = getPersonaleList();
  const p = list.find(x => String(x?.id ?? '') === String(pId ?? ''));
  if (!p) return;

  window._tgLastLocalMutationAt = Date.now();
  p.assegnazione = nuovaAssegnazione;
  if (_resolvePersonaleReparto(p) === 'campo') {
    p.campoAssegnato = nuovaAssegnazione;
    p.ruolo = `Caposquadra ${nuovaAssegnazione}`;
  }

  localStorage.setItem('agri_personale', JSON.stringify(list));

  try {
    await callPersonaleApi('/api/personale/assegna', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: pId, assegnazione: nuovaAssegnazione })
    });
    window._tgLastLocalMutationAt = Date.now();
  } catch (err) {
    console.warn('[PERSONALE] Errore sincronizzazione assegnazione:', err);
  }

  renderPersonaleSetupSection();

  if (typeof showToast === 'function') {
    showToast(`✅ ${p.nome} assegnato a "${nuovaAssegnazione}"!`);
  }
}

async function onCambiaRuoloRapido(pId, nuovoRuolo) {
  const list = getPersonaleList();
  const p = list.find(x => String(x?.id ?? '') === String(pId ?? ''));
  if (!p) return;

  window._tgLastLocalMutationAt = Date.now();
  p.reparto = _resolvePersonaleReparto(p);
  p.ruolo = nuovoRuolo;
  p.assegnazione = nuovoRuolo;

  localStorage.setItem('agri_personale', JSON.stringify(list));

  try {
    await callPersonaleApi('/api/personale', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(p)
    });
    window._tgLastLocalMutationAt = Date.now();
  } catch (err) {
    console.warn('[PERSONALE] Errore sincronizzazione ruolo:', err);
  }

  renderPersonaleSetupSection();

  if (typeof showToast === 'function') {
    showToast(`✅ ${p.nome} impostato come "${nuovoRuolo}"!`);
  }
}

// ========================================================
// 5. MODALE AGGIUNGI / MODIFICA ADDETTO & ASSEGNA CAPOSQUADRA
// ========================================================

function openAssegnaCaposquadraModal(fieldName) {
  const fields = _getFarmFieldsListPers();
  const ff = fields.find(x => String(x?.name || '').trim().toLowerCase() === String(fieldName || '').trim().toLowerCase()) || { name: fieldName };
  const racInfo = _getCampoRaccoltoDisplay(ff);
  if (!racInfo.assigned) {
    if (typeof showToast === 'function') {
      showToast('⚠️ Assegna prima un prodotto in raccolta a questo campo.');
    }
    return;
  }

  openPersonaleModal(null, 'campo', ff.name || fieldName);
}

function closeAssegnaCaposquadraModal() {
  const modal = document.getElementById('assegnaCaposquadraModal');
  if (modal) modal.style.display = 'none';
}

async function assegnaCaposquadraAlCampo(pId, fieldName) {
  await onCambiaAssegnazioneRapida(pId, fieldName);
  closeAssegnaCaposquadraModal();
}

function openAssegnaRuoloRepartoModal(repartoKey, roleName) {
  const repNorm = (repartoKey === 'direzione') ? 'direzione' : 'magazzino';
  openPersonaleModal(null, repNorm, roleName);
  return;
  const cfg = getRepartoConfig(repNorm);
  const altriAddetti = getPersonaleList().filter(
    p => _resolvePersonaleReparto(p) === repNorm && _resolvePersonaleRuolo(p) !== roleName
  );

  let modal = document.getElementById('assegnaRuoloRepartoModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'assegnaRuoloRepartoModal';
    modal.style.position = 'fixed';
    modal.style.top = '0';
    modal.style.left = '0';
    modal.style.width = '100vw';
    modal.style.height = '100vh';
    modal.style.background = 'rgba(0,0,0,0.78)';
    modal.style.display = 'flex';
    modal.style.alignItems = 'center';
    modal.style.justifyContent = 'center';
    modal.style.zIndex = '99999';
    modal.style.backdropFilter = 'blur(4px)';
    document.body.appendChild(modal);
  }

  const roleSafeHtml = _escPersHtml(roleName);
  const roleSafeJs = _escPersJs(roleName);
  const repSafeJs = _escPersJs(repNorm);
  const accentBtn = repNorm === 'direzione'
    ? 'linear-gradient(135deg, #D97706, #F59E0B)'
    : 'linear-gradient(135deg, #0284C7, #38BDF8)';

  modal.innerHTML = `
    <div style="background:#081C12; border:1.5px solid ${cfg.color}; border-radius:16px; width:92%; max-width:520px; padding:22px 24px; box-shadow:0 20px 50px rgba(0,0,0,0.7); color:white; font-family:inherit;">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; margin-bottom:14px; border-bottom:1px solid rgba(255,255,255,0.1); padding-bottom:12px;">
        <div>
          <h3 style="margin:0; font-size:16px; font-weight:850; color:${cfg.color}; display:flex; align-items:center; gap:8px;">
            <span>${cfg.icon}</span>
            <span>Aggiungi / Assegna — ${roleSafeHtml}</span>
          </h3>
          <div style="font-size:12px; color:#94A3B8; margin-top:4px;">
            Aggiungi un nuovo addetto o sposta un collaboratore già presente in ${_escPersHtml(cfg.title)}.
          </div>
        </div>
        <button type="button" onclick="closeAssegnaRuoloRepartoModal()" style="background:none; border:none; color:#94A3B8; font-size:22px; cursor:pointer; font-weight:bold;">&times;</button>
      </div>

      <div style="font-size:11px; font-weight:800; color:#94A3B8; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:8px;">
        Sposta addetto di ${_escPersHtml(cfg.title)} su "${roleSafeHtml}"
      </div>

      <div style="display:flex; flex-direction:column; gap:8px; max-height:240px; overflow-y:auto; margin-bottom:16px;">
        ${altriAddetti.map(p => {
          const curRuolo = _resolvePersonaleRuolo(p);
          return `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.1); border-radius:10px; padding:10px 12px;">
              <div style="min-width:0;">
                <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                  <span>👤</span>
                  <span style="font-size:13.5px; font-weight:800; color:#FFFFFF;">${_escPersHtml(_formatShortPersonName(p.nome))}</span>
                </div>
                <div style="font-size:11.5px; color:#94A3B8; margin-top:2px;">
                  Ruolo attuale: <strong style="color:#CBD5E1;">${_escPersHtml(curRuolo)}</strong>
                </div>
              </div>
              <button type="button" onclick="assegnaAddettoRuoloReparto('${_escPersJs(p.id)}', '${roleSafeJs}')"
                style="background:${accentBtn}; border:none; color:#FFFFFF; font-size:11.5px; font-weight:800; padding:6px 12px; border-radius:7px; cursor:pointer;">
                ✓ Assegna qui
              </button>
            </div>
          `;
        }).join('')}
      </div>

      <div style="border-top:1px solid rgba(255,255,255,0.1); padding-top:14px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
        <button type="button" onclick="closeAssegnaRuoloRepartoModal(); openPersonaleModal(null, '${repSafeJs}', '${roleSafeJs}');"
          style="background:linear-gradient(135deg, #059669, #10B981); border:none; color:#FFFFFF; font-weight:800; font-size:12px; padding:8px 14px; border-radius:8px; cursor:pointer; display:inline-flex; align-items:center; gap:6px;">
          <span>➕</span>
          <span>Crea e Aggiungi Nuovo ${roleSafeHtml}</span>
        </button>

        <button type="button" onclick="closeAssegnaRuoloRepartoModal()"
          style="background:rgba(255,255,255,0.08); border:none; color:#CBD5E1; font-weight:700; font-size:12px; padding:8px 16px; border-radius:8px; cursor:pointer;">
          Chiudi
        </button>
      </div>
    </div>
  `;

  modal.style.display = 'flex';
}

function closeAssegnaRuoloRepartoModal() {
  const modal = document.getElementById('assegnaRuoloRepartoModal');
  if (modal) modal.style.display = 'none';
}

async function assegnaAddettoRuoloReparto(pId, roleName) {
  await onCambiaRuoloRapido(pId, roleName);
  closeAssegnaRuoloRepartoModal();
}

function openAssegnaRuoloMagazzinoModal(roleName) {
  openAssegnaRuoloRepartoModal('magazzino', roleName);
}

function closeAssegnaRuoloMagazzinoModal() {
  closeAssegnaRuoloRepartoModal();
}

async function assegnaAddettoRuoloMagazzino(pId, roleName) {
  await assegnaAddettoRuoloReparto(pId, roleName);
}

function _getImportedContactsForPersonale() {
  let rawList = [];
  if (window.telegramBots && Array.isArray(window.telegramBots.extraContacts)) {
    rawList = window.telegramBots.extraContacts;
  } else {
    try {
      const saved = localStorage.getItem('agri_telegram_bots');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && Array.isArray(parsed.extraContacts)) rawList = parsed.extraContacts;
      }
    } catch (e) {}
  }

  const seen = new Set();
  const out = [];
  rawList.forEach(c => {
    if (!c || typeof c !== 'object') return;
    const nome = String(c.nome || '').trim();
    const username = String(c.username || c.telegramUsername || '').replace(/^@+/, '').trim();
    const telefono = String(c.telefono || c.phone || '').trim();
    if (!nome && !username && !telefono) return;
    const key = `${nome.toLowerCase()}|${telefono}|${username.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ nome: nome || (username ? '@' + username : telefono), username, telefono });
  });

  out.sort((a, b) => a.nome.localeCompare(b.nome, 'it'));
  return out;
}

function onSelectImportedContactForPersonaleModal(idxStr) {
  const idx = parseInt(idxStr, 10);
  const contacts = window._persModalImportedContacts || [];
  if (isNaN(idx) || idx < 0 || idx >= contacts.length) return;
  const c = contacts[idx];
  const nomeEl = document.getElementById('pModalNome');
  const tgEl = document.getElementById('pModalTelegram');
  const telEl = document.getElementById('pModalTelefono');
  if (nomeEl) nomeEl.value = c.nome || '';
  if (tgEl) tgEl.value = c.username || '';
  if (telEl && c.telefono) telEl.value = c.telefono;
}

function openPersonaleModal(pId = null, repartoPreimpostato = null, assegnazionePreimpostata = null) {
  let modal = document.getElementById('personaleModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'personaleModal';
    modal.style.position = 'fixed';
    modal.style.top = '0';
    modal.style.left = '0';
    modal.style.width = '100vw';
    modal.style.height = '100vh';
    modal.style.background = 'rgba(0,0,0,0.78)';
    modal.style.display = 'flex';
    modal.style.alignItems = 'center';
    modal.style.justifyContent = 'center';
    modal.style.zIndex = '99999';
    modal.style.backdropFilter = 'blur(4px)';
    document.body.appendChild(modal);
  }

  const list = getPersonaleList();
  const p = pId ? list.find(x => String(x?.id ?? '') === String(pId ?? '')) : null;
  const isEdit = !!p;
  const rawRep = p ? _resolvePersonaleReparto(p) : (repartoPreimpostato || activeRepartoView || 'campo');
  const currentRep = (rawRep === 'ordini' || rawRep === 'commerciale' || rawRep === 'spedizioni')
    ? 'magazzino'
    : ((rawRep === 'titolare' || rawRep === 'supervisore') ? 'direzione' : rawRep);
  const currentRuolo = isEdit ? _resolvePersonaleRuolo(p) : '';
  const importedContacts = !isEdit ? _getImportedContactsForPersonale() : [];
  window._persModalImportedContacts = importedContacts;

  const defaultField = (_getFarmFieldsListPers()[0]?.name) || 'Campo 1';
  const defaultRole = (REPARTO_RUOLI_OPTIONS[currentRep] || [])[0] || '';
  const resolvedAssegnazione = isEdit
    ? (currentRep === 'campo' ? (p.assegnazione || p.campoAssegnato || defaultField) : (currentRuolo || p.assegnazione || defaultRole))
    : (assegnazionePreimpostata || (currentRep === 'campo' ? defaultField : defaultRole));

  modal.innerHTML = `
    <div style="background:#081C12; border:1.5px solid #34D399; border-radius:16px; width:92%; max-width:520px; height:310px; display:flex; flex-direction:column; justify-content:space-between; padding:22px 24px; box-shadow:0 20px 50px rgba(0,0,0,0.7); color:white; font-family:inherit; box-sizing:border-box;">
      
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; border-bottom:1px solid rgba(255,255,255,0.1); padding-bottom:12px;">
        <h3 style="margin:0; font-size:16px; font-weight:800; color:#34D399; display:flex; align-items:center; gap:8px;">
          <span>${isEdit ? '👥' : (currentRep === 'campo' && assegnazionePreimpostata) ? '🌾' : assegnazionePreimpostata === 'Mulettista' ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#34D399" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="display:block;"><path d="M5 17H3v-5l2-4h5v9"/><path d="M10 17h4v-7h-4"/><path d="M14 5v12"/><path d="M14 15h7"/><path d="M14 17h7"/><rect x="16" y="10" width="5" height="5" rx="0.6" fill="rgba(52,211,153,0.22)"/><circle cx="6.5" cy="17.5" r="2" fill="#081C12"/><circle cx="12.5" cy="17.5" r="1.7" fill="#081C12"/></svg>' : assegnazionePreimpostata === 'Responsabile Linea Trasformazione' ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round" style="display:block;"><circle cx="9.2" cy="10.2" r="2.7" fill="#EF4444" stroke="#FCA5A5" stroke-width="1"/><circle cx="14.8" cy="10.2" r="2.7" fill="#EF4444" stroke="#FCA5A5" stroke-width="1"/><circle cx="12" cy="8.5" r="2.6" fill="#F87171" stroke="#FECACA" stroke-width="1"/><path d="M11.4 5.8c.4-.9 1.3-1.3 2-.9" stroke="#34D399" stroke-width="1.5"/><path d="M3.5 11.5h17l-1.6 7.2a1.8 1.8 0 0 1-1.76 1.3H6.86a1.8 1.8 0 0 1-1.76-1.3L3.5 11.5z" fill="rgba(16,185,129,0.22)" stroke="#34D399" stroke-width="1.8"/><rect x="8.5" y="14.2" width="7" height="3.2" rx="0.8" fill="#F8FAFC" opacity="0.9"/><line x1="10" y1="15.8" x2="14" y2="15.8" stroke="#065F46" stroke-width="1.2"/></svg>' : assegnazionePreimpostata === 'Titolare' ? '👔' : assegnazionePreimpostata === 'Ragioniere' ? '🧾' : '👥'}</span>
          <span>${isEdit ? 'Modifica Scheda Collaboratore' : (currentRep === 'campo' && assegnazionePreimpostata) ? ('Aggiungi Caposquadra — ' + assegnazionePreimpostata) : assegnazionePreimpostata === 'Mulettista' ? 'Nuovo Mulettista' : assegnazionePreimpostata === 'Responsabile Linea Trasformazione' ? 'Nuovo Responsabile Linea Trasformazione' : assegnazionePreimpostata === 'Titolare' ? 'Nuovo Titolare' : assegnazionePreimpostata === 'Ragioniere' ? 'Nuovo Ragioniere' : 'Nuovo Collaboratore Operativo'}</span>
        </h3>
        <button type="button" onclick="closePersonaleModal()" style="background:none; border:none; color:#94A3B8; font-size:22px; cursor:pointer; font-weight:bold;">&times;</button>
      </div>

      <input type="hidden" id="pModalId" value="${isEdit ? p.id : ''}">
      <input type="hidden" id="pModalReparto" value="${currentRep}">
      <input type="hidden" id="pModalAssegnazione" value="${_escPersHtml(resolvedAssegnazione)}">
      <input type="hidden" id="pModalTelegram" value="${isEdit ? (p.telegramUsername || '').replace('@','') : ''}">
      <input type="hidden" id="pModalChatId" value="${isEdit ? (p.telegramChatId || '') : ''}">
      <input type="hidden" id="pModalTelefono" value="${isEdit ? (p.telefono || '') : ''}">
      <input type="hidden" id="pModalNote" value="${isEdit ? (p.note || '') : ''}">
      <input type="hidden" id="pModalInvitoInviato" value="${isEdit && p.invitoInviato ? '1' : ''}">

      <div style="display:flex; flex-direction:column; gap:14px;">
        <div style="position:relative;">
          <label style="display:block; font-size:11.5px; font-weight:700; color:#34D399; margin-bottom:6px;">
            📇 ${importedContacts.length > 0 ? 'Cerca Contatto' : 'Nome Contatto'} *
          </label>
          <input type="text" id="pModalNome" value="${isEdit ? _escPersHtml(p.nome || '') : ''}" autocomplete="off"
                 placeholder="Scrivi il nome del contatto..."
                 oninput="onFilterPersonaleContactSearch(this.value)"
                 onfocus="onFilterPersonaleContactSearch(this.value)"
                 style="width:100%; background:#0D2A1C; border:1.5px solid rgba(52,211,153,0.55); border-radius:8px; padding:10px 12px; color:white; font-size:13.5px; font-weight:600; outline:none; box-sizing:border-box;">
          <div id="pModalContactSuggestions" style="display:none; position:absolute; top:calc(100% + 4px); left:0; right:0; z-index:30; max-height:220px; overflow-y:auto; background:#06160E; border:1px solid rgba(52,211,153,0.45); border-radius:8px; box-shadow:0 12px 28px rgba(0,0,0,0.75);"></div>
        </div>

        <!-- Invito & Stato Accettazione -->
        <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; background:rgba(13,42,28,0.65); border:1px solid rgba(52,211,153,0.22); border-radius:10px; padding:10px 12px;">
          <div style="display:flex; flex-direction:column; gap:3px;">
            <span style="font-size:10.5px; font-weight:700; color:#94A3B8; text-transform:uppercase; letter-spacing:0.4px;">Stato Accettazione Invito</span>
            <span id="pModalInviteStatusBadge" style="font-size:12px; font-weight:700; color:${isEdit && p.telegramChatId ? '#34D399' : (isEdit && p.invitoInviato ? '#FBBF24' : '#94A3B8')};">
              ${isEdit && p.telegramChatId ? '🟢 Invito accettato (Attivo)' : (isEdit && p.invitoInviato ? '🟡 Invito inviato — In attesa di accettazione' : '⚪ Invito non ancora inviato')}
            </span>
          </div>
          <button type="button" id="pModalSendInviteBtn" onclick="inviaInvitoDaPersonaleModal()" style="background:rgba(16,185,129,0.18); border:1px solid rgba(52,211,153,0.55); color:#34D399; font-weight:800; font-size:12px; padding:7px 13px; border-radius:8px; cursor:pointer; display:inline-flex; align-items:center; gap:6px;">
            <span>📲</span>
            <span>Invia Invito</span>
          </button>
        </div>
      </div>

      <!-- Azioni Modale -->
      <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:20px; border-top:1px solid rgba(255,255,255,0.1); padding-top:14px;">
        <button type="button" onclick="closePersonaleModal()" style="background:rgba(255,255,255,0.08); border:none; color:#CBD5E1; font-weight:700; font-size:12px; padding:8px 16px; border-radius:8px; cursor:pointer;">
          Annulla
        </button>
        <button type="button" onclick="salvaPersonaleModal()" style="background:linear-gradient(135deg, #059669, #10B981); border:none; color:white; font-weight:800; font-size:12.5px; padding:8px 20px; border-radius:8px; cursor:pointer; box-shadow:0 4px 12px rgba(16,185,129,0.35);">
          💾 ${isEdit ? 'Salva Modifiche' : 'Salva Collaboratore'}
        </button>
      </div>

    </div>
  `;

  modal.style.display = 'flex';
  setTimeout(() => {
    const inp = document.getElementById('pModalNome');
    if (inp) inp.focus();
  }, 50);
}

function onFilterPersonaleContactSearch(query) {
  const box = document.getElementById('pModalContactSuggestions');
  const contacts = Array.isArray(window._persModalImportedContacts) ? window._persModalImportedContacts : [];
  if (!box) return;
  if (contacts.length === 0) {
    box.style.display = 'none';
    return;
  }

  const q = String(query || '').trim().toLowerCase();
  if (!q) {
    box.style.display = 'none';
    box.innerHTML = '';
    return;
  }
  const matches = [];
  for (let i = 0; i < contacts.length; i++) {
    const c = contacts[i];
    const nome = String(c.nome || '').toLowerCase();
    const tel = String(c.telefono || '').toLowerCase();
    if (nome.includes(q) || tel.includes(q)) {
      matches.push({ idx: i, c });
      if (matches.length >= 10) break;
    }
  }

  if (matches.length === 0) {
    box.innerHTML = `<div style="padding:10px 12px; font-size:12px; color:#94A3B8;">Nessun contatto trovato per "${_escPersHtml(query)}".</div>`;
    box.style.display = 'block';
    return;
  }

  box.innerHTML = matches.map(({ idx, c }) => {
    const extra = c.telefono ? `<span style="color:#94A3B8; font-size:11.5px; margin-left:6px;">${_escPersHtml(c.telefono)}</span>` : '';
    return `
      <div onclick="onSelectPersonaleContactSuggestion(${idx})"
           onmouseover="this.style.background='rgba(52,211,153,0.14)'"
           onmouseout="this.style.background='transparent'"
           style="padding:9px 12px; cursor:pointer; border-bottom:1px solid rgba(255,255,255,0.06); display:flex; align-items:center; justify-content:space-between; font-size:13px; color:#F8FAFC; font-weight:600;">
        <span>${_escPersHtml(c.nome)}</span>
        ${extra}
      </div>
    `;
  }).join('');
  box.style.display = 'block';
}

function onSelectPersonaleContactSuggestion(idx) {
  const contacts = Array.isArray(window._persModalImportedContacts) ? window._persModalImportedContacts : [];
  const c = contacts[idx];
  if (!c) return;
  const nomeEl = document.getElementById('pModalNome');
  const tgEl = document.getElementById('pModalTelegram');
  const telEl = document.getElementById('pModalTelefono');
  const box = document.getElementById('pModalContactSuggestions');
  if (nomeEl && c.nome) nomeEl.value = c.nome;
  if (tgEl) tgEl.value = (c.username || '').replace('@', '');
  if (telEl) telEl.value = c.telefono || '';
  if (box) box.style.display = 'none';
}

async function inviaInvitoDaPersonaleModal() {
  const nome = (document.getElementById('pModalNome')?.value || '').trim();
  const reparto = document.getElementById('pModalReparto')?.value || 'campo';
  const assegnazione = (document.getElementById('pModalAssegnazione')?.value || '').trim();
  const telefono = (document.getElementById('pModalTelefono')?.value || '').trim();
  const telegramUsername = (document.getElementById('pModalTelegram')?.value || '').trim().replace('@', '');

  if (!nome) {
    alert('Seleziona o scrivi prima il nome del contatto.');
    return;
  }

  const ruolo = reparto === 'campo' ? `Caposquadra ${assegnazione}` : assegnazione;
  const pObj = {
    id: document.getElementById('pModalId')?.value || `pers_${Date.now()}`,
    nome,
    reparto,
    ruolo,
    assegnazione,
    telefono,
    telegramUsername
  };

  if (typeof window.invitaOperatoreWhatsApp === 'function') {
    await window.invitaOperatoreWhatsApp(pObj);
    const invEl = document.getElementById('pModalInvitoInviato');
    const badge = document.getElementById('pModalInviteStatusBadge');
    if (invEl) invEl.value = '1';
    if (badge) {
      badge.style.color = '#FBBF24';
      badge.textContent = '🟡 Invito inviato — In attesa di accettazione';
    }
  } else {
    alert('Apri Configurazione Canali Telegram per inviare l\'invito WhatsApp.');
  }
}
window.inviaInvitoDaPersonaleModal = inviaInvitoDaPersonaleModal;

function onPersonaleRepartoChange(newReparto) {
  const hint = document.getElementById('pModalBotHint');
  const wrap = document.getElementById('pModalAssegnazioneWrap');
  if (hint) {
    const ch = _getCentralBotHandleForStaff();
    if (newReparto === 'campo') {
      hint.textContent = `🌾 Sul Bot Centrale (${ch}) sarà autorizzato come Caposquadra per il campo assegnato.`;
    } else if (newReparto === 'magazzino') {
      hint.textContent = `📦 Sul Bot Centrale (${ch}) sarà autorizzato per le attività Magazzino (Mulettista / Linea Trasformazione).`;
    } else {
      hint.textContent = `💼 Sul Bot Centrale (${ch}) avrà accesso Direzione (Titolare / Ragioniere).`;
    }
  }

  if (wrap) {
    if (newReparto === 'campo') {
      wrap.innerHTML = `
        <label style="display:block; font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:5px;">Campo Assegnato (Caposquadra) *</label>
        <select id="pModalAssegnazione" style="width:100%; background:#0D2A1C; border:1.5px solid rgba(52,211,153,0.5); border-radius:8px; padding:8px 12px; color:white; font-size:13px; font-weight:700; outline:none; box-sizing:border-box; cursor:pointer;">
          ${_getFarmFieldsListPers().map(ff => `<option value="${ff.name}">${ff.name} (${ff.type || 'Campo'})</option>`).join('') || `
            <option value="Campo 1">Campo 1 (Fragole)</option>
            <option value="Campo 2">Campo 2 (Pomodoro)</option>
            <option value="Campo 3">Campo 3</option>
            <option value="Campo 4">Campo 4</option>
            <option value="Campo 5">Campo 5</option>
          `}
        </select>
      `;
    } else {
      const labelTxt = newReparto === 'magazzino' ? 'Ruolo in Magazzino *' : 'Ruolo in Direzione *';
      const opts = REPARTO_RUOLI_OPTIONS[newReparto] || [];
      wrap.innerHTML = `
        <label style="display:block; font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:5px;">${labelTxt}</label>
        <select id="pModalAssegnazione" style="width:100%; background:#0D2A1C; border:1.5px solid rgba(52,211,153,0.5); border-radius:8px; padding:8px 12px; color:white; font-size:13px; font-weight:700; outline:none; box-sizing:border-box; cursor:pointer;">
          ${opts.map(opt => `<option value="${opt}">${opt}</option>`).join('')}
        </select>
      `;
    }
  }
}

function closePersonaleModal() {
  const modal = document.getElementById('personaleModal');
  if (modal) modal.style.display = 'none';
}

async function salvaPersonaleModal() {
  const pId = document.getElementById('pModalId')?.value;
  const reparto = document.getElementById('pModalReparto')?.value || 'campo';
  const nome = (document.getElementById('pModalNome')?.value || '').trim();
  const tgUserRaw = (document.getElementById('pModalTelegram')?.value || '').trim();
  const tgChatIdRaw = (document.getElementById('pModalChatId')?.value || '').trim();
  const assegnazione = (document.getElementById('pModalAssegnazione')?.value || '').trim();
  const telefono = (document.getElementById('pModalTelefono')?.value || '').trim();
  const note = (document.getElementById('pModalNote')?.value || '').trim();

  if (!nome) {
    alert('Inserisci il nome e cognome del collaboratore.');
    return;
  }

  if (!assegnazione) {
    alert('Specifica il ruolo o campo assegnato.');
    return;
  }

  const list = getPersonaleList();
  let targetP = pId ? list.find(x => String(x?.id ?? '') === String(pId ?? '')) : null;

  // Ruolo / Mansione automatica basata sul reparto
  const ruolo = reparto === 'campo'
    ? `Caposquadra ${assegnazione}`
    : assegnazione;

  const telegramUsername = tgUserRaw.replace('@', '');

  if (!targetP) {
    // Controllo anti-duplicato: stesso nome + stesso reparto + stessa assegnazione/ruolo
    const dupExisting = list.find(x =>
      x &&
      String(x.nome || '').trim().toLowerCase() === nome.toLowerCase() &&
      _resolvePersonaleReparto(x) === reparto &&
      String(x.assegnazione || x.campoAssegnato || x.ruolo || '').trim().toLowerCase() === assegnazione.toLowerCase()
    );
    if (dupExisting) {
      if (typeof showToast === 'function') {
        showToast(`⚠️ ${nome} è già assegnato a questo ruolo.`);
      }
      closePersonaleModal();
      return;
    }
    targetP = {
      id: `pers_${Date.now()}`,
      reparto: reparto,
      nome: nome,
      ruolo: ruolo,
      telegramUsername: telegramUsername,
      telegramChatId: tgChatIdRaw,
      assegnazione: assegnazione,
      campoAssegnato: reparto === 'campo' ? assegnazione : '',
      telefono: telefono,
      attivo: true,
      note: note
    };
    list.push(targetP);
  } else {
    targetP.reparto = reparto;
    targetP.nome = nome;
    targetP.ruolo = ruolo;
    targetP.telegramUsername = telegramUsername;
    if (tgChatIdRaw) targetP.telegramChatId = tgChatIdRaw;
    targetP.assegnazione = assegnazione;
    targetP.campoAssegnato = reparto === 'campo' ? assegnazione : '';
    targetP.telefono = telefono;
    targetP.note = note;
  }

  window._tgLastLocalMutationAt = Date.now();
  window.personale = list;
  localStorage.setItem('agri_personale', JSON.stringify(list));

  try {
    await callPersonaleApi('/api/personale', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(targetP)
    });
    window._tgLastLocalMutationAt = Date.now();
  } catch (err) {
    console.warn('[PERSONALE] Errore salvataggio server:', err);
  }

  closePersonaleModal();
  renderPersonaleSetupSection();

  if (typeof showToast === 'function') {
    showToast(`✅ Collaboratore ${nome} (${ruolo}) salvato con successo!`);
  }
}

function closeConfermaEliminaPersonaleModal() {
  const modal = document.getElementById('confermaEliminaPersonaleModal');
  if (modal) modal.style.display = 'none';
}

function eliminaPersonaleConfirm(pId) {
  const list = getPersonaleList();
  const p = list.find(x => String(x?.id ?? '') === String(pId ?? ''));
  if (!p) return;

  let modal = document.getElementById('confermaEliminaPersonaleModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'confermaEliminaPersonaleModal';
    modal.style.position = 'fixed';
    modal.style.top = '0';
    modal.style.left = '0';
    modal.style.width = '100vw';
    modal.style.height = '100vh';
    modal.style.background = 'rgba(0,0,0,0.78)';
    modal.style.display = 'flex';
    modal.style.alignItems = 'center';
    modal.style.justifyContent = 'center';
    modal.style.zIndex = '99999';
    modal.style.backdropFilter = 'blur(4px)';
    document.body.appendChild(modal);
  }

  const pIdJs = _escPersJs(p.id);
  const nomeHtml = _escPersHtml(p.nome || 'Collaboratore');
  const ruoloHtml = _escPersHtml(_resolvePersonaleReparto(p) === 'campo' ? formatMansioneEstesa(p) : _resolvePersonaleRuolo(p));

  modal.innerHTML = `
    <div style="background:#081C12; border:1.5px solid rgba(239,68,68,0.6); border-radius:16px; width:92%; max-width:440px; padding:22px 24px; box-shadow:0 20px 50px rgba(0,0,0,0.75); color:white; font-family:inherit;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; border-bottom:1px solid rgba(255,255,255,0.1); padding-bottom:10px;">
        <h3 style="margin:0; font-size:16px; font-weight:850; color:#FCA5A5; display:flex; align-items:center; gap:8px;">
          <span>🗑️</span>
          <span>Rimuovi Collaboratore</span>
        </h3>
        <button type="button" onclick="closeConfermaEliminaPersonaleModal()" style="background:none; border:none; color:#94A3B8; font-size:22px; cursor:pointer; font-weight:bold;">&times;</button>
      </div>
      <div style="font-size:13.5px; color:#E2E8F0; line-height:1.5; margin-bottom:18px;">
        Vuoi rimuovere il collaboratore <strong>${nomeHtml}</strong>
        <span style="color:#94A3B8;">(${ruoloHtml})</span>?
      </div>
      <div style="display:flex; justify-content:flex-end; gap:10px; border-top:1px solid rgba(255,255,255,0.1); padding-top:14px;">
        <button type="button" onclick="closeConfermaEliminaPersonaleModal()"
          style="background:rgba(255,255,255,0.08); border:none; color:#CBD5E1; font-weight:700; font-size:12.5px; padding:8px 16px; border-radius:8px; cursor:pointer;">
          Annulla
        </button>
        <button type="button" onclick="eseguiEliminaPersonale('${pIdJs}')"
          style="background:linear-gradient(135deg, #DC2626, #EF4444); border:none; color:#FFFFFF; font-weight:800; font-size:12.5px; padding:8px 18px; border-radius:8px; cursor:pointer; box-shadow:0 4px 12px rgba(239,68,68,0.35);">
          🗑️ Elimina definitivamente
        </button>
      </div>
    </div>
  `;

  modal.style.display = 'flex';
}

async function eseguiEliminaPersonale(pId) {
  closeConfermaEliminaPersonaleModal();

  const list = getPersonaleList();
  const p = list.find(x => String(x?.id ?? '') === String(pId ?? ''));
  if (!p) return;

  window._tgLastLocalMutationAt = Date.now();
  const nextList = list.filter(x => String(x?.id ?? '') !== String(pId ?? ''));
  window.personale = nextList;
  localStorage.setItem('agri_personale', JSON.stringify(nextList));

  updatePersonaleBadge();
  renderPersonaleSetupSection();
  if (typeof renderFieldSimulatorSection === 'function') {
    renderFieldSimulatorSection();
  }

  try {
    const res = await callPersonaleApi('/api/personale/elimina', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: p.id,
        nome: p.nome || '',
        telegramUsername: p.telegramUsername || ''
      })
    });
    if (res && res.ok) {
      const data = await res.json();
      if (data && Array.isArray(data.personale)) {
        window._tgLastLocalMutationAt = Date.now();
        window.personale = data.personale;
        localStorage.setItem('agri_personale', JSON.stringify(data.personale));
        updatePersonaleBadge();
        renderPersonaleSetupSection();
        if (typeof renderFieldSimulatorSection === 'function') {
          renderFieldSimulatorSection();
        }
      }
    }
  } catch (err) {
    console.warn('[PERSONALE] Errore cancellazione server:', err);
  }

  if (typeof showToast === 'function') {
    showToast(`🗑️ Collaboratore ${p.nome} rimosso.`);
  }
}

// ========================================================
// ESPORTAZIONE GLOBALE
// ========================================================

window.getPersonaleList = getPersonaleList;
window.renderPersonaleSetupSection = renderPersonaleSetupSection;
window.apriDettaglioReparto = apriDettaglioReparto;
window.chiudiDettaglioReparto = chiudiDettaglioReparto;
window.resetPersonaleRepartoView = resetPersonaleRepartoView;
window.onCambiaAssegnazioneRapida = onCambiaAssegnazioneRapida;
window.onCambiaRuoloRapido = onCambiaRuoloRapido;
window._resolvePersonaleReparto = _resolvePersonaleReparto;
window._resolvePersonaleRuolo = _resolvePersonaleRuolo;
window.openPersonaleModal = openPersonaleModal;
window.onSelectImportedContactForPersonaleModal = onSelectImportedContactForPersonaleModal;
window.openAssegnaCaposquadraModal = openAssegnaCaposquadraModal;
window.closeAssegnaCaposquadraModal = closeAssegnaCaposquadraModal;
window.assegnaCaposquadraAlCampo = assegnaCaposquadraAlCampo;
window.openAssegnaRuoloRepartoModal = openAssegnaRuoloRepartoModal;
window.closeAssegnaRuoloRepartoModal = closeAssegnaRuoloRepartoModal;
window.assegnaAddettoRuoloReparto = assegnaAddettoRuoloReparto;
window.openAssegnaRuoloMagazzinoModal = openAssegnaRuoloMagazzinoModal;
window.closeAssegnaRuoloMagazzinoModal = closeAssegnaRuoloMagazzinoModal;
window.assegnaAddettoRuoloMagazzino = assegnaAddettoRuoloMagazzino;
window.closePersonaleModal = closePersonaleModal;
window.onPersonaleRepartoChange = onPersonaleRepartoChange;
window.salvaPersonaleModal = salvaPersonaleModal;
window.eliminaPersonaleConfirm = eliminaPersonaleConfirm;
window.eseguiEliminaPersonale = eseguiEliminaPersonale;
window.closeConfermaEliminaPersonaleModal = closeConfermaEliminaPersonaleModal;
window.openInizioTurnoModal = openInizioTurnoModal;
window.closeInizioTurnoModal = closeInizioTurnoModal;
window.onCambiaDestinatariTurno = onCambiaDestinatariTurno;
window.copiaMessaggioTurno = copiaMessaggioTurno;
window.inviaMessaggioTurnoTelegram = inviaMessaggioTurnoTelegram;
window.syncPersonaleWithServer = syncPersonaleWithServer;
window.onSelezionaPersonaAnteprima = onSelezionaPersonaAnteprima;
window.onAggiornaNotaGenerale = onAggiornaNotaGenerale;
window.generaMessaggioPersonalizzatoSingolo = generaMessaggioPersonalizzatoSingolo;
window.formatMansioneEstesa = formatMansioneEstesa;
window.getColturaInfoPerCampo = getColturaInfoPerCampo;
window.invitaPersonaleSuWhatsApp = async function(personId) {
  const list = getPersonaleList();
  const p = list.find(x => String(x.id) === String(personId));
  if (!p) return;
  if (typeof window.invitaOperatoreWhatsApp === 'function') {
    await window.invitaOperatoreWhatsApp(p);
  } else {
    alert('Apri Configurazione Canali Telegram per inviare l\'invito WhatsApp.');
  }
};

// Sincronizzazione automatica iniziale
syncPersonaleWithServer();
