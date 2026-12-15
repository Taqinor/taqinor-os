# Verdict ACAL1010 (vérificateur lot 24, lecture seule, 15/12/2026)

Dépôt lu : worktree `suspicious-pasteur-9b857a`, branche `dev-lot24` (HEAD `40a3bad49`). Rien n'a été modifié dans le produit.
Note : le chemin durable demandé (`docs/audits/l5-calepinage/lot24/verdict-ACAL1010.md` de ce worktree) est refusé par le hook de la session (« belongs to a different worktree »). Le fichier est donc écrit ici, dans le scratchpad. À recopier tel quel.
Texte de la tâche : `docs/plans/PLAN_AUDIT_CALEPINAGE.md:1385` (`- [ ] ACAL1010`).
Test jugé : `backend/django_core/apps/calepinage/tests/test_acal_verdict_unique.py` (l. 526-656).

## 0. La CI verte, vérifiée sur le journal
- `gh pr view 1637` : MERGED le 2026-12-06T15:28:34Z, tête `f5d74f9b3`. `gh run view 47663328195` : `headSha f5d74f9b3…`, `conclusion success`.
- `gh pr checks 1637` : les 8 `backend-tests-shard` sont `pass`. J'ai téléchargé les journaux des 8 shards (`gh run view --job <id> --log`). Le test n'apparaît que dans le shard 7 (job 146125837854) :
  - l. 3027 : `test_chiffrage_egal_devis (…ChiffrageEgalDevis.test_chiffrage_egal_devis) ... ok` ;
  - l. 47442-47445 : les 4 tests de `ChiffrageEgalDevisPur` sont `... ok` ;
  - l. 3374-3379 : les 4 tests de `GrandeurUnique` (ACAL982) sont `... ok` ;
  - l. 50665-50667 : `Ran 7942 tests`, `OK (skipped=10)`.
