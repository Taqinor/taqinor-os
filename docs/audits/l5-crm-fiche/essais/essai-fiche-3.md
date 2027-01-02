# Essai 3 de la fiche du lead

Code servi : `c48502f44`, identique à chaque contrôle jusqu'à 01:23 UTC le 02/01/2027. ERP d'essai `http://127.0.0.1:5260`. Captures et scripts dans `essai-fiche-3/`.
Leads d'essai : 2679 (presque vide), 2680 (moyen), 2681 (professionnel), 2686, 2687, 2689 (signé), 2694 et 2695 (signés pendant l'essai, sur mes propres devis), 2696 (opposé), 2697 (notes arabes), 2706, 2707 (créés).
Un autre relecteur utilisait l'ERP en même temps : les durées sont des mesures sous charge partagée.

## En bref

La fiche est proche de la maquette et la plupart des défauts de l'essai 2 sont corrigés. Elle n'est pas prête : sur un lead signé elle affiche une puissance qui n'est pas celle du devis signé, une heure dans une note arabe s'affiche à l'envers, et une erreur de saisie disparaît alors que la valeur n'est pas enregistrée.
Tâches : 27 tenues, 7 non tenues, 1 partielle, 2 non jouées, sur 37.

## A. Défauts de l'essai 2

| Point | Lead | Taille | Thème | Verdict | Mesure | Capture |
|---|---|---|---|---|---|---|
| 1 WhatsApp de la barre du pouce | 2681 | 390 | clair, sombre | CORRIGÉ | texte prêt, requête 200, ligne au fil, aussi en commercial | `s5-wa-c`, `s5-wa-s`, `s12-pouce1`, `s12-pouce2` |
| 2 Clavier sur le champ | 2680 | 390 | deux | CORRIGÉ | clavier simulé par la hauteur ; champ à 330–418 px sur 480 | `s5-clavier-*`, `s9-note` |
| 3 Puissance périmée | 2680, 2695, 2697 | 1440 | clair | CORRIGÉ, réserve | « ancien chiffre, recalcul en cours… » en 1,5 à 3 s (9,8 s une fois) ; nouveau chiffre après 28 à 66 s ; encore annoncé à 60 s sur 2695 | `s4-rc-*` |
| 4 Création sans contact | 2707 | 1440 | clair | CORRIGÉ | refusée : « Indiquez un moyen de contact : téléphone ou e-mail. » | `s8-sans` |
| 5 Conflit entre deux personnes | 2680 | 1440 | clair | CORRIGÉ | bandeau seul, sans message contraire | `s8-conflit`, `s8-conflit2` |
| 6, 7 Place au téléphone, barre du pouce | tous | 390 | deux | CORRIGÉ | | `b-*` |
| 8 Groupes ouverts | 2680, 2681 | 1440, 390 | deux | PARTIEL | ordinateur propre en lecture ; téléphone : « 18500.00 », « 650000.00 », « 2.00 », « 80.00 », « 212600997102 » + « Forme normalisée : +212600997102 » | `s9-pro-o3` à `o6`, `s9-moyen-o3` |
| 9 Prochaine action en double | 2680 | 390 | clair | TOUJOURS LÀ | « Origine et suivi » répète « Contact · WhatsApp · Message d'identité · 01/01/2027 18:43 ». Historique en double : non recontrôlé | `s9-moyen-o6` |
| 10 « 5 sur 5 » et « Il manque » | 2681 | 1440, 390 | deux | CORRIGÉ | « 5 sur 6 · 1 manque » | `s12-pouce2` |
| 11 Lenteur | 2680 | 1440, 390 | clair | PARTIEL | une seule lecture du lead ; étape lisible en 5,1 à 8,7 s (voir C) | `s9veille.json` |
| 12 Adresse directe à l'ordinateur | 2680, 2681 | 1440, 1366 | deux | CORRIGÉ | | `b-*`, `s9-1366-*` |
| 13 « avec batterie » sans souhait | 2680 | 1440 | clair | CORRIGÉ | « Puissance, sans ou avec batterie 5,72 ou 11,44 kWc » | `s12-pj` |
| 14 Texte du journal WhatsApp | 2680, 2681 | 1440, 390 | deux | TOUJOURS LÀ, 2 passages ou plus | « WhatsApp ouvert — touche « Message d'identité » (cadence contact) : message préparé ; la touche reste à faire… » au lieu de « Discussion ouverte » | `s12-wa2`, `s12-pj` |
| 15 « Froid » sans motif | 2680 | 1440, 390 | clair | CORRIGÉ | | `s7-froid` |
| 16 Nom vidé | un lead à moi | 1440 | clair | CORRIGÉ | « Nom requis » en rouge, groupe « à corriger », bandeau ; l'en-tête montre « ? » | `s10-nom` |
| 17 Menu des étapes | 2680 | 1440, 390 | deux | PARTIEL | ordinateur fidèle ; feuille du téléphone : pastilles au lieu des barres | `s7-menu`, `s5-etape-c`, `s5-etape-s` |
| 18 « à régler par l'administrateur » | 2681 | 1440, 390 | deux | CORRIGÉ | mais dit deux fois, sur deux lignes | `s11-dc-pro` |
| 19 Cibles de moins de 44 px | 2681 | 390 | clair | PARTIEL | étoile corrigée ; liens « Paramètres » 61×16 et « Produits » 44×16 | `s9tel.json` |
| 20 Boutons orphelins | 2680, 2681 | 390 | deux | PARTIEL | « Tout le détail » est sur la ligne des filtres ; « Nouveau devis (édition complète)… » et « Appliquer un plan » seuls sur leur ligne | `s9-moyen-o1`, `s11-dc-moyen`, `s11-relance-telmoyen` |
| 21 Formulaire de création | — | 1440, 390 | clair | PARTIEL | les 7 repères mènent au bon endroit ; au téléphone pied collé au bord, interrupteur déformé | `z-cree`, `s10-rep6` |
| N1, N2 Puissance à la signature | 2694, 2695 | 1440 | clair | CORRIGÉ | fenêtre « Signé » et fiche d'accord juste après, 2 leads (ensuite : D1) | `s1-*-2signe`, `s1-s3a-4apres`, `s1-s3b-4apres` |
| N3 Carte « Relance » en sombre | 2680, 2681 | 1440, 390 | sombre | CORRIGÉ | 0 texte sous le seuil de contraste | `s11-relance-burmoyen`, `-burpro`, `-telmoyen`, `-telpro` |
| N4 Vide sous l'étape au téléphone | tous | 390 | deux | CORRIGÉ | | `s12-pouce2` |
| N5 « Ne plus contacter » | 2694, 2696 | 1440 | clair | PARTIEL | menu ⋯ : confirmation et « Annuler ». Case de la fiche : voir D4 | `s3-npc-conf`, `s8-case1`, `s8-case10` |
| N6 Saisie express | 2706, 2707 | 1440 | clair | CORRIGÉ | doublon nommé avec « Ouvrir » en 2 s ; la fiche s'ouvre après création | `s8-doublon`, `s8-cree` |
| N7 Chevauchement dans Énergie | 2679, 2680, 2681 | 1440, 1366 | clair | CORRIGÉ | 0 chevauchement, 0 texte coupé | `s11.json` |
| N8 Énergie sous « Le reste » | les mêmes | 1440, 1366 | clair | CORRIGÉ | écart constant de 16 px, 6 cas sur 6 | `s11.json` |
| N9 « Tout ouvrir » à l'ordinateur | 2680, 2681 | 1440, 1366 | clair | CORRIGÉ | un titre suivi de ses champs | `s9-1366-moyen1`, `-pro1`, `-pro2` |
| N10, N12 Questionnaire, détails | 2680 | 1440 | clair | CORRIGÉ | | `b-*` |
| N11 « Fait » et « Sauter » gris | 2689, 2695 | 1440 | clair | CORRIGÉ | « « Fait » et « Sauter » attendent le jour prévu (lundi 4 janvier). « Reporter » change la date. » | `s12-prix`, `s12-signe` |

