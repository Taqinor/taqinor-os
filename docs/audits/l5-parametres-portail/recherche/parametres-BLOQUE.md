# Recherche Paramètres — BLOQUÉE (01/01/2027)

Aucune recherche n'a été faite. Aucune page web n'a pu être ouverte depuis cette session cloud ; rien n'a donc été
cherché dans des résumés de moteur ni écrit de mémoire (règle du brief).

## Ce qui a été essayé
| Essai | Résultat |
|---|---|
| Ouverture de `https://www.nngroup.com/articles/interaction-cost-definition/` (outil de lecture de page) | refus : hôte hors des domaines autorisés de la session |
| Ouverture de `https://www.odoo.com/documentation/17.0/applications/general/users.html` (même outil) | refus identique |
| Requête directe vers `www.nngroup.com`, `www.odoo.com`, `help.pipedrive.com`, `fr.wikipedia.org` | 4 refus du proxy de la session (403, « this session's network settings don't allow this host ») |

## Cause (lue dans les réglages de la session, pas supposée)
La session tourne dans l'environnement cloud **« Default »**, réseau « limité » : seuls `*.wikimedia.org`,
`www.focusproject.ma`, `taqinor.ma` et `www.taqinor.ma` sont autorisés (plus les dépôts de paquets). Une recherche sur le
web ouvert y est impossible.

Les autres environnements du compte, lus le même jour :
- **« Research open web »** : réseau sans restriction. Une session en cours ne peut pas y être déplacée ; il faut y
  DÉMARRER une session neuve.
- **« taqinor-os »** : réseau limité à une quarantaine d'hôtes (odoo.com, nngroup.com, capterra, g2, zoho, dolibarr,
  trustpilot…). Le déplacement de cette session y est refusé (liste trop longue pour la fenêtre d'accord). Trop étroit de
  toute façon pour trois tours « ailleurs à chaque tour ».
- **« Research (open web) »** : réseau limité, aucune liste d'hôtes ; déplacement refusé (nom avec parenthèses).

## Ce qu'il faut pour débloquer (geste du fondateur)
Au choix :
1. Lancer la recherche Paramètres dans une session démarrée sur l'environnement **« Research open web »** (même brief,
   même branche de départ `origin/l5-pp/notes`).
2. Ou passer l'environnement « Default » en accès réseau complet (menu de l'environnement dans la barre de titre de la
   session → Modifier → Accès réseau), puis renvoyer la tâche à cette session.

## Autre constat
`ETAT.md` dit que la recherche Paramètres d'une session précédente est sur `origin/claude/brave-goldberg-bgiwb2`. Cette
branche n'existe pas sur origin à ce jour (`git ls-remote` : seules `l5-pp/notes` et `l5-pp/recherche-portail` existent
sous `l5-pp/`, et aucune `claude/brave-goldberg*`). Il n'y a donc aucune recherche Paramètres poussée nulle part.

## État du travail
Lus en entier : `L5.md` § 3 bis, `brief-recherche.md`, `inventaire-parametres.md`, `usage-prod.md`, `ETAT.md`.
Aucun tour lancé, aucun sous-agent lancé, aucun fichier de lane, pas de synthèse.
