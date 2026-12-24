# Aujourd'hui, lot 3, tour 1

## Verdict : PROCHE

Même structure, même ordre, même hiérarchie que `Main.png`, aux bonnes dimensions (rangée haute 500 / 256 / 256 / 256 × 176, panneaux 500 / 484 / 300 à partir de y = 280). Restent des écarts de couleur, d'interligne et d'en-tête, et plusieurs informations de la maquette que le serveur ne sert pas.

Pile chl5 (eea8a886a9), jeudi 24/12/2026, 10:30, 1440 × 900. Sur le parcours normal du responsable : aucun appel en erreur, aucune erreur de console, aucune écriture.
Captures regardées : `Aujourdhui-reel.png`, `-reel-entier.png`, `-reel-bas.png`, `-directeur*.png`, `-technicien*.png`, `-geste-*.png`, `-SIMULE-*.png`.

**Captures `SIMULE`** : la réponse a été remplacée dans le navigateur. Elles prouvent que l'écran sait dessiner l'état de la maquette, jamais que le serveur le sert.

## Écarts

| n° | type | mesure (réel / maquette) | où |
|---|---|---|---|
| 1 | a | Barres d'étape ternies : Signé et Matériel commandé ≈ rgb(115,121,149) / #7a86c0 ; Planifié ≈ (162,167,192) / #a9b1d6 ; Installé ≈ (154,195,179) / #8fd3b4 ; Réceptionné ≈ (86,155,129) / #3dbe8b ; Clôturé ≈ (77,84,114) / #4a5694. « En cours » conforme | Bloc navy |
| 2 | a | « N en retard » orange ≈ rgb(218,141,109) / rouge #f26b5b. « 0 en retard » est coloré aussi : une alerte sans objet | Bloc navy |
| 3 | a | Interligne 19,5 px / ≈ 17 : lignes « À régler » 91 px / ≈ 83 ; carte d'équipe sur deux lignes 139,5 / ≈ 127 ; jours 38,5 / ≈ 36 | Trois panneaux |
| 4 | a | Point « à surveiller » rgb(226,181,74) / #c99a2b. Point rouge conforme | À régler |
| 5 | a | Recherche 380 × 44 à x = 670 / 380 × 40 à x ≈ 699 ; texte « Chantier, équipe, ville ou référence » / « Client, ville, référence ou numéro de série » ; pastille Ctrl K bordée / sans bord | En-tête |
| 6 | a | « Tout est à jour » finit à x ≈ 1211 : ≈ 213 px vides à droite. Le bouton absent est voulu (n° 16), mais le groupe n'est pas recalé à droite | En-tête |
| 7 | a | Avec 5 cartes la page fait 993 px : panneaux collés au bord bas (0 px / 16), et sous 900 px le fond passe du crème à un bleuté rgb(246,248,252), coupure nette visible en défilant (`-reel-bas.png`) | Bas de page |
| 8 | c | `arrivee_prevue` toujours vide : « En route » sans « arrivée vers 11:20 », alors que l'intervention d'Agdal a un créneau 09:00-10:00 | Sur le terrain |
| 9 | c | `client_prevenu_a` toujours vide : pas de « Client prévenu à » | Sur le terrain |
| 10 | c | `a_faire` toujours vide : pas de « Essai de débit à faire » | Sur le terrain |
| 11 | c | Rang du jour non servi : « Usine Atlas Plast, Pose » / « jour N ». Le Planning, lui, reçoit ce rang | 7 prochains jours |
| 12 | c | `meteo_a_risque` vide : aucun bandeau météo. Un seul chantier semé porte une position GPS et la prévision n'est lue que dans le cache | 7 prochains jours |
| 13 | c | « 2 équipes sur 5 » / « sur 3 » : le total compte Hamza Chef et Solo Poseur, techniciens seuls, comme des équipes ; il y en a 3 | Équipes sorties |
| 14 | b | « 0 en retard » : Hôtel Al Kasbah a des jours de pose prévus les 27 et 28, il n'est donc pas en retard selon la règle servie. DONNEES.md en annonce encore 1 | Bloc navy |
| 15 | b | Aucune équipe absente ni client sans nouvelle dans le semis : pas de motif pour Karim, pas de pied « en congé », pas de ligne « Donner des nouvelles » | Trois blocs |
| 16 | d | « Nouveau chantier » absent | En-tête |

