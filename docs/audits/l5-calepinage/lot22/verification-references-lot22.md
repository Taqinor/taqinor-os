# Lot 22 — vérification des fichiers de référence (D-ACAL-242), lecture seule

Vérificateur indépendant, 06/12/2026, branche `dev-lot22` (merge-base avec `origin/main` : `afc96b714`).
Méthode : `git diff --stat origin/main...HEAD` sur les motifs de référence ; attribution au lot par
`git log origin/main..HEAD --no-merges -- <fichier>` (les 13 fichiers ont tous au moins un commit du lot, aucun n'est à ignorer) ;
pour les JSON, parcours structurel base → HEAD (script `cmp.py` du bloc-notes : chaque feuille changée, numérique ou texte,
avec la liste des nombres retirés/ajoutés dans les textes). Aucun Docker, aucun test lancé (Django absent du poste :
`ModuleNotFoundError: No module named 'django'`).

## 1. Fichiers de référence touchés par le lot

Aucune liste d'exceptions ou de dette de garde sous `scripts/` ni `docs/audits/` n'est modifiée (`git diff --stat … -- scripts/ | grep -i "dette|exception|baseline|allow"` : vide ;
les seuls `scripts/` changés sont `auto-deploy.sh`, `check_frontend_errors.py` et leurs tests).

| Fichier (HEAD:ligne) | Commit(s) du lot | Changement | Classe | Décision |
|---|---|---|---|---|
| `calepinage/contract_samples/calepinage_apercu_devis.json` `.pourquoi` | 28e947b4f | phrase ajoutée ; le seul nombre ajouté est « lot 22 » | TEXTE | D-ACAL-242 |
| `calepinage_cible_factures.json` `.exemple_en_cours.refus` | 4059eceb2 | phrase | TEXTE | D-ACAL-242 |
| `calepinage_evaluation_electrique.json` `motifs[1].libelle`, `phrase` | 4f06bbe35 | phrase | TEXTE | D-ACAL-242 (listé l.81 de `references-textes-changes.md`) |
| `calepinage_pret_a_envoyer.json` `codes_produits.compatibilite_equipements` | 05c03214d | phrase | TEXTE | D-ACAL-242 |
| `calepinage_releve.json` `refus_jeton_manquant_400.base_empreinte` | d8915f07f | phrase | TEXTE | D-ACAL-242 (listé l.63) |
| `calepinage_simulation.json` 3 × `motif_absence`, `motif_omission` | 7534dab19, 3cd16be61 | phrase, mêmes nombres | TEXTE | D-ACAL-242 (listé l.34) |
| `golden_simulation/cascade_pluriannuelle_casablanca.json` `etapes[11].motif_omission_non_compare` | c0dd717e3 | phrase | TEXTE | D-ACAL-242 (listé l.12) |
| `calepinage_resultat.json`:228, 1877 `chaine_la_plus_faible.raison` | 7f3d6353c | « 62.0 % contre 98.0 % » → « 62,0 % contre 98,0 % » | FORMAT seul, valeur identique ; aligné sur `services/ombrage_chaines.py:321` (`_fr(...)`) | sans objet (aucun chiffre ne bouge) |
| `calepinage_resultat.json`:1219, 1475, 1658, 2857, 2895 `devis_lie_reference` | 7dbdb7d5f (05/12) | CLÉ AJOUTÉE (`""` ou une référence de devis fictive) | FORME de contrat, pas un chiffre ; suit le code `services/ecart_devis.py:80` | hors D-ACAL-242 (changement de contrat, pas de texte) |
| `calepinage_resultat.json` `acal1915_note`, `motif_omission` | 7dbdb7d5f, 3cd16be61 | phrase ; seul nombre ajouté « Lot 22 » | TEXTE | D-ACAL-242 |
| `ventes/contract_samples/etude_horaire.json`:364, 377, 489, 502, 667, 680 | 05c03214d | voir § 2 | **CHIFFRE dans le texte** | **aucune décision écrite** |
| `__golden__/toitureDesign.lead.html` | 4e2902b6c | boussole `div` → `button` + `aria-label` | TEXTE / structure | ACAL1904 |
| `__golden__/toitureDesign.devis.html` | 4e2902b6c, 465f6437b | boussole ; « — avant la simulation » retiré (l.1020) ; champ allée `type=number min="0"` → `type=text inputmode=decimal` (l.1117) | TEXTE ; `min="0"` retiré = attribut de saisie, la borne reste dans le code (`PanneauAllees.jsx:342`, `largeur <= 0` refusée) | D-ACAL-242 ; 3e0e8567c (virgule décimale) |
| `__golden__/toitureDesign.calepinage.html` | 4e2902b6c, 465f6437b | mêmes trois changements (l.1030, 1127) + bloc `cal-toit-soleil` (l.214-229) | TEXTE ; bloc Soleil = copie conforme (§ 3) | D-ACAL-242 |
| `pages/ventes/ToitureDesign.golden.test.jsx` | 465f6437b | +1 `waitFor` (§ 3) | aucune assertion relâchée | — |

## 2. Chiffres qui bougent

`etude_horaire.json`, les 6 avertissements du couple module 710 W / onduleur réseau 10 kW (commit 05c03214d, 06/12 06:37) :
- retirés : « 1 chaînes en parallèle », « Imp cumulé », « (Isc cumulé 18,6 A) », « répartir une chaîne par entrée MPPT » ;
- ajoutés : « configuration supposée, aucune pose relue (16 panneaux en 1 chaîne de 16 panneaux, -5,0 °C par grand froid, 70,0 °C par forte chaleur) », « : ce panneau ne convient pas à cet onduleur » ;
- inchangés : 17,6 A et 13,5 A.
- Traçabilité : texte conforme au code (`apps/ventes/compatibilites.py::_annonce_de_l_hypothese` l.243-250 ; `core/electrique/chaines.py` l.1142-1146, branche « une chaîne seule », sans Isc) ;
  la valeur « 16 panneaux » et les températures sont celles calculées par la critique sur la branche
  (`critique-compat-materiel.md:86`, `critique-r62-r74-ratio-compat.md:142`). **Non ré-exécuté ici** (pas de Django).
- Décision : aucune entrée de `decisions.yml` ni de `reponses-fondateur-0612*.md` ne cite ACAL906, ce couple ou « configuration supposée » ;
  D-ACAL-242 n'autorise que « aucun chiffre ne bouge, uniquement des mots », et la phrase est absente de la liste remise
  au fondateur (`references-textes-changes.md` : aucune entrée `etude_horaire`). Le message du commit (« aucune valeur
  numérique de champ modifiée ») est exact pour les CHAMPS, pas pour les nombres de la phrase.
- Portée : `avertissements` / `avertissements_sans` (texte interne selon la critique : le PDF ne lit que `avertissements_internes`) ; non vérifié de mon côté.

Aucune valeur non textuelle (nombre, booléen, null) ne change dans les 9 JSON (parcours structurel : zéro ligne `[VALEUR]`).

## 3. Commits 465f6437b et af9e989df

- Bloc `cal-toit-soleil` : 16 lignes, md5 `eec61d9a…` identique dans `toitureDesign.devis.html` (origin/main ET HEAD) et dans `toitureDesign.calepinage.html` (HEAD) ;
  absent du golden calepinage sur origin/main. Même contexte d'insertion (après le sélecteur 2D/3D). Le golden devis le porte depuis 15f5355ca (ancêtre de origin/main). Verdict : **ok, copie conforme**.
- `ToitureDesign.golden.test.jsx` : diff = +5 lignes (4 commentaires + un `waitFor(... '[data-testid="cal-toit-soleil"]' ... not.toBeNull(), 5000)` gardé par `if (coque)`), zéro ligne retirée.
  Les modes coque sont devis (l.139) et calepinage (l.148), qui portent tous deux le bloc ; le mode lead (l.127) n'est pas coque. L'attente ajoute une exigence, n'en retire aucune. Verdict : **ok, rien relâché**.
- af9e989df (`VerdictElectrique.test.jsx`) : 8 lignes − / 8 lignes + ; en remplaçant `resultatDePose` par `servi` dans les lignes ajoutées, `diff` avec les lignes retirées est vide. Verdict : **ok, pur renommage**, aucune assertion touchée.

## 4. Plafonds relevés par le lot

| Plafond | Avant → après | Commit | Nature | Couvert |
|---|---|---|---|---|
| `budget.test.mjs::MODULE_BUDGET_KB` | 202 → 203 → 400 | beb1ef271, 1ebb250cc | taille | D-ACAL-240 puis D-ACAL-244 |
| `check_bundle_budget.mjs::TOTAL_BUDGET_KB` | 4215 → 6000 | 1ebb250cc | taille | D-ACAL-244 |
| `check_bundle_budget.mjs` `'roof-tool'` | 665 → 1000 | 1ebb250cc | taille | D-ACAL-244 |
| `check_bundle_budget.mjs::MAX_CHUNK_COUNT` | 640 → 900 | 1ebb250cc | **nombre de morceaux, pas une taille** | cité nommément dans la source de D-ACAL-244 (« nombre de morceaux 635 -> 900 ») |
| plafond par morceau | 350 inchangé (commentaire seul) | 705a3ac53 | taille | — |

Aucun autre plafond relevé : pas de changement de `assertNumQueries` (un seul ajout, `assertNumQueries(0)`), de seuil de couverture, de limite de durée (`calepinage-perf.limite.json` non touché) ni de liste d'exceptions de garde.

## 5. Tests supprimés ou neutralisés

- `git diff origin/main...HEAD --diff-filter=D --name-only` : vide (aucun fichier supprimé).
- `grep "^+.*(skip|xfail|.skip(|it.todo|@unittest.skip|expectedFailure)"` sur le diff complet : 7 occurrences, toutes dans des `.md` de `docs/audits/l5-calepinage/lot22/` (citations de journaux) ; aucune dans du code de test.

## Non couvert

- 142 lignes d'assertion retirées dans des fichiers de test du lot (remplacées en majorité par des libellés au lieu de clés techniques) : non auditées une à une, hors du périmètre « fichiers de référence ».
- « 16 panneaux » de `etude_horaire.json` non recalculé (pas de Django).

## Remarques optionnelles

- `check_bundle_budget.mjs` et la source de D-ACAL-244 écrivent « dernier plafond tenu : 635 morceaux » / « 635 -> 900 » ; la valeur retirée par le diff est 640.

CHIFFRES SANS DECISION: backend/django_core/apps/ventes/contract_samples/etude_horaire.json:364, backend/django_core/apps/ventes/contract_samples/etude_horaire.json:377, backend/django_core/apps/ventes/contract_samples/etude_horaire.json:489, backend/django_core/apps/ventes/contract_samples/etude_horaire.json:502, backend/django_core/apps/ventes/contract_samples/etude_horaire.json:667, backend/django_core/apps/ventes/contract_samples/etude_horaire.json:680
