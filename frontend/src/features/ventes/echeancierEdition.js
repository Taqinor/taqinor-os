// QJR624 (D-QJR5-10) — l'échéancier d'un devis (acompte / matériel / solde)
// tel que l'Édition complète l'édite et que le dialogue PDF y écrit l'acompte
// personnalisé. La forme serveur est celle de `serializers.validate_echeancier`
// (`[{libelle, type, unite, pct_or_montant}]`, unité pct | montant — QJR21) ;
// la dernière tranche vaut le RESTE côté serveur (`utils/echeancier.next_tranche`).

export const UNITE_PCT = 'pct'
export const UNITE_MONTANT = 'montant'

const LIBELLES = [
  ['Acompte', 'acompte'],
  ['Livraison du matériel', 'materiel'],
  ['Solde', 'solde'],
]

export const LIBELLE_SOLDE_AGRICOLE = 'Solde après récolte'

const MOTS_MONTANT = new Set(['montant', 'mad', 'dh', 'dhs', 'amount', 'fixe'])

function nombre(v) {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}

function arrondi2(n) {
  return Math.round(n * 100) / 100
}

// CIQ225 — jalons proposables (mêmes clés que `company_settings.LIBELLES_JALONS`).
export const JALONS_PROPOSES = [
  ['commande', 'Commande'],
  ['livraison_materiel', 'Livraison du matériel'],
  ['mise_en_service', 'Mise en service'],
  ['reception_definitive', 'Réception définitive'],
]
const JALONS_HISTORIQUES = new Set(LIBELLES.map(([, type]) => type))

/** Une ligne de saisie vierge (tous les champs facultatifs vides). */
export function trancheVierge(libelle, type, valeur = '') {
  return {
    libelle, type, unite: UNITE_PCT, valeur: String(valeur), date_prevue: '',
    delai_reglement_jours: '', semaines_indicatives: '',
    ...(type && !JALONS_HISTORIQUES.has(type) ? { jalon: type } : {}),
  }
}

/** Échéancier par défaut (saisie) d'un mode : les JALONS et pourcentages
 *  EFFECTIFS servis par le profil société (`payment_terms_effectifs`,
 *  `{mode: [{jalon, libelle, pct}]}`) — aucun pourcentage n'est écrit ici.
 *  Sans profil chargé, les libellés historiques s'affichent à valeur vide. */
export function saisieParDefaut(mode, effectifs) {
  const jalons = effectifs?.[mode] || effectifs?.residentiel
  const lignes = Array.isArray(jalons) && jalons.length
    ? jalons.map(j => [j.libelle || j.jalon, j.jalon, j.pct])
    : LIBELLES.map(([libelle, type]) => [libelle, type, ''])
  return lignes.map(([libelle, type, pct]) => ({
    ...trancheVierge(libelle, type, pct ?? ''),
    // AGR220 — en agricole, le solde se règle après la récolte (modifiable).
    ...(mode === 'agricole' && type === 'solde'
      ? { libelle: LIBELLE_SOLDE_AGRICOLE } : {}),
  }))
}

/** `Devis.echeancier` (serveur) → lignes de saisie, ou `null` (aucun
 *  échéancier propre : le devis suit celui de la société). */
