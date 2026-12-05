# Preuves T5 — Atelier et liste : petits écrans, tactile, mode sombre

Pile de revue (front 127.0.0.1:5251), compte anon_admin. Captures et scripts : `C:/dev/taqinor-pile-revue/tmp/preuves/T5/` (les captures citées y sont).

| id | verdict | clauses vues, texte lu | capture | reproduction (DEFAUT) |
|---|---|---|---|---|
| ACAL1276 | DEFAUT | Barre latérale repliée (64 px) et ouvrable (240 px) à 820 : vue. Clause « aucune icône de l'en-tête ne se chevauche » : fausse, les icônes de l'en-tête se superposent (positions du DOM concordantes). | a1276_liste.png, a1276_leads.png, a1276_entete_zoom.png, a1276_ouvert.png | Fenêtre 820 px, liste des calepinages ou des leads, regarder l'en-tête à droite. Largeur de la carte atelier à 820 non recapturée. |
| ACAL1643 | NON-JOUEE | À 1440 : 12 barres entières avec « F » / « E » et légende « F : facture · E : estimé (pointillé) » lues. À 375 : la saisie des 12 mois a échoué (champs non remplissables, 0 barre mesurée) ; la capture à 375 ne montre pas « Mes factures ». Clause 375 non prouvée. | f3_barres_1440.png ; f3_barres_375.png (n'affiche pas les barres) | — |
| ACAL1808 | DEFAUT | Chromium tactile 390 x 844, calepinage neuf, hors plein écran (document.fullscreenElement faux). 4 touchers : « Coin 1 placé… » puis « Coin 2 placé… », puis dès le 3e toucher « Touchez « Terminer le tracé » pour fermer le toit et lancer le calcul. » Ce texte (y 397) et la consigne « 2 · Touchez la carte pour poser chaque coin, puis « Terminer le tracé » » sont sous la carte « Casablanca / Localiser » : illisibles sur la capture. Les boutons « Terminer le tracé » / « Annuler le dernier point » (y 644, haut. 44) sont coupés par la barre d'outils et le tiroir (la capture ne montre que leur moitié haute). | g2_tap3.png, g2_tap4.png | Émuler iPhone, ouvrir un calepinage neuf (guidé, étape 1), toucher 4 points sur la carte, lire l'écran. |
| ACAL1815 | PROUVEE (avec réserve) | webkit iPhone 13, 390 x 664, première visite : `?onglet=horizon&mode=expert` ouvre le tiroir, titre lu « HORIZON LOINTAIN » ; après « Enregistrer les contraintes », message lu « Contraintes du site enregistrées pour ce projet. » à y 412-452, barre du bas à y 600 : le message ne passe pas dessous. Réserve confirmée : la bannière « Installer Taqinor OS » (y 578-637) couvre la barre du bas et le bas du tiroir. | h1_a.png, h1_b.png, h1_c.png | — |
| ACAL1819 | DEFAUT | À 390 x 664, titre et « + » sur une ligne, nom du premier calepinage au-dessus de y 664 : tenu. Clause « Filtres » : « Filtres » est sur une 3e rangée sous la recherche. Capture « avant » non disponible (aucun commit à comparer). | a1819_liste.png | Liste des calepinages à 390 x 664 en haut de page. |
| ACAL1825 | DEFAUT | Liste en clair et sombre à 1440 x 900 : jetons et tailles proches de la maquette, Ctrl K masqué dans la liste. Écarts : texte de « Nouveau calepinage » pas bleu nuit, bouton 188 x 44 contre 190 x 46 dans la maquette ; aucune planche v1 / v2 / réel produite. | a1825_light.png, a1825_dark.png, m1825_maquette.png | Liste 1440 x 900, comparer à la maquette Liste. |
| ACAL1828 | NON-JOUEE | En sombre 1440 x 900 : étape active, panneau, bandeau flou, quatre couleurs et rayons mesurés conformes. Manquent : assombrissement de la carte (imagerie satellite indisponible, non réalisable) et planche v1 / v2 / réel. | d1_toit_sombre_guide.png, d1_toit_sombre_expert.png, m1828_maquette.png | — |
| ACAL1925 | PROUVEE | Panneau Expert, clair et sombre : étiquettes au-dessus des champs, sélecteur « Module du pan » contenu dans son panneau (largeur 290). | e1_pan_light.png, e1_pan_dark.png | — |

## Autres observations (sans verdict)
- Mot coupé en milieu de mot, « AUTOCONSOMMAT / ION », observé durant le montage de Mes factures ; écran exact non classé : à vérifier.
- Premier chargement en iPhone : la fenêtre « Bienvenue chez Taqinor » puis la bannière « Installer Taqinor OS » s'empilent et masquent la barre du bas.
- Réponses 403 en console (une par chargement), sans effet visible.

## Objets créés
Leads « Preuve-T5 … » et calepinages associés : leads 1405, 1412, 1416, 1418, 1419, 1421 ; calepinages 141, 143, 146, 148, 149, 151 (d'autres créés par les scripts de mesure précédents). Aucun devis, aucune écriture catalogue ou société.
