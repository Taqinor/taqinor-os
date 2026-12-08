/**
 * L5 questionnaire (08/12/2026) — textes FR / EN / AR du parcours PARTICULIER (une
 * question par écran) et de la coque. Données seulement. Chaque question dit en une
 * phrase à quoi elle sert (conception.md § 3) ; aucun chiffre promis au client.
 * L'arabe suit le registre de la page existante (darija relue par Reda ensuite).
 */
import { type L3, L } from './questionnaireChamps';

export interface TexteEcran { surtitre: L3; titre: L3; pourquoi: L3 }
/** `entete` : petit titre posé AVANT la carte dans le même groupe (contrats « basse / moyenne tension », pro). */
export interface OptionCarte { valeur: string; l: L3; sous?: L3; picto?: string; avance?: boolean; entete?: L3 }

export const COQUE = {
  retour: L('Question précédente', 'Previous question', 'السؤال السابق'),
  enregistree: L('Réponse enregistrée', 'Answer saved', 'تم حفظ الجواب'),
  interne: L('Aperçu interne — les réponses sont désactivées.', 'Internal preview — answers are disabled.', 'معاينة داخلية — الإجابات معطّلة.'),
  bonjour: L('Bonjour', 'Hello', 'مرحباً'),
  maison: L('Parlons de votre maison.', "Let's talk about your home.", 'لنتحدث عن منزلكم.'),
  projet: L('Parlons de votre projet.', "Let's talk about your project.", 'لنتحدث عن مشروعكم.'),
  accueilPourquoi: L(
    "Vos réponses nous servent à calculer le nombre de panneaux qu'il vous faut, ni un de plus, ni un de moins.",
    'Your answers let us work out how many panels you need — not one more, not one less.',
    'أجوبتكم تساعدنا على حساب عدد الألواح الذي تحتاجونه، لا أكثر ولا أقل.',
  ),
  // Six écrans courts (08/12/2026) : annoncé honnêtement, sans promettre moins d'une minute.
  dureeRes: L('Environ 1 à 2 minutes', 'About 1 to 2 minutes', 'من دقيقة إلى دقيقتين تقريباً'),
  dureeAgri: L('Environ 4 minutes', 'About 4 minutes', 'حوالي 4 دقائق'),
  // C-1 (tour 1, lane PRO) : l'accueil pro annonce une durée, pas un nombre d'étapes qui bouge avec l'activité.
  // Raccourci du 08/12 soir : ~22 réponses (dont 3 lues sur la facture), kWh devenus facultatifs, 3 écrans de moins.
  dureePro: L('Environ 3 minutes', 'About 3 minutes', 'حوالي 3 دقائق'),
  facture: L("Gardez votre dernière facture d'électricité à portée de main", 'Keep your latest electricity bill at hand', 'احتفظوا بآخر فاتورة كهرباء في متناولكم'),
  pompe: L('Gardez à portée de main ce que vous savez de votre pompe et de votre forage', 'Keep what you know about your pump and borehole at hand', 'احتفظوا في متناولكم بما تعرفونه عن مضختكم وبئركم'),
  reprise: L('Tout est enregistré : vous pouvez fermer et revenir', 'Everything is saved: you can close and come back', 'كل شيء محفوظ: يمكنكم الإغلاق والعودة'),
  langue: L('Langue', 'Language', 'اللغة'),
  aucun: L('Aucun de ceux-là', 'None of these', 'لا شيء من هذه'),
  nsp: L('Je ne sais pas', "I don't know", 'لا أعرف'),
  continuerQuandMeme: L('Continuer quand même', 'Continue anyway', 'المتابعة على أي حال'),
  kwhLien: L('Je vois les kWh sur ma facture', 'I can see the kWh on my bill', 'أرى الكيلوواط ساعة في فاتورتي'),
  photoFacture: L('Je préfère envoyer une photo de ma facture', "I'd rather send a photo of my bill", 'أفضّل إرسال صورة لفاتورتي'),
  couvre: L('Cette facture couvre', 'This bill covers', 'هذه الفاتورة تغطي'),
  unMois: L('1 mois', '1 month', 'شهر واحد'),
  deuxMois: L('2 mois', '2 months', 'شهران'),
  ville: L('Écrire ma ville et mon adresse', 'Type my city and address', 'كتابة مدينتي وعنواني'),
  recapVide: L('Pas encore répondu', 'Not answered yet', 'لم تتم الإجابة بعد'),
  recapModifier: L('Modifier', 'Edit', 'تعديل'),
  recapAucun: L('Aucun', 'None', 'لا شيء'),
  revenirRecap: L('Revenir au récapitulatif', 'Back to the summary', 'العودة إلى الملخص'),
  passerQuestion: L('Passer cette question', 'Skip this question', 'تخطي هذا السؤال'),
  allerAuContenu: L('Aller au contenu', 'Skip to content', 'الانتقال إلى المحتوى'),
  emailIncomplet: L('Cette adresse e-mail semble incomplète', 'This email address looks incomplete', 'يبدو أن عنوان البريد الإلكتروني هذا غير مكتمل'),
  photoChoisie: L('Photo ajoutée', 'Photo added', 'تمت إضافة الصورة'),
  // T1B-12 — accord du nombre de photos au récapitulatif (« {n} » remplacé par la page).
  photosDeux: L('2 photos ajoutées', '2 photos added', 'تمت إضافة صورتين'),
  photosN: L('{n} photos ajoutées', '{n} photos added', 'تمت إضافة {n} صور'),
  recapFacultatif: L('Facultatif', 'Optional', 'اختياري'),
};

