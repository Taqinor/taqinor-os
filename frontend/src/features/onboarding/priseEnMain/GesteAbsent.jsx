/* B04 — le geste demandé n'a rien à montrer sur cet écran : le dire, et proposer la suite. */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getApiError } from '../../../lib/apiError'
import { chemin, estTechnicien } from './commun'
import useFicheExemple from './useFicheExemple'
import { surLaFiche, designerDesQuIlParait } from './viser'

const BOUTON = 'mt-1 flex min-h-11 w-full cursor-pointer items-center justify-center rounded-xl border border-solid border-[var(--t)] bg-[var(--s)] px-3 text-sm font-semibold text-[color:var(--e)]'

function OuvrirExemple({ geste, onAller }) {
  const navigate = useNavigate()
  const { fiche, creer } = useFicheExemple(true)
  const [refus, setRefus] = useState(null)
  const [enCours, setEnCours] = useState(false)
  if (fiche === undefined) return null
  const ouvrir = async () => {
    setRefus(null)
    setEnCours(true)
    try {
      const f = fiche ?? await creer()
      onAller?.()
      navigate(`/crm/leads/${f.lead}`, fiche ? undefined : { state: { avisExemple: f.avis } })
      if (surLaFiche(geste)) designerDesQuIlParait(geste)
    } catch (erreur) {
      setRefus(getApiError(erreur).message)
      setEnCours(false)
    }
  }
  return (
    <>
      <button type="button" onClick={ouvrir} disabled={enCours} className={BOUTON}>Ouvrir ma fiche d’exemple</button>
      {refus && <p role="alert" className="m-0 mt-1 text-sm font-semibold text-destructive">{refus}</p>}
    </>
  )
}

export default function GesteAbsent({ geste, donnees, onAller }) {
  const technicien = estTechnicien(donnees)
  // La fiche d'exemple porte les gestes de la commerciale ; la file du jour s'y lit aussi.
  const exemple = !technicien && (surLaFiche(geste) || chemin(geste) === '/crm/relances')
  const suite = technicien
    ? 'Il apparaît quand un chantier de votre journée est ouvert.'
    : exemple ? 'Essayez-le sur la fiche d’exemple.' : 'Il apparaît dès qu’une ligne de la liste le permet.'
  return (
    <div role="status" aria-label="Geste introuvable" ref={(n) => n?.scrollIntoView?.({ block: 'nearest' })}
      className="mt-2 rounded-xl bg-[var(--f)] p-3 text-left text-sm text-[color:var(--e)]">
      <p className="m-0 font-semibold">« {geste.titre} » n’est pas à l’écran pour l’instant.</p>
      <p className="m-0 mt-0.5">{suite}</p>
      {exemple && <OuvrirExemple geste={geste} onAller={onAller} />}
    </div>
  )
}
