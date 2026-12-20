ecran: Fiche (+ FicheMinimale)
maquette: docs/audits/l5-chantiers/maquettes/Fiche.dc.html
taille: 1440 x 900
profil: directeur, commercial, technicien
sha: 6161091d8d (integ-l5ch)
verdict: PROCHE

Instrument : vite :5271, réponses SIMULÉES (contract_samples), AUCUN vrai serveur. Relecteur neuf T2.
Captures/mesures : scratchpad/t2-5271/ (Fiche-*, FicheMinimale-*, j-*, k-*, m-*.png + .json, maq.json).

## Contre-vérification des écarts FORME du T1
| T1 | écart | T2 |
|---|---|---|
| 1 | fil tronqué « +7 plus anciennes » non cliquable | ok : « Voir les 7 entrées plus anciennes » 44 px, cliquable, charge la page 2 (l'instrument n'en sert qu'une ; le reste est à vérifier) |
| 2 | ancien formulaire collé sous la fiche, 2e doré + rouge | partiel : replié par défaut (« Tout le détail »), mesures OK une fois ouvert ; mais toujours l'ancien style (onglets lavande Aperçu/Jalons & gates/…/Contrats) et un pied collant « Annuler le chantier » rouge + « Mettre à jour » DORÉ (2e doré de la fiche) |
| 3 | deux « prochaine action » | ok : une seule |
| 4 | rail amputé commercial/technicien | ok : Chantiers actif (aria-current) pour les 3 profils ; Matériel absent hors directeur = droits |
| 8 | placeholder sans « ou glisser une photo… » | non-fait : « Écrire une note… » |
| 9 | « à facturer » pas un lien bleu | non-fait : noir gras (maquette : lien rgb(31,79,216)) |
| 10 | lignes du fil 70 px vs 64 | régression : 86 px ; 6 entrées + 1 coupée au lieu de 7 entières |

## Nouveaux écarts
| n° | où | maquette dit | réel montre | cause | grav. |
|---|---|---|---|---|---|
| N1 | puces Matériel 14/14, Photos 9, Documents 5, Plan de pose | ouvrent la partie demandée | ouvrent le détail mais le dialog ne défile que de 60 px : les onglets sont à y=900, hors écran ; seule la barre « Tout le détail » apparaît en bas, le contenu demandé reste invisible (j-Fiche-directeur-03-*.png) | FORME | S2 |
| N2 | puce « Plan de pose » | le plan | ouvre l'onglet Aperçu | FORME | S3 |
| N3 | carte client | adresse puis boutons serrés (~10 px) | vide blanc avant « Itinéraire » seul en bas : technicien 285 px, commercial ~100, directeur 58 (FicheMinimale 260/76/31) | FORME | S3 |
| N4 | FicheMinimale, bandeau | « Planifié · pose le mercredi 23 décembre » | « Planifié étape 3 sur 7 » sans date, alors que le panneau dit « Poser le 23 déc. » | FORME | S4 |
| N5 | Matériel & BC (détail) | 14 lignes | « Aucune ligne de matériel… (créé sans devis ?) » alors que la puce dit 14/14 et le fil cite DEV-202611-0148 ; route servie vide : à vérifier sur vrai serveur | DONNÉE | à vérifier |
| N6 | Prêt à poser « 4 sur 4 », panneau « Poser le 23 déc. » | « Le client a confirmé » | absent (déjà T1 n°5/6) | DÉCISION | S3 |
| N7 | vignettes photo | 4 vignettes | absentes | DONNÉE | S4 |

## Mesures DOM (dialog, 3 profils)
Cibles < 44 px : 0 (fiche ; le détail ouvert aussi). Texte < 12 px : 0 (min 12). Doré : 1 visible (« Ouvrir le planning ») ; « Mettre à jour » doré dans le détail déplié. Clé brute : 0. Identifiant de connexion : 0. Débordement horizontal : 0. Erreurs console : 0 (technicien : 403 /argent/ attendus). Technicien : aucun DH/MAD/prix/marge/montant, carte L'argent absente ; commercial : L'argent sans coût.
FicheMinimale (sans en-tête serveur) : propre, aucune clé brute ni « undefined », bandeau « CHT-202612-0101 », frise sans dates avec « Vous êtes ici ».

## 3 gestes (directeur)
1. Ouvrir /chantiers?id=101 : fiche en dialog, 0 erreur ; « < » revient à /chantiers, Échap ferme.
2. Filtrer/lire : « Voir les 7 entrées plus anciennes » ajoute « Devis signé : chantier créé tout seul » ; puces → N1.
3. Action principale : « Ouvrir le planning » → /planification. Noter : POST /noter/ puis relecture du fil, champ vidé, aucune entrée ni toast visible (simulation : à vérifier). Appeler tel:, WhatsApp wa.me, Itinéraire Google Maps : OK.

## Ce qui empêcherait FIDÈLE
Les puces qui n'amènent pas au contenu (N1) et le détail ancien style avec un 2e doré (T1-2). Lignes du fil à 86 px (T1-10), carte client étirée (N3).
« à facturer » en lien, placeholder complet ; le « client a confirmé » est une décision produit (N6).
