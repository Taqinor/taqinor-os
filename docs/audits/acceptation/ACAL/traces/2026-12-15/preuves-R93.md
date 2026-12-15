# Preuves R93 (relecteur, 2026-12-15, pile 127.0.0.1:5251 / API 8041, compte anon_admin)

**Code servi : `b41ddcea3`** (main du 15/12, d'après la consigne ; dossier `code-b41ddcea3` de la pile).
Captures : `captures-R93/` (à côté). Aucun montant, nom de client ni référence dans cette trace.
Objets créés (miens, « Preuve-R93 … ») : leads 1945 / 1946 / 1947 (« Preuve-R93 A / B / C »), calepinages 672 (A, copie d'un 20 modules), 673 (B), 674 (C). Rien d'un autre relecteur n'est modifié ; aucun devis envoyé ; ni catalogue ni réglages société.
Règle suivie : un seul « Enregistrer » à la fois, simulation attendue jusqu'au bout avant le geste suivant.

Mesure de la pose : les panneaux sont dans un calque 3D (pas dans le DOM) ; la position de chaque panneau est relue dans le brouillon serveur de MON compte (`GET calepinages/<id>/brouillon/`, `geometry.panels`, repères en mètres) après chaque geste, en attendant le nouvel horodatage d'autosave.


## ACAL584 — alignement des rangées (calepinage 672, Expert, Panneaux, Plein sud, portrait, pan 10 × 7 m)

Gestes : sélecteur « Alignement des rangées » (Gauche / Centre / Droite / Justifié), marge « Garder » (12 panneaux · 8,52 kWc, 2 rangées de 6).
- Centre : note « Rangées alignées (Centre) — 12 modules, compte inchangé. Ctrl+Z restaure. » Jeux gauche 0,5405 m / droite 0,5415 m (égaux à 1 mm). Compte inchangé. CONFORME.
- Gauche : note « Pavage d’origine reposé — 12 modules, compte inchangé. Ctrl+Z restaure l’alignement précédent. » Positions identiques à l'origine (cx -3,849 / 2,766). CONFORME.
- Droite : « Rangées alignées (Droite) — … », bord droit 4,4995 m = contour. CONFORME.
- Justifié : « Rangées alignées (Justifié (jeux égaux)) — … » : jeux égaux, pleine largeur. Défaut cosmétique : double parenthèse.
- Ctrl+Z après Gauche : revient à Centre (écart de pixels 128 vs capture Centre) ; note « Pose relue — 12 modules affichés. » Capture j584c_S3_*.
- Centre sur pan déjà centré : « Rangées déjà alignées (Centre) : rien n’a bougé. » Ctrl+Z suivant : écart 0 px vs avant (aucun pas d'annulation ajouté). CONFORME.
- DÉFAUT « Pleine rive » (état par défaut de la copie) : rangées de 7 calées à gauche (bord gauche -5,0 ; 0,76 m libre à droite). Centre, Droite, Justifié ne bougent rien ; note : « Rangées déjà alignées (Centre) : rien n’a bougé. rangée 1 : ne peut pas bouger — contour. » alors que les rangées ne sont visiblement pas centrées. Capture j584_1_centre.png. Verdict DÉFAUT.
- Après enregistrement (Centre / Ctrl+Z) : voir suite ci-dessous.
Verdict ACAL584 : PARTIEL (conforme en marge « Garder », DÉFAUT en « Pleine rive »).

### ACAL584 — suite (après enregistrement) et simulation
- Enregistrer (672) : en-tête « Enregistré à 04:30 ». Centre sur pan déjà centré après enregistrement : « Rangées déjà alignées (Centre) : rien n’a bougé. » ; Ctrl+Z ensuite : aucun changement (écart 0 px). CONFORME.
- Droite puis Centre puis Ctrl+Z : revient à Droite (écart 0 px vs Droite), note « Pose relue — 12 modules affichés. ». CONFORME.
- Observation voisine : après « Droite » l'en-tête dit « Modifications non enregistrées », mais après « Centre » (S11) il affiche de nouveau « Enregistré à 04:30 » alors que la disposition diffère de l'enregistrée (Centre = disposition enregistrée : cohérent, pas un défaut).
- IMPORTANT : « Enregistrer le calepinage » ne lance PAS de simulation sur cette pile. Le résultat de 672 passe à « simulation périmée : le document ou un réglage de la société a changé depuis le calcul du 15/12/2026 » (Production non calculée). « Relancer la simulation » : POST simuler → 202 job 670 ; le job échoue (statut failed, 5 %) avec le message exact, affiché en rouge sous le bouton : « La simulation de la pose n'est pas à jour après le recalcul du moteur : la simulation affichée reste celle d'avant. » + lien « Réessayer ». Rejeu (une fois) : même message. Capture r4_prod.png / r5_retry.png. NOTÉ, je passe à la suite (règle : 1 réessai).
- Observation : le message d'échec est du jargon moteur (« recalcul du moteur ») et ne dit pas quoi faire pour réussir ; à côté, 3 points « à régler » côté Électrique (point de collecte non saisi ×5, etc.) qui expliquent peut-être l'échec sans que le message le dise. Gêne mineure.

## ACAL710 — Production : année basse / garantie fabricant (calepinage 673, Expert, Résultats)
- Simulation fraîche non obtenable : sur 672 la simulation échoue (voir ci-dessus). 673 porte une simulation du 15/12 03:13 (copie, intacte) servie par l'API : `production.duree_de_vie` = {garantie:{pct_a_10_ans:null,pct_a_25_ans:null, motif:"Non renseigné : « FicheTechnique.garantie_pct_a_10_ans », « FicheTechnique.garantie_pct_a_25_ans »"}, horizon_annees:null, motif_omission:"La fiche du module ne porte pas sa dégradation : … Non renseigné(s) : « dégradation annuelle du module (%/an) », « dégradation du module la première année (%) »."}.
- Écran Résultats/Production : « Année 1 ~18 667 kWh/an (simulation). Dans la durée : non estimée — la fiche du module ne porte pas sa dégradation. » Pas de ligne « Année basse… », pas de « Sur N ans », pas de verdict « garantie tenue ». Capture r8_673.png.
- Clause « omission montre le motif » : l'écran montre une version courte (« la fiche du module ne porte pas sa dégradation ») ; la liste des champs manquants du motif_omission n'est pas à l'écran dans ce que j'ai lu. PARTIEL.
- Clause « garantie 84,9 et non 85 », « Année basse… (garantie fabricant : z %) », tableau « Sur N ans » : NON JOUABLE ici — le module de la pose n'a ni dégradation ni garantie dans la fiche (catalogue en lecture seule, je ne peux pas le renseigner). Verdict ACAL710 : NON TRANCHÉ / NON JOUABLE (partiel : cas omission seulement).

## Objets supplémentaires
- Lead 1948 / calepinage 675 (« Calepinage 675 », toit plat 6 × 5 m, 8 panneaux · 5,72 kWc) → devis 714 (brouillon, jamais envoyé).
- Lead 1949 / calepinage 676 (idem) → devis 715 (brouillon, jamais envoyé).
- Lead 1950 / calepinage 677 (idem) → devis 716 (brouillon, jamais envoyé).
(Les calepinages créés par « Créer le toit » portent le nom par défaut « Calepinage N » ; le lead, lui, s'appelle « Preuve-R93 … ».)

## ACAL935 — « Générer le devis » sur un calepinage de 8 modules sans matériel (677, Expert)
Gestes : lead neuf, Toit › Plat › Longueur 6 / Largeur 5 › « Créer le toit » (8 panneaux · 5,72 kWc), « Enregistrer le calepinage » (Enregistré à 05:04), étape Documents, bouton doré « Générer le devis » (zone « Le devis portera : module Panneau Canadien Solar 715W · onduleur Onduleur réseau Huawei 5kW Monophasé »).
- Le bouton passe à « Génération… » ; la réponse (POST generer-devis → 201) arrive ~22 s plus tard. Pendant ces 22 s rien d'autre n'indique l'avancement (captures t12_2s/6s/15s/30s). Sur 675 / 676 le clic sur le bouton du haut (barre) ou celui du bas a, lui, laissé l'écran INCHANGÉ au bout de 8 s (captures t5_devis_haut.png, t9_3s.png, t10_3s.png) ; le devis n'est apparu qu'après (675 : devis 714 ; 676 : 715), sans retour visuel au moment du clic. Le clic sur « Générer le devis » du haut fait seulement défiler le panneau jusqu'à « Prêt à envoyer ? 9 contrôles sur 14 sont bons — 5 points à régler » sans une phrase du type « devis en cours ».
- Cadre à la fin (capture t12_60s.png, 1440 × 900) : « Devis [référence masquée] créé / À compléter : 4 points / Voir le devis / Revenir à la conception / Détails pour le technicien ». testid cal-devis-etat = « À compléter : 4 points ». Pas « indéterminé », pas « conforme », pas « À compléter : 0 point ». CONFORME sur ce point (alors que l'API renvoie electrique.verdict = "indetermine", l'écran l'a traduit).
- Comparaison avec le rail au même instant (même capture) : Électrique « 4 à régler » + Résultats « 1 à régler » = 5, alors que le cadre dit 4 points. Le rail et le cadre ne disent pas le même N (4 contre 5 ; seul le 4 correspond à la pastille Électrique). DÉFAUT mineur (chiffre différent sur deux endroits de l'écran). Après rechargement le rail devient Panneaux 1 / Électrique 2 / Résultats 1 : la génération du devis a désigné un onduleur (« 1 onduleur 5 kW » dans l'en-tête) — le rail évolue sans prévenir.
- Refus 409 / refus « surface sans module » : NON REPRODUIT (la génération a réussi à chaque fois sur ces calepinages, aucun refus servi) ; clause NON JOUABLE ici.
Verdict ACAL935 : PARTIEL (cadre juste, jamais « indéterminé » ; N différent du rail ; retour visuel du clic absent pendant ~22 s sur le bouton du haut / bas).

## ACAL1705 — Documents › « Générer le devis » : carte « Devis … créé » puis « Devis lié »
- À 201 : carte « Devis [référence masquée] créé » avec bouton doré « Voir le devis » (≈ 114 × 44 px sur la capture) et lien « Revenir à la conception » visibles (non nuls) — capture t12_60s.png (1440 × 900). CONFORME.
- Après rechargement (capture t13_rechargement.png) : ligne « Devis lié : [référence masquée] » en bas du panneau Documents, le texte est un lien <a href="/ventes/devis?devis=716">. Clic : l'URL devient http://127.0.0.1:5251/ventes/devis?devis=716 (capture t13_apres_clic.png : page Devis en chargement « Chargement des devis… » encore à 5 s). CONFORME ; aucune erreur console hors imagerie.
- Bouton du bas devenu « Resynchroniser le devis » (et du haut aussi) après liaison : correct.
- Mesure précise de la hauteur de « Voir le devis » (≥ 44 px) : non mesurée au DOM — à vérifier.
Verdict ACAL1705 : CONFORME (hauteur ≥ 44 px à vérifier).

## ACAL1503 — NON JOUABLE
La table des retraits par arête de la société est VIDE sur cette pile (`GET calepinage/parametres/` → `retraits_par_arete: []`), les réglages sont en lecture seule : la prémisse (rive 0,80 / égout 0,40 / faîtage 0,20) n'existe pas. Non jouée.

## ACAL1528 — collage en placement libre (calepinage 678, toit 12 × 8 m, 27 panneaux au départ)

Précision du Étant donné : « 3 pans / 6 → 8 panneaux » non reproductible tel quel ; rejoué sur un seul pan 12 × 8 m (la cible « 6 » de la ligne « 26 posés / 6 cible » vient des factures du lead, pas du plan). Captures : `captures-R93/f8_1_del.png`, `f8_2_paste1.png`, `f8_3_paste2.png`, `f8_4_paste3.png`, `f9_2_reload.png`.

Gestes (mode « Placement libre » actif, vérifié `aria-pressed=true` sur `#rp9-layout-mode-free`) :
1. Ctrl+clic sur 4 panneaux puis Suppr -> « 4 panneaux sélectionnés », puis « 22 posés / 6 cible … ». Fait de la place dans le pan.
2. Clic sur un panneau, Ctrl+clic sur un second -> « 2 panneaux sélectionnés ».
3. Ctrl+C -> note « Copié — 2 panneaux en mémoire. »
4. Souris dans la zone libre, Ctrl+V -> **« Collé — 2 panneaux (24 posés). »** UNE seule note, aucun « Collage refusé » (capture `f8_2_paste1.png`, en-tête « 24 panneaux · 17,16 kWc »). Les 2 panneaux atterrissent sous la souris, même orientation que le reste.
5. Souris sur un emplacement occupé, Ctrl+V -> « Collage refusé : il chevaucherait un autre panneau — rien n’a été collé. » (cause dite UNE fois, jamais après un succès, compte inchangé 24).
6. Souris sur les 2 panneaux d’origine (coin du toit), Ctrl+V -> « Collage refusé : le panneau sortirait du toit, il chevaucherait un autre panneau — rien n’a été collé. » (deux causes, bien nommées).
7. Enregistrer (nouvelle exécution : 21 -> 23 panneaux après collage) : le serveur renvoie `layout_present true`, `layout_nb_panneaux 23`; après rechargement de la page l’en-tête dit « 23 panneaux · 16,45 kWc » (capture `f9_2_reload.png`), identique.

Verdict : **CONFORME** sur le collage dans le même pan (note unique, refus à cause dite, persistance).
NON JOUÉ : collage dans UN AUTRE pan (aucun second pan créé ; le tracé d’un second pan n’a pas été rejoué faute de temps) -> à vérifier.

Défaut voisin (mineur) : après la touche Suppr, une note étrangère s’affiche : « Contour déjà fermé — « Annuler le dernier point » ne s’applique qu’au tracé en cours. » (visible dans la liste des notes après chaque suppression). L’utilisateur n’a rien demandé sur le contour ; message trompeur.
Constat : Ctrl+clic pose bien la multi-sélection ; une automatisation avec simple `modifiers` n’a sélectionné qu’un panneau (artefact d’outil, pas du produit).

## ACAL2032 — panneaux libres quand on change toit / module / obstacle (calepinage 678)

Verdict : **NON TRANCHÉ (non jouable jusqu’au bout)**. Rien de la clause « 6 panneaux libres gardent leur place ou la phrase dit combien ont bougé » n’a pu être observé.
Ce qui a été essayé (captures `h1_*.png`, `h2_*.png`, `h3_0_avant.png`) :
- Étape Panneaux puis étape Toit : glisser les poignées du contour (coin haut-droit puis bas-droit, 12 → ~7 m) : rien ne change, ni toit, ni note, ni panneaux (« 23 panneaux · 16,45 kWc » avant et après). Le contour ne se déforme pas à la poignée dans ce mode.
- Remplacer le toit par « Plat » 7 × 6 m (« Créer le toit ») : le bouton « Plat » n’a pas pu être cliqué (Playwright : « element is not stable », 47 essais sur 30 s) -> geste non abouti, non rejoué pour ne pas contourner.
- Changement de module et obstacle : non joués (même raison de temps).
Constats annexes vus à l’écran pendant ces essais : un bandeau « Connexion perdue. Vos saisies sont conservées et repartiront dès le retour du réseau. » est apparu une fois alors que l’API répondait (HTTP 404 sur la racine, front 200) ; l’en-tête affichait 27 puis 23 panneaux selon que le brouillon du 05:25 était repris ou non (comportement attendu du bandeau « Brouillon d’un autre poste », mais l’en-tête « 27 panneaux » de `h3_0_avant.png` avec une pose pleine alors que le serveur garde 23 est déroutant) -> à vérifier.

## BIEN (à ne pas casser)
- Collage libre : note unique « Collé — 2 panneaux (N posés). », refus dits avec leur cause (chevauchement / sortie du toit), jamais de refus après un succès.
- Alignement des rangées (Garder) Centre/Gauche/Droite exact au millimètre, note claire après chaque geste, Ctrl+Z fiable, Gauche restitue le pavage d’origine.
- Carte du devis créé (« Devis … créé / À compléter : N points / Voir le devis / Revenir à la conception ») et lien « Devis lié » après rechargement ; le verdict n’affiche jamais le mot « indéterminé ».
- Après omission de la durée de vie : la phrase « non estimée — la fiche du module ne porte pas sa dégradation » est dite au lieu d’inventer un chiffre.

## Défauts voisins (récapitulatif)
- Pleine rive (état par défaut) : Centre/Droite/Justifié ne bougent rien ; note « rangée 1 : ne peut pas bouger — contour ».
- Justifié : « (Justifié (jeux égaux)) » double parenthèse.
- « Relancer la simulation » : échec « La simulation de la pose n’est pas à jour après le recalcul du moteur : la simulation affichée reste celle d’avant. » (job 670, deux essais), jargon sans suite proposée.
- Suppr d’un panneau : note étrangère « Contour déjà fermé — « Annuler le dernier point » ne s’applique qu’au tracé en cours. ».
- Carte devis : « À compléter : 4 points » alors que le rail somme 5 ; pas de retour visible pendant ~22 s après le clic « Générer le devis » sur 675/676.

## Objets créés
Leads « Preuve-R93 A/B/C … » 1945–1947 et « Preuve-R93 G » 1951 ; calepinages 672, 673, 674 (copies), 675, 676, 677, 678 ; devis brouillons 714, 715, 716 (jamais envoyés) ; job de simulation 670 (échec). Aucun catalogue ni réglage société touché.
