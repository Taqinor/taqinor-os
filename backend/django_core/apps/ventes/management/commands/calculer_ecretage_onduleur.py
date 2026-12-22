"""Fondateur 04/12/2026 (D1) — calcule l'écrêtage de l'onduleur VENDU d'UN devis.

    python manage.py calculer_ecretage_onduleur DEV-202612-0012 [--company <id>]
    python manage.py calculer_ecretage_onduleur --reparer-engage <id du devis> [--appliquer]

Sans option : lance, dans ce processus, le calcul du job
``ventes.calculer_ecretage_onduleur`` (simulations À BLANC du calepinage avec
l'onduleur des lignes, puis du modèle supérieur) et RANGE le bloc
``etude_params.onduleur_ecretage`` d'un BROUILLON (ou d'un devis engagé qui
attend encore la naissance de son bloc). Un devis engagé garde le bloc que le
client a reçu (lot 69) : rien n'est rangé.

``--reparer-engage <id>`` (lot 69, règle fondateur du 03/12 — un gel par statut
n'est jamais une impasse pour le Directeur, ``core/passe_outre.py``) : UN devis
engagé, désigné par son identifiant. Affiche l'ancien et le nouveau bloc côte à
côte (écrêtage en % et en kWh/an, onduleur supérieur proposé, surcoût) et
N'ÉCRIT RIEN sans ``--appliquer``. Refuse un brouillon et un devis signé
électroniquement. Quand elle écrit : une note au journal du devis et une ligne
de passe-outre au journal d'activité.

Rien d'autre n'est écrit : ni statut, ni ligne, ni total, ni résultat de calepinage.
"""
import json

from django.core.management.base import BaseCommand, CommandError

VIDE = '—'


def _valeur(valeur):
    return VIDE if valeur is None or valeur == '' else str(valeur)


def chiffres_cles(option_bloc):
    """Les chiffres clés d'une option du bloc rangé (contrat ``stocke``)."""
    option_bloc = option_bloc or {}
    ecretage = option_bloc.get('au_champ') or option_bloc.get('vendu') or {}
    superieur = option_bloc.get('superieur') or {}
    propose = (('%s (%s kW)' % (superieur.get('designation'), superieur.get('kw')))
               if superieur.get('designation') else None)
    return [('écrêtage (%)', ecretage.get('pct')),
            ('kWh écrêtés par an', ecretage.get('kwh_an')),
            ('onduleur supérieur proposé', propose),
            ('surcoût TTC (MAD)', superieur.get('surcout_ttc')),
            ('motif', option_bloc.get('motif'))]


def comparaison(ancien, nouveau):
    """Les lignes « ancien | nouveau » de deux blocs, option par option."""
    ancien, nouveau = ancien or {}, nouveau or {}
    lignes = ['%-30s | %-40s | %s' % ('', 'ancien', 'nouveau'),
              '%-30s | %-40s | %s' % ('empreinte', _valeur(ancien.get('empreinte')),
                                      _valeur(nouveau.get('empreinte'))),
              '%-30s | %-40s | %s' % ('calculé le', _valeur(ancien.get('calcule_le')),
                                      _valeur(nouveau.get('calcule_le')))]
    options_a, options_n = ancien.get('options') or {}, nouveau.get('options') or {}
    for option in sorted(set(options_a) | set(options_n)):
        lignes.append('option « %s »' % option)
        for (libelle, avant), (_, apres) in zip(chiffres_cles(options_a.get(option)),
                                                chiffres_cles(options_n.get(option))):
            lignes.append('  %-28s | %-40s | %s' % (libelle, _valeur(avant), _valeur(apres)))
    return lignes


class Command(BaseCommand):
    help = "Calcule et range l'écrêtage de l'onduleur vendu d'un devis (page client)."

    def add_arguments(self, parser):
        parser.add_argument('reference', nargs='?', default=None, help='référence du devis (DEV-…)')
        parser.add_argument('--company', type=int, default=None,
                            help='société du devis (obligatoire si la référence est ambiguë)')
        parser.add_argument('--reparer-engage', type=int, default=None, metavar='ID',
                            help="réparation volontaire du bloc d'UN devis engagé (identifiant) : aperçu")
        parser.add_argument('--appliquer', action='store_true',
                            help='avec --reparer-engage : range le nouveau bloc (sinon rien écrit)')

    def handle(self, *args, **options):
        if options['reparer_engage'] is not None:
            if options['reference']:
                raise CommandError('Un devis à la fois : la référence OU --reparer-engage, pas les deux.')
            return self._reparer(options['reparer_engage'], options['company'], options['appliquer'])
        if options['appliquer']:
            raise CommandError('--appliquer ne sert qu’avec --reparer-engage <id du devis>.')
        if not options['reference']:
            raise CommandError('Indiquez la référence du devis, ou --reparer-engage <id du devis>.')
        self._calculer(options['reference'], options['company'])

    def _calculer(self, reference, company):
        from apps.ventes.domain.ecretage_onduleur import (
            calculer_et_ranger, est_brouillon, naissance_attendue)
        from apps.ventes.models import Devis

        qs = Devis.objects.filter(reference=reference)
        if company:
            qs = qs.filter(company_id=company)
        devis = list(qs[:2])
        if len(devis) != 1:
            raise CommandError('%d devis pour « %s » : précisez --company.'
                               % (len(devis), reference) if devis
                               else 'Devis « %s » introuvable.' % reference)
        if not est_brouillon(devis[0]) and not naissance_attendue(devis[0]):
            # Lot 69 (ecretage-fige) : un devis engagé garde le bloc que le client a reçu.
            self.stdout.write('Devis « %s » (%s) hors brouillon : bloc figé, rien rangé. '
                              'Réparation volontaire : --reparer-engage %s (aperçu), puis --appliquer.'
                              % (devis[0].reference, devis[0].statut, devis[0].pk))
            return
        bloc = calculer_et_ranger(devis[0])
        if bloc is None:
            self.stdout.write('Aucun calepinage simulé lié : rien rangé.')
            return
        resume = {option: {cle: valeur for cle, valeur in (donnees or {}).items()
                           if cle not in ('histogramme',)}
                  for option, donnees in bloc['options'].items()}
        self.stdout.write(json.dumps(resume, ensure_ascii=False, indent=2, default=str))

    def _reparer(self, devis_id, company, appliquer):
        from apps.ventes.domain import ecretage_onduleur
        from apps.ventes.models import Devis

        qs = Devis.objects.filter(pk=devis_id)
        if company:
            qs = qs.filter(company_id=company)
        devis = qs.first()
        if devis is None:
            raise CommandError('Devis n° %s introuvable.' % devis_id)
        try:
            ancien, nouveau, ecrit = ecretage_onduleur.reparer_engage(devis, appliquer=appliquer)
        except ecretage_onduleur.ReparationRefusee as exc:
            raise CommandError(str(exc)) from exc
        self.stdout.write('Devis « %s » (%s), bloc d’écrêtage :' % (devis.reference, devis.statut))
        for ligne in comparaison(ancien, nouveau):
            self.stdout.write(ligne)
        if ecrit:
            self.stdout.write('Nouveau bloc rangé ; ligne inscrite au journal du devis.')
        else:
            self.stdout.write('Rien écrit (aperçu). Pour ranger le nouveau bloc : --reparer-engage %s --appliquer.'
                              % devis.pk)
