/**
 * AgriAi — Dashboard Titolare
 * Modulo: 09_telegram_setup.js
 * Descrizione: Gestione e configurazione dei 4 Bot Telegram dedicati per l'Azienda +
 *              Collegamento account Telegram del Titolare e Invio Inviti ai Contatti:
 *              1. 🌾 Bot Campo & Raccolta (Capisquadra / Operai)
 *              2. 📦 Bot Magazzino & Celle Frigorifere (Bilancia & Stoccaggio)
 *              3. 💼 Bot Reparto Commerciale & Ordini (Vendite & Picking)
 *              4. 👑 Bot Titolare & Direzione (Supervisione, Alert & Report Serale)
 */

if (!window.telegramBots) {
  window.telegramBots = {
    ownerTelegram: '',
    botCampo: { name: '', token: '', chatId: '', active: false },
    botMagazzino: { name: '', token: '', chatId: '', active: false },
    botCommerciale: { name: '', token: '', chatId: '', active: false },
    botTitolare: { name: '', token: '', chatId: '', active: false }
  };
}

const BOT_ROLE_META = {
  botCampo: {
    label: '1. Canale Campo & Raccolta',
    shortLabel: 'Canale Campo & Raccolta',
    icon: '🌾',
    reparto: 'campo',
    defaultInvite: (azienda, botHandle) =>
      `Ciao! Ti invito ad attivare il canale Telegram "${botHandle}" di ${azienda} per inviare i carichi e le note vocali dalla raccolta nei campi. Apri il link qui sotto e premi AVVIA:`
  },
  botMagazzino: {
    label: '2. Canale Magazzino & Celle Frigo',
    shortLabel: 'Canale Magazzino & Celle Frigo',
    icon: '📦',
    reparto: 'magazzino',
    defaultInvite: (azienda, botHandle) =>
      `Ciao! Ti invito ad attivare il canale Telegram "${botHandle}" di ${azienda} per la gestione di bilancia, pesate e celle frigorifere. Apri il link qui sotto e premi AVVIA:`
  },
  botCommerciale: {
    label: '3. Canale Reparto Commerciale & Ordini',
    shortLabel: 'Canale Commerciale & Ordini',
    icon: '💼',
    reparto: 'commerciale',
    defaultInvite: (azienda, botHandle) =>
      `Ciao! Ti invito ad attivare il canale Telegram "${botHandle}" di ${azienda} per ordini B2B e spedizioni. Apri il link qui sotto e premi AVVIA:`
  },
  botTitolare: {
    label: '4. Canale Titolare & Direzione',
    shortLabel: 'Canale Titolare & Direzione',
    icon: '👑',
    reparto: 'direzione',
    defaultInvite: (azienda, botHandle) =>
      `Ciao! Ti invito ad attivare il canale Telegram "${botHandle}" di ${azienda} per report direzionali e supervisione. Apri il link qui sotto e premi AVVIA:`
  }
};

function _escapeAttrTg(val) {
  return String(val || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function _cleanTgHandle(raw) {
  return String(raw || '').trim().replace(/^https?:\/\/(www\.)?t\.me\//i, '').replace(/^@+/, '').split('?')[0].replace(/\/.*$/, '').trim();
}

function _getCompanyDisplayName() {
  const subtitleEl = document.getElementById('sidebarCompanySubtitle');
  if (subtitleEl && subtitleEl.textContent.trim()) {
    return subtitleEl.textContent.trim();
  }
  return 'AgriAi';
}

function _getBotHandleForRole(roleKey) {
  const inputEl = document.getElementById('tg_name_' + roleKey);
  const raw = inputEl ? inputEl.value : (window.telegramBots?.[roleKey]?.name || '');
  return _cleanTgHandle(raw);
}

function _getBotInviteUrl(roleKey, startPayload = 'attiva') {
  const handle = _getBotHandleForRole(roleKey);
  if (!handle) return '';
  return `https://t.me/${handle}?start=${encodeURIComponent(startPayload)}`;
}

function _copyTextToClipboard(text, successMsg) {
  const finish = () => {
    if (typeof showToast === 'function') {
      showToast(successMsg || 'Copiato negli appunti!');
    } else {
      alert(successMsg || 'Copiato negli appunti!');
    }
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(finish).catch(() => {
      _fallbackCopy(text);
      finish();
    });
  } else {
    _fallbackCopy(text);
    finish();
  }
}

function _fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); } catch (e) {}
  document.body.removeChild(ta);
}

function updateTelegramBadge() {
  const badge = document.getElementById('setupBadge_telegram');
  if (!badge) return;
  const tb = window.telegramBots || {};
  let count = 0;
  ['botCampo', 'botMagazzino', 'botCommerciale', 'botTitolare'].forEach(k => {
    if (tb[k] && tb[k].token && tb[k].token.trim().length > 10) count++;
  });
  if (count === 4) {
    badge.textContent = '4/4 Canali Attivi';
    badge.style.background = 'rgba(16, 185, 129, 0.2)';
    badge.style.color = '#34D399';
  } else if (count > 0) {
    badge.textContent = `${count}/4 Canali Configurati`;
    badge.style.background = 'rgba(245, 158, 11, 0.2)';
    badge.style.color = '#FBBF24';
  } else {
    badge.textContent = '0/4 Canali Configurati';
    badge.style.background = 'rgba(56, 189, 248, 0.18)';
    badge.style.color = '#38BDF8';
  }
}

