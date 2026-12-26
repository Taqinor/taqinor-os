/* La carte de droite : un geste à la fois, ouvert par `?geste=`. */
import { useState } from 'react'
import Icone from '../../dessin/Icone'
import useEnvois from '../../commun/useEnvois'
import { frenchError } from '../../../../lib/frenchError'
import Charger from './Charger'
import { Casse, Recevoir, Rendre, Sortir } from './Gestes'
import { TITRES } from './titres'

const ONGLETS = [['charger', 'Charger', 'camion'], ['sortir', 'Sortir', 'haut'], ['rendre', 'Rendre', 'depot'], ['recevoir', 'Recevoir', 'telecharger']]

export default function Panneau({ geste, onGeste, onFermer, onChantier, onEcrit, ...donnees }) {
  const [fait, setFait] = useState(null)
  const [tour, setTour] = useState(0)
  const [erreur, setErreur] = useState('')
  const { envoyer } = useEnvois()
  const onFait = (f) => { setFait(f); setErreur(''); onEcrit() }
  const annuler = async () => {
    try {
      await envoyer({ titre: 'Annuler', url: fait.annuler, corps: {} })
      setFait(null)
      setTour((t) => t + 1)
      onEcrit()
    } catch (err) { setErreur(err?.response?.data?.detail || frenchError(err, "L'annulation n'a pas abouti.")) }
  }
  const aller = (g) => { setFait(null); onGeste(g) }
  const commun = { ...donnees, onFait }
  const cle = `${geste}-${tour}`
  return (
    <section className="mv-panneau" aria-label={TITRES[geste]}>
      <div className="mv-panneau__tete">
        <h2>{TITRES[geste]}</h2>
        {geste !== 'casse' ? <button type="button" className="mv-lien" onClick={() => aller('casse')}>Déclarer une casse</button> : null}
        <button type="button" className="mv-fermer" aria-label="Fermer" onClick={onFermer}><Icone nom="croix" taille={18} /></button>
      </div>
      <div className="mv-onglets" role="group" aria-label="Que voulez-vous faire ?">
        {ONGLETS.map(([c, mot, icone]) => (
          <button key={c} type="button" aria-pressed={geste === c} onClick={() => aller(c)}>
            <Icone nom={icone} taille={18} />{mot}
          </button>
        ))}
      </div>
      {fait ? (
        <div className="mv-fait" role="status">
          <Icone nom="coche" taille={20} trait={2.4} />
          <b>{fait.titre}</b>
          {fait.annuler ? <button type="button" className="mv-lien" onClick={annuler}>Annuler</button> : null}
          <button type="button" className="mv-lien" onClick={() => { setFait(null); setTour((t) => t + 1) }}>
            {geste === 'charger' ? 'Charger une autre camionnette' : 'Continuer'}
          </button>
          {erreur ? <p role="alert">{erreur}</p> : null}
        </div>
      ) : null}
      {geste === 'charger' && !fait ? <Charger key={cle} {...commun} onChantier={onChantier} /> : null}
      {geste === 'sortir' ? <Sortir key={cle} {...commun} onCharger={(c) => { onChantier(c); aller('charger') }} /> : null}
      {geste === 'rendre' ? <Rendre key={cle} {...commun} /> : null}
      {geste === 'recevoir' ? <Recevoir key={cle} {...commun} /> : null}
      {geste === 'casse' ? <Casse key={cle} {...commun} /> : null}
    </section>
  )
}
