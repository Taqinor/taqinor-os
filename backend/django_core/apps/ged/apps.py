from importlib import import_module

from django.apps import AppConfig


class GedConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'apps.ged'
    verbose_name = 'Gestion documentaire (GED)'
    module_manifest = {
        'key': 'ged',
        'sku': 'generic',
        'label': 'GED',
        'icone': 'folder',
        'depends': [],
        'description': 'Gestion électronique documentaire.',
        'categorie': 'Technique',
    }

    def ready(self):
        # ZGED6 — abonne ged aux événements métier (core.events) : centralise
        # les fichiers d'autres apps (paie/rh/sav/ventes…) selon les réglages
        # RoutageDocumentaire, sans jamais importer ces apps directement.
        import_module(f'{self.name}.receivers')
        import_module(f'{self.name}.texte_pdf')
        import_module(f'{self.name}.effacement')
        # Le jeton d'un lien envoyé au client (signature, dépôt, partage) n'entre
        # dans aucun journal de Django : ni l'adresse de l'API, ni celle de la page.
        from core import chemins_sensibles
        barre = '(?:/|%2[Ff])'
        chemins_sensibles.enregistrer(
            'ged.liens',
            rf'({barre}ged{barre}(?:public|partage|depot|signature|signataire){barre})[\w-]{{16,}}', r'\1<masqué>')
        # ACEL94 — import email→GED par la SEULE relève du cœur (core.email_intake).
        from core.email_intake import register_handler
        from .services import handler_mail_intake
        register_handler(handler_mail_intake)
        # ADOC193 — une version GED tient la clé de la pièce jointe importée
        # (migrate_attachments_to_ged) : registre des détenteurs de records.
        from django.conf import settings
        from apps.records.cles_stockage import enregistrer_detenteur
        enregistrer_detenteur('ged.DocumentVersion', 'file_key',
                              settings.MINIO_BUCKET_UPLOADS)
