# Paramètres : relecture adverse, fichier de données, rejeu au téléphone (02/01/2027)

Branche `l5-pp/parametres-lot1`, à jour de `origin/l5-pp/pr5-lots` (`core/pdf.py` identique). Aucune PR, aucune migration, aucune dépendance.

## 1. Le fichier de données entré par erreur

C'est `dump.rdb`, la copie du cache Redis local. De ma session, il est entré dans quatre commits, pas deux :

| Commit | Fichier | Contenu |
|---|---|---|
| 4d0f4c91f0 (TP-28) | `dump.rdb` | heure de démarrage, compteurs de connexions, adresse 127.0.0.1 |
| 089e681fd5 (TP-58) | `dump.rdb` | le même, plus un compteur d'envois d'essai |
| ce739142c1 (recherche) | `frontend/src/dump.rdb` | heure de démarrage, adresse 127.0.0.1 |
| 143c7b94d9 (lecture seule) | `frontend/src/dump.rdb` | le même, plus deux compteurs |

Retraits : ed09f4ce5d et fa04fcc4dd. Les deux premiers commits sont dans l'historique de `main` ; les deux autres dans celui de `l5-pp/pr5-lots`. Le dépôt est public.

`git log --all` trouve trois autres entrées, d'autres sessions : 8a16b9b97c (`l5-ventes/lot7-liste-devis`), 39ff0d0113 (notifications, aussi dans `pr5-lots`), c36679048f (deux branches `lot69`).

**Méthode.** Le format est compressé, un grep direct ne suffit pas. Les sept versions ont été rechargées dans un Redis isolé, les expirations repoussées pour ne rien perdre, chaque valeur décodée, le corps des tâches compris.

**Résultat, pour les sept.** Aucun nom, e-mail, téléphone, clé, mot de passe ni jeton de connexion. Les suites de chiffres qui ressemblent à un téléphone sont des morceaux d'identifiants de tâches. Les fichiers des autres sessions contiennent des numéros internes (lead, devis, société) de bases locales et des noms de tâches. Rien n'oblige à réécrire l'historique.

**À décider par le bureau.** `.gitignore` n'ignore pas `dump.rdb` sur cette base : la ligne existe seulement sur une branche `lot69` (822045c5dc). Cinq sessions sont tombées dans le même piège en dix jours ; l'ajouter à `main` le ferme.

## 2. Rejeu au téléphone (390 px), sans être administrateur

Captures : `captures-telephone-non-admin/`.

| Compte | Ce qui s'ouvre |
|---|---|
| Commercial responsable | « Équipe » en lecture : aucun bouton pour modifier, aucun compte client |
| Technicien responsable | « Équipe » en lecture, plus « + Équipe » pour les équipes de terrain |
| Commercial, Technicien | page « Cette page n'est pas ouverte à votre rôle », avec le nom du Directeur |

**Corrigé : un responsable technique ne pouvait choisir personne.** Il a le droit de créer une équipe de terrain, mais la liste venait du CRM, qui lui est fermé : chef et membres étaient vides. Elle vient maintenant des comptes de la société, sans les comptes du portail. Rejoué : équipe créée avec un membre (201), puis supprimée.

**Lecture seule, dix recherches** (RIB, logo, TVA, validité, commission, relance, remise maximum, ICE, jours fériés, horaires) : chacune ouvre la bonne section, le champ en vue, aucune saisie ouverte. Deux corrections :

- « commission », réservée à l'administrateur, ouvrait le haut de la page ; elle mène au bloc qui le dit.
- La phrase « Le bouton Enregistrer apparaît… » ne s'affiche plus à qui ne peut rien changer.

## 3. Relecture adverse

Un relecteur neuf (lecture seule) a joué les 208 routes des réglages, des automatisations et des notifications avec les cinq rôles, un compte portail, un anonyme et un compte sans société. Douze constats : cinq de gravité haute, six moyenne, un basse. Tous sont corrigés, chacun avec un test rouge sur le code d'avant (`tests_relecture_adverse.py`, `tests_acces_par_role.py`), et tous rejoués après correction.

Ce dépôt est public : le détail des requêtes et des réponses n'est pas écrit ici. Le bureau l'a reçu par message.

**Deuxième relecture (02/01/2027)**, par un autre relecteur, sur ce qui a suivi (mise en route, accolades, affichage) et sur les douze corrections : six constats moyens, trois bas, quatre petits écarts. Tous corrigés avec leur test, sauf un, dans les modèles de messages du CRM, transmis à ce module par le bureau. L'un était une régression de la première correction. Aucun écart trouvé entre les droits lus par l'écran et ceux du serveur sur 23 rôles et comptes.

**Ce qui a tenu :** cloisonnement entre sociétés sur les réglages, secrets et jetons, HTML et SVG, formules dans le glossaire Excel, adresses internes pour les notifications, auto-accord. Les écritures qui manquaient au tableau des rôles avaient déjà les bons droits.

**La recherche de réglages** ne montre rien d'une famille cachée au rôle.

Les demandes aux autres propriétaires (Sécurité, CRM) sont transmises par le bureau.
