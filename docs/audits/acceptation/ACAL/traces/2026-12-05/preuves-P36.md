# Preuves P36 — calepinage L5, étape Électrique et sous-écrans

Pile de revue 127.0.0.1:5251 / 8041, compte `anon_admin`, 1440 x 900. Captures et scripts : `C:/dev/taqinor-pile-revue/tmp/preuves/P36/`.

## Montage commun
Les calepinages 1969, 1977, 2003 n'existent pas sur la pile (ids <= ~366). Montage : lead « Preuve-P36 montage » (id 1638) et calepinage 366 = copie du calepinage 294 (20 panneaux, 14,2 kWc, onduleur réseau Huawei 10 kW, 2 entrées, 13,5 A ; une chaîne 1 x 20 au départ). Les copies s'appellent « Calepinage (copie) (copie) (copie) (copie) » car 294 est lui-même une copie. Aucun écrit au catalogue ni aux réglages société.

## Sections par tâche
### ACAL1537 — PROUVEE
Montage : calepinage 366, étape Électrique (mode Guidé), chaîne unique 1 x 20 sur une entrée Huawei 10 kW (13,5 A), panneaux dont l'Imp est 17,5 A.
- (1) Ligne « Compatibilité du matériel » (« Compatible sous réserve »), bulle « ? » ouverte, capture `1537_b_bulle_compat.png` : texte lu « entrée MPPT 1 : Imp 17,5 A > courant d'entrée admissible 13,5 A : ce panneau ne convient pas à cet onduleur — ÉCRÊTAGE permanent, prendre un onduleur à entrées plus larges ». Le conseil « répartir une chaîne par entrée » est absent (chaîne unique). Le « 17,5 » diffère du « 17,6 » de la tâche : autre panneau, même forme de phrase.
- Réserve : la phrase de la tâche (« … A pour … A ») est servie sous la forme « Imp … A > courant d'entrée admissible … A ». Le cas « 2 chaînes ou plus sur l'entrée => conseil répartir » non joué.

### ACAL1516 — PROUVEE
Montage : calepinage 366, mode Expert › « Modifier une chaîne » : 20 modules à la chaîne 1 / entrée 1, puis les modules 1 à 10 (Ctrl-clic) à la chaîne 2 / entrée 2, « Affecter la sélection », « Enregistrer l'affectation manuelle » (script `t5.mjs`). Le bouton « Raccorder automatiquement » seul a laissé 1 x 20 (capture `1516_chromium_apres_raccord.png`), d'où le montage manuel ; légende de l'écran d'affectation « Chaîne 1 (10) bleu, Chaîne 2 (10) orange » (`1516_b_chromium_apres_affectation.png`).
- (1) Après rechargement de la page, la carte de l'étape Électrique montre les 10 modules de la chaîne 1 en bleu et les 10 de la chaîne 2 en orange/brun, avec la légende « Chaîne 1 · entrée 1 » (bleu) et « Chaîne 2 · entrée 2 » (orange) : `1516_c_chromium_rechargee.png`.
- (2) Même rendu en WebKit : `1516_d_webkit_rechargee.png`.
- Observation : juste après « Enregistrer l'affectation manuelle », la carte reste uniforme et l'en-tête dit encore « 1 x 20 panneaux » ; les couleurs n'apparaissent qu'après rechargement (`1516_b_chromium_apres_affectation.png`).

