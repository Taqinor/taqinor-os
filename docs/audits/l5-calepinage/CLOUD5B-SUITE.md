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

## Suite du 24/12

**Point 1** — la base porte désormais la correction faite ailleurs (`f778bdb634`, même cause, même remède) :
la base est refusionnée et sa version du parcours ACAL2038 est gardée telle quelle (aucune différence avec
la base sur ces lignes). Rien d'AUTRE n'a été trouvé sur ce parcours : aucun défaut du produit. Seul reste
de cette branche dans le fichier : la même course dans ACAL1641 (l. 1131-1134, un retrait seul), rouge
reproduit sous charge par Playwright, vert après.

**Point 3, suite** — seconde vague (réponses simulées, pas de vrai serveur) : étape Électrique, choix du
nombre d'onduleurs et dérogation (`d321bc2639`) ; dans la page, variante, renvoi après panne et mise à jour
du devis (`73d96c8ba1`, le renvoi d'une variante écrivait le calepinage principal) ; pose réelle, retrait
et version (`7c425efc6f`) ; simulation et reprise du matériel (`80677d436f`) ; fiche : archiver, restaurer,
modèle (`8dc725a98f` ; « dupliquer » ne relit ni ne renvoie, l'écran invite à vérifier la liste).

Les six constats de la contre-relecture sont corrigés, rouge puis vert : jeton adopté seulement si le reste
du document est celui lu (`5dbaa73005`) ; référence d'un poste de pertes comparée (`2db3ede299`) ;
affectation manuelle des chaînes retrouvée (`ea6c53b8a7`) ; poste mensuel retrouvé (`c5186c823a`) ; plus de
message flottant à côté d'un succès retrouvé (`bcbf41eb6b`) ; « non confirmé » au lieu d'un échec affirmé
(`07e8467245`) ; plus : horizon « Vérification… » (`d818993442`), écriture électrique retrouvée notée même
si l'écran n'a pas pu se relire (`8a2b80e056`).

Restes : `PanneauAllees` garde toujours l'ancien jeton après une réponse retrouvée et demande de recharger ;
« Appliquer la cote » du relevé n'est pas relu ; une simulation lancée à la main et encore en file n'est pas
visible dans le résultat servi (côté serveur) : l'écran dit « non confirmé » ; les familles listées plus
haut comme hors vagues ; `useSaisiesElectriques` (autre lane) ; vu au passage, non corrigé : la fiche d'un
calepinage déjà archivé s'ouvre sans son bandeau (lecture du code).

**Point 4, suite** — téléphone en Expert : un geste de l'utilisateur annule le défilement tardif vers la
carte (`b430c58da1`) ; aucun défilement sur un dossier sans toit tracé (`89f8230f98`). MESURÉ par
Playwright (390 × 844) : dossier vide 413 → 0 px ; avec toit sans geste 413 → 413 (voulu) ; avec toit et
geste avant 413 → 0. Ce second garde-fou lisait le document au montage et cassait quatre tests de la page :
corrigé (`3106a3ce61`), le document n'est lu que si le défilement allait partir, jamais avant l'hydratation.

**Contrôles sur la tête** : page + calepinage + API, 146 fichiers / 4 793 tests verts ; lint propre sur
calepinage, pages ventes, API et e2e ; gardes de forme, de placement, d'erreurs d'écran et de contrats
d'API vertes. Non relancés : suite frontend entière, `apps/web`, parcours e2e autres que ceux cités, CI.
