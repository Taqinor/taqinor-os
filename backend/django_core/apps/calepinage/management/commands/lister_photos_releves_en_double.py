"""LECTURE SEULE — les photos de site et les relevés de visite rangés EN DOUBLE par le renvoi du téléphone.

Avant que le dépôt d'une photo et l'enregistrement d'un relevé ne passent par une clé d'idempotence gardée
dès le premier envoi, une réponse perdue (réseau faible au chantier) faisait renvoyer l'élément avec une
clé neuve : le serveur le rangeait une seconde fois. Cette commande les MONTRE, elle ne retire rien.

* photo en double : même calepinage, même genre, même taille de fichier, rangée moins de 30 minutes
  après la précédente du même trio ;
* relevé en double : même calepinage, contenu identique (chaînes, géométrie, azimut et sa précision,
  date du relevé, notes, mesures reprises), rangé moins de 30 minutes après le précédent identique.

Une ligne CSV par double, numéros internes seulement (aucun nom de client, aucune légende, aucune note) :

    sorte,calepinage,genre,taille_octets,premier_id,double_id,ecart_secondes

La dernière ligne de la sortie donne les totaux. Toute requête d'écriture est REFUSÉE pendant la lecture.

    python manage.py lister_photos_releves_en_double --company-id <id> > doubles.csv
"""
from __future__ import annotations

import csv
import json
from datetime import timedelta

from django.apps import apps as registre
from django.core.management.base import BaseCommand
from django.db import connection

from apps.calepinage.management.commands.lister_devis_deux_productions import _GardeLectureSeule

COLONNES = ('sorte', 'calepinage', 'genre', 'taille_octets', 'premier_id', 'double_id', 'ecart_secondes')
FENETRE = timedelta(minutes=30)
CHAMPS_DU_RELEVE = ('chaines', 'geometrie', 'azimut_boussole_deg', 'precision_azimut_deg', 'releve_le',
                    'notes', 'mesures')


def doubles(rangees, cle_de):
    """Les paires ``(precedente, double)`` : dans l'ordre de création, une rangée est un double quand la
    précédente de même clé a été rangée moins de ``FENETRE`` avant elle. ``rangees`` : dicts portant ``id``
    et ``created_at``, triés par création. Pure."""
    derniere = {}
    for rangee in rangees:
        cle = cle_de(rangee)
        if cle is None:
            continue
        precedente = derniere.get(cle)
        if precedente is not None and rangee['created_at'] - precedente['created_at'] < FENETRE:
            yield precedente, rangee
        derniere[cle] = rangee


def _ecart(premiere, double):
    return int((double['created_at'] - premiere['created_at']).total_seconds())


def _cle_photo(rangee):
    if rangee['attachment__size'] is None:
        return None
    return (rangee['calepinage_id'], rangee['genre'], rangee['attachment__size'])


def _cle_releve(rangee):
    contenu = {nom: rangee[nom] for nom in CHAMPS_DU_RELEVE}
    return (rangee['calepinage_id'], json.dumps(contenu, sort_keys=True, default=str))


class Command(BaseCommand):
    help = ('Liste en CSV (lecture seule) les photos de site et les relevés de visite rangés en double '
            'à moins de 30 minutes d’écart.')

    def add_arguments(self, parser):
        parser.add_argument('--company-id', type=int, required=True, help='Identifiant de la société.')

    def handle(self, *args, **options):
        PhotoSite = registre.get_model('calepinage', 'PhotoSite')
        ReleveTerrain = registre.get_model('calepinage', 'ReleveTerrain')
        societe = options['company_id']
        sortie = csv.DictWriter(self.stdout, fieldnames=COLONNES, lineterminator='\n')
        sortie.writeheader()
        nb_photos = nb_releves = 0
        touches = set()
        with connection.execute_wrapper(_GardeLectureSeule()):
            photos = (PhotoSite.objects.filter(company_id=societe)
                      .order_by('created_at', 'pk')
                      .values('id', 'calepinage_id', 'genre', 'attachment__size', 'created_at'))
            for premiere, double in doubles(photos.iterator(chunk_size=500), _cle_photo):
                sortie.writerow({'sorte': 'photo', 'calepinage': double['calepinage_id'], 'genre': double['genre'],
                                 'taille_octets': double['attachment__size'], 'premier_id': premiere['id'],
                                 'double_id': double['id'], 'ecart_secondes': _ecart(premiere, double)})
                nb_photos += 1
                touches.add(double['calepinage_id'])
            releves = (ReleveTerrain.objects.filter(company_id=societe)
                       .order_by('created_at', 'pk')
                       .values('id', 'calepinage_id', 'created_at', *CHAMPS_DU_RELEVE))
            for premier, double in doubles(releves.iterator(chunk_size=500), _cle_releve):
                sortie.writerow({'sorte': 'releve', 'calepinage': double['calepinage_id'], 'genre': '',
                                 'taille_octets': '', 'premier_id': premier['id'], 'double_id': double['id'],
                                 'ecart_secondes': _ecart(premier, double)})
                nb_releves += 1
                touches.add(double['calepinage_id'])
        self.stdout.write('total : %d photo(s) en double, %d relevé(s) en double, %d calepinage(s) touché(s)'
                          % (nb_photos, nb_releves, len(touches)))
