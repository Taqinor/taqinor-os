/**
 * L5 questionnaire (08/12/2026, lane W2-PRO ; tour 1, lane PRO) — textes FR / EN / AR du parcours
 * PRO (commerce, industrie). Données seulement. Les questions gardent le sens décidé par le
 * fondateur (03/10, 26-27/10/2026 : contrat `lead_pro.json`) ; au tour 1 plusieurs questions
 * liées partagent un écran : l'écran a un titre (TEXTES_PRO), chaque question son libellé
 * (QUESTIONS_PRO). Sous chaque titre, une phrase : à quoi sert la question, ou « où le lire sur
 * votre facture » (AIDES_FACTURE, CQSTW7). Aucun chiffre promis. Rien de Q21.
 */
import { type L3, L, AIDES_FACTURE, CATEGORIE_LABELS } from './questionnaireChamps';
import type { OptionCarte, TexteEcran } from './questionnaireTextes';
import { lireIdCategorie } from './questionnaireParcoursPro';

const FACTURE = L('Sur votre facture', 'On your bill', 'في فاتورتكم');
const CONSO = L('Votre consommation', 'Your consumption', 'استهلاككم');
const ACTIVITE = L('Votre activité', 'Your activity', 'نشاطكم');
const HORAIRES = L('Vos horaires', 'Your hours', 'أوقات عملكم');
const SITE = L('Votre site', 'Your site', 'موقعكم');
const SOCIETE = L('Votre société', 'Your company', 'شركتكم');
const FACULTATIF = L('Facultatif', 'Optional', 'اختياري');

/** Titre de chaque ÉCRAN (questions de catégorie : ParcoursPro.astro les compose). */
export const TEXTES_PRO: Record<string, TexteEcran> = {
  // Raccourci du 08/12 soir : montant, kWh et relevé sur UN écran « Votre consommation ».
  conso: {
    surtitre: CONSO,
    titre: L('Quel est le montant de votre dernière facture ?', 'What is the amount of your latest bill?', 'ما هو مبلغ آخر فاتورة لكم؟'),
    pourquoi: L('Le total à payer, en dirhams. À peu près suffit.', 'The total due, in dirhams. Roughly is enough.', 'المبلغ الإجمالي بالدرهم. تقريباً يكفي.'),
  },
  // Moyenne tension connue à l'ouverture : pas de montant, les kWh en premier.
  conso_mt: {
    surtitre: CONSO,
    titre: L('Combien de kWh sur votre dernière facture ?', 'How many kWh on your latest bill?', 'كم كيلوواط ساعة في آخر فاتورة لكم؟'),
    pourquoi: L(
      "Un seul mois suffit. C'est le nombre suivi de « kWh » sur la facture.",
      'One month is enough. It is the number followed by “kWh” on the bill.',
      'شهر واحد يكفي. هو الرقم المتبوع بـ «kWh» في الفاتورة.',
    ),
  },
  contrat: {
    surtitre: FACTURE,
    titre: L("Quel est votre contrat d'électricité ?", 'What is your electricity contract?', 'ما هو نوع عقد الكهرباء لديكم؟'),
    pourquoi: AIDES_FACTURE.contrat,
  },
  kva: {
    surtitre: FACTURE,
    titre: L('Quelle est votre puissance souscrite, en kVA ?', 'What is your subscribed power, in kVA?', 'ما هي القدرة المشترك بها، بالكيلوفولت أمبير (kVA)؟'),
    pourquoi: AIDES_FACTURE.kva,
  },
  categorie: {
    surtitre: ACTIVITE,
    titre: L('Quelle est votre activité ?', 'What is your activity?', 'ما هو نشاطكم؟'),
    pourquoi: L('Chaque activité consomme à sa façon : on part de la vôtre.', 'Every activity uses power in its own way: we start from yours.', 'كل نشاط يستهلك بطريقته: ننطلق من نشاطكم.'),
  },
  // Raccourci du 08/12 soir : production, export et équipes d'une usine sur UN écran.
  usine: {
    surtitre: ACTIVITE,
    titre: L('Votre usine', 'Your factory', 'مصنعكم'),
    pourquoi: L('Trois réponses courtes suffisent.', 'Three short answers are enough.', 'ثلاثة أجوبة قصيرة تكفي.'),
  },
  // Raccourci du 08/12 soir : jours, heures, fermeture et hors horaires sur UN écran.
  ouverture: {
    surtitre: HORAIRES,
    titre: L('Quand êtes-vous ouverts ?', 'When are you open?', 'متى تكونون مفتوحين؟'),
    pourquoi: L(
      "Les panneaux produisent le jour : vos horaires décident de ce qu'ils couvrent.",
      'Panels produce during the day: your hours decide what they cover.',
      'الألواح تنتج في النهار: أوقات عملكم تحدد ما تغطيه.',
    ),
  },
  // Raccourci du 08/12 soir : où poser, la toiture et la surface sur UN écran.
  pose: {
    surtitre: SITE,
    titre: L('Où pourrait-on poser les panneaux ?', 'Where could the panels go?', 'أين يمكن وضع الألواح؟'),
    pourquoi: L("La pose n'est pas la même sur un toit, une ombrière ou un terrain.", 'Mounting differs on a roof, a canopy or open ground.', 'التركيب يختلف فوق سطح أو مظلة أو أرض.'),
  },
  pente: {
    surtitre: SITE,
    titre: L('La pente et l’orientation de votre toit', 'Your roof’s slope and direction', 'ميل سطحكم واتجاهه'),
    pourquoi: L(
      'Les panneaux suivront votre toit : sa pente et son orientation changent la production. « Je ne sais pas » convient.',
      'The panels will follow your roof: its slope and direction change the production. “I don’t know” is fine.',
      'الألواح ستتبع سطحكم: ميله واتجاهه يغيّران الإنتاج. «لا أعرف» كافٍ.',
    ),
  },
  position: {
    surtitre: SITE,
    titre: L('Où se trouve votre site ?', 'Where is your site?', 'أين يوجد موقعكم؟'),
    pourquoi: L(
      'Partagez la position de votre site : votre position permet un calcul heure par heure de la production.',
      'Share the position of your site: it lets us calculate your solar production hour by hour.',
      'شاركوا موقع منشأتكم: موقعكم يسمح بحساب الإنتاج ساعة بساعة.',
    ),
  },
  societe: {
    surtitre: SOCIETE,
    titre: L('À quel nom établir le devis ?', 'In whose name should the quote be made out?', 'باسم من نحرر عرض الثمن؟'),
    pourquoi: L('Ces informations figureront sur le devis et la facture.', 'This information will appear on the quote and invoice.', 'ستظهر هذه المعلومات في عرض الثمن والفاتورة.'),
  },
  visite: {
    surtitre: FACULTATIF,
    titre: L('Pour gagner du temps à la visite', 'To save time at the visit', 'لربح الوقت عند الزيارة'),
    pourquoi: L(
      'Rien n’est obligatoire : ouvrez seulement ce que vous avez sous la main.',
      'Nothing is required: open only what you have at hand.',
      'لا شيء إلزامي: افتحوا فقط ما هو في متناولكم.',
    ),
  },
};

