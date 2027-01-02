# Notifications : sécurité, charge et garde contestée (02/01/2027)

Commit 111538ce63f, et le suivant pour le récapitulatif. Relecture hostile faite par un relecteur à part, en lecture seule, chaque constat prouvé par une requête. Cinq constats, tous vrais, tous corrigés ; chaque test est rouge sur le code d'avant.

## 1. Sécurité

| # | Constat et requête | Correction | Test |
|---|---|---|---|
| S1, élevée | Tout compte interne faisait appeler au serveur l'adresse de son choix : `POST push/subscribe/` avec `endpoint: http://127.0.0.1:…`, puis `POST essai/`. Le serveur envoyait la requête et suivait les redirections ; « parti » ou « échec » permettait de sonder le réseau interne | Enregistrement : `https` et nom d'hôte seulement, sans port, compte ni adresse IP (400). Envoi : services push connus seulement (Chrome, Firefox, Safari, Edge : liste relue contre `pushpad/known-push-services`), aussi pour les lignes déjà enregistrées | `test_le_serveur_n_appelle_que_les_services_push_connus` |
| S2, élevée, jamais poussé | Trouvé dans mon travail en cours : l'état « service muet » pouvait être provoqué par un compte d'une autre société | S1, et un certificat refusé n'est pas un silence | `test_un_certificat_refuse_n_est_pas_un_silence` |
| S3, moyenne | Accès terminé la veille : le bouton « Approuver » d'un push de moins de 24 h approuvait encore un achat (`POST /reporting/approbations-en-attente/decider-push/` : 200) | Le jeton n'est plus lu si le compte ne peut plus se connecter (`approval_tokens.py`, notre fichier ; Reporting n'a rien à changer) | `test_acces_termine_n_approuve_plus_rien` |
| S4, moyenne | Droit retiré dans la nuit : l'e-mail « Facture en retard », nom du client compris, partait quand même le matin ; de même à la reprise d'un envoi raté, jusqu'à 4 jours | Le droit est relu avant chaque envoi retenu, repris ou en file | `test_un_droit_retire_arrete_ce_qui_attendait` |
| S5, faible | Un motif de refus de 40 000 caractères retenait la requête 20 s | Texte coupé à 2 000 signes avant la mise en forme | `test_un_texte_sans_fin_n_est_relu_qu_au_debut` |

**Ce qui tient, testé** : notification d'un collègue ou d'une autre société (404 sur la lecture et cinq gestes) ; cibles d'annonce, de routage et d'accueil d'une autre société refusées ; brouillon d'annonce invisible ; publication réservée à l'administration ; suivi, chiffres et défauts par rôle fermés aux rôles simples (403) ; webhook sans signature (403) ; jeton rejoué, d'une autre société, d'un compte inactif ou sans droit refusé ; HTML, accolades et sauts de ligne sans effet dans l'e-mail. **Par lecture seulement** : récapitulatifs et balayages séparés par société, cloche sans HTML brut. Il n'y a pas de lien de désinscription à jeton : le lien de réglage ouvre les réglages après connexion.

**Laissé, à savoir**
- Une ligne déjà reçue dans la cloche reste lisible après le retrait du droit ; rien ne part plus au-dehors.
- Qui connaît l'adresse push d'un appareil peut la reprendre à son compte : c'est ainsi qu'un poste partagé change de main.
- Pas de plafond d'appareils par compte.

## 2. Charge : un geste, deux cents personnes

Base d'essai PostgreSQL, 200 comptes, e-mail allumé, envoi simulé.

| Geste | Requêtes | Temps | Partis tout de suite | Mis en file |
|---|---|---|---|---|
| Un événement à 200 personnes | 1 802 (9 par personne) | 2,3 s | 5 | 195 |
| Récapitulatif du matin | 2 621 (13) | 3,0 s | 5 | 195 |
| Récapitulatif du lundi | 2 020 (10) | 2,2 s | 5 | 195 |

Le journal d'activité fait trois des neuf requêtes ; il est à un autre module. Plafonds en test : 10 par personne pour un événement, 20 pour un récapitulatif.

**Avant** : les 200 envois se faisaient un par un pendant la requête, et rien n'allait en file. Avec un service d'e-mail muet, 200 attentes de 10 s ; la tâche du matin est arrêtée à 180 s, donc la fin de la liste ne recevait rien.

**Quand le service lâche** (`DeuxCentsPersonnesTests`)
- Refus à mi-chemin : 120 partis, 80 refusés. Quinze minutes après, les 80 repartent ; les 120 ne reçoivent rien de plus.
- Service muet : essayé une fois, puis laissé une minute ; les autres sont repris plus tard.
- Réponse perdue après la demande : l'e-mail a pu partir, il n'est **pas** renvoyé (avant, il l'était, donc parfois reçu deux fois). Le suivi dit « résultat inconnu ».
- Tâche rejouée par la file : aucun second envoi, même pour qui a coupé la cloche.
- Annonce : double clic, un seul envoi ; coupée en route, rien n'est publié et on peut recommencer.

Pas mesuré : un vrai fournisseur et de vrais délais de réseau ; par SMTP (la production passe par l'API de Brevo), une réponse perdue est encore reprise.

## 3. `test_feuille_neuve_jugee` : la version de Node, pas `pr4-lots`

Commande, à la racine de `origin/l5-pp/pr4-lots` :

`python -m unittest scripts.tests.test_ci_guards.TestControleBranche.test_feuille_neuve_jugee_par_les_tests_de_logique_pure`

Sortie ici (Node 22.24.0) : `AssertionError: 'non jugé' != 'rouge'`, « NON JUGÉ (1) : node:test interrompu (code 1, node-test.log) ».

Il ne juge **aucun fichier du dépôt** : il crée un dépôt temporaire, y ajoute `frontend/src/neuve.css`, et attend que `frontend/src/feuilles.test.mjs` (créé aussi) soit rouge. `scripts/controle_branche.py` ligne 74 cherche `file="…"` dans le rapport de Node. Node 22 ne l'écrit pas (22.20 à 22.24 essayés, 24.0.0 non plus), Node 24.11.1 oui. Avec Node 24.24.0, les 20 tests de la classe passent ici. Le même test est vert dans la CI (run 53284403036) : la tâche `stage-names` n'installe pas Node et prend celui de l'image.

**Demande au propriétaire de `scripts/`** : sur un poste en Node 22, la version que la CI installe pour le front, `controle_branche.py` répond « non jugé » au lieu de nommer le test rouge. Lire le fichier dans la trace quand `file=` manque, ou exiger Node 24.
