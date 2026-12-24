# Lot 3 — rapport du lot `aujourdhui` (écran « Aujourd'hui », 1440×900)

Branche `lane/l5ch3-aujourdhui`, partie de `origin/dev-l5-chantiers-lot3` (3449a0eb). Fichiers touchés : `AujourdhuiChantiers.jsx`, son test `AujourdhuiChantiers.test.jsx`, `64-aujourdhui.css`. `MeteoTerrainCard.jsx` : lu, non modifié (c'est la météo du technicien sur « Ma journée », sans rapport avec la météo à risque du bureau). Aucun fichier partagé touché. Aucun fichier Python.

Contrôles finaux (lancés) : `npx vitest run src/features/installations/ecrans/AujourdhuiChantiers.test.jsx` → 1 fichier, 25 tests passés (16 avant le lot) ; `npx eslint` sur les trois fichiers → sortie 0, aucune ligne ; `python scripts/check_ownership.py` → OK. `check_forme_code.py --base origin/main` : NON lancé utilement (« clone superficiel : garde inopérante ») ; les deux fichiers font 369 et 277 lignes.

| Écart | Sort | Commit | Preuve |
|---|---|---|---|
| 1 — panneaux du bas arrêtés à y=800 | fermé | 49baeeb0 | règle `.ch-coque[data-cadre='plein'] .ch-auj { min-height: calc(100vh - 104px) }` ; test rouge sans la règle, vert avec |
| 2 — « Voir le planning » bleu nuit | fermé | 85e56acc | `color: var(--ch-lien)` (le jeton existait déjà), couleur du texte au survol ; test rouge puis vert |
| 3 — « Nouveau chantier » absent | GARDÉ | — | D-CHL5-12 : n'est pas affiché |
| 4 — pas de météo, « 0 équipe sortie » | donnée / contrat | a2b68780, 1adb4cd9 | voir « Temps B » |
| 5 (vu en plus) — boutons « Commander les manques », « Fixer la réception », « Donner des nouvelles », « Ouvrir le planning » en graisse 400 au lieu de 600 | fermé | ca3fb92f, 4d46469d | le raccourci `font: 600 14px/1.2 inherit` est invalide, le navigateur l'ignorait ; test rouge sur l'ancienne feuille, vert sur la nouvelle |
| 6 (vu en plus) — largeurs 516 / 441 / 327 et bloc navy 496, contre 500 / 484 / 300 et 500 | fermé | 847f80bf | parts flex recalculées hors marges intérieures ; test rouge puis vert |
| 7 (vu en plus) — équipe « En route » avec barre vide et trois « à renseigner », absents de la maquette (carte Youssef) | fermé | 122f64bc | ni barre ni compteurs tant que l'équipe n'est pas arrivée ET que rien n'est mesuré ; équipe sur site ou rentrée : inchangé (lot 2) ; test rouge puis vert |

Faute à signaler : ca3fb92f a été poussé avec son test rouge (expression trop large) ; corrigé au commit suivant 4d46469d.

Temps B — contrat lu sur `origin/lane/l5ch3-srv-syntheses`, commit 5a4f14dc61 (`chantiers_aujourdhui.json`) : il est ADDITIF. ACHT1900 : `equipes_sorties.detail[].statut/motif/jusquau` inchangés → déjà affichés (carte « Équipes sorties » et carte en pointillés) ; la ligne « Équipe Youssef en congé » arrive dans `jours[].lignes[]`, déjà rendue. ACHT1901 : `meteo_a_risque[].texte` affiché tel quel ; seule clé nouvelle lue : `causes` (un risque de vent seul porte un pictogramme de vent, 1adb4cd9). ACHT1904 : ligne `client_sans_nouvelle` + « Donner des nouvelles » vers la fiche, déjà rendus. Trois tests verrouillent ces affichages (a2b68780). Non lus : `synthese.positions`, `synthese.clients_sans_nouvelle`, `nature` (aucun élément de la maquette de cet écran ne les demande). L'exemple du contrat de MA branche n'a pas encore ces clés : le test de `causes` construit la forme lue sur la branche serveur.

Lecteurs trouvés (grep `ch-auj`, `VueAujourdhui`, `AujourdhuiChantiers`, `MeteoTerrainCard`) : `module.config.jsx` (route), `61-coque.css` (deux règles sur `.ch-auj__recherche` / `.ch-auj__touche` sous 768 px, non concernées), `MaJourneePage.jsx` (lit `MeteoTerrainCard`, non modifié). Aucune spec e2e ne lit ces classes.

À juger à l'écran (pile réelle) : les sept points ci-dessus. Mesure faite ici SANS serveur (rendu de l'exemple du contrat dans une page statique, 1440×900, avec les trois feuilles) : panneaux en y=280, hauteur 604, bas à 884, largeurs 500 / 484 / 300 ; lien rgb(31,79,216) ; boutons 600 14 px. Ce n'est pas la pile : l'en-tête et le rail y étaient des boîtes vides.

Pas fait, et pourquoi : (a) texte de la recherche « Chantier, équipe, ville ou référence » au lieu de « Client, ville, référence ou numéro de série » : laissé, la recherche par numéro de série n'est pas servie (lot 2) et le bandeau relève d'ACHT1525 (lot transverse) ; la touche « Ctrl K » a encore un filet que la maquette n'a pas, même raison. (b) « 1 en retard » est orangé, la maquette est corail rgb(242,107,91) ; le point ambre est rgb(226,181,74), la maquette rgb(201,154,43) : aucun jeton `--ch-*` clair pour ces deux teintes, `60-jetons-v2.css` n'est pas à moi. (c) « Voir le planning » garde une hauteur de 44 px (cible tactile), la carte en pointillés fait 88 px contre 86.
