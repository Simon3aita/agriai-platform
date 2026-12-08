/**
 * AiGrario — Dashboard Titolare
 * Modulo: 16_setup_clienti.js
 * Descrizione: 🤝 Setup Azienda — Anagrafica Clienti (elenco, aggiunta, modifica, eliminazione)
 */

const CLIENTI_STORAGE_KEY = 'agri_clienti_anagrafica';

function _loadClientiFromStorage() {
  if (Array.isArray(window.clientiAnagrafica)) return window.clientiAnagrafica;
  try {
    const raw = localStorage.getItem(CLIENTI_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        window.clientiAnagrafica = parsed;
        return parsed;
      }
    }
  } catch (e) {}
  window.clientiAnagrafica = [];
  return window.clientiAnagrafica;
}

function getClientiAnagraficaList() {
  return _loadClientiFromStorage();
}
window.getClientiAnagraficaList = getClientiAnagraficaList;

function _saveClientiAnagraficaList(list) {
  window.clientiAnagrafica = Array.isArray(list) ? list : [];
  try {
    localStorage.setItem(CLIENTI_STORAGE_KEY, JSON.stringify(window.clientiAnagrafica));
  } catch (e) {}
  if (typeof saveHarvests === 'function') saveHarvests();
  updateClientiSetupBadge();
}

function updateClientiSetupBadge() {
  const badge = document.getElementById('setupBadge_clienti');
  if (!badge) return;
  const n = getClientiAnagraficaList().length;
  badge.textContent = n === 1 ? '1 cliente' : `${n} clienti`;
}
window.updateClientiSetupBadge = updateClientiSetupBadge;

