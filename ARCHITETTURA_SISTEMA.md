# 🌾 Architettura del Sistema AgriAi
### Con Supporto Multi-Contenitore: Platoncini, Cassette & Cassoni Bins

Questo documento descrive la struttura organizzativa, logica e tecnologica aggiornata della piattaforma **AgriAi**, che integra nativamente le tre grandi tipologie di contenitori per l'approvvigionamento del raccolto:
1. **🍓 Platoncini** (Fragole, piccoli frutti, fichi, pomodorini selezionati)
2. **🍅 Cassette Standard** (Pomodoro da mensa/industria, fagiolini, piselli, zucchine, asparagi)
3. **🥬 Cassoni / Bins** (Finocchi, peperoni, melanzane, cavolfiori, patate, zucche)

---

## 🎨 File Grafici e Strumenti Interattivi nella Cartella

1. **[Visualizzatore Interattivo Completo con Simulatore Multi-Formato (HTML)](file:///c:/Users/AldoG/Desktop/ANTIGRAVITY/AI%20AGRICOLTURA/architettura_sistema_agri_ai.html)**  
   *Include il diagramma a colori aggiornato e il **Simulatore a 3 Formati**: puoi selezionare Fragole (Platoncini), Pomodori/Piselli/Fagiolini (Cassette) o Finocchi/Peperoni/Melanzane (Cassoni), tarare il peso nominale base ed effettuare simulazioni vocali WhatsApp con riscontro immediato su pezzi, kg e ricavi.*

2. **[Grafico Vettoriale Standalone Aggiornato (SVG)](file:///c:/Users/AldoG/Desktop/ANTIGRAVITY/AI%20AGRICOLTURA/architettura_agri_ai.svg)**  
   *Grafica vettoriale scalabile a colori con il banner dedicato ai 3 contenitori e la gestione differenziata tra carrelli, pallet CPR e cassoni bins mulettabili.*

---

## 📦 Le 3 Tipologie di Approvvigionamento del Raccolto

| Tipologia Contenitore | Esempi di Colture | Peso Nominale Base (Tarabile) | Logistica & Movimentazione | Come Comunica l'Operaio |
| :--- | :--- | :--- | :--- | :--- |
| **🍓 Platoncino** | Fragole (10 vaschette interne), piccoli frutti | **1,5 kg netti** (10 vaschette/platoncino) | Pedane trasporto (~120 kg/pedana, ≈80 platoncini); calcolo **platoncini + vaschette (×10)** | *"Ho fatto 40 platoncini di fragole nel campo 2"* |
| **🍅 Cassetta (CPR / Legno)** | Pomodoro (Datterino/Ciliegino, da tavola, da industria), fagiolini, piselli, zucchine, asparagi | **5 kg** (Datt./Cil.) • **18 kg** (Tavola, Fagiolini, Piselli) • **22 kg** (Zucchine) • **25 kg** (Industria) | Pedane trasporto (~120 kg/pedana) | *"Fatte 25 cassette di datterino nel campo 5"* |
| **🥬 Cassone (Bins)** | Finocchi, peperoni, melanzane, cavolfiori, patate, zucche | **60 kg** (Peperoni, Melanzane) • **80 kg** (Finocchi) | Nessuna pedana: movimentazione diretta con forche muletto/trattore | *"Riempiti 3 cassoni di finocchi nel campo 8"* |

---

## 🗺️ Diagramma del Flusso Operativo con 3 Formati

```mermaid
flowchart TD
    %% Definizione Stili Reparti
    classDef responsabileClass fill:#F0FDFA,stroke:#0D9488,stroke-width:2.5px,color:#115E59;
    classDef campoClass fill:#ECFDF5,stroke:#059669,stroke-width:2px,color:#065F46;
    classDef aiClass fill:#F5F3FF,stroke:#7C3AED,stroke-width:2px,color:#5B21B6;
    classDef magazzinoClass fill:#FFFBEB,stroke:#D97706,stroke-width:2px,color:#92400E;
    classDef clientiClass fill:#F0F9FF,stroke:#0284C7,stroke-width:2px,color:#075985;
    classDef titolareClass fill:#EEF2FF,stroke:#4F46E5,stroke-width:2px,color:#312E81;

    subgraph Reparto_Responsabile["👨‍🔬 RESPONSABILE DI CAMPO & AGRONOMO"]
        Config["⚙️ Configura Formato per Appezzamento:<br/>• Fragole ➔ Platoncino (1,5 kg • 10 vaschette)<br/>• Cassette: Datt. 5 kg • Tav./Leg. 18 kg • Zucc. 22 kg • Ind. 25 kg<br/>• Cassone: Pep./Mel. 60 kg • Finocchi 80 kg"]
    end
    class Reparto_Responsabile,Config responsabileClass;

    subgraph Reparto_Campo["🟢 1. REPARTO CAMPO & OPERAI"]
        Op["👨‍🌾 Braccianti nei Filari<br/><i>Contano solo le unità colme</i>"]
        Vocale["🎙️ Nota Vocale WhatsApp:<br/><i>'Fatti 40 platoncini' / '25 cassette' / '3 cassoni'</i>"]
        Feedback["✅ Conferma Istantanea Audio/Testo<br/><i>'Registrati 3 cassoni finocchi (240 kg netti)'</i>"]
    end
    class Reparto_Campo,Op,Vocale,Feedback campoClass;

    subgraph Reparto_AI["🟣 2. CERVELLO AI (Gemini 2.0 Flash)"]
        Parser["🧠 Riconosce il Contenitore & Coltura<br/>(Platoncino, Cassetta, Cassone/Bins)"]
        Formula["✖️ Applica il Moltiplicatore:<br/>N. Unità × Peso Base Definito = Kg Netti"]
        DB[(🗄️ Database Cloud Supabase/Postgres<br/><i>Doppia registrazione: Unità Fisiche + Kg Fiscali</i>)]
    end
    class Reparto_AI,Parser,Formula,DB aiClass;

    subgraph Reparto_Magazzino["🟠 3. MAGAZZINO & ASSISTENTE AI VOCALE"]
        Stoccaggio["1️⃣ Conteggio Arrivo:<br/>Conta pedane o cassoni arrivati<br/>e li comunica via vocale all'Agente AI"]
        Pesatura["2️⃣ Assistente AI Vocale Bilancia:<br/>Registra peso di 1 pedana per volta<br/>o cassoni singolarmente / in gruppo (max 3)"]
        Congruenza{"3️⃣ Verifica Congruenza AI:<br/>Peso Bilancia vs Conteggio Campo"}
    end
    class Reparto_Magazzino,Stoccaggio,Pesatura,Congruenza magazzinoClass;

    subgraph Reparto_Commerciale["🔵 4. AGENTE AI ORDINI, DDT, FATTURE & PAGAMENTI"]
        OrdineCliente["🤖 Agente AI Ordini Multicanale<br/>(WhatsApp, Telegram, Email, Portale Web B2B)"]
        StockBranch{"Verifica Stock Magazzino"}
        DDT["📄 Picking List + DDT PDF<br/>+ 🧾 Fattura SDI (IVA 4%) + 💳 Pagamenti"]
        Controproposta["⚠️ Stock KO/Parziale: Controproposta AI<br/>(parziale, prenotazione domani, sostituto) + Alert Campo"]
    end
    class Reparto_Commerciale,OrdineCliente,StockBranch,DDT,Controproposta clientiClass;

    subgraph Reparto_Direzione["👑 5. TITOLARE & DASHBOARD"]
        Dash["📊 Dashboard Multi-Coltura Integrata<br/><i>Supervisione rese, quaderno di campagna PAC/ASL</i>"]
    end
    class Reparto_Direzione,Dash titolareClass;

    %% Connessioni del Flusso
    Config -->|Invia Parametri Attivi| Formula
    Op -->|Invia Conteggio| Vocale
    Vocale --> Parser
    Parser --> Formula
    Formula --> DB
    Formula -->|Aggiorna Stock| Stoccaggio
    Formula -->|Conferma Immediata| Feedback

    Stoccaggio --> Pesatura
    Pesatura --> Congruenza
    Congruenza -->|Certifica Peso Reale / Alert Anomalia| DB
    OrdineCliente --> StockBranch
    StockBranch -->|Disponibile| DDT
    StockBranch -->|Esaurito / Parziale| Controproposta
    DDT -->|Scarica Giacenze| Stoccaggio
    DB <-->|Supervisione Totale| Dash
```

---

## 📊 Matrice d'Impatto per Tipologia Contenitore

1. **Platoncini (Fragole e Piccoli Frutti)**:
   * Nessun rischio di schiacciamento: conteggio rapido a vassoi/platoncini.
   * La logistica traccia il numero di platoncini movimentati su carrelli refrigerati.
2. **Cassette (Pomodori, Fagiolini, Piselli, Zucchine)**:
   * Standard de facto per i mercati ortofrutticoli e la GDO (circuiti CPR, IFCO, Polymer).
   * L'AI conteggia sia le cassette per i pallet a incastro sia i kg netti fiscali.
3. **Cassoni Bins (Finocchi, Peperoni, Melanzane, Zucche)**:
   * Movimentazione diretta a muletto fin dal campo.
   * L'operaio o il trattorista comunica semplicemente *"3 cassoni"* anziché dover stimare centinaia di chili a occhio.
