# Critique adverse — lot 22, moteur PDF du devis (coupures à l'instant réel ; garantie onduleur / validité) — 06/12/2026

Vérificateur en lecture seule, branche `dev-lot22` (HEAD `beb1ef271`). Commits relus : `59823aa7b`, `b8df9321e` (partie A),
`40fc6d3bf`, `78d772953` (partie B). Les quatre sont des ancêtres de HEAD (`git merge-base --is-ancestor`). Aucun test Django
lancé (hôte sans pile). Aucun montant, aucun nom de client.

## Défauts (correction ou écart à la demande)

| n° | défaut | fichier::symbole | attendu | servi | correctif en une phrase |
|---|---|---|---|---|---|
| 1 | L'« instant réel » est l'heure du `migrate`, pas celle où le nouveau code sert. `migrate` tourne (l.289-292) AVANT `up -d` (l.332-335), et un échec après `migrate` (up, health, `commit_servi`…) REVIENT à l'ancien code sans rétrograder le schéma (l.550-582) : la ligne 0166 garde son instant précoce. Toute signature posée pendant que l'ancien code sert (ancien schéma signé) compte « après » : à son prochain rendu, le devis montre le schéma neuf qu'il n'a pas signé. L'exemplaire signé figé (`signed_pdf_key`) reste intact. Fenêtre normale : quelques secondes ; sur un retour arrière : jusqu'au prochain déploiement réussi. | `apps/ventes/selectors_deploiement.py::instant_retrait_coupures` ; `migrations/0166_marque_retrait_coupures` ; `scripts/auto-deploy.sh` | « l'instant RÉEL du déploiement, enregistré par l'ERP » (0612-b n° 2) = le premier instant où le nouveau code sert | `MigrationRecorder.applied` de 0166 = heure du `migrate`, même si le déploiement est ensuite annulé | Enregistrer l'instant APRÈS le contrôle `commit_servi` (commande de gestion idempotente appelée par le script), ou au premier démarrage du nouveau code, plutôt que de lire `applied`. |
| 2 | Niveaux 1-2, document à UNE option (rétrécissement QF6 / L-VAR) : la ligne « Onduleur » lit le PREMIER onduleur de l'union. `_composition_rows` met `sans_items` en premier, donc un document « Avec batterie » imprime la durée de l'onduleur de l'option sans batterie, NON imprimée. C'est un chiffre faux lu par le client : le défaut établi, laissé ouvert sur ces niveaux. | `quote_engine/residential/theme.py::warranties_for` (l.536-542 : branche `regles_avant_2710 / regles_calcul_origine`, `elif ond_present and ond_ans` sur `_first_warranty(rows, …)`) | « ne lire que l'option rendue » (défaut établi, 0612-c) ; « touche aussi les devis déjà envoyés » (n° 1, D-ACAL-181) | la durée de l'onduleur de l'autre option, ou rien si elle est inconnue | Dans la branche des niveaux 1-2, hors `garantie_onduleur_union`, lire `_first_warranty(_lignes_option_rendue(d) or rows, …)`. |
| 3 | Jumeau non corrigé (cause identique, préexistant) : la ligne « Batterie » (et « Panneaux / Performance ») du bloc des garanties résidentiel est lue sur l'union. Un document « Sans batterie » à une option imprime ainsi la garantie d'une batterie qu'il ne vend pas. Le jumeau C&I filtre ce cas ; le résidentiel ne le fait pas ; aucun test ne le couvre. | `residential/theme.py::warranties_for` (l.575-578, `_first_warranty(rows, _est_batterie, …)`) ; servi par `residential/trust.py:442` | l'option rendue seule (même règle que le défaut établi) ; jumeau `ci/blocs.py::garanties_servies` (l.81-85, retire la Batterie si `avec_ok` est faux) | une garantie batterie sur un document sans batterie | Lire Batterie et Panneaux sur `_lignes_option_rendue(d) or rows`, sous la même garde `garantie_onduleur_union`. |
| 4 | La correction de `40fc6d3bf` ne touche que le rendu : les données d'un devis non accepté à une option ne changent pas, donc son empreinte PVFRESH ne bouge pas. « Télécharger » et la pièce jointe d'un nouvel envoi resservent le PDF stocké d'avant le déploiement, sans ligne « Onduleur », jusqu'à ce que les données du devis changent ou qu'on clique « Générer PDF ». La page `/proposition` re-rend, elle : la page et le PDF divergent, ce que PVFRESH devait empêcher. | `quote_engine/builder.py::cle_pdf_a_jour` (l.3045-3071 ; empreinte = `residential/renderer.py::_fingerprint`, JSON des données seules) ; lecteurs `views/devis_pdf.py:351`, `email_service.py:241` | « touche aussi les devis déjà envoyés à leur prochaine régénération » (0612-c n° 1) | l'ancien fichier, pour tout chemin qui sert le PDF stocké | Poser une clé de données sur un document à une option (comme `validite_prix_convenu` le fait pour la partie B) pour que l'empreinte bouge et que le fichier soit re-rendu ; sinon, l'écrire comme limite connue. |

