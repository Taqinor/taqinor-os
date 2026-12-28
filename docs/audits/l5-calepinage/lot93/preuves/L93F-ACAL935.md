# ACAL935 : relecteur F (lot 94)

EN COURS. Front servi : `index-DmZDltba.js` (tête `11b58598fb`), 28/12/2026, à partir de 07:59 UTC. Chromium, 1440 × 900, ERP d'essai. Dossiers à moi : 1207 (pose 12, brouillon 1015 à 10 panneaux, quantité saisie à la main), 1225 (témoin, brouillon 1016).

## Le défaut 1 de la fiche A (resynchronisation confirmée, devis à 10 pour 23, « Devis à jour ») : CORRIGÉ

- Même écart en haut et dans la liste. En-tête : « pose : 12 panneaux · devis : 10 » ; jamais « Devis à jour ». « Prêt à envoyer ? » : « Devis à jour de la conception — Le devis ne suit plus la conception », 7 points à régler. Quatre lectures.
- Mise à jour refusée, deux passages par « Resynchroniser le devis », deux passages par « Quel matériel garder ? » puis « Garder ce choix et mettre à jour ». Message lu : « Ce devis chiffre 10 panneaux, le calepinage en pose 12. La quantité de « Panneau Canadien Solar 715W » a été saisie à la main et la mise à jour ne la remplace pas : corrigez le champ « Quantité » de cette ligne dans le devis, ou la pose. Rien n'a été écrit. » Le bouton de confirmation n'est pas proposé. Devis relu après chaque passage : ligne à 10, total 53 700,00 MAD, inchangés.
- Le même refus par l'API avec la confirmation : 409, code `quantite_a_corriger`. Aucun code interne à l'écran.

## Constats

- **L93F-3 (important)** — le bouton « Régler » placé sous ce refus ouvre `/calepinage/1207?onglet=verdict-electrique` (étape Électrique, « Le raccordement »), où rien ne corrige la quantité. Attendu : le devis, sur la ligne à corriger. Deux passages, captures `L93F-935-guide-p1-regler`, `L93F-935-guide-p2-regler`.
- **L93F-4 (important, constat 2 de la fiche A toujours là)** — la réponse à « Resynchroniser le devis » s'ouvre hors de l'écran, sans défilement : aperçu à y = 999 px et refus à y = 1 428 px en mode guidé, 22 166 px en mode expert, sur un écran de 900 px. À l'écran, rien ne semble se passer. Captures `L93F-935-guide-p2-apercu`, `L93F-935-manuel-p1-apercu`, `L93F-935-arbitrage-p1-20000`.
- **L93F-5 (mineur)** — au-dessus du refus, la carte dit encore « Le devis brouillon sera mis à jour » et « Le devis chiffre : Zone 1 (7) + Zone 2 (5) = 12 modules », alors que le devis en chiffre 10 et que rien ne sera écrit.
- **L93F-6 (mineur)** — variante non retenue : « Resynchroniser le devis », dans la liste, est actif mais ne change rien à l'écran (15 s, deux passages) ; la raison, « Choisissez d'abord une variante retenue. », n'est écrite qu'en petit dans l'en-tête. Captures `L93F-935-variante-avant`, `L93F-935-variante-apres-10000`.
