"""Modèles du module Calepinage — CAL7 (+ CAL8, CAL9, CAL45).

LES QUATRE MODÈLES NAISSENT DANS **UNE SEULE** MIGRATION ``0001_initial``
------------------------------------------------------------------------
``Calepinage`` (le pivot), ``CalepinageVersion`` (l'historique, CAL8),
``CalepinageVariante`` (les options comparées, CAL9) et
``ParametresCalepinage`` (les réglages société, CAL45) arrivent ENSEMBLE :
une migration pour le jour 1, donc UN seul manque de cache CI au lieu de
quatre. Les tâches suivantes ajoutent du COMPORTEMENT, pas de la migration.

LES DÉCISIONS D'ARCHITECTURE GRAVÉES ICI
----------------------------------------
* **Multi-tenant par ``core.models.TenantModel``** (ARC1) — FK ``company``
  obligatoire + horodatage, jamais une FK société recodée à la main. La
  société est TOUJOURS posée côté serveur, jamais lue d'un corps de requête.
* **``lead_id`` et ``appel_offre_id`` sont OPAQUES** (``PositiveIntegerField``) :
  jamais une FK dure vers ``crm`` ou ``ao`` (``appel_offre_id`` est une colonne
  héritée du temps où le module vivait chez AO, SOLMVP15).
  C'est ce que le contrat import-linter ``calepinage-models-decoupled`` (CAL5)
  verrouille, et c'est ce qui garde les chaînes de migrations séparées.
* **``client`` et ``devis`` sont des FK-STRING** vers ``'crm.Client'``
  (``apps/crm/models.py`` — ``ventes.Client`` N'EXISTE PAS, et ``Devis.client``
  pointe lui-même ``'crm.Client'``) et ``'ventes.Devis'``. Les deux sont
  nullables : un calepinage SANS devis est un objet de première classe (porte
  autonome du module).
* **Au moins un rattachement** : la base REFUSE un calepinage qui n'a ni
  ``lead_id`` ni ``client`` (contrainte ``CheckConstraint``). Un calepinage
  orphelin serait un document que personne ne retrouve jamais.
* **Le document ``roof_layout``** suit le schéma v2 publié par CAL232 ; il est
  stocké tel quel (JSON), et son empreinte ``layout_hash`` est calculée par
  ``apps.ventes.services.layout_hash`` — JAMAIS recodée ici (CAL13).

Les lectures cross-app passent EXCLUSIVEMENT par ``apps.crm.selectors`` /
``apps.ventes.selectors`` : ce fichier n'importe aucun modèle étranger.
"""
from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone

from core.models import TenantModel


class Calepinage(TenantModel):
    """Le PIVOT : une conception de toiture, rattachée à qui la demande.

    Un calepinage naît d'un lead, d'un client ou d'un devis — et il SURVIT à l'absence de devis : on peut concevoir
    une toiture avant de chiffrer quoi que ce soit. Il porte un lead et/ou un
    client (OU INCLUSIF, contrainte ``calepinage_lead_ou_client``) ; quand il
    porte les deux, le client est celui du lead (ACAL179, règle du
    sérialiseur).
    """

    class Statut(models.TextChoices):
        BROUILLON = 'brouillon', 'Brouillon'
        VALIDE = 'valide', 'Validé'
        PERIME = 'perime', 'Périmé'
        REFUSE = 'refuse', 'Refusé'  # ACON28 — refus d'approbation

    #: Lead d'origine — identifiant OPAQUE (jamais une FK ``crm``). Le lead est
    #: résolu, borné société, via ``apps.crm.selectors.get_company_lead``.
    lead_id = models.PositiveIntegerField(
        'Lead (identifiant)', null=True, blank=True, db_index=True)
    client = models.ForeignKey(
        'crm.Client',
        on_delete=models.PROTECT,  # on_delete: un client rattaché ne disparaît jamais sous son calepinage
        null=True, blank=True,
        related_name='calepinages',
        verbose_name='Client',
    )
    devis = models.ForeignKey(
        'ventes.Devis',
        on_delete=models.SET_NULL,  # on_delete: un devis supprimé ne détruit pas la conception
        null=True, blank=True,
        related_name='calepinages',
        verbose_name='Devis',
    )
    #: Colonne héritée (SOLMVP15, venu de AO) — identifiant OPAQUE, jamais une
    #: FK ``ao`` ; plus aucun écran ni service ne l'alimente.
    appel_offre_id = models.PositiveIntegerField(
        "Appel d'offres (identifiant)", null=True, blank=True, db_index=True)

    titre = models.CharField('Titre', max_length=200, blank=True, default='')
    statut = models.CharField(
        'Statut', max_length=12, choices=Statut.choices,
        default=Statut.BROUILLON, db_index=True)

    #: Document de conception (schéma v2, CAL232) — stocké tel quel.
    roof_layout = models.JSONField('Conception (roof_layout)',
                                   null=True, blank=True)
    #: CIQ136 — contraintes de site saisies PAR PROJET (assureur, sécurité
    #: incendie) : ``{assureur, degagements_m, ilot_max_m, allee_ilot_m,
    #: source}``. VIDE par défaut (= calepinage d'aujourd'hui) ; normalisées
    #: par ``services.degagements.normaliser_contraintes_site`` (valeur sans
    #: source refusée, préréglage FM seulement pour un projet assuré FM).
    contraintes_site = models.JSONField('Contraintes de site', default=dict,
                                        blank=True)
    #: SHA-256 de la géométrie, calculé par ``apps.ventes.services.layout_hash``
    #: (jamais recodé ici). Vide tant qu'aucun layout n'a été enregistré.
    layout_hash = models.CharField('Empreinte du layout', max_length=64,
                                   blank=True, default='', db_index=True)
    #: Clé MinIO du rendu de la toiture (image). Vide = pas de rendu.
    roof_image = models.CharField("Rendu (clé de stockage)", max_length=500,
                                  blank=True, default='')
    #: Version du moteur qui a produit ``resultat`` — un résultat sans version
    #: n'est pas rejouable.
    version_moteur = models.CharField('Version du moteur', max_length=40,
                                      blank=True, default='')
    resultat = models.JSONField('Résultat du moteur', null=True, blank=True)

    cree_par = models.ForeignKey(
        'authentication.CustomUser',
        on_delete=models.SET_NULL,  # on_delete: un compte supprimé n'efface pas la conception
        null=True, blank=True,
        related_name='calepinages_crees',
        verbose_name='Créé par',
    )

    #: CAL139 — LES POSTES DE PERTES du calepinage, EXPLICITES et SOURCÉS.
    #:
    #: Trois jeux de constantes se contredisaient dans le dépôt
    #: (``DEFAULT_LOSS_FACTORS`` côté ventes, la perte système et la perte
    #: « intégrée » du site public, les constantes de l'écran devis). Ici la
    #: perte n'est plus une constante : c'est une LISTE de postes, chacun avec
    #: sa valeur et sa SOURCE, éditable calepinage par calepinage. La SOMME de
    #: ces postes est exactement la valeur ``loss`` passée à PVGIS (CAL238) —
    #: un double comptage devient impossible par construction, parce qu'il n'y
    #: a qu'UNE addition et qu'elle est publiée.
    #:
    #: Forme : ``[{poste, libelle, pct, source, reference, mensuel}]``.
    #: ``mensuel`` (12 valeurs) n'existe que pour les postes saisonniers (la
    #: salissure) et la ``pct`` d'un poste mensuel est la MOYENNE de ses douze
    #: mois — le calcul vit dans ``services/pertes.py``, jamais ici.
    #:
    #: Liste VIDE = aucune perte renseignée, donc AUCUNE simulation possible
    #: (``politique_de_pertes`` refuse) : c'est voulu — un « 14 % au cas où »
    #: serait exactement le chiffre inventé que la règle fondateur interdit.
    #: Champ AJOUTÉ EN FIN DE CLASSE (migration ``0005``) : aucune société
    #: existante ne change de comportement en le recevant.
    pertes = models.JSONField('Postes de pertes', default=list, blank=True)

    #: CALX347 — LA DÉCISION D'APPROBATION (second regard interne), dans SON
    #: champ : jamais dans ``resultat``, qui appartient au moteur et qu'une
    #: simulation réécrit. Forme ``{etat, decide_par_id, decide_le, motif}``
    #: avec ``etat`` parmi ``approuve``/``refuse`` ; ``None`` = personne n'a
    #: encore décidé (l'état de TOUT calepinage existant : la migration
    #: ``0013`` est additive, aucune ligne n'est réécrite). Seul
    #: ``services/approbation.py::decider`` l'écrit.
    approbation = models.JSONField('Approbation', null=True, blank=True,
                                   default=None)

    #: CALX406 — À QUI la conception est CONFIÉE une fois créée (``cree_par``
    #: dit seulement qui l'a ouverte). ``None`` par défaut — l'état de TOUT
    #: calepinage existant (migration ``0016`` additive) — et un responsable
    #: vide reste admis. Aucun compte n'est désigné d'office : le champ se
    #: SAISIT (sérialiseur du viewset), jamais un prénom ni un identifiant
    #: écrit en dur. Il porte la vue restreinte optionnelle de la société
    #: (``presets.vue_restreinte_au_responsable``, ``views/calepinages.py``).
    responsable = models.ForeignKey(
        'authentication.CustomUser',
        # PROTECT, pas SET_NULL (garde YDATA3 ``check_on_delete``) : effacer le
        # compte viderait ce champ EN SILENCE et ferait sortir le calepinage de
        # la vue restreinte de son responsable. Un compte qui porte des
        # calepinages se DÉSACTIVE ; pour le supprimer, on confie d'abord ses
        # conceptions à quelqu'un d'autre.
        on_delete=models.PROTECT,  # on_delete: un compte responsable ne disparaît pas sous ses calepinages
        null=True, blank=True,
        related_name='calepinages_responsable',
        verbose_name='Responsable',
    )
    #: ACAL81 — le système de fixation CHOISI pour ce calepinage (catalogue
    #: de la société, CALX358). Vide = aucun choix : la nomenclature retombe
    #: sur ``?systeme=`` ou l'UNIQUE système actif, comme avant (migration
    #: ``0019`` additive). Seul écrivain : ``services.fixation
    #: .appliquer_systeme`` (même refus pour un id absent ou étranger).
    systeme_fixation = models.ForeignKey(
        'SystemeFixation',
        on_delete=models.SET_NULL,
        # on_delete: un système retiré du catalogue laisse le calepinage sans choix, jamais détruit
        null=True, blank=True,
        related_name='calepinages',
        verbose_name='Système de fixation',
    )

    #: ACAL118 — date d'ARCHIVAGE, portée par le modèle : ``None`` = actif.
    #: La corbeille (``apps.trash``) reste le JOURNAL du geste, mais sa purge
    #: de rétention efface l'entrée — l'état archivé ne peut donc pas y vivre
    #: (un archivé « ressuscitait » à J+31). Seuls écrivains :
    #: ``services.archivage.archiver`` / ``restaurer`` /
    #: ``restaurateur_calepinage``. Lecteur unique : ``selectors.
    #: calepinages_actifs``.
    archive_le = models.DateTimeField('Archivé le', null=True, blank=True)
    #: ACAL895 (D-ACAL-42) — un MODÈLE D'EXEMPLE de la bibliothèque : attaché à
    #: aucun lead ni client, sans devis, jamais compté dans la liste, les KPI
    #: ni l'API publique. Seul écrivain : la commande
    #: ``semer_exemples_calepinage`` ; lecture seule côté API.
    exemple = models.BooleanField('Exemple', default=False)
    #: ACAL294 (D-ACAL-20) — les CHAMPS PERSONNALISÉS de la société (patron
    #: ``crm.Lead``) : ``platform.py`` déclare le module cible du registre
    #: ``customfields`` — la colonne manquait (FieldError au contrôle d'un
    #: renommage de code). Donnée de GESTION, hors verrou de conception,
    #: jamais imprimée dans un livrable client. ``None`` = rien de saisi.
    custom_data = models.JSONField('Champs personnalisés', null=True,
                                   blank=True)
    #: ACAL375 — pk des pièces météo RETIRÉES/remplacées : « retiré » survit à
    #: la purge de la corbeille (30 j). Posé par ``views.meteo_fichier``,
    #: levé par ``archivage.restaurateur_piece_jointe``, lu par
    #: ``simulation.lire_piece_meteo``.
    meteo_retirees = models.JSONField('Pièces météo retirées', default=list,
                                      blank=True)
    #: ACAL400 — brouillons d'atelier PAR UTILISATEUR, privés à l'auteur :
    #: ``{"<id utilisateur>": {layout, horodatage, base_empreinte}}``. Seul
    #: écrivain : ``services.brouillon`` par ``update()`` (aucune version, ni
    #: ``updated_at`` ni journal). Jamais servi par le détail ni l'export.
    brouillons_atelier = models.JSONField("Brouillons d'atelier",
                                          default=dict, blank=True)
    #: ACAL1006 — ``rapide`` = ouvert depuis un devis automatique jamais
    #: dessiné (un MARQUAGE, jamais un remplissage) ; ``complet`` dès qu'une
    #: personne enregistre le document (``services.layout``), et par défaut.
    ETAT_CONCEPTION_CHOICES = [('rapide', 'Rapide'), ('complet', 'Complet')]
    etat_conception = models.CharField(
        'État de conception', max_length=10,
        choices=ETAT_CONCEPTION_CHOICES, default='complet')
    #: ACAL1333 — le DERNIER verdict « Prêt à envoyer ? » de la lecture
    #: COMPLÈTE (``{lu_le, a_regler, bloquants, empreinte}``, empreinte =
    #: ``layout_hash`` lu) : la liste le lit sans lancer un contrôle. Seul
    #: écrivain : ``services.lecture_liste.ranger_verdict`` par ``update()``
    #: (ni ``updated_at`` ni version). ``None`` = jamais lu.
    dernier_verdict = models.JSONField('Dernier verdict « Prêt à envoyer ? »',
                                       null=True, blank=True)
    #: Lot 63 (R27-8) — le DERNIER balayage « Optimiser » mené à son terme
    #: (``{le, pan, critere, axes, empreinte, resultat}``, empreinte =
    #: ``layout_hash`` lu au 1er tour) : relu tel quel à la réouverture, dit
    #: périmé quand la pose a changé depuis. Seul écrivain :
    #: ``services.balayage.ranger_balayage`` par ``update()`` (ni
    #: ``updated_at`` ni version). ``None`` = jamais balayé.
    dernier_balayage = models.JSONField('Dernier balayage « Optimiser »',
                                        null=True, blank=True)
    #: ACAL2173 (D-ACAL-395) — le dernier verdict rendu sur la simulation rangée
    #: (``{cle, nature}``) : la liste le lit avec la ligne. Seul écrivain :
    #: ``services.jugement_simulation.ranger_nature`` par ``update()``. ``None`` = jamais jugée.
    jugement_simulation = models.JSONField('Dernier verdict sur la simulation',
                                           null=True, blank=True)
    #: D-ACAL-414 (suite) — les chaînes automatiques et le refus « chaîne trop courte » suivent la température de la
    #: pose réelle. ``None`` : dossier d'avant la règle, il garde ses chaînes. Écrivains : ``services.layout`` (pose
    #: changée) et ``services.chaud_de_pose.recomposer_a_la_pose`` (matériel changé, « Raccorder automatiquement »).
    chaines_a_la_pose = models.BooleanField(
        'Chaînes composées à la température de la pose réelle', null=True, blank=True, default=True)

    class Meta:
        verbose_name = 'Calepinage'
        verbose_name_plural = 'Calepinages'
        ordering = ['-id']
        constraints = [
            # Un calepinage sans lead NI client est un document que personne ne
            # retrouve. La garantie est en BASE, pas dans une vue.
            models.CheckConstraint(
                condition=(models.Q(lead_id__isnull=False)
                           | models.Q(client__isnull=False)
                           | models.Q(exemple=True)),
                name='calepinage_lead_ou_client'),
            # ACAL33 — UN calepinage par devis (et par société) : deux
            # conceptions sur un même devis rendaient la péremption et la
            # resynchronisation ambiguës. Seul écrivain : liens.lier_devis.
            models.UniqueConstraint(
                fields=['company', 'devis'],
                condition=models.Q(devis__isnull=False),
                name='calepinage_un_par_devis'),
        ]
        indexes = [
            models.Index(fields=['company', 'statut'],
                         name='cal_cal_co_statut_idx'),
            models.Index(fields=['company', 'lead_id'],
                         name='cal_cal_co_lead_idx'),
            models.Index(fields=['company', 'appel_offre_id'],
                         name='cal_cal_co_ao_idx'),
            models.Index(fields=['company', '-created_at'],
                         name='cal_cal_co_cree_idx'),
            models.Index(fields=['company', 'archive_le'],
                         name='cal_cal_co_archive_idx'),
        ]

    def __str__(self):
        return self.titre or f'Calepinage #{self.pk}'

    def clean(self):
        """Refuse, EN FRANÇAIS et en NOMMANT le champ, un pivot inexploitable."""
        erreurs = {}
        if (self.lead_id is None and self.client_id is None
                and not self.exemple):
            erreurs['client'] = (
                "Un calepinage doit être rattaché à un lead ou à un client : "
                "renseignez « Client » ou « Lead (identifiant) »."
            )
        if self.pertes is not None and not isinstance(self.pertes, list):
            # CAL139 — les postes se donnent en LISTE ORDONNÉE : un objet
            # indexé par nom de poste perdrait l'ordre d'affichage et
            # laisserait croire qu'un poste peut être écrit deux fois.
            erreurs['pertes'] = (
                "Les postes de pertes se donnent en liste ordonnée "
                f"(reçu : {type(self.pertes).__name__})."
            )
        if self.layout_hash and len(self.layout_hash) != 64:
            erreurs['layout_hash'] = (
                "L'empreinte du layout doit être un SHA-256 de 64 caractères "
                f"(reçu : {len(self.layout_hash)})."
            )
        if erreurs:
            raise ValidationError(erreurs)


