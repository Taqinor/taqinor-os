# Essai 5, part fiche

**PRÊTE À FUSIONNER**, pour la part fiche.

Bloquants : aucun. Aucun défaut majeur vu (chiffre faux, donnée perdue, suppression sans confirmation, écran inutilisable, faux « Enregistré »).

Limite : l'ERP d'essai a cessé de répondre vers la fin (connexion refusée sur 5260). Une dernière mesure n'a pas pu être jouée ; les clauses qu'elle devait vérifier sont jugées sur les captures déjà prises, ou laissées en « à vérifier ».

Code servi : annoncé par le message de lancement (89e866e6ee), non relu par moi. Leads d'essai « Essai5F » 2886 à 2897.

## Partie 1. Bloquants de l'essai 4

| Point | Verdict | Preuve |
|---|---|---|
| Fiche ouverte du suivi à 1440, 1366, 1920 | TENUE | Aucune carte n'en recouvre une autre (0 bouton caché par un autre). L'étape s'ouvre, la note part (201 aux trois largeurs). `f2b-1440-1fiche`, `f2b-1366-4apres`, `f2b-1920-1fiche` |
| Même chose au téléphone 390 | TENUE | Toucher le nom déplie la ligne, puis « Ouvrir la fiche » : fiche entière, note enregistrée, étape ouverte. `f12-1-0`, `f12-2fiche`, `f12-5apres`, `f12-6etape` |
| Signé avec brouillon plus récent | TENUE pour la puissance du haut, la pastille, « Montant du devis » et la carte « Conception » | 2873 et 2694 : 5,72 kWc, 42 500 MAD. 2874 et 2695 : 7,87 kWc, 75 500 MAD. `f3-2873-2conc`, `pl-f3`, `pl-f3b` |
| Sortir de « Signé » | TENUE | Trois leads, « Devis envoyé » et « Relance » : étape changée, devis repassé en « Envoyé », chantier annulé (relu au serveur). Pas de refus, pas de faux « Enregistré ». `f4-sgS-dlg`, `f4-sgS-11000`, `f4-sgA-11000` |
| « Annuler » du premier de deux déplacements | **NON TENUE** | Nouveau, Contacté, puis Relance aussitôt, et « Annuler » du premier message : refus 409, puis « Annulation impossible — vérifiez votre connexion. » alors que la connexion va bien. Joué trois fois. L'étape affichée reste juste. `f8-a-5000`, `f8b-c-1200` |
| Barre du téléphone à 390, 360, 358 | TENUE | « Appeler » entier aux trois largeurs, marge de 10 px à droite. `pl-f5` |
| « Froid » sur un lead signé | TENUE | Ligne grise « sortir de « Signé » d'abord », ordinateur et téléphone. `f5-d-2873-etape`, `f5-390-menuetape` |

Vu en plus, mineur : sur un lead signé, « Signé… » et « Froid… » sont grisés dans le menu (`h1-signe-menu`). Après la sortie de « Signé », aucun message de confirmation, et jusqu'à 5 s sans signe (`f4-sgS-11000`). Du suivi à 390, « Enregistré » est coupé au bord droit (`pl-f12`).

## Partie 2. Non tenues de l'essai 4

