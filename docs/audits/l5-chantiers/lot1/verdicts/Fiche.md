ecran: Fiche
maquette: docs/audits/l5-chantiers/maquettes/Fiche.dc.html
taille: 1440 x 900
profil: directeur, puis commercial, puis technicien
sha: b168d8f032 (integ-l5ch)
verdict: PROCHE

Instrument : vite :5231, réponses SIMULÉES depuis les contrats (contract_samples) — AUCUN vrai serveur dans cette session.
Captures : scratchpad/rev5231/out/Fiche-*.png (relecteur) + preuve/ de l'outil. Mesures : out/Fiche.json, out/Fiche2.json.

## Écarts
| n° | où | maquette dit | réel montre | cause | grav. |
|---|---|---|---|---|---|
| 1 | fil, bas | fil complet jusqu'à « Devis signé : chantier créé tout seul » | 6 entrées puis « +7 plus anciennes » : un <p> non cliquable (cursor auto) ; clic = 0 effet (17 li avant/après). L'utilisateur ne peut pas lire les entrées anciennes | FORME (+DONNÉE : le contrat a lu le « +7 » photos comme « +7 entrées ») | S2 |
| 2 | sous la fiche (dialog, y=900, h1593) | la fiche s'arrête ; « Tout le détail » est une puce | l'ancien formulaire détail est collé sous la fiche : champs 40 px, « Voir le client » 32 px, lettre-avatar 9 px, 2e bouton doré « Mettre à jour » + rouge « Annuler le chantier » | FORME | S3 |
| 3 | même dialog | une seule prochaine action | haut : « Poser le 23 déc. » ; « Tout le détail » : « Prochaine action : Démarrer le chantier » — deux réponses à la même question | FORME/DONNÉE | S3 |
| 4 | rail gauche, commercial et technicien | rail Aujourd'hui / Chantiers (actif) / Planning / Matériel / Parc posé / Plus | Aujourd'hui / Planning / Plus seulement : aucun repère « vous êtes dans Chantiers » alors qu'on est sur une fiche | FORME (droits) | S3 |
| 5 | panneau sombre | « Confirmer la pose avec M. Bennani » + ligne détail + « Envoyer le rappel par WhatsApp » | « Poser le 23 déc. », sans ligne détail, bouton « Ouvrir le planning » — alors que le fil dit « lu, pas encore de réponse » | DÉCISION (confirmation client) | S3 |
| 6 | Prêt à poser | 4 sur 5, dont « Le client a confirmé — en attente » | 4 sur 4, point client absent | DÉCISION | S3 |
| 7 | entrée « Visite technique faite : 9 photos » | 2 vignettes + « +7 » | aucune vignette | DONNÉE (contrat sans photos) | S3 |
| 8 | champ note | « Écrire une note, ou glisser une photo ou un document ici » | « Écrire une note… » : l'invitation à déposer photo/document a disparu | FORME | S4 |
| 9 | L'argent | « à facturer » lien bleu | <strong> noir, non cliquable | FORME | S4 |
| 10 | lignes du fil | 64 px | 70 px | FORME | S4 |

## Mesures DOM (portée : le dialog, éléments au premier plan)
- Cibles < 44 px : puces du fil 34 px (= maquette), « Noter » 34 px ; dans « Tout le détail » : champs/boutons 40 px, « Voir le client » 32 px, case 18x18.
- Plus petit texte : 12 px dans la fiche ; 9 px (lettre « C ») dans « Tout le détail ».
- Boutons dorés : 1 dans la première vue (« Ouvrir le planning ») ; 2 dans le dialog défilé pour le directeur (+ « Mettre à jour »).
- Clés brutes : aucune. Identifiant de connexion : aucun dans la fiche (le menu du shell est masqué par le dialog).
- Débordement horizontal document : 0.
- Commercial : Vendu / Encaissé / Reste, ligne coût absente (carte 168 px contre 213) — conforme.
- Technicien : aucun montant, DH, prix, marge (carte L'argent absente, « Acompte reçu » sans valeur, client = Itinéraire seul) — conforme ; 403 attendus sur la route argent.

## Gestes (directeur)
1. Ouvrir /chantiers?id=101 : fiche plein écran, 0 erreur console.
2. Puce « Matériel 14 / 14 » : ouvre « Tout le détail » onglet Matériel & BC, qui dit « Aucune ligne de matériel » (route servie vide par l'outil → à vérifier sur vrai serveur).
3. Action principale « Ouvrir le planning » : /planification, semaine du 21 déc. — OK. « Ce que voit le client » : aperçu lecture seule, sans prix — OK (1er essai raté = mon clic, rejoué OK).

## À vérifier (pas vu sur vrai serveur)
- « Noter » : POST /noter/ envoyé, champ vidé, aucune entrée nouvelle ni confirmation visible (réponse simulée).

## Ce qui empêcherait FIDÈLE
Le fil tronqué sans moyen de lire la suite (1), l'ancien détail collé sous la fiche avec sa propre « prochaine action » et un 2e bouton doré (2-3),
et le rail amputé pour commercial/technicien (4). Les écarts 5-6 sont des DÉCISIONS en attente, pas des fautes de forme.