## Tâches à jouer

| Tâche | Verdict | Mesure | Capture |
|---|---|---|---|
| L5F-115 | NON JOUÉ | la liste et le kanban ne montrent aucun montant de devis ; pas de comparaison possible partout | `s10-mt-liste` |
| L5F-137 | TENU | lead 2686 | `s1`, `s2` (JSON) |
| L5F-140 | NON TENU | 5 requêtes en 60 s, texte gardé, « ✓ Enregistré » seul en 1,0 s au retour ; mais plusieurs messages à la fois (D6) | `s8-panne`, `s8-panne-retour` |
| L5F-194 | TENU | 1440 : étape, action, note et Énergie apparaissent à leur place, 0 px ensuite, 3 leads (téléphone : voir 285) | `s14.json` |
| L5F-197 | TENU | 7 repères sur 7 ; la barre sort de la vue une fois descendu | `s10-rep6` |
| L5F-199 | TENU | l'étape apparaît directement à l'opacité 1, aucun voile dessus, pas de 50 ms, 6 ouvertures (1440 et 390) | `s14.json` |
| L5F-212, 215, 221, 222, 223, 225, 226, 227, 230 | TENU | | `s7-*`, `s9-*`, `b-*` |
| L5F-216 | NON TENU | « échéance 2027-01-01 », « 1 activité(s) ouverte(s) », « 0 pièce(s) jointe(s) » | `s11-relance-burmoyen` |
| L5F-217 | TENU avec réserves | textes techniques restants dans le fil | `s12-pj` |
| L5F-218 | TENU | 13 sur 14 puis 14 sur 14, saisie enregistrée | `s10-fl0`, `s10-fl1` |
| L5F-219 | TENU | un seul bouton or ; aucun tableau vu | `s12-pj` |
| L5F-220 | TENU | écriture, Ctrl+Entrée, pièce jointe PNG enregistrée | `s12-pj` |
| L5F-224 | NON TENU | « 18:30 » affiché « 30:18 » (D2) ; téléphone, date et montants bons | `s8-ar`, `z-ar` |
| L5F-231 | TENU | 2 gestes, 0,99 s, « Annuler » au-dessus de la barre, étape rendue | `s9-etape` |
| L5F-235 | NON JOUÉ en entier | aucun modèle dans l'ERP d'essai : « Aucun modèle de message. Ajoutez-en dans les Paramètres. » | `s10-msg` |
| L5F-236 | TENU | 35 à 40 ms | JSON |
| L5F-238 | NON TENU | voir D3 | `s7-faux`, `s8-deux` |
| L5F-240 | TENU | carte « La fiche », 9 lignes de 48 px, 924 px au total ; « Devis et conception » s'ouvre avec ses boutons | `s11-dc-moyen`, `s11-dc-pro` |
| L5F-241 | TENU | trois boutons de 52 px, un seul or | `s9-note`, `s12-pouce2` |
| L5F-242 | NON TENU | 390 : liens de 16 px ; 1024 tactile : champs de 36 px et liens de 16 px | `s9tel.json`, `s91024.json` |
| L5F-245 | PARTIEL | décalage total de page faible (0,0035 au plus par saut), mouvements de 120 ms ; mais le squelette disparaît 1,0 à 1,5 s avant l'arrivée de la fiche, 6 ouvertures sur 6 (mesure, pas de capture de cet instant) | `s14.json` |
| L5F-258, 259, 261, 262, 263, 280 | TENU | | `s1-*`, `s2-*`, `s8-*` |
| L5F-260 | NON TENU | voir D1 | `s2-signe-brouillon`, `s8-d1`, `s12-prix` |
| L5F-285 | NON TENU | 390 : la carte « La fiche » remonte de 8 px, 1,4 à 1,8 s après l'affichage, 3 leads sur 3 (687→679, 752→744, 671→663) | `s14.json` |

