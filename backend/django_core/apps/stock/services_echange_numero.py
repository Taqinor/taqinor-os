"""« Prendre celui-ci » : le numéro scanné remplace celui que le chantier attendait."""
from django.db import transaction
from django.http import Http404

from apps.installations import series_du_depot
from apps.installations.promesse_du_magasin import verrouiller_le_chantier
from apps.installations.selectors import installation_scoped
from core.refus_numero import NumeroPris

from .droits_gestes import exiger_le_droit
from .models import EchangeNumero, Produit
from .services_gestes import est_ferme, nom_du_chantier


@transaction.atomic
def echanger_numero(*, company, user, installation, produit, numero_promis, numero):
    """Verrous : chantier, puis article, puis les deux numéros au registre.
    Aucune quantité ne bouge, aucune promesse de quantité non plus."""
    chantier = installation_scoped(company, installation)
    if chantier is None:
        raise Http404
    exiger_le_droit(company, user, chantier)
    verrouiller_le_chantier(chantier)
    if not Produit.objects.select_for_update(of=('self',)).filter(company=company, pk=produit).exists():
        raise Http404
    chantier.refresh_from_db(fields=['statut', 'annule'])
    if est_ferme(chantier):
        raise NumeroPris(f'Le chantier {nom_du_chantier(chantier)} est annulé ou clôturé.', produit, numero)
    series_du_depot.echanger(company.pk, produit, chantier.pk, numero_promis, numero)
    EchangeNumero.objects.create(
        company=company, produit_id=produit, installation=chantier,
        numero_pris=numero, numero_rendu=numero_promis, par=user)
