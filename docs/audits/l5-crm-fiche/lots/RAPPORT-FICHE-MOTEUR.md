# Rapport — moteur d'enregistrement de la fiche du lead

**tête pour essai 7 : 414485468d** (branche `l5-crm-fiche/fiche-moteur` ; le commit qui porte cette ligne n'ajoute que ce rapport). Aucune PR ouverte.

**Branche `l5-crm-fiche/lot-4` NON créée.** Mon droit de pousser, donné par Reda, ne couvre que `l5-crm-fiche/fiche-moteur` ; une autre session ne peut pas l'élargir. L'assemblage demandé est fait sur ma branche. Pour avoir `lot-4` : `git push origin 414485468d:refs/heads/l5-crm-fiche/lot-4` depuis la session qui en a le droit.

### Ce que contient cette tête (02/01/2027)

Fusionnés dans cet ordre : `origin/l5-crm-fiche/fiche` 4b7e02b1ad (main e5f14b91ef dedans, « conflit résolu : e8c20b1211 » lu dans son rapport), `origin/claude/focused-ramanujan-syzdet` 86f8913def (la liste ; le message annonçait d9c6fb9f52, la tête avait avancé), `origin/l5-crm-fiche/lot-3-serveur` 7ee9d5c20c. Deux conflits : `workspace/LeadWorkspace.conflitUnMessage.test.jsx` (même correction des deux côtés, version de la fiche gardée) ; `docs/CODEMAP.md` (empreinte recalculée par `codemap_fingerprint.py --write`). `docs/openapi-schema.yml` a fusionné sans conflit et n'est PAS régénéré ici.

### Contrôles sur 414485468d

| Contrôle | Résultat |
|---|---|
| `npm run lint` | code 0 |
| `npx vitest run` | 1 331 fichiers, 21 908 tests, **1 rouge** : `workspace/PanneauAction.test.jsx` « étape WhatsApp : WhatsApp ouvre le message de l'étape ». Rejoué seul trois fois : 31 sur 31 verts. Vert aussi dans la suite entière précédente (1a5a75ca8a, 21 906 tests, 0 rouge). Instable sous charge, cause non cherchée. |
| `node --test "src/**/*.test.mjs"` | 4 681 réussis, 0 échec |
| `npm run build` | code 0 |
| `check_stages`, `check_api_contract` (2 564 appels résolus), `check_frontend_errors`, empreinte CODEMAP | 0 |
| forme du code, placement des tests, doublons, routes appelées, formes d'API, liste page 1, paramètres de requête | 0 |
| `check_openapi_schema.py --strict` | **NON joué** : Django n'est pas installé dans ce conteneur (`ModuleNotFoundError: No module named 'django'`). À jouer par la session serveur. |
| Playwright | **NON joué**. `e2e/fiche-forme.spec.js` lancé sur build neuf, aucun `vite preview` ouvert : arrêt à `auth.setup.js` (il faut un vrai serveur sur le port 8000, et le navigateur de la version de Playwright du projet n'est pas installé ici). 81 tests non lancés. |
| Tests serveur | NON joués (même raison). |

### Tâches que cette tête prétend tenir, et le geste pour le voir

| Tâche | Geste à l'écran | Attendu |
|---|---|---|
| L5F-197 | Liste des leads, « Nouveau lead », « Formulaire complet », cliquer chaque repère | La rangée de repères reste en haut, le repère cliqué est marqué. Mesuré ici (Chromium, 1440, API simulée) : rangée à 80 px après chaque clic ; avant : 1 736 px au-dessus |
| L5F-246 | Ouvrir une fiche par son adresse, 8 fois, ordinateur et téléphone | Étape lisible et note utilisable en 3 s. NON mesuré sur l'ERP d'essai ; banc simulé : étapes à 0,30 s au lieu de 2,22 s |
| « Annuler » de deux déplacements | Nouveau, Contacté, puis Relance aussitôt | Le message « Annuler » du premier disparaît dès le second clic ; plus de « vérifiez votre connexion » sur un refus |
| Mots interdits | Fiche, ouvrir « événements automatiques », « Tout le détail », « Journal du plan de relance » (leads 2887, 2885, 2873) | « Suivi arrêté (1 étape) », « suivi « contact » (8 étapes prévues…) » ; ni « cadence » ni « touche » |
| NF6-2 | Ajouter un point de contact sur un lead sans note | Pas de « Dernière note », « Notes 0 » ; la ligne est sous « événements automatiques » |
| NF6-3 | Ajouter un point de contact avec un détail, puis cliquer « N contacts » sous la zone de note | La liste s'ouvre : date, canal, source, détail |
| NF6-4 (conflit) | Deux onglets, même champ ; laisser le choix ouvert, changer encore dans l'autre onglet, « Prendre la sienne » | La valeur la plus récente s'affiche |
| L5F-223 | Épingler un appel sur un lead qui a une note | En haut : l'appel épinglé ET la dernière note |
| « 0 sur 11 » | Lead vide auquel il manque un champ hors Énergie | « 0 sur 10 · 1 à compléter ailleurs » au-dessus de dix lignes |
| Deux puissances | Lead sorti de « Signé » après un changement de facture (2889, 2890, 2891) | Sous la puissance du haut : « devis envoyé : 7,87 kWc » |
| « Échec d'enregistrement » | Couper le réseau, taper, rétablir | Plus de bulle d'échec à côté de « ✓ Enregistré ». Cause de l'essai 5 non trouvée : à rejouer |
| Félicitations | Signer, lire le montant pendant la montée | Jamais de centimes avant le total final |
| L5F-269 | Suivi, ouvrir une fiche, taper un champ, flèche suivante | Le champ est enregistré avant le changement ; « 2 sur 3 » juste |
| L5F-211 | Rien à l'écran | Preuve par test : `workspace/fieldLabels.test.jsx`, quatre listes comparées |
| L5F-115 | Lead avec un devis à deux options envoyé | « 42 500 MAD / 75 500 MAD » SEULEMENT si le serveur sert `nb_options` et `comparaison_options` sur `devis[]` de la fiche ; je n'ai pas vérifié que lot-3-serveur le fait |
| Chantier annulé (liste des devis) | Sortir un lead de « Signé », ouvrir la liste des devis | Plus de « Chantier en cours » SEULEMENT si le serveur sert `chantier.annule` ; non vérifié |

### Ce que je ne fais pas, et pourquoi

- **NF6-1** (« AFFAIRE SIGNÉE » 1 s après le clic, serveur à 19 s) : décision de Reda du 08/10/2026, écrite dans `pages/crm/leads/SigneDialog.jsx` (« la fête part dès le clic ; l'acceptation se fait pendant la fête »). L'essai confirme qu'un refus retire la fête et dit l'erreur. Rien changé.
- **NF6-5** : pas à nous, pas touché.
- **L5F-233** : la page attend toujours la réponse du suivi ; je ne peux pas l'écrire à sa place. Rien à corriger dans le produit.
- **L5F-210** : le journal refuse côté serveur un canal ajouté aux Paramètres ; pas jouable à l'essai sans changer un réglage partagé.
- **L5F-270, « Cockpit d'équipe »** : texte exact du suivi non reçu.
- **Bandeau « À compléter » 265 px** (essai 5) : non reproduit.
- **L5F-235, 261, 262** : aucun code changé, tenues d'après lecture et tests.


**lot suivant moteur prêt : ff3014bb16** — `npm run lint` code 0 sur cette tête. Sur a3c1c1dbd8, la tête d'avant : `npx vitest run` 1 301 fichiers, 21 228 tests, 0 rouge ; `node --test` 4 680 réussis, 0 échec ; `npm run build` réussi ; huit gardes à 0 (placement des tests compris) ; mais le lint y était ROUGE (`process` non défini dans `workspace/fieldLabels.test.jsx`, que j'avais annoncé vert à tort). ff3014bb16 ne change que ce fichier de test, rejoué seul : 56 tests verts ; la suite entière n'est pas rejouée après lui. Non joué : Playwright, ERP d'essai, serveur. La branche `l5-crm-fiche/fiche` n'est pas touchée.

| Tâche | Preuve | sha |
|---|---|---|
| Félicitations, compteur sans centimes | `ui/DealSignedCelebration.test.jsx` | acdeabe93f |
| L5F-246 vitesse par l'adresse | `pages/crm/leads/LeadDetailPage.test.jsx` (6 cas) ; banc simulé : étapes à 0,30 s au lieu de 2,22 s ; 3 s réelles NON mesurées | e786206828 |
| « Annuler » du premier de deux déplacements | `workspace/useLeadDraft.changeStage.test.jsx` (2 cas) | 52ecc1ace9 |
| L5F-115 deux totaux | `stages.test.mjs`, `workspace/IdentityRail.test.jsx` ; ATTEND le serveur (demande 1) | d0a245b640 |
| Mots « cadence », « touche » de l'historique déplié | `workspace/texteDuSuivi.test.mjs`, `TimelineTab.test.jsx`, `sections/JournalRelance.test.jsx` | b1a0f21b36 |
| « Échec d'enregistrement » après le retour | `workspace/useUnMessageDePanne.test.jsx` ; cause de l'essai non trouvée | e756255fd2 |
| Conflit laissé ouvert | `workspace/useLeadDraft.conflitVersion.test.jsx` (3 cas) | 7325366830 |
| « 0 sur 11 » | `workspace/BlocEnergie.test.jsx` | 4bd59481be |
| Chantier annulé dans la liste des devis | `features/ventes/devisStatutsUnique.test.mjs` ; ATTEND le serveur (demande 2) | 3e8df4b0bb |
| Deux puissances après sortie de « Signé » | `workspace/ChiffresDossier.test.jsx` (5 cas) | 9f82898c84 |
| L5F-223 | `workspace/TimelineTab.fil.test.jsx` (2 cas) | 30e32f57f0 |
| L5F-211 | table de libellés unique dans `BandeauxIdentite.jsx` ; `workspace/fieldLabels.test.jsx` compare les quatre listes de repères (4 cas) | 2a99fbdd65, ff3014bb16 |
| L5F-269 | `workspace/LeadWorkspace.assemblage.test.jsx` (file du suivi) | 2a99fbdd65 |
| L5F-235, 261, 262 | tenues d'après lecture et tests existants, aucun code changé | — |
| L5F-210 | NON tenue : le serveur refuse un canal ajouté (demande 3) | — |
| L5F-233, 270 | NON faites : j'attends la réponse et le texte exact du suivi | — |
| Bandeau « À compléter » 265 px | NON reproduit, rien poussé | — |

Test rouge d'abord : vu rouge pour L5F-223 et le test de relecture du conflit (ancienne attente) ; pour les autres, le test a été écrit avec la correction, sans passage rouge constaté.

## Lot d'après (essai 5), 02/01/2027

**prêt pour refusion : 2a99fbdd65** (le commit qui porte cette ligne n'ajoute que ce rapport). Branche refusionnée avec l'assemblage avant ces travaux.

Contrôles sur 2a99fbdd65 : `npm run lint` propre ; `npx vitest run` : 1 301 fichiers, 21 224 tests, 0 rouge ; `node --test` : 4 680 réussis, 0 échec ; `npm run build` réussi ; gardes à 0 : forme du code, doublons, routes appelées, formes d'API, liste page 1, paramètres de requête, étapes. `check_test_placement` passe avec les deux lignes cochées ci-dessous. **Rien n'est rejoué sur l'ERP d'essai ni sous Playwright.**

- [x] L5F-140 (D6 de l'essai 5) bulle d'échec retirée à tout enregistrement réussi. Nouveau fichier car : `frontend/src/features/crm/workspace/useUnMessageDePanne.test.jsx` — ce test joue la vraie bibliothèque de bulles, sans simulacre ; les tests de la fiche la remplacent tous par un simulacre.
- [x] L5F-222 (mots de l'historique déplié, essai 5) phrases du serveur redites avec « suivi » et « étape ». Nouveau fichier car : `frontend/src/features/crm/workspace/texteDuSuivi.test.mjs` — fonction pure neuve, testée sans navigateur ; aucun test `.mjs` existant ne porte sur les textes du journal.

### Fait, avec preuve

| Point | Ce qui change | Preuve (test) | Commit |
|---|---|---|---|
| Félicitations | Pas de centimes pendant la montée du compteur ; avec « réduire les animations », le total d'emblée (déjà le cas, maintenant testé) | `ui/DealSignedCelebration.test.jsx`, 2 cas | acdeabe93f |
| L5F-246 vitesse | Au démarrage partent ensemble : le compte, la fiche, ses étapes de suivi et le code de la page | `pages/crm/leads/LeadDetailPage.test.jsx`, 6 cas | e786206828 |
| « Annuler » du premier de deux déplacements | Le message du déplacement précédent part dès que le suivant est LANCÉ (avant la réponse) ; un refus d'annulation se dit avec les mots du serveur, plus « vérifiez votre connexion » | `workspace/useLeadDraft.changeStage.test.jsx`, 2 cas | 52ecc1ace9 |
| L5F-115 deux options | « Montant du devis » écrit les deux totaux quand la ligne du devis les porte | `stages.test.mjs`, `workspace/IdentityRail.test.jsx` | d0a245b640 |
| Mots « cadence », « touche » | Historique, événements automatiques, « Tout le détail », journal du suivi : les phrases du serveur sont redites ; une note tapée n'est jamais réécrite | `workspace/texteDuSuivi.test.mjs`, `TimelineTab.test.jsx`, `sections/JournalRelance.test.jsx` | b1a0f21b36 |
| « Échec d'enregistrement » après le retour | La bulle part à tout enregistrement réussi, panne ou refus sans motif | `workspace/useUnMessageDePanne.test.jsx`, 3 cas | e756255fd2 |
| Conflit laissé ouvert | « Prendre la sienne » relit la fiche : la valeur montrée est celle d'aujourd'hui | `workspace/useLeadDraft.conflitVersion.test.jsx`, 3 cas | 7325366830 |
| « 0 sur 11 » | Le total est le nombre de lignes de la carte ; un champ attendu ailleurs se dit « · 1 à compléter ailleurs » | `workspace/BlocEnergie.test.jsx` | 4bd59481be |
| Deux puissances après sortie de « Signé » | À côté du chiffre du haut : « devis envoyé : 7,87 kWc » quand le devis retenu porte une autre puissance | `workspace/ChiffresDossier.test.jsx`, 5 cas | 9f82898c84 |
| Chantier annulé | `chantierEnCours` est faux pour un chantier annulé | `features/ventes/devisStatutsUnique.test.mjs` | 3e8df4b0bb |
| L5F-223 | Un appel épinglé ne prend plus la place de la dernière note | `workspace/TimelineTab.fil.test.jsx`, 2 cas | 30e32f57f0 |
| L5F-211 | `BandeauxIdentite.jsx` lit la table de `stages.js` au lieu de sa copie | tests de la fiche verts | 2a99fbdd65 |
| L5F-269 | Test « saisie enregistrée avant de changer » joué aussi par la file du suivi | `workspace/LeadWorkspace.assemblage.test.jsx` | 2a99fbdd65 |

Vitesse, mesure (version de production, Chromium, API simulée à 4 requêtes à la fois et 300 ms chacune, 3 essais ; ce n'est PAS l'ERP d'essai) : réponse des étapes à 2,22 s du démarrage avant tout travail, 1,82 s avec la fiche lue au démarrage, **0,30 s** avec les étapes lues au démarrage aussi. Nombre de requêtes inchangé : 39. Le haut de fiche dépend encore du chargement du code et de la coque ; les 3 s réelles restent à mesurer à l'essai.

### Ce qui attend le serveur (l'écran est prêt, rien ne s'affiche tant que ce n'est pas servi)

1. **L5F-115** : chaque ligne de `devis[]` de la fiche (`apps/crm/lead_devis_payload.py:110-138`) doit porter `nb_options` et `comparaison_options.sans.ttc` / `.avec.ttc`, comme la liste des devis. Sans cela la fiche écrit toujours un seul total.
2. **Chantier annulé** : `chantier` servi avec le devis (`apps/ventes/serializers.py:851-870`, `apps/installations/selectors.py:179-184`) doit porter `annule`. L'annulation est un drapeau à part du statut ; aujourd'hui l'écran ne peut pas la voir.
3. **L5F-210** : le journal refuse un canal ajouté aux Paramètres (`apps/crm/models_satellites.py:142-146`, choix figés). La liste le montre, désactivé. La clause « apparaît dans le journal » n'est pas tenue.
4. **Mots de l'historique** : le serveur écrit encore « Cadence … (N touche(s)) » (`cadence_plan.py:974`, `cadence_initialisation.py:185, 511`, `cadence_reperes.py:650`, `receivers_cadence.py:153`). L'écran les redit ; les écrire juste serait mieux, en gardant les débuts que `cadence_selectors.py:968-977` reconnaît.
5. Toujours ouvert : sortie de « Signé » (vérifier la version avant de dés-accepter), `relance_heure` / `objet` dans l'appel noté (L5F-234).

### Non fait, et pourquoi

- **Bandeau « À compléter » de 265 px** : non reproduit. Piste lue : `styles/lead/29-workspace-lw.css:1617` donne 265 px au premier enfant de la colonne, qui serait le bandeau quand il passe devant l'énergie. Mesuré sur mon banc à 1440 : le premier enfant est la carte Énergie, le bandeau n'y est pas devant ; correction essayée, sans effet mesurable, retirée. Il faut la capture `hb-sgA-1440c` ou un lead dans cet état.
- **« Échec d'enregistrement » après le retour** : la cause exacte de l'essai n'est pas trouvée. Rejoué avec la vraie bibliothèque, le cas simple retirait déjà la bulle ; j'ai fermé le cas « échec sans panne ». À rejouer.
- **L5F-211, reste** : `relances/MesureCadence.jsx:187` et `pages/crm/controleSuiviTexte.js:318` gardent une table de libellés avec une entrée en plus (fichiers du suivi). Les listes de segments du générateur de devis (`features/ventes/`) portent sur le mode du devis, hors de la tâche. Les repères de section restent quatre listes de contenu différent (11, 9, 6 et le regroupement) : aucun test ne les compare entre elles.
- **L5F-235** : tenue d'après lecture et tests (8 + 8 verts) ; « 2 clics » se compte depuis la fenêtre ouverte, 3 depuis la fiche. Pas jouable à l'essai sans modèle dans les Paramètres de l'ERP d'essai.
- **L5F-261, 262** : tenues d'après lecture et tests (aucun type d'entrée servi sans test). Une seule réserve : en sombre, `29-workspace-lw.css:114` remplace l'or de « moi ».
- **L5F-269** : une relecture du suivi en échec APRÈS une réussite garde les flèches (`relances/useFileSuivi.js`, fichier du suivi). À décider par le suivi.
- **L5F-233, L5F-270, libellé « Cockpit d'équipe »** : j'attends la réponse et le texte exact du suivi.
- **Report sans heure envoyé à 09:00, note du report perdue** : le côté fiche est fait depuis la septième poussée (`RelanceEtapeRow.jsx:547`, l'heure n'est plus inventée). La note du report demande que le serveur accepte `objet` (point 5).

**félicitations : le montant DÉFILE de 0 jusqu'au total TTC pendant 3,2 s, et les deux valeurs ont été lues en cours de défilement ; pas un défaut parce que la valeur finale est exactement le total du devis.**

- Source du montant : `frontend/src/pages/crm/leads/SigneDialog.jsx:203-211` passe à la fête le TTC de l'option choisie (`chosenDetail.ttc`), sinon `total_affiche` / `total_ttc` du devis. Aucune autre source, aucune remise, aucun arrondi.
- Affichage : `frontend/src/ui/DealSignedCelebration.jsx:58-71` (`useCountUp`) affiche `cible × (1 − (1 − p)⁴)`, p allant de 0 à 1 en 3,2 s. Calcul rejoué le 02/01/2027 : 42 450,12 sur 42 500 correspond à p = 0,815 (2,61 s) ; 75 390,97 sur 75 500 à p = 0,805 (2,58 s). Les deux lectures tombent au même instant du défilement, ce qui confirme la cause.
- À p = 1 la formule rend la cible exacte ; avec « réduire les animations », le total s'affiche directement (`DealSignedCelebration.jsx:153`).
- Rien poussé pour ce point. Non vérifié à l'écran : je n'ai pas rejoué la fête dans un navigateur. Pour un prochain essai : lire le montant au moins 4 s après le clic.
- Les mineurs de l'essai 5 sont notés pour le lot d'après ; rien n'est poussé sur la branche pour eux avant « PR ouverte ».

**correction sortie de Signé poussée : 1e30dbc47a**

### Sortie de « Signé » depuis la fiche (bloquant de l'essai 4), 02/01/2027

- **Cause, lue dans le code du serveur (non rejouée sur un serveur)** : `backend/django_core/apps/crm/views.py:399-410` dés-accepte le devis (`desaccepter_devis_du_lead`), ce qui écrit la fiche et fait avancer sa version, AVANT `serializer.save()` ; or `core/mixins.py:306-314` y revérifie la version reçue contre la base. Toute version envoyée par la fiche est donc refusée (409 `conflit_version`), même fraîche, à chaque essai. La liste et le tableau n'envoient pas de version : leur retour passe. Le corps du refus (`actuel`) était lu au milieu de la transaction, avec le devis déjà « envoyé » : la fiche l'affichait alors que tout était défait.
- **Correction côté fiche** (`frontend/src/features/crm/workspace/useLeadDraft.js`) : la sortie de « Signé » part sans version (comme la liste) ; après TOUT refus d'un changement d'étape, la fiche est relue au serveur, donc elle n'affiche plus un état défait.
- **Tests** : `W/LeadWorkspace.shortcuts.test.jsx` (« sortie de « Signé » : « Ramener » passe du premier coup… » : le parcours, avec un serveur simulé qui refuse toute version) ; `W/useLeadDraft.changeStage.test.jsx` (« sortie de « Signé » depuis la fiche (essai 4) », 3 cas : sans version, les autres étapes gardent la version, refus puis relecture avec devis resté « accepté »).
- **« Annuler » du premier de deux déplacements (409)** : le serveur ne défait que le dernier déplacement. `features/crm/signesListe/annulerEtape.js` retire le message précédent quand un nouveau paraît ; test `signesListe/signesListe.test.jsx` (« deux déplacements de suite… »). Fichier de la session liste, touché de quelques lignes.
- **Joué** : `npx vitest run src/features/crm src/pages/crm` : 219 fichiers, 4 169 tests, 0 rouge ; eslint sur `src/features/crm` propre ; gardes étapes et forme du code à 0. Suite complète, build, Playwright et ERP d'essai : **pas rejoués pour ce commit**.
- **Demande au serveur (la vraie réparation)** : dans `perform_update`, vérifier la version sous verrou AVANT la dés-acceptation, puis ne pas la revérifier dans `save()` pour cette requête ; le refus ne doit pas sérialiser `actuel` au milieu d'une transaction qui sera défaite. Ensuite la fiche pourra renvoyer la version sur ce geste (retirer `sansVersion` de `patcher`).
- Branche refusionnée sur `origin/l5-crm-fiche/fiche` à `28ca8dda45` (un conflit, dans `W/LeadWorkspace.prefetch.test.jsx`, résolu avec la version de l'assemblage).

### Vitesse d'ouverture de la fiche par son adresse, 02/01/2027

**prêt pour refusion : 9abc9251ba** (le commit qui porte cette ligne ne change que ce rapport).

- **Fait** : la lecture de la fiche part au démarrage de l'appli, en même temps que celle du compte, au lieu d'attendre le compte puis le code de la page (`frontend/src/features/crm/lectureAmorcee.js`, lancée par `features/crm/module.config.jsx`, prise par `pages/crm/leads/LeadDetailPage.jsx`). Toujours UNE lecture de la fiche ; si la lecture anticipée échoue (session, droit, réseau), la page lit comme avant. Tests : `pages/crm/leads/LeadDetailPage.test.jsx` (« lecture partie au démarrage de l'appli », 5 cas).
- **Mesure** (version de production, Chromium, API simulée, scripts dans `docs/audits/l5-crm-fiche/essais/ouverture-fiche-serveur-4.js` et `ouverture-fiche-verrou.js`). **Ce n'est pas l'ERP d'essai : les 5,4 s réels ne sont pas remesurés.** Serveur simulé à 4 requêtes traitées à la fois, 300 ms chacune, 3 essais :
  - avant : fiche demandée à 630 ms, réponse des étapes 1 590 ms plus tard, soit **2,22 s** après le démarrage ;
  - après : fiche demandée à 0 ms, réponse des étapes à **1,82 s** après le démarrage. Gain : 0,4 s, 18 %.
- **Nombre de requêtes : 39 avant, 39 après** sur mon banc (44 sur l'ERP d'essai). Je n'en ai retiré aucune : aucune n'est doublée, et les 18 lectures de la fiche partent déjà ensemble.
- **Essayé puis retiré** : faire passer les lectures sous le pli (pièces, doublons, listes de choix) après celle des étapes. Mesuré sur le même banc : 1 590 ms avant, 1 590 ms après. Les étapes partent déjà en tête ; ce qui les retarde, ce sont les 13 requêtes de la coque (notifications, thème, paramètres, entités, prise en main…) parties avant elles. Changement retiré, rien n'en reste.
- **Correction de ma sixième poussée** : la « double lecture du compte » venait de mon serveur simulé (profil sans `portee`, d'où la relecture de `router/index.jsx::ensurePortalScope`). Avec un profil complet, le compte est lu une fois. La demande « une seule lecture du compte » est à oublier.
- **Ce qui reste pour atteindre 3 s, hors de mes fichiers** :
  1. Coque (`components/layout/`, 13 requêtes au démarrage) : les faire partir après la première lecture de la page, ou les regrouper en une réponse. C'est le levier principal d'après la mesure.
  2. Serveur : une réponse d'ouverture qui porte la fiche ET ses étapes (une requête au lieu de deux en série), et la durée du recalcul (27 à 57 s), qui n'est pas une affaire d'écran.
  3. `stock/produits` lu à chaque ouverture : l'appelant n'est pas dans la fiche (`useEnvoiDevis.js` ne le lit qu'à l'ouverture de l'éditeur) ; à chercher dans la coque.
- **Contrôles sur cette tête** : `npm run lint` propre ; `npx vitest run` : 1 300 fichiers, 21 193 tests, **0 rouge** ; `node --test` : 4 676 réussis, 0 échec ; `npm run build` réussi ; gardes à 0 : forme du code, placement des tests, doublons, routes appelées, formes d'API, liste page 1, paramètres de requête, étapes. Non joué : Playwright, ERP d'essai, serveur.

Branche `l5-crm-fiche/fiche-moteur`, partie de `origin/main` (`6376250d`), sans PR. Rien n'est déployé, la production n'a pas été touchée.
Les chemins de test sont sous `frontend/src/`. « CV » = `features/crm/workspace/useLeadDraft.conflitVersion.test.jsx`,
« E4 » = `…/useLeadDraft.erreur400.test.jsx`, « EN » = `…/useLeadDraft.enregistrement.test.jsx`, « DC » = `…/draftCore.test.mjs`.

## Message à l'orchestrateur

**prêt pour refusion : 0c994bae87** (le commit qui porte cette ligne ne change que ce rapport).

### Septième poussée (02/01/2027) : ajouts du vérificateur et demandes du suivi

Chemins sous `frontend/src/` ; W = `features/crm/workspace`, R = `features/crm/relances`.

| Point | État | Preuve ou reste |
|---|---|---|
| L5F-234, une écriture par appel noté | **fait en partie** | `features/crm/CallLogPopover.jsx::submit` : l'appel et sa relance partent en UN envoi (`log-interaction` avec `relance_date`) quand la relance est une date seule. Tests qui comptent les requêtes : `features/crm/CallLogPopover.test.jsx` (« pose la relance dans le MÊME geste » : 1 `logInteraction`, 0 lecture, 0 PATCH, 0 activité ; « L5F-234 — plan de relance en cours » ; « L5F-234 — un autre refus… »), `W/LeadWorkspace.prefetch.test.jsx` (« appel journalisé depuis la fiche avec une relance »). **Restent à plusieurs envois, faute du serveur** : relance avec heure (le serveur ne lit pas `relance_heure` ici), relance avec objet (activité à part), et lead dont le plan de relance est en cours (le serveur refuse 409 sous `relance_date` sans rien écrire ; l'écran rejoue alors l'appel seul puis le report par la fiche : 1 envoi refusé + 2 écritures). Le chronométrage « trois fois avant et après » de la tâche n'est pas fait |
| L5F-234, demande au serveur | à faire par la session serveur | `apps/crm/chatter_views.py` (`log_interaction`) : accepter `relance_heure` et `objet`, vérifier `lock_version`, et sous plan en cours reporter l'étape comme le PATCH au lieu de refuser. Ensuite l'écran passe à un envoi dans tous les cas (retirer le repli de `submit`) |
| L5F-269, test « 2 sur 3 » par le suivi | fait | `pages/crm/RelancesDuJourWidget.file.test.jsx` (« L5F-269 trois étapes : la fiche ouverte sur la deuxième ligne est la 2e de 3… » ; « file du suivi en échec / absente : … sans file ») ; `W/LeadWorkspace.test.jsx` (« L5F-269 — file du suivi de trois étapes : … « 2 sur 3 » ; file vide : ni rang ni flèches »). « Une saisie en cours est enregistrée avant de changer » : tenu par la garde de sortie déjà en place (`goToLead` passe par `leaveGuard`), pas de test neuf de ma part |
| L5F-233 | rien à faire de mon côté | la page existe (`lots/ANALYSE-APPEL-GUIDE.md`) ; il ne manque que la réponse de la session suivi à la question de sa dernière ligne. À ne pas cocher |
| L5F-270 | rien à faire sans le texte du suivi | lignes de menu et titres déjà présents (`features/crm/module.config.jsx:135,143`, `components/layout/routes.meta.js:51-52`) ; rôle sans droit refusé : `features/crm/module.config.test.jsx:257`. **Dépend du suivi** : le texte exact des lignes, introuvable dans ses documents. À ne pas cocher |
| Suivi 1, mots interdits dans la fiche | fait | « cadence » devient « suivi », « touche » devient « étape », « Annulée (moteur) » devient « Annulée » ; raccourcis : « (raccourci K) ». 12 fichiers de `W/` (menu, bloc et frise du suivi, journal, questions de relance, fenêtre d'appel, messages). Tests mis à jour dans `W/` et `W/sections/` ; `e2e/acceptation/aerr2.spec.js:934-960` mis à jour, **non joué**. Aucune garde de lexique ne couvre la fiche (celle du suivi, `R/lexique.ecrans.test.jsx`, ne monte que ses écrans). Les noms de plans servis par le serveur ne sont pas touchés |
| Suivi 2, report sans heure | fait | `R/RelanceEtapeRow.jsx:547` n'invente plus 09:00 : sans heure saisie, `rappel_heure` n'est pas envoyé (fiche et widget). Tests : `W/sections/CadenceFrise.suivi_blocage.test.jsx:181`, `R/RelanceEtapeRow.test.jsx` (6 cas), `R/RelanceEtapeRow.refus_geste.test.jsx:185` |
| Suivi 2, note du report | déjà fait | `api/crmApi.js:186-189` envoie `note` ; test `api/crmApi.reporterRelance.test.js:14`. Le contournement `R/suiviApi.js::reporterAvecNote` peut être retiré par le suivi |
| Suivi 3, libellé « Cockpit d'équipe » et titre coupé au téléphone | **pas fait, à préciser** | L5S-252 (cahier du suivi, `TACHES.md:1937`) demande seulement que l'entrée ne soit montrée qu'aux rôles concernés : déjà tenu (`visibleSi`, `lib/apps/ActiveAppContext.test.jsx:102-104`). Aucun nouveau libellé n'y est écrit, et je n'ai pas le fichier ni la capture du titre coupé. Il me faut le texte exact voulu et l'écran concerné |
| Suivi 4, `ProchaineAction.jsx` | noté, rien fait | comme demandé |

Contrôles joués sur cette tête, dans `frontend` :
- `npm run lint` : propre.
- `npx vitest run` (tout) : 16 rouges sur 20 738.
  - 14 : instantanés du générateur de devis (titre « Pièces jointes », commit `753c71b959`, session écran), inchangé depuis la sixième poussée.
  - 1 : `pages/crm/leads/LeadsPage.gestes.test.jsx` (sortie de « Signé » vers le Froid), session liste, inchangé.
  - 1 : `W/LeadWorkspace.etatEnregistrement.test.jsx` (« une seule bulle pendant la panne ») : rouge dans la suite complète cette fois, **vert rejoué seul trois fois de suite** et vert dans les deux suites complètes précédentes. Instable sous charge ; cause non cherchée.
- `node --test "src/**/*.test.mjs"` : 4 673 réussis, 0 échec.
- `npm run build` : réussi.
- Gardes (code 0) : forme du code, doublons, routes appelées, formes d'API, liste page 1, paramètres de requête, étapes. `check_test_placement` : rouge pour le fichier de la session liste (`pages/crm/leads/views/EtatVideVueLeads.test.jsx`).
- Non joué : Playwright, ERP d'essai, serveur.

### Sixième poussée

Sixième poussée (02/01/2027), sur l'assemblage `origin/l5-crm-fiche/fiche` à `2a86087df1` (avance rapide, aucun conflit). Chemins sous `frontend/src/` ; W = `features/crm/workspace`, P = `pages/crm/leads`.

| Point | État | Preuve ou reste |
|---|---|---|
| 1. L5F-245 | fait | `P/LeadDetailPage.jsx` rend `RouteFallback` pendant la lecture : `P/LeadDetailPage.test.jsx` (« pendant la lecture : le squelette de la route… »). Le trou n'a pas été remesuré à l'écran |
| 2. L5F-218, flèches en pleine page | fait | la liste garde son ordre en session (`features/crm/fileLeads.js`, écrit par `P/LeadsPage.jsx`), la page le relit : `P/LeadDetailPage.test.jsx` (« la file de la liste donne les flèches… », et 3 cas « pas de flèches »), `P/LeadsPage.parcours.test.jsx` (« L5F-218 »). Fiche ouverte par un lien direct, sans passer par la liste : pas de flèches |
| 2. L5F-269, flèches dans la file du suivi | fait | `relances/ColonneSuivi.jsx` passe sa file (étapes à faire, ordre servi, un lead une fois : `lienSuivi.js::fileDuSuivi`) à `relances/FicheACote.jsx`, qui la donne à la fiche ; `W/LeadWorkspace.jsx` garde les flèches quand le suivi passe sa file (`fileSuivi`). Tests : `pages/crm/RelancesDuJourWidget.file.test.jsx` (« L5F-269 les flèches de la fiche suivent la file du suivi… »), `W/LeadWorkspace.test.jsx` (« L5F-269 — le suivi passe SA file »), `features/crm/lienSuivi.test.mjs`. Trois fichiers d'autres sessions touchés : `ColonneSuivi.jsx`, `FicheACote.jsx` (suivi), `LeadWorkspace.jsx` (une condition). Non joué à l'écran |
| 3. Gardes signalées par la liste | vertes sur cette tête, sans rien changer | `check_api_shapes`, `check_liste_page1`, `check_frontend_query_params`, `check_routes_appelees` : code de sortie 0 chacune (jouées le 02/01). `e2e/activities.spec.js` : l'étape « onglet Activités » remplacée par l'ouverture du groupe « Origine et suivi » ; **non jouée** (Playwright pas lançable ici) |
| 4. Écritures sans `lock_version` | déjà corrigées | `features/crm/CallLogPopover.jsx:170`, `features/crm/relances/PanneauScriptAppel.jsx:245` |
| 5. Vitesse d'ouverture | mesuré ; rien à corriger dans la fiche ; le retard est dans la coque | voir ci-dessous |

**Vitesse d'ouverture (point 5).** Mesure : version de production (`vite preview`), Chromium, fiche en pleine page `/crm/leads/1`, API simulée, chaque réponse retardée de 300 ms pour voir les attentes en série (`docs/audits/l5-crm-fiche/essais/ouverture-fiche-requetes.js`). Pas l'ERP d'essai : les durées réelles ne sont pas mesurées.
- Fiche : `GET crm/leads/1/` part UNE fois. Dès sa réponse, 18 requêtes partent ENSEMBLE (15 `crm`/`ventes`/`records`, plus `custom-fields/definitions`, `uxviews/favoris`, `stock/produits`). Ensuite trois requêtes différées : `crm/motifs-perte` (une vague plus tard), `check-duplicates` (délai de frappe de 400 ms), `ville-statut` (700 ms). Total métier : 20 ; doublées : 0.
- Avant / après : 20 et 20. Je n'ai rien changé : aucune requête de la fiche n'est doublée ni en série évitable. (En mode développement tout paraît doublé : c'est le double montage de React, absent en production.)
- Le retard est AVANT la fiche : sa lecture ne part qu'après quatre allers-retours en série de la coque : `auth/me`, puis `auth/me` une seconde fois avec `messages-accueil/a-lire`, puis la vague de la coque (13 requêtes), puis seulement la fiche. Avec un serveur à 1 s par réponse, cela fait environ 4 s avant même de demander la fiche. Fichiers : `providers/SessionProvider.jsx:92` et `components/layout/Layout.jsx:134` (deux `fetchMe`). **Demande au propriétaire de la coque** : une seule lecture du compte, et monter la route sans attendre la vague de la coque. Le double `auth/me` vient peut-être de ma session simulée (pas de vraie connexion) : à confirmer sur l'ERP d'essai.
- `stock/produits` (catalogue entier) est lu à chaque ouverture de fiche : à différer à l'ouverture du devis (session écran, `W/DevisTab.jsx` ou son parent), non fait.

L5F-157 : inchangée, j'attends le signal de la session serveur (route `devis-auto` parquée) pour retirer `checkDevisAuto`.

- [x] L5F-218 flèches en pleine page. Nouveau fichier car : aucun fichier de test neuf (tests ajoutés à `LeadDetailPage.test.jsx` et `LeadsPage.parcours.test.jsx`).

## Cinquième poussée (02/01/2027) — réponse aux huit points de l'orchestrateur

Branche : tête de l'assemblage `origin/l5-crm-fiche/fiche` (`47eadd1b17`, qui contient `origin/main` et ma tête précédente) plus mes commits. Chemins sous `frontend/src/` ; W = `features/crm/workspace`, P = `pages/crm/leads`.

| Point | État | Preuve ou reste |
|---|---|---|
| 1. Fusion de `main` | fait | avance rapide sur l'assemblage, qui porte déjà la résolution de `tests_cad54_reattribution.py` et de `docs/CODEMAP.md` : je n'ai rien résolu ni régénéré moi-même |
| 2. `check_test_placement` | mes fichiers : verts | reste rouge pour UN fichier d'une autre session : `P/views/EtatVideVueLeads.test.jsx` (session « liste ») |
| 3. Écritures sans version | déjà corrigées dans l'assemblage, pas par moi | `features/crm/CallLogPopover.jsx:165-170` et `features/crm/relances/PanneauScriptAppel.jsx:215-222` lisent la fiche puis envoient `lock_version` |
| 4. Annuler un passage au Froid | déjà branché sur la fiche ; aucune route neuve à appeler | il n'existe PAS de route dédiée : le serveur a le service `fiche_ecritures.annuler_passage_au_froid` sans vue. Sur la fiche, « Annuler » après un Froid envoie `{ stage: <étape d'avant>, undo: true }`, que le serveur défait (`serializers_lead.py:1189`) : `W/useLeadDraft.changeStage.test.jsx` (« Annuler est offert une fois et renvoie l'étape d'origine avec `undo` »). **Demande serveur S-5** : si le suivi veut annuler hors de la fiche, exposer le service par une route ; je la brancherai dans `api/crmApi.js` |
| 5. L5F-268 | réception faite | la session écran lit déjà `lienSuivi.js` dans `W/PanneauAction.jsx:135` (étape montrée) et `W/LeadWorkspace.jsx:802` (pas de flèches d'une autre liste). Ajout : la fiche en pleine page ouverte avec `?file=suivi` revient à `/crm/relances` en fermant, et « Lead introuvable » y propose « Retour au suivi » : `P/LeadDetailPage.test.jsx` (« L5F-268 fiche ouverte depuis le suivi », 3 cas), `features/crm/lienSuivi.test.mjs`. Limite : l'émetteur (`relances/useFicheACote.js`) n'est ni sur `main` ni dans l'assemblage, seulement sur `origin/suivi/groupe7-pr` ; bout en bout non joué. En pleine page, l'adresse doit répéter `lead=<id>` pour que l'étape soit montrée |
| 5. L5F-269 | pas faite | aucune réponse du serveur ne porte l'ordre de la file : pas de flèches, comme la tâche le demande dans ce cas. Vaut aussi pour le défaut 5 des vérificateurs (218, pleine page) |
| 6. L5F-253 part fiche, L5F-185, L5F-284 | faits | 253 : `W/useLeadDraft.changeStage.test.jsx` (« L5F-253 ») ; 185 : `P/LeadExpressModal.test.jsx`, `W/sections/SectionsRender.test.jsx` (« L5F-185 ») ; 284 : `features/crm/stages.devisRetenu.test.jsx`, et son jumeau de la pastille ci-dessous. L5F-177 n'a pas de part fiche |
| 7. Pastille de puissance | lecture prête ; affichage à l'écran | `W/lectureConception.js` rend `enRecalcul` (clés `perimee` ou `etat: 'en_calcul'` sur `lead.conception`, celles que la route de la conception sert déjà) : `W/CarteConception.test.jsx` (« pastille de puissance : la fiche servie … »). **Demande serveur S-4** : poser ces deux clés sur `lead.conception`. **Demande écran E-8** : écrire « recalcul en cours » quand `enRecalcul` est vrai |
| 8. Verdicts des vérificateurs | pris dans mes fichiers | défaut 1 (pastille sur le devis le plus récent) : `W/lectureConception.js` ignore un devis servi qui n'est pas le `retenu` : `W/CarteConception.test.jsx` (« un brouillon postérieur au devis accepté… »). **Demande serveur S-6** : `ventes/selectors_calepinage.py::conception_pour_lead` devrait servir le devis retenu. 209 : commentaire `LeadForm` de `P/LeadDetailPage.jsx` retiré. 208 et 211 : déjà réglés dans l'assemblage. Hors de mes fichiers, non pris : 207, 210, 228, 233, 234, 243, 244, 287, défauts 2, 7, 8 |

L5F-157 : inchangée (fonction gardée tant que la route existe ; j'attends le signal de la session serveur).

Contrôles de la cinquième poussée (02/01/2027) : `npm run lint` : rien ; `npx vitest run` entier : 1 277 fichiers, 20 448 tests, **1 rouge hors de mes fichiers** : `P/LeadsPage.gestes.test.jsx:1037` (« la sortie de « Signé » vers le Froid », le choix de la raison n'est pas trouvé ; session « liste »). Rejoué seul deux fois : rouge ; rejoué avec la version de l'assemblage du seul fichier partagé que j'ai changé (`W/lectureConception.js`) : rouge aussi, donc déjà rouge dans l'assemblage `47eadd1b17`. `node --test` : 4 662 verts, 0 rouge ; build réussi ; gardes : routes, forme du code, doublons, choix déclarés, libellés du Froid, noms d'étape : verts ; placement des tests : 1 fichier d'une autre session (point 2). Playwright non joué.

## Où j'en suis (01/01/2027, quatrième poussée)

| Sujet | État | Preuve ou reste |
|---|---|---|
| L5F-157 | **suspendue, à finir avec le serveur** | `checkDevisAuto` rétabli dans `frontend/src/api/crmApi.js` : sans lui la garde `check_routes_appelees` est rouge (`/api/django/crm/leads/<>/devis-auto` sans appelant). Aucun écran ne l'appelle : la fiche lit `lead.devis_auto`. **Demande à la session serveur (S-3, décision D-ACRM-6)** : retirer ou parquer la route `leads/<id>/devis-auto` ; dans le même commit, retirer `checkDevisAuto` de `crmApi.js`. Le texte de la tâche (« sans toucher à la route du serveur ») ne peut pas être tenu avec la garde : à corriger en « retirer la fonction ET la route ». |
| L5F-185 | faite, partout | `pages/crm/leads/LeadExpressModal.test.jsx:191`, `pages/crm/leads/LeadsPage.parcours.test.jsx` (« L5F-185 : saisie express, numéro déjà connu »), `features/crm/workspace/sections/SectionsRender.test.jsx:55` |
| L5F-177 / 253, part fiche | 253 faite ; 177 n'a pas de part fiche | `features/crm/workspace/useLeadDraft.changeStage.test.jsx:118` : même fonction que la liste (`signesListe/annulerEtape.js`), 10 s. L5F-177 (nom en lien, « ⋯ ») ne touche que la carte de la liste. Non contrôlé à l'écran au téléphone. |
| L5F-268 | lecture faite, branchement non fait | `features/crm/lienSuivi.js` + `lienSuivi.test.mjs` ; reste au suivi (`relances/FicheACote.jsx` passe l'étape) et à l'écran (`LeadWorkspace` l'affiche) : voir §8 |
| L5F-269 | pas faite | aucune réponse du serveur ne porte l'ordre de la file : pas de flèches (§8) |
| Libellés du Froid | faits | `features/crm/workspace/IdentityRail.test.jsx:143` ; `check_raisons_froid.py` vert sur l'arbre réuni |
| L5S-252 | déjà tenue par L5F-291 | `lib/apps/ActiveAppContext.test.jsx:102` à `:104` |
| L5S-260 | faite | `features/crm/relances/PlanifierVisiteModal.test.jsx:226` |

Ma branche est maintenant la tête de la liste (`f1fef96ecc`, qui contenait déjà mon `e0b78ed555`) plus ce commit. `origin/main` (`778b48f9a1`) n'y est PAS fusionné : deux conflits hors de mes fichiers (`backend/django_core/apps/crm/tests_cad54_reattribution.py`, `docs/CODEMAP.md`), laissés à leurs propriétaires.
Gardes rouges sur cet arbre réuni, hors de mes fichiers : `check_forme_code` (`backend/django_core/apps/crm/cadence_reponses.py`, +4 lignes) ; `check_test_placement` (cinq tests neufs sans « Nouveau fichier car » : `workspace/LeadWorkspace.catalogueCi`, `.nomVide`, `.opposition`, `.questionnaire`, `pages/crm/leads/views/EtatVideVueLeads`).

Contrôles de cette poussée (arbre réuni, 02/01/2027) : `npm run lint` : rien ; `npx vitest run` entier : 1 277 fichiers, 20 388 tests, **1 rouge hors de mes fichiers** : `features/crm/workspace/ChiffresDossier.test.jsx:170` attend « 5,7 kWc · 1 brouillon » et reçoit « 4,56 ou 5,7 kWc · 1 brouillon » (session écran ; déjà rouge sur `f1fef96ecc`, mon commit n'y change que `crmApi.js` et ce rapport) ; `node --test` : 4 660 verts, 0 rouge ; build réussi ; `check_routes_appelees`, doublons, choix déclarés, libellés du Froid, noms d'étape : verts. `python scripts/ci_guards.py stage-names` lance aussi `scripts.tests.test_ci_guards`, rouge ici comme sur `main` seul (2 cas `TestControleBranche`, liés à cet environnement). Playwright non joué.

## 0. Tâches tenues pour finies (état au 01/01/2027, troisième groupe)

Chemins sous `frontend/src/`. W = `features/crm/workspace`, P = `pages/crm/leads`. Une tâche absente de cette liste n'est pas tenue pour finie : voir §8.

| Tâche | Test (fichier:ligne) | Limite connue |
|---|---|---|
| L5F-136 | `W/useLeadDraft.erreur400.test.jsx:294` ; `W/draftCore.test.mjs:447`, `:466`, `:474`, `:479` | — |
| L5F-137 | `W/useLeadDraft.erreur400.test.jsx:346` | — |
| L5F-138 | `W/useLeadDraft.erreur400.test.jsx:436` ; `W/draftCore.test.mjs:488` | — |
| L5F-139 | `W/useLeadDraft.erreur400.test.jsx:464` | — |
| L5F-140 | `W/useLeadDraft.erreur400.test.jsx:543` ; `W/draftCore.test.mjs:497`, `:503` | — |
| L5F-141 | `W/useLeadDraft.erreur400.test.jsx:631` | événement `online` réel non joué dans un navigateur |
| L5F-183 | `P/LeadExpressModal.test.jsx:160` ; `W/useLeadDraft.enregistrement.test.jsx:511` ; `W/draftCore.test.mjs:174` | — |
| L5F-185 | saisie courte `P/LeadExpressModal.test.jsx:191` ; « Ouvrir » depuis la liste `P/LeadsPage.parcours.test.jsx:799` ; formulaire complet `W/sections/SectionsRender.test.jsx:55` | — |
| L5F-204 | `W/draftCore.exports.test.mjs:50` | les composants importent encore depuis `draftCore.js` (demande E-4) |
| L5F-208 | `W/draftCore.test.mjs:534` | — |
| L5F-237 | `W/useLeadDraft.enregistrement.test.jsx:381` | `focusout` réel non joué dans un navigateur |
| L5F-253, part fiche | `W/useLeadDraft.changeStage.test.jsx:118` | liste et vue par étape : faites par la session « liste » |
| L5F-280, part moteur | `W/useLeadDraft.conflitVersion.test.jsx:108`, `:162`, `:315`, `:403`, `:483`, `:522`, `:554`, `:598` ; `W/draftCore.test.mjs:542` ; relance J+3 par le moteur `W/DevisTab.test.jsx:1973` | l'affichage du conflit est à l'écran (demande E-1) |
| L5F-286, test d'écran | `W/missingFields.test.mjs:34` | la correction est au serveur (lot 3) |
| L5F-294 (ferme 284) | `features/crm/stages.devisRetenu.test.jsx:51`, `:84` | — |
| L5F-297 | `api/crmApi.reporterRelance.test.js:15` | — |
| L5S-260 (demande du suivi) | `features/crm/relances/PlanifierVisiteModal.test.jsx:226` | — |
| Fiche lue une fois par lien `?lead=` | `P/LeadsPage.parcours.test.jsx:788` | — |
| Libellés du Froid | `W/IdentityRail.test.jsx:143` | `check_raisons_froid.py` passe au vert avec le serveur du lot 3 |

Parts faites, tâche non finie : L5F-236 (état « Modifié » : moteur fait, `W/useLeadDraft.enregistrement.test.jsx:448` ; affichage à l'écran), L5F-182 (fenêtre : `P/LeadExpressModal.test.jsx:77` ; « premier geste » : session « liste »), L5F-209 (part `patchServer` faite ; part `ContextRail` à l'écran), L5F-268 (lecture de l'adresse : `features/crm/lienSuivi.test.mjs` ; branchement : voir §8), puissance périmée (signal : `W/CarteConception.test.jsx:46` ; affichage : voir §8).

## 1. Tâches

| Tâche | État | Preuve (test) | Reste |
|---|---|---|---|
| L5F-280 (version lue envoyée, tri du refus) | fait, part moteur | CV:117 (version dans chaque écriture), CV:171 (tri champ par champ ; deux onglets même champ CV:172, champs différents CV:248, trois renvois au plus CV:306), CV:324 (réponse perdue), CV:412 (fiche reçue pendant la saisie), CV:492 (groupes), CV:531 (400 et version), CV:563 (quitter), CV:607 (brouillon de session), CV:684 (étape), CV:746 (deux personnes au hasard), CV:826, CV:842 | le bandeau de conflit est à l'écran (demande E-1) ; rejeu « deux onglets » sur l'ERP d'essai non fait ici |
| L5F-136 (champs qui voyagent ensemble) | fait | E4:303 ; DC:466, 474, 479 | — |
| L5F-137 (un champ refusé ne retient pas les autres) | fait | E4:355 (un refus puis deux requêtes en tout E4:365) | — |
| L5F-138 (enveloppe du refus) | fait | E4:445 ; DC:488 | — |
| L5F-139 (« Nom requis ») | fait | E4:473 | — |
| L5F-140 (reprises espacées, un seul message) | fait | E4:552 ; DC:497, 503 | — |
| L5F-141 (retour du réseau, refus de droit) | fait | E4:640 (`online` E4:647, 403 E4:673 et 683) | événement `online` réel non vérifié dans un navigateur |
| L5F-239 | remplacée par 279 + 280 | — | — |
| L5F-237 (quitter un champ envoie) | fait | EN:390 | `focusout` réel non vérifié dans un navigateur |
| L5F-236 (état « Modifié ») | part moteur faite | EN:457 ; DC:513, 528 | l'affichage est à l'écran (demande E-2) |
| L5F-297 (note du report de relance) | fait | `api/crmApi.reporterRelance.test.js:15` | — |
| L5F-294 (devis retenu = drapeau du serveur ; ferme 284, remplace 115) | fait | `features/crm/stages.devisRetenu.test.jsx:51` (fonction), `:85` liste, `:92` carte, `:96` fiche ; `features/crm/stages.test.mjs` | — |
| L5F-142 | pas refait : déjà dans la PR 1819 (`LeadWorkspace` reçoit `ficheLue`, `LeadDetailPage` vide la fiche préchargée) | — | à relire sur `main` une fois la PR 1819 fusionnée (elle ne l'est pas à l'heure de ce rapport) |
| L5F-286 (trace) | tracée : la cause est au serveur | voir §4, demande S-1 | correction serveur, hors de mes fichiers |
| L5F-204 (règles par section sorties de `draftCore.js`) | fait | gel posé avant : `features/crm/workspace/draftCore.exports.test.mjs:68` et `:73` | les composants importent encore depuis `draftCore.js` (demande E-4) |
| L5F-208 (actions et tranche mortes) | fait | `draftCore.exports.test.mjs:68` ; DC:534 | — |
| L5F-209, part `patchServer` | fait (`patchServer` retiré du moteur ; commentaires `LeadForm` du moteur retirés) | suite du moteur verte | parts `ContextRail` (demande E-6) ; commentaire `LeadForm` de `LeadDetailPage.jsx` laissé jusqu'à la fusion de la PR 1819, qui modifie ce fichier |
| L5F-182 (express : nom + un moyen de contact) | fait dans la fenêtre | `pages/crm/leads/LeadExpressModal.test.jsx:77` | « premier geste » et « Formulaire complet » : branchement dans `LeadsPage.jsx` (demande L-1) |
| L5F-183 (canal jamais « Visite » d'office) | fait (fenêtre express et fiche neuve) | `LeadExpressModal.test.jsx:160` ; EN:520 ; DC:541 | — |
| L5F-185 (doublon dès 8 chiffres) | fait dans la fenêtre express seulement | `LeadExpressModal.test.jsx:191` | « Ouvrir » n'apparaît que si `LeadsPage.jsx` passe `onOuvrirDoublon` (L-1) ; même règle dans le formulaire complet : `SectionContact.jsx` (demande E-5). **Non tenue en entier.** |
| L5F-184 | pas fait : `LeadsPage.jsx` m'est interdit | — | demande L-1 |
| L5F-268, part moteur de L5F-269 (E56) | **pas fait** | — | le suivi n'a pas livré SE18 : aucun écran n'émet `?lead=&file=suivi&etape=` sur `main` (`relances/EnteteEtape.jsx:41-53` ouvre encore `/crm/leads?lead=<id>`). SS22 est là (`backend/django_core/apps/crm/file_suivi.py`), l'ordre de la file aussi (`GET crm/relance-etapes/?scope=all&ordre=1`, clé `ordre`). Voir demande V-1. |

Rouge avant, vert après (ancien moteur rejoué contre les nouveaux tests) : 280 : 59 rouges sur 64 ; 136 : 14/14 ; 137 : 7/8 ; 138 : 4/4 ;
139 : 7/7 ; 140 : 7/11 ; 141 : 3/4 ; 237 : 7/9 ; 236 : 8/8 ; express : 14 rouges sur 18 ; 294 : « 90 000 MAD » au lieu de « 48 500 MAD ».

## 2. Ce que l'écran doit lire (`useLeadDraft`)

- `etatEnregistrement` : `'repos' | 'modifie' | 'enregistrement' | 'enregistre' | 'erreur' | 'conflit'`. **« Modifié » = `'modifie'`** (dès la frappe,
  sans attendre le délai). `'conflit'` passe avant tout autre état.
- `conflits` : `[{ champ, valeurServeur, valeurSaisie, groupe }]` — un champ en conflit n'est pas envoyé, la saisie reste à l'écran.
- `garderLaMienne(champ)` (la saisie repart ; pour `'stage'` rend `{ stage }` : l'écran rejoue son changement d'étape) et `prendreLaSienne(champ)`.
- Option `conflitsMontres` (défaut `false`) : tant que l'écran ne la passe pas à `true`, le moteur dit lui-même le conflit par un message
  « La fiche a changé depuis son ouverture. Rechargez-la avant d'enregistrer. », une fois par champ nouvellement disputé.
- `quitterChamp()` : pour un composant sans champ natif (les champs natifs sont déjà écoutés par `focusout`).
- `saveState`, `state.saveError`, `retry`, `leaveGuard` : inchangés de nom. `leaveGuard` rend `false` sans question tant qu'un conflit de champ reste.
- Retirés : `saveAnyway`, `dismissStale`, `patchServer`, `state.stale`, `state.bill`.
- Règles par section : `features/crm/workspace/reglesSections.js` (encore re-servies par `draftCore.js`).
- `crmApi.updateLead(id, data, config)`, `crmApi.reporterRelanceEtape(id, { rappel_le, rappel_heure, mode, note })`.
- `LeadExpressModal` : props facultatives `onOuvrirDoublon(lead)` et `onFormulaireComplet()`.

## 3. Décisions prises seule

1. Message de conflit dit par le moteur tant que l'écran n'a pas son bandeau (`conflitsMontres`), pour qu'un conflit ne soit jamais muet.
2. Un brouillon de session ancien (sans valeur de départ connue) repart comme avant.
3. Un conflit sur l'étape n'empêche pas de quitter la fiche ; un conflit de champ, si.
4. Un nom vidé est retenu à l'écran (« Nom requis ») et ne part pas au serveur.
5. Sortie de champ écoutée une fois sur le document (`focusout`), pas champ par champ.
6. 404 et 429 sont traités comme une panne (reprises espacées) — non couvert par un test.
7. Dernier canal choisi gardé sous la clé `l5f.lead.canal` ; l'ancienne clé est ignorée (elle a pu retenir « Visite »).
8. `draftCore.js` re-sert les règles de `reglesSections.js` (boucle d'import provisoire) pour ne toucher aucun composant.
9. **Fichiers de test hors de ma liste, données seulement** : L5F-294 et L5F-182 changent ce que le serveur et la fenêtre attendent ; pour
   que la suite reste verte j'ai ajouté `retenu: true` aux données de test (et un e-mail aux deux créations express), sans toucher une
   attente ni un composant : `features/crm/workspace/IdentityRail.test.jsx`, `IdentityRail.conception.test.jsx`,
   `pages/crm/leads/views/ForecastView.test.jsx`, `ListView.rendu.test.jsx`, `LeadCard.rendu.test.jsx`, `carteLead.test.js`,
   `pages/crm/leads/LeadsPage.serveurLent.test.jsx`, `LeadsPage.gestes.test.jsx`. La PR 1819 touche aussi `IdentityRail.test.jsx` et
   `LeadsPage.serveurLent.test.jsx`, sur d'autres lignes.
10. Un commentaire de `draftCore.js` a été reformulé : la garde `check_choices_declares` lit « copie de » comme une promesse d'alignement.

## 4. Demandes aux autres sessions

**Session écran**
- E-1 `LeadWorkspace.jsx:887-895` : le bandeau « Modifié par … » lit `state.stale`, `draft.dismissStale`, `draft.saveAnyway`, qui n'existent
  plus (il ne s'affiche donc jamais) : le retirer, construire le bandeau de conflit sur `draft.conflits` avec `garderLaMienne` /
  `prendreLaSienne`, et passer `conflitsMontres: true`. Tests d'écran déjà écrits, rouges : branche `origin/l5-crm-fiche/e-280-preparation`
  (`LeadWorkspace.conflitVersion.test.jsx`, `frontend/src/test/leadWorkspaceHarness.jsx`, plan `docs/audits/l5-crm-fiche/L5F-280-PLAN.md`).
  Le texte de L5F-280 et celui de L5F-302 (message actuel) sont à accorder.
- E-2 afficher « Modifié » quand `etatEnregistrement === 'modifie'` (L5F-236).
- E-3 « Prochaine action » (`relances/ProchaineAction.jsx:111`) n'a pas de prop `etape` et `actionDeLigne` (`ColonneSuivi.jsx:30`) n'est
  pas exportée : nécessaire pour L5F-268.
- E-4 importer les règles par section depuis `reglesSections.js` ; je retirerai alors le re-service de `draftCore.js`.
- E-5 `sections/SectionContact.jsx:50` : ne chercher un doublon qu'à partir de 8 chiffres (`.replace(/\D/g, '').length >= 8`), et
  `:118` libellé « Ouvrir », avec un test (fin de L5F-185).
- E-6 part `localComposer` / `localWa` de L5F-209 dans `ContextRail`.
- E-7 autres écritures de la fiche sans version envoyée : `CallLogPopover.jsx:162`, `relances/PanneauScriptAppel.jsx:215`,
  `IdentityRail.jsx:288`, `useEnvoiDevis.js:101`, `store/crmSlice.js:158`.

**Lot 2 (`pages/crm/leads/`)**
- L-1 `LeadsPage.jsx`, bloc `<LeadExpressModal>` (vers l. 632) : `onOuvrirDoublon={(lead) => { setShowExpressModal(false); onOpenDuplicate(lead.id) }}` ;
  `onFormulaireComplet={() => { setShowExpressModal(false); openNew() }}` ; L5F-184 : ouvrir la fiche du lead créé ; premier geste de
  « Nouveau lead » (`BarreLeads.jsx:299`, `LeadsPage.jsx` l. 514, 656 et `?new=1` l. 286).
- L-2 `hooks/useDuplicateCheck.js:24-27` n'annule pas une réponse en vol : une réponse périmée peut s'afficher.

**Serveur**
- S-1 L5F-286 : `backend/django_core/apps/crm/devis_auto.py:159-167` (`_ville_situee`) ne lit que `lead.ville` et ignore
  `ville_reference` ; utiliser `ville_effective(lead)` (`crm/devis_selectors.py:41-54`). Test proposé, `crm/tests_devis_auto.py`,
  classe `TestChampsManquants` : lead `ville` inconnue + `ville_reference` connue → `'ville'` absent de `champs_manquants`.
- S-2 `noter` et `log-interaction` devraient rendre `lock_version`, sinon l'écriture suivante de la fiche part avec une version dépassée
  et passe par un refus puis un renvoi.

**Suivi**
- V-1 livrer SE18 (L5S-158/159) : l'adresse `?lead=<id>&file=suivi&etape=<id>` émise depuis la file. Dès qu'elle existe, L5F-268 et la
  part moteur de L5F-269 se font dans `useDeepLinkedLead.js` (tests prévus : adresse complète, étape déjà faite, étape d'un autre lead
  ignorée, lead d'une autre société « introuvable », sans paramètre rien ne change, « Retour » ferme la fiche d'abord, pas de flèches
  tant que l'ordre n'est pas servi).

## 5. Contrôles de la dernière poussée (01/01/2027)

- `npx vitest run` (suite entière, dans `frontend/`) : 1 236 fichiers, 20 010 tests, 0 rouge.
- `node --test "src/**/*.test.mjs"` : 4 611 tests, 4 610 verts, 0 rouge, 1 sauté.
- `npm run build` : réussi. `eslint` sur `src/features/crm`, `src/pages/crm/leads`, `src/api` : rien.
- `python scripts/ci_guards.py stage-names` : les noms d'étape sont cohérents ; sur les 202 gardes, 4 sont sorties en code 1 dans ce conteneur :
  `check_forme_code` et `check_test_placement` (clone sans historique : rejouées après récupération de l'historique, vertes toutes les deux),
  et deux tests d'outils (`scripts.tests.test_nightly_qa_scripts`, `scripts.tests.test_ci_guards`, 1 et 2 cas) qui sont rouges à
  l'identique sur une copie propre de `origin/main` — pas de mon fait, non corrigés.
- Non vérifiable ici : rejeux sur l'ERP d'essai (« deux onglets », fiche réelle), `focusout` et `online` dans un vrai navigateur.
- Ajout après relecture : sans valeur de départ connue (fiche lue sans le champ), un champ que le refus du serveur NOMME dans
  `champs_changes` est un conflit (DC:542) ; c'est ce qui tient le test d'écran L5F-302 (`LeadWorkspace.test.jsx:63`).

## 6. Fichiers de test neufs (lus par la garde `scripts/check_test_placement.py`)

Même forme que `docs/audits/l5-crm-fiche/FILE-ECRAN-FAIT.md`. Le registre des tâches reste `TACHES.md` ; ces lignes ne font que justifier les fichiers.

- [x] L5F-280 La fiche envoie la version lue et trie le refus du serveur. Nouveau fichier car : `frontend/src/features/crm/workspace/useLeadDraft.conflitVersion.test.jsx` — le conflit de version est un sujet entier (64 cas) ; les trois fichiers de test du moteur existants (enregistrement, refus 400, étape) ont chacun le leur et dépassent déjà 500 lignes.
- [x] L5F-204 Les règles par section sortent de `draftCore.js`. Nouveau fichier car : `frontend/src/features/crm/workspace/draftCore.exports.test.mjs` — le gel de la liste des exports doit rester lisible seul et ne bouger que par décision ; mêlé aux 57 tests de comportement de `draftCore.test.mjs`, il serait retouché sans y penser.
- [x] L5F-297 La note du report de relance part au serveur. Nouveau fichier car : `frontend/src/api/crmApi.reporterRelance.test.js` — le seul test existant de `crmApi` (`crmApi.jalonsDevis.test.mjs`) tourne sous `node --test` sans simulacre d'`axios` ; celui-ci a besoin du simulacre de vitest.
- [x] L5F-294 Le devis retenu est celui que le serveur marque. Nouveau fichier car : `frontend/src/features/crm/stages.devisRetenu.test.jsx` — la tâche exige le même lead vu en liste, en carte et en fiche ; aucun fichier existant ne monte les trois, et `stages.test.mjs` (`node --test`) ne peut rien afficher.

## 7. Deuxième groupe (01/01/2027) — liste des leads et ajouts de l'orchestrateur

> **Périmé en partie.** Au groupe 3, tout ce qui touche `pages/crm/leads/`, `styles/lead/` et `e2e/` ci-dessous a été jeté au profit de la version de la session « liste » (voir §8). Restent de ce groupe : L5F-157, le test d'écran de L5F-286, les libellés du Froid, les listes de champs communes, la relance J+3 par le moteur, la fiche lue une fois.

Base : ma branche, fusionnée avec `origin/claude/focused-ramanujan-syzdet` (lot 2). `origin/main` n'y est pas encore fusionnée
(conflits du lot 2 en cours de résolution ailleurs).

| Tâche | État | Preuve | Reste |
|---|---|---|---|
| L5F-144, 145, 146 | déjà tenues (commits `a2041e24d0`, `a8da2f33d1`, `cba0d36c8e`) | `pages/crm/leads/LeadsPage.parcours.test.jsx:82-188` ; `bulk.test.mjs` ; `views/KanbanViewMemoStability.test.jsx:36,76`, `LeadsPage.etats.test.jsx:343` | `ux-bulk-edit-undo.spec.js` (Playwright) non lançable ici |
| L5F-148, 149 | déjà tenues (`e4765a354c`, `6cee6cb10f`) | `views/ListView.rendu.test.jsx:208-217` ; `tr.lv-row` et `data-lead-id` dans `views/LigneLead.jsx`, `.ie-cell` dans `components/InlineEdit.jsx:73` | specs Playwright non lancées |
| L5F-152 | déjà tenue (`8f090615df` : `LeadCardSouris.jsx`, `LeadCardDoigt.jsx`) | `views/LeadCard.rendu.test.jsx:345` | — |
| L5F-153 | déjà tenue (`02e22b08b8`) | `views/KanbanView.test.jsx:181-227` (Froid), `:485`, `:973` (recul), `LeadsPage.gestes.test.jsx:1023` (sortie de Signé) | — |
| L5F-154 | fait | `features/crm/stages.test.mjs` (`relanceEnRetard`, `toucheEnRetard`), `views/ListView.rendu.test.jsx`, `views/SigneDialogJour.test.jsx` | règle gardée : jamais « en retard » sur un lead perdu ; « aujourd'hui » = jour du Maroc ; le retard d'une touche de cadence est celui que dit le serveur |
| L5F-155 | fait pour les fichiers de la tâche | `features/crm/stages.test.mjs` (`nomLead`), `views/CarteView.test.jsx` | un seul ordre : « Nom Prénom », repli sur la société. Autres écritures du nom, hors de la tâche : `ArchivedSearchHint.jsx:6`, `CrmInsightsPanel.jsx:200`, `LeadDevisPanel.jsx:176` et `:556`, `DoublonsPanel.jsx:57` et `:123`, `LeadExpressModal.jsx:304` |
| L5F-156 | fait | `views/KanbanView.test.jsx` (absence de `StageMover`) ; `onArchive` retiré de la carte (jamais donné) | `StageMover` reste cité dans `features/kanban/*` et `lib/mutateWithUndo.adoption.test.mjs`, hors CRM |
| L5F-157 | fait | `grep -rn checkDevisAuto frontend/src` : rien ; build vert | — |
| L5F-158 | pas fait | — | exige l'ERP d'essai (trois passages par rôle). Texte périmé : `ecrans-reels.md` n'est plus dans l'arbre (commit `8c55b84963`). Texte proposé : « Fichiers : un rapport sous `docs/audits/l5-crm-fiche/`. Fini quand : tableau avant/après, trois passages par rôle, méthode de `ecrans-reels.md` (commit 8c55b84963). » |
| L5F-159 | partielle | la première page s'affiche seule, le reste suit par lots : `LeadsPage.serveurLent.test.jsx:452-490` | la mesure « 3 s, 20 requêtes » sur l'ERP d'essai |
| L5F-160 | fait | `LeadsPage.parcours.test.jsx`, cas « L5F-160 » (doublons, délai de contact, modèles, responsables : aucun avant la première page) | — |
| L5F-161 | pas fait, cause hors CRM | `hooks/useApprobationsCount.js:44` est appelé sans partage par `Sidebar.jsx:125` et `NotificationBell.jsx:257` (résumé d'attention lu deux fois) ; identité : un seul appel dans le code | part chez le propriétaire de la coque. Texte proposé : « Fichiers : `src/hooks/useApprobationsCount.js`. Fini quand : test : les deux montées ensemble font 1 appel ; relevé réseau sur l'ERP d'essai. » |
| L5F-182, part liste | fait | `LeadsPage.parcours.test.jsx`, bloc « la saisie courte d'abord » (bureau, téléphone, `?new=1`) | ce qui est déjà tapé n'est pas repris dans le formulaire complet ; l'entrée « Saisie express » du menu ⋯ fait doublon |
| L5F-184 | fait | même bloc : la fiche du lead créé s'ouvre sans relire la liste ; « Créer un autre » dans le message « Lead créé » (10 s) | — |
| L5F-185, part liste | fait | même bloc : « Ouvrir » ouvre la fiche trouvée | même règle dans le formulaire complet : `sections/SectionContact.jsx` (demande E-5, inchangée) |
| L5F-186 | fait au bureau, thème clair | `views/ListViewFeuilleStyle.test.mjs` (2 cas neufs) ; mesure dans la page : 41 textes sous 4,5 → 0 ; contour de recherche 1,0 → 3,19 ; focus sous 3 → 0 | thème sombre et téléphone non mesurés ; coque (hors fichiers) : placeholder de la recherche globale 3,42, focus de la recherche globale 1,03 et de la barre latérale 2,23-2,34. **À montrer à Reda** : contour de la recherche, ligne archivée et carte perdue qui ne pâlissent plus, étoile vide ☆ |
| L5F-187 | fait | `LeadsBoardFeuilleStyle.test.mjs` ; comptage sur capture : 1 bouton d'action plein (« Nouveau lead », bleu nuit), or plein 1 → 0, couleurs vives 0,31-0,39 % ; légende de la carte : pastilles 10×10, écart 16 | la méthode des 2,44 % de la maquette n'est pas connue : « vive » = saturation et valeur ≥ 0,5 (notre définition) |
| L5F-188 | fait | `LeadsPage.etats.test.jsx`, `LeadsBoardFeuilleStyle.test.mjs` ; mesure par boîtes : rien avant 1 s, en-tête et 3 premières lignes identiques, durées 120-180 ms, 0 avec « moins de mouvement » | pas de film ; `ListView` n'est plus chargée à part (le morceau principal grossit) ; les autres vues peuvent encore montrer « Chargement de la vue… » |
| L5F-189 | fait | `views/ListView.rendu.test.jsx`, `views/LeadCard.rendu.test.jsx` ; `views/TexteLibre.jsx` isole les numéros dans un texte arabe | un numéro local reste « 06 12 34 56 78 » (règle de `formatPhoneMA`) ; coupe des noms longs non vérifiée à l'écran |
| L5F-286 | test d'écran écrit | `features/crm/workspace/missingFields.test.mjs`, cas « ville rattachée à une voisine » | la correction est au serveur (`origin/l5-crm-fiche/lot-3-serveur`, `657adc579a`) |

**Ajouts de l'orchestrateur**
- Libellés du Froid : `raisonsFroid.js`, `BadgeParcage.jsx`, `IdentityRail.test.jsx:143` portent les mots du serveur du lot 3. `check_raisons_froid.py` sort 0
  contre `models.py` de `origin/l5-crm-fiche/lot-3-serveur` ; **il sort 1 sur ma branche seule** (son serveur a encore les anciens mots) : vert dès la refusion avec le lot 3.
- `check_duplicats_litteraux.py` : vert. Les deux suites de champs communes sont dans `workspace/champsLead.js` ; l'aide de temps des trois tests du moteur est dans `test/tempsParPas.js`.
- `useEnvoiDevis.js` : dans la fiche, la relance J+3 passe par le moteur (`poserRelance` → action `set-field`), donc avec la version lue (`DevisTab.test.jsx`, cas « relance J+3 »). Le panneau de la liste (`LeadDevisPanel.jsx`) écrit encore sans version : il n'a pas de moteur.
- L5F-284 / `stages.js` : `devisRetenu` ne contient plus aucune règle depuis le premier groupe (`stages.devisRetenu.test.jsx:51`).
- Essai à l'écran : (a) nom seul refusé et fiche créée ouverte : faits (L5F-182, 184) ; (b) fiche lue deux fois par le lien `?lead=<id>` : corrigé dans `useDeepLinkedLead.js` et `LeadsPage.jsx` (`LeadsPage.parcours.test.jsx`, « lit la fiche UNE fois », rouge avant : 2 lectures) ; (c) ancienne puissance affichée après rechargement sans dire qu'un calcul est en cours : pas dans mes fichiers, non traité.
- Demandes du suivi : n° 7 (libellés) fait côté écran ; n° 5 et 8 (`CadenceFrise.jsx`) et n° 6 (annuler un passage au Froid) ne sont pas dans mes fichiers.

**Décisions prises seule (groupe 2)**
1. Sept tests Playwright (`frontend/e2e/helpers.js`, `leads.spec.js`, `doublons.spec.js`, `parcours-budget.spec.js`, `acceptation/alea.spec.js`, `aerr2.spec.js`, `aerr7.spec.js`) cliquent « Formulaire complet » après « Nouveau lead » ; non lancés ici.
2. Un lead perdu affiche « Perdu » dans la colonne de relance de la liste, jamais « en retard ».
3. `DevisTab.jsx` (une ligne) et `CallNudgeDesktop.ez2.test.jsx` (deux attentes) touchés hors de ma liste, pour la relance par le moteur et le numéro groupé.

- [x] (jeté au groupe 3) L5F-154 « Relance en retard » et « aujourd'hui » écrits une fois. Nouveau fichier car : `frontend/src/pages/crm/leads/views/SigneDialogJour.test.jsx` — le seul test existant de `SigneDialog` appartient à une autre session, et ce cas (le jour proposé suit le jour du Maroc) ne va avec aucun test des vues.

**Contrôles du groupe 2 (01/01/2027, arbre refusionné avec le lot 2 à `d27a278db1`)**
- `npx vitest run` (suite entière) : 1 238 fichiers, 20 057 tests ; 1 rouge à la première passe (`LeadsPage.parcours.test.jsx`, ancienne attente du lien `?lead=` qui supposait la seconde lecture), corrigé, fichier rejoué deux fois : 82 sur 82.
- `node --test "src/**/*.test.mjs"` : 4 622 tests, 4 621 verts, 0 rouge, 1 sauté. `npm run build` : réussi. `eslint src e2e` : rien.
- Gardes : noms d'étape, choix déclarés, forme du code, placement des tests, doublons : verts. `check_raisons_froid.py` : rouge sur cette branche seule, vert contre le serveur du lot 3 (voir plus haut).
- Non lancés ici : les tests Playwright (`frontend/e2e`), aucun rejeu sur l'ERP d'essai.

## 8. Troisième groupe (01/01/2027) — après la fusion de la PR 1819 et du lot 3 de la liste

Base : `origin/main` à `0bf8ae9939` fusionné, puis `origin/claude/focused-ramanujan-syzdet` à `0e5b632395` (lot 3 de la liste).

**Ce que j'ai jeté (la version de la session « liste » est gardée)**
- Tout mon groupe 2 dans `pages/crm/leads/` : `LeadsPage.jsx` (saisie courte d'abord, message « Lead créé » avec « Créer un autre », lectures annexes après la première page), `useGestesLead.js`, `nomLeadModale.js`, `SigneDialog.jsx`, `signeIntercept.js`, les vues (`views/*`), `views/TexteLibre.jsx` et `views/SigneDialogJour.test.jsx` (supprimés), les tests `LeadsPage.*` et des feuilles de style.
- Mes quatre feuilles `styles/lead/20`, `23`, `24`, `30` et mes sept fichiers `e2e/`.
- Dans `features/crm/stages.js` : les ajouts du groupe 2 (`nomLead`, `toucheEnRetard`, `relanceEnRetard` avec `rappelSeul`) ; le fichier est celui de `main` plus `devisRetenu` (L5F-294).
- Conséquence : L5F-154, 155, 156, 158 à 161, 184, 186 à 189 ne sont plus tenues par moi ; leur preuve est dans `RAPPORT-LOT-3-LISTE.md`.

**Ce que j'ai remis par-dessus sa version, dans ses fichiers (trois raccords, à garder ou à reprendre par elle)**
- `P/LeadsPage.jsx` : `onOpenDuplicate(id, apres)` marque la fiche lue et ferme la saisie courte une fois la fiche lue ; `ficheLue` passé à la fiche (une seule lecture de `leads/<id>/`).
- `P/ModalesLeads.jsx` : `onOuvrirDoublon` passé à la saisie courte (L5F-185).
- Tests de ses fichiers adaptés à deux règles déjà livrées : un moyen de contact à la création courte (L5F-182), devis retenu marqué par le serveur (L5F-294) : `LeadsPage.gestes`, `.parcours`, `.serveurLent`, `views/ForecastView`, `LeadCard.rendu`, `ListView.rendu`, `carteLead`. Sans cela 13 de ses tests étaient rouges une fois réunis avec le moteur.

| Sujet | État | Preuve | Reste |
|---|---|---|---|
| L5F-185, partout | fait | règle unique `features/crm/doublonsLead.js` lue par la saisie courte et par `W/sections/SectionContact.jsx` ; tests cités au §0 | `IdentityRail.jsx` lit encore `useDuplicateCheck` sans seuil (rail de la fiche, pas un formulaire) |
| L5F-253, part fiche | fait | la fiche appelle `features/crm/signesListe/annulerEtape.js` : « Passée de X à Y », nom du lead dessous, 10 s | contrôle à l'écran (téléphone) non fait |
| L5F-155, part moteur | fait | le message de la fiche écrit nom puis prénom (`W/useLeadDraft.changeStage.test.jsx:118`) ; commentaire mort de `stages.js:144` corrigé | `stages.js:211` (`nomAffiche`, tri) garde sa fonction locale : même ordre |
| L5S-252 (menu CRM par rôle) | déjà fait par L5F-291 | `lib/apps/ActiveAppContext.test.jsx:102` à `:104` ; `features/crm/module.config.jsx:142-143` (`visibleSi`) | rien |
| L5S-260 | fait | `features/crm/relances/PlanifierVisiteModal.test.jsx:226` | — |
| Puissance périmée après changement de facture | signal fait, affichage non fait | cause : la pastille du rail lit `lead.conception.kwc`, qui ne porte pas `perimee` ; la carte « Conception », elle, le dit. Signal : `useConceptionEnRecalcul(leadId)` dans `W/useConceptionLead.js`, test `W/CarteConception.test.jsx:46` | `IdentityRail.jsx:390` (session écran) : `const enRecalcul = useConceptionEnRecalcul(leadId)` puis « · recalcul en cours » après `kwcTexte`. Le fichier est au plafond de lignes : je ne l'ai pas touché |
| L5F-268 | lecture faite, branchement non fait | l'adresse EST émise sur `origin/suivi/groupe7-pr` (`relances/useFicheACote.js:23`), mais sur la page du suivi elle-même, qui monte la vraie fiche à côté (`relances/FicheACote.jsx`) et gère déjà l'ouverture, « introuvable » et le retour. Lecture prête : `features/crm/lienSuivi.js` (`lireLienSuivi`, `etapeDuLien`), tests `features/crm/lienSuivi.test.mjs` | au suivi : passer `etapeSuivi={fiche.etape}` à `LeadWorkspace` dans `FicheACote.jsx` ; à l'écran : `LeadWorkspace` reçoit `etapeSuivi` et montre `etapeDuLien(...)` dans « Prochaine action » |
| L5F-269 | pas fait | l'ordre de la file vit dans l'état de `relances/ColonneSuivi.jsx` (`ordre`), aucune réponse du serveur ne le porte : pas de nom à donner, donc pas de flèches (c'est ce que la tâche demande dans ce cas) | le suivi nomme la réponse qui porte l'ordre |

**Textes de tâche à corriger (proposés)**
- L5F-268 : « Quand le suivi monte la fiche à côté de sa file (`relances/FicheACote.jsx`), il lui passe l'étape de l'adresse ; la fiche la montre dans « Prochaine action » (`lienSuivi.js`). L'ouverture, « introuvable » et le retour sont au suivi (L5S-158). Fichiers : `relances/FicheACote.jsx`, `workspace/LeadWorkspace.jsx`. »
- L5S-252 : à cocher, déjà tenue par L5F-291.

**Décisions prises seule (groupe 3)**
- Le nom du lead est passé en précision sous « Passée de X à Y » plutôt que dans le message : le message reste le même que dans la liste.
- Dans le formulaire complet, le bouton du doublon se lit « Ouvrir <nom> », comme dans la saisie courte.
- Je n'ai pas touché `IdentityRail.jsx` ni `LeadWorkspace.jsx` (session écran) : demandes écrites ci-dessus.

- [x] L5F-268 lecture de l'adresse du suivi. Nouveau fichier car : `frontend/src/features/crm/lienSuivi.test.mjs`

**Contrôles du groupe 3 (01/01/2027)**
- `npx vitest run` (suite entière) : 1 237 fichiers, 20 055 tests ; 3 rouges à cette passe, tous des attentes à adapter à mes deux changements (message « Passée de X à Y », règle du doublon) : `W/LeadWorkspace.test.jsx` (2), `P/LeadsPage.serveurLent.test.jsx` (1). Corrigés, puis `src/features/crm`, `src/pages/crm`, `src/api`, `src/hooks`, `src/test` rejoués : 203 fichiers, 3 844 tests verts. La suite entière n'a pas été relancée après ces corrections.
- `node --test "src/**/*.test.mjs"` : 4 625 tests, 1 rouge (`hooks/useDuplicateCheckWiring.test.mjs`, qui lisait l'ancien import de `SectionContact.jsx`), corrigé : 4 sur 4 dans ce fichier.
- `npm run build` : réussi. `eslint src e2e` : rien.
- Gardes : forme du code, placement des tests, doublons, choix déclarés, noms d'étape : verts. `check_raisons_froid.py` : rouge sur cette branche seule (le serveur du lot 3 porte les nouveaux libellés).
- Non lancés : les tests Playwright, aucun rejeu sur l'ERP d'essai.

**Après refusion de la liste à `f4f9ec12e2` (lot 3 serveur compris)** : aucun conflit. Dossiers CRM, `api` et `hooks` : 200 fichiers, 3 831 tests verts ; `node --test` : 4 627 verts, 0 rouge ; build réussi ; lint : rien ; gardes vertes, **`check_raisons_froid.py` comprise** (mêmes codes, mêmes libellés). Suite entière non relancée sur cet arbre.
