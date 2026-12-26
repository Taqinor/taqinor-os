# Rejugement 8, tête 51fbb9b14c, pile chl5 (horloge 2026-12-26)

Bilan sur 14 tâches : 7 PASS, 7 PARTIEL, 0 FAIL, 0 tâche entièrement NON JOUABLE. Captures et relevés : `cap/`.

| Tâche | Verdict | Preuve | Clause manquante |
|---|---|---|---|
| ACHT1923 | PASS | Trois cas opposés (autre lead, même numéro, sans lead), Directeur, Responsable et Technicien : aucun lien tel ni WhatsApp, `telephone` nul, aucun numéro dans le réseau, « Contact refusé : la personne a demandé à ne plus être contactée », `lien-client` 409 ; témoin normal. `a2-rev_directeur-C.png`, `a3-rev_technicien-A.png` | Cloisonnement entre sociétés non joué (une seule société sur la pile) |
| ACHT2021 | PASS | « peu ×4 Partiel », « plein ×60 Disponible », « zéro ×4 Manquant » ; deux ordres de 6 pour un stock de 10 : tous deux « Partiel ». `a4-atelier-mixte.png` | |
| ACHT2010 | PASS | « L'argent déjà rattaché (paiements 2 000 DH) reste attaché… », même texte dans le 409 du serveur ; « Annuler » laisse la facture émise. `a4-brouillon2.png` | |
| ACHT2032 | PASS | Commercial et Admin Ventes : ni « Atelier » ni « Paramétrage des kits » (menu, Plus, Ctrl+K), route refusée, API 403 ; Responsable et Directeur ont les deux. `a6admin-plus.png`, `a6respo-plus.png` | |
| ACHT2034 | PASS | Chaque technicien ne lit que ses conflits ; conflit partagé : « un autre chantier occupe la même équipe ce jour-là », « 2 autres chantiers occupent… », l'autre chantier jamais nommé ; le Directeur lit tout. `a7-equipe-rev_technicien.png`, `a7b-equipe-rev_technicien2.png` | Cas camionnette absent de la pile |
| ACHT1924 | PARTIEL | Page publique : mise en service saisie le 26/12 et datée du 23/12 → « 23 déc. » ; compte rendu (page et PDF) sans date réelle : aucune date de réalisation ; avec : « Réalisée le 24/12/2026 » ; visite pointée : « 26 déc. ». `b1-apres-mes.png`, `b1b-visite-tardive.png`, `b1c-rapport-*.png`, `b1c-cr-*.pdf`, `b1c-visite-arrivee.png` | Portail client « Mes chantiers » non ouvert (aucun compte client utilisable) ; visite saisie après coup sans arrivée pointée non productible (date passée refusée 409) |
| ACHT2025 | PARTIEL | Aucun « #n » dans les six onglets ; noms lus en Comptes, Documents, Jalons, Demandes ; « — » quand il n'y a pas de fiche. `b2b-documents-apres.png` | « Acceptations de devis » et « Paiements de facture » vides : lignes créées seulement par un client depuis le portail |
| APOD20 | PARTIEL | Directeur : modèle enregistré, message vu ; Responsable : bouton absent, POST 403 « Réservé au Directeur. ». `b4dir-modele.png`, `b4res-editeur.png` | Clause Administrateur : aucun compte de ce rôle |
| APOD70 | PASS | Devis industriel accepté DEV-202612-0005, Directeur, ligne + étude + registre changés en un enregistrement. « Annuler » : une seule requête (409), aucun message, devis relu inchangé, écran éditable. « Passer outre » : un seul dialogue, puis lignes, étude et registre écrits (200, en-tête directeur), réouverture avec les nouvelles valeurs. `b3b-dialogue.png`, `b3b-apres-annuler.png`, `b3c-apres-passe-outre.png`, `b3c-o.json` | La surcharge de registre de départ a été posée par l'API, pas à l'écran |
| APOD10 | PARTIEL | Côté Directeur PASS : étape créée (201) puis retirée (204) ; chantier clôturé rouvert avec motif et passe-outre, écrit à l'historique. Responsable : 403 aux deux gestes | Clause Administrateur : aucun compte de ce rôle |
| ACHT1401 Fiche | PARTIEL | PROCHE : même structure et mêmes positions. `cote-fiche.png` | Écarts restants : fil « Le chantier passe de… » / « Paiement reçu » au lieu de « Pose planifiée » / « Acompte reçu » ; lus dans fid8, non remesurés : bandeau 195 px contre 188, entrée photos séparée, jargon de synchronisation sur la fiche 73 |
| ACHT1404 Planning | PARTIEL | PROCHE : vues, équipes, hachures, légende, proposition « Valider », conflits et charge présents. `cote-planning.png` | Écarts restants : « · jours 1 à 2 » ; lus dans fid8, non remesurés : carte proposée limitée au jour de pose, texte et marge du panneau de conflits, cases météo vides ou coupées, hauteurs de ligne |
| ACHT1405 Réception | PARTIEL | PROCHE : même structure, promesse après signature conforme. `cote-reception.png` | Écarts restants : en-tête « 1 onduleur · pose le… » ; lus dans fid8, non remesurés : formes « 6 constats sur 6 », « 0,4 Ω · Conforme », « Il produit » sans gras. Essais remplis et état après signature non vus (signature interdite) |
| ACHT1406 Page client | PASS | FIDÈLE, comme fid8 ; différences couvertes par D-CHL5-47 et D-CHL5-48 ou par les données du semis. `cote-client.png` | |

fid8 a été jugé sur la tête 529caca2dd, antérieure à celle-ci : les écarts qui n'en viennent que de là peuvent avoir changé.

## Vu en passant (hors verdict)
- Une date de mise en service seule fait lire au client « La réception est faite avec vous. 23 déc. », sans procès-verbal. `b1-apres-mes.png`
- Onglet interne « Jalons de chantier » : « Matériel commandé 26/12/2026 » est le jour du clic. À vérifier au portail.
- Montants encore en « MAD » dans l'émission de facture, le tableau de bord et l'éditeur de devis.
- Atelier : une ligne d'historique vide « Directeur — : — → — ».
- Même avec le passe-outre, le Directeur ne peut pas enregistrer une visite passée, ni terminer une intervention sans les photos obligatoires.

## Laissé sur la pile (tout est « ZW … — test »)
- Leads 2408 à 2414, 2415 à la corbeille ; clients 2685 à 2688, 2699 à 2701, « ZW Acompte » et six clients « Conflit ».
- Chantiers 118 à 121, 125 à 134 ; interventions 27 à 30 et 33 à 47 (39 et 40 terminées avec six photos fabriquées chacune) ; visites 49 et 50.
- Produits 22810 à 22813, trois kits, ordres ASM-202612-0001 à 0003.
- Devis DEV-202612-0001 et DEV-202612-0005 (acceptés ; le second à 215 000 DH par passe-outre, avec deux surcharges de registre).
- Facture FAC-202612-0027 (émise, 2 000 DH encaissés) ; demandes de portail 1 et 2, documents de portail 1 et 2.
- Réglage de société : modèle d'acte « Contrat d'installation » enregistré avec les textes non modifiés, NON remis. L'étape `zw_essai` a été retirée.
- Aucune fiche du semis modifiée, aucun rôle changé, rien signé, rien envoyé.
