"""CAL24 — « Générer le devis » depuis un calepinage.

Ce qui est prouvé ici :

* le chemin canonique est APPELÉ, pas doublé : ``build_devis_from_layout``
  reçoit le lead/client DU CALEPINAGE, la société et l'auteur côté serveur ;
* le devis créé porte le MÊME ``layout_hash`` que le calepinage, et le
  calepinage lui est rattaché ;
* un SECOND appel rend le MÊME devis (dédup ``lead`` + ``layout_hash``), sans
  rappeler le constructeur ;
* un catalogue invalide remonte le refus du serveur ventes MOT POUR MOT (409) ;
* un calepinage sans conception est refusé en nommant le champ ;
* un calepinage d'une autre société est introuvable (404).

Le constructeur ventes est simulé : ce fichier prouve le PONT, pas la
composition (qui a ses propres tests côté ventes).

Run :
    python manage.py test apps.calepinage.tests.test_api_generer_devis -v2
"""
from decimal import Decimal
from unittest import mock

from apps.calepinage.models import Calepinage
from apps.crm.models import Client, Lead
from apps.ventes.models import Devis

from .test_api_liste import BaseApiCalepinage, url_detail

LAYOUT = {'schema_version': 2, 'result': {'panels': 12, 'kwc': 8.64}}


def url_generer(pk):
    return f'{url_detail(pk)}generer-devis/'


