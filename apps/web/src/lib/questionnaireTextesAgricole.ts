/**
 * L5 questionnaire (08/12/2026, lane W2-AGRI) — textes FR / EN / AR du parcours AGRICOLE
 * (pompage) : une question par écran. Données seulement. Le SENS de chaque question est
 * celui des décisions D-AGR du 02/10/2026 et du contrat `lead_pompage.json` (libellés
 * d'avant : les questions orales du bloc pompage, CHAMPS_POMPAGE_CQST) ; seuls la tournure et le découpage changent.
 * Les valeurs des cartes sont les choix fermés du contrat (listes de lib/questionnaire.ts),
 * leurs libellés ceux de questionnaireChamps.ts. Aucun chiffre promis au client ; aucun
 * m³/jour calculé n'est jamais montré. L'arabe suit le registre de la page (relu par Reda).
 */
import { type L3, L, ALIM_LABELS, CHAMPS_POMPAGE_CQST, IRRIGATION_LABELS, SOURCE_EAU_LABELS } from './questionnaireChamps';
import { IRRIGATION_METHODE_VALUES, MOIS_IRRIGATION_VALUES, POMPE_ALIM_VALUES, SOURCE_EAU_VALUES } from './questionnaire';
import { COQUE, type OptionCarte, type TexteEcran } from './questionnaireTextes';

const T = (surtitre: L3, titre: L3, pourquoi: L3): TexteEcran => ({ surtitre, titre, pourquoi });
const S = {
  culture: L('Vos cultures', 'Your crops', 'مزروعاتكم'),
  irrigation: L('Votre irrigation', 'Your irrigation', 'سقيكم'),
  aujourdhui: L("Votre pompe aujourd'hui", 'Your pump today', 'مضختكم اليوم'),
  cout: L('Ce que ça vous coûte', 'What it costs you', 'كم يكلفكم ذلك'),
  projet: L('Votre projet', 'Your project', 'مشروعكم'),
  eau: L('Votre eau', 'Your water', 'ماؤكم'),
  forage: L('Votre forage', 'Your borehole', 'بئركم'),
};
const NSP_SIMPLE = L("Si vous ne savez pas, touchez « Je ne sais pas » : on le mesurera.", "If you don't know, tap “I don't know”: we will measure it.", 'إن لم تعرفوا، المسوا «لا أعرف»: سنقيسه نحن.');

// RA-4 / T1B-12 — l'équivalence que l'agriculteur a en tête (il pense en litres) sur les deux écrans de débit.
const EQUIV_M3 = L('1 m³ = 1 000 litres.', '1 m³ = 1,000 litres.', '1 م³ = 1000 لتر.');
const avec = (t: L3, e: L3): L3 => L(`${t.fr} ${e.fr}`, `${t.en} ${e.en}`, `${t.ar} ${e.ar}`);

