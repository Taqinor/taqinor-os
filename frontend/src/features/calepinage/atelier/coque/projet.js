import { formatNumber } from '../../../../lib/format'

/* Coque — les textes du bandeau du projet, lus sur le contexte servi (jamais inventés). */

/** T4-B4-009 — LE nom du projet, de l'ouverture à la fin : le titre servi du calepinage (+ la ville servie quand il
    ne la dit pas) — celui du cartouche du schéma, de « Montrer au client » et du plan PDF, et la forme de la maquette
    (« Villa Bennani — Casablanca »). Tant que le contexte n'est pas lu : rien (jamais « Calepinage N » remplacé ensuite). */
export function titreProjet({ devisId, devisReference, calepinageTitre, calepinageId, contexte }) {
  if (devisId) return `Devis ${devisReference || devisId}`
  if (calepinageId && contexte == null) return ''
  const titre = calepinageTitre || `Calepinage ${calepinageId || '—'}`
  const ville = (contexte?.calepinage?.client_ville ?? '').trim()
  return ville && !titre.includes(ville) ? `${titre} — ${ville}` : titre
}

/** La ligne sous le nom : rattachement + facture du lead, seulement si servis. */
export function sousTitreProjet({ devisId, devisLabel, contexte }) {
  if (devisId) return devisLabel || ''
  const cal = contexte?.calepinage ?? {}
  const facture = Number(contexte?.consommation_lead?.facture_mensuelle_mad)
  // Jamais un mot seul : le rattachement n'est dit qu'avec la facture servie, sinon le client servi, sinon rien.
  if (facture > 0) {
    const rattachement = cal.lead != null ? 'Lead' : (cal.client != null ? 'Client' : null)
    return [rattachement, `facture ${formatNumber(facture, { locale: 'fr' })} MAD / mois`].filter(Boolean).join(' · ')
  }
  return (cal.devis_lie?.client_nom ?? '').trim()
}

/* H1 (tour 3, repris par ACAL1730) — la ligne sous le nom dit la pose, lue sur le résultat SERVI (`resultat/` :
   `pose`, `electrique.onduleurs`) — la même source que « Ce qui est déjà sûr » : « 12 panneaux · 6,96 kWc · 1 onduleur
   6 kW », À TOUTE ÉTAPE et dans les deux modes (la facture du lead vit dans la carte de cible). Rien de servi :
   `''` (la ligne lead + facture reste). L'onduleur n'est dit que s'il est servi — et jamais pour un lead de POMPAGE
   (`pompage`, lu par l'appelant sur `estAtelierPompage`) : un devis de pompage n'a ni onduleur ni batterie
   (invariant `DOC_POMPAGE_SANS_ONDULEUR_BATTERIE`), l'en-tête ne contredit pas la carte « sans onduleur ni batterie ». */

export function texteOnduleurs(onduleurs) {
  const lignes = (Array.isArray(onduleurs) ? onduleurs : [])
    .filter((o) => Number(o?.nombre) > 0 && Number(o?.taille_kw) > 0)
    .map((o) => `${o.nombre} onduleur${o.nombre > 1 ? 's' : ''} ${formatNumber(o.taille_kw, { locale: 'fr' })} kW`)
  return lignes.join(' + ')
}

/** Lot 90 (B68) — l'onduleur que l'étape Résultats nomme est celui de l'étape Électrique (`electrique.onduleurs[].reference`,
    servi) ; les phrases de la CONCEPTION (`conception.designations`) sont écrites pour l'onduleur avec lequel elle a été calculée.
    Conception en recalcul : ses phrases se taisent, l'attente est dite. Phrase qui cite un AUTRE onduleur que l'actuel : elle est
    tue, et l'écart est dit avec le nom actuel (servi « Marque Nom », la phrase ne cite que le nom). Sans onduleur servi, rien ne prouve l'écart : les phrases restent. */