class GenererDevisTest(BaseApiCalepinage):
    def setUp(self):
        super().setUp()
        self.client_lie = Client.objects.create(company=self.company,
                                                nom='Bâtiment Atlas 24')
        # ACAL922 — lead DIMENSIONNÉ (taille souhaitée) : aucune question.
        self.lead_lie = Lead.objects.create(company=self.company,
                                            nom='Toiture Anfa 24',
                                            taille_souhaitee_kwc=Decimal('5'))
        self.calepinage = Calepinage.objects.create(
            company=self.company, lead_id=self.lead_lie.pk,
            titre='Villa Anfa', roof_layout=LAYOUT, layout_hash='c' * 64)
        self.etranger = Calepinage.objects.create(
            company=self.autre, lead_id=3, titre='Chez la voisine')

    def _devis_neuf(self):
        return Devis.objects.create(
            company=self.company, client=self.client_lie, lead=self.lead_lie,
            reference='DEV-202609-2424')

    def test_creation_lie_le_devis_et_porte_la_meme_empreinte(self):
        devis = self._devis_neuf()
        with mock.patch('apps.ventes.services.validate_composition_for_layout',
                        return_value=[]), \
                mock.patch('apps.ventes.services.build_devis_from_layout',
                           return_value=devis) as construire:
            reponse = self.api.post(url_generer(self.calepinage.pk), {},
                                    format='json')
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.assertTrue(construire.called)
        appel = construire.call_args.kwargs
        self.assertEqual(appel['company'], self.company)
        self.assertEqual(appel['lead'].pk, self.lead_lie.pk)
        self.assertEqual(appel['user'], self.user)
        devis.refresh_from_db()
        self.calepinage.refresh_from_db()
        self.assertEqual(devis.layout_hash, self.calepinage.layout_hash)
        self.assertEqual(self.calepinage.devis_id, devis.pk)
        self.assertFalse(reponse.data['deduplique'])

    def test_second_appel_rend_le_meme_devis(self):
        devis = self._devis_neuf()
        devis.layout_hash = self.calepinage.layout_hash
        devis.save(update_fields=['layout_hash'])
        with mock.patch('apps.ventes.services.validate_composition_for_layout',
                        return_value=[]), \
                mock.patch('apps.ventes.services.build_devis_from_layout'
                           ) as construire:
            reponse = self.api.post(url_generer(self.calepinage.pk), {},
                                    format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertTrue(reponse.data['deduplique'])
        self.assertEqual(reponse.data['devis'], devis.pk)
        construire.assert_not_called()

    def test_acal1946_meme_cle_pendant_la_generation_ne_cree_pas_un_second_devis(self):
        """ACAL1946 — l'écran a perdu la réponse (délai du client dépassé) et
        renvoie la MÊME demande (même ``Idempotency-Key``) pendant que la
        première tourne encore : le second envoi ne construit rien (409 « en
        cours ») ; arrivé après coup, il rejoue la réponse de la première."""
        devis = self._devis_neuf()
        url = url_generer(self.calepinage.pk)
        renvois = []

        def construire_et_renvoyer(**_kwargs):
            if not renvois:  # le renvoi arrive PENDANT la construction
                renvois.append(self.api.post(url, {}, format='json',
                                             HTTP_IDEMPOTENCY_KEY='cle-acal1946'))
            return devis

        with mock.patch('apps.ventes.services.validate_composition_for_layout',
                        return_value=[]), \
                mock.patch('apps.ventes.services.build_devis_from_layout',
                           side_effect=construire_et_renvoyer) as construire:
            premier = self.api.post(url, {}, format='json',
                                    HTTP_IDEMPOTENCY_KEY='cle-acal1946')
            apres = self.api.post(url, {}, format='json',
                                  HTTP_IDEMPOTENCY_KEY='cle-acal1946')
        self.assertEqual(premier.status_code, 201, premier.data)
        self.assertEqual(construire.call_count, 1)
        self.assertEqual(renvois[0].status_code, 409, renvois[0].data)
        self.assertEqual(renvois[0].data.get('code'), 'idempotency_en_cours')
        self.assertEqual(apres.status_code, 201, apres.data)
        self.assertEqual(apres.data['devis'], premier.data['devis'])
        self.assertFalse(apres.data['deduplique'])

    def test_acal1239_pose_complete_non_simulee_ne_fige_pas_la_ville(self):
        """ACAL1239 — pose complète, simulation pas encore faite : le devis
        aurait figé la production de la ville (``base_de_production`` vide)
        que l'atelier contredit dès la pose simulée. La simulation part, la
        génération est refusée en clair (409, comme le devis automatique) ;
        une fois la pose simulée (« à jour »), le devis est créé."""
        from apps.ventes.services import MESSAGE_SIMULATION_EN_COURS

        lancer = 'apps.calepinage.services.simulation_auto.lancer_simulation_automatique'
        url, devis = url_generer(self.calepinage.pk), self._devis_neuf()
        with mock.patch(lancer, return_value={'etat': 'lancee', 'job_id': None, 'manquants': []}) as lancee, \
                mock.patch('apps.ventes.services.validate_composition_for_layout', return_value=[]), \
                mock.patch('apps.ventes.services.build_devis_from_layout', return_value=devis) as construire:
            refus = self.api.post(url, {}, format='json')
        self.assertEqual(refus.status_code, 409, refus.data)
        self.assertEqual(refus.data['code'], 'simulation_en_cours')
        self.assertEqual(refus.data['detail'], MESSAGE_SIMULATION_EN_COURS)
        self.assertEqual(lancee.call_args.kwargs['user'], self.user)
        construire.assert_not_called()
        self.calepinage.refresh_from_db()
        self.assertIsNone(self.calepinage.devis_id)
        with mock.patch(lancer, return_value={'etat': 'a_jour', 'job_id': None, 'manquants': []}), \
                mock.patch('apps.ventes.services.validate_composition_for_layout', return_value=[]), \
                mock.patch('apps.ventes.services.build_devis_from_layout', return_value=devis):
            cree = self.api.post(url, {}, format='json')
        self.assertEqual(cree.status_code, 201, cree.data)
        self.assertEqual(cree.data['devis'], devis.pk)

    def test_catalogue_invalide_remonte_le_refus_mot_pour_mot(self):
        motifs = ['Aucun panneau tarifé au catalogue.']
        with mock.patch('apps.ventes.services.validate_composition_for_layout',
                        return_value=motifs):
            reponse = self.api.post(url_generer(self.calepinage.pk), {},
                                    format='json')
        self.assertEqual(reponse.status_code, 409)
        self.assertEqual(reponse.data['detail'], motifs[0])
        self.assertEqual(reponse.data['errors'], motifs)

    def test_sans_conception_refuse_en_nommant_le_champ(self):
        nu = Calepinage.objects.create(
            company=self.company, lead_id=self.lead_lie.pk, titre='Nu')
        reponse = self.api.post(url_generer(nu.pk), {}, format='json')
        self.assertEqual(reponse.status_code, 409)
        self.assertIn('roof_layout', reponse.data)

    def test_autre_societe_introuvable(self):
        reponse = self.api.post(url_generer(self.etranger.pk), {},
                                format='json')
        self.assertEqual(reponse.status_code, 404)

    def test_sans_permission_d_ecriture_403(self):
        reponse = self.api_sans.post(url_generer(self.calepinage.pk), {},
                                     format='json')
        self.assertEqual(reponse.status_code, 403)
