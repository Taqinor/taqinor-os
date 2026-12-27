# Comprendre la fiche du lead — lane « ecran-fiche »

Surface : `frontend/src/features/crm/workspace/**`, route `/crm/leads/:id`, fichiers de `features/crm/` importés par la fiche.
Méthode : lecture seule (Read, Grep, git grep) et un script Node hors dépôt sur `draftCore.js`.
Non fait : aucun test lancé (pas de `node_modules` dans ce worktree), aucun écran ouvert, aucune analyse des blocs suivi/cadence (cités comme frontière), aucun traçage des écritures côté serveur (webhook, tâches, signaux).
Abréviations : `ws/` = `frontend/src/features/crm/workspace/`, `crm/` = `frontend/src/features/crm/`.

## 0. Constats à traiter avant toute restructuration

| # | Constat | Niveau de preuve |
|---|---|---|
| C1 | **Création d'un lead : « Ne plus contacter », le lien Google Maps et la ville de rattachement sont perdus sans message.** | Exécuté (charge utile), le serveur n'a pas été appelé |
| C2 | Autosauvegarde en boucle après une panne réseau ou une réponse 403/500 : nouvel essai environ toutes les 1,5 s, avec un toast à chaque fois. | Déduit du code, non exécuté |
| C3 | Dépôt public : des commentaires de code portent le nom d'un lead réel (note d'incident du 02/10/2026). | Lu |
| C4 | Plusieurs écritures contournent le moteur d'enregistrement (liste en (c)). | git grep |

### C1 — détail

- `ws/useLeadDraft.js::createPayload` fait `toPayload(currentFields(state))`.
- `ws/draftCore.js::currentFields` n'itère que `TRACKED_KEYS`, qui ne contient ni `ne_plus_contacter`, ni `lien_maps`, ni `ville_reference`.
- En édition, `draftCore.js::dirtyKeys` itère `Object.keys(draft)` : les trois champs partent donc bien. Le défaut ne touche que la création.
- La case « Ne plus contacter » (`ws/sections/SectionPipeline.jsx`, case `neplusContacter`) et le champ `#lf-lien-maps` (`ws/sections/SectionContact.jsx`) sont affichés sans condition de mode.
- Exécution (script Node qui importe `draftCore.js` : `initState` création, puis `SET_FIELD` sur `nom` et les trois champs) :

```
create payload has nom true X
create payload has ne_plus_contacter false
create payload has ville_reference false
create payload has lien_maps false
dirtyKeys (edit-like) [ 'ne_plus_contacter', 'ville_reference', 'lien_maps' ]
in sections but NOT in TRACKED_KEYS: ville_reference, lien_maps, ne_plus_contacter
```

- Effet : le serveur reçoit un POST sans la clé et applique le défaut du modèle (`apps/crm/models.py::Lead.ne_plus_contacter` = False). La garde de cadence lit ce champ (`apps/crm/cadence_plan.py`) : elle ne bloque donc pas ce lead. Non vérifié : si une cadence démarre seule à la création.
- Nuance : les coordonnées obtenues par « Lien → GPS » sont bien envoyées (`gps_lat`, `gps_lng` sont suivis) ; c'est le lien lui-même qui est perdu.
- Aucun test ne le couvre (aucun fichier `ws/*.test.*` ne cite `createPayload`).

## (a) Inventaire

Total `ws/` hors tests : 13 691 lignes. Tests de `ws/` : 70 fichiers, 14 280 lignes.

### Les 10 plus gros

