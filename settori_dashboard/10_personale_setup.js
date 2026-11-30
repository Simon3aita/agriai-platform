/**
 * AgriAi — Dashboard Titolare
 * Modulo: 10_personale_setup.js
 * Settore: 👥 Personale & Ruoli Operativi (Setup Azienda)
 * Descrizione: Gestione e anagrafica del personale operativo dell'azienda agricola:
 *              1. 🌾 Personale di Campo (Capisquadra): raccolta nei campi e bot Campo
 *              2. 📦 Personale di Magazzino: controllo qualità, pesa del raccolto e celle frigo
 *              3. 💼 Personale Gestione Ordini: confezionamento vaschette/casse e preparazione spedizioni
 */

const DEFAULT_PERSONALE = [
  {
    id: "pers_1",
    reparto: "campo",
    nome: "Mario Rossi",
    ruolo: "Caposquadra Serre",
    telegramUsername: "mariorossi_agri",
    telegramChatId: "",
    assegnazione: "Campo 1",
    telefono: "+39 340 1234567",
    attivo: true,
    note: "Responsabile raccolta giornaliera Fragole"
  },
  {
    id: "pers_2",
    reparto: "campo",
    nome: "Giuseppe Verdi",
    ruolo: "Caposquadra Pieno Campo",
    telegramUsername: "giuseppeverdi_agri",
    telegramChatId: "",
    assegnazione: "Campo 2",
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

let activePersonaleFilter = 'all'; // 'all' | 'campo' | 'magazzino' | 'ordini'

// ========================================================
// RECUPERO & SALVATAGGIO STATO PERSONALE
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

async function syncPersonaleWithServer() {
  try {
    const res = await fetch('/api/personale');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.personale) && data.personale.length > 0) {
        window.personale = data.personale;
        localStorage.setItem('agri_personale', JSON.stringify(data.personale));
        updatePersonaleBadge();
      }
    }
  } catch (err) {
    console.warn('[PERSONALE] Fallita sincronizzazione server:', err);
  }
}

// ========================================================
// RENDERING PRINCIPALE SEZIONE PERSONALE SETUP
// ========================================================

