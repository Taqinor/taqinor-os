# Tous les chantiers — verdict du tour 10

Relecteur neuf, le 24/12/2026 de 17:12 à 17:34 (heure de la pile), écran à 1440 × 900, tête servie `306cc47fd`.
Captures : `preuve-10/Chantiers-*.png`.

## Verdict : FIDÈLE

Tâche de fidélité **ACHT1400 : tenue à l'écran**.
Les trois moyens du tour 8 sont réglés. Il ne reste ni majeur ni moyen, aucune régression n'a été vue, et la forme tient à la taille de la maquette (`-cote-a-cote.png`).

## Les points du tour 8, rejoués

| Point | Résultat | Ce que j'ai vu |
|---|---|---|
| C5-1 (moyen) | **RÉGLÉ** | `SN-ATLAS-0001`, `atlas-00` et `sn-atlas-0096` rendent Usine Atlas Plast, seule, pour Directeur, Responsable et Technicien. `SN-ATLAS-9999` : « 0 chantier pour ce numéro de série : « SN-ATLAS-9999 ». Aucun client, ville ou référence ne correspond non plus. » L'Administratrice des ventes n'a pas le droit de lire les séries : le champ dit « Client, ville ou référence », ne promet rien, et aucune recherche de série n'est envoyée. Captures `-recherche-*`. |
| C7-1 (moyen) | **RÉGLÉ** | Tableau de Hamza, 4 chantiers : Omar Tazi, Riad Fassi, Youssef Bennani, Usine Atlas Plast. Planning, semaine du 21/12 : Atlas, Riad Fassi, Omar Tazi ; semaine du 28/12 : Youssef Bennani. Mêmes 4, et « Aujourd'hui » dit 4. Captures `-reel-rev_technicien.png`, `-planning-*rev_technicien.png`. |
| C8-1 (moyen) | **RÉGLÉ** | « Prêts à poser », dans l'ordre pastille / liste filtrée / « Aujourd'hui » : Directeur 1/1/1, Responsable 1/1/1, Administratrice des ventes 1/1/1 (Villa Idrissi), Technicien 0/0/0. Captures `-filtre-Pretsaposer-*`, `-accueil-*`. |
| C7-2 | **RÉGLÉ** | « Industriel / Commercial » entier sur une ligne, la puissance à côté de la ville. |
| C8-2 | **RÉGLÉ** | « Dossier réseau à renseigner » a sa propre ligne ; aucun texte coupé sur une carte (mesuré). |
| C6-1 (reste) | **RÉGLÉ** | Administratrice des ventes, fiche 81 : Appeler et WhatsApp éteints, « Contact refusé : la personne a demandé à ne plus être contactée ». Fiche 82 : actifs. Comme pour Directeur et Responsable. |
| C5-4 (mineur) | **NON FAIT**, fermable par le code | Carte Hôtel Al Kasbah : « En retard de 2 jours », sans le jour de reprise (maquette : « reprise mar. 22 »). |
| C5-9 (forme) | inchangé, **décision de Reda** | « Industriel / Commercial » au lieu de Commerce ou Industrie ; pompage en kWc au lieu de CV. |
| C5-10 (forme) | inchangé, **décision de Reda** | Lien « Tableau complet » en bas, absent de la maquette. |
| D8 (forme) | inchangé, **décision de Reda** | Pas de bouton « Nouveau chantier », présent sur la maquette. |

Régressions vues : aucune.

## Nouveaux points : 3 mineurs, fermables par le code

- **C10-1** — Pastille « Mes chantiers » de Hamza : 1 chantier sur 4 (Atlas), alors qu'il pose sur les 4, dont Omar Tazi aujourd'hui. Le filtre ne garde que les chantiers dont il est le technicien responsable. Classé mineur parce que « Tous », la vue par défaut, montre les 4 ; le sens voulu de « Mes chantiers » est à confirmer. `-filtre-Meschantiers-rev_technicien.png`
- **C10-2** — Quand le serveur est lent, une phrase anglaise apparaît sous « Impossible de charger les chantiers » : « timeout of 20000ms exceeded ». Vu une fois, pile chargée. `-panne-delai-rev_technicien2.png`
- **C10-3** — Le Technicien tape `CHT-202612-0010`, un chantier qu'il ne voit pas : le message parle de « numéro de série » pour une référence.

## Règle du 24/12 (textes libres du Technicien) : respectée

Fiche 73, Technicien : « Retenue de [montant réservé au bureau] tant que le coffret AC n'est pas fermé », « [montant réservé au bureau] retenus : goulotte à refermer, passage prévu le 28 déc. », « à faire avant le 15/01/2027 ». Seul le montant est remplacé, les dates restent. Le Directeur lit les mêmes textes avec les montants. Notes des fiches 69 et 70 lues en entier. Aucun montant sur les cartes du Technicien.
Observation, sans la classer : la ligne écrite par l'application « Paiement reçu : … DH » est absente du fil du Technicien ; ce n'est pas un texte libre. Captures `-fiche-73-rev_technicien.png`, `-fiche-73-rev_directeur.png`.

## À ne pas casser

- Le glisser : refus expliqué avec sa cause ; « Passer outre » réservé au Directeur, motif obligatoire ; Annuler laisse la carte en place ; totaux recalculés ; passage écrit au fil. Le Responsable est refusé avec la cause et quoi faire. L'Administratrice des ventes ne peut rien déplacer, et la phrase « Glisser une carte » n'est pas affichée pour elle.
- Les six totaux de colonnes font 1 384 420 DH, le même nombre que sur « Aujourd'hui ».
- « En retard » 1, « Matériel manquant » 1 (égal à la pastille du menu), réserves ouvertes sur les cartes.
- Le cadre reste en place pendant le chargement ; les phrases sont entières en vue Liste.
- Commercial : page simple, « Accès refusé (403) » sur « Aujourd'hui ».

## À vérifier (non classé)

- La recherche d'un numéro de série a pris de 3,5 à 10,8 s pour le Responsable, sur une pile chargée par plusieurs relecteurs.
- Autre écran : l'onglet « N° série » dit « Aucun relevé. » à côté de « 96/222 relevés », encore 2,5 s après le clic, puis la liste arrive.
- Planning du Technicien : un clic sur « Semaine suivante » sans effet une fois ; bon aux essais suivants.
- Vue Carte : fond gris, 14 chantiers sans position ; la pile n'a peut-être pas d'accès internet.

## Pas essayé

Dépôt au clavier, mode sombre, téléphone et autres largeurs, tableau du Commercial avec des chantiers dedans, passage à Installé ou au-delà, liens Appeler et WhatsApp (non cliqués, exprès).

## Ce que j'ai changé dans la base

- Villa El Amrani (78), rev_directeur, 17:29 : Signé → Planifié → Signé, motif « Essai de relecture, tour 10 ». Étape, compteurs et totaux identiques avant et après (relus à 17:32). 6 lignes restent dans son fil.
- Fiche 78 affiche « Dossier requis non approuvé (À déposer) », là où le tour 8 lisait « à renseigner ». Mes gestes n'ont changé que l'étape ; origine non établie.
- Écrit par l'application elle-même pendant mes visites : une ligne d'usage et un enregistrement de navigateur (rev_commercial), des signalements de panne réseau (rev_adminventes, rev_technicien2).
- Le passage refusé du Responsable n'a pas changé l'étape. Les réserves d'Atlas et les déplacements de rendez-vous de Riad Fassi ne sont pas de moi.
