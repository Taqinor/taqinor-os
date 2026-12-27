"""L5F-065 / L5F-066 (D-CRXB, S-49) — champs servis et écrits en liste explicite.

Un champ AJOUTÉ au modèle ne doit plus entrer dans l'API tant que personne ne
l'a ajouté à ``Meta.fields``. Sans migration ni modèle de test : on prouve la
propriété sur la classe — ``Meta.fields`` est une liste écrite, et les champs
du modèle qui n'y sont pas sont exactement ceux figés ici. Un champ neuf rougit
donc ce test tant qu'on n'a pas décidé s'il est servi.

Fichier neuf : aucun test existant ne porte sur le contrat des deux
sérialiseurs sans base de données.
"""
from django.test import SimpleTestCase

from apps.crm.serializers_clients import ClientSerializer
from apps.crm.serializers_lead import LeadSerializer


class _ChampsExplicites:
    serializer = None
    #: Champs du modèle volontairement NON servis.
    non_servis = []

    def test_meta_porte_une_liste_explicite(self):
        meta = self.serializer.Meta
        self.assertFalse(hasattr(meta, 'exclude'), 'Meta.exclude')
        self.assertIsInstance(getattr(meta, 'fields', None), (list, tuple))
        self.assertEqual(len(meta.fields), len(set(meta.fields)))

    def test_champs_du_modele_non_servis_figes(self):
        opts = self.serializer.Meta.model._meta
        du_modele = [f.name for f in (*opts.concrete_fields, *opts.many_to_many)]
        listes = set(getattr(self.serializer.Meta, 'fields', ()))
        self.assertEqual(
            sorted(n for n in du_modele if n not in listes), self.non_servis,
            'Champ du modèle ni servi ni écarté : ajoutez-le à Meta.fields '
            '(servi) ou à la liste `non_servis` de ce test (jamais servi).')


class LeadChampsExplicitesTests(_ChampsExplicites, SimpleTestCase):
    serializer = LeadSerializer
    non_servis = ['search_vector']


class ClientChampsExplicitesTests(_ChampsExplicites, SimpleTestCase):
    serializer = ClientSerializer
    non_servis = ['search_vector']
