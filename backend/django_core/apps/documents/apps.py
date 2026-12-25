from django.apps import AppConfig


class DocumentsConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'apps.documents'
    label = 'documents'
    verbose_name = 'Documents après-vente'
    module_manifest = {
        'key': 'documents',
        'sku': 'generic',
        'label': 'Documents après-vente',
        'icone': 'file',
        'depends': ['sav'],
        'description': 'Documents liés au parc et au SAV.',
        'categorie': 'Services',
    }

    def ready(self):
        # Dossier contractuel — abonne documents aux événements du devis et du
        # chantier (core.events) : préparation des actes, annulation.
        from importlib import import_module
        import_module(f'{self.name}.receivers')
        # Filtres des gabarits PDF de chantier (nombres français, ville non
        # répétée) posés sur le moteur Jinja partagé.
        from django.template import engines

        from core import affichage_chantier
        engines['jinja2'].env.filters.update({
            nom: getattr(affichage_chantier, nom)
            for nom in ('nombre_compact', 'adresse_et_ville',
                        'ville_manquante')
        })
        # Le jeton du lien public d'un acte (PDF, état, signature) ne s'écrit
        # dans aucun journal (``core.chemins_sensibles``).
        from core import chemins_sensibles
        chemins_sensibles.enregistrer(
            'documents.acte_public',
            r'((?:/|%2[Ff])acte(?:/|%2[Ff]))[A-Za-z0-9_.:-]{16,}',
            r'\1<masqué>')
