import { useMemo, useState } from 'react'

import { saisieRapide } from '../../../api/tachesApi'
import { frenchError } from '../../../lib/frenchError'
import { construireLigne } from '../horsligne/captureQueue'
import { accord, aujourdhuiIso } from '../lib/textes'
import ApercuListe, { groupesDuCollage, projetDuGroupe } from '../ui/ApercuListe'

/* ============================================================================
   TCH83 — « Coller mes listes » : le corps de la feuille de saisie quand on colle plus d'une ligne
   (ou plusieurs listes). Reçoit l'aperçu du serveur (`saisie_apercu.json`) et tient ce que la
   personne change AVANT de créer : cases, titres, « En faire une tâche » (le projet de tête
   devient une tâche), « En faire des sous-tâches », priorité des nouveaux projets. Rien n'est
   écrit tant que « Créer N tâches » n'est pas touché ; la création = UN envoi `saisie-rapide/`
   (`apercu:false`) fait par la feuille, qui reçoit les LIGNES prêtes.
   Boutons (textes.md §2.3) : Créer {n} tâches · Coller encore.
   ========================================================================== */

const MODIFS_VIDES = { cochees: {}, titres: {}, enTache: {}, sousTaches: {}, projets: {} }
const SANS_PROJETS = []
/** Longueur d'un point de check-list (`ElementChecklist.libelle`, 255). */
const MAX_POINT = 255

// La ligne à créer (`construireLigne`) vit avec la file hors ligne, qui la refait au rejeu d'une phrase (R2-008a) ;
// elle est relue d'ici par FeuilleSaisie.
// eslint-disable-next-line react-refresh/only-export-components -- ré-export du helper pur de la file (D-ENF22)
export { construireLigne }

const TYPES_DATES = ['jour', 'heure', 'moment', 'echeance', 'quelque_jour', 'rappel']
const CHAMPS_DATES = ['jour_prevu', 'moment', 'heure_debut', 'echeance', 'echeance_heure', 'quelque_jour', 'rappel']
const cleJeton = (j) => `${j.type}|${j.source}`
const jetonsDates = (l) => (l.jetons ?? []).filter((j) => TYPES_DATES.includes(j.type))

/**
 * F1 — les mêmes mots de date qu'à la première lecture gardent les jours lus alors : `lue` (relue plus tard, « demain »
 * a glissé) reprend les valeurs et les champs de date de `avant`. Des mots de date différents : la relecture vaut.
 */
// eslint-disable-next-line react-refresh/only-export-components -- helper co-localisé, relu par FeuilleSaisie
export function reprendreDates(lue, avant) {
  const vus = new Map(jetonsDates(avant).map((j) => [cleJeton(j), j]))
  const dates = jetonsDates(lue)
  if (dates.length === 0 || dates.length !== vus.size || !dates.every((j) => vus.has(cleJeton(j)))) return lue
  const champs = { ...(lue.champs ?? {}) }
  CHAMPS_DATES.forEach((c) => {
    if (avant.champs?.[c] === undefined) delete champs[c]
    else champs[c] = avant.champs[c]
  })
  const jetons = lue.jetons.map((j) => {
    const vu = vus.get(cleJeton(j))
    return vu ? { ...j, valeur: vu.valeur, libelle: vu.libelle } : j
  })
  return { ...lue, champs, jetons }
}

const aSonProjet = (ligne) => (ligne.jetons ?? []).some((j) => j.type === 'projet')

/**
 * R2-005 — une ligne relue par le serveur remplace titre, puces, alertes et champs lus ; le projet qu'elle RECEVAIT
 * de son titre de groupe (aucun `#projet` à elle) est gardé, comme le × d'une puce le fait côté serveur.
 */
function fusionner(ligne, relue) {
  const lue = reprendreDates(relue, ligne)
  const herite = aSonProjet(ligne) || aSonProjet(lue) ? {} : Object.fromEntries(
    ['projet_id', 'nouveau_projet', 'section_id'].filter((c) => ligne.champs?.[c] != null).map((c) => [c, ligne.champs[c]]))
  const { texte, ignorer, ...reste } = lue
  return {
    ...ligne, titre: reste.titre, jetons: reste.jetons ?? [], alertes: reste.alertes ?? [],
    champs: { ...(reste.champs ?? {}), ...herite }, erreurs: reste.erreurs, texte, ignorer,
    cochee: reste.erreurs ? false : ligne.cochee,
  }
}

