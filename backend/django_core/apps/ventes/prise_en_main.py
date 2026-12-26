"""PEM10 — gestes « devis » de la prise en main, déclarés par leur app.

Chaque preuve est un fait réel attribué à SON auteur : un devis créé par lui,
ou un événement du bus qui porte ``user``. Sans ``user`` (page publique
``/proposal`` du client, signature en ligne, tâche de fond), rien n'est coché.
La preuve lisible dit la référence et le client, jamais un montant.
"""
from django.utils import timezone

from apps.onboarding.registre_gestes import GestePriseEnMain, declarer
from core.numbering import est_reference_exemple


def _texte(devis):
    client = devis.client
    nom = ' '.join(filter(None, [
        getattr(client, 'nom', None), getattr(client, 'prenom', None)]))
    return f'Devis {devis.reference} — {nom}' if nom else (
        f'Devis {devis.reference}')


def _devis_cree(user, depuis=None):
    from .models import Devis
    # PEM23 — le devis d'essai compte pour le GESTE (jamais pour un chiffre).
    devis = Devis.all_objects.filter(company=user.company, created_by=user)
    if depuis is not None:
        devis = devis.filter(date_creation__gte=depuis)
    premier = devis.select_related('client').order_by('date_creation').first()
    if premier is None:
        return None
    return user, premier.date_creation, _texte(premier)


def _par_evenement(devis, user, le=None):
    if user is None or devis is None:
        return None
    return user, le or timezone.now(), _texte(devis)


def _pdf_vu(instance=None, kind=None, user=None, **kwargs):
    if kind != 'devis':
        return None
    return _par_evenement(instance, user)


def _devis_envoye(devis=None, user=None, **kwargs):
    if est_reference_exemple(getattr(devis, 'reference', '')):
        # L'essai peut être refait : c'est ce geste-ci qui compte.
        return _par_evenement(devis, user)
    return _par_evenement(devis, user, getattr(devis, 'date_envoi', None))


def _decision(devis=None, user=None, **kwargs):
    return _par_evenement(devis, user)


_COMMUN = {'version': 1, 'role': 'Commercial', 'module': 'Devis'}

GESTES = declarer(
    GestePriseEnMain(
        cle='creer_devis', palier='cette_semaine', ordre=2,
        droit='ventes_creer', titre='Faire un premier devis',
        pourquoi='Le client a un prix clair, avec son étude.',
        se_coche_quand='un devis est créé', chemin='/ventes/devis/nouveau',
        ancre='geste-creer-devis', preuve='fait', lire=_devis_cree,
        **_COMMUN),
    GestePriseEnMain(
        cle='voir_pdf_devis', palier='cette_semaine', ordre=3,
        droit='ventes_pdf', titre='Voir son PDF',
        pourquoi='Vous relisez ce que le client va recevoir.',
        se_coche_quand='le PDF du devis est ouvert', chemin='/ventes/devis',
        ancre='geste-voir-pdf-devis',
        preuve='evenement:document_pdf_generated', lire=_pdf_vu, **_COMMUN),
    GestePriseEnMain(
        cle='envoyer_devis', palier='cette_semaine', ordre=4,
        droit='ventes_modifier', titre='Envoyer le devis',
        pourquoi='Le client peut décider, et ses relances sont prévues.',
        se_coche_quand='le devis part au client', chemin='/ventes/devis',
        ancre='geste-envoyer-devis',
        preuve='evenement:devis_sent,devis_exemple_envoye',
        lire=_devis_envoye, **_COMMUN),
    GestePriseEnMain(
        cle='noter_decision', palier='ensuite', ordre=1,
        droit='ventes_valider', titre='Noter la décision du client',
        pourquoi='Le chantier peut se préparer dès que le client dit oui.',
        se_coche_quand='la décision est notée', chemin='/ventes/devis',
        ancre='geste-noter-decision',
        preuve='evenement:devis_accepted,devis_refused', lire=_decision,
        **_COMMUN),
)
