import io
import uuid
import datetime
from typing import Optional
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload

from app.core.database import async_session_maker, tenant_scope
from app.models.tenants import Tenant
from app.models.workers import Worker
from app.models.product_catalog import ProductCatalog
from app.models.harvest_logs import HarvestLog


class ExportService:
    async def generate_daily_harvest_excel(
        self,
        tenant_id: uuid.UUID,
        target_date: datetime.date
    ) -> io.BytesIO:
        """
        Genera il file Excel riepilogativo per data e tenant_id.
        Contiene:
        1. Foglio 'Dettaglio Raccolta': registro dettagliato di ogni singola pesata/raccolta.
        2. Foglio 'Riepilogo Totali': aggregazione per operaio e per prodotto/contenitore.
        """
        start_dt = datetime.datetime.combine(target_date, datetime.time.min, tzinfo=datetime.timezone.utc)
        end_dt = datetime.datetime.combine(target_date, datetime.time.max, tzinfo=datetime.timezone.utc)

        # 1. Recupero Dati da Database con RLS
        async with async_session_maker() as session:
            # Tenant info
            stmt_tenant = select(Tenant).where(Tenant.id == tenant_id)
            res_tenant = await session.execute(stmt_tenant)
            tenant = res_tenant.scalar_one_or_none()
            nome_azienda = tenant.nome_azienda if tenant else "Azienda Agricola"

            async with tenant_scope(session, tenant_id=tenant_id):
                stmt_logs = (
                    select(HarvestLog)
                    .options(
                        selectinload(HarvestLog.worker),
                        selectinload(HarvestLog.product)
                    )
                    .where(
                        HarvestLog.tenant_id == tenant_id,
                        HarvestLog.created_at >= start_dt,
                        HarvestLog.created_at <= end_dt
                    )
                    .order_by(HarvestLog.created_at.asc())
                )
                res_logs = await session.execute(stmt_logs)
                logs = res_logs.scalars().all()

        # 2. Creazione Workbook Excel con OpenPyXL
        wb = openpyxl.Workbook()

        # Stili Grafici (AgriAi Green Theme)
        header_fill = PatternFill(start_color="1E4D2B", end_color="1E4D2B", fill_type="solid") # Dark Forest Green
        sub_header_fill = PatternFill(start_color="2D6A4F", end_color="2D6A4F", fill_type="solid")
        zebra_fill = PatternFill(start_color="F2F7F4", end_color="F2F7F4", fill_type="solid")
        total_fill = PatternFill(start_color="D8F3DC", end_color="D8F3DC", fill_type="solid")

        font_title = Font(name="Calibri", size=16, bold=True, color="1E4D2B")
        font_sub = Font(name="Calibri", size=11, italic=True, color="404040")
        font_header = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
        font_bold = Font(name="Calibri", size=11, bold=True, color="000000")
        font_regular = Font(name="Calibri", size=11, color="000000")

        thin_border = Border(
            left=Side(style="thin", color="CCCCCC"),
            right=Side(style="thin", color="CCCCCC"),
            top=Side(style="thin", color="CCCCCC"),
            bottom=Side(style="thin", color="CCCCCC")
        )
        double_bottom_border = Border(
            left=Side(style="thin", color="CCCCCC"),
            right=Side(style="thin", color="CCCCCC"),
            top=Side(style="thin", color="000000"),
            bottom=Side(style="double", color="000000")
        )

        align_center = Alignment(horizontal="center", vertical="center")
        align_left = Alignment(horizontal="left", vertical="center")
        align_right = Alignment(horizontal="right", vertical="center")

        # ---------------------------------------------------------------------
        # FOGLIO 1: DETTAGLIO RACCOLTA
        # ---------------------------------------------------------------------
        ws_det = wb.active
        ws_det.title = "Dettaglio Raccolta"
        ws_det.views.sheetView[0].showGridLines = True

        # Intestazione Aziendale
        ws_det["A1"] = "AgriAi — Registro Giornaliero Raccolta in Campo"
        ws_det["A1"].font = font_title
        ws_det["A2"] = f"Azienda: {nome_azienda} | Data Raccolta: {target_date.strftime('%d/%m/%Y')} | Generato il: {datetime.datetime.now().strftime('%d/%m/%Y %H:%M')}"
        ws_det["A2"].font = font_sub

        headers_det = [
            "Ora",
            "Operaio",
            "Prodotto",
            "Contenitore",
            "Quantità (Colli)",
            "Peso Teorico (kg)",
            "Lingua",
            "Trascrizione Vocale Originale"
        ]

        start_row = 4
        for col_idx, h_text in enumerate(headers_det, start=1):
            cell = ws_det.cell(row=start_row, column=col_idx, value=h_text)
            cell.fill = header_fill
            cell.font = font_header
            cell.alignment = align_center
            cell.border = thin_border
        ws_det.row_dimensions[start_row].height = 25

        current_row = start_row + 1
        total_colli = 0
        total_kg = 0.0

        for log in logs:
            ora_str = log.created_at.astimezone().strftime("%H:%M:%S") if log.created_at else "--:--"
            worker_nome = log.worker.nome if log.worker else "N/D"
            prodotto_nome = log.product.nome_prodotto if log.product else "N/D"
            
            row_data = [
                (ora_str, align_center, "@"),
                (worker_nome, align_left, None),
                (prodotto_nome, align_left, None),
                (log.tipo_contenitore.capitalize(), align_center, None),
                (log.quantita, align_right, "#,##0"),
                (log.peso_teorico_totale_kg, align_right, "#,##0.0"),
                (log.lingua_rilevata or "-", align_center, None),
                (log.trascrizione_originale, align_left, None)
            ]

            fill = zebra_fill if (current_row % 2 == 0) else PatternFill(fill_type=None)

            for col_idx, (val, alignment, num_format) in enumerate(row_data, start=1):
                cell = ws_det.cell(row=current_row, column=col_idx, value=val)
                cell.font = font_regular
                cell.alignment = alignment
                cell.border = thin_border
                if fill.fill_type:
                    cell.fill = fill
                if num_format:
                    cell.number_format = num_format

            total_colli += log.quantita
            total_kg += log.peso_teorico_totale_kg
            ws_det.row_dimensions[current_row].height = 20
            current_row += 1

        # Riga Totali Dettaglio
        ws_det.cell(row=current_row, column=1, value="TOTALE GIORNALIERO").font = font_bold
        ws_det.cell(row=current_row, column=1).alignment = align_left
        ws_det.cell(row=current_row, column=1).fill = total_fill
        ws_det.cell(row=current_row, column=1).border = double_bottom_border

        for c in range(2, 5):
            cell = ws_det.cell(row=current_row, column=c, value="")
            cell.fill = total_fill
            cell.border = double_bottom_border

        c_colli = ws_det.cell(row=current_row, column=5, value=total_colli)
        c_colli.font = font_bold
        c_colli.alignment = align_right
        c_colli.number_format = "#,##0"
        c_colli.fill = total_fill
        c_colli.border = double_bottom_border

        c_kg = ws_det.cell(row=current_row, column=6, value=round(total_kg, 2))
        c_kg.font = font_bold
        c_kg.alignment = align_right
        c_kg.number_format = "#,##0.0"
        c_kg.fill = total_fill
        c_kg.border = double_bottom_border

        for c in range(7, 9):
            cell = ws_det.cell(row=current_row, column=c, value="")
            cell.fill = total_fill
            cell.border = double_bottom_border

        ws_det.row_dimensions[current_row].height = 24

        # Adattamento automatico larghezza colonne
        for col in ws_det.columns:
            max_len = max(len(str(cell.value or "")) for cell in col)
            col_letter = get_column_letter(col[0].column)
            ws_det.column_dimensions[col_letter].width = max(max_len + 3, 12)
        ws_det.column_dimensions["H"].width = 40  # Trascrizione più larga

        # ---------------------------------------------------------------------
        # FOGLIO 2: RIEPILOGO TOTALI (Per Operaio & Per Prodotto)
        # ---------------------------------------------------------------------
        ws_rep = wb.create_sheet(title="Riepilogo Totali")
        ws_rep.views.sheetView[0].showGridLines = True

        ws_rep["A1"] = f"Riepilogo Totali Raccolta — {target_date.strftime('%d/%m/%Y')}"
        ws_rep["A1"].font = font_title

        # Aggregazioni
        worker_summary = {}
        product_summary = {}

        for log in logs:
            w_name = log.worker.nome if log.worker else "Sconosciuto"
            p_name = log.product.nome_prodotto if log.product else "Sconosciuto"
            c_type = log.tipo_contenitore.capitalize()

            # Worker agg
            if w_name not in worker_summary:
                worker_summary[w_name] = {"colli": 0, "kg": 0.0}
            worker_summary[w_name]["colli"] += log.quantita
            worker_summary[w_name]["kg"] += log.peso_teorico_totale_kg

            # Product agg
            prod_key = (p_name, c_type)
            if prod_key not in product_summary:
                product_summary[prod_key] = {"colli": 0, "kg": 0.0}
            product_summary[prod_key]["colli"] += log.quantita
            product_summary[prod_key]["kg"] += log.peso_teorico_totale_kg

        # Tabella 1: Per Prodotto
        ws_rep["A3"] = "Riepilogo per Prodotto"
        ws_rep["A3"].font = Font(name="Calibri", size=13, bold=True, color="1E4D2B")

        prod_headers = ["Prodotto", "Tipo Contenitore", "Totale Colli", "Totale Peso (kg)"]
        for c_idx, h in enumerate(prod_headers, start=1):
            cell = ws_rep.cell(row=4, column=c_idx, value=h)
            cell.fill = sub_header_fill
            cell.font = font_header
            cell.alignment = align_center
            cell.border = thin_border

        r = 5
        for (p_name, c_type), data in sorted(product_summary.items(), key=lambda x: x[0][0]):
            ws_rep.cell(row=r, column=1, value=p_name).alignment = align_left
            ws_rep.cell(row=r, column=2, value=c_type).alignment = align_center
            c1 = ws_rep.cell(row=r, column=3, value=data["colli"])
            c1.alignment = align_right
            c1.number_format = "#,##0"
            c2 = ws_rep.cell(row=r, column=4, value=round(data["kg"], 2))
            c2.alignment = align_right
            c2.number_format = "#,##0.0"

            for c_idx in range(1, 5):
                ws_rep.cell(row=r, column=c_idx).border = thin_border
                ws_rep.cell(row=r, column=c_idx).font = font_regular
            r += 1

        # Tabella 2: Per Operaio
        r_w = r + 2
        ws_rep.cell(row=r_w, column=1, value="Riepilogo per Operaio").font = Font(name="Calibri", size=13, bold=True, color="1E4D2B")
        r_w += 1

        w_headers = ["Operaio", "Totale Colli Raccolti", "Totale Peso Teorico (kg)"]
        for c_idx, h in enumerate(w_headers, start=1):
            cell = ws_rep.cell(row=r_w, column=c_idx, value=h)
            cell.fill = sub_header_fill
            cell.font = font_header
            cell.alignment = align_center
            cell.border = thin_border

        r_w += 1
        for w_name, data in sorted(worker_summary.items(), key=lambda x: x[0]):
            ws_rep.cell(row=r_w, column=1, value=w_name).alignment = align_left
            c1 = ws_rep.cell(row=r_w, column=2, value=data["colli"])
            c1.alignment = align_right
            c1.number_format = "#,##0"
            c2 = ws_rep.cell(row=r_w, column=3, value=round(data["kg"], 2))
            c2.alignment = align_right
            c2.number_format = "#,##0.0"

            for c_idx in range(1, 4):
                ws_rep.cell(row=r_w, column=c_idx).border = thin_border
                ws_rep.cell(row=r_w, column=c_idx).font = font_regular
            r_w += 1

        for col in ws_rep.columns:
            max_len = max(len(str(cell.value or "")) for cell in col)
            col_letter = get_column_letter(col[0].column)
            ws_rep.column_dimensions[col_letter].width = max(max_len + 4, 16)

        # 3. Serializzazione in memoria BytesIO
        output = io.BytesIO()
        wb.save(output)
        output.seek(0)
        return output


export_service = ExportService()