/** Libellé (et aide) de chaque QUESTION posée dans un écran qui en regroupe plusieurs. */
export const QUESTIONS_PRO: Record<string, { titre: L3; aide?: L3 }> = {
  option_bt: { titre: L('Option normale ou bi-horaire ? (facultatif)', 'Standard or two-rate option? (optional)', 'الخيار العادي أم خيار التوقيتين؟ (اختياري)'), aide: AIDES_FACTURE.option_bt },
  tension: { titre: L('Votre site est raccordé en…', 'Your site is connected to…', 'موقعكم مربوط بـ…'), aide: AIDES_FACTURE.tension },
  phase: { titre: L('Votre installation est en…', 'Your installation is…', 'تركيبكم الكهربائي…'), aide: L("C'est écrit sur votre facture ou sur votre compteur.", 'It is written on your bill or on your meter.', 'مكتوب في فاتورتكم أو على عدادكم.') },
  // Écran de la consommation : les kWh d'un mois sous le montant, « si vous l'avez ».
  kwh_ou: {
    titre: L("Ou en kWh, si vous l'avez", 'Or in kWh, if you have it', 'أو بالكيلوواط ساعة، إن كان لديكم'),
    aide: L("Un seul mois suffit : le nombre suivi de « kWh » sur la facture.", 'One month is enough: the number followed by “kWh” on the bill.', 'شهر واحد يكفي: الرقم المتبوع بـ «kWh» في الفاتورة.'),
  },
  // Écran de l'usine.
  secteur: { titre: L('Que fabriquez-vous ou que transformez-vous sur ce site ?', 'What do you make or process on this site?', 'ماذا تصنعون أو تحوّلون في هذا الموقع؟') },
  export_ue: { titre: L("Exportez-vous une partie de votre production vers l'Union européenne ?", 'Do you export part of your production to the European Union?', 'هل تصدّرون جزءاً من إنتاجكم إلى الاتحاد الأوروبي؟') },
  equipes: { titre: L('Vous travaillez en…', 'You work in…', 'تشتغلون بـ…') },
  jours: { titre: L('Les jours ouverts ou en production', 'Open or production days', 'أيام العمل أو الإنتاج') },
  heures: { titre: L('Votre journée commence et se termine à…', 'Your day starts and ends at…', 'يبدأ يومكم وينتهي على الساعة…'), aide: L('En heures, de 0 à 24.', 'In hours, from 0 to 24.', 'بالساعات، من 0 إلى 24.') },
  fermeture: { titre: L("Fermez-vous certains mois de l'année ?", 'Do you close in certain months of the year?', 'هل تغلقون في بعض أشهر السنة؟') },
  hors_horaires: {
    titre: L('Des équipements tournent-ils la nuit ou hors de vos horaires ?', 'Does any equipment run at night or outside your hours?', 'هل توجد أجهزة تشتغل في الليل أو خارج أوقات العمل؟'),
    aide: L('Chambres froides, frigos, fours de nuit, pompes.', 'Cold rooms, fridges, night ovens, pumps.', 'غرف التبريد، الثلاجات، الأفران الليلية، المضخات.'),
  },
  toiture_pro: { titre: L('Comment est faite votre toiture ?', 'What is your roof made of?', 'مم يتكوّن سطحكم؟') },
  surface_m2: {
    titre: L('Quelle surface est disponible, à peu près ?', 'Roughly how much surface is available?', 'كم تقريباً من المساحة متاحة؟'),
    aide: L('En mètres carrés. Une estimation suffit.', 'In square metres. An estimate is enough.', 'بالمتر المربع. التقدير يكفي.'),
  },
  pente: { titre: L('La pente, en degrés', 'The slope, in degrees', 'الميل، بالدرجات') },
  orientation: { titre: L('Vers où est-il tourné ?', 'Which way does it face?', 'إلى أي اتجاه يتجه؟') },
  tva: {
    titre: L('Votre entreprise récupère-t-elle la TVA sur ses achats ?', 'Does your company recover VAT on its purchases?', 'هل تسترجع شركتكم الضريبة على القيمة المضافة على مشترياتها؟'),
    aide: L('Cela décide si le devis se lit hors taxes ou toutes taxes comprises.', 'It decides whether the quote reads excluding or including tax.', 'هذا يحدد هل يُقرأ عرض الثمن دون احتساب الرسوم أم مع احتسابها.'),
  },
  // Écran facultatif « pour gagner du temps à la visite » : un repli par groupe.
  identifiants: { titre: L('Identifiants de la société (ICE, RC, IF, siège)', 'Company identifiers (ICE, RC, IF, head office)', 'معرّفات الشركة (ICE، RC، IF، المقر)'), aide: AIDES_FACTURE.ice },
  contact2: { titre: L('Une autre personne à contacter', 'Someone else to contact', 'شخص آخر للتواصل'), aide: L('Pouvons-nous lui envoyer le devis ?', 'May we send them the quote?', 'هل يمكننا إرسال عرض الثمن إليه؟') },
  groupe: { titre: L('Un groupe électrogène sur le site', 'A generator on site', 'مولد كهربائي في الموقع') },
  pv_existant: { titre: L('Des panneaux solaires déjà installés', 'Solar panels already installed', 'ألواح شمسية مركّبة سابقاً'), aide: L('En kWc, écrite sur le dossier de votre installation.', 'In kWp, written in your installation file.', 'بالكيلوواط ذروة، مكتوبة في ملف تركيبكم.') },
  cos_phi: { titre: L('Un cos φ ou une pénalité d’énergie réactive', 'A power factor (cos φ) or reactive-energy penalty', 'معامل القدرة (cos φ) أو غرامة الطاقة غير الفعالة'), aide: AIDES_FACTURE.cos_phi },
  releve_mt: {
    titre: L('Les registres de votre facture moyenne tension', 'The registers of your medium-voltage bill', 'سجلات فاتورة الضغط المتوسط'),
    aide: L(
      'Pointe, heures pleines, heures creuses : les trois lignes en kWh, pour les mois saisis.',
      'Peak, standard and off-peak hours: the three kWh lines, for the months entered.',
      'الذروة، الساعات العادية، الساعات الدنيا: الأسطر الثلاثة بالكيلوواط ساعة، للأشهر المدخلة.',
    ),
  },
  photo_poste: { titre: L('Une photo du compteur', 'A photo of the meter', 'صورة للعداد') },
};

