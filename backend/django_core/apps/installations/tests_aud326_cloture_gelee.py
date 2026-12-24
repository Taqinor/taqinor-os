"""AUD326 — « Clôturé » est un état gelé : le recul est gardé et journalisé.

Défaut d'origine : `verifier_transition_statut` n'applique de gates QUE si la
destination est strictement en AVANT de l'origine (`j <= i → return []`, « un
recul n'est jamais bloqué ») ; c'est le SEUL gate appliqué à un changement de
statut dans `perform_update`, et aucun champ ne figeait à l'entrée en CLOTURE.
Un chantier CLÔTURÉ (situation soldée, garantie démarrée) repassait donc
« En cours » par un simple `PATCH {"statut": "en_cours"}` de n'importe quel
Responsable, sans motif ni confirmation, même sur une société ayant pleinement
configuré CH2 — pendant que facturation, garantie et parc en aval le
considéraient toujours clos.

Run :
    python manage.py test apps.installations.tests_aud326_cloture_gelee -v2
"""
import itertools

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import AccessToken

from apps.installations.models import Installation

User = get_user_model()
_seq = itertools.count(1)
BASE = '/api/django/installations/chantiers'


def make_company():
    from authentication.models import Company
    n = next(_seq)
    company, _ = Company.objects.get_or_create(
        slug=f'aud326-co-{n}', defaults={'nom': f'AUD326 Co {n}'})
    return company


def auth(user):
    api = APIClient()
    api.credentials(HTTP_AUTHORIZATION=f'Bearer {AccessToken.for_user(user)}')
    return api


def make_responsable(company):
    """Responsable LEGACY (aucun rôle fin) : passe `IsResponsableOrAdmin`,
    ne porte PAS l'autorité Directeur, et voit tous les chantiers (aucun
    marqueur de portée)."""
    return User.objects.create_user(
        username=f'aud326-resp-{next(_seq)}', password='x', company=company,
        role_legacy='responsable')


def make_directeur(company):
    """Directeur : rôle système « Directeur » (porte `journal_activite_voir`,
    le signal le plus discriminant du palier — même règle que
    `views.stage_config.IsDirecteur`)."""
    from apps.roles.models import Role
    from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
    role = Role.objects.create(
        company=company, nom='Directeur', est_systeme=True,
        permissions=list(DIRECTEUR_PERMISSIONS))
    u = User.objects.create_user(
        username=f'aud326-dir-{next(_seq)}', password='x', company=company)
    u.role = role
    u.save(update_fields=['role'])
    return u


