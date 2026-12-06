# Verdicts R84 (Toit) — vérificateur de preuves, 06/12/2026

Trace : `docs/audits/acceptation/ACAL/traces/2026-12-06/preuves-R84.md`, code servi `c1ac88ed8`. Mission : `missions-R84-suite.md` § R84.
Commits de correction cités, tous ancêtres de `c1ac88ed8` (`git merge-base --is-ancestor <sha> c1ac88ed8` → 0) : `2fac176f4`, `4e2902b6c`, `55dcc5b92`, `4c856cb66`, `b9a1cf43b`.
Décisions : `decisions.yml` ne cite aucune des dix tâches (grep des identifiants et des sujets « 2,4 m », « porteeEntrePieds », « PhotoSiteCalage », « provenance du poteau » : vide). D-ACAL-228 (règle générale : un refus dit en clair ce qui manque et dans quel champ) couvre le sujet du message d'ACAL496.
Captures ouvertes par moi : `j3_1_sansheure.png`, `j3b_3_poteau_bloc.png`, `j3c_5_repris_bloc.png`, `j4b_1_vide_sud_0.png`, `j4b_2_27_sud_0.png`.

| tâche | verdict | preuve | reste |
|---|---|---|---|
| ACAL1422 | non cochable | trace (DEFAUT) | toit à 312 px, 32,6 % de la partie visible, au lieu de « au moins 40 % » : `vueFermetureToit.ts::cibleFermetureToit` (la maquette est à environ 35 % : seuil ou maquette, à trancher) |
| ACAL1904 | non cochable | trace (DEFAUT) | coordonnées posées : `#rp9-search` passe de 44 à 188 px, le 1er clic de tracé tombe dans `#rp9-image-date` sans poser de coin : `mapDraw.ts::ensureImageCaptureFields` + `50-coque-atelier.css` (`#rp9-search`) ; « adresse géocodée » non jouée (pas de clé) |
| ACAL1407 | non cochable | trace (DEFAUT) | les trois lectures divergent (bloc 9,4 % / note −6 % ; poteau 0,1 % / note « aucune heure masquée ») : `shadingUi.ts::renderList` (`Math.round((1 - ctx.shadeAnnualFactor) * 100)`) ; la partie « non figé après Effacer » est vue |
| ACAL551 | non cochable | trace (DEFAUT) | pendant le glisser, la cause écrite (`#rp9-layout-note` y 1592, `#rp9-free-measure` y 886) est hors de la fenêtre de 900 px : seule la couleur se voit : `layoutEditor.ts` (l.2364, `layoutNoteEl` / `freeMeasureEl`) |
| ACAL1445 | non cochable | trace (ÉLOIGNÉ clair et sombre) | toit à environ 2 % de la carte, cotes superposées, forme « 2 pans » non surlignée, boutons de pente coupés : écarts listés dans la trace |
| ACAL496 | non cochable | R72 + R84 | refus « sans date » jamais vu sur le code corrigé (`4c856cb66` a réécrit ce refus) |
| ACAL500 | **sans réserve** | R41 + R84 | — |
| ACAL1410 | non cochable | R72 + R84 | « Agadir » + Localiser centre la carte : non joué (pas de clé de géocodeur) |
| ACAL579 | non cochable | R69 + R84 | 2,7 m joué au lieu des 2,4 m du texte, sans décision ; « rouvrir : 7 » et « visionneuse : 13 » non joués |
| ACAL1443 | non cochable | R41 + R84 | jumeau `PhotoSiteCalage.jsx` (l.599) toujours en `<input type="file">` natif |

