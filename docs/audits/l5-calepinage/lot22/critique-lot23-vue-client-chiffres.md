# Critique — lane `lot23/vue-client-chiffres` (06/12/2026, lecture seule)

Commandes : `git fetch origin lot23/vue-client-chiffres dev-lot23` ; `git log --oneline origin/dev-lot23..origin/lot23/vue-client-chiffres` (4 commits : 5ab82c39e, 317b8d5a7, 5b4b334e6, ba9b9ae70) ; `git diff origin/dev-lot23...origin/lot23/vue-client-chiffres` (8 fichiers) ; lectures par `git show origin/lot23/vue-client-chiffres:<chemin>`. Aucun test exécuté (pas de harnais monté) : les verdicts reposent sur la lecture du code.
Abréviations : VCH = `frontend/src/features/calepinage/client/vueClient.helpers.js` (lane) ; CS = `frontend/src/features/calepinage/production/chiffresServis.js` ; ER = `atelier/coque/etapes/EtapeResultats.jsx` ; TR = `production/TuilesResultat.jsx`.

## Constats

1. RÈGLE (bloque) — 317b8d5a7 — le mot « Estimation » retiré de la vue client AVANT un résultat complet, contre D-ACAL-88.
   `docs/audits/decisions.yml` D-ACAL-88 (`grep -n "id: D-ACAL-88"` → l.5627) : « Quel chiffre de production « Montrer au client » montre-t-il au client avant un résultat complet ? » → `estimation_pose`, « RÉPONSE DU FONDATEUR … : l'estimation de la pose, dite « estimation » ». La lane affiche ce chiffre sous la pilule « Conception » (VCH:135 `ETIQUETTE_CONCEPTION = 'Conception'`, VCH:207) et la mention « Production de la conception… » (`client/partiesClient.jsx::Mentions`), et le verrouille par un test : `VueClient.test.jsx` (lane, bloc « Lot 23 », `expect(JSON.stringify(conception)).not.toMatch(/estimation/i)` dans l'état périmé). Aucune décision ne remplace ce mot (la justification « le mot de l'atelier » n'est dans aucune décision : `grep -n "production client" docs/claude-memory/calepinage-decisions-fondateur.md` → rien). Le chiffre est juste ; seul le mot est contraire. Reprise : garder « Estimation » dans la branche « sans simulation à jour » ; « Simulation à jour » reste correct pour le P50 (D-ACAL-88 ne vise que l'avant-résultat-complet).

## 1. Tableau état → production / libellé / part (atelier vs vue client)

| État | Atelier (ER + TR + Panneaux) | Vue client (VCH::tuilesClient) | Écart |
|---|---|---|---|
| Jamais simulé | Pas de héros P50 ; `ProductionDeLaConception` « kWh par an » ; part : Panneaux « ≈ N % » si `partDeLaConceptionDite` | Conception « kWh par an », pilule « Conception » (même taille, prédicat `memeTaille`) ; part conception si `partDeLaConceptionDite` et même taille | Chiffre identique ; mot contraire à D-ACAL-88 (constat 1) |
| À jour, complète | Héros `p50_kwh` « Production la première année » (TR::Heros), « Simulation à jour » (CoqueAtelier:156) ; part `taux_couverture` ou « — »+motif ou phrase des tailles (TR::Consommation, ER::phraseCouvertureConception) | `p50_kwh` arrondi, « Simulation à jour », « kWh la première année » (VCH:189-196) ; part `partServie` ; tue si non servie ou `partDAutreTaille` | Aucun (le « — » et la phrase de l'atelier deviennent une omission, conforme à « réel ou omis ») |
| Incomplète (borne haute) | `complet` faux : ResultatIncomplet + conception ; pas de tuile part | `complet` faux ⇒ branche conception | Aucun sur le chiffre |
| Périmée | `simule` faux (CS::etatSimulation, `simulation_perimee !== true`) : aucun P50 | Branche conception (aucun P50 périmé) | Aucun |
| En cours | `enCours = !simule && auto.en_cours` : aucun P50 | Branche conception, ou tuile « calcul en cours » | Aucun |
| Conception d'une autre taille | P50 + phrase des tailles pour la part | P50, part omise | Aucun |

Même fonction des deux côtés : `etatSimulation` (ER lane l.532, VCH:139), `partDeLaConceptionDite` (EtapePanneaux lane l.133, VCH::partConception), `partDAutreTaille` (ER::phraseCouvertureConception, VCH::partSimulee). Formatage de la part : `formatNumber(taux*100, {decimals:0})` des deux côtés (TR::Consommation ; VCH::tuileCouverture).

## 2. « Règle déplacée telle quelle » — ok
- `partNonCalculee` : texte identique (diff EtapePanneaux.jsx l.44-46 retirées ↔ CS `partNonCalculee`) ; `partDeLaConceptionDite` = l'ancienne expression de `partDeLaConception`.
- `etatSimulation` = les 4 lignes retirées d'ER (perime / simule / incomplet / complet), mêmes conditions.
- `phraseCouvertureConception` : l'ancienne `tailleDeLaConception(...).kwc` (ER base l.160-172 : `bloc.puissance_kwc` sinon `chiffrage.kwc` servi) = `CS::kwcDeLaConception` ; mêmes gardes (`autre_installation`, `data.conception` absente, kwc nul). Aucune autre utilisation restante de `estIncomplet`/`partNonCalculee` dans ER/EtapePanneaux (`grep` vide). Aucun cas de l'atelier changé.

## 3. Simulation périmée — ok
Le client voit la production de la CONCEPTION rangée du lead (`ventes/domain/chiffrage_conception.py::_depuis_conception`, `valeurs[option].production_annuelle`), jamais le P50 périmé (`etatSimulation.simule` faux). Échantillon `exemple_perime` : `simule:false, simulation_perimee:true, production.total:null` (lecture node du JSON du contrat).

## 4. Tests réécrits — adaptés, non affaiblis
- ACAL2023 (`tuilesClient : sans simulation à jour…`) : RESULTAT → INCOMPLET pour garder le cas conception ; l'assertion retirée (`INCOMPLET … '82 %'`) est couverte par `tuiles[2].valeur === '82 %'` sur INCOMPLET ; ajout du P50 sans chiffrage.
- T4-X7-002 (autre_installation) : avant, résultat complet ⇒ part omise ; après, incomplet ⇒ omise, complet ⇒ « 47 % ». Changement de valeur justifié : l'atelier affiche ce taux dans le même état (ER::phraseCouvertureConception rend `null` pour `autre_installation`, TR::Consommation montre le taux).
- T4-X7-002 (`pose`) : avant complet ⇒ « 82 % » (conception) ; après complet ⇒ « 35 % » (simulation, comme TR), incomplet ⇒ « 82 % ». Justifié par la parité.
- « sans moteur » : l'ancien cas est gardé (périmée ⇒ ['panneaux','kwc']) ; nouveau : P50 sans prédicat, part tue si `conception` servie. Adapté.

## 5. Cas du rejeu — ok
`taux_couverture` et `motif_absence` existent sous ces noms dans le bloc servi : `calepinage/services/etapes/autoconsommation.py::_omission` (l.293-300, lane) ; `MOTIF_SANS_COURBE` (`services/autoconsommation.py` l.47). `git diff --name-only … | grep -c contract_samples` → 0 : aucun échantillon touché.

## 6. Jumeaux — état voulu, à faire légitime
- `apps/web/src/pages/proposition/[...token].astro:712` `const prodKwh = q?.prod_kwh` ; `ventes/quote_engine/figures.py:742` `c.mettre("production_annuelle_kwh", quote.get("prod_kwh"))` ; « Envoyer le lien » (`client/partiesClient.jsx:14-16`) = lien de la page client du devis. Tous lisent le DEVIS.
- Aucune décision ne dit « production client = celle du devis » (grep ci-dessus vide). D-ACAL-86 (l.5599) : un seul chiffre, le plus réaliste ; D-ACAL-96 (l.5736) : devis envoyé non touché, le calepinage montre le chiffre réaliste et propose « Réviser le devis ». Le P50 dans la vue client n'en contredit aucune ; l'écart avec le devis est transitoire et prévu, les jumeaux « à faire » sont bien listés.

## FACULTATIF
- VCH:139 `simulationDuDocument` exige `pose.total_modules === panneaux du document` ; l'atelier n'a pas cette garde. Écart théorique (le même document enregistré alimente les deux).
- `partSimulee` tait la part quand le moteur n'est pas chargé et que `resultat.conception` est servie ; l'atelier la montre. Transitoire (chargement).
- Test T4-X7-002 `avant` (`taux_couverture: 0.82`) ne distingue plus la source (0,82 = part de la conception = part simulée).
- Le motif du cas SANS_COURBE du test est une version abrégée du texte servi (non affiché, sans effet).
- Avec un devis envoyé portant une autre production, la vue client montre le P50 seul (« Les montants figurent dans le devis ») : prévu par D-ACAL-96, à suivre avec les jumeaux.

A REPRENDRE: 317b8d5a7
