# ACAL1607 reprise — fiche module incomplète (NOCT)
> Simulation sur faux PVGIS : chiffres sans valeur
État posé (déclaré) : produit catalogue id 199 « Démo PU module 700W » créé à l'écran (Nouveau produit), fiche technique saisie via Éditer SANS NOCT (vérifié base : noct_c None, une seule fiche). Calepinage 18 « PU-1607 … » créé via la lib/API (13 panneaux demandés, rect pente 22°), module=Démo PU, onduleur Deye 5 kW désignés à l'écran (Matériel électrique).
## AVANT (ACAL1607r_6_avant_resultats.png, ouverte)
Onglet Production (Expert > Résultats) : le bloc s'intitule « Ce qui manque encore : » (pas « Pour un résultat complet ») et contient la ligne « températures habituelles supposées pour le chaud seulement : la fiche du module ne donne pas son NOCT ; le froid vient du fichier météo du site ». Le bloc liste aussi 7 autres lignes. Le NOCT est donc bien signalé.
## APRÈS (NOCT=44 saisi dans #pf-ft-noct, enregistré ; base : noct_c 44 ; ACAL1607r_7_fiche_avec_noct.png, _8_apres_enreg.png ; puis Relancer la simulation ; ACAL1607r_6_apres_resultats.png ouverte)
La ligne NOCT a disparu du bloc (aucune ligne NOCT/chaleur dans le texte, JSON ACAL1607r_j_apres.json). Les autres lignes restent.
## Écarts
- S3 : le calepinage affiché montre « 157 panneaux · 112,78 kWc » alors que la pose demandée en comptait 13 (le calepinage créé par lib a été recalculé par l'app, voir le bandeau « Calcul de la conception du lead en cours ») : non imputé au produit, à vérifier.
- S3 (vu) : après « Relancer la simulation », le bloc dit encore « simulation périmée : … un réglage de la société a changé depuis le calcul du 15/12/2026 » et la production reste 10 088 kWh, pertes 91,8 % (chiffres sans valeur, faux PVGIS) : le calcul n'a pas visiblement été rafraîchi après 100 s ; je n'ai pas pu le prouver autrement.
- S3 : dans la liste stock, juste après l'enregistrement de la fiche, la ligne affichait « Fiche absente » (capture 4) alors que la fiche était enregistrée ; après nouvelle ouverture elle affiche « Fiche complète » (liste obsolète jusqu'au rechargement).
- Titre vu « Ce qui manque encore », pas « Pour un résultat complet » : bloc ResultatIncomplet non vu dans l'onglet Résultats guidé (non essayé).
