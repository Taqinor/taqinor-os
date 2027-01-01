# Notes des maquettes : Rôles et connexion

Six écrans : quatre au bureau (1440 x 900), deux au téléphone (390 x 844).
Exigences : `recherche/roles-SYNTHESE.md`. Constats : `etape0/roles/constats.md`. Coûts de base : `etape0/roles/cout.md`.
« Mon compte » n'est pas redessiné : voir `captures/Parametres-TelCompte.png`.

## Choix communs (notre choix)

- Le module vit dans Paramètres, entrée « Équipe et droits », avec deux onglets : Personnes, Rôles.
- Mêmes mots que Paramètres : « double vérification », « appareils ».
- Ce que disent les écrans Rôle et Comparer vient des droits réels, lus dans `apps/roles/permissions_registre.py` : Commercial 41 droits, Commercial responsable 62, dont 40 communs.
- Les personnes, les dates et les dossiers sont des exemples. Les durées (30 minutes pour le lien, 7 jours pour l'invitation) sont notre choix.
- Jamais de prix d'achat ni de marge en chiffres. L'écran dit seulement qui peut les voir.

## 1. Un rôle en clair (`Roles-Role`, bureau)

- **Aujourd'hui** : `bur-dir-roles-editeur-Commercial-1` à `-7`. 167 à 170 cases, 92 codes sans nom sous « Autres ».
- **Exigences** : R-43, R-44, R-45, R-50, R-51, R-55, R-56, R-59, R-83, R-90.
- **Constats** : RC-03, RC-04, RC-05, RC-14.
- **Change** : trois listes (voit, fait, ne fait jamais), puis un niveau en mot par domaine. Le détail se déplie. Un rôle livré se lit et se copie, il ne se modifie pas. Les rôles sans personne sont repliés.
- **À savoir** : 27 droits sur 151 n'ont aucun domaine aujourd'hui. Ils sont à ranger d'abord (TR-41).

| Tâche | Base | Visé |
|---|---|---|
| 5. Savoir ce que permet un rôle | 5 clics, 3 écrans, puis 6 écrans de lecture | 3 clics, 1 écran de lecture |
| 7. Créer un rôle à partir d'un autre | impossible, 41 cases à la main | 1 clic et un nom |

## 2. Comparer deux rôles (`Roles-Comparer`, bureau)

- **Aujourd'hui** : aucune fonction. On ouvre deux fois l'éditeur (`bur-dir-roles-editeur-Commercial-1`, `bur-resp-roles-editeur-Directeur`).
- **Exigences** : R-46, R-49, R-59, R-61, R-62, R-100, R-105.
- **Constats** : RC-03.
- **Change** : les différences seules, avec leur nombre. À droite, donner le rôle à une personne dit ce qu'elle gagne et perd avant d'écrire.
- **Règles tenues** : la portée « tous ceux de la société » du Commercial responsable est la décision du 19/11/2026. « Jamais un compte plus fort que le sien » est déjà refusé par le serveur.

| Tâche | Base | Visé |
|---|---|---|
| 6. Comparer deux rôles | 2 éditeurs, environ 11 000 px à lire | 2 clics, 1 écran |
| 9. Changer le rôle d'une personne | 6 clics, 1 écran, aucun effet annoncé | 4 clics, effet annoncé |

## 3. Équipe et désactivation (`Roles-Equipe`, bureau)

- **Aujourd'hui** : `bur-dir-menu-admin-users`, `bur-resp-users-confirm-Désactiver-rev_responsable`, `bur-adminventes-users-desactiver-refus-4`, `bur-dir-essai-suppr-1-2500`.
- **Exigences** : R-15, R-16, R-21, R-24, R-34, R-36, R-37, R-39, R-71, R-74, R-99, R-103.
- **Constats** : RC-01, RC-09, RC-11, RC-12.
- **Change** : le panneau nomme la personne, ses appareils et ses dossiers. Rien n'est écrit au premier clic. La ligne « Vous » n'a aucun menu. Une invitation en attente se renvoie sur sa ligne.
- **À construire côté serveur** : fermer les séances à la désactivation, et refuser de se désactiver soi-même. Les deux manquent aujourd'hui (TR-01, TR-02). Tant que TR-02 n'est pas fait, la phrase « déconnecté tout de suite » ne doit pas paraître.

| Tâche | Base | Visé |
|---|---|---|
| 8. Créer un compte | environ 6 clics, 2 à 6 champs, mot de passe inventé | 3 clics, 2 champs, aucun mot de passe |
| 10. Désactiver | 3 clics, aucune confirmation, aucun message | 3 clics, dont la confirmation, et un message |
| 11. Retirer un compte déjà utilisé | 6 clics, message technique | même panneau : désactiver |

## 4. Se connecter (`Roles-TelConnexion`, téléphone)

- **Aujourd'hui** : `tel-anonyme-connexion-erreur-3`, `bur-anonyme-connexion-1`.
- **Exigences** : R-01, R-02, R-03, R-08, R-09, R-79, R-94, R-106.
- **Constats** : RC-13, RC-16, RC-18.
- **Change** : l'erreur est sous le champ et dit quoi faire. « Afficher » est un vrai bouton. Le texte fait 16 px, pour que le téléphone ne zoome pas. « Mot de passe oublié ? » est toujours là.
- **Règles tenues** : même texte pour un compte inconnu, un mauvais mot de passe ou un compte bloqué (ASEC14). L'aide sur les 15 minutes s'affiche à tous, elle ne révèle rien. Aucune inscription libre (D-ASEC-2). La marque par société reste.

| Tâche | Base | Visé |
|---|---|---|
| 1. Se connecter | 2 clics, 2 saisies, 1 écran | 1 toucher avec le gestionnaire de mots de passe |

## 5. Mot de passe oublié (`Roles-TelOublie`, téléphone)

- **Aujourd'hui** : rien. `bur-anonyme-adresse--mot-de-passe-oublie` montre une adresse vide.
- **Exigences** : R-11, R-12, R-13, R-14, R-80.
- **Constats** : RC-13, RC-07, RC-12.
- **Change** : la personne se dépanne seule. La réponse est la même que le compte existe ou non. Sans courriel, une autre voie est écrite, sans nommer d'administrateur avant la connexion.
- **À construire côté serveur** : tout. La recherche n'a trouvé aucun lien de reprise. L'envoi de courriels en production reste à prouver (TP-59 de Paramètres).
- **Suite non dessinée** : la page du nouveau mot de passe reprend la carte de `Parametres-TelCompte`. Un nouvel envoi trop rapide répond sur place avec le temps à attendre.

| Tâche | Base | Visé |
|---|---|---|
| Mot de passe oublié | 6 étapes, 2 personnes | 4 étapes, 1 personne |

## 6. Ce qu'un rôle ne peut pas ouvrir (`Roles-Refus`, bureau)

- **Aujourd'hui** : `tel-com-parametres-403-3`, `bur-essai-arrivee-1` (dix tuiles pour un rôle à deux droits).
- **Exigences** : R-66, R-67, R-68, R-97.
- **Constats** : RC-02, RC-10, RC-17.
- **Change** : la page nomme le droit qui manque et qui peut l'ouvrir. Dessous, seules des applications que le rôle Technicien ouvre vraiment.
- **Accord avec Paramètres** : c'est la même page que TP-30, à ne construire qu'une fois. Le nom du droit est notre choix de mots.

| Tâche | Base | Visé |
|---|---|---|
| Demander un accès | hors de l'application | 1 toucher et un motif |

## Contrôles

`capturer.cjs` sur les six écrans : `dehors: []`, `coupe: []`, `petits: []`, `dores: 1`, `cibles: []`.
`police: false` sur cinq écrans, `true` sur la connexion : une graisse d'Archivo n'y sert pas. Les captures montrent la bonne police.

**Non vérifié** : lecteur d'écran, vrai téléphone, largeur de 320 px, arabe. Les coûts visés sont comptés sur la maquette, pas mesurés.
