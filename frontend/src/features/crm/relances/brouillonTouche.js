// Fonctions sans affichage de la ligne de relance (`RelanceEtapeRow.jsx`) :
// messages d'après geste, dates en clair et brouillon de la note.
import { fuseauMaroc, todayLocalIso } from '../../../lib/dateLocale'
import { autreAnnee } from './datesSuivi'
import { CANAL_LABELS } from './libellesSuivi'
import { typeEtape, estTache } from './parcours'

/** L5S-148 — le geste est parti, la réponse n'est pas revenue (délai de 20 s d'`api/axios.js`, passerelle
 *  coupée), ou la file n'a pas pu relire l'étape après l'erreur (`nonRelu`) : il est PEUT-ÊTRE enregistré. */
export function reponsePerdue(err) {
  return err?.nonRelu === true || err?.code === 'ECONNABORTED' || [502, 504].includes(err?.response?.status)
}

/** Un envoi raté que le serveur n'a pas expliqué. « Rien n'a été modifié » ne se dit que s'il a REFUSÉ (4xx) :
 *  sans réponse, ou en erreur 5xx, l'écriture a pu se faire (une note écrite était dite perdue). */
export function phraseSansRefus(err) {
  const statut = err?.response?.status
  return statut >= 400 && statut < 500
    ? 'Enregistrement impossible pour le moment. Rien n’a été modifié.'
    : 'Peut-être enregistré : le serveur n’a pas confirmé. Relisez la fiche avant de recommencer.'
}

/** SUIVI-BLOCAGE — le message d'un refus qui n'est PAS une erreur de champ :
 *  le rôle (403), une touche déjà traitée, un serveur ou un réseau en panne.
 *  Toujours en clair, sous les réponses — jamais un toast générique. */
export function messageRefus(err) {
  const statut = err?.response?.status
  if (statut === 403) {
    return 'Votre rôle ne permet pas de traiter les relances (responsable ou administrateur requis).'
  }
  if (reponsePerdue(err)) return 'Peut-être enregistré : le serveur n’a pas répondu. Relisez l’étape avant de recommencer.'
  const detail = err?.response?.data?.detail
  if ((statut === 400 || statut === 409) && typeof detail === 'string' && detail) return detail
  if (statut >= 500) return 'Le serveur n’a pas pu enregistrer la réponse — réessayez dans un instant.'
  if (!statut) return 'Pas de connexion au serveur — vérifiez le réseau et réessayez.'
  return 'La réponse n’a pas pu être enregistrée — réessayez.'
}

/** Lit la PROCHAINE touche depuis la RÉPONSE serveur du « Fait » (jamais
 *  calculée côté écran — un appel programmé à tort aurait pu fausser
 *  l'agenda). `prochaine_touche` (contrat CKP2, à venir) : `{due_at, canal}`
 *  ou absent tant que la matérialisation réactive n'a rien programmé
 *  (dernière touche, cadence arrêtée…) — silence, jamais un message inventé. */
export function messageProchaineTouche(prochaine) {
  if (!prochaine?.due_at) return null
  const t = new Date(prochaine.due_at).getTime()
  if (Number.isNaN(t)) return null
  const jourServi = todayLocalIso(new Date(t))
  const quand = new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit',
    timeZone: fuseauMaroc(t), ...(autreAnnee(jourServi) && { year: 'numeric' }),
  }).format(t)
  // Une échéance d'un jour passé n'est jamais « programmée » : elle est en retard (même règle que le
  // serveur : la veille au plus tard). Le retard en jours ouvrés est celui de la fiche, s'il est servi
  // (`jours_ouvres_retard`) ; sinon des jours du CALENDRIER, dits « il y a » : il ne se calcule pas ici.
  const ouvres = prochaine.jours_ouvres_retard
  const jours = joursEntre(jourServi, todayLocalIso())
  if (ouvres > 0 || (ouvres === undefined && jours > 0)) {
    const nom = (prochaine.cle && prochaine.libelle) || (CANAL_LABELS[prochaine.canal] ?? prochaine.canal)
    const age = ouvres > 0 ? `${ouvres} ${ouvres > 1 ? 'jours ouvrés' : 'jour ouvré'} de retard` : `il y a ${jours} ${jours > 1 ? 'jours' : 'jour'}`
    return `Étape suivante déjà en retard${nom ? ` : « ${nom} »` : ''}, prévue le ${quand} (${age}).`
  }
  // SUIVI-BLOCAGE (30/09/2026) — une ÉTAPE posée par le moteur (« Préparer et
  // envoyer le devis », « Planifier la visite »…) porte le canal « appel »
  // par défaut sans être un appel : annoncer « Prochain appel programmé »
  // après un « Client joint » envoyait la commerciale attendre un appel alors
  // que la suite est de préparer le devis. Le serveur sert le LIBELLÉ de
  // l'étape (`prochaine_touche.libelle`, additif) : c'est lui qui est dit.
  if (prochaine.libelle && prochaine.cle) {
    return `Étape suivante : « ${prochaine.libelle} » — pour le ${quand}.`
      + (estTache(typeEtape({ cle: prochaine.cle, libelle: prochaine.libelle }))
        ? ' Vous pouvez la traiter dès maintenant.' : '')
  }
  const canal = CANAL_LABELS[prochaine.canal] ?? prochaine.canal
  if (t <= Date.now()) return `Étape suivante${canal ? ` : « ${canal} »` : ''}, à faire dès maintenant.`
  return canal
    ? `Prochain${canal === 'Appel' ? ' appel' : ` ${canal.toLowerCase()}`} programmé le ${quand}.`
    : `Prochaine étape programmée le ${quand}.`
}

