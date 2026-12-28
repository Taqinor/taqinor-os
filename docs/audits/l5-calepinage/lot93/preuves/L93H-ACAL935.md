# L93H — ACAL935 (relecteur F, relance du 28/12)

ERP d'essai, tête annoncée `2936514677`, paquet servi `index-DBU4Qin3.js` (lu à 13 h 13 UTC le 28/12). Chromium 1440 × 900. Dossiers à moi : 1207 (pose 12, devis 1015 à 10 panneaux saisis à la main) et 1225 (devis 1016).

| Constat rejoué | Verdict | Mesure |
|---|---|---|
| L93F-3 : le bouton sous le refus mène à la ligne à corriger | CORRIGÉ | Bouton « Corriger la quantité dans le devis » → `/ventes/devis/nouveau?edit=1015&ligne=Panneau…`, curseur dans la case QTÉ de cette ligne (« 10 », y = 456). Deux passages en guidé, un en expert. |
| L93F-4 : la réponse à « Resynchroniser le devis » est à l'écran | CORRIGÉ | Guidé, deux passages : aperçu à y = 284, refus à y = 693, bouton à y = 773 (avant : 999 et 1 428). Expert, un passage : aperçu à y = 144, refus à y = 797 (avant : 22 166) ; son bouton est à y = 937, juste sous le bord, il faut un petit défilement. |
| L93F-7 : devis ENVOYÉ, quantité saisie à la main | TOUJOURS LÀ | Voir ci-dessous. |
| L93F-8 : remettre un module dans sa propre chaîne | CORRIGÉ | 1225, deux passages : « Verdict du serveur : À compléter : 4 points (électrique) », « Chaîne 1 : 7 modules ». Ni « Bloquant », ni chaîne d'un module. |

## L93F-7 (moyen), rejoué

Devis 1015 (DEV-202612-0233, à moi), passé « envoyé » par « Copier le lien de la proposition » (aucun message parti). Gestes : 1207, Documents, « Resynchroniser le devis », « Créer la version 2 ».
Vu : l'aperçu dit « Aucune ligne du devis ne change. Total TTC : 53 700,00 MAD → 53 700,00 MAD », « L'écart de 2 panneau(x) … n'a pas été appliqué », et « Créer la version 2 » reste actif. Le clic crée la version 2 (1032, DEV-202612-0245, brouillon) : 10 panneaux, 53 700,00 MAD, comme avant ; la version remise au client devient inactive. L'en-tête dit toujours « pose : 12 panneaux · devis : 10 ».
Attendu : le même refus que sur un brouillon, avec « Corriger la quantité dans le devis », et aucune version créée.
Joué une fois sur cette tête (déjà vu une fois sur 1227) : le devis suivant est la version 2, un brouillon. Captures `L93F-H-935-1207-envoye-p1.png`, `L93F-H-935-1207-envoye-v2-p1.png`.

Autres captures : `L93F-H-935-1207-resync-guide-p1.png` et `-p2`, `L93F-H-935-1207-regler-guide-p1.png` et `-p2`, `L93F-H-935-1207-resync-expert-p1.png`, `L93F-H-935-un-module-p1.png` et `-p2.png`.
À vérifier : l'éditeur ouvert par « Corriger la quantité » affiche « Modifications non enregistrées » sans qu'on ait rien changé.

Les clauses de la ligne du plan (« Prêt », « À compléter : N points », « Bloquant : N ») gardent leur mesure de `L93F-ACAL935.md` ; seul « À compléter : 4 points (électrique) » du résumé a été relu ici, deux fois. Le cadre après « Générer le devis » : NON REJOUÉ.

COCHABLE : NON — À CORRIGER : resynchronisation d'un devis envoyé dont la quantité est saisie à la main (Documents, « Créer la version 2 ») ; attendu : refus comme sur un brouillon, aucune version ; vu : version 2 créée à l'identique, 10 panneaux pour 12 posés (L93F-7, hors du « fini quand » ; la ligne du plan elle-même était tenue au passage précédent)
