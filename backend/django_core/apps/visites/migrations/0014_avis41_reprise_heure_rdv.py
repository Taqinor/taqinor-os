"""AVIS41 (D-VIS-2) — reprise des données : une visite sans heure reçoit
l'heure LOCALE (Africa/Casablanca) de son rendez-vous d'agenda actif.

Lien visite ↔ rendez-vous : celui de ``apps.crm.visites_rdv._rdv_actif_du_jour``
(AVIS5) — un ``crm.Appointment`` PLANIFIÉ ou CONFIRMÉ du même lead dont la date
locale est la ``date_prevue`` de la visite, le plus tôt. Recopié ici (une
migration ne lit jamais le code vivant), comme les durées par gabarit
(``apps.visites.services.DUREE_PAR_DEFAUT_MIN``, figées au 05/12/2026).

Visites visées : non annulées, ``heure_debut`` NULL, avec une date. Rien
n'est supprimé, une heure déjà posée n'est jamais écrasée, la durée n'est
remplie que si elle est NULL. Écriture par ``QuerySet.update`` : ``updated_at``
(version des mesures, garde hors ligne AANA40/42) n'est pas touché. Retour
arrière : noop (les heures reprises restent, elles sont justes).
"""
import datetime
import zoneinfo

from django.db import migrations

FUSEAU = zoneinfo.ZoneInfo('Africa/Casablanca')
DUREE_PAR_GABARIT = {'toiture': 60, 'point_eau': 90, 'ci': 120}
STATUTS_RDV_ACTIFS = ('planifie', 'confirme')


def reprendre_heure_rdv(apps, schema_editor):
    VisiteTerrain = apps.get_model('visites', 'VisiteTerrain')
    Appointment = apps.get_model('crm', 'Appointment')

    visites = (VisiteTerrain.objects
               .filter(heure_debut__isnull=True, date_prevue__isnull=False)
               .exclude(statut='annulee')
               .only('id', 'lead_id', 'date_prevue', 'duree_minutes',
                     'gabarit'))
    for visite in visites.iterator():
        debut = datetime.datetime.combine(
            visite.date_prevue, datetime.time.min, tzinfo=FUSEAU)
        rdv = (Appointment.objects
               .filter(lead_id=visite.lead_id, scheduled_at__gte=debut,
                       scheduled_at__lt=debut + datetime.timedelta(days=1),
                       statut__in=STATUTS_RDV_ACTIFS)
               .order_by('scheduled_at', 'pk').first())
        if rdv is None:
            continue
        champs = {'heure_debut': rdv.scheduled_at.astimezone(FUSEAU).time()}
        if visite.duree_minutes is None:
            duree = DUREE_PAR_GABARIT.get(visite.gabarit)
            if duree is not None:
                champs['duree_minutes'] = duree
        VisiteTerrain.objects.filter(
            pk=visite.pk, heure_debut__isnull=True).update(**champs)


class Migration(migrations.Migration):

    dependencies = [
        ('visites', '0013_avis_signature_compte_rendu'),
    ]

    operations = [
        migrations.RunPython(reprendre_heure_rdv,
                             migrations.RunPython.noop),
    ]
