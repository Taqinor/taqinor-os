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
