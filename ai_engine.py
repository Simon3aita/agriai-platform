import os
import re
import json
from typing import Optional, Dict, Any

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")

# Ruoli supportati
ROLE_CAMPO = "campo"
ROLE_MAGAZZINO = "magazzino"
ROLE_COMMERCIALE = "commerciale"
ROLE_TITOLARE = "titolare"
ROLE_ALL = "all"

CAMPO_WEIGHT_PATTERN = re.compile(
    r"(?:"
    r"\b\d+(?:[.,]\d+)?\s*(?:kg|kilo|kilos|kili|chili|chilo|chilogramm[io]|kilograms?|kilogramm[ei]?|quintal[ei]|q\.?li|tonnellat[ae]|tonnes?|lbs?|pounds?|libbr[ae]|gramm[io]|grams?)\b"
    r"|\b(?:chilogramm[io]|kilograms?|kilogramm[ei]?|quintal[ei]|tonnellat[ae]|peso\s+lordo|peso\s+netto|pesat[aeio]|bilancia|tara)\b"
    r"|\bpesa(?:no|va)?\s+\d+"
    r"|\b(?:cento|duecento|trecento|quattrocento|cinquecento|mille|dieci|venti|trenta|quaranta|cinquanta|sessanta|settanta|ottanta|novanta|mezzo|un|uno|due|tre|quattro|cinque|sei|sette|otto|nove)\s*(?:kg|chili|chilo|kilo|kilos|quintali)\b"
    r")",
    re.IGNORECASE,
)


def contains_weight_mention(text: str) -> bool:
    if not text:
        return False
    return bool(CAMPO_WEIGHT_PATTERN.search(str(text)))


CAMPO_NON_HARVEST_PATTERN = re.compile(
    r"\b(?:prepar\w*|pepar\w*|ordin[ei]\w*|spedir\w*|spediz\w*|consegn\w*|client[ei]|fattur\w*|prezz[io]|cella\s*frigo|lavorazion\w*|bancal\w*|pedan\w*)\b",
    re.IGNORECASE,
)


def contains_non_harvest_order_intent(text: str) -> bool:
    if not text:
        return False
    return bool(CAMPO_NON_HARVEST_PATTERN.search(str(text)))


def _build_magazzino_tare_block(company_context: Dict[str, Any], crops_map: Dict[str, Any]) -> str:
    """Costruisce il blocco testuale delle tare a 3 livelli configurate in magazzino."""
    mag_setup = company_context.get("magazzinoSetup") or {}
    mezzi = mag_setup.get("mezziTrasporto") or [
        {"id": "pedana_epal", "nome": "Pedana in EPAL", "pesoTaraKg": 25.0, "supportaImballi": True},
        {"id": "pedana_leggera", "nome": "Pedana Leggera", "pesoTaraKg": 12.0, "supportaImballi": True},
        {"id": "bin", "nome": "Bin (Cassone)", "pesoTaraKg": 35.0, "supportaImballi": False},
    ]
    imballi = mag_setup.get("imballiPedana") or [
        {"id": "cassetta_plastica", "tipo": "cassetta", "nome": "Cassetta Plastica (CPR / IFCO)", "pesoTaraKg": 1.5},
        {"id": "cassetta_legno", "tipo": "cassetta", "nome": "Cassetta Legno", "pesoTaraKg": 0.9},
        {"id": "cartone_30x40", "tipo": "cartone", "nome": "Cartone 30×40 (Platoncino)", "pesoTaraKg": 0.45},
        {"id": "cartone_40x60", "tipo": "cartone", "nome": "Cartone 40×60", "pesoTaraKg": 0.7},
    ]
    prod_setup = mag_setup.get("prodottiSetup") or {}

    mezzi_lines = []
    for m in mezzi:
        mode = "supporta cassette/cartoni (Liv. 2)" if m.get("supportaImballi", True) else "carico diretto prodotto (NO cassette/cartoni)"
        mezzi_lines.append(f"  - {m.get('nome', m.get('id'))}: tara {m.get('pesoTaraKg', 0)} kg [{mode}]")
    imballi_lines = [
        f"  - [{str(i.get('tipo', 'cassetta')).upper()}] {i.get('nome', i.get('id'))}: tara {i.get('pesoTaraKg', 0)} kg/pz (std {i.get('colliPerPedanaDefault', 40)} colli/pedana)"
        for i in imballi
    ]
    prod_lines = []
    mezzi_by_id = {m.get("id"): m.get("nome", m.get("id")) for m in mezzi}
    imb_by_id = {i.get("id"): i.get("nome", i.get("id")) for i in imballi}
    for cid, cfg in prod_setup.items():
        cname = crops_map.get(cid, cid)
        mname = mezzi_by_id.get(cfg.get("mezzoId"), cfg.get("mezzoId", "Pedana in EPAL"))
        iname = imb_by_id.get(cfg.get("imballoId"), "Diretto nel Bin") if cfg.get("imballoId") else "Diretto nel Bin"
        prod_lines.append(f"  - {cname}: Mezzo='{mname}', Imballo='{iname}', Colli/Mezzo={cfg.get('colliPerMezzo', 1)}, Netto/Collo={cfg.get('pesoNettoPerColloKg', 0)} kg")

    return (
        "\nSETUP TARE E PESI MAGAZZINO A 3 LIVELLI (USA SEMPRE QUESTI VALORI PER SCOMPUTARE LA TARA):\n"
        "1) Livello 1 — Mezzi di Trasporto Base:\n" + "\n".join(mezzi_lines) + "\n"
        "2) Livello 2 — Cassetta o Cartone (solo su Pedana EPAL o Pedana Leggera, MAI su Bin):\n" + "\n".join(imballi_lines) + "\n"
        + ("3) Livello 3 — Configurazione per Prodotto:\n" + "\n".join(prod_lines) + "\n" if prod_lines else "")
    )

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

