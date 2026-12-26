import { Link } from 'react-router-dom'
import { toNumber } from '../../../../lib/format'
import { compte, decaler, jour } from '../../commun/mots'
import { montant } from './donnees'

/* Stock L5 — Achats : réclamations (passées en enfant), factures à payer (droit de voir les prix) et les portes vers le reste. */
function Factures({ factures, auj }) {
  const dues = factures.filter((f) => f.statut !== 'payee' && toNumber(f.solde_du) > 0)
  if (!dues.length) return null
  const total = dues.reduce((s, f) => s + toNumber(f.solde_du), 0)
  const echeances = dues.map((f) => f.date_echeance).filter(Boolean).sort()
  const jourSemaine = (new Date(`${auj}T12:00:00Z`).getUTCDay() + 6) % 7
  const finSemaine = decaler(auj, 6 - jourSemaine)
  const cetteSemaine = echeances.filter((e) => e <= finSemaine).length
  return (
    <article className="st-carte st-achats__tuile st-achats__factures">
      <h3>Factures à payer</h3>
      <p className="st-achats__somme">{montant(total)} <small>DH</small></p>
      <p>{cetteSemaine > 0 ? `${compte(cetteSemaine, 'facture')} cette semaine` : `${compte(dues.length, 'facture')} à payer`}</p>
      {echeances[0] && <p><b>La plus proche : {jour(echeances[0], { auj, relatif: false })}</b></p>}
      <small>visible par vous seulement</small>
      <span className="st-achats__ressort" />
      <Link className="st-bouton st-bouton--discret" to="/stock/factures-fournisseur">Voir les factures</Link>
    </article>
  )
}

export default function Pied({ children, factures, bons, fournisseurs, auj }) {
  const brouillons = bons?.filter((b) => b.statut === 'brouillon').length
  return (
    <>
      <div className="st-achats__tuiles">
        {children}
        {factures && <Factures factures={factures} auj={auj} />}
      </div>
      <nav className="st-achats__barre" aria-label="Le reste des achats">
        <Link to="/stock/bons-commande-fournisseur">
          {brouillons === undefined ? 'Brouillons' : `Brouillons : ${brouillons || 'aucun'}`}
        </Link>
        <Link to="/stock/fournisseurs">{fournisseurs ? `Fournisseurs : ${fournisseurs.length}` : 'Fournisseurs'}</Link>
        <Link to="/stock/bons-commande-fournisseur">Commandes reçues</Link>
      </nav>
    </>
  )
}
