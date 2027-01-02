# L5 ventes — lot 2 : 16 défauts confirmés — ÉTAT

Branche `l5-ventes/lot2-defauts` (partie de `origin/main` 6376250d). Rien n'est coché dans les plans, rien n'est fusionné.

## Reprendre ici

**Où on en est.** Les 16 tâches sont corrigées, chacune avec son test écrit rouge d'abord ; la critique finale est passée et ses constats sont traités. La PR 1825 a été FERMÉE par le poste (règle du fondateur du 01/01/2027 : une seule PR à la fois pour toute la campagne L5). **La CI n'a donc pas jugé cette tête** : elle ne tourne que sur une PR.

**À faire, dans l'ordre.**
1. FAIT : `origin/main` 778b48f9 (lot 1 mergé) fusionné, 4b00334d. Conflit unique dans `_remplacer_lignes`, les deux lignes gardées. 25 modules ciblés rejoués après la fusion : 845 tests verts (base sans migrations). `test_quote_engine_snapshot.py` : 1 rouge sur 5 (`residentiel_full_p3.png`, 18,40 %), le MÊME au centième sur `origin/main` 778b48f9 dans le même conteneur ; image NON régénérée, l'écart n'est pas celui de nos corrections.
2. Le poste rouvre la PR 1825 ; corriger les rouges de la CI.
3. Le poste joue les gestes ci-dessous, PDF compris, avant la fusion : lanes 1 et 2 changent des chiffres vus par un client.

**Ce qui a été joué ici, sur la tête finale.** 23 modules de test ventes (864 tests) sur une base Postgres locale SANS migrations : 863 verts, 1 rouge, `test_quote_engine_snapshot.py::TestQuoteEngineGoldenSnapshots::test_full_format_three_pages` (image de la page 3 résidentielle, écart de 18,40 %), IDENTIQUE sur `origin/main` 6376250d dans le même conteneur, donc pas dû au lot ; cause non cherchée (polices du conteneur ou image de référence périmée) ; ce test étiqueté `pdf` ne tourne pas dans la CI rapide. Front : `DevisGeneratorEditEnvoye.test.jsx` 6 sur 6. Gardes : flake8, eslint, étapes, forme du code, placement des tests, imports, contrats, schéma OpenAPI, CODEMAP, tous verts. CI de la première poussée (lane 4 seule) : 33 verts, aucun rouge, 1 sans verdict. NON joué : CI, schéma migré, écrans, PDF regardé à l'œil.

| Tâche | État | Commit | Test (rouge avant, vert après) |
|---|---|---|---|
| ADNV1 | corrigé | 1f01c30e, puis e3e79058 et 383fdeff | `test_ciq206_flux_ci.py::RecompositionGardeOptionSansTests` |
| ADNV2 | corrigé | 34f19890 | `test_ciq116_taille_ci.py::HauteTensionOptionAvecTests::test_accessoire_absent_jamais_sous_chiffre` |
| ADNV31 | corrigé | 180a48cd, 3ec9811c, puis 5b411429 | `test_stkcat23_role_ligne.py::EcritureDuRoleTest` (`test_assistant_*`) |
| ADNV30 | corrigé | 9a67d7a7 | `test_quote_engine_amot36_pages_ci.py::CapaciteNominaleClientTests::test_contrats_nomment_la_capacite_nominale` |
| ADNV32 | corrigé | 5f3cf93e, a92f7d5f, 044cdddf | `test_ciq206_flux_ci.py::DepartUneBatterieRemiseTests` |
| ADNV39 | corrigé | 7aaa30f3 | `CapaciteNominaleClientTests::test_nominal_imprime_quand_servi` + garde de classe `::test_garde_de_classe_aucun_rendu_client_ne_porte_l_utile` |
| ADNV3 | corrigé | 93781403 | `test_devis_auto.py::CompositionImposeeTest::test_catalogue_batterie_dit_le_nombre_que_la_composition_pose` |
| ADNV34 | corrigé | b04d10a5 | `test_aprf6_liste_sans_conception.py::ListeLegereT4X4005Tests::test_assistant_liste_meme_devis_que_l_ecran` |
| ADNV35 | corrigé | 86c181b4 | `test_agent_actions.py::LignesAssistantEcritureTest::test_supprimer_des_deux_options_et_ligne_commune_separee` |
| ADNV36 | corrigé ; clause `?panier=²:1` contestée (déjà un 400 nommé sur `main`) | 1888ed82 | `test_agent_actions.py::DevisChercherAssistantTest::test_entier_unicode_400_partout` |
| ADNV37 | corrigé | 26a0af3e | `test_adev41_garde_portee_ventes.py::PerimetreEntiteAssistantFacturesTests` |
| ADNV5 | corrigé | 29712402 | `test_devis_auto.py::CompositionImposeeTest::test_onduleur_par_puissance_*` |
| ADNV6 | corrigé | a61a6618 | `::CompositionImposeeTest::test_marqueur_ignore_quand_l_onduleur_impose_a_ete_remplace` |
| ADNV33 | corrigé | 5d7465a9 | `test_apdf_options_relayees.py::DevisFinalSansVisiteTests` |
| ADNV40 | corrigé | fca238c7 | `DevisGeneratorEditEnvoye.test.jsx` (-t ADNV40) |
| ATCH60 | corrigé (fichier à ventes, vérifié) | 68f63c19 | `test_qx32_devis_events_selector.py::Qx32DevisEventsTests::test_devis_ids_des_sujets` |

