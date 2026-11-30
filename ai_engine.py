import os
import json
from typing import Optional, Dict, Any

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")

# Ruoli supportati
ROLE_CAMPO = "campo"
ROLE_MAGAZZINO = "magazzino"
ROLE_COMMERCIALE = "commerciale"
ROLE_TITOLARE = "titolare"

def get_genai_client():
    api_key = os.environ.get("GEMINI_API_KEY", "")
    if not api_key:
        return None
    try:
        from google import genai
        return genai.Client(api_key=api_key)
    except Exception as e:
        print(f"[AI_ENGINE] Errore inizializzazione client Gemini: {e}")
        return None

def build_system_prompt(role: str, company_context: Dict[str, Any], active_field_context: Optional[Dict[str, Any]] = None) -> str:
    crops_map = {h.get("id"): h.get("name", h.get("id")) for h in company_context.get("harvests", [])}
    campi_info = []
    for f in company_context.get("farmFields", []):
        cycles = f.get("harvestCycles", [])
        current_crop_names = [crops_map.get(c.get("cropId"), c.get("cropId")) for c in cycles if c.get("cropId")]
        crop_desc = f" [Coltura presente: {', '.join(current_crop_names)}]" if current_crop_names else ""
        campi_info.append(f"- {f.get('name', 'Campo')}: {f.get('type', '')} ({f.get('sqm', 0)} m²){crop_desc}")
    
    colture_info = []
    for h in company_context.get("harvests", []):
        cont = h.get("harvestContainer") or h.get("container") or "Cassetta"
        peso = h.get("harvestContainerWeight") or h.get("unitWeight") or 1.0
        colture_info.append(f"- {h.get('name', h.get('id'))} (ID: {h.get('id')}): Contenitore di raccolta '{cont}' da {peso} kg netti stimati")

    campi_str = "\n".join(campi_info) if campi_info else "Nessun campo censito"
    colture_str = "\n".join(colture_info) if colture_info else "Nessuna coltura censita"
    company_name = company_context.get("companyProfile", {}).get("ragioneSociale", "Azienda Agricola")

    sel_hint = ""
    if active_field_context and active_field_context.get("campo"):
        f_pre = active_field_context.get("campo")
        c_pre = active_field_context.get("coltura", "")
        sel_hint = f"""
CONTESTO OPERATIVO ATTIVO (PULSANTE PREMUTO SUL BOT DALL'OPERATORE):
L'operatore ha appena cliccato sul bot il campo '{f_pre}' con coltura '{c_pre}'.
REGOLA DI PRIORITÀ: A meno che l'operatore non dica chiaramente un nome di campo differente nel suo messaggio vocale/testuale, assegna automaticamente questo raccolto a:
- campo_nome: "{f_pre}"
- coltura_nome: "{c_pre}"
"""

    base = f"""Sei l'assistente vocale intelligente e interprete multilingua della piattaforma AgriAi per l'azienda '{company_name}'.
DATI AZIENDALI NOTI:
Campi dell'azienda:
{campi_str}

Colture attive e specifiche di raccolta:
{colture_str}
{sel_hint}
REGOLE LINGUISTICHE FONDAMENTALI:
1. Gli utenti possono inviare note vocali o messaggi in QUALSIASI LINGUA (Italiano, Punjabi, Hindi, Arabo, Rumeno, Albanese, Francese, Spagnolo, Inglese, dialetti locali o italiano stentato/colloquiale).
2. Devi COMPRENDERE SEMPRE il significato indipendentemente dalla lingua o dagli errori grammaticali.
3. Nel campo 'reply_to_user' DEVI RISPONDERE NELLA STESSA LINGUA USATA DALL'UTENTE, con tono caloroso, chiaro e rassicurante, confermando le quantità e il carico effettuato.
4. Nei campi 'italian_summary' e nei dati strutturati JSON DEVI SCRIVERE SEMPRE IN PERFETTO ITALIANO TECNICO per la dashboard e il database aziendale.
"""

    if role == ROLE_CAMPO:
        return base + """
RUOLO: ASSISTENTE CAMPO & RACCOLTA
Il tuo compito è ascoltare i capisquadra o gli operai che comunicano il raccolto effettuato durante il turno o eventuali problemi nel campo.
Deduci la coltura, il numero di contenitori (platoncini, cassette, bins/cassoni) e il campo. Se il nome del contenitore è espresso nella lingua madre (es. sanduq, peti, crate, lădiță), associalo al contenitore corretto della coltura nota.

Devi restituire un JSON con questa struttura esatta:
{
  "intent": "raccolto" oppure "problema_campo" oppure "chiacchiera",
  "detected_language": "Italiano" / "Punjabi" / "Arabo" / "Rumeno" / ...,
  "reply_to_user": "Risposta cortese di conferma NELLA LINGUA MADRE DELL'UTENTE",
  "italian_summary": "Sintesi chiara in italiano per il magazziniere e il titolare",
  "raccolto": {
    "campo_nome": "Campo 1" (o il campo dedotto),
    "coltura_id": "fragole" (l'ID della coltura),
    "coltura_nome": "Fragole",
    "unita_raccolte": 40,
    "tipo_contenitore": "platoncino" / "cassetta" / "cassone_bins",
    "kg_stimati": 60.0
  },
  "problema_campo": {
    "descrizione": "descrizione problema se presente",
    "urgenza": "bassa" / "media" / "alta"
  }
}
"""

    elif role == ROLE_MAGAZZINO:
        return base + """
RUOLO: ASSISTENTE MAGAZZINO, BILANCIA & CELLE FRIGORIFERE
Il tuo compito è interpretare le pesature del carico arrivato dal campo e l'assegnazione alla cella frigorifera o zona magazzino.
Interpreta pesi lordi, tara dei pallet/cassoni e posizione di stoccaggio.

Devi restituire un JSON con questa struttura:
{
  "intent": "pesatura_stoccaggio" oppure "richiesta_giacenza" oppure "generico",
  "detected_language": "lingua dell'utente",
  "reply_to_user": "Risposta nella lingua dell'utente con conferma pesata e tara",
  "italian_summary": "Sintesi italiana per il gestionale",
  "pesatura": {
    "lotto_riferimento": "L-101" (se menzionato, altrimenti null),
    "campo_provenienza": "Campo 2",
    "peso_lordo_kg": 72.0,
    "tara_kg": 4.0,
    "peso_netto_kg": 68.0,
    "destinazione_stoccaggio": "Cella Frigo 1" (o Cella 2, Banchina, ecc.)
  }
}
"""

    elif role == ROLE_COMMERCIALE:
        return base + """
RUOLO: ASSISTENTE COMMERCIALE & ORDINI B2B
Il tuo compito è gestire ordini clienti e verificare le disponibilità.
Devi estrarre cliente, prodotti, quantitativi e data consegna.

Restituisci un JSON con:
{
  "intent": "nuovo_ordine" oppure "controllo_giacenze" oppure "generico",
  "detected_language": "lingua dell'utente",
  "reply_to_user": "Risposta nella lingua dell'utente",
  "italian_summary": "Sintesi ordine in italiano",
  "ordine": {
    "cliente": "Nome cliente",
    "data_consegna": "YYYY-MM-DD",
    "righe": [
      {"coltura": "Fragole", "quantita": 30, "tipo_imballo": "Platoncino", "prezzo_kg": 2.50}
    ]
  }
}
"""

    else:  # ROLE_TITOLARE
        return base + """
RUOLO: ASSISTENTE DIREZIONE & TITOLARE
Rispondi alle domande strategiche del titolare dell'azienda su rese, produzioni, costi o anomalie.
Restituisci un JSON con:
{
  "intent": "analisi_direzionale",
  "detected_language": "lingua dell'utente",
  "reply_to_user": "Risposta analitica ed esauriente",
  "italian_summary": "Sintesi per registro"
}
"""

