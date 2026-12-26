# Lot 2 : relecture neuve des planches changées, puis contre-vérification


Lu sur c04a8c9c87. Rendu dans Chromium, API interceptée (échantillons ou bouchons du banc), 1440 × 900 et 390 × 844 ; TelReception, TelNumero et les états de TelComptage aussi en 360 × 740. Écarts mesurés texte par texte, seuil 2 px.
Non essayé : vrai serveur, vraie caméra, 360 px sur les autres planches téléphone.
Le banc versionné ne rend plus Numero ni TelNumero comme la maquette (voir « Banc ») : ces deux planches sont jugées avec une copie corrigée du banc.

## Reception : PROCHE
Lu sur c04a8c9c87.
- Boutons de choix des abîmés. Planche : marge intérieure 16 px. Réel : 14 px, donc décalage cumulé vers la gauche, de 3 px (« Repartis ») à 15 px (« À décider »). Les deux champs de nombre sont environ 17 px trop à gauche (554 et 762 au lieu de 571 et 779) ; « Autre chose est arrivé » 3 px plus bas. Correction : `82-reception-l5.css:46`, `.rec-choix button`, `padding: 0 16px`, puis remesurer les champs.
- Accepté : « Livraisons » pour « Achats » (magasinier), « sur son téléphone » absent.

## Numero : FIDÈLE
Lu sur c04a8c9c87. Aucun décalage de plus de 2 px. Frise complète avec ses deux liens. Vignette de l'étiquette : à droite de sa ligne, environ 62 × 42, non coupée, rien déplacé.
- Non servi, accepté : « Enregistrée chez le fabricant ? », « Photo de l'étiquette : aucune », « rendu le 11 déc. ».

## Demarrage : FIDÈLE
Lu sur c04a8c9c87. Aucun décalage. Accepté : « exemple du premier jour » absent, « ligne 5 » pour « ligne 40 ».

## Achats : FIDÈLE
Lu sur c04a8c9c87. Aucun décalage. Accepté : carte Retours au lieu de Réclamations (non servi).

## Main : FIDÈLE
Lu sur c04a8c9c87. Non servi, accepté : « Omar reçoit. », « Omar s'en occupe. ».

## Mouvements : FIDÈLE
Lu sur c04a8c9c87. Non servi, accepté : « Voir le bon de pose ». Unités « panneaux » et « connecteurs » 3,4 px à gauche sur une ligne.
- « Commencé par Omar sur son téléphone » est écrit en dur (`mouvements/Charger.jsx:131`). Conforme à la planche, mais `a_charger` ne sert que `commence_par`, pas l'appareil ; la même mention a été retirée de Réception pour cette raison. Correction : retirer « sur son téléphone », ou l'assumer.

## Inventaire : FIDÈLE
Lu sur c04a8c9c87. Aucun décalage sur la planche. Confirmation complète, chiffres justes (−1, +1), un seul bouton doré, « Annuler » visible.
- État hors planche, 12 articles comptés et 2 écarts : le second bouton « Terminer : 2 écarts seront corrigés » est coupé en bas de la colonne droite à 1440 × 900 (il faut faire défiler). Correction : garder les deux boutons dans le bloc collant, ou réduire la hauteur au-dessus.
- Non servi, accepté : « à compter », « 2e compte », « Rangé ailleurs », noms de légende.

## TelReception : FIDÈLE sur la planche, un état à corriger
Lu sur c04a8c9c87.
- Numéro déjà écrit, à 390 et à 360 : « Scanner » reste seul à droite du numéro et « Changer » / « Fermer » tombe seul sur une troisième ligne à gauche ; le bloc grandit d'environ 52 px. « Scanner » est aussi proposé quand tous les numéros sont là ; un scan de trop ne fait que bloquer la validation. Correction (`reception/Communs.jsx::Series`) : cacher « Scanner » quand il ne manque rien, comme `Abimes.jsx`, et garder les boutons sur une seule ligne.
- Texte faux : « 70 reçu, 2 encore attendu ». Correction (`RecevoirTelephone.jsx:58`) : accorder, « 70 reçus, 2 encore attendus ».
- Sans numéro écrit, « Scanner » et « Écrire » tiennent sur la même ligne. Dans les abîmés, « Scanner » est sous les champs et disparaît une fois plein. Rien de coupé ni de superposé à 390 et 360.
- Volet de scan : mise en page vue seulement avec « caméra indisponible ».

