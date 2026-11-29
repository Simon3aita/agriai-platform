"""
Modulo di internazionalizzazione (i18n) per AgriAi.
Supporta: Italiano (it), Albanese (sq), Arabo (ar), Francese (fr), Inglese (en).
"""

MESSAGES = {
    "it": {
        "welcome_unregistered": (
            "🌾 *Benvenuto in AgriAi!*\n\n"
            "Per iniziare a registrare le tue raccolte in campo, devi attivare il tuo profilo con il codice fornito dalla tua azienda.\n\n"
            "Invia il comando:\n"
            "`/start <CODICE_AZIENDA> <IL_TUO_NOME>`\n\n"
            "_Esempio:_ `/start AZIENDA01 Mario`"
        ),
        "missing_start_args": (
            "⚠️ *Formato non corretto!*\n\n"
            "Per attivarti invia il codice azienda e il tuo nome:\n"
            "`/start <CODICE_AZIENDA> <IL_TUO_NOME>`\n\n"
            "_Esempio:_ `/start AZIENDA01 Mario`"
        ),
        "invalid_activation_code": (
            "❌ *Codice azienda non valido o non attivo!*\n"
            "Verifica il codice con il tuo responsabile aziendale e riprova."
        ),
        "registered_success": (
            "✅ *Profilo Attivato con Successo!*\n\n"
            "👤 *Operaio:* {nome}\n"
            "🏢 *Azienda:* {nome_azienda}\n\n"
            "Puoi ora inviare note vocali o messaggi di testo dal campo con le tue raccolte.\n"
            "_Esempi:_\n"
            "• '3 cassette di pomodori datterini'\n"
            "• '5 cassoni zucchine'"
        ),
        "already_registered": (
            "ℹ️ *Sei già registrato!*\n\n"
            "👤 *Operaio:* {nome}\n"
            "🏢 *Azienda:* {nome_azienda}\n\n"
            "Invia un vocale o un messaggio di testo con la raccolta effettuata."
        ),
        "harvest_confirmed": (
            "✅ *AgriAi | Registrato:*\n"
            "📦 {quantita} x {tipo_contenitore} - *{prodotto_nome}*\n"
            "⚖️ *Peso teorico:* ~{peso_totale:.1f} kg"
        ),
        "harvest_unrecognized": (
            "⚠️ *AgriAi | Non ho capito la raccolta.*\n\n"
            "Il prodotto o il contenitore non sono stati riconosciuti nel catalogo aziendale.\n"
            "Per favore invia un nuovo vocale o testo specificando quantità, contenitore e prodotto.\n"
            "_Esempio:_ '3 cassette pomodori datterini' oppure '5 cassoni zucchine'."
        ),
        "transcription_debug": (
            "🎙️ _Ascoltato:_ \"{testo}\" (lingua: {lingua})\n"
            "⏳ _Elaborazione in corso..._"
        ),
        "error_generic": (
            "❌ *Si è verificato un errore durante l'elaborazione.*\n"
            "Per favore riprova tra qualche istante."
        )
    },
    "sq": {
        "welcome_unregistered": (
            "🌾 *Mirësevini në AgriAi!*\n\n"
            "Për të filluar regjistrimin e vjeljeve në fushë, duhet të aktivizoni profilin tuaj me kodin e kompanisë.\n\n"
            "Dërgoni komandën:\n"
            "`/start <KODI_I_KOMPANISE> <EMRI_JUAJ>`\n\n"
            "_Shembull:_ `/start AZIENDA01 Ilir`"
        ),
        "missing_start_args": (
            "⚠️ *Format i pasaktë!*\n\n"
            "Për t'u aktivizuar dërgoni kodin e kompanisë dhe emrin tuaj:\n"
            "`/start <KODI_I_KOMPANISE> <EMRI_JUAJ>`\n\n"
            "_Shembull:_ `/start AZIENDA01 Ilir`"
        ),
        "invalid_activation_code": (
            "❌ *Kodi i kompanisë nuk është i vlefshëm ose nuk është aktiv!*\n"
            "Kontrolloni kodin me përgjegjësin tuaj dhe provoni përsëri."
        ),
        "registered_success": (
            "✅ *Profili u Aktivizua me Sukses!*\n\n"
            "👤 *Punëtori:* {nome}\n"
            "🏢 *Kompania:* {nome_azienda}\n\n"
            "Tani mund të dërgoni mesazhe zanore ose me tekst me vjeljet tuaja.\n"
            "_Shembuj:_\n"
            "• '3 arka domate datterini'\n"
            "• '5 arka kungulleshka'"
        ),
        "already_registered": (
            "ℹ️ *Jeni tashmë i regjistruar!*\n\n"
            "👤 *Punëtori:* {nome}\n"
            "🏢 *Kompania:* {nome_azienda}\n\n"
            "Dërgoni një mesazh zanor ose me tekst me vjeljen e kryer."
        ),
        "harvest_confirmed": (
            "✅ *AgriAi | E Regjistruar:*\n"
            "📦 {quantita} x {tipo_contenitore} - *{prodotto_nome}*\n"
            "⚖️ *Peshë teorike:* ~{peso_totale:.1f} kg"
        ),
        "harvest_unrecognized": (
            "⚠️ *AgriAi | Nuk e kuptova vjeljen.*\n\n"
            "Produkti ose lloji i ambalazhit nuk u gjet në katalogun e kompanisë.\n"
            "Ju lutem dërgoni përsëri duke specifikuar sasinë, ambalazhin dhe produktin."
        ),
        "transcription_debug": (
            "🎙️ _Dëgjuar:_ \"{testo}\" (gjuha: {lingua})\n"
            "⏳ _Po përpunohet..._"
        ),
        "error_generic": (
            "❌ *Ndodhi një gabim gjatë përpunimit.*\n"
            "Ju lutem provoni përsëri pas pak."
        )
    },
    "ar": {
        "welcome_unregistered": (
            "🌾 *مرحباً بك في AgriAi!*\n\n"
            "لبدء تسجيل المحاصيل في الحقل، يجب تفعيل حسابك باستخدام الرمز المقدم من شركتك.\n\n"
            "أرسل الأمر التالي:\n"
            "`/start <رمز_الشركة> <اسمك>`\n\n"
            "_مثال:_ `/start AZIENDA01 أحمد`"
        ),
        "missing_start_args": (
            "⚠️ *صيغة غير صحيحة!*\n\n"
            "للتفعيل، أرسل رمز الشركة واسمك:\n"
            "`/start <رمز_الشركة> <اسمك>`"
        ),
        "invalid_activation_code": (
            "❌ *رمز الشركة غير صالح أو غير مفعل!*\n"
            "يرجى التحقق من المشرف والمحاولة مرة أخرى."
        ),
        "registered_success": (
            "✅ *تم تفعيل الحساب بنجاح!*\n\n"
            "👤 *العامل:* {nome}\n"
            "🏢 *الشركة:* {nome_azienda}\n\n"
            "يمكنك الآن إرسال رسائل صوتية أو نصية لتسجيل الحصاد."
        ),
        "already_registered": (
            "ℹ️ *أنت مسجل بالفعل!*\n\n"
            "👤 *العامل:* {nome}\n"
            "🏢 *الشركة:* {nome_azienda}\n\n"
            "أرسل رسالة صوتية أو نصية بحصادك."
        ),
        "harvest_confirmed": (
            "✅ *AgriAi | تم التسجيل:*\n"
            "📦 {quantita} x {tipo_contenitore} - *{prodotto_nome}*\n"
            "⚖️ *الوزن التقديري:* ~{peso_totale:.1f} كجم"
        ),
        "harvest_unrecognized": (
            "⚠️ *AgriAi | لم يتم فهم الحصاد.*\n\n"
            "المنتج أو الصندوق غير موجود في كتالوج الشركة.\n"
            "يرجى إعادة الإرسال مع تحديد الكمية، نوع الصندوق، والمنتج."
        ),
        "transcription_debug": (
            "🎙️ _النص المسجل:_ \"{testo}\" (اللغة: {lingua})\n"
            "⏳ _جارٍ المعالجة..._"
        ),
        "error_generic": (
            "❌ *حدث خطأ أثناء المعالجة.*\n"
            "يرجى المحاولة مرة أخرى بعد قليل."
        )
    },
    "fr": {
        "welcome_unregistered": (
            "🌾 *Bienvenue sur AgriAi!*\n\n"
            "Pour enregistrer vos récoltes sur le terrain, veuillez activer votre compte avec le code fourni par votre entreprise.\n\n"
            "Envoyez la commande:\n"
            "`/start <CODE_ENTREPRISE> <VOTRE_NOM>`\n\n"
            "_Exemple:_ `/start AZIENDA01 Jean`"
        ),
        "missing_start_args": (
            "⚠️ *Format incorrect!*\n\n"
            "Pour vous inscrire envoyez:\n"
            "`/start <CODE_ENTREPRISE> <VOTRE_NOM>`"
        ),
        "invalid_activation_code": (
            "❌ *Code entreprise invalide ou inactif!*\n"
            "Veuillez vérifier avec votre responsable."
        ),
        "registered_success": (
            "✅ *Profil activé avec succès!*\n\n"
            "👤 *Ouvrier:* {nome}\n"
            "🏢 *Entreprise:* {nome_azienda}\n\n"
            "Vous pouvez maintenant envoyer des notes vocales ou des textes avec vos récoltes."
        ),
        "already_registered": (
            "ℹ️ *Vous êtes déjà enregistré!*\n\n"
            "👤 *Ouvrier:* {nome}\n"
            "🏢 *Entreprise:* {nome_azienda}\n\n"
            "Envoyez une note vocale ou un texte avec votre récolte."
        ),
        "harvest_confirmed": (
            "✅ *AgriAi | Enregistré:*\n"
            "📦 {quantita} x {tipo_contenitore} - *{prodotto_nome}*\n"
            "⚖️ *Poids théorique:* ~{peso_totale:.1f} kg"
        ),
        "harvest_unrecognized": (
            "⚠️ *AgriAi | Récolte non comprise.*\n\n"
            "Le produit ou le contenant n'a pas été reconnu dans le catalogue de l'entreprise.\n"
            "Veuillez répéter en précisant la quantité, le contenant et le produit."
        ),
        "transcription_debug": (
            "🎙️ _Entendu:_ \"{testo}\" (langue: {lingua})\n"
            "⏳ _Traitement en cours..._"
        ),
        "error_generic": (
            "❌ *Une erreur est survenue lors du traitement.*\n"
            "Veuillez réessayer dans un instant."
        )
    },
    "en": {
        "welcome_unregistered": (
            "🌾 *Welcome to AgriAi!*\n\n"
            "To register field harvests, activate your account using your company's code.\n\n"
            "Send the command:\n"
            "`/start <COMPANY_CODE> <YOUR_NAME>`\n\n"
            "_Example:_ `/start AZIENDA01 John`"
        ),
        "missing_start_args": (
            "⚠️ *Invalid format!*\n\n"
            "To activate send:\n"
            "`/start <COMPANY_CODE> <YOUR_NAME>`"
        ),
        "invalid_activation_code": (
            "❌ *Invalid or inactive company code!*\n"
            "Please check with your company supervisor."
        ),
        "registered_success": (
            "✅ *Profile Activated Successfully!*\n\n"
            "👤 *Worker:* {nome}\n"
            "🏢 *Company:* {nome_azienda}\n\n"
            "You can now send voice notes or text messages reporting your harvests."
        ),
        "already_registered": (
            "ℹ️ *You are already registered!*\n\n"
            "👤 *Worker:* {nome}\n"
            "🏢 *Company:* {nome_azienda}\n\n"
            "Send a voice note or text message with your harvest."
        ),
        "harvest_confirmed": (
            "✅ *AgriAi | Registered:*\n"
            "📦 {quantita} x {tipo_contenitore} - *{prodotto_nome}*\n"
            "⚖️ *Estimated weight:* ~{peso_totale:.1f} kg"
        ),
        "harvest_unrecognized": (
            "⚠️ *AgriAi | Harvest not understood.*\n\n"
            "The product or container was not recognized in the company catalog.\n"
            "Please repeat specifying quantity, container, and product (e.g. '3 boxes datterino tomatoes')."
        ),
        "transcription_debug": (
            "🎙️ _Transcribed:_ \"{testo}\" (language: {lingua})\n"
            "⏳ _Processing..._"
        ),
        "error_generic": (
            "❌ *An error occurred while processing.*\n"
            "Please try again in a moment."
        )
    }
}


def get_message(key: str, lang: str = "it", **kwargs) -> str:
    """
    Restituisce il messaggio localizzato nella lingua richiesta.
    Fallback su italiano ('it') o inglese ('en') se la chiave non esiste.
    """
    lang_norm = (lang or "it").lower()[:2]
    lang_dict = MESSAGES.get(lang_norm, MESSAGES["it"])
    template = lang_dict.get(key) or MESSAGES["it"].get(key, key)
    try:
        return template.format(**kwargs)
    except Exception:
        return template
