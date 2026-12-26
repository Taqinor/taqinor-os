# TelAccueilTech — verdict : PROCHE
Relu sur `726eba7936`, capture reprise au port 5302 : `deborde`, `petits`, `basses`, `erreurs` vides, `dores` 1. Mesures à 390 × 844, des deux côtés, avec Playwright.

## Écarts à corriger
| Zone | Planche | Réel | Correction |
|---|---|---|---|
| Cinq lignes de la carte bleue | « 10 panneaux Jinko 710 Wc », « 8 rails aluminium 4,20 m », « 24 crochets pour tuile », « 1 onduleur Huawei 6 kW », « 60 m de câble 6 mm² noir » | « 10 × Panneau… », « 8 × Rail… », « 24 × Crochet… », « 1 × Onduleur… », « 60 m · Câble… » | `ListeCharger.jsx::libelle` : `nombreDe(n, l)` ; le test attend l'ancien texte |
| Carte bleue, phrase et liste | phrase y 310, 1re ligne y 332 | y 314 et y 336 | sur `--nuit` : `margin-top: 0` au h2 et à la phrase |
| Carte « Aujourd'hui » | y 159 / 181 / 206 | y 156 / 178 / 203 | centrer en hauteur (+3 px) |
| « Votre demande » | chevron 17 px à x 347 | absent, carte sans lien | lien et chevron, ou décision écrite |
| Titres h2 | interlettrage -0,01em | normal | `letter-spacing: -0.01em` |

Gestes, bouton doré, barre du bas : ≤ 2 px.

## Écarts dus au serveur
- « Dépannage ce matin » : `sans_chargement[]` ne sert pas le moment ; le réel écrit « Dépannage : rien à charger. »
- « Au plus tôt mercredi 30. » : `demandes[]` ne sert pas de date d'arrivée.

## Défauts de code
1. BLOQUANT. `Demande.jsx::FormulaireDemande.valider` : aucune `cle` stable, et `{ etat: 'garde' }` n'est pas traité (`.donnees.id` lève une erreur). Joué avec un serveur en 503 : l'écran dit « La demande n'est pas partie. Réessayez. » alors que la tête dit « 1 à envoyer » ; second appui → « 2 à envoyer ». Au retour du serveur, DEUX `POST demandes-achat/` partent (clés `41501d01…` et `c5782170…`), sans ligne ni `soumettre/` : le bureau a deux brouillons vides, et rien n'est demandé. Une clé stable ne suffira pas : sur cette branche, `DemandeAchatViewSet` et `DemandeAchatLigneViewSet` n'utilisent pas `IdempotentCreateMixin` (aucune occurrence dans `apps/installations`), donc un renvoi après une réponse perdue crée un doublon. Il faut une seule route serveur avec la clé.
2. `Demande.jsx::VotreDemande` : l'unité servie est perdue. 40 m → « Votre demande : 40 Câble solaire 6 mm² noir » (rendu). Utiliser `nombreDe`.
3. `useDemandes.js::useDemandes` : seul `articles[0]` est dit ; une demande de deux articles n'en montre qu'un (rendu).
4. `Technicien.jsx::Technicien` : une pose datée d'hier et pas encore chargée disparaît ; l'écran dit « Aucun chantier aujourd'hui ni demain. » sans bouton doré (rendu), alors que l'accueil du magasinier la garde.
5. `Technicien.jsx::Technicien` (`onEnvoyee`) : après un envoi, seule la liste des demandes est relue, pas `aujourdhui/` ; « Votre demande » garde l'ancienne tant qu'`aujourdhui/` en sert une (lu dans le code).

## Droit à vérifier au serveur
Sur cette branche, créer une demande et sa ligne exige `IsResponsableOrAdmin` (`views/demande_achat.py`). Si `droits.demander_au_bureau` est vrai pour un Technicien, le bouton finira en 403. La route `aujourdhui/` n'est pas dans `apps/stock/urls.py` ici : non vérifié.

## Clés lues, contre les échantillons
- `aujourdhui_stock.json` : clés de `sans_chargement[]`, `demandes[]`, `a_charger[]`, `a_rendre[]` et `droits` conformes. `nom_court` n'y est pas (repli sur `nom`) ; le banc l'ajoute.
- `a_charger.json` : `lignes[].produit_id, nom, unite, besoin, deja_charge, quantite, manque, pret` conformes. Non affichés : `pret_par`, `numeros_serie`, `reste_au_depot_apres`, `au_depot`, `camionnette`. Avec l'échantillon tel quel : « 10 × Panneau Jinko Tiger Neo 710 Wc ».

## États difficiles (360 px)
Noms longs, 30 lignes, sections `null`, liste en 500 : rien de coupé ni de superposé, aucun zéro inventé.

# Relecture 2 — verdict : PROCHE (planche à une coupure de ligne près ; un défaut de code BLOQUANT)
Relu sur `b99cf97ed5`, port 5322, capture reprise : `deborde`, `petits`, `basses`, `erreurs` vides, `dores` 1, `hauteurPage` 844. Textes, blocs et icônes relevés des deux côtés à 390 × 844.

## Écart qui reste
| Zone | Planche | Réel | Correction |
|---|---|---|---|
| « Votre demande », 2e texte | coupé après « reçue par le bureau, » | « … reçue par le bureau, pas » puis « encore commandé. » (même largeur, 304 px) | garder « pas encore commandé. » d'un seul tenant (`white-space: nowrap` sur ce morceau) |

