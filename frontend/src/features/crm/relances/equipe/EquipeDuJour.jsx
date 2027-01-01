// L5S-168 — « Aujourd'hui » : une rangée par personne, dans l'ordre servi de l'équipe (aucun classement), et le
// total. La journée de chacun (`jour` : faites, restantes, jointes en 30 jours) et les fiches suivies viennent du
// cockpit d'équipe, les retards du contrôle du suivi (`par_commercial`) ; un serveur qui ne sert pas `jour` laisse les
// étapes prévues et faites du contrôle. Un nombre que le serveur n'a pas servi s'écrit « – », jamais zéro.
import { Link } from 'react-router-dom'
import RondPersonne from '../../signes/RondPersonne'
import { dontRappelsManuels, nombre, pl } from '../../../../pages/crm/controleSuiviTexte'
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
    faitesJour: membre.jour?.faites_aujourdhui, restantes: membre.jour?.restantes,
    jointes: membre.jour?.jointes_30_jours, inactif: membre.jour?.jours_sans_activite,
  }
}

// Les colonnes de la maquette ; sans la journée servie, celles du contrôle.
const COLONNES = [['faitesJour', 'Faites'], ['restantes', 'Restantes'], ['retards', 'En retard'], ['fiches', 'Fiches suivies'], ['jointes', 'Jointes, 30 jours']]
const colonnesDuControle = (controle) => [
  ['jour', 'Prévues aujourd’hui'], ['retards', 'En retard'], ['fiches', 'Fiches suivies'],
  ['faites', `Étapes faites${controle ? `, ${nombre(controle.periode_jours)} jours` : ''}`],
]

/** Le pied du tableau : ce que compte « En retard ». `manuels` = le total servi, ou `null` s'il ne l'est pas. */
function phraseRetards(manuels) {
  if (manuels === null) return 'Les retards sont ceux du contrôle du suivi.'
  if (manuels === 0) return 'Les retards sont ceux du contrôle du suivi : aucun rappel posé à la main n’est en retard.'
  return `Les retards sont ceux du contrôle du suivi, ${dontRappelsManuels(manuels)} : ceux-là n’ont pas de ligne d’étape dans la file.`
}

const Nombre = ({ n }) => (n === null ? <span title="pas mesuré">–</span> : nombre(n))

export default function EquipeDuJour({ membres, controle, perime, ouvert, onOuvrir }) {
  const rangs = membres.map((m) => rangDe(m, controle))
  const journee = membres.length > 0 && membres.every((m) => m.jour)
  const colonnes = journee ? COLONNES : colonnesDuControle(controle)
  const reste = somme(rangs, journee ? 'restantes' : 'jour')
  // D-SUIVI-24 — les rappels posés à la main comptent dans « En retard » sans avoir d'étape : la phrase du pied
  // dit combien (servi par personne), au lieu de promettre le même nombre que la file.
  const manuels = membres.length > 0 && membres.every((m) => Number.isInteger(m.suivi?.rappels_manuels_en_retard))
    ? membres.reduce((n, m) => n + m.suivi.rappels_manuels_en_retard, 0) : null
  return (
    <>
      <header className="cs-carte__tete">
        <h2 className="cs-carte__titre">Aujourd’hui</h2>
        {reste !== null && (
          <span className="cs-controle__nom">
            {nombre(reste)} {journee ? pl(reste, 'étape restante', 'étapes restantes') : pl(reste, 'étape prévue', 'étapes prévues')}
          </span>
        )}
      </header>
      <Tableau className="cs-gens" nom="Le travail du jour, par personne">
        <thead>
          <tr>
            <th scope="col">Personne</th>
            {colonnes.map(([cle, nom]) => <th key={cle} scope="col">{nom}</th>)}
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
                    {r.inactif > 1 && <small>sans activité depuis {nombre(r.inactif)} jours</small>}
                    {r.inactif === null && <small>aucune activité</small>}
                  </span>
                </span>
              </th>
              {colonnes.map(([cle]) => (
                <td key={cle}>
                  {cle === 'retards' && r.retards > 0 ? (
                    <button
                      type="button" className="cs-gens__retard" aria-expanded={ouvert === r.id} onClick={() => onOuvrir(r.id)}
                      aria-label={`${nombre(r.retards)} ${pl(r.retards, 'retard', 'retards')} de ${r.nom}, ouvrir la liste`}
                    >{nombre(r.retards)}</button>
                  ) : <Nombre n={r[cle]} />}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr data-testid="equipe-jour-total">
            <th scope="row">Total</th>
            {colonnes.map(([cle]) => <td key={cle}><Nombre n={somme(rangs, cle)} /></td>)}
          </tr>
        </tfoot>
      </Tableau>
      <p className="cs-controle__nom" role={perime ? 'status' : undefined}>
        {perime ? 'Pas à jour : le contrôle du suivi n’a pas répondu.' : phraseRetards(manuels)}
      </p>
    </>
  )
}
