/**
 * L5 questionnaire (08/12/2026, lane W2-PRO) — textes FR / EN / AR du parcours PRO (commerce,
 * industrie). Données seulement. Les questions gardent le sens décidé par le fondateur
 * (03/10, 26-27/10/2026 : contrat `lead_pro.json`) ; elles sont seulement coupées en écrans.
 * Sous chaque titre, une phrase : à quoi sert la question, ou « où le lire sur votre
 * facture » (AIDES_FACTURE, CQSTW7). Aucun chiffre promis. Rien de Q21.
 */
import { type L3, L, AIDES_FACTURE, CATEGORIE_LABELS, POUR_AFFINER } from './questionnaireChamps';
import type { OptionCarte, TexteEcran } from './questionnaireTextes';
import { lireIdCategorie } from './questionnaireParcoursPro';

const FACTURE = L('Sur votre facture', 'On your bill', 'في فاتورتكم');
const CONSO = L('Votre consommation', 'Your consumption', 'استهلاككم');
const RACCORD = L('Votre raccordement', 'Your grid connection', 'الربط بالشبكة');
const ACTIVITE = L('Votre activité', 'Your activity', 'نشاطكم');
const HORAIRES = L('Vos horaires', 'Your hours', 'أوقات عملكم');
const SITE = L('Votre site', 'Your site', 'موقعكم');
const SOCIETE = L('Votre société', 'Your company', 'شركتكم');
const FACULTATIF = L('Facultatif', 'Optional', 'اختياري');

