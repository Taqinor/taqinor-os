# Vérification adverse — reprise cloud/ci-ete (f79ea712c0..32f92f5474)
Tête : 32f92f5474 · base de fusion : 2909ce1b8b · copie : scratchpad/verif-ciete-r (archive de origin/cloud/ci-ete) ;
copie de la base : scratchpad/verif-base-r (archive de 2909ce1b8b). Worktree de la lane et wt-base25 non touchés (`git status` vide).
Base de test RAPIDE `test_erp_vete` (`clone-db.sh vete rapide`). Sondes à moi : `apps/ventes/tests/test_zz_verif_ciete.py` (copie seulement),
`verif-base-r/.../test_zz_verif_base.py`, `vr-scripts/preuve.py` (copie de preuve_ete2.py + 1 cas), log `vr-preuve_phase2.log`.

## Module touché
`manage.py test apps.ventes.tests.test_ciq118_etude_ci_preview --keepdb --noinput` → « Ran 67 tests in 14.865s / OK ».

## Q1 — B1 corrigé : OK
- Règle : `etude_ci.py::ete_de_la_fiche_lu`. Sans devis ou statut brouillon ⇒ True. Sinon trace D-CIQ-28 de l'étude rangée.
- Sonde `SondeCiEte.test_q1_brouillon_reappliquer_lead_lit_l_ete` : brouillon rangé sans été, puis été saisi sur la fiche.
  - Rafraîchissement non forcé : étude identique (True).
  - « Reprendre les valeurs du lead » (`pipeline::reappliquer_lead`) : mois changés [4..9] (mai→oct), trace True.
- Test de la lane `test_brouillon_range_avant_l_ete_prend_l_ete_au_recalcul` (recalcul forcé) : vert dans les 67.
- V+1 : `test_envoye_revise_la_v_plus_1_brouillon_prend_l_ete` (`reviser_devis`) est vert : la V+1 lit l'été, la V1 envoyée reste identique.
  `revision_visite_ci` : non exécuté. Il passe par le statut brouillon de la V+1, donc par la même règle (lecture).

## Q2 — un émis bouge-t-il ? OK (aucun chiffre ne bouge par la règle)
- Preuve sur deux arbres (`vr-scripts/preuve.py`, base test_erp_vete) :
  - phase 1 : 9 devis rangés par le code de 2909ce1b8b, dont un cas ajouté « brouillon rangé PUIS envoyé sans recalcul » ;
  - phase 2 : sur la branche, rendu seul, rafraîchi, recalcul forcé ;
  - envoyé, envoyé été = hiver, envoyé coché sans montant, accepté, refusé, expiré, non coché : « 128 clés, écarts : aucun » à chaque fois, et « étude rangée identique après recalcul forcé : True » ;
  - brouillon_puis_envoye : rendu seul et rafraîchi sans écart. Au recalcul forcé, écart seulement sur `.etude.etude_ci.hypotheses` ;
  - brouillon : les économies changent au recalcul forcé, comme D-CIQ-28 le veut.
- L'écart d'hypothèses vient de `base_production` (ACAL1195), retirée au recalcul forcé d'un envoyé. Ce comportement existe déjà avant la branche, et aucun chiffre ne bouge :
  - sonde `SondeDiff` (branche) : « hypotheses retires ['base_production'] ajoutes [] », bilan égal ;
  - sonde `SondeBase` sur 2909ce1b8b : « hyp avant [..., 'base_production'] apres [...sans] bilan identique True ».
