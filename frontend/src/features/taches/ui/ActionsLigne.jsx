import { useCallback, useEffect, useRef, useState } from 'react'

import {
  attendreTache, classerErreur, creerProjet, listerTousLesProjets, marquerEssentiel, planifierTache,
  restaurerTache, supprimerTache, traiterLot, trancherTache,
} from '../../../api/tachesApi'
import { lireAgenda } from '../../../api/tachesApi'
import { frenchError } from '../../../lib/frenchError'
import { MESSAGE_EN_FILE, enfilerReport } from '../horsligne/captureQueue'
import { estEnLigne } from '../lib/enLigne'
import { annoncer, proposerAnnuler } from '../lib/gestes'
import { signalerEcrite } from '../lib/fiche'
import { demanderSerie } from '../lib/serie'
import { annulerEtRecaler, refusPerime, versionDe, versionVue, versionsVues } from '../lib/versions'
import { corpsQuand, quandAffiche, aujourdhuiIso, heureDuConflit, jourCourt, jourNomme } from '../lib/textes'
import SelecteurQuand, { ajouterJours } from './SelecteurQuand'

/* ============================================================================
   Raccord F2 — LE gestionnaire des actions d'une ligne de tâche (menu ⋯ et gestes de `LigneTache`), partagé par
   Aujourd'hui, Un projet, Recherche et l'Agenda : Choisir un jour · Reporter · Plus tard · Changer de projet (vers un
   projet · En attente de… · Priorité · ★ · Supprimer. Chaque geste est OPTIMISTE (la ligne change au toucher),
   réconcilié par la réponse, défait par le toast « Annuler » (`gestes/{id}/annuler/`) — jamais une relecture de
   toute la liste. Un refus remet la ligne comme avant et le DIT.

   L'écran fournit trois rappels sur SON état (et `apresEcriture(data)`, facultatif : la réponse d'une écriture, dont la
   `progression` du jour) :
     · `maj(id, champs)` — pose des champs sur la ligne (optimiste, puis réconciliation, puis retour arrière) ;
     · `retirer(item)` — retire la ligne et rend la fonction qui la remet (facultatif) ;
     · `sortApres(code, item, valeurs)` — vrai si, sur CET écran, la ligne quitte la liste après le geste
       (une tâche déplacée hors du projet affiché, par exemple). Supprimer la retire toujours.
   `actionsPropres` remplace un code par le geste propre de l'écran (Aujourd'hui garde son ★, qui la fait changer
   de section, et son « Lier une tâche » d'activité ERP).
   Hors ligne : reporter et choisir un jour partent dans la file (TCH100) ; le reste dit « Possible une fois
   connecté ». Textes : reference/textes.md §2.4, §2.15, §2.19.
   ========================================================================== */

const PHRASE_HORS_LIGNE = 'Possible une fois connecté'
/** Priorité 3/2/1/0 — lexique « Priorité haute / moyenne / basse / aucune ». */
const PRIORITES = [[3, 'haute'], [2, 'moyenne'], [1, 'basse'], [0, 'aucune']]
const CHAMPS_QUAND = ['jour_prevu', 'moment', 'heure_debut', 'quelque_jour']

const capitale = (texte) => texte.charAt(0).toUpperCase() + texte.slice(1)
const pris = (item, champs) => Object.fromEntries(champs.map((c) => [c, item[c] ?? null]))

/** TT-78 — « Dans 3 jours » sans agenda (hors ligne, lecture refusée) : un samedi ou un dimanche glisse au lundi. */
function dansTroisJours(aujourdhui) {
  let jour = ajouterJours(aujourdhui, 3)
  while ([0, 6].includes(new Date(`${jour}T00:00:00Z`).getUTCDay())) jour = ajouterJours(jour, 1)
  return jour
}

/** TT-78 — quand relancer : le jour tapé, sinon `prevu` (l'attente déjà datée), sinon dans 3 jours, au premier jour
 *  travaillé du compte (agenda). `actif` faux : rien n'est lu. */
// eslint-disable-next-line react-refresh/only-export-components -- partagé avec la fiche, à côté de son champ
export function useRelance(prevu, aujourdhui, actif = true) {
  const [tapee, setTapee] = useState(null)
  const [travaille, setTravaille] = useState(null)
  useEffect(() => {
    if (!actif || !estEnLigne()) return undefined
    let vivant = true
    const lire = async () => {
      try {
        const { data } = await lireAgenda({ du: ajouterJours(aujourdhui, 3), au: ajouterJours(aujourdhui, 16) })
        const ouvre = (data?.jours ?? []).find((j) => j.ouvre)
        if (vivant && ouvre) setTravaille(ouvre.jour)
      } catch {
        return // la proposition locale reste
      }
    }
    lire()
    return () => { vivant = false }
  }, [actif, aujourdhui])
  const proposee = travaille ?? dansTroisJours(aujourdhui)
  const valeur = tapee ?? (prevu && prevu >= aujourdhui ? prevu : proposee)
  return { valeur, proposee, choisir: setTapee }
}

