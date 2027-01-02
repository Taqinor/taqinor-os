"""Ventes L5 — ``GET ventes/a-faire/`` : portée société, exclusion de la file du
CRM, montants, traces « préparée » / « envoyée », forme du contrat partagé."""
import json
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path

from django.apps import apps as django_apps
from django.contrib.auth import get_user_model
from django.db import models
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.roles.permissions_registre import COMMERCIAL_PERMISSIONS
from apps.ventes.domain.cycle_vie import accept_devis
from apps.ventes.domain.revision import reviser_devis
from apps.ventes.models import (
    Avoir, BonCommande, Devis, DevisActivity, DevisSignature, Facture, LigneDevis, Paiement, ShareLink)
from apps.ventes.selectors_a_faire import LIGNES_MAX
from authentication.models import Company
from core.test_utils import AssertQueryBudgetMixin

URL = '/api/django/ventes/a-faire/'
CONTRAT = Path(__file__).resolve().parent.parent / 'contract_samples' / 'ventes_a_faire.json'
GROUPES = ('factures_en_retard', 'devis_a_facturer', 'chantiers_a_facturer', 'devis_sans_suite')


class AFaireTests(AssertQueryBudgetMixin, TestCase):

    def setUp(self):
        self.today = timezone.localdate()
        self.company, self.user, self.client_obj = self._societe('A')
        self.api = self._api(self.user)
        self.n = 0

    def _societe(self, nom):
        company = Company.objects.create(nom=f'A faire {nom}')
        user = get_user_model().objects.create_user(
            username=f'afaire_{nom}', password='x', role_legacy='responsable', company=company)
        return company, user, Client.objects.create(
            company=company, nom='Tazi', prenom='Karim', telephone='+212600000017')

    def _api(self, user):
        api = APIClient()
        api.force_authenticate(user=user)
        return api

    def _lire(self, api=None):
        reponse = (api or self.api).get(URL)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        return reponse.json()

    def _ids(self, groupe, **k):
        return [ligne['id'] for ligne in self._lire(**k)[groupe]['lignes']]

    def _devis(self, statut=Devis.Statut.ENVOYE, prix='1000', **k):
        self.n += 1
        k.setdefault('date_envoi', timezone.now() - timedelta(days=5))
        k.setdefault('company', self.company)
        k.setdefault('client', self.client_obj)
        k.setdefault('created_by', self.user)
        devis = Devis.objects.create(
            reference=f'DEV-AF-{k["company"].pk}-{self.n}', statut=statut, taux_tva=Decimal('20'), **k)
        LigneDevis.objects.create(
            devis=devis, designation='Pose', quantite=1, prix_unitaire=Decimal(prix), taux_tva=Decimal('20'))
        return devis

    def _accepte(self, **k):
        """Par la VRAIE acceptation : elle crée l'acompte en brouillon."""
        devis = self._devis(**k)
        accept_devis(devis=devis, user=devis.created_by, nom='Karim Tazi', canal='interne')
        devis.refresh_from_db()
        return devis

    def _facture(self, jours=17, ttc='1200', **k):
        self.n += 1
        k.setdefault('company', self.company)
        k.setdefault('client', self.client_obj)
        k.setdefault('created_by', self.user)
        k.setdefault('statut', Facture.Statut.EMISE)
        return Facture.objects.create(
            reference=f'FAC-AF-{k["company"].pk}-{self.n}', date_echeance=self.today - timedelta(days=jours),
            montant_ht=Decimal(ttc) / Decimal('1.2'), montant_tva=Decimal(ttc) / 6,
            montant_ttc=Decimal(ttc), **k)

    def _lead(self, touche=None):
        lead = django_apps.get_model('crm', 'Lead').objects.create(company=self.company, nom='Alaoui')
        etape = django_apps.get_model('crm', 'RelanceEtape')
        etape.objects.filter(lead=lead).delete()
        if touche:
            etape.objects.create(
                company=self.company, lead=lead, due_date=self.today + timedelta(days=2),
                canal='appel', statut=touche)
        return lead

    # ── Devis sans suite prévue ──────────────────────────────────────────────

    def test_un_devis_suivi_par_le_crm_est_absent_sans_suite_il_apparait_une_fois(self):
        suivi = self._devis(lead=self._lead('a_faire'))
        oublie = self._devis(lead=self._lead('fait'))
        sans_lead = self._devis()
        ids = self._ids('devis_sans_suite')
        self.assertNotIn(suivi.pk, ids)
        self.assertEqual(sorted(ids), sorted([oublie.pk, sans_lead.pk]))

    def test_brouillon_refuse_et_version_remplacee_sont_absents(self):
        self._devis(statut=Devis.Statut.BROUILLON)
        self._devis(statut=Devis.Statut.REFUSE)
        self._devis(is_active=False)
        self.assertEqual(self._lire()['total'], 0)

    def _note(self, devis, mot, jours=0):
        note = DevisActivity.objects.create(
            company=self.company, devis=devis, kind=DevisActivity.Kind.NOTE,
            body=f'Relance du devis {devis.reference} {mot} par WhatsApp.')
        DevisActivity.objects.filter(pk=note.pk).update(created_at=timezone.now() - timedelta(days=jours))

    def test_relance_preparee_reste_envoyee_quitte_puis_revient(self):
        devis = self._devis()
        self._note(devis, 'préparée')
        ligne = self._lire()['devis_sans_suite']['lignes'][0]
        self.assertEqual(ligne['message_prepare_le'], self.today.isoformat())
        self.assertIsNone(ligne['derniere_relance'])
        self._note(devis, 'envoyée')
        self.assertEqual(self._ids('devis_sans_suite'), [])
        DevisActivity.objects.filter(devis=devis).update(created_at=timezone.now() - timedelta(days=4))
        ligne = self._lire()['devis_sans_suite']['lignes'][0]
        self.assertEqual(ligne['derniere_relance'], (self.today - timedelta(days=4)).isoformat())
        self.assertIsNone(ligne['message_prepare_le'])

    def test_consultation_et_lead_oppose(self):
        lead = self._lead()
        lead.ne_plus_contacter = True
        lead.save(update_fields=['ne_plus_contacter'])
        devis = self._devis(lead=lead)
        ligne = self._lire()['devis_sans_suite']['lignes'][0]
        self.assertEqual((ligne['nombre_vues'], ligne['derniere_vue']), (0, None))
        self.assertEqual(ligne['relance_bloquee'], 'Ne plus contacter')
        ShareLink.objects.create(
            company=self.company, devis=devis, view_count=5, last_viewed_at=timezone.now())
        ligne = self._lire()['devis_sans_suite']['lignes'][0]
        self.assertEqual((ligne['nombre_vues'], ligne['derniere_vue']), (5, self.today.isoformat()))

    def test_les_parties_lues_de_la_plus_lue_a_la_moins_lue(self):
        devis = self._devis()
        lien = ShareLink.objects.create(
            company=self.company, devis=devis, view_count=2, last_viewed_at=timezone.now(),
            engagement={'hero': {'seconds': 90, 'hits': 4}, 'options': {'seconds': 20, 'hits': 2},
                        'economies': {'seconds': 60, 'hits': 1}, 'signature': {'seconds': 0, 'hits': 0}})
        ligne = self._lire()['devis_sans_suite']['lignes'][0]
        self.assertEqual(ligne['parties_lues'], ['économies', 'options'])
        lien.engagement = {}
        lien.save(update_fields=['engagement'])
        self.assertEqual(self._lire()['devis_sans_suite']['lignes'][0]['parties_lues'], [])

    # ── Devis acceptés à facturer ────────────────────────────────────────────

    def _a_facturer(self):
        groupe = self._lire()['devis_a_facturer']
        return {x['id']: (x['reste_a_facturer'], x['brouillon']) for x in groupe['lignes']}, groupe

    def test_accepte_normalement_reste_a_facturer_tant_que_rien_n_est_emis(self):
        devis = self._accepte(prix='10000')
        acompte = Facture.objects.get(devis=devis)
        self.assertEqual(acompte.statut, Facture.Statut.BROUILLON)
        lignes, groupe = self._a_facturer()
        self.assertEqual(lignes, {devis.pk: ('12000.00', str(acompte.total_ttc))})
        self.assertEqual((groupe['count'], groupe['total']), (1, '12000.00'))
        Facture.objects.filter(pk=acompte.pk).update(statut=Facture.Statut.EMISE)
        self.assertEqual(self._a_facturer()[0], {})

    def test_deux_ventes_facturees_par_une_consolidee_quittent_la_page(self):
        ventes = [self._devis(statut=Devis.Statut.ACCEPTE, prix=p, date_acceptation=self.today)
                  for p in ('10000', '20000')]
        self._avec_produit(*ventes)
        reponse = self.api.post('/api/django/ventes/factures/consolider/',
                                {'devis_ids': [d.pk for d in ventes]}, format='json')
        self.assertEqual(reponse.status_code, 201, reponse.content)
        facture = Facture.objects.get(pk=reponse.json()['id'])
        self.assertEqual(facture.statut, Facture.Statut.EMISE)
        groupe = self._a_facturer()[1]
        self.assertEqual((groupe['count'], groupe['total']), (0, '0.00'))
        # Annulée, elle ne facture plus rien : les deux ventes reviennent.
        Facture.objects.filter(pk=facture.pk).update(statut=Facture.Statut.ANNULEE)
        self.assertEqual(self._a_facturer()[1]['total'], '36000.00')

    def test_facture_du_bon_de_commande_et_avoir_total(self):
        devis = self._devis(statut=Devis.Statut.ACCEPTE, prix='1000', date_acceptation=self.today)
        bon = BonCommande.objects.create(
            company=self.company, reference='BC-AF-1', devis=devis, client=self.client_obj)
        facture = self._facture(jours=-10, bon_commande=bon)
        self.assertEqual(self._a_facturer()[0], {})
        Avoir.objects.create(
            company=self.company, reference='AV-AF-1', facture=facture, client=self.client_obj,
            statut=Avoir.Statut.EMISE, type='correction',
            montant_ht=Decimal('1000'), montant_tva=Decimal('200'), montant_ttc=Decimal('1200'))
        self.assertEqual(self._a_facturer()[0], {devis.pk: ('1200.00', None)})

    def test_signe_par_le_client_ou_saisi_par_l_equipe(self):
        signe, saisi = self._accepte(), self._accepte()
        DevisSignature.objects.update_or_create(devis=signe, defaults={
            'company': self.company, 'signataire_nom': 'Karim Tazi',
            'consentement_explicite': True, 'ip_address': '196.1.1.1', 'signed_at': timezone.now()})
        groupe = self._lire()['devis_a_facturer']
        self.assertEqual({x['id']: x['signee_par_client'] for x in groupe['lignes']},
                         {signe.pk: True, saisi.pk: False})
        self.assertEqual(groupe['lignes'][0]['date_acceptation'], self.today.isoformat())

    def _avec_produit(self, *devis):
        pose = django_apps.get_model('stock', 'Produit').objects.create(
            company=self.company, nom='Pose', sku='POSE-AF', prix_vente=Decimal('1000'), quantite_stock=1)
        LigneDevis.objects.filter(devis__in=devis).update(produit=pose)

    def _facturer(self, devis):
        reponse = self.api.post(
            f'/api/django/ventes/devis/{devis.pk}/facturer/',
            {'nature': 'complete', 'emettre': False, 'remplacer_brouillons': True}, format='json')
        return reponse.status_code, reponse.json().get('code')

    def test_une_version_remplacee_quitte_la_page_et_sa_remplacante_acceptee_y_entre(self):
        temoin, ancienne = self._accepte(prix='1000'), self._accepte(prix='10000')
        nouvelle = reviser_devis(ancienne, user=self.user)
        ancienne.refresh_from_db()
        self.assertEqual((ancienne.statut, ancienne.is_active), ('accepte', False))
        self.assertEqual(self._facturer(ancienne), (409, 'version_remplacee'))
        lignes, groupe = self._a_facturer()
        self.assertEqual(list(lignes), [temoin.pk])
        self.assertEqual((groupe['count'], groupe['total']), (1, '1200.00'))
        Devis.objects.filter(pk=nouvelle.pk).update(statut=Devis.Statut.ENVOYE, date_envoi=timezone.now())
        nouvelle.refresh_from_db()
        accept_devis(devis=nouvelle, user=self.user, nom='Karim Tazi', canal='interne')
        lignes = self._a_facturer()[0]
        self.assertEqual(sorted(lignes), sorted([temoin.pk, nouvelle.pk]))
        self._avec_produit(nouvelle)
        self.assertEqual(self._facturer(nouvelle), (201, None))  # elle, se facture

    # ── Chantiers à facturer ─────────────────────────────────────────────────

    def _chantier(self, devis=None, statut='receptionne', **k):
        """Le chantier que l'acceptation a créé (un seul par devis), amené à ``statut``."""
        devis = devis or self._accepte(prix='10000')
        chantiers = django_apps.get_model('installations', 'Installation').objects.filter(devis=devis)
        self.assertEqual(chantiers.update(statut=statut, **k), 1)
        return chantiers.get()

    def _emettre(self, devis):
        """Émet le brouillon de la vente, sinon facture la tranche suivante : vrais endpoints."""
        brouillon = Facture.objects.filter(devis=devis, statut=Facture.Statut.BROUILLON).first()
        if brouillon is None:
            reponse = self.api.post(f'/api/django/ventes/devis/{devis.pk}/generer-facture/', {}, format='json')
            self.assertEqual(reponse.status_code, 201, reponse.content)
            return Facture.objects.get(pk=reponse.json()['id'])
        reponse = self.api.post(f'/api/django/ventes/factures/{brouillon.pk}/emettre/', {}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        return Facture.objects.get(pk=brouillon.pk)

    def _chantiers(self):
        groupe = self._lire()['chantiers_a_facturer']
        self.assertEqual(groupe['count'], len(groupe['lignes']))
        return {x['id']: (x['reste_a_facturer'], x['brouillon']) for x in groupe['lignes']}

    def test_chantier_termine_reste_jusqu_a_la_derniere_facture_emise(self):
        devis = self._accepte(prix='10000')
        chantier = self._chantier(devis, statut='installe')
        acompte = Facture.objects.get(devis=devis)
        self.assertEqual(self._chantiers(), {})  # pas terminé : la vente est dans l'autre groupe
        self.assertEqual(self._ids('devis_a_facturer'), [devis.pk])
        type(chantier).objects.filter(pk=chantier.pk).update(
            statut='receptionne', date_reception=self.today)
        self.assertEqual(self._chantiers(), {chantier.pk: ('12000.00', str(acompte.total_ttc))})
        self.assertEqual(self._ids('devis_a_facturer'), [])  # une vente, une ligne
        ligne = self._lire()['chantiers_a_facturer']['lignes'][0]
        self.assertEqual((ligne['devis_id'], ligne['statut_libelle'], ligne['termine_le']),
                         (devis.pk, 'Réceptionné', self.today.isoformat()))
        emis = Decimal('0')
        for _ in range(6):
            emis += self._emettre(devis).total_ttc
            if emis == Decimal('12000'):
                break
            self.assertEqual(self._chantiers(), {chantier.pk: (str(Decimal('12000.00') - emis), None)})
        self.assertEqual(emis, Decimal('12000'))
        self.assertEqual((self._chantiers(), self._ids('devis_a_facturer')), ({}, []))

    def test_chantier_annule_ou_d_un_devis_non_accepte_absent_cloture_present(self):
        self._chantier(annule=True)
        refuse = self._chantier()
        Devis.objects.filter(pk=refuse.devis_id).update(statut=Devis.Statut.REFUSE)
        cloture = self._chantier(statut='cloture')
        self.assertEqual(list(self._chantiers()), [cloture.pk])

    def _aujourd_hui(self):
        """Les chantiers que l'écran « Aujourd'hui » dit à facturer."""
        corps = self.api.get('/api/django/installations/chantiers/aujourdhui/').json()
        return {x['installation_id'] for x in corps['a_regler'] if x.get('cles_a_facturer')}

    def test_chantier_fini_garde_son_reste_pendant_toute_la_revision(self):
        ancienne = self._accepte(prix='10000')
        chantier = self._chantier(ancienne)
        reste = Decimal('12000') - self._emettre(ancienne).total_ttc
        nouvelle = reviser_devis(ancienne, user=self.user)
        self._avec_produit(nouvelle)
        for statut, libelle in (('brouillon', 'Brouillon'), ('envoye', 'Envoyé')):
            Devis.objects.filter(pk=nouvelle.pk).update(statut=statut, date_envoi=timezone.now())
            ligne, = self._lire()['chantiers_a_facturer']['lignes']
            self.assertEqual((ligne['id'], ligne['reste_a_facturer']), (chantier.pk, str(reste)))
            self.assertEqual(ligne['revision'], {
                'id': nouvelle.pk, 'reference': nouvelle.reference, 'statut_libelle': libelle})
            self.assertEqual(self._ids('devis_a_facturer'), [])
            self.assertEqual(self._aujourd_hui(), {chantier.pk})
        nouvelle.refresh_from_db()
        accept_devis(devis=nouvelle, user=self.user, nom='Karim Tazi', canal='interne')
        ligne, = self._lire()['chantiers_a_facturer']['lignes']
        self.assertEqual((ligne['id'], ligne['devis_id'], ligne['reste_a_facturer'], ligne['revision']),
                         (chantier.pk, nouvelle.pk, str(reste), None))
        self.assertEqual(self._aujourd_hui(), {chantier.pk})

    def test_facture_en_retard_d_une_version_remplacee_reste_due_archive_absent(self):
        devis, archive = self._accepte(prix='10000'), self._accepte(prix='10000')
        self._chantier(archive)
        facture = self._facture(devis=devis)
        reviser_devis(devis, user=self.user)
        Devis.objects.filter(pk=archive.pk).update(is_active=False)
        corps = self._lire()
        self.assertEqual([x['id'] for x in corps['factures_en_retard']['lignes']], [facture.pk])
        self.assertEqual(corps['total'], 1)

    def test_la_revision_par_un_autre_laisse_la_vente_a_sa_commerciale(self):
        role = django_apps.get_model('roles', 'Role').objects.create(
            company=self.company, nom='Commercial', permissions=list(COMMERCIAL_PERMISSIONS))
        commerciale = get_user_model().objects.create_user(
            username='afaire_com', password='x', company=self.company, role=role)
        sienne = self._accepte(prix='10000', created_by=commerciale)
        self._accepte(prix='5000')  # la vente d'un autre : hors de sa portée
        nouvelle = reviser_devis(sienne, user=self.user)
        Devis.objects.filter(pk=nouvelle.pk).update(statut=Devis.Statut.ENVOYE, date_envoi=timezone.now())
        nouvelle.refresh_from_db()
        self.assertEqual(nouvelle.created_by, commerciale)
        accept_devis(devis=nouvelle, user=self.user, nom='Karim Tazi', canal='interne')
        self.assertEqual(self._ids('devis_a_facturer', api=self._api(commerciale)), [nouvelle.pk])

    def test_ligne_sans_produit_refus_clair_et_facturation_par_montant(self):
        """Une ligne ancienne ou importée n'a pas de produit : jamais une erreur 500."""
        devis, autre = self._accepte(prix='10000'), self._accepte(prix='2000')
        bc = BonCommande.objects.create(
            company=self.company, reference='BC-AFAIRE-1', client=devis.client, devis=devis,
            statut=BonCommande.Statut.LIVRE)
        avant = list(Facture.objects.values_list('pk', 'statut'))
        for chemin, corps in (
                (f'devis/{devis.pk}/facturer/', {'nature': 'complete', 'remplacer_brouillons': True}),
                (f'devis/{devis.pk}/facturer-complet/', {}),
                (f'bons-commande/{bc.pk}/creer-facture/', {}),
                ('factures/consolider/', {'devis_ids': [devis.pk, autre.pk]})):
            reponse = self.api.post(f'/api/django/ventes/{chemin}', corps, format='json')
            self.assertEqual(reponse.status_code, 409, (chemin, reponse.content))
            self.assertIn("n'est liée à aucun produit", str(reponse.json()), chemin)
        self.assertEqual(list(Facture.objects.values_list('pk', 'statut')), avant)
        total = Decimal('0')
        for corps in ({'nature': 'acompte', 'pourcentage': '40'}, {'nature': 'intermediaire'}):
            reponse = self.api.post(
                f'/api/django/ventes/devis/{devis.pk}/facturer/', {**corps, 'emettre': True}, format='json')
            self.assertEqual(reponse.status_code, 201, reponse.content)
            total += Decimal(reponse.json()['facture']['total_ttc'])
        self.assertEqual(total, Decimal('12000'))

    def test_memes_chantiers_que_l_ecran_aujourd_hui(self):
        """La page et « Aujourd'hui » des Chantiers disent « à facturer » des mêmes."""
        fini, autre = self._chantier(), self._accepte(prix='10000')
        solde = self._chantier(autre)
        while Facture.objects.filter(devis=autre).aggregate(
                t=models.Sum('montant_ttc', filter=~models.Q(statut='brouillon')))['t'] != Decimal('12000'):
            self._emettre(autre)
        dits = self._aujourd_hui()
        self.assertEqual(dits, {fini.pk})
        self.assertEqual(set(self._chantiers()), dits)
        self.assertNotIn(solde.pk, dits)

    # ── Factures en retard ───────────────────────────────────────────────────

    def test_factures_en_retard_montants_et_deja_paye(self):
        ancienne, recente = self._facture(jours=17), self._facture(jours=1, ttc='600')
        self._facture(jours=0)
        self._facture(statut=Facture.Statut.PAYEE)
        self._facture(statut=Facture.Statut.BROUILLON)
        self._facture(contestee_le=timezone.now())
        Paiement.objects.create(
            company=self.company, facture=ancienne, montant=Decimal('400'),
            date_paiement=date(2026, 12, 1), mode='virement')
        groupe = self._lire()['factures_en_retard']
        self.assertEqual([x['id'] for x in groupe['lignes']], [ancienne.pk, recente.pk])
        premiere = groupe['lignes'][0]
        self.assertEqual(premiere['jours_retard'], 17)
        self.assertEqual(Decimal(premiere['montant_du']), Decimal('800'))
        self.assertEqual(Decimal(premiere['montant_paye']), Decimal('400'))
        self.assertEqual(groupe['total'], '1400.00')

    def test_la_retenue_de_garantie_est_nommee_et_hors_du_montant(self):
        facture = self._facture(ttc='12000', retenue_garantie_mad=Decimal('1200'))
        ligne = self._lire()['factures_en_retard']['lignes'][0]
        self.assertEqual((ligne['montant_du'], ligne['retenue_garantie']), ('10800.00', '1200.00'))
        facture.retenue_liberee_le = self.today
        facture.save(update_fields=['retenue_liberee_le'])
        ligne = self._lire()['factures_en_retard']['lignes'][0]
        self.assertEqual((ligne['montant_du'], ligne['retenue_garantie']), ('12000.00', None))

    def _relance(self, groupe, pk, adresse, corps):
        """(ce que la page dit du blocage, ce que le serveur répond au geste)."""
        ligne = next(x for x in self._lire()[groupe]['lignes'] if x['id'] == pk)
        reponse = self.api.post(f'/api/django/ventes/{adresse}/', corps, format='json')
        return ligne['relance_bloquee'], reponse.status_code

    def test_une_relance_qui_serait_refusee_est_dite_avant_le_clic(self):
        sans_numero = Client.objects.create(company=self.company, nom='Sans', telephone='0612')
        for client, motif, code in ((self.client_obj, None, 200),
                                    (sans_numero, 'Numéro de téléphone invalide', 409)):
            facture, devis = self._facture(client=client), self._devis(client=client)
            self.assertEqual(self._relance(
                'factures_en_retard', facture.pk, f'factures/{facture.pk}/whatsapp', {'modele': 'relance'}),
                (motif, code))
            self.assertEqual(self._relance(
                'devis_sans_suite', devis.pk, f'devis/{devis.pk}/whatsapp-preview', {}), (motif, code))

    def test_personne_opposee_sa_facture_se_relance_avec_un_avis_son_devis_non(self):
        lead = self._lead()
        lead.ne_plus_contacter = True
        lead.client = self.client_obj
        lead.save(update_fields=['ne_plus_contacter', 'client'])
        autre = Client.objects.create(company=self.company, nom='Autre', telephone='0612345679')
        opposee, libre = self._facture(), self._facture(client=autre)
        # Lead opposé sans lien vers la fiche client : lu par le devis de la facture.
        seul = self._lead()
        seul.ne_plus_contacter = True
        seul.save(update_fields=['ne_plus_contacter'])
        par_devis = self._facture(client=autre, devis=self._accepte(prix='10000', client=autre, lead=seul))
        avis = {x['id']: x['ne_plus_contacter'] for x in self._lire()['factures_en_retard']['lignes']}
        self.assertEqual(avis, {opposee.pk: True, libre.pk: False, par_devis.pk: True})
        self.assertEqual(self._relance(
            'factures_en_retard', opposee.pk, f'factures/{opposee.pk}/whatsapp', {'modele': 'relance'}),
            (None, 200))
        devis = self._devis(lead=lead)
        motif, code = self._relance('devis_sans_suite', devis.pk, f'devis/{devis.pk}/whatsapp-preview', {})
        self.assertEqual((motif, code >= 400), ('Ne plus contacter', True))

    def test_remise_non_approuvee_et_lead_perdu_bloquent_aussi_la_relance(self):
        profil = django_apps.get_model('parametres', 'CompanyProfile')
        profil.objects.update_or_create(
            company=self.company, defaults={'discount_approval_threshold': Decimal('5')})
        remise = self._devis(remise_globale=Decimal('20'))
        perdu = self._devis(lead=self._lead())
        type(perdu.lead).objects.filter(pk=perdu.lead_id).update(perdu=True, telephone='+212600000018')
        for devis, motif, code in ((remise, "Remise à faire approuver avant l'envoi", 400),
                                   (perdu, 'Lead perdu ou archivé', 409)):
            self.assertEqual(self._relance(
                'devis_sans_suite', devis.pk, f'devis/{devis.pk}/whatsapp-preview', {}), (motif, code))

    def test_rappel_prepare_puis_confirme_par_les_gestes_existants(self):
        facture = self._facture()
        base = f'/api/django/ventes/factures/{facture.pk}'
        reponse = self.api.post(f'{base}/whatsapp/', {'modele': 'relance'}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        ligne = self._lire()['factures_en_retard']['lignes'][0]
        self.assertEqual((ligne['message_prepare_le'], ligne['derniere_relance']),
                         (self.today.isoformat(), None))
        reponse = self.api.post(f'{base}/relancer/', {}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        ligne = self._lire()['factures_en_retard']['lignes'][0]
        self.assertEqual((ligne['message_prepare_le'], ligne['derniere_relance']),
                         (None, self.today.isoformat()))

    # ── Cadre ────────────────────────────────────────────────────────────────

    def test_chaque_societe_ne_voit_que_ses_lignes(self):
        autre, user_b, client_b = self._societe('B')
        chez_b = {'company': autre, 'client': client_b, 'created_by': user_b}
        self._devis(**chez_b)
        self._accepte(**chez_b)
        self._facture(**chez_b)
        self._chantier(self._accepte(**chez_b))
        self.assertEqual(self._lire()['total'], 0)
        self.assertEqual(self._lire(self._api(user_b))['total'], 4)

    def test_anonyme_et_role_sans_ventes_refuses(self):
        self.assertEqual(APIClient().get(URL).status_code, 401)
        role = django_apps.get_model('roles', 'Role').objects.create(
            company=self.company, nom='Terrain', permissions=['stock_voir'])
        user = get_user_model().objects.create_user(
            username='afaire_sans', password='x', company=self.company, role=role)
        self.assertEqual(self._api(user).get(URL).status_code, 403)

    def test_le_compte_depasse_les_lignes_servies_sans_requete_par_ligne(self):
        for _ in range(3):
            self._chantier()
            self._devis(lead=self._lead())
            self._accepte()
            self._facture()
        from django.db import connection
        from django.test.utils import CaptureQueriesContext
        with CaptureQueriesContext(connection) as ctx:
            self._lire()
        for _ in range(LIGNES_MAX):
            self._chantier()
            self._devis(lead=self._lead())
            self._accepte()
            self._facture()
        with self.assertMaxQueries(len(ctx.captured_queries)):
            corps = self._lire()
        for groupe in GROUPES:
            self.assertEqual(corps[groupe]['count'], LIGNES_MAX + 3)
            self.assertEqual(len(corps[groupe]['lignes']), LIGNES_MAX)
        self.assertEqual(corps['total'], 4 * (LIGNES_MAX + 3))

    def test_la_liste_d_un_groupe_rend_toutes_ses_lignes(self):
        for _ in range(LIGNES_MAX + 2):
            self._chantier()
            self._devis()
            self._facture()
            self._accepte()
        for groupe in GROUPES:
            corps = self.api.get(URL, {'groupe': groupe}).json()
            self.assertEqual(corps[groupe]['lien'], f'/ventes/a-faire?groupe={groupe}')
            self.assertEqual(len(corps[groupe]['lignes']), corps[groupe]['count'])
            self.assertEqual(corps[groupe]['count'], LIGNES_MAX + 2)
            self.assertEqual(corps['total'], 4 * (LIGNES_MAX + 2))
        self.assertEqual(self.api.get(URL, {'groupe': 'inconnu'}).status_code, 400)

    def test_forme_du_contrat_partage(self):
        exemple = json.loads(CONTRAT.read_text(encoding='utf-8'))['exemple']
        self._devis()
        self._accepte()
        self._facture()
        self._chantier()
        corps = self._lire()
        self.assertEqual(sorted(corps), sorted(exemple))
        for groupe in GROUPES:
            self.assertEqual(sorted(corps[groupe]), sorted(exemple[groupe]))
            self.assertEqual(corps[groupe]['lien'], exemple[groupe]['lien'])
            for ligne in corps[groupe]['lignes'] + exemple[groupe]['lignes']:
                self.assertEqual(sorted(ligne), sorted(exemple[groupe]['lignes'][0]))
