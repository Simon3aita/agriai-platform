"""
Generatore di Scheda_Colture_Sesti_Confezioni.xlsx
Include:
- Foglio 1: SCHEDA_COLTURE (Sesti, Baulatura, Contenitore Raccolta + Peso, Contenitore Vendita + Peso, Confezione Vendita + Peso, Prezzo, Note)
- Foglio 2: CALCOLO_IMPIANTO (Calcolo densita piante e dosi seme per 1.000 m2 e per ettaro)
- Foglio 3: STANDARD_PALLET (Specifiche EPAL e LEGG.)
"""
import zipfile
import os

CROPS = [
    {
        'coltura': 'Fragola', 'metodo': 'Piantina', 'baule': '120 cm', 'sesto': '25 × 30 cm (2 file)',
        'c_racc': 'Cartone', 'p_racc': 5.0,
        'c_vend': 'Cartone', 'p_vend': 5.0,
        'conf_vend': 'Vaschetta 500 g', 'p_conf': 0.50, 'prezzo': 4.50,
        'note': 'Baule 120 cm, 2 file binate a 30 cm. 10 vaschette da 500g per cartone da 5 kg.'
    },
    {
        'coltura': 'Pomodoro Datterino / Ciliegino', 'metodo': 'Piantina', 'baule': '180 cm', 'sesto': '90 × 30 cm (2 file)',
        'c_racc': 'Cassa', 'p_racc': 5.0,
        'c_vend': 'Cassetta / Cartone', 'p_vend': 5.0,
        'conf_vend': 'Cestino 500 g', 'p_conf': 0.50, 'prezzo': 1.80,
        'note': 'Baule 180 cm, 2 file binate. Formati vendita 3 - 5 kg (10 cestini x 500g).'
    },
    {
        'coltura': 'Pomodoro Normale / da Tavola', 'metodo': 'Piantina', 'baule': '180 cm', 'sesto': '90 × 30 cm (2 file)',
        'c_racc': 'Cassa', 'p_racc': 20.0,
        'c_vend': 'Cassetta', 'p_vend': 10.0,
        'conf_vend': 'Alveolo / Strato', 'p_conf': 1.00, 'prezzo': 1.40,
        'note': 'Sesto e baule come Datterino; cassa raccolta 20 kg; tagli vendita 3/5/10 kg.'
    },
    {
        'coltura': 'Pomodoro da Industria', 'metodo': 'Piantina', 'baule': '180 cm', 'sesto': '90 × 30 cm (2 file)',
        'c_racc': 'Cassone (Bins)', 'p_racc': 25.0,
        'c_vend': 'Cassone (Bins)', 'p_vend': 25.0,
        'conf_vend': 'Sfuso conferimento', 'p_conf': 25.00, 'prezzo': 0.22,
        'note': 'Coltura da industria; conferimento in cassone/bins sfuso.'
    },
    {
        'coltura': 'Finocchi', 'metodo': 'Piantina', 'baule': '100 cm', 'sesto': '100 × 25 cm (1 fila)',
        'c_racc': 'Cassone (Bins)', 'p_racc': 35.0,
        'c_vend': 'Cassetta', 'p_vend': 5.0,
        'conf_vend': 'Bauletto / Sfuso', 'p_conf': 1.00, 'prezzo': 1.10,
        'note': 'Raccolta in bins 30-35 kg; lavorazione e calibratura in cassetta 5 kg.'
    },
    {
        'coltura': 'Fagiolini', 'metodo': 'Seme', 'baule': 'Fila (50 cm)', 'sesto': '50 × 10 cm (1,5 kg seme / 1.000 m²)',
        'c_racc': 'Cassa', 'p_racc': 5.0,
        'c_vend': 'Cartone', 'p_vend': 4.0,
        'conf_vend': 'Vaschetta 500 g', 'p_conf': 0.50, 'prezzo': 2.80,
        'note': 'Semina diretta 1,5 kg / 1.000 m²; raccolta in cassa 3-5 kg; vendita cartone 3,5-4,4 kg.'
    },
    {
        'coltura': 'Piselli', 'metodo': 'Seme', 'baule': 'Fila (45 cm)', 'sesto': '45 × 8 cm (8 kg seme / 1.000 m²)',
        'c_racc': 'Cassa', 'p_racc': 10.0,
        'c_vend': 'Cassetta', 'p_vend': 5.0,
        'conf_vend': 'Vaschetta / Busta 500 g', 'p_conf': 0.50, 'prezzo': 2.60,
        'note': 'Semina diretta leguminose 8 kg/1000m²; raccolta in cassa 10 kg; vendita 5 kg.'
    },
    {
        'coltura': 'Melanzane', 'metodo': 'Piantina', 'baule': '120 cm', 'sesto': '120 × 50 cm (1 fila)',
        'c_racc': 'Cassa', 'p_racc': 20.0,
        'c_vend': 'Cassetta', 'p_vend': 10.0,
        'conf_vend': 'Alveolo / Strato', 'p_conf': 1.00, 'prezzo': 1.30,
        'note': 'Trapianto su baule 120 cm; raccolta in cassa 15-20 kg; vendita in cassetta 5-10 kg.'
    },
    {
        'coltura': 'Zucchine', 'metodo': 'Piantina', 'baule': '120 cm', 'sesto': '120 × 80 cm (1 fila)',
        'c_racc': 'Cassa', 'p_racc': 10.0,
        'c_vend': 'Cassetta', 'p_vend': 5.0,
        'conf_vend': 'Vassoio filmato 1 kg', 'p_conf': 1.00, 'prezzo': 1.50,
        'note': 'Trapianto su baule 120 cm; raccolta cassa 8-10 kg; vendita cassetta 5 kg.'
    },
    {
        'coltura': 'Peperoni', 'metodo': 'Piantina', 'baule': '120 cm', 'sesto': '120 × 40 cm (1 fila)',
        'c_racc': 'Cassa', 'p_racc': 20.0,
        'c_vend': 'Cassetta', 'p_vend': 10.0,
        'conf_vend': 'Tricolore Flowpack 1 kg', 'p_conf': 1.00, 'prezzo': 1.40,
        'note': 'Trapianto su baule 120 cm; raccolta cassa 15-20 kg; vendita cassetta 5-10 kg.'
    }
]

