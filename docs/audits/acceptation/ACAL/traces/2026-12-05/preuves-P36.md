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