class CalepinageVersion(TenantModel):
    """CAL8 — un instantané GELÉ de la conception, jamais réécrit.

    L'atelier ventes n'historise rien : ``Devis.roof_layout`` est écrasé à
    chaque enregistrement, donc personne ne peut revenir à l'état de la veille.
    Ici, chaque enregistrement SIGNIFICATIF (empreinte différente) dépose une
    version. Le COMPORTEMENT (quand écrire, comment purger) vit dans
    ``services/versions.py`` ; ce modèle n'est que le support.
    """

    calepinage = models.ForeignKey(
        Calepinage,
        on_delete=models.CASCADE,  # on_delete: une version n'existe pas hors de son calepinage
        related_name='versions',
        verbose_name='Calepinage',
    )
    libelle = models.CharField('Libellé', max_length=200, blank=True,
                               default='')
    #: Copie GELÉE — jamais modifiée après création (garde dans le service).
    roof_layout = models.JSONField('Conception (gelée)', null=True, blank=True)
    layout_hash = models.CharField('Empreinte du layout', max_length=64,
                                   blank=True, default='')
    resultat = models.JSONField('Résultat (gelé)', null=True, blank=True)
    cree_par = models.ForeignKey(
        'authentication.CustomUser',
        on_delete=models.SET_NULL,  # on_delete: l'historique survit au départ de son auteur
        null=True, blank=True,
        related_name='calepinage_versions_creees',
        verbose_name='Créée par',
    )

    class Meta:
        verbose_name = 'Version de calepinage'
        verbose_name_plural = 'Versions de calepinage'
        ordering = ['-created_at', '-id']
        indexes = [
            models.Index(fields=['calepinage', '-created_at'],
                         name='cal_ver_cal_cree_idx'),
        ]

    def __str__(self):
        return self.libelle or f'Version #{self.pk}'

    def save(self, *args, **kwargs):
        """CAL8 — un instantané n'est JAMAIS réécrit après sa création.

        C'est ce qui en fait une preuve : une version qu'on peut retoucher ne
        prouve rien. Le refus est ici, sur le modèle, et pas seulement dans le
        service — pour qu'aucun chemin d'écriture (admin, script, futur
        sérialiseur) ne puisse le contourner par distraction. Aucune migration
        n'est ajoutée : c'est du comportement, pas du schéma.
        """
        if self.pk is not None:
            raise ValidationError({
                'calepinage': (
                    "Une version de calepinage est un instantané gelé : elle "
                    "ne peut pas être modifiée après sa création. Enregistrez "
                    "une nouvelle version."
                ),
            })
        return super().save(*args, **kwargs)


