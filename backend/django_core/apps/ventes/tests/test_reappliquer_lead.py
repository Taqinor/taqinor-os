"""QJR588 (contrat QJR505 ``devis_reappliquer_lead.json``) — la dérive
lead → devis se RÉSOUT : « reprendre les valeurs du lead »
(``reappliquer-lead``) ou « garder celles du devis » (``acquitter-derive``).
Brouillon et envoyé sur place (envoyé : statut inchangé, instantané, chatter
« corrigé après envoi ») ; accepté → 409 ``devis_fige`` (refus d'état, CI
#997 fuzz — 400 auparavant), rien d'écrit.
"""
import json
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.crm.models import Lead
from apps.ventes.models import (
    ConfigurationDevisSnapshot, Devis, DevisActivity, LigneDevis)
from apps.ventes.services import build_devis_auto
from apps.ventes.tests.test_auto_pipeline import (
    VILLE_ANCRE, make_company, seed_catalogue)

User = get_user_model()
CONTRAT = (Path(__file__).resolve().parent.parent / 'contract_samples'
           / 'devis_reappliquer_lead.json')


class TestReappliquerLead(TestCase):
    def setUp(self):
        self.contrat = json.loads(CONTRAT.read_text(encoding='utf-8'))
        self.company = make_company('qjr588-co')
        self.user = User.objects.create_user(
            username='qjr588_resp', password='x', role_legacy='responsable',
            company=self.company)
        seed_catalogue(self.company)
        self.lead = Lead.objects.create(
            company=self.company, nom='Derive', prenom='Lead',
            email='qjr588@example.com', ville=VILLE_ANCRE,
            facture_hiver=Decimal('900'))
        self.devis = build_devis_auto(
            lead=self.lead, user=self.user, company=self.company)
        # Une ligne au prix NÉGOCIÉ (verrou manuel) : jamais réécrite.
        self.negociee = LigneDevis.objects.create(
            devis=self.devis, designation='Prestation négociée',
            quantite=Decimal('1'), prix_unitaire=Decimal('777'),
            remise=Decimal('0'), prix_manuel=True, ordre=99)
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')

    def _url(self, suffixe):
        return f'/api/django/ventes/devis/{self.devis.id}/{suffixe}/'

    def _derive(self):
        r = self.api.get(f'/api/django/ventes/devis/{self.devis.id}/')
        self.assertEqual(r.status_code, 200, r.content)
        return r.data.get('lead_valeurs_modifiees') or []

    def _panneaux(self):
        from apps.ventes.offres_tailles import _compter_panneaux_du_devis
        return _compter_panneaux_du_devis(
            Devis.objects.get(pk=self.devis.pk))

    def _modifier_lead(self):
        self.lead.facture_hiver = Decimal('1500')
        self.lead.save(update_fields=['facture_hiver'])

    def test_reprendre_les_valeurs_du_lead(self):
        avant = self._panneaux()
        self._modifier_lead()
        self.assertEqual(self._derive(), ['facture_hiver'])
        r = self.api.post(self._url('reappliquer-lead'), {}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(set(r.data), set(self.contrat['exemple']))
        self.assertEqual(r.data['champs_repris'], ['facture_hiver'])
        self.assertEqual(r.data['devis']['lead_valeurs_modifiees'] or [], [])
        self.assertGreater(self._panneaux(), avant)
        self.negociee.refresh_from_db()
        self.assertEqual(self.negociee.prix_unitaire, Decimal('777'))
        self.assertTrue(self.negociee.prix_manuel)
        self.assertEqual(self._derive(), [])

    def test_envoye_corrige_sur_place(self):
        Devis.objects.filter(pk=self.devis.pk).update(
            statut=Devis.Statut.ENVOYE)
        self._modifier_lead()
        instantanes = ConfigurationDevisSnapshot.objects.filter(
            devis=self.devis).count()
        r = self.api.post(self._url('reappliquer-lead'), {}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.devis.refresh_from_db()
        self.assertEqual(self.devis.statut, Devis.Statut.ENVOYE)
        self.assertTrue(r.data['corrige_apres_envoi'])
        self.assertGreater(ConfigurationDevisSnapshot.objects.filter(
            devis=self.devis).count(), instantanes)
        self.assertTrue(DevisActivity.objects.filter(
            devis=self.devis, field='correction_apres_envoi').exists())

    def test_accepte_409_rien_ecrit(self):
        Devis.objects.filter(pk=self.devis.pk).update(
            statut=Devis.Statut.ACCEPTE)
        self._modifier_lead()
        lignes = list(LigneDevis.objects.filter(devis=self.devis)
                      .values_list('id', 'quantite'))
        for suffixe in ('reappliquer-lead', 'acquitter-derive'):
            r = self.api.post(self._url(suffixe), {}, format='json')
            self.assertEqual(r.status_code, 409, r.content)
            self.assertEqual(r.json(), self.contrat['exemple_409'])
        self.assertEqual(list(LigneDevis.objects.filter(devis=self.devis)
                              .values_list('id', 'quantite')), lignes)

    def test_lead_inchange_aucune_trace_de_passe_outre(self):
        """C-APOD-008 — accepté, lead inchangé : les deux gestes du Directeur
        répondent 200 sans rien tracer ; une vraie dérive se trace."""
        from apps.ventes.tests.test_ydocf2_devis_freeze import (
            ENTETE_PASSE_OUTRE, make_directeur, traces_passe_outre)
        self.api.force_authenticate(make_directeur(self.company, 'qjr588_dir'))
        for suffixe in ('reappliquer-lead', 'acquitter-derive'):
            with self.subTest(suffixe=suffixe):
                Devis.objects.filter(pk=self.devis.pk).update(
                    statut=Devis.Statut.ENVOYE)
                r = self.api.post(self._url(suffixe), {}, format='json')
                self.assertEqual(r.status_code, 200, r.content)
                Devis.objects.filter(pk=self.devis.pk).update(
                    statut=Devis.Statut.ACCEPTE)
                avant = traces_passe_outre(self.devis.pk)
                r = self.api.post(self._url(suffixe), {}, format='json',
                                  **ENTETE_PASSE_OUTRE)
                self.assertEqual(r.status_code, 200, r.content)
                self.assertEqual(traces_passe_outre(self.devis.pk), avant)
                self.lead.facture_hiver += Decimal('600')
                self.lead.save(update_fields=['facture_hiver'])
                r = self.api.post(self._url(suffixe), {}, format='json',
                                  **ENTETE_PASSE_OUTRE)
                self.assertEqual(r.status_code, 200, r.content)
                self.assertEqual(traces_passe_outre(self.devis.pk),
                                 (avant[0] + 1, avant[1] + 1))

    def test_garder_les_valeurs_du_devis(self):
        self._modifier_lead()
        lignes = list(LigneDevis.objects.filter(devis=self.devis)
                      .order_by('id')
                      .values_list('id', 'quantite', 'prix_unitaire'))
        r = self.api.post(self._url('acquitter-derive'), {}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.data['champs_repris'], [])
        self.assertFalse(r.data['corrige_apres_envoi'])
        self.assertEqual(self._derive(), [])
        self.assertEqual(list(LigneDevis.objects.filter(devis=self.devis)
                              .order_by('id')
                              .values_list('id', 'quantite', 'prix_unitaire')),
                         lignes)

    def test_autre_societe_404(self):
        autre = make_company('qjr588-autre')
        intrus = User.objects.create_user(
            username='qjr588_intrus', password='x', role_legacy='responsable',
            company=autre)
        api = APIClient()
        api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(intrus)}')
        r = api.post(self._url('reappliquer-lead'), {}, format='json')
        self.assertEqual(r.status_code, 404, r.content)

    def test_ttc_baisse_echeancier_rebase_ou_409(self):
        """AGNR77 (C-AGNR-VER5-063) — « Reprendre les valeurs du lead » qui
        BAISSE le TTC re-base l'échéancier stocké par LA règle d'AGNR49 ou
        répond 409 ``{detail, echeancier}`` sans rien écrire ; tout en % :
        inchangé. Mutant : ôter l'appel ⇒ 200 et acompte au-delà du total."""
        from apps.ventes.domain.modifiabilite import ttc_du_devis
        from apps.ventes.utils.echeancier import UNITE_MONTANT

        def _ech(acompte):
            return [
                {'libelle': 'Commande', 'type': 'acompte', 'unite': 'montant',
                 'pct_or_montant': acompte},
                {'libelle': 'Livraison', 'unite': 'pct', 'pct_or_montant': 40},
                {'libelle': 'Réception', 'unite': 'pct', 'pct_or_montant': 10}]

        def _lignes():
            return list(LigneDevis.objects.filter(devis=self.devis).order_by('id')
                        .values_list('id', 'quantite', 'prix_unitaire'))
        self._modifier_lead()  # repris à 1 500
        r = self.api.post(self._url('reappliquer-lead'), {}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        trop = _ech(float(ttc_du_devis(self.devis)))  # acompte = TTC courant
        Devis.objects.filter(pk=self.devis.pk).update(echeancier=trop)
        self.lead.facture_hiver = Decimal('900')
        self.lead.save(update_fields=['facture_hiver'])
        lignes, panneaux = _lignes(), self._panneaux()
        r = self.api.post(self._url('reappliquer-lead'), {}, format='json')
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn('detail', r.data)
        self.assertIn('echeancier', r.data)
        # CLAUSE PERSISTANCE — relu en base : rien d'écrit.
        self.assertEqual((_lignes(), self._panneaux()), (lignes, panneaux))
        self.assertEqual(Devis.objects.get(pk=self.devis.pk).echeancier, trop)
        # Acompte 1 000 MAD : 200, dernière tranche = reste au nouveau TTC.
        Devis.objects.filter(pk=self.devis.pk).update(echeancier=_ech(1000))
        r = self.api.post(self._url('reappliquer-lead'), {}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertLess(self._panneaux(), panneaux)
        ttc = ttc_du_devis(self.devis)
        reste = ttc - Decimal('1000') - (ttc * 40 / 100).quantize(Decimal('0.01'), ROUND_HALF_UP)
        relu = Devis.objects.get(pk=self.devis.pk).echeancier
        self.assertEqual(relu[-1]['unite'], UNITE_MONTANT)
        self.assertEqual(Decimal(str(relu[-1]['pct_or_montant'])), reste)
        self.assertEqual(relu[:-1], _ech(1000)[:-1])
        # Tout en % : inchangé.
        tout_pct = [{'libelle': 'A', 'type': 'acompte', 'unite': 'pct',
                     'pct_or_montant': 30},
                    {'libelle': 'S', 'type': 'solde', 'unite': 'pct',
                     'pct_or_montant': 70}]
        Devis.objects.filter(pk=self.devis.pk).update(echeancier=tout_pct)
        self._modifier_lead()
        r = self.api.post(self._url('reappliquer-lead'), {}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(Devis.objects.get(pk=self.devis.pk).echeancier, tout_pct)


class ACAL1228CiReprisRelu(TestCase):
    """ACAL1228 (réel, avec base) — un brouillon C&I dont ``etude_params.rythme`` dit 1x8, 8-17
    reprend les horaires 3x8, 8 h → 23 h du lead au POST ``reappliquer-lead``."""

    def setUp(self):
        from apps.crm.models import Client
        self.company = make_company('acal1228-co')
        self.user = User.objects.create_user(
            username='acal1228_resp', password='x', role_legacy='responsable', company=self.company)
        self.lead = Lead.objects.create(
            company=self.company, nom='Hotel', prenom='Lead', email='acal1228@example.com',
            ville='Casablanca', type_installation='commercial', categorie_commerciale='bureau',
            facture_hiver=Decimal('5000'), regime_equipes='1x8', heure_debut=8, heure_fin=17)
        client = Client.objects.create(company=self.company, nom='Client 1228')
        self.devis = Devis.objects.create(
            company=self.company, lead=self.lead, client=client, reference='DEV-ACAL1228',
            mode_installation='commercial', statut=Devis.Statut.BROUILLON,
            etude_params={'rythme': {'equipes': '1x8', 'plages': {'ouvre': [[8, 17]]},
                                     'categorie_commerciale': 'bureau'}})
        self.api = APIClient()
        self.api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')

    def _poster(self):
        r = self.api.post(f'/api/django/ventes/devis/{self.devis.id}/reappliquer-lead/', {}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        return r

    def _equipes_plages(self):
        from apps.ventes.domain import etude_ci
        devis = Devis.objects.get(pk=self.devis.pk)
        res = etude_ci.resoudre_entrees({}, devis=devis, lead=Lead.objects.get(pk=self.lead.pk))
        return res.valeur('equipes'), res.valeur('plages'), devis.etude_params

    def test_acal1228_le_lead_3x8_reprend_et_relire_donne_le_meme_rythme(self):
        """ACAL1228 — lead 3x8 8-23 : la phrase de taille est dite, le devis relu porte le rythme du lead."""
        from apps.ventes.domain.pipeline import PHRASE_TAILLE_CI
        self.lead.regime_equipes, self.lead.heure_fin = '3x8', 23
        self.lead.save(update_fields=['regime_equipes', 'heure_fin'])
        r = self._poster()
        self.assertIn(PHRASE_TAILLE_CI, r.json()['avertissements'])
        equipes, plages, params = self._equipes_plages()
        self.assertEqual(equipes, '3x8')
        self.assertEqual(plages, {'ouvre': [[8, 23]]})
        self.assertNotEqual((params.get('rythme') or {}).get('equipes'), '1x8')
        self._poster()
        relu = self._equipes_plages()
        self.assertEqual(relu[:2], (equipes, plages))
        self.assertEqual(relu[2].get('rythme'), params.get('rythme'))

    def test_acal1228_un_ci_envoye_garde_ses_horaires_et_son_statut(self):
        """ACAL1228 — C&I ENVOYÉ (réel, avec base) : statut et horaires du devis inchangés,
        phrase de taille dite ; « corrigé après envoi » n'est annoncé qu'avec sa trace."""
        from apps.ventes.domain.pipeline import PHRASE_TAILLE_CI
        Devis.objects.filter(pk=self.devis.pk).update(statut=Devis.Statut.ENVOYE)
        self.lead.regime_equipes, self.lead.heure_fin = '3x8', 23
        self.lead.save(update_fields=['regime_equipes', 'heure_fin'])
        r = self._poster()
        devis = Devis.objects.get(pk=self.devis.pk)
        self.assertEqual(devis.statut, Devis.Statut.ENVOYE)
        self.assertEqual(devis.etude_params['rythme'], {
            'equipes': '1x8', 'plages': {'ouvre': [[8, 17]]}, 'categorie_commerciale': 'bureau'})
        self.assertIn(PHRASE_TAILLE_CI, r.json()['avertissements'])
        self.assertEqual(r.json()['corrige_apres_envoi'], DevisActivity.objects.filter(
            devis=devis, field='correction_apres_envoi').exists())


class ACAL1228CiHorairesReprisPhraseDeTaille(SimpleTestCase):
    """ACAL1228 — C&I : horaires repris, phrase de taille. La copie « devis » de
    ``etude_params.rythme`` (1x8, 8-17) passait devant le lead (3x8, 8 h → 23 h) au
    rafraîchissement ; la taille, non réconciliée en C&I, n'était pas dite."""

    LEAD = {'entrees': [{'chemin': 'rythme.equipes', 'valeur': '3x8'},
                        {'chemin': 'rythme.plages', 'valeur': {'ouvre': [[8, 23]]}},
                        {'chemin': 'tension', 'valeur': ''}]}
    PHRASE = ("Taille non recalculée : la taille d'un devis C&I suit ses lignes ; "
              'appliquez une taille pour la recalculer')

    def _devis(self, statut='brouillon'):
        from types import SimpleNamespace
        return SimpleNamespace(
            mode_installation='commercial', statut=statut, company=None, refresh_from_db=lambda: None,
            etude_params={'tension': 'BT', 'rythme': {
                'equipes': '1x8', 'plages': {'ouvre': [[8, 17]]}, 'categorie_commerciale': 'bureau'}})

    def _reappliquer(self, devis):
        """``(réponse, etude_params vus par le rafraîchissement)``."""
        from contextlib import ExitStack
        from unittest import mock

        from apps.ventes.domain import pipeline

        vus = []

        def ecrire(d, proprietaire=None, **cles):
            d.etude_params = {k: v for k, v in dict(d.etude_params, **cles).items() if v is not None}
        with ExitStack() as pile:
            for cible, valeur in (('apps.crm.selectors.lead_du_devis', object()),
                                  ('apps.crm.selectors.entrees_ci_du_lead', self.LEAD),
                                  ('apps.ventes.domain.modifiabilite.debut_de_geste_devis', None),
                                  ('apps.ventes.domain.modifiabilite.ttc_du_devis', Decimal('0')),
                                  ('apps.ventes.domain.modifiabilite.rebaser_echeancier_ou_409', None),
                                  ('apps.ventes.domain.pipeline.restamper_provenance', None)):
                pile.enter_context(mock.patch(cible, return_value=valeur))
            pile.enter_context(mock.patch.object(pipeline, 'transaction'))
            pile.enter_context(mock.patch.object(pipeline, 'ecrire_etude', side_effect=ecrire))
            pile.enter_context(mock.patch.object(
                pipeline, 'appliquer', side_effect=lambda d, _i: vus.append(json.loads(json.dumps(d.etude_params)))))
            return pipeline.reappliquer_lead(devis), vus[-1]

    def test_le_lead_gagne_sur_les_horaires_et_la_phrase_est_dite(self):
        reponse, vu = self._reappliquer(self._devis())
        self.assertEqual(vu['rythme'], {'categorie_commerciale': 'bureau'})  # le lead pose 3x8, 8 → 23
        self.assertEqual(vu['tension'], 'BT')  # le lead ne dit rien : la copie reste
        self.assertEqual(reponse['avertissements'], [self.PHRASE])

    def test_reappliquer_deux_fois_identique(self):
        devis = self._devis()
        premier = self._reappliquer(devis)
        self.assertEqual(self._reappliquer(devis), premier)

    def test_un_envoye_garde_ses_entrees(self):
        reponse, vu = self._reappliquer(self._devis(statut='envoye'))
        self.assertEqual(vu, self._devis().etude_params)
        self.assertEqual(reponse['avertissements'], [self.PHRASE])
