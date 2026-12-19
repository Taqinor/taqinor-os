// ENF22 — helpers extraits de PanneauBatterie.jsx (react-refresh/only-export-components) : le fichier composant n'exporte plus que des composants.
import { nombreOuNull, texteOuNull } from '../electrique/entreeElectrique'

/* ============================================================================
   ACAL167 — DÉCLARER LA BATTERIE ET LE MODE HORS RÉSEAU.
   Les champs se pré-remplissent de l'entrée STOCKÉE (`GET entree-electrique/`) ; le corps
   posté ne porte que `batterie` et `hors_reseau` (la fusion par clé du serveur laisse le
   reste intact). Un champ vidé vaut `null`, jamais 0 ; une clé jamais saisie et absente du
   stock n'est pas inventée.
   ========================================================================== */

export const STRATEGIES = [
  'autoconso', 'peak_shaving', 'backup', 'decalage', 'plafond_injection', 'heures_tarif',
]

export const CHAMPS_BATTERIE = [
  { cle: 'packs', libelle: 'Nombre de packs', genre: 'nombre' },
  { cle: 'seuil_effacement_kw', libelle: 'Seuil d’effacement (kW)', genre: 'nombre' },
  { cle: 'reserve_backup_kwh', libelle: 'Réserve de secours (kWh)', genre: 'nombre' },
  { cle: 'heures_charge', libelle: 'Heures de charge (0-23, séparées par des virgules)', genre: 'heures' },
  { cle: 'heures_decharge', libelle: 'Heures de décharge (0-23, séparées par des virgules)', genre: 'heures' },
]

export const SEUILS_HORS_RESEAU = ['veille_pct', 'entretien_pct', 'arret_pct']

/** ACAL799 — les champs de `batterie.coupures` (serveur : `batterie_declaration.py::CHAMPS_COUPURES`). */
export const CHAMPS_COUPURES = ['nombre_par_an', 'duree_h', 'heure_debut']

/** ACAL803 — les nombres de `hors_reseau.groupe` (serveur : `groupe_appoint.py::CLES_GROUPE`, hors `actif`). */
const CHAMPS_GROUPE = ['puissance_kw', 'soc_demarrage_pct', 'soc_arret_pct', 'heures_max_par_jour']

const enTexte = (v) => (v === null || v === undefined ? '' : Array.isArray(v) ? v.join(', ') : String(v))

const estObjet = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

/** L'entrée stockée → l'état du formulaire (chaînes) ; rien n'est inventé. */
export function depuisEntree(entree) {
  const b = estObjet(entree?.batterie) ? entree.batterie : {}
  const h = estObjet(entree?.hors_reseau) ? entree.hors_reseau : {}
  const etat = { produit: enTexte(b.produit), strategie: enTexte(b.strategie), couplage: enTexte(b.couplage), actif: h.actif === true, jours: enTexte(h.jours_autonomie) }
  for (const { cle } of CHAMPS_BATTERIE) etat[cle] = enTexte(b[cle])
  // ACAL788 — appareils à tenir pendant une coupure : relus du stock, jamais préremplis.
  etat.appareils = Array.isArray(b.appareils)
    ? b.appareils.map((a) => ({
      nom: enTexte(a?.nom),
      puissance_continue_kw: enTexte(a?.puissance_continue_kw),
      puissance_pointe_kw: enTexte(a?.puissance_pointe_kw),
      quantite: enTexte(a?.quantite),
    }))
    : []
  etat.duree_secours_h = enTexte(b.duree_secours_h)
  // ACAL799 — les trois réponses sur les coupures : relues du stock, jamais préremplies.
  const coupures = estObjet(b.coupures) ? b.coupures : {}
  etat.coupures = Object.fromEntries(CHAMPS_COUPURES.map((cle) => [cle, enTexte(coupures[cle])]))
  // ACAL792 — fenêtres de la commande horaire, part et plafond effaçables : relus du stock.
  const fen = estObjet(b.fenetres) ? b.fenetres : {}
  etat.fenetres = {
    charge: Array.isArray(fen.charge) ? fen.charge.map(fenetreDepuis) : [],
    decharge: Array.isArray(fen.decharge) ? fen.decharge.map(fenetreDepuis) : [],
  }
  etat.part_effacable_pct = enTexte(b.part_effacable_pct)
  etat.plafond_effacable_kw = enTexte(b.plafond_effacable_kw)
  // ACAL791 — seuils de protection hors réseau : relus du stock, jamais préremplis.
  const seuils = estObjet(h.seuils) ? h.seuils : {}
  etat.seuils = Object.fromEntries(SEUILS_HORS_RESEAU.map((cle) => [cle, enTexte(seuils[cle])]))
  // ACAL803 — le groupe d'appoint : relu du stock, jamais prérempli.
  const groupe = estObjet(h.groupe) ? h.groupe : {}
  etat.groupe = { actif: groupe.actif === true, ...Object.fromEntries(CHAMPS_GROUPE.map((cle) => [cle, enTexte(groupe[cle])])) }
  return etat
}

