# Écart onduleur — « Prêt à envoyer ? » (bulle « Le devis portera ») contre l'en-tête « 1 onduleur 5 kW »

Vérification en lecture seule, 2026-12-05. Code lu : `C:/dev/taqinor-os/.claude/worktrees/lot20-integration` (lot 20).
Pile de revue interrogée en GET seulement (API 8041, compte anon_admin) : aucune écriture, aucune simulation, aucun devis.
Script de lecture : scratchpad de session `ecart/lit.mjs` (GET uniquement), sorties `ecart/out1.json`, `ecart/out.json`.

## Calepinage en cause

- Trace R27 (`docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-R27.md`, ligne ACAL859) : captures prises sur la copie « elec ».
  `C:/dev/taqinor-pile-revue/tmp/preuves/R27/objets.json` = `{"pans":496,"lead_pans":1770,"elec":497,"lead_elec":1771}` ;
  `q859.mjs` ouvre `objets.json.elec` → **calepinage 497** (titre à l'écran « Preuve-R27 copie 423 »).
- `GET calepinage/calepinages/497/export-projet.json` → `saisies.onduleur_repris = {"calepinage":423,"onduleur_produit":1055}`,
  `produits_designes.onduleur_produit = 1055` : l'onduleur de la copie est **repris de l'original 423** (ACAL1253), marqueur valide.

## 1. D'où vient chaque texte

| Texte à l'écran | Source front | Source API | Valeur relue (497) |
|---|---|---|---|
| « 15 panneaux · 10,65 kWc · 1 onduleur 5 kW » (en-tête) | `frontend/src/features/calepinage/atelier/coque/projet.js::sousTitrePose` → `texteOnduleurs(resultat.electrique.onduleurs)` | `GET calepinages/497/resultat/` → `electrique.onduleurs[0]` | `reference: "Onduleur réseau Huawei 5kW Monophasé", taille_kw: 5, nombre: 1, ratio_dc_ac: 2.13, conforme: false` (motif : 10,65 kWc > 7,50 kWc d'entrée max., « HORS SPÉCIFICATION ») |
| « Le devis portera : module … · onduleur Onduleur réseau Huawei 10kW Triphasé » | `frontend/src/features/calepinage/commun/ApercuMaterielDevis.jsx::ApercuMaterielDevis` (lit `options[].onduleur`) | `GET calepinages/497/apercu-devis/` → `views/pret_a_envoyer.py::apercu_devis` → `services/devis_apercu.py::_apercu_complet` | `{"options":[{"libelle":"Devis","module":"Panneau Canadien Solar 710W","onduleur":"Onduleur réseau Huawei 10kW Triphasé"}],"ecarts":[],"refus":null,"source":"composition"}` |

- L'en-tête lit la **conception électrique** : `GET entree-electrique/` → `entree.onduleur_produit = 1055`, `materiel.onduleur.provenance = "explicite"`
  (« Onduleur réseau Huawei 5kW Monophasé »). `GET configurations-onduleur/` : `retenue` = 1055, verdict « alerte » (ratio 2,13 pour 1,35 au plus).
- La bulle lit la **composition à blanc du devis** : `_apercu_complet` appelle `composer_a_blanc_depuis_layout(..., onduleur_designe=_onduleur_designe(calepinage))`.
  `services/devis.py::_onduleur_designe` renvoie `None` quand `variantes.py::onduleur_designe_a_la_main` est faux, c'est-à-dire quand
  `onduleur_repris_valide(resultat)` n'est pas `None` (cas de 497). La composition (`ventes/domain/creation_calepinage.py`) choisit donc
  son propre onduleur d'après la pose : 10 kW triphasé.
- `ecarts: []` : `devis_apercu.py::_ecarts` fait `entree.pop('onduleur_produit')` quand l'onduleur n'est pas « désigné à la main »
  (commentaire « Lot 8 — repris de l'original : aucune désignation à juger ») : aucune phrase ne signale l'écart.

## 2. Vrai désaccord ou état légitime ? Qu'est-ce qui irait sur le devis ?

- **Ce qui irait sur le devis** : l'onduleur 10 kW triphasé. `services/devis.py::generer_devis` appelle `build_devis_from_layout(...,
  onduleur_designe=_onduleur_designe(calepinage))` (l. ~848), avec le même argument `None` que l'aperçu : l'aperçu dit vrai sur le devis.
  (Lead 1771 : `conception.devis_lie = null`, `devis_envoye = null` ; `apercu-devis` `source: "composition"`, `reference: null` :
  aucun brouillon existant ni devis lié qui changerait l'issue.)
- **Ce n'est pas un faux affichage**. Ce n'est pas non plus un état propre à la copie de test : c'est le comportement **voulu** du
  commit `7c77c5479` « Lot 8 (tâche 2) : un onduleur repris de l'original n'est plus lu comme une désignation du vendeur ». Ce commit
  retire explicitement l'onduleur repris du devis ET de la phrase d'écart de l'aperçu (test
  `apps/calepinage/tests/test_acal_regle_de_copie.py::OnduleurReprisLuParSesLecteursTest`).
- **Mais c'est un vrai désaccord** au sens de la règle de la maison : pour UNE valeur (l'onduleur du projet 497), deux sources
  actives coexistent. La conception électrique (en-tête, Électrique avec provenance « explicite », schéma électrique « Prêt · PDF »,
  note de calcul, contrôle « Puissance des panneaux face à l'onduleur » à 2,13) utilise le 5 kW monophasé. Le devis porte le
  10 kW triphasé. Et rien ne le dit :
  - `_ecarts` supprime la seule phrase prévue pour ce cas (contrat de l'aperçu : « une phrase par produit désigné à l'étape
    Électrique que le devis ne portera pas »).
  - Aucun écran ne dit « repris » : grep `onduleur_repris|repris de l.original` dans `frontend/src` donne 0 résultat, et
    `entree-electrique` sert `provenance: "explicite"`.
  - Les jumeaux NOMMENT ce même écart après coup : `services/devis_retenu.py::bloc_devis_retenu` (« Onduleur : « … » repris de
    l'original, « … » au devis ») et `services/devis.py::_onduleur_juge` (mot « repris de l'original »). Seul l'aperçu d'avant
    génération se tait. C'est un jumeau non aligné.
  - Décisions : D-ACAL-65 (`docs/audits/decisions.yml`, réponse « reprendre » : « comme désignation explicite de l'entrée de la
    copie ») et D-ACAL-97 (un seul moteur, une valeur gardée partout). La tâche 2 du lot 8 s'écarte de la lettre de D-ACAL-65 sans
    décision citée dans son commit (non trouvé dans `docs/`).

## 3. Défaut : scénario, gravité, correction

**Scénario minimal** : l'original A (lead L1) lit l'onduleur X (sur son devis ou désigné). « Dupliquer » vers un autre lead L2
(`variantes.py::_resultat_de_la_copie` pose `onduleur_produit = X` et le marqueur `onduleur_repris`). La pose de la copie appelle un
autre calibre (ici 15 × 710 Wc = 10,65 kWc). Résultat :
- l'en-tête, l'étape Électrique et le schéma disent X ;
- « Le devis portera » dit Y (le choix de la composition) sans aucune phrase ;
- « Générer le devis » crée le devis avec Y.

**Gravité (S2)** : oui, le client peut recevoir un devis dont l'onduleur (Y) diffère de celui qu'annoncent l'écran de conception
et le schéma électrique (X), sans qu'aucun écran ne le signale au vendeur avant la génération. Le devis lui-même reste cohérent
avec la bulle « Le devis portera ». Le risque est le décalage devis / plan de câblage / note de calcul remis à l'équipe, ainsi que
les chiffres de production si la simulation tourne sur X. Ce dernier point n'est PAS vérifié : aucune simulation n'a été lancée.
Dans le cas 497, X est d'ailleurs hors spécification (`conforme: false`) : le devis (Y, ratio ≈ 1,06) est techniquement le plus
juste des deux. Le danger est le silence, pas le chiffre du devis.

**Correction la plus petite (non écrite)** : `backend/django_core/apps/calepinage/services/devis_apercu.py::_ecarts`. Ne plus faire
`entree.pop('onduleur_produit')` pour un onduleur repris. Le juger avec une raison et un mot propres, alignés sur les jumeaux
`devis_retenu.py::bloc_devis_retenu` et `devis.py::_onduleur_juge` : sujet « L'onduleur repris de l'original », raison « il n'est
pas une désignation : le devis compose le sien d'après la pose ; désignez-le à l'étape Électrique pour l'imposer »). Il faut ajuster
le test `OnduleurReprisLuParSesLecteursTest`, qui fige le silence actuel (« ni jugé comme tel par l'aperçu »). L'autre voie, faire
chiffrer le repris (lettre de D-ACAL-65), relève d'une décision du fondateur et renverserait la tâche 2 du lot 8.

## Non couvert
- La production servie au client (/proposal, rapport d'étude) avec X ou Y : non lu, aucune simulation lancée.
- L'avertissement éventuel au moment de la génération réelle : grep « repris » dans `ventes/domain/creation_calepinage.py` donne
  0 résultat, mais la génération n'a pas été jouée.
- L'origine du 5 kW sur l'original 423 : non relue.

Verdict : DÉFAUT RÉEL : le devis porterait le 10 kW triphasé (l'aperçu dit vrai) alors que la conception de la même copie annonce et
dessine le 5 kW repris. Deux sources pour une même valeur, et `devis_apercu.py::_ecarts` tait cet écart alors que ses jumeaux le nomment.
