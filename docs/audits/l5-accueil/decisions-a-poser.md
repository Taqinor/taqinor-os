# Décisions à poser au fondateur — accueil et approbations

**RÉPONDU le 01/01/2027.** Reda a répondu lui-même dans la fenêtre de questions du poste, maquettes montrées ; réponses
transmises à cette session par le poste. **Il a pris l'option recommandée partout.** Le reste du fichier est gardé comme posé.

| Question | Réponse (libellé de l'option) |
|---|---|
| H1 | « Yes, a 'À traiter' band », en sachant que cela revient sur D-ASUP-7 |
| H2 | « Things waiting for me » (sinon aucun chiffre) |
| H4 | « What I can decide + my requests » (le Directeur voit tout) |
| H5 | « Yes, for chosen dates » (averti, voit, décide, « au nom de », date de fin obligatoire) |
| H8 | « 'Approuvé, Annuler' for a few seconds » (confirmation pour un lot ou l'irréversible ; le refus garde son motif) |
| H11 | « Yes, add the field » (une migration additive) |
| H3, H6, H7, H9, H10 | « Yes, all five » ; H7 : sa propre demande, motif obligatoire, « Passe-outre du directeur » |

Pas encore répondu : le § C (références visuelles, mots d'ambiance).
Maquettes : dossier `maquettes/` (fichiers `.html`), images dans `maquettes/captures/`. Données fictives.
Preuves : `recherche/SYNTHESE-RECHERCHE.md`, notre usage lu dans le code (`inventaire.md`), jamais mesuré en production.

## A. Six vraies questions

### H1 — L'accueil dit-il à chacun ce qui l'attend ?
Aujourd'hui : une grille d'applications. Trouver ce qui a besoin de lui demande au directeur environ 7 clics et 6 écrans.
**À dire d'abord : cela revient sur D-ASUP-7 (17/11/2026), où tu as choisi de retirer les compteurs « en retard /
aujourd'hui » plutôt que d'en faire une tuile d'accueil.**
1. **Oui, une bande « À traiter » au-dessus de la grille (recommandé).** Mes décisions, relances en retard, visites du
   jour et tâches ; chaque ligne ouvre la liste déjà filtrée. La grille reste dessous, inchangée.
2. Chacun choisit son écran d'ouverture, sans bande.
3. Ne rien changer.

Ouvrir : `Accueil-Directeur`, `Accueil-Commerciale`, `Accueil-Technicien` (option 1), `Accueil-choix-arrivee` (option 2),
et pour les cas limites `Accueil-vide-telephone`, `Accueil-non-charge-telephone`.
Pour : Jobber, HubSpot et GitHub ouvrent ainsi ; au moins 13 personnes le demandent ailleurs (9 Asana, 4 Dolibarr).
Contre : aucune étude ne mesure un gain. Si c'est faux : une bande ignorée, retirée par un interrupteur.

### H2 — Que compte le chiffre sous une tuile ?
Aujourd'hui : des kWc, des dirhams de publicité, une note sur 100, tous les leads de la société, sans unité.
1. **Le nombre de choses qui attendent la personne dans cette application, sinon aucun chiffre (recommandé).**
   Les kWc, dirhams et notes restent dans leurs tableaux de bord.
2. Garder ces indicateurs, avec leur unité.
3. Aucun chiffre sur les tuiles.

Ouvrir : `Accueil-Directeur`, `Accueil-Commerciale`. Si c'est faux : faible, réversible.

### H4 — Qui voit quoi dans la boîte d'approbations ?
Aujourd'hui : tout compte interne voit toutes les demandes de la société et les boutons, puis reçoit un refus en touchant.
1. **Chacun voit ce qu'il peut décider, plus « Mes demandes » ; le Directeur voit tout (recommandé).**
2. Tout le monde voit tout, mais sans les boutons interdits.

Ouvrir : `Approbations`, `Approbations-mes-demandes-telephone`, `Approbations-decidees`.

### H5 — Le suppléant décide-t-il vraiment à ta place ?
Aujourd'hui : l'écran promet « votre suppléant voit et décide vos demandes », mais la file ne change pas.
1. **Oui : pendant les dates choisies, il est averti, voit et décide ; chaque décision est notée « au nom de »
   (recommandé).** Date de fin obligatoire.
2. Non : on corrige seulement la phrase.
3. Retirer la suppléance.

Ouvrir : `Approbations-delegations` (celui qui délègue), `Approbations-suppleant-telephone` (le suppléant).

### H8 — Que se passe-t-il quand on touche « Approuver » ?
Aujourd'hui : l'approbation part au premier toucher, sans retour possible.
1. **« Approuvé, Annuler » pendant quelques secondes ; une confirmation seulement pour un lot ou ce qui ne se défait pas
   (recommandé).** Le refus garde son motif.
2. Une confirmation à chaque fois.
3. Ne rien changer.

Ouvrir : `Approbations-telephone`, `Approbations-confirmer-telephone`, `Approbations-lot`, `Approbations-decidees`.
Pourquoi pas la confirmation partout : répétée, on ne la lit plus (47 % remarquent un changement la première fois, 7 %
ensuite). À dire : aucun produit étudié n'a ce « Annuler » sur une approbation ; la durée est à essayer.

### H11 — Garder le motif quand on refuse une automatisation ?
Aujourd'hui : l'écran promet que le motif est « transmis tel quel », mais il est perdu. Le garder **ajoute un champ en
base (une migration)**, d'où la question.
1. **Oui, ajouter le champ et transmettre le motif (recommandé).**
2. Non, corriger seulement la phrase.

Ouvrir : `Approbations-refus-automatisation-telephone`, `Approbations-refus-telephone`.

## B. Cinq points à confirmer d'un seul « oui »
Une règle écrite y répond déjà, ou aucune autre option sérieuse n'existe. À poser en une question :
« Je fais ces cinq points comme indiqué ? »

| # | Ce qui serait fait | Pourquoi ce n'est pas une vraie question | Ouvrir |
|---|---|---|---|
| H3 | Hors Directeur et Administrateur, les chiffres de l'accueil se limitent à ceux de la personne. Aujourd'hui une commerciale reçoit ceux de toute la société. | Déjà répondu : D-ALEC-2 (11/11/2026) nomme l'accueil. | `Accueil-Commerciale` |
| H6 | Les demandes libres entrent dans la même file, avec leurs valeurs et pièces visibles avant de décider. | Deux files et un compteur qui en oublie une : aucun avantage trouvé. | `Approbations`, `Approbations-fiche-libre-telephone` |
| H7 | Le Directeur peut approuver sa propre demande : motif obligatoire, ligne « Passe-outre du directeur » au journal. | « Le directeur peut tout » (03/12/2026). Cette règle vise les gels par statut ; l'étendre ici est une lecture, d'où la confirmation. L'administrateur passe déjà pour les circuits et les automatisations ; les documents refusent toujours ; les achats refusent seulement si la séparation stricte est activée (éteinte par défaut). | `Approbations-passe-outre-telephone` |
| H9 | Une tuile « Approbations » à son nom. Aujourd'hui, technicien et magasinier y entrent par une tuile « ANALYSE ». | Une tuile doit dire ce qu'elle ouvre. | `Accueil-tuile-approbations-telephone` |
| H10 | Toucher une demande ouvre une fiche courte sur place, avec Approuver et Refuser. Aujourd'hui, seul un achat a un lien, et il ouvre le chantier. | On ne décide pas sans voir ce qu'on décide. | `Approbations`, `Approbations-fiche-telephone`, `Approbations-fiche-remise-telephone` |

## C. À valider avec les maquettes (critère K8)
- **Référence visuelle** : Things 3 « Today » pour l'accueil ; Linear « Inbox » au bureau ; Spendesk ou Microsoft
  Dynamics au téléphone. Adresses : `recherche/SYNTHESE-RECHERCHE.md` § 3.3.
- **Mots d'ambiance** : calme, net, rangé, franc, lumineux sur nuit.

## D. Apparue en construisant : RÉPONDUE par Reda le 02/01/2027, transmise par le poste (session Ventes)

**« Whole team »** : « Commercial responsable » voit les relances de toute l'équipe sur l'accueil, et l'écran le dit
(« relances de l'équipe », « (équipe) » sous la tuile CRM). Les autres rôles hors Directeur et Administrateur : les leurs.
**Écart constaté dans le registre des rôles, rien changé** : « Responsable », « Utilisateur » et « Admin Ventes » voient eux
aussi tous les leads du CRM, donc les relances de tous ; « Viewer » voit celles de son équipe. L'écran leur écrit « équipe ».
Les limiter demande de changer leur portée, ou que l'accueil filtre par propriétaire : à confirmer. Question d'origine :

Les chiffres de relance CRM de l'accueil suivent ce que le rôle voit dans le CRM. « Commercial responsable » voit tous les
leads, donc reçoit les relances de toute la société, alors que H3 dit « ceux de la personne » hors Directeur et
Administrateur. Deux choix : garder (il dirige l'équipe), ou ne lui montrer que les siennes.

## E. RÉPONDUE par Reda le 02/01/2027, transmise par le poste (session Ventes) : qui décide une étape réservée à un rôle ?

**Ses mots : « Named role + Director ».** La question posée recommandait : le rôle que nomme l'étape (plus le Directeur), et un
modèle qui nomme un rôle inexistant ne s'installe pas tant qu'un rôle n'est pas choisi. Aucun circuit n'est installé en production
(selon le poste). Cette première réponse portait sur qui décide ; l'installation, ajoutée par le poste, lui a été reposée à part.

**L'installation est aussi SA décision : « Yes, keep it »** (Reda, 02/01/2027, transmis par le poste). La question : un modèle de
circuit dont une étape nomme un rôle absent de la société ne s'installe pas tant qu'un rôle n'est pas choisi pour elle ; la garder ?
Déjà construit ainsi, aucun changement de code.

**Construit et appliqué par le poste (`dd17d84afb`)** :
- une étape réservée à un rôle est vue et décidée par un compte qui porte CE rôle, même sous le niveau responsable, et par le
  Directeur ; par les quatre portes (boîte, route directe, lot de la boîte, lot du moteur). Le demandeur ne décide jamais la sienne ;
- installer un modèle dont une étape nomme un rôle absent de la société est refusé (409), en nommant l'étape et le rôle ; l'appel
  accepte un rôle choisi par étape (`roles`). Aucun écran n'installe ces modèles aujourd'hui : rien à dessiner.

**Ce que je n'ai pas changé, à savoir :**
- « Administrateur » et « Responsable » restent des NIVEAUX, pas des noms de rôle : une étape « Responsable » se décide par tout
  compte de niveau responsable ou administrateur. Les règles d'approbation existantes les écrivent ainsi ;
- le suppléant nommé d'un absent décide à sa place (décision H5), y compris pour un Commercial absent ; l'Administrateur garde
  sa propre demande quand il a le droit de décider l'étape ;
- « Directeur » se reconnaît à son droit, pas à son nom : un rôle créé sous ce nom sans ce droit ne décide rien.

**L'avis suit la même règle : correctif `avis-etape-role.patch`, à appliquer par le poste** (fichiers de Paramètres :
`apps/notifications/droits.py`, `apps/notifications/signals.py`, `apps/automation/services.py`, et le test
`apps/notifications/test_ntwfl5_workflow_notify.py`). Pour une étape réservée à un rôle, « Approbation demandée » et la relance
partent aux porteurs du rôle et au Directeur, et à eux seuls ; le suppléant d'un porteur absent est prévenu aussi. Une règle de
routage de Paramètres n'écarte plus ceux qui peuvent décider ; un destinataire de la règle qui ne peut pas décider cette étape ne
reçoit rien. Si personne ne peut la décider, les responsables sont prévenus. Sans rôle demandé : comme avant.

État d'avant la réponse : la règle d'alors appliquée aux six modèles livrés (20 étapes) et aux rôles livrés avec l'ERP.

**Rôle existant, sous le niveau responsable : 6 étapes**
| Modèle de circuit | Étape | Rôle demandé |
|---|---|---|
| Relance devis (suivi commercial) | 1. Premier rappel client (J+2) | Commercial |
| Relance devis (suivi commercial) | 2. Relance téléphonique (J+5) | Commercial |
| Rappel garantie (suivi après-vente) | 3. Proposition de contrat de maintenance | Commercial |
| Validation devis forte remise | 1. Justification de la remise | Commercial |
| Onboarding chantier (lancement installation) | 3. Validation du matériel et du stock | Magasinier |
| Réclamation SAV complexe | 2. Diagnostic technique sur site | Technicien |

**Rôle qui n'existe pas parmi les rôles livrés : 8 étapes**, sur quatre modèles, qui ne s'installeront donc plus sans choisir un rôle.
| Modèle de circuit | Étape | Rôle demandé |
|---|---|---|
| Onboarding chantier (lancement installation) | 1. Préparation du dossier technique | Bureau d’études |
| Onboarding chantier (lancement installation) | 2. Planification de l’intervention | Responsable technique |
| Onboarding chantier (lancement installation) | 4. Lancement des travaux | Chef de chantier |
| Onboarding chantier grand compte | 2. Revue technique bureau d’études | Bureau d’études |
| Onboarding chantier grand compte | 3. Validation accès et logistique du site | Chef de chantier |
| Rappel garantie (suivi après-vente) | 2. Prise de contact client | Service après-vente |
| Réclamation SAV complexe | 1. Qualification de la réclamation | Service après-vente |
| Réclamation SAV complexe | 3. Arbitrage de la prise en charge | Responsable SAV |

Les six autres étapes : deux demandent le Directeur, deux « Responsable commercial », une « Responsable », une est automatique.
Non vérifié ici : quels rôles la production a créés.

## À dire en montrant les maquettes
- « Approuver et envoyer » est une proposition : aujourd'hui, approuver une remise débloque l'envoi sans envoyer.
- Une remise n'est pas encore une source de la boîte ; le seuil de 10 % de la fiche est un exemple.
- Les choix pris seul pendant la construction sont dans `ETAT.md` § 5 ; ce ne sont pas des décisions de Reda.
