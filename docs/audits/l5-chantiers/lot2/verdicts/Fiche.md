# Fiche — fiche d'un chantier en dialogue plein cadre (`/chantiers?id=69`, 1440×900), relecteur neuf du lot 2

Pile `chl5` (assemblage 4380e184c), compte `rev_directeur`, Chromium 1440×900, horloge figée au 21/12/2026 10:30.
Chantier 69 CHT-202612-0002 (Villa Bennani de la maquette, client Youssef Bennani). Maquette `maquettes/Fiche.dc.html`.
Preuves : `lot2/preuve/Fiche-reel.png`, `Fiche-reel-entier.png`. Gestes : F-note, F-client, F-client-echap, F-puce-* (scratchpad).

## Verdict : PROCHE

Même squelette que la maquette : bandeau (retour, titre, « À l'heure », « Ce que voit le client », « … »), frise de
7 étapes avec « Vous êtes ici », panneau « Prochaine action » navy + doré, fil avec 5 puces et zone de note, colonne
droite Prêt à poser / L'argent / client. Les lignes du fil sont à 64 px (7 entières, comme la maquette). Les écarts
visibles sont des contenus : le fil rempli de lignes techniques, l'équipe affichée par un identifiant de connexion, des
montants et dates « à renseigner ».

## Écarts

| n° | type | mesure | où |
|---|---|---|---|
| 1 | a | Le fil montre 3 lignes de stock en jargon : « Réservation INST-STD soldée par DEV-L5-01 (1 déjà sorti(s) par la vente). » (idem TAB-ACDC, STR-AC 12), et « Date de pose prévue : — → 2026-12-21 » en date ISO brute. La maquette n'a que des événements lisibles (« Pose planifiée : mercredi 23 et jeudi 24 décembre »). | fil, y 504-860 |
| 2 | a/b | Auteur des entrées : « par demo_admin@taqinor.local » (adresse de connexion) ; ma note : « par Directeur ». | fil |
| 3 | a/b | « Date et équipe : 25 déc. · demo_admin » (identifiant de connexion) alors que le bandeau dit « Équipe Hamza » ; le détail « Technicien : demo_admin ». | Prêt à poser |
| 4 | c | « dépensé à ce jour à renseigner » ; « Prochaine échéance : Livraison du matériel, à facturer » sans pourcentage ni montant (maquette « 40 % … »). | L'argent |
| 5 | a | Puce « Matériel » sans compteur (maquette « Matériel 14 / 14 » ; le panneau dit pourtant « 6 / 6 »). | puces du fil |
| 6 | d | « Prochaine action : Poser le 25 déc. / Ouvrir le planning » au lieu de « Confirmer la pose… / Envoyer le rappel par WhatsApp » ; « Le client a confirmé » absent, « 4 sur 4 » (D-CHL5-3 / ACHT1902). | panneau navy, Prêt à poser |
| 7 | c | Frise : « Signé » sans date (maquette « 1er déc. ») ; Réceptionné / Clôturé sans « avec le client » / « tout est payé ». | frise |
| 8 | a | Carte client : ni « suivi par … », ni consigne d'accès (« Sonner au portail… ») alors que le fil porte « Portail : sonner deux fois, chien dans la cour. » ; bandeau « 1 onduleur » sans puissance. | carte client, bandeau |
| 9 | b | Pose 25 déc. (maquette 23), Photos 0, Documents 0, pas de vignettes ; « Dossier réseau : Non concerné. » | divers |

## Gestes (rev_directeur)

- Ouvrir depuis la liste : clic sur la carte Bennani → `/chantiers?id=69`. 0 erreur console, 0 réponse 4xx/5xx sur tout le parcours.
- **Noter** : placeholder « Écrire une note, ou glisser une photo ou un document ici » ; « Noter » → `201 POST /installations/chantiers/69/noter/`, l'entrée apparaît en tête du fil, champ vidé (F-note.png). Bien.
- **Ce que voit le client** : aperçu « Lecture seule… Aucun prix n'y figure » ; Échap ferme l'aperçu seul, la fiche reste ouverte (1 dialogue, URL inchangée) (F-client-echap). Bien.
- **Défaut G1 (vu par le client)** : le pied de l'aperçu dit « Responsable, / suit votre dossier » : nom vide, virgule pendante ; « Bonjour » sans nom (F-client.png).
- Puces Matériel / Photos / Documents / Plan de pose / Tout le détail : ouvrent « Tout le détail » DÉFILÉ jusqu'à la partie (Matériel & BC en haut, F-puce-Mat_riel.png ; « Plan de pose : aucun pour ce chantier… » F-puce-Plan_de_pose.png). Réglé par rapport au lot 1.
- **Défaut G2** : le pied collant du détail montre « Supprimer le chantier » en ROUGE PLEIN (bouton le plus fort de l'écran) à côté d'« Annuler le chantier », sur toute puce ouverte (F-puce-*.png). Le doré « Mettre à jour » du lot 1 est devenu neutre.

## Sort des écarts du lot 1 (Fiche-T2)

| lot 1 | sort |
|---|---|
| T1-2 ancien formulaire, 2e doré | partiel : plus de doré, mais toujours l'ancien style (onglets Aperçu / Jalons & gates / …) et « Supprimer » rouge plein (G2) |
| T1-8 placeholder | réglé |
| T1-9 « à facturer » en lien bleu | réglé (lien bleu) |
| T1-10 lignes du fil 86 px | réglé : 64 px |
| N1 puces qui n'amènent pas au contenu | réglé |
| N3 carte client étirée | réglé (adresse puis boutons) |
| N6 « Le client a confirmé » | gated (d) |
| N7 vignettes | non jugeable (0 photo semée) |

## Annonces de la lane (`fid/bureau-b-lane.md`), vérifiées à l'écran
- « à facturer » en lien bleu : vrai.
- Zone de note qui accepte le dépôt : placeholder vrai ; dépôt de fichier non joué.
- « N1, T1-2, N3, hauteur du fil : rien, repris par ACHT1207 » : à l'écran N1, N3 et la hauteur sont réglés.

## À vérifier
- Le dépôt d'une photo ou d'un document dans la zone de note (non joué).
- Le profil sans droit sur l'argent (technicien) sur cette fiche : non rejoué à ce tour.
