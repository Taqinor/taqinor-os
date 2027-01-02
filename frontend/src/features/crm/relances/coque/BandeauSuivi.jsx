import { Check } from 'lucide-react'
import { fuseauMaroc, heureMaroc } from '../../../../lib/dateLocale'

/* L5S-206 — bandeau flottant du suivi : titre, date, avancement de la journée,
   heure de la dernière lecture. Les nombres viennent de l'appelant (serveur) :
   absents, rien n'est écrit. `lueA` = instant de la dernière lecture réussie ; sans elle, `attente` dit
   si la lecture est en cours ou a échoué (L5S-173). */
const dateDuJour = () => {
  const maintenant = new Date()
  return maintenant.toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', timeZone: fuseauMaroc(maintenant),
  })
}

export default function BandeauSuivi({
  titre = 'Relances', titreEnH1 = false, faites = null, total = null, onVoirFait, lueA = null, attente = null, actions = null,
}) {
  const Titre = titreEnH1 ? 'h1' : 'p'
  const heure = lueA ? heureMaroc(lueA).replace(/^0(?=\d)/, '').replace(':', ' h ') : ''
  const avancement = Number.isInteger(faites) && Number.isInteger(total) && total > 0
  const Jauge = onVoirFait ? 'button' : 'div'
  return (
    <header className="cs-piece cs-bandeau" data-testid="cs-bandeau">
      <Titre className="cs-bandeau__titre">{titre}</Titre>
      <span className="cs-bandeau__date">{dateDuJour()}</span>
      <span className="cs-bandeau__espace" />
      {avancement && (
        <Jauge className="cs-jauge" {...(onVoirFait ? { type: 'button', onClick: onVoirFait } : {})}>
          <span className="cs-jauge__piste" aria-hidden="true">
            <span className="cs-jauge__part" style={{ width: `${Math.min(100, Math.round((100 * faites) / total))}%` }} />
          </span>
          <span><b>{faites} {faites > 1 ? 'faites' : 'faite'}</b> sur {total}</span>
        </Jauge>
      )}
      {!heure && attente && (
        <span className="cs-ajour cs-ajour--non">{attente === 'panne' ? 'pas à jour' : 'chargement en cours'}</span>
      )}
      {heure && (
        <span className="cs-ajour">
          <Check size={16} strokeWidth={2.4} aria-hidden="true" focusable="false" />
          {`À jour, ${heure}`}
        </span>
      )}
      {actions}
    </header>
  )
}
