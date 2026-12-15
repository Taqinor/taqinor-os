# Preuves R86 — Électrique, schéma, « Prêt à envoyer ? » (rejeu du 15/12/2026)

Pile : front 127.0.0.1:5251, API 127.0.0.1:8041, code servi b41ddcea3. Compte anon_admin. Scripts : `C:/dev/taqinor-pile-revue/tmp/preuves/R86/` (certains repris d'un rejeu du 06/12 sur l'ancienne pile, relancés tels quels aujourd'hui). Captures : `captures-R86/`. Aucun montant, nom de client ni adresse.
Objets : le calepinage 1969 de la mission n'existe plus sur cette pile (comme 5 et 208). Équivalents notés par tâche.

## ACAL1937 — Un seul nombre de points à régler
Équivalent : calepinage 551 (1969 absent), onglet Électrique, relu à nouveau aujourd'hui (`j1937.mjs 551`).
Gestes : ouvrir /calepinage/551 en Guidé > étape Électrique ; ouvrir « Avancé » > « Verdict » ; puis bascule Expert > onglet Verdict électrique.
Lu à l'écran : rail « Électrique à faire 4 à régler » ; pastille du panneau « 4 points à régler » ; ligne dossier « Dossier électrique À compléter » ; Verdict (Réglages avancés) « Dossier électrique : À compléter : 4 points … 4 points restent à compléter : La puissance souscrite (kVA) n'est pas saisie… » ; Expert : rail « 4 à régler », « À compléter : 4 points ».
Aucun « 10 points » nulle part (texte DOM du Verdict relu). Réserve : un second « 1 à régler » apparaît sur Résultats (autre étape, sans lien avec ce compteur).
Captures : `captures-R86/1937_551_a_guide.png`, `1937_551_d_expert_verdict.png` (vues).
Second calepinage rejoué (le 5, qui existe aussi) : rail « Électrique en cours 4 à régler », pastille « 4 points à régler », ligne « Dossier électrique À compléter », Verdict « À compléter : 4 points », Expert rail « 4 à régler » : même nombre.
Verdict relecteur : CONFORME (4 partout, sur 551 et sur 5 ; 1969 introuvable).

## ACAL1709 — « Un seul chiffre de production » orange avec « Resynchroniser le devis »
Équivalent : calepinage 473 (devis lié créé le 05/12, signé/accepté, règles d'avant ; objet d'un autre relecteur donc LU SEULEMENT, jamais resynchronisé) et 553 (devis créé le 06/12 aux règles à jour).
Gestes : ouvrir /calepinage/473 Guidé > Documents (`j1709.mjs 473 n`), lire la ligne ; idem 553.
Lu : 473, groupe « Panneaux », ligne orange « Un seul chiffre de production — Le devis retombera sur le standard de la ville », bouton « Régler dans Documents » ; en tête de page le bouton « Resynchroniser le devis ». API pret-a-envoyer : etat `a_regler`, cause « devis créé après le 21/11 mais resté aux règles d’avant », geste « Resynchroniser le devis ». 553 : ligne verte « Le devis imprimera la production de cette pose » (groupe « Panneaux — 3 bons »).
Non joué : la resynchronisation elle-même (le devis 473 est accepté et signé, ce n'est pas mon objet ; je ne peux pas fabriquer un devis « aux règles d'avant » neuf). Vert « après » vu seulement sur un autre devis (553).
Écart léger : sur la ligne même le bouton dit « Régler dans Documents », pas « Resynchroniser le devis » (ce dernier est dans l'en-tête et dans le geste de l'API).
Capture : `captures-R86/1709_473_n_2_ligne.png` (vue).
Verdict relecteur : CONFORME pour l'orange avec geste (jamais grise) ; clause « vert après resynchronisation » NON JOUABLE par moi (objet non à moi).

## ACAL874 — « ? » sur les grandeurs électriques (clause b : TÊTE 9c8dee876)
Équivalents : 664 (copie de 613, branchement saisi à 3 phases, onduleur monophasé) pour (a) ; 662 (copie de 564) pour (b). Rejoué aujourd'hui (`e874.mjs 664`, `j874b.mjs 662`).
(a) Gestes : /calepinage/664 Expert > Électrique > onglet « Raccordement réseau ». Écran : « Déséquilibre entre phases : 100,00 % » (`calx244-desequilibre`). API servie `GET calepinage/calepinages/664/raccordement/` : `"desequilibre_pct":100.0`. Égal. (Le verdict voisin dit « Non calculé : le seuil de déséquilibre acceptable n'est pas réglé pour la société », pas de « ? » lu sur la valeur elle-même dans ce relevé.)
(b) Gestes : /calepinage/662 Expert > Électrique > onglet Verdict électrique > section « Alertes non bloquantes » > ligne « Ratio DC/AC face à la borne du devis ou de la société » > « ? » (aria-label « Pourquoi ce chiffre ? »). La bulle s'ouvre et dit : « Ce point ne bloque pas le dossier, mais il mérite d'être regardé : Rapport de puissance (kWc des panneaux ÷ kW de l’onduleur) : 1,70 pour 1,35 au plus (règle du devis) — la fiche de l'onduleur hybride ne publie pas sa puissance PV maximale : compléter « Puissance PV maximale raccordable (kWc) » dans sa fiche technique (Stock). Corrigez la conception, ou passez outre avec un motif écrit… ». Lien « Voir le lexique complet ».
Captures : `captures-R86/874_664_b_raccordement.png`, `874_662_f_bulle_ratio.png` (vue).
Observation : en-tête de 662 « 16 panneaux · 11,36 kWc · 1 onduleur 5 kW » alors que la bulle donne un rapport 1,70 (et non 2,27) : cohérent seulement si le rapport ne compte que les panneaux raccordés ; la bulle ne le dit pas.
Réserve : « relire son `detail` sur evaluer-electrique » : bulle lue à l'écran, non comparée mot à mot au JSON (le JSON évalué du 662 n'est pas rouvert ici). Pas d'écran « 2e alerte par cause » vérifié.
Verdict relecteur : CONFORME (a) valeur écran = valeur servie ; (b) bulle ouverte et lisible. Clause « un avertissement par cause » non jouée.

## ACAL1944 — Étiquettes « Chaîne n » et pastille « Onduleur » sur la carte Électrique
Équivalent : calepinage 663 (copie de 562, 4 panneaux en 1 chaîne). Script `j1944b.mjs`.
Gestes : /calepinage/663 Guidé > Électrique > bouton « Placer l'onduleur » > clic sur la carte hors du champ (700,330). Rien enregistré.
Lu : bandeau haut « Chaînes 1 × 4 panneaux · Onduleur 5 kW · Câble côté panneaux : à mesurer à l'enregistrement — tracé proposé le long des rangées (position de l'onduleur) » ; sur la carte l'étiquette « Chaîne 1 » (au-dessus du champ) et une pastille « Onduleur 1 » (point noir, sans icône éclair) à l'endroit cliqué, reliée au toit par un trait fin ; bas : « Chaîne 1 · entrée 1 » ; message « Onduleur placé : le tracé du câble à suivre. Enregistrez le calepinage pour mesurer sa longueur. ».
Maquette `maquettes-v2/Electrique.dc.html` (rendue 1440 × 900 : `maq_Electrique.png`) : « Chaîne 1 » / « Chaîne 2 », pastille « Onduleur » avec icône éclair, boîtier posé contre le champ, câble tracé et « 14 m ».
Écarts : « Onduleur 1 » au lieu de « Onduleur » ; pas d'icône éclair ; pas de câble tracé ni de longueur avant enregistrement ; la pastille se pose où l'on clique (ici loin du champ) ; ET une barre d'actions basse débordante : après la pose, la barre (Raccorder automatiquement / Modifier une chaîne / Déplacer l'onduleur / Annuler / Retirer l'onduleur + message) dépasse à gauche sous le rail (« automatiquement » tronqué, bouton « Raccorder » coupé) et à droite sous le panneau (message tronqué) à 1440 × 900. Aussi : la carte du panneau droit passe de « Onduleur hybride Deye 5kW Monophasé — proposé pour 4 panneaux » à « Onduleur à désigner » après la pose de la pastille (en-tête reste « 1 onduleur 5 kW »).
Captures : `captures-R86/1944_c_apres_pose.png` (vue), `maq_Electrique.png` (vue), `1944_b_mode_placer.png`.
Verdict relecteur : PROCHE (« Chaîne 1 » et pastille « Onduleur » présentes ; écarts ci-dessus) ; défaut distinct : barre d'actions tronquée après la pose.

