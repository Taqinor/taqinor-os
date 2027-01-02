# Essai 4, part FICHE du lead : PAS PRÊTE

Bloquants (défauts majeurs) :

1. **La fiche ouverte depuis le suivi (`/crm/relances`) est inutilisable à l'ordinateur.** Clic sur une ligne : la fiche s'ouvre dans le panneau de droite et la carte « prochaine action » (500 px) recouvre la carte de l'étape et le fil. À 1440, la carte de l'étape garde 73 px, la colonne « Le fil » 9 px, le champ de note 0 px de large. 69 px à 1366, 184 px à 1920. Captures `s12-fiche`, `s13-1440`, `s13-1920`, `p-s14` ; mesures `s13.json`, `s14.json`.
2. **Lead signé : la carte « Conception » dit « retenue » pour un devis qui n'est pas le devis signé (reste de D1).** En haut 5,72 kWc ; dans « Devis et conception », « Sans batterie retenue, 12,15 kWc, 72 000 MAD », alors que le client a signé 42 500 MAD. 4 leads sur 4. Captures `s9-sgS-conc`, `p-s9`, `p-s9b` ; `s9.json`.

Comptes, parties 1 et 2 (37 points) : **20 TENUE, 8 NON TENUE, 9 PAS JOUÉE**.

Code servi : `2555fddc4` selon le message de lancement. Je ne l'ai pas relu : la commande du brief passe par un autre hôte, que mes règles m'interdisent. Les captures et mesures citées sont dans ce dossier.

## Les deux points signalés par le vérificateur

| Point | Verdict | Constat |
|---|---|---|
| (a) Signé « sans batterie » : puissance affichée | TENUE en haut de fiche | Lead d'essai 2873, signé à 42 500 MAD : « 5,72 kWc », l'option acceptée (l'autre vaut 7,87). Inchangé après un brouillon plus récent de 14,3 kWc. Lead 2874, signé « avec » : 7,87. La carte « Conception » dit autre chose, voir bloquant 2. `s1-sgS-4recharge`, `s1-sgS-7brouillon`, `s1-sgA-7brouillon` |
| (b) « Froid » sur un lead signé | PROPOSÉ, sans effet (mineur) | « Froid… » est dans le menu à l'ordinateur et dans la feuille du téléphone, 2 leads sur 2. Le clic ouvre une fenêtre qui explique que la fiche est signée et n'offre que « Fermer ». L'étape reste « Signé ». `s1-sgS-6menu`, `s1t-sgS-menu`, `s4-froid-1` |

## Partie 1 (8 défauts tenus sur 9 ; tâches : 6 TENUE, 2 NON TENUE, 2 PAS JOUÉE)

| Point | Verdict | Constat et preuve |
|---|---|---|
| D1 | NON TENUE | Pastille, fenêtre « Signé » et chiffres du dossier corrigés, y compris sur les deux leads de l'essai 3 (5,72 et 7,87). Reste la carte « Conception » (bloquant 2). `p-s9b` |
| D2, 224 | TENUE | Lead arabe : heure, dates, montants, téléphone dans le bon sens. `s2-ar` |
| D3, 238 | TENUE | Deux erreurs gardées ensemble, « 2 champs à corriger ». `s2-faux-gps` |
| D4 | TENUE | « Ne plus contacter » demande confirmation et dit les conséquences ; ensuite bandeau, « Rien de prévu », « Annuler ». `s2-case-conf`, `s2-case-apres` |
| D5 | TENUE | GPS vidé : son erreur part aussitôt. |
| D6, 140 | TENUE | Panne provoquée : 5 requêtes en 60 s, texte gardé, reprise en 0,7 s. `s2-panne*` |
| D7 | TENUE | 390, clair et sombre : rien hors du cadre. `s3-orig-telmoyen`, `s3.json` |
| D8 | TENUE | Nom du lead lisible dans la bulle. `s2-toast` |
| D9, 216 | TENUE | « 1 activité ouverte », « échéance 4 janvier 2027 ». `s3-d` |
| 242 | TENUE | 0 cible sous 44 px. `s3.json` |
| 260 | NON TENUE | Même cause que D1 : la carte « Conception » contredit le devis accepté. |
| 285 | TENUE | 9 ouvertures à 390 sur 3 leads : 0 px de saut une fois la fiche visible. `p-s5-tel`, `s5.json` |
| 245 | NON TENUE (mineur) | À 1440, « Le fil » et « Énergie » descendent de 32 à 44 px, 0,4 à 0,6 s après l'affichage, 3 ouvertures sur 3. `p-s5-bur2`, `s5.json` |
| 115 | PAS JOUÉE en entier | Devis à deux options : « 42 500 / 75 500 », « 2 options » dans la liste des devis. La liste et le tableau des leads n'affichent aucun montant de devis : « même total partout » n'a donc pas pu être comparé. |
| 235 | PAS JOUÉE | Aucun modèle de message dans l'ERP d'essai. `s4-mp-moyen` |

D1 à D9 comptent pour 9 points, les tâches pour 10 ; les lignes groupées ci-dessus comptent pour deux.

## Partie 2 (6 TENUE, 5 NON TENUE, 7 PAS JOUÉE)

| Tâche | Verdict | Constat et preuve |
|---|---|---|
| 207, 208, 209, 211, 191 | PAS JOUÉE | Clauses de code (recherche dans le dépôt) : rien à voir à l'écran. |
| 210 | PAS JOUÉE | Ajouter un canal écrirait dans les réglages partagés de l'ERP. Vu seulement : les 8 canaux de la fiche sont ceux des réglages. |
| 218 | TENUE | Saisie enregistrée avant le changement de lead par les flèches, depuis la liste. `s6-fl1`, `s6.json` |
| 228 | TENUE pour ce qui a été vu | Un seul aspect gris, libellés présents. « Non chargé » après un échec : pas joué. |
| 229 | NON TENUE | « Conception » d'un lead signé (bloquant 2). |
| 233 | PAS JOUÉE | La clause porte sur la PR. Vu : « Appeler » ouvre un seul panneau d'appel guidé. `s6-appel`, `s10-tel-appel` |
| 234 | TENUE | Une requête, une entrée par appel noté. Ordinateur 4,8/1,4/1,4 s ; téléphone 1,17/1,13/1,04 s. Fermer n'écrit rien. Comparaison avant/après impossible, aucune mesure « avant ». `s10-tel-journal`, `s10-tel-apres` |
| 243 | NON TENUE (mineur) | Un seul texte hors échelle : « « @ » pour prévenir un collègue », 12,48 px. `s7.json` |
| 244 | NON TENUE (mineur) | Lead professionnel, clair : « Demandez au client quels jours le site est ouvert… » en orange, contraste 3,03:1. Couleurs vives à 2,23 % au plus, sombre sans échec. |
| 246 | NON TENUE (cible 3 s) | Par l'adresse : étape lisible à 5,4/6,7/7,0 s, note utilisable à 5,5/6,8/7,1 s, tunnel compris (sa part n'est pas mesurée). Depuis la liste : 0,4 s. |
| 268 | TENUE pour l'ouverture et le retour | La ligne ouvre le bon lead, fermer revient au suivi ; étape déjà traitée et lead introuvable sont dits. L'affichage, lui, est le bloquant 1. Lead d'une autre société : pas joué. `s12.json`, `s11-e-a` |
| 269 | TENUE | « 3 sur 46 », ordre du suivi, lignes annulées sautées, flèche précédente éteinte au premier. Saisie en cours pendant le changement depuis le suivi, et échec de réponse : pas joués. |
| 284 | NON TENUE | Haut de fiche juste, « Conception » non. Totaux et prévision : non comparés. |
| 287 | TENUE (non reproduit) | Téléphone : 4 chargements sans plantage ; nom, prénom et numéro retrouvent le lead, 3 sur 3. `p-s10l` |

