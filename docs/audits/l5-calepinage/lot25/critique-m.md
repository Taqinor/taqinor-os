# Critique M — `origin/lot25/decisions-serveur` (89efb01f0, 5c731341f, dd3c5160c)

Lecture seule (`git show`, aucun checkout). Aucun test Django lancé : le verdict CI vient de la lecture des tests.

## BLOQUANT

**B1 — ACAL1709 : le geste « Resynchroniser le devis » de l'atelier n'atteint jamais le correctif.**
`frontend/src/features/calepinage/BoutonDevis.jsx` l.784 : le bouton `cal-resynchroniser-devis` appelle
`apercevoir()` → `lireApercu` (l.587-605) : si `data.inchange`, il affiche `MESSAGE_RIEN_A_CHANGER`
(« Rien à changer : … Rien n'a été écrit. ») et **s'arrête** ; `syncDevis` n'est jamais appelé.
Côté serveur, `apps/ventes/domain/apercu_resynchro.py` l.144 rend `'inchange': bool(resultat.get('inchange'))`
lu sur `sync_devis_from_layout` (lignes seules) : il ignore le relèvement de niveau. Le correctif vit
seulement dans `resynchronisation.py::resynchroniser_conception` (5c731341f), que l'aperçu ne joue pas.
Résultat : un brouillon dont les lignes ne changent pas reste orange sur le chemin que l'écran prend.
Seule la voie `ToitureDesign.jsx::resynchroniserDevisLie` (l.727, `syncDevis` direct) l'atteint.
Le test neuf `test_acal1709_brouillon_inchange_passe_au_niveau_courant` passe par `_sync_module`
(POST `sync-devis/` direct, `test_acal_resync_parite.py` l.115-125) : il ne teste pas l'aperçu.
De plus, si `syncDevis` est appelé, la réponse dit toujours `inchange: true` alors que `regles_calcul`
et les études ont été réécrites : BoutonDevis l.638 affiche « Aucun changement » et ne recharge pas
(`suite: null`), donc le panneau « Un seul chiffre » reste orange jusqu'à un rechargement.

**B2 — ACAL1608 : l'empreinte de simulation ne voit ni la facture du lead, ni la classe, ni le barème.**
`simulation.py::empreinte_simulation` (l.579-660) hache le document brut, les postes, les sections
`SECTIONS_REGLAGES_SIMULEES = ('simulation','electrique_societe','norme_electrique')`, le matériel,
le site, la météo et la grille TOU. Elle ne prend ni `facture_lead` (posé par `construire_contexte`
l.789-791 dans la seule déclaration), ni `Lead.facture_hiver/facture_ete/ete_differente/type_installation`,
ni `TariffSettings.residential_tiers` / la redevance. Si on corrige la facture du lead après une simulation,
`electrique.py::_simulation_servie` (l.1592 : `hash_calcule != empreinte`) sert l'ancienne simulation
comme **à jour** : l'autoconsommation, la batterie et le `suppose[].valeur` (`total_base_kwh`) restent
ceux de l'ancienne facture. Il n'y a pas non plus de montée de `VERSION_SIMULATION` (toujours `sim-3`) : les simulations déjà
rangées sans consommation restent « à jour » sans la facture. La règle « Partout » ne vaut donc qu'après
une relance manuelle.

**B3 — ACAL1608 : la facture du lead est prise alors que des kWh sont saisis sur la fiche.**
`consommation.py::proposition_facture_du_lead` → `_depuis_lead` → `_profil_depuis_lead` →
`_depuis_profil_mensuel` : les kWh viennent **uniquement** de `_publier_kwh` (inversion de `facture_mad`).
Le champ `conso_mensuelle_kwh` de la fiche est rangé dans `conso_mensuelle_kwh_saisie` et n'est jamais employé.
Or le devis applique CAD166 (`apps/ventes/etude_horaire.py` l.1912 : « les kWh DÉCLARÉS sur la fiche
priment sur les dirhams inversés au barème »). Cela arrive chaque fois qu'il n'y a pas de conception complète
(premier calcul encore en file, ou conception refusée, par exemple `MESSAGE_KWH_INCOHERENT` sur `conso_mensuelle_kwh`,
`conception/decisions.py` l.115). La simulation chiffre alors une consommation que le devis n'emploie
pas, et `supposition_conso_du_lead` la présente comme « facture d'hiver ». Correction attendue : la
saisie en kWh de la fiche passe avant la facture, ou bien on ne pose pas `facture_lead` dans ce cas.

## Vérifié sans finding (preuve : lecture du code de la branche)
- Une saisie dans l'atelier l'emporte : `facture_lead` est la DERNIÈRE source de
  `courbe_charge._SOURCES_DE_BASE` (layout, import, mensuel, profil_type, facture_lead).
  `_declaration_consommation` retire une clé `facture_lead` venue du document (`pop`). Un client ne peut
  donc pas l'injecter.
- Il n'y a pas de seconde conversion : on appelle `_depuis_lead` (le même code que la carte), avec le barème
  `TariffSettings.get(company=…)`. Été = mois 6 à 9 (`MOIS_ETE`), le même découpage dans `_repeter_courbe24`.
  `total_base_kwh` est la moyenne par an (`courbe_charge.py` l.994, `moyenne(…, annees)`).
- Sociétés : `_lire_lead` passe par `crm.selectors.get_company_lead(company, …)`. Le barème est celui de la
  société. `resoudre_materiel` passe par `get_produit_scoped`. Aucun `prix_achat` n'est lu.
- 5c731341f : la garde `statut == BROUILLON` et `date_envoi is None` est identique au jumeau
  `electrical_service._brouillon_jamais_envoye`. Un envoyé ou un accepté inchangé : rien n'est écrit, et le test le vérifie.
- dd3c5160c : on compare `produits['onduleur']` (pk int de `resoudre_materiel`) à `onduleur_produit.valeur`
  (int, contrat `conception_lead.json`). `LIBELLE_OPTION` = sans/avec → « sans batterie »/« avec batterie » :
  le texte ne contient aucun nom technique.
- Tests existants : `test_calx257_kwh_publie::test_la_forme_est_celle_du_contrat_partage` compare
  `liste_des_suppositions` seule, non modifiée. `test_resync_inchange_ne_rafraichit_rien` reste vert : le 1er
  sync relève déjà le niveau. Les tests `test_calx189` appellent `construire_courbe_charge` sans `facture_lead`.
  Les leads de `test_calx5_simulation` n'ont pas de facture (`facture_hiver` vaut null par défaut). Je n'ai trouvé
  aucune assertion qui vire au rouge, mais **je n'ai rien exécuté**.
- Tests neufs : ils sont rouges sans le correctif (clé `facture_lead` absente ; `vu == []` ; fonction absente).

## FACULTATIF
- `Suppose` (BandeauProvenanceProduction.jsx l.248-275) n'affiche pas `valeur` : les kWh supposés ne sont
  pas montrés. Il écrit aussi « À renseigner : fiche du lead : facture d'hiver » ou « … étape Électrique (onduleur) »,
  alors que ces deux champs sont déjà remplis, ce qui est trompeur. Il manque un titre dans `TITRES_SUPPOSE` pour les deux codes neufs.
- Lead C&I avec facture : la nouvelle phrase `MOTIF_FACTURE_LEAD_NON_RESIDENTIELLE` s'ajoute maintenant à
  chaque simulation. C'est voulu, mais le texte des avertissements change.
- `proposition_facture_du_lead` ne rattrape que `ProfilInvalide` et `LeadIntrouvable`. Une autre exception de
  `forme_horaire_du_lead` ferait tomber toute la simulation, alors que ce n'est qu'un repli.
- Sans document (roof_layout nul) mais avec une conception, `_depuis_lead` rend les kWh de la conception. Ils
  peuvent venir du relevé ou des kWh déclarés, et ils sont quand même présentés comme « facture du lead ».
- dd3c5160c ne compare que le premier onduleur (`onduleur_produit`) d'une option qui en porte plusieurs.

A REPRENDRE:
1. frontend/src/features/calepinage/BoutonDevis.jsx:599 et apps/ventes/domain/apercu_resynchro.py:144 —
   l'aperçu doit dire qu'un brouillon sous le niveau 15 sera relevé (`inchange` faux, ou un drapeau
   `releve_niveau`), pour que la confirmation appelle `sync-devis`. La réponse de
   `resynchronisation.py:1625` doit signaler le relèvement (pas un `inchange` muet), et l'écran doit recharger.
   Il faut aussi un test sur le chemin de l'aperçu.
2. apps/calepinage/services/simulation.py:579 (`empreinte_simulation`) — faire entrer dans l'empreinte la
   proposition `facture_lead` (ou facture, classe et version du barème). Il faut aussi faire monter
   `VERSION_SIMULATION` ou dire la péremption. Ajouter un test : la facture du lead change, donc la simulation est périmée.
3. apps/calepinage/services/consommation.py:1431 (`proposition_facture_du_lead`) — si la fiche porte
   `conso_mensuelle_kwh`, l'employer avant la facture (règle CAD166 du devis), ou ne pas poser `facture_lead`
   et le dire. Ajouter un test : lead avec facture et kWh déclarés.
