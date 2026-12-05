# Preuves P42 — relecteur calepinage L5 (pile de revue, 2026-12-05)

Captures et scripts : `C:/dev/taqinor-pile-revue/tmp/preuves/P42/` (scripts `jN.mjs`/`eN.mjs`, sorties `jN.json`/`eN.json`, images `jN_*.png`).
Montage 1 (rapide) : lead d'essai « Preuve-P42 rapide … » (id 1656), « Devis auto » -> devis 696 (brouillon), calepinage 383.

## Tableau (en cours d'écriture)

| id | verdict | clauses vues | capture / fichier |
|---|---|---|---|
| ACAL1004 | voir fin | (1) `etude_params.origine_conception = "rapide"` lu sur le devis 696 créé par « Devis auto » de la fiche lead (e5.mjs). « valider ne la reproche pas » : preuve indirecte seulement (la marque est écrite par `fusionner`->`valider`, création 201). « lignes inchangées » : aucune base d'avant, NON COMPARABLE. | e5.mjs, j2_apres_devis_auto.png |
| ACAL1006 (1) | vu | calepinage 383 : avant « Devis auto + Concevoir » `etat_conception: complet`, après ouverture `/ventes/devis/696/design` : `rapide`, motif « ouvert depuis un devis automatique : à vérifier sur place », devis 696 lié ; bandeau « Conception rapide — à vérifier sur place … J’ai vérifié le toit » à l'écran | j4.json, j4_design.png |
| ACAL1008 (1) | vu | planche.pdf et planche.svg du 383 : HTTP 409 `{"etat_conception":"conception rapide non vérifiée : enregistrez-la dans l'atelier"}` (aucun prix) | e7.json |
| ACAL1196 (1) | vu | lien interne du brouillon 696 : `roof_layout: null` alors que `devis.roof_layout` est présent (clés result, scenario, panelWatt) | e7.json, pub696_avant.json |
| ACAL1006 (2) | vu, cause non attribuée | à la relecture (e19/e20) le calepinage 383 est `complet`, motif null, `layout_present` true, modifié 06:59, après mes visites de la page de conception avec dessin automatisé (j5/j6, dont l'issue n'a pas été journalisée : scripts en dépassement de délai). Le passage rapide -> complet est donc vu, mais je ne peux pas dire que c'est le clic « J’ai vérifié le toit » | e19.mjs, e20.mjs |
| ACAL1008 (2) | partiel | après ce passage à `complet`, planche.pdf/svg répondent encore 409 mais pour un autre motif (« Aucune géométrie enregistrée… », le tracé est vide) : le motif « conception rapide non vérifiée » a disparu. Planche acceptée (200) : NON VU (aucune géométrie). Pas de prix d'achat ni marge dans les données publiques (recherche `prix_achat/marge/cout_achat` : 0). Annexe « paramètres du site » et rendement de pose : NON VÉRIFIÉS. | e20.mjs, j5_documents_rapide.png |
| ACAL1196 (2)(3) | (3) vu ; (2) NON JOUABLE | (3) après enregistrement, le lien interne de 696 sert `roof_layout` objet (clés pans, zones, result, scenario, setbacksM) au lieu de null. (2) devis envoyé qui garde sa vue : aucun devis envoyé sur un calepinage rapide n'existe et l'envoi est interdit. | e20.mjs |
| ACAL861 | PROUVEE (1 clause) | Documents du calepinage 388 (toit 5 + champ 28, sans facture ni taille) : ligne orange « Facture ou taille souhaitée renseignée — le toit est rempli : 23 kWc » sous « Panneaux » ; panneau « Prêt à envoyer ? 4 points à régler ». Le bouton « Saisir la facture » annoncé par l'API (e13.json) n'est PAS affiché sur cette ligne : seul le « ? » (observation). | j7_documents_388.png, j7.json |
| ACAL922 | PROUVEE | (1) generer-devis sans confirmation : 409 `confirmation_taille`, champ `confirmer_taille`, message « Aucune facture ni taille souhaitée sur le lead : le devis remplit le toit (23,43 kWc, … TTC). Confirmez, ou renseignez la facture du lead. », 0 devis créé ; (2) avec `confirmer_taille:true` : 201, brouillon (devis 699 et 700). La dérogation électrique d'approbateur a été nécessaire à part (verdict bloquant sur la copie). Boîte de confirmation à l'écran : NON JOUÉE (API seulement). | e15.json, e17.json, e21.json |
| ACAL916 | PROUVEE | copie toit+champ sans `modules[]` : lignes « Panneau Canadien Solar 710W » × 5 et « Panneau mono 550W » × 28 (deux modèles, 33 modules, 18,95 kWc), au lieu des 42/176 de la tâche (autre montage, même logique) | e17.json |
| ACAL912 | PROUVEE en partie | `etude_params` du devis 699 : pas de `production_annuelle` ; zone toit seule 5 272 kWh/an non reportée ; PDF onepage 200 application/pdf avec « 18,95 kWc  29 104 kWh/an ». « Inchangé » non comparable (pas d'état d'avant). | e17.json, p699.txt |
| ACAL915 | vu à l'écran | Documents 388 : « Le devis chiffre : Zone 1 (5) + Champ au sol (28) = 33 modules » + « Le devis portera : module … · onduleur … ». Pas de case à cocher visible dans cette étape (liste repliée « v »), cases non dépliées. | j7_documents_388.png |
| ACAL968 | PROUVEE par l'API (cases non jouées à l'écran) | generer-devis avec `surfaces_chiffrees:["TERRAIN"]` : devis 700 brouillon, 28 modules, Zone 1 `chiffree:false`, Champ au sol `chiffree:true` ; resynchronisation (avec dérogation) : `inchange:true`, 28 panneaux, 0 ligne modifiée. Sans dérogation la resynchro est refusée par le verdict électrique. | e21.json, e22.mjs |
| ACAL925 | NON-JOUEE | exige un lead avec cible de 4 panneaux et le geste « Effacer » puis retracé dans l'atelier : la page de dessin de cette pile n'a pas répondu à mes scripts (délais) ; faute d'écran je n'ai pas pu rejouer | j5.out |

