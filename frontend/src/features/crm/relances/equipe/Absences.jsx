// L5S-172 — les absences en cours ou à venir de l'équipe, et « Déclarer une absence ». Une fermeture de la société
// (`utilisateur` nul) se lit seulement. Retirer demande un second clic ; les étapes déjà reportées restent où elles sont.
import { useEffect, useState } from 'react'
import { Button } from '../../../../ui'
import { jourCourt } from '../datesSuivi'
import { phraseDuRefus } from '../useGestesSuivi'
import suiviApi from '../suiviApi'
import AbsenceDialog from './AbsenceDialog'

export default function Absences({ membres, onEcrit }) {
  const [lues, setLues] = useState(null)
  const [panne, setPanne] = useState(false)
  const [version, setVersion] = useState(0)
  const [ouvert, setOuvert] = useState(false)
  const [aRetirer, setARetirer] = useState(null)
  const [refus, setRefus] = useState('')
  useEffect(() => {
    let actif = true
    suiviApi.absences()
      .then(({ data }) => { if (actif) { setLues(data.absences); setPanne(false) } })
      .catch(() => { if (actif) setPanne(true) })
    return () => { actif = false }
  }, [version])
  const relire = () => { setVersion((v) => v + 1); onEcrit() }

  const retirer = async (id) => {
    setRefus('')
    try {
      await suiviApi.retirerAbsence(id)
      setLues((l) => l.filter((a) => a.id !== id))
      relire()
    } catch (err) { setRefus(phraseDuRefus(err)) }
    setARetirer(null)
  }
  return (
    <>
      <h2 className="cs-carte__titre">Absences</h2>
      {panne && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
          {lues ? 'La liste n’a pas pu être relue.' : 'Les absences ne sont pas arrivées.'}
          <Button type="button" size="sm" variant="outline" onClick={() => setVersion((v) => v + 1)}>Réessayer</Button>
        </div>
      )}
      {lues?.length === 0 && <p className="text-sm text-muted-foreground">Aucune absence prévue.</p>}
      {lues?.length > 0 && (
        <ul className="flex flex-col gap-2 text-sm" aria-label="Absences">
          {lues.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2">
              <span>
                <b><bdi>{a.utilisateur_nom ?? 'Toute la société'}</bdi></b>, du {jourCourt(a.date_debut)} au {jourCourt(a.date_fin)} ({a.motif_libelle})
                {a.remplacant_nom && <>, remplacement : <bdi>{a.remplacant_nom}</bdi></>}
              </span>
              {a.utilisateur != null && (
                <Button
                  type="button" size="sm" variant="ghost" aria-label={`${aRetirer === a.id ? 'Confirmer le retrait' : 'Retirer'} : ${a.utilisateur_nom}`}
                  onClick={() => (aRetirer === a.id ? retirer(a.id) : setARetirer(a.id))}
                >{aRetirer === a.id ? 'Confirmer le retrait' : 'Retirer'}</Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {refus && <p role="alert" className="text-sm text-danger">{refus}</p>}
      <div><Button type="button" size="sm" variant="secondary" onClick={() => setOuvert(true)}>Déclarer une absence</Button></div>
      {ouvert && <AbsenceDialog membres={membres} onFerme={() => setOuvert(false)} onDeclaree={relire} />}
    </>
  )
}
