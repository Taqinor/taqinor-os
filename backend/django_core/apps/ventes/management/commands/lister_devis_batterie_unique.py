"""ACAL2148 (D-ACAL-311) — DOUBLE CONTRÔLE du calcul unique de la batterie.

Pour chaque devis NON SIGNÉ (ni accepté, ni signé électroniquement) dont l'étude
horaire porte une batterie : autoconsommation et couverture « avec batterie »
du moteur du devis (avant) et du calcul unique, celui du calepinage (après),
l'écart en points, le motif quand le calcul unique ne s'applique pas ; à la
fin, le plus grand écart. Un devis envoyé est relu sur son calepinage vivant
pour information : il n'est corrigé qu'au rendu, avec son bilan rangé.

LECTURE SEULE. Aucun mode d'écriture n'existe : rien n'est enregistré, aucun
statut touché.

    python manage.py lister_devis_batterie_unique [--company <id>]
"""
from django.core.management.base import BaseCommand

from apps.ventes.horaire.batterie_servie import comparaison_du_devis


def _pct(valeur):
    return '—' if valeur is None else f'{valeur * 100:.1f} %'


def devis_a_lister(company_id=None):
    """Les devis non signés, par société puis référence (QuerySet en lecture)."""
    from apps.ventes.models import Devis
    qs = (Devis.objects.select_related('company').exclude(statut=Devis.Statut.ACCEPTE)
          .exclude(signature__isnull=False).filter(etude_params__has_key='etude_horaire'))
    if company_id:
        qs = qs.filter(company_id=company_id)
    return qs.order_by('company_id', 'reference')


class Command(BaseCommand):
    help = 'LECTURE SEULE — autoconsommation/couverture avec batterie avant/après le calcul unique (ACAL2148).'

    def add_arguments(self, parser):
        parser.add_argument('--company', type=int, default=None)

    def handle(self, *args, **options):
        plus_grand = None
        compte = 0
        for devis in devis_a_lister(options.get('company')):
            ligne = comparaison_du_devis(devis)
            if ligne is None:
                continue
            compte += 1
            ecart = ligne['ecart_points']
            self.stdout.write(
                f"{ligne['reference']} [{ligne['statut']}] autoconso {_pct(ligne['autoconso_avant'])} → "
                f"{_pct(ligne['autoconso_apres'])} ; couverture {_pct(ligne['couverture_avant'])} → "
                f"{_pct(ligne['couverture_apres'])} ; écart {'—' if ecart is None else f'{ecart:.2f} pt'}"
                + (f" ; {ligne['motif']}" if ligne['motif'] else ''))
            if ecart is not None and (plus_grand is None or ecart > plus_grand[0]):
                plus_grand = (ecart, ligne['reference'])
        self.stdout.write(f'{compte} devis avec batterie listés.')
        if plus_grand is None:
            self.stdout.write('Plus grand écart : aucun.')
        else:
            self.stdout.write(f'Plus grand écart : {plus_grand[0]:.2f} pt ({plus_grand[1]}).')
