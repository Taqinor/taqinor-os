# Fiche du chantier — verdict du tour 4 : PROCHE

Pile http://127.0.0.1:5261, horloge figée au jeudi 24/12/2026, 1440×900 puis 390×844. Profils demo_admin, rev_directeur, rev_responsable, rev_technicien ; chantiers 69, 72, 73, 75, 80. Jugement écrit avant de lire `verdicts-3/Fiche.md` (son sort point par point est en fin de fichier).

**En trois lignes.** À 1440, la fiche EST la maquette : aucun écart de plus de 4 px sur les textes et les boîtes communes (69). Les défauts demandés au tour 4 sont presque tous fermés.
Ce qui la sépare de FIDÈLE : deux affirmations fausses à l'écran (un fil déclaré vide alors qu'il n'est pas chargé ; un « acompte » qui est en réalité tout l'encaissé), et sur téléphone « Replanifier la pose » qui disparaît.
Tout ce qui reste est fermable par le code ; un seul point demande une décision de Reda (F-9).

## Ce qui sépare de FIDÈLE

### Majeurs
Aucun.

### Moyens
- **F-1 — Le fil se dit vide quand il n'est pas chargé.** Gestes : ouvrir 73 pendant que la réponse du fil est retardée, ou en erreur 500 (réponse simulée dans mon navigateur). Vu : « Rien dans le fil pour l'instant : les notes, le matériel, les paiements et les visites s'y inscriront. », compteurs Photos et Documents disparus, aucune erreur, aucun « Réessayer ». Vu aussi une fois sans simulation (responsable, 73) ; neuf rejeux normaux ne l'ont pas montré au repos. Attendu : « Chargement… », puis « Le fil n'a pas pu être chargé. Réessayer ». Preuves : `Fiche-responsable-73-1440.png`, `Fiche-responsable-73-fil-chargement.png`, `Fiche-responsable-73-fil-erreur.png`. Fermable par le code.
- **F-2 — « Acompte reçu 56 700 DH » est un chiffre faux (75).** Vente 81 000, acompte 30 % = 24 300 ; 56 700 est le total encaissé, que la carte « L'argent » affiche d'ailleurs au même moment sous « Encaissé ». Le serveur sert 56700.00 sur le point « acompte » de « Prêt à poser ? ». Attendu : 24 300 DH, ou un libellé « Encaissé ». Fermable par le code.
- **F-3 — À 390, « Replanifier la pose » n'existe plus (72 et 73, demo_admin).** À 1440 le bouton est dans l'en-tête ; à 390 il n'est ni dans l'en-tête ni dans « … » (qui ne propose que « Annuler ce chantier… » et « Toutes les commandes du chantier »). Attendu : une entrée dans « … ». Preuves : `Fiche-admin-73-menu-390.png`, `Fiche-admin-72-menu-390.png`, relevé des boutons (0 occurrence). Fermable par le code.

