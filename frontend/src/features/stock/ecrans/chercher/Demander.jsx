import { useState } from 'react'
import Icone from '../../dessin/Icone'
import DemanderAuBureau, { ResultatDemande } from '../../commun/demanderAuBureau'
import { adresses } from '../../commun/api'
import useEnvois from '../../commun/useEnvois'

/** Le bandeau d'arrivage et son « Demander au bureau » : le formulaire et l'envoi sont la pièce commune. */
export default function Demander({ article, chantiers, initial, children }) {
  const [ouvert, setOuvert] = useState(false)
  const [etat, setEtat] = useState(null)
  const { gardes, refuses } = useEnvois()
  // Une demande gardée se suit dans la file, pour CET article : partie, elle le dit ; refusée, le bouton revient.
  const mienne = (g) => g.url === adresses.demander && g.corps.lignes?.some((l) => l.produit === (article.id ?? article.produit_id))
  let fait = etat
  if (etat === 'garde' && !gardes.some(mienne)) fait = refuses.some(mienne) ? null : 'envoyee'
  return (
    <>
      <div className="ch-arrivage">
        {children}
        {fait ? <div className="ch-fait"><ResultatDemande etat={fait} /></div> : (
          <button type="button" className="ch-demander" aria-expanded={ouvert} onClick={() => setOuvert((v) => !v)}>
            <Icone nom="message" taille={18} trait={2} />Demander au bureau
          </button>
        )}
      </div>
      {ouvert ? (
        <DemanderAuBureau produit={article} chantiers={chantiers} initial={initial}
          onAnnuler={() => setOuvert(false)} onEnvoyee={(e) => { setOuvert(false); setEtat(e) }} />
      ) : null}
    </>
  )
}
