# Lot 4, critique adversariale du diff SERVEUR (24/12/2026)

Diff lu : `git diff origin/dev-l5-chantiers-lot3...HEAD -- backend/`, tête `f29054d31d` (`dev-l5-chantiers-lot4`).
Méthode : lecture du code et des tests, `git`/`grep`/`sha256sum`. **Aucun test lancé** (ni Docker ni base) : « passerait »
veut dire « par trace du code ». Chemins relatifs à `backend/django_core/`.

## Verdicts
| Tâche | Verdict | Preuve |
|---|---|---|
| APOD10 | **PARTIEL** | Délégation faite : `apps/installations/services.py:17` (import, copie retirée), `apps/installations/views/stage_config.py:36`, `apps/documents/views_contrats.py:63`. Clause non tenue : voir D1. |
| APOD13 (serveur) | TENU | `apps/installations/views/installation.py:76` comparé au contrat `chantier_suppression_etapes.json` par `tests_aud304_suppression_chantier.py:109` (listes triées : un ajout d'un seul côté rougit). |
| APOD14 | TENU | `apps/installations/serializers_gel_cloture.py:52` (trois sources + actes fr/ar, partagés à l'ancien client, bornés à la société) et `:78` (phrase absente sans document ; équipe : 400 gardé). |
| APOD15 | TENU | `apps/installations/suppression_chantier.py:201` (effet) et `:247` (résiliation, même transaction, avant la suppression) ; `apps/monitoring/services.py:940-964` (ACTIF, société + chantier). |
| APOD16 | TENU | `apps/installations/serializers_gel_cloture.py:119` et `:151`, appelés par `views/installation.py:571` (dans l'`atomic`, le 409 défait tout le PATCH) et `:773` (avant toute écriture). |
| ACTR46 (clé serveur) | TENU | `apps/documents/views_contrats.py:533` sert `liens.DUREE_JOURS`. |
| ACTR47 (clé serveur) | TENU | `apps/documents/views_contrats.py:535`, `apps/documents/contrats/liens.py:132` ; rien n'est refusé (D-ACTR-12). |
| ACTR71 (clé serveur) | **PARTIEL** | Voir D2. |
| ACTR70, 72, 77 (serveur) | TENU, déjà présent | Clés déjà servies : `contrats/contenu.py:523` (`representant`), `exemple_409_chantier_annule` (`acte_contractuel.json:1585`), statut du détail rendu par le PATCH. L'écran n'est pas jugé ici. |

## Défauts
### D1 — APOD10 : l'Administrateur qui porte « Voir le journal » reste Directeur (ne pas cocher avant APOD1)
`core/passe_outre.py:53-67` lit toujours `journal_activite_voir`. Un Administrateur dont le rôle porte ce droit configure donc
encore les étapes, et rouvre encore un chantier clôturé (maintenant en passe-outre). C'est l'inverse de la clause « fini
quand ». Le droit `passe_outre_directeur` n'existe dans aucun code hors tests et migrations.
Le rapport `srv-directeur.md` le dit lui-même. Le test ajouté
(`tests_ch5_stage_config.py::test_la_regle_directeur_est_celle_de_passe_outre`) remplace la règle par `False` : il prouve la
délégation, pas la clause. Le cas « Administrateur refusé » reste à écrire avec APOD1.

### D2 — ACTR71 (et ACTR90) : un PDF non rangé reste un toast vert pour qui ne voit pas les prix de vente
`apps/documents/views_contrats.py:246-250` ne pose `avertissements_geste` que si `voit_montants(request.user)`.
- Qui : le profil sans `prix_vente_voir`/`ventes_voir`, autorisé à émettre et signer livraison et réception (D-CHL5-18 ;
  parcours couvert par `test_contrats_rendu.py:1125`).
- Effet : si le PDF ne peut être produit, rangé ou partagé, la réponse porte `avertissements_geste: []` ; l'écran
  (`frontend/.../contrats/outils.js::annoncerGeste`) affiche donc le succès.
- Contraire au contrat posé par ce lot (`acte_contractuel.json:1629` : « [] à la lecture et quand le geste n'a rien raté »)
  et à la clause d'ACTR90 (un `emettre/` dont le dépôt échoue rend la phrase).
- La raison du filtre (« les avertissements du dépôt citent des montants ») est fausse pour ces textes :
  `contrats/services.py::deposer_pdfs` et `::_deposer_langue` ne produisent que « n'a pas pu être produit / rangé /
  partagé », sans aucun chiffre. Les montants sont dans le résumé (`contrats/contenu.py:1729`), que `selectors.py:114`
  filtre à part.
- Correction : poser `avertissements_geste` hors de la condition de montants. Aucun test ne couvre ce profil.

Gravité : non bloquant pour les données (rien de faux n'est montré au client, aucune fuite), mais c'est l'échec silencieux que
la tâche devait supprimer.

## Les six points de recherche
1. **Non-Directeur qui passe** : aucun trouvé, sauf D1. L'en-tête seul ne suffit pas (`core/passe_outre.py:91`, en-tête ET
   `est_directeur`). `mise_en_service` et `avancer_etape` ne transmettent pas de motif de réouverture : le service refuse.
2. **Passe-outre sans ligne, ou geste sans en-tête** : aucun. `franchir` écrit la ligne ou lève le 409 marqué ; une seule
   ligne par réouverture. Sans motif : 409 non marqué (PATCH), 400 (`annuler/`).
3. **Société, suppression réelle, montants** : lectures GED, abonnements et oppositions bornées à la société. Aucun
   `delete()` ajouté. Aucun montant ni prix d'achat ajouté à une réponse.
4. **Tests** : aucun trouvé qui ne puisse pas rougir, aucun qui contredise le code. Vérifié en particulier :
   `test_opposition_d_une_autre_societe_ne_compte_pas` peut rougir, car le récepteur `apps/crm/receivers.py:758` pose
   l'empreinte dès la création du lead opposé. Limite : celui d'APOD10 (D1).
   Aucun autre test serveur ne rouvre ni n'annule un chantier clôturé en Directeur sans l'en-tête (grep
   `motif_reouverture`, `/annuler/`, `CLOTURE` dans installations et sav).
5. **Imports** : installations → `ged.selectors/services`, `monitoring.services`, `documents.contrats.services`,
   `documents.builders` (ce dernier déjà importé avant) ; documents → `crm.selectors` (`peut_contacter` y est ré-exporté,
   ligne 10). `core` n'importe aucune app. `lint-imports` non relancé.
6. **Gel** : le diff de `test_gel_l5_chantiers.py` tient en trois blocs : signature de `_patch`, en-tête sur
   `test_directeur_avec_motif_200_note_et_verrou_leve` et sur `test_reouverture_vers_n_importe_quel_rang`. Rien d'autre. Les
   cinq empreintes figées sont inchangées dans les blobs git (`git show HEAD:… | sha256sum`) ; `acte_contractuel.json`,
   modifié, n'en fait pas partie. Les autres tests de réouverture et de champs gelés passeraient. Dans cette copie Windows,
   `test_sha256_des_cinq_contrats` échouerait : les fichiers extraits ont des fins de ligne CRLF (vérifié sur `acte_public.json` :
   sans les CR, l'empreinte est celle attendue). Ce n'est pas un défaut du lot.

## Non vérifié
- Aucun test, linter ni garde relancé. Les tests ajoutés par le lot n'ont, d'après les rapports, pas été lancés non plus.
- `test_gel_l5_chantiers.py` : lu l. 1-340, 400-445 et 505-fin ; le reste par les noms seulement.
- Aucune preuve en direct (dialogue commun, portail, GED réelle). Côté écran, seuls `annoncerGeste` et quelques lignes lues.

## OPTIONNEL (hors défauts)
- `annuler/` n'est pas atomique (`views/installation.py:759-815`) : si une écriture suivante échoue, la ligne de journal reste.
- PATCH d'un champ gelé ET du statut : le premier 409 n'annonce que le champ gelé ; le même en-tête passe ensuite la
  réouverture sans que son effet ait été lu (les deux gestes sont bien au journal).
- Chantier clôturé ET annulé : le Directeur lit « Passer outre », puis reçoit un refus non marqué (rien d'écrit).
- Un abonnement SUSPENDU reste orphelin après suppression du chantier (la tâche ne vise que l'ACTIF).
- `client_oppose` lit le lead du devis, pas `Installation.lead` : un chantier rattaché à un lead sans l'être par son devis
  n'est couvert que par les empreintes.
- `ged/services.py:1068::find_document_by_source` rend le premier document par id, corbeille comprise : un premier dépôt mis à
  la corbeille masquerait le dépôt vivant dans l'effet d'APOD14.
