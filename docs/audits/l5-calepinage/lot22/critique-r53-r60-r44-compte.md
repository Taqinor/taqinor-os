# Critique des plis defauts-r53 / defauts-r60 / defauts-r44 / reprise-compte / defauts-r56 (lot 22, 06/12/2026)

Vérificateur en lecture seule : aucun fichier du produit touché, aucune commande git qui écrit. Base lue : `dev-lot22` (HEAD `0d0f3d473`).
Critères : justesse et respect des règles seulement. Le style et le durcissement hypothétique sont dans OPTIONNEL.

Outils lancés :
- Front, les 10 fichiers de test touchés, lancés deux fois : `cd frontend && npx vitest run EtapeResultats PanneauProduction VerdictElectrique BandeauProvenanceProduction AffectationChaines PretAEnvoyer PanneauDocuments DecisionsElectriques ModeTerrain Ombriere` (chemins complets). Passe 1 : `Test Files 10 passed (10) / Tests 598 passed (598) / exit=0`. Passe 2 : la même chose.
- `npx vitest run src/features/calepinage/atelier/Rail.test.jsx` : `Test Files 1 passed (1) / Tests 101 passed (101)`.
- `npx eslint` sur les 15 sources et les 10 tests touchés : `eslint_exit=0`.
- Python : `flake8 --max-line-length 120` et `py_compile` sur les fichiers Python touchés, propres.
- Pas lancés : les tests serveur (Django absent ici) et les tests `apps/web`. Ils sont rejoués en pur seulement là où c'est dit.

## Bloquant (rouge en CI)

**7ebc45ff7 (`ventes/domain/geometrie.py::pans_du_document`, refus « module du pan introuvable ») : À REPRENDRE.**
- Le test `backend/django_core/apps/ventes/tests/test_acal_ligne_par_modele.py::…::test_resynchro_refuse_surface_sans_puissance_et_module_non_resolu` sera rouge.
  - Sa l.270 attend toujours `'le module « mX » ne figure pas dans « modules »'` (commande : `sed -n 262,272p …/test_acal_ligne_par_modele.py`).
  - La phrase servie est devenue « le module choisi pour ce pan est introuvable — … ».
  - Le message de commit le reconnaît. La l.265 du même test était déjà rouge depuis c63c5562e.
- Jumeau non mis à jour : `calepinage/services/io_layout.py` l.174 garde `« {modele} » ne figure pas dans « modules »` (commande : `grep -n "ne figure pas dans" io_layout.py geometrie.py`). Le même défaut est donc dit de deux façons selon la route.
- Texte (avant → après) :
  - Avant : « Pan « X » : le module « <id> » ne figure pas dans « modules » (modèles déclarés : …). »
  - Après : « Pan « X » : le module choisi pour ce pan est introuvable — sans lui, ses N modules ne peuvent pas être chiffrés. Sélectionnez ce pan, choisissez son module dans « Module du pan », puis relancez « Générer le devis ». »
  - Le libellé « Module du pan » existe bien (`apps/web/src/scripts/roofPro11/zones.ts` l.1140).
- Réserve sur le texte : le test passe par `_refus_aux_deux_routes`, ce qui montre que le refus sort aussi sur les routes sync-layout / sync-devis. Là, le lecteur n'a pas pressé « Générer le devis ». La consigne nomme donc un bouton qui n'est pas le sien.
- À faire :
  - mettre à jour l'attente de la l.270 ;
  - aligner `io_layout.py` l.174 ;
  - ne nommer « Générer le devis » que sur la route du générateur.

## Priorité 1 — aa970640f (ratio DC/AC sur les seuls panneaux raccordés) : À REPRENDRE

Le principe est juste : le ratio d'un onduleur se calcule sur le DC qui lui est réellement raccordé. Le code laisse pourtant deux nombres pour une même grandeur, se trompe quand tout est décâblé, et le chemin des dérogations reste sur l'ancien calcul.

