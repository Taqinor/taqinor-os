# Prompt de la session suivante — Chantiers L5, lot 2 (à coller tel quel)

go L5 — module Chantiers, lot 2. Lis d'abord `docs/audits/l5-chantiers/ETAT.md` (point de reprise du lot 1), puis
`contrat-de-sortie.md` (§4 journal), `lot1/GEL-K10.md` et le groupe « Lot 2 : écarts restants » de
`docs/plans/PLAN_AUDIT_CHANTIERS.md`. La maquette de `docs/audits/l5-chantiers/maquettes/` fait foi (Reda, 19/12).
Le lot 1 a construit les dix écrans ; ne les reconstruis pas, rapproche-les.

Ce lot, dans cet ordre :
1. Repères : `git fetch`, quota hebdomadaire (s'il est lisible), dernière CI de `dev-l5-chantiers-lot1`. Lance la
   pile locale sans Docker (Postgres 16 + pgvector) en tâche de fond dès le début : les migrations à froid prennent
   environ 2 h 40.
2. **CI verte** sur `dev-l5-chantiers-lot1` : rouges listés dans `ETAT.md` (paramètre `?message=` du lien WhatsApp
   absent du schéma OpenAPI, duplicata littéral, vitest `useStatutConfig.test.jsx`, fumée e2e des 22 routes
   installations). Travaille sur une branche `dev-*` (une branche `claude/*` n'a qu'une CI légère).
3. **Fusion du lot 1 dans `main`** par une PR, une fois la CI verte et le gel K10 vert.
4. **Rejeux d'acceptation P1 à P7** sur la pile de revue, en vrai, jamais fabriqués : P1 fiche v2 en Directeur ;
   P2 droits ; P3 Aujourd'hui / Matériel / Planning ; P4 téléphone du technicien ; P5 page publique de suivi ;
   P6 Réception ; P7 refus d'un changement d'étape dit en clair. Puis `python3 scripts/check_acceptation.py`.
5. **Écarts du lot 2**, lanes légères, au plus 5 tâches par agent : données d'abord (ACHT1410, 1413, 1414, 1416,
   1421, 1423, 1424), puis fidélité (ACHT1342, ACHT1400-1408) ; transverse : ACHT1990-1993 de
   `PLAN_AUDIT_TRANSVERSE.md`. Preuve d'un écran : capture à la taille de la maquette, variante « serveur réel »
   en plus de l'exemple complet, verdict d'un relecteur neuf.
6. Critique adverse du diff serveur avant la fusion du lot 2 (au lot 1 elle a trouvé 2 bloquants).

Règles propres à cette campagne : rien n'est supprimé ; les 48 comportements figés et le gel K10 tiennent ; le
Directeur n'est jamais bloqué ; un chiffre sans donnée dit « à renseigner ». Décisions : D-CHL5-1 à 17 de
`docs/audits/decisions.yml` sont ouvertes ; 6 à 14 portent un défaut pris par l'orchestrateur, à faire confirmer par
Reda ; les tâches GATED (ACHT1900-1908) attendent sa réponse. Au plus 8 agents à la fois sur 4 cœurs avec un
navigateur. Les claims de plan sont refusés depuis le cloud : les noter dans `ETAT.md`.
