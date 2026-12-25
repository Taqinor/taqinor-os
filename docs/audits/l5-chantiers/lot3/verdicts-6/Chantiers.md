# Tous les chantiers (`/chantiers`) — verdict du tour 6

Relecteur neuf, 24/12/2026, 11 h 03 à 11 h 20, pile locale, 1440×900. L'écran servi vient du dossier `code-3d3e6c5a8`, construit à
10 h 51. La version du serveur n'a pas pu être vérifiée : aucun numéro n'est lisible dans la page, et je n'ai pas le droit à docker.
Profils : demo_admin, rev_directeur, rev_responsable, rev_adminventes, rev_technicien, rev_technicien2, rev_commercial.
Captures : `lot3/preuve-6/Chantiers-*.png` (abrégées `-nom.png`).

## Verdict : PROCHE

La forme est celle de la maquette (`-cote-a-cote.png`). Trois points moyens restent sur cet écran. Un point majeur est à un clic,
sur la fiche du chantier 81 : elle propose d'appeler un client qui a demandé à ne plus être contacté.

## Ce qui sépare de FIDÈLE

| Id | Gravité | Constat | Preuve | Fermable |
|---|---|---|---|---|
| C6-1 | **majeur** (écran Fiche, ouvert depuis la carte) | **Villa Opposée (81)** : la carte n'offre aucun contact, mais la fiche affiche « Appeler » et « WhatsApp », actifs, comme pour tout autre client. Aucun mot ne dit que le client s'y oppose, ni sur la carte ni dans la fiche. Vu par le Directeur, le Responsable et l'Administratrice des ventes | `-fiche-81-rev_directeur.png`, `-fiche-81-rev_responsable.png`, `-fiche-81-rev_adminventes.png` | fermable par le code |
| C5-1 | moyen | **La recherche promet le numéro de série et ne le trouve pas.** `SN-ATLAS-0001` et `sn-atlas-0096` donnent « 0 affiché », pour le Directeur, le Responsable et le technicien de ce chantier | `-recherche-SNATLAS0001-rev_directeur.png`, `-recherche-SNATLAS0001-rev_technicien.png` | fermable par le code |
| C5-3 | moyen | **Une réserve ouverte ne se lit pas sur la carte.** École Al Manar (1 réserve) dit « Livraison du matériel à encaisser », la maquette « 1 réserve ouverte ». Omar Chraibi (2 réserves) dit « Réception à faire, posé il y a 8 jours ». La réserve n'est que dans le fil de la fiche | `-cote-a-cote.png`, `-fiche-77-rev_directeur.png` | fermable par le code en seconde ligne, comme « Client sans nouvelle » ; la faire passer avant l'argent demande une décision de Reda |
| C6-2 | moyen (nouveau, recul depuis le tour 5) | **« Dossier réseau à renseigner » cache l'action du jour.** Bennani disait « Pose lun. 28 déc., client à confirmer » (maquette « Pose mer. 23, client à confirmer ») ; elle dit maintenant, en rouge, « Pose lun. 28 déc., dossier réseau à renseigner ». Idrissi disait « date de pose à fixer » (maquette « Prêt à poser, date à fixer ») ; elle dit « Dossier réseau à renseigner ». Plus rien sur le tableau ne rappelle de confirmer le client ou de fixer la date | `-cote-a-cote.png`, `-vue-Liste.png` | demande une décision de Reda : le dossier réseau passe-t-il devant, ou en seconde ligne ? |
| C5-2 (reste) | mineur | **« Passer outre » pour un pas refusé** : 7 lignes d'un bloc, avec le conseil à l'équipe (« Créez le bon… ») avant ce que le Directeur valide | `-un-pas-dialogue.png` | fermable par le code |
| C6-3 | mineur (nouveau) | **Après « Passer outre », rien ne bouge tant que le serveur n'a pas répondu** : la fenêtre se ferme et la carte reste à sa place, sans « Mise à jour… ». 1,9 s au premier essai, plus de 6 s au second, alors que le recul était bien fait. On croit avoir échoué. Serveur lent, partagé avec d'autres relecteurs | `-recul-deux-apres.png` | fermable par le code |
| C5-4 | mineur | **Kasbah** : « En retard de 2 jours », sans « reprise mar. 22 » | `-cote-a-cote.png` | fermable par le code |
| C5-6 (reste) | mineur | **« Mes chantiers » vide, puis « Tous »** : le titre et les pastilles disparaissent de 1,7 à 3,7 s pour les profils de bureau (mesuré à chaque fois, sans capture) | mesures du parcours | fermable par le code |
| C5-8 | mineur | La fiche dit « Industriel / Commercial » et « Agricole (pompage) », la carte « Professionnel » et « Pompage agricole » | `-fiche-77-rev_directeur.png`, `-fiche-74-rev_directeur.png` | fermable par le code |
| C5-9 | forme | « Professionnel » au lieu de « Commerce » ou « Industrie » ; pompage en kWc au lieu de CV | `-cote-a-cote.png` | demande une décision de Reda |
| C5-10 | forme | Lien « Tableau complet » au pied, absent de la maquette | `-cote-a-cote.png` | demande une décision de Reda |

