# Recherche « Tâches et agenda » — BLOQUÉE (01/01/2027)

La session cloud chargée de la recherche du module `taches` ne peut pas ouvrir de pages web. Aucune recherche n'a été
faite : rien n'est tiré de résumés de moteur ni de mémoire.

## Ce qui a été essayé (résultats des outils de cette session)
- Ouverture de `https://www.nngroup.com/articles/interaction-cost-definition/` : refusée
  (« getaddrinfo ENOTFOUND www.nngroup.com »).
- Ouverture de `https://www.odoo.com/documentation/17.0/applications/essentials/activities.html` : refusée (même erreur).
- Contrôle par le proxy de la session : `www.nngroup.com` et `fr.wikipedia.org` répondent « 403, this session's network
  settings don't allow this host ».
- La recherche par moteur, elle, répond (résumés seulement) : elle ne fonde aucune exigence, donc elle ne suffit pas.

## Cause
La session tourne dans l'environnement cloud « Default », réseau limité à quatre hôtes (`*.wikimedia.org`,
`www.focusproject.ma`, `taqinor.ma`, `www.taqinor.ma`). Elle ne peut pas passer d'elle-même sur un autre environnement :
« Research open web » (réseau ouvert) n'accepte pas une session en cours, « Research (open web) » et « taqinor-os » sont
refusés par l'écran d'approbation (nom avec parenthèses ; liste d'hôtes trop longue).

## Ce qui débloque (un seul des deux)
1. Approuver la carte que cette session présente : ajout d'une liste d'hôtes à l'environnement « Default » ; la recherche
   reprend alors ici, sur cette même branche, et ce fichier est retiré.
2. Ou relancer la recherche `taches` dans une session de l'environnement « Research open web ».

## État
- Lu : `brief-recherche.md`, `L5.md` § 3 bis, `docs/claude-memory/taches-decisions-fondateur.md`, `usage-prod.md`, `ETAT.md`.
- `inventaire-taches.md` n'existe pas sur `l5-pp/notes`.
- Aucun tour lancé, aucun fichier de lane.
