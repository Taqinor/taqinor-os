// ENF22 — helpers extraits de SaisiesElectriques.jsx (react-refresh/only-export-components) : le fichier composant n'exporte plus que des composants.
import { nombreOuNull, texteOuNull } from './entreeElectrique'

/** Les champs à nombre ou texte simple, à plat dans l'entrée. `groupe` ordonne l'écran. */
export const CHAMPS = [
  { cle: 'temperature_min_c', libelle: 'Température minimale du site', unite: '°C', genre: 'nombre', groupe: 'Site' },
  { cle: 'temperature_max_c', libelle: 'Température maximale du site', unite: '°C', genre: 'nombre', groupe: 'Site' },
  { cle: 'dc_m', libelle: 'Longueur de liaison DC', unite: 'm', genre: 'nombre', groupe: 'Liaisons' },
  { cle: 'ac_m', libelle: 'Longueur de liaison AC', unite: 'm', genre: 'nombre', groupe: 'Liaisons' },
  { cle: 'descente_m', libelle: 'Descente de toiture', unite: 'm', genre: 'nombre', groupe: 'Liaisons', dans: 'cheminement' },
  { cle: 'coffret_vers_onduleur_m', libelle: 'Coffret vers onduleur', unite: 'm', genre: 'nombre', groupe: 'Liaisons', dans: 'cheminement' },
  { cle: 'onduleur_vers_tgbt_m', libelle: 'Onduleur vers TGBT', unite: 'm', genre: 'nombre', groupe: 'Liaisons', dans: 'cheminement' },
  { cle: 'phases', libelle: 'Phases du branchement', unite: '1 ou 3', genre: 'nombre', groupe: 'Réseau' },
  { cle: 'regime', libelle: 'Régime de neutre', unite: 'TT, TN ou IT', genre: 'texte', groupe: 'Réseau' },
  { cle: 'plafond_kwc_par_onduleur', libelle: 'Plafond de kWc par onduleur', unite: 'kWc', genre: 'nombre', groupe: 'Options' },
  { cle: 'longueur_chaine_forcee', libelle: 'Longueur de chaîne imposée', unite: 'modules', genre: 'nombre', groupe: 'Options' },
  { cle: 'zone_keraunique', libelle: 'Zone kéraunique', unite: '', genre: 'booleen', groupe: 'Options' },
  { cle: 'inclure_prise_terre', libelle: 'Inclure la prise de terre', unite: '', genre: 'booleen', groupe: 'Options' },
]

/** L'exigence du marché : un objet `{ratio_dc_ac_max, ratio_dc_ac_alerte, reference}`. */
export const EXIGENCE = [
  { cle: 'ratio_dc_ac_max', libelle: 'Ratio DC/AC maximal imposé', genre: 'nombre' },
  { cle: 'ratio_dc_ac_alerte', libelle: 'Seuil d’alerte DC/AC', genre: 'nombre' },
  { cle: 'reference', libelle: 'Référence du cahier des charges', genre: 'texte' },
]

/** Les trois grandeurs sourcées du transformateur. */
export const GRANDEURS = [
  { cle: 'perte_a_vide_kw', libelle: 'Perte à vide', unite: 'kW' },
  { cle: 'perte_en_charge_kw_nominale', libelle: 'Perte en charge nominale', unite: 'kW' },
  { cle: 'puissance_nominale_kw', libelle: 'Puissance nominale', unite: 'kW' },
]

const enTexte = (v) => (v === null || v === undefined ? '' : String(v))

const BOOL_VERS_TEXTE = (v) => (v === true ? 'oui' : v === false ? 'non' : '')

const TEXTE_VERS_BOOL = (t) => (t === 'oui' ? true : t === 'non' ? false : null)

const estObjet = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

/** L'entrée stockée (GET) → l'état du formulaire, en chaînes : rien n'est inventé. */
export function depuisEntree(entree) {
  const e = entree ?? {}
  const saisie = { exigence: {}, transformateur: { declare: '' } }
  for (const { cle, genre, dans } of CHAMPS) {
    const brut = dans ? (estObjet(e[dans]) ? e[dans][cle] : null) : e[cle]
    saisie[cle] = genre === 'booleen' ? BOOL_VERS_TEXTE(brut) : enTexte(brut)
  }
  for (const { cle } of EXIGENCE) saisie.exigence[cle] = enTexte(estObjet(e.exigence_marche) ? e.exigence_marche[cle] : null)
  const t = estObjet(e.transformateur) ? e.transformateur : {}
  saisie.transformateur.declare = BOOL_VERS_TEXTE(t.declare)
  for (const { cle } of GRANDEURS) {
    const g = estObjet(t[cle]) ? t[cle] : {}
    saisie.transformateur[cle] = { valeur: enTexte(g.valeur), source: enTexte(g.source), reference: enTexte(g.reference) }
  }
  return saisie
}

