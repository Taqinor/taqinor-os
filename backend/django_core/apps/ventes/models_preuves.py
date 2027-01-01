"""Champs de PREUVE du lien public (L3 lien, 24/10/2026) — mixins ABSTRAITS.

``DevisSignature`` (``models.py``) hérite de :class:`PreuveSignatureB2B` :
tout ce que l'acceptation en ligne d'un devis commercial / industriel doit
garder en plus du nom tapé — l'e-mail du signataire et son attestation de
pouvoir (ADEV95). Champs ADDITIFS : vides sur toute signature antérieure et
hors C&I (comportement inchangé). Aucun statut nouveau (règle #4).

Module séparé parce que ``models.py`` est un fichier-mur (≥ 2 000 lignes, garde
C20) : les champs vivent ici, la table reste celle de ``DevisSignature``.
"""
import json

from django.core.serializers.json import DjangoJSONEncoder
from django.db import models

from core.models import TenantModel


class PreuveSignatureB2B(models.Model):
    """ADEV95 — identité et pouvoir du SIGNATAIRE d'une entreprise.

    * ``signataire_email`` — l'adresse du signataire déclarée à l'acceptation
      (destinataire de la confirmation, ADEV99) ;
    * ``pouvoir_engager`` — le signataire a coché « j'agis en la qualité
      indiquée et j'ai le pouvoir d'engager la société ».
    """

    #: ADEV96 — v2 + les chiffres de l'étude C&I que la page et le PDF montrent
    #: (``domain.modifiabilite.figures_etude_scellees`` de la ``synthese_ci``).
    CONTENT_HASH_V3 = 3
    #: ADVS8 — v3, mais l'identité client est celle FIGÉE à la signature
    #: (``figures_scellees['client']``) : un renommage ne rompt plus le sceau.
    CONTENT_HASH_V4 = 4
    #: La version du payload dont sont scellées les NOUVELLES signatures
    #: (``DevisSignature.compute_content_hash`` ; v1 = QJ10, v2 = QJR144).
    CONTENT_HASH_VERSION = CONTENT_HASH_V4

    signataire_email = models.EmailField(
        max_length=254, blank=True, default='',
        verbose_name='E-mail du signataire (entreprise)')
    pouvoir_engager = models.BooleanField(
        default=False,
        verbose_name="Le signataire atteste du pouvoir d'engager la société")
    # ADEV96 — SHA-256 des OCTETS du PDF signé figé (``signed_pdf_key``), posé
    # une fois par ``cycle_vie._store_signed_pdf`` : le certificat dit quel
    # fichier exact a été remis. Vide sur les signatures antérieures.
    signed_pdf_sha256 = models.CharField(
        max_length=64, blank=True, default='',
        verbose_name='Empreinte SHA-256 du PDF signé')
    # ADEV99 — langue de la page au moment de signer (fr/en/ar) : la
    # confirmation part en anglais quand la proposition était lue en anglais.
    langue_page = models.CharField(
        max_length=5, blank=True, default='',
        verbose_name='Langue de la page à la signature')

    # ADEV96 / C (revue du 24/10/2026) — les chiffres de l'étude C&I SCELLÉS,
    # tels qu'ils ont été lus À L'ACCEPTATION : ``{"etude": <figures>}``
    # (``<figures>`` = ``modifiabilite.figures_etude_scellees`` normalisé par
    # :meth:`figures_canoniques`, ``null`` hors C&I). La vérification rejoue le
    # sceau v3 depuis CE champ, jamais en relançant le moteur : une évolution
    # du moteur après la signature ne rend plus le sceau irreproductible.
    # ``NULL`` = signature antérieure à ce champ (voir ``verifier_contenu``).
    # ADEV104 — signature au jeton : + ``"lien": {niveau, sections_masquees}``
    # (``modifiabilite.lien_scelle``) ; ``<figures>`` est alors l'étude que CE
    # lien a montrée (sans ``argent`` sur un lien « sans économies »).
    figures_scellees = models.JSONField(
        null=True, blank=True,
        verbose_name="Chiffres de l'étude C&I scellés à la signature")

    class Meta:
        abstract = True

    @staticmethod
    def _norme_decimale(valeur):
        """Le texte CANONIQUE d'un montant du payload — INDÉPENDANT DE LA VOIE
        DE LECTURE.

        LE DÉFAUT QUE CECI CORRIGE (constat du 30/08/2026). Le payload
        interpolait les montants tels quels (``f"tva={devis.taux_tva}"``), donc
        il rendait le *repr Python* de la valeur portée par l'instance — et ce
        repr DIFFÈRE selon d'où vient l'instance :

          · instance FRAÎCHE (``Devis.objects.create(taux_tva=Decimal('20'))``,
            la voie de la POSE) → ``tva=20``, et ``remise=0`` car le défaut du
            champ est l'*entier* ``0`` ;
          · instance RELUE de la base (``signature.devis``, la voie de la
            VÉRIFICATION) → ``tva=20.00|remise=0.00``, la colonne étant un
            ``numeric(5,2)``.

        Deux chaînes différentes ⇒ deux SHA-256 différents : le sceau ne
        pouvait PAS se reproduire, et ``verifier_contenu`` rendait ``False``
        pour un contenu pourtant strictement inchangé. Le sceau existait depuis
        QJ10, mais personne ne le relisait : la lacune n'est apparue qu'en lui
        donnant un vérificateur.

        POURQUOI CE CHOIX PRÉSERVE LES SIGNATURES DÉJÀ POSÉES. La forme
        canonique retenue est celle de la BASE (quantifiée aux 2 décimales de
        la colonne), et non celle de l'instance fraîche. Or toute empreinte
        jamais PERSISTÉE l'a été à partir de valeurs de cette forme-là (le
        chemin d'acceptation lit le devis d'un queryset ; un devis créé par
        sérialiseur DRF porte déjà des décimaux quantifiés). Quantifier est
        donc un NO-OP sur ces valeurs : les empreintes v1 en base se
        reproduisent à l'octet. Seule change la forme fraîche — celle qui, par
        construction, ne pouvait jamais se re-vérifier.

        ``None`` reste ``None`` (colonnes nullables : ``quantite``,
        ``prix_unitaire``, ``taux_tva`` de ligne) — une valeur absente est déjà
        stable des deux côtés, et la rendre autrement casserait un v1 existant.
        """
        from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
        if valeur is None:
            return 'None'
        try:
            return str(Decimal(str(valeur)).quantize(
                Decimal('0.01'), rounding=ROUND_HALF_UP))
        except (InvalidOperation, TypeError, ValueError):
            return str(valeur)

    @staticmethod
    def figures_canoniques(figures):
        """La forme CANONIQUE des chiffres scellés : l'aller-retour JSON du
        sceau (``sort_keys``, ``default=str`` — un ``Decimal`` devient son
        texte). Le JSON de cette forme est, à l'octet, celui que le sceau v3
        hache : stockée dans :attr:`figures_scellees`, elle reproduit le sceau.
        """
        import json
        return json.loads(json.dumps(
            figures, sort_keys=True, ensure_ascii=False, default=str))

    @staticmethod
    def contenu_scelle(figures, lien=None, client=None):
        """ADEV104 — la valeur de :attr:`figures_scellees` : ``{"etude":
        figures}``, plus ``"lien"`` (niveau du lien scellé) quand la signature
        vient d'un lien public ; ADVS8 — plus ``"client"``, l'identité scellée
        (:meth:`_client_du_sceau`)."""
        contenu = {'etude': figures}
        if lien is not None:
            contenu['lien'] = lien
        if client is not None:
            contenu['client'] = client
        return contenu

    @classmethod
    def _client_du_sceau(cls, devis, version=None, client=None):
        """ADVS8 — l'identité client du payload : en v4, ``client`` (l'identité
        STOCKÉE à la signature, rejouée par la vérification) ; sinon — v1-v3,
        ou à la pose — « nom|email » du Client vivant."""
        if client is not None and (version or cls.CONTENT_HASH_VERSION) >= cls.CONTENT_HASH_V4:
            return client
        vivant = getattr(devis, 'client', None)
        if vivant is None:
            return ''
        return f'{getattr(vivant, "nom", "")}|{getattr(vivant, "email", "")}'

    def client_scelle(self):
        """L'identité stockée à la signature, ``None`` avant v4."""
        stocke = self.figures_scellees
        return stocke.get('client') if isinstance(stocke, dict) else None

    def figures_du_sceau(self):
        """``(True, figures)`` quand la signature porte ses chiffres scellés ;
        ``(False, None)`` pour une signature antérieure à ce champ (l'appelant
        domaine relit alors l'étude — chemin de compatibilité)."""
        stocke = self.figures_scellees
        if isinstance(stocke, dict) and 'etude' in stocke:
            return True, stocke['etude']
        return False, None

    def figures_a_rejouer(self, figures_relues=None):
        """Les chiffres que la vérification rejoue dans la part v3 : ceux
        STOCKÉS sur la signature font foi ; à défaut (signature antérieure au
        champ), ``figures_relues`` — l'étude relue par l'appelant domaine."""
        stockees, figures = self.figures_du_sceau()
        return figures if stockees else figures_relues

    @classmethod
    def _suffixe_sceau_etude(cls, figures, version):
        """ADEV96 — la part ÉTUDE du payload v3 (``''`` avant v3 : les
        empreintes v1/v2 déjà posées se reproduisent à l'octet).

        ``figures`` — les chiffres scellés de l'étude C&I
        (``domain.modifiabilite.figures_etude_scellees``), FOURNIS par
        l'appelant : lus frais à l'acceptation, relus de
        :attr:`figures_scellees` à la vérification — UNE fonction pour les
        deux. ``None`` (hors C&I) donne ``etude=null``. Ce module
        n'importe RIEN de la couche domaine : ``ventes.models`` le charge en
        tête, et le contrat import-linter « Core domain models stay
        decoupled » interdit toute arête modèles → domaine (qui atteint
        crm/stock/sav/installations par les services)."""
        version = version or cls.CONTENT_HASH_VERSION
        if version < cls.CONTENT_HASH_V3:
            return ''
        import json
        # ADVS8 — marque v4 : un sceau v3 ne se relit jamais comme un v4.
        return (f"|v{cls.CONTENT_HASH_V3}|etude="
                f"{json.dumps(figures, sort_keys=True, ensure_ascii=False, default=str)}"
                + (f"|v{cls.CONTENT_HASH_V4}" if version >= cls.CONTENT_HASH_V4 else ''))


