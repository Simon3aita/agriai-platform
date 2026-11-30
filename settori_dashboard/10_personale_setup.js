/**
 * AgriAi — Dashboard Titolare
 * Modulo: 10_personale_setup.js
 * Settore: 👥 Personale & Ruoli Operativi (Setup Azienda)
 * Descrizione: Gestione essenziale dei 3 Reparti Operativi dell'Azienda:
 *              1. 🌾 Personale di Campo (Capisquadra)
 *              2. 📦 Personale Magazzino (Controllo & Pesa Raccolto)
 *              3. 💼 Personale Ordini e Spedizioni (Confezionamento & Bancali)
 *              - Vista principale: solo le 3 Card con i nomi delle persone assegnate
 *              - Vista dettaglio: apertura card con nomi, mansione, username Telegram e bot
 *              - Comunicazione Inizio Turno: notifica e invio canali Telegram operativi
 */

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
    ruolo: "Addetto Controllo & Pesa Raccolto",
    telegramUsername: "esposito_magazzino",
    telegramChatId: "",
    assegnazione: "Bilancia Pesa Ricevimento",
    telefono: "+39 338 9988776",
    attivo: true,
    note: "Controllo qualità e verifica pesata colli in arrivo dal campo"
  },
  {
    id: "pers_4",
    reparto: "magazzino",
    nome: "Luca Bianchi",
    ruolo: "Gestione Celle Frigorifere",
    telegramUsername: "luca_celle",
    telegramChatId: "",
    assegnazione: "Celle Frigo 1 & 2",
    telefono: "+39 333 4455667",
    attivo: true,
    note: "Stoccaggio refrigerato e controllo temperatura catena del freddo"
  },
  {
    id: "pers_5",
    reparto: "ordini",
    nome: "Marco Romano",
    ruolo: "Responsabile Confezionamento",
    telegramUsername: "romano_pack",
    telegramChatId: "",
    assegnazione: "Linea Confezionamento Vaschette",
    telefono: "+39 349 1122334",
    attivo: true,
    note: "Calibratura e confezionamento per ordini clienti GDO"
  },
  {
    id: "pers_6",
    reparto: "ordini",
    nome: "Davide Moretti",
    ruolo: "Preparazione Spedizioni & Pedane",
    telegramUsername: "davide_spedizioni",
    telegramChatId: "",
    assegnazione: "Banco Pallettizzazione B2B",
    telefono: "+39 320 5566778",
    attivo: true,
    note: "Preparazione bancali, reggiatura ed etichettatura per trasporto su bilico"
  }
];

// Stato navigazione: null = mostra le 3 card principali; 'campo' | 'magazzino' | 'ordini' = dettaglio reparto
let activeRepartoView = null;

// Helper URL e chiamate API con fallback automatico (Local Server & Render Cloud)
async function callPersonaleApi(endpoint, options = {}) {
  const isFile = (typeof window !== 'undefined' && window.location && window.location.protocol === 'file:');
  const localBase = 'http://127.0.0.1:8090';
  const renderBase = 'https://agriai-platform.onrender.com';

  const targets = isFile 
    ? [localBase + endpoint, renderBase + endpoint]
    : [endpoint, renderBase + endpoint];

  let lastErr = null;
  for (let url of targets) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 7000);
      const res = await fetch(url, { ...options, signal: controller.signal });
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