const CITE_ONDULEUR = /^(?:Onduleur désigné à la main|Le matériel désigné) « (.+?) »/
export const DESIGNATIONS_EN_RECALCUL = 'Matériel changé : la conception se recalcule, ce qu’elle en dit s’affichera ici.'
export function designationsCourantes(conception, onduleurs) {
  const phrases = conception?.designations ?? []
  if (conception?.en_recalcul === true) return { phrases: [], note: phrases.length > 0 ? DESIGNATIONS_EN_RECALCUL : null }
  const noms = (Array.isArray(onduleurs) ? onduleurs : []).map((o) => o?.reference).filter(Boolean)
  const justes = phrases.filter((p) => { const cite = CITE_ONDULEUR.exec(p)?.[1]; return !cite || !noms.length || noms.some((n) => n.endsWith(cite)) })
  return { phrases: justes, note: justes.length === phrases.length ? null
    : `Onduleur choisi à l’étape Électrique : « ${noms.join(' », « ')} ». La conception a été calculée avec un autre onduleur.` }
}

/* Lot 69 (couple-suite) — les verdicts servis qui jugent le COUPLE panneaux / onduleur (les codes de
   `pret_a_envoyer._CHAMP_DU_VERDICT_DE_CHAINE`) et la ligne de « Prêt à envoyer ? » qui porte chacun (`LIGNE_DU_VERDICT`,
   en minuscule) : seul l'échec bloquant de l'un d'eux fait dire « ne convient pas » à l'onduleur, et le dit avec ce nom. */
const LIGNE_DU_COUPLE = {
  voc_cold_under_vmax: 'tension des chaînes par grand froid',
  vmp_cold_under_mppt_max: 'tension des chaînes par grand froid',
  vmp_hot_over_mppt_min: 'tension des chaînes par forte chaleur',
  courant_par_entree_mppt: 'courant des panneaux face à l’entrée de l’onduleur',
}

const texteServi = (valeur) => (typeof valeur === 'string' && valeur.trim() ? valeur.trim() : '')

/** Lot 69 (couple-suite) — le PREMIER contrôle bloquant servi en échec (`resultat.electrique.verdicts`) : `{ verdict,
    duCouple, quoi }`, `quoi` = ce qui ne va pas en mots (la ligne de « Prêt à envoyer ? » pour un verdict du couple, sinon
    la raison courte servie, sinon le libellé servi) ; `null` sans échec bloquant. Un verdict du couple passe devant. */
export function echecBloquantServi(resultat) {
  const bloquants = (resultat?.electrique?.verdicts ?? []).filter((v) => v && v.bloquant === true && v.conforme === false)
  const verdict = bloquants.find((v) => LIGNE_DU_COUPLE[v.code]) ?? bloquants[0]
  if (!verdict) return null
  const duCouple = Boolean(LIGNE_DU_COUPLE[verdict.code])
  const quoi = duCouple ? LIGNE_DU_COUPLE[verdict.code]
    : texteServi(verdict.raison) || texteServi(verdict.libelle) || 'un contrôle électrique bloquant échoue'
  return { verdict, duCouple, quoi }
}

/** Lot 61 — l'état SERVI du couple panneaux / onduleur (`resultat.electrique.verdicts`, il survit au rechargement) : un
    contrôle bloquant DU COUPLE échoue ⇒ « ne convient pas : » et ce qui ne va pas (lot 69, couple-suite) ; un contrôle
    bloquant d'un autre objet (optimiseur…) ⇒ « à régler : » et ce qu'il dit, jamais « l'onduleur ne convient pas » ; sinon un
    contrôle à réserve échoue avec sa raison servie ⇒ « à vérifier » et cette raison (l'écrêtage dit pour le courant) ; sinon
    `null`. Des mots, jamais un code (D-ACAL-228). */
export function etatCoupleServi(resultat) {
  const bloquant = echecBloquantServi(resultat)
  if (bloquant?.duCouple) return { etat: 'ne_convient_pas', texte: `ne convient pas : ${bloquant.quoi}`, raison: bloquant.quoi }
  if (bloquant) return { etat: 'a_regler', texte: `· à régler : ${bloquant.quoi}`, raison: bloquant.quoi }
  const echecs = (resultat?.electrique?.verdicts ?? []).filter((v) => v && v.conforme === false)
  const reserve = echecs.find((v) => typeof v.raison === 'string' && v.raison.trim())
  if (!reserve) return null
  const ecretage = reserve.code === 'courant_par_entree_mppt' ? ' : la production sera écrêtée' : ''
  return { etat: 'a_verifier', texte: 'à vérifier', raison: `${reserve.raison.trim()}${ecretage}` }
}

