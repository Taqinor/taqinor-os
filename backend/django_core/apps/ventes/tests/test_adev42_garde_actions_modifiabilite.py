"""ADEV42 (C-ADEV-040) — garde de CLASSE : toute ``@action`` d'ÉCRITURE
(POST/PATCH/PUT/DELETE) de ``DevisViewSet`` et de ses mixins (dont
``views/devis_calepinage.py``) passe par le prédicat de modifiabilité
(``_refus_modifiabilite`` → 409) ou figure dans une exemption NOMMÉE et
justifiée.

* les actions sont DÉCOUVERTES par introspection (``get_extra_actions()`` +
  les écritures standard ``update``/``partial_update``/``destroy``) ;
* une action d'écriture nouvelle, ni gardée ni exemptée, est NOMMÉE par
  ``test_toute_action_ecriture_classee`` ;
* chaque action gardée est APPELÉE pour de vrai sur un devis ACCEPTÉ et doit
  répondre 409 (exécution, pas lecture du source) ; chaque refus historique
  en 400 (contrats QJR588 / QJR557) est rejoué et doit
  répondre 400 ; dans tous les cas le devis relu est identique.

Test-du-test : retirer la garde de ``conception_electrique`` (POST) ⇒
``test_toute_action_ecriture_gardee`` la nomme (200 au lieu de 409).
Complémentaire de ``test_actions_devis_ont_appelant.py`` (autre classe).
"""
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient

from apps.crm.models import Client
from apps.stock.models import Produit
from apps.ventes.models import Devis, DevisActivity, LigneDevis, LotDevis
from apps.ventes.views import DevisViewSet
from authentication.models import Company

__import__('apps.ventes.urls')  # actions greffées

User = get_user_model()
BASE = '/api/django/ventes/devis/'
ECRITURES = ('post', 'put', 'patch', 'delete')

#: Actions GARDÉES par ``_refus_modifiabilite`` : (verbe, corps) rejoués sur
#: un devis ACCEPTÉ → 409. Le corps suffit à franchir les contrôles de forme
#: qui précèdent la garde.
GARDEES_409 = {
    'sync_layout': [('post', {'result': {'panels': 9, 'kwc': 4.95}})],
    'conception_electrique': [('post', {})],
    'simuler': [('post', {})],
    'ajouter_boq_electrique': [('post', {})],
    'layout': [('post', {'result': {'panels': 9}})],
    'roof_image': [('post', {})],
    'lots': [('post', {'nom_lot': 'Lot A'})],
    'replace_lines': [('post', {'lignes': []})],
    'etude_params': [('patch', {'note_interne': 'x'})],
    'offres_tailles_config': [('patch', {})],
    'offres_tailles_regenerer': [('post', {})],
    'overrides': [('patch', {})],
    'override_regenerer': [('delete', {})],
    'destroy': [('delete', {})],
    # CI #997 — en-tête figé : garde ``_gardes_mise_a_jour`` (même prédicat
    # ENTETE), refus d'état 409 {statut} — plus 400.
    'partial_update': [('patch', {'note': 'Retouche'})],
    'update': [('put', {'note': 'Retouche'})],
    # CI #997 fuzz — les trois refus HISTORIQUES en 400 (même prédicat)
    # sont des refus d'état : 409, corps inchangé (devis_fige, QJR557).
    'reappliquer_lead': [('post', {})],
    'acquitter_derive': [('post', {})],
    'offres_tailles_appliquer': [('post', {'cle': 'recommande'})],
    # CADV82 — garde de statut propre (seul un ENVOYÉ se prolonge) : 409
    # ``{detail, code: 'statut'}``, rien d'écrit.
    'prolonger_validite': [('post', {'date': '2027-01-10'})],
    # VAD7 — « mets-lui N panneaux » : refus d'état 409 ``revision_possible``
    # par le MÊME prédicat unique (``domain/modifiabilite.verdict(devis,
    # TAILLE)``, via ``taille_assistant.refus_de_statut``) avant toute écriture.
    'assistant_taille': [('post', {
        'nb_panneaux': 9, 'ancien_total_ttc': '10800',
        'nouveau_total_ttc': '10800'})],
    # 20/11/2026 — les lignes changées par l'assistant : même prédicat
    # unique (geste LIGNES, ``lignes_assistant.refus_de_statut``), refus 409
    # ``revision_possible`` AVANT toute lecture de ligne ou de produit.
    'assistant_lignes_ajouter': [('post', {'produit': 1, 'quantite': 2})],
    'assistant_lignes_modifier': [('post', {'ligne': 1, 'quantite': 2})],
    'assistant_lignes_supprimer': [('post', {'ligne': 1})],
    'assistant_lignes_remplacer': [('post', {'ligne': 1, 'produit': 1})],
}