export function echeancierVersSaisie(echeancier) {
  if (!Array.isArray(echeancier) || echeancier.length === 0) return null
  return echeancier.map((t, i) => {
    const declaree = String(t?.unite ?? '').trim().toLowerCase()
    const valeur = nombre(t?.pct_or_montant)
    const unite = MOTS_MONTANT.has(declaree) ? UNITE_MONTANT
      : declaree ? UNITE_PCT
        : (valeur > 100 ? UNITE_MONTANT : UNITE_PCT)
    const libelle = t?.libelle || LIBELLES[i]?.[0] || `Tranche ${i + 1}`
    const type = t?.type && !MOTS_MONTANT.has(String(t.type).toLowerCase())
      ? t.type : (LIBELLES[i]?.[1] || '')
    return {
      libelle, type, unite,
      // AGNR60 — entrée serveur d'origine + valeurs de repli inventées pour
      // l'affichage : `saisieVersEcheancier` les renvoie sans perte.
      _origine: t, _invente: { libelle, type },
      valeur: String(t?.pct_or_montant ?? ''),
      // AGR220 — date facultative (AAAA-MM-JJ) relue telle que le serveur la sert.
      date_prevue: typeof t?.date_prevue === 'string' ? t.date_prevue : '',
      // CIQ225 — jalon, délai de règlement et semaines indicatives (facultatifs).
      delai_reglement_jours: t?.delai_reglement_jours ?? '',
      semaines_indicatives: t?.semaines_indicatives ?? '',
      ...(t?.jalon ? { jalon: t.jalon } : {}),
      ...(t?.payeur ? { payeur: t.payeur } : {}),
    }
  })
}

/** Lignes de saisie → `Devis.echeancier` (serveur). `null` → `[]` (retour à
 *  l'échéancier de la société). */
export function saisieVersEcheancier(saisie) {
  if (!Array.isArray(saisie)) return []
  return saisie.map((t) => {
    // AGNR60 — repart de l'entrée serveur : clés non éditées conservées telles
    // quelles ; libellé / type / unité inventés pour l'affichage non réécrits.
    const o = t._origine && typeof t._origine === 'object' ? t._origine : {}
    const inv = t._invente || {}
    const tranche = { ...o }
    const unite = t.unite === UNITE_MONTANT ? UNITE_MONTANT : UNITE_PCT
    if (o.libelle !== undefined || t.libelle !== inv.libelle) tranche.libelle = t.libelle
    if (o.type !== undefined || t.type !== inv.type) tranche.type = t.type
    tranche.unite = unite
    if (!(nombre(o.pct_or_montant) === nombre(t.valeur) && 'pct_or_montant' in o)) {
      tranche.pct_or_montant = nombre(t.valeur)
    }
    for (const cle of ['date_prevue', 'jalon', 'payeur', 'delai_reglement_jours',
      'semaines_indicatives']) delete tranche[cle]
    // AGR220 — `date_prevue` seulement si saisie (le serveur l'omet quand null :
    // enregistrer sans toucher redonne l'échéancier serveur à l'identique).
    const d = String(t.date_prevue ?? '').trim()
    if (d) tranche.date_prevue = d
    // CIQ225 — champs facultatifs : clé absente tant qu'ils sont vides.
    if (t.jalon) tranche.jalon = t.jalon
    if (t.payeur) tranche.payeur = t.payeur
    for (const cle of ['delai_reglement_jours', 'semaines_indicatives']) {
      const brut = String(t[cle] ?? '').trim()
      if (brut !== '') tranche[cle] = nombre(brut)
    }
    return tranche
  })
}

/** Somme des pourcentages quand toutes les tranches sont en %, sinon `null`. */
export function sommePourcentages(saisie) {
  if (!Array.isArray(saisie) || saisie.some(t => t.unite !== UNITE_PCT)) return null
  return arrondi2(saisie.reduce((s, t) => s + nombre(t.valeur), 0))
}

const pctFr = (n) => String(Math.round(n * 10) / 10).replace('.', ',')

/** D1 — la DERNIÈRE tranche, en MAD et telle que le serveur l'a posée, vaut
 *  le reste : il la recalcule au nouveau total (`echeancier_au_reste`). */
function derniereEstLeReste(saisie) {
  const t = saisie[saisie.length - 1]
  const o = t._origine
  return saisie.length > 1 && t.unite === UNITE_MONTANT && !!o
    && MOTS_MONTANT.has(String(o.unite ?? '').trim().toLowerCase())
    && nombre(o.pct_or_montant) === nombre(t.valeur)
}

