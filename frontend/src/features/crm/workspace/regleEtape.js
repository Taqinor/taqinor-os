// L5F-201 — règle d'étape de la fiche, PURE (aucun React) : quelles questions
// poser avant d'écrire un changement d'étape. La fiche garde l'ordre d'appel et
// les dialogues ; ici, seulement la décision. Testable avec node --test.
import { COLD_STAGE, isSortieSigne, isStageMoveBackward } from '../stages.js'

export function regleChangementEtape(courante, cible) {
  const recul = isStageMoveBackward(courante, cible)
  return {
    // Décision fondateur 08/10/2026 — quitter « Signé » dés-accepte le devis
    // côté serveur : la question est posée. Pas vers Froid : le serveur le
    // refuse à une fiche signée, le dialogue du Froid le dit sans rien demander.
    confirmerSortieSigne: !recul && cible !== COLD_STAGE && isSortieSigne(courante, cible),
    // ACVI9 — le Froid exige une raison.
    demanderRaisonFroid: cible === COLD_STAGE,
    // Retour en arrière : question, puis PATCH marqué `confirme_recul`.
    confirmerRecul: recul && cible !== COLD_STAGE,
  }
}
