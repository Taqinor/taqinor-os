# PageClient — page publique du client, tour 4

Tête ae2cef46ef, pile 5261/8051, jour du semis jeudi 24/12/2026. Lue à 390×844 puis 1440×900, et à 360×640.
Captures : `preuve-4/PageClient-*.png`. Verdict libre écrit AVANT la lecture de celui du tour 3.

## Verdict : PROCHE

La forme de la maquette est tenue (écart maximal mesuré : 2 px), les gestes « Confirmer cette date » et « Proposer une
autre date » aboutissent des deux côtés, le circuit photo aussi. Il reste une date fausse que le client lit après sa
pose, et trois choses que la page sait ou devrait savoir et ne dit pas.

## Ce qui sépare de FIDÈLE

### Majeur
| Id | Ce que le client lit | Preuve | Fermable |
|---|---|---|---|
| PC4-01 | **Après la pose, la date de la pose est fausse** : « Pose · 24 déc. » et « 24 déc. La pose a commencé. » sur les TROIS chantiers posés ouverts. | Chraibi (75) : fiche « pose le mercredi 16 décembre » ; Agdal (74) : lundi 21 décembre ; Al Manar (77) : dimanche 29 novembre. `PageClient-15-390.png`, `-agdal-heure-reelle-390.png`, `-petit-17-haut.png`. Le même JSON sert pourtant la bonne date dans `pose.date_debut`. La page lit le jour où le statut a été changé (journal). Réserve : ici ce jour est celui du semis ; dans la vraie vie, il suffit que le bureau fasse avancer la carte en retard. | par le code : pose passée = `pose.date_debut` pour l'étape et la nouvelle, sinon aucune date |

### Moyens
| Id | Écart | Preuve | Fermable |
|---|---|---|---|
| PC4-02 | **Le jour en cours n'est pas dit.** Atlas (73) : « Votre équipe est sur place aujourd'hui. Date de votre pose : mercredi 23 décembre. […] pendant quatre jours. » La fiche dit « jour 2 sur 4 » et le JSON public sert `jour {n: 2, total: 4}` ; l'écran n'en fait rien. | `PageClient-documents-73-390.png`, `-photo-2-fiche-acceptee.png` | par le code |
| PC4-03 | **Pose interrompue : le client ne sait pas quand l'équipe revient.** Kasbah (72) : « Votre pose est en cours / Date de votre pose : samedi 19 décembre / Trois personnes, pendant dix jours. » Personne n'est sur place ; l'interne dit « Pose en cours, suite le 27 déc. ». « Dix jours » compte l'interruption comme du travail. | `PageClient-14-390.png`, liste des chantiers | par le code |
| PC4-04 | **La visite pour laquelle le lien existe n'est pas annoncée** quand ce n'est pas la pose et qu'aucune heure n'est saisie. Lien de Chraibi : contrôle samedi 26 décembre, la page ne dit que « Mise en service / Étape suivante : Réception avec vous ». Lien d'Al Manar : contrôle AUJOURD'HUI, rien. | `PageClient-15-390.png`, `-17-390.png` ; dates lues sur les interventions 15 et 17 | par le code |
| PC4-05 | **« Devis signé » et « Reçu de l'acompte » à télécharger n'existent pas** (deux gestes de la maquette). « Vos documents » ne montre que le compte rendu, et seulement si quelqu'un a préparé son lien ; sinon « Aucun document à consulter pour le moment. », même pour un client dont le devis est signé. | `PageClient-10-390.png` contre `maquettes/captures/TelClient.png` ; `documents: []` sur les 11 pages valides | **décision de Reda** : un lien sans compte peut-il donner le devis signé et le reçu, donc des montants ? Une fois tranché, code. |

### Forme (aucune ne dépasse 4 px à 390)
- PC4-06 — Réseau coupé puis « Confirmer cette date » : « Un souci de notre côté, réessayez dans un instant. » C'est la
  connexion du client qui manque. `PageClient-geste-7-hors-ligne-390.png`. Par le code.
- PC4-07 — À 1440, la colonne de 430 px est sur fond crème, posée sur une page blanc bleuté : deux fonds se coupent net,
  de haut en bas. `PageClient-10-1440.png`. Pas de maquette à cette taille. Par le code.