## Défauts, du plus gênant au moins gênant

- **D1, majeur, 2 leads (260, 229, 284). Un lead signé n'affiche plus la puissance signée.** 2695 : accepté 7,87 kWc (75 500 MAD), puis un brouillon plus récent : la fiche dit « 14,3 kWc, 20 panneaux » à côté de « 2 dont 1 accepté ». 2694 : accepté 5,72 kWc (42 500 MAD), facture modifiée ensuite : « 12,15 kWc, 17 panneaux ». Attendu : la puissance du devis accepté. `s2-signe-brouillon`, `s10-3b`, `s12-prix`, `s8-d1`
- **D2, majeur, 2 mesures (224). Heure à l'envers dans une note arabe.** « 18:30 » s'affiche « 30:18 », dans la note épinglée et dans le fil : un rendez-vous peut être manqué. `s8-ar`, `z-ar`
- **D3, majeur, 2 passages (238). Une erreur de saisie disparaît sans être réglée.** E-mail refusé, puis latitude 999 refusée : l'erreur de l'e-mail s'efface, le bandeau dit « 1 champ à corriger », et l'e-mail n'est pas enregistré. `s7-faux`, `s8-deux`
- **D4, moyen, 2 passages (N5). La case « Ne plus contacter » s'applique en un clic**, sans confirmation, sans message, sans « Annuler », alors que le menu ⋯ demande. `s3-case-apres`, `s8-case1`, `s8-case10`
- **D5, moyen. Champ GPS vidé après une erreur :** l'erreur et « Non enregistré » restent au moins 3,5 s, aucun nouvel envoi. `s8-deux2`
- **D6, moyen (140). Panne réseau :** plusieurs messages à la fois ; la bulle « Échec d'enregistrement » reste à côté de « ✓ Enregistré » après le retour. `s8-panne`, `s8-panne-retour`
- **D7, moyen, 2 leads. Téléphone, « Origine et suivi » ouvert :** dans la carte de relance, le bouton « Plus tard » dépasse du cadre, et la croix visible à l'ordinateur est hors de l'écran. Vu en sombre. `s11-relance-telmoyen`, `s11-relance-telpro`
- **D8, moyen. Bulle « Passée de Nouveau à Contacté » :** le nom du lead est sombre sur sombre, illisible. `z-toast`
- **D9, moyen (216). Textes bruts :** « échéance 2027-01-01 », « 1 activité(s) ouverte(s) », « 0 pièce(s) jointe(s) ». `s11-relance-burmoyen`
- **D10, moyen. Recalcul long :** 28 à 66 s avant le nouveau chiffre, annoncé mais long pendant un appel. `s4-rc-*`
- **D11, moyen. Compteurs de la liste :** complets après 30, 76, 69 et 105 s ; 42 pages chargées. `s9veille.json`
- **D12, mineurs.**
  - Une pièce jointe .txt est acceptée au choix, refusée seulement à « Noter » (`s10-pj2`).
  - La même erreur est dite à 4 ou 5 endroits.
  - « Devis envoyé · automatique » pour un devis jamais envoyé ; un lead signé garde « Rappeler… » (`s12-prix`, `s12-signe`).
  - Le commercial qui ouvre le lead d'un collègue lit « Ce lead n'existe pas ou a été supprimé ».
  - Création : « Champs manuels (repli) » ; au téléphone, pied collé au bord (`z-cree`).
  - Téléphone : chevron « › » inchangé sur un groupe ouvert ; « kWc » seul sur une troisième ligne dans « Devis et conception » ; « Devis auto » et « Devis automatique » l'un sous l'autre (`s11-dc-moyen`).
  - 1440 : dernières lignes du « reste de la fiche » coupées sur un lead signé (`s12-signe`).
  - 1024 tactile : environ 190 px vides dans le panneau d'action (`s9-1024-pro`).
  - Lead opposé à 1366 : Énergie descend de 425 à 534 px au chargement ; l'en-tête garde « WhatsApp au même numéro ».

