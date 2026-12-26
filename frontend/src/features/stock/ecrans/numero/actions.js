import { useRef, useState } from 'react'
import { useHasPermission, useHasRole } from '../../../../hooks/useHasPermission'
import { makeOpId } from '../../../../lib/offlineOutbox'
import { todayLocalIso } from '../../../../lib/dateLocale'
import { frenchError } from '../../../../lib/frenchError'
import savApi from '../../../../api/savApi'
import useEnvois from '../../commun/useEnvois'
import { adresses, ecrire } from '../../commun/api'
import { cleDe, RECLAMATIONS } from './donnees'

/* La garde du serveur pour écrire une réclamation : `IsResponsableOrAdmin` sur le module `sav`. Pour un rôle
   fin, un droit d'écriture du SAV (le Technicien a `sav_gerer`) ; compte hérité sans rôle : palier responsable. */
function useEcritGarantie() {
  const admin = useHasRole(['admin'])
  const herite = useHasPermission(null, [undefined, null, ''])
  const responsable = useHasRole(['responsable'])
  const droits = [
    useHasPermission('sav_gerer'), useHasPermission('equipement_gerer'), useHasPermission('sav_export'),
    useHasPermission('sav_reassign'), useHasPermission('sav_probleme_gerer'), useHasPermission('sav_repondre_client_externe'),
  ]
  return admin || (herite && responsable) || droits.some(Boolean)
}

/* « Signaler une panne » : ouvre la demande de garantie (statut « Ouvert », rien n'est envoyé au fabricant). */
export function useSignalement(fiche, relire) {
  const permis = useEcritGarantie()
  const { envoyer } = useEnvois()
  const [etat, setEtat] = useState({ de: null })
  const appareil = fiche?.unite.appareil
  const courant = etat.de === appareil?.id ? etat : {}
  // Une clé par appareil, la même tant que la demande n'a pas réussi ; le verrou arrête le second appui.
  const cles = useRef({})
  const verrou = useRef(false)
  const signaler = async () => {
    if (verrou.current) return
    verrou.current = true
    const de = appareil.id
    cles.current[de] ??= makeOpId()
    setEtat({ de, enCours: true })
    try {
      const reponse = await envoyer({
        titre: `Demande de garantie ${appareil.numero_serie}`, methode: 'post', url: RECLAMATIONS,
        corps: { equipement: de, date_signalement: todayLocalIso() }, cle: cles.current[de], gardable: false,
      })
      delete cles.current[de]
      setEtat({ de, fait: true, id: reponse.donnees?.id })
      relire()
    } catch (erreur) {
      setEtat({ de, erreur: frenchError(erreur, "La demande n'a pas été enregistrée.") })
    } finally {
      verrou.current = false
    }
  }
  const annuler = async () => {
    try {
      await ecrire('delete', `${RECLAMATIONS}${courant.id}/`)
      setEtat({ de: null })
      relire()
    } catch (erreur) {
      setEtat({ ...courant, erreur: frenchError(erreur, "La demande n'a pas été annulée.") })
    }
  }
  return { permis: permis && Boolean(appareil), ...courant, signaler, annuler }
}

/* « Prendre celui-ci » : le numéro libre tenu en main remplace le numéro promis au chantier. « Annuler » repasse par la
   même route, numéros inversés. Une clé par échange, la même tant qu'il n'a pas réussi ; le verrou arrête le second appui. */
export function useEchange(fiche, relire) {
  const { envoyer } = useEnvois()
  const [etat, setEtat] = useState({ de: null })
  const de = fiche ? cleDe(fiche.unite) : null
  const courant = etat.de === de ? etat : {}
  const cles = useRef({})
  const verrou = useRef(false)
  const envoi = async (corps, apres) => {
    if (verrou.current) return
    verrou.current = true
    const geste = [corps.installation, corps.produit, corps.numero_promis, corps.numero].join('|')
    cles.current[geste] ??= makeOpId()
    setEtat({ ...courant, de, erreur: null, enCours: true })
    try {
      await envoyer({ titre: `Échange ${corps.numero}`, methode: 'post', url: adresses.echangerNumero, corps, cle: cles.current[geste], gardable: false })
      delete cles.current[geste]
      setEtat({ de, ...apres })
      relire()
    } catch (erreur) {
      setEtat({ ...courant, de, enCours: false, erreur: frenchError(erreur, "L'échange n'a pas abouti.") })
      if (erreur?.response?.status === 409) relire()
    } finally {
      verrou.current = false
    }
  }
  const prendre = ({ id, serie }) => {
    const corps = { installation: id, produit: fiche.frise.produit_id, numero_promis: serie, numero: fiche.frise.numero_serie }
    return envoi(corps, { fait: true, inverse: { ...corps, numero_promis: corps.numero, numero: serie } })
  }
  const annuler = () => envoi(courant.inverse, {})
  return { ...courant, id: Boolean(courant.inverse), prendre, annuler }
}

/* Étiquette imprimable : la route du parc, ouverte dans un onglet. `null` sans le droit ou sans appareil. */
export function useEtiquette(fiche) {
  const voir = useHasPermission('equipement_voir')
  const responsable = useHasRole(['responsable', 'admin'])
  const [erreur, setErreur] = useState(null)
  const id = fiche?.unite.appareil?.id
  if (!id || !(voir || responsable)) return { imprimer: null, erreur: null }
  const imprimer = async () => {
    const fenetre = window.open('', '_blank')
    setErreur(null)
    try {
      const res = await savApi.etiquettesEquipements([id], { public: false })
      const url = URL.createObjectURL(new Blob([res.data], { type: 'text/html' }))
      if (fenetre && !fenetre.closed) fenetre.location = url
      else window.open(url, '_blank', 'noopener')
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch {
      fenetre?.close()
      setErreur("L'étiquette n'a pas pu être préparée.")
    }
  }
  return { imprimer, erreur }
}
