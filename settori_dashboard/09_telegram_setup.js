/**
 * AgriAi — Dashboard Titolare
 * Modulo: 09_telegram_setup.js
 * Descrizione: Gestione e configurazione dei 4 Bot Telegram dedicati per l'Azienda:
 *              1. 🌾 Bot Campo & Raccolta (Capisquadra / Operai)
 *              2. 📦 Bot Magazzino & Celle Frigorifere (Bilancia & Stoccaggio)
 *              3. 💼 Bot Reparto Commerciale & Ordini (Vendite & Picking)
 *              4. 👑 Bot Titolare & Direzione (Supervisione, Alert & Report Serale)
 */

if (!window.telegramBots) {
  window.telegramBots = {
    botCampo: { name: '', token: '', chatId: '', active: false },
    botMagazzino: { name: '', token: '', chatId: '', active: false },
    botCommerciale: { name: '', token: '', chatId: '', active: false },
    botTitolare: { name: '', token: '', chatId: '', active: false }
  };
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
    badge.textContent = '4/4 Bot Attivi';
    badge.style.background = 'rgba(16, 185, 129, 0.2)';
    badge.style.color = '#34D399';
  } else if (count > 0) {
    badge.textContent = `${count}/4 Bot Configurati`;
    badge.style.background = 'rgba(245, 158, 11, 0.2)';
    badge.style.color = '#FBBF24';
  } else {
    badge.textContent = '0/4 Bot Configurati';
    badge.style.background = 'rgba(56, 189, 248, 0.18)';
    badge.style.color = '#38BDF8';
  }
}

