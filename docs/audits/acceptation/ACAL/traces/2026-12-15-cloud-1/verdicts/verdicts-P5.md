# Verdicts P5 : vérificateur neuf, 2026-12-15 (pile 2, Chromium, faux PVGIS, carte sur fond de repli)

Lecture seule. Les captures citées ont été ouvertes avec l'outil Read. Les tests cités ont été retrouvés par Grep dans `/home/user/pile/frontend`. Je ne juge aucun chiffre de production (faux PVGIS). Les chemins de captures sont relatifs à `captures/`.

| ID | Verdict | Une phrase |
|---|---|---|
| ACAL1442 | NON COCHABLE | Les libellés au-dessus des champs, la grille 2×2 de l'environnement, les boutons d'obstacles empilés et la liste des pans à 44 px sont montrés en clair et en sombre ; les totaux à valeurs réelles (cas « kWh/an sur MAD/an ») ne le sont pas, car ils affichent « — ». |
| ACAL1443 | NON COCHABLE | Date, Source et Calque sont à 44 px et suivent le thème, et « Choisir un fichier » est en français ; les trois champs de calage du plan importé (Rotation, Sommets A/B, Distance) n'apparaissent qu'avec un plan joint, et cet état, atteignable sur la démo, n'a pas été joué. |
| ACAL1445 | AVEC TEST NOMMÉ | La bulle (texte de la maquette, disparition après le déplacement d'un coin), la boussole, le bloc Soleil, la pastille « À confirmer » et « Je ne la connais pas » sur une ligne sont montrés ; l'absence de panneaux au Toit repose sur `EtapeToit.test.jsx::ACAL1945 — Guidé : la coque porte data-pose-masquee…`. |
| ACAL1547 | NON COCHABLE | « Aller-retour » et « Module n° 14 » sont relus après F5, mais sur un calepinage créé par l'API (1 pan) ; le texte exige un calepinage dessiné à la main. |
| ACAL1651 | AVEC TEST NOMMÉ | Avec le réglage vidé, l'enregistrement n'émet aucun POST `simuler`, aucune erreur 4xx ni console, et Résultats dit « Il manque une chose… mode météo » ; le « aucun POST » est aussi porté par `ToitureDesign.calepinage.test.jsx::ACAL1987 — version créée ⇒ AUCUN POST simuler…`. |
| ACAL1205 | NON COCHABLE | Le clic précoce ne compose rien et la recomposition est identique (lignes 4 et 6, 53 100 MAD) ; le message « Dimensionnement en cours » est présent dans le DOM mais hors du cadre de la capture, et le mode « Avec batterie » n'a pas été joué. |
| ACAL1211 | SANS RÉSERVE | La phrase et son lien « de la fiche du lead » sont visibles ; le clic ouvre `/crm/leads/100` dans le même onglet, et la phrase disparaît quand les factures sont saisies. |
| ACAL1222 | DÉFAUT | Le libellé premium est juste, mais le même dialogue promet encore « sinon le PDF garde ses 3 pages. » (`features/ventes/previewPdf.js:17`). |
| ACAL1958 (rejugé) | NON COCHABLE | L'état avant simulation (340 × 52) et l'état complet (330 × 104, mène à Documents) sont montrés ; l'état « incomplet » (borne haute) n'a pas été atteint, et l'affirmation « le serveur simule à l'ouverture » est fausse. |
| ACAL1840 (rejugé) | NON COCHABLE | « Estimation de la pose », tuile unique, est montrée à 1440 sur le cal 61, et le code fait passer le cas incomplet par la même branche (test l.581) ; il manque le 390 × 844 de cet état et la comparaison avec `TelephoneClient.dc.html`. |

Défaut : ACAL1222 (voir sa section).

---

## ACAL1442 : NON COCHABLE
- **Libellés au-dessus des champs (Acrotère et réglages) : montré.**
  - Captures : `ACAL1442-clair-3-acrotere`, `ACAL1442-sombre-3-acrotere`.
  - JSON 1442b : le rectangle du libellé fait 69 px de haut et contient un champ de 44 px (valeur 0,5).
  - CSS correspondante : `frontend/src/styles/calepinage/51-etape-toit.css`, bloc ACAL1442 (`.rp9-setbacks` en grille, libellés en colonne).
- **Les quatre boutons d'environnement en grille 2×2 dans le panneau : montré.**
  - Chaque bouton fait 150×60 px ; bord droit à 1386 px, à l'intérieur du panneau.
  - Captures : `-clair-2-environnement`, `-sombre-2-environnement`.
  - CSS : `#rp9-env-panel > div:first-child` en grille de 2 colonnes.
- **« Ajouter un obstacle » et « Tout effacer » empilés sans chevauchement : montré.** Tailles 235×39 et 106×39, écart d'environ 10 px.
- **Boutons de la liste des pans à 44 px, sans chevauchement : montré.**
  - Captures : `-clair-4-liste-pans`, `-sombre-4-liste-pans` ; JSON : `chevLst=[]`.
  - CSS : `[data-area-row] button { min-height:44px; min-width:44px }`.
- **Totaux avec de vraies valeurs, sans chevauchement de « kWh/an » sur « MAD/an » : NON montré.** Production et économies affichent « — » (PVGIS indisponible), donc le cas d'origine n'est pas exercé.
  - La règle `#rp9-areas-window dl` (grille auto-fit minmax(7.5rem,1fr), avec `overflow-wrap:anywhere`) est en place, mais aucune capture ne la met à l'épreuve.
  - Aucun test nommé n'a été trouvé.
- Remarques :
  1. La trace dit que les boutons sont « BLANCS en sombre » ; la capture `sombre-4-liste-pans` le contredit (les boutons sont sombres).
  2. « Appliquer ces réglages à… » porte les points de suspension dans le texte du DOM ; ce n'est pas une troncature.
- **Reste :** une capture des totaux avec production et économies chiffrées (faux PVGIS servi), en clair et en sombre.

## ACAL1443 : NON COCHABLE
- **Champs Date et Source de la photo : montré.** Ils font 44 px, avec une bordure de 1 px et le même fond que le champ Adresse, en clair comme en sombre (JSON ; captures `ACAL1443-clair-1-date-photo`, `-sombre-1-date-photo`).
- **« Choisir un fichier » : montré.**
  - Deux libellés de 132×44 px, et aucun « Choose File » (`-clair-2-plan-importe-vide`).
  - Test : `PlanImporteCalage.test.jsx` l.146-161.
- **Sélecteur Calque : montré.** Il fait 44 px avec le fond `bg-muted` (`-clair-3`, `-sombre-3-plan-analyse`).
- **Les « trois champs » du plan importé (Rotation, Sommet de référence A/B, Distance réelle A→B), leurs légendes et leurs titres : NON montré.**
  - `PlanImporteCalage.jsx` ne rend ces champs (`ChampNombre`, `CLASSE_CHAMP` en `min-h-11`) que lorsqu'un plan est joint (`sommets.length`).
  - Aucune capture n'a été faite avec un plan joint.
  - L'état est atteignable sur la démo : ce n'est pas un cas POSTE.
- **Reste :** joindre une image de plan, puis capturer la vue de calage en clair et en sombre (hauteur des trois champs, légendes non coupées).

## ACAL1445 : AVEC TEST NOMMÉ
- **Bulle « Contour tracé » : montré.**
  - Texte identique à la maquette : `ACAL1445-clair-1931like` face à `maquette-Main`, et `-sombre-1931like` face à `maquette-ToitSombre`.
  - Elle disparaît après le déplacement d'un coin. JSON `1445b.json` : avant `true`, à 2 s `false`, à 8 s `false`. Capture : `-clair-coin-deplace-8s`.
  - Test : `EtapeToit.test.jsx` (cas de la bulle « un toit déjà tracé s'ouvre avec la bulle « Contour tracé »… »).
- **Boussole sous la pile de zoom : montré** (mêmes captures, et test de la boussole dans `EtapeToit.test.jsx`).
- **Bloc Soleil à droite de la barre d'outils : montré.**
  - Il affiche « 20 juin · 12 h ».
  - La date de la maquette (« 21 juin · 14:30 ») est une donnée ; le test du bloc Soleil vérifie que le jour et l'heure viennent du constructeur et ne sont jamais inventés.
- **Pastille « À confirmer » avec un fond : montré** (fond `srgb .95 .88 .71`).
- **« Je ne la connais pas » sur une ligne : montré** dans la capture.
  - Le JSON donne `jneLignes:2`, mais c'est un artefact du calcul par la hauteur (44 px).
  - Test : « « Je ne la connais pas » tient sur une ligne » (nowrap).
- **Aucun panneau dessiné à l'étape Toit : montré** sur le calepinage 54 (`1943like`, en clair et en sombre).
  - L'en-tête annonce 152 panneaux alors que la trace en dit 8. Cette incohérence de données m'a fait retenir le test nommé : `EtapeToit.test.jsx::ACAL1945 — Guidé : la coque porte data-pose-masquee…` (l.141).
- **Écarts restants face à la maquette, sans valeur de clause :**
  1. Pas de photo aérienne (pas de réseau ; la carte est sur fond de repli).
  2. Longueur et Largeur du toit entier sont vides : la note « Pan sélectionné — le toit en compte 2… » s'affiche, avec des lignes « du pan » en plus (la maquette montre 12,4 / 8,6).
  3. La liste des obstacles est sous la ligne de flottaison à 900 px.
  4. Les cotes par arête relèvent d'ACAL1328 (hors périmètre).
  5. L'en-tête porte « Montrer au client » et « Calepinages », et le rail des badges « 2 à régler ».
  6. Une bulle de note de repli apparaît en bas à droite.
  7. Données différentes de la maquette : 106 m² au lieu de 107, ≈4,26 kWc au lieu de ≈7.

## ACAL1547 : NON COCHABLE
- **Persistance après F5 : montré**, sur le calepinage 57. On relit « Aller-retour » et « Module n° 14 » (`ACAL1547-4-apres-F5`, JSON `apresF5`).
  - Test : `CheminementCables.test.jsx` l.201 (ACAL1547).
- **Clause « à confirmer sur un calepinage dessiné à la main » : NON montré.** Le calepinage 57 a été créé par l'API et n'a qu'un pan ; le texte en vise un tracé à la main, à plusieurs pans.
- Remarques :
  1. La console montre deux réponses 409 Conflict et des 403.
  2. Aucune confirmation d'enregistrement n'est visible.
  3. L'en-tête annonce 160 panneaux pour 16 dessinés.
  4. `maquettes-v2/Electrique.dc.html` n'a pas de bloc « parcours » ni « point de collecte » (grep vide) : la comparaison à la maquette est impossible.
- **Reste :** tracer un toit à la main, choisir « Aller-retour » et un module de collecte, appuyer sur F5, puis relire. Vérifier aussi les 409.

## ACAL1651 : AVEC TEST NOMMÉ
- **Réglage société vidé : montré.** `ACAL1651-1-reglage-vide`, `1651a.json` (« Réglages enregistrés. », mode météo « — aucune — »).
- **Enregistrer la pose ne déclenche ni POST `simuler`, ni erreur : montré.**
  - Le réseau à l'enregistrement (`reseauEnreg`) ne contient que des 200/201.
  - `err4=[]`, `simuler=[]`, `consoleEnreg=[]`.
- **Résultats dit ce qui manque : montré** (`ACAL1651-7-resultats`, capture ouverte).
  - Message : « Il manque une chose pour que la simulation parte seule : Choisissez le mode météo : année type ou plusieurs années. »
  - On voit aussi « Production pas encore calculée » et « Pour un résultat complet ».
- **Tests nommés :**
  - `ToitureDesign.calepinage.test.jsx::ACAL1987 — version créée ⇒ AUCUN POST simuler…` (l.183)
  - `PanneauProduction.test.jsx::ACAL1987 — pose incomplète (aucun job servi)…` (l.718)
  - `EtapeResultats.test.jsx::pose incomplète : « Il manque … »…` (l.937)
- **Réserves :**
  1. L'écoute des réponses était filtrée aux URL du backend.
  2. `pageerror` n'était pas écouté.
  3. « Production de la conception : 6818 kWh par an » s'affiche à côté de « pas encore calculée ». Ce chiffre vient du faux PVGIS et n'est pas jugé.

## ACAL1205 : NON COCHABLE
- **Clic pendant le chargement : il ne compose rien. Montré.** À 2,1 s, le total est de 7 000 MAD et aucun panneau n'est ajouté (`ACAL1205-tot`).
- **Recomposition identique : montré.** Le nouveau clic, puis les relevés à 5 s et à 15 s donnent les lignes 4 et 6 et 53 100 MAD (`-tot-reclic`, `-apres5s`, JSON).
- **Message « Dimensionnement en cours — réessayez dans un instant » visible à l'écran : NON montré.**
  - Il est présent dans le DOM (`en_cours:1`), mais sous le bouton, hors du cadre de la capture.
  - La clause porte sur ce que le commercial voit.
- **Mode « Avec batterie » : non joué.**
- Tests nommés, retrouvés :
  - `DevisGeneratorEditBlocs.test.jsx` l.196 (describe ACAL1205), l.197 et l.234.
  - `DevisGeneratorGolden.test.jsx` l.73 et l.120.
- **Reste :** une capture avec le message dans le cadre (faire défiler), et le mode « Avec batterie ».

## ACAL1211 : SANS RÉSERVE
- **Phrase et lien : montrés.**
  - La phrase « chart-no-bills » renvoie « de la fiche du lead » vers `/crm/leads/100` (`ACAL1211-1` ; JSON `lienHref /crm/leads/100`).
  - Code : `ApercuSimulation.jsx` l.622-626.
- **Le clic ouvre la fiche dans le même onglet : montré** (`ACAL1211-2`, avec la puce « À compléter facture hiver »).
- **Avec des factures saisies, la phrase disparaît : montré** (JSON `phrase 0`, `ACAL1211-3`).
- Remarque optionnelle : « sur le champ » vient de la ligne du verdict des tests, pas du texte de la tâche. Le libellé du formulaire est « Facture Hiver / Facture Été (MAD/mois) » (`SectionEnergie.jsx`).

## ACAL1222 : DÉFAUT
- **Libellé premium dans le dialogue PDF : montré** (« Devis premium — options, analyse, garanties », `ACAL1222-2-dialogue`).
  - Tests : `DevisListPdfCi.test.jsx` l.80 et l.89, `DevisListPdfAgricole.test.jsx` l.90.
- **DÉFAUT : un jumeau n'a pas été mis à jour.**
  - Entrée : ouvrir le dialogue PDF d'un devis résidentiel premium.
  - Attendu (texte) : le dialogue dit la vérité sur le nombre de pages et ne promet plus 3 pages à un devis qui en rend 4.
  - Vu : la condition `pdf-etude-condition` du même dialogue dit encore « …; sinon le PDF garde ses 3 pages. ». Cette phrase vient de `frontend/src/features/ventes/previewPdf.js:17` et le test `DevisPdfDialog.noteCalcul.test.jsx:208` l'impose.
  - À noter : `devisListHelpers.js` dit encore 3 pages pour l'agricole et le C&I, ce qui sort du périmètre.
- **Cas du devis rendu en 4 pages : non reproduit.** Le devis de démonstration (9 lignes) rend 3 pages, et le devis 72 de la production est absent (POSTE pour ce seul cas).
- Le PDF lui-même est inchangé par construction : le changement ne touche que le front.
- Cosmétique : le titre du dialogue est collé au bord haut.

## ACAL1958 (rejugé) : NON COCHABLE
- **Vérification dans le code de l'affirmation « avant simulation inatteignable car le serveur simule à l'ouverture » : elle est FAUSSE dans cette formulation.**
  - D'après le docstring de `backend/django_core/apps/calepinage/services/simulation_auto.py`, le serveur met une simulation en file quand une pose COMPLÈTE est ENREGISTRÉE, via `layout.enregistrer_layout`. Une pose est complète quand le toit, les panneaux posés, le module et l'onduleur sont désignés, et que le mode et la fenêtre météo sont réglés.
  - Il ne simule pas à l'ouverture.
  - Il ne lance aucun job dans trois cas : pose incomplète, absence d'auteur, calepinage figé.
- **Les états du front se lisent ainsi :**
  - `production/chiffresServis.js::etatSimulation` : `simule` vaut vrai si le calepinage est simulé et non périmé ; `incomplet` vaut `simule && estIncomplet(total)`, c'est-à-dire `total.complete === false` avec un P50 servi (`BandeauProvenanceProduction.helpers.js::estIncomplet`).
  - Dans `EtapeResultats.jsx`, la branche `!simule && !enCours` rend `ResultatAvantSimulation` et `SimulationEnAttente`.
- **Conséquence : la trace se trompe d'étiquette.** Le calepinage 61 n'a jamais été simulé. Il affiche la carte sombre « Production pas encore calculée », « Lancer la simulation » et « Pour un résultat complet » (`ACAL1651-7-resultats`, capture ouverte) : c'est l'état AVANT SIMULATION (test `EtapeResultats.test.jsx` l.810-828, « carte sombre + Pour un résultat complet »), pas l'état incomplet.
- **Avant simulation : montré.** Le bouton « Préparer les documents » est présent, en 340×52 (`ACAL1651.json`, champ `btn`).
  - Le clic vers Documents n'a pas été joué dans cet état. Il est porté par le test `::pied : … bouton = action de l'étape, sinon URL de l'étape Documents` (l.213-226), qui teste le composant commun.
- **Complet : montré.** Le bouton fait 330×104 et le clic mène à Documents, où `cal-pret-a-envoyer` est présent (`ACAL1958-reprise-avant-simulation.png`, ouverte : « Simulation à jour · 19:36 », carte « Production la première année »).
  - Le nom de fichier « avant-simulation » est lui aussi trompeur : c'est l'état complet.
- **Gabarit : pas de défaut.**
  - `54-etape-resultats.css` l.148-153 fixe 330×104 quand une phrase de durée est présente : c'est la carte d'action de `Resultats.dc.html`, l.231 `width:330px`, étirée à la hauteur de la carte voisine.
  - Sans phrase, le bouton passe en 340×52. C'est voulu et commenté « ACAL1958 », et cohérent avec D-ACAL-179 (la maquette fait foi).
- **Incomplet (résultat simulé, `complete:false`, P50 « au plus ») : NON montré.** Sur la démo, il suffit d'une simulation servie avec une perte non comptée. Ce n'est pas un cas POSTE.
- **Reste :** obtenir un résultat simulé incomplet (simulation lancée alors qu'il manque une étape comptée), ouvrir Résultats à 1440×900, mesurer le bouton et cliquer vers Documents.

## ACAL1840 (rejugé) : NON COCHABLE
- **Le code décide.** Dans `client/vueClient.helpers.js`, `simulationDuDocument` (l.141) vaut `etatSimulation(resultat).complet`, avec une pose de la même taille.
  - Un résultat incomplet (`complete:false`) n'est donc pas « complet ». Il passe par la MÊME branche que l'absence de simulation : `tuilesClient` l.206-212, production de la conception, étiquette `ETIQUETTE_ESTIMATION`.
  - Le calepinage 61 (jamais simulé) exerce donc à l'écran exactement le chemin du cas incomplet.
- **Tuile unique « Estimation de la pose » : montré à 1440×900.** La capture `ACAL1840-reprise61-bureau.png` (ouverte) affiche « Votre toit produirait 6 818 kWh par an », la pastille « Estimation de la pose », 6 panneaux et 79 % ; aucun second chiffre de production, aucun « au plus » ni « borne haute ». La trace donne `motsInterdits=false` et un seul `client-tuile-kwh`. Le chiffre lui-même n'est pas jugé (faux PVGIS).
- **Entrée incomplète précise (P50 servi à 52 695, jamais affiché) : portée par test.**
  - `VueClient.test.jsx::tuilesClient : sans simulation à jour, production et part de la conception servie, JAMAIS celles du résultat publié…` (l.581) : entrée `INCOMPLET` avec `complete:false` ; étiquette attendue « Estimation de la pose » (l.588).
  - `::3D : la production est celle de la conception…` (l.672) : un seul `client-tuile-kwh`, et `not.toMatch(/52.695|au plus|borne haute/)`.
- **Taille 390×844 et comparaison avec `maquettes-v2/TelephoneClient.dc.html` (preuve PA4 du texte) : NON montrées pour cet état.** La trace le dit : « 390x844 non rejoue sur cal 61 ». Le passage précédent à 390 montrait l'état complet (« Simulation à jour »), pas la pastille « Estimation de la pose ».
- **Reste :** ouvrir `/calepinage/61/client` à 390×844, capturer, et comparer avec `TelephoneClient.dc.html`. Si le juge accepte que le test porte la clause du téléphone, le verdict devient AVEC TEST NOMMÉ. Je ne l'accepte pas : le test n'éprouve pas la mise en page.