export const MONTANT_FACTURE = L('Montant de la facture en dirhams', 'Bill amount in dirhams', 'مبلغ الفاتورة بالدرهم');
export const UNITE_DH = L('DH', 'MAD', 'درهم');
export const UNITE_KWH = L('kWh', 'kWh', 'ك.و.س');

/** Écrans du particulier (six questions, décisions de Reda du 08/12/2026). Un écran qui pose deux
 *  questions courtes (facture, presence, compteur) porte un titre d'écran ici et le libellé de
 *  chacune de ses questions dans `SOUS_QUESTIONS`. */
export const TEXTES: Record<string, TexteEcran> = {
  facture: {
    surtitre: L('Votre électricité', 'Your electricity', 'كهرباؤكم'),
    titre: L("Combien payez-vous d'électricité ?", 'How much do you pay for electricity?', 'كم تدفعون مقابل الكهرباء؟'),
    pourquoi: L("Le total à payer de votre dernière facture. C'est le chiffre qui compte le plus pour le calcul.", 'The total due on your latest bill. It is the figure that matters most.', 'المبلغ الإجمالي لآخر فاتورة. إنه الرقم الأهم في الحساب.'),
  },
  presence: {
    surtitre: L('Vos habitudes', 'Your habits', 'عاداتكم'),
    titre: L('Quand consommez-vous ?', 'When do you use electricity?', 'متى تستهلكون الكهرباء؟'),
    pourquoi: L('Les panneaux produisent le jour : plus vous consommez en journée, plus ils vous servent.', 'Panels produce during the day: the more you use by day, the more they help.', 'الألواح تنتج في النهار: كلما استهلكتم نهاراً، زادت فائدتها.'),
  },
  compteur: {
    surtitre: L('Votre électricité', 'Your electricity', 'كهرباؤكم'),
    titre: L('Votre installation', 'Your installation', 'تركيبكم'),
    pourquoi: L('Le compteur décide du type d’onduleur ; la batterie, de l’électricité le soir.', 'The meter decides the type of inverter; the battery, your power in the evening.', 'العداد يحدد نوع العاكس؛ والبطارية، الكهرباء في المساء.'),
  },
  toit: {
    surtitre: L('Votre toit', 'Your roof', 'سطحكم'),
    titre: L('Quel est votre toit ?', 'What is your roof like?', 'كيف هو سطحكم؟'),
    pourquoi: L('Pour prévoir la bonne fixation des panneaux.', 'So we plan the right mounting for the panels.', 'لنتوقع طريقة التثبيت المناسبة للألواح.'),
  },
  position: {
    surtitre: L('Votre adresse', 'Your address', 'عنوانكم'),
    titre: L('Où poser les panneaux ?', 'Where would the panels go?', 'أين نضع الألواح؟'),
    pourquoi: L("Le soleil n'est pas le même partout : votre position change la production.", 'Sunshine varies by place: your location changes the production.', 'الشمس تختلف من مكان لآخر: موقعكم يغيّر الإنتاج.'),
  },
  photos: {
    surtitre: L('Facultatif', 'Optional', 'اختياري'),
    titre: L('Une photo du compteur et du tableau ?', 'A photo of the meter and the panel?', 'صورة للعداد واللوحة الكهربائية؟'),
    pourquoi: L('Elles évitent souvent une question au téléphone. Continuez sans si ce n’est pas le moment.', 'They often save a phone question. Continue without if now is not the time.', 'غالباً ما توفر سؤالاً بالهاتف. تابعوا بدونها إن لم يكن الوقت مناسباً.'),
  },
  recap: {
    surtitre: L('Presque fini', 'Almost done', 'اقتربنا من النهاية'),
    titre: L('Tout est juste ?', 'Is everything right?', 'هل كل شيء صحيح؟'),
    pourquoi: L('Touchez une ligne pour la corriger.', 'Tap a line to correct it.', 'المسوا سطراً لتصحيحه.'),
  },
};

