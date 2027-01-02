# Rapport : Rôles et connexion, lot 2 « Entrer et revenir » (branche `l5-pp/roles-lot2`)

TR-14 (classe A) était déjà tenue. Aucune PR ouverte, rien déployé, aucune donnée de production. Migration additive : `authentication/0037_lien_mot_de_passe`.

| tâche | état | commit | essai |
|---|---|---|---|
| TR-07 clé d'un compte désactivé | faite | 4a67cc9381 | `apps/publicapi` |
| TR-11 rôle à deux droits | faite | ce207fc65f | `apps/outillage`, `apps/tiers` |
| TR-12, TR-79 écran de connexion, marque de la société | faites | e1e907c2f5 | `Login.test.jsx` |
| TR-13 erreur sous le champ | faite | 6cfaaeab6a | `Login.test.jsx` |
| TR-15 mot de passe oublié | faite | 81423ad658, 6d6c968fbd, a6a6f144b7, bd887205de | `authentication`, `features/auth` |
| TR-16 demandes limitées, TR-17 lien expiré | faites | 33302cec33, 14115a918a | mêmes fichiers |
| TR-18 | non faite : classe H, décision 2 (longueur du mot de passe) | | |
| TR-19 changer son mot de passe | faite | 8de4f5e31a | `Header`, `MotDePasse` |
| TR-20, TR-21, TR-22 inscription, adresse inconnue, séance expirée | faites | a4bf129e86, bc1b0cdaba, 73d3b0dd7b | routeur, `providers` |
| TR-78 courriel réellement reçu | non faite : classe I, à prouver en production (TP-59) | | |

Revue en direct du lot 1, sept constats corrigés : 1 → 6a781e7ee6 ; 2 → 36f826e00a (le serveur sert `refus_gestion`) ;
3 → 1a52a5ec48 ; 5 → 4e823151c5 ; 6 → 02db68b099 ; 7 → 3dd03cdbb2 ; 4 → 558cfa8444.
Rejoués dans un vrai navigateur (1440 px et 390 px au doigt) contre un serveur Django local : les sept tiennent.
Sorties lues :
- vitest entier (avant les sept points) : `Test Files 1234 passed`, `Tests 19917 passed` ; ensuite Utilisateurs 50 et Rôles 9 passés.
- `apps.roles` + `tests_asec2_rang_cible` : `Ran 246 tests`, 1 échec, `test_makemigrations_roles_sans_changement`, dû à mes
  réglages rapides sans migrations (avec les vrais réglages : aucun changement détecté).
- `authentication` + `apps.roles` avant les sept points : 841 essais, 2 échecs : celui-là et
  `test_html_variant_lists_six_screens`, rouge aussi sur la base.
- flake8, eslint, lint-imports, forme du code : sans erreur. `authentication/views.py` n'a pas grossi.
Non lancé : `nginx -t` réel, suite e2e, image de référence de la connexion (`visual.spec.js`, à refaire).
Rouges ici et rouges pareil sur la base (`2ec2f39288`, mêmes réglages) : `test_parquer_app` (2), `test_startapp_erp` (1).

À savoir :
- Sans envoi de courriel réglé en production, aucun lien ne part. Le lien utilise `PUBLIC_BASE_URL`.
- Les clés créées par un compte déjà désactivé s'arrêtent au déploiement.
- Communs à tout l'ERP : forme des cases et interrupteurs au doigt, place de la barre des actions groupées.
- Écart avec la maquette : « elle peut vous donner un nouveau mot de passe », et non « un lien », tant que TR-23 et TR-27 manquent.
Vu, non touché : boutons radio et croix des messages étirés au doigt comme l'étaient les cases ; codes techniques sous
« Autres » dans un rôle (TR-41) ; comptes de service et jetons d'annuaire d'une personne partie ; constat C2 de la critique.

Questions pour le fondateur : décision 2 (longueur), décision 7 (un Directeur peut-il recevoir un lien ? Aujourd'hui non),
décision 8 (un administrateur fixe-t-il encore le mot de passe d'un autre ?).
