"""Lot 93, F1 — LECTURE SEULE : les calepinages (et variantes) dont deux pans ou surfaces de pose portent le même nom.

La simulation range la production de chaque pan sous son nom : à nom égal, celle du dernier pan remplace les
autres. Une ligne CSV par dossier touché et par devis lié (numéros et références internes : ni nom de client,
ni nom de pan) :

* ``production_servie_kwh`` : le P50 rangé, celui que le dossier sert (``simulation`` dit s'il est « à jour »,
  « périmée », alors l'écran ne montre plus ce chiffre, ou « jamais ») ;
* ``production_rejouee_kwh`` : la simulation rejouée maintenant, sans rien ranger, document tel quel ;
* ``production_corrigee_kwh`` : la même simulation, chaque pan portant un nom à lui
  (``services.production.avec_noms_distincts``) ; ``ecart_pct`` compare ces deux dernières : l'effet du nom seul.

Rien n'est écrit : une requête d'écriture est REFUSÉE pendant la lecture, et le dossier le dit ; aucune tâche en
file. Un dossier touché interroge PVGIS comme une simulation normale ; les autres, jamais. Un dossier en erreur est
listé avec son motif, la commande continue.

    python manage.py compter_pans_meme_nom --company-id <id> > pans_meme_nom.csv
"""
from __future__ import annotations

import csv
import logging
from types import SimpleNamespace

from django.core.management.base import BaseCommand, CommandError
from django.db import connection

from .lister_devis_deux_productions import MOTIF_ECRITURE_REFUSEE, _GardeLectureSeule, _kwh, motif_d_erreur

logger = logging.getLogger(__name__)

COLONNES = ('societe', 'calepinage', 'variante', 'devis', 'reference', 'statut_devis', 'devis_signe', 'pans_meme_nom',
            'panneaux_meme_nom', 'simulation', 'production_servie_kwh', 'production_rejouee_kwh',
            'production_corrigee_kwh', 'ecart_pct', 'motif')


def _simuler(calepinage, layout, client):
    """La simulation du document ``layout``, jamais rangée : ``(P50, empreinte)``."""
    from apps.calepinage.services.simulation import simuler_calepinage

    rendu = simuler_calepinage(calepinage, variante=SimpleNamespace(roof_layout=layout, resultat=None), forcer=True,
                               enregistrer=False, comparer=False, client=client)
    return _kwh((rendu['blocs']['production'].get('total') or {}).get('p50_kwh')), rendu['hash_entree']


def productions(calepinage, porteur):
    """Les colonnes de production de ``porteur`` (le calepinage ou une variante)."""
    from apps.calepinage.services import simulation
    from apps.calepinage.services.production import avec_noms_distincts

    range_ = porteur.resultat if isinstance(porteur.resultat, dict) else {}
    empreinte = (range_.get(simulation.CLE_SIMULATION) or {}).get('hash_entree')
    colonnes = {'simulation': 'jamais' if not empreinte else 'non vérifiée',
                'production_servie_kwh': _kwh(((range_.get('production') or {}).get('total') or {}).get('p50_kwh'))}
    try:
        client = simulation.ClientPvgis()  # un seul client : la météo n'est demandée qu'une fois
        rejouee, du_jour = _simuler(calepinage, porteur.roof_layout, client)
        colonnes['production_rejouee_kwh'] = rejouee
        if empreinte:
            colonnes['simulation'] = 'à jour' if empreinte == du_jour else 'périmée'
        corrigee, _ = _simuler(calepinage, avec_noms_distincts(porteur.roof_layout), client)
        colonnes['production_corrigee_kwh'] = corrigee
        if rejouee and corrigee is not None:
            colonnes['ecart_pct'] = round((corrigee - rejouee) / rejouee * 100.0, 1) + 0.0
    except simulation.SimulationRefusee as refus:
        colonnes['motif'] = 'simulation refusée : %s' % refus
    except Exception as exc:  # noqa: BLE001 — un dossier en erreur est listé, la liste continue
        logger.warning('compter_pans_meme_nom : calepinage %s non simulé', calepinage.pk, exc_info=True)
        colonnes['motif'] = motif_d_erreur(exc)
    return colonnes


def _devis(calepinage, devis_id):
    from apps.calepinage.selectors_devis import devis_lu_par_pk
    from apps.ventes.selectors_calepinage import devis_est_signe

    devis = devis_lu_par_pk(devis_id) if devis_id else None
    if devis is None or devis.company_id != calepinage.company_id:
        return {'statut_devis': 'sans devis'}
    return {'devis': devis.pk, 'reference': devis.reference, 'statut_devis': devis.statut,
            'devis_signe': 'oui' if devis_est_signe(devis) else 'non'}


class Command(BaseCommand):
    help = 'Lot 93 — liste en CSV (lecture seule) les calepinages dont deux pans portent le même nom.'

    def add_arguments(self, parser):
        parser.add_argument('--company-id', type=int, required=True, help='Identifiant de la société.')

    def handle(self, *args, **options):
        from apps.calepinage.models import Calepinage, CalepinageVariante
        from apps.calepinage.services.devis_retenu import lecture_de_liste
        from apps.calepinage.services.production import pans_de_meme_nom
        from authentication.models import Company

        company = Company.objects.filter(pk=options['company_id']).first()
        if company is None:
            raise CommandError('Société %s introuvable.' % options['company_id'])
        sortie = csv.DictWriter(self.stdout, fieldnames=COLONNES, restval='', lineterminator='\n')
        sortie.writeheader()
        garde, lus, par_statut = _GardeLectureSeule(), 0, {}
        with connection.execute_wrapper(garde), lecture_de_liste():
            for calepinage in Calepinage.objects.filter(company=company).select_related('company').order_by('pk'):
                variantes = CalepinageVariante.objects.filter(calepinage=calepinage, company=company).order_by('pk')
                for porteur in (calepinage, *variantes):
                    lus += 1
                    doubles = pans_de_meme_nom(porteur.roof_layout)
                    if not doubles:
                        continue
                    avant = len(garde.refusees)
                    ligne = {'societe': company.pk, 'calepinage': calepinage.pk,
                             'variante': '' if porteur is calepinage else porteur.pk,
                             'pans_meme_nom': len(doubles),
                             'panneaux_meme_nom': sum(pan['modules'] for pan in doubles),
                             **_devis(calepinage, porteur.devis_id), **productions(calepinage, porteur)}
                    if len(garde.refusees) > avant:
                        refus = MOTIF_ECRITURE_REFUSEE % ', '.join(garde.refusees[avant:])
                        ligne['motif'] = '; '.join(m for m in (ligne.get('motif'), refus) if m)
                    sortie.writerow(ligne)
                    par_statut[ligne['statut_devis']] = par_statut.get(ligne['statut_devis'], 0) + 1
        self.stderr.write('total : %d document(s) lu(s), %d touché(s)%s ; rien écrit' % (
            lus, sum(par_statut.values()),
            ' (%s)' % ', '.join('%s : %d' % paire for paire in sorted(par_statut.items())) if par_statut else ''))
