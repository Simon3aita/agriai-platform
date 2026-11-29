/**
 * AgriAi — Dashboard Titolare
 * Modulo: 08_azienda_fatturazione.js
 * Settore: 🏢 Ragione Sociale & Parametri di Fatturazione (Setup Azienda)
 * Descrizione: Gestione dell'anagrafica societaria, dati fiscali SDI/PEC,
 *              parametri di fatturazione in ingresso (ciclo passivo/acquisti fornitori)
 *              e parametri di fatturazione in uscita (ciclo attivo/clienti e GDO).
 */

const DEFAULT_COMPANY_PROFILE = {
  // 1. Dati Ragione Sociale e Fiscale
  ragioneSociale: 'AgriAi Società Agricola S.r.l.',
  formaGiuridica: 'Società Agricola a Responsabilità Limitata',
  partitaIva: 'IT01482930771',
  codiceFiscale: '01482930771',
  codiceSdi: 'M5UXCR1',
  pec: 'amministrazione@pec.agriaisrl.it',
  indirizzo: 'Strada Provinciale 12, km 4.5',
  cap: '75025',
  comune: 'Policoro',
  provincia: 'MT',
  telefono: '+39 0835 982144',
  email: 'amministrazione@agriai.farm',
  ateco: '01.13.10 - Coltivazione di ortaggi in piena aria e in colture protette',
  regimeFiscale: 'Regime Speciale Agricolo (Art. 34 DPR 633/72)',
  banca: 'Banca Popolare Agricola • Filiale Policoro',
  iban: 'IT60X0542811101000000123456',
  bicSwift: 'BPOIT22MXXX',

  // 2. Parametri Fatturazione in Ingresso (Ciclo Passivo / Fornitori)
  fatturazioneIngresso: {
    canaleRicezione: 'SDI & PEC Integrata',
    pagamentoPredefinito: 'Bonifico Bancario 30/60 gg d.f.f.m.',
    splitPayment: false,
    centroCostoAuto: true,
    fornitoriPrincipali: [
      { id: 'f1', nome: 'Vivai Piantine d\'Autore S.r.l.', categoria: 'Piantine & Sementi', piva: 'IT02345678901', sdi: 'SUBM70N', pagamento: 'Bonifico 30 gg', spesaAnnua: '€ 48.500', stato: 'Attivo' },
      { id: 'f2', nome: 'AgroBio Nutrizione & Difesa S.p.A.', categoria: 'Concimi & Fitofarmaci', piva: 'IT03456789012', sdi: 'M5UXCR1', pagamento: 'Bonifico 60 gg f.m.', spesaAnnua: '€ 24.200', stato: 'Attivo' },
      { id: 'f3', nome: 'Cartotecnica Ortofrutticola Lucana', categoria: 'Imballaggi & Packaging', piva: 'IT04567890123', sdi: 'KRRH6B9', pagamento: 'Ri.Ba. 30 gg', spesaAnnua: '€ 31.800', stato: 'Attivo' },
      { id: 'f4', nome: 'Consorzio Agrario Carburanti UMA', categoria: 'Gasolio Agricolo UMA', piva: 'IT05678901234', sdi: 'M5UXCR1', pagamento: 'RID / SDD 15 gg', spesaAnnua: '€ 18.600', stato: 'Attivo' }
    ]
  },

  // 3. Parametri Fatturazione in Uscita (Ciclo Attivo / Clienti & Vendite)
  fatturazioneUscita: {
    sezionale: '1/AGRI (Fatture Vendita Ortaggi Freschi)',
    formatoXml: 'FatturaPA B2B XML (FPR12)',
    aliquotaPredefinita: '4% (Tab. A, Parte II, DPR 633/72 - Ortaggi Freschi)',
    normativaDeperibili: 'Termini ex D.Lgs. 198/2021 (30 giorni merci deperibili)',
    terminiPagamentoDeperibili: '30 giorni data fattura (Obbligatorio per legge)',
    terminiNonDeperibili: '60 giorni fine mese',
    allegatoDdtObbligatorio: true,
    clientiPrincipali: [
      { id: 'c1', nome: 'Conad Centro-Sud / PAC 2000A', canale: 'GDO (Grande Distribuzione)', piva: 'IT00892470542', sdi: 'W7YVJK9', pagamento: '30 gg d.f. (Deperibili)', fatturatoAnnuo: '€ 184.000', ddtAllegato: true },
      { id: 'c2', nome: 'Coop Italia Distribuzione', canale: 'GDO (Grande Distribuzione)', piva: 'IT01234980371', sdi: 'BA6ET11', pagamento: '30 gg d.f. (Deperibili)', fatturatoAnnuo: '€ 142.500', ddtAllegato: true },
      { id: 'c3', nome: 'OrtoMercato Milano Grossisti', canale: 'Mercato Ortofrutticolo', piva: 'IT02891340156', sdi: '0000000', pagamento: 'Bonifico 15 gg', fatturatoAnnuo: '€ 95.800', ddtAllegato: false },
      { id: 'c4', nome: 'Conserve Italia Agroindustria', canale: 'Industria Trasformazione', piva: 'IT03387120378', sdi: 'M5UXCR1', pagamento: 'Bonifico 60 gg contratto filiera', fatturatoAnnuo: '€ 76.400', ddtAllegato: true }
    ]
  }
};

