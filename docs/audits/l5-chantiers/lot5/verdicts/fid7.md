# Fidélité des dix écrans — lot 5, relecteur neuf (commit 2e119acc5d, 26/12/2026)

Méthode : capture du produit réel (semis) à la taille de la maquette, puis « S » = même écran avec les données de la maquette injectées dans mon navigateur seulement (échantillons de contrat du produit, écritures bloquées). Captures dans `fid7/cap/`. Barème : FIDÈLE = ni écart de forme ni clé manquante ; PROCHE = écarts mineurs nommés ; ÉLOIGNÉ = structure différente ; ABSENT.
Genre de chaque point : [code] = se ferme par du code seul ; [décision] ; [donnée].

**Bilan : 3 FIDÈLE, 7 PROCHE, 0 ÉLOIGNÉ, 0 ABSENT.** Le plus loin est le Planning.

## 1. Aujourd'hui — FIDÈLE
Preuves : simC-Aujourdhui (S), Aujourdhui-reel. Cartes, tailles, boutons, ordre : superposables.
Reste de mots, non bloquant : pied « Rien d'autre ne demande votre attention. » absent [code] ; « (attente de livraison) » absent de la ligne sans nouvelle [code] ; le conflit d'équipe a sa ligne au lieu d'être fondu dans celle du Riad Fassi [décision] ; « pas encore payées » pour « facturées » (carte À encaisser, exemptée).
Réel : la liste défile (« 27 lignes plus bas ») : volume du semis.

## 2. Chantiers — PROCHE (un point)
Preuves : sim-Chantiers (S), Chantiers-reel.
- La demande du terrain manque sur la carte : « Matériel complet » là où la maquette dit « Crochets 3 demandés » ; l'écran Matériel dit pourtant « Demande » pour le même chantier. `carte_chantier.py` ne lit aucune demande [code].
- « à commander » en gras noir au lieu de gris [code].

## 3. Matériel — PROCHE (un point de forme)
Preuves : simC-Materiel (S) superposable avec cinq jours ; Materiel-reel.
- Avec SIX jours dans le bandeau (cas réel), les pastilles se resserrent : « Sam 26 » sans point, « !manque » collé, bandeau 12 px plus haut [code].
- Mots : « jours d'intervention » pour « jours de pose » ; « 3 crochets de toit, demande du chantier » pour « 3 crochets demandés par l'équipe ce matin » (qui et quand perdus) [code] ; ligne ajoutée « Dossier réseau (loi 82-21)… » qui agrandit la rangée [décision] ; « Préparer la commande (2 articles) » quand le troisième attend une décision [décision].

## 4. Planning — PROCHE (le plus loin)
Preuves : sim2-Planning et simC-Planning (S), Planning-reel-21/28. Même ossature : grille, conflit, À placer, Charge, légende.
- Panneau de conflit : raison générique « libre ce jour-là, parmi les moins chargés » au lieu de « après la pluie, et le matériel sera arrivé » ; « Le client sera prévenu. » n'existe nulle part dans le code [code pour la raison ; décision pour la promesse au client].
- Carte « Proposé ici » : pas de flèche, « Raccordement du mar. 29 aussi / 2 manquent » au lieu de « Pose jeudi · électricité vendredi / Sec à Fès, matériel arrivé » [code].
- Pas de triangle devant « En retard de 2 jours » ; « Pose · jours 3 à 4 sur 4 » au lieu de « Reprise » [code].
- Réception : « Omar Chraibi / Rabat · Réception » au lieu de « Réception Villa Chraibi / Rabat » [code].
- « Prête : matériel et acompte en règle » pour « matériel complet, acompte reçu » [code] ; « électricité » rendue par « Pose » ou « Raccordement » [code].
- Ajouts : calendrier sur chaque carte, « Retirer » sur les absences, « Valider », « Autres vues », « Conflit » en légende, « * météo de la ville », mode d'emploi en deux lignes [décision : les garder, ou les ranger].
- [donnée] « Prévision pas encore disponible » dans le semis : aucune prévision sur l'instrument.