- `git merge-base --is-ancestor a66dbaf50 f5d74f9b3` : vrai. `git diff --quiet f5d74f9b3 HEAD -- <fichier de test>` : identique.
- Avant la correction, le test était rouge : run 47655481828 (dev-lot22, `87f1ef3d2`), journal l. 50714-50726. Message : `production_annuelle_kwh : chiffrage = <brut>, devis production_annuelle = None` et `economie_annee1_mad : chiffrage = <brut à décimales>, devis economies_annuelles = Decimal('<entier>')`. Ce run prouve deux choses : sur ce jeu d'essai, l'économie est SERVIE des deux côtés (ce n'est pas la branche « omise ») ; et la garde nomme bien la grandeur et les deux valeurs.

## 1. Le texte de la tâche, clause par clause
| # | Clause | Verdict | Preuve |
|---|---|---|---|
| C1 | kWc de `design-context` = celui de `chiffrer_conception` = celui de l'étude du devis | ok | `ecarts_chiffrage_devis` l. 546-548 (contexte contre porte, dictionnaire entier) et l. 551-556 (porte contre `etude_params['puissance_kwc']`, précision `None` = égalité exacte, l. 532 et 537-538). CI verte (shard 7, l. 3027). |
| C2 | Production égale à 1 kWh près | ok (plus strict) | `_differe` (l. 539) compare `round(brut servi)` à l'ENTIER imprimé de l'option. Tout écart de 1 sur le chiffre imprimé est nommé (`test_un_kwh_ou_une_unite…`, l. 603-612, vert l. 47445). |
| C3a | Économie de l'année 1 égale | ok | Même comparateur ; l'économie est lue par `ventes/selectors_calepinage.py::economie_imprimee_du_devis` (l. 844). Servie sur ce jeu d'essai (run rouge 47655481828 ci-dessus). Côté chiffrage, la valeur n'existe que si le lead a une facture (`chiffrage_conception.py::_depuis_conception`, branche D-ACAL-40). Le jeu d'essai pose `facture_hiver`. |
| C3b | … ou omise « avec le même motif » | partiel (non bloquant) | Les deux lectures du calepinage comparent leur motif (clé `omissions`, comparée l. 547 entre `design-context` et `chiffrer_conception`). Côté devis, il n'y a AUCUN motif : le sélecteur rend `None` sans raison, et la garde fait `continue` quand les deux valeurs manquent (l. 553-554). Le test d'intégration ne joue jamais l'omission ; seul `test_egal_partout_aucun_ecart` la couvre, sur des valeurs synthétiques. Une omission d'un SEUL côté est nommée (l. 555). |
| C4 | Au même niveau de règles | ok | Contexte contre porte sur `regles_calcul` (l. 547), et porte contre `devis.regles_calcul` (l. 549-550). Nommé par `test_devis_a_un_autre_kwc_ou_un_autre_niveau_est_nomme` (vert l. 47442). |
| C5 | L'étude technique (simulation) n'est PAS comparée | ok | Aucune lecture de la simulation dans `ChiffrageEgalDevis`. |
| C6 | « Fini quand » : un écart sur l'une des trois grandeurs fait échouer la CI en nommant la grandeur et les deux valeurs | ok | kWc : l. 597-601. Production : l. 591-595 et 609-611. Économie : l. 609-612. Les 4 tests sont verts en CI (l. 47442-47445). Le run rouge 47655481828 montre le message réel. |
| C7 | Mutant « `design-context` qui recalcule la production » ⇒ échec | ok (mutant synthétique) | `test_production_recalculee_par_le_design_context_est_nommee` (l. 591), vert l. 47444. |
| C8 | Les cas d'ACAL982 restent verts | ok | `GrandeurUnique`, 4 tests `ok`, shard 7, l. 3374-3379. |
| C9 | Given : « le golden résidentiel d'ACAL382 lié à un devis généré » | écart au texte, non bloquant | Le jeu d'essai n'est PAS le golden ACAL382. C'est un lead, puis `relancer`, puis `build_devis_auto`, puis un calepinage vide lié au devis (l. 637-642). Ce jeu d'essai date du premier commit `32cbbd8f9` (`git log -p`) : on ne l'a pas changé pour rendre le test vert. Le bloc `chiffrage` ne lit QUE la conception du lead (`chiffrage_conception.py::chiffrer_conception`, aucune lecture de la pose). Le golden, qui n'a pas de lead, servirait `MOTIF_SANS_LEAD`, donc aucun kWc : le Given littéral ne peut pas exercer la garde. |
| C10 | Emplacement : module de la garde d'ACAL982 ; contrat partagé inchangé | ok | `git show --stat 68bf0dd35 69886181a a66dbaf50` : la lane ne touche que le test (+49/-9) et le constat. Aucun `contract_samples` n'est touché. |

## 2. A-t-on changé ce que le test lit pour le rendre vert ?
Oui : la lecture du devis a changé quatre fois (`git log -p` sur le fichier de test, depuis `32cbbd8f9`).
1. `32cbbd8f9` : clés plates `etude_params['production_annuelle' | 'economies_annuelles']`, absentes d'un devis automatique.
2. `ce51d7ed6` : le test lisait lui-même le bloc horaire, ce qui réimplémente le lecteur (constat de `critique-finale.md` §2).
3. `12e5b7ae7` : `production_imprimee_du_devis` rend `None` sur un devis « les deux » aux options divergentes, d'où le run rouge 47655481828.
4. `9f19b3dad` : retour à l'état 2.
5. `a66dbaf50` (lot 23) : l'état actuel.

Mon jugement : ce n'est PAS un affaiblissement. Le changement va vers le chiffre que le client voit, par l'appelant de production :
- Côté atelier, le test passe par l'API réelle : `views/calepinages.py::design_context` (l. 1060), puis `views/chiffrage_contexte.py::avec_chiffrage` (l. 30), puis `chiffrer_conception`.
- Côté devis, il passe par le rendu `/proposal` (`build_quote_data(devis, {'pdf_mode': 'full'})`) et la lecture de parité du moteur `quote_engine/figures.py::figures_depuis_proposition`. Elle range `prod_kwh_<option>` sous `production_annuelle_kwh@<option>` quand les productions divergent (l. 740-746). Ce sont les champs que le PDF imprime (`generate_devis_premium.py`, l. 2130-2139 : `PROD_KWH_SANS · PROD_KWH_AVEC`). Ce même lecteur sert `economie_imprimee_du_devis` et `coherence/regles_etude.py` (l. 598). Le helper du test (`production_imprimee_de_l_option`, l. 560) n'est qu'un assemblage de fonctions du produit : il ne contient aucune règle propre.
- La tolérance passe de « production ≤ 1,0, économie 0,0 » à « égalité à l'entier imprimé ». C'est plus strict sur la production. Sur l'économie, l'ancien 0,0 comparait une valeur brute à un entier imprimé : c'était un rouge structurel (run 47655481828), pas une exigence plus forte.
- Le texte de la tâche (« When le test lit … `etude_params` du devis ») n'est suivi à la lettre que pour le kWc. Pour la production et l'économie, le test lit le chiffre imprimé, qui est dérivé de cette étude. C'est une lecture plus proche du client, pas plus faible.

## 3. Clauses sans preuve
- C3b « omise avec le même motif » contre le devis : aucune preuve possible sans un motif côté devis, qui n'existe pas dans le sélecteur. La branche « omise » n'est jamais jouée par le test d'intégration. Je juge cette réserve non bloquante : l'alternative jouée (« égale ») est prouvée, et une omission d'un seul côté est nommée.
- NON VÉRIFIÉ : le test n'a pas tourné sur `dev-lot24`. Après la CI verte, le fold `lot23/economie-arrondi` a changé le chemin servi : `quote_engine/pricing.py` (`round` remplacé par `entier_annuel`), `etude_chiffrage.py` et `domain/etude_schema.py` (`git diff --stat f5d74f9b3 HEAD`). Le commentaire dit « inchangé sur ces flottants », mais je ne l'ai pas exécuté (Django absent de l'hôte). La CI de la PR du lot 24 devra rester verte sur ce test.

## FACULTATIF
- Le kWc est lu sur le scalaire `etude_params['puissance_kwc']`, pas sur `puissance_kwc@<option>` que le document imprime quand les kWc divergent (`figures.py`, l. 738-745). La lecture n'est pas symétrique avec celle de la production. C'est conforme au texte, mais le kWc IMPRIMÉ de l'option n'est pas gardé.
- `production_imprimee_de_l_option` vit dans le test. Un paramètre `option` sur `selectors_calepinage.py::production_imprimee_du_devis` (jumeau d'`economie_imprimee_du_devis`) mettrait la lecture dans le produit et servirait aussi `presentation_compacte.py`, qui omet le kWh sur le devis automatique par défaut.
- Hors mission, non vérifié : dans `etude_chiffrage.py` (l. 650-653), l'économie saisie passe de `int()` à `entier_annuel()` SANS la garde `_corrige` que reçoit la production juste au-dessus. Il reste à vérifier qu'un devis déjà ENVOYÉ ne change pas de chiffre au re-rendu.

VERDICT ACAL1010: avec test nommé backend/django_core/apps/calepinage/tests/test_acal_verdict_unique.py::ChiffrageEgalDevis::test_chiffrage_egal_devis