/** Titre, surtitre et « à quoi ça sert » de chaque écran du parcours agricole. */
export const TEXTES_AGRICOLES: Record<string, TexteEcran> = {
  agri_culture: T(S.culture,
    L("Qu'est-ce que vous cultivez, et sur combien d'hectares ?", 'What do you grow, and on how many hectares?', 'ماذا تزرعون، وعلى كم هكتاراً؟'),
    L("Chaque culture boit différemment : c'est le point de départ du calcul de l'eau.", 'Each crop drinks differently: it is where the water calculation starts.', 'كل زراعة تشرب بشكل مختلف: من هنا يبدأ حساب الماء.')),
  agri_methode: T(S.irrigation,
    L('Comment irriguez-vous ?', 'How do you irrigate?', 'كيف تسقون؟'),
    L("Le goutte-à-goutte, l'aspersion et la raie ne demandent pas la même pompe.", 'Drip, sprinkler and furrow do not need the same pump.', 'التنقيط والرش والسقي بالأخاديد لا تحتاج نفس المضخة.')),
  agri_mois: T(S.irrigation,
    L('Quels mois irriguez-vous ?', 'Which months do you irrigate?', 'في أي أشهر تسقون؟'),
    L("Touchez chaque mois. Le soleil n'est pas le même en janvier et en juillet.", 'Tap each month. The sun is not the same in January and in July.', 'المسوا كل شهر. الشمس ليست هي نفسها في يناير وفي يوليوز.')),
  agri_jours: T(S.irrigation,
    L('En saison, combien de jours par semaine irriguez-vous ?', 'In season, how many days a week do you irrigate?', 'خلال الموسم، كم يوماً في الأسبوع تسقون؟'),
    L("Pour savoir combien d'eau sortir chaque jour d'irrigation.", 'So we know how much water to pump on each irrigation day.', 'لنعرف كمية الماء التي يجب ضخها في كل يوم سقي.')),
  agri_alim: T(S.aujourdhui,
    L('Votre pompe actuelle marche à quoi ?', 'What does your current pump run on?', 'بماذا تشتغل مضختكم الحالية؟'),
    L("Pour savoir ce que le pompage vous coûte aujourd'hui.", 'So we know what pumping costs you today.', 'لنعرف كم يكلفكم الضخ اليوم.')),
  agri_heures: T(S.aujourdhui,
    L("Combien d'heures par jour votre pompe tourne-t-elle ?", 'How many hours a day does your pump run?', 'كم ساعة في اليوم تشتغل مضختكم؟'),
    L("En saison, un jour d'irrigation ordinaire. À peu près, ça suffit.", 'In season, on an ordinary irrigation day. Roughly is enough.', 'خلال الموسم، في يوم سقي عادي. التقريب يكفي.')),
  agri_carburant: T(S.cout,
    L('Combien vous coûte le carburant ?', 'How much does fuel cost you?', 'كم يكلفكم الوقود؟'),
    L('Laissez vide ce que vous ne savez pas.', "Leave empty what you don't know.", 'اتركوا فارغاً ما لا تعرفونه.')),
  agri_electricite: T(S.cout,
    L("Combien payez-vous d'électricité pour la pompe, par mois ?", 'How much do you pay for the pump’s electricity, per month?', 'كم تدفعون من الكهرباء للمضخة في الشهر؟'),
    L("Pour savoir ce que la pompe vous coûte aujourd'hui.", 'So we know what the pump costs you today.', 'لنعرف كم تكلفكم المضخة اليوم.')),
  agri_mode: T(S.projet,
    L('On installe une pompe neuve, ou on garde votre pompe ?', 'Do we fit a new pump, or keep yours?', 'هل نركب مضخة جديدة أم نحتفظ بمضختكم؟'),
    L('Une pompe gardée doit pouvoir marcher au solaire : on le vérifiera avec vous.', 'A kept pump must be able to run on solar: we will check it with you.', 'المضخة التي نحتفظ بها يجب أن تشتغل بالطاقة الشمسية: سنتحقق من ذلك معكم.')),
  agri_plaque: T(L('Votre pompe', 'Your pump', 'مضختكم'),
    L('Quelle puissance est écrite sur la plaque de la pompe ?', 'What power is written on the pump plate?', 'ما القدرة المكتوبة على لوحة المضخة؟'),
    // Sans carte photo sur l'écran (section `photo_pompe` non servie, RA-1), la phrase ne promet pas de photo.
    L('Recopiez la puissance écrite sur la plaque, en kW ou en CV.', 'Copy the power written on the plate, in kW or in hp.', 'انقلوا القدرة المكتوبة على اللوحة، بالكيلوواط أو بالحصان.')),
  agri_plaque_tension: T(L('Votre pompe', 'Your pump', 'مضختكم'),
    L('Quelle tension et quelles phases sont écrites sur la plaque ?', 'What voltage and phases are written on the plate?', 'ما الجهد وما الأطوار المكتوبة على اللوحة؟'),
    L('Elles servent à choisir le variateur qui fera marcher votre pompe au solaire.', 'They are used to choose the drive that will run your pump on solar.', 'تُستعمل لاختيار المحوّل الذي سيشغّل مضختكم بالطاقة الشمسية.')),
  agri_source: T(S.eau,
    L("D'où vient l'eau ?", 'Where does the water come from?', 'من أين يأتي الماء؟'),
    L("Un forage, un puits ou une rivière ne se pompent pas de la même façon.", 'A borehole, a well or a river are not pumped the same way.', 'الثقب والبئر والواد لا يُضخ منها بنفس الطريقة.')),
  agri_compteur_eau: T(S.eau,
    L("Avez-vous un compteur d'eau sur le forage ?", 'Do you have a water meter on the borehole?', 'هل لديكم عداد ماء على البئر؟'),
    L("S'il y en a un, il dit exactement combien d'eau vous tirez.", 'If there is one, it shows exactly how much water you draw.', 'إن وُجد، فهو يبيّن بالضبط كمية الماء التي تسحبونها.')),
  agri_besoin: T(S.eau,
    L("De combien d'eau avez-vous besoin par jour, au plus fort de la saison ?", 'How much water do you need per day, at the peak of the season?', 'كم من الماء تحتاجون في اليوم، في ذروة الموسم؟'),
    L('En mètres cubes : 1 m³ = 1 000 litres. Une estimation suffit.', 'In cubic metres: 1 m³ = 1,000 litres. An estimate is enough.', 'بالمتر المكعب: 1 م³ = 1000 لتر. التقدير يكفي.')),
  // T1B-3 — demandé pour toute source (le devis lit le niveau de l'eau) : ni « forage » ni « pompe » dans la phrase.
  agri_niveau: T(S.eau,
    L("À quelle profondeur est l'eau quand on ne pompe pas ?", 'How deep is the water when nothing is being pumped?', 'على أي عمق يوجد الماء عندما لا يتم الضخ؟'),
    L("Plus l'eau est profonde, plus il faut de puissance pour la monter.", 'The deeper the water, the more power it takes to lift it.', 'كلما كان الماء أعمق، احتجنا إلى قدرة أكبر لرفعه.')),
  agri_profondeur: T(S.forage,
    L('Quelle est la profondeur totale du forage ?', 'What is the total depth of the borehole?', 'ما هو العمق الكلي للبئر؟'),
    L("Du sol jusqu'au fond du forage.", 'From the ground to the bottom of the borehole.', 'من سطح الأرض إلى قاع البئر.')),
  agri_debit_forage: T(S.forage,
    L("Combien d'eau votre forage peut-il donner par heure ?", 'How much water can your borehole give per hour?', 'كم من الماء يمكن أن يعطي بئركم في الساعة؟'),
    avec(L("D'après un essai de pompage ou votre foreur : on ne pompe jamais plus que le forage ne donne.", 'From a pumping test or your driller: we never pump more than the borehole gives.', 'حسب تجربة ضخ أو حسب الحفار: لا نضخ أبداً أكثر مما يعطيه البئر.'), EQUIV_M3)),
  agri_debit_pompe: T(L('Votre pompe', 'Your pump', 'مضختكم'),
    L("Combien d'eau votre pompe actuelle sort-elle par heure ?", 'How much water does your current pump deliver per hour?', 'كم من الماء تعطي مضختكم الحالية في الساعة؟'),
    avec(L('En mètres cubes par heure.', 'In cubic metres per hour.', 'بالمتر المكعب في الساعة.'), avec(EQUIV_M3, NSP_SIMPLE))),
  // T1B-11 — texte de base SANS « la pompe » (aucune pompe, ou une pompe neuve) ; « la pompe » seulement quand le client
  // garde la sienne (variante `existante`, voir VARIANTES_ENTETE).
  agri_hmt: T(S.forage,
    L("De quelle profondeur l'eau doit-elle monter, plus la hauteur jusqu'au bassin ?", 'From what depth must the water be lifted, plus the height up to the reservoir?', 'من أي عمق يجب أن يصعد الماء، زائد الارتفاع إلى الحوض؟'),
    L("Profondeur de l'eau + hauteur jusqu'au bassin. Les techniciens disent « HMT ».", 'Depth of the water + height up to the reservoir. Technicians call it “HMT”.', 'عمق الماء + الارتفاع إلى الحوض. التقنيون يسمونه «HMT».')),
  agri_position: T(L('Votre terrain', 'Your land', 'أرضكم'),
    L('Où se trouve votre terrain ?', 'Where is your land?', 'أين توجد أرضكم؟'),
    L("Le soleil n'est pas le même partout : la position de votre terrain (ou de votre forage) change la production.", 'Sunshine varies by place: the position of your land (or borehole) changes the production.', 'الشمس تختلف من مكان لآخر: موقع أرضكم (أو بئركم) يغيّر الإنتاج.')),
  agri_photos: T(L('Facultatif', 'Optional', 'اختياري'),
    L('Quelques photos de votre installation ?', 'A few photos of your installation?', 'بعض الصور لتجهيزاتكم؟'),
    L("Elles évitent souvent un appel ou un déplacement. Continuez sans si ce n'est pas le moment.", 'They often save a call or a visit. Continue without if now is not the time.', 'غالباً ما توفر مكالمة أو تنقلاً. تابعوا بدونها إن لم يكن الوقت مناسباً.')),
};

