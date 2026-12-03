"""N64 / N65 — Tarification ONEE + hypothèses ROI/productible, par société.

Une couche de RÉGLAGES VERSIONNÉS par société pour tout ce qui pilote le calcul
d'économies/ROI d'un projet solaire au Maroc : le barème ONEE résidentiel (TTC),
le modèle de facturation (progressif ≤150 kWh, sélectif au-delà), la classe
« force motrice / agricole » (moins chère), la valorisation du surplus injecté
(par défaut DÉSACTIVÉE — pas de net-metering au Maroc), et les hypothèses de
productible (PVGIS au point GPS exact, repli manuel conservateur hors-ligne).

TOUTE valeur est éditable ; son DÉFAUT codé ici est EXACTEMENT le chiffre
réel/spec courant (barème ONEE 2024 TTC). Rien n'est codé en dur ailleurs :
le service de calcul (``tariff.py``) lit ces réglages. Les hypothèses ROI par
défaut sont CONSERVATRICES (elles sous-estiment les économies).

``company`` est posée CÔTÉ SERVEUR (jamais lue du corps d'une requête). Un seul
enregistrement par société (singleton, comme ``CompanyProfile`` /
``DocumentTemplates``). ``version`` s'incrémente à chaque sauvegarde modifiée
pour tracer quelle révision du barème a servi à un chiffrage.

``app_label`` explicite : ce module n'est pas importé par ``models.py`` (gardé
séparé pour l'indépendance des lanes) ; il est chargé via ``apps.py`` ready().
La table reste ``parametres_tariffsettings`` (additif, une seule migration).

Aucune donnée de prix d'achat / marge : ce sont des tarifs publics de réseau et
des hypothèses d'irradiation, jamais des données client-confidentielles.
"""
from decimal import Decimal

from django.db import models

from apps.parametres.tariff import sensibilites_ci_par_defaut


# ── Barème résidentiel ONEE — défauts TTC (jamais de TVA en plus) ─────────────
# Tranches mensuelles (kWh) → prix MAD/kWh TTC. ORDRE FONDATEUR (19/08/2026) —
# TVA 20 % depuis le 01/01/2026 (16 % en 2024, 18 % en 2025) : les six prix ont
# été re-dérivés HT × 1,20 (voir apps/ventes/quote_engine/pricing.py
# ONEE_TRANCHES pour la dérivation complète HT/TTC par tranche et l'ancre
# fondateur — tranche >500 kWh = 1,622856 MAD/kWh TTC, vérifiée facture réelle).
#   0–100   = 0.916272
#   101–150 = 1.091388  (et 151–210 = 1.091388 aussi)
#   211–310 = 1.187388
#   311–510 = 1.381704  ← CORRIGÉ (décision fondateur D5, 29/08/2026)
#   >510    = 1.622856
# CORRECTION T5 (D5) : 1.381704 et non 1.405116. La tranche 311–510 est la
# SEULE couverte par une facture réelle 2026 (SRM Casablanca-Settat
# n° 643769639 du 08/05/2026 : 359 kWh × 1,15142 HT = 496,03 TTC ⇒ 1,15142 ×
# 1,20 = 1.381704). Elle réfute l'extrapolation « HT constant » qui donnait
# 1.405116 : au passage TVA 18 → 20 %, c'est le TTC qui est resté constant.
# Les cinq autres valeurs restent extrapolées faute de facture.
# Le service de calcul applique le MODÈLE (progressif ≤150 / sélectif >150 avec
# tolérance 10 kWh décalant les bornes opératoires à 210/310/510). Le barème ici
# n'est que la liste des paliers + prix ; la logique vit dans ``tariff.py``.
# ÉDITABLE PAR SOCIÉTÉ : ces six valeurs sont le DÉFAUT ; une société peut les
# surcharger via ``TariffSettings.residential_tiers`` (Paramètres →
# Tarification & ROI). Le moteur de devis lit la surcharge via
# ``apps.parametres.selectors.residential_tranches_for``.
#
# SECONDE IMPLÉMENTATION INDÉPENDANTE — apps/ventes/quote_engine/pricing.py
# ``ONEE_TRANCHES`` (consommée par le moteur de devis/PDF, pas par l'étude)
# porte la MÊME grille/règle, en float, avec des bornes NOMINALES
# (200/300/500) + ``boundary_tolerance`` repliée au calcul plutôt que des
# bornes déjà effectives. Volontairement PAS unifiées (hors périmètre) —
# verrouillées d'accord par apps/ventes/tests/test_tariff_drift_lock.py : si
# l'une bouge seule, ce test passe au rouge.
DEFAULT_RESIDENTIAL_TIERS = [
    {"max_kwh": 100, "prix_kwh_ttc": "0.916272"},
    {"max_kwh": 150, "prix_kwh_ttc": "1.091388"},
    {"max_kwh": 210, "prix_kwh_ttc": "1.091388"},
    {"max_kwh": 310, "prix_kwh_ttc": "1.187388"},
    {"max_kwh": 510, "prix_kwh_ttc": "1.381704"},  # D5 — prouvé facture
    {"max_kwh": None, "prix_kwh_ttc": "1.622856"},  # None = palier supérieur ouvert
]