## Réponses aux points 1 à 10

1. **NON** (fenêtre non close). Cache : correct, `None` n'est jamais mémorisé (`selectors_deploiement.py::instant_retrait_coupures` : `if instant is None: return None` avant `_CACHE[...] = instant`). Fenêtre : défaut n° 1, avec l'ordre `migrate` (l.289-292) puis `up -d` (l.332-335) et la règle « le SCHÉMA n'est jamais rétrogradé » (l.550-582) dans `scripts/auto-deploy.sh`. La durée réelle n'est pas lisible dans le script.
2. **OUI** (acceptable). En CI, l'instant vaut l'heure du `migrate` de la base de test. Les tests de la lane simulent le sélecteur (`test_regles_calcul_rendu_origine.py:688`, `lu = 'apps.ventes.selectors_deploiement.instant_retrait_coupures'`) ou signent à `timezone.now()` (`test_regles_calcul_nouveaux_rendus.py:1317`). `test_quote_engine_amot14_cle_pdf_options.py::test_signe_au_niveau_15_apres_le_retrait_garde_le_rendu_neuf` signe le 10/12/2026 ; dès que la CI migrera après cette date, `_signe_avant_retrait_lot22` le comptera « avant ». Il n'affirme pourtant que `phrases_profil_ouvertes` (l.179), qui suit la constante du lot 20 : aucune assertion ne bascule.
3. **OUI**. Lecteurs : `regles_calcul.py:394`, `regles_calcul.py:409` et `builder.py:503-504` (`git grep instant_retrait_coupures_schema`). Le registre n'est lu qu'une fois par processus après la première trouvaille, et seulement pour une signature datée sur un devis que l'ancienne règle fermait, ou pour un devis accepté (builder). Sur une base sans 0166, il est relu à chaque appel (pas de cache de `None`), ce qui est voulu. Le cache de processus peut rendre un `assertNumQueries` sensible à l'ordre des tests : non observé, voir « non vérifié ».
4. **OUI**. `lint-imports` : « Contracts: 22 kept, 0 broken. » `selectors_deploiement` n'importe que Django : pas de cycle.
5. **OUI**. Conforme à D-ACAL-181 et D-ACAL-194 : coupures n° 4 et n° 7 retirées sauf pour un devis envoyé avant ET signé électroniquement avant l'instant (`regles_calcul.py::_ouvert_hors_signature_anterieure`, prédicats l.387-409). `phrases_pdf_2511_ouvertes` et `drapeaux_pdf_2511` restent sur la constante du lot 20, conformément au « point clos » de 0612-c.
6. **OUI** pour un document à une option au niveau 3 ou plus : `theme.py::_lignes_onduleur` lit `_lignes_option_rendue(d) or rows`. Rejeu de la lane dans le message de `40fc6d3bf` ; tests `test_moteur_garanties_co2.py::test_document_mono_lit_la_garantie_de_l_onduleur_rendu` et `…_signe_avant_le_retrait_garde_son_rendu`, NON LANCÉS. Cas « deux onduleurs » (une option servable dont le panier contient deux onduleurs de durées différentes) : omission, voir « optionnel ».
7. **NON** (incomplet). Une ligne par option quand les deux diffèrent : le premium au niveau 3 ou plus (`_lignes_onduleur`), le premium aux niveaux 1-2 quand les deux valeurs sont connues (l.538-540), l'étude legacy sous `RENDUS_2511` (`legacy_etude.py::garanties_onduleur_document` l.712-730) et le C&I (`_OPTION_GARANTIE`). Restent ouverts : les niveaux 1-2 à une option (défaut n° 2) et la batterie lue sur l'union (défaut n° 3). L'une-page (`legacy_onepage.py:370`) n'est pas vérifiée.
8. **OUI**. `cycle_vie.py::accept_devis` pose `statut = ACCEPTE` et `date_acceptation` ensemble (l.1501-1502). La désacceptation remet les deux (l.1814-1815). Les deux champs sont en lecture seule dans `serializers.py:1325`. La date s'imprime sans « prix révisable » en fr, en et ar (`test_un_devis_accepte_garde_la_date_sans_prix_revisable`) et le C&I a le même jumeau (`ci/couverture.py::pastille_validite`). La page web n'écrit pas « révisable » (aucune occurrence dans `apps/web/src`). Lignes antérieures à la migration 0017 : non vérifiables sans base.
9. **OUI** pour un devis accepté : `validite_prix_convenu` entre dans `data`, l'empreinte (`builder.py::empreinte_donnees_pdf` → `_fingerprint`, JSON trié des données) bouge, et `cle_pdf_a_jour` re-rend (l.3069-3071). Devis signé électroniquement : son exemplaire signé est figé dans `DevisSignature.signed_pdf_key`, distinct de `fichier_pdf`. Les envois le préfèrent (`email_service.py:197`, `:236` `if not signed_key and key`) et la page publique aussi (`public_views.py:2079-2090`) : il n'est jamais re-rendu. Le `fichier_pdf` interne d'un devis signé avant le retrait, lui, n'est PAS exclu : `garantie_onduleur_union=True` entre dans `data` et force UN re-rendu, qui garde l'union et la mention de validité historique (la clé `validite_prix_convenu` n'est pas posée quand `_signe_avant_lot22` est vrai). Pour un devis non accepté à une option, l'empreinte ne bouge pas : défaut n° 4.
10. **OUI** (forme seulement). `builder.py:503` est le SEUL import, hors du module, d'un nom privé de `regles_calcul` : tous les autres importateurs prennent des noms publics. Aucun risque de correction : la signature `(devis, retrait=…)` est celle qu'appellent les prédicats. Voir « optionnel ».