class CalepinageVariante(TenantModel):
    """CAL9 — une option comparée ; UNE SEULE peut être retenue.

    La garantie « une seule retenue » est en BASE (``UniqueConstraint``
    conditionnelle). Le chemin d'écriture
    unique et atomique vit dans ``services/variantes.py`` : aucune vue, aucun
    sérialiseur n'écrit ``retenue`` directement.
    """

    calepinage = models.ForeignKey(
        Calepinage,
        on_delete=models.CASCADE,  # on_delete: une variante n'existe pas hors de son calepinage
        related_name='variantes',
        verbose_name='Calepinage',
    )
    nom = models.CharField('Nom', max_length=160)
    roof_layout = models.JSONField('Conception', null=True, blank=True)
    layout_hash = models.CharField('Empreinte du layout', max_length=64,
                                   blank=True, default='')
    resultat = models.JSONField('Résultat du moteur', null=True, blank=True)
    retenue = models.BooleanField('Retenue', default=False)
    cree_par = models.ForeignKey(
        'authentication.CustomUser',
        on_delete=models.SET_NULL,  # on_delete: la variante survit au départ de son auteur
        null=True, blank=True,
        related_name='calepinage_variantes_creees',
        verbose_name='Créée par',
    )
    #: ACON6 (D-ACON-2) — le second devis ACTIF du lead que porte cette
    #: variante (conteneur = l'ouvert du lead) ; ``None`` = simple option.
    devis = models.ForeignKey(
        'ventes.Devis',
        on_delete=models.SET_NULL,  # on_delete: un devis supprimé laisse la variante et son document
        null=True, blank=True,
        related_name='variantes_calepinage',
        verbose_name='Devis porté',
    )

    class Meta:
        verbose_name = 'Variante de calepinage'
        verbose_name_plural = 'Variantes de calepinage'
        ordering = ['id']
        constraints = [
            models.UniqueConstraint(
                fields=['calepinage'], condition=models.Q(retenue=True),
                name='uniq_variante_retenue_par_calepinage'),
            models.UniqueConstraint(
                fields=['devis'], condition=models.Q(devis__isnull=False),
                name='uniq_variante_par_devis'),
        ]
        indexes = [
            models.Index(fields=['calepinage', 'retenue'],
                         name='cal_var_cal_ret_idx'),
        ]

    def __str__(self):
        return self.nom

    def save(self, *args, **kwargs):
        """CAL9 — ``retenue`` ne s'écrit QUE par le service de variantes.

        La contrainte de base interdit DEUX retenues ; elle n'interdit pas
        d'en laisser ZÉRO. C'est l'autre moitié du bug : un calepinage sans
        option choisie. Le chemin d'écriture unique
        (``services/variantes.py``) garantit les deux à la fois, et ce garde
        empêche de le contourner par distraction. Aucune migration : c'est du
        comportement, pas du schéma.
        """
        # Import du VERROU seul (``garde_retenue``, stdlib pure) et jamais du
        # service : ``models -> services.variantes -> apps.ventes.services ->
        # … -> les modèles d'une autre app`` ferait rougir CAL5 (mesuré).
        from .garde_retenue import (
            bascule_en_cours,
            refuser_ecriture_directe,
        )

        # Le garde vise l'ÉCRITURE de ``retenue``, pas la simple existence
        # d'une variante retenue : un ``save(update_fields=[…])`` qui ne nomme
        # PAS ``retenue`` (renommer une variante déjà retenue, l'horodater)
        # n'écrit pas ce champ et n'a donc rien à contourner. Sans cette
        # lecture d'``update_fields``, le garde refusait toute retouche
        # partielle d'une variante retenue — un refus qu'aucune règle ne
        # demande et que le service lui-même ne pouvait pas lever.
        champs = kwargs.get('update_fields')
        ecrit_retenue = champs is None or 'retenue' in champs
        if ecrit_retenue and self.retenue and not bascule_en_cours():
            raise ValidationError({'retenue': refuser_ecriture_directe()})
        return super().save(*args, **kwargs)


class ProvenanceTerrain(models.TextChoices):
    """CALX364 — D'OÙ VIENT une donnée de terrain du calepinage.

    Partagée par ``ReleveTerrain`` et ``PhotoSite`` (migration ``0015``) :
    un concepteur voit toujours si une cote ou une photo a été SAISIE dans le
    module, ou REPRISE d'une visite technique validée. ``saisie`` est la
    valeur de TOUT l'existant (D12) : rien n'est réécrit par la migration.
    """

    SAISIE = 'saisie', 'Saisie dans le calepinage'
    VISITE = 'visite', 'Reprise de la visite technique'


class PhotoSite(TenantModel):
    """CAL52 — une photo drone / oblique / sol du SITE, rattachée au pivot.

    LE CONSTAT
    ----------
    La seule photo réelle acceptée jusqu'ici était celle de la visite terrain
    (``VisiteTerrain.photo_toit_key``, bascule ``rp9-photo-toit-toggle``) :
    rien ne permettait d'importer une photo drone dans un calepinage SANS
    devis. Parité marché : la mesure de toiture depuis imagerie oblique/drone.

    LES TROIS DÉCISIONS GRAVÉES ICI
    -------------------------------
    * **AUCUN ``FileField``.** Le fichier vit dans ``records.Attachment``
      (primitive plateforme, ARC26 — ``check_platform`` refuse tout nouveau
      champ fichier), stocké dans le MÊME magasin MinIO que ``roof-image``
      (CAL19) par les fonctions minces d'``apps.ventes.services``. Ce modèle
      ne porte que ce que la pièce jointe générique ne sait pas dire d'une
      photo de site.
    * **``prise_le`` est SAISIE, jamais devinée.** La date de dépôt d'un
      fichier n'est pas la date de prise de vue : une photo versée six mois
      après le vol daterait le toit du mauvais jour. Le champ est donc
      OBLIGATOIRE, et une date future est refusée en la nommant.
    * **``calage`` attend CAL53.** Le calage (géoréférencement de la photo)
      arrive dans une tâche suivante ; la colonne est posée ICI, vide, pour
      que CAL53 n'ait pas à rouvrir une migration sur ce modèle. Vide veut
      dire « photo non calée », jamais « calage nul ».

    AUCUNE PHOTOGRAMMÉTRIE SERVEUR : ce module range une photo, il ne la
    mesure pas.
    """

    class Genre(models.TextChoices):
        DRONE = 'drone', 'Drone'
        OBLIQUE = 'oblique', 'Oblique (aérienne)'
        SOL = 'sol', 'Depuis le sol'

    calepinage = models.ForeignKey(
        Calepinage,
        on_delete=models.CASCADE,  # on_delete: une photo de site n'existe pas hors de son calepinage
        related_name='photos_site',
        verbose_name='Calepinage',
    )
    #: La pièce jointe GÉNÉRIQUE (``records``, app de fondation) qui porte le
    #: fichier : clé MinIO, nom, taille, mime. Jamais un second magasin.
    attachment = models.ForeignKey(
        'records.Attachment',
        on_delete=models.CASCADE,  # on_delete: sans son fichier, la fiche photo ne décrit plus rien
        related_name='photos_site_calepinage',
        verbose_name='Pièce jointe',
    )
    genre = models.CharField('Genre', max_length=10, choices=Genre.choices,
                             default=Genre.DRONE)
    #: SAISIE — jamais la date de dépôt (voir la docstring).
    prise_le = models.DateField('Prise de vue le')
    legende = models.CharField('Légende', max_length=200, blank=True,
                               default='')
    #: CAL53 — calage/géoréférencement, posé plus tard. Vide = non calée.
    calage = models.JSONField('Calage', null=True, blank=True)
    #: CAL64 — le relevé terrain auquel cette photo appartient, s'il y en a
    #: un. Nullable et additif : une photo déposée seule (CAL52) reste une
    #: photo de première classe. La chaîne est déclarée en TEXTE pour que
    #: ``PhotoSite`` n'ait pas à être défini après ``ReleveTerrain``.
    releve = models.ForeignKey(
        'calepinage.ReleveTerrain',
        on_delete=models.SET_NULL,  # on_delete: une photo survit à la suppression de son relevé
        null=True, blank=True,
        related_name='photos',
        verbose_name='Relevé terrain',
    )
    ajoutee_par = models.ForeignKey(
        'authentication.CustomUser',
        on_delete=models.SET_NULL,  # on_delete: la photo survit au départ de son auteur
        null=True, blank=True,
        related_name='calepinage_photos_site',
        verbose_name='Ajoutée par',
    )
    #: CALX364 — ``saisie`` (déposée dans le module, tout l'existant) ou
    #: ``visite`` (pièce jointe d'une visite technique REPRISE, jamais copiée).
    provenance = models.CharField('Provenance', max_length=10,
                                  choices=ProvenanceTerrain.choices,
                                  default=ProvenanceTerrain.SAISIE)
    #: CALX364 — l'emplacement de checklist de la visite d'où la photo vient
    #: (``toiture_vue_generale``…) ; vide pour une photo saisie ici.
    slot_code = models.CharField('Emplacement de visite', max_length=80,
                                 blank=True, default='')

    class Meta:
        verbose_name = 'Photo de site'
        verbose_name_plural = 'Photos de site'
        ordering = ['-prise_le', '-id']
        indexes = [
            models.Index(fields=['calepinage', '-prise_le'],
                         name='cal_pho_cal_prise_idx'),
            models.Index(fields=['company', '-created_at'],
                         name='cal_pho_co_cree_idx'),
        ]

    def __str__(self):
        return self.legende or f'Photo de site #{self.pk}'

    def clean(self):
        """Refuse, en français et en NOMMANT le champ, une photo indatable."""
        from django.utils import timezone

        erreurs = {}
        if self.prise_le is None:
            erreurs['prise_le'] = (
                "La date de prise de vue est obligatoire : elle est saisie, "
                "jamais déduite de la date d'import."
            )
        elif self.prise_le > timezone.localdate():
            erreurs['prise_le'] = (
                "La date de prise de vue ne peut pas être dans le futur "
                f"(reçu : {self.prise_le:%d/%m/%Y})."
            )
        if erreurs:
            raise ValidationError(erreurs)


