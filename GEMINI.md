# Regole Obbligatorie di Progetto — AiGrario (`AI AGRICOLTURA`)

## 1. Deploy Online Obbligatorio ad Ogni Modifica (`app.aigrario.it`)
Ogni modifica al codice o alle pagine dell'applicazione **NON** deve mai rimanere solo in locale nella cartella del progetto: **al termine di ogni intervento che modifica file dell'app devi sempre pubblicare tutto online**.

### Procedura obbligatoria dopo ogni modifica:
1. **Nuovi file / pagine HTML**: se crei una nuova pagina HTML o risorsa runtime, aggiungila subito a `RUNTIME_FILES` in `deploy_rpi.py` e aggiungi la relativa rotta in `main.py` affinché sia raggiungibile su `https://app.aigrario.it`.
2. **Verifica pre-deploy**: esegui i controlli di sintassi (`python3 -m py_compile` sui `.py` modificati, `node --check` sui `.js` modificati, validazione JSON se modificati).
3. **Deploy live su Raspberry Pi (`app.aigrario.it`)**: esegui sempre:
   ```bash
   python3 deploy_rpi.py
   ```
   *(Lo script aggiorna `/home/pi/aigrario` in sicurezza senza toccare `aziende_data/`, `aziende_registry.json`, `agriai_harvest.db` né `.env`, e riavvia il servizio).*
4. **Sincronizzazione GitHub**: esegui `git add` sui file del task, `git commit` con messaggio chiaro e `git push origin main`.
5. **Verifica live online**: controlla con `curl` su `https://app.aigrario.it/...` che le modifiche siano effettivamente servite online (HTTP 200 e contenuto aggiornato) prima di rispondere all'utente.

## 2. Sito Vetrina (`aigrario.it` su VHosting)
- I file in `vhosting_deploy/aigrario_it_vetrina/` appartengono al sito vetrina pubblico `https://aigrario.it/` ospitato su VHosting (separato dal Raspberry Pi di `app.aigrario.it`).
- Dopo ogni modifica ai file dentro `vhosting_deploy/aigrario_it_vetrina/`, esegui sempre:
  ```bash
  python3 deploy_vhosting.py
  ```
  *(Carica i file in `/httpdocs` su VHosting via FTPS cifrato usando le credenziali in `.env`)* e verifica online con `curl` su `https://aigrario.it/`.

## 3. Sicurezza Dati Aziendali & Archivio Backup
- Non sovrascrivere né cancellare mai `aziende_data/`, `aziende_registry.json`, `agriai_harvest.db` o `.env` sul server remoto.
- La cartella esterna `/Users/simoneaita/Documents/AI_AGRICOLTURA_BACKUP_2026-12-03` è un **archivio congelato di solo backup**: non va mai modificata né usata per nuovi sviluppi. La cartella attiva contiene esclusivamente i file live di produzione sincronizzati 1:1 con `app.aigrario.it` e GitHub.

## 4. Regola Generale Nomi Operatori (Nome + Iniziale Puntata del Cognome)
- In **tutta l'applicazione** (dashboard web, tabelle, pop-up, chat, registri e **tutti i messaggi/notifiche Telegram**), i nomi di operatori, capisquadra, mulettisti, magazzinieri, ragionieri e titolari devono essere sempre mostrati nel formato **Nome + iniziale puntata del cognome** (es. `Aldo G.`, `Simone A.`).
- Usa sempre `_formatShortPersonName(...)` sul frontend (`00_core_state.js`) e `_format_short_person_name(...)` sul backend (`main.py`), mantenendo il nome completo solo in anagrafica/DB per il matching interno.