const valeurPosee = (genre, texte) => {
  if (genre === 'booleen') return TEXTE_VERS_BOOL(texte)
  return genre === 'nombre' ? nombreOuNull(texte) : texteOuNull(texte)
}

/** Le bloc `cheminement` : fusionné sur l'existant, une clé vide et absente n'est pas créée. */
function cheminementPoste(saisie, entree) {
  const existant = estObjet(entree?.cheminement) ? entree.cheminement : null
  const champs = CHAMPS.filter((c) => c.dans === 'cheminement')
  const saisies = champs.filter((c) => String(saisie[c.cle] ?? '').trim() !== '')
  if (!existant && saisies.length === 0) return undefined
  const bloc = { ...(existant ?? {}) }
  for (const { cle } of champs) {
    const v = nombreOuNull(saisie[cle])
    if (v !== null || cle in bloc) bloc[cle] = v
  }
  return bloc
}

function exigencePosee(saisie, entree) {
  const existant = estObjet(entree?.exigence_marche) ? entree.exigence_marche : null
  const remplis = EXIGENCE.filter((c) => String(saisie.exigence[c.cle] ?? '').trim() !== '')
  if (remplis.length === 0) return existant ? null : undefined
  const bloc = { ...(existant ?? {}) }
  for (const { cle, genre } of EXIGENCE) {
    const v = valeurPosee(genre, saisie.exigence[cle])
    if (v !== null || cle in bloc) bloc[cle] = v
  }
  return bloc
}

function transformateurPoste(saisie, entree) {
  const t = saisie.transformateur
  const stocke = estObjet(entree?.transformateur) ? entree.transformateur : {}
  const rempli = GRANDEURS.some(({ cle }) => String(t[cle].valeur).trim() !== '' || String(t[cle].source).trim() !== '')
  if (t.declare === '' && !rempli) return undefined
  const bloc = { declare: TEXTE_VERS_BOOL(t.declare) ?? false }
  for (const { cle } of GRANDEURS) {
    const g = t[cle]
    const saisi = String(g.valeur).trim() !== '' || String(g.source).trim() !== '' || String(g.reference).trim() !== ''
    if (!saisi) {
      if (cle in stocke) bloc[cle] = null
      continue
    }
    const grandeur = { valeur: nombreOuNull(g.valeur), source: texteOuNull(g.source) }
    const reference = texteOuNull(g.reference)
    if (reference !== null || (estObjet(stocke[cle]) && 'reference' in stocke[cle])) grandeur.reference = reference
    bloc[cle] = grandeur
  }
  return bloc
}

/**
 * Le corps POSTÉ : les champs du formulaire seulement (la fusion par clé du serveur laisse
 * les autres intacts). Un champ vidé vaut `null`, jamais `0` ; une clé jamais saisie et
 * absente du stock n'est pas inventée — `entree` est l'entrée relue, qui sert de repère.
 */
export function corpsDeSaisie(saisie, entree) {
  const corps = {}
  for (const { cle, genre, dans } of CHAMPS) {
    if (dans) continue
    const v = valeurPosee(genre, saisie[cle])
    // Une valeur stockée que le formulaire ne sait pas lire (booléen attendu, autre chose
    // servi) n'est jamais écrasée par un « non précisé » : la clé n'est pas renvoyée.
    const illisible = genre === 'booleen' && v === null && entree != null
      && entree[cle] !== null && entree[cle] !== undefined && typeof entree[cle] !== 'boolean'
    if (illisible) continue
    if (v !== null || entree == null || cle in entree) corps[cle] = v
  }
  const cheminement = cheminementPoste(saisie, entree)
  if (cheminement !== undefined) corps.cheminement = cheminement
  const exigence = exigencePosee(saisie, entree)
  if (exigence !== undefined) corps.exigence_marche = exigence
  const transformateur = transformateurPoste(saisie, entree)
  if (transformateur !== undefined) corps.transformateur = transformateur
  return corps
}

/**
 * R105-7 — le corps réellement POSTÉ : les seules clés que l'utilisateur a changées depuis la lecture. La fusion du
 * serveur se fait par clé de premier niveau : une clé non envoyée garde la valeur enregistrée, même changée ailleurs.
 */
export function corpsModifie(saisie, entree) {
  const lu = corpsDeSaisie(depuisEntree(entree), entree)
  return Object.fromEntries(Object.entries(corpsDeSaisie(saisie, entree))
    .filter(([cle, valeur]) => JSON.stringify(valeur) !== JSON.stringify(lu[cle])))
}

/**
 * R105-1 — ce qui peut partir au DÉPART d'un champ : le corps modifié sans les saisies à moitié faites, que le serveur
 * refuserait en pleine frappe (une température sans l'autre, une grandeur du transformateur sans sa source). `attente` dit
 * ce qui manque. Le bouton « Enregistrer », lui, envoie tout : le serveur juge.
 */
