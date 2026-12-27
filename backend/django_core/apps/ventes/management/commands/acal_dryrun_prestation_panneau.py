"""Lot 90, A43 — DRY-RUN : les devis dont une ligne de PRESTATION (« Nettoyage des
panneaux ») porte le rôle rangé « panneau ».

LECTURE SEULE : la transaction est ouverte en lecture seule, PostgreSQL refuse
toute écriture ; aucun calcul n'est mis en file. ``--dry-run`` est le défaut ET
le seul mode. Ni nom de client ni désignation (texte libre) : des identifiants.

    python manage.py acal_dryrun_prestation_panneau [--company <slug>]
"""
from collections import Counter

from django.core.management.base import BaseCommand
from django.db import connection, transaction


class Command(BaseCommand):
    help = ('Lot 90 — liste (lecture seule) les devis dont une ligne de prestation '
            'porte le rôle « panneau ».')

    def add_arguments(self, parser):
        parser.add_argument('--dry-run', action='store_true', default=True,
                            help="Défaut et seul mode : rien n'est jamais écrit.")
        parser.add_argument('--company', default=None, help='Slug de société (défaut : toutes).')

    def handle(self, *args, **options):
        with transaction.atomic():
            with connection.cursor() as curseur:
                curseur.execute('SET TRANSACTION READ ONLY')
            self._lister(options.get('company'))

    def _lister(self, slug):
        from apps.ventes.domain.classe_ligne import PANNEAU, vend_une_prestation
        from apps.ventes.models import LigneDevis

        lignes = (LigneDevis.objects.filter(role_devis=PANNEAU)
                  .select_related('devis', 'devis__company', 'devis__signature', 'produit')
                  .order_by('devis_id', 'pk'))
        if slug:
            lignes = lignes.filter(devis__company__slug=slug)
        self.stdout.write('DRY-RUN (lecture seule) : aucune écriture.')
        self.stdout.write('devis | référence | statut | ligne | quantité')
        devis_par_statut, nb_lignes = {}, Counter()
        for ligne in lignes.iterator(chunk_size=500):
            if not vend_une_prestation(ligne):
                continue
            devis = ligne.devis
            statut = 'signe' if getattr(devis, 'signature', None) is not None else devis.statut
            devis_par_statut.setdefault(statut, set()).add(devis.pk)
            nb_lignes[statut] += 1
            self.stdout.write(f'  {devis.pk} | {devis.reference} | {statut} | {ligne.pk} | {ligne.quantite}')
        for statut in sorted({'brouillon', 'envoye', 'signe'} | set(devis_par_statut)):
            self.stdout.write(f'{statut} : {len(devis_par_statut.get(statut, ()))} devis, {nb_lignes[statut]} ligne(s)')
