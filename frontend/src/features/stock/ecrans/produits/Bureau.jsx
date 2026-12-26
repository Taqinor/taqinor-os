import { useState } from 'react'
import { lectures } from '../../commun/api'
import useLecture from '../../commun/useLecture'
import DemanderAuBureau, { ResultatDemande } from '../../commun/demanderAuBureau'

/* Qui ne commande pas demande : le formulaire est la pièce commune. Rien sans le droit servi par `aujourdhui/`. */
export default function Bureau({ produit }) {
  const jour = useLecture(lectures.aujourdhui).donnees
  const [ouvert, setOuvert] = useState(false)
  const [etat, setEtat] = useState(null)
  const droits = jour?.droits
  const chantiers = (jour?.a_charger ?? []).map((c) => c.installation).filter(Boolean)
  if (droits?.demander_au_bureau !== true || !(droits.gerer_le_magasin || chantiers.length)) return null
  return (
    <div className="st-bureau">
      {etat ? <ResultatDemande etat={etat} /> : ouvert ? (
        <DemanderAuBureau produit={produit} chantiers={chantiers}
          onAnnuler={() => setOuvert(false)} onEnvoyee={(e) => { setOuvert(false); setEtat(e) }} />
      ) : <button type="button" className="st-bouton st-bouton--contour" onClick={() => setOuvert(true)}>Demander au bureau</button>}
    </div>
  )
}