## B. Fidélité à la maquette

La maquette n'a pas de version sombre : le sombre est jugé sur la lisibilité (0 texte sous le seuil mesuré à 1440 et 390 sur 2680 et 2681).

| Zone | 1440 | 1366 | 390 |
|---|---|---|---|
| Bandeau d'identité | FIDÈLE | PROCHE | PROCHE (ligne « suivie par » en plus) |
| Parcours, menu des étapes | FIDÈLE (un vide dans la carte) | PROCHE | trait FIDÈLE, feuille ÉLOIGNÉE (pastilles) |
| Prochaine action | PROCHE | PROCHE (220 à 260 px contre 210) | PROCHE |
| Fil | FIDÈLE | PROCHE | PROCHE |
| Énergie | PROCHE (265 px contre 283) | PROCHE (265 px) | PROCHE |
| Reste de la fiche fermé | PROCHE (238 px contre 195) | PROCHE (210 px) | FIDÈLE (lignes de 48 px) |
| Groupes ouverts | PROCHE | PROCHE | PROCHE, valeurs brutes (n° 8) |

Aucune zone absente.

## C. Vitesse (lead 2680, adresse directe, à froid)

| Taille | Étape lisible | Prochaine action |
|---|---|---|
| 1440 | 5,8 / 5,1 / 5,2 s | 7,7 / 7,0 / 7,6 s |
| 390 | 6,8 / 5,6 / 8,7 s | 8,7 / 7,0 / 10,6 s |

