import { heureDite, jourNomme } from '../lib/textes'
import { repondreSerie, useQuestionSerie } from '../lib/serie'
import FeuilleACrans from './FeuilleACrans'

/** « à mardi 12 janvier », « à 11 h », « à mardi 12 janvier, 11 h », « sans heure ». */
function versQuoi({ jour, heure }, tache) {
  const h = heure ? heureDite(tache.heure_debut) : ''
  if (!jour && !h) return 'sans heure'
  return `à ${[jour ? jourNomme(tache.jour_prevu) : '', h].filter(Boolean).join(', ')}`
}

/** PT-18 — la question d'une occurrence déplacée ; fermer la feuille vaut « Celle-ci seulement ». */
export default function QuestionSerie() {
  const question = useQuestionSerie()
  if (!question) return null
  const { tache, change } = question
  return (
    <FeuilleACrans ouverte onFermer={() => repondreSerie(false)} titre="Changer aussi les suivantes ?" historique={false}>
      <div className="question-serie">
        <p>{`« ${tache.titre} » se répète ${tache.recurrence.libelle}. Celle-ci passe ${versQuoi(change, tache)}.`}</p>
        <div className="question-serie-choix">
          <button type="button" className="bouton second large" data-focus-initial onClick={() => repondreSerie(false)}>Celle-ci seulement</button>
          <button type="button" className="bouton second large" onClick={() => repondreSerie(true)}>Toutes les suivantes</button>
        </div>
      </div>
    </FeuilleACrans>
  )
}
