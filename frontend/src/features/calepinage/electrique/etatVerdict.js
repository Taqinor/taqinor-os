/* ACAL935 — LA source unique des mots et du ton de l'état du dossier
   électrique (`etat` ∈ pret | a_completer | bloquant, `points` : le nombre de
   points concernés, servis par `etat_dossier_electrique.py`, ACAL934).

   Le cadre de génération du devis et le résumé de l'affectation des chaînes
   lisent CE module : aucun autre fichier n'écrit « Prêt », « À compléter » ni
   « Bloquant ». Mots alignés sur `maquettes/Electrique.dc.html`. */

const ETATS = {
  pret: { ton: 'success' },
  a_completer: { ton: 'warning' },
  bloquant: { ton: 'danger' },
}

function nombrePoints(points) {
  const n = Number(points)
  return Number.isFinite(n) && n >= 0 ? n : 0
}

/** `{libelle, ton}` d'un état servi, ou `null` quand l'état n'est pas connu
    (jamais un mot deviné). */
export function libelleEtat(etat, points) {
  return libelleDe(etat, points)
}

/** ACAL1535 / R42 — l'état à afficher pour une proposition : UN seul nombre de points, celui du dossier enregistré.
    - le verdict à chaud dit « prêt » et le dossier enregistré (`publication`, servi par `evaluer-electrique` sans corps)
      reste « à compléter » ou « bloquant » : le résumé ne contredit pas le dossier ;
    - les deux disent « à compléter » : le NOMBRE est celui du dossier (le compte du rail et de « Prêt à envoyer ? »,
      `points_a_regler` côté serveur) — le verdict à chaud compte les informations manquantes brutes (6 pour 4 lignes à régler) ;
    - le verdict à chaud dit « à compléter » et le dossier est « bloquant » : le dossier, plus grave, l'emporte ;
    - sinon (dont un bloquant de la PROPOSITION elle-même) : le verdict à chaud, avec son nombre.
    `null` quand aucun des deux états n'est lu. */
export function etatAffiche(verdict, publication) {
  const dossier = publication?.etat
  if (verdict?.etat === 'pret' && (dossier === 'a_completer' || dossier === 'bloquant')) {
    return libelleDe(dossier, publication.points)
  }
  if (verdict?.etat === 'a_completer' && (dossier === 'a_completer' || dossier === 'bloquant')) {
    return libelleDe(dossier, publication.points)
  }
  return libelleDe(verdict?.etat, verdict?.points)
}

function libelleDe(etat, points) {
  if (!ETATS[etat]) return null
  const n = nombrePoints(points)
  const libelles = {
    pret: 'Prêt',
    a_completer: `À compléter : ${n} point${n > 1 ? 's' : ''}`,
    // R6-N3 — un nombre de POINTS DU DOSSIER (motifs de son verdict), à ne pas lire comme un compte de contrôles de la liste.
    bloquant: `Bloquant : ${n} point${n > 1 ? 's' : ''} du dossier`,
  }
  return { libelle: libelles[etat], ton: ETATS[etat].ton }
}