def build_system_prompt(
    role: str,
    company_context: Dict[str, Any],
    active_field_context: Optional[Dict[str, Any]] = None,
    last_lot_context: Optional[Dict[str, Any]] = None,
    allowed_roles: Optional[list] = None,
) -> str:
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
    if active_field_context and active_field_context.get("caposquadra"):
        cs_nome = active_field_context.get("caposquadra")
        cs_mansione = active_field_context.get("mansione") or "Caposquadra"
        f_pre = active_field_context.get("campo", "Campo 1")
        c_pre = active_field_context.get("coltura", "")
        sel_hint = f"""
CONTESTO OPERATIVO COLLABORATORE ABILITATO:
Questo messaggio proviene da {cs_mansione} '{cs_nome}' (utente riconosciuto e abilitato), con campo predefinito '{f_pre}' (Coltura: '{c_pre}').
REGOLA DI PRIORITÀ PER CARICHI DI CAMPO:
Se (e solo se) il messaggio riguarda un carico di raccolta dal campo, salvo che il collaboratore non indichi chiaramente un campo differente nel suo messaggio (es: "Oggi siamo a Campo 3" / "Field 3"), ASSEGNA AUTOMATICAMENTE questo carico a:
- campo_nome: "{f_pre}"
- coltura_nome: "{c_pre}"
Nella risposta 'reply_to_user', salutalo con il suo nome ('{cs_nome}') rigorosamente NELLA STESSA LINGUA usata dall'utente!
"""
    elif active_field_context and active_field_context.get("campo"):
        f_pre = active_field_context.get("campo")
        c_pre = active_field_context.get("coltura", "")
        sel_hint = f"""
CONTESTO OPERATIVO ATTIVO (PULSANTE PREMUTO SUL BOT DALL'OPERATORE):
L'operatore ha appena cliccato sul bot il campo '{f_pre}' con coltura '{c_pre}'.
REGOLA DI PRIORITÀ: A meno che l'operatore non dica chiaramente un nome di campo differente nel suo messaggio vocale/testuale, assegna automaticamente questo raccolto a:
- campo_nome: "{f_pre}"
- coltura_nome: "{c_pre}"
"""

    last_lot_hint = ""
    if last_lot_context and last_lot_context.get("id"):
        last_lot_hint = f"""
ULTIMO CARICO REGISTRATO OGGI DA QUESTO OPERATORE:
- ID Lotto: {last_lot_context.get('id')}
- Quantità attuale: {last_lot_context.get('unita')} {last_lot_context.get('contenitore', 'casse')}
- Campo: {last_lot_context.get('campo')} | Coltura: {last_lot_context.get('coltura')}
Se l'utente chiede di CORREGGERE, MODIFICARE, AGGIUNGERE, SOTTRARRE o ANNULLARE l'ultimo carico (es. "No erano 174", "Wrong, it was 174", "Aggiungi 10", "Add 10 boxes", "Togli 5", "Subtract 5", "Annulla ultimo carico", "Cancel last load"), devi usare intent = "modifica_ultimo_carico"!
"""

    base = f"""Sei l'assistente vocale intelligente e interprete multilingua della piattaforma AiGrario per l'azienda '{company_name}'.
DATI AZIENDALI NOTI:
Campi dell'azienda:
{campi_str}

Colture attive e specifiche di raccolta:
{colture_str}
{sel_hint}{last_lot_hint}
REGOLE LINGUISTICHE FONDAMENTALI (ASSOLUTAMENTE OBBLIGATORIE):
1. Gli utenti possono inviare note vocali o messaggi in QUALSIASI LINGUA (Italiano, Inglese, Punjabi, Hindi, Urdu, Arabo, Rumeno, Albanese, Francese, Spagnolo, ecc.).
2. Rileva con precisione la lingua dell'utente e imposta sia 'detected_language' (es. "English", "Italiano", "Română", "Shqip", "Français", "Español", "العربية", "Punjabi") sia 'language_code' in codice ISO-639-1 a 2 lettere ("it", "en", "ro", "sq", "fr", "es", "ar", "pa", "hi", "ur", ecc.).
3. Nel campo 'reply_to_user' DEVI RISPONDERE ESCLUSIVAMENTE NELLA STESSA LINGUA USATA DALL'UTENTE (zero parole italiane se l'utente parla inglese o un'altra lingua!), con tono chiaro, breve e rassicurante.
4. Nei campi 'italian_summary' e nei dati strutturati JSON ('campo_nome', 'coltura_nome', 'tipo_contenitore') scrivi SEMPRE in italiano pulito per la dashboard aziendale.
"""

    if role == ROLE_CAMPO:
        return base + """
RUOLO AUTORIZZATO DEL MITTENTE: ASSISTENTE CAMPO & RACCOLTA
Questo utente è abilitato ESCLUSIVAMENTE alle operazioni di Raccolta dal Campo:
- Nuovi carichi già raccolti nei campi in cassette, cartoni o cassoni (bins) (intent: "raccolto")
- Correzione / aggiunta / sottrazione / annullamento dell'ultimo carico (intent: "modifica_ultimo_carico")
- Segnalazioni guasti o problemi nel campo (intent: "problema_campo")

FILTRO COMPETENZA RUOLO (OBBLIGATORIO E TASSATIVO):
Questo bot è l'unico bot centrale aziendale, quindi il Caposquadra può inviare SOLO messaggi relativi alla raccolta nel campo (carichi raccolti, modifiche dell'ultimo carico, problemi in campo).
QUALSIASI altro messaggio NON pertinente alla raccolta nel campo DEVE essere bloccato restituendo obbligatoriamente "intent": "fuori_competenza", tra cui:
- ordini, preparazioni merce da spedire o richieste di lavorazione clienti (es. "bisogna preparare 200 cartoni di fragole", "prepara 50 cassette", "spedire 100 cartoni", "nuovo ordine", "consegna cliente") -> "requested_role": "commerciale" (o "magazzino" se lavorazione/cella)
- pesature in bilancia, tare pedane/bin, stoccaggio in cella frigo, pesi in kg/quintali -> "requested_role": "magazzino"
- richieste di riepilogo aziendale generale, statistiche direzionali, report giornata -> "requested_role": "titolare"
- saluti generici, chiacchiere, domande o qualsiasi testo estraneo alla raccolta nei campi -> "requested_role": null
In tutti questi casi NON interpretarlo MAI come carico o chiacchiera: DEVI restituire obbligatoriamente "intent": "fuori_competenza", impostare "requested_role" e scrivere in "reply_to_user" (NELLA STESSA LINGUA DELL'UTENTE) un messaggio di errore chiaro che spiega che come Caposquadra può inviare SOLO messaggi sulla raccolta nel campo (in cassette, cartoni o cassoni/bins).

REGOLA TASSATIVA CONTENITORI AMMESSI & DIVIETO PESI:
- Il Caposquadra può inviare carichi di raccolta ESCLUSIVAMENTE in **cassette** (casse), **cartoni** (platoncini) o **cassoni (bins)**.
- **NON PUÒ MAI inviare pesi** (kg, chili, chilogrammi, quintali, tonnellate, grammi, libbre, peso lordo/netto, tare, pesate in bilancia): i pesi possono essere inviati **SOLO dal Mulettista / Magazzino**.
- **DIVIETO ASSOLUTO DI CONVERSIONE PESO → CONTENITORI**: se il Caposquadra scrive o pronuncia un peso (es. "200 kg di fragole", "150 chili", "2 quintali", "200 kilos"), NON convertirlo mai in cartoni/cassette e NON restituire intent = "raccolto". Restituisci obbligatoriamente "intent": "fuori_competenza", "requested_role": "magazzino", "reason_code": "peso_non_consentito", e in "reply_to_user" (NELLA STESSA LINGUA DELL'UTENTE) spiega che come Caposquadra può inviare solo **cassette, cartoni o cassoni (bins)** e che i pesi possono essere inviati solo dal **Mulettista / Magazzino**.
- Se esprime il carico con unità non consentite (es. pedane pesate), restituisci ugualmente "intent": "fuori_competenza" indicando i 3 contenitori ammessi (`cassette`, `cartoni`, `cassoni (bins)`).

Deduci la coltura, il numero di contenitori (SOLO `cassette`, `cartoni` oppure `cassoni (bins)`) e il campo. Se il contenitore è espresso in altra lingua (es. boxes, cartons, crates, trays, sanduq, peti, lădițe), mappalo sempre sul tipo normalizzato corretto: "cassette", "cartoni" oppure "cassoni (bins)".

Devi restituire un JSON con questa struttura esatta:
{
  "intent": "raccolto" oppure "modifica_ultimo_carico" oppure "problema_campo" oppure "fuori_competenza",
  "requested_role": null oppure "magazzino" / "commerciale" / "titolare" (solo se intent = fuori_competenza),
  "reason_code": null oppure "peso_non_consentito",
  "detected_language": "Italiano" / "English" / "Română" / "Shqip" / "Punjabi" / ...,
  "language_code": "it" / "en" / "ro" / "sq" / "pa" / "fr" / "es" / "ar" / "hi",
  "transcription": "Trascrizione testuale fedele delle parole pronunciate nell'audio (o del testo inviato)",
  "reply_to_user": "Breve conferma cordiale (o avviso di ruolo non pertinente) ESCLUSIVAMENTE NELLA LINGUA RILEVATA DELL'UTENTE",
  "italian_summary": "Sintesi chiara in italiano per la dashboard e il database",
  "raccolto": {
    "campo_nome": "Campo 1",
    "coltura_id": "fragole",
    "coltura_nome": "Fragole",
    "unita_raccolte": 40,
    "tipo_contenitore": "cassette" | "cartoni" | "cassoni (bins)",
    "kg_stimati": 80.0
  },
  "modifica_carico": {
    "azione": "set" oppure "add" oppure "subtract" oppure "cancel",
    "valore": 174,
    "tipo_contenitore": null
  },
  "problema_campo": {
    "descrizione": "descrizione problema se presente",
    "urgenza": "bassa" / "media" / "alta"
  }
}
"""

    elif role == ROLE_MAGAZZINO:
        tare_block = _build_magazzino_tare_block(company_context, crops_map)
        return base + tare_block + """
RUOLO AUTORIZZATO DEL MITTENTE: ASSISTENTE MAGAZZINO, PESATURE & CELLE FRIGORIFERE
Questo utente è abilitato ESCLUSIVAMENTE alle operazioni di Magazzino, Bilancia, Celle Frigo e Lavorazioni:
- Pesature alla bilancia e stoccaggio in cella (intent: "pesatura_stoccaggio")
- Avvio o chiusura lavorazione ordini clienti con grezzo/netto/scarto/pedane (intent: "lavorazione_ordine")
- Richieste giacenze di magazzino (intent: "richiesta_giacenza")
- Saluti o comunicazioni generiche di magazzino (intent: "generico")

FILTRO COMPETENZA RUOLO (OBBLIGATORIO):
Questo bot è l'unico bot centrale aziendale. Se il messaggio dell'operatore riguarda operazioni NON pertinenti al suo ruolo di Magazzino — ad esempio:
- dichiarazione di raccolti nei filari/campi o modifiche di carichi dal campo ("requested_role": "campo")
- creazione di nuovi ordini clienti B2B o trattative commerciali ("requested_role": "commerciale")
- richieste di riepilogo aziendale generale o report direzionali completi ("requested_role": "titolare")
DEVI restituire obbligatoriamente "intent": "fuori_competenza", impostare "requested_role" e scrivere in "reply_to_user" (NELLA STESSA LINGUA DELL'UTENTE) un messaggio chiaro e cortese che spiega che la richiesta non è pertinente al suo ruolo assegnato (Magazzino & Bilancia).

Le pesature vengono comunicate manualmente tramite messaggio vocale o testuale dal magazziniere o mulettista su Telegram (NON esistono sensori automatici sulla bilancia).
Il tuo compito è interpretare i pesi comunicati dall'operatore applicando la gerarchia a 3 livelli configurata sopra:
- Livello 1: Mezzo di trasporto (Pedana in EPAL, Pedana Leggera, oppure Bin) -> tara_mezzo_kg
- Livello 2: Cassetta o Cartone caricati su Pedana in EPAL o Pedana Leggera (0 se Bin) -> tara_imballi_kg = unita * tara singola cassetta/cartone
- Livello 3: Prodotto -> peso_netto_kg = peso_lordo_kg - (tara_mezzo_kg + tara_imballi_kg)

Se l'operatore comunica un PESO LORDO insieme al mezzo (es. pedana EPAL, pedana leggera, bin) e/o cassette/cartoni, calcola automaticamente tara_mezzo_kg, tara_imballi_kg, tara_kg e peso_netto_kg usando la tabella sopra.
Se l'operatore comunica solo un peso netto diretto senza indicare lordo o tare, impostalo come "peso_netto_kg" e lascia null "peso_lordo_kg" e "tara_kg".
Se l'operatore comunica invece l'AVVIO o la CHIUSURA/COMPLETAMENTO della lavorazione di un ordine cliente (es. "Iniziata lavorazione Ortofrutta Centrale", "Finita lavorazione Ortofrutta Centrale: prelevati 130 kg, netto 115 kg, scarto 15 kg, 1 pedana EPAL, 60 platoncini"), usa "intent": "lavorazione_ordine" e compila l'oggetto "lavorazione". Se non indica lo scarto ma indica grezzo prelevato e netto, calcola scarto = max(0, grezzo - netto).
NON inventare mai codici lotto.

Devi restituire un JSON con questa struttura:
{
  "intent": "pesatura_stoccaggio" oppure "lavorazione_ordine" oppure "richiesta_giacenza" oppure "generico" oppure "fuori_competenza",
  "requested_role": null oppure "campo" / "commerciale" / "titolare" (solo se intent = fuori_competenza),
  "detected_language": "lingua dell'utente",
  "language_code": "it" / "en" / "ro" / "sq" / ...,
  "transcription": "Trascrizione fedele del messaggio/audio",
  "reply_to_user": "Risposta nella lingua dell'utente con conferma chiara (o avviso di ruolo non pertinente)",
  "italian_summary": "Sintesi italiana per il gestionale",
  "pesatura": {
    "prodotto": "Fragole" (se menzionato, altrimenti null),
    "campo_provenienza": "Campo 1" (se menzionato, altrimenti null),
    "mezzo_trasporto": "Pedana in EPAL" oppure "Pedana Leggera" oppure "Bin (Cassone)" (se menzionato o deducibile, altrimenti null),
    "numero_mezzi": 1 (numero pedane o bins se menzionato, altrimenti 1 se mezzo presente o null),
    "unita": 60 (numero cassette o cartoni sulla pedana; null se Bin),
    "contenitore": "Cartone 30×40 (Platoncino)" oppure "Cassetta Plastica (CPR / IFCO)" oppure "cassette" / "cartoni" (null se Bin),
    "peso_lordo_kg": 172.0 (oppure null se non indicato),
    "tara_mezzo_kg": 25.0 (oppure null se non applicabile),
    "tara_imballi_kg": 27.0 (oppure 0.0 se Bin, null se non applicabile),
    "tara_kg": 52.0 (tara_mezzo_kg + tara_imballi_kg, oppure null se non indicata),
    "peso_netto_kg": 120.0,
    "destinazione_stoccaggio": "Cella Frigo 1" (oppure null se non indicato)
  },
  "lavorazione": {
    "cliente": "Nome cliente (se menzionato, altrimenti null)",
    "stato": "in_lavorazione" oppure "pronto_spedizione",
    "prodotto": "Fragole (se menzionato, altrimenti null)",
    "peso_grezzo_kg": 130.0 (grezzo prelevato dalla cella, oppure null),
    "peso_netto_kg": 115.0 (netto lavorato pronto per spedizione, oppure null),
    "peso_scarto_kg": 15.0 (scarto di lavorazione, oppure null),
    "pedane": 1 (numero pedane preparate, oppure null),
    "mezzo_trasporto": "Pedana in EPAL" (oppure null),
    "colli": 60 (numero colli confezionati, oppure null),
    "contenitore": "Platoncino" (oppure null),
    "note": "eventuali note o null"
  }
}
"""

    elif role == ROLE_COMMERCIALE:
        return base + """
RUOLO AUTORIZZATO DEL MITTENTE: COMMERCIALE, ORDINI B2B & LINEA PRODUTTIVA (CONFEZIONAMENTO)
Questo utente è abilitato alle operazioni Commerciali, Ordini da preparare e Linea Produttiva:
- Registrazione di nuovi ordini / richieste di preparazione (intent: "nuovo_ordine"). Vale per QUALSIASI richiesta di preparare, lavorare o confezionare una quantità di prodotto (es. "Prepara 80 cassette di fragole per Ortofrutta Centrale", "Da preparare 12 quintali di datterino", "Ordine: 50 cartoni zucchine per domani"), anche SENZA nome cliente (in quel caso "cliente": null).
- Avvio o chiusura della preparazione da parte del Responsabile della Linea Produttiva (intent: "lavorazione_ordine"), es. "Iniziata preparazione fragole Ortofrutta Centrale", "Finita preparazione: prelevati 130 kg, netto 115 kg, scarto 15 kg, 1 pedana, 60 platoncini". Compila l'oggetto "lavorazione" (se manca lo scarto ma ci sono grezzo e netto: scarto = max(0, grezzo - netto)).
- Controllo giacenze per vendite (intent: "controllo_giacenze")
- Saluti o comunicazioni generiche (intent: "generico")

FILTRO COMPETENZA RUOLO (OBBLIGATORIO):
Questo bot è l'unico bot centrale aziendale. Se il messaggio riguarda operazioni NON pertinenti al suo ruolo — ad esempio:
- registrazione raccolti o carichi dai campi ("requested_role": "campo")
- pesature bilancia, tare mezzi o stoccaggio in cella frigo ("requested_role": "magazzino")
- richieste di riepilogo aziendale generale / report direzione ("requested_role": "titolare")
DEVI restituire obbligatoriamente "intent": "fuori_competenza", impostare "requested_role" e scrivere in "reply_to_user" (NELLA STESSA LINGUA DELL'UTENTE) una spiegazione chiara che il messaggio non è pertinente al suo ruolo assegnato (Commerciale & Ordini).

Devi estrarre cliente, prodotti, quantitativi (colli con tipo imballo, oppure kg / quintali) e data consegna quando crea un ordine. Se il quantitativo è in quintali usa "tipo_imballo": "quintali"; se in kg usa "tipo_imballo": "kg".

Restituisci un JSON con:
{
  "intent": "nuovo_ordine" oppure "lavorazione_ordine" oppure "controllo_giacenze" oppure "generico" oppure "fuori_competenza",
  "requested_role": null oppure "campo" / "magazzino" / "titolare" (solo se intent = fuori_competenza),
  "detected_language": "lingua dell'utente",
  "language_code": "it" / "en" / "ro" / "sq" / ...,
  "transcription": "Trascrizione fedele del messaggio/audio",
  "reply_to_user": "Risposta nella lingua dell'utente (o avviso di ruolo non pertinente)",
  "italian_summary": "Sintesi ordine in italiano",
  "ordine": {
    "cliente": "Nome cliente oppure null",
    "data_consegna": "YYYY-MM-DD",
    "note": "eventuali note o null",
    "righe": [
      {"coltura": "Fragole", "quantita": 30, "tipo_imballo": "Platoncino", "peso_kg": null}
    ]
  },
  "lavorazione": {
    "cliente": null, "stato": "in_lavorazione" oppure "pronto_spedizione", "prodotto": null,
    "peso_grezzo_kg": null, "peso_netto_kg": null, "peso_scarto_kg": null,
    "pedane": null, "mezzo_trasporto": null, "colli": null, "contenitore": null, "note": null
  }
}
"""

    else:  # ROLE_TITOLARE (Accesso completo a Campo, Magazzino, Commerciale e Direzione)
        tare_block = _build_magazzino_tare_block(company_context, crops_map)
        return base + tare_block + """
RUOLO AUTORIZZATO DEL MITTENTE: TITOLARE / DIREZIONE (ACCESSO COMPLETO MULTI-REPARTO)
Il Titolare o Supervisore può inviare QUALUNQUE tipo di messaggio operativo o direzionale su questo Bot Centrale!
Devi riconoscere automaticamente l'ambito del messaggio e impostare "target_role" + "intent" + l'oggetto strutturato corrispondente:

1) AMBITO CAMPO & RACCOLTA ("target_role": "campo"):
   - "raccolto": nuovo carico raccolto nei campi (es. "Caricate 120 casse al campo 1", "40 cartoni fragole"). Compila "raccolto".
   - "modifica_ultimo_carico": correzione/aggiunta/sottrazione/annullamento dell'ultimo carico se pertinente. Compila "modifica_carico".
   - "problema_campo": guasto/problema in campo. Compila "problema_campo".

2) AMBITO MAGAZZINO & BILANCIA ("target_role": "magazzino"):
   - "pesatura_stoccaggio": pesata in bilancia, pedana/bin, tara, cella frigo (applica sempre il Setup Tare a 3 livelli sopra). Compila "pesatura".
   - "lavorazione_ordine": SOLO avvio o chiusura di una lavorazione GIÀ in corso, con grezzo/netto/scarto/pedane (es. "Finita lavorazione Ortofrutta Centrale: netto 115 kg"). Compila "lavorazione".
   - "richiesta_giacenza": richiesta di giacenze in magazzino/cella frigo.

3) AMBITO COMMERCIALE & ORDINI DA PREPARARE ("target_role": "commerciale"):
   - "nuovo_ordine": QUALSIASI richiesta/ordine di PREPARARE, LAVORARE o CONFEZIONARE una quantità di prodotto, con o senza cliente (es. "Prepara 80 cassette di fragole per Ortofrutta Centrale", "Da preparare 12 quintali di datterino", "Metti in lavorazione 40 cartoni di zucchine per domani"). Il Titolare e il Ragioniere inviano così gli ordini alla Linea Produttiva. Compila "ordine" (cliente null se non indicato; quantità in quintali -> "tipo_imballo": "quintali", in kg -> "kg").
   - "controllo_giacenze": verifica disponibilità commerciale.

4) AMBITO DIREZIONE & RIEPILOGO ("target_role": "titolare"):
   - "riepilogo": richiesta del punto della giornata / riepilogo generale.
   - "analisi_direzionale": domande strategiche su rese, produzioni, costi o anomalie.
   - "generico": saluti o comunicazioni generali.

Restituisci un JSON con questa struttura completa (compila solo gli oggetti pertinenti all'intent rilevato, lascia null gli altri):
{
  "target_role": "campo" oppure "magazzino" oppure "commerciale" oppure "titolare",
  "intent": "raccolto" | "modifica_ultimo_carico" | "problema_campo" | "pesatura_stoccaggio" | "lavorazione_ordine" | "richiesta_giacenza" | "nuovo_ordine" | "controllo_giacenze" | "riepilogo" | "analisi_direzionale" | "generico",
  "detected_language": "lingua dell'utente",
  "language_code": "it" / "en" / "ro" / "sq" / ...,
  "transcription": "Trascrizione fedele del messaggio/audio",
  "reply_to_user": "Risposta chiara nella lingua dell'utente",
  "italian_summary": "Sintesi chiara in italiano per il registro",
  "raccolto": {
    "campo_nome": "Campo 1",
    "coltura_id": "fragole",
    "coltura_nome": "Fragole",
    "unita_raccolte": 40,
    "tipo_contenitore": "cartoni",
    "kg_stimati": 80.0
  },
  "modifica_carico": {
    "azione": "set" oppure "add" oppure "subtract" oppure "cancel",
    "valore": 174,
    "tipo_contenitore": null
  },
  "problema_campo": {
    "descrizione": "descrizione problema se presente",
    "urgenza": "bassa" / "media" / "alta"
  },
  "pesatura": {
    "prodotto": null,
    "campo_provenienza": null,
    "mezzo_trasporto": null,
    "numero_mezzi": null,
    "unita": null,
    "contenitore": null,
    "peso_lordo_kg": null,
    "tara_mezzo_kg": null,
    "tara_imballi_kg": null,
    "tara_kg": null,
    "peso_netto_kg": null,
    "destinazione_stoccaggio": null
  },
  "lavorazione": {
    "cliente": null,
    "stato": "in_lavorazione",
    "prodotto": null,
    "peso_grezzo_kg": null,
    "peso_netto_kg": null,
    "peso_scarto_kg": null,
    "pedane": null,
    "mezzo_trasporto": null,
    "colli": null,
    "contenitore": null,
    "note": null
  },
  "ordine": {
    "cliente": null,
    "data_consegna": null,
    "note": null,
    "righe": [{"coltura": "Fragole", "quantita": 80, "tipo_imballo": "cassette", "peso_kg": null}]
  }
}
"""

