# Bloc « Prochaine action » : ce que la fiche du lead peut reprendre (L5S-210)

Composant : `frontend/src/features/crm/relances/ProchaineAction.jsx` (export par défaut).
Styles : `frontend/src/styles/lead/46-suivi.css` (classes `cs-action…`). Il porte lui-même la classe `crm-jetons`,
donc il se pose dans n'importe quel écran. Il n'appelle aucune route et ne calcule rien.

| Propriété | Forme | Absente |
|---|---|---|
| `titre` | texte ou élément ; l'appelant y écrit le nom du client dans un `bdi` | « Rien de prévu » |
| `raison` | texte | rien |
| `numero` | `{ affiche, tel, aCorriger }` | rien |
| `retard` | `{ jours, texte, signe }` | rien |
| `gestePrincipal` | `{ code, libelle, icone, onClick, href, occupe, dore }` | rien |
| `gestesSecondaires` | `[{ code, libelle, suite, onClick, href, inactif }]`, six au plus | rien |
| `nePlusContacter` | vrai : aucun geste d'appel ni de message, numéro sans lien | faux |
| `chargement` | vrai : garde la hauteur du bloc plein | faux |
| `surtitre`, `niveauTitre`, `refus` | texte, niveau du titre, phrase du refus | valeurs par défaut du composant |
| `children` | remplace les gestes (l'issue d'un appel) | gestes normaux |

Un geste sans `onClick` ni `href` n'est pas dessiné : aucun faux bouton.

Mesures (Chromium, 01/01/2027, données inventées, bloc seul, largeur × hauteur en pixels) :

| État | Écran 1440 (400 de large) | Écran 390 (358 de large) |
|---|---|---|
| Trois gestes secondaires | 310 | 314 |
| Six gestes secondaires | 362 | 366 |
| Six gestes, nom arabe long | 362 | 394 |
| Sans geste | 110 | 110 |
| Chargement | 310 | 314 |

Aucun débordement de côté dans ces cas. Preuves : `ProchaineAction.test.jsx` (L5S-208, L5S-209).
