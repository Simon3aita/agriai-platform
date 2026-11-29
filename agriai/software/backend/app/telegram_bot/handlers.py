import io
import logging
from aiogram import Router, F, Bot
from aiogram.filters import Command, CommandStart, CommandObject
from aiogram.types import Message
from aiogram.enums import ChatAction, ParseMode

from app.services.harvest_service import harvest_service
from app.services.whisper_client import whisper_client
from app.services.i18n import get_message

logger = logging.getLogger("agriai-telegram-handlers")
router = Router()


@router.message(CommandStart())
async def handle_start(message: Message, command: CommandObject):
    """
    Gestisce l'onboarding dell'operaio:
    /start <CODICE_AZIENDA> <NOME>
    Es: /start AZIENDA01 Mario Rossi
    """
    chat_id = message.chat.id
    user_lang = message.from_user.language_code or "it"
    args = command.args

    if not args or len(args.strip().split()) < 2:
        # Verifica se l'operaio è già registrato
        worker = await harvest_service.get_worker_by_chat_id(chat_id)
        if worker and worker.tenant:
            msg = get_message(
                "already_registered",
                lang=worker.lingua_preferita,
                nome=worker.nome,
                nome_azienda=worker.tenant.nome_azienda
            )
            await message.reply(msg, parse_mode=ParseMode.MARKDOWN)
        else:
            msg = get_message("welcome_unregistered", lang=user_lang)
            await message.reply(msg, parse_mode=ParseMode.MARKDOWN)
        return

    # Estrazione codice azienda e nome
    parts = args.strip().split(maxsplit=1)
    activation_code = parts[0]
    worker_name = parts[1]

    success, reply_text, worker, tenant = await harvest_service.register_worker(
        chat_id=chat_id,
        username=message.from_user.username,
        activation_code=activation_code,
        name=worker_name,
        language=user_lang
    )

    await message.reply(reply_text, parse_mode=ParseMode.MARKDOWN)


@router.message(Command("help"))
async def handle_help(message: Message):
    worker = await harvest_service.get_worker_by_chat_id(message.chat.id)
    lang = worker.lingua_preferita if worker else (message.from_user.language_code or "it")

    help_text = (
        "🌾 *Guida AgriAi — Raccolta in Campo*\n\n"
        "1. *Registrazione:*\n"
        "`/start <CODICE_AZIENDA> <NOME>`\n\n"
        "2. *Registrazione Raccolte:*\n"
        "Invia una **nota vocale** o un **messaggio di testo** indicando quantità, contenitore e prodotto.\n"
        "_Esempi validi:_\n"
        "• '3 cassette pomodori datterini'\n"
        "• '5 cassoni zucchine'\n"
        "• '2 platoncini peperoni'\n\n"
        "L'assistente trascriverà la voce, identificherà il prodotto dal catalogo e calcolerà il peso teorico."
    )
    await message.reply(help_text, parse_mode=ParseMode.MARKDOWN)


@router.message(F.voice | F.audio)
async def handle_voice_message(message: Message, bot: Bot):
    """
    Riceve nota vocale (.ogg/.oga) o audio, invia a Whisper per trascrizione,
    passa il testo all'Agente LLM e salva la raccolta.
    """
    chat_id = message.chat.id
    worker = await harvest_service.get_worker_by_chat_id(chat_id)

    if not worker or not worker.attivo:
        msg = get_message("welcome_unregistered", lang=message.from_user.language_code or "it")
        await message.reply(msg, parse_mode=ParseMode.MARKDOWN)
        return

    await bot.send_chat_action(chat_id=chat_id, action=ChatAction.RECORD_VOICE)

    # 1. Scarica audio da Telegram Bot API
    voice_obj = message.voice or message.audio
    file_id = voice_obj.file_id
    file_info = await bot.get_file(file_id)

    audio_buffer = io.BytesIO()
    await bot.download_file(file_info.file_path, destination=audio_buffer)
    audio_bytes = audio_buffer.getvalue()

    # 2. Invia a microservizio Faster-Whisper
    try:
        whisper_res = await whisper_client.transcribe(
            audio_bytes=audio_bytes,
            filename=f"voice_{file_id}.ogg"
        )
    except Exception as e:
        logger.error(f"Errore trascrizione Whisper per chat {chat_id}: {e}")
        err_msg = get_message("error_generic", lang=worker.lingua_preferita)
        await message.reply(err_msg, parse_mode=ParseMode.MARKDOWN)
        return

    transcript = whisper_res.get("text", "").strip()
    detected_language = whisper_res.get("language", "it")

    if not transcript:
        clarification = get_message("harvest_unrecognized", lang=worker.lingua_preferita)
        await message.reply(clarification, parse_mode=ParseMode.MARKDOWN)
        return

    # Invia indicazione all'utente che stiamo elaborando
    logger.info(f"Operaio {worker.nome} ha detto: '{transcript}' [lingua: {detected_language}]")
    await bot.send_chat_action(chat_id=chat_id, action=ChatAction.TYPING)

    # 3. Elaborazione Agente di Campo & Salvataggio
    success, reply_msg, _ = await harvest_service.process_and_record_harvest(
        worker=worker,
        transcript=transcript,
        detected_language=detected_language
    )

    await message.reply(reply_msg, parse_mode=ParseMode.MARKDOWN)


@router.message(F.text)
async def handle_text_message(message: Message):
    """
    Riceve testo digitato manualmente dal campo (es. '3 cassette datterino').
    """
    chat_id = message.chat.id
    worker = await harvest_service.get_worker_by_chat_id(chat_id)

    if not worker or not worker.attivo:
        msg = get_message("welcome_unregistered", lang=message.from_user.language_code or "it")
        await message.reply(msg, parse_mode=ParseMode.MARKDOWN)
        return

    text = message.text.strip()
    if not text:
        return

    success, reply_msg, _ = await harvest_service.process_and_record_harvest(
        worker=worker,
        transcript=text,
        detected_language=worker.lingua_preferita
    )

    await message.reply(reply_msg, parse_mode=ParseMode.MARKDOWN)
