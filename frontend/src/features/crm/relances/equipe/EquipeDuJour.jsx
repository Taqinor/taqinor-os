// L5S-168 — « Aujourd'hui » : une rangée par personne, dans l'ordre servi de l'équipe (aucun classement), et le
// total. Retards, étapes du jour et étapes faites viennent du contrôle du suivi (`par_commercial`), les fiches
// suivies du cockpit d'équipe. Un nombre que le serveur n'a pas servi s'écrit « – », jamais zéro.
import { Link } from 'react-router-dom'
import RondPersonne from '../../signes/RondPersonne'
import { nombre, pl } from '../../../../pages/crm/controleSuiviTexte'
import { Tableau } from './TableauxEquipe'

const somme = (rangs, cle) => (rangs.every((r) => typeof r[cle] === 'number') ? rangs.reduce((n, r) => n + r[cle], 0) : null)

/** Les nombres d'une personne. Absente de `par_commercial` : aucune étape sur la période si le compte qui lit voit
 *  l'équipe, sinon inconnu (le retard, lui, est aussi servi par le cockpit d'équipe, avec la même règle). */
function rangDe(membre, controle) {
  const servi = controle?.par_commercial?.find((p) => p.id === membre.id)
  const voitTout = controle && controle.raison !== 'hors_role' && controle.portee !== 'mes_dossiers'
  const lu = (cle) => servi?.[cle] ?? (voitTout && !servi ? 0 : null)
  return {
    id: membre.id, nom: membre.nom, responsable: membre.est_responsable,
    jour: lu('aujourdhui'), faites: lu('touches_faites'),
    retards: servi?.en_retard_actuel ?? membre.suivi.relances_en_retard,
    fiches: membre.pipeline.leads_ouverts,
  }
}

const Nombre = ({ n }) => (n === null ? <span title="pas mesuré">–</span> : nombre(n))

export default function EquipeDuJour({ membres, controle, perime, ouvert, onOuvrir }) {
  const rangs = membres.map((m) => rangDe(m, controle))
  const jour = somme(rangs, 'jour')
  return (
    <>
      <header className="cs-carte__tete">
        <h2 className="cs-carte__titre">Aujourd’hui</h2>
        {jour !== null && <span className="cs-controle__nom">{nombre(jour)} {pl(jour, 'étape prévue', 'étapes prévues')}</span>}
      </header>
      <Tableau className="cs-gens" nom="Le travail du jour, par personne">
        <thead>
          <tr>
            <th scope="col">Personne</th>
            <th scope="col">Prévues aujourd’hui</th>
            <th scope="col">En retard</th>
            <th scope="col">Fiches suivies</th>
            <th scope="col">Étapes faites{controle ? `, ${nombre(controle.periode_jours)} jours` : ''}</th>
          </tr>
        </thead>
        <tbody>
          {rangs.map((r) => (
            <tr key={r.id} data-testid={`equipe-jour-${r.id}`}>
              <th scope="row">
                <span className="cs-gens__qui">
                  <RondPersonne nom={r.nom} taille={32} lettres={1} muet />
                  <span>
                    <Link to={`/crm/leads?owner=${r.id}`}><bdi>{r.nom}</bdi></Link>
                    {r.responsable && <small>responsable de l’équipe</small>}
                  </span>
                </span>
              </th>
              <td><Nombre n={r.jour} /></td>
              <td>
                {r.retards > 0 ? (
                  <button
                    type="button" className="cs-gens__retard" aria-expanded={ouvert === r.id} onClick={() => onOuvrir(r.id)}
                    aria-label={`${nombre(r.retards)} ${pl(r.retards, 'retard', 'retards')} de ${r.nom}, ouvrir la liste`}
                  >{nombre(r.retards)}</button>
                ) : <Nombre n={r.retards} />}
              </td>
              <td><Nombre n={r.fiches} /></td>
              <td><Nombre n={r.faites} /></td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr data-testid="equipe-jour-total">
            <th scope="row">Total</th>
            {['jour', 'retards', 'fiches', 'faites'].map((cle) => <td key={cle}><Nombre n={somme(rangs, cle)} /></td>)}
          </tr>
        </tfoot>
      </Tableau>
      <p className="cs-controle__nom" role={perime ? 'status' : undefined}>
        {perime ? 'Pas à jour : le contrôle du suivi n’a pas répondu.' : 'Les retards sont comptés comme dans la file et le contrôle.'}
      </p>
    </>
  )
}
