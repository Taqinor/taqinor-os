# Audit de preuve, tâches ÉCRAN du suivi commercial, PR 1826

Tête jugée : 0c3f0d6ff2ca5b63f7cc3cb0b4d6ba23a86c0687 (branche `suivi/groupe7-pr`, copie de travail propre avant et après).
Règle : PROUVÉ seulement si tout le « Fini quand » est prouvé. Le corps de chaque test cité a été lu.

Jugements d'écran : J1 = JUGEMENT-ECRAN-1826-3f5b39a5.md, J2 = JUGEMENT-ECRAN-1826-f4c4b556.md, G5 = JUGEMENT-ECRAN-G5-d979a1c4.md,
G7a = JUGEMENT-ECRAN-G7-0a7ab8a7.md, G7b = JUGEMENT-ECRAN-G7-e1a5b1cf.md.

Abréviations, sous `frontend/src/` : R = `features/crm/relances/`, P = `pages/crm/`.
FILE = P/RelancesDuJourWidget.file.test.jsx, GL = R/gestesLigne.test.jsx, LS = R/LigneSuivi.test.jsx, CS = R/ColonneSuivi.test.jsx,
CE = P/CockpitEquipePage.test.jsx, SC = P/SuiviCoque.test.jsx, COQ = R/coque/CoqueSuivi.test.jsx, PSA = R/PanneauScriptAppel.test.jsx,
TMD = R/ToucheMessageDialog.test.jsx, PA = R/ProchaineAction.test.jsx, PAL = P/PlacementAnciensLeadsCard.test.jsx.

## PROUVÉ (31)

| Tâche | Test dont le corps a été lu | Écran |
|---|---|---|
| 137 | FILE « L5S-137 au retour sur l'onglet, la file ne change qu'au clic » ; « C3 Afficher » | J2 à 390, arrivée simulée |
| 143 | GL « L5S-143 message ouvert depuis l'ERP : un clic, un seul appel d'API » ; « message jamais ouvert : exige la case » | non exigé |
| 146 | FILE « cinq gestes, puis cinq annulations dans l'ordre inverse » ; « le bandeau flotte 16 px » | G7a D1, G7b E3 |
| 147 | FILE « recharger la page puis annuler marche » ; « raison sans bouton » | G7a D1 : annulé par « Fait aujourd'hui » à 1440, serveur 200. Réserve : rechargement puis annulation prouvé par le test, non décrit à l'écran |
| 148 | FILE « trois lignes en échec » ; « un geste reçu sans réponse n'est jamais renvoyé » | non exigé |
| 149 | FILE « Passer : zéro appel d'API » ; « Noter : les comptes ne bougent pas » | non exigé |
| 150 | GL it.each vendredi, veille de férié, lundi | non exigé |
| 151 | GL « Reporter et À rappeler le : même date et même heure » ; « Mettre en veille reste offerte » | non exigé |
| 153 | PSA « L5S-153 forme courte » | J2 point 5 |
| 156 | PSA « cinq réponses, cinq coches » ; « une réponse en échec garde le choix » | J2 point 5 |
| 157 | LS « page rechargée : la question est là ; la fermer n'écrit rien » ; FILE L5S-157 | non exigé |
| 158 | FILE it.each croix et Retour | J1 |
| 159 | FILE « un geste dans la fiche change SA ligne seule » | J1 |
| 162 | CS « les six sorts font le total annoncé » | G7a : 0+0+0+0+33+636 = 669 |
| 169 | CE it.each « aucune équipe, rôle admin, responsable, normal » | non exigé |
| 170 | CE « trois fiches cochées sur dix : le corps porte ces trois numéros » ; « un refus se lit sous Confier à » | J1, une fiche confiée |
| 171 | CE « compte fermé qui porte des fiches » ; « comptes servis par le serveur » | G7b, simulé |
| 172 | CE « quatre gestes » ; « des dates fausses » | J1 |
| 175 | TMD « texte absent dans la langue du client » ; « un lead darija dont la clé n'a pas de darija » ; « texte présent : aucun avertissement » (sur les exemples du contrat ; le texte montré est celui servi) | non exigé |
| 179 | FILE, cinq tests « L5S-179 » | J1 à 1440 |
| 180 | `test/a11y.test.jsx` « a11y (L5S-180) » ; FILE « un geste : une seule annonce » | non exigé |
| 212 | LS « L5S-212 » (deux dispositions) | G5, G7b E4 |
| 279 | CE, quatre tests « L5S-279 » | G7a |
| 280 | preuve par captures | G7a |
| 281 | COQ « chaque zone qui défile retient ses enfants absolus » | G5 |
| 282 | LS « Reporter puis Annuler : le focus revient » | G5 aux trois largeurs |
| 283 | R/traitFile.test.mjs « L5S-283 aucun texte en text-warning ni en text-primary » ; COQ « L5S-283 ligne ouverte » | G5 : 4,96 / 5,51 / 4,83 (équipe simulée) ; J1 régression : 4,71 ou plus hors boutons inactifs |
| 284 | LS « lexique : Sauter » | G5 |
| 285 | CS « la rangée qui dépasse le dit du bon côté » | G5 |
| 291 | GL « L5S-291 … à l'heure, puis en vieux retard » | G5 |
| 294 | COQ « L5S-294 étroite : la tête de la file est resserrée » | G5 : 314 et 262 px |


