# Portail client : coût d'interaction (ligne de base, 127.0.0.1:5261, 01/01/2027)

Départ : tableau de bord, session ouverte. Téléphone = 390×844 tactile. Les attentes sont mesurées par script (instrument local, sans réseau mobile) ; elles incluent le temps de repos du réseau.

## Client
| Tâche | Gestes | Saisies | Écrans | Attente | Résultat / où l'on hésite |
|---|---|---|---|---|---|
| Première connexion | 2 | 5 (identifiant, mot de passe, puis 3) | 3 | 1,7 s à la connexion | Avertissement empilé ; au téléphone le formulaire imposé est coupé (PP-E0-01, 09) |
| Voir où en est mon projet | tél : défiler + « Mes chantiers » + « Voir le suivi » = 2 touches ; bureau : 2 clics | 0 | 2 | environ 1 s par écran | Pas de réponse : « Signé » (hors écran au téléphone), aucun jalon (PP-E0-15) |
| Ouvrir mon devis | 2 (Devis, PDF) | 0 | 1 + PDF | PDF 5,9 s la 1re fois, 0,5 s ensuite | Réussi ; le montant affiché cache une option (PP-E0-11) |
| Trouver ma facture | 1 (onglet) | 0 | 1 | environ 1 s | Réussi |
| Son PDF | impossible | | | | Aucun bouton, rien dans Documents (PP-E0-14) |
| Payer / savoir comment | 2 (onglet, « Payer ») | 0 | 1 | 0,9 s | Échec : pas de RIB ni de contact (PP-E0-13) |
| Ouvrir une demande SAV | tél : défiler + tuile + envoyer = 2 ; bureau : 2 | 2 (sujet, description) | 1 | 1,5 s | Réussi ; au téléphone le bouton n'a pas de texte visible |
| Trouver mes documents | bureau : 1 ; tél : impossible au doigt | 0 | 1 | environ 1 s | Onglet hors écran et pas de tuile (PP-E0-01) ; liste vide |
| Changer de langue | bureau : 1 ; tél : impossible | 0 | 0 | environ 1 s | Traduction partielle (PP-E0-18) ; en arabe au téléphone, écran vide (PP-E0-17) |
| Mot de passe oublié | impossible seul | | | | Aucun lien (PP-E0-04) ; il faut appeler |
| Changer son mot de passe | impossible sans connaître l'adresse | 3 | 1 | | PP-E0-21 |

## Équipe (rev_directeur et rev_responsable ; rev_commercial et rev_technicien : refusés)
| Tâche | Gestes | Saisies | Écrans | Attente | Résultat |
|---|---|---|---|---|---|
| Inviter un client (avec e-mail) | 5 depuis /apps (tuile, liste, client, « Créer un compte », « Provisionner l'accès ») | 0 (1 recherche possible) | 1 | création 1,8 s | Identifiant jamais montré ; envoi non confirmé (PP-E0-02) |
| Inviter un client sans e-mail | + CRM, fiche, « Éditer », enregistrer, revenir | 1 | 3 | non mesurée | Message clair |
| Renvoyer / réinitialiser l'accès | environ 4 par Paramètres > Utilisateurs | 2 (mot de passe deux fois) | 2 | non mesurée | Aucun geste sur la page Portail (PP-E0-02, 03) |
| Prendre en charge une demande SAV | 3 ici + création du ticket dans Après-vente | 1 (n° de ticket) | 2 | non mesurée | PP-E0-20 |

## Mesures d'écran (tableau de bord au téléphone, `28-invitation-pdf.json`)
5 tailles de texte (12, 14, 16, 20, 24 px) ; 20 cibles dont 12 sous 44 px de haut (onglets 32 px) ; 11 onglets ; page de 1033 px de haut et 1024 px de large.