Tout le reste ≤ 2 px, mêmes polices, graisses et couleurs. Non servis : « ce matin », « Au plus tôt mercredi 30. ».

## À 360 px de large
Page de 870 px pour 844 : textes à la ligne, pas un pixel de trop. Aucun débordement en largeur, rien de coupé ni de superposé (normal, noms longs et 30 lignes, sections `null`, panne 500).

## Défauts de la relecture 1, rejoués dans le navigateur
| Défaut | Verdict | Preuve |
|---|---|---|
| Lignes de la carte bleue, positions, chevron, interlettrage | ok | aucun écart relevé |
| 1. Demande envoyée deux fois après une panne | **partiel** | même formulaire : ok, une seule route, double appui = un envoi, refus puis second appui = même clé. Après « gardé » ou réouverture : le doublon reste, voir ci-dessous |
| 1 bis. Demande gardée visible à la réouverture par `gardes` | **non fait** | `gardes` n'est lu par aucun fichier de `ecrans/` ni par `commun/demanderAuBureau.jsx` |
| 2. Unité perdue | ok | « Votre demande : 40 m de câble solaire 6 mm² noir, 1 coffret AC 63 A » |
| 3. Seul `articles[0]` était dit | ok | même preuve |
| 4. Pose passée non chargée | ok | « En retard, pose hier », carte bleue, bouton doré « Charger Villa Hier » |
| 5. `aujourdhui/` pas relu après l'envoi | **partiel** | relu après un envoi direct (test) ; pas quand une demande gardée part plus tard |

## BLOQUANT : une demande gardée peut encore être envoyée deux fois
`ecrans/accueiltelephone/Technicien.jsx::Technicien` et `commun/demanderAuBureau.jsx::DemanderAuBureau`. Joué deux fois, serveur en 503 :
1. « 2 coffrets AC » envoyé : « Gardé sur le téléphone : la demande partira avec le réseau. », tête « 1 à envoyer ».
2. Page rouverte : cette phrase a disparu. Il ne reste que « 1 à envoyer », sans dire quoi ; « Demander au bureau » est proposé comme si rien n'était fait.
3. Même demande refaite : « 2 à envoyer ». Au retour du serveur, DEUX `POST demandes-achat/demander/` au même corps, avec deux clés différentes : le bureau reçoit deux fois la demande, et une clé lue côté serveur n'y peut rien.

Correction : lire `useEnvois().gardes`, filtrer `url === adresses.demander`, montrer chaque demande gardée (son texte, son chantier, « pas encore partie ») et, dans le formulaire, ne pas proposer de refaire la même demande pour le même chantier.

## Autre défaut de code
`Technicien.jsx::Technicien` (`envoyee`) : la demande gardée une fois partie, la tête dit « Tout est envoyé » et l'écran dit encore « Gardé sur le téléphone : la demande partira avec le réseau. » (rendu). Tirer cette phrase de `gardes`, et relire `aujourdhui/` quand la file se vide.

## Dû au serveur
- `demandes-achat/demander/` : seul l'échantillon de contrat existe sur cette branche, aucune vue dans `apps/installations`. Droit du technicien et lecture de la clé : non vérifiés.
- Une demande en texte libre (la seule que ce formulaire envoie) : l'échantillon d'`aujourdhui/` ne sert pas son texte. Avec `articles` vide, la carte dit « Votre demande » sans dire quoi (rendu). Servir `texte`, puis l'afficher.

# Relecture 3 — verdict : FIDÈLE (le BLOQUANT est levé)
Relu sur `8ea8aa08ce`, port 5322, capture reprise : `deborde`, `petits`, `basses`, `erreurs` vides, `dores` 1, `hauteurPage` 844. « pas encore commandé. » reste d'un seul tenant, comme la planche.
- **BLOQUANT, ok.** Serveur en 503, demande gardée, `page.reload()`, même demande refaite, encore un rechargement, encore refaite : 5 `POST` en échec, UNE clé, « 1 à envoyer ». Au retour : 1 seul `POST` réussi, même clé. Même résultat page fermée puis rouverte. La demande gardée est dite avec son texte et son chantier.
- « Gardé » après le départ : ok, il disparaît, et `aujourdhui/` est relu une fois.
- Écarts dus au serveur : « ce matin » et « Au plus tôt mercredi 30. » sont omis, sans rien inventer mais sans le signaler. Demande sans article : « détail non repris ici », dit en clair.
- **À corriger, hors de cet écran : quantité corrigée** (`demanderAuBureau.jsx::DemanderAuBureau`, formulaire avec article, donc TelProduit). La correction garde la clé de la première. Si la première avait atteint le serveur, il répond 409 (`core/idempotency.py::_reserver` ; simulé, la route n'existe pas encore) :
  - refus reçu plus tard : l'en-tête dit « Cet envoi a déjà été reçu avec un autre contenu ». Une seule demande au bureau, l'ancienne quantité.
  - refus reçu formulaire ouvert : l'écran dit « Cette « Idempotency-Key » a déjà été utilisée… » ; un second appui part sous une NOUVELLE clé, et le bureau a 2 onduleurs ET 3 onduleurs, sans lien entre les deux.
  - Ici, sans effet : le texte libre refait repart tel quel.
- Fusion d'essai avec `lane/l5stk-chercher` (`6df8992eba`) : sans conflit, 62 tests sur 62 (deux écrans et `commun`).
- Non vérifié : la route `demander/` et le droit du technicien au serveur, absents de cette branche.
