"""Fondateur 04/12/2026 (D1) — calcule l'écrêtage de l'onduleur VENDU d'UN devis.

    python manage.py calculer_ecretage_onduleur DEV-202612-0012 [--company <id>]

Lance, dans ce processus, le calcul du job ``ventes.calculer_ecretage_onduleur``
(simulations À BLANC du calepinage avec l'onduleur des lignes, puis du modèle
supérieur) et RANGE le bloc ``etude_params.onduleur_ecretage``. Rien d'autre
n'est écrit : ni statut, ni ligne, ni total, ni résultat de calepinage.
"""
import json

from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "Calcule et range l'écrêtage de l'onduleur vendu d'un devis (page client)."

    def add_arguments(self, parser):
        parser.add_argument('reference', help='référence du devis (DEV-…)')
        parser.add_argument('--company', type=int, default=None,
                            help='société du devis (obligatoire si la référence est ambiguë)')

    def handle(self, *args, **options):
        from apps.ventes.domain.ecretage_onduleur import calculer_et_ranger, est_brouillon
        from apps.ventes.models import Devis

        qs = Devis.objects.filter(reference=options['reference'])
        if options['company']:
            qs = qs.filter(company_id=options['company'])
        devis = list(qs[:2])
        if len(devis) != 1:
            raise CommandError('%d devis pour « %s » : précisez --company.'
                               % (len(devis), options['reference']) if devis
                               else 'Devis « %s » introuvable.' % options['reference'])
        if not est_brouillon(devis[0]):
            # Lot 69 (ecretage-fige) : un devis engagé garde le bloc que le client a reçu.
            self.stdout.write('Devis « %s » (%s) hors brouillon : bloc figé, rien rangé.'
                              % (devis[0].reference, devis[0].statut))
            return
        bloc = calculer_et_ranger(devis[0])
        if bloc is None:
            self.stdout.write('Aucun calepinage simulé lié : rien rangé.')
            return
        resume = {option: {cle: valeur for cle, valeur in (donnees or {}).items()
                           if cle not in ('histogramme',)}
                  for option, donnees in bloc['options'].items()}
        self.stdout.write(json.dumps(resume, ensure_ascii=False, indent=2, default=str))
