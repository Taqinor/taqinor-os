import { accord } from '@roofpro/accord'
/* ACAL1657 — « Année basse » nomme ce que le P90 compte. Les composantes d'incertitude SERVIES
   (`incertitude.composantes[].nom`) sont dites en mots de tous les jours ; sans autre composante que la
   variabilité météo (ou sans composante servie), la phrase dit « variabilité météo seule ». Aucun calcul. */
const LIBELLE_COMPOSANTE = {
  variabilite_interannuelle: 'variabilité météo',
  modele_simulation: 'modèle de simulation',
  biais_long_terme: 'biais à long terme',
  incertitude_fiche: 'incertitude de la fiche',
}

export function libelleAnneeBasse(incertitude) {
  const composantes = Array.isArray(incertitude?.composantes) ? incertitude.composantes : []
  const noms = composantes
    .map((c) => LIBELLE_COMPOSANTE[c?.nom])
    .filter((n, i, tous) => n && tous.indexOf(n) === i)
  const compte = noms.length <= 1
    ? 'variabilité météo seule'
    : `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}`
  return `Année basse (${compte}, 9 années sur 10 au-dessus)`
}

/* R95 n° 3 (ACAL1634) — LA phrase « sans dégradation », celle de la clause : un résultat rangé avant le motif
   d'aujourd'hui (« le tableau pluriannuel est OMIS ») et celui d'aujourd'hui (« les années suivantes ne sont pas
   projetées ») disent la même chose en deux phrases ; l'écran n'en dit qu'une. Reprise : la clause dit « production
   dans 25 ans : … » — la durée nommée est l'horizon SERVI (`duree_de_vie.horizon_annees`, réglage ou garantie du
   module, lu par le serveur même sans dégradation) ; sans horizon servi (résultat rangé avant, ou aucune durée
   connue), « sur la durée » : jamais 25 ans supposés. Le champ à renseigner servi suit. */
export const PHRASE_SANS_DEGRADATION = 'Production sur la durée : la fiche du module ne porte pas sa dégradation.'
const SANS_DEGRADATION = /fiche du module ne porte pas sa dégradation/i

export function phraseSansDegradation(horizon) {
  const annees = Number.isInteger(horizon) && horizon > 0 ? horizon : null
  return annees === null ? PHRASE_SANS_DEGRADATION
    : `Production dans ${annees} ans : la fiche du module ne porte pas sa dégradation.`
}

export function phraseDuMotifDuree(motif, horizon = null) {
  const texte = String(motif || '')
  if (!SANS_DEGRADATION.test(texte)) return texte
  const phrase = phraseSansDegradation(horizon)
  const champs = /Non renseigné\(s\)\s*:.*$/s.exec(texte)
  // Lot 90 (B9) — le serveur écrit « Non renseigné(s) : … » : accordé au nombre de champs nommés.
  return champs ? `${phrase} ${champs[0].trim().replace('Non renseigné(s)', accord((champs[0].match(/«/g) ?? []).length, 'Non renseigné', 'Non renseignés'))}` : phrase
}

/* ACAL1634 (revue) — où mène le motif d'omission de la projection sur la durée. Le serveur en sert quatre
   (`etapes/vieillissement.py`) : la production de l'année 1 inconnue (rien à ouvrir), la fiche du module sans
   dégradation (la FICHE), puis le modèle de dégradation et la durée d'exploitation, deux RÉGLAGES de la société que
   le motif nomme « simulation.<clé> ». Aucun lien pour ce qui n'a pas de champ à remplir. */
export function cibleDuMotifDuree(motif) {
  const texte = String(motif || '')
  if (SANS_DEGRADATION.test(texte)) {
    return { libelle: 'Voir la fiche du module', cible: { onglet: 'fiches' } }
  }
  const reglage = /« simulation\.(\w+) »/.exec(texte)
  if (reglage) return { libelle: 'Renseigner le réglage', cible: { onglet: 'reglages', champ: reglage[1] } }
  return null
}