### Forme et usage mineur
- **F-4 — 72 : le bandeau et la carte ne disent pas la même phrase.** Bandeau « Pose en cours, suite le 27 déc. », carte « suite dim. 27 déc. ». Les quatre autres (69, 73, 75, 80) sont identiques. Fermable par le code.
- **F-5 — « Marquer réceptionné » (75) ne parle pas des 2 réserves ouvertes.** Le clic ouvre une boîte native du navigateur, hors charte : « La checklist n'est complétée qu'à 0 %. Passer quand même le chantier à « Réceptionné » ? ». Rien sur les réserves, annoncées pourtant deux lignes plus haut. L'écriture a été bloquée chez moi : la réponse du serveur sur les réserves reste à vérifier. Fermable par le code.
- **F-6 — L'onglet Jalons de 75 annonce « 2 réserves ouvertes » mais ne les nomme pas** : le contenu n'offre que « Ouvrir la réception avec le client ». Il faut remonter au fil pour lire lesquelles. Preuve : `Fiche-admin-75-ouvrir-jalons-1440.png`. Fermable par le code.
- **F-7 — À 390, détail ouvert, le pied fixe empile cinq boutons** (Mettre à jour, Fermer, Marquer réceptionné, Annuler, Supprimer) : 276 px sur 844, un tiers de l'écran, en permanence, avec « Supprimer le chantier » en pleine largeur sous le pouce. Preuve : `Fiche-admin-75-t-Jalonsréserves-390.png`. Fermable par le code.
- **F-8 — « Régularisation Article 33 » (Aperçu) : zone cliquable de 179×28 px**, sous les 44 demandés. Fermable par le code.
- **F-9 — Technicien, Contrats : « Émettre » absent sur 69, présent deux fois sur 73** (Livraison du matériel, Réception des travaux, « Version sans montant »). C'est la lettre de D-CHL5-22, mais le contraire de la consigne de ce tour. **Demande une décision de Reda** : l'émission par le Technicien sur son chantier en cours reste-t-elle voulue ?
- **F-10 — La fenêtre « Replanifier » part d'une date vide** et ne rappelle pas la date de pose actuelle ; elle parle de « Technicien » quand la fiche dit « Équipe ». Preuve : `Fiche-admin-72-replanifier-1440.png`. Fermable par le code.
- **F-11 — À 390, la frise devient sept barres pleine largeur empilées** (environ 450 px) à passer avant le fil. Preuve : `Fiche-admin-69-390.png`. Fermable par le code.
- **F-12 — 80 : pastille « Matériel 3 / 5 » en vert** alors qu'il manque des lignes ; case « Planifié » de la frise sans aucune mention dessous. Fermable par le code.

## Contre-vérification demandée
| Point | Sort | Preuve |
|---|---|---|
| Fenêtre WhatsApp, 1440 et 390 | OK | 512×285 et 358×375, contenu = contenant (510/510, 356/356 ; 373/373 en hauteur) ; bouton vert 162×40 puis 316×40, entièrement visible. Rien envoyé. |
| 72 et 73, en-tête et carte client | OK à 1440 | `Fiche-admin-73-menu-1440.png` : une seule rangée, carte client entière. À 390, voir F-3. |
| 73, début réel et « jour 2 sur 4 » | OK | « pose depuis le 23 déc. · jour 2 sur 4, Équipe Hamza », même chose que la carte. |
| Technicien 69, numéro de série | OK | Saisi « JK-ESSAI-001 » puis changement d'onglet : « Quitter sans enregistrer ? Le numéro de série tapé n'est pas enregistré : cochez son étape pour l'enregistrer. » et consigne écrite au-dessus. `Fiche-technicien-69-serie-perdue-1440.png` |
| Technicien ne voit pas « Émettre » | PARTIEL | 69 : absent. 73 : présent deux fois (F-9). |
| Fil « pose prévue le 24 décembre » | OK | Disparu sur les cinq chantiers. |
| Bandeau = carte, 5 chantiers | PARTIEL | 4 sur 5 (F-4). |
| Jalons annonce les réserves de 75 | OK | « 2 réserves ouvertes » dans l'onglet (contenu : F-6). |
| Fond assombri | OK | Rappel, « Noter l'appel », Replanifier, « Quitter sans enregistrer ? » : voile navy 60 % et flou. |
| Cases à cocher de 44 px | PARTIEL | Checklist : zone 1306×44 (case dessinée 24). Aperçu : 28 px (F-8). |
| Aucun montant pour le Technicien | OK | 69 et 73, tous les onglets, écran et 128 réponses JSON lues : aucun prix, total ou marge. Seul nombre monétaire : le tarif public ONEE au kWh dans les réglages. |

Bilan : 8 OK, 3 PARTIEL, 0 NON FAIT.

## À ne pas casser
La mise en page à 1440 ; la phrase d'état unique ; les fenêtres WhatsApp et « Le client a confirmé au téléphone ? » (« Aucun message ne lui est envoyé ») ; la garde « Quitter sans enregistrer ? » ; « vous seul le voyez » réservé à l'administrateur et au directeur (absent chez le responsable) ; l'aperçu « Ce que voit le client », sans aucun prix ; le message clair « Chantier introuvable » pour un chantier qui n'est pas au Technicien ; aucun débordement horizontal ; aucune erreur de console côté bureau.

