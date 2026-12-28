# ACAL935 — relecteur A, lot 93

Bundle servi : `index-DheFZajo.js` (code d'avant l'arrêt de l'ERP d'essai) · 28/12/2026, à partir de 03:49 UTC · 1440 × 900. Dossiers 1140 et 1141, devis brouillons 1010 et 1011, tous à moi. Le dossier n'est pas celui de T1-S1-020 : c'est un dossier « à compléter » équivalent.

| Clause | Verdict | Mesure |
|---|---|---|
| Le résumé de l'affectation dit « À compléter : N points » | TENUE (2 passages avant la resynchronisation, 2 après) | « Verdict du serveur : À compléter : 4 points (électrique) ». Même nombre que la synthèse de l'étape : « 4 points à régler (électrique) ». |
| Le cadre du devis dit « À compléter : N points » | TENUE AU PREMIER PASSAGE, SECOND PASSAGE NON JOUÉ | Après « Resynchroniser le devis » puis la confirmation : « À compléter : 9 points (toutes les étapes) », à côté de « 9 points à régler, dont 1 bloquant ». Deux comptes nommés : c'est voulu (D-ACAL-378). |
| Jamais « indéterminé » ni « conforme » | TENUE au résumé (4 passages) et au cadre (1 passage) | Aucun des deux mots dans le cadre ni dans le résumé. Le détail des contrôles, à l'étape Électrique, finit des lignes par « Conforme. » : c'est le contrôle ligne à ligne, hors de la clause. |

Second passage du cadre, essais sans succès : trois resynchronisations du devis 1011 après l'avoir modifié (le serveur répond « Rien à changer », le cadre ne s'ouvre pas) ; nouveau devis pour le dossier 1140 (409 « La simulation de la pose est en cours », deux fois) ; rattachement du devis 1010 au dossier 1140 (404, dossier d'un autre lead : refus normal). Reste à essayer : modifier la pose de 1141.

## Constats nouveaux, hors des clauses

1. **Le choix « Calepinage — mettre à jour le devis » ne met rien à jour.** Le devis brouillon porte 10 panneaux 715 W sur sa ligne « sans batterie », la pose 12 panneaux 710 W. Gestes : Documents, « Resynchroniser le devis », cocher « Calepinage — mettre à jour le devis », « Garder ce choix et mettre à jour ». Vu : « Rien à changer : le devis porte déjà cette conception. Rien n'a été écrit. » juste sous la carte qui montre 10 contre 12 ; l'en-tête dit à la fois « pose : 12 panneaux · devis : 10 » et « Devis à jour ». Relu après : ligne toujours à 10. Attendu : le devis passe à 12, ou la phrase dit pourquoi il ne change pas. Réserve : j'ai mis la quantité à 10 par l'API (saisie manuelle à faux) ; je n'ai pas refait l'écart depuis l'écran du devis. Même réponse avec 11 panneaux marqués « saisis à la main ». Captures `L93A-935-1141-choix-avant.png`, `-choix-apres.png`, `-diag-bas.png`.
2. **La réponse au clic sur « Resynchroniser le devis » est hors de l'écran** : elle s'écrit à y = 1322 px sur un écran de 900 px, sans défilement ; le vendeur croit que rien ne s'est passé. Captures `L93A-935-1141-sync-apercu-p0.png`, `-p1.png`, `-diag-clic.png`.
3. **Deux nombres pour « la conception du lead »** : le cadre dit 10 panneaux, la liste « Prêt à envoyer ? » dit 15 de 715 W. L'option (sans ou avec batterie) n'est pas nommée. Captures `-sync-apres-p0.png`, `-diag-clic.png`.
4. **Refus de « Générer le devis » coupé** : « … le devis attend son chiffre. Il manque » puis « Voir le détail » ; ce qui manque est caché. 2 passages, captures `-gen-p1.png`, `-gen-p2.png`.

Captures dans `C:/dev/taqinor-pile-revue/preuves-2812/`, préfixe `L93A-935-1141-`.

COCHABLE : NON — provisoire : aucune correction demandée sur les clauses, il manque le second passage du cadre du devis.
