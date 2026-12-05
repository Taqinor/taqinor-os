# Preuves P23 — Étape Électrique et Documents (ACAL1512, 1536, 1542, 1549, 1550, 1704, 865)

Pile : http://127.0.0.1:5251 (commit 2a28c75b2), compte anon_admin, 1440 x 900 clair. Scripts et captures : C:/dev/taqinor-pile-revue/tmp/preuves/P23/.

## Notes de montage
- Les calepinages 1992 / 1969 / 1977 / 1899 cités par le plan n'existent pas sur la pile (le plus haut identifiant est 291). Montages refaits sur des objets créés par moi : calepinage 294 (copie de 204 : 20 panneaux, 2 chaînes, onduleur réseau 5 kW monophasé) et 295 (copie de 197 : 90 panneaux).

## Tableau
(en cours)

### ACAL865 (en cours de lecture)
- Cal 294, Électrique en Guidé : en-tête « Prêt à envoyer ? » avec pastille « 2 points à régler » (puis « 3 points à régler » après chargement), lignes « Terre et protections / 1 point / ? / Régler » (icône rouge) puis « Chutes de tension des câbles / 1 point / ? / Régler » (icône orange). Hauteurs mesurées : boutons « ? » 44x44, « Régler » 44 de haut ; lignes 52 et 68 px. « Contrôles · 6 bons sur 10 » replié. Capture b_294_1.png.
- « Régler » (Terre) : ouvre « Réglages avancés > Décisions » (« Décisions électriques », spinner de chargement au moment de la capture). c_294_regler1.png.
- « ? » Terre : bulle « prise de terre non fournie au marché : la justification de continuité de la terre existante reste à cocher / Vérifie les points de mise à la terre… » (c_294_controles.png) ; la bulle déborde à droite du panneau, jusqu'au bord de l'écran, et masque les lignes voisines.

### ACAL1512 (lu, cal 294)
- Montage : Saisies électriques phases = 1 (saisie via l'écran, enregistrée), onduleur « Onduleur réseau Huawei 10kW Triphasé » choisi par la liste de l'étape Électrique (bandeau « Onduleur 10 kW », « 1 × 20 panneaux »).
- Réglages avancés > Raccordement > « Régime de l'onduleur face au branchement » : « Bloquant — onduleur triphasé sur un branchement saisi à 1 phase : ce raccordement est impossible en l'état. Corrigez « phases » si l'abonnement est en réalité triphasé, ou retenez un onduleur monophasé. » ; source affichée « saisie — phases (Saisies électriques) ». Capture h_294_rac.png (+ texte DOM de h.mjs).
- POST evaluer-electrique/ sur 294 : regime_phases statut « bloquant », même libellé, source « saisie — phases (Saisies électriques) » (identique).
- Le texte « Le nombre de phases du branchement n'est pas saisi » n'apparaît plus dans la section (seul le champ « Phases du branchement » de l'écran reste vide : hors périmètre).
