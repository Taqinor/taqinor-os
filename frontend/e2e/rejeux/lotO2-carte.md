# Lot O2 — carte des rejeux (ACAL1950 à ACAL1983 hors ACAL1975, acceptation ACAL1975)

Aucun nom de client, identifiant de connexion ni mot de passe dans ces fichiers. Le compte est celui que l'orchestrateur passe par `COMPTE` / `MOT_DE_PASSE` : le plan ne nomme aucun compte `rev_*` pour ces lignes. Tous les scripts sont en lecture seule, sauf `lotO2-geste-devis-2047` (crée un devis brouillon, listé en fin de run).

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

- ACAL1960 : l'état météo de la société se change à la main (pluriannuel puis année type) ; le script lit le réglage, ne le change jamais. Lancer le script 1 avec `ETAT_METEO=pluriannuel`, puis, si besoin, une seconde fois avec l'autre état.
- ACAL1959 : fournir `LID_ATTENDU` (valeur de LID de la fiche Canadian) ; sans elle, le verdict reste NON_PROUVE avec les valeurs lues.
- ACAL1962 et ACAL1970 : ouvrir puis ENREGISTRER à la main les calepinages concernés après le correctif, avant le lancement.
- ACAL1956 : le calepinage du lead 1742 est lu dans son état ; pour voir « avant » et « après » la simulation, simuler la pose à la main entre deux lancements (le script ne lance aucune simulation).
- ACAL1976 : un toast d'erreur doit être à l'écran au moment de la mesure (le script attend 6 s) ; en provoquer un à la main, sinon NON_PROUVE avec les décalages lus.
- ACAL1972 : retirer à la main le devis brouillon listé à la fin du script 8.
- ACAL1968 : « Démarrage rapide » est un réglage de société, jamais touché par un script.
- ACAL1975 (acceptation) : l'orchestrateur rejoue PA2.3 à PA2.5 et PA3 sur le lead 1742 avec ces scripts, puis `lot-O.md` et la spec des maquettes v2. Régénérer `frontend/e2e/calepinage-mesures-ecran.baseline.json` UNE fois est le geste de l'orchestrateur, pas de ce lot.

## Tâches cochées

