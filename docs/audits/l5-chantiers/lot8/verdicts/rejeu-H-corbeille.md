# Relecteur H — D-CHL5-101 (photo d'intervention et mémo vocal à la corbeille)

Point 1 : PASS. Point 2 : PASS. Aucun FAIL. Pile locale 5261/8051, semis sur `eea6e72835`, 28/12/2026.
Chantier Usine Atlas Plast (CHT-202612-0006) ; intervention 4 = en cours (« Sur site »), 3 = terminée. Écran sauf « (API) ».

## Point 1 — photo
| Compte | Endroit | Geste | Attendu | Lu mot pour mot | Verdict |
|---|---|---|---|---|---|
| rev_responsable | iv 4, Photos | survol, clic corbeille | « corbeille », pas « définitivement » | bouton « Mettre la photo à la corbeille » ; « Mettre cette photo à la corbeille ? … Elle part à la corbeille : elle peut être restaurée pendant 30 jours. L'historique garde la trace. » ; « Garder » / « Mettre à la corbeille » ; « Photo mise à la corbeille. » | PASS |
| idem | galerie iv 4, fiche › Photos, PDF | relire | absente partout | absente de la galerie ; fiche 9 → 8 photos ; PDF 2 → 1 vignette ; fichier direct (API) 404 « Photo introuvable. » | PASS |
| idem | iv 4 › Détail › Historique | relire | journal | « Photo mise à la corbeille — Structure de fixation posée — par Responsable » ; photo sans créneau : « Photo mise à la corbeille — par Responsable » | PASS |
| idem | fil du chantier | relire | ligne avec nom | « Photo retirée du chantier : ZH-photo-un.jpg » | PASS |
| idem | Paramètres › Corbeille (menu) | ouvrir | entrée + chantier | « Photo de chantier ¦ ZH-photo-un.jpg · CHT-202612-0006 ¦ Responsable … Restaurer » | PASS |
| idem | Corbeille | Restaurer (rev_responsable a pu, sans rev_directeur) | revient, s'ouvre, fil | « Élément restauré. » ; galerie, fiche et PDF retrouvés ; image 480×360 ouverte ; « Photo restaurée depuis la corbeille : ZH-photo-un.jpg » | PASS |
| idem | iv 3 terminée | supprimer sans motif | refusé, motif demandé | « Intervention terminée : indiquez le motif de la suppression. » ; « Confirmer la suppression » éteint ; photo toujours là | PASS |
| idem | iv 3 | avec motif | même parcours + motif au journal | « Photo mise à la corbeille — Pose des panneaux — motif : photo floue, essai corbeille — par Responsable » ; absente de la galerie, de la fiche (8 → 7), du PDF ; restaurée, image ouverte | PASS |
| rev_technicien (Hamza Chef) | iv 4 | photo d'autrui | rien de précis | bouton offert (bureau et téléphone) ; (API) 204, donc il PEUT la retirer ; journal « … — par Hamza Chef » | lu |
| idem | iv 3 terminée | photo d'autrui | mêmes règles | même refus « … indiquez le motif de la suppression. » | lu |
| idem | Corbeille | menu puis adresse | — | absente du menu ; « Accès refusé (403) » ; il ne peut donc pas restaurer | lu |

## Point 2 — mémo vocal
| Compte | Endroit | Geste | Attendu | Lu mot pour mot | Verdict |
|---|---|---|---|---|---|
| rev_responsable | iv 4 › Mémos | enregistrer (micro simulé du navigateur), transcrire | mémo gardé | « test corbeille — vis de 8 », 55 470 octets, 3,84 s | PASS |
| idem | iv 4 › Mémos | corbeille, Annuler, corbeille, confirmer | « corbeille » | bouton « Mettre à la corbeille » ; « Mettre ce mémo à la corbeille ? … Il part à la corbeille avec son enregistrement et sa transcription : il peut être restauré pendant 30 jours. L'historique garde la trace. » ; « Mémo mis à la corbeille. » (Annuler le garde) | PASS |
| idem | Mémos, PDF | relire | absent | « Aucun mémo. » ; PDF : aucun mémo — mais il n'en imprimait pas non plus AVANT le retrait | PASS |
| idem | journal iv 4 | relire | ligne | « Mémo vocal mis à la corbeille — par Responsable — texte : « test corbeille — vis de 8 » » ; fil du chantier « Mémo vocal mis à la corbeille : Pose du 28/12/2026 » | PASS |
| idem | Corbeille | ouvrir, Restaurer | entrée, retour intact | « Mémo vocal ¦ Pose du 28/12/2026 · CHT-202612-0006 » ; revenu : même texte, auteur « Responsable », 55 470 octets, le son se joue | PASS |
| rev_technicien | journal iv 4 (écran + API) | mémo « le gardien veut 200 pour ouvrir » retiré | 200 illisible, reste lisible | « … texte : « le gardien veut [montant réservé au bureau] pour ouvrir » » ; aussi dans la ligne de modification | PASS |
| idem | fil, corbeille | relire | aucun montant | fil sans texte du mémo ; corbeille refusée (403, écran et API) | PASS |
| idem | mémo restauré, bureau et téléphone | relire | — | texte masqué ; « Enregistrement réservé au bureau » ; fichier son (API) 403 | PASS |

Fuites : aucun montant ni prix d'achat lu par rev_technicien dans les journaux de l'intervention 4 et du chantier 73. Un nom de fichier « acompte 12 000 DH » y devient « acompte [montant réservé au bureau].jpg ».

## Observations (pas des FAIL)
1. Corbeille : heures en avance d'une heure sur le journal pour le même acte (02:48 contre 01:48), dans mon navigateur réglé sur Casablanca. À vérifier sur un vrai poste : dépend de sa base de fuseaux.
2. Corbeille : le mémo n'est nommé que par l'intervention (« Pose du 28/12/2026 ») ; deux mémos de la même intervention y porteraient le même libellé (déduit, deux entrées non affichées ensemble).
3. Sur une intervention terminée, la question du motif dit encore « suppression » (« Confirmer la suppression ») alors que la photo part à la corbeille.
4. Corbeille lue par rev_responsable : le montant du nom de fichier est masqué pour lui aussi.

## Non vérifié
Intervention VALIDÉE (seule la terminée a été jouée) ; retrait complet par clics par rev_technicien (bouton vu, envoi par API) ; restauration par rev_directeur (inutile ici) ; vrai micro ; purge à 30 jours ; correctif `0e4c5a4964`, postérieur au semis.

## Laissé modifié
iv 4 : photos ZH-photo-un, -deux, -libre ; deux mémos (« le gardien veut 200 pour ouvrir » et un sans transcription). iv 3 : photo ZH-term-3. En corbeille : « acompte 12 000 DH.jpg ». Lignes de journal correspondantes. Le premier mémo portait d'abord « test corbeille — vis de 8 » : mon script a réécrit son texte au lieu de celui du second.
