# Critique PR 3 : Portail client et Documents

Dépôt lu : `C:\dev\taqinor-os\.claude\worktrees\l5pp-pr3`, `git diff origin/main...HEAD`. Tête à la fin de la lecture : f519252756 (ce dernier commit ne touche que des défauts de colonnes en migration). Lecture seule.

## Constats

### C1. Bloque le merge. DT-08 : la restauration depuis la corbeille commune ne restaure rien et annonce le contraire

- Où : `backend/django_core/apps/calepinage/services/archivage.py:319` (`restaurateur_piece_jointe`), enregistré pour la clé `records.attachment` dans `apps/calepinage/apps.py:79`.
- Cause : DT-08 fait de `Attachment` un `SoftDeleteModel`. Ce restaurateur lit `Attachment.objects` (pièces en place seulement), rend `None` pour la pièce d'un lead ou d'un client, et n'appelle jamais `restore()`. Il passe avant le repli générique.
- Preuve exécutée (`django.setup()`, sans base) : `restaurateur('records.attachment')` rend `apps.calepinage.services.archivage.restaurateur_piece_jointe` ; `str(Attachment.objects.filter(pk=1).query)` contient `NOT "records_attachment"."is_deleted"`.
- Scénario : un administrateur retire une CIN d'un lead, laisse passer les 10 secondes d'« Annuler », puis clique « Restaurer » dans `/parametres/corbeille`. L'écran dit « Élément restauré. » (`frontend/src/pages/parametres/CorbeillePage.jsx:88-90`, le champ `restaure: false` n'est pas lu). La pièce ne revient pas. L'entrée est fermée, donc elle quitte la corbeille et `purger_expires` ne l'efface jamais. Plus aucun écran ne permet de la reprendre.
- Le test ne le voit pas : `records/tests_targets.py::CorbeilleDesPiecesTests` restaure seulement par `/records/attachments/{id}/restaurer/`.
- Correctif minimal : `Attachment.all_objects` dans ce restaurateur, puis `if piece is not None and piece.is_deleted: piece.restore()`. Ajouter le test par `POST /api/django/trash/corbeille/{id}/restaurer/`, qui doit échouer sans le correctif.

### C2. À corriger vite. DT-07 / D-PP-14 : les factures de vente routées avant le 2026-12-21 se suppriment définitivement

- Où : `backend/django_core/apps/ged/pieces_comptables.py:41-45` (`nature`).
- Cause : la garde ne reconnaît une vente que par `custom_data.routage_source`. Les documents routés avant ACHT1433 (33cf4d5c11) n'ont que `routage_reference`. `ged/selectors.py:85-89` et `:180-182` les traitent explicitement comme des pièces de vente.
- Scénario : un PDF de facture routé avant cette date, sans type ni lien, est mis à la corbeille puis purgé : aucun 409 ni trace de passe-outre. Le PDF de la facture côté ventes n'est pas touché. Le cas n'existe que si un routage documentaire était configuré.
- Correctif minimal : dans `nature`, si `routage_reference` est présent et `routage_source` absent, rendre « une pièce de vente ». Ajouter un test avec un tel document.

### C3. À corriger vite. DT-08 / loi 09-08 : la corbeille garde le nom d'un lead anonymisé

- Où : `apps/records/corbeille_pieces.py:43-45` (libellé `fichier · str(lead)`) et `apps/trash/services.py:68-78` (`caviarder_lead_anonymise` ne traite que le type `crm.lead`).
- Scénario : une pièce est retirée d'un lead, puis le lead est anonymisé. L'entrée « Pièce jointe » et son `DeletionRecord.label` montrent encore nom, prénom et nom de fichier à la direction jusqu'à la purge à 30 jours.
- Correctif minimal : caviarder aussi les entrées `records.attachment` dont la pièce (`Attachment.all_objects`) est rattachée à ce lead.

### C4. Peut attendre. PT-18 : la tâche d'un chantier annulé demande un geste refusé

- Où : `apps/installations/demande_lien.py:21-22` (`NOTE_TACHE`) et `:45` (un chantier ou une intervention annulés créent aussi la tâche).
- Scénario : le bureau lit « Générer le lien de suivi » sur un chantier annulé ; l'action répond 409.
- Correctif minimal : texte de tâche distinct pour le cas annulé.

## Verdicts par tâche

| Tâches | Verdict |
|---|---|
| PT-01, 02, 03 | ok par lecture du code ; rendu à 360, 390 et 1440 px non mesuré |
| PT-04, 05, 06, 07, 08, 09, 15, 20, 21, 22 | ok |
| PT-18 | partiel : lien de suivi fait ; lien de paiement non fait (déclaré par la session) |
| DT-02, 03, 04, 05, 06, 09, 10, 12, 13, 14, 16, 17, 18, 19, 20, 21, 22, 23, 24, 41 | ok |
| DT-15 | ok, vérifié dans Edge headless (PDF en iframe avec CSP `sandbox`) ; Chrome non essayé |
| DT-07 | partiel (C2) |
| DT-08 | partiel (C1, C3) : « Annuler » marche, la corbeille commune non |

Total : 34 ok, 3 partiel, 0 non-fait, 0 faux.

D-PP : D-PP-13 respectée (menu à trois entrées, toutes les anciennes routes restent déclarées avec leurs rôles) ; D-PP-15 couverte (`ged/armoires.py::NOMS_TENUS`) ; D-PP-9 : « dossier complet » est lu comme chantier clôturé et dossier 82-21 ni « à déposer » ni « déposé » (interprétation de la session).

Tests affaiblis : aucun trouvé dans les fichiers modifiés relus (les assertions changées suivent un changement de comportement ou de libellé).

## Non lu / non exécuté

- Aucun test backend ni vitest exécuté (pas de PostgreSQL local, Docker exclu). « Le test échoue sans le correctif » est jugé par lecture.
- Autres références aux pièces jointes (`VisiteMedia`, `PhotoSite`, gabarits calepinage, modèles installations) : pas vérifié si elles peuvent viser une pièce de lead retirée.
- Tâches NT et Rôles, et sécurité des jetons et permissions : hors surface (autres critiques).

## Facultatif

- `PATCH` d'un partage ou d'un dépôt accepte `expires_at: null` (lien sans fin) ; l'écran envoie toujours une date.
- `ged/selectors.py` (DT-22) : un rang nul se classe en tête en tri décroissant PostgreSQL.
- Invitation portail : « connectez-vous avec votre e-mail » est faux si l'identifiant a reçu un suffixe (e-mail déjà pris).
