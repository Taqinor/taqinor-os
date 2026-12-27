"""ACAL42 (C-ACAL-096) — le verrou du calepinage EST le prédicat ventes.

Ce qui est prouvé ici, par HTTP réel sur des devis réels :

* un devis lié ENVOYÉ jamais « déverrouillé » : POST layout/ → 200, une
  version (D-QJR5-5 : un envoyé se corrige) ;
* pour chaque statut (brouillon, envoyé, accepté, refusé, expiré, remplacé),
  ``est_verrouille(calepinage) == not devis_modifiabilite(devis,
  geste='CALEPINAGE')['modifiable']`` ;
* clos : 409 {roof_layout: [motif ventes]} et la porte ``deverrouiller/``
  n'existe plus (404) ;
* sync-layout d'un envoyé passe ; depuis ACAL96 (D-ACAL-1) la route écrit
  le calepinage lié (seul écrivain : enregistrer_layout) puis resynchronise ;
* ``design-context.modifiable == not est_verrouille`` (devis résidentiels) ;
* ACAL373 — ``design-context.modifiable`` == « la porte d'écriture passe »,
  y compris pour un devis BROUILLON multi-villa : 409 avec la raison de
  l'écran mot pour mot (layout/ ET sync-devis/), rien d'écrit ;
* D-AGR-16 — un devis agricole se conçoit en brouillon, est en lecture seule
  une fois envoyé, le Directeur passe outre ; ses LIGNES ne suivent jamais.

Run :
    python manage.py test apps.calepinage.tests.test_acal_verrou_predicat_ventes -v2
"""
from decimal import Decimal

from django.utils import timezone

from apps.calepinage.models import Calepinage, CalepinageVersion
from apps.calepinage.services.layout import empreinte_document
from apps.calepinage.services.verrou import est_verrouille
from apps.stock.models import Produit
from apps.ventes.models import Devis, LigneDevis
from apps.ventes.selectors import devis_modifiabilite

from .test_api_liste import BaseApiCalepinage, url_detail
from apps.ventes.tests.test_acal_layout_enrichi import en_tete_jeton


def _layout(panneaux):
    return {'scenario': 'reseau', 'panelWatt': 550,
            'result': {'panels': panneaux, 'kwc': round(panneaux * 0.55, 2),
                       'annualKwh': 9000, 'savings': 8000}}


