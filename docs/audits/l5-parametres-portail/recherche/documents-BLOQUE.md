# Recherche Documents — BLOQUÉE : la session ne peut ouvrir aucune page web (01/01/2027)

Aucune recherche n'a été faite. Aucun point de donnée, aucune exigence : rien n'est tiré de résumés de moteur ni de mémoire.

## Ce qui a été essayé (essai demandé à l'étape 3)
| Page | Outil | Résultat |
|---|---|---|
| `www.odoo.com` (documentation de l'application Documents) | lecteur de pages | refus : hôte hors des domaines autorisés de la session |
| `docs.paperless-ngx.com` (guide d'utilisation) | lecteur de pages | refus : même cause |
| les deux mêmes pages + `en.wikipedia.org` | `curl` par le proxy de la session | `CONNECT tunnel failed, response 403` sur les trois |

Message du proxy, recopié : « this session's network settings don't allow this host ».

## Cause
La session tourne dans l'environnement cloud « Default », dont le réseau est limité à quatre hôtes :
`*.wikimedia.org`, `www.focusproject.ma`, `taqinor.ma`, `www.taqinor.ma` (plus les registres de paquets).
Tout autre site est refusé. Ce n'est pas un refus des sites eux-mêmes : rien à inscrire sous « Sources refusées ».

## Ce qui débloque (au choix de Reda)
1. Relancer cette recherche dans une session NEUVE sur l'environnement « Research open web » (réseau sans restriction).
   Une session en cours ne peut pas y être déplacée (refus du service : réseau sans restriction).
   L'autre environnement, « Research (open web) », a une liste d'hôtes vide : il bloquerait de la même façon.
2. Ou ouvrir le réseau de l'environnement « Default » (la session en propose l'accord à Reda) ; la même session reprend alors
   à l'étape 3 et ce fichier est retiré.

## À vérifier pour les cinq autres sessions de recherche
Si elles tournent aussi dans « Default », elles butent sur le même mur. La branche `l5-pp/recherche-portail` ne porte à cette
heure que le brief des lanes, aucun fichier de tour.

## État
- Lu avant l'essai : `brief-recherche.md` et `.claude/skills/go-deep/L5.md` § 3 bis en entier, `usage-prod.md` (parties Portail, Documents, Paramètres). `inventaire-documents.md` reste à lire à la reprise.
- Tours faits : 0. Pages lues : 0. Recherches web : 0.

## Mise à jour, 01/01/2027 vers 15:10 UTC — le réseau de « Default » a été ouvert, la session reste bloquée
- Relu à 15:07 UTC : l'environnement « Default » est passé en réseau sans restriction (changement fait ailleurs, pas par
  cette session : sa propre demande a été répondue « déjà réglé ainsi »).
- Sur CETTE machine, seule la moitié du réseau a suivi : une requête en ligne de commande par le proxy répond (200 sur les
  deux pages d'essai), mais le lecteur de pages des agents échoue toujours (`getaddrinfo ENOTFOUND` sur `www.odoo.com`,
  `docs.paperless-ngx.com`, `www.nngroup.com`, réessayé trois fois sur quatre minutes ; il lit bien `meta.wikimedia.org`,
  déjà autorisé avant). La résolution de noms de la machine garde les anciennes règles jusqu'à ce que la machine soit remplacée.
- Lire les pages par des commandes `curl` serait une moisson par script, interdite par le brief : non fait.
- Donc : une session NEUVE démarrée maintenant (dans « Default » ouvert, ou dans « Research open web ») devrait pouvoir
  lire les pages. Cette session-ci pourra aussi reprendre à l'étape 3 si sa machine est remplacée (reprise après une
  longue inactivité) : refaire alors l'essai des deux pages avant tout.
- Lu depuis : `inventaire-documents.md` en entier. Toujours 0 tour, 0 page de recherche lue.

## Nouvel essai demandé par le poste, 01/01/2027 à 15:12 UTC — toujours bloquée
- Lecteur de pages, session principale, un essai par page :
  `getaddrinfo ENOTFOUND www.odoo.com` et `getaddrinfo ENOTFOUND docs.paperless-ngx.com`.
- Même essai par un sous-agent `sonnet` neuf, lecteur de pages seul : les deux mêmes erreurs, mot pour mot.
- Résolution de noms de la machine (`getent hosts www.odoo.com`) : aucune réponse. L'environnement, lui, est bien « sans restriction ».
- Les sessions Tâches et Rôles se disent débloquées dans le même environnement : ce n'est pas le cas de cette machine-ci.
  Cause non établie (leur machine a pu être remplacée, ou elles lisent autrement) ; non vérifiable d'ici.
- Toujours 0 tour, 0 page de recherche lue, rien tiré de résumés ni de mémoire. La session s'arrête ; le poste reprend ce module.
