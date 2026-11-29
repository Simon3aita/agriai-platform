import logging
from typing import Dict, Any, Optional
import httpx
from app.core.config import settings

logger = logging.getLogger("agriai-whisper-client")


class WhisperClient:
    def __init__(self, base_url: Optional[str] = None, timeout: float = 60.0):
        self.base_url = (base_url or settings.WHISPER_SERVICE_URL).rstrip("/")
        self.timeout = timeout

    async def transcribe(self, audio_bytes: bytes, filename: str = "voice.ogg") -> Dict[str, Any]:
        """
        Invia il buffer audio al microservizio Faster-Whisper.
        Restituisce un dizionario contenente:
        - text: testo trascritto
        - language: codice lingua rilevata (it, sq, ar, fr, en, etc.)
        - language_probability: confidenza della lingua
        - duration: durata audio in secondi
        """
        url = f"{self.base_url}/transcribe"
        files = {
            "audio_file": (filename, audio_bytes, "audio/ogg")
        }

        async with httpx.AsyncClient(timeout=self.timeout) as client:
            try:
                response = await client.post(url, files=files)
                response.raise_for_status()
                data = response.json()
                logger.info(
                    f"Trascrizione Whisper ricevuta: '{data.get('text')}' "
                    f"[lingua: {data.get('language')}]"
                )
                return data
            except httpx.HTTPStatusError as e:
                logger.error(f"Errore HTTP da Whisper service: {e.response.status_code} - {e.response.text}")
                raise RuntimeError(f"Whisper service error: {e.response.status_code}")
            except Exception as e:
                logger.error(f"Impossibile contattare il servizio Whisper su {url}: {e}")
                raise RuntimeError(f"Whisper service unavailable: {str(e)}")


whisper_client = WhisperClient()
