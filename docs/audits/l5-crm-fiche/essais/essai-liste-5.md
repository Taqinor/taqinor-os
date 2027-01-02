# Essai 5, part LISTE, VITESSE, RÔLES (relecteur B)

## PAS PRÊTE
Code servi 3f6342e48, relu avant chaque partie (dernière lecture 10:22 UTC). ERP d'essai seulement.

**Bloquant (1).** « Sans responsable » donne un écran vide et des nombres faux. Gestes : `/crm/leads` > « Autres listes » > « Sans responsable 108 ». Obtenu : « Aucun lead », 0 ligne, et toutes les vues tombent à 0 (« À traiter » 0 au lieu de 1829, « En retard » 0 au lieu de 651). Le serveur tient bien 108 leads. Message brut « Responsable : Un nombre entier de 1 à 9223372036854775807 est attendu. », réponse 400. Le filtre reste retenu aux visites suivantes : la liste se rouvre vide. Attendu : les 108 leads, et les autres nombres inchangés. Vu 4 fois sur 4 (1440 clair trois fois, 1366 sombre une fois), par « Autres listes » et par « Filtres > Responsable ». Captures 40-frais1-Sans_responsable.png, 41-par-filtres.png, 37-1366-sans-responsable.png ; mesures 41.json. Non vérifié : si le défaut existait avant cette PR.

**À regarder juste après, non bloquant.** La liste dit « Rappeler · en retard · 21 sept. 2026 » ; la fiche du même lead dit « Prochaine action : Rien de prévu ». 8 fiches ouvertes sur 8 ; 115 leads sur 2316 sont dans ce cas (relance dépassée, sans étape de plan). 39-liste.png, 39-fiche-943.png, 39-fiche-946.png, 39.json.

**Comptes sur 33 tâches :** TENUES 24, NON TENUES 6 (064, 115, 163, 167, 176, 178), PAS JOUÉES 3 (156, 158, 170). En plus : saisie express, page Clients, Signé vers Froid refusé, sortie de Signé : tenues. Seule la 163 porte un défaut majeur, le bloquant.

## Partie 1 : non tenues de l'essai 4
| Tâche | Verdict | Vu | Preuve |
|---|---|---|---|
| 121 | TENUE | au doigt, 390 et 358 : les étapes se déplient dans le menu, toutes à l'écran ; « Contacté » puis « Annuler » ramène la carte. Souris, glisser et clavier : idem. « Froid… » ouvre sa fenêtre | 25-390light-sousmenu.png, 25-358dark-sousmenu.png, 33-delai-p3.json, 06b-B-p1-1440light-clavier-enter.png |
| 111 | TENUE | 30 lignes cochées : 1 POST, puis une seule relecture de la liste (permise au-delà de 25) ; jamais moins de 30 lignes ; sélection et défilement gardés. « Annuler » : 30 sur 30 revenues. Refus simulé : sélection gardée. Relecture en panne simulée : la liste reste, avec « Liste pas à jour » et « Réessayer » | 31b-p2.json, 31-p1-echec.png, 31-p1-relecture-panne.png |
| 168 | TENUE | les cinq gestes un par un au clavier, en liste et par étape. « Plein écran » est dans « Autres vues », Échap en sort, et il ne couvre ni « Colonnes » ni « Aujourd'hui » | 32-p1.json, 32b.json, 32b-liste-plein.png |
| 115 | NON TENUE | devis à deux options : PDF et liste des devis 38 900 et 56 100 ; fiche du lead et fiche client : 56 100 seul | 12c-fiche.png, 12c-client.png, 12c-devis.png |
| 176 | NON TENUE | clause « 0 texte coupé » : « Relance commerci… » coupé sur la carte de 28 caractères, et le lieu passe sur deux lignes. Nom entier, 0 px au survol : bons | 06-carte-p1-1440light-carte-28-repos.png, 06-carte-p1-1366dark-carte-28-repos.png |
| 064 | NON TENUE | cible 300 ms côté serveur. Mesuré réseau compris (environ 170 ms), trois frappes : « Nou » 649 à 807 ms, « casablanca » 704 à 1 367, « Essai5L » 614 à 1 587. Dans la cible ou proche : « 0661 » 369 à 482, « ben mohamed » 207 à 256 | 05-vitesse.json |
| 247 | TENUE | pendant « Lecture des leads en cours… », trois recherches : résultat à 441, 476 et 495 ms (cible 1 s) | 10-lecture-p1-1440.json, 10-lecture-p1-1440-recherche.png |

