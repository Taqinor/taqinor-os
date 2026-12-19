# Lot O2 — carte des rejeux (ACAL1950 à ACAL1983 hors ACAL1975, acceptation ACAL1975)

Aucun nom de client, identifiant de connexion ni mot de passe dans ces fichiers. Le compte est celui que l'orchestrateur passe par `COMPTE` / `MOT_DE_PASSE` : le plan ne nomme aucun compte `rev_*` pour ces lignes. Tous les scripts sont en lecture seule, sauf `lotO2-geste-devis-2047` (crée un devis brouillon, listé en fin de run, sous `ecriture` : `SANS_ECRITURE=1` l'emporte). Reprise REJEUX 50 : aucun `waitForTimeout`, aucun `page.request.post|put|patch`.

## Scripts (ordre de lancement recommandé)

| # | script | taille | cas (défaut du plan, sinon forme) | durée estimée | preuves |
|---|---|---|---|---|---|
| 1 | `lotO2-lecture-2041-2039.mjs` | bureau (sans écran) | `CALEPINAGE_PLURIANNUEL`=2041, `CALEPINAGE_FICHE_POSEE`=2039 | 1 min | ACAL1960, ACAL1959 |
| 2 | `lotO2-lecture-cas-forme.mjs` | bureau (sans écran) | `CALEPINAGE_CHAINE_PVGIS`, `CALEPINAGE_SANS_FACTURE` (pas de défaut) | 1 min | ACAL1961, ACAL1962 |
| 3 | `lotO2-lead1742.mjs` | bureau 1440 × 900 | `CALEPINAGE_LEAD1742` : calepinage relié au lead 1742 (devis envoyé), pas de défaut car le plan nomme un LEAD | 2 min | ACAL1953, ACAL1954, ACAL1956 |
| 4 | `lotO2-resultats-pied.mjs` | bureau 1440 × 900 | `CALEPINAGE_RESULTAT_INCOMPLET`=2043, `CALEPINAGE_AVANT_SIMULATION`=2042, `CALEPINAGE_RESULTAT_COMPLET` (pas de défaut) | 2 min | ACAL1958 × 3 |
| 5 | `lotO2-atelier-2030.mjs` | bureau 1440 × 900, clair puis sombre | `CALEPINAGE_2030`=2030 | 4 min | ACAL1976 × 2, ACAL1981, ACAL1980, ACAL1978, ACAL1977 |
| 6 | `lotO2-atelier-2030-tablette.mjs` | 1180 × 820 tactile | `CALEPINAGE_2030`=2030 | 1 min | ACAL1979 |
| 7 | `lotO2-toit-documents.mjs` | bureau 1440 × 900 | 2063, 2048, 1969 (défauts) ; `CALEPINAGE_OMBRIERE`, `_PAN_NORD`, `_OBSTACLE_FAUTIF`, `_FICHE_INCOMPLETE` (formes, voir plus bas) | 6 min | ACAL1964, 1966, 1970, 1973, 1965, 1983, 1971 |
| 8 | `lotO2-geste-devis-2047.mjs` | bureau 1440 × 900 | `CALEPINAGE_2047`=2047, SANS devis lié | 2 min | ACAL1972 (crée un brouillon) |

`lotO2-outils.mjs` : utilitaires locaux (rectangles, clés JSON, luminance, thème du navigateur de rejeu), ni `_commun.mjs` ni `README.md` ne sont modifiés. Total : 8 scripts, 25 preuves, environ 19 minutes pour un passage.