class TariffSettings(models.Model):
    """Tarif ONEE + hypothèses ROI/productible éditables, par société (singleton).

    Tous les champs portent leur DÉFAUT = chiffre courant/spec. Tant que rien
    n'est édité, ``tariff.py`` calcule avec ces défauts conservateurs.
    """

    company = models.OneToOneField(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True,
        blank=True,
        related_name='tariff_settings',
    )

    # ── N64 — barème résidentiel ONEE (liste de paliers, prix TTC) ──
    # JSON : [{max_kwh: int|null, prix_kwh_ttc: "0.916272"}, ...] ordonné croissant.
    # NULL/[] → le service applique ``DEFAULT_RESIDENTIAL_TIERS``.
    residential_tiers = models.JSONField(null=True, blank=True)

    # Tolérance (kWh) qui décale les bornes opératoires du mode sélectif
    # (210/310/510 au lieu de 200/300/500). Défaut 10 (spec).
    tolerance_kwh = models.PositiveIntegerField(default=10)

    # Seuil (kWh/mois) à partir duquel on bascule du PROGRESSIF au SÉLECTIF.
    # Défaut 150 (spec : ≤150 progressif, >150 sélectif).
    selective_threshold_kwh = models.PositiveIntegerField(default=150)

    # ── CJ2a — charges FIXES mensuelles de l'abonnement (MAD TTC/mois) ──
    # ORDRE FONDATEUR (CJ2) : « don't forget the rent of compteur and media tax
    # in both calculators kwh→mad and mad→kwh ».
    #
    # Trois factures RÉELLES du fondateur (SRM Casablanca-Settat, zone
    # Nouaceur) donnent DEUX lignes fixes, pas une : « LOCATION DU COMPTEUR »
    # 18,28 HT et « ENTRETIEN DU BRANCHEMENT » 15,00 HT — soit 39,94 TTC/mois
    # à la TVA 2026 de 20 %. Ces montants sont le DÉFAUT SOURCÉ, codé dans
    # apps/ventes/quote_engine/bareme.py avec sa provenance.
    #
    # Ce champ n'existe donc PAS pour combler une inconnue, mais pour qu'une
    # société d'une AUTRE zone (ou avec un autre calibre de compteur) puisse
    # substituer ses propres relevés. VIDE = on applique le défaut sourcé ;
    # renseigné = ce montant REMPLACE EN BLOC les deux lignes.
    #
    # EFFET : s'annule EXACTEMENT dans une économie (charge fixe des deux
    # côtés de « facture avant − facture après ») — la compter comme une
    # économie serait un mensonge, le client garde son abonnement. Elle ne
    # compte QUE pour le back-calcul MAD→kWh, qu'elle rend juste.
    redevance_compteur_mad_mois = models.DecimalField(
        max_digits=7, decimal_places=2, null=True, blank=True,
        verbose_name='Charges fixes abonnement (MAD TTC/mois)',
        help_text="Total TTC des lignes fixes de votre facture (location du "
                  "compteur + entretien du branchement). Sert à retirer "
                  "l'abonnement d'un montant de facture avant de le convertir "
                  "en kWh. Aucun défaut n'est appliqué à la conversion : "
                  "VIDE = conversion refusée ; saisir 0 si votre facture "
                  "n'en porte pas.")

    # ── N64 — classe « force motrice / agricole » (séparée, moins chère) ──
    # Tarif unique MAD/kWh TTC pour pompage/force motrice : ~0.90–0.95, JAMAIS
    # le haut barème résidentiel. Défaut conservateur 0.9500.
    force_motrice_prix_kwh_ttc = models.DecimalField(
        max_digits=6, decimal_places=4, default=Decimal('0.9500'))

    # ── N64 — surplus injecté ──
    # Compensation/net-metering du surplus ? Par défaut FAUX (pas de
    # net-metering au Maroc : le surplus vaut zéro, on dimensionne sur
    # l'autoconsommation).
    surplus_injecte_compense = models.BooleanField(default=False)
    # Tarif de rachat du surplus (MAD/kWh) — n'a d'effet QUE si la compensation
    # est activée ci-dessus. Défaut 0 (surplus non valorisé).
    surplus_prix_kwh_ttc = models.DecimalField(
        max_digits=6, decimal_places=4, default=Decimal('0.0000'))

    # ── N64 — hypothèses ROI conservatrices (sous-estiment les économies) ──
    # Part de la production solaire réellement autoconsommée (et donc évitée sur
    # la facture) si rien d'autre n'est connu. Conservateur : 70 %.
    autoconsommation_pct_defaut = models.DecimalField(
        max_digits=5, decimal_places=2, default=Decimal('70.00'))
    # Pertes système globales appliquées au productible (onduleur, câblage,
    # salissure, température). Conservateur : 20 % de pertes.
    pertes_systeme_pct = models.DecimalField(
        max_digits=5, decimal_places=2, default=Decimal('20.00'))

    # ── N65 — productible / irradiation (PVGIS + repli manuel) ──
    # Interroger PVGIS au point GPS exact du site ?
    pvgis_actif = models.BooleanField(default=True)
    # Repli conservateur (kWh/kWc/an) quand PVGIS est indisponible (réseau
    # bloqué) ou désactivé. Maroc : 1500–1900 ; défaut prudent 1500.
    productible_manuel_kwh_kwc = models.DecimalField(
        max_digits=7, decimal_places=1, default=Decimal('1500.0'))
    # Inclinaison & azimut par défaut des modules (convention founder N65 :
    # Sud 0 / Est −90 / Ouest +90 / Nord +180). Fondateur 03/12/2026 : 20°
    # (``pvgis_profils.PVGIS_ANGLE_DEG``, l'inclinaison SUPPOSÉE de l'ERP) ;
    # 30° avant (migration 0149 : seules les lignes restées à 30 passent à 20).
    inclinaison_defaut_deg = models.PositiveIntegerField(default=20)
    azimut_defaut_deg = models.IntegerField(default=0)

    # ── versionnement (incrémenté à chaque modification effective) ──
    version = models.PositiveIntegerField(default=1)
    date_modification = models.DateTimeField(auto_now=True)

    class Meta:
        app_label = 'parametres'
        verbose_name = 'Tarification & ROI'
        verbose_name_plural = 'Tarifications & ROI'

    def __str__(self):
        return f'Tarification & ROI (v{self.version})'

    @classmethod
    def _charger(cls, company=None):
        """Lecture NON mémoïsée (ou création) — voir ``get`` (APRF2).

        Sans société, retombe sur l'instance pk=1 (rétro-compat, comme
        ``CompanyProfile.get`` / ``DocumentTemplates.get``)."""
        if company is not None:
            obj, _ = cls.objects.get_or_create(company=company)
            return obj
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    @staticmethod
    def _cle_memo_id(company_id):
        """APRF2 — clé du mémo par requête ; porte TOUJOURS l'identité société
        (aucune fuite multi-tenant)."""
        return ('parametres.tariff_settings.get', company_id)

    @classmethod
    def get(cls, company=None):
        """Retourne (ou crée) l'enregistrement pour une société donnée.

        APRF2 — MÉMOÏSÉ PAR REQUÊTE (``core.request_cache``, même patron que
        ``CompanyProfile.get``) : la liste des devis le lisait deux fois PAR
        ligne. Hors requête (Celery, PDF, shell) le cache est inactif : une
        requête par appel, comme avant. ``save()`` invalide le mémo."""
        from core import request_cache
        return request_cache.memoize(
            cls._cle_memo_id(getattr(company, 'id', None)),
            lambda: cls._charger(company))

    def save(self, *args, **kwargs):
        # APRF2 — toute écriture périme le mémo de CETTE requête (clé société
        # ET clé sans société, qui peut viser la même ligne pk=1).
        from core import request_cache
        for company_id in {self.company_id, None}:
            request_cache.forget(self._cle_memo_id(company_id))
        return super().save(*args, **kwargs)

    def effective_tiers(self):
        """Liste de paliers à utiliser : surcharge si renseignée, sinon défaut.

        Chaque palier = {max_kwh: int|None, prix_kwh_ttc: Decimal}. La liste est
        triée par borne croissante (None = palier ouvert en dernier).
        """
        raw = self.residential_tiers if isinstance(
            self.residential_tiers, list) and self.residential_tiers \
            else DEFAULT_RESIDENTIAL_TIERS
        tiers = []
        for t in raw:
            mk = t.get('max_kwh', None)
            tiers.append({
                'max_kwh': None if mk in (None, '', 0) else int(mk),
                'prix_kwh_ttc': Decimal(str(t.get('prix_kwh_ttc', '0'))),
            })
        # Bornes finies d'abord (croissant), palier ouvert (None) en dernier.
        tiers.sort(key=lambda t: (t['max_kwh'] is None, t['max_kwh'] or 0))
        return tiers

    # ═════════════════════════════════════════════════════════════════════════
    # LOT 5 (CALX274 →) — réglages tarifaires SAISIS, ajoutés EN FIN de classe
    # (les numéros de ligne des ``get_or_create`` ci-dessus restent ceux de la
    # base ``docs/get-or-create-audit.md``). Toute la validation vit dans
    # ``apps.parametres.tariff.erreurs_reglages_tarif`` (pure, testable sans
    # base) ; ``clean`` ne fait que la relayer en nommant le champ fautif.
    # ═════════════════════════════════════════════════════════════════════════

    # ── CALX274 — tranches horaires (time-of-use) SAISIES par la société ──
    # Les quatre champs sont VIDES par défaut : aucune grille horaire n'est
    # supposée. Tant que la grille, sa source ET sa date ne sont pas saisies,
    # ``apps.parametres.selectors.tou_pour`` rend ``None`` et toute économie
    # horaire est OMISE avec son motif (jamais les anciens 1,45 / 1,15 / 0,85
    # « à confirmer » de ``apps/ventes/solar_design.py``).
    tou_heures = models.JSONField(
        null=True, blank=True,
        verbose_name='Tranche de chaque heure (00 h → 23 h)',
        help_text="24 libellés de tranche, un par heure de la journée "
                  "(ex. « creuse », « pleine », « pointe »), tels que votre "
                  "facture ou votre contrat les nomme.")
    tou_tarifs = models.JSONField(
        null=True, blank=True,
        verbose_name='Tarif de chaque tranche (MAD/kWh)',
        help_text="Objet {tranche: MAD/kWh} : un tarif par libellé employé "
                  "dans les tranches horaires.")
    tou_source = models.TextField(
        blank=True, default='',
        verbose_name='Source des tarifs horaires',
        help_text="Obligatoire dès qu'une grille est saisie : facture, contrat "
                  "ou barème officiel d'où viennent ces valeurs.")
    tou_date_source = models.DateField(
        null=True, blank=True,
        verbose_name='Date de la source des tarifs horaires')

    # ── CALX276 — mécanisme de compensation du surplus, TYPÉ et SAISI ──
    # Vide par défaut : le surplus n'est pas valorisé (``tariff.
    # MOTIF_MECANISME_NON_SAISI``). Le tarif de rachat reste
    # ``surplus_prix_kwh_ttc`` — 0 (son défaut) = non saisi, jamais supposé.
    # Les clés sont celles de ``apps.parametres.tariff.MECANISMES_COMPENSATION``
    # (un test verrouille l'égalité).
    MECANISMES_COMPENSATION_CHOICES = [
        ('injection_totale', 'Injection totale (toute la production vendue)'),
        ('surplus', 'Surplus (autoconsommation + vente du surplus)'),
        ('net_metering_report', 'Net-metering avec report de crédit'),
    ]
    mecanisme_compensation = models.CharField(
        max_length=24, blank=True, default='',
        choices=MECANISMES_COMPENSATION_CHOICES,
        verbose_name='Mécanisme de compensation du surplus',
        help_text="Vide = le surplus injecté n'est pas valorisé. À choisir "
                  "selon votre contrat de raccordement.")
    report_periode = models.PositiveSmallIntegerField(
        null=True, blank=True,
        verbose_name='Période de report du crédit (mois)',
        help_text="Net-metering avec report : pendant combien de mois un "
                  "crédit d'énergie reste reportable.")
    plafond_annuel_kwh = models.DecimalField(
        max_digits=12, decimal_places=2, null=True, blank=True,
        verbose_name='Plafond annuel d’énergie compensée (kWh)')
    ratio_compensation = models.DecimalField(
        max_digits=5, decimal_places=4, null=True, blank=True,
        verbose_name='Ratio de compensation (0 à 1)',
        help_text="1 = un kWh injecté compense un kWh soutiré.")

    # ── CALX277 — structure de la grille (sociétés hors Maroc comprises) ──
    # ``tranches`` (défaut) = le barème à paliers ci-dessus, facture
    # INCHANGÉE. ``prix_unique`` / ``deux_postes`` exigent LEURS prix saisis
    # (refus nommant le champ manquant). Clés = ``tariff.STRUCTURES_TARIF``.
    STRUCTURES_TARIF_CHOICES = [
        ('tranches', 'Tranches de consommation (barème à paliers)'),
        ('prix_unique', 'Prix unique du kWh'),
        ('deux_postes', 'Deux postes horaires (heures hautes / basses)'),
    ]
    structure_tarif = models.CharField(
        max_length=12, default='tranches', choices=STRUCTURES_TARIF_CHOICES,
        verbose_name='Structure du tarif')
    pays_tarif = models.CharField(
        max_length=2, blank=True, default='',
        verbose_name='Pays du tarif (code ISO à deux lettres)')
    prix_unique_kwh = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True,
        verbose_name='Prix unique du kWh')
    poste_haut = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True,
        verbose_name='Prix du kWh en heures hautes')
    poste_bas = models.DecimalField(
        max_digits=9, decimal_places=6, null=True, blank=True,
        verbose_name='Prix du kWh en heures basses')

    # ── CALX278 — taxes séparées des prix ──
    # VRAI (défaut) = aujourd'hui : les prix saisis sont TTC, facture
    # inchangée. FAUX = prix HT, les ``taxes`` saisies (chacune AVEC sa
    # source) s'appliquent et la facture publie HT / taxes / TTC.
    prix_incluent_taxes = models.BooleanField(
        default=True,
        verbose_name='Les prix saisis incluent les taxes',
        help_text="Décocher si vos prix sont hors taxes : les taxes "
                  "saisies ci-dessous seront alors appliquées.")
    taxes = models.JSONField(
        null=True, blank=True,
        verbose_name='Taxes de la facture',
        help_text="Liste [{libelle, taux_pct, assiette (energie|total), "
                  "source}] — chaque taxe porte sa source.")
    charge_minimale_mad_jour = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True,
        verbose_name='Charge minimale (par jour)',
        help_text="Montant minimal facturé par jour, dans la même base que "
                  "les prix (TTC ou HT).")

    # ── CALX279 — indexation annuelle du tarif, SAISIE et sourcée ──
    # Vide par défaut : toute projection est à tarif CONSTANT (0 %, décision
    # fondateur QRES54) avec la mention « aucune indexation saisie » —
    # jamais les 6 %/an d'avant. Un taux sans source est refusé.
    indexation_tarif_pct_an = models.DecimalField(
        max_digits=6, decimal_places=3, null=True, blank=True,
        verbose_name='Indexation annuelle du tarif (%/an)')
    indexation_source = models.TextField(
        blank=True, default='',
        verbose_name="Source de l'indexation",
        help_text="Obligatoire dès qu'un taux est saisi (historique des "
                  "tarifs publiés, contrat, étude).")

    # ── CALX284 — fiscalité et amortissement, SAISIS et sourcés ──
    # Vides par défaut (mode ``aucun``) : sans saisie, aucun impôt n'est porté
    # au flux et le flux APRÈS impôt reprend le flux avant impôt
    # (``apps.ventes.economie.flux_apres_impot``). Aucun taux d'impôt, aucune
    # durée, aucun coefficient n'est supposé : tout se saisit avec sa
    # ``fiscalite_source`` (texte de loi, avis fiscal). Les clés de mode sont
    # celles de ``apps.parametres.tariff.AMORTISSEMENT_MODES`` (un test
    # verrouille l'égalité).
    AMORTISSEMENT_MODES_CHOICES = [
        ('aucun', 'Aucun amortissement'),
        ('lineaire', 'Linéaire'),
        ('degressif', 'Dégressif'),
    ]
    taux_imposition_pct = models.DecimalField(
        max_digits=5, decimal_places=2, null=True, blank=True,
        verbose_name="Taux d'imposition des résultats (%)",
        help_text="Taux marginal appliqué au résultat imposable du projet. "
                  "Vide = aucun impôt porté au flux.")
    amortissement_mode = models.CharField(
        max_length=10, default='aucun', choices=AMORTISSEMENT_MODES_CHOICES,
        verbose_name="Mode d'amortissement")
    amortissement_duree_ans = models.PositiveSmallIntegerField(
        null=True, blank=True,
        verbose_name="Durée d'amortissement (ans)")
    amortissement_coefficient = models.DecimalField(
        max_digits=5, decimal_places=3, null=True, blank=True,
        verbose_name='Coefficient dégressif',
        help_text="Obligatoire en mode dégressif : taux dégressif = "
                  "coefficient ÷ durée.")
    fiscalite_source = models.TextField(
        blank=True, default='',
        verbose_name='Source de la fiscalité',
        help_text="Obligatoire dès qu'un taux d'imposition ou un "
                  "amortissement est saisi (texte de loi, avis fiscal).")

    # ── AGR207 (Groupe AGR, 02/10/2026) — pompage agricole, calcul INTERNE ──
    # Deux JSON VIDES par défaut (aucune valeur suggérée) ; chaque saisie
    # porte sa source (refus nommant le champ, ``tariff.erreurs_pompage``).
    # Le barème des charges est celui de la SOCIÉTÉ ; la règle FDA ne sert
    # qu'à l'aide indicative de la vue interne — jamais un montant d'aide
    # imprimé pour un client (D-AGR-6).
    charges_pompage_solaire = models.JSONField(
        default=list, blank=True,
        verbose_name='Charges solaires de pompage (barème société)',
        help_text="Liste [{libelle, montant_mad_an, source}] — nettoyage, "
                  "visite annuelle… chaque charge porte sa source.")
    regle_fda_pompage = models.JSONField(
        default=dict, blank=True,
        verbose_name='Règle FDA pompage (usage interne)',
        help_text="{taux_pct, plafond_mad_par_ha, plafond_mad_par_kwc, "
                  "plafond_mad_par_projet, base (ht|ttc|a_confirmer), "
                  "source, releve_le} — refusée sans source.")

    # ── CIQ211 (Groupe CIQ, 03/10/2026) — réglages C&I. Scénarios de
    # sensibilité, chacun avec sa source ; au plus 4
    # (``tariff.SENSIBILITES_CI_MAX``). Refus nommant ``sensibilites_ci[i].
    # source`` (``tariff.erreurs_sensibilites_ci``). AMOT97 (D-ACI-15=a) :
    # SEEDÉS (``tariff.SENSIBILITES_CI_DEFAUT``), modifiables ou retirables.
    sensibilites_ci = models.JSONField(
        default=sensibilites_ci_par_defaut, blank=True,
        verbose_name='Scénarios de sensibilité C&I',
        help_text="Liste [{cle (indexation_tarif|degradation|tarif_kwh|"
                  "production), variation_pct, source}] — scénarios seedés "
                  "sourcés, modifiables.")
    # D-CIQ-15 — le mot « crédit-bail » n'est montré au client qu'après un
    # avis juridique (loi 82-21 art. 2) : FAUX par défaut ; la référence de
    # l'avis est obligatoire pour passer à vrai.
    mention_credit_bail_autorisee = models.BooleanField(
        default=False,
        verbose_name='Mention « crédit-bail » autorisée')
    mention_credit_bail_source = models.TextField(
        blank=True, default='',
        verbose_name="Référence de l'avis juridique (crédit-bail)",
        help_text="Obligatoire pour autoriser la mention « crédit-bail ».")

    def clean(self):
        """Refuse un réglage tarifaire incohérent en NOMMANT le champ fautif."""
        from django.core.exceptions import ValidationError

        from apps.parametres.tariff import erreurs_reglages_tarif
        super().clean()
        erreurs = erreurs_reglages_tarif(self)
        if erreurs:
            raise ValidationError(erreurs)
