/* PT-41, PT-42 (D-PP-28) — L'ARABE DES PAGES PAR LIEN. À RELIRE PAR UNE PERSONNE ARABOPHONE
   avant la mise en ligne (voir `langueLien.js`).

   La clé est la phrase française, telle que la page ou le serveur l'écrit. Une phrase sans
   traduction reste en français : jamais un trou, jamais une clé technique. Les phrases qui
   portent une date, une heure ou un nombre sont reconnues par MOTIFS. Chiffres occidentaux,
   mois et jours à l'usage marocain. */

const simplifier = (s) => s.replace(/[\u00a0\u202f]/g, ' ').replace(/’/g, "'").trim()

/* Un nom, une référence ou un montant gardent leur sens de lecture dans la phrase arabe. */
const isoler = (s) => `\u2068${s}\u2069`

const JOURS = {
  dimanche: 'الأحد', lundi: 'الاثنين', mardi: 'الثلاثاء', mercredi: 'الأربعاء', jeudi: 'الخميس',
  vendredi: 'الجمعة', samedi: 'السبت',
}
const MOIS = {
  janvier: 'يناير', février: 'فبراير', mars: 'مارس', avril: 'أبريل', mai: 'ماي', juin: 'يونيو',
  juillet: 'يوليوز', août: 'غشت', septembre: 'شتنبر', octobre: 'أكتوبر', novembre: 'نونبر', décembre: 'دجنبر',
  'janv.': 'يناير', 'févr.': 'فبراير', 'avr.': 'أبريل', 'juil.': 'يوليوز', 'sept.': 'شتنبر', 'oct.': 'أكتوبر',
  'nov.': 'نونبر', 'déc.': 'دجنبر',
}
const NOMBRES = {
  une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10,
}
const nombre = (mot) => NOMBRES[mot.toLowerCase()] ?? Number(mot)
const compte = (n, un, deux, peu, beaucoup) => {
  if (n === 1) return un
  if (n === 2) return deux
  return n <= 10 ? `${n} ${peu}` : `${n} ${beaucoup}`
}
const jours = (n) => compte(n, 'يوم واحد', 'يومين', 'أيام', 'يومًا')
const mois = (n) => compte(n, 'شهر واحد', 'شهران', 'أشهر', 'شهرًا')
const ans = (n) => compte(n, 'سنة واحدة', 'سنتان', 'سنوات', 'سنة')