/** Le texte d'une ligne de l'aperçu (le serveur ne le sert pas) : son titre, puis la source de chacun de ses jetons. */
function texteDeLigne(ligne) {
  return [ligne.titre, ...(ligne.jetons ?? []).map((j) => j.source)].filter(Boolean).join(' ')
}

const estCochee = (ligne, modifs) => modifs.cochees[ligne.index] ?? ligne.cochee !== false

/** R3-043 — le projet choisi dans l'en-tête de son groupe remplace celui que la ligne en recevait (jamais le sien,
 *  `#Autre`) : un existant (`projet_id`), un nouveau (`nouveau_projet`, priorité choisie ou Moyenne) ou aucun. */
function avecProjetChoisi(base, choix, priorites) {
  if (!choix) return base
  const sortie = { ...base }
  delete sortie.nouveau_projet
  delete sortie.projet_id
  const vu = projetDuGroupe(null, choix)
  if (vu.id != null) sortie.projet_id = vu.id
  else if (vu.nouveau) sortie.nouveau_projet = { nom: vu.nom, priorite: priorites?.[vu.nom] ?? 2 }
  return sortie
}

/** Les lignes à envoyer, dans l'ordre de la liste : cochées seulement, points repliés dans la check-list. */
// eslint-disable-next-line react-refresh/only-export-components -- helper co-localisé, testé directement (D-ENF22)
export function lignesACreer(apercu, modifs, { cid, priorites, projets = [] }) {
  const lignes = apercu?.lignes ?? []
  const sorties = []
  const enTete = (apercu?.projets_communs ?? []).filter((c) => modifs.enTache[c.collage] && modifs.cochees[`p${c.collage}`] !== false)
  enTete.forEach((c) => {
    sorties.push({
      index: 10000 + c.collage, collage: c.collage, client_id: `${cid}:p${c.collage}`, titre: modifs.titres[`p${c.collage}`] ?? c.nom,
    })
  })
  // R2-004 — un titre de groupe « En faire une tâche » : il devient une tâche, ses lignes perdent le projet qu'il donnait
  const sansCommun = new Set(lignes.map((l) => l.collage).filter((c) => !(apercu?.projets_communs ?? []).some((p) => p.collage === c)))
  const groupeDe = new Map()
  sansCommun.forEach((c) => groupesDuCollage(apercu, c, projets).forEach((g) => {
    g.lignes.forEach((l, rang) => groupeDe.set(l.index, { g, premier: rang === 0 }))
  }))
  const avecCommun = new Set((apercu?.projets_communs ?? []).map((p) => p.collage))
  lignes.forEach((ligne) => {
    const groupe = groupeDe.get(ligne.index)
    const titreEnTache = groupe && modifs.enTache[groupe.g.cleModif]
    const cleGroupe = avecCommun.has(ligne.collage) ? `p${ligne.collage}` : groupe?.g.cleModif
    if (groupe?.premier && titreEnTache && modifs.cochees[`t${groupe.g.cleModif}`] !== false) {
      const premierIndex = groupe.g.lignes[0].index
      sorties.push({
        index: 20000 + premierIndex, collage: ligne.collage, client_id: `${cid}:g${premierIndex}`,
        titre: modifs.titres[`t${groupe.g.cleModif}`] ?? groupe.g.projet?.nom ?? '',
      })
    }
    const point = ligne.etape_de != null && !modifs.sousTaches[ligne.etape_de]
    if (point || !estCochee(ligne, modifs)) return
    const sonProjet = (ligne.jetons ?? []).some((j) => j.type === 'projet')
    const lue = construireLigne({ ...ligne, titre: modifs.titres[ligne.index] ?? ligne.titre }, { cid, priorites })
    const base = sonProjet ? lue : avecProjetChoisi(lue, modifs.projets?.[cleGroupe], priorites)
    const heriteDuTitre = titreEnTache && !sonProjet
    if (modifs.enTache[ligne.collage] || heriteDuTitre) { delete base.nouveau_projet; delete base.projet_id }
    const points = lignes.filter((l) => l.etape_de === ligne.index)
    if (points.length > 0 && !modifs.sousTaches[ligne.index]) {
      // un point réduit à une date (« - demain ») ou effacé ne part pas ; aucun point ne dépasse 255 caractères
      const libelles = points.map((p) => (modifs.titres[p.index] ?? p.titre ?? '').trim()).filter(Boolean)
      if (libelles.length > 0) base.checklist = libelles.map((t) => t.slice(0, MAX_POINT))
    }
    sorties.push(base)
  })
  return sorties
}

