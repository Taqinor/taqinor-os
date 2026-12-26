import { useCallback, useEffect, useRef, useState } from 'react'
import { frenchError } from '../../../../lib/frenchError'
import { makeOpId } from '../../../../lib/offlineOutbox'
import { adresses } from '../../commun/api'
import { garder, relu } from '../../commun/memoire'
import useEnvois from '../../commun/useEnvois'
import { lireEtat } from '../../commun/fileEnvois'
import { PAS_PARTI, articleEnCause } from '../mouvements/lignesGeste'

const lireCles = (nom) => new Map(Object.entries(relu(nom, {})))
const garderCles = (nom, cles) => garder(nom, cles.size ? Object.fromEntries(cles) : null)

/* Les clés refusées en direct : rien n'est compté, leurs lignes restent au brouillon quand on les oublie. */
const lireRefus = (nom) => new Set(relu(`${nom}:refus`, []))
const noterRefus = (nom, cle, refusee) => {
  const s = lireRefus(nom)
  if (refusee) s.add(cle)
  else if (!s.delete(cle)) return
  garder(`${nom}:refus`, s.size ? [...s].slice(-20) : null)
}

/* Retour de réserve ambigu : 409 `{ code, detail, chantiers: [{ id, nom }] }`, on choisit et le même envoi repart. */
export const CODE_CHANTIER = 'chantier_requis'

// Fin du `detail` servi quand toutes les lignes dépassent le besoin du chantier, pas le stock libre.
const AU_DELA_DU_BESOIN = 'ce que le chantier demande.'

/* Envoi d'un chargement ou d'un retour (un geste par lieu d'origine). Au-delà du disponible, le serveur répond
   409 `depassement` : on montre sa phrase, et le même envoi repart avec `accepter_depassement`, sous la même clé (le
   serveur ne mémorise pas un refus). La clé est gardée sur le téléphone avec le brouillon (`brouillon`), une par
   contenu : second appui, panne, écran fermé = même geste ; oubliée dès que le geste est parti (ou abandonné), et
   `apres` retire alors ses lignes du brouillon. Sauf refusé en direct : la clé reste pour le nouvel essai.
   `vise(corps)` dit si un geste de la file parle de CE chantier : `faits` / `refusees` disent quels articles. */
