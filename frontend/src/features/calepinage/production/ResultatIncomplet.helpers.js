import { estSansSource } from '../reglages/profilDepart'
import { conceptionRefuseeServie, refusDeCetteFiche } from './refusPublie'

/* T4-B4-003 — LA source unique des nombres de l'écran (R3-06 : celui du serveur). Toutes les phrases la lisent :
   - `pertes`        : pertes manquantes = la longueur du socle servi `socle_manquant` (L62A-G2-05 : le nombre de la
                       mention « borne haute », du rapport et de « Prêt à envoyer ? ») ; sans socle servi, l'ancien
                       compte `etapes_a_compter − etapes_comptees`, jamais moins que les lignes listées ;
   - `lignes`        : la part de ces pertes rattachable à un réglage ICI (la liste) ; `autres` = pertes − lignes ;
   - `reglagesVides` : les lignes qui sont des réglages VIDES de la SOCIÉTÉ (ni une donnée de la fiche du panneau, ni un
                       réglage rempli dont le serveur donne la cause : `motif`) ;
   - `remplissables` : les clés de ces réglages pour lesquelles une valeur publiée existe (`estSansSource` : la liste
                       `sans_source` du profil) — ce que « Remplir » (page Démarrage rapide) remplit, et seulement ça. */
/** ACAL1652 — les lignes servies, UNE par champ à renseigner : deux étapes qui demandent le même champ (le coefficient
    de température, p. ex.) donnent une seule ligne, `etapes` nommant chacune. Ordre du serveur ; champ = section + clé
    (une ligne sans clé reste seule). */
export function regrouperParChamp(lignes) {
  const groupes = []
  const parChamp = new Map()
  ;(Array.isArray(lignes) ? lignes : []).forEach((ligne) => {
    const champ = ligne?.cle ? `${ligne.section ?? ''}|${ligne.cle}` : null
    const groupe = champ ? parChamp.get(champ) : null
    if (groupe) { groupe.etapes.push(ligne); return }
    const nouveau = { ...ligne, etapes: [ligne] }
    groupes.push(nouveau)
    if (champ) parChamp.set(champ, nouveau)
  })
  return groupes
}

/** L62A-G2-05 — le socle servi (`production.total.socle_manquant`) : les pertes dont l'absence fait du résultat un
    plafond. C'est LE nombre que disent la mention « borne haute — N pertes non renseignées », le rapport et « Prêt à
    envoyer ? » (« Renseigner les N pertes manquantes ») : l'écran dit le même. Une ligne est « du socle » si l'une de ses
    étapes y est ; les autres lignes sont facultatives (le résultat est complet sans elles). Rien de servi (ou un socle
    vide, qui ne fait pas un plafond) : `null`, et l'écran garde l'ancien compte servi. */
export function socleServi(total) {
  const socle = total?.socle_manquant
  return Array.isArray(socle) && socle.length > 0 ? socle : null
}
/* Le serveur sert le socle en LIBELLÉS de poste (ACAL1928, `champs_lisibles._postes_lisibles`), son contrat en codes :
   une ligne est du socle par son code d'étape OU son libellé. */
const dansSocle = (ligne, socle) => socle.includes(ligne?.etape) || socle.includes(ligne?.libelle)
const duSocle = (champ, socle) => champ.etapes.some((e) => dansSocle(e, socle))

/** Les champs de la liste, ceux du socle d'abord (comptés), puis les facultatifs (listés, jamais comptés). */
export function champsDuResultat(aRenseigner, socle) {
  const champs = regrouperParChamp(aRenseigner?.lignes)
  if (!socle) return { comptes: champs, facultatifs: [] }
  return { comptes: champs.filter((c) => duSocle(c, socle)), facultatifs: champs.filter((c) => !duSocle(c, socle)) }
}

/** Lot 90 (B26) — les pertes du socle servi qui n'ont AUCUNE ligne à renseigner ici : comptées, donc nommées. */
export function pertesSansLigne(aRenseigner, socle) {
  const lignes = Array.isArray(aRenseigner?.lignes) ? aRenseigner.lignes : []
  return (socle ?? []).filter((nom) => !lignes.some((l) => dansSocle(l, [nom])))
}

export function compteDuResultat(aRenseigner, socle = null) {
  const lignes = Array.isArray(aRenseigner?.lignes) ? aRenseigner.lignes : []
  const { comptes: champs } = champsDuResultat(aRenseigner, socle)
  // L62A-G2-05 — socle servi : N = sa longueur ; « ici » = ses pertes qui ont une ligne. Sinon, l'ancien compte servi.
  const ici = socle ? socle.length - pertesSansLigne(aRenseigner, socle).length : lignes.length
  const pertes = socle ? socle.length
    : Math.max((aRenseigner?.etapes_a_compter ?? 0) - (aRenseigner?.etapes_comptees ?? 0), lignes.length)
  // ACAL1934 — une ligne qui porte le `motif` servi est un réglage REMPLI que l'étape ne sait pas lire : pas un « vide ».
  const societe = champs.filter((l) => l.nature === 'reglage_societe' && !l.motif)
  return {
    pertes,
    lignes: ici,
    champs: champs.length,
    autres: pertes - ici,
    reglagesVides: societe.length,
    remplissables: societe.filter((l) => !estSansSource(l.cle)).map((l) => l.cle),
  }
}

/** Le panneau dont la fiche est à compléter : celui de la ligne servie, sinon celui que le parcours nomme (`fiche_panneau`). */
export function produitDuPanneau(ligne, parcours) {
  return ligne.cible?.produit_id
    ?? (parcours?.manque || []).find((m) => m.code === 'fiche_panneau')?.cible?.produit_id
}

/** L93 (ACAL1833, dossier 981) — le refus de la conception n'est que la fiche de panneau absente, que chaque rangée de la liste
 *  dit déjà avec son geste : l'encadré ne la redit pas. */
export function refusDejaDansLaListe(data, parcours) {
  const ligne = (data?.cascade?.a_renseigner?.lignes ?? []).find((l) => l?.nature === 'fiche_panneau')
  return Boolean(ligne) && refusDeCetteFiche(conceptionRefuseeServie(data)?.motif, produitDuPanneau(ligne, parcours))
}
