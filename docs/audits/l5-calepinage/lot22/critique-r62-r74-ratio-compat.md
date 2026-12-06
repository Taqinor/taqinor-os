# Critique des plis defauts-r62 / reprise-ratio / compat-materiel / defauts-r74 / reprise-ecrans2 / defauts-r56b (lot 22, 06/12/2026)

Vérificateur en lecture seule : aucun fichier du produit touché, aucune commande git qui écrit. Base lue : `dev-lot22` (HEAD `c684bdf96`).
Critères : justesse et respect des règles seulement. Le style et le durcissement hypothétique sont dans OPTIONNEL.

Outils lancés :
- Front : les 12 fichiers de test touchés par 4937f1e08, 9007e3c14, 3e0e8567c et 77dfd3dbe, lancés deux fois avec `cd frontend && npx vitest run <12 chemins>`.
  - Passe 1 : `Test Files 12 passed (12) / Tests 485 passed (485)`.
  - Passe 2 : le même résultat.
- `npx eslint` sur les 8 sources et les 12 tests : aucune sortie, exit 0.
- Python, sur les 29 fichiers `.py` touchés par les plis serveur :
  - `python -m flake8 --max-line-length 120` : exit 0, aucune sortie ;
  - `python -m py_compile` : aucun échec.
- Tests serveur lancés sans base :
  - `python -m unittest apps.calepinage.tests.test_calx299_section_systeme` : `Ran 21 tests … OK` ;
  - `python -m unittest apps.calepinage.tests.test_calx303_section_electrique` : `Ran 12 tests … OK`.
- Non lancés, faute de Django (`ModuleNotFoundError: django`), donc jugés à la lecture : `test_pret_a_envoyer`, `test_compatibilite_materiel_servie`, `test_pvcompat_verdicts`, `test_calx82_modules_document`, `test_elec_affectation_chaines`, `test_acal_annee_moyenne`, `test_acal_ombrage_servi`.
- Les tests `apps/web` sont jugés à la lecture seulement.
- Rejeu pur de `periode_meteo.py` sur 14 formes de résultat : `python scratchpad/py/periode.py backend/django_core/apps/calepinage/services/periode_meteo.py`.

## Bloquant

**e8b89b4d2 (un résultat publié comme une année sur un fichier météo partiel est périmé) : À REPRENDRE.** Le message dit « relancez », et relancer ne fait rien.

Le chemin :
1. `electrique.py::_simulation_servie` (l.1618-1620) appelle `motif_range_comme_annuel(stocke)`. Un ancien résultat d'un fichier de moins de 12 mois, publié comme une année, est donc servi `simulation_perimee` avec le motif « … ce résultat les publiait comme une année — relancez la simulation. ».
2. L'écran propose alors « Relancer la simulation » (`suiviSimulation.js` l.132, état `perime`).
3. Ce bouton appelle `lancer()` sans forçage. `PanneauProduction.jsx::simuler` l.200 calcule `forcer = forcerDemande || etat === 'frais'`, ce qui vaut faux à l'état « périmé ».
4. Le serveur compare `hash_entree`, inchangé : rien de l'entrée n'a bougé, et `VERSION_SIMULATION = 'sim-3'` (`services/simulation.py` l.117) n'a pas été montée. Il rend donc 200 « déjà calculé » sans recalculer (`views/simulation.py::simuler` l.311-317, même garde dans `services/simulation.py` vers l.1464).
5. Au rechargement, le résultat est toujours le même, toujours périmé.

Conséquences :
- Le commercial reçoit une consigne qu'il ne peut pas suivre.
- Le devis reste refusé « périmé » jusqu'à ce que la conception change pour une autre raison.
- Le 4937f1e08 du même lot aggrave le cas : le bandeau dit maintenant « Simulation à refaire : le toit ou un réglage de votre société a changé depuis le dernier calcul. » (`BandeauProvenanceProduction.helpers.js` l.20). Ici, c'est faux : ni le toit ni un réglage n'ont changé, c'est l'ancien calcul qui comptait mal.

