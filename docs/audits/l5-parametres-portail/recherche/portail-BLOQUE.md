# Recherche Portail client — BLOQUÉE dans cette session (01/01/2027)

Session cloud partie de la branche par défaut puis recalée sur `l5-pp/recherche-portail` (déjà sur origin, un commit :
`portail-brief-lanes.md`, écrit par une AUTRE session). Aucune recherche n'a été faite ici : cette session ne peut pas
ouvrir de pages web, et la consigne interdit de chercher depuis des résumés de moteur ou de mémoire.

## Ce qui a été essayé (test d'ouverture de pages, étape 3 de la mission)
| Essai | Résultat |
|---|---|
| Ouverture de `https://www.odoo.com/documentation/17.0/applications/general/users/portal.html` | refusée : hôte hors de la liste autorisée du réseau de la session |
| Ouverture de `https://www.nngroup.com/articles/customer-service-omnichannel-ux/` | refusée : même cause |
| Requête simple vers `en.wikipedia.org` et `www.reddit.com` | refusée par le proxy de la session (403, hôte non autorisé) |
| Recherche web (une requête d'essai) | fonctionne, mais ne rend que des titres, des liens et un résumé : inutilisable seule |

## Cause
La session tourne dans l'environnement cloud « Default », réseau limité. Hôtes autorisés : `*.wikimedia.org`,
`www.focusproject.ma`, `taqinor.ma`, `www.taqinor.ma` (plus les registres de paquets). Une recherche ouverte a besoin de
dizaines de sites imprévisibles (éditeurs, forums, presse, sites marocains) : ajouter des hôtes un par un ne suffit pas.
La session ne peut pas passer elle-même sur l'environnement « Research open web » (réseau sans restriction) : une session
en cours n'est jamais déplacée vers un réseau sans restriction, il faut en démarrer une dessus.

## Pour débloquer (geste du fondateur)
- Soit renvoyer cette mission à la session existante qui tourne déjà sur l'environnement de recherche à réseau ouvert
  (celle qui a écrit `portail-brief-lanes.md` sur cette branche) ;
- soit démarrer la mission dans une session de l'environnement « Research open web ».
Cette session n'a ouvert aucune session neuve (règle du fondateur) et n'a rien changé au réseau de l'environnement.

## État de la recherche Portail
Rien d'écrit par cette session : aucun fichier de lane, aucun recontrôle, aucune synthèse. Le seul contenu du dossier
`recherche/` pour le portail est `portail-brief-lanes.md` (autre session). Aucune exigence ne doit être tirée de ce fichier-ci.