function renderPersonaleSetupSection() {
  const container = document.getElementById('personaleSetupContainer');
  if (!container) return;

  const list = getPersonaleList();
  updatePersonaleBadge();

  // Conteggi per reparto
  const countCampo = list.filter(p => p.reparto === 'campo').length;
  const countMagazzino = list.filter(p => p.reparto === 'magazzino').length;
  const countOrdini = list.filter(p => p.reparto === 'ordini').length;

  // Filtraggio lista
  const filtered = activePersonaleFilter === 'all' 
    ? list 
    : list.filter(p => p.reparto === activePersonaleFilter);

  const getRepartoMeta = (rep) => {
    switch (rep) {
      case 'campo':
        return {
          icon: '🌾',
          name: 'Personale di Campo',
          sub: 'Caposquadra Raccolta',
          color: '#34D399',
          bg: 'rgba(52,211,153,0.12)',
          border: 'rgba(52,211,153,0.3)',
          botName: 'Bot Telegram Campo',
          botHandle: '@RossiCampo_bot'
        };
      case 'magazzino':
        return {
          icon: '📦',
          name: 'Personale Magazzino',
          sub: 'Controllo & Pesa Raccolto',
          color: '#38BDF8',
          bg: 'rgba(56,189,248,0.12)',
          border: 'rgba(56,189,248,0.3)',
          botName: 'Bot Telegram Magazzino',
          botHandle: '@RossiMagazzino_bot'
        };
      case 'ordini':
        return {
          icon: '💼',
          name: 'Gestione Ordini',
          sub: 'Confezionamento & Spedizioni',
          color: '#F59E0B',
          bg: 'rgba(245,158,11,0.12)',
          border: 'rgba(245,158,11,0.3)',
          botName: 'Bot Telegram Ordini',
          botHandle: '@RossiCommerciale_bot'
        };
      default:
        return {
          icon: '👤',
          name: 'Operativo',
          sub: 'Addetto',
          color: '#94A3B8',
          bg: 'rgba(148,163,184,0.12)',
          border: 'rgba(148,163,184,0.3)',
          botName: 'Bot Telegram',
          botHandle: ''
        };
    }
  };

  container.innerHTML = `
    <!-- KPI BANNER REPARTI OPERATIVI -->
    <div class="kpi-grid" style="margin-bottom:18px;">
      
      <!-- Card KPI 1: Personale di Campo -->
      <div class="kpi teal" style="cursor:pointer;" onclick="setPersonaleFilter('campo')">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div class="kpi-lbl">🌾 Personale di Campo (Capisquadra)</div>
          <span style="font-size:18px;">👨‍🌾</span>
        </div>
        <div class="kpi-num" style="color:#34D399;">${countCampo} Addetti</div>
        <div class="kpi-sub">Raccolta attiva nei campi e collegamento con Bot Campo Telegram</div>
      </div>

      <!-- Card KPI 2: Personale Magazzino -->
      <div class="kpi blue" style="cursor:pointer;" onclick="setPersonaleFilter('magazzino')">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div class="kpi-lbl">📦 Magazzino &amp; Ricevimento Pesa</div>
          <span style="font-size:18px;">⚖️</span>
        </div>
        <div class="kpi-num" style="color:#38BDF8;">${countMagazzino} Addetti</div>
        <div class="kpi-sub">Controllo colli, bilancia pesa e stoccaggio refrigerato in cella</div>
      </div>

      <!-- Card KPI 3: Gestione Ordini & Confezionamento -->
      <div class="kpi orange" style="cursor:pointer;" onclick="setPersonaleFilter('ordini')">
        <div style="display:flex; justify-content:space-between; align-items:center;">
          <div class="kpi-lbl">💼 Gestione Ordini &amp; Spedizioni</div>
          <span style="font-size:18px;">🚚</span>
        </div>
        <div class="kpi-num" style="color:#F59E0B;">${countOrdini} Addetti</div>
        <div class="kpi-sub">Linee confezionamento (vaschette/casse), bancali e bilico</div>
      </div>

    </div>

    <!-- BARRA STRUMENTI & FILTRI REPARTO -->
    <div style="background:var(--surface); border:1.5px solid var(--border); border-radius:14px; padding:14px 18px; margin-bottom:18px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; box-shadow:0 4px 16px rgba(0,0,0,0.25);">
      
      <!-- Pulsanti Filtro per Reparto -->
      <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
        <span style="font-size:11px; font-weight:800; color:#94A3B8; text-transform:uppercase; letter-spacing:0.5px; margin-right:4px;">Filtra per Reparto:</span>
        
        <button type="button" onclick="setPersonaleFilter('all')" style="background:${activePersonaleFilter === 'all' ? 'linear-gradient(135deg, #059669, #10B981)' : 'rgba(255,255,255,0.06)'}; color:${activePersonaleFilter === 'all' ? 'white' : '#CBD5E1'}; border:1px solid ${activePersonaleFilter === 'all' ? '#34D399' : 'rgba(255,255,255,0.1)'}; padding:6px 14px; border-radius:8px; font-size:12px; font-weight:700; cursor:pointer;">
          Tutti (${list.length})
        </button>

        <button type="button" onclick="setPersonaleFilter('campo')" style="background:${activePersonaleFilter === 'campo' ? 'rgba(52,211,153,0.2)' : 'rgba(255,255,255,0.06)'}; color:${activePersonaleFilter === 'campo' ? '#34D399' : '#CBD5E1'}; border:1px solid ${activePersonaleFilter === 'campo' ? '#34D399' : 'rgba(255,255,255,0.1)'}; padding:6px 14px; border-radius:8px; font-size:12px; font-weight:700; cursor:pointer;">
          🌾 Campo (${countCampo})
        </button>

        <button type="button" onclick="setPersonaleFilter('magazzino')" style="background:${activePersonaleFilter === 'magazzino' ? 'rgba(56,189,248,0.2)' : 'rgba(255,255,255,0.06)'}; color:${activePersonaleFilter === 'magazzino' ? '#38BDF8' : '#CBD5E1'}; border:1px solid ${activePersonaleFilter === 'magazzino' ? '#38BDF8' : 'rgba(255,255,255,0.1)'}; padding:6px 14px; border-radius:8px; font-size:12px; font-weight:700; cursor:pointer;">
          📦 Magazzino (${countMagazzino})
        </button>

        <button type="button" onclick="setPersonaleFilter('ordini')" style="background:${activePersonaleFilter === 'ordini' ? 'rgba(245,158,11,0.2)' : 'rgba(255,255,255,0.06)'}; color:${activePersonaleFilter === 'ordini' ? '#F59E0B' : '#CBD5E1'}; border:1px solid ${activePersonaleFilter === 'ordini' ? '#F59E0B' : 'rgba(255,255,255,0.1)'}; padding:6px 14px; border-radius:8px; font-size:12px; font-weight:700; cursor:pointer;">
          💼 Gestione Ordini (${countOrdini})
        </button>
      </div>

      <!-- Bottone Nuovo Operatore -->
      <button type="button" class="action-btn teal" onclick="openPersonaleModal()" style="font-size:12px; font-weight:800; padding:8px 18px; border-radius:8px; display:inline-flex; align-items:center; gap:8px; cursor:pointer; box-shadow:0 4px 12px rgba(16,185,129,0.3);">
        <span>➕ Aggiungi Addetto / Personale</span>
      </button>

    </div>

    <!-- GRIGLIA SCHEDE PERSONALE OPERATIVO -->
    <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(340px, 1fr)); gap:14px;">
      ${filtered.map(p => {
        const meta = getRepartoMeta(p.reparto);
        const cleanUser = (p.telegramUsername || '').replace('@','');

        return `
          <div style="background:linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border:1.5px solid ${meta.border}; border-radius:14px; padding:16px 18px; display:flex; flex-direction:column; justify-content:space-between; gap:12px; box-shadow:0 6px 20px rgba(0,0,0,0.32);">
            
            <!-- Intestazione Addetto: Icona Reparto, Nome, Ruolo e Azioni -->
            <div>
              <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:8px;">
                <div style="display:flex; align-items:center; gap:10px;">
                  <div style="font-size:24px; background:${meta.bg}; border:1px solid ${meta.border}; width:44px; height:44px; border-radius:10px; display:flex; align-items:center; justify-content:center;">
                    ${meta.icon}
                  </div>
                  <div>
                    <div style="font-size:15px; font-weight:800; color:white; display:flex; align-items:center; gap:6px;">
                      ${p.nome}
                    </div>
                    <div style="font-size:12px; font-weight:600; color:${meta.color}; margin-top:1px;">
                      ${p.ruolo}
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

              <!-- Badge Reparto & Stato -->
              <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:10px;">
                <span style="font-size:10.5px; font-weight:800; padding:2px 8px; border-radius:6px; background:${meta.bg}; color:${meta.color}; border:1px solid ${meta.border};">
                  ${meta.name}
                </span>
                <span style="font-size:10.5px; font-weight:700; padding:2px 7px; border-radius:6px; background:rgba(16,185,129,0.15); color:#34D399; border:1px solid rgba(16,185,129,0.3);">
                  🟢 Attivo
                </span>
                ${p.telefono ? `
                  <span style="font-size:10.5px; font-weight:600; color:#94A3B8; background:rgba(255,255,255,0.05); padding:2px 6px; border-radius:5px;">
                    📞 ${p.telefono}
                  </span>
                ` : ''}
              </div>

              <!-- Box Assegnazione Operativa Odierna -->
              <div style="background:rgba(0,0,0,0.35); border:1px solid rgba(255,255,255,0.07); border-radius:10px; padding:10px 12px; margin-bottom:10px;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                  <span style="font-size:10.5px; font-weight:800; color:#94A3B8; text-transform:uppercase; letter-spacing:0.5px;">
                    📍 Destinazione / Postazione:
                  </span>
                  <span style="font-size:10px; font-weight:700; color:${meta.color};">
                    OPERATIVO OGGI
                  </span>
                </div>

                ${p.reparto === 'campo' ? `
                  <!-- Dropdown Rapido Assegnazione Campo per Capisquadra -->
                  <select onchange="onCambiaAssegnazioneRapida('${p.id}', this.value)" style="width:100%; background:#081C12; border:1.5px solid rgba(52,211,153,0.4); color:white; font-size:12.5px; font-weight:800; border-radius:7px; padding:5px 8px; cursor:pointer;">
                    ${(window.farmFields || []).map(ff => {
                      const isSel = (p.assegnazione === ff.name || p.assegnazione === ff.id);
                      return `<option value="${ff.name}" ${isSel ? 'selected' : ''}>${ff.name} (${ff.type || 'Campo'})</option>`;
                    }).join('') || `
                      <option value="Campo 1" ${p.assegnazione === 'Campo 1' ? 'selected' : ''}>Campo 1</option>
                      <option value="Campo 2" ${p.assegnazione === 'Campo 2' ? 'selected' : ''}>Campo 2</option>
                      <option value="Campo 3" ${p.assegnazione === 'Campo 3' ? 'selected' : ''}>Campo 3</option>
                      <option value="Campo 4" ${p.assegnazione === 'Campo 4' ? 'selected' : ''}>Campo 4</option>
                      <option value="Campo 5" ${p.assegnazione === 'Campo 5' ? 'selected' : ''}>Campo 5</option>
                    `}
                  </select>
                ` : `
                  <div style="font-size:13px; font-weight:700; color:#FFFFFF; display:flex; align-items:center; gap:6px;">
                    <span>📌</span>
                    <span>${p.assegnazione || 'Assegnazione Generale'}</span>
                  </div>
                `}
              </div>

              <!-- Note Operative -->
              ${p.note ? `
                <div style="font-size:11.5px; color:#94A3B8; font-style:italic; line-height:1.35; margin-bottom:10px;">
                  "${p.note}"
                </div>
              ` : ''}
            </div>

            <!-- Footer Card: Collegamento Bot Telegram & Handle -->
            <div style="border-top:1px solid rgba(255,255,255,0.08); padding-top:10px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
              <div style="display:flex; align-items:center; gap:6px;">
                <span style="font-size:13px;">🤖</span>
                <span style="font-size:11px; color:#94A3B8; font-weight:600;">
                  ${meta.botName}
                </span>
              </div>

              ${cleanUser ? `
                <a href="https://t.me/${cleanUser}" target="_blank" rel="noopener noreferrer" style="font-size:11.5px; font-weight:800; color:#38BDF8; background:rgba(56,189,248,0.12); border:1px solid rgba(56,189,248,0.3); padding:3px 10px; border-radius:6px; text-decoration:none; display:inline-flex; align-items:center; gap:5px;" title="Apri Chat Telegram con ${p.nome}">
                  <span>✈️</span>
                  <span>@${cleanUser}</span>
                </a>
              ` : `
                <span style="font-size:11px; color:#64748B; font-weight:600; font-style:italic;">
                  Nessun Telegram
                </span>
              `}
            </div>

          </div>
        `;
      }).join('')}
    </div>

    <!-- Nessun Risultato se Lista Vuota -->
    ${filtered.length === 0 ? `
      <div style="background:var(--surface); border:1px dashed var(--border); border-radius:14px; padding:32px; text-align:center; color:#94A3B8; margin-top:16px;">
        <div style="font-size:32px; margin-bottom:8px;">👥</div>
        <div style="font-size:14px; font-weight:700; color:white;">Nessun operatore trovato per questa categoria</div>
        <div style="font-size:12px; margin-top:4px;">Clicca su "Aggiungi Addetto" per censire un nuovo collaboratore in questo reparto.</div>
      </div>
    ` : ''}
  `;
}