/**
 * Texte qui change selon la réponse à UNE colonne à cartes (T1B-3, T1B-6) : attribut `data-var` rejoué par le
 * script de ParcoursAgricole.astro à chaque choix de carte. JSON `{ c: colonne lue, v: { valeur: { sélecteur:
 * [fr, en, ar] } } }` ; « * » = le texte de base (aucune carte, autre valeur) ; sélecteur '' = l'élément lui-même.
 */
type TextesParSelecteur = Record<string, L3>;
export function variante(colonne: string, base: TextesParSelecteur, cas: Record<string, TextesParSelecteur>): string {
  const conv = (c: TextesParSelecteur) => Object.fromEntries(Object.entries(c).map(([sel, t]) => [sel, [t.fr, t.en, t.ar]]));
  return JSON.stringify({ c: colonne, v: { '*': conv(base), ...Object.fromEntries(Object.entries(cas).map(([valeur, c]) => [valeur, conv(c)])) } });
}

/** Écrans dont l'en-tête change selon une réponse : « forage » / « puits » (T1B-3), butane / gasoil (T1B-6). */
const VARIANTES_ENTETE: Record<string, { colonne: string; cas: Record<string, Partial<TexteEcran>> }> = {
  agri_compteur_eau: { colonne: 'source_eau', cas: { puits: {
    titre: L("Avez-vous un compteur d'eau sur le puits ?", 'Do you have a water meter on the well?', TEXTES_AGRICOLES.agri_compteur_eau.titre.ar),
  } } },
  agri_profondeur: { colonne: 'source_eau', cas: { puits: {
    surtitre: L('Votre puits', 'Your well', S.forage.ar),
    titre: L('Quelle est la profondeur totale du puits ?', 'What is the total depth of the well?', TEXTES_AGRICOLES.agri_profondeur.titre.ar),
    pourquoi: L("Du sol jusqu'au fond du puits.", 'From the ground to the bottom of the well.', TEXTES_AGRICOLES.agri_profondeur.pourquoi.ar),
  } } },
  agri_debit_forage: { colonne: 'source_eau', cas: { puits: {
    surtitre: L('Votre puits', 'Your well', S.forage.ar),
    titre: L("Combien d'eau votre puits peut-il donner par heure ?", 'How much water can your well give per hour?', TEXTES_AGRICOLES.agri_debit_forage.titre.ar),
    pourquoi: L(`D'après un essai de pompage ou celui qui l'a creusé : on ne pompe jamais plus que le puits ne donne. ${EQUIV_M3.fr}`, `From a pumping test or whoever dug it: we never pump more than the well gives. ${EQUIV_M3.en}`, TEXTES_AGRICOLES.agri_debit_forage.pourquoi.ar),
  } } },
  agri_hmt: { colonne: 'mode_pompe', cas: { existante: {
    titre: L("Sur quelle hauteur totale la pompe monte-t-elle l'eau ?", 'How high in total does the pump lift the water?', 'على أي ارتفاع كلي ترفع المضخة الماء؟'),
  } } },
  agri_carburant: { colonne: 'pompe_alim_actuelle', cas: {
    butane: {
      titre: L('Combien de bouteilles de butane utilisez-vous ?', 'How many butane cylinders do you use?', 'كم قنينة بوتان تستعملون؟'),
      pourquoi: L('En saison, en bouteilles de 12 kg. Laissez vide ce que vous ne savez pas.', "In season, in 12 kg cylinders. Leave empty what you don't know.", 'خلال الموسم، بقنينات 12 كلغ. اتركوا فارغاً ما لا تعرفونه.'),
    },
    diesel: { titre: L('Combien vous coûte le gasoil ?', 'How much does diesel cost you?', 'كم يكلفكم الغازوال؟') },
  } },
};
const SELECTEURS_ENTETE = { surtitre: '.q-eyebrow', titre: '.q-h1', pourquoi: '.q-why' } as const;
/** Attribut `data-var` de l'en-tête d'un écran à variante ; `undefined` pour un écran sans variante. */
export function varianteEntete(id: string): string | undefined {
  const v = VARIANTES_ENTETE[id];
  if (!v) return undefined;
  const base = TEXTES_AGRICOLES[id];
  const texte = (t: Partial<TexteEcran>): TextesParSelecteur => Object.fromEntries(
    (Object.keys(SELECTEURS_ENTETE) as Array<keyof typeof SELECTEURS_ENTETE>).map((k) => [SELECTEURS_ENTETE[k], t[k] ?? base[k]]),
  );
  return variante(v.colonne, texte(base), Object.fromEntries(Object.entries(v.cas).map(([valeur, c]) => [valeur, texte(c)])));
}

