import { useId, useState } from 'react'
import { Button } from '../../../ui'
import BoutonDore from './BoutonDore'
import ReporterRapide from './ReporterRapide'
import { CaseOuverture } from './PanneauPasOuvert'
import { suiteAnnoncee } from './suite'
import { PARCOURS, confirmationMessageExigee } from './parcours'
import { reponseDirecte } from './envoiFait'

/* L5S-144 — « Il a répondu » (maquette) : les réponses les plus courantes de l'étape, chacune avec sa suite.
   L'écran choisit LESQUELLES montrer, par leur code ; libellés, avertissements et suites viennent de la table et
   du serveur. Toucher une réponse l'envoie, sauf celle qui exige encore quelque chose : sa date, sa
   confirmation, le motif d'un « Perdu ». Toutes les autres restent sous « Autre réponse », dans « Fait ». */
const MONTREES = ['joint', 'a_repondu', 'rappel', 'question_prix', 'refus', 'ne_plus_contacter']

const reponsesMontrees = (reponses) => MONTREES.map((id) => reponses.find((r) => r.id === id)).filter(Boolean)

export default function PanneauReponse({
  etape, libelle, reponses, joursOuvres, ouvertureInconnue, occupe, refus, onEnvoyer, onPerdu, onAutre, onFerme,
}) {
  const [choisie, setChoisie] = useState(null)
  const [cochee, setCochee] = useState(false)
  const [confirmee, setConfirmee] = useState(false)
  const idGrise = useId()
  const attendCase = (r) => ouvertureInconnue && !cochee && confirmationMessageExigee(r)
  const choisir = (r) => {
    if (r.date && !joursOuvres?.length) onAutre(r)
    else if (r.date || r.confirmation) { setConfirmee(false); setChoisie(r) }
    else if (reponseDirecte(etape, r)) onEnvoyer(r)
    else onAutre(r)
  }
  const perdu = PARCOURS.modeles.perdu
  const montrees = reponsesMontrees(reponses)
  return (
    <div className="cs-ligne__hors cs-ligne__hors--large" role="group" aria-label={`${libelle} : ${etape.lead_nom}`} data-testid="panneau-repondu">
      {!choisie && (
        <>
          <p className="text-sm font-medium">Qu’a-t-il répondu ? Votre choix arrête les relances en cours ou pose la suite : c’est écrit sous chaque réponse.</p>
          {ouvertureInconnue && <CaseOuverture cochee={cochee} onCocher={setCochee} />}
          {/* L5S-144 — pourquoi des réponses sont grises, dit avant elles ; la phrase part avec le gris. */}
          {montrees.some(attendCase) && (
            <p id={idGrise} className="text-xs text-muted-foreground">
              Les réponses grisées parlent de ce message, qui n’a pas été ouvert depuis l’ERP : cochez la case s’il est parti de votre téléphone.
            </p>
          )}
          <div className="cs-reponses">
            {montrees.map((r) => (
              <button key={r.id} type="button" className="cs-reponse" disabled={occupe || attendCase(r)} aria-describedby={attendCase(r) ? idGrise : undefined} onClick={() => choisir(r)}>
                <b>{r.label}</b>
                <span data-suite>{suiteAnnoncee(etape, r, joursOuvres)}</span>
                {r.avertissement && <span className="cs-reponse__alerte">{r.avertissement}</span>}
              </button>
            ))}
            {onPerdu && (
              <button type="button" className="cs-reponse" disabled={occupe} onClick={onPerdu}>
                <b>{perdu.label}</b>
                <span data-suite>{perdu.precision}</span>
              </button>
            )}
          </div>
        </>
      )}
      {choisie?.date && (
        <ReporterRapide
          etape={etape} joursOuvres={joursOuvres} occupe={occupe} refus={refus} bouton={choisie.label}
          avant={<p className="text-sm font-medium">{choisie.label}</p>}
          suite={<p className="text-xs text-muted-foreground">{suiteAnnoncee(etape, choisie, joursOuvres)}</p>}
          onChoisir={(date) => onEnvoyer(choisie, date)} onFerme={() => setChoisie(null)}
        />
      )}
      {choisie?.confirmation && (
        <>
          <p className="text-xs font-medium cs-refus">{choisie.avertissement}</p>
          <label className="cs-ligne__case">
            <input type="checkbox" checked={confirmee} onChange={(e) => setConfirmee(e.target.checked)} />
            <span>{choisie.confirmation}</span>
          </label>
          <p className="text-xs text-muted-foreground">{suiteAnnoncee(etape, choisie, joursOuvres)}</p>
          <div className="flex flex-wrap gap-2">
            <BoutonDore type="button" size="sm" disabled={!confirmee || occupe} onClick={() => onEnvoyer(choisie)}>{choisie.label}</BoutonDore>
            <Button type="button" size="sm" variant="ghost" disabled={occupe} onClick={() => setChoisie(null)}>Revenir aux réponses</Button>
          </div>
        </>
      )}
      {refus && !choisie?.date && <p role="alert" className="text-xs cs-refus">{refus}</p>}
      {!choisie && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="outline" disabled={occupe} onClick={() => onAutre(null)}>Autre réponse</Button>
          <Button type="button" size="sm" variant="ghost" disabled={occupe} onClick={onFerme}>Fermer</Button>
        </div>
      )}
    </div>
  )
}