class VerrouPredicatVentesTest(BaseApiCalepinage):
    def setUp(self):
        super().setUp()
        self.devis = Devis.objects.create(
            company=self.company, client=self.client_a,
            reference='DEV-ACAL42-1', statut=Devis.Statut.BROUILLON)
        self.calepinage = Calepinage.objects.create(
            company=self.company, client=self.client_a, devis=self.devis,
            titre='ACAL42')

    def _statut(self, statut, *, actif=True):
        self.devis.statut = statut
        self.devis.is_active = actif
        self.devis.save(update_fields=['statut', 'is_active'])
        self.calepinage = Calepinage.objects.get(pk=self.calepinage.pk)

    def _poster_layout(self, document):
        jeton = empreinte_document(self.calepinage.roof_layout) or ''
        return self.api.post(f'{url_detail(self.calepinage.pk)}layout/',
                             document, format='json',
                             HTTP_IF_MATCH=f'"{jeton}"')

    def test_envoye_s_enregistre(self):
        self._statut(Devis.Statut.ENVOYE)
        avant = CalepinageVersion.objects.filter(
            calepinage=self.calepinage).count()
        reponse = self._poster_layout({'panels': 4})
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(CalepinageVersion.objects.filter(
            calepinage=self.calepinage).count(), avant + 1)
        # Enregistrer sans toucher ⇒ inchangé.
        self.calepinage.refresh_from_db()
        reponse = self._poster_layout({'panels': 4})
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertTrue(reponse.data['inchange'])

    def test_parite_verrou_verdict_par_statut(self):
        cas = [(Devis.Statut.BROUILLON, True), (Devis.Statut.ENVOYE, True),
               (Devis.Statut.ACCEPTE, True), (Devis.Statut.REFUSE, True),
               (Devis.Statut.EXPIRE, True), (Devis.Statut.ENVOYE, False)]
        for statut, actif in cas:
            with self.subTest(statut=statut, actif=actif):
                self._statut(statut, actif=actif)
                verdict = devis_modifiabilite(self.devis, geste='CALEPINAGE')
                self.assertEqual(est_verrouille(self.calepinage),
                                 not verdict['modifiable'])
        self._statut(Devis.Statut.ACCEPTE)
        self.assertTrue(est_verrouille(self.calepinage))
        self._statut(Devis.Statut.ENVOYE)
        self.assertFalse(est_verrouille(self.calepinage))

    def test_clos_sans_porte_de_deverrouillage(self):
        self._statut(Devis.Statut.ACCEPTE)
        reponse = self._poster_layout({'panels': 4})
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertIn('roof_layout', reponse.data)
        self.assertIn('Devis accepté : révisez-le',
                      str(reponse.data['roof_layout']))
        reponse = self.api.post(
            f'{url_detail(self.calepinage.pk)}deverrouiller/', {},
            format='json')
        self.assertEqual(reponse.status_code, 404)

    def test_design_context_egal_au_verrou(self):
        for statut in (Devis.Statut.BROUILLON, Devis.Statut.ENVOYE,
                       Devis.Statut.ACCEPTE, Devis.Statut.REFUSE,
                       Devis.Statut.EXPIRE):
            with self.subTest(statut=statut):
                self._statut(statut)
                reponse = self.api.get(
                    f'{url_detail(self.calepinage.pk)}design-context/')
                self.assertEqual(reponse.status_code, 200, reponse.data)
                self.assertEqual(reponse.data['modifiable'],
                                 not est_verrouille(self.calepinage))

    def test_design_context_egal_a_la_porte_multi_villa(self):
        """ACAL373 (sonde C-ACAL-VER2-51) — l'écran et la porte d'écriture
        disent la même chose : multi-villa refusé en 409 avec la
        raison de ``design-context``, sans rien écrire ; résidentiel inchangé."""
        produit = Produit.objects.create(
            company=self.company, nom='Panneau mono 550W', sku='A373-550',
            prix_vente=Decimal('2290'), prix_achat=Decimal('1'),
            quantite_stock=10)
        self.calepinage.roof_layout = _layout(8)
        self.calepinage.save(update_fields=['roof_layout'])
        for groupe in (0, 1):
            LigneDevis.objects.create(
                devis=self.devis, produit=produit,
                designation=produit.nom, quantite=4,
                prix_unitaire=Decimal('2290'), groupe_index=groupe)
        self._statut(Devis.Statut.BROUILLON)
        self.assertFalse(est_verrouille(self.calepinage))
        contexte = self.api.get(
            f'{url_detail(self.calepinage.pk)}design-context/')
        self.assertEqual(contexte.status_code, 200, contexte.data)
        self.assertFalse(contexte.data['modifiable'])
        raison = contexte.data['raison_lecture_seule']
        self.assertTrue(raison)
        avant = (self.calepinage.roof_layout,
                 self.calepinage.layout_hash,
                 CalepinageVersion.objects.filter(
                     calepinage=self.calepinage).count())
        reponse = self._poster_layout({'panels': 4})
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertEqual(reponse.data['roof_layout'], [raison])
        resync = self.api.post(
            f'{url_detail(self.calepinage.pk)}sync-devis/', {},
            format='json')
        self.assertEqual(resync.status_code, 409, resync.data)
        self.assertEqual(resync.data['roof_layout'], [raison])
        # Persistance : rien n'a été écrit.
        self.calepinage.refresh_from_db()
        self.assertEqual(
            (self.calepinage.roof_layout, self.calepinage.layout_hash,
             CalepinageVersion.objects.filter(
                 calepinage=self.calepinage).count()), avant)
        # Résidentiel : comportement d'ACAL42 inchangé (brouillon s'écrit).
        LigneDevis.objects.filter(devis=self.devis).delete()
        self.devis.mode_installation = Devis.ModeInstallation.RESIDENTIEL
        self.devis.save(update_fields=['mode_installation'])
        self._statut(Devis.Statut.BROUILLON)
        contexte = self.api.get(
            f'{url_detail(self.calepinage.pk)}design-context/')
        self.assertTrue(contexte.data['modifiable'])
        self.assertEqual(self._poster_layout({'panels': 5}).status_code, 200)

    # ── Passe-outre du directeur (vague 2, 03/12/2026) ────────────────────
    def _non_directeur(self):
        """Mêmes droits d'écriture, SANS ``journal_activite_voir`` ni
        ``passe_outre_directeur`` : il n'est pas Directeur (APOD78)."""
        from apps.roles.models import Role
        from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
        from django.contrib.auth import get_user_model
        role = Role.objects.create(
            company=self.company, nom='Responsable PO', permissions=[
                c for c in DIRECTEUR_PERMISSIONS if c not in {
                    'journal_activite_voir', 'passe_outre_directeur'}])
        user = get_user_model().objects.create_user(
            username='cal_api_po_resp', password='x', company=self.company,
            role=role)
        return self._client(user)

    def _poster_layout_par(self, api, document, **entetes):
        jeton = empreinte_document(self.calepinage.roof_layout) or ''
        return api.post(f'{url_detail(self.calepinage.pk)}layout/',
                        document, format='json', HTTP_IF_MATCH=f'"{jeton}"',
                        **entetes)

    def test_passe_outre_sans_entete_409_marque_pour_le_directeur_seul(self):
        from apps.ventes.tests.test_ydocf2_devis_freeze import (
            lignes_passe_outre)
        self._statut(Devis.Statut.ACCEPTE)
        reponse = self._poster_layout({'panels': 4})
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertIn('roof_layout', reponse.data)
        self.assertEqual(reponse.data['passe_outre'], 'directeur')
        self.assertIn('reste accepté', reponse.data['passe_outre_effet'])
        self.assertIn('calepinage', reponse.data['passe_outre_effet'])
        autre = self._poster_layout_par(self._non_directeur(), {'panels': 4})
        self.assertEqual(autre.status_code, 409, autre.data)
        self.assertNotIn('passe_outre', autre.data)
        self.assertNotIn('passe_outre_effet', autre.data)
        self.assertFalse(lignes_passe_outre(self.devis.pk).exists())

    def test_passe_outre_directeur_avec_entete_ecrit_sur_place(self):
        from apps.ventes.tests.test_ydocf2_devis_freeze import (
            ENTETE_PASSE_OUTRE, lignes_passe_outre)
        for numero, statut in enumerate((Devis.Statut.ACCEPTE,
                                         Devis.Statut.REFUSE,
                                         Devis.Statut.EXPIRE)):
            with self.subTest(statut=statut):
                self._statut(statut)
                avant = CalepinageVersion.objects.filter(
                    calepinage=self.calepinage).count()
                reponse = self._poster_layout_par(
                    self.api, {'panels': 4 + numero}, **ENTETE_PASSE_OUTRE)
                self.assertEqual(reponse.status_code, 200, reponse.data)
                self.assertEqual(CalepinageVersion.objects.filter(
                    calepinage=self.calepinage).count(), avant + 1)
                self.devis.refresh_from_db()
                self.assertEqual(self.devis.statut, statut)
                self.assertEqual(Devis.objects.filter(
                    company=self.company).count(), 1)  # aucune V2
                self.assertEqual(lignes_passe_outre(self.devis.pk).count(),
                                 numero + 1)
        # Le MÊME document renvoyé avec l'en-tête (« Resynchroniser le devis »
        # enregistre toujours d'abord) : rien n'est modifié, rien n'est noté.
        self.calepinage.refresh_from_db()
        identique = self._poster_layout_par(self.api, {'panels': 6},
                                            **ENTETE_PASSE_OUTRE)
        self.assertEqual(identique.status_code, 200, identique.data)
        self.assertIs(identique.data['inchange'], True)
        self.assertEqual(CalepinageVersion.objects.filter(
            calepinage=self.calepinage).count(), avant + 1)
        self.assertEqual(lignes_passe_outre(self.devis.pk).count(), 3)

    def test_passe_outre_autre_role_ou_devis_inactif_toujours_409(self):
        from apps.ventes.tests.test_ydocf2_devis_freeze import (
            ENTETE_PASSE_OUTRE, lignes_passe_outre)
        self._statut(Devis.Statut.ACCEPTE)
        avant = (self.calepinage.roof_layout, CalepinageVersion.objects
                 .filter(calepinage=self.calepinage).count())
        reponse = self._poster_layout_par(
            self._non_directeur(), {'panels': 4}, **ENTETE_PASSE_OUTRE)
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertNotIn('passe_outre', reponse.data)
        # Un devis inactif (remplacé, archivé) n'est jamais franchi.
        self._statut(Devis.Statut.ACCEPTE, actif=False)
        reponse = self._poster_layout_par(self.api, {'panels': 4},
                                          **ENTETE_PASSE_OUTRE)
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertNotIn('passe_outre', reponse.data)
        self.calepinage.refresh_from_db()
        self.assertEqual((self.calepinage.roof_layout, CalepinageVersion
                          .objects.filter(calepinage=self.calepinage)
                          .count()), avant)
        self.assertFalse(lignes_passe_outre(self.devis.pk).exists())

    def test_passe_outre_variante_du_calepinage_d_un_devis_accepte(self):
        """Une écriture de VARIANTE (``services/variantes.creer_variante``,
        verrou ``verifier_ecriture_autorisee``) : sans en-tête 409 marqué pour
        le Directeur, non marqué pour l'Administrateur ; en-tête + Directeur
        → créée, une ligne au journal ; en-tête + Administrateur → 409."""
        from apps.calepinage.models import CalepinageVariante
        from apps.ventes.tests.test_ydocf2_devis_freeze import (
            ENTETE_PASSE_OUTRE, lignes_passe_outre, make_administrateur)
        self._statut(Devis.Statut.ACCEPTE)
        url = f'{url_detail(self.calepinage.pk)}variantes/'
        corps = {'nom': 'Variante B', 'roof_layout': _layout(6)}
        admin = self._client(make_administrateur(self.company,
                                                 'cal_po_admin_var'))
        # L'atelier lit ``devis_lie.conception_franchissable`` (servi pour
        # CE compte) : vrai pour le Directeur, faux pour l'Administrateur.
        contexte = f'{url_detail(self.calepinage.pk)}design-context/'
        for api, attendu in ((self.api, True), (admin, False)):
            lie = api.get(contexte).data['calepinage']['devis_lie']
            self.assertIs(lie['conception_franchissable'], attendu)
        reponse = self.api.post(url, corps, format='json')
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertIn('variante', reponse.data)
        self.assertEqual(reponse.data['passe_outre'], 'directeur')
        self.assertIn('calepinage', reponse.data['passe_outre_effet'])
        for entetes in ({}, ENTETE_PASSE_OUTRE):
            with self.subTest(administrateur=True, entetes=entetes):
                reponse = admin.post(url, corps, format='json', **entetes)
                self.assertEqual(reponse.status_code, 409, reponse.data)
                self.assertIn('variante', reponse.data)
                self.assertNotIn('passe_outre', reponse.data)
                self.assertNotIn('passe_outre_effet', reponse.data)
        self.assertFalse(CalepinageVariante.objects.filter(
            calepinage=self.calepinage).exists())
        self.assertFalse(lignes_passe_outre(self.devis.pk).exists())
        reponse = self.api.post(url, corps, format='json',
                                **ENTETE_PASSE_OUTRE)
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.assertEqual(CalepinageVariante.objects.filter(
            calepinage=self.calepinage, nom='Variante B').count(), 1)
        self.devis.refresh_from_db()
        self.assertEqual(self.devis.statut, Devis.Statut.ACCEPTE)
        self.assertEqual(lignes_passe_outre(self.devis.pk).count(), 1)

    def test_passe_outre_jamais_franchi_multi_villa(self):
        """Devis figé à PLUSIEURS VILLAS : sa conception ne se
        réécrit pas depuis le calepinage (``conception_hors_statut``) — le
        Directeur avec l'en-tête reçoit un 409 NON marqué, sur la porte du
        calepinage comme sur ``ventes/devis/<id>/layout/`` ; rien d'écrit,
        aucune ligne au journal."""
        from apps.ventes.tests.test_ydocf2_devis_freeze import (
            ENTETE_PASSE_OUTRE, lignes_passe_outre)
        produit = Produit.objects.create(
            company=self.company, nom='Panneau mono 550W', sku='PO-HS-550',
            prix_vente=Decimal('2290'), prix_achat=Decimal('1'),
            quantite_stock=10)
        self.calepinage.roof_layout = _layout(8)
        self.calepinage.save(update_fields=['roof_layout'])
        for groupe in (0, 1):
            LigneDevis.objects.create(
                devis=self.devis, produit=produit,
                designation=produit.nom, quantite=4,
                prix_unitaire=Decimal('2290'), groupe_index=groupe)
        self._statut(Devis.Statut.ACCEPTE)
        avant = (self.calepinage.roof_layout,
                 self.calepinage.layout_hash,
                 CalepinageVersion.objects.filter(
                     calepinage=self.calepinage).count())
        lignes_avant = list(LigneDevis.objects.filter(
            devis=self.devis).order_by('pk').values_list(
                'groupe_index', 'quantite'))
        contexte = self.api.get(
            f'{url_detail(self.calepinage.pk)}design-context/')
        self.assertIs(contexte.data['calepinage']['devis_lie'][
            'conception_franchissable'], False)
        reponse = self._poster_layout_par(
            self.api, {'panels': 4}, **ENTETE_PASSE_OUTRE)
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertIn('roof_layout', reponse.data)
        self.assertNotIn('passe_outre', reponse.data)
        self.assertNotIn('passe_outre_effet', reponse.data)
        reponse = self.api.post(
            f'/api/django/ventes/devis/{self.devis.pk}/layout/',
            _layout(4), format='json', **ENTETE_PASSE_OUTRE)
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertNotIn('passe_outre', reponse.data)
        self.assertNotIn('passe_outre_effet', reponse.data)
        self.calepinage.refresh_from_db()
        self.assertEqual(
            (self.calepinage.roof_layout, self.calepinage.layout_hash,
             CalepinageVersion.objects.filter(
                 calepinage=self.calepinage).count()), avant)
        self.assertEqual(list(LigneDevis.objects.filter(
            devis=self.devis).order_by('pk').values_list(
                'groupe_index', 'quantite')), lignes_avant)
        self.devis.refresh_from_db()
        self.assertEqual(self.devis.statut, Devis.Statut.ACCEPTE)
        self.assertFalse(lignes_passe_outre(self.devis.pk).exists())

    # ── D-AGR-16 — le devis agricole suit son calepinage, jamais ses lignes ──
    def _agricole(self):
        """Le devis du test, agricole, avec un kit de pompage de deux lignes."""
        for nom, sku, quantite in (('Pompe immergée 7,5 kW', 'AGR16-POM', 1),
                                   ('Panneau mono 550W', 'AGR16-550', 20)):
            produit = Produit.objects.create(
                company=self.company, nom=nom, sku=sku,
                prix_vente=Decimal('2290'), prix_achat=Decimal('1'),
                quantite_stock=100)
            LigneDevis.objects.create(
                devis=self.devis, produit=produit, designation=nom,
                quantite=quantite, prix_unitaire=Decimal('2290'))
        self.devis.mode_installation = Devis.ModeInstallation.AGRICOLE
        self.devis.save(update_fields=['mode_installation'])
        self.calepinage.roof_layout = _layout(8)
        self.calepinage.save(update_fields=['roof_layout'])

    def _lignes(self):
        return list(LigneDevis.objects.filter(devis=self.devis).order_by(
            'pk').values_list('pk', 'designation', 'quantite',
                              'prix_unitaire'))

    def _contexte(self, api=None):
        reponse = (api or self.api).get(
            f'{url_detail(self.calepinage.pk)}design-context/')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        return reponse.data

    def test_agricole_brouillon_suit_sa_pose_pompe_intacte(self):
        self._agricole()
        self._sur_un_lead_agricole()
        self._statut(Devis.Statut.BROUILLON)
        self.assertFalse(est_verrouille(self.calepinage))
        contexte = self._contexte()
        self.assertTrue(contexte['modifiable'])
        self.assertEqual(contexte['raison_lecture_seule'], '')
        reponse = self._poster_layout(_layout(6))
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.roof_layout['result']['panels'], 6)
        # P99-15 — l'aperçu montre l'avant et l'après sans rien écrire, puis le devis suit la pose.
        url = url_detail(self.calepinage.pk)
        apercu = self.api.get(f'{url}apercu-resync/')
        self.assertEqual(apercu.status_code, 200, apercu.data)
        self.assertEqual(self._par_designation(), (1, 20))
        reponse = self.api.post(f'{url}sync-devis/', {}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(self._par_designation(), (1, 6))
        self.assertEqual(self._contexte()['devis_pompage'],
                         {'panneaux': 6, 'brouillon': True, 'variateur': False, 'lie': True})

    def test_lot90_un_devis_qui_vend_une_pompe_sans_mode_agricole_ne_recoit_ni_onduleur_ni_kit(self):
        """Lot 90, A23 — le devis porte une pompe mais son marché n'est pas « agricole » : la mise à jour depuis le
        calepinage le recomposait comme une maison (onduleur, tableau, installation). Il suit sa pose, rien d'autre."""
        self._agricole()
        self.devis.lignes.exclude(designation__in=('Pompe immergée 7,5 kW', 'Panneau mono 550W')).delete()
        for nom, prix in (('Onduleur réseau Huawei 10kW Triphasé', 12000), ('Tableau De Protection AC/DC', 1500),
                          ('Installation', 2000), ('Accessoires', 900)):
            Produit.objects.create(company=self.company, nom=nom, sku='A23-%s' % prix, prix_vente=Decimal(prix),
                                   quantite_stock=5)
        self.devis.mode_installation = Devis.ModeInstallation.RESIDENTIEL
        self.devis.save(update_fields=['mode_installation'])
        self._statut(Devis.Statut.BROUILLON)
        self.assertEqual(self._poster_layout(_layout(6)).status_code, 200)
        reponse = self.api.post(f'{url_detail(self.calepinage.pk)}sync-devis/', {}, format='json')
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual({nom: int(quantite) for _pk, nom, quantite, _prix in self._lignes()},
                         {'Pompe immergée 7,5 kW': 1, 'Panneau mono 550W': 6})

    def test_agricole_sans_variateur_bloque_l_envoi_en_mots_clairs(self):
        """P99-16 — la ligne variateur manque : contrôle bloquant nommé ; elle revient : plus rien."""
        from apps.calepinage.services.pret_a_envoyer import controles_de_porte
        self._agricole()
        self._sur_un_lead_agricole()
        self._statut(Devis.Statut.BROUILLON)

        def lire():
            return {c['code']: c for c in controles_de_porte(self.calepinage)}

        controle = lire()['variateur_devis']
        self.assertEqual((controle['etat'], controle['cause']), (
            'bloquant',
            "Ce devis n'a plus de variateur : les chaînes ne peuvent pas être vérifiées."))
        variateur = Produit.objects.create(
            company=self.company, nom='Variateur solaire 5,5 kW', sku='AGR16-VAR',
            role_pompage='variateur_pompage', prix_vente=Decimal('5000'), quantite_stock=1)
        LigneDevis.objects.create(devis=self.devis, produit=variateur, designation=variateur.nom,
                                  quantite=1, prix_unitaire=Decimal('5000'))
        self.assertNotIn('variateur_devis', lire())

    def _sur_un_lead_agricole(self):
        from apps.crm.models import Lead

        lead = Lead.objects.create(company=self.company, nom='Ferme test',
                                   type_installation=Lead.TypeInstallation.AGRICOLE)
        Devis.objects.filter(pk=self.devis.pk).update(lead=lead)
        self.devis.refresh_from_db()
        Calepinage.objects.filter(pk=self.calepinage.pk).update(lead_id=lead.pk)

    def _par_designation(self):
        lignes = {nom: int(quantite) for _pk, nom, quantite, _prix in self._lignes()}
        return lignes['Pompe immergée 7,5 kW'], lignes['Panneau mono 550W']

    def test_agricole_envoye_en_lecture_seule(self):
        self._agricole()
        self._statut(Devis.Statut.ENVOYE)
        self.assertTrue(est_verrouille(self.calepinage))
        equipe = self._non_directeur()
        contexte = self._contexte(equipe)
        self.assertFalse(contexte['modifiable'])
        self.assertIn('Réviser', contexte['raison_lecture_seule'])
        self.assertIs(contexte['calepinage']['devis_lie'][
            'conception_franchissable'], False)
        reponse = self._poster_layout_par(equipe, _layout(6))
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertNotIn('passe_outre', reponse.data)
        self.calepinage.refresh_from_db()
        self.assertEqual(self.calepinage.roof_layout, _layout(8))

    def test_agricole_fige_le_directeur_passe_outre(self):
        """Envoyé ou accepté : même passe-outre que les autres marchés, sur la
        CONCEPTION seule — les lignes restent celles du calcul de pompage."""
        from apps.ventes.tests.test_ydocf2_devis_freeze import (
            ENTETE_PASSE_OUTRE, lignes_passe_outre)
        self._agricole()
        lignes = self._lignes()
        equipe = self._non_directeur()
        for rang, statut in enumerate(
                (Devis.Statut.ENVOYE, Devis.Statut.ACCEPTE), start=1):
            with self.subTest(statut=statut):
                self._statut(statut)
                self.assertIs(self._contexte()['calepinage']['devis_lie'][
                    'conception_franchissable'], True)
                document = _layout(8 + rang)
                reponse = self._poster_layout(document)
                self.assertEqual(reponse.status_code, 409, reponse.data)
                self.assertEqual(reponse.data['passe_outre'], 'directeur')
                self.assertIn('calepinage', reponse.data['passe_outre_effet'])
                reponse = self._poster_layout_par(
                    equipe, document, **ENTETE_PASSE_OUTRE)
                self.assertEqual(reponse.status_code, 409, reponse.data)
                self.assertNotIn('passe_outre', reponse.data)
                reponse = self._poster_layout_par(
                    self.api, document, **ENTETE_PASSE_OUTRE)
                self.assertEqual(reponse.status_code, 200, reponse.data)
                self.assertEqual(
                    lignes_passe_outre(self.devis.pk).count(), rang)
                reponse = self.api.post(
                    f'/api/django/ventes/devis/{self.devis.pk}/layout/',
                    _layout(4), format='json',
                    **en_tete_jeton(self.devis.pk), **ENTETE_PASSE_OUTRE)
                self.assertEqual(reponse.status_code, 409, reponse.data)
                self.assertEqual(self._lignes(), lignes)
                self.calepinage.refresh_from_db()
                self.assertEqual(self.calepinage.roof_layout, document)
                self.devis.refresh_from_db()
                self.assertEqual(self.devis.statut, statut)
                self.assertEqual(
                    lignes_passe_outre(self.devis.pk).count(), rang)


class MiroirEnvoyeTest(BaseApiCalepinage):
    def setUp(self):
        super().setUp()
        for nom, sku, prix in (
                ('Panneau Jinko 550W', 'A42-PAN', '1100'),
                ('Onduleur réseau Growatt 10kW', 'A42-OND', '14000')):
            Produit.objects.create(
                company=self.company, nom=nom, sku=sku,
                prix_vente=Decimal(prix), prix_achat=Decimal('1'),
                quantite_stock=100)

    def test_miroir_d_un_envoye_passe(self):
        """ACAL42 — sync-layout d'un ENVOYÉ n'est plus refusé. ACAL96
        (D-ACAL-1) — la route écrit le calepinage lié par enregistrer_layout
        (le verrou = prédicat ventes, ouvert sur un envoyé), puis resynchronise
        le devis depuis lui."""
        from apps.ventes.services import build_devis_from_layout

        devis = build_devis_from_layout(
            layout=_layout(10), user=self.user, company=self.company,
            client=self.client_a)
        calepinage = Calepinage.objects.create(
            company=self.company, client=self.client_a, devis=devis,
            roof_layout=_layout(10), titre='Miroir ACAL42')
        Devis.objects.filter(pk=devis.pk).update(
            statut=Devis.Statut.ENVOYE)
        reponse = self.api.post(
            f'/api/django/ventes/devis/{devis.pk}/sync-layout/',
            _layout(12), format='json',
            **en_tete_jeton(devis.pk))
        self.assertEqual(reponse.status_code, 200, reponse.content)
        calepinage.refresh_from_db()
        self.assertEqual(calepinage.roof_layout, _layout(12))
        devis.refresh_from_db()
        self.assertEqual(devis.statut, Devis.Statut.ENVOYE)

    def test_sync_layout_accepte_passe_outre_du_directeur(self):
        """Passe-outre du directeur (vague 2) — sync-layout d'un devis
        ACCEPTÉ : sans en-tête 409 marqué ; avec, la conception et le devis
        sont réécrits sur place (statut inchangé, aucune V2, une ligne au
        journal)."""
        from apps.ventes.services import build_devis_from_layout
        from apps.ventes.tests.test_ydocf2_devis_freeze import (
            ENTETE_PASSE_OUTRE, lignes_passe_outre)

        devis = build_devis_from_layout(
            layout=_layout(10), user=self.user, company=self.company,
            client=self.client_a)
        calepinage = Calepinage.objects.create(
            company=self.company, client=self.client_a, devis=devis,
            roof_layout=_layout(10), titre='Miroir passe-outre')
        Devis.objects.filter(pk=devis.pk).update(
            statut=Devis.Statut.ACCEPTE)
        url = f'/api/django/ventes/devis/{devis.pk}/sync-layout/'
        reponse = self.api.post(url, _layout(12), format='json',
                                **en_tete_jeton(devis.pk))
        self.assertEqual(reponse.status_code, 409, reponse.content)
        self.assertEqual(reponse.data['passe_outre'], 'directeur')
        self.assertFalse(lignes_passe_outre(devis.pk).exists())
        reponse = self.api.post(url, _layout(12), format='json',
                                **en_tete_jeton(devis.pk),
                                **ENTETE_PASSE_OUTRE)
        self.assertEqual(reponse.status_code, 200, reponse.content)
        calepinage.refresh_from_db()
        self.assertEqual(calepinage.roof_layout, _layout(12))
        devis.refresh_from_db()
        self.assertEqual(devis.statut, Devis.Statut.ACCEPTE)
        self.assertEqual(Devis.objects.filter(
            company=self.company).count(), 1)
        self.assertEqual(lignes_passe_outre(devis.pk).count(), 1)

    # ── Passe-outre du directeur, vague 2 : le trio de chaque garde ───────
    def _accepte_concu(self, titre, panneaux_calepinage=10):
        """Un devis ACCEPTÉ né d'une conception, et son calepinage lié."""
        from apps.ventes.services import build_devis_from_layout

        devis = build_devis_from_layout(
            layout=_layout(10), user=self.user, company=self.company,
            client=self.client_a)
        calepinage = Calepinage.objects.create(
            company=self.company, client=self.client_a, devis=devis,
            roof_layout=_layout(panneaux_calepinage), titre=titre)
        Devis.objects.filter(pk=devis.pk).update(
            statut=Devis.Statut.ACCEPTE)
        return devis, calepinage

    def _administrateur(self, username):
        from apps.ventes.tests.test_ydocf2_devis_freeze import (
            make_administrateur)
        return self._client(make_administrateur(self.company, username))

    @staticmethod
    def _lignes(devis):
        return list(LigneDevis.objects.filter(devis=devis).order_by('pk')
                    .values_list('designation', 'quantite'))

    def test_sync_devis_accepte_trio_du_passe_outre(self):
        """« Resynchroniser le devis » du calepinage (``sync-devis``) sur un
        devis ACCEPTÉ : sans en-tête 409, marqué pour le seul Directeur ;
        en-tête + Administrateur → 409 non marqué ; rien d'écrit ; en-tête +
        Directeur → resynchronisé sur place, une ligne au journal."""
        from apps.ventes.tests.test_ydocf2_devis_freeze import (
            ENTETE_PASSE_OUTRE, lignes_passe_outre)

        devis, calepinage = self._accepte_concu('Sync passe-outre',
                                                panneaux_calepinage=12)
        url = f'{url_detail(calepinage.pk)}sync-devis/'
        admin = self._administrateur('cal_po_admin_sync')
        lignes_avant = self._lignes(devis)
        reponse = self.api.post(url, {}, format='json')
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertEqual(reponse.data['passe_outre'], 'directeur')
        self.assertIn('reste accepté', reponse.data['passe_outre_effet'])
        for entetes in ({}, ENTETE_PASSE_OUTRE):
            with self.subTest(administrateur=True, entetes=entetes):
                reponse = admin.post(url, {}, format='json', **entetes)
                self.assertEqual(reponse.status_code, 409, reponse.data)
                self.assertNotIn('passe_outre', reponse.data)
                self.assertNotIn('passe_outre_effet', reponse.data)
        self.assertEqual(self._lignes(devis), lignes_avant)
        self.assertFalse(lignes_passe_outre(devis.pk).exists())
        reponse = self.api.post(url, {}, format='json', **ENTETE_PASSE_OUTRE)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        devis.refresh_from_db()
        self.assertEqual(devis.statut, Devis.Statut.ACCEPTE)
        self.assertEqual(Devis.objects.filter(
            company=self.company).count(), 1)
        self.assertEqual(lignes_passe_outre(devis.pk).count(), 1)
        # Resynchronisé de nouveau, sans écart : rien n'est modifié, donc
        # rien de plus au journal (il note ce qui change, pas la question).
        lignes_apres = self._lignes(devis)
        reponse = self.api.post(url, {}, format='json', **ENTETE_PASSE_OUTRE)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertIs(reponse.data['inchange'], True)
        self.assertEqual(self._lignes(devis), lignes_apres)
        self.assertEqual(lignes_passe_outre(devis.pk).count(), 1)

    def test_layout_ventes_accepte_trio_du_passe_outre(self):
        """``POST ventes/devis/<id>/layout/`` sur un devis ACCEPTÉ : même
        trio ; le passage du Directeur écrit le calepinage lié, sur place."""
        from apps.ventes.tests.test_ydocf2_devis_freeze import (
            ENTETE_PASSE_OUTRE, lignes_passe_outre)

        devis, calepinage = self._accepte_concu('Layout passe-outre')
        url = f'/api/django/ventes/devis/{devis.pk}/layout/'
        admin = self._administrateur('cal_po_admin_layout')
        lignes_avant = self._lignes(devis)
        reponse = self.api.post(url, _layout(12), format='json',
                                **en_tete_jeton(devis.pk))
        self.assertEqual(reponse.status_code, 409, reponse.data)
        self.assertEqual(reponse.data['passe_outre'], 'directeur')
        self.assertIn('calepinage', reponse.data['passe_outre_effet'])
        for entetes in ({}, ENTETE_PASSE_OUTRE):
            with self.subTest(administrateur=True, entetes=entetes):
                reponse = admin.post(url, _layout(12), format='json',
                                     **en_tete_jeton(devis.pk), **entetes)
                self.assertEqual(reponse.status_code, 409, reponse.data)
                self.assertNotIn('passe_outre', reponse.data)
                self.assertNotIn('passe_outre_effet', reponse.data)
        calepinage.refresh_from_db()
        self.assertEqual(calepinage.roof_layout, _layout(10))
        self.assertEqual(self._lignes(devis), lignes_avant)
        self.assertFalse(lignes_passe_outre(devis.pk).exists())
        reponse = self.api.post(url, _layout(12), format='json',
                                **en_tete_jeton(devis.pk),
                                **ENTETE_PASSE_OUTRE)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        calepinage.refresh_from_db()
        self.assertEqual(calepinage.roof_layout, _layout(12))
        devis.refresh_from_db()
        self.assertEqual(devis.statut, Devis.Statut.ACCEPTE)
        self.assertEqual(Devis.objects.filter(
            company=self.company).count(), 1)
        self.assertEqual(lignes_passe_outre(devis.pk).count(), 1)

    def test_sync_layout_accepte_administrateur_toujours_409(self):
        """``sync-layout`` d'un devis ACCEPTÉ par l'Administrateur : sans ou
        avec l'en-tête, 409 non marqué, rien d'écrit, aucune ligne au
        journal (le Directeur : ``test_sync_layout_accepte_passe_outre_…``)."""
        from apps.ventes.tests.test_ydocf2_devis_freeze import (
            ENTETE_PASSE_OUTRE, lignes_passe_outre)

        devis, calepinage = self._accepte_concu('Sync-layout administrateur')
        url = f'/api/django/ventes/devis/{devis.pk}/sync-layout/'
        admin = self._administrateur('cal_po_admin_synclay')
        lignes_avant = self._lignes(devis)
        for entetes in ({}, ENTETE_PASSE_OUTRE):
            with self.subTest(entetes=entetes):
                reponse = admin.post(url, _layout(12), format='json',
                                     **en_tete_jeton(devis.pk), **entetes)
                self.assertEqual(reponse.status_code, 409, reponse.content)
                self.assertNotIn('passe_outre', reponse.data)
                self.assertNotIn('passe_outre_effet', reponse.data)
        calepinage.refresh_from_db()
        self.assertEqual(calepinage.roof_layout, _layout(10))
        self.assertEqual(self._lignes(devis), lignes_avant)
        devis.refresh_from_db()
        self.assertEqual(devis.statut, Devis.Statut.ACCEPTE)
        self.assertFalse(lignes_passe_outre(devis.pk).exists())

    def test_signe_ferme_aux_trois_portes_passe_outre_compris(self):
        """Devis accepté SIGNÉ ÉLECTRONIQUEMENT — sync-devis du calepinage,
        sync-layout et layout des ventes, par le Directeur avec l'en-tête :
        409 non marqué, rien d'écrit, aucune ligne au journal."""
        from apps.ventes.models import DevisSignature
        from apps.ventes.tests.test_ydocf2_devis_freeze import (
            ENTETE_PASSE_OUTRE, lignes_passe_outre)

        devis, calepinage = self._accepte_concu('Signé', 12)
        DevisSignature.objects.create(
            company=self.company, devis=devis, signataire_nom='Signataire',
            consentement_explicite=True, signed_at=timezone.now())
        lignes_avant = self._lignes(devis)
        ventes = f'/api/django/ventes/devis/{devis.pk}/'
        portes = (
            ('sync-devis', f'{url_detail(calepinage.pk)}sync-devis/', {}),
            ('sync-layout', f'{ventes}sync-layout/', _layout(12)),
            ('layout', f'{ventes}layout/', _layout(12)),
        )
        for nom, url, corps in portes:
            with self.subTest(porte=nom):
                entetes = (en_tete_jeton(devis.pk)
                           if nom != 'sync-devis' else {})
                reponse = self.api.post(url, corps, format='json',
                                        **entetes, **ENTETE_PASSE_OUTRE)
                self.assertEqual(reponse.status_code, 409, reponse.data)
                self.assertIn('signé électroniquement', str(reponse.data))
                self.assertNotIn('passe_outre', str(reponse.data))
        calepinage.refresh_from_db()
        self.assertEqual(calepinage.roof_layout, _layout(12))
        self.assertIsNone(calepinage.roof_image or None)
        self.assertEqual(self._lignes(devis), lignes_avant)
        devis.refresh_from_db()
        self.assertEqual(devis.statut, Devis.Statut.ACCEPTE)
        self.assertFalse(lignes_passe_outre(devis.pk).exists())
