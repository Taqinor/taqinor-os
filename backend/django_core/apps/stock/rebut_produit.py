"""``POST produits/<id>/rebuter/`` : contrôle du corps, puis le rebut, rejouable."""
from rest_framework import status
from rest_framework.response import Response

from .models import EmplacementStock, MouvementStock
from .permissions import cache_montants_achat
from .utils.params import id_corps


def rebuter_le_produit(vue, request):
    """Même ``Idempotency-Key``, même corps : une seule casse, même réponse.
    La valeur au coût n'est servie qu'à qui voit les prix d'achat, rejeu compris."""
    produit = vue.get_object()
    reponse = vue._avec_idempotence(request, lambda: _rebuter(request, produit), suffixe=f'rebuter.{produit.pk}')
    if cache_montants_achat(request):
        reponse.data.pop('valeur_perdue', None)
    return reponse


def _rebuter(request, produit):
    donnees = request.data if isinstance(request.data, dict) else {}
    quantite = donnees.get('quantite')
    if isinstance(quantite, bool) or not isinstance(quantite, int) or quantite < 1:
        return Response(
            {'detail': 'Quantité invalide.'},
            status=status.HTTP_400_BAD_REQUEST)
    motif = donnees.get('motif')
    if motif not in MouvementStock.MotifRebut.values:
        return Response(
            {'detail': 'Le motif est obligatoire (valeur de la liste publiée).'},
            status=status.HTTP_400_BAD_REQUEST)
    reference = donnees.get('reference_chantier')
    if reference is not None and (
            not isinstance(reference, str) or len(reference) > 100):
        return Response(
            {'detail': 'reference_chantier : texte de 100 caractères max.'},
            status=status.HTTP_400_BAD_REQUEST)

    emplacement = None
    emplacement_id = donnees.get('emplacement')
    if emplacement_id is not None:
        if isinstance(emplacement_id, bool) or not isinstance(emplacement_id, int):
            return Response({'detail': 'Emplacement : identifiant entier attendu.'},
                            status=status.HTTP_400_BAD_REQUEST)
        emplacement = EmplacementStock.objects.filter(
            company=request.user.company, id=id_corps(emplacement_id)).first()
        if emplacement is None:
            return Response(
                {'detail': 'Emplacement introuvable.'},
                status=status.HTTP_404_NOT_FOUND)
    return _ecrire(request, produit, quantite, motif, emplacement, reference)


def _ecrire(request, produit, quantite, motif, emplacement, reference):
    from .services import rebuter_produit
    try:
        result = rebuter_produit(
            company=request.user.company, produit=produit,
            quantite=quantite, motif=motif, user=request.user,
            emplacement=emplacement, reference_chantier=reference)
    except ValueError as exc:
        return Response(
            {'detail': str(exc)}, status=status.HTTP_409_CONFLICT)

    return Response({
        'mouvement_id': result['mouvement'].id,
        'valeur_perdue': str(result['valeur_perdue']),
    }, status=status.HTTP_201_CREATED)
