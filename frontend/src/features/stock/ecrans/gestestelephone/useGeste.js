import { useState, useRef } from 'react'
import { frenchError } from '../../../../lib/frenchError'
import { makeOpId } from '../../../../lib/offlineOutbox'
import { adresses } from '../../commun/api'
import useEnvois from '../../commun/useEnvois'

/* Envoi d'un chargement ou d'un retour (un geste par lieu d'origine). Au-delà du disponible, le serveur répond
   409 `depassement` : on montre sa phrase, et le même envoi repart avec `accepter_depassement`, sous la même clé (le
   serveur ne mémorise pas un refus). La clé est tenue par l'écran, une par contenu : second appui ou panne = même
   geste ; neuve après réussite, et pour un contenu différent (sinon il remplacerait le geste encore dans la file). */
export default function useGeste(url, titre, apres) {
  const { envoyer } = useEnvois()
  const [suite, setSuite] = useState(null)
  const [occupe, setOccupe] = useState(false)
  const cles = useRef(new Map())
  const cleDe = (corps) => {
    const contenu = JSON.stringify(corps)
    if (!cles.current.has(contenu)) cles.current.set(contenu, makeOpId())
    return cles.current.get(contenu)
  }

  const passer = async (envois, faits = [], garde = false) => {
    setOccupe(true)
    const [{ corps, cle }, ...reste] = envois
    try {
      const r = await envoyer({ titre, url, corps, cle })
      const tous = r.etat === 'envoye' ? [...faits, r.donnees] : faits
      const attend = garde || r.etat === 'garde'
      if (reste.length) await passer(reste, tous, attend)
      else { setSuite({ type: attend ? 'garde' : 'fait', gestes: tous }); if (!attend) cles.current.clear(); apres?.() }
    } catch (e) {
      const d = e?.response?.data
      if (e?.response?.status === 409 && d?.code === 'depassement') {
        setSuite({ type: 'depasse', phrases: (d.lignes ?? []).map((l) => l.message), envois: [{ corps: { ...corps, accepter_depassement: true }, cle }, ...reste], faits })
      } else setSuite({ type: 'refus', message: frenchError(e, "L'envoi n'a pas abouti.") })
    } finally { setOccupe(false) }
  }

  const annuler = async () => {
    setOccupe(true)
    try {
      for (const g of suite.gestes.filter((x) => x.annulable)) {
        await envoyer({ titre: 'Annuler', url: adresses.annulerGeste(g.id), corps: {}, cle: `annuler-geste-${g.id}` })
      }
      setSuite({ type: 'annule' })
    } catch (e) {
      setSuite({ ...suite, erreur: frenchError(e, "L'annulation n'a pas abouti.") })
    } finally { setOccupe(false) }
  }

  return {
    suite, occupe, annuler,
    envoyer: (corps) => passer(corps.map((c) => ({ corps: c, cle: cleDe(c) }))),
    forcer: () => passer(suite.envois, suite.faits),
    fermer: () => setSuite(null),
  }
}
