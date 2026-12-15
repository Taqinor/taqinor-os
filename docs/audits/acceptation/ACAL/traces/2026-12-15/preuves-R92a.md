# Preuves R92a (relecteur, 2026-12-15, pile 127.0.0.1:5251, code b41ddcea3, compte anon_admin)

Aucun enregistrement (« Enregistrer le calepinage » jamais cliqué), aucune simulation, aucun devis. Captures dans `captures-R92a/`.
Calepinage équivalent utilisé : l'ancien objet de la mission n'existe plus ; duplicata « Preuve-R92a 554 » (id 670, 60 panneaux, 3 zones de 15/15/30, Jinko 710 W) et « Preuve-R92a 574 » (id 671, même base).

## ACAL554 — Appliquer ces réglages à… (calepinage 670)
Gestes : mode Expert, étape Panneaux ; Zone 1 passée en module Canadian 715 W, pente 17, face 215,9 ; clic « Appliquer ces réglages à… » ; cases Zone 2 et Zone 3 ; Confirmer ; puis une fois ↶.
Écran (recopié) : « Appliquer le module, le type de toit, la pente et la face de Zone 1 à : Zone 2 Zone 3 » ; « Déjà réglés à la main, ils seront écrasés : Zone 2, Zone 3. 2 pans seront re-pavés. » ; après Confirmer « Réglages de Zone 1 appliqués à 2 pans, re-pavés. » (Zone 2 : 15 -> 6 panneaux, Zone 3 : 30 -> 18, module Canadian) ; après ↶ « Action annulée. » (Zone 2 et 3 revenues à 15 et 30, module et face d'origine, Zone 1 garde son propre réglage).
Captures : acal554_3_confirmation.png, acal554_6_apres_annuler.png (vues), acal554_0..7.
Verdict : PROUVEE pour les clauses jouées. Non rejoué : « un seul pan : bouton absent » et départ en toit plat. Transparence : cette passe a été lancée sans blocage des écritures, 4 sauvegardes automatiques de brouillon (PUT .../670/brouillon/) sont parties ; ce n'est ni l'enregistrement ni une simulation.
Observation (à vérifier) : juste après le changement, la ligne Zone 1 du tableau affichait encore 22°/180° alors que les curseurs indiquaient 17/215,9.

## ACAL1527 — Appliquer à : noms des zones, annuler (calepinage 670, écritures bloquées)
Gestes : Zone 1 Jinko, Zones 2 et 3 Canadian ; Appliquer à Zone 2 + Zone 3 ; Confirmer ; essai A : bouton ↶ ; essai B : rechargement puis Ctrl+Z.
Écran : la boîte nomme « Zone 2 » et « Zone 3 » (pas d'identifiant technique) ; « Réglages de Zone 1 appliqués à 2 pans, re-pavés. » ; puis « Action annulée. » dans les deux essais : pente de 17° revenue à 22° sur les trois zones, module des zones 3 et 4 à nouveau Canadian, 15/15/30 panneaux, total 60 panneaux (le total kWc revient exactement à l'état d'avant).
Captures : acal1527_B_2_boite.png, acal1527_B_4_apres_ctrlz.png (vues), acal1527_A_1..4, acal1527_B_1..4.
Verdict : PROUVEE (noms, annulation bouton et clavier). Clause « non calculé » : texte non repéré, à vérifier.

## ACAL574 — Pan existant verrouillé (calepinage 671, écritures bloquées)
Gestes : ouvrir « Pan existant » (summary replié), cocher sur Zone 3 ; essayer Déplacer les panneaux, pente (3 flèches), azimut (3 flèches), pivoter, cotes, changer de module ; témoin Zone 2 sans la case.
Écran : liste « Zone 3 · Existant (année non saisie) » ; bouton Déplacer les panneaux désactivé, titre « Zone 3 : pan existant (déjà posé) — ses modules ne se modifient pas ; décochez « Pan existant » pour le modifier » ; le même message à chaque tentative (pente, azimut, pivot, cotes, module). Pente restée 22, face 180, module inchangé, 30 panneaux, total 60 panneaux. Témoin Zone 2 : pente passée à 25, « Inclinaison appliquée : 25° ».
Captures : acal574_2_pente.png, acal574_7_tableau_apres.png (vues), acal574_1..8.
Verdict : PROUVEE.
Observation : « Toit plat » cliqué hors liste sur le pan existant a changé le bouton de type de toit (statut « Calcul prêt… ») sans modifier le tableau (30 modules, 180°, 22°) ; à vérifier si le verrou doit aussi couvrir ce bouton.

## ACAL710 — garantie 84,9
Gestes : lecture de resultat/ de tous les calepinages de la pile (200).
Constat : aucun n'a une garantie renseignée (pct_a_10_ans et pct_a_25_ans nuls, motif « Non renseigné : « FicheTechnique.garantie_pct_a_10_ans », « FicheTechnique.garantie_pct_a_25_ans » »). Aucun calepinage simulé ne sert donc la valeur.
Verdict : NON-JOUEE (exige une simulation, interdite ici) -> à passer en R93.

## ACAL1829 — fidélité du panneau Panneaux (calepinage 670 en Guidé, équivalent du B2 de 11 panneaux qui n'existe plus)
Gestes : maquettes v1 et v2 rendues ; ouverture de 670 en Guidé, étape Panneaux ; lecture de la carte « Le plus de panneaux » avant et après l'avoir choisie.
Écran : avant « Ce chiffre se connaît dès que cette carte est choisie. » ; après « 15 panneaux 10,65 kWc » (carte sélectionnée, jamais vide). « Couvrir la facture » affiche « calcul en cours » (pas de simulation sur cet objet, donc pas de chiffre inventé). Bandeau chiffres : « Production au prochain enregistrement ».
Captures : acal1829_maquette_v2.png, acal1829_reel_1_arrivee.png, acal1829_reel_2_max_choisi.png (vues), acal1829_maquette_v1.png (non regardée).
Fidélité : PROCHE (même structure : étape 2 sur 5, choix de panneau, 2 cartes, sens de pose Portrait/Paysage/Au mieux, barre ensoleillement et saison, bouton Raccorder ; écarts : fond satellite absent car clé factice, pas de carte d'ombre de cheminée, cartes de nombre sans chiffres tant qu'aucune simulation). Fond satellite : non jouable.
Verdict : PROUVEE pour la clause « jamais vide » ; fidélité de la mise en page jugée sur v2 seulement.

## Autres observations
- Bandeau ambre « BROUILLON D'UN AUTRE POSTE / BROUILLON LOCAL » apparu sur 670 après les sauvegardes automatiques (attendu).
- « Imagerie satellite indisponible — fond neutre » : attendu (clé factice).
- Un POST reporting/problemes-client/ a été émis pendant la passe 1829 (journal réseau).
- Anciens scripts R92a du 06/12 (code c1ac88ed8) : périmés, pas des preuves.
- Aucune erreur console sur les parcours (errs vide).

## Objets créés
- Lead « Preuve-R92a 554 » (id 1942) + calepinage 670 ; lead « Preuve-R92a 574 » (id 1943) + calepinage 671. Brouillons automatiques sur 670 (et éventuellement 671) ; rien d'enregistré. Calepinage 668 « Preuve-R92a » préexistant (06/12), non utilisé.