/** ACAL792 — l'état d'une fenêtre : début/fin quand les heures se suivent, sinon les heures telles qu'enregistrées. */
function fenetreDepuis(f) {
  const heures = Array.isArray(f?.heures) ? [...f.heures].sort((a, b) => a - b) : []
  const suivies = heures.length > 0 && heures.every((h, i) => i === 0 || h === heures[i - 1] + 1)
  return {
    debut: suivies ? String(heures[0]) : '',
    fin: suivies ? String(heures[heures.length - 1] + 1) : '',
    soc: enTexte(f?.soc_cible_pct),
    brut: heures.length && !suivies ? heures : null,
  }
}

/** ACAL792 — « de 10 h à 14 h » (fin exclue) → `[10, 11, 12, 13]` ; une plage non lisible → `[]` (le serveur refuse, nommé). */
function heuresDeFenetre(f) {
  if (f.brut) return f.brut
  const debut = nombreOuNull(f.debut)
  const fin = nombreOuNull(f.fin)
  if (debut === null || fin === null || fin <= debut) return []
  return Array.from({ length: fin - debut }, (_, i) => debut + i)
}

const lireHeures = (texte) => String(texte).split(/[,;]/).map((t) => t.trim()).filter(Boolean).map(Number)

/** Le corps POSTÉ : `{batterie?, hors_reseau?}`, fusionné sur l'existant (clés inconnues conservées). */
export function corpsDeclaration(etat, entree) {
  const stockeB = estObjet(entree?.batterie) ? entree.batterie : null
  const batterie = { ...(stockeB ?? {}) }
  const pose = (cle, valeur) => {
    if (valeur !== null || cle in batterie) batterie[cle] = valeur
  }
  pose('strategie', texteOuNull(etat.strategie))
  pose('couplage', texteOuNull(etat.couplage))
  // ACAL1668 — la batterie choisie dans le stock ; vide = la ligne batterie du devis lié (rien n'est posté).
  pose('produit', nombreOuNull(etat.produit))
  for (const { cle, genre } of CHAMPS_BATTERIE) {
    pose(cle, genre === 'heures'
      ? (String(etat[cle]).trim() === '' ? null : lireHeures(etat[cle]))
      : nombreOuNull(etat[cle]))
  }
  // ACAL788 — appareils et durée (nombres, jamais du texte) ; la réserve en bloc est remplacée.
  const appareils = (etat.appareils ?? []).map((a) => ({
    nom: texteOuNull(a.nom),
    puissance_continue_kw: nombreOuNull(a.puissance_continue_kw),
    puissance_pointe_kw: nombreOuNull(a.puissance_pointe_kw),
    quantite: nombreOuNull(a.quantite),
  }))
  // ACAL1666 — ce qu'on ne voit plus n'agit plus : les champs d'une stratégie non retenue restent à
  // l'écran (rien n'est perdu) mais ne sont plus postés ; ceux déjà au stock sont remis à `null`.
  const secours = etat.strategie === 'backup'
  const decalage = etat.strategie === 'decalage'
  const pointe = etat.strategie === 'peak_shaving'
  const appareilsPostes = secours ? appareils : []
  pose('appareils', appareilsPostes.length ? appareilsPostes : null)
  pose('duree_secours_h', secours ? nombreOuNull(etat.duree_secours_h) : null)
  // ACAL799 — `batterie.coupures` : posé dès qu'une réponse est donnée (ou déjà au stock), jamais inventé.
  const coupures = Object.fromEntries(CHAMPS_COUPURES.map((cle) => [cle, nombreOuNull(etat.coupures?.[cle])]))
  pose('coupures', secours && Object.values(coupures).some((v) => v !== null) ? coupures : null)
  // ACAL792 — des fenêtres posées remplacent les deux listes d'heures (jamais les deux formes).
  const fenetres = decalage ? (etat.fenetres ?? { charge: [], decharge: [] }) : { charge: [], decharge: [] }
  if (fenetres.charge.length || fenetres.decharge.length) {
    const versCorps = (f) => ({ heures: heuresDeFenetre(f), soc_cible_pct: nombreOuNull(f.soc) })
    batterie.fenetres = { charge: fenetres.charge.map(versCorps), decharge: fenetres.decharge.map(versCorps) }
    batterie.heures_charge = null
    batterie.heures_decharge = null
  } else {
    pose('fenetres', null)
  }
  pose('part_effacable_pct', pointe ? nombreOuNull(etat.part_effacable_pct) : null)
  pose('plafond_effacable_kw', pointe ? nombreOuNull(etat.plafond_effacable_kw) : null)
  if (appareilsPostes.length) batterie.reserve_backup_kwh = null
  const stockeH = estObjet(entree?.hors_reseau) ? entree.hors_reseau : null
  const horsReseau = { ...(stockeH ?? {}) }
  const jours = nombreOuNull(etat.jours)
  if (etat.actif || stockeH) horsReseau.actif = Boolean(etat.actif)
  if (jours !== null || 'jours_autonomie' in horsReseau) horsReseau.jours_autonomie = jours
  // ACAL791 — jamais postés si aucun champ n'est rempli et qu'aucun seuil n'est enregistré.
  const seuils = Object.fromEntries(SEUILS_HORS_RESEAU.map((cle) => [cle, nombreOuNull(etat.seuils?.[cle])]))
  if (Object.values(seuils).some((v) => v !== null) || 'seuils' in horsReseau) horsReseau.seuils = seuils
  // ACAL803 — case cochée : le groupe et ses quatre nombres ; décochée : `{actif: false}` seulement s'il était au stock.
  if (etat.actif && etat.groupe?.actif) {
    horsReseau.groupe = { actif: true, ...Object.fromEntries(CHAMPS_GROUPE.map((cle) => [cle, nombreOuNull(etat.groupe[cle])])) }
  } else if ('groupe' in horsReseau) {
    horsReseau.groupe = { actif: false }
  }
  const corps = {}
  if (stockeB || Object.keys(batterie).length) corps.batterie = batterie
  if (stockeH || Object.keys(horsReseau).length) corps.hors_reseau = horsReseau
  return corps
}

