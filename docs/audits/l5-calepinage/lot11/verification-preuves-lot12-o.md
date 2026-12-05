# Vérification des preuves P9 (vérificateur o), 2026-12-05

Objet : la trace `docs/audits/acceptation/ACAL/traces/2026-12-05/preuves-P9.md` et les réponses brutes de `C:/dev/taqinor-pile-revue/tmp/preuves/P9/`, relues contre `docs/plans/PLAN_AUDIT_CALEPINAGE.md` (lignes 1546, 1713, 1714, 1716, 1845, 1871, 1875) et le code de la tête `d26f82286` (branche `dev-lot13`). La tête servie `2a28c75b2` est un ancêtre de `d26f82286` (`git merge-base --is-ancestor` : oui). `plages_usuelles.py`, `data/plages_usuelles.json` et `consommationSerialisee.ts` n'ont pas changé entre les deux (`git diff --quiet` : identiques). Ce rapport ne contient ni montant ni nom de client. Aucun fichier du produit n'a été modifié.

## A. Les tâches que la trace donne pour PROUVEE

### ACAL1969 : COCHABLE
| clause (ligne 1546) | preuve | verdict |
|---|---|---|
| le schéma accepte `orientation_nord`, avec son exemple | `roof_layout_v2.schema.json` l. 2606 (valeur dans l'énumération) et l. 2623 (exemple `pan-nord-pente`) | ok (code) |
| en direct : `POST import-layout/` d'un pan vide `orientation_nord` ⇒ 200 | `acal1969.json` `nord.s = 200` | prouvé |
| `autre` ⇒ 400 qui nomme `motifsPansVides.<pan>.code` | `autre.s = 400`, clé `motifsPansVides.area-3.code` | prouvé |
| Persistance : on relit le même motif | `relu` = `apres` = `{code: orientation_nord, message, mesures{penteDeg, azimutDeg}}` | prouvé |
| « Preuve en direct : API seulement, 0 écran » | respectée | ok |

Note sans effet sur le verdict : le script `d.mjs` compare l'empreinte d'avant et d'après le refus, mais n'affiche le résultat qu'en console. Il n'est pas écrit dans le fichier JSON. L'égalité `relu == apres` dans le fichier suffit à prouver la clause.

### ACAL1962 : COCHABLE AVEC RÉSERVE
| clause (ligne 1871) | preuve | verdict |
|---|---|---|
| calepinage sans facture ni socle, avec une charge ajoutée, enregistré | `u3.mjs` importe le document 221 sans `consumption` (`delete base.consumption`). Atelier › Expert : on ajoute la voiture et on enregistre. La capture `img/u3_c_enregistre.png`, relue, montre « Enregistré à 02:09 », la charge listée et le bandeau « Données insuffisantes… renseignez la facture » | prouvé |
| aucune courbe de base écrite (pas de 24 zéros), seule la charge est écrite | `acal1962.json` : `{source, charges:[vehicule…], methode}`. La clé `courbe24` est absente | prouvé |
| Persistance : « relire / rouvrir ⇒ identique » | relire : oui (`GET layout/`). Rouvrir : NON JOUÉ | réserve |
| « Preuve en direct : API seulement » | le relecteur a enregistré par l'écran. C'est plus fort que l'API seule, puisque le correctif est dans le front (`consommationSerialisee.ts::courbeDeBase`) | ok |

Geste à rejouer : rouvrir l'atelier 222, puis « Enregistrer » sans aucun geste, puis `GET layout/`. On attend `consumption` toujours sans `courbe24`. Dans le code, `courbeDeBase` l. 46-50 ne réémet 24 zéros que si le document relu en portait déjà. L'état d'avant (« AVANT consumption ») n'a été affiché qu'en console : il n'existe pas dans un fichier.

### ACAL1927 : COCHABLE
| clause (ligne 1845) | preuve (`acal1927.json`, script `e.mjs`) | verdict |
|---|---|---|
| mois 13 ⇒ 400, champ nommé | `consumption.factures_mois.0.mois` | prouvé |
| unité inconnue ⇒ 400, champ nommé | `consumption.factures_mois.0.unite` | prouvé |
| valeur négative ⇒ 400, champ nommé | `consumption.factures_mois.0.valeur` | prouvé |
| rien n'est écrit | `inchange: true` après chacun des 4 refus. C'est `empreinte_document` relue et comparée à `avant.emp` (`e.mjs` l. 12) | prouvé |
| un document valide passe | `valide.s = 200`. La relecture donne `factures_mois:[{mois:4,unite:kwh,valeur:400}]` | prouvé |
| avec `If-Match` | `e.mjs` l. 6 | ok |

Le jumeau `layout_section` n'a pas été rejoué. La « Preuve en direct » ne le demande pas.

### ACAL1627 : COCHABLE
| clause (ligne 1716) | preuve (`acal1627.json`, `g.mjs`) | verdict |
|---|---|---|
| `optimiseur:"oui"` ⇒ 400 qui nomme le module et le champ | clé `optimiseur` : « …du module « area-2#4 » doit être vrai ou faux (reçu : str) » | prouvé |
| rien n'est stocké | `stock` relu (`entree.affectation_manuelle`) = `null` = `avant`, `inchange: true`. Même chose pour `1` et `"true"` | prouvé |
| `true`, `false` et l'absence de clé sont acceptés | 200 pour chacun. La relecture donne `optimiseur:true`, puis `false`, puis aucune clé | prouvé |

Le jumeau `import_affectation.py` n'a pas été rejoué. Ce n'est pas une clause de fin.

### ACAL1624 (clause lestage) : COCHABLE
J'ai recalculé moi-même à partir de `parametres_full.json` et `profil.json`. Le registre servi compte simulation 43 + electrique_societe 21 + lestage 12, soit 76 clés. Le profil compte valeurs 16 + sans_source 60, soit 76.
- Aucune clé du registre ne manque. Aucune n'est à la fois dans valeurs et dans sans_source. Aucune clé du profil n'est hors du registre.
- Les 12 clés lestage sont toutes dans `sans_source`. Chaque motif dit la raison (zone de vent, NF EN 1991-1-4, NF EN 1991-1-3, note du fabricant, fiche du kit) et précise « aucune page publiée relue le 26/11/2026 ne la fixe ». Aucune n'est dans `valeurs`.
- Les 16 entrées de `valeurs` portent toutes une `url`.
- Le chiffre de 73 vient du « Given » de la tâche, relevé le 23/11. Ce n'est pas une clause de fin, qui dit : « chaque clé lestage … dans valeurs ou sans_source ». L'écart de 73 à 76 vient de la section simulation, qui a grossi depuis. Ce n'est pas un défaut de cette tâche.

## B. Défaut ACAL1625 : CONFIRMÉ
- Constat brut : `cascade.plages = {"total": null, "etapes": {}, "motif_absence": ""}` dans `resultat144.json`, `resultat212.json` et `resultat223.json`. Dans les trois, l'étape `lid` porte `entree.ligne_retenue = "inconnue"`.
- Cause : `backend/django_core/apps/calepinage/services/plages_usuelles.py::evaluer`, l. 85-86 : `'motif_absence': '' if bandes else MOTIF_AUCUNE_BANDE`.
  1. Le test porte sur les bandes CHARGÉES du fichier, pas sur les bandes APPLIQUÉES. Le fichier a une bande citée (`lid`, PVsyst) dont `applicable_si` limite l'application à la ligne `perc`. Pour une ligne `inconnue` ou `topcon`, `_s_applique` l'écarte, donc `etapes` reste vide. Mais `bandes` n'est pas vide, donc le motif reste `''`.
  2. Même sans bande du tout, le motif vaut `'aucune bande sourcée'`. `evaluer` ne lit jamais `data/plages_usuelles.json::sans_bande[].motif / pages_lues`, alors que ce fichier les porte pour les 25 étapes.
  - Le trou n'est couvert par aucun test : dans `tests/test_calx141_contrat_cascade.py` l. 498-502, le sous-test type n ne vérifie que l'absence de `lid` dans `etapes`, jamais le motif.
- Ce que la tâche exige (ligne 1714) : « fini quand `cascade.plages.etapes` porte au moins une bande citée… OU que le motif d'absence nomme chaque page essayée et pourquoi elle ne sert pas ». Donc : quand aucune bande ne s'applique, le motif doit nommer les pages. Cela inclut la page LID, qui a été essayée mais ne s'applique pas à la ligne retenue. Ni l'une ni l'autre branche n'est remplie : PAS COCHABLE.
- Correctif en deux lignes, dans `evaluer`, à la place du `return` :
  ```python
  pages = [f"{s['etape']} : {s['motif']} ({', '.join(p['url'] for p in s.get('pages_lues') or ())})" for s in donnees.get('sans_bande') or ()] + [f"{e} : {b['url']} : {b.get('note', '')}" for e, b in bandes.items() if e not in etapes]
  return {'etapes': etapes, 'total': total, 'motif_absence': '' if etapes else ' ; '.join([MOTIF_AUCUNE_BANDE] + pages)}
  ```
  Je n'ai pas exécuté les tests existants. Je les ai lus : l. 495 donne `etapes` non vide, donc `''`. L. 506 donne une bande sans citation et pas de `sans_bande`, donc `'aucune bande sourcée'`. Les deux restent inchangés. Il faut ajouter un cas rouge : une ligne `inconnue` doit donner un motif qui contient l'URL de la page LID.
- Chiffre vu par un client : aucun. `plages` ne sert qu'aux pastilles « inhabituel » et à la réglette de l'atelier en mode expert (`DiagrammePertes.jsx`, `TuilesResultat.jsx`, `ResultatHeros.jsx`). Aucune perte calculée ne change, et `total` vaut `null`. Il manque seulement une explication.

## C. ACAL1967, clause « commercial » : jouable SANS écrire aux réglages de la société
- Code : `consommation.py::_depuis_lead` l. 1394-1408. Si la conception du calepinage est complète (`_consommation_de_la_conception`), les kWh viennent de `etude_ci.bilan.par_mois` et la forme de `etude_ci.profil_charge.jours_types`. Ce chemin ne fait aucune conversion de dirhams, donc n'a pas besoin de `redevance_compteur_mad_mois`. Sinon, `_depuis_profil_mensuel` convertit les dirhams par `parametres/tariff.py::kwh_depuis_facture`, qui refuse sans redevance (l. 312-318).
- Le lead commercial « kwh-commercial » (1503, calepinage 233, `conso_mensuelle_kwh` sans facture en dirhams) est le bon montage. Sa réponse dans `acal1967.json` (« Aucune facture… ») a été prise juste après la création, sans doute avant que le premier calcul de conception mis en file soit rangé (`devis_retenu.py::_lire_conception`, `calcul_en_cours`). Le lead résidentiel 1493, lui, lisait déjà « Consommation lue sur la conception du lead (version 1) ».
- Geste : attendre que la conception du lead 1503 soit rangée, puis rejouer `POST calepinages/233/consommation/proposer/ {source:"lead", classe:"force_motrice"}` et `{source:"lead"}`. Cet appel est en lecture seule (docstring de `views/consommation.py::proposer_consommation`). On attend : l'avis « conception du lead », une courbe non uniforme, et AUCUN avis « Forme horaire du devis : présence… ». En effet, `_forme_du_devis` ne s'applique qu'à `residentiel`, et sur ce chemin la classe saisie n'est pas réécrite en résidentiel. Sans classe, sans conception, la réponse attendue est 409 `classe`, déjà vu.
- Si la conception d'un lead commercial n'est jamais rangée sur la pile, la clause est impossible sans écriture : soit `redevance_compteur_mad_mois` (réglage de la société), soit un devis. Je ne l'ai pas vérifié : pas d'accès à la pile depuis ce poste.

## D. Autres observations
1. « 22, 23, 0 h » pour une saisie « 22-24 » : DÉFAUT RÉEL. Cause : `apps/web/src/scripts/roofPro11/chargesAvenir.ts::fenetreDepuisTexte` compte la borne de fin comme une heure incluse (`for (h = debut; h <= dernier …)`). L'exemple du libellé lui-même, « 22-24 », donne donc 3 créneaux (22, 23 et 0) au lieu de 2. De même, « 6-9 » donne 4 h et « 10-15 » donne 6 h. À la tête courante, `9faca5021` (ACAL1645) n'a changé que l'affichage, qui devient `lireHeures` : « de 22 h à 1 h · 3 h par jour ». Le décalage est désormais visible, mais il contredit la saisie, et le calcul n'a pas changé. L'énergie par jour reste la même, mais elle est étalée sur une heure de trop. Pour une fenêtre de jour (exemple clim « 10-15 »), l'heure en trop tombe sur une heure de production, ce qui déplace le taux d'autoconsommation. Je n'ai pas mesuré cet effet. Correctif : exclure la fin quand elle est saisie (`h < dernier` si `m[2]` est présent).
2. « Sans redevance de compteur déclarée, aucune facture en dirhams ne donne de courbe » : c'est un COMPORTEMENT VOULU. Le refus est nommé et désigne le réglage (`tariff.py::kwh_depuis_facture` l. 312-318 : « Renseignez-les (0 si votre facture n'en porte pas) »). Le trou est limité aux leads sans conception rangée : avec une conception, les kWh du devis sont lus (ACAL2020). Remarque : le moteur du devis remplace l'absence de réglage par des défauts sourcés (`ventes/quote_engine/bareme.py`, `CHARGE_LOCATION_COMPTEUR_HT`, `CHARGE_ENTRETIEN_BRANCHEMENT_HT`). Le calepinage refuse là où le devis convertit : c'est une asymétrie assumée, pas une correction à faire dans cette passe.

## Non couvert
- Je n'ai rien rejoué sur la pile et n'ai lancé aucun test.
- Je n'ai pas vérifié la clause « même forme que le devis » d'ACAL1967 contre un vrai devis.
- J'ai relu une seule capture (`u3_c_enregistre.png`).

## Remarques optionnelles
- ACAL1962 : la consommation écrite porte `methode: "facture"` sans aucune facture (`consommationSerialisee.ts` l. 69-73 : sans appareil, la valeur par défaut est `facture`). Le panneau dit aussi « votre courbe suit le type calé sur la facture ». C'est un libellé trompeur, hors de la clause.
- La capture montre l'option « Climatisation » dans la liste des charges. ACAL1645 est toujours `[ ]` dans le plan, mais je ne l'ai pas vérifié.
