# Critique des plis CI du lot 22 (ci-gardes, ci-textes, ci-jugement), lecture seule

Base jugée : `6c2a9e8ac` (SHA figé ; la branche a depuis avancé à `b923f6e47`, non relue). Rouges : `ci-1635-serveur.md`.
Preuves : `git show <sha>`, `git show 6c2a9e8ac:<chemin>`, scripts purs dans le scratchpad de session (`plis/`).

## Pli ci-gardes

**342dd087a : sans réserve.**
1. Aucun lecteur oublié. Commits d'origine : `7534dab19` (nom_du_champ, lu par `a_renseigner`), `3dd661991` (motif_periode, lu par `_periode`), `0a95bf514` (conformite_onduleur, lu par `cellule_conformite`, elle-même lue par les deux tables), `b2c666918` (motif_client_du_quantile : son message vise la Synthèse seule). `git grep -w` des quatre anciens noms à 6c2a9e8ac : 0 référence, tests compris.
2. `rapport/production.py::texte_non_publie` (l.69-80) n'imprime le motif servi que sur un résultat incomplet, comme `synthese._quantile`. Sur un résultat complet, il imprime « — » sans cause : ce n'est pas un lecteur oublié (voir facultatif F2).

**dd4bb0bc4 : sans réserve.** Le changement de test est la règle C5, pas un affaiblissement.
1. C5 (`critique-restes-bc-reprise-schema.md:50-56`) interdit la troncature. Les deux attentes « … » de `test_calx233_sld_libelles.py::TitreDeBlocLongTest` exigent maintenant le texte ENTIER (assertEqual sur les lignes) et une taille plus petite. La garde de largeur reste, mesurée à la taille rendue. Classe extraite par ast et lancée : `Ran 7 tests OK`. `core.tests.test_electrique_schema` + `test_electrique_purete` : 92 OK ; les 3 erreurs restantes viennent d'un fichier de contrat que je n'avais pas extrait (`FileNotFoundError ... schema_electrique.json`).
2. Le texte ne déborde pas. En largeur : `schema.py::_taille_qui_tient` (l.808) arrondit au dixième inférieur ; la sonde donne toujours une largeur ≤ 126 px. En hauteur : 2 lignes au plus, `_PAS_TITRE` = 13 (l.743) inchangé, donc la même place qu'avant.
3. Il n'y a AUCUNE taille minimale (l.808-814). Tailles mesurées : les références de C5 restent à 12 px (« Huawei SUN2000- » / « 100KTL-M2-EU ») ; un titre de 60 caractères passe à 8.3 px ; 30 capitales à 5.8 px ; une désignation de catalogue de 90 caractères à 5.5 px. Voir F1.

**6d8e1877d : sans réserve.** Seul un commentaire de provenance est ajouté. La valeur est un libellé d'écran lu dans le registre, pas un nombre métier.

**7f226ab19 : sans réserve.** Script pur (`plis/cmp_val.py`), qui lance les deux `pastille_validite` (ci et résidentiel) avec des libellés factices, sur 2400 cas par famille (2 drapeaux de 10 valeurs, présents ou absents, × 3 langues × 2 dates) :
1. de `7f226ab19^` à `6c2a9e8ac` : **0 écart** dans les deux familles ;
2. de `origin/main` (afc96b714) à `6c2a9e8ac` : 384 écarts. Ce sont exactement les cas « convenu vrai, historique faux » (16×4×3×2 = 384), donc ils viennent de `78d772953` (ACAL2064, voulu) et non de ce commit.

**c962c5529 : sans réserve.** `git show --word-diff` : seuls 5 jetons d'ancre changent, et aucune case `[ ]` ne bouge. Toutes les nouvelles ancres existent à 6c2a9e8ac (`pret_a_envoyer.py:1074`, `models.py:37/226`, `moteur.py:501`, `generate_devis_premium.py:893`). `NIVEAU_POSE_REELLE_DECLARE_LE` devient un nom nu : `check_ancres_taches.py::verifier_ancre` ne sait résoudre que des fonctions ou des classes, pas une constante. Le sens de la tâche ne change pas.

## Pli ci-textes

**73bf510d1 : sans réserve.** `thermique.py:200-204` sert bien « (« Coefficient de température Pmax ») ». Le test ajoute l'absence de la clé : il est plus fort qu'avant.
**14ca14067 : sans réserve.** `geometrie.py:562` donne « Pan « %s » : le module choisi pour ce pan est introuvable ». Le libellé est lu sur la zone refusée, et l'absence des identifiants internes est maintenant vérifiée.
**db37c56c3 : sans réserve.** `zones_reglementaires.py:229-233` donne « Le gabarit « {nom} » … SOURCE … ». La clé reste vérifiée par `erreur.champ`.
**eac3a3b61 : sans réserve.** Les 3 noms sont présents dans `ventes/services.py` et lus par `calepinage/tasks.py` (git grep -c : 2/3/3 et 5/5/2).