Hors maquette, mineur, par le code : « kasbah marrakech » ne trouve toujours rien, « marrakech » trouve l'hôtel
(`-recherche-kasbahmarrakech-rev_directeur.png`).

## Points du tour 5

| Point | Sort | Vu à l'écran |
|---|---|---|
| C5-1 numéro de série | NON FAIT | ci-dessus. Le texte de l'Administratrice des ventes ne le promet pas |
| C5-2 dialogue « Passer outre » | PARTIEL | titre à 21 px du haut et des côtés, trace dite une seule fois, dialogues de deux pas clairs. Reste le bloc du pas refusé |
| C5-3 réserve | NON FAIT | ci-dessus |
| C5-4 reprise de Kasbah | NON FAIT | ci-dessus |
| C5-5 texte de recherche coupé | RÉGLÉ | « Client, ville, référence ou numéro de série » entier |
| C5-6 faux vide | PARTIEL | la fausse phrase « Aucun chantier » n'est pas réapparue en 3 essais par profil. Reste le cadre effacé |
| C5-7 pastille « 0 » du Commercial | RÉGLÉ | « 0 chantier », puis « Aucun chantier issu de vos devis pour l'instant. » (`-reel-rev_commercial.png`) |
| C5-8 mots du type | NON FAIT | ci-dessus |
| C5-9 Commerce, Industrie, CV | NON FAIT | attend Reda |
| C5-10 « Tableau complet » | NON FAIT | attend Reda |

Total : 2 RÉGLÉ, 2 PARTIEL, 6 NON FAIT, 0 RÉGRESSION. C6-2 est un recul, mais sur un texte qui n'était pas un point du tour 5.

## Contre-vérifications demandées

| Demande | Résultat |
|---|---|
| Kasbah en retard n'est plus vert | tenu à 11 h 03 : rouge, pastille 1, filtre 1. Vers 11 h 11, un autre que moi a changé sa date : la carte est passée au vert « Pose en cours, suite le 30 déc. », puis « le 27 déc. », pastille 0 |
| « à régler » dit AUSSI « Sans nouvelle, N jours » | **non constatable** : le seul chantier sans nouvelle, le 82, est « à surveiller » |
| Chantier 82 : sans nouvelle, 9 jours | tenu : « Acompte attendu », puis « Client sans nouvelle depuis 9 jours », sur la carte et en Liste. Sa fiche ne le dit pas |
| Le Directeur recule de deux étapes avec motif | tenu : Planifié vers Signé, motif obligatoire, inscrit au fil (`-recul-deux-dialogue.png`, `-fiche-78-fil.png`). Reste C6-3 |
| « Matériel manquant » suit le badge | tenu : pastille 1, liste 1 (Riad Fassi), rail 1 |
| En-tête vu par le Commercial | tenu |
| Recherche `SN-ATLAS-0001` | non tenu (C5-1) |
| Réserve ouverte lisible sur la carte | non tenu (C5-3) |
| La carte 81 n'offre aucun contact | tenu pour la carte ; non tenu pour sa fiche, et le motif ne se lit nulle part (C6-1) |

## Tâche de fidélité ACHT1400 : NON TENUE À L'ÉCRAN

Tenu : recherche de 40 px au texte entier, vues Liste et Carte dans le cadre, seconde ligne « sans nouvelle » vue sur une vraie
donnée, aucun texte de carte coupé sur les captures regardées. Non tenu : le verdict reste PROCHE, avec trois points moyens.

## Autres gestes vérifiés

- Responsable : un pas refusé, la cause et la marche à suivre dans un seul bandeau ; deux pas en arrière refusés en une phrase, sans
  requête (`-refus-pas-rev_responsable.png`, `-refus-recul-rev_responsable.png`).
- Administratrice des ventes : le glisser n'envoie rien et la phrase « Glisser une carte » n'est pas affichée.
- Annuler le dialogue du Directeur laisse la carte à « Signé ».
- Techniciens : 1 chantier pour le premier, aucun montant ; 0 pour le second, avec une phrase claire.

## À ne pas casser

La forme des colonnes et des cartes, la seconde ligne « Client sans nouvelle », le motif obligatoire, le bandeau unique du
Responsable, « N affichés sur 15 » et « dus sur l'étape », l'accueil du Commercial, les vues Liste et Carte.

## À vérifier

- Vue Carte : le fond de carte est gris, avec un seul repère (`-vue-Carte.png`). Sans doute l'absence d'accès à internet sur la pile.
- Administratrice des ventes : un refus 403 muet sur `confirmation-date-pose` à l'ouverture des fiches. Aucun effet visible constaté.

## Pas essayé

Dépôt au clavier, mode sombre, téléphone, autres largeurs, tableau du Commercial avec des chantiers (le sien est vide), saut vers
Installé ou plus loin, appareil du parc portant un numéro de série, liens « Appeler » et « WhatsApp » (non cliqués, exprès).

## Données changées

Villa El Amrani (78) : Signé, Planifié, puis Signé, par rev_directeur, motif « Essai de relecture, tour 6 ». Étape, nombres et totaux
identiques avant et après, relus après rechargement. Restent 7 lignes dans son fil. Les autres essais ont été refusés ou annulés avant
validation. Les changements de Kasbah (72) ne viennent pas de moi.