**Écritures qui mèneraient à l'état de la maquette (non faites)** : saisir une indisponibilité pour l'équipe Karim jusqu'au lundi 28 (n° 15). « Client sans nouvelle » n'est pas atteignable : les chantiers semés sont créés le 24/12, et les 7 jours partent de cette date.

En simulé, les blocs retard, motif d'absence, bandeau météo, client sans nouvelle et heure d'arrivée se placent presque exactement comme la maquette, en 900 px de haut.

## Sort des écarts du lot 2

| écart du lot 2 | sort |
|---|---|
| Hauteur des panneaux | réglé : y 280 à 884 quand le contenu tient (vu en technicien) ; voir n° 7 quand il déborde |
| Couleur du lien « Voir le planning » | réglé : rgb(31,79,216) |
| « Nouveau chantier » | gardé par Reda (d) |
| « 0 équipe sortie » | réglé : 2 équipes sorties |
| Météo | non fait à l'écran : toujours vide (n° 12) |

## Défauts de geste

| id | gravité | constat |
|---|---|---|
| AUJ-1 | haute | Recherche, en responsable : elle promet « Chantier, équipe, ville ou référence » ; « CHT-202612-0003 », « Équipe Hamza » et « Mohammedia » (2 chantiers) rendent « Aucun résultat ». « Fassi » rend client et devis, aucun chantier. `-geste-recherche*.png` |
| AUJ-2 | haute | « Donner des nouvelles », en responsable : le serveur RÉEL refuse, `GET chantiers/80/lien-whatsapp/` → 403 (aussi 72 et 74), alors qu'il a `installation_gerer`. 200 en directeur. L'écran lui montre pourtant le bouton, et rien ne s'ouvre. La ligne était simulée, le refus est réel |
| AUJ-3 | moyenne | « Fixer la réception » (le bouton doré du responsable) ouvre seulement la fiche, qui redemande « Fixer la réception avec le client » avec un bouton « Ouvrir les jalons ». `-geste-fixer-reception.png` |
| AUJ-4 | moyenne | La ligne la plus urgente (Riad Fassi, point rouge) n'a aucun bouton pour le responsable ; le doré passe à la deuxième ligne. En directeur : « Commander les manques » |
| AUJ-5 | basse | Fenêtre « Préparer la commande » : titre collé au bord haut (1 px), bouton principal pâle rgb(238,242,251) alors que les autres fenêtres ont un bouton navy. `-geste-commander-manques.png` |

Gestes bons, sans erreur : lien de ligne et carte d'équipe vers la fiche, « Voir le planning » et « Ouvrir le planning » vers le planning, « Commander les manques » (directeur, non validé), fenêtre « Replanifier la pose » (ligne simulée, non validée).

## Technicien

Aucun montant : pas de carte « À encaisser », pas de clé `a_encaisser`, tous les `a_encaisser_ttc` vides. Pas de bandeau météo, `meteo_a_risque` vide. Limite : la météo est vide pour le bureau aussi, donc rien ne prouve qu'elle lui serait retirée si elle existait.

## À vérifier

- « Replanifier et prévenir » et « Fixer la date » seraient sans doute refusés au responsable : une simple lecture de `planifier-pose/` rend 403 pour lui, 405 pour le directeur. L'envoi réel n'a pas été joué. Cause du refus non établie.
- L'écran est parfois retombé sur « Chargement de la journée… » 2 à 2,5 s, puis revenu. Vu seulement juste après une capture pleine page, jamais en 2 × 70 s d'observation sans capture : peut-être un effet de la capture.
- Hors écran, fiche Coopérative Agdal : l'en-tête dit « Équipe Youssef », le bloc date dit « équipe à choisir ».