Formes de cas à fournir (pas de numéro dans le plan) :
- `CALEPINAGE_LEAD1742` : le calepinage relié au lead 1742 (devis envoyé, option « sans » recommandée, 35 panneaux). Le plan dit « lead 1742 » et l'acceptation « calepinage re-lié » : l'identifiant du calepinage est à lire sur la pile.
- `CALEPINAGE_CHAINE_PVGIS` : simulé, chaîne qui produit PLUS que PVGIS (écart positif hors tolérance).
- `CALEPINAGE_SANS_FACTURE` : lead sans facture ni socle, ENREGISTRÉ depuis l'écran après ACAL1962 (geste manuel).
- `CALEPINAGE_RESULTAT_COMPLET` : un résultat complet (simulé, rien d'omis).
- `CALEPINAGE_OMBRIERE` : un pan, une ombrière tracée et enregistrée comme surface, devis non nécessaire.
- `CALEPINAGE_PAN_NORD` : un pan en pente (22°) orienté au nord sans module, enregistré après ACAL1970.
- `CALEPINAGE_OBSTACLE_FAUTIF` : un contrôle d'obstacle « à régler » dans « Prêt à envoyer ? ».
- `CALEPINAGE_FICHE_INCOMPLETE` : module dont la fiche est incomplète (Vmp absent).

## Gestes manuels de l'orchestrateur entre deux lancements

- ACAL1960 : l'état météo de la société est un réglage de société (non fabricable) ; le script lit le réglage, ne le change jamais, et reste NON_PROUVE sans `ETAT_METEO=pluriannuel`.
- ACAL1959 : fournir `LID_ATTENDU` (valeur de LID de la fiche Canadian) ; sans elle, le verdict reste NON_PROUVE avec les valeurs lues.
- ACAL1962 et ACAL1970 : ouvrir puis ENREGISTRER à la main les calepinages concernés après le correctif, avant le lancement.
- ACAL1956 : le calepinage du lead 1742 est lu dans son état ; pour voir « avant » et « après » la simulation, simuler la pose à la main entre deux lancements (le script ne lance aucune simulation).
- ACAL1976 : aucun geste en lecture seule ne provoque de toast d'erreur : à rejouer à la main, le script reste NON_PROUVE avec les décalages lus.
- ACAL1972 : retirer à la main le devis brouillon listé à la fin du script 8.
- ACAL1968 : « Démarrage rapide » est un réglage de société, jamais touché par un script.
- ACAL1975 (acceptation) : l'orchestrateur rejoue PA2.3 à PA2.5 et PA3 sur le lead 1742 avec ces scripts, puis `lot-O.md` et la spec des maquettes v2. Régénérer `frontend/e2e/calepinage-mesures-ecran.baseline.json` UNE fois est le geste de l'orchestrateur, pas de ce lot.

## Tâches cochées

| tâche | script | clause rejouée | dossier | statut |
|---|---|---|---|---|
| ACAL1950 | — | fonction `ventes/selectors_calepinage.py` (conception retenue) | lead 1742 | non automatisable : fonction Python sans route HTTP ; test : frontend/src/features/calepinage/electrique/MaterielElectrique.test.jsx::« ACAL1950 — le bloc « repris du devis » décrit le même devis que la conception retenue… » |
| ACAL1953 | lotO2-lead1742 | journal de longueur de chaîne sans « contre 16 » | clé `calepinage_lead_1742_devis_envoye` | automatisée (NON_PROUVE « donnée absente » sans la clé) ; test : backend/django_core/apps/calepinage/tests/test_acal_materiel_electrique.py::test_acal1953_calcul_egal_aucun_ecart_different_dit_sans_devis_aucun_16 |
| ACAL1954 | lotO2-lead1742 | même verdict de ratio à l'étape Électrique et dans « Prêt à envoyer ? » | clé `calepinage_lead_1742_devis_envoye` | automatisée (repère incertain ; NON_PROUVE si aucun ratio n'est dit ou sans la clé) ; test : AUCUN TROUVÉ de nom exact |
| ACAL1955 | — | `relier_calepinages_devis_envoye` en liste | lead 1742 | non automatisable : commande de gestion ; test : AUCUN TROUVÉ |
| ACAL1956 | lotO2-lead1742 | Résultats : « Production retenue par le devis : N kWh par an » | clé `calepinage_lead_1742_devis_envoye` | automatisée (NON_PROUVE sans la clé) ; test : frontend/src/features/calepinage/atelier/coque/etapes/EtapeResultats.test.jsx::« Étape Résultats — production retenue par le devis (ACAL1956) » |
| ACAL1957 | — | plus de « cible vide » après « Générer le devis » | 2046 | écartée (rejouée deux fois : `docs/audits/acceptation/ACAL/2026-12-19-aafbccaf5.md`, relevés du rejeu 13, passages 25 et 26 ; à noter : cas 2263 et 2265 dans le plan, 2046 dans la clause) |
| ACAL1958 | lotO2-resultats-pied | bouton « Préparer les documents » 340 × 52 aux trois états | 2043, 2042, clé `resultat_complet` (défaut 2156) | automatisée ; l'état complet mesure 330 × 104 au lieu de 340 × 52 : FAIL conservé, non masqué (défaut du produit probable) |
| ACAL1959 | lotO2-lecture-2041-2039 | cascade : étape LID lue sur la fiche du module posé | clé `deux_modules_simule` (défaut 2039) | automatisée (compare la techno lue à la fiche stock du module posé ; NON_PROUVE si la fiche n'est pas lisible ; `LID_ATTENDU` l'emporte) ; test : backend/django_core/apps/calepinage/tests/test_calx166_lid.py::ModulePoseTest::test_la_lid_du_module_pose_est_appliquee |
| ACAL1960 | lotO2-lecture-2041-2039 | heures écrêtées et hors réseau par an | clé `pluriannuel_ecretage_hors_reseau` (défaut 2041) | NON_PROUVE sans l'état météo pluriannuel (réglage de société, non fabricable) ; test : AUCUN TROUVÉ |
| ACAL1961 | lotO2-lecture-cas-forme | aucun poste principal si chaîne au-dessus de PVGIS | clé `chaine_au_dessus_pvgis` | automatisée (NON_PROUVE « donnée absente » sans la clé) |
| ACAL1962 | lotO2-lecture-cas-forme | pas de courbe de base de 24 zéros | clé `lead_sans_facture_ni_socle` | automatisée (NON_PROUVE « donnée absente » sans la clé) |
| ACAL1963 | — | reprise après arrêt du worker | — | non automatisable : arrêt d'un service ; test : AUCUN TROUVÉ |
| ACAL1964 | lotO2-toit-documents | tableau par pan sans défilement horizontal | clé `tableau_par_pan` (défaut 2063) | automatisée (repère incertain) |
| ACAL1965 | lotO2-toit-documents | ombrière : « 1 surface » | clé `pan_avec_ombriere` (défaut 1965) | automatisée (lit `surfaces_chiffrables` servi ; NON_PROUVE « donnée absente » sans le dossier) |
| ACAL1966 | lotO2-toit-documents | note d'anneau vide : « aucun anneau posable », jamais « 0,00 m sur 0,00 m » | clé `pan_anneau_vide` (défaut 2048) | automatisée (script corrigé : phrase réelle « le retrait de rive (X m de chaque côté) ne laisse aucune surface posable sur ce pan de W m de large ») ; test : apps/web/src/scripts/roofPro11/motifPanVide.test.ts::« ACAL1966 — pan vide, anneau posable et retraits d'arête » |
| ACAL1967 | — | `consommation-proposee` du lead 1742 et d'un résidentiel | lead 1742 | non automatisable : POST de lecture pure, `api()` du socle est GET seul ; test : AUCUN TROUVÉ |
| ACAL1968 | — | « Pour un résultat complet » vide, société neuve | 1983 | non automatisable : réglage de société, non fabricable ; test : frontend/src/features/calepinage/production/BandeauProvenanceProduction.test.jsx::« ACAL1968 — la mention annonce N pertes, la liste dit QUELLES sont celles du socle… » |
| ACAL1969 | — | `import-layout/` `orientation_nord` 200, `autre` 400 | — | non automatisable : route sans écran ; test : apps/web/src/scripts/roofPro11/optimizer.test.ts::« ACAL1970 — motif orientation_nord du toit en pente » (le contrat ACAL1969 y est cité) |
| ACAL1970 | lotO2-toit-documents | motif « pan orienté au nord » | clé `pan_nord` (défaut 1970) | capture à juger (la planche imprimée) ; le script lit la phrase « Aucun module : pan en pente (N°) orienté au nord (azimut A°) » ; test : apps/web/src/scripts/roofPro11/optimizer.test.ts::« ACAL1970 — motif orientation_nord du toit en pente » |
| ACAL1971 | lotO2-toit-documents | « Régler » d'obstacle ouvre Toit avec l'obstacle choisi | clé `obstacle_fautif` (défaut 1971) | automatisée (obstacle choisi : à juger sur la capture) |
| ACAL1972 | lotO2-geste-devis-2047 | carte « Devis DEV-… créé » avec boîte non nulle | clé `calepinage_sans_devis_lie` (défaut 2047) | automatisée sous `ecriture` (crée un brouillon) ; attend la réponse réseau puis 30 s la carte ; si la réponse est arrivée et que la carte manque : FAIL, défaut produit possible (bouton figé « Génération du devis… »), non masqué ; test : AUCUN TROUVÉ |
| ACAL1973 | lotO2-toit-documents | question d'arrêt rapide servie par l'évaluation | 1969 | automatisée (lue dans la réponse de l'écran, `evaluer-electrique`) |
| ACAL1974 | — | photo hors ligne gardée en file sur 502 ou 401 | — | non automatisable : serveur qui répond 502 puis revient ; test : frontend/src/features/calepinage/releve/ReleveVisite.test.jsx::« ACAL1974 — une photo hors ligne n’est jamais « refusée » sur une réponse passagère du serveur » |
| ACAL1976 | lotO2-atelier-2030 | toast hors du bouton d'étape, clair et sombre | 2030 | NON_PROUVE (aucun geste en lecture seule ne provoque de toast ; à rejouer à la main) ; test : AUCUN TROUVÉ |
| ACAL1977 | lotO2-atelier-2030 | fond de carte nuit au thème sombre | 2030 | automatisée |
| ACAL1978 | lotO2-atelier-2030 | « Montrer au client » 1440 × 900, « Retour à l'atelier » | 2030 | capture à juger (mise en page) ; script corrigé : le produit écrit « Retour à l’atelier » (apostrophe typographique), gabarit `/Retour à l[’']atelier/`, le script ne clique jamais « Copier le lien » ; test : AUCUN TROUVÉ |
| ACAL1979 | lotO2-atelier-2030-tablette | panneau flottant à droite (344 × 712), légende et soleil en bas | 2030 | automatisée (repère incertain) |
| ACAL1980 | lotO2-atelier-2030 | message « ne figure plus dans le catalogue » dans le panneau Électrique | clé `module_hors_catalogue` (sans défaut : 2030 a une fiche complète) | automatisée (NON_PROUVE « donnée absente » sans la clé) ; test : AUCUN TROUVÉ |
| ACAL1981 | lotO2-atelier-2030 | pas de dégradé de légende tant que rien n'est teinté | 2030 | automatisée (attend jusqu'à 20 s `.cal-pan-legende` ; repère incertain) ; test : AUCUN TROUVÉ |
| ACAL1983 | lotO2-toit-documents | bouton « Compléter la fiche du module » | clé `fiche_module_incomplete` (défaut 1983) | automatisée (fiche complète : NON_PROUVE « donnée absente » ; bouton absent sur fiche incomplète : FAIL) |

Bilan : 30 tâches cochées ; 1 écartée (ACAL1957) ; 7 non automatisables (ACAL1950, 1955, 1963, 1967, 1968, 1969, 1974) ; 2 à juger sur capture (ACAL1970, ACAL1978) ; ACAL1960 et ACAL1976 NON_PROUVE (réglage de société, geste non provocable) ; les autres sont automatisées, NON_PROUVE « donnée absente » tant que le dossier à fabriquer manque.

## Repères incertains (à vérifier au premier passage)

- `#rp9-studio-inspecteur` (panneau d'étape) : lu dans le CSS et le code de la coque, jamais vérifié sur la pile.
- `[data-testid="cal-pret-a-envoyer"]` à l'étape Électrique : la section existe dans le code (`PretAEnvoyer.jsx`) ; sa forme courte (`GroupesPretAEnvoyer`) peut porter un autre repère.
- Tableau par pan (ACAL1964) : cherché par la balise `<table>` dans le panneau, aucun `data-testid` trouvé.
- Soleil (ACAL1979) : `[data-testid*="soleil"]`, non confirmé ; sans lui la ligne le dit et juge la légende seule.
- Surfaces du devis (ACAL1965) : `[data-testid="cal-devis-surfaces"] summary`, repli sur le texte de l'atelier.
- Hors du socle : le plan cite `GET evaluation-electrique/` (ACAL1973, ACAL1954) ; le code sert `POST evaluer-electrique/`. Le script lit la réponse que l'écran lui-même demande, il n'appelle pas la route.
- Libellé « Simuler la pose » (ACAL1956) : absent du code lu ; le script ne simule rien et lit la zone `[data-zone="production-devis"]`.

