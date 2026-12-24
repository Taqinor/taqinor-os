/* ============================================================================
   ACAL345 — L'UNIQUE ÉTAT D'ÉCRAN D'UNE SURFACE DE POSE (terrain ET ombrière).
   ----------------------------------------------------------------------------
   `ModeTerrain.jsx` (CAL89) et `Ombriere.jsx` (CAL91) portaient deux copies du
   même cycle : lecture du document (ACAL24), chargement paresseux du placeur
   `@roofpro/scene3d` (CALX50/51), relecture d'une surface déjà enregistrée,
   invalidation du plan quand une entrée du moteur change (ACAL25), choix /
   nouvelle surface, appel `moteur.pose`, enregistrement et suppression PAR id
   dans `poseSurfaces`. Deux copies d'un même aller-retour finissent par
   diverger (C-ACAL-034) : ce hook est la seule. Seuls changent, par écran, le
   genre de surface, le repère par défaut, le placeur chargé et les libellés.
   ========================================================================== */
import { useCallback, useEffect, useState, useRef } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import calepinageApi from '../../api/calepinageApi'
import { PARAM_CHAMP, useOuvrirChamp } from './atelier/ouvrirChamp'
import useDocumentCalepinage, { ecrireSection } from './useDocumentCalepinage'
import {
  documentSurfacePose, saisieDepuisSurface, reponseDepuisSurface,
  entreeMoteurChangee, surfacesDuGenre, pasMesure, champAvecPasConnu, remplacerSurface, retirerSurface, repereLibre,
} from './surfacePose'
import { motifChampVide, motifRefus } from './ModeTerrain.helpers'

/**
 * @param {object} o
 * @param {?(number|string)} o.idPropose  id passé par l'atelier (sinon `:id` de l'URL)
 * @param {string} o.kind            genre de surface (`KIND_SOL`, `KIND_OMBRIERE`)
 * @param {string} o.repereDefaut    repère quand la saisie n'en porte aucun
 * @param {object} o.saisieVide      la saisie initiale de l'écran
 * @param {string} o.nomPlaceur      export de `@roofpro/scene3d` à charger
 * @param {object} o.libelles        { enregistre, nonEnregistre, supprime, nonSupprime, echecPose }
 */
