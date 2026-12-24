"""Aucun montant écrit dans un texte libre du SAV sans le droit (B1).

Tests sans base : la règle vit dans ``core.texte_libre`` ; on vérifie que
chaque lecteur du SAV passe par elle.
"""
import inspect
from types import SimpleNamespace
from unittest import mock

from django.test import SimpleTestCase
from rest_framework import serializers as drf

from core import texte_libre
from core.conflit_etat import ConflitEtat

from . import (
    pdf, selectors_assistant, serializers, serializers_maintenance, views,
)

TEXTE = 'Remplacement onduleur facturé 45 000 DH au client'

#: Sérialiseurs sans aucun texte libre (ou champ / liste, pas une réponse).
SANS_TEXTE_LIBRE = {
    'SavSlaSettingsSerializer', 'ReleveCompteurEquipementSerializer',
    'TicketListSerializer',
}


def _sans_droit():
    return mock.patch.object(texte_libre, 'masque', return_value=True)


class GardeSerialiseursTests(SimpleTestCase):

    def test_chaque_serialiseur_passe_par_la_regle(self):
        oublis = [
            nom
            for module in (serializers, serializers_maintenance)
            for nom, cls in inspect.getmembers(module, inspect.isclass)
            if issubclass(cls, drf.BaseSerializer)
            and cls.__module__ == module.__name__
            and nom not in SANS_TEXTE_LIBRE
            and not issubclass(cls, texte_libre.SansMontantMixin)
        ]
        self.assertEqual(oublis, [])

    def test_vues_aux_reponses_baties_a_la_main(self):
        for vue in (views.TicketViewSet, views.EquipementViewSet,
                    views.ProblemeViewSet):
            self.assertTrue(
                issubclass(vue, texte_libre.EcritureSansMentionMixin), vue)


class LecturesTests(SimpleTestCase):

    def test_compte_rendu_masque_en_lecture(self):
        intervention = SimpleNamespace(
            id=1, type_intervention='sav', installation_id=2, date_prevue=None,
            get_type_intervention_display=lambda: 'SAV', technicien=None,
            date_realisee=None,
            compte_rendu=TEXTE)
        with _sans_droit():
            donnees = serializers.TicketInterventionSerializer(
                intervention).data
        self.assertNotIn('45 000', donnees['compte_rendu'])
        self.assertIn(texte_libre.MENTION, donnees['compte_rendu'])

    def test_reecriture_de_la_mention_refusee(self):
        with _sans_droit(), self.assertRaises(ConflitEtat):
            serializers.DowntimeEntreeSerializer(
                data={'motif': texte_libre.MENTION}).is_valid()

    def test_chatter_assistant_masque_avant_la_coupe(self):
        note = SimpleNamespace(
            kind='note', body='x' * (
                selectors_assistant.TEXTE_ACTIVITE_MAX - 4) + ' 45 000 DH')
        with _sans_droit():
            texte = selectors_assistant._texte_activite(note)
        self.assertNotIn('45', texte)

    def test_pdf_compte_rendu_sans_montant_ni_mention_interne(self):
        intervention = SimpleNamespace(
            get_type_intervention_display=lambda: 'SAV', date_realisee=None,
            date_prevue=None, technicien=None, compte_rendu=TEXTE)
        ticket = SimpleNamespace(
            company=None,
            interventions=SimpleNamespace(all=lambda: [intervention]))
        with _sans_droit(), mock.patch.object(
                pdf, 'nom_intervenant', return_value=''):
            texte = pdf._interventions_payload(ticket)[0]['compte_rendu']
        self.assertNotIn('45 000', texte)
        self.assertNotIn(texte_libre.MENTION, texte)

    def test_pdf_copie_sans_toucher_l_original(self):
        ticket = SimpleNamespace(description=TEXTE)
        with _sans_droit():
            double = pdf._copie_imprimable(ticket, 'description')
        self.assertNotIn('45 000', double.description)
        self.assertEqual(ticket.description, TEXTE)

    def test_avec_le_droit_rien_ne_change(self):
        ticket = SimpleNamespace(description=TEXTE)
        with mock.patch.object(texte_libre, 'masque', return_value=False):
            double = pdf._copie_imprimable(ticket, 'description')
        self.assertEqual(double.description, TEXTE)