## ACAL1427 — Croquis de principe de l'onglet Schéma lisible (clair et sombre)
Équivalents : 551 / sa copie 667 n'ont AUCUN panneau posé (le calepinage 551 de la mission ne donne donc pas de schéma) ; pour mesurer un vrai schéma j'ai pris 662 (copie de 564 : 16 panneaux, 2 chaînes, 1 onduleur). Script `j1427.mjs dark|light 662`.
Gestes : /calepinage/<id> Expert > Électrique > onglet « Schéma unifilaire », 1440 × 900, d'abord en sombre puis en clair (la ligne « mesurer à la largeur du panneau latéral » : panneau mesuré à 384 px de large, aperçu à ~256 px).
Lu :
 - 667 (sans panneau) : « Schéma pas encore disponible — Aucun panneau n'est posé : posez les panneaux à l'étape Panneaux, le schéma se dessinera ensuite. » API schema-unifilaire 200, `svg:null`, aucun 500 ni « Schéma unifilaire indisponible » (le défaut D1 n'existe plus sur cette pile). Console : 0 erreur.
 - 662 (avec chaînes) : l'aperçu du schéma dans le panneau latéral est une vignette blanche dont tous les libellés sont illisibles à l'œil. Mesure DOM (police × échelle du viewBox du SVG) : titre « Schéma unifilaire — installation photovoltaïque » 3,9 px ; « Panneau Canadien Solar 710W », « Coffret DC », « Sectionneur DC », « Onduleur hybride Deye 5kW Monophasé » 2,7 px ; sous-libellés (« 16 modules · 710 Wc », « 2 chaîne(s) raccordée(s) », « 1000 V DC, 19 A ») 2,1 px ; extrêmes sur 60 textes : 1,8 px à 3,9 px. Identique en clair et en sombre.
 - Maquette `maquettes-v2/Schema.dc.html` (rendue : `maq_Schema.png`) : schéma pleine page, libellés lisibles à taille de texte courante (non mesurés) (« Chaîne 1 · 6 panneaux », « Coffret côté panneaux », « Onduleur 6 kW »).
Captures : `captures-R86/1427_sombre_a.png` et `1427_clair_a.png` (vues), `maq_Schema.png` (vue).
Verdict relecteur : DÉFAUT sur la clause « cinq libellés à 12 px au moins » (mesure 2 à 4 px, vignette illisible, très loin de la maquette). Clause « sombre jamais vu (500) » : levée, plus de 500, rendu sombre sans erreur. Non joué : l'ouverture de la vignette en grand (elle n'a pas été cliquée ; l'export PNG/SVG/DXF non téléchargé).


## ACAL1666 — NON JOUABLE (la simulation échoue deux fois avec le même message) + constat
Objet : calepinage 661 « Preuve-R86 1666 copie de 534 » (équivalent créé le 06/12 ; l'ancien numéro cité n'est pas repris), batterie 1161 ×1, stratégie `peak_shaving`, seuil 1,2.
Gestes : Résultats > « Relancer la simulation », trois essais.
- Essai 1 (02:27 -> 02:34Z) : job 667 `queued` -> `running` 5 % -> `failed`, message : « La simulation de la pose n'est pas à jour après le recalcul du moteur : la simulation affichée reste celle d'avant. » (un premier essai antérieur avait dépassé 170 s : charge, non retenu).
- Essai 2 (02:37:15 -> 02:39:59Z, 158 s) : job 668, même statut `failed` 5 %, même message. Reproduit, donc pas un faux clic.
Écran (capture `captures-R86/1666_n_3_apres.png`) : carte « Calcul à refaire — Le calepinage ou un réglage de votre société a changé depuis le dernier calcul », bouton « Relancer la simulation », et en rouge « La simulation de la pose n'est pas à jour après le recalcul du moteur : la simulation affichée reste celle d'avant. Réessayer ». L'API `resultat/` garde `simule:false`, `batterie:null`.
Constat : le bloc Batterie n'a jamais pu être lu ; la clause « pas de mention Réserve de secours déduite de 2 appareil(s) » n'est donc pas vérifiable. Le message d'erreur est en plus peu parlant pour l'utilisateur (aucune action indiquée hormis « Réessayer », qui échoue pareil). Cause non établie (donnée de ma copie ou défaut du produit) : à vérifier côté équipe.
Verdict relecteur : non jouable (bloquée par cet échec).

## ACAL1912 — CONFORME (écran et API ; rapport : présent mais pas en page 3)
Objet : calepinage 662 « Preuve-R86 1912 copie de 564 » (équivalent de 564 ; 16 panneaux, 4 sans onduleur). Il était déjà simulé et à jour (« Simulation à jour · 15:34 », calcul du 06/12) : aucun clic « Simuler » rejoué (aucune requête POST), donc ce n'est pas une nouvelle simulation de la pile du jour.
- API `GET resultat/` : le premier élément de `avertissements` est « 4 panneaux ne sont raccordés à aucun onduleur : ils ne sont pas comptés dans la production (leur énergie possible est donnée à part, « hors chaîne »). », suivi de la météo à 60 min, etc.
- Écran Résultats (Guidé), capture `captures-R86/1912_a_3_apres.png` : bandeau jaune en tête sous le texte de production : « 4 panneaux ne sont raccordés à aucun onduleur : ils ne sont pas comptés dans la production (leur énergie possible est donnée à part, « hors chaîne »). » puis « Production comptée sur 12 des 16 panneaux posés (8,52 kWc sur 11,36 kWc). » (le bloc « Ce qui est déjà sûr » lui-même n'a pas été distingué comme tel à cet état : le bandeau est ce qui est visible). Plus de condition `simule` bloquante : le bandeau s'affiche simulé.
- Rapport d'étude (aperçu `apercu-document/?code=rapport_etude&langue=fr`, 61 s à générer, HTML ; je l'ai rendu en PDF localement, 23 pages) : la phrase est la première de « Avertissements du moteur », rubrique « Régime de preuve et empreinte », soit la page 19 de mon rendu (capture `captures-R86/1912_rapport_p19.png`), pas la page 3 : elle n'apparaît pas en Synthèse. À signaler : un client qui lit la synthèse ne voit pas que 4 panneaux ne sont pas comptés.
Observations : (1) en bas de l'écran Résultats, deux blocs de texte se chevauchent (« Année basse (variabilité météo, modèle de … La fiche du module ne porte pas sa dégradation… ») : texte illisible par endroits, capture 1912_a_3_apres.png ; (2) la génération du rapport prend ~61 s sans retour visible testé.
Verdict relecteur : conforme sur écran et API ; défaut mineur sur l'emplacement au rapport (pas en page de synthèse).

## ACAL642 — PARTIEL (U conforme ; « rangée » ne donne pas {9,10,11,12})
Objet : calepinage 665 « Preuve-R86 642 copie de 628 » (20 panneaux, 2 x 10, pan `area-2`). Pour que la longueur 4 soit admise il a fallu changer l'onduleur de ma copie (Huawei 15 kW refusait : une seule chaîne de 20 ; avec l'onduleur Huawei 10 kW triphasé : 5 chaînes de 4). Gestes : `POST entree-electrique` `longueur_chaine_forcee:4` + `cheminement.pans.area-2.motif_affectation` = `u` puis `rangee` (aucune commande d'écran ne pose ce motif, déjà constaté le 06/12), puis ouverture de `/calepinage/665?onglet=affectation`, titres de la grille « Affectation des chaînes ».
- Motif `u` (capture `captures-R86/642_u.png`) : chaîne 1 {1,2,3,4}, chaîne 2 {5,6,7,8}, chaîne 3 {9,10,19,20}, chaîne 4 {15,16,17,18}, chaîne 5 {11,12,13,14}. Chaîne 3 = {9,10,19,20} : conforme à l'attendu.
- Motif `rangee` (capture `captures-R86/642_rangee.png`) : chaîne 1 {11..14}, chaîne 2 {15..18}, chaîne 3 {1,2,19,20}, chaîne 4 {3..6}, chaîne 5 {7..10}. Chaîne 3 = {1,2,19,20}, et NON {9,10,11,12} comme attendu par la mission. Les deux motifs donnent bien des ensembles différents (la chaîne 3 change), mais l'ordre « rangée » part de 11 et boucle sur 1 (la rangée « B » est servie avant la « A » dans le document), ce qui coupe la chaîne 3 sur deux rangées éloignées.
- Pas de motif choisissable à l'écran (déjà noté le 06/12).
Verdict relecteur : partiel. U conforme ; rangée : écart avec l'attendu de la mission (à trancher : la mission suppose une numérotation 1-20 continue ; ici la numérotation du document commence l'ordre rangée à 11).

