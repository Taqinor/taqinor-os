# Preuves R33 : 2026-12-05 (lecture et captures seulement, aucune écriture sur la pile)

Pièces : `C:/dev/taqinor-pile-revue/tmp/preuves/R33/` (scripts `g*.mjs`, sorties `g*.out`). Noms de projet rognés (bandeau blanc) sur les captures du calepinage.
Les seules requêtes d'écriture : un `PUT parametres/` avec la section `lestage` identique, envoyé par les comptes Commercial et Technicien POUR LIRE LE REFUS ; lestage avant = après = `{}` (`g1.out`, `inchange: true`).

## ACAL572 : « sans le droit, lecture seule » : PROUVEE
- Clause : sans le droit (la pile le nomme « peuvent approuver un calepinage », cf. `permissions.py`), l'écran Lestage est en lecture seule, aucun bouton.
- Comptes : `anon_commercial` (Commercial) et `anon_tech` (Technicien), `/calepinage/reglages`.
- `g1_commercial_haut.png` : badge « Lecture seule » et phrase « Ces réglages de la société se lisent ici : seules les personnes qui peuvent approuver un calepinage peuvent les changer. ».
- `g1_commercial_lestage.png`, `g1_anon_commercial.png`, `g1_anon_tech.png` : section « Zones de pose (rive et coin) » : champs vides, aucun bouton « Enregistrer le lestage ».
- DOM (`g1.out`) : 12 champs `#lestage-*`, tous `disabled: true` ; `[data-testid=acal572-enregistrer]` : 0 pour les deux comptes.
- Écriture par l'API : `PUT calepinage/parametres/` (section `lestage`) : 403 pour les deux.
  - Commercial : « Changer les réglages de la société est réservé aux personnes qui peuvent approuver un calepinage. » (`permission_denied`, champ `reglages_societe`).
  - Technicien : « Vous n'avez pas la permission d'effectuer cette action. » (`permission_denied`, message générique).
- Réserve de forme : les champs désactivés ne sont pas grisés (aspect identique à des champs vides éditables) ; seul le badge en haut de page signale la lecture seule. Le message de refus du Technicien est générique, celui du Commercial nomme la raison : les deux comptes n'ont pas le même texte.

## ACAL495 : entrée `polygone` en lecture seule : NON JOUEE (geste d'écriture nécessaire)
- `GET calepinage/parametres/` (anon_admin) : `zones_types` = `{}` (`g2_zones_types.json`). Aucune entrée polygone n'existe : pas de capture. Je ne l'ai pas écrite.

## Observations (anon_admin, calepinage 497, 1440 x 900)
- (a) « Prêt à envoyer ? » à l'étape Documents : PRESENT en Guidé, ABSENT en Expert. CONFIRMEE.
  - Guidé : `g3_docs_Guidé.png` (« Prêt à envoyer ? — 12 contrôles sur 17 sont bons — 5 points à régler »).
  - Expert : `g3_expert_Documents.png` : panneau « Documents » (rapport d'étude, ombrage, export JSON…) sans ce contrôle ; `g3c.out` : 0 occurrence du texte « Prêt à envoyer » dans la page, en Documents comme en Résultats.
- (b) Aperçu dans le panneau latéral coupé à droite : CONFIRMEE pour l'aperçu du schéma unifilaire (Expert › Électrique › Schéma unifilaire), `g3b_expert_schema.png` : titre « Schéma unifilaire — installation pho… », « Compteur de productio… » coupés par le bord du panneau ; `cal-panneau-etape-corps` scrollWidth 1186 > clientWidth 384 (`g3f.out`).
  - NON VU : le texte rouge du bandeau « sans norme » : la norme de la pile est posée (`nf_c_15_100`), il faudrait vider un réglage société (écriture, interdite ici). La coupure est celle de l'aperçu entier, pas seulement du bandeau.
- (c) Les 403 à l'ouverture de l'atelier (`g3a.out`, `g3b.out`) : deux, tous deux sur le même service de cartes de la pile, requêtes `GET`, les paramètres ne sont pas copiés :
  1. `GET /maps/hybrid/style.json` (avec paramètres), à l'ouverture ;
  2. `GET /fonts/Open%20Sans%20Bold,Noto%20Sans%20Bold/0-255.pbf` (avec paramètres), vu au premier passage en Expert dans mon rejeu (la carte est alors affichée), pas dans les 8 premières secondes de la première ouverture.
  La console n'affiche que « Failed to load resource: … 403 () », sans URL.