## Partie C — sorties

```
$ cd backend/django_core && lint-imports 2>&1 | tail -5
(ACAL2018) KEPT
Contracts: 22 kept, 0 broken.

$ python -m flake8 --max-line-length=120 apps/ventes/quote_engine apps/ventes/domain apps/ventes/selectors_deploiement.py | tail -5
(sortie vide)

$ PYTHONIOENCODING=utf-8 python scripts/check_forme_code.py --base origin/main | tail -8      # rc=1
check_forme_code : ÉCHEC — 8 constat(s) C20
  - [FICHIER_MUR] .../quote_engine/builder.py : +11 lignes logiques nettes > budget 0          (40fc6d3bf, 78d772953)
  - [FICHIER_MUR] .../quote_engine/generate_devis_premium.py : +4 > budget 0                   (78d772953)
  - [FICHIER_MUR] .../tests/test_regles_calcul_nouveaux_rendus.py : +41 > budget 0             (59823aa7b)
  - [FONCTION_MUR] builder.py::build_quote_data : 460 lignes logiques : +5                       (lanes B)
  - [FONCTION_MUR] generate_devis_premium.py::apply_quote_data : 207 lignes logiques : +2        (78d772953)
  (+ 3 constats hors de ces lanes : calepinage/services/electrique.py, calepinage/views/calepinages.py,
     calepinage/services/plan_par_defaut.py::SimulationRefusee [FACADE])
```

Le portail de forme est ROUGE : cinq de ses huit constats viennent des quatre commits relus (attribution par
`git log origin/main..HEAD -- <fichier>`). C'est un écart de forme, pas de correction, mais il bloque une fusion contrôlée.

## Optionnel (forme, durcissement, à trancher)

- **À trancher par le fondateur.** Une option servable dont le panier porte deux onduleurs de durées différentes (artefact « deux onduleurs », `builder.py` vers l.930-947) : `_annees_onduleur` rend `None` et la ligne « Onduleur » est omise. La lane écrit « omission voulue ». Cela heurte la lettre de 0612-c n° 1 (« rien de caché »), mais aucune option de rendu n'a été tranchée pour ce cas.
- `builder.py::_signe_avant_retrait_lot22` importe le nom privé `_signe_electroniquement_avant_retrait`. Il faudrait exposer un prédicat public dans `regles_calcul` (par exemple `signe_avant_retrait_reel(devis)`), comme le sont `schema_electrique_ouvert` et les autres.
- `apps.ventes.selectors_deploiement` ne figure pas parmi les modules sources du contrat ADEV71 de `.importlinter`. Ce n'est pas une violation : c'est une feuille qui n'importe que Django.
- Une base restaurée par `pg_dump` garde la ligne 0166 d'origine ; une base reconstruite par `migrate` reçoit un instant plus tardif, qui compte « avant » des signatures réellement postérieures au déploiement. Le cas est sans effet en production, à noter pour les copies.
- Les tests de base qui datent une signature en dur sont désormais lus par rapport à l'heure du `migrate` de la CI, donc à la date du jour. Aucun n'affirme aujourd'hui une clé dépendante, mais c'est un piège pour le prochain test qui le ferait.

## Non vérifié

- Aucun test Django lancé : ni les tests ajoutés par les lanes, ni les goldens `golden/moteur/build_quote_data` (la lane les dit inchangés).
- Rendu une-page (`legacy_onepage.py::garantie_ligne_onepage`) d'un document à une option.
- Durée réelle de la fenêtre `migrate` → `up -d` en production (le script n'écrit aucune mesure) ; heure `applied` de 0166 une fois déployée.
- Devis acceptés antérieurs à la migration 0017 sans `date_acceptation` (il faudrait une base).
- Textes du catalogue en/ar de la mention de validité, au-delà du test de la lane ; jumeau C&I en trois langues relu seulement dans le diff.
- Sensibilité à l'ordre des tests `assertNumQueries` sur un rendu de devis accepté (cache de processus) : non observée.