const EXACTES = {
  // Jours et moments
  "aujourd'hui": 'اليوم',
  'ce matin': 'هذا الصباح',
  'cet après-midi': 'بعد ظهر اليوم',
  'une journée': 'يوم واحد',
  // Boutons et états communs
  Annuler: 'إلغاء',
  Envoyer: 'إرسال',
  'Envoi…': 'جارٍ الإرسال…',
  'Chargement…': 'جارٍ التحميل…',
  Réessayer: 'إعادة المحاولة',
  Ouvrir: 'فتح',
  Fermer: 'إغلاق',
  'Fermer la photo': 'إغلاق الصورة',
  fait: 'تم',
  'en cours': 'جارٍ',
  'à venir': 'لاحقًا',
  // Lien mort et pannes
  'Suivi de votre intervention': 'متابعة التدخل لديكم',
  // Noms lus par le lecteur d'écran seulement (A11Y-7).
  Chargement: 'جارٍ التحميل',
  'Souci passager': 'مشكل عابر',
  'Votre prochaine étape': 'مرحلتكم التالية',
  'Les étapes de votre installation': 'مراحل تركيبكم',
  'Nouvelles et documents': 'المستجدات والوثائق',
  'Un problème avec votre installation': 'مشكلة في تركيبكم',
  'Lien expiré': 'رابط منتهي الصلاحية',
  Merci: 'شكرًا',
  'Si ce lien est reconnu, la personne qui suit votre dossier est prévenue et vous renvoie un lien.':
    'إذا تم التعرف على هذا الرابط، فسيتم إشعار الشخص المكلف بملفكم ليرسل إليكم رابطًا جديدًا.',
  'Un lien plus récent vous a peut-être déjà été envoyé : regardez vos derniers messages.':
    'ربما أُرسل إليكم رابط أحدث: راجعوا رسائلكم الأخيرة.',
  "Ce lien n'est plus valide": 'هذا الرابط لم يعد صالحًا',
  'Il est trop ancien ou incomplet. Votre dossier, lui, ne change pas.':
    'الرابط قديم جدًا أو غير كامل. أما ملفكم فلم يتغير.',
  'Demander un nouveau lien': 'طلب رابط جديد',
  "Votre demande n'est pas partie. Réessayez dans un instant.": 'لم يُرسل طلبكم. أعيدوا المحاولة بعد لحظات.',
  'Si votre dossier est reconnu, la personne qui le suit reçoit la demande et vous renvoie un lien.':
    'إذا تم التعرف على ملفكم، فسيتوصل الشخص المكلف به بالطلب ويرسل إليكم رابطًا.',
  'Le nouveau lien part au numéro déjà noté dans votre dossier. Aucun numéro ne vous est demandé ici.':
    'يُرسل الرابط الجديد إلى الرقم المسجل في ملفكم. لا يُطلب منكم أي رقم هنا.',
  'Vous pouvez aussi répondre au message qui vous a apporté ce lien.':
    'يمكنكم أيضًا الرد على الرسالة التي وصلكم فيها هذا الرابط.',
  'Un souci de notre côté': 'حدث خلل من جانبنا',
  'Un souci de notre côté, réessayez dans un instant.': 'حدث خلل من جانبنا، أعيدوا المحاولة بعد لحظات.',
  'Votre lien de suivi reste valable.': 'رابط المتابعة ما زال صالحًا.',
  "La page n'a pas pu se charger": 'تعذر تحميل الصفحة',
  'Vérifiez votre connexion internet, puis réessayez.': 'تحققوا من اتصالكم بالإنترنت ثم أعيدوا المحاولة.',
  // Page de suivi
  'Votre installation solaire': 'تركيبكم الشمسي',
  Bonjour: 'مرحبًا',
  'Votre équipe est en route': 'فريقكم في الطريق إليكم',
  'Votre devis est signé': 'تم توقيع عرض السعر',
  'Votre devis est accepté': 'تم قبول عرض السعر',
  'Votre matériel est commandé': 'تم طلب المعدات',
  'Votre matériel est reçu': 'وصلت المعدات',
  'Votre pose est planifiée': 'تمت برمجة التركيب',
  'Votre pose est en cours': 'التركيب جارٍ',
  "Votre équipe est sur place aujourd'hui.": 'فريقكم موجود لديكم اليوم.',
  'Toutes les étapes sont faites.': 'تمت جميع المراحل.',
  'Date de votre pose : à fixer avec vous.': 'تاريخ التركيب: يُحدد معكم.',
  'La nouvelle date est à fixer avec vous.': 'يُحدد التاريخ الجديد معكم.',
  "La pose n'a pas pu commencer à cette date.": 'تعذر بدء التركيب في هذا التاريخ.',
  "Notre équipe n'était pas disponible à cette date.": 'لم يكن فريقنا متاحًا في هذا التاريخ.',
  'Les étapes': 'المراحل',
  'Vous êtes ici': 'أنتم هنا',
  'Devis signé': 'توقيع عرض السعر',
  'Devis accepté': 'قبول عرض السعر',
  'Matériel commandé': 'طلب المعدات',
  'Matériel reçu': 'وصول المعدات',
  'Pose planifiée': 'برمجة التركيب',
  Pose: 'التركيب',
  'Mise en service': 'التشغيل',
  'Réception avec vous': 'التسليم بحضوركم',
  'Dossier complet et garanties': 'اكتمال الملف والضمانات',
  Raccordement: 'الربط بالشبكة',
  Contrôle: 'المراقبة',
  Dépannage: 'إصلاح العطل',
  'Re-vérification IEC 62446-2': 'إعادة الفحص',
  Passage: 'الزيارة',
  'Dossier réseau (loi 82-21)': 'ملف الربط بالشبكة (القانون 82-21)',
  'Dernières nouvelles': 'آخر المستجدات',
  'Votre devis est signé.': 'تم توقيع عرض السعر.',
  'Votre devis est accepté.': 'تم قبول عرض السعر.',
  'Votre matériel est commandé.': 'تم طلب المعدات.',
  'Votre matériel est reçu.': 'وصلت المعدات.',
  'La pose a commencé.': 'بدأ التركيب.',
  'Votre installation est mise en service.': 'تم تشغيل تركيبكم.',
  'La réception est faite avec vous.': 'تم التسليم بحضوركم.',
  'Votre dossier est complet.': 'اكتمل ملفكم.',
  'La visite technique est faite.': 'تمت الزيارة التقنية.',
  'Photo de votre chantier': 'صورة من ورشتكم',
  'Photos de votre chantier': 'صور من ورشتكم',
  'Vos documents': 'وثائقكم',
  "Compte rendu d'intervention": 'تقرير التدخل',
  'Aucun document à consulter pour le moment.': 'لا توجد وثائق للاطلاع عليها حاليًا.',
  'Garantie de pose': 'ضمان التركيب',
  "Garantie d'étanchéité": 'ضمان العزل ضد تسرب الماء',
  'votre contact': 'المكلف بملفكم',
  'votre conseiller': 'مستشاركم',
  'votre conseillère': 'مستشارتكم',
  'votre installateur': 'شركة التركيب',
  Appeler: 'اتصال',
  '(Photo jointe)': '(مرفقة بصورة)',
  // Réponse à la date de pose
  'Quel jour vous conviendrait pour la pose ?': 'ما اليوم الذي يناسبكم للتركيب؟',
  'Envoyer cette date': 'إرسال هذا التاريخ',
  'Garder la pose': 'الإبقاء على موعد التركيب',
  'Confirmer la pose': 'تأكيد موعد التركيب',
  'Proposer une autre date': 'اقتراح تاريخ آخر',
  'Choisissez le jour qui vous conviendrait.': 'اختاروا اليوم الذي يناسبكم.',
  'Choisissez un jour différent de la date prévue.': 'اختاروا يومًا غير التاريخ المقرر.',
  'Aucune réponse reçue. Vérifiez votre connexion internet, puis réessayez.':
    'لم نتلق أي رد. تحققوا من اتصالكم بالإنترنت ثم أعيدوا المحاولة.',
  "Ce lien n'est plus valide. Répondez au message qui vous l'a transmis pour en recevoir un nouveau.":
    'هذا الرابط لم يعد صالحًا. ردوا على الرسالة التي وصلكم فيها لتتوصلوا برابط جديد.',
  "Trop d'essais à la suite. Réessayez dans une minute.": 'محاولات كثيرة متتالية. أعيدوا المحاولة بعد دقيقة.',
  "Cette date n'est plus à confirmer. Rechargez la page.": 'لم يعد هذا التاريخ بحاجة إلى تأكيد. أعيدوا تحميل الصفحة.',
  "Votre réponse n'a pas pu être enregistrée. Rechargez la page et réessayez.":
    'تعذر تسجيل جوابكم. أعيدوا تحميل الصفحة ثم حاولوا من جديد.',
  // Panne signalée et suivi de la demande
  'Un problème avec votre installation ?': 'هل لديكم مشكلة في التركيب؟',
  'Votre demande est enregistrée. Suivez-la et répondez-nous ici :': 'تم تسجيل طلبكم. تابعوه وأجيبونا هنا:',
  'Signaler un problème': 'الإبلاغ عن مشكلة',
  'Que se passe-t-il ?': 'ماذا يحدث؟',
  'Une photo (facultatif)': 'صورة (اختياري)',
  'Écrivez quelques mots.': 'اكتبوا بضع كلمات.',
  "Aucune réponse : nous ne savons pas si votre envoi est arrivé. Réessayez, il ne comptera qu'une fois.":
    'لم نتلق أي رد: لا نعرف هل وصل إرسالكم. أعيدوا المحاولة، ولن يُحتسب إلا مرة واحدة.',
  'Suivi de votre ticket': 'متابعة طلبكم',
  'Ce lien de suivi est invalide ou introuvable.': 'رابط المتابعة هذا غير صالح أو غير موجود.',
  'Lien invalide ou expiré.': 'رابط غير صالح أو منتهي الصلاحية.',
  Référence: 'المرجع',
  Statut: 'الحالة',
  Annulé: 'ملغى',
  Nouveau: 'جديد',
  Planifié: 'مبرمج',
  'En cours': 'قيد المعالجة',
  Résolu: 'تم الحل',
  Clôturé: 'مغلق',
  'Dernière mise à jour': 'آخر تحديث',
  Messages: 'الرسائل',
  Vous: 'أنتم',
  'Notre équipe': 'فريقنا',
  'Votre message': 'رسالتكم',
  'Votre ticket est résolu. Êtes-vous satisfait(e) ?': 'تم حل طلبكم. هل أنتم راضون؟',
  'Note de satisfaction': 'درجة الرضا',
  Rapidité: 'السرعة',
  Courtoisie: 'حسن التعامل',
  Résolution: 'حل المشكلة',
  optionnel: 'اختياري',
  'Commentaire (optionnel)': 'تعليق (اختياري)',
  'Envoyer ma réponse': 'إرسال جوابي',
  "Impossible d'enregistrer votre réponse.": 'تعذر تسجيل جوابكم.',
  'Merci pour votre retour !': 'شكرًا على رأيكم!',
  // Votre dossier
  'Votre dossier': 'ملفكم',
  'Votre lien reste valable.': 'رابطكم ما زال صالحًا.',
  'Votre lien reste valable. Réessayez dans un instant.': 'رابطكم ما زال صالحًا. أعيدوا المحاولة بعد لحظات.',
  "Répondez au message qui vous l'a apporté : nous vous en renvoyons un.":
    'ردوا على الرسالة التي وصلكم فيها: سنرسل إليكم رابطًا جديدًا.',
  'Ce lien vous est réservé : ne le transmettez pas.': 'هذا الرابط خاص بكم: لا تشاركوه مع أحد.',
  'Une question ?': 'لديكم سؤال؟',
  'À faire de votre côté': 'المطلوب منكم',
  "Rien pour le moment. Vous n'avez aucune action à faire.": 'لا شيء حاليًا. ليس مطلوبًا منكم أي إجراء.',
  'Suivre ou signaler une panne': 'تتبع التركيب أو الإبلاغ عن عطل',
  'Suivre votre chantier': 'تتبع ورشتكم',
  'Votre installation': 'تركيبكم',
  'Votre devis': 'عرض السعر',
  'Vos devis': 'عروض الأسعار',
  'Demander votre visite gratuite': 'طلب زيارتكم المجانية',
  'La signature se fait sur le devis final, après une visite technique gratuite.': 'يتم التوقيع على عرض السعر النهائي، بعد زيارة تقنية مجانية.',
  'Visite technique demandée : nous vous contactons pour fixer le jour.': 'تم طلب الزيارة التقنية: سنتصل بكم لتحديد اليوم.',
  'Visite technique faite : votre devis final est en préparation.': 'تمت الزيارة التقنية: عرض السعر النهائي قيد الإعداد.',
  'À régler': 'للأداء',
  'Lire et signer': 'قراءة وتوقيع',
  'Pour le lire, demandez-nous son lien.': 'لقراءته، اطلبوا منا رابطه.',
  'Lire le devis': 'قراءة العرض',
  'Demander une modification': 'طلب تعديل',
  Refuser: 'رفض',
  'Ce devis a expiré. Demandez une modification pour en recevoir un à jour.':
    'انتهت صلاحية هذا العرض. اطلبوا تعديلًا لتتوصلوا بعرض محدّث.',
  'Pourquoi refusez-vous ce devis ?': 'لماذا ترفضون هذا العرض؟',
  'Le prix': 'الثمن',
  "J'ai besoin de plus de temps": 'أحتاج إلى مزيد من الوقت',
  "J'ai choisi une autre offre": 'اخترت عرضًا آخر',
  'Mon projet est reporté': 'تم تأجيل مشروعي',
  'Une autre raison': 'سبب آخر',
  'Que voulez-vous changer ?': 'ماذا تريدون أن تغيروا؟',
  'Dites-nous pourquoi': 'أخبرونا عن السبب',
  'Un mot de plus (facultatif)': 'إضافة (اختياري)',
  'Refuser ce devis': 'رفض هذا العرض',
  'Envoyer ma demande': 'إرسال طلبي',
  'Choisissez une raison.': 'اختاروا سببًا.',
  'Dites-nous pourquoi en quelques mots.': 'أخبرونا عن السبب في بضع كلمات.',
  'Dites-nous ce que vous voulez changer.': 'أخبرونا بما تريدون تغييره.',
  "Ce devis n'attend plus de réponse.": 'لم يعد هذا العرض ينتظر جوابًا.',
  'Votre réponse nous est déjà parvenue.': 'سبق أن توصلنا بجوابكم.',
  "Votre réponse n'est pas partie. Réessayez, ou contactez-nous.": 'لم يُرسل جوابكم. أعيدوا المحاولة أو اتصلوا بنا.',
  'Vos factures': 'فواتيركم',
  'Aucune facture pour le moment.': 'لا توجد فواتير حاليًا.',
  Émise: 'صادرة',
  Payée: 'مؤداة',
  'En retard': 'متأخرة',
  Annulée: 'ملغاة',
  Total: 'المجموع',
  'Reste à payer': 'الباقي للأداء',
  'Payer par virement': 'الأداء بتحويل بنكي',
  'Ouvrir le PDF': 'فتح ملف PDF',
  Virement: 'تحويل بنكي',
  virement: 'تحويل بنكي',
  chèque: 'شيك',
  espèces: 'نقدًا',
  carte: 'بطاقة بنكية',
  'Montant à virer :': 'المبلغ المطلوب تحويله:',
  "À l'ordre de": 'لفائدة',
  Copier: 'نسخ',
  'Copié': 'تم النسخ',
  'Copie impossible': 'تعذر النسخ',
  'RIB :': 'رقم الحساب البنكي (RIB):',
  'Référence à écrire sur le virement :': 'المرجع الواجب كتابته على التحويل:',
  'Contactez-nous pour recevoir les coordonnées bancaires.': 'اتصلوا بنا للحصول على المعلومات البنكية.',
  "J'ai effectué le virement": 'لقد أجريت التحويل',
  'Virement en vérification': 'التحويل قيد التحقق',
  'Date du virement': 'تاريخ التحويل',
  'Montant viré (MAD)': 'المبلغ المحوَّل (بالدرهم)',
  'Photo ou PDF du reçu (facultatif)': 'صورة أو ملف PDF للوصل (اختياري)',
  'Corriger mon annonce': 'تصحيح إشعاري',
  'Envoyer la correction': 'إرسال التصحيح',
  'Autre photo ou PDF du reçu (facultatif : le premier est gardé)': 'صورة أخرى أو ملف PDF للوصل (اختياري: نحتفظ بالأول)',
  'Nous avons déjà vérifié votre annonce : elle ne se corrige plus. Rechargez la page, ou contactez-nous.': 'لقد تحققنا من إشعاركم: لم يعد تصحيحه ممكنًا. أعيدوا تحميل الصفحة أو اتصلوا بنا.',
  'Prévenir le bureau': 'إخبار المكتب',
  "Votre annonce n'est pas partie. Réessayez, ou contactez-nous.": 'لم يُرسل إشعاركم. أعيدوا المحاولة أو اتصلوا بنا.',
  'Vérifiez la date du virement.': 'تحققوا من تاريخ التحويل.',
  "Ce jour n'est pas encore passé : indiquez la date du virement.": 'لم يحن هذا اليوم بعد: أدخلوا تاريخ التحويل.',
  'Vous avez déjà annoncé un virement pour cette facture : nous le vérifions. Pour le corriger, rechargez la page.':
    'سبق أن أخبرتمونا بتحويل لهذه الفاتورة: نحن نتحقق منه. لتصحيحه أعيدوا تحميل الصفحة.',
  'Aucun document pour le moment.': 'لا توجد وثائق حاليًا.',
  'Vos garanties': 'ضماناتكم',
  'Reçu de paiement, avance': 'وصل أداء، تسبيق',
}

