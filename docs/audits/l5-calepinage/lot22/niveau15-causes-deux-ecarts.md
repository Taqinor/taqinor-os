# Niveau 15 — causes des deux écarts du contrôle 2 (06/12/2026)

Éclaireur en lecture seule, branche `dev-lot22`. Source des constats : `niveau15-deux-controles.md` § 3 (A : ligne « Onduleur » absente sur 75, 125, 412 ; B : badge « Validité … · prix révisable au-delà » sur 17 devis dont 5 acceptés). Ni base, ni pile, ni Docker : tout ce qui suit est lu dans le code de cette session, plus une exécution des trois fonctions pures de la garantie sur des lignes synthétiques. Aucun montant, aucun nom.

## 0. Correction du rapport d'origine : aucun des deux écarts n'est au niveau 15

Le rapport dit « au niveau ≥ 15 (règle CE2E4) ». Le code dit autre chose :

| écart | garde | niveau qui l'allume | preuve |
|---|---|---|---|
| A (garantie onduleur) | `not (regles_avant_2710 or regles_calcul_origine)` | **3** (`REGLES_CORRIGEES_2710`) | `residential/theme.py::warranties_for` l. 517-518 ; `builder.py` l. 2157-2158 : `regles_calcul_origine = not _corrige` (niveau 1), `regles_avant_2710 = _corrige and not _regles_2710(devis)` (niveau 2) ; `etude_chiffrage.py::_regles_2710` l. 228-232 = `regles_au_moins(devis, REGLES_CORRIGEES_2710)` ; `domain/regles_calcul.py` l. 30 `REGLES_CORRIGEES_2710 = 3` ; commit `5113cbceb` « CE2E4 … niveau 3 seulement » |
| B (réserve de validité) | `regles_validite_historique` | **11** (`REGLES_CENTAINE_0311`) | `residential/cover.py::pastille_validite` l. 42-50 ; `builder.py` l. 2161 `("regles_validite_historique", not regles_au_moins(devis, REGLES_CENTAINE_0311))` ; `domain/regles_calcul.py` l. 91-93 (le niveau 11 « porte aussi ERR-CADV83-COUVERTURES ») ; commit `111cfbc18` |

Conséquences :
- A ne touche que des devis aux niveaux 1 ou 2. Le tableau du rapport donne 125 au niveau 1 et 412 au niveau 2 ; 75 (« 1–10 ») est donc forcément au niveau 1 ou 2 (déduit du code, pas lu en base). Tout devis déjà au niveau ≥ 3, et tout devis neuf, imprime déjà la règle CE2E4 aujourd'hui.
- B ne touche que des devis aux niveaux 1 à 10. Tout devis au niveau ≥ 11, et tout devis neuf, imprime déjà le badge.
- La bascule au niveau 15 ne fait que faire franchir ces deux seuils anciens à des devis qui ne les avaient pas franchis.

## A. La ligne « Onduleur » du bandeau « Nos garanties »

### Le code

`apps/ventes/quote_engine/residential/theme.py::warranties_for` (l. 473-560) :

