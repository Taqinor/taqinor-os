# Réponses du fondateur — 06/12/2026, cinquième séance (question interactive, à son réveil)

Source : session « go L5 — calepinage, suite » du 06/12/2026. Portées dans `docs/audits/decisions.yml`
(D-ACAL-245 à 248). Toutes : l'option recommandée.

| n° | Question | Réponse retenue | Option écartée | Décision | Suite |
|---|---|---|---|---|---|
| 1 | Page publique : surface de toit de plus de 10 hectares saisie par un visiteur. | **Message sous le champ, demande envoyée sans la surface** : aucune demande ne peut être perdue. | bloquer l'envoi | D-ACAL-245 | déjà dans le lot 22 (`451573a9a`) |
| 2 | PDF client du pompage : dire que le variateur est juste ou trop petit ? | **Non, écran du vendeur seulement** ; le PDF client n'en parle pas. | phrase client dans le PDF | D-ACAL-246 | la partie « réserve en phrase client » de `0fce82dcb` est retirée du PDF (lane `ci-shard0`) |
| 3 | « Voir le devis » après « Générer le devis ». | **Ouvre la fiche du devis.** | liste des devis, ligne surlignée | D-ACAL-247 | ACAL866 (a) : à construire au lot 23 |
| 4 | Phrase interne du couple panneau / onduleur réécrite dans `etude_horaire.json` (hors de la lettre de D-ACAL-242). | **Garder** : l'exemple dit ce que le serveur sert ; aucun champ numérique ne change. | revenir à l'ancienne phrase | D-ACAL-248 | rien à faire |

## Fait du même moment
- Le fondateur, à son réveil : « et tu na pas avancer pdt preque 10h » — le lot est GELÉ : plus rien n'y entre sauf la
  correction des cinq tests du groupe 0 ; tout défaut trouvé ensuite part au lot 23.
