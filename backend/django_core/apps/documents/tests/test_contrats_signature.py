"""Le lien WhatsApp d'un acte et les avertissements d'un geste : ce que le
serveur DIT à l'écran avant que l'agent n'agisse (durée du lien, opposition du
client) et après (ce que le geste a raté, à part du résumé permanent).

Module à part : ``test_contrats_api.py`` et ``test_contrats_dossier.py`` sont
au plafond des 2 000 lignes.
"""
from unittest import mock

from django.test import TestCase

from apps.documents.contrats import liens as L
from apps.documents.contrats import services as S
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


class RienDInterneAuClientTests(TestCase):
    """Les notes d'accès du chantier (contact sur site, téléphone, consignes,
    horaires) servent l'équipe : aucune n'entre dans un acte, ni dans le
    détail servi à l'écran, ni sur la page publique que le client ouvre."""

    INTERNES = {
        'contact_site_nom': 'Gardien ZZ-INTERNE-NOM',
        'contact_site_telephone': '+212600990099',
        'acces_instructions': 'Code du portail ZZ-INTERNE-4471',
        'horaires_acces': 'ZZ-INTERNE après 18 h seulement',
    }

    def setUp(self):
        self.v = Vente(self)
        type(self.v.chantier).objects.filter(pk=self.v.chantier.pk).update(
            **self.INTERNES)
        self.api = api(self.v.user)

    def _sans_interne(self, texte, ou):
        for champ, valeur in self.INTERNES.items():
            self.assertNotIn(valeur, texte, f'{champ} lu dans {ou}')

    def test_aucune_note_d_acces_dans_un_acte_ni_sur_sa_page_publique(self):
        import json

        from rest_framework.test import APIClient

        for type_acte in T.TYPES:
            for acte in self.v.actes().filter(type=type_acte):
                with self.subTest(type=type_acte, variante=acte.variante):
                    r = self.api.get(ACTE.format(acte.pk))
                    self.assertEqual(r.status_code, 200, r.data)
                    self._sans_interne(
                        json.dumps(r.data, default=str, ensure_ascii=False),
                        'le détail')
                    fige = figer(acte, T.EMIS)
                    for langue, contenu in (('fr', fige.contenu),
                                            ('ar', fige.contenu_ar)):
                        self._sans_interne(
                            json.dumps(contenu, default=str,
                                       ensure_ascii=False),
                            f'le contenu figé ({langue})')
                        etat = APIClient().get(L.CHEMIN_PUBLIC.format(
                            jeton=L.jeton_public(fige, langue)) + 'etat/')
                        self.assertEqual(etat.status_code, 200, etat.data)
                        self._sans_interne(
                            json.dumps(etat.data, default=str,
                                       ensure_ascii=False),
                            f'la page publique ({langue})')