class DevisSignatureArchivee(TenantModel):
    """ADVS4 (D-ADVS-2 = nouvelle preuve) — une preuve remplacée par une seconde
    signature d'une vente dés-acceptée : copie champ à champ de la
    ``DevisSignature`` (``signed_pdf_key`` compris), jamais effacée."""

    devis = models.ForeignKey(
        'ventes.Devis',
        on_delete=models.CASCADE,  # on_delete: preuve sans objet si le devis est supprimé (comme DevisSignature)
        related_name='signatures_archivees',
    )
    preuve = models.JSONField()
    archivee_le = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Signature archivée'
        verbose_name_plural = 'Signatures archivées'
        ordering = ['-archivee_le']

    @classmethod
    def archiver(cls, signature):
        """Copie ``signature`` (ligne brute, dates en texte ISO) dans l'archive."""
        ligne = type(signature).objects.filter(pk=signature.pk).values().first()
        return cls.objects.create(
            company_id=signature.devis.company_id, devis_id=signature.devis_id,
            preuve=json.loads(json.dumps(ligne, cls=DjangoJSONEncoder)))


class SuiviLienPublic(models.Model):
    """ADEV98 — le signal d'ouverture FIABLE du lien public (``ShareLink``).

    Le rendu serveur de la page (``X-Proposition-Rendu: ssr``) n'est plus
    compté comme une lecture humaine : un scanner de messagerie (SafeLinks,
    Proofpoint, Mimecast…) qui pré-charge le lien déclenchait compteur, note
    et notification. Il est seulement daté ici, en APERÇU, sans chatter ni
    notification ; la lecture humaine vient du beacon de la page
    (``proposal/<token>/vu/``) après quelques secondes de visibilité."""

    apercu_le = models.DateTimeField(
        null=True, blank=True,
        verbose_name='Dernier aperçu serveur (sans lecture humaine)')

    class Meta:
        abstract = True

    @property
    def friction_alert(self):
        """ANALYT1 — résumé de l'alerte de relecture (``None`` tant qu'aucune
        section n'a franchi le seuil de visites distinctes)."""
        if not self.friction_alert_logged_at:
            return None
        return {
            'section': self.friction_alert_section,
            'declenche_le': self.friction_alert_logged_at.isoformat(),
        }


class BrouillonRangeable(models.Model):
    """Lot 7 — date à laquelle un vieux brouillon a été RANGÉ hors de la liste.

    Le statut ne change pas et rien n'est supprimé ; une retouche du devis le
    ramène (règle lue dans ``selectors_onglets_devis``). NULL = jamais rangé."""

    range_le = models.DateTimeField(null=True, blank=True, editable=False)

    class Meta:
        abstract = True
