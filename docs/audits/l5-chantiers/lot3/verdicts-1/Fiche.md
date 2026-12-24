# Fiche du chantier, lot 3, tour 1 : PROCHE (lot 2 : PROCHE)

`/chantiers?id=69` (CHT-202612-0002, Bennani, Casablanca), 1440×900, pile chl5 au commit eea8a886a9, horloge du navigateur jeudi 24/12/2026 10:30.
Comptes : rev_directeur, rev_responsable, rev_technicien (aussi en 390×844). L'état de la maquette est joint : « Planifié », 4 points sur 5, client pas encore confirmé.
Maquette mesurée dans le même navigateur que l'écran réel (`Fiche.dc.html` rendu à 1440×900).

**Verdict.** La structure, la hiérarchie et les blocs sont ceux de la maquette, à 1 à 4 px près. L'écran n'est pas FIDÈLE :
le bloc le plus visible, « Prochaine action », ne propose pas ce que la maquette met en avant (faire confirmer la date par le client).

## Écarts qui comptent
| n° | type | mesure | où |
|---|---|---|---|
| 1 | c + a | Réel : « Poser le 28 déc. » / « Ouvrir le planning ». Maquette : « Confirmer la pose avec M. Bennani » / « Tout est prêt de notre côté. Il n'a pas encore répondu… » / « Envoyer le rappel par WhatsApp » (avec icône). Serveur : `prochaine_action = {cle: poser, detail: null, geste: ouvrir_planning}`, alors que `confirmation-date-pose` dit `a_confirmer` et que la carte dessous affiche « en attente ». Sans la phrase, le bouton est à y = 175 au lieu de 202 et laisse environ 50 px vides dessous. ACHT1902 n'est faite que dans « Prêt à poser ? ». | héros, à droite |
| 2 | a | Le fil parle en journal technique : « Statut : Signé → Matériel commandé », « Date de pose prévue : — → 24 déc. 2026 », « Chantier créé ». Maquette : « Matériel commandé : 14 lignes », « Pose planifiée : …, Équipe Hamza », « Devis signé : chantier créé tout seul ». | fil |
| 3 | a | Échéance « 60 % · Livraison du matériel, à facturer » ; maquette « 40 % à la livraison du matériel, à facturer » (le 60 est une donnée, la tournure non). | L'argent |
| 4 | a | « Ce que voit le client » et « ··· » : 44 px de haut contre 40 ; titre d'entête à x = 101 contre 97. | entête |
| 5 | a | « Dossier réseau : Non concerné. » : seule valeur de la liste avec un point final. | Prêt à poser |

Le lien « Noter l'appel », absent de la maquette, est demandé par ACHT1902 : non compté (il décale « en attente » de 86 px vers la gauche).

## Clés vides à l'écran
- `entete.onduleur_kw` : null sur les 12 chantiers lus (68 à 78, 80). L'écran dit « 1 onduleur », la maquette « 1 onduleur 6 kW ». Le produit semé s'appelle pourtant « Onduleur hybride 5kW ». Je n'ai pas lu la fiche produit : donnée du semis probable, non prouvée.
- `client_site.civilite`, `suivi_par`, `suivi_par_telephone`, `acces` : null sur les 12. La carte n'a donc ni « M. », ni « suivi par Salma », ni la ligne d'accès. Les clés EXISTENT et le champ « Consignes d'accès » est vide : semis probable (b). Le rendu rempli n'est PAS vérifié : semer un lead avec commercial et une consigne pour le juger.

## Données semées (non comptées)
« Youssef Bennani », 6 / 6 au lieu de 14 / 14, photos 0, documents 0, 60 % (dit par DONNEES.md), coûts 37 540, aucun message ni visite dans le fil, pastille « 1 » sur Matériel. Le fil dit « pose 24 déc. » quand l'entête dit 28 déc. : semis probable, à vérifier.

## Conforme (mesuré, réel contre maquette)
Héros 188 px de haut ; fil 870×592 ; Prêt à poser 430×199,6 ; L'argent 202,7 contre 203,4 ; client 157,8 contre 157 ; lignes de « Prêt à poser » au pas de 27 px ; lignes du fil 64,1 contre 64 ;
sept étapes avec leur mention ; titres 24 / 18 / 12 px ; 62 000 / 18 600 / 43 400 DH et barre à 30 %.

