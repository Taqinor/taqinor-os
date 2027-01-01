# Verdict des maquettes contre les 38 exigences (01/01/2027)

Juge : un agent qui n'a rien dessiné. Jugé contre `../recherche/SYNTHESE-RECHERCHE.md` § 5, pas contre le brief. Méthode : les 11 captures
regardées ; les 11 HTML rendus dans Chromium (script de mesure à part : couleurs, tailles, cibles, écarts) ; `capturer.cjs` rejoué sur une
copie (11 OK sur 11) ; deux captures passées en gris ; le code lu pour l'accueil d'aujourd'hui. Aucun écran réel, aucun essai avec une personne.

**Compte : 25 jugées = 6 TENUES, 12 EN PARTIE, 7 NON TENUES ; 7 hors maquette ; 6 rejetées par la recherche.**
Une exigence « non dessinée » est comptée NON TENUE : le fondateur ne peut pas la voir, donc pas la décider.

## Verdicts

| id | Verdict | Maquette | Preuve visible |
|---|---|---|---|
| E1 | TENUE | 6 accueils | bande « À traiter » au-dessus de la grille, chaque ligne avec son nombre est un lien |
| E2 | EN PARTIE | Directeur (2), Technicien (2), Commerciale (2) | aucun décimal ni montant ; mais « 3 visites aujourd'hui » chez Reda ne dit pas de qui (ce sont celles de Youssef, 09:30 et 14:00, et de Salma, 15:00), et sous les tuiles « 4 en retard » et « 1 refusée » ne disent pas quoi. **Chiffres contradictoires : 4 relances en retard « dans l'équipe » chez Reda, 5 chez Salma seule** |
| E4 | EN PARTIE | Approbations (2) | ordre juste (5, 4, 2, 1, 0, 0 jours, retard d'abord), groupe « En retard (2) » ; « en retard » n'est défini nulle part (code : 3 jours ouvrés ou plus par défaut, `reporting/approbations.py::_enrichir_urgence`) |
| E5 | EN PARTIE | Directeur téléphone | 4 lignes, dernière ligne finie à 465 px sur 844, grille dessous ; « voir tout » au-delà de 4 lignes : pas dessiné |
| E6 | EN PARTIE | Accueil vide | « Rien ne vous attend. » est clair ; « non chargé », l'attente et la boîte d'approbations vide : pas dessinés |
| E7 | TENUE | Commerciale, Technicien | seulement leurs relances, visites et demandes ; aucun chiffre de société |
| E9 | EN PARTIE | 6 accueils | 20 tuiles de Reda et 12 de Salma dans l'ordre du registre (inventaire I1 § 3) ; **Youssef : CRM et VENTES ont disparu, TÂCHES et PRISE EN MAIN sont apparues** alors qu'il n'y a pas droit (`TECHNICIEN_PERMISSIONS` sans `taches_voir` ; tuile « Prise en main » réservée à `users_gerer`). Les sections Favoris et Récents d'aujourd'hui (`appSearch.js::grouperApps`) sont fondues en une seule grille, sans le dire |
| E11 | NON TENUE | Technicien (2) | le bouton est « Voir ma journée » ; aujourd'hui l'accueil offre « En route — nom · heure », « Arrivé — … » ou « Reprendre la visite — … » en un toucher (`HomeMenu.jsx`, boutons `visiteADemarrer` et `visiteCommencee`). **La maquette ferait perdre ce geste** |
| E12 | NON TENUE | aucune | la grille intacte quand une source est en panne n'est pas dessinée |
| A1 | TENUE | Approbations bureau | « Avance de 2 000 DH… · Demande libre » est dans la file et dans le « 6 » |
| A2 | EN PARTIE | Approbations (2) | « À décider (6) » compte ce que Reda décide ; aucun compte sans droit de décision n'est dessiné |
| A3 | EN PARTIE | fiche téléphone, bureau | quoi, qui, combien, depuis quand, pourquoi, pièce : présents ; ouvrir puis décider = 2 touchers sans changer d'écran. Manquent les **alertes** (ni une alerte, ni « aucune »), et la seule fiche dessinée est un achat : rien pour la remise (total du devis avant et après), le document, le chantier, la demande libre |
| A4 | NON TENUE | aucune | aucun endroit pour retrouver une décision déjà prise et la retirer, ni pour dire pourquoi ce n'est plus possible |
| A5 | TENUE | refus téléphone | motif obligatoire, « Refuser » inactif tant qu'il est vide, « Omar recevra ce motif tel que vous l'écrivez ». Le pied doit citer H11 : c'est faux aujourd'hui pour une automatisation |
| A6 | NON TENUE | aucune | l'onglet « Délégations » n'est qu'un titre ; ni date de fin, ni ligne reçue d'un délégant, ni « au nom de » |
| A8 | EN PARTIE | Approbations bureau | cases et « Tout cocher » gardées ; aucune vue avec une sélection : ni nombre choisi, ni bouton du lot, ni résultat par ligne |
| A10 | EN PARTIE | Approbations (3) | tailles et écarts tenus, textes tenus ; **le bouton « Approuver » n'atteint pas 3:1** contre la carte blanche (mesures plus bas) |
| A11 | NON TENUE | aucune | « Mes demandes (2) » est un titre d'onglet ; l'état et le nom de qui doit décider ne se voient nulle part |
| A12 | NON TENUE | aucune | **aucune confirmation dessinée, ni pour le lot, ni pour ce qui ne se défait pas** ; les cartes offrent le même « Approuver » direct pour un achat, une remise et un contrat |
| A17 | NON TENUE | aucune | « Demander un complément » n'apparaît dans aucun des quatre écrans ; le geste existe aujourd'hui (`ApprobationsPage.jsx::demanderComplement`) |
| A18 | EN PARTIE | Approbations (2) | « Réquisition RQ-0142 approuvée · Annuler » (bouton de 48 px), mais en bandeau bas et non à la place de la ligne ; rien ne montre le temps qui reste ni que l'effet n'est pas encore parti |
| B1 | TENUE | 11 | 3 tailles (22/16/13 ou 22/15/13), rapport au texte 1,38 à 1,47, 0 espacement hors multiples de 4, 0 ombre |
| B2 | TENUE | Approbations (2) | chaque carte est titrée par la demande ; la carte sans montant ne laisse ni vide ni « — » |
| B3 | EN PARTIE | Technicien (2) | en gris, « En retard », « Approuver » et « Refuser » restent lisibles ; mais « refusée » est en rouge, couleur réservée au retard et à l'urgent |
| B6 | EN PARTIE | Approbations (2), Directeur (2) | « Depuis 2 jours ouvrés », sans couleur : bien ; **« En retard, 5 jours ouvrés » se lit « 5 jours de retard »** alors que c'est l'attente (au seuil de 3 jours, le retard est moindre). Même doute sur l'accueil : « La plus ancienne : 5 jours ouvrés » |

**Hors maquette** (comportement, serveur ou épreuve à part) : E8, E10, A7, A9, A13, A19, B5.
**Rejetées, et rien de contraire n'est dessiné** : E3, E13, A14, A15, A16, B4.

## Mesures (rendu Chromium, rapport de luminance WCAG)

| Ce qui est mesuré | Résultat | Seuil |
|---|---|---|
| Textes sur nuit, le plus faible : `#8d96b4` sur `#0b1226` (champ de recherche) | 6,34 | 4,5 tenu |
| Rouge sur nuit `#ff8a7a` / sur blanc `#c0392b` | 8,12 / 5,44 | 4,5 tenu |
| Textes sur clair, le plus faible : `#5a6488` sur `#f5f4f0` (pied) | 5,28 | 4,5 tenu |
| Point séparateur « · » `#8d96b4` sur blanc / sur ligne choisie | 2,94 / 2,33 | décoratif, pas un écart |
| « Refuser » (contour), champ du motif, cases à cocher sur blanc | 5,81 | 3 tenu |
| Champ de recherche, avatar sur nuit | 3,36 | 3 tenu |
| **« Approuver » laiton sur carte blanche : fond / bord** | **1,89 / 2,49** | **3 NON tenu** (texte du bouton : 10,37) |
| **« Approuver » bleu pâle (cartes 2 et suivantes) : fond / bord** | **1,26 / 1,67** | **3 NON tenu** (texte du bouton : 8,45) |
| Hauteur de Approuver et Refuser | 48 px partout | 48 tenu |
| Écart entre les deux : file / fiche téléphone / bureau | 8 / 12 / 12 px | 8 tenu |

Nuance : WCAG 1.4.11 accepte un bouton reconnu par son seul texte ; c'est notre exigence A10 (« contraste 4,5 et 3 ») qui n'est pas atteinte.

## À changer ou ajouter AVANT de montrer au fondateur, par ordre

1. **Accueil-Technicien (2)** : bouton laiton « En route — Villa Idrissi · 09:30 », « Voir ma journée » en second ; ajouter l'état « Reprendre la visite ». (E11)
2. **AJOUTER la vue de confirmation** : une pour ce qui ne se défait pas, une pour le lot (nombre choisi, effet, montant, personnes, puis résultat par ligne). Sans elle, H8 se décide à l'aveugle. (A12, A8)
3. **AJOUTER « Mes demandes »**, vue par Youssef ou Salma : ce que j'ai demandé, l'état, « attend la décision de … » ; c'est aussi la vue d'un compte qui ne décide rien. (A11, A2, H4)
4. **Chiffres** : relances de l'équipe chez Reda au moins égales aux 5 de Salma ; « 3 visites de l'équipe aujourd'hui » ; sous les tuiles, dire quoi (« 5 relances en retard ») ou retirer. (E2)
5. **Accueil-Technicien (2)** : remettre les 12 vraies tuiles (CRM et VENTES ; ni TÂCHES ni PRISE EN MAIN) ; pour tous, garder les sections Favoris et Récents ou dire qu'elles partent. (E9)
6. **AJOUTER la fiche d'une demande libre** (l'avance de Youssef) avec « Demander un complément ». (A17, A3, H6)
7. **Approbations (4)** : écrire « En retard · attend depuis 5 jours ouvrés » et, une fois par écran, « en retard : 3 jours ouvrés ou plus ». (B6, E4)
8. **Approuver** : un bord à 3:1 ou plus sur les deux styles (le bord `#5a6488` de « Refuser » donne 5,81). (A10)
9. **AJOUTER l'état « non chargé »** sur l'accueil (une ligne dit « Visites : non chargé, réessayer », la grille reste) et dans la boîte, avec la boîte vide. (E6, E12)
10. **Approbations (2)** : poser « Approuvé — Annuler » à la place de la ligne, avec le temps restant ; montrer où l'on retire plus tard une décision. (A18, A4, H8)
11. **Fiches** : une zone d'alerte (ou « aucune alerte ») ; une fiche de remise avec le total avant et après. (A3)
12. **AJOUTER « Délégations »** : suppléant, date de fin, et une ligne décidée « au nom de ». (A6, H5)
13. **Petites corrections** : « refusée » sans rouge (B3) ; « voir tout » quand il y a 5 familles (E5) ; pied du refus : ajouter H11 (A5).

Indispensables pour que les questions H1, H4, H6 et H8 soient posées honnêtement : 1 à 6 et 10. Le reste peut suivre.

## FACULTATIF
- Au téléphone, la première carte a un « Approuver » laiton et les autres un bleu pâle : le même geste semble avoir deux sens.
- Accueil vide de Salma : « relance, visite ou tâche », alors qu'elle n'a pas l'app Tâches ; « relance ou visite » suffit.
- Les fiches placent la source et le numéro au-dessus du titre ; les cartes font l'inverse.
- Bureau de Salma et de Youssef : le tiers bas de l'écran est vide ; les tuiles pourraient tenir sur deux rangées plus grandes.
