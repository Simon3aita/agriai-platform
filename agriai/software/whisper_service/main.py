import os
import io
import time
import logging
import tempfile
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI, UploadFile, File, HTTPException, status
from pydantic import BaseModel
import ctranslate2
from faster_whisper import WhisperModel

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
logger = logging.getLogger("agriai-whisper")

# Configuration via Environment Variables
MODEL_NAME = os.getenv("WHISPER_MODEL", "large-v3-turbo")
REQUESTED_DEVICE = os.getenv("WHISPER_DEVICE", "cuda").lower()
REQUESTED_COMPUTE_TYPE = os.getenv("WHISPER_COMPUTE_TYPE", "float16")

model_instance: Optional[WhisperModel] = None
active_device: str = "cpu"
active_compute_type: str = "int8"


def init_model():
    global model_instance, active_device, active_compute_type

    cuda_available = ctranslate2.get_cuda_device_count() > 0
    if REQUESTED_DEVICE == "cuda" and cuda_available:
        active_device = "cuda"
        active_compute_type = REQUESTED_COMPUTE_TYPE
        logger.info(
            f"Using GPU (CUDA). Device count: {ctranslate2.get_cuda_device_count()}"
        )
    else:
        active_device = "cpu"
        active_compute_type = "int8"
        if REQUESTED_DEVICE == "cuda" and not cuda_available:
            logger.warning(
                "CUDA requested but no CUDA device detected by CTranslate2. Falling back to CPU (int8)."
            )
        else:
            logger.info("Using CPU device.")

    logger.info(
        f"Loading Faster-Whisper model '{MODEL_NAME}' on {active_device} (compute_type: {active_compute_type})..."
    )
    start_time = time.time()
    model_instance = WhisperModel(
        MODEL_NAME,
        device=active_device,
        compute_type=active_compute_type,
        download_root=os.getenv("WHISPER_DOWNLOAD_ROOT", "/root/.cache/whisper")
    )
    logger.info(f"Model loaded successfully in {time.time() - start_time:.2f} seconds.")


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_model()
    yield
    logger.info("Shutting down Faster-Whisper service.")


app = FastAPI(
    title="AgriAi Faster-Whisper Service",
    description="Microservizio ASR GPU locale con Faster-Whisper per trascrizione vocale in campo",
    version="1.0.0",
    lifespan=lifespan
)


class TranscriptionResponse(BaseModel):
    text: str
    language: str
    language_probability: float
    duration: float
    processing_time_seconds: float
    model: str
    device: str


@app.get("/health")
def health():
    return {
        "status": "healthy" if model_instance is not None else "initializing",
        "model": MODEL_NAME,
        "device": active_device,
        "compute_type": active_compute_type,
        "cuda_available": ctranslate2.get_cuda_device_count() > 0
    }


@app.post("/transcribe", response_model=TranscriptionResponse)
async def transcribe(audio_file: UploadFile = File(...)):
    """
    Riceve un file audio (.ogg, .oga, .wav, .mp3, ecc.) e restituisce:
    - Testo trascritto
    - Lingua rilevata automaticamente (it, sq, ar, fr, en, ...)
    - Accuratezza lingua e durata
    """
    if model_instance is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Modello Whisper non ancora inizializzato."
        )

    filename = audio_file.filename or "audio.ogg"
    suffix = os.path.splitext(filename)[1] or ".ogg"

    start_proc = time.time()
    
    # Save audio temporarily for faster-whisper / ffmpeg processing
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
        temp_path = tmp.name
        content = await audio_file.read()
        tmp.write(content)

    try:
        segments, info = model_instance.transcribe(
            temp_path,
            beam_size=5,
            vad_filter=True,
            vad_parameters=dict(min_silence_duration_ms=500)
        )

        # Iterate over generator segments to build complete text
        transcript_parts = []
        for segment in segments:
            transcript_parts.append(segment.text.strip())

        full_text = " ".join(transcript_parts).strip()
        proc_time = round(time.time() - start_proc, 3)

        logger.info(
            f"Trascrizione completata: '{full_text}' "
            f"[Lingua: {info.language} ({info.language_probability:.2f}), Durata audio: {info.duration:.2f}s, Elaborazione: {proc_time}s]"
        )

        return TranscriptionResponse(
            text=full_text,
            language=info.language,
            language_probability=round(info.language_probability, 4),
            duration=round(info.duration, 2),
            processing_time_seconds=proc_time,
            model=MODEL_NAME,
            device=active_device
        )
    except Exception as e:
        logger.error(f"Errore durante la trascrizione dell'audio: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Errore trascrizione audio: {str(e)}"
        )
    finally:
        if os.path.exists(temp_path):
            try:
                os.remove(temp_path)
            except Exception:
                pass