Où le changement agit (`calepinage/services/electrique.py::resultat_calepinage`) :
- `cablee = conception_cablee(conception, imposee)` alimente `_verdicts_electriques(…, conception_ratio=cablee)` et `_bloc_ratio_dc_ac(cablee, …)`.
- `bloc_electrique(conception, verdicts=verdicts, imposee=imposee)` est inchangé. Il publie `electrique.onduleurs[0].ratio_dc_ac` et `puissance_dc_kwc` à partir de `evaluer_onduleurs(conception)`, soit tous les panneaux posés (`chaines.py` ~l.1510-1535).

Preuve exécutée : rejeu pur du cœur, même fixture que le test (module 710 Wc, onduleur 10 kW, PAN-A 12 + PAN-B 7). Commande : `python scratchpad/boot2.py <django_core> scratchpad/ratio_cablee.py`. Sortie :
```
poses 19 raccordes auto 19 chaines [('CH1', 'PAN-A', 12), ('CH2', 'PAN-B', 7)]
AUTO dc 13.49 nombre 1 ratio 1.349
4 decables : raccordes table=15 | ratio cablee dc=10.65 ratio=1.065 | bloc electrique.onduleurs ratio=1.349 dc=13.49
tous decables : raccordes table=0 | ratio cablee dc=13.49 ratio=1.349 | bloc electrique.onduleurs ratio=1.349 dc=13.49
tous decables sauf 1 : raccordes table=1 | ratio cablee dc=0.71 ratio=0.071 | bloc electrique.onduleurs ratio=1.349 dc=13.49
```

1. **Deux nombres pour une valeur, dans la même réponse et dans le même PDF.**
   - Avec 4 modules décâblés, le verdict et `resultat.ratio_dc_ac` disent 1,065, mais `electrique.onduleurs[0].ratio_dc_ac` dit 1,349.
   - Les lecteurs de `onduleurs[].ratio_dc_ac` lisent tous l'ancienne valeur :
     - `rapport/electrique.py::html_de_section` / `_table_onduleurs` (l.109, l.165). Le rapport d'étude client imprime le tableau des onduleurs (1,349) juste à côté du tableau des verdicts (1,065).
     - `rapport/systeme.py` l.173 et l.271.
     - `note_calcul.py` l.391 et l.616-617.
   - `pret_a_envoyer.py` l.636 et l.691 lisent `resultat['ratio_dc_ac']['valeur']`, donc la nouvelle valeur.
   - `export_tableur`, `sld`, `cables` et `devis.py` l.333/369 restent sur `evaluer_onduleurs(conception)`.
   - Le devis ventes a son propre `design['ratio_dc_ac']` (`ventes/conception/porte_calepinage.py::verdicts_electriques` l.108) et n'est pas touché.
   - C'est un chiffre faux visible du client, donc une erreur de justesse.
2. **Tout décâblé : retour silencieux au total posé.**
   - Avec 0 module raccordé, le ratio vaut 1,349 (tous les posés), alors qu'avec 1 module raccordé il vaut 0,071.
   - Cause : `_chaines_du_cablage` rend `()`, donc `conception.chaines` est vide, donc `evaluer_onduleurs` retombe sur `entree.puissance_kwc`.
   - Le verdict dit alors « conforme » pour un onduleur qui ne reçoit rien.
3. **Le chemin des dérogations juge encore sur la conception automatique.**
   - `electrique.py` l.997 (`verdicts_publies=lambda: _verdicts_electriques(…)`, dans les traces de dérogation) ne passe pas `conception_ratio`. `_verdict_par_code` n'accepte une dérogation que si `conforme is False` sur ce calcul-là.
   - Conséquence : un ratio hors borne seulement après décâblage ne peut pas être dérogé. À l'inverse, une dérogation peut être acceptée sur un ratio que l'écran dit conforme.
4. **Test `test_elec_affectation_chaines.py::AffectationTest::test_le_ratio_dc_ac_ne_compte_que_les_panneaux_raccordes`.**
   - Il n'a pas été lancé (Django absent). Ses entrées sont valides, et le rejeu pur montre que ses nombres tiendraient (19 → 15 modules, 10,65 / 10).
   - Il est trop faible :
     - la dernière assertion `assertNotEqual(verdict['detail'], sur_les_posees['detail'])` ne fige aucune valeur ;
     - il ne vérifie pas que `electrique.onduleurs` concorde ;
     - il ne couvre pas le cas tout décâblé.
