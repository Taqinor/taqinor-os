from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    DevisViewSet,
    LigneDevisViewSet,
    BonCommandeViewSet,
    FactureViewSet,
    LigneFactureViewSet,
    PaiementViewSet,
    AvoirViewSet,
    NoteDebitViewSet,  # ZFAC4
    email_config,
    client_credit_warning,
    releve_dry_run,
    releve_commit,
    roof_config,
    DevisPresetViewSet,  # QJ16-wiring
    RegulatoryDossierViewSet,  # FG268
    DossierChecklistItemViewSet,  # FG268
    DossierExchangeViewSet,  # FG269
    SubventionDossierViewSet,  # FG270
    Regularisation8221ViewSet,  # FG271
    CommissioningTestViewSet,  # FG274
    IVCurveCaptureViewSet,  # FG275
    AsBuiltPackViewSet,  # FG276
    AttestationConformiteViewSet,  # FG277
    TestPerformanceReceptionViewSet,  # FG278
    AttestationREViewSet,  # FG287
    RemiseEncaissementViewSet,  # XFSM19
    ListePrixViewSet,  # XSAL1-2
    prix_applicable_view,  # XSAL3
    ParametresGammesView,  # PVMRQ
    PlanCommissionViewSet,  # WIR281/XSAL6
)
from .views.assistant import CatalogueAssistantView  # COP2-V2
from .views.assistant import ImpayesAssistantView  # copilote vague 2 (VAD2)
from .views.assistant import FacturesAssistantView  # copilote vague 2 (VAD3)
from .views.assistant import RelanceWhatsappAssistantView  # copilote vague 2 (VAD8)
from apps.facturation.recouvrement import (  # ODX18 — mêmes vues sous facturation/
    FollowupLevelViewSet,
    ParametrageRelanceClientViewSet,  # ZFAC8
    PromessePaiementViewSet,
    relances_list,
    balance_agee,
    client_releve,
    client_releve_pdf,
    lettre_relance_pdf,
    client_score_comportement,  # XFAC15
)
from .public_views import (
    proposal_data, proposal_pdf,
    proposal_roof_image,  # ACAL314
    suivi_public,  # QX34
)
from .public.signature_views import (  # SPL253
    proposal_accept,
    # QW5 — mêmes vues QJ27, aliasées ici sous le mount `ventes/` (le site
    # les appelle ici, pas sous `public/` — jamais de logique dupliquée).
    proposal_contact_request, proposal_request_otp,
    proposal_request_otp_lecture, proposal_verify_otp_lecture,  # L-NIV
    proposal_activate_option,  # XSAL5
    proposal_decliner,  # ADEV98
)
from .public.lecture_views import proposal_engagement, proposal_vu  # XSAL16, SPL246, ADEV98
from .public.paiement_views import proposal_virement_declare  # QX33be, SPL252
from .public.visite_views import proposal_demande_visite  # CADV131
from .dashboard_view import dashboard_quote_to_cash
from .views.a_faire import ventes_a_faire
from .insights_view import cash_flow_forecast, analyse_facturation_view  # ZFAC10
from .journal_view import journal_ventes, export_comptable, export_status
from .numbering_view import numerotation_audit, numerotation_preview
from .extra_docs_views import lettre_relance_premium, fiche_remise_premium
from .diagram_views import schema_unifilaire, schema_unifilaire_devis  # FG252
from .etude_horaire_view import etude_horaire_preview  # CJ2a
from .etude_pompage_view import etude_pompage_preview  # AGR121
from .etude_ci_view import (devis_recomposer_batteries, devis_reviser_apres_visite,  # D-HYB-4, CORC2
                            etude_ci_preview)  # CIQ118
from .views.economie_pompage import economie_pompage_preview  # AGR206
from .views.conception import apercu_conception, conception_du_lead  # ADEV137
from .views.devis_etudes import mettre_a_jour_conception  # ADEV148
from .economie_ci_view import economie_ci_preview  # CIQ210
from .roof_load_view import roof_load_check  # FG253
from .connection_declaration_view import declaration_raccordement  # FG272
from .calendrier_view import calendrier_reglementaire  # FG273

