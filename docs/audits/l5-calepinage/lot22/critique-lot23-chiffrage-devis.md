# Critique de la lane lot23/chiffrage-devis (ACAL1010), lecture seule, 06/12/2026

Lu par `git show origin/lot23/chiffrage-devis:<chemin>`, sans checkout. Commits : `68bf0dd35`, `69886181a`, `a66dbaf50` (`git log --oneline origin/dev-lot23..origin/lot23/chiffrage-devis`). Le diff ne touche que le test `calepinage/tests/test_acal_verdict_unique.py` (+58/-9) et le constat (`git diff --stat`). **Aucun test Django n'a tourné** : Django n'est pas installé sur l'hôte, et `gh run list --branch lot23/chiffrage-devis` n'a rien rendu. Que le test soit vert n'est donc PAS prouvé.

## 1. Le cas A tient-il ? Oui, à la lecture. L'égalité des nombres n'est pas encore prouvée par une exécution.
- Chiffrage : `ventes/domain/chiffrage_conception.py:68` (`option_retenue or 'sans'`) et `:72` (production de `valeurs[option]`). La valeur vient de `conception/valeurs.py:88-90` : le bloc `etude_horaire_sans` pour « sans », `etude_horaire` sinon, puis `annuel.production_kwh` brut.
- Document : `quote_engine/etude_chiffrage.py:552-575`. Chaque option est rejouée sur SON kWc. Le bloc vient de `bloc_horaire_pour_kwc(etude du devis, kwc)` (`:132-168`), puis `pricing.py:1323-1325` applique `round(prod)` et `round(eco_*)`. Le PDF imprime « sans · avec » (`generate_devis_premium.py:2130-2139`). La lecture de parité les range sous `production_annuelle_kwh@opt` (`figures.py`, `figures_depuis_proposition`, branche `prod_div`). `production_imprimee` rend `None` dans ce cas, et c'est voulu (garde `_divergent`).
- Source commune : `domain/creation_auto_residentiel.py:581` (`blocs_conception=blocs_a_apporter(conception)`) apporte au devis automatique les blocs rangés de la conception. Les deux côtés lisent donc le même bloc horaire. Je l'ai SUIVI dans le code, mais pas mesuré. Le choix du bloc diffère d'un côté à l'autre (côté conception : par la clé de l'option ; côté devis : par le kWc le plus proche, avec tolérance). Seul le test, une fois exécuté, prouve l'égalité.

## 2. Le nouveau test peut-il encore échouer ? Oui, il n'a pas été affaibli.
- Pas de repli complaisant : `production_imprimee_de_l_option` (test, l. 560) rend `None` si la clé manque. Dans ce cas, `ecarts_chiffrage_devis` (l. 555) nomme l'écart (`servie is None or rangee is None`). Le rendu n'est pas enveloppé d'un `try`, donc une exception fait échouer le test. Il n'y a ni `skipTest` ni `return` anticipé.
- L'option est choisie par la même expression que le produit : test l. 651 = `chiffrage_conception.py:68`.
- La tolérance est mal décrite par la lane. `_differe` (l. 536) compare `round(servie)` à `round(imprimé)`, c'est-à-dire des ENTIERS imprimés, et non |écart| < 0,5. Exécution (`python -c`, comparateur recopié) :

  | servi | imprimé | écart nommé ? |
  |---|---|---|
  | 17340.07 | 17340 | non |
  | 12969.49 | 12970 | oui |
  | 12969.51 | 12969 | oui |
  | 17340.9 | 17340 | oui |
  | 12968.5 | 12968 | non |
  | 12968.5 | 12969 | oui |

  Un écart de 1 au chiffre imprimé est donc toujours nommé. Le test reste plus strict que la tâche sur la production (« à 1 kWh près »).
- L'écart de la CI (17340,07 contre 17340) n'était pas un défaut. C'était l'arrondi d'impression : `pricing.py:1324-1325` arrondit avec `round()`, et l'écran arrondit lui aussi (`affichageErp.ts:172-174`, `fmtMad` et `Math.round`). L'ancienne garde (tolérance 0,0 entre une valeur brute et un entier) ne pouvait passer qu'avec une économie brute sans décimales.

## 3. Le texte de la tâche (`PLAN_AUDIT_CALEPINAGE.md:1385`)
La tâche exige : « kWc égal partout, production égale à 1 kWh près, économie égale ou omise ». Le test modifié le prouve toujours, au chiffre IMPRIMÉ de l'option que l'écran présente. Ce n'est pas une version plus faible. ACAL1010 reste `[ ]` jusqu'à ce que la CI soit verte.

## Constats
- **JUSTESSE (déjà présent, hors lane, ne bloque pas ces commits ; à ouvrir en tâche)**. La synchronisation du calepinage écrit `economies_annuelles = int(result.savings)`, qui tronque (`domain/etude_schema.py:546`, appelé par `domain/pipeline.py:807` et `domain/resynchronisation.py:1189`). Au rendu, sous `if etude.get("production_annuelle")` (`etude_chiffrage.py:606`), cette valeur est imposée comme UNE économie pour les DEUX options (`:646-654`, `economie_imposee`), ou collée telle quelle (`:635`). Le parcours réel est tout devis résidentiel synchronisé depuis un calepinage (from-layout ou resynchronisation). L'écran (`Math.round` sur la valeur brute de la conception) peut alors afficher au moins 1 MAD de plus que le PDF. L'écart peut être bien plus grand si `result.savings` n'est pas l'économie de la conception, ou si l'option retenue n'a pas cette économie : NON VÉRIFIÉ. La troncature elle-même est un vrai défaut client. Le jeu d'essai ACAL1010 ne passe pas par ce chemin (le test l'admet, mais ne le couvre pas). Le comparateur, lui, le signalerait (17340.9 contre 17340 → écart nommé).
- **FACULTATIF**. `presentation_compacte.py:227` omet le kWh sur le devis automatique par défaut, dont les deux options divergent. C'est conforme à la règle « réel, dérivé ou omis » : aucun faux chiffre. Mais l'information existe : `production_annuelle_kwh@<option retenue>` est imprimée, et la même phrase donne déjà le nombre de modules de l'option retenue. Sur le parcours par défaut, le kWh n'apparaît donc jamais. Perte d'information à signaler (paramètre `option` sur `production_imprimee_du_devis`, comme le propose le constat au point 7).
- **FACULTATIF**. Le kWc est lu sur `devis.etude_params['puissance_kwc']` (test l. 652), un scalaire unique. Il n'est pas lu sur `puissance_kwc@<option>`, ce que le document imprime quand les kWc divergent. Ce n'est pas un affaiblissement (égalité exacte), mais la lecture n'est pas symétrique avec la production.
- **FACULTATIF**. Sur une valeur brute qui finit exactement en ,5, l'écran (`Math.round`, demi vers le haut) et le PDF (`round()`, demi au pair) diffèrent de 1, et le test ne le voit pas : il arrondit les deux côtés au pair (12968.5 contre 12968 → pas d'écart). La limite est documentée par la lane, mais elle reste un écart visible du client sur ce seul cas.
- **FACULTATIF**. Le constat écrit qu'« un écart de 0,49 est admis ». C'est inexact : un écart brut de 0,02 de part et d'autre de ,5 est nommé, et un écart allant jusqu'à < 1 qui tombe sur le même entier passe.

A REPRENDRE: AUCUN
