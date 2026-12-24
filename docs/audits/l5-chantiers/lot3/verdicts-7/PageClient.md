# Page du client (lien sans compte) — tour 7

Version servie : `ff56ad77f` (lue dans `.chl5-commit`). Écran 5261, jour du semis : jeudi 24/12/2026.
Tailles : 390×844, 1440×900, 360×640. Captures : `preuve-7/PageClient-*.png`.

## Verdict : PROCHE
La page tient à la maquette (écart maximal 2 px) et tous ses gestes marchent. La date de signature inventée est partie et le retour
de l'équipe est dit sur tous les liens. **Un seul défaut moyen reste, et il attend Reda : les documents de la vente.** Aucun majeur.

## Ce qui sépare de FIDÈLE

### Moyen
| Id | Ce que le client lit | Preuve | Fermable |
|---|---|---|---|
| PC4-05 | « Devis signé » et « Reçu de l'acompte » à télécharger n'existent pas : « Aucun document à consulter pour le moment. » | `-cote-a-cote-390.png` | **demande une décision de Reda** (un lien sans compte peut-il donner des montants ?), puis code |

### Petits
| Id | Écart | Preuve | Fermable |
|---|---|---|---|
| PC5-05 | Avant chargement : page blanche, onglet « TAQINOR — ERP Agentique », description « L'ERP solaire de Taqinor : devis, CRM, stock et facturation. » (scripts retardés exprès de 4 s). Le bon titre n'arrive qu'une fois la page chargée. | `-avant-js-390.png`, titres lus par script | fermable par le code ; le rapport des développeurs dit attendre une réponse de Reda pour `index.html` et `nginx.conf` |
| PC5-04 (reste) | L'aperçu « telle que le client la lit » omet la visite hors pose : 75 sans « Passage prévu samedi 26 décembre. », 77 sans « Passage prévu aujourd'hui. » Pour 72 et 73 c'est corrigé. | `-fiche-75-apercu.png` contre `-chraibi-390.png` ; `-fiche-77-apercu.png` contre `-almanar-390.png` | fermable par le code |
| PC3-04 (reste) | La page du compte rendu n'a ni marque ni contact : le serveur n'envoie pas la société. | `-rapport-390.png` | fermable par le code |
| PC4-08 | Ligne « Garanties et notices : remises le jour de la réception » absente. | `-cote-a-cote-390.png` | **demande une décision de Reda**, puis code |
| PC7-01 (nouveau) | **Kasbah : « Pose commencée samedi 19 décembre. » alors que la seule visite faite est du 20** (arrivée enregistrée le 20). Le 19 est la date de pose *prévue*, comptée comme premier jour de pose. La fiche dit la même chose (« pose depuis le 19 déc. »). Le tour 6 lisait 20 déc. ; les deux fichiers de calcul lus n'ont pas changé depuis, c'est la date prévue du semis qui diffère. | `-planche-kasbah-trois-liens.png`, `-fiche-72.png` | fermable par le code (prendre la première visite faite) |
| PC7-02 (nouveau) | **Kasbah : la fin de pose n'est plus dite.** Le client lit « Votre équipe revient dimanche 27 décembre. » mais plus « Fin de la pose prévue lundi 28 décembre. », lu au tour 6 et toujours connu de la fiche (« Installé, prévu 28 déc. »). L'écran tait la fin dès qu'il y a un retour. Aucune durée n'est écrite non plus. | `-planche-kasbah-trois-liens.png`, `-fiche-72.png` | fermable par le code |

Fermables par le code : 5, tous petits (PC5-05, PC5-04, PC3-04, PC7-01, PC7-02). Décision de Reda : 2 (PC4-05 moyen, PC4-08 petit).

## Tâche de fidélité ACHT1406 : TENUE À L'ÉCRAN
Bennani avec civilité « M. » et commercial Karim Tahiri : « Bonjour M. Bennani », « Karim, suit votre dossier », aux trois tailles
(`-civilite-m-390.png`, `-1440`, `-360`). Document publié sur Atlas : « Compte rendu d'intervention · 23 déc. », « Ouvrir » ouvre la page
du compte rendu dans un nouvel onglet (`-atlas3-document-390.png`). Réserve : devis signé et reçu, voir PC4-05.

## Contre-vérifications du tour 7
- **« Votre devis est signé. » sans la date de création : TENU.** 68, 69, 70, 80 : « Devis signé » sans date, aucune nouvelle de signature.
  Avec une vraie date posée exprès sur 69 : « Devis signé · 1er déc. » et « 1er déc. Votre devis est signé. » (`-signe-1er-dec-390.png`).
