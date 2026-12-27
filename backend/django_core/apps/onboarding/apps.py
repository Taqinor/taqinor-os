from importlib import import_module

from django.apps import AppConfig


class OnboardingConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'apps.onboarding'
    verbose_name = 'Onboarding produit'
    module_manifest = {
        'key': 'onboarding',
        'sku': 'generic',
        'label': 'Onboarding produit',
        'icone': 'check-circle',
        'depends': [],
        'description': 'Checklist « Premiers pas » et avancement utilisateur.',
        'categorie': 'Technique',
        # Livrée éteinte : le Directeur l'allume dans Paramètres →
        # Applications, sans ligne à semer ni commande à lancer.
        'fonctions': [{
            'key': 'prise_en_main',
            'label': 'Prise en main',
            'description': 'Le parcours d’accueil que vous accordez à un '
                           'nouvel employé, geste par geste.',
        }],
    }

    def ready(self):
        # NTDMO12 — abonne l'auto-complétion des items de checklist aux
        # événements métier (core.events), sans importer ventes/crm/stock.
        import_module(f'{self.name}.receivers')
        # B5-05 — abonne l'avis au référent aux coches écrites.
        import_module(f'{self.name}.services_prise_en_main')
