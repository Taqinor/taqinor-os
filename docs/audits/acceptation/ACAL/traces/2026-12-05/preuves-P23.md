# Preuves P23 — Étape Électrique et Documents (ACAL1512, 1536, 1542, 1549, 1550, 1704, 865)

Pile : http://127.0.0.1:5251 (commit 2a28c75b2), compte anon_admin, 1440 x 900 clair. Scripts et captures : C:/dev/taqinor-pile-revue/tmp/preuves/P23/.

## Notes de montage
- Les calepinages 1992 / 1969 / 1977 / 1899 cités par le plan n'existent pas sur la pile (le plus haut identifiant est 291). Montages refaits sur des objets créés par moi : calepinage 294 (copie de 204 : 20 panneaux, 2 chaînes, onduleur réseau 5 kW monophasé) et 295 (copie de 197 : 90 panneaux).

## Tableau
| id | verdict | clauses vues, texte lu | capture | reproduction (DEFAUT) |
|---|---|---|---|---|
| ACAL1512 | PROUVEE | Phases = 1 + onduleur triphasé : Raccordement « Bloquant — onduleur triphasé sur un branchement saisi à 1 phase : ce raccordement est impossible en l'état… », source « saisie — phases (Saisies électriques) » ; identique à POST evaluer-electrique ; plus de « Le nombre de phases du branchement n'est pas saisi » | h_294_rac.png | - |
| ACAL1536 | NON-JOUEE | Cas « module non désigné » avec panneaux enregistrés non atteint (cal 308 : « Aucun panneau posé sur ce calepinage… » car enregistrement impossible, bouton grisé). Branche « des chaînes apparaissent » vue sur cal 294 (Chaîne 1, Chaîne 2). Il faudrait un calepinage enregistré avec onduleur mais sans module désigné. | o_308_rac.png, b_294_1.png | - |
| ACAL1542 | PROUVEE | « Ligne 4 : module « abc » absent du document — corrigez le fichier. » et « Ligne 6 : module « area-1#99 » absent du document — corrigez le fichier. » (le module inconnu dit « Ligne 6 » et « corrigez le fichier ») | j_294_1.png | - |
| ACAL1549 | NON-JOUEE | Aucun module de la pile avec NOCT 45 (écriture catalogue interdite) et pas d'épingle sur 294 (« Site non localisé ») : « Proposée — à confirmer » jamais atteinte. Seul vu : Saisies électriques « Température du site non établie : saisissez-la. ». | e_294 (saisies) | - |
| ACAL1550 | PROUVEE (clé non lue) | « Décisions électriques » : liste « Coupure d'urgence DC / arrêt rapide exigé ? » = Non renseigné / Oui / Non ; Oui + « Enregistrer les décisions » (bouton resté « Enregistrement… » 3 s) puis rechargement de la page : la liste relit « oui ». Clé protections.exigences.arret_rapide et phrase « vient du serveur » non vues à l'écran : aucune phrase affichée après la réponse. | k_294_avant/oui/enreg/relu.png | - |
| ACAL1704 | NON-JOUEE | Aucun module à fiche sans Vmp sur la pile (écriture catalogue interdite). Documents de 294 : lignes « Dossier électrique », « Puissance des panneaux face à l'onduleur : Rapport de puissance … 1,42 pour 1,35 au plus » (ratio calculé), pas de ligne « Fiche incomplète ». | q_294_doc.png | - |
| ACAL865 | PROUVEE clause 2 ; clause 1 NON-JOUEE | Clause 2 : panneau « Prêt à envoyer ? » en tête d'Électrique ; lignes rouges (Terre et protections) puis orange (Chutes de tension…), lignes de 52 à 68 px, « ? » 44 x 44, « Régler » 44 de haut, « Contrôles · 6 bons sur 10 » replié ; « Régler » (Terre) ouvre « Réglages avancés > Décisions ». Pastille = nombre de lignes (« 2 points à régler », « 3 », « 4 » sur cal 295). Clause 1 (exactement un point orange : « 1 point à régler ») : jamais atteint (3 calepinages ont 2 à 4 points). | b_294_1.png, c_294_regler1.png, c_294_controles.png | - |

## Autres observations
- La bulle « ? » (Terre et protections) déborde du panneau vers la droite jusqu'au bord de l'écran et masque les lignes voisines (c_294_controles.png).
- Import CSV avec refus : les lignes valides sont quand même « 5 module(s) proposés : vérifiez le verdict puis enregistrez » et le bouton « Enregistrer l'affectation manuelle » reste actif, alors que le code du dépôt dit « Un fichier fautif ne remplit rien » (j_294_1.png). À vérifier : la pile n'a peut-être pas ce comportement voulu.
- Cal 308 : après « Reprendre le brouillon », l'en-tête annonce « 30 panneaux · 21,45 kWc » mais l'étape Toit reste « à faire » et « Enregistrer le calepinage » est grisé : le calepinage ne peut pas être enregistré (à vérifier, peut-être un brouillon de toit sans pan validé).
- Un simple affichage de l'étape Électrique d'un calepinage copié crée « un brouillon non enregistré … depuis un autre poste » à l'ouverture suivante.
- Les identifiants du plan (1992, 1969, 1977, 1899) n'existent pas sur la pile.

