"""Décision fondateur (Reda, 08/10/2026) — un lead qui SORT de « Signé » par
une action utilisateur dés-accepte son devis.

Le bug d'origine : glisser un lead « Signé » vers une autre colonne ne
changeait que ``Lead.stage`` ; le devis restait « accepté », et le ramener en
« Signé » rouvrait le SigneDialog dont l'acceptation tombait en 409 (« Ce
devis est déjà accepté. ») — pas de célébration.

Ce que ces tests prouvent, de bout en bout par l'API :

* sortie de « Signé » (PATCH unitaire) → devis « envoyé », tampons effacés,
  chantier auto-créé annulé, commission revenue « Approuvé », notes de
  chatter, événement ``devis_acceptation_annulee`` émis, preuve de signature
  conservée ;
* une facture émise BLOQUE : 409 nommant la facture, rien d'écrit ;
* ré-acceptation : plus de 409, le lead revient « Signé », UN seul chantier,
  actif ;
* en masse (``set_stage`` → Froid) : le lead bloqué est sauté avec la raison,
  l'autre passe ;
* multi-tenant : un autre tenant ne voit ni ne dés-accepte rien ;
* un lead « Signé » SANS devis accepté sort exactement comme avant.

Clés d'étape : ``apps.crm.stages`` (miroir de STAGES.py, règle #2).

Run :
    docker compose exec django_core python manage.py test \
        apps.crm.tests_sortie_signe_desaccepte -v 2
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

import apps.crm.stages as stages
from apps.crm.models import (
    Apporteur, Client, DealEnregistre, Lead, LeadActivity,
)
from apps.installations.models import Installation
from apps.ventes.models import (
    Devis, DevisActivity, DevisSignature, Facture,
)
from authentication.models import Company
from core.events import devis_acceptation_annulee

User = get_user_model()
MONTH = timezone.now().strftime('%Y%m')


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


class SortieSigneBase(TestCase):
    def setUp(self):
        self.company, _ = Company.objects.get_or_create(
            slug='sortie-signe-co', defaults={'nom': 'Sortie Signé Co'})
        self.user = User.objects.create_user(
            username='sortie_signe_resp', password='x',
            role_legacy='responsable', company=self.company)
        self.api = auth(self.user)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Client', prenom='Signé',
            email='signe@example.com', telephone='+212600000077')
        self._num = 0

    def _lead_et_devis(self, company=None, client_obj=None):
        company = company or self.company
        self._num += 1
        lead = Lead.objects.create(
            company=company, nom=f'Lead {self._num}',
            stage=stages.FOLLOW_UP)
        devis = Devis.objects.create(
            company=company, reference=f'DEV-{MONTH}-{8800 + self._num}',
            client=client_obj or self.client_obj, lead=lead,
            statut=Devis.Statut.ENVOYE, date_envoi=timezone.now(),
            taux_tva=Decimal('20'))
        return lead, devis

    def _accepter(self, devis, api=None):
        r = (api or self.api).post(
            f'/api/django/ventes/devis/{devis.id}/accepter/',
            {'nom': 'M. Client'}, format='json')
        self.assertEqual(r.status_code, 200, getattr(r, 'data', r))
        devis.refresh_from_db()
        return r

    def _patch_stage(self, lead, cible, api=None):
        return (api or self.api).patch(
            f'/api/django/crm/leads/{lead.id}/',
            {'stage': cible, 'confirme_recul': True,
             **({'parc_raison': 'doublon'} if cible == stages.COLD else {})},
            format='json')


class TestSortieSigneUnitaire(SortieSigneBase):
    def test_sortie_desaccepte_et_defait_l_aval(self):
        lead, devis = self._lead_et_devis()
        apporteur = Apporteur.objects.create(
            company=self.company, nom='Apporteur', taux_commission_pct=5)
        deal = DealEnregistre.objects.create(
            company=self.company, apporteur=apporteur, lead=lead,
            statut=DealEnregistre.Statut.APPROUVE)
        self._accepter(devis)
        lead.refresh_from_db()
        self.assertEqual(lead.stage, stages.SIGNED)
        # NTCRM22 pose À_PAYER + montant à l'acceptation ; on le fige ici
        # (le calcul lui-même est couvert par test_qjr_commission_apporteur).
        DealEnregistre.objects.filter(pk=deal.pk).update(
            statut=DealEnregistre.Statut.A_PAYER,
            montant_commission_du=Decimal('100'))
        chantier = Installation.objects.get(devis=devis)
        self.assertFalse(chantier.annule)
        signatures = DevisSignature.objects.filter(devis=devis).count()

        recus = []

        def _capte(sender, devis, **kwargs):
            recus.append((devis.pk, kwargs.get('option_acceptee')))
        devis_acceptation_annulee.connect(_capte, dispatch_uid='t_capte')
        try:
            r = self._patch_stage(lead, stages.FOLLOW_UP)
        finally:
            devis_acceptation_annulee.disconnect(dispatch_uid='t_capte')
        self.assertEqual(r.status_code, 200, r.data)

        lead.refresh_from_db()
        devis.refresh_from_db()
        chantier.refresh_from_db()
        deal.refresh_from_db()
        self.assertEqual(lead.stage, stages.FOLLOW_UP)
        self.assertEqual(devis.statut, Devis.Statut.ENVOYE)
        self.assertIsNone(devis.date_acceptation)
        self.assertEqual(devis.accepte_par_nom, '')
        self.assertEqual(devis.option_acceptee, '')
        self.assertTrue(chantier.annule)
        self.assertEqual(deal.statut, DealEnregistre.Statut.APPROUVE)
        self.assertIsNone(deal.montant_commission_du)
        self.assertEqual([pk for pk, _ in recus], [devis.pk])
        # La preuve de signature n'est jamais supprimée.
        self.assertEqual(
            DevisSignature.objects.filter(devis=devis).count(), signatures)
        self.assertTrue(DevisActivity.objects.filter(
            devis=devis, body__contains='Acceptation annulée').exists())
        self.assertTrue(LeadActivity.objects.filter(
            lead=lead, kind=LeadActivity.Kind.NOTE,
            body__contains=f'Acceptation du devis {devis.reference} annulée',
        ).exists())

    def test_facture_emise_bloque_409_rien_ecrit(self):
        lead, devis = self._lead_et_devis()
        self._accepter(devis)
        facture = Facture.objects.create(
            company=self.company, reference=f'FAC-{MONTH}-8801',
            devis=devis, client=self.client_obj,
            statut=Facture.Statut.EMISE, type_facture='acompte',
            montant_ht=Decimal('1000'), montant_tva=Decimal('200'),
            montant_ttc=Decimal('1200'), created_by=self.user)
        r = self._patch_stage(lead, stages.FOLLOW_UP)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn(facture.reference, r.data['detail'])
        self.assertIn('Impossible de sortir ce lead', r.data['detail'])
        lead.refresh_from_db()
        devis.refresh_from_db()
        self.assertEqual(lead.stage, stages.SIGNED)
        self.assertEqual(devis.statut, Devis.Statut.ACCEPTE)
        self.assertIsNotNone(devis.date_acceptation)
        self.assertFalse(Installation.objects.get(devis=devis).annule)
        self.assertFalse(DevisActivity.objects.filter(
            devis=devis, body__contains='Acceptation annulée').exists())

    def test_chantier_planifie_bloque(self):
        lead, devis = self._lead_et_devis()
        self._accepter(devis)
        chantier = Installation.objects.get(devis=devis)
        Installation.objects.filter(pk=chantier.pk).update(
            statut=Installation.Statut.PLANIFIE)
        r = self._patch_stage(lead, stages.FOLLOW_UP)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn(chantier.reference, r.data['detail'])
        devis.refresh_from_db()
        self.assertEqual(devis.statut, Devis.Statut.ACCEPTE)

    def test_reacceptation_apres_sortie_sans_409_un_seul_chantier(self):
        lead, devis = self._lead_et_devis()
        self._accepter(devis)
        r = self._patch_stage(lead, stages.FOLLOW_UP)
        self.assertEqual(r.status_code, 200, r.data)
        # Le SigneDialog rappelle « accepter » : plus de 409.
        self._accepter(devis)
        lead.refresh_from_db()
        self.assertEqual(devis.statut, Devis.Statut.ACCEPTE)
        self.assertEqual(lead.stage, stages.SIGNED)
        chantiers = Installation.objects.filter(devis=devis)
        self.assertEqual(chantiers.count(), 1)
        self.assertFalse(chantiers.get().annule)

    def test_archiver_un_signe_facture_refuse_409_rien_ecrit(self):
        """ASUP48 (D-ASUP-6 = refuser) — archiver un lead signé dont le devis
        accepté porte une facture émise : 409 nommé, rien d'écrit ; un signé
        sans suite s'archive comme avant."""
        from apps.crm.portee_selectors import est_lead_signe
        lead, devis = self._lead_et_devis()
        self._accepter(devis)
        facture = Facture.objects.create(
            company=self.company, reference=f'FAC-{MONTH}-8803',
            devis=devis, client=self.client_obj,
            statut=Facture.Statut.EMISE, type_facture='acompte',
            montant_ht=Decimal('1000'), montant_tva=Decimal('200'),
            montant_ttc=Decimal('1200'), created_by=self.user)
        notes = LeadActivity.objects.filter(lead=lead).count()
        r = self.api.post(f'/api/django/crm/leads/{lead.id}/archiver/', {},
                          format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn("Impossible d'archiver ce lead signé", r.data['detail'])
        self.assertIn(facture.reference, r.data['detail'])
        lead.refresh_from_db()
        self.assertFalse(lead.is_archived)
        self.assertTrue(est_lead_signe(lead))
        self.assertEqual(LeadActivity.objects.filter(lead=lead).count(), notes)
        libre, devis_libre = self._lead_et_devis()
        self._accepter(devis_libre)
        r = self.api.post(f'/api/django/crm/leads/{libre.id}/archiver/', {},
                          format='json')
        self.assertEqual(r.status_code, 200, r.data)
        libre.refresh_from_db()
        self.assertTrue(libre.is_archived)

    def test_v2_signee_desacceptee_la_v1_remplacee_ne_reste_pas_acceptee(self):
        """L5F-295 — V1 acceptée, révisée, V2 signée : sortir de « Signé »
        défait les DEUX acceptations. La V1 restait « accepté » : le lead
        affichait son montant sans aucune vente en vigueur."""
        from apps.ventes.domain.revision import reviser_devis
        from apps.ventes.selectors import devis_signes_en_vigueur

        lead, v1 = self._lead_et_devis()
        self._accepter(v1)
        v2 = reviser_devis(v1, user=self.user)
        Devis.objects.filter(pk=v2.pk).update(
            statut=Devis.Statut.ENVOYE, date_envoi=timezone.now())
        self._accepter(v2)
        self.assertEqual(DevisSignature.objects.filter(devis=v2).count(), 1)

        r = self._patch_stage(lead, stages.FOLLOW_UP)
        self.assertEqual(r.status_code, 200, r.data)
        v1.refresh_from_db()
        v2.refresh_from_db()
        self.assertEqual((v1.statut, v2.statut), ('envoye', 'envoye'))
        self.assertEqual((v1.is_active, v1.superseded_by_id), (False, v2.pk))
        self.assertFalse(devis_signes_en_vigueur(
            self.company, lead_ids=[lead.pk]).exists())
        fiche = self.api.get(f'/api/django/crm/leads/{lead.id}/').data
        self.assertEqual([d['id'] for d in fiche['devis'] if d['retenu']],
                         [v2.pk])

    def test_v2_signee_desacceptee_la_variante_refusee_par_la_v1_revient(self):
        """L5F-295 — la variante refusée PAR la signature de la V1, un autre
        jour que la V2, revient avec elle (règle d'``annuler_acceptation``) ;
        une variante refusée par le client reste refusée."""
        import datetime

        from apps.ventes.domain.revision import reviser_devis

        lead, v1 = self._lead_et_devis()
        commun = {'company': self.company, 'client': v1.client, 'lead': lead,
                  'version_parent': v1, 'date_envoi': timezone.now()}
        ecartee = Devis.objects.create(
            reference='DEV-L5F295-A', statut=Devis.Statut.ENVOYE, **commun)
        refusee = Devis.objects.create(
            reference='DEV-L5F295-B', statut=Devis.Statut.REFUSE,
            motif_refus='Trop cher', date_refus=timezone.localdate(), **commun)
        self._accepter(v1)
        v2 = reviser_devis(v1, user=self.user)
        ecartee.refresh_from_db()
        self.assertEqual(ecartee.statut, Devis.Statut.REFUSE)
        veille = timezone.localdate() - datetime.timedelta(days=5)
        Devis.objects.filter(pk=v1.pk).update(date_acceptation=veille)
        Devis.objects.filter(pk=ecartee.pk).update(date_refus=veille)
        Devis.objects.filter(pk=v2.pk).update(
            statut=Devis.Statut.ENVOYE, date_envoi=timezone.now())
        self._accepter(v2)

        r = self._patch_stage(lead, stages.FOLLOW_UP)
        self.assertEqual(r.status_code, 200, r.data)
        statuts = dict(Devis.objects.filter(lead=lead)
                       .values_list('reference', 'statut'))
        self.assertEqual(statuts, {
            v1.reference: 'envoye', v2.reference: 'envoye',
            ecartee.reference: 'envoye', refusee.reference: 'refuse'})

    def test_lead_signe_sans_devis_accepte_inchange(self):
        lead = Lead.objects.create(
            company=self.company, nom='Signé à la main', stage=stages.SIGNED)
        r = self._patch_stage(lead, stages.FOLLOW_UP)
        self.assertEqual(r.status_code, 200, r.data)
        lead.refresh_from_db()
        self.assertEqual(lead.stage, stages.FOLLOW_UP)


class TestSigneVersFroidRefuse(SortieSigneBase):
    """Demande 1 du suivi — depuis la fiche, Signé → Froid est refusé : le devis
    reste accepté, le chantier debout, l'étape inchangée."""

    def test_la_fiche_refuse_sans_rien_ecrire(self):
        from apps.crm.fiche_funnel import REFUS_FROID_FICHE_SIGNEE

        lead, devis = self._lead_et_devis()
        self._accepter(devis)
        r = self._patch_stage(lead, stages.COLD)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['stage'], [REFUS_FROID_FICHE_SIGNEE])
        lead.refresh_from_db()
        devis.refresh_from_db()
        self.assertEqual((lead.stage, lead.parc_raison, devis.statut),
                         (stages.SIGNED, None, Devis.Statut.ACCEPTE))
        self.assertFalse(Installation.objects.get(devis=devis).annule)

    def test_le_chemin_en_deux_temps_reste_ouvert(self):
        lead, devis = self._lead_et_devis()
        self._accepter(devis)
        for cible in (stages.FOLLOW_UP, stages.COLD):
            r = self._patch_stage(lead, cible)
            self.assertEqual(r.status_code, 200, r.data)
        lead.refresh_from_db()
        self.assertEqual(lead.stage, stages.COLD)


