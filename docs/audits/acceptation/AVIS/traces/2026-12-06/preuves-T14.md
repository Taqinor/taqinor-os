# L5 visites — tour 14 : la liste de photos (06/12/2026)

Tour demandé par Reda après le jugement 4/6 et 5/6 du tour 13. Pile locale privée (`l5vis-*`, écran 127.0.0.1:4061, API 8061), base
refaite à neuf, servant `dev-visites-l5-t14@be2faec83`. Captures Playwright 390×844, compte technicien de revue `rv_t1b`, visite de toiture
de référence (la même que les tours 11 à 13).

## Ce qui change
- Une case en pointillés par photo encore demandée (au moins une sur un emplacement vide) ; la première est le bouton « Ajouter une photo ».
- « Supprimer » quitte la liste : il vit dans la photo ouverte d'un toucher. La confirmation nommée est inchangée.

## Rejeu à l'écran
- Liste : 2 vignettes, 0 bouton « Supprimer la photo » dans la liste, 5 cases vides sur la visite.
- Photo ouverte : 1 bouton « Supprimer la photo » ; la boîte nomme le fichier et l'emplacement (« Supprimer la photo
  « toiture_vue_generale-1.jpg » (Vue générale du toit) ? … elle ne pourra pas être récupérée. ») ; « Garder » : les 2 vignettes restent.
- Non rejoué à l'écran : la suppression confirmée (tenue par `VisiteWizardPage.test.jsx` et la spec `aerr2.spec.js`, réalignée) ; les
  parcours hors ligne (le tour ne touche que la mise en page de la liste).

## AVIS341 — beauté (K8), deux relecteurs neufs et aveugles
| Paire | Relecteur A | Relecteur B |
|---|---|---|
| 1 Ma journée | égalité | égalité |
| 2 Haut de la fiche | moins bien | égalité |
| 3 Prise de photo guidée | préféré | préféré |
| 4 Liste de photos | égalité | préféré |
| 5 Mesures | égalité | égalité |
| 6 Vérifier | préféré | préféré |
| Total | 5/6 | 6/6 |
- Le relecteur A a écrit « 4/6 » puis s'est corrigé lui-même : son tableau compte 5 lignes à égalité ou mieux sur 6.
- Seuil de la tâche (au moins 5 paires sur 6 au niveau) : atteint chez les deux. AVIS341 cochée.
- Défauts relevés, non corrigés dans ce tour : en-tête de la fiche encore haut (relecteur A) ; boutons désactivés peu contrastés au
  soleil ; liste « Il manque encore N éléments » longue et plate ; dans la photo ouverte, « Supprimer » est un texte rouge sans cadre.