/** Question d'un écran qui en pose deux (`data-recap-ligne` = la clé) : libellé visible au-dessus
 *  de ses cartes, phrase d'aide facultative. */
export const SOUS_QUESTIONS: Record<string, { titre: L3; aide?: L3 }> = {
  ete: { titre: L('Et en été, votre facture est…', 'And in summer, your bill is…', 'وفي الصيف، فاتورتكم…') },
  presence: {
    titre: L("En semaine, y a-t-il quelqu'un à la maison en journée ?", 'On weekdays, is someone at home during the day?', 'في أيام الأسبوع، هل يوجد أحد في المنزل خلال النهار؟'),
  },
  equipements: {
    titre: L('Avez-vous ces appareils ?', 'Do you have these appliances?', 'هل لديكم هذه الأجهزة؟'),
    aide: L('Cela nous dit à quelles heures vous consommez.', 'It tells us at what times you use electricity.', 'هذا يخبرنا في أي ساعات تستهلكون الكهرباء.'),
  },
  // Seule précision gardée (décision de Reda du 08/12/2026) : une voiture prévue n'est pas encore dans la facture.
  voiture: { titre: L('Cette voiture électrique…', 'This electric car…', 'هذه السيارة الكهربائية…') },
  compteur: {
    titre: L('Votre compteur est…', 'Your meter is…', 'عدادكم…'),
    aide: L('C’est écrit sur la facture ou sur le compteur.', 'It is written on the bill or on the meter.', 'مكتوب في الفاتورة أو على العداد.'),
  },
  batterie: {
    titre: L("Voulez-vous de l'électricité pendant les coupures et le soir ?", 'Do you want electricity during outages and in the evening?', 'هل تريدون الكهرباء أثناء الانقطاعات وفي المساء؟'),
  },
};

/** Libellé court de chaque ligne du récapitulatif : un écran, ou une question d'un écran qui en pose
 *  deux (même clé que `data-recap-ligne`) ; jamais deux fois le même mot. */
export const RECAP: Record<string, L3> = {
  facture: L('Facture', 'Bill', 'الفاتورة'),
  ete: L('En été', 'In summer', 'في الصيف'),
  presence: L('En journée', 'During the day', 'خلال النهار'),
  equipements: L('Équipements', 'Appliances', 'التجهيزات'),
  compteur: L('Compteur', 'Meter', 'العداد'),
  toit: L('Toit', 'Roof', 'السطح'),
  position: L('Position', 'Location', 'الموقع'),
  batterie: L('Batterie', 'Battery', 'البطارية'),
  photos: L('Photos', 'Photos', 'الصور'),
};

