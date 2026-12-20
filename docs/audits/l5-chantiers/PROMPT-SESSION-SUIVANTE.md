# Prompt de la session suivante — Chantiers L5, lot 2 (à coller tel quel)

go L5 — module Chantiers, lot 2. Le lot 1 et ses suites sont sur `main` (PR #1683, #1693, #1694, #1696, 19-20/12/2026) :
ne refais ni la recherche, ni l'inventaire, ni les dix écrans — rapproche-les de la maquette. Lis d'abord, dans cet
ordre : `docs/audits/l5-chantiers/ETAT.md` (point de reprise, dont la section « Après le lot 1 »),
`contrat-de-sortie.md` (§4 journal), `lot1/GEL-K10.md`, `lot1/BRIEF-COMMUN.md`, `lot1/BRIEF-ECRANS.md`,
`lot1/BRIEF-RELECTEUR.md`, puis le groupe ACHT ouvert de `docs/plans/PLAN_AUDIT_CHANTIERS.md`. La maquette de
`docs/audits/l5-chantiers/maquettes/` fait foi (Reda, 19/12).

État au départ : 9 écrans jugés PROCHE, « Ma journée » ÉLOIGNÉ, aucun FIDÈLE (tour 2 de relecteurs neufs, sur API
simulée). P1 à P7 passés en direct sur une vraie pile (enregistrements `docs/audits/acceptation/ACHT/2026-12-19-*`).
Vérifie d'abord si Reda a déployé (`scripts/deploy-prod.ps1` est son geste) : le dire dans le premier rapport.

Ce lot, dans cet ordre, UNE fusion à la fin :
1. Repères : `git fetch`, quota hebdomadaire (s'il est lisible), claims des plans (`scripts/plan_claims.py`).
   Travaille sur une branche `dev-*` (une branche `claude/*` n'a qu'une CI légère). Monte la pile de revue dès le
   début (sur un poste : Docker ; dans le cloud : Postgres 16 + pgvector sans Docker, migrations à froid ≈ 2 h 40,
   et `moto_server` sur le port 9000 à la place du stockage de fichiers).
2. Données d'abord (une lane par groupe, au plus 5 tâches) : ACHT1410, 1413, 1414, 1416, 1421, 1423, 1424, 1425
   (un seul verdict « prêt à poser »), 1430 (nom d'équipe, « Sans équipe », identifiant au lieu d'un nom), 1431
   (date de pose stockée deux fois).
3. Fidélité ensuite : ACHT1341, 1342, 1400 à 1408, « Ma journée » en premier. Preuve d'un écran : capture à la
   taille de la maquette posée à côté, sur la pile RÉELLE (pas seulement l'API simulée : elle a masqué des clés non
   servies au lot 1), verdict FIDÈLE / PROCHE / ÉLOIGNÉ / ABSENT d'un relecteur neuf.
4. Restes vus aux rejeux du 19-20/12, à écrire en tâches v3 puis à construire (liste dans `ETAT.md`, section
   « Après le lot 1 ») : vue « Par étape » illisible à 390 px et qui dit encore au technicien de glisser ; bouton
   « Ajouter » d'une réserve hors écran à 390 px ; « Livré le » vide après une signature à distance ; deux cartes
   « Livraison du matériel » de même référence ; « Pas de chantier aujourd'hui » pour un technicien rentré au dépôt ;
   nom du client inversé selon l'écran ; trois appels SAV refusés à Admin Ventes sur une fiche ; à vérifier : quelle
   version le bureau voit comme signée après régénération puis signature sur place.
5. Transverse et autres plans : ACHT1990 à 1993 (`PLAN_AUDIT_TRANSVERSE.md`), ACHT1433 (`PLAN_AUDIT_DOCUMENTS.md`),
   ACHT1434 (`PLAN_AUDIT_SECURITE.md`), test instable `frontend/src/features/calepinage/atelier/PoseReelle.test.jsx`.
6. Avant la fusion : critique adverse du diff serveur (au lot 1 elle a trouvé 2 bloquants), rejeu en direct P1 à P7
   + les cinq profils (Directeur, Responsable, Technicien, Commercial, Admin Ventes) par un relecteur neuf,
   enregistrement d'acceptation écrit par l'orchestrateur, jamais par une lane, puis `scripts/check_acceptation.py`.

Règles propres à cette campagne : rien n'est supprimé ; les 48 comportements figés et le gel K10
(`backend/django_core/apps/installations/test_gel_l5_chantiers.py`, jamais modifié) tiennent ; le Directeur n'est
jamais bloqué ; un chiffre sans donnée dit « à renseigner » ; aucun prix de vente pour un profil sans le droit
(figé n° 13), aucun prix d'achat nulle part. Décisions de Reda du 19/12, à ne pas défaire : le Technicien remplit les
cases, ne modifie ni n'annule (D-CHL5-19, garde `FicheReserveeAuBureau`) ; Commercial et Commercial responsable
lisent l'état seulement, Admin Ventes garde tout (D-CHL5-20) ; bon de livraison et PV en version sans montant pour
le technicien, contrat et quitus fermés (D-CHL5-18). Restent à faire confirmer par Reda : D-CHL5-6 à 14 (défauts pris
par l'orchestrateur) ; les tâches GATED (ACHT1428, ACHT1900-1908) attendent sa réponse. Gestes laissés ouverts au
technicien par prudence, à lui demander : note de chantier, créer / modifier / annuler une intervention, supprimer
un relevé, interventions standard, réserver du stock, dossier de remise.

Pièges du lot 1 : une garde d'accès posée dans `get_permissions` casse le garde AUD421 (la poser dans
`check_permissions`) ; un champ nommé `*montant*` entre au registre mono-devise (`check_money_monodevise.py
--write`) ; chaque poussée annule la CI en cours (attendre la fin d'un passage avant de pousser la correction
suivante) ; deux PR qui touchent `docs/CODEMAP.md` se retirent l'une l'autre de la file (une seule PR par lot). Lanes
légères (`lane-legere`, `relecteur-leger`, `verificateur-leger`), `model:` explicite, au plus 8 agents à la fois sur
4 cœurs avec un navigateur. Aucun déploiement. À la fin : `ETAT.md` à jour, fusion par la file, rapport à Reda en
langage simple.