À faire (au choix) : ne pas court-circuiter quand `motif_range_comme_annuel(entete)` est non vide, ou monter `VERSION_SIMULATION`, ou forcer côté écran quand le serveur sert ce motif. Il faut aussi que la cause dite soit la bonne.

Le reste du pli est juste :
- (a) Il n'y a aucun faux « périmé » sur un résultat ordinaire. Le rejeu pur rend `None` / `''` pour :
  - PVGIS, que ce soit sur 12 ou sur 7 mois ;
  - un résultat sans clé `meteo`, ou une `meteo` sans `service` ;
  - un fichier de 12 mois, un fichier avec un mois `0`, un fichier dont tout le mensuel vaut `None`, un fichier sans mensuel ;
  - des mois écrits en texte ;
  - une TMY ;
  - un résultat `None`, ou une `production` `None`.
  Seuls « fichier de 7 mois » et « fichier de 11 mois » sont signalés. `periode_partielle` ne compte que les lignes `p50_kwh is not None` et les mois entiers 1..12, et `service` est gardé par `CLES_METEO_PUBLIEES`.
- (b) Les goldens `golden_simulation` n'emploient pas `service: 'fichier'`. Les nouvelles clés n'existent que sur le chemin partiel, donc les `contract_samples` sont inchangés. `test_acal_meteo_fichier_fournisseur` et `test_acal_meteo_fichier_retrait` (fichiers de 48 h) attendent `simulation_perimee` faux après un calcul frais. Le nouveau résultat porte `portee: 'periode_partielle'` et le motif vaut `''`, donc ils restent verts à la lecture (non lancés).

## Réserves

**3dd661991 (production sur un fichier météo partiel : aucune année publiée) : BON AVEC RÉSERVE.**
- Le serveur est juste. `chaine_pertes._bloc_production` met `p50_kwh`, `specific_yield` et les quantiles à `None` et renseigne `portee='periode_partielle'`, `mois_couverts` et `periode_kwh`.
- Le devis est juste. `selectors_devis.contrat_depuis_servi` renvoie `perime=True` avec un motif clair qui nomme les mois.
- Le rapport est juste : note de période, `cons_periode`, libellés fr/en.
- Réserve, l'écran ne dit pas pourquoi :
  - L'écran Production affiche « Production annuelle (P50) : non calculée » (`ResultatHeros.jsx`) ou « Production non disponible. » (`TuilesResultat.jsx::Heros`), sans la raison.
  - `PanneauProduction.jsx` passe `avertissements={data?.simule ? [] : …}`, et le résultat est `simule` grâce à `periode_kwh`. L'avertissement qui porte le motif est donc masqué.
  - Aucun fichier front ne lit `periode_partielle`, `periode_kwh` ni `mois_couverts` (grep).
  - La docstring de `periode_meteo.py` affirme que « l'écran [lit] la même fonction » : c'est faux.

**4a169d2dc (carte « Compatibilité du matériel » : un point par problème, jamais « Compatible » quand le devis refusera) : BON AVEC RÉSERVE.**
- Isolation entre sociétés : bonne.
  - `ventes/selectors_calepinage.py::compatibilite_du_materiel` l.756 lit `Devis.objects.filter(company=company, pk=devis_id).first()`, avec `company = calepinage.company` et `devis_id = calepinage.devis_id`. Rien ne vient du corps de la requête.
  - Un devis d'une autre société rend `None`, donc `refus_au_devis: None` : rien n'est révélé.
- Frontière entre apps : respectée. calepinage passe par `ventes.selectors_calepinage`, et ventes lit ses propres `models`.
- Coût, la réserve :
  - L'appel n'est fait que si la pose ne refuse pas d'elle-même et qu'un devis est lié (`pret_a_envoyer.py::controle_compatibilite` l.1279).
  - Il ajoute alors, à CHAQUE lecture de « Prêt à envoyer ? » : 1 requête `Devis`, la lecture de `devis.lead`, puis `ville_effective`, `froid_du_lead`, `froid_dimensionnement_au_point` et `electrique._depuis_fournisseur`. Ce dernier lit l'année type au point du LEAD, pas forcément celui du calepinage. Si le cache PVGIS n'a pas ce point, c'est un appel réseau pendant un GET.
  - Il faut ajouter le balayage complet `verdict_panneau_onduleur`.
  - Rien de tout cela n'est mesuré. Le point du lead et celui du calepinage ne sont pas garantis identiques.
