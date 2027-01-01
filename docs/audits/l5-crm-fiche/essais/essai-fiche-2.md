# Essai 2 de la fiche lead — code servi 6e66b0ddd

Joué le 01/01/2027 de 20:20 à 20:51 UTC, directeur anonymisé. Code servi relu à chaque étape : toujours 6e66b0ddd (dernier relevé 20:50:04).
Captures : `essai-fiche-2/` (nom sans `.png` ci-dessous). Les barres grises sont mes caches, pas des défauts.

**Verdict.** La fiche ouverte depuis la liste est proche de la maquette et enregistre bien. Elle n'est pas prête : 3 défauts sur 21 corrigés, 1 corrigé à une cible près, 4 en partie, 13 toujours là. Le plus grave est nouveau : la fenêtre « Signé » affiche une puissance fausse.

## A. Les défauts du premier essai (21 dans `essai-fiche-1.md`, le mandat en annonçait 11)

| n° | Défaut | Résultat | Preuve |
|---|---|---|---|
| 1 | WhatsApp de la barre du pouce sans trace | TOUJOURS LÀ, 2 passages : wa.me s'ouvre, aucune requête, historique 4→4 et 23→23 | `t-wa`, `a-tel2.json` |
| 2 | Clavier qui couvre le champ | CORRIGÉ : adresse directe et depuis la liste, clair et sombre (clavier simulé par la hauteur) | `u-dl-clavier-c` |
| 3 | Puissance périmée après changement de facture | TOUJOURS LÀ, 2 passages : l'ancienne valeur reste 34 à 45 s, même après rechargement, sans rien dire | `b-chiffre-1`, `b-chiffre-3`, `a-bur3.json` |
| 4 | Création sans aucun contact | TOUJOURS LÀ : acceptée (lead 2687), fiche non ouverte, aucun message. 1 passage ici + essai 1 | `n-cree1` |
| 5 | Conflit entre deux personnes | TOUJOURS LÀ, 2 passages : bon bandeau « Garder la mienne / Prendre la sienne », mais le message « Rechargez-le… » et « Réessayer » restent à côté | `n-conflit` |
| 6 | Téléphone, adresse directe : trop peu de place | CORRIGÉ : 546 px de défilement au lieu de 335 (voir toutefois N4) | `f-moyen-390-c` |
| 7 | Barre du pouce | CORRIGÉ | `f-moyen-390-c`, `-s` |
| 8 | Groupes ouverts | PARTIEL : libellés alignés ; restent « 2.00 », « 650000.00 », « 3100.00 », « Forme normalisée : +212… » | `b-pro-c1`, `b-pro-c4`, `b-pro-c6` |
| 9 | Prochaine action et historique en double dans « Origine et suivi » | TOUJOURS LÀ, deux thèmes | `b-pro-c5`, `b-pro-c6`, `b-moyen-s4` |
| 10 | « Énergie 5 sur 5 » et « Il manque… » ensemble | TOUJOURS LÀ, aussi au téléphone (« 5 sur 5 · 1 manque ») | `b-pro-c0`, `u-dl-c0` |
| 11 | Lenteur | PARTIEL : une lecture au lieu de deux, encore 5 à 7,5 s | mesures |
| 12 | Adresse directe, ordinateur : bande vide, étoile seule, bas coupé, pas de « N sur M » | TOUJOURS LÀ, 1440 et 1366, deux thèmes ; trait blanc dur en sombre | `f-moyen-1366-s`, `2-relance-s` |
| 13 | « Puissance, avec batterie » quand le souhait est vide | TOUJOURS LÀ | `b-chiffre-3` |
| 14 | WhatsApp ordinateur : texte d'historique | TOUJOURS LÀ : la ligne est écrite, mais « WhatsApp ouvert — touche « Message d'identité » (cadence contact)… ». 1 passage ici + essai 1 | `n-wa`, `o-dl-1440s` |
| 15 | « Froid » sans motif : bouton gris muet | TOUJOURS LÀ | `b-froid-sans` |
| 16 | Nom vidé | PARTIEL : message clair ; restent « Non enregistré / Réessayer » et un saut de page d'environ 82 px | `3-nom-vide-autre` |
| 17 | Menu des étapes | TOUJOURS LÀ : pastilles au lieu des petites barres, étape courante grisée au lieu de grasse, pas de titre | `b-etape`, `t-etape-c`, `maq-1440-etape` |
| 18 | « à régler par l'administrateur » dit à l'administrateur | TOUJOURS LÀ | `b-pro-c0`, `2-relance-s` |
| 19 | Cibles de moins de 44 px | CORRIGÉ, sauf l'étoile (40×44) | `a-tel2.json` |
| 20 | Boutons orphelins au téléphone | TOUJOURS LÀ : « Tout le détail » et « Devis » seuls sur leur ligne | `u-l-fil-c`, `u-l-devis-c` |
| 21 | Formulaire de création | PARTIEL : libellés alignés ; 7 onglets, pied encore collé au bord | `n-cree0` |