/** Phrase « à quoi ça sert » de la plaque quand la carte « envoyer une photo » est bien sur l'écran (RA-1). */
const POURQUOI_PLAQUE_PHOTO = L('Le plus simple : une photo de la plaque. Sinon, recopiez la puissance, en kW ou en CV.', 'Easiest: a photo of the plate. Otherwise, copy the power, in kW or in hp.', 'الأسهل: صورة للوحة. وإلا فانقلوا القدرة، بالكيلوواط أو بالحصان.');

/**
 * Texte d'un écran selon ce que le serveur sert (RA-1) : la plaque ne promet « une photo » que si la
 * section `photo_pompe` est servie — le serveur ne la sert qu'à un lead qui garde déjà sa pompe,
 * jamais au premier passage d'un client neuf.
 */
export function texteEcranAgricole(id: string, o: { photoPompe?: boolean } = {}): TexteEcran {
  const t = TEXTES_AGRICOLES[id];
  return id === 'agri_plaque' && o.photoPompe ? { ...t, pourquoi: POURQUOI_PLAQUE_PHOTO } : t;
}

/** Libellé court de chaque écran dans le récapitulatif. */
export const RECAP_AGRICOLE: Record<string, L3> = {
  agri_culture: L('Culture', 'Crop', 'الزراعة'),
  // Lignes de l'écran culture + surface (une par question, reste du tour 1).
  culture: L('Culture', 'Crop', 'الزراعة'),
  surface: L('Surface irriguée', 'Irrigated area', 'المساحة المسقية'),
  agri_methode: L('Irrigation', 'Irrigation', 'السقي'),
  agri_mois: L('Mois irrigués', 'Irrigated months', 'أشهر السقي'),
  agri_jours: L('Jours par semaine', 'Days a week', 'أيام في الأسبوع'),
  agri_alim: L('Pompe actuelle', 'Current pump', 'المضخة الحالية'),
  agri_heures: L('Heures par jour', 'Hours a day', 'ساعات في اليوم'),
  agri_carburant: L('Carburant', 'Fuel', 'الوقود'),
  agri_electricite: L('Électricité de la pompe', 'Pump electricity', 'كهرباء المضخة'),
  agri_mode: L('Pompe du projet', 'Project pump', 'مضخة المشروع'),
  agri_plaque: L('Puissance de la pompe', 'Pump power', 'قدرة المضخة'),
  agri_plaque_tension: L('Tension et phases', 'Voltage and phases', 'الجهد والأطوار'),
  agri_source: L("Source d'eau", 'Water source', 'مصدر الماء'),
  agri_compteur_eau: L("Compteur d'eau", 'Water meter', 'عداد الماء'),
  agri_besoin: L('Besoin par jour', 'Need per day', 'الحاجة في اليوم'),
  agri_niveau: L("Niveau de l'eau", 'Water level', 'مستوى الماء'),
  agri_profondeur: L('Profondeur du forage', 'Borehole depth', 'عمق البئر'),
  agri_debit_forage: L('Débit du forage', 'Borehole flow', 'صبيب البئر'),
  agri_debit_pompe: L('Débit de la pompe', 'Pump flow', 'صبيب المضخة'),
  agri_hmt: L('Hauteur totale', 'Total height', 'الارتفاع الكلي'),
  agri_position: L('Position du terrain', 'Land position', 'موقع الأرض'),
  agri_photos: L('Photos', 'Photos', 'الصور'),
};