## Vérification demandée en cours d'essai : montant de l'écran de félicitations après « Signé »
Pas d'écart. Le montant est un compteur qui monte pendant environ 2 s, puis s'arrête sur le montant exact. Joué deux fois sur mes leads, par la carte > « Déplacer vers… » > « Signé… ».
| Devis, option signée | vers 0,7 s | vers 2,2 s | dès 5,2 s | devis accepté, relu au serveur |
|---|---|---|---|---|
| lead d'essai 2910, sans batterie | 30 092,07 (capture) | 38 899,23 | 38 900,00 | 38 900,00 |
| lead d'essai 2901, avec batterie | 52 324,02 | 70 099,97 | 70 100,00 | 70 100,00 |
42 450,12 et 75 390,97 lus par l'autre relecteur sont très probablement des lectures faites pendant la montée (je n'ai pas rejoué ses deux devis). Mineur : pendant 2 s, l'écran montre en grand un montant faux avec ses centimes. Preuves : 36-felicite-p2.json, 36-felicite-p3.json, 36-p2-3-apres700.png, 36-p2-3-apres3000.png, 36-p3-3-apres3000.png.

## Partie 3 : vitesse (navigateur neuf, réseau d'environ 170 ms compris ; chaque mesure jouée au moins trois fois)
| Mesure | Direction | Responsable | Commercial | Essai 4 | Demandes |
|---|---|---|---|---|---|
| première ligne de la liste | 4,7 / 5,2 / 5,2 / 5,2 s | 4,8 / 6,3 s (3e passe perdue, tunnel tombé) | 4,9 / 5,9 / 5,9 / 6,1 s | 6,5 à 7,7 s | avant la ligne : 4 (direction), 3 à 4 (responsable), 12 à 21 (commercial) ; en tout 73 / 73 / 35 |
| liste lue en entier | 19,7 à 20,5 s | 23,4 à 24,4 s | 10,1 à 11,9 s | | 47 pages de leads (direction), 10 (commercial) |
| fiche par son adresse, étapes lisibles | 4,59 / 4,52 / 4,55 s ; puissance et prochaine action 6,1 à 6,3 s | | | | 3 à 5 avant, 44 en tout, aucune en double |
| fiche depuis la liste | 36 / 17 / 19 ms | | | | |
| recherche | voir 064 et 247 | | | | 1 par frappe |
| recalcul après une nouvelle facture | 54,0 / 57,4 / 27,7 s, avec « ancien chiffre, recalcul en cours… » affiché | | | | |

| Autre mesure | Obtenu | Preuve |
|---|---|---|
| fenêtre des doublons | 4,9 / 4,0 / 3,8 / 3,7 s, dont 0,9 à 2,0 s de réponse du serveur | 32-p1.json, 44.json |

Mieux qu'à l'essai 4, mais la première ligne reste au-dessus des 3 s visées. Preuves : 05-vitesse.json, 18-p1.json, 18-p1-recalcul-1900.png.
Entre 09:20 et 09:27 UTC le tunnel de l'essai était tombé : gestes refusés rejoués, non comptés comme défauts.