export function ChampRelance({ id, relance, aujourdhui, onFin }) {
  return (
    <>
      <label className="fiche-label" htmlFor={id}>Quand relancer ?</label>
      <div className="puces">
        <button type="button" className="puce" aria-pressed={relance.valeur === relance.proposee}
          onClick={() => { relance.choisir(relance.proposee); onFin?.(relance.proposee) }}>
          Dans 3 jours
        </button>
      </div>
      <input id={id} type="date" className="champ chiffres" min={aujourdhui} value={relance.valeur}
        onChange={(e) => relance.choisir(e.target.value)} onBlur={(e) => onFin?.(e.target.value)} />
    </>
  )
}

export function FeuilleAttente({ item, aujourdhui = aujourdhuiIso(), onValider }) {
  const [texte, setTexte] = useState(item.en_attente_de ?? '')
  const relance = useRelance(item.statut === 'en_attente' ? item.jour_prevu : null, aujourdhui)
  const datee = relance.valeur >= aujourdhui
  // R3-060 — la feuille fermée (Échap, croix, voile, retour arrière) avec un nom tapé et pas validé : il est enregistré
  // quand même (le toast « En attente de : … · Annuler » le dit) — jamais perdu en silence
  const etat = useRef({ texte: item.en_attente_de ?? '', envoye: false })
  const valider = (t) => { etat.current.envoye = true; onValider(t, datee ? relance.valeur : relance.proposee) }
  const auDemontage = useRef(null)
  useEffect(() => {
    auDemontage.current = () => {
      const tape = etat.current.texte.trim()
      if (!etat.current.envoye && tape && tape !== (item.en_attente_de ?? '').trim()) valider(tape)
    }
  })
  useEffect(() => () => auDemontage.current?.(), [])
  return (
    <form className="choisir-jour" noValidate onSubmit={(e) => { e.preventDefault(); if (texte.trim() && datee) valider(texte.trim()) }}>
      <p className="carte-source">{item.titre}</p>
      <label className="fiche-label" htmlFor="tch-attente-qui">De qui ou de quoi ?</label>
      <input id="tch-attente-qui" type="text" className="champ" maxLength={200} value={texte}
        onChange={(e) => { etat.current.texte = e.target.value; setTexte(e.target.value) }} />
      <ChampRelance id="tch-attente-quand" relance={relance} aujourdhui={aujourdhui} />
      <button type="submit" className="bouton plein large" disabled={!texte.trim() || !datee}>En attente</button>
    </form>
  )
}

export function FeuillePriorite({ item, onChoisir }) {
  return (
    <div className="choisir-jour">
      <p className="carte-source">{item.titre}</p>
      <div className="puces" role="radiogroup" aria-label="Priorité">
        {PRIORITES.map(([valeur, libelle]) => (
          <button key={valeur} type="button" className="puce" role="radio" aria-checked={(item.priorite ?? 0) === valeur}
            onClick={() => onChoisir(valeur, libelle)}>
            {capitale(libelle)}
          </button>
        ))}
      </div>
    </div>
  )
}

export function FeuilleSupprimer({ item, onConfirmer }) {
  return (
    <div className="choisir-jour">
      <p className="carte-texte">{`Supprimer « ${item.titre} » ?`}</p>
      <button type="button" className="bouton danger large" onClick={onConfirmer}>Supprimer</button>
    </div>
  )
}

