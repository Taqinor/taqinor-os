// L5S-135/137 — une seule rangée, de hauteur fixe, en tête de la file : la phrase de l'ordre, servie, ou à sa place
// ce qui vient d'arriver. `titree` : un titre de groupe suit, la rangée se range à sa droite quand la place le permet.
// Rien ne descend quand l'avis paraît ; un clic relit la file, où les lignes prennent leur place.
import { heureCasa } from './datesSuivi'

export default function BandeauNouveautes({ ordre, court = false, titree = false, nouvelles, promis, onAfficher }) {
  const avis = nouvelles > 0 || promis.length > 0
  return (
    <div className="cs-ordre" data-testid="ordre-file" data-titree={titree ? 'oui' : undefined}>
      <div role="status" className={avis ? 'cs-ordre__avis' : undefined}>
        {avis && (
          <p>
            {nouvelles > 0 && <>{nouvelles} {nouvelles > 1 ? 'nouvelles demandes' : 'nouvelle demande'}. </>}
            {promis.length === 1 && <>1 rappel promis est dû : {promis[0].lead_nom && <><bdi>{promis[0].lead_nom}</bdi>, </>}<bdi dir="ltr">{heureCasa(promis[0].promis_le)}</bdi>.</>}
            {promis.length > 1 && <>{promis.length} rappels promis sont dus.</>}
          </p>
        )}
      </div>
      {avis && <button type="button" className="cs-ordre__bouton focus-ring" onClick={onAfficher}>Afficher</button>}
      {!avis && ordre && <p className="cs-ordre__phrase">{court ? 'Ordre : du plus urgent au moins urgent.' : ordre}</p>}
    </div>
  )
}
