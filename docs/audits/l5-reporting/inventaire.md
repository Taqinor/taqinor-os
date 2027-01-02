# Inventaire du module Reporting — L5, tour 0 (01/01/2027)

Lu dans le code sur `origin/main@6376250d`, par cinq agents en lecture seule. **Personne n'a ouvert l'écran, lancé un
test ni lu la production dans cette session** : tout ce qui suit est « lu dans le code », à confirmer par le poste
pour ce qui touche au rendu, aux durées et aux vraies données.

| Fichier | Contenu |
|---|---|
| `inventaire/I1a-serveur-chiffres.md` | routes de chiffres de vente, d'argent et de pipeline ; CHAQUE chiffre servi avec sa définition (formule, statuts, date, HT/TTC, portée) et sa source ; 10 définitions qui se contredisent |
| `inventaire/I1b-serveur-reste.md` | 13 modèles ; routes SAV, chantiers, techniciens, alertes, classeur, rapports croisés, envois, recherche, calendrier ; exports et envois ; code éteint ou sans écran |
| `inventaire/I2-ecrans.md` | 19 routes d'écran, leur menu, leur droit, leurs appels, leurs libellés exacts ; filtres, exports, états vides ; cohérence visuelle ; doublons |
| `inventaire/I3-trois-taches.md` | analyse des trois tâches, coût d'interaction compté, 10 frictions |
| `inventaire/I4-parite-ventes.md` | 41 chiffres Reporting comparés un à un aux chiffres des écrans Ventes, avec le sélecteur qui sert chacun |

## Carte en une page

- **Serveur** : `backend/django_core/apps/reporting`, environ 12 000 lignes hors tests, 13 modèles (rapports
  sauvegardés, envois, configuration de tableau de bord, alertes de seuil, classeur, rapports croisés, journal des
  problèmes…). Le module ne possède aucune donnée métier : il lit les autres apps.
- **Écrans** (menu « ANALYSE », réservé responsable et administrateur) : Reporting, Rapports (5 onglets), Balance
  âgée, Tableau commercial, Quote-to-Cash, Cohortes, Classeurs, SLA SAV, Analytics terrain, Scorecard technicien,
  Pilotage chantiers, Tableaux de bord (configuration), Dashboards TV, Partage de dashboards, Rapports croisés, Envois
  programmés, et deux archives documentaires (client, chantier). L'accueil (`pages/Dashboard.jsx`) est hors des deux
  dossiers du module mais montre des chiffres de même nom.
- **Exports** : balance âgée (xlsx), cartes de Rapports (xlsx/pdf), rapports croisés, envois programmés par courriel
  ou WhatsApp ; le journal des ventes et le résumé de TVA sont côté Ventes.

## Les trois tâches, coût compté (lu dans le code)

| Tâche | Chemin d'aujourd'hui | Coût | Ce qui manque |
|---|---|---|---|
| Regard du matin du fondateur | accueil → Reporting → Rapports (+ deux dates) → Ventes / Encaissements (+ une date) → chantiers | 5 écrans dans 3 apps, environ 11 clics, 3 dates à saisir, au moins 28 appels | aucune page ne réunit l'essentiel ; « devis envoyés / signés du mois » n'a pas de carte ; les mêmes mots changent de définition d'un écran à l'autre |
| La commerciale et ses chiffres | sa carte « Mes chiffres » | mois en cours : 1 écran, 2 clics | ni mois dernier ni période au choix, objectif sans cible, pas de commission ; au téléphone, aucun chiffre |
| L'export pour le comptable | Ventes → journal des ventes + résumé de TVA ; Analyse → Balance âgée → Exporter | 6 à 7 clics ; 3 clics | AUCUN export des encaissements ; « Exporter Excel » des factures sans montants ; balance âgée sans date d'arrêté dans le fichier ni dans son nom |

## Défauts trouvés, par gravité (détail et ancres dans les fichiers)

**Chiffre d'argent faux ou contradictoire**
1. « CA encaissé », « CA mensuel », « CA du mois » de Reporting = encaissé **HT rangé au mois d'émission** ; Ventes
   montre un encaissé **TTC à la date du paiement** sous le même mot (I4 R1).
2. « Gagnés » du pipeline prend le dernier devis du lead, même brouillon ou refusé : 120 000 affichés pour 100 000
   signés (I4 R2).
3. Créances du tableau de bord : gardent les factures contestées, exclues des relances et la retenue ; la balance âgée
   les écarte, et l'âge n'est pas compté pareil (I1a §4.2, I4 R4).
4. Classement de rentabilité faux : le CA est trié comme du texte (I4 R7) — **en correction, lane B**.
5. Comparaison « période précédente » sans dates : tout l'historique comparé à un mois partiel (I1a) — **lane B**.
6. Alerte « encours échu » qui oublie les retards de 1 à 30 jours ; notification d'impayés plafonnée à 20 (I4 R6, R9).
7. Trois calculs du délai lead → signature, quatre « taux de transformation », chantiers annulés comptés ici et pas là.

**Droits** (lane A en correction) : un classeur visible est modifiable et supprimable par tout compte interne ; la
cloche et le calendrier servent garanties, contrats et visites à tout rôle ; trois routes SAV sans garde SAV ; l'archive
d'un chantier ne borne pas par la portée du rôle.

**Facilité** : aucune période ni filtre commercial sur Reporting, Tableau commercial, SLA SAV, terrain, pilotage,
alors que des textes disent « sur cette période » ; la page de configuration des cartes ne change rien à aucun écran ;
exports muets en cas d'échec ; l'accueil charge tous les devis avant de compter (un commentaire du code parle
d'environ 48 Mo en production ; durée non mesurée).

**Beauté et cohérence** : au moins 6 formes de carte de chiffre et de tableau ; « DH » ici, « MAD » là ; « Rapports
croisés » en HTML nu ; presque toutes les entrées du menu portent la même icône ; trois écrans héritent du titre
« Reporting & analytics ». Aucun hex en dur ni `dark:` dans les `.jsx` du module (bon point).

**Code sans entrée** : `RapportAbonnement` n'a ni API ni écran pour en créer ; le partage fin d'un classeur n'a aucune
route ; `documents_non_fr_pct` toujours vide.

## Chiffres Reporting face à Ventes (41 comparés)

4 égaux par construction (même sélecteur) · 5 égaux par définition (deux codes, même règle : dérive possible) ·
**28 divergents** · 4 sans équivalent côté Ventes. La liste complète, chiffre par chiffre avec le sélecteur, est le
tableau de `inventaire/I4-parite-ventes.md` § 1 ; les divergences à remettre à la session Ventes (V1 à V7) et celles à
corriger côté Reporting (R1 à R12) sont en § 2 et reprises dans `ETAT.md`.

## Non établi
Rendu réel (bureau, téléphone), durées, nombre réel de requêtes, taille réelle des écarts sur de vraies données,
usage réel de chaque écran (qui ouvre quoi) : au poste, sur l'ERP d'essai et en lecture seule de la production.