/* ACAL1644 — LES REFUS DU SERVEUR, EN MOTS. Une seule fonction chemin → libellé : la clé technique
   (`batterie.appareils[0].puissance_continue_kw`) devient « Puissance en marche de l'appareil 1 »,
   `batterie.fenetres.charge[1]` « La 2e fenêtre de charge » ; un préfixe technique dans le message
   (« Batterie.appareils[0].puissance continue kw : … ») est retiré, et une valeur saisie ≤ 0 sur un
   champ strictement positif dit « saisissez un nombre positif ». */
const LIBELLES_APPAREIL = {
  nom: 'Nom', puissance_continue_kw: 'Puissance en marche', puissance_pointe_kw: 'Puissance au démarrage', quantite: 'Quantité',
}
// Hors réseau : le mot de la <label> affichée (`GroupeAppoint.jsx`, `SeuilsHorsReseau.jsx`) sans son unité, le même que le serveur.
const LIBELLES_SIMPLES = {
  'batterie.duree_secours_h': 'Durée de coupure à tenir',
  'batterie.appareils': 'Les appareils à tenir',
  'batterie.fenetres.charge': 'Fenêtres de charge',
  'batterie.fenetres.decharge': 'Fenêtres de décharge',
  'batterie.part_effacable_pct': 'Part effaçable',
  'batterie.plafond_effacable_kw': 'Puissance effaçable maximale',
  'hors_reseau.jours_autonomie': 'Jours d’autonomie',
  'hors_reseau.seuils.veille_pct': 'Mise en veille',
  'hors_reseau.seuils.entretien_pct': 'Recharge d’entretien',
  'hors_reseau.seuils.arret_pct': 'Arrêt complet',
  'hors_reseau.groupe.puissance_kw': 'Puissance du groupe',
  'hors_reseau.groupe.soc_demarrage_pct': 'Démarre à',
  'hors_reseau.groupe.soc_arret_pct': 'S’arrête à',
  'hors_reseau.groupe.heures_max_par_jour': 'Heures de marche maximum par jour',
  // Les trois questions de `SecoursBatterie.jsx` (QUESTIONS_COUPURES), sans l'aide entre parenthèses.
  'batterie.coupures': 'Les coupures de réseau',
  'batterie.coupures.nombre_par_an': 'Combien de coupures par an ?',
  'batterie.coupures.duree_h': 'De combien d’heures ?',
  'batterie.coupures.heure_debut': 'Vers quelle heure commencent-elles ?',
  ...Object.fromEntries(CHAMPS_BATTERIE.map((c) => [`batterie.${c.cle}`, c.libelle.replace(/\s*\(.*$/, '')])),
}
const CHAMPS_POSITIFS = /^(batterie\.appareils\[\d+\]\.(puissance_continue_kw|quantite)|batterie\.duree_secours_h|hors_reseau\.groupe\.puissance_kw)$/
const PREFIXE_TECHNIQUE = /^\s*(?:batterie|hors_reseau)[\w.[\]\s]*:\s*/i
const ordinal = (n) => (n === 1 ? '1re' : `${n}e`)

/** R41-27 — l'appareil par son nom saisi (« Frigo »), « l'appareil n° 2 » seulement sans nom : la même règle que le serveur (`refus_secours`). */
const appareilDit = (etat, index) => {
  const nom = String(etat?.appareils?.[index]?.nom ?? '').trim()
  return nom ? `« ${nom} »` : `l’appareil n° ${index + 1}`
}

export function libelleDuChemin(cle, etat) {
  const app = /^batterie\.appareils\[(\d+)\](?:\.(\w+))?$/.exec(cle)
  if (app) {
    const dit = appareilDit(etat, Number(app[1]))
    return app[2] && LIBELLES_APPAREIL[app[2]] ? `${LIBELLES_APPAREIL[app[2]]} de ${dit}` : `${dit.charAt(0).toUpperCase()}${dit.slice(1)}`
  }
  const fen = /^batterie\.fenetres\.(charge|decharge)\[(\d+)\]/.exec(cle)
  if (fen) return `La ${ordinal(Number(fen[2]) + 1)} fenêtre de ${fen[1] === 'charge' ? 'charge' : 'décharge'}`
  return LIBELLES_SIMPLES[cle] ?? null
}

// Une clé technique = un identifiant à lettres (`duree_h`, `fenetres.charge`, `charge[0]`) ; un décimal (1.5) ou une liste d'heures ([3]) n'en est pas une.
const TECHNIQUE = /[A-Za-z]\w*\.[A-Za-z]\w*|[A-Za-z]+_\w+|[A-Za-z]\[\d+\]/
const FENETRE_CITEE = /(la\s+)?fenêtre\s+«\s*(fenetres\.(?:charge|decharge)\[\d+\])\s*»/i
// « de « fenetres.charge[0] » » (sans le mot « fenêtre » devant) : le serveur cite la fenêtre par son chemin.
const CITATION_NUE = /(\s+de)?\s*«\s*(fenetres\.(?:charge|decharge)\[\d+\])\s*»/gi
// « « duree_h » : saisissez … » (nom de coupure en tête), « (reçu : « None ») » (champ laissé vide), « (« reserve_backup_kwh ») ».
const NOM_EN_TETE = /^\s*«\s*([a-z]+(?:_[a-z]+)+)\s*»\s*:\s*/i
const RECU_VIDE = /\s*\(reçu\s*:\s*«\s*None\s*»\)/g
const CLE_ENTRE_PARENTHESES = /\s*\(«\s*[a-z]+(?:_[a-z]+)+\s*»\)/gi
// « « Frigo » : … » / « L’appareil n° 1 : … » en tête d'une phrase d'appareil : le libellé dit déjà l'appareil, on ne le redit pas.
const NOM_APPAREIL_CITE = /^\s*(?:«[^»]*»|L’appareil n° \d+)\s*:\s*/
const PHRASE_GENERALE = 'Ce champ est refusé par le serveur : corrigez la saisie.'
// ACAL2062 — une raison SERVIE qui porte le nom technique d'une liste d'heures (« « heures_charge » doit être une liste
// d'heures entières… ») est dite en mots de métier ; la phrase générale ne reste qu'un repli sans raison lisible.
const HEURES = new Set(CHAMPS_BATTERIE.filter((c) => c.genre === 'heures').map((c) => `batterie.${c.cle}`))
const raisonEnMots = (cle, libelle) => {
  if (HEURES.has(cle)) return `les ${libelle.charAt(0).toLowerCase()}${libelle.slice(1)} vont de 0 à 23, séparées par des virgules.`
  // ACAL2062 (rejeu 15, restes) — « « coupures » doit être un objet {…} » : les trois réponses des coupures, dites en mots.
  if (cle === 'batterie.coupures') return 'trois réponses sont attendues, le nombre par an, la durée en heures et l’heure de début.'
  return null
}

/** « Libellé : phrase » ; un libellé-question de l'écran (« De combien d’heures ? ») garde sa question, la phrase suit. */
const joindre = (libelle, phrase) => (libelle.endsWith('?')
  ? `${libelle} ${phrase.charAt(0).toUpperCase()}${phrase.slice(1)}`
  : `${libelle} : ${phrase}`)

/** Les refus `{chemin: message}` du serveur → `{chemin: phrase en mots}` (les clés restent celles que les champs lisent).
 *  Un chemin cité dans la phrase (« fenetres.decharge[1] ») est dit en mots ; un chemin inconnu de la table ne sort jamais brut. */
export function refusEnMots(parChamp, etat) {
  return Object.fromEntries(Object.entries(parChamp).map(([cle, message]) => {
    const texte = String(message)
    const libelle = libelleDuChemin(cle, etat)
    let reste = texte.replace(PREFIXE_TECHNIQUE, '').replace(NOM_EN_TETE, (tout, nom) => (cle.endsWith(`.${nom}`) ? '' : tout)).replace(RECU_VIDE, '').replace(CLE_ENTRE_PARENTHESES, '')
    reste = reste.replace(FENETRE_CITEE, (_, __, chemin) => (libelleDuChemin(`batterie.${chemin}`) ?? 'la fenêtre'))
    reste = reste.replace(CITATION_NUE, (_, de, chemin) => {
      const cite = libelleDuChemin(`batterie.${chemin}`)
      if (!cite) return de ? ' de la fenêtre' : ' la fenêtre'
      // la fenêtre citée est celle du champ refusé : son nom est déjà en tête de phrase, on ne le redit pas
      if (de && cite === libelle) return ''
      return `${de ?? ''} ${cite.replace(/^La /, 'la ')}`
    })
    const technique = TECHNIQUE.test(reste)
    if (!libelle) return [cle, technique ? PHRASE_GENERALE : reste]
    if (!technique && reste.startsWith(libelle)) return [cle, reste]
    const app = /^batterie\.appareils\[(\d+)\]\.(\w+)$/.exec(cle)
    const brut = app ? etat?.appareils?.[Number(app[1])]?.[app[2]] : (cle === 'batterie.duree_secours_h' ? etat?.duree_secours_h : undefined)
    const saisi = nombreOuNull(brut)
    if (CHAMPS_POSITIFS.test(cle) && saisi !== null && saisi <= 0) return [cle, `${libelle} : saisissez un nombre positif`]
    if (technique) return [cle, joindre(libelle, (reste.trim() && raisonEnMots(cle, libelle)) || PHRASE_GENERALE)]
    return [cle, reste !== texte ? joindre(libelle, reste.replace(NOM_APPAREIL_CITE, '')) : texte]
  }))
}

/** ACAL1666 — la relecture rend la déclaration RANGÉE (seule la stratégie retenue est au stock) : les champs
 *  d'une autre stratégie, gardés à l'écran avant l'enregistrement, ne sont pas écrasés par la relecture. */
export function garderMasques(relu, avant) {
  if (!avant) return relu
  const garde = { ...relu }
  if (relu.strategie !== 'backup') {
    garde.appareils = avant.appareils
    garde.duree_secours_h = avant.duree_secours_h
    garde.coupures = avant.coupures
  }
  if (relu.strategie !== 'decalage') garde.fenetres = avant.fenetres
  if (relu.strategie !== 'peak_shaving') {
    garde.part_effacable_pct = avant.part_effacable_pct
    garde.plafond_effacable_kw = avant.plafond_effacable_kw
  }
  return garde
}

/** ACAL1667 — l'avertissement « groupe sous la veille » porté par la réponse de l'enregistrement (`avertissements`). */
export function avertissementsDeclaration(reponse) {
  const liste = reponse?.data?.avertissements
  return Array.isArray(liste) ? liste.filter((a) => /groupe démarre sous le seuil de veille/.test(String(a))) : []
}

/** ACAL1644 — une fenêtre dont la fin ne suit pas le début est refusée ICI, en mots, sous « À » : le serveur n'est pas appelé. */
export function refusLocalDeFenetres(etat) {
  const refus = {}
  if (etat?.strategie !== 'decalage') return refus
  for (const sorte of ['charge', 'decharge']) {
    ;(etat.fenetres?.[sorte] ?? []).forEach((f, rang) => {
      const debut = nombreOuNull(f.debut)
      const fin = nombreOuNull(f.fin)
      if (!f.brut && debut !== null && fin !== null && fin <= debut) {
        const cle = `batterie.fenetres.${sorte}[${rang}].fin`
        refus[cle] = `${libelleDuChemin(cle)} : l’heure de fin doit suivre l’heure de début.`
      }
    })
  }
  return refus
}

/** ACAL1644 — le bandeau nomme le ou les champs refusés, en mots. */
export function bandeauRefus(parChamp, etat) {
  const noms = [...new Set(Object.keys(parChamp).map((cle) => libelleDuChemin(cle, etat)).filter(Boolean).map((n) => n.replace(/\s*\?$/, '')))]
  return noms.length
    ? `Déclaration non enregistrée : à corriger — ${noms.join(', ')}.`
    : 'Déclaration non enregistrée : un champ est refusé, il est signalé en rouge.'
}
