"""
AiGrario — Modulo Database Persistente per Raccolta nei Campi & Telegram
Supporta sia SQLite locale che PostgreSQL (Render / Supabase / Neon via DATABASE_URL).
Garantisce la conservazione di tutti i carichi, messaggi e note vocali anche dopo il riavvio o il redeploy.
"""

import os
import json
import sqlite3
from datetime import datetime
from typing import List, Dict, Any, Optional

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "agriai_harvest.db")
DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()

def get_db_connection():
    """
    Ritorna una connessione al database.
    Se DATABASE_URL è presente (es. Render Postgres), connette Postgres; altrimenti SQLite.
    """
    if DATABASE_URL:
        try:
            import psycopg2
            from psycopg2.extras import RealDictCursor
            url = DATABASE_URL
            if url.startswith("postgres://"):
                url = url.replace("postgres://", "postgresql://", 1)
            conn = psycopg2.connect(url)
            return conn, "postgres"
        except Exception as e:
            print(f"[DB] Avviso: Connessione PostgreSQL fallita ({e}), uso fallback SQLite locale.")
    
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn, "sqlite"

def init_db():
    """Crea le tabelle se non esistono già"""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    
    if db_type == "postgres":
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS carichi_raccolta (
                id VARCHAR(64) PRIMARY KEY,
                azienda_id VARCHAR(64) NOT NULL,
                timestamp VARCHAR(64),
                campo VARCHAR(128),
                coltura VARCHAR(128),
                unita INTEGER DEFAULT 0,
                contenitore VARCHAR(64) DEFAULT 'casse',
                kg_stimati NUMERIC DEFAULT 0,
                stato VARCHAR(64) DEFAULT 'In Viaggio Verso Magazzino',
                operaio VARCHAR(128),
                username VARCHAR(128),
                tipo_canale VARCHAR(32) DEFAULT 'text',
                testo_trascritto TEXT,
                note TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS telegram_messaggi (
                id VARCHAR(64) PRIMARY KEY,
                azienda_id VARCHAR(64) NOT NULL,
                timestamp VARCHAR(64),
                role VARCHAR(32),
                sender VARCHAR(128),
                username VARCHAR(128),
                type VARCHAR(32),
                text TEXT,
                ai_summary TEXT,
                intent VARCHAR(64),
                reply TEXT,
                campo VARCHAR(128),
                prodotto VARCHAR(128),
                quantita VARCHAR(64),
                kg NUMERIC DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS password_reset_tokens (
                token_hash VARCHAR(128) PRIMARY KEY,
                azienda_id VARCHAR(64) NOT NULL,
                email VARCHAR(255) NOT NULL,
                expires_at VARCHAR(64) NOT NULL,
                used INTEGER DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS telegram_invites (
                code VARCHAR(64) PRIMARY KEY,
                azienda_id VARCHAR(64) NOT NULL,
                role_key VARCHAR(32) NOT NULL,
                contact_id VARCHAR(128) DEFAULT '',
                contact_source VARCHAR(32) DEFAULT 'personale',
                nome VARCHAR(128) NOT NULL,
                telefono VARCHAR(64) DEFAULT '',
                ruolo VARCHAR(128) DEFAULT '',
                campo_assegnato VARCHAR(128) DEFAULT '',
                created_by VARCHAR(128) DEFAULT '',
                used INTEGER DEFAULT 0,
                used_by_chat_id VARCHAR(64) DEFAULT '',
                expires_at VARCHAR(64) NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS ordini_lavorazione (
                id_ordine VARCHAR(64) PRIMARY KEY,
                azienda_id VARCHAR(64) NOT NULL DEFAULT 'rossi',
                stato VARCHAR(32) NOT NULL DEFAULT 'DA_LAVORARE',
                cliente_canale VARCHAR(255) NOT NULL,
                prodotto VARCHAR(128) NOT NULL,
                formato_confezione VARCHAR(128) NOT NULL,
                quantita VARCHAR(128) NOT NULL,
                scadenza_consegna VARCHAR(128) NOT NULL,
                id_ragioniere VARCHAR(128) NOT NULL,
                ragioniere_chat_id VARCHAR(64) DEFAULT '',
                ragioniere_nome VARCHAR(128) DEFAULT '',
                id_responsabile VARCHAR(128) DEFAULT NULL,
                responsabile_chat_id VARCHAR(64) DEFAULT '',
                responsabile_nome VARCHAR(128) DEFAULT '',
                note_problema TEXT DEFAULT NULL,
                pedane_o_lotto VARCHAR(255) DEFAULT NULL,
                linea_assegnata VARCHAR(64) DEFAULT NULL,
                pedane_assegnate INTEGER DEFAULT 0,
                inviato_mulettista VARCHAR(64) DEFAULT NULL,
                consegnato_linea VARCHAR(64) DEFAULT NULL,
                kg_scarto DOUBLE PRECISION DEFAULT 0,
                timestamp_creazione VARCHAR(64) NOT NULL,
                timestamp_aggiornamento VARCHAR(64) NOT NULL,
                timestamp_completamento VARCHAR(64) DEFAULT NULL
            );
            ALTER TABLE ordini_lavorazione ADD COLUMN IF NOT EXISTS linea_assegnata VARCHAR(64) DEFAULT NULL;
            ALTER TABLE ordini_lavorazione ADD COLUMN IF NOT EXISTS pedane_assegnate INTEGER DEFAULT 0;
            ALTER TABLE ordini_lavorazione ADD COLUMN IF NOT EXISTS inviato_mulettista VARCHAR(64) DEFAULT NULL;
            ALTER TABLE ordini_lavorazione ADD COLUMN IF NOT EXISTS consegnato_linea VARCHAR(64) DEFAULT NULL;
            ALTER TABLE ordini_lavorazione ADD COLUMN IF NOT EXISTS kg_scarto DOUBLE PRECISION DEFAULT 0;
            ALTER TABLE carichi_raccolta ADD COLUMN IF NOT EXISTS peso_lordo_unit_kg DOUBLE PRECISION DEFAULT 0;
            ALTER TABLE carichi_raccolta ADD COLUMN IF NOT EXISTS tara_contenitore_unit_kg DOUBLE PRECISION DEFAULT 0;
            ALTER TABLE carichi_raccolta ADD COLUMN IF NOT EXISTS snapshot_locked INTEGER DEFAULT 0;
        """)
    else:
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS carichi_raccolta (
                id TEXT PRIMARY KEY,
                azienda_id TEXT NOT NULL,
                timestamp TEXT,
                campo TEXT,
                coltura TEXT,
                unita INTEGER DEFAULT 0,
                contenitore TEXT DEFAULT 'casse',
                kg_stimati REAL DEFAULT 0,
                stato TEXT DEFAULT 'In Viaggio Verso Magazzino',
                operaio TEXT,
                username TEXT,
                tipo_canale TEXT DEFAULT 'text',
                testo_trascritto TEXT,
                note TEXT,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS telegram_messaggi (
                id TEXT PRIMARY KEY,
                azienda_id TEXT NOT NULL,
                timestamp TEXT,
                role TEXT,
                sender TEXT,
                username TEXT,
                type TEXT,
                text TEXT,
                ai_summary TEXT,
                intent TEXT,
                reply TEXT,
                campo TEXT,
                prodotto TEXT,
                quantita TEXT,
                kg REAL DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        """)
        # Migrazione sicura: rimuove la colonna legacy lotto_id da telegram_messaggi se presente
        try:
            cols = [row[1] for row in cursor.execute("PRAGMA table_info(telegram_messaggi)").fetchall()]
            if "lotto_id" in cols:
                cursor.execute("ALTER TABLE telegram_messaggi DROP COLUMN lotto_id")
        except Exception as e:
            print(f"[DB] Nota migrazione rimozione lotto_id: {e}")
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS password_reset_tokens (
                token_hash TEXT PRIMARY KEY,
                azienda_id TEXT NOT NULL,
                email TEXT NOT NULL,
                expires_at TEXT NOT NULL,
                used INTEGER DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS telegram_invites (
                code TEXT PRIMARY KEY,
                azienda_id TEXT NOT NULL,
                role_key TEXT NOT NULL,
                contact_id TEXT DEFAULT '',
                contact_source TEXT DEFAULT 'personale',
                nome TEXT NOT NULL,
                telefono TEXT DEFAULT '',
                ruolo TEXT DEFAULT '',
                campo_assegnato TEXT DEFAULT '',
                created_by TEXT DEFAULT '',
                used INTEGER DEFAULT 0,
                used_by_chat_id TEXT DEFAULT '',
                expires_at TEXT NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        """)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS ordini_lavorazione (
                id_ordine TEXT PRIMARY KEY,
                azienda_id TEXT NOT NULL DEFAULT 'rossi',
                stato TEXT NOT NULL DEFAULT 'DA_LAVORARE',
                cliente_canale TEXT NOT NULL,
                prodotto TEXT NOT NULL,
                formato_confezione TEXT NOT NULL,
                quantita TEXT NOT NULL,
                scadenza_consegna TEXT NOT NULL,
                id_ragioniere TEXT NOT NULL,
                ragioniere_chat_id TEXT DEFAULT '',
                ragioniere_nome TEXT DEFAULT '',
                id_responsabile TEXT DEFAULT NULL,
                responsabile_chat_id TEXT DEFAULT '',
                responsabile_nome TEXT DEFAULT '',
                note_problema TEXT DEFAULT NULL,
                pedane_o_lotto TEXT DEFAULT NULL,
                linea_assegnata TEXT DEFAULT NULL,
                pedane_assegnate INTEGER DEFAULT 0,
                inviato_mulettista TEXT DEFAULT NULL,
                consegnato_linea TEXT DEFAULT NULL,
                kg_scarto REAL DEFAULT 0,
                timestamp_creazione TEXT NOT NULL,
                timestamp_aggiornamento TEXT NOT NULL,
                timestamp_completamento TEXT DEFAULT NULL
            );
        """)
        for _col_def in (
            "linea_assegnata TEXT DEFAULT NULL",
            "pedane_assegnate INTEGER DEFAULT 0",
            "inviato_mulettista TEXT DEFAULT NULL",
            "consegnato_linea TEXT DEFAULT NULL",
            "kg_scarto REAL DEFAULT 0",
        ):
            try:
                cursor.execute(f"ALTER TABLE ordini_lavorazione ADD COLUMN {_col_def}")
            except Exception:
                pass
        for _col_def in (
            "peso_lordo_unit_kg REAL DEFAULT 0",
            "tara_contenitore_unit_kg REAL DEFAULT 0",
            "snapshot_locked INTEGER DEFAULT 0",
        ):
            try:
                cursor.execute(f"ALTER TABLE carichi_raccolta ADD COLUMN {_col_def}")
            except Exception:
                pass
    
    conn.commit()
    conn.close()
    print("[DB] Database tabelle inizializzate con successo.")

def save_harvest_lot(lot: Dict[str, Any], azienda_id: str = "rossi") -> bool:
    """Salva o aggiorna un lotto di raccolta"""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    
    lot_id = lot.get("id") or f"car_{datetime.now().strftime('%y%m%d%H%M%S')}"
    ph = "%s" if db_type == "postgres" else "?"
    
    sql = f"""
        INSERT INTO carichi_raccolta (
            id, azienda_id, timestamp, campo, coltura, unita, contenitore, 
            kg_stimati, stato, operaio, username, tipo_canale, testo_trascritto, note,
            peso_lordo_unit_kg, tara_contenitore_unit_kg, snapshot_locked
        ) VALUES ({','.join([ph]*17)})
        ON CONFLICT(id) DO UPDATE SET
            unita = EXCLUDED.unita,
            contenitore = EXCLUDED.contenitore,
            kg_stimati = EXCLUDED.kg_stimati,
            note = EXCLUDED.note,
            stato = EXCLUDED.stato,
            peso_lordo_unit_kg = EXCLUDED.peso_lordo_unit_kg,
            tara_contenitore_unit_kg = EXCLUDED.tara_contenitore_unit_kg,
            snapshot_locked = EXCLUDED.snapshot_locked;
    """
    
    params = (
        lot_id,
        azienda_id,
        lot.get("timestamp") or datetime.now().isoformat(),
        lot.get("campo", "Campo 1"),
        lot.get("coltura", "Coltura"),
        int(lot.get("unita", 0)),
        lot.get("contenitore", "casse"),
        float(lot.get("kgStimati", lot.get("kg_stimati", 0))),
        lot.get("stato", "In Viaggio Verso Magazzino"),
        lot.get("operaio", "Caposquadra"),
        lot.get("username", ""),
        lot.get("tipoCanale", lot.get("tipo_canale", "text")),
        lot.get("testoTrascritto", lot.get("testo_trascritto", "")),
        lot.get("note", ""),
        float(lot.get("pesoLordoUnitKg", lot.get("peso_lordo_unit_kg", 0)) or 0),
        float(lot.get("taraContenitoreUnitKg", lot.get("tara_contenitore_unit_kg", 0)) or 0),
        1 if lot.get("snapshotLocked", lot.get("snapshot_locked", False)) else 0
    )
    
    cursor.execute(sql, params)
    conn.commit()
    conn.close()
    return True

def get_harvest_lots(azienda_id: str = "rossi") -> List[Dict[str, Any]]:
    """Recupera tutti i carichi registrati per l'azienda ordinati dal più recente"""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    
    ph = "%s" if db_type == "postgres" else "?"
    sql = f"SELECT * FROM carichi_raccolta WHERE azienda_id = {ph} ORDER BY timestamp DESC, created_at DESC"
    cursor.execute(sql, (azienda_id,))
    
    rows = cursor.fetchall()
    lots = []
    for r in rows:
        d = dict(r)
        lots.append({
            "id": d["id"],
            "timestamp": d["timestamp"],
            "campo": d["campo"],
            "coltura": d["coltura"],
            "unita": d["unita"],
            "contenitore": d["contenitore"],
            "kgStimati": float(d["kg_stimati"] or 0),
            "pesoLordoUnitKg": float(d.get("peso_lordo_unit_kg") or 0),
            "taraContenitoreUnitKg": float(d.get("tara_contenitore_unit_kg") or 0),
            "snapshotLocked": bool(d.get("snapshot_locked")),
            "stato": d["stato"],
            "operaio": d["operaio"],
            "username": d["username"],
            "tipoCanale": d["tipo_canale"],
            "testoTrascritto": d["testo_trascritto"],
            "note": d["note"]
        })
    conn.close()
    return lots

def update_harvest_lot(lot_id: str, updates: Dict[str, Any], azienda_id: str = "rossi") -> bool:
    """Modifica i valori registrati di un lotto esistente"""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    
    unita = updates.get("unita")
    contenitore = updates.get("contenitore")
    kg_stimati = updates.get("kgStimati", updates.get("kg_stimati"))
    note = updates.get("note")
    
    sql = f"""
        UPDATE carichi_raccolta 
        SET unita = COALESCE({ph}, unita),
            contenitore = COALESCE({ph}, contenitore),
            kg_stimati = COALESCE({ph}, kg_stimati),
            note = COALESCE({ph}, note)
        WHERE id = {ph} AND azienda_id = {ph}
    """
    cursor.execute(sql, (unita, contenitore, kg_stimati, note, lot_id, azienda_id))
    conn.commit()
    affected = cursor.rowcount > 0
    conn.close()
    return affected

def delete_harvest_lot(lot_id: str, azienda_id: str = "rossi") -> bool:
    """Elimina definitivamente un singolo carico registrato"""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    
    cursor.execute(f"DELETE FROM carichi_raccolta WHERE id = {ph} AND azienda_id = {ph}", (lot_id, azienda_id))
    conn.commit()
    affected = cursor.rowcount > 0
    conn.close()
    return affected

def clear_all_harvest_lots(azienda_id: str = "rossi") -> bool:
    """Cancella tutti i lotti registrati dell'azienda"""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    
    cursor.execute(f"DELETE FROM carichi_raccolta WHERE azienda_id = {ph}", (azienda_id,))
    cursor.execute(f"DELETE FROM telegram_messaggi WHERE azienda_id = {ph}", (azienda_id,))
    conn.commit()
    conn.close()
    return True


def clear_harvest_lots_for_field(
    campo: str,
    azienda_id: str = "rossi",
    lot_ids: Optional[List[str]] = None,
) -> int:
    """Cancella tutti i lotti registrati per uno specifico campo dell'azienda."""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    deleted = 0

    campo_norm = (campo or "").strip().lower().replace(" ", "").lstrip("@")
    if campo_norm:
        cursor.execute(
            f"DELETE FROM carichi_raccolta WHERE azienda_id = {ph} AND LOWER(REPLACE(REPLACE(TRIM(campo), ' ', ''), '@', '')) = {ph}",
            (azienda_id, campo_norm),
        )
        deleted += max(0, cursor.rowcount or 0)

    clean_ids = [str(x).strip() for x in (lot_ids or []) if str(x or "").strip()]
    if clean_ids:
        placeholders = ",".join([ph] * len(clean_ids))
        cursor.execute(
            f"DELETE FROM carichi_raccolta WHERE azienda_id = {ph} AND id IN ({placeholders})",
            tuple([azienda_id] + clean_ids),
        )
        deleted += max(0, cursor.rowcount or 0)

    conn.commit()
    conn.close()
    return deleted


def clear_telegram_feed_messages(
    azienda_id: str = "rossi",
    msg_ids: Optional[List[str]] = None,
    campo: str = "",
) -> int:
    """Cancella i messaggi della chat Telegram dal database (filtrati per id/campo o tutti se non specificato)."""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    deleted = 0

    clean_ids = [str(x).strip() for x in (msg_ids or []) if str(x or "").strip()]
    campo_norm = (campo or "").strip().lower().replace(" ", "").lstrip("@")

    if clean_ids:
        placeholders = ",".join([ph] * len(clean_ids))
        cursor.execute(
            f"DELETE FROM telegram_messaggi WHERE azienda_id = {ph} AND id IN ({placeholders})",
            tuple([azienda_id] + clean_ids),
        )
        deleted += max(0, cursor.rowcount or 0)

    if campo_norm:
        cursor.execute(
            f"DELETE FROM telegram_messaggi WHERE azienda_id = {ph} AND LOWER(REPLACE(REPLACE(TRIM(campo), ' ', ''), '@', '')) = {ph}",
            (azienda_id, campo_norm),
        )
        deleted += max(0, cursor.rowcount or 0)

    if not clean_ids and not campo_norm:
        cursor.execute(f"DELETE FROM telegram_messaggi WHERE azienda_id = {ph}", (azienda_id,))
        deleted += max(0, cursor.rowcount or 0)

    conn.commit()
    conn.close()
    return deleted

def save_telegram_feed_message(m: Dict[str, Any], azienda_id: str = "rossi") -> bool:
    """Salva un messaggio o nota vocale nel log persistente"""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    
    msg_id = m.get("id") or f"tg_{int(datetime.now().timestamp()*1000)}"
    sql = f"""
        INSERT INTO telegram_messaggi (
            id, azienda_id, timestamp, role, sender, username, type,
            text, ai_summary, intent, reply, campo, prodotto, quantita, kg
        ) VALUES ({','.join([ph]*15)})
        ON CONFLICT(id) DO NOTHING;
    """
    params = (
        msg_id,
        azienda_id,
        m.get("timestamp") or datetime.now().isoformat(),
        m.get("role", "campo"),
        m.get("sender", "Operaio"),
        m.get("username", ""),
        m.get("type", "text"),
        m.get("text", ""),
        m.get("aiSummary", m.get("ai_summary", "")),
        m.get("intent", "info"),
        m.get("reply", ""),
        m.get("campo", ""),
        m.get("prodotto", ""),
        m.get("quantita", ""),
        float(m.get("kg", 0))
    )
    cursor.execute(sql, params)
    conn.commit()
    conn.close()
    return True

def get_telegram_feed_messages(azienda_id: str = "rossi", limit: int = 150) -> List[Dict[str, Any]]:
    """Recupera lo storico dei messaggi salvati nel DB"""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    
    sql = f"SELECT * FROM telegram_messaggi WHERE azienda_id = {ph} ORDER BY created_at DESC LIMIT {limit}"
    cursor.execute(sql, (azienda_id,))
    rows = cursor.fetchall()
    
    feed = []
    for r in rows:
        d = dict(r)
        feed.append({
            "id": d["id"],
            "timestamp": d["timestamp"],
            "role": d["role"],
            "sender": d["sender"],
            "username": d["username"],
            "type": d["type"],
            "text": d["text"],
            "aiSummary": d["ai_summary"],
            "intent": d["intent"],
            "reply": d["reply"],
            "campo": d["campo"],
            "prodotto": d["prodotto"],
            "quantita": d["quantita"],
            "kg": float(d["kg"] or 0)
        })
    conn.close()
    return feed


def create_password_reset_token(token_hash: str, azienda_id: str, email: str, expires_at_iso: str) -> bool:
    """Salva l'hash SHA-256 di un token di reset password monouso."""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    # Invalida eventuali token precedenti non usati della stessa azienda
    cursor.execute(f"UPDATE password_reset_tokens SET used = 1 WHERE azienda_id = {ph} AND used = 0", (azienda_id,))
    cursor.execute(
        f"INSERT INTO password_reset_tokens (token_hash, azienda_id, email, expires_at, used) VALUES ({ph}, {ph}, {ph}, {ph}, 0)",
        (token_hash, azienda_id, email.lower().strip(), expires_at_iso),
    )
    conn.commit()
    conn.close()
    return True


def verify_password_reset_token(token_hash: str) -> Optional[Dict[str, Any]]:
    """Verifica se il token di reset esiste, non è usato e non è scaduto."""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    if db_type == "postgres":
        from psycopg2.extras import RealDictCursor
        cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute(
        f"SELECT token_hash, azienda_id, email, expires_at, used FROM password_reset_tokens WHERE token_hash = {ph}",
        (token_hash,),
    )
    row = cursor.fetchone()
    conn.close()
    if not row:
        return None
    rec = dict(row)
    if int(rec.get("used") or 0) != 0:
        return None
    try:
        exp = datetime.fromisoformat(rec["expires_at"])
        if datetime.utcnow() > exp:
            return None
    except Exception:
        return None
    return rec


def consume_password_reset_token(token_hash: str) -> bool:
    """Marca il token come utilizzato."""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    cursor.execute(f"UPDATE password_reset_tokens SET used = 1 WHERE token_hash = {ph}", (token_hash,))
    conn.commit()
    conn.close()
    return True


def create_telegram_invite(
    code: str,
    azienda_id: str,
    role_key: str,
    nome: str,
    telefono: str = "",
    ruolo: str = "",
    campo_assegnato: str = "",
    contact_id: str = "",
    contact_source: str = "personale",
    created_by: str = "",
    expires_at_iso: str = "",
) -> bool:
    """Salva un invito personale monouso per Telegram (collegato a canale/campo/telefono)."""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    cursor.execute(
        f"""
        INSERT INTO telegram_invites (
            code, azienda_id, role_key, contact_id, contact_source,
            nome, telefono, ruolo, campo_assegnato, created_by, used, expires_at
        ) VALUES ({','.join([ph]*12)})
        """,
        (
            code, azienda_id, role_key, contact_id or "", contact_source or "personale",
            nome, telefono or "", ruolo or "", campo_assegnato or "", created_by or "", 0, expires_at_iso
        ),
    )
    conn.commit()
    conn.close()
    return True


def get_telegram_invite(code: str) -> Optional[Dict[str, Any]]:
    """Recupera un invito Telegram se valido, non usato e non scaduto."""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    if db_type == "postgres":
        from psycopg2.extras import RealDictCursor
        cursor = conn.cursor(cursor_factory=RealDictCursor)
    cursor.execute(f"SELECT * FROM telegram_invites WHERE code = {ph}", (code.strip(),))
    row = cursor.fetchone()
    conn.close()
    if not row:
        return None
    rec = dict(row)
    if int(rec.get("used") or 0) != 0:
        return None
    try:
        if rec.get("expires_at") and datetime.utcnow() > datetime.fromisoformat(rec["expires_at"]):
            return None
    except Exception:
        return None
    return rec


def consume_telegram_invite(code: str, chat_id: str) -> bool:
    """Marca un invito Telegram come utilizzato da uno specifico chat_id."""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    cursor.execute(
        f"UPDATE telegram_invites SET used = 1, used_by_chat_id = {ph} WHERE code = {ph}",
        (str(chat_id), code.strip()),
    )
    conn.commit()
    conn.close()
    return True


def revoke_telegram_invites_for_person(
    azienda_id: str,
    person_id: str = "",
    chat_id: str = "",
) -> int:
    """Invalida/elimina eventuali inviti Telegram pendenti o associati a un operatore rimosso."""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    clauses = []
    params = [str(azienda_id or "rossi")]
    if str(person_id or "").strip():
        clauses.append(f"person_id = {ph}")
        params.append(str(person_id).strip())
    if str(chat_id or "").strip():
        clauses.append(f"used_by_chat_id = {ph}")
        params.append(str(chat_id).strip())
    if not clauses:
        conn.close()
        return 0
    where_sql = " OR ".join(clauses)
    cursor.execute(
        f"DELETE FROM telegram_invites WHERE azienda_id = {ph} AND ({where_sql})",
        tuple(params),
    )
    deleted = cursor.rowcount if cursor.rowcount is not None else 0
    conn.commit()
    conn.close()
    return deleted


def delete_harvest_lot(lot_id: str, azienda_id: str = "rossi") -> bool:
    """Elimina un singolo lotto di raccolta dal database (es. annullamento ultimo carico)."""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    cursor.execute(
        f"DELETE FROM carichi_raccolta WHERE id = {ph} AND azienda_id = {ph}",
        (lot_id, azienda_id),
    )
    conn.commit()
    conn.close()
    return True


def get_daily_harvest_summary(azienda_id: str, date_prefix: str, campo: Optional[str] = None) -> Dict[str, Any]:
    """Calcola il totale giornaliero (contenitori, kg, numero carichi) dalla tabella carichi_raccolta."""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    if db_type == "postgres":
        from psycopg2.extras import RealDictCursor
        cursor = conn.cursor(cursor_factory=RealDictCursor)

    cursor.execute(
        f"SELECT id, campo, coltura, unita, contenitore, kg_stimati, timestamp FROM carichi_raccolta WHERE azienda_id = {ph} AND timestamp LIKE {ph}",
        (azienda_id, f"{date_prefix}%"),
    )
    rows = [dict(r) for r in cursor.fetchall()]
    conn.close()

    total_units = 0
    total_kg = 0.0
    total_loads = len(rows)
    field_units = 0
    field_kg = 0.0
    field_loads = 0
    by_container: Dict[str, int] = {}
    field_by_container: Dict[str, int] = {}

    campo_low = (campo or "").strip().lower()
    for r in rows:
        u = int(r.get("unita") or 0)
        kg = float(r.get("kg_stimati") or 0.0)
        cont = (r.get("contenitore") or "casse").strip()
        total_units += u
        total_kg += kg
        by_container[cont] = by_container.get(cont, 0) + u
        if campo_low and str(r.get("campo") or "").strip().lower() == campo_low:
            field_units += u
            field_kg += kg
            field_loads += 1
            field_by_container[cont] = field_by_container.get(cont, 0) + u

    return {
        "date": date_prefix,
        "total_units": total_units,
        "total_kg": round(total_kg, 1),
        "total_loads": total_loads,
        "by_container": by_container,
        "field_units": field_units,
        "field_kg": round(field_kg, 1),
        "field_loads": field_loads,
        "field_by_container": field_by_container,
    }


# ============================================================================
# ORDINI DI LAVORAZIONE (Ragioniere -> Responsabile Linea Trasformazione -> Logistica)
# ============================================================================

def create_ordine_lavorazione(azienda_id: str, ordine: Dict[str, Any]) -> Dict[str, Any]:
    """Crea un nuovo ordine di lavorazione con stato iniziale DA_LAVORARE."""
    import secrets
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"

    now_iso = datetime.now().isoformat()
    id_ordine = str(ordine.get("id_ordine") or "").strip() or f"ORD-{datetime.now().strftime('%Y%m%d')}-{secrets.token_hex(2).upper()}"
    rec = {
        "id_ordine": id_ordine,
        "azienda_id": str(azienda_id or "rossi"),
        "stato": "DA_LAVORARE",
        "cliente_canale": str(ordine.get("cliente_canale") or "").strip(),
        "prodotto": str(ordine.get("prodotto") or "").strip(),
        "formato_confezione": str(ordine.get("formato_confezione") or "").strip(),
        "quantita": str(ordine.get("quantita") or "").strip(),
        "scadenza_consegna": str(ordine.get("scadenza_consegna") or "").strip(),
        "id_ragioniere": str(ordine.get("id_ragioniere") or "").strip(),
        "ragioniere_chat_id": str(ordine.get("ragioniere_chat_id") or "").strip(),
        "ragioniere_nome": str(ordine.get("ragioniere_nome") or "").strip(),
        "id_responsabile": None,
        "responsabile_chat_id": "",
        "responsabile_nome": "",
        "note_problema": None,
        "pedane_o_lotto": None,
        "timestamp_creazione": now_iso,
        "timestamp_aggiornamento": now_iso,
        "timestamp_completamento": None,
    }

    cursor.execute(
        f"""
        INSERT INTO ordini_lavorazione (
            id_ordine, azienda_id, stato, cliente_canale, prodotto, formato_confezione,
            quantita, scadenza_consegna, id_ragioniere, ragioniere_chat_id, ragioniere_nome,
            id_responsabile, responsabile_chat_id, responsabile_nome, note_problema,
            pedane_o_lotto, timestamp_creazione, timestamp_aggiornamento, timestamp_completamento
        ) VALUES ({', '.join([ph] * 19)})
        """,
        (
            rec["id_ordine"], rec["azienda_id"], rec["stato"], rec["cliente_canale"],
            rec["prodotto"], rec["formato_confezione"], rec["quantita"], rec["scadenza_consegna"],
            rec["id_ragioniere"], rec["ragioniere_chat_id"], rec["ragioniere_nome"],
            rec["id_responsabile"], rec["responsabile_chat_id"], rec["responsabile_nome"],
            rec["note_problema"], rec["pedane_o_lotto"], rec["timestamp_creazione"],
            rec["timestamp_aggiornamento"], rec["timestamp_completamento"],
        ),
    )
    conn.commit()
    conn.close()
    return rec


def get_ordine_lavorazione(azienda_id: str, id_ordine: str) -> Optional[Dict[str, Any]]:
    """Recupera un singolo ordine di lavorazione per id_ordine e azienda_id."""
    conn, db_type = get_db_connection()
    ph = "%s" if db_type == "postgres" else "?"
    if db_type == "postgres":
        from psycopg2.extras import RealDictCursor
        cursor = conn.cursor(cursor_factory=RealDictCursor)
    else:
        cursor = conn.cursor()
    cursor.execute(
        f"SELECT * FROM ordini_lavorazione WHERE id_ordine = {ph} AND azienda_id = {ph}",
        (str(id_ordine).strip(), str(azienda_id or "rossi")),
    )
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None


def list_ordini_lavorazione(azienda_id: str, stato: Optional[str] = None, limit: int = 100) -> List[Dict[str, Any]]:
    """Restituisce gli ordini di lavorazione ordinati dal più recente."""
    conn, db_type = get_db_connection()
    ph = "%s" if db_type == "postgres" else "?"
    if db_type == "postgres":
        from psycopg2.extras import RealDictCursor
        cursor = conn.cursor(cursor_factory=RealDictCursor)
    else:
        cursor = conn.cursor()
    if stato:
        cursor.execute(
            f"SELECT * FROM ordini_lavorazione WHERE azienda_id = {ph} AND stato = {ph} ORDER BY timestamp_creazione DESC LIMIT {int(limit)}",
            (str(azienda_id or "rossi"), str(stato).strip().upper()),
        )
    else:
        cursor.execute(
            f"SELECT * FROM ordini_lavorazione WHERE azienda_id = {ph} ORDER BY timestamp_creazione DESC LIMIT {int(limit)}",
            (str(azienda_id or "rossi"),),
        )
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]


def take_ordine_lavorazione_atomic(
    azienda_id: str,
    id_ordine: str,
    id_responsabile: str,
    responsabile_chat_id: str = "",
    responsabile_nome: str = "",
) -> tuple:
    """
    Presa in carico atomica con gestione concorrenza:
    aggiorna lo stato a IN_LAVORAZIONE solo se attualmente è DA_LAVORARE.
    Ritorna (acquired: bool, ordine_attuale: Optional[dict]).
    """
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    now_iso = datetime.now().isoformat()

    cursor.execute(
        f"""
        UPDATE ordini_lavorazione
        SET stato = 'IN_LAVORAZIONE',
            id_responsabile = {ph},
            responsabile_chat_id = {ph},
            responsabile_nome = {ph},
            timestamp_aggiornamento = {ph}
        WHERE id_ordine = {ph} AND azienda_id = {ph} AND stato = 'DA_LAVORARE'
        """,
        (
            str(id_responsabile),
            str(responsabile_chat_id or ""),
            str(responsabile_nome or ""),
            now_iso,
            str(id_ordine).strip(),
            str(azienda_id or "rossi"),
        ),
    )
    acquired = (cursor.rowcount == 1)
    conn.commit()
    conn.close()
    current = get_ordine_lavorazione(azienda_id, id_ordine)
    return acquired, current


def report_issue_ordine_lavorazione(
    azienda_id: str,
    id_ordine: str,
    note_problema: str,
    id_responsabile: Optional[str] = None,
    responsabile_chat_id: str = "",
    responsabile_nome: str = "",
) -> Optional[Dict[str, Any]]:
    """Imposta lo stato dell'ordine a BLOCCATO salvando la motivazione in note_problema."""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    now_iso = datetime.now().isoformat()

    cursor.execute(
        f"""
        UPDATE ordini_lavorazione
        SET stato = 'BLOCCATO',
            note_problema = {ph},
            id_responsabile = COALESCE(id_responsabile, {ph}),
            responsabile_chat_id = CASE WHEN responsabile_chat_id = '' THEN {ph} ELSE responsabile_chat_id END,
            responsabile_nome = CASE WHEN responsabile_nome = '' THEN {ph} ELSE responsabile_nome END,
            timestamp_aggiornamento = {ph}
        WHERE id_ordine = {ph} AND azienda_id = {ph}
        """,
        (
            str(note_problema or "").strip(),
            str(id_responsabile) if id_responsabile else None,
            str(responsabile_chat_id or ""),
            str(responsabile_nome or ""),
            now_iso,
            str(id_ordine).strip(),
            str(azienda_id or "rossi"),
        ),
    )
    conn.commit()
    conn.close()
    return get_ordine_lavorazione(azienda_id, id_ordine)


def complete_ordine_lavorazione(
    azienda_id: str,
    id_ordine: str,
    pedane_o_lotto: Optional[str] = None,
    kg_scarto: float = 0.0,
) -> Optional[Dict[str, Any]]:
    """Chiude la lavorazione impostando lo stato a PRONTO_PER_SPEDIZIONE con timestamp di completamento e scarto."""
    conn, db_type = get_db_connection()
    cursor = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    now_iso = datetime.now().isoformat()

    cursor.execute(
        f"""
        UPDATE ordini_lavorazione
        SET stato = 'PRONTO_PER_SPEDIZIONE',
            pedane_o_lotto = {ph},
            kg_scarto = {ph},
            timestamp_completamento = {ph},
            timestamp_aggiornamento = {ph}
        WHERE id_ordine = {ph} AND azienda_id = {ph} AND stato IN ('DA_LAVORARE', 'IN_LAVORAZIONE')
        """,
        (
            str(pedane_o_lotto).strip() if pedane_o_lotto else None,
            round(max(0.0, float(kg_scarto or 0.0)), 2),
            now_iso,
            now_iso,
            str(id_ordine).strip(),
            str(azienda_id or "rossi"),
        ),
    )
    conn.commit()
    conn.close()
    return get_ordine_lavorazione(azienda_id, id_ordine)


def update_ordine_lavorazione_fields(
    azienda_id: str,
    id_ordine: str,
    prodotto: str,
    formato_confezione: str,
    quantita: str,
) -> Optional[Dict[str, Any]]:
    now_iso = datetime.now().isoformat()
    conn, db_type = get_db_connection()
    cur = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    cur.execute(
        f"""
        UPDATE ordini_lavorazione
        SET prodotto = {ph},
            formato_confezione = {ph},
            quantita = {ph},
            timestamp_aggiornamento = {ph}
        WHERE id_ordine = {ph} AND azienda_id = {ph}
        """,
        (
            str(prodotto).strip(),
            str(formato_confezione).strip(),
            str(quantita).strip(),
            now_iso,
            str(id_ordine).strip(),
            str(azienda_id or "rossi"),
        ),
    )
    conn.commit()
    conn.close()
    return get_ordine_lavorazione(azienda_id, id_ordine)


def delete_ordine_lavorazione(azienda_id: str, id_ordine: str) -> bool:
    conn, db_type = get_db_connection()
    cur = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    cur.execute(
        f"DELETE FROM ordini_lavorazione WHERE id_ordine = {ph} AND azienda_id = {ph}",
        (str(id_ordine).strip(), str(azienda_id or "rossi")),
    )
    deleted = cur.rowcount > 0
    conn.commit()
    conn.close()
    return deleted


def mark_ordine_spedito(azienda_id: str, id_ordine: str) -> Optional[Dict[str, Any]]:
    now_iso = datetime.now().isoformat()
    conn, db_type = get_db_connection()
    cur = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    cur.execute(
        f"""
        UPDATE ordini_lavorazione
        SET stato = 'SPEDITO',
            timestamp_aggiornamento = {ph}
        WHERE id_ordine = {ph} AND azienda_id = {ph}
        """,
        (now_iso, str(id_ordine).strip(), str(azienda_id or "rossi")),
    )
    conn.commit()
    conn.close()
    return get_ordine_lavorazione(azienda_id, id_ordine)


def assign_ordine_to_linea(
    azienda_id: str,
    id_ordine: str,
    linea_assegnata: str,
    pedane_assegnate: int,
    operatore_nome: str = "",
    operatore_chat_id: str = "",
) -> Optional[Dict[str, Any]]:
    """Assegna un ordine a una linea di lavorazione con il numero di pedane e lo segna inviato al mulettista."""
    now_iso = datetime.now().isoformat()
    conn, db_type = get_db_connection()
    cur = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    cur.execute(
        f"""
        UPDATE ordini_lavorazione
        SET linea_assegnata = {ph},
            pedane_assegnate = {ph},
            inviato_mulettista = {ph},
            stato = 'IN_LAVORAZIONE',
            responsabile_nome = CASE WHEN COALESCE(responsabile_nome, '') = '' THEN {ph} ELSE responsabile_nome END,
            responsabile_chat_id = CASE WHEN COALESCE(responsabile_chat_id, '') = '' THEN {ph} ELSE responsabile_chat_id END,
            timestamp_aggiornamento = {ph}
        WHERE id_ordine = {ph} AND azienda_id = {ph}
        """,
        (
            str(linea_assegnata).strip(),
            int(pedane_assegnate),
            now_iso,
            str(operatore_nome or "").strip(),
            str(operatore_chat_id or "").strip(),
            now_iso,
            str(id_ordine).strip(),
            str(azienda_id or "rossi"),
        ),
    )
    conn.commit()
    conn.close()
    return get_ordine_lavorazione(azienda_id, id_ordine)


def mark_ordine_consegnato_linea(
    azienda_id: str,
    id_ordine: str,
    mulettista_nome: str = "",
) -> Optional[Dict[str, Any]]:
    """Registra la consegna effettiva delle pedane dal Mulettista alla linea di lavorazione."""
    now_iso = datetime.now().isoformat()
    conn, db_type = get_db_connection()
    cur = conn.cursor()
    ph = "%s" if db_type == "postgres" else "?"
    cur.execute(
        f"""
        UPDATE ordini_lavorazione
        SET consegnato_linea = {ph},
            timestamp_aggiornamento = {ph}
        WHERE id_ordine = {ph} AND azienda_id = {ph}
        """,
        (now_iso, now_iso, str(id_ordine).strip(), str(azienda_id or "rossi")),
    )
    conn.commit()
    conn.close()
    return get_ordine_lavorazione(azienda_id, id_ordine)