// ========================================================
// FILTRO REPARTO
// ========================================================

function setPersonaleFilter(reparto) {
  activePersonaleFilter = reparto;
  renderPersonaleSetupSection();
}

// ========================================================
// CAMBIO RAPIDO ASSEGNAZIONE CAMPO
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
    await fetch('/api/personale/assegna', {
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
// MODALE AGGIUNGI / MODIFICA PERSONALE
// ========================================================

function openPersonaleModal(pId = null) {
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
  const currentRep = p ? p.reparto : (activePersonaleFilter !== 'all' ? activePersonaleFilter : 'campo');

  modal.innerHTML = `
    <div style="background:#081C12; border:1.5px solid #34D399; border-radius:16px; width:92%; max-width:520px; padding:22px 24px; box-shadow:0 20px 50px rgba(0,0,0,0.7); color:white; font-family:inherit;">
      
      <!-- Titolo Modale -->
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:16px; border-bottom:1px solid rgba(255,255,255,0.1); padding-bottom:12px;">
        <h3 style="margin:0; font-size:16px; font-weight:800; color:#34D399; display:flex; align-items:center; gap:8px;">
          <span>👥</span>
          <span>${isEdit ? 'Modifica Scheda Addetto' : 'Nuovo Addetto / Personale'}</span>
        </h3>
        <button type="button" onclick="closePersonaleModal()" style="background:none; border:none; color:#94A3B8; font-size:22px; cursor:pointer; font-weight:bold;">&times;</button>
      </div>

      <input type="hidden" id="pModalId" value="${isEdit ? p.id : ''}">

      <div style="display:flex; flex-direction:column; gap:12px;">
        
        <!-- Reparto Operativo -->
        <div>
          <label style="display:block; font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:5px;">Reparto Operativo Aziendale *</label>
          <select id="pModalReparto" onchange="onPersonaleRepartoChange(this.value)" style="width:100%; background:#0D2A1C; border:1.5px solid rgba(52,211,153,0.5); border-radius:8px; padding:8px 12px; color:white; font-size:13px; font-weight:700; outline:none; box-sizing:border-box; cursor:pointer;">
            <option value="campo" ${currentRep === 'campo' ? 'selected' : ''}>🌾 Personale di Campo (Caposquadra Raccolta)</option>
            <option value="magazzino" ${currentRep === 'magazzino' ? 'selected' : ''}>📦 Magazzino (Controllo &amp; Pesa Raccolto / Celle Frigo)</option>
            <option value="ordini" ${currentRep === 'ordini' ? 'selected' : ''}>💼 Gestione Ordini (Confezionamento &amp; Spedizioni B2B)</option>
          </select>
        </div>

        <!-- Nome e Cognome -->
        <div>
          <label style="display:block; font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:5px;">Nome e Cognome *</label>
          <input type="text" id="pModalNome" value="${isEdit ? p.nome : ''}" placeholder="Es: Mario Rossi" style="width:100%; background:#0D2A1C; border:1px solid rgba(255,255,255,0.15); border-radius:8px; padding:8px 12px; color:white; font-size:13px; font-weight:600; outline:none; box-sizing:border-box;">
        </div>

        <!-- Ruolo / Mansione -->
        <div>
          <label style="display:block; font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:5px;">Ruolo Specifico / Mansione *</label>
          <input type="text" id="pModalRuolo" value="${isEdit ? p.ruolo : ''}" placeholder="Es: Caposquadra Serre / Pesa Raccolto / Linea Vaschette" style="width:100%; background:#0D2A1C; border:1px solid rgba(255,255,255,0.15); border-radius:8px; padding:8px 12px; color:white; font-size:13px; font-weight:600; outline:none; box-sizing:border-box;">
        </div>

        <!-- Username Telegram -->
        <div>
          <label style="display:block; font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:5px;">Username Telegram (senza @) *</label>
          <div style="position:relative; display:flex; align-items:center;">
            <span style="position:absolute; left:10px; color:#38BDF8; font-weight:800;">@</span>
            <input type="text" id="pModalTelegram" value="${isEdit ? (p.telegramUsername || '').replace('@','') : ''}" placeholder="mariorossi_agri" style="width:100%; background:#0D2A1C; border:1px solid rgba(56,189,248,0.4); border-radius:8px; padding:8px 12px 8px 28px; color:#38BDF8; font-size:13px; font-weight:700; outline:none; box-sizing:border-box;">
          </div>
          <div id="pModalBotHint" style="font-size:10.5px; color:#94A3B8; margin-top:3px;">
            ${currentRep === 'campo' 
              ? '🌾 Comunicherà con il Bot Telegram Campo (@RossiCampo_bot) per registrare i carichi del campo.' 
              : currentRep === 'magazzino' 
                ? '📦 Comunicherà con il Bot Telegram Magazzino (@RossiMagazzino_bot) per la pesa e controllo.' 
                : '💼 Comunicherà con il Bot Telegram Ordini (@RossiCommerciale_bot) per confezionamento e bancali.'}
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
          💾 ${isEdit ? 'Salva Modifiche' : 'Salva Addetto'}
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
      hint.textContent = '🌾 Comunicherà con il Bot Telegram Campo (@RossiCampo_bot) per registrare i carichi del campo.';
    } else if (newReparto === 'magazzino') {
      hint.textContent = '📦 Comunicherà con il Bot Telegram Magazzino (@RossiMagazzino_bot) per la pesa e controllo.';
    } else {
      hint.textContent = '💼 Comunicherà con il Bot Telegram Ordini (@RossiCommerciale_bot) per confezionamento e bancali.';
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
  const assegnazione = (document.getElementById('pModalAssegnazione')?.value || '').trim();
  const telefono = (document.getElementById('pModalTelefono')?.value || '').trim();
  const note = (document.getElementById('pModalNote')?.value || '').trim();

  if (!nome) {
    alert('Inserisci il nome e cognome dell\'addetto.');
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
    alert('Specifica l\'assegnazione o la postazione operativa.');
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
      telegramChatId: '',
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
    await fetch('/api/personale', {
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
    showToast(`✅ Addetto ${nome} (${ruolo}) salvato con successo!`);
  }
}

async function eliminaPersonaleConfirm(pId) {
  const list = getPersonaleList();
  const p = list.find(x => x.id === pId);
  if (!p) return;

  const ok = confirm(`Vuoi rimuovere l'addetto ${p.nome} (${p.ruolo})?`);
  if (!ok) return;

  window.personale = list.filter(x => x.id !== pId);
  localStorage.setItem('agri_personale', JSON.stringify(window.personale));

  try {
    await fetch('/api/personale/elimina', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: pId })
    });
  } catch (err) {
    console.warn('[PERSONALE] Errore cancellazione server:', err);
  }

  renderPersonaleSetupSection();

  if (typeof showToast === 'function') {
    showToast(`🗑️ Addetto ${p.nome} rimosso.`);
  }
}

// ========================================================
// ESPORTAZIONE GLOBALE
// ========================================================

window.getPersonaleList = getPersonaleList;
window.renderPersonaleSetupSection = renderPersonaleSetupSection;
window.setPersonaleFilter = setPersonaleFilter;
window.onCambiaAssegnazioneRapida = onCambiaAssegnazioneRapida;
window.openPersonaleModal = openPersonaleModal;
window.closePersonaleModal = closePersonaleModal;
window.onPersonaleRepartoChange = onPersonaleRepartoChange;
window.salvaPersonaleModal = salvaPersonaleModal;
window.eliminaPersonaleConfirm = eliminaPersonaleConfirm;
window.syncPersonaleWithServer = syncPersonaleWithServer;

// Sincronizzazione automatica iniziale
syncPersonaleWithServer();
