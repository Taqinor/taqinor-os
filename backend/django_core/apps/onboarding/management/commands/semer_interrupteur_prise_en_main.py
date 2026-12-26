"""PEM5 — sème l'interrupteur « prise_en_main », ÉTEINT, par société.

Sans cette ligne, ``core.feature_flags.activer_module`` refuse la clé (elle n'a
pas de manifeste) : la semer est ce qui rend l'interrupteur allumable. Une
société déjà semée garde son réglage, allumé ou non. Les sociétés créées après
sont semées à l'inscription (``receivers.py``).
"""
from django.core.management.base import BaseCommand

from apps.onboarding.preuves_prise_en_main import semer_interrupteur
from authentication.models import Company


class Command(BaseCommand):
    help = "Sème l'interrupteur prise_en_main, éteint, pour chaque société."

    def handle(self, *args, **options):
        semees = sum(
            semer_interrupteur(company) for company in Company.objects.all())
        self.stdout.write(f'{semees} société(s) semée(s), interrupteur éteint')