#: Écritures LÉGITIMES sur un devis accepté (elles ne modifient pas son
#: contenu, ou sont le geste de cycle lui-même) — exemptions NOMMÉES.
EXEMPTEES = {
    'accepter': 'geste de cycle (garde geste_cycle_permis, ADEV7).',
    'refuser': 'geste de cycle (garde geste_cycle_permis, ADEV7).',
    'reviser': 'LE geste attendu sur un accepté : crée la V+1.',
    'renouveler': 'crée un nouveau devis (renouvellement).',
    'dupliquer': 'crée une copie brouillon indépendante.',
    'dupliquer_variante': 'crée des copies brouillon (variantes).',
    'dupliquer_variante_gamme': 'crée la sœur de gamme (brouillon).',
    'save_preset': 'enregistre un modèle de la société.',
    'noter': 'note au chatter, contenu du devis inchangé.',
    'share_link': 'lien client (envoi), contenu inchangé.',
    'envoyer_email': 'renvoi au client, contenu inchangé.',
    'envoyer_exemple': "envoi à blanc d'un devis d'exemple, contenu inchangé.",
    'whatsapp': 'envoi WhatsApp, contenu inchangé.',
    'whatsapp_preview': 'aperçu du message, aucune écriture du devis.',
    'pdf_partage': 'rendu PDF partagé (règle #4 : le moteur rend).',
    'revoquer_lien_public': 'révoque le lien client.',
    'contacter_superieur': 'demande au supérieur (notification).',
    'approuver_remise': 'approbation administrateur, contenu inchangé.',
    'generer_pdf': 'rendu PDF (règle #4 : le moteur rend seulement).',
    'proforma_pdf': 'rendu de la proforma.',
    'convertir_en_bc': 'aval d’un accepté (BonCommande).',
    'generer_facture': 'aval d’un accepté (facture).',
    'facturer_complet': 'aval d’un accepté (factures).',
    # VNT31 — « Facturer la vente » : aval d'un accepté ; une version
    # REMPLACÉE est refusée par le service (``_exiger_vente_en_jeu`` :
    # 409 ``corps_version_remplacee``), jamais par _refus_modifiabilite.
    'facturer': 'aval d’un accepté (facture de la vente, VNT31).',
    # ATOT62 — avoir de révision d'une vente acceptée : n'écrit que l'aval
    # financier (avoir), refuse lui-même hors accepté actif (409 nommé).
    'confirmer_avoir_revision': 'aval d’un accepté (avoir de révision, ATOT62).',
    # VNT60 — gestes d'une vente acceptée : « Prix négocié » crée la V2 par
    # ``reviser_devis`` (le contenu de l'accepté ne change pas) ; la demande
    # de signature d'avenant pose un lien et une tâche, rien d'autre.
    'prix_negocie': 'crée et accepte la V2 négociée (VNT59), V1 inchangée.',
    'avenant_demander_signature': 'lien client + tâche crm, contenu inchangé.',
    # VNT66 — le geste ÉCHÉANCIER est PERMIS sur un accepté (VNT25) : sa garde
    # est ``controler_echeancier_vente`` (tranches couvertes inchangées).
    'echeancier_vente': 'geste ÉCHÉANCIER (VNT25), permis sur un accepté.',
    # detail=False — ne visent aucun devis existant.
    'atomic': 'création d’un NOUVEAU devis (detail=False).',
    'auto': 'création d’un NOUVEAU devis (detail=False).',
    'composition': 'aperçu à blanc, aucune écriture (detail=False).',
    'from_layout': 'création d’un NOUVEAU devis (detail=False).',
    'variante_config': 'réglage de la société (detail=False).',
    'ranger_brouillons': 'ne vise que de vieux BROUILLONS (tout autre statut est ignoré), pose la seule date de rangement.',
}


