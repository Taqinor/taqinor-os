import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import stockApi from '../../../../api/stockApi'
import { frenchError } from '../../../../lib/frenchError'
import { makeOpId } from '../../../../lib/offlineOutbox'
import { erreurComptageSeries, parseSeries } from '../../../../pages/stock/numerosSerie'
import { usePermissionAchats } from '../../useVoitPrixAchat'
import { adresses, lectures } from '../../commun/api'
import useLecture from '../../commun/useLecture'
import useEnvois from '../../commun/useEnvois'
import {
  bons, depuisBrouillon, entre, lignesServeur, nombre, nomCourt, photosServies, recusSelon, resteDe, saisieDe, totalAbimes, trierBrouillons,
} from './modele'
import { envoyerPhotos, preparerPhotos } from './photos'
import { bilanEnvoi, garder } from './serveur'
import { toastError } from '../../../../lib/toast'

const liste = (d) => d?.results ?? d ?? []
const REPOS = { encours: false, erreur: null, garde: false, gardee: false, partie: false, fait: null, annule: false, avis: null }

/* Stock L5 — réception d'UNE commande (l'écran est remonté par `key={commande}`) : lecture, saisie, brouillon,
   validation, annulation. */
export default function useReception({ telephone = false } = {}) {
  const [params] = useSearchParams()
  const commande = params.get('commande')
  const droit = usePermissionAchats('achats_receptionner')
  const lire = useCallback(async () => {
    if (!commande) {
      const { data } = await stockApi.getBonsCommandeFournisseur({ statut: 'envoye', page_size: 200 })
      return { livraisons: liste(data), tronque: Boolean(data?.next) } // liste paginée : une page ne se compte pas
    }
    const [bc, br] = await Promise.all([
      stockApi.getBonCommandeFournisseur(commande),
      stockApi.getReceptionsFournisseur({ bon_commande: commande }),
    ])
    const lignes = await Promise.all((bc.data.lignes ?? []).filter((l) => resteDe(l) > 0)
      .map(async (l) => ({ ...l, article: l.produit ? await lectures.produit(l.produit).catch(() => null) : null })))
    const tri = trierBrouillons(liste(br.data))
    // Les abîmés et le numéro du bon ne sont servis que par la fiche de la réception.
    const fiche = tri.brouillon ? await stockApi.getReceptionFournisseur(tri.brouillon.id).then((r) => r.data).catch(() => null) : null
    const connues = liste(br.data).map((r) => r.id)
    return { bc: bc.data, lignes, connues, brouillon: tri.brouillon && { ...tri.brouillon, ...fiche }, perimes: tri.perimes, autres: tri.autres }
  }, [commande])
  const lecture = useLecture(lire)
  const { donnees, relire } = lecture
  const { envoyer, gardes = [], refuses = [] } = useEnvois()
  const [saisie, setSaisie] = useState({})
  const [bl, setBl] = useState('')
  const [photosBon, setPhotosBon] = useState([])
  const [brouillon, setBrouillon] = useState(null)
  const [etat, setEtat] = useState(REPOS)
  const [jetes, setJetes] = useState([])
  const dernier = useRef(null)
  const monte = useRef(true)
  useEffect(() => { monte.current = true; return () => { monte.current = false } }, [])
  // La clé de la réception en un appel : la même pour un second appui ou une panne, neuve après une réussite.
  const [cleRecevoir, setCleRecevoir] = useState(makeOpId)

  useEffect(() => {
    if (!donnees?.lignes) return
    const reprise = depuisBrouillon(donnees.lignes, donnees.brouillon)
    setSaisie(reprise.saisie)
    setBl(reprise.bl)
    setBrouillon(donnees.brouillon)
  }, [donnees])

  // Une réception de CETTE commande qui attend sur le téléphone : on le dit, et on ne la ressaisit pas.
  const adresse = commande ? adresses.recevoir(commande) : null
  const attente = gardes.find((g) => g.url === adresse) ?? null
  const refus = refuses.find((g) => g.url === adresse) ?? null
  const attendait = useRef(null)
  useEffect(() => {
    if (etat.encours) return
    const avant = attendait.current
    attendait.current = attente ? { corps: attente.corps, lignes: donnees?.lignes ?? [], connues: donnees?.connues ?? [] } : null
    if (avant && !attente && !refus && !etat.fait) {
      setEtat({ ...REPOS, partie: true })
      relire()
      bilanEnvoi(commande, avant).then((bilan) => bilan && setEtat((e) => (e.partie ? { ...e, partie: bilan } : e))).catch(() => {})
    }
  }, [attente, refus, etat.encours, etat.fait, relire, commande, donnees])

  const lignes = donnees?.lignes ?? []
  const changer = (l, valeurs) => setSaisie((s) => ({ ...s, [l.id]: { ...saisieDe(s, l), ...valeurs } }))
  const erreurSaisie = lignes.map((l) => {
    const s = saisieDe(saisie, l)
    return erreurComptageSeries(s.series, Math.min(nombre(s.bon), resteDe(l))) || erreurComptageSeries(s.seriesAbimes, nombre(s.abime))
  }).find(Boolean) ?? null
  const recu = entre(lignes, saisie)
  const rienAValider = !recu.some(([, n]) => n > 0) && totalAbimes(lignes, saisie) === 0

  /* Un envoi resté sans réponse et redemandé à l'identique garde sa clé ; après une réussite, ou après un autre geste,
     elle est neuve : 70, puis 71, puis 70 sont trois écritures. */
  const ecrire = async (requete) => {
    const sig = JSON.stringify(requete)
    if (dernier.current?.sig !== sig) dernier.current = { sig, cle: makeOpId() }
    const r = await envoyer({ titre: `Réception ${donnees.bc.reference}`, ...requete, cle: dernier.current.cle })
    if (r.etat === 'envoye') dernier.current = null
    return r
  }

  const HORS_LIGNE = 'Sans réseau : le brouillon ne se garde pas. Validez : la réception partira au retour du réseau.'
  const sansReseau = () => typeof navigator !== 'undefined' && navigator.onLine === false
  const numeroBon = () => (bl.trim() ? { numero_bon: bl.trim() } : {})
  const nombrePhotos = () => photosBon.length + lignes.reduce((t, l) => t + saisieDe(saisie, l).photos.length, 0)

  const photographier = async (reception, photos) => {
    const ratees = await envoyerPhotos(envoyer, reception, photos)
    if (!monte.current) {
      if (ratees.length) toastError(`${ratees.length} photo(s) de la réception ${donnees.bc.reference} non envoyée(s). Gardez-les sur le téléphone.`)
      return
    }
    setEtat((e) => (e.fait ? { ...e, fait: { ...e.fait, ratees } } : e))
  }

  /* UN seul appel, avec la clé : créée et confirmée ensemble, donc gardable sans réseau. Le nombre COMPTÉ part tel quel,
     le serveur dit ce qui est en trop. Le brouillon repris part avec (`brouillon`) : le serveur l'annule dans la même
     transaction, rien n'est annulé si la réception est refusée. */
  const recevoir = async () => {
    const receptions = lignesServeur(lignes, saisie).map(({ ligne_commande, ...reste }) => ({ ligne: ligne_commande, ...reste }))
    const r = await envoyer({
      titre: `Réception ${donnees.bc.reference}`, url: adresses.recevoir(donnees.bc.id),
      corps: { ...numeroBon(), ...(brouillon ? { brouillon: brouillon.id } : {}), receptions }, cle: cleRecevoir,
    })
    if (r.etat === 'garde') {
      setCleRecevoir(makeOpId())
      return { gardee: true, avis: nombrePhotos() ? 'Les photos ne se gardent pas sans réseau : gardez-les sur le téléphone.' : null }
    }
    const servi = r.donnees ?? {}
    const fait = {
      id: servi.reception?.id ?? null, paires: recusSelon(bons(lignes, saisie), servi.trop_recu), trop: servi.trop_recu ?? [], ratees: [],
      abimes: lignes.map((l) => [l, nombre(saisieDe(saisie, l).abime)]),
      abimesPerdus: receptions.some((x) => x.abimes) && !Array.isArray(servi.abimes),
      brouillonOuvert: brouillon && servi.brouillon_annule !== true ? brouillon.reference : null,
    }
    const photos = preparerPhotos(servi, lignes, photosBon, (l) => saisieDe(saisie, l), makeOpId)
    setCleRecevoir(makeOpId())
    setBrouillon(null)
    if (photos.length) {
      if (fait.id) photographier(fait.id, photos)
      else fait.ratees = photos
    }
    return { gardee: false, fait }
  }

  const agir = async (geste) => {
    setEtat((e) => ({ ...e, encours: true, erreur: null, garde: false, partie: false, avis: null }))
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
    const suite = await garder({
      bc: donnees.bc, brouillon, corpsLignes: lignesServeur(lignes, saisie), bl: bl.trim(), horsLigne: sansReseau(), ecrire, setBrouillon,
    })
    return nombrePhotos() && !suite.erreur ? { avis: 'Les photos ne sont pas gardées avec le brouillon.', ...suite } : suite
  })
  const valider = () => agir(recevoir)
  const jeter = (perime) => agir(async () => {
    const r = await ecrire({ url: `${adresses.receptions}${perime.id}/annuler/`, corps: { statut_vu: 'brouillon' } })
    if (r.etat === 'garde') return { avis: "Sans réseau : l'annulation partira au retour du réseau." }
    setJetes((j) => [...j, perime.id])
    return {}
  })
  const reprendrePhotos = () => photographier(etat.fait.id, etat.fait.ratees)
  const annuler = () => agir(async () => {
    const r = await ecrire({ url: `${adresses.receptions}${etat.fait.id}/annuler/`, corps: { statut_vu: 'confirme' } })
    return r.etat === 'garde' ? { erreur: "Sans réseau : l'annulation partira au retour du réseau." } : { annule: true }
  })

  return {
    commande, droit, lecture, bc: donnees?.bc, lignes, livraisons: donnees?.livraisons, tronque: donnees?.tronque,
    perimes: (donnees?.perimes ?? []).filter((r) => !jetes.includes(r.id)), autres: (donnees?.autres ?? []).filter((r) => !jetes.includes(r.id)), brouillon, jeter,
    photosOubliees: lignes.filter((l) => !nombre(saisieDe(saisie, l).abime) && saisieDe(saisie, l).photos.length + photosServies(brouillon, l).length > 0).map(nomCourt), saisie, bl, setBl, changer, setSaisie, photosBon, setPhotosBon,
    photosSaisies: nombrePhotos(), series: lignes.map((l) => [l, parseSeries(saisieDe(saisie, l).series).length]),
    attente: etat.encours ? null : attente, refus: etat.encours ? null : refus,
    recu, rienAValider, erreurSaisie, garderBrouillon, valider, annuler, reprendrePhotos, ...etat,
    validable: droit && !rienAValider && !erreurSaisie && !etat.encours,
  }
}