export default function useSurfacePose({
  idPropose, persister, documentVivant, kind, repereDefaut, saisieVide, nomPlaceur, libelles,
}) {
  // L'id vient de l'atelier (prop) ou, écran autonome, de l'URL.
  const { id: idUrl } = useParams()
  const calepinageId = idPropose ?? idUrl
  const [saisie, setSaisie] = useState(saisieVide)
  // ACAL24 — l'UNIQUE lecture du document (hook) : un échec donne `erreur`, jamais
  // un document vide ; l'écriture ne porte que la clé `poseSurfaces`.
  const doc = useDocumentCalepinage(calepinageId, { actif: persister })
  const [reponse, setReponse] = useState(null)
  const [enCours, setEnCours] = useState(false)
  const [message, setMessage] = useState(null)
  // CALX50/51 — le PLACEUR du builder, chargé à l'ouverture de l'écran
  // seulement : `scene3d` porte aussi la couche WebGL, qu'un import statique
  // ferait tomber dans le paquet de la route. Rangé dans un objet : une
  // fonction nue passée à `setState` serait lue comme une mise à jour.
  const [placeur, setPlaceur] = useState(null)
  const [placeurAbsent, setPlaceurAbsent] = useState(false)

  useEffect(() => {
    let annule = false
    // Les placeurs connus sont NOMMÉS (déstructuration) : un accès calculé
    // `mod[nomPlaceur]` gardait TOUT `scene3d` (exports du seul site public
    // compris) dans le morceau `roof-tool` — l'arbre ne pouvait plus élaguer.
    import('@roofpro/scene3d')
      .then(({ construireChampPose, construireOmbriere }) => {
        if (annule) return
        const fn = { construireChampPose, construireOmbriere }[nomPlaceur]
        if (typeof fn === 'function') {
          setPlaceur({ [nomPlaceur]: fn })
        } else {
          setPlaceurAbsent(true)
        }
      })
      .catch(() => { if (!annule) setPlaceurAbsent(true) })
    return () => { annule = true }
  }, [nomPlaceur])

  // RELECTURE — une surface déjà enregistrée revient telle quelle (une fois par
  // lecture serveur, jamais à une application locale d'une section écrite).
  const [lectureHydratee, setLectureHydratee] = useState(null)
  const [parametres] = useSearchParams()
  const surfaceDemandee = parametres.get('surface')
  // R26-9 — `?champ=` : le champ de l'angle à renseigner prend le focus marqué (`data-champ-vise`), même en Guidé.
  useOuvrirChamp(parametres.get(PARAM_CHAMP), kind)
  if (persister && doc.etat === 'ok' && lectureHydratee !== doc.generation) {
    setLectureHydratee(doc.generation)
    const duGenre = surfacesDuGenre(doc.document?.poseSurfaces, kind)
    // R26-9 — `?surface=<id>` (le lien d'un refus qui nomme ce champ) : CETTE surface, sinon la première.
    const premiere = duGenre.find((s) => String(s.id) === surfaceDemandee) ?? duGenre[0]
    if (premiere) {
      setSaisie((s) => ({ ...s, ...saisieDepuisSurface(premiere) }))
      // Le plan RECHARGÉ est celui du moteur : on le réaffiche sans le refaire.
      setReponse(reponseDepuisSurface(premiere))
    }
  }

  const surfaces = surfacesDuGenre(doc.document?.poseSurfaces, kind)
  const repereCourant = saisie.repere || repereDefaut
  const dejaEnregistree = surfaces.some((s) => s.id === repereCourant)

  // Lot 25 — la saisie qui entre au moteur porte un numéro : une réponse partie avec un numéro périmé (entrée changée
  // PENDANT le calcul) est écartée, jamais enregistrée sous une saisie qui n'est plus la sienne (tables et marqueur
  // d'un azimut, azimut d'un autre).
  const saisieMoteur = useRef(0)
  const majChamp = (cle, brut) => {
    setSaisie((s) => ({ ...s, [cle]: brut }))
    if (entreeMoteurChangee(cle)) saisieMoteur.current += 1
    // ACAL25 — le plan calculé ne vaut que pour la saisie qui l'a produit : dès
    // qu'une entrée du moteur change, il est invalidé (jamais un document mixte
    // contour 80 m / plan moteur 40 m).
    if (reponse && entreeMoteurChangee(cle)) {
      setReponse(null)
      setMessage('Une entrée du moteur a changé : recalculez le plan avant d’enregistrer.')
    }
  }

  // Une surface déjà enregistrée est rééditée (liste) ; « Nouvelle » en ouvre
  // une autre, sous un repère libre.
  // P99-04 — une saisie proposée ne remplit que les cases VIDES : ce qui est tapé ou relu reste.
  const proposer = useCallback((valeurs) => setSaisie((s) => Object.entries(valeurs).reduce(
    (suite, [cle, v]) => (suite[cle] === '' ? { ...suite, [cle]: v } : suite), s)), [])

  const choisirSurface = (surface) => {
    saisieMoteur.current += 1
    setSaisie((s) => ({ ...s, ...saisieDepuisSurface(surface) }))
    setReponse(reponseDepuisSurface(surface))
    setMessage(null)
  }
  const nouvelleSurface = () => {
    setSaisie((s) => ({
      ...s, repere: repereLibre(doc.document?.poseSurfaces, kind), label: '',
    }))
    saisieMoteur.current += 1
    setReponse(null)
    setMessage(null)
  }

  /** Soumet une demande DÉJÀ construite par l'écran ; `null` ⇒ `messageIncomplet`. Lot 25 — `repereTables` : le
   *  marqueur que mérite la réponse (demande tournée), recopié sur elle sous `_repereTables` ; `null` : rien. */
  const poser = (demande, messageIncomplet, extra, repereTables = null) => {
    if (!demande) {
      setMessage(messageIncomplet)
      return
    }
    setMessage(null)
    setEnCours(true)
    const numero = saisieMoteur.current
    Promise.resolve(calepinageApi.moteur.pose({ demande, ...extra }))
      .then((res) => {
        setEnCours(false)
        if (saisieMoteur.current !== numero) {
          setReponse(null)
          setMessage('Une entrée du moteur a changé : recalculez le plan avant d’enregistrer.')
          return
        }
        const data = res?.data ?? null
        setReponse(data && repereTables ? { ...data, _repereTables: repereTables } : data)
        setMessage(motifChampVide(res?.data, kind)) // T4-U4-019 — les mots du genre de surface
      })
      .catch((e) => {
        setEnCours(false)
        setReponse(null)
        setMessage(motifRefus(e?.response?.data) || libelles.echecPose)
      })
  }

  const ecrire = async (valeur, succes, relance, echec) => {
    const res = await ecrireSection({
      calepinageId, cle: 'poseSurfaces', valeur, empreinte: doc.empreinte, documentVivant, documentLu: doc,
    })
    if (res.ok) {
      doc.appliquerSection('poseSurfaces', valeur, res.empreinte)
      setMessage(res.avis ? `${succes} ${res.avis}` : succes)
    } else if (res.conflit) {
      setMessage(`La conception a changé ailleurs : elle est relue, ${relance}.`)
      doc.recharger()
    } else {
      setMessage(res.motif || echec)
    }
  }

  const enregistrer = async () => {
    if (doc.etat !== 'ok') return
    if (!reponse) {
      setMessage('Aucun plan du moteur : il n’y a rien à enregistrer.')
      return
    }
    // ACAL25 — la surface est remplacée PAR id : les autres surfaces restent. ACAL2073 — la surface enregistrée sous
    // ce repère est passée : un champ TRACÉ garde son contour (`contourM`, `vertices`, `areaM2`), jamais un rectangle.
    const enregistree = surfaces.find((s) => s.id === repereCourant) ?? null
    const valeur = remplacerSurface(
      doc.document?.poseSurfaces, documentSurfacePose(saisie, reponse, kind, enregistree),
    )
    await ecrire(valeur, libelles.enregistre, 'enregistrez de nouveau', libelles.nonEnregistre)
  }

  const supprimer = async () => {
    if (doc.etat !== 'ok' || !dejaEnregistree) return
    const valeur = retirerSurface(doc.document?.poseSurfaces, kind, repereCourant)
    await ecrire(valeur, libelles.supprime, 'recommencez', libelles.nonSupprime)
  }

  const plan = (reponse?.plans ?? [])[0] ?? null

  // Le placeur rendu aux écrans : un plan RELU n'a plus ses rangées, le pas mesuré à l'enregistrement
  // (`_pasRecharge`) est celui que l'écran affiche — le champ placé ne dit donc plus « pas non mesurable ».
  const pasConnu = plan ? (pasMesure(plan.rangees) ?? reponse?._pasRecharge ?? null) : null
  const placeurVu = placeur && typeof placeur[nomPlaceur] === 'function'
    ? { [nomPlaceur]: (...args) => champAvecPasConnu(placeur[nomPlaceur](...args), pasConnu) }
    : placeur

  return {
    calepinageId, saisie, doc, reponse, enCours, message, placeur: placeurVu, placeurAbsent,
    surfaces, repereCourant, dejaEnregistree, plan,
    majChamp, proposer, choisirSurface, nouvelleSurface, poser, enregistrer, supprimer,
  }
}
