# Lot 5, lane « devis accepté et passe-outre » : rapport (26/12/2026)

Branche `lane/l5ch5-devis`, partie de `dev-l5-chantiers-lot5` 26d12012d4. Aucune PR, aucune fusion, aucun déploiement, aucune case cochée, ni docker ni base de test.

Les numéros de ligne des causes sont ceux de 26d12012d4, avant correction.

**Ce qui vaut pour les quatre défauts.** Les tests serveur sont écrits et relus ; ils n'ont PAS été joués (pas de base ici) et attendent la CI. Aucun écran n'a été rejoué sur le produit : la colonne « à l'écran » de chaque défaut dit quoi refaire.

## D4 : le motif du Directeur empêchait l'écran de dire « émise »

- **Cause.** `frontend/src/lib/passeOutre.js:111` (`ecrireDansCorps`) : « Émettre » part sans corps, axios pose alors le type « formulaire » ; le rejeu y ajoutait le motif sans changer ce type. `apps/facturation/views/facture_cycle.py:134` lisait le motif APRÈS l'émission : le serveur répondait 415 sur une facture déjà émise, avant d'écrire la trace.
- **Correctif.** 4f94d2cac1, puis 96475313b3 (rangement). Le motif part toujours en JSON, pour tous les gestes sans corps (émettre, remettre en brouillon, suppressions). Le serveur lit le motif avant d'émettre : un corps illisible refuse sans rien écrire. `core/passe_outre.py` (`tracer`) inscrit le motif pour tout geste, et l'archivage d'un lead signé, à l'unité ou en lot, le porte aussi.
- **Tests.** `frontend/src/providers/ConfirmProvider.alternative.test.jsx` (5 tests, 2 rouges avant, verts après). Serveur : `test_motif_ecrit_inscrit_au_journal`, `test_corps_illisible_refuse_sans_rien_emettre`, `test_tracer_inscrit_le_motif_du_corps_sans_que_l_appelant_y_pense`.
- **Pas couvert.** Les routes du calepinage refusent toute clé inconnue : le geste y est rejoué sans le motif, qui n'est donc pas au journal. Même doute, non vérifié, pour `etude-params` et `overrides`.
- **À l'écran.** Directeur, facture au brouillon sous son payé, « Émettre », « Passer outre », taper un motif : la facture passe à « Émise », et le Journal d'activité porte la ligne avec le motif.

## D3 : « Accepter » au bureau valait signature du client

- **Cause.** `apps/ventes/selectors_calepinage.py:1099` (`devis_est_signe`) lisait « une preuve d'acceptation existe » comme « le client a signé ». Or « Accepter » au bureau (`apps/ventes/views/devis_cycle.py:856`) en range une aussi, sans consentement du client (`apps/ventes/domain/cycle_vie.py:819`).
- **Correctif.** ac50a19b78, puis 4149dfee39 (forme). Seul un consentement en ligne du client compte (lien public, portail, avenant). Un devis accepté au bureau reste modifiable par le Directeur en passant outre. Un devis vraiment signé n'ouvre plus l'éditeur : son menu donne la raison à la place de « Éditer ».
- **Tests.** `DevisRowVersionRemplacee.test.jsx` (9 verts), `devisStatutsUnique.test.mjs` (4 verts). Serveur : `test_accepte_au_bureau_reste_modifiable_par_le_directeur`, `test_signe_par_le_client_le_dit_avant_l_editeur`, `test_acceptation_au_bureau_nommee_dans_les_dependances`.
- **Pas couvert.** Les acceptations au bureau enregistrées avant 05acead142 (ADVS19) ont pu être rangées avec un consentement : rien ne les distingue d'une vraie signature, elles restent fermées à tous.
- **À l'écran.** « Accepter » un devis envoyé, puis, en Directeur, « Éditer », changer une quantité, enregistrer, passer outre : l'enregistrement passe. Sur un devis signé par le lien client, le menu dit pourquoi il est fermé.

## D1 : « Modifié le … après acceptation » sans aucune modification

