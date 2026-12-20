# Calepinage L5 — ce qui reste ouvert à l'arrêt de la campagne (lot 68, session cloud)

Rien n'est coché par cette session. Branches poussées sans PR : lot62/preuves-documents, lot64/documents-corrections,
lot64/documents-corrections-2, lot65/images-defauts, lot66/fidelite, lot67/fidelite (cette branche, reprise en lot68/cloture-cloud).

## Décision à prendre
- Colonne de l'étape Documents : 700 px aujourd'hui (cartes 262 px, cartes 4-5 sous la ligne de flottaison : ACAL1307 c9 et ACAL1834
  restent PROCHE). 580 / 320 / 386 rend rouge « Rejeu 20 » (calepinage-parcours.spec.js:868) : la liste « Prêt à envoyer ? » demande
  598 px pour 512 disponibles. Garder 700 px, ou raccourcir la liste ou le pied pour passer à 580 px.

## Fidélité (lot 67, toutes PROCHE)
- ACAL1836 : photo gardée hors ligne sans vignette (TuilesPhotos.jsx l.50) + 5 mineurs ; préremplissage des cotes non jugé (banc).
- ACAL1837 / ACAL1838 : mention « Les montants figurent dans le devis » absente sans kWh servi ; piste du soleil 23 px trop haute ;
  carte de production non jugée (banc sans simulation ni devis lié).
- ACAL1307 c9 / ACAL1726 / ACAL1834 : écarts liés à la colonne ci-dessus ; « Le devis portera » (~110 px) absent de la maquette.
- WebKit (Safari iOS) jamais joué depuis ce conteneur (non installable).

## Défauts côté serveur, relevés sans correction (backend interdit à cette session)
- ACAL1721 c2b : la liste des sorties ne dit pas si le DXF porte les chaînes (views/sorties.py:149-151 ; chaînes absentes pour les
  modules sans emprise, services/export_dxf.py:178-179) — la carte promet la chaîne avant enregistrement.
- L66R-G1-02 : onduleur et chaînes changent sans geste après enregistrement (5 kW 2×6 → 10 kW 1×12), deux DXF différents.
- L66R-G2-01 : pertes de la société incomplètes ⇒ deux productions au client (13 394 au devis, 14 187,8 au rapport), contre D-ACAL-86.
- Mention « Deux chiffres… brouillon » avec un écart de 0,0 % (calepinage/services/ecart_devis.py:87).
- « données PVGIS » écrit quand la météo est une série importée (quote_engine/etude_restitution.py:190, i18n_labels.py:1986).
- « Ce qui manque encore » : doublons servis (calepinage/services/parcours_guide.py:311).
- Mots en majuscules servis : troncons.py:284 « PAS de chute calculable » et la liste (≈15 messages visibles) relevée au lot 67.
- Citations anglaises des réglages sans valeur publiée : profil_depart.json:202/247/287.

## Hors périmètre de cette session (fichiers interdits)
- Infobulle de module « câblage à refaire… » en minuscule : apps/web/src/scripts/roofPro11/shadingUi.ts:1430-1431
  (teteInfoBulleModule l.675-680 ne met pas la majuscule).
- « Montrer au client » au téléphone : la maison n'occupe que ~18 % de la vue ; limite dans roofPro11/cadrageToit.ts (PART_VOLUME_MAX).
- Devis nommé quatre fois sur l'étape Documents : BoutonDevis.jsx.
- En-tête commun : un titre de calepinage long peut encore déborder si l'écart minimum n'est pas tenu partout (vérifié à 1024/1280/1440).

## Petits constats ouverts (S3)
- ACAL1272 : au téléphone en Expert, après la 1re touche, la consigne descend sur la zone de tracé et masque à moitié le 2e coin.
- ACAL890 c5 : la spec de performance ne voit pas un pointermove lent (Event Timing ne rapporte pas les pointermove) ; il faudrait
  chronométrer le glissé dans la spec.
- Liste des calepinages : la date du pied est coupée (…) sur les cartes qui portent « N points à régler ».
- Champ « Largeur » du relevé : double anneau de focus ; « Terminer le tracé » chevauche la pile du zoom.
