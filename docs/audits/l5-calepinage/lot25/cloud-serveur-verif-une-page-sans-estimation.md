# Vérification adverse — ACAL1220, branche `cloud/une-page-sans-estimation` (bc843852cc sur f2863682be)

Copies : `scratchpad/v-br` (`git archive origin/cloud/une-page-sans-estimation`), `scratchpad/v-ref` (`git archive f2863682be`), `scratchpad/v-mut` (mutant). Aucun worktree existant n'a été touché.
Bases RAPIDE : `test_erp_vupb`, `test_erp_vupr`, `test_erp_vupt`, `test_erp_vupm`.
Sonde (hors produit) : `scratchpad/vupe_probe/vupe_rendus.py` et `vupe_requetes.py`, lancées par `scratchpad/vupe_probe/run.sh <copie> <base> <sortie> <labels>`.
La sonde réutilise les fixtures du golden (`MoteurGoldenBuildQuoteDataTests._fixtures`, temps figé au 01/10/2026, réseau coupé). Elle appelle `build_quote_data` réel, `render_html_for` puis `generate_premium_pdf` (WeasyPrint 70) pour le une page. Pour le document complet, elle passe par le renderer de production (`builder.registre_renderers` puis `render_pdf_bytes(echapper_textes_client(data))`). Le texte du PDF est extrait par fitz.
Sorties : `scratchpad/vupe-out-ref`, `vupe-out-br` (2e passe), `vupe-out-ref3`, `vupe-out-br3` (renderers de production).
Montants et noms : ceux des fixtures de test, aucun n'est cité ici.

## BLOQUANT

**B1. L'exclusion « accepté ou signé » n'est pas bornée dans le temps : un devis envoyé APRÈS la mise en service retrouve l'économie estimée sur son une page dès qu'il est accepté ou signé.**
- Où : `apps/ventes/quote_engine/ci/onepage.py::drapeau_une_page_sans_economie`, clause `or is_devis_accepte(devis) or devis_est_signe(devis)`.
- Preuve exécutée, sur le même devis (`mono_sans`, niveau 14, sans consommation), branche :
  - `pdf__b_envoye.txt` : 1 page, `grep -ci "conomie annuelle"` = 0 ;
  - `pdf__c_accepte.txt` = 1, `pdf__d2_signe_accepte.txt` = 1 (vignette « Économie annuelle … MAD/an (estimation) »).
- Conséquence : le client reçoit un une page sans économie. Il accepte ou signe. Le une page re-rendu imprime alors un chiffre estimé, au tarif de repli, qu'il n'a jamais vu. L'empreinte de données change (la clé disparaît), donc le PDF en cache est régénéré.
- La règle dit « signés et acceptés exclus (gardent leur rendu) ». Le rendu n'est pas gardé pour tout devis accepté ou signé après aujourd'hui.
- Le mécanisme D-ACAL-194 du dépôt est daté : `domain/regles_calcul.py::_signe_electroniquement_avant_retrait` et `signe_avant_retrait_reel`. Il dit : « Signé à partir du retrait, il garde le rendu neuf qu'il a signé ». C'est la question 3 de la lane, et elle vaut aussi pour « accepté » à la main.
- Correction attendue : borner l'exclusion à « accepté ou signé avant l'instant de mise en service de cette règle ». L'instant reste à fixer, avec le même patron que le dépôt.

## Q1. Rendus réels comparés à la référence — ok (hors B1)
Commande : `run.sh v-ref erp_vupr … vupe_rendus` et `run.sh v-br erp_vupb … vupe_rendus`, puis `cmp` fichier par fichier. 93 fichiers de chaque côté ; seuls diffèrent les cas où le drapeau vaut True.

| Cas | Une page, branche | Écart avec la référence |
|---|---|---|
| (a) brouillon sans consommation | 1 page, économie 0 | ref 1 → branche 0 ; texte PDF : seules 2 lignes retirées (« ÉCONOMIE ANNUELLE » et sa valeur) |
| (b) envoyé non signé | 1 page, économie 0 | idem |
| (c) accepté | économie 1 | html, pdf et data IDENTIQUES |
| (d) signé non accepté | économie 1 | IDENTIQUE |
| (d2) signé et accepté | économie 1 | IDENTIQUE |
| (e) avec consommation, brouillon et envoyé | économie 1 | IDENTIQUE |
| (f) niveau 15 brouillon, niveau 15 accepté, niveau 16 | économie 0 | IDENTIQUE |

