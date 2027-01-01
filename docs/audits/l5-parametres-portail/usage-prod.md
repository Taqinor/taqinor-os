# Usage réel en production — lecture seule du 01/01/2027

Lu par une requête directe sur les modèles (compte des lignes, aucun sélecteur, aucune écriture), conteneur Django de la
production, code déployé `d95807cef1` (28/12/2026). Toutes sociétés confondues, société d'essai comprise. « 90 j » = lignes
créées depuis 90 jours ; « - » = le modèle n'a pas de date de création lisible.

## Portail client — presque pas servi
| Modèle | Total | 90 j |
|---|---|---|
| ComptePortailClient | 2 | 1 |
| InvitationPortail, AcceptationDevisPortail, PaiementFacturePortail, DocumentClientPortail, JalonChantierPortail, DemandeTicketPortail, PreferencePortail | 0 | 0 |

Aucun des 2 comptes ne s'est jamais connecté (`derniere_connexion` vide). Le portail n'a donc aucun utilisateur réel à ce
jour : sa refonte ne risque de gêner personne, et la question de fond est « pourquoi un client y viendrait ».

## Documents — 11 modèles servis sur 46
| Modèle | Total | 90 j |
|---|---|---|
| Document | 42 | 33 |
| DocumentVersion | 101 | 90 |
| DocumentActivity | 89 | 85 |
| AclGed | 34 | 23 |
| JournalAcces | 27 | 11 |
| ActeContractuel (`apps/documents`) | 20 | 20 |
| DocumentLien | 15 | 8 |
| PieceJointeImportee | 14 | 14 |
| Folder | 11 | 9 |
| RoutageDocumentaire | 8 | 8 |
| Cabinet | 6 | 3 |

À zéro : Coffre, DocumentChunk, DocumentTag, DocumentTagAssignment, DemandeApprobation, PartageGed, PolitiqueRetention,
ArchivageLegal, LegalHold, ControleIntegrite, DemandeSignatureDocument, RoleSignataire, SignataireDemande,
TypeChampSignature, ChampSignature, ModeleDocument, QuotaStockage, DepotPublic, ExigenceDossier, DemandeDocument,
ValidationOcrDocument, AnnotationDocument, TamponSociete, RegleDossier, ExecutionRegleDossier, RegleApprobationGed,
ChaineApprobationGed, PlanificationDocument, RegleAclMetadonnee, DemandeDisposition, CertificatDestruction, LotEnvoi,
FavoriGed, VueGedEnregistree, ModeleActe. Personne n'a jamais posé une étiquette, partagé un document par lien, demandé
une pièce, mis un favori ni enregistré une vue. 42 documents en tout : la plupart des pièces de l'entreprise vivent ailleurs.

## Paramètres — ce qui est rempli
| Modèle | Total | 90 j |
|---|---|---|
| SettingsAuditLog (changements de réglages) | 133 | - |
| CadenceRelanceEtape | 65 | 25 |
| UniteMesure | 10 | 10 |
| TauxTVA | 5 | 5 |
| CompanyProfile | 2 | - |
| Realisation | 2 | 0 |
| TariffSettings, DocumentTemplates | 1 | - |

À zéro : MessageTemplate, EmailTemplate, TranslationOverride, TraductionManquante, ConditionPaiement, ParametresPos,
BoutiquePos, GabaritDocumentCustom, StatutConfig, ApprovalPolicy. Les réglages d'autres apps rangés dans l'écran
Paramètres (rôles, équipe, étapes de chantier, kits…) ne sont pas comptés ici.

## Changements de réglages par section (journal `SettingsAuditLog`, 133 lignes, 4 utilisateurs distincts)
| Section | Changements |
|---|---|
| roles | 66 |
| profil | 29 |
| calepinage | 21 |
| utilisateurs | 12 |
| tarification | 4 |
| notifications | 1 |

La moitié des changements porte sur les rôles ; rôles, profil de la société et utilisateurs font 107 des 133. Le journal
ne couvre que les sections qui l'écrivent : une section absente de ce tableau n'est pas forcément inutilisée.