export const OPTIONS: Record<string, OptionCarte[]> = {
  presence: [
    { valeur: 'present', picto: 'soleil', l: L('Oui, presque toujours', 'Yes, almost always', 'نعم، تقريباً دائماً'), sous: L("quelqu'un est là toute la journée", 'someone is there all day', 'يوجد أحد طوال اليوم') },
    { valeur: 'partiel', picto: 'demi', l: L('Une partie de la journée', 'Part of the day', 'جزء من اليوم'), sous: L("le matin ou l'après-midi", 'morning or afternoon', 'الصباح أو بعد الظهر') },
    { valeur: 'absent', picto: 'lune', l: L('Non, personne avant le soir', 'No, nobody before evening', 'لا، لا أحد قبل المساء'), sous: L('tout le monde est dehors', 'everyone is out', 'الجميع في الخارج') },
  ],
  equipements: [
    { valeur: 'equip_clim', picto: 'clim', l: L('Climatisation', 'Air conditioning', 'تكييف الهواء') },
    { valeur: 'equip_chauffe_eau_electrique', picto: 'chauffe', l: L('Chauffe-eau électrique', 'Electric water heater', 'سخان ماء كهربائي') },
    { valeur: 'equip_piscine', picto: 'piscine', l: L('Piscine', 'Swimming pool', 'مسبح') },
    { valeur: 'equip_voiture_electrique', picto: 'voiture', l: L('Voiture électrique', 'Electric car', 'سيارة كهربائية'), sous: L('déjà là ou prévue', 'current or planned', 'حالية أو مرتقبة') },
  ],
  // Sous les cases, quand la voiture est cochée : jamais d'avance seule (le client coche peut-être encore).
  ve_statut: [
    { valeur: 'possede', picto: 'voiture', l: L("Je l'ai déjà", 'I already have it', 'لدي بالفعل'), avance: false },
    { valeur: 'prevu', picto: 'horloge', l: L('Je vais l’acheter', "I'm going to buy one", 'سأشتريها'), avance: false },
  ],
  // Contrôle segmenté sous le montant (écran « facture ») ; le montant d'été n'apparaît que si différente.
  ete: [
    { valeur: 'pareil', l: L('Pareille', 'About the same', 'مماثلة') },
    { valeur: 'plus', l: L('Plus élevée', 'Higher', 'أعلى') },
    { valeur: 'moins', l: L('Plus basse', 'Lower', 'أقل') },
  ],
  // Valeurs = choix de crm.Lead (Raccordement, TypeToiture) : le serveur ignore tout autre mot (R0-1).
  compteur: [
    { valeur: 'monophase', picto: 'prise', l: L('Monophasé', 'Single-phase', 'أحادي الطور'), sous: L('le plus courant à la maison', 'the most common at home', 'الأكثر شيوعاً في المنازل') },
    { valeur: 'triphase', picto: 'eclair', l: L('Triphasé', 'Three-phase', 'ثلاثي الأطوار'), sous: L('souvent les grandes villas', 'often large villas', 'غالباً في الفيلات الكبيرة') },
    { valeur: 'inconnu', picto: 'question', l: L('Je ne sais pas', "I don't know", 'لا أعرف'), sous: L('pas de souci, on vérifiera', "no problem, we'll check", 'لا مشكلة، سنتحقق') },
  ],
  toit: [
    { valeur: 'terrasse_beton', picto: 'plat', l: L('Terrasse en béton', 'Concrete flat roof', 'سطح إسمنتي مسطح'), sous: L('le plus courant au Maroc', 'the most common in Morocco', 'الأكثر شيوعاً في المغرب') },
    { valeur: 'tuiles', picto: 'maison', l: L('Tuiles', 'Tiles', 'قرميد'), sous: L('toit en pente', 'pitched roof', 'سطح مائل') },
    { valeur: 'tole_metal', picto: 'hangar', l: L('Tôle / bac acier', 'Sheet metal / steel deck', 'صفائح معدنية / بكاك فولاذي'), sous: L('hangar, atelier', 'shed, workshop', 'مستودع، ورشة') },
    { valeur: 'autre', picto: 'autre', l: L('Autre', 'Other', 'أخرى') },
  ],
  batterie: [
    { valeur: 'avec', picto: 'batterie', l: L('Oui, avec batterie', 'Yes, with a battery', 'نعم، مع بطارية') },
    { valeur: 'sans', picto: 'soleil', l: L('Non, sans batterie', 'No, without a battery', 'لا، بدون بطارية'), sous: L('le jour me suffit', 'daytime is enough for me', 'النهار يكفيني') },
    { valeur: 'les_deux', picto: 'question', l: L('Conseillez-moi', 'Advise me', 'انصحوني'), sous: L('vous recevrez les deux options', 'you will get both options', 'ستتوصلون بالخيارين') },
  ],
};