function getPersonaleList() {
  if (Array.isArray(window.personale) && window.personale.length > 0) {
    return window.personale;
  }
  const saved = localStorage.getItem('agri_personale');
  if (saved !== null) {
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        window.personale = parsed;
        return window.personale;
      }
    } catch (e) {}
  }
  window.personale = JSON.parse(JSON.stringify(DEFAULT_PERSONALE));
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
      if (Array.isArray(data.personale) && data.personale.length > 0) {
        const current = getPersonaleList();
        // Unisci i dati preservando e integrando i telegramChatId
        const merged = data.personale.map(serverP => {
          const localP = current.find(x => x.id === serverP.id || (serverP.telegramUsername && x.telegramUsername === serverP.telegramUsername));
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

// Meta per i 3 Reparti
function getRepartoConfig(rep) {
  switch (rep) {
    case 'campo':
      return {
        id: 'campo',
        icon: '🌾',
        title: 'Personale di Campo',
        subTitle: 'Capisquadra Raccolta',
        desc: 'Supervisione della raccolta nei campi aziendali e invio report carichi al bot Telegram Campo.',
        color: '#34D399',
        bg: 'rgba(52,211,153,0.12)',
        border: 'rgba(52,211,153,0.35)',
        badgeBg: 'rgba(52,211,153,0.18)',
        botName: 'Bot Telegram Campo',
        botHandle: '@RossiCampo_bot',
        botLink: 'https://t.me/RossiCampo_bot'
      };
    case 'magazzino':
      return {
        id: 'magazzino',
        icon: '📦',
        title: 'Personale Magazzino',
        subTitle: 'Controllo Qualità & Pesa Raccolto',
        desc: 'Ricevimento colli dai campi, verifica del peso reale alla bilancia e stoccaggio refrigerato in cella.',
        color: '#38BDF8',
        bg: 'rgba(56,189,248,0.12)',
        border: 'rgba(56,189,248,0.35)',
        badgeBg: 'rgba(56,189,248,0.18)',
        botName: 'Bot Telegram Magazzino',
        botHandle: '@RossiMagazzino_bot',
        botLink: 'https://t.me/RossiMagazzino_bot'
      };
    case 'ordini':
      return {
        id: 'ordini',
        icon: '💼',
        title: 'Personale Ordine e Spedizioni',
        subTitle: 'Confezionamento & Pedane Spedizione',
        desc: 'Confezionamento in vaschette/bauletti per clienti GDO, preparazione bancali e carico bilico.',
        color: '#F59E0B',
        bg: 'rgba(245,158,11,0.12)',
        border: 'rgba(245,158,11,0.35)',
        badgeBg: 'rgba(245,158,11,0.18)',
        botName: 'Bot Telegram Commerciale / Ordini',
        botHandle: '@RossiCommerciale_bot',
        botLink: 'https://t.me/RossiCommerciale_bot'
      };
  }
}

// Helper per identificare la coltura/raccolto associata a un campo
function getColturaInfoPerCampo(campoNome) {
  if (!campoNome) return { nome: 'Ortaggi di stagione', icon: '🌱' };
  
  // 1. Cerca nei farmFields e harvestCycles in memoria
  const fList = (window.farmFields && Array.isArray(window.farmFields)) ? window.farmFields : [];
  const hList = (window.harvests && Array.isArray(window.harvests)) ? window.harvests : [];

  const f = fList.find(x => 
    (x.name && x.name.toLowerCase() === campoNome.toLowerCase()) ||
    (x.id && x.id.toLowerCase() === campoNome.toLowerCase())
  );

  if (f && Array.isArray(f.harvestCycles) && f.harvestCycles.length > 0) {
    const cropId = f.harvestCycles[0].cropId;
    const h = hList.find(x => x.id === cropId);
    if (h) {
      return { nome: h.name, icon: h.icon || '🌱' };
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
  if (p.reparto === 'campo') {
    const campo = p.campoAssegnato || p.assegnazione || 'Campo 1';
    const coltura = getColturaInfoPerCampo(campo);
    const colturaTxt = coltura && coltura.nome ? ` - Raccolta ${coltura.nome}` : '';
    return `Caposquadra ${campo}${colturaTxt}`;
  } else if (p.reparto === 'magazzino') {
    return p.ruolo || p.assegnazione || 'Magazzino & Pesa';
  } else {
    return p.ruolo || p.assegnazione || 'Ordini & Spedizioni';
  }
}

// ========================================================
// RENDERING PRINCIPALE
// ========================================================

function renderPersonaleSetupSection(forceOverview = false) {
  if (forceOverview === true) {
    activeRepartoView = null;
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
  const reparti = ['campo', 'magazzino', 'ordini'];

  container.innerHTML = `
    <!-- BARRA AZIONE RAPIDA INIZIO TURNO -->
    <div style="background:linear-gradient(135deg, rgba(14,38,27,0.95) 0%, rgba(10,36,56,0.92) 100%); border:1.5px solid rgba(56,189,248,0.35); border-radius:14px; padding:14px 20px; margin-bottom:18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; box-shadow:0 6px 20px rgba(0,0,0,0.35);">
      <div style="display:flex; align-items:center; gap:12px;">
        <div style="font-size:24px; background:rgba(56,189,248,0.15); border:1px solid rgba(56,189,248,0.3); width:44px; height:44px; border-radius:10px; display:flex; align-items:center; justify-content:center;">
          📢
        </div>
        <div>
          <div style="font-size:14.5px; font-weight:800; color:white; display:flex; align-items:center; gap:8px;">
            <span>Comunicazione Inizio Turno di Lavoro</span>
            <span style="font-size:10.5px; font-weight:700; padding:2px 8px; border-radius:6px; background:rgba(52,211,153,0.2); color:#34D399; border:1px solid rgba(52,211,153,0.3);">
              Canali Telegram Pronti
            </span>
          </div>
          <div style="font-size:11.5px; color:#94A3B8; margin-top:2px;">
            Invia al personale il briefing della giornata con le mansioni assegnate e il canale Telegram ufficiale dove comunicare l'attività.
          </div>
        </div>
      </div>

      <div style="display:flex; align-items:center; gap:10px;">
        <button type="button" onclick="openInizioTurnoModal()" style="background:linear-gradient(135deg, #0284C7, #38BDF8); color:white; border:none; padding:8px 18px; border-radius:8px; font-size:12px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:6px; box-shadow:0 4px 14px rgba(56,189,248,0.35);">
          <span>📢 Invia Messaggio Inizio Turno</span>
        </button>
        <button type="button" onclick="openPersonaleModal()" style="background:rgba(255,255,255,0.08); color:#CBD5E1; border:1px solid rgba(255,255,255,0.15); padding:8px 14px; border-radius:8px; font-size:12px; font-weight:700; cursor:pointer; display:inline-flex; align-items:center; gap:6px;">
          <span>➕ Nuovo Addetto</span>
        </button>
      </div>
    </div>

    <!-- GRIGLIA ESCLUSIVA CON LE 3 CARD REPARTO -->
    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(340px, 1fr)); gap:18px;">
      ${reparti.map(repKey => {
        const cfg = getRepartoConfig(repKey);
        const addettiRep = list.filter(p => p.reparto === repKey);

        return `
          <div onclick="apriDettaglioReparto('${cfg.id}')" style="background:linear-gradient(145deg, #0E261B 0%, #143526 100%); border:1.5px solid ${cfg.border}; border-radius:16px; padding:20px; cursor:pointer; transition:all 0.25s cubic-bezier(0.4, 0, 0.2, 1); box-shadow:0 8px 24px rgba(0,0,0,0.35); display:flex; flex-direction:column; justify-content:space-between; position:relative; overflow:hidden;" onmouseenter="this.style.transform='translateY(-3px)'; this.style.borderColor='${cfg.color}';" onmouseleave="this.style.transform='none'; this.style.borderColor='${cfg.border}';">
            
            <div>
              <!-- Header Card Reparto: Icona, Titolo e Badge Conteggio -->
              <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:12px;">
                <div style="display:flex; align-items:center; gap:12px;">
                  <div style="font-size:26px; background:${cfg.bg}; border:1px solid ${cfg.border}; width:48px; height:48px; border-radius:12px; display:flex; align-items:center; justify-content:center;">
                    ${cfg.icon}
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
              <div style="font-size:12px; color:#94A3B8; line-height:1.4; margin-bottom:14px;">
                ${cfg.desc}
              </div>

              <!-- BOX IN EVIDENZA: NOMI DELLE PERSONE DESTINATE A QUESTO RUOLO -->
              <div style="background:rgba(8,28,18,0.85); border:1px solid rgba(255,255,255,0.08); border-radius:10px; padding:12px 14px; margin-bottom:14px;">
                <div style="font-size:10.5px; font-weight:800; color:#94A3B8; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:8px; display:flex; justify-content:space-between; align-items:center;">
                  <span>👥 Nomi Assegnati a questo Ruolo:</span>
                  <span style="color:${cfg.color}; font-weight:700;">${addettiRep.length} Collaboratori</span>
                </div>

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
                            <span style="font-size:12.5px; font-weight:800; color:#FFFFFF; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${p.nome}</span>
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
                  <!-- ALTRI REPARTI (MAGAZZINO, ORDINI) -->
                  <div style="display:flex; justify-content:space-between; align-items:center; padding:0 8px 6px 8px; font-size:10px; font-weight:800; color:#94A3B8; text-transform:uppercase; letter-spacing:0.5px; border-bottom:1px solid rgba(255,255,255,0.08); margin-bottom:6px;">
                    <div>Nome</div>
                    <div style="text-align:right;">Mansione Assegnata</div>
                  </div>

                  <div style="display:flex; flex-direction:column; gap:6px;">
                    ${addettiRep.length > 0 ? addettiRep.map(p => `
                      <div style="display:flex; justify-content:space-between; align-items:center; padding:6px 10px; background:rgba(255,255,255,0.03); border-radius:8px; border:1px solid rgba(255,255,255,0.05); gap:10px;">
                        <div style="display:flex; align-items:center; gap:8px; min-width:80px;">
                          <span style="font-size:13px;">👤</span>
                          <span style="font-size:13px; font-weight:800; color:#FFFFFF;">${p.nome}</span>
                        </div>
                        <span style="font-size:11px; font-weight:700; color:${cfg.color}; background:${cfg.badgeBg}; border:1px solid ${cfg.border}; padding:3px 9px; border-radius:6px; text-align:right; max-width:65%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${formatMansioneEstesa(p)}">
                          ${formatMansioneEstesa(p)}
                        </span>
                      </div>
                    `).join('') : `
                      <div style="font-size:12px; color:#64748B; font-style:italic; padding:6px 0;">
                        Nessun collaboratore inserito per questo reparto.
                      </div>
                    `}
                  </div>
                `}
              </div>
            </div>

            <!-- Footer Card: Canale Telegram e Pulsante Apri Dettaglio -->
            <div style="border-top:1px solid rgba(255,255,255,0.08); padding-top:12px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
              <div style="display:flex; align-items:center; gap:6px;">
                <span style="font-size:13px;">🤖</span>
                <span style="font-size:11.5px; color:#38BDF8; font-weight:700;">${cfg.botHandle}</span>
              </div>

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
  const cfg = getRepartoConfig(repartoKey);
  const addetti = list.filter(p => p.reparto === repartoKey);

  container.innerHTML = `
    <!-- HEADER DI NAVIGAZIONE DEL REPARTO -->
    <div style="background:var(--surface); border:1.5px solid ${cfg.border}; border-radius:14px; padding:16px 20px; margin-bottom:18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; box-shadow:0 6px 20px rgba(0,0,0,0.32);">
      
      <div style="display:flex; align-items:center; gap:14px;">
        <!-- Pulsante Torna alle 3 Card -->
        <button type="button" onclick="chiudiDettaglioReparto()" style="background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.15); color:#CBD5E1; padding:7px 14px; border-radius:8px; font-size:12px; font-weight:750; cursor:pointer; display:inline-flex; align-items:center; gap:6px;">
          <span>◀</span>
          <span>Torna alle Card Reparti</span>
        </button>

        <div style="display:flex; align-items:center; gap:10px;">
          <div style="font-size:24px; background:${cfg.bg}; border:1px solid ${cfg.border}; width:42px; height:42px; border-radius:10px; display:flex; align-items:center; justify-content:center;">
            ${cfg.icon}
          </div>
          <div>
            <div style="font-size:17px; font-weight:800; color:white; display:flex; align-items:center; gap:8px;">
              <span>${cfg.title}</span>
              <span style="font-size:11px; padding:2px 8px; border-radius:6px; background:${cfg.badgeBg}; color:${cfg.color}; font-weight:700;">
                ${addetti.length} Addetti Assegnati
              </span>
            </div>
            <div style="font-size:11.5px; color:#94A3B8; margin-top:1px;">
              Canale operativo: <strong style="color:#38BDF8;">${cfg.botHandle}</strong> • Ricezione automatica attività giornaliera
            </div>
          </div>
        </div>
      </div>

      <!-- Azioni di Reparto -->
      <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
        <button type="button" onclick="syncPersonaleWithServer(true)" style="background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.18); color:#CBD5E1; padding:8px 14px; border-radius:8px; font-size:12px; font-weight:750; cursor:pointer; display:inline-flex; align-items:center; gap:6px;" title="Aggiorna i collegamenti bot Telegram">
          <span>🔄</span>
          <span>Aggiorna Bot</span>
        </button>

        <button type="button" onclick="openInizioTurnoModal('${cfg.id}')" style="background:linear-gradient(135deg, #0284C7, #38BDF8); color:white; border:none; padding:8px 16px; border-radius:8px; font-size:12px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:6px; box-shadow:0 4px 12px rgba(56,189,248,0.3);">
          <span>📢 Notifica Turno a questo Reparto</span>
        </button>

        <button type="button" onclick="openPersonaleModal(null, '${cfg.id}')" style="background:linear-gradient(135deg, #059669, #10B981); color:white; border:none; padding:8px 16px; border-radius:8px; font-size:12px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; gap:6px; box-shadow:0 4px 12px rgba(16,185,129,0.3);">
          <span>➕ Aggiungi Addetto</span>
        </button>
      </div>

    </div>

    <!-- ELENCO DETTAGLIATO OPERATORI: NOMI, MANSIONE & USERNAME TELEGRAM -->
    <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(340px, 1fr)); gap:14px;">
      ${addetti.map(p => {
        const cleanUser = (p.telegramUsername || '').replace('@','');

        return `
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
                      ${p.nome}
                    </div>
                    <div style="font-size:12px; font-weight:700; color:${cfg.color}; margin-top:2px;">
                      ${formatMansioneEstesa(p)}
                    </div>
                  </div>
                </div>

                <div style="display:flex; align-items:center; gap:6px;">
                  <button type="button" onclick="openPersonaleModal('${p.id}')" style="background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.15); color:#CBD5E1; border-radius:6px; padding:4px 8px; font-size:11.5px; cursor:pointer;" title="Modifica Scheda">
                    ✏️
                  </button>
                  <button type="button" onclick="eliminaPersonaleConfirm('${p.id}')" style="background:rgba(239,68,68,0.12); border:1px solid rgba(239,68,68,0.25); color:#FCA5A5; border-radius:6px; padding:4px 8px; font-size:11.5px; cursor:pointer;" title="Rimuovi Addetto">
                    🗑️
                  </button>
                </div>
              </div>

              <!-- 2. Mansione Operativa & Destinazione Assegnata -->
              <div style="background:rgba(0,0,0,0.35); border:1px solid rgba(255,255,255,0.07); border-radius:10px; padding:10px 12px; margin:10px 0;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
                  <span style="font-size:10.5px; font-weight:800; color:#94A3B8; text-transform:uppercase; letter-spacing:0.5px;">
                    📍 Mansione / Destinazione Oggi:
                  </span>
                  <span style="font-size:10px; font-weight:700; color:${cfg.color};">
                    ASSEGNAZIONE ATTIVA
                  </span>
                </div>

                ${p.reparto === 'campo' ? `
                  <!-- Dropdown Rapido Assegnazione Campo per Caposquadra -->
                  <select onchange="onCambiaAssegnazioneRapida('${p.id}', this.value)" style="width:100%; background:#081C12; border:1.5px solid rgba(52,211,153,0.45); color:white; font-size:12.5px; font-weight:800; border-radius:7px; padding:6px 8px; cursor:pointer;">
                    ${(window.farmFields || []).map(ff => {
                      const isSel = (p.assegnazione === ff.name || p.assegnazione === ff.id);
                      return `<option value="${ff.name}" ${isSel ? 'selected' : ''}>${ff.name} (${ff.type || 'Campo'})</option>`;
                    }).join('') || `
                      <option value="Campo 1" ${p.assegnazione === 'Campo 1' ? 'selected' : ''}>Campo 1 (Fragole)</option>
                      <option value="Campo 2" ${p.assegnazione === 'Campo 2' ? 'selected' : ''}>Campo 2 (Pomodoro)</option>
                      <option value="Campo 3" ${p.assegnazione === 'Campo 3' ? 'selected' : ''}>Campo 3</option>
                      <option value="Campo 4" ${p.assegnazione === 'Campo 4' ? 'selected' : ''}>Campo 4</option>
                      <option value="Campo 5" ${p.assegnazione === 'Campo 5' ? 'selected' : ''}>Campo 5</option>
                    `}
                  </select>
                ` : `
                  <div style="font-size:13px; font-weight:750; color:#FFFFFF; display:flex; align-items:center; gap:6px;">
                    <span>📌</span>
                    <span>${p.assegnazione || 'Assegnazione Generale'}</span>
                  </div>
                `}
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

            <!-- 4. Username Telegram con Link Cliccabile & Canale di riferimento -->
            <div style="border-top:1px solid rgba(255,255,255,0.08); padding-top:10px; display:flex; justify-content:space-between; align-items:flex-end; flex-wrap:wrap; gap:8px;">
              <div>
                <div style="font-size:10px; font-weight:700; color:#94A3B8; text-transform:uppercase;">
                  Account Telegram:
                </div>
                ${cleanUser ? `
                  <a href="https://t.me/${cleanUser}" target="_blank" rel="noopener noreferrer" style="font-size:12px; font-weight:800; color:#38BDF8; background:rgba(56,189,248,0.12); border:1px solid rgba(56,189,248,0.3); padding:3px 10px; border-radius:6px; text-decoration:none; display:inline-flex; align-items:center; gap:5px; margin-top:2px;" title="Apri Chat Telegram con ${p.nome}">
                    <span>✈️</span>
                    <span>@${cleanUser}</span>
                  </a>
                ` : `
                  <span style="font-size:11.5px; color:#64748B; font-weight:600; font-style:italic;">
                    Nessun account associato
                  </span>
                `}
                <div style="margin-top:5px;">
                  ${p.telegramChatId ? `
                    <span style="font-size:10.5px; font-weight:800; color:#34D399; background:rgba(52,211,153,0.15); border:1px solid rgba(52,211,153,0.3); padding:2px 7px; border-radius:5px;" title="Chat ID Telegram attivo">
                      🟢 Bot Collegato (ID: ${p.telegramChatId})
                    </span>
                  ` : `
                    <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                      <span style="font-size:10.5px; font-weight:800; color:#F59E0B; background:rgba(245,158,11,0.15); border:1px solid rgba(245,158,11,0.3); padding:2px 7px; border-radius:5px;">
                        🟡 In attesa
                      </span>
                      <a href="${cfg.botLink}" target="_blank" rel="noopener noreferrer" style="font-size:10.5px; font-weight:800; color:#38BDF8; background:rgba(56,189,248,0.18); border:1px solid rgba(56,189,248,0.35); padding:2px 7px; border-radius:5px; text-decoration:none; display:inline-flex; align-items:center; gap:3px;" title="Apri il bot su Telegram e scrivi 'Ciao'">
                        <span>💬</span>
                        <span>Scrivi "Ciao" nel Bot</span>
                      </a>
                    </div>
                  `}
                </div>
              </div>

              <div style="text-align:right;">
                <div style="font-size:10px; font-weight:700; color:#94A3B8; text-transform:uppercase;">
                  Canale Ricezione:
                </div>
                <div style="font-size:11px; font-weight:700; color:#34D399; margin-top:2px;">
                  ${cfg.botHandle}
                </div>
              </div>
            </div>

          </div>
        `;
      }).join('')}
    </div>

    <!-- Nessun collaboratore in questo reparto -->
    ${addetti.length === 0 ? `
      <div style="background:var(--surface); border:1px dashed var(--border); border-radius:14px; padding:32px; text-align:center; color:#94A3B8; margin-top:16px;">
        <div style="font-size:32px; margin-bottom:8px;">👥</div>
        <div style="font-size:14px; font-weight:700; color:white;">Nessun collaboratore in ${cfg.title}</div>
        <div style="font-size:12px; margin-top:4px;">Clicca su "Aggiungi Addetto" per registrare il personale per questo reparto.</div>
      </div>
    ` : ''}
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
  const cfg = getRepartoConfig(p.reparto || 'campo');
  const assegnazione = p.campoAssegnato || p.assegnazione || p.ruolo || 'Reparto Operativo';

  let msg = `☀️ <b>AGRIAI — BRIEFING INIZIO TURNO</b>\n`;
  msg += `📅 <i>${dataOggiStr.charAt(0).toUpperCase() + dataOggiStr.slice(1)}</i>\n\n`;

  if (p.reparto === 'campo') {
    const coltura = getColturaInfoPerCampo(assegnazione);
    msg += `🌾 Ciao <b>${p.nome}</b>!\n`;
    msg += `📍 <b>Oggi ti occuperai esclusivamente di:</b>\n`;
    msg += `👉 <b>${assegnazione}</b>\n`;
    msg += `${coltura.icon} <b>Tipo di Raccolto:</b> <b>${coltura.nome}</b>\n\n`;
    msg += `🤖 <b>Canale Telegram per report & invio carichi:</b>\n${cfg.botHandle}\n`;
  } else if (p.reparto === 'magazzino') {
    msg += `📦 Ciao <b>${p.nome}</b>!\n`;
    msg += `📍 <b>Oggi ti occuperai di:</b>\n`;
    msg += `👉 <b>${assegnazione}</b>\n`;
    msg += `⚖️ <b>Attività:</b> Controllo tara, peso reale colli e stoccaggio refrigerato\n\n`;
    msg += `🤖 <b>Canale Telegram per bilancia e celle:</b>\n${cfg.botHandle}\n`;
  } else {
    msg += `💼 Ciao <b>${p.nome}</b>!\n`;
    msg += `📍 <b>Oggi ti occuperai di:</b>\n`;
    msg += `👉 <b>${assegnazione}</b>\n`;
    msg += `📦 <b>Attività:</b> Calibratura, confezionamento ordini clienti e bilico\n\n`;
    msg += `🤖 <b>Canale Telegram per ordini e spedizioni:</b>\n${cfg.botHandle}\n`;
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

  let msg = `☀️ <b>AGRIAI — BRIEFING INIZIO TURNO</b>\n`;
  msg += `📅 <i>${dataOggiStr.charAt(0).toUpperCase() + dataOggiStr.slice(1)}</i>\n\n`;

  const compilaSezione = (repKey) => {
    const cfg = getRepartoConfig(repKey);
    const addetti = list.filter(p => p.reparto === repKey);
    if (addetti.length === 0) return '';

    let sec = `${cfg.icon} <b>${cfg.title.toUpperCase()}:</b>\n`;
    addetti.forEach(p => {
      const crp = (p.reparto === 'campo') ? getColturaInfoPerCampo(p.campoAssegnato || p.assegnazione) : null;
      const colturaTxt = crp ? ` (${crp.icon} ${crp.nome})` : '';
      sec += `• <b>${p.nome}</b>: ${p.assegnazione || p.ruolo}${colturaTxt}\n`;
    });
    sec += `👉 <b>Canale Telegram per invio attività:</b> ${cfg.botHandle}\n\n`;
    return sec;
  };

  if (!repartoTarget || repartoTarget === 'all') {
    msg += compilaSezione('campo');
    msg += compilaSezione('magazzino');
    msg += compilaSezione('ordini');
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
  const list = getPersonaleList();
  const targetAddetti = (turnoModalActiveReparto === 'all') 
    ? list 
    : list.filter(p => p.reparto === turnoModalActiveReparto);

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
    : list.filter(p => p.reparto === turnoModalActiveReparto);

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
          <option value="campo" ${turnoModalActiveReparto === 'campo' ? 'selected' : ''}>🌾 Solo Personale di Campo (Capisquadra ➔ @RossiCampo_bot)</option>
          <option value="magazzino" ${turnoModalActiveReparto === 'magazzino' ? 'selected' : ''}>📦 Solo Personale Magazzino (Pesa &amp; Celle ➔ @RossiMagazzino_bot)</option>
          <option value="ordini" ${turnoModalActiveReparto === 'ordini' ? 'selected' : ''}>💼 Solo Personale Ordine e Spedizioni (➔ @RossiCommerciale_bot)</option>
          <option value="all" ${turnoModalActiveReparto === 'all' ? 'selected' : ''}>🌐 Tutto il Personale (Campo, Magazzino, Ordini)</option>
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
              const campoTxt = p.campoAssegnato || p.assegnazione || p.ruolo;
              const crp = (p.reparto === 'campo') ? getColturaInfoPerCampo(campoTxt) : null;
              const colturaBadge = crp ? `${crp.icon} ${crp.nome}` : campoTxt;
              return `
                <button type="button" onclick="onSelezionaPersonaAnteprima('${p.id}')" style="background:${isSel ? 'rgba(56,189,248,0.25)' : 'rgba(255,255,255,0.06)'}; border:1.5px solid ${isSel ? '#38BDF8' : 'rgba(255,255,255,0.12)'}; color:${isSel ? '#38BDF8' : '#CBD5E1'}; font-weight:${isSel ? '800' : '600'}; font-size:11.5px; padding:5px 10px; border-radius:7px; cursor:pointer; display:inline-flex; align-items:center; gap:5px;">
                  <span>👤</span>
                  <span>${p.nome}</span>
                  <span style="font-size:10px; background:rgba(0,0,0,0.3); padding:1px 5px; border-radius:4px; color:${isSel ? '#7DD3FC' : '#94A3B8'};">
                    ${campoTxt} (${colturaBadge})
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
    : list.filter(p => p.reparto === turnoModalActiveReparto);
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
    : list.filter(p => p.reparto === turnoModalActiveReparto);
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
    : list.filter(p => p.reparto === turnoModalActiveReparto);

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
        alert(`✅ Notifiche consegnate su Telegram a:\n${data.inviati.join(', ')}\n\n⚠️ Non consegnate a:\n${fallitiTxt}\n\n👉 NOTA: Ciascun collaboratore deve aver avviato il Bot (@RossiCampo_bot) con /start per ricevere la notifica.`);
      } else {
        const fallitiTxt = data.falliti && data.falliti.length > 0 
          ? data.falliti.map(f => `• ${f.nome}: ${f.motivo}`).join('\n')
          : 'Nessun addetto ha il Chat ID Telegram collegato.';
        alert(`⚠️ ATTENZIONE: Nessun messaggio recapitato su Telegram!\n\nMotivo:\n${fallitiTxt}\n\n👉 COME RISOLVERE:\nCiascun collaboratore deve aprire il Bot (@RossiCampo_bot) e premere AVVIA (/start).`);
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
  const p = list.find(x => x.id === pId);
  if (!p) return;

  p.assegnazione = nuovaAssegnazione;
  if (p.reparto === 'campo') {
    p.campoAssegnato = nuovaAssegnazione;
  }

  localStorage.setItem('agri_personale', JSON.stringify(list));

  try {
    await callPersonaleApi('/api/personale/assegna', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: pId, assegnazione: nuovaAssegnazione })
    });
  } catch (err) {
    console.warn('[PERSONALE] Errore sincronizzazione assegnazione:', err);
  }

  renderPersonaleSetupSection();

  if (typeof showToast === 'function') {
    showToast(`✅ ${p.nome} assegnato a "${nuovaAssegnazione}"!`);
  }
}

// ========================================================
// 5. MODALE AGGIUNGI / MODIFICA ADDETTO
// ========================================================

function openPersonaleModal(pId = null, repartoPreimpostato = null) {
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
  const p = pId ? list.find(x => x.id === pId) : null;
  const isEdit = !!p;
  const currentRep = p ? p.reparto : (repartoPreimpostato || activeRepartoView || 'campo');

  modal.innerHTML = `
    <div style="background:#081C12; border:1.5px solid #34D399; border-radius:16px; width:92%; max-width:520px; padding:22px 24px; box-shadow:0 20px 50px rgba(0,0,0,0.7); color:white; font-family:inherit;">
      
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; border-bottom:1px solid rgba(255,255,255,0.1); padding-bottom:12px;">
        <h3 style="margin:0; font-size:16px; font-weight:800; color:#34D399; display:flex; align-items:center; gap:8px;">
          <span>👥</span>
          <span>${isEdit ? 'Modifica Scheda Collaboratore' : 'Nuovo Collaboratore Operativo'}</span>
        </h3>
        <button type="button" onclick="closePersonaleModal()" style="background:none; border:none; color:#94A3B8; font-size:22px; cursor:pointer; font-weight:bold;">&times;</button>
      </div>

      <input type="hidden" id="pModalId" value="${isEdit ? p.id : ''}">

      <div style="display:flex; flex-direction:column; gap:12px;">
        
        <!-- Reparto Operativo -->
        <div>
          <label style="display:block; font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:5px;">Reparto Operativo Aziendale *</label>
          <select id="pModalReparto" onchange="onPersonaleRepartoChange(this.value)" style="width:100%; background:#0D2A1C; border:1.5px solid rgba(52,211,153,0.5); border-radius:8px; padding:8px 12px; color:white; font-size:13px; font-weight:700; outline:none; box-sizing:border-box; cursor:pointer;">
            <option value="campo" ${currentRep === 'campo' ? 'selected' : ''}>🌾 Personale di Campo (Capisquadra Raccolta)</option>
            <option value="magazzino" ${currentRep === 'magazzino' ? 'selected' : ''}>📦 Personale Magazzino (Controllo &amp; Pesa Raccolto / Celle)</option>
            <option value="ordini" ${currentRep === 'ordini' ? 'selected' : ''}>💼 Personale Ordine e Spedizioni (Confezionamento &amp; Bilico)</option>
          </select>
        </div>

        <!-- Nome e Cognome -->
        <div>
          <label style="display:block; font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:5px;">Nome e Cognome *</label>
          <input type="text" id="pModalNome" value="${isEdit ? p.nome : ''}" placeholder="Es: Mario Rossi" style="width:100%; background:#0D2A1C; border:1px solid rgba(255,255,255,0.15); border-radius:8px; padding:8px 12px; color:white; font-size:13px; font-weight:600; outline:none; box-sizing:border-box;">
        </div>

        <!-- Ruolo / Mansione -->
        <div>
          <label style="display:block; font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:5px;">Mansione / Ruolo Specifico *</label>
          <input type="text" id="pModalRuolo" value="${isEdit ? p.ruolo : ''}" placeholder="Es: Caposquadra Serre / Pesa Raccolto / Linea Vaschette" style="width:100%; background:#0D2A1C; border:1px solid rgba(255,255,255,0.15); border-radius:8px; padding:8px 12px; color:white; font-size:13px; font-weight:600; outline:none; box-sizing:border-box;">
        </div>

        <!-- Username Telegram -->
        <div>
          <label style="display:block; font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:5px;">Username Telegram (senza @) *</label>
          <div style="position:relative; display:flex; align-items:center;">
            <span style="position:absolute; left:10px; color:#38BDF8; font-weight:800;">@</span>
            <input type="text" id="pModalTelegram" value="${isEdit ? (p.telegramUsername || '').replace('@','') : ''}" placeholder="Simone_ti" style="width:100%; background:#0D2A1C; border:1px solid rgba(56,189,248,0.4); border-radius:8px; padding:8px 12px 8px 28px; color:#38BDF8; font-size:13px; font-weight:700; outline:none; box-sizing:border-box;">
          </div>
          <div id="pModalBotHint" style="font-size:10.5px; color:#94A3B8; margin-top:3px;">
            ${currentRep === 'campo' 
              ? '🌾 Riceverà carichi e vocali sul Bot Campo (@RossiCampo_bot).' 
              : currentRep === 'magazzino' 
                ? '📦 Riceverà pesate sul Bot Magazzino (@RossiMagazzino_bot).' 
                : '💼 Riceverà ordini sul Bot Commerciale (@RossiCommerciale_bot).'}
          </div>
        </div>

        <!-- Chat ID Telegram Numerico -->
        <div>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
            <label style="font-size:11.5px; font-weight:700; color:#94A3B8;">Chat ID Telegram Numerico</label>
            <span style="font-size:10px; color:${p && p.telegramChatId ? '#34D399' : '#F59E0B'}; font-weight:700;">
              ${p && p.telegramChatId ? '🟢 BOT COLLEGATO' : '🟡 BASTA SCRIVERE "CIAO" NEL BOT'}
            </span>
          </div>
          <input type="text" id="pModalChatId" value="${isEdit ? (p.telegramChatId || '') : ''}" placeholder="Es: 123456789 (o scrivi 'Ciao' nel Bot)" style="width:100%; background:#0D2A1C; border:1px solid ${p && p.telegramChatId ? 'rgba(52,211,153,0.4)' : 'rgba(255,255,255,0.15)'}; border-radius:8px; padding:8px 12px; color:#34D399; font-size:13px; font-weight:700; outline:none; box-sizing:border-box;">
          <div style="font-size:10.5px; color:#94A3B8; margin-top:3px; line-height:1.35;">
            💡 <i>Viene collegato in automatico: basta aprire il bot Telegram e scrivere semplicemente <b>"Ciao"</b> (oppure premere AVVIA).</i>
          </div>
        </div>

        <!-- Assegnazione Principale / Destinazione -->
        <div id="pModalAssegnazioneWrap">
          <label style="display:block; font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:5px;">Postazione / Destinazione Assegnata *</label>
          ${currentRep === 'campo' ? `
            <select id="pModalAssegnazione" style="width:100%; background:#0D2A1C; border:1.5px solid rgba(52,211,153,0.5); border-radius:8px; padding:8px 12px; color:white; font-size:13px; font-weight:700; outline:none; box-sizing:border-box; cursor:pointer;">
              ${(window.farmFields || []).map(ff => {
                const isSel = isEdit ? (p.assegnazione === ff.name || p.assegnazione === ff.id) : false;
                return `<option value="${ff.name}" ${isSel ? 'selected' : ''}>${ff.name} (${ff.type || 'Campo'})</option>`;
              }).join('') || `
                <option value="Campo 1">Campo 1 (Fragole)</option>
                <option value="Campo 2">Campo 2 (Pomodoro)</option>
                <option value="Campo 3">Campo 3</option>
                <option value="Campo 4">Campo 4</option>
                <option value="Campo 5">Campo 5</option>
              `}
            </select>
          ` : `
            <input type="text" id="pModalAssegnazione" value="${isEdit ? p.assegnazione : (currentRep === 'magazzino' ? 'Bilancia Pesa Ricevimento' : 'Linea Confezionamento Vaschette')}" placeholder="Es: Bilancia Pesa / Cella Frigo 1 / Pedane B2B" style="width:100%; background:#0D2A1C; border:1px solid rgba(255,255,255,0.15); border-radius:8px; padding:8px 12px; color:white; font-size:13px; font-weight:600; outline:none; box-sizing:border-box;">
          `}
        </div>

        <!-- Telefono & Note -->
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
          <div>
            <label style="display:block; font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:5px;">Telefono / WhatsApp</label>
            <input type="text" id="pModalTelefono" value="${isEdit ? (p.telefono || '') : ''}" placeholder="+39 340 1234567" style="width:100%; background:#0D2A1C; border:1px solid rgba(255,255,255,0.15); border-radius:8px; padding:8px 12px; color:white; font-size:12.5px; outline:none; box-sizing:border-box;">
          </div>
          <div>
            <label style="display:block; font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:5px;">Note Operative</label>
            <input type="text" id="pModalNote" value="${isEdit ? (p.note || '') : ''}" placeholder="Es: Turno mattina" style="width:100%; background:#0D2A1C; border:1px solid rgba(255,255,255,0.15); border-radius:8px; padding:8px 12px; color:white; font-size:12.5px; outline:none; box-sizing:border-box;">
          </div>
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
}

function onPersonaleRepartoChange(newReparto) {
  const hint = document.getElementById('pModalBotHint');
  const wrap = document.getElementById('pModalAssegnazioneWrap');
  if (hint) {
    if (newReparto === 'campo') {
      hint.textContent = '🌾 Riceverà carichi e vocali sul Bot Campo (@RossiCampo_bot).';
    } else if (newReparto === 'magazzino') {
      hint.textContent = '📦 Riceverà pesate sul Bot Magazzino (@RossiMagazzino_bot).';
    } else {
      hint.textContent = '💼 Riceverà ordini sul Bot Commerciale (@RossiCommerciale_bot).';
    }
  }

  if (wrap) {
    if (newReparto === 'campo') {
      wrap.innerHTML = `
        <label style="display:block; font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:5px;">Campo di Raccolta Assegnato *</label>
        <select id="pModalAssegnazione" style="width:100%; background:#0D2A1C; border:1.5px solid rgba(52,211,153,0.5); border-radius:8px; padding:8px 12px; color:white; font-size:13px; font-weight:700; outline:none; box-sizing:border-box; cursor:pointer;">
          ${(window.farmFields || []).map(ff => `<option value="${ff.name}">${ff.name} (${ff.type || 'Campo'})</option>`).join('') || `
            <option value="Campo 1">Campo 1 (Fragole)</option>
            <option value="Campo 2">Campo 2 (Pomodoro)</option>
            <option value="Campo 3">Campo 3</option>
            <option value="Campo 4">Campo 4</option>
            <option value="Campo 5">Campo 5</option>
          `}
        </select>
      `;
    } else {
      wrap.innerHTML = `
        <label style="display:block; font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:5px;">Postazione / Destinazione Assegnata *</label>
        <input type="text" id="pModalAssegnazione" value="${newReparto === 'magazzino' ? 'Bilancia Pesa Ricevimento' : 'Linea Confezionamento Vaschette'}" placeholder="Es: Bilancia Pesa / Cella Frigo 1 / Pedane B2B" style="width:100%; background:#0D2A1C; border:1px solid rgba(255,255,255,0.15); border-radius:8px; padding:8px 12px; color:white; font-size:13px; font-weight:600; outline:none; box-sizing:border-box;">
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
  const ruolo = (document.getElementById('pModalRuolo')?.value || '').trim();
  const tgUserRaw = (document.getElementById('pModalTelegram')?.value || '').trim();
  const tgChatIdRaw = (document.getElementById('pModalChatId')?.value || '').trim();
  const assegnazione = (document.getElementById('pModalAssegnazione')?.value || '').trim();
  const telefono = (document.getElementById('pModalTelefono')?.value || '').trim();
  const note = (document.getElementById('pModalNote')?.value || '').trim();

  if (!nome) {
    alert('Inserisci il nome e cognome del collaboratore.');
    return;
  }
  if (!ruolo) {
    alert('Inserisci il ruolo o la mansione aziendale.');
    return;
  }
  if (!tgUserRaw) {
    alert('Inserisci lo username Telegram.');
    return;
  }
  if (!assegnazione) {
    alert('Specifica la mansione o postazione assegnata.');
    return;
  }

  const telegramUsername = tgUserRaw.replace('@', '');
  const list = getPersonaleList();

  let targetP = pId ? list.find(x => x.id === pId) : null;
  if (!targetP) {
    targetP = {
      id: `pers_${Date.now()}`,
      reparto: reparto,
      nome: nome,
      ruolo: ruolo,
      telegramUsername: telegramUsername,
      telegramChatId: tgChatIdRaw,
      assegnazione: assegnazione,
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
    targetP.telefono = telefono;
    targetP.note = note;
  }

  if (targetP.reparto === 'campo') {
    targetP.campoAssegnato = targetP.assegnazione;
  }

  window.personale = list;
  localStorage.setItem('agri_personale', JSON.stringify(list));

  try {
    await callPersonaleApi('/api/personale', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(targetP)
    });
  } catch (err) {
    console.warn('[PERSONALE] Errore salvataggio server:', err);
  }

  closePersonaleModal();
  renderPersonaleSetupSection();

  if (typeof showToast === 'function') {
    showToast(`✅ Collaboratore ${nome} (${ruolo}) salvato con successo!`);
  }
}

async function eliminaPersonaleConfirm(pId) {
  const list = getPersonaleList();
  const p = list.find(x => x.id === pId);
  if (!p) return;

  const ok = confirm(`Vuoi rimuovere il collaboratore ${p.nome} (${p.ruolo})?`);
  if (!ok) return;

  window.personale = list.filter(x => x.id !== pId);
  localStorage.setItem('agri_personale', JSON.stringify(window.personale));

  try {
    await callPersonaleApi('/api/personale/elimina', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: pId })
    });
  } catch (err) {
    console.warn('[PERSONALE] Errore cancellazione server:', err);
  }

  renderPersonaleSetupSection();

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
window.openPersonaleModal = openPersonaleModal;
window.closePersonaleModal = closePersonaleModal;
window.onPersonaleRepartoChange = onPersonaleRepartoChange;
window.salvaPersonaleModal = salvaPersonaleModal;
window.eliminaPersonaleConfirm = eliminaPersonaleConfirm;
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

// Sincronizzazione automatica iniziale
syncPersonaleWithServer();
