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

/** Lot 61 — l'état SERVI du couple panneaux / onduleur (`resultat.electrique.verdicts`, il survit au rechargement) : un
    contrôle bloquant échoue ⇒ « ne convient pas » ; sinon un contrôle à réserve échoue avec sa raison servie ⇒ « à vérifier »
    et cette raison (l'écrêtage dit pour le courant) ; sinon `null`. Des mots, jamais un code (D-ACAL-228). */
export function etatCoupleServi(resultat) {
  const echecs = (resultat?.electrique?.verdicts ?? []).filter((v) => v && v.conforme === false)
  if (echecs.some((v) => v.bloquant === true)) return { etat: 'ne_convient_pas', texte: 'ne convient pas' }
  const reserve = echecs.find((v) => typeof v.raison === 'string' && v.raison.trim())
  if (!reserve) return null
  const ecretage = reserve.code === 'courant_par_entree_mppt' ? ' : la production sera écrêtée' : ''
  return { etat: 'a_verifier', texte: 'à vérifier', raison: `${reserve.raison.trim()}${ecretage}` }
}

export function sousTitrePose(resultat, vivante = null, { pompage = false } = {}) {
  const onduleurs = () => {
    // Lot 67 — la conception du lead se recalcule en file (`conception.en_recalcul`, servi) : l'onduleur servi est celui de
    // l'ANCIENNE version et va changer sans enregistrement (« 10 kW » puis « 15 kW » sur le même état) : il n'est pas chiffré.
    if (!pompage && resultat?.conception?.en_recalcul === true) return 'onduleur en recalcul'
    const texte = pompage ? '' : texteOnduleurs(resultat?.electrique?.onduleurs)
    const couple = texte ? etatCoupleServi(resultat) : null
    // ACAL2159 — « ne convient pas » seul ne dit ni quoi ni où regarder : l'en-tête tient sur une ligne, il renvoie donc à
    // l'étape Électrique, où la carte de l'onduleur donne la raison et le geste (comparer avec un autre onduleur).
    if (couple?.etat === 'ne_convient_pas') return `${texte} ${couple.texte} : voir la raison à l’étape Électrique`
    return couple ? `${texte} ${couple.texte}` : texte
  }
  const mots = (n) => `${formatNumber(n, { decimals: 0, locale: 'fr' })} panneau${n > 1 ? 'x' : ''}`
  // ACAL2079 — la ligne dit la pose ENREGISTRÉE (panneaux, kWc, onduleur : tous lus sur le résultat servi, jamais mêlés au
  // brouillon). Quand la scène non enregistrée porte un AUTRE nombre de panneaux, elle le dit À PART, étiqueté « non
  // enregistré » : un nombre de brouillon n'est jamais présenté comme la pose enregistrée, ni l'inverse.
  const n = Number(resultat?.pose?.total_modules)
  const kwc = Number(resultat?.pose?.kwc)
  const enregistree = n > 0 && kwc > 0
    ? [mots(n), `${formatNumber(kwc, { decimals: 2, locale: 'fr' })} kWc`, onduleurs()].filter(Boolean).join(' · ') : ''
  if (vivante && Number.isFinite(vivante.panneaux)) {
    const brouillon = Math.max(0, Math.trunc(vivante.panneaux))
    if (!enregistree) return brouillon > 0 ? `non enregistré : ${mots(brouillon)}` : 'Aucun panneau posé'
    if (brouillon === n) return enregistree
    return `${enregistree} · non enregistré : ${brouillon > 0 ? mots(brouillon) : 'aucun panneau'}`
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
 * d'un ancien serveur, devis envoyé ou figé : les règles d'avant). */
export function devisAJourDuContexte(contexte) {
  const lie = contexte?.calepinage?.devis_lie ?? null
  if (!lie || lie.a_jour !== true || lie.statut !== 'brouillon' || lie.id == null) return null
  return { id: lie.id, reference: typeof lie.reference === 'string' ? lie.reference : '' }
}
