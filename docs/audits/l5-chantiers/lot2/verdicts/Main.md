# Main — « Aujourd'hui » (1440×900), relecteur neuf du lot 2

Pile `chl5` (assemblage 4380e184c), compte `rev_responsable`, Chromium 1440×900, fr-FR, Africa/Casablanca, horloge figée
au lundi 21/12/2026 10:30. Maquette : `maquettes/captures/Main.png`.
Preuves : `lot2/preuve/Main-reel.png`, `Main-reel-entier.png` (page 1440×900 : aucun défilement, aucun débord).
Scripts j3.js, j7.js et mesures j3.json, j7.json, api-j4.json dans le scratchpad du relecteur.

## Verdict : PROCHE

La structure est celle de la maquette : carte noire « Chantiers en cours » (13, frise de 7 étapes sur une ligne),
« Équipes sorties », « Prêts à poser », « À encaisser », puis trois colonnes « À régler maintenant », « Sur le terrain
aujourd'hui » et « Les 7 prochains jours ». Le tout tient en 900 px. On remarque surtout trois écarts : le conflit
Riad Fassi (matériel manquant et équipe prise) n'apparaît pas dans « À régler maintenant » ; la carte d'équipe sur site
n'a ni barre d'avancement ni « Check-list / Photos / Numéros de série » ; « Nouveau chantier » est absent (gated).

## Écarts

| n° | type | mesure | où |
|---|---|---|---|
| 1 | d | « Nouveau chantier » absent (GATED ACHT1905). Le champ de recherche porte « Ctrl K », et « Tout est à jour · 10:30 » est présent. | en-tête |
| 2 | a | « À régler maintenant » montre 3 lignes : Al Kasbah, Agdal, Chraibi. Riad Fassi n'y est pas. Pourtant le même écran dit « Mer. 23 … Riad Fassi, Pose (à déplacer) ». Matériel le montre « À commander », 4 / 6, 2 articles manquants. Le Planning affiche « Un conflit mercredi 23 ». La maquette met justement cette ligne en 2e position, avec « Commander les manques ». | colonne gauche |
| 3 | c | La carte « Équipe Hamza · 3 poseurs » (sur site depuis 08:12) n'a pas de barre d'avancement ni de ligne « Check-list 6 / 11 · Photos 14 · Numéros de série 96 / 216 ». `aujourdhui/.sur_le_terrain[]` sert `checklist`, `photos` et `series` à null. | Sur le terrain |
| 4 | a | Le lien « Voir le planning » (Équipe Karim) est en noir, alors qu'il est bleu dans la maquette. | Sur le terrain |
| 5 | b | Il y a 5 équipes, dont « Hamza Chef » et « Solo Poseur » (comptes), et non 3. Aucune ligne météo (`meteo_a_risque`, gated ACHT1901). « Prêts à poser 4 » affiche le texte de Youssef Bennani. | partout |

## Gestes (rev_responsable)
- « Replanifier et prévenir » (Al Kasbah) ouvre le dialogue « Planifier la pose · Hôtel Al Kasbah ». Il dit « l'acompte encaissé est exigé » pour un chantier EN COURS en retard (N5 du lot 1, toujours là). Le titre n'est plus collé au bord : boîte à y=256, titre à y=277, donc N2 est réglé. La liste « Technicien » propose « Youssef » deux fois de suite, puis « Directeur » et « Responsable » (j7.json). Fermé par Échap, rien n'a été validé.
- « Fixer la réception » est un lien `<a href="/chantiers?id=74">`, avec la même cible que le nom (N3 du lot 1, non touché, comme la lane le dit).
- 0 erreur console, 0 réponse 4xx/5xx. « 40 000 DH » est visible pour le responsable, comme dans la maquette. En technicien (390×844), la page n'affiche aucun montant (T-auj.png).

## Défaut G2 (rappel de Chantiers.md)
« Prêts à poser 4 » compte Usine Atlas Plast et Hôtel Al Kasbah, qui sont déjà en cours (`synthese.prets_a_poser`). En
technicien, « Prêts à poser 1 » désigne Usine Atlas Plast, qui est « Sur le toit » (T-auj.png).

## Sort des écarts du lot 1 (Main-T2)
| lot 1 | sort |
|---|---|
| N1 Ctrl K, « Tout est à jour », « Nouveau chantier » | partiel : les deux premiers sont présents, « Nouveau chantier » est gated |
| N2 titre du dialogue collé | réglé (21 px) |
| N3 gestes qui mènent à la fiche | non fait (annoncé par la lane) |
| N4 carte noire de 683 px, frise sur 2 lignes | réglé : la carte fait environ 496 px et la frise tient sur une ligne |
| N5 « Planifier » au lieu de « Replanifier » | non fait |

## Annonces de la lane, vérifiées
- « Lignes plus soulignées » : vrai à l'œil sur Main-reel.png (aucun nom souligné). Le relevé DOM `mainSouligne` = [] ne prouve rien : le sélecteur `main a` n'a rien trouvé.
- « Nouveau chantier gated ACHT1905 » : confirmé (absent).

## À vérifier
- Si une ligne de « À régler maintenant » disparaît bien une fois réglée (non joué : il faudrait signer ou planifier).
