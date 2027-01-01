# Recherche Notifications — BLOQUÉE (01/01/2027)

La session cloud chargée de la recherche du module Notifications ne peut ouvrir AUCUNE page web. Aucune recherche n'a
donc été faite : ni lane, ni tour, ni synthèse. Rien n'a été écrit à partir de résumés de moteur ou de mémoire.

## Ce qui a été essayé (01/01/2027)
| Essai | Résultat |
|---|---|
| Ouverture de `https://www.nngroup.com/articles/push-notification/` (outil de lecture de page) | refusé : hôte hors du réseau autorisé de la session |
| Ouverture de `https://linear.app/docs/inbox` (outil de lecture de page) | refusé : même raison |
| Même essai en ligne de commande sur ces deux pages, plus `en.wikipedia.org` et `docs.github.com` | quatre refus du proxy (403, « this session's network settings don't allow this host ») |
| Recherche web (moteur) | fonctionne, mais ne rend que des résumés : interdit comme seule source par le brief |

## Cause
La session tourne dans l'environnement cloud « Default », dont le réseau est limité à quatre hôtes
(`*.wikimedia.org`, `www.focusproject.ma`, `taqinor.ma`, `www.taqinor.ma`) plus les registres de paquets.
Un environnement à réseau ouvert existe sur le compte (« Research open web »), mais une session déjà lancée ne peut pas
y être déplacée : il faut y DÉMARRER la session.

## Pour débloquer (un geste de Reda, au choix)
1. Relancer cette recherche dans une session démarrée sur l'environnement « Research open web » (réseau ouvert), avec le
   même message de tâche ; ou
2. ouvrir le réseau de l'environnement « Default » dans les réglages des environnements cloud, puis redire à cette session
   de reprendre.

## État du dépôt
- Branche partie de `origin/l5-pp/notes`. Seul ce fichier a été ajouté.
- Lu avant l'arrêt : `brief-recherche.md` (sous-questions `N-fonctions`, `N-facilite-beaute`, `N-voix`), `ETAT.md`.
  `inventaire-notifications.md` n'existe pas sur `l5-pp/notes`.
- La session du Portail client a poussé le même constat (`portail-BLOQUE.md` sur `origin/l5-pp/recherche-portail`) ; les autres
  sessions de recherche n'ont pas été vérifiées.
