// Lot 73 — trois gestes annexes de l'atelier, sortis de pages/ventes/ToitureDesign.jsx (corps inchangés ;
// seuls l'enveloppe des hooks et les imports sont ajoutés).
import { useEffect, useState } from 'react'
import crmApi from '../../../api/crmApi'
import calepinageApi from '../../../api/calepinageApi'
import { store } from '../../../store'
import { normaliserTextureToit } from '../../crm/workspace/photoToit'
import { consommerReprise, construireCle, jetonVivant, lireBrouillon, memoriserReprise, poserJeton } from '../brouillon'
import { datesDeLignee, horodatagesSuivis, mettreEnAttente, oublierEnAttente, rangerEnAttente, retirerCopies } from '../brouillonGarde.js'
import { rebaserBrouillonPerime } from '../brouillonPerime.js'
import { creerStockageMiroir, formaterDateHeureBrouillon } from '../brouillonServeur.js'
import { resumerBrouillon } from '../brouillonResume.js'
import { ETAPES } from './parcoursGuide.js'
import { httpMessage, stockageBrouillonLocal, stockageSessionLocal } from './contexteAtelier.js'
import { isAnyFormDirty, rechargerSansGarde } from '../../../ui/useDirtyGuard'
import { SESSION_RESTORED_EVENT } from '../../../providers/session-bridge'

export function useConsultationPan({
  builderReady, sceneHydratee, hacherScene, sceneEstModifiee, gestionnaireBrouillonRef, hashSceneReferenceRef,
}) {
  useEffect(() => { // Lot 69 — « Voir » un pan (bouton de l'outil) consulte : un document propre avant le clic le reste après
    if (!builderReady || !sceneHydratee) return undefined
    let suite = null
    const surVoir = (e) => e.target?.closest?.('[data-area-select]')
    const avant = (e) => { // en capture : AVANT que l'outil ne change de pan
      if (!surVoir(e)) return
      const propre = !sceneEstModifiee()
      const brouillon = gestionnaireBrouillonRef.current?.preparerConsultation()
      suite = () => { if (propre) hashSceneReferenceRef.current = hacherScene(); brouillon?.() }
    }
    const apres = (e) => { if (surVoir(e)) { suite?.(); suite = null } }
    document.addEventListener('click', avant, true)
    document.addEventListener('click', apres)
    return () => { document.removeEventListener('click', avant, true); document.removeEventListener('click', apres) }
  }, [builderReady, sceneHydratee, hacherScene, sceneEstModifiee, gestionnaireBrouillonRef, hashSceneReferenceRef])
}

