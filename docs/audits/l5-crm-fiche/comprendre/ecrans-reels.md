# Écrans réels — liste des leads et fiche du lead (état des lieux)

Relevé sur l'ERP d'essai (copie anonymisée), navigateur Chromium, 1440 × 900 puis 390 × 844.
Description de l'existant : aucun jugement de solution ici.
Captures citées : `C:/dev/taqinor-pile-revue/preuves-crm-fiche/` (hors dépôt).
**Lire les durées avec prudence** : elles passent par un tunnel (0,17 à 0,39 s par requête) et par un serveur partagé avec une autre session.

## 1. La liste, `/crm/leads`

### 1.1 Chargement (vue par défaut : kanban)

| Compte | « Pipeline 0 » affiché | Première carte | Requêtes (dont API) dans la fenêtre mesurée |
|---|---|---|---|
| Directeur (3 passages) | 6,6 à 8,5 s | 10,1 / 12,6 / 16,3 s | 221 à 240 (33 à 59) |
| Commercial | idem | 19,0 s | idem |
| Commercial responsable | 8,5 s | 23,8 s | 240 (59) |

- Avant cela : « Chargement de la page… » de ~0,8 à 6,5 s.
- La liste est chargée **en entier**, par pages de 50 : 7 pages pour le Commercial (312 leads), jusqu'à 1 530 leads pour le Responsable. Premier passage Directeur : réseau calme à 35,2 s, page 16 atteinte.
- Appels les plus lents : `notifications/attention-summary/` 16,8 s (appelé 2 fois), `users/` 16,5 s, `leads/doublons/` 12,4 à 15,3 s, `leads/?page=1` 3,8 à 11,3 s, `auth/me/` 8,6 s, `sla-breach/` ~6 s.
- Console : avertissements seulement (HydrateFallback, 2 polices préchargées non utilisées), plus les 502 ci-dessous. Aucune erreur de page.

**Les chiffres sont faux tant que tout n'est pas chargé, et rien ne le dit.** Le compteur passe par « Pipeline 50 → 200 → 350 → 500 → 1083 → 1530 » (Responsable). Pendant ce temps les colonnes annoncent « Contacté 0 », « Relance 0 » avec « Déposer un lead ici », la somme de « Nouveau » passe de 3 068 900 à 7 465 000 puis 12 028 300 MAD, « En retard » de 163 à 325. Chez le Directeur, « Contacté » a pourtant 4 leads (1 337 200 MAD) une fois chargé. (`resp-kanban-premier`, `resp-kanban-fini`, `adm-kanban-fini`)

**Quand une page échoue (502, vu dans 2 passages Directeur sur 3)**, le bandeau montre le HTML brut du serveur : « Liste pas à jour — `<html> <head><title>502 Bad Gateway</title></head> … <!-- a padding to disable MSIE and Chrome friendly error page -->` … », 106 px de haut, avec « Réessayer » et le toast « Erreur serveur. Réessayez ou contactez le support si le problème persiste. ». La liste reste à 50 leads ; recherche, graphiques (« Ces graphiques suivent les filtres actifs (50 leads) ») et carte (« 29 / 50 avec GPS ») portent alors sur ces 50 seulement. (`adm2-kanban-fini`, `adm2-vue-graphique`, `adm2-vue-carte`)

### 1.2 Vues

Six vues, par six boutons sans texte de 34 × 22 px : kanban, liste, calendrier, graphique, carte, prévision. Bascule kanban → liste : 0,33 à 0,75 s.
- **Calendrier** : le mois, avec les leads à leur prochaine date.
- **Graphique** : leads par étape, par canal, par responsable.
- **Carte** : la légende est collée, sans espace ni couleur : « NouveauContactéDevis envoyéRelanceSignéFroid**29** / 50 avec GPS ».
- **Prévision** : six mois à venir, tous à 0 (avec 50 leads chargés).
- Menu « Pipeline ▾ » : une seule entrée, « Enregistrer la vue actuelle… ».