## Appels au serveur, depuis le dernier redémarrage des conteneurs (au plus 7 jours, après le deploy du 28/12)
`GET /api/django/parametres/…` : 126 appels (dont 53 pour les traductions, chargées par l'application elle-même).
`/api/django/ged/`, `/api/django/portail/`, `/api/django/documents/` : aucun appel dans cette fenêtre. Fenêtre courte et
en période de fêtes : un indice, pas une mesure.

## Notifications — beaucoup d'envois, presque rien de lu
12 105 notifications pour 9 destinataires, dont 6 921 depuis 90 jours ; **27 marquées lues, 12 078 non lues**. Par
destinataire (sans nom) : 4 547, 3 162, 2 575, 879, 476, 327, 127, 11, 1. Réglages personnels enregistrés : 3 ; abonnements
push : 6 ; règle de routage : 1. 10 modèles sur 18 sont vides.

| Type | Envois |
|---|---|
| devis_opened | 3 067 |
| visiteur_concurrent_suspecte | 1 634 |
| lead_new | 1 575 |
| lead_assigned | 1 386 |
| digest | 815 |
| stock_low | 662 |
| premier_contact_depasse | 504 |
| devis_nudge_due | 462 |
| relance_due | 329 |
| hot_lead_unread | 308 |
| lead_non_contacte | 214 |
| devis_expired | 192 |
| adsengine_alert | 167 |
| fetes_mobiles_a_saisir | 127 |
| facture_overdue | 111 |

« Non lue » veut dire que la ligne n'a pas été marquée lue dans l'application ; une notification vue par e-mail ou par
push n'est pas comptée comme lue ici.

## Tâches et agenda — à peine servi
10 tâches en tout (7 à faire, 3 faites ; 7 saisies rapides, 3 captures), 44 plans de journée, 44 incitations du coach,
6 gestes annulables, 2 jetons d'accès, 1 réglage de rythme, 1 suggestion. 14 modèles sur 21 sont vides.

## Rôles et connexion
33 rôles, 3 départements, 3 postes ; 9 comptes dont 6 actifs, 2 jamais connectés ; 6 appartenances à une société ;
477 sessions enregistrées dont 138 depuis 90 jours. Rappel : 66 des 133 changements de réglages portent sur les rôles.

## Non lu
Les journaux du serveur web sur une durée longue (ils repartent de zéro à chaque deploy) ; le poids et le type des 42
documents (le modèle ne porte pas de champ de type lisible directement).

## Pages par lien (proposition, suivi) — mesuré le 01/01/2027, lecture seule

Demandé par la synthèse du Portail client : avant de trancher « portail ou pages par lien », savoir si les pages par
lien servent. Source : `ventes.ShareLink` (compte direct) et le journal du conteneur nginx (depuis son dernier démarrage,
fenêtre demandée 30 jours, durée réelle non vérifiée).

| Mesure | Valeur |
|---|---|
| Liens de devis créés | 1 016, sur 642 devis distincts |
| Devis distincts dont le lien a été ouvert au moins une fois | 265 sur 642 (41 %) |
| Ouvertures comptées (somme) | 1 200 |
| Liens de devis créés sur 90 jours / ouverts pour la première fois sur 90 jours | 447 / 145 |
| Liens de devis consultés sur les 30 derniers jours | 66 |
| Liens de devis portant une mesure de lecture par section | 216 |
| Liens de facture | 12, dont 1 ouvert (2 ouvertures) |
| Signatures de devis enregistrées (`DevisSignature`) | 24 |
| Comptes du portail client | 2, jamais connectés (rappel) |

Limites : le compteur dit « ouvert », pas « lu » ; il peut compter des ouvertures de l'équipe ; un PDF envoyé en fichier
n'est pas compté. Dans le journal nginx, aucune requête vers une route publique de suivi de chantier n'apparaît (filtre
sur `suivi` : seule la route interne des relances du CRM sort) ; la route exacte de la page `/suivi` n'a pas été
identifiée, donc « zéro » n'est pas établi.

Lecture : la page de proposition par lien est le seul espace client réellement utilisé aujourd'hui.

## Liens de dépôt publics en production (01/01/2027, lecture seule)

`ged.DepotPublic` : 0 lien, actif ou non. Le lien de dépôt sans fin (constat D14 de l'étape 0, vérifié dans le code)
n'a donc exposé aucun dossier à ce jour.
