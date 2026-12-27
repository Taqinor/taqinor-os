# Comment la fiche du lead sert vraiment — lecture de la production (27/12/2026)

Lecture SEULE : requêtes ORM directes sur `crm.Lead` et `crm.LeadActivity`, transaction `READ ONLY`, aucun sélecteur
« servi », aucune file, aucun nom lu. Code déployé ce jour-là : `11dee73e6c`. Comptages agrégés seulement.
Une seule société réelle. Les parts sont sur les fiches actives (non supprimées) ; environ 38 % sont archivées.

## 1. La fiche a 228 champs ; la plupart ne servent pas

| Part de fiches où le champ est rempli | Nombre de champs (≈) | Exemples |
|---|---|---|
| ≥ 90 % | 16 | nom, téléphone, ville, étape, priorité, source, score |
| 40 à 90 % | 14 | note (77 %), responsable (57 %), tags (55 %), canal (54 %), type d'installation (54 %), WhatsApp (52 %), facture d'hiver (49 %), champs de campagne Meta (49-50 %) |
| 5 à 40 % | 22 | premier contact (39 %), délai du projet (35 %), client lié (23 %), adresse (20 %), raccordement (17 %), date de relance (14 %), batterie souhaitée (13 %), surface de toiture (10 %), présence en journée (9 %), facture d'été (9 %), climatisation (9 %), perdu + motif (6 %) |
| 1 à 5 % | 30 | GPS (3 %), e-mail (3 %), langue (3 %), voiture électrique (4 %), prénom (1 %), type de toiture (< 1 %) |
| < 1 % ou jamais | ≈ 145, dont ≈ 75 à zéro strict | tout le bloc pompage (pompe, forage, autorisation, subvention), le bloc professionnel (ICE, RC, IF, siège, cos φ, groupe électrogène), contact secondaire, budget client, décideur, déclencheur, devis concurrents, nombre de personnes du foyer, âge du toit, montant estimé |

Lecture : la fiche montre un formulaire d'étude complet alors que le travail réel tient en une vingtaine de champs.
Les blocs pompage et professionnel sont légitimes (5 leads agricoles, ≈ 100 pros) mais ne doivent apparaître que pour
ces leads ; ils ne doivent pas peser sur la fiche résidentielle, qui est le cas de plus de 80 % des fiches typées.

Points de qualité de donnée visibles :
- `prenom` rempli sur 1 % : le nom complet vit dans `nom`. `civilite` < 1 %.
- `canal` et `type_installation` vides sur ≈ 45 % des fiches : ce sont les fiches reprises d'Odoo (source
  `odoo_import_test`, ≈ 44 % du total), en grande majorité à l'étape Froid.
- `owner` vide sur 43 % des fiches.
- `email` 3 % : le canal de travail est le téléphone et WhatsApp, pas l'e-mail.
- Étapes : Froid ≈ 62 %, Relance ≈ 20 %, Contacté ≈ 6 %, Devis envoyé ≈ 5 %, Nouveau ≈ 5 %, Signé ≈ 1 %.
  La liste par défaut doit donc cacher Froid et les archivées, sinon le travail du jour est noyé.

## 2. Les gestes qui reviennent (30 derniers jours, ≈ 3 900 entrées de journal)

| Geste | Part |
|---|---|
| Note écrite à la main | 45 % |
| Modification de champ (journal automatique) | 34 % |
| Appel consigné | 11 % |
| WhatsApp consigné | 8 % |
| Création | 2 % |

Deux comptes font 94 % des gestes (5 comptes actifs en tout).

Champs réellement modifiés à la main (hors versions de conception du calepinage, automatiques) dans l'ordre :
étape · facture d'hiver · WhatsApp · type d'installation · raccordement · batterie souhaitée · raison de mise en
attente · surface de toiture · équipements (voiture électrique, piscine, chauffe-eau, climatisation) · ville ·
facture d'été / « été différent » · présence en journée · tranche de facture · ne plus contacter · motif de perte ·
GPS · tags · responsable.

Lecture : la note libre est le premier geste, de loin — elle remplace des champs que personne ne remplit. Le deuxième
est le changement d'étape. Le profil d'énergie utile tient en dix champs (factures, raccordement, batterie, surface,
quatre équipements, présence). Ce sont eux qui doivent être à portée d'un clic, dans cet ordre.

## 3. Ce que cela impose à la maquette (à confronter à la recherche)

1. Haut de fiche : nom, téléphone / WhatsApp en un clic, ville, étape, responsable, prochaine action.
2. La note et le journal au centre, pas dans un onglet.
3. Profil d'énergie court (les dix champs modifiés chaque semaine) ; le reste replié et montré selon le type
   d'installation.
4. Liste : vue par défaut = ce qui se travaille (hors Froid, hors archivées) ; filtres étape, responsable, canal,
   type, ville ; les champs de campagne Meta servent au filtre et au rapport, pas à la ligne.
5. Aucun champ supprimé sur ce seul constat : un champ à 0 % peut être lu par un moteur de devis ou un webhook —
   la lane « modèle » dit lequel est réellement mort.
