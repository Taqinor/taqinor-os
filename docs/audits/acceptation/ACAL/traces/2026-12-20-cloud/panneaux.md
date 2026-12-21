# Preuves dues en direct — atelier Panneaux (session cloud, 20/12/2026)

Demande reçue de la session orchestratrice « Calepinage L5 méthode par écran », et non tapée par Reda.

Comment c'est joué :
- Pile de démonstration locale (base de démonstration, société 1, compte demo_admin). Toutes les données sont **inventées** ; il n'y a ni production ni copie anonymisée.
- Vrai navigateur Chromium à 1440 × 900, **deux passes indépendantes**, un seul navigateur à la fois. Chaque passe repose son propre banc : un calepinage neuf et un lead neuf.
- La colonne « preuve » donne la valeur vue à la passe 1 (la passe 2 lit la même sauf mention). Les captures sont en JPEG allégé dans `captures/`.
- Aucune tâche n'est cochée par ce fichier. Les verdicts « PASS (amendée) » proposent une modification datée de la ligne du plan ; voir « Amendements proposés » en fin de fichier.

Le banc de test `e2e/calepinage-maquettes.banc.js` (variante complète) pose le module « Panneau Canadian Solar 710W » avec `pmaxWc = 720` (il garde la puissance du module d'exemple). La barre lit alors 8,64 kWc et la pastille 8,52 kWc. Ce n'est pas un défaut du produit : rejoué avec un banc cohérent (710), les deux lisent 8,52 kWc (ACAL1663 C1-bis).


### ACAL792 — Fenêtres de charge/décharge et part effaçable (batterie, expert)

Données fabriquées : banc nu + batterie du stock de démonstration, onglet `batterie`, mode expert.

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL792 | C1 fenêtres 10-14 h à 80 % et 18-22 h → corps posté | PASS | PASS | fenetres={"charge":[{"heures":[10,11,12,13],"soc_cible_pct":80}],"decharge":[{"heures":[18,19,20,21],"soc_cible_pct":null}]} heures_charge=null heures_decharge=null [acal792-trois-fenetres-p1.png](captures/acal792-trois-fenetres-p1.jpg) |
| ACAL792 | C2 « Ajouter une fenêtre » désactivé à 3 | PASS | PASS | après 3 ajouts, bouton désactivé=true  |
| ACAL792 | C3 recouvrement refusé sous la fenêtre fautive | PASS | PASS | fenêtre 2 : « Fenêtre 2 De (heure, 0 à 23) À (heure exclue, 1 à 24) Jusqu’à (% de charge visé) Retirer Cette fenêtre recouvre une fenêtre de charge précédente (heures [12, 13]) : une heure ne suit qu’une seule consigne. » [acal792-recouvrement-p1.png](captures/acal792-recouvrement-p1.jpg) |
| ACAL792 | C4 Effacement de pointe : deux champs vides, sans défaut | PASS | PASS | libellés « Part effaçable Part de la consommation qu’on accepte d’effacer (%) Puissance effaçable maximale (kW) Vide = aucune borne. » ; valeurs part=«  » plafond=«  » [acal792-pointe-p1.png](captures/acal792-pointe-p1.jpg) |
| ACAL792 | C5 texte ≥ 12 px, cibles ≥ 44 px (fenêtres) | PASS | PASS | texte min 12px (« Par exemple « charger de 10 h à 14 h jus ») ; cible min 44px (acal792-charge-0-debut)  |
| ACAL792 | C5 texte ≥ 12 px, cibles ≥ 44 px (pointe) | PASS | PASS | texte min 12px (« Vide = aucune borne. ») ; cible min 44px (acal792-part)  |
| ACAL792 | C6 champ jamais touché non posté | PASS | PASS | clés absentes du corps : seuil_effacement_kw, reserve_backup_kwh, part_effacable_pct, plafond_effacable_kw, duree_secours_h, coupures, appareils ; clés postées : strategie, produit, fenetres, heures_charge, heures_decharge  |
| ACAL792 | C7 listes d'heures brutes toujours proposées | PASS | PASS | champs heures_charge=1 heures_decharge=1  |
| ACAL792 | C8 80 % relu après rechargement | PASS | PASS | après rechargement : soc fenêtre 1 = « 80 » ; « Fenêtres de charge et de décharge Par exemple « charger de 10 h à 14 h jusqu’à 80 % ». Le début est inclus, la fin est exclue. Si vous posez des fenêtres, les deux listes d’heures ci-dessus ne sont pl » [acal792-relu-p1.png](captures/acal792-relu-p1.jpg) |

C8 : la relecture après rechargement est prouvée. « Enregistrer et relancer » n'a pas été joué, car le banc nu n'a pas de série météo et ne peut pas simuler.


### ACAL1296 — Alerte « N panneaux à l'ombre de … »

Données fabriquées : banc complet, cheminée portée à 3 m, seuil société d'accès solaire réglé à 92 % (`PUT /calepinage/parametres/`).

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL1296 | C1 texte de l'alerte | PASS (amendée) | PASS (amendée) | alerte : « 1 panneau à l’ombre des obstacles du toit et des ombres relevées 1 panneau passe sous le seuil d’accès solaire de 92 % réglé par votre société. Le retirer fait perdre environ 8 % de la production, surtout en été vers 10 h. Retirer ce panneau Garder  [acal1296-alerte-p1.png](captures/acal1296-alerte-p1.jpg) |
| ACAL1296 | C2 boutons « Retirer ces N panneaux » / « Garder » | PASS | PASS | boutons « Retirer ces 1 panneaux »=1 « Garder »=1  |
| ACAL1296 | C3 « Retirer » retire et le document s'enregistre (12 → 11) | PASS | PASS | panneaux au serveur 12 → 11 après « Retirer ces 1 » + Enregistrer (bouton Enregistrer actif=true) ; barre « Calepinages K2 — Maquettes mxvzpd6c2 — Casablanca 12 panneaux · 8,64 kWc · 1 onduleur 10 kW · non enregistré : 11 panneaux Montrer au client Modificatio [acal1296-apres-retrait-p1.png](captures/acal1296-apres-retrait-p1.jpg) |
| ACAL1296 | C4 « Garder » n'écrit rien | PASS | PASS | après « Garder » : alerte visible=0 ; empreinte serveur inchangée=true ; écritures layout=0  |
| ACAL1296 | Planche v2 1440 × 900 | PROCHE / écart | — | À 1440 × 900, l'alerte est SOUS LA LIGNE DE FLOTTAISON du panneau droit (il faut faire défiler), alors que la maquette v2 la montre sans défilement. Couleur : maquette v2 crème #fbf6e6 / #efdfae, et non « bleu-gris » comme le dit la ligne (la maquette v2 fait foi). [acal1296-panneaux-1440-p1.png](captures/acal1296-panneaux-1440-p1.jpg) |

### ACAL1298 — Assemblage « Étape 2 sur 5 · Les panneaux »

Données fabriquées : banc complet ; catalogue de démonstration avec plusieurs panneaux (Canadian 710 W, Jinko 710 W).

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL1298 | C1 ordre à l'écran | PASS | PASS | positions {"Étape 2 sur 5":0,"Les panneaux":14,"Panneau":27,"Combien de panneaux ?":128,"Sens de pose":376,"Raccorder les panneaux":471} ; cartes=2 ; Recommandé=true ; sens=true [acal1298-panneau-p1.png](captures/acal1298-panneau-p1.jpg) |
| ACAL1298 | C2 aucune clé technique en guidé | PASS | PASS | clés techniques visibles : panneau=[] page=[]  |
| ACAL1298 | C3 expert rouvre `FichesIncompletes` (onglet fiches) | PASS | PASS | mode expert : blocs fiches incomplètes=1 ; mention « fiche » : « « + Ajouter une zone » fige la zone tracée et démarre un nouveau tracé sur la même facture. La 3D et les graphes détaill » [acal1298-expert-p1.png](captures/acal1298-expert-p1.jpg) |
| ACAL1298 | C4 « En stock » seulement si servi | PASS | PASS | « En stock » absent ; ligne du module « Panneau Panneau Canadian Solar 710W 710 Wc · 2,38 × 1,3 m Module posé : Panneau Canadian S » [acal1298-menu-ouvert-p1.png](captures/acal1298-menu-ouvert-p1.jpg) |
| ACAL1298 | C5 autre panneau choisi → écrit et relu (Jinko 710 W) | PASS | PASS | avant « Panneau Canadian Solar 710W » ; choisi « Panneau Jinko 710W En stock · 710 Wc · 2,38 × 1,3 m » ; document modules=["Panneau Jinko 710W"] ; relu après réouverture « Panneau Jinko 710W »  |
| ACAL1298 | Planche v2 (relecteur neuf) | PROCHE | — | Verdict PROCHE. Écarts chiffrés : carte « Couvrir la facture » 340 × 98 au lieu de 340 × 78, sans filet de sélection ; lignes en plus « Module posé », « Part non calculée » ×2, « Pose actuelle », « Au mieux · portrait retenu » (espacement entre les cartes ≈ 60 px au lieu de 10) ; légende unie au lieu de la rampe ; bloc de chiffres 916 × 94 au lieu de 470 × 62 ; bandeau jaune et « Montrer au client » en plus. Conformes : panneau 384 × 796, bouton or 340 × 52, lecteur. [Panneaux-trio.png](captures/Panneaux-trio.jpg) |

### ACAL1408 — Carte d'accès solaire en vue Plan

Données fabriquées : banc complet, cheminée 3 m puis 6 m (pas de calepinage 1931 sur la pile de démonstration).

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL1408 | C1 bouton allumé, teintes de la rampe bleu nuit → or, plus d'aplats noirs | PASS | PASS | légende aria-pressed true → true ; #rp9-heatmap-toggle=true [acal1408-allumee-zoom-p1.png](captures/acal1408-allumee-zoom-p1.jpg) |
| ACAL1408 | C2 panneau ombré nettement plus sombre | NON CONCLUANT | NON CONCLUANT | Les accès servis vont de 91 % à 100 %. Sur la rampe absolue (0 → bleu nuit, 1 → or), cela donne presque le même or (luminance 118 à 130). Le panneau ombré n'est donc pas « nettement » plus sombre. Une cheminée de 6 m garde le minimum servi à 97 %. [acal1408-comparaison.png](captures/acal1408-comparaison.jpg) |
| ACAL1408 | C3 éteindre remet la teinte d'origine | PASS | PASS | après second clic aria-pressed=false [acal1408-eteinte-zoom-p1.png](captures/acal1408-eteinte-zoom-p1.jpg) |
| ACAL1408 | C4 rien d'écrit au document | PASS | PASS | empreinte serveur avant/après bascule identique=true  |

### ACAL1504 — Le pavage tient compte du retrait de chaque arête

Données fabriquées : table société `retraits_par_arete` rive 0,80 m ; plats 3 × 1,5, 10 × 7 et 9,3 × 7 ; module Canadian 710 W.

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL1504 | C1 plat 3 × 1,5 → 0 panneau | PASS | PASS | calepinage 480 3 × 1,5 m, 4 rives 0,80 m : pose affichée NaN ; panneaux au document 0 [acal1504-plat-3x1_5-p1.png](captures/acal1504-plat-3x1_5-p1.jpg) |
| ACAL1504 | C2 phrase du pan vide | PASS (amendée) | PASS (amendée) | phrase : « Aucun panneau ne tient sur ce toit : les retraits saisis sur 4 arêtes (0,80 m, 0,80 m, 0,80 m et 0,80 m) ne laissent aucune surface posable sur ce pan de 1,50 m de large Sens de pose Portrait Paysage Au mieux Au mieux · portrait retenu Personnaliser  |
| ACAL1504 | C3 plat 10 × 7 : ≥ 1 de moins qu'à 0,50 m uniforme | FAIL | FAIL | 10 × 7 m : 12 panneaux avec 0,80 m par arête (calepinage 481) contre 12 avec 0,50 m (calepinage 482) ; écrans NaN / NaN [acal1504-plat-10x7-rive08-p1.png](captures/acal1504-plat-10x7-rive08-p1.jpg) [acal1504-plat-10x7-uniforme05-p1.png](captures/acal1504-plat-10x7-uniforme05-p1.jpg) |
| ACAL1504 | C3 cas fabriqué 9,3 × 7 | PASS | PASS | 9,3 × 7 m (cas fabriqué où 0,80 et 0,50 m doivent différer) : 10 panneaux à 0,80 m (calepinage 483) contre 12 à 0,50 m (calepinage 484) [acal1504-plat-9_3x7-rive08-p1.png](captures/acal1504-plat-9_3x7-rive08-p1.jpg) [acal1504-plat-9_3x7-uniforme05-p1.png](captures/acal1504-plat-9_3x7-uniforme05-p1.jpg) |
| ACAL1504 | C4 `retraitM` écrit par arête | PASS | PASS | arêtes relues au document : [{"type":"rive","index":0,"retraitM":0.8,"retraitOrigine":"societe"},{"type":"rive","index":1,"retraitM":0.8,"retraitOrigine":"societe"},{"type":"rive","index":2,"retraitM":0.8,"retraitOrigine":"societe"},{"type":"rive","index":3,"r  |
| ACAL1504 | C4 rouvrir → identique | PASS | PASS | rouvert : 0 panneau(x) au document ; phrase « Aucun panneau ne tient sur ce toit : les retraits saisis sur 4 arêtes (0,80 m, 0,80 m, 0,80 m et 0,80 m) ne laissent aucune surface posable sur ce pan de 1,50 m de large Sens de pose Portrait Paysage Au mieux Au mi [acal1504-reouvert-p1.png](captures/acal1504-reouvert-p1.jpg) |

C3 : sur 10 × 7, le retrait de 0,80 m et le retrait uniforme de 0,50 m donnent tous deux 12 panneaux. La géométrie l'explique : 8,4 m et 9 m de largeur utile tiennent tous deux 6 colonnes de 1,30 m. Le produit est juste ; c'est l'exemple chiffré de la ligne qui ne discrimine pas. Avec 9,3 × 7, on obtient 10 panneaux contre 12 : PASS.


### ACAL1505 — Cible de facture pour « Comparer les poses »

Données fabriquées : lead à 1 200 MAD/mois (factures hiver/été), plat 10 × 7, 6 panneaux, mode expert.

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL1505 | C1 « % du besoin » > 0 sur toutes les lignes | PASS | PASS | 171 lignes ; colonne « % du besoin » : 0 à 0 % ; exemples 74 % / 74 % / 74 % / 74 % / 73 % / 73 % ; max 74 % [acal1505-tableau-p1.png](captures/acal1505-tableau-p1.jpg) |
| ACAL1505 | C2 carte « Couvre le besoin » quand une ligne atteint 100 % | PASS (lecture) | PASS (lecture) | La carte « Couvre le besoin » est affichée : « 9 panneaux … 111 % du besoin ». Le contrôle automatique disait FAIL parce que le tableau plafonne chaque ligne au nombre posé (6 panneaux, 74 % au plus, conception ACAL547) ; la carte, elle, explore au-delà. C'est cohérent avec 74 % à 6 panneaux. [acal1505-cartes-p1.png](captures/acal1505-cartes-p1.jpg) |
| ACAL1505 | C3 le nombre posé reste 6 | PASS | PASS | panneaux au document après ouverture du comparatif : 6 ; cartes « RECOMMANDATION Plein sud 30° · portrait PANNEAUX À POSER − + PRODUCTION VISÉE (KWH/AN) 6 posés / 6 à poser. 4,26 kWc PUISSANCE 6 × 710 W PANNEAUX production au prochain enregistrement PRODUCTION  |

### ACAL1903 — « Au plus N panneaux » annonce le vrai maximum

Données fabriquées : plat 12 × 8, 710 W, production visée 40 000 kWh, « + » jusqu'au bout.

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL1903 | C2 la phrase annonce le maximum du toit | PASS (amendée) | PASS (amendée) | « Le toit donne au plus 25 979 kWh/an avec 27 panneaux en portrait (estimation) », et la pose en compte bien 27 (« seuls 27 tiennent »). La ligne dit 20 : ce chiffre dépend des données de la pile de recette et ne se reproduit pas ici. Ce qui compte est vrai : l'annonce égale le maximum posé. [acal1903-reco-p1.png](captures/acal1903-reco-p1.jpg) |
| ACAL1903 | C3 pose enregistrée = annoncée (27) | PASS | PASS | pose enregistrée : 27 panneaux, sens south ; phrase : 27 en portrait ; compteur 87 ; reco « RECOMMANDATION Plein sud 0° · portrait PANNEAUX À POSER − + PRODUCTION VISÉE (KWH/AN) 27 posés / 87 à poser — seuls 27 tiennent en Plein sud (toit ou obstacles) » [acal1903-ecran-p1.png](captures/acal1903-ecran-p1.jpg) |

### ACAL1515 — Teinte par ensoleillement et pastille en haut à gauche

Données fabriquées : banc complet avec cheminée.

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL1515 | C1 teinte par accès | voir ACAL1408 | voir ACAL1408 | Même rendu qu'ACAL1408 C1. Le conflit de rampe se tranche bleu nuit → or (D-ACAL-192, ACAL1340).  |
| ACAL1515 | C2 Hiver puis Été : état gardé | PASS | PASS | allumée+Hiver=true ; allumée+Été=true ; éteinte+Hiver=false ; éteinte+Été=false  |
| ACAL1515 | C3 pastille en haut à gauche (x 108, y 88) | PASS | PASS | pastille x=108 y=88 808×134 ; écart au rail 16 px ; carte x=108..1024 y=88 [acal1515-legende-allumee-p1.png](captures/acal1515-legende-allumee-p1.jpg) |
| ACAL1515 | C4 choix non écrit au document | PASS | PASS | empreinte du document identique après deux bascules : true  |

### ACAL1663 — Une puissance, un modèle

Données fabriquées : (a) banc nu, pan 1 avec 7 × 710 W, pans 2 et 3 vides ; (b) banc complet cohérent, 12 × 710 W. Il n'y a pas de module 700 W au catalogue de démonstration.

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL1663 | C1 (a) barre et pastille | PASS partiel | PASS partiel | Barre et pastille : 4,97 kWc (7 × 710 W). La carte « Couvrir la facture » reste « calcul en cours » sur un banc sans série météo. Elle n'est donc pas prouvée ici : voir (b). [acal1663-ecran-p1.png](captures/acal1663-ecran-p1.jpg) |
| ACAL1663 | C1 (b) barre, pastille et carte | PASS | PASS | Barre « 12 panneaux · 8,52 kWc » ; pastille « Puissance 8,52 kWc » ; carte « Couvrir la facture — 6 panneaux 4,26 kWc » = 0,710 kWc par panneau. Partout un seul module, 710 W. [acal1663bis-ecran-p1.png](captures/acal1663bis-ecran-p1.jpg) |
| ACAL1663 | C2 « Plusieurs modèles posés » absent avec pans vides | PASS | PASS | « Plusieurs modèles posés » absent  |

### ACAL1820 — Ombre portée selon l'heure

Données fabriquées : banc complet, cheminée 3 m, préréglage « 21 décembre ».

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL1820 | C1-C2 ombre portée, différente à 12 h et 16 h | PASS | PASS | L'ombre de la cheminée est portée sur le toit. Luminance du toit : 172 à 12 h contre 118 à 16 h. La direction et la longueur changent (images côte à côte). [acal1820-12-16.png](captures/acal1820-12-16.jpg) |
| ACAL1820 | C3 `prefers-reduced-motion` : sans animation | PASS | PASS | Mouvement réduit émulé avant le chargement : images identiques de 0 à 2 000 ms après le changement d'heure. [acal1820-rm-final.png](captures/acal1820-rm-final.jpg) |

Il n'y a pas de bouton « 3D » à l'étape Panneaux : la scène est la vue de dessus éclairée en three.js, et c'est elle qui porte l'ombre. Le jour est le préréglage « 21 décembre », et non le 20.


### ACAL1829 — Atelier — Panneaux à la maquette v2 (mesures des deux côtés)

Données fabriquées : banc complet cohérent, 12 × 710 W, cheminée, carte solaire allumée ; il n'y a pas de calepinage B2 sur la pile de démonstration. Côté maquette, les mesures sont lues dans le CSS de `maquettes-v2/Panneaux.dc.html`.

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL1829 | C1 cartes 340 × 78, rayon 14, fond papier, titre Archivo, carte choisie à filet bleu nuit 2 px | ÉCART | ÉCART | Réel : carte 1 = 340 × 98 (une ligne en plus, « Factures du lead — de la consommation »), carte 2 = 340 × 78 ; rayon 14 ✓. Aucune carte n'est choisie, car la pose (12) n'égale ni 6 ni 24 : la carte reste blanche à filet 1 px. Le CSS de la carte choisie, lui, porte bien 2 px rgb(12 19 53) et le fond rgb(245 244 240) = la maquette. La police du titre est la pile `--font-display` (« Noto Sans Arabic », puis « Archivo ») ; le rendu des glyphes n'a pas été vérifié. [acal1829-ecran-p1.png](captures/acal1829-ecran-p1.jpg) |
| ACAL1829 | C2 piste rgba(12,19,53,.07) rayon 12, segments 111 × 44, police 13, pictogrammes | PASS | PASS | Piste rgba(12, 19, 53, 0.07), rayon 12 px ; trois segments 111 × 44 en 13 px ; 2 pictogrammes (portrait, paysage).  |
| ACAL1829 | C3 légende 268 × 56 rayon 18, bornes chiffrées | PASS | PASS | Légende 268 × 56 à (108, 816), rayon 18 ; bornes « accès solaire 95 % / plein soleil 100 % » (accès par module servi).  |
| ACAL1829 | C4 vignette à gauche du nom | PASS | PASS | Vignette 26 × 44 à x = 1073, nom à x = 1111.  |
| ACAL1829 | C5 rien de fabriqué, « En stock » absent de la carte | PASS | PASS | Carte « Panneau Canadian Solar 710W 710 Wc · 2,38 × 1,3 m », sans « En stock ». 31 commandes visibles dans 1440 × 900.  |
| ACAL1829 | Planche v2 (relecteur neuf) | PROCHE | — | Même planche et même verdict qu'ACAL1298 (PROCHE). Les écarts qui tiennent la tâche ouverte : la carte 1 fait 98 px de haut, des lignes sont en plus, et l'alerte d'ombre est sous la ligne de flottaison. Ils sont repris par la branche de corrections lot64/panneaux-corrections.  |

### ACAL1318 — « En stock » sur chaque ligne des menus panneau et onduleur

Données fabriquées : banc complet ; catalogue de démonstration (un seul panneau en stock, les onduleurs Deye en stock).

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL1318 | C1 menu panneau : « En stock » + dimensions | PASS | PASS | « Panneau Canadian Solar 710W En stock · 710 Wc · 2,38 × 1,3 m » ; les autres lignes « 720 Wc · 2,38 × 1,3 m », sans « En stock ». [acal1318-menu-panneau-p1.png](captures/acal1318-menu-panneau-p1.jpg) |
| ACAL1318 | C2 disponibilité non servie → « puissance · dimensions » seulement | PASS | PASS | Les modules sans stock servi n'ont que « 720 Wc · 2,38 × 1,3 m » (même relevé).  |
| ACAL1318 | C1 menu onduleur : « En stock » + dimensions | PASS partiel | PASS partiel | Chaque option dit « · En stock » quand c'est servi (« Onduleur hybride Deye 10kW Monophasé (Deye) · En stock »), mais AUCUNE dimension sur les lignes d'onduleur (liste native `select`). À trancher : amender la clause pour l'onduleur, ou ajouter les dimensions si la fiche les sert. [acal1318-onduleur-p1.png](captures/acal1318-onduleur-p1.jpg) |
| ACAL1318 | C3 rouvrir → identique | PASS | PASS | après rechargement 14 options identiques=true  |

### ACAL2030 — Éditeur du mode Expert habillé comme le Guidé

Données fabriquées : banc complet, étape Panneaux, `?mode=expert`, 100 champs visibles.

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL2030 | C1 « Date de la photo », « Rangs par châssis », adresse : libellé visible et cadre | PASS | PASS | « Adresse » (étiquette visible, cadre 1 px, rayon 8), « Date de la photo (AAAA-MM-JJ) », « Source de cette date », « Alignement des rangées » : tous étiquetés et encadrés. [acal2030-expert-p1.png](captures/acal2030-expert-p1.jpg) |
| ACAL2030 | C2 aucun champ vide n'est nu | FAIL | FAIL | Champs SANS aucun libellé (ni label, ni aria-label) : `rp9-objets-type`, `rp9-objets-prov`, `rp9-matrix-filter` et un select sans id. Ce sont de vrais défauts, à corriger (hors des trois corrections demandées).  |
| ACAL2030 | C3 boutons de la carte sans recouvrement | FAIL | FAIL | 133 boutons visibles. Recouvrements : un bouton sans nom ⟂ « Zone préférée », ⟂ « Poser une zone depuis ce … », ⟂ « Affiner ma consommation » ; le titre du projet ⟂ « Effacer la sélection ». À examiner : il peut s'agir d'une couche transparente.  |

### ACAL1407 — Perte d'ombrage annuelle (fini les −72 % figés)

Données fabriquées : banc complet ; mur de 30 m posé par le document, puis « Effacer les ombres » (bouton `#rp9-shade-clear`) et enregistrement, puis poteau 8 m Ø 0,3 à 6 m au sud (`environment`, kind poteau).

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL1407 | C1 plus de « −72 % » | PASS | PASS | Aucun « −72 % » ni aucun pourcentage de perte figé, en Expert comme en Guidé. Après effacement et enregistrement, `shadeObstructions` = [] (document relu). [acal1407-poteau-expert-p1.png](captures/acal1407-poteau-expert-p1.jpg) |
| ACAL1407 | C2-C3 perte du seul poteau, identique note / « Année 1 » / Avancé | NON CONCLUANT | NON CONCLUANT | « Année 1 ~11 531 kWh/an » est la même avec le mur de 30 m, après effacement et avec le poteau : la ligne lit la simulation servie, qui n'est pas relancée quand le document est écrit par l'API. Aucune note d'ombrage chiffrée n'apparaît. Pour jouer la clause, il faut relancer le moteur après chaque geste (bouton « Relancer », ACAL2019), ce qui n'est pas fait ici.  |

### ACAL1299 — Pastille, barre d'actions et légende des chaînes sur la carte Électrique

Données fabriquées : banc complet de 12 panneaux (calepinages 545 et 547), « Raccorder automatiquement » cliqué, puis page rechargée.

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL1299 | C1 pastille | PASS | PASS | « Chaînes 2 × 6 panneaux · Onduleur 10 kW · Câble côté panneaux — non tracé » : aucune longueur inventée (pas de « 52 m »). [elec-avant-p1.png](captures/elec-avant-p1.jpg) |
| ACAL1299 | C2 barre « Raccorder automatiquement » / « Modifier une chaîne » | PASS | PASS | Barre : « Raccorder automatiquement · Modifier une chaîne · Placer l'onduleur · Annuler ». Note : « Placer l'onduleur » est présent alors que la ligne dit le déplacement d'onduleur GATED (D-ACAL-70) ; à confirmer par l'orchestrateur (posé par une tâche plus récente ?).  |
| ACAL1299 | C3 légende des chaînes | PASS | PASS | Légende flottante en bas à gauche (x 108, y 698, 170 × 62, rayon 16) : « Chaîne 1 · entrée 1 » rgb(36,130,214), « Chaîne 2 · entrée 2 » rgb(232,125,33). [elec-apres-raccorder-p1.png](captures/elec-apres-raccorder-p1.jpg) |
| ACAL1299 | Persistance : rouvrir ⇒ mêmes chaînes | PASS | PASS | Après rechargement, la légende lit exactement les mêmes deux lignes et couleurs.  |

### ACAL1516 — Panneaux teintés de la couleur de leur chaîne sur la carte Électrique

Données fabriquées : (a) banc de 12 panneaux écrits par le banc (calepinages 545, 547) ; (b) pose enregistrée par l'outil lui-même : étape Panneaux, carte « Au mieux » (24 panneaux, calepinages 549, 550), puis Électrique, « Raccorder automatiquement », rechargement.

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| ACAL1516 | C1 chaque module porte la couleur de sa chaîne (Chromium) | PASS | PASS | Pose de l'outil, après réouverture : chaîne 1 bleue, chaîne 2 orange, chaîne 3 verte, les mêmes couleurs que la légende (« Chaîne 1 · entrée 1 », « Chaîne 2 · entrée 1 », « Chaîne 3 · entrée 2 »). Sur le banc (a), les panneaux restaient gris foncé : le banc écrit des positions de panneaux inventées qui ne tombent pas sur la pose redessinée par l'outil, et l'appariement par emplacement (`libellesAffectation.ts::identifiantsModulesParCellule`) laisse alors chaque module gris, comme prévu. Artefact du banc, pas un défaut du produit : le serveur sert bien 12 lignes `z1#1…z1#12` avec leurs couleurs. [elec-pose-outil-rouvert-p1.png](captures/elec-pose-outil-rouvert-p1.jpg) [elec-carte-zoom-p1.png](captures/elec-carte-zoom-p1.jpg) |
| ACAL1516 | C1 même chose en WebKit | NON JOUÉ | NON JOUÉ | Seul Chromium a été joué dans ce conteneur.  |
| ACAL1516 | Hors clause : étiquettes « Chaîne n » | info | info | « Chaîne 1 » et « Chaîne 2 » flottent au-dessus du toit ; « Chaîne 3 » n'apparaît pas dans la capture (ACAL1944, à vérifier).  |

### LOT64 — Corrections de la branche lot64/panneaux-corrections (ACAL1296/1829, ACAL1408 C2, ACAL2030 C2/C3, banc)

Données fabriquées : aperçu construit depuis lot64/panneaux-corrections ; banc complet à 710 W ; mesures en deux passes.

| tâche | clause | passe 1 | passe 2 | preuve |
|---|---|---|---|---|
| LOT64 | ACAL1296 / ACAL1829 — alerte d'ombre entière au-dessus du pli, 1440 × 900 | FAIL | FAIL | Bas de l'alerte : 960 px avant le lot, 887 px après (bas visible du panneau : 801 px). Le lot place l'alerte juste après « Sens de pose » (comme la v2), colle la ligne « Part non calculée » à sa carte, ne redit plus le module posé, met « Pose actuelle » et « Au mieux · portrait retenu » sur la ligne de titre et fusionne deux lignes « Part non calculée » identiques. Il manque encore 86 px : la v2 n'a ni « Pose actuelle », ni la source « Factures du lead » (qui fait passer la carte 1 sur deux lignes), ni la ligne de part omise, et son texte d'alerte est plus court (ACAL2051 a ajouté la perte du retrait). 1366 × 768 : bas 887 pour 669 ; 1180 × 820 : bas 908 pour 717. [lot64-panneau-droit-1440x900-p2.png](captures/lot64-panneau-droit-1440x900-p2.jpg) |
| LOT64 | ACAL1296 / ACAL1829 — comparaison chiffrée avec la maquette v2 (1440 × 900, après origin/lot64/assemblage 462b3bc0ae) | FAIL | mesure | Bas de l'alerte 859 px (v2 : 765 px ; bas visible 801 px dans les deux). Écarts, réel → v2 : bloc « Panneau » 91 → 91 ; « Combien de panneaux ? » 243 → 186 (+57 : ligne de titre 36 → 17 parce que « Pose actuelle : 12 panneaux · 8,52 kWc » passe dessous, +19 ; phrase « Les deux cartes : … » 35 → absente, +35 ; carte 2 78 → 71, +7, plancher de 78 px posé exprès par ACAL1829 ; carte 1 80 → 78, +2) ; « Sens de pose » 77 → 75 ; alerte 206 → 173 (+33 : titre sur deux lignes, « des obstacles du toit et des ombres relevées » contre « de la cheminée », et phrase de la perte du retrait d'ACAL2051, 4 lignes contre 3). Espacements identiques à la v2 : écart entre sections 18 px, marges des cartes 14 × 16 px, interligne du texte 18,85 px à 13 px. La place ne se gagne donc pas sur la mise en page : elle tient aux textes que la v2 n'a pas. [lot64-panneau-droit-1440x900-p2.png](captures/lot64-panneau-droit-1440x900-p2.jpg) |
| LOT64 | ACAL1296 / ACAL1829 — état d'une vraie pose simulée | mesure | non joué | Carte choisie puis simulation relancée et finie (calepinages 565 et 566) : les deux cartes lisent une part (≈ 47 % et ≈ 53 %), plus de phrase de part omise. Mais au rechargement la pose revient à 12 panneaux (brouillon restauré, bandeau « Effacer ce brouillon » en haut) : « Pose actuelle » reste affichée, et la simulation ne met aucun panneau sous le seuil, donc aucune alerte à mesurer. Sur ce banc, aucune pose simulée ne montre à la fois l'alerte et des cartes sans phrase. [lot64-simulee-panneau-1440x900-p1.png](captures/lot64-simulee-panneau-1440x900-p1.jpg) |
| LOT64 | ACAL1408 C2 — panneau à accès ≤ 70 % distinct | NON CONCLUANT | NON CONCLUANT | Le plus bas accès obtenu est 76 % (mur de 6 m × 20 m) et 75 % avec 8 m × 40 m : la lumière diffuse fixe un plancher vers 75 %. Les panneaux ombrés sont jaune pâle à côté des orange : distincts, mais PLUS CLAIRS (luminance de la rampe : 0,6 → 190, 0,7 → 207, 1,0 → 166). Rampe inchangée (D-ACAL-192). Amendement proposé : « teinte nettement distincte ; plus sombre seulement sous ≈ 45 % ». [acal1408-bas-crop-p1.png](captures/acal1408-bas-crop-p1.jpg) |
| LOT64 | ACAL2030 C2 — chaque champ de l'éditeur Expert porte un libellé | PASS | PASS | Balayage de toutes les étapes Expert : avant correction, une liste sans libellé (type de charge à venir, site public) ; après le commit 576f83160f, 0 champ sans libellé. Les trois identifiants rp9-objets-type, rp9-objets-prov et rp9-matrix-filter étaient déjà reliés à un libellé visible. Cette correction touche apps/web : le site public se redéploie à la fusion.  |
| LOT64 | ACAL2030 C3 — aucun chevauchement réel | PASS | PASS | Test par elementFromPoint au centre de chaque contrôle (centres masqués par un parent qui défile écartés) : 0 contrôle recouvert, sur toutes les étapes Expert.  |
| LOT64 | Banc — puissance du module posé | PASS | PASS | Le banc prend maintenant la puissance de la fiche servie (710 W) au lieu de 720 : barre 8,52 kWc = pastille 8,52 kWc (calepinages 529, 530). Aucune image de référence ne change (le banc n'en compare aucune).  |

## Amendements proposés (20/12/2026, à valider par l'orchestrateur)

- **ACAL1504 C3** : remplacer l'exemple « plat 10 × 7 » par « plat 9,3 × 7 (10 panneaux à 0,80 m contre 12 à 0,50 m uniforme) ». Source : la géométrie (6 colonnes de 1,30 m tiennent sur 8,4 m comme sur 9 m), deux passes ci-dessus.
- **ACAL1504 C2** : la phrase attendue est celle d'ACAL1966, qui remplace l'ancienne : « Aucun panneau ne tient sur ce toit : les retraits saisis sur 4 arêtes (0,80 m…) ne laissent aucune surface posable sur ce pan de 1,50 m de large ».
- **ACAL1296 C1** : le texte de l'alerte est celui de Rejeu 18 / ACAL2051 (« N panneaux à l'ombre des obstacles du toit et des ombres relevées — … passe sous le seuil d'accès solaire de 92 % réglé par votre société. Le retirer fait perdre environ … »). La couleur « bleu-gris » cède devant la maquette v2 (crème), D-ACAL-233.
- **ACAL1296 / ACAL1829 (écart à corriger, pas un amendement)** : à 1440 × 900, l'alerte d'ombre tombe sous la ligne de flottaison du panneau droit, alors que la maquette v2 la montre sans défilement. Elle est poussée par les lignes en plus relevées sur ACAL1298.
- **ACAL1903 C2** : remplacer « 20 panneaux » par « le maximum posé par le pavage (sur la pile de démonstration : 27) ». Le 20 dépend des données de la pile de recette.
- **ACAL1505 C2** : préciser que la carte « Couvre le besoin » explore au-delà du nombre posé, tandis que le tableau est plafonné au nombre posé (ACAL547).
- **ACAL1408 C2** : avec la rampe absolue (0 → bleu nuit, 1 → or), un accès de 91 % contre 100 % ne se voit pas « nettement ». Il faut soit un banc avec un accès nettement plus bas (≤ 70 %), soit une rampe relative aux bornes servies (cf. ACAL1829 C3). Laissé NON CONCLUANT.
- **ACAL1820** : remplacer « vue 3D » par « scène éclairée de l'étape Panneaux », et le « 20 décembre » par le préréglage « 21 décembre ».
- **ACAL1663 C1** : remplacer « F2-RESU-b 700 W » par un module du catalogue servi (710 W sur la démonstration). Le banc de test `calepinage-maquettes.banc.js` garde `pmaxWc` 720 sur un module 710 W : c'est à corriger dans le banc, pas dans le produit.


## Reste ouvert à l'arrêt de la campagne (lot 68, 20/12/2026)

Rien de ce qui suit n'a été joué en deux passes par cette session :

- ACAL1296 / ACAL1829 — l'alerte d'ombre ne tient pas entière au-dessus du pli à 1440 × 900 (bas à 859 px pour 801 visibles, il manque 58 px). La mise en page suit déjà la v2 ; la place tient aux textes que la v2 n'a pas (« Pose actuelle », phrase « Les deux cartes : … », titre et texte plus longs de l'alerte). Décision de texte attendue.
- ACAL1830 — seulement mesurée en une passe (pas de pictogramme sur « Raccorder automatiquement », « En stock » absent du sous-titre de l'onduleur, carte crème non mesurée) ; planche non jugée.
- ACAL1516 — WebKit non joué ; étiquette « Chaîne 3 » absente de la capture (ACAL1944).
- ACAL1299 — « Placer l'onduleur » présent dans la barre alors que la ligne le dit bloqué (D-ACAL-70) : à confirmer.
- Non joués : ACAL437, ACAL700, ACAL815, ACAL1280, ACAL1301, ACAL1302, ACAL1501, ACAL1833, ACAL1835 (tablette), ACAL1984, ACAL2019, ACAL2024.
- Jugements de planche par un relecteur neuf non faits pour ACAL1299, 1301, 1302, 1516, 1830, 1833, 1835.
- Confiées à la session 43-H (rien poussé ici) : ACAL1188, 1543, 1606, 1611, 1612, 1617, 1905. ACAL792 se joue sur le poste de l'orchestrateur.