/** Les projets que l'envoi touche (nouveaux par nom, existants par id), lus sur les lignes qui partent. */
function compterProjets(aEnvoyer) {
  const cles = new Set()
  aEnvoyer.forEach((l) => {
    if (l.nouveau_projet?.nom) cles.add(`n:${l.nouveau_projet.nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()}`)
    else if (l.projet_id != null) cles.add(`p:${l.projet_id}`)
  })
  return cles.size
}

/** TT-107 — les cases que l'écran montre : les lignes (les points seulement en sous-tâches) et les titres devenus tâches. */
function casesDeLApercu(apercu, modifs) {
  const communs = new Set((apercu?.projets_communs ?? []).map((p) => String(p.collage)))
  const titres = Object.keys(modifs.enTache).filter((k) => modifs.enTache[k]).map((k) => {
    const cle = communs.has(k) ? `p${k}` : `t${k}`
    return { cle, coche: modifs.cochees[cle] !== false, ancienne: false }
  })
  const auj = aujourdhuiIso()
  const passee = (l) => [l.champs?.jour_prevu, l.champs?.echeance].some((d) => d && d < auj)
  const lignes = (apercu?.lignes ?? []).filter((l) => l.etape_de == null || modifs.sousTaches[l.etape_de])
  return [...titres, ...lignes.map((l) => ({ cle: l.index, coche: estCochee(l, modifs), ancienne: passee(l) }))]
}

/** TT-107 — les gestes de lot : rien n'est coché ni décoché sans eux ; « Les remettre » ne recoche que le laissé. */
function GestesDeLot({ cases, onCocherLot }) {
  const [laissees, setLaissees] = useState(null)
  const anciennes = cases.filter((c) => c.ancienne)
  const aLaisser = anciennes.filter((c) => c.coche).map((c) => c.cle)
  const uneCochee = cases.some((c) => c.coche)
  const toutBasculer = () => {
    setLaissees(null)
    onCocherLot(cases.map((c) => c.cle), !uneCochee)
  }
  const laisser = () => { setLaissees(aLaisser); onCocherLot(aLaisser, false) }
  const remettre = () => { onCocherLot(laissees, true); setLaissees(null) }
  if (cases.length < 2) return null
  return (
    <div className="aide-champ">
      {anciennes.length > 0 ? (
        <span>{anciennes.length > 1 ? `${anciennes.length} lignes portent une date passée.` : '1 ligne porte une date passée.'}</span>
      ) : null}
      {laissees ? <button type="button" className="bouton discret" onClick={remettre}>Les remettre</button> : null}
      {!laissees && aLaisser.length > 0 ? (
        <button type="button" className="bouton discret" onClick={laisser}>
          {aLaisser.length > 1 ? `Laisser les ${aLaisser.length} anciennes` : 'Laisser l\'ancienne'}
        </button>
      ) : null}
      <button type="button" className="bouton discret" onClick={toutBasculer}>{uneCochee ? 'Tout décocher' : 'Tout cocher'}</button>
    </div>
  )
}