## Objets créés
- Leads 1564, 1565, 1577 (« Preuve-P23 … » / copies) ; calepinages 294 (copie de 204, modifié : onduleur 10 kW triphasé, phases = 1, arrêt rapide = oui), 295 (copie de 197, non modifié), 308 (neuf, jamais enregistré). Aucune écriture catalogue ni réglages société ; aucun devis.

### ACAL865 (en cours de lecture)
- Cal 294, Électrique en Guidé : en-tête « Prêt à envoyer ? » avec pastille « 2 points à régler » (puis « 3 points à régler » après chargement), lignes « Terre et protections / 1 point / ? / Régler » (icône rouge) puis « Chutes de tension des câbles / 1 point / ? / Régler » (icône orange). Hauteurs mesurées : boutons « ? » 44x44, « Régler » 44 de haut ; lignes 52 et 68 px. « Contrôles · 6 bons sur 10 » replié. Capture b_294_1.png.
- « Régler » (Terre) : ouvre « Réglages avancés > Décisions » (« Décisions électriques », spinner de chargement au moment de la capture). c_294_regler1.png.
- « ? » Terre : bulle « prise de terre non fournie au marché : la justification de continuité de la terre existante reste à cocher / Vérifie les points de mise à la terre… » (c_294_controles.png) ; la bulle déborde à droite du panneau, jusqu'au bord de l'écran, et masque les lignes voisines.

### ACAL1512 (lu, cal 294)
- Montage : Saisies électriques phases = 1 (saisie via l'écran, enregistrée), onduleur « Onduleur réseau Huawei 10kW Triphasé » choisi par la liste de l'étape Électrique (bandeau « Onduleur 10 kW », « 1 × 20 panneaux »).
- Réglages avancés > Raccordement > « Régime de l'onduleur face au branchement » : « Bloquant — onduleur triphasé sur un branchement saisi à 1 phase : ce raccordement est impossible en l'état. Corrigez « phases » si l'abonnement est en réalité triphasé, ou retenez un onduleur monophasé. » ; source affichée « saisie — phases (Saisies électriques) ». Capture h_294_rac.png (+ texte DOM de h.mjs).
- POST evaluer-electrique/ sur 294 : regime_phases statut « bloquant », même libellé, source « saisie — phases (Saisies électriques) » (identique).
- Le texte « Le nombre de phases du branchement n'est pas saisi » n'apparaît plus dans la section (seul le champ « Phases du branchement » de l'écran reste vide : hors périmètre).

### ACAL1536 (lu)
- Cal 308 (neuf, créé par moi : lead + toit 12,4 × 8,6 plat, 30 panneaux posés en brouillon), étape Électrique, onduleur « Huawei 10kW Triphasé » choisi, clic « Raccorder automatiquement » : « Aucun panneau posé sur ce calepinage : il n'y a rien à raccorder. Posez les panneaux à l'étape Panneaux et enregistrez le calepinage, puis relancez « Raccorder automatiquement ». » (autre cause, pas celle de la tâche). Le calepinage n'a pas pu être enregistré : bouton « Enregistrer le calepinage » grisé (disabled) après « Reprendre le brouillon », alors que l'en-tête annonce « 30 panneaux · 21,45 kWc ». Capture o_308_rac.png.
- Cas « module non désigné » avec panneaux enregistrés : non atteint (tous mes calepinages copiés ont le module désigné). Cal 294 (tout désigné) : bandeau « Chaînes 2 × 10 panneaux », « Chaîne 1 / Chaîne 2 » présentes (b_294_1.png) : branche « des chaînes apparaissent ».

### ACAL1542 (lu, cal 294, Modifier une chaîne > Importer un plan de chaînes (CSV))
- Fichier plan-fautif.csv (en-tête module;chaine;mppt;onduleur, ligne 4 « abc », ligne 6 module area-1#99 absent, lignes 2, 3, 5 modules réels du toit) : s'affichent, en rouge, « Ligne 4 : module « abc » absent du document — corrigez le fichier. » et « Ligne 6 : module « area-1#99 » absent du document — corrigez le fichier. » (capture j_294_1.png). Un premier essai avec 5 modules inexistants a donné « Ligne 2 » à « Ligne 6 », chacun « absent du document — corrigez le fichier ».
