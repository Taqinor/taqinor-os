// L5S-188 — la ligne ouverte : les signaux de la fiche et les réponses, lus une fois à chaque ouverture. Une lecture
// en panne se dit ; un serveur sans la route (404) n'affiche rien.
import { useEffect, useState } from 'react'
import suiviApi from './suiviApi'
import { nomDuSignal, relanceAttend } from './signauxLigne'

function Signal({ signal }) {
  const { auteur_nom: auteur, traite_par_nom: traitant } = signal
  return (
    <li>
      <b>{signal.type_libelle || nomDuSignal(signal.type)}</b>
      {auteur && <> de <bdi>{auteur}</bdi></>} : <span dir="auto">{signal.texte}</span>
      {relanceAttend(signal) && ' (la relance attend)'}
      {signal.statut === 'traite' && (
        <p className="cs-signal__reponse">
          Réponse{signal.reponse ? <> : <span dir="auto">{signal.reponse}</span></> : ' non écrite'}
          {traitant && <> (traité par <bdi>{traitant}</bdi>)</>}
        </p>
      )}
    </li>
  )
}

export default function SignauxFiche({ lead, crees }) {
  const [lus, setLus] = useState(null)
  const [panne, setPanne] = useState(false)
  const [essai, setEssai] = useState(0)
  useEffect(() => {
    let actif = true
    suiviApi.signaux({ lead })
      .then(({ data }) => {
        if (!actif) return
        if (!Array.isArray(data?.results)) { setPanne(true); return }
        setLus(data)
        setPanne(false)
      })
      .catch((err) => { if (actif && err?.response?.status !== 404) setPanne(true) })
    return () => { actif = false }
  }, [lead, essai])

  // Ce qui vient d'être créé ici se lit tout de suite, sans relire.
  const connus = new Set((lus?.results ?? []).map((s) => s.id))
  const signaux = [...(lus?.results ?? []), ...crees.filter((s) => s.id == null || !connus.has(s.id))]
  if (!signaux.length && !panne) return null
  return (
    <div className="cs-signal__liste" data-testid="signaux-ligne">
      {signaux.length > 0 && (
        <ul>{signaux.map((s, i) => <Signal key={s.id ?? `neuf-${i}`} signal={s} />)}</ul>
      )}
      {lus?.count > lus?.results.length && <p>D’autres points existent sur cette fiche : la liste n’est pas complète.</p>}
      {panne && (
        <div>
          <p role="alert" className="cs-refus">Remarques et décisions : la lecture n’est pas arrivée.</p>
          <button type="button" className="cs-geste" onClick={() => { setPanne(false); setEssai((n) => n + 1) }}>Réessayer</button>
        </div>
      )}
    </div>
  )
}
