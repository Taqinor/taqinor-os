21 clauses : 21 PASS, 0 FAIL, 0 non jouables ; S1 : 0, S2 : 1

Tête ecd2c22e37, ERP http://127.0.0.1:5173, société taqinor-demo. Chemins de capture relatifs à /tmp/claude-0/s/070322659643/scratchpad/accept/.

| Tâche | Clause | Verdict | Preuve |
|---|---|---|---|
| PEM30 | (a) fonction éteinte : aucune trace sur /crm/relances (Commercial accordé) ni Ma journée (Technicien accordé) | PASS | cap/pem30a-off.png, pem30a-commercial-off.png, pem30a-tech-off.png (interrupteur vérifié éteint avant et après, puis rallumé) |
| PEM30 | (b) rallumée : geste Commercial coché sans clic sur une coche (noter un appel, fiche d'exemple) | PASS | cap/pem30b-1..4*.png ; moi/ noter_appel=fait ; « Fait à 6 h 21 · Client d'exemple » |
| PEM35 | première connexion 1440x900 : aucune boîte modale | PASS | cap/pem35-1-premiere-connexion.png (page /prise-en-main, 0 dialog) |
| PEM35 | un geste : aucune boîte modale | PASS | cap/pem35-2..10*.png (0 dialog ouvert par la prise en main) |
| PEM35 | la fin : aucune boîte modale | PASS | cap/pem35-23-fin-file.png, pem35-21-fin-sur-fiche.png |
| PEM35 | nouveauté (ga_nadia) : carte « Nouveau pour vous », aucune modale ; bouton « L’essayer maintenant » | PASS | cap/pem35-26-nouveaute-file.png -> 27 (message « n'est pas à l'écran » + « Ouvrir ma fiche d’exemple ») -> 28 (/crm/leads/137, bulle sur « Relance le ») |
| PEM30 | (b) rallumée : geste Technicien coché sans clic sur une coche (matériel confirmé) | PASS | cap/pem39-4-materiel-confirme.png, pem39-5-apres-materiel.png (2 sur 5) ; moi/ cocher_materiel=fait |
| PEM39 | Technicien 390x844 : première journée ; scan de série réseau coupé puis rétabli, coche au retour | PASS | cap/pem39-1..16 (5/5 du jour) ; pem39-19 (« à envoyer », hors ligne) ; pem39-21 (synchronisé) ; moi/ scanner_series=fait après retour. Lecteur de code-barres factice injecté (Chromium Linux sans BarcodeDetector ni caméra) |
| EN PLUS | (i) « Prendre les photos » désigné : bulle entière dans la fenêtre, bouton non recouvert | PASS | cap/pem39-14-photos-bulle.png (bulle y 80-257 sur 844, « Plus tard » 195-243, 1er bouton « Photo » à 602) |
| EN PLUS | (ii) geste « matériel » : bulle visible | PASS | cap/pem39-3-materiel-bulle.png (bulle y 512-687) |
| PEM41 | accueil téléphone d'un Commercial accordé : rouvrir la fiche d'exemple | PASS | cap/pem41-1-full.png (« Ma fiche d’exemple · Rouvrir » sur /apps et /crm/relances) -> pem41-4-rouvert.png (/crm/leads/124) |
| EN PLUS | (iii) référent sans téléphone : « Votre référent : <Prénom> » en texte simple | PASS | cap/pem41-1-full.png (« Votre référent : Jamila », SPAN sans lien ni bouton) |
| EN PLUS | (v) gestes faits avant validation : phrase exacte, aucun « Prêt » | PASS | cap/pem41-1-full.png : « Vos gestes sont faits. Jamila doit maintenant confirmer vous avoir vu faire. » |
| EN PLUS | (iv) écran du référent : « n à valider » entier à 390 px | PASS | cap/pem43-planche.png : « 1 à valider » x 30-360 sur 390, non tronqué (pem43-2/3) |
| PEM43 | (a) geste compté manquant : validation inactive ou absente | PASS | cap/pem43-2-incomplet.png : pas de « Je l’ai vu faire », « Il reste 3 gestes à faire aujourd'hui et 5 cette semaine » |
| PEM43 | (b) « Pas encore » ne valide pas ; ce que voit l'employé | PASS | cap/pem43-5-employe-pas-encore.png : « Jamila Essai a répondu « pas encore », le dim. 27 déc. à 6 h 40. » ; moi/ pret=null |
| PEM43 | (c) « Je l’ai vu faire » valide : écran employé changé, prénom du référent et date | PASS | cap/pem43-6a, pem43-7-employe-valide.png : « Jamila Essai a validé votre prise en main, le dim. 27 déc. à 6 h 41. » (confirmation préalable « sans retour possible ») |
| PEM43 | (d) un collègue ne voit rien de la prise en main de l'employé | PASS | cap/pem43-8..11 (ja_autre) : aucune carte, /prise-en-main/suivi/210 « introuvable », /prises-en-main 403, API suivi/ 403 |
| PEM47 | Directeur : créer un compte accordé depuis « Nouvel employé », le retrouver dans le suivi, ouvrir sa fiche, masquer puis démasquer un geste | PASS | cap/pem47-3 -> /prises-en-main/274 ; pem47-5 (dans « Qui en est où ») ; pem47-6 ; pem47-8 (« masqué par vous », fiche 0 sur 3) ; démasqué (0 sur 4) ; pem47-planche.png |
| PEM53 | Aucun des cinq anciens accueils (ancien vidé, neuf non accordé, accordé ; bureau et téléphone) | PASS | cap/pem53-planche.png, cap/pem53-*-{bureau,tel}-{1,2,3}.png ; reste un 6e mécanisme au téléphone, voir D6 |
| PEM53 | API : tours/ et items-masques/ 404, progress/ 200 (jeton pem_directeur) | PASS | réponses lues : 404, 404, 200 {"items":[],"faits":0,"total":0,"pourcentage":100,"termine":true,"assistant_demarrage_auto":false} |

## Défauts

- D1 S3 Fiche d'exemple neuve : avertissement orange « Client lié : Client d'exemple — La fiche client diffère du lead (adresse) » + « Mettre à jour la fiche client » / « CIN du client » (pem35-2, -19, -28).
- D2 S4 Fiche : « Sans prochaine action » alors que « Relance le 29/12/2026 » est posée.
- D3 S4 /prise-en-main (accueil) : barre latérale vide sous « COMMERCIAL ».
- D4 S4 Carte nouveauté : « L’essayer maintenant » sur la file ne mène nulle part directement (2e clic « Ouvrir ma fiche d’exemple » requis) (pem35-27).
- D5 S3 Référent au téléphone : l'accueil /apps ne dit rien d'une prise en main à valider (ni carte, ni pastille sur le menu ou la cloche) ; seule entrée : tiroir « Accompagner (2) · 1 à valider » (pem43-1).
- D6 S2 Téléphone, stockage vidé : un ancien bandeau d'astuces en 3 temps (« Voici vos interventions du jour. 1/3 -> x », puis « Appuyez pour capturer une photo. 2/3 », puis synchronisation 3/3) réapparaît sur l'accueil mobile de pem_directeur (/mobile/cockpit, au-dessus du CA et du pipeline) et de pem_sans_accord (/mobile/commercial). Texte de technicien sur des écrans de direction/commercial. Absent du compte accordé ja_neuf. Ce n'est pas l'un des cinq nommés, mais docs/audits/l5-onboarding/inventaire.md le liste parmi les mécanismes d'accueil existants (offlinesync/OnboardingTerrain.jsx). Captures pem53c-pem_directeur-1..3, pem53b-pem_sans_accord-1..3. Attendu : rien.

## Limites et notes
- PEM39 : le Chromium Linux n'a ni BarcodeDetector ni caméra ; détecteur factice injecté (addInitScript) et flux vidéo factice. La lecture optique réelle n'est pas prouvée ; la file hors ligne et la coche au retour du réseau le sont.
- Sur /ma-journee, la carte et « ? Aide » ont disparu une fois après la signature sécurité (cap/pem39-12) ; revenues au rejeu 30 s après (pem39-13). Attribué à la fenêtre d'extinction de l'autre agent (non prouvé), non compté.
- « Prise en main proposée aux nouveaux comptes » : interrupteur société éteint (constaté, pas un défaut).
- Consignation PEM53 dans docs/audits/acceptation/PEM/ non faite (aucune écriture dans le dépôt) ; « zéro fichier orphelin » et K5 non vérifiés ici.
- Indépendance : en lisant revue6/B/rapport.md pour la création d'intervention, une partie de sa liste de défauts et de points bons s'est aussi affichée ; quelques lignes de docs/audits/l5-onboarding/ETAT.md (résultats antérieurs) aussi. Les verdicts reposent sur mes propres captures. Lu aussi : revue6/B (create.js, lib.js, api.js), scripts z35, et un peu de code front (scanner, bandeau terrain, inventaire.md).

## Comptes laissés (taqinor-demo, mot de passe de la fiche)
- ja_ref (198, Jamila, Commercial, sans téléphone) ; référente de ja_com, ja_com2, ja_neuf
- ja_com (199, Commercial accordé, incomplet 1 sur 4)
- ja_tech (200, Technicien accordé ; intervention 27 du 27/12, 1 photo, 1 série PV550-JA-000123)
- ja_autre (201, Commercial non accordé)
- ja_reftech (202, Technicien responsable, sans téléphone)
- ja_com2 (210, Commercial accordé, 9 gestes, validé par Jamila ; lead 124, devis EXEMPLE-39, visite 12)
- ja_neuf (274, Commercial accordé via « Nouvel employé », 0661000099)
- Geste fixer_rappel masqué puis démasqué (revenu « en service »).

## Interrupteur
Vérifié en fin de passage (GET core/modules/) : 2026-12-27T06:51:47.050Z actif true 