class ClotureGeleeTests(TestCase):
    def setUp(self):
        self.company = make_company()
        self.responsable = make_responsable(self.company)
        self.directeur = make_directeur(self.company)
        self.inst = Installation.objects.create(
            company=self.company, reference='AUD326-1',
            statut=Installation.Statut.RECEPTIONNE)
        # Le verrou se pose côté SERVEUR au passage en CLOTURE.
        r = auth(self.responsable).patch(
            f'{BASE}/{self.inst.id}/',
            {'statut': Installation.Statut.CLOTURE}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.inst.refresh_from_db()

    def test_le_verrou_est_pose_a_lentree_en_cloture(self):
        self.assertTrue(self.inst.cloture_verrouillee)

    def test_recul_par_un_responsable_sans_motif_refuse(self):
        """ROUGE avant AUD326 : le PATCH réussissait silencieusement."""
        r = auth(self.responsable).patch(
            f'{BASE}/{self.inst.id}/',
            {'statut': Installation.Statut.EN_COURS}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, Installation.Statut.CLOTURE)
        self.assertTrue(self.inst.cloture_verrouillee)

    def test_recul_par_un_responsable_avec_motif_refuse_quand_meme(self):
        r = auth(self.responsable).patch(
            f'{BASE}/{self.inst.id}/',
            {'statut': Installation.Statut.EN_COURS,
             'motif_reouverture': 'Réserve du client'}, format='json')
        self.assertEqual(r.status_code, 403, r.data)
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, Installation.Statut.CLOTURE)

    def test_recul_par_un_directeur_sans_motif_refuse(self):
        r = auth(self.directeur).patch(
            f'{BASE}/{self.inst.id}/',
            {'statut': Installation.Statut.EN_COURS}, format='json')
        self.assertEqual(r.status_code, 409, r.data)
        self.assertNotIn('passe_outre', r.data)  # sans motif : non marqué
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, Installation.Statut.CLOTURE)

    ENTETE = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}

    @staticmethod
    def _lignes():
        from apps.audit.models import AuditLog
        return AuditLog.objects.filter(
            detail__startswith='Passe-outre du directeur')

    def _rouvrir(self, user, motif_passe_outre=None, **entete):
        corps = {'statut': Installation.Statut.EN_COURS,
                 'notes': 'Note du PATCH',
                 'motif_reouverture': 'Réserve du client sur le raccordement'}
        if motif_passe_outre is not None:
            corps['motif_passe_outre'] = motif_passe_outre
        return auth(user).patch(
            f'{BASE}/{self.inst.id}/', corps, format='json', **entete)

    def test_recul_directeur_entete_sans_motif_409_motif_requis(self):
        """G1 — en-tête sans motif de passe-outre : 409 marqué qui nomme le
        champ à remplir (rangé sous ``statut`` comme les refus voisins) ;
        rien d'écrit, rien d'inscrit."""
        for motif in (None, '  '):
            with self.subTest(motif=motif):
                r = self._rouvrir(self.directeur, motif, **self.ENTETE)
                self.assertEqual(r.status_code, 409, r.data)
                self.assertEqual(r.data['motif_requis'], 'motif_passe_outre')
                self.assertEqual(r.data['passe_outre'], 'directeur')
                self.assertIn('écrivez le motif', str(r.data['statut']))
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, Installation.Statut.CLOTURE)
        self.assertTrue(self.inst.cloture_verrouillee)
        self.assertFalse(self._lignes().exists())

    def test_recul_directeur_sans_entete_409_marque(self):
        """APOD16 (D-CHL5-30) — le Directeur ne rouvre plus d'un geste : refus
        marqué du passe-outre commun, effet annoncé, rien d'écrit (ni le
        statut, ni un autre champ du même PATCH, ni le journal)."""
        notes_avant = self.inst.notes
        r = self._rouvrir(self.directeur)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertIn('CLÔTURÉ', r.data['detail'])
        self.assertIn(
            'facturation, garantie et parc en aval le considèrent clos',
            r.data['passe_outre_effet'])
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, Installation.Statut.CLOTURE)
        self.assertTrue(self.inst.cloture_verrouillee)
        self.assertEqual(self.inst.notes, notes_avant)
        self.assertFalse(self._lignes().exists())

    def test_recul_equipe_refuse_meme_avec_l_entete(self):
        """APOD16 — l'en-tête ne donne rien à l'équipe : même 403, non
        marqué, aucune ligne au journal."""
        r = self._rouvrir(self.responsable, 'Erreur de clôture', **self.ENTETE)
        self.assertEqual(r.status_code, 403, r.data)
        self.assertNotIn('passe_outre', r.data)
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, Installation.Statut.CLOTURE)
        self.assertFalse(self._lignes().exists())

    def test_recul_directeur_motive_passe_et_est_journalise_distinctement(self):
        r = self._rouvrir(self.directeur, 'Erreur de clôture', **self.ENTETE)
        self.assertEqual(r.status_code, 200, r.data)
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.statut, Installation.Statut.EN_COURS)
        self.assertFalse(self.inst.cloture_verrouillee)
        ligne = self._lignes().get()  # APOD16 — ligne au journal central
        self.assertIn(self.inst.reference, ligne.detail)
        self.assertEqual(ligne.user, self.directeur)
        # G1 — les DEUX motifs sont au journal : celui de la réouverture et
        # celui écrit dans le dialogue de passe-outre.
        self.assertIn('motif de réouverture : Réserve du client', ligne.detail)
        self.assertIn('— motif : Erreur de clôture', ligne.detail)
        notes = [a.body or '' for a in self.inst.activites.all()]
        self.assertTrue(
            any('rouvert' in n and 'Réserve du client' in n for n in notes),
            notes)

    def test_le_verrou_nest_pas_desarmable_par_patch(self):
        r = auth(self.directeur).patch(
            f'{BASE}/{self.inst.id}/',
            {'cloture_verrouillee': False}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.inst.refresh_from_db()
        self.assertTrue(self.inst.cloture_verrouillee)

    def test_un_chantier_non_clos_recule_librement(self):
        """Comportement historique intact hors CLOTURE."""
        autre = Installation.objects.create(
            company=self.company, reference='AUD326-2',
            statut=Installation.Statut.INSTALLE)
        r = auth(self.responsable).patch(
            f'{BASE}/{autre.id}/',
            {'statut': Installation.Statut.EN_COURS}, format='json')
        self.assertEqual(r.status_code, 200, r.data)


class AnnulationChantierClotureTests(TestCase):
    """CHT2 — le gel AUD326 s'étend à l'ANNULATION.

    Défaut d'origine : le verrou ne gardait QUE le changement de `statut`.
    L'action `annuler` pose un DRAPEAU orthogonal (elle ne passe donc jamais
    par `changer_statut_chantier`) et échappait entièrement au gel : n'importe
    quel Responsable annulait un chantier CLÔTURÉ sans motif ni autorité, ce
    qui libérait ses réservations de stock restantes et soldait ses
    interventions ouvertes — sur une affaire soldée, garantie démarrée.

    Mêmes deux conditions cumulées que la réouverture (motif + Directeur) et
    même répartition HTTP : 400 quand le motif manque, 403 quand l'autorité
    manque. Hors clôture, l'annulation reste inchangée.
    """

    def setUp(self):
        from apps.installations.models import StockReservation
        from apps.stock.models import Produit
        self.company = make_company()
        self.responsable = make_responsable(self.company)
        self.directeur = make_directeur(self.company)
        self.inst = Installation.objects.create(
            company=self.company, reference=f'CHT2-{next(_seq)}',
            statut=Installation.Statut.CLOTURE, cloture_verrouillee=True)
        self.produit = Produit.objects.create(
            company=self.company, nom=f'Panneau CHT2 {next(_seq)}',
            prix_vente=1500, prix_achat=0)
        self.reservation = StockReservation.objects.create(
            company=self.company, installation=self.inst,
            produit=self.produit, quantite=12)

    def _annuler(self, user, payload):
        return auth(user).post(
            f'{BASE}/{self.inst.id}/annuler/', payload, format='json')

    def test_annulation_par_un_responsable_motive_refusee(self):
        """ROUGE avant CHT2 : l'annulation passait et libérait le stock."""
        r = self._annuler(self.responsable, {'motif': 'Client se rétracte'})
        self.assertEqual(r.status_code, 403, r.data)
        self.inst.refresh_from_db()
        self.assertFalse(self.inst.annule)
        self.assertIsNone(self.inst.motif_annulation)
        # Les effets de l'annulation n'ont PAS eu lieu : la réservation est
        # restée engagée — c'est elle que le refus protège.
        self.reservation.refresh_from_db()
        self.assertTrue(self.reservation.active)
        self.assertFalse(self.reservation.consomme)

    def test_annulation_sans_motif_refusee(self):
        for user in (self.responsable, self.directeur):
            with self.subTest(user=user.username):
                r = self._annuler(user, {})
                self.assertEqual(r.status_code, 400, r.data)
                self.assertNotIn('passe_outre', r.data)
                self.inst.refresh_from_db()
                self.assertFalse(self.inst.annule)
                self.reservation.refresh_from_db()
                self.assertTrue(self.reservation.active)

    ENTETE = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}

    @staticmethod
    def _lignes():
        from apps.audit.models import AuditLog
        return AuditLog.objects.filter(
            detail__startswith='Passe-outre du directeur')

    def test_annulation_directeur_sans_entete_409_marque(self):
        """APOD16 — le Directeur ne passe plus directement : refus marqué du
        passe-outre commun, effet annoncé, rien d'écrit."""
        r = self._annuler(
            self.directeur, {'motif': 'Sinistre — reprise intégrale'})
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertIn('CLÔTURÉ', r.data['detail'])
        self.assertIn(
            'facturation, garantie et parc en aval le considèrent clos',
            r.data['passe_outre_effet'])
        self.inst.refresh_from_db()
        self.assertFalse(self.inst.annule)
        self.assertIsNone(self.inst.motif_annulation)
        self.reservation.refresh_from_db()
        self.assertTrue(self.reservation.active)
        self.assertFalse(self._lignes().exists())

    def test_annulation_equipe_refusee_meme_avec_l_entete(self):
        """APOD16 — l'en-tête ne donne rien à l'équipe : même 403, non
        marqué, aucune ligne au journal."""
        r = auth(self.responsable).post(
            f'{BASE}/{self.inst.id}/annuler/',
            {'motif': 'Client se rétracte',
             'motif_passe_outre': 'Dossier repris'}, format='json',
            **self.ENTETE)
        self.assertEqual(r.status_code, 403, r.data)
        self.assertNotIn('passe_outre', r.data)
        self.inst.refresh_from_db()
        self.assertFalse(self.inst.annule)
        self.assertFalse(self._lignes().exists())

    def test_annulation_entete_sans_motif_409_motif_requis(self):
        """G1 — en-tête sans motif de passe-outre : 409 marqué qui nomme le
        champ à remplir ; rien d'annulé, rien d'inscrit."""
        r = auth(self.directeur).post(
            f'{BASE}/{self.inst.id}/annuler/',
            {'motif': 'Sinistre — reprise intégrale'}, format='json',
            **self.ENTETE)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['motif_requis'], 'motif_passe_outre')
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertIn('écrivez le motif', r.data['detail'])
        self.inst.refresh_from_db()
        self.assertFalse(self.inst.annule)
        self.reservation.refresh_from_db()
        self.assertTrue(self.reservation.active)
        self.assertFalse(self._lignes().exists())

    def test_annulation_directeur_motivee_passe_et_est_journalisee(self):
        r = auth(self.directeur).post(
            f'{BASE}/{self.inst.id}/annuler/',
            {'motif': 'Sinistre — reprise intégrale',
             'motif_passe_outre': 'Dossier repris'}, format='json',
            **self.ENTETE)
        self.assertEqual(r.status_code, 200, r.data)
        ligne = self._lignes().get()  # APOD16 — ligne au journal central
        self.assertIn(self.inst.reference, ligne.detail)
        self.assertEqual(ligne.user, self.directeur)
        self.assertIn("motif d'annulation : Sinistre", ligne.detail)
        self.assertIn('— motif : Dossier repris', ligne.detail)
        self.inst.refresh_from_db()
        self.assertTrue(self.inst.annule)
        self.assertEqual(
            self.inst.motif_annulation, 'Sinistre — reprise intégrale')
        notes = [a.body or '' for a in self.inst.activites.all()]
        self.assertTrue(
            any('annulé' in n and 'Sinistre' in n for n in notes), notes)
        # Une fois le gel franchi, les effets historiques tournent bien : la
        # réservation non consommée est libérée.
        self.reservation.refresh_from_db()
        self.assertFalse(self.reservation.active)

    def test_un_chantier_non_clos_sannule_comme_avant(self):
        """Comportement historique intact hors clôture : ni motif ni autorité
        exigés, et les réservations sont libérées comme toujours."""
        from apps.installations.models import StockReservation
        autre = Installation.objects.create(
            company=self.company, reference=f'CHT2-libre-{next(_seq)}',
            statut=Installation.Statut.INSTALLE)
        resa = StockReservation.objects.create(
            company=self.company, installation=autre,
            produit=self.produit, quantite=4)
        r = auth(self.responsable).post(
            f'{BASE}/{autre.id}/annuler/', {}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        autre.refresh_from_db()
        self.assertTrue(autre.annule)
        self.assertIsNone(autre.motif_annulation)
        resa.refresh_from_db()
        self.assertFalse(resa.active)


class ChampsGelesPasseOutreTests(TestCase):
    """Le directeur peut tout (règle fondateur du 03/12/2026) — les champs
    gelés d'un chantier clôturé (CHT3 : puissance, client) restent refusés à
    l'équipe (400 historique) ; le Directeur reçoit un 409 marqué
    ``passe_outre`` et les modifie avec l'en-tête, ligne au journal."""

    ENTETE = {'HTTP_X_TAQINOR_PASSE_OUTRE': 'directeur'}

    def setUp(self):
        from decimal import Decimal
        from apps.crm.models import Client
        self.company = make_company()
        self.responsable = make_responsable(self.company)
        self.directeur = make_directeur(self.company)
        self.client_a = Client.objects.create(
            company=self.company, nom='Client', prenom='A',
            email=f'po-a-{next(_seq)}@example.invalid')
        self.client_b = Client.objects.create(
            company=self.company, nom='Client', prenom='B',
            email=f'po-b-{next(_seq)}@example.invalid')
        self.inst = Installation.objects.create(
            company=self.company, reference=f'AUD326-PO-{next(_seq)}',
            client=self.client_a, statut=Installation.Statut.CLOTURE,
            cloture_verrouillee=True, puissance_installee_kwc=Decimal('6.50'))

    def _patch(self, user, corps, **entete):
        return auth(user).patch(
            f'{BASE}/{self.inst.id}/', corps, format='json', **entete)

    @staticmethod
    def _lignes():
        from apps.audit.models import AuditLog
        return AuditLog.objects.filter(
            detail__startswith='Passe-outre du directeur')

    def test_equipe_refusee_comme_avant_meme_avec_l_entete(self):
        from decimal import Decimal
        for entete in ({}, self.ENTETE):
            with self.subTest(entete=bool(entete)):
                r = self._patch(self.responsable,
                                {'puissance_installee_kwc': '7'}, **entete)
                self.assertEqual(r.status_code, 400, r.data)
                self.assertIn('Chantier clôturé', str(r.data))
                self.assertNotIn('passe_outre', r.data)
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.puissance_installee_kwc, Decimal('6.50'))
        self.assertFalse(self._lignes().exists())

    def test_directeur_sans_entete_refus_marque(self):
        from decimal import Decimal
        r = self._patch(self.directeur, {'puissance_installee_kwc': '7'})
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        self.assertIn('Chantier clôturé', r.data['detail'])
        self.assertIn('puissance installée', r.data['passe_outre_effet'])
        self.assertIn('6.50', r.data['passe_outre_effet'])
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.puissance_installee_kwc, Decimal('6.50'))
        self.assertFalse(self._lignes().exists())

    def _deposer(self, nom, source_type, source_id, partage=True):
        """Un document du chantier déposé en GED (pointeur vide : aucun
        stockage), partagé ou non au portail du client A."""
        from apps.ged import services as ged_services
        document, _cree = ged_services.deposit_document(
            company=self.company, nom=nom, source_type=source_type,
            source_id=source_id, cabinet_nom='Chantiers',
            folder_nom=self.inst.reference)
        if partage:
            ged_services.partager_document_avec_client_portail(
                document, self.client_a.pk)
        return document

    def test_client_change_l_effet_nomme_les_documents_remis(self):
        """APOD14 — avant « Passer outre », l'effet nomme chaque document du
        chantier déjà au portail de l'ancien client (PV, BL, acte signé) ; un
        document non partagé n'y est pas ; rien n'est écrit."""
        from apps.documents import builders
        from apps.documents.contrats import services as contrats
        from apps.documents.models import ActeContractuel
        ref = self.inst.reference
        self._deposer(f'PV de réception {ref}', builders.SOURCE_PV_RECEPTION,
                      self.inst.pk)
        self._deposer(f'Bon de livraison {ref}',
                      builders.SOURCE_BON_LIVRAISON, self.inst.pk)
        self._deposer(f'PV de réception définitive {ref}',
                      builders.SOURCE_PV_RECEPTION_DEFINITIVE, self.inst.pk,
                      partage=False)
        acte, _cree = ActeContractuel.objects.get_or_create(
            company=self.company, chantier=self.inst,
            type=ActeContractuel.Type.CONTRAT_INSTALLATION,
            defaults={'reference': f'CTR-{ref}',
                      'statut': ActeContractuel.Statut.SIGNE})
        self._deposer(f"Contrat d'installation {acte.reference}",
                      contrats.source_ged(acte), acte.pk)

        r = self._patch(self.directeur, {'client': self.client_b.pk})
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        effet = r.data['passe_outre_effet']
        self.assertIn(f'client : {self.client_a} → {self.client_b}', effet)
        debut, _sep, remis = effet.partition(
            f'Déjà remis à {self.client_a} sur son portail : ')
        self.assertTrue(_sep, effet)
        self.assertIn('client :', debut)
        self.assertIn(f'PV de réception {ref}', remis)
        self.assertIn(f'Bon de livraison {ref}', remis)
        self.assertIn(f"Contrat d'installation {acte.reference}", remis)
        self.assertNotIn('définitive', remis)  # déposé, jamais partagé
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.client_id, self.client_a.pk)
        self.assertFalse(self._lignes().exists())
        # L'équipe garde son 400, sans effet ni marque.
        r = self._patch(self.responsable, {'client': self.client_b.pk})
        self.assertEqual(r.status_code, 400, r.data)
        self.assertNotIn('passe_outre_effet', r.data)
        self.assertIn('Chantier clôturé — champ gelé', str(r.data))
        self.assertNotIn('passe_outre', r.data)
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.client_id, self.client_a.pk)

    def test_document_redepose_apres_corbeille_est_nomme(self):
        """Critique du lot 4 (M1) — un PV mis à la corbeille puis redéposé :
        le document VIVANT, partagé à l'ancien client, est nommé ; celui de
        la corbeille ne l'est pas."""
        from django.utils import timezone

        from apps.documents import builders
        from apps.ged import services as ged_services
        ref = self.inst.reference
        ancien = self._deposer(f'PV de réception {ref} (ancien)',
                               builders.SOURCE_PV_RECEPTION, self.inst.pk)
        type(ancien).objects.filter(pk=ancien.pk).update(
            supprime_le=timezone.now())
        vivant, cree = ged_services.deposit_document(
            company=self.company, nom=f'PV de réception {ref}',
            source_type=builders.SOURCE_PV_RECEPTION, source_id=self.inst.pk,
            cabinet_nom='Chantiers', folder_nom=ref,
            versionner_si_modifie=True)
        self.assertTrue(cree)
        self.assertNotEqual(vivant.pk, ancien.pk)
        ged_services.partager_document_avec_client_portail(
            vivant, self.client_a.pk)
        r = self._patch(self.directeur, {'client': self.client_b.pk})
        self.assertEqual(r.status_code, 409, r.data)
        effet = r.data['passe_outre_effet']
        self.assertIn(f'sur son portail : PV de réception {ref}.', effet)
        self.assertNotIn('(ancien)', effet)

    def test_client_change_sans_document_partage_phrase_absente(self):
        """APOD14 — aucun document au portail de l'ancien client : l'effet dit
        le changement de client, sans la phrase « Déjà remis »."""
        from apps.documents import builders
        self._deposer(f'PV de réception {self.inst.reference}',
                      builders.SOURCE_PV_RECEPTION, self.inst.pk,
                      partage=False)
        r = self._patch(self.directeur, {'client': self.client_b.pk})
        self.assertEqual(r.status_code, 409, r.data)
        effet = r.data['passe_outre_effet']
        self.assertIn(f'client : {self.client_a} → {self.client_b}', effet)
        self.assertNotIn('Déjà remis', effet)
        # Un autre champ gelé seul ne lit aucun document.
        r = self._patch(self.directeur, {'puissance_installee_kwc': '7'})
        self.assertNotIn('Déjà remis', r.data['passe_outre_effet'])

    def test_directeur_entete_sans_motif_409_motif_requis(self):
        """G1 — champs gelés : l'en-tête sans motif écrit rend un 409 marqué
        qui nomme le champ à remplir et rappelle l'effet ; rien d'écrit."""
        from decimal import Decimal
        for corps in ({}, {'motif_passe_outre': ' '}):
            with self.subTest(corps=corps):
                r = self._patch(
                    self.directeur,
                    {'puissance_installee_kwc': '7', **corps}, **self.ENTETE)
                self.assertEqual(r.status_code, 409, r.data)
                self.assertEqual(r.data['motif_requis'], 'motif_passe_outre')
                self.assertEqual(r.data['passe_outre'], 'directeur')
                self.assertIn('écrivez le motif', r.data['detail'])
                self.assertIn('puissance installée',
                              r.data['passe_outre_effet'])
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.puissance_installee_kwc, Decimal('6.50'))
        self.assertFalse(self._lignes().exists())

    def test_client_et_reouverture_un_seul_passe_outre_une_seule_ligne(self):
        """M3 — un PATCH qui change le client ET rouvre le chantier : le
        premier refus annonce les DEUX effets, et le oui motivé laisse UNE
        ligne au journal qui nomme les deux gestes."""
        corps = {'client': self.client_b.id,
                 'statut': Installation.Statut.EN_COURS,
                 'motif_reouverture': 'Réserve du client'}
        r = self._patch(self.directeur, corps)
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['passe_outre'], 'directeur')
        effet = r.data['passe_outre_effet']
        self.assertIn('client :', effet)
        self.assertIn('sera rouvert', effet)
        r = self._patch(
            self.directeur,
            {**corps, 'motif_passe_outre': 'Vente reprise par B'},
            **self.ENTETE)
        self.assertEqual(r.status_code, 200, r.data)
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.client_id, self.client_b.id)
        self.assertEqual(self.inst.statut, Installation.Statut.EN_COURS)
        ligne = self._lignes().get()  # une seule
        self.assertIn('Réouverture du chantier clôturé', ligne.detail)
        self.assertIn('Modification des champs gelés', ligne.detail)
        self.assertIn('— motif : Vente reprise par B', ligne.detail)
        self.assertEqual({c['field'] for c in ligne.changes},
                         {'client', 'statut'})

    def test_directeur_avec_entete_modifie_et_journalise(self):
        from decimal import Decimal
        r = self._patch(self.directeur,
                        {'puissance_installee_kwc': '7',
                         'client': self.client_b.id,
                         'motif_passe_outre': 'Vente reprise par B'},
                        **self.ENTETE)
        self.assertEqual(r.status_code, 200, r.data)
        self.inst.refresh_from_db()
        self.assertEqual(self.inst.puissance_installee_kwc, Decimal('7'))
        self.assertEqual(self.inst.client_id, self.client_b.id)
        # Le chantier reste clôturé et verrouillé.
        self.assertEqual(self.inst.statut, Installation.Statut.CLOTURE)
        self.assertTrue(self.inst.cloture_verrouillee)
        ligne = self._lignes().get()
        self.assertIn(self.inst.reference, ligne.detail)
        self.assertEqual(ligne.user, self.directeur)
        self.assertIn('— motif : Vente reprise par B', ligne.detail)
        changes = {c['field']: c for c in ligne.changes}
        self.assertEqual(changes['puissance_installee_kwc']['old'], '6.50')
        self.assertEqual(
            Decimal(changes['puissance_installee_kwc']['new']), Decimal('7'))
        self.assertEqual(changes['client']['old'], self.client_a.id)
        self.assertEqual(changes['client']['new'], self.client_b.id)

    def test_directeur_valeur_inchangee_sans_dialogue(self):
        """ACHT58 intact : une valeur identique ne déclenche aucun refus."""
        r = self._patch(self.directeur, {'puissance_installee_kwc': '6.5',
                                         'notes': 'ok'})
        self.assertEqual(r.status_code, 200, r.data)
        self.assertFalse(self._lignes().exists())
