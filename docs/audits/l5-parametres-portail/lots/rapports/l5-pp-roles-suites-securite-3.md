# Rôles et connexion : suites de la troisième critique (point D1)

**Pour Notifications : `from authentication.selectors import peut_se_connecter` (une personne), `peuvent_se_connecter` (une liste).**

Branche `l5-pp/roles-lot2`, aucune pull request, aucune migration, aucun droit élargi. `origin/l5-pp/pr4-lots`, qui contient `main`, y est fusionnée.

## 1. La règle à appeler
- Une personne : **`authentication.selectors.peut_se_connecter(compte)`**. Une liste : **`authentication.selectors.peuvent_se_connecter(comptes)`**, ou `filter(responsable__in=peuvent_se_connecter())`. À l'écran : `peutSeConnecter` de `pages/admin/etatCompte.js`.
- Vrai : compte actif et dernier jour d'accès pas passé. « Bloqué pour de bon » n'existe pas dans le produit : un blocage après des mots de passe faux dure 15 minutes et ne retire personne. Une personne invitée qui n'a pas encore choisi son mot de passe compte aussi.
- Mon code l'appelle partout. **Trou fermé** : un super-administrateur dont l'accès était terminé entrait encore dans `/admin/`. Un essai par état.

## 2. « Actif » lu comme « peut agir » : 15 demandes
Dossier `demandes-peut-se-connecter/`, une par module, avec fichier et ligne. **À faire en premier, joué le lendemain du dernier jour d'accès :** Reporting. Le lien d'agenda s'ouvre encore, et « Approuver » depuis une notification déjà reçue est accepté (200), sans connexion. La critique dit le lien d'agenda fermé : c'est vrai de celui des Tâches, pas de celui de Reporting (`calendar.py:541`). Tâches a déjà fermé les siens.

Aussi : SAV, Documents, Reporting, Ventes et Approbations proposent des listes où même les comptes désactivés paraissent (lu dans le code).

## 3. Historique d'un compte
« Historique du compte » sur la fiche de la personne, téléchargeable, avec le droit « Journal d'activité » (le Directeur l'a). Ajoutés au journal : blocage, e-mail, identifiant, accès d'urgence ; le supérieur y est nommé au lieu d'un numéro. Un essai par geste, qui vérifie aussi la fiche, le fichier et l'absence de secret. Vu à 390 et 1280 px : `captures-historique-compte/`. Les dates de fin d'accès écrites avant ce lot restent sous la forme 2027-02-28.

## 4. Limites en vigueur, un essai par limite
| Geste | Limite | Ce que la personne lit |
|---|---|---|
| Connexion | 5 par minute et par adresse internet | « Trop d'essais en peu de temps. Attendez une minute, puis recommencez. » |
| Mots de passe faux | 10 de suite, même compte et même adresse : 15 minutes | comme un mot de passe faux, avec « attendez 15 minutes » |
| Seuil choisi par la société (facultatif) | compte entier, durée choisie | idem |
| Oubli, lien, invitation | 30 par heure et par adresse, ensemble | « Trop de demandes depuis votre connexion internet. Recommencez dans … » |
| Envoi d'un lien | 1 par minute, 3 par heure et par identifiant | « dans 30 secondes » |
| Changer son mot de passe ; retirer la double vérification | 5 par heure chacun | « Trop d'essais. Recommencez dans … » |

Corrigé : refusé par la porte d'entrée (nginx), l'écran disait « une heure » au lieu d'une minute. Le blocage de 15 minutes finit seul, essai ajouté. Les limites de nginx (5 par minute, 10 par minute) sont lues dans sa configuration, pas jouées.

## 5. Reste du tri
Plus aucune tâche décidée dans mes classes : TR-06 attend quatre autres applications, TR-63 et les lignes H une décision du fondateur.

## Contrôles
Après la fusion. Serveur : 1106 essais, les deux rouges locaux déjà connus. Écran (admin, connexion, sécurité du compte) : 220 verts. `check_forme_code`, eslint, flake8 et `lint-imports` propres. Gardes : tout vert, sauf un essai de `test_ci_guards` (feuille de style neuve, déjà rouge avant ce lot, cause inconnue) et un essai de `deploy-prod.ps1` qui demande `pwsh`, absent ici.
