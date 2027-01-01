"""APRF11 (C-APRF-025) — ``facturation.selectors.factures_avec_montant_du``
précharge TOUT ce que lit ``Facture.montant_du`` : le reste dû de 30 factures
coûte le même nombre de requêtes que celui de 3, au centime près des valeurs
lues sans préchargement ; les appelants adoptés (encours par tiers, état de
recouvrement d'un client, relevé portail) restent plats aux deux tailles.

Rejoue la sonde V_VB (`_ca_encaisse_ht` 7 → 57 requêtes, +5 par facture).
``CaptureQueriesContext`` à deux tailles, aucun mock.

Run :
    powershell -File scripts/test-backend.ps1 -RestoreDb \\
        -Modules "apps.facturation.tests.test_aprf11_montant_du_en_lot"
"""
from datetime import date
from decimal import Decimal

from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext

_CTR = [0]


def _nxt():
    _CTR[0] += 1
    return _CTR[0]


class MontantDuEnLotTests(TestCase):
    def _societe(self, n_factures):
        from apps.crm.models import Client
        from authentication.models import Company
        k = _nxt()
        company = Company.objects.create(nom=f'APRF11 {k}', slug=f'aprf11-{k}')
        client = Client.objects.create(
            company=company, nom='Client', prenom='APRF11',
            email=f'aprf11-{k}@example.invalid')
        for i in range(n_factures):
            self._facture_complete(company, client, i)
        return company, client

    def _facture_complete(self, company, client, i):
        """Facture avec TOUTES les relations que lit `montant_du`."""
        from apps.ventes.models import (
            AffectationPaiement, Avoir, Facture, LigneAvoir, LigneFacture,
            LigneNoteDebit, NoteDebit, Paiement, RetenueSubie,
        )
        from apps.stock.models import Produit
        n = _nxt()
        produit = Produit.objects.create(
            company=company, nom='Ligne', sku=f'APRF11-P-{n}',
            prix_vente=Decimal('10000'))
        f = Facture.objects.create(
            company=company, reference=f'FAC-APRF11-{n}', client=client,
            statut=Facture.Statut.EMISE, taux_tva=Decimal('20'))
        LigneFacture.objects.create(
            facture=f, produit=produit, designation='Ligne',
            quantite=Decimal('1'),
            prix_unitaire=Decimal('10000'), taux_tva=Decimal('20'))
        p = Paiement.objects.create(
            company=company, facture=f, montant=Decimal('1000'),
            date_paiement=date(2026, 10, 1), mode=Paiement.Mode.VIREMENT)
        avance = Paiement.objects.create(
            company=company, client=client, facture=None,
            statut_affectation=Paiement.StatutAffectation.AFFECTE,
            montant=Decimal('500'), date_paiement=date(2026, 10, 1),
            mode=Paiement.Mode.VIREMENT)
        AffectationPaiement.objects.create(
            company=company, paiement=avance, facture=f,
            montant=Decimal('500'))
        avoir = Avoir.objects.create(
            company=company, reference=f'AVO-APRF11-{n}', facture=f,
            client=client, statut=Avoir.Statut.EMISE, taux_tva=Decimal('20'))
        LigneAvoir.objects.create(
            avoir=avoir, designation='Geste', quantite=Decimal('1'),
            prix_unitaire=Decimal('100'), remise=Decimal('0'))
        nd = NoteDebit.objects.create(
            company=company, reference=f'ND-APRF11-{n}', facture=f,
            client=client, statut=NoteDebit.Statut.EMISE,
            taux_tva=Decimal('20'))
        LigneNoteDebit.objects.create(
            note_debit=nd, designation='Complément', quantite=Decimal('1'),
            prix_unitaire=Decimal('200'), taux_tva=Decimal('20'))
        RetenueSubie.objects.create(
            company=company, facture=f, paiement=p, taux=Decimal('75'),
            base=Decimal('2000'), montant=Decimal('150'))
        if i % 2:
            # Une facture sur deux a des montants FIGÉS (tranche).
            Facture.objects.filter(pk=f.pk).update(
                montant_ht=Decimal('10000'), montant_tva=Decimal('2000'),
                montant_ttc=Decimal('12000'))

    def _lire(self, company):
        from apps.facturation.selectors import factures_avec_montant_du
        from apps.ventes.models import Facture
        with CaptureQueriesContext(connection) as ctx:
            valeurs = [
                (f.pk, f.montant_du, f.montant_paye, f.total_ttc)
                for f in factures_avec_montant_du(
                    Facture.objects.filter(company=company).order_by('pk'))]
        return len(ctx.captured_queries), valeurs

    def test_constant_3_30(self):
        from apps.ventes.models import Facture
        petit, _ = self._societe(3)
        grand, _ = self._societe(30)
        n_petit, _ = self._lire(petit)
        n_grand, valeurs = self._lire(grand)
        self.assertEqual(n_petit, n_grand)
        # Mêmes montants que la lecture SANS préchargement, au centime.
        for pk, du, paye, ttc in valeurs:
            f = Facture.objects.get(pk=pk)
            self.assertEqual((f.montant_du, f.montant_paye, f.total_ttc),
                             (du, paye, ttc))

    def test_appelants_constants(self):
        from apps.ventes.selectors_facturation import (
            encours_clients_par_tiers, etat_recouvrement_client,
            releve_client_portail,
        )

        def _compter(company, client):
            with CaptureQueriesContext(connection) as ctx:
                encours_clients_par_tiers(company)
                etat_recouvrement_client(company, client.id)
                releve_client_portail(client)
            return len(ctx.captured_queries)

        petit = _compter(*self._societe(3))
        grand = _compter(*self._societe(30))
        self.assertEqual(petit, grand)


