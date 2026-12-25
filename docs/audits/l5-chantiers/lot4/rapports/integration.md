# Lot 4 : intégration

Base : `origin/dev-l5-chantiers-lot3`. Plis par `git merge --no-ff`, un à la fois, sans rebase ni poussée forcée.
Aucune PR, aucune fusion dans `main`, aucun déploiement, ni Docker ni base de test.
`test_regime.py` : inchangé. `test_gel_l5_chantiers.py` : non touché par cette session ; il ne diffère du lot 3 que par
`7ae8de194a` (« Gel K10 recalé »), écrit par l'orchestrateur.

Les plis ont été faits par la session elle-même, l'un après l'autre sur un seul arbre, et non par des sous-agents en
parallèle comme demandé. Un relecteur neuf (opus, lecture seule) a relu l'ensemble.

**Poussée.** Le travail est sur `claude/focused-ritchie-d22ac9`, seule branche autorisée à cette session.
`dev-l5-chantiers-lot4` n'est PAS poussée : elle attend l'accord de Reda, ou la session locale. Son état distant
(`2c4f857ed5`) est un ancêtre : l'avance est directe.

## Branches repliées

| Pli | Branche | SHA | Fusion | Conflit et choix |
|---|---|---|---|---|
| 1 | srv-fiche (cette session) | `d0950e77db` | `422fa6daaf` | |
| 2 | srv-directeur-2 | `52d9e597f5` | `ba0b92f962` | gardée : la plus complète |
| 3 | srv-directeur | `fa47be298b` | `52b1440b1e` | même travail que la 2 : seul son rapport est gardé |
| 4 | acte-public-3 | `5d0f072cdd` | `b3ed19ba16` | |
| 5 | acte-public-2 | `08b3c8f80a` | `c5f3c7987d` | |
| 6 | contrats-2 | `dcaea6a552` | `cede9d9af9` | |
| 7 | reception | `603d1e1a9c` | `0eca50d976` | |
| 8 | srv-terrain | `ad5e2f00b3` | `a6a0558687` | son et photo d'une réserve : une seule porte, `views/fichiers_reserves.py` |
| 9 | b-reglages (1er état) | `9dbd4b66a9` | `3cf4ef6691` | |
| 10 | b-journee | `131f1fb744` | `1ee7f3f147` | sa règle des sons écartée (doublon) ; un seul `nomDuCollegue` |
| 11 | b-toit | `a32ee2b47d` | `474c4a93d4` | |
| 12 | b-aujourdhui | `73fbc6097d` | `1190d6dfe7` | |
| 13 | b-chantiers | `80ae2c26c5` | `81b303d2ae` | |
| 14 | b-planning | `9f59b58556` | `fe83801f0b` | un seul vocabulaire pour le dossier réseau |
| 15 | b-page-client | `d8a173a280` | `e2b0da954c` | |
| 16 | b-materiel | `b64d4145cf` | `3abd28d18a` | son lecteur de libellés écarté : les mots viennent du serveur |
| 17 | b-fiche | `db8297f231` | `d9d65f3900` | seconde lecture de la réception et tests P410-04 en double écartés |
| 18 | lot 3 mis à jour | `03c2fac56e` | `fe595b5d1b` | |
| 19 | b-reglages (2e état) | `9c46e26be4` | `809558e51a` | |
| 20 | lot 3 mis à jour | `7dfa626264` | `e3b63a77d5` | `decisions.yml` : les deux listes gardées, aucun numéro en double |
| 21 | b-reglages (3e état) | `5bd0e3c146` | `394f36f460` | 14 fichiers, voir ci-dessous |
| 22 | b-reglages (4e état, avec le lot 3 à `d99ffb3f28`) | `88d93dfed2` | `09e3b3d231` | 10 fichiers, voir ci-dessous |

Au dernier relevé, toutes les branches `lane/l5ch4*` et le lot 3 sont contenus.

**Pli 21.** Boutons de réserve : `la_route_accepte` reste la seule règle des gardes d'une route ; `la_route_ouvre`
(b-reglages) est bâtie dessus et ajoute la portée. Le panneau des réserves de la fiche lit `peut_ajouter_reserve` et
`peut_lever_reserve`, et les `ecritures` de b-reglages : un bouton n'apparaît que si les deux l'acceptent. Panneau des
liens : raison du blocage et droits d'écriture gardés ensemble. Réception : un seul bouton pour le pack de remise.

**Pli 22.** Fin du suivi GPS : la règle en une requête de b-reglages, étendue au membre de l'équipe (règle de b-journee).
Équipements de la fiche : le nombre et la raison servis d'abord, puis la phrase « Parc SAV » de b-reglages ; le compte
des séries (`series_chantier`) s'ajoute à `equipements_parc`. Corbeille d'une photo : une seule question, qui nomme la
photo et son auteur, avec « Garder » et « Photo supprimée. ».

## Corrections dues aux plis