/** Sous la saisie du kVA : jamais « facultatif » (fondateur 26/10/2026), la photo de la facture suffit
 *  — et le bouton photo est sur l'écran (tour 1, point 4). */
export const KVA_PHOTO = L(
  'Si vous ne la trouvez pas, une photo de votre facture nous suffit.',
  "If you can't find it, a photo of your bill is enough.",
  'إن لم تجدوها، تكفينا صورة لفاتورتكم.',
);

/** Écran des kWh : un mois suffit, l'année derrière ce bouton. */
export const RELEVE_ANNEE = L("J'ai mes factures de l'année", 'I have my bills for the year', 'لدي فواتير السنة');
export const RELEVE_ANNEE_AIDE = L(
  "Mois par mois, en commençant par le plus récent ; jusqu'à douze mois.",
  'Month by month, starting with the most recent; up to twelve months.',
  'شهراً بشهر، بدءاً بآخر شهر؛ حتى اثني عشر شهراً.',
);

/** C-9 — résumé du relevé au récapitulatif : « 12 mois · 167 300 kWh sur l'année ». */
export const RELEVE_RESUME = {
  annee: L("sur l'année", 'over the year', 'على السنة'),
  total: L('au total', 'in total', 'في المجموع'),
};
/** Récapitulatif des registres MT de l'écran facultatif : « 3 mois détaillés par registre ». */
export const REGISTRES_RESUME = L('détaillés par registre', 'split by time band', 'مفصّلة حسب الفترات');
/** C-8 — aucune consommation donnée : une ligne en clair au récapitulatif, sans bloquer. */
export const SANS_CONSO = L(
  "Votre consommation manque (montant, kWh ou photo de facture) : sans elle, pas d'étude chiffrée. Vous pouvez envoyer quand même.",
  'Your consumption is missing (amount, kWh or a photo of the bill): without it, no costed study. You can still send.',
  'استهلاككم غير موجود (المبلغ أو الكيلوواط ساعة أو صورة الفاتورة): بدونه لا توجد دراسة مرقّمة. يمكنكم الإرسال رغم ذلك.',
);
/** C-13 — registres MT qui ne font pas le total du mois : note douce sous la ligne. */
export const ECART_REGISTRES = L(
  'Pointe + pleines + creuses = {somme} kWh, mais {total} kWh pour ce mois : vérifiez sur la facture si vous le pouvez.',
  'Peak + standard + off-peak = {somme} kWh, but {total} kWh for this month: check the bill if you can.',
  'الذروة + العادية + الدنيا = {somme} ك.و.س، لكن {total} ك.و.س لهذا الشهر: تحققوا من الفاتورة إن أمكن.',
);