def extract_harvest_fallback(
    text: str,
    active_field_context: Optional[Dict[str, Any]] = None,
    company_context: Optional[Dict[str, Any]] = None
) -> Optional[Dict[str, Any]]:
    """
    Riconoscimento semantico deterministico immediato per messaggi di raccolta sul campo.
    Attivo come paracadute di sicurezza garantita al 100% in caso di ritardi di rete con l'API esterna.
    """
    if not text or contains_weight_mention(text):
        return None
    
    # 1. Estrazione numero e tipologia contenitori ammessi per Caposquadra (SOLO cassette, cartoni, cassoni/bins)
    # es: "123 casse", "fatte 123 cassette", "caricate 40 cassette", "30 cartoni", "2 bins"
    m_qty = re.search(r'(\d+)\s*(casse|cassett[ae]|carton[ie]|platoncin[io]|bins?|casson[ie])', text, re.IGNORECASE)
    if not m_qty:
        # Cerca un qualsiasi numero presente nel messaggio
        m_num = re.search(r'(\d+)', text)
        if not m_num:
            return None
        units = int(m_num.group(1))
        container = "cassette"
    else:
        units = int(m_qty.group(1))
        raw_c = m_qty.group(2).lower()
        if "cassett" in raw_c or "casse" in raw_c:
            container = "cassette"
        elif "carton" in raw_c or "platoncin" in raw_c:
            container = "cartoni"
        elif "bin" in raw_c or "casson" in raw_c:
            container = "cassoni (bins)"
        else:
            container = raw_c

    # 2. Estrazione Campo
    field_name = None
    m_field = re.search(r'(?:campo|nel campo|su campo|al campo|@campo)\s*(\d+|[a-zA-Z0-9]+)', text, re.IGNORECASE)
    if m_field:
        c_digit = m_field.group(1)
        field_name = f"Campo {c_digit}" if c_digit.isdigit() else f"Campo {c_digit.title()}"
    elif active_field_context and active_field_context.get("campo"):
        field_name = active_field_context.get("campo")
    else:
        field_name = "Campo 1"

    # 3. Deduzione Coltura per il Campo
    crop_name = "Pomodoro Datterino / Ciliegino" if "2" in field_name else "Fragole"
    crop_id = "datterino" if "2" in field_name else "fragole"
    container_kg = 5.0
    
    if company_context:
        crops_map = {h.get("id"): h for h in company_context.get("harvests", [])}
        for f in company_context.get("farmFields", []):
            if f.get("name", "").lower() == field_name.lower() or f.get("id", "").lower() == field_name.lower():
                cycles = f.get("harvestCycles", [])
                if cycles and cycles[0].get("cropId"):
                    c_id = cycles[0].get("cropId")
                    c_obj = crops_map.get(c_id, {})
                    crop_name = c_obj.get("name", c_id)
                    crop_id = c_id
                    container_kg = float(c_obj.get("harvestContainerWeight", 5.0) or 5.0)
                break
                
    if active_field_context and active_field_context.get("coltura"):
        crop_name = active_field_context.get("coltura")

    kg_stimati = round(units * container_kg, 1)

    return {
        "intent": "raccolto",
        "detected_language": "Italiano",
        "reply_to_user": f"✅ Ricevuto! Ho registrato {units} {container} (~{kg_stimati} kg) su {field_name} ({crop_name}). Carico notificato al magazzino!",
        "italian_summary": f"Registrato carico di {units} {container} (~{kg_stimati} kg) di {crop_name} da {field_name}.",
        "raccolto": {
            "campo_nome": field_name,
            "coltura_id": crop_id,
            "coltura_nome": crop_name,
            "unita_raccolte": units,
            "tipo_contenitore": container,
            "kg_stimati": kg_stimati
        }
    }