## Partie 2 : tenues de l'essai 4, rejouées
| Tâche | Verdict | Vu | Preuve |
|---|---|---|---|
| 163 | **NON TENUE** | clause « chaque vue porte son nombre exact et le garde » : voir bloquant 1. Hors « Sans responsable », l'égalité tient : 651 + 0 + 954 + 224 = 1829 | 40-frais1-Sans_responsable.png, 41-par-filtres.png, 40.json |
| 125 | TENUE | retour de la fiche : défilement, ligne repérée, recherche, vue et tri gardés | 07-liste-p1-1440light-retour-apres.png, 07-liste-p1-1440light.json |
| 128 | TENUE | pendant la lecture, jamais « aucun lead » à tort | 10-lecture-p1-1440.json |
| 161 | TENUE | lecture annoncée, puis nombres complets | 07-liste-p1-1440light.json |
| 165 | TENUE | « 959 fiches masquées… Tout montrer », puis retour à ma vue, 1 clic chacun | 07-liste-p1-1440light-tout-montrer.png |
| 168 | TENUE | voir partie 1 | 32-p1.json |
| 175 | TENUE | quatre colonnes, deux bandes Signé et Froid qui s'ouvrent | 08-divers-p1-1440light-bande-ouverte.png |
| 177 | TENUE | Ctrl + clic, Tab, menu au clavier | 06b-B-p1-1440light.json |
| 180 | TENUE | au téléphone, les lettres tapées tôt sont gardées | 09-tel-p1-light-frappe.png |
| 252, 253, 255, 256 | TENUES | traits et noms d'étapes, message « Passée de… à… / Annuler », barre et groupes du téléphone | 06b-A-p1-1440light-souris-toast.png, 09-tel-p1-light-retards.png |
| 249 | TENUE | « 7 j » soutenu, « 2 j » pâle, rien pour 1 jour franchi en week-end ; au survol « En retard de 7 jours ouvrés ». Jours fériés : pas prouvable à l'écran aujourd'hui | 06-carte-p1-1440light-Essai5L-Retard10.png |
| 251 | TENUE | même lead d'essai 2905 : rond pâle pour la direction, bleu nuit et or pour le commercial. Sans responsable : en toutes lettres en liste ; sur la carte, un « ? » (réserve mineure) | 42-1440-tri-retour.png, 19-p1-commercial-liste.png, 39-liste.png, 04-1440-light-kanban.png |
| 288 | TENUE | motifs 163 à 242 ms, étiquettes 156 à 293 (une à 464), canaux 155 à 316, réseau compris | 05-vitesse.json |
| Saisie express | TENUE | créée, refusée sans contact, numéro connu signalé | 08-divers-p1-1440light-express-cree.png |
| Page Clients | TENUE | s'ouvre, se lit ; numéros bruts « 212600… » (mineur) | 08-divers-p1-1440light-clients.png |
| Signé vers Froid refusé | TENUE | fiche, liste, carte : choix grisé « pas sur une fiche signée » ; masse : « 1 fiche signée écartée ». Rien ne change au serveur | 03-p1-fiche-0.png, 03-p1-liste-0.png, 03-p1-carte-0.png, 03-p1-masse-1.png |
| Sortir de « Signé » | TENUE | la fenêtre annonce le devis et le chantier ; serveur : devis « Envoyé », chantier annulé | 28.json, 28-tableau-1.png |

| 169 | TENUE | 0 défilement de côté, menu ouvert ou réduit : 1440 (1128 et 1304 px), 1366 (1054 et 1230 px) ; « Jamais » écrit ; Score : le meilleur d'abord | 47.json, 43.json, 47-1440-menu-reduit.png |
| 186 | TENUE | aucun texte sous 4,5 dans 12 réglages clair et sombre ; contour de la recherche 3,19 et 3,52 ; anneau de 2 px au clavier | 04-densite.json, 11-reste-p1-1440light.json, 11-reste-p1-1440dark.json |
| 187 | TENUE | un seul bouton plein, « Nouveau lead », bleu nuit en clair ; couleurs vives 0,66 à 0,88 % (clair), 1,4 à 1,8 % (sombre). Réserve : en sombre, ce bouton et la vue active sont en or | 04-densite.json, 04-1440-dark-liste.png |
| 254 | TENUE | pictogrammes « Devis envoyé » et « Devis en brouillon », titre au survol, lisibles dans le texte de la carte | 46.json |