/** Libellés des photos (pro, agricole et particulier) — sortis de la page. */
export const PHOTO_TEXTES: Record<string, L3> = {
  photo_facture: L('Prenez une photo bien lisible de votre facture d’électricité.', 'Take a clear photo of your latest electricity bill.', 'التقطوا صورة واضحة لآخر فاتورة كهرباء.'),
  photo_compteur: L('Prenez une photo de votre compteur électrique.', 'Take a photo of your electricity meter.', 'التقطوا صورة لعداد الكهرباء.'),
  photo_tableau: L('Prenez une photo de votre tableau électrique, ouvert.', 'Take a photo of your electrical panel, open.', 'التقطوا صورة للوحة الكهربائية مفتوحة.'),
  photo_pompe: L('Prenez une photo de la plaque de votre pompe (puissance et modèle).', 'Take a photo of your pump nameplate (the plate with the power and model).', 'التقطوا صورة للوحة المعلومات على مضختكم (القدرة والطراز).'),
  photo_forage: L('Prenez une photo de votre forage (tête de puits).', 'Take a photo of your borehole (wellhead).', 'التقطوا صورة لبئركم (رأس البئر).'),
  photo_factures: L('Envoyez une photo bien lisible de vos factures d’électricité (jusqu’à douze mois nous aident à être précis ; une seule suffit).', 'Send a clear photo of your electricity bills (up to twelve months help us be precise; one is enough).', 'أرسلوا صورة واضحة لفواتير الكهرباء (حتى اثني عشر شهراً تساعدنا على الدقة؛ وواحدة تكفي).'),
  photo_poste: L('Prenez une photo du compteur ou du poste de livraison.', 'Take a photo of the meter or delivery substation.', 'التقطوا صورة للعداد أو لمحطة التسليم.'),
};
/** Titres courts des cartes photo du particulier. */
export const PHOTO_CARTES: Record<string, L3> = {
  photo_compteur: L('Photo du compteur', 'Photo of the meter', 'صورة العداد'),
  photo_tableau: L('Photo du tableau électrique', 'Photo of the electrical panel', 'صورة اللوحة الكهربائية'),
};

/** R0-4 — écran affiché à la place du questionnaire quand la page ne peut pas se charger. */
export interface EcranErreurLien {
  titre: string;
  detail: string;
  /** « Réessayer » : seulement pour une panne passagère — jamais sur un lien mort. */
  reessayer: boolean;
  /** Message WhatsApp prérempli. */
  whatsapp: string;
  /** Lien mort : la même phrase en anglais et en arabe (le serveur ignore la langue du client). */
  autres?: { en: string; ar: string };
}

export function ecranErreurLien(statut: number, delai: boolean, detail: string | null): EcranErreurLien {
  if (statut === 404) {
    // Le serveur répond le même 404 opaque pour un lien inconnu et un lien expiré (voulu).
    return {
      titre: 'Ce lien n’est plus valide',
      detail: 'Ce lien est inconnu ou a expiré. Demandez-en un nouveau à votre conseiller.',
      reessayer: false,
      whatsapp: 'Bonjour, mon lien de questionnaire ne fonctionne plus. Pouvez-vous m’en envoyer un nouveau ?',
      autres: {
        en: 'This link is no longer valid. Please ask your advisor for a new one.',
        ar: 'هذا الرابط لم يعد صالحاً. اطلبوا رابطاً جديداً من مستشاركم.',
      },
    };
  }
  const whatsapp = 'Bonjour, je n’arrive pas à ouvrir mon questionnaire.';
  if (statut === 429) return { titre: 'Trop de tentatives', detail: detail ?? 'Réessayez dans un instant.', reessayer: true, whatsapp };
  if (delai) return { titre: 'Connexion lente', detail: detail ?? 'La connexion est lente — réessayez.', reessayer: true, whatsapp };
  return { titre: 'Questionnaire indisponible', detail: detail ?? 'Ce questionnaire n’est pas accessible pour le moment.', reessayer: true, whatsapp };
}
