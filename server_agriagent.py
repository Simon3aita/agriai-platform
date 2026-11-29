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