/** Lot 90 (B69) — `panneauxDevis` (servi) diffère de la pose lue : l'en-tête dit les deux nombres. */
export const ecartDePanneaux = (resultat, vivante, panneauxDevis) => {
  const pose = vivante && Number.isFinite(vivante.panneaux) ? Math.trunc(vivante.panneaux) : Number(resultat?.pose?.total_modules)
  return panneauxDevis != null && pose > 0 && pose !== panneauxDevis
}

export function sousTitrePose(resultat, vivante = null, { pompage = false, panneauxDevis = null } = {}) {
  const onduleurs = () => {
    // Lot 67 — la conception du lead se recalcule en file (`conception.en_recalcul`, servi) : l'onduleur servi est celui de
    // l'ANCIENNE version et va changer sans enregistrement (« 10 kW » puis « 15 kW » sur le même état) : il n'est pas chiffré.
    if (!pompage && resultat?.conception?.en_recalcul === true) return 'onduleur en recalcul'
    const texte = pompage ? '' : texteOnduleurs(resultat?.electrique?.onduleurs)
    // Lot 69 (onduleur-sol) — pose présente, aucun onduleur retenu : le serveur le SERT (`electrique.onduleur_a_designer`,
    // `services/electrique.py::resultat_calepinage`, contrat `calepinage_resultat.json`) ; l'en-tête ne se tait plus.
    if (!texte && !pompage && resultat?.electrique?.onduleur_a_designer === true) return 'onduleur à désigner'
    const couple = texte ? etatCoupleServi(resultat) : null
    return couple ? `${texte} ${couple.texte}` : texte // la raison est sur la carte Électrique : l'en-tête tient sur une ligne
  }
  const mots = (n) => `${formatNumber(n, { decimals: 0, locale: 'fr' })} panneau${n > 1 ? 'x' : ''}`
  const ecart = ecartDePanneaux(resultat, vivante, panneauxDevis)
  const posee = (n) => (ecart ? `pose : ${mots(n)} · devis : ${formatNumber(panneauxDevis, { decimals: 0, locale: 'fr' })}` : mots(n))
  // ACAL2079 — la ligne dit la pose ENREGISTRÉE (panneaux, kWc, onduleur : tous lus sur le résultat servi, jamais mêlés au
  // brouillon). Quand la scène non enregistrée porte un AUTRE nombre de panneaux, elle le dit À PART, étiqueté « non
  // enregistré » : un nombre de brouillon n'est jamais présenté comme la pose enregistrée, ni l'inverse.
  const n = Number(resultat?.pose?.total_modules)
  const kwc = Number(resultat?.pose?.kwc)
  // Lot 90 (A21) — champ au sol ou ombrière sans puissance de module : le serveur dit la valeur supposée (`suppose[]`).
  const suppose = (Array.isArray(resultat?.suppose) ? resultat.suppose : []).some((s) => s?.code === 'puissance_module_surface')
  const enregistree = n > 0 && kwc > 0
    ? [posee(n), `${formatNumber(kwc, { decimals: 2, locale: 'fr' })} kWc${suppose ? ' (supposé)' : ''}`, onduleurs()].filter(Boolean).join(' · ') : ''
  // Lot 69 (parcours suite, point 4) — l'état en cours est lu sur la MÊME source que la carte (la pose vivante : panneaux ET
  // kWc) et dit en premier. ACAL2155 (lot 73) — la valeur enregistrée vient en second, plus discrète, et ne répète que ce qui
  // a changé : « 6 panneaux · 4,26 kWc — enregistré : 4,29 kWc » (un seul bout de phrase, une ligne à 1440 px).
  if (vivante && Number.isFinite(vivante.panneaux)) {
    const brouillon = Math.max(0, Math.trunc(vivante.panneaux))
    const kwcVivant = brouillon > 0 && typeof vivante.kwc === 'string' ? vivante.kwc.trim() : ''
    const enCours = brouillon > 0 ? [posee(brouillon), kwcVivant].filter(Boolean).join(' · ') : 'aucun panneau'
    if (!enregistree) return brouillon > 0 ? `non enregistré : ${enCours}` : 'Aucun panneau posé'
    const kwcEnregistre = `${formatNumber(kwc, { decimals: 2, locale: 'fr' })} kWc`
    const autrePanneaux = brouillon !== n
    // Un kWc vivant INCONNU (`kwc: null`), à nombre de panneaux égal, n'est jamais un écart : seul un kWc lu et différent est redit.
    const autreKwc = kwcVivant ? kwcVivant !== kwcEnregistre : autrePanneaux
    if (!autrePanneaux && !autreKwc) return enregistree
    const aPart = [autrePanneaux ? mots(n) : '', autreKwc ? kwcEnregistre : ''].filter(Boolean).join(' · ')
    const onduleur = brouillon > 0 ? onduleurs() : ''
    return `${[enCours, onduleur].filter(Boolean).join(' · ')} — enregistré : ${aPart}`
  }
  return enregistree
}