class ReleveTerrain(TenantModel):
    """CAL64 — un relevé terrain MOBILE : photos, cotes saisies, boussole.

    LE CONSTAT
    ----------
    Le relevé terrain existait côté visite technique mais n'alimentait que la
    TEXTURE du toit (VT13) ; le module d'appels d'offres (parqué) portait son
    propre modèle de relevé et de chaînes de cotes, que le calepinage ne
    pouvait pas lire (apps découplées, contrat import-linter). Le module avait
    donc besoin de SON entrée de relevé — sans dupliquer le SOLVEUR, qui vit
    dans le noyau pur (``core/calepinage/solveur_cotes.py``).

    LES TROIS DÉCISIONS
    -------------------
    * **AUCUNE COTE INVENTÉE EN SILENCE.** Les chaînes saisies sont résolues
      par ``core.calepinage.solveur_cotes.resoudre`` : une cote manquante est
      DÉDUITE par fermeture et marquée ``A_CONFIRMER`` — le résultat le dit,
      l'écran l'affiche, et personne ne croit avoir mesuré ce qu'il a déduit.
    * **UN AZIMUT SANS PRÉCISION DÉCLARÉE N'EST PAS UN AZIMUT.** Une boussole
      de téléphone se trompe de plusieurs degrés ; publier sa valeur nue la
      ferait lire comme une mesure exacte. ``precision_azimut_deg`` est donc
      OBLIGATOIRE dès qu'un azimut est saisi (refus nommant le champ).
    * **LES PHOTOS SONT CELLES DE CAL52.** Un relevé pointe des ``PhotoSite``
      existantes (``PhotoSite.releve``) : un seul magasin, une seule fiche
      photo, jamais un second stockage « pour le mobile ».

    ``geometrie`` est le RÉSULTAT résolu, recalculé à chaque enregistrement ;
    ``chaines`` reste la SAISIE brute, jamais réécrite par le solveur.
    """

    calepinage = models.ForeignKey(
        Calepinage,
        on_delete=models.CASCADE,  # on_delete: un relevé n'existe pas hors de son calepinage
        related_name='releves_terrain',
        verbose_name='Calepinage',
    )
    #: La SAISIE brute : ``[{nom, tolerance_m, total_mesure, cotes:[…]}]``.
    chaines = models.JSONField('Chaînes de cotes (saisie)', default=list,
                               blank=True)
    #: Le RÉSULTAT du solveur du noyau — jamais recodé ici.
    geometrie = models.JSONField('Géométrie résolue', null=True, blank=True)
    azimut_boussole_deg = models.FloatField('Azimut boussole (°)', null=True,
                                            blank=True)
    #: SA précision DÉCLARÉE — obligatoire dès qu'un azimut est saisi.
    precision_azimut_deg = models.FloatField('Précision de l’azimut (°)',
                                             null=True, blank=True)
    #: SAISIE, jamais la date d'envoi (le terrain et le réseau ne coïncident
    #: pas : un relevé synchronisé le lendemain daterait du mauvais jour).
    releve_le = models.DateField('Relevé le')
    notes = models.TextField('Notes de terrain', blank=True, default='')
    releve_par = models.ForeignKey(
        'authentication.CustomUser',
        on_delete=models.SET_NULL,  # on_delete: le relevé survit au départ de son auteur
        null=True, blank=True,
        related_name='calepinage_releves_terrain',
        verbose_name='Relevé par',
    )
    #: CALX364 — ``saisie`` (tout l'existant, D12) ou ``visite`` (mesures
    #: reprises d'une visite technique validée, ``services/reprise_visite``).
    provenance = models.CharField('Provenance', max_length=10,
                                  choices=ProvenanceTerrain.choices,
                                  default=ProvenanceTerrain.SAISIE)
    #: CALX364 — la visite technique reprise : identifiant OPAQUE (jamais une
    #: FK vers ``apps.visites``, patron ``Calepinage.lead_id``). Vide pour un
    #: relevé saisi ici. Porte l'unicité « une reprise par visite ».
    visite_id = models.PositiveIntegerField('Visite reprise (identifiant)',
                                            null=True, blank=True)
    #: CALX364 — les mesures de la visite TELLES QUE SAISIES sur le toit
    #: (``[{code, libelle, valeur, unite}]``, forme de
    #: ``apps.visites.selectors.releve_pour_calepinage``). Une longueur, une
    #: pente ou une orientation ne sont PAS des chaînes de cotes : les
    #: convertir en ``chaines`` serait inventer une géométrie (D7). Elles
    #: restent donc à part, jamais converties ni complétées ; liste vide pour
    #: un relevé saisi ici.
    mesures = models.JSONField('Mesures reprises (telles que saisies)',
                               default=list, blank=True)

    #: Lot 69 — obstacles relevés sur le toit (``services.releve_obstacles``).
    obstacles = models.JSONField('Obstacles relevés', default=list, blank=True)

    class Meta:
        verbose_name = 'Relevé terrain'
        verbose_name_plural = 'Relevés terrain'
        ordering = ['-releve_le', '-id']
        constraints = [
            # CALX364 — UNE reprise par visite et par calepinage : un second
            # « Reprendre » ne crée rien, même lancé deux fois en parallèle.
            models.UniqueConstraint(
                fields=['calepinage', 'visite_id'],
                condition=models.Q(visite_id__isnull=False),
                name='uniq_releve_reprise_par_visite'),
        ]
        indexes = [
            models.Index(fields=['calepinage', '-releve_le'],
                         name='cal_rel_cal_date_idx'),
            models.Index(fields=['company', '-created_at'],
                         name='cal_rel_co_cree_idx'),
        ]

    def __str__(self):
        return f'Relevé du {self.releve_le:%d/%m/%Y}' if self.releve_le \
            else f'Relevé #{self.pk}'

    def clean(self):
        """Refuse, en français et en NOMMANT le champ, un relevé indéfendable."""
        from django.utils import timezone

        erreurs = {}
        if self.releve_le is None:
            erreurs['releve_le'] = (
                "La date du relevé est obligatoire : elle est saisie, jamais "
                "déduite de la date d'envoi."
            )
        elif self.releve_le > timezone.localdate():
            erreurs['releve_le'] = (
                "La date du relevé ne peut pas être dans le futur "
                f"(reçu : {self.releve_le:%d/%m/%Y})."
            )
        if self.azimut_boussole_deg is not None:
            if not 0.0 <= float(self.azimut_boussole_deg) < 360.0:
                erreurs['azimut_boussole_deg'] = (
                    "L'azimut boussole se compte de 0 à 360° depuis le nord "
                    f"(reçu : {self.azimut_boussole_deg})."
                )
            if self.precision_azimut_deg is None:
                erreurs['precision_azimut_deg'] = (
                    "Un azimut relevé à la boussole doit porter sa précision "
                    "déclarée (± degrés) : sans elle, il se lirait comme une "
                    "mesure exacte."
                )
            elif float(self.precision_azimut_deg) < 0:
                erreurs['precision_azimut_deg'] = (
                    "La précision de l'azimut s'exprime en degrés positifs "
                    f"(reçu : {self.precision_azimut_deg})."
                )
        if erreurs:
            raise ValidationError(erreurs)


class ProfilTypeConsommation(TenantModel):
    """CAL149 — un profil de consommation TYPE, SAISI par la société.

    LE CONSTAT
    ----------
    Les profils de charge vivaient en CONSTANTES : ``DAY_USAGE_DEFAULTS`` et
    ``COMMERCIAL_DAY_SHARE`` côté écran devis, ``_scaled_typical_load(…,
    'residential')`` côté ``apps/ventes/solar_design.py``. Aucun n'est
    sourçable, aucun n'est modifiable par la société, et aucun ne dit d'où il
    sort — alors qu'un profil de charge décide du taux d'autoconsommation,
    donc de la taille du champ et de la batterie vendus au client.

    LES TROIS DÉCISIONS GRAVÉES ICI
    -------------------------------
    * **``provenance`` est OBLIGATOIRE.** Un profil sans provenance écrite est
      REFUSÉ, en nommant le champ. C'est la garantie centrale de la tâche :
      « aucun profil livré sans provenance écrite ». Les profils codés en dur
      du dépôt restent en repli, mais ils sont ÉTIQUETÉS « hypothèse interne »
      partout où ils servent (``services/profils_types.py``) — jamais
      présentés comme une mesure.
    * **La courbe est 24 h × SAISON.** ``courbe`` vaut ``{saison: [24
      valeurs]}`` : une maison marocaine ne consomme pas en août comme en
      janvier, et un profil unique annuel effacerait précisément l'écart qui
      décide de l'autoconsommation. Une seule saison (``annuel``) reste
      admise — c'est un choix DÉCLARÉ, pas un défaut caché.
    * **Les valeurs sont des POIDS relatifs**, normalisés à la lecture
      (``services/profils_types.py``) : la société saisit la forme de sa
      journée, le module la cale sur l'énergie réellement connue. Enregistrer
      des kWh absolus ferait d'un profil TYPE la consommation d'UN client.

    Modèle ADDITIF (migration ``0006``) : une société sans profil se comporte
    exactement comme avant — les profils de repli, étiquetés, restent servis.
    """

    #: Les saisons ADMISES d'une courbe. ``annuel`` = une seule courbe pour
    #: toute l'année, DÉCLARÉE comme telle.
    SAISONS = ('annuel', 'hiver', 'printemps', 'ete', 'automne')

    #: Les heures d'une journée — une courbe en a exactement 24.
    HEURES = 24

    #: CALX258 — en plus de la forme plate ``{saison: [24]}``, une courbe
    #: peut se SEGMENTER par type de jour : ``{saison: {jour_type: [24]}}``.
    #: Une société qui n'édite rien continue de lire la forme plate,
    #: inchangée (D12) ; PVsyst distingue de même jour ouvré / week-end.
    JOURS_TYPES = ('ouvre', 'weekend', 'ferie')

    class Famille(models.TextChoices):
        RESIDENTIEL = 'residentiel', 'Résidentiel'
        COMMERCIAL = 'commercial', 'Commercial / tertiaire'
        INDUSTRIEL = 'industriel', 'Industriel'
        AGRICOLE = 'agricole', 'Agricole'
        #: CALX258 — ``services/pompage.py`` est la partie la mieux câblée du
        #: module ; elle n'avait pourtant aucune famille de profil à elle.
        POMPAGE = 'pompage', 'Pompage'
        AUTRE = 'autre', 'Autre'

    #: La clé employée par les écrans et les calculs (stable, minuscule).
    cle = models.SlugField('Clé', max_length=60)
    libelle = models.CharField('Libellé', max_length=160)
    famille = models.CharField('Famille', max_length=16,
                               choices=Famille.choices,
                               default=Famille.RESIDENTIEL)
    #: ``{saison: [24 poids]}`` — voir la docstring.
    courbe = models.JSONField('Courbe 24 h par saison', default=dict)
    #: OBLIGATOIRE — d'où vient ce profil (relevé, facturier, comptage,
    #: mesure sur site, étude). Un profil sans provenance est refusé.
    provenance = models.TextField('Provenance')
    actif = models.BooleanField('Actif', default=True)
    saisi_par = models.ForeignKey(
        'authentication.CustomUser',
        on_delete=models.SET_NULL,  # on_delete: le profil survit au départ de son auteur
        null=True, blank=True,
        related_name='calepinage_profils_types',
        verbose_name='Saisi par',
    )

    class Meta:
        verbose_name = 'Profil type de consommation'
        verbose_name_plural = 'Profils types de consommation'
        ordering = ['famille', 'libelle', 'id']
        constraints = [
            models.UniqueConstraint(
                fields=['company', 'cle'],
                name='uniq_profil_type_conso_par_societe'),
        ]
        indexes = [
            models.Index(fields=['company', 'famille'],
                         name='cal_pro_co_fam_idx'),
        ]

    def __str__(self):
        return self.libelle or self.cle

    @classmethod
    def _valider_courbe24(cls, contexte, valeurs):
        """24 valeurs numériques ≥ 0, non toutes nulles — ou un message.

        Factorisée pour servir IDENTIQUEMENT la forme plate (``contexte`` =
        « la saison « X » ») et, depuis CALX258, chaque courbe d'une forme
        segmentée (``contexte`` = « la saison « X », type de jour « Y » »).
        """
        if not isinstance(valeurs, (list, tuple)) or len(valeurs) != cls.HEURES:
            return (f"La courbe de {contexte} attend "
                    f"exactement {cls.HEURES} valeurs, une par heure.")
        try:
            nombres = [float(valeur) for valeur in valeurs]
        except (TypeError, ValueError):
            return f"La courbe de {contexte} contient une valeur illisible."
        if any(nombre < 0 for nombre in nombres):
            return (f"La courbe de {contexte} ne peut pas porter d'heure "
                    "négative.")
        if sum(nombres) <= 0:
            return (f"La courbe de {contexte} est entièrement nulle : elle "
                    "ne décrit aucune journée.")
        return None

    @classmethod
    def _valider_jours_types(cls, saison, mapping):
        """CALX258 — la forme segmentée ``{jour_type: [24 valeurs]}``."""
        if not mapping:
            return (
                f"La courbe segmentée de la saison « {saison} » attend au "
                f"moins un type de jour ({', '.join(cls.JOURS_TYPES)})."
            )
        for jour_type, valeurs in mapping.items():
            if jour_type not in cls.JOURS_TYPES:
                return (
                    f"Type de jour inconnu : « {jour_type} » (saison "
                    f"« {saison} »). Types admis : "
                    f"{', '.join(cls.JOURS_TYPES)}."
                )
            erreur = cls._valider_courbe24(
                f"la saison « {saison} », type de jour « {jour_type} »",
                valeurs)
            if erreur:
                return erreur
        return None

    def clean(self):
        """Refuse, EN FRANÇAIS et en NOMMANT le champ, un profil indéfendable."""
        erreurs = {}
        if not (self.provenance or '').strip():
            erreurs['provenance'] = (
                "La provenance est obligatoire : un profil type sans "
                "provenance écrite ne peut être ni défendu devant un client "
                "ni distingué d'une hypothèse interne."
            )
        if not isinstance(self.courbe, dict) or not self.courbe:
            erreurs['courbe'] = (
                "La courbe attend au moins une saison "
                "(« {saison: [24 valeurs]} »)."
            )
        else:
            for saison, valeurs in self.courbe.items():
                if saison not in self.SAISONS:
                    erreurs['courbe'] = (
                        f"Saison inconnue : « {saison} ». Saisons admises : "
                        f"{', '.join(self.SAISONS)}."
                    )
                    break
                # CALX258 — forme SEGMENTÉE par type de jour, en plus de la
                # forme plate ``[24 valeurs]`` conservée à l'identique.
                if isinstance(valeurs, dict):
                    erreur = self._valider_jours_types(saison, valeurs)
                else:
                    erreur = self._valider_courbe24(
                        f"la saison « {saison} »", valeurs)
                if erreur:
                    erreurs['courbe'] = erreur
                    break
        if erreurs:
            raise ValidationError(erreurs)