def _ecritures_decouvertes():
    """``{nom: url_path}`` des actions d'écriture du viewset (+ standard)."""
    trouvees = {}
    for action in DevisViewSet.get_extra_actions():
        if any(m in ECRITURES for m in action.mapping):
            trouvees[action.__name__] = action.url_path
    for nom in ('update', 'partial_update', 'destroy'):
        if hasattr(DevisViewSet, nom):
            trouvees[nom] = None
    return trouvees


class GardeActionsModifiabiliteTests(TestCase):

    def setUp(self):
        self.company = Company.objects.create(
            nom='Taqinor ADEV42', slug='taqinor-adev42')
        self.user = User.objects.create_user(
            username='adev42-admin', password='x', company=self.company,
            role_legacy='admin')
        client = Client.objects.create(
            company=self.company, nom='Client', prenom='ADEV42',
            telephone='+212661542042')
        produit = Produit.objects.create(
            company=self.company, nom='Panneau ADEV42 710W', sku='ADEV42-PV',
            prix_vente=Decimal('1000'), prix_achat=Decimal('700'),
            quantite_stock=100)
        self.devis = Devis.objects.create(
            company=self.company, reference='DEV-ADEV42-0001', client=client,
            created_by=self.user, taux_tva=Decimal('20'),
            statut=Devis.Statut.ACCEPTE,
            roof_layout={'result': {'panels': 9, 'kwc': 4.95}},
            electrical_design={'bom': [{'designation': 'Câble', 'q': 1}]})
        LigneDevis.objects.create(
            devis=self.devis, produit=produit, designation=produit.nom,
            quantite=Decimal('9'), prix_unitaire=Decimal('1000'),
            remise=Decimal('0'))
        self.api = APIClient()
        self.api.raise_request_exception = False
        self.api.force_authenticate(self.user)

    def _instantane(self):
        return {
            'devis': Devis.objects.filter(pk=self.devis.pk).values().first(),
            'lignes': list(LigneDevis.objects.filter(devis_id=self.devis.pk)
                           .order_by('pk').values()),
            'lots': LotDevis.objects.filter(devis_id=self.devis.pk).count(),
            'activites': DevisActivity.objects.filter(
                devis_id=self.devis.pk).count(),
        }

    def _url(self, url_path):
        if url_path is None:
            return f'{BASE}{self.devis.pk}/'
        url_path = url_path.replace('(?P<chemin>[^/]+)', 'scenario')
        return f'{BASE}{self.devis.pk}/{url_path}/'

    def _jouer(self, table, attendu):
        decouvertes = _ecritures_decouvertes()
        ecarts = []
        for nom, appels in table.items():
            for verbe, corps in appels:
                resp = getattr(self.api, verbe)(
                    self._url(decouvertes[nom]), corps, format='json')
                if resp.status_code != attendu:
                    ecarts.append(
                        f'{nom} {verbe.upper()} → {resp.status_code} '
                        f'(attendu {attendu}) '
                        f'{getattr(resp, "content", b"")[:160]!r}')
        return ecarts

    def test_toute_action_ecriture_classee(self):
        decouvertes = _ecritures_decouvertes()
        classees = set(GARDEES_409) | set(EXEMPTEES)
        non_classees = sorted(set(decouvertes) - classees)
        self.assertEqual(
            non_classees, [],
            'action d’écriture de DevisViewSet ni gardée par '
            '_refus_modifiabilite (GARDEES_409) ni exemptée avec sa raison '
            '(EXEMPTEES)')
        perimees = sorted(classees - set(decouvertes))
        self.assertEqual(perimees, [],
                         'entrée de la garde pour une action disparue')

    def test_toute_action_ecriture_gardee(self):
        avant = self._instantane()
        ecarts = self._jouer(GARDEES_409, 409)
        self.assertEqual(ecarts, [], '\n'.join(ecarts))
        # Aucun geste refusé n'a écrit (statut LU, jamais écrit — règle #4).
        self.assertEqual(self._instantane(), avant)

    def test_admin_devis_accepte_en_lecture_seule(self):
        """ATOT52 — /admin/ lit le verdict de modifiabilité : un superutilisateur
        ne change ni lignes, ni remise, ni taux, ni statut, ni option d'un devis
        accepté ; un brouillon reste éditable (champs et inline)."""
        from django.contrib import admin as dj_admin
        from django.test import RequestFactory

        from apps.ventes.admin import DevisAdmin, LigneDevisInline
        root = User.objects.create_user(
            username='adev42-root', password='x', company=self.company,
            is_staff=True, is_superuser=True)
        ligne = self.devis.lignes.get()
        avant = self._instantane()
        self.client.force_login(root)
        url = reverse('admin:ventes_devis_change', args=[self.devis.pk])
        reponse = self.client.post(url, {
            'remise_globale': '50', 'taux_tva': '10', 'statut': 'brouillon',
            'option_acceptee': 'sans_batterie',
            'lignes-TOTAL_FORMS': '1', 'lignes-INITIAL_FORMS': '1',
            'lignes-MIN_NUM_FORMS': '0', 'lignes-MAX_NUM_FORMS': '1000',
            'lignes-0-id': str(ligne.pk), 'lignes-0-devis': str(self.devis.pk),
            'lignes-0-quantite': '99',
        })
        self.assertEqual(reponse.status_code, 403)
        self.assertEqual(self._instantane(), avant)
        # La fiche reste CONSULTABLE (lecture seule), jamais introuvable.
        self.assertEqual(self.client.get(url).status_code, 200)
        # Brouillon : champs et inline restent éditables.
        brouillon = Devis.objects.create(
            company=self.company, reference='DEV-ADEV42-0002',
            client=self.devis.client, created_by=self.user)
        requete = RequestFactory().get('/admin/')
        requete.user = root
        modele = DevisAdmin(Devis, dj_admin.site)
        self.assertNotIn('remise_globale',
                         modele.get_readonly_fields(requete, brouillon))
        self.assertIn('remise_globale',
                      modele.get_readonly_fields(requete, self.devis))
        inline = LigneDevisInline(Devis, dj_admin.site)
        self.assertTrue(inline.has_add_permission(requete, brouillon))
        self.assertFalse(inline.has_add_permission(requete, self.devis))
        self.assertFalse(inline.has_delete_permission(requete, self.devis))

    def test_admin_devis_signe_et_bc_livre_jamais_supprimes(self):
        """APOD39 — /admin/ ne supprime ni un devis signé, ni un bon de
        commande livré (fiche, suppression directe, suppression en masse) ;
        un brouillon dont rien ne dépend se supprime toujours."""
        from django.contrib import admin as dj_admin
        from django.core.exceptions import PermissionDenied
        from django.test import RequestFactory
        from django.utils import timezone

        from apps.ventes.admin import BonCommandeAdmin, DevisAdmin
        from apps.ventes.models import BonCommande, DevisSignature
        requete = RequestFactory().get('/admin/')
        requete.user = User.objects.create_user(
            username='adev42-root-suppr', password='x', company=self.company,
            is_staff=True, is_superuser=True)

        def devis(numero):
            return Devis.objects.create(
                company=self.company, reference=f'DEV-ADEV42-{numero}',
                client=self.devis.client, created_by=self.user)
        signe, libre = devis('0101'), devis('0102')
        DevisSignature.objects.create(
            company=self.company, devis=signe, signataire_nom='Signataire',
            consentement_explicite=True, signed_at=timezone.now())
        livre = BonCommande.objects.create(
            company=self.company, reference='BC-ADEV42-0101',
            devis=self.devis, client=self.devis.client,
            statut=BonCommande.Statut.LIVRE)
        for classe, objet in ((DevisAdmin, signe), (BonCommandeAdmin, livre)):
            with self.subTest(objet=objet.reference):
                modele = type(objet)
                fiche = classe(modele, dj_admin.site)
                self.assertFalse(fiche.has_delete_permission(requete, objet))
                with self.assertRaises(PermissionDenied):
                    fiche.delete_model(requete, objet)
                with self.assertRaises(PermissionDenied):
                    fiche.delete_queryset(
                        requete, modele.objects.filter(pk=objet.pk))
                self.assertTrue(modele.objects.filter(pk=objet.pk).exists())
        fiche = DevisAdmin(Devis, dj_admin.site)
        self.assertTrue(fiche.has_delete_permission(requete, libre))
        fiche.delete_model(requete, libre)
        self.assertFalse(Devis.objects.filter(pk=libre.pk).exists())