**ecdfc3b60 : à reprendre.** Produit changé ; un texte vu par le client est faux ou inadapté.
1. `services/etapes/batterie.py:111-115` (`MOTIF_SANS_DECLARATION`) est émis par `_bloc_batterie_dispatch` (l.526-528) dès qu'AUCUNE batterie n'est déclarée. Or `simulation.py:1643` appelle `bloc_batterie` pour tout calepinage, y compris un site raccordé qui ne veut pas de batterie.
2. Il sort dans le rapport d'étude remis au client. `rapport/autoconsommation.py::html_de_section` (l.139, l.155) imprime `batterie['motif_absence']` tel quel, sans filtre. `b2c666918` (R58 obs.6) a posé qu'aucune consigne d'installateur ne va dans ce rapport. La consigne ajoutée, « ajoutez le produit batterie au devis lié, puis relancez la simulation », y est donc imprimée pour tout site sans batterie.
3. La consigne est fausse ou incomplète. Sans devis lié, elle demande un geste impossible. Et `chaines.py::batterie_du_calepinage` (l.621-623) lit d'abord la batterie SAISIE sur le calepinage (`donnees['batterie']['produit']`, provenance « explicite ») ; le devis lié n'est que le repli.
4. Vraie cause du rouge : `7534dab19` a remplacé « Champ manquant : « batterie.groupes » » par `a_renseigner`, qui ne donne rien pour `batterie.groupes`. La traduction T4-X5-013 (`champs_lisibles.py:97`, commit `30b20898a`, pour l'onglet Batterie de l'atelier) n'avait donc plus rien sur quoi s'appliquer. À reprendre : la consigne doit aller à l'atelier seul et ne pas entrer dans le texte du rapport ; elle doit aussi citer la saisie au calepinage et ne pas supposer un devis lié. Déjà présent avant ce commit : la phrase « …donc la proposition faite au client » s'imprime déjà dans le rapport.

## Pli ci-jugement

**56563fca3 : sans réserve.** `_points()` ne porte que `'mois': 1` (test_calx5_simulation.py:126). La fixture porte maintenant vraiment 7 mois (janvier non nul vérifié par assertIsNotNone), et l'attente est resserrée à « 7 mois (janvier à juillet) ».
**42e63b66c : sans réserve.** C3 (`lot20/critique-lot21-e.md:40-50`) demande de ne plus dire « désigné » d'un onduleur repris. La phrase servie le fait. `creation_calepinage.py:964-969` lit `repris = _onduleur_repris(cible)` à la même source que `_quoi_est_designe` (l.748-751), qui rend « un onduleur repris de l’original [et une batterie désignée] ». La phrase servie dit donc « Le calepinage porte un onduleur repris de l’original… ». Le test vérifie maintenant cette phrase servie (avec et sans batterie) au lieu du gabarit brut, qui n'a jamais pu contenir le mot ; « onduleur désigné » reste interdit dans le gabarit et dans la phrase.
**9632b2283 : à reprendre (commentaire seul, aucune date).**
1. Le test garde sa précision à la minute, sur la vraie frontière : 10:00 naïf donne ouvert, 09:59 donne fermé, et il affirme `utcoffset == 0`. `requirements.txt:7-19` épingle `tzdata==2026.6` (Maroc en UTC+0 depuis le 20/09/2026). Je n'ai pas pu revérifier le décalage localement (`ModuleNotFoundError: tzdata` sur ce poste).
2. Le commentaire jumeau est resté faux. `regles_calcul.py:283` dit « 05/12/2026 à 23:02 UTC (00:02 à Casablanca) ». En UTC+0 il était 23:02 à Casablanca le 05/12, et `RETRAIT_COUPURES_LE` (06/12 00:00 Casablanca, soit 00:00 UTC) tombe 58 min APRÈS la fusion, non avant. « Date déjà PASSÉE » reste vrai. Il faut corriger la parenthèse seule ; ni la date de coupure ni le prédicat ne doivent changer.

**77a851b2f : sans réserve.** Le catalogue est identique à `test_acal_cible_lead.py::CibleDuLeadTest` (l.32-43) et les imports `Decimal`/`Produit` sont présents. Le test reste à prouver en CI : il n'a jamais tourné, comme le dit son commit.
**b03430478 : sans réserve.** `plages_usuelles.py::evaluer` (l.120-123) saute toute étape sans bande, et `donnees['bandes'] = []` : les clés recopiées de l'exemple ne pèsent sur aucune assertion. L'exemple contient 3 étapes comptées (sonde json). La nouvelle ligne n'a pas la forme que `LITTERAL_DE_PERTE` repère (`'perte_pct']` n'est suivi ni de `:` ni de `=`). La garde n'est pas touchée.

## Facultatif
- F1 (dd4bb0bc4) : il n'y a pas de taille plancher pour le titre de bloc ; il est imprimé à 5.5 px pour une désignation de 90 caractères. Un plancher demanderait une règle de repli (une 3e ligne ne tient pas dans `_BLOC_H` = 68) : c'est une décision à prendre.
- F2 (342dd087a) : la section Production imprime « — » sans cause pour un P90 manquant sur un résultat complet, alors que la Synthèse dit pourquoi.
- Non couvert : aucun test Django n'a été exécuté ; le crash du shard s0 (budget de requêtes) n'appartient à aucun de ces plis.

A REPRENDRE: ecdfc3b60 9632b2283
