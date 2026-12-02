import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pino from 'pino';
import QRCode from 'qrcode';
import * as baileysMod from '@whiskeysockets/baileys';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const baileys = baileysMod.default && typeof baileysMod.default === 'object' ? baileysMod.default : baileysMod;
const makeWASocket =
  (typeof baileysMod.default === 'function' && baileysMod.default) ||
  (typeof baileysMod.makeWASocket === 'function' && baileysMod.makeWASocket) ||
  (typeof baileys.makeWASocket === 'function' && baileys.makeWASocket) ||
  (typeof baileys.default === 'function' && baileys.default);

const useMultiFileAuthState = baileysMod.useMultiFileAuthState || baileys.useMultiFileAuthState;
const makeCacheableSignalKeyStore = baileysMod.makeCacheableSignalKeyStore || baileys.makeCacheableSignalKeyStore;
const DisconnectReason = baileysMod.DisconnectReason || baileys.DisconnectReason || { loggedOut: 401, restartRequired: 515 };
const fetchLatestBaileysVersion = baileysMod.fetchLatestBaileysVersion || baileys.fetchLatestBaileysVersion;
const Browsers = baileysMod.Browsers || baileys.Browsers;

function createSimpleCache(maxSize = 500) {
  const map = new Map();
  return {
    get: (k) => map.get(k),
    set: (k, v) => {
      map.set(k, v);
      if (map.size > maxSize) map.delete(map.keys().next().value);
    },
    del: (k) => map.delete(k),
    flushAll: () => map.clear(),
  };
}

const PORT = parseInt(process.env.WA_BRIDGE_PORT || '8091', 10);
const HOST = process.env.WA_BRIDGE_HOST || '127.0.0.1';
const SECRET = (process.env.WA_BRIDGE_SECRET || '').trim();
const SESSIONS_DIR = process.env.WA_SESSIONS_DIR || path.resolve(__dirname, '../wa_sessions');

fs.mkdirSync(SESSIONS_DIR, { recursive: true });

/** @type {Map<string, any>} */
const sessions = new Map();

function sanitizeTenantId(raw) {
  const clean = String(raw || '').trim();
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(clean)) return null;
  return clean;
}

function normalizePhoneForWhatsApp(raw) {
  let digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  // Numero cellulare italiano senza prefisso +39 (es. 3401234567 -> 393401234567)
  if (digits.length === 10 && digits.startsWith('3')) {
    digits = '39' + digits;
  }
  return digits;
}

function getOrCreateRecord(tenantId) {
  let rec = sessions.get(tenantId);
  if (!rec) {
    const sentMessages = new Map();
    rec = {
      tenantId,
      status: 'disconnected', // disconnected | connecting | qr | connected
      qrDataUrl: null,
      phone: null,
      pushName: null,
      error: null,
      sock: null,
      qrCount: 0,
      wasConnected: false,
      reconnectAttempts: 0,
      reconnectTimer: null,
      updatedAt: Date.now(),
      sentMessages,
      msgRetryCounterCache: createSimpleCache(500),
      rememberSentMessage(msgId, messageContent) {
        if (!msgId || !messageContent) return;
        sentMessages.set(msgId, messageContent);
        if (sentMessages.size > 300) {
          sentMessages.delete(sentMessages.keys().next().value);
        }
      },
    };
    sessions.set(tenantId, rec);
  }
  return rec;
}

function serializeStatus(rec) {
  return {
    status: rec.status,
    connected: rec.status === 'connected',
    qrDataUrl: rec.status === 'qr' ? rec.qrDataUrl : null,
    phone: rec.phone || null,
    pushName: rec.pushName || null,
    error: rec.error || null,
    updatedAt: rec.updatedAt,
  };
}

function clearSessionTimers(rec) {
  if (rec.reconnectTimer) {
    clearTimeout(rec.reconnectTimer);
    rec.reconnectTimer = null;
  }
}

function safeCloseSocket(sock) {
  if (!sock) return;
  try {
    sock.ev.removeAllListeners('connection.update');
    sock.ev.removeAllListeners('creds.update');
    sock.ev.removeAllListeners('messages.upsert');
  } catch (_) {}
  try {
    sock.ws?.close?.();
  } catch (_) {}
  try {
    sock.end?.(undefined);
  } catch (_) {}
}

