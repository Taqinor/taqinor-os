# Critique lot 21-e — branche `lot21/onduleur-copie` (tête c37eddb5e)

Critique indépendant, lecture seule. Diff jugé : `git diff origin/lot21/assemblage...origin/lot21/onduleur-copie`
(fc0206b8f décisions, c37eddb5e produit ; 5 fichiers, +254 / -30). Worktree jetable
`scratchpad/critique-onduleur` (retiré à la fin). Fichiers de la branche extraits par `git show` et lus.

**Ce qui n'a PAS tourné** : aucun test (Django absent : `python -c "import django"` → `ModuleNotFoundError`),
aucune fonction exécutée (toutes importent `apps.*`), aucun écran. Tout ce qui suit est jugé par lecture.

## À CORRIGER (spec D-ACAL-205)

### C1 — Resynchronisation : quand le repris cesse de convenir, la phrase est fausse et ne dit pas pourquoi
- Chemin : `calepinage/services/devis.py::_designations_de` appelle maintenant `_onduleur_designe(porteur)`,
  qui rend le repris quand il convient. Un devis généré depuis la copie le porte donc, et son marqueur
  `_designations.onduleur` = le repris (`ventes/domain/creation_calepinage.py::_appliquer_les_designations`).
- Si la pose de la copie change ensuite (un bloquant apparaît) ou si l'onduleur est archivé,
  `raison_onduleur_repris_inadapte` ≠ None ⇒ `_onduleur_designe` → `None` ⇒ côté `ventes`, branche
  `elif precedent:` de la resynchro (creation_calepinage.py l.892-894) ⇒ `_reprendre_le_catalogue(..., decision=None)`
  ⇒ `MSG_RESYNC_RETIREE` / `MSG_RESYNC_RETIREE_REGLE` : « L'onduleur « X » n'est plus désigné à l'étape
  Électrique… » (l.608-611). C'est FAUX : l'étape Électrique porte toujours X. Et la raison
  (`RAISON_REPRIS_NON_CONFORME` / `HORS_CATALOGUE`) n'est dite nulle part. Le fondateur : « sinon il choisit
  le sien et l'écran dit pourquoi ».
- Avant cette branche ce cas n'existait pas (un repris n'était jamais appliqué, donc jamais `precedent`).
- Aucun test ne couvre la resynchro d'une copie.
- Correction : `devis.py::_designations_de` (ou la décision transmise) doit porter la raison du repris
  inadapté, et `creation_calepinage.py::_reprendre_le_catalogue` doit la dire au lieu de « n'est plus désigné ».