Détails :
- (a)(b) : recherche de tous les dérivés dans le texte PDF de la branche (`grep -i "retour\|roi\|amorti\|%\|apr[eè]s\|conom\|facture\|gain\|rentab\|kwh"`). Il ne reste que la production annuelle (kWh/an), les taux de TVA et l'échéancier. Aucun retour, aucune facture « après », aucun cumul sur N ans, aucun pourcentage d'économie. La donnée ne diffère que par `"une_page_sans_economie": true`.
- (d) : le prédicat utilisé est `devis_est_signe` (toute signature), pas le prédicat D-ACAL-194 du dépôt (accepté et signé avant l'instant du retrait). Avec ce dernier, (d) perdrait l'économie. Voir B1 et Q6.
- (f) : pas de trou. ACAL1033 retire déjà l'économie au niveau 15 ou plus, y compris pour un devis accepté (règle préexistante, non touchée).
- Autres cas qui changent comme attendu : `g` (deux options), `g2` (mono avec, envoyé), `h` (`mode_installation='residentiel'` explicite), `i/i2` (21 lignes).

## Q2. Une seule page — ok
- `PAGES=1` pour a, b, i (21 lignes, brouillon) et i2 (21 lignes, envoyé).
- Rangée du résumé : `grep -o '<div style="flex:1;text-align:center;">'` donne 4 cellules à la référence et 3 sur la branche. Aucune cellule vide, aucun libellé orphelin.
- Image du PDF réel (fitz, 70 dpi) : `scratchpad/vupe-png-br-i2_nombreuses_envoye.png`, vue. Trois vignettes réparties, aucun trou, tableau, totaux et conditions sur la même page.

## Q3. Document complet, page publique, autres marchés — ok (inchangés)
- Complet résidentiel par le renderer de production (`premium__brouillon/envoye/signe_accepte`, `SERVI=residentiel PAGES=3`) : identique à la référence. Il ne porte aucun montant d'économie (`grep -c "MAD/an"` = 0), seulement le texte « Comment nous calculons vos économies ».
- Complet legacy : `q3_complet_brouillon` et `q3_complet_envoye` identiques.
- Commercial, agricole, industriel : complet identique (`premium__commercial`, `__agricole`, `__industriel`) ; une page identique (`q3_*_onepage`, dont un devis commercial sans chiffres C&I).
- Page publique (`GET /api/django/public/proposal/<jeton>/data/`) :
  - 2e passe, bases alignées : envoyé, accepté, signé et accepté, envoyé avec consommation donnent tous IDENT.
  - 3e passe, bases désalignées : seul `empreinte_contenu` diffère, et il diffère aussi pour le témoin « avec consommation », que le commit ne touche pas. C'est le pk : `modifiabilite.empreinte_contenu_signable` hache `empreinte_visible`, pas `build_quote_data`.
  - `eco_s_ann`, `roi_s` et `savings_method` valent null pour envoyé, accepté et signé (règle publique préexistante).

## Q4. Goldens — ok
- `git diff --stat f2863682be bc843852cc -- …/tests/golden` : exactement les 9 fichiers `__onepage` résidentiels annoncés. Aucun autre format, et ni `accepte_signe__onepage` ni commercial, agricole ou industriel.
- Lignes changées (agrégat `uniq -c`) : 9 × `sha256`, 9 × ajout de `"une_page_sans_economie"` en fin de `cles`, plus les virgules de `pdf_lot10_neuf` (6) et `visite_avant_signature` (3).
- Contenu sous l'empreinte : la donnée normalisée (même masque que `_empreinte`) a été calculée sur la référence et sur la branche pour les 13 jeux, en une page et en défaut.
  - Les 9 jeux une page résidentiels diffèrent d'UNE seule ligne : `> "une_page_sans_economie": true`.
  - Les 17 autres fichiers sont identiques : aucun total, prix, ligne ou production ne bouge.
- Le golden de la branche repasse (Q7).

## Q5. Tests — ok
- `git diff … -- '*tests*' ':!*golden*'` : un seul fichier.
  - Seule assertion retirée : `assertIn('economie_annuelle', …)` du test renommé, devenue `assertNotIn` avec `une_page_sans_economie is True`. C'est le réalignement nommé.
  - Le reste n'est qu'ajouts (5 tests).
- Mutant choisi : exclusion des signés retirée dans `v-mut/.../ci/onepage.py` (diff d'une ligne). Résultat : `FAILED (failures=2)` (`test_acal1220_accepte_ou_signe_garde_son_rendu`, `test_acal1220_drapeau_hors_cas`), log `scratchpad/vupe-mut.log`.
- Manque : aucun test ne couvre B1 (accepté après coup).

## Q6. Lecture seule, prédicat, coût — ok, avec réserve sur le prédicat
- Le diff (3 fichiers produit) n'a ni écriture, ni `save`, ni `update`, ni changement de statut, ni réseau. Il lit `statut`, `regles_calcul`, `mode_installation` et la relation `signature`.
- Prédicat :
  - `selectors_calepinage.devis_est_signe` est importé, pas copié (ACAL2056, « UNE définition de signé »).
  - Ce n'est PAS le prédicat D-ACAL-194 (`regles_calcul.signe_avant_retrait_reel`), pourtant déjà calculé dans le même `drapeaux_rendu` (`signe_avant`). Voir B1.
- Coût mesuré (`vupe_requetes`, référence puis branche) :

| Chemin | Référence | Branche |
|---|---|---|
| `build_quote_data` une page, devis relu sans select_related | 26 requêtes | 27 (+1, la signature) |
| Liste `/api/django/ventes/devis/` (5 devis) | 11 | 11 (`select_related('signature')` du viewset) |
| En-tête `selectors_listes._totaux_par_statut`, 5 devis | 90 | 95 |
| Idem, 10 devis | 165 | 175 |

  Sur l'en-tête : +1 par devis recalculé, car `devis_pour_les_totaux` ne précharge pas la signature.

## Q7. Gardes — ok
- `lint-imports` : `Contracts: 22 kept, 0 broken.`
- `flake8 --max-line-length=120` sur les 4 fichiers : 0 ligne (rc 0).
- Migration : `git diff --name-only … | grep -c migrations` = 0.
- Nouvel import `apps.calepinage` : `git diff … | grep '^+' | grep -c apps.calepinage` = 0.
- Rejeu `test_moteur_golden_build_quote_data test_quote_engine test_quote_engine_amot20_onepage_dernier_bloc --keepdb` (RAPIDE, `test_erp_vupt`) : `Ran 35 tests in 102.182s OK`.

## Questions ouvertes de la lane — ce que disent les textes (sans trancher)
1. **Commercial / agricole.**
   - D-AGNR-6 parle du « format une page » sans marché.
   - ACAL1220 : « Given un devis BROUILLON résidentiel ».
   - Mesuré : sur les jeux rendus (commercial avec et sans chiffres C&I, agricole, industriel), le une page n'imprimait déjà aucune économie à la référence. Le cas agricole n'a pas de vignette d'économie dans `legacy_onepage.page_onepage`. Je n'ai pas couvert tous les commerciaux possibles.
2. **« Nouveaux rendus seulement » contre absence de coupure.**
   - D-AGNR-6 (15/12) : l'option retenue dit « (nouveaux rendus seulement) ».
   - Le Then d'ACAL1220 : « un devis envoyé garde ce qu'il a reçu ».
   - D-ACAL-181 (05/12) : « plus aucune date de coupure … pour toute correction FUTURE ».
   - D-ACAL-194 : coupures retirées, « signés électroniquement intouchés ».
   - Les deux textes se contredisent. La lane suit la consigne de l'orchestrateur (pas de coupure).
3. **Borne de signature.**
   - D-ACAL-194 ne protège que les signatures ÉLECTRONIQUES. Son implémentation dans le dépôt est datée : signé avant le retrait, ancien rendu ; signé après, rendu neuf. Un devis accepté à la main n'y est pas protégé.
   - La lane protège toute signature et tout accepté, sans date. Voir B1.
4. **Page publique.**
   - Le code public (`public_views.py:1308`, ACAL1196) retire l'économie pour tout résidentiel sans ancrage, accepté et signé compris. Vérifié : null pour l'accepté et le signé.
   - Le commit ne la touche pas. Pour un accepté ou signé sans consommation, la contradiction subsiste : une page avec économie, document complet et page publique sans. Le critère « fini quand le une-page et le premium disent la même chose » n'est donc pas atteint pour ces devis, par l'effet de l'exclusion.

## FACULTATIF
- La docstring de la classe `OnepageSansAncrageTests` dit encore « au niveau 14 (tout devis existant) il est rendu comme aujourd'hui » : texte périmé.
- +1 requête par devis recalculé dans l'en-tête de liste (`_totaux_par_statut`) : précharger `signature` dans `devis_pour_les_totaux`, ou lire `signe_avant` une seule fois.
- Le docstring du module `ci/onepage.py` dit « fonctions pures », alors que la fonction lit la relation `signature` (la lane le signale).

## Non vérifié
- Base MIGRÉE et CI ; suite frontend.
- Chemin `generate_premium_devis_pdf` de bout en bout, avec MinIO et l'invalidation de cache : je l'ai déduit du changement de la donnée empreintée, sans l'exécuter.
- Rendus en anglais et en arabe.

A REPRENDRE: B1 — borner l'exclusion accepté/signé à l'instant de mise en service de la règle (patron `regles_calcul._signe_electroniquement_avant_retrait`), après arbitrage de la question 3 de la lane ; ajouter le test « envoyé après la mise en service puis accepté ⇒ toujours sans économie ».