/** AGNR37 — la raison (phrase) qui interdit d'enregistrer cette saisie, ou
 *  `null` : tranche vide ; tout en % dont Σ ≠ 100 (tolérance 0,01, comme
 *  `valider_echeancier`) ; une tranche en MAD : Σ convertie en % du TTC ≠ 100
 *  (sans TTC connu, aucune conversion n'est inventée). Dernière tranche = reste
 *  posé par le serveur : seules les autres sont jugées (elles tiennent dans le
 *  TTC), un prix qui change ne bloque donc pas l'enregistrement. */
export function erreurEcheancier(saisie, totalTtc) {
  if (!Array.isArray(saisie) || !saisie.length) return null
  const vide = saisie.findIndex(t => String(t.valeur ?? '').trim() === '')
  if (vide >= 0) return `Tranche ${vide + 1} vide — saisissez un pourcentage ou un montant.`
  const total = nombre(totalTtc)
  const enMontant = saisie.some(t => t.unite === UNITE_MONTANT)
  if (enMontant && total <= 0) return null
  const reste = enMontant && derniereEstLeReste(saisie)
  const somme = enMontant
    ? (reste ? saisie.slice(0, -1) : saisie).reduce((s, t) => s + (t.unite === UNITE_MONTANT
      ? (nombre(t.valeur) / total) * 100 : nombre(t.valeur)), 0)
    : sommePourcentages(saisie)
  if (Math.abs(somme - 100) <= 0.01 || (reste && somme < 100)) return null
  return `Total des tranches : ${pctFr(somme)} %${enMontant ? ' du TTC' : ''} — il doit faire 100 %.`
}

/** L'« acompte personnalisé » du dialogue PDF écrit dans l'échéancier : la
 *  première tranche devient `montant` MAD ; sur un échéancier à trois
 *  tranches en %, le matériel absorbe l'écart (le solde garde son %), comme
 *  l'ancien mode « personnalisé » du rendu. */
export function echeancierAvecAcompte(echeancier, montant, totalTtc, mode, effectifs) {
  const base = echeancierVersSaisie(echeancier) || saisieParDefaut(mode, effectifs)
  const acompte = Math.max(0, nombre(montant))
  const saisie = base.map(t => ({ ...t }))
  saisie[0] = { ...saisie[0], unite: UNITE_MONTANT, valeur: String(acompte) }
  const total = nombre(totalTtc)
  if (saisie.length === 3 && total > 0
      && saisie[1].unite === UNITE_PCT && saisie[2].unite === UNITE_PCT) {
    const pctAcompte = (acompte / total) * 100
    const pctSolde = nombre(saisie[2].valeur)
    saisie[1] = { ...saisie[1],
                  valeur: String(Math.max(0, arrondi2(100 - pctSolde - pctAcompte))) }
  } else if (saisie.length >= 2 && saisie.length !== 3 && total > 0) {
    // AGNR51 — 2, 4 jalons ou plus : la DERNIÈRE tranche devient le reste en MAD
    // (Σ = TTC, règle AGNR49) ; reste négatif ⇒ rien d'inventé, `erreurEcheancier` le nomme.
    const milieu = saisie.slice(1, -1).reduce((s, t) => s + (t.unite === UNITE_MONTANT
      ? nombre(t.valeur) : (nombre(t.valeur) / 100) * total), 0)
    const reste = arrondi2(total - acompte - milieu)
    if (reste >= 0) {
      saisie[saisie.length - 1] = { ...saisie[saisie.length - 1],
                                    unite: UNITE_MONTANT, valeur: String(reste) }
    }
  }
  return saisieVersEcheancier(saisie)
}

// ── CIQ226 — conditions contractuelles déclarées (contrat
// `devis_replace_lines_entete.json`, `regles_ciq200`) : retenue de garantie,
// pénalités de retard, caution, organisme financeur, référence de commande.
// TOUT est facultatif et RIEN n'est pré-rempli (D-CIQ-14) : état d'écran en
// texte tel que tapé ⇄ clés de l'en-tête.
export const CONDITIONS_VIDES = Object.freeze({
  retenue: false, retenueTaux: '',
  penaliteTaux: '', penalitePlafond: '',
  cautionNature: '', cautionMontant: '', cautionPlafond: '',
  tiersPayeur: '', referenceCommande: '',
})