- Sonde `test_q2_range_sans_trace_puis_emis` (envoyé, accepté, refusé, expiré ; étude rangée avant l'été) :
  - non forcé : (étude, rendu) = (True, True) ;
  - forcé : bilan égal (assertion verte) ; seuls `base_production` et l'alerte interne `facture_ete_non_lue` diffèrent ;
  - `reappliquer_lead` sur l'envoyé : « mois identiques: True ».
- Retour envoyé → brouillon : je n'en trouve aucun. Le seul passage vers brouillon est `cycle_vie.py` l.1844 (sœur refusée restaurée) : `ENVOYE if soeur.date_envoi else BROUILLON`, donc jamais pour un devis déjà envoyé.
  `regles_calcul_ecarts_dryrun.py` l.79 ne change le statut qu'en mémoire, dans une transaction annulée, et seulement pour l'étude horaire.
- L'envoi (`envoi.py`, `geler_document_engage`) ne recalcule pas l'étude.

## Q3 — aperçu contre devis créé : OK
Sonde `test_q3_apercu_et_devis_meme_conso` : « conso apercu == devis: True », et les mois d'été diffèrent de l'hiver (True).

## Q4 — test réécrit : vraie correction, pas un affaiblissement
- `git diff 2909ce1b8b..origin/cloud/ci-ete -- '*tests*'` (lignes retirées) donne :
  - l'ancien `test_acal1227_ete_different_…`, déjà jugé légitime au premier tour ;
  - l'import de `Lead`, ré-importé avec `Client`.
- `git diff f79ea712c0..` : seules sont retirées les égalités champ par champ du test qui figeait B1. Elles sont remplacées par des assertions plus fortes : les mois qui changent = `MOIS_ETE_FACTURE`, la trace est présente, l'alerte est absente.
  L'assertion du message ACAL1227 est gardée, sur la V1 envoyée.
- Le retrait de `base_production` dans `test_brouillon_range_avec_l_ete_puis_envoye_ne_bouge_plus` est étroit, et ce comportement existe déjà sur la base (voir Q2).

## Q5 — commande `acal_dryrun_ete_ci` : OK
- Aucune écriture, avec données :
  - sonde `SondeDryrun` : 730 tables, nombre de lignes et md5 du contenu avant / après → « changees [] » ;
  - commande réelle (`manage.py acal_dryrun_ete_ci`, puis `--company 1`, sur test_erp_vete) : rc=0. Le `pg_dump --data-only` avant / après ne diffère que par le jeton `\restrict` de pg_dump, qui change aussi entre deux dumps sans commande.
  - Refus d'un UPDATE : test de la lane, vert.
- Sortie : seulement l'identifiant du devis, celui de la société, la clé 1230 et des comptes (« nombres sortis ['0','1','1230',pk,pk,co] »). Aucun montant, aucun nom.
- `--company` filtre. Sans l'option, la commande parcourt toutes les sociétés : c'est voulu (commande d'exploitation, identifiants seulement).
- Même prédicat que B1 : la commande importe `etude_ci._trace_ete`, ce n'est pas une seconde définition, et elle classe par statut.
  Sonde : le devis listé « changerait » a `ete_de_la_fiche_lu` = True (brouillon), celui listé « ne bouge pas » a False (expiré).

## Q6 — gardes : OK
- Le diff touche 4 fichiers seulement (2 de domaine ventes, 1 commande, 1 test) : aucun golden, aucune liste d'exceptions, aucun `contract_samples`.
  Aucune ligne ajoutée ne cite `calepinage`. Les seuls imports de `models` ajoutés sont dans la commande (`apps.ventes.models`, la même app) et dans le test.
- `lint-imports` → « Contracts: 22 kept, 0 broken. »
- Mutant A, brouillon décidé par la trace (`if devis is None:`) → « Ran 11 tests … FAILED (failures=5) », dont `test_brouillon_range_avant_l_ete_prend_l_ete_au_recalcul` et `test_envoye_revise_la_v_plus_1…`.
- Mutant B, un émis lit toujours l'été (`return True`) → « FAILED (failures=2, errors=1) », dont `test_devis_envoye_sans_etude_rangee_reste_sur_l_hiver`.
- Fichier restauré (`cmp` OK, identique à la branche).

## Facultatif
- `test_ciq118_etude_ci_preview.py::test_etude_rangee_garde_son_rendu_champ_par_champ` l.1135 : `assertNotIn(SOURCE_ETE_LUE, json.dumps(...))` est toujours vrai.
  `json.dumps` échappe « é » ; preuve : `python3 -c …` → « vacuous: True ». La ligne vient du tour précédent, hors diff de la reprise. Il faut `ensure_ascii=False`.
  Le mutant B reste rouge grâce à un autre test.
- Instance périmée : avec une instance en mémoire « brouillon » alors que la base dit « envoye », un recalcul forcé écrit l'été sur l'envoyé.
  Sonde `test_q2_instance_perimee` → « mois identiques False ». Je n'ai trouvé aucun appelant réel qui fasse cela : la révision relit `statut=BROUILLON` et l'envoi verrouille la ligne. C'est une course seulement hypothétique.
- Envoyé AVEC trace dont la fiche change d'été après l'envoi, puis recalcul forcé ou `reappliquer_lead` : les mois d'été suivent la fiche ([4..9]).
  Le témoin hiver fait pareil (mois [0..3,10,11]) : même classe de comportement qu'avant (l'hiver est lu sur la fiche), pas une régression de la règle.
- Commande : `nature()` compare l'été à l'hiver de la FICHE, alors que l'hiver peut venir du devis. Ce n'est qu'un libellé.
  Elle liste aussi les devis inactifs ou remplacés, et ne liste pas un brouillon déjà tracé dont l'été de la fiche a changé.

## Non vérifié
- `revision_visite_ci` (V+1 après visite) : seulement lu.
- PDF WeasyPrint et écran : seulement `build_quote_data` et l'étude rangée.
- Base MIGRÉE et données réelles : tout est joué sur la base RAPIDE.
- Pas de suite complète.

A REPRENDRE: AUCUN