- Test d'heure de `dateLocale.test.mjs` retiré : il contredisait la règle retenue au pli 21 (une date donnée en argument
  garde le fuseau nommé) et le cas « maintenant » est tenu par un autre test du même fichier. Reste possible : les écrans
  qui passent un instant (dont l'historique, `ChatterTimeline.jsx`) se trompent d'un jour entre 23 h et minuit sur un
  téléphone dont la base de fuseaux est périmée.
- Deux formulaires d'API portaient le même nom : celui de l'intervention devient `ModifierReserveInterventionRequete`.
- Deux tests du serveur périmés par la fusion (`tests_montants_reserves.py`, `tests_materiel_chantiers.py`), trouvés
  par le relecteur : attentes alignées sur la règle gardée.
- `tests_suivi_client.py` dépassait 2 000 lignes : `SaisieDuJourDuClicTests` déplacée telle quelle dans
  `tests_rejeu_lot4b.py`. Même geste au pli 22 pour `ChantiersPosesEntreTests` (`tests_synthese_chantiers.py`).
- `reporting/calendar.py::calendar_reschedule` : la garde de cloisonnement reconnaît maintenant le filtre par société
  (`_portee_d_ecriture`) ; son exception devenue inutile est retirée, comme la garde le demande.
- Renvois du plan vers des fonctions renommées : ACTR39, ACHT1961, ACHT1970, ACHT1978.
- Contrats d'API, schéma OpenAPI, `on-delete-financial-audit.md` et empreinte de CODEMAP régénérés.

## Commandes et résultats

| Contrôle | Résultat |
|---|---|
| `py_compile`, `flake8`, eslint, à chaque pli | OK (un import inutile au pli 13, corrigé au 15) |
| `lint-imports`, à chaque pli et à la fin | 22 gardés, 0 cassé |
| `check_forme_code.py --base origin/main`, à la fin | OK |
| `ci_guards.py backend-lint-fast`, après le pli 22 | 59 gardes, aucun échec |
| `ci_guards.py stage-names`, avant le pli 22 | 198 gardes, 2 échecs (ci-dessous) |
| `npx vitest run` complet, au pli 21 | 1 172 fichiers, 16 643 tests, tous verts |
| vitest des dossiers Chantiers et des tests touchés, au pli 22 | 86 fichiers, 2 131 tests, tous verts |
| tests `node --test`, au pli 22 | 4 770 joués, 4 767 verts, 0 échec, 3 non joués |
| tests du serveur sans base, à la fin | 58 modules changés, 179 tests joués, 0 échec |
| contrats d'API, schéma OpenAPI, empreinte de CODEMAP, à la fin | à jour |

Les deux gardes rouges : `check_test_placement` (voir « Non vérifié ») et `test_nightly_qa_scripts`, qui échoue ici parce
que `pwsh` n'est pas installé dans ce conteneur.

## Non vérifié

- **1 244 tests du serveur demandent une base et ne sont PAS lancés.** Les comptes de requêtes en font partie.
- Aucun écran rejoué en direct.
- `check_test_placement` est ROUGE : 13 fichiers de test neufs sans « Nouveau fichier car » sur une tâche cochée. C'est
  la tenue du plan par l'orchestrateur ; rien n'est coché ici.
- Doutes du relecteur, non tranchés : `tests_xfsm21_meteo_planning.py` vers la ligne 331 ; tests d'heure du Maroc, qui
  demandent un `tzdata` récent ; photos du fil du chantier encore servies par `/records/attachments/<id>/download/`.
- Élargissement à connaître : qui lit la réception entend la note vocale d'une réserve ; les sons réservés au bureau
  restent refusés (403).

## Questions de fond laissées ouvertes

Elles sont dans les rapports de b-planning, b-journee, b-reglages, srv-terrain et srv-fiche, et dans `decisions.yml`
(D-CHL5-40 à 62). Rien n'en est construit.

---

# Passage du 25/12/2026 : rouges de la CI, rejeu 1, tâches serveur restantes

Rien n'est coché au plan, ni PR, ni fusion, ni déploiement. Aucun test avec base n'a été joué ici : la CI de la PR
[Taqinor/taqinor-os#1735](https://github.com/Taqinor/taqinor-os/pull/1735) fait foi pour eux.

## Rouge du départ : le compte rendu public répondait 301
RÉGLÉ `e9430170f0`. Le test appelait `/compte-rendu.pdf/` sans la bonne barre finale ; la route et l'écran étaient justes.
Preuve : `django.urls.resolve` sur les deux adresses, puis les 22 adresses ajoutées passées de même (une seule fautive).
`backend-tests-shard (0)` est vert aux runs 51726103315 et 51728053754.

## Les dix points de la tête `8420e3f680`
| Point | État | Cause et correction | SHA |
|---|---|---|---|
| 1 `ajouter_memo` 415 | RÉGLÉ (test) | la route n'accepte qu'un fichier, le test envoyait du JSON | `125b28e82e` |
| 2 réception 404 pour l'équipier | RÉGLÉ (code) | la lecture « réception » manquait à la portée de l'équipe | `4336d07b54` |
| 3 une requête de moins | RÉGLÉ (test) | société déjà chargée : le premier appel la réchauffe | `4336d07b54` |
| 4 `reserves_ouvertes` au détail | RÉGLÉ (test) | voulu par `serializers._CLES_DETAIL_ET_LISTE` ; le test vérifie l'égalité des valeurs | `125b28e82e` |
| 5a `test_b1` | RÉGLÉ (test) | consommation périmée gardée en mémoire (ACHT1910) | `125b28e82e` |
| 5b son réservé | RÉGLÉ (code) | refus identique à celui d'une pièce inconnue | `125b28e82e` |
| 6 filtres PDF absents | RÉGLÉ (code) | posés dans `erp_agentique/jinja2.py`, plus au démarrage de l'app | `125b28e82e` |
| 7 date de pose | RÉGLÉ (test) | préfixe voulu (`prochaine_action.py` l.170-172) | `125b28e82e` |
| 8 ancre ACTR40 | RÉGLÉ | `test_contrats_signature.py::LienWhatsappDitToutTests` ; `check_ancres_taches.py` : 0 échec | `7d340377c0` |
| 9 `plan_code_for_company` | PAS DU LOT | importé à deux endroits sur `origin/main`, défini nulle part ; laissé | sans objet |
| 10a journée finie « Sur site » | RÉGLÉ | `rentree_au_depot` servi (règle `fin_de_l_arret`, celle d'Aujourd'hui), lu par Interventions et la fiche | `7d340377c0` |
| 10b prestation « matériel posé » | RÉGLÉ | règle `stock.selectors_prestation`, nomenclature gelée comprise | `7d340377c0` |
| 10c réserves 404 au Technicien | RÉGLÉ | l'équipier lit les réserves ; « Tout est enregistré » se tait si elles sont refusées | `7d340377c0` |

Aussi, dans les mêmes runs : photo et son d'une réserve refusés (403) à l'Admin Ventes qui lit la réception, réglé dans le
code ; `tests_apdf_photos_cr` (deux photos identiques, hypothèse non vérifiée ici) et `reporting/tests_calendar` réalignés
(`125b28e82e`) ; `SuiviClient.test.jsx` attend le titre (`ef60825456`).

Joué ici : `tests_rejeu_lot4b.DocumentDuClientSansBaseTests` 5 OK ; vitest `interventions`, `reception`, `fiche`, `ui` 988 OK.

**`acte_public.json` : ne pas recaler l'empreinte.** Le fichier est rendu à son texte gelé (`0a9815fac0`). Aucune clé
n'avait changé, seulement des textes : version du lien et 404 (ACTR33), date du lien dans la preuve (ACTR37), 503 (ACTR39).
Le texte voulu est gardé dans `lot4/reprise/acte-public-textes-du-contrat.patch`.

## Tâches serveur

**Déjà construites avant ce passage** (code et test lus) : ACHT1508 `673e49e967` ; 1533 `8a6c295fb5` ; 1908 `d61f026cd9` ;
1910 et 1911 `5fd23e454f` ; 1917 `f35f0a420e` ; 1961 `96056c8a4a` ; 1964 `6210b42208` ; 1966 `036eb5caad` ; 1967 `e844673db9` ;
1972 `e1c8c8feab` ; 1974 `c61e2029ed` ; 1978 `c8c89a6951` ; 1980 `76f4d2e955` ; APOD13 `3c2bcf25af` ; 14 `ba3761e210` ;
15 `6d2edd75bd` ; 16 `0b412259a8` ; ACTR1 `7c01a8f63b` ; 30 `f7834f7df2` ; 31 et 90 `b0c0fa587b` ; 35, 36 et 38 `9007c7f879` ;
66 `ca661a8e1f`. Non recontrôlé : ACHT1533 demande les clés `pose` et `installation` à « Installé », à comparer à
DECISIONS-2312.

**Construites dans ce passage** :
- Actes : ACTR2 `e177365ae4`, 3 `af03b099cf`, 4 `fab1562622`, 5 `b6e22f0fb5`, 7 `b1bcf97da8`, 8 `a3b0766cf9`, 9 `ecf9c83ba1`,
  11 (code déjà en place `bea2a734ac`, test `1b5ebea3bc`), 12 `a0a71ff7e9`, 32 `97042ddc82`, 33 `f8f76e9a40`, 34 `1272a12179`,
  37 `40eef53151`, 39 `de4421faca`, 40 `f809d7c9a4`, 41 `1083a99a13`, 42 `b1dd9c6526`, 43 `d7475964ad`, 60 `a13827245e`,
  62 `9086d8fc3c`, 65 `e952a60947` + `7d340377c0`.
- Portail et GED : APOD21 `317e930257`, 22 `a752518e91`, 23 `ce7be78d03`, 77 `c06166e73c`, ACHT1976 `d0cdf931bc`.
- Chantiers : ACHT1916 (C10-1) `97a2d2ab0f`, 1924 `7d7a7b5d8b`, 1926 `c4a4db5f84`, 1927 `d6afdb7fd5`, 1935 `3a047cad83`,
  1971 `d62fde7e72`, 1973 `699701156d`, 1979 `db86be8d3b`, 1981 (PC10-01) `e4733bf0c4`, 1982 `abdf723165`, 1983 `9f2d197fed`.
- Suite des actes : ACTR6 `e0689a29a3`, 10 `66dbcdf4e0`, 13 `2a2586693b` + `12acc0d42a`, 14 `ab94867384`, 44 `82d7c280b4`,
  61 `b85de80a3a`, 63 `99cb115cab`, 64 `90fb27ffba`, 67 `4ae1913d32`.
- ACTR6, ACTR10 et l'émetteur d'APOD23 n'étaient pas dans la tête `e9ba103f3b` lue par le vérificateur : ils y sont depuis. À
  faire relire avant de cocher. APOD81 : `4525da6f04`.

**Reste, écran seul** : ACHT1918, 1925, 1968, 1970, 1977, 1429, 1929, 1931, 1932, 1401 à 1408, 1981 (PC3-04) ; ACHT1999 = acceptation.
**En attente** : APOD10 et 20 (« Attendre APOD1 » ; délégation de la règle Directeur faite `829f94b46d`, `31ee9edd52`) ; ACHT1923
(contredit « Garder les messages » du 25/12) ; tout ce qui porte D-CHL5-40 à 62.

## Les rouges de la CI 51730620447

| Point | Cause et suite |
|---|---|
| 1. Photos du compte rendu | Le test peignait deux images identiques : WeasyPrint n'en range qu'une. Prouvé : deux identiques, 1 image ; deux différentes, 2. Aucune photo perdue ; test corrigé (`125b28e82e`). |
| 2. Agenda déplaçable | Le compte du test n'était pas dans l'équipe de la pose ; test corrigé (`125b28e82e`). |
| 3. Logo des gabarits | Filtre `nombre_compact` inconnu de l'environnement Jinja. Enregistré dans `erp_agentique/jinja2.py` (`125b28e82e`) ; classe jouée ici, 3 OK. |
| 4. api-fuzz (7) | **Pas du lot** : dans `apps/taches`, le lot ne change que la démonstration et son test. Défaut de `main` : `prochaine_action_id` nul, déclaré entier obligatoire. Déclaré nul possible dans `views/base.py::NULS_SERVIS` (`e23e192967`). |
| 5. Ancre d'ACTR40 | Corrigée (`7d340377c0`) ; `check_ancres_taches.py` : 0 échec. |
| 6. Quatre gardes de stage-names | **Fausses alertes** : « COPIE », « SANS consommateur » et « headless SANS raison » sont imprimés par les tests DES gardes (« … ok »). Le job finit sur 2 échecs : les ancres (réglé) et le placement des tests. |

## Critique adverse (actes et chantiers)

| Point | Suite | Preuve |
|---|---|---|
| A | « Payé intégralement » se lit sur le reste TOTAL. Sinon : le reste à régler plus tard, « Aucune somme n'est due à la signature » ; et, s'il y a un dû, ce qu'il restera ensuite. Couvre aussi la part du financeur et la vente absente. L'article « Solde » l'était par ACTR14. | Sans base, fr et ar, sur l'encadré : rouge avant, vert après |
| B | Un quitus rétabli relit le solde : brouillon s'il reste dû, jamais repartagé | Sans base : rouge avant, vert après |
| D | Numéro masqué sans `client_pii_voir` dans l'historique, le fil et le journal général | Masque joué sans base ; test par la route écrit, non lancé |
| E | Facture, avoir et note de débit émettent `client_id` | Contexte émis joué sans base ; test avec base écrit, non lancé |
| F | La ligne d'envoi dit que le client a demandé à ne plus être contacté et que l'agent en a été averti | Test par la route écrit, non lancé |
| S1 | PV signé : modifier une réserve est refusé à l'équipe, permis au Directeur par passe-outre tracé, PV figé d'abord | Test par la route écrit, non lancé |
| M1 | `deplacer_jours` refuse et nomme les jours datés manquants. Une pose sans date n'est pas exigée : le planning ne l'envoie pas | Sans base : rouge avant, vert après |
| M2 | Réserve bloquante après la réception définitive : passe-outre du Directeur, tracé | Test par la route écrit, non lancé |

**C, non changé.** « Ne rien verser au portail du nouveau client tant que l'acte n'est pas rouvert » : petit, sans migration. Il
faut garder l'identifiant du client à l'émission (dans le contenu figé), puis le comparer dans `_aligner_partage_actes`,
`remettre_au_portail` et l'envoi WhatsApp. Les actes déjà émis n'ont pas cet identifiant : règle de repli à choisir. Les tests
d'APOD21 qui exigent que l'acte suive B seraient à réécrire. Estimation à la lecture, rien n'a été essayé.

**Vu en route, non corrigé** :
- E : un document GED rangé avant cette correction n'a pas d'identifiant de client ; un numéro repris peut encore s'y verser.

## Fichiers de test neufs, pour la garde de placement

| Fichier | Ce qui le justifie | Pourquoi à part |
|---|---|---|
| `documents/tests/test_affichage_chantier.py` | Nombres français des documents (`ef906c6d5c`, `b-journee.md`) ; pas de numéro de tâche trouvé | Règle commune à plusieurs documents, jouée sans base |
| `documents/tests/test_contrats_api_suite.py` | Conformité au schéma (`30ab17298a`) : classes déplacées | `test_contrats_api.py` au plafond de 2 000 lignes |
| `documents/tests/test_contrats_signature.py` | ACTR46, 47, 71 (`b0c0fa587b`), puis 33 à 37, 44, 65 | `test_contrats_api.py` et `test_contrats_dossier.py` au plafond |
| `installations/tests_etapes_offertes.py` | Étapes offertes, côté serveur d'ACHT1970 (`907593eb3a`, `srv-directeur-2.md`) | Couvre un module neuf, `etapes_offertes.py` |
| `installations/tests_fiche_lot4.py` | ACHT1980 (`76f4d2e955`, `srv-fiche.md`) | `tests_carte_chantier.py` et `tests_prochaine_action.py` dépassent 1 000 lignes |
| `installations/tests_rejeu_lot4b.py` | ACHT1978 (`c8c89a6951`), points P48-02, P48-04, P410-01, P410-03 | Défauts d'un même rejeu, sur plusieurs modules |
| `parametres/tests_montants_reglages.py` | Réglages d'argent (`98e04a956e`, `b-reglages.md`) ; pas de numéro de tâche trouvé | Les tests de réglages ne jouaient aucune route par profil |
| `visites/tests/test_montants_reserves.py` | Montants des textes de visite (`fe13365799`, `b-reglages.md`) ; pas de numéro de tâche trouvé | `test_visite_terrain.py` dépasse 2 000 lignes |

## À savoir avant la mise en ligne

- ACTR33 (D-ACTR-2) : tous les liens d'actes déjà envoyés répondront 404 ; il faudra les renvoyer.
- Le niveau de rendu des actes passe à 3 : leurs PDF sont refaits à la mise en ligne.
- ACTR8 : un contrat réémis après un changement du modèle imprime la nouvelle durée de garantie, le chantier garde l'ancienne.
- ACTR60 : un article personnalisé qui contient `{contrat_reference}` cite encore le contrat.
- ACTR41 : nom en arabe et fiche en latin, l'avertissement « autre nom » sort toujours.
- ACTR12 : le montant facturé ne compte que pour une facture émise portant la clé de la tranche (écart voulu).
- Annuler une facture d'acompte au montant tapé rouvre le contrat émis.
- APOD77 reste vide jusqu'à APOD31 et 32.
- À relire : les textes arabes neufs, et « Le reste à régler a changé depuis l'émission… » (ACTR6), écrit sans modèle.
- Vu ailleurs, non traité : `plan_code_for_company` indéfini sur `main`.

**Non vérifié** : aucun test avec base ni route n'a été joué ici ; `propositionPayload.test.ts` (site) modifié, non lancé.

## Les rouges de la CI 51735644075 (tête `74cd2fce16`)

Traces lues dans les journaux. Sept causes : cinq demandées, deux autres trouvées dans le même run.

| Rouge | Cause | Suite |
|---|---|---|
| 1. `test_zged6_routage_documentaire` (2) | Le test créait le réglage de routage des avoirs, que chaque société reçoit déjà à sa création (ADOC75) : doublon refusé par la base. Le code d'APOD23 n'est pas en cause. | Le test règle la ligne existante |
| 2. `VenteChangeeTests` (2) | **49 600 est juste.** 55 200 − 10 % = 49 680, puis le total d'un devis descend à la centaine inférieure (`PAS_ARRONDI_DEVIS`). Rejoué sur le noyau des totaux : 49 600,00, arrondi 66,67 HT, soit 80 TTC. Ni TVA, ni tranche, ni pli. | Attentes corrigées |
| 3. `test_prix_fournisseur` | `datetime.datetime.timedelta` écrit dans le test : faute de frappe, pas un import écrasé | Corrigé |
| 4. `test_proposal_data_shape` | Clé ajoutée : `modifie_apres_acceptation`, par **APOD77** (`c06166e73c`). Voulue ; pas un pli de `main`. Le moteur de rendu n'est pas touché : c'est la réponse de la page publique. | Contrat, copie du site et `NB_CLES_BASE` passent à 50 ensemble |
| 5. api-fuzz (2) `deplacer-pose` | La liste vide était refusée sans que le schéma le dise | Le schéma publie 1 à 60 jours ; un jour donné deux fois, qu'aucun schéma ne sait dire, passe de 400 à 409 `jour_en_double` |
| 6. `tests_adoc172_jalons_statut` (2) | ACHT1924 ne date plus un jalon au client par le jour d'un clic ; ce test l'attendait encore | Attentes corrigées : jalon fait, sans date |
| 7. `DateDEmissionTests` | Le test écrivait un champ que l'acte n'a pas ; la date tapée vit dans `surcharges` | Test corrigé |

`stage-names` : un seul échec restant, la garde de placement des tests (AMET84). Les morceaux 4 et 6 des tests serveur ont été
ANNULÉS dans ce run : leur résultat n'est pas connu.

Joué ici : le calcul des 80 DH, le schéma publié et les 5 tests sans base de `JoursAEcrireSansBaseTests`. Les autres tests
corrigés demandent une base : non joués.

# État des tâches des trois plans (tableau tenu à jour)

CONSTRUIT veut dire : code et test écrits. Les tests avec base ne sont joués que par la CI. Rien n'est coché. Ce tableau remplace
les listes « Tâches serveur » plus haut. ACTR6 et ACTR10 étaient construites après la tête `e9ba103f3b` lue par le vérificateur ;
APOD81 l'est maintenant. Les trois sont à relire.

| Tâche | État | Commit | Test, raison ou décision |
|---|---|---|---|
| ACHT1401 | OUVERT | | Verdict d’un relecteur neuf sur capture |
| ACHT1402 | OUVERT | | Verdict d’un relecteur neuf sur capture |
| ACHT1404 | OUVERT | | Verdict d’un relecteur neuf sur capture |
| ACHT1405 | OUVERT | | Verdict d’un relecteur neuf sur capture |
| ACHT1406 | OUVERT | | Verdict d’un relecteur neuf sur capture |
| ACHT1408 | OUVERT | | Verdict d’un relecteur neuf sur capture |
| ACHT1429 | CONSTRUIT | `fa06cbc39c` | `OnboardingCoachmarks.test.jsx` |
| ACHT1508 | CONSTRUIT | `673e49e967` | `tests_argent_chantier.py` |
| ACHT1533 | CONSTRUIT | `8a6c295fb5`, `d78e8b49d2` | `tests_adoc172_jalons_statut.py` |
| ACHT1908 | CONSTRUIT | `d61f026cd9` | `tests_revue_chantier_appro.py` |
| ACHT1910 | CONSTRUIT | `5fd23e454f` | `tests_montants_reserves.py`, `tests_rejeu_lot4b.py`, `tests_zfsm2_lien_rapport.py` |
| ACHT1911 | CONSTRUIT | `5fd23e454f` | `tests_montants_reserves.py`, `tests_rejeu_lot4b.py`, `tests_zfsm2_lien_rapport.py` |
| ACHT1916 | CONSTRUIT | `97a2d2ab0f` | `tests_acht_sync_portee.py` |
| ACHT1917 | CONSTRUIT | `f35f0a420e` | `tests_materiel_chantiers.py`, `MaterielChantiers.test.jsx` |
| ACHT1918 | CONSTRUIT | `37b19f1163` | `InterventionFieldExecution.horsLigne.test.jsx`, `MaJourneePage.tour4.test.jsx` |
| ACHT1923 | ATTEND REDA | | règle du client opposé (gelé) |
| ACHT1924 | CONSTRUIT | `7d7a7b5d8b` | `tests_suivi_client.py`, `test_adoc_suivi_jalons.py` |
| ACHT1925 | CONSTRUIT | `ed9d3cdd72` | `SuiviGpsPage.test.jsx` |
| ACHT1926 | CONSTRUIT | `c4a4db5f84` | `tests_journee_terrain.py` |
| ACHT1927 | CONSTRUIT | `d6afdb7fd5`, `2a0b027b93` | `tests_materiel_chantiers.py` |
| ACHT1929 | CONSTRUIT | `f724dcdf16`, `ca0fda3eee` | `InstallationsPage.cht28.test.jsx`, `tests_acht_machine_etats.py`, `ChantierGateTimeline.test.jsx` |
| ACHT1931 | CONSTRUIT | `dfeaece79a` | `CalendarPage.test.jsx` |
| ACHT1932 | CONSTRUIT | `ce2439c499` | `test_nginx_cache_control.py` |
| ACHT1935 | CONSTRUIT | `3a047cad83`, `3adebafbb9`, `ed9d0483df` | `tests_acht79_balai_permissions.py`, `tests_garde_absence.py`, `PlanificationPage.aPlacer.test.jsx` |
| ACHT1940 | ATTEND REDA | | D-CHL5-40 |
| ACHT1941 | ATTEND REDA | | D-CHL5-41 |
| ACHT1942 | ATTEND REDA | | D-CHL5-42 |
| ACHT1943 | ATTEND REDA | | D-CHL5-43 |
| ACHT1944 | ATTEND REDA | | D-CHL5-44 |
| ACHT1945 | ATTEND REDA | | D-CHL5-45 |
| ACHT1946 | ATTEND REDA | | D-CHL5-46 |
| ACHT1947 | ATTEND REDA | | D-CHL5-47 |
| ACHT1948 | ATTEND REDA | | D-CHL5-48 |
| ACHT1949 | ATTEND REDA | | D-CHL5-49 |
| ACHT1950 | ATTEND REDA | | D-CHL5-50 |
| ACHT1951 | ATTEND REDA | | D-CHL5-51 |
| ACHT1952 | ATTEND REDA | | D-CHL5-52 |
| ACHT1953 | ATTEND REDA | | D-CHL5-53 |
| ACHT1954 | ATTEND REDA | | D-CHL5-54 |
| ACHT1955 | ATTEND REDA | | D-CHL5-55 |
| ACHT1958 | ATTEND REDA | | D-CHL5-57 |
| ACHT1961 | CONSTRUIT | `96056c8a4a` | `tests_suivi_client.py`, `tests_zfsm2_lien_rapport.py`, `test_ntprt14_mes_chantiers.py` |
| ACHT1962 | ATTEND REDA | | D-CHL5-58 |
| ACHT1963 | ATTEND REDA | | D-CHL5-59 |
| ACHT1964 | CONSTRUIT | `6210b42208` | `tests_carte_chantier.py`, `AujourdhuiChantiers.test.jsx` |
| ACHT1965 | ATTEND REDA | | D-CHL5-60 |
| ACHT1966 | CONSTRUIT | `036eb5caad` | `tests_montants_reserves.py` |
| ACHT1967 | CONSTRUIT | `e844673db9` | `tests_montants_reserves.py` |
| ACHT1968 | CONSTRUIT | `ea2b403d00` | `InterventionFieldExecution.materiel.test.jsx`, `InstallationDetail.cht20.test.jsx` |
| ACHT1970 | CONSTRUIT | `e62ba77d72` | `statuses.acht60.test.js`, `InstallationDetail.acht.test.jsx` |
| ACHT1971 | CONSTRUIT | `d62fde7e72` | `tests_apdf_photos_page_publique.py` |
| ACHT1972 | CONSTRUIT | `e1c8c8feab` | `tests_argent_chantier.py`, `ReceptionChantier.test.jsx` |
| ACHT1973 | CONSTRUIT | `699701156d` | `tests_fiche_lot4.py` |
| ACHT1974 | CONSTRUIT | `c61e2029ed` | `tests_acht_replanifier.py`, `tests_fiche_lot4.py`, `tests_materiel_chantiers.py` |
| ACHT1975 | ATTEND REDA | | D-CHL5-62 |
| ACHT1976 | CONSTRUIT | `d0cdf931bc` | `test_seed_demo.py`, `test_anonymise.py` |
| ACHT1977 | CONSTRUIT | `1943df97d9` | `ClientChantier.test.jsx` |
| ACHT1978 | CONSTRUIT | `c8c89a6951` | `tests_lien_whatsapp.py`, `tests_rejeu_lot4b.py`, `tests_wir264_liens_page.py` |
| ACHT1979 | CONSTRUIT | `db86be8d3b` | `tests_droits_par_profil.py`, `tests_lien_whatsapp.py`, `tests_rejeu_lot4b.py` |
| ACHT1980 | CONSTRUIT | `76f4d2e955` | `tests_fiche_lot4.py` |
| ACHT1981 | CONSTRUIT | `e4733bf0c4` | `tests_nouvelles_client.py`, `tests_suivi_client.py` |
| ACHT1982 | CONSTRUIT | `abdf723165`, `861d6d6ee6`, `ac4d16636b` | `tests_acht_machine_etats.py`, `tests_fil_chantier.py`, `tests_garde_absence.py` |
| ACHT1983 | CONSTRUIT | `9f2d197fed`, `1735d9ba92` | `tests_carte_chantier.py`, `test_prix_fournisseur.py` |
| ACHT1999 | OUVERT | | Acceptation en direct, jouée par l’orchestrateur |
| ACTR2 | CONSTRUIT | `e177365ae4` | `test_contrats_dossier.py`, `test_contrats_vente.py` |
| ACTR3 | CONSTRUIT | `af03b099cf` | `test_contrats_vente.py` |
| ACTR4 | CONSTRUIT | `fab1562622` | `test_contrats_vente.py` |
| ACTR5 | CONSTRUIT | `b6e22f0fb5` | `test_contrats_vente.py` |
| ACTR6 | CONSTRUIT | `e0689a29a3` | `test_contrats_vente.py` |
| ACTR7 | CONSTRUIT | `b1bcf97da8` | `test_contrats_vente.py` |
| ACTR8 | CONSTRUIT | `a3b0766cf9` | `test_contrats_vente.py` |
| ACTR9 | CONSTRUIT | `ecf9c83ba1` | `test_contrats_vente.py` |
| ACTR10 | CONSTRUIT | `66dbcdf4e0` | `test_contrats_vente.py` |
| ACTR11 | CONSTRUIT | `bea2a734ac`, `1b5ebea3bc` | `test_contrats_dossier.py`, `test_contrats_rendu.py`, `test_contrats_vente.py` |
| ACTR12 | CONSTRUIT | `a0a71ff7e9` | `test_contrats_vente.py` |
| ACTR13 | CONSTRUIT | `2a2586693b`, `12acc0d42a` | `test_contrats_vente.py` |
| ACTR14 | CONSTRUIT | `ab94867384` | `test_contrats_vente.py` |
| ACTR30 | CONSTRUIT | `f7834f7df2` | `SignatureActe.test.jsx` |
| ACTR31 | CONSTRUIT | `b0c0fa587b` | `test_contrats_signature.py` |
| ACTR32 | CONSTRUIT | `97042ddc82` | `test_contrats_client_oppose.py` |
| ACTR33 | CONSTRUIT | `f8f76e9a40` | `test_contrats_api.py`, `test_contrats_signature.py` |
| ACTR34 | CONSTRUIT | `1272a12179` | `test_contrats_api.py`, `test_contrats_api_suite.py`, `test_contrats_rendu.py` |
| ACTR35 | CONSTRUIT | `9007c7f879` | `test_contrats_signature.py` |
| ACTR36 | CONSTRUIT | `9007c7f879` | `test_contrats_signature.py` |
| ACTR37 | CONSTRUIT | `40eef53151` | `test_contrats_api.py`, `test_contrats_signature.py` |
| ACTR38 | CONSTRUIT | `9007c7f879` | `test_contrats_signature.py` |
| ACTR39 | CONSTRUIT | `de4421faca` | `test_contrats_api_suite.py`, `test_contrats_signature.py` |
| ACTR40 | CONSTRUIT | `f809d7c9a4` | `test_contrats_api.py`, `test_contrats_signature.py` |
| ACTR41 | CONSTRUIT | `1083a99a13` | `test_contrats_signature.py` |
| ACTR42 | CONSTRUIT | `b1dd9c6526` | `test_contrats_signature.py` |
| ACTR43 | CONSTRUIT | `d7475964ad` | `test_contrats_signature.py` |
| ACTR44 | CONSTRUIT | `82d7c280b4` | `test_contrats_signature.py`, `test_contrats_vente.py` |
| ACTR45 | CONSTRUIT | `ba9fa3a104` | `SignatureActe.test.jsx` |
| ACTR46 | CONSTRUIT | `0d526ba311`, `b0c0fa587b` | `test_contrats_signature.py` |
| ACTR47 | CONSTRUIT | `0d526ba311`, `b0c0fa587b` | `test_contrats_signature.py` |
| ACTR48 | CONSTRUIT | `efe092301f` | `SignatureActe.test.jsx` |
| ACTR49 | CONSTRUIT | `6b68d3c656` | `SignatureActe.test.jsx` |
| ACTR60 | CONSTRUIT | `a13827245e` | `test_contrats_rendu.py`, `test_contrats_vente.py` |
| ACTR61 | CONSTRUIT | `b85de80a3a` | `test_contrats_vente.py` |
| ACTR62 | CONSTRUIT | `9086d8fc3c` | `test_contrats_signature.py`, `test_contrats_vente.py` |
| ACTR63 | CONSTRUIT | `99cb115cab` | `test_contrats_vente.py` |
| ACTR64 | CONSTRUIT | `90fb27ffba` | `test_contrats_vente.py` |
| ACTR65 | CONSTRUIT | `e952a60947`, `7d340377c0` | `test_contrats_rendu.py`, `test_contrats_dossier.py`, `tests_argent_chantier.py` |
| ACTR66 | CONSTRUIT | `ca661a8e1f` | `test_contrats_rendu.py` |
| ACTR67 | CONSTRUIT | `4ae1913d32` | `test_contrats_signature.py` |
| ACTR70 | CONSTRUIT | `2774935c8c` | `SignatureActe.test.jsx` |
| ACTR71 | CONSTRUIT | `0d526ba311`, `b0c0fa587b` | `test_contrats_signature.py` |
| ACTR72 | CONSTRUIT | `01d834b589` | `ContratsChantier.test.jsx` |
| ACTR73 | CONSTRUIT | `8f17806f00` | `ContratsChantier.test.jsx` |
| ACTR74 | CONSTRUIT | `dea8bf5485` | `ContratsChantier.test.jsx` |
| ACTR75 | CONSTRUIT | `0ffaa58b29` | `SignatureActe.test.jsx` |
| ACTR76 | CONSTRUIT | `d945eff4e2` | `ActeEditeur.test.jsx` |
| ACTR77 | CONSTRUIT | `58b9026537` | `ContratsChantier.test.jsx` |
| ACTR90 | CONSTRUIT | `b0c0fa587b` | `test_contrats_signature.py` |
| APOD10 | ATTEND REDA | | APOD1 : droit dédié du Directeur (migration) ; délégation faite `829f94b46d`, `31ee9edd52` |
| APOD11 | CONSTRUIT | `46b8da99f1` | `InstallationDetail.acht57.test.jsx` |
| APOD12 | CONSTRUIT | `f27a01bcf0` | `InstallationDetail.cht22.test.jsx`, `ActeEditeur.test.jsx`, `ContratsChantier.test.jsx` |
| APOD13 | CONSTRUIT | `3c2bcf25af` | `tests_aud304_suppression_chantier.py` |
| APOD14 | CONSTRUIT | `ba3761e210` | `tests_aud326_cloture_gelee.py` |
| APOD15 | CONSTRUIT | `6d2edd75bd` | `tests_aud304_suppression_chantier.py` |
| APOD16 | CONSTRUIT | `0b412259a8` | `tests_aud326_cloture_gelee.py` |
| APOD17 | CONSTRUIT | `60486e976e` | `InstallationDetail.acht57.test.jsx`, `ContratsChantier.test.jsx` |
| APOD20 | ATTEND REDA | | APOD1, même raison |
| APOD21 | CONSTRUIT | `317e930257` | `test_adoc_documents_signes_figes.py` |
| APOD22 | CONSTRUIT | `a752518e91` | `test_contrats_api.py` |
| APOD23 | CONSTRUIT | `ce7be78d03`, `dce783fb05` | `test_zged6_routage_documentaire.py`, `test_facture_adoc_document_produit.py` |
| APOD77 | CONSTRUIT | `c06166e73c` | `propositionPayload.test.ts`, `test_adev2_contrat_proposal_accept.py`, `test_split_devis_public.py` |
| APOD81 | CONSTRUIT | `4525da6f04` | `test_facture_adoc_document_produit.py` |

## Points ouverts repris le 25/12 (deuxième série)

| Point | État | Preuve |
|---|---|---|
| PV de livraison : jalon tardif et part du financeur séparés du reste dû à la réception | CONSTRUIT `db3554f3bb` | Sans base, fr et ar : rouge avant, vert après |
| Quitus relu quand une saisie de paiement est annulée ou qu'une note de débit part | CONSTRUIT `6a6ad29e2d` | Annulation jouée sans base ; note de débit : test avec base, non joué |
| ACTR63 : l'avertissement d'étape est dit aussi au Technicien, sans montant | CONSTRUIT `e13d623f25` | Sans base |
| Modifier un acte par passe-outre laisse une ligne à son historique | CONSTRUIT `77c35817fc` | Sans base |
| Garantie vidée : plus de date de fin ; quitus sans vente : ni prix ni « payé intégralement » | CONSTRUIT `1303a2c8dc` | Sans base, fr et ar |
| Réserve modifiée depuis l'intervention : même refus que la fiche quand le PV est signé | CONSTRUIT `0963eac4e3` | Règle jouée sans base ; route : non jouée |
| Validation de la consommation : n'annonce que ce qui sort vraiment du stock | CONSTRUIT `26e067e4cb` | Sans base et écran ; mouvements de stock : non joués |
| Synchronisation hors ligne : refus nommé | CONSTRUIT `52708abfe0` | Sans base |
| « Sans nouvelle » : une visite annulée ne compte plus | CONSTRUIT `6a563a1c85` | Sans base |
| `date_pose_prevue` suit la pose reportée, si elle en était le jour. La fin prévue (D-CHL5-52) n'est pas changée | CONSTRUIT `4a8d0c11d9` | Règle jouée sans base ; signal : non joué, à surveiller en CI |
| Écran d'un acte signé : dit que ses PDF signés quittent le portail | CONSTRUIT `d664a7d4af` | Vitest |
| Son réservé au bureau : absent de la liste, du compteur, de la fiche, de la suppression | CONSTRUIT `2ad5207ca8` | Sans base ; routes : non jouées |
| Fiche de remise : jour du Maroc, lignes libres sans montant | CONSTRUIT `3df29e72ed`, `71e3befc4c` | Sans base |
| Heures du Maroc (`MaterielChantiers`, `InstallationsPage`), demande de matériel après rechargement, unité, refus d'un déplacement, RF-7 | DÉJÀ JUSTE | Code lu, tests d'écran verts |
| Facture d'une intervention sur des consommations non validées | ATTEND REDA | Refuser, facturer la main-d'œuvre seule, ou garder. `tests_zfsm4` le permet exprès |
| « Onduleur 12K » sur une ligne libre sans marque : lu comme un prix, « 12K » est retiré (BL, PV, remise) | ATTEND REDA | Modèle ou prix ? `core/montants_ecrits.py` |
| Comptage des visites « faites » du tableau : compte aussi les annulées qui ont une date | ATTEND REDA | `visites/selectors_tableau.py` |

## Points ouverts repris le 25/12 (troisième série)

| Point | État | Preuve |
|---|---|---|
| Déplacer une pose d'un seul jour déjà datée : un seul appel, tout bouge ou rien. La première date garde `planifier-pose` (gelé) | CONSTRUIT `ed9d0483df` | Écran : rouge avant, vert après ; route sur une vraie base : non jouée |
| Le mot « gate » dans les refus et dans Paramètres | CONSTRUIT `ca0fda3eee` ; texte retenu au pli : « Cette étape est bloquée. » | Sans base et écran |
| Quitus relu : paiement réaffecté, abandon de créance repris | CONSTRUIT `fa12ecbe74`, `d8f3e47134` | Sans base : rouge avant, vert après |
| Quitus relu : paiement supprimé, facture remise en brouillon | CONSTRUIT `d6c2609537` | Suppression jouée sans base ; remise en brouillon : test avec base, non joué |
| PV de livraison quand la première tranche est celle du financeur : ne réclame plus le prix au client | CONSTRUIT `73b1427521` | Avant : « À régler à la livraison 100 000,00 DH ». Sans base, fr et ar. Les PV déjà émis avec l'erreur ne sont ni corrigés ni signalés |
| Suppression d'un mémo : le bouton suit la règle de la route | CONSTRUIT `6e10e5d8b1` | Sans base |
| Photo d'une réserve : seulement une image de ce chantier | CONSTRUIT `60377d9b2b` | Sans base ; route : non jouée |
| Réserve levée ou chantier annulé : ne se modifie plus, des deux côtés, bouton compris ; le Directeur passe outre | CONSTRUIT `86533e14a4`, `65b6de3937` | Sans base et écran |
| Réserve rouverte : une ligne au fil du chantier | CONSTRUIT `48c881ce5f` | Sans base |
| Chantier « Installé » : la note ne compte que ce qui sort du stock | CONSTRUIT `f199526015` | Sans base ; mouvements inchangés |
| Vignettes du compte rendu et du fil pour le Technicien | DÉJÀ JUSTE | Règles jouées sans base |
| Matériel, « Choisir l'équipe » d'une pose déjà datée : un seul appel, tout ou rien | CONSTRUIT `92dff705e8` | Écran : rouge avant, vert après ; route sur une vraie base : non jouée |
| Fil du chantier : le Commercial voit des vignettes qui répondent 404 | ATTEND REDA | Lui montrer les photos, ou seulement leur nombre |
| Six contrôles faits avec le client et heure de fin à la Réception | ATTEND REDA | Aucune donnée en base : demande une migration |
| Rouvrir une réserve après le PV signé | ATTEND REDA | Permis aujourd'hui ; refuser à l'équipe ? |
| PV de livraison, étape déjà payée, version « reste à régler » : imprime « 0,00 DH … devoir cette somme » | ATTEND REDA | Remplacer par « Rien n'est à payer à la livraison. » ? |

**Hors du lot, à noter** : la route générique des pièces vérifie la société et le module, pas la portée du chantier (lu, non joué).
**Textes à relire** : PV de livraison et quitus, français et arabe (`db3554f3bb`, `1303a2c8dc`, `73b1427521`) ; formules existantes réassemblées.

## Les deux rouges de la CI 51740138644 (tête `443d980ed8`)

| Rouge | Cause | Suite |
|---|---|---|
| `tests_materiel_chantiers` (2) | `_cinq_lignes` vivait dans une autre classe | Corrigé `2a0b027b93` : l'aide est dans `MaterielChantiersTests`, l'autre classe la reprend. Test avec base : non joué ici |
| `taches-journee.spec.js:111` | **Pas du lot.** Même test, même ligne 131, même attente « 3 sur 12 · essentiel 0/2 » introuvable dans les runs 50439819343 (19/12, `dev-l5-chantiers-lot1`) et 50974730637 (22/12, `dev-lot73`), sans le lot 4. Le lot ne touche ni l'écran Tâches ni la spec ; `seed_taches_demo` ne change que le nom du compte `demo_taches`, et la spec joue `demo_admin` | Non corrigé. Instable déjà avant ce lot ; dans ce run les 78 autres tests du morceau passent. Cause exacte non établie : la trace du navigateur n'est pas téléchargeable d'ici |

`stage-names` : toujours la seule garde de placement des tests (AMET84).

## Rouges de CI sur a8a5494eaf (25/12)

- `test_technicien_ne_valide_pas_par_la_synchro_hors_ligne` : aligné, commit `032f1368e5`. Il attend la phrase « Valider une
  intervention est réservé au bureau : demandez à votre responsable ou au Directeur. Sur le terrain, … ». Ce test demande
  une base : non joué ici. Preuve sans base : `_h_terminer` lève bien cette phrase, elle dit à qui s'adresser et
  l'ancienne n'y est plus. Autres lecteurs de l'ancienne phrase (`git grep "Valider, annuler"`) : aucun écran ; seul
  `tests_rejeu_lot4b.py` la lit, comme repli de `message_du_refus`, toujours juste.
- `PlanificationPage.report.test.jsx` « refus du déplacement (jours_manquants) » : aligné dans `65b6de3937`
  (la relecture des jours peut suivre le motif), écran vert ici.
- Shards 3, 4, 6, 7 des tests serveur, e2e 2 et api-fuzz : annulés par un pli plus récent, donc sans verdict.

## Rejeu 2 (pile `b13448bbf3`) : les sept points

« Sans base » = joué ici, rouge avant et vert après. Les tests avec base sont écrits ou alignés mais **non joués ici** : la CI les jouera.

| Point | État | Cause et preuve |
|---|---|---|
| 1. « Pendant deux jours » pour un seul jour planifié | CONSTRUIT `086307dd57` | La durée saisie, puis la fin prévue, passaient avant le planning. Dès qu'un jour de pose est daté, la page compte les jours planifiés ; pose finie : ses jours réels. Sans base : `DureeEtDocumentsTests` |
| 2. Aperçu « Aucun document » avant le lien du client | CONSTRUIT `086307dd57` | L'aperçu vidait la liste sans lien servi. Il annonce les mêmes lignes ; sans lien, ou pour qui ne voit pas les montants, le document est nommé sans adresse (« Sur la page du client »). Sans base et écran |
| 3. « date_pose_prevue » dans un refus | CONSTRUIT `1e4c4b868b` | L'écran du téléphone lisait la phrase brute. La règle vit dans `lib/apiError.js` : tout écran qui passe par cette aide la suit (téléphone, agenda, messages). Phrase du serveur inchangée : un exemple gelé la cite. Écran, avec cet exemple gelé |
| 4. « chantier_nettoye » dans l'historique | CONSTRUIT `086307dd57` | La ligne écrivait la clé. Elle écrit le nom ; les anciennes lignes se lisent avec leur nom, sans réécrire la base. Sans base |
| 5. « Sortir du stock » une prestation | CONSTRUIT `26e067e4cb` (annonce), `086307dd57` (mouvement) | `f199526015` ne couvrait que la note « Installé ». L'annonce était corrigée par `26e067e4cb`, absent de la pile rejouée. Il restait un vrai défaut : une prestation avec un stock saisi sortait quand même. « Consommé » et « Installé » n'écrivent plus aucun mouvement pour elle, et soldent sa réservation. Sans base pour « Installé » ; avec base, non joué, pour « Consommé » |
| 6. Deux comptes de « posé », et l'équipe | INSTRUIT, rien changé | Voir dessous |
| 7. `test_technicien_ne_valide_pas_par_la_synchro_hors_ligne` | CONSTRUIT `032f1368e5` | Absent des échecs de la CI 51751215725, dont les huit morceaux serveur ont fini |

### Point 6 : 216 panneaux au client, 96 sur 222 à la fiche

**Cause.** `field_capture.ensure_consommation` préremplit chaque ligne avec le prévu moins ce qu'un « Consommé » précédent a déjà
posé. Validée sans retouche, la ligne dit donc « tout est posé ». C'est elle que lisent le compte rendu du client et le stock. La
fiche, elle, compte les numéros de série relevés. L'écran prévient déjà quand il y a moins de numéros que d'appareils, sans bloquer.

**Laquelle fait foi (recommandation).** « Consommé » validé : c'est la seule quantité qu'une personne déclare, pour tous les
articles, et celle qui sort du stock. Les numéros sont un relevé pour la garantie : un numéro oublié ne veut pas dire un panneau non posé.
Le défaut est le préremplissage, pas la source.

| Préremplir | Effet | Coût |
|---|---|---|
| À zéro | Rien n'est affirmé sans saisie | Une justification est exigée dès que l'utilisé diffère du prévu : toutes les lignes en demanderaient une, câbles et visserie compris |
| Au compte des numéros, pour les seuls articles qui en portent (recommandé) | Panneaux et onduleurs suivent le relevé, le reste garde le prévu | La quantité est figée à la première ouverture : il faut la suivre tant que personne ne l'a retouchée, donc savoir si elle l'a été (une colonne, donc une migration, ou une règle plus fragile). Une pose sur plusieurs jours demanderait une justification chaque jour : à alléger aussi |

**À trancher par Reda** : garder le préremplissage au prévu, ou suivre les numéros pour les appareils qui en portent.

**Équipe du chantier 68.** La liste Interventions affiche `equipe_noms`, l'ancienne liste de personnes cochées sur l'intervention.
Le Planning, la fiche et la page du client lisent l'équipe nommée (`equipe_ref`), son chef, et l'équipe héritée du chantier. Deux
champs, deux réponses. Correction proposée, non faite : servir à la liste la lecture du Planning. Elle touche la liste, le détail et le tableau.

### Trois rouges serveur de la CI 51751215725 (tête `146e413290`)

Première passe serveur complète : six morceaux sur huit verts, trois tests rouges dans les morceaux 6 et 7. Les trois
viennent du test, pas du produit ; alignés dans `3eef9793d6`, non joués ici (base requise).

| Test | Cause |
|---|---|
| `test_un_champ_reserve_est_ignore_le_reste_est_enregistre` | Il modifiait une réserve levée, ce que la règle refuse désormais. Il lit une réserve ouverte. Le Directeur garde son passe-outre, tracé, sur une réserve levée : `ReservesEtMemosTests`, 5 verts sans base |
| `test_lot_memes_valeurs_que_chantier_par_chantier` | « Câble » se range après « Coffret » (accent) : il lisait le fournisseur du câble. Il cherche par article. Les deux lectures ne divergent pas : la comparaison ligne à ligne, chantier par chantier, fournisseur compris, passe avant l'échec (ligne 501, échec ligne 505). Joué sans base sur `lignes_du_besoin` : `Coffret AC` → « Moins cher », `Câble 6` → aucun |
| `test_son_reserve_absent_et_introuvable_sans_le_droit_des_prix` | Chaque réponse porte un numéro de requête unique : retiré de la comparaison |

`stage-names` : toujours AMET84, quinze fichiers de test neufs à citer par des tâches cochées (geste du pli).

### À savoir

- Le Planning (« Jour N sur M ») prend toujours le plus grand de la durée saisie et des jours planifiés, et la fiche montre la fin
  prévue saisie. Si une durée saisie dépasse les jours planifiés, ces écrans et la page du client peuvent encore différer : non changé.
- `duree_jours` compte des jours planifiés ; `url` d'un document peut être `null` dans l'aperçu : écrit dans `chantier_suivi_client.json`.

## Listes pour l'acceptation (tête gelée `5a71bb799a`)

### 1. Fichiers de test neufs : phrase à coller en fin de ligne de la tâche

Essayé sur une copie jetable de la tête gelée, tâches cochées et phrases collées (`check_test_placement.py --base origin/main`) :
les 16 fichiers passent si les dix tâches sont cochées. **Sans ACHT1920, à moitié tenue (liste 2), un seul est refusé :
`tests_montants_reglages.py`.** La tâche doit être cochée dans la même PR, et chaque chemin garder ses accents graves.

| Tâche | À coller |
|---|---|
| ACHT1920 | Nouveau fichier car : `backend/django_core/apps/parametres/tests_montants_reglages.py`, il joue chaque route des réglages profil par profil et classe tout champ du modèle. |
| ACHT1956 | Nouveau fichier car : `backend/django_core/apps/visites/tests/test_montants_reserves.py`, `test_visite_terrain.py` dépasse 2 000 lignes. |
| ACHT1970 | Nouveau fichier car : `backend/django_core/apps/installations/tests_etapes_offertes.py`, il couvre le module neuf `etapes_offertes.py` ; `frontend/src/pages/installations/InstallationDetail.passeOutreMotif.test.jsx`, il joue la chaîne réelle, sans les doublures des autres bancs de la fiche. |
| ACHT1978 | Nouveau fichier car : `backend/django_core/apps/installations/tests_rejeu_lot4b.py`, défauts d'un même rejeu répartis sur plusieurs modules ; `frontend/src/features/installations/InterventionLiensPublicsPanel.test.jsx`, le banc existant joue les pages publiques, pas ce panneau du bureau. |
| ACHT1980 | Nouveau fichier car : `backend/django_core/apps/installations/tests_fiche_lot4.py`, `tests_carte_chantier.py` et `tests_prochaine_action.py` dépassent 1 000 lignes. |
| ACHT1981 | Nouveau fichier car : `backend/django_core/apps/installations/tests_nouvelles_client.py`, `tests_suivi_client.py` est au plafond de 2 000 lignes. |
| ACHT1982 | Nouveau fichier car : `backend/django_core/apps/documents/tests/test_affichage_chantier.py`, règle d'écriture commune à plusieurs documents (nombres, ville, nom de personne), jouée sans base ; `frontend/src/features/installations/InterventionLecteurSon.test.jsx`, composant neuf, le lecteur de son ; `frontend/src/features/installations/fiche/ReplanifierTelephone.test.jsx`, ce composant n'avait aucun test ; `frontend/src/pages/interventions/nomsAffiches.test.jsx`, une même règle vérifiée sur plusieurs listes de choix ; `frontend/src/ui/kanbanAffectation.test.jsx`, composant partagé par plusieurs tableaux. |
| ACTR2 | Nouveau fichier car : `backend/django_core/apps/documents/tests/test_contrats_vente.py`, `test_contrats_dossier.py` est au plafond de 2 000 lignes. |
| ACTR31 | Nouveau fichier car : `backend/django_core/apps/documents/tests/test_contrats_signature.py`, ajouté à `test_contrats_api.py` ou à `test_contrats_dossier.py`, il leur ferait dépasser 2 000 lignes. |
| ACTR34 | Nouveau fichier car : `backend/django_core/apps/documents/tests/test_contrats_api_suite.py`, ses classes sortent de `test_contrats_api.py`, qui dépassait 2 000 lignes. |

- Les dix fichiers serveur y sont, plus les six d'écran, que la même garde refuse aussi.
- Rattachement le plus proche, aucune tâche ne les demande par leur nom : `test_affichage_chantier.py`, `InterventionLecteurSon`,
  `nomsAffiches` et `kanbanAffectation`, mis sous ACHT1982 (« phrases fausses ou techniques »).
- Deux fichiers sans numéro ont trouvé leur tâche : ACHT1956 (visites, plan LEAD) et ACHT1920 (réglages, plan PARAMETRES).

### 2. Tâches serveur

**Jugées construites (79).** Chaque commit est dans la tête gelée. Condition commune : les tests avec base n'ont pas tourné ici ;
ne cocher qu'après une CI serveur verte sur cette tête. Relues contre leur texte pour cette liste : ACTR6, ACTR10, APOD81,
ACHT1533, ACHT1956. Les autres reposent sur leurs rapports et sur la présence des commits et des tests.

| Tâche | Commit | Test |
|---|---|---|
| ACHT1508 | `673e49e967` | `tests_argent_chantier.py` |
| ACHT1533 | `8a6c295fb5`, `d78e8b49d2` | `tests_adoc172_jalons_statut.py` |
| ACHT1908 | `d61f026cd9` | `tests_revue_chantier_appro.py` |
| ACHT1910 | `5fd23e454f` | `tests_montants_reserves.py`, `tests_rejeu_lot4b.py`, `tests_zfsm2_lien_rapport.py` |
| ACHT1911 | `5fd23e454f` | `tests_montants_reserves.py`, `tests_rejeu_lot4b.py`, `tests_zfsm2_lien_rapport.py` |
| ACHT1916 | `97a2d2ab0f` | `tests_acht_sync_portee.py` |
| ACHT1917 | `f35f0a420e` | `tests_materiel_chantiers.py`, `MaterielChantiers.test.jsx` |
| ACHT1924 | `7d7a7b5d8b` | `tests_suivi_client.py`, `test_adoc_suivi_jalons.py` |
| ACHT1926 | `c4a4db5f84` | `tests_journee_terrain.py` |
| ACHT1927 | `d6afdb7fd5`, `2a0b027b93` | `tests_materiel_chantiers.py` |
| ACHT1929 | `f724dcdf16`, `ca0fda3eee` | `InstallationsPage.cht28.test.jsx`, `tests_acht_machine_etats.py`, `ChantierGateTimeline.test.jsx` |
| ACHT1932 | `ce2439c499` | `test_nginx_cache_control.py` |
| ACHT1935 | `3a047cad83`, `3adebafbb9`, `ed9d0483df` | `tests_acht79_balai_permissions.py`, `tests_garde_absence.py`, `PlanificationPage.aPlacer.test.jsx` |
| ACHT1956 | `fe13365799` | `visites/tests/test_montants_reserves.py` |
| ACHT1961 | `96056c8a4a` | `tests_suivi_client.py`, `tests_zfsm2_lien_rapport.py`, `test_ntprt14_mes_chantiers.py` |
| ACHT1964 | `6210b42208` | `tests_carte_chantier.py`, `AujourdhuiChantiers.test.jsx` |
| ACHT1966 | `036eb5caad` | `tests_montants_reserves.py` |
| ACHT1967 | `e844673db9` | `tests_montants_reserves.py` |
| ACHT1970 | `e62ba77d72`, `907593eb3a` | `statuses.acht60.test.js`, `InstallationDetail.acht.test.jsx`, `tests_etapes_offertes.py` |
| ACHT1971 | `d62fde7e72` | `tests_apdf_photos_page_publique.py` |
| ACHT1972 | `e1c8c8feab` | `tests_argent_chantier.py`, `ReceptionChantier.test.jsx` |
| ACHT1973 | `699701156d` | `tests_fiche_lot4.py` |
| ACHT1974 | `c61e2029ed` | `tests_acht_replanifier.py`, `tests_fiche_lot4.py`, `tests_materiel_chantiers.py` |
| ACHT1976 | `d0cdf931bc` | `test_seed_demo.py`, `test_anonymise.py` |
| ACHT1978 | `c8c89a6951` | `tests_lien_whatsapp.py`, `tests_rejeu_lot4b.py`, `tests_wir264_liens_page.py` |
| ACHT1979 | `db86be8d3b` | `tests_droits_par_profil.py`, `tests_lien_whatsapp.py`, `tests_rejeu_lot4b.py` |
| ACHT1980 | `76f4d2e955` | `tests_fiche_lot4.py` |
| ACHT1981 | `e4733bf0c4` | `tests_nouvelles_client.py`, `tests_suivi_client.py` |
| ACHT1982 | `abdf723165`, `861d6d6ee6`, `ac4d16636b` | `tests_acht_machine_etats.py`, `tests_fil_chantier.py`, `tests_garde_absence.py` |
| ACHT1983 | `9f2d197fed`, `1735d9ba92` | `tests_carte_chantier.py`, `test_prix_fournisseur.py` |
| ACTR1 | `7c01a8f63b` | `test_echeancier_somme_total.py` |
| ACTR2 | `e177365ae4` | `test_contrats_dossier.py`, `test_contrats_vente.py` |
| ACTR3 | `af03b099cf` | `test_contrats_vente.py` |
| ACTR4 | `fab1562622` | `test_contrats_vente.py` |
| ACTR5 | `b6e22f0fb5` | `test_contrats_vente.py` |
| ACTR6 | `e0689a29a3` | `test_contrats_vente.py` |
| ACTR7 | `b1bcf97da8` | `test_contrats_vente.py` |
| ACTR8 | `a3b0766cf9` | `test_contrats_vente.py` |
| ACTR9 | `ecf9c83ba1` | `test_contrats_vente.py` |
| ACTR10 | `66dbcdf4e0` | `test_contrats_vente.py` |
| ACTR11 | `bea2a734ac`, `1b5ebea3bc` | `test_contrats_dossier.py`, `test_contrats_rendu.py`, `test_contrats_vente.py` |
| ACTR12 | `a0a71ff7e9` | `test_contrats_vente.py` |
| ACTR13 | `2a2586693b`, `12acc0d42a` | `test_contrats_vente.py` |
| ACTR14 | `ab94867384` | `test_contrats_vente.py` |
| ACTR31 | `b0c0fa587b` | `test_contrats_signature.py` |
| ACTR32 | `97042ddc82` | `test_contrats_client_oppose.py` |
| ACTR33 | `f8f76e9a40` | `test_contrats_api.py`, `test_contrats_signature.py` |
| ACTR34 | `1272a12179` | `test_contrats_api.py`, `test_contrats_api_suite.py`, `test_contrats_rendu.py` |
| ACTR35 | `9007c7f879` | `test_contrats_signature.py` |
| ACTR36 | `9007c7f879` | `test_contrats_signature.py` |
| ACTR37 | `40eef53151` | `test_contrats_api.py`, `test_contrats_signature.py` |
| ACTR38 | `9007c7f879` | `test_contrats_signature.py` |
| ACTR39 | `de4421faca` | `test_contrats_api_suite.py`, `test_contrats_signature.py` |
| ACTR40 | `f809d7c9a4` | `test_contrats_api.py`, `test_contrats_signature.py` |
| ACTR41 | `1083a99a13` | `test_contrats_signature.py` |
| ACTR42 | `b1dd9c6526` | `test_contrats_signature.py` |
| ACTR43 | `d7475964ad` | `test_contrats_signature.py` |
| ACTR44 | `82d7c280b4` | `test_contrats_signature.py`, `test_contrats_vente.py` |
| ACTR46 | `0d526ba311`, `b0c0fa587b` | `test_contrats_signature.py` |
| ACTR47 | `0d526ba311`, `b0c0fa587b` | `test_contrats_signature.py` |
| ACTR60 | `a13827245e` | `test_contrats_rendu.py`, `test_contrats_vente.py` |
| ACTR61 | `b85de80a3a` | `test_contrats_vente.py` |
| ACTR62 | `9086d8fc3c` | `test_contrats_signature.py`, `test_contrats_vente.py` |
| ACTR63 | `99cb115cab` | `test_contrats_vente.py` |
| ACTR64 | `90fb27ffba` | `test_contrats_vente.py` |
| ACTR65 | `e952a60947`, `7d340377c0` | `test_contrats_rendu.py`, `test_contrats_dossier.py`, `tests_argent_chantier.py` |
| ACTR66 | `ca661a8e1f` | `test_contrats_rendu.py` |
| ACTR67 | `4ae1913d32` | `test_contrats_signature.py` |
| ACTR71 | `0d526ba311`, `b0c0fa587b` | `test_contrats_signature.py` |
| ACTR90 | `b0c0fa587b` | `test_contrats_signature.py` |
| APOD13 | `3c2bcf25af` | `tests_aud304_suppression_chantier.py` |
| APOD14 | `ba3761e210` | `tests_aud326_cloture_gelee.py` |
| APOD15 | `6d2edd75bd` | `tests_aud304_suppression_chantier.py` |
| APOD16 | `0b412259a8` | `tests_aud326_cloture_gelee.py` |
| APOD21 | `317e930257` | `test_adoc_documents_signes_figes.py` |
| APOD22 | `a752518e91` | `test_contrats_api.py` |
| APOD23 | `ce7be78d03`, `dce783fb05` | `test_zged6_routage_documentaire.py`, `test_facture_adoc_document_produit.py` |
| APOD77 | `c06166e73c` | `propositionPayload.test.ts`, `test_adev2_contrat_proposal_accept.py`, `test_split_devis_public.py` |
| APOD81 | `4525da6f04` | `test_facture_adoc_document_produit.py` |

- ACTR6 et ACTR10 : notées « non construites » dans `critique-serveur-actes.md` ; elles l'ont été depuis.
- ACHT1508, 1533 et 1908 : laissées ouvertes au lot 3 faute de preuve en direct. À rejouer avant de cocher.
- ACHT1956 : le Technicien lit la visite sans montant. L'onglet Visites de la fiche lead (`selectors.ligne_visite_pour_lead`)
  sert encore le texte brut ; le Technicien n'a pas le droit CRM, seul un rôle sur mesure serait concerné.
- Tâches d'écran, hors de cette liste : ACHT1429, ACHT1918, ACHT1925, ACHT1931, ACHT1968, ACHT1977, ACTR30, ACTR45, ACTR48, ACTR49, ACTR70, ACTR72, ACTR73, ACTR74, ACTR75, ACTR76, ACTR77, APOD11, APOD12, APOD17. APOD17 attend APOD2 et APOD1 : ne pas cocher.

**À ne pas cocher**

| Tâche | Raison |
|---|---|
| ACHT1920 | **À moitié tenue** (`98e04a956e`). Le Technicien ne reçoit plus rien ; le Commercial reçoit encore commission, remise maximale, seuil d'accord et prix cible, et `test_lecture_du_profil` l'attend ainsi. La tâche réserve la commission à l'administrateur. Reste : retirer la commission au Commercial (seul l'écran Paramètres la lit). Le générateur de devis lit la remise maximale et le prix cible : les retirer au Commercial le toucherait, et la tâche se contredit sur ce point |
| ACHT1922 | Non construite. Joué : les cinq phrases passent toujours (« Montant 1 250 », « Laisser 300 au gardien », « Il manque 1 800 »…) et « Coffret DH 63 » perd toujours son modèle |
| ACHT1959 | En partie (`0d90c7a075`) : les deux phrases citées donnent une phrase entière. Elle vient après ACHT1922, et aucun document interne n'est vérifié |
| ACHT1921, 1928, 1933, 1934, 1960 | Aucun commit du lot ne les cite, leurs fichiers n'ont pas changé pour elles. 1960 demande une migration |
| APOD10, APOD20 | Attendent APOD1 (droit dédié, migration) |
| ACHT1923 | Gelée, règle du client opposé |
| ACHT1401, 1402, 1404, 1405, 1406, 1408 | Verdict d'un relecteur neuf sur capture |
| ACHT1999 | Acceptation en direct par l'orchestrateur |
| ACHT1940 à 1955, 1957, 1958, 1962, 1963, 1965, 1969, 1975 | Décisions ; quatre ont déjà une réponse et une cinquième à moitié, voir la liste 3 |

### 3. Décisions du fondateur

**Déjà répondues, à consigner au registre plutôt qu'à reposer** (`lot3/DECISIONS-2312.md`, réponses des 24 et 25/12) :

| Décision | Réponse donnée |
|---|---|
| D-CHL5-40, moitié « sans position » | Météo de la ville. Reste ouvert : afficher ciel et température |
| D-CHL5-41 | (a) dossier 82-21 manquant : prévenir, sans bloquer |
| D-CHL5-59 | Photo de l'aperçu servie par la session du bureau, jamais par un lien public : aucune des trois options écrites |
| D-CHL5-60 | (a) le Technicien peut supprimer un mémo sans montant, avec trace |
| D-CHL5-62 | (a) « rien à faire de plus » ; à confirmer que la réponse visait ces documents |
| Motif pour annuler un chantier clôturé | Facultatif, toujours tracé |

**A. À poser : vrais choix (sept)**

| # | Question | Recommandation |
|---|---|---|
| 1 | « Consommé » se préremplit au prévu, et le client peut lire 216 panneaux posés quand 96 sont relevés. Suivre les numéros de série pour panneaux et onduleurs ? | Oui. Demande sans doute une migration, et d'alléger la justification des poses de plusieurs jours |
| 2 | Facturer une intervention dont les quantités ne sont pas validées : le refuser ? | Oui, le Directeur passe outre |
| 3 | Créer un droit réservé au Directeur, pour qu'un Administrateur qui voit le journal ne passe plus pour lui (APOD1) ? | Oui. Migration ; débloque APOD2, 10, 17 et 20 |
| 4 | Enregistrer à la Réception les six contrôles faits avec le client et l'heure de fin ? | Oui. Migration |
| 5 | Client « ne plus contacter » : envoyer quand même livraison, étape et lien de suivi de son propre chantier, avec un avertissement (ACHT1923) ? | Oui, comme pour ses actes |
| 6 | Proposer un message WhatsApp prêt, envoyé d'un toucher, quand une réserve est levée et après la signature (D-CHL5-43 et 44) ? | Oui, jamais d'envoi automatique |
| 7 | Donner le devis signé et le reçu d'acompte sur le lien ouvert sans compte (D-CHL5-47) ? | Non, ils restent au portail |

**B. Réponse par défaut proposée, à lui montrer en une liste, sans question une par une**

| Question | Défaut proposé |
|---|---|
| « Onduleur 12K » sans marque : modèle ou prix ? | Modèle ; un prix porte DH ou MAD |
| Compter une visite annulée parmi les visites « faites » ? | Non |
| Montrer au Commercial les photos du fil ? | Non, leur nombre seulement |
| PV de livraison sans reste : écrire « Rien n'est à payer à la livraison. » ? | Oui |
| Laisser l'équipe rouvrir une réserve après le PV signé ? | Non, le Directeur passe outre |
| Montrer au Directeur le coût total du chantier ? | Oui, avec le droit de voir les prix d'achat |
| Le client d'un chantier change : ses actes signés restent-ils à l'ancien client ? | Oui ; un acte non signé se refait pour le nouveau |
| Écrire « [montant retiré] » dans un compte rendu remis au client ? | Non, jamais de mention interne |
| « Remis au client » sans PV signé : compter les seules cases cochées ? | Oui, comme aujourd'hui |
| D-CHL5-40, reste : ciel et température au Planning ? | Non, les jours à risque suffisent |
| D-CHL5-42, 45, 46, 48 : dictée à la Réception, notice et séries, accès client, promesse « Garanties et notices » | Comme aujourd'hui : non |
| D-CHL5-49, 50, 51 : type de client et CV, « Tableau complet », heure de départ | Comme aujourd'hui |
| D-CHL5-52 : tout report efface-t-il l'ancienne fin prévue ? | Oui, partout : sinon un faux retard reste affiché |
| D-CHL5-53 : positions GPS d'un autre technicien sur le même téléphone | Les garder, envoyées sous leur auteur seulement |
| D-CHL5-54, 55, 58, 61 : arrêt du GPS, responsable après une nouvelle date, « pose planifiée », CRM d'un client opposé | Comme aujourd'hui ; pour 61, avec un avertissement |
| D-CHL5-56 : désignation d'une facture née au chantier | La désignation, sans montant écrit dedans |
| D-CHL5-57 : montant tapé à la main sur un acte | Avertir le bureau avant l'émission, sans toucher aux actes émis |

**C. Relectures humaines** : phrases neuves en français et en arabe du PV de livraison et du quitus ; neuf choix de l'orchestrateur
encore « à confirmer » dans `docs/claude-memory/chantiers-decisions-l5.md`.
