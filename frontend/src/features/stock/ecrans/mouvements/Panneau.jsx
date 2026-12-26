/* La carte de droite : un geste à la fois, ouvert par `?geste=`. */
import { useState } from 'react'
import Icone from '../../dessin/Icone'
import useEnvois from '../../commun/useEnvois'
import Bandeau from './Bandeau'
import { frenchError } from '../../../../lib/frenchError'
import Charger from './Charger'
import { Casse, Recevoir, Rendre, Sortir } from './Gestes'
import { MOTS, TITRES } from './titres'
import useCles from './useCles'
import { EtatLecture } from '../../commun/Pieces'

const ONGLETS = [['charger', 'Charger', 'camion'], ['sortir', 'Sortir', 'haut'], ['rendre', 'Rendre', 'depot'], ['recevoir', 'Recevoir', 'telecharger']]

export default function Panneau({ geste, onGeste, onFermer, onChantier, onEcrit, listes, ...donnees }) {
  const cles = useCles()
  const [fait, setFait] = useState(null)
  const [tour, setTour] = useState(0)
  const [erreur, setErreur] = useState('')
  const { envoyer } = useEnvois()
  const onFait = (f) => { setFait(f); setErreur(''); onEcrit() }
  const annuler = async () => {
    try {
      const gardees = []
      for (const url of fait.annuler) {
        const cle = cles.de(url)
        const r = await envoyer({ titre: 'Annuler', url, corps: {}, cle })
        cles.fini(url)
        if (r?.etat === 'garde') gardees.push({ cle })
      }
      if (gardees.length) { setFait({ titre: 'Annulation', garde: true, cles: gardees, mots: MOTS.annuler }); return }
      setFait(null)
      setTour((t) => t + 1)
      onEcrit()
    } catch (err) { setErreur(err?.response?.data?.detail || frenchError(err, "L'annulation n'a pas abouti.")) }
  }
  const aller = (g) => { setFait(null); onGeste(g) }
  const tenues = new Set(fait?.cles?.map((c) => c.cle))
  const commun = { ...donnees, onFait, onEcrit, tenues }
  const enPanne = listes.filter((l) => l.erreur)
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
      {enPanne.length ? <EtatLecture erreur={enPanne[0].erreur} relire={() => enPanne.forEach((l) => l.relire())} /> : null}
      {fait ? (
        <Bandeau fait={fait} mots={fait.mots ?? MOTS[geste]} onEcrit={onEcrit}>
          {fait.annuler?.length && !fait.garde ? <button type="button" className="mv-lien" onClick={annuler}>Annuler</button> : null}
          <button type="button" className="mv-lien" onClick={() => { setFait(null); setTour((t) => t + 1) }}>
            {geste === 'charger' ? 'Charger une autre camionnette' : 'Continuer'}
          </button>
          {erreur ? <p role="alert">{erreur}</p> : null}
        </Bandeau>
      ) : null}
      {geste === 'charger' && !fait ? <Charger key={cle} {...commun} onChantier={onChantier} /> : null}
      {geste === 'sortir' ? <Sortir key={cle} {...commun} onCharger={(c) => { onChantier(c); aller('charger') }} /> : null}
      {geste === 'rendre' ? <Rendre key={cle} {...commun} /> : null}
      {geste === 'recevoir' ? <Recevoir key={cle} {...commun} /> : null}
      {geste === 'casse' ? <Casse key={cle} {...commun} /> : null}
    </section>
  )
}