export default function ColleListes({
  apercu, cid, priorites = {}, projets = SANS_PROJETS, onPriorite, onCreer, onCollerEncore, onAbandonner, envoi = false, erreur = '',
}) {
  const [modifs, setModifs] = useState(MODIFS_VIDES)
  const maj = (cle, index, valeur) => setModifs((m) => ({ ...m, [cle]: { ...m[cle], [index]: valeur } }))
  const cocherLot = (cles, valeur) => setModifs((m) => (
    { ...m, cochees: { ...m.cochees, ...Object.fromEntries(cles.map((cle) => [cle, valeur])) } }))
  // R2-005 — les lignes relues par le serveur après une correction (titre ou puce retirée), par index
  const [relues, setRelues] = useState({})
  const [erreurRelecture, setErreurRelecture] = useState('')
  const vu = useMemo(() => (Object.keys(relues).length === 0 ? apercu
    : { ...apercu, lignes: (apercu?.lignes ?? []).map((l) => (relues[l.index] ? fusionner(l, relues[l.index]) : l)) }),
  [apercu, relues])

  /** Relit UNE ligne : `texte` sans les jetons de `ignorer` ; le titre tapé est remplacé par le titre relu. */
  const relire = (index, texte, ignorer = []) => {
    saisieRapide({ texte, ignorer, apercu: true, liste: true }, { cle: null, erreurSousLeChamp: true })
      .then(({ data }) => {
        const lue = data?.lignes?.[0]
        if (!lue) return
        setRelues((r) => ({ ...r, [index]: { ...lue, texte, ignorer } }))
        setModifs((m) => {
          const titres = { ...m.titres }
          delete titres[index]
          return { ...m, titres }
        })
      })
      // sans relecture (réseau, refus), le titre tapé reste tel quel et part ainsi : rien n'est perdu, l'échec est dit
      .catch((err) => setErreurRelecture(frenchError(err)))
    setErreurRelecture('')
  }
  const surRelire = (index) => {
    const tape = modifs.titres[index]
    const ligne = vu?.lignes?.find((l) => l.index === index)
    if (tape === undefined || !ligne || tape.trim() === '' || tape === ligne.titre) return
    relire(index, tape)
  }
  const surRetirer = (index, jeton) => {
    const ligne = vu?.lignes?.find((l) => l.index === index)
    if (!ligne) return
    const deja = relues[index]
    const texte = deja?.texte ?? texteDeLigne({ ...ligne, titre: modifs.titres[index] ?? ligne.titre })
    relire(index, texte, [...(deja?.ignorer ?? []), { type: jeton.type, source: jeton.source }])
  }

  const aEnvoyer = useMemo(() => lignesACreer(vu, modifs, { cid, priorites, projets }), [vu, modifs, cid, priorites, projets])
  const nbProjets = compterProjets(aEnvoyer)
  const vide = aEnvoyer.length === 0

  return (
    <div className="colle-listes">
      <ApercuListe
        apercu={vu}
        modifs={modifs}
        priorites={priorites}
        projets={projets}
        nbCreer={aEnvoyer.length}
        nbProjets={nbProjets}
        onCocher={(index, valeur) => maj('cochees', index, valeur)}
        actions={<GestesDeLot cases={casesDeLApercu(vu, modifs)} onCocherLot={cocherLot} />}
        onTitre={(index, valeur) => maj('titres', index, valeur)}
        onRelire={surRelire}
        onRetirer={surRetirer}
        onEnTache={(collage) => maj('enTache', collage, !modifs.enTache[collage])}
        onSousTaches={(index) => maj('sousTaches', index, !modifs.sousTaches[index])}
        onProjet={(cle, choix) => maj('projets', cle, choix)}
        onPriorite={onPriorite}
      />
      {erreur || erreurRelecture ? <p className="erreur-champ" role="alert">{erreur || erreurRelecture}</p> : null}
      <p className="aide-champ">
        <button type="button" className="bouton discret" onClick={onAbandonner}>Abandonner la liste</button>
      </p>
      <div className="feuille-pied">
        <button type="button" className="bouton second" onClick={onCollerEncore}>Coller encore</button>
        <button
          type="button"
          className="bouton plein large"
          aria-disabled={vide || envoi || undefined}
          onClick={() => { if (!vide && !envoi) onCreer?.(aEnvoyer) }}
        >
          {`Créer ${accord(aEnvoyer.length, 'tâche')}`}
        </button>
      </div>
    </div>
  )
}