const PICTO_SOURCE: Record<string, string> = { puits: 'puits', forage: 'forage', bassin: 'bassin', riviere: 'riviere' };
const PICTO_METHODE: Record<string, string> = { goutte: 'goutte', aspersion: 'aspersion', gravitaire: 'raie' };
const PICTO_ALIM: Record<string, string> = { diesel: 'jerrican', butane: 'bouteille', electrique: 'eclair', aucune: 'aucune' };
const MODE = CHAMPS_POMPAGE_CQST.find((c) => c.cle === 'mode_pompe')?.options ?? [];
const NSP: OptionCarte = { valeur: '', picto: 'question', l: COQUE.nsp };

/** Cartes des choix fermés — valeurs = contrat, libellés = registre (questionnaireChamps.ts). */
export const OPTIONS_AGRICOLES: Record<string, OptionCarte[]> = {
  irrigation_methode: [
    ...IRRIGATION_METHODE_VALUES.map((v) => ({ valeur: v, picto: PICTO_METHODE[v], l: IRRIGATION_LABELS[v] })),
    NSP,
  ],
  // Les plus courants d'abord pour un agriculteur ; « pas de pompe » en dernier.
  pompe_alim_actuelle: (['diesel', 'butane', 'electrique', 'aucune'] as const)
    .filter((v) => (POMPE_ALIM_VALUES as readonly string[]).includes(v))
    .map((v) => ({ valeur: v, picto: PICTO_ALIM[v], l: ALIM_LABELS[v] })),
  mode_pompe: [
    ...MODE.map((o) => ({ valeur: o.value, picto: o.value === 'neuve' ? 'neuf' : 'outil', l: o.libelle })),
    NSP,
  ],
  source_eau: SOURCE_EAU_VALUES.map((v) => ({ valeur: v, picto: PICTO_SOURCE[v], l: SOURCE_EAU_LABELS[v] })),
  compteur_eau: [
    { valeur: 'oui', picto: 'coche', l: L('Oui', 'Yes', 'نعم') },
    { valeur: 'non', picto: 'croix', l: L('Non', 'No', 'لا') },
  ],
};

