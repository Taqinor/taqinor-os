# Tri DEMO / POSTE des 92 tâches ACAL (pile locale seed_demo + seed_catalogue, login demo_admin)

Limite d'honnêteté : les libellés ci-dessous viennent de la lecture intégrale de taches.md (titres relus par grep cette session ; corps lus avant compaction). Aucun test lancé, aucune pile démarrée : les classes sont un tri sur lecture, pas une exécution. Doute général « simulation » : toute tâche qui exige une production/une simulation dépend de PVGIS (voir section 2) ; classée DEMO-PARTIEL et non DEMO.

| Id | Écran / outil | À VOIR (clauses) | Classe | Pourquoi |
|---|---|---|---|---|
| ACAL450 | Remplissage auto, `moteur/calculer` | 1) les 5 codes de suggestions en phrases ; 2) gain + question ; 3) allée gratuite | DEMO-PARTIEL | Toit à obstacle/bord à créer ; dépend du moteur (suggestions) ; doute sur la présence des 5 codes sur un toit de démo |
| ACAL982 | CI, garde « une grandeur, une valeur » | 1) échec CI si kWc/production/état diffèrent entre surfaces | SPEC | `backend/.../tests/test_acal_verdict_unique.py`, `test_golden_trois_projets.py`, `apps/web/tests/userJourneyPro11.test.ts` |
| ACAL984 | CI, planche A3 / DXF / câblage / devis | 1) emprises identiques à la conception, goldens portrait/paysage | SPEC | `test_cal171_planche.py`, `test_cal178_dxf.py`, `test_calx310_plan_cablage.py`, `test_acal_compte_surfaces_pose_partout.py` |
| ACAL1193 | Atelier guidé, étape Documents | 1) 1 onglet, ≤22 contrôles ; 2) Dossiers réglementaires et Approbation restent accessibles (`?onglet=approbation`) | DEMO | Pure structure d'écran, sans chiffre |
| ACAL1010 | CI, bloc `chiffrage` | 1) kWc/production design-context = chiffrer_conception = étude du devis | SPEC | `test_acal_verdict_unique.py` |
| ACAL487 | Visionneuse 3D publique | 1) soleil animé heure/mois sans chiffre | POSTE | GATED sans corps ; page hôte non routée ; WebGL/GPU à juger |
| ACAL1286 | 6 specs e2e réalignées | 1) specs vertes sur la coque ; 2) Main.dc.html relue par un relecteur neuf | SPEC | Six specs calepinage-* + baseline ; la partie relecteur est POSTE |
| ACAL1293 | Atelier guidé, étape Toit | 1) 4 blocs (tuiles, dimensions, carte pente, obstacles) ; 2) ni adresse ni angles droits ; 3) ≤33 contrôles ; 4) fidélité maquette | DEMO-PARTIEL | Comptes et blocs jouables ; la fidélité à la maquette est jugée par un relecteur (POSTE) |
| ACAL1320 | Atelier, libellé « Devis envoyé » | 1) libellé et comportement d'accord (devis envoyé corrigé sur place, dit AVANT d'agir) | DEMO-PARTIEL | Devis démo envoyable ; la corroboration au devis 71 réel est POSTE ; doute : texte exact fixé par D-ACAL-73 |
| ACAL1347 | `calepinage-perf.spec.js` | 1) glissé 500 modules <200 ms, pile au repos | SPEC | Mesure médiane de 3, pile au repos (machine) |
| ACAL1330 | Atelier, réouverture | 1) pose enregistrée rechargée telle quelle (60 panneaux), non re-pavée | DEMO | Calepinage démo à 60 panneaux enregistré puis rouvert |
| ACAL1508 | Écran Schéma | 1) PDF et DXF téléchargés = unifilaire (onduleur, coffrets, protections) ; 2) cadre pointillé côté réseau | DEMO-PARTIEL | Besoin d'un onduleur désigné ; contenu des fichiers lisible, doute sur le rendu PDF sans services externes |
| ACAL1608 | Résultats, lead à 900 MAD/mois | 1) autoconsommation publiée, plus de « Aucune courbe horaire » | DEMO-PARTIEL | Lead démo créable, mais la simulation exige PVGIS ou un fichier météo |
| ACAL1620 | Expert, panneau Accès solaire | 1) réouverture d'un obstacle de 3 m : « Accès solaire 95,7 % » | DEMO-PARTIEL | Obstacle saisissable ; le 95,7 % est celui du calepinage de prod (chiffre propre à reproduire) ; doute |
| ACAL1707 | Étape Toit, « 2 pans » | 1) 4 panneaux gardés (≈65 %) et non 15 (≈246 %) | DEMO-PARTIEL | Geste jouable ; chiffres % dépendent de la conso/lead démo |
| ACAL1709 | Ligne « Un seul chiffre de production » | 1) orange + « Resynchroniser le devis » ou vert, devis généré depuis l'atelier | DEMO-PARTIEL | Devis démo générable ; comparaison au devis DEV-202611-0001 réel POSTE ; dépend de la production |
| ACAL1808 | Atelier téléphone (Chromium iPhone 13) | 1) 4 touchers + « toucher le premier coin » ferment le contour ; 2) hors plein écran | DEMO | Tactile émulé Chromium CDP ; sans WebKit |
| ACAL1914 | Étape Panneaux, carte Production | 1) après simulation, la production servie (P50) lue ou dite à côté | DEMO-PARTIEL | Exige une simulation (PVGIS) ; chiffres 5 906 / 4 542 propres à prod |
| ACAL1957 | Après « Générer le devis » | 1) bandeau sans « cible de calepinage vide » ; devis de 30 panneaux | DEMO | Calepinage 30 panneaux + onduleur 20 kW créables, devis démo |
| ACAL1532 | Atelier, alerte d'ombre | 1) « 4 panneaux à l'ombre de la cheminée » dès l'ouverture, seuil 95 % ; 2) cas inverse | DEMO-PARTIEL | Obstacle + dossier enregistré ; calcul d'ombre dépend du moteur (soleil/horizon) |
| ACAL1629 | Optimiser (balayage) | 1) « le balayage a dépassé le temps permis : réduisez la grille » ; 2) météo dite avant | DEMO-PARTIEL | Dépassement de temps provoqué difficilement ; météo = PVGIS |
| ACAL1630 | Résultats « Ce qui est supposé » | 1) chaîne de dossier 16 modules ; 2) allée 0,60 m, champ à renseigner | DEMO-PARTIEL | Écran lisible mais sous la production (simulation) ; id 2029 de prod |
| ACAL1631 | Résultats, tuile consommation | 1) valeur ou « — » avec motif ; 2) « Mois par… » | DEMO-PARTIEL | Besoin de simulation ; cas sans conso jouable |
| ACAL1633 | Expert > Production, tableau mensuel | 1) irradiation horizontale, plan, température, production, PR | DEMO-PARTIEL | Exige une simulation servie |
| ACAL1634 | Résultats, « Dans N ans » | 1) fiche sans dégradation : « production dans 25 ans : la fiche du module ne porte pas sa dégradation » | DEMO-PARTIEL | Simulation ; module sans dégradation à choisir au catalogue |
| ACAL1638 | Résultats guidé, « Le devis annonce » | 1) ligne « Le devis annonce : 4 542 kWh/an … (+13,9 %) » | DEMO-PARTIEL | Devis lié démo ; chiffres réels non reproductibles ; simulation |
| ACAL1641 | Info-bulle module | 1) survol d'un module raccordé : « · chaîne 1 » | DEMO-PARTIEL | Besoin d'une affectation servie (simulation/électrique) |
| ACAL1643 | « Mes factures » | 1) 12 barres entières à 1440 × 900 et 375 px | DEMO | Géométrie pure, deux tailles d'écran |
| ACAL1644 | Déclaration batterie | 1) champs De/À/Jusqu'à et cases ≥44 px ; 2) refus en français | DEMO | Champs, tailles, messages d'erreur |
| ACAL1645 | Charges à venir | 1) option « Climatisation » ; 2) clim 12 000 BTU, EER 10, 6 h/j postée, enregistrée, relue | DEMO | Formulaire et relecture API |
| ACAL1646 | Expert > Production, charge ignorée | 1) « Voiture électrique : ignorée — <motif> » sans code « vehicule » | DEMO-PARTIEL | Charge ignorée à fabriquer ; onglet Production suppose une simulation |
| ACAL1650 | Liste et rail, blocage | 1) réglages météo vides : mode météo + fenêtre d'années cités ; 2) même compte que le refus (2) | DEMO | Texte sur réglages vides, sans simulation (refus avant PVGIS) ; doute léger |
| ACAL1652 | Étape « mppt » | 1) « Plage de tension de l'onduleur » ; 2) coefficient température listé une fois | DEMO-PARTIEL | Liste de manques de la cascade ; besoin d'une fiche module incomplète |
| ACAL1655 | Motifs d'étapes de pertes | 1) 5 motifs réécrits en français de métier | DEMO-PARTIEL | Motifs visibles seulement après simulation |
| ACAL1657 | Résultats, « Année basse » | 1) « Année basse (variabilité météo seule, 9 années sur 10 au-dessus) » | DEMO-PARTIEL | Simulation requise |
| ACAL1661 | Barre d'enregistrement | 1) ouverture + visite Batterie, Documents, Résultats : « Enregistré à HH:MM » | DEMO | Aucun chiffre ; navigation seule |
| ACAL1665 | Expert, carte panneaux | 1) « 13 posés — le plus possible » ; 2) plus de « 400 cible » | DEMO | Texte à reproduire sur un calepinage sans cible |
| ACAL1666 | Batterie, stratégie | 1) appareils de secours déclarés puis « Effacement de pointe » : plus de « Réserve de secours » | DEMO-PARTIEL | Le résultat se lit après simulation |
| ACAL1667 | Déclaration batterie, groupe | 1) « le groupe démarre sous le seuil de veille : il ne tournera jamais » (20 % / 30 %) | DEMO | Avertissement à la déclaration (API/écran), sans simulation ; doute |
| ACAL1668 | Onglet Batterie sans devis | 1) 4 batteries du stock ; 2) choix pose `batterie.produit`, prise en compte | DEMO-PARTIEL | Liste jouable (seed_catalogue : à vérifier 4 batteries) ; prise en compte = simulation |
| ACAL1670 | Test K-ANNEE-MOYENNE | 1) aucune grandeur « par an » > une année | SPEC | `backend/.../tests/test_acal_annee_moyenne.py` |
| ACAL1674 | API `resultat/` cascade | 1) `etapes_a_compter` 22/9 → 21/9, diode omise avec motif | DEMO-PARTIEL | API seule, exige une simulation ; sinon test unitaire (SPEC) |
| ACAL1716 | Rapport d'étude sans simulation | 1) plus de « production.total.p50_kwh », « production.base », liste (sal…) | DEMO | Rapport généré sans simulation, texte du PDF |
| ACAL1719 | Flèche de chaîne | 1) flèche foncée à pointe pleine ; 2) « + » et « − » aux extrémités ; chaîne de 9 modules | DEMO-PARTIEL | Chaîne à obtenir (affectation électrique) ; géométrie visible |
| ACAL1722 | Encart « Fixation de ce pan » | 1) plus de « illisible sur le document » ; 2) renvoi à la quantité/saisie | DEMO | Texte, échafaudage à paramétrer |
| ACAL1735 | Carte de pente, « Confirmer » | 1) « Prêt à envoyer ? » ne réclame plus « Pan « Zone 3 » : la pente » | DEMO | Toit à 2 pans, geste et texte |
| ACAL1737 | Messages « Réglages › Site » | 1) lien vers « Site & imagerie » (`#site`) | DEMO | Lien et ancre |
| ACAL1813 | Atelier téléphone, voile 2 doigts | 1) voile absent sans geste, jamais sur le tiroir | POSTE | Preuve WebKit (iOS) ; version Chromium rejouable en complément |
| ACAL1815 | Expert > Horizon lointain, téléphone | 1) pastille « Caler le fond » ne flotte plus ; 2) message sous le bouton ; 3) champs 44 px | POSTE | Preuve tactile WebKit ; horizon dépend de PVGIS (printhorizon) ; version Chromium partielle |
| ACAL1819 | Liste, 390 × 664 | 1) nom de la 1re carte au-dessus de y=664 | POSTE | Preuve WebKit demandée ; mesure Chromium faisable (DEMO-PARTIEL possible) |
| ACAL1824 | Spec K-COUCHE-FIXE | 1) aucune couche fixe ne recouvre réponse/commande/toit | SPEC | `frontend/e2e/calepinage-mesures-ecran.spec.js` |
| ACAL1825 | Liste des calepinages vs maquette v2 | 1) planche v1 / v2 / réel jugée FIDÈLE | DEMO-PARTIEL | Capture jouable ; verdict d'un relecteur neuf = POSTE |
| ACAL1828 | Atelier Toit sombre vs maquette | 1) planche jugée FIDÈLE | DEMO-PARTIEL | Thème sombre jouable ; pas de photo aérienne/clé factice sur la pile de revue ; relecteur = POSTE |
| ACAL1831 | Atelier Schéma vs maquette | 1) planche jugée FIDÈLE | DEMO-PARTIEL | Idem ; relecteur = POSTE |
| ACAL1907 | Carte de l'atelier | 1) pile de zoom sous le bandeau ; 2) panneau opaque en Expert > Résultats ; 3) « Localiser » 44 px ; 4) pas de barre sombre | DEMO | Géométrie et styles |
| ACAL1925 | Panneau du pan | 1) étiquettes au-dessus des champs ; 2) « Module du pan » dans le panneau | DEMO | Géométrie |
| ACAL1932 | Écran batterie/groupe | 1) « le groupe ne démarre jamais : seuil de dé… » veille 30 % / démarrage 20 % | DEMO-PARTIEL | Texte lié à la simulation |
| ACAL1933 | Tuile « Écart avec PVGIS » | 1) plus de « à pertes système égales » si chaleur des panneaux omise (fiche sans NOCT/Uc) | DEMO-PARTIEL | Simulation et comparaison PVGIS (réseau) |
| ACAL1934 | Ligne « Chaleur des panneaux » | 1) « aucune ligne « south » dans la table des coefficients par type de pose » | DEMO-PARTIEL | Simulation ; réglage société à déformer |
| ACAL1939 | Résultats, « Voir les étapes » | 1) clic défile jusqu'au détail ; 2) contenu visible à 1440 × 900 | DEMO-PARTIEL | Compte de pertes exige une simulation |
| ACAL1940 | Réglage puissance onduleur | 1) « aucun onduleur désigné » + renvoi à l'étape Électrique | DEMO-PARTIEL | Calepinage sans onduleur ; sa place dans Résultats suppose une simulation |
| ACAL1945 | Étape Toit guidée | 1) aucun panneau rendu ; 2) reviennent à l'étape Panneaux | DEMO | Calepinage avec panneaux |
| ACAL1959 | Cascade de pertes | 1) 10 étapes lisent la fiche Canadian (13 modules) et non la Jinko par défaut | DEMO-PARTIEL | Simulation ; deux modules au catalogue démo |
| ACAL1961 | API `validation` | 1) aucun « poste principal » si la chaîne produit plus que PVGIS | SPEC | Test/API sur chiffres PVGIS ; pas d'écran |
| ACAL1966 | Pan sans anneau posable | 1) « aucun anneau posable » avec la largeur du pan | DEMO | Pan étroit à tracer |
| ACAL1980 | Panneau d'étape, ton « À régler » | 1) « Zone 1 : le module « produit-… » ne figure plus dans le catalogue » | DEMO | Module retiré du catalogue démo |
| ACAL1982 | Atelier téléphone 390 × 664, étape Panneaux | 1) légende (196×86) et note « Imagerie satellite indisponible » ne couvrent pas le toit | POSTE | Preuve WebKit ; Chromium rejouable (DEMO-PARTIEL possible) |
| ACAL1552 | Bouton « Remplir » | 1) 42 modules sur toit plat 20×12 m, retrait 0,36 m | DEMO | Toit plat démo ; D-ACAL-251 corrige le texte |
| ACAL2056 | Ligne « Un seul chiffre de production » | 1) devis avec `DevisSignature` : informative, sans geste | DEMO-PARTIEL | Signature à créer ; production |
| ACAL2058 | Rapport d'étude PDF | 1) « Production la première année » FR et EN | DEMO-PARTIEL | PDF jouable ; la ligne de pose exige une simulation |
| ACAL2068 | Carte, zoom max | 1) toit 9×7 m fermé vers 31,6° N : ≥40 % de la largeur | DEMO | Géométrie, emplacement Marrakech |
| ACAL351 | Acceptation groupe ACAL P1.1→P9.3, S-A à S-H | 1) rejeu des scénarios, une spec Playwright par famille ; 2) trace consignée | SPEC | Acceptation par l'orchestrateur ; sous-items ERR-ACAL351 (versions fantômes) en test |
| ACAL490 | Acceptation du complément ACAL382-489 | 1) rejeu en direct | POSTE | Rejeu sur objets de prod (1742, 2039…) |
| ACAL1031 | Acceptation vague 2 complément | 1) rejeu en direct | POSTE | Idem |
| ACAL1254 | Acceptation recette 22/11 | 1) enregistrement couvre chaque id | POSTE | Idem |
| ACAL1327 | Acceptation « Fidélité aux maquettes » | 1) verdict FIDÈLE par écran | POSTE | Relecteur neuf |
| ACAL1449 | Acceptation lot A | 1) preuves ACAL1400-1448, relecteur | POSTE | Idem |
| ACAL1554 | Acceptation lot B | 1) parcours ACAL1500-1553 | POSTE | Idem |
| ACAL1673 | Acceptation lot C | 1) capture 1440×900, chiffre avant/après | POSTE | Chiffres de prod |
| ACAL1757 | Acceptation lot D | 1) parcours ACAL1700-1756 | POSTE | Idem |
| ACAL1841 | Acceptation lot E, 14 planches | 1) verdicts relecteur | POSTE | Relecteur neuf ; WebKit |
| ACAL1975 | Acceptation lot O | 1) enregistrement ; chiffres avant/après | POSTE | Lead 1742 etc. |
| ACAL2028 | Acceptation étape 5 « un seul moteur » | 1) trois états (sans devis, brouillon, envoyé) ; 2) à côté de la maquette | POSTE | Devis envoyé de prod |
| ACAL2029 | Acceptation étapes 6-7 | 1) même production sur 1742 (fiche, devis, atelier…) | POSTE | Lead 1742 et devis envoyé |
| ACAL2034 | Ombrage proche, ACAL1407 | 1) deux simulations avec obstacle, chiffres relevés | DEMO-PARTIEL | Obstacle jouable ; simulations exigent PVGIS |
| ACAL2035 | Rapport PDF à deux productions | 1) PDF lu ; 2) « productions égales ⇒ un seul chiffre » ; 3) clic « Réviser le devis » | DEMO-PARTIEL | Rejouable sur calepinage + devis démo ; simulations et deux productions à obtenir |
| ACAL2038 | Calepinage neuf, « Enregistrer » | 1) en-tête « Enregistré » à 3 s et 16 s ; 2) réouverture sans « Brouillon d'un autre poste » | DEMO | Calepinage neuf tracé à la main ; facture du lead démo ; doute : pose « tirée de la facture » suppose la conso |
| ACAL2052 | Copie d'un calepinage, onduleur désigné | 1) devis de la copie reprend l'onduleur s'il convient, sinon dit pourquoi | DEMO-PARTIEL | Copie + devis démo ; onduleur à désigner dans le catalogue démo |
| ACAL2053 | Aperçu du devis, onduleur hybride, lead sans batterie | 1) annonce du passage « avec batterie » avant « Générer » | DEMO-PARTIEL | Besoin d'un onduleur hybride au catalogue (doute) |
| ACAL1758 | `calepinage-perf.limite.json` | 1) fichier mesuré, lu par la spec | SPEC | `frontend/e2e/calepinage-perf.spec.js` ; mesure machine |
| ACAL1426 | `calepinage-visuel.spec.js` | 1) liste, atelier, production, documents en clair et sombre ; 2) 8 images | SPEC | Spec existe dans ce dépôt (listage de `frontend/e2e`) ; références à régénérer sur l'image CI |
| ACAL1346 | `calepinage_tactile.spec.js` | 1) 4 scénarios verts dont WebKit | SPEC | WebKit indisponible ici ⇒ le scénario WebKit est POSTE |