## TelNumero : PROCHE
Lu sur c04a8c9c87.
- « Reçu au dépôt ». Planche : « jeudi 12 novembre · par Omar », une ligne. Réel : « jeudi 12 novembre 2026 · avec 7 autres · par Omar », deux lignes. Tout ce qui suit descend de 16 px et la page défile de 6 px. Correction (`numero/frise.js::detail`) : au téléphone, ôter l'année en cours et « avec N autres ».
- « Prendre celui-ci pour Villa Idrissi », sa phrase, l'envoi, le succès et le refus 409 : justes. À 360 × 740, rien de coupé ni de superposé.

## TelAccueil : FIDÈLE
Lu sur c04a8c9c87. Aucun décalage. Non servi, accepté : « Aujourd'hui · ».

## TelAccueilTech : FIDÈLE
Lu sur c04a8c9c87. Aucun décalage. Non servi, accepté : « ce matin », « Au plus tôt mercredi 30. ».

## TelCharger : FIDÈLE
Lu sur c04a8c9c87. Aucun décalage. Le bouchon du banc envoie `lignes[].rangement`, absent de l'échantillon `a_charger`.

## TelComptage : FIDÈLE
Lu sur c04a8c9c87. Aucun décalage. État d'envoi lisible hors réseau, sur lecture en échec (500) et sur refus (400, compte gardé), à 390 et 360.

## Banc (pas le produit)
- `banc/base.mjs::DROITS` n'a pas `equipement_voir`, que le Directeur a (`permissions_registre.py`).
- `banc/ecrans/Numero.mjs` ne sert pas `attendus`, et sa réception porte REC-202611-0003 au lieu de REC-2611-0004.
Tant que ce n'est pas corrigé, les captures versionnées de Numero et TelNumero ne montrent pas l'écran approuvé.
- Clés comparées aux échantillons pour aujourdhui_stock, a_charger, journal_stock, lieux_stock, demarrage_guide et frise_serie (pas les autres routes). Hors échantillon : `conditionnement.*` (Achats), `rangement` (TelCharger), le détail de `comptage_en_cours` (Inventaire).

## Facultatif
- TelNumero : numéro complet « HW6K-2611-0412 » au lieu de « 0412 » ; message 409 collé sous le bouton.
- TelReception à 360 : « Valider : 70 panneaux, 1 onduleur » passe sur deux lignes, sans coupure.

# Contre-vérification

Lu sur 8ae1ed3406 (branche lane/l5stk-fid, /home/user/wt/fid), même méthode, avec le banc versionné de la branche (il sert maintenant `attendus`, `equipement_voir` et la bonne réception). Seules les planches ci-dessous ont été relues ; les autres gardent leur verdict sur c04a8c9c87.

| Planche | Verdict final | Écart d'origine |
|---|---|---|
| Reception (1440 × 900) | FIDÈLE | ok : boutons et champs de nombre à 2 px près. Reste « Autre chose est arrivé » 3 px plus bas. |
| TelReception (390 et 360) | FIDÈLE | ok : « Scanner » disparaît quand rien ne manque ; sinon les deux boutons restent côte à côte, à droite, y compris avec 1 numéro sur 2. « 70 reçus, 2 encore attendus ». |
| TelNumero (390 et 360) | FIDÈLE | ok : « jeudi 12 novembre · par Omar » sur une ligne, aucun décalage de plus de 2 px, page de 844 px sans défilement à 390. |
| Numero (1440 × 900) | FIDÈLE | ok : le banc versionné rend de nouveau la planche. |
| Inventaire (1440 × 900 et 1180 × 820) | FIDÈLE | ok : à 12 articles comptés, « Appliquer » et « Terminer » sont entiers sans défiler aux deux tailles ; confirmation et « Annuler » visibles. |
| Mouvements (1440 × 900) | FIDÈLE | ok : « Commencé par Omar : 3 prêts sur 5. » |

Aucune régression vue : ni débordement, ni erreur de console, ni route non servie ; un seul bouton doré par écran.
Facultatif : à 1180 × 820, tant que tout n'est pas compté, « Appliquer les 2 écarts » est sous le pli de la colonne (elle défile) ; hors du correctif.
