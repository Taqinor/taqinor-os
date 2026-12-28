# Critique adverse, D-CHL5-101 (photo d'intervention et mémo vocal à la corbeille)

Diff lu : `git diff 154e4db2b7 eea6e72835 -- backend/`. Chemins relatifs à `backend/django_core/`.

Méthode : lecture du code, puis scénarios joués par l'API Django sur une base SQLite en mémoire
(`fin3/verif/scen.py`, `scen_roles.py`, `scen_droits.py` ; sorties `out3.txt`, `out4.txt`, `out5.txt`).
`weasyprint` y est simulé, le téléchargement du stockage aussi, et les tables viennent des modèles (pas des migrations).
Ni Docker, ni suite de tests, ni PostgreSQL. Aucun fichier du dépôt modifié.

Compte : 2 CORRECTNESS, 2 À VÉRIFIER, 4 OPTIONNEL.

## CORRECTNESS

### C1. Restaurer une photo dont l'intervention a été supprimée : succès annoncé, photo nulle part
- Où : `apps/installations/pieces_retirees.py:165-179` (`restaurer_piece`) et `:182` (`noter_restauration`).
- Cause : la marque tient au CHANTIER et à la pièce, pas à l'intervention ; elle survit donc à la suppression de l'intervention. `restaurer_piece` ne vérifie pas que l'intervention (`attachment.object_id`) existe encore.
- Chemin : `supprimer-photo` (204), `DELETE interventions/<id>/` (204), puis `POST trash/corbeille/<id>/restaurer/`.
- Exécuté (`out3.txt`, cas A) : `restaurer installations.piecechantierretiree toit.jpg 200 True` ; le fil du chantier dit « Photo restaurée depuis la corbeille : toit.jpg » ; `GET interventions/<id>/` rend 404.
- Effet : la fiche affirme un retour qui n'a pas eu lieu. L'entrée est fermée, donc plus de seconde tentative. La pièce ne reste lisible que par l'écran général des pièces jointes (Directeur, Administrateur).
- Contraste : le mémo dans le même cas rend `restaure: False`, sans ligne au fil.
- Portée : le défaut existait déjà par `DELETE records/attachments/<id>/` ; ce diff l'étend au geste ordinaire `supprimer-photo`.

### C2. Une pièce à la corbeille redevient lisible quand l'intervention ou le chantier est supprimé
- Où : `apps/installations/pieces_retirees.py:24-31` (`sans_pieces_retirees`) ne connaît que la ligne `VoiceMemo` et la marque. Or `VoiceMemo.intervention` est en CASCADE (`models_field.py:411-414`) et `PieceChantierRetiree.installation` aussi (`models_piece_retiree.py:16-19`). `views/intervention.py:608` (`perform_destroy`) ne traite pas les pièces jointes.
- Exécuté (`out4.txt`), `GET records/attachments/<id>/download/` par le Directeur ou l'Administrateur :
  - son du mémo : 404 à la corbeille, puis 200 après suppression de l'intervention, ou du chantier ;
  - photo : 404 à la corbeille, puis 200 après suppression du chantier (404 si seule l'intervention part).
  - Les deux reviennent aussi dans `records/attachments/all/` (`out3.txt`).
- Avant ce diff, son et photo étaient détruits au retrait : ils ne pouvaient pas réapparaître.
- Limite : aucune fuite de droit. Les 11 autres profils internes essayés reçoivent 404 avant comme après. La restauration n'est plus possible (`restaure: False`).

## À VÉRIFIER

- V1. `apps/installations/prise_en_main.py:138` (`_lire_photo`) compte encore une photo mise à la corbeille : `PhotoChecklistMeta` n'est plus supprimée avec la pièce. Exécuté (`out3.txt`, cas C) : geste « Prendre les photos » fait avant ET après le retrait. Avant ce diff la fiche partait en CASCADE (lu, non rejoué). À trancher : le geste reste-t-il acquis ?
- V2. `supprimer-photo` ou `DELETE attachments/` appliqué à la pièce AUDIO d'un mémo : `_detacher` met `VoiceMemo.audio` à vide, et `selectors_sons.cles_des_sons_reserves` ne reconnaît plus une copie GED de ce son. Lu, non joué ; l'ancienne suppression vidait déjà ce lien, donc sans doute antérieur.

## OPTIONNEL

- O1. Retrait et ligne au journal de l'intervention ne sont pas dans la même transaction ; deux retraits simultanés écrivent deux lignes (`views/intervention.py`, `supprimer_photo` / `supprimer_memo`).
- O2. `trash/services.py::restaurer` ne verrouille pas l'entrée : deux restaurations simultanées peuvent écrire deux lignes au fil.
- O3. Retrait par `DELETE records/attachments/` : ligne au seul fil du chantier, alors que la restauration écrit aussi au journal de l'intervention.
- O4. Une fois l'intervention supprimée, l'entrée de corbeille du mémo reste proposée ; la restaurer rend 200 `restaure: False`.

## Points sans défaut trouvé

1. Lecteurs du mémo : `VoiceMemo` n'est lu que dans `apps/installations`, par `interv.voice_memos` ou `VoiceMemo.objects` (filtrés), hors les `all_objects` voulus (sons réservés, exclusion, restauration). Aucun PDF, page publique, export ni tâche Celery trouvé (grep py et html hors tests). Son à la corbeille : 404 pour tous (joué). Import GED : pièce à la corbeille ou cible disparue sautée.
2. Destruction. Fait : la purge à 30 jours (`trash/services.py:155-183`) supprime l'entrée de corbeille seulement. `VoiceMemo`, `PieceChantierRetiree`, `Attachment` et le fichier restent ; aucune cascade sur `Attachment`. Ils ne sont plus restaurables par l'écran. Seule la suppression de l'intervention ou du chantier efface la ligne `VoiceMemo` (transcription comprise), et celle du chantier la marque.
3. Sociétés : les deux restaurateurs filtrent par `element.company`. Joué : le Directeur d'une autre société voit 0 entrée et reçoit 404.
4. Droits : 403 du mémo réservé conservé (joué) ; 409 sans motif, photo d'un document signé et passe-outre conservés (lu). Restaurent (joué) : Directeur, Administrateur, Responsable, Technicien responsable, Commercial responsable ; 403 pour les autres. Admin Ventes : 403. La réponse ne rend ni texte ni son.
5. Montants (joué) : le Technicien lit « texte : « Remise [montant réservé au bureau]. » » et « facture [montant réservé au bureau].jpg ». Aucun montant dans la corbeille ni au fil du chantier.
6. Restauration : seconde fois 409 ; lien repris seulement où la place est vide ; identifiants de liens venant du retrait lui-même, jamais du corps (lu). Contrainte unique d'une marque en vigueur respectée (lu).
7. Migration 0154 : additive (4 AddField), identique au modèle champ par champ. `MigrationAutodetector` exécuté hors base : aucun écart pour `installations`, feuille unique 0154, aucun conflit. La commande `makemigrations --check` elle-même n'a pas pu tourner (weasyprint absent). Des écarts sont sortis pour les apps `authentication`, `auth`, `admin`, `contenttypes`, `sessions`, hors diff, cause non cherchée.

Tests modifiés : relus dans le diff. Les assertions de destruction sont remplacées par celles de la conservation (conforme à la décision) ; aucun test affaibli vu. Je ne les ai pas exécutés.

## Non couvert
PostgreSQL réel, application de 0154, concurrence, frontend, suite de tests.
