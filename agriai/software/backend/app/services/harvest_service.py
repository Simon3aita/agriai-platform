import uuid
import logging
from typing import Optional, Tuple, List, Dict, Any

from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.core.database import async_session_maker, tenant_scope
from app.models.tenants import Tenant
from app.models.workers import Worker
from app.models.product_catalog import ProductCatalog
from app.models.harvest_logs import HarvestLog
from app.agents.field_agent import field_agent
from app.services.i18n import get_message

logger = logging.getLogger("agriai-harvest-service")


class HarvestService:
    async def get_worker_by_chat_id(self, chat_id: int) -> Optional[Worker]:
        """
        Recupera il lavoratore tramite il suo telegram_chat_id univoco.
        Usa bypass_rls=True perché a monte non sappiamo ancora a quale tenant appartiene.
        """
        async with async_session_maker() as session:
            async with tenant_scope(session, bypass_rls=True):
                stmt = (
                    select(Worker)
                    .options(selectinload(Worker.tenant))
                    .where(Worker.telegram_chat_id == chat_id)
                )
                res = await session.execute(stmt)
                return res.scalar_one_or_none()

    async def register_worker(
        self,
        chat_id: int,
        username: Optional[str],
        activation_code: str,
        name: str,
        language: str = "it"
    ) -> Tuple[bool, str, Optional[Worker], Optional[Tenant]]:
        """
        Registra o aggiorna l'associazione di un operaio a un'azienda tramite codice attivazione.
        """
        code_clean = activation_code.strip().upper()
        async with async_session_maker() as session:
            # 1. Trova l'azienda
            stmt_tenant = select(Tenant).where(
                Tenant.codice_attivazione == code_clean,
                Tenant.attivo == True
            )
            res_tenant = await session.execute(stmt_tenant)
            tenant = res_tenant.scalar_one_or_none()

            if not tenant:
                logger.warning(f"Tentativo di registrazione con codice azienda errato/inattivo: '{code_clean}'")
                return False, get_message("invalid_activation_code", lang=language), None, None

            # 2. Verifica se l'operaio esiste già
            async with tenant_scope(session, bypass_rls=True):
                stmt_worker = select(Worker).where(Worker.telegram_chat_id == chat_id)
                res_worker = await session.execute(stmt_worker)
                worker = res_worker.scalar_one_or_none()

                if worker:
                    worker.tenant_id = tenant.id
                    worker.nome = name.strip()
                    worker.telegram_username = username
                    worker.lingua_preferita = language[:10]
                    worker.attivo = True
                    logger.info(f"Aggiornato operaio esistente {worker.nome} per tenant {tenant.nome_azienda}")
                else:
                    worker = Worker(
                        tenant_id=tenant.id,
                        telegram_chat_id=chat_id,
                        telegram_username=username,
                        nome=name.strip(),
                        lingua_preferita=language[:10],
                        attivo=True
                    )
                    session.add(worker)
                    logger.info(f"Creato nuovo operaio {worker.nome} per tenant {tenant.nome_azienda}")

                await session.commit()
                await session.refresh(worker)

                msg = get_message(
                    "registered_success",
                    lang=worker.lingua_preferita,
                    nome=worker.nome,
                    nome_azienda=tenant.nome_azienda
                )
                return True, msg, worker, tenant

    async def get_tenant_catalog(self, tenant_id: uuid.UUID) -> List[Dict[str, Any]]:
        """
        Recupera il catalogo prodotti attivo per il tenant con RLS attivo.
        """
        async with async_session_maker() as session:
            async with tenant_scope(session, tenant_id=tenant_id):
                stmt = select(ProductCatalog).where(
                    ProductCatalog.tenant_id == tenant_id,
                    ProductCatalog.attivo == True
                )
                res = await session.execute(stmt)
                products = res.scalars().all()
                return [
                    {
                        "id": str(p.id),
                        "nome_prodotto": p.nome_prodotto,
                        "sinonimi": p.sinonimi or [],
                        "tipo_contenitore": p.tipo_contenitore,
                        "peso_standard_kg": float(p.peso_standard_kg)
                    }
                    for p in products
                ]

    async def process_and_record_harvest(
        self,
        worker: Worker,
        transcript: str,
        detected_language: Optional[str] = None
    ) -> Tuple[bool, str, Optional[HarvestLog]]:
        """
        Elabora la trascrizione tramite l'Agente AI di Campo (Ollama),
        valida il prodotto rispetto al catalogo del tenant,
        calcola i pesi e salva il log della raccolta.
        """
        lang = worker.lingua_preferita or detected_language or "it"

        # 1. Recupera catalogo prodotti per questo specifico tenant
        catalog = await self.get_tenant_catalog(worker.tenant_id)
        if not catalog:
            logger.warning(f"Tenant {worker.tenant_id} non ha prodotti attivi nel catalogo.")
            msg = get_message("harvest_unrecognized", lang=lang)
            return False, msg, None

        # 2. Estrazione dati con Ollama FieldAgent
        extraction = await field_agent.extract_harvest(
            transcript=transcript,
            catalog=catalog,
            language=detected_language or lang
        )

        if not extraction.valid or not extraction.prodotto_matched_id or not extraction.quantita:
            logger.info(f"Estrazione non valida per trascrizione: '{transcript}'. Note: {extraction.note_errore}")
            msg = get_message("harvest_unrecognized", lang=lang)
            return False, msg, None

        # 3. Trova prodotto corrispondente nel catalogo per peso standard
        matched_product = next(
            (p for p in catalog if p["id"] == extraction.prodotto_matched_id),
            None
        )

        if not matched_product:
            logger.error(f"ID prodotto estratto non trovato nel catalogo in memoria: {extraction.prodotto_matched_id}")
            msg = get_message("harvest_unrecognized", lang=lang)
            return False, msg, None

        quantita = extraction.quantita
        peso_std = matched_product["peso_standard_kg"]
        peso_teorico_totale = round(quantita * peso_std, 2)
        tipo_contenitore = extraction.tipo_contenitore or matched_product["tipo_contenitore"]
        prodotto_nome = matched_product["nome_prodotto"]

        # 4. Salva nel DB con RLS
        async with async_session_maker() as session:
            async with tenant_scope(session, tenant_id=worker.tenant_id):
                harvest_log = HarvestLog(
                    tenant_id=worker.tenant_id,
                    worker_id=worker.id,
                    product_id=uuid.UUID(matched_product["id"]),
                    tipo_contenitore=tipo_contenitore,
                    quantita=quantita,
                    peso_teorico_totale_kg=peso_teorico_totale,
                    trascrizione_originale=transcript,
                    lingua_rilevata=detected_language
                )
                session.add(harvest_log)
                await session.commit()
                await session.refresh(harvest_log)

                logger.info(
                    f"Raccolta registrata con successo: log_id={harvest_log.id}, "
                    f"tenant={worker.tenant_id}, worker={worker.nome}, "
                    f"{quantita} x {tipo_contenitore} di {prodotto_nome} (~{peso_teorico_totale} kg)"
                )

                msg = get_message(
                    "harvest_confirmed",
                    lang=lang,
                    quantita=quantita,
                    tipo_contenitore=tipo_contenitore.capitalize(),
                    prodotto_nome=prodotto_nome,
                    peso_totale=peso_teorico_totale
                )
                return True, msg, harvest_log


harvest_service = HarvestService()