let companyProfile = null;
let activeAziendaSubTab = 'anagrafica'; // 'anagrafica' | 'ingresso' | 'uscita'

function getCompanyProfileObj() {
  if (!companyProfile) {
    try {
      const saved = localStorage.getItem('agriagent_company_profile_v1');
      if (saved) companyProfile = JSON.parse(saved);
    } catch (e) {}
    if (!companyProfile) {
      companyProfile = JSON.parse(JSON.stringify(DEFAULT_COMPANY_PROFILE));
    }
  }
  return companyProfile;
}

function updateSidebarCompanyName() {
  const el = document.getElementById('sidebarCompanySubtitle');
  if (!el) return;
  const cp = (typeof getCompanyProfileObj === 'function') ? getCompanyProfileObj() : null;
  const name = (cp && cp.ragioneSociale) ? cp.ragioneSociale : 'AgriAi Società Agricola S.r.l.';
  el.textContent = name;
  el.title = name;
}
window.updateSidebarCompanyName = updateSidebarCompanyName;

function saveCompanyProfileToStorage() {
  if (!companyProfile) return;
  try {
    localStorage.setItem('agriagent_company_profile_v1', JSON.stringify(companyProfile));
  } catch (e) {}
  markUnsavedChanges();
  updateSidebarCompanyName();
}

function switchAziendaSubTab(tab) {
  activeAziendaSubTab = tab;
  renderAziendaFatturazioneSection();
}
window.switchAziendaSubTab = switchAziendaSubTab;

function renderAziendaFatturazioneSection() {
  const container = document.getElementById('aziendaFatturazioneContainer');
  if (!container) return;

  const cp = getCompanyProfileObj();
  container.innerHTML = renderAnagraficaSubView(cp);
}
window.renderAziendaFatturazioneSection = renderAziendaFatturazioneSection;

