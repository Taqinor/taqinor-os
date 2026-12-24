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

## 3. Faux échec quand une écriture dépasse le délai mais a réussi

Prémisse corrigée : l'étape Électrique ne relisait PAS non plus (prouvé par ses tests rouges). Inventaire
des écritures de l'atelier par recherche des appels (exhaustivité non garantie), puis première vague,
un commit par famille, rouge puis vert, toutes par `delaiReseau.js` :

| Famille | Commit |
|---|---|
| cartes de l'étape Électrique (écritures à jeton) | `24d9a645c0` |
| sections du document (horizon, allées, pente, photo, relevé, surfaces) | `4e7fc60fba` |
| pertes | `ca3ac1f72c` |
| pose réelle (disait « Saisie refusée ») | `131f485980` |
| renommage de la fiche | `02c64cabf5` |

EXÉCUTÉ : calepinage + page, 142 fichiers / 4 557 tests verts ; gardes vertes. Réponses simulées
seulement : ni vrai serveur ni navigateur.

Une contre-relecture a ensuite PROUVÉ six défauts de ces corrections (correction en cours) : adoption du
jeton d'un document qu'un collègue a modifié entre-temps (écrasement possible au prochain enregistrement
complet) ; faux succès sur la référence d'un poste de pertes ; faux échec systématique sur l'affectation
manuelle des chaînes et sur un poste de pertes mensuel (le serveur complète ce qu'il range) ; message
flottant « la réponse n'est pas arrivée » à côté d'un succès retrouvé ; échec affirmé alors qu'il est inconnu.

Seconde vague en cours : étape Électrique (choix et dérogations), variante / renvoi réseau / mise à jour du
devis dans la page, retrait d'un pan et version de la pose réelle, production, archiver / restaurer /
dupliquer. Restent hors vagues (sans relecture) : réglages, bibliothèque, variantes comparées, documents
et dossiers réglementaires, imports de plan et de photo, pompage, et `useSaisiesElectriques` (autre lane).

## 4. Saut de page au chargement de l'atelier (`3ccd69da5d`)

REPRODUIT par Playwright, en mode Expert seulement : recharger à l'adresse d'une étape faisait défiler le
rail jusqu'au panneau (12 618 px à l'ordinateur ; à la tablette, la carte sortait de la vue). Cause :
`atelier/Rail.jsx` amenait le panneau dans la vue au montage. Corrigé : au chargement à l'adresse d'une
étape, rien ne défile. EXÉCUTÉ : 3 tests rouges puis 147 verts ; mesure refaite après reconstruction : 0 px.
En Guidé, aucun défilement mesuré (ordinateur, tablette, téléphone).

Non corrigés, à décider :
- téléphone en Expert : le centre descend seul de 413 à 564 px quelques secondes après le chargement, y
  compris dossier vide — c'est le défilement voulu vers la carte (lot 67, avec ses tests). Pistes : ne pas
  défiler sur un dossier sans toit, annuler dès que l'utilisateur a touché la page ;
- une adresse sur un onglet non premier défile toujours vers lui, au rechargement aussi (voulu).
