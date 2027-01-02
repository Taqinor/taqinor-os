**lot suivant serveur prêt : cd13a227ce** (tout ce qui suit 29dbc984cf sur `l5-crm-fiche/lot-3-serveur` ; rien de cela n'est dans la PR 1830)

| Tâche | État et preuve | Ce que l'écran lit |
|---|---|---|
| L5F-188 | fait : `GET crm/leads/?ordering=retard`, le groupe « En retard » de `trier_par_urgence`, puis tous les autres, chacun par `-date_creation, id` ; `test_les_retards_d_abord_puis_l_ordre_par_defaut` (rouge avant) | rien à changer : l'écran envoie déjà `ordering=retard` |
| L5F-115 | fait : les deux totaux, égaux à `comparaison_options` de la liste des devis (`tests_perf_n1_leads.py`, rouge avant). Calcul existant du portail client, réutilisé | `nb_options` (1 ou 2) et `options` : `null`, ou deux objets `{cle: "sans_batterie" / "avec_batterie", libelle, total_ttc}`. Sur `devis[]` de `GET crm/leads/<id>/` et de `GET crm/clients/<id>/documents/`. **Pas** sur la liste `crm/leads/`. Un devis refusé ou remplacé reste servi : `retenu` et `superseded_by` (fiche du lead) disent lequel montrer |
| L5F-064 | mesuré, **aucun index posé** : 2 059 leads inventés, devis lourds, pages de 50 : 32 à 188 ms au mieux, 44 ms de SQL au plus ; un premier appel à froid à 619 ms. Le reste est la mise en forme de la page : un index ne changerait presque rien. **Cible non vérifiée sur l'ERP d'essai** | rien ; à lancer là-bas : `ANALYZE`, puis `manage.py mesurer_lectures_leads --utilisateur <compte>` |
| L5S-256, `sla-breach/?resume=1` | fait : **2 094 → 15 ms** (tableau) ; `test_memes_fiches_que_le_tri_en_python_sans_croiser_la_table` (rouge avant) | rien |
| L5S-225, `compteurs/` | **déjà corrigé dans la PR 1830** : 744 ms sur `main`, 19 ms ici (tableau) | rien |
| Âge d'étape après « Annuler » | fait, `test_joint_puis_annuler_garde_lanciennete_detape` | `stage_since_days`, inchangé |
| `page` de la liste froide | fait, `test_les_pages_servent_tous_les_dossiers_une_fois` | `GET crm/leads/liste-froide/?page=n` ; `dossiers_total`, `page`, `page_suivante` (`null` à la dernière) |
| Aide de `Lead.decideur` | déjà dans la PR 1830 (migration 0170) | rien |
| 034 ; 035, 036, 044 | 034 déjà faite ; les trois autres : textes périmés, rien à coder (« Textes à corriger ») | rien |

**Avant / après, 2 400 fiches inventées, 1 088 hors délai, meilleur de quatre essais, compte administrateur**

| Lecture | Statistiques PostgreSQL | `main` 2612be11bc | ma branche avant | après | Requêtes |
|---|---|---|---|---|---|
| `sla-breach/?resume=1` | absentes | 2 174 ms | 2 094 ms | **15 ms** | 7, inchangé |
| `sla-breach/?resume=1` | à jour | 17 ms | 15 ms | 14 ms | 7 |
| `compteurs/` | absentes | 744 ms | 19 ms | 20 ms | 11, inchangé |
| `compteurs/` | à jour | 25 ms | 20 ms | 17 ms | 11 |

Cause : la requête rejoignait la table des leads à elle-même. Sans statistiques, PostgreSQL croisait chaque fiche avec toutes les autres (2 018 784
lignes écartées dans le plan). Les réponses des 12 lectures mesurées (deux comptes) sont identiques sur les trois versions. Sur l'ERP d'essai, `ANALYZE`
doit déjà accélérer l'ancien code ; non vérifié là-bas.

**Contrôles** : crm, adsengine et les tests voisins sur cd13a227ce : 9 546 tests, 0 rouge, 2 sautés (base bâtie sans rejouer les migrations).
compta et `test_recu_format_mentions` : verts sur d9a403a54b, pas rejoués depuis. `makemigrations --check` : aucun changement ; lint-imports : 24
contrats ; OpenAPI strict et `backend-lint-fast` (59 gardes) : verts. `stage-names` : 5 rouges sur 202, déjà connus : deux appels d'écran corrigés dans la PR
(`devis-auto`, `urlFilters.js`, soit trois gardes) et deux dus à ce poste (ADEP21, QAH11). Fuzz, ventes et reporting : **non rejoués** sur ce lot.

**À la fusion** : conflits vus à blanc avec la fiche 216c8cc8e5 : `docs/CODEMAP.md` seulement (à régénérer) ; avec `suivi/ecran-d` :
`tests_rlc1_annuler_touche.py`, deux tests ajoutés au même endroit, garder les deux.

**rejeu serveur sur 9d4c23e675 : 24 034 passés, 2 rouges, 0 vrai rouge de la branche** (crm, reporting, ventes, core : 24 049 tests, 12 sautés, 1
échec attendu ; main 2612be11bc dedans ; base migrée, MinIO). Vaut aussi pour 216c8cc8e5, tête actuelle de la PR 1830 : aucun fichier
de `backend/` ni de `scripts/` ne change entre les deux. CI de la PR sur 216c8cc8e5 : 37 contrôles verts, 0 rouge, 6 sautés.

| Rouge | Tri |
|---|---|
| `test_aprf6_liste_sans_conception…test_synthese_200_devis_cache_vide_sans_moteur_par_devis` | **mon poste chargé** : 2,12 s pour 2,0 s permis pendant que mes gardes tournaient ; vert rejoué seul sur 9d4c23e675, et vert sur `main` |
| `test_split_devis_solar…test_empreintes_html_identiques` | **rouge aussi sur main** (2612be11bc) sur ce poste, mêmes empreintes ; vert dans la CI de la PR |

`makemigrations --check`, lint-imports (24 contrats), `check_openapi_schema.py --strict` et bandit sur 9d4c23e675 : sortie 0.

**suite serveur sur 031c347f4e : 57 109 passés, 1 rouge** (8 tranches sur 8, 57 124 tests, 13 sautés, 1 échec attendu ; plus
backend-rls : 10 passés ; main 28f51e02bf dedans ; base migrée, MinIO, même découpage que la file). **0 vrai rouge de la branche.**
La nouvelle tête n'est pas encore annoncée ; son rejeu (crm, reporting, ventes, core et les contrôles) part seul dès qu'elle est écrite.

| Rouge | Tri |
|---|---|
| `test_split_devis_solar…test_empreintes_html_identiques` (tranche 4) | **rouge aussi sur main** sur ce poste, mêmes empreintes calculées ; vert dans la vraie file (course 53271046528) |

Joués aussi sur 031c347f4e : `makemigrations --check` aucun changement ; bandit comme la CI : sortie 0 ; suite de sécurité du service IA :
470 passés, 0 rouge ; semgrep : règles maison seules, 0 découverte (le paquet `p/django` n'a pas pu être téléchargé : **non joué**).
Fuzz de l'API (crm, reporting, ventes), joué sur 361b9f26fb et pas sur cette tête : 8 tranches, 0 rouge, avec 2 ouvriers au lieu de 3.
Non joués par moi : e2e, images-prod, valider-proxy, dependency-audit.

# Rapport du lot 3, serveur (branche `l5-crm-fiche/lot-3-serveur`)

**Une capture HTTP déplacée (lot suivant) : `GET leads liste-froide`**, trois clés en plus (`dossiers_total`, `page`, `page_suivante`),
la même capture que celle de `suivi/ecran-d`.

- **Liste froide, `?page=` : fait.** La route lit `page` (1 par défaut ; 0, négatif ou texte : 400 ; au-delà de la dernière : la
  dernière). Le sélecteur paginé, son contrat et la capture sont repris à l'identique de `suivi/ecran-d` (L5S-167), pas encore sur `main`.
  Essai sur 32 dossiers : 30 puis 2, chacun servi une seule fois (`test_les_pages_servent_tous_les_dossiers_une_fois`). La section
  « rien à faire tenir avec `main` » plus bas est périmée. Pour l'écran : `crmApi.getListeFroide` n'envoie pas encore `page`.
- **Doublons** et **texte d'aide de `Lead.decideur`** (migration 0170) : déjà faits, et dans la PR.

**Lot suivant, HORS de la PR en cours : tout ce qui suit 29dbc984cf sur cette branche.** La PR s'arrête, pour le serveur, à c447f64bac.

- **Âge d'étape après « Annuler » : fait.** Une seule règle, `leads_selectors.etape_depuis_par_lead`, lue par la liste et par la
  fiche : un geste annulé ne compte pas, ni l'avance ni la ligne qui la défait, même quand le geste a fait deux crans. Essai
  Joint puis Annuler sur un lead de 12 jours : 12, 0, puis 12 (`test_joint_puis_annuler_garde_lanciennete_detape`, rouge sans la règle).
  `CORPS_ANNULATION_AVANCE` n'est pas encore sur `main` : je l'ai posée avec les mêmes lignes, au même endroit, que
  `origin/suivi/serveur-suite`, pour que les deux branches se rejoignent sans conflit.
  Empreintes bougées : `LeadViewSet._stage_since_map`, `LeadSerializer`, `_defaire_avance_funnel`. Reste à part :
  `reporting/pipeline.py::durees_par_etape` lit encore les gestes annulés (non demandé, non changé).
- **034** : déjà faite, `serializers.py` n'a plus que des ré-exports. **035, 044** : textes périmés, rien à coder (voir « Textes à
  corriger »). **036** : la prochaine migration crm est 0171. **064** : mesurée ici seulement ; la mesure sur l'ERP d'essai n'est pas à
  ma portée, la commande est prête : `manage.py mesurer_lectures_leads --utilisateur <compte>`.

**Sans responsable serveur : c447f64bac** (`origin/main` 28f51e02bf fusionné, conflit de `reporting/pipeline.py` tranché)

**suite serveur sur 89e866e6ee : 56 914 passés, 6 rouges, aucun vrai rouge de la branche** (56 934 tests, 13 sautés, 1 échec
attendu ; les 8 tranches de la file, base migrée, MinIO, mêmes exclusions). Cloisonnement entre sociétés (`backend-rls`) : 10 passés, 0 rouge.

| Rouge des tranches | Tri | Preuve |
|---|---|---|
| `SaisiesConcurrentesTest.test_saisies_concurrentes…` (calepinage) | ma base locale : « out of shared memory » | rejoué vert, plus de verrous |
| `ResetDemoChatterTest.test_reset_demo_note_survives…` (authentication) | ma base locale : idem | rejoué vert |
| `RetoursConcurrentsTests.test_retours_concurrents_un_seul_passe` (facturation) | ma base locale : idem | rejoué vert |
| `StartAppErpTest.test_generation_dans_tmp…` (core) | mon poste : `black` installé reformate le fichier généré | vert sans `black` |
| `EndpointPermissionInventoryTests.test_inventory_artifact_is_in_sync` (core) | mon poste : fichier hors dépôt laissé par mon premier passage | vert dans un arbre propre |
| `RenduHtmlSolarTests.test_empreintes_html_identiques` (ventes) | rouge aussi sur `main` ici, mêmes empreintes ; vert sur `main` dans la vraie file (run 53271046528) | reste rouge sur mon poste |

Les 46 rouges du premier passage (base créée SANS les migrations) : 44 verts une fois rejoués sur la base migrée ; les 2 autres
sont `test_generation_dans_tmp…` et `test_empreintes_html_identiques`, déjà dans la table.

## Essai 5

**1. « Sans responsable ».** Paramètre **`owner`**, valeur **`__sans__`** (celle que l'écran envoie déjà), acceptée par
`GET crm/leads/` et `GET crm/leads/compteurs/`, déclarée au schéma. Un entier marche comme avant, tout autre texte reste un 400.
Pour la session liste : `compteurs/` appelé AVEC `owner=__sans__` compte seulement ces leads. Pour que les autres vues gardent
leurs nombres, l'écran doit lire les compteurs SANS ce paramètre (la clé `sans_responsable` y est déjà).
Test : `LeadListeParResponsableTests.test_sans_responsable_liste_et_compteurs`.

**2. « Rappeler · en retard » dans la liste, « Rien de prévu » sur la fiche : la LISTE a raison.** Le lead porte une date de
relance dépassée, sans étape de plan. La liste lit étape, activité ET date de relance ; le panneau de la fiche
(`PanneauAction.jsx`) ne lit que les étapes. Une date promise et dépassée est un retard : la taire ferait perdre le client.
La fiche reçoit déjà les mêmes champs, aux mêmes valeurs (`test_la_fiche_sert_la_prochaine_action_de_la_liste`) : aucun code
serveur à changer. **PAS CORRIGÉ À L'ÉCRAN, à faire par la session fiche** : sans étape ouverte, `PanneauAction` affiche
`prochaineActionListe(lead)` (`views/prochaineActionListe.js`), la règle de la liste, au lieu de « Rien de prévu ».

**3. Lead créé sans sa relance : la création n'était PAS une transaction, elle l'est.** `leads_creation.creer_lead_saisi` (écran
et assistant) : requête coupée, ni lead ni relance. Une erreur de la cadence elle-même garde le lead, comme avant (MRY6).
Tests : `test_requete_morte_en_route_ni_lead_ni_relance` (échoue sans la transaction, vérifié) et
`test_erreur_de_base_avalee_par_la_cadence_garde_le_lead`. Non couvert : les leads du site, de Meta et de l'API publique
passent par d'autres chemins, que je n'ai pas changés. La cause des 502 n'est pas trouvée.

**Fusion de main, `_lead_value`.** Lead signé : ses devis signés en vigueur et rien d'autre, la règle de main (D2, accordée par
Reda dans `l5-reporting/decisions-a-poser.md`). Autres étapes : le devis en jeu = notre devis retenu (L5F-293), donc jamais un
refusé. Lead perdu : son dernier devis, même refusé, comme sur notre branche.

Joué sur la fusion : crm + reporting, 7 748 tests, 1 rouge (le gel de forme, rejoué vert après mise à jour de deux empreintes :
`LeadViewSet.list`, `_emit_lead_created`) ; lint-imports 24 gardés ; aucune migration en attente ; schéma à jour.

## Gardes de la file : deux rouges d'ÉCRAN à corriger par leurs sessions

Vertes sur `main`, rouges sur 89e866e6ee. La file les refusera.
- **Session fiche**, `frontend/src/api/crmApi.js:48` : `checkDevisAuto` appelle `/crm/leads/<id>/devis-auto/`, route qui n'existe
  plus au serveur ; plus aucun écran ne l'appelle. Retirer la fonction et son commentaire. Essayé : `check_api_contract.py` vert.
- **Session liste**, `frontend/src/pages/crm/leads/urlFilters.js:102` : catch vide. Écrire
  `catch { gardes = null } // session illisible : les défauts`. Essayé : `check_frontend_errors.py` vert.

**Erreur de ma part** : mon commit b666bed4f0 modifiait ces deux fichiers, interdits à ma session ; b518dea809 les a rendus à
l'identique de 89e866e6ee. Rien de mes essais d'écran ne reste sur la branche.
Troisième rouge, côté serveur, corrigé dans b666bed4f0 : la garde des exports (APRF28) lisait mal `mesurer_lectures_leads.py`.
Rouges de mon poste seulement : ADEP21 (rouge aussi sur `main` ici) et QAH11 (`pwsh` absent).

**correction devis accepté poussée : fbf86f1d29**

**correction option poussée : 4a1cb3744b**

**Une capture HTTP touchée** : `GET_leads_panneau-appel.json`, une seule phrase, changée à la main (« l’étape du dimanche » au lieu de « la touche »).

## Lead signé : le devis accepté partout (essai 4, bloquant 2)

**Cause.** `GET ventes/conception/<lead>/` servait la dernière conception calculée, chiffrée sur le brouillon le plus récent.

**Règle unique.** Le devis vient de `crm.devis_selectors.devis_retenu_de`. Ses chiffres sont lus par `ventes/conception/devis_accepte.py::conception_servie_du_lead`, et le
kWc par `_devis_servi`, déjà lu par la fiche. Le montant reste `Devis.total_ttc`, qui suit déjà l'option acceptée.

| Route lue par la fiche | État | Test (`ventes/tests/test_qjr410_chiffres_document.py`) |
| --- | --- | --- |
| `GET ventes/conception/<lead>/` (carte « Conception », chiffres du dossier) | **corrigée** | `test_la_route_conception_sert_le_devis_accepte_et_son_option` |
| `GET crm/leads/<id>/` (`conception.kwc`, `conception.devis.kwc`, `devis[].total_ttc`) | déjà juste, figée | `test_la_fiche_et_la_liste_servent_le_devis_accepte_et_son_option` |
| `GET crm/leads/` (`devis[].total_ttc`) | déjà juste, figée | le même |
| `GET ventes/devis/?lead=` (`total_ttc`) | déjà juste, figée | `test_la_liste_des_devis_du_lead_sert_le_montant_de_l_option_acceptee` |

**Ce que la route sert pour un lead signé.** `valeurs` ne porte que l'option acceptée, source `devis`. Le retour est calculé sur son montant. `declencheur.raison` dit « Chiffres du
devis accepté <référence>, sans batterie. ». Clé ajoutée : `devis_accepte {id, reference, option, kwc, total_ttc}`. Les suppositions, la pose et « recalcul en cours » ne sont
plus servis : ils parlaient d'une autre installation. Une valeur que le devis ne porte pas vaut `null`. La version rangée, le PDF et les statuts ne changent pas.

**Attente de test changée, à savoir.** `test_r27_6_devis_accepte_…` figeait l'inverse : facture corrigée après la signature, la fiche affichait l'économie recalculée. Pour un devis
accepté, elle garde maintenant celle du devis. Un devis envoyé garde l'ancienne règle.

**Restes.** Un lead signé sans aucune conception rangée répond toujours « aucune » (le haut de fiche, lui, est juste). L'éditeur de devis lit la même route : sur un
nouveau brouillon d'un lead signé, il part des chiffres du devis accepté jusqu'à son premier aperçu (lu dans le code, pas essayé à l'écran).

**Contrôles sur `d430f908fe`, bases neuves.** CRM, reporting, installations, publicapi, roles, trash : 12 103 tests, 16 rouges, tous connus. `apps.ventes` : 12 861 tests,
36 rouges, les mêmes qu'au passage précédent. Sans la correction, 2 des nouveaux tests tombent (la route « Conception »). Gardes : les 7 rouges connus. `lint-imports` : 24 contrats
tenus. Fuzz non rejoué.

## Liste froide, `?page=` : rien à faire tenir avec `main`

Le sélecteur de `main` est `etat_liste_froide(company, user)` : il n'accepte pas `page` et ne sert ni `dossiers_total` ni `page_suivante`. La version paginée est sur `suivi/ecran-d`
(L5S-167). Passer `page` casserait la route, le déclarer seul au schéma serait faux : aucun code écrit. Quand leur branche sera sur `main`, il restera dans
`crm/cadence_lead_views.py::liste_froide` à lire `request.query_params.get('page')`, à le convertir en entier (leur sélecteur ramène tout autre type à la page 1), à le passer au
sélecteur et à le déclarer au schéma.

## Deux demandes du suivi (02/01/2027)

- **Texte d'aide de `Lead.decideur`** : « … qui pilote l’étape du dimanche en famille ». Migration `0170_libelle_question_decideur`, de libellé seulement ; la prochaine est
  donc **0171**. Un test vérifie qu'aucune question servie au panneau d'appel ne dit « touche » (`tests_cad152_panneau_saisie.py`). Empreinte déplacée : `Lead`.
- **`leads/deleguer/` et `lead_ids` (L5S-096)** : déjà fait, rien à changer. L'aperçu et l'écriture lisent `lead_ids`, et il n'existe pas d'ancien nom à garder : avant L5S-096
  la route ne choisissait pas de fiches. Preuve : `tests_cad54_reattribution.py::test_la_route_ne_confie_que_les_fiches_cochees`, vert.

## Puissance du devis accepté, devis retenu, import Odoo (02/01/2027)

| Point | État | Preuve |
|---|---|---|
| Option acceptée | la fiche du lead sert la puissance de l'option que le client a **acceptée** : 12 panneaux pour « sans », 16 pour « avec », sur un devis d'essai à deux options. Non accepté : l'option mise en avant, comme avant | `test_qjr410_chiffres_document.py::test_le_kwc_servi_au_crm_est_celui_de_l_option_acceptee`, rouge sans la correction (11,36 au lieu de 8,52) |
| PDF et statuts | inchangés : l'option est passée par la fiche seule (`puissance_kwc_du_devis(devis, option=…)`). Le même test vérifie que la puissance du document ne bouge pas à l'acceptation | même test |
| Limite | une taille **forcée** au registre du devis (`taille.kwc`, `taille.nb_panneaux`) prime toujours, acceptation comprise : c'est la règle D12, partagée avec le PDF | `domain/scenario.py` |
| Autres lecteurs | contrôle de cohérence, assistant et kWc rangé lisent encore l'option mise en avant : non changés, car le kWc rangé nourrit le PDF | |
| L5F-284 | une seule règle : `conception_pour_lead` appelle `crm.devis_retenu`. **Effet** : un devis refusé ou remplacé n'est plus servi ; sans devis retenu, `conception.devis` vaut `null` | `::test_le_devis_servi_suit_la_regle_unique_du_devis_retenu`, rouge sans la correction |
| Signé → Froid par Odoo | **déjà refusé**, aucun code à changer. L'alignement n'écrit rien et range le désaccord dans les reculs ; l'import n'écrit jamais l'étape d'une fiche existante | `tests_odoo_sync.py::test_signe_jamais_ramene_au_froid`, `tests_import_odoo.py::test_import_ne_touche_pas_l_etape_d_une_fiche_signee` |

Joués : 449 tests ciblés, dont tous les modules de test qui lisent cette puissance. 1 rouge connu de ce poste (PDF, rouge aussi sur `main`) et 1 test qui figeait la forme de l'appel, adapté puis vert. Gardes : les 7 rouges déjà listés. 

Suite complète sur `5c3770c513`, bases neuves :

- `apps.crm`, `reporting`, `installations`, `publicapi`, `roles`, `trash` : **12 103 tests, 19 rouges, 2 sautés**. 16 connus, et 3 essais de concurrence des chantiers, verts rejoués seuls (12 sur 12).
- `apps.ventes` : **12 855 tests, 36 rouges**, les mêmes qu'au passage précédent, déjà vus rouges sur `main` seul (fichiers, courriels, PDF).
- `lint-imports` 24 contrats tenus, `makemigrations --check` sans changement, `check_forme_code` OK, gardes : les mêmes 7 rouges. Le fuzz n'a pas été rejoué : aucune route n'a changé.
- `main` (PR 1832) n'est toujours pas fusionné ici : conflits d'écran, à trancher par la session fiche.

État au 02/01/2027. Aucune PR, rien écrit dans `frontend/`. Dedans : `main` 3ce938e915 et l'assemblage de la fiche (`l5-crm-fiche/fiche`).

## Message à l'orchestrateur, suite du 02/01/2027

Rien de ceci n'est dans la PR « liste + serveur » : cela part avec la fiche. Temps mesurés ici, sur 2 059 leads inventés ; ceux de l'ERP d'essai restent à prendre.

| Demande | État | Preuve |
|---|---|---|
| 1. Doublons, lenteur | cause : trois comptes par fiche (devis, activités, relances). Ils sont faits en lot : **4 802 requêtes et 2 598 ms avant, 5 requêtes et 201 ms après**, pour 1 200 fiches en groupes de trois ; réponse identique à l'octet près (399 430) | `tests_perf_n1_leads.py::TestDoublonsBudget` |
| 1. « 1 doublon trouvé sur 3 » | l'essai n° 3 dit autre chose : « sur 3 passes à l'écran, une réussie », les deux autres ayant échoué (erreur de chargement, 502). Téléphone, e-mail et nom étaient déjà bien rapprochés ; un test fige les trois. **Un vrai manque trouvé en cherchant** : l'atelier ignorait le numéro WhatsApp, que le contrôle avant création lit déjà. Corrigé, motif « même téléphone » | `tests_doublons.py::test_les_trois_cas_sont_trouves_ensemble`, `::test_whatsapp_clusters` |
| 2. L5F-047 | déjà fait dans 983c43471b : les deux reports appellent `reporter_depuis_la_fiche`. `reporter_prochaine_touche` n'est plus appelé par `fiche_ecritures.py` | `fiche_ecritures.py:656` et `:774` |
| 3. L5F-034 | les deux noms sont dans `serializers_communs.py` ; `serializers.py` ne contient que des ré-exports (une exception de forme, écrite sur sa ligne plus bas) | `check_forme_code` OK, empreintes inchangées |
| 3. L5F-044 | la clause « locataire sort aussi » est **périmée** : sorti par 8d736d3bba, il est revenu dans `views.py` par 7d39963d25, car la garde des droits exige l'action et son `get_permissions` au même endroit | en-tête de `geo_views.py`, `views.py::_droits_locataire` |
| 3. L5F-035 | **périmée** : elle comparait avant et après la PR 1752, fusionnée depuis ; les captures HTTP portent `exemple` et sont vertes | `tests_scission_golden.py` |
| 3. L5F-036 | **périmée** dans son texte (« prochaine = 0168 ») : `ls migrations` finit à `0169_libelles_raisons_de_parcage.py`, la prochaine est 0170 | `makemigrations --check` : aucun changement |
| 3. L5F-072 | **faite** : par lecture du code, aucun nom venu d'un module du suivi n'est sans lecteur, sur 120 noms de `services.py` et 219 de `selectors.py` | `test_facades` vert |
| 4. L5F-064 | commande prête, ci-dessous | `tests_perf_n1_leads.py::TestMesurerLecturesLeads` |
| 5. Liste lente | page 1 au serveur : **145 ms, 18 requêtes**, nombre qui ne dépend pas des leads ; aucun N+1. Page 30 : 206 puis 152 ms. Les 5,6 à 7,8 s ne viennent donc pas de cette requête seule : l'essai compte **22 appels avant la première ligne** et mesure lui-même la page 1 entre 562 et 1 151 ms. Le reste est l'ordre des appels de l'écran | `tests_yopsb13_lead_query_budget.py` |
| 6. Fiche client | « Signé » y était l'étape d'un chantier **annulé** : l'annulation est un drapeau à part, que `clients/<id>/documents/` ne lisait pas. Il dit maintenant « Annulé ». Signé → Froid en masse est refusé et laisse devis et chantier en place | `tests_sortie_signe_desaccepte.py::TestSortieSigneMasse`, `tests_refine.py::test_un_chantier_annule_le_dit` |
| 7. « [QUOTE_SENT] » | cause : le nom des fiches écartées était `str(lead)`, qui finit par la clé d'étape. Corrigé dans l'action en masse, la file WhatsApp et la notification de retour de visite ; `str(lead)`, lu par la corbeille, écrit le libellé. Gardés : les deux messages d'erreur de l'API publique, qui s'adressent à un développeur | même test que 6 |

**Commande pour l'ERP d'essai** (lecture seule : des GET dans une transaction PostgreSQL en lecture seule, annulée ; aucun nom affiché) :

```bash
python manage.py mesurer_lectures_leads --utilisateur <compte>
```

Elle sort en erreur si une recherche dépasse 300 ms (« fini quand » de L5F-064). Les seuils de la page 1 (500 ms), de `compteurs/` (300) et des doublons (2 000)
sont les nôtres. Ici, tous tenus : recherches 24 à 77 ms, `compteurs/` 12 ms. Avant de la jouer, faire `ANALYZE` : sans statistiques, la page 1 passe de 145 à 186 ms.

**Aussi dans ce lot** : la garde `check_raisons_froid` accepte que l'écran ne propose plus les trois motifs internes (`archive_odoo`, `liste_froide_sans_reponse`, `test`).
L'écran peut donc les retirer de `raisonsFroid.js`, où la liste est écrite.

**Recalcul après une facture (28 à 66 s à l'essai)** : le calcul seul prend 2,9 à 3,3 s ici ; la tâche attend d'abord 5 s (regroupement voulu), puis passe par la file `bulk`,
que deux processus partagent avec les autres tâches de fond. Le reste serait de l'attente en file ou un serveur chargé : **hypothèse, non vérifiée**.

**Pas fait** : le refus « injoignable exige 5 appels tracés » garde son texte ; des tests et un écran du suivi le citent.

**Empreintes déplacées** : `LeadViewSet.list`, `relances_ouvertes_de`, `cluster_match_keys`, `find_duplicate_clusters`, `apply_bulk_action`, `Lead`. Aucune capture HTTP touchée.

### Contrôles, 02/01/2027

| Commande | Tête de ce lot, 24ad2069a5 (`main` 3ce938e915 compris) | Assemblage de la liste, 749ab398bb |
|---|---|---|
| `manage.py test` : crm, reporting, installations, publicapi, roles (et trash pour la tête), base neuve | **12 100 tests, 18 rouges, 2 sautés** : les 16 connus et 2 essais de concurrence des chantiers, verts rejoués seuls (10 sur 10) | **12 049 tests, 16 rouges, 2 sautés**, tous connus |
| `manage.py test apps.ventes` | non rejoué sur cette tête | non rejoué ; 36 rouges du poste sur 12 813 à 25305752e4, les mêmes sur `main` |
| fuzz des 10 adresses | 11 328 cas, 0 constat | 11 301 cas, 0 constat |
| `lint-imports`, `makemigrations --check`, `check_forme_code` | 24 contrats tenus ; aucun changement ; OK | les mêmes, et `flake8`, `ruff` F,E9 propres |
| gardes | `ci_guards.py stage-names` : 7 rouges, les mêmes que plus bas | les trois gardes d'écran rouges ici sont **vertes** (leurs deux tests non rejoués) ; `check_raisons_froid`, `check_palier_seul`, `check_routes_appelees` vertes ; la liste entière n'y a pas été rejouée |

« Connus » : 15 rouges de ce poste (pas de stockage de fichiers) et `tests_ntadm42_licence_statut`, rouge aussi sur `main`.

**À trancher par la session fiche avant refusion** : `main` a reçu ensuite la PR 1832 (fc02e14ae5), non fusionnée ici. Elle entre en conflit avec l'assemblage de la fiche dans
`BarrePouce.jsx`, `ContextRail.jsx` (supprimé d'un côté, modifié de l'autre), `CorpsFiche.test.jsx`, `LeadWorkspace.jsx`, `NoteComposer.jsx` et `ClientList.test.jsx`. Côté
serveur, seuls `docs/CODEMAP.md` et `docs/openapi-schema.yml` sont en conflit, à régénérer.

## Contrôles de la tête partie avec la liste (983c43471b)

Commandes jouées sur `571b704cdd`, `main` e119d09cf1 fusionné ; le fuzz et `apps.ventes` sur `25305752e4`, dont le code serveur est le même à un
fichier de test du stock près. **Assemblage avec la liste** : `git merge-tree` de cette tête avec `claude/focused-ramanujan-syzdet`
(f1fef96ecc) ne donne aucun conflit, et son contenu sous `backend/` et `scripts/` est identique à celui-ci : ces résultats valent pour lui tant que
la session liste n'y ajoute pas de code serveur. À rejouer sur sa vraie tête.

| Commande | Résultat |
|---|---|
| `manage.py test apps.crm apps.reporting apps.installations apps.publicapi apps.roles --parallel 4`, base neuve (joué deux fois, avant et après la fusion de `main` : même résultat) | **12 049 tests, 16 rouges, 2 sautés** : les 15 de ce poste (pas de stockage de fichiers) et `tests_ntadm42_licence_statut`, rouge aussi sur `main` |
| `manage.py test apps.ventes` | **12 813 tests, 36 rouges**, tous rouges aussi sur `main` seul (3ce938e915), rejoués sur ce poste : pièces jointes, courriels, PDF et empreintes de rendu |
| fuzz de 10 adresses (`leads/`, `<id>/`, `deleguer`, `bulk`, `compteurs`, `doublons`, `appliquer-plan`, `resume-associe`, `log-interaction`, `kpi-premier-contact`) | **11 325 cas, 0 constat**. `deleguer` : 1 constat avant la correction du schéma, 0 après |
| `lint-imports` | 24 contrats tenus, 0 rompu |
| `flake8` (120 colonnes, comme la CI) ; `ruff check --isolated --select F,E9` sur les fichiers changés | propres. Le dépôt n'a pas de configuration `ruff` |
| `makemigrations --check` | aucun changement |
| `check_forme_code --base origin/main` | OK (`cadence_reponses.py` : 1 999 lignes) |
| `check_raisons_froid`, `check_palier_seul`, `check_routes_appelees` | OK ; 548 routes en dette (550 avant) ; aucune exception ajoutée |
| `ci_guards.py stage-names` | **7 gardes rouges** |

Les 7 gardes rouges. Cinq viennent de fichiers d'écran de l'assemblage de la fiche, à corriger par les sessions écran avant la PR :
`check_fetchallpages_taille_page` et son test (`LeadWorkspace.jsx:206`, `useOppositionContact.js:37`), `check_frontend_errors` et son test,
`check_test_placement` (`EtatVideVueLeads.test.jsx`, sans la ligne « Nouveau fichier car : »). Deux sont de ce poste ou de `main` : le lanceur
de gardes (ADEP21, rouge aussi sur `main`) et les scripts de nuit (PowerShell absent).

## À faire confirmer par Reda

**Signé → Froid en masse et par l'API publique.** La règle de Reda du 08/10/2026 laissait le lot sortir une fiche de « Signé » en dés-acceptant
son devis. L'orchestrateur a demandé le refus partout : c'est fait, et cela remplace cette règle pour le passage au Froid. Si Reda confirme,
corriger `docs/claude-memory/lead-sortie-signe-desaccepte.md`, qui dit encore l'inverse.

## Deuxième verdict du vérificateur et essai n° 3

| Point | État | Preuve |
|---|---|---|
| Puissance d'un lead signé | `GET leads/<id>/` : `conception.devis` est le devis **accepté** s'il existe, sinon le plus récent ; avec un accepté, `conception.kwc` est **sa** puissance, et `estime` n'est plus servi. Ni un brouillon ni une facture changée ne la remplacent. L'écran écrit donc « vendus ». La carte « Conception » (`ventes/conception/<lead>/`) montre toujours l'étude en cours | `tests_perf_n1_leads.py::test_la_pastille_sert_le_devis_accepte_puis_le_plus_recent` |
| « Recalcul en cours » | `conception.calcul_en_cours: true`, clé absente au repos | `::test_la_fiche_dit_qu_un_calcul_est_en_cours` |
| Signé → Froid | refusé dans la fiche (même en annulant un passage Froid → Signé), le lot, l'API publique et son import (409), le moteur et la synchro Odoo (sans effet). En lot : `skipped[]` porte la raison et `champ: "stage"` ; `erreurs.stage` dit « 2 fiches signées sont écartées : elles ne passent pas au Froid… » | `tests_sortie_signe_desaccepte.py` : `TestSigneVersFroidRefuse`, `TestSortieSigneMasse`, `TestSortieSigneApiPublique` |
| Route `leads/<id>/devis-auto/` | **retirée** (D-ACRM-6) : elle n'a jamais eu d'appelant, `checkDevisAuto` n'était lue nulle part et la branche fiche l'a supprimée. La règle reste servie par la fiche, clé `devis_auto` | `tests_devis_auto.py::TestDevisAutoServi` ; `check_routes_appelees` verte, aucune exception ajoutée |
| L5F-047 | fait : les deux reports passent par `report_touche.reporter_depuis_la_fiche` | `tests_alea_patch_atomique.py`, `tests_mry10_journal_rappel.py`, `tests_acrm_touche_atomique.py` |
| L5F-266, remarques SS33 | toujours absentes : aucune branche `suivi` poussée ne contient `remarques_views.py` | recherche du 02/01/2027 |
| `compteurs/` | cause trouvée et corrigée, tableau suivant | |

**Pour la session liste, L5F-076** : `GET leads/kpi-premier-contact/` rend `"portee": "equipe"` (écrire « toute l'équipe ») ou `"portee": "vos_leads"`
(écrire « vos leads »). La clé est toujours là, jamais nulle.

**Pour la session moteur, « Annuler le Froid »** : aucune route n'existe, seulement le service
`fiche_ecritures.annuler_passage_au_froid(lead, user) -> bool`. À une fiche près, l'écran peut déjà l'obtenir avec `PATCH leads/<id>/`
`{"stage": "<étape d'avant>", "undo": true}`. Pour le lot ou le suivi, il faut une route qui appelle le service, côté suivi (L5S-089).

**Pour les sessions écran** : ne plus proposer « Froid » sur une fiche signée (fiche, liste, carte, lot), et remplacer les deux tests de
`LeadsPage.gestes.test.jsx` qui tiennent ce passage pour réussi.

**Pour le plan du propriétaire du devis automatique** : « Devis auto » crée un brouillon dont l'alerte dit « ce panneau ne convient pas à cet
onduleur ». Relevé à l'essai n° 3, non étudié ici, hors lot.

### `compteurs/`, avant et après

2 059 leads, 1 031 devis, trois processus. « Avant » est le code joué à l'essai n° 2 (6e66b0ddd). Une base fraîchement restaurée n'a pas de statistiques
PostgreSQL tant que `ANALYZE` n'est pas passé : c'est là que la lenteur apparaît.

| Cas | Avant | Après |
|---|---|---|
| seul, 7 requêtes, statistiques à jour | 16 à 20 ms | 12 ms |
| seul, 7 requêtes, **sans statistiques** | **242 ms** | **12 ms** |
| à l'ouverture de la liste, avec / sans statistiques | 0,07 / 0,28 s | 0,06 / 0,06 s |
| pendant la lecture de la liste, avec / sans | 0,05 / 0,64 s | 0,07 / 0,34 s |
| liste entière (42 pages), avec / sans | 6,2 / 19,2 s | 3,3 / 19,5 s |

La requête croisait la table des leads avec elle-même : 2,1 millions de comparaisons. Les 27 à 40 s ne sont pas reproduites telles quelles, mais la
liste sans statistiques donne déjà 19 s. **Passer `ANALYZE` sur l'ERP d'essai avant de mesurer.** La liste elle-même, les doublons et les
recherches sont traités après cette poussée.

## Suite de l'essai à l'écran n° 2

Mesures sur une base locale de 2 059 leads et 1 031 devis, dont un tiers au poids de la production (1,2 Mo de dessin et d'étude par devis), serveur à
trois processus. Rien n'a été mesuré sur l'ERP d'essai.

| Point | Constat | Après |
|---|---|---|
| 1, ouverture de la fiche | pas de N+1 : douze lectures, dont onze ramenaient les devis entiers (dessin du toit, étude) sans les lire. Onze d'entre elles, l'une après l'autre : 2,0 s ; `client-match` seul : 14,2 s, mais avec 1 030 devis sur un même client, un cas grossi qui n'existe pas en vrai ; `GET leads/<id>/` 359 ms, 22 requêtes | les onze : 0,49 s ; `client-match` 20 ms ; `GET leads/<id>/` 66 ms, 22 requêtes |
| 2, compteurs | `leads/compteurs/` n'est pas la route lente : 7 requêtes, 16 ms, et moins de 0,1 s pendant que la liste se charge. Ce qui occupait le serveur : les 42 pages de la liste, 688 ms la première | une page : 159 ms ; la liste entière : 6,8 s puis 3,4 s. La cause des 27 à 40 s n'est **pas reproduite** : relever la durée de `compteurs/` dans le journal du serveur d'essai |
| 3, puissance ancienne | `GET ventes/conception/<lead>/` disait déjà `perimee: true` (« Recalcul en cours »), mais pas la fiche | `GET leads/<id>/` porte `conception.calcul_en_cours: true` tant que le calcul est en file ou en cours ; clé absente au repos. Le délai du calcul n'a pas changé |
| 4, 12,78 kWc | le chiffre faux vient de l'**écran** : `signeOptions.js:53` additionne les panneaux de toutes les lignes et multiplie par 0,71. Le serveur ne rendait pas la puissance par option | `comparaison_options.sans.kwc` et `.avec.kwc`, ceux du document : l'écran doit les lire, pour la fenêtre « Signé » et pour le CO₂ |
| 5, questionnaire | aucun GET n'écrit. Le lien naît du `POST questionnaire-lien/` que l'écran envoie à l'ouverture du **dialogue**, pas de la fiche | à l'écran : n'envoyer ce POST qu'au clic |

Tests : `tests_perf_n1_leads.py::TestLecturesDeLaFicheLegeres` (quatre), `test_yopsb13_devis_query_budget.py` (puissance par option).
Les lectures restent possibles partout : les gros blocs sont différés, pas retirés.

**PEM26, sortie `crm/leads/` instable** : corrigé, `pk` départage deux activités du même jour dans `_next_activity_map` et `get_next_activity`. Le test demandé passait
déjà sans la correction (PostgreSQL lisait par l'index) ; il force la lecture de la table et devient rouge sur chacune des deux lectures. Les autres lectures
d'activités du CRM comptent ou ne prennent que la date. Un départage manque aussi dans des étapes de relance (`cadence_reponses.py:211`,
`cadence_plan.py:1050`, `cadence_initialisation.py:390` et `485`) : fichiers du suivi, non touchés.

## Question pour le fondateur (L5F-267), rien n'est changé en attendant

« Quand un client accepte une visite au téléphone, faut-il ajouter au score de sa fiche les 3 points "client joint au téléphone" ? »
Aujourd'hui, et toujours ici : 3 points pour un appel « joint » ou « intéressé », 0 pour « visite acceptée ». Avec oui : 3 points aussi, et la
fiche peut atteindre plus tôt le seuil d'attribution automatique. Les comptes, eux, sont alignés : sur trois fiches (joint, intéressé, visite
acceptée), les signaux en comptaient 2 et en comptent 3, comme le cockpit et le contrôle ; les fiches qui gagnent les points restent 2.

## Les quatre libellés du Froid, texte exact du serveur

| Valeur stockée | Libellé |
|---|---|
| `injoignable` | Injoignable après plusieurs essais |
| `pas_maintenant_sans_date` | Projet repoussé |
| `trop_cher` | Trop cher pour lui |
| `achete_ailleurs` | Déjà équipé |

La garde `check_raisons_froid` est verte : l'écran de la fiche, fusionné ici, porte ces mots. Les lignes d'historique
écrites avec les anciens mots restent lisibles et annulables.

## Demandes de la campagne suivi

| Demande | État | Preuve |
|---|---|---|
| 1, refus Signé → Froid | fait sur tous les chemins (voir en tête) | `tests_sortie_signe_desaccepte.py::TestSigneVersFroidRefuse`, `tests_mry10_journal_rappel.py::test_fiche_signee_garde_ses_protections` |
| 2, `lead_ids` dans `leads/deleguer` | fait, lecture et écriture, 1 à 200 fiches | `tests_cad54_reattribution.py::test_la_route_ne_confie_que_les_fiches_cochees` |
| 3, `?owner=` sur la liste | fait | `tests_yopsb13_lead_query_budget.py::LeadListeParResponsableTests` |
| 4, liste froide | fait : le schéma annonce 30 ; `dossiers` était déjà servi | `tests_mry30_suivi_placement.py::test_lire_montre_les_dossiers_puis_en_prendre_plus_de_cinq` |
| 5, `CadenceFrise` sans 09:00 | à la session écran | |
| 6, annuler un passage au Froid | service prêt : `fiche_ecritures.annuler_passage_au_froid(lead, user) -> bool` ; le suivi doit l'appeler (L5S-089) et décide du délai | `tests_suivi_e19_parquer_au_froid.py`, trois tests `annuler_le_passage_au_froid` et `une_veille_d_avant` |
| 7, libellés `ParcRaison` | fait au serveur, tableau ci-dessus | `test_les_anciens_libelles_de_l_historique_restent_lisibles` |
| 8, mot « moteur » à l'écran | à la session écran | |
| L5S-223, nombre de clients | pas de route neuve : `clients/?page_size=1` rend déjà le nombre dans `count`, avec une seule fiche ; pour les leads, `leads/compteurs/`. Une route sans appelant aurait rendu sa garde rouge | `tests_fg_features.py::test_l5s223_le_nombre_de_clients_sans_les_telecharger` ; à l'écran de s'en servir (`CrmCockpit.jsx`) |
| L5S-225 et 250, `sla-breach` réduit | déjà sur `main` (L5F-278) : `?resume=1` rend le total et 10 lignes ; l'écran l'appelle déjà | `tests_fg_features.py::test_l5s225_948_fiches_sous_100_ko` ; temps à relever sur l'ERP d'essai |
| L5S-252 et 260 | écran, à la session moteur : `features/crm/module.config.jsx` et `PlanifierVisiteModal.jsx` | |
| vocabulaire « touche / cadence » | fait : six phrases disent « étape » et « suivi de relance » | `tests_cad49_relance_en_masse.py` |

`annuler_passage_au_froid` rend `False` sans rien écrire si la fiche n'est pas au Froid, est perdue, est née au Froid ou venait de Signé. Par le lot ou le
suivi, la date d'une veille antérieure n'est écrite nulle part : la fiche ressort sans veille, la date n'est pas devinée.
Reste aussi à l'écran : « Préparer une touche » (`useCarte.js:45`).

**L5F-286** (`devis_auto.py`) : la ville de rattachement situe la fiche ; `tests_devis_auto.py::test_l5f286_la_ville_de_rattachement_situe_le_lead`, rouge avant, vert après.

## Captures HTTP qui ont bougé

| Tâche | Captures | Différence exacte |
|---|---|---|
| L5F-248 | 48 fichiers de `golden/scission_crm_http/` (toutes les réponses qui rendent une fiche, `sla/GET_leads_sla-breach.json` compris) | une clé ajoutée par fiche : `"jours_ouvres_retard": 0`. Aucune autre ligne |
| L5F-198 | 53 fichiers de `golden/scission_crm_http/` | le seul libellé : « facture hiver » devient « Facture mensuelle (MAD/mois) » ; dans `GET_leads_panneau-appel.json`, aussi « facture ete » en « Facture Été (MAD/mois) » |
| fusion de `main` | `POST_relance-etapes_annuler-report.json` | l'identifiant figé `ligne?#1` devient `etape#1` |
| L5F-076 | `GET_leads_kpi-premier-contact.json` | une clé ajoutée : `"portee": "equipe"` |

Ajoutées par script à côté de la clé voisine, jamais par `UPDATE_GOLDEN`. Les scènes d'écriture (L5F-067, L5F-071) n'ont pas bougé.

Un autre gel a bougé, sans être une capture HTTP : `golden/services_split_scenario.json` (L5F-071, et le libellé de la note Meta pour L5F-198). Une action en masse signe la fiche et
calcule son score : sur sept étapes du scénario et deux fiches, `saisies_humaines` passe de vide à `["stage"]`, `score` de vide à 18 et
`updated_by` de vide à l'auteur. Rien d'autre.

## Ce que l'écran doit faire

- **L5F-248** : lire `jours_ouvres_retard` sur la fiche et la liste (pastille « 7 j »). Vaut 0 quand `touche_en_retard` est faux, au moins 1 sinon.
- **L5F-076** : `portee` vaut `equipe` (écrire « toute l'équipe ») ou `vos_leads` (écrire « vos leads »).
- **L5F-069** (lot 2) : appeler `POST leads/<id>/discussion-ouverte/`. La garde « aucune route servie sans appelant » reste rouge d'ici là.
- **L5F-291** : lire les booléens du module désactivé ; le serveur est fait.

## Tâches

Les chemins sont relatifs à `backend/django_core/apps/crm/`.

| Tâche | État | Preuve | Reste |
|---|---|---|---|
| 002 | fait | six captures `ECR_modification_*`, `tests_scission_golden.py::ScissionGoldenEcrituresTests.test_modification` ; sabotage : règle « perdu exige un motif » neutralisée, la scène « perdu sans motif » est rouge ; règle remise, vert | rien |
| 022, 023, 024, 299 | fait avant ce lot | `tests_yopsb13_lead_query_budget.py:189` (chaque nombre), `:222` (portée), `:251` (5 et 60 leads), `:262` (contrat), `:283` (filtres), `:199` (fiches masquées) | 299 : l'écran |
| 030, 051 | fait | `check_stages.py` et `check_naive_datetime.py` verts | rien |
| 031 | fait | `deleguer` et `liste_froide` dans `cadence_lead_views.py`, droits compris ; `tests_cad54_reattribution.py::DelegationDesDossiersTests` (deux étapes avant, deux après) ; gels de routes et de droits inchangés | rien |
| 032 | fait | plafond des réveils dans `cadence_config.py`, importé par `tasks.py` ; `tests_alea_reveil_saisonnier_beat.py` | rien |
| 050 | fait | `resume_associe` dans `chatter_views.py` ; gels inchangés | rien |
| 052, 053, 055, 056, 057 | fait | `models.py` passe de 3 017 à 1975 lignes ; 40 symboles de module comparés en AST avant et après : identiques ; `makemigrations --check` : aucun changement après chaque déplacement ; base créée depuis zéro par les tests | rien |
| 054 | fait | contrat `crm-split-models-decoupled` ; un `from apps.stock.models import Produit` écrit exprès dans `models_activite.py` le rend rouge ; aucun `ignore_imports` | rien |
| 067 | fait | `fiche_ecritures.enregistrer_geste` ; `reattribuer_lead` y passe quand une personne agit, pas quand l'attribution est automatique ; `tests_bulk.py::test_les_gestes_passent_tous_par_la_meme_porte`, `tests_cad54_reattribution.py::test_la_route_ne_confie_que_les_fiches_cochees` | rien |
| 071 | fait | `tests_bulk.py::test_perdu_et_rouvert_memes_effets_fiche_et_lot` : aucune colonne du lead, aucune relance ne diffère | rien |
| 076 | fait | `tests_mry19_premier_contact.py::test_chacun_voit_le_chiffre_de_sa_portee` | l'écran |
| 198 | fait | un seul libellé, `activity.libelle_du_champ` : journal, devis automatique, note Meta, panneau d'appel ; `tests_alea_chatter_champs_fiche.py`, `tests_devis_auto.py` | rien |
| 248 | fait | même nombre que la file du suivi, congés du responsable compris ; `tests_alea_retard_unique.py::test_jours_ouvres_de_retard_le_nombre_de_la_file_pendant_un_conge` et `..._requetes_constantes` ; contrat `lead_workspace.json` | l'écran |
| 264 | fait | `views_assistant.py` lit `ordre_prochaine_touche()` ; `tests_cockpit_file.py::test_les_neuf_copies_rendent_le_meme_ordre` | rien |
| 265 | fait | `tests_cad49_relance_en_masse.py::test_trois_leads_deux_reportes_le_rappel_promis_ecarte` : deux reportés, un écarté, la date promise ne bouge pas ; même règle pour effacer | rien |
| 266 | fait pour les absences, pas pour les remarques | les routes `relance-etapes/absences/`, `absences/apercu/` et `absences/<id>/` sont servies par `AbsencesActionsMixin` : aucune ligne à ajouter dans `urls.py` ; `remarques_views.py` n'existe dans aucune branche `suivi` poussée | le suivi doit écrire les remarques (SS33) |
| 267 | fait, comptes seulement | `tests_cad133_score_comportement.py::test_joint_la_meme_definition_que_le_cockpit_et_le_controle` ; le même test vérifie que le score ne change pas | question au fondateur, en tête |
| 277 | fait | `test_lead_detail_chatter.py:165` et `:189` ; trace des 20 passages sous « Contrôles » | rien |
| 288 | fait | `tests_acrm_referentiels.py:177-271` (valeurs) et `:287-317` (budget) | rien |
| 292 | fait par le suivi | `cadence_touche.annuler_touche_relance` appelle déjà `retirer_premier_contact_annule(lead, *, traite_le, cloture_pk)` ; `tests_mry19_premier_contact.py::RetirerPremierContactAnnuleTests` | rien |
| 293 | fait | `reporting/pipeline.py` lit `crm/devis_selectors.py::devis_retenu_de` ; `tests_acrm_pipeline_pondere.py::test_les_montants_lisent_le_devis_retenu` | rien |
| 284 | fait | serveur prouvé au lot 2, filles 292 et 293 faites | rien |
| 289 | fait au lot 2 | `docs/plans/PLAN_AUDIT_TRANSVERSE.md` | rien |
| 064 | mesuré ici, pas sur l'ERP d'essai | 1 500 leads inventés, cinq recherches, six mesures chacune : médiane de 35 à 109 ms, pire cas 445 ms, requête la plus lente 17 ms ; aucun index posé | relever le temps sur l'ERP d'essai (300 ms au plus) |
| 072 | fait | les noms retirés par le suivi (L5S-029, L5S-030) ne sont plus cités nulle part ; 18 noms de `cadence_selectors` que personne ne lisait par `selectors.py` sont retirés de cette façade ; les deux gels verts | rien |
| 047 | fait | voir en tête | rien |
| 035, 036, 044 | texte périmé | voir « Textes à corriger » | l'orchestrateur |

## Totaux qui changent (L5F-293)

Liste à blanc des chiffres, sans montant : la production n'a pas été lue.

- Pilotage, « Gagnés » (valeur) ; entonnoir du pipeline (valeur par étape) ; prévision pondérée ;
- tableau commercial, valeur par étape ; carte « Mes équipes », pipeline brut et pondéré.

Ils ne bougent que pour un lead dont le dernier devis n'est pas le devis retenu : signé puis brouillon (le montant redevient celui du
devis accepté), ou dernier devis refusé (le devis précédent encore valable, sinon 0).
« Perdus par motif » garde le dernier devis, même refusé : un devis refusé n'est jamais retenu, la perte aurait toujours valu 0.

## Effets à connaître

- **L5F-067 et 071** : une action en masse signe maintenant la fiche (auteur, date, champs saisis à la main) et recalcule le score, comme
  la fiche. Elle peut donc aussi déclencher l'attribution automatique, et une relance posée en lot est gardée comme une date saisie.
- **L5F-071** : rouvrir un lead perdu depuis la fiche retire son motif de perte, comme le faisait déjà le lot. L'historique garde l'ancien.
- **L5F-265** : le lot refusait déjà toute étape ouverte ; il donne maintenant la bonne raison quand un rappel est promis.

## Décisions prises

- **248** : la pastille `touche_en_retard` suit maintenant ce nombre. Pendant un congé du responsable, une fiche peut donc ne plus la porter alors
  que les filtres et compteurs « en retard », qui ne lisent pas les congés personnels, la comptent encore.
- **Demande 1** : tous les chemins refusent. Le chemin en deux temps reste ouvert : sortir de Signé, puis passer au Froid.
- **076** : la mention suit la portée du rôle. Un rôle sans limite de portée lit « toute l'équipe », même s'il n'est pas Directeur ; un
  commercial qui encadre compte aussi les leads de son équipe, avec la mention « vos leads ».
- **056** : les valeurs par défaut des jetons restent dans `models.py`, comme celles de la salle de vente, car les migrations les y nomment.

- **057, hors périmètre strict** : le lecteur de contrats (`scripts/check_api_shapes.py`, `check_choices_declares.py`) ne suivait pas `choices=Lead.Canal.choices` quand `Lead`
  vient d'un autre fichier ; le déplacement effaçait 16 listes de valeurs de `docs/api-contracts.md`. Il les suit maintenant, et en trouve deux
  de plus (`statut_legacy`, chantiers). Test rouge avant : `scripts/tests/test_check_api_shapes.py::test_choix_d_une_enumeration_imbriquee_dans_une_classe_importee`.

## Empreintes bougées, une par une

| Gel | Symboles | Tâche |
|---|---|---|
| `services_split_ast.json` | `_enrichir_meta_trace`, `appliquer_champ_automatique` | 198 |
| `services_split_ast.json` | `apply_bulk_action` | 265, 067, 071 |
| `services_split_ast.json` | `appliquer_stage_lead` | 067 |
| `ast__views.py.json` | `LeadViewSet.perform_update` | 067 |
| `ast__serializers.py.json`, `serialiseur__LeadSerializer.json` | `LeadSerializer`, champ `jours_ouvres_retard` | 248 |

Après la relecture :

| Gel | Symboles | Tâche |
|---|---|---|
| `ast__views.py.json` | `LeadViewSet.list`, `ReportToucheEchoue` | demandes 3 et vocabulaire |
| `ast__models.py.json`, `modele__Lead.json` | `Lead` (quatre libellés) | demande 7 |
| `services_split_ast.json` | `MOTIF_BULK_CADENCE_ACTIVE` | vocabulaire |
| `services_split_ast.json` | `reattribuer_lead` | 067 |
| `services_split_ast.json` | `_ensure_meta_form_note` | 198 |
| `ast__serializers.py.json` | `LeadSerializer` | 248 |
| `ast__selectors.py.json`, `facade__selectors.json` | `__all__` et 18 noms en moins | 072 |
| `ast__views.py.json` | `LeadViewSet._next_activity_map`, `LeadViewSet.get_queryset` | PEM26 ; essai n° 2, point 1 |
| `ast__serializers.py.json` | `LeadSerializer` | PEM26 |
| `ast__views.py.json`, `routes__` et `permissions__LeadViewSet.json`, `_URL_A_PLAT` | `LeadViewSet.resume_associe`, routes `devis-auto` retirées (370 → 368 adresses) | devis-auto, `palier_seul` |
| `ast__serializers.py.json` | `LeadSerializer` | devis-auto |
| `services_split_ast.json` | `reattribuer_lead` | budget de lignes, sans effet |
| `services_split_ast.json` | `apply_bulk_action`, `avancer_stage_lead_vers`, `update_lead_from_public_api` | refus Signé → Froid |

Aucune capture HTTP n'a bougé depuis la relecture.

**Un droit a changé** : `POST leads/<id>/resume-associe/` exige maintenant `crm_modifier` ; un rôle qui n'a que `crm_creer` reçoit 403.

## Lignes cochées qui portent une exception de la garde « forme du code »

La garde refuse un nouveau ré-export dans `models.py`. Quatre noms y sont exigés par le gel `facade__models.json`, et la garde ne reconnaît
pas une constante déplacée. L'exception est écrite sur la ligne de la tâche, comme la garde le prévoit ; à reporter dans `TACHES.md`.

- [x] **L5F-052** Validateurs dans `models_validateurs.py`. Exception C20 : FACADE backend/django_core/apps/crm/models.py::IDENTITE_ENTREPRISE_REQUIS_POUR car : nom exigé par le gel de façade. Exception C20 : FACADE backend/django_core/apps/crm/models.py::RELEVE_CONSO_CLES_MOIS car : nom exigé par le gel de façade. Exception C20 : FACADE backend/django_core/apps/crm/models.py::RELEVE_CONSO_SOURCES car : nom exigé par le gel de façade.
- [x] **L5F-057** Satellites dans `models_satellites.py`. Exception C20 : FACADE backend/django_core/apps/crm/models.py::TenantModel car : nom exigé par le gel de façade.

## Textes à corriger dans `TACHES.md`

Texte à recopier tel quel :

- [x] **L5F-034** `serializers.py` ne contient plus que des ré-exports. Exception C20 : FACADE backend/django_core/apps/crm/serializers.py::nom_affichable_responsable car : nom lu par les fichiers du suivi (`controle_suivi.py`, `file_suivi.py`, `controle_listes.py`), qui ne sont pas à nous.
- [x] **L5F-035** Sans objet : la PR 1752 est fusionnée et les captures portent déjà `exemple`. Fini quand : les captures HTTP sont vertes sur `main`. (S-08, S-47)
- [x] **L5F-036** Tailles, budgets et numéro de migration relevés le 01/01/2027. Fini quand : prochaine migration du CRM = 0170 (`ls migrations` finit à 0169) ; `models.py` 1 975 lignes, `views.py` 596, `serializers_lead.py` 1 380, `fiche_ecritures.py` 898, `fiche_bulk.py` 773 ; budgets 15 et 16 verts. (S-08)
- [x] **L5F-044** Sortir GPS, ville et références proches dans un mixin de `geo_views.py` (neuf) ; `locataire` reste dans `views.py`, comme l'explique l'en-tête de `geo_views.py`. (CRXB8, S-14, S-28)
(L5F-047 : texte d'origine gardé, la tâche est faite.)

## Contrôles des poussées précédentes

- **Suite** (`apps.crm`, `apps.reporting`, `apps.installations`, `apps.publicapi`) au commit `b144a5abe5`, `main` 0bf8ae9939 compris : 11 795 tests, 19 rouges.
  15 sont ceux déjà relevés sur `main` sur ce poste (pièces jointes, PDF, OCR : pas de stockage de fichiers). 3 tests de concurrence des chantiers manquent de
  mémoire Postgres quand la suite tourne en parallèle : verts rejoués seuls (10 sur 10). Le dernier, `tests_ntadm42_licence_statut`, est rouge aussi sur `main`.
  `apps.visites`, au commit `657adc579a` : 122 rouges, les mêmes 122 sur `main` d9ad2c2444 (photos, pas de stockage).
- **Suite après l'essai n° 2**, au commit `e7f920d3a1` : `apps.crm`, `apps.reporting` et les tests `ventes`, calepinage, chantiers et agent qui lisent
  les fonctions touchées, 10 417 tests, 11 rouges. 6 sont dans la liste connue de ce poste ; 4 (`test_acal_roof_image_proxy`) demandent le stockage de
  fichiers et 1 (`test_acal_liste_forme`, tri par titre) dépend du classement de la base locale : les 5 sont rouges aussi sur `main`. La suite `ventes` entière n'a pas été jouée ici : la CI la joue.
- **L5F-277, 20 passages** : `test_historique_departage_le_meme_instant_par_l_identifiant` et `ScissionGoldenEcrituresTests.test_roles`, 20 fois de suite : 20 OK.
- **Gardes** au même commit, quatre rouges : les libellés du Froid et leur test (L5F-301, attendent l'écran) ; le lanceur de gardes
  (`test_feuille_neuve_jugee_par_les_tests_de_logique_pure`, rouge aussi sur `main`) ; les scripts de nuit (PowerShell absent ici). « Route sans appelant » et
  « version en vigueur » sont vertes.
- `lint-imports` : 24 contrats tenus. `check_forme_code` : conforme. `makemigrations --check` : aucun changement. Schéma, contrats, CODEMAP et carte de l'assistant régénérés par les scripts.
- Pas vérifié : rien n'a été joué sur l'ERP d'essai ni dans un navigateur.

prêt pour refusion : d430f908fe
