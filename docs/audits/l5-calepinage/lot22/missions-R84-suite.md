# Missions de rejeu en direct : R84 à R91 (tâches RETENUES par les verdicts R40 à R82, à rejouer sur la pile serveant le code corrigé)

RAPPELS : ceux de `missions-R40-suite.md` (en tête), sans changement, et les règles de pile de `missions-R72-suite.md`. En bref : pile de revue seulement, reconstruite avant de rejouer ; écritures au catalogue et aux réglages société permises (D-ACAL-182 : lire la valeur d'avant, la copier dans la trace, la remettre à l'identique, le redire) ; D-ACAL-183 : une clause impossible à l'écran est couverte par un test nommé (fichier::nom) ; JAMAIS d'envoi de devis ; travaille sur TES objets (lead « Preuve-<mission> », copie par `POST calepinages/<id>/dupliquer/`) ; aucun montant, nom de client ni adresse dans les écrits.

Règles de pile propres à cette suite :
1. La « simulation » est permise, UN SEUL relecteur à la fois (environ 2 min). Enregistrer un calepinage lance une simulation serveur automatique (note de R74) : toute mission qui enregistre compte comme SIMULE. Missions SIMULE : R85, R86, R87, R88 (en partie), R90, plus R78, R79 et R80 de `missions-R72-suite.md`.
2. Un SEUL relecteur écrit le CATALOGUE à la fois : R90 (et R79 de la suite R72, qui l'écrit aussi : ne pas les jouer en même temps).
3. Un SEUL relecteur écrit les RÉGLAGES société à la fois : R91 (et R83 de la suite R72 : pas en même temps).
4. Pile : à `8c0964867` aujourd'hui. Une tâche marquée « TÊTE » dépend d'un commit postérieur à `8c0964867` (`git merge-base --is-ancestor <sha> 8c0964867; echo $?` donne 1) : elle exige la pile rebâtie sur la tête de `dev-lot22`. Les SHA sans mention « TÊTE » donnent 0 (ancêtres de `8c0964867`) : vérifié par recoupement avec `git rev-list 8c0964867 --not origin/main`.
5. Les missions R78, R79 et R80 de `missions-R72-suite.md` n'ont AUCUNE trace dans `docs/audits/acceptation/ACAL/traces/2026-12-05/` (vérifié : `preuves-R72` à `R77` et `R81` à `R83` existent ; `preuves-R78`, `R79`, `R80` n'existent pas ; le dossier `2026-12-06` n'existe pas) : voir la section « Missions de la suite R72 sans trace » plus bas.

Sortie : `docs/audits/acceptation/ACAL/traces/2026-12-06/preuves-<R>.md`, verdicts PROUVEE / DEFAUT / PERIMEE / NON-JOUEE, clause par clause.

Format : `FAIRE` = les gestes (repris mot pour mot des verdicts `verdicts-R*.md` et des missions déjà écrites ; « Geste à préciser » = le geste manque dans les sources, la raison est dite), `VOIR` = la clause du plan qui reste à prouver. Sur chaque tâche : « Reste » = la clause que le verdict a laissée sans preuve.

Vérifié par `grep -n -E "^- \[x\] ACAL<n> " docs/plans/PLAN_AUDIT_CALEPINAGE.md` : aucune des tâches ci-dessous n'est cochée (toutes `[ ]` ou `[BLOCKED: …]`). Les tâches dont le verdict est « COCHABLES: » (en attente du seul geste de l'orchestrateur) sont sorties.

Sources : `verdicts-R40-R43.md`, `verdicts-R41-R83.md`, `verdicts-R42-R48-R61.md`, `verdicts-R44.md`, `verdicts-R51.md`, `verdicts-R52.md`, `verdicts-R56.md`, `verdicts-R58.md`, `verdicts-R59.md`, `verdicts-R60.md`, `verdicts-R62.md`, `verdicts-R64.md`, `verdicts-R66p.md`, `verdicts-R67.md`, `verdicts-R68.md`, `verdicts-R69.md`, `verdicts-R70.md`, `verdicts-R72.md` à `R77.md`, `verdicts-R81.md`, `verdicts-R82.md`, `missions-R40-suite.md`, `missions-R72-suite.md`.

---

### R84 : Toit — recadrage, boussole, plan importé, ombre, obstacles (aucune écriture, pas de simulation)

Montages : Expert > Toit (étape Toit en Guidé pour ACAL1904), calepinage d'essai sur une copie, 1440 × 900 clair puis sombre quand dit. Lecture seule du catalogue et des réglages.

- ACAL1422 — Vue Plan gardée et toit cadré après « Terminer le tracé » et « Créer le toit ». Correction : `2fac176f4` (le double-clic recadre comme « Terminer le tracé »).
  FAIRE : calepinage neuf, tracé de 9 × 7 zoomé à environ 450 px ; double-clic, puis bouton, puis « Créer le toit » ; glisser un coin ; capture à côté de la maquette `Main.dc.html`.
  VOIR : le toit occupe au moins 40 % de la carte dans les trois cas, vue Plan gardée. Reste : le verdict R73 notait en plus un cadrage sur tout le conteneur, panneau droit et rail non retranchés (`apps/web/src/scripts/roofPro11/vueFermetureToit.ts::cibleFermetureToit`, aucun commit du lot) : le dire s'il se voit.
- ACAL1904 — La carte d'adresse ne cache plus le zoom ni la boussole. Correction : `4e2902b6c` (la boussole est un bouton hors de la carte : remet le nord, ne pose plus de point).
  FAIRE : calepinage neuf d'un lead sans toit, 1440 × 900 : cliquer « + », poser trois points, cliquer la boussole ; puis, SI une clé de carte valide existe sur la pile, géocoder une adresse et mesurer la carte.
  VOIR : le « + » et la boussole cliquables, le clic de tracé arrive à la carte. Reste : la clause « adresse posée » (le géocodage répondait 403, « Recherche indisponible ») : NON-JOUEE sans clé, à dire.
- ACAL1410 — Champ d'adresse en Guidé tant qu'aucun toit n'est tracé. Correction : `55dcc5b92`.
  FAIRE : pile AVEC une vraie clé de géocodeur (sinon NON-JOUEE) ; Guidé, calepinage neuf, VIDER le champ puis « Agadir » + Localiser ; capture à côté de `maquettes-v2/Main.dc.html`.
  VOIR : le champ mesure 44 px de haut, « Agadir » centre la carte. Reste : « Agadir » n'avait pas centré (saisie envoyée « CasablancaAgadir »), capture côte à côte absente.