## Sort des écarts du lot 2
| n° | sort | preuve |
|---|---|---|
| 1 (lignes « Réservation… », auteurs en courriel) | partiel | Fil : une seule ligne « Matériel sorti du stock : 6 lignes », auteurs « par Nadia Berrada ». Mais « Tout le détail > Documents & historique » garde les 6 « Réservation INST-STD soldée par DEV-L5-01 (1 déjà sorti(s) par la vente). » et la date brute « 2026-12-24 ». |
| 2 (pas de 30 px) | réglé | 27 px |
| 3 (dépensé, %, dates des étapes) | réglé | « dépensé à ce jour 37 540 DH », « 60 % », Signé 24 déc., « avec le client », « tout est payé » |
| 4 (suivi par, accès, puissance) | non fait à l'écran | clés présentes mais null (voir plus haut) |
| 5 (prochaine action) | partiel, compte désormais | point « Le client a confirmé » et « Noter l'appel » ajoutés ; héros inchangé |

## Défauts de geste
Écritures bloquées par mon script pendant les essais du technicien : aucune donnée changée.

| n° | gravité | gestes et constat | capture |
|---|---|---|---|
| G1 | haute | Technicien, Tout le détail > Jalons & gates > Mise en service : je saisis « 412 » dans Tension, je quitte le champ. Aucun bouton pour enregistrer, aucun envoi au serveur ; « Fermer » ferme sans prévenir. Le relevé est perdu, alors que relever est son métier. Les champs de l'Aperçu (statut, adresse, dossier 82-21…) sont de même modifiables sans bouton d'enregistrement ; le statut propose « Matériel commandé » et « En cours ». | `Fiche-technicien-mise-en-service.png` |
| G2 | haute | Technicien, onglet Interventions : « Annuler l'intervention » ouvre la demande de motif (« elle quittera le planning ») ; « Éditer » ouvre la date prévue et le technicien, et « Enregistrer » envoie bien `PATCH interventions/11/` (intercepté). Ce sont des gestes d'écriture hors « cocher et relever ». Si le serveur les refuse : NON vérifié. | `Fiche-technicien-annuler-intervention.png`, `Fiche-technicien-editer-intervention.png` |
| G3 | moyenne | Technicien : « Prêt à poser ? 4 sur 4 » pour le chantier où le bureau lit « 4 sur 5, client en attente ». Le point disparaît au lieu d'être montré : le technicien croit la date acquise. | `Fiche-technicien.png`, `Fiche-responsable.png` |
| G4 | moyenne | Technicien : chaque ouverture de la fiche donne des 404 et des erreurs de console sur `confirmation-date-pose/` et `photos-client/`. Rien de visible à l'écran. | `Fiche-technicien.png` |
| G5 | moyenne | Échap avec le menu « ··· » ouvert ferme toute la fiche au lieu du menu (rejoué, même résultat). Échap avec une note tapée ferme aussi la fiche ; à la réouverture la note est vide, sans avertissement (directeur et technicien). | `Fiche-geste-menu.png`, `Fiche-geste-echap.png` |
| G6 | moyenne | Chantier 75 (Chraibi, « Installé ») : l'entête dit « Équipe Youssef », la carte à droite « 16 déc. · équipe à choisir » en orange, pour une pose déjà faite. Le serveur sert les deux (`equipe_pose` et `pret_a_poser`). | `Fiche-directeur-installe.png` |
| G7 | basse | « Jalons & gates » : jargon. Dans le détail, le contenu dépasse sous la barre du bas (« Fermer »). | `Fiche-geste-detail.png`, `Fiche-technicien-annuler-intervention.png` |

## Argent et droits
- Directeur : bloc complet avec « Coût prévu… (vous seul le voyez) ».
- Responsable : vendu, encaissé, reste et échéance ; aucun coût, ni à l'écran ni dans les réponses du serveur lues. 0 erreur.
- Technicien : aucun montant à l'écran (fiche et sept onglets) ni dans les réponses du serveur aux adresses des chantiers ; « Paiement reçu » retiré du fil ; contrats avec montants non visibles. En 390×844, rien ne déborde en largeur.

## Ce qui marche
« Ce que voit le client » (lecture seule, aucun prix, aussi pour le technicien), « Noter l'appel » (demande claire, « Aucun message ne lui est envoyé »), les cinq pastilles ouvrent le bon onglet, « Ouvrir le planning », « à facturer » (bon devis encadré), « Noter » inactif si vide. Directeur et responsable : 0 réponse 4xx/5xx, 0 erreur de console.

## Pas essayé
« Oui, il a confirmé », enregistrer une note, cocher une ligne de la checklist, changer de statut : ils modifieraient l'état lu par les autres relecteurs. Appeler, WhatsApp, Itinéraire : liens lus, non ouverts. Relecture des trois photos (ACHT1903) : aucune photo semée, donc rien à juger. PDF du technicien et « Archive documentaire » (active pour lui) : non ouverts, à vérifier pour les montants.
