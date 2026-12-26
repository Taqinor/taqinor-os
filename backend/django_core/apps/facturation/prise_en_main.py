"""PEM12 — geste « encaisser un paiement » de la prise en main.

La preuve lit la ligne ``Paiement`` (``created_by``), pas l'événement
``paiement_enregistre`` qui ne porte pas d'utilisateur. Un paiement annulé ou
rejeté ne prouve rien. La preuve lisible dit le client et l'heure, sans
montant.
"""
from django.utils import timezone

from apps.onboarding.registre_gestes import GestePriseEnMain, declarer


def _paiement_encaisse(user, depuis=None):
    from .models import Paiement
    paiements = Paiement.objects.filter(
        company=user.company, created_by=user,
    ).exclude(statut__in=Paiement.STATUTS_NON_COMPTES)
    if depuis is not None:
        paiements = paiements.filter(date_creation__gte=depuis)
    premier = paiements.select_related(
        'client', 'facture__client').order_by('date_creation').first()
    if premier is None:
        return None
    client = premier.client or getattr(premier.facture, 'client', None)
    nom = ' '.join(filter(None, [
        getattr(client, 'nom', None), getattr(client, 'prenom', None)]))
    heure = timezone.localtime(premier.date_creation).strftime('%H:%M')
    texte = f'Paiement enregistré à {heure}'
    if nom:
        texte = f'Paiement de {nom} enregistré à {heure}'
    return user, premier.date_creation, texte


GESTES = declarer(GestePriseEnMain(
    cle='encaisser_paiement', version=1, role='Commercial', palier='ensuite',
    ordre=2, droit='encaisser', titre='Encaisser un paiement',
    pourquoi='Le reste à payer du client est juste.',
    se_coche_quand='un paiement est enregistré', module='Encaissements',
    chemin='/ventes/paiements', ancre='geste-encaisser-paiement',
    preuve='fait', lire=_paiement_encaisse))
