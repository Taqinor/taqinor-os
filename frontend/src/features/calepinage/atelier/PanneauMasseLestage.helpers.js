// ENF22 — helpers extraits de PanneauMasseLestage.jsx (react-refresh/only-export-components) : le fichier composant n'exporte plus que des composants.

/** La clé du paramètre société qui porterait le nombre de points de fixation.
    Elle n'est servie par AUCUN réglage à ce jour : c'est précisément ce que la
    ligne correspondante dit, en la nommant. */
export const CLE_POINTS_FIXATION = 'points_fixation_par_module'

/** Le code de la ligne de feuille dont la charge par point est déduite. */
const CODE_EFFORT = 'effort_soulevement_module'

/** Les entrées qui viennent du CALEPINAGE (jamais des réglages société) :
    libellé français et provenance, telles que `services/lestage.py` les lit
    (fiche produit, CAL164). Aucun chiffre ici — seulement d'où il vient. */
const ENTREES_DU_CALEPINAGE = {
  surface_module_m2: {
    libelle: 'Surface d’un module posé',
    provenance: 'fiche produit (cotes de pose)',
  },
  masse_module_kg: {
    libelle: 'Masse d’un module posé',
    provenance: 'fiche produit (poids)',
  },
  masse_resistante_kg: {
    libelle: 'Masse résistante (module + structure)',
    provenance: 'fiche produit (poids) + masse de structure saisie',
  },
}

/* P100-14 — les mots du métier à la place des clés techniques (mêmes libellés que `services/lestage.py`,
   qui ne les sert que pour les paramètres DÉJÀ saisis). */
const LIBELLES = {
  masse_volumique_air_kg_m3: 'Masse volumique de l’air',
  vitesse_vent_reference_m_s: 'Vitesse de vent de référence',
  categorie_terrain: 'Catégorie de terrain',
  coefficient_terrain: 'Coefficient de terrain',
  coefficient_pression_soulevement: 'Coefficient de pression (soulèvement)',
  coefficient_pression_horizontal: 'Coefficient de pression (horizontal)',
  coefficient_frottement: 'Coefficient de frottement',
  charge_neige_kn_m2: 'Charge de neige',
  acceleration_pesanteur_m_s2: 'Accélération de la pesanteur',
  masse_structure_kg_par_module: 'Masse de structure par module (kit)',
  surface_module_m2: ENTREES_DU_CALEPINAGE.surface_module_m2.libelle,
  masse_module_kg: ENTREES_DU_CALEPINAGE.masse_module_kg.libelle,
  masse_resistante_kg: ENTREES_DU_CALEPINAGE.masse_resistante_kg.libelle,
  [CLE_POINTS_FIXATION]: 'Nombre de points de fixation par module',
}

export function libelleDe(cle) {
  return LIBELLES[cle] || String(cle).replaceAll('_', ' ')
}

/** Une phrase servie dont certaines données sont nommées par leur clé : la clé devient son libellé. */
export function enClair(texte) {
  return Object.keys(LIBELLES).filter((cle) => cle.includes('_'))
    .sort((a, b) => b.length - a.length)
    .reduce((phrase, cle) => phrase.replaceAll(cle, LIBELLES[cle]), String(texte))
}

/**
 * CALX17 — la PROVENANCE d'une entrée de ligne : la source SAISIE quand le
 * serveur la publie, la fiche produit quand l'entrée vient du calepinage, et
 * « non saisi » sinon. Jamais une provenance devinée.
 */
export function provenanceEntree(cle, parametres) {
  const saisi = (Array.isArray(parametres) ? parametres : [])
    .find((parametre) => parametre?.cle === cle)
  if (saisi) {
    return {
      libelle: saisi.libelle || libelleDe(cle),
      valeur: saisi.valeur,
      unite: saisi.unite || '',
      provenance: saisi.source,
    }
  }
  const connue = ENTREES_DU_CALEPINAGE[cle]
  if (connue) {
    return { libelle: connue.libelle, valeur: null, unite: '', provenance: connue.provenance }
  }
  return { libelle: libelleDe(cle), valeur: null, unite: '', provenance: null }
}

/**
 * CALX17 — la CHARGE PAR POINT DE FIXATION : l'effort de soulèvement d'un
 * module divisé par le nombre de points qui le tiennent.
 *
 * Elle n'est publiée que si les DEUX nombres sont servis. Le nombre de points
 * par module n'appartient à aucun réglage servi aujourd'hui : la ligne est
 * donc omise, en NOMMANT la donnée attendue (en mots, P100-14).
 * Une valeur par défaut (« 4 points, comme d'habitude ») produirait une charge
 * de fixation fausse sur une toiture réelle.
 */
export function chargeParPointDeFixation(donnees) {
  const lestage = donnees?.lestage ?? {}
  const parametres = Array.isArray(lestage.parametres) ? lestage.parametres : []
  const lignes = Array.isArray(lestage.lignes) ? lestage.lignes : []

  const points = parametres.find((parametre) => parametre?.cle === CLE_POINTS_FIXATION)
  const nombreDePoints = Number(points?.valeur)
  const effort = lignes.find((ligne) => ligne?.code === CODE_EFFORT)
  const effortValeur = effort?.valeur

  const manquants = []
  if (!points || !Number.isFinite(nombreDePoints) || nombreDePoints <= 0) {
    manquants.push(CLE_POINTS_FIXATION)
  }
  if (effortValeur === null || effortValeur === undefined) manquants.push(CODE_EFFORT)

  const commun = {
    libelle: 'Charge par point de fixation',
    unite: 'N',
    formule: 'F_point = F_soulèvement ÷ n_points',
    entrees: [CODE_EFFORT, CLE_POINTS_FIXATION],
  }
  if (manquants.length) {
    const noms = manquants.includes(CLE_POINTS_FIXATION)
      ? 'le nombre de points de fixation par module (les réglages de lestage ne permettent pas encore de le saisir)'
      : 'l’effort de soulèvement par module (il n’est pas calculé)'
    return {
      ...commun,
      valeur: null,
      manquants,
      mention: `Charge par point de fixation non publiée — il manque ${noms}.`,
    }
  }
  return {
    ...commun,
    valeur: Number(effortValeur) / nombreDePoints,
    manquants: [],
    mention: '',
    provenance: points.source,
  }
}