## 1. DEMO / DEMO-PARTIEL groupés par ÉCRAN, avec l'état de départ

- A. Liste `/calepinage` (+ `/calepinage/nouveau`) : 1825 (mesures), 1819 (Chromium). Départ : 3 à 5 calepinages dont un exemple ; taille 390×664 et 1440×900.
- B. Étape Toit guidée (atelier, `/calepinage/:id`) : 1293, 1707, 1735, 1945, 1966, 2068, 1808, 450, 1552. Départ : calepinage neuf sans panneau ; un toit 2 pans ; un toit plat 20×12 m ; un pan étroit ; ville Marrakech pour 2068 ; émulation tactile pour 1808.
- C. Panneaux/pose (Chromium, carte) : 1330, 1957, 1532, 1907, 1925, 1719, 1982 (version Chromium), 1620, 1641. Départ : calepinage avec 30 et 60 panneaux enregistrés, un obstacle de 3 m, un onduleur 20 kW ; devis démo lié pour 1957.
- D. Expert, onglets : 1665, 1620, 1646, 1633, 1815 (version Chromium). Départ : calepinage sans cible ; simulation faite (ou fichier météo) pour les onglets Production/Horizon.
- E. Électrique / Schéma : 1508, 1831, 1719, 1940. Départ : calepinage avec onduleur désigné ; un autre sans onduleur.
- F. Batterie / consommation : 1643, 1644, 1645, 1666, 1667, 1668, 1932. Départ : lead démo avec 12 factures ; catalogue avec 4 batteries (à vérifier) ; seuils veille 30 % / démarrage 20 %.
- G. Résultats guidé et Expert : 1608, 1630, 1631, 1634, 1638, 1650, 1652, 1655, 1657, 1914, 1933, 1934, 1939, 1959, 1674, 1629, 2034. Départ : calepinage SIMULÉ (PVGIS joignable ou réponses rejouées, ou fichier météo), réglages société remplis ; 1650 : réglages météo VIDES.
- H. Documents / rapport / devis : 1193, 1320, 1709, 2056, 2058, 1716, 2035, 2038, 2052, 2053. Départ : devis démo (brouillon, puis envoyé, puis signé) lié au calepinage ; onduleur hybride pour 2053 ; copie de calepinage pour 2052.
- I. Enregistrement / réouverture : 1661, 2038, 1330. Départ : calepinage enregistré.
- J. Réglages / liens : 1737, 1980. Départ : module retiré du catalogue pour 1980.
- K. Maquettes : 1825, 1828, 1831, 1293 (mesures seules ; verdict relecteur POSTE).