class ParametresCalepinage(TenantModel):
    """CAL45 — LES réglages société du module : UNE base, sept extensions.

    Sept tâches du groupe voulaient chacune leur modèle de réglage (imagerie/
    pays, dégagements, zones-types, gabarits de disposition, presets, favoris
    matériel, gabarits de dossier) : sept modèles et sept migrations pour une
    même surface. Ici, UN enregistrement par société et une SECTION JSON par
    domaine. Chaque tâche suivante ÉTEND sa section — elle ne crée plus de
    modèle.

    ÉQUIVALENCE GARANTIE : une société sans réglage se comporte exactement
    comme aujourd'hui. Toutes les sections valent ``{}`` par défaut, et une
    section vide veut dire « comportement actuel », jamais « valeur nulle ».
    """

    #: Les sections ADMISES — source unique. Une clé inconnue est REFUSÉE en la
    #: nommant (on ne range pas un réglage dans un tiroir qui n'existe pas).
    SECTIONS = (
        'imagerie',            # CAL47 — fournisseur d'imagerie, pays
        'degagements',         # CAL71 — retraits de rive, allées
        'zones_types',         # CAL74 — zones réglementaires types
        'gabarits_disposition',  # CAL82 — gabarits de disposition
        'presets',             # CAL197 — presets de conception
        'favoris_materiel',    # CAL200 — matériel épinglé
        'norme_electrique',    # CAL130 — norme applicable + coefficients
        'lestage',             # CAL163 — paramètres de lestage SAISIS
        'simulation',          # CALX145 — réglages de simulation SAISIS
        'electrique_societe',  # CALX145 — seuils électriques de la société
        'documents',           # CALX307 — sections incluses dans les rapports
    )

    imagerie = models.JSONField('Imagerie et pays', default=dict, blank=True)
    degagements = models.JSONField('Dégagements', default=dict, blank=True)
    zones_types = models.JSONField('Zones types', default=dict, blank=True)
    gabarits_disposition = models.JSONField('Gabarits de disposition',
                                            default=dict, blank=True)
    presets = models.JSONField('Presets', default=dict, blank=True)
    favoris_materiel = models.JSONField('Favoris matériel', default=dict,
                                        blank=True)
    # ACAL320 (C-ACAL-065) — la section JSON ``gabarits_dossier`` est RETIRÉE :
    # jumelle dormante du modèle ``GabaritDossierReglementaire`` (le SEUL
    # mécanisme réel, lu par ``services/reglementaire.py``).

    class Meta:
        verbose_name = 'Réglages de calepinage'
        verbose_name_plural = 'Réglages de calepinage'
        constraints = [
            # Un enregistrement par société : deux jeux de réglages pour une
            # même société, c'est un réglage qui s'applique « parfois ».
            models.UniqueConstraint(fields=['company'],
                                    name='uniq_parametres_calepinage_societe'),
        ]

    def __str__(self):
        return f'Réglages calepinage — {self.company_id}'

    @classmethod
    def sections_inconnues(cls, donnees):
        """Les clés de ``donnees`` qui ne sont pas des sections admises."""
        return sorted(set(donnees or {}) - set(cls.SECTIONS))

    #: CAL130 — LA NORME ÉLECTRIQUE APPLICABLE et ses coefficients SAISIS.
    #:
    #: ``core/electrique`` cite des sources françaises en dur (ampacité
    #: « IEC 60364-5-52 tableau B.52.4, reprise NF C 15-100 », chute DC cible
    #: 1,5 % / max 3 % « UTE C 15-712-1 », parafoudre au-delà de 10 m, DDR
    #: 300 mA en régime TT) et le moteur rappelle lui-même qu'« aucun texte
    #: normatif marocain n'est présent dans ce dépôt ».
    #:
    #: RÈGLE D5 (fondateur) : pour ``pays=ma``, AUCUNE norme n'est supposée.
    #: Tant que la société n'en a pas choisi une, le calcul concerné est OMIS
    #: avec sa mention — jamais « NF C 15-100 » imprimée sur un chantier
    #: casablancais. Le jeu français ne s'applique que s'il est explicitement
    #: sélectionné (naturellement pour ``pays=fr``).
    #:
    #: Le champ est AJOUTÉ EN FIN DE CLASSE (migration ``0002``) : la section
    #: vide ``{}`` veut dire « aucune norme choisie », ce qui est exactement
    #: le comportement d'aujourd'hui — aucune société existante ne change de
    #: comportement en recevant ce champ.
    norme_electrique = models.JSONField('Norme électrique applicable',
                                        default=dict, blank=True)

    #: CAL163 — LES PARAMÈTRES DE LESTAGE, tous SAISIS avec leur source.
    #:
    #: Le moteur ne fait « aucune vérification de tenue mécanique » et « aucun
    #: texte normatif marocain n'est présent dans ce dépôt » : publier ici un
    #: coefficient de vent ou de neige « par défaut » serait exactement le
    #: chiffre inventé que la règle fondateur interdit. La société saisit donc
    #: vitesse de vent de référence, catégorie et coefficient de terrain,
    #: coefficients de pression, charge de neige, frottement — et jusqu'à la
    #: masse volumique de l'air et l'accélération de la pesanteur — CHACUN
    #: avec la référence du texte dont il sort (``{valeur, source}``).
    #:
    #: Section VIDE = aucun paramètre saisi, donc AUCUN résultat calculé : la
    #: feuille dit « paramètres à saisir » et ne publie rien. C'est le
    #: comportement d'aujourd'hui (aucun lestage n'existait), donc aucune
    #: société existante ne change de comportement en recevant ce champ
    #: (AJOUTÉ EN FIN DE CLASSE, migration ``0007``).
    lestage = models.JSONField('Paramètres de lestage', default=dict,
                               blank=True)

    #: CALX145 — LES RÉGLAGES DE SIMULATION, tous SAISIS avec leur provenance.
    #:
    #: Les neuf sections d'avant ne pouvaient accueillir ni un modèle
    #: d'incidence, ni une fenêtre d'années, ni une table de coefficients
    #: thermiques par type de pose : chaque étape de la chaîne de pertes
    #: aurait donc porté son propre coefficient en dur, ce qu'interdit la
    #: règle « zéro chiffre inventé ».
    #:
    #: Les clés ADMISES sont déclarées une par une dans
    #: ``services/parametres_cles.py`` (``CLES_SIMULATION``, surface
    #: APPEND-ONLY) ; chaque valeur se saisit ``{valeur, source, reference}``
    #: et une valeur sans source est refusée EN NOMMANT la clé. Une clé hors
    #: registre est refusée en la nommant elle aussi.
    #:
    #: Section VIDE = rien de saisi, donc chaque étape qui en dépend est
    #: OMISE avec son motif — jamais un forfait. C'est exactement le
    #: comportement d'aujourd'hui (aucune de ces valeurs n'existait), donc
    #: aucune société existante ne change de comportement en recevant ce
    #: champ (AJOUTÉ EN FIN DE CLASSE, migration ``0010``).
    simulation = models.JSONField('Réglages de simulation', default=dict,
                                  blank=True)

    #: CALX145 — LES SEUILS ÉLECTRIQUES DE LA SOCIÉTÉ, même discipline.
    #:
    #: Tolérances de polystring, seuil de déséquilibre, bornes du rapport
    #: DC/AC, correspondances de nomenclature, cos φ : les valeurs publiées
    #: par les logiciels du marché sont proposées en AIDE à la saisie, jamais
    #: préremplies ici — un seuil non saisi ne rend aucun verdict.
    #:
    #: Section VIDE = aucun seuil saisi, donc aucun contrôle rendu :
    #: comportement d'aujourd'hui, strictement inchangé (migration ``0010``).
    electrique_societe = models.JSONField('Seuils électriques de la société',
                                          default=dict, blank=True)

    #: CALX307 — LA CONFIGURATION DOCUMENTAIRE de la société, par CODE de
    #: document (``{code_document: {sections: [codes], langue: null}}``).
    #: Aujourd'hui seul ``rapport_etude`` (``services/rapport.CODE_DOCUMENT``)
    #: y range quelque chose (CALX292/CALX297) ; un futur document du module
    #: range sa PROPRE configuration sous SON code, dans cette MÊME section —
    #: pas un nouveau champ par document.
    #:
    #: ``sections`` ABSENT ou ``null`` = TOUTES les sections déclarées par le
    #: contrat (``rapport_etude.json``) : le comportement D'AUJOURD'HUI,
    #: strictement préservé (D12) — aucune société existante ne change de
    #: rapport en recevant ce champ (AJOUTÉ EN FIN DE CLASSE, migration
    #: ``0012``). Le détail de la validation (un code inconnu refusé en le
    #: nommant, une section ``obligatoire`` du contrat non décochable) vit
    #: dans ``services/rapport/sections_societe.py`` — appelé depuis
    #: ``clean()`` ci-dessous, pour que l'écriture normale des réglages
    #: (``services/parametres.enregistrer_parametres`` → ``full_clean``) la
    #: refuse au même titre que les onze autres sections.
    documents = models.JSONField('Documents', default=dict, blank=True)

    #: ACAL2152 (D-ACAL-383) — ``{section: {cle: texte}}`` : la référence d'ORIGINE d'un réglage dont la
    #: migration ``0046`` a réécrit les majuscules. Ce n'est PAS une section (jamais servie, jamais saisie) :
    #: l'empreinte de simulation la lit (``profil_depart.sections_pour_l_empreinte``) pour qu'un simple
    #: changement de casse ne périme aucune simulation, et la marche arrière la rend.
    textes_d_origine = models.JSONField("Textes d'origine", default=dict, blank=True, editable=False)

    def clean(self):
        """Chaque section est un OBJET — jamais une liste ni un scalaire."""
        erreurs = {}
        for section in self.SECTIONS:
            valeur = getattr(self, section, None)
            if valeur is None:
                continue
            if not isinstance(valeur, dict):
                erreurs[section] = (
                    f"La section « {section} » doit être un objet "
                    f"(reçu : {type(valeur).__name__})."
                )
        if erreurs:
            raise ValidationError(erreurs)
        self._valider_documents()

    def _valider_documents(self):
        """CALX307 — la sélection de sections du rapport d'étude, si réglée.

        Import FONCTION-LOCAL (même discipline que le reste du fichier), et
        UNIQUEMENT des FEUILLES : ``services/rapport/contrat`` (stdlib seule)
        et ``sections_societe``, jamais l'assembleur ``services/rapport`` —
        import-linter compte aussi les imports fonction-locaux, et les
        siens atteignent ``apps.stock.models``/``apps.ventes.models``
        (contrat CAL5, fix CI #714).
        """
        from .services.parametres_cles import CODE_RAPPORT_ETUDE
        from .services.rapport.contrat import RapportRefuse
        from .services.rapport.sections_societe import (
            configuration_document, valider_selection,
        )

        config = configuration_document(self, code=CODE_RAPPORT_ETUDE)
        codes = config.get('sections')
        if codes is None:
            return
        if not isinstance(codes, list):
            raise ValidationError({
                'documents': (
                    f"Le réglage « sections » du document "
                    f"« {CODE_RAPPORT_ETUDE} » doit être une liste de codes "
                    f"(reçu : {type(codes).__name__}).")})
        try:
            valider_selection(codes)
        except RapportRefuse as refus:
            raise ValidationError({refus.champ or 'documents': str(refus)})