### ACAL1538 — DEFAUT
Montage : calepinage 366 (20 x 710 W = 14,2 kWc) sur Huawei 10 kW (1,42), puis Huawei 20 kW choisi dans la liste « Onduleur » (0,71). Aucune fourchette haute société ; la société a une borne basse 1,00 sur la pile.
- À 1,42, on lit en même temps : ligne « Puissance des panneaux face à l'onduleur … 1,42 pour 1,35 au plus (règle du devis) » en alerte (`1538_a_ligne_ratio.png`), avertissement « ratio DC/AC de 1,42 au-dessus de la borne 1,35 (règle du devis : borne du moteur de devis : 1,35 au plus) » dans « Modifier une chaîne » (`1540_a_modifier_chaine.png`), pastille « À surveiller » sur la carte de comparaison (`1538_d_comparaison.png`), et dans Verdict électrique une ligne « Ratio DC/AC face à la borne du devis ou de la société » avec bouton « Passer outre » (`1538_e_verdict_ratio_142.png`). La bulle « ? » dit « un verdict n'est donné que si votre société a saisi une fourchette dans les réglages » (`1538_b_bulle_ratio.png`) : le mot « Non jugé : aucune fourchette réglée » n'apparaît nulle part.
- À 0,71 : la ligne dit « 0,71, sous le seuil bas de 1,00 réglé par la société » en alerte (`1538_f_ligne_071.png`), la bulle dit encore « Source du seuil : règle du devis » et « un verdict n'est donné que si votre société a saisi une fourchette », et la carte de comparaison de ce même onduleur dit « Conforme · Rapport DC/AC 0,71 » (`1538_h_compar_071.png`) : deux verdicts opposés sur la même étape.
- Reproduction : calepinage 366, Électrique, Guidé ; liste Onduleur › Huawei 20 kW ; « Comparer avec 2 autres onduleurs ».

### ACAL1547 — PROUVEE (avec réserve de montage)
Montage : calepinage 366, mode Expert › onglet « Cheminement & câbles », bloc « Parcours du câble, par pan » : Zone 1, motif « Aller-retour », point de collecte « Module n° 14 », bouton « Enregistrer le parcours », puis rechargement complet de la page.
- Après rechargement, les deux listes relues à l'écran affichent « Aller-retour » et « Module n° 14 » (`1547_c_rechargee.png`, lu : « Zone 1 — parcours / Aller-retour / Module n° 14 »). Avant enregistrement : `1547_a_avant_enregistrer.png`.
- Réserve : le plan est une copie (pas tracé à la main) ; le bloc dessous dit « Aucun tronçon mesurable » (aucun cheminement tracé), ce qui est cohérent.

### ACAL1540 — DEFAUT
Montage : calepinage 366 ; ce calepinage A une norme sélectionnée, donc le cas « sans norme » (avertissement de norme publié une seule fois) n'a PAS pu être reproduit sans écrire aux réglages société : clause « une fois » = non vue.
- Clause « aucune clé du code n'est lue » FAUSSE : onglet « Verdict électrique », bloc « Dossier électrique › Ce qui l'empêche » : « prise de terre non fournie au marché : la justification de continuité de la terre existante reste à cocher (terre.justification_continuite) » — capture `879_a_verdict_puissance.png`. La clé `terre.justification_continuite` est lue par l'utilisateur.
- Aussi vu (propre) : la liste de 10 avertissements de « Contrôle rapide » (`1540_modif_avert.txt`) est en phrases de métier, sans clé.
- Reproduction : calepinage 366, Expert, onglet Verdict électrique, défiler jusqu'à « Dossier électrique ».

