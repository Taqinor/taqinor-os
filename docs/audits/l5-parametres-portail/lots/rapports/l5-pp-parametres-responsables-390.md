# Paramètres au téléphone, avec les deux responsables

Chaque rubrique et chaque page des réglages ouverte à 390 px avec le Commercial responsable puis le Technicien responsable : champs et boutons actifs relevés un à un, comparés au tableau des rôles (`acces_par_role.json`). Aucun écran ne déborde. Captures : `captures-responsables-390/`.

## Ce qu'ils peuvent encore changer

| Écran | Commercial responsable | Technicien responsable |
|---|---|---|
| Confidentialité (registre, consentements) | oui | oui |
| Exports planifiés | oui | oui |
| Sécurité du compte (le sien) | oui | oui |
| Corbeille (restaurer) | oui | oui |
| Équipe : équipes terrain | non | oui |
| Données : fiches techniques, kits | calcul seul | oui |
| Stock : nomenclatures de codes-barres, catégories | non | oui |

Tout le reste est en lecture seule ou fermé : aucun champ ni bouton d'écriture actif. Journal, plans de commission et exports complets répondent « pas ouverte à votre rôle ».

## Corrigé

| Ce que voyait le responsable | Maintenant |
|---|---|
| Un message « Accès réservé aux rôles du module » en ouvrant Achats ou Leads | la liste n'est pas demandée ; sa place dit « Votre rôle ne donne pas accès à cette liste » |
| « Chaque bloc s'enregistre avec son propre bouton » sur des écrans sans bouton | « Un bloc qui se modifie s'enregistre avec son propre bouton » |
| L'adresse d'une rubrique fermée ouvrait l'accueil sans un mot | « « API & Webhooks » n'est pas proposé à votre compte » |

## Exports planifiés

Décision du fondateur (02/01/2027) : Directeur seul. Construit par la session Rôles, avec la phrase de la page de refus.

## Contrôles

- Serveur : 2 569 tests (Paramètres, Automatisations, Notifications) ; restent rouges quatre tests connus, propres au poste sans migrations.
- Écran : 1 198 tests (Paramètres, Approbations, Notifications, routes), tous verts.
- Gardes : deux tests d'outillage rouges sur ce poste, hors de ce lot : `test_nightly_qa_scripts` (PowerShell absent) et `test_ci_guards` (`test_feuille_neuve_jugee_par_les_tests_de_logique_pure` : « non jugé » au lieu de « rouge », cause non cherchée).
