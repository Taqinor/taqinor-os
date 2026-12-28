# Critique adversariale du lot 91 (PR 1788)

**Verdict : PEUT FUSIONNER SAUF 2 corrections.**

Les deux défauts sont déjà sur `main` : le lot 91 ne les crée pas et ne les aggrave pas. Il ne les corrige pas non plus. Aucune régression trouvée dans le code du lot.

Code jugé : `2af385f686`. Le commit suivant, `c5952c3183`, ne change rien sous `backend`, `frontend` ni `apps` (`git diff --stat` vide). Essais joués en SQLite, météo simulée, par des modules écrits hors du dépôt.

## Défauts

### 1. Pompage : l'écran d'édition du vendeur montre toujours un autre m³/jour que le PDF

Lieu : `backend/django_core/apps/ventes/etude_pompage_view.py:137` (`etude_pompage_preview`).

Cause : l'aperçu appelle `etudier_pompage(...)` sans `facture`. Il étudie donc le champ que le moteur RECOMMANDE, jamais les panneaux des lignes du devis. L'étude rangée, que le PDF imprime, passe `facture=facture_du_devis(...)` (`conception/etudes_lignes.py:355` et `:373`). L'écran pourrait envoyer le nombre dessiné, mais il ne le lit que si l'adresse porte `?calepinage=` (`frontend/src/pages/ventes/generator/hooks/useLeadClientEcran.js:66`) ; ouvert par `?edit=`, il envoie « rien ».

Exécuté, un même devis et un même pan à 45° sud, seule la quantité de panneaux change :

| Panneaux au devis | m³/jour rangé et imprimé | Aperçu de l'écran |
|---|---|---|
| 10 | 57,1 | 136,8 (13 panneaux) |
| 12 | 110,3 | 136,8 (13 panneaux) |
| 20 | 237,7 | 136,8 (13 panneaux) |
| 6 | 0,0 | 136,8 (13 panneaux) |

Quand le corps porte `champ.nb_panneaux_pose` égal au devis, l'écran rend le nombre du PDF dans les quatre cas.

C'est le mécanisme de L90I-2 : 74,9 pour 20 panneaux à l'écran, 36,5 pour 12 au PDF. Le client lit le bon nombre, le vendeur un autre.

Ce lot ne le corrige pas : aucun de ces trois fichiers n'est dans le diff. Le test `test_d_acal_386_ecran_et_deux_pdf_disent_le_meme_volume` ne peut pas le voir : il met d'abord au devis le nombre de panneaux que l'écran recommande.

Correction : en édition, l'aperçu étudie les panneaux des lignes du devis ; test avec un nombre différent du champ recommandé.

### 2. Révision : « Main d'oeuvre et pose » sous l'article « Suivi journalier… » reste facturée deux fois, sans que la pose soit nommée

Lieu : `backend/django_core/apps/ventes/domain/revision_lignes.py` (`_genre`, `_double_possible`).

Cause : le genre vient du rôle de l'article (`suivi`), ou du rôle déduit de son nom, avant la désignation. La ligne est donc comparée au suivi, jamais à « Installation ».

Exécuté avec `garder_les_lignes_non_decidees` sous `doubles_retires`, « Installation » étant composée :

| Article de la ligne | Ligne de suivi composée | Résultat |
|---|---|---|
| Suivi journalier…, rôle `suivi` ou sans rôle | non | reste, **aucun double dit** |
| Suivi journalier…, rôle `suivi` ou sans rôle | oui | reste, avis qui nomme **« Suivi journalier… »** au lieu d'« Installation » |
| Suivi journalier…, rôle `accessoires` | oui ou non | reste, avis juste (« Installation ») |
| Article neutre | oui ou non | reste, avis juste |
| Article du même nom | oui ou non | retirée |

Scénario : cas de L90I-3, 3 000 MAD de pose à côté d'« Installation » à 5 000. Le vendeur lit « ligne hors conception, gardée » et envoie un devis où la pose compte deux fois. « Coffret de protection AC/DC » sous cet article a le même défaut.