export default function useGeste({ url, titre, brouillon, vise, apres, relire }) {
  const { envoyer, gardes, refuses, rejouer } = useEnvois()
  const [suite, setSuite] = useState(null)
  const [occupe, setOccupe] = useState(false)
  const [reponses, setReponses] = useState(new Map()) // article refusé → { quantite, message } du serveur
  const nom = `${brouillon}:cles`
  const [cles] = useState(() => lireCles(nom))
  const miennes = new Set(cles.values())
  const ici = (g) => g.url === url && (miennes.has(g.cle) || vise(g.corps))
  const enFile = gardes.filter(ici)
  const rejetes = refuses.filter(ici)
  const attente = enFile.length
  const refuse = rejetes.length
  const articles = (gestes) => new Set(gestes.flatMap((g) => (g.corps.lignes ?? []).map((l) => l.produit)))

  // Une clé que la file portait et ne porte plus est partie (ou abandonnée) : le même contenu sera un NOUVEAU geste.
  // Sauf pendant que cet écran attend sa réponse : un refus direct garde la clé pour le nouvel essai.
  const enVol = useRef(new Set())
  const retirer = useRef(apres)
  useEffect(() => { retirer.current = apres })
  const oublier = useCallback((partie) => {
    const refusees = lireRefus(nom)
    cles.forEach((c, contenu) => {
      if (!partie(c)) return
      cles.delete(contenu)
      if (!refusees.has(c)) retirer.current?.(JSON.parse(contenu))
    })
    garderCles(nom, cles)
  }, [nom, cles])
  const portees = useRef(new Set())
  useEffect(() => {
    const vivantes = new Set([...gardes, ...refuses].map((x) => x.cle))
    portees.current.forEach((c) => {
      if (!vivantes.has(c) && !enVol.current.has(c)) oublier((v) => v === c)
    })
    portees.current = vivantes
  }, [gardes, refuses, oublier])

  // À l'ouverture : la file essaie d'envoyer, puis les clés qu'elle ne connaît plus (parties, abandonnées) s'oublient.
  useEffect(() => {
    const anciennes = [...lireCles(nom).values()]
    if (!anciennes.length) return
    rejouer().then(() => {
      const { gardes: g, refuses: r } = lireEtat()
      const vivantes = new Set([...g, ...r].map((x) => x.cle))
      oublier((c) => anciennes.includes(c) && !vivantes.has(c))
    })
  }, [nom, rejouer, oublier])

  // La file s'est vidée ou a refusé : les chiffres ont pu changer.
  const vus = useRef({ attente, refuse })
  useEffect(() => {
    const avant = vus.current
    vus.current = { attente, refuse }
    if (attente < avant.attente || refuse > avant.refuse) relire()
  }, [attente, refuse, relire])

  const cleDe = (corps) => {
    const contenu = JSON.stringify(corps)
    if (!cles.has(contenu)) {
      cles.set(contenu, makeOpId())
      garderCles(nom, cles)
    }
    return cles.get(contenu)
  }

  const passer = async (envois, faits = [], enGarde = []) => {
    setOccupe(true)
    setReponses(new Map())
    const [{ corps, cle }, ...reste] = envois
    enVol.current.add(cle)
    if (![...cles.values()].includes(cle)) { // renvoi corrigé après un refus
      cles.set(JSON.stringify(corps), cle)
      garderCles(nom, cles)
    }
    noterRefus(nom, cle, false)
    try {
      const r = await envoyer({ titre, url, corps, cle })
      if (r.etat === 'garde') enVol.current.delete(cle)
      const tous = r.etat === 'envoye' ? [...faits, r.donnees] : faits
      const attend = r.etat === 'garde' ? [...enGarde, cle] : enGarde
      apres?.(corps)
      if (reste.length) await passer(reste, tous, attend)
      else {
        setSuite({ type: attend.length ? 'garde' : 'fait', gestes: tous, cles: attend })
        if (!attend.length) { cles.clear(); garderCles(nom, cles); enVol.current.clear() }
        relire()
      }
    } catch (e) {
      const d = e?.response?.data
      if (e?.response) noterRefus(nom, cle, true)
      const cause = articleEnCause(corps, d)
      if ([400, 409].includes(e?.response?.status)) {
        setReponses(new Map((corps.lignes ?? []).map((l) => [l.produit, { quantite: l.quantite,
          numero: cause?.produit === l.produit ? cause.numero : null,
          message: cause?.produit === l.produit ? cause.phrase : d?.lignes?.find((x) => x.produit_id === l.produit)?.message ?? null }])))
      }
      if (e?.response?.status === 409 && d?.code === 'depassement') {
        setSuite({ type: 'depasse', besoin: d.detail?.endsWith(AU_DELA_DU_BESOIN) ?? false, phrases: (d.lignes ?? []).map((l) => l.message), envois: [{ corps: { ...corps, accepter_depassement: true }, cle }, ...reste], faits })
      } else if (e?.response?.status === 409 && d?.code === CODE_CHANTIER) {
        setSuite({ type: 'chantier', message: d.detail, chantiers: d.chantiers ?? [], envois, faits })
      } else setSuite({ type: 'refus', message: cause ? PAS_PARTI : frenchError(e, "L'envoi n'a pas abouti.") })
      relire()
    } finally { setOccupe(false) }
  }

  const annuler = async () => {
    setOccupe(true)
    const gardees = [] // gardée n'est pas annulée : le serveur n'a pas répondu
    try {
      for (const g of suite.gestes.filter((x) => x.annulable)) {
        const cle = `annuler-geste-${g.id}`
        const r = await envoyer({ titre: 'Annuler', url: adresses.annulerGeste(g.id), corps: {}, cle })
        if (r?.etat === 'garde') gardees.push(cle)
      }
      setSuite(gardees.length ? { type: 'annulation', cles: gardees } : { type: 'annule' })
      relire()
    } catch (e) {
      setSuite({ ...suite, erreur: frenchError(e, "L'annulation n'a pas abouti.") })
    } finally { setOccupe(false) }
  }

  return {
    suite, occupe, annuler, faits: articles(occupe ? [] : enFile), refusees: articles(occupe ? [] : rejetes),
    dit: (l) => (reponses.get(l.id)?.quantite === l.quantite ? reponses.get(l.id) : null),
    envoyer: (corps) => passer(corps.map((c) => ({ corps: c, cle: cleDe(c) }))),
    forcer: () => passer(suite.envois, suite.faits),
    choisirChantier: (id) => passer(suite.envois.map((e) => ({ ...e, corps: { ...e.corps, installation: id } })), suite.faits),
    fermer: () => setSuite(null),
  }
}
