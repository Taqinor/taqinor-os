# Reporting L5 : décisions du fondateur du 01/01/2027

Répondues par Reda via le bureau le 01/01/2027 (outil de question), rapportées à la session cloud Reporting. Textes complets
et choix écartés : `docs/audits/l5-reporting/decisions-a-poser.md`. Les numéros « D… » ci-dessous sont ceux de ce fichier.

**Un mot, une définition (D1, D3, D6, D22)**
- **Encaissé** = argent reçu, à la date du paiement, TTC. Lu chez Ventes / facturation, jamais recalculé dans Reporting.
- **CA** = factures moins avoirs, HT. **Signé** = devis accepté, HT, à sa date d'acceptation (le devis signé EN VIGUEUR, D2).
- **Taux de signature** = devis signés / devis envoyés sur la période. **Délai** = du premier contact à la signature.
- **Créances** = celles de la balance âgée. Un retard compte dès le premier jour (D4).
- **Pose terminée** = fin du chantier. **kWc signés** = puissance des devis signés en vigueur. Un chantier sans date est compté à part.

**Écrans**
- D8 : regard du matin = sept chiffres (encaissé du mois, à encaisser dont en retard, CA facturé, devis envoyés, devis signés,
  pipeline, chantiers en cours) puis « À traiter » ; même page pour tous, bornée aux droits. D7 : mois entamé comparé aux
  mêmes jours du mois précédent.
- D9 : « Mes chiffres » avec l'objectif, SANS la commission. D10 : plus d'onglet « Classement ».
- D12 : créances à un seul endroit (balance âgée) ; « Rapports croisés » et « Mes rapports » sous une seule entrée.
- D11 : « Configuration des tableaux de bord » sort du menu. D21 : « MAD », milliers séparés par une espace.
- D13 : un écran refait vit à côté de l'ancien, avec un lien « Ancien écran », jusqu'à l'accord ÉCRIT de Reda.

**Comptable, envois, droits**
- D15 : paquet du mois au format courant (journal, encaissements, balance âgée, factures PDF), relu ensuite par son comptable.
  **Le régime de TVA (débits ou encaissements) est INCONNU** : écrire « régime à confirmer », jamais une valeur par défaut muette.
- D16 : un seul système d'envois programmés, créé à l'écran ; il écrit la période couverte et prévient en cas d'échec.
- D23 : qui peut voir sans pouvoir exporter ne reçoit aucun fichier par e-mail, avec le motif dans l'historique.
- D5 : marge par chantier sans les annulés, « coût manquant » écrit ; d'abord vérifier que les coûts sont réellement saisis.
- D17 : Magasinier, Commercial terrain et Admin RH ne voient plus visites, contrats et garanties (cloche, calendrier).
  D18 : l'archive d'un chantier suit les droits de la fiche du chantier.
- Non posé : D19 (NTMKT46 et NTMKT47 restent parquées).

**Devis envoyés (décision du 02/01/2027, rapportée par le bureau Ventes)**
- Question posée : novembre montrait 74 sur un écran et 86 sur un autre. Réponse de Reda : « Once per file, in the month first sent ».
- Un dossier (toutes ses versions et ses renvois) compte UNE fois, au mois de son PREMIER envoi, avec le montant de cette version.
  Source unique : `ventes.selectors.devis_envoyes_periode` ; jamais un autre comptage sur `date_envoi`.
- Dossier = chaîne de révision (`superseded_by`). Deux variantes ou gammes restent deux devis : non tranché par Reda.

**Rapport envoyé par WhatsApp (décision du 02/01/2027, rapportée par le bureau Ventes)**
- Le lien ouvrait le rapport sans connexion, 7 jours. Réponse de Reda : « Require login ». Un lien de rapport mène à la connexion, puis au rapport
  pour un compte qui a le droit de le lire. Jamais de route publique à jeton pour un rapport envoyé.

**Objectifs de CA (décision du 02/01/2027, rapportée par le bureau Ventes)**
- « Yes, convert existing » : une cible de CA se saisit, se mesure et s'affiche HT ; celles d'avant sont converties UNE fois, au taux
  `CompanyProfile.tva_standard` de la société. Remplace « il ressaisit les cibles ». Montrer l'avant et l'après à Reda avant le merge.