function wipeTenantAuth(tenantId) {
  const dir = path.join(SESSIONS_DIR, tenantId);
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch (_) {}
}

async function resolveBaileysVersion() {
  const fallback = [2, 3000, 1020608496];
  if (typeof fetchLatestBaileysVersion !== 'function') return fallback;
  try {
    const res = await Promise.race([
      fetchLatestBaileysVersion(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 6000)),
    ]);
    if (res && Array.isArray(res.version)) return res.version;
  } catch (_) {}
  return fallback;
}

async function startSession(tenantId, { forceNew = false } = {}) {
  const rec = getOrCreateRecord(tenantId);

  if (rec.status === 'connected' && rec.sock && !forceNew) {
    return rec;
  }
  if (rec.status === 'qr' && rec.qrDataUrl && !forceNew && Date.now() - rec.updatedAt < 45000) {
    return rec;
  }

  clearSessionTimers(rec);
  if (rec.sock) {
    const oldSock = rec.sock;
    rec.sock = null;
    safeCloseSocket(oldSock);
  }

  const authDir = path.join(SESSIONS_DIR, tenantId);
  fs.mkdirSync(authDir, { recursive: true });

  rec.status = 'connecting';
  rec.error = null;
  rec.qrDataUrl = null;
  rec.qrCount = 0;
  rec.updatedAt = Date.now();

  const { state, saveCreds } = await useMultiFileAuthState(authDir);
  const version = await resolveBaileysVersion();
  const logger = pino({ level: 'silent' });
  const authState =
    typeof makeCacheableSignalKeyStore === 'function'
      ? { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, logger) }
      : state;

  const sock = makeWASocket({
    version,
    auth: authState,
    logger,
    browser: Browsers?.macOS ? Browsers.macOS('AiGrario') : ['AiGrario', 'Chrome', '1.0.0'],
    printQRInTerminal: false,
    syncFullHistory: false,
    markOnlineOnConnect: false,
    generateHighQualityLinkPreview: false,
    shouldSyncHistoryMessage: () => false,
    msgRetryCounterCache: rec.msgRetryCounterCache,
    getMessage: async (key) => {
      if (!key?.id) return undefined;
      const found = rec.sentMessages.get(key.id);
      if (found) {
        console.log(`[WA] getMessage retry hit per ${tenantId} id=${key.id}`);
      }
      return found;
    },
    connectTimeoutMs: 25000,
    defaultQueryTimeoutMs: 20000,
  });

  rec.sock = sock;

  sock.ev.on('messages.upsert', ({ messages }) => {
    if (!Array.isArray(messages)) return;
    for (const m of messages) {
      if (m?.key?.fromMe && m?.key?.id && m?.message) {
        rec.rememberSentMessage(m.key.id, m.message);
      }
    }
  });

  sock.ev.on('creds.update', async () => {
    try {
      await saveCreds();
    } catch (_) {}
  });

  sock.ev.on('connection.update', async (update) => {
    if (rec.sock !== sock) return; // socket obsoleto

    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      rec.qrCount += 1;
      if (rec.qrCount > 6) {
        rec.sock = null;
        safeCloseSocket(sock);
        rec.status = 'disconnected';
        rec.qrDataUrl = null;
        rec.error = 'QR Code scaduto. Clicca di nuovo su "Collega WhatsApp (QR Code)" per rigenerarlo.';
        rec.updatedAt = Date.now();
        return;
      }
      try {
        rec.qrDataUrl = await QRCode.toDataURL(qr, { width: 280, margin: 2 });
        rec.status = 'qr';
        rec.error = null;
        rec.updatedAt = Date.now();
      } catch (err) {
        rec.error = 'Errore generazione immagine QR: ' + err.message;
        rec.updatedAt = Date.now();
      }
    }

    if (connection === 'open') {
      rec.status = 'connected';
      rec.wasConnected = true;
      rec.reconnectAttempts = 0;
      rec.qrDataUrl = null;
      rec.qrCount = 0;
      rec.error = null;
      const rawId = sock.user?.id || state.creds?.me?.id || '';
      rec.phone = String(rawId).split(':')[0].split('@')[0] || null;
      rec.pushName = sock.user?.name || state.creds?.me?.name || '';
      rec.updatedAt = Date.now();
      console.log(`[WA] Tenant ${tenantId} connesso (${rec.phone || 'numero sconosciuto'})`);
    }

    if (connection === 'close') {
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      const errMsg = lastDisconnect?.error?.message || '';
      rec.sock = null;
      safeCloseSocket(sock);

      if (statusCode === DisconnectReason.loggedOut || statusCode === 401 || statusCode === 403) {
        wipeTenantAuth(tenantId);
        rec.status = 'disconnected';
        rec.wasConnected = false;
        rec.qrDataUrl = null;
        rec.phone = null;
        rec.pushName = null;
        rec.error = 'WhatsApp disconnesso dal telefono. Scansiona di nuovo il QR Code per ricollegarlo.';
        rec.updatedAt = Date.now();
        console.log(`[WA] Tenant ${tenantId} loggedOut (${statusCode})`);
        return;
      }

      if (statusCode === DisconnectReason.restartRequired || statusCode === 515) {
        // Normale subito dopo scansione QR Code: riconnessione immediata
        rec.status = 'connecting';
        rec.qrDataUrl = null;
        rec.updatedAt = Date.now();
        console.log(`[WA] Tenant ${tenantId} restart richiesto (515), riconnessione...`);
        rec.reconnectTimer = setTimeout(() => {
          startSession(tenantId).catch(() => {});
        }, 600);
        return;
      }

      if (rec.wasConnected && rec.reconnectAttempts < 5) {
        rec.reconnectAttempts += 1;
        rec.status = 'connecting';
        rec.updatedAt = Date.now();
        const delayMs = Math.min(3000 * rec.reconnectAttempts, 15000);
        console.log(`[WA] Tenant ${tenantId} disconnesso (${statusCode || errMsg}), tentativo ${rec.reconnectAttempts}/5 tra ${delayMs}ms`);
        rec.reconnectTimer = setTimeout(() => {
          startSession(tenantId).catch(() => {});
        }, delayMs);
        return;
      }

      rec.status = 'disconnected';
      rec.qrDataUrl = null;
      rec.error = statusCode ? `Connessione chiusa (codice ${statusCode}). Riprova.` : (errMsg || null);
      rec.updatedAt = Date.now();
    }
  });

  return rec;
}

