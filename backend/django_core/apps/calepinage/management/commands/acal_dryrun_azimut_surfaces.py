"""ACAL1194 — DRY-RUN : les calepinages dont l'orientation lue des surfaces de
pose CHANGERA avec ACAL921, à montrer au fondateur AVANT.

Tous les écrivains posent une FACE dans ``rowAzimuthDeg`` (180 = sud) ; le
seul lecteur, ``apps/ventes/domain/geometrie.py::pans_du_document``, lit
aujourd'hui ``(valeur + 90) % 360`` (un « 180 » enregistré est lu 270).
ACAL921 corrige le LECTEUR : aucun document n'est faux, c'est sa lecture qui
change. Une ligne par surface orientée :

    calepinage | surface (id, genre) | valeur saisie | face lue aujourd'hui |
    face lue après ACAL921 | devis lié (id, statut)

LECTURE SEULE : aucun calepinage, aucun devis n'est réécrit.

    python manage.py acal_dryrun_azimut_surfaces --dry-run [--company <slug>]
"""
from __future__ import annotations

import logging
from collections import Counter

from django.apps import apps as registre
from django.core.management.base import BaseCommand, CommandError

from apps.calepinage.services.valeurs import nombre as _nombre

logger = logging.getLogger(__name__)

# Lecture par tranches courtes, chacune terminée AVANT le calcul : jamais un
# curseur serveur tenu ouvert (le délai SQL le coupait sur une grosse base).
TAILLE_LOT = 200


def ecarts_azimut_surfaces(layout):
    """``[{surface, genre, saisi, face_aujourdhui, face_apres}]`` des surfaces
    de pose à ``rowAzimuthDeg`` numérique. La face d'aujourd'hui recopie la
    règle de ``pans_du_document`` : ``(valeur + 90) % 360`` (jamais importée
    d'apps/ventes) ; après ACAL921, la face est la valeur saisie."""
    surfaces = layout.get('poseSurfaces') if isinstance(layout, dict) else None
    lignes = []
    for index, surface in enumerate(
            surfaces if isinstance(surfaces, list) else []):
        if not isinstance(surface, dict):
            continue
        brut = surface.get('rowAzimuthDeg')
        # Un azimut NUMÉRIQUE seulement : le lecteur recopié ignore un texte.
        saisi = None if isinstance(brut, str) else _nombre(brut)
        if saisi is None:
            continue
        lignes.append({
            'surface': str(surface.get('id') or 'surface-%d' % (index + 1)),
            'genre': str(surface.get('kind') or 'sol'),
            'saisi': saisi,
            'face_aujourdhui': (saisi + 90.0) % 360.0,
            'face_apres': saisi % 360.0,
        })
    return lignes


class Command(BaseCommand):
    help = ('ACAL1194 — liste (lecture seule) les surfaces de pose dont la '
            'face lue changera avec ACAL921.')

    def add_arguments(self, parser):
        parser.add_argument('--dry-run', action='store_true',
                            help='Obligatoire : la commande ne fait que lire.')
        parser.add_argument(
            '--company', default=None,
            help='Slug de société (défaut : toutes les sociétés).')

    def handle(self, *args, **options):
        if not options.get('dry_run'):
            raise CommandError(
                "ajoutez --dry-run : cette commande n'écrit jamais")
        Calepinage = registre.get_model('calepinage', 'Calepinage')
        qs = (Calepinage.objects.exclude(roof_layout__isnull=True)
              .select_related('devis').order_by('company_id', 'pk'))
        if options.get('company'):
            qs = qs.filter(company__slug=options['company'])

        ecrire = self.stdout.write
        ecrire('DRY-RUN ACAL1194 (lecture seule) — aucune écriture')
        ecrire("calepinage | surface (id, genre) | valeur saisie | face lue "
               "aujourd'hui | face lue après ACAL921 | devis lié (id, statut)")
        surfaces, calepinages, statuts = 0, 0, Counter()
        ecartes = 0
        ids = list(qs.values_list('pk', flat=True))
        for debut in range(0, len(ids), TAILLE_LOT):
            tranche = ids[debut:debut + TAILLE_LOT]
            lot = list(Calepinage.objects.filter(pk__in=tranche)
                       .select_related('devis')
                       .order_by('company_id', 'pk'))
            for calepinage in lot:
                try:
                    lignes = ecarts_azimut_surfaces(calepinage.roof_layout)
                    devis = calepinage.devis
                    lie = '%s (%s)' % (devis.pk, devis.statut) if devis else '—'
                    sorties = ['%s | %s (%s) | %g | %g | %g | %s' % (
                        calepinage.pk, ligne['surface'], ligne['genre'],
                        ligne['saisi'], ligne['face_aujourdhui'],
                        ligne['face_apres'], lie) for ligne in lignes]
                except Exception as erreur:  # noqa: BLE001 — dit, puis la suite
                    logger.warning('Calepinage %s écarté de la liste', calepinage.pk, exc_info=True)
                    ecartes += 1
                    ecrire('écarté : calepinage %s (devis %s) — %s' % (
                        calepinage.pk, calepinage.devis_id or '—', erreur))
                    continue
                if not lignes:
                    continue
                calepinages += 1
                if devis:
                    statuts[devis.statut] += 1
                for sortie in sorties:
                    surfaces += 1
                    ecrire(sortie)
        ecrire('%d surface(s) sur %d calepinage(s) concernés.'
               % (surfaces, calepinages))
        ecrire('Devis liés par statut : %s.' % (
            ', '.join('%s %d' % paire for paire in sorted(statuts.items()))
            or 'aucun'))
        if ecartes:
            ecrire('%d calepinage(s) écarté(s).' % ecartes)