## 5. Fiche — PROCHE
Preuves : sim2-Fiche et simC-Fiche (S), Fiche-reel-69/73.
- Avec le texte de la maquette (« Tout est prêt de notre côté… du 16. » sur deux lignes), le bandeau passe de 188 à 197 px, tout descend de 9 px et le bas de la carte du client sort de l'écran à 1440 x 900 [code].
- État en haut : « Pose mer. 23 déc., client à confirmer » (deux lignes en réel) au lieu de « À l'heure » pour la même situation [décision].
- Fil : « par Salma » pour « vendu par Salma » ; en réel, « Le chantier passe de « Matériel commandé » à « Planifié » » là où la maquette écrit « Pose planifiée : mercredi 23… » (que ce soit le semis ou le code n'est pas tranché) [code].

## 6. Réception — PROCHE
Preuves : simC-Reception et simC-Reception-horsligne (S, tactile), Reception-reel. « Tout est enregistré sur la tablette » et « 1 à envoyer » : vus, conformes.
- Heures absentes : « 6 constats sur 6 » sans « fini à 11:52 » ; « 6,2 kW relevés · Il produit » sans « à 11:40 » ; « Photo ajoutée le 26 déc. » sans « à 11:50 » [code ; donnée si l'heure du relevé n'est pas gardée].
- « Panneaux bien fixés / Structure contrôlée » pour « Panneaux fixés et alignés / 14 sur 14, regardés avec le client » [code]. « 0,8 Ω · Conforme » au lieu de « valeur notée sur le procès-verbal » : plus précis, à garder [décision].
- Deuxième ligne des constats noire et grasse au lieu de grise [code]. « En cours · 1 ouverte » pour « 1 notée » [code].
- Sous chaque document, « cochée le 26/12/2026 par Reda », coupée par « … » sur les deux garanties fabricant [code].
- Liens ajoutés : « Voir les essais », « Générer le pack de remise », « Voir le procès-verbal » [décision].
- [donnée] Garanties panneaux et onduleur « à renseigner » tant que la fiche produit est vide ; au semis, aucun essai saisi, donc bloc de vérification vide.

## 7. Ma journée — PROCHE
Preuves : sim-TelJournee, sim9-Journee-horsligne (S), TelJournee-reel. Même ossature ; « 3 à envoyer » s'affiche hors ligne.
- Grande carte 184 px au lieu de 212 : blocs décalés de 8 à 42 px (le retour à la ligne des noms, lui, est exempté) [code].
- Repère « Suivi actif » ajouté ; hors ligne, « données de 09:30 » prend la place de la date [décision].

## 8. Sur le toit — FIDÈLE
Preuves : sim-TelIntervention, sim-TelIntervention-horsligne (S), TelIntervention-reel. Même ossature.
Reste de mots : « EPI portés et 2 autres » pour « Harnais, ligne de vie, balisage » ; « appareils » pour « panneaux » [code] ; hors ligne, un message couvre un moment les étapes 4 et 5 [code].

## 9. Fin de journée — FIDÈLE
Preuves : sim-TelFin, sim9-Fin-horsligne (S), TelFin-reel.
Reste de mots : « 3 envois partiront » pour « 3 photos partiront » ; « 148 séries relevées sur 216 » pour « 148 sur 216 posés, séries relevées » [code].

## 10. Page du client — PROCHE
Preuves : sim-PageClient-390 et -360 (S), PageClient-69/73/74 réels.
- Bouton « Confirmer la pose du 30 déc. » sur deux lignes au lieu de « Confirmer cette date » [code].
- Ligne « Garanties et notices : remises le jour de la réception » absente ; rien à sa place tant que les durées ne sont pas saisies [décision pour « notices », code pour la ligne].
- « Matériel reçu le … » pour « Matériel commandé · reçu le … » [code].
- À 360 px, la barre du bas couvre la ligne « Reçu » jusqu'au défilement [code].
- [donnée] « Bonjour » sans nom sur 73 et 74, conseiller vide.

## Écarts décidés, non comptés
« Noter l'appel », « à régler », « À encaisser », lundi-samedi, noms entiers, montants réservés au bureau, pas de « Dicter », « Devis accepté ». Aussi déjà écrits au registre : « Nouveau chantier » (D-CHL5-12), « Nous vous écrivons à chaque étape » (D-CHL5-24), pas de ligne « Notice » à la Réception (D-CHL5-45).

## Écarts dus au serveur, non comptés
Montant de l'acompte (page client) ; heure de retour (Fin de journée) ; puissance de l'onduleur vide (Fiche) ; commerce et industrie confondus (Chantiers).

## À vérifier (non vu à l'écran)
- Repère « à envoyer » sur la vignette même d'une photo prise hors ligne (Sur le toit).
- Proposition du Planning sur plusieurs jours et matériel arrivé : prévu par le code, pas vu avec un vrai conflit.
- « M. Bennani » avec civilité, « vendu par » : lus dans le code, pas vus.
- Le téléphone du client affiché sur la carte de la Fiche (vu en S, pas en réel).

## Incidents de ma part
1. Ma première série (rev_responsable, 05:04-05:07) est partie dans `fin3/fid6/cap/` et y a ÉCRASÉ 55 fichiers de mêmes noms du relecteur précédent (liste : `fid7/ecrases-fid6.txt`). Pas de copie des originaux ; rien supprimé ; chemin corrigé, captures recopiées dans `fid7/cap`.
2. Ouvrir « Ma journée » en rev_technicien a fait écrire au produit un point GPS (`positions-techniciens/ping/`, 201, intervention 4). Toutes les séries S bloquent les écritures.
