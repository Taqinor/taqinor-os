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
  y compris pour un devis BROUILLON agricole ou multi-villa : 409 avec la
  raison de l'écran mot pour mot (layout/ ET sync-devis/), rien d'écrit.

Run :
    python manage.py test apps.calepinage.tests.test_acal_verrou_predicat_ventes -v2
"""
from decimal import Decimal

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

    def test_design_context_egal_a_la_porte_agricole_et_multi_villa(self):
        """ACAL373 (sonde C-ACAL-VER2-51) — l'écran et la porte d'écriture
        disent la même chose : agricole et multi-villa refusés en 409 avec la
        raison de ``design-context``, sans rien écrire ; résidentiel inchangé."""
        produit = Produit.objects.create(
            company=self.company, nom='Panneau mono 550W', sku='A373-550',
            prix_vente=Decimal('2290'), prix_achat=Decimal('1'),
            quantite_stock=10)
        self.calepinage.roof_layout = _layout(8)
        self.calepinage.save(update_fields=['roof_layout'])
        for cas in ('agricole', 'multi_villa'):
            with self.subTest(cas=cas):
                self.devis.mode_installation = (
                    Devis.ModeInstallation.AGRICOLE if cas == 'agricole'
                    else Devis.ModeInstallation.RESIDENTIEL)
                self.devis.save(update_fields=['mode_installation'])
                LigneDevis.objects.filter(devis=self.devis).delete()
                if cas == 'multi_villa':
                    for groupe in (0, 1):
                        LigneDevis.objects.create(
                            devis=self.devis, produit=produit,
                            designation=produit.nom, quantite=4,
                            prix_unitaire=Decimal('2290'),
                            groupe_index=groupe)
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
        """Mêmes droits d'écriture, SANS ``journal_activite_voir`` : il
        n'est pas Directeur (``core.passe_outre.est_directeur``)."""
        from apps.roles.models import Role
        from apps.roles.permissions_registre import DIRECTEUR_PERMISSIONS
        from django.contrib.auth import get_user_model
        role = Role.objects.create(
            company=self.company, nom='Responsable PO', permissions=[
                c for c in DIRECTEUR_PERMISSIONS
                if c != 'journal_activite_voir'])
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