const DEVIS_FIGES = { accepte: 'Devis accepté', refuse: 'Devis refusé', expire: 'Devis expiré' }

/** ACAL351 S-H — le devis lié est FIGÉ par son statut servi (`devis_lie.statut`, la règle du serveur : réviser, jamais
 * modifier) : la phrase VISIBLE du bandeau du projet, à la place du bouton principal ; sinon `null`. Le Directeur qui peut
 * passer outre la lit aussi : son geste reste au bas de l'atelier (dialogue « Passer outre »), jamais en bouton principal. */
export function phraseDevisFige(contexte) {
  const libelle = DEVIS_FIGES[contexte?.calepinage?.devis_lie?.statut]
  return libelle ? `${libelle} : lecture seule` : null
}

/** Lot 55 (point 2) — sur un devis lié figé, le SEUL geste offert au bas de l'atelier : « Passer outre : resynchroniser le
 * devis accepté » (refusé, expiré : la source de `phraseDevisFige`), au compte que le SERVEUR dit franchir le gel
 * (`devis_lie.conception_franchissable`, le même verdict que `ToitureDesign.gelFranchiParDirecteur`) ; sinon `null`. */
export function libellePasseOutreDevisFige(contexte) {
  const lie = contexte?.calepinage?.devis_lie
  const libelle = DEVIS_FIGES[lie?.statut]
  if (!libelle || lie.conception_franchissable !== true) return null
  return `Passer outre : resynchroniser le ${libelle.charAt(0).toLowerCase()}${libelle.slice(1)}`
}

/** R41-8 — le devis lié À JOUR, tel que le serveur le dit (`calepinage.devis_lie.a_jour`, LE prédicat des deux empreintes,
 * jamais recomparé ici) : `{id, reference}` pour un brouillon dont `a_jour` vaut `true`, sinon `null` (faux, inconnu, absent
 * d'un ancien serveur, devis figé : les règles d'avant). L93J-3 — `rienAResynchroniser` : la liste relue depuis suffit. */
export function devisAJourDuContexte(contexte, rienAResynchroniser = false, devisEnEcart = null) {
  const lie = contexte?.calepinage?.devis_lie ?? null
  if (!lie || lie.id == null) return null
  // L96F-6 — « Quel matériel garder ? » attend un choix sur ce devis : un seul état, un choix à faire, jamais « à jour ».
  if (devisEnEcart != null && String(devisEnEcart) === String(lie.id)) return null
  // L93F-13 — un devis envoyé : la liste lue en entier fait foi, jamais `a_jour` seul (jugé pour un brouillon).
  if (lie.statut === 'envoye' ? !rienAResynchroniser : lie.statut !== 'brouillon' || (lie.a_jour !== true && !rienAResynchroniser)) return null
  return { id: lie.id, reference: typeof lie.reference === 'string' ? lie.reference : '' }
}