def col_letter(col_idx):
    # 1-indexed
    res = ''
    while col_idx > 0:
        col_idx, rem = divmod(col_idx - 1, 26)
        res = chr(65 + rem) + res
    return res

def cell_xml(col_idx, row_idx, val, is_header=False):
    ref = f"{col_letter(col_idx)}{row_idx}"
    if isinstance(val, (int, float)):
        return f'<c r="{ref}"><v>{val}</v></c>'
    else:
        # safe xml string
        s = str(val).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
        return f'<c r="{ref}" t="inlineStr"><is><t>{s}</t></is></c>'

def build_sheet1():
    rows_xml = []
    # Titolo
    rows_xml.append(f'<row r="1">{cell_xml(1, 1, "AGRIAGENT AI — SCHEDA COLTURE: SESTI, RACCOLTA & CONFEZIONI DI VENDITA")}</row>')
    rows_xml.append(f'<row r="2">{cell_xml(1, 2, "Parametri completi di propagazione, baulatura, contenitore di raccolta, contenitore di vendita e confezione al dettaglio.")}</row>')
    
    headers = [
        "Tipologia Coltura",
        "Metodo Propagazione",
        "Baulatura (cm)",
        "Sesto d'Impianto / Seme",
        "Contenitore di Raccolta",
        "Peso Contenitore Raccolta (Kg)",
        "Contenitore di Vendita",
        "Peso Contenitore Vendita (Kg)",
        "Confezione di Vendita",
        "Peso Confezione Vendita (Kg)",
        "Prezzo Indicativo (€/Kg)",
        "Note Tecniche & Confezionamento"
    ]
    
    h_cells = "".join([cell_xml(i + 1, 4, h, is_header=True) for i, h in enumerate(headers)])
    rows_xml.append(f'<row r="4">{h_cells}</row>')
    
    for row_idx, c in enumerate(CROPS, start=5):
        vals = [
            c['coltura'],
            c['metodo'],
            c['baule'],
            c['sesto'],
            c['c_racc'],
            c['p_racc'],
            c['c_vend'],
            c['p_vend'],
            c['conf_vend'],
            c['p_conf'],
            c['prezzo'],
            c['note']
        ]
        row_cells = "".join([cell_xml(col_idx + 1, row_idx, val) for col_idx, val in enumerate(vals)])
        rows_xml.append(f'<row r="{row_idx}">{row_cells}</row>')
        
    return f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    {"".join(rows_xml)}
  </sheetData>
