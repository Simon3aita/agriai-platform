import asyncio
import logging
from typing import Optional

from aiogram import Bot, Dispatcher
from aiogram.enums import ParseMode
from aiogram.client.default import DefaultBotProperties

from app.core.config import settings
from app.telegram_bot.handlers import router

logger = logging.getLogger("agriai-telegram-bot")

bot_instance: Optional[Bot] = None
dp_instance: Optional[Dispatcher] = None
polling_task: Optional[asyncio.Task] = None


async def start_telegram_bot():
    """
    Inizializza ed avvia il bot Telegram in modalità long-polling come task asincrono di background.
    """
    global bot_instance, dp_instance, polling_task

    token = settings.TELEGRAM_BOT_TOKEN
    if not token or token == "your_telegram_bot_token_here":
        logger.warning(
            "TELEGRAM_BOT_TOKEN non configurato o placeholder. "
            "Il bot Telegram non sarà avviato. Configura TELEGRAM_BOT_TOKEN nel file .env."
        )
        return

    logger.info("Inizializzazione Bot Telegram AgriAi...")
    bot_instance = Bot(
        token=token,
        default=DefaultBotProperties(parse_mode=ParseMode.MARKDOWN)
    )
    dp_instance = Dispatcher()
    dp_instance.include_router(router)

    # Verifica connessione alle Telegram Bot API
    try:
        bot_info = await bot_instance.get_me()
        logger.info(f"Bot Telegram avviato con successo: @{bot_info.username} (ID: {bot_info.id})")
    except Exception as e:
        logger.error(f"Errore connessione Telegram Bot API: {e}")
        return

    # Avvio polling in background
    async def poll_runner():
        try:
            logger.info("Avvio long polling Telegram...")
            # Drop pending updates per evitare messaggi arretrati all'avvio
            await bot_instance.delete_webhook(drop_pending_updates=True)
            await dp_instance.start_polling(
                bot_instance,
                polling_timeout=settings.TELEGRAM_POLLING_TIMEOUT
            )
        except asyncio.CancelledError:
            logger.info("Task long polling Telegram interrotto.")
        except Exception as e:
            logger.error(f"Errore durante il long polling: {e}", exc_info=True)

    polling_task = asyncio.create_task(poll_runner())


async def stop_telegram_bot():
    """
    Arresto pulito del bot Telegram e chiusura della sessione HTTP.
    """
    global bot_instance, dp_instance, polling_task

    if polling_task and not polling_task.done():
        logger.info("Arresto long polling Telegram...")
        polling_task.cancel()
        try:
            await polling_task
        except asyncio.CancelledError:
            pass

    if bot_instance:
        logger.info("Chiusura sessione bot Telegram...")
        await bot_instance.session.close()

    logger.info("Bot Telegram arrestato con successo.")
