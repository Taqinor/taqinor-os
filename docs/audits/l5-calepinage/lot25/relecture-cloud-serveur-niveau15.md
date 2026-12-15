# Relecture adverse (suite) — cloud/serveur-niveau15
Tête relue : 7f8c226e30 (`git rev-parse origin/cloud/serveur-niveau15` = 7f8c226e30826e9b2a1cf5cc68a449a67d04b61f, celle attendue) · suite de 3e83a6a3c1 · base actuelle origin/dev-lot25 d532025901 · 15/12/2026
Suite relue : 29052f49a4 (fusion de lot25/pli-2 b33f16884f, N2), 7cc821c10e (N1), 7f8c226e30 (B2, D-ACAL-274). Le diff `3e83a6a3c1..tête` (437 fichiers) vient presque tout de pli-2. Le propre de la branche (`git diff b33f16884f tête`) touche 6 fichiers : commun, commande, tests, modifiabilite (b1bfba0fba, déjà relu), decisions.yml, PLAN_AUDIT_DEVIS.md. Aucun golden, `contract_samples` ni liste d'exceptions (grep vide) : D-ACAL-242 est respectée.
Tâches : ACAL2065 étapes 1 et 2 ; D-ACAL-181, 185, 243, 263, 274.
## Exécuté
- Arbre jetable sur 7f8c226e30, retiré à la fin. `git merge --no-commit origin/dev-lot25` puis `--abort` : CONFLICT dans `acal_dryrun_commun.py` (1 bloc, `Bilan.imprimer` l.405) et dans `test_acal_dryrun_niveau_15_seul.py` (2 blocs, dont la classe `AcalDryrunEcartsNiveau15Tests` ajoutée par 31447c72f6 et 7a54110870 sur dev-lot25 après b33f16884f).
- `py_compile` sur les 4 .py : OK. `flake8 --max-line-length=120` (flake8 7.5.0) : 0 signalement (les 13 E501 sont repliées).
- `scripts/check_decisions.py` : « OK … 0 signalement ». D-ACAL-274 est unique sur toutes les refs origin/* : aucune collision. Sa `reponse` fait bien partie des options.
- `n15s/n1.py` (sans base, vraies `valeurs_publiques`, `texte_lu`, `ecart_texte`, `Bilan(rendu_lu=True)`) :
  - page publique, `regles_pose_reelle` seul ⇒ change par `rendu_synthese.annual_after` ;
  - validité < 11 ⇒ change par `rendu_validite_date_seule` ;
  - drapeaux seuls ⇒ « même rendu » 1, changent 0 ;
  - drapeau + texte ⇒ change par « texte du document » ;
  - texte modifié = 2 fragments ; style seul = 0 ; image modifiée = 2 ; fragment instable écarté.
- Mutant (arbre jetable, remis propre) : `drapeaux = set()` dans `Bilan.comparer`. Les drapeaux seuls passent alors en « changent 1, même rendu 0 » et `regles_pose_reelle` redevient une figure. Le test `test_drapeau_seul_meme_rendu_jamais_change` (« changent : 1 ») rougirait, mais je ne l'ai pas exécuté : il a besoin d'une base.
- `gh run list --branch cloud/serveur-niveau15` : `[]`. Aucune CI ; les TestCase n'ont été vus verts par personne.
## Verdicts sur la fiche précédente
- B2 ok. D-ACAL-274 écrit l'arbitrage : trace dans l'historique du devis, sans migration ni table. ACAL2065 étape 2, persistance, emplacement et code net disent la même chose. Reste en FACULTATIF : la décision est « à confirmer par le fondateur », et la ligne `Files:` nomme toujours `migrations/0NNN_…` (SCHEMA).
- N1 partiel. Côté code, c'est fait. `rendre_sortie` compare le texte du HTML que la production remet à WeasyPrint. C'est le même dispatch que `builder.py::generate_premium_devis_pdf` : `registre_renderers`, `Unsupported` ⇒ entrée suivante, refus C&I, sinon legacy `render_html_for`, avec les mêmes `poser_regles_origine` que chaque `render_pdf_bytes`. Il compare aussi les valeurs de la page publique, sans la partie confidentielle. Un drapeau seul est maintenant compté « même rendu » et non plus « change ». Ce qui manque est écrit nulle part : quelle liste donne les « 104 » ? D-ACAL-263 les tire d'une mesure plus ancienne, que le code actuel ne reproduit plus. Il imprime trois listes : toute la LISTE relue, « qui changent », « même rendu ». Le texte d'ACAL2065 (« fini quand chaque devis non signé resté sous 15 porte 15 ») veut tous les envoyés et expirés, pas 104. La décision du fondateur sur cet ensemble n'est toujours pas écrite.
- N2 partiel. Le conflit avec pli-2 est résolu (29052f49a4) et les E501 sont repliées. Mais dev-lot25 a avancé jusqu'à d532025901 (156 commits) : nouveau conflit sur 2 fichiers, 3 blocs. Il faut garder la classe de test ACAL1000 de dev-lot25.
## Statuts sur le vrai chemin `--appliquer --ids` (inchangé depuis 3e83a6a3c1 hors repli de lignes, relu)
- `lire_statuts` refuse `accepte`, `refuse`, `brouillon` et tout statut inconnu.
- `controler_liste_relue` refuse TOUT le lot dès qu'un identifiant pose problème : id d'une autre société (le périmètre est filtré par `company_id`), signé (`Exists(DevisSignature)`), niveau ≥ 15, statut hors envoyé/expiré.
- Sous verrou, `monter_un_devis` revérifie `statut__in` et `signature__isnull=False`. Un autre statut ne peut pas exister : `Devis.Statut` n'a que 5 valeurs, et `DevisSignature` (un-pour-un, `related_name='signature'`) est la seule forme de signature.
- Un id passé à la main hors périmètre est donc refusé et rien n'est écrit (`test_liste_relue_refusee_si_un_devis_a_change_depuis`, `test_autre_societe_jamais_touchee`, lus).
- Retour arrière : relu en base par `traces_en_base` et `ramener_un_devis`, à blanc par défaut. Idempotence : un devis déjà monté est sauté, un devis déjà revenu n'est pas retouché. Tout ceci est inchangé et a été relu.
## Bloquant
- N1 (conformité D-ACAL-263 / ACAL2065, hors code) : l'ensemble à écrire (« 104 », et d'après quelle liste, ou tous les envoyés et expirés) n'est écrit nulle part. Le code accepte n'importe quelle liste éligible, c'est donc la seule garde.
- N2 (intégration, mineur) : conflit avec origin/dev-lot25 d532025901 dans `acal_dryrun_commun.py::Bilan.imprimer` et `test_acal_dryrun_niveau_15_seul.py`.
## Facultatif
- F7 fermé : la voie « drapeau mesuré » est supprimée.
- F8 réduit : `_economies_cumul_25_ans_publique` lit `regles_au_moins(devis, 3)` et n'est pas recalculée par `valeurs_publiques`. Pour un devis sous le niveau 3, le texte du document change quand même : il est donc compté « change », seule la sortie « page publique » est sous-nommée.
- F13 `texte_lu` ne compare ni les attributs ni les SVG en ligne (hauteur d'une barre, `d=`), et compte les fragments sans leur ordre. Deux valeurs qui échangent leur place, ou un graphique SVG sans libellé changé, seraient « même rendu ».
- F14 Le rendu à blanc n'embarque ni l'affiche de toiture ni la planche (`_embed_roof_render`, `_embed_calepinage_planche`, que la production pose). Le commercial et l'industriel sont rendus au palier de densité 0 seulement.
- F9, F10 (signé entre le contrôle et le verrou, sans test), F11, F12 : inchangés.
## Non vérifié
Les TestCase et leurs mutants (pas de Postgres ; aucune CI sur la branche), le vrai HTML d'un devis réel rendu à blanc, les comptes réels de production, et la page publique réelle après montée.
A REPRENDRE:
- N1 écrire (decisions.yml) l'ensemble confirmé par le fondateur : les 104 et la liste d'où ils viennent, ou tous les envoyés et expirés. Puis relancer la sortie à blanc le jour même et passer CETTE liste à `--ids`.
- N2 fusionner ou rebaser sur la base du lot 26 (aujourd'hui dev-lot25 d532025901 : 2 fichiers en conflit, garder `AcalDryrunEcartsNiveau15Tests`), puis faire passer la CI de la branche (TestCase de la commande).
Geste `--appliquer --ids` sûr à lancer : NON — aucun défaut de code trouvé : statuts, signature, société, retour arrière et idempotence tiennent sur le vrai chemin. Mais (1) la liste des 104 n'est rattachée à aucune décision écrite ni à une sortie à blanc reproductible, (2) la branche ne fusionne pas dans le lot réuni, (3) ses tests à base n'ont jamais tourné (aucune CI). Ce sera OUI une fois ces trois points levés.