## 2. PVGIS et repli hors ligne (lu dans le code)

- `backend/django_core/apps/calepinage/services/pvgis_serie.py` docstring l.14-30 : « Aucun repli silencieux » ; injoignable ⇒ `PvgisIndisponible`, aucune production publiée. `_transport_urllib` l.467-480 ; `ClientPvgis._appeler` l.528-572 lève `PvgisIndisponible` (URLError, timeout, HTTP≠200, JSON invalide ; 529 rejoué). Les tests rejouent `tests/fixtures_pvgis/`.
- `services/simulation.py` l.947 `lire_serie_meteo` (fichier météo déposé) : repli utilisable ; l.961 et l.1072 `except (EntreeInvalide, PvgisIndisponible)` ; l.1034 mode `tmy` ; l.1680 `mode_meteo`. Modes : fichier / seriescalc / tmy. Un fichier illisible repart sur PVGIS (docstring l.940).
- Donc la simulation du calepinage n'a AUCUN repli hors ligne : sans Internet, refus nommé. Pistes : déposer un fichier météo (`services/meteo_fichier.py::lire_serie_meteo`, chaîne non vérifiée de bout en bout) ou injecter un client rejouant les fixtures (`semer_exemples_calepinage.py` l.52-53 `client_pvgis = None`, posé par les tests ; `_simuler` l.109).
- `views/horizon.py` l.29, 48, 89 : PVGIS indisponible ⇒ pas d'horizon.
- Repli gracieux EXISTANT seulement pour le moteur de devis : `apps/parametres/pvgis.py` l.10-12 et l.112 (`_manual_result`, `productible_manuel_kwh_kwc`), délai l.28 = 6 s. Ne sert pas au calepinage.
- Non vérifié : que l'Internet soit réellement bloqué, et que `seed_catalogue` fournisse module/onduleur exigés pour simuler.

