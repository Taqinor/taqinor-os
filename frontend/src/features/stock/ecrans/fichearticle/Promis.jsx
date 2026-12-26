import { EtatLecture } from '../../commun/Pieces'
import { compte, quantite } from '../../commun/mots'
import { dateCourte, finSerie, jourCourt, motArticle } from './donnees'

/* « Promis à » : les chantiers qui attendent l'article, dans l'ordre servi. */
export default function Promis({ produit, lecture }) {
  const { donnees, erreur, chargement, relire } = lecture
  const lignes = donnees?.lignes ?? []
  const mot = motArticle(produit)
  return (
    <section className="sfi-carte sfi-promis" aria-label="Promis à">
      <header>
        <h2>Promis à</h2>
        {donnees && lignes.length > 0 && <span>{compte(donnees.total, mot)}, {compte(lignes.length, 'chantier')}</span>}
      </header>
      <EtatLecture chargement={chargement && !donnees} erreur={erreur} relire={relire}
        vide={donnees && !lignes.length ? "Aucun chantier n'attend cet article." : null} />
      {!erreur && lignes.length > 0 && (
        <ul>
          {lignes.map((l) => {
            const date = dateCourte(l.date_pose)
            const series = l.numeros_serie ?? []
            const detail = [
              jourCourt(l.date_pose),
              l.equipe ? `Équipe ${l.equipe}` : null,
              series.length ? `numéro ${series.map(finSerie).join(', ')}` : null,
              produit.suivi_serie && series.length < Number(l.quantite) ? 'numéro à choisir' : null,
            ].filter(Boolean).join(' · ')
            return (
              <li key={l.installation_id}>
                {date
                  ? <span className="sfi-date"><b>{date.jour}</b><small>{date.mois}</small></span>
                  : <span className="sfi-date sfi-date--sans"><small>sans</small><small>date</small></span>}
                <span className="sfi-promis__qui"><strong>{l.nom}</strong><span>{detail}</span></span>
                <b className="sfi-promis__qte" aria-label={compte(l.quantite, mot)}>{quantite(l.quantite)}</b>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
