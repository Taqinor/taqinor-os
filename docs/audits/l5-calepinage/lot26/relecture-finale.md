# Relecture adverse finale — dev-lot26 (PR 1664)

Objet : `origin/dev-lot26` (c704d4560) contre sa base `b268916a6` (merge-base avec origin/main vérifié). Diff hors docs et hors tests : 67 fichiers, +1876/−364 (`git diff --stat b268916a6 c704d4560 -- backend frontend/src apps/web/src ':!*test*'`). Lecture seule, aucun test exécuté (aucun docker, aucune suite).

## Verdict : FUSIONNABLE

Aucune faute bloquante, majeure ou mineure de correction n'a été établie sur le code lu.

## Contrôles faits (priorités du mandat)

### 1. Chiffre visible du client
- `ventes/quote_engine/ci/onepage.py::drapeau_une_page_sans_economie` : le drapeau n'est posé que si `pdf_mode == "onepage"`, marché vide ou résidentiel, niveau de règles < `REGLES_POSE_REELLE_2111`, `ancrage_reel_absent(d)` et NON `accepte_ou_signe_avant_retrait(devis, instant)`. Conforme à ACAL1220 / D-AGNR-6 (exception du devis accepté ou signé avant la mise en service) et D-ACAL-181 (un devis envoyé suit la correction : aucune exception pour `envoye`).
- `ventes/domain/regles_calcul.py::accepte_ou_signe_avant_retrait` : `accepte` sans date ⇒ protégé ; instant absent ⇒ protégé ; jour d'acceptation (Casablanca) antérieur au jour de retrait ⇒ protégé ; sinon la signature électronique décide. `Devis.Statut` n'a pas d'état « signé » distinct, donc un devis signé reste `accepte` : couvert.
- `ventes/selectors_deploiement.py` : clé `en-service:ventes.une_page_sans_economie` posée par `bulk_create` au `connection_created`, comme la clé existante. Pas d'écriture à la lecture d'un devis.
- `generate_devis_premium._economies_sans_ancrage` prend aussi le drapeau : l'économie disparaît de la page unique, rien d'autre ne bouge.
- 9 goldens `build_quote_data *__onepage.json` : seule la clé `une_page_sans_economie` s'ajoute (nouvelle empreinte attendue).
- `calepinage/services/consommation.py::_depuis_lead(sans_chiffre_rien=True)` : raccourci seulement quand le lead n'a aucun de `conso_mensuelle_kwh`, `facture_hiver`, `facture_ete` (exactement les champs lus par `_profil_depuis_lead`), donc même résultat `None` qu'avant. `proposition_facture_du_lead` lit la classe par `marche_du_lead` (vide ⇒ résidentiel) : changement d'empreinte une seule fois pour un lead sans marché, attendu par le mandat ; C&I sans classe reste sans proposition.
- `ventes/selectors_calepinage.py::couverture_annoncee_du_devis` : même option que le rendu résidentiel (option recommandée quand deux options), bornée 1–100, `None` si kWc divergent ou absent ; C&I via `_couverture_ci` et `TOLERANCE_KWC_ETUDE` ; agricole `None`. Jamais un chiffre inventé.
- `production_annoncee_du_devis` : `cree_apres_le_niveau` (même règle `> 2026-11-21` que l'ancien `pret_a_envoyer._cree_apres_le_niveau`), lu par `pret_a_envoyer.controle_un_seul_chiffre` : conforme à ACAL2055.

### 2. Société, prix d'achat, droits
- `calepinage/views/toiture_lead.py` action `couverture/?kwc=` : `PeutVoirCalepinage`, `self.get_object()` (borné à la société), 400 `{'kwc': [MOTIF_KWC_INVALIDE]}` en français, aucune écriture, aucun prix d'achat servi.
- `calepinage/services/devis_retenu.py::bloc_couverture_devis` : passe par `_devis_recu_du_calepinage` (borné société), ne sert que `valeur` et `mention`.
- `calepinage/selectors.py::lead_lu` : passe par `apps.crm.selectors.get_company_lead` / `get_company_leads_by_ids` (pas d'import de modèles CRM), mémoire de page indexée par `(societe, lead)`.

### 3. Écriture à la lecture, empreinte
- `ventes/domain/modifiabilite.py::empreinte_visible` ajoute `'regles'` (ACAL2065 R2) : l'empreinte signable de chaque devis change une seule fois au déploiement (page ouverte avant ⇒ 409 `empreinte_perimee` puis rechargement). Appelants relus : `cycle_vie.py` (comparaison sous verrou), `signature_views.py`, `pipeline.py` (avant/après calculés par la même version). Aucune empreinte stockée qui ferait paraître un devis signé modifié.
- `couverture_a_la_taille` (cible_couverture.py) : prorata pur de la série stockée, aucune écriture.

### 4. Effets croisés des branches fusionnées
- `EtapePanneaux.jsx::CombienDePanneaux` : deux `useCouvertureALaTaille` (l. 315 et 369), aucun `return` avant la l. 394 : ordre des hooks stable.
- `apps/web/src/scripts/.../scene3d.ts` : porteur d'ombre de la jupe = `geometrieJupe` (identique à la boucle retirée), invisible, `castShadow`.
- `consumption.ts` `consCibleRepli = repli > 0 && cible === repli` ; `repliLeadDailyKwh` vaut 0 dès qu'une facture saisie existe : pas de collision avec une saisie ; `prefill.serializeConsumption` traite la cible de repli comme 0.
- « sans bande » : `plages_usuelles.evaluer` sert `sans_bande [{etape, motif}]` ; `CascadePertesLignes` ne l'affiche que si la ligne n'est ni omise ni bornée.
- `planche.py::_pans_du_devis` lit `pans_poses` zone par zone ; clés `azimut_deg` et `pose` (`portrait|paysage|mixte`) vérifiées dans `core/calepinage/pans_poses.py` ; `_POSE_DECLAREE` en est l'inverse.

### 5. Tests affaiblis
- `test_regles_calcul_rendu_origine.py` : le drapeau est retiré avant comparaison, mais collecté ; assertions `len == 13`, tous en `__onepage`, `variante_signee__onepage` absent, `ecarts == []`. Non affaibli.
- `apps/web/tests/estimatorPreviewPro11.test.ts` : la regex cherche `const skirtGeo = geometrieJupe(ring, ` dans le même bloc `if (flush)` : garde équivalente.
- `__golden__/toitureDesign.{calepinage,devis,lead}.html` : seul le bloc BTU change (`col-span-2`), conforme à `consumptionMarkup.ts`.

### 6. Phrases à l'écran
Messages relus (refus de couverture, motif omis, ComparerModules lent, balayage échoué, batterie) : français, sans identifiant de tâche, sans code d'erreur, sans anglais.

## Non couvert
- Aucun test exécuté (ni pytest ni vitest).
- Queue CSS du diff (lignes 2727–2809 du diff) non relue.
- Tests autres que les trois nommés par le mandat non relus.
- Pas de preuve en direct (écran ou PDF rendu).

## Optionnel (hors correction)
1. `empreinte_visible` : sa docstring dit « à confirmer par le fondateur » ; le 409 unique au déploiement mérite une ligne dans la note de mise en production.
2. `test_regles_calcul_rendu_origine.py` vérifie le compte (13) mais pas l'identité des 13 cas.
3. `couverture_annoncee_du_devis` sert `None` là où le PDF retombe sur production ÷ consommation (sans bloc horaire) : la carte se tait alors qu'un pourcentage est imprimé. Conservateur, pas faux.
4. Le prorata kWc de `couverture_a_la_taille` n'est pas dit sur la carte.
