import os

from importlib import import_module

from django.apps import AppConfig
from django.core.checks import Warning as DjangoWarning, register
import logging

logger = logging.getLogger(__name__)


@register()
def _qx10_esign_otp_channel_check(app_configs, **kwargs):
    """QX10 — avertit si ``ESIGN_OTP_ENABLED`` est actif alors que le seul
    canal OTP disponible est le STUB WhatsApp (aucun BSP câblé).

    Sans email configuré, un client téléphone-seul ne peut alors PAS recevoir
    son code → il est bloqué hors de la signature. Simple avertissement au
    démarrage (jamais une erreur bloquante)."""
    warnings = []
    if os.getenv('ESIGN_OTP_ENABLED', '0').strip() == '1':
        try:
            from apps.ventes.email_service import is_email_configured
            email_ok = is_email_configured()
        except Exception:  # noqa: BLE001 — journalisé, dégradation propre (D-ENF22-BLE001)
            logger.warning("apps._qx10_esign_otp_channel_check : erreur ignorée (mode dégradé)", exc_info=True)
            email_ok = False
        if not email_ok:
            warnings.append(DjangoWarning(
                'ESIGN_OTP_ENABLED est actif mais le seul canal OTP est le '
                'stub WhatsApp (aucun BSP câblé) et aucun email n\'est '
                'configuré : les clients téléphone-seul ne recevront pas leur '
                'code et ne pourront pas signer.',
                hint='Configurer un backend email (BREVO_API_KEY/SENDGRID) ou '
                     'câbler un BSP WhatsApp avant d\'activer ESIGN_OTP_ENABLED.',
                id='ventes.W010'))
    return warnings


class VentesConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'apps.ventes'
    verbose_name = 'Ventes'
    module_manifest = {
        'key': 'ventes',
        'sku': 'solar_core',
        'label': 'Ventes',
        'icone': 'file-text',
        'depends': ['crm'],
        'description': 'Devis, bons de commande et facturation.',
        'categorie': 'Ventes',
    }

    def ready(self):
        # AG4/AG5 — enregistre les actions agentiques Ventes (flux devis →
        # facture → encaissement) dans le registre AG1. Import local pour
        # éviter les effets de bord à l'import et d'éventuels cycles au
        # démarrage. Idempotent si ready() est appelé plusieurs fois.
        from .agent_actions import register_ventes_actions
        register_ventes_actions()
        # NTDATA1 — déclare les datasets BI ventes (devis/factures/paiements)
        # dans `core.data_explorer`, exactement comme `sav` le fait : c'est
        # l'app propriétaire qui déclare, le noyau qui exécute. Idempotent.
        from . import bi_datasets
        bi_datasets.register_dataset()
        # YLEDG12 — abonne ventes à `payment_captured` (core FG370) : câble
        # les récepteurs du bus d'événements (M6). Import local, jamais
        # d'effet de bord à l'import du module.
        import_module(f'{self.name}.receivers')
        # ADEV139 — la conception rangée se relance quand une entrée change.
        import_module(f'{self.name}.conception.receivers')
        # QJR550 — plus de signal LigneDevis : l'instantané de configuration
        # (NTCPQ20) est pris une fois par geste (domain.cycle_vie).
        # QX36 — abonne le handler email entrant (réponse client → chatter +
        # notification sur le devis) au bus core.email_intake.
        from .inbound_email import register_ventes_inbound_handler
        register_ventes_inbound_handler()
        # PVSYNC — abonne ventes à `produit_modifie` (bus M6, émis par le
        # viewset produit du Stock) : une référence qui change recale les devis
        # BROUILLON/ENVOYÉ qui la portent. Le handler vit dans `services.py`
        # (aucun module de plus) et délègue à Celery après commit ; le
        # `dispatch_uid` rend l'abonnement idempotent si ready() est rejoué.
        from core.events import produit_modifie
        from .services import on_produit_modifie
        produit_modifie.connect(
            on_produit_modifie,
            dispatch_uid='ventes_resync_devis_on_produit_modifie')
        # NTGRC1 — fournisseur DSR (loi 09-08) des Ventes : `core.dsr` agrège
        # l'export/effacement sans importer aucune app métier ; c'est CHAQUE
        # app qui s'enregistre. Idempotent (le registre est un dict par nom).
        from . import dsr_provider
        dsr_provider.register()
        # ENF11 — déclarations OpenAPI des vues publiques dont l'AST est figé
        # par les goldens de déplacement (SPL246/252/253) : posées ici.
        from . import schema_apply
        schema_apply.appliquer_schemas()
        # ADOC131 (D-ADOC-4) — à la réception du chantier, le lien public de
        # suivi reçoit son échéance réception + 90 jours (bus M6, idempotent).
        from core.events import chantier_receptionne
        from .domain.suivi import on_chantier_receptionne
        chantier_receptionne.connect(
            on_chantier_receptionne,
            dispatch_uid='ventes_suivi_echeance_on_chantier_receptionne')
        # Lot 22 (fondateur 06/12/2026, réponse n° 2) — l'instant RÉEL où le
        # code du retrait des coupures commence à servir : posé à la première
        # connexion à la base d'un processus serveur (jamais migrate ni test).
        from .selectors_deploiement import brancher_mise_en_service
        brancher_mise_en_service()