BASE = '/api/django/ventes'
ECHEANCIER = [
    {'type': 'acompte', 'libelle': 'Acompte', 'pct_or_montant': 30},
    {'type': 'solde', 'pct_or_montant': 70},
]


def _contrat(nom):
    import json
    from pathlib import Path
    dossier = Path(__file__).resolve().parents[1] / 'contract_samples'
    return json.loads((dossier / nom).read_text(encoding='utf-8'))


class _BancFactures(TestCase):
    """Société, factures et paiements lus par les endpoints réels."""

    def setUp(self):
        from authentication.models import Company
        from django.contrib.auth import get_user_model
        from rest_framework.test import APIClient
        from rest_framework_simplejwt.tokens import AccessToken

        from apps.crm.models import Client
        self.company = Company.objects.create(
            nom='Montants Co', slug='montants-memes-partout')
        self.user = get_user_model().objects.create_user(
            username='montants_admin', password='x', role_legacy='admin',
            company=self.company)
        self.client_obj = Client.objects.create(
            company=self.company, nom='Squalli', prenom='Hind',
            email='montants@example.invalid')
        self.api = APIClient()
        self.api.credentials(
            HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(self.user)}')

    def _lire(self, chemin):
        reponse = self.api.get(chemin if chemin.startswith('/api') else f'{BASE}{chemin}')
        self.assertEqual(reponse.status_code, 200, reponse.content)
        data = reponse.json()
        return data['results'] if isinstance(data, dict) and 'results' in data else data

    def _ligne(self, facture):
        return next(f for f in self._lire('/factures/?page_size=100') if f['id'] == facture.pk)

    def _facture(self, statut='emise', **champs):
        from apps.ventes.models import Facture
        return Facture.objects.create(
            company=self.company, reference=f'FAC-MMP-{_nxt():04d}',
            client=self.client_obj, statut=statut, taux_tva=Decimal('20'),
            montant_ht=Decimal('10000'), montant_tva=Decimal('2000'),
            montant_ttc=Decimal('12000'), **champs)

    def _paiement(self, facture, montant, statut='encaisse', **champs):
        """Comme l'API l'enregistre : posé sur la facture, SANS client."""
        from apps.ventes.models import Paiement
        return Paiement.objects.create(
            company=self.company, facture=facture, montant=Decimal(montant),
            date_paiement=date(2026, 12, 5), mode=Paiement.Mode.VIREMENT,
            statut=statut, **champs)

    def _document(self, modele, ligne, lien, facture, ht):
        from apps.ventes import models
        doc = getattr(models, modele).objects.create(
            company=self.company, reference=f'{modele[:2].upper()}-MMP-{_nxt()}',
            facture=facture, client=self.client_obj, statut='emise', taux_tva=Decimal('20'))
        getattr(models, ligne).objects.create(**{
            lien: doc, 'designation': 'Ligne', 'quantite': Decimal('1'),
            'prix_unitaire': Decimal(ht)})

    def _verifier(self, facture, reste, **lignes):
        """Liste == fiche, les lignes servies s'additionnent, le reste attendu."""
        ligne, fiche = self._ligne(facture), self._lire(f'/factures/{facture.pk}/')
        for cle in ('total_ttc', 'montant_paye', 'montant_du', 'montant_exigible', 'decompte'):
            self.assertEqual(ligne[cle], fiche[cle], cle)
        decompte = {cle: Decimal(v) for cle, v in ligne['decompte'].items()}
        debits = decompte['facture'] + decompte['notes_debit']
        credits = sum(v for cle, v in decompte.items()
                      if cle not in ('facture', 'notes_debit', 'reste'))
        self.assertEqual(debits - credits, decompte['reste'])
        self.assertEqual(ligne['decompte']['reste'], reste)
        self.assertEqual(ligne['montant_exigible'], reste)
        nulles = set(decompte) - {'facture', 'reste'} - set(lignes)
        self.assertEqual({c: decompte[c] for c in nulles if decompte[c]}, {})
        self.assertEqual({c: ligne['decompte'][c] for c in lignes}, lignes)
        return ligne, fiche