- PC4-08 — Ligne « Garanties et notices : remises le jour de la réception » absente ; la page ne parle des garanties que si
  une durée est saisie (aucune ici). Par le code (phrase sans donnée) si Reda veut cette promesse écrite.

## Mesures à 390×844 (Bennani, intervention 10)
| Bloc | Maquette | Écran | Écart |
|---|---|---|---|
| En-tête | h 44 | h 44 | 0 |
| Carte du haut | 16, 44, 358×217 | 16, 44, 358×217,2 | 0 |
| Bouton Confirmer | h 52, l 230 | h 52, l 229,6 | 0 |
| Les étapes | y 271, h 188 | y 271,2, h 189,5 | +1,5 |
| Nouvelles et documents | y 469, l 358 | y 470,7, l 358 | +1,7 (hauteur : données) |
| Ligne avec photo | h 44, vignette 44×44 | h 44, vignette 44×44 | 0 |
| Pied, boutons | h 68, h 48 | h 68, h 48 | 0 |

Aucun défilement horizontal à 360, 390 et 1440. À 360×640, le bas de la dernière carte s'arrête 10 px au-dessus du pied.

## Points rejoués exprès
- **Montants, coûts, prix d'achat** : aucun, ni à l'écran ni dans les clés du JSON des 11 pages valides, ni dans le compte
  rendu PDF (2 pages lues en entier).
- **Date de pose = fiche** : Bennani 28 déc., Fassi 26 déc., Tazi 24 déc., Lahcen 28 déc., Atlas 23 déc., Kasbah 19 déc. :
  identiques. Après la pose : PC4-01.
- **Pose commencée** : premier jour réel dit (Atlas, Kasbah). Jour en cours : non (PC4-02).
- **Pose passée jamais « est prévue »** : tenu sur les trois chantiers posés, et rejoué pour de vrai : pose de Fassi mise au
  23 décembre, la page dit « Votre pose était prévue mercredi 23 décembre » sans question ni heure
  (`PageClient-date-passee-70-390.png`), puis date remise au 26.
- **Conseiller** : aucun commercial n'est rattaché aux chantiers semés ; le pied dit « TAQINOR Démo, votre installateur »,
  jamais un identifiant. Le prénom affiché n'a donc PAS été vu.
- **Lien inconnu = lien expiré** : même statut 404, même texte, même titre d'onglet, même taille de page, aucune marque.
- **Documents vides** : « Aucun document à consulter pour le moment. » (voir PC4-05).
- **Compte rendu ouvert depuis le lien** : s'ouvre dans un nouvel onglet ; « Équipe : Hamza, Anas, Mehdi », prénoms seuls,
  à l'écran comme dans le PDF.
- **Proposer une autre date** (Fassi) : vide = « Choisissez le jour qui vous conviendrait. » ; même jour = « Choisissez un
  jour différent de la date prévue. » ; 6 janvier envoyé en double clic = UNE ligne au journal, UNE tâche, texte juste
  après rechargement. « Garder la date prévue » = « Vous avez confirmé cette date. Merci. » ; la fiche dit « Le client a
  confirmé, par son lien · 24 déc. » et la tâche n'est plus rattachée.
- **Photos** : choisie = invisible du client ; acceptée au bureau = « Photo de votre chantier » avec vignette 44×44 qui
  s'ouvre ; retirée = disparaît.
- **Créneau du jour** (Agdal) : à 8 h 10 « entre 9 h et 10 h » ; à 10 h 30 (horloge simulée) « attendue ce matin ».

