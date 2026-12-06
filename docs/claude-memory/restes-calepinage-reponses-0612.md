---
name: restes-calepinage-reponses-0612
description: 06/12/2026 — points laissés de côté par la campagne L5 calepinage, réglés hors de la session L5 ; quatre réponses de Reda (fiche 715 W, date du retrait des coupures, ordre des chaînes, marqueur de la migration 0164) et le faux « ECHEC » du déploiement
metadata:
  type: project
---

Réglé le 06/12/2026 par une session à part, pour ne pas déranger la session L5 calepinage (PR Taqinor/taqinor-os#1631).
Les réponses ci-dessous viennent de Reda, par l'outil de question, le 06/12/2026. Elles ne sont PAS dans
`docs/audits/decisions.yml` (réservé à la session L5 ce jour-là) : à elle de les y reporter si elle en a besoin.

**1. Fiche du panneau Canadian Solar 715 W — corrigée en production (réponse : « Corriger les 2 courants »).**
- En production le panneau est le produit **128** (« Panneau Canadian Solar 715W », sans référence catalogue) ; « 1165 »
  est son numéro sur la pile de revue seulement.
- Écrit le 06/12/2026, par l'application, sur sa fiche technique : courant de court-circuit **22,30 → 18,64 A**, courant
  au point de puissance **18,00 → 17,63 A**. Tensions (48,5 V / 40,6 V) et puissance déjà justes, non touchées.
- Source : fiche Canadian Solar TOPBiHiKu7 CS7N-TB-AG, version 1.91 (août 2025), colonne CS7N-715TB-AG, face avant.
  L'ancien 22,30 A était proche de la ligne « gain bifacial 20 % » (22,37 A), pas de la face avant.
- Effet : le 715 W redevient compatible avec les onduleurs limités à 22 A par entrée. 76 devis non signés l'utilisaient
  ce jour-là (56 brouillons, 13 envoyés, 7 expirés) : ils lisent la valeur corrigée à leur prochain calcul ou rendu.
- `seed_catalogue` ne connaît pas ce panneau (ses fiches de module : `PAN-CS-710` et `PAN-JK-710`) : il ne repose rien.
- Laissé tel quel, non demandé : rendement vide (fabricant : 23,0 %), poids vide (37,8 kg), case « bifacial » à non.

**2. Date du retrait des coupures (`apps/ventes/domain/regles_calcul.py::RETRAIT_COUPURES_LE`, 06/12/2026 00 h 00
Casablanca) — réponse : « Ne rien changer ».**
- Vérifié en production : le lot 20 (qui porte ce retrait) a été mis en ligne le 05/12 à 23:24 UTC, soit le 06/12 à
  00 h 24 à Casablanca ; 23 signatures électroniques en tout, la dernière du 24/11, aucune depuis le 06/12. Aucun devis
  n'est mal classé.
- Le lot 21 a sa propre constante sur sa branche : sa date se fixe à sa fusion, par la session calepinage. Même
  contrôle à refaire alors (une signature électronique entre la date écrite et le vrai déploiement ?).

**3. Ordre des chaînes dans la check-list d'un chantier — réponse : « Par numéro ».**
Chaîne 1, puis 2, puis 3… comme les étiquettes du schéma électrique. Le choix pris seul par l'ancienne session est
confirmé ; rien à changer.

**4. Marqueur de la migration ventes 0164 (`etude_params['regles_pdf_historique_lot10']`) — réponse : « Retirer sauf
les signés ».**
- Ce qu'il fait encore (lu sur `main` le 06/12) : `quote_engine/ci/onepage.py::pdf_historique_lot10`, lu par le PDF une
  page (`legacy_onepage`) et le PDF agricole (`agricole/pages.py`), garde l'ancien texte (adresse avec la ville répétée,
  téléphone brut, point d'eau en deux listes) pour les devis marqués. En production : 200 devis (77 envoyés,
  113 expirés, 8 acceptés, 2 refusés), dont 21 signés électroniquement.
- Décision : les devis marqués NON signés électroniquement prennent le texte corrigé ; les signés électroniquement
  gardent ce que le client a signé (même règle que D-ACAL-181 / D-ACAL-194). **Pas construit** : à faire par la session
  calepinage (changement de rendu de devis envoyés, donc PDF stockés à re-rendre).

**5. Faux « ECHEC » de `scripts/deploy-prod.ps1` — corrigé (PR #1631).**
- Cause : la séquence tourne plusieurs minutes dans systemd sans rien imprimer ; la connexion SSH muette est coupée,
  `ssh` sort en 255 et le poste annonçait « ECHEC SANS retour arrière » alors que le déploiement continuait.
- Correctif : signe de vie SSH toutes les 30 s ; sur un 255 le poste se reconnecte et SUIT la séquence (attend la fin
  du service, imprime les lignes du journal, rend le vrai résultat) ; serveur injoignable jusqu'au bout = « Résultat
  INCONNU », jamais « ECHEC ».

**How to apply :** un « ECHEC » du poste après une coupure de connexion ne dit rien du déploiement : lire
`/opt/autodeploy/deploy.log` (une ligne `DEPLOY <sha> — OK` par passage réussi). Une fiche de produit se compare à la
face avant de la fiche du fabricant, jamais à ses lignes « gain bifacial ».