| Lignes | Fichier (`ws/`) | Rôle |
|---|---|---|
| 1199 | `LeadWorkspace.jsx` | Coquille : trois enveloppes, barre haute, puce d'enregistrement, file J/K, actions, archive, étape, création |
| 1075 | `IdentityRail.jsx` | Rail gauche : bannières doublon/client/segment, identité, étape, score, responsable, actions |
| 992 | `sections/SectionEnergie.jsx` | Trois sections : Énergie, Équipements, Pompage |
| 828 | `draftCore.js` | Réducteur pur du brouillon, listes de champs, fabrication de la charge utile |
| 737 | `sections/SectionPro.jsx` | Section professionnelle (commercial/industriel) |
| 736 | `sections/SectionPipeline.jsx` | Section Suivi commercial (dont blocs cadence, frontière) |
| 633 | `DevisTab.jsx` | Onglet Devis : devis auto, cartes devis, WhatsApp, chantier |
| 602 | `useLeadDraft.js` | Autosauvegarde, file d'écriture par lead, miroir de session, gardes de sortie |
| 471 | `sections/CadenceFrise.jsx` | Frise de cadence (frontière) |
| 409 | `sections/SectionDivers.jsx` | Compléments, Origine, Questionnaire web, `ChampSite` |

### Le reste de `ws/`

| Lignes | Fichier | Rôle |
|---|---|---|
| 383 | `fieldLabels.js` | Libellés des champs et des sections, champs « pending » |
| 382 | `TimelineTab.jsx` | Historique, jalons devis, points de contact, composeur de note |
| 366 | `SectionsPane.jsx` | Liste ordonnée des sections, repli, nav à puces, lecture seule |
| 364 / 259 | `EnvoiDevisDialog.jsx` / `useEnvoiDevis.js` | Dialogue « Envoyer au client » et son état |
| 342 | `CarteConception.jsx` | Carte « Conception » (résultat du moteur) |
| 308 | `sections/SectionContact.jsx` | Section Contact |
| 292 | `ContextRail.jsx` | Rail droit à onglets |
| 248 / 139 | `QuestionnaireDialog.jsx` / `questionnaireLink.js` | Envoi d'un questionnaire au client |
| 233 | `VisiteTab.jsx` | Onglet Visite (frontière visites) |
| 228 | `sections/VilleCheckDialog.jsx` | Rattachement de la ville sur carte |
| 212 | `sections/SectionSite.jsx` | Section Toiture / site |
| 200 | `sections/SectionVisite.jsx` | Section Visite (frontière) |
| 168 | `devisTabLogique.js` | Règles pures de l'onglet Devis |
| 159 / 104 / 96 / 129 | `traceToit.js`, `photoToit.js`, `PhotoToitOverlay.jsx`, `sections/TraceToitClient.jsx` | Dessin et photo du toit du client |
| 158 / 119 / 42 | `sections/JournalRelance.jsx`, `ArbreHistorique.jsx`, `arbreEntree.js` | Journal et arbre d'historique |
| 134 / 55 | `missingFields.js` / `jumpToField.js` | « Ce qui manque » et saut vers un champ |
| 128 / 23 | `useConceptionLead.js` / `useBrouillonsConception.js` | Lecture partagée de la conception |
| 112 / 45 / 37 | `StageControl.jsx`, `rotting.js`, `BadgeParcage.jsx` | Étape, ancienneté, parcage |
| 96 / 73 | `leadPrefetch.js` / `useHistoriqueLead.js` | Préchargement J/K ; relecture de l'historique toutes les 30 s |
| 95 / 94 / 89 | `ChampDecimal.jsx`, `CinClientLie.jsx`, `RecontactFroid.jsx` | Saisie décimale, CIN du client lié, recontact d'un lead Froid |
| 44 / 21 / 17 / 15 | `timelineFiltres.js`, `useCardPaste.js`, `sections/SelectEnum.jsx`, `enumOptions.js` | Utilitaires |

### Hors `ws/`, utilisés par la fiche