class TestSortieSigneMasse(SortieSigneBase):
    def test_set_stage_masse_saute_le_lead_bloque(self):
        lead_ok, devis_ok = self._lead_et_devis()
        lead_ko, devis_ko = self._lead_et_devis()
        self._accepter(devis_ok)
        self._accepter(devis_ko)
        Facture.objects.create(
            company=self.company, reference=f'FAC-{MONTH}-8802',
            devis=devis_ko, client=self.client_obj,
            statut=Facture.Statut.EMISE, type_facture='acompte',
            montant_ht=Decimal('1000'), montant_tva=Decimal('200'),
            montant_ttc=Decimal('1200'), created_by=self.user)
        # CADV22/CADV73 — le Froid en lot exige sa raison et une touche tracée.
        for lead in (lead_ok, lead_ko):
            LeadActivity.objects.create(
                company=self.company, lead=lead, user=self.user,
                kind=LeadActivity.Kind.APPEL, body='Appel.')
        r = self.api.post('/api/django/crm/leads/bulk/', {
            'action': 'set_stage', 'ids': [lead_ok.id, lead_ko.id],
            'stage': stages.COLD, 'parc_raison': 'budget'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['updated'], 1)
        sautes = {s['id']: s['reason'] for s in r.data['skipped']}
        self.assertIn(lead_ko.id, sautes)
        self.assertIn('FAC-', sautes[lead_ko.id])
        lead_ok.refresh_from_db()
        lead_ko.refresh_from_db()
        devis_ok.refresh_from_db()
        devis_ko.refresh_from_db()
        self.assertEqual(lead_ok.stage, stages.COLD)
        self.assertEqual(devis_ok.statut, Devis.Statut.ENVOYE)
        self.assertTrue(Installation.objects.get(devis=devis_ok).annule)
        self.assertEqual(lead_ko.stage, stages.SIGNED)
        self.assertEqual(devis_ko.statut, Devis.Statut.ACCEPTE)
        self.assertFalse(Installation.objects.get(devis=devis_ko).annule)

    def test_archive_masse_saute_le_signe_bloque(self):
        """ASUP48 — l'archivage en masse saute le signé à suite réelle avec
        la raison ; l'autre est archivé."""
        lead_ok, devis_ok = self._lead_et_devis()
        lead_ko, devis_ko = self._lead_et_devis()
        self._accepter(devis_ok)
        self._accepter(devis_ko)
        Facture.objects.create(
            company=self.company, reference=f'FAC-{MONTH}-8804',
            devis=devis_ko, client=self.client_obj,
            statut=Facture.Statut.EMISE, type_facture='acompte',
            montant_ht=Decimal('1000'), montant_tva=Decimal('200'),
            montant_ttc=Decimal('1200'), created_by=self.user)
        r = self.api.post('/api/django/crm/leads/bulk/', {
            'action': 'archive', 'ids': [lead_ok.id, lead_ko.id]},
            format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['updated'], 1)
        sautes = {s['id']: s['reason'] for s in r.data['skipped']}
        self.assertIn("Impossible d'archiver", sautes[lead_ko.id])
        self.assertIn('FAC-', sautes[lead_ko.id])
        lead_ok.refresh_from_db()
        lead_ko.refresh_from_db()
        self.assertTrue(lead_ok.is_archived)
        self.assertFalse(lead_ko.is_archived)


class TestSortieSigneApiPublique(SortieSigneBase):
    def test_api_publique_desaccepte_ou_409(self):
        """APUB11 — l'API publique qui sort un lead de « Signé » dés-accepte
        son devis (règle du 08/10, comme l'écran) ; une facture émise rend
        409 nommant la facture, rien d'écrit — service, PATCH public et
        import upsert."""
        from core.conflit_etat import ConflitEtat

        from apps.crm.fiche_api_publique import update_lead_from_public_api
        from apps.publicapi import bulk
        from apps.publicapi.models import ApiKey
        from apps.publicapi.portees import SCOPE_WRITE_LEADS

        froid = {'stage': stages.COLD, 'parc_raison': 'doublon'}

        def bloque(lead, devis, n):
            Facture.objects.create(
                company=self.company, reference=f'FAC-{MONTH}-88{n}',
                devis=devis, client=self.client_obj,
                statut=Facture.Statut.EMISE, type_facture='acompte',
                montant_ht=Decimal('1000'), montant_tva=Decimal('200'),
                montant_ttc=Decimal('1200'), created_by=self.user)
            return f'FAC-{MONTH}-88{n}'

        def inchange(lead, devis):
            lead.refresh_from_db()
            devis.refresh_from_db()
            self.assertEqual(lead.stage, stages.SIGNED)
            self.assertEqual(devis.statut, Devis.Statut.ACCEPTE)

        # 1. Service : sans suite → devis « envoyé », événement émis.
        lead, devis = self._lead_et_devis()
        self._accepter(devis)
        recus = []
        devis_acceptation_annulee.connect(
            lambda sender, devis, **kw: recus.append(devis.pk),
            dispatch_uid='t_apub11', weak=False)
        try:
            update_lead_from_public_api(
                company=self.company, lead_id=lead.pk, fields=froid)
        finally:
            devis_acceptation_annulee.disconnect(dispatch_uid='t_apub11')
        lead.refresh_from_db()
        devis.refresh_from_db()
        self.assertEqual(lead.stage, stages.COLD)
        self.assertEqual(devis.statut, Devis.Statut.ENVOYE)
        self.assertEqual(recus, [devis.pk])

        # 2. Service : facture émise → 409 nommant la facture, rien d'écrit.
        lead, devis = self._lead_et_devis()
        self._accepter(devis)
        ref = bloque(lead, devis, 11)
        with self.assertRaises(ConflitEtat) as ctx:
            update_lead_from_public_api(
                company=self.company, lead_id=lead.pk, fields=froid)
        self.assertIn(ref, str(ctx.exception.detail['detail']))
        inchange(lead, devis)

        # 3. PATCH public : même 409 ; l'enveloppe publique (Stripe-like,
        #    ``publicapi.errors``) porte le message dans ``error.message``.
        _, brute = ApiKey.issue(
            company=self.company, label='apub11', scopes=[SCOPE_WRITE_LEADS])
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION=f'Api-Key {brute}')
        r = api.patch(f'/api/public/v1/leads-write/{lead.pk}/', froid,
                      format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn(ref, r.data['error']['message'])
        inchange(lead, devis)

        # 4. Import upsert : la ligne bloquée est en erreur au même message,
        #    la suivante passe.
        lead_ok, devis_ok = self._lead_et_devis()
        for un_lead, email in ((lead, 'bloque@example.com'),
                               (lead_ok, 'libre@example.com')):
            un_lead.refresh_from_db()
            un_lead.email = email  # save() recalcule ``email_normalise`` (dédup)
            un_lead.save()
        self._accepter(devis_ok)
        with self.assertRaises(ConflitEtat) as ctx:
            bulk._process_lead_row(self.company, 'upsert', 'email',
                                   {'email': 'bloque@example.com', **froid})
        self.assertIn(ref, str(ctx.exception))
        inchange(lead, devis)
        bulk._process_lead_row(self.company, 'upsert', 'email',
                               {'email': 'libre@example.com', **froid})
        lead_ok.refresh_from_db()
        devis_ok.refresh_from_db()
        self.assertEqual(lead_ok.stage, stages.COLD)
        self.assertEqual(devis_ok.statut, Devis.Statut.ENVOYE)


class TestSortieSigneMultiTenant(SortieSigneBase):
    def test_autre_tenant_ne_desaccepte_rien(self):
        lead, devis = self._lead_et_devis()
        self._accepter(devis)
        autre, _ = Company.objects.get_or_create(
            slug='sortie-signe-autre', defaults={'nom': 'Autre'})
        intrus = User.objects.create_user(
            username='sortie_signe_intrus', password='x',
            role_legacy='responsable', company=autre)
        r = self._patch_stage(lead, stages.COLD, api=auth(intrus))
        self.assertEqual(r.status_code, 404)
        devis.refresh_from_db()
        lead.refresh_from_db()
        self.assertEqual(devis.statut, Devis.Statut.ACCEPTE)
        self.assertEqual(lead.stage, stages.SIGNED)
        from apps.ventes.selectors import devis_acceptes_actifs
        self.assertEqual(devis_acceptes_actifs(autre, lead_id=lead.pk), [])
        self.assertEqual(
            [d.pk for d in devis_acceptes_actifs(
                self.company, lead_id=lead.pk)], [devis.pk])


# ── Passe-outre du directeur (règle fondateur du 03/12/2026) ───────────────

ENTETE_PASSE_OUTRE = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}