// ========================================================
// 1. SCHEDA UNICA: RAGIONE SOCIALE & DATI FISCALI
// ========================================================
function renderAnagraficaSubView(cp) {
  return `
    <div class="card" style="background:#081C12; border:1px solid rgba(255,255,255,0.08); border-left:4px solid #10B981; border-radius:16px; padding:24px 28px; margin-bottom:20px;">
      <div style="font-size:16px; font-weight:800; color:#34D399; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:20px; display:flex; align-items:center; gap:8px;">
        <span>🏛️</span>
        <span>Dati Anagrafici &amp; Ragione Sociale dell'Azienda Agricola</span>
      </div>

      <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); gap:16px; margin-bottom:20px;">
        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:600; color:#94A3B8; margin-bottom:4px; display:block;">Ragione Sociale / Denominazione *</label>
          <input type="text" id="af_ragioneSociale" value="${cp.ragioneSociale || ''}" style="width:100%; font-size:13.5px; font-weight:400; color:#CBD5E1; background:#041009; border:1px solid rgba(255,255,255,0.12); border-radius:8px; padding:8px 12px;">
        </div>

        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:600; color:#94A3B8; margin-bottom:4px; display:block;">Forma Giuridica</label>
          <input type="text" id="af_formaGiuridica" value="${cp.formaGiuridica || ''}" style="width:100%; font-size:13.5px; font-weight:400; color:#CBD5E1; background:#041009; border:1px solid rgba(255,255,255,0.12); border-radius:8px; padding:8px 12px;">
        </div>

        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:600; color:#94A3B8; margin-bottom:4px; display:block;">Partita IVA *</label>
          <input type="text" id="af_partitaIva" value="${cp.partitaIva || ''}" style="width:100%; font-size:13.5px; font-weight:400; color:#CBD5E1; background:#041009; border:1px solid rgba(255,255,255,0.12); border-radius:8px; padding:8px 12px;">
        </div>

        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:600; color:#94A3B8; margin-bottom:4px; display:block;">Codice Fiscale</label>
          <input type="text" id="af_codiceFiscale" value="${cp.codiceFiscale || ''}" style="width:100%; font-size:13.5px; font-weight:400; color:#CBD5E1; background:#041009; border:1px solid rgba(255,255,255,0.12); border-radius:8px; padding:8px 12px;">
        </div>
      </div>

      <div style="font-size:13.5px; font-weight:800; color:#34D399; text-transform:uppercase; letter-spacing:0.5px; margin:24px 0 14px 0; display:flex; align-items:center; gap:8px;">
        <span>📬</span>
        <span>Recapiti Telematici per Fatturazione Elettronica</span>
      </div>

      <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); gap:16px; margin-bottom:20px;">
        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:600; color:#94A3B8; margin-bottom:4px; display:block;">Codice Destinatario SDI (7 caratteri) *</label>
          <input type="text" id="af_codiceSdi" value="${cp.codiceSdi || 'M5UXCR1'}" maxlength="7" style="width:100%; font-size:13.5px; font-weight:400; color:#CBD5E1; text-transform:uppercase; letter-spacing:1px; background:#041009; border:1px solid rgba(255,255,255,0.12); border-radius:8px; padding:8px 12px;">
        </div>

        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:600; color:#94A3B8; margin-bottom:4px; display:block;">Indirizzo PEC Istituzionale *</label>
          <input type="text" id="af_pec" value="${cp.pec || ''}" style="width:100%; font-size:13.5px; font-weight:400; color:#CBD5E1; background:#041009; border:1px solid rgba(255,255,255,0.12); border-radius:8px; padding:8px 12px;">
        </div>

        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:600; color:#94A3B8; margin-bottom:4px; display:block;">Email Ufficio Amministrazione</label>
          <input type="text" id="af_email" value="${cp.email || ''}" style="width:100%; font-size:13.5px; font-weight:400; color:#CBD5E1; background:#041009; border:1px solid rgba(255,255,255,0.12); border-radius:8px; padding:8px 12px;">
        </div>

        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:600; color:#94A3B8; margin-bottom:4px; display:block;">Telefono Sede Aziendale</label>
          <input type="text" id="af_telefono" value="${cp.telefono || ''}" style="width:100%; font-size:13.5px; font-weight:400; color:#CBD5E1; background:#041009; border:1px solid rgba(255,255,255,0.12); border-radius:8px; padding:8px 12px;">
        </div>
      </div>

      <div style="font-size:13.5px; font-weight:800; color:#34D399; text-transform:uppercase; letter-spacing:0.5px; margin:24px 0 14px 0; display:flex; align-items:center; gap:8px;">
        <span>📍</span>
        <span>Sede Legale &amp; Operativa dei Campi</span>
      </div>

      <div style="display:grid; grid-template-columns: 2fr 1fr 1fr 1fr; gap:16px; margin-bottom:20px;">
        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:600; color:#94A3B8; margin-bottom:4px; display:block;">Indirizzo Sede *</label>
          <input type="text" id="af_indirizzo" value="${cp.indirizzo || ''}" style="width:100%; font-size:13.5px; font-weight:400; color:#CBD5E1; background:#041009; border:1px solid rgba(255,255,255,0.12); border-radius:8px; padding:8px 12px;">
        </div>
        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:600; color:#94A3B8; margin-bottom:4px; display:block;">CAP</label>
          <input type="text" id="af_cap" value="${cp.cap || ''}" style="width:100%; font-size:13.5px; font-weight:400; color:#CBD5E1; background:#041009; border:1px solid rgba(255,255,255,0.12); border-radius:8px; padding:8px 12px;">
        </div>
        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:600; color:#94A3B8; margin-bottom:4px; display:block;">Comune</label>
          <input type="text" id="af_comune" value="${cp.comune || ''}" style="width:100%; font-size:13.5px; font-weight:400; color:#CBD5E1; background:#041009; border:1px solid rgba(255,255,255,0.12); border-radius:8px; padding:8px 12px;">
        </div>
        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:600; color:#94A3B8; margin-bottom:4px; display:block;">Provincia</label>
          <input type="text" id="af_provincia" value="${cp.provincia || ''}" maxlength="2" style="width:100%; font-size:13.5px; font-weight:400; color:#CBD5E1; text-transform:uppercase; background:#041009; border:1px solid rgba(255,255,255,0.12); border-radius:8px; padding:8px 12px;">
        </div>
      </div>

      <div style="font-size:13.5px; font-weight:800; color:#34D399; text-transform:uppercase; letter-spacing:0.5px; margin:24px 0 14px 0; display:flex; align-items:center; gap:8px;">
        <span>🏦</span>
        <span>Inquadramento Fiscale &amp; Coordinate Bancarie</span>
      </div>

      <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); gap:16px; margin-bottom:10px;">
        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:600; color:#94A3B8; margin-bottom:4px; display:block;">Codice ATECO Agricolo</label>
          <input type="text" id="af_ateco" value="${cp.ateco || ''}" style="width:100%; font-size:13px; font-weight:400; color:#CBD5E1; background:#041009; border:1px solid rgba(255,255,255,0.12); border-radius:8px; padding:8px 12px;">
        </div>
        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:600; color:#94A3B8; margin-bottom:4px; display:block;">Regime Fiscale IVA</label>
          <input type="text" id="af_regimeFiscale" value="${cp.regimeFiscale || ''}" style="width:100%; font-size:13px; font-weight:400; color:#CBD5E1; background:#041009; border:1px solid rgba(255,255,255,0.12); border-radius:8px; padding:8px 12px;">
        </div>
        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:600; color:#94A3B8; margin-bottom:4px; display:block;">Istituto Bancario</label>
          <input type="text" id="af_banca" value="${cp.banca || ''}" style="width:100%; font-size:13px; font-weight:400; color:#CBD5E1; background:#041009; border:1px solid rgba(255,255,255,0.12); border-radius:8px; padding:8px 12px;">
        </div>
        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:600; color:#94A3B8; margin-bottom:4px; display:block;">IBAN Aziendale Ufficiale</label>
          <input type="text" id="af_iban" value="${cp.iban || ''}" style="width:100%; font-size:13.5px; font-weight:400; color:#CBD5E1; font-family:monospace; background:#041009; border:1px solid rgba(255,255,255,0.12); border-radius:8px; padding:8px 12px;">
        </div>
      </div>

      <!-- BOTTONE SALVA IN BASSO ALLA SCHEDA -->
      <div style="display:flex; justify-content:flex-end; align-items:center; margin-top:28px; padding-top:20px; border-top:1px solid rgba(255,255,255,0.08);">
        <button type="button" class="action-btn" onclick="saveAziendaFatturazioneFromUI()" style="padding:10px 24px; font-size:13.5px; font-weight:800; background:#10B981; color:#FFFFFF; border:none; border-radius:10px; cursor:pointer; display:inline-flex; align-items:center; gap:8px; box-shadow:0 4px 14px rgba(16,185,129,0.3);">
          <span>💾</span>
          <span>Salva Dati Ragione Sociale</span>
        </button>
      </div>
    </div>
  `;
}