`pages/crm/leads/LeadDetailPage.jsx` (156), `crm/CallLogPopover.jsx` (463), `crm/stages.js` (385), `crm/store/crmSlice.js` (321), `ConcurrentsPerte.jsx` (229, route séparée), `module.config.jsx` (172), `companyLookup.js` (70), `confirmRecul.js` (67), `ScoreBadge.jsx` (59), `useSaisieCourte.jsx` (53), `useCanaux.js` (52), `bulk.js` (76), `RaisonFroidDialog.jsx` (32), `useRaisonFroid.jsx` (25), `raisonsFroid.js` (25), `scoreTooltip.js` (17), `rechercheEntreprises.js` (15), et `providers/focusedRecordShortcuts.jsx`.
La fiche importe aussi depuis `pages/crm/leads/` : `LeadDevisPanel`, `SigneDialog`, `PlanActiviteDialog`, `ConvertirClientDialog`, `AppointmentBooker`, et depuis `features/ventes`, `features/stock`, `features/calepinage`.

Frontière suivi (citée, non analysée) : `crm/relances/` — `RelanceEtapeRow.jsx` (1856), `PanneauScriptAppel.jsx` (907), `appelGuidance.js` (902).

## (b) Carte de l'écran

### Entrées

- Route `/crm/leads/:id` (`crm/module.config.jsx`) → `LeadDetailPage` : `crmApi.getLead`, puis `LeadWorkspace variant="page"`. États : chargement, 403 (`RefusDeDroit`), 404, « Lecture impossible » + Réessayer. `?champ=<champ>` saute au champ.
- Liste et kanban : `pages/crm/leads/LeadsPage.jsx` ouvre la même coquille par `?lead=` (dialogue, ou feuille basse sur téléphone). La file J/K n'existe que là : la page `/crm/leads/:id` ne reçoit pas `leadsQueue`.

### Zones

1. Barre haute : précédent/suivant et position, titre, « Archivé », « Contexte » (tablette), puce d'enregistrement, fermer.
2. Bandeaux : « Brouillon restauré », « Modifié par X » (Revoir / Enregistrer quand même), relecture impossible.
3. Corps : `IdentityRail` | `SectionsPane` | `ContextRail` (bureau), `ContextRail` en feuille à droite (tablette).
4. Téléphone : barre du pouce Appeler / WhatsApp (masqué si opposition) / Note.
5. Création : sections seules, « Créer un autre », Annuler, « Créer le lead ».

### Rail identité (dans l'ordre)

| Bloc | Éditable | API |
|---|---|---|
| Bannière doublons + fusion | action | `getLeadDuplicates`, `mergeLeads` (POST `/crm/leads/:id/merge/`) |
| Client existant / client lié, écart, CIN | action, CIN éditable | `getLeadClientMatch`, `synchroniserClient`, `getClient` + `patchClient` |
| Incohérence de segment | bouton | `updateLead` direct (`type_installation`) |
| En-tête, `StageControl`, parcage, recontact Froid | étape éditable | PATCH `stage` via `useLeadDraft::changeStage` ; `recontacterLead` |
| Score (« /100 » en dur) | non | données du lead |
| Liens tél / mail / carte | non | — |
| Responsable (droit `crm_reassign`), Prochaine action, « Relance le » | oui | brouillon → PATCH |
| Puces toit / facture / Prêt à deviser / kWc / « Vient de la pub » | non | données du lead |
| Montant estimé, calepinage, canal, dernier échange | liens | `latestDevisTotal`, `calepinageApi` |
| Actions : WhatsApp, Devis auto, calepinage, menu « ⋯ » | actions | `onAction` de `LeadWorkspace` |
| Dialogue Appel | frontière | `CadenceFrise`, `PanneauScriptAppel` |

### Sections du centre (ordre de `SectionsPane`)

Toutes lisent `GET /crm/leads/:id/` et écrivent par le brouillon (`PATCH /crm/leads/:id/`, clés modifiées seulement), sauf mention. Sans le droit `crm_modifier`, elles sont en lecture seule.