function _escCliHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function _escCliJs(s) {
  return String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function renderClientiSetupSection() {
  const container = document.getElementById('clientiSetupContainer');
  if (!container) return;

  const list = getClientiAnagraficaList();
  const sorted = [...list].sort((a, b) =>
    String(a.nome || '').localeCompare(String(b.nome || ''), 'it', { sensitivity: 'base' })
  );
  const editId = String(window._editingClienteId || '').trim();
  const editObj = editId ? list.find(c => String(c.id) === editId) : null;

  updateClientiSetupBadge();

  const inputStyle = 'width:100%; box-sizing:border-box; background:#07130D; border:1px solid rgba(52,211,153,0.35); border-radius:9px; padding:9px 12px; color:#F8FAFC; font-size:13px; font-weight:700; outline:none;';
  const labelStyle = 'display:block; font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.5px; color:#94A3B8; margin-bottom:5px;';
  const thStyle = 'font-size:11px; font-weight:800; text-transform:uppercase; letter-spacing:0.6px; color:#94A3B8; padding:12px 14px; white-space:nowrap;';

  container.innerHTML = `
    <div style="display:flex; flex-direction:column; gap:18px;">
      <!-- Form Aggiungi / Modifica Cliente -->
      <div style="background:linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border:1.5px solid rgba(52,211,153,0.28); border-radius:14px; padding:18px 20px; box-shadow:0 8px 24px rgba(0,0,0,0.32);">
        <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:14px;">
          <div style="font-size:15px; font-weight:900; color:#F8FAFC;">
            ${editObj ? '✏️ Modifica Cliente' : '➕ Aggiungi Nuovo Cliente'}
          </div>
          ${editObj ? `
            <button type="button" onclick="cancelEditCliente()"
              style="background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.16); color:#CBD5E1; border-radius:8px; padding:5px 12px; font-size:12px; font-weight:800; cursor:pointer;">
              Annulla modifica
            </button>
          ` : ''}
        </div>

        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(210px, 1fr)); gap:12px;">
          <div>
            <label style="${labelStyle}">Ragione Sociale / Nome Cliente *</label>
            <input type="text" id="cliInputNome" value="${_escCliHtml(editObj ? editObj.nome : '')}" placeholder="Es. Ortofrutta Bianchi S.r.l." style="${inputStyle}">
          </div>
          <div>
            <label style="${labelStyle}">P.IVA / Codice Fiscale</label>
            <input type="text" id="cliInputPiva" value="${_escCliHtml(editObj ? editObj.piva : '')}" placeholder="Es. IT01234567890" style="${inputStyle}">
          </div>
          <div>
            <label style="${labelStyle}">Referente</label>
            <input type="text" id="cliInputReferente" value="${_escCliHtml(editObj ? editObj.referente : '')}" placeholder="Es. Marco Bianchi" style="${inputStyle}">
          </div>
          <div>
            <label style="${labelStyle}">Telefono</label>
            <input type="tel" id="cliInputTelefono" value="${_escCliHtml(editObj ? editObj.telefono : '')}" placeholder="Es. +39 333 1234567" style="${inputStyle}">
          </div>
          <div>
            <label style="${labelStyle}">Email</label>
            <input type="email" id="cliInputEmail" value="${_escCliHtml(editObj ? editObj.email : '')}" placeholder="Es. ordini@cliente.it" style="${inputStyle}">
          </div>
          <div>
            <label style="${labelStyle}">Indirizzo / Via</label>
            <input type="text" id="cliInputIndirizzo" value="${_escCliHtml(editObj ? editObj.indirizzo : '')}" placeholder="Es. Via Roma 10" style="${inputStyle}">
          </div>
          <div>
            <label style="${labelStyle}">Città</label>
            <input type="text" id="cliInputCitta" value="${_escCliHtml(editObj ? editObj.citta : '')}" placeholder="Es. Battipaglia (SA)" style="${inputStyle}">
          </div>
          <div>
            <label style="${labelStyle}">CAP</label>
            <input type="text" id="cliInputCap" value="${_escCliHtml(editObj ? editObj.cap : '')}" placeholder="Es. 84091" maxlength="10" style="${inputStyle}">
          </div>
        </div>

        <div style="margin-top:14px; padding-top:12px; border-top:1px solid rgba(52,211,153,0.16);">
          <div style="font-size:11.5px; font-weight:850; text-transform:uppercase; letter-spacing:0.6px; color:#34D399; margin-bottom:10px;">
            🧾 Dati di Fatturazione
          </div>
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(210px, 1fr)); gap:12px; align-items:end;">
            <div>
              <label style="${labelStyle}">Codice Univoco (SDI)</label>
              <input type="text" id="cliInputSdi" value="${_escCliHtml(editObj ? editObj.sdi : '')}" placeholder="Es. M5UXCR1" maxlength="10" style="${inputStyle} text-transform:uppercase;">
            </div>
            <div>
              <label style="${labelStyle}">PEC Fatturazione</label>
              <input type="email" id="cliInputPec" value="${_escCliHtml(editObj ? editObj.pec : '')}" placeholder="Es. amministrazione@pec.cliente.it" style="${inputStyle}">
            </div>
            <div>
              <label style="${labelStyle}">IBAN / Banca</label>
              <input type="text" id="cliInputIban" value="${_escCliHtml(editObj ? editObj.iban : '')}" placeholder="Es. IT60X0542811101000000123456" style="${inputStyle}">
            </div>
            <div style="display:flex; justify-content:flex-end;">
              <button type="button" onclick="saveClienteFromSetupForm()"
                style="width:100%; background:linear-gradient(135deg, #10B981 0%, #059669 100%); border:none; color:#042014; border-radius:10px; padding:10px 22px; font-size:13.5px; font-weight:900; cursor:pointer; white-space:nowrap; box-shadow:0 4px 14px rgba(16,185,129,0.32);">
                ${editObj ? '💾 Salva Modifiche' : '✓ Aggiungi Cliente'}
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Tabella Elenco Clienti -->
      <div style="background:linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border:1.5px solid rgba(52,211,153,0.25); border-radius:14px; overflow-x:auto; box-shadow:0 8px 24px rgba(0,0,0,0.35);">
        <table style="width:100%; border-collapse:collapse; min-width:760px; text-align:left;">
          <thead>
            <tr style="background:rgba(0,0,0,0.35); border-bottom:1px solid rgba(52,211,153,0.22);">
              <th style="${thStyle}">Cliente</th>
              <th style="${thStyle}">Fatturazione (P.IVA / SDI / PEC)</th>
              <th style="${thStyle}">Referente &amp; Contatti</th>
              <th style="${thStyle}">Indirizzo &amp; Città</th>
              <th style="${thStyle} text-align:right;">Azioni</th>
            </tr>
          </thead>
          <tbody>
            ${sorted.length === 0 ? `
              <tr>
                <td colspan="5" style="padding:30px 16px; text-align:center; color:#94A3B8; font-size:13px;">
                  Nessun cliente registrato. Aggiungi il primo cliente dal modulo qui sopra.
                </td>
              </tr>
            ` : sorted.map(c => {
              const addrParts = [c.indirizzo, [c.cap, c.citta].filter(Boolean).join(' ')].filter(Boolean);
              return `
              <tr style="border-bottom:1px solid rgba(255,255,255,0.06);">
                <td style="padding:13px 14px;">
                  <div style="font-size:14px; font-weight:850; color:#F8FAFC;">🏢 ${_escCliHtml(c.nome)}</div>
                </td>
                <td style="padding:13px 14px; font-size:12px; color:#CBD5E1;">
                  ${c.piva ? `<div style="font-weight:800; color:#E2E8F0;">P.IVA: ${_escCliHtml(c.piva)}</div>` : ''}
                  ${c.sdi ? `<div style="color:#34D399; font-weight:750;">SDI: ${_escCliHtml(c.sdi)}</div>` : ''}
                  ${c.pec ? `<div style="font-size:11.5px; color:#94A3B8;">PEC: ${_escCliHtml(c.pec)}</div>` : ''}
                  ${c.iban ? `<div style="font-size:11px; color:#94A3B8;">IBAN: ${_escCliHtml(c.iban)}</div>` : ''}
                  ${!c.piva && !c.sdi && !c.pec && !c.iban ? '<span style="color:#64748B;">—</span>' : ''}
                </td>
                <td style="padding:13px 14px; font-size:12.5px; color:#CBD5E1;">
                  ${c.referente ? `<div style="font-weight:800; color:#E2E8F0;">👤 ${_escCliHtml(c.referente)}</div>` : ''}
                  <div style="font-size:11.5px; color:#94A3B8; margin-top:2px;">
                    ${c.telefono ? `📞 ${_escCliHtml(c.telefono)}` : ''}${c.telefono && c.email ? ' • ' : ''}${c.email ? `✉️ ${_escCliHtml(c.email)}` : ''}${!c.referente && !c.telefono && !c.email ? '<span style="color:#64748B;">—</span>' : ''}
                  </div>
                </td>
                <td style="padding:13px 14px; font-size:12.5px; color:#CBD5E1;">
                  ${addrParts.length > 0 ? `📍 ${_escCliHtml(addrParts.join(' — '))}` : '<span style="color:#64748B;">—</span>'}
                </td>
                <td style="padding:13px 14px; text-align:right; white-space:nowrap;">
                  <button type="button" onclick="editClienteFromSetup('${_escCliJs(c.id)}')" title="Modifica cliente"
                    style="background:rgba(52,211,153,0.14); border:1px solid rgba(52,211,153,0.35); color:#34D399; border-radius:7px; padding:5px 9px; font-size:12px; font-weight:800; cursor:pointer; margin-right:6px;">✏️</button>
                  <button type="button" onclick="deleteClienteFromSetup('${_escCliJs(c.id)}')" title="Elimina cliente"
                    style="background:rgba(239,68,68,0.12); border:1px solid rgba(239,68,68,0.32); color:#F87171; border-radius:7px; padding:5px 9px; font-size:12px; font-weight:800; cursor:pointer;">🗑️</button>
                </td>
              </tr>
            `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
}
window.renderClientiSetupSection = renderClientiSetupSection;

function saveClienteFromSetupForm() {
  const nome = (document.getElementById('cliInputNome')?.value || '').trim();
  const piva = (document.getElementById('cliInputPiva')?.value || '').trim();
  const referente = (document.getElementById('cliInputReferente')?.value || '').trim();
  const telefono = (document.getElementById('cliInputTelefono')?.value || '').trim();
  const email = (document.getElementById('cliInputEmail')?.value || '').trim();
  const indirizzo = (document.getElementById('cliInputIndirizzo')?.value || '').trim();
  const citta = (document.getElementById('cliInputCitta')?.value || '').trim();
  const cap = (document.getElementById('cliInputCap')?.value || '').trim();
  const sdi = (document.getElementById('cliInputSdi')?.value || '').trim().toUpperCase();
  const pec = (document.getElementById('cliInputPec')?.value || '').trim();
  const iban = (document.getElementById('cliInputIban')?.value || '').trim().toUpperCase();

  if (!nome) {
    alert('Inserisci la Ragione Sociale o il Nome del cliente.');
    return;
  }

  const list = [...getClientiAnagraficaList()];
  const editId = String(window._editingClienteId || '').trim();

  if (editId) {
    const idx = list.findIndex(c => String(c.id) === editId);
    if (idx !== -1) {
      list[idx] = { ...list[idx], nome, piva, referente, telefono, email, indirizzo, citta, cap, sdi, pec, iban };
    }
    window._editingClienteId = '';
  } else {
    list.push({
      id: 'cli_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      nome,
      piva,
      referente,
      telefono,
      email,
      indirizzo,
      citta,
      cap,
      sdi,
      pec,
      iban
    });
  }

  _saveClientiAnagraficaList(list);
  renderClientiSetupSection();
  if (typeof showToast === 'function') {
    showToast(editId ? `✅ Cliente "${nome}" aggiornato!` : `✅ Cliente "${nome}" aggiunto!`);
  }
}
window.saveClienteFromSetupForm = saveClienteFromSetupForm;

function editClienteFromSetup(id) {
  window._editingClienteId = String(id || '');
  renderClientiSetupSection();
  const inp = document.getElementById('cliInputNome');
  if (inp) { inp.focus(); inp.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
}
window.editClienteFromSetup = editClienteFromSetup;

function cancelEditCliente() {
  window._editingClienteId = '';
  renderClientiSetupSection();
}
window.cancelEditCliente = cancelEditCliente;

function deleteClienteFromSetup(id) {
  const list = getClientiAnagraficaList();
  const target = list.find(c => String(c.id) === String(id));
  if (!target) return;
  if (!confirm(`Vuoi eliminare il cliente "${target.nome}" dall'anagrafica?`)) return;
  const next = list.filter(c => String(c.id) !== String(id));
  if (String(window._editingClienteId || '') === String(id)) window._editingClienteId = '';
  _saveClientiAnagraficaList(next);
  renderClientiSetupSection();
  if (typeof showToast === 'function') showToast(`🗑️ Cliente "${target.nome}" eliminato.`);
}
window.deleteClienteFromSetup = deleteClienteFromSetup;

// Inizializzazione badge al caricamento
setTimeout(updateClientiSetupBadge, 300);
