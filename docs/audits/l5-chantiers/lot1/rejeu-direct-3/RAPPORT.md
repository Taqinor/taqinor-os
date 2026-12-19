# Rejeu direct 3 — acceptation lot Chantiers L5 — 4d4969a9ba — 2026-12-19
**Verdict : NE PAS FUSIONNER.** Un défaut bloquant reste, en deux constats : R1 et R2 (N1). Le technicien lit toujours le prix de vente, à l'écran et par l'API.
Les autres parcours tiennent : P1, P4, P5, P6 et P7 passent. P3 échoue sur des défauts non bloquants (N6, N9).
## Pile
Pile locale sur `4d4969a9ba` (branche integ-l5ch), base `erp_revue`. `migrate` : rien à appliquer.
Le build Vite est OK. `vite preview` tourne sur :5173 avec E2E_PROXY=1, Django sur :8000. Les deux sont relancés et laissés en marche.
Par curl, `GET installations/chantiers/1/` rend bien `peut_modifier` (admin true, tech false).
Le Playwright utilisé est le module global (chromium, deviceScaleFactor 1) ; aucune route simulée.
## Étapes
| Étape | Verdict | Résumé |
|---|---|---|
| P1 | PASS | Note 201 relue ; aperçu client sans prix ; PATCH 200 « Enregistré. » relu ; 0 erreur |
| P2 | FAIL | Le responsable ne voit ni coût ni marge (OK) ; le Matériel du technicien est OK ; le technicien reçoit les prix (R1, R2) |
| P3 | FAIL | 0 erreur, dates d'accord. Équipe et « prêt à poser » diffèrent entre les trois écrans (R4, R6). Fausse date transitoire (R3) |
| P4 | PASS | Case cochée gardée ; « Terminée » dite et relue par l'API ; refus dit avec un seul PATCH (409) ; feuille de manque sans prix |
| P5 | PASS | Page publique identique à l'aperçu (samedi 19 décembre, étape 1 sur 7) ; aucun prix ; faux jeton → page neutre |
| P6 | PASS | Refus avant Installé sans contournement ; réserve ajoutée (201), puis levée avec confirmation (200), relue |
| P7 | PASS | Glisser de Signé à Planifié refusé en clair, aucune requête ; PATCH direct en 409 ; statut relu `signe` |
## Contre-vérification du rejeu 2 (13 points)
- ok (8) : N2, N3, N4, N5, N7, N8, C12, réception avant Installé.
- partiel (3) : N1, C1, « Annuler le chantier » au technicien.
- non-fait (2) : N6, N9. Régression : 0.
## N1 poussé à fond (technicien demo_tech)
- **Corrigé** : la liste des contrats ne contient plus de prix (`prix_ttc`, `regle_ttc` et `reste_ttc` à null). Aucun montant non plus dans le texte de ces écrans : fiche, aperçu client, 7 onglets, Ma journée, Sur le toit, Fin de journée, Matériel, Planning, Aujourd'hui, Réception, feuille de manque.
- **Non corrigé, API** : `GET documents/actes/1..10/` rend 200 avec `prix` (`total_ttc` 110400.00, échéances). `/pdf/` rend 200, avec le texte « Le prix est ferme et définitif : 110 400,00 DH ».
- **Non corrigé, écran** : dans Contrats, « Aperçu (PDF) » affiche « PRIX CONVENU 110 400,00 DH » (N1b_c1_apercu_pdf.png) ; « Télécharger » enregistre ce PDF.
- **Chantier 2, dont il est responsable** : le technicien voit « Émettre cet acte » et, par acte, Modifier et Émettre (`peut_emettre:true`). Le formulaire Modifier montre les montants des échéances.
## Défauts (détail dans constats.txt)
- R1 (S1, **bloque**) : prix de vente servi au technicien (JSON, PDF, Aperçu).
- R2 (S2, **bloque**) : Émettre, Modifier et montants ouverts au technicien responsable.
- R3 (S3) : N9, fiche ouverte depuis le planning qui affiche un instant une fausse date et des « À renseigner ».
- R4 (S3) : N6, trois verdicts « prêt à poser » différents ; « demo_admin » affiché comme nom d'équipe.
- R5 (S3) : C1, le champ « Pose prévue le » vaut 26/12 sous une aide qui dit 19/12.
- R6 (S3) : le planning range les poses sous « Sans équipe » alors qu'elles ont un technicien.
- R7 (S4) : en console du technicien, `argent/` en 403 et `approvisionnement/` en 404 ; il lit le chantier 1 (200) mais son PATCH dessus rend 404.
## Ce qui est bon et ne doit pas casser
- Le gel des étapes : écran, sélecteur limité aux étapes voisines, 409 du serveur.
- La réception : refus net avant Installé ; réserves ajoutées et levées avec confirmation.
- Le parcours mobile du technicien, refus dit compris ; l'anti-double envoi.
- La page client : alignée sur l'aperçu, sans prix ni identifiant ; le jeton faux donne une page neutre.
- « L'argent » sans coût pour le responsable (écran et API) ; le Matériel du technicien réduit au chargement.
- Le Kanban corrigé (19/12, référence sur une ligne) ; Aujourd'hui exact sur la présence sur site.
## À vérifier (non vu à l'écran)
- V1 : l'API `argent/` rend un acompte `montant_ttc` de 96.00, pour un acompte de 33 120 DH au contrat. L'écran n'affiche pas ce montant.
- V2 : sur un saut refusé, la zone `role=status` annonce « déposée dans la colonne Planifié ».
- V3 : le serveur accepte-t-il « Annuler le chantier » du technicien sur le chantier 2 ? Non essayé, car destructif.
## Données créées dans erp_revue
- Devis 1 (DEV-DEMO-0001) passé à `accepte`.
- **Chantier 3** CHT-202612-0003 (en_cours, Marrakech, demo_tech).
- **Intervention 3** : pose sur site, préparée, photos factices. Elle est maintenant terminée (P4).
- Sur le chantier 1 : une note de fil « Note rejeu3 08:03:19 » et les notes « Notes rejeu3 08:03:43 ».
- Sur l'intervention 3 : la case sécurité « EPI portés » cochée.
- Sur le chantier 2 : la réserve « Réserve rejeu3 08:13:52 — joint de goulotte », ajoutée puis levée.
- Les PATCH du technicien sur les chantiers 1 et 2 ont renvoyé les notes inchangées.
- Rien n'a été émis ni signé.
## Non essayé
- Oracle 4 (dialogue natif) : il n'est instrumenté qu'en P6 et P7 ; ailleurs il est marqué NA.
- Oracles 6 (PDF `/proposal`), 9 (aucune seconde société mise en place pour le mesurer) et 10 : non couverts (NA).
- Les 404 sur `records/attachments/*/download/` viennent des pièces factices du rejeu 2 ; ce n'est pas un défaut du produit.