- **Niveaux 1-2 (l. 519-523, branche d'hier)** :
  - l. 514-516 : `_ond_opt` = la première garantie (`garantie_mois`) de chaque panier, `sans_items` puis `avec_items`.
  - l. 519 : deux lignes « Onduleur (option 1/2) » seulement si `deux_options` est vrai et que les deux valeurs diffèrent.
  - l. 522-523 : sinon, une ligne « Onduleur » avec la garantie du **premier** onduleur porteur de `garantie_mois` dans l'union des lignes (`_first_warranty`, l. 389-402, sur `_composition_rows`, l. 376-386, qui lit `sans_items`, puis `avec_items`, puis `items`).
- **Niveau ≥ 3 (l. 517-518, CE2E4)** : `_lignes_onduleur` (l. 443-456) appelle `_annees_onduleur` (l. 428-440).
  - `_annees_onduleur` prend, pour chaque onduleur, `garantie_mois`, ou à défaut la seule durée « N ans » du texte `garantie` de la fiche. Elle rend `None` si deux onduleurs ne sont pas d'accord ou si l'un est inconnu.
  - Document à deux options où chaque panier a un onduleur : une ligne par option, et l'option inconnue est omise (l. 447-454).
  - Sinon (document à une option, l. 455-456) : `_annees_onduleur` lit **toute l'union** `_composition_rows(d)`. Un désaccord entre onduleurs donne `[]` : pas de ligne.

### D'où venait « 10 ans » avant

Ce n'est pas un chiffre écrit en dur.
- La constante `WARRANTIES` (l. 334-339) contient bien « 10 ans Onduleur ». Mais `warranties_for` ne la rend entière que sans aucune ligne (l. 490-491) ou si un import échoue (l. 486-488).
- Pour l'onduleur, il n'y a pas de repli sur la constante (commentaire M6, l. 357-362 et 508-510).

Le chiffre vient de `garantie_mois`, la donnée du produit, posée sur chaque ligne par `lignes_classement.py::_line_to_item` l. 369 (`getattr(produit, "garantie_mois", None)`), ou de la fiche figée à l'envoi (`_CHAMPS_FICHE_FIGEE`, l. 263-264). C'est la garantie du premier onduleur rencontré dans l'ordre `sans_items` → `avec_items`, quel que soit l'onduleur réellement vendu dans l'option affichée.

### D'où vient la garantie après

De la même donnée : `garantie_mois` de la ligne, ou à défaut la durée unique du texte `Produit.garantie` (l. 437-439). Mais elle est lue pour **tous** les onduleurs du périmètre, et elle n'est imprimée que s'ils donnent tous la même durée.

### Pourquoi rien ne s'affiche sur 75, 125 et 412

Ce n'est ni un onduleur non reconnu, ni une fiche sans garantie. Le rapport a vu les deux durées (5 et 10 ans), donc les deux onduleurs sont reconnus et leurs fiches portent une durée. C'est le désaccord entre deux onduleurs du périmètre lu.

Exécution des trois fonctions pures (`_annees`, `_annees_onduleur`, `_lignes_onduleur`, extraites de `theme.py` par `ast`), avec un onduleur réseau à 120 mois et un hybride à 60 mois :

```
artefact (deux paniers = toutes les lignes, mono): []
QF6 mono avec (sans=G, avec=H), union lue: []
meme cas, option rendue seule (jumeau legacy): [('5', 'ans', 'Onduleur', 'garantie fabricant')]
deux options G | H: [('10', 'ans', 'Onduleur (option 1)', 'garantie fabricant'), ('5', 'ans', 'Onduleur (option 2)', 'garantie fabricant')]
```

Deux chemins du builder mènent à ce désaccord. Je n'ai pas pu établir, sans la base, lequel s'applique à chaque devis.

1. **L'« artefact deux onduleurs »** (`builder.py` l. 916-937).
   - Le devis porte un onduleur réseau ET un hybride sans alternative déclarée, donc `deux_options` est faux.
   - `sans_items` et `avec_items` reçoivent alors **toutes** les lignes (l. 926-927), et un avertissement interne est posé : « deux onduleurs non optionnels — devis à assainir par resynchronisation ».
   - Le document vend réellement les deux onduleurs. Le constat « hybride 5 ans ET réseau 10 ans dans la même option » (125, 75) correspond exactement à ce chemin, et l'ancien texte (5 ans sur 125, 10 ans sur 75) s'explique par l'ordre des lignes (premier onduleur rencontré).
   - Ici l'omission est **voulue** : deux produits vendus aux garanties différentes, et la règle dit « jamais la durée d'un autre produit » (l. 430-432).
2. **Le rétrécissement QF6** (`builder.py` l. 1120-1138).
   - Le scénario rangé est « Avec batterie » sur un devis qui a structurellement deux options : `deux_options = False`, mais `sans_items` garde le panier « sans », avec l'onduleur réseau (il est passé tel quel à la charge, l. 1754-1755).
   - `_lignes_onduleur` lit alors l'union (l. 455) et trouve l'onduleur réseau de l'option NON imprimée.
   - C'est ce que le rapport décrit pour 412 (« prise sur l'onduleur de l'autre option »). Dans ce cas, c'est un **défaut** : la bonne valeur (5 ans) est dans `avec_items` et n'est pas lue seule.
   - Le jumeau du même calcul le fait correctement : `legacy_etude.py::garanties_onduleur_document` l. 723-727 passe au même `lignes_garantie_onduleur` les seules lignes de l'option rendue (`"sans_items": _g._lignes_option_rendue()`) quand le document n'a qu'une option. Pour la même composition, ce jumeau imprime « 5 ans ». La bande premium imprime rien. Deux lectures, alors que la docstring de `lignes_garantie_onduleur` (l. 459-463) dit « pour qu'il n'existe qu'une lecture ».

Ce qui départage les deux chemins pour 412 : est-ce que son PDF imprime la ligne de l'onduleur réseau dans la liste du matériel ? Si oui, c'est le chemin 1 (voulu). Sinon, c'est le chemin 2 (défaut). **Non établi** (base non lue).

### Décisions qui s'appliquent

- **CE2E4** (`docs/plans/PLAN_AUDIT_MOTEUR.md` l. 315) : « une ligne par option … ou l'omission — jamais la durée d'un autre produit ». L'omission est donc une sortie prévue. Le texte ne traite que le cas « une option = un onduleur ».
- **M6** (commentaire `theme.py` l. 357-362) : pas de repli constant pour l'onduleur.
- **D-ACAL-115** (`docs/audits/decisions.yml` l. 5966-5975) : « Les nouveaux PDF impriment la marque et la garantie de l'onduleur réellement vendu ». Elle vise la page « Confiance, garanties » du PDF avec étude, mais son principe (l'onduleur réellement vendu) va contre la lecture de l'option non vendue du chemin 2.
- **D-ACAL-181** (l. 6714-6727) et **D-ACAL-185** (l. 6760-6769) : les devis envoyés peuvent changer, et les niveaux 1 à 13 passent au 15 après une liste confirmée ; les devis signés électroniquement ne sont pas touchés.
- La recherche `grep -n "garantie" docs/audits/decisions.yml docs/claude-memory/*.md` ne trouve aucune décision sur un document qui vend deux onduleurs de garanties différentes dans la même option.

