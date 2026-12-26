# Demarrage, relecture 3 — œil neuf, commit 3824cc13de : PROCHE

La planche est fidèle à 1440 × 900 ; un défaut de code bloquant (prix d'achat gardé sur l'appareil) et une moitié du défaut B restent.

Méthode : capture reprise (port 5293), identique octet pour octet à celle de la lane, aucune erreur de console. Écran manœuvré dans Chromium ; aperçu et écriture simulés avec `parsing.py` réel et
les fonctions réelles extraites de `dataimport/services.py` (`_diff_fields` compris), catalogue en mémoire. Boucle de création recopiée ; pas de base Django : droits, verrous et contraintes LUS, non exécutés.
`Demarrage.test.jsx` : 13 sur 13.

## 1) Défauts de la relecture 2
| Défaut | Verdict | Preuve |
|---|---|---|
| A. Total de l'étape 1 | ok | 1 écrit puis 2 : « 3 articles écrits » au bilan et à l'étape 1, 3 articles au catalogue |
| B. Quantité après coupure | partiel | renvoi simple : « Ces articles sont au catalogue. L'envoi précédent a pu les écrire. » ; la phrase fausse revient ensuite (défaut 2) |
| C. Boutons au téléphone | ok | 360 et 390 : « Continuer plus tard » et le doré 56 px de haut ; carte « Valider » 204 (572 avant), « Le fichier » 306 (518 avant) |
| D. Titre « 3 à corriger » | ok | 360 : titre sur une ligne (28 px), en-tête 54 px, la première ligne commence dessous |
| Gris des textes d'attente | ok | rgb(101,107,140), opacité 1, comme la planche |

## 2) Défauts restants
1. **BLOQUANT. Un prix d'achat reste sur l'appareil** (`frontend/src/features/stock/ecrans/demarrage/useImport.js:13`, `aGarder`, et `:70`, `conflits: data.conflits`).
   `aGarder` nettoie `lignes` et `corrections`, pas `conflits`. Or le serveur y met `ecrasements: [{champ, ancienne, nouvelle}]` pour un article déjà au catalogue (`services.py::_analyser_conflits`, `_diff_fields`).
   Reproduire : article A au catalogue à 987.65 ; choisir `nom;sku;quantité;prix_achat / Rail;A;1;1391,55`. `localStorage['stock:demarrage:1']` contient
   `{"champ":"prix_achat","ancienne":"987.65","nouvelle":"1391,55"}` : le prix du catalogue ET celui du fichier, encore là après correction et après écriture si une ligne reste.
   Portée : comptes qui ont `prix_achat_voir` (le serveur retire ces champs aux autres, lu) ; la clé est vidée à la déconnexion.
   La relecture 2 l'avait manqué. Correction : ne garder que `ligne`, `action`, `raison` de chaque conflit ; test avec un `ecrasements` sur `prix_achat`.
2. **Non bloquant. Quantité mal dite après une coupure, au deuxième temps** (`useImport.js:106`, `incertain: false` alors que `deja` reste cumulé ; `Demarrage.jsx:25`).
   Reproduire : 2 lignes prêtes (quantités 1 et 2) et 1 sans nom ; première réponse perdue, écriture faite ; renvoyer (texte juste) ; écrire le nom ; écrire.
   Lu : « 1 article écrit. 2 articles déjà au catalogue : la quantité du tableur n'a pas été ajoutée. » Au catalogue, les quantités 1 et 2 y sont. Risque : les ressaisir.
   Correction : garder `incertain` tant que `deja` compte des articles de cet envoi.
3. **Non bloquant. Même phrase fausse si on rechoisit le fichier après la coupure** (`useImport.js:70`, le nouveau brouillon oublie `incertain` ; `CarteCorriger.jsx:43`).
   Après un rechargement, l'écran demande lui-même de rechoisir le fichier pour reprendre les prix d'achat. Lu alors : « Déjà au catalogue (même référence). La quantité du tableur ne sera pas ajoutée. » alors qu'elle l'a été.

## 3) Prix d'achat et double envoi
- Hors `conflits` : colonnes « prix_achat », « prix d'achat », « Coût » et prix récrit absents de localStorage et de sessionStorage.
- Import : vrai double clic, 1 seul envoi. Deux envois forcés dans le même instant : 7 et 9 en stock, pas 14 et 18. Même fichier rechoisi : 0 prêt, 2 à corriger, avec et sans référence.
  Serveur (lu) : `_verrou_lot` dans la transaction, avant `_doublon_produit`.
- Comptage : cet écran n'en envoie AUCUN, il mène à `/stock/inventaire` (écran encore vide sur cette branche). Serveur (lu) : `SessionComptage.terminer` et `valider_inventaire_session` relisent le statut
  sous verrou, l'écart n'est appliqué qu'une fois. Non exécuté.

## 4) Planche contre réel, 1440 × 900
83 textes sur 89 identiques (2 px, taille, graisse, couleur). Les six autres : trois assumés (« premier jour », « ligne 40 », phrase d'annulation), trois découpés autrement dans le HTML mais au même endroit et au même texte.
Aucun écart visible non assumé.

## 5) Tailles
- 1180 × 820 : aucun débordement de page. « Nouvelle référence » se lit maintenant en entier. Jugement sur les trois points de la lane : PAS gênant.
  « Choisir un autre fichier » tient sur deux lignes dans ses 44 px ; le troisième article est coupé mais la liste défile et « Voir les 61 » la montre entière ;
  noms raccourcis (« Câble solaire … », « Rail aluminiu… », 100 px pour 157 et 139) : le numéro de ligne reste, mais le nom entier n'est visible nulle part dans cette carte.
- 390 et 360 : aucun débordement horizontal, page entière regardée, rien de superposé.

## Non couvert
Base Django réelle, deux envois vraiment simultanés sur PostgreSQL, vidage à la déconnexion (non rejoué ici, « ok » en relecture 2), XLSX (non rejoué), marquage réel « à compter » des quantités importées.

## OPTIONNEL
`title` avec le nom entier sur les noms raccourcis.