/** Les 12 mois en toutes lettres (grille 3 × 4). */
export const MOIS_AGRICOLES: Record<number, L3> = Object.fromEntries(MOIS_IRRIGATION_VALUES.map((m, i) => [m, L(
  ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'][i],
  ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][i],
  ['يناير', 'فبراير', 'مارس', 'أبريل', 'ماي', 'يونيو', 'يوليوز', 'غشت', 'شتنبر', 'أكتوبر', 'نونبر', 'دجنبر'][i],
)]));
export const TOUTE_ANNEE = L("Toute l'année", 'All year round', 'طول السنة');
export const JOURS_SEMAINE = L('jours par semaine', 'days a week', 'أيام في الأسبوع');

/** Saisie d'un nombre seul sur son écran (+ « Je ne sais pas ») : id du contrôle, unité, exemple. */
export interface SaisieAgricole { cle: string; id: string; unite: L3; exemple: string }
const M = L('m', 'm', 'م');
const M3H = L('m³ / h', 'm³ / h', 'م³ / ساعة');
export const SAISIES_AGRICOLES: Record<string, SaisieAgricole> = {
  agri_heures: { cle: 'pompage_heures_jour', id: 'q-pompage-heures', unite: L('h / jour', 'h / day', 'ساعة / يوم'), exemple: '6' },
  agri_electricite: { cle: 'depense_electricite_pompe_mad_mois', id: 'q-depense-electricite-pompe', unite: L('DH / mois', 'MAD / month', 'درهم / الشهر'), exemple: '900' },
  agri_besoin: { cle: 'besoin_eau_m3j', id: 'q-besoin-eau', unite: L('m³ / jour', 'm³ / day', 'م³ / اليوم'), exemple: '60' },
  agri_niveau: { cle: 'niveau_statique_m', id: 'q-niveau-statique', unite: M, exemple: '40' },
  agri_profondeur: { cle: 'profondeur_forage_m', id: 'q-profondeur-forage', unite: M, exemple: '120' },
  agri_debit_forage: { cle: 'debit_forage_m3h', id: 'q-debit-forage', unite: M3H, exemple: '10' },
  agri_debit_pompe: { cle: 'pompe_actuelle_debit_m3h', id: 'q-pompe-debit', unite: M3H, exemple: '8' },
  agri_hmt: { cle: 'pompe_hmt_m', id: 'q-pompe-hmt', unite: M, exemple: '60' },
};

