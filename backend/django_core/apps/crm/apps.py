import importlib
from django.apps import AppConfig
from django.core.checks import Warning as DjangoWarning, register


@register()
def _qjr414_meta_lead_ads_app_secret_check(app_configs, **kwargs):
    """QJR414 (DR3) — avertit BRUYAMMENT tant que ``META_LEAD_ADS_APP_SECRET``
    manque : le webhook Meta Lead Ads est alors FAIL-CLOSED et refuse tout POST.

    Le secret est posé par le fondateur au moment du deploy, jamais par un run.
    Tant qu'il manque, la synchronisation entrante reste EN PAUSE — c'est la
    décision DR3, pas une panne. Cet avertissement existe pour que cet état
    soit VISIBLE au démarrage plutôt que découvert par des leads manquants.

    Avertissement, jamais une erreur bloquante : un environnement qui n'utilise
    pas ce webhook démarre exactement comme avant.
    """
    from django.conf import settings

    if (getattr(settings, 'META_LEAD_ADS_APP_SECRET', '') or '').strip():
        return []
    return [DjangoWarning(
        'META_LEAD_ADS_APP_SECRET n\'est pas configuré : le webhook Meta '
        'Lead Ads est FAIL-CLOSED (DR3) et refuse tout POST (403). La '
        'synchronisation entrante des leads Meta reste EN PAUSE.',
        hint='Poser META_LEAD_ADS_APP_SECRET dans le .env du serveur au '
             'prochain deploy (voir .env.example).',
        id='crm.W010')]


class CrmConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'apps.crm'
    verbose_name = 'CRM'
    module_manifest = {
        'key': 'crm',
        'sku': 'solar_core',
        'label': 'CRM',
        'icone': 'users',
        'depends': [],
        'description': 'Pistes, opportunités et clients.',
        'categorie': 'Ventes',
    }

    def ready(self):
        # M6 — abonne le CRM aux événements métier (core.events) : avance
        # l'étape du lead à l'acceptation d'un devis sans couplage direct.
        importlib.import_module(f'{self.name}.receivers')
        # La fiche d'exemple suit le numéro du compte (post_save).
        importlib.import_module(f'{self.name}.exemple_prise_en_main')
        # AG6 — enregistre les actions agentiques CRM dans le registre AG1.
        from .agent_actions import register_crm_actions
        register_crm_actions()
        # NTDATA2 — déclare les datasets BI CRM (leads/clients) dans
        # `core.data_explorer` : l'app propriétaire déclare, le noyau exécute.
        from . import bi_datasets
        bi_datasets.register_dataset()
        # NTDATA11 — adaptateur de métrique « pipeline pondéré » : le calcul
        # (scorers lead par lead) reste ici, `semantic` ne connaît qu'une clé.
        from .selectors import register_metric_adapters
        register_metric_adapters()
        # XPLT23 — fournisseur DSR CRM (export/anonymisation loi 09-08).
        from . import dsr_provider
        dsr_provider.register()
        # CAD125 — les playbooks de SEGMENT (dossier 82-21, dossier FDA)
        # arrivent à la création de la société : un playbook que rien ne pose
        # est exactement le défaut relevé par l'audit sur `reveil_b`.
        from .signup_hooks import register_crm_signup_hooks
        register_crm_signup_hooks()
        # QX42 — enregistre les politiques de rétention CRM dans le registre
        # partagé YOPSB10 (core.retention) : le framework existait, son
        # registre était VIDE (aucune app n'y enregistrait de politique).
        # Purge les WebsiteLeadPayload traités + les ChatSessionPublique
        # inactives au-delà de la fenêtre founder-configurable (défaut
        # 180 j) — les payloads en erreur/non traités restent exemptés
        # (voir services.purge_website_lead_payloads).
        from core.retention import register_retention_policy, setting_days
        from .fiche_archivage import DEFAULT_LEADACTIVITY_ARCHIVE_DAYS, archiver_anciens
        from .leads_retention import purge_stale_chat_sessions, purge_website_lead_payloads
        register_retention_policy(
            'crm_website_lead_payloads', purge_website_lead_payloads)
        register_retention_policy(
            'crm_chat_sessions_publiques', purge_stale_chat_sessions)
        # YOPSB11 — archivage par lots du chatter (LeadActivity) : fenêtre
        # founder-configurable via CRM_LEADACTIVITY_ARCHIVE_DAYS (défaut 0 =
        # OFF, aucun archivage = comportement inchangé). Le registre passe
        # `apply_` (dry-run par défaut) — l'archivage réel n'a lieu qu'au sweep
        # `apply_=True`.
        register_retention_policy(
            'crm_leadactivity_archive',
            lambda now, apply_: archiver_anciens(
                now,
                setting_days('CRM_LEADACTIVITY_ARCHIVE_DAYS',
                             DEFAULT_LEADACTIVITY_ARCHIVE_DAYS),
                apply_,
            ),
        )
        # CAD92 — le traitement seedé `leads_clients` déclare au registre
        # CNDP « 3 ans après le dernier contact (prospects) » et rien ne
        # l'appliquait : aucune anonymisation du Lead lui-même n'était
        # enregistrée ici. La politique existe désormais, avec EXACTEMENT la
        # durée déclarée (`tests_cad92_retention.py` échoue si les deux
        # divergent). Elle compte sans rien écrire tant que le fondateur n'a
        # pas armé `CRM_LEAD_RETENTION_ACTIF` — un réglage neuf garde le
        # comportement d'aujourd'hui.
        register_retention_policy(
            dsr_provider.RETENTION_POLICY_PROSPECTS,
            dsr_provider.sweep_retention_prospects,
        )
        # ARC18 — miroir one-way crm.Client → répertoire unifié tiers.Tiers
        # (l'import câble le récepteur post_save ; pont réversible).
        importlib.import_module(f'{self.name}.tiers_bridge')
        # ASUP11 — la corbeille commune restaure un lead par SA garde (absorbé,
        # doublon vivant), jamais par le repli générique.
        from apps.trash.registry import enregistrer_restaurateur
        from .fiche_ecritures import restaurer_lead_corbeille
        enregistrer_restaurateur('crm.lead', restaurer_lead_corbeille)