### Gestes à jouer par le poste

Devis et PDF (avant la fusion) :
- **ADNV39 / 30 / 32** : devis C&I avec 9 batteries dont la fiche publie `bat_kwh_nominal` 5,12. Ré-enregistrer les lignes, ouvrir `/proposal` en industriel puis commercial, fr / en / ar → « 46,1 kWh », jamais « utiles ». Cocher « départ à une batterie » sur un brouillon → « 1 batterie de 5,12 kWh ». Ouvrir un devis envoyé SANS le ré-enregistrer → texte inchangé. Montants en dirhams identiques partout.
- **ADNV1** : brouillon industriel « Les deux », panneau à 950, ajouter « Transport » 3 000, enregistrer, « Batteries au départ » = 1 → 950 et Transport gardés, panneaux comptés une seule fois, total « sans » inchangé ; revenir ensuite à cette version → Transport présent. Puis remplacer à la main la batterie « avec » et refaire le geste → refus qui nomme la ligne, devis inchangé.
- **ADNV2** : retirer le rôle C&I `rack_batterie_ht` de son article, devis automatique industriel « Les deux » (lead sans hybride basse tension) → offre réseau seule et alerte interne nommant le rack ; rôle remis → option « avec » et ses 2 accessoires.
- **ADNV31** : assistant, ajouter une batterie sans nommer l'option, puis `/proposal` → « Sans batterie » ne la porte pas, total inchangé. Demander de remplacer les panneaux communs par une batterie → refus.
- **ADNV40** : Directeur, devis accepté, Édition complète, historique, « Revenir à cette version », « Passer outre » → 200.

Assistant et API :
- **ADNV3** : recherche « batterie 5 kWh » → nombre de modules et prix TTC total, aucun prix d'achat.
- **ADNV34** : compte de l'assistant par statut = écran Devis.
- **ADNV35** : retirer une ligne commune de l'option « sans » → ligne d'origine rendue avec sa quantité, et dite restée dans l'autre option.
- **ADNV36** : `?limite=²` → 400.
- **ADNV37** : rôle borné à l'entité A → facture de l'entité B introuvable, relance 404.
- **ADNV5** : lead monophasé, `POST ventes/devis/auto/ {lead, nb_panneaux: 14, onduleur_kw: 10}` → l'onduleur mono ; sans mono de 10 kW → 409 « monophasé ».
- **ADNV6** : hybride et 10 kWh imposés, remplacer l'hybride, supprimer la batterie, resynchroniser une pose avec batterie → matériel du catalogue, sans « imposé ».
- **ADNV33** : `replace-lines {devis_final: true}` sur un lead moyenne tension sans visite → 409 (aussi `/atomic` et `devis/auto/`).
- **ATCH60** : aucun écran.

## Critique finale : constats et suites
1. BLOQUANT, ADNV1 : équipement posé à la main compté deux fois (22 batteries, 132 panneaux) → corrigé, e3e79058 (même article : il tient la place, à son prix ; autre article : 409 nommé).
2. BLOQUANT, ADNV31 : panneaux communs remplacés par une batterie dans les deux options → corrigé, 5b411429 (409).
3. À corriger, ADNV1 : « Transport » absent de l'instantané de version → corrigé, 383fdeff.
4. Livrables manquants → ce fichier et `RENDUS-QUI-CHANGENT.md`.
5. Fuite préexistante hors du lot : voir la première note ci-dessous.

## Constat du poste : l'économie d'un devis envoyé bouge de 7 MAD au ré-enregistrement (DEV-202611-0087)
**Réponse : la capacité nominale ne déplace aucun dirham ; `main` donne les mêmes chiffres que le lot.** Un même devis C&I envoyé, à deux options, rangé sans la clé nominale, ré-enregistré par `replace-lines` sur `origin/main` 778b48f9 et sur ce lot, comparé champ par champ (étude rangée, environ 4 250 valeurs ; nombres retenus du rendu PDF, 397) :

