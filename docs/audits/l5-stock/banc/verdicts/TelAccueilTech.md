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
