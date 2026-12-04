# Lot 11 - R7 (rejeu, pile en service)

Les identifiants des clauses (leads 119, 120, 91, 156, 312, devis 89, 136) ne portent pas les mêmes données sur la pile : lead 156 est résidentiel, devis 89 et 136 sans estampille. Parcours rejoués sur d'autres identifiants, cités ci-dessous. Leads d'essai créés : 1300, 1302 (devis 665, 666, brouillons, rien envoyé).

| ID | verdict | ce qui a été vu (≤ 25 mots) | parcours / preuve |
|---|---|---|---|
| ACAL1233 | PROUVEE | GET jalons-devis du lead 1243 : « devis_signed » du devis 619 horodaté 07:22:43 (heure réelle) ; lead 1189 sans activité : date seule 2026-11-24, sans heure inventée | API crm/leads/{1243,1189}/jalons-devis/ (tmp/lot11/R7/e3.mjs) ; vérif écran : voir ligne UI ci-dessous si présente |
| ACAL1235 | PROUVEE | Même appel : jalon signé du devis 619 porte user_nom d'un utilisateur (non « ? ») ; sans acteur (lead 1189) user_nom null | API jalons-devis, e3.mjs ; affichage écran non vérifié |
| ACAL1234 | PROUVEE | Devis 666 (auto, lead 1302) : l'estampille contient regime_equipes, heure_debut, heure_fin, jours_ouverture, tva_recuperable, contrat_electricite… ; après PATCH du lead, lead_valeurs_modifiees = [regime_equipes, heure_debut, heure_fin] | e10.mjs ; relu 2 fois : même liste |
| ACAL1277 | PROUVEE | iPhone 390x664 : bandeau « Installer Taqinor OS » visible, croix mesurée 44x44 px, tapée => bandeau fermé, clé taqinor-pwa-install-dismissed=1 | s2.mjs, ACAL1277_avant.png, s2.json |