## ACAL496 — soleil de prise de vue : date ET heure exigées
Clauses : (a) une ombre sans date est refusée, avec le message ; (b) une ombre sans heure est refusée, avec le message ; (c) avec la date et l'heure, hauteur = ombre × tan(élévation) et la ligne « soleil à X° le JJ/MM à H h solaire » ; (d) une heure illisible ou hors 0-24 est refusée sous le champ.
- (b) vue sur `c1ac88ed8`. `j3_1_sansheure.png` : date 2026-03-15 et source remplies, heure vide, bulle « Renseignez l'heure solaire de prise de vue de l'image (champ « Heure solaire de l'image ») avant de mesurer une ombre. », aucun trait d'ombre. `j3.json` `b1_sansheure_clic1` / `b2_…clic2` : même texte, accès solaire 100 %. Le texte diffère de la phrase du plan (« la date et l'heure ») : c'est couvert par D-ACAL-228 (dire quel champ manque).
- (c) vue sur `c1ac88ed8`, pendant ACAL1407 : ombre de 30 m → « hauteur estimée ~28,8 m (… soleil à 43,8° le 15/03 à 10 h solaire) ». J'ai refait le calcul : 30 × tan 43,8° = 28,8.
- (d) vue en R72 (heure 25 refusée), avant `4c856cb66`, mais ce commit ne touche pas la validation du champ d'heure (`git show --stat` : imageCapture, mapDraw, shadingUi::imagerySun).
- (a) **jamais vue sur le code corrigé.** R72 l'a vue avant `4c856cb66`. Or ce commit réécrit précisément ce refus (`shadingUi.ts::imagerySun` sert maintenant « Renseignez la date de la photo (champ « Date de la photo ») avant de mesurer une ombre. »). Il existe un test non vu vert, `shadingUi.test.ts` « R72 D1 — refus d'une ombre : le champ qui manque est nommé » (l.1488). Il ne suffit pas : la clause se rejoue à l'écran (D-ACAL-183 ne s'applique pas).
**Geste :** copie 639 (ou neuve), Expert > Toit. Vider « Date de la photo », laisser l'heure à 10, armer « Mesurer une hauteur par son ombre », faire deux clics. Attendu : le refus nomme la date et aucune ombre n'est ajoutée. Puis rejouer avec la date remplie et la source vide.
Verdict : **non cochable**.

## ACAL500 — genre « poteau »
Clauses (« fini quand » et G/W/T) : un poteau de 8 m × 0,3 m posé au clic ; il fait de l'ombre dans le calcul (l'ombrage annuel baisse) ; il survit à l'enregistrement ; sans diamètre, « diamètre à saisir — aucune ombre calculée » ; sans hauteur, aucune ombre.
- Vu en R41 (verdict `verdicts-R41-R83.md` l.18) : sans hauteur, sans diamètre, poteau 8 / 0,3 qui ombre en décembre, survie à l'enregistrement et à la réouverture (8,0 / 0,3, mêmes chiffres). La seule réserve était « l'ombrage annuel baisse » jamais vu (mois fixé sur décembre).
- Levée en R84 sur `c1ac88ed8`. `j3b_3_poteau_bloc.png` (ouvert) : sélecteur sur « Année entière », « moyenne du pan 99,9 % … du plus ombragé 99,6 % », « Ombrage du pan : 0,1 % … (année entière) », « 5 module(s) sur 20 couvert(s) ». La trace donne 100 % / 0 % avant le poteau (même pan : `j3_1_sansheure.png` → `j3.json` `acces` « 100 % … 0 % »). Après rechargement et reprise du brouillon, `j3c_5_repris_bloc.png` (ouvert) montre de nouveau 99,9 % / 0,1 % et 5 modules.
- Aucune correction d'ACAL500 entre R41 (`702c2e3f5`) et `c1ac88ed8`. Les commits qui touchent l'environnement (`0fc25a6ac`, `f5c4b890d`, `aa23c9efc`, `a4c778bd2`) portent sur le focus, les libellés, la haie et les bords.
- La « provenance » relevée par le relecteur n'est **pas une clause du plan** : le texte d'ACAL500 ne demande que la hauteur et le diamètre. Seule la mission l'ajoutait. Ce n'est pas une réserve.
Verdict : **sans réserve** (preuves R41 et R84).