export const TEXTES_PRO: Record<string, TexteEcran> = {
  releve: {
    surtitre: CONSO,
    titre: L('Combien de kWh consommez-vous, mois par mois ?', 'How many kWh do you use, month by month?', 'كم كيلوواط ساعة تستهلكون، شهراً بشهر؟'),
    pourquoi: L(
      "C'est écrit sur chaque facture. Commencez par le mois le plus récent ; jusqu'à douze mois.",
      'It is written on each bill. Start with the most recent month; up to twelve months.',
      'مكتوب في كل فاتورة. ابدؤوا بآخر شهر؛ حتى اثني عشر شهراً.',
    ),
  },
  facture_pro: {
    surtitre: FACTURE,
    titre: L('Quel est le montant de votre dernière facture ?', 'What is the amount of your latest bill?', 'ما هو مبلغ آخر فاتورة لكم؟'),
    pourquoi: L('Le total à payer, en dirhams, pour un mois.', 'The total due, in dirhams, for one month.', 'المبلغ الإجمالي بالدرهم، عن شهر واحد.'),
  },
  conso_un_mois: {
    surtitre: CONSO,
    titre: L("Vous n'avez qu'un seul mois sous la main ? Combien de kWh ce mois-là ?", 'Only one month at hand? How many kWh that month?', 'ليس لديكم إلا شهر واحد؟ كم كيلوواط ساعة في ذلك الشهر؟'),
    pourquoi: L('Le chiffre est sur votre facture.', 'The figure is on your bill.', 'الرقم مكتوب في فاتورتكم.'),
  },
  tension: {
    surtitre: RACCORD,
    titre: L('Votre site est raccordé en…', 'Your site is connected to…', 'موقعكم مربوط بـ…'),
    pourquoi: AIDES_FACTURE.tension,
  },
  releve_mt: {
    surtitre: L('Moyenne tension', 'Medium voltage', 'الضغط المتوسط'),
    titre: L('Et par registre, mois par mois ?', 'And per register, month by month?', 'وحسب السجل، شهراً بشهر؟'),
    pourquoi: L(
      'Pointe, heures pleines, heures creuses : les trois lignes en kWh de votre facture moyenne tension.',
      'Peak, standard and off-peak hours: the three kWh lines of your medium-voltage bill.',
      'الذروة، الساعات العادية، الساعات الدنيا: الأسطر الثلاثة بالكيلوواط ساعة في فاتورة الضغط المتوسط.',
    ),
  },
  contrat: {
    surtitre: FACTURE,
    titre: L("Quel est votre contrat d'électricité ?", 'What is your electricity contract?', 'ما هو نوع عقد الكهرباء لديكم؟'),
    pourquoi: AIDES_FACTURE.contrat,
  },
  option_bt: {
    surtitre: L('Force motrice (facultatif)', 'Motive power (optional)', 'القوة المحركة (اختياري)'),
    titre: L('Êtes-vous en option normale ou en option bi-horaire ?', 'Are you on the standard option or the two-rate option?', 'هل أنتم على الخيار العادي أم خيار التوقيتين؟'),
    pourquoi: AIDES_FACTURE.option_bt,
  },
  phase: {
    surtitre: RACCORD,
    titre: L('Votre installation est en…', 'Your installation is…', 'تركيبكم الكهربائي…'),
    pourquoi: L("C'est écrit sur votre facture ou sur votre compteur.", 'It is written on your bill or on your meter.', 'مكتوب في فاتورتكم أو على عدادكم.'),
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
  secteur: {
    surtitre: ACTIVITE,
    titre: L('Que fabriquez-vous ou que transformez-vous sur ce site ?', 'What do you make or process on this site?', 'ماذا تصنعون أو تحوّلون في هذا الموقع؟'),
    pourquoi: L('Quelques mots suffisent.', 'A few words are enough.', 'بضع كلمات تكفي.'),
  },
  export_ue: {
    surtitre: ACTIVITE,
    titre: L("Exportez-vous une partie de votre production vers l'Union européenne ?", 'Do you export part of your production to the European Union?', 'هل تصدّرون جزءاً من إنتاجكم إلى الاتحاد الأوروبي؟'),
    pourquoi: L("Nous en tenons compte dans l'étude.", 'We take it into account in the study.', 'نأخذ ذلك بعين الاعتبار في الدراسة.'),
  },
  equipes: {
    surtitre: HORAIRES,
    titre: L('Vous travaillez en…', 'You work in…', 'تشتغلون بـ…'),
    pourquoi: L(
      "Les panneaux produisent le jour : vos horaires décident de ce qu'ils couvrent.",
      'Panels produce during the day: your hours decide what they cover.',
      'الألواح تنتج في النهار: أوقات عملكم تحدد ما تغطيه.',
    ),
  },
  jours: {
    surtitre: HORAIRES,
    titre: L('Quels jours êtes-vous ouverts ou en production ?', 'Which days are you open or in production?', 'في أي أيام أنتم مفتوحون أو في حالة إنتاج؟'),
    pourquoi: L('Touchez chaque jour ouvert.', 'Tap every open day.', 'المسوا كل يوم عمل.'),
  },
  heures: {
    surtitre: HORAIRES,
    titre: L('Votre journée de travail commence et se termine à quelle heure ?', 'What time does your working day start and end?', 'في أي ساعة يبدأ يوم عملكم وينتهي؟'),
    pourquoi: L('En heures, de 0 à 24.', 'In hours, from 0 to 24.', 'بالساعات، من 0 إلى 24.'),
  },
  fermeture: {
    surtitre: HORAIRES,
    titre: L("Fermez-vous certains mois de l'année ?", 'Do you close in certain months of the year?', 'هل تغلقون في بعض أشهر السنة؟'),
    pourquoi: L('Pour des congés ou une saison creuse.', 'For holidays or a low season.', 'للعطل أو لموسم هادئ.'),
  },
  hors_horaires: {
    surtitre: HORAIRES,
    titre: L('Des équipements tournent-ils la nuit ou hors de vos horaires ?', 'Does any equipment run at night or outside your hours?', 'هل توجد أجهزة تشتغل في الليل أو خارج أوقات العمل؟'),
    pourquoi: L(
      'Chambres froides, frigos, fours de nuit, pompes : ils consomment quand les panneaux ne produisent pas.',
      'Cold rooms, fridges, night ovens, pumps: they use power when the panels do not produce.',
      'غرف التبريد، الثلاجات، الأفران الليلية، المضخات: تستهلك عندما لا تنتج الألواح.',
    ),
  },
  surface: {
    surtitre: SITE,
    titre: L('Où pourrait-on poser les panneaux ?', 'Where could the panels go?', 'أين يمكن وضع الألواح؟'),
    pourquoi: L("La pose n'est pas la même sur un toit, une ombrière ou un terrain.", 'Mounting differs on a roof, a canopy or open ground.', 'التركيب يختلف فوق سطح أو مظلة أو أرض.'),
  },
  toiture_pro: {
    surtitre: SITE,
    titre: L('Comment est faite votre toiture ?', 'What is your roof made of?', 'مم يتكوّن سطحكم؟'),
    pourquoi: L('Pour prévoir la bonne fixation des panneaux.', 'So we plan the right mounting for the panels.', 'لنتوقع طريقة التثبيت المناسبة للألواح.'),
  },
  surface_m2: {
    surtitre: SITE,
    titre: L('Quelle surface est disponible pour les panneaux, à peu près ?', 'Roughly how much surface is available for the panels?', 'كم تقريباً من المساحة متاحة للألواح؟'),
    pourquoi: L('En mètres carrés. Une estimation suffit.', 'In square metres. An estimate is enough.', 'بالمتر المربع. التقدير يكفي.'),
  },
  pente: {
    surtitre: SITE,
    titre: L('Quelle est la pente de votre toit, en degrés ?', 'What is the slope of your roof, in degrees?', 'ما هو ميل سطحكم بالدرجات؟'),
    pourquoi: L('Mettez 0 pour un toit plat.', 'Enter 0 for a flat roof.', 'اكتبوا 0 لسطح مسطح.'),
  },
  orientation: {
    surtitre: SITE,
    titre: L('Vers où est tourné votre toit ?', 'Which way does your roof face?', 'إلى أي اتجاه يتجه سطحكم؟'),
    pourquoi: L('Pour calculer la production heure par heure.', 'To calculate production hour by hour.', 'لحساب الإنتاج ساعة بساعة.'),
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
  photos_pro: {
    surtitre: FACULTATIF,
    titre: L('Une photo de vos factures et du compteur ?', 'A photo of your bills and the meter?', 'صورة لفواتيركم وللعداد؟'),
    pourquoi: L(
      'Elles évitent souvent une question au téléphone. Continuez sans si ce n’est pas le moment.',
      'They often save a phone question. Continue without if now is not the time.',
      'غالباً ما توفر سؤالاً بالهاتف. تابعوا بدونها إن لم يكن الوقت مناسباً.',
    ),
  },
  societe: {
    surtitre: SOCIETE,
    titre: L('À quel nom établir le devis ?', 'In whose name should the quote be made out?', 'باسم من نحرر عرض الثمن؟'),
    pourquoi: L('Ces informations figureront sur le devis et la facture.', 'This information will appear on the quote and invoice.', 'ستظهر هذه المعلومات في عرض الثمن والفاتورة.'),
  },
  identifiants: {
    surtitre: SOCIETE,
    titre: L('Les identifiants de votre société', 'Your company identifiers', 'معرّفات شركتكم'),
    pourquoi: AIDES_FACTURE.ice,
  },
  tva: {
    surtitre: SOCIETE,
    titre: L('Votre entreprise récupère-t-elle la TVA sur ses achats ?', 'Does your company recover VAT on its purchases?', 'هل تسترجع شركتكم الضريبة على القيمة المضافة على مشترياتها؟'),
    pourquoi: L('Cela décide si le devis se lit hors taxes ou toutes taxes comprises.', 'It decides whether the quote reads excluding or including tax.', 'هذا يحدد هل يُقرأ عرض الثمن دون احتساب الرسوم أم مع احتسابها.'),
  },
  contact2: {
    surtitre: FACULTATIF,
    titre: L('Une autre personne à inclure dans les échanges ?', 'Anyone else we should include in the discussion?', 'هل هناك شخص آخر نُدرجه في النقاش؟'),
    pourquoi: L('Son nom et sa fonction. Passez si ce n’est pas utile.', 'Their name and role. Skip if not needed.', 'اسمه ووظيفته. تجاوزوا إن لم يكن ذلك مفيداً.'),
  },
  contact2_coord: {
    surtitre: FACULTATIF,
    titre: L('Comment la joindre ?', 'How can we reach them?', 'كيف نتواصل معه؟'),
    pourquoi: L('Pouvons-nous lui envoyer le devis ?', 'May we send them the quote?', 'هل يمكننا إرسال عرض الثمن إليه؟'),
  },
  groupe: {
    surtitre: POUR_AFFINER,
    titre: L('Avez-vous un groupe électrogène sur le site ?', 'Do you have a generator on site?', 'هل لديكم مولد كهربائي في الموقع؟'),
    pourquoi: L('Ces dernières questions affinent l’étude. Passez si vous préférez.', 'These last questions refine the study. Skip if you prefer.', 'هذه الأسئلة الأخيرة تدقق الدراسة. تجاوزوها إن شئتم.'),
  },
  groupe_detail: {
    surtitre: POUR_AFFINER,
    titre: L('Votre groupe électrogène', 'Your generator', 'مولدكم الكهربائي'),
    pourquoi: L('Ce que vous savez suffit ; laissez vide le reste.', 'What you know is enough; leave the rest empty.', 'ما تعرفونه يكفي؛ اتركوا الباقي فارغاً.'),
  },
  pv_existant: {
    surtitre: POUR_AFFINER,
    titre: L('Avez-vous déjà des panneaux solaires installés ? De quelle puissance ?', 'Do you already have solar panels installed? What power?', 'هل لديكم ألواح شمسية مركّبة؟ بأي قدرة؟'),
    pourquoi: L('En kWc, écrite sur le dossier de votre installation.', 'In kWp, written in your installation file.', 'بالكيلوواط ذروة، مكتوبة في ملف تركيبكم.'),
  },
  cos_phi: {
    surtitre: POUR_AFFINER,
    titre: L("Votre facture indique-t-elle un cosinus phi ou une pénalité d'énergie réactive ? Quelle valeur ?", 'Does your bill show a power factor (cos φ) or a reactive-energy penalty? What value?', 'هل تُظهر فاتورتكم معامل القدرة (cos φ) أو غرامة الطاقة غير الفعالة؟ ما قيمته؟'),
    pourquoi: AIDES_FACTURE.cos_phi,
  },
};

/** Sous la saisie du kVA : jamais « facultatif » (fondateur 26/10/2026), la photo de la facture suffit. */
export const KVA_PHOTO = L(
  'Si vous ne la trouvez pas, une photo de votre facture nous suffit.',
  "If you can't find it, a photo of your bill is enough.",
  'إن لم تجدوها، تكفينا صورة لفاتورتكم.',
);

/** Phrase sous le titre d'une question propre à la catégorie (selon son genre). */
export const POURQUOI_CATEGORIE: Record<'number' | 'choix' | 'heures', L3> = {
  number: L('Un ordre de grandeur suffit.', 'A rough figure is enough.', 'رقم تقريبي يكفي.'),
  choix: L('Chaque réponse précise votre consommation, heure par heure.', 'Each answer refines your consumption, hour by hour.', 'كل جواب يدقق استهلاككم ساعة بساعة.'),
  heures: L('Pour placer votre consommation aux bonnes heures.', 'To place your consumption at the right hours.', 'لوضع استهلاككم في الساعات الصحيحة.'),
};

const OUI_NON: OptionCarte[] = [
  { valeur: 'oui', picto: 'coche', l: L('Oui', 'Yes', 'نعم') },
  { valeur: 'non', picto: 'croix', l: L('Non', 'No', 'لا') },
];
const NSP = (valeur: string, sous?: L3): OptionCarte => ({ valeur, picto: 'question', l: L('Je ne sais pas', "I don't know", 'لا أعرف'), ...(sous ? { sous } : {}) });

/** Cartes des listes fermées (valeurs = contrat `lead_pro.json`, épinglées par un test). */
export const OPTIONS_PRO: Record<string, OptionCarte[]> = {
  tension: [
    { valeur: 'bt', picto: 'compteur', l: L('Basse tension (BT)', 'Low voltage (LV)', 'ضغط منخفض (BT)'), sous: L('compteur ordinaire', 'standard meter', 'عداد عادي') },
    { valeur: 'mt', picto: 'eclair', l: L('Moyenne tension (MT)', 'Medium voltage (MV)', 'ضغط متوسط (MT)'), sous: L('poste de transformation', 'transformer substation', 'محطة تحويل') },
    NSP('ne_sait_pas', L("ce n'est pas grave", "that's fine", 'لا بأس')),
  ],
  contrat: [
    { valeur: 'bt_patente', picto: 'contrat', l: L('Patenté (commerce)', 'Business', 'مهني (تجاري)'), sous: L('basse tension', 'low voltage', 'ضغط منخفض') },
    { valeur: 'bt_force_motrice', picto: 'eclair', l: L('Force motrice', 'Motive power', 'القوة المحركة'), sous: L('basse tension, pour les machines', 'low voltage, for machines', 'ضغط منخفض، للآلات') },
    { valeur: 'bt_domestique', picto: 'maison', l: L('Domestique', 'Domestic', 'منزلي'), sous: L('basse tension', 'low voltage', 'ضغط منخفض') },
    { valeur: 'mt_general', picto: 'compteur', l: L('Moyenne tension', 'Medium voltage', 'ضغط متوسط') },
    NSP('ne_sait_pas'),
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

/** Catégories, dans l'ordre du contrat (`lead_pro.json`). */
export const CATEGORIES = Object.keys(CATEGORIE_LABELS);

export const CHERCHER_ACTIVITE = L('Chercher : hôtel, boulangerie, atelier…', 'Search: hotel, bakery, workshop…', 'ابحثوا: فندق، مخبزة، ورشة…');
export const AUCUNE_ACTIVITE = L('Aucune activité ne correspond : choisissez « Autre activité ».', 'No match: choose “Other activity”.', 'لا يوجد نشاط مطابق: اختاروا «نشاط آخر».');
export const AJOUTER_MOIS = L('+ Ajouter un mois', '+ Add a month', '+ إضافة شهر');
export const PASSER = L('Passer', 'Skip', 'تجاوز');
export const NSP_REGISTRES = L('Je ne les ai pas', "I don't have them", 'ليست لدي');
export const GPS_SITE = L('Je suis sur le site : partager ma position', "I'm on site: share my position", 'أنا في الموقع: مشاركة موقعي');
export const UNITES = {
  kwh: L('kWh', 'kWh', 'ك.و.س'),
  kva: L('kVA', 'kVA', 'ك.ف.أ'),
  kwc: L('kWc', 'kWp', 'ك.و.ذ'),
  m2: L('m²', 'm²', 'م²'),
  deg: L('°', '°', '°'),
  h: L('h', 'h', 'س'),
  pct: L('%', '%', '%'),
  m3: L('m³', 'm³', 'م³'),
  c: L('°C', '°C', '°م'),
  cos: L('cos φ', 'cos φ', 'cos φ'),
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
  groupe_kva: L('Sa puissance, en kVA', 'Its power, in kVA', 'قدرته بالكيلوفولت أمبير (kVA)'),
  groupe_litres_mois: L('Litres de gasoil par mois', 'Litres of diesel per month', 'لترات الغازوال في الشهر'),
  groupe_depense_mad_mois: L('Dépense en gasoil par mois (MAD)', 'Diesel spend per month (MAD)', 'مصروف الغازوال في الشهر (درهم)'),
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
    titre: L('Le compteur ou le poste de livraison', 'The meter or delivery substation', 'العداد أو محطة التسليم'),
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

/** Libellé court de chaque écran pro dans le récapitulatif. */
export const RECAP_PRO: Record<string, L3> = {
  releve: L('kWh par mois', 'kWh per month', 'ك.و.س في الشهر'),
  releve_mt: L('Registres MT', 'MV registers', 'سجلات الضغط المتوسط'),
  facture_pro: L('Dernière facture', 'Latest bill', 'آخر فاتورة'),
  conso_un_mois: L('kWh d’un mois', 'kWh for one month', 'ك.و.س لشهر واحد'),
  tension: L('Tension', 'Voltage', 'الضغط'),
  contrat: L('Contrat', 'Contract', 'العقد'),
  option_bt: L('Option tarifaire', 'Tariff option', 'الخيار التعريفي'),
  phase: L('Phases', 'Phases', 'الأطوار'),
  kva: L('Puissance souscrite', 'Subscribed power', 'القدرة المشترك بها'),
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
  photos_pro: L('Photos', 'Photos', 'الصور'),
  societe: L('Société', 'Company', 'الشركة'),
  identifiants: L('ICE, RC, IF', 'ICE, RC, IF', 'ICE، RC، IF'),
  tva: L('TVA récupérable', 'VAT recoverable', 'الضريبة المسترجعة'),
  contact2: L('Autre contact', 'Other contact', 'شخص آخر'),
  contact2_coord: L('Ses coordonnées', 'Their details', 'معلومات التواصل معه'),
  groupe: L('Groupe électrogène', 'Generator', 'المولد'),
  groupe_detail: L('Le groupe', 'The generator', 'المولد'),
  pv_existant: L('Panneaux existants', 'Existing panels', 'الألواح الحالية'),
  cos_phi: L('Cos φ', 'Cos φ', 'cos φ'),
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
  fermeture_du: L('Fermeture du', 'Closed from', 'الإغلاق من'),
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

/** Titre de l'écran « fermeture d'été » d'une école (deux dates sur le même écran). */
export const FERMETURE_ETE = L("Votre fermeture d'été va du … au … ?", 'Your summer closure runs from … to …?', 'إغلاق الصيف لديكم من … إلى …؟');

/** Libellé court d'un écran pro dans le récapitulatif (questions de catégorie comprises). */
export function recapPro(id: string): L3 | undefined {
  if (RECAP_PRO[id]) return RECAP_PRO[id];
  const c = lireIdCategorie(id);
  return c ? RECAP_CATEGORIE[c.cle] : undefined;
}
