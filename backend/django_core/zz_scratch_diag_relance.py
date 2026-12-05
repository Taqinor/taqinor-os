"""TEMPORAIRE (bascule 15c, retiré dans le dernier commit) : la pile de chaque ``mettre_en_file``
pendant les tests RelanceEnTacheTests rouges au niveau 15."""
import sys
import traceback

import django

django.setup()

from django.core.management import call_command  # noqa: E402

from apps.ventes.conception import receivers  # noqa: E402

_origine = receivers.mettre_en_file


def _espion(*a, **k):
    pile = [f'{f.filename.split("django_core/")[-1]}:{f.lineno} {f.name}'
            for f in traceback.extract_stack()[:-1] if '/apps/' in f.filename and '/tests/' not in f.filename]
    rendu = _origine(*a, **k)
    print(f'DIAG mettre_en_file origine={k.get("origine")} -> {rendu}', file=sys.stderr)
    for ligne in pile[-14:]:
        print(f'DIAG    {ligne}', file=sys.stderr)
    return rendu


receivers.mettre_en_file = _espion
T = 'apps.ventes.tests.test_conception_lead.RelanceEnTacheTests.'
call_command('test', T + 'test_entree_changee_sans_evenement_perimee_puis_une_relance',
             T + 'test_dix_modifications_une_tache_puis_un_calcul', keepdb=True, verbosity=1)
