import { jourNomme } from '../lib/textes'
import { repondreSerie, useQuestionSerie } from '../lib/serie'
import FeuilleACrans from './FeuilleACrans'

/** PT-18 — la question d'une occurrence déplacée ; fermer la feuille vaut « Celle-ci seulement ». */
export default function QuestionSerie() {
  const question = useQuestionSerie()
  if (!question) return null
  const { tache } = question
  return (
    <FeuilleACrans ouverte onFermer={() => repondreSerie(false)} titre="Déplacer aussi les suivantes ?" historique={false}>
      <div className="question-serie">
        <p>{`« ${tache.titre} » se répète ${tache.recurrence.libelle}. Celle-ci passe à ${jourNomme(tache.jour_prevu)}.`}</p>
        <div className="question-serie-choix">
          <button type="button" className="bouton second large" data-focus-initial onClick={() => repondreSerie(false)}>Celle-ci seulement</button>
          <button type="button" className="bouton second large" onClick={() => repondreSerie(true)}>Toutes les suivantes</button>
        </div>
      </div>
    </FeuilleACrans>
  )
}