## Sort des points du tour 3 (écrit après lecture de `verdicts-3/PageClient.md`)
| Point | Sort | Preuve au tour 4 |
|---|---|---|
| PC3-01 date passée au futur | RÉGLÉ | « Votre pose était prévue mercredi 23 décembre » |
| PC3-02 quatre dates pour une pose | PARTIEL | Pose en cours : 72 et 73 disent la date de la fiche (19 et 23 déc.). Manque le retour de l'équipe (PC4-03) ; une fois posé, la date redevient fausse (PC4-01) |
| PC3-03 compte rendu en 404 | RÉGLÉ | « Ouvrir » depuis la page du 73 ouvre le compte rendu ; le PDF répond 200 |
| PC3-04 compte rendu sans mise en forme | PARTIEL | Page mise en forme, bouton or « Télécharger le compte-rendu (PDF) ». Toujours ni marque ni contact sur la page (`-compte-rendu-3-390.png`) |
| PC3-05 carte du haut contre « Vous êtes ici » | RÉGLÉ | 68 : « Votre devis est signé » ; 80 : « Votre matériel est commandé » ; même étape que la pastille |
| PC3-06 rien après la pose | PARTIEL | « Étape suivante : … » ajouté ; la visite prévue n'est toujours pas dite (PC4-04) |
| PC3-07 « Bonjour Hôtel » | RÉGLÉ | « Bonjour, » sur 70, 72, 73, 74, 77, 80 ; « Bonjour Youssef », « Bonjour Omar » gardés |
| PC3-08 devis signé et reçu absents | NON FAIT | PC4-05, décision de Reda |
| PC3-09 photo datée dans le futur | PARTIEL | Le code tait une date future ; pas rejoué à l'écran : la photo vue portait « 24 déc. », le jour même |
| PC3-10 créneau passé | RÉGLÉ | 10 h 30 : « L'équipe est attendue ce matin. » |
| PC3-11 2 px de décalage, vide au-dessus du pied | NON FAIT | Toujours +1,5 et +1,7 px, sous le seuil de 4 px ; 150 px vides (suite de PC4-05) |
| PC3-12 date de réception du matériel | PARTIEL | Le serveur sait dire « Matériel reçu » ; aucun chantier semé ne le montre, même Bennani, « Matériel complet » dans la liste des chantiers (peut venir du stock). À vérifier avec une réception enregistrée |
| PC3-13 « Ouvrir », point médian seul à 360, deux orthographes | NON FAIT | Les trois y sont encore (`-petit-4-documents.png`, `-compte-rendu-3-390.png`) |
| PC3-14 carte confirmée trop haute | NON FAIT | 244 px contre 217 (`-geste-5-confirmee-390.png`) |
| PC3-15 « 26 déc.. » dans le fil de la fiche | NON FAIT | `-geste-6-fiche-confirmee.png`, deux lignes ; défaut de la fiche, pas de cette page |

Compte : 5 RÉGLÉ, 5 PARTIEL, 5 NON FAIT, 0 RÉGRESSION. PC3-13, PC3-14 et le reste de PC3-04 s'ajoutent à la liste de forme
ci-dessus ; tous fermables par le code.

## À ne pas casser
- Réponse à la date : textes, refus, double clic sans doublon, tenue après rechargement ; une date déplacée au bureau
  remet la question au client (vu sur Fassi).
- Page neutre identique pour un lien inconnu et un lien expiré.
- Photo invisible avant relecture, coupée au retrait.
- Géométrie de la carte du haut, bouton de 52 px, pied de 68 px, marge de 10 px au-dessus du pied à 360×640.
- Prénoms seuls ; aucun montant ; « Bonjour, » pour une société.
- L'aperçu « Ce que voit le client » de la fiche 73 dit la même chose que la page publique.

## À vérifier, non essayé
- Le prénom et le numéro du conseiller au pied : aucun lead rattaché aux chantiers du semis.
- Ce que WhatsApp montre du lien envoyé : le HTML brut porte encore « TAQINOR — ERP Agentique » et « L'ERP solaire de
  Taqinor : devis, CRM, stock et facturation » ; l'aperçu de WhatsApp n'a pas été vu.
- WhatsApp vise le numéro de la société, un fixe dans le semis (05 22…) : lien lu, non ouvert.
- Un chantier clôturé, un chef sans prénom, trois photos d'un coup, un vrai téléphone.
- Le choix des photos sur le téléphone du technicien : fait par l'appel réseau de l'écran, pas par l'écran lui-même.

## Données changées
- 70 (Fassi) : une autre date proposée puis la date confirmée ; pose mise au 23 puis REMISE au 26 décembre. État final relu :
  26-27 décembre, « à confirmer » comme au départ. Restent des lignes dans le fil et la tâche 792, créée par la
  proposition (état final non relu).
- 73 (Atlas) : une photo déjà présente choisie, acceptée puis retirée. Elle reste « retirée ». Aucune photo déposée.
- Liens de suivi demandés pour 12 interventions, liens de compte rendu pour 3 et 12 : créés s'ils n'existaient pas. Le compte
  rendu du 23 déc. paraît donc maintenant sur la page du client de 73. Aucun lien coupé.