/** `due_at` (ISO) → « HH:MM » heure Casablanca, ou « maintenant » si déjà
    passé. Repli sur `null` (pas d'heure connue) pour laisser l'appelant
    afficher la date seule. Fuseau EXPLICITE (comme `crm.horaires`, jamais
    l'heure locale du navigateur — un commercial en déplacement verrait sinon
    une heure fausse). */
export function heureDue(etape) {
  if (!etape.due_at) return null
  const t = new Date(etape.due_at).getTime()
  if (Number.isNaN(t)) return null
  if (t <= Date.now()) return 'maintenant'
  return new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit', minute: '2-digit', timeZone: fuseauMaroc(t),
  }).format(t)
}

/** Instant ISO → « JJ/MM » à l'heure de Casablanca (l'échéance d'ORIGINE d'une
    étape reportée, `due_initial_at`), « JJ/MM/AAAA » hors de l'année en cours.
    `null` si absent/invalide. */
export function jourMoisCasablanca(iso) {
  if (!iso) return null
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return null
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit', month: '2-digit', timeZone: fuseauMaroc(t),
    ...(autreAnnee(todayLocalIso(new Date(t))) && { year: 'numeric' }),
  }).format(t)
}

/** Jours calendaires entre deux dates « AAAA-MM-JJ » (arithmétique pure sur
    les dates, aucun fuseau en jeu). */
export function joursEntre(debut, fin) {
  return Math.round((Date.parse(`${fin}T00:00:00Z`) - Date.parse(`${debut}T00:00:00Z`)) / 86400000)
}

// CAD80 — « Appeler » cède la main au téléphone (`tel:`) : sur mobile la page
// se décharge et se recharge au retour d'appel, et la saisie du panneau « Fait »
// disparaissait. Le BROUILLON (note, réponse, motifs, rappel, frein, langue) est
// donc gardé dans le stockage de SESSION de l'onglet — il survit au
// rechargement, meurt avec l'onglet — et restauré au remontage. Effacé dès
// que la touche est enregistrée ou que le panneau est annulé. Lecture et
// écriture best-effort : un stockage indisponible ne bloque jamais le geste.
// Pas par `lib/safeStorage.js` : il n'écrit que dans `localStorage`, qui
// garderait la saisie après la fermeture de l'onglet.
const CLE_BROUILLON = (id) => `taqinor.relance.brouillon.${id}`

export function lireBrouillon(id) {
  try {
    const brut = window.sessionStorage.getItem(CLE_BROUILLON(id))
    const brouillon = brut ? JSON.parse(brut) : null
    return brouillon && typeof brouillon === 'object' ? composerBrouillon(brouillon) : null
  } catch {
    return null
  }
}

const CHAMPS_BROUILLON = [
  'note', 'parAppel', 'reponse', 'groupe', 'rappelLe', 'rappelHeure',
  'motifRefus', 'motifPerte', 'perduJunk', 'motifJunk', 'raisonAttente', 'frein', 'queDarija',
]

/** La saisie à garder : les seuls champs REMPLIS. `null` quand rien n'est saisi
    (« par appel » ou un groupe déplié ne sont pas une saisie). */
export function composerBrouillon(saisie) {
  const rempli = Object.fromEntries(CHAMPS_BROUILLON
    .map((champ) => [champ, saisie[champ]])
    .filter(([, v]) => (typeof v === 'string' ? v.trim() !== '' : Boolean(v) || v === 0)))
  return Object.keys(rempli).some((c) => c !== 'parAppel' && c !== 'groupe') ? rempli : null
}

export function ecrireBrouillon(id, brouillon) {
  try {
    window.sessionStorage.setItem(CLE_BROUILLON(id), JSON.stringify(brouillon))
  } catch {
    console.warn("RelanceEtapeRow (ecrireBrouillon) : stockage plein ou interdit : la note reste à l'écran, simplement non gardée.")
  }
}

export function effacerBrouillon(id) {
  try {
    window.sessionStorage.removeItem(CLE_BROUILLON(id))
  } catch {
    console.warn('RelanceEtapeRow (effacerBrouillon) : échec ignoré (dégradé)')
  }
}

/** `traite_le` (ISO, MRY30/MRY31) → « HH:MM » heure Casablanca — JAMAIS le
    repli « maintenant » de `heureDue` ci-dessus (c'est un horodatage PASSÉ,
    pas une échéance à venir). `null` si absent/invalide. */
export function heureTraite(iso) {
  if (!iso) return null
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return null
  return new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit', minute: '2-digit', timeZone: fuseauMaroc(t),
  }).format(t)
}