## ACAL1251 — CONFORME
Objet : calepinage 666 « Preuve-R86 1251 copie de 627 » (équivalent de 627, simulé, « Simulation à jour · 15:35 »). Gestes : `/calepinage/666?onglet=livre-prevu`, Année 2025, Janvier = 50000 (P50 de janvier servi : 976,7 kWh, soit 51 fois), Février = 1000, « Enregistrer et comparer » (`PUT calepinage/calepinages/666/production-mesuree/`, aucune erreur console), rechargement de la page.
Écran après rechargement (capture `captures-R86/1251_d_recharge.png`) : sous le champ Janvier, en orange : « La mesure du mois 1 (50 000 kWh) dépasse 51 fois la prévision P50 du mois (976,7 kWh) : vérifiez la saisie. Elle est gardée. » La saisie 50000 est conservée (champ relu « 50000 » après rechargement), le tableau montre Janvier 976,7 / 50000 / +5019,3 % et « Écart annuel : +2475,6 % ». Rien n'a bloqué l'enregistrement. La règle jumelle (kWh mesuré > 10 x P50) est la même que cet avertissement : elle est donc jouée ici.
Remarques : l'avertissement dit « mois 1 » et non « Janvier » (la grille dit « Janvier ») . L'avertissement n'a été lu sur capture qu'après rechargement (le relevé de texte juste après l'enregistrement ne portait que sur la partie sous le bouton) : non vérifié séparément avant rechargement.
Verdict relecteur : conforme.

## ACAL1342 — CONFORME sur la lenteur ; clauses « redémarrage » et test nommé NON JOUABLES
Objet : calepinage 5 (existant ; lecture seule, rien enregistré). Je n'ai pas le droit de redémarrer le Django de la pile (aucune commande docker) : la clause « redémarrer le Django, pile au repos » n'est pas jouée ; la pile n'était pas au repos non plus (autres relecteurs actifs). Le test nommé `test_pret_a_envoyer.py::TailleSansFactureTest::test_sans_facture_ni_taille_aucun_balayage_reponse_identique` n'a pas été lancé (il demande l'environnement du backend, que je ne peux pas lancer sans docker) : non lancé.
Gestes : ouverture de `/calepinage/5`, clic sur l'étape Électrique, puis sur Documents, 3 essais complets par navigateur (script `j1342.mjs`, `1342.json`) ; plus 3 x 2 appels directs de `pret-a-envoyer/` (avec et sans `?etape=electrique`).
Mesures : par navigateur, page ouverte puis Électrique prête en 5,1 / 12,6 / 11,9 s (chargement de page compris, donc supérieur à la seule réponse), clic Documents en 2,1 / 7,2 / 2,1 s. Aucun « Le … prend plus de temps » à l'écran à aucun essai (captures `captures-R86/1342_e2_electrique.png` et `1342_e*_documents.png`). Réponses API directes, 3 essais : `pret-a-envoyer/?etape=electrique` 1,30 / 1,17 / 1,46 s ; `pret-a-envoyer/` 1,41 / 1,24 / 1,32 s, tous 200. Aucune réponse n'approche 10 s. Les 12 s du parcours 2 et 3 viennent du chargement de la page entière et non de cette réponse ; l'écran reste cependant 12 s avant d'être utilisable sur l'étape Électrique (constat à signaler, non lié au point de la mission).
Verdict relecteur : conforme (réponses < 2 s, aucun message de lenteur) ; clauses redémarrage et test automatique non jouables.

## Autres observations
- Écran Résultats de 662 (capture `1912_a_3_apres.png`) : deux blocs de texte du pied se chevauchent (« Année basse… » et « La fiche du module ne porte pas sa dégradation… »).
- Carte Électrique de 663 après « Placer l'onduleur » : barre d'actions du bas tronquée à gauche et à droite à 1440 x 900 (voir ACAL1944).
- Simulation de 661 : échec reproduit deux fois avec un message technique (voir ACAL1666) ; à examiner côté équipe.
- Rapport d'étude : 61 s à générer en aperçu sur 662.
- Les objets de la mission cités dans l'ancienne pile ont été remplacés par mes copies « Preuve-R86 » (1969 absent : remplacé par 551 et 5 pour ACAL1937 ; 564 -> 662 ; 534 -> 661 ; 628 -> 665 ; 627 -> 666 ; 562 -> 663).

## Objets créés (tous « Preuve-R86 », créés lors de la première passe du 06/12 sur cette mission, aucun nouvel objet le 15/12)
Leads 1933 à 1939 ; calepinages 661 (1666), 662 (1912), 663 (1944), 664 (874), 665 (642), 666 (1251), 667 (1427). Modifiés le 15/12 : 661 (relances de simulation, en échec), 665 (onduleur changé en Huawei 10 kW, longueur 4, motif `rangee`), 666 (production mesurée 2025 : janvier et février saisis). 663 : pose de l'onduleur non enregistrée. Aucun devis envoyé, aucun réglage société ni catalogue touché.

## Bilan
- ACAL1937 : conforme
- ACAL1709 : conforme (clause « vert après resynchronisation » non jouable)
- ACAL1666 : non jouable (simulation en échec x2, message « La simulation de la pose n'est pas à jour après le recalcul du moteur »)
- ACAL1912 : conforme (écran et API) ; défaut mineur : au rapport, phrase en page 19 et non en synthèse
- ACAL874 : conforme
- ACAL1944 : proche, avec défaut (barre du bas tronquée, pas de câble ni éclair)
- ACAL642 : partiel (U conforme ; rangée : chaîne 3 = {1,2,19,20}, pas {9,10,11,12})
- ACAL1251 : conforme
- ACAL1427 : défaut (libellés du schéma 1,8 à 3,9 px au lieu de >= 12 px)
- ACAL1342 : conforme sur la lenteur ; redémarrage et test nommé non jouables