- **Retour de l'équipe sur tous les liens : TENU.** Kasbah (3 liens) : dimanche 27 décembre. Atlas (4 liens) : vendredi 25 décembre.
- **« Bonjour Maison » : TENU.** 82 dit « Bonjour, » (`-fiche-82-apercu.png`).
- **Titre de l'onglet dès le premier rendu : NON TENU** (PC5-05).

## Contre-vérifications permanentes
- Date de pose, pas celle du clic : TENU (Chraibi 16 déc., Agdal 21 déc., Al Manar 29 nov., Atlas 23 déc., alors que les statuts ont changé le 24).
  Réserve Kasbah : PC7-01.
- « Bonjour M. X » et conseiller nommé : TENU.
- Prénom tiré d'un identifiant : aucun vu. Le cas d'un compte sans prénom n'a pas été refabriqué à ce tour.
- Titre une fois chargée : « Suivi de votre installation · TAQINOR Démo ».

## Sort des points du tour 6
| Point | Sort | Preuve au tour 7 |
|---|---|---|
| PC6-01 date de signature inventée | RÉGLÉ | `-omar-390.png`, `-bennani-390.png`, `-signe-1er-dec-390.png` |
| PC5-02 prochain passage | RÉGLÉ | `-planche-kasbah-trois-liens.png`, `-atlas3/4/5/6-390.png` |
| PC4-05 devis signé et reçu | NON FAIT | décision de Reda |
| PC5-04 aperçu sans la visite | PARTIEL | 72 et 73 corrigés ; 75 et 77 non |
| PC5-05 titre avant chargement | NON FAIT | `-avant-js-390.png` |
| PC3-04 (reste) compte rendu sans marque | NON FAIT | `-rapport-390.png` |
| PC4-08 garanties et notices | NON FAIT | décision de Reda |
| PC6-02 « Bonjour Maison » | RÉGLÉ | `-fiche-82-apercu.png` |

Compte : 3 RÉGLÉ, 1 PARTIEL, 4 NON FAIT. PC7-02 est une petite perte d'information par rapport au tour 6, liée au correctif de PC5-02.

## Mesures à 390×844 (Bennani, avec civilité)
| Bloc | Maquette | Écran | Écart |
|---|---|---|---|
| En-tête | h 44 | h 44 | 0 |
| Carte du haut | 16, 44, 358×217 | 16, 44, 358×217 | 0 |
| Bouton Confirmer | h 52, l 230 | h 52, l 230 | 0 |
| Titre « Les étapes » (capture) | y 292 | y 292 | 0 |
| Titre « Dernières nouvelles » (capture) | y 490 | y 492 | +2 |
| Pied, boutons | h 68, h 48 | h 68, h 48 | 0 |

Aucun défilement horizontal à 360, 390, 1440. Aucune erreur de console sur les pages ouvertes par lien. Aucun montant à l'écran.
Écart « gardé » : la phrase « Nous vous écrivons à chaque étape » (D-CHL5-24).

## À ne pas casser
- Réponse à la date sur Fassi (`-planche-gestes.png`) : vide, même jour, hors ligne (date gardée), double clic (un seul envoi),
  réponse tenue après rechargement, « Garder la date prévue ». Pose déplacée au bureau : la question est reposée.
- Lien valable pendant une pose de plusieurs jours (Kasbah, visite du 20 terminée ; Atlas, lien du 23).
- Sans réseau : « La page n'a pas pu se charger », « Votre lien de suivi reste valable. », « Réessayer ». Lien inconnu : page neutre.
- Une date d'étape qui contredirait la pose est tue ; une nouvelle sans date n'est pas montrée.

## À vérifier, non essayé
- 82 et autres : « 24 déc. Votre matériel est commandé. » suit le jour où le semis a changé le statut. Probablement le semis.
- Fin de vie du lien après réception ; photos relues puis ouvertes en grand ; « Matériel reçu le … » ; garanties saisies ; PDF du compte rendu.
- WhatsApp, Appeler et l'aperçu fabriqué par WhatsApp : non ouverts. Pas de vrai téléphone.
- Page publique du 81 : aucune intervention, donc aucun lien ; seul son aperçu a été lu (complet).

## Données changées
- Remis et relu : lead 2400 (civilité, commercial : vides), chantier 69 (lead, date de signature : vides), intervention 8 de Fassi
  (26 déc., « à confirmer »).
- Reste sur 70 : dans le fil, une proposition (30 déc.), une confirmation et deux déplacements aller-retour ; la proposition a pu créer une tâche
  au bureau (non regardé).
- Reste sur 73 : lien du compte rendu de l'intervention 3, donc la page d'Atlas montre « Compte rendu d'intervention · 23 déc. » Non retiré.
- Liens de suivi demandés pour les interventions 2 à 17 (créés s'ils n'existaient pas).
- Pas de moi : pose de Fassi déplacée au 25 puis remise au 26 par d'autres relecteurs pendant mon passage ; certaines captures disent donc 25.