export function useReprisesBrouillon({
  builderApi, brouillonPropose, setBrouillonPropose, setGenError, calepinageId, utilisateurCourantId, hashBaseBrouillon,
  confirm = null,
}) {
  // CALX68 — décision du bandeau de reprise : « Reprendre » substitue le
  // layout du brouillon AVANT le boot du constructeur (le seul moment où
  // c'est possible — le builder n'expose aucune méthode de rechargement
  // post-boot) ; « Ignorer » (T4-X8-010 : « Effacer ce brouillon ») boote avec
  // le layout SERVEUR, sans y toucher — le document serveur reste intact dans
  // les deux cas.
  // ACAL84 — l'atelier a DÉJÀ booté sur la conception serveur (bandeau non
  // bloquant) : « Reprendre » mémorise le brouillon pour le PROCHAIN boot
  // (sessionStorage, consommé une fois par `useAtelierBoot`) puis recharge —
  // le seul moyen d'hydrater le constructeur sur un autre document.
  // « Effacer ce brouillon » ferme le bandeau ET efface ce brouillon (local et
  // copie serveur) : la conception serveur est déjà à l'écran (T4-X8-010).
  // La reconnexion sur place a réussi : la phrase « session expirée » part aussitôt (toute autre erreur reste).
  useEffect(() => {
    const lever = () => setGenError((erreur) => (erreur === httpMessage(401) ? null : erreur))
    window.addEventListener(SESSION_RESTORED_EVENT, lever)
    return () => window.removeEventListener(SESSION_RESTORED_EVENT, lever)
  }, [setGenError])
  // La reprise porte le jeton VIVANT du document (une section écrite l'avance sans changer la clé du brouillon en cours).
  useEffect(() => { poserJeton(hashBaseBrouillon) }, [calepinageId, utilisateurCourantId, hashBaseBrouillon])
  const ids = { calepinageId, utilisateurId: utilisateurCourantId }
  const cleCourante = construireCle({ ...ids, hashBase: hashBaseBrouillon })
  const reprendreBrouillon = async () => {
    const brouillon = brouillonPropose
    if (!brouillon) return
    // Constat 2 — le travail en cours quitte l'écran : UNE demande, ici, AVANT de rien mémoriser (celle du navigateur,
    // après coup, laissait la reprise en attente quand on restait). Rester ne laisse donc aucune trace.
    if (isAnyFormDirty() && typeof confirm === 'function') {
      const ok = await confirm({
        title: 'Reprendre ce brouillon ?',
        description: 'Les modifications non enregistrées à l’écran seront remplacées par ce brouillon. Pour les garder, enregistrez d’abord.',
        confirmLabel: 'Reprendre le brouillon', cancelLabel: 'Rester', destructive: true,
      })
      if (!ok) return
    }
    const vivant = jetonVivant(hashBaseBrouillon)
    const ok = memoriserReprise(stockageSessionLocal(), ids, brouillon.layout,
      { base: vivant, horodatage: brouillon.horodatage, remplace: brouillon.remplace })
    if (!ok) {
      setGenError('Reprise impossible : le stockage local de ce navigateur est indisponible.')
      return
    }
    // R105-2 — brouillon d'avant un changement fait ailleurs : re-rangé sous l'empreinte SERVIE (copie serveur comprise),
    // pour qu'un second rechargement le propose encore tant qu'il n'est pas enregistré.
    // Constats 3 et 4 — jamais par-dessus le travail en cours déjà rangé là : il garde sa place, le brouillon repris la sienne.
    if (brouillon.perime) {
      const base = stockageBrouillonLocal()
      const libre = [cleCourante, construireCle({ ...ids, hashBase: vivant })]
        .every((cle) => [undefined, brouillon.horodatage].includes(lireBrouillon(base, cle)?.horodatage))
      oublierEnAttente(ids, brouillon.horodatage) // il va avoir sa place : pas de copie à part
      if (libre && rangerEnAttente(base, ids)) {
        rebaserBrouillonPerime({
          storage: base, ...ids, hashBase: vivant,
          miroir: creerStockageMiroir({ base, calepinageId, envoyer: calepinageApi.calepinages.envoyerBrouillon }),
        }, brouillon)
      }
      // La page qui se ferme écrit encore le travail en cours : le brouillon repris sera rangé à part avant.
      mettreEnAttente(ids, { ...brouillon, base: vivant })
    }
    setBrouillonPropose(null)
    rechargerSansGarde() // déjà confirmé ci-dessus : le navigateur ne redemande pas
  }
  // T4-B4-002 — catalogue illisible : « Réessayer » garde le tracé courant pour la reprise (même porte que
  // « Reprendre le brouillon ») puis recharge l'atelier, qui relit le catalogue. Jamais un message mort.
  const reessayerCatalogue = () => {
    let layout = null
    try { layout = builderApi.current?.serializeLayout?.() ?? null } catch { layout = null }
    // Constat 2 — le tracé est gardé pour la reprise : rien à demander. Sans cette copie, la garde du navigateur demande.
    if (layout != null && memoriserReprise(stockageSessionLocal(), ids, layout, {
      base: jetonVivant(hashBaseBrouillon), horodatage: new Date().toISOString(), remplace: horodatagesSuivis(ids),
    })) rechargerSansGarde()
    else window.location.reload()
  }
  const ignorerBrouillon = async () => {
    // R105-5 — effacer un brouillon est sans retour : UNE confirmation, qui redit ce qu'il contient.
    const propose = brouillonPropose
    if (!propose) return
    if (typeof confirm === 'function') {
      const contenu = [formaterDateHeureBrouillon(propose.horodatage), resumerBrouillon(propose, ETAPES).texte].filter(Boolean).join(' — ')
      const ok = await confirm({
        title: 'Effacer ce brouillon ?',
        description: `Le brouillon non enregistré${contenu ? ` du ${contenu}` : ''} sera effacé pour de bon. La conception enregistrée n’est pas touchée.`,
        confirmLabel: 'Effacer le brouillon', cancelLabel: 'Garder le brouillon', destructive: true,
      })
      if (!ok) return
    }
    // T4-X8-010 — « Effacer ce brouillon » efface CE brouillon pour de bon, reconnu par son horodatage : toutes ses copies de
    // ce navigateur (clé courante, R105-2 ancienne clé, rangée à part) et, ACAL400, la copie SERVEUR. Constats 3 et 4 — le
    // travail fait depuis l'ouverture porte une autre date : il reste rangé, ici et sur le serveur.
    const base = stockageBrouillonLocal()
    consommerReprise(stockageSessionLocal(), ids) // reprise écartée remise en attente faute de place : effacée aussi
    const dates = datesDeLignee(propose) // lui et les états plus anciens du MÊME travail (copie serveur en retard)
    retirerCopies(base, ids, dates)
    dates.forEach((date) => oublierEnAttente(ids, date))
    setBrouillonPropose((actuel) => (actuel?.horodatage === propose.horodatage ? null : actuel))
    try {
      const auServeur = (await calepinageApi.calepinages.brouillon?.(calepinageId))?.data
      if (auServeur && !dates.includes(auServeur.horodatage)) return
      await calepinageApi.calepinages.effacerBrouillon?.(calepinageId)
    } catch { return /* serveur injoignable : sa copie n'est pas touchée, le bandeau la proposera à nouveau */ }
    // Le travail en cours a pu partir entre la lecture et l'effacement : sa copie serveur est renvoyée.
    const enCours = lireBrouillon(base, cleCourante)
    if (enCours && horodatagesSuivis(ids).includes(enCours.horodatage)) {
      creerStockageMiroir({ base, calepinageId, envoyer: calepinageApi.calepinages.envoyerBrouillon }).setItem(cleCourante, JSON.stringify(enCours))
    }
  }
  return { reprendreBrouillon, reessayerCatalogue, ignorerBrouillon }
}

