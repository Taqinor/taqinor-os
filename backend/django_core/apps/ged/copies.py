"""Une copie tirée d'un document (segments, fusion, caviardage) se lit comme
lui : même coffre, mêmes fiches reliées, mêmes repères de lecture."""
from .models import DocumentLien
from .routage_source import COPIE_DE

#: Ce que ``documents_visible_to_user`` lit dans ``custom_data``.
_REPERES = ('source_type', 'routage_reference', 'routage_source')


def verifier_coffres(sources, cible=None):
    """ADOC4 — on ne mélange jamais des confidentialités différentes, et le
    contenu d'un coffre ne rejoint pas un document rangé ailleurs."""
    coffres = {doc.coffre_id for doc in sources}
    if len(coffres) > 1 or (cible is not None and coffres != {None} and coffres != {cible.coffre_id}):
        raise ValueError("Les documents viennent de coffres différents.")


def _a_montants(document):
    from .selectors import SOURCES_A_MONTANTS_VENTE
    return str((document.custom_data or {}).get('source_type') or '').startswith(SOURCES_A_MONTANTS_VENTE)


def proteger_comme(copie, sources, *, neuf=True):
    """Pose sur ``copie`` les liens et les repères de ``sources``. ``neuf`` : elle
    vient d'être créée ; elle porte alors la trace de son origine, et le prochain
    rendu de la pièce d'origine ne s'y ajoute jamais comme version."""
    donnees = dict(copie.custom_data or {})
    if neuf:
        donnees.pop('source_id', None)
        donnees[COPIE_DE] = [s.pk for s in sources]
    for source in sorted(sources, key=_a_montants, reverse=True):  # la borne la plus stricte d'abord
        for cle in _REPERES:
            if valeur := (source.custom_data or {}).get(cle):
                donnees.setdefault(cle, valeur)
    copie.custom_data = donnees
    copie.save(update_fields=['custom_data', 'updated_at'])
    DocumentLien.objects.bulk_create([
        DocumentLien(company_id=copie.company_id, document=copie, content_type_id=ct, object_id=pk)
        for ct, pk in DocumentLien.objects.filter(
            document__in=sources).values_list('content_type_id', 'object_id').distinct()], ignore_conflicts=True)