## Données ou décisions (ne comptent pas)
75 : le fil dit « Date de pose réelle : jeudi 24 décembre », l'en-tête 16 décembre (historique semé). « Noter l'appel » décale « en attente » (D-CHL5-3). Une erreur 404 de console chez le Technicien sur les réserves de 69, sans effet à l'écran.

## Non essayé
Envoyer le WhatsApp, noter l'appel, enregistrer une note, replanifier, émettre ou signer un acte, déposer une photo ou un document, annuler ou supprimer. `/chantiers/<id>` répond « Page introuvable (404) » : la fiche vit à `/chantiers?id=<id>`. Technicien à 390 : 69 seulement.

## Données changées
Aucune : toute écriture métier était bloquée dans mon navigateur (un PATCH « Réceptionné » sur 75 arrêté avant le serveur). Restent les journaux automatiques du produit (usage, appareils) et, possible, un lien de suivi préparé par le serveur en ouvrant le rappel. Un jeton de lien public de la pile de test est apparu en entier dans une de mes sorties ; je l'ai masqué dans mes fichiers et sur les captures.

## Sort des points de `verdicts-3/Fiche.md` (lu après le jugement ci-dessus)
| Tour 3 | Sort | Preuve du tour 4 |
|---|---|---|
| T3-F1 fenêtre WhatsApp coupée | RÉGLÉ | 510/510 à 1440, 356/356 à 390, deux boutons entiers |
| T3-F2 rangée « Replanifier » sur 72 et 73 | RÉGLÉ à 1440 | bouton dans l'en-tête, carte client entière. Le geste a disparu à 390 : F-3 |
| T3-F3 ombres coupées | RÉGLÉ | dégradé continu autour des cartes (pixels x 980 à 996 et 1422 à 1438, agrandissement de `Fiche-admin-69-1440.png`) |
| T3-F4 fond non assombri | RÉGLÉ | rappel, appel, replanifier, « Quitter sans enregistrer ? ». Passe-outre et recette non rouverts ici |
| T3-F5 « Ouvrir tout le détail » à 390 | RÉGLÉ | la page descend : barre d'onglets de y sous l'écran à y 49. `Fiche-technicien-69-ouvrir-detail-390.png` |
| T3-F6 date d'une pose commencée | RÉGLÉ | 73 : « pose depuis le 23 déc. · jour 2 sur 4 ». Pour 72, reste la phrase du bandeau (F-4) |
| T3-F7 « Signé — » sans date | RÉGLÉ | « Signé 24/12/2026 » sur 69, 73 et 75 |
| T3-F8 numéro de série perdu | RÉGLÉ | consigne écrite et garde avant de quitter |
| T3-F9 cases 24×44 | RÉGLÉ | cases carrées 24×24, ligne de 44 px |
| Fil « Pose prévue le 24 » (69, 72, 75) | RÉGLÉ | la phrase n'existe plus. 75 garde « Date de pose réelle : jeudi 24 décembre » (semis) |
| Jalons de 75 muet sur les réserves | RÉGLÉ | annoncé dans l'onglet ; détail à améliorer (F-6, F-5) |
| « Industriel / Commercial » contre « Professionnel » | NON FAIT, décision de Reda | 73 : les deux mots pour le même chantier, fiche et carte |
| Technicien, « Émettre » sur 73 (à vérifier) | OUVERT, décision de Reda | toujours présent (F-9) |
| Clés non servies : kW de l'onduleur, « reçu le », phrase de la prochaine action | NON FAIT | « 1 onduleur », « Matériel commandé 24 déc. », « Pose du 28 déc. : le client n'a pas encore confirmé. » |
| G7 phrases du fil | NON FAIT, mineur | « Sortie faite par la vente … : rien d'autre à sortir du stock », « Chantier créé » deux fois |
| Échéances de la recette 75 en « 2026-12-28 » ; refus puis Annuler du Directeur | NON REJOUÉS sur cet écran | |

Bilan : 11 RÉGLÉS, 3 NON FAITS (dont 1 décision), 1 OUVERT (décision), 0 RÉGRESSION sur un point corrigé, sauf l'effet de bord F-3 du rangement de « Replanifier la pose ».