- ACAL1443 — Champs de saisie de la date de la photo et du plan importé visibles.
  FAIRE : sur un calepinage jetable, rattacher le plan (« Proposer ce contour » puis enregistrer), ouvrir « Caler le plan importé », capturer les champs en clair et en sombre (bordure, fond, 44 px).
  VOIR : bordure et fond comme le champ Adresse, sélecteur de fichier en français. Reste : les champs de calage du plan importé n'avaient jamais été vus ; jumeau `frontend/src/features/calepinage/PhotoSiteCalage.jsx` (l.599, `<input type="file" className="mt-1 block">` natif) : voir « Défauts réels ».
- ACAL500 — Genre « poteau » : l'ombrage annuel baisse.
  FAIRE : même pan, même poteau (8 m de haut, 0,3 m de diamètre, avec provenance) ; choisir « Année entière » dans le sélecteur de mois (`shadingUi.ts::ensureHeatmapMonthPicker`) et lire l'ombrage ; recharger.
  VOIR : l'ombrage annuel baisse avec le poteau, il revient au rechargement. Reste : le script avait fixé le mois sur décembre.
- ACAL496 — Soleil de prise de vue saisi : date ET heure exigées. Correction : `4c856cb66` (le refus nomme le champ réellement manquant : date, source OU heure).
  FAIRE : 609 Expert > Toit, date 2026-03-15 + source, VIDER l'heure, armer « Mesurer une hauteur par son ombre », deux clics.
  VOIR : le motif du plan (`shadingEngine.ts::declarationSoleilPriseDeVue`, `heure === ''` → motif « soleil de prise de vue absent ») et aucune ombre ajoutée. Reste : la clause « sans heure » n'avait jamais été jouée.
- ACAL551 — Silhouette du panneau glissé peinte à la position visée.
  FAIRE : poser une cheminée sur un pan libre, glisser un panneau libre dessus ; puis glisser près de la rive avec un retrait de 50 cm.
  VOIR : silhouette rouge + note nommant l'obstacle, rien ne bouge au relâchement ; puis silhouette ambre. Reste : joué sur un autre panneau, sans obstacle ; le cas ambre n'était pas joué.
- ACAL579 — Triangles de pied du châssis de toit plat à la portée saisie.
  FAIRE : vue 3D d'un toit plat de 12 modules contigus : compter 13 triangles ; saisir 2,7 m et une source : compter 7 ; rouvrir le dossier : 7 ; vider le champ : 13 ; vue publique du devis (visionneuse client) : 13. Capturer chaque état.
  VOIR : les triangles COMPTÉS À L'IMAGE. Reste : champ, refus « 0 » / « sans source » et relecture vus, triangles comptés seulement dans l'état de la scène ; NB le pas de la pile (1,323 m) donne k = 1 (13) à 2,4 m : à 2,7 m k = 2 (7), le chiffre 2,4 m du plan est à trancher (voir « Attend le fondateur »).
- ACAL1445 — Étape Toit face à la maquette Main et ToitSombre.
  FAIRE : un relecteur neuf met chaque capture (clair et sombre, `Main.dc.html` / `ToitSombre.dc.html`) à côté de sa maquette ; un verdict par paire.
  VOIR : FIDÈLE / PROCHE / ÉLOIGNÉ par paire OU la liste de chaque écart restant. Reste : les écarts n'avaient pas été listés.
- ACAL1407 — Ombre effacée : la note et l'estimation d'Avancé suivent les objets présents. TÊTE : `b9a1cf43b` (« Effacer les ombres » relit l'accès solaire, la lecture par module et retire « Obstacle ajouté »), à rejouer sur la pile rebâtie.
  FAIRE : tracer une ombre de 30 m, l'effacer, poser le poteau : relever la note, la ligne « Année 1 » et l'estimation d'Avancé.
  VOIR : le bloc « Accès solaire (année entière) » ne reste pas figé après « Effacer les ombres » (il restait à la même valeur) ; les trois lectures concordent.

---

### R85 : Panneaux — pose enregistrée, module, ombrage, ensoleillement (SIMULE : chaque « Enregistrer » lance une simulation)

Montages : Guidé et Expert, étape Panneaux, 1440 × 900, calepinage d'essai (copie). Aucune écriture société.

- ACAL1448 — « Créer le toit » ne marque plus l'étape Panneaux « faite » avant tout choix (D-ACAL-75 / 76).
  FAIRE : sur un lead facturé vierge, « Créer le toit » 12,4 × 8,6, « 2 pans », « Enregistrer le calepinage », recharger la page, ouvrir Panneaux sans rien toucher.
  VOIR : l'étape Panneaux n'est pas « faite » avant tout choix, « Le plus de panneaux » n'est pas choisi d'office. Reste : seul le texte des décisions était vu.
- ACAL925 — Cible hydratée gardée après « Effacer ».
  FAIRE : 547 : Effacer, retracer, « Enregistrer le calepinage », « Générer le devis » (devis sur TON lead seulement).
  VOIR : la ligne panneaux du devis = 3 modules (la cible), relue dans l'aperçu du devis.
- ACAL1330 — 60 modules enregistrés ⇒ 60 relus (D-ACAL-75). Test nommé du lot : `accdacaa7`.
  FAIRE : ouvrir un document de 60 panneaux dont le pan n'a AUCUN `moduleId` résoluble ; rouvrir et lire 60 / kWc ; retirer UN panneau ; Enregistrer ; GET : n = 59 ; relever les écritures au simple rechargement.
  VOIR : 60 relus, aucune écriture au rechargement, 59 après retrait. Reste : le besoin de 604 avait été enregistré à 60 par le champ, la preuve ne distinguait pas un re-pavage ; le module se résolvait.
- ACAL1552 — Reprise d'ACAL1330 : mêmes 60 modules relus.
  FAIRE : Expert → « Remplir automatiquement » → Appliquer → Enregistrer → recharger → Enregistrer sans geste ; comparer l'empreinte et `modifie_le`.
  VOIR : 60 relus ; empreinte et `modifie_le` identiques. Reste : le cas propre à la tâche (« Remplir (60) ») n'a pas été joué : « Remplir » avait appliqué 28 en R75 (défaut vu, aucun commit du lot nommé : dire ce qui se lit).
- ACAL1526 — La note sous « Panneaux nécessaires » dit la pose réelle (n posés / m cible).
  FAIRE : sur une copie, seuil 98 ; cliquer la ligne Paysage (5 / 8) ; Enregistrer, recharger ; capturer la note.
  VOIR : « n posés / m cible — k emplacements écartés » avec n > 0, identique après rechargement. Reste : n > 0 n'avait été vu qu'avant l'enregistrement (le document enregistré divergeait de l'écran).