Correction : quand la désignation dit clairement un genre, la comparer aussi à ce genre. L'avis suffit ; retirer la ligne n'est pas nécessaire.

## Ce qui tient

**D-ACAL-390 (pompage).**
- Chaque pan garde sa pente et son orientation ; un pan sans pente prend celle de la fiche. Tests verts.
- Résidentiel, commercial, industriel inchangés : `pente_du_pan_d_abord` vaut faux par défaut et seul `pans_de_pompage` le passe à vrai (lecture, et test des auteurs vert).
- Un devis envoyé, ou renvoyé au brouillon, garde son m³/jour (test vert).
- PDF complet : le nombre rangé y figure dans les quatre cas ci-dessus. PDF une page : couvert par le test des auteurs, vert.

**D-ACAL-392 (variantes).** Douze variantes exécutées :
- Kit et structures suivent les panneaux ; ×0,1 et ×0,01 donnent 1, jamais 0 ni moins.
- Prix unitaires inchangés. Le total est la somme des lignes, au TTC arrondi à la centaine inférieure (règle existante).
- Devis d'origine intact dans tous les cas, y compris envoyé ; la copie est un brouillon.
- Pompage ×1,5 : 18 panneaux, 18 kits, 18 structures, ni onduleur ni batterie ajoutés.
- Lignes verrouillées : prix gardé, quantité mise à l'échelle comme les panneaux (12 → 6). Conforme à « chaque ligne suit », à savoir.

**D-ACAL-387, désignations de L90I-3.** « Protection anti-oiseaux », « Installation borne de recharge » et « Transport de gravats » restent dans tous les cas joués, sur les trois marchés. La perte de lignes vendues est corrigée.

**Écran, par lecture seulement.**
- Le motif lu (`lignes_changees[].motif`) est la clé que le serveur rend ; il s'affiche « Faisait double avec « … » ».
- La phrase d'ACAL700 (`ResultatIncomplet.jsx:351`) est celle de la maquette, mot pour mot.
- Un catalogue en échec offre « Réessayer » dans les bandeaux et dans le choix du produit.

**Règles permanentes.** Le diff serveur tient en trois fichiers de `apps/ventes/domain` : aucune requête nouvelle hors du devis, aucun `prix_achat`, aucun import vers une autre application. Aucun test affaibli trouvé dans le diff.

## Tests et CI

- `test_agr123_rafraichir_pompage`, `test_qj15_variants`, `test_err_qjr570_ligne_composee` : 109 tests, 108 verts, 1 erreur. L'erreur, `test_lot90_dry_run_n_ecrit_rien_et_liste_les_prestations_rangees_panneau`, vient de SQLite (`near "SET": syntax error`, commande propre à PostgreSQL), pas du lot. La CI doit la confirmer verte.
- CI de la PR 1788 au dernier relevé : relancée sur `c5952c3183`. `changes`, `ci-image-check` et `stage-names` passent ; **tests serveur, tests d'écran, e2e et lint encore en attente**. Ne pas fusionner avant leur fin.

## Non couvert

- Aucun écran ouvert, aucun test d'écran (vitest) joué.
- Vraie météo : PVGIS simulé partout.
- Le rôle réel de l'article « Suivi journalier… » dans l'ERP d'essai n'a pas été relu : les trois possibilités ont été jouées.
- Captures de référence (goldens) du diff : non relues en détail.
- « Transport » fondu dans l'autre ligne « Transport » (L90I-3) : non rejoué.

## OPTIONNEL

- Variante d'un devis à deux options de tailles différentes avec un kit COMMUN : il suit l'option sans batterie. Exécuté : 5 et 14 panneaux, 14 kits, ×1,5 → 21 panneaux mais 22 kits ; 1 et 14 panneaux, ×0,5 → 7 panneaux mais 14 kits. La composition automatique sépare ces lignes ; seul un devis fait à la main est touché.
- D-ACAL-390 dit que la pente de la fiche sert « sans pan dessiné ». Le code prend alors le plan de référence du site (test : `site_reference`), comme avant ce lot. Accorder le texte ou le code.
- Un kit à quantité décimale (12,5) donne 6,25 à ×0,5.