/** Libellés visibles des écrans à plusieurs saisies (culture + surface, carburant, plaque). */
export const LIBELLES_AGRICOLES = {
  culture: L('Culture (agrumes, olivier, maraîchage…)', 'Crop (citrus, olives, vegetables…)', 'الزراعة (حوامض، زيتون، خضر…)'),
  surface: L('Surface irriguée', 'Irrigated area', 'المساحة المسقية'),
  ha: L('ha', 'ha', 'هكتار'),
  // Carburant (T1B-6) : butane = bouteilles par jour + prix de la bouteille ; gasoil = prix du litre ; la dépense par mois
  // est facultative dans les deux cas. Les unités disent le « par quoi » : le récapitulatif les relit telles quelles.
  bouteilles: L('Bouteilles de butane par jour', 'Butane cylinders per day', 'قنينات البوتان في اليوم'),
  bouteillesUnite: L('bouteilles / jour', 'cylinders / day', 'قنينات / اليوم'),
  prix: L('Prix de la bouteille, ou du litre de gasoil', 'Price of a cylinder, or of a litre of diesel', 'ثمن القنينة، أو لتر الغازوال'),
  prixBouteille: L('Prix de la bouteille', 'Price of a cylinder', 'ثمن القنينة'),
  prixLitre: L('Prix du litre de gasoil', 'Price of a litre of diesel', 'ثمن لتر الغازوال'),
  uniteBouteille: L('DH la bouteille', 'MAD per cylinder', 'درهم للقنينة'),
  uniteLitre: L('DH le litre', 'MAD per litre', 'درهم للتر'),
  depense: L('Dépense de carburant par mois (facultatif)', 'Fuel spend per month (optional)', 'مصروف الوقود في الشهر (اختياري)'),
  dh: L('DH', 'MAD', 'درهم'),
  dhMois: L('DH / mois', 'MAD / month', 'درهم / الشهر'),
  photoPlaque: L('Envoyer une photo de la plaque', 'Send a photo of the plate', 'إرسال صورة للوحة'),
  photoPlaqueSous: L('au lieu de recopier', 'instead of copying it', 'بدل نقلها'),
  puissance: L('Puissance', 'Power', 'القدرة'),
  kw: L('kW', 'kW', 'ك.و'),
  cv: L('CV', 'hp', 'حصان'),
  tension: L('Tension', 'Voltage', 'الجهد'),
  phases: L('Phases', 'Phases', 'الأطوار'),
  gps: L('Je suis sur mon terrain : partager ma position', "I'm on my land: share my position", 'أنا في أرضي: مشاركة موقعي'),
};

/** Titres des cartes photo du parcours agricole. */
export const PHOTO_CARTES_AGRICOLES: Record<string, L3> = {
  photo_pompe: L('Photo de la plaque de la pompe', 'Photo of the pump plate', 'صورة لوحة المضخة'),
  photo_forage: L('Photo du forage', 'Photo of the borehole', 'صورة البئر'),
  photo_compteur: L('Photo du compteur électrique', 'Photo of the electricity meter', 'صورة عداد الكهرباء'),
};

/** Libellé et unité du prix selon l'alimentation : « prix du litre de gasoil » / « prix de la bouteille » (T1B-6). */
export const VARIANTES_PRIX = {
  libelle: variante('pompe_alim_actuelle', { '': LIBELLES_AGRICOLES.prix }, {
    diesel: { '': LIBELLES_AGRICOLES.prixLitre }, butane: { '': LIBELLES_AGRICOLES.prixBouteille },
  }),
  unite: variante('pompe_alim_actuelle', { '.q-unite': LIBELLES_AGRICOLES.dh }, {
    diesel: { '.q-unite': LIBELLES_AGRICOLES.uniteLitre }, butane: { '.q-unite': LIBELLES_AGRICOLES.uniteBouteille },
  }),
};