export function corpsAuDepart(saisie, entree) {
  const corps = corpsModifie(saisie, entree)
  const attente = []
  const [min, max] = ['temperature_min_c', 'temperature_max_c']
  if ((min in corps || max in corps) && (nombreOuNull(saisie[min]) === null) !== (nombreOuNull(saisie[max]) === null)) {
    delete corps[min]
    delete corps[max]
    attente.push('saisissez les deux températures')
  }
  const partielle = (g) => Boolean(g) && (g.valeur === null || g.source === null)
  if (corps.transformateur && GRANDEURS.some(({ cle }) => partielle(corps.transformateur[cle]))) {
    delete corps.transformateur
    attente.push('donnez la valeur et la source de chaque grandeur du transformateur')
  }
  return { corps, attente: attente.length ? `Pas encore enregistré : ${attente.join(' ; ')}.` : '' }
}

const avecUnite = ({ libelle, unite }) => (unite ? `${libelle} (${unite})` : libelle)

/** Le libellé de chaque valeur du formulaire, par son chemin dans la saisie. */
const LIBELLES = new Map([
  ...CHAMPS.map((c) => [c.cle, avecUnite(c)]),
  ...EXIGENCE.map((c) => [`exigence.${c.cle}`, c.libelle]),
  ['transformateur.declare', 'Un transformateur est déclaré'],
  ...GRANDEURS.flatMap((g) => [
    [`transformateur.${g.cle}.valeur`, avecUnite(g)],
    [`transformateur.${g.cle}.source`, `${g.libelle} : source`],
    [`transformateur.${g.cle}.reference`, `${g.libelle} : référence`],
  ]),
])

const memeValeur = (a, b) => {
  const [x, y] = [String(a ?? '').trim(), String(b ?? '').trim()]
  return x === y || (x !== '' && y !== '' && Number(x) === Number(y))
}

/**
 * R105-7 — la saisie de l'écran posée sur une entrée RELUE. `entreeBase` est l'entrée d'où la saisie est partie : une
 * valeur non touchée ici prend la valeur relue, une valeur touchée ici est gardée. `conflits` = les valeurs changées des
 * DEUX côtés, différemment (`{chemin, libelle, enregistre, saisi}`) : c'est à l'utilisateur de choisir, jamais à l'écran.
 */
export function rapprocher(entreeBase, saisie, entreeLue) {
  const conflits = []
  const fusionner = (base, ici, lue, chemin) => {
    if (estObjet(ici)) {
      return Object.fromEntries(Object.keys(ici).map((cle) => (
        [cle, fusionner(base?.[cle], ici[cle], lue?.[cle], chemin ? `${chemin}.${cle}` : cle)])))
    }
    if (memeValeur(ici, base)) return lue
    if (!memeValeur(lue, base) && !memeValeur(lue, ici)) {
      conflits.push({ chemin, libelle: LIBELLES.get(chemin) ?? 'Réglage', enregistre: lue, saisi: ici })
    }
    return ici
  }
  return { saisie: fusionner(depuisEntree(entreeBase), saisie, depuisEntree(entreeLue), ''), conflits }
}

/* ACAL974 — la proposition de températures lue sur `temperatures` de `evaluer-electrique/` (le
   serveur reste la seule règle : `temperatures_site`). `null` quand une saisie est enregistrée
   ou que rien n'a été servi ; `{ etat: 'non_etablie' }` quand le noyau est en repli (`source`
   nul ou `mention` non vide) ; `{ etat: 'proposee', froid, chaud, detail }` pour un TMY établi. */
const SOURCE_TMY_NOCT = 'TMY + NOCT fiche' // `SOURCE_TMY_NOCT` de services/electrique.py

export function propositionTemperatures(temperatures, entree) {
  const e = entree ?? {}
  if (e.temperature_min_c != null || e.temperature_max_c != null) return null
  if (!estObjet(temperatures)) return null
  const { froid_c: froid, chaud_c: chaud, source, mention, detail } = temperatures
  const lisible = Number.isFinite(froid) && Number.isFinite(chaud)
  // ACAL1549 — `source` est une liste fermée : `tmy` (chaud de repli, avec mention) ou `TMY + NOCT fiche` (chaud
  // calculé d'après le NOCT de la fiche, sans mention) — les deux sont proposés dès qu'aucune mention ne les dément.
  const noct = source === SOURCE_TMY_NOCT
  if ((source !== 'tmy' && !noct) || mention || !lisible) return { etat: 'non_etablie' }
  return { etat: 'proposee', froid, chaud, detail: detail || '', noct }
}

/** Un nombre à la française, signe moins typographique. */
export const nombreFr = (n) => String(n).replace('-', '−').replace('.', ',')