Une seule lecture du lead par ouverture, 44 à 46 requêtes en tout.

## E. Rôle commercial

- Le WhatsApp s'écrit au fil, ordinateur et téléphone.
- Fiche 2695 tous groupes ouverts, puis panneau « Devis auto » chargé : aucune mention de prix d'achat, de marge ni de prix de revient (`s12-prix`, `s14-devis`).
- Les leads des collègues répondent 404.

## F. Console et réseau

Un avertissement `HydrateFallback` ; 400 et 409 provoqués par mes essais ; 404 du commercial sur les leads d'autrui ; 404 de l'assistant `/api/fastapi/sql-agent/*`. Aucune erreur 5xx relevée.

## Bon, à ne pas casser

WhatsApp de la barre du pouce, changement d'étape avec « Annuler », conflit entre deux personnes, doublon avec « Ouvrir », « Froid » avec motif, fenêtre « Signé » d'accord avec la fiche, sombre lisible, 0 px de saut à 1440.

## Dépend d'un autre lot

« Devis auto » sur 2695 crée un brouillon dont la propre alerte dit « ce panneau ne convient pas à cet onduleur » (`s14-devis`).

## À vérifier (non prouvé)

- Ce que l'utilisateur voit entre la fin du squelette et l'arrivée de la fiche (1,0 à 1,5 s mesurées, pas de capture).
- `POST reporting/problemes-client/` à chaque passage par la liste.
- Panneau d'action encore en squelette à 9 s en commercial, une fois (`s10-com-pro`).

## Non joué et pourquoi

- L5F-115 : aucun montant de devis affiché dans la liste ni le kanban.
- L5F-235 : aucun modèle de message dans l'ERP d'essai.
- Historique en double du n° 9 : non recontrôlé.
- Vrai clavier de téléphone : simulé par la hauteur de l'écran.
- D7 en clair : vu seulement en sombre.

## Données laissées sur l'ERP d'essai

Leads ci-dessus gardés. 2680 : facture 2900, adresse, notes. 2679 : adresse. 2694 et 2695 : signés sur mes devis, plus des brouillons dont DEV-202701-0008 et DEV-202701-0010. 2694 et 2696 : opposés. Aucun message envoyé, aucun devis existant signé, tunnel laissé en marche.
