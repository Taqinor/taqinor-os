/* Le journal technique du chantier dit en phrases simples. Fonctions pures :
   rien n'est inventé, tout vient des valeurs servies. */
import { dateLongue } from './dates'

const vide = (v) => v == null || v === '' || v === '—'
// « 2026-12-24 » → « jeudi 24 décembre » ; une valeur déjà en mots reste telle quelle.
const enMots = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? dateLongue(v) : v)

export function phraseDuChangement({ libelle, avant, apres }) {
  const a = vide(avant) ? null : enMots(avant)
  const b = vide(apres) ? null : enMots(apres)
  if (a === null && b === null) return `${libelle}`
  if (libelle === 'Statut' && b !== null) {
    return a === null ? `Étape : ${b}` : `Le chantier passe de « ${a} » à « ${b} »`
  }
  if (libelle === 'Date de pose prévue') {
    if (a === null) return `Pose prévue le ${b}`
    if (b === null) return `Date de pose retirée (avant : ${a})`
    return `Pose déplacée au ${b} (avant : ${a})`
  }
  if (b === null) return `${libelle} : effacé (avant : ${a})`
  return a === null ? `${libelle} : ${b}` : `${libelle} : ${b} (avant : ${a})`
}

/* P47-05 — ce qu'un écran dit des tickets SAV d'un chantier. `resume` est le
   `tickets_sav` servi ({ nombre, visibles, code, motif }) : le motif passe
   d'abord, et « aucun » ne se dit que si le serveur a compté zéro. `null` quand
   la liste lue est complète et se suffit. */
export function phraseTicketsSav(resume, nbLus, aucun) {
  if (resume?.motif) return `Tickets SAV : ${resume.motif}.`
  if (nbLus > 0) return null
  if (!resume) return 'Tickets SAV non chargés.'
  if (resume.nombre === 0) return aucun
  return `${resume.nombre} ticket${resume.nombre > 1 ? 's' : ''} SAV sur ce chantier.`
}

/* Même forme pour le parc : `equipements_parc` { nombre, visibles, code, motif }. Clé absente :
   `null`, l'appelant garde ce qu'il disait. */
export function phraseEquipements(resume, nbLus, aucun) {
  if (!resume) return null
  if (resume.motif) return `Équipements : ${resume.motif}.`
  if (nbLus > 0) return null
  return resume.nombre === 0 ? aucun : Number.isInteger(resume.nombre)
    ? `${resume.nombre} équipement${resume.nombre > 1 ? 's' : ''} sur ce chantier.` : null
}

// « Libellé : A → B » → sa phrase ; tout autre titre est rendu tel quel.
export function phraseDuTitre(titre) {
  if (typeof titre !== 'string') return titre
  const deux = titre.indexOf(':')
  if (deux < 0) return titre
  const libelle = titre.slice(0, deux).trim()
  const valeurs = titre.slice(deux + 1).split('→')
  if (!libelle || valeurs.length !== 2) return titre
  const [avant, apres] = valeurs.map((v) => v.trim())
  return phraseDuChangement({ libelle, avant, apres })
}

/* Une entrée du fil dite comme la maquette : `{ titre, detail }`. Le passage à « Planifié »
   qui porte sa date se dit « Pose planifiée : … » ; la naissance du chantier dit le devis qui
   l'a créé et qui l'a vendu (`vendeur` : le commercial servi, « suivi par »). « Accepté », pas
   « signé » : le journal ne garde pas de signature. Sans ces valeurs, le texte servi reste. */
export function direEntree(e, vendeur = null) {
  const par = e.auteur ? `par ${e.auteur}` : null
  if (e.genre === 'statut') {
    const pose = /→ Planifié$/.test(e.titre ?? '') && /^pose prévue le (.+)$/i.exec(e.detail ?? '')
    if (pose) return { titre: `Pose planifiée : ${pose[1]}`, suite: [par] }
    return { titre: phraseDuTitre(e.titre), suite: [e.detail, par] }
  }
  if (e.genre === 'creation') {
    if (/^Devis (signé|accepté)/.test(e.titre ?? '')) return { titre: e.titre, suite: [e.detail, par && `vendu ${par}`] }
    const ne = /^Chantier créé à l['’]acceptation du devis (\S+) (?:par (.+)|\((.+)\))$/.exec(e.detail ?? '')
    if (ne) {
      const [, devis, accepteur] = ne
      return {
        titre: 'Devis accepté : chantier créé tout seul',
        suite: [devis, accepteur ? (accepteur !== vendeur && `accepté par ${accepteur}`) : 'accepté en ligne par le client', vendeur && `vendu par ${vendeur}`],
      }
    }
  }
  return { titre: e.titre, suite: [e.detail, par] }
}

/* Une ligne par jour et par cause (vente, sens) pour les réservations soldées —
   même règle que le fil du serveur (`fil_chantier._sorties_par_la_vente`). La
   ligne groupée prend la place de la première rencontrée. */
export function grouperSorties(lignes) {
  const groupes = new Map()
  const sortie = []
  for (const l of lignes) {
    if (l.field !== 'reservation_soldee_vente') {
      sortie.push(l)
      continue
    }
    const rendu = String(l.new_value || '').split(':')[1]?.startsWith('-') || false
    const cle = JSON.stringify([String(l.created_at || '').slice(0, 10), l.old_value || '', rendu])
    let groupe = groupes.get(cle)
    if (!groupe) {
      groupe = { rendu, lot: [], place: sortie.length }
      groupes.set(cle, groupe)
      sortie.push(null)
    }
    groupe.lot.push(l)
  }
  for (const { rendu, lot, place } of groupes.values()) {
    const [tete] = lot
    const n = lot.length
    const vente = tete.old_value ? ` par la vente ${tete.old_value}` : ''
    sortie[place] = {
      id: `sortie-${tete.id}`,
      kind: 'sortie',
      texte: `Matériel ${rendu ? 'rendu au' : 'sorti du'} stock : ${n} ligne${n > 1 ? 's' : ''}${vente}`,
      created_at: tete.created_at,
      // Un nom seulement si toutes les lignes du groupe sont du même auteur.
      user_nom: lot.every((l) => l.user_nom === tete.user_nom) ? tete.user_nom : null,
    }
  }
  return sortie
}
