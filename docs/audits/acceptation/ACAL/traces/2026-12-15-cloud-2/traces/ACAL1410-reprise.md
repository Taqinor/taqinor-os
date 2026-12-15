# ACAL1410 — reprise : fermer un contour fait disparaître le champ d'adresse (à chaud)
- Pile 2, 1440 × 900, Guidé, étape Toit. Objet : calepinage 31 (lead 31, sans contour, fabriqué par l'API, ville Marrakech).
- Script : e2e/acceptation/zzPR-1410.spec.js ; JSON : ACAL1410r.json
## Geste joué
- Sans recharger : 4 clics de coin sur la carte (y ≥ 300 px pour ne pas tomber sous la barre d'adresse ; première tentative à y=120 ratée, clics absorbés par la barre : cal 30, rejouée sur 31), puis double-clic sur le dernier coin.
- AVANT (JSON `avant`) : #rp9-search display flex 832 × 44, champ 720,9 × 44, data-sans-toit="1", bulle « Localisez le toit : tapez l'adresse… ». Pendant le tracé (pt3, pt4) : toujours flex, sans-toit « 1 », bulle « coin, double-clic pour fermer le contour ».
- APRÈS fermeture (JSON `apres`, capture ACAL1410r_3_contour_ferme.png ouverte) : #rp9-search display none, 0 × 0, champ 0 × 0, data-sans-toit absent ; bulle « coin pour le déplacer. Double-cliquez un bord pour ajouter un point. » ; URL inchangée (/calepinage/31?onglet=pente), pas de rechargement. La barre d'adresse n'est plus à l'écran : clause « le champ disparaît » VUE.
## Écarts vus
- Capture 3 : bandeau « Surface du toit refusée — le tracé dépasse 10 hectares : ses points ne sont pas des… » : texte en très gros, tronqué des deux côtés et sortant du cadre (déborde sous le panneau de droite). Cause : carte de repli au niveau Maroc, tracé géant (« 336765890508,7 m² » affiché dans la bulle « Aucun module »). Artefact probable de l'environnement (pas de zoom/tuiles) ; la mise en page du bandeau débordant reste à regarder : À VÉRIFIER avec un tracé réel normal.
## Non joué
- Centrage de la carte après « Localiser » : POSTE (géocodage fermé).
## Console
- Trois 403 (ressources externes). Rien d'autre.
