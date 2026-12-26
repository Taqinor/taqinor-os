import { useState } from 'react'
import Icone from '../../dessin/Icone'
import DemanderAuBureau, { ResultatDemande } from '../../commun/demanderAuBureau'

/** Le bandeau d'arrivage et son « Demander au bureau » : le formulaire et l'envoi sont la pièce commune. */
export default function Demander({ article, chantiers, initial, children }) {
  const [ouvert, setOuvert] = useState(false)
  const [etat, setEtat] = useState(null)
  return (
    <>
      <div className="ch-arrivage">
        {children}
        {etat ? <div className="ch-fait"><ResultatDemande etat={etat} /></div> : (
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
