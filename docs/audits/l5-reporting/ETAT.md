# L5 Reporting — état du chantier (à lire EN PREMIER pour reprendre)

Dernière écriture : 01/01/2027 par la session cloud « L5 Reporting » · branche `l5-reporting/campagne`.
**Prochaine action unique** : voir « Reprendre ici ».

## Demande et cadre
- Demande de Reda (01/01/2027), relayée par la session du poste : campagne L5 pour que le module Reporting soit le
  meilleur sur trois axes jugés à part (fonctions, facilité, beauté) ; recherche web large, plusieurs tours, forums
  en français, anglais et arabe. Cette session cloud fait ce que la CI peut juger ; le poste garde les preuves à
  l'écran, la lecture de la prod, la revue des maquettes avec Reda et le lot unique de décisions.
- Régime : **EXISTANT** · L5 · `origin/main@6376250dd` — module `apps/reporting` servi (voir `inventaire/`), plan
  propriétaire `docs/plans/PLAN_AUDIT_ANALYSE.md` 231 cochées / 3 ouvertes (les 3 ouvertes sont du copilote).
  Les écrans refaits suivront le mode étrangleur (le neuf à côté de l'ancien) : décision à poser.
- Contrat de sortie : `contrat-de-sortie.md` (à écrire après la synthèse).
- Box mesurée : 4 cœurs, 15 Go (11 libres), 58 Go de disque ; pas de Docker, pas d'écran, pas de prod.

## Limites de cette session cloud (mesurées le 01/01/2027)
1. **Claims impossibles** : `scripts/plan_claims.py claim app:reporting` échoue ; le proxy git de la session refuse
   tout push sous `refs/plan-claims/*` (HTTP 403). Aucun contournement tenté. → **le poste prend les claims**
   `app:reporting` et `file:docs/plans/PLAN_AUDIT_ANALYSE.md` pour la campagne, s'il les veut tenues.
2. **Lecture de pages web impossible** : l'environnement « Default » de la session n'autorise que 4 hôtes ;
   `WebFetch` vers www.nngroup.com et www.odoo.com → « ENOTFOUND, hors des domaines autorisés ». La recherche
   (`WebSearch`) marche. Donc toute la recherche de cette session est marquée **« résumé seul »** : elle désigne les
   pages à lire, elle ne fonde aucune exigence à elle seule (`L5.md` § 3 bis). L'environnement « taqinor-os »
   (qui autorise odoo.com, nngroup.com, capterra.com…) existe mais la session ne peut pas y basculer (« résumé trop
   long pour l'écran d'accord »). → pour un tour « pages lues » : ouvrir la suite dans l'environnement « taqinor-os »,
   ou raccourcir sa liste d'hôtes, ou laisser le poste lire les pages marquées « à lire » dans `SYNTHESE.md`.
3. Pas d'écran : aucune preuve visuelle ici ; l'analyse de tâche est lue dans le code.

## Reprendre ici
- [x] Tour 0 : branche, briefs (`BRIEF-COMMUN.md`, `recherche/BRIEF-RECHERCHE.md`).
- [ ] Inventaire (5 lanes lancées : I1a serveur chiffres, I1b serveur reste, I2 écrans, I3 trois tâches, I4 parité
      ventes) → `inventaire.md`.
- [ ] Tri A-J (1 trieur lancé) → `tri.md`.
- [ ] Recherche tour 1 (10 lanes lancées, sonnet, 18 recherches chacune) → `recherche/T1-R*.md`.
- [ ] Recherche tour 2 (zones maigres) + contre-lecture par un agent neuf.
- [ ] `SYNTHESE.md`, `contrat-de-sortie.md`, `maquettes/`, `decisions-a-poser.md`.
- [ ] Construction des C / D et des exigences sans décision ni preuve à l'écran ; UNE PR pour la campagne.

## Attend le poste
(à remplir)

## Attend le fondateur
(à remplir)