Total : corrigé 2, 6, 7 ; corrigé sauf l'étoile 19 ; partiel 8, 11, 16, 21 ; toujours là 1, 3, 4, 5, 9, 10, 12, 13, 14, 15, 17, 18, 20.

## Défauts nouveaux, du plus gênant au moins gênant

- **N1. Puissance fausse au moment de signer.** La fenêtre « Passer en Signé » affiche « ≈ 12.78 kWc » pour les DEUX options, puis la fête répète 12.78 kWc et « 16.6 t CO₂ ». Le bloc « Conception » de la même fiche dit 5,72 kWc (8 panneaux) sans batterie et 7,15 kWc (10 panneaux) avec. 12,78 correspond aux 18 panneaux des deux options additionnés (déduction, à 710 W). Le nombre s'écrit en plus avec un point. Fenêtre vue 2 fois. `o-sig1`, `o-sig3`, `q-devis-light`, `sig.log`
- **N2. Après signature « Sans batterie », la fiche dit le contraire.** Elle garde « Puissance, avec batterie 7,15 kWc, 10 panneaux » et l'étiquette « retenue » sur « Avec batterie », alors que le devis accepté est sans batterie. Relu 3 fois, sur une seule signature. `o-sig4`, `q-devis-light`, `q-devis-dark`
- **N3. Carte « Relance » illisible en sombre** (« Origine et suivi » ouvert) : carte blanche, texte blanc, contraste 1,18 pour 1. Vu sur 2681 et 2680. À côté, « 1 activité(s) ouverte(s) » est à 2,43. **Capture demandée : `2-relance-s`** ; aussi `b-relance-pro-s`
- **N4. Téléphone : environ 170 px vides sous l'étape**, sur chaque fiche, deux thèmes, adresse directe et depuis la liste. La prochaine action est repoussée d'autant. `f-moyen-390-c`, `u-dl-c0`, `2-devis-tel-s`
- **N5. « Ne plus contacter » s'applique en un clic**, sans confirmation, sans message, sans « Annuler », entre « Arrêter la cadence » et « Archiver » qui, eux, demandent. « Autoriser de nouveau le contact » lève le blocage mais la relance prévue est perdue (« Rien de prévu »). Pendant le blocage, le gros « Appeler » doré reste. 1 passage. `m-6`, `o-npc`, `q-npc`
- **N6. Saisie express.** Le doublon possible est nommé mais sans « Ouvrir » ; après création, rien ne s'ouvre et aucun message. 2 passages. `8-express-doublon`, `8-express-apres`, `n-express`
- **N7. 1366 : « Facture mensuelle » et « 1 975 » se chevauchent**, deux thèmes, adresse directe et depuis la liste ; collés à 1440. `o-dl-1366c`, `o-dl-1366s`, `o-dl-1440s`
- **N8. « Énergie » passe sous « Le reste de la fiche »** en adresse directe ou pendant une saisie : bord coupé, écart de 0, 16 ou 50 px selon le lead. `o-npc`, `q-npc`, `b-chiffre-1`
- **N9. « Tout ouvrir », ordinateur :** deux titres de groupe sur une ligne, puis leurs contenus à la suite en pleine largeur ; on ne sait plus à quel groupe appartient un champ. Environ 9 000 px à faire défiler dans 400. `b-pro-c4`
- **N10. « Envoyer un questionnaire » crée le lien dès l'ouverture**, avant tout clic, et un texte du système prend la place de la « Dernière note ». 1 passage. `m-2`, `m-6`
- **N11. « Fait » et « Sauter » gris sans explication** quand l'action est à venir (2686, 2689). `m-6`, `o-signe0`, `a-fin.json`
- **N12. Détails.** « Chauffe-eau électrique » sur deux lignes (et « Présence en journée » à 1366) ; invite de note coupée « Ctrl + Entrée p » en adresse directe ; en clair, « cliquez pour choisir » à 1,79 et « Forme normalisée » à 2,56. `2-devis-s`, `o-dl-1366c`, `a-bur.json`

## B. Ce que le premier essai n'avait pas joué

- Saisie express : nom seul refusé avec un message clair (bon) ; doublon et suite, voir N6.
- Déplacement en masse et « Annuler » : bon, 2 passages, étapes rendues. Message en double (bandeau et bulle). `10-masse-1`
- 12 lignes à 1366 : bon, 12 entières. `10-1366`
- Pastille de devis en sombre : lisible, « Accepté » vert sur fond vert léger. Dans l'en-tête, « 1 accepté » ou « 1 envoyé » est du texte simple. `a-fin.json`, `2-devis-s`
- Fiche depuis la liste, 1366 et 1440, clair et sombre : bonne, « 6 sur 8 », Échap ramène à la liste avec la recherche gardée. Seul défaut : N7. `o-dl-*`
- Téléphone, sombre et clavier : bon, sauf N4.
- « Signé » sur mon devis d'essai DEV-202701-0003 : l'option est exigée, le devis passe « accepté » et le lead « Signé ». Chiffres faux, N1 et N2.