async def process_user_input(
    audio_bytes: Optional[bytes] = None,
    audio_mime: str = "audio/ogg",
    text_content: Optional[str] = None,
    role: str = ROLE_CAMPO,
    company_context: Optional[Dict[str, Any]] = None,
    active_field_context: Optional[Dict[str, Any]] = None
) -> Dict[str, Any]:
    """
    Invia audio o testo a Gemini 3 Flash ed estrae il risultato semantico strutturato.
    """
    company_context = company_context or {}
    client = get_genai_client()

    # Fallback dimostrativo simulato se la chiave API non è ancora impostata su Render
    if not client:
        testo = text_content or "Messaggio vocale registrato nel campo"
        return {
            "intent": "raccolto",
            "detected_language": "Italiano",
            "reply_to_user": f"✅ Ricevuto! Ho registrato la tua comunicazione (Modalità simulazione attiva: configura GEMINI_API_KEY su Render per l'ascolto multilingua AI reale).",
            "italian_summary": f"Comunicazione operatore ({role}): {testo}",
            "raccolto": {
              "campo_nome": active_field_context.get("campo") if active_field_context else "Campo 1",
              "coltura_id": "coltura",
              "coltura_nome": active_field_context.get("coltura") if active_field_context else "Coltura",
              "unita_raccolte": 25,
              "tipo_contenitore": "casse",
              "kg_stimati": 50.0
            }
        }

    from google.genai import types

    sys_instruction = build_system_prompt(role, company_context, active_field_context=active_field_context)
    
    contents = []
    if audio_bytes:
        # Multimodalità diretta: audio passato nativamente a Gemini!
        contents.append(types.Part.from_bytes(data=audio_bytes, mime_type=audio_mime))
        contents.append("Ascolta con massima attenzione questo audio in qualunque lingua sia parlato ed estrai le informazioni richieste in formato JSON.")
    elif text_content:
        contents.append(text_content)
    else:
        return {"error": "Nessun contenuto fornito"}

    candidate_models = ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite", "gemini-3.8-flash"]
    last_err = None

    for m in candidate_models:
        try:
            response = client.models.generate_content(
                model=m,
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=sys_instruction,
                    response_mime_type="application/json",
                    temperature=0.2
                )
            )
            parsed = json.loads(response.text)
            return parsed
        except Exception as e:
            last_err = e
            print(f"[AI_ENGINE] Tentativo con {m} fallito: {e}, provo prossimo modello...")
            continue

    print(f"[AI_ENGINE] Tutti i modelli hanno fallito: {last_err}")
    return {
        "intent": "errore",
        "detected_language": "Italiano",
        "reply_to_user": "Ricevuto! Si è verificato un temporaneo ritardo di rete con l'elaborazione AI, ho registrato la notifica.",
        "italian_summary": f"Errore elaborazione AI: {last_err}"
    }