| Tâche | Verdict | Preuve |
|---|---|---|
| 245 mouvement à l'ouverture | TENUE | 1440, trois leads, trois ouvertures chacun : 0 px de saut après l'apparition (essai 4 : 32 à 44 px). Mouvement réduit : 0 animation. `g5.json` |
| 243 tailles et graisses | TENUE | 12, 13, 14, 16, 18, 20, 24 seulement ; 400 et 600, 700 dans les ronds. Ordinateur et téléphone, clair et sombre. `g7.json` |
| 244 contraste | TENUE | Aucun texte actif sous 4,5 ; la phrase orange du lead professionnel est corrigée. Couleurs vives : 1,99 % au plus. Contour de la note autour de 3,2. Reste sous le seuil : le signe « + » doré (2,58), pas le mot « Ajouter ». `g7.json` |
| 246 vitesse | **NON TENUE** | Par adresse, tunnel compris : étape lisible en 4,1 à 5,6 s, note utilisable en 4,2 à 5,8 s, huit ouvertures (demandé : 3 s ; essai 4 : 5,4 à 7,1 s). Depuis la liste : 0,2 à 0,35 s, note en 0,6 à 0,8 s. Téléphone non mesuré. `g6.json` |
| 229 mêmes chiffres partout | TENUE, avec une réserve (mineur 1) | Cinq leads : haut de fiche, conception et devis disent la même puissance. Trois autres leads, sortis de « Signé » après un changement de facture, montrent deux puissances ; l'écart est expliqué dans « Conception ». Remarque : pour un devis à deux options, le haut dit « 5,72 ou 7,87 », la pastille « 7,87 kWc devisés » seule. `pl-h1` |
| 260 source des chiffres | TENUE | « Ajouter » ou « Aucun », jamais 0 ; ni prix d'achat ni marge vus. `g7-viv-burcreux`, `pl-h1` |
| 284 devis accepté | TENUE sur la fiche | 2873 : 5,72 kWc, 42 500 MAD. 2874 : 7,87 kWc, 75 500 MAD, « 2 dont 1 accepté », bonne référence. Liste et kanban : aucun montant de devis affiché. Totaux et prévision : non vérifiés, l'écran affiche 0 partout sur cet ERP. `h1-s2873-devis`, `h1-s2874-devis` |
| 115 même total partout | **NON TENUE** | Devis DEV-202701-0027, deux options : la liste des devis dit « 42 500 / 75 500 MAD, 2 options », « Montant du devis » de la fiche dit « 75 500 MAD » seul. Les deux montants sont dans « Conception », juste dessous. Page du client non rejouée. `h1-n2-devis`, `h1-listedevis` |
| 235 message préparé | PAS JOUÉE | Aucun modèle sur l'ERP d'essai : la fenêtre le dit et propose WhatsApp sans texte. Vérifié : ni WhatsApp ni message préparé sur un lead « ne plus contacter ». `h1-mp-moyen`, `j1-ban` |
| 210 | PAS JOUÉE | Il faudrait modifier un réglage partagé |
| 228 aspect du vide | TENUE | Un seul gris pour « Ajouter » ; le « + » est doré, comme dans la maquette. Libellés à gauche sur ordinateur, au-dessus au téléphone sauf ceux d'Énergie. Lectures coupées dans mon navigateur : « Non chargé : journal, jalons des devis » et « Réessayer ». `g7-viv-burcreux`, `j1-nc` |
| 285 téléphone, ouverture | TENUE | 390, neuf ouvertures : 0 px une fois le contenu visible. `pl-g5b`, `g5b.json` |

Mineur : quand les étapes de suivi ne se chargent pas, la carte dit « Rien de prévu » au-dessus de « Étapes de suivi illisibles. Réessayer » (`j1-nc`, panne provoquée par moi).

## Partie 3. Ce qui ne devait pas casser

Défauts de l'essai 3 :

| Point | Verdict | Preuve |
|---|---|---|
| D2 note arabe | TENUE | 18:30, 60 000, 15/01/2027 et le numéro dans le bon ordre. `h2-ar` |
| D3 deux champs refusés | TENUE | Les deux erreurs restent, chacune sous son champ ; le bandeau du bas mène au champ. `h2-faux-gps`, `h2-faux-bas` |
| D4 « Ne plus contacter » | TENUE | Confirmation, puis message avec « Annuler ». `h2-case-conf` |
| D5 GPS vidé | TENUE | Son erreur part, celle de l'e-mail reste. `h2-gps-vide` |
| D6 messages pendant une panne | **PARTIEL**, mineur | « Échec d'enregistrement » reste encore quelques secondes à côté de « ✓ Enregistré » au retour, puis part. `h2-panne-retour`, `h2-panne-retour6` |
| D7 carte de relance au téléphone | TENUE | « Plus tard » présent, rien ne dépasse. `h3.json` |
| D8 bulle d'étape | TENUE | Blanc sur bleu nuit, « Annuler » lisible. `h2-toast` |
| D9 textes bruts | TENUE | « échéance 4 janvier 2027 », « activité ouverte », aucun « (s) ». `h3.json` |