| Cas | Économie « avec » avant → après, `main` | Idem, lot 2 |
|---|---|---|
| Banque homogène | 98 992,71 → 98 992,71 | identique |
| Banque mêlée 2 × 16 + 1 × 5 kWh | 68 508,06 → 68 508,06 | identique |
| Homogène, étude recalculée en entier | 98 992,71 → 98 992,71 | identique |
| Mêlée, étude recalculée en entier | 68 508,06 → 68 508,06 | identique |
| Mêlée, fiche batterie changée depuis l'envoi (utile 15,27 → 15,30), étude recalculée | 68 508,06 → **68 538,60** | 68 508,06 → **68 538,60** |
| Mêlée, fiche changée, étude non recalculée | 68 508,06 → 68 508,06 | identique |

Seul écart entre les deux arbres, partout : `option_avec.batterie.capacite_nominale_kwh`. Test permanent : `test_ciq206_flux_ci.py::DepartUneBatterieRemiseTests::test_la_nominale_ne_bouge_aucun_dirham_banque_melee_comprise`.

**Ce qui fait bouger l'économie** est donc antérieur au lot : quand l'empreinte rangée ne correspond plus, l'enregistrement recalcule l'étude avec le catalogue DU JOUR. L'empreinte ne contient pas la capacité, ni utile ni nominale.

**Cause probable** : la fiche de la batterie. `REJEU-ECRAN.md` relève une capacité utile rangée à 15,27 et une fiche à 15,28 aujourd'hui (valeur de `seed_catalogue.py`). Ce seul changement, joué sur `origin/main` e9e648d0, étude recalculée : 68 508,06 → 68 518,24, même ordre de grandeur que les 7 MAD vus.

**Non vérifié** : la cause exacte sur DEV-202611-0087 (la copie de revue n'est pas accessible d'ici). Pour conclure sur ce devis : depuis la même copie, le ré-enregistrer avec le code de `main` ; 66 144 attendu. Et comparer `etude_params.etude_ci.empreinte` avant et après : différente, l'étude a été recalculée.

Deux constats optionnels, NON traités : « 3 × PowerBrick SC 16 kWh » (`CarteResultatCi.jsx:195` écrit le nombre total à côté du nom du seul modèle majoritaire ; fichier que le lot ne modifie pas) et « 1 · — × Disjoncteur » en page 2 du PDF (cause non cherchée ; présent avant et après le ré-enregistrement selon le poste).

## À trancher par le poste ou le fondateur
- ADNV1, écart au texte de la tâche : un article dont le prix dépend de la taille (paliers, barème au panneau, forfait C&I) ne garde son prix que s'il a été tapé à la main ; sinon il prend celui de la nouvelle taille. Une quantité tapée sur une ligne d'équipement est recalculée.
- ADNV31 : un onduleur réseau ajouté ou remplacé sans option nommée va dans les deux options (le refuser bloquerait une extension C&I légitime).
- Devis C&I envoyés encore ouverts : les basculer d'un coup vers la capacité nominale, ou au prochain geste de chacun (voir `RENDUS-QUI-CHANGENT.md`).

## Notes hors périmètre (rien touché)
- **Stock, test à date écrite en dur** : `apps/stock/test_xstk16_decoupe_reconditionnement.py::DecouperProduitTests::test_propage_lot_et_peremption` crée un lot périmé au 01/01/2027 ; depuis le 02/01/2027 la sortie est refusée (« Le lot LOT-A est périmé »). Rejoué sur `origin/main` e9e648d0 : même erreur. La CI de toute branche est rouge tant que cette date n'est pas repoussée.
- **Isolation** : `apps/facturation/recouvrement.py::factures_dues_qs` ignore le périmètre d'entités ; `assistant/impayes/` sert donc encore des factures d'une autre entité (joué par la critique : 4 factures au lieu de 2). `_factures_compactes` (ventes) n'est borné que par la société (lu).
- `apps/installations/views/assistant.py` : même lecture d'entier fragile que « ² » possible, non vérifié.
- `apps/taches` : l'appel de `devis_ids_des_sujets` (ATCH62) reste à faire.
- `domain/resynchronisation.py::_permuter_onduleur` change l'onduleur sans mettre `role_devis` à jour : un hybride peut rester rangé « réseau ».
- `ControleBatteriesDepart.jsx` n'ouvre pas le geste au Directeur ; le texte du refus `lignes_modifiees` est à revoir ; `quote_engine/figures.py` garde le libellé interne « Capacité utile » ; les écrans vendeur `CarteResultatCi`, `CarteEconomieCi`, `DevisOffresTailles` montrent encore l'utile.
- `public/payload_batterie.py` et `horaire/public.py` : `capacite_kwh` des paliers résidentiels semble être l'utile, à vérifier contre la décision du 04/12/2026.
- `variantes_taille.py::_porter_les_onduleurs` : contesté comme jumeau d'ADNV6 (les copies ne portent jamais le marqueur) ; lectures mortes et docstring fausse à nettoyer.