## C. Fidélité à la maquette, zone par zone

Pas de maquette sombre exploitable : mes deux captures de maquette en sombre sont sorties en clair. Le sombre est jugé sur la lisibilité et la cohérence.

| Zone | 1440 | 1366 | 390 | Sombre |
|---|---|---|---|---|
| Identité | fidèle depuis la liste ; adresse directe non (n° 12) | idem | proche : ligne d'info sur deux lignes, « · » en fin de ligne | bon ; trait blanc en adresse directe |
| Étapes et chiffres | proche ; « Froid » gras au lieu de gris | proche | NON : vide de 170 px, barres dans une carte à part | même constat |
| Menu des étapes | NON (n° 17) | non comparé | NON (n° 17) | non comparé |
| Prochaine action | proche ; 2e rangée à 44 px au lieu d'environ 32 | proche | fidèle | bon |
| Fil du lead | proche ; un « ? » en plus | proche | « Tout le détail » orphelin | bon |
| Énergie | proche ; libellés serrés | NON : chevauchement (N7) | proche ; compte à droite au lieu d'à côté du nom | même constat |
| Reste de la fiche, fermé | proche ; écart variable (N8) | proche | proche ; ordre des groupes différent | bon |
| Reste de la fiche, ouvert | NON (n° 8, 9, N9) | non comparé | partiel (n° 20) | NON : carte « Relance » (N3) |
| Barre du pouce | sans objet | sans objet | fidèle ; en adresse directe la barre de l'ERP s'ajoute dessous | bon |

Maquette : `maq-1440`, `maq-1366`, `maq-390`, `maq-1440-etape`. Autres écarts : menu de l'ERP au lieu du rail, croix au lieu de « ← ».

## D. Menu « ⋯ » : s'ouvre sans erreur, 9 entrées

- Appeler : bon, fenêtre d'appel et script. `m-0`
- Demander à l'assistant : « L'assistant n'est pas disponible pour l'instant », plus deux bulles « Une erreur est survenue. » `m-1` (voir « à vérifier »)
- Envoyer un questionnaire : s'ouvre, N10.
- Convertir en client : fenêtre à trois choix ; non confirmée.
- Relancer la cadence : bon, « Cadence relancée. »
- Arrêter la cadence : motif exigé, puis « Cadence arrêtée. » Une action « Rappeler… » reste prévue. `o-arret2`
- Ne plus contacter / Autoriser de nouveau : fonctionne, N5.
- Archiver : bon, confirmation, retour à la liste, « Annuler » proposé. `o-arch`
- Raccourcis clavier : case à cocher, cochée au départ, décochée au clic ; l'effet sur les raccourcis n'a pas été essayé.

## Bon, à ne pas casser
Enregistrement (« Modifié » en 9 ms, enregistré en 0,6 s, gardé au rechargement) ; aucune erreur serveur sur 18 ouvertures ; fiche depuis la liste ; panneau de prochaine action ; barre du pouce ; « Garder la mienne » ; confirmation et « Annuler » de l'archivage.

## Dépend d'un autre lot
- Serveur, lot 3 : 5 à 7,5 s pour ouvrir la fiche ; 27 à 40 s avant les compteurs de la liste ; délai de recalcul du n° 3.
- Liste, lot 2 : les lignes en retard montrent « 3 j » sans repère rouge devant.

## À vérifier (non prouvé)
- Assistant : 404 sur `/api/fastapi/…`, peut-être seulement absent de l'instance d'essai.
- `POST reporting/problemes-client/` part au chargement de la liste ; contenu non lu.
- Après signature, le fil écrit « Devis envoyé · automatique » pour un devis que je n'ai pas envoyé ; règle voulue ou non, je ne sais pas.

## Non joué
Vrai téléphone et vrai clavier ; « Convertir en client » confirmé ; second passage de N5, N10 et de la signature ; effet des raccourcis clavier ; « Signé » au téléphone ; autres rôles que le directeur ; menu des étapes et groupes ouverts comparés à la maquette à 1366.

## Leads d'essai laissés en place
- 2679, 2681 : étape rendue à « Nouveau » ; lignes d'historique en plus.
- 2680 : adresse « Ma valeur 2 » et type de toiture `tole_metal` (était `terrasse_beton`), laissés par mes essais.
- 2686 : lien de questionnaire créé, contact de nouveau autorisé, plus d'action prévue. 2687 : sans contact. 2688 : cadence arrêtée, archivé.
- 2689 : devis d'essai DEV-202701-0003 accepté, client d'essai 568 créé. Le lead 2560 (existant) a été ouvert en lecture seule.
- Aucun message envoyé (wa.me intercepté).
