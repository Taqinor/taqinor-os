"""Ce qu'un corps de requête peut désigner dans la GED.

Un document, une version ou un dossier que la personne ne lit pas n'existe pas
pour elle : désigné par son numéro, il reçoit la même réponse qu'un numéro
inventé. Une seule règle pour tous les sérialiseurs de la GED, présents et à
venir (``serializers.py`` prend sa base ici)."""
from collections.abc import Mapping

from core import champs_stricts

from .models import Document, DocumentVersion, Folder


def _lisibles(modele, user):
    from . import selectors
    if modele is Document:
        return selectors.document_ids_visibles(user)
    if modele is DocumentVersion:
        return DocumentVersion.objects.filter(
            document_id__in=selectors.document_ids_visibles(user)).values('pk')
    return selectors.folders_visibles(
        Folder.objects.filter(company_id=user.company_id), user).values('pk')


class ChampsStrictsSansDecimalMixin(champs_stricts.ChampsStrictsSansDecimalMixin):
    def get_fields(self):
        champs = super().get_fields()
        user = getattr(self.context.get('request'), 'user', None)
        recu = getattr(self, 'initial_data', None)
        if not isinstance(recu, Mapping) or not getattr(user, 'company_id', None) \
                or user.is_superuser or user.is_admin_role:
            return champs
        for nom, champ in champs.items():
            cible = getattr(champ, 'child_relation', champ)
            offerts = getattr(cible, 'queryset', None)
            if nom in recu and getattr(offerts, 'model', None) in (Document, DocumentVersion, Folder):
                cible.queryset = offerts.filter(pk__in=_lisibles(offerts.model, user))
        return champs