## EN PARTIE

| Tâche | Prouvé | Manque |
|---|---|---|
| 134 | CS « L5S-134 passer de 1279 à 1280 px garde la ligne et la saisie » ; G5 : 314 et 262 px à 390 | première ligne sous 320 px à 1440 x 900 et à 1279, jamais mesurée dans la page |
| 135 | FILE L5S-135, CS comptes ; J1 PROUVÉ À L'ÉCRAN | pastille choisie visible au téléphone et ordre identique après relecture : aucun test, aucun fait écrit dans J1 |
| 136 | CrmCockpit.test « 393 étapes : 50 puis 100 » | médiane de trois mesures sous 1,5 s sur l'ERP, absente de la PR |
| 138 | G5 : lignes de 60 px, 9 entières à 1440 | 1280, 1366 et 1920 non mesurés ; couleurs et fonds non montrés |
| 139 | GL canal x ancienneté, étiquettes, nom lu | colonnes alignées d'une ligne à l'autre : aucune mesure à l'écran |
| 140 | LS numéro groupé, Copier, montant absent | ligne dépliée (numéro, Copier) jamais jugée sur l'ERP |
| 142 | LS même corps, FILE deux gestes | « Ouvrir le WhatsApp prêt » jamais joué : « aucun bouton WhatsApp touché » |
| 144 | LS L5S-144, 8 tests | ERP : seul « Client joint » joué ; J2 D3 : suite promise différente de la suite posée |
| 145 | FILE L5S-145 | aucun jugement sur l'ERP |
| 152 | GL L5S-152 | note relue sur la ligne au jour reporté, non vue sur l'ERP |
| 154 | PSA « L5S-154 » ; J2 : réponses et forme gardées | note gardée au changement de forme : ni test ni écran ; panneau de la fiche (IdentityRail) non vérifié |
| 155 | LS « L5S-155 » ; J2 à 390 | zéro défilement pour composer ou noter, script entier, non mesuré à 1440 |
| 160 | CS et COQ « L5S-160 » | la tâche demande trois nombres, la pièce en porte deux ; ligne unique de haut en étroit non mesurée |
| 161 | CS « L5S-161 » ; CS « une barre par personne » ; G7a | ligne marquée et défilement gardés, même hauteur dans les quatre cartes : ni test ni mesure |
| 163 | CS « chaque ligne de chaque liste montrée porte au moins un geste » ; J1, J2 | un geste jusqu'à l'API n'est pas prouvé pour chaque liste ; « aucun nombre qui ne s'ouvre pas » prouvé pour les six sorts et les barres seulement |
| 164 | tests des périodes verts | colonnes vues seulement en simulé (G7b) |
| 165 | CS « L5S-165 » ; J2 PROUVÉ À L'ÉCRAN | personne manquante : le bouton est désactivé (`NoterConfier.jsx` ligne 135), rien n'est écrit sous le champ |
| 166 | CS « Reprendre envoie le canal reprise » ; J2 point 1 | « 0 raison vide affichée » : aucun test ; `DetailControle.jsx` ligne 120 rend `l.raison ?? ''` |
| 167 | PAL L5S-167 ; J1 : 0 POST | lignes affichées = compte de la carte : J1 voit 30 lignes pour 225 |
| 168 | tests CE | liste « geste et nombre de l'ancien bloc » absente du texte de la PR ; test de l'ancien lien introuvable |
| 173 | SC L5S-173/174, FILE « file vide, puis relecture en échec » | trois états vides non jugés sur l'ERP ; seul « Réessayer » vu |
| 174 | SC L5S-173/174 | 0 px de décalage jamais mesuré |
| 176 | tests verts | « quatre lignes visibles, file en haut » non mesuré |
| 177 | `frontend/e2e/mobile.spec.js` « L5S-177 », vert en CI | sort sans rien vérifier si aucune ligne ; réponses, appel et bandeau non couverts ; J1 : croix de 24 px, liens à 0 px |
| 178 | LS | feuille entière dans 390 x 844 sans défiler : non mesuré |
| 181 | CrmCockpit.test L5S-181, jetons | capture en noir et blanc, compte sur chaque écran |
| 182 | jetons-crm.test.mjs | J2 D1 : refus de « Classer » à 2,84 en sombre |
| 183 | lexique.ecrans.test.jsx | phrases tolérées qui disent encore « touche » |
| 184 | SC « trois écrans, trois titres justes » | aucun identifiant affiché : J1 lit « anon_admin » ; `CompteSuivi.jsx` affiche `username` ; aucun test |
| 185 | `E2E_HOOKS.md` section L5S-185 : 27 lignes, aucune sans réponse | ne compare que le widget et la ligne ; les filtres de l'ancienne page `/crm/relances` manquent (statut, responsable, « 7 derniers jours », « Tout afficher ») |
| 187 | FILE, trois tests ; J2 point 4 à 1440 | « annuler ramène l'étape d'avant » : bouton vu, jamais cliqué, aucun test |
| 208 | PA, un test par propriété absente | nom arabe et six gestes à 400 et 358 px « non jugé » (G5) |
| 211 | SC « L5S-211 », module.config.test ; G5 F5 et Retour à 1440 | 0 défilement de côté non mesuré à 1280 ni à 1920 |
| 213 | jetons (trois paliers, or différent du rouge) | captures sombres côte à côte |
| 286 | COQ « L5S-286 » | jugement point par point contre la maquette aux trois largeurs |
| 288 | traitFile, jetons | J2 D1 : 2,84 en sombre ; exception dans la garde des couleurs |
| 292 | LS « L5S-292 la ligne et Prochaine action disent le même retard » ; G7b CORRIGÉ | le test part d'une étape écrite à la main (`LigneSuivi.test.jsx` ligne 18), pas d'une réponse du contrat |
| 293 | LS « l'étape de la fiche se lit quand elle est servie » | montant servi, ni testé ni montré (attend 072) |

## NON PROUVÉ

- 232 : la liste des textes tolérés doit être vide ; `R/lexique.ecrans.test.jsx` garde CONSIGNES_EPINGLEES (2), PRECISIONS_EPINGLEES (2), DU_DOCUMENT_SOURCE (3).

## Contrôles exécutés

- `node --test` jetons-crm, traitFile, e2eHooks : 24 réussis, 0 échec.
- `npx vitest run` ColonneSuivi + ToucheMessageDialog + LigneSuivi : 145 réussis.
- FILE « C3 » : échec local à 5808 ms dans la suite complète, réussi seul (test isolé, 4,81 s de tests). Cause probable, non vérifiée : délai de 5 s sur un poste chargé. CI verte.
- La suite complète relances + pages/crm + a11y a été coupée à 110 s : pas de total final.
- CI de la PR à ma dernière lecture : tout vert lu, sauf `backend-tests-shard (3)` en attente.

## Non couvert

- Aucun geste rejoué sur l'ERP d'essai : les preuves d'écran viennent des cinq jugements, captures non rouvertes.
- Non touchées par la branche, à ne pas cocher : 072, 186, 188, 209, 210, 124, 125, 130, 250, 251, 287.
