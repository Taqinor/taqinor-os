import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import stockApi from '../../../../api/stockApi'
import { frenchError } from '../../../../lib/frenchError'
import { todayLocalIso } from '../../../../lib/dateLocale'
import { makeOpId } from '../../../../lib/offlineOutbox'
import { erreurComptageSeries, parseSeries } from '../../../../pages/stock/numerosSerie'
import { usePermissionAchats } from '../../useVoitPrixAchat'
import { adresses, lectures } from '../../commun/api'
import useLecture from '../../commun/useLecture'
import useEnvois from '../../commun/useEnvois'
import {
  depuisBrouillon, entre, lignesDuBrouillon, lignesServeur, nombre, resteDe, saisieDe, signature, totalAbimes, trierBrouillons,
} from './modele'
import { envoyerPhotos, preparerPhotos } from './photos'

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
    return { bc: bc.data, lignes, brouillon: tri.brouillon && { ...tri.brouillon, ...fiche }, perimes: tri.perimes, autres: tri.autres }
  }, [commande])
  const lecture = useLecture(lire)
  const { donnees, relire } = lecture
  const { envoyer, gardes = [], refuses = [] } = useEnvois()
  const [saisie, setSaisie] = useState({})
  const [bl, setBl] = useState('')
  const [photosBon, setPhotosBon] = useState([])
  const [brouillon, setBrouillon] = useState(null)
  const [etat, setEtat] = useState(REPOS)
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

  // Une réception de CETTE commande qui attend sur le téléphone : on le dit, et on ne la ressaisit pas.
  const adresse = commande ? adresses.recevoir(commande) : null
  const attente = gardes.find((g) => g.url === adresse) ?? null
  const refus = refuses.find((g) => g.url === adresse) ?? null
  const attendait = useRef(false)
  useEffect(() => {
    if (etat.encours) return
    const avant = attendait.current
    attendait.current = Boolean(attente)
    if (avant && !attente && !refus && !etat.fait) {
      setEtat({ ...REPOS, partie: true })
      relire()
    }
  }, [attente, refus, etat.encours, etat.fait, relire])

  const lignes = donnees?.lignes ?? []
  const changer = (l, valeurs) => setSaisie((s) => ({ ...s, [l.id]: { ...saisieDe(s, l), ...valeurs } }))
  const erreurSaisie = lignes.map((l) => {
    const s = saisieDe(saisie, l)
    return erreurComptageSeries(s.series, Math.min(nombre(s.bon), resteDe(l))) || erreurComptageSeries(s.seriesAbimes, nombre(s.abime))
  }).find(Boolean) ?? null
  const recu = entre(lignes, saisie)
  const rienAValider = !recu.some(([, n]) => n > 0) && totalAbimes(lignes, saisie) === 0

  // Même corps renvoyé = même clé : un deuxième appui n'écrit jamais deux fois.
  const ecrireUneFois = (quoi, requete) => {
    const sig = `${quoi}:${JSON.stringify(requete)}`
    cles.current[sig] ||= makeOpId()
    return envoyer({ titre: `Réception ${donnees.bc.reference}`, ...requete, cle: cles.current[sig] })
  }

  const HORS_LIGNE = 'Sans réseau : le brouillon ne se garde pas. Validez : la réception partira au retour du réseau.'
  const sansReseau = () => typeof navigator !== 'undefined' && navigator.onLine === false
  const numeroBon = () => (bl.trim() ? { numero_bon: bl.trim() } : {})
  const nombrePhotos = () => photosBon.length + lignes.reduce((t, l) => t + saisieDe(saisie, l).photos.length, 0)

  const photographier = async (reception, photos) => {
    const ratees = await envoyerPhotos(envoyer, reception, photos)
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
      id: servi.reception?.id ?? null, paires: recu, trop: servi.trop_recu ?? [], ratees: [],
      abimes: lignes.map((l) => [l, nombre(saisieDe(saisie, l).abime)]),
      abimesPerdus: receptions.some((x) => x.abimes) && !Array.isArray(servi.abimes),
      brouillonOuvert: brouillon && servi.brouillon_annule !== true ? brouillon.reference : null,
    }
    const photos = preparerPhotos(servi, lignes, photosBon, (l) => saisieDe(saisie, l).photos, makeOpId)
    setCleRecevoir(makeOpId())
    setBrouillon(null)
    if (photos.length) {
      if (fait.id) photographier(fait.id, photos)
      else fait.ratees = photos
    }
    return { gardee: false, fait }
  }

  /* Le serveur ne change pas les lignes d'un brouillon : des nombres différents en créent un NOUVEAU, puis seulement
     l'ancien est annulé. Une création refusée ou gardée ne détruit rien. */
  const garder = async () => {
    const corpsLignes = lignesServeur(lignes, saisie)
    if (brouillon && signature(lignesDuBrouillon(brouillon)) === signature(corpsLignes)) {
      if ((brouillon.numero_bon || '') !== bl.trim()) {
        await ecrireUneFois('numero', { methode: 'patch', url: `${adresses.receptions}${brouillon.id}/`, corps: { numero_bon: bl.trim() } })
      }
      const suite = { ...brouillon, numero_bon: bl.trim() }
      setBrouillon(suite)
      return {}
    }
    const r = await ecrireUneFois('creer', {
      url: adresses.receptions,
      corps: { bon_commande: donnees.bc.id, date_reception: todayLocalIso(), ...numeroBon(), lignes: corpsLignes },
    })
    if (r.etat === 'garde') return { garde: true }
    setBrouillon(r.donnees)
    if (!brouillon) return {}
    try {
      await ecrireUneFois('jeter', { url: `${adresses.receptions}${brouillon.id}/annuler/`, corps: { statut_vu: 'brouillon' } })
      return {}
    } catch {
      return { avis: `Le nouveau brouillon est gardé, mais ${brouillon.reference} n'a pas été annulé.` }
    }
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
    const suite = await garder()
    return nombrePhotos() ? { avis: 'Les photos ne sont pas gardées avec le brouillon.', ...suite } : suite
  })
  const valider = () => agir(recevoir)
  const reprendrePhotos = () => photographier(etat.fait.id, etat.fait.ratees)
  const annuler = () => agir(async () => {
    const r = await ecrireUneFois('annuler', { url: `${adresses.receptions}${etat.fait.id}/annuler/`, corps: { statut_vu: 'confirme' } })
    return r.etat === 'garde' ? { erreur: "Sans réseau : l'annulation partira au retour du réseau." } : { annule: true }
  })

  return {
    commande, droit, lecture, bc: donnees?.bc, lignes, livraisons: donnees?.livraisons, tronque: donnees?.tronque,
    perimes: donnees?.perimes ?? [], autres: donnees?.autres ?? [], brouillon, saisie, bl, setBl, changer, setSaisie, photosBon, setPhotosBon,
    photosSaisies: nombrePhotos(), series: lignes.map((l) => [l, parseSeries(saisieDe(saisie, l).series).length]),
    attente: etat.encours ? null : attente, refus: etat.encours ? null : refus,
    recu, rienAValider, erreurSaisie, garderBrouillon, valider, annuler, reprendrePhotos, ...etat,
    validable: droit && !rienAValider && !erreurSaisie && !etat.encours,
  }
}
