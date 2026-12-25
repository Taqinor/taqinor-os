# Lot 5, lane écrans : rapport (25/12/2026)

Branche `lane/l5ch5-ecrans`, partie de `origin/main` c53c5a64fc. Aucune PR, aucune fusion, aucun déploiement, aucune case cochée, ni docker ni base de test.

Les sous-agents ont tourné en sonnet et non en opus : le garde du dépôt refuse `lane-legere` en opus sans justification. Chaque diff a été relu par la session principale.

## Par tâche

| Tâche | Commits | Fait | Reste |
|---|---|---|---|
| D1 « Consommé » | 3cc9b55be | Une quantité tapée est enregistrée par Entrée, sortie du champ, Échap, retour du navigateur, passage à une autre application ; au rechargement elle part et le navigateur demande confirmation | L'enregistrement au rechargement n'est pas garanti par le navigateur, d'où la confirmation |
| D2 archive | 3cc9b55be | Aperçu dans la fenêtre PDF partagée : 854×630 px à 1440×900, 334×506 à 390×844 (24 px avant) ; Échap ferme ; le refus du serveur se lit | À rejouer sur un vrai PDF |
| ACHT1401 Fiche | d2ba2410ad | Écart 3 | 1, 2, 4, 5, 6 gardés |
| ACHT1402 Aujourd'hui | 22a2e280f6 | Écarts 1 et 4 | 2, 3, 5 gardés |
| ACHT1404 Planning | 66f42d188f | Écarts 3 et 5 ; 2 en partie | 1, 4, 6, 7 gardés ; hauteur de la carte du conflit non mesurée |
| ACHT1405 Réception | 9573cdaabe | Écart 1 : « 6 essais sur 6 » | 2 à 9 gardés ; deux lignes sans donnée (migration) |
| ACHT1406 Page client | aucun | 3 déjà corrigé par 64cd43ba8b, remesuré (44 et 45 px) | 5 demande le serveur, voir plus bas |
| ACHT1408 Fin de journée | 7d912a6bb7 | Écarts 2 et 3 | 1, 4 et l'heure de retour gardés |
| CI de la PR #1743 | 3571c510e2 | Trois rouges corrigés, voir « Tests » | Rien |
| c21 / ACHT1908 | aab66df814 | Voir ci-dessous | Rejouer c21 en lisant le bon endroit |
| ACHT1933 | 7c0820dd2f | Réaffectation offerte seulement avec le droit `technicien_assign` et `peut_redater` servi ; le refus se lit | Preuve en direct |
| APOD71 | eab5b86cf2 | Le Directeur change le client d'un bon de commande confirmé depuis le formulaire | Preuve en direct |
| APOD70 | 708cfa06fe | Une seule question « Passer outre » par enregistrement d'un devis | Preuve en direct. Tests dans `DevisGenerator.agnrEnregistrementPartiel.test.jsx` et non `hooks.test.mjs`, qui ne sait pas exécuter le hook ; `patchEtudeParams` est testé, pas les deux appels du registre |
| APOD3 | 08cb5769f9 | Le rejeu « Passer outre » garde son droit au rafraîchissement de session | Preuve en direct |

Les raisons des écarts gardés sont sur les lignes des six tâches, dans `docs/plans/PLAN_AUDIT_CHANTIERS.md`.

## c21 : où se lit « Matériel commandé »

La fiche dit l'étape en toutes lettres : le titre de la frise (`.ch-frise__titre`, 24 px, « étape N sur 7 ») affiche « Matériel commandé » quand le statut est servi. Vérifié sur l'exemple de contrat, pas sur la pile. La trace c21 n'avait lu que le bandeau : c'est le script.

Un manque réel existait à côté : la raison pour laquelle le chantier reste à « Signé » était servie et affichée nulle part. Elle se lit maintenant après « Commander les manques » (Approvisionnement) et « Préparer la commande » (Matériel). Le texte de la ligne ACHT1908 qui dit « qu'aucun écran n'affiche encore » est donc périmé.

## Tests

- Suite vitest complète, avant les corrections de CI : 17 014 verts, 1 rouge (`ToitureDesign.acalResyncRefus`, le même que la CI). Elle n'a pas été rejouée en entier après.
- Après les corrections : ce test, `src/lib` et `src/features/offlinesync`, 207 sur 207 ; `axiosRefreshRace.test.mjs` 28 sur 28 ; eslint sans erreur sur les fichiers touchés.
- Rouge avant, vert après : D1 (3 tests), D2 (2), et les nouveaux tests des tâches ACHT1401, 1402, 1404, 1405, 1408, 1933, APOD70, 71 et 3. Les deux tests de la raison « reste à Signé » n'ont été joués que verts.
- Gardes vertes : `check_liste_page1` (et ses 29 tests), `check_frontend_query_params`, forme du code, erreurs d'écran, propriété, doublons, tests par regex, contrat d'API, CODEMAP. `check_stages` dépasse 90 s ici, sans verdict ; en CI il n'était pas parmi les rouges de `ea38ba669e`.

### Les trois rouges de CI de la PR #1743 (3571c510e2)

1. `ToitureDesign.acalResyncRefus` : c'était le produit. `avecPasseOutre` ajoutait `_retry: false` à toutes les configurations ; il ne remet le drapeau à faux que s'il était armé. `_passeOutre` n'a jamais disparu.
2. `check_liste_page1` : l'entrée du registre n'était pas morte. La lecture signalée est celle des conflits d'affectation, que le serveur sert sans pagination ; une petite fonction ajoutée au-dessus lui avait changé de nom. La fonction est descendue, l'entrée est gardée et sert de nouveau.
3. `check_frontend_query_params` : les trois appels portent `// parametres-requete:` (aucun paramètre, un en-tête seul).

## Point 5 : pourquoi quatre tâches et pas dix

Les autres tâches APOD et ACHT19xx ouvertes sont déjà construites (preuve en direct attendue), tiennent au serveur seul, demandent une migration (ACHT1984) ou attendent une autre tâche (APOD2 après APOD1).

## Non vérifié

- Rendu en Chromium du Planning, de la Réception et de la Fin de journée après ces corrections.
- Pile réelle et données du semis, pour toutes les tâches.

## Notes, rien de fait

- Consommé : la justification d'un écart se perd encore si l'on ferme avec Échap sans quitter le champ. Rouvrir le panneau aussitôt peut montrer l'ancienne quantité jusqu'à la fin de l'enregistrement.
- Page client d'une société : `_salutation` (`apps/installations/suivi_client.py`) ne rend que le nom du contact. Rendre le nom de la société quand il n'y a pas de contact, avec son test.
- Planning, « Attend le matériel » : le serveur devrait distinguer « pas encore commandé » de « en route ».
- `updateBonCommande` (`ventesSlice.js`) semble n'avoir plus d'appelant à l'écran après APOD71.

## Question au fondateur, sans réponse

« Appeler » et « WhatsApp » doivent-ils être désactivés aussi sur les fiches prospects des clients opposés ? (D-CHL5-61, ACHT1969 : rien n'est construit.)