/** Phrase sous le titre des questions propres à la catégorie. */
export const POURQUOI_CATEGORIE: Record<'number' | 'choix' | 'heures', L3> = {
  number: L('Un ordre de grandeur suffit.', 'A rough figure is enough.', 'رقم تقريبي يكفي.'),
  choix: L('Chaque réponse précise votre consommation, heure par heure.', 'Each answer refines your consumption, hour by hour.', 'كل جواب يدقق استهلاككم ساعة بساعة.'),
  heures: L('Pour placer votre consommation aux bonnes heures.', 'To place your consumption at the right hours.', 'لوضع استهلاككم في الساعات الصحيحة.'),
};
/** Titre d'un écran qui pose plusieurs questions de l'activité. */
export const TITRE_CATEGORIE = L('Quelques précisions sur votre activité', 'A few details about your activity', 'بعض التفاصيل عن نشاطكم');

const OUI_NON: OptionCarte[] = [
  { valeur: 'oui', picto: 'coche', l: L('Oui', 'Yes', 'نعم') },
  { valeur: 'non', picto: 'croix', l: L('Non', 'No', 'لا') },
];
const NSP = (valeur: string, sous?: L3): OptionCarte => ({ valeur, picto: 'question', l: L('Je ne sais pas', "I don't know", 'لا أعرف'), ...(sous ? { sous } : {}) });