class MontantsMemesPartoutTests(_BancFactures):
    """L5 Ventes lot 9 (V-F-05) — total, payé et reste d'une facture sont les
    MÊMES partout : liste, fiche, encaissements, relances, « Toute la vente »,
    liste des devis et fiche du lead. Endpoints réels, aucun mock."""

    def test_liste_fiche_et_encaissements(self):
        partielle = self._facture()
        for montant, statut in (('3000.55', 'encaisse'), ('1000', 'encaisse'),
                                ('2000', 'rejete'), ('500', 'annule_saisie')):
            self._paiement(partielle, montant, statut)
        ligne, _ = self._verifier(partielle, '7999.45', paiements='4000.55')
        recus = sum(Decimal(p['montant']) for p in self._lire('/paiements/?page_size=200')
                    if p['statut'] not in ('rejete', 'annule_saisie'))
        self.assertEqual(Decimal(ligne['montant_paye']), recus)
        retard = self._facture('en_retard')
        self._verifier(retard, '12000.00')
        self.assertEqual(Decimal(self._lire('/factures/kpis/')['total_du']), Decimal('19999.45'))

    def test_retenue_de_garantie_nommee_et_meme_reste_que_les_relances(self):
        facture = self._facture(
            'en_retard', retenue_garantie_mad=Decimal('1200'), date_echeance=date(2026, 1, 5))
        ligne, _ = self._verifier(facture, '10800.00', retenue_garantie='1200.00')
        self.assertEqual(ligne['montant_du'], '12000.00')
        contrat = _contrat('facture_encaissable.json')['exemple_retenue_garantie']
        for cle in ('montant_du', 'montant_exigible', 'decompte', 'encaissable', 'a_relancer'):
            self.assertEqual(ligne[cle], contrat[cle], cle)
        self.assertLessEqual(set(contrat), set(ligne))
        relances = self.api.get(f'{BASE}/relances/').json()
        rangees = relances if isinstance(relances, list) else next(
            v for v in relances.values() if isinstance(v, list) and v)
        self.assertEqual([Decimal(str(r['montant_du'])) for r in rangees], [Decimal('10800')])
        # Tout réglé sauf la retenue : plus rien à payer maintenant.
        self._paiement(facture, '10800')
        self._verifier(facture, '0.00', retenue_garantie='1200.00', paiements='10800.00')
        # Libérée, elle redevient à payer.
        type(facture).objects.filter(pk=facture.pk).update(retenue_liberee_le=date(2026, 12, 1))
        self._verifier(facture, '1200.00', paiements='10800.00')

    def test_chaque_ligne_qui_change_le_reste_est_servie(self):
        from apps.ventes.models import AffectationPaiement, Paiement, RetenueSubie
        facture = self._facture(abandon_montant=Decimal('10'))
        paiement = self._paiement(facture, '1000', escompte_montant=Decimal('20'))
        avance = Paiement.objects.create(
            company=self.company, client=self.client_obj, montant=Decimal('500'),
            statut_affectation=Paiement.StatutAffectation.AFFECTE,
            date_paiement=date(2026, 12, 1), mode=Paiement.Mode.VIREMENT)
        AffectationPaiement.objects.create(
            company=self.company, paiement=avance, facture=facture, montant=Decimal('500'))
        RetenueSubie.objects.create(
            company=self.company, facture=facture, paiement=paiement, taux=Decimal('75'),
            base=Decimal('200'), montant=Decimal('150'))
        self._document('Avoir', 'LigneAvoir', 'avoir', facture, '100')
        self._document('NoteDebit', 'LigneNoteDebit', 'note_debit', facture, '200')
        self._verifier(
            facture, '10440.00', notes_debit='240.00', paiements='1000.00', escomptes='20.00',
            avances='500.00', retenues_subies='150.00', avoirs='120.00', abandons='10.00')

    def test_soldee_sans_paiement_et_trop_percu_s_expliquent(self):
        self._verifier(self._facture('payee'), '0.00', ecart='12000.00')
        trop = self._facture()
        self._paiement(trop, '12500')
        self._verifier(trop, '0.00', paiements='12500.00', ecart='-500.00')

    def test_toute_la_vente_la_liste_des_devis_et_la_fiche_du_lead(self):
        from apps.crm.models import Lead
        from apps.ventes.models import Facture
        from apps.ventes.tests.test_echeancier_somme_total import creer_devis_388
        from apps.ventes.utils.echeancier import creer_facture_tranche
        lead = Lead.objects.create(company=self.company, nom='Squalli', prenom='Hind')
        devis = creer_devis_388(
            self.company, self.user, self.client_obj, 'DEV-MMP-0388', ECHEANCIER,
            lead=lead, date_acceptation=date(2026, 12, 13))
        acompte = creer_facture_tranche(devis, self.user, self.company, None)
        Facture.objects.filter(pk=acompte.pk).update(
            statut='emise', retenue_garantie_mad=Decimal('1000'))
        self._paiement(acompte, '4700')
        self._paiement(acompte, '900', 'rejete')
        ligne, fiche = self._verifier(
            acompte, '9000.00', paiements='4700.00', retenue_garantie='1000.00')
        self.assertEqual(ligne['devis_accepte_le'], '2026-12-13')
        bloc = fiche['situation_vente']
        du_devis = next(d for d in self._lire('/devis/?page_size=50') if d['id'] == devis.pk)['vente']
        du_lead = next(d for d in self._lire(f'/api/django/crm/leads/{lead.pk}/')['devis']
                       if d['id'] == devis.pk)['vente']
        for cle in ('emis_ttc', 'paye_ttc', 'reste_a_payer_ttc'):
            self.assertEqual({bloc[cle], du_devis[cle], du_lead[cle]}, {bloc[cle]}, cle)
        self.assertEqual(Decimal(bloc['emis_ttc']), Decimal(ligne['total_ttc']))
        self.assertEqual(Decimal(bloc['paye_ttc']), Decimal(ligne['montant_paye']))
        # Le reste de la VENTE = reste de la facture + sa retenue + ce qui reste à facturer.
        self.assertEqual(
            Decimal(bloc['reste_a_payer_ttc']),
            Decimal(ligne['decompte']['reste']) + Decimal(ligne['decompte']['retenue_garantie'])
            + Decimal(bloc['prix_convenu_ttc']) - Decimal(bloc['emis_ttc']))

    def test_paiement_d_une_facture_porte_le_client_de_sa_facture(self):
        facture = self._facture()
        reponse = self.api.post(
            f'{BASE}/factures/{facture.pk}/enregistrer-paiement/',
            {'montant': '3000', 'date_paiement': '2026-12-05', 'mode': 'virement'}, format='json')
        self.assertIn(reponse.status_code, (200, 201), reponse.content)
        self.assertIsNone(facture.paiements.get().client_id)
        servi = self._lire('/paiements/')[0]
        self.assertEqual((servi['client'], servi['client_nom']),
                         (self.client_obj.pk, 'Squalli Hind'))
        contrat = _contrat('paiement_liste.json')['exemple']
        propres = ('id', 'facture', 'facture_reference', 'client')
        self.assertEqual({c: servi[c] for c in contrat if c not in propres},
                         {c: v for c, v in contrat.items() if c not in propres})