function _getPersonaleForInvites() {
  if (Array.isArray(window.personale) && window.personale.length > 0) {
    return window.personale;
  }
  try {
    const saved = localStorage.getItem('agri_personale');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {}
  return [];
}

function _getRoleKeyByReparto(reparto) {
  if (reparto === 'magazzino') return 'botMagazzino';
  if (reparto === 'commerciale' || reparto === 'spedizioni') return 'botCommerciale';
  return 'botCampo';
}

function _renderBotInviteBar(roleKey) {
  return `
    <div style="display:grid; grid-template-columns: 1fr auto; gap:8px; margin-top:8px;">
      <button type="button" onclick="inviaInvitoTelegramBot('${roleKey}')"
        title="Apre il tuo Telegram con la lista dei tuoi contatti per inviare l'invito di attivazione"
        style="background:linear-gradient(135deg, rgba(14,165,233,0.22) 0%, rgba(2,132,199,0.34) 100%); border:1px solid rgba(56,189,248,0.5); color:#E0F2FE; font-weight:800; font-size:12px; padding:8px 12px; border-radius:8px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:6px; transition:all 0.2s ease;"
        onmouseenter="this.style.background='rgba(14,165,233,0.4)'; this.style.borderColor='#38BDF8';"
        onmouseleave="this.style.background='linear-gradient(135deg, rgba(14,165,233,0.22) 0%, rgba(2,132,199,0.34) 100%)'; this.style.borderColor='rgba(56,189,248,0.5)';"
      >
        <span>✈️</span>
        <span>Invita Contatti Telegram</span>
      </button>
      <button type="button" onclick="copiaLinkInvitoBot('${roleKey}')"
        title="Copia il link diretto di attivazione del Bot"
        style="background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.16); color:#CBD5E1; font-weight:700; font-size:12px; padding:8px 11px; border-radius:8px; cursor:pointer; display:inline-flex; align-items:center; gap:5px; transition:all 0.2s ease;"
        onmouseenter="this.style.background='rgba(255,255,255,0.14)'; this.style.color='white';"
        onmouseleave="this.style.background='rgba(255,255,255,0.06)'; this.style.color='#CBD5E1';"
      >
        <span>📋</span>
        <span>Copia Link</span>
      </button>
    </div>
  `;
}

function renderTelegramSetupSection() {
  const container = document.getElementById('telegramSetupContainer');
  if (!container) return;

  const tb = window.telegramBots || {
    ownerTelegram: '',
    botCampo: {}, botMagazzino: {}, botCommerciale: {}, botTitolare: {}
  };

  const ownerHandle = _cleanTgHandle(tb.ownerTelegram || '');

  const getStatusBadge = (token) => {
    const isSet = token && token.trim().length > 10;
    return isSet 
      ? `<span style="font-size:11px; padding:3px 9px; border-radius:6px; background:rgba(16,185,129,0.2); color:#34D399; font-weight:700; border:1px solid rgba(16,185,129,0.4);">🟢 ATTIVO</span>`
      : `<span style="font-size:11px; padding:3px 9px; border-radius:6px; background:rgba(148,163,184,0.15); color:#94A3B8; font-weight:600; border:1px solid rgba(148,163,184,0.3);">⚪ IN ATTESA DI TOKEN</span>`;
  };

  container.innerHTML = `
    <!-- Header informativo e pulsanti principali -->
    <div class="card" style="margin-bottom:20px; background:linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border:1px solid var(--border);">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:16px;">
        <div>
          <h3 style="color:#38BDF8; display:flex; align-items:center; gap:10px; margin-bottom:6px; font-size:18px;">
            🤖 Configurazione 4 Canali Telegram per Ruolo
          </h3>
          <p style="font-size:13px; color:#94A3B8; line-height:1.5; max-width:750px;">
            Ogni reparto dell'azienda dispone di un canale dedicato per garantire sicurezza, riservatezza dei dati e facilità d'uso. Inserisci i token generati con <strong>@BotFather</strong> su Telegram per attivarli.
          </p>
        </div>
        <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
          <button type="button" id="btnOpenTelegramInvitesPopup" onclick="apriPopupInvitiTelegram()"
            style="padding:10px 18px; font-size:13.5px; font-weight:800; color:white; background:linear-gradient(135deg, #0EA5E9 0%, #0284C7 100%); border:1px solid #38BDF8; border-radius:10px; cursor:pointer; display:inline-flex; align-items:center; gap:8px; box-shadow:0 4px 14px rgba(14,165,233,0.32); transition:all 0.2s ease;"
            onmouseenter="this.style.filter='brightness(1.1)'; this.style.transform='translateY(-1px)';"
            onmouseleave="this.style.filter='none'; this.style.transform='translateY(0)';"
          >
            <span>✈️</span>
            <span>Il tuo Telegram &amp; Inviti</span>
            ${ownerHandle ? `<span id="headerOwnerTgPill" style="font-size:10.5px; background:rgba(6,20,13,0.45); color:#A7F3D0; border:1px solid rgba(52,211,153,0.45); padding:2px 7px; border-radius:6px; font-weight:800;">@${_escapeAttrTg(ownerHandle)}</span>` : `<span id="headerOwnerTgPill" style="display:none;"></span>`}
          </button>
          <button class="btn-save-main" onclick="saveTelegramBotsConfig()" style="padding:10px 20px; font-size:14px; background:#10B981;">
            💾 Salva Configurazione Canali
          </button>
        </div>
      </div>
    </div>

    <!-- Griglia dei 4 Canali -->
    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(420px, 1fr)); gap:20px; margin-bottom:25px;">
      
      <!-- CANALE 1: CAMPO & RACCOLTA -->
      <div class="card" style="border:1.5px solid rgba(16,185,129,0.3); background:#0E261B; border-radius:14px; padding:22px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; border-bottom:1px solid rgba(255,255,255,0.08); padding-bottom:12px;">
          <div style="display:flex; align-items:center; gap:12px;">
            <div style="font-size:26px; width:44px; height:44px; background:rgba(16,185,129,0.15); border-radius:10px; display:flex; align-items:center; justify-content:center;">🌾</div>
            <div>
              <h4 style="font-size:16px; color:#F8FAFC; margin-bottom:2px;">1. Canale Campo &amp; Raccolta</h4>
              <span style="font-size:11.5px; color:#94A3B8;">Capisquadra e braccianti nei filari</span>
            </div>
          </div>
          <div id="status_botCampo">${getStatusBadge(tb.botCampo?.token)}</div>
        </div>

        <div class="form-group" style="margin-bottom:12px;">
          <label style="font-size:12px; color:#94A3B8; display:block; margin-bottom:5px;">Nome o Username Canale (es. @Rossi_Campo_Bot)</label>
          <input type="text" id="tg_name_botCampo" oninput="aggiornaAnteprimaInvitoTelegram()" value="${_escapeAttrTg(tb.botCampo?.name || '')}" placeholder="@NomeAzienda_Campo_Bot" style="width:100%; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13px;">
        </div>

        <div class="form-group" style="margin-bottom:12px;">
          <label style="font-size:12px; color:#94A3B8; display:block; margin-bottom:5px;">Token HTTP API (da @BotFather)</label>
          <input type="password" id="tg_token_botCampo" value="${_escapeAttrTg(tb.botCampo?.token || '')}" placeholder="123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ..." style="width:100%; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13px;">
        </div>

        <div class="form-group" style="margin-bottom:6px;">
          <label style="font-size:12px; color:#94A3B8; display:block; margin-bottom:5px;">Chat ID o Gruppo Telegram Autorizzato (Opzionale)</label>
          <input type="text" id="tg_chat_botCampo" value="${_escapeAttrTg(tb.botCampo?.chatId || '')}" placeholder="es. -100123456789 oppure ID utente" style="width:100%; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13px;">
        </div>

        <button type="button" onclick="attivaWebhookBot('botCampo')" style="margin-top:12px; width:100%; background:rgba(16,185,129,0.15); border:1px solid rgba(16,185,129,0.4); color:#34D399; font-weight:700; font-size:12.5px; padding:8px 12px; border-radius:8px; cursor:pointer;">
          🔗 Attiva Webhook Telegram (Ascolto Vocale)
        </button>
        ${_renderBotInviteBar('botCampo')}
      </div>

      <!-- CANALE 2: MAGAZZINO, BILANCIA & CELLE FRIGO -->
      <div class="card" style="border:1.5px solid rgba(245,158,11,0.3); background:#0E261B; border-radius:14px; padding:22px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; border-bottom:1px solid rgba(255,255,255,0.08); padding-bottom:12px;">
          <div style="display:flex; align-items:center; gap:12px;">
            <div style="font-size:26px; width:44px; height:44px; background:rgba(245,158,11,0.15); border-radius:10px; display:flex; align-items:center; justify-content:center;">📦</div>
            <div>
              <h4 style="font-size:16px; color:#F8FAFC; margin-bottom:2px;">2. Canale Magazzino &amp; Celle Frigo</h4>
              <span style="font-size:11.5px; color:#94A3B8;">Magazziniere, bilancia pesatura e carrellisti</span>
            </div>
          </div>
          <div id="status_botMagazzino">${getStatusBadge(tb.botMagazzino?.token)}</div>
        </div>

        <div class="form-group" style="margin-bottom:12px;">
          <label style="font-size:12px; color:#94A3B8; display:block; margin-bottom:5px;">Nome o Username Canale (es. @Rossi_Magazzino_Bot)</label>
          <input type="text" id="tg_name_botMagazzino" oninput="aggiornaAnteprimaInvitoTelegram()" value="${_escapeAttrTg(tb.botMagazzino?.name || '')}" placeholder="@NomeAzienda_Magazzino_Bot" style="width:100%; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13px;">
        </div>

        <div class="form-group" style="margin-bottom:12px;">
          <label style="font-size:12px; color:#94A3B8; display:block; margin-bottom:5px;">Token HTTP API (da @BotFather)</label>
          <input type="password" id="tg_token_botMagazzino" value="${_escapeAttrTg(tb.botMagazzino?.token || '')}" placeholder="123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ..." style="width:100%; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13px;">
        </div>

        <div class="form-group" style="margin-bottom:6px;">
          <label style="font-size:12px; color:#94A3B8; display:block; margin-bottom:5px;">Chat ID o Gruppo Magazzino Autorizzato</label>
          <input type="text" id="tg_chat_botMagazzino" value="${_escapeAttrTg(tb.botMagazzino?.chatId || '')}" placeholder="es. -100987654321" style="width:100%; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13px;">
        </div>

        <button type="button" onclick="attivaWebhookBot('botMagazzino')" style="margin-top:12px; width:100%; background:rgba(245,158,11,0.15); border:1px solid rgba(245,158,11,0.4); color:#FBBF24; font-weight:700; font-size:12.5px; padding:8px 12px; border-radius:8px; cursor:pointer;">
          🔗 Attiva Webhook Telegram (Ascolto Magazzino)
        </button>
        ${_renderBotInviteBar('botMagazzino')}
      </div>

      <!-- CANALE 3: REPARTO COMMERCIALE & ORDINI -->
      <div class="card" style="border:1.5px solid rgba(56,189,248,0.3); background:#0E261B; border-radius:14px; padding:22px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; border-bottom:1px solid rgba(255,255,255,0.08); padding-bottom:12px;">
          <div style="display:flex; align-items:center; gap:12px;">
            <div style="font-size:26px; width:44px; height:44px; background:rgba(56,189,248,0.15); border-radius:10px; display:flex; align-items:center; justify-content:center;">💼</div>
            <div>
              <h4 style="font-size:16px; color:#F8FAFC; margin-bottom:2px;">3. Canale Reparto Commerciale &amp; Ordini</h4>
              <span style="font-size:11.5px; color:#94A3B8;">Ufficio vendite, commerciali e ordini clienti B2B</span>
            </div>
          </div>
          <div id="status_botCommerciale">${getStatusBadge(tb.botCommerciale?.token)}</div>
        </div>

        <div class="form-group" style="margin-bottom:12px;">
          <label style="font-size:12px; color:#94A3B8; display:block; margin-bottom:5px;">Nome o Username Canale (es. @Rossi_Commerciale_Bot)</label>
          <input type="text" id="tg_name_botCommerciale" oninput="aggiornaAnteprimaInvitoTelegram()" value="${_escapeAttrTg(tb.botCommerciale?.name || '')}" placeholder="@NomeAzienda_Commerciale_Bot" style="width:100%; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13px;">
        </div>

        <div class="form-group" style="margin-bottom:12px;">
          <label style="font-size:12px; color:#94A3B8; display:block; margin-bottom:5px;">Token HTTP API (da @BotFather)</label>
          <input type="password" id="tg_token_botCommerciale" value="${_escapeAttrTg(tb.botCommerciale?.token || '')}" placeholder="123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ..." style="width:100%; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13px;">
        </div>

        <div class="form-group" style="margin-bottom:6px;">
          <label style="font-size:12px; color:#94A3B8; display:block; margin-bottom:5px;">Chat ID Canale / Gruppo Ordini B2B</label>
          <input type="text" id="tg_chat_botCommerciale" value="${_escapeAttrTg(tb.botCommerciale?.chatId || '')}" placeholder="es. -100555666777" style="width:100%; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13px;">
        </div>

        <button type="button" onclick="attivaWebhookBot('botCommerciale')" style="margin-top:12px; width:100%; background:rgba(56,189,248,0.15); border:1px solid rgba(56,189,248,0.4); color:#38BDF8; font-weight:700; font-size:12.5px; padding:8px 12px; border-radius:8px; cursor:pointer;">
          🔗 Attiva Webhook Telegram (Ascolto Commerciale)
        </button>
        ${_renderBotInviteBar('botCommerciale')}
      </div>

      <!-- CANALE 4: TITOLARE & DIREZIONE -->
      <div class="card" style="border:1.5px solid rgba(167,139,250,0.3); background:#0E261B; border-radius:14px; padding:22px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; border-bottom:1px solid rgba(255,255,255,0.08); padding-bottom:12px;">
          <div style="display:flex; align-items:center; gap:12px;">
            <div style="font-size:26px; width:44px; height:44px; background:rgba(167,139,250,0.15); border-radius:10px; display:flex; align-items:center; justify-content:center;">👑</div>
            <div>
              <h4 style="font-size:16px; color:#F8FAFC; margin-bottom:2px;">4. Canale Titolare &amp; Direzione</h4>
              <span style="font-size:11.5px; color:#94A3B8;">Supervisione, alert anomalie e report serale ore 20:00</span>
            </div>
          </div>
          <div id="status_botTitolare">${getStatusBadge(tb.botTitolare?.token)}</div>
        </div>

        <div class="form-group" style="margin-bottom:12px;">
          <label style="font-size:12px; color:#94A3B8; display:block; margin-bottom:5px;">Nome o Username Canale (es. @Rossi_Direzione_Bot)</label>
          <input type="text" id="tg_name_botTitolare" oninput="aggiornaAnteprimaInvitoTelegram()" value="${_escapeAttrTg(tb.botTitolare?.name || '')}" placeholder="@NomeAzienda_Direzione_Bot" style="width:100%; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13px;">
        </div>

        <div class="form-group" style="margin-bottom:12px;">
          <label style="font-size:12px; color:#94A3B8; display:block; margin-bottom:5px;">Token HTTP API (da @BotFather)</label>
          <input type="password" id="tg_token_botTitolare" value="${_escapeAttrTg(tb.botTitolare?.token || '')}" placeholder="123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ..." style="width:100%; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13px;">
        </div>

        <div class="form-group" style="margin-bottom:6px;">
          <label style="font-size:12px; color:#94A3B8; display:block; margin-bottom:5px;">Chat ID Personale del Titolare (per ricevere report e alert)</label>
          <input type="text" id="tg_chat_botTitolare" value="${_escapeAttrTg(tb.botTitolare?.chatId || '')}" placeholder="es. 123456789 (il tuo ID utente Telegram)" style="width:100%; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13px;">
        </div>

        <button type="button" onclick="attivaWebhookBot('botTitolare')" style="margin-top:12px; width:100%; background:rgba(167,139,250,0.15); border:1px solid rgba(167,139,250,0.4); color:#C084FC; font-weight:700; font-size:12.5px; padding:8px 12px; border-radius:8px; cursor:pointer;">
          🔗 Attiva Webhook Telegram (Ascolto Direzione)
        </button>
        ${_renderBotInviteBar('botTitolare')}
      </div>

    </div>

    <!-- Mini-Guida per BotFather -->
    <div class="card" style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.08); padding:20px; border-radius:12px;">
      <h4 style="color:#F8FAFC; font-size:14px; margin-bottom:8px; display:flex; align-items:center; gap:8px;">
        💡 Come creare i canali su Telegram in 1 minuto:
      </h4>
      <ol style="margin-left:20px; font-size:12.5px; color:#94A3B8; line-height:1.6;">
        <li>Apri Telegram e cerca l'utente ufficiale <code>@BotFather</code>.</li>
        <li>Invia il comando <code>/newbot</code> e segui le istruzioni scegliendo il nome (es. <em>Rossi Campo Bot</em>) e lo username che termina con <em>_bot</em>.</li>
        <li>Copia la stringa del <strong>Token HTTP API</strong> generata da BotFather e incollala nella casella corrispondente qui sopra.</li>
        <li>Clicca sul pulsante <strong>💾 Salva Configurazione Canali</strong> in alto a destra e poi usa <strong>✈️ Invita Contatti Telegram</strong> per invitare subito i tuoi collaboratori!</li>
      </ol>
    </div>
  `;

  updateTelegramBadge();
}

function apriPopupInvitiTelegram(preselectRoleKey) {
  // Rimuove eventuale modale precedente
  const existing = document.getElementById('telegramInvitesPopupModal');
  if (existing) existing.remove();

  const tb = window.telegramBots || {
    ownerTelegram: '',
    botCampo: {}, botMagazzino: {}, botCommerciale: {}, botTitolare: {}
  };

  const ownerHandle = _cleanTgHandle(tb.ownerTelegram || '');
  const companyName = _getCompanyDisplayName();
  const roleKeys = ['botCampo', 'botMagazzino', 'botCommerciale', 'botTitolare'];
  const defaultRoleKey = (preselectRoleKey && BOT_ROLE_META[preselectRoleKey])
    ? preselectRoleKey
    : (roleKeys.find(k => _getBotHandleForRole(k)) || 'botCampo');
  const defaultHandle = _getBotHandleForRole(defaultRoleKey);
  const defaultLink = defaultHandle ? `https://t.me/${defaultHandle}?start=attiva` : '';
  const defaultMsg = BOT_ROLE_META[defaultRoleKey].defaultInvite(
    companyName,
    defaultHandle ? '@' + defaultHandle : BOT_ROLE_META[defaultRoleKey].shortLabel
  );

  const personaleList = _getPersonaleForInvites();
  const pendingStaff = personaleList.filter(p => !(p.telegramChatId || p.chatId));
  const connectedStaffCount = personaleList.length - pendingStaff.length;

  const overlay = document.createElement('div');
  overlay.id = 'telegramInvitesPopupModal';
  overlay.style.cssText = 'position:fixed; inset:0; z-index:9999; background:rgba(2, 12, 8, 0.78); backdrop-filter:blur(6px); display:flex; align-items:center; justify-content:center; padding:20px; overflow-y:auto; animation:fadeIn 0.18s ease;';
  overlay.onclick = (e) => {
    if (e.target === overlay) chiudiPopupInvitiTelegram();
  };

  overlay.innerHTML = `
    <div style="width:100%; max-width:980px; max-height:92vh; overflow-y:auto; background:linear-gradient(145deg, #071923 0%, #0A2229 55%, #0B251B 100%); border:1.5px solid rgba(56,189,248,0.45); border-radius:16px; padding:24px; box-shadow:0 24px 64px rgba(0,0,0,0.65); position:relative;">
      <!-- Header Pop-up -->
      <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; margin-bottom:18px; border-bottom:1px solid rgba(56,189,248,0.2); padding-bottom:14px;">
        <div style="display:flex; align-items:center; gap:12px;">
          <div style="width:44px; height:44px; flex-shrink:0; border-radius:12px; background:linear-gradient(135deg, #0EA5E9 0%, #0284C7 100%); display:flex; align-items:center; justify-content:center; font-size:22px; box-shadow:0 4px 12px rgba(14,165,233,0.35);">
            ✈️
          </div>
          <div>
            <h3 style="color:#F8FAFC; font-size:17px; font-weight:850; margin:0 0 3px 0; display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <span>Il tuo Telegram &amp; Invio Inviti ai Contatti</span>
              <span id="ownerTelegramStatusBadge" style="font-size:11px; padding:3px 9px; border-radius:6px; font-weight:800; ${ownerHandle ? 'background:rgba(52,211,153,0.18); color:#34D399; border:1px solid rgba(52,211,153,0.4);' : 'background:rgba(56,189,248,0.16); color:#38BDF8; border:1px solid rgba(56,189,248,0.35);'}">
                ${ownerHandle ? `🟢 Collegato: @${_escapeAttrTg(ownerHandle)}` : '✈️ Pronto per inviare inviti'}
              </span>
            </h3>
            <p style="font-size:12.5px; color:#94A3B8; margin:0; line-height:1.45;">
              Collega il tuo account Telegram e apri direttamente la <strong>lista dei tuoi contatti Telegram</strong> per inviare l'invito ad attivare il canale Telegram con un solo clic.
            </p>
          </div>
        </div>
        <button type="button" onclick="chiudiPopupInvitiTelegram()" title="Chiudi finestra"
          style="flex-shrink:0; width:34px; height:34px; border-radius:8px; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.18); color:#E2E8F0; font-size:16px; font-weight:800; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; transition:all 0.2s ease;"
          onmouseenter="this.style.background='rgba(239,68,68,0.22)'; this.style.borderColor='rgba(239,68,68,0.5)'; this.style.color='#FCA5A5';"
          onmouseleave="this.style.background='rgba(255,255,255,0.08)'; this.style.borderColor='rgba(255,255,255,0.18)'; this.style.color='#E2E8F0';"
        >
          ✕
        </button>
      </div>

      <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap:18px; align-items:start;">
        <!-- Colonna Sinistra: Il tuo Account Telegram -->
        <div style="background:rgba(0,0,0,0.28); border:1px solid rgba(255,255,255,0.08); border-radius:12px; padding:16px;">
          <div style="font-size:11.5px; font-weight:800; color:#38BDF8; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:10px;">
            1. Il tuo Account Telegram Personale
          </div>

          <label style="font-size:12px; color:#CBD5E1; display:block; margin-bottom:6px; font-weight:600;">
            Il tuo Username Telegram (opzionale, per accesso rapido)
          </label>
          <div style="display:flex; gap:8px; margin-bottom:12px;">
            <div style="position:relative; flex:1;">
              <span style="position:absolute; left:11px; top:50%; transform:translateY(-50%); color:#38BDF8; font-weight:800; font-size:13px;">@</span>
              <input type="text" id="tg_owner_username" value="${_escapeAttrTg(ownerHandle)}" placeholder="es. Simone_ti"
                style="width:100%; background:#0E261B; border:1px solid rgba(56,189,248,0.35); border-radius:8px; padding:9px 12px 9px 26px; color:#F8FAFC; font-size:13px; font-weight:700; box-sizing:border-box;">
            </div>
            <button type="button" onclick="salvaAccountTelegramTitolare()"
              style="background:rgba(52,211,153,0.18); border:1px solid rgba(52,211,153,0.45); color:#34D399; font-weight:800; font-size:12.5px; padding:9px 14px; border-radius:8px; cursor:pointer; white-space:nowrap;">
              💾 Collega
            </button>
          </div>

          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" onclick="apriMioTelegram()"
              style="flex:1; background:rgba(56,189,248,0.14); border:1px solid rgba(56,189,248,0.38); color:#7DD3FC; font-weight:800; font-size:12px; padding:8px 12px; border-radius:8px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:6px;">
              <span>💬</span>
              <span>Apri il mio Telegram</span>
            </button>
            <button type="button" onclick="apriBotSuTelegramSelezionato()"
              style="flex:1; background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.15); color:#E2E8F0; font-weight:700; font-size:12px; padding:8px 12px; border-radius:8px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:6px;">
              <span>🤖</span>
              <span>Testa Canale su Telegram</span>
            </button>
          </div>

          ${personaleList.length > 0 ? `
            <div style="margin-top:14px; padding-top:12px; border-top:1px solid rgba(255,255,255,0.08);">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <span style="font-size:11px; font-weight:800; color:#94A3B8; text-transform:uppercase; letter-spacing:0.4px;">
                  Personale Aziendale (${connectedStaffCount}/${personaleList.length} attivi)
                </span>
              </div>
              <div style="display:flex; flex-direction:column; gap:6px; max-height:190px; overflow-y:auto; padding-right:2px;">
                ${personaleList.map(p => {
                  const pUser = _cleanTgHandle(p.telegramUsername || p.username || '');
                  const isConnected = !!(p.telegramChatId || p.chatId);
                  const roleKeyForP = _getRoleKeyByReparto(p.reparto);
                  return `
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.07); border-radius:8px; padding:7px 10px;">
                      <div style="min-width:0;">
                        <div style="font-size:12px; font-weight:800; color:#F8FAFC; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
                          ${_escapeAttrTg(p.nome)} ${pUser ? `<span style="color:#38BDF8; font-weight:600;">@${_escapeAttrTg(pUser)}</span>` : ''}
                        </div>
                        <div style="font-size:10.5px; color:#94A3B8;">
                          ${_escapeAttrTg(p.assegnazione || p.campoAssegnato || p.reparto || '')}
                        </div>
                      </div>
                      ${isConnected ? `
                        <span style="font-size:10px; font-weight:800; color:#34D399; background:rgba(52,211,153,0.15); border:1px solid rgba(52,211,153,0.3); padding:3px 8px; border-radius:6px; white-space:nowrap;">
                          🟢 Attivo
                        </span>
                      ` : `
                        <button type="button" onclick="invitaCollaboratoreTelegram('${_escapeAttrTg(p.nome)}', '${_escapeAttrTg(pUser)}', '${roleKeyForP}')"
                          title="${pUser ? `Copia invito e apri chat Telegram con @${_escapeAttrTg(pUser)}` : `Apri Telegram per inviare l'invito a ${_escapeAttrTg(p.nome)}`}"
                          style="background:rgba(14,165,233,0.2); border:1px solid rgba(56,189,248,0.45); color:#7DD3FC; font-size:10.5px; font-weight:800; padding:4px 9px; border-radius:6px; cursor:pointer; white-space:nowrap;">
                          ✈️ Invita
                        </button>
                      `}
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}
        </div>

        <!-- Colonna Destra: Invio Invito Diretto ai Contatti Telegram -->
        <div style="background:rgba(0,0,0,0.28); border:1px solid rgba(56,189,248,0.22); border-radius:12px; padding:16px;">
          <div style="font-size:11.5px; font-weight:800; color:#34D399; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:10px;">
            2. Invia Invito ai tuoi Contatti Telegram
          </div>

          <div style="margin-bottom:10px;">
            <label style="font-size:12px; color:#CBD5E1; display:block; margin-bottom:5px; font-weight:600;">
              Seleziona il Canale da far attivare
            </label>
            <select id="tg_invite_role_select" onchange="aggiornaAnteprimaInvitoTelegram()"
              style="width:100%; background:#0E261B; border:1px solid #1E4E38; border-radius:8px; padding:9px 12px; color:#F8FAFC; font-size:13px; font-weight:700;">
              ${roleKeys.map(k => {
                const h = _getBotHandleForRole(k);
                const meta = BOT_ROLE_META[k];
                return `<option value="${k}" ${k === defaultRoleKey ? 'selected' : ''}>${meta.icon} ${meta.label}${h ? ` (@${_escapeAttrTg(h)})` : ' (da configurare)'}</option>`;
              }).join('')}
            </select>
          </div>

          <div style="margin-bottom:10px;">
            <label style="font-size:12px; color:#CBD5E1; display:block; margin-bottom:5px; font-weight:600;">
              Link Diretto di Attivazione Canale
            </label>
            <div style="display:flex; gap:6px; align-items:center;">
              <input type="text" id="tg_invite_link_preview" readonly value="${_escapeAttrTg(defaultLink)}" placeholder="Inserisci prima lo username del canale"
                style="flex:1; background:#06140D; border:1px solid rgba(52,211,153,0.3); border-radius:8px; padding:8px 10px; color:#34D399; font-size:12px; font-family:monospace; font-weight:700;">
              <button type="button" onclick="copiaLinkInvitoSelezionato()"
                style="background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.18); color:#F8FAFC; font-weight:700; font-size:12px; padding:8px 11px; border-radius:8px; cursor:pointer; white-space:nowrap;">
                📋 Copia
              </button>
            </div>
          </div>

          <div style="margin-bottom:12px;">
            <label style="font-size:12px; color:#CBD5E1; display:block; margin-bottom:5px; font-weight:600;">
              Messaggio di Invito (personalizzabile)
            </label>
            <textarea id="tg_invite_message_text" rows="3"
              style="width:100%; background:#0E261B; border:1px solid #1E4E38; border-radius:8px; padding:9px 11px; color:#F8FAFC; font-size:12.5px; line-height:1.45; resize:vertical; box-sizing:border-box;">${_escapeAttrTg(defaultMsg)}</textarea>
          </div>

          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" onclick="apriSelettoreContattiTelegram()"
              style="flex:2; min-width:210px; background:linear-gradient(135deg, #0EA5E9 0%, #0284C7 100%); border:1px solid #38BDF8; color:white; font-weight:850; font-size:13px; padding:11px 16px; border-radius:10px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:8px; box-shadow:0 4px 14px rgba(14,165,233,0.35); transition:all 0.2s ease;"
              onmouseenter="this.style.filter='brightness(1.1)'; this.style.transform='translateY(-1px)';"
              onmouseleave="this.style.filter='none'; this.style.transform='translateY(0)';"
            >
              <span>✈️</span>
              <span>Scegli Contatti su Telegram e Invia Invito</span>
            </button>
            <button type="button" onclick="copiaMessaggioCompletoInvito()"
              style="flex:1; min-width:130px; background:rgba(255,255,255,0.07); border:1px solid rgba(255,255,255,0.18); color:#E2E8F0; font-weight:750; font-size:12px; padding:10px 12px; border-radius:10px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:6px;">
              <span>📄</span>
              <span>Copia Testo</span>
            </button>
          </div>
          <div style="font-size:11px; color:#94A3B8; margin-top:8px; line-height:1.4;">
            💡 Cliccando il pulsante blu si aprirà <strong>direttamente il tuo Telegram</strong> con la rubrica dei tuoi contatti: seleziona chi invitare e invia! Quando il contatto aprirà il link e premerà <strong>AVVIA</strong>, il canale si attiverà in automatico.
          </div>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);
  window._tgPopupEscHandler = (e) => {
    if (e.key === 'Escape') chiudiPopupInvitiTelegram();
  };
  document.addEventListener('keydown', window._tgPopupEscHandler);
}

function chiudiPopupInvitiTelegram() {
  const modal = document.getElementById('telegramInvitesPopupModal');
  if (modal) modal.remove();
  if (window._tgPopupEscHandler) {
    document.removeEventListener('keydown', window._tgPopupEscHandler);
    window._tgPopupEscHandler = null;
  }
}

function salvaAccountTelegramTitolare() {
  const input = document.getElementById('tg_owner_username');
  const cleanHandle = _cleanTgHandle(input ? input.value : '');
  if (input) input.value = cleanHandle;

  if (!window.telegramBots) window.telegramBots = {};
  window.telegramBots.ownerTelegram = cleanHandle;

  if (typeof saveHarvests === 'function') {
    saveHarvests();
  }

  const badge = document.getElementById('ownerTelegramStatusBadge');
  if (badge) {
    if (cleanHandle) {
      badge.textContent = `🟢 Collegato: @${cleanHandle}`;
      badge.style.background = 'rgba(52,211,153,0.18)';
      badge.style.color = '#34D399';
      badge.style.border = '1px solid rgba(52,211,153,0.4)';
    } else {
      badge.textContent = '✈️ Pronto per inviare inviti';
      badge.style.background = 'rgba(56,189,248,0.16)';
      badge.style.color = '#38BDF8';
      badge.style.border = '1px solid rgba(56,189,248,0.35)';
    }
  }

  const headerPill = document.getElementById('headerOwnerTgPill');
  if (headerPill) {
    if (cleanHandle) {
      headerPill.textContent = `@${cleanHandle}`;
      headerPill.style.display = 'inline-block';
      headerPill.style.cssText = 'font-size:10.5px; background:rgba(6,20,13,0.45); color:#A7F3D0; border:1px solid rgba(52,211,153,0.45); padding:2px 7px; border-radius:6px; font-weight:800;';
    } else {
      headerPill.style.display = 'none';
      headerPill.textContent = '';
    }
  }

  if (typeof showToast === 'function') {
    showToast(cleanHandle ? `Account Telegram @${cleanHandle} collegato!` : 'Account Telegram aggiornato.');
  }
}

function apriMioTelegram() {
  const input = document.getElementById('tg_owner_username');
  const handle = _cleanTgHandle(input ? input.value : (window.telegramBots?.ownerTelegram || ''));
  const url = handle ? `https://t.me/${handle}` : 'https://web.telegram.org/';
  window.open(url, '_blank', 'noopener,noreferrer');
}

function apriBotSuTelegramSelezionato() {
  const sel = document.getElementById('tg_invite_role_select');
  const roleKey = sel ? sel.value : 'botCampo';
  const url = _getBotInviteUrl(roleKey, 'attiva');
  if (!url) {
    alert(`Inserisci prima lo username del bot (${BOT_ROLE_META[roleKey]?.label || roleKey}) per aprirlo su Telegram.`);
    const nameInput = document.getElementById('tg_name_' + roleKey);
    if (nameInput) nameInput.focus();
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

function aggiornaAnteprimaInvitoTelegram() {
  const sel = document.getElementById('tg_invite_role_select');
  const linkInput = document.getElementById('tg_invite_link_preview');
  const msgArea = document.getElementById('tg_invite_message_text');
  if (!sel) return;

  // Aggiorna le etichette del dropdown in base agli username digitati
  Array.from(sel.options).forEach(opt => {
    const rk = opt.value;
    const meta = BOT_ROLE_META[rk];
    if (!meta) return;
    const h = _getBotHandleForRole(rk);
    opt.textContent = `${meta.icon} ${meta.label}${h ? ` (@${h})` : ' (da configurare)'}`;
  });

  const roleKey = sel.value;
  const handle = _getBotHandleForRole(roleKey);
  const url = handle ? `https://t.me/${handle}?start=attiva` : '';

  if (linkInput) {
    linkInput.value = url;
  }
  if (msgArea && BOT_ROLE_META[roleKey]) {
    const companyName = _getCompanyDisplayName();
    msgArea.value = BOT_ROLE_META[roleKey].defaultInvite(
      companyName,
      handle ? '@' + handle : BOT_ROLE_META[roleKey].shortLabel
    );
  }
}

function apriSelettoreContattiTelegram() {
  const sel = document.getElementById('tg_invite_role_select');
  const roleKey = sel ? sel.value : 'botCampo';
  const msgArea = document.getElementById('tg_invite_message_text');
  const customMsg = msgArea ? msgArea.value.trim() : '';
  inviaInvitoTelegramBot(roleKey, customMsg);
}

function inviaInvitoTelegramBot(roleKey, customText) {
  const url = _getBotInviteUrl(roleKey, 'attiva');
  if (!url) {
    const meta = BOT_ROLE_META[roleKey] || { label: roleKey };
    alert(`Inserisci prima il "Nome o Username Bot" per ${meta.label} (es. @RossiCampo_bot) per generare l'invito Telegram.`);
    const nameInput = document.getElementById('tg_name_' + roleKey);
    if (nameInput) nameInput.focus();
    return;
  }

  const handle = _getBotHandleForRole(roleKey);
  const meta = BOT_ROLE_META[roleKey] || BOT_ROLE_META.botCampo;
  const text = customText || meta.defaultInvite(_getCompanyDisplayName(), '@' + handle);

  const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  window.open(shareUrl, '_blank', 'noopener,noreferrer');

  if (typeof showToast === 'function') {
    showToast(`Apertura Telegram per inviare l'invito a @${handle}...`);
  }
}

function invitaCollaboratoreTelegram(nome, username, roleKey) {
  let targetRole = roleKey;
  let url = _getBotInviteUrl(targetRole, 'attiva');
  if (!url) {
    // Fallback al primo bot configurato (es. botCampo)
    const fallbackKey = ['botCampo', 'botMagazzino', 'botCommerciale', 'botTitolare'].find(k => _getBotHandleForRole(k));
    if (!fallbackKey) {
      alert('Inserisci prima almeno uno Username Bot (es. @RossiCampo_bot) per inviare l\'invito.');
      return;
    }
    targetRole = fallbackKey;
    url = _getBotInviteUrl(targetRole, 'attiva');
  }

  const handle = _getBotHandleForRole(targetRole);
  const companyName = _getCompanyDisplayName();
  const inviteMsg = `Ciao ${nome}! Ti invito ad attivare il canale Bot Telegram @${handle} di ${companyName}. Clicca qui e premi AVVIA:\n${url}`;

  if (username) {
    // Copia il messaggio personalizzato e apre subito la chat Telegram diretta con il collaboratore
    _copyTextToClipboard(inviteMsg, `Invito copiato! Incolla nella chat Telegram di @${username}`);
    window.open(`https://t.me/${_cleanTgHandle(username)}`, '_blank', 'noopener,noreferrer');
  } else {
    // Apre il selettore contatti di Telegram
    const textOnly = `Ciao ${nome}! Ti invito ad attivare il canale Bot Telegram @${handle} di ${companyName}. Clicca sul link qui sotto e premi AVVIA:`;
    const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(textOnly)}`;
    window.open(shareUrl, '_blank', 'noopener,noreferrer');
  }
}

function copiaLinkInvitoBot(roleKey) {
  const url = _getBotInviteUrl(roleKey, 'attiva');
  if (!url) {
    alert('Inserisci prima il Nome o Username del Bot per copiare il link di invito.');
    const nameInput = document.getElementById('tg_name_' + roleKey);
    if (nameInput) nameInput.focus();
    return;
  }
  _copyTextToClipboard(url, `Link invito copiato: ${url}`);
}

function copiaLinkInvitoSelezionato() {
  const sel = document.getElementById('tg_invite_role_select');
  copiaLinkInvitoBot(sel ? sel.value : 'botCampo');
}

function copiaMessaggioCompletoInvito() {
  const sel = document.getElementById('tg_invite_role_select');
  const roleKey = sel ? sel.value : 'botCampo';
  const url = _getBotInviteUrl(roleKey, 'attiva');
  if (!url) {
    alert('Inserisci prima il Nome o Username del Bot per generare il messaggio di invito.');
    return;
  }
  const msgArea = document.getElementById('tg_invite_message_text');
  const text = (msgArea ? msgArea.value.trim() : '') + '\n' + url;
  _copyTextToClipboard(text, 'Messaggio di invito e link copiati negli appunti!');
}

function saveTelegramBotsConfig() {
  const existingOwner = _cleanTgHandle(
    document.getElementById('tg_owner_username')?.value ||
    window.telegramBots?.ownerTelegram ||
    ''
  );

  const tb = {
    ownerTelegram: existingOwner,
    botCampo: {
      name: (document.getElementById('tg_name_botCampo')?.value || '').trim(),
      token: (document.getElementById('tg_token_botCampo')?.value || '').trim(),
      chatId: (document.getElementById('tg_chat_botCampo')?.value || '').trim(),
      active: !!(document.getElementById('tg_token_botCampo')?.value || '').trim()
    },
    botMagazzino: {
      name: (document.getElementById('tg_name_botMagazzino')?.value || '').trim(),
      token: (document.getElementById('tg_token_botMagazzino')?.value || '').trim(),
      chatId: (document.getElementById('tg_chat_botMagazzino')?.value || '').trim(),
      active: !!(document.getElementById('tg_token_botMagazzino')?.value || '').trim()
    },
    botCommerciale: {
      name: (document.getElementById('tg_name_botCommerciale')?.value || '').trim(),
      token: (document.getElementById('tg_token_botCommerciale')?.value || '').trim(),
      chatId: (document.getElementById('tg_chat_botCommerciale')?.value || '').trim(),
      active: !!(document.getElementById('tg_token_botCommerciale')?.value || '').trim()
    },
    botTitolare: {
      name: (document.getElementById('tg_name_botTitolare')?.value || '').trim(),
      token: (document.getElementById('tg_token_botTitolare')?.value || '').trim(),
      chatId: (document.getElementById('tg_chat_botTitolare')?.value || '').trim(),
      active: !!(document.getElementById('tg_token_botTitolare')?.value || '').trim()
    }
  };

  window.telegramBots = tb;
  if (typeof saveHarvests === 'function') {
    saveHarvests();
  }
  updateTelegramBadge();
  aggiornaAnteprimaInvitoTelegram();
  if (typeof showToast === 'function') {
    showToast('Configurazione 4 Canali Telegram salvata con successo!');
  }
}

window.renderTelegramSetupSection = renderTelegramSetupSection;
window.saveTelegramBotsConfig = saveTelegramBotsConfig;
window.updateTelegramBadge = updateTelegramBadge;
window.apriPopupInvitiTelegram = apriPopupInvitiTelegram;
window.chiudiPopupInvitiTelegram = chiudiPopupInvitiTelegram;
window.salvaAccountTelegramTitolare = salvaAccountTelegramTitolare;
window.apriMioTelegram = apriMioTelegram;
window.apriBotSuTelegramSelezionato = apriBotSuTelegramSelezionato;
window.aggiornaAnteprimaInvitoTelegram = aggiornaAnteprimaInvitoTelegram;
window.apriSelettoreContattiTelegram = apriSelettoreContattiTelegram;
window.inviaInvitoTelegramBot = inviaInvitoTelegramBot;
window.invitaCollaboratoreTelegram = invitaCollaboratoreTelegram;
window.copiaLinkInvitoBot = copiaLinkInvitoBot;
window.copiaLinkInvitoSelezionato = copiaLinkInvitoSelezionato;
window.copiaMessaggioCompletoInvito = copiaMessaggioCompletoInvito;

async function attivaWebhookBot(roleKey) {
  const tokenInput = document.getElementById('tg_token_' + roleKey);
  const token = (tokenInput ? tokenInput.value : '').trim();
  if (!token || token.length < 10) {
    alert("Inserisci prima un Token valido generato da @BotFather su Telegram!");
    return;
  }
  
  saveTelegramBotsConfig();

  try {
    const res = await fetch('/api/telegram/attiva-webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: token, appUrl: window.location.origin })
    });
    const data = await res.json();
    if (res.ok && data.success) {
      alert("✅ Webhook Telegram collegato con successo!\nIl Bot è ora attivo e in ascolto vocale con Gemini.");
      const stEl = document.getElementById('status_' + roleKey);
      if (stEl) {
        stEl.innerHTML = `<span style="font-size:11px; padding:3px 9px; border-radius:6px; background:rgba(16,185,129,0.2); color:#34D399; font-weight:700; border:1px solid rgba(16,185,129,0.4);">🟢 WEBHOOK ATTIVO</span>`;
      }
    } else {
      alert("❌ Errore attivazione Telegram: " + (data.error || data.detail || "Verifica che il token sia corretto"));
    }
  } catch (err) {
    alert("❌ Errore di connessione: " + err.message);
  }
}
window.attivaWebhookBot = attivaWebhookBot;