### ACAL1188 — NON-JOUEE (cas micro-onduleurs non monté) + observation
- Le sixième contrôle existe : « Limitation de l'injection » avec le statut « Non calculé » et « aucun plafond d'injection n'est saisi : il n'y a pas de limitation à contrôler » (`1188_d_apres_enreg0.png`). Le champ « Dispositif qui limite l'injection » existe dans le DOM (#calx244-champ-dispositif_limitation_injection) mais n'est PAS visible après saisie de 0 dans « Plafond d'injection (kW) » (`1188_b_plafond0.png`) ; après « Enregistrer le raccordement » avec 0, le contrôle reste « Non calculé / aucun plafond » et le plafond relu après rechargement est vide.
- Je n'ai pas monté le cas micro-onduleurs (changer le matériel du calepinage vers un micro-onduleur) : « À surveiller », l'erreur sous le champ et « Conforme » après saisie du dispositif ne sont donc pas vus. Un plafond 0 kW qui ne se conserve pas est à vérifier (peut venir de l'absence de micro-onduleurs).

### ACAL1541 — PROUVEE
Montage : calepinage 366, Guidé › « Modifier une chaîne », bloc « Importer un plan de chaînes (CSV) » ; fichier `plan_chaines.csv` créé (20 lignes module;chaine;mppt;onduleur) et choisi par setInputFiles.
- Avant : bouton « Choisir un fichier », hauteur mesurée 44 px (boundingBox), `1541_a_avant_choix.png`.
- Après : le nom « plan_chaines.csv » s'affiche à côté du bouton et « 20 module(s) proposés : vérifiez le verdict puis enregistrez. » (`1541_b_fichier_choisi.png`). Aucun texte anglais vu dans le bloc.
- Réserve : l'URL `?onglet=affectation&mode=expert` n'ouvre pas le bloc ici ; accès par le bouton « Modifier une chaîne ».

### ACAL1535 — DEFAUT
Montage : même import (20 modules, 2 chaînes de 10), dossier électrique non complet (pastille du rail « Électrique : 3 à régler », « Résultats : 1 à régler »).
- Le résumé sous l'affectation dit « Verdict du serveur : Prêt » (`1535_a_resume_apres_import.png`, élément `cal234-verdict-etat`), alors que le rail annonce « 3 à régler » et que l'onglet Verdict électrique affiche « Bloquant : 1 point du dossier ». La promesse (ne plus dire « Prêt » quand le dossier est à compléter) n'est pas tenue.
- Réserve : le libellé exact « À compléter : 10 points » n'a pas été obtenu (dossier ici = 1 bloquant).
- Reproduction : calepinage 366, Guidé › Modifier une chaîne › importer plan_chaines.csv › lire « Verdict du serveur ».

### ACAL879 — DEFAUT
- « Un seul vocabulaire pour omis » FAUX : le même contrôle (Puissance souscrite, Régime du branchement, Tension nominale) s'écrit « Non vérifiable » dans l'onglet Verdict électrique (`879_a_verdict_puissance.png`) et « Non calculé » dans l'onglet Raccordement (`1188_d_apres_enreg0.png`, « Tension nominale employée par le calcul — Non calculé »). La tâche demandait « Non calculé » dans les deux écrans.
- Chemins de code (`::`, `[]`, `.py`) : aucun trouvé dans les textes des 4 onglets (`t20_*.txt`) ; mais le Verdict montre une clé `terre.justification_continuite` et « champ « cheminements de câble » » (`879_b_verdict_troncon.png`).
- Garde de test serveur : non vérifiable à l'écran.

## Tableau final
| id | verdict | clauses vues | capture | reproduction (DEFAUT) |
|---|---|---|---|---|
| ACAL1537 | PROUVEE | bulle « ? » : Imp > courant admissible, ÉCRÊTAGE | 1537_b_bulle_compat.png | |
| ACAL1516 | PROUVEE | chaînes colorées après rechargement, Chromium+WebKit | 1516_c / 1516_d | |
| ACAL1538 | DEFAUT | verdicts contradictoires à 1,42 et 0,71 ; « Non jugé » absent | 1538_a/f/g | cf section |
| ACAL1547 | PROUVEE | parcours + point conservés après rechargement | 1547_c_rechargee.png | |
| ACAL1540 | DEFAUT | clé `terre.justification_continuite` lisible ; « une fois » non joué | 879_a_verdict_puissance.png | Verdict électrique › Dossier électrique |
| ACAL1188 | NON-JOUEE | 6e contrôle « Non calculé » vu ; micro-onduleurs non montés | 1188_d, 1188_b | |
| ACAL1541 | PROUVEE | bouton 44 px, nom du fichier, français | 1541_a / 1541_b | |
| ACAL1535 | DEFAUT | « Prêt » malgré « 3 à régler » | 1535_a | cf section |
| ACAL879 | DEFAUT | « Non vérifiable » vs « Non calculé » | 879_a / 1188_d | Verdict vs Raccordement |

## Autres observations
- Une bannière « Brouillon d'un autre poste » (reprise du brouillon) revient à chaque ouverture du calepinage 366, y compris juste après un enregistrement (sans verdict).
- Après « Enregistrer l'affectation manuelle », la carte garde le rendu uniforme jusqu'au rechargement (voir ACAL1516).
- Le champ « Dispositif qui limite l'injection » est masqué à l'écran tant qu'aucune condition (non identifiée) ne l'affiche.

## Objets créés
Lead 1638 « Preuve-P36 montage », calepinage 366 (copie de 294) : onduleur passé à Huawei 20 kW, chaînes 1/2 affectées, parcours Zone 1 enregistré (aller-retour, module 14), CSV plan_chaines.csv importé (non enregistré). Aucun devis, aucune écriture au catalogue ni aux réglages société.
