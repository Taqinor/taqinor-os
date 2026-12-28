import importlib

from django.apps import AppConfig


class InstallationsConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'apps.installations'
    verbose_name = 'Chantiers / Installations'
    module_manifest = {
        'key': 'installations',
        'sku': 'solar_core',
        'label': 'Chantiers',
        'icone': 'hard-hat',
        'depends': ['ventes'],
        'description': 'Installations et interventions terrain.',
        'categorie': 'Services',
    }

    def ready(self):
        # M6 — abonne Installations aux événements métier (core.events) : crée
        # automatiquement le chantier à l'acceptation d'un devis, sans couplage
        # direct ventes → installations (import local pour éviter les cycles).
        importlib.import_module(f'{self.name}.receivers')
        # AG9 — enregistre les actions agentiques de l'app dans le registre AG1
        # (import function-local pour éviter les cycles au chargement des apps).
        from .agent_actions import register_installation_actions
        register_installation_actions()
        # NTDATA4 — déclare le dataset BI `chantiers` dans `core.data_explorer`
        # (l'app propriétaire déclare, le noyau exécute). Idempotent.
        from . import bi_datasets
        bi_datasets.register_dataset()
        # Montants réservés au bureau : qui est l'auteur d'un texte du chantier.
        importlib.import_module(f'{self.name}.auteurs_textes').declarer()
        from . import dsr_provider  # ASOC67 — fournisseur DSR (export)
        dsr_provider.register()
        # Une pièce retirée d'un chantier revient de la corbeille commune.
        from apps.trash.registry import enregistrer_restaurateur
        from . import pieces_retirees
        enregistrer_restaurateur(pieces_retirees.CLE, pieces_retirees.restaurer_piece)
        enregistrer_restaurateur(pieces_retirees.CLE_MEMO, pieces_retirees.restaurer_memo)
        # Critique tour 5 (S1) — les jetons des liens publics (page du client,
        # compte rendu, photo) ne s'écrivent dans aucun journal.
        from core import chemins_sensibles
        from .public_urls import CHEMINS_SENSIBLES
        for nom, motif, remplacement in CHEMINS_SENSIBLES:
            chemins_sensibles.enregistrer(nom, motif, remplacement)
