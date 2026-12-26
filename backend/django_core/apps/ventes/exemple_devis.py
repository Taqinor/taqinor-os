"""PEM23 — le devis d'essai d'une fiche d'exemple.

Reconnu à sa seule référence, « EXEMPLE-<id> » : hors série, donc sans numéro
consommé, et sans colonne de plus. ``Devis.objects`` l'exclut, sauf pendant la
requête qui a ouvert SA fiche (``core.exemple_ouverture``) : tableaux de
bord, jeux de données, publicité et relances ne le voient donc jamais.
"""
from contextlib import contextmanager

from django.db import models

from core.conflit_etat import ConflitEtat
from core.exemple_ouverture import lead_ouvert
from core.numbering import PREFIXE_EXEMPLE, est_reference_exemple, reserver_id

GESTE_REFUSE = (
    'Ce devis est un exemple : il ne part à aucun client et rien de réel ne '
    'peut lui être rattaché.')


def refuser_exemple(devis):
    """409 si ``devis`` est un devis d'exemple."""
    if est_reference_exemple(getattr(devis, 'reference', '')):
        raise ConflitEtat(GESTE_REFUSE)


def sans_devis_exemple(qs):
    """``qs`` sans les devis d'exemple, sauf ceux de la fiche ouverte."""
    reels = ~models.Q(reference__startswith=PREFIXE_EXEMPLE)
    ouvert = lead_ouvert()
    return qs.filter(reels if ouvert is None
                     else reels | models.Q(lead_id=ouvert))


#: Les lignes d'un devis d'essai. ``LigneDevis.objects`` ne les écarte pas :
#: qui part d'une ligne pour relire son devis (``Devis.objects``) ou qui les
#: publie doit les ``exclude`` lui-même.
LIGNES_D_ESSAI = models.Q(devis__reference__startswith=PREFIXE_EXEMPLE)


class DevisManager(models.Manager):
    def get_queryset(self):
        return sans_devis_exemple(super().get_queryset())


@contextmanager
def garder_exemple(devis):
    """Autour de ``Devis.save`` : un devis créé sur une fiche d'exemple naît
    « EXEMPLE-<id> » ; ni lui ni un vrai devis ne changent ensuite de monde."""
    creation = devis._state.adding
    exemple = est_reference_exemple(devis.reference)
    if creation:
        exemple_attendu = bool(devis.lead_id and devis.lead.exemple)
        if exemple and not exemple_attendu:
            raise ConflitEtat(GESTE_REFUSE)
        exemple = exemple_attendu
    elif not exemple:
        lead = devis._state.fields_cache.get('lead')  # aucune requête de plus
        if lead is not None and lead.exemple:
            raise ConflitEtat(GESTE_REFUSE)
    if exemple and not (devis.lead_id and devis.lead.exemple
                        and devis.client_id and devis.client.exemple):
        raise ConflitEtat(GESTE_REFUSE)
    if not (creation and exemple):
        yield
        return
    devis.pk = devis.pk or reserver_id(type(devis))
    devis.reference = f'{PREFIXE_EXEMPLE}{devis.pk or ""}'
    yield
    if devis.reference == PREFIXE_EXEMPLE:  # hors PostgreSQL
        devis.reference = f'{PREFIXE_EXEMPLE}{devis.pk}'
        type(devis).all_objects.filter(pk=devis.pk).update(
            reference=devis.reference)


class DevisAvecExemple(models.Model):
    """La base de ``Devis`` : ses deux gestionnaires et la garde de ``save``.

    Placée EN TÊTE des bases : ``garder_exemple`` entoure ainsi tout le reste
    de la chaîne ``save`` (verrou optimiste compris)."""

    objects = DevisManager()  # PEM23 — sans les devis d'exemple
    all_objects = models.Manager()

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        with garder_exemple(self):  # PEM23
            super().save(*args, **kwargs)


def retirer_devis_exemple(*, company_id, lead_ids):
    """Efface les devis d'essai de ces fiches : par leur marqueur, leur
    société ET leur fiche. Appelé par ``apps.crm`` au retrait de l'exemple."""
    from .models import Devis
    Devis.all_objects.filter(
        reference__startswith=PREFIXE_EXEMPLE, company_id=company_id,
        lead_id__in=lead_ids, lead__exemple=True).delete()