class FileDeRelanceSurLaListeTests(_BancFactures):
    """V-F-02 / page « À faire » — ce que la ligne dit de la relance."""

    def _activite(self, facture, jour, corps='Lien WhatsApp (rappel) généré'):
        from django.utils import timezone

        from apps.ventes.models import FactureActivity
        note = FactureActivity.objects.create(
            company=self.company, facture=facture, kind=FactureActivity.Kind.NOTE, body=corps)
        instant = timezone.make_aware(timezone.datetime(jour.year, jour.month, jour.day, 12))
        FactureActivity.objects.filter(pk=note.pk).update(created_at=instant)

    def test_derniere_relance_preparee_puis_envoyee(self):
        from apps.ventes.models import RelanceLog
        facture = self._facture('en_retard', date_echeance=date(2026, 1, 5))
        self._activite(facture, date(2026, 12, 20), 'Lien WhatsApp (facture) généré')
        ligne = self._ligne(facture)
        self.assertEqual((ligne['derniere_relance'], ligne['message_prepare_le']), (None, None))
        self._activite(facture, date(2026, 12, 21))
        ligne = self._ligne(facture)
        self.assertEqual((ligne['derniere_relance'], ligne['message_prepare_le']), (None, '2026-12-21'))
        envoyee = RelanceLog.objects.create(company=self.company, facture=facture, niveau=1)
        RelanceLog.objects.filter(pk=envoyee.pk).update(date=date(2026, 12, 22))
        ligne = self._ligne(facture)
        self.assertEqual((ligne['derniere_relance'], ligne['message_prepare_le']), ('2026-12-22', None))

    def test_a_relancer_designe_exactement_la_file_de_la_page_a_faire(self):
        from django.utils import timezone

        from apps.facturation.recouvrement import facture_relancable, factures_dues_qs
        passee = {'date_echeance': date(2026, 1, 5)}
        attendue = self._facture('emise', **passee)
        retenue_seule = self._facture('en_retard', retenue_garantie_mad=Decimal('1200'), **passee)
        self._paiement(retenue_seule, '10800')
        self._facture('en_retard', contestee_le=timezone.now(), **passee)
        self._facture('en_retard', exclu_relances=True, **passee)
        self._facture('emise', date_echeance=date(2099, 1, 5))
        self._facture('brouillon', **passee)
        self._facture('payee', **passee)
        servies = {f['id'] for f in self._lire('/factures/?page_size=100') if f['a_relancer']}
        file_du_jour = {f.pk for f in factures_dues_qs(self.user)
                        if f.jours_retard > 0 and facture_relancable(f)[0]}
        self.assertEqual(servies, {attendue.pk})
        self.assertEqual(servies, file_du_jour)

    def test_la_liste_coute_le_meme_nombre_de_requetes(self):
        from apps.ventes.models import RelanceLog

        def compter(n):
            for _ in range(n):
                facture = self._facture('en_retard', date_echeance=date(2026, 1, 5))
                self._activite(facture, date(2026, 12, 21))
                RelanceLog.objects.create(company=self.company, facture=facture, niveau=1)
            with CaptureQueriesContext(connection) as ctx:
                self._lire('/factures/?page_size=100')
            return len(ctx.captured_queries)

        self.assertEqual(compter(2), compter(10))