### 1.3 Barre d'outils (deux rangées, y = 68 à 156)

Recherche (212 px, texte coupé « Rechercher nom, téléph… »), Filtres, Archivés, puis raccourcis : Mes leads, Rappels, Dû aujourd'hui, En retard, Chauds, Touche due, ≥ 7 tentatives. Les deux derniers sont hors du cadre (la rangée défile : 675 px de contenu pour 560). Seconde rangée : « … » (Express, Doublons, Importer, Exporter Excel), « + Nouveau lead », les six vues.
- Le bouton « … » porte un nombre sans explication (71 Directeur, 10 Commercial : c'est le compte des doublons).
- Le bouton « Plein écran » (28 × 28) recouvre le compteur « Colonnes 9/9 » en vue liste et « Aujourd'hui » en vue calendrier.
- Filtres : 8 listes déroulantes sans libellé (ordre, étape, marché, canal, préférence de contact, responsable, priorité, tags) et 3 rangées de choix (relances ; perdus ; archivés). Pas de filtre par ville. (`adm-filtres`)

### 1.4 Kanban

Six colonnes : Nouveau, Contacté, Devis envoyé, Relance, Signé, Froid. Le tableau fait 1 300 px pour 1 128 visibles : **« Froid » est coupée au bord droit**. Environ 7 cartes entières par colonne.
- Une carte (184 × 79 px) montre : nom coupé (« essai-r-h-1195 co… »), montant coupé (« 97 200 … »), score, prochaine date, âge « 0 j », initiale du responsable.
- Téléphone, WhatsApp, type, ville, prochaine action n'apparaissent **qu'au survol** ; la carte grandit et pousse les suivantes.
- Cibles : case 16 × 16, menu 24 × 24, appel 17 × 30, devis auto 26 × 26.
- Menu d'une carte : Ouvrir, Planifier une relance, Marquer perdu.

### 1.5 Tableau

14 colonnes, dans l'ordre : case, Lead, Stade, Score, Téléphone, Ville, Facture, Canal, Responsable, Priorité, Relance, Prochaine activité, Tags, Actions.
- Contenu 1 906 px (x = 276 à 2 182) pour 1 128 visibles : **Responsable est coupée ; Priorité, Relance, Prochaine activité, Tags et Actions sont hors écran.**
- Lignes de 53 px ; première à y = 251 ; 11 lignes entières visibles, la 12ᵉ coupée (9 quand le bandeau d'erreur est là). 200 lignes, puis « Charger plus (112 restants) ».
- En un clic sur la ligne visible : case 18 × 18, nom, appel 14 × 14, WhatsApp 14 × 14 (seulement si renseigné), étape, téléphone, facture. Hors écran : priorité, relance, tags, perdu, Éditer, Parcours, Devis auto, Archiver.
- Tri sur Lead, Stade, Score, Téléphone, Ville, Canal, Responsable, Priorité, Relance. **Pas sur Facture ni Prochaine activité.** Premier clic sur Score : croissant (18, 18, 24), donc les moins bons d'abord.
- Affichage « Plat » ou « Par étape ».

### 1.6 Recherche

« ess » : 0,4 s avec 50 leads chargés, 1,7 s avec 312 (69 résultats), 15,5 s avec 1 530 (254 résultats, une mesure). Aucune requête réseau : la recherche ne porte que sur ce qui est déjà chargé. Sans résultat : « Aucun lead actif ne correspond à « zzqqxx ». Chercher aussi dans les leads archivés » ; ce texte s'affiche aussi quand 50 leads seulement sont chargés, et il est centré sur la largeur totale du tableau, donc décalé à droite. (`adm-recherche-vide`)

### 1.7 Sélection et actions de masse

Barre en bas (y ≈ 811 à 863), qui recouvre les dernières lignes : Étape, Archiver, Exporter Excel, Plus (Canal, Priorité, Tag, Relance, Planifier activité, Perdu, WhatsApp en masse, Restaurer), Désélectionner. (`com-selection`, `adm-selection`)