class GabaritDossierReglementaire(TenantModel):
    """CAL190 — LE GABARIT d'un dossier réglementaire, FOURNI par la société.

    LE CONSTAT
    ----------
    La fabrique documentaire du module d'appels d'offres (parqué) ne connaissait
    que les pièces d'un appel d'offres ; aucun rail réglementaire n'existait
    dans ce dépôt, alors que la mémoire fondateur du 20/08/2026 désigne les
    rails FR (DP mairie, Enedis, Consuel) comme un GAP produit prioritaire.

    LA RÈGLE QUI GOUVERNE CE MODÈLE — AUCUNE PIÈCE INVENTÉE
    -------------------------------------------------------
    L'ERP ne fabrique AUCUN formulaire officiel qu'il n'a pas reçu. Le
    gabarit, l'intitulé du dossier, la liste de ses pièces et la référence de
    chaque pièce (numéro de CERFA, notice Consuel, documentation Enedis,
    circulaire marocaine…) sont **SAISIS ou DÉPOSÉS par la société** ; rien
    n'est reproduit de mémoire, et une société sans gabarit déposé ne voit
    **aucun dossier proposé** — pas de gabarit fictif en base.

    * ``fichier`` est une ``records.Attachment`` (primitive plateforme, ARC26
      — ``check_platform`` refuse tout nouveau champ fichier) : le fichier de
      gabarit vit dans le magasin générique, jamais dans un second magasin.
      Vide = gabarit DÉCLARÉ mais NON DÉPOSÉ : le dossier reste VISIBLE, avec
      « gabarit manquant » en clair (le masquer ferait croire que le dossier
      n'existe pas, alors que c'est le fichier qui manque — contrat CAL247).
    * ``pieces_attendues`` et ``champs`` sont des LISTES ORDONNÉES de
      descripteurs saisis ; chaque pièce porte sa ``source_reference``, et
      une pièce sans référence est refusée en la nommant.
    * ``pays`` est le code ISO 3166-1 alpha-2 (``ma``, ``fr``) : un gabarit
      appartient à un pays, parce qu'un dossier de raccordement n'a de sens
      que dans le sien.
    """

    #: Les CLÉS du calepinage qu'un champ de gabarit peut demander au serveur
    #: de préremplir (CAL191). Une clé hors de cette liste est refusée : un
    #: champ qui demande une donnée que le serveur ne sait pas produire
    #: resterait « à compléter » sans que personne ne sache pourquoi.
    CLES_PREREMPLISSAGE = (
        'societe_nom', 'client_nom', 'adresse', 'puissance_kwc',
        'nombre_modules', 'orientation_deg', 'inclinaison_deg',
    )

    #: Le fragment commun des deux refus « deux éléments, même code » : le
    #: service d'écriture y lit un CONFLIT (409), pas un corps mal formé.
    FRAGMENT_DOUBLON = 'portent le même code'

    #: Les types de champ admis (ils décrivent la SAISIE, pas une valeur).
    TYPES_CHAMP = ('texte', 'nombre', 'date')

    pays = models.CharField('Pays', max_length=2, db_index=True)
    code = models.SlugField('Code', max_length=60)
    genre = models.SlugField('Genre', max_length=40, blank=True, default='')
    intitule = models.CharField('Intitulé', max_length=200)
    #: ``[{code, intitule, obligatoire, source_reference}]`` — SAISIE.
    pieces_attendues = models.JSONField('Pièces attendues', default=list,
                                        blank=True)
    #: ``[{code, libelle, type, obligatoire, cle_calepinage}]`` — SAISIE.
    champs = models.JSONField('Champs du gabarit', default=list, blank=True)
    #: ACAL822 — quand la société a relu les pièces et limites de ce gabarit ;
    #: vide = jamais relu (aucune date n'est supposée).
    verifie_le = models.DateField('Vérifié le', null=True, blank=True)
    #: ``[{code, valeur, unite, source}]`` — SAISIE, chaque limite avec sa
    #: source ; aucune limite n'est livrée par le code (D-ACAL-43).
    limites = models.JSONField('Limites saisies', default=list, blank=True)
    #: Le FICHIER de gabarit déposé par la société (``records``, ARC26).
    fichier = models.ForeignKey(
        'records.Attachment',
        on_delete=models.SET_NULL,
        # on_delete: le gabarit survit au retrait de son fichier (il devient « à redéposer »)
        null=True, blank=True,
        related_name='gabarits_dossier_calepinage',
        verbose_name='Fichier de gabarit',
    )
    version = models.CharField('Version', max_length=20, blank=True,
                               default='')
    actif = models.BooleanField('Actif', default=True)
    depose_le = models.DateTimeField('Déposé le', null=True, blank=True)
    depose_par = models.ForeignKey(
        'authentication.CustomUser',
        on_delete=models.SET_NULL,  # on_delete: le gabarit survit au départ de son auteur
        null=True, blank=True,
        related_name='calepinage_gabarits_dossier',
        verbose_name='Déposé par',
    )

    class Meta:
        verbose_name = 'Gabarit de dossier réglementaire'
        verbose_name_plural = 'Gabarits de dossier réglementaire'
        ordering = ['pays', 'intitule', 'id']
        constraints = [
            models.UniqueConstraint(
                fields=['company', 'pays', 'code'],
                name='uniq_gabarit_dossier_par_societe_pays'),
        ]
        indexes = [
            models.Index(fields=['company', 'pays', 'actif'],
                         name='cal_gab_co_pays_idx'),
        ]

    def __str__(self):
        return self.intitule or self.code

    @property
    def fichier_present(self):
        """Le fichier de gabarit a-t-il été déposé ? (jamais deviné)."""
        return self.fichier_id is not None

    def clean(self):
        """Refuse, EN FRANÇAIS et en NOMMANT le champ, un gabarit indéfendable."""
        erreurs = {}
        pays = (self.pays or '').strip().lower()
        if len(pays) != 2 or not pays.isalpha():
            erreurs['pays'] = (
                "Le pays est un code à deux lettres (ISO 3166-1 alpha-2), "
                f"par exemple « ma » ou « fr » (reçu : « {self.pays} »)."
            )
        else:
            self.pays = pays
        if not (self.intitule or '').strip():
            erreurs['intitule'] = (
                "L'intitulé du dossier est obligatoire : il est porté par le "
                "gabarit de la société, jamais inventé par l'ERP."
            )
        erreur_pieces = self._erreur_pieces()
        if erreur_pieces:
            erreurs['pieces_attendues'] = erreur_pieces
        erreur_champs = self._erreur_champs()
        if erreur_champs:
            erreurs['champs'] = erreur_champs
        erreur_limites = self._erreur_limites()
        if erreur_limites:
            erreurs['limites'] = erreur_limites
        from django.utils import timezone

        if self.verifie_le and self.verifie_le > timezone.localdate():
            erreurs['verifie_le'] = (
                "La date de vérification ne peut pas être dans le futur.")
        if erreurs:
            raise ValidationError(erreurs)

    @staticmethod
    def _texte_plein(valeur):
        """Vrai pour une VRAIE chaîne non blanche et sans caractère nul — la
        règle du motif publié (``MOTIF_NON_BLANC_SANS_NUL``) : un nombre ou un
        objet n'est jamais lu comme texte (``str(5)``), et un NUL casserait
        l'INSERT JSONB (500)."""
        from core.champs_stricts import non_blanc

        return (isinstance(valeur, str) and '\x00' not in valeur
                and non_blanc(valeur))

    def _erreur_pieces(self):
        if not isinstance(self.pieces_attendues, list):
            return ("Les pièces attendues se donnent en liste ordonnée "
                    f"(reçu : {type(self.pieces_attendues).__name__}).")
        codes = set()
        for rang, piece in enumerate(self.pieces_attendues, start=1):
            if not isinstance(piece, dict):
                return (f"La pièce n°{rang} doit être un objet "
                        f"(reçu : {type(piece).__name__}).")
            if not self._texte_plein(piece.get('code')):
                return f"La pièce n°{rang} doit porter un code."
            code = piece['code'].strip()
            if code in codes:
                return f"Deux pièces portent le même code : « {code} »."
            codes.add(code)
            if not self._texte_plein(piece.get('intitule')):
                return (f"La pièce « {code} » doit porter son intitulé, tel "
                        "que le gabarit déposé le nomme.")
            if not self._texte_plein(piece.get('source_reference')):
                return (
                    f"La pièce « {code} » doit porter sa source (référence "
                    "CERFA, notice Consuel, documentation Enedis, texte "
                    "marocain…) : aucune liste de pièces n'est reproduite de "
                    "mémoire."
                )
            if not isinstance(piece.get('obligatoire', True), bool):
                return (f"La pièce « {code} » : « obligatoire » se donne en "
                        "booléen (true ou false).")
        return ''

    def _erreur_limites(self):
        """ACAL822 — chaque limite porte code, valeur numérique, unité ET
        source ; deux limites au même code : ``FRAGMENT_DOUBLON`` (409)."""
        if not isinstance(self.limites, list):
            return ("Les limites se donnent en liste ordonnée "
                    f"(reçu : {type(self.limites).__name__}).")
        codes = set()
        for rang, limite in enumerate(self.limites, start=1):
            if not isinstance(limite, dict):
                return (f"La limite n°{rang} doit être un objet "
                        f"(reçu : {type(limite).__name__}).")
            if not self._texte_plein(limite.get('code')):
                return f"La limite n°{rang} doit porter un code."
            code = limite['code'].strip()
            if code in codes:
                return f"Deux limites portent le même code : « {code} »."
            codes.add(code)
            valeur = limite.get('valeur')
            if (isinstance(valeur, bool)
                    or not isinstance(valeur, (int, float))
                    or valeur != valeur or valeur in (float('inf'),
                                                      float('-inf'))):
                return f"La limite « {code} » doit porter une valeur numérique."
            if not self._texte_plein(limite.get('unite')):
                return f"La limite « {code} » doit porter son unité."
            if not self._texte_plein(limite.get('source')):
                return (f"La limite « {code} » doit porter sa source (texte, "
                        "notice ou contrat qui la fixe) : aucune limite n'est "
                        "reproduite de mémoire.")
        return ''

    def _erreur_champs(self):
        if not isinstance(self.champs, list):
            return ("Les champs du gabarit se donnent en liste ordonnée "
                    f"(reçu : {type(self.champs).__name__}).")
        codes = set()
        for rang, champ in enumerate(self.champs, start=1):
            if not isinstance(champ, dict):
                return (f"Le champ n°{rang} doit être un objet "
                        f"(reçu : {type(champ).__name__}).")
            if not self._texte_plein(champ.get('code')):
                return f"Le champ n°{rang} doit porter un code."
            code = champ['code'].strip()
            if code in codes:
                return f"Deux champs portent le même code : « {code} »."
            codes.add(code)
            if not self._texte_plein(champ.get('libelle')):
                return f"Le champ « {code} » doit porter son libellé."
            type_champ = champ.get('type', 'texte')
            if type_champ not in self.TYPES_CHAMP:
                return (f"Type de champ inconnu pour « {code} » : "
                        f"« {type_champ} ». Types admis : "
                        f"{', '.join(self.TYPES_CHAMP)}.")
            if 'cle_calepinage' in champ and (
                    champ['cle_calepinage'] not in self.CLES_PREREMPLISSAGE):
                return (
                    f"Le champ « {code} » demande un préremplissage inconnu : "
                    f"« {champ['cle_calepinage']} ». Clés admises : "
                    f"{', '.join(self.CLES_PREREMPLISSAGE)}."
                )
            if not isinstance(champ.get('obligatoire', False), bool):
                return (f"Le champ « {code} » : « obligatoire » se donne en "
                        "booléen (true ou false).")
        return ''