- Textes (cartes du commercial) :
  - « Voir « Courant des panneaux face à l’entrée de l’onduleur » » ;
  - « Pose relue : … — ce point est compté sur la ligne « … » » ;
  - « La pose relue respecte les limites de l’onduleur, mais le devis refusera ce couple panneau / onduleur : <raison>. Pour le régler : choisir un autre module ou remplacer l’onduleur dans le devis, puis resynchroniser ».
  - Tous sont justes et lisibles.

**5fbf1e6d4 (une grille re-pavée vide s'enregistre à 0 panneau) : BON AVEC RÉSERVE.**
- Une vraie pose de N panneaux est-elle enregistrée à ZÉRO panneau ? Pas trouvé.
  - La nouvelle branche (`prefill.ts::serializeLayout` l.977) n'agit que si `g.grid.panels.length === 0`, c'est-à-dire si la grille calculée n'a aucun emplacement. L'écran n'en dessine alors aucun : `renderScene` dessine `grid.panels.slice(...)`.
  - Pour une zone non active avec pose enregistrée, la réémission verbatim a lieu avant (l.~951), donc inchangée.
  - L'étape Toit (grille pleine, 0 dessiné) et le pan jamais pavé sont inchangés et couverts par les tests du pli.
- Le chemin faux trouvé porte sur le kWc, pas sur le compte : PLACEMENT LIBRE sur grille vide.
  - Si le pan actif est en placement libre avec N panneaux (`ctx.freeState`, par exemple une pose libre relue, `layoutEditor.ts` l.1660) et que le plan courant a une grille vide (seuil d'accès solaire, pan trop petit pour la lattice), la nouvelle branche est prise.
  - `freePosed` (l.992) émet bien N panneaux, mais `kwc: g.grid.panels.length > 0 ? … : 0` (l.1021) écrit **0 kWc pour N panneaux**.
  - Ce 0 passe au `result.kwc` du document et à l'en-tête (`surfacePose.js::totalPose` additionne `geometry.kwc`).
  - Avant le pli, ce cas retombait sur la géométrie enregistrée, avec un kWc juste.
  - Chemin lu, pas rejoué. Correctif probable : en placement libre, le kWc vient du module × N, pas du ratio de la grille.

**aec18f68b (R56 n°1, reprise : nombre posé cité, champ facture sous la même garde) : BON AVEC RÉSERVE.**
- Texte, avant → après :
  - Avant : « … ; votre pose de {neededPanels} panneaux est conservée. »
  - Après : « … ; votre pose de {prodPanels} panneaux est conservée. », ou « votre pose est conservée. » si le nombre est inconnu.
  - Juste : c'est le nombre posé, plus la cible.
- Réserve, une cible tapée ou vendue peut être écrasée :
  - `poseGardee` (`consumption.ts` l.422-431) est mis à vrai par `garderLaPose()` et n'est JAMAIS remis à faux (grep : 3 occurrences).
  - La garde l.361 devient `if (!ctx.neededAuto && !consOwnsLock && !poseGardee) return;`. Une fois la facture modifiée sur un pan déjà posé, cette garde ne protège plus aucune cible imposée de la session.
  - Exemple : on passe ensuite à un pan sans pose enregistrée dont la cible a été tapée (`roof-tool-pro11.ts` l.3086, `neededAuto = false`) ou vendue (l.2049-2053). `poseDejaFaite()` est faux, donc `appliquerBesoin(target)` remplace cette cible par celle des factures, sans geste.
  - Chemin lu, pas rejoué (test `apps/web`). Il faut deux pans et cet ordre de gestes.

## Rouge en CI (à la lecture)

Aucun rouge identifié.
- `test_elec_ratio_dc_ac::test_sans_onduleur_evalue_le_ratio_est_null_jamais_zero` reste vert. `aucun_panneau_raccorde(conception, None)` est faux (`chaines.py` l.1394), donc aucun avertissement n'est ajouté, et `ratios()` rend `valeur=None` dès que `dc <= 0` (`core/electrique/onduleurs.py` l.188).
- `test_cal234_affectation_manuelle` remplace `evaluer_onduleurs` par un lambda sans `reglages`. Ses chemins (`affectation`, `verdict_affectation`) passent par `chaines.py` l.1176, `evaluer_onduleurs(conception)`, sans mot-clé : il reste vert.
- `test_acal_ratio_ecretage` (`donnees={}` donne `cablee is conception`), `test_acal_verdict_unique` et `test_cal179_export_tableur` (`_lignes_verification(conception, evaluation)`) gardent des signatures compatibles.
- `test_acal_ligne_par_modele` l.275 attend désormais les sous-chaînes communes à `refus` et `refus_sans_suite`. Il est aligné, ce qui résout le rouge de la critique précédente.
- `test_acal_pans_du_document` l.128 attend la suite « Générer le devis » sur la route du générateur (`refus`), et elle y est.

## Verdict par pli

### defauts-r62
- **3dd661991** : BON AVEC RÉSERVE (voir Réserves).
- **e8b89b4d2** : À REPRENDRE (voir Bloquant).
- **0a95bf514** (colonne « Conformité » des onduleurs du rapport) : BON.
  - `rapport/electrique.py::conformite_onduleur` et `cellule_conformite` sont lus par `rapport/electrique.py` et par `rapport/systeme.py::_table_onduleurs`.
  - Les tests `test_calx299` (21 OK) et `test_calx303` (12 OK) ont été lancés.
  - Aucun test ni golden HTML n'attend l'ancien `<td>oui</td>` (grep).
  - Texte, avant → après : « oui » / « non » → « conforme » / « à vérifier » / « non conforme ». L'en-tête devient « Conformité ».

### reprise-ratio
- **61db84dfe** : BON.
  - Le cas ordinaire est égal par identité. `tensions_chaines.conception_cablee` rend `conception` sans affectation imposée, et `evaluer_onduleurs_raccordes(c, c)` rend `posee` (`chaines.py` l.1414-1420).
  - Tout décâblé donne `dimensionner_onduleurs(…, 0.0)`. Le ratio vaut alors `None` (`onduleurs.py::ratios` l.188), le `nombre` posé est remis, et `puissance_dc_kwc` vaut `None`.
  - Lecteurs de `None`, tous sûrs :
    - rapport : `nombre_tel_que_servi` → « — » ;
    - `note_calcul._nombre_fr` → « — » ;
    - `ConfigurationsOnduleur.jsx` → « non calculable » ;
    - `resumeRaccordement.texteOnduleur` et `projet.js::texteOnduleurs` ne lisent ni le ratio ni le DC.
  - Aucun « null » ni « NaN » ne s'affiche.
  - Les jumeaux sont alignés : verdict, `bloc_electrique`, `_bloc_ratio_dc_ac`, traces de dérogation, `export_tableur`, `configurations_onduleur`.
  - Les autres lecteurs de `evaluer_onduleurs` (sld, protections, cables, devis, balayage…) gardent tous les panneaux posés. C'est un choix : leur sujet est le matériel posé, pas le ratio.

### compat-materiel
- **0170ba5ef** (compatibilité jugée sur la pose réelle) : BON.
  - Les verdicts servis de la pose, des températures du site, priment sur le balayage de ventes.
  - Une borne absente donne « Fiche incomplète » avec le champ nommé (`CHAMPS_ONDULEUR`), jamais « Compatible ».
  - En micro-onduleurs seuls, le verdict de ventes reste.
  - Les tests assertent l'état final.
  - Texte de ventes, avant → après :
    - Avant : « … à vérifier : entrée MPPT 1 : 1 chaînes en parallèle → Imp cumulé 17,6 A > … »
    - Après : « … à vérifier : configuration supposée, aucune pose relue (16 panneaux en 1 chaîne de 16 panneaux, -5,0 °C par grand froid, 70,0 °C par forte chaleur) — entrée MPPT 1 : Imp 17,6 A > courant d'entrée admissible 13,5 A : ce panneau ne convient pas à cet onduleur — … »
- **5b0b705c4** (tension de démarrage absente : on prend le bas de plage MPPT) : BON.
  - `mppt_v_min` fait partie de `CLES_ONDULEUR_POUR_VERDICT` (`compatibilites.py` l.131). Sans lui, le verdict est déjà « inconnu ».
  - La valeur prise vient donc toujours de la fiche, jamais du défaut de 90 V.
- **4a169d2dc** : BON AVEC RÉSERVE (voir Réserves).
- **05c03214d** (échantillons de contrat) : BON. Il aligne les phrases servies sur 0170ba5ef et 4a169d2dc.

### defauts-r74
- **5fbf1e6d4** : BON AVEC RÉSERVE (voir Réserves).
- **2bfdbecff** (« N panneaux reposés à l'identique » se tait quand la pose change) : BON.
  - L'empreinte des positions est prise au moment où la phrase est écrite et comparée à chaque `renderLayoutPanel`.
  - Une note écrite depuis par un geste n'est pas touchée.
  - Les 4 tests assertent l'état final.
- **60ba7baf5** (l'estimation nomme le module de ses chiffres) : BON.
  - Vérifié : le kWc du balayage est au module du pan (`optimizer.ts` l.1700 `moduleWatt: wattPose()`, puis `estimatorBrainV6.ts` l.380).
  - L'ancienne mention « module de référence 720 Wc » était donc fausse pour le kWc.
  - Textes, avant → après :
    - Avant : « Estimation (module de référence 720 Wc) : … »
    - Après : « Estimation (module du pan, 710 Wc) : … » ou « Estimation (module du pan, 710 Wc ; nombre compté aux cotes du module de référence 2,384 × 1,303 m) : … »
    - Avant : « …, 12 posés pour votre cible. »
    - Après : « …, 12 posés, le nombre de panneaux à poser. »
- **4937f1e08** (un résultat périmé servi `simule: false` dit « Simulation à refaire ») : BON.
  - La condition est corrigée selon le contrat (`exemple_perime`).
  - Seule interaction : la cause fausse dans le cas e8b89b4d2, imputée à ce dernier.
  - Texte, avant → après :
    - Avant : « Production et économie calculées pour la conception du lead … »
    - Après : « Simulation à refaire : le toit ou un réglage de votre société a changé depuis le dernier calcul. Relancez-la à l'étape Les résultats. »
- **8b7cf1c86** (Guidé → Expert sans recharger remplit Portrait/Paysage) : BON. Il garde le dernier rendu et repeint sur `data-mode-expert` / `popstate`, le même suivi que `alignementRangees.ts`.

### reprise-ecrans2
- **9007e3c14** (« Ce qui est déjà sûr ») : BON.
  - Le calcul et la garde sont ceux du jumeau serveur : `chaines.py::bloc_electrique` l.1608-1609, `0 < non_raccordes < len(table)`.
  - Il n'y a plus de phrase en micro-onduleurs seuls.
  - Phrase fausse qui ne sort plus en micro-onduleurs seuls : « 18 panneaux posés ne sont raccordés à aucune chaîne… ».
- **36a9ea3b7** (refus « module du pan introuvable » : une phrase, une source) : BON.
  - `io_layout._refuser_module_inconnu` lit `pan['module_introuvable']` de `ventes.services.pans_du_document`.
  - Frontière : `services`, conforme.
  - Le rang des zones est bien apparié : un pan par zone-objet, dans l'ordre, et `_catalogue_modules` suit la même règle que l'ancien `connus`.
  - « Générer le devis » n'est nommé que sur la route du générateur : `refus_des_pans` lit `refus_sans_suite`.
  - Texte d'import, avant → après :
    - Avant : « Document refusé au champ « zones.0.geometry.moduleId » : le module « mod-fantome » ne figure pas dans « modules » (modèles déclarés : …). »
    - Après : « Pan « Toit sud » : le module choisi pour ce pan est introuvable — ce fichier ne le déclare pas dans sa liste de modules. Rien n’a été importé : déclarez ce module dans le fichier, ou choisissez pour ce pan un module que le fichier déclare. »
- **1e34fca41** (appariement au plus proche : bijection sûre ou rien) : BON.
  - Dès qu'un panneau stocké a deux candidats, rien n'est apparié : gris, jamais une couleur glissée.
  - Sinon les paires forment déjà une bijection (inégalité triangulaire sous un demi-pas).
- **3e0e8567c** (virgule décimale) : BON.
  - `ChampDecimal natif` transmet `lireSaisieDecimale(...).texte`, c'est-à-dire « 0,9 » → « 0.9 » sous forme de chaîne. Les appelants recevaient déjà une chaîne (`e.target.value`).
  - Une saisie illisible est dite sous le champ, sans changer la valeur.
  - Tests verts deux fois.
- **77dfd3dbe** (lien `/calepinage/<id>/pertes` : la feuille « Avancé » s'ouvre) : BON. `ongletDemande` vient de `RedirectionOnglet`, ou d'un `?onglet=` qui n'est pas le premier onglet de son étape. L'adresse d'une étape reste fermée, et `EtapeResultats.test.jsx` est vert.

### defauts-r56b
- **3c191f904** (un mois de facture ne réduit plus une pose déjà faite) : BON.
  - Il propose au lieu de retailler.
  - « Ajuster la pose à N panneaux » est le seul geste qui change la pose.
  - La phrase « Année estimée à partir de N mois saisis. » vient du `mois[]` servi.
  - Le défaut de nombre (`neededPanels` cité comme pose) est corrigé par aec18f68b.
- **aec18f68b** : BON AVEC RÉSERVE (voir Réserves).

## OPTIONNEL
- 0a95bf514 :
  - Les verdicts bloquants d'optimiseur (`optimiseur_*`) passent l'onduleur en « non conforme » alors qu'ils jugent l'optimiseur.
  - Les mots de conformité sont en français dans la version anglaise du rapport, comme les anciens « oui » / « non » et les en-têtes.
- 60ba7baf5 :
  - « 12 posés, le nombre de panneaux à poser » est redondant.
  - Un module de pan sans `pmaxWc` donnerait `fmt(null)` dans « module du pan, … Wc ». C'est hypothétique : `wattPose()` retombe alors sur la référence.
- 4a169d2dc : `refus_au_devis` juge l'onduleur désigné au calepinage. Le générateur juge celui du devis, modèle par modèle (`composition._refuser_couple_panneau_onduleur_impossible`). Les deux coïncident tant que le devis est synchronisé.
- 36a9ea3b7 : la porte d'import appelle maintenant `pans_du_document`. Celui-ci lit un réglage (`azimut_de_face_saisi`) quand le document porte des `poseSurfaces` : une lecture de base dans une validation qui était pure.
- 2bfdbecff : quand `ctx.layoutMode` est faux, `renderLayoutPanel` sort avant la comparaison. La phrase se tait au retour en mode disposition, pas avant (la note est dans ce panneau).

## Non couvert
- Les tests serveur qui demandent Django, listés en tête, ne sont pas lancés. Le test `PeriodePartielleTest` de e8b89b4d2 et les tests de `test_pret_a_envoyer` / `test_compatibilite_materiel_servie` sont jugés à la lecture.
- Les tests `apps/web` (`prefill.test.ts`, `layoutEditor.test.ts`, `shadingUi.test.ts`, `scene3d.test.ts`, `optimizer.test.ts`, `cibleAuto.test.ts`, `roofPro11QuoteFirstSizing.test.ts`) sont lus, pas lancés.
- Les chemins de 5fbf1e6d4 (kWc 0 en placement libre) et de aec18f68b (cible écrasée sur un 2e pan) ne sont pas rejoués.
- Le coût réel de 4a169d2dc (appel PVGIS en cache manquant) n'est pas mesuré.
- La boucle de relance de e8b89b4d2 n'a pas été rejouée de bout en bout. Elle est prouvée en lisant la garde serveur et `PanneauProduction.jsx::simuler`.
