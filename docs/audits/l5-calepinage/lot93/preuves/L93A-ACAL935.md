# ACAL935 — relecteur A, lot 93

Bundles servis : `index-DheFZajo.js` (à partir de 03:49 UTC), puis `index-Bxo9XBZz.js` (tête annoncée 79a661ccac, à partir de 04:34 UTC) · 28/12/2026 · 1440 × 900. Dossiers 1140 et 1141, devis brouillons 1010 et 1011, tous à moi. Le dossier n'est pas celui de T1-S1-020 : c'est un dossier « à compléter » équivalent.

| Clause | Verdict | Mesure |
|---|---|---|
| Le résumé de l'affectation dit « À compléter : N points » | TENUE (4 passages, ancien bundle) | « Verdict du serveur : À compléter : 4 points (électrique) ». Même nombre que la synthèse de l'étape : « 4 points à régler (électrique) ». |
| Le cadre du devis dit « À compléter : N points » | TENUE (1 passage sur l'ancien bundle, 2 sur le nouveau) | Ancien : « À compléter : 9 points (toutes les étapes) ». Nouveau, après deux changements de pose à l'écran et deux resynchronisations confirmées : « À compléter : 5 points (électrique) » (24 panneaux), puis « À compléter : 4 points (électrique) » (23 panneaux). |
| Jamais « indéterminé » ni « conforme » | TENUE au résumé (4 passages) et au cadre (3 passages) | Aucun des deux mots. Le détail des contrôles, à l'étape Électrique, finit des lignes par « Conforme. » : contrôle ligne à ligne, hors de la clause. |

Remarque : D-ACAL-378 veut que la carte du devis compte toutes les étapes. Sur le nouveau bundle elle dit « (électrique) », au moment où toutes les étapes sont « non relu » (constat 5). Le lien entre les deux n'est pas prouvé.

## Constats nouveaux, hors des clauses

1. **GRAVE — une resynchronisation confirmée laisse le devis à 10 panneaux pour une pose de 23, et l'en-tête dit « Devis à jour ».** Gestes, à l'écran seulement, 2 passages sur le nouveau bundle : Panneaux, « Le plus de panneaux » (24 panneaux), puis « Portrait » (23) ; Documents, « Resynchroniser le devis », « Confirmer et resynchroniser ». Vu : « Aucune ligne du devis ne change. Total TTC 92 000,00 → 92 000,00 », puis en-tête « pose : 23 panneaux · devis : 10 » à côté de « Devis à jour ». Devis relu : ligne sans batterie 10, ligne avec batterie 12. Réponse du serveur (`sync-devis/`) : `panneaux: 10, kwc: 16.33, lignes_modifiees: 0`, soit 10 panneaux avec la puissance de 23. Après rechargement (2 passages), la même page dit « Devis à jour » en haut et « Le devis ne suit plus la conception » dans « Prêt à envoyer ? ». Attendu : le devis passe à 23, ou l'écran dit pourquoi il ne suit pas, sans « Devis à jour ». Même chose par le choix « Calepinage — mettre à jour le devis » : « Rien à changer : le devis porte déjà cette conception » (10 contre 12, ancien bundle).
   Réserves : devis brouillon, à moi, aucun devis envoyé touché ; vu sur un seul dossier, dont le module n'est plus au catalogue, ce qui peut être la cause (non prouvé) ; la valeur 10 de la ligne sans batterie vient de ma modification par l'API, l'écart avec 23 vient de l'écran. D-ACAL-262 veut qu'un brouillon sans chiffre changé passe au vert ; elle ne dit rien d'un devis dont le nombre de panneaux diffère de la pose. Non essayé : l'envoi d'un tel devis.
   Captures `f2-pose`, `f2-cadre`, `f3-pose`, `f3-apercu`, `f3-cadre`, `f3-recharge`, `f4-doc-p1`, `f4-doc-p2`, `choix-avant`, `choix-apres`.
2. **La réponse au clic sur « Resynchroniser le devis » est hors de l'écran** : y = 1322 px sur un écran de 900 px, sans défilement (ancien bundle). Captures `sync-apercu-p0`, `sync-apercu-p1`, `diag-clic`.
3. **Deux nombres pour « la conception du lead »** : 10 panneaux dans le cadre, 15 de 715 W dans « Prêt à envoyer ? » ; l'option (sans ou avec batterie) n'est pas nommée (ancien bundle). Captures `sync-apres-p0`, `diag-clic`.
4. **Refus de « Générer le devis » coupé** : « … le devis attend son chiffre. Il manque » puis « Voir le détail » ; ce qui manque est caché. 2 passages (ancien bundle), captures `gen-p1`, `gen-p2`.
5. **Juste après une resynchronisation confirmée**, les étapes disent « non relu » et les documents « Contrôles : relecture impossible », avec « Réessayer la lecture » (2 passages, nouveau bundle). Un rechargement suffit : tout est relu. Captures `f2-cadre`, `f3-cadre`, puis `f4-doc-p2`.
6. **L'aperçu du plan de pose reste sur l'ancienne pose** : 24 panneaux dessinés alors que la page dit « Faits à partir de la version enregistrée à 04:44 », qui en a 23. Vu une fois ; juste après rechargement. Captures `f3-apercu`, `f3-cadre`, puis `f4-doc-p2`.

Captures dans `C:/dev/taqinor-pile-revue/preuves-2812/`, préfixe `L93A-935-1141-`.

COCHABLE : OUI