// ========================================================
// 2. SOTTO-VISTA: FATTURAZIONE IN INGRESSO (CICLO PASSIVO)
// ========================================================
function renderFatturazioneIngressoSubView(cp) {
  const fi = cp.fatturazioneIngresso;

  return `
    <div class="card" style="background:var(--surface); border:1px solid var(--border); border-radius:16px; padding:24px; margin-bottom:20px;">
      <div style="font-size:15px; font-weight:800; color:#34D399; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:18px; display:flex; align-items:center; gap:8px;">
        <span>📥</span>
        <span>Parametri di Ricezione Fatture Fornitori (Ciclo Passivo / Acquisti)</span>
      </div>

      <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); gap:16px; margin-bottom:24px;">
        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px; display:block;">Canale Ricezione Fatture Elettroniche</label>
          <input type="text" id="fi_canaleRicezione" value="${fi.canaleRicezione || 'SDI & PEC Integrata'}" style="width:100%; font-size:13.5px; font-weight:700; color:#FFFFFF;">
        </div>

        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px; display:block;">Termini di Pagamento Fornitori Predefiniti</label>
          <input type="text" id="fi_pagamentoPredefinito" value="${fi.pagamentoPredefinito || 'Bonifico Bancario 30/60 gg d.f.f.m.'}" style="width:100%; font-size:13.5px; font-weight:700; color:#FFFFFF;">
        </div>

        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px; display:block;">Imputazione Automatica Centro di Costo</label>
          <select id="fi_centroCostoAuto" style="width:100%; font-size:13px; font-weight:700; color:#FFFFFF;">
            <option value="true" ${fi.centroCostoAuto ? 'selected' : ''}>✅ Attiva (Assegna costo per Campo / Coltura)</option>
            <option value="false" ${!fi.centroCostoAuto ? 'selected' : ''}>⏸️ Disattivata</option>
          </select>
        </div>
      </div>

      <!-- TABELLA FORNITORI CHIAVE & ACQUISTI AGRICOLI -->
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
        <div style="font-size:13.5px; font-weight:800; color:#FFFFFF; text-transform:uppercase; letter-spacing:0.5px;">
          🌾 Fornitori di Materie Prime, Piantine, Packaging &amp; Servizi
        </div>
        <button type="button" class="action-btn" onclick="openAddSupplierModal()" style="font-size:11.5px; padding:6px 12px; font-weight:700;">
          ➕ Aggiungi Fornitore
        </button>
      </div>

      <div style="overflow-x:auto;">
        <table class="table" style="width:100%; font-size:13px;">
          <thead>
            <tr>
              <th>Fornitore</th>
              <th>Categoria Acquisto</th>
              <th>Partita IVA</th>
              <th>SDI / Canale</th>
              <th>Termini Pagamento</th>
              <th>Volume / Spesa Annua</th>
              <th>Stato</th>
              <th>Azioni</th>
            </tr>
          </thead>
          <tbody>
            ${fi.fornitoriPrincipali.map((f, idx) => `
              <tr>
                <td><strong style="color:#FFFFFF;">${f.nome}</strong></td>
                <td><span style="color:#34D399; font-weight:700;">${f.categoria}</span></td>
                <td><code>${f.piva}</code></td>
                <td><span class="badge" style="background:rgba(255,255,255,0.06); color:#FFFFFF;">${f.sdi}</span></td>
                <td><span style="color:#94A3B8;">${f.pagamento}</span></td>
                <td><strong style="color:#FFFFFF;">${f.spesaAnnua}</strong></td>
                <td><span class="badge b-green">🟢 ${f.stato || 'Attivo'}</span></td>
                <td>
                  <button type="button" class="action-btn" onclick="deleteSupplier('${f.id}')" style="padding:4px 8px; font-size:11px; color:#FB7185;" title="Rimuovi Fornitore">
                    🗑️
                  </button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// ========================================================
// 3. SOTTO-VISTA: FATTURAZIONE IN USCITA (CICLO ATTIVO)
// ========================================================
function renderFatturazioneUscitaSubView(cp) {
  const fu = cp.fatturazioneUscita;

  return `
    <div class="card" style="background:var(--surface); border:1px solid var(--border); border-radius:16px; padding:24px; margin-bottom:20px;">
      <div style="font-size:15px; font-weight:800; color:#34D399; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:18px; display:flex; align-items:center; gap:8px;">
        <span>📤</span>
        <span>Parametri di Emissione Fatture Clienti (Ciclo Attivo / Vendite Raccolto)</span>
      </div>

      <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr)); gap:16px; margin-bottom:24px;">
        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px; display:block;">Sezionale Numerazione Fatture</label>
          <input type="text" id="fu_sezionale" value="${fu.sezionale || '1/AGRI'}" style="width:100%; font-size:13.5px; font-weight:800; color:#FFFFFF;">
        </div>

        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px; display:block;">Aliquota IVA Predefinita Ortaggi/Frutta</label>
          <input type="text" id="fu_aliquotaPredefinita" value="${fu.aliquotaPredefinita || '4% (Tab. A DPR 633/72)'}" style="width:100%; font-size:13.5px; font-weight:700; color:#FFFFFF;">
        </div>

        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px; display:block;">Termini Pagamento Merci Deperibili (Legge)</label>
          <input type="text" id="fu_terminiDeperibili" value="${fu.terminiPagamentoDeperibili || '30 giorni data fattura'}" style="width:100%; font-size:13.5px; font-weight:700; color:#FFFFFF;">
        </div>

        <div class="modal-field" style="margin-bottom:0;">
          <label style="font-size:11.5px; font-weight:700; color:#94A3B8; margin-bottom:4px; display:block;">Allegato DDT di Consegna nel file XML</label>
          <select id="fu_allegatoDdt" style="width:100%; font-size:13px; font-weight:700; color:#FFFFFF;">
            <option value="true" ${fu.allegatoDdtObbligatorio ? 'selected' : ''}>✅ Sempre allegato (Obbligatorio per GDO)</option>
            <option value="false" ${!fu.allegatoDdtObbligatorio ? 'selected' : ''}>Facoltativo</option>
          </select>
        </div>
      </div>

      <!-- TABELLA CLIENTI PRINCIPALI & CANALI DI SBOCCO -->
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
        <div style="font-size:13.5px; font-weight:800; color:#FFFFFF; text-transform:uppercase; letter-spacing:0.5px;">
          🛒 Clienti GDO, Grossisti &amp; Industrie Assegnatarie
        </div>
        <button type="button" class="action-btn" onclick="openAddCustomerModal()" style="font-size:11.5px; padding:6px 12px; font-weight:700;">
          ➕ Aggiungi Cliente
        </button>
      </div>

      <div style="overflow-x:auto;">
        <table class="table" style="width:100%; font-size:13px;">
          <thead>
            <tr>
              <th>Cliente / Insegna</th>
              <th>Canale Commerciale</th>
              <th>Partita IVA</th>
              <th>Codice SDI</th>
              <th>Condizioni Pagamento</th>
              <th>Fatturato Annuo Stimato</th>
              <th>DDT Allegato</th>
              <th>Azioni</th>
            </tr>
          </thead>
          <tbody>
            ${fu.clientiPrincipali.map((c, idx) => `
              <tr>
                <td><strong style="color:#FFFFFF;">${c.nome}</strong></td>
                <td><span style="color:#38BDF8; font-weight:700;">${c.canale}</span></td>
                <td><code>${c.piva}</code></td>
                <td><span class="badge" style="background:rgba(255,255,255,0.06); color:#FFFFFF;">${c.sdi}</span></td>
                <td><span style="color:#94A3B8;">${c.pagamento}</span></td>
                <td><strong style="color:#FFFFFF;">${c.fatturatoAnnuo}</strong></td>
                <td><span class="badge b-green">${c.ddtAllegato ? '✅ Sì' : 'No'}</span></td>
                <td>
                  <button type="button" class="action-btn" onclick="deleteCustomer('${c.id}')" style="padding:4px 8px; font-size:11px; color:#FB7185;" title="Rimuovi Cliente">
                    🗑️
                  </button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// ========================================================
// SALVATAGGIO DEI DATI DA UI
// ========================================================
function saveAziendaFatturazioneFromUI() {
  const cp = getCompanyProfileObj();

  // 1. Salva dati Anagrafica se presenti nel DOM
  const elRagione = document.getElementById('af_ragioneSociale');
  if (elRagione) cp.ragioneSociale = elRagione.value.trim();
  const elForma = document.getElementById('af_formaGiuridica');
  if (elForma) cp.formaGiuridica = elForma.value.trim();
  const elPiva = document.getElementById('af_partitaIva');
  if (elPiva) cp.partitaIva = elPiva.value.trim();
  const elCf = document.getElementById('af_codiceFiscale');
  if (elCf) cp.codiceFiscale = elCf.value.trim();
  const elSdi = document.getElementById('af_codiceSdi');
  if (elSdi) cp.codiceSdi = elSdi.value.trim().toUpperCase();
  const elPec = document.getElementById('af_pec');
  if (elPec) cp.pec = elPec.value.trim();
  const elEmail = document.getElementById('af_email');
  if (elEmail) cp.email = elEmail.value.trim();
  const elTel = document.getElementById('af_telefono');
  if (elTel) cp.telefono = elTel.value.trim();
  const elInd = document.getElementById('af_indirizzo');
  if (elInd) cp.indirizzo = elInd.value.trim();
  const elCap = document.getElementById('af_cap');
  if (elCap) cp.cap = elCap.value.trim();
  const elComune = document.getElementById('af_comune');
  if (elComune) cp.comune = elComune.value.trim();
  const elProv = document.getElementById('af_provincia');
  if (elProv) cp.provincia = elProv.value.trim().toUpperCase();
  const elAteco = document.getElementById('af_ateco');
  if (elAteco) cp.ateco = elAteco.value.trim();
  const elRegime = document.getElementById('af_regimeFiscale');
  if (elRegime) cp.regimeFiscale = elRegime.value.trim();
  const elBanca = document.getElementById('af_banca');
  if (elBanca) cp.banca = elBanca.value.trim();
  const elIban = document.getElementById('af_iban');
  if (elIban) cp.iban = elIban.value.trim().toUpperCase();

  // 2. Salva dati Fatturazione Ingresso se presenti nel DOM
  const elFiCanale = document.getElementById('fi_canaleRicezione');
  if (elFiCanale) cp.fatturazioneIngresso.canaleRicezione = elFiCanale.value.trim();
  const elFiPag = document.getElementById('fi_pagamentoPredefinito');
  if (elFiPag) cp.fatturazioneIngresso.pagamentoPredefinito = elFiPag.value.trim();
  const elFiCentro = document.getElementById('fi_centroCostoAuto');
  if (elFiCentro) cp.fatturazioneIngresso.centroCostoAuto = (elFiCentro.value === 'true');

  // 3. Salva dati Fatturazione Uscita se presenti nel DOM
  const elFuSez = document.getElementById('fu_sezionale');
  if (elFuSez) cp.fatturazioneUscita.sezionale = elFuSez.value.trim();
  const elFuAliq = document.getElementById('fu_aliquotaPredefinita');
  if (elFuAliq) cp.fatturazioneUscita.aliquotaPredefinita = elFuAliq.value.trim();
  const elFuTerm = document.getElementById('fu_terminiDeperibili');
  if (elFuTerm) cp.fatturazioneUscita.terminiPagamentoDeperibili = elFuTerm.value.trim();
  const elFuDdt = document.getElementById('fu_allegatoDdt');
  if (elFuDdt) cp.fatturazioneUscita.allegatoDdtObbligatorio = (elFuDdt.value === 'true');

  saveCompanyProfileToStorage();
  renderAziendaFatturazioneSection();
  showToast('Dati della ragione sociale salvati con successo!');
}
window.saveAziendaFatturazioneFromUI = saveAziendaFatturazioneFromUI;

function deleteSupplier(id) {
  const cp = getCompanyProfileObj();
  cp.fatturazioneIngresso.fornitoriPrincipali = cp.fatturazioneIngresso.fornitoriPrincipali.filter(f => f.id !== id);
  saveCompanyProfileToStorage();
  renderAziendaFatturazioneSection();
  showToast('Fornitore rimosso.');
}
window.deleteSupplier = deleteSupplier;

function deleteCustomer(id) {
  const cp = getCompanyProfileObj();
  cp.fatturazioneUscita.clientiPrincipali = cp.fatturazioneUscita.clientiPrincipali.filter(c => c.id !== id);
  saveCompanyProfileToStorage();
  renderAziendaFatturazioneSection();
  showToast('Cliente rimosso.');
}
window.deleteCustomer = deleteCustomer;

function openAddSupplierModal() {
  const nome = prompt('Inserisci la ragione sociale del nuovo fornitore:');
  if (!nome || !nome.trim()) return;
  const categoria = prompt('Categoria acquisto (es. Sementi, Concimi, Imballaggi, Gasolio):', 'Imballaggi & Packaging') || 'Generale';
  const piva = prompt('Partita IVA del fornitore:', 'IT09876543210') || '';
  const sdi = prompt('Codice SDI del fornitore:', '0000000') || '0000000';
  const cp = getCompanyProfileObj();
  cp.fatturazioneIngresso.fornitoriPrincipali.push({
    id: 'f_' + Date.now(),
    nome: nome.trim(),
    categoria: categoria.trim(),
    piva: piva.trim(),
    sdi: sdi.trim().toUpperCase(),
    pagamento: 'Bonifico 30 gg',
    spesaAnnua: '€ 10.000',
    stato: 'Attivo'
  });
  saveCompanyProfileToStorage();
  renderAziendaFatturazioneSection();
  showToast(`Fornitore "${nome.trim()}" aggiunto!`);
}
window.openAddSupplierModal = openAddSupplierModal;

function openAddCustomerModal() {
  const nome = prompt('Inserisci la ragione sociale del nuovo cliente:');
  if (!nome || !nome.trim()) return;
  const canale = prompt('Canale commerciale (es. GDO, Grossista, Industria):', 'GDO (Grande Distribuzione)') || 'GDO';
  const piva = prompt('Partita IVA del cliente:', 'IT09876543210') || '';
  const sdi = prompt('Codice SDI del cliente:', 'M5UXCR1') || 'M5UXCR1';
  const cp = getCompanyProfileObj();
  cp.fatturazioneUscita.clientiPrincipali.push({
    id: 'c_' + Date.now(),
    nome: nome.trim(),
    canale: canale.trim(),
    piva: piva.trim(),
    sdi: sdi.trim().toUpperCase(),
    pagamento: '30 gg d.f. (Deperibili)',
    fatturatoAnnuo: '€ 50.000',
    ddtAllegato: true
  });
  saveCompanyProfileToStorage();
  renderAziendaFatturazioneSection();
  showToast(`Cliente "${nome.trim()}" aggiunto!`);
}
window.openAddCustomerModal = openAddCustomerModal;