class TestPasseOutreLeadSigne(SortieSigneBase):
    """Archiver un lead signé dont la vente a une suite réelle = gel par
    statut, franchissable par le seul Directeur (l'archivage est réversible et
    ne touche aucun document). Sortir de « Signé » un tel lead reste refusé à
    TOUS : la dés-acceptation du devis dont un document dépend est une
    dépendance, pas un gel (et le lead ne pourrait plus revenir en
    « Signé » par l'écran : l'acceptation répond « déjà accepté »)."""

    def setUp(self):
        super().setUp()
        from apps.roles.models import Role
        from apps.roles.permissions_registre import (
            ADMIN_PERMISSIONS, DIRECTEUR_PERMISSIONS)
        self.apis = {}
        for nom, perms in (('Directeur', DIRECTEUR_PERMISSIONS),
                           ('Administrateur', ADMIN_PERMISSIONS)):
            role = Role.objects.create(
                company=self.company, nom=nom, est_systeme=True,
                permissions=list(perms))
            self.apis[nom] = auth(User.objects.create_user(
                username=f'po_signe_{nom.lower()}', password='x',
                company=self.company, role=role))
        self.lead, self.devis = self._lead_et_devis()
        self._accepter(self.devis)
        self.facture = Facture.objects.create(
            company=self.company, reference=f'FAC-{MONTH}-8890',
            devis=self.devis, client=self.client_obj,
            statut=Facture.Statut.EMISE, type_facture='acompte',
            montant_ht=Decimal('1000'), montant_tva=Decimal('200'),
            montant_ttc=Decimal('1200'), created_by=self.user)

    def _journal(self, lead):
        from django.apps import apps as django_apps
        AuditLog = django_apps.get_model('audit', 'AuditLog')
        return AuditLog.objects.filter(
            object_id=str(lead.pk),
            detail__startswith='Passe-outre du directeur')

    def _archiver(self, api, **entetes):
        return api.post(f'/api/django/crm/leads/{self.lead.id}/archiver/', {},
                        format='json', **entetes)

    def test_archiver_sans_entete_409_marque_pour_le_seul_directeur(self):
        r = self._archiver(self.apis['Directeur'])
        self.assertEqual(r.status_code, 409, r.data)
        self.assertIn("Impossible d'archiver ce lead signé", r.data['detail'])
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertIn(self.devis.reference, r.data['passe_outre_effet'])
        self.assertIn(self.facture.reference, r.data['passe_outre_effet'])
        r = self._archiver(self.api)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)
        self.lead.refresh_from_db()
        self.assertFalse(self.lead.is_archived)
        self.assertEqual(self._journal(self.lead).count(), 0)

    def test_archiver_entete_directeur_passe_vente_intacte_journal(self):
        r = self._archiver(self.apis['Directeur'], **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        self.lead.refresh_from_db()
        self.devis.refresh_from_db()
        self.facture.refresh_from_db()
        self.assertTrue(self.lead.is_archived)
        self.assertEqual(self.lead.stage, stages.SIGNED)
        self.assertEqual(self.devis.statut, Devis.Statut.ACCEPTE)
        self.assertEqual(self.facture.statut, Facture.Statut.EMISE)
        self.assertFalse(Installation.objects.get(devis=self.devis).annule)
        self.assertEqual(self._journal(self.lead).count(), 1)

    def test_archiver_entete_autre_role_409_inchange(self):
        for api in (self.apis['Administrateur'], self.api):
            r = self._archiver(api, **ENTETE_PASSE_OUTRE)
            self.assertEqual(r.status_code, 409, r.data)
            self.assertNotIn('passe_outre', r.data)
        self.lead.refresh_from_db()
        self.assertFalse(self.lead.is_archived)
        self.assertEqual(self._journal(self.lead).count(), 0)

    def test_archive_en_masse_saut_marque_puis_rejeu_directeur(self):
        corps = {'action': 'archive', 'ids': [self.lead.id]}
        r = self.api.post('/api/django/crm/leads/bulk/', corps, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['updated'], 0)
        self.assertNotIn('passe_outre', r.data['skipped'][0])
        r = self.apis['Directeur'].post('/api/django/crm/leads/bulk/', corps,
                                        format='json')
        self.assertEqual(r.data['updated'], 0)
        saut = r.data['skipped'][0]
        self.assertIn("Impossible d'archiver", saut['reason'])
        self.assertEqual(saut['passe_outre'], 'directeur')
        self.assertIn(self.devis.reference, saut['passe_outre_effet'])
        r = self.apis['Administrateur'].post(
            '/api/django/crm/leads/bulk/', corps, format='json',
            **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.data['updated'], 0)
        r = self.apis['Directeur'].post('/api/django/crm/leads/bulk/', corps,
                                        format='json', **ENTETE_PASSE_OUTRE)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['updated'], 1)
        self.assertEqual(r.data['skipped'], [])
        self.lead.refresh_from_db()
        self.devis.refresh_from_db()
        self.assertTrue(self.lead.is_archived)
        self.assertEqual(self.devis.statut, Devis.Statut.ACCEPTE)
        self.assertEqual(self._journal(self.lead).count(), 1)

    def test_sortie_signe_a_suite_reelle_refusee_a_tous_non_marquee(self):
        for api in (self.apis['Directeur'], self.api):
            for entetes in ({}, ENTETE_PASSE_OUTRE):
                r = api.patch(
                    f'/api/django/crm/leads/{self.lead.id}/',
                    {'stage': stages.FOLLOW_UP, 'confirme_recul': True},
                    format='json', **entetes)
                self.assertEqual(r.status_code, 409, r.data)
                self.assertIn(self.facture.reference, r.data['detail'])
                self.assertNotIn('passe_outre', r.data)
        self.lead.refresh_from_db()
        self.devis.refresh_from_db()
        self.assertEqual(self.lead.stage, stages.SIGNED)
        self.assertEqual(self.devis.statut, Devis.Statut.ACCEPTE)