- ACAL1501 — L'ombre garde sa valeur au rechargement (D-ACAL-83).
  FAIRE : calepinage 307 en GUIDÉ, étape Panneaux : lire la puce avant l'enregistrement, après l'enregistrement, après rechargement et à t + 15 s ; ATTENDRE la fin de la tâche de simulation et noter son état ; capturer « Année 1 ».
  VOIR : même kWh/an avant et après ; deux estimations de nature différente ne portent pas la même étiquette. Reste : après l'enregistrement la puce n'avait plus de kWh/an, la trace n'avait pas capturé l'état de la tâche.
- ACAL1515 — Chaque panneau coloré par son ensoleillement.
  FAIRE : en GUIDÉ, étape Panneaux, ajouter un obstacle haut pour qu'un panneau tombe sous 80 % ; légende allumée, puis Hiver, puis Été ; machine avec carte graphique ; capture à côté de `maquettes-v2/Panneaux.dc.html`.
  VOIR : teinte différente d'un panneau à l'autre, mêmes couleurs que la légende (le blanc n'est pas sur la rampe). Voir « Défauts réels » (rampe).
- ACAL552 — Deux poses chiffrées sous les puces Portrait / Paysage d'un toit plat ombré. Correction : `8b7cf1c86` (passer de Guidé à Expert sans recharger remplit les lignes).
  FAIRE : pan SANS châssis saisi (vider les 4 champs ET enregistrer), toit plat, une cheminée posée avec provenance ; Guidé puis Expert SANS recharger ; cliquer Paysage ; un pan sans obstruction.
  VOIR : deux lignes « Portrait : N panneaux, accès solaire moyen X % » et « Paysage : N … » ; plan, total et ligne marquée suivent le clic ; aucune ligne sans obstruction.
- ACAL1523 — Châssis N × M : note « N châssis de 2 × 10 posés… ». TÊTE : `5ed1b6afe` (accord au singulier, et compte de la pose DESSINÉE).
  FAIRE : « Panneaux à poser » = 8 puis = 60 ; lire la note ; GET `roof_layout` : `zones[0].chassis` et l'espacement tiré de `panels[].cy` ; recharger.
  VOIR : à 8, la note ne dit pas « 2 châssis de 2 × 10 » pour 8 panneaux posés ; à 60 : « 3 châssis de 2 × 10 posés », champs remplis au rechargement. Reste : « le compte est un multiple de 20 par construction » était faux à 8.
- ACAL1728 — « Personnaliser la disposition » et « ? » des chiffres de l'étape Panneaux.
  FAIRE : calepinage 547 (conception calculée), Guidé : ouvrir à l'ÉCRAN le « ? » de « De la consommation » au clavier, à Entrée puis à Espace, fermer à Échap ; puis les « ? » de Panneaux, Puissance, Production ; « Personnaliser la disposition ».
  VOIR : chaque chiffre a un « ? » qui s'ouvre à Entrée comme à Espace. Reste : ce « ? » n'avait jamais été ouvert à l'écran.

---

### R86 : Électrique, schéma et « Prêt à envoyer ? » (SIMULE pour ACAL1666 et ACAL1912)

Montages : Électrique en Guidé et Expert, 1440 × 900, calepinage d'essai (copie). Aucune écriture société (celles de la norme société sont en R91).

- ACAL1937 — Un seul nombre de points à régler. Corrections : `751078840` et `4bbf8f61f`.
  FAIRE : calepinage 1969, étape Électrique : relever le rail, la pastille, la ligne dossier et Réglages avancés > Verdict.
  VOIR : le même nombre partout (4), jamais « À compléter : 10 points » dans Verdict contre 4 au rail. (Aucun verdict n'existe sur cette tâche : première lecture.)
- ACAL1709 — « Un seul chiffre de production » orange avec « Resynchroniser le devis ». Correction : `e490388d6` (`pret_a_envoyer.py::controle_un_seul_chiffre`).
  FAIRE : « Prêt à envoyer ? » d'un calepinage lié à un devis généré depuis l'atelier le 23/11 ou après, resté aux règles d'avant ; puis resynchroniser et relire.
  VOIR : ligne orange avec « Resynchroniser le devis », jamais grise sans geste ; vert « Le devis imprimera la production de cette pose » après. Réserves connues (`reponses-fondateur-0612.md` l.22-27) : la ligne reste orange après resynchronisation ; un devis accepté reçoit aussi la ligne.
- ACAL1666 — Écrêtement de pointe : aucune mention de réserve de secours. SIMULE. Correction : `3fd334732` (« Simuler » simule la pose dans sa tâche).
  FAIRE : relancer 534 (déjà en Effacement de pointe) avec « Simuler » ; lire le bloc ou l'onglet Batterie du résultat.
  VOIR : aucune mention « Réserve de secours déduite de 2 appareil(s) ». Reste : le côté saisie est prouvé ; le résultat n'avait jamais été lu (les simulations échouaient).
- ACAL1912 — Les panneaux sans onduleur sont dits en tête des avertissements. SIMULE.
  FAIRE : simuler 564 (ou 208) ; `GET resultat/` : l'avertissement en tête de `avertissements` ; écran Résultats « Ce qui est déjà sûr » ; page 3 du rapport.
  VOIR : « N panneaux ne sont raccordés à aucun onduleur : ils ne sont pas comptés… » en tête, à l'écran ET au rapport. Reste : vu seulement sur une copie non simulée ; l'écran Résultats ne le disait pas (`EtapeResultats.jsx` ~l.563 ne rend `PanneauxNonRaccordes` que si `simule`).
- ACAL1944 — Étiquettes « Chaîne n » et pastille « Onduleur » sur la carte Électrique.
  FAIRE : 562, Électrique, « Placer l'onduleur », le poser près du champ ; capture 1440 × 900 à côté de `Electrique.dc.html` ; verdict FIDÈLE / PROCHE.
  VOIR : 4 panneaux en une chaîne raccordés à un onduleur : « Chaîne 1 » et la pastille « Onduleur » comme la maquette. Reste : le Given n'avait jamais été vu en entier ; écarts notés (« Onduleur 1 » sans icône éclair, pastille au coin nord-ouest du toit loin du champ, câble non tracé).
- ACAL874 — « ? » sur les grandeurs électriques. La clause (b) dépend de `9c8dee876` (TÊTE : ratio DC/AC, un avertissement par cause).
  FAIRE : copie d'un calepinage en branchement triphasé, onglet Raccordement : lire la valeur du déséquilibre contre `calcul.desequilibre_pct` servi ; ouvrir la bulle de l'alerte « Ratio DC/AC face à la borne… » et relire son `detail` sur `evaluer-electrique`.
  VOIR : valeur triphasée égale au calcul servi ; le « ? » de l'alerte non bloquante ouvert et lu.
- ACAL642 — Motif d'affectation « U » (1-10 puis 20-11).
  FAIRE : sur 628, `longueur_chaine_forcee` = 4 (longueur qui ne divise pas 10, onduleur dont la plage MPP l'admet), motif `u` puis `rangee` : lire « Affectation des chaînes ».
  VOIR : la 3e chaîne passe de {9,10,11,12} (rangée) à {9,10,19,20} (U) (`chaines.py::_ordre_du_motif`). Reste : avec 20 ou 5, U et rangée donnent les mêmes ensembles.
- ACAL1251 — Avertir sans bloquer une saisie hors d'échelle (D-ACAL-63).
  FAIRE : 627, `?onglet=livre-prevu`, saisir un mois > 10 × son P50, enregistrer, recharger.
  VOIR : avertissement sous le champ, saisie gardée. Reste : la règle jumelle « kWh mesuré > 10 × le P50 » (titre et Then) n'avait pas été jouée.
- ACAL1427 — Croquis de principe de l'onglet Schéma lisible. À vérifier : `dc2c00ad8` (TÊTE, « schéma sans chaîne : une rédaction écran, une rédaction document ») peut lever le défaut D1 (500, « Schéma unifilaire indisponible »).
  FAIRE : copier 551 sur un lead neuf, Avancé › Schéma en sombre, mesurer les cinq libellés (≥ 12 px) à la largeur du panneau latéral, capture à côté de `maquettes-v2/Schema.dc.html`, verdict d'un relecteur neuf.
  VOIR : cinq libellés à 12 px au moins, clair et sombre. Reste : le sombre n'avait jamais été vu (500).
- ACAL1342 — Plus de balayage de la taille sans facture ni taille (environnement : redémarrage du Django de la pile).
  FAIRE : redémarrer le Django de la pile, pile au repos ; calepinage 5 : étape Électrique puis Documents ; chronométrer 3 essais.
  VOIR : chacun sous 10 s, sans « Le … ». Reste : une réponse de 10,96 s avait été vue sur 1 essai sur 12 ; clause (a) couverte par `backend/django_core/apps/calepinage/tests/test_pret_a_envoyer.py::TailleSansFactureTest::test_sans_facture_ni_taille_aucun_balayage_reponse_identique` (non lancé : le lancer).

---

### R87 : Résultats, rapport d'étude et schéma (SIMULE)

Montages : calepinage SIMULÉ, résultat servi, 1440 × 900, Guidé puis Expert. Aucune écriture société.

- ACAL1304 — Écran Résultats plein largeur.
  FAIRE : guidé, Résultats d'un calepinage simulé à `uniqueChiffre` vrai ; comparer à `maquettes-v2/Resultats.dc.html` ; écrire un verdict.
  VOIR : pied « Année basse », « Préparer les documents → », verdict FIDÈLE / PROCHE écrit. Reste : aucun verdict ; « ne montre que ces blocs » est faux à l'écran (« Ce qui est supposé », « Détail des pertes et réglages ») : texte à amender.
- ACAL1630 — « Ce qui est supposé » affiché à l'étape Résultats.
  FAIRE : calepinage 2029 simulé : Résultats en Guidé puis Expert > Production.
  VOIR : « Longueur de chaîne de dossier : 16 modules » et « Allée : 0,60 m » avec le champ à renseigner, sous la production (`BandeauProvenanceProduction.jsx::Suppose`). Aucun verdict n'existe : première lecture.
- ACAL1612 — Barre du total de l'atelier. Correction : `840d5c1b2` (`affichageErp.ts::texteSimulation`).
  FAIRE : atelier d'un calepinage simulé à facture connue, après une simulation à jour.
  VOIR : « estimation · simulation : P50 (écart N %) » ; aucune dégradation inventée.
- ACAL1633 — Tableau mensuel complet en Expert. Correction : `facb90364`.
  FAIRE : onglet Production, tableau mensuel ; une colonne dont le bloc n'est pas servi.
  VOIR : la colonne reste avec « — » et son motif une seule fois.
- ACAL995 — Le calepinage dit sa production sous le devis. Corrections : `d8e7e5c05` (devis lié à resynchroniser à une autre taille : la ligne dit pourquoi il n'y a pas d'écart), `927c36de9`.
  FAIRE : calepinage de MÊME kWc que la conception, source `standard_ville` : onglet Production ; puis un devis lié non à jour ; Guidé 7 / 22.
  VOIR : « Le devis annonce : N kWh/an … (étude technique : ±X %) » ; l'absence d'écart est expliquée. Reste : le Guidé n'avait pas été vu.
- ACAL1654 — Motifs sans code de tâche, sans source « texte », sans doublon. Correction : `063695683` (« Réglages utilisés » et tableau σ en mots de l'écran).
  FAIRE : capture de l'onglet Pertes et de « Où va l'énergie » ; « Réglages utilisés » ; tableau σ.
  VOIR : plus de « (CALX170) », « core.calepinage.soleil (CALX146) », source « texte », ni la même phrase cinq fois.
- ACAL1617 — Onglets de résultats du mode Expert en pleine largeur. Correction : `63c240577` (le tableau « Par pan » tient dans sa carte).
  FAIRE : calepinage 241 en Expert à 1440 × 900 : Production, Pertes, Économie, Batterie ; capture à côté de `Resultats.dc.html`.
  VOIR : « kWh/kWc » ne passe plus le bord droit de la carte ; pleine largeur.
- ACAL1442 — Panneau Expert de l'étape Toit au niveau de la coque (SIMULE).
  FAIRE : toit à 2 pans en Expert, simuler ; `getBoundingClientRect` des totaux « TOTAL — TOUTES LES ZONES » (kWh et MAD) enregistré dans un fichier ; capture de la liste des pans en sombre.
  VOIR : aucun recouvrement des deux totaux. Reste : totaux non joués (« — »). La comparaison maquette est impossible telle qu'écrite (Main ne dessine pas ce panneau) : texte à amender.
- ACAL1744 — Mois et origine de la courbe nommés dans le rapport d'étude.
  FAIRE : calepinages 208 (page 15) et 488 (page 14) : tableau mensuel « Hors réseau » et section Consommation.
  VOIR : « janvier … décembre », ni 1…12 ni « layout », ET « Origine de la courbe : profil de la facture » (la clause « l'origine est … » n'avait pas été prouvée). Geste de la clause : à préciser (le verdict ne dit pas le geste ; lire le Then du plan, l.1792).
- ACAL1723 — Le schéma unifilaire livré par la carte « Schéma électrique » de Documents. Correction : `dd8a5b5b2` (la carte ne promet plus « la section de chaque câble »).
  FAIRE : calepinage 1936 : carte Schéma, Aperçu puis Télécharger ; capture du PDF à 1440 × 900 à côté de `Documents.dc.html` et `Schema.dc.html`.
  VOIR : « Aperçu » et « Télécharger » donnent le schéma dessiné ; la carte ne promet que ce que le PDF porte (sections ou la raison de leur absence, `_section_txt`).

---

### R88 : Documents, devis créé, Liste et planches (SIMULE pour l'enregistrement et « Générer le devis »)

Montages : étape Documents, 1440 × 900, calepinage d'essai (copie), jamais d'envoi de devis.

- ACAL726 — « Joindre la carte de chaleur » rend réellement une image. Correction : `cea171ffe` (le refus nomme la vraie cause quand les panneaux sont posés).
  FAIRE : étape Documents, carte de chaleur d'un calepinage avec 6 panneaux posés : joindre ; puis sans carte.
  VOIR : l'image est jointe ; le refus nomme la vraie cause (plus « …et posez les panneaux » alors qu'ils sont posés). Reste : la clause image était NON JOUÉE.
- ACAL867 — Étape Documents guidée = écran de fin de parcours. Correction : `8142eac59` (le refus est amené dans la vue, annoncé, nomme le contrôle rouge avec « Régler »).
  FAIRE : « Générer le devis » avec un contrôle bloquant ; lire où apparaît le refus (`cal-devis-bloquants`) ; tailler la fenêtre à 1440 × 900.
  VOIR : le refus est visible sans défiler. Texte à amender : « bouton désactivé tant qu'un rouge subsiste » contredit la dérogation (ACAL170).
- ACAL1705 — Carte « Devis DEV-… créé — Voir le devis » dans Documents. Correction connexe : `4d79fa3db` (« Voir le devis » bouton principal de la carte).
  FAIRE : un calepinage SANS refus : « Générer le devis » (clic or ⇒ 201 directement) ; capture à 1440 × 900 puis après rechargement ; `scrollTop` du corps.
  VOIR : la carte visible dans la coque avec son lien (`/ventes/devis?devis=<id>`), « Devis lié : DEV-… » après rechargement. Reste : le Given (201 directement) n'avait pas été joué ; la carte se rendait sous le bouton (top 866 sur 900) sans être ramenée dans la vue.
- ACAL1412 — Le contour enregistré en champ au sol laisse UNE surface. Corrections : `52a1d286c`, `c82cdde5d`.
  FAIRE : lead sans devis : tracer un contour, l'enregistrer en champ au sol ; Documents ; générer avec un verdict électrique NON bloquant (champ plus petit ou onduleur plus grand) ; relire la quantité de panneaux du devis.
  VOIR : la liste a une surface, la phrase dit le total, « Générer » chiffre toit + champ. Reste : la génération avait répondu 409 électrique (jamais lue).
- ACAL1726 — Étape Documents face à `Documents.png` (PROCHE → FIDÈLE).
  FAIRE : capture 1440 × 900 à côté de `maquettes-v2/rendu/Documents.png` ; verdict FIDÈLE / PROCHE / ÉLOIGNÉ / ABSENT.
  VOIR : écarts relevés : bandeau bleu coupé au bas de la vue, carte DXF coupée (pastille hors de la vue), aperçu du plan : dire s'ils persistent.
- ACAL1825 — Écran « Liste des calepinages » à sa maquette v2. Correction : `3c667dbb4` (le papier couvre la bande de 32 px).
  FAIRE : planche v1 | v2 | réel à la taille native ; mesurer boîtes, tailles de texte, rayons, couleurs, nombre de commandes des deux côtés.
  VOIR : FIDÈLE ou chaque écart restant listé avec sa correction chiffrée ; la bande de 1200 × 32 px au-dessus de la liste a disparu.
- ACAL1834 — Écran « Atelier — Documents » à sa maquette v2.
  FAIRE : calepinage localisé à données de la maquette (UN seul point dans Toit), étape Documents 1440 × 900 ; planche v1 | v2 | réel.
  VOIR : trois colonnes 580 / 320 / 386, titres 24 px, aperçu du PDF ; FIDÈLE ou écarts chiffrés (dont la 5e carte DXF sous la flottaison).
- ACAL1826 — Écran « Démarrage rapide » à sa maquette v2.
  FAIRE : `/calepinage/reglages/demarrage-rapide` à 1440 × 900, à l'état « Vide », 6 cases cochées ; mesurer valeur (18/700) et bouton ; planche ; verdict d'un relecteur neuf. NE PAS cliquer « Remplir » (écriture : R91).
  VOIR : écarts 3, 5 et 7 mesurés et chiffrés, ou FIDÈLE. Reste : écart (3) non mesuré, (5) mesuré dans un autre état.

---

### R89 : Téléphone, tablette, grand écran client et planches (WebKit pour le téléphone, aucune écriture société)

Montages : projet WebKit iPhone 13 de `frontend/playwright.config.js` (l.93-102) ; spec `frontend/e2e/calepinage-maquettes.spec.js` avec `CAL_MAQUETTES_SORTIE`.

- ACAL1812 — « Terminer le relevé » répond EN VUE.
  FAIRE : calepinage à toit INCLINÉ, WebKit 390 × 664 ; taper 22°, « Terminer » ; mesurer le focus ET lire la carte de pente à 2 s (pas à 500 ms, avant la réponse) ; recharger.
  VOIR : le focus arrive au champ fautif ou au bandeau « Relevé enregistré… » ; « 22° · saisie à la main » APRÈS le succès et après rechargement. Reste : focus à 2 s et pente après succès non mesurés.
- ACAL1836 — Écran « Téléphone — relevé de visite » à sa maquette v2.
  FAIRE : WebKit iPhone 13 390 × 844 (le Chromium émulé ne suffit pas) ; calepinage 2004 (12,4 × 8,6) ; planche v1 | v2 | réel ; mesures des deux côtés.
  VOIR : FIDÈLE ou chaque écart mesuré et chiffré. Reste : joué en Chromium, sur une copie à toit 10 × 6.
- ACAL1835 — Écran « Tablette (étape Panneaux) » à sa maquette v2.
  FAIRE : calepinage localisé de 30 panneaux dont la conception a la taille posée, WebKit 1180 × 820 tactile ; compter les contrôles dans `#rp9-studio-inspecteur` (spec `calepinage-studio.spec.js` l.60-79) ; planche v1 | v2 | réel ; écarts 1 à 6 chiffrés.
  VOIR : cartes non vides, au plus 19 contrôles dans le panneau, verdict rendu. Reste : montage faux (conception de 6 panneaux ≠ 30 posés), pas de planche composite.
- ACAL1837 — Écran « Téléphone — Montrer au client » à sa maquette v2.
  FAIRE : calepinage SIMULÉ dont la conception a la taille posée, WebKit 390 × 844, spec `calepinage-maquettes.spec.js`, planche, mesures ; verdict d'un relecteur neuf.
  VOIR : FIDÈLE ou chaque écart avec ses deux mesures. Reste : montage (la carte sans production est voulue quand la conception a une autre taille : `vueClient.helpers.js::tuilesClient`).
- ACAL1838 — Écran « Montrer au client — grand écran (Présentation) ».
  FAIRE : même calepinage que ACAL1837, 1440 × 900 à la souris (Chromium accepté), planche v2 | réel ; écarts 1 à 5 mesurés (curseur 6 h–18 h / « 20 juin » contre 6 h–21 h / « 21 juin »).
  VOIR : carte héros avec chiffre, « Estimation » et mention du devis ; « Aucun prix » tenu.
- ACAL1801 — Carte décor de l'atelier.
  FAIRE : planche avec `calepinage-maquettes.spec.js` sur 2 pans et 2 obstacles ; rejouer tablette et téléphone ; Given B2.
  VOIR : pièces opaques à Résultats et Documents ; tablette et téléphone gardent leur mise en page. Reste : tablette (pastille sur le zoom, Soleil coupé) et téléphone (chevauchements, Annuler coupé) vus défectueux avant correction.
- ACAL1804 — Pièces posées sur la carte au langage v2 (barre d'outils 56 px, rayon 18, boutons 44). Correction : `f4b4f43b8` (ACAL1830).
  FAIRE : rejouer Électrique (puis Panneaux), en clair puis en sombre ; mesurer la pastille (505 / 455 attendus).
  VOIR : les 4 pièces portent les mesures de `Main.dc.html` aux trois étapes. Reste : Électrique : pastille 1 113 / ≈ 377 avant la correction.
- ACAL1315 — Contrôle permanent des 13 maquettes.
  FAIRE : rejouer la spec avec `CAL_MAQUETTES_SORTIE`, puis un verdict de relecteur neuf par paire dans `docs/audits/acceptation/ACAL/<date>-<sha9>.md`.
  VOIR : `paires.json` produit, un verdict par paire. Reste : NON-JOUÉE.

---

### R90 : Fixation, pompage, micro-onduleur (SIMULE ; ÉCRIT LE CATALOGUE : un seul relecteur)

Montages : calepinage d'essai sur copie ; écritures catalogue permises (D-ACAL-182 : pour chaque fiche, noter la valeur d'avant dans la trace, la remettre à l'identique, le redire). Fiches à créer ou modifier : un système de fixation au catalogue société (ACAL1518, ACAL1534, ACAL1531) ; la fiche du module posé avec zone de serrage 345-415 mm (ACAL1531) ; un micro-onduleur désigné sans onduleur de chaîne (ACAL1188) ; le `prix_vente` de la pompe 1113 (pompe à courbe, 7,5 kW, 380 V), la valeur `var_bus_dc_redresse_v` du variateur 1103, et pour ACAL821 une courbe et un prix sur une pompe ≤ 5,5 kW (ACAL807 à ACAL821).

- ACAL1531 — Le contrôle de zone de serrage lit le module posé sur le pan.
  FAIRE : fiche du module posé avec serrage 345-415 mm et contrôle rail à 300 mm (écriture catalogue) ; calepinage SANS devis ; onglet Fixation ; capturer l'alerte.
  VOIR : « Rail à 300 mm du bord, hors de la zone de serrage du module (345 à 415 mm). » (le texte du plan dit « zone de serrage (345 à 415 mm) » : à relire au moment de la capture). Test du lot : `backend/django_core/apps/calepinage/tests/test_calx359_bom_fixation.py::test_sans_devis_le_module_pose_sur_le_pan_sert_la_zone_de_serrage` (non exécuté : l'exécuter).
- ACAL1518 — Onglet Fixation contenu dans sa colonne, quantités à la française.
  FAIRE : créer un système de fixation au catalogue société ; calepinage 1959 : onglet Fixation à 1440 × 900 ; capture à côté de `s16-A-fixation-recharge.png`.
  VOIR : la liste du système, « Appliquer » et « 13,24 m » dans la colonne, « Télécharger le classeur » dans sa carte. Reste : seul « Télécharger » avait été vu.
- ACAL1534 — Carte « Plan de lestage / PDF » avec « Aperçu ».
  FAIRE : saisir un lestage (système de fixation société) ; calepinage 1970 : capture 1440 × 900 de la carte.
  VOIR : « Aperçu » et « Télécharger » actifs, la mention de source se lit en une phrase. Reste : boutons vus désactivés avec leur motif ; la zone Coin (définition par réglage société) reste à rejouer.
- ACAL1718 — Repères de poteaux P1…P12 du plan de pose d'une ombrière. Corrections : `d4c716961` et `8ca9e72e5` (un contour d'ombrière fermé ne répète plus son poteau de départ).
  FAIRE : calepinage 1979 / 507, plan de pose page du pan d'ombrière : capture du PDF rendu à 1440 × 900.
  VOIR : chaque repère à 9 pt au moins, sur un disque, contour non traversant, ET aucun chevauchement entre repères (« PP15 » faisait doublon). Défaut d'origine : `services/fixation.py::_positions_appuis`.
- ACAL807 — Carte « Réservoir jour par jour » et alertes (SIMULE).
  FAIRE : G1 puis G2. G1 : noter puis poser un `prix_vente` sur la pompe 1113 ; recalculer (débit 15, HMT 70) ; lire qu'une pompe et le variateur 1103 sont retenus ; À LA FIN remettre le prix d'origine. G2 : déclarer un réservoir de 30 m³ plus les besoins, niveaux été 40 / hiver 30, mois bas Juil et Août ; lire les 3 lignes et les 12 barres ; alertes : calage 41 m, tubage 80 mm, forage 2 m³/h ; lire les 3 alertes (`diametre_tubage`, `immersion_minimale`, `plafond_forage`), chacune sous son champ.
  VOIR : la carte calculée et les 3 alertes sous leurs champs.
- ACAL815 — Deux cartes côte à côte « Pompage direct » et « avec réservoir ».
  FAIRE : G1 puis G3 : saisir 2 h de demande par jour ; lire deux cartes aux débits différents (direct > avec réservoir) ; vider les heures, lire « à remplir : … » sur la carte direct.
  VOIR : deux cartes aux débits différents (la trace n'avait vu que la carte direct).
- ACAL820 — Appoint réseau ou groupe sur l'écran Pompage.
  FAIRE : après G1, 1103 retenu et l'appoint sur « Réseau » : (a) `var_bus_dc_redresse_v` vide sur 1103 : lire « À vérifier : tension redressée du bus non publiée sur la fiche du variateur » ; (b) noter puis poser `var_bus_dc_redresse_v = 400` sur 1103, 11 modules en série (module désigné sur le calepinage) : lire la ligne rouge « le champ ne passe pas au-dessus du bus » ; remettre la valeur vide.
  VOIR : les deux clauses (bus publié ⇒ ligne rouge ; non publié ⇒ fiche nommée).
- ACAL821 — Plusieurs pompes sur un même variateur.
  FAIRE : G5 : poser une courbe et un prix sur une pompe ≤ 5,5 kW (puis les remettre) pour que le variateur 1102 (5,5 kW, chiffré) soit retenu ; 4 × 1,1 kW conforme dans les deux modes, 6 × 1,1 kW ensemble dépasse. Repli non littéral : après G1 sur 1103 (7,5 kW) : 4 × 1,1 conforme, 7 ensemble dépasse.
  VOIR : « conforme » puis « dépasse » servis en direct (jamais vus).
- ACAL831 — Dernier dimensionnement de pompage enregistré, rapport figé.
  FAIRE : dimensionnement complet (enregistré True), lire le débit du 2e POST ; archiver ; rejouer ; comparer le rapport avant / après ; cas « verrou par devis figé » (409 nommé, ACAL119).
  VOIR : le calcul reste servi, le rapport inchangé après archivage. Texte à amender : le Then dit « archivé ⇒ enregistre false » alors que le code sert un 409 nommé.
- ACAL1188 — Raccordement : sixième contrôle et champ dispositif.
  FAIRE : créer (ou reprendre) un micro-onduleur au catalogue, le désigner sans onduleur de chaîne sur une copie ; plafond d'injection 0 kW + justification ; ouvrir « Limites imposées par le distributeur » : lire « Limitation de l'injection — À surveiller » et sa phrase ; saisir un dispositif, enregistrer, recharger.
  VOIR : « Conforme » après saisie. Tests à lancer : `frontend/src/features/calepinage/electrique/Raccordement.test.jsx` › « Raccordement — limitation de l'injection (ACAL1188) ».

---

### R91 : Réglages société (ÉCRIT LES RÉGLAGES : un SEUL relecteur à la fois)

Montages : lire la valeur d'avant dans la trace, la remettre à l'identique, le redire (D-ACAL-182). Aucune simulation sauf mention.

- ACAL1504 — Le pavage tient compte du retrait de chaque arête. Correction : `387bb3888` (une forme choisie avant « Créer le toit » ne perd plus la table de retraits de la société).
  FAIRE : écrire la table de retraits société (4 rives à 0,80 m) ; un plat 3 × 1,5 ; capture 1440 × 900 du pan vide et de sa phrase ; regarder `retraitM` / `fermeSousTable` dans le document.
  VOIR : aucun panneau de 2,38 × 1,30 m n'est posé. Reste : D3, aucun `retraitM` au document ; lire ce que fait le garde de `retraitsSociete.ts::poserRetraitsSurPanActif`.
- ACAL1509 — « Les équiper » marque les modules sans défaire les chaînes.
  FAIRE : société `seuil_acces_optimiseur = 0,7` ; calepinage dessiné à la main, trois orientations, accès solaire calculé ; `evaluer-electrique` avant et après « Les équiper » ; capture 1440 × 900 de la carte et du verdict.
  VOIR : `bloquants = []` identiques ; `affectation_manuelle` à 20 lignes dont 6 `optimiseur: true`. Test à lancer : `AffectationChaines.test.jsx` (« Les équiper garde toutes les lignes d'affectation »).
- ACAL1540 — Avertissements en phrases de métier, une fois chacune.
  FAIRE : noter la norme société, la VIDER, rejouer « Modifier une chaîne », « Contrôle rapide » et « Cheminement & câbles » ; la REMETTRE ; relire.
  VOIR : l'avertissement de norme n'apparaît qu'une fois ; aucune clé du code. Reste : « la norme une fois » non vue ; le 3e écran (« Cheminement & câbles ») non prouvé.
- ACAL1662 — Avertissement « aucune norme électrique » dit une seule fois dans Affectation.
  FAIRE : même geste qu'ACAL1540 (norme société vidée), puis capture 1440 × 900 du panneau Affectation.
  VOIR : le haut du panneau porte une phrase courte avec son lien, et la grille des modules est visible sans défiler. Reste : la phrase n'existe que sans norme société.
- ACAL1985 — Un seul bouton doré, le v2.
  FAIRE : vider un réglage société, mesurer « Remplir… » ACTIF (rayon 14, 52 px, 700, ombre dorée) sur Démarrage rapide, le remettre.
  VOIR : « Remplir… » lit les jetons du bouton d'étape. Reste : « Remplir… » actif jamais vu. Question ouverte : « Terminer le relevé » mesure 54 px / rayon 15 (maquette) contre 52 / 14 (texte).
- ACAL719 — Heure légale à côté de l'heure solaire.
  FAIRE : date 11/02/2026 puis 15/07/2027 (déjà vues) ; retirer le fuseau du profil société ; lire la ligne ; remettre.
  VOIR : site sans fuseau : la ligne dit pourquoi l'heure légale manque.
- ACAL962 — Allée de circulation refusée sans clé technique.
  FAIRE : réglages société `imagerie.pays = "ma"` sans `allees_circulation` ; fermer une allée sans largeur ; lire le refus ; vider le pays, lire « le pays du site n'est pas réglé » ; restaurer.
  VOIR : ni « degagements. » ni « ? » dans le refus. Tests à lire : `obstaclesUi.test.ts`, `ToitureDesignCibleAvec.test.mjs`.

---

## Missions de la suite R72 sans trace : à jouer telles quelles

- R78 : jouer telle quelle (`missions-R72-suite.md`, « Rapport d'étude et plan de pose », SIMULE, PDF rendus). Aucune trace, aucun verdict.
- R79 : jouer telle quelle (« Fixation et pompage », SIMULE pour ACAL834, ÉCRIT LE CATALOGUE) ; seule ACAL807 a un verdict (reprise en R90 ci-dessus). Pas en même temps que R90.
- R80 : jouer telle quelle (« Liste, création, Documents, vue client », SIMULE pour ACAL1621) ; seule ACAL2023 a un verdict (`verdicts-R82.md`).

## Attend une réponse du fondateur ou un amendement du texte du plan (pas de geste d'écran manquant)

- ACAL1951 : la tâche est-elle remplacée par ACAL2012 / ACAL2025 ? (clause « 48 posés, 35 au devis » jamais affichée.)
- ACAL1505 : amender « la carte apparaît quand une ligne atteint 100 % » (la carte extrapole à 9 panneaux / 110 %, voulu).
- ACAL1543, ACAL1741, ACAL1311, ACAL703, ACAL869 (D-ACAL-192), ACAL1441, ACAL1285, ACAL1986, ACAL1803, ACAL1802 : « NON COCHABLE avant amendement » : le texte du plan contredit le servi ou la maquette ; l'amendement revient à l'orchestrateur.
- ACAL577 : preuve injouable telle qu'écrite (`regle_coupures` n'atteint aucun écran) : amender ou accepter un test nommé.
- ACAL506, ACAL719 (A2, A3) : remplacer le « fini quand » (des appels de géocodage inverse partent ; l'année est celle du champ date).
- ACAL1340 : le texte se contredit (rapport d'ombrage nommé puis exclu) ; la rampe atelier diffère du jeton `LANGAGE.md`.
- ACAL447 : la courbe d'état de charge d'une semaine réelle n'est pas servie (série plafonnée à 366 jours, `chaine_pertes.py::JOURS_MAX_SERIE_PERSISTEE`) : décision.
- ACAL866 : « Voir le devis » ouvre-t-il la fiche du devis ou la liste surlignée ?
- ACAL1985 : 54 px / rayon 15 (maquette) ou 52 / 14 (texte) ?
- ACAL579 : portée 2,4 m (texte) ou 2,7 m avec le pas de la pile (1,323 m) ?
- ACAL1304, ACAL1442 : amender « ne montre que ces blocs » et la comparaison à `Main.dc.html`.

## Défauts réels non corrigés (aucun commit du lot sur le fichier ; vérifié par `git diff --name-only 702c2e3f5 HEAD`)

- ACAL1408 / ACAL1515 : la rampe rend le panneau ombré le plus pâle, le blanc n'est pas sur la rampe de la légende : `apps/web/src/lib/shadingEngine.ts` (rampe d'ensoleillement ; verdict R43 : « RAMPE_ATELIER »). Fichier sans commit du lot.
- ACAL2042 : bande sombre sur le bord haut du toit choisi, cause non lue : `apps/web/src/scripts/roofPro11/scene3d.ts`.
- ACAL1828 : pan gris (179,179,180) identique en clair et en sombre : `apps/web/src/scripts/roofPro11/underlay.ts::specCoucheFond` (symbole présumé).
- ACAL2030 : le select « Genre » (champ au sol) mesure 28 px, rayon 4, hors cadre Guidé : `apps/web/src/scripts/roofPro11/poseSurfaces.ts` (3 commits du lot, aucun ne le traite).
- ACAL866 : liste des devis en 20,7 s (délai front 20 s, « 0 devis ») : `backend/django_core/apps/ventes/views/devis.py::DevisViewSet` + `apps/ventes/serializers.py::DevisListeSerializer`.
- ACAL1443 : jumeau natif `<input type="file">` : `frontend/src/features/calepinage/PhotoSiteCalage.jsx` (l.599 ; seul `5ba9056f2` y a touché, pour un autre motif).
- ACAL1705 : la carte « Devis … créé » n'est pas ramenée dans la vue (aucun `scrollIntoView` ni `focus()`) : `frontend/src/features/calepinage/BoutonDevis.jsx`, `CarteDevisCree.jsx`.
- ACAL1422 : cadrage sur tout le conteneur, panneau droit et rail non retranchés : `apps/web/src/scripts/roofPro11/vueFermetureToit.ts::cibleFermetureToit` (le double-clic est corrigé par `2fac176f4`, pas le cadrage).
- ACAL2013 : l'écran dit « chaînes non calculées » (défaut D2, longueur et nombre de chaînes de la conception, 526 et 529) : fichier non établi par le verdict.
- ACAL2020 : la mention « selon votre relevé » n'existe pas dans le code (`git grep -il "selon votre relev"` vide à `702c2e3f5` et à HEAD, vérifié en début de ce travail) : clause non livrée.
- ACAL2032 : un obstacle glissé change la pose libre de portrait 30° / 1 rangée à paysage 5° / 3 rangées et la phrase tait l'orientation et l'inclinaison (défaut D1 de R68) : fichier non établi par le verdict.

## Hors missions : sans geste d'écran, ou environnement manquant

- ACAL1670 : garde de test (matrice K-ANNEE-MOYENNE) ; commit `5b1d03d6d` (ancêtre de `8c0964867`) : à lancer en test nommé, pas de geste d'écran.
- ACAL1275 : verdict R52 « pas un défaut (NON JOUÉE) » : aucun toast « Aucun changement » vu (`j3.json`) ; restent à jouer la question à 390 px sur un lead sans facture et le toast d'« Enregistrer » (tâche courte, geste à préciser : les sources ne donnent pas le détail du geste).
