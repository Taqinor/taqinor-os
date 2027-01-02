// L5S-188 — la ligne ouverte : les signaux de la fiche et les réponses. Lus seulement s'il y en a d'ouverts ou
// si l'un vient d'être créé ici. Une lecture en panne se dit : ce qui était lu reste à l'écran.
import { useEffect, useState } from 'react'
import suiviApi from './suiviApi'
import { nomDuSignal } from './signauxLigne'

const nomDe = (qui) => (typeof qui === 'string' ? qui : qui?.nom)

function Signal({ signal }) {
  const auteur = nomDe(signal.auteur)
  const traitant = nomDe(signal.traite_par)
  return (
    <li>
      <b>{nomDuSignal(signal.type)}</b>
      {auteur && <> de <bdi>{auteur}</bdi></>} : <span dir="auto">{signal.texte}</span>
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
        setLus(Array.isArray(data) ? data : data?.results ?? [])
        setPanne(false)
      })
      .catch(() => { if (actif) setPanne(true) })
    return () => { actif = false }
  }, [lead, crees, essai])

  // Ce qui vient d'être créé ici se lit tout de suite, même si la relecture n'est pas arrivée.
  const connus = new Set((lus ?? []).map((s) => s.id))
  const signaux = [...(lus ?? []), ...crees.filter((s) => s.id == null || !connus.has(s.id))]
  return (
    <div className="cs-signal__liste" data-testid="signaux-ligne">
      {signaux.length > 0 && (
        <ul>{signaux.map((s, i) => <Signal key={s.id ?? `neuf-${i}`} signal={s} />)}</ul>
      )}
      {lus === null && !panne && <p role="status">Lecture des remarques et des décisions…</p>}
      {panne && (
        <div>
          <p role="alert" className="cs-refus">Remarques et décisions : la lecture n’est pas arrivée.</p>
          <button type="button" className="cs-geste" onClick={() => { setPanne(false); setEssai((n) => n + 1) }}>Réessayer</button>
        </div>
      )}
    </div>
  )
}
