# L5 visites — tour 15 : quatre défauts restants du jugement de beauté (06/12/2026)

Pile locale privée (`l5vis-*`, écran 127.0.0.1:4061, API 8061), base refaite à neuf, servant `dev-visites-l5-t15@b2780b495`. Captures
Playwright 390×844, compte technicien de revue `rv_t1b`, visite de toiture de référence (la même qu'aux tours 11 à 14). Aucune tâche
cochée par ce tour : ce sont les défauts relevés par les relecteurs du tour 14, sans nouveau jugement de relecteurs.

| Défaut | Mesuré à l'écran | Verdict |
|---|---|---|
| Haut de la fiche trop haut | Carte d'en-tête 130 px ; sections sur 2 rangées (110 px) au lieu de 3 ; bas des sections à 458 px contre 534 px au tour 14 (76 px gagnés) ; les deux vignettes du premier emplacement sont visibles sans défiler ; aucun débordement horizontal | PASS |
| Boutons désactivés peu lisibles | « Terminer sans qualification » : opacité 1, fond `rgb(238, 241, 248)`, texte `rgb(67, 76, 112)`, bord en pointillés ; idem « Annuler le dernier » dans la photo ouverte | PASS |
| « Il manque encore 19 éléments » sans regroupement | 4 groupes dans l'ordre de la visite : Toiture 7, Tableau électrique 4, Emplacement onduleur 7, Général 1 ; raccourcis client absents de l'en-tête sur « Vérifier » | PASS |
| « Supprimer » en texte nu | Bouton encadré `1px solid rgb(179, 64, 42)`, corbeille, 48 px de haut | PASS |

- Tests : `frontend/src/pages/visites/VisiteWizardPage.test.jsx` (groupe par section, raccourcis effacés sur « Vérifier ») — 284 tests du dossier visites verts.
- Non rejoué sur cette version : les parcours hors ligne, la suppression confirmée à l'écran (tenue par les tests), un vrai téléphone au soleil.
- Les onglets de section passent à 12 px (taille déjà présente sur l'écran) pour tenir sur trois colonnes.