</worksheet>'''

def build_sheet2():
    # Calcolo fabbisogno piante
    rows_xml = []
    rows_xml.append(f'<row r="1">{cell_xml(1, 1, "CALCOLO FABBISOGNO PIANTINE E SEME (SESTO D IMPIANTO)")}</row>')
    headers = [
        "Coltura", "Metodo", "Interfila (m)", "Distanza Fila (m)", "File per Baule",
        "Piante/Seme per 1.000 m²", "Piante/Seme per Ettaro (10.000 m²)", "Note Fabbisogno"
    ]
    h_cells = "".join([cell_xml(i + 1, 3, h) for i, h in enumerate(headers)])
    rows_xml.append(f'<row r="3">{h_cells}</row>')
    
    calc_rows = [
        ("Fragola", "Piantina", 1.20, 0.30, 2, 5556, 55560, "Baule 120 cm binato (2 file)"),
        ("Pomodoro Datterino", "Piantina", 1.80, 0.30, 2, 3704, 37040, "Baule 180 cm binato (2 file)"),
        ("Pomodoro Normale", "Piantina", 1.80, 0.30, 2, 3704, 37040, "Baule 180 cm binato (2 file)"),
        ("Pomodoro Industria", "Piantina", 1.80, 0.30, 2, 3704, 37040, "Baule 180 cm binato (2 file)"),
        ("Finocchi", "Piantina", 1.00, 0.25, 1, 4000, 40000, "Baule 100 cm fila singola"),
        ("Fagiolini", "Seme", 0.50, 0.10, 1, "1,5 kg seme", "15,0 kg seme", "Semina diretta a file"),
        ("Piselli", "Seme", 0.45, 0.08, 1, "8,0 kg seme", "80,0 kg seme", "Semina diretta a file"),
        ("Melanzane", "Piantina", 1.20, 0.50, 1, 1667, 16670, "Baule 120 cm fila singola"),
        ("Zucchine", "Piantina", 1.20, 0.80, 1, 1042, 10420, "Baule 120 cm fila singola"),
        ("Peperoni", "Piantina", 1.20, 0.40, 1, 2083, 20830, "Baule 120 cm fila singola")
    ]
    for row_idx, r in enumerate(calc_rows, start=4):
        cells = "".join([cell_xml(col_idx + 1, row_idx, val) for col_idx, val in enumerate(r)])
        rows_xml.append(f'<row r="{row_idx}">{cells}</row>')
        
    return f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    {"".join(rows_xml)}
  </sheetData>
</worksheet>'''

def build_sheet3():
    # Standard Pedane
    rows_xml = []
    rows_xml.append(f'<row r="1">{cell_xml(1, 1, "STANDARD PEDANE & PALLET (LOGISTICA E SPEDIZIONI)")}</row>')
    headers = ["Codice Pedana", "Tipologia Pallet", "Lunghezza (cm)", "Larghezza (cm)", "Dimensioni Base", "Superficie (m²)", "Note Utilizzo"]
    rows_xml.append(f'<row r="3">{"".join([cell_xml(i + 1, 3, h) for i, h in enumerate(headers)])}</row>')
    pallets = [
        ("EPAL", "Europallet Standard Intercambiabile", 120, 80, "120 × 80 cm", 0.96, "Standard GDO e mercati ortofrutticoli europei"),
        ("LEGG.", "Pedana Leggera / Industriale a perdere", 120, 100, "120 × 100 cm", 1.20, "Standard conferimento industria e carichi sfusi")
    ]
    for row_idx, p in enumerate(pallets, start=4):
        cells = "".join([cell_xml(col_idx + 1, row_idx, val) for col_idx, val in enumerate(p)])
        rows_xml.append(f'<row r="{row_idx}">{cells}</row>')
        
    return f'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData>
    {"".join(rows_xml)}
  </sheetData>
</worksheet>'''

def generate_xlsx(output_path):
    content_types = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>'''

    rels = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>'''

    wb = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="SCHEDA_COLTURE" sheetId="1" r:id="rId1"/>
    <sheet name="CALCOLO_IMPIANTO" sheetId="2" r:id="rId2"/>
    <sheet name="STANDARD_PALLET" sheetId="3" r:id="rId3"/>
  </sheets>
</workbook>'''

    wb_rels = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/>
</Relationships>'''

    sheet1_xml = build_sheet1()
    sheet2_xml = build_sheet2()
    sheet3_xml = build_sheet3()

    with zipfile.ZipFile(output_path, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml', content_types)
        z.writestr('_rels/.rels', rels)
        z.writestr('xl/workbook.xml', wb)
        z.writestr('xl/_rels/workbook.xml.rels', wb_rels)
        z.writestr('xl/worksheets/sheet1.xml', sheet1_xml)
        z.writestr('xl/worksheets/sheet2.xml', sheet2_xml)
        z.writestr('xl/worksheets/sheet3.xml', sheet3_xml)

    print(f"Generated {output_path} successfully!")

if __name__ == '__main__':
    base_dir = os.path.dirname(os.path.abspath(__file__))
    target = os.path.join(base_dir, 'Scheda_Colture_Sesti_Confezioni.xlsx')
    generate_xlsx(target)
