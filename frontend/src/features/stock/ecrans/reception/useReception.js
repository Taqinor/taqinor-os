import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useSelector } from 'react-redux'
import stockApi from '../../../../api/stockApi'
import { frenchError } from '../../../../lib/frenchError'
import { makeOpId } from '../../../../lib/offlineOutbox'
import { erreurComptageSeries, parseSeries } from '../../../../pages/stock/numerosSerie'
import { usePermissionAchats } from '../../useVoitPrixAchat'
import { adresses, lectures } from '../../commun/api'
import useLecture from '../../commun/useLecture'
import useEnvois from '../../commun/useEnvois'
import {
  autresServeur, bons, depuisBrouillon, entre, lignesDuBrouillon, lignesServeur, nomAutre, nombre, nomCourt, photosServies, recusSelon, resteDe, saisieDe, surLaSaisie, totalAbimes, trierBrouillons,
} from './modele'
import { envoyerPhotos, preparerPhotos } from './photos'
import { bilanEnvoi, contenu, dejaValidee, relu, retrouver } from './serveur'
import useGarder, { sansReseau } from './useGarder'
import useApresFile, { retenirEnvois } from './useApresFile'
import { lireLocal, nomLocal, oublierLocal } from './local'
import { PAS_PARTI } from '../mouvements/lignesGeste'
import { toastError } from '../../../../lib/toast'

const liste = (d) => d?.results ?? d ?? []
const PAS_SUR_LA_COMMANDE = 'Gardé sur cet appareil, pas encore sur la commande.'
const REPOS = { encours: false, erreur: null, gardee: false, partie: false, fait: null, annule: false, avis: null, conflit: false, vise: null }

/* Stock L5 — réception d'UNE commande (l'écran est remonté par `key={commande}`) : lecture, saisie, brouillon,
   validation, annulation. */
