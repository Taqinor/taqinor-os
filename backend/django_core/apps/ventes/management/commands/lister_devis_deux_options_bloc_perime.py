"""L93F-18 — LECTURE SEULE : les devis partis chez le client à deux options de tailles différentes dont l'étude
heure par heure rangée ne décrit pas la puissance d'une option.

    python manage.py lister_devis_deux_options_bloc_perime [--company ID]

Rien n'est écrit (transaction en lecture seule, annulée à la fin), rien n'est mis en file. La liste dit, par
devis, l'étude en cause, la puissance qu'elle décrit et celle que l'option vend ; aucun nom de client."""
from django.core.management.base import BaseCommand
from django.db import connection, transaction

STATUTS = ('envoye', 'accepte')
OPTIONS = {'etude_horaire': 'avec batterie', 'etude_horaire_sans': 'sans batterie'}


def _kwc(valeur):
    return 'absente' if valeur is None else ('%.2f kWc' % float(valeur)).replace('.', ',')


class Command(BaseCommand):
    help = "Liste (lecture seule) les devis envoyés ou signés à deux tailles dont l'étude horaire est périmée."

    def add_arguments(self, parser):
        parser.add_argument('--company', type=int, default=None, help='Une seule société (identifiant).')

    def handle(self, *args, **options):
        with transaction.atomic():
            with connection.cursor() as curseur:
                curseur.execute('SET LOCAL transaction_read_only = on')
            lus, trouves = self._lister(options['company'])
            transaction.set_rollback(True)
        self.stdout.write('%d devis à deux tailles lus ; %d avec une étude périmée (%s).' % (
            lus, sum(trouves.values()), ', '.join('%s : %d' % paire for paire in trouves.items())))

    def _lister(self, societe):
        from apps.ventes.domain.etudes import blocs_horaires_perimes, puissances_etude_horaire
        from apps.ventes.models import Devis

        devis_lus = Devis.objects.filter(statut__in=STATUTS, mode_installation='residentiel',
                                         etude_params__has_key='etude_horaire')
        if societe is not None:
            devis_lus = devis_lus.filter(company_id=societe)
        lus, trouves = 0, dict.fromkeys(STATUTS, 0)
        for devis in devis_lus.select_related('company').order_by('company_id', 'reference').iterator():
            if not puissances_etude_horaire(devis)[1]:  # une option, ou deux de même taille
                continue
            lus += 1
            perimes = blocs_horaires_perimes(devis)
            if perimes:
                trouves[devis.statut] += 1
                self.stdout.write('%s · %s · %s' % (devis.reference, devis.statut, ' ; '.join(
                    'option %s : étude %s, vendue %s' % (OPTIONS[cle], _kwc(rangee), _kwc(vendue))
                    for cle, rangee, vendue in perimes)))
        return lus, trouves
