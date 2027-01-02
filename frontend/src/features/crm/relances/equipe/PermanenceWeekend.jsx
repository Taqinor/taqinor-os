// L5S-168 — la permanence du prochain week-end (samedi matin, dimanche après-midi), lue et écrite par
// `dispatch/permanences/<équipe>/`. Le serveur propose d'abord les nouveaux leads à la personne nommée.
import { useEffect, useState } from 'react'
import crmApi from '../../../../api/crmApi'
import { Button } from '../../../../ui'
import RondPersonne from '../../signes/RondPersonne'
import { aujourdhuiCasa, creneauxDuWeekend } from '../datesSuivi'
import { phraseSansRefus } from '../brouillonTouche'

function phraseRefus(err) {
  const message = [err?.response?.data?.detail].flat()[0]
  return typeof message === 'string' && message ? message : phraseSansRefus(err)
}

export default function PermanenceWeekend({ equipeId, membres }) {
  const [lues, setLues] = useState(null)
  const [panne, setPanne] = useState(false)
  const [tentative, setTentative] = useState(0)
  const [choix, setChoix] = useState(false)
  const [occupe, setOccupe] = useState(false)
  const [refus, setRefus] = useState('')
  useEffect(() => {
    let actif = true
    crmApi.getPermanences(equipeId)
      .then((r) => { if (actif) { setLues(r.data.permanences); setPanne(false) } })
      .catch(() => { if (actif) setPanne(true) })
    return () => { actif = false }
  }, [equipeId, tentative])

  const creneaux = creneauxDuWeekend(aujourdhuiCasa()).map((c) => ({
    ...c, servi: lues?.find((p) => p.date === c.date && p.demi_journee === c.demi_journee),
  }))
  const nommee = creneaux.some((c) => c.servi)
  const nommer = async (commercial) => {
    setOccupe(true)
    setRefus('')
    try {
      const { data } = await crmApi.savePermanences(equipeId, {
        permanences: creneaux.map(({ date, demi_journee: demi }) => ({ date, demi_journee: demi, commercial })),
      })
      setLues(data.permanences)
      setChoix(false)
    } catch (err) { setRefus(phraseRefus(err)) }
    setOccupe(false)
  }
  return (
    <>
      <h2 className="cs-carte__titre">Permanence du week-end</h2>
      {panne && !lues && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
          La permanence n’est pas arrivée.
          <Button type="button" size="sm" variant="outline" onClick={() => setTentative((t) => t + 1)}>Réessayer</Button>
        </div>
      )}
      {lues && (
        <>
          <ul className="cs-permanence" aria-label="Permanence du week-end">
            {creneaux.map((c) => (
              <li key={c.date}>
                <RondPersonne nom={c.servi?.commercial_nom} taille={32} lettres={1} muet />
                <span><b>{c.servi ? <bdi>{c.servi.commercial_nom}</bdi> : 'Personne n’est encore nommé'}</b><small>{c.nom}</small></span>
              </li>
            ))}
          </ul>
          <div>
            <Button type="button" size="sm" variant="secondary" aria-expanded={choix} onClick={() => { setChoix((v) => !v); setRefus('') }}>
              {nommee ? 'Changer' : 'Nommer'}
            </Button>
          </div>
          {choix && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Qui est de permanence ce week-end ?">
              {membres.map((m) => (
                <Button
                  key={m.id} type="button" size="sm" variant="outline" disabled={occupe}
                  aria-pressed={creneaux.every((c) => c.servi?.commercial === m.id)} onClick={() => nommer(m.id)}
                >{m.nom}</Button>
              ))}
              {nommee && <Button type="button" size="sm" variant="ghost" disabled={occupe} onClick={() => nommer(null)}>Personne</Button>}
            </div>
          )}
          {refus && <p role="alert" className="text-sm text-danger">{refus}</p>}
        </>
      )}
    </>
  )
}