/** Cartes des listes fermées (valeurs = contrat `lead_pro.json`, épinglées par un test). */
export const OPTIONS_PRO: Record<string, OptionCarte[]> = {
  // Repli seulement : un lien qui sert la tension SANS le contrat (la tension vient d'habitude du contrat).
  tension: [
    { valeur: 'bt', picto: 'compteur', l: L('Basse tension (BT)', 'Low voltage (LV)', 'ضغط منخفض (BT)'), sous: L('compteur ordinaire', 'standard meter', 'عداد عادي') },
    { valeur: 'mt', picto: 'eclair', l: L('Moyenne tension (MT)', 'Medium voltage (MV)', 'ضغط متوسط (MT)'), sous: L('poste de transformation', 'transformer substation', 'محطة تحويل') },
    NSP('ne_sait_pas', L("ce n'est pas grave", "that's fine", 'لا بأس')),
  ],
  // Tour 1 : les contrats groupés par tension — la tension en est DÉDUITE (plus de contradiction).
  contrat: [
    { valeur: 'bt_patente', picto: 'contrat', l: L('Patenté (commerce)', 'Business', 'مهني (تجاري)'),
      entete: L('Basse tension — compteur ordinaire', 'Low voltage — standard meter', 'ضغط منخفض — عداد عادي') },
    { valeur: 'bt_force_motrice', picto: 'eclair', l: L('Force motrice', 'Motive power', 'القوة المحركة'), sous: L('pour les machines', 'for machines', 'للآلات'), avance: false },
    { valeur: 'bt_domestique', picto: 'maison', l: L('Domestique', 'Domestic', 'منزلي') },
    { valeur: 'mt_general', picto: 'compteur', l: L('Moyenne tension', 'Medium voltage', 'ضغط متوسط'), sous: L('tarif général', 'general tariff', 'التعريفة العامة'),
      entete: L('Moyenne tension — poste de transformation', 'Medium voltage — transformer substation', 'ضغط متوسط — محطة تحويل') },
    { ...NSP('ne_sait_pas'), entete: L('Pas sûr ?', 'Not sure?', 'لستم متأكدين؟') },
  ],
  option_bt: [
    { valeur: 'normale', picto: 'egal', l: L('Option normale', 'Standard option', 'الخيار العادي') },
    { valeur: 'bi_horaire', picto: 'horloge', l: L('Option bi-horaire', 'Two-rate option', 'خيار التوقيتين'), sous: L('heures pleines / heures creuses', 'peak / off-peak hours', 'ساعات الذروة / الساعات العادية') },
    NSP(''),
  ],
  phase: [
    { valeur: 'monophase', picto: 'prise', l: L('Monophasé', 'Single-phase', 'أحادي الطور') },
    { valeur: 'triphase', picto: 'eclair', l: L('Triphasé', 'Three-phase', 'ثلاثي الأطوار') },
    NSP('inconnu'),
  ],
  export_ue: [...OUI_NON, NSP('')],
  equipes: [
    { valeur: '1x8', picto: 'soleil', l: L('Une équipe de jour', 'One day shift', 'فريق واحد نهاراً') },
    { valeur: '2x8', picto: 'demi', l: L('Deux équipes', 'Two shifts', 'فريقان') },
    { valeur: '3x8', picto: 'lune', l: L('Trois équipes', 'Three shifts', 'ثلاثة فرق') },
    { valeur: 'continu', picto: 'horloge', l: L('En continu', 'Continuous', 'بشكل متواصل') },
    NSP('ne_sait_pas'),
  ],
  fermeture: [
    { valeur: 'non', picto: 'soleil', l: L('Non, nous ne fermons jamais', 'No, we never close', 'لا، لا نغلق أبداً') },
    { valeur: 'oui', picto: 'horloge', l: L('Oui, certains mois', 'Yes, some months', 'نعم، بعض الأشهر'), avance: false },
  ],
  hors_horaires: [
    { valeur: 'aucun', picto: 'soleil', l: L('Aucun', 'None', 'لا شيء') },
    { valeur: 'un_peu', picto: 'demi', l: L('Un peu', 'A few', 'قليلاً'), sous: L('un frigo, une pompe', 'a fridge, a pump', 'ثلاجة، مضخة') },
    { valeur: 'beaucoup', picto: 'lune', l: L('Beaucoup', 'A lot', 'كثيراً'), sous: L('chambres froides, fours de nuit', 'cold rooms, night ovens', 'غرف تبريد، أفران ليلية') },
  ],
  surface: [
    { valeur: 'toiture', picto: 'hangar', l: L('Sur la toiture', 'On the roof', 'فوق السطح') },
    { valeur: 'ombriere', picto: 'voiture', l: L('Sur une ombrière de parking', 'On a parking canopy', 'فوق مظلة موقف السيارات') },
    { valeur: 'terrain', picto: 'soleil', l: L('Sur un terrain', 'On open ground', 'على أرض مفتوحة') },
  ],
  toiture_pro: [
    { valeur: 'terrasse_beton', picto: 'plat', l: L('Terrasse béton', 'Concrete flat roof', 'سطح إسمنتي مسطح') },
    { valeur: 'tole_metal', picto: 'hangar', l: L('Tôle métallique', 'Metal sheet', 'صفائح معدنية') },
    { valeur: 'bac_acier', picto: 'hangar', l: L('Bac acier', 'Steel decking', 'ألواح فولاذية') },
    { valeur: 'fibrociment', picto: 'hangar', l: L('Fibrociment', 'Fibre cement', 'الألياف الإسمنتية') },
    { valeur: 'tuiles', picto: 'maison', l: L('Tuiles', 'Tiles', 'قرميد') },
    { valeur: 'autre', picto: 'autre', l: L('Autre', 'Other', 'أخرى') },
  ],
  orientation: [
    { valeur: 'sud', l: L('Sud', 'South', 'الجنوب') },
    { valeur: 'sud_est', l: L('Sud-Est', 'South-East', 'الجنوب الشرقي') },
    { valeur: 'sud_ouest', l: L('Sud-Ouest', 'South-West', 'الجنوب الغربي') },
    { valeur: 'est', l: L('Est', 'East', 'الشرق') },
    { valeur: 'ouest', l: L('Ouest', 'West', 'الغرب') },
    { valeur: 'autre', l: L('Nord ou autre', 'North or other', 'الشمال أو غيره') },
    { valeur: '', l: L('Je ne sais pas', "I don't know", 'لا أعرف') },
  ],
  tva: [
    { valeur: 'oui', picto: 'coche', l: L('Oui', 'Yes', 'نعم') },
    { valeur: 'non', picto: 'croix', l: L('Non', 'No', 'لا') },
    NSP('ne_sait_pas'),
  ],
  groupe: OUI_NON,
  bool: [...OUI_NON, NSP('')],
};

/** Cartes d'une question de catégorie à choix (`select`) — libellés CAT_OPTION_LABELS. */
export const PICTO_CAT_OPTION: Record<string, string> = { midi: 'soleil', soir: 'lune', continu: 'horloge', electrique: 'prise' };

/** Catégories, dans l'ordre du contrat (`lead_pro.json`). Aucune « usine » : le contrat n'en a pas
 *  (une usine est un lead industriel, servi « que fabriquez-vous » à la place — serveur CIQ412). */
export const CATEGORIES = Object.keys(CATEGORIE_LABELS);

export const CHERCHER_ACTIVITE = L('Chercher : hôtel, boulangerie, atelier…', 'Search: hotel, bakery, workshop…', 'ابحثوا: فندق، مخبزة، ورشة…');
export const AUCUNE_ACTIVITE = L('Aucune activité ne correspond : choisissez « Autre activité ».', 'No match: choose “Other activity”.', 'لا يوجد نشاط مطابق: اختاروا «نشاط آخر».');
export const AJOUTER_MOIS = L('+ Ajouter un mois', '+ Add a month', '+ إضافة شهر');
export const NSP_REGISTRES = L('Je ne les ai pas', "I don't have them", 'ليست لدي');
export const GPS_SITE = L('Je suis sur le site : partager ma position', "I'm on site: share my position", 'أنا في الموقع: مشاركة موقعي');
export const UNITES = {
  kwh: L('kWh', 'kWh', 'ك.و.س'),
  kva: L('kVA', 'kVA', 'kVA'), // C-21 : écrit comme sur la facture, aussi en arabe
  kwc: L('kWc', 'kWp', 'ك.و.ذ'),
  m2: L('m²', 'm²', 'م²'),
  deg: L('°', '°', '°'),
  h: L('h', 'h', 'س'),
  pct: L('%', '%', '%'),
  m3: L('m³', 'm³', 'م³'),
  c: L('°C', '°C', '°م'),
  cos: L('cos φ', 'cos φ', 'cos φ'),
  litres: L('L', 'L', 'ل'),
  dh: L('DH', 'DH', 'درهم'),
  aucune: L('', '', ''),
};
export const DE_A = { de: L('De', 'From', 'من'), a: L('À', 'To', 'إلى') };