- **Cause.** `frontend/src/features/ventes/quote/hooks/usePersistanceDevis.js:797` (`handleSubmit`) envoyait toujours les lignes et l'étude, y compris un scénario que l'écran avait choisi par défaut. Le serveur (`replace-lines`, `etude-params`) ne comparait rien et datait le devis (`apps/ventes/domain/modifiabilite.py:1248`).
- **Correctif.** 00abf4984d. L'écran n'envoie rien et le dit : « Aucune modification à enregistrer : le devis reste tel quel. » Le serveur compare le contenu saisi avant et après : identique, il ne trace pas et ne date pas.
- **Tests.** `DevisGeneratorEditEnvoye.test.jsx`, groupe D1 (2 tests ; « sans changement » rouge avant, vert après). Serveur : `test_enregistrement_a_l_identique_aucune_trace`.
- **Pas couvert.** Une ligne ancienne sans rôle, réécrite par un appel direct à l'API, reçoit son rôle : ce changement est tracé une fois. Un devis déjà daté à tort garde sa mention.
- **À l'écran.** Directeur, devis accepté, « Éditer », « Enregistrer les modifications » sans rien toucher : le message s'affiche, et le PDF du client ne porte aucune mention.

## D10 : le jeton d'un lien client en entier au Journal

- **Cause.** `apps/audit/signals.py:83` (`_diff_from_snapshot`) recopie chaque champ modifié, dont celui du lien client de l'intervention. `apps/audit/redaction.py:18` (`CHAMPS_SECRETS`) ne couvrait que les mots de passe, la double authentification et les champs chiffrés. `apps/audit/serializers.py:73` (`get_detail`) affichait la valeur telle quelle.
- **Correctif.** 65dd7d8daf. Une seule règle, `core/jetons.py` : 4 caractères au plus.
  - À l'écriture : Journal d'activité, fils d'activité, journal des réglages, actions de l'assistant.
  - À la lecture des lignes déjà écrites : Journal, état à une date, export CSV de sécurité, administration, dossier de support, fils des leads, devis, factures et tickets, fil des e-mails, journal des réglages.
  - Le Journal dit « Lien client : créé », « remplacé » ou « supprimé ».
- **Tests.** `apps/audit/tests_asec8_caviardage.py` : les 4 tests de la règle, sans base, passent ici. Les 5 tests avec base (écriture, lecture, état à une date et administration, autres fils, e-mails) attendent la CI. Ils n'ont pas été joués sur l'ancien code.
- **Choix à connaître.**
  - Les lignes déjà en base ne sont pas réécrites, car le journal est chaîné par empreinte : elles sont coupées à la lecture. Le jeton entier reste donc en base et dans les sauvegardes. Un lien encore actif qui a été vu au Journal est à remplacer.
  - Le corps d'un e-mail est gardé tel qu'il est parti, et coupé à la lecture.
  - Dans une note écrite à la main, seuls nos propres liens publics sont coupés, pas un lien vers une carte ou un document extérieur.
- **Pas couvert.** Les fils de `apps/installations` (intervention, chantier, ordre d'assemblage) : l'autre lane y travaille. Il suffit d'ajouter `SansJetonMixin` (`core/jetons.py`) à leurs trois serializers. Le corps des messages WhatsApp journalisés n'est servi par aucune API et n'a pas été touché.
- **À l'écran.** Créer puis remplacer le lien client d'une intervention, ouvrir le Journal d'activité : la ligne ne montre aucun jeton entier, y compris sur les lignes d'avant.

## Gardes

| Garde | Résultat |
|---|---|
| flake8 et compilation des fichiers Python touchés, eslint des fichiers d'écran touchés | Verts |
| vitest (25 fichiers : passe-outre, éditeur de devis, ligne de devis) | 152 sur 152 |
| `check_test_placement`, `check_ownership`, `check_override_registry`, empreinte du CODEMAP, `lint-imports` (22 contrats) | Verts |
| `check_forme_code --base origin/main` | Un constat, hors de cette lane : `ReceptionChantier.test.jsx`, 2 001 lignes, +110, déjà dans le lot au point de départ |

## Vu en passant, non corrigé

- Dossier de support (`apps/adminops/views.py`) : la section du journal lit `created_at`, un champ que le journal n'a pas (`timestamp`). Elle est probablement toujours vide.
- Le Détail du Journal montre des dates de connexion brutes, au format machine.