function renderTelegramSetupSection() {
  const container = document.getElementById('telegramSetupContainer');
  if (!container) return;

  const tb = window.telegramBots || {
    botCampo: {}, botMagazzino: {}, botCommerciale: {}, botTitolare: {}
  };

  const getStatusBadge = (token) => {
    const isSet = token && token.trim().length > 10;
    return isSet 
      ? `<span style="font-size:11px; padding:3px 9px; border-radius:6px; background:rgba(16,185,129,0.2); color:#34D399; font-weight:700; border:1px solid rgba(16,185,129,0.4);">🟢 ATTIVO</span>`
      : `<span style="font-size:11px; padding:3px 9px; border-radius:6px; background:rgba(148,163,184,0.15); color:#94A3B8; font-weight:600; border:1px solid rgba(148,163,184,0.3);">⚪ IN ATTESA DI TOKEN</span>`;
  };

  container.innerHTML = `
    <!-- Header informativo e pulsante salvataggio -->
    <div class="card" style="margin-bottom:20px; background:linear-gradient(145deg, #0A1C13 0%, #0E261B 100%); border:1px solid var(--border);">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:16px;">
        <div>
          <h3 style="color:#38BDF8; display:flex; align-items:center; gap:10px; margin-bottom:6px; font-size:18px;">
            🤖 Configurazione 4 Bot Telegram per Ruolo
          </h3>
          <p style="font-size:13px; color:#94A3B8; line-height:1.5; max-width:750px;">
            Ogni reparto dell'azienda dispone di un bot dedicato per garantire sicurezza, riservatezza dei dati e facilità d'uso. Inserisci i token generati con <strong>@BotFather</strong> su Telegram per attivarli.
          </p>
        </div>
        <div style="display:flex; gap:10px;">
          <button class="btn-save-main" onclick="saveTelegramBotsConfig()" style="padding:10px 20px; font-size:14px; background:#10B981;">
            💾 Salva Configurazione Bot
          </button>
        </div>
      </div>
    </div>

    <!-- Griglia dei 4 Bot -->
    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(420px, 1fr)); gap:20px; margin-bottom:25px;">
      
      <!-- BOT 1: CAMPO & RACCOLTA -->
      <div class="card" style="border:1.5px solid rgba(16,185,129,0.3); background:#0E261B; border-radius:14px; padding:22px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; border-bottom:1px solid rgba(255,255,255,0.08); padding-bottom:12px;">
          <div style="display:flex; align-items:center; gap:12px;">
            <div style="font-size:26px; width:44px; height:44px; background:rgba(16,185,129,0.15); border-radius:10px; display:flex; align-items:center; justify-content:center;">🌾</div>
            <div>
              <h4 style="font-size:16px; color:#F8FAFC; margin-bottom:2px;">1. Bot Campo &amp; Raccolta</h4>
              <span style="font-size:11.5px; color:#94A3B8;">Capisquadra e braccianti nei filari</span>
            </div>
          </div>
          <div id="status_botCampo">${getStatusBadge(tb.botCampo?.token)}</div>
        </div>

        <div class="form-group" style="margin-bottom:12px;">
          <label style="font-size:12px; color:#94A3B8; display:block; margin-bottom:5px;">Nome o Username Bot (es. @Rossi_Campo_Bot)</label>
          <input type="text" id="tg_name_botCampo" value="${tb.botCampo?.name || ''}" placeholder="@NomeAzienda_Campo_Bot" style="width:100%; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13px;">
        </div>

        <div class="form-group" style="margin-bottom:12px;">
          <label style="font-size:12px; color:#94A3B8; display:block; margin-bottom:5px;">Token HTTP API (da @BotFather)</label>
          <input type="password" id="tg_token_botCampo" value="${tb.botCampo?.token || ''}" placeholder="123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ..." style="width:100%; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13px;">
        </div>

        <div class="form-group" style="margin-bottom:6px;">
          <label style="font-size:12px; color:#94A3B8; display:block; margin-bottom:5px;">Chat ID o Gruppo Telegram Autorizzato (Opzionale)</label>
          <input type="text" id="tg_chat_botCampo" value="${tb.botCampo?.chatId || ''}" placeholder="es. -100123456789 oppure ID utente" style="width:100%; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13px;">
        </div>

        <button type="button" onclick="attivaWebhookBot('botCampo')" style="margin-top:12px; width:100%; background:rgba(16,185,129,0.15); border:1px solid rgba(16,185,129,0.4); color:#34D399; font-weight:700; font-size:12.5px; padding:8px 12px; border-radius:8px; cursor:pointer;">
          🔗 Attiva Webhook Telegram (Ascolto Vocale)
        </button>
      </div>

      <!-- BOT 2: MAGAZZINO, BILANCIA & CELLE FRIGO -->
      <div class="card" style="border:1.5px solid rgba(245,158,11,0.3); background:#0E261B; border-radius:14px; padding:22px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; border-bottom:1px solid rgba(255,255,255,0.08); padding-bottom:12px;">
          <div style="display:flex; align-items:center; gap:12px;">
            <div style="font-size:26px; width:44px; height:44px; background:rgba(245,158,11,0.15); border-radius:10px; display:flex; align-items:center; justify-content:center;">📦</div>
            <div>
              <h4 style="font-size:16px; color:#F8FAFC; margin-bottom:2px;">2. Bot Magazzino &amp; Celle Frigo</h4>
              <span style="font-size:11.5px; color:#94A3B8;">Magazziniere, bilancia pesatura e carrellisti</span>
            </div>
          </div>
          <div id="status_botMagazzino">${getStatusBadge(tb.botMagazzino?.token)}</div>
        </div>

        <div class="form-group" style="margin-bottom:12px;">
          <label style="font-size:12px; color:#94A3B8; display:block; margin-bottom:5px;">Nome o Username Bot (es. @Rossi_Magazzino_Bot)</label>
          <input type="text" id="tg_name_botMagazzino" value="${tb.botMagazzino?.name || ''}" placeholder="@NomeAzienda_Magazzino_Bot" style="width:100%; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13px;">
        </div>

        <div class="form-group" style="margin-bottom:12px;">
          <label style="font-size:12px; color:#94A3B8; display:block; margin-bottom:5px;">Token HTTP API (da @BotFather)</label>
          <input type="password" id="tg_token_botMagazzino" value="${tb.botMagazzino?.token || ''}" placeholder="123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ..." style="width:100%; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13px;">
        </div>

        <div class="form-group" style="margin-bottom:6px;">
          <label style="font-size:12px; color:#94A3B8; display:block; margin-bottom:5px;">Chat ID o Gruppo Magazzino Autorizzato</label>
          <input type="text" id="tg_chat_botMagazzino" value="${tb.botMagazzino?.chatId || ''}" placeholder="es. -100987654321" style="width:100%; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13px;">
        </div>

        <button type="button" onclick="attivaWebhookBot('botMagazzino')" style="margin-top:12px; width:100%; background:rgba(245,158,11,0.15); border:1px solid rgba(245,158,11,0.4); color:#FBBF24; font-weight:700; font-size:12.5px; padding:8px 12px; border-radius:8px; cursor:pointer;">
          🔗 Attiva Webhook Telegram (Ascolto Magazzino)
        </button>
      </div>

      <!-- BOT 3: REPARTO COMMERCIALE & ORDINI -->
      <div class="card" style="border:1.5px solid rgba(56,189,248,0.3); background:#0E261B; border-radius:14px; padding:22px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; border-bottom:1px solid rgba(255,255,255,0.08); padding-bottom:12px;">
          <div style="display:flex; align-items:center; gap:12px;">
            <div style="font-size:26px; width:44px; height:44px; background:rgba(56,189,248,0.15); border-radius:10px; display:flex; align-items:center; justify-content:center;">💼</div>
            <div>
              <h4 style="font-size:16px; color:#F8FAFC; margin-bottom:2px;">3. Bot Reparto Commerciale &amp; Ordini</h4>
              <span style="font-size:11.5px; color:#94A3B8;">Ufficio vendite, commerciali e ordini clienti B2B</span>
            </div>
          </div>
          <div id="status_botCommerciale">${getStatusBadge(tb.botCommerciale?.token)}</div>
        </div>

        <div class="form-group" style="margin-bottom:12px;">
          <label style="font-size:12px; color:#94A3B8; display:block; margin-bottom:5px;">Nome o Username Bot (es. @Rossi_Commerciale_Bot)</label>
          <input type="text" id="tg_name_botCommerciale" value="${tb.botCommerciale?.name || ''}" placeholder="@NomeAzienda_Commerciale_Bot" style="width:100%; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13px;">
        </div>

        <div class="form-group" style="margin-bottom:12px;">
          <label style="font-size:12px; color:#94A3B8; display:block; margin-bottom:5px;">Token HTTP API (da @BotFather)</label>
          <input type="password" id="tg_token_botCommerciale" value="${tb.botCommerciale?.token || ''}" placeholder="123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ..." style="width:100%; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13px;">
        </div>

        <div class="form-group" style="margin-bottom:6px;">
          <label style="font-size:12px; color:#94A3B8; display:block; margin-bottom:5px;">Chat ID Canale / Gruppo Ordini B2B</label>
          <input type="text" id="tg_chat_botCommerciale" value="${tb.botCommerciale?.chatId || ''}" placeholder="es. -100555666777" style="width:100%; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13px;">
        </div>

        <button type="button" onclick="attivaWebhookBot('botCommerciale')" style="margin-top:12px; width:100%; background:rgba(56,189,248,0.15); border:1px solid rgba(56,189,248,0.4); color:#38BDF8; font-weight:700; font-size:12.5px; padding:8px 12px; border-radius:8px; cursor:pointer;">
          🔗 Attiva Webhook Telegram (Ascolto Commerciale)
        </button>
      </div>

      <!-- BOT 4: TITOLARE & DIREZIONE -->
      <div class="card" style="border:1.5px solid rgba(167,139,250,0.3); background:#0E261B; border-radius:14px; padding:22px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; border-bottom:1px solid rgba(255,255,255,0.08); padding-bottom:12px;">
          <div style="display:flex; align-items:center; gap:12px;">
            <div style="font-size:26px; width:44px; height:44px; background:rgba(167,139,250,0.15); border-radius:10px; display:flex; align-items:center; justify-content:center;">👑</div>
            <div>
              <h4 style="font-size:16px; color:#F8FAFC; margin-bottom:2px;">4. Bot Titolare &amp; Direzione</h4>
              <span style="font-size:11.5px; color:#94A3B8;">Supervisione, alert anomalie e report serale ore 20:00</span>
            </div>
          </div>
          <div id="status_botTitolare">${getStatusBadge(tb.botTitolare?.token)}</div>
        </div>

        <div class="form-group" style="margin-bottom:12px;">
          <label style="font-size:12px; color:#94A3B8; display:block; margin-bottom:5px;">Nome o Username Bot (es. @Rossi_Direzione_Bot)</label>
          <input type="text" id="tg_name_botTitolare" value="${tb.botTitolare?.name || ''}" placeholder="@NomeAzienda_Direzione_Bot" style="width:100%; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13px;">
        </div>

        <div class="form-group" style="margin-bottom:12px;">
          <label style="font-size:12px; color:#94A3B8; display:block; margin-bottom:5px;">Token HTTP API (da @BotFather)</label>
          <input type="password" id="tg_token_botTitolare" value="${tb.botTitolare?.token || ''}" placeholder="123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ..." style="width:100%; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13px;">
        </div>

        <div class="form-group" style="margin-bottom:6px;">
          <label style="font-size:12px; color:#94A3B8; display:block; margin-bottom:5px;">Chat ID Personale del Titolare (per ricevere report e alert)</label>
          <input type="text" id="tg_chat_botTitolare" value="${tb.botTitolare?.chatId || ''}" placeholder="es. 123456789 (il tuo ID utente Telegram)" style="width:100%; background:#143526; border:1px solid #1E4E38; border-radius:8px; padding:10px 12px; color:#F8FAFC; font-size:13px;">
        </div>

        <button type="button" onclick="attivaWebhookBot('botTitolare')" style="margin-top:12px; width:100%; background:rgba(167,139,250,0.15); border:1px solid rgba(167,139,250,0.4); color:#C084FC; font-weight:700; font-size:12.5px; padding:8px 12px; border-radius:8px; cursor:pointer;">
          🔗 Attiva Webhook Telegram (Ascolto Direzione)
        </button>
      </div>

    </div>

    <!-- Mini-Guida per BotFather -->
    <div class="card" style="background:rgba(255,255,255,0.03); border:1px solid rgba(255,255,255,0.08); padding:20px; border-radius:12px;">
      <h4 style="color:#F8FAFC; font-size:14px; margin-bottom:8px; display:flex; align-items:center; gap:8px;">
        💡 Come creare i bot su Telegram in 1 minuto:
      </h4>
      <ol style="margin-left:20px; font-size:12.5px; color:#94A3B8; line-height:1.6;">
        <li>Apri Telegram e cerca l'utente ufficiale <code>@BotFather</code>.</li>
        <li>Invia il comando <code>/newbot</code> e segui le istruzioni scegliendo il nome (es. <em>Rossi Campo Bot</em>) e lo username che termina con <em>_bot</em>.</li>
        <li>Copia la stringa del <strong>Token HTTP API</strong> generata da BotFather e incollala nella casella corrispondente qui sopra.</li>
        <li>Clicca sul pulsante <strong>💾 Salva Configurazione Bot</strong> in alto a destra. Il sistema collegherà automaticamente il Webhook alla piattaforma!</li>
      </ol>
    </div>
  `;

  updateTelegramBadge();
}

function saveTelegramBotsConfig() {
  const tb = {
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
  if (typeof showToast === 'function') {
    showToast('Configurazione 4 Bot Telegram salvata con successo!');
  }
}

window.renderTelegramSetupSection = renderTelegramSetupSection;
window.saveTelegramBotsConfig = saveTelegramBotsConfig;
window.updateTelegramBadge = updateTelegramBadge;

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