class DossierReglementaire(TenantModel):
    """CAL190 — UN dossier réglementaire d'UN calepinage, sur SON gabarit.

    L'état du dossier (champs saisis, pièces jointes, génération) vit ici ;
    la FORME du dossier vit sur le gabarit de la société. Un dossier par
    (calepinage, gabarit) : deux dossiers sur le même gabarit seraient deux
    vérités pour une même démarche.

    ``document_id`` est OPAQUE (``PositiveIntegerField``) — le document GED
    produit est atteint par les SERVICES de la GED
    (``apps.ged.services``), jamais par une FK vers ses modèles : c'est ce
    que le contrat import-linter du module verrouille.
    """

    calepinage = models.ForeignKey(
        Calepinage,
        on_delete=models.CASCADE,  # on_delete: un dossier n'existe pas hors de son calepinage
        related_name='dossiers_reglementaires',
        verbose_name='Calepinage',
    )
    gabarit = models.ForeignKey(
        GabaritDossierReglementaire,
        on_delete=models.PROTECT,  # on_delete: un gabarit utilisé par un dossier ne disparaît jamais sous lui
        related_name='dossiers',
        verbose_name='Gabarit',
    )
    #: ``{code_champ: valeur}`` — la SAISIE de l'utilisateur, jamais un
    #: préremplissage : le prérempli est recalculé à la lecture (CAL191).
    champs_saisis = models.JSONField('Champs saisis', default=dict,
                                     blank=True)
    #: ``{code_piece: {attachment_id, depose_le}}`` — les pièces JOINTES.
    pieces_jointes = models.JSONField('Pièces jointes', default=dict,
                                      blank=True)
    genere_le = models.DateTimeField('Généré le', null=True, blank=True)
    #: Identifiant OPAQUE du document GED produit (jamais une FK ``ged``).
    document_id = models.PositiveIntegerField('Document (identifiant)',
                                              null=True, blank=True)
    #: ACAL239 — l'empreinte des ENTRÉES (``empreinte_des_entrees``) au moment
    #: de la génération : vide tant que le dossier n'a jamais été généré. Elle
    #: dit si le dossier a été produit sur une conception devenue périmée.
    genere_empreinte = models.CharField(
        'Empreinte des entrées à la génération', max_length=64, blank=True,
        default='')

    class Meta:
        verbose_name = 'Dossier réglementaire'
        verbose_name_plural = 'Dossiers réglementaires'
        ordering = ['id']
        constraints = [
            models.UniqueConstraint(
                fields=['calepinage', 'gabarit'],
                name='uniq_dossier_reglementaire_par_gabarit'),
        ]
        indexes = [
            models.Index(fields=['company', 'calepinage'],
                         name='cal_dos_co_cal_idx'),
        ]

    def __str__(self):
        return f'{self.gabarit} — {self.calepinage}'

    def clean(self):
        """Refuse, en français, un dossier incohérent avec son gabarit."""
        erreurs = {}
        if not isinstance(self.champs_saisis, dict):
            erreurs['champs_saisis'] = (
                "Les champs saisis se donnent en objet "
                f"(reçu : {type(self.champs_saisis).__name__})."
            )
        if not isinstance(self.pieces_jointes, dict):
            erreurs['pieces_jointes'] = (
                "Les pièces jointes se donnent en objet "
                f"(reçu : {type(self.pieces_jointes).__name__})."
            )
        if erreurs:
            raise ValidationError(erreurs)


class PoseReelle(TenantModel):
    """CAL212 — LE POSÉ RÉEL d'un pan, SAISI sur le chantier.

    LE CONSTAT
    ----------
    La capture terrain existe (``apps/installations/field_capture.py``,
    ``models_field.py``) mais ne porte AUCUNE notion de modules posés vs
    prévus : personne ne pouvait dire, après la pose, si le chantier avait
    suivi la variante retenue.

    LES DEUX DÉCISIONS GRAVÉES ICI
    ------------------------------
    * **L'ÉCART EST UNE SOUSTRACTION DE DEUX SAISIES RÉELLES**, jamais une
      estimation : le PRÉVU vient de la variante RETENUE du calepinage
      (CAL9/CAL209) et le POSÉ de cette table. Un pan sans saisie n'affiche
      AUCUN écart — pas un zéro rassurant (``services/asbuilt.py``).
    * **``releve_le`` est SAISIE**, jamais la date de synchronisation : le
      terrain et le réseau ne coïncident pas (même règle que ``PhotoSite`` et
      ``ReleveTerrain``), et une pose synchronisée le lendemain daterait du
      mauvais jour.

    ``ecarts_position`` est un TEXTE LIBRE : personne ne mesure au chantier
    des décalages au millimètre, et un champ numérique inviterait à inventer
    une précision que la saisie n'a pas.
    """

    calepinage = models.ForeignKey(
        Calepinage,
        on_delete=models.CASCADE,  # on_delete: un relevé de pose n'existe pas hors de son calepinage
        related_name='poses_reelles',
        verbose_name='Calepinage',
    )
    #: Le LIBELLÉ du pan au moment de la saisie (``label`` ou ``id``) — figé
    #: pour l'AFFICHAGE d'une ligne dont le pan a disparu (ACAL267).
    pan = models.CharField('Pan', max_length=120)
    #: ACAL267 — l'identifiant STABLE du pan (``production.cle_de_pan`` :
    #: ``zone.id``, ``PAN-<rang>`` sans id) : renommer le pan ne détache plus
    #: le relevé ; c'est LA clé d'unicité (un relevé par pan).
    zone_id = models.CharField('Identifiant du pan', max_length=120,
                               blank=True, default='')
    modules_poses = models.PositiveIntegerField('Modules réellement posés')
    ecarts_position = models.TextField("Écarts de position (texte libre)",
                                       blank=True, default='')
    releve_le = models.DateField('Relevé le')
    releve_par = models.ForeignKey(
        'authentication.CustomUser',
        on_delete=models.SET_NULL,  # on_delete: le relevé survit au départ de son auteur
        null=True, blank=True,
        related_name='calepinage_poses_reelles',
        verbose_name='Relevé par',
    )
    #: ACAL247 — le PRÉVU de la conception FIGÉ au moment du relevé : retoucher
    #: le toit après coup ne réécrit plus l'écart passé. ``None`` = relevé
    #: ancien, prévu encore calculé en vivant (jamais rejoué après coup : un
    #: prévu reconstitué serait un chiffre inventé).
    modules_prevus = models.PositiveIntegerField(
        'Modules prévus au relevé', null=True, blank=True)
    #: D'où vient ce prévu figé (ex. « conception ») — vide si non figé.
    prevu_source = models.CharField('Source du prévu figé', max_length=20,
                                    blank=True, default='')

    class Meta:
        verbose_name = 'Pose réelle (as-built)'
        verbose_name_plural = 'Poses réelles (as-built)'
        ordering = ['pan', 'id']
        constraints = [
            # Un seul relevé par pan : deux comptes posés pour un même pan,
            # c'est un écart qui dépend de la ligne qu'on regarde. ACAL267 —
            # le pan est son identifiant STABLE, plus son libellé (deux pans
            # de même libellé sont deux relevés indépendants).
            models.UniqueConstraint(
                fields=['calepinage', 'zone_id'],
                name='uniq_pose_reelle_par_zone'),
        ]
        indexes = [
            models.Index(fields=['company', 'calepinage'],
                         name='cal_pos_co_cal_idx'),
        ]

    def __str__(self):
        return f'{self.pan} — {self.modules_poses} module' + ('s' if (self.modules_poses or 0) > 1 else '')

    def clean(self):
        """Refuse, EN FRANÇAIS et en NOMMANT le champ, une saisie indatable."""
        from django.utils import timezone

        erreurs = {}
        if not (self.pan or '').strip():
            erreurs['pan'] = (
                "Le pan est obligatoire : un compte posé qui ne dit pas sur "
                "quel pan il porte ne se compare à rien."
            )
        if self.releve_le is None:
            erreurs['releve_le'] = (
                "La date du relevé est obligatoire : elle est saisie, jamais "
                "déduite de la date de synchronisation."
            )
        elif self.releve_le > timezone.localdate():
            erreurs['releve_le'] = (
                "La date du relevé ne peut pas être dans le futur "
                f"(reçu : {self.releve_le:%d/%m/%Y})."
            )
        if erreurs:
            raise ValidationError(erreurs)