class OppositionPorteeParLeChantierTests(TestCase):
    def test_opposition_du_lead_du_chantier_seul_est_dite(self):
        """Le lead n'est lié qu'au chantier (ni au devis, ni au client, et
        sous un autre numéro) : l'opposition est dite quand même."""
        from apps.crm.models import Lead

        v = Vente(self)
        acte = figer(v.acte(T.CONTRAT), T.EMIS)
        lead = Lead.objects.create(
            company=v.company, nom='AUTRE', prenom='Nom',
            telephone='+212600000001', ne_plus_contacter=True)
        type(v.chantier).objects.filter(pk=v.chantier.pk).update(lead=lead)
        r = api(v.user).post(ACTE.format(acte.pk) + 'whatsapp/', {},
                             format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIs(r.data['client_oppose'], True)


class UneSeuleVersionAuPortailTests(TestCase):
    """Le portail du client ne garde que la version en vigueur d'un acte :
    jamais la version à montants à côté de la version sans montant, jamais
    rien d'un acte annulé — même si un retrait passé a raté."""

    def setUp(self):
        self.v = Vente(self)

    def _partages(self, acte):
        """Nombre de partages au client, par version et par langue."""
        from apps.ged import services as ged
        from apps.ged.models import AclGed
        compte = {}
        for sans in (False, True):
            for langue in T.LANGUES:
                document = ged.find_document_by_source(
                    acte.company, source_id=acte.pk,
                    source_type=S.source_ged(acte, langue, sans_montant=sans))
                compte[sans, langue] = AclGed.objects.filter(
                    document=document, client_id=self.v.client.pk,
                ).count() if document else 0
        return compte

    def _repartager_tout(self, acte):
        """Simule un retrait raté : les deux versions partagées à la fois."""
        from apps.ged import services as ged
        for sans in (False, True):
            for langue in T.LANGUES:
                ged.partager_document_avec_client_portail(
                    ged.find_document_by_source(
                        acte.company, source_id=acte.pk,
                        source_type=S.source_ged(
                            acte, langue, sans_montant=sans)),
                    self.v.client.pk)

    def test_version_remplacee_seule_la_derniere_reste(self):
        acte, _ = S.emettre(self.v.acte(T.RECEPTION), self.v.user)
        self.assertEqual(self._partages(acte), {
            (False, 'fr'): 1, (False, 'ar'): 1,
            (True, 'fr'): 0, (True, 'ar'): 0})
        acte, _ = S.regenerer(acte, self.v.user, sans_montant=True)
        self.assertEqual(self._partages(acte), {
            (False, 'fr'): 0, (False, 'ar'): 0,
            (True, 'fr'): 1, (True, 'ar'): 1})
        self._repartager_tout(acte)
        acte, _ = S.regenerer(acte, self.v.user)
        self.assertEqual(self._partages(acte), {
            (False, 'fr'): 1, (False, 'ar'): 1,
            (True, 'fr'): 0, (True, 'ar'): 0})

    def test_acte_annule_aucune_version_ne_reste(self):
        acte, _ = S.emettre(self.v.acte(T.RECEPTION), self.v.user)
        acte, _ = S.regenerer(acte, self.v.user, sans_montant=True)
        self._repartager_tout(acte)
        self.v.desaccepter()
        acte.refresh_from_db()
        self.assertEqual(acte.statut, T.ANNULE)
        self.assertEqual(set(self._partages(acte).values()), {0})


class PortailApresCorbeilleTests(TestCase):
    """Par la route « Mes documents » du portail : un acte dont le PDF est
    passé par la corbeille puis a été redéposé ne laisse rien au client une
    fois annulé ; un acte jamais passé par la corbeille se comporte comme
    avant."""

    PORTAIL = '/api/django/portail/mes-documents/'

    def setUp(self):
        from rest_framework.test import APIClient

        from apps.portail.services import provisionner_compte_portail_client
        self.v = Vente(self)
        compte, _ = provisionner_compte_portail_client(
            self.v.company, self.v.client.pk)
        compte.must_change_password = False
        compte.save(update_fields=['must_change_password'])
        self.portail = APIClient()
        self.portail.force_authenticate(user=compte)
        self.acte, _ = S.emettre(self.v.acte(T.CONTRAT), self.v.user)

    def _vus(self):
        """Les documents de l'acte que le client voit au portail."""
        r = self.portail.get(self.PORTAIL)
        self.assertEqual(r.status_code, 200, r.content)
        return [ligne['id'] for ligne in r.json()['results']
                if self.acte.reference in ligne['nom']]

    def test_corbeille_puis_nouveau_depot_puis_annulation_rien_ne_reste(self):
        from apps.ged import services as ged

        anciens = self._vus()
        self.assertEqual(len(anciens), len(T.LANGUES))
        for langue in T.LANGUES:
            ged.mettre_en_corbeille(
                S.document_ged(self.acte, langue), self.v.user)
        self.assertEqual(self._vus(), [])
        self.assertEqual(S.deposer_pdfs(self.acte, self.v.user), [])
        nouveaux = self._vus()
        self.assertEqual(len(nouveaux), len(T.LANGUES))
        self.assertFalse(set(nouveaux) & set(anciens))
        self.v.desaccepter()
        self.acte.refresh_from_db()
        self.assertEqual(self.acte.statut, T.ANNULE)
        self.assertEqual(self._vus(), [])
        # L'ancien document, restauré, ne revient pas partagé non plus.
        from apps.ged.models import Document
        for document in Document.objects.filter(pk__in=anciens):
            ged.restaurer_de_corbeille(document, self.v.user)
        self.assertEqual(self._vus(), [])

    def test_deux_langues_regenere_puis_rouvert_rien_ne_reste(self):
        """Émis en deux langues, un PDF passé par la corbeille, régénéré puis
        ROUVERT : le portail ne sert plus rien de l'acte ; un document d'une
        AUTRE société sous la même source garde son partage."""
        from apps.ged import services as ged
        from apps.ged.models import AclGed
        autre = Vente(self)
        self.assertNotEqual(autre.company.pk, self.v.company.pk)
        voisin, _ = S.emettre(autre.acte(T.CONTRAT), autre.user)
        document = S.document_ged(voisin)
        document.custom_data = {**document.custom_data,
                                ged.SOURCE_ID_KEY: self.acte.pk}
        document.save(update_fields=['custom_data'])
        ged.mettre_en_corbeille(S.document_ged(self.acte, 'fr'), self.v.user)
        equipe = api(self.v.user)
        r = equipe.post(ACTE.format(self.acte.pk) + 'regenerer/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(len(self._vus()), len(T.LANGUES))
        r = equipe.post(ACTE.format(self.acte.pk) + 'rouvrir/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(self._vus(), [])
        self.assertTrue(AclGed.objects.filter(
            document=document, client_id=autre.client.pk).exists())

    def test_sans_corbeille_annulation_puis_retablissement_inchanges(self):
        vus = self._vus()
        self.assertEqual(len(vus), len(T.LANGUES))
        self.v.desaccepter()
        self.assertEqual(self._vus(), [])
        self.v.accepter()
        self.assertEqual(sorted(self._vus()), sorted(vus))