/** Libellés des saisies des écrans à plusieurs champs (ids gardés d'avant la refonte). */
export const CHAMPS_PRO: Record<string, L3> = {
  secteur_industriel: L('Votre production, en quelques mots', 'Your production, in a few words', 'إنتاجكم في بضع كلمات'),
  societe: L('Raison sociale', 'Company name', 'الاسم التجاري للشركة'),
  adresse_siege: L('Adresse du siège, si elle diffère de celle du site', 'Head-office address, if different from the site', 'عنوان المقر الاجتماعي، إن اختلف عن عنوان الموقع'),
  fonction_contact: L("Votre fonction dans l'entreprise", 'Your role in the company', 'وظيفتكم في الشركة'),
  ice: L("ICE de l'entreprise (il figurera sur le devis et la facture)", 'Company ICE (it will appear on the quote and invoice)', 'رقم ICE للشركة (سيظهر في عرض الثمن والفاتورة)'),
  rc: L('Numéro de registre de commerce (RC)', 'Trade register (RC) number', 'رقم السجل التجاري (RC)'),
  if_fiscal: L('Identifiant fiscal (IF)', 'Tax ID (IF)', 'المعرّف الضريبي (IF)'),
  contact_secondaire_nom: L('Son nom', 'Their name', 'اسمه'),
  contact_secondaire_fonction: L('Sa fonction', 'Their role', 'وظيفته'),
  contact_secondaire_telephone: L('Son téléphone', 'Their phone', 'هاتفه'),
  contact_secondaire_email: L('Son e-mail', 'Their e-mail', 'بريده الإلكتروني'),
  groupe_kva: L('Sa puissance', 'Its power', 'قدرته'),
  groupe_litres_mois: L('Gasoil par mois', 'Diesel per month', 'الغازوال في الشهر'),
  groupe_depense_mad_mois: L('Dépense en gasoil par mois', 'Diesel spend per month', 'مصروف الغازوال في الشهر'),
  pointe: L('Pointe', 'Peak', 'الذروة'),
  pleines: L('Pleines', 'Standard', 'العادية'),
  creuses: L('Creuses', 'Off-peak', 'الدنيا'),
};

/** Titres et lignes des cartes photo du lien pro. */
export const PHOTO_CARTES_PRO: Record<string, { titre: L3; sous: L3 }> = {
  photo_factures: {
    titre: L("Vos factures d'électricité", 'Your electricity bills', 'فواتير الكهرباء'),
    sous: L("jusqu'à douze mois ; une seule suffit", 'up to twelve months; one is enough', 'حتى اثني عشر شهراً؛ واحدة تكفي'),
  },
  photo_poste: {
    titre: L('Le compteur', 'The meter', 'العداد'),
    sous: L('une photo nette suffit', 'one clear photo is enough', 'صورة واضحة تكفي'),
  },
};

/** Mois en toutes lettres (relevé mois par mois, mois de fermeture). */
export const MOIS_LONGS: Record<number, L3> = {
  1: L('Janvier', 'January', 'يناير'), 2: L('Février', 'February', 'فبراير'), 3: L('Mars', 'March', 'مارس'),
  4: L('Avril', 'April', 'أبريل'), 5: L('Mai', 'May', 'ماي'), 6: L('Juin', 'June', 'يونيو'),
  7: L('Juillet', 'July', 'يوليوز'), 8: L('Août', 'August', 'غشت'), 9: L('Septembre', 'September', 'شتنبر'),
  10: L('Octobre', 'October', 'أكتوبر'), 11: L('Novembre', 'November', 'نونبر'), 12: L('Décembre', 'December', 'دجنبر'),
};
export const MOIS_COURTS: Record<number, L3> = {
  1: L('Janv.', 'Jan', 'يناير'), 2: L('Févr.', 'Feb', 'فبراير'), 3: L('Mars', 'Mar', 'مارس'), 4: L('Avr.', 'Apr', 'أبريل'),
  5: L('Mai', 'May', 'ماي'), 6: L('Juin', 'Jun', 'يونيو'), 7: L('Juil.', 'Jul', 'يوليوز'), 8: L('Août', 'Aug', 'غشت'),
  9: L('Sept.', 'Sep', 'شتنبر'), 10: L('Oct.', 'Oct', 'أكتوبر'), 11: L('Nov.', 'Nov', 'نونبر'), 12: L('Déc.', 'Dec', 'دجنبر'),
};
export const JOURS: Record<number, L3> = {
  1: L('Lun', 'Mon', 'إث'), 2: L('Mar', 'Tue', 'ثل'), 3: L('Mer', 'Wed', 'أر'), 4: L('Jeu', 'Thu', 'خم'),
  5: L('Ven', 'Fri', 'جم'), 6: L('Sam', 'Sat', 'سب'), 7: L('Dim', 'Sun', 'أح'),
};