- Tests existants : aucun ne passe au rouge à ma connaissance. `test_acal_verdict_unique` compare quatre lectures entre elles sans lire `onduleurs[]`, et les contract_samples ne vérifient que la forme. Non lancés.
- **Correction exacte :**
  - (a) Dans `resultat_calepinage`, faire évaluer le bloc onduleurs sur `cablee`, ou recaler `bloc['onduleurs'][0]['ratio_dc_ac']` et `['puissance_dc_kwc']` sur `ratio['valeur']` et le DC câblé.
  - (b) l.997 : passer `conception_ratio=conception_cablee(conception, imposee)`, avec la même `imposee`.
  - (c) Quand `cablee is not conception and not cablee.chaines`, publier une valeur `None` avec le motif « aucun panneau raccordé », jamais le total posé.
  - (d) Dans le test : vérifier que `verdict['detail']` contient la valeur formatée 1,065 et que `electrique.onduleurs[0].ratio_dc_ac == ratio['valeur']`, et ajouter le cas tout décâblé.

## A — defauts-r53

**939e200d4 (`CoqueAtelier.jsx`, une arrivée n'ouvre plus « Avancé ») : BON AVEC RÉSERVE.**
- Diff : `const arrivee = ongletVu === null`. La feuille ne s'ouvre plus au premier rendu.
- Le test T4-X3-007 de `Rail.test.jsx` (l.580) ne teste que `ongletDansLaFeuille` et reste vert : 101 passed.
- Réserve (conflit de spécifications) : un lien envoyé de la forme `/calepinage/7/pertes` (ou `fiches`, `pente`, `production`) passe par `RedirectionOnglet.jsx` vers `?onglet=pertes`. C'est une arrivée, donc la feuille ne s'ouvre pas, et le panneau demandé n'est monté nulle part : le lien n'aboutit plus à ce qu'il nomme. T4-X3-007 visait justement le « lien profond ». C'est à arbitrer, par exemple en ouvrant la feuille à l'arrivée sans qu'elle couvre le bouton de pied.

**baa46be67 (`plages_usuelles.py::_motif_absence`) : BON.**
- Commande : `python scratchpad/run_pure.py <django_core> apps.calepinage.tests.test_calx141_contrat_cascade PlagesTest`. Résultat : 5 tests OK, dont le nouveau.
- Texte : « pages lues, sans bande applicable : <urls> » gagne « non lue (refus du site) : <url> ». Clair, sans code.

**726e3bf7a (`LigneSurLaDuree.jsx` lit `useExpertParUrl()`) : BON.** Le test est dans `PanneauProduction.test.jsx`, vert.

## B — defauts-r60

**1aecb0790 (`apps/web/.../libellesAffectation.ts::apparierAuPlusProche`) : BON AVEC RÉSERVE.** Tests `apps/web` non lancés.
- La fonction apparie d'abord au cm près. Ensuite, chaque module sans clé prend le panneau stocké libre le plus proche, dans une portée de `plusPetitPas(stockes)/2`, un pour un, en commençant par le plus proche.
- Question 4 : peut-elle colorer un module avec la chaîne d'un autre ?
  - Au même pas, avec un décalage inférieur à p/2 : non. Par l'inégalité triangulaire, un point rendu a au plus un point stocké dans un rayon de p/2.
  - Les pans sont séparés par `panId`, donc deux pans superposés ne se mélangent pas.
  - **Oui quand le pas rendu diffère du pas stocké.** Cas 1D :
    - stockés 0 / 1,2 / 2,4 (p = 1,2, portée 0,6) ;
    - rendus −0,55 / 0,55 / 1,65 / 2,75 ;
    - résultat : −0,55 prend S0, 0,55 reste gris, 1,65 prend S1, 2,75 prend S2.
  - Les couleurs glissent d'environ un demi-module : la chaîne d'un panneau physique est peinte sur son voisin.
  - Correction : refuser l'appariement quand les pas rendu et stocké diffèrent de plus d'une tolérance, ou apparier par rang dans la rangée.

**aa970640f : À REPRENDRE.** Voir Priorité 1.

**3a97caad9 (`infoBulleOmbrage.ts`, classes de contraste) : BON.** Tailwind v4 détecte les sources automatiquement (`apps/web/src/styles/global.css`), et `.dark` sur `html` est bien lu (`roofConfig.ts` l.259). Le rendu réel n'a pas été vu.

**7204f8290 (`ResultatIncomplet.jsx::panneauxHorsChaine`, « Ce qui est déjà sûr ») : À REPRENDRE.**
- Le calcul est `poses - lignes.filter(chaine != null).length`. Il ne rend `null` que si la table est vide ou si `hors <= 0` (`grep -n panneauxHorsChaine -A8 ResultatIncomplet.jsx`).
- Son jumeau serveur, `chaines.py::bloc_electrique` l.1557-1559, porte la garde `if 0 < non_raccordes < len(table)` avec ce commentaire : « tous non raccordés (micro-onduleurs…) : aucun dit ».
- En régime micro seul (`chaines.py` l.1042, `resultat=None, micro_seul=True`), aucune chaîne n'existe et toutes les lignes ont `chaine` à `null`. L'écran affiche alors « 18 panneaux posés ne sont raccordés à aucune chaîne. Les raccorder dans l'étape Électrique », ce qui est faux pour des micro-onduleurs et donne une consigne impossible à suivre.
- Ce cas est établi par lecture du code, pas rejoué.
- Le test ajouté (`avecPoses(16, 0)`) envoie une table vide et ne couvre pas le cas « toutes `null` ».
- Correction : reprendre la même garde (`raccordes > 0`), ou lire l'avertissement servi (`phrase_non_raccordes`). Ajouter un test avec la table entière à `chaine: null`.
- Nouveau texte, hors cas micro : « N panneaux posés ne sont raccordés à aucune chaîne. » / « 1 panneau posé n'est raccordé à aucune chaîne. » + « Les raccorder dans l'étape Électrique ». Clair.

**48f33bbf0 (`.cel-legende`, bas à 92 px) : BON.** Le CSS seul change. Le test lit le fichier CSS et passe (`VerdictElectrique.test.jsx`). Le rendu réel n'a pas été vu.

## C — defauts-r44

**063695683 (« Réglages utilisés » et tableau σ en mots) : BON.**
- Le diff remplace `{cle}` par `nomDuReglage(cle, registre)`, `JSON.stringify` par `valeurDuReglage`, et le code de source par `libelleSource`. Les composantes σ passent par `nomDeComposante`.
- Texte (avant → après) :
  - « tolerance_validation_pct · 3 · societe » → « Tolérance d'écart admise face à PVGIS · 3 % · Réglage société » ;
  - « lid_par_techno · {"hjt":…} · texte » → « Perte des premières heures de soleil · Cellules HJT : 1 % · Cellules PERC : 1,5 % · Page publiée ».
- Les nouveaux tests vérifient l'état chargé (`waitFor` sur « 2 % ») et l'absence de toute clé ou de tout JSON (`not.toMatch(/texte|societe|[a-z]+_[a-z_]+|[{}"]/)`). Ils sont verts.
- Un échec de `parametres.get` est absorbé par `useResource` (`hooks/useResource.js` l.115, `.catch`) : pas de rouge chez les autres montants de `ReglagesUtilises`.

**63c240577 (« Par pan » tient dans sa carte) : BON.** Seule la mise en page change (`minmax(0,2fr)_minmax(0,3fr)`, puis `min-w-0 overflow-x-auto`). Le test de structure est vert. Le rendu réel à 1440 × 900 n'a pas été vu.

**77340f058 (`plan_par_defaut.py::_taille`, `_watt_de_la_designation`) : BON.**
- `porte_calepinage.py::production_du_plan_par_defaut` passe `nb_panneaux` (appelé depuis `remplir_conceptions.py` l.364 et l.376).
- `productible_du_plan_par_defaut` l'appelle sans, ce qui laisse ce chemin inchangé, comme le commit l'annonce.
- flake8 et py_compile propres. Tests non lancés (Django).

## D — reprise-compte

**4bbf8f61f (`etatVerdict.js::etatAffiche`, aucun nombre avant le compte du dossier) : BON.**
- Le seul appelant est `AffectationChaines.jsx` l.577 (`grep -rn "etatAffiche(" src`). L'homonyme `ia/cartes/cartes.js` est une autre fonction.
- L'appel au corps vide sert toujours une `publication` avec un `etat` (`views/electrique.py` l.336-341 → `synthese_de_publication` ; `_rapport_publication` → `etat_de_publication`). Le cas « lue sans état » ne se produit donc pas en marche normale.
- Le test retiré figeait le compte à chaud. Il est remplacé par des tests qui exigent l'absence de nombre et l'état final après « Réessayer » (« À compléter : 4 points »). Ce n'est pas un affaiblissement.
- Textes : « Lecture du compte des points à régler en cours… » et « Le compte des points à régler n'a pas pu être lu — Réessayer ». Clairs.

**751078840 (`lecturePretAEnvoyer.js::perimerLecturePret`, rail périmé) : BON.**
- Le test parcourt le vrai câblage `useParcours` → `RailEtapes` → `RailGuide` et vérifie l'état final : `dataset.etat === 'fait'`, une seule relecture complète. Il est vert, `Rail.test.jsx` aussi.

**0f85617f8 (`PanneauDocuments`, `key={id}`) : BON.** Le test vérifie l'état final : l'erreur de B, zéro carte de A, aucune empreinte.

**4e86f9b09 (`DecisionsElectriques.jsx`, Oui / Non désactivé, « Réessayer ») : BON.** Le test vérifie que la liste est désactivée, que rien n'est enregistré sans question, et que la liste est réactivée après relecture.

## E — defauts-r56

**74ec38028 (`ChampDecimal` dans ModeTerrain et Ombrière) : BON AVEC RÉSERVE.**
- `ChampDecimal` renvoie `onValeur(lu.texte)` après `lireSaisieDecimale` (`pages/ventes/generator/ChampDecimal.jsx` l.56-60). Les tests vérifient la valeur qui part au moteur (2.384, 1.303, 1250.5). Verts.
- Réserve, jumeau non mis à jour : `PanneauAllees.jsx` l.168 et l.395 gardent `type="number" step="any"` pour des largeurs en mètres. Le même Chrome en anglais y avale la virgule.
- `grep -rln 'type="number"' frontend/src/features/calepinage` en liste 19 autres, dont `PoseReelle.jsx` l.293. Le défaut R56 n.2 n'est donc corrigé que sur deux écrans.

## OPTIONNEL

- `plages_usuelles.py::_site` prend l'avant-dernier label du domaine : un site en `.co.uk` serait dit « co ».
- `BandeauProvenanceProduction.helpers.js::NOMS_COMPOSANTES` double `LigneSurLaDuree.helpers.js::LIBELLE_COMPOSANTE` (le commentaire le reconnaît). À fusionner en un seul export.
- 726e3bf7a : d'autres lecteurs gardent `useModeExpert` seul (`CartePostesPertes`, `CascadePertesLignes`, `HistogrammeEcretage`, `LigneValeursPubliees`, `PanneauProduction.jsx` l.415). `?mode=expert` ne les gouverne pas.
- 751078840 : une publication est rangée à son ARRIVÉE. Si une lecture « Prêt à envoyer ? » est demandée avant un enregistrement et servie après le parcours relu, elle repasse devant lui jusqu'à la publication suivante.
- 4e86f9b09 : avec `disabled={… || !questionArret}`, si le serveur ne pose plus la question, une réponse déjà enregistrée ne peut plus être remise à « Non renseigné ».
- aa970640f : `_chaines_du_cablage` saute une chaîne manuelle dont le pan n'a aucune chaîne automatique (`continue`). Le DC câblé est alors sous-compté. Non rejoué.

## Non couvert

- Les tests serveur (Django absent) : le nouveau test d'aa970640f, les tests de 77340f058 et de 7ebc45ff7. Le rouge de la l.270 est établi par lecture de l'attente.
- Les tests `apps/web` (1aecb0790, 3a97caad9).
- Le rendu réel des écrans : 63c240577, 48f33bbf0, 3a97caad9, 939e200d4.
- Le cas micro seul de 7204f8290 est établi par lecture du code, pas rejoué.
