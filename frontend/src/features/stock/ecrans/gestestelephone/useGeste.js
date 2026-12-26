import { useEffect, useRef, useState } from 'react'
import { frenchError } from '../../../../lib/frenchError'
import { makeOpId } from '../../../../lib/offlineOutbox'
import { adresses } from '../../commun/api'
import useEnvois from '../../commun/useEnvois'
import { lireEtat } from '../../commun/fileEnvois'

const lireCles = (nom) => {
  try { return new Map(Object.entries(JSON.parse(localStorage.getItem(nom) || '{}'))) } catch { return new Map() }
}
const garderCles = (nom, cles) => {
  try {
    if (cles.size) localStorage.setItem(nom, JSON.stringify(Object.fromEntries(cles)))
    else localStorage.removeItem(nom)
  } catch { /* stockage plein : la clé reste à l'écran */ }
}

/* Envoi d'un chargement ou d'un retour (un geste par lieu d'origine). Au-delà du disponible, le serveur répond
   409 `depassement` : on montre sa phrase, et le même envoi repart avec `accepter_depassement`, sous la même clé (le
   serveur ne mémorise pas un refus). La clé est gardée sur le téléphone avec le brouillon (`brouillon`), une par
   contenu : second appui, panne, écran fermé = même geste ; effacée après réussite, ou quand la file ne la connaît
   plus. `vise(corps)` dit si un geste de la file parle de CE chantier : `attente` / `refuse` éteignent le bouton. */
export default function useGeste({ url, titre, brouillon, vise, apres, relire }) {
  const { envoyer, gardes, refuses, rejouer } = useEnvois()
  const [suite, setSuite] = useState(null)
  const [occupe, setOccupe] = useState(false)
  const nom = `${brouillon}:cles`
  const cles = useRef(null)
  cles.current ??= lireCles(nom)
  const attente = gardes.filter((g) => g.url === url && vise(g.corps)).length
  const refuse = refuses.filter((g) => g.url === url && vise(g.corps)).length

  // À l'ouverture : la file essaie d'envoyer, puis les clés qu'elle ne connaît plus (parties, abandonnées) s'oublient.
  useEffect(() => {
    const anciennes = [...lireCles(nom).values()]
    if (!anciennes.length) return
    rejouer().then(() => {
      const { gardes: g, refuses: r } = lireEtat()
      const vivantes = new Set([...g, ...r].map((x) => x.cle))
      cles.current.forEach((c, contenu) => { if (anciennes.includes(c) && !vivantes.has(c)) cles.current.delete(contenu) })
      garderCles(nom, cles.current)
    })
  }, [nom, rejouer])

  // La file s'est vidée ou a refusé : les chiffres ont pu changer.
  const vus = useRef({ attente, refuse })
  useEffect(() => {
    const avant = vus.current
    vus.current = { attente, refuse }
    if (attente < avant.attente || refuse > avant.refuse) relire()
  }, [attente, refuse, relire])

  const cleDe = (corps) => {
    const contenu = JSON.stringify(corps)
    if (!cles.current.has(contenu)) {
      cles.current.set(contenu, makeOpId())
      garderCles(nom, cles.current)
    }
    return cles.current.get(contenu)
  }

  const passer = async (envois, faits = [], enGarde = []) => {
    setOccupe(true)
    const [{ corps, cle }, ...reste] = envois
    try {
      const r = await envoyer({ titre, url, corps, cle })
      const tous = r.etat === 'envoye' ? [...faits, r.donnees] : faits
      const attend = r.etat === 'garde' ? [...enGarde, cle] : enGarde
      apres?.(corps)
      if (reste.length) await passer(reste, tous, attend)
      else {
        setSuite({ type: attend.length ? 'garde' : 'fait', gestes: tous, cles: attend })
        if (!attend.length) { cles.current.clear(); garderCles(nom, cles.current) }
        relire()
      }
    } catch (e) {
      const d = e?.response?.data
      if (e?.response?.status === 409 && d?.code === 'depassement') {
        setSuite({ type: 'depasse', phrases: (d.lignes ?? []).map((l) => l.message), envois: [{ corps: { ...corps, accepter_depassement: true }, cle }, ...reste], faits })
      } else setSuite({ type: 'refus', message: frenchError(e, "L'envoi n'a pas abouti.") })
      relire()
    } finally { setOccupe(false) }
  }

  const annuler = async () => {
    setOccupe(true)
    try {
      for (const g of suite.gestes.filter((x) => x.annulable)) {
        await envoyer({ titre: 'Annuler', url: adresses.annulerGeste(g.id), corps: {}, cle: `annuler-geste-${g.id}` })
      }
      setSuite({ type: 'annule' })
      relire()
    } catch (e) {
      setSuite({ ...suite, erreur: frenchError(e, "L'annulation n'a pas abouti.") })
    } finally { setOccupe(false) }
  }

  return {
    suite, occupe, annuler, attente: !occupe && attente > 0, refuse: !occupe && refuse > 0,
    envoyer: (corps) => passer(corps.map((c) => ({ corps: c, cle: cleDe(c) }))),
    forcer: () => passer(suite.envois, suite.faits),
    fermer: () => setSuite(null),
  }
}