class SystemeFixation(TenantModel):
    """CALX358 — un SYSTÈME DE FIXATION du catalogue de la société.

    LE CONSTAT
    ----------
    Le seul objet de pose du dépôt était le kit de géométrie (pas de rangée,
    longueur de pente, faîtage, emprise, produit prix), lu aujourd'hui dans les
    réglages société (``services/kits_catalogue.kits_de_societe``) et combiné
    par ``services/kits.py``. Aucun rail, aucune pince, aucun crochet, aucun lest n'était modélisé.

    PRÉPARER, SANS RIEN RETIRER
    ---------------------------
    Ce catalogue PRÉPARE le remplacement du kit de géométrie DANS
    ``apps.calepinage`` : ``services/kits.py`` n'est pas touché (D-CALX 2).
    Les lectures
    passent par ``services/catalogue_fixation.py`` (``selectors.py`` n'est
    pas rouvert).

    Catalogue VIDE par défaut (migration ``0014``, additive) : une société
    qui ne saisit rien se comporte exactement comme aujourd'hui (D12). Un
    système sans PROVENANCE est refusé, en nommant le champ — une
    nomenclature tirée d'un catalogue qu'on ne sait pas sourcer ne se défend
    pas devant un chantier.
    """

    class ModePose(models.TextChoices):
        TOITURE_INCLINEE = 'toiture_inclinee', 'Toiture inclinée'
        # CIQ112 — bac acier (le toit C&I le plus courant) : pose AFFLEURANTE
        # même faiblement pentu. Choix ADDITIF ; vocabulaire partagé avec le
        # catalogue (``core.product_roles.TYPES_POSE``, parité testée).
        BAC_ACIER = 'bac_acier', 'Bac acier'
        TOIT_PLAT_LESTE = 'toit_plat_leste', 'Toit plat — lesté'
        TOIT_PLAT_FIXE = 'toit_plat_fixe', 'Toit plat — fixé'
        SOL = 'sol', 'Au sol'
        OMBRIERE = 'ombriere', 'Ombrière'
        AUTRE = 'autre', 'Autre'

    code = models.SlugField('Code', max_length=60)
    libelle = models.CharField('Libellé', max_length=200)
    fabricant = models.CharField('Fabricant', max_length=120, blank=True,
                                 default='')
    mode_pose = models.CharField('Mode de pose', max_length=20,
                                 choices=ModePose.choices,
                                 default=ModePose.TOITURE_INCLINEE)
    actif = models.BooleanField('Actif', default=True)
    #: OBLIGATOIRE — d'où vient la définition du système (notice du
    #: fabricant, référence du document, date). Refusé sans elle.
    provenance = models.TextField('Provenance')
    #: ACAL566 — les couvertures servies (``catalogue_fixation.COUVERTURES``).
    couvertures = models.JSONField('Couvertures servies', default=list, blank=True)
    #: ACAL568 — valeurs de pose DÉCLARÉES par le système (mm) : distance
    #: rail-bord, porte-à-faux du rail et son maximum, plus la ``source``.
    #: Vide par défaut ; lu par ``services/controles_pose.py``.
    controles_pose = models.JSONField('Contrôles de pose', default=dict, blank=True)

    class Meta:
        verbose_name = 'Système de fixation'
        verbose_name_plural = 'Systèmes de fixation'
        ordering = ['libelle', 'id']
        constraints = [
            models.UniqueConstraint(
                fields=['company', 'code'],
                name='uniq_systeme_fixation_code_par_societe'),
        ]
        indexes = [
            models.Index(fields=['company', 'actif'],
                         name='cal_sfx_co_actif_idx'),
        ]

    def __str__(self):
        return self.libelle or self.code

    def clean(self):
        """Refuse, EN FRANÇAIS et en NOMMANT le champ, un système muet."""
        erreurs = {}
        if not (self.code or '').strip():
            erreurs['code'] = ("Le code du système est obligatoire : c'est "
                               "lui que la nomenclature cite.")
        if not (self.libelle or '').strip():
            erreurs['libelle'] = "Le libellé du système est obligatoire."
        if not (self.provenance or '').strip():
            erreurs['provenance'] = (
                "La provenance du système est obligatoire (notice du "
                "fabricant, référence du document) : un catalogue qu'on ne "
                "sait pas sourcer ne produit aucune nomenclature défendable."
            )
        if erreurs:
            raise ValidationError(erreurs)


class ComposantFixation(TenantModel):
    """CALX358 — un COMPOSANT d'un système de fixation, et SA règle de
    quantité.

    La QUANTITÉ n'est jamais écrite ici : elle est DÉRIVÉE du document de
    conception par ``services/fixation.py`` (CALX359), selon la ``regle``
    SAISIE ``{base, facteur?, diviseur?, libelle_facteur?,
    libelle_diviseur?}`` — contrat ``calepinage_fixation_bom.json``. Une clé
    ABSENTE de la règle ne fait pas partie de la formule ; une clé PRÉSENTE à
    ``null`` est un paramètre déclaré mais NON SAISI (la ligne sort alors à
    ``null`` en le nommant, jamais une quantité de repli).

    ``produit_id`` est un identifiant OPAQUE (patron ``Calepinage.lead_id``) :
    jamais une FK dure vers ``stock``, résolu borné société par
    ``apps.stock.selectors`` à la lecture. ``source`` est OBLIGATOIRE : un
    composant sans source est REFUSÉ en nommant le champ.
    """

    class Role(models.TextChoices):
        RAIL = 'rail', 'Rail'
        PINCE_MILIEU = 'pince_milieu', 'Pince de milieu'
        PINCE_FIN = 'pince_fin', 'Pince de fin'
        CROCHET = 'crochet', 'Crochet'
        EMBOUT = 'embout', 'Embout'
        LEST = 'lest', 'Lest'
        VISSERIE = 'visserie', 'Visserie'
        ECHAFAUDAGE = 'echafaudage', 'Échafaudage'  # ACAL598

    systeme = models.ForeignKey(
        SystemeFixation,
        on_delete=models.CASCADE,  # on_delete: un composant n'existe pas hors de son système
        related_name='composants',
        verbose_name='Système de fixation',
    )
    #: Produit du stock rattaché — identifiant OPAQUE, ``None`` = aucun.
    produit_id = models.PositiveIntegerField('Produit (identifiant)',
                                             null=True, blank=True)
    role = models.CharField('Rôle', max_length=20, choices=Role.choices)
    libelle = models.CharField('Composant', max_length=160)
    unite = models.CharField('Unité', max_length=12)
    #: La règle de quantité SAISIE — voir la docstring. ``{}`` = non saisie.
    regle = models.JSONField('Règle de quantité', default=dict, blank=True)
    #: OBLIGATOIRE — d'où viennent le composant et sa règle.
    source = models.TextField('Source')
    #: L'ordre d'affichage DANS le système (la nomenclature le suit).
    ordre = models.PositiveIntegerField('Ordre', default=0)

    class Meta:
        verbose_name = 'Composant de fixation'
        verbose_name_plural = 'Composants de fixation'
        ordering = ['systeme', 'ordre', 'id']
        indexes = [
            models.Index(fields=['company', 'systeme'],
                         name='cal_cfx_co_sys_idx'),
        ]

    def __str__(self):
        return self.libelle or self.get_role_display()

    def clean(self):
        """Refuse, EN FRANÇAIS et en NOMMANT le champ, un composant muet."""
        from .services.catalogue_fixation import erreur_de_regle

        erreurs = {}
        if not (self.libelle or '').strip():
            erreurs['libelle'] = "Le libellé du composant est obligatoire."
        if not (self.unite or '').strip():
            erreurs['unite'] = ("L'unité du composant est obligatoire "
                                "(« u », « m », « kg »…).")
        if not (self.source or '').strip():
            erreurs['source'] = (
                "La source du composant est obligatoire (notice du fabricant, "
                "référence du document) : aucun composant n'entre au "
                "catalogue sans elle."
            )
        message = erreur_de_regle(self.regle)
        if message:
            erreurs['regle'] = message
        systeme = getattr(self, 'systeme', None) if self.systeme_id else None
        if (systeme is not None and self.company_id
                and systeme.company_id != self.company_id):
            erreurs['systeme'] = ("Le système de fixation appartient à une "
                                  "autre société.")
        if erreurs:
            raise ValidationError(erreurs)


class ProductionMesuree(TenantModel):
    """ACAL887 — l'énergie MESURÉE d'un mois de l'installation posée.

    Une ligne = un mois (1-12) d'une année pour un calepinage : le kWh
    réellement livré, saisi ou collé. Elle n'est comparée qu'au P50 mensuel
    SERVI (``production.mensuel[]``) ; l'écart est publié, jamais jugé (aucun
    seuil, aucune alerte). ``company`` vient du calepinage (serveur), jamais
    du corps de la requête.
    """

    calepinage = models.ForeignKey(
        Calepinage,
        on_delete=models.CASCADE,  # on_delete: une mesure n'existe pas hors de son calepinage
        related_name='productions_mesurees',
        verbose_name='Calepinage',
    )
    annee = models.PositiveSmallIntegerField('Année')
    mois = models.PositiveSmallIntegerField('Mois (1 à 12)')
    kwh_mesure = models.DecimalField('Énergie mesurée (kWh)', max_digits=12,
                                     decimal_places=3)
    saisi_par = models.ForeignKey(
        'authentication.CustomUser',
        on_delete=models.SET_NULL,  # on_delete: la mesure survit au départ de son auteur
        null=True, blank=True,
        related_name='calepinage_productions_mesurees',
        verbose_name='Saisi par',
    )
    saisi_le = models.DateTimeField('Saisi le', default=timezone.now)

    class Meta:
        verbose_name = 'Production mesurée'
        verbose_name_plural = 'Productions mesurées'
        ordering = ['annee', 'mois']
        constraints = [
            models.UniqueConstraint(
                fields=['calepinage', 'annee', 'mois'],
                name='uniq_production_mesuree_mois'),
        ]
        indexes = [
            models.Index(fields=['company', 'calepinage'],
                         name='cal_prm_co_cal_idx'),
        ]

    def __str__(self):
        return f'{self.annee}-{self.mois:02d} — {self.kwh_mesure} kWh'