### C2 — Copie d'une copie : le repris est imposé SANS le jugement « s'il convient »
- `calepinage/services/variantes.py::_resultat_de_la_copie` l.431-433 : quand l'entrée de la source porte
  déjà `onduleur_produit` (c'est le cas de la copie A, qui a reçu X), la fonction rend
  `_resultat_du_modele(...)` qui ne recopie que `CHAMPS_ENTREE_DU_MODELE` (l.366, `onduleur_produit` compris),
  donc SANS `CLE_ONDULEUR_REPRIS`. La copie B porte X sans marqueur ⇒ `onduleur_designe_a_la_main(B)` = vrai ⇒
  `_onduleur_designe` l'impose sans passer par `raison_onduleur_repris_inadapte`, et le moteur du lead l'impose
  aussi (`porte_calepinage._designations`).
- Résultat : sur une copie de copie, X va au devis même s'il ne convient pas à la nouvelle pose, et l'écran le
  nomme « désigné ». La perte du marqueur existait déjà, mais D-ACAL-205 dépend maintenant de lui.
- Correction : `variantes.py::_resultat_de_la_copie` recopie le marqueur quand `onduleur_repris_valide(source.resultat)`
  est vrai (et qu'il pointe le même onduleur).

### C3 — Le repris est appelé « désigné » dans les phrases de la décision de `ventes`
- Le repris qui convient passe par `decision_onduleur_designe` / `repli_onduleur_designe`. Leurs phrases sont
  `MESSAGE_BASCULE_AVEC_BATTERIE` (« l'onduleur désigné « %s » est un hybride ») et `MESSAGE_ONDULEUR_NON_CHIFFRE`
  (« L'onduleur désigné à l'étape Électrique… »), dans `creation_calepinage.py` l.175-179. Elles sont remontées
  dans les avertissements de la génération (`_appliquer_les_designations` → `annonces`), puis :
  - telles quelles dans l'aperçu (`devis_apercu.py::_ecarts_repris`, branche `impose` + `message`) ;
  - dans la resynchro (`MSG_RESYNC_*` « désigné »).
- La revue du 26/11 a justement séparé « désigné » de « repris de l'original » dans les jumeaux
  (`devis_retenu.bloc_devis_retenu` l.238-239, `devis._onduleur_juge` l.1219-1220). Ces nouveaux chemins ne
  le font pas.
- Correction : passer le mot à la décision, ou le remplacer côté `devis_apercu.py::_ecarts_repris` et dans les
  avertissements de `devis.py::generer_devis`.

## Questions au fondateur (ne bloquent pas la fusion)
- **Q-a.** Un onduleur DÉSIGNÉ À LA MAIN sur l'original est recopié dans l'entrée de la copie, sans marqueur
  (`_resultat_du_modele`). Il est donc imposé au devis de la copie sans contrôle de conformité. Les mots du
  fondateur (« le devis reprend l'onduleur de l'original quand il est conforme à la nouvelle pose ») couvrent
  littéralement ce cas. Le texte de Q1 (lot20/questions-ouvertes.md l.10), lui, ne décrivait que l'onduleur
  issu de la conception. La portée est à confirmer.
- **Q-b.** Un repris hybride sur un lead « sans batterie » fait passer le devis « avec batterie » (D-ACAL-159,
  décidée pour un hybride désigné par le vendeur). Une batterie, et donc un prix, apparaît sans geste du
  vendeur. La bascule elle-même est cohérente, mais la conséquence est à confirmer.

## Verdicts par point demandé
1. **« Convient » réutilise-t-il le jugement existant ?** — ok, avec réserves.
   - `raison_onduleur_repris_inadapte` fait deux contrôles :
     - `_produit_actif(company, id, 'onduleur')`, borné à la société et aux non archivés
       (stock/selectors.py `produits_par_type_fiche_qs` l.3666-3675) ;
     - les `bloquants` de `chaines.evaluer_onduleurs(conception_du_calepinage(c)[0])`, appelé sans `reglages`,
       exactement comme `chaines.bloc_electrique` l.1518 (`conforme`/`motif`). Le ratio reste une alerte.
   - Aucun second critère.
   - Archivé ou d'une autre société ⇒ HORS_CATALOGUE : pas de fuite.
   - « Non évalué ⇒ ne convient pas » est cohérent avec « conforme » (la conformité n'est pas établie). La
     différence avec une désignation à la main est voulue : le vendeur a choisi, le contrôle de pose ne la
     concerne pas.
   - Original modifié après la copie : sans effet (seuls l'entrée et la pose de la copie sont lus).
   - Le nombre et la longueur copiés de l'original entrent dans l'évaluation (`nombre_onduleurs` accepté).
   - Agricole : refus `MESSAGE_LEAD_AGRICOLE` inchangé.
   - C&I : rien de spécifique.
   - Copie de copie : voir C2.
   - Batterie : voir C3 et Q-b.
2. **Cohérence des lecteurs.**
   - Générer et aperçu : même appel `_onduleur_designe(calepinage)` (devis.py l.898 et devis_apercu.py l.318),
     même composition (`composer_a_blanc_depuis_layout`). « Le devis portera » = le bouton : ok.
   - `_ecarts`, `_ecarts_repris`, `_raison_repris` : ok. `repli_onduleur_designe` porte bien `raison` (l.261).
   - `bloc_devis_retenu` : inchangé, mot correct.
   - `_designations_de` : voir C1.
   - `porte_calepinage._designations` : chemin RÉEL (`conception/service.py` l.112-114,
     `remplir_conceptions.py` l.269), mais il ne nourrit que `ConceptionLead`. `git grep ConceptionLead` dans
     `pipeline.py`, `creation_calepinage.py`, `etape_composer.py` et `composition.py` : 0 résultat. Il ne crée donc
     AUCUN écart entre l'aperçu et le devis : verdict **non**. Seul effet : la conception du lead garde l'onduleur
     du moteur quand le devis porte le repris (voir OPTIONNEL).
3. **Prix, sociétés, frontière.**
   - Aucun prix servi : les phrases ne portent que des noms et des raisons.
   - La société vient toujours de `calepinage.company` (`_produit_actif`, `get_produit_scoped`).
   - Imports ajoutés : seulement des modules `calepinage` (`.equipements`, `.variantes`, `.chaines`,
     `.electrique`, `.devis`) et `apps.stock.selectors` (déjà utilisé) : ok.
4. **Tests.**
   - Les trois tests réécrits ne sont pas affaiblis : la règle a changé et les assertions s'allongent de la raison.
   - Les deux nouveaux portent la règle : produit actif + bloquants + non évalué, et la décision de la
     composition. Mais tout est mocké (aucun `evaluer_onduleurs` réel), et ni la resynchro ni la copie de copie
     ne sont couvertes.
   - `contract_samples/calepinage_apercu_devis.json` : hors diff, forme `ecarts: [{champ, message}]` inchangée.
     Seul le texte des phrases sur le repris change : ok.
5. **Décisions.**
   - D-ACAL-205 et D-ACAL-207 : fidèles.
   - D-ACAL-206 : ajoute « devis par devis, quels chiffres bougeraient ». C'est la lecture des écarts de
     l'option 1, pas les mots du fondateur. Mineur.
   - D-ACAL-208 : « trois tuiles, quatre quand il l'est » est une déduction de l'option 2 de Q4. Mineur.
   - D-ACAL-206 et 208 omettent des options posées : Q2 options 3 et 4, Q4 option 3 (« masquée seulement si
     définitivement impossible »). Or ce sont ces options écartées qui fixent la portée de la réponse.
     OPTIONNEL : les ajouter.
   - Rien d'étendu au code.

Comptes : ok 6 (points 1 hors C2, 2 hors C1, 3, 4, contrat, D-205/207) · partiel 3 (C1, C2, C3) ·
non-fait 0 · faux 0 · régression 0 démontrée.

## OPTIONNEL
- `devis.py::raison_onduleur_repris_inadapte` n'attrape que `ValueError`. Son jumeau `_nombre_du_schema`
  (même appel `conception_du_calepinage` + `evaluer_onduleurs`) attrape `Exception` (« conception illisible »).
  Toute autre exception ferait un 500 sur Générer, l'aperçu et la resynchro d'une copie. Aucun site de `raise`
  n'a été trouvé dans `conception_du_calepinage` ni `concevoir_par_pan` : non démontré.
- Coût : la conception électrique complète est recalculée 2 à 3 fois par aperçu (`_onduleur_designe`,
  `_raison_repris`, `_nombre_du_schema`).
- La docstring de `variantes.py::onduleur_designe_a_la_main` (l.406-410) dit encore que le repris n'est « ni
  chiffré comme une désignation par le devis » : c'est périmé.
- Un repris actif dont la fiche n'est plus de type `onduleur` serait annoncé « plus au catalogue de la société ».
  Cas marginal : les candidats de l'étape Électrique viennent du même `produits_par_type_fiche_qs`.
- La conception du lead (`ConceptionLead`) et le devis peuvent porter deux onduleurs différents pour une copie
  (repris au devis, choix du moteur au lead). C'est la décision de la lane : à dire si un écran les compare.

**Verdict : APRÈS CORRECTIONS** — C1 `ventes/domain/creation_calepinage.py::_reprendre_le_catalogue` +
`calepinage/services/devis.py::_designations_de` ; C2 `calepinage/services/variantes.py::_resultat_de_la_copie` ;
C3 `calepinage/services/devis_apercu.py::_ecarts_repris` et les phrases de décision de
`ventes/domain/creation_calepinage.py` (`MESSAGE_BASCULE_AVEC_BATTERIE`, `MESSAGE_ONDULEUR_NON_CHIFFRE`) pour un repris.
