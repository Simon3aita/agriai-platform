import json
import re
import logging
from typing import List, Dict, Any, Optional
from pydantic import BaseModel, Field
import httpx

from app.core.config import settings

logger = logging.getLogger("agriai-field-agent")


class HarvestExtractionResult(BaseModel):
    valid: bool = Field(description="True se l'estrazione è univoca e valida, False se ambigua o non riconosciuta")
    prodotto_matched_id: Optional[str] = Field(default=None, description="UUID del prodotto riconosciuto nel catalogo")
    prodotto_nome: Optional[str] = Field(default=None, description="Nome ufficiale del prodotto dal catalogo")
    tipo_contenitore: Optional[str] = Field(default=None, description="Tipo di contenitore (es. cassetta, cassone, platoncino)")
    quantita: Optional[int] = Field(default=None, description="Quantità numerica intera dei colli/contenitori raccolti")
    note_errore: Optional[str] = Field(default=None, description="Motivo dell'invalidità o ambiguità")


class FieldAgent:
    def __init__(
        self,
        base_url: Optional[str] = None,
        model: Optional[str] = None,
        timeout: float = 60.0
    ):
        self.base_url = (base_url or settings.OLLAMA_BASE_URL).rstrip("/")
        self.model = model or settings.OLLAMA_MODEL
        self.timeout = timeout

    def _build_system_prompt(self, catalog_items: List[Dict[str, Any]]) -> str:
        catalog_formatted = json.dumps(catalog_items, ensure_ascii=False, indent=2)
        return f"""Sei l'Agente AI di Campo per AgriAi. Il tuo unico compito è estrarre con precisione millimetrica i dati della raccolta agricola registrata da un operaio dal campo.

CATALOGO PRODOTTI DISPONIBILE PER QUESTA AZIENDA:
{catalog_formatted}

REGOLE CRUCIALI DI ESTRAZIONE:
1. L'operaio può parlare o scrivere in Italiano, Albanese, Arabo, Francese, Inglese o dialetti locali.
2. Identifica:
   - Prodotto: confronta le parole dell'operaio con 'nome_prodotto' e la lista 'sinonimi' nel catalogo. Il match deve essere certo.
   - Tipo Contenitore: es. "cassetta", "cassette", "cassa", "box", "arka", "cassone", "cassoni", "bins", "platoncino", "platoncini". Mappa sul 'tipo_contenitore' corrispondente.
   - Quantità: un numero intero positivo (es. "3", "tre", "cinque", "10"). Se mancano unità o quantità, l'estrazione non è valida.
3. Se il prodotto NON è presente nel catalogo dell'azienda, o se la quantità o il contenitore non sono chiari o mancano del tutto, devi tassativamente rispondere con:
   "valid": false, "prodotto_matched_id": null, "prodotto_nome": null, "tipo_contenitore": null, "quantita": null, "note_errore": "<spiegazione sintetica>"
4. Se invece tutti i campi sono stati identificati con certezza, rispondi con:
   "valid": true, "prodotto_matched_id": "<uuid-dal-catalogo>", "prodotto_nome": "<nome_prodotto-dal-catalogo>", "tipo_contenitore": "<tipo_contenitore>", "quantita": <numero-intero>, "note_errore": null
5. Devi rispondere ESCLUSIVAMENTE in formato JSON valido conforme allo schema, senza testo introduttivo, markdown o commenti aggiuntivi.
"""

    async def extract_harvest(
        self,
        transcript: str,
        catalog: List[Dict[str, Any]],
        language: str = "it"
    ) -> HarvestExtractionResult:
        """
        Interroga Ollama con lo schema rigido Pydantic per estrarre la raccolta.
        """
        if not transcript or not transcript.strip():
            return HarvestExtractionResult(
                valid=False,
                note_errore="Trascrizione vocale o testo vuoto."
            )

        if not catalog:
            return HarvestExtractionResult(
                valid=False,
                note_errore="Nessun prodotto presente nel catalogo dell'azienda."
            )

        system_prompt = self._build_system_prompt(catalog)
        user_message = (
            f"Trascrizione operaio: \"{transcript.strip()}\"\n"
            f"Lingua rilevata: {language}\n\n"
            "Estrai i dati e restituisci il JSON:"
        )

        url = f"{self.base_url}/api/chat"
        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_message}
            ],
            "format": "json",
            "stream": False,
            "options": {
                "temperature": 0.0,
                "top_p": 0.1
            }
        }

        async with httpx.AsyncClient(timeout=self.timeout) as client:
            try:
                response = await client.post(url, json=payload)
                response.raise_for_status()
                res_data = response.json()
                content = res_data.get("message", {}).get("content", "").strip()

                logger.info(f"Risposta LLM grezza: {content}")

                # Pulizia se presenti blocchi di codice markdown ```json ... ```
                cleaned_content = re.sub(r"^```(?:json)?\s*", "", content, flags=re.MULTILINE)
                cleaned_content = re.sub(r"```\s*$", "", cleaned_content, flags=re.MULTILINE).strip()

                parsed_json = json.loads(cleaned_content)
                result = HarvestExtractionResult(**parsed_json)
                return result

            except httpx.ConnectError:
                logger.error(f"Connessione fallita verso Ollama su {url}.")
                return HarvestExtractionResult(
                    valid=False,
                    note_errore="Servizio AI Ollama temporaneamente non raggiungibile."
                )
            except json.JSONDecodeError as jde:
                logger.error(f"Errore decodifica JSON da Ollama: {jde}. Raw content: {content}")
                return HarvestExtractionResult(
                    valid=False,
                    note_errore="Impossibile interpretare il formato JSON restituito dall'AI."
                )
            except Exception as e:
                logger.error(f"Errore durante l'elaborazione LLM: {e}", exc_info=True)
                return HarvestExtractionResult(
                    valid=False,
                    note_errore=f"Errore agente AI: {str(e)}"
                )


field_agent = FieldAgent()