## 3. Création d'un calepinage dans l'ERP

- Frontend : route `/calepinage/nouveau` (`frontend/src/features/calepinage/module.config.jsx` l.200-268) → `CalepinageNouveau.jsx` appelle `calepinageApi.calepinages.depuisModele(...)` (l.301, « une seule porte `depuis-modele` », ACAL183) puis `navigate('/calepinage/${id}')` (l.315) → `AtelierCalepinage` (`?mode=expert`, `?onglet=…`). Atelier devis : `frontend/src/pages/ventes/ToitureDesign.jsx` (`/ventes/devis/:id/design`).
- Specs : `frontend/e2e/calepinage-mesures-ecran.spec.js::calepinageParApi` (l.207-226) : POST `crm/leads/` (nom, ville Casablanca, facture_hiver 800) puis POST `calepinage/calepinages/` `{lead, titre}`, puis GET `design-context/` (amorce), optionnellement POST `layout/` avec `roof_layout_v2.schema.json` exemple (If-Match). `ouvrirAtelier(page, id, appareil)` l.232 ; `amorcerSession` l.227.
- `frontend/e2e/calepinage-parcours.spec.js` : `page.goto('/calepinage/nouveau')` (l.193, 284, 572, 700), `idDansUrl(url)` l.42, `ouvrirOngletRail` l.52. Helpers `frontend/e2e/helpers.js` : `ADMIN` (demo_admin / Demo@2026!), `uiLogin`, `createLead`, `generateAutoDevis`, `ouvertureGuideeCalepinage`, `executerDansDjango`.
- Modèles d'exemple : `manage.py semer_exemples_calepinage --societe <id> --apply` (3 modèles `exemple=True`, simule avec module et onduleur du catalogue).
