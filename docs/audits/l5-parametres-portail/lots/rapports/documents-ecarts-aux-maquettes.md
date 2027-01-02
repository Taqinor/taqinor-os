# Documents — écarts aux maquettes

Comparé le 02/01/2027, à 390 points puis à 1440, sur une société d'essai (noms inventés). Maquettes : `Accueil`,
`FichePieces`, `Partage`, `Liens`, `TelChantier`, `TelClient`. La corbeille et la page de signature n'ont pas de
maquette : elles ont été jugées sur les règles communes (un bouton doré, texte lisible, rien ne déborde). Aucun écran
ne déborde en largeur.

## Corrigés

| N° | Écran | Écart | Maintenant |
|---|---|---|---|
| MQ-1 | Accueil | aucun geste doré pour ajouter un fichier tant qu'aucun dossier n'est ouvert | « Ajouter un document », avec le choix du dossier |
| MQ-2 | Accueil | titre et phrase en jargon (« GED ») | « Documents », « Cherchez un fichier par un bout de son nom, ou ouvrez un dossier. » |
| MQ-3 | Accueil | boutons secondaires plus visibles que la recherche | « Nouvelle armoire » et « Actualiser » en icônes |
| MQ-4 | Fiche client | les pièces au bout d'un long défilement | un onglet « Pièces » |
| MQ-5 | Fiche client, téléphone | cinq boutons en pied cachaient la liste et l'envoi en cours | deux boutons en pied, les rares à la suite du contenu |
| MQ-6 | Recherche | pas de « Partager » sur la ligne ; nom du client écrit deux fois | « Partager » pour ceux qui envoient des liens ; le client une seule fois |
| MQ-7 | Liens, pages publiques | « 1 février 2027 » | « 1er février 2027 » |
| DT-49 | Fiche chantier | pas de « 4 pièces sur 6 » | le compte, chaque manque nommé, « Demander » à côté ; rien n'est bloqué |
| SIG-3 | Signature | case d'accord minuscule, document illisible au téléphone | grande case, bouton « Ouvrir le document » |

## Gardés, avec la raison

| N° | Écart | Raison |
|---|---|---|
| G-1 | Pas de colonne « Par client » à l'accueil | la puce « Client » et le nom tapé donnent la même liste ; la maquette la notait « notre choix » |
| G-2 | « Récents » n'apparaît qu'après une première ouverture | vide, il n'aiderait personne |
| G-3 | Dates en 02/01/2027 dans les listes | la forme de tout l'ERP ; la date longue reste sur les pages du client |
| G-4 | « Photo » et « Fichier » en contour, en haut, et non dorés en bas du téléphone | la fiche qui les porte a déjà son bouton doré et sa barre en bas |
| G-5 | Cibles de 44 points au téléphone, la maquette dit 48 | règle de la maison |
| G-6 | « Liens ouverts » n'a pas le bouton « Demander une pièce » | la demande part de la fiche, où la pièce doit arriver |
| G-7 | Pas de carte « Lien ouvert » dans la fiche | « Partager » montre déjà les liens en cours du fichier et permet de les couper |
| G-8 | L'onglet « Pièces » ne porte pas de compte | il faudrait lire toutes les pièces à chaque ouverture de fiche ; le compte est dans l'onglet |
| G-9 | À 1440, la fiche client reste une fenêtre étroite, les noms longs y sont abrégés au milieu | largeur de la fiche, module CRM |
| G-10 | Lien de signature fini, annulé ou déjà servi : ni société ni WhatsApp | un lien mort ne dit rien de son ancien contenu |

## Liste des pièces attendues (DT-49)

Aucune liste n'est fournie : c'est au fondateur de la donner. Elle se saisit dans `/ged/checklist`, onglet
« Exigences », sur l'armoire ou un dossier nommé « Chantiers », pièce « obligatoire ». Tant qu'elle est vide, la
fiche chantier ne dit rien. Une pièce compte si son nom contient les mots du libellé, ou si elle est arrivée par le
lien d'une demande au même libellé. Une armoire « Chantiers » vide passerait première à l'accueil (ordre
alphabétique) : préférer un dossier « Chantiers » dans « Documents clients ».

Captures : `captures-documents-maquettes/pieces-client-et-chantier-390.png`, `chantier-pieces-attendues-1440.png`.

## Tâches décidées : où on en est

Les tâches DT-01 à DT-57 du tri sont faites ; DT-01 et DT-11 étaient à confirmer seulement, leurs tests passent.
Restent DT-34 (photo d'un vrai iPhone), DT-58 et DT-59 (partage depuis un vrai téléphone), DT-60 (décision du
fondateur non prise) et ADOC170 (acceptation unique, menée par le bureau).

## À savoir avant la fusion

La fusion 23ad4f0917 a pris par erreur la branche de notes `l5-pp/notes` ; le commit f576cb227a a retiré ses fichiers.
Ces notes comptent donc comme déjà fusionnées : si `l5-pp/notes` est fusionnée après cette branche, ses anciens
fichiers ne reviendront pas d'eux-mêmes.