Tâches :

| Tâche | Verdict | Preuve |
|---|---|---|
| 137 | TENUE | E-mail refusé, l'adresse saisie juste après est bien enregistrée. `j2-137` |
| 140 | TENUE | Panne : essais vers 2, 7, 22 et 52 s ; valeur gardée, enregistrée 1,3 s après le retour. `h2-panne60`, `h2-panne-retour6` |
| 194 | TENUE | Rien ne s'insère au-dessus à l'ouverture (mesure de 245). `g5.json` |
| 199 | TENUE | Pas de voile une fois la fiche lisible. `pl-g5b` |
| 215 | TENUE | Rond, nom, ville, type, téléphone, « suivie par », « ✓ Enregistré », « ⋯ » ; « 157 sur 185 » lu dans le texte de la page au téléphone. `h1-n2-haut`, `f12.json` |
| 216 | TENUE | Responsable seulement dans le bandeau. `h3.json` |
| 217, 259 | TENUE | Bandeau rouge, WhatsApp et « Message préparé » retirés, Appeler reste ; sinon deux rangées comme demandé. `j1-ban`, `h1-n2-haut` |
| 218 | TENUE | `h6-fl0`, `h6-fl1` |
| 219 | TENUE | Menu « ⋯ » : questionnaire, relancer, arrêter le suivi, ne plus contacter, archiver. `f5-d-sgA-plus` |
| 220, 221 | TENUE | Note ouverte à place fixe ; elle et les dix champs d'énergie visibles ensemble à 1440. `h1-n2-haut` |
| 222 | TENUE | Quatre filtres, événements automatiques sur une ligne ouvrable. `h1-n2-haut`, `j1-mots-moyen-1ev` |
| 223 | PAS JOUÉE en entier | « Dernière note » visible ; note épinglée non essayée |
| 224, 238 | TENUE | Voir D2 et D3 |
| 225, 226, 227 | TENUE | Énergie toujours ouverte ; groupes repliés avec leur compte ; « Il manque pour finir le devis » avec point or et liens. `g7-viv-burcreux` |
| 230, 231 | TENUE | Cinq barres, « Vous êtes ici », Froid en pointillé ; étape en deux clics, « Annuler », confirmation autour de Signé. `j6-sgA`, `h2-toast`, `f4-sgS-dlg` |
| 234 | TENUE | Journal d'appel au bureau et au téléphone : un seul appel écrit. `h6-journal`, `j2-tel3` |
| 236 | TENUE | « Modifié » en 0,1 s, puis « Enregistrement… », puis « ✓ Enregistré » ; même valeur au serveur. `j2.json` |
| 240, 241 | TENUE | Téléphone : ordre des blocs, lignes, barre du bas. `pl-k390`, `pl-f5` |
| 242 | TENUE | Aucune cible sous 44 px à 390 (clair, sombre) et à 1024, fermé et ouvert. `h3.json` |
| 258 | TENUE | Panneau bleu nuit, « Appeler » or de 52 px. `h1-n2-haut` |
| 261 | PAS JOUÉE en entier | Rond de 40 px et bulle « Annuler » vus ; « moi » en bleu et or non vu |
| 262 | PAS JOUÉE en entier | Date, rond, ligne de temps vus ; tous les canaux non réunis |
| 263 | TENUE | Deux colonnes, lignes de 44 px, « 5 / 18 », « Tout ouvrir ». `h1-n2-haut` |
| 280 | TENUE | Deux onglets, même champ : les deux valeurs sont montrées et on choisit ; rien n'est perdu sans être dit. `j2-280-1` |
| 197, 212 | PAS JOUÉE | Non rejouées |

### Défauts mineurs nouveaux