async function disconnectSession(tenantId) {
  const rec = getOrCreateRecord(tenantId);
  clearSessionTimers(rec);
  const sock = rec.sock;
  rec.sock = null;
  if (sock) {
    try {
      await Promise.race([
        sock.logout(),
        new Promise((resolve) => setTimeout(resolve, 3000)),
      ]);
    } catch (_) {}
    safeCloseSocket(sock);
  }
  wipeTenantAuth(tenantId);
  rec.status = 'disconnected';
  rec.wasConnected = false;
  rec.qrDataUrl = null;
  rec.phone = null;
  rec.pushName = null;
  rec.error = null;
  rec.qrCount = 0;
  rec.reconnectAttempts = 0;
  rec.updatedAt = Date.now();
  console.log(`[WA] Tenant ${tenantId} disconnesso manualmente`);
  return rec;
}

async function waitForQrOrConnect(rec, timeoutMs = 9000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (rec.status === 'qr' && rec.qrDataUrl) return;
    if (rec.status === 'connected') return;
    if (rec.status === 'disconnected' && rec.error) return;
    await new Promise((r) => setTimeout(r, 250));
  }
}

async function sendDirectMessage(tenantId, phoneRaw, text) {
  const rec = getOrCreateRecord(tenantId);
  if (rec.status !== 'connected' || !rec.sock) {
    return { ok: false, status: 409, error: 'WhatsApp non collegato per questa azienda.' };
  }
  const digits = normalizePhoneForWhatsApp(phoneRaw);
  if (!digits || digits.length < 8) {
    return { ok: false, status: 400, error: 'Numero di telefono non valido (includi prefisso, es. +39 340...).' };
  }
  const cleanText = String(text || '').trim();
  if (!cleanText) {
    return { ok: false, status: 400, error: 'Testo del messaggio vuoto.' };
  }

  let targetJid = `${digits}@s.whatsapp.net`;
  try {
    const check = await rec.sock.onWhatsApp(digits);
    if (Array.isArray(check) && check.length > 0) {
      if (!check[0].exists) {
        return { ok: false, status: 400, error: `Il numero +${digits} non risulta attivo su WhatsApp.` };
      }
      if (check[0].jid) targetJid = check[0].jid;
    }
  } catch (e) {
    console.warn(`[WA] onWhatsApp check fallito per ${digits}, uso JID diretto:`, e.message);
  }

  try {
    const sent = await rec.sock.sendMessage(targetJid, { text: cleanText });
    if (sent?.key?.id && sent?.message) {
      rec.rememberSentMessage(sent.key.id, sent.message);
    }
    console.log(`[WA] Messaggio inviato (${tenantId}) -> ${targetJid} id=${sent?.key?.id || '?'}`);
    return {
      ok: true,
      status: 200,
      data: {
        success: true,
        messageId: sent?.key?.id || null,
        to: digits,
        fromPhone: rec.phone || null,
      },
    };
  } catch (err) {
    return { ok: false, status: 500, error: 'Errore invio WhatsApp: ' + (err.message || String(err)) };
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 256) {
        reject(new Error('Body troppo grande'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(new Error('JSON non valido'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function restoreSavedSessionsOnBoot() {
  try {
    const entries = fs.readdirSync(SESSIONS_DIR, { withFileTypes: true });
    let idx = 0;
    for (const ent of entries) {
      if (!ent.isDirectory()) continue;
      const tenantId = sanitizeTenantId(ent.name);
      if (!tenantId) continue;
      const credsPath = path.join(SESSIONS_DIR, tenantId, 'creds.json');
      if (!fs.existsSync(credsPath)) continue;
      try {
        const creds = JSON.parse(fs.readFileSync(credsPath, 'utf-8'));
        if (creds?.me?.id) {
          const delay = 1000 + idx * 1200;
          idx += 1;
          setTimeout(() => {
            console.log(`[WA] Ripristino automatico sessione tenant ${tenantId}`);
            startSession(tenantId).catch((e) => console.error(`[WA] Errore ripristino ${tenantId}:`, e.message));
          }, delay);
        }
      } catch (_) {}
    }
  } catch (_) {}
}

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url || '/', `http://${HOST}:${PORT}`);
    const pathname = urlObj.pathname;

    if (req.method === 'GET' && pathname === '/health') {
      const mem = process.memoryUsage();
      let connectedCount = 0;
      for (const s of sessions.values()) {
        if (s.status === 'connected') connectedCount += 1;
      }
      return sendJson(res, 200, {
        ok: true,
        service: 'aigrario-wa-bridge',
        totalSessions: sessions.size,
        connectedSessions: connectedCount,
        rssMB: Math.round(mem.rss / 1024 / 1024),
      });
    }

    if (SECRET && req.headers['x-wa-secret'] !== SECRET) {
      return sendJson(res, 403, { error: 'Forbidden' });
    }

    const match = pathname.match(/^\/(status|connect|disconnect|send)\/([^/]+)$/);
    if (!match) {
      return sendJson(res, 404, { error: 'Not found' });
    }

    const action = match[1];
    const tenantId = sanitizeTenantId(decodeURIComponent(match[2]));
    if (!tenantId) {
      return sendJson(res, 400, { error: 'Tenant ID non valido' });
    }

    if (action === 'status' && req.method === 'GET') {
      const rec = getOrCreateRecord(tenantId);
      return sendJson(res, 200, serializeStatus(rec));
    }

    if (action === 'connect' && req.method === 'POST') {
      const body = await readJsonBody(req).catch(() => ({}));
      const rec = await startSession(tenantId, { forceNew: Boolean(body.forceNew) });
      await waitForQrOrConnect(rec, 9500);
      return sendJson(res, 200, serializeStatus(rec));
    }

    if (action === 'disconnect' && req.method === 'POST') {
      const rec = await disconnectSession(tenantId);
      return sendJson(res, 200, serializeStatus(rec));
    }

    if (action === 'send' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const out = await sendDirectMessage(tenantId, body.phone, body.text);
      if (!out.ok) {
        return sendJson(res, out.status, { success: false, error: out.error });
      }
      return sendJson(res, 200, out.data);
    }

    return sendJson(res, 405, { error: 'Method not allowed' });
  } catch (err) {
    console.error('[WA] Errore richiesta:', err);
    return sendJson(res, 500, { error: err.message || 'Errore interno WA bridge' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[WA] AiGrario WhatsApp Bridge attivo su http://${HOST}:${PORT} (sessions: ${SESSIONS_DIR})`);
  restoreSavedSessionsOnBoot();
});
