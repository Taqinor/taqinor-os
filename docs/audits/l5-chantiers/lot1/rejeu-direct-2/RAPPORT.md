# Rejeu direct 2 — lot Chantiers L5 — ae6ccde775 — 2026-12-19 — base erp_revue

## Verdict
Le gel des étapes (P7), la réception avec réserves (P6), le parcours technicien (P4) et la fiche directeur (P1) tiennent.
Deux échecs : le technicien voit les montants dans l'onglet Contrats (P2), et la page client dit « pose en cours, étape 4/7 » sans date quand la fiche dit Signé 1/7 (P5).
C1 (date de pose unique) n'est fait qu'à moitié : la date 26/12 survit dans Tout le détail, les Jalons et le Kanban.

## Étapes
| Étape | Verdict | Motif court |
|---|---|---|
| P1 Directeur 1440 | PASS | ?id gardé, note relue, Enregistré, aperçu sans prix |
| P2 Droits | FAIL | N1 montants technicien (Contrats) ; N2 erreur anglaise + boutons refusés ; resp OK |
| P3 Aujourd'hui/Matériel/Planning | PASS | pas de dialogue au planning (carte = lien) ; N9 état provisoire |
| P4 Technicien 390 tactile | PASS | checklist gardée, 1 seul envoi, succès dit ; N4 sur le chemin refusé |
| P5 Page publique 390 | FAIL | pas de prix, faux jeton neutre ; mais N3 + aucune date + « Bonjour, Tazi » |
| P6 Réception 1180 | PASS | réserve 201 → relue → levée avec confirmation 200 → relue ; aucun acte |
| P7 Gel | PASS | écran « Mouvement impossible », 0 requête ; serveur 409 ; base inchangée |

## Contre-vérification (18) : ok 13 · partiel 2 · non-fait 2 · régression 1
- ok : C2 C3 C4 C5 C6 C7 C8 C9 C10 C11 ; AV checklist technicien ; AV 4e case sécurité ; AV « 0 chantier ».
- partiel : C1 (26/12 dans Tout le détail, Jalons, Kanban ; page publique sans date) ; réception sur Signé (refus dit, doré éteint, mais « Faire signer quand même » → « Continuer », N7).
- non-fait : C12 « Bonjour, Tazi » ; AV « Annuler le chantier » visible au technicien.
- régression : onglet Contrats technicien — ne tourne plus sans fin, mais affiche Prix/Réglé/Reste et « Émettre cet acte ».

## Nouveaux constats (détail : constats.txt)
- ÉLEVÉ N1 technicien voit 110 400 DH / Réglé / Reste + « Émettre cet acte » (P2_t04_onglet_6.png).
- MOYEN N2 technicien : « No Installation matches the given query. » (Matériel & BC, Mettre à jour) ; boutons d'écriture qui ne peuvent qu'échouer.
- MOYEN N3 client lit « pose en cours, 4/7, matériel commandé » quand la fiche dit Signé 1/7 ; l'aperçu et la page publique ne disent pas la même chose.
- MOYEN N7 « Faire signer quand même » sur un chantier non installé ouvre la préparation du PV.
- FAIBLE N4 double envoi sur fin de journée refusée ; N5 « Sur site depuis 05:53 » après retour au dépôt ; N6 trois verdicts « prêt à poser » + identifiant au lieu du poseur + « 1 jours » ; N8 Kanban : référence coupée sur 6 lignes et 26/12 ; N9 fiche ouverte depuis le planning : 26 déc., fil « vide », action « À renseigner » avant chargement complet.

## Bon, à ne pas casser
Refus de saut d'étape écran + serveur (409 « un pas à la fois ») ; réserves avec confirmation et persistance ; checklist et cases sécurité gardées même tapées vite ; « Terminer la journée » à envoi unique avec succès dit ; refus de fin d'intervention qui donne la raison serveur ; faux jeton neutre ; aucun prix côté client ; resp sans coût ni marge (écran et API) ; ?id gardé ; « Enregistré. ».

## Pas essayé / à vérifier
- « Continuer » après « Faire signer quand même » (consigne : ne pas émettre ni signer) : réponse du serveur inconnue.
- « Bienvenue chez Taqinor » présent dans le DOM sous la fiche à la première visite technicien, mais pas visible sur la capture.
- Durée de l'état provisoire N9 non mesurée.
- demo_com non rejoué (constat connu).

## Données écrites dans erp_revue
Préparation (prepare.py) : devis 2 → accepte ; chantier 2 CHT-202612-0002 créé et forcé Installé (Rabat, demo_tech, pose 19/12) ; intervention 2 forcée sur_site + préparation chargée + 6 pièces jointes factices.
Pendant les parcours : note fil « Note rejeu2 06:37:14 » (ch. 1) ; notes ch. 1 = « Notes rejeu2 06:37:38 » ; checklist materiel_recu (ch. 1, demo_tech) ; intervention 2 retour + terminee ; 4 cases sécurité intervention 2 ; réserve 2 « Réserve rejeu2 — joint de goulotte à reprendre » sur ch. 2, levée ; ch. 1 Signé → Matériel commandé (glisser mal visé) puis remis à Signé (PATCH 200) ; refus 409 sans effet (interventions/1 ×2, chantiers/1 ×2) ; pings GPS et tracker. Pile laissée en marche.
