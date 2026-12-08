/**
 * L5 questionnaire (08/12/2026, lane W2-AGRI ; raccourci le 08/12 au soir) — textes FR / EN / AR du parcours
 * AGRICOLE (pompage) : huit écrans de pompage au plus, les questions voisines regroupées. Données seulement.
 * Le SENS de chaque question est celui des décisions D-AGR du 02/10/2026 et du contrat `lead_pompage.json`
 * (libellés d'avant : les questions orales du bloc pompage, CHAMPS_POMPAGE_CQST) ; seuls la tournure et le
 * découpage changent. Les valeurs des cartes sont les choix fermés du contrat (listes de lib/questionnaire.ts),
 * leurs libellés ceux de questionnaireChamps.ts. Aucun chiffre promis au client ; aucun m³/jour calculé n'est
 * jamais montré. L'arabe suit le registre de la page (relu par Reda).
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
};
const NSP_SIMPLE = L("Si vous ne savez pas, touchez « Je ne sais pas » : on le mesurera.", "If you don't know, tap “I don't know”: we will measure it.", 'إن لم تعرفوا، المسوا «لا أعرف»: سنقيسه نحن.');

// RA-4 / T1B-12 — l'équivalence que l'agriculteur a en tête (il pense en litres) sous le débit de la pompe et le besoin.
const EQUIV_M3 = L('1 m³ = 1 000 litres.', '1 m³ = 1,000 litres.', '1 م³ = 1000 لتر.');
const avec = (t: L3, e: L3): L3 => L(`${t.fr} ${e.fr}`, `${t.en} ${e.en}`, `${t.ar} ${e.ar}`);

/** Titre, surtitre et « à quoi ça sert » de chaque écran du parcours agricole. */
export const TEXTES_AGRICOLES: Record<string, TexteEcran> = {
  agri_alim: T(S.aujourdhui,
    L("Comment pompez-vous l'eau aujourd'hui ?", 'How do you pump water today?', 'كيف تضخون الماء اليوم؟'),
    L("Pour savoir ce que le pompage vous coûte aujourd'hui.", 'So we know what pumping costs you today.', 'لنعرف كم يكلفكم الضخ اليوم.')),
  agri_heures: T(S.aujourdhui,
    L("Combien de temps tourne votre pompe, et combien d'eau sort-elle ?", 'How long does your pump run, and how much water comes out?', 'كم من الوقت تشتغل مضختكم، وكم من الماء تعطي؟'),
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
  agri_source: T(S.eau,
    L("D'où vient l'eau, et combien vous en faut-il ?", 'Where does the water come from, and how much do you need?', 'من أين يأتي الماء، وكم تحتاجون منه؟'),
    L("Un forage, un puits ou une rivière ne se pompent pas de la même façon.", 'A borehole, a well or a river are not pumped the same way.', 'الثقب والبئر والواد لا يُضخ منها بنفس الطريقة.')),
  // T1B-3 — demandé pour toute source (le devis lit le niveau de l'eau) : ni « forage » ni « pompe » dans l'en-tête.
  agri_niveau: T(S.eau,
    L('À quelle profondeur est votre eau ?', 'How deep is your water?', 'على أي عمق يوجد ماؤكم؟'),
    L("Plus l'eau est profonde, plus il faut de puissance pour la monter. À peu près, ça suffit.", 'The deeper the water, the more power it takes to lift it. Roughly is enough.', 'كلما كان الماء أعمق، احتجنا إلى قدرة أكبر لرفعه. التقريب يكفي.')),
  agri_culture: T(S.culture,
    L("Qu'est-ce que vous cultivez, et comment irriguez-vous ?", 'What do you grow, and how do you irrigate?', 'ماذا تزرعون، وكيف تسقون؟'),
    L("Chaque culture boit différemment : c'est le point de départ du calcul de l'eau.", 'Each crop drinks differently: it is where the water calculation starts.', 'كل زراعة تشرب بشكل مختلف: من هنا يبدأ حساب الماء.')),
  agri_mois: T(S.irrigation,
    L('Quels mois irriguez-vous, et combien de jours par semaine ?', 'Which months do you irrigate, and how many days a week?', 'في أي أشهر تسقون، وكم يوماً في الأسبوع؟'),
    L("Touchez chaque mois. Le soleil n'est pas le même en janvier et en juillet.", 'Tap each month. The sun is not the same in January and in July.', 'المسوا كل شهر. الشمس ليست هي نفسها في يناير وفي يوليوز.')),
  agri_position: T(L('Votre terrain', 'Your land', 'أرضكم'),
    L('Où se trouve votre terrain ?', 'Where is your land?', 'أين توجد أرضكم؟'),
    L("Le soleil n'est pas le même partout : la position de votre terrain (ou de votre forage) change la production.", 'Sunshine varies by place: the position of your land (or borehole) changes the production.', 'الشمس تختلف من مكان لآخر: موقع أرضكم (أو بئركم) يغيّر الإنتاج.')),
  agri_photos: T(L('Facultatif', 'Optional', 'اختياري'),
    L('Quelques photos de votre installation ?', 'A few photos of your installation?', 'بعض الصور لتجهيزاتكم؟'),
    L("Elles évitent souvent un appel ou un déplacement. Continuez sans si ce n'est pas le moment.", 'They often save a call or a visit. Continue without if now is not the time.', 'غالباً ما توفر مكالمة أو تنقلاً. تابعوا بدونها إن لم يكن الوقت مناسباً.')),
};

/**
 * Texte qui change selon la réponse à UNE colonne à cartes (T1B-3, T1B-6, T1B-11) : attribut `data-var` rejoué
 * par le script de ParcoursAgricole.astro à chaque choix de carte. JSON `{ c: colonne lue, v: { valeur: {
 * sélecteur: [fr, en, ar] } } }` ; « * » = le texte de base (aucune carte, autre valeur) ; sélecteur '' = l'élément.
 */
type TextesParSelecteur = Record<string, L3>;
export function variante(colonne: string, base: TextesParSelecteur, cas: Record<string, TextesParSelecteur>): string {
  const conv = (c: TextesParSelecteur) => Object.fromEntries(Object.entries(c).map(([sel, t]) => [sel, [t.fr, t.en, t.ar]]));
  return JSON.stringify({ c: colonne, v: { '*': conv(base), ...Object.fromEntries(Object.entries(cas).map(([valeur, c]) => [valeur, conv(c)])) } });
}

/** Écrans dont l'en-tête change selon une réponse : butane / gasoil (T1B-6). */
const VARIANTES_ENTETE: Record<string, { colonne: string; cas: Record<string, Partial<TexteEcran>> }> = {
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

/** Texte d'un écran (titre, surtitre, « à quoi ça sert »). */
export function texteEcranAgricole(id: string): TexteEcran {
  return TEXTES_AGRICOLES[id];
}

/** Libellé court de chaque écran — et de chaque question d'un écran regroupé (`data-recap-ligne`) — au récapitulatif. */
export const RECAP_AGRICOLE: Record<string, L3> = {
  agri_alim: L('Pompe actuelle', 'Current pump', 'المضخة الحالية'),
  agri_heures: L('Votre pompe', 'Your pump', 'مضختكم'),
  heures: L('Heures par jour', 'Hours a day', 'ساعات في اليوم'),
  debit_pompe: L('Débit de la pompe', 'Pump flow', 'صبيب المضخة'),
  agri_carburant: L('Carburant', 'Fuel', 'الوقود'),
  agri_electricite: L('Électricité de la pompe', 'Pump electricity', 'كهرباء المضخة'),
  agri_mode: L('Pompe du projet', 'Project pump', 'مضخة المشروع'),
  mode: L('Pompe du projet', 'Project pump', 'مضخة المشروع'),
  plaque: L('Puissance de la pompe', 'Pump power', 'قدرة المضخة'),
  tension: L('Tension et phases', 'Voltage and phases', 'الجهد والأطوار'),
  agri_source: L("Source d'eau", 'Water source', 'مصدر الماء'),
  source: L("Source d'eau", 'Water source', 'مصدر الماء'),
  compteur: L("Compteur d'eau", 'Water meter', 'عداد الماء'),
  besoin: L('Besoin par jour', 'Need per day', 'الحاجة في اليوم'),
  agri_niveau: L("Profondeur de l'eau", 'Water depth', 'عمق الماء'),
  niveau: L("Niveau de l'eau", 'Water level', 'مستوى الماء'),
  profondeur: L('Profondeur totale', 'Total depth', 'العمق الكلي'),
  hmt: L('Hauteur totale', 'Total height', 'الارتفاع الكلي'),
  debit_forage: L('Débit du forage', 'Borehole flow', 'صبيب البئر'),
  agri_culture: L('Culture', 'Crop', 'الزراعة'),
  culture: L('Culture', 'Crop', 'الزراعة'),
  surface: L('Surface irriguée', 'Irrigated area', 'المساحة المسقية'),
  methode: L('Irrigation', 'Irrigation', 'السقي'),
  agri_mois: L('Mois irrigués', 'Irrigated months', 'أشهر السقي'),
  mois: L('Mois irrigués', 'Irrigated months', 'أشهر السقي'),
  jours: L('Jours par semaine', 'Days a week', 'أيام في الأسبوع'),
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

/** Saisie d'un nombre (+ « Je ne sais pas » sauf `facultatif`) : colonne, id du contrôle, libellé, unité, exemple, petite note. */
export interface SaisieAgricole { cle: string; id: string; libelle: L3; unite: L3; exemple: string; note?: L3; facultatif?: boolean }
const M = L('m', 'm', 'م');
const M3H = L('m³ / h', 'm³ / h', 'م³ / ساعة');
/** Saisies numériques du parcours, par colonne (l'écran qui les pose : ECRANS_AGRICOLES). */
export const SAISIES_AGRICOLES: Record<string, SaisieAgricole> = {
  pompage_heures_jour: { cle: 'pompage_heures_jour', id: 'q-pompage-heures', libelle: L('Heures de pompage par jour', 'Pumping hours per day', 'ساعات الضخ في اليوم'), unite: L('h / jour', 'h / day', 'ساعة / يوم'), exemple: '6' },
  // La SEULE question de débit mise en avant : ce que la pompe sort par heure.
  pompe_actuelle_debit_m3h: { cle: 'pompe_actuelle_debit_m3h', id: 'q-pompe-debit', libelle: L("Combien d'eau votre pompe sort-elle par heure ?", 'How much water does your pump deliver per hour?', 'كم من الماء تعطي مضختكم في الساعة؟'), unite: M3H, exemple: '8', note: avec(EQUIV_M3, NSP_SIMPLE) },
  depense_electricite_pompe_mad_mois: { cle: 'depense_electricite_pompe_mad_mois', id: 'q-depense-electricite-pompe', libelle: TEXTES_AGRICOLES.agri_electricite.titre, unite: L('DH / mois', 'MAD / month', 'درهم / الشهر'), exemple: '900' },
  besoin_eau_m3j: { cle: 'besoin_eau_m3j', id: 'q-besoin-eau', libelle: L("Besoin d'eau par jour, au plus fort de la saison", 'Water needed per day, at the peak of the season', 'الماء اللازم في اليوم، في ذروة الموسم'), unite: L('m³ / jour', 'm³ / day', 'م³ / اليوم'), exemple: '60', note: L('1 m³ = 1 000 litres. Une estimation suffit.', '1 m³ = 1,000 litres. An estimate is enough.', '1 م³ = 1000 لتر. التقدير يكفي.') },
  niveau_statique_m: { cle: 'niveau_statique_m', id: 'q-niveau-statique', libelle: L("Profondeur de l'eau quand on ne pompe pas", 'Depth of the water when nothing is pumped', 'عمق الماء عندما لا يتم الضخ'), unite: M, exemple: '40' },
  profondeur_forage_m: { cle: 'profondeur_forage_m', id: 'q-profondeur-forage', libelle: L("Profondeur totale du forage, du sol jusqu'au fond", 'Total depth of the borehole, from the ground to the bottom', 'العمق الكلي للبئر، من سطح الأرض إلى القاع'), unite: M, exemple: '120' },
  // T1B-11 — sans « la pompe » (aucune pompe, ou une pompe neuve) ; « la pompe » seulement quand le client garde la sienne.
  pompe_hmt_m: { cle: 'pompe_hmt_m', id: 'q-pompe-hmt', libelle: L("Hauteur totale : profondeur de l'eau + hauteur jusqu'au bassin", 'Total height: depth of the water + height up to the reservoir', 'الارتفاع الكلي: عمق الماء + الارتفاع إلى الحوض'), unite: M, exemple: '60' },
  // Petite ligne facultative (champ vide accepté, « je ne sais pas » implicite) : jamais à côté du débit de la pompe.
  debit_forage_m3h: { cle: 'debit_forage_m3h', id: 'q-debit-forage', libelle: L("Si vous avez fait un essai de pompage : combien d'eau votre forage donne par heure", 'If you have done a pumping test: how much water your borehole gives per hour', 'إن قمتم بتجربة ضخ: كم من الماء يعطي بئركم في الساعة'), unite: M3H, exemple: '10', facultatif: true },
};

/** Libellés qui changent selon une réponse (attribut `data-var` du libellé, sélecteur '' = le libellé lui-même). */
const lib = (cle: string) => SAISIES_AGRICOLES[cle].libelle;
const COMPTEUR = L("Avez-vous un compteur d'eau sur le forage ?", 'Do you have a water meter on the borehole?', 'هل لديكم عداد ماء على البئر؟');
export const VARIANTES_LIBELLES = {
  // T1B-3 — « forage » / « puits » selon la source.
  compteur: variante('source_eau', { '': COMPTEUR }, { puits: { '': L("Avez-vous un compteur d'eau sur le puits ?", 'Do you have a water meter on the well?', COMPTEUR.ar) } }),
  profondeur: variante('source_eau', { '': lib('profondeur_forage_m') }, {
    puits: { '': L("Profondeur totale du puits, du sol jusqu'au fond", 'Total depth of the well, from the ground to the bottom', lib('profondeur_forage_m').ar) },
  }),
  debitForage: variante('source_eau', { '': lib('debit_forage_m3h') }, {
    puits: { '': L("Si vous avez fait un essai de pompage : combien d'eau votre puits donne par heure", 'If you have done a pumping test: how much water your well gives per hour', lib('debit_forage_m3h').ar) },
  }),
  // T1B-11 — « la pompe » seulement quand le client garde la sienne.
  hmt: variante('mode_pompe', { '': lib('pompe_hmt_m') }, {
    existante: { '': L("Hauteur totale sur laquelle la pompe monte l'eau", 'Total height the pump lifts the water', 'الارتفاع الكلي الذي ترفع إليه المضخة الماء') },
  }),
};
export const LIBELLE_COMPTEUR = COMPTEUR;

/** Phrase sous la puissance de la plaque, selon que la carte « envoyer une photo » est bien sur l'écran (RA-1). */
const PLAQUE_PHOTO = L('Le plus simple : une photo de la plaque. Sinon, recopiez la puissance, en kW ou en CV.', 'Easiest: a photo of the plate. Otherwise, copy the power, in kW or in hp.', 'الأسهل: صورة للوحة. وإلا فانقلوا القدرة، بالكيلوواط أو بالحصان.');
const PLAQUE_SANS_PHOTO = L('Recopiez la puissance écrite sur la plaque, en kW ou en CV.', 'Copy the power written on the plate, in kW or in hp.', 'انقلوا القدرة المكتوبة على اللوحة، بالكيلوواط أو بالحصان.');
/**
 * RA-1 — la plaque ne promet « une photo » que si la section `photo_pompe` est servie à l'écran (le serveur ne
 * la sert qu'à un lead qui garde déjà sa pompe, jamais au premier passage d'un client neuf).
 */
export function textePlaque(photoPompe = false): L3 {
  return photoPompe ? PLAQUE_PHOTO : PLAQUE_SANS_PHOTO;
}

/** Libellés visibles des écrans à plusieurs saisies (culture + surface + méthode, carburant, plaque, mois + jours). */
export const LIBELLES_AGRICOLES = {
  culture: L('Culture (agrumes, olivier, maraîchage…)', 'Crop (citrus, olives, vegetables…)', 'الزراعة (حوامض، زيتون، خضر…)'),
  surface: L('Surface irriguée', 'Irrigated area', 'المساحة المسقية'),
  ha: L('ha', 'ha', 'هكتار'),
  methode: L('Comment irriguez-vous ?', 'How do you irrigate?', 'كيف تسقون؟'),
  jours: L("En saison, jours d'irrigation par semaine", 'In season, irrigation days per week', 'خلال الموسم، أيام السقي في الأسبوع'),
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
  puissance: L('Puissance écrite sur la plaque de la pompe', 'Power written on the pump plate', 'القدرة المكتوبة على لوحة المضخة'),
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
