"""ACAL2148 (D-ACAL-311) — DOUBLE CONTRÔLE du calcul unique de la batterie.

Pour chaque BROUILLON (le seul devis que le calcul unique change) dont l'étude
horaire porte une batterie : autoconsommation, couverture et économies « avec
batterie » du moteur du devis (avant) et du calcul unique, celui du calepinage
(après) ; l'écart en points d'autoconsommation et en MAD d'économies par an, le
motif quand le calcul unique ne s'applique pas ; à la fin, les plus grands écarts.
Un devis envoyé, accepté ou signé ne change pas : il n'est pas listé.

LECTURE SEULE. Aucun mode d'écriture n'existe : rien n'est enregistré, aucun
statut touché, aucun réglage créé (une société sans réglage tarifaire est listée
sans écart plutôt que de passer par ``TariffSettings.get``, qui en créerait un).

    python manage.py lister_devis_batterie_unique [--company <id>]
"""
from django.core.management.base import BaseCommand

from apps.ventes.horaire.batterie_servie import comparaison_du_devis


def _pct(valeur):
    return '—' if valeur is None else f'{valeur * 100:.1f} %'


def _mad(valeur):
    return '—' if valeur is None else f'{valeur:.0f} MAD/an'


def devis_a_lister(company_id=None):
    """Les brouillons à étude horaire, par société puis référence (QuerySet en lecture)."""
    from apps.ventes.models import Devis
    qs = (Devis.objects.select_related('company').filter(statut=Devis.Statut.BROUILLON)
          .filter(etude_params__has_key='etude_horaire'))
    if company_id:
        qs = qs.filter(company_id=company_id)
    return qs.order_by('company_id', 'reference')


class Command(BaseCommand):
    help = ('LECTURE SEULE — brouillons avec batterie : autoconsommation, couverture et économies '
            'avant/après le calcul unique (ACAL2148).')

    def add_arguments(self, parser):
        parser.add_argument('--company', type=int, default=None)

    def handle(self, *args, **options):
        pire_pt = pire_mad = None
        compte = 0
        for devis in devis_a_lister(options.get('company')):
            ligne = comparaison_du_devis(devis)
            if ligne is None:
                continue
            compte += 1
            ecart, ecart_mad = ligne['ecart_points'], ligne['ecart_mad']
            # Lot 69 (C6) — la société d'abord, puis chaque chiffre du devis : autoconsommation
            # avec batterie (avant → après), sans batterie (inchangée), couverture, économies.
            societe = ligne.get('societe_id')
            nom = ligne.get('societe_nom')
            self.stdout.write(
                f"société {'—' if societe is None else societe}{f' ({nom})' if nom else ''} · "
                f"{ligne['reference']} autoconso avec batterie {_pct(ligne['autoconso_avant'])} → "
                f"{_pct(ligne['autoconso_apres'])} ; autoconso sans batterie {_pct(ligne.get('autoconso_sans'))} "
                f"(inchangée) ; couverture {_pct(ligne['couverture_avant'])} → "
                f"{_pct(ligne['couverture_apres'])} ; économies {_mad(ligne['economie_avant_mad'])} → "
                f"{_mad(ligne['economie_apres_mad'])} (sans batterie {_mad(ligne.get('economie_sans_mad'))}) ; écart "
                + ('—' if ecart is None else f'{ecart:.2f} pt, {ecart_mad:+.0f} MAD/an')
                + (f" ; {ligne['motif']}" if ligne['motif'] else ''))
            if ecart is not None and (pire_pt is None or ecart > pire_pt[0]):
                pire_pt = (ecart, ligne['reference'])
            if ecart_mad is not None and (pire_mad is None or abs(ecart_mad) > abs(pire_mad[0])):
                pire_mad = (ecart_mad, ligne['reference'])
        self.stdout.write(f'{compte} brouillons avec batterie listés.')
        if pire_pt is None:
            self.stdout.write('Plus grand écart : aucun.')
        else:
            self.stdout.write(f'Plus grand écart : {pire_pt[0]:.2f} pt ({pire_pt[1]}) ; '
                              f'{pire_mad[0]:+.0f} MAD/an ({pire_mad[1]}).')
