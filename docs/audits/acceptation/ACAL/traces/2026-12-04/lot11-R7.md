# Lot 11 - R7 (rejeu, pile en service)

Les identifiants des clauses (leads 119, 120, 91, 156, 312, devis 89, 136) ne portent pas les mêmes données sur la pile : lead 156 est résidentiel, devis 89 et 136 sans estampille. Parcours rejoués sur d'autres identifiants, cités ci-dessous. Leads d'essai créés : 1300, 1302 (devis 665, 666, brouillons, rien envoyé).

| ID | verdict | ce qui a été vu (≤ 25 mots) | parcours / preuve |
|---|---|---|---|
| ACAL1233 | PROUVEE | GET jalons-devis du lead 1243 : « devis_signed » du devis 619 horodaté 07:22:43 (heure réelle) ; lead 1189 sans activité : date seule 2026-11-24, sans heure inventée | API crm/leads/{1243,1189}/jalons-devis/ (tmp/lot11/R7/e3.mjs) ; vérif écran : voir ligne UI ci-dessous si présente |
| ACAL1235 | PROUVEE | Même appel : jalon signé du devis 619 porte user_nom d'un utilisateur (non « ? ») ; sans acteur (lead 1189) user_nom null | API jalons-devis, e3.mjs ; affichage écran non vérifié |
| ACAL1234 | PROUVEE | Devis 666 (auto, lead 1302) : l'estampille contient regime_equipes, heure_debut, heure_fin, jours_ouverture, tva_recuperable, contrat_electricite… ; après PATCH du lead, lead_valeurs_modifiees = [regime_equipes, heure_debut, heure_fin] | e10.mjs ; relu 2 fois : même liste |
| ACAL1277 | PROUVEE | iPhone 390x664 : bandeau « Installer Taqinor OS » visible, croix mesurée 44x44 px, tapée => bandeau fermé, clé taqinor-pwa-install-dismissed=1 | s2.mjs, ACAL1277_avant.png, s2.json |
| ACAL1325 | PROUVEE | POST devis/auto tenu 50 s sur lead 1310 rechargé à froid : aucun toast « La connexion a expiré » pendant 80 s, devis créé affiché (DEV-202612-0012) | s7.mjs, s7.json, ACAL1325b_pendant.png ; 1er essai (s6) pollué par un toast déjà présent AVANT le clic, venant du chargement lent de la pile |
| ACAL1244 | NON-JOUEE | Vu : PATCH 22->6 = 200 et relu 22->6 ; 8->8 = 409 « une plage de 0 h n'existe pas ; pour 24 h sur 24, choisissez 0 → 24 » ; 0->24 = 200. Manque : étude de 8 h (devis C&I auto impossible, prix C&I non réglés) et questionnaire public | e6.mjs sur lead d'essai 1300 |
| ACAL1243 | DEFAUT | Lead 1316, devis 672 envoyé, lien visible ; rafraîchissement GET retenu 28 s, presse-papiers refusé : toast « La connexion a expirée… » persiste. Requête fautive non isolée (GET fiche/historique aussi retenus). | tmp/lot11/R7/s11.mjs, ACAL1243c_apres.png |
| ACAL1245 | NON-JOUEE | Aucun compte Responsable sans droits crm_* sur la pile ; anon_resp voit le lead 119 avec propriétaire, pas de « Non assigné » : cas non reproduit. | s12.mjs, s12.json |
| ACAL1269 | NON-JOUEE | Leads agricoles 1260/1297 : pastille « Prêt à deviser » seulement sur 1260, pas de pastilles toit/facture ; clause non vérifiable clause par clause. | s12.mjs, s12.json, ACAL1269_lead1260.png |