## ACAL1410 — champ d'adresse en Guidé
Clauses : un champ visible et utilisable de 44 px, avec Localiser, sur un calepinage neuf en Guidé ; il disparaît à la fermeture du contour ; rien ne change en Expert ; preuve en direct « Agadir + Localiser : la carte se centre » ; capture à côté de `Main.dc.html`.
- Vu : 721 × 44 et Localiser 99 × 44 (R72 et R84) ; 0 × 0 une fois le toit posé et Expert 713 × 44 (R72, joué après `55dcc5b92`) ; champ vidé, « Agadir » saisi seul (R84) ; capture placée à côté de la maquette (R84).
- **Non joué :** le centrage sur Agadir (géocodeur en 403, clé factice). Un test s'en approche sans porter la clause : `apps/web/tests/estimatorRuntimePro10Pro11.test.ts` « sélectionner une suggestion vole vers son centre » (W93). Il porte sur la sélection d'une suggestion, pas sur le bouton « Localiser ». La clause se joue avec une clé, comme l'ont dit lot22-d et R72.
**Geste :** pile avec une vraie clé MapTiler, Guidé, calepinage neuf, vider le champ, taper « Agadir » puis Localiser : la carte se centre (relever centre et zoom).
Verdict : **non cochable**.

## ACAL579 — triangles de pied à la portée saisie
Clauses : 13 triangles sans portée ; 7 avec 2,4 m et une source (pas de 1,15 m) ; rouvrir le dossier : 7 ; vider : 13 ; visionneuse client : 13 ; refus d'une valeur ≤ 0 ou sans source.
- Vus à l'image (j'ai compté moi-même) : `j4b_1_vide_sud_0.png` montre 13 socles sous les 12 modules ; `j4b_2_27_sud_0.png` en montre 7, un tous les deux modules. Le retour à 13 après avoir vidé le champ est affirmé par la trace (`j4b_3`, non ouvert par moi). Refus et relecture vus en R69.
- **Valeur différente du texte :** le texte dit 2,4 m, la pile a joué 2,7 m (pas de module 1,323 m : à 2,4 m, k = 1, donc 13). Aucune décision ne couvre cet écart (grep `decisions.yml` et `reponses-fondateur-0612*` : vide). La mission le renvoie elle-même au fondateur.
- **Non joués :** « rouvrir : 7 » et « visionneuse client : 13 ». Les deux se jouent sur la pile, avec une mission SIMULE puis un devis (R85 / R88) : un test nommé ne peut pas les remplacer.
**Reste :** une décision sur 2,4 m contre 1,15 / 1,323 m (amender le texte ou fixer le pas). Puis le geste : enregistrer avec 2,7 m (simulation), rouvrir, compter 7 en vue Sud ; créer un devis, ouvrir la visionneuse client, compter 13.
Verdict : **non cochable**.

## ACAL1443 — champs de la date de la photo et du plan importé
Clauses : les champs ont une bordure, un fond et 44 px, comme Adresse (date de la photo et plan importé), en clair et en sombre ; le sélecteur de fichier est en français ; les titres ne sont pas coupés ; le jumeau `PhotoSiteCalage.jsx` reçoit le même correctif s'il est identique.
- Date de la photo : vue en R41, clair et sombre (`verdicts-R41-R83.md` l.19). En R84, `j3_1_sansheure.png` (ouvert) montre aussi les deux champs bordés, à la hauteur du champ Adresse.
- Champs de calage du plan importé : mesurés en R84 (DOM, `j6b.json` / `j6c.json`, non rouverts par moi) : 44 px, bordure et fond identiques à `#rp9-address` dans chaque thème. Le décalage de 21 px du champ Distance et les boutons de 28 à 36 px ne touchent pas une clause de champ.
- **Défaut qui demeure :** le jumeau `frontend/src/features/calepinage/PhotoSiteCalage.jsx` l.599 sert encore `<input type="file" accept=".jgw,.pgw,.wld" className="mt-1 block"` natif. `PlanImporteCalage.jsx` l.60-78 porte, lui, le bouton français « Choisir un fichier ». La tâche dit « même correctif si identique » ; c'était déjà la réserve (2) du verdict R41 ; R84 n'a pas ouvert ce jumeau ; aucune décision.
**Reste :** appliquer le même sélecteur au jumeau, puis capturer la photo de site, clair et sombre.
Verdict : **non cochable**.

COCHABLES: ACAL500=preuves-R84.md
