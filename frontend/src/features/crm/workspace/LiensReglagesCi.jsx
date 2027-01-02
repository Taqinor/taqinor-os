import { Link } from 'react-router-dom'

// Les deux réglages d'où viennent les prix manquants du devis C&I.
export default function LiensReglagesCi() {
  return (
    <>
      <Link to="/parametres">Paramètres</Link> (prestations) ou{' '}
      <Link to="/stock">Produits</Link> (articles)
    </>
  )
}