// eslint-disable-next-line react-refresh/only-export-components -- hook du gestionnaire, co-localisé avec ses feuilles (D-ENF22)
export function useActionsLigne({
  aujourdhui = aujourdhuiIso(), prochainJourOuvre = null, maj, retirer = null, sortApres = () => false, actionsPropres = {},
  apresEcriture = null, relire = null, // `relire` : l'écran compte ou range les lignes closes, il se relit après « Abandonner » et « Supprimer »
}) {
  const [feuille, setFeuille] = useState(null)
  const [projets, setProjets] = useState(null)
  const [conflit, setConflit] = useState(null)
  const fermer = useCallback(() => setFeuille(null), [])
  const rappels = useRef({ maj, retirer, sortApres, apresEcriture, relire })
  const relancer = useRef(null)
  useEffect(() => { rappels.current = { maj, retirer, sortApres, apresEcriture, relire } })

  /** Pose le changement sur la ligne (ou la sort) ; rend la fonction qui le défait. */
  const poser = useCallback((code, item, champs, valeurs = champs) => {
    const { maj: poserChamps, retirer: sortir, sortApres: sort } = rappels.current
    if (sortir && sort(code, item, valeurs)) return sortir(item) ?? (() => {})
    const avant = pris(item, Object.keys(champs))
    poserChamps(item.id, champs)
    return () => poserChamps(item.id, avant)
  }, [])

  /** « Annuler » : le serveur change la version de la tâche ; la ligne remise garde celle qu'il rend (F4 revue #7). */
  const annuler = useCallback(async (gesteId, item, defaire) => {
    const retour = await annulerEtRecaler(gesteId, [item.id])
    defaire()
    const version = versionDe(retour, item.id, null)
    if (version != null) rappels.current.maj(item.id, { lock_version: version })
  }, [])

  const echec = useCallback((err, defaire) => {
    defaire()
    const perime = refusPerime(err)
    annoncer(perime ?? frenchError(err))
    if (perime) signalerEcrite() // CONC — l'écran se relit
  }, [])

  const planifier = useCallback(async (item, quand, message, lockVersion = item.lock_version, serie = false) => {
    const corps = { ...corpsQuand(quand), lock_version: lockVersion }
    const vu = pris(quandAffiche(corps, item, aujourdhui), CHAMPS_QUAND)
    if (!estEnLigne()) {
      try {
        await enfilerReport(item, corps)
      } catch (err) {
        annoncer(frenchError(err))
        return
      }
      poser('planifier', item, vu)
      proposerAnnuler({ message: MESSAGE_EN_FILE, annonce: message })
      return
    }
    const defaire = poser('planifier', item, vu)
    try {
      const { data } = await planifierTache(item.id, corps)
      setConflit(null)
      if (data?.tache?.lock_version != null) rappels.current.maj(item.id, { lock_version: data.tache.lock_version })
      rappels.current.apresEcriture?.(data)
      const toast = { message, onAnnuler: data?.geste_id ? () => annuler(data.geste_id, item, defaire) : undefined }
      if (!serie || !demanderSerie({ tache: data?.tache, avant: item, toast })) proposerAnnuler(toast)
    } catch (err) {
      const classee = classerErreur(err)
      defaire()
      if (classee.code === 'conflit_version') {
        setConflit({
          heure: heureDuConflit(classee.actuel),
          onGarder: () => { setConflit(null); relancer.current?.(item, quand, message, classee.lockVersion ?? classee.actuel?.lock_version, serie) },
          onPrendre: () => { if (classee.actuel) rappels.current.maj(item.id, classee.actuel); setConflit(null) },
        })
        return
      }
      echec(err, () => {})
    }
  }, [poser, annuler, echec, aujourdhui])
  useEffect(() => { relancer.current = planifier }, [planifier])

  const reporter = useCallback((item) => {
    if (!prochainJourOuvre) return
    planifier(item, { jour_prevu: prochainJourOuvre }, `Reportée à ${jourNomme(prochainJourOuvre, aujourdhui)}`)
  }, [planifier, prochainJourOuvre, aujourdhui])

  const parLot = useCallback(async (item, action, valeurs, champs, message) => {
    const defaire = poser(action, item, champs, valeurs)
    try {
      const { data } = await traiterLot({ ids: [item.id], action, valeurs, ...versionsVues([item]) })
      const refus = (data?.refusees ?? []).find((r) => r.id === item.id)
      if (refus) {
        defaire()
        annoncer(refus.raison === 'introuvable' ? 'Supprimée sur un autre écran.' : 'Cette tâche a changé : rien n\'a été modifié.')
        signalerEcrite()
        return
      }
      proposerAnnuler({
        message,
        onAnnuler: data?.geste_id ? () => annuler(data.geste_id, item, defaire) : undefined,
      })
      // la version d'après : sans elle, le geste suivant sur cette ligne serait refusé à tort
      const version = data?.versions?.[item.id]
      if (version != null) rappels.current.maj(item.id, { lock_version: version })
    } catch (err) {
      echec(err, defaire)
    }
  }, [poser, echec, annuler])

  const deplacer = useCallback((item, projet) => {
    setFeuille(null)
    parLot(item, 'deplacer', { projet_id: projet.id }, { projet: { id: projet.id, nom: projet.nom, couleur: projet.couleur, priorite: projet.priorite } },
      `Déplacée dans « ${projet.nom} »`)
  }, [parLot])

  const nouveauProjet = useCallback(async (item, nom) => {
    setFeuille(null)
    try {
      const { data } = await creerProjet({ nom }, { erreurSousLeChamp: true })
      const cree = data?.projet ?? data
      setProjets((liste) => (liste ? [...liste, cree] : liste))
      deplacer(item, cree)
    } catch (err) {
      // la feuille est déjà fermée : le refus (409 `nom_pris`, `nom` déjà pris…) se VOIT dans le toast, et il est lu
      proposerAnnuler({ message: classerErreur(err).champs?.nom?.[0] ?? frenchError(err) })
    }
  }, [deplacer])

  const attendre = useCallback(async (item, texte, relancerLe) => {
    setFeuille(null)
    const defaire = poser('attente', item, {
      statut: 'en_attente', en_attente_de: texte, jour_prevu: relancerLe, moment: '', heure_debut: null, quelque_jour: false,
    })
    try {
      const { data } = await attendreTache(item.id, { en_attente_de: texte, relancer_le: relancerLe, ...versionVue(item) })
      if (data?.tache?.lock_version != null) rappels.current.maj(item.id, { lock_version: data.tache.lock_version })
      rappels.current.apresEcriture?.(data)
      proposerAnnuler({
        message: `En attente de : ${texte}`,
        onAnnuler: data?.geste_id ? () => annuler(data.geste_id, item, defaire) : undefined,
      })
    } catch (err) {
      echec(err, defaire)
    }
  }, [poser, echec, annuler])

  const essentiel = useCallback(async (item, suivant = !item.essentielle) => {
    const defaire = poser('essentiel', item, { essentielle: suivant })
    try {
      const { data } = await marquerEssentiel({ tache_id: item.id, essentielle: suivant })
      rappels.current.apresEcriture?.(data)
      proposerAnnuler({
        message: suivant ? 'Essentielle' : 'Plus essentielle',
        annonce: `${suivant ? 'Essentielle' : 'Plus essentielle'} : ${item.titre}`,
        onAnnuler: data?.geste_id ? () => annuler(data.geste_id, item, defaire) : undefined,
      })
    } catch (err) {
      echec(err, defaire)
    }
  }, [poser, echec, annuler])

  const supprimer = useCallback(async (item) => {
    setFeuille(null)
    const { retirer: sortir, maj: poserChamps } = rappels.current
    const remettre = sortir ? (sortir(item) ?? (() => {})) : (() => {})
    try {
      const { data: supprimee } = await supprimerTache(item.id)
      rappels.current.relire?.() // l'écran relit ses nombres (« x sur y », groupes)
      proposerAnnuler({
        message: 'Supprimée',
        onAnnuler: async () => {
          if (supprimee?.geste_id) {
            // « Annuler » côté serveur (A7) : rappels annulés remis, geste consommé. Une tâche modifiée depuis reste supprimée.
            const { data, taches } = await annulerEtRecaler(supprimee.geste_id, [item.id])
            const conflits = data?.conflits?.length ?? 0
            if (conflits > 0) { annoncer(`Annulé, sauf ${conflits} modifiée${conflits > 1 ? 's' : ''} depuis.`); return }
            remettre()
            if (taches[item.id]) poserChamps(item.id, { lock_version: taches[item.id].lock_version }) // la version rendue par le serveur
            rappels.current.relire?.()
            return
          }
          const { data } = await restaurerTache(item.id)
          remettre()
          if (data?.tache) poserChamps(item.id, { lock_version: data.tache.lock_version })
          rappels.current.relire?.()
        },
      })
    } catch (err) {
      echec(err, remettre)
    }
  }, [echec])

  // « Abandonner » du menu : le même appel, le même toast et le même « Annuler » que la fiche et « À revoir »
  const abandonner = useCallback(async (item) => {
    const { retirer: sortir } = rappels.current
    const defaire = sortir ? (sortir(item) ?? (() => {})) : poser('abandonner', item, { statut: 'annule' })
    try {
      const { data } = await trancherTache(item.id, { choix: 'abandonner', ...versionVue(item) })
      rappels.current.apresEcriture?.(data)
      rappels.current.relire?.() // l'écran relit ses nombres et ses groupes (« Abandonnées »)
      proposerAnnuler({
        message: 'Abandonnée',
        onAnnuler: data?.geste_id ? async () => {
          await annuler(data.geste_id, item, defaire)
          rappels.current.relire?.()
        } : undefined,
      })
    } catch (err) {
      echec(err, defaire)
    }
  }, [poser, echec, annuler])

  // la liste des projets n'est lue qu'une fois ; `prechargerProjets` la lit d'avance (clavier : `m` puis Entrée
  // tout de suite doit trouver la liste — F2 acceptation, P144.3)
  const lectureProjets = useRef(null)
  const lireProjets = useCallback(() => {
    if (!lectureProjets.current) {
      lectureProjets.current = listerTousLesProjets()
        .then((liste) => { setProjets(liste); return liste })
        .catch((err) => { lectureProjets.current = null; throw err })
    }
    return lectureProjets.current
  }, [])
  const prechargerProjets = useCallback(() => {
    if (projets) return
    lireProjets().catch((err) => { annoncer(frenchError(err)) })
  }, [projets, lireProjets])

  const ouvrirProjets = useCallback((item, { clavier = false } = {}) => {
    setFeuille({ type: 'projet', item, clavier })
    if (!projets) lireProjets().catch((err) => { setFeuille(null); annoncer(frenchError(err)) })
  }, [projets, lireProjets])

  /** Le rappel `onAction(code, item)` de `LigneTache` ; `{ clavier: true }` quand une touche l'a demandé. */
  const surAction = useCallback((code, item, options = {}) => {
    if (actionsPropres[code]) { actionsPropres[code](item); return }
    const reseau = code !== 'choisir_jour' && code !== 'reporter' && code !== 'reserve'
    if (reseau && !estEnLigne()) { annoncer(PHRASE_HORS_LIGNE); return }
    if (code === 'choisir_jour') setFeuille({ type: 'quand', item })
    else if (code === 'reporter') reporter(item)
    else if (code === 'reserve') planifier(item, { quelque_jour: true }, 'Plus tard')
    else if (code === 'deplacer') ouvrirProjets(item, options)
    else if (code === 'attente') setFeuille({ type: 'attente', item })
    else if (code === 'priorite') setFeuille({ type: 'priorite', item })
    else if (code === 'essentiel') essentiel(item)
    else if (code === 'abandonner') abandonner(item)
    else if (code === 'supprimer') setFeuille({ type: 'supprimer', item })
  }, [actionsPropres, reporter, planifier, ouvrirProjets, essentiel, abandonner])

  const item = feuille?.item
  let feuilleProps = null
  if (feuille?.type === 'quand') {
    feuilleProps = {
      ouverte: true, onFermer: fermer, titre: 'Quand ?', // R3-067 : la feuille du sélecteur Quand
      children: (
        <SelecteurQuand
          valeur={pris(item, CHAMPS_QUAND)} aujourdhui={aujourdhui} reporterA={prochainJourOuvre}
          onChoisir={(quand) => {
            setFeuille(null)
            const message = quand.quelque_jour ? 'Plus tard'
              : quand.jour_prevu ? `Prévue ${jourCourt(quand.jour_prevu, aujourdhui)}` : 'Sans jour'
            planifier(item, quand, message, undefined, true)
          }}
        />
      ),
    }
  } else if (feuille?.type === 'attente') {
    feuilleProps = { ouverte: true, onFermer: fermer, titre: 'En attente de…', children: <FeuilleAttente item={item} aujourdhui={aujourdhui} onValider={(t, le) => attendre(item, t, le)} /> }
  } else if (feuille?.type === 'priorite') {
    feuilleProps = {
      ouverte: true, onFermer: fermer, titre: 'Priorité',
      children: (
        <FeuillePriorite item={item} onChoisir={(valeur, libelle) => {
          setFeuille(null)
          if (valeur !== (item.priorite ?? 0)) parLot(item, 'prioriser', { priorite: valeur }, { priorite: valeur }, `Priorité ${libelle}`)
        }} />
      ),
    }
  } else if (feuille?.type === 'supprimer') {
    feuilleProps = { ouverte: true, onFermer: fermer, titre: 'Supprimer', children: <FeuilleSupprimer item={item} onConfirmer={() => supprimer(item)} /> }
  }

  const selecteurProjet = feuille?.type === 'projet' ? {
    ouverte: true,
    onFermer: fermer,
    titre: 'Changer de projet',
    projets: projets ?? [],
    chargement: projets === null,
    focusChamp: Boolean(feuille.clavier),
    valeur: item.projet?.id ?? null,
    sansProjet: false,
    onChoisir: (projetId) => { const projet = (projets ?? []).find((p) => p.id === projetId); if (projet) deplacer(item, projet) },
    onNouveau: (nom) => nouveauProjet(item, nom),
  } : null

  return { surAction, reporter, essentiel, prechargerProjets, feuille: feuilleProps, selecteurProjet, conflit }
}