## Ce que le socle ne fournit pas

Un POST de lecture pure (utile à ACAL1967), un réglage de thème du navigateur (ajouté dans `lotO2-outils.mjs`), et un `dossier()` qui sort si une variable manque : les scripts sont donc découpés par jeu de cas pour qu'un cas manquant ne bloque pas les autres.

## Dossiers à fabriquer

Forme exacte demandée, clé par clé (snake_case). Pour chaque clé sans défaut, le script dit NON_PROUVE « donnée absente » tant que la variable manque.

- `calepinage_lead_1742_devis_envoye` (variable CALEPINAGE_LEAD1742, sans défaut) : calepinage lié au lead 1742, dont le devis est ENVOYÉ, un onduleur désigné, résultat déjà calculé (ACAL1953, 1954, 1956).
- `resultat_complet` (variable CALEPINAGE_RESULTAT_COMPLET, défaut 2156) : calepinage simulé, résultat complet, rien d'omis (ACAL1958).
- `pluriannuel_ecretage_hors_reseau` (défaut 2041) : calepinage hors réseau simulé avec écrêtage ; lisible seulement sous météo pluriannuelle (ACAL1960, non fabricable : réglage de société).
- `deux_modules_simule` (défaut 2039) : calepinage simulé dont les modules posés viennent de deux fiches du catalogue (ACAL1959).
- `chaine_au_dessus_pvgis` (variable CALEPINAGE_CHAINE_PVGIS, sans défaut) : calepinage simulé dont la chaîne produit PLUS que PVGIS, écart positif hors tolérance (ACAL1961).
- `lead_sans_facture_ni_socle` (variable CALEPINAGE_SANS_FACTURE, sans défaut) : calepinage dont le lead n'a ni facture ni socle de consommation, enregistré depuis l'écran après ACAL1962 (ACAL1962).
- `tableau_par_pan` (défaut 2063) : calepinage à plusieurs pans, tableau par pan affiché (ACAL1964).
- `pan_anneau_vide` (défaut 2048) : calepinage dont un pan, par ses retraits de rive, n'a plus d'anneau posable (ACAL1966).
- `decisions_arret_rapide` (défaut 1969) : calepinage électrique servant une question d'arrêt rapide (ACAL1973).
- `pan_avec_ombriere` (défaut 1965) : un pan portant une ombrière tracée et enregistrée comme surface, devis non nécessaire ; le dossier 1941 a un champ au sol et une ombrière séparés, aucun sur un pan, donc à fabriquer (ACAL1965).
- `pan_nord` (défaut 1970) : un pan en pente (22°) orienté au nord sans module, enregistré après ACAL1970 (ACAL1970).
- `obstacle_fautif` (défaut 1971) : un contrôle d'obstacle « à régler » dans « Prêt à envoyer ? » (ACAL1971).
- `fiche_module_incomplete` (défaut 1983) : module posé dont la fiche est incomplète (Vmp absent) ; le dossier 2291 a une fiche complète, donc à fabriquer (ACAL1983).
- `calepinage_sans_devis_lie` (variable CALEPINAGE_2047, défaut 2047) : calepinage SANS devis lié, de taille chiffrable ; le geste crée un devis brouillon (ACAL1972).
- `atelier_2030` (variable CALEPINAGE_2030, défaut 2030) : calepinage de l'atelier 2030, fiche de module complète (ACAL1976 à 1981).
- `module_hors_catalogue` (variable CALEPINAGE_MODULE_HORS_CATALOGUE, sans défaut) : calepinage dont le module posé ne figure plus au catalogue ; 2030 a une fiche complète (ACAL1980).

Non fabricables : ACAL1960 (état météo pluriannuel, réglage de société) ; ACAL1968 (« Démarrage rapide », réglage de société).

## Non vérifié

- Aucun script n'a été joué sur une pile : toutes les corrections viennent de la lecture du code.
- ACAL1959 : la forme de la réponse `/api/django/stock/produits/<id>/` n'est pas vérifiée ; si elle n'est pas lisible, le verdict est NON_PROUVE.
- ACAL1972 : si la carte « Devis créé » manque après la réponse, le script conclut FAIL ; c'est peut-être un défaut du produit, non masqué, non vérifié.
- ACAL1958 : le FAIL de l'état complet (330 × 104 au lieu de 340 × 52) est conservé tel quel.
- ACAL1976 : aucun toast provocable en lecture seule, aucune source de toast trouvée dans l'atelier ; à jouer à la main.
- ACAL1970, 1978 : captures à juger par un relecteur ; ACAL1979 (soleil) et ACAL1981 : repères non confirmés.
- Hors fichiers : `ecrireApi` de `_commun.mjs` n'accepte pas d'en-têtes (utile à ACAL1927, lot O1).