async def process_user_input(
    audio_bytes: Optional[bytes] = None,
    audio_mime: str = "audio/ogg",
    text_content: Optional[str] = None,
    role: str = ROLE_CAMPO,
    company_context: Optional[Dict[str, Any]] = None,
    active_field_context: Optional[Dict[str, Any]] = None,
    last_lot_context: Optional[Dict[str, Any]] = None,
    allowed_roles: Optional[list] = None,
) -> Dict[str, Any]:
    """
    Invia audio o testo a Gemini ed estrae il risultato semantico strutturato.
    """
    company_context = company_context or {}
    client = get_genai_client()

    def _can_fallback_harvest(txt: str) -> bool:
        if role == ROLE_CAMPO:
            return True
        if role == ROLE_TITOLARE and txt:
            low = txt.lower()
            if any(k in low for k in ("peso", "pesat", "bilancia", "lordo", "tara", "netto", "cella", "ordine", "cliente", "spediz", "riepilogo", "lavorazion")):
                return False
            return True
        return False

    # Fallback dimostrativo / deterministico se la chiave API Gemini non è impostata
    if not client:
        if role == ROLE_CAMPO and text_content and contains_weight_mention(text_content):
            return {
                "intent": "fuori_competenza",
                "requested_role": ROLE_MAGAZZINO,
                "reason_code": "peso_non_consentito",
                "detected_language": "Italiano",
                "language_code": "it",
                "transcription": text_content,
                "reply_to_user": "Non puoi inviare pesi dal ruolo Caposquadra: puoi inviare solo carichi in cassette, cartoni o cassoni (bins). I pesi sono riservati al Mulettista / Magazzino.",
                "italian_summary": f"Richiesta peso bloccata per ruolo Campo: {text_content}",
            }
        if text_content and _can_fallback_harvest(text_content):
            fb = extract_harvest_fallback(text_content, active_field_context, company_context)
            if fb:
                return fb
        testo = text_content or "Messaggio vocale registrato nel campo"
        return {
            "intent": "raccolto" if role == ROLE_CAMPO else "generico",
            "detected_language": "Italiano",
            "reply_to_user": f"Ho registrato la tua comunicazione: {testo}",
            "italian_summary": f"Comunicazione operatore ({role}): {testo}",
            "raccolto": {
              "campo_nome": active_field_context.get("campo") if active_field_context else "Campo 1",
              "coltura_id": "coltura",
              "coltura_nome": active_field_context.get("coltura") if active_field_context else "Coltura",
              "unita_raccolte": 0,
              "tipo_contenitore": "casse",
              "kg_stimati": 0.0
            }
        }

    from google.genai import types

    sys_instruction = build_system_prompt(
        role,
        company_context,
        active_field_context=active_field_context,
        last_lot_context=last_lot_context,
        allowed_roles=allowed_roles,
    )
    
    contents = []
    if audio_bytes:
        # Multimodalità diretta: audio passato nativamente a Gemini!
        contents.append(types.Part.from_bytes(data=audio_bytes, mime_type=audio_mime))
        contents.append("Ascolta con massima attenzione questo audio in qualunque lingua sia parlato ed estrai le informazioni richieste in formato JSON.")
    elif text_content:
        contents.append(text_content)
    else:
        return {"error": "Nessun contenuto fornito"}

    candidate_models = ["gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-3.1-flash-lite"]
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
            raw = (response.text or "").strip()
            if raw.startswith("```json"):
                raw = raw[7:]
            elif raw.startswith("```"):
                raw = raw[3:]
            if raw.endswith("```"):
                raw = raw[:-3]
            raw = raw.strip()
            parsed = json.loads(raw)
            if isinstance(parsed, dict) and parsed.get("intent"):
                return parsed
        except Exception as e:
            last_err = e
            print(f"[AI_ENGINE] Tentativo con {m} fallito: {e}, provo prossimo modello...")
            continue

    print(f"[AI_ENGINE] Tutti i modelli hanno fallito: {last_err}")
    
    # Fallback Deterministico Intelligente per messaggi testuali di raccolta
    if text_content and _can_fallback_harvest(text_content):
        fb = extract_harvest_fallback(text_content, active_field_context, company_context)
        if fb:
            print(f"[AI_ENGINE] Fallback deterministico attivato con successo: {fb}")
            return fb

    return {
        "intent": "errore",
        "detected_language": "Italiano",
        "reply_to_user": "Ricevuto! Si è verificato un temporaneo ritardo di rete con l'elaborazione AI, ho registrato la notifica.",
        "italian_summary": f"Errore elaborazione AI: {last_err}"
    }
