# Recherche « Rôles et connexion » — BLOQUÉE (01/01/2027)

La session cloud chargée de ce module ne peut ouvrir AUCUNE page web. Aucune recherche n'a été faite : rien n'est
tiré de résumés de moteur ni de mémoire. Aucune lane lancée, aucun tour compté.

## Ce qui a été essayé (essai demandé par la consigne, point 3)
| Page | Résultat |
|---|---|
| `cheatsheetseries.owasp.org` (OWASP, aide-mémoire Authentification) | refusée : hôte hors de la liste autorisée |
| `pages.nist.gov` (NIST SP 800-63B-4) | refusée : hôte hors de la liste autorisée |
| `www.odoo.com` (documentation, droits d'accès) | refusée : hôte hors de la liste autorisée |
| `en.wikipedia.org` | refusée : hôte hors de la liste autorisée |

Réponse du relais réseau de la session, identique pour les quatre : « connect_rejected, HTTP 403 (this session's network
settings don't allow this host) ».

## Cause
La session tourne dans l'environnement cloud « Default », réseau « limité ». Sa liste d'hôtes autorisés ne contient
que : `*.wikimedia.org`, `www.focusproject.ma`, `taqinor.ma`, `www.taqinor.ma` (plus les dépôts de paquets). Une
recherche sur le web ouvert et les forums ne tient pas dans une liste d'hôtes.

## Ce qui n'est PAS possible depuis cette session
- La déplacer vers l'environnement « Research open web » (réseau sans restriction) : refusé par la plateforme, une
  session en cours n'est jamais déplacée vers un réseau sans restriction ; il faut une session ouverte dessus.
- La déplacer vers « Research (open web) » : refusé (les parenthèses du nom empêchent l'écran d'accord) ; sa liste
  d'hôtes est de toute façon vide.
- Élargir « Default » à tout le web : ce serait changer le réseau de TOUTES les sessions de Reda ; non proposé sans
  sa demande.

## Pour débloquer (geste de Reda, au choix)
1. Confier ce module à une session qui tourne déjà dans l'environnement « Research open web » (comme celle du Portail
   client), avec la même consigne ; ou
2. passer le réseau de l'environnement « Default » en accès complet (menu de l'environnement cloud, « Edit », « Network
   access »), puis redire à cette session de reprendre : elle refera l'essai des deux pages avant de commencer.

## Lu avant de s'arrêter (prêt pour la reprise)
`.claude/skills/go-deep/L5.md` § 3 bis, `brief-recherche.md` (trois sous-questions `R-fonctions`, `R-facilite-beaute`,
`R-voix`), `docs/claude-memory/asec-decisions-fondateur.md`, `usage-prod.md`, `ETAT.md`. `inventaire-roles.md` n'existe
pas sur `origin/l5-pp/notes` (f561841c).