/**
 * Libellé court au récapitulatif : d'un écran, ou d'une LIGNE d'un écran qui pose plusieurs
 * questions (`data-recap-ligne` dans ParcoursPro.astro).
 */
export const RECAP_PRO: Record<string, L3> = {
  // Écrans qui regroupent plusieurs questions (raccourci du 08/12 soir) : une ligne par question
  // au récapitulatif ; le libellé de l'écran ne sert que si aucune ligne n'est rendue.
  conso: L('Consommation', 'Consumption', 'الاستهلاك'),
  usine: L('Votre usine', 'Your factory', 'مصنعكم'),
  ouverture: L('Horaires', 'Hours', 'الساعات'),
  pose: L('Pose', 'Mounting', 'التركيب'),
  facture_pro: L('Dernière facture', 'Latest bill', 'آخر فاتورة'),
  releve: L('Consommation', 'Consumption', 'الاستهلاك'),
  contrat: L('Contrat', 'Contract', 'العقد'),
  option_bt: L('Option tarifaire', 'Tariff option', 'الخيار التعريفي'),
  tension: L('Tension', 'Voltage', 'الضغط'),
  kva: L('Puissance souscrite', 'Subscribed power', 'القدرة المشترك بها'),
  phase: L('Phases', 'Phases', 'الأطوار'),
  categorie: L('Activité', 'Activity', 'النشاط'),
  secteur: L('Production', 'Production', 'الإنتاج'),
  export_ue: L('Export vers l’UE', 'EU exports', 'التصدير إلى الاتحاد الأوروبي'),
  equipes: L('Équipes', 'Shifts', 'الفرق'),
  jours: L('Jours ouverts', 'Open days', 'أيام العمل'),
  heures: L('Horaires', 'Hours', 'الساعات'),
  fermeture: L('Fermeture', 'Closure', 'الإغلاق'),
  hors_horaires: L('Hors horaires', 'Out of hours', 'خارج أوقات العمل'),
  surface: L('Pose', 'Mounting', 'التركيب'),
  toiture_pro: L('Toiture', 'Roof', 'السطح'),
  surface_m2: L('Surface', 'Area', 'المساحة'),
  pente: L('Pente', 'Slope', 'الميل'),
  orientation: L('Orientation', 'Orientation', 'الاتجاه'),
  position: L('Position', 'Location', 'الموقع'),
  societe: L('Société', 'Company', 'الشركة'),
  fonction: L('Votre fonction', 'Your role', 'وظيفتكم'),
  tva: L('TVA récupérable', 'VAT recoverable', 'الضريبة المسترجعة'),
  visite: L('Pour la visite', 'For the visit', 'للزيارة'),
  identifiants: L('ICE, RC, IF', 'ICE, RC, IF', 'ICE، RC، IF'),
  contact2: L('Autre contact', 'Other contact', 'شخص آخر'),
  groupe: L('Groupe électrogène', 'Generator', 'المولد'),
  pv_existant: L('Panneaux existants', 'Existing panels', 'الألواح الحالية'),
  cos_phi: L('Cos φ', 'Cos φ', 'cos φ'),
  releve_mt: L('Registres MT', 'MV registers', 'سجلات الضغط المتوسط'),
  photo_poste: L('Photo du compteur', 'Meter photo', 'صورة العداد'),
};

/** Libellé court des questions propres à la catégorie (récapitulatif). */
export const RECAP_CATEGORIE: Record<string, L3> = {
  chambres: L('Chambres', 'Rooms', 'الغرف'),
  occupation_pct: L("Taux d'occupation", 'Occupancy', 'نسبة الإشغال'),
  piscine: L('Piscine', 'Pool', 'المسبح'),
  heures_piscine: L('Heures de piscine', 'Pool hours', 'ساعات المسبح'),
  blanchisserie: L('Linge sur place', 'Laundry on site', 'الغسيل في المكان'),
  reception_24h: L('Réception 24 h/24', '24 h reception', 'استقبال 24/24'),
  chambres_froides: L('Chambres froides', 'Cold rooms', 'غرف التبريد'),
  horaires: L('Service', 'Service', 'الخدمة'),
  heures: L("Heures d'ouverture", 'Opening hours', 'ساعات العمل'),
  cuisson: L('Cuisson', 'Cooking', 'الطبخ'),
  ouvert_journee_ramadan: L('Ramadan en journée', 'Ramadan by day', 'رمضان نهاراً'),
  surface_vente_m2: L('Surface de vente', 'Sales area', 'مساحة البيع'),
  effectif: L('Effectif', 'Headcount', 'العدد'),
  clim: L('Clim centralisée', 'Central A/C', 'تكييف مركزي'),
  lits: L('Lits', 'Beds', 'الأسرّة'),
  garde_nuit: L('Garde de nuit', 'Night shift', 'حراسة ليلية'),
  heures_garde: L('Heures de garde', 'Night-shift hours', 'ساعات الحراسة'),
  internat: L('Internat', 'Boarding', 'الداخلية'),
  fermeture_estivale: L("Fermeture l'été", 'Summer closure', 'إغلاق الصيف'),
  fermeture_du: L("Fermeture d'été", 'Summer closure dates', 'تواريخ إغلاق الصيف'),
  fermeture_au: L('Fermeture au', 'Closed until', 'الإغلاق إلى'),
  surface_m2: L('Surface', 'Area', 'المساحة'),
  chauffe: L("Chauffe de l'eau", 'Water heating', 'تسخين الماء'),
  four: L('Four', 'Oven', 'الفرن'),
  cuisson_nocturne: L('Cuisson de nuit', 'Night baking', 'الخبز ليلاً'),
  heures_cuisson: L('Heures de cuisson', 'Baking hours', 'ساعات الخبز'),
  temperature_consigne: L('Consigne', 'Set-point', 'درجة الضبط'),
  volume_m3: L('Volume froid', 'Cold volume', 'حجم التبريد'),
  saisonnalite_recolte: L('Pic de récolte', 'Harvest peak', 'ذروة الحصاد'),
};