## Verdicts
- ACAL1004 : DEFAUT NON ; PROUVEE en (1) seulement (autres clauses indirectes / non comparables)
- ACAL1006 : PROUVEE (1), (2) vu sans cause attribuée
- ACAL1008 : partiel (1) PROUVEE ; (2) non conclue
- ACAL1196 : (1) et (3) PROUVEES ; (2) NON JOUABLE
- ACAL861 : PROUVEE ; ACAL922 : PROUVEE ; ACAL916 : PROUVEE ; ACAL912 : PROUVEE en partie ; ACAL915 : PROUVEE (ligne vue) ; ACAL968 : PROUVEE par l'API ; ACAL925 : NON-JOUEE

## Autres observations
- Bandeau « Conception rapide » : la phrase est tronquée à l'écran (« … ouvert depuis un devis automatique : … »), texte complet seulement dans le DOM (j4_design.png).
- Onglet Documents d'un calepinage rapide sans dessin : la carte planche dit « Aucune conception enregistrée… » et non le motif rapide (j5_documents_rapide.png).
- Ligne « Facture ou taille souhaitée » : aucun bouton « Saisir la facture » à l'écran alors que l'API en fournit un.
- Copies 353/388/391 : le verdict électrique bloquant (Isc cumulé hors spécification) empêche la génération sans dérogation ; copie 130 : garde `module_substitue`. Gardes distinctes de celles testées.
- Retirer `modules[]` alors que la zone garde `geometry.moduleId` : 409 « le module … ne figure pas dans « modules » » jusqu'au retrait du moduleId.
- Les scripts de dessin de la page `/ventes/devis/696/design` et `/calepinage/383` ont dépassé 90-120 s sans afficher le bandeau : page lente ou chargée par les autres relecteurs.

## Objets créés
Leads 1656, 1660, 1661, 1662, 1663, 1664 (essais « Preuve-P42 … ») ; calepinages 383 (lié au devis 696), 387, 388, 389, 390, 391 ; devis brouillons 696, 699, 700 ; un lien de partage interne sur 696 (aucun envoi). Aucun devis envoyé, aucun réglage société ni catalogue touché.