1. **Deux puissances sur un lead sorti de « Signé » après un changement de facture** (2889, 2890, 2891). Le haut dit « 12,15 ou 14,3 kWc » ; le seul devis, envoyé, est de 7,87 kWc avec batterie (75 500 MAD). L'explication existe plus bas, dans « Conception » : « le devis porte 11 panneaux, la conception 20 » et « Recalculé… Facture Été 2 200 → 4 800 ». Attendu : le dire aussi en haut. `j6-sgA`, `j7-conc`
2. **Chantier annulé encore annoncé** : après la sortie de « Signé », la liste des devis dit « Chantier en cours (compo gelée) » sur les trois devis, alors que le serveur dit les chantiers annulés. `h1-listedevis`, `j7.json`
3. **Bandeau « À compléter » trop haut** : 265 px presque vides à 1440 sur ces trois leads ; Énergie descend à 701 px. `hb-sgA-1440c`
4. **Compte d'énergie** : « 0 sur 11 » au-dessus de dix lignes. `g7-viv-burcreux`
5. **Conflit, fenêtre laissée ouverte** : si l'autre personne change encore la fiche, « Prendre la sienne » affiche sa valeur d'avant avec « ✓ Enregistré » jusqu'au rechargement. Le serveur garde la bonne. `j4-plan-Pre-2`

## Partie 4. Fidélité à la maquette

Seulement ce qui a changé depuis l'essai 4. Clair et sombre se valent ; aucun débordement. Le menu de gauche et la barre du haut sont ceux de l'application, non jugés. Planches : `pl-k1440`, `pl-k1366`, `pl-k390`, `pl-ksga`.

| Zone | 1440 | 1366 | 390 |
|---|---|---|---|
| Bandeau | FIDÈLE | PROCHE | PROCHE |
| Étape et menu | FIDÈLE | PROCHE | étape FIDÈLE, menu PROCHE |
| Prochaine action | PROCHE : phrase ajoutée, carte plus haute | PROCHE | PROCHE |
| Fil | FIDÈLE | PROCHE | PROCHE |
| Énergie | PROCHE | PROCHE | PROCHE |
| Reste de la fiche | PROCHE ; ÉLOIGNÉ quand « À compléter » s'affiche (mineur 3) | PROCHE, même réserve | PROCHE |
| Barre du bas | sans objet | sans objet | PROCHE (essai 4 : ÉLOIGNÉ) : « Appeler » entier, quatre boutons au lieu de trois |

## Partie 5. Mots interdits

Fiche fermée : aucun. Dans l'historique, après ouverture de « événements automatiques », « Tout le détail » ou « Journal du plan de relance », **« cadence » et « touche » restent** (mineur) :

- « Cadence contact, reveil, deuxieme_affaire arrêtée (1 touche(s)) : joint. »
- « Plan de relance initialisé — cadence « contact » (8 touche(s) prévue(s)…) »
- « Cadence toutes cadences arrêtée (1 touche(s)) : lead signé. »

Leads 2887, 2885, 2873. `j1-mots-moyen-1ev`, `j1-mots-moyen-3journal`. « moteur » : pas vu sur la fiche.

## À vérifier

- Écran de félicitations à la signature : 42 450,12 et 75 390,97 MAD lus dans le texte de la page, contre 42 500 et 75 500 ailleurs. Aucune capture, donc pas compté comme défaut ; à regarder en premier.
- Lead 2890 : « Contacté » et « Devis envoyé » en vert sans date. Étapes peut-être sautées. `j6-sgA`
- Touche « d » sur la fiche : rien de visible.
- Vitesse au téléphone, totaux et prévision du CRM, page du client : non mesurés.
- Une erreur 502 passagère avec plusieurs navigateurs ouverts.

## Données laissées sur l'ERP d'essai

Leads 2886 à 2897 (« Essai5F »), devis DEV-202701-0024 à 0027, chantiers CHT-202701-0011 à 0013 (annulés). Appels notés sur 2887 et 2888 ; 2893 laissé en « ne plus contacter » ; notes et adresses d'essai sur 2894, 2895 et 2896. Rien supprimé, aucun message envoyé.
