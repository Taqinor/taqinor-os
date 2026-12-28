import { Check } from 'lucide-react'
import { fuseauMaroc, heureMaroc } from '../../../../lib/dateLocale'

/* L5S-206 — bandeau flottant du suivi : titre, date, avancement de la journée,
   heure de la dernière lecture. Les nombres viennent de l'appelant (serveur) :
   absents, rien n'est écrit. `lueA` = instant de la dernière lecture réussie. */
const dateDuJour = () => {
  const maintenant = new Date()
  const texte = maintenant.toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', timeZone: fuseauMaroc(maintenant),
  })
  return texte.charAt(0).toUpperCase() + texte.slice(1)
}

export default function BandeauSuivi({
  titre = 'Relances', titreEnH1 = false, faites = null, total = null, onVoirFait, lueA = null, actions = null,
}) {
  const Titre = titreEnH1 ? 'h1' : 'p'
  const heure = lueA ? heureMaroc(lueA).replace(':', ' h ') : ''
  const avancement = Number.isInteger(faites) && Number.isInteger(total) && total > 0
  const Jauge = onVoirFait ? 'button' : 'div'
  return (
    <header className="cs-piece cs-bandeau">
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