## Partie 4 : rôles, console, réponses du serveur
| Point | Verdict | Vu | Preuve |
|---|---|---|---|
| Commercial : ni prix d'achat ni marge | TENU | aucun des mots « prix d'achat », « marge », « coût » à l'accueil, en liste, par étape, sur la fiche, aux devis, aux clients, à la recherche ; aucune valeur dans les réponses du serveur | 19-p1.json |
| Commercial : ses leads seulement | TENU | 457 leads. Lead d'un collègue par son adresse : « Lead introuvable… n'existe pas ou a été supprimé » (mineur : il existe, il n'est pas à lui) | 19-p1.json |
| Technicien | TENU | liste, par étape et devis : « Accès refusé (403) » ; fiche : « Vous n'avez pas le droit d'ouvrir ce lead ». Mineur : la page Clients s'ouvre vide et invite à « Créez votre premier client » | 19-p1.json |
| Console | TENU, sauf bloquant | seulement deux avertissements techniques (HydrateFallback, polices) ; la 400 du bloquant | 19-p1.json, 41.json |
| Aucun 5xx | **NON TENU** | vraies 502 pendant l'essai : clients, pages 11 à 13 des leads, notifications (3), produits, export (3), une création qui a laissé un lead sans sa relance. Cause inconnue : deux relecteurs chargeaient le même serveur. Les 503 sont mes pannes simulées | 07-liste-p1-1366dark.json, 31b-p2.json, 33-delai-p3.json, 35.json |

## Partie 5 : densité
| Tâche | Verdict | Vu | Preuve |
|---|---|---|---|
| 171 | TENUE | 16 lignes entières à 1440, 13 à 1366 ; ni rayure ni ombre ; rien ne bouge au survol ; case dessinée 16 px, cliquable sur 24 | 04-densite.json, 46.json |
| 179 | TENUE | 390 × 844, clair et sombre : 8 lignes entières, boutons 44 × 44, 0 défilement de côté ; toucher le nom ou la prochaine action ouvre la fiche, toucher l'étape ouvre son choix. Réserve : le bouton « Nouveau lead » couvre les boutons de la 8e ligne | 04-390-light-liste.png, 48.json, 48-nom.png, 48-bas.png |
| 167 | NON TENUE | clause « bascule en 0,75 s » : par étape vers liste 972 / 788 / 813 / 779 ms à 1440, 871 à 1494 ms à 1366. Liste vers par étape : 212 à 446 ms, bon. Le reste tient : première ligne à 194 px, première carte à 215 px | 44.json, 43.json, 45.json |
| 178 | NON TENUE | clause « cinq cartes entières par colonne à 1440 » : dans l'ordre d'origine, la 5e est coupée dans « Nouveau » et « Devis envoyé ». Le reste tient : « Voir les 1525 suivantes » juste, vrais totaux en tête | 04-1440-light-kanban.png, 44-1440-cartes.png |
| 170 | PAS JOUÉE en entier | l'état « Aujourd'hui » ne peut pas être créé un samedi (date repoussée au lundi 4). Vu et bon : « 7 j », date, « Rien de prévu » sans survol ; tri en 1 clic, gardé après Échap et après retour | 42-1440-tri-retour.png |
| 156 | PAS JOUÉE | se vérifie dans le code seulement, pas à l'écran | |
| 158 | PAS JOUÉE | tableau porté par la PR, que je n'ai pas vu. Mes mesures : demandes avant la première ligne 4 / 3 à 4 / 12 à 21 | 05-vitesse.json |

## Autres constats, tous mineurs
- Fiche ouverte depuis une liste triée par colonne : « précédent / suivant » ne suit pas le tri. La 2e ligne s'annonce « 1724 sur 1829 » et la suivante n'est pas la 3e ligne. Vu trois fois. 42-1440-suivant.png.
- « Autres listes », depuis « Tous les leads » : « Archivés 2142 », le serveur en tient 472. Vu une fois. 40.json.
- Export : 16 à 19 s, avec un double message.
- Retour en arrière depuis « Signé » dans la liste, et « Annuler » d'un geste de masse : pas de message de fin.
- Deux déplacements à la suite ne laissent qu'un seul « Annuler ».
- À 1366, des noms longs sont coupés ; « Mohammedia » est coupée aux deux largeurs.
- Après Échap dans une fenêtre, le clavier perd sa place. À 390, la fenêtre des doublons est déformée.
- Refus simulé : le message de refus est en vert.

## À vérifier
- Cause des 502, à rejouer avec un seul utilisateur.
- Le 1er janvier semble compté comme jour ouvré (relance du 30/12 : « 2 j » ; du 23/12 : « 7 j ») : dépend du calendrier de fermeture de la société.
- Une page s'est arrêtée (« Page crashed ») une fois, au 5e chargement d'affilée ; pas revu.
- L'état « Aujourd'hui », un jour ouvré.