const vide = (v) => v === null || v === undefined || String(v).trim() === ''
const nombreOuNull = (v) => (vide(v) ? null : nombre(v))
const texte = (v) => (v === null || v === undefined ? '' : String(v))

/** Le devis servi → l'état d'écran des conditions. */
export function conditionsDepuisDevis(devis) {
  const d = devis || {}
  const r = d.retenue_garantie
  const p = d.penalites_retard_livraison
  const c = d.caution
  return {
    retenue: Boolean(r), retenueTaux: texte(r?.taux_pct),
    penaliteTaux: texte(p?.taux_pct_par_semaine), penalitePlafond: texte(p?.plafond_pct),
    cautionNature: texte(c?.nature), cautionMontant: texte(c?.montant_ou_pct),
    cautionPlafond: texte(c?.plafond),
    tiersPayeur: texte(d.tiers_payeur), referenceCommande: texte(d.reference_commande_client),
  }
}

/** L'état d'écran → les clés de l'en-tête (`null` = absente, jamais un défaut). */
export function conditionsVersEntete(cond) {
  const c = { ...CONDITIONS_VIDES, ...(cond || {}) }
  const penalites = vide(c.penaliteTaux) && vide(c.penalitePlafond) ? null : {
    taux_pct_par_semaine: nombreOuNull(c.penaliteTaux),
    plafond_pct: nombreOuNull(c.penalitePlafond),
  }
  return {
    retenue_garantie: c.retenue
      ? { taux_pct: nombreOuNull(c.retenueTaux), liberation: 'reception_definitive' } : null,
    penalites_retard_livraison: penalites,
    caution: vide(c.cautionNature) && vide(c.cautionMontant) && vide(c.cautionPlafond) ? null : {
      nature: texte(c.cautionNature).trim(),
      montant_ou_pct: nombreOuNull(c.cautionMontant),
      plafond: nombreOuNull(c.cautionPlafond),
    },
    tiers_payeur: vide(c.tiersPayeur) ? null : Number(c.tiersPayeur),
    reference_commande_client: texte(c.referenceCommande).trim(),
  }
}

/**
 * Les erreurs de saisie des conditions, nommées par champ (sous le champ) :
 * pénalités = taux ET plafond, ou rien. Aucun nombre n'est corrigé.
 */
export function erreursConditions(cond) {
  const c = { ...CONDITIONS_VIDES, ...(cond || {}) }
  const out = {}
  if (!vide(c.penaliteTaux) && vide(c.penalitePlafond)) {
    out.penalitePlafond = 'Pénalités de retard : le plafond est obligatoire avec le taux par semaine.'
  }
  if (vide(c.penaliteTaux) && !vide(c.penalitePlafond)) {
    out.penaliteTaux = 'Pénalités de retard : le taux par semaine est obligatoire avec le plafond.'
  }
  if (c.retenue && vide(c.retenueTaux)) {
    out.retenueTaux = 'Retenue de garantie : saisissez le taux demandé par le client.'
  }
  return out
}

export const LIBELLE_TRANCHE_FINANCEUR = "Règlement par l'organisme financeur à la réception signée"

/**
 * « Échéancier organisme financeur » : l'acompte du CLIENT (saisi, en %) à la
 * commande, le reste payé par l'organisme financeur à la réception signée.
 * Le reste est la seule valeur dérivée : 100 − acompte saisi.
 */
export function echeancierFinanceur(acomptePct) {
  const acompte = nombre(acomptePct)
  return [
    { ...trancheVierge('Acompte client à la commande', 'acompte', String(acompte)),
      jalon: 'commande', payeur: 'client' },
    { ...trancheVierge(LIBELLE_TRANCHE_FINANCEUR, 'solde', String(arrondi2(100 - acompte))),
      jalon: 'reception_financeur', payeur: 'tiers' },
  ]
}
