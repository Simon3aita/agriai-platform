"""
Server locale leggero AgriAi per salvataggio automatico in tempo reale su:
- dati_azienda_agriagent.json (stato generale azienda, campi, calendario)
- parametri_piantumazione.json (parametri agronomici di piantumazione per singolo prodotto)
"""
import json
import os
from datetime import datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
JSON_PATH = os.path.join(BASE_DIR, "dati_azienda_agriagent.json")
PLANTING_JSON_PATH = os.path.join(BASE_DIR, "parametri_piantumazione.json")
PORT = 8090

ONLY_PIANTINA_BAULE = {"fragole", "fragole_industria", "datterino", "pomodoro_normale", "pomodoro_industria", "finocchi", "melanzane", "zucchine", "peperoni"}
ONLY_SEME = {"fagiolini", "piselli"}


def extract_planting_payload(state: dict, now_iso: str) -> dict:
    prodotti = {}
    for h in state.get("harvests", []):
        cid = h.get("id", "")
        vincoli = {}
        if cid in ONLY_PIANTINA_BAULE:
            vincoli = {"metodoFisso": "piantina", "sistemazioneFissa": "baule"}
        elif cid in ONLY_SEME:
            vincoli = {"metodoFisso": "seme"}

        prodotti[cid] = {
            "id": cid,
            "name": h.get("name"),
            "icon": h.get("icon"),
            "vincoli": vincoli,
            "periodoRaccolta": {
                "startDate": h.get("startDate") or h.get("planting", {}).get("plantDate"),
                "durataSettimane": h.get("harvestWeeks") or h.get("planting", {}).get("harvestWeeks") or 8,
                "endDate": h.get("endDate"),
            },
            "piantumazione": h.get("planting", {}),
            "raccoltaEVendita": {
                "harvestContainer": h.get("harvestContainer") or h.get("container"),
                "harvestContainerWeight": h.get("harvestContainerWeight") or h.get("unitWeight"),
                "saleContainer": h.get("saleContainer") or "Cassetta",
                "saleContainerWeight": h.get("saleContainerWeight") or h.get("unitWeight"),
                "salePackage": h.get("salePackage") or h.get("salePack"),
                "salePackageWeight": h.get("salePackageWeight") or 1.0,
                "container": h.get("harvestContainer") or h.get("container"),
                "unitWeight": h.get("harvestContainerWeight") or h.get("unitWeight"),
                "salePack": h.get("salePackage") or h.get("salePack"),
                "priceKg": h.get("priceKg"),
            },
        }
    return {
        "schemaVersion": 1,
        "updatedAt": now_iso,
        "prodotti": prodotti,
    }


def atomic_write_json(path: str, obj: dict):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=2)
    os.replace(tmp, path)


def resolve_field_crop_info(c_nome: str, state: dict) -> tuple:
    cn = str(c_nome).lower()
    crops_map = {h.get("id"): h for h in state.get("harvests", [])}
    for f in state.get("farmFields", []) + state.get("campi", []):
        if str(f.get("name", "")).lower() == cn or str(f.get("id", "")).lower() == cn:
            cycles = f.get("harvestCycles", [])
            if cycles and cycles[0].get("cropId"):
                cid = cycles[0].get("cropId")
                h = crops_map.get(cid, {})
                return (h.get("name", cid.title()), h.get("icon", "🌱"))
    if "campo 1" in cn or "fragol" in cn:
        return ("Fragole", "🍓")
    elif "campo 2" in cn or "datterin" in cn or "ciliegin" in cn:
        return ("Pomodoro Datterino / Ciliegino", "🍅")
    elif "campo 3" in cn or "tavola" in cn:
        return ("Pomodoro Normale / da Tavola", "🍅")
    elif "campo 4" in cn or "fagiolin" in cn:
        return ("Fagiolini", "🌱")
    elif "campo 5" in cn or "zucchin" in cn:
        return ("Zucchine", "🥒")
    return ("Ortaggi di stagione", "🌱")


class AgriAgentHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=BASE_DIR, **kwargs)

    def _send_cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Cache-Control", "no-store")

    def end_headers(self):
        self._send_cors()
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(204)
        self.end_headers()

    def do_GET(self):
        route = self.path.split("?")[0]
        if route == "/api/raccolte/live":
            try:
                state = json.load(open(JSON_PATH, "r", encoding="utf-8")) if os.path.exists(JSON_PATH) else {}
                tb_root = state.get("telegramBots", {})
                tb = tb_root.get("botCentrale") if (tb_root.get("botCentrale") or {}).get("token") or (tb_root.get("botCentrale") or {}).get("name") else tb_root.get("botCampo", {})
                res = {
                    "ok": True,
                    "botConfig": {
                        "name": tb.get("name", "AiGrario_bot"),
                        "token": tb.get("token", ""),
                        "active": tb.get("active", False)
                    },
                    "lottiRaccolto": state.get("lottiRaccolto", []),
                    "telegramFeed": state.get("telegramFeed", []),
                    "personale": state.get("personale", []),
                    "capisquadra": [p for p in state.get("personale", []) if p.get("reparto") == "campo"] or state.get("capisquadra", [])
                }
                data = json.dumps(res, ensure_ascii=False).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
            except Exception as e:
                err = json.dumps({"ok": False, "error": str(e)}).encode("utf-8")
                self.send_response(500)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.end_headers()
                self.wfile.write(err)
            return

        if route in ("/api/personale", "/api/capisquadra"):
            try:
                state = json.load(open(JSON_PATH, "r", encoding="utf-8")) if os.path.exists(JSON_PATH) else {}
                personale = state.get("personale", [])
                capisquadra = [p for p in personale if p.get("reparto") == "campo"] or state.get("capisquadra", [])
                res = {
                    "ok": True,
                    "personale": personale,
                    "capisquadra": capisquadra
                }
                data = json.dumps(res, ensure_ascii=False).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
            except Exception as e:
                err = json.dumps({"ok": False, "error": str(e)}).encode("utf-8")
                self.send_response(500)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.end_headers()
                self.wfile.write(err)
            return

        if route in ("/api/state", "/api/planting-params"):
            target = JSON_PATH if route == "/api/state" else PLANTING_JSON_PATH
            try:
                data = open(target, "r", encoding="utf-8").read().encode("utf-8") if os.path.exists(target) else b"{}"
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
            except Exception as e:
                err = json.dumps({"error": str(e)}).encode("utf-8")
                self.send_response(500)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.end_headers()
                self.wfile.write(err)
            return
        super().do_GET()

    def do_POST(self):
        route = self.path.split("?")[0]
        if route == "/api/raccolte/registra-manuale":
            try:
                length = int(self.headers.get("Content-Length", 0))
                body = json.loads(self.rfile.read(length).decode("utf-8"))
                state = json.load(open(JSON_PATH, "r", encoding="utf-8")) if os.path.exists(JSON_PATH) else {}
                now_iso = datetime.now().astimezone().isoformat(timespec="seconds")
                lot_code = f"LOT-{datetime.now().strftime('%y%m%d%H%M')}"
                
                nuovo_lotto = {
                    "id": lot_code,
                    "timestamp": now_iso,
                    "campo": body.get("campo", "Campo 1"),
                    "coltura": body.get("coltura", "Fragole"),
                    "unita": int(body.get("unita", 1)),
                    "contenitore": body.get("contenitore", "cassetta"),
                    "kgStimati": float(body.get("kgStimati", 0)),
                    "stato": "In Viaggio Verso Magazzino",
                    "linguaRilevata": "Italiano",
                    "operaio": body.get("operaio", "Caposquadra Campo"),
                    "username": body.get("username", ""),
                    "tipoCanale": body.get("tipoCanale", "text"),
                    "testoTrascritto": body.get("messaggio", ""),
                    "note": body.get("note", "Carico registrato")
                }
                
                if "lottiRaccolto" not in state or not isinstance(state["lottiRaccolto"], list):
                    state["lottiRaccolto"] = []
                state["lottiRaccolto"].insert(0, nuovo_lotto)
                
                if "telegramFeed" not in state or not isinstance(state["telegramFeed"], list):
                    state["telegramFeed"] = []
                feed_item = {
                    "id": f"tg_local_{int(datetime.now().timestamp())}",
                    "timestamp": now_iso,
                    "role": "campo",
                    "sender": body.get("operaio", "Caposquadra"),
                    "username": body.get("username", ""),
                    "type": body.get("tipoCanale", "text"),
                    "text": body.get("messaggio", f"Registrato carico: {nuovo_lotto['unita']} {nuovo_lotto['contenitore']} di {nuovo_lotto['coltura']}"),
                    "aiSummary": f"Carico registrato su {nuovo_lotto['campo']}: {nuovo_lotto['unita']} {nuovo_lotto['contenitore']} (~{nuovo_lotto['kgStimati']} kg)",
                    "intent": "raccolto",
                    "reply": f"✅ Carico registrato con codice lotto {lot_code}.",
                    "campo": nuovo_lotto["campo"],
                    "prodotto": nuovo_lotto["coltura"],
                    "quantita": f"{nuovo_lotto['unita']} {nuovo_lotto['contenitore']}",
                    "kg": nuovo_lotto["kgStimati"],
                    "lottoId": lot_code
                }
                state["telegramFeed"].insert(0, feed_item)
                
                atomic_write_json(JSON_PATH, state)
                resp = json.dumps({"ok": True, "lotto": nuovo_lotto}).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(resp)))
                self.end_headers()
                self.wfile.write(resp)
            except Exception as e:
                err = json.dumps({"ok": False, "error": str(e)}).encode("utf-8")
                self.send_response(500)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.end_headers()
                self.wfile.write(err)
            return

        if route == "/api/raccolte/svuota":
            try:
                state = json.load(open(JSON_PATH, "r", encoding="utf-8")) if os.path.exists(JSON_PATH) else {}
                state["lottiRaccolto"] = []
                state["telegramFeed"] = []
                atomic_write_json(JSON_PATH, state)
                resp = json.dumps({"ok": True, "message": "Registro carichi svuotato"}).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(resp)))
                self.end_headers()
                self.wfile.write(resp)
            except Exception as e:
                err = json.dumps({"ok": False, "error": str(e)}).encode("utf-8")
                self.send_response(500)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.end_headers()
                self.wfile.write(err)
            return

        if route in ("/api/personale", "/api/capisquadra"):
            try:
                length = int(self.headers.get("Content-Length", 0))
                body = json.loads(self.rfile.read(length).decode("utf-8"))
                state = json.load(open(JSON_PATH, "r", encoding="utf-8")) if os.path.exists(JSON_PATH) else {}
                if "personale" not in state or not isinstance(state["personale"], list):
                    state["personale"] = []
                p_id = body.get("id")
                if not p_id:
                    p_id = f"pers_{int(datetime.now().timestamp())}"
                    body["id"] = p_id
                    state["personale"].append(body)
                else:
                    found = False
                    for idx, p in enumerate(state["personale"]):
                        if p.get("id") == p_id:
                            state["personale"][idx] = {**p, **body}
                            found = True
                            break
                    if not found:
                        state["personale"].append(body)
                
                # Sincronizza anche capisquadra legacy se reparto è campo
                if body.get("reparto") == "campo" or "campoAssegnato" in body:
                    if "capisquadra" not in state or not isinstance(state["capisquadra"], list):
                        state["capisquadra"] = []
                    cs_found = False
                    for idx, cs in enumerate(state["capisquadra"]):
                        if cs.get("id") == p_id:
                            state["capisquadra"][idx] = {**cs, **body}
                            cs_found = True
                            break
                    if not cs_found:
                        state["capisquadra"].append(body)

                atomic_write_json(JSON_PATH, state)
                resp = json.dumps({"ok": True, "personale": state["personale"], "capisquadra": state.get("capisquadra", []), "saved": body}).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(resp)))
                self.end_headers()
                self.wfile.write(resp)
            except Exception as e:
                err = json.dumps({"ok": False, "error": str(e)}).encode("utf-8")
                self.send_response(500)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.end_headers()
                self.wfile.write(err)
            return

        if route in ("/api/personale/assegna", "/api/capisquadra/assegna"):
            try:
                length = int(self.headers.get("Content-Length", 0))
                body = json.loads(self.rfile.read(length).decode("utf-8"))
                state = json.load(open(JSON_PATH, "r", encoding="utf-8")) if os.path.exists(JSON_PATH) else {}
                target_id = body.get("id") or body.get("caposquadraId")
                nuova_assegnazione = body.get("assegnazione") or body.get("campo", "Campo 1")
                
                personale = state.get("personale", [])
                updated = None
                for p in personale:
                    if p.get("id") == target_id:
                        p["assegnazione"] = nuova_assegnazione
                        if p.get("reparto") == "campo":
                            p["campoAssegnato"] = nuova_assegnazione
                        updated = p
                        break
                
                capisquadra = state.get("capisquadra", [])
                for cs in capisquadra:
                    if cs.get("id") == target_id:
                        cs["campoAssegnato"] = nuova_assegnazione
                        cs["assegnazione"] = nuova_assegnazione
                        break

                atomic_write_json(JSON_PATH, state)
                resp = json.dumps({"ok": True, "personale": updated, "personaleList": personale, "capisquadraList": capisquadra}).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(resp)))
                self.end_headers()
                self.wfile.write(resp)
            except Exception as e:
                err = json.dumps({"ok": False, "error": str(e)}).encode("utf-8")
                self.send_response(500)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.end_headers()
                self.wfile.write(err)
            return

        if route in ("/api/personale/elimina", "/api/capisquadra/elimina"):
            try:
                length = int(self.headers.get("Content-Length", 0))
                body = json.loads(self.rfile.read(length).decode("utf-8"))
                state = json.load(open(JSON_PATH, "r", encoding="utf-8")) if os.path.exists(JSON_PATH) else {}
                target_id = body.get("id") or body.get("caposquadraId")
                state["personale"] = [p for p in state.get("personale", []) if p.get("id") != target_id]
                state["capisquadra"] = [cs for cs in state.get("capisquadra", []) if cs.get("id") != target_id]
                atomic_write_json(JSON_PATH, state)
                resp = json.dumps({"ok": True, "personale": state["personale"], "capisquadra": state["capisquadra"]}).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(resp)))
                self.end_headers()
                self.wfile.write(resp)
            except Exception as e:
                err = json.dumps({"ok": False, "error": str(e)}).encode("utf-8")
                self.send_response(500)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.end_headers()
                self.wfile.write(err)
            return

        if route == "/api/personale/notifica-turno":
            try:
                length = int(self.headers.get("Content-Length", 0))
                body = json.loads(self.rfile.read(length).decode("utf-8"))
                state = json.load(open(JSON_PATH, "r", encoding="utf-8")) if os.path.exists(JSON_PATH) else {}
                
                reparto = body.get("reparto", "all")
                testo_fallback = body.get("messaggio", "").strip()
                nota_extra = body.get("notaGenerale", "").strip()

                tb = state.get("telegramBots", {})
                central_cfg = tb.get("botCentrale") or {}
                central_tok = (central_cfg.get("token") or tb.get("botCampo", {}).get("token", "") or tb.get("botMagazzino", {}).get("token", "") or tb.get("botCommerciale", {}).get("token", "")).strip()
                central_handle = (central_cfg.get("name") or tb.get("botCampo", {}).get("name", "") or "AiGrario_bot").strip().lstrip("@")
                tokens = {
                    "campo": central_tok,
                    "magazzino": central_tok,
                    "ordini": central_tok
                }
                default_token = central_tok

                inviati = []
                falliti = []

                personale = state.get("personale", [])
                target_personale = personale if reparto == "all" else [p for p in personale if p.get("reparto") == reparto]

                # Mappa di messaggi individuali dedicati (solo il proprio campo/mansione)
                custom_notifs = {}
                if "notificheIndividuali" in body and isinstance(body["notificheIndividuali"], list):
                    for n in body["notificheIndividuali"]:
                        if n.get("id"):
                            custom_notifs[n["id"]] = n.get("messaggio")
                        if n.get("nome"):
                            custom_notifs[n["nome"]] = n.get("messaggio")

                import urllib.request, ssl
                ctx = ssl._create_unverified_context()
                d_str = datetime.now().strftime("%d/%m/%Y")

                revoked_list = tb.get("revokedContacts", []) if isinstance(tb.get("revokedContacts"), list) else []
                revoked_ids = {str(r.get("contactId", "")) for r in revoked_list if r.get("contactId")}
                revoked_users = {str(r.get("username", "")).lower().lstrip("@") for r in revoked_list if r.get("username")}

                for p in target_personale:
                    p_chat_id = (p.get("telegramChatId") or "").strip()
                    p_rep = p.get("reparto", "campo")
                    tok = tokens.get(p_rep) or default_token
                    p_nome = p.get("nome", "Collaboratore")
                    p_id = p.get("id")
                    p_user_clean = str(p.get("telegramUsername") or "").lower().lstrip("@")

                    if p.get("canaleRevocato") or (p_id and str(p_id) in revoked_ids) or (p_user_clean and p_user_clean in revoked_users):
                        falliti.append({"nome": p_nome, "motivo": "Accesso al canale Telegram revocato dalla direzione"})
                        continue

                    if not tok:
                        falliti.append({"nome": p_nome, "motivo": f"Token Bot Telegram {p_rep} non configurato"})
                        continue

                    if not p_chat_id:
                        falliti.append({"nome": p_nome, "motivo": f"Chat ID non collegato. L'utente @{p.get('telegramUsername')} deve prima avviare (/start) il Bot su Telegram"})
                        continue

                    # Determina messaggio dedicato: solo il proprio campo/mansione assegnata
                    if p_id in custom_notifs:
                        testo_personale = custom_notifs[p_id]
                    elif p_nome in custom_notifs:
                        testo_personale = custom_notifs[p_nome]
                    elif testo_fallback and not ("•" in testo_fallback and ":" in testo_fallback):
                        testo_personale = testo_fallback
                    else:
                        p_campo = p.get("campoAssegnato") or p.get("assegnazione") or p.get("ruolo", "Reparto")
                        handle_bot = "@" + central_handle
                        c_name, c_icon = resolve_field_crop_info(p_campo, state)
                        testo_personale = (
                            f"☀️ <b>AGRIAI — BRIEFING INIZIO TURNO</b>\n"
                            f"📅 <i>{d_str}</i>\n\n"
                            f"🌾 Ciao <b>{p_nome}</b>!\n"
                            f"📍 <b>Oggi ti occuperai esclusivamente di:</b>\n"
                            f"👉 <b>{p_campo}</b>\n"
                            f"{c_icon} <b>Tipo di Raccolto:</b> <b>{c_name}</b>\n\n"
                            f"🤖 <b>Bot Telegram Aziendale:</b> {handle_bot}\n"
                        )
                        if nota_extra:
                            testo_personale += f"\n📢 <b>Istruzioni direzione:</b>\n<i>{nota_extra}</i>\n"
                        testo_personale += f"\n💬 <i>Invia note vocali o messaggi al bot appena completata ogni operazione. Buon lavoro!</i>"

                    try:
                        url = f"https://api.telegram.org/bot{tok}/sendMessage"
                        payload = json.dumps({"chat_id": p_chat_id, "text": testo_personale, "parse_mode": "HTML", "reply_markup": {"remove_keyboard": True}}).encode("utf-8")
                        req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"})
                        with urllib.request.urlopen(req, context=ctx, timeout=8) as tg_res:
                            tg_json = json.loads(tg_res.read().decode("utf-8"))
                            if tg_json.get("ok"):
                                inviati.append(p_nome)
                            else:
                                falliti.append({"nome": p_nome, "motivo": tg_json.get("description")})
                    except Exception as tg_err:
                        falliti.append({"nome": p_nome, "motivo": str(tg_err)})

                feed_item = {
                    "id": f"notif_{int(datetime.now().timestamp())}",
                    "tipo": "notifica_inizio_turno",
                    "reparto": reparto,
                    "messaggio": testo_fallback or "Notifiche mirate per singolo caposquadra",
                    "inviati": inviati,
                    "falliti": falliti,
                    "timestamp": datetime.now().isoformat(),
                    "canale": "Telegram Broadcast"
                }
                if "telegramFeed" not in state or not isinstance(state["telegramFeed"], list):
                    state["telegramFeed"] = []
                state["telegramFeed"].insert(0, feed_item)
                state["telegramFeed"] = state["telegramFeed"][:50]
                
                atomic_write_json(JSON_PATH, state)
                resp = json.dumps({
                    "ok": True,
                    "inviati": inviati,
                    "falliti": falliti,
                    "totaleInviati": len(inviati),
                    "totaleFalliti": len(falliti),
                    "feed": feed_item
                }).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(resp)))
                self.end_headers()
                self.wfile.write(resp)
            except Exception as e:
                err = json.dumps({"ok": False, "error": str(e)}).encode("utf-8")
                self.send_response(500)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.end_headers()
                self.wfile.write(err)
            return

        if route == "/api/state":
            try:
                length = int(self.headers.get("Content-Length", 0))
                parsed = json.loads(self.rfile.read(length).decode("utf-8"))
                now_iso = datetime.now().astimezone().isoformat(timespec="seconds")
                parsed["updatedAt"] = now_iso
                parsed.pop("isInitialSeed", None)

                atomic_write_json(JSON_PATH, parsed)
                planting_payload = extract_planting_payload(parsed, now_iso)
                atomic_write_json(PLANTING_JSON_PATH, planting_payload)

                resp = json.dumps({
                    "ok": True,
                    "updatedAt": now_iso,
                    "files": ["dati_azienda_agriagent.json", "parametri_piantumazione.json"],
                }).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.send_header("Content-Length", str(len(resp)))
                self.end_headers()
                self.wfile.write(resp)
            except Exception as e:
                err = json.dumps({"ok": False, "error": str(e)}).encode("utf-8")
                self.send_response(400)
                self.send_header("Content-Type", "application/json; charset=utf-8")
                self.end_headers()
                self.wfile.write(err)
            return
        self.send_response(404)
        self.end_headers()


if __name__ == "__main__":
    # Se parametri_piantumazione.json non esiste ancora, generalo subito da dati_azienda_agriagent.json
    if os.path.exists(JSON_PATH) and not os.path.exists(PLANTING_JSON_PATH):
        st = json.load(open(JSON_PATH, encoding="utf-8"))
        atomic_write_json(PLANTING_JSON_PATH, extract_planting_payload(st, datetime.now().astimezone().isoformat(timespec="seconds")))
    server = ThreadingHTTPServer(("127.0.0.1", PORT), AgriAgentHandler)
    print(f"AgriAgent JSON Sync Server attivo su http://127.0.0.1:{PORT}/dashboard_titolare.html")
    print(f"File JSON sincronizzati: {JSON_PATH} + {PLANTING_JSON_PATH}")
    server.serve_forever()