## Partie 3, fidélité à la maquette (mêmes verdicts en clair et en sombre)

| Zone | 1440 | 1366 | 390 |
|---|---|---|---|
| Bandeau | FIDÈLE | PROCHE | PROCHE (ligne « suivie par » en plus) |
| Étape et faits | FIDÈLE | PROCHE (« Devis automatique / Calepinage » passent à la ligne) | FIDÈLE |
| Menu d'étape | FIDÈLE | non comparé à part | PROCHE (était ÉLOIGNÉ à l'essai 3) |
| Prochaine action | PROCHE (phrase ajoutée, carte plus haute) | PROCHE | PROCHE |
| Le fil | FIDÈLE | PROCHE | PROCHE |
| Énergie | PROCHE | PROCHE | PROCHE |
| Le reste, fermé | PROCHE (poussé par la bande « Client lié ») | PROCHE (passe sous le pli) | PROCHE |
| Le reste, ouvert | PROCHE | PROCHE | PROCHE (champs en cases de saisie) |
| Barre du bas | sans objet | sans objet | **ÉLOIGNÉ, régression** |

Ce tableau vaut pour la fiche ouverte depuis la liste ou par son adresse. Depuis le suivi, à l'ordinateur, voir le bloquant 1.

**Régression depuis l'essai 3 (importante, non classée majeure).** La barre du téléphone a un quatrième bouton, « Pièces » ; la maquette et l'essai 3 en ont trois. À 360 px, « Appeler » est coupé (« Appe »), 4 leads sur 4 ; à 390 px, il touche le bord. `b-moyen-360c`, `p-f390`, `s8.json`

Captures : `p-f1440`, `p-f1440b`, `p-f1366`, `p-fs`, `p-menu`, `p-ouv1440`, `p-ouvpro`, `p-f390`, `p-f390s`, `p-o390`, `p-s11t`.

## Autres remarques mineures

- L'adresse du suivi recollée sur `/crm/leads?...&file=suivi` se ferme vers la liste des leads, pas vers le suivi (`s11-e-ferme`).
- Téléphone : la ligne fermée « Le fil » n'a pas de résumé quand il est vide.
- Un lead signé propose encore « Rappeler… ».

## À vérifier

- Téléphone, fiche ouverte depuis le suivi : deux essais, je n'ai pas réussi à l'ouvrir. Au premier, le bouton « Message d'identité » recouvrait le nom ; au second, l'appui est resté sans effet (`p-s14t`). Je ne sais pas si c'est le produit ou mon script.
- Bloquant 1 : je ne sais pas s'il existait avant ce lot, les essais précédents ne l'ont pas joué.
- Mouvement réduit : de courtes transitions de couleur et d'opacité restent mesurées, sans gêne vue.

## Données laissées sur l'ERP d'essai

Leads « Essai4F » 2870 à 2878 et 2885, avec leurs devis, trois signatures (2873, 2874, 2885) et les brouillons de facture d'acompte que ces signatures créent seules. Rien n'a été supprimé ; aucun message envoyé.