export default function useReception({ telephone = false } = {}) {
  const [params] = useSearchParams()
  const commande = params.get('commande')
  const droit = usePermissionAchats('achats_receptionner')
  const user = useSelector((s) => s.auth?.user)
  const moi = user?.username
  const nom = nomLocal(user, commande)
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
    const brouillon = tri.brouillon && { ...tri.brouillon, ...fiche }
    const enPlus = await Promise.all((brouillon?.autres ?? []).map(async (x) => ({
      produit: x.produit, quantite: nombre(x.quantite), series: (x.numeros_serie ?? []).join(', '), nom: x.produit_nom ?? x.nom,
      article: await lectures.produit(x.produit).catch(() => null),
    })))
    const confirmees = liste(br.data).filter((r) => r.statut === 'confirme').map((r) => r.id)
    // Ce qui était gardé sur l'appareil se reprend, sauf si une réception a été validée depuis, ou s'il est déjà au serveur.
    let local = lireLocal(nom)
    const depasse = Boolean(local) && confirmees.some((id) => !local.confirmees.includes(id))
    const deja = Boolean(local && brouillon) && contenu(local.lignes, local.autres, local.bl)
      === contenu(lignesDuBrouillon(brouillon), brouillon.autres, brouillon.numero_bon)
    if (depasse || deja) { oublierLocal(nom); local = null }
    const gardes = local && await Promise.all(local.enPlus.map(async (x) => ({ ...x, article: await lectures.produit(x.produit).catch(() => null) })))
    return {
      bc: bc.data, lignes, connues, confirmees, brouillon, enPlus, perimes: tri.perimes, autres: tri.autres,
      local: local && { ...local, enPlus: gardes }, depasse,
    }
  }, [commande, nom])
  const lecture = useLecture(lire)
  const { donnees, relire } = lecture
  const { envoyer, gardes = [], refuses = [] } = useEnvois()
  const [saisie, setSaisie] = useState({})
  const [bl, setBl] = useState('')
  const [photosBon, setPhotosBon] = useState([])
  const [brouillon, setBrouillon] = useState(null)
  const [enPlus, setEnPlus] = useState([])
  // Les champs qui affichent un nombre refusé (« 1.5 ») : rien ne part tant qu'il en reste un.
  const [refusees, setRefusees] = useState([])
  const signalerRefus = useCallback((cle, oui) => setRefusees((r) => (r.includes(cle) === oui ? r : oui ? [...r, cle] : r.filter((x) => x !== cle))), [])
  const [etat, setEtat] = useState(REPOS)
  const [jetes, setJetes] = useState([])
  // La saisie attend sur l'appareil : `repris` quand l'écran vient de la reprendre.
  const [attend, setAttend] = useState(null)
  const [repriseA, setRepriseA] = useState(null)
  const [essai, setEssai] = useState(0) // « Relire » remonte les champs : un nombre refusé ne leur reste pas
  const dernier = useRef(null)
  const monte = useRef(true)
  useEffect(() => { monte.current = true; return () => { monte.current = false } }, [])
  // La clé de la réception en un appel : la même pour un second appui ou une panne, neuve après une réussite.
  const [cleRecevoir, setCleRecevoir] = useState(makeOpId)

  useEffect(() => {
    if (!donnees?.lignes) return
    const { local } = donnees
    const reprise = depuisBrouillon(donnees.lignes, donnees.brouillon)
    setSaisie(local ? local.saisie : reprise.saisie)
    setBl(local ? local.bl : reprise.bl)
    setBrouillon(donnees.brouillon)
    setEnPlus(local ? local.enPlus : donnees.enPlus ?? [])
    setRefusees([])
    setAttend(local ? { repris: true, le: local.le } : null)
    // Gardée à l’écran même une fois la saisie remontée : on dit où l’on en était.
    setRepriseA(local?.a ?? null)
    if (local?.refus) setEtat({ ...REPOS, erreur: local.refus, conflit: !surLaSaisie(local.servi) })
    else if (donnees.depasse) setEtat({ ...REPOS, avis: "Une réception a été validée depuis : ce qui était gardé sur cet appareil n'est plus repris." })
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

  const orphelin = useApresFile({
    nom, commande, moi, donnees, relire, refus, attente, etat, setEtat, setSaisie, setBl, setEnPlus, setEssai,
  })
  const ouvert = (r) => !jetes.includes(r.id) && r.id !== orphelin?.id

  const lignes = donnees?.lignes ?? []
  const changer = (l, valeurs) => setSaisie((s) => ({ ...s, [l.id]: { ...saisieDe(s, l), ...valeurs } }))
  const refusee = refusees[0]?.split(':')
  const nomRefuse = refusee && (refusee[0] === 'autre' ? nomAutre(enPlus.find((a) => String(a.produit) === refusee[1]))
    : nomCourt(lignes.find((l) => String(l.id) === refusee[1]) ?? {}))
  const sansQuantite = enPlus.find((a) => !nombre(a.quantite))
  const erreurSaisie = (refusee ? `Un nombre refusé sur ${nomRefuse} : écrivez un nombre entier.` : null)
    ?? (sansQuantite ? `Écrivez la quantité de ${nomAutre(sansQuantite)}, ou retirez-le.` : null)
    ?? enPlus.map((a) => erreurComptageSeries(a.series, nombre(a.quantite))).find(Boolean)
    ?? lignes.map((l) => {
    const s = saisieDe(saisie, l)
    return erreurComptageSeries(s.series, Math.min(nombre(s.bon), resteDe(l))) || erreurComptageSeries(s.seriesAbimes, nombre(s.abime))
  }).find(Boolean)
  const recu = entre(lignes, saisie)
  const autresSaisis = autresServeur(enPlus)
  const rienAValider = !recu.some(([, n]) => n > 0) && totalAbimes(lignes, saisie) === 0 && !autresSaisis.length
  const ici = telephone ? 'sur le téléphone' : 'sur cet appareil'

  /* Un envoi resté sans réponse et redemandé à l'identique garde sa clé ; après une réussite, ou après un autre geste,
     elle est neuve : 70, puis 71, puis 70 sont trois écritures. */
  const ecrire = async (requete) => {
    const sig = JSON.stringify(requete)
    if (dernier.current?.sig !== sig) dernier.current = { sig, cle: makeOpId() }
    const r = await envoyer({ titre: `Réception ${donnees.bc.reference}`, ...requete, cle: dernier.current.cle })
    if (r.etat === 'envoye') dernier.current = null
    return r
  }

  const numeroBon = () => (bl.trim() ? { numero_bon: bl.trim() } : {})
  const nombrePhotos = () => photosBon.length + lignes.reduce((t, l) => t + saisieDe(saisie, l).photos.length, 0)

  const photographier = async (reception, photos) => {
    const ratees = await envoyerPhotos(envoyer, reception, photos)
    if (!monte.current) {
      if (ratees.length) toastError(`${ratees.length} photo(s) de la réception ${donnees.bc.reference} non envoyée(s). Gardez-les ${ici}.`)
      return
    }
    setEtat((e) => (e.fait ? { ...e, fait: { ...e.fait, ratees } } : e))
  }

  /* UN seul appel, avec la clé : créée et confirmée ensemble, donc gardable sans réseau. Le nombre COMPTÉ part tel quel,
     le serveur dit ce qui est en trop. Le brouillon repris part avec (`brouillon`) : le serveur l'annule dans la même
     transaction, rien n'est annulé si la réception est refusée. */
  const recevoir = async () => {
    const receptions = lignesServeur(lignes, saisie).map(({ ligne_commande, ...reste }) => ({ ligne: ligne_commande, ...reste }))
    const local = lireLocal(nom)
    let repris = brouillon
    // Un « Garder » resté sans réponse a peut-être créé le brouillon : on le retrouve pour qu'il ne reste pas ouvert.
    if (!repris && local?.envois.length && !sansReseau()) repris = await retrouver(donnees.bc, local, moi).catch(() => null)
    const partir = (b, cle) => envoyer({
      titre: `Réception ${donnees.bc.reference}`, url: adresses.recevoir(donnees.bc.id),
      corps: {
        ...numeroBon(), ...(b ? { brouillon: b.id, ...(b.modifiee_le ? { modifiee_le_lu: b.modifiee_le } : {}) } : {}),
        receptions, ...(autresSaisis.length ? { autres: autresSaisis } : {}),
      },
      cle,
    })
    let r
    try {
      r = await partir(repris, cleRecevoir)
    } catch (err) {
      // 409 contre soi-même : la version à jour est la nôtre, on relit et on repart sans rien retaper.
      const neuf = err?.response?.status === 409 && !surLaSaisie(err.response.data) && repris && local ? await relu(repris.id, local, moi).catch(() => null) : null
      if (!neuf) throw err
      r = await partir(neuf, makeOpId())
    }
    oublierLocal(nom)
    setAttend(null)
    if (r.etat === 'garde') {
      retenirEnvois(nom, local?.envois)
      setCleRecevoir(makeOpId())
      return { gardee: true, avis: nombrePhotos() ? `Les photos ne se gardent pas sans réseau : gardez-les ${ici}.` : null }
    }
    const servi = r.donnees ?? {}
    const fait = {
      id: servi.reception?.id ?? null, paires: recusSelon(bons(lignes, saisie), servi.trop_recu), trop: servi.trop_recu ?? [], ratees: [],
      abimes: lignes.map((l) => [l, nombre(saisieDe(saisie, l).abime)]),
      abimesPerdus: receptions.some((x) => x.abimes) && !Array.isArray(servi.abimes),
      brouillonOuvert: repris && servi.brouillon_annule !== true ? repris.reference : null,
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

  /* La ligne que le refus d'un numéro désigne (`produit`, sinon celle où ce numéro est écrit). */
  const viser = (data) => {
    if (data?.numero == null) return null
    const porte = (...textes) => textes.some((t) => parseSeries(t ?? '').includes(data.numero))
    const produit = data.produit
      ?? lignes.find((l) => porte(saisieDe(saisie, l).series, saisieDe(saisie, l).seriesAbimes))?.produit
      ?? enPlus.find((a) => porte(a.series))?.produit
    const montre = produit != null && [...lignes, ...enPlus].some((x) => x.produit === produit)
    return montre ? { produit, numero: data.numero, phrase: data.detail, contenu: JSON.stringify([saisie, enPlus]) } : null
  }

  const agir = async (geste) => {
    setEtat((e) => ({ ...e, encours: true, erreur: null, partie: false, avis: null, conflit: false, vise: null }))
    try {
      const suite = await geste()
      setEtat((e) => ({ ...e, encours: false, ...suite }))
    } catch (erreur) {
      const dit = erreur?.response?.data
      // Un brouillon refusé en 409 (collègue, confirmé, annulé) : le serveur dit qui et quand ; on relit avant d'écrire.
      const conflit = erreur?.response?.status === 409 && !surLaSaisie(dit) && Boolean(brouillon || erreur.relire)
      const vise = viser(dit)
      setEtat((e) => ({ ...e, encours: false, conflit, vise,
        erreur: vise ? PAS_PARTI : dit?.detail || frenchError(erreur, "La réception n'est pas partie.") }))
    }
  }

  const garderBrouillon = useGarder({
    nom, donnees, envoyer, moi, agir, etat, brouillon, setBrouillon, attend, setAttend, frais: () => ({
      corpsLignes: lignesServeur(lignes, saisie), autres: autresSaisis, saisie, enPlus, bl: bl.trim(), photos: nombrePhotos(),
    }),
  })
  /* Refusée parce qu'un collègue a validé entre-temps : on dit qui, quand et combien, et la saisie ne repart pas. */
  const valider = () => agir(() => recevoir().catch(async (err) => {
    if (err?.response?.status !== 409 || surLaSaisie(err.response.data)) throw err
    const detail = await dejaValidee({ commande, connues: donnees.connues ?? [], lignes, moi }).catch(() => null)
    if (!detail) throw err
    throw Object.assign(err, { relire: true, response: { ...err.response, data: { ...err.response.data, detail } } })
  }))
  const jeter = (perime) => agir(async () => {
    const r = await ecrire({ url: `${adresses.receptions}${perime.id}/annuler/`, corps: { statut_vu: 'brouillon' } })
    if (r.etat === 'garde') return { avis: "Sans réseau : l'annulation partira au retour du réseau." }
    setJetes((j) => [...j, perime.id])
    return {}
  })
  const relireTout = () => {
    oublierLocal(nom)
    setAttend(null)
    setRepriseA(null)
    setEssai((n) => n + 1)
    setEtat(REPOS)
    relire()
  }
  const garde = !attend || etat.encours || etat.conflit ? null
    : attend.repris ? 'Repris de ce que vous aviez gardé sur cet appareil, pas encore sur la commande.' : PAS_SUR_LA_COMMANDE
  const reprendrePhotos = () => photographier(etat.fait.id, etat.fait.ratees)
  const annuler = () => agir(async () => {
    const r = await ecrire({ url: `${adresses.receptions}${etat.fait.id}/annuler/`, corps: { statut_vu: 'confirme' } })
    return r.etat === 'garde' ? { erreur: "Sans réseau : l'annulation partira au retour du réseau." } : { annule: true }
  })

  // La saisie corrigée après un refus de numéro : le refus n'a plus d'objet.
  const corrige = etat.vise && etat.vise.contenu !== JSON.stringify([saisie, enPlus])

  return {
    commande, droit, lecture, bc: donnees?.bc, lignes, livraisons: donnees?.livraisons, tronque: donnees?.tronque,
    perimes: (donnees?.perimes ?? []).filter(ouvert), autres: (donnees?.autres ?? []).filter(ouvert), brouillon, jeter,
    orphelin: orphelin && !jetes.includes(orphelin.id) ? orphelin : null,
    photosOubliees: lignes.filter((l) => !nombre(saisieDe(saisie, l).abime) && saisieDe(saisie, l).photos.length + photosServies(brouillon, l).length > 0).map(nomCourt), saisie, bl, setBl, changer, setSaisie, photosBon, setPhotosBon,
    photosSaisies: nombrePhotos(), series: lignes.map((l) => [l, parseSeries(saisieDe(saisie, l).series).length]),
    attente: etat.encours ? null : attente, refus: etat.encours ? null : refus,
    recu, rienAValider, erreurSaisie, garderBrouillon, valider, annuler, reprendrePhotos, ...etat, ...(corrige ? { vise: null, erreur: null } : {}),
    validable: droit && !rienAValider && !erreurSaisie && !etat.encours && !etat.conflit,
    enPlus, setEnPlus, signalerRefus, ici, relireTout, garde, essai, repriseA,
  }
}