/** VT13 — la texture de la photo réelle du toit de CE lead (`null` : rien à montrer). */
export function usePhotoToit(leadPourPhoto) {
  const [photoToitCharge, setPhotoToitCharge] = useState(null)
  // La texture est mémorisée AVEC l'id du lead : aucun `setState` synchrone
  // dans le corps de l'effet (react-hooks v7) et jamais la photo d'un lead
  // précédent — un id qui ne correspond plus n'est simplement pas lu.
  // R5D-N2 — un écran ne demande pas ce qu'il sait refusé : sans le droit de lire les leads (`crm_voir`, la permission de la
  // porte VT12 — un Technicien ne l'a pas), la photo n'est pas demandée (ni 403, ni toast à chaque ouverture, ni erreur de
  // console). Lue sur le store comme le reste de l'écran ; liste vide (compte hérité) ou store absent : on demande, le serveur juge.
  const droitLireLeads = () => {
    try {
      const permissions = store.getState()?.auth?.permissions
      return !Array.isArray(permissions) || permissions.length === 0 || permissions.includes('crm_voir')
    } catch { return true }
  }
  useEffect(() => {
    if (!leadPourPhoto || !droitLireLeads()) return undefined
    let annule = false
    crmApi.getLeadPhotoToit(leadPourPhoto)
      .then((res) => {
        if (!annule) {
          setPhotoToitCharge({
            leadId: leadPourPhoto, texture: normaliserTextureToit(res?.data),
          })
        }
      })
      .catch(() => {
        if (!annule) setPhotoToitCharge({ leadId: leadPourPhoto, texture: null })
      })
    return () => { annule = true }
  }, [leadPourPhoto])
  const photoToit = photoToitCharge && photoToitCharge.leadId === leadPourPhoto
    ? photoToitCharge.texture : null
  return photoToit
}