| # | Section (condition) | Champs dans l'ordre | Lectures et écritures propres |
|---|---|---|---|
| 1 | Contact | Nom*, Prénom, Téléphone, WhatsApp, Ville, Email, Société, Adresse, GPS lat/long, ICE (non pro), Lien Google Maps + « Lien → GPS » / « Adresse → GPS », « Voir sur la carte » | `villeStatut`, `resoudreGps` (n'écrivent rien) ; `pii_masked` désactive téléphone, WhatsApp, email, adresse, GPS, lien |
| 2 | Suivi commercial | Type d'installation, Responsable, Relance le, [blocs cadence, standby, frise ou arbre + journal : frontière], Montant estimé, Clôture prévue, Priorité, Canal, Frein, Accroche, Civilité, Langue, Tags, Contact secondaire (nom, tél), Préférence de contact, badge « Rappel demandé », Perdu ?, Ne plus contacter, Motif de perte | `initialiserRelance`, `arreterCadence`, `getRelanceEtapesLead`, `resumeAssocie`, `ventesApi.getDevis` |
| 3 | Professionnel (commercial, industriel) | Facture et conso (tranche déclarée en lecture seule, relevé 12 mois), Raccordement (tension, phases, contrat, option BT, puissance souscrite, max appelée, charge moyenne), Activité et rythme (horaires, questions par catégorie, fermeture, hors horaires), Surface, Décideur, Site et énergie (groupe, PV existant, cos phi industriel), Société (ICE, RC, IF, siège, TVA), note d'audit 47-09 (lecture seule), visite avant devis (frontière) | `PlanifierVisiteModal` |
| 4 | Énergie | Facture hiver, « couvre » 1 ou 2 mois (état local, divisé par 2), été différent, facture été, conso kWh ; si non pro : tarif/tranche (texte libre, lu par aucun calcul), raccordement ; si pro : lien vers section 3 ; loi 82-21 ; distributeur, kWh (`ChampSite`) | brouillon |
| 5 | Équipements (non pro) | Occupation de jour, piscine (pompe kW, heures, créneau), véhicule électrique (km, chargeur, créneau, statut), climatisation, chauffe-eau, puces « à demander » | brouillon |
| 6 | Pompage (agricole) | Énergie actuelle (alimentation, butane, carburant, électricité), Eau (source, niveaux, profondeur, débit forage), Besoin (besoin, débit, HMT, culture, surface, irrigation), Pompe actuelle et site (CV, type, débit, heures, mode, kW, tension, phases, distance), Règles et aides (projet, autorisation, compteur, FDA, décideur) | brouillon ; provenance depuis `server.entrees_pompage` |
| 7 | Toiture / site | Références proches (agricole, lecture), tracé client (lecture), type de toiture, surface, kWc souhaité, batterie, orientation, inclinaison, ombrage, notes, structure, étages | `getLeadReferencesProches` |
| 8 | Visite | liste des visites, visite prévue le, effectuée, notes, prise de RDV | `getLeadVisites` (frontière) |
| 9 | Origine (lead web) | champs web en lecture seule | — |
| 10 | Questionnaire (données web) | réponses en lecture seule | — |
| 11 | Compléments | Note générale, champs personnalisés, Qualification (propriété, financement, délai, âge du toit), Dossier de subvention (agricole) | `CustomFieldsInput module="lead"` |

Champs déclarés sans saisie dans ces sections : `type_bien`, `objectif_projet`, `devis_concurrents` sont marqués `pending: 'PanneauScriptAppel (CAD152/153)'` dans `ws/fieldLabels.js` ; ils ne se saisissent que dans le panneau d'appel (frontière).

### Rail contexte

Carte « Conception » au-dessus, puis 6 onglets (l'en-tête du fichier en annonce 4) : Historique (défaut), Devis, Playbook, Activités, Pièces, Visite. Onglet mémorisé en `sessionStorage` `taqinor.lw.contextTab` ; `?onglet=` consommé puis retiré.

| Onglet | Lit | Écrit |
|---|---|---|
| Historique | `server.chatter_recent` / `historique`, `getLeadJalonsDevis`, `getLeadPointsContact` | POST `/noter/`, `/activites/:aid/epingler/`, `createPointContact`, journal d'appel (`CallLogPopover`, qui fait aussi un `updateLead`) |
| Devis | devis du lead, conception, `whatsappDevisApercu` (sans effet) | devis auto, `noterLead`, `whatsappDevis`, lien de partage, email, `updateLead(relance_date)`, création de chantier |
| Playbook, Activités, Pièces | composants partagés (`pages/`) | leurs propres API |
| Visite | `VisiteTab` (frontière) | frontière |

Aucun `prix_achat` ni marge vu dans `DevisTab.jsx`.

## (c) Moteur d'enregistrement

- État : `server` (dernière lecture) + `draft` (clés modifiées) + `inflight` (envoi en cours). Réducteur pur dans `draftCore.js`. `SET_FIELD` ignore `stage`.
- Quand il envoie : édition seulement, 1,5 s après la dernière frappe (`useLeadDraft.js::AUTOSAVE_DEBOUNCE_MS`) ; aussi à la sortie (`leaveGuard`), au démontage ou changement de lead, et par « Réessayer ». Une seule écriture en file par lead (`enregistrer`, `mettreEnFile`). La création n'a pas d'autosauvegarde.
- Charge utile (`toPayload`) : `''` devient `null` ; « été différent » décoché met `facture_ete` à `null` ; GPS vidé envoie `effacer_gps`.
- Conflit : comparaison de `date_modification` **uniquement** sur le `flush` de sortie (`checkStale`), pas sur l'autosauvegarde. L'écran ne signale donc pas une modification concurrente du même champ pendant la frappe (contrôle côté serveur non vérifié). Un échec de cette vérification ne bloque pas.
- Refus 400 ou 409 : la signature de la charge est mémorisée (`draftCore.js::signatureCharge`) et n'est pas renvoyée tant que le brouillon ne change pas. Le brouillon est conservé. « Perdu » sans motif est retenu côté client.
- Champ fautif : le message devient « Non enregistré — « Libellé » : message (+ N autres) » ; la puce (`SaveChip`) porte un bouton qui saute au champ (`jumpToField`) ; `onFieldErrors` alimente l'erreur sous chaque `FormField`.
- Hors ligne / 403 / 500 : aucune détection `navigator.onLine` ni recul progressif vus. `FLUSH_ERROR` remet `inflight` à `null` avec `refused` nul ; l'effet d'autosauvegarde (dépendances `state.inflight`, `state.draft`) se réarme (voir C2).
- Secours : miroir `sessionStorage` `taqinor.lead.draft.<id>` ; un brouillon restauré n'est envoyé qu'après un geste ; `beforeunload` (`useDirtyGuard`).
- Étape : `changeStage` vide d'abord le brouillon puis PATCH `{stage, confirme_recul?, parc_raison?}` ; annulation proposée seulement hors recul, hors Froid et hors conversion.

Écritures hors moteur (git grep sur `crmApi.(updateLead|patchClient|recontacterLead)` et `api.(post|patch)`) : `IdentityRail.jsx` (segment), `useEnvoiDevis.js` (`relance_date`), `crm/CallLogPopover.jsx` (relance), `CinClientLie.jsx`, `RecontactFroid.jsx`, `TimelineTab.jsx` (note, épingle). Le brouillon ne les voit pas ; elles repassent par une relecture ou pas du tout (non vérifié cas par cas).

## (d) Raccourcis, états, téléphone

### Raccourcis

| Touche | Effet | Portée | Déclaré dans |
|---|---|---|---|
| `j` / `k` | lead suivant / précédent | `window`, hors champ de saisie, muet si un dialogue est par-dessus ; liste/kanban seulement | `LeadWorkspace.jsx` |
| `d` | focus sur Responsable | édition | `focusedRecordShortcuts.jsx::FOCUSED_RECORD_SHORTCUTS.leadForm` |
| `n` | onglet Historique + composeur | édition | idem |
| `1` à `4` | **change l'étape du lead immédiatement** (les 4 premières de `PIPELINE_STAGES`) | édition, via `StageControl` | `LEAD_STAGE_SHORTCUTS` |
| Ctrl/Cmd+Entrée | envoie la note | composeur | `TimelineTab.jsx` |
| ⌘K | actions de la fiche (`taqinor:lead-workspace-actions`) | palette | `LeadWorkspace.jsx` |

- Gardes de `useFocusedRecordShortcuts` : pas de modificateur, pas dans un champ, pas dans un menu ou une liste, muet si une boîte ouverte ne contient pas la fiche.
- Destructif : plus aucun (`a` = archiver retiré). `1`-`4` restent à risque : une frappe isolée écrit une étape (un recul demande confirmation, une avancée non).

### États

- Ouverture : squelette après délai (`useDelayedLoading`), relecture complète `GET` ; préchargement des voisins (`leadPrefetch.js`, TTL 60 s).
- Puce : « Enregistrement… », « Enregistré », « Non enregistré — Réessayer ».
- Erreurs isolées par section (`ErrorBoundary`). Les lectures de référence (tags, motifs, responsables, compteurs d'onglets) avalent leurs erreurs : une liste vide ne se distingue pas d'un échec.

### Téléphone et tablette

- Téléphone ≤ 767 px : `ui/ResponsiveDialog::useIsMobile` et `@media (max-width: 767px)` dans `styles/lead/29-workspace-lw.css` (corps empilé, défilement unique, feuille basse, barre du pouce).
- Tablette 768–1023 px : grille 2 colonnes (240 px + centre), rail contexte en feuille.
- Bureau ≥ 1024 px : 3 colonnes.
- Repli des sections : `localStorage` `taqinor.lw.collapsed`, global et non par lead.

## (e) Logique métier logée dans les composants

| Règle | Où |
|---|---|
| Validation de création (nom requis, regex email, motif si perdu) | `LeadWorkspace.jsx` |
| Quand confirmer un changement d'étape, raison Froid | `LeadWorkspace.jsx::changeStageConfirme` |
| Puces « Prêt à deviser » et conception kWc | `IdentityRail.jsx` (autour des lignes 314-379) |
| Segments professionnels redéfinis | `IdentityRail.jsx::SEGMENTS_PRO` (doublon de `draftCore.js`) |
| Règles de provenance et tension déduite du contrat, « 50 % supposés » | `sections/SectionPro.jsx` |
| Facture bimestrielle divisée par 2 (choix non persisté) | `sections/SectionEnergie.jsx` + `draftCore.js::factureAuMois` |
| Chiffre affiché en dur « conversion ADEME 19,8 kWh/100 km » | `sections/SectionEnergie.jsx::SectionEquipements` |
| Alerte débit = HMT, rappel légal loi 36-15, copies des `help_text` serveur, liste des distributeurs | `sections/SectionEnergie.jsx` |
| Listes de libellés en dur (freins, déclencheurs, langues, civilités, préférences, cadences) | `sections/SectionPipeline.jsx` |
| Libellés de canaux des points de contact (seconde liste à côté de `useCanaux`) | `TimelineTab.jsx::CANAL_OPTIONS` |
| Suggestion de tag « Décision à plusieurs » | `sections/SectionPipeline.jsx` |

Prénoms en dur : la recherche des prénoms de l'équipe dans `features/crm/` hors tests ne trouve que des commentaires, aucun libellé d'écran.

## (f) Composants géants, doublons, code mort

### Géants à plusieurs responsabilités

- `LeadWorkspace.jsx` : coquille + règles d'étape + actions devis/conception/cadence + validation + raccourcis.
- `IdentityRail.jsx` : bannières métier + identité + actions + dialogue d'appel.
- `SectionEnergie.jsx` : trois sections sans lien (Énergie, Équipements, Pompage).
- `draftCore.js` : réducteur + listes de champs + règles par section + composeurs WhatsApp/note.

### Doublons

- Responsable et « Relance le » : `IdentityRail` et `SectionPipeline`.
- Détection de doublons : `IdentityRail` et `SectionContact` appellent chacun `useDuplicateCheck`.
- Numéro dérivé et bouton WhatsApp : `LeadWorkspace` et `IdentityRail`.
- Cibles de saut : `LeadWorkspace.jsx::SECTION_JUMP_TARGETS`, registre de `SectionsPane`, `fieldLabels.js::LIBELLES_SECTIONS`.
- Relance de cadence : action `relance-cadence` de `LeadWorkspace` (sans la confirmation 409) et `RelanceCadenceControls` de `SectionPipeline` (avec). Comportements différents, frontière suivi.

### Code mort (preuves)

| Élément | Commande (dans `frontend/src`) | Résultat |
|---|---|---|
| Branche `case 'toiture-3d'` de `LeadWorkspace.jsx`, seul déclencheur de `ouvrirConceptionToiture` | `git grep -n "toiture-3d" -- .` | côté fiche : la branche, un commentaire, un test qui simule l'émetteur, et `IdentityRail.test.jsx` qui vérifie que rien ne l'émet |
| Actions `BILL_START/CANCEL/SET/ERROR`, `SET_SAVE_STATE` | `git grep -n -E "BILL_(START\|CANCEL\|SET\|ERROR)\|SET_SAVE_STATE" -- .` | seulement les `case` de `draftCore.js`, aucun envoi |
| `useLeadDraft::patchServer` (exposé) | `git grep -n patchServer -- .` | définition, export, et `useLeadDraft.changeStage.test.jsx` seulement |
| `draftCore::sectionCoeurKeys` | `git grep -n sectionCoeurKeys -- .` | définition et deux fichiers de tests seulement |
| Repli `localComposer` / `localWa` de `ContextRail` (chemin sans `dispatch`) | lecture : `LeadWorkspace.jsx` passe toujours `dispatch` | utilisé seulement par des tests ; commentaire « ne transmet pas encore le dispatch » périmé |

Commentaire périmé : `LeadDetailPage.jsx` parle encore de `LeadForm`.

## (g) Tests et hooks DOM

### Unitaires

- 70 fichiers dans `ws/` et `ws/sections/` : `DevisTab` (1989 lignes), `SectionsRender` (1347), `IdentityRail` (1090), `useLeadDraft.changeStage` (619), `CarteConception`, `TimelineTab`, `LeadWorkspace*` (raccourcis, historique, palette, préchargement, création), `draftCore.test.mjs`, etc.
- **Tests qui lisent le code source** (un déplacement les casse) : `ws/fieldLabels.test.jsx` (toutes les sections), `ws/useCardPaste.test.jsx`, `ws/NoteComposerSize.test.mjs`, `ws/DevisTabKwcPalier.test.mjs`, `ws/devisAutoKwc.ez5.test.mjs`, `features/ventes/autoQuote.test.mjs`, `features/ventes/devisStatutsUnique.test.mjs`, `hooks/useDuplicateCheckWiring`, `useKeyboardAwareScroll`, `usePasteCleanWiring`, `ui/DictationSurfaces.ez15`, `ui/RelationCountersMountPoints`, `crm/relances/PanneauScriptAppel.test.jsx` (lit `fieldLabels.js`).

### Playwright (`frontend/e2e`)

- Specs qui ouvrent la fiche : `leads`, `doublons`, `lead-pro-capture`, `agricole-lead-point-eau`, `suivi-commercial`, `suivi-agricole`, `devis-ci-*`, `devis-agricole-*`, `ci-site-mt-recette`, `mobile`, `tablet`, `parcours-budget`, `calepinage-parite-crm`, `helpers.js`, et des specs d'`acceptation/` (`acrm`, `alea*`, `alec*`, `apar*`, `cadv*`, `aerr*`, `visites-l5`, `vnt`… ; non détaillées).
- Aucun `E2E_HOOKS.md` pour le CRM (seuls : `features/calepinage/` et `parked/features/ao/`).

### Hooks DOM à préserver

- Ids : `#lf-nom`, `#lf-telephone`, `#lf-ville`, `#lf-facture-hiver` (et son placeholder), `#lf-facture-tranche`, `#lf-tension-source`, `#lf-pompe-hmt`, `#lf-besoin-eau`, `#lf-pompe-alim-actuelle`, `#lf-lien-maps`, `#lf-motif-perte`, `#lw-devis-kwc` (lu par le code : `DevisTab::ouvrirAvecCible`).
- Classes : `.lw-section`, `.lw-section-head`, `.lw-rail-field`, `.lw-rail-contact-link`, `.lw-rail-actions-more`, `.lw-center`, `.lead-devis-badge` (liste).
- Sélecteurs utilisés par le code : `[data-nav-id]`, `.lw-section-head[aria-expanded="false"]`, `.ap-trigger` (raccourci `d`).
- `data-testid` : `lw-identity-rail`, `lw-context-rail`, `lw-incoherence-segment`, `lw-segment-suggere`, `lw-client-lie`, `lw-chip-conception`, `lw-lien-devis`, `lw-lien-calepinage`, `lw-calepinage-bloque`, `lw-appel-*`, `lw-devis-*`, `lf-relance-*`, `lf-arreter-cadence*`, `resume-associe*`, `visite-sans-devis`, `section-visite-*`, `visite-avant-devis-pro`, `visite-point-eau`, `champ-site-*`, `qualification-*`, `dossier-*`, `reference*-proche*`, `parc-standby`, `contact-secondaire`, `timeline-masques`.
- Événements `window` : `taqinor:lead-workspace-actions`, `lw:open-note-composer`, `lw:open-whatsapp-composer`, `lw:show-kwc-cible`, `lw:open-appel`, `taqinor:auth-logout`.
- Stockage : `taqinor.lead.draft.<id>`, `taqinor.lw.collapsed`, `taqinor.lw.contextTab`, `taqinor.leadform.pendingFocus`, `taqinor.leadForm.creerUnAutre`, `vx93.lead.ville`.

## Risques pour une restructuration à comportement figé

1. Les tests qui lisent le source : les adapter dans le même lot qu'un déplacement, sans les affaiblir.
2. Couplages par DOM et événements plutôt que par props (liste ci-dessus).
3. `draftCore.js` est chargé tel quel par `node --test` : imports avec extension obligatoires.
4. Dépendances croisées : `features/calepinage`, `features/ventes` et `pages/ventes/ToitureDesign` importent `traceToit`, `photoToit`, `PhotoToitOverlay` depuis `ws/` ; `LeadCard` importe `rotting`, `BadgeParcage` ; `StockList` importe `crm/bulk.js`.
5. Commentaires `source-choix:` sur les listes de choix (garde `scripts/check_choices_declares.py`) : à déplacer avec les listes. Autres gardes : `check_forme_code.py`, `check_test_placement.py`.
6. `TRACKED_KEYS` est une troisième déclaration des champs à côté des sections et de `fieldLabels.js` : C1 vient de là. Un test « tout champ saisi par une section est dans la charge de création » le figerait.

## Trous de tests repérés

- Charge utile de création (C1).
- Reprise après panne réseau (C2) : aucun test ciblé identifié.
- Conflit pendant l'autosauvegarde (pas seulement à la sortie) : couverture non vérifiée.
