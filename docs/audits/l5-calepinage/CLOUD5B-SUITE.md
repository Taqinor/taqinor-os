# Cloud 5b — suite (branche `lot69/cloud5b-suite`, depuis `lot69/base-73b` à `b8fbad3093`)

Ni PR, ni fusion, ni déploiement, ni accès à la production. Rien de coché.

## 1. Parcours e2e ACAL2038 rouge — c'est le TEST, le produit a raison (`8afb5a8b9d`)

- EXÉCUTÉ (Playwright réel sur une pile locale, build de `b8fbad3093`) : « Retirer un panneau » passe de
  12 à 11 panneaux et le bouton « Enregistrer le calepinage » apparaît ; « Ajouter un panneau » revient à 12,
  à la même place, et le bouton s'efface en une seconde environ : la scène est redevenue celle enregistrée
  (seule la date de calcul de l'ensoleillement diffère). Un geste réel lève donc bien « à enregistrer ».
- EXÉCUTÉ (build de chaque côté) : le commit à l'origine est `1dc1b69e17` (« une pose enregistrée se rouvre
  telle quelle »). Avant lui la réouverture re-pavait, le panneau rajouté tombait ailleurs et le bouton
  restait : le test était vert par accident. Depuis, il ne passait que si son clic précédait le relevé d'état.
- Correction : le test obtient sa pose de référence par un seul vrai retrait, sans rajout. Aucune assertion
  ni aucun délai changés ; ce qu'il prouve est intact (second « Enregistrer » pendant un envoi en vol, rejoué
  avec la dernière pose, une version par écriture).
- EXÉCUTÉ : rouge d'origine reproduit sous charge processeur (`locator.click: Timeout 15000ms`, l. 1316) ;
  après : vert au repos et sous charge.
- Même course dans ACAL1641 du même fichier, même correction, commit séparé `02876f2aaf` (rouge reproduit
  sous charge, vert après). À écarter si non voulu.
- Non vérifié : le reste du fichier de parcours et la CI. Le navigateur local n'est pas la version épinglée.

## 2. « Recommencer depuis le tracé client » en lecture seule (`e1f06cf664`)

Un seul bouton (React, `atelier/NoteCalepinageAuto.jsx`) ; l'outil n'en a pas et son geste refuse déjà en
lecture seule. Le bouton est désactivé, sa raison se lit (même source que la coque). EXÉCUTÉ : test rouge
puis vert, page et atelier 1 820 tests verts, gardes vertes. Non vu dans un navigateur.