### Options (A)

| # | option | effet sur un devis déjà envoyé | décisions |
|---|---|---|---|
| A1 | Garder l'omission (code actuel) | 75, 125, 412 perdent la ligne ; aucune durée fausse | conforme à CE2E4 et M6 ; contre D-ACAL-115 seulement si 412 est sur le chemin 2 |
| A2 | Document à une option : lire les seules lignes de l'option rendue, comme le jumeau `legacy_etude.py` l. 727 | 412, s'il est sur le chemin 2, imprime « 5 ans » ; 75 et 125 (chemin 1) inchangés : toujours rien ; touche aussi tout devis ≥ 3 au scénario rétréci | conforme à CE2E4 (« jamais la durée d'un autre produit »), à D-ACAL-115 et à « une seule lecture » |
| A3 | Deux onduleurs vendus ensemble : une ligne par onduleur (« hybride N ans », « réseau M ans ») | 75 et 125 regagnent deux lignes ; c'est un libellé client NOUVEAU | aucune décision ; à trancher |
| A4 | Assainir les devis « artefact » (resynchronisation déjà demandée par l'avertissement interne) | la composition du devis change, et donc son prix : hors rendu | à trancher, c'est un geste commercial |
| A5 | Garder la branche des niveaux 1-2 pour ces devis | réimprime « 10 ans » faux (75 ; 412 selon le chemin) | contraire à CE2E4 et M6 |

## B. Le badge « Validité : jusqu'au … · prix révisable au-delà »

### Le code

- `residential/cover.py::pastille_validite` (l. 42-50). Si `regles_validite_historique` est posé (niveau < 11), la pastille est `res_valable_jusqu` (« Valable jusqu'au {date} »). Sinon c'est `op_validite_jusqu` (« Validité : jusqu'au {date} · prix révisable au-delà »).
- Appelée sans condition dès qu'une date existe (l. 268-270).
- Jumeau C&I : `ci/couverture.py` l. 92-97, même garde.
- Format historique : `generate_devis_premium.py::_doc_text` l. 896-899, `{validite}` → `op_validite_jusqu`, sans garde de niveau.
- La date : `conditions_commerciales.py::delais_validite_et_kit` l. 478-492 → `utils/expiry.py::date_expiration` l. 28-35 (`date_validite`, sinon création + réglage société).

**Aucun de ces chemins ne lit `statut`.** `date_expiration` ne le lit pas non plus. Seul `is_expired` (l. 46) le lit, et il ne sert pas à la pastille.

### Le statut du devis

- Le code ne prévoit rien pour un devis accepté ou expiré : il imprime la date et la réserve quel que soit le statut.
- Ce n'est pas propre aux anciens devis qu'on fait monter. **Un devis NEUF (niveau 15) accepté aujourd'hui imprime au même endroit exactement « Validité : jusqu'au {date} · prix révisable au-delà »**, puisque 15 ≥ 11 et qu'aucun statut n'est lu.
- Avant le niveau 11, un devis accepté imprimait déjà « Valable jusqu'au {date} », sans statut lui non plus. Le changement porte donc sur la phrase « prix révisable au-delà », pas sur la présence d'une date.

### Décisions

- **D-CADV-3** (`decisions.yml` l. 3343-3352 ; `docs/claude-memory/cadence-v4-decisions.md` l. 12) : « validité 30 jours depuis l'envoi … prolongation à J28 tant que le devis est « envoyé » ; expiré = révision ». Elle raisonne sur le devis envoyé.
- **CADV83** (`PLAN_AUDIT_MOTEUR.md` l. 337, l. 510, l. 517) : « Ajouter « prix révisable au-delà » à la ligne de validité … Given un devis envoyé ». Rien sur le devis accepté.
- **ERR-CADV83-COUVERTURES** (commit `111cfbc18`) : passage par le niveau 11 pour qu'un devis envoyé garde sa pastille. C'est la règle du 08/10, remplacée pour l'avenir par D-ACAL-181.
- **D-ACAL-181 / D-ACAL-185** : les devis envoyés peuvent changer, et la bascule 1-13 → 15 se fait après une liste confirmée ; les signés électroniquement ne sont pas touchés.
- Aucune décision trouvée sur la mention de validité d'un devis **accepté** (`grep -n -i "validit"` dans `decisions.yml` : seulement l. 760 et l. 3344-3349).

### Options (B)

| # | option | effet sur un devis déjà envoyé ou accepté | décisions |
|---|---|---|---|
| B1 | Garder (code actuel) | les 17 gagnent la réserve, dont 5 acceptés ; cohérent avec ce qu'imprime déjà tout devis neuf accepté | conforme à CADV83 (tel que livré), D-ACAL-181 et D-ACAL-185 ; aucune décision sur l'accepté |
| B2 | Ne pas imprimer la réserve (garder la date seule) quand le statut est accepté | les 5 acceptés n'impriment que la date (« Valable jusqu'au … ») ; s'applique aussi aux devis neufs acceptés | nouvelle règle, à trancher ; compatible avec D-CADV-3, qui raisonne sur « envoyé » |
| B3 | Ne pas imprimer de pastille du tout sur un devis accepté | les acceptés perdent aussi la date, y compris les neufs | nouvelle règle, à trancher |
| B4 | Exclure les acceptés de la bascule (laisser leur niveau < 11) | ils gardent leur pastille, mais aussi toutes les autres anciennes règles (A comprise) | contre D-ACAL-185, qui n'exclut que les signés électroniquement |

## Non établi

- Le chemin du builder (artefact l. 916-937 ou QF6 l. 1120-1138) de chacun des devis 75, 125 et 412 ; et le niveau exact de 75 (1 ou 2, déduit du code).
- Si les 5 devis acceptés de B sont signés électroniquement (D-ACAL-185 les laisserait alors hors bascule).
- Si un devis accepté peut encore être re-rendu au client (lien public, renvoi) : non vérifié.

## Remarque hors périmètre (optionnelle)

Le jumeau `legacy_etude.py::garanties_onduleur_document` (l. 720) est gardé par `RENDUS_2511`, et non par le niveau 3 comme la bande premium : les deux lectures de la garantie onduleur n'ont pas la même porte.
