import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import stockApi from '../../../../api/stockApi'
import { frenchError } from '../../../../lib/frenchError'
import { todayLocalIso } from '../../../../lib/dateLocale'
import { makeOpId } from '../../../../lib/offlineOutbox'
import { erreurComptageSeries } from '../../../../pages/stock/numerosSerie'
import { usePermissionAchats } from '../../useVoitPrixAchat'
import { adresses, lectures } from '../../commun/api'
import useLecture from '../../commun/useLecture'
import useEnvois from '../../commun/useEnvois'
import { composerNote, depuisBrouillon, entre, lignesServeur, nombre, resteDe, saisieDe, signature } from './modele'

const liste = (d) => d?.results ?? d ?? []

/* Stock L5 — réception d'une commande : lecture, saisie, brouillon, validation, annulation. */
export default function useReception({ telephone = false } = {}) {
  const [params] = useSearchParams()
  const commande = params.get('commande')
  const droit = usePermissionAchats('achats_receptionner')
  const lire = useCallback(async () => {
    if (!commande) {
      const { data } = await stockApi.getBonsCommandeFournisseur({ page_size: 200 })
      return { livraisons: liste(data), tronque: Boolean(data?.next) } // liste paginée : une page ne se compte pas
    }
    const [bc, br] = await Promise.all([
      stockApi.getBonCommandeFournisseur(commande),
      stockApi.getReceptionsFournisseur({ bon_commande: commande, statut: 'brouillon' }),
    ])
    const lignes = await Promise.all((bc.data.lignes ?? []).filter((l) => resteDe(l) > 0)
      .map(async (l) => ({ ...l, article: l.produit ? await lectures.produit(l.produit).catch(() => null) : null })))
    return { bc: bc.data, lignes, brouillon: liste(br.data)[0] ?? null }
  }, [commande])
  const lecture = useLecture(lire)
  const { donnees } = lecture
  const { envoyer } = useEnvois()
  const [saisie, setSaisie] = useState({})
  const [bl, setBl] = useState('')
  const [brouillon, setBrouillon] = useState(null)
  const [etat, setEtat] = useState({ encours: false, erreur: null, garde: false, gardee: false, fait: null, annule: false })
  const cles = useRef({})
  // La clé de la réception en un appel : la même pour un second appui ou une panne, neuve après une réussite.
  const [cleRecevoir, setCleRecevoir] = useState(makeOpId)

  useEffect(() => {
    if (!donnees?.lignes) return
    const reprise = depuisBrouillon(donnees.lignes, donnees.brouillon)
    setSaisie(reprise.saisie)
    setBl(reprise.bl)
    setBrouillon(donnees.brouillon)
  }, [donnees])

  const lignes = donnees?.lignes ?? []
  const changer = (l, valeurs) => setSaisie((s) => ({ ...s, [l.id]: { ...saisieDe(s, l), ...valeurs } }))
  const erreurSaisie = lignes.map((l) => erreurComptageSeries(saisieDe(saisie, l).series, Math.min(nombre(saisieDe(saisie, l).bon), resteDe(l)))).find(Boolean) ?? null
  const recu = entre(lignes, saisie)
  const rienAValider = !recu.some(([, n]) => n > 0)

  // Même corps renvoyé = même clé : un deuxième appui n'écrit jamais deux fois.
  const ecrireUneFois = (quoi, requete) => {
    const sig = `${quoi}:${JSON.stringify(requete)}`
    cles.current[sig] ||= makeOpId()
    return envoyer({ titre: `Réception ${donnees.bc.reference}`, ...requete, cle: cles.current[sig] })
  }

  const HORS_LIGNE = 'Sans réseau : le brouillon ne se garde pas. Validez : la réception partira au retour du réseau.'
  const sansReseau = () => typeof navigator !== 'undefined' && navigator.onLine === false

  /* UN seul appel, avec la clé : créée et confirmée ensemble, donc gardable sans réseau. Le nombre COMPTÉ part tel quel,
     le serveur dit ce qui est en trop. Un brouillon repris est ensuite annulé : il est remplacé par cette réception. */
  const recevoir = async () => {
    const receptions = lignesServeur(lignes, saisie).map(({ ligne_commande, ...reste }) => ({ ligne: ligne_commande, ...reste }))
    const r = await envoyer({
      titre: `Réception ${donnees.bc.reference}`, url: adresses.recevoir(donnees.bc.id),
      corps: { note: composerNote(lignes, saisie, bl), receptions }, cle: cleRecevoir,
    })
    if (brouillon) {
      await ecrireUneFois('jeter', { url: `${adresses.receptions}${brouillon.id}/annuler/`, corps: { statut_vu: 'brouillon' } }).catch(() => null)
    }
    if (r.etat === 'garde') return { gardee: true }
    setCleRecevoir(makeOpId())
    setBrouillon(null)
    return { gardee: false, fait: { id: r.donnees?.reception?.id ?? null, paires: recu, trop: r.donnees?.trop_recu ?? [] } }
  }

  /* Le serveur ne change pas les lignes d'un brouillon : des nombres différents l'annulent et en créent un. */
  const garder = async () => {
    const corpsLignes = lignesServeur(lignes, saisie)
    const note = composerNote(lignes, saisie, bl)
    if (brouillon && signature(brouillon.lignes ?? []) === signature(corpsLignes)) {
      if ((brouillon.note || '') !== note) {
        await ecrireUneFois('note', { methode: 'patch', url: `${adresses.receptions}${brouillon.id}/`, corps: { note } })
      }
      const suite = { ...brouillon, note }
      setBrouillon(suite)
      return suite
    }
    if (brouillon) {
      await ecrireUneFois('jeter', { url: `${adresses.receptions}${brouillon.id}/annuler/`, corps: { statut_vu: 'brouillon' } })
      setBrouillon(null)
    }
    const r = await ecrireUneFois('creer', { url: adresses.receptions, corps: { bon_commande: donnees.bc.id, date_reception: todayLocalIso(), note, lignes: corpsLignes } })
    if (r.etat === 'garde') return null
    setBrouillon(r.donnees)
    return r.donnees
  }

  const agir = async (geste) => {
    setEtat((e) => ({ ...e, encours: true, erreur: null }))
    try {
      const suite = await geste()
      setEtat((e) => ({ ...e, encours: false, ...suite }))
    } catch (erreur) {
      const dit = erreur?.response?.data
      setEtat((e) => ({ ...e, encours: false, erreur: dit?.detail || frenchError(erreur, "La réception n'est pas partie.") }))
    }
  }

  const garderBrouillon = () => agir(async () => {
    if (telephone && sansReseau()) return { erreur: HORS_LIGNE }
    return { garde: !(await garder()) }
  })
  const valider = () => agir(recevoir)
  const annuler = () => agir(async () => {
    const r = await ecrireUneFois('annuler', { url: `${adresses.receptions}${etat.fait.id}/annuler/`, corps: { statut_vu: 'confirme' } })
    return r.etat === 'garde' ? { erreur: "Sans réseau : l'annulation partira au retour du réseau." } : { annule: true }
  })

  return {
    commande, droit, lecture, bc: donnees?.bc, lignes, livraisons: donnees?.livraisons, tronque: donnees?.tronque, brouillon, saisie, bl, setBl, changer, setSaisie,
    recu, rienAValider, erreurSaisie, garderBrouillon, valider, annuler, ...etat,
    validable: droit && !rienAValider && !erreurSaisie && !etat.encours,
  }
}