/** Unité d'une question chiffrée de catégorie (affichée à côté de la saisie). */
export const UNITE_CATEGORIE: Record<string, L3> = {
  chambres: L('chambres', 'rooms', 'غرف'), lits: L('lits', 'beds', 'أسرّة'), effectif: L('personnes', 'people', 'أشخاص'),
  chambres_froides: L('unités', 'units', 'وحدات'),
  occupation_pct: UNITES.pct, heures_piscine: UNITES.h, surface_vente_m2: UNITES.m2, surface_m2: UNITES.m2,
  temperature_consigne: UNITES.c, volume_m3: UNITES.m3,
};

/** C-21 — « 1 chambre », « 40 غرفة » : l'unité d'un nombre compté s'accorde au récapitulatif.
 *  Arabe : 1 et 11+ au singulier, 2 au duel (sans chiffre), 3 à 10 au pluriel (sur les deux derniers chiffres). */
const arabe = (un: string, deux: string, pluriel: string) => (n: number, v: string) => {
  const r = n % 100;
  return n === 2 ? deux : r >= 3 && r <= 10 ? `${v} ${pluriel}` : `${v} ${un}`;
};
const latin = (un: string, plus: string) => (n: number, v: string) => `${v} ${n < 2 ? un : plus}`;
const ACCORDS: Partial<Record<string, (n: number, v: string) => string>> = {
  chambres: latin('chambre', 'chambres'), lits: latin('lit', 'lits'), personnes: latin('personne', 'personnes'), unités: latin('unité', 'unités'),
  rooms: latin('room', 'rooms'), beds: latin('bed', 'beds'), people: latin('person', 'people'), units: latin('unit', 'units'),
  'غرف': arabe('غرفة', 'غرفتان', 'غرف'), 'أسرّة': arabe('سرير', 'سريران', 'أسرّة'),
  'أشخاص': arabe('شخص', 'شخصان', 'أشخاص'), 'وحدات': arabe('وحدة', 'وحدتان', 'وحدات'),
};
/** Un nombre tapé (« 22000 », « 0,85 ») groupé par milliers comme le relevé (« 22 000 », « 501 900 » ;
 *  le séparateur de l'anglais en anglais) ; tout autre texte (« 15/07 ») est rendu tel quel. */
export function nombreLisible(valeur: string, lang: 'fr' | 'en' | 'ar' = 'fr'): string {
  const brut = valeur.replace(/\s/g, '');
  if (!/^\d+([.,]\d+)?$/.test(brut)) return valeur;
  const n = Number(brut.replace(',', '.'));
  return new Intl.NumberFormat(lang === 'en' ? 'en-GB' : 'fr-FR', { maximumFractionDigits: 3 }).format(n);
}

/** « valeur unité » avec l'unité accordée (unité inconnue ou valeur non entière : rendue telle quelle) ;
 *  le nombre est groupé par milliers (« 22 000 DH », jamais « 22000 DH »). */
export function avecUnite(valeur: string, unite: string, lang: 'fr' | 'en' | 'ar' = 'fr'): string {
  const n = Number(valeur.replace(/\s/g, '').replace(',', '.'));
  const lisible = nombreLisible(valeur, lang);
  const accord = ACCORDS[unite];
  return accord && Number.isInteger(n) && n >= 0 ? accord(n, lisible) : `${lisible} ${unite}`;
}

/** Titre d'une fermeture d'été d'école (deux dates, une question). */
export const FERMETURE_ETE = L("Votre fermeture d'été va du … au … ?", 'Your summer closure runs from … to …?', 'إغلاق الصيف لديكم من … إلى …؟');

/** Libellé court d'un écran ou d'une ligne pro dans le récapitulatif (questions de catégorie comprises). */
export function recapPro(id: string): L3 | undefined {
  if (RECAP_PRO[id]) return RECAP_PRO[id];
  if (RECAP_CATEGORIE[id]) return RECAP_CATEGORIE[id];
  const c = lireIdCategorie(id);
  return c ? RECAP_CATEGORIE[c.cle] : undefined;
}