const unDe = (mots) => `(?:${Object.keys(mots).join('|').replaceAll('.', '\\.')})`
const DATE = `(?:${unDe(JOURS)} )?(?:1er|\\d{1,2}) ${unDe(MOIS)}`
const QUAND = `(?:${DATE}|aujourd'hui|ce matin|cet après-midi)`

/* Chaque motif : la phrase française, puis la phrase arabe ; `v` traduit le morceau saisi. */
const MOTIFS = [
  // Le prénom du contact, suivi de son rôle : « Salma, »
  ['(\\p{L}[\\p{L}\'’-]*),', (v, prenom) => `\u2068${prenom}\u2069،`],
  // Dates, heures, durées
  ['(?:(\\p{L}+) )?(1er|\\d{1,2}) ([\\p{L}.]+)', (v, j, n, m) => (MOIS[m] && (!j || JOURS[j])
    ? `${j ? `${JOURS[j]} ` : ''}${n === '1er' ? 1 : n}\u00a0${MOIS[m]}` : null)],
  ['(\\d{1,2}) h(?: (\\d{2}))?', (v, h, min) => `${h}:${min || '00'}`],
  ['entre (.+) et (.+)', (v, a, b) => `بين ${v(a)} و${v(b)}`],
  ['à partir de (.+)', (v, a) => `ابتداءً من ${v(a)}`],
  ['(\\p{L}+|\\d+) jours', (v, n) => (nombre(n) ? jours(nombre(n)) : null)],
  ['(\\d+) mois', (v, n) => mois(Number(n))],
  ['(\\d+) ans?', (v, n) => ans(Number(n))],
  ['du (.+)', (v, d) => `ليوم ${v(d)}`],
  // Carte du haut
  ['Bonjour (.+)', (v, nom) => `مرحبًا ${isoler(nom)}`],
  ['Votre équipe arrive, dans environ (\\d+) minutes', (v, n) => `فريقكم سيصل بعد حوالي ${n} دقيقة`],
  ['Arrivée estimée dans environ (\\d+) minutes\\.', (v, n) => `الوصول المتوقع بعد حوالي ${n} دقيقة.`],
  ['Votre équipe est à environ (.+) km\\.', (v, n) => `فريقكم على بعد حوالي ${n} كم.`],
  [`Votre pose (était|est) prévue (${DATE})\\.?`, (v, temps, d) => `${temps === 'était' ? 'كان التركيب مقررًا' : 'التركيب مقرر'} يوم ${v(d)}`],
  [`Date de votre pose : (${DATE})\\.`, (v, d) => `تاريخ التركيب: ${v(d)}.`],
  [`Pose commencée (${DATE})\\.`, (v, d) => `بدأ التركيب يوم ${v(d)}.`],
  ["Aujourd'hui, jour (\\d+) sur (\\d+)\\.", (v, n, total) => `اليوم ${n} من أصل ${total}.`],
  [`Votre équipe revient (${DATE})(, dernier jour prévu de la pose)?\\.`,
    (v, d, fin) => `يعود فريقكم يوم ${v(d)}${fin ? '، وهو آخر يوم مقرر للتركيب' : ''}.`],
  [`Fin de la pose prévue (${DATE})\\.`, (v, d) => `نهاية التركيب مقررة يوم ${v(d)}.`],
  ['Étape suivante : (.+)\\.', (v, e) => `المرحلة التالية: ${v(e)}.`],
  ['Votre installation : (.+)', (v, e) => `تركيبكم: ${v(e)}`],
  [`Prochaine nouvelle le (${DATE})\\.`, (v, d) => `الخبر القادم يوم ${v(d)}.`],
  ["L'équipe de (.+) est attendue (.+)\\.", (v, nom, q) => `فريق ${isoler(nom)} منتظر ${v(q)}.`],
  ['Notre équipe est attendue (.+)\\.', (v, q) => `فريقنا منتظر ${v(q)}.`],
  ["L'équipe de (.+) arrive ((?:entre|à partir de) .+)\\.", (v, nom, q) => `يصل فريق ${isoler(nom)} ${v(q)}.`],
  ['Notre équipe arrive ((?:entre|à partir de) .+)\\.', (v, q) => `يصل فريقنا ${v(q)}.`],
  ["L'équipe de (.+) s'occupe de votre pose\\.", (v, nom) => `فريق ${isoler(nom)} مكلف بالتركيب.`],
  ["Notre équipe s'occupe de votre pose\\.", () => 'فريقنا مكلف بالتركيب.'],
  ['(\\p{L}+|\\d+) personnes?(?:, pendant (.+))?\\.', (v, n, d) => (nombre(n)
    ? `${compte(nombre(n), 'شخص واحد', 'شخصان', 'أشخاص', 'شخصًا')}${d ? `، لمدة ${v(d)}` : ''}.` : null)],
  ['Pendant (.+)\\.', (v, d) => `لمدة ${v(d)}.`],
  // Prochain passage
  ["(.+) : l'équipe est attendue (.+)\\.", (v, o, q) => `${v(o)}: الفريق منتظر ${v(q)}.`],
  ["L'équipe est attendue (.+)\\.", (v, q) => `الفريق منتظر ${v(q)}.`],
  [`(.+) : arrivée prévue(?: (${DATE}),)? ((?:entre|à partir de) .+)\\.`,
    (v, o, d, q) => `${v(o)}: الوصول مقرر ${d ? `يوم ${v(d)} ` : ''}${v(q)}.`],
  [`Arrivée prévue(?: (${DATE}),)? ((?:entre|à partir de) .+)\\.`,
    (v, d, q) => `الوصول مقرر ${d ? `يوم ${v(d)} ` : ''}${v(q)}.`],
  [`(.+?),? prévue? (?:le )?(${QUAND})(\\.?)`, (v, o, q, point) => (v(o) === o ? null : `${v(o)}: مقرر ${v(q)}${point}`)],
  // Étapes, garanties, dossier réseau
  ['étape (\\d+) sur (\\d+)', (v, n, total) => `المرحلة ${n} من ${total}`],
  ['reçu le (.+)', (v, d) => `وصلت يوم ${v(d)}`],
  ['(.+ : .+) · (.+ : .+)', (v, a, b) => `${v(a)} · ${v(b)}`],
  ['(Garantie .+) : (\\d+ (?:ans?|mois))', (v, g, d) => `${v(g)}: ${v(d)}`],
  [`accepté(?: le (${DATE}))?(?: \\((.+)\\))?(?:, déposé le (${DATE}))?\\.`,
    (v, d, chez, depot) => `تم قبوله${d ? ` يوم ${v(d)}` : ''}${chez ? ` (${isoler(chez)})` : ''}${depot ? `، بعد إيداعه يوم ${v(depot)}` : ''}.`],
  [`déposé(?: le (${DATE}))?\\. Un complément est demandé(?: \\((.+)\\))?\\.`,
    (v, d, chez) => `تم إيداعه${d ? ` يوم ${v(d)}` : ''}. طُلبت وثائق إضافية${chez ? ` (${isoler(chez)})` : ''}.`],
  [`déposé(?: le (${DATE}))?\\. En attente de la réponse de l'organisme(?: \\((.+)\\))?\\.`,
    (v, d, chez) => `تم إيداعه${d ? ` يوم ${v(d)}` : ''}. في انتظار جواب الجهة المختصة${chez ? ` (${isoler(chez)})` : ''}.`],
  [`(.+) : (${DATE})\\.`, (v, e, d) => `${v(e)}: ${v(d)}.`],
  // Réponse à la date de pose
  [`La pose du (${DATE}) : confirmée avec vous par téléphone\\.`, (v, d) => `موعد التركيب يوم ${v(d)}: تم تأكيده معكم هاتفيًا.`],
  ['La date de votre pose : confirmée avec vous par téléphone\\.', () => 'تاريخ التركيب: تم تأكيده معكم هاتفيًا.'],
  [`Vous avez confirmé la pose du (${DATE})\\. Merci\\.`, (v, d) => `لقد أكدتم موعد التركيب يوم ${v(d)}. شكرًا.`],
  ['Vous avez confirmé la date de votre pose\\. Merci\\.', () => 'لقد أكدتم تاريخ التركيب. شكرًا.'],
  [`(?:Vous avez proposé (${DATE})\\. )?Votre demande est transmise à la personne qui suit votre dossier\\. `
    + `Tant qu'une nouvelle date n'est pas fixée avec vous, la pose reste prévue(?: (${DATE}))?\\.`,
  (v, d, p) => `${d ? `لقد اقترحتم يوم ${v(d)}. ` : ''}تم إبلاغ الشخص المكلف بملفكم بطلبكم. `
    + `ما دام لم يُحدد تاريخ جديد معكم، يبقى التركيب مقررًا${p ? ` يوم ${v(p)}` : ''}.`],
  // Photos
  [`Photo de votre chantier, (${DATE})`, (v, d) => `صورة من ورشتكم، ${v(d)}`],
  [`Voir la photo(?: (\\d+))?(?: du (${DATE}))?`, (v, n, d) => `عرض الصورة${n ? ` ${n}` : ''}${d ? ` ليوم ${v(d)}` : ''}`],
  // Demande de service après-vente
  ['Fusionné dans (.+)', (v, r) => `تم دمجه في ${isoler(r)}`],
  ['(\\d) étoiles?', (v, n) => `${n} من 5`],
  // Votre dossier
  ['Il reste ouvert jusqu\'au (.+)\\.', (v, d) => `يبقى مفتوحًا إلى غاية ${isoler(d)}.`],
  ['Avant la signature de votre devis (.+)\\.', (v, r) => `قبل توقيع عرض السعر ${isoler(r)}.`],
  ['Visite technique prévue le (\\S+)(?: à (\\S+))?\\.', (v, d, h) => `الزيارة التقنية مقررة يوم ${isoler(d)}${h ? ` على الساعة ${isoler(h)}` : ''}.`],
  ['Lire et signer le devis (.+)', (v, r) => `قراءة وتوقيع عرض السعر ${isoler(r)}`],
  ['Le devis (.+) est prêt à signer : demandez-nous son lien\\.', (v, r) => `عرض السعر ${isoler(r)} جاهز للتوقيع: اطلبوا منا رابطه.`],
  ['Régler la facture (.+)', (v, r) => `أداء الفاتورة ${isoler(r)}`],
  ['(.+ MAD), avant le (.+)', (v, m, d) => `${isoler(m)}، قبل ${isoler(d)}`],
  ['Vous avez demandé une modification le (.+)\\. Notre équipe l\'a reçu\\.', (v, d) => `طلبتم تعديلًا يوم ${isoler(d)}. توصل به فريقنا.`],
  ['Vous avez refusé ce devis le (.+)\\. Notre équipe l\'a reçu\\.', (v, d) => `رفضتم هذا العرض يوم ${isoler(d)}. توصل فريقنا بجوابكم.`],
  ['Du (\\S+), à régler avant le (\\S+)', (v, a, b) => `بتاريخ ${isoler(a)}، للأداء قبل ${isoler(b)}`],
  ['Du (\\S+)', (v, a) => `بتاريخ ${isoler(a)}`],
  ['Reçu le (\\S+) \\((.+)\\)', (v, d, mode) => `تم التوصل به يوم ${isoler(d)} (${v(mode)})`],
  ['de la facture (.+)', (v, r) => `للفاتورة ${isoler(r)}`],
  ['Vous avez annoncé (.+) virés le (\\S+?)(, avec votre reçu)?\\. La facture reste due jusqu\'à ce que nous ayons vu l\'argent sur notre compte\\.',
    (v, m, d, recu) => `أخبرتمونا بتحويل ${isoler(m)} يوم ${isoler(d)}${recu ? '، مع الوصل' : ''}. تبقى الفاتورة مستحقة إلى أن نتحقق من وصول المبلغ إلى حسابنا.`],
  ['Devis signé (.+)', (v, r) => `عرض السعر الموقع ${isoler(r)}`],
  ['Reçu de paiement, facture (.+)', (v, r) => `وصل أداء، الفاتورة ${isoler(r)}`],
  ['Chantier (.+)', (v, r) => `الورشة ${isoler(r)}`],
].map(([source, rendre]) => [new RegExp(`^${source}$`, 'u'), rendre])

/** La phrase arabe, ou la phrase française reçue quand rien ne la traduit. */
export function traduire(phrase) {
  if (typeof phrase !== 'string') return phrase
  const source = simplifier(phrase)
  if (Object.hasOwn(EXACTES, source)) return EXACTES[source]
  for (const [motif, rendre] of MOTIFS) {
    const m = motif.exec(source)
    const rendu = m && rendre(traduire, ...m.slice(1))
    if (rendu) return rendu
  }
  return phrase
}