router = DefaultRouter()
router.register(r'devis', DevisViewSet)
router.register(r'devis-lignes', LigneDevisViewSet)
router.register(r'bons-commande', BonCommandeViewSet)
router.register(r'factures', FactureViewSet)
router.register(r'factures-lignes', LigneFactureViewSet)
router.register(r'paiements', PaiementViewSet)
router.register(r'avoirs', AvoirViewSet)
router.register(r'notes-debit', NoteDebitViewSet, basename='note-debit')
# WIR104 — la surface « fiche technique » de ventes (FG254/DC35) est RETIRÉE :
# elle doublait `/stock/fiches-techniques/`, seule version réellement consommée
# (le frontend n'appelait que `stockApi`). Le modèle `ventes.FicheTechnique`
# reste en base (aucune migration destructive) mais n'a plus d'API — une seule
# surface « fiche technique » est désormais exposée, celle de `stock`.
router.register(r'niveaux-relance', FollowupLevelViewSet,
                basename='niveau-relance')
# ZFAC8 — réglage responsable/mode de relance par client.
router.register(r'parametrages-relance-client', ParametrageRelanceClientViewSet,
                basename='parametrage-relance-client')
# XFAC5 — promesses de paiement (suspendent la relance auto jusqu'à échéance).
router.register(r'promesses-paiement', PromessePaiementViewSet,
                basename='promesse-paiement')
# QJ16-wiring — presets de devis (list + destroy uniquement).
# La création passe par POST /devis/{id}/save-preset/ sur le DevisViewSet.
router.register(r'presets', DevisPresetViewSet, basename='devis-preset')
# FG268 — dossiers réglementaires de raccordement + checklist par étape.
router.register(r'dossiers-reglementaires', RegulatoryDossierViewSet,
                basename='dossier-reglementaire')
router.register(r'dossiers-checklist', DossierChecklistItemViewSet,
                basename='dossier-checklist')
# FG269 — journal de la navette opérateur (échanges ONEE/distributeur).
router.register(r'dossiers-echanges', DossierExchangeViewSet,
                basename='dossier-echange')
# FG270 — éligibilité & suivi des subventions/incitations.
router.register(r'subventions', SubventionDossierViewSet,
                basename='subvention')
# FG271 — workflow de régularisation Article 33 / déclarations 82-21.
router.register(r'regularisations-8221', Regularisation8221ViewSet,
                basename='regularisation-8221')
# FG274 — fiches de recette IEC 62446 (mise en service).
router.register(r'recettes-mes', CommissioningTestViewSet,
                basename='recette-mes')
# FG275 — captures de courbe I-V par string.
router.register(r'courbes-iv', IVCurveCaptureViewSet,
                basename='courbe-iv')
# FG276 — packs documentaires as-built.
router.register(r'packs-asbuilt', AsBuiltPackViewSet,
                basename='pack-asbuilt')
# FG277 — attestations de conformité électrique.
router.register(r'attestations-conformite', AttestationConformiteViewSet,
                basename='attestation-conformite')
# FG278 — tests de performance de réception (PR initial).
router.register(r'tests-pr-reception', TestPerformanceReceptionViewSet,
                basename='test-pr-reception')
# FG287 — attestations d'énergie renouvelable.
router.register(r'attestations-re', AttestationREViewSet,
                basename='attestation-re')
# XFSM19 — rapprochement des encaissements terrain par technicien.
router.register(r'remises-encaissement', RemiseEncaissementViewSet,
                basename='remise-encaissement')
router.register(r'listes-prix', ListePrixViewSet, basename='liste-prix')  # XSAL1-2
# AFAC19 (C-AFAC-015, D-AFAC-82) — la route `mandats-paiement` (XCTR22) est
# PARQUÉE : aucun appelant MVP. Modèles MandatPaiement / TentativeDebitMandat
# et leurs lignes conservés ; retour éventuel par la branche d'archive.
# WIR281/XSAL6 — plans de commission (CRUD + action `resoudre`). Endpoint
# ENTIER gate `prix_achat_voir` : GARDE MARGE (cf. views/plan_commission.py).
router.register(r'plans-commission', PlanCommissionViewSet,
                basename='plan-commission')