| tâche | script | clause rejouée | dossier | statut |
|---|---|---|---|---|
| ACAL1950 | — | fonction `ventes/selectors_calepinage.py` (conception retenue) | lead 1742 | non automatisable : fonction Python sans route HTTP, à appeler par l'orchestrateur côté serveur |
| ACAL1953 | lotO2-lead1742 | journal de longueur de chaîne sans « contre 16 » | forme : calepinage du lead 1742 | automatisée |
| ACAL1954 | lotO2-lead1742 | même verdict de ratio à l'étape Électrique et dans « Prêt à envoyer ? » | forme : calepinage du lead 1742 | automatisée (repère incertain) |
| ACAL1955 | — | `relier_calepinages_devis_envoye` en liste | lead 1742 | non automatisable : commande de gestion, pas un écran ni une route |
| ACAL1956 | lotO2-lead1742 | Résultats : « Production retenue par le devis : N kWh par an » | forme : calepinage du lead 1742 | automatisée |
| ACAL1957 | — | plus de « cible vide » après « Générer le devis » | 2046 | écartée (rejouée deux fois : `docs/audits/acceptation/ACAL/2026-12-19-aafbccaf5.md`, relevés du rejeu 13, passages 25 et 26 ; à noter : cas 2263 et 2265 dans le plan, 2046 dans la clause) |
| ACAL1958 | lotO2-resultats-pied | bouton « Préparer les documents » 340 × 52 aux trois états | 2043, 2042, forme « complet » | automatisée |
| ACAL1959 | lotO2-lecture-2041-2039 | cascade : étape LID lue sur la fiche du module posé | 2039 | automatisée (conclut avec `LID_ATTENDU`) |
| ACAL1960 | lotO2-lecture-2041-2039 | heures écrêtées et hors réseau par an | 2041 | automatisée (`ETAT_METEO`) |
| ACAL1961 | lotO2-lecture-cas-forme | aucun poste principal si chaîne au-dessus de PVGIS | forme : chaîne au-dessus de PVGIS | automatisée |
| ACAL1962 | lotO2-lecture-cas-forme | pas de courbe de base de 24 zéros | forme : lead sans facture ni socle | automatisée |
| ACAL1963 | — | reprise après arrêt du worker | — | non automatisable : tuer le worker (le plan le dit non faisable sans docker) |
| ACAL1964 | lotO2-toit-documents | tableau par pan sans défilement horizontal | 2063 | automatisée (repère incertain) |
| ACAL1965 | lotO2-toit-documents | ombrière : « 1 surface » | forme : ombrière sur un pan | automatisée (repère incertain) |
| ACAL1966 | lotO2-toit-documents | note d'anneau vide : « aucun anneau posable », jamais « 0,00 m sur 0,00 m » | 2048 | automatisée (retrait 0,8 m à poser à la main si besoin) |
| ACAL1967 | — | `consommation-proposee` du lead 1742 et d'un résidentiel | lead 1742 | non automatisable : la route est un POST de lecture pure (`consommation/proposer/`, corps à source) et `api()` du socle est GET seul |
| ACAL1968 | — | « Pour un résultat complet » vide, société neuve | 1983 | non automatisable : « Démarrage rapide » est un réglage de société (geste manuel) |
| ACAL1969 | — | `import-layout/` `orientation_nord` 200, `autre` 400 | — | non automatisable : POST d'écriture, bloqué par le socle |
| ACAL1970 | lotO2-toit-documents | motif « pan orienté au nord » | forme : pan en pente orienté nord | capture à juger (la planche imprimée) |
| ACAL1971 | lotO2-toit-documents | « Régler » d'obstacle ouvre Toit avec l'obstacle choisi | forme : obstacle fautif | automatisée (obstacle choisi : à juger sur la capture) |
| ACAL1972 | lotO2-geste-devis-2047 | carte « Devis DEV-… créé » avec boîte non nulle | 2047 | automatisée (crée un brouillon) |
| ACAL1973 | lotO2-toit-documents | question d'arrêt rapide servie par l'évaluation | 1969 | automatisée (lue dans la réponse de l'écran, `evaluer-electrique`) |
| ACAL1974 | — | photo hors ligne gardée en file sur 502 ou 401 | — | non automatisable : demande un serveur qui répond 502 puis revient, sur téléphone |
| ACAL1976 | lotO2-atelier-2030 | toast hors du bouton d'étape, clair et sombre | 2030 | automatisée (toast à provoquer à la main) |
| ACAL1977 | lotO2-atelier-2030 | fond de carte nuit au thème sombre | 2030 | automatisée |
| ACAL1978 | lotO2-atelier-2030 | « Montrer au client » 1440 × 900, « Retour à l'atelier » | 2030 | capture à juger (mise en page ; le libellé est lu) |
| ACAL1979 | lotO2-atelier-2030-tablette | panneau flottant à droite (344 × 712), légende et soleil en bas | 2030 | automatisée (repère incertain) |
| ACAL1980 | lotO2-atelier-2030 | message « ne figure plus dans le catalogue » dans le panneau Électrique | 2030 | automatisée |
| ACAL1981 | lotO2-atelier-2030 | pas de dégradé de légende tant que rien n'est teinté | 2030 | automatisée (repère incertain) |
| ACAL1983 | lotO2-toit-documents | bouton « Compléter la fiche du module » | forme : fiche module incomplète | automatisée |

Bilan : 30 tâches cochées ; 1 écartée (ACAL1957) ; 20 automatisées ; 2 à juger sur capture (ACAL1970, ACAL1978) ; 7 non automatisables (ACAL1950, 1955, 1963, 1967, 1968, 1969, 1974).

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
