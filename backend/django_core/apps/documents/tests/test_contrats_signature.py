"""Le lien WhatsApp d'un acte et les avertissements d'un geste : ce que le
serveur DIT à l'écran avant que l'agent n'agisse (durée du lien, opposition du
client) et après (ce que le geste a raté, à part du résumé permanent).

Module à part : ``test_contrats_api.py`` et ``test_contrats_dossier.py`` sont
au plafond des 2 000 lignes.
"""
from unittest import mock

from django.test import TestCase

from apps.documents.contrats import liens as L
from apps.documents.contrats import types as T
from apps.documents.tests.test_contrats_api import ACTE, api, figer
from apps.documents.tests.test_contrats_dossier import (
    Vente, charger_echantillon,
)

DEPOT_RATE = ("Le PDF n'a pas pu être rangé dans les documents du chantier : "
              "l'acte reste émis.")


class LienWhatsappDitToutTests(TestCase):
    def setUp(self):
        self.v = Vente(self)
        self.api = api(self.v.user)
        self.acte = figer(self.v.acte(T.CONTRAT), T.EMIS)
        self.url = ACTE.format(self.acte.pk) + 'whatsapp/'

    def _preparer(self):
        r = self.api.post(self.url, {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        return r.data

    def test_whatsapp_sert_la_duree_du_lien(self):
        """ACTR46 — la durée servie est celle du jeton, jamais un nombre écrit
        en dur dans la vue."""
        donnees = self._preparer()
        self.assertEqual(set(donnees), set(charger_echantillon(
            'acte_contractuel.json')['exemple_whatsapp']))
        self.assertEqual(donnees['duree_jours'], L.DUREE_JOURS)
        with mock.patch.object(L, 'DUREE_JOURS', 7):
            self.assertEqual(self._preparer()['duree_jours'], 7)

    def test_whatsapp_dit_l_opposition_sans_refuser(self):
        """ACTR47 (D-ACTR-12) — un client « ne plus contacter » : le lien est
        préparé quand même (200, message et lien rendus), l'opposition est
        dite à l'écran ; sans opposition, ``false``."""
        from apps.crm.models import Lead

        self.assertIs(self._preparer()['client_oppose'], False)
        lead = Lead.objects.create(
            company=self.v.company, nom='EXEMPLE', prenom='Youssef',
            telephone='+212611223344', ne_plus_contacter=True)
        type(self.v.devis).objects.filter(pk=self.v.devis.pk).update(lead=lead)
        donnees = self._preparer()
        self.assertIs(donnees['client_oppose'], True)
        self.assertTrue(donnees['message'])
        self.assertTrue(donnees['wa_url'].startswith('https://wa.me/'))
        self.assertIn(donnees['url'], donnees['message'])

    def test_opposition_d_une_autre_societe_ne_compte_pas(self):
        """Multi-société : l'opposition posée chez un autre ne déborde pas."""
        from apps.crm.models import Lead

        autre = Vente(self)
        Lead.objects.create(
            company=autre.company, nom='EXEMPLE', prenom='Youssef',
            telephone='+212611223344', ne_plus_contacter=True)
        self.assertIs(self._preparer()['client_oppose'], False)


class AvertissementsDuGesteTests(TestCase):
    """ACTR71 — ``avertissements_geste`` : les seuls avertissements du geste
    fait ; ``avertissements`` garde le résumé permanent."""

    def setUp(self):
        self.v = Vente(self)
        self.api = api(self.v.user)

    def test_emettre_dit_le_depot_rate_a_part_du_resume(self):
        acte = self.v.acte(T.CONTRAT)
        with mock.patch(
                'apps.documents.contrats.services.deposer_pdfs',
                return_value=[DEPOT_RATE]):
            r = self.api.post(ACTE.format(acte.pk) + 'emettre/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['statut'], T.EMIS)
        self.assertEqual(r.data['avertissements_geste'], [DEPOT_RATE])
        self.assertIn(DEPOT_RATE, r.data['avertissements'])
        # À la lecture, plus rien : le geste est passé.
        r = self.api.get(ACTE.format(acte.pk))
        self.assertEqual(r.data['avertissements_geste'], [])

    def test_emettre_sans_rate_rend_une_liste_vide(self):
        acte = self.v.acte(T.CONTRAT)
        with mock.patch(
                'apps.documents.contrats.services.deposer_pdfs',
                return_value=[]):
            r = self.api.post(ACTE.format(acte.pk) + 'emettre/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['avertissements_geste'], [])

    def test_enregistrer_un_brouillon_ne_redit_pas_le_resume(self):
        """Le résumé d'un brouillon de livraison « reste à régler » porte un
        avertissement permanent : un PATCH ne le fait pas passer pour un raté
        du geste."""
        acte = self.v.acte(T.LIVRAISON, T.RESTE_A_REGLER)
        r = self.api.patch(
            ACTE.format(acte.pk),
            {'surcharges': {'livraison': {'date': '2026-12-02'}}},
            format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(r.data['avertissements'])
        self.assertEqual(r.data['avertissements_geste'], [])

    def test_technicien_sans_les_prix_recoit_le_rate_du_geste(self):
        """D-CHL5-18 — le technicien responsable émet la réception (version
        sans montant) sans voir les prix de vente : si le PDF n'est pas
        rangé, il le lit comme tout le monde (jamais un succès muet), et la
        réponse ne porte aucun montant. Le résumé, lui, ne reçoit rien de
        plus pour ce profil (D-ACAL-165)."""
        import json

        from django.contrib.auth import get_user_model

        from apps.documents.contrats import services as S
        from apps.documents.tests.test_contrats_rendu import montants_lus
        from apps.roles.models import Role
        from apps.roles.permissions_registre import TECHNICIEN_PERMISSIONS
        role = Role.objects.create(
            company=self.v.company, nom='Technicien',
            permissions=list(TECHNICIEN_PERMISSIONS))
        technicien = get_user_model().objects.create_user(
            username=f'ctr-geste-tech-{self.v.company.pk}', password='x',
            company=self.v.company, role=role)
        type(self.v.chantier).objects.filter(pk=self.v.chantier.pk).update(
            technicien_responsable=technicien, statut='installe')
        reception = self.v.acte(T.RECEPTION)
        with mock.patch.object(S, '_deposer_langue',
                               return_value=[DEPOT_RATE]):
            r = api(technicien).post(ACTE.format(reception.pk) + 'emettre/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['statut'], T.EMIS)
        self.assertTrue(r.data['sans_montant'])
        self.assertTrue(r.data['avertissements_geste'])
        self.assertEqual(set(r.data['avertissements_geste']), {DEPOT_RATE})
        self.assertNotIn(DEPOT_RATE, r.data['avertissements'])
        self.assertEqual(montants_lus(
            json.dumps(r.data, ensure_ascii=False), 'fr',
            r.data['contenu']), [])