urlpatterns = [
    # Q6/Q7 — Proposition web tokenisée (données JSON + e-signature). Jeton
    # ShareLink (long, imprévisible, expirant) ; pas de login. Placé AVANT le
    # routeur pour ne pas être avalé par la route /devis/.
    # headless: page de proposition publique (apps/web), aucun ecran ERP en face
    path('proposal/<str:token>/', proposal_data, name='proposal-data'),
    # headless: e-signature depuis la page de proposition publique (apps/web)
    path('proposal/<str:token>/accept/', proposal_accept,
         name='proposal-accept'),
    # Flux PDF CLIENT du devis derrière le même jeton de proposition (W116) —
    # affichage inline. Placé AVANT le routeur (comme les autres routes
    # proposal/) pour ne pas être avalé par la route /devis/.
    # headless: PDF ouvert par le client dans son navigateur, jamais par axios
    path('proposal/<str:token>/pdf/', proposal_pdf, name='proposal-pdf'),
    # ACAL314 — l'affiche de toiture servie MÊME ORIGINE (jamais minio:9000).
    # headless: <img> de la page de proposition publique (apps/web)
    path('proposal/<str:token>/roof-image/', proposal_roof_image,
         name='proposal-roof-image'),
    # QW5 — le site poste sur CE mount (ventes/), pas sur public/ où ces vues
    # QJ27 vivent déjà (apps/ventes/public_urls.py) — sans cet alias, 404.
    # Même vue, jamais de logique dupliquée.
    # headless: demande de rappel postee par la page de proposition (apps/web)
    path('proposal/<str:token>/contact/', proposal_contact_request,
         name='proposal-contact-ventes'),
    # headless: code a usage unique demande par la page publique (apps/web)
    path('proposal/<str:token>/otp/', proposal_request_otp,
         name='proposal-otp-ventes'),
    # L-NIV (24/08/2026) — OTP de LECTURE (ShareLink.otp_lecture), distinct de
    # l'OTP de signature ci-dessus. headless: demandé/vérifié par la page
    # publique (apps/web) avant que proposal_data/proposal_pdf ne servent la
    # proposition sur un lien où le commercial l'a activé.
    path('proposal/<str:token>/otp-lecture/demander/',
         proposal_request_otp_lecture, name='proposal-otp-lecture-demander'),
    path('proposal/<str:token>/otp-lecture/verifier/',
         proposal_verify_otp_lecture, name='proposal-otp-lecture-verifier'),
    # XSAL16 — beacon d'engagement par section (backend only ; l'émission
    # côté page proposition part dans docs/WEB_PLAN.md).
    # headless: beacon d'engagement emis par la page publique (apps/web)
    path('proposal/<str:token>/engagement/', proposal_engagement,
         name='proposal-engagement'),
    # QX33be — déclaration de virement d'acompte (client).
    # headless: declaration de virement postee par le client (apps/web)
    path('proposal/<str:token>/virement/', proposal_virement_declare,
         name='proposal-virement-ventes'),
    # XSAL5 — activation self-service d'une ligne optionnelle (avant signature).
    # headless: activation d'option self-service depuis la page publique
    path('proposal/<str:token>/activer-option/', proposal_activate_option,
         name='proposal-activate-option-ventes'),
    # ADEV98 — beacon de lecture HUMAINE (après quelques secondes de visibilité).
    # headless: beacon de lecture emis par la page publique (apps/web)
    path('proposal/<str:token>/vu/', proposal_vu, name='proposal-vu-ventes'),
    # ADEV98 — « Décliner / demander un délai » (motif fermé, aucun statut écrit).
    # headless: declin poste par le client depuis la page publique (apps/web)
    path('proposal/<str:token>/decliner/', proposal_decliner,
         name='proposal-decliner-ventes'),
    # CADV131 — demande de visite technique (créneaux souhaités, aucune visite créée).
    # headless: demande de visite postee par le client depuis la page publique (apps/web)
    path('proposal/<str:token>/visite/', proposal_demande_visite, name='proposal-visite-ventes'),
    # QX34 — suivi post-signature public en lecture seule (timeline jalons).
    # headless: suivi post-signature public, ouvert par lien tokenise
    path('suivi/<str:token>/', suivi_public, name='suivi-public'),
    # Export comptable : journal des ventes + résumé TVA (.xlsx).
    path('journal-ventes/', journal_ventes, name='journal-ventes'),
    # Export comptable DGI (groundwork) : factures validées d'une plage,
    # ventilation TVA par ligne + ICE + totaux, en .xlsx OU .csv. FG49 :
    # ?layout=grand-livre → grand-livre codé par compte CGNC (fiduciaire).
    path('export-comptable/', export_comptable, name='export-comptable'),
    # SCA41 — statut + téléchargement pré-signé d'un export xlsx asynchrone
    # (voie déclenchée au-delà du seuil de lignes), borné société.
    path('export/status/<str:token>/', export_status, name='export-status'),
    # Audit de la numérotation séquentielle (trous/doublons) — admin.
    path('numerotation-audit/', numerotation_audit, name='numerotation-audit'),
    # Aperçu du prochain numéro RÉEL par type de pièce (L770/L786).
    path('numerotation-preview/', numerotation_preview,
         name='numerotation-preview'),
    # Recouvrement (vue/consigne/impression — jamais d'envoi).
    path('relances/', relances_list, name='relances-list'),
    path('balance-agee/', balance_agee, name='balance-agee'),
    path('clients/<int:client_id>/releve/', client_releve, name='client-releve'),
    path('clients/<int:client_id>/releve-pdf/', client_releve_pdf,
         name='client-releve-pdf'),
    # XFAC15 — badge de comportement de paiement (fiche client).
    path('clients/<int:client_id>/score-comportement/',
         client_score_comportement, name='client-score-comportement'),
    path('factures/<int:facture_id>/lettre-relance-pdf/', lettre_relance_pdf,
         name='lettre-relance-pdf'),
    # Documents premium ADDITIFS (langage visuel du devis) — rendus à la volée.
    # Lettre de relance premium niveau 1/2/3 (?niveau=) et fiche de remise.
    path('factures/<int:facture_id>/lettre-relance-premium/',
         lettre_relance_premium, name='lettre-relance-premium'),
    path('chantiers/<int:chantier_id>/fiche-remise-premium/',
         fiche_remise_premium, name='fiche-remise-premium'),
    # FG252 — brouillon de schéma unifilaire (SVG), dossier technique.
    # Placé AVANT le routeur pour ne pas être avalé par la route /devis/.
    path('devis/<int:pk>/schema-unifilaire/', schema_unifilaire_devis,
         name='devis-schema-unifilaire'),
    path('schema-unifilaire/', schema_unifilaire, name='schema-unifilaire'),
    # FG272 — déclaration de raccordement BT/MT pré-remplie (JSON ou PDF).
    # Placée AVANT le routeur pour ne pas être avalée par la route /devis/.
    path('devis/<int:pk>/declaration-raccordement/',
         declaration_raccordement, name='devis-declaration-raccordement'),
    # FG253 — aide au calcul de charge structure toiture (alerte dépassement).
    path('toiture/charge/', roof_load_check, name='toiture-charge'),
    # CJ2a — moteur horaire : économies RÉELLES (intégration production ×
    # consommation, mois par mois) + dimensionnement. Aucune écriture ; c'est
    # la source UNIQUE des chiffres d'économie que l'écran affichera (CJ2b).
    path('etude-horaire/preview/', etude_horaire_preview,
         name='etude-horaire-preview'),
    # CIQ118 — aperçu serveur C&I (D-CIQ-0) : un seul calcul
    # (``domain/etude_ci.etudier_ci``), aucune écriture.
    path('etude-ci/preview/', etude_ci_preview, name='etude-ci-preview'),
    # CORC2 — devis C&I révisé après la visite technique validée.
    path('etude-ci/reviser-apres-visite/', devis_reviser_apres_visite,
         name='etude-ci-reviser-apres-visite'),
    # D-HYB-4 (17/11/2026) — brouillon C&I : N batteries choisies (1 ≤ N ≤ R).
    path('etude-ci/recomposer-batteries/', devis_recomposer_batteries,
         name='etude-ci-recomposer-batteries'),
    # AGR121 — aperçu serveur du pompage agricole (D-AGR-1) : un seul calcul
    # (``domain/pompage.etudier_pompage``), aucune écriture.
    path('etude-pompage/preview/', etude_pompage_preview,
         name='etude-pompage-preview'),
    # ADEV137 (D-ACAL-97) — la conception rangée du lead (moteur unique) et
    # son aperçu sans écriture.
    # headless: aperçu lu par l'écran devis à venir (AGEN11), aucun écran avant
    path('conception/apercu/', apercu_conception, name='conception-apercu'),
    # headless: lue par la fiche du lead (ALEA71) et le calepinage (ACAL2012), à venir
    path('conception/<int:lead_id>/', conception_du_lead, name='conception-lead'),
    # ADEV148 — « Mettre à jour » un brouillon retouché sur la conception courante.
    # headless: bouton de l'écran devis à venir (AGEN12), aucun écran avant
    path('devis/<int:devis_id>/mettre-a-jour-conception/', mettre_a_jour_conception,
         name='devis-mettre-a-jour-conception'),
    # AGR206 — aperçu de l'économie DÉCLARÉE de pompage (même calcul que
    # ``GET devis/<pk>/economie-pompage/``), aucune écriture.
    path('economie-pompage/preview/', economie_pompage_preview,
         name='economie-pompage-preview'),
    # CIQ210 — aperçu de l'économie C&I (même calcul que
    # ``GET devis/<pk>/economie-ci/``), aucune écriture.
    path('economie-ci/preview/', economie_ci_preview,
         name='economie-ci-preview'),
    # N87 — état du compte d'envoi email (informatif, lecture seule).
    path('email-config/', email_config, name='email-config'),
    # Config carte pour l'outil de conception 3D de toiture (ERP même origine) :
    # clé MapTiler / token Mapbox d'environnement, lus par la page ToitureDesign.
    path('roof-config/', roof_config, name='roof-config'),
    # FG41 — avertissement plafond de crédit client (soft warning, jamais blocage).
    path('clients/<int:client_id>/credit-warning/', client_credit_warning,
         name='client-credit-warning'),
    # FG42 — import relevé bancaire (dry-run + commit).
    path('paiements/import-releve/dry-run/', releve_dry_run,
         name='paiements-import-releve-dry-run'),
    path('paiements/import-releve/commit/', releve_commit,
         name='paiements-import-releve-commit'),
    # Ventes L5 — la page « À faire » : ses trois groupes en un seul appel.
    path('a-faire/', ventes_a_faire, name='ventes-a-faire'),
    # FG45 — tableau de bord Quote-to-Cash (agrégation lecture seule).
    path('dashboard/', dashboard_quote_to_cash, name='ventes-dashboard'),
    # FG47 — prévision cash-flow / encaissements à venir (lecture seule).
    path('insights/cash-flow/', cash_flow_forecast, name='ventes-cash-flow'),
    path('etats/analyse-facturation/', analyse_facturation_view,
         name='ventes-analyse-facturation'),
    # FG273 — calendrier réglementaire & alertes d'expiration (lecture seule).
    path('calendrier-reglementaire/', calendrier_reglementaire,
         name='calendrier-reglementaire'),
    # XSAL3 — résolution de prix (liste client + règles/paliers XSAL1-2).
    path('prix-applicable/', prix_applicable_view, name='prix-applicable'),
    # PVMRQ — réglages « offre à deux gammes » par société (singleton).
    path('parametres-gammes/', ParametresGammesView.as_view(),
         name='parametres-gammes'),
    # COP2-V2 — catalogue vendable lu par l'assistant (contrat
    # ``assistant_catalogue.json``).
    path('assistant/catalogue/', CatalogueAssistantView.as_view(),
         name='assistant-catalogue'),
    # Copilote vague 2 (VAD2) — « qui me doit de l'argent ? » (contrat
    # ``assistant_impayes.json``).
    path('assistant/impayes/', ImpayesAssistantView.as_view(),
         name='assistant-impayes'),
    # Copilote vague 2 (VAD3) — retrouver une facture (contrat
    # ``assistant_factures.json``).
    path('assistant/factures/', FacturesAssistantView.as_view(),
         name='assistant-factures'),
    # Copilote vague 2 (VAD8) — WhatsApp de relance d'une facture (modèle
    # « relance » validé, opposition et contestation refusées).
    path('assistant/factures/<int:pk>/relance-whatsapp/',
         RelanceWhatsappAssistantView.as_view(),
         name='assistant-relance-whatsapp'),
    path('', include(router.urls)),
]
