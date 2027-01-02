"""Profil entreprise (``CompanyProfile``).

Domaine « Société & identité / Devis & logique métier ». Extrait de l'ancien
``models.py`` monolithique sans le moindre changement de champ, de ``Meta`` ou
de nom de table — l'``app_label`` reste ``parametres`` et la table reste
``parametres_companyprofile`` (split sans migration)."""
import datetime
from decimal import Decimal

from django.core.validators import (
    MaxValueValidator, MinValueValidator, RegexValidator)
from django.db import models


class CompanyProfile(models.Model):
    """
    Un profil par entreprise (utilisé dans les PDFs et paramètres).
    Pour la rétro-compatibilité, pk=1 reste l'instance par défaut
    lorsqu'aucune company n'est fournie.
    """
    company = models.OneToOneField(
        'authentication.Company',
        on_delete=models.CASCADE,  # on_delete: donnée propre à la société — supprimée avec elle (multi-tenant)
        null=True,
        blank=True,
        related_name='profile',
    )
    nom = models.CharField(max_length=255, default='Mon Entreprise')
    adresse = models.TextField(blank=True, default='')
    email = models.EmailField(blank=True, default='')
    telephone = models.CharField(max_length=30, blank=True, default='')
    siret = models.CharField(max_length=20, blank=True, default='')
    tva_intra = models.CharField(max_length=20, blank=True, default='')
    # ── Identifiants légaux marocains (2026-06) — additif, tout optionnel ──
    # L'ICE du vendeur est légalement obligatoire sur une facture marocaine.
    # siret/tva_intra (style français) restent en place mais inutilisés ici.
    ice = models.CharField(
        max_length=30, blank=True, default='',
        help_text='Identifiant Commun de l\'Entreprise (obligatoire sur facture).')
    identifiant_fiscal = models.CharField(
        max_length=30, blank=True, default='',
        help_text='IF — Identifiant Fiscal.')
    rc = models.CharField(
        max_length=30, blank=True, default='',
        help_text='RC — Registre de Commerce.')
    patente = models.CharField(
        max_length=30, blank=True, default='',
        help_text='Patente / Taxe Professionnelle.')
    cnss = models.CharField(
        max_length=30, blank=True, default='',
        help_text='Numéro d\'affiliation CNSS.')
    rib = models.CharField(max_length=50, blank=True, default='')
    banque = models.CharField(max_length=100, blank=True, default='')
    # ── APDF21 (D-APDF-1 = a) — identité légale imprimée par la bande légale du
    # devis (APDF3). Additif, VIDE par défaut. Aucun champ « gérant » : D-APDF-1
    # interdit d'imprimer un prénom sur un gabarit client.
    capital_social = models.CharField(
        max_length=60, blank=True, default='',
        help_text='Capital social tel qu\'imprimé (ex. 100 000,00 MAD).')
    forme_juridique = models.CharField(
        max_length=60, blank=True, default='',
        help_text='Forme juridique (ex. SARLAU, SARL, SA).')
    # ── SCA27 — site web de la société (identité/coordonnées) ──
    # Additif, VIDE par défaut. Pilote la ligne « site » du pied de page du PDF
    # résidentiel et la base des liens fiches produits : quand il est renseigné,
    # le moteur affiche CE site (et omet les fiches taqinor.ma du fondateur) ;
    # vide → le moteur garde ses littéraux historiques (taqinor.ma), donc un
    # devis sans profil enrichi reste rendu strictement à l'identique.
    site_web = models.CharField(
        max_length=255, blank=True, default='',
        help_text='Site web de la société (ex. helios.ma), affiché sur le PDF '
                  'du devis. Vide = défaut historique.')
    # ── CAD71 (21/09/2026) — lien de la fiche Google, pour le message
    # `avis_google` du moteur de relances. AVANT ce champ, `message_pour_etape`
    # (apps/crm/services.py) n'alimentait `{lien}` que depuis le devis :
    # assigner `avis_google` à une touche envoyait donc au client le lien de
    # SON DEVIS à la place d'un lien vers la fiche Google. Additif, vide par
    # défaut ; `avis_google` utilise désormais le placeholder DÉDIÉ
    # `{lien_google}`, refusé à l'assignation tant que ce réglage est vide
    # (apps/crm/services.py : `verifier_gabarit_assignable`).
    lien_avis_google = models.URLField(
        max_length=500, blank=True, default='',
        help_text='Lien de la fiche Google de la société (pour le message '
                  '« avis Google » du suivi client). Vide = ce gabarit ne '
                  'peut pas être assigné à une touche.')
    # ── Bloc paiement & conditions sur la FACTURE (Feature B, 2026-06) ──
    # Trois réglages texte libre, additifs et VIDES par défaut : tant qu'ils ne
    # sont pas renseignés, le PDF facture est strictement identique (les blocs ne
    # s'affichent que si non-vides). Le RIB ci-dessus complète ce bloc. Ces
    # valeurs ne touchent JAMAIS le moteur premium des devis (pas de slot dédié).
    instructions_paiement = models.TextField(blank=True, default='')
    conditions_generales = models.TextField(blank=True, default='')
    couleur_principale = models.CharField(
        max_length=7, default='#2563EB'
    )
    logo_key = models.CharField(max_length=500, blank=True, default='')
    signature_key = models.CharField(
        max_length=500, blank=True, default=''
    )
    # Responsable assigné par défaut aux NOUVEAUX leads (site + manuel) quand
    # aucun responsable n'est choisi à la création. Initialisé sur le compte
    # « Meryem » par migration de données ; modifiable dans Paramètres.
    responsable_defaut_leads = models.ForeignKey(
        'authentication.CustomUser',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='+',
    )
    # CIQ415 (D-CIQ-20) — responsable des leads commerciaux et industriels.
    # Vide par défaut = comportement inchangé (responsable par défaut /
    # round-robin). Même validation par société que responsable_defaut_leads.
    responsable_leads_pro = models.ForeignKey(
        'authentication.CustomUser',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='+',
    )
    # ── XSAL11 — Affectation round-robin équilibrée des leads entrants ──
    # OFF par défaut = comportement actuel inchangé (responsable par défaut /
    # round-robin déjà existant de QW6). ON : parmi les commerciaux actifs
    # (rôle « Commercial »), affecte au prochain dans la rotation en sautant
    # quiconque dépasse le plafond de leads OUVERTS (stage non SIGNED/COLD,
    # jamais perdu) ; fallback sur `responsable_defaut_leads` si tous saturés.
    round_robin_leads_actif = models.BooleanField(
        default=False,
        verbose_name='Affectation round-robin équilibrée des leads',
        help_text='OFF = comportement actuel (round-robin simple ou '
                  "responsable par défaut). ON = plafond de leads ouverts "
                  'par commercial appliqué avant rotation.')
    # ── ACRM65 (D-ACRM-6 (ii)=(b), 09/10/2026) — salles de vente PARQUÉES ──
    # Aucune salle ne se crée depuis l'ERP. OFF par défaut : `salles-vente/`
    # rend une liste vide (détail/analytics/items 404) et la page publique par
    # jeton répond « introuvable » — aucune salle n'est supprimée. ON :
    # comportement d'avant. Lu UNIQUEMENT par `apps.crm.parcage`.
    salles_vente_actif = models.BooleanField(
        default=False,
        verbose_name='Salles de vente digitales actives',
        help_text='OFF = salles de vente parquées (rien servi, rien '
                  'supprimé). ON = salles de vente servies comme avant.')
    # ── ACRM66 (D-ACRM-6 (iii)=(b), 09/10/2026) — apporteurs PARQUÉS ──
    # Aucun écran. OFF par défaut : `apporteurs/`, `deals-enregistres/` (et
    # `a-payer/`) répondent 404 et aucune commission n'est calculée au devis
    # accepté — rien n'est supprimé. ON : comportement d'avant. Lu UNIQUEMENT
    # par `apps.crm.parcage`.
    apporteurs_actif = models.BooleanField(
        default=False,
        verbose_name="Apporteurs d'affaires et deals enregistrés actifs",
        help_text='OFF = apporteurs parqués (routes 404, aucune commission '
                  'calculée, rien supprimé). ON = comportement d\'avant.')
    round_robin_plafond_leads_ouverts = models.PositiveIntegerField(
        default=20,
        verbose_name='Plafond de leads ouverts par commercial',
        help_text="Un commercial au-delà de ce nombre de leads OUVERTS "
                  "(stage non SIGNED/COLD, non perdu) est sauté dans la "
                  "rotation (XSAL11).")
    # N66 — installateur (technicien) assigné par défaut aux NOUVEAUX chantiers
    # quand aucun n'est choisi. NULL = comportement actuel (le créateur du
    # chantier en est le technicien responsable). Additif.
    default_installer = models.ForeignKey(
        'authentication.CustomUser',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='+',
    )

    # ── Paramètres métier éditables (2026-06) — ADDITIFS ──
    # Chacun a pour défaut la valeur codée en dur aujourd'hui : tant que le
    # founder n'édite rien, le comportement est strictement identique.
    # Échéancier par mode : {mode: {acompte, materiel, solde}} en %. NULL =
    # repli sur PAYMENT_TERMS_BY_MODE (défaut historique 30/60/10 · 30/60/10 ·
    # 50/40/10).
    payment_terms = models.JSONField(null=True, blank=True)
    # Durée de validité du devis (jours). Défaut historique 30.
    quote_validity_days = models.PositiveIntegerField(default=30)
    # Heures de pompage de REPLI (mode agricole) : utilisées seulement si
    # l'irradiation du site est indisponible (AGR107 — le moteur calcule
    # sinon la production heure par heure, AGR114). Défaut historique 7.
    agricole_pump_hours = models.DecimalField(
        max_digits=4, decimal_places=1, default=7)
    # ── AGR107 (Groupe AGR, 02/10/2026) — réglages société du pompage, TOUS
    # nullable et SANS défaut : un champ vide n'est jamais remplacé par un
    # chiffre (zéro chiffre inventé). L'indication sourcée est affichée À
    # CÔTÉ du champ par l'écran Paramètres, jamais appliquée d'office.
    # Part (%) du débit d'exploitation DÉCLARÉ du forage réellement utilisable
    # (indication : « 80 à 90 % de l'essai », Water Mission 2021).
    agricole_part_debit_forage_pct = models.DecimalField(
        max_digits=5, decimal_places=2, null=True, blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(100)])
    # Marge (m) ajoutée à la profondeur de calage pour le câble de descente.
    agricole_marge_cable_descente_m = models.DecimalField(
        max_digits=6, decimal_places=2, null=True, blank=True,
        validators=[MinValueValidator(0)])
    # Supplément optionnel de salissure (%) (indication COMPASS 5 % / 10 %).
    agricole_salissure_supp_pct = models.DecimalField(
        max_digits=5, decimal_places=2, null=True, blank=True,
        validators=[MinValueValidator(0), MaxValueValidator(100)])
    # ── AGR208 (Groupe AGR, 02/10/2026) — REPÈRES énergie agricole datés et
    # sourcés. Remplace les anciens réglages « bonbonne » (Q4 du 20/08 :
    # 50 / 128), qu'aucun calcul ne lisait plus depuis QJR236 : l'intention
    # Q4 est requalifiée, pas supprimée. Forme (contrat partagé
    # ``ventes/contract_samples/economie_pompage.json``) :
    # ``{butane_12kg_detail, butane_12kg_non_subventionne, gasoil_litre}``,
    # chacun ``{valeur, source, releve_le}``. Un repère n'est qu'une
    # INDICATION affichée à côté du champ du générateur, et seulement s'il a
    # une source ; le prix retenu est toujours celui DÉCLARÉ par le client
    # (Q17, D-AGR-5) — jamais une valeur pré-enregistrée. Le repère « non
    # subventionné » n'est lu que par la vue interne (AGR205), jamais côté
    # client. Lecture : ``parametres.selectors.reperes_energie_agricole_*``.
    reperes_energie_agricole = models.JSONField(default=dict, blank=True)
    # ── Q5 (fondateur, 20/08/2026) — DÉLAIS COMMERCIAUX PARAMÉTRABLES ─────────
    # « visite sous 48-72 h » et « installation 7-14 jours » étaient codés en
    # dur dans quatre renderers ET rendus DANS la boîte « Conditions » du PDF,
    # où ils se lisaient comme des engagements contractuels. Ils deviennent des
    # réglages société (texte libre court), s'affichent hors des Conditions et
    # portent la mention « (indicatif) ». Réglage VIDÉ ⇒ le délai n'apparaît
    # nulle part (règle du lot : jamais un forfait déguisé en donnée société).
    delai_visite_technique = models.CharField(
        max_length=40, blank=True, default='48-72 h')
    delai_installation = models.CharField(
        max_length=40, blank=True, default='7-14 jours ouvrés')
    # Préfixes de numérotation des pièces : {devis,facture,avoir,bon_commande}.
    # NULL = repli sur les préfixes historiques (DEV/FAC/AVO/BC).
    doc_prefixes = models.JSONField(null=True, blank=True)
    # Numérotation par type de pièce (D3) : largeur de remplissage + période de
    # réinitialisation. Forme {key: {padding:int, reset:'monthly'|'yearly'|'none'}}.
    # NULL/clé absente = défaut historique (padding 4, reset mensuel) → la
    # numérotation reste strictement identique tant que rien n'est édité. Le
    # préfixe lui-même reste dans doc_prefixes (inchangé).
    doc_numbering = models.JSONField(null=True, blank=True)
    # Taux de TVA (réforme marocaine) — éditables, défauts historiques.
    tva_standard = models.DecimalField(
        max_digits=5, decimal_places=2, default=20)
    tva_panneaux = models.DecimalField(
        max_digits=5, decimal_places=2, default=10)
    # ── Constantes ROI éditables (T6) — défauts = valeurs historiques codées
    # en dur dans le simulateur (solar.js). Tant qu'elles ne sont pas éditées,
    # le comportement reste identique ; le simulateur garde son repli interne.
    # Tarif ONEE moyen (MAD/kWh) — défaut 1.75 (solar.js KWH_PRICE).
    onee_tarif_kwh = models.DecimalField(
        max_digits=6, decimal_places=3, default=Decimal('1.75'))
    # Productible annuel moyen (kWh par kWc installé) — repère ROI éditable.
    # AMOT64 (D-AMOT-3 = a) — NULL/vide = productible PVGIS de la ville du
    # client ; toute valeur saisie est respectée telle quelle, 1 600 compris
    # (fin de la sentinelle « 1600 = non renseigné », migration 0130).
    productible_kwh_kwc = models.DecimalField(
        max_digits=7, decimal_places=1, null=True, blank=True, default=None)
    # ── Logique de devis éditable (D5) — défauts = constantes codées en dur du
    # simulateur (solar.js EFFICIENCY/estimerPanneaux). Tant qu'elles ne sont
    # pas éditées, le devis reste STRICTEMENT identique ; le simulateur garde
    # son repli interne (constantes par défaut).
    # Rendement global (productible appliqué à la production) — défaut 0.8.
    rendement_global = models.DecimalField(
        max_digits=4, decimal_places=3, default=Decimal('0.8'))
    # U3-900 (fondateur 29/08/2026) — l'ancien réglage `panneaux_par_900mad`
    # (panneaux par tranche de 900 MAD de facture hiver) alimentait
    # `estimerPanneaux`, retirée le même jour du dimensionnement résidentiel
    # (voir frontend/src/features/ventes/solar.js) : le champ ne servait plus
    # à rien et a été supprimé (migration 00xx_remove_panneaux_par_900mad).
    # Prix cible /kWc par défaut (pré-remplit le générateur). NULL/vide = aucun
    # (comportement actuel : pas de prix cible pré-réglé).
    prix_cible_kwc_defaut = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True)
    # Limite de remise (%) indicative dans le générateur. NULL/vide = aucune
    # limite (comportement actuel). Distinct du seuil d'APPROBATION (T17).
    remise_max_pct = models.DecimalField(
        max_digits=5, decimal_places=2, null=True, blank=True)
    # Seuil d'approbation de remise (%) (T17). NULL/vide = désactivé (défaut) :
    # tant qu'il n'est pas renseigné, aucun devis n'exige d'approbation.
    discount_approval_threshold = models.DecimalField(
        max_digits=5, decimal_places=2, null=True, blank=True)
    # ── Seuils de régime loi 82-21 (N43 → CIQ614, 03/10/2026) — SURCHARGES
    # société seulement, NULL et SANS défaut. La valeur de référence vient des
    # textes, via le noyau ``core.reglementaire.regime_8221`` (déclaration
    # < 11 kW, autorisation ≥ 5 MW, décret 2.25.100 art. 5, 18) et est exposée
    # avec son article (``seuils_sources`` du sérialiseur). Vide = seuil sourcé.
    seuil_regime_declaration_kwc = models.DecimalField(
        max_digits=8, decimal_places=2, null=True, blank=True)
    seuil_regime_anre_kwc = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True)
    # ── AGR606 (Groupe AGR, 02/10/2026) — écart de recette pompage toléré (%)
    # entre débit mesuré et débit promis. NULL et SANS défaut (décision C5-12 :
    # « seuil à saisir par toi, je ne propose pas de chiffre ») : vide = écart
    # affiché sans verdict. Jamais la tolérance IEC 62253 codée (texte de la
    # norme non lu). Validé 0 < x ≤ 100 par le sérialiseur.
    recette_pompage_ecart_max_pct = models.DecimalField(
        max_digits=5, decimal_places=2, null=True, blank=True)
    # ── CIQ105 (Groupe CIQ, 03/10/2026) — forfaits des prestations C&I, VIDES
    # par défaut. Forme : ``{<prestation>: {fixe_ht, par_kwc_ht,
    # par_panneau_ht, source, date}}`` (prestations = rôles C&I de service,
    # ``FORFAITS_CI_PRESTATIONS`` du sérialiseur). Une prestation sans valeur
    # ou sans source = « prix à renseigner », JAMAIS le barème résidentiel
    # (L-FORFAIT intouché). Validé par le sérialiseur (source obligatoire).
    forfaits_ci = models.JSONField(default=dict, blank=True)
    # ── CIQ622 (Groupe CIQ, 03/10/2026) — réglages C&I de recette, de suivi
    # et de garantie, TOUS SANS DÉFAUT (D-CIQ-12, D-CIQ-14 : « saisis par
    # Reda »). Vide = « écart affiché sans verdict » / « non engagé » ; jamais
    # une tolérance inventée codée en dur. Validés par le sérialiseur
    # (0 < % ≤ 100 ; heures et mois > 0).
    # Écart de recette toléré sur la puissance crête mesurée (%).
    recette_ecart_pmax_pct = models.DecimalField(
        max_digits=5, decimal_places=2, null=True, blank=True)
    # Part des chaînes à tracer en courbe I-V à la recette (%).
    recette_echantillon_iv_pct = models.DecimalField(
        max_digits=5, decimal_places=2, null=True, blank=True)
    # Seuil interne de performance ratio (%) — ALERTE INTERNE seulement,
    # jamais affiché au client (D-CIQ-12).
    recette_pr_seuil_interne = models.DecimalField(
        max_digits=5, decimal_places=2, null=True, blank=True)
    # ACAL669 — résistance d'isolement minimale à la recette (MΩ), saisie par
    # la société ; vide = aucun jugement de l'isolement (jamais un seuil codé).
    recette_isolement_min_mohm = models.DecimalField(
        max_digits=8, decimal_places=2, null=True, blank=True)
    # Délai d'intervention du suivi de production (heures) — D-CIQ-12.
    delai_intervention_suivi_heures = models.PositiveIntegerField(
        null=True, blank=True)
    # Délai entre réception provisoire et définitive (mois) — D-CIQ-14.
    delai_reception_definitive_mois = models.PositiveIntegerField(
        null=True, blank=True)
    # AMOT96 (D-ACI-14=a) — entretien minimum à la charge du client, en MAD
    # HT par kWc et par an : déduit des économies C&I quand l'O&M n'est pas
    # souscrite. Vide = entretien non chiffré (aucune déduction).
    entretien_minimum_mad_kwc_an = models.DecimalField(
        max_digits=8, decimal_places=2, null=True, blank=True,
        validators=[MinValueValidator(Decimal('0'))],
        verbose_name='Entretien minimum à la charge du client (MAD HT/kWc/an)')
    # AMOT100 (D-ACI-19=a) — facteur d'émission du réseau marocain fourni par
    # la société, avec sa source et sa date : vide = aucune mention CO₂ sur
    # les documents C&I (jamais un facteur par défaut).
    facteur_co2_reseau_g_kwh = models.DecimalField(
        max_digits=7, decimal_places=2, null=True, blank=True,
        validators=[MinValueValidator(Decimal('0'))],
        verbose_name="Facteur d'émission du réseau (gCO₂/kWh)")
    facteur_co2_reseau_source = models.TextField(
        blank=True, default='',
        verbose_name="Source du facteur d'émission du réseau")
    facteur_co2_reseau_date = models.DateField(
        null=True, blank=True,
        verbose_name="Date du facteur d'émission du réseau")
    # ACHT1951 (D-CHL5-51=c) — heure à laquelle les équipes quittent le dépôt.
    # Vide = non réglée : rien n'est affiché aux techniciens.
    heure_depart_depot = models.TimeField(
        null=True, blank=True, verbose_name='Heure de départ du dépôt')
    # Contrôle de sécurité obligatoire avant la mise en service.
    securite_obligatoire_avant_demarrage = models.BooleanField(default=False)
    # Garantie de production : jamais imprimée tant que la société ne l'a pas
    # autorisée APRÈS validation (assureur ou juriste) — texte obligatoire
    # « qui a validé et quand » dès que l'autorisation est cochée.
    garantie_production_autorisee = models.BooleanField(default=False)
    garantie_production_validation = models.TextField(blank=True, default='')
    # Bande INTERNE de contrôle du prix au kWc C&I ``{min_ht, max_ht, source,
    # date}`` : NULL par défaut, remplie seulement par la tâche manuelle
    # QXG6(b) (trois offres réelles). Servie au vendeur SEULEMENT — jamais au
    # PDF ni au client.
    bande_prix_kwc_ci = models.JSONField(null=True, blank=True)
    # ── Commission commerciale (N99) — additif, désactivé par défaut. Mode
    # 'off' (aucune commission, comportement inchangé), 'pct_devis' (% du HT
    # des devis signés) ou 'par_kwc' (MAD par kWc installé des chantiers issus
    # des devis signés). `commission_valeur` porte le % ou le montant/kWc selon
    # le mode. Donnée sensible : exposée aux seuls rôles autorisés (admin).
    commission_mode = models.CharField(max_length=10, default='off')
    commission_valeur = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True)
    # N98 — programme de parrainage : activation + récompense par défaut (pré-
    # remplit un nouveau parrainage). Désactivé par défaut → rien ne change.
    referral_enabled = models.BooleanField(default=False)
    referral_reward = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True)
    # ── FG52 — Devise par défaut de la société (multi-currency) ──
    # Préremplie sur les NOUVEAUX documents créés pour cette société. Défaut MAD
    # = comportement inchangé pour toutes les sociétés existantes. La devise est
    # uniquement informative / portée par le document (pas de conversion en base).
    devise_defaut = models.CharField(
        max_length=10, default='MAD',
        verbose_name='Devise par défaut',
        help_text='Code ISO 4217 appliqué par défaut aux nouveaux devis/factures '
                  '(ex. MAD, EUR, USD). Défaut MAD.',
    )

    # ── NTI18N9 — devise d'AFFICHAGE de la société (tenant) ──
    # Distincte de `devise_defaut` (FG52, devise PAR DOCUMENT) : gouverne le
    # symbole/format par défaut des tableaux de bord, listes et rapports pour
    # tout ce qui n'a pas de devise document explicite. Défaut MAD =
    # comportement historique ; ne touche jamais aux devis/factures existants.
    devise_tenant = models.CharField(
        max_length=3, default='MAD',
        validators=[RegexValidator(
            r'^[A-Z]{3}$', 'Code ISO 4217 sur 3 lettres majuscules (ex. MAD, XOF).')],
        verbose_name="Devise d'affichage",
        help_text="Code ISO 4217 de la devise d'affichage par défaut de la "
                  "société (tableaux de bord, listes, rapports). Défaut MAD. "
                  "N'affecte pas la devise propre à chaque document (FG52).",
    )

    # ── NTI18N10 — fuseau horaire d'AFFICHAGE de la société ──
    # Additif, défaut 'Africa/Casablanca' = comportement historique inchangé
    # pour toute société existante. NE CHANGE RIEN au stockage (le backend
    # continue de stocker en UTC, `USE_TZ=True` inchangé, et ce champ n'a
    # AUCUN rapport avec `settings.TIME_ZONE`/`core.dates.aujourd_hui_local`
    # qui pilotent la LOGIQUE MÉTIER — datation des paiements, échéances en
    # retard — de la société TAQINOR elle-même, AUD836) : seule
    # l'INTERPRÉTATION D'AFFICHAGE côté frontend (activités, chatter,
    # plannings, pointages RH) est concernée, via un fuseau IANA choisi par
    # chaque société (multi-tenant : une société basée à Dakar affiche ses
    # horodatages en Africa/Dakar sans toucher aux autres sociétés).
    fuseau_horaire = models.CharField(
        max_length=64, default='Africa/Casablanca',
        verbose_name='Fuseau horaire',
        help_text="Fuseau IANA (ex. Africa/Casablanca, Africa/Dakar) utilisé "
                  "pour AFFICHER les dates/heures côté frontend — le stockage "
                  "reste UTC, sans changement.",
    )

    # ── N105 — Capacité DGI LOCALE (interrupteur maître, défaut OFF) ──
    # Unique commutateur, par société, qui ARME la capacité DGI locale (export
    # UBL 2.1 conforme + validateur de conformité), atteignable UNIQUEMENT à la
    # demande / par programme (commande de gestion ou endpoint gardé). Tant
    # qu'il est False (défaut), la capacité est TOTALEMENT invisible et ne
    # change RIEN au comportement actuel : aucune pastille, aucun statut, aucune
    # colonne de liste, aucune modification du modèle Facture. Posé côté
    # serveur, jamais lu du corps d'une requête métier. HORS PÉRIMÈTRE (gatés
    # ailleurs) : transmission Simpl-TVA, signature électronique certifiée.
    dgi_export_actif = models.BooleanField(default=False)

    # ── XFAC29 — Transmission DGI SORTANTE (interrupteur maître, défaut OFF) ──
    # Distinct de `dgi_export_actif` (export local N105, jamais transmis) :
    # arme la couche de SIGNATURE + TRANSMISSION à une plateforme agréée
    # (apps/ventes/dgi/transmission.py). Tant qu'il est False (défaut), aucun
    # appel réseau n'est jamais tenté et `Facture.dgi_statut` reste à sa valeur
    # par défaut. `dgi_transmission_provider` nomme le fournisseur ('noop' par
    # défaut, 'mock' en tests) — swappable comme `payments/providers.py`.
    dgi_transmission_actif = models.BooleanField(default=False)
    dgi_transmission_provider = models.CharField(
        max_length=30, blank=True, default='noop')

    # ── YDOCF7 — Réservation de stock à la confirmation d'un BonCommande ──
    # Défaut OFF = comportement actuel intact (stock touché seulement à
    # `marquer-livre`). ON : `confirmer` réserve (StockReservation N14),
    # `annuler` libère, `marquer-livre` consomme la réservation au lieu d'un
    # second décrément direct.
    reserver_stock_bc = models.BooleanField(default=False)

    # ── Module d'exécution terrain (F9–F20) — interfaces SWAPPABLES ──
    # Chaque champ NOMME le fournisseur d'une capacité optionnelle. VIDE par
    # défaut = NO-OP total (aucun identifiant externe, aucun coût) : F9 retombe
    # sur la saisie manuelle, F14 étiquette « Non transcrit — service non
    # configuré », F20 ne signale rien. Aucun fournisseur n'est branché par ces
    # tâches ; renseigner ces champs est une décision opérateur faite ici.
    ocr_serie_provider = models.CharField(
        max_length=40, blank=True, default='',
        help_text="Fournisseur OCR pour l'extraction des n° de série (F9). "
                  "Vide = saisie manuelle uniquement.")
    transcription_provider = models.CharField(
        max_length=40, blank=True, default='',
        help_text='Fournisseur de transcription des mémos vocaux (F14). '
                  'Vide = mémos non transcrits.')
    photo_qa_provider = models.CharField(
        max_length=40, blank=True, default='',
        help_text='Fournisseur de contrôle qualité IA des photos (F20). '
                  'Vide = aucun contrôle.')
    # F12 — seuil (%) de dépassement de consommation au-delà duquel une
    # intervention est signalée à la revue. Défaut 10 % ; éditable en Paramètres.
    overage_seuil_pct = models.DecimalField(
        max_digits=5, decimal_places=2, default=Decimal('10'),
        help_text="Pourcentage de dépassement de consommation déclenchant la "
                  "revue (F12).")
    # FG28 — Délai SLA de première prise de contact (heures). Un lead NEW ou
    # site_web non contacté au-delà de ce délai est signalé en rouge (badge
    # kanban + filtre « Non contactés > Xh »). Défaut 24 h. 0 = désactivé.
    lead_sla_hours = models.PositiveIntegerField(
        default=24,
        help_text='Délai maximum (en heures) avant première prise de contact '
                  'sur un nouveau lead. 0 = SLA désactivé.'
    )
    # ── MRY8 — Fenêtres d'appel de la société ────────────────────────────────
    # Elles décident QUAND une touche de cadence tombe (`crm.horaires`) et
    # servent de base au KPI « premier contact » en minutes OUVRÉES. Les
    # défauts sont les règles réelles du Guide de Meryem, jamais des valeurs
    # neutres. Les JOURS ouvrés et les FÉRIÉS ne sont PAS ici : ils restent
    # portés par `notifications.WorkingHoursConfig` / `Holiday` (source
    # unique) — ces champs ne portent que des HEURES.
    # Décision fondateur du 07/09/2026 (recherche à l'appui : au Maroc les
    # appels d'affaires commencent à 9 h, un message écrit passe plus tôt) :
    # DEUX ouvertures, pas une. Le message part dès 08:30 ; l'appel jamais
    # avant 09:00. Une fenêtre unique faisait sonner le téléphone à 08:33.
    message_heure_debut = models.TimeField(
        default=datetime.time(8, 30), null=True, blank=True,
        verbose_name='Début des messages',
        help_text='Heure à partir de laquelle une touche WhatsApp/e-mail '
                  'peut être posée.')
    appel_heure_debut = models.TimeField(
        default=datetime.time(9, 0),
        verbose_name="Début des appels",
        help_text="Heure locale à partir de laquelle on peut appeler.")
    appel_heure_fin = models.TimeField(
        default=datetime.time(20, 0),
        verbose_name="Fin des appels",
        help_text="Heure locale après laquelle on n'appelle plus.")
    # Pause de la prière du vendredi — on ne l'appelle pas, on la SAUTE.
    vendredi_pause_debut = models.TimeField(
        default=datetime.time(11, 30),
        verbose_name='Vendredi — début de pause')
    vendredi_pause_fin = models.TimeField(
        default=datetime.time(15, 0),
        verbose_name='Vendredi — fin de pause')
    # Ramadan : période NON devinée (deux dates nulles par défaut). Tant
    # qu'elles ne sont pas saisies, rien ne change.
    ramadan_debut = models.DateField(
        null=True, blank=True, verbose_name='Ramadan — début')
    ramadan_fin = models.DateField(
        null=True, blank=True, verbose_name='Ramadan — fin')
    # CAD38 — défaut 09:00-15:00, l'horaire continu appliqué au Maroc pendant
    # le Ramadan dans les administrations, établissements publics et
    # collectivités (Ministère de la Transition numérique et de la Réforme de
    # l'administration, annonce du 10/02/2026 ; relais maroc-hebdo puis
    # medias24 du 10/02/2026). L'ancien défaut 10:00-14:00 était deux heures
    # plus étroit que cette référence, sans source. Le champ reste éditable
    # par société. Décision fondateur du 21/09/2026 (CAD39) : cette fenêtre
    # est COMMUNE aux appels et aux messages — pas de découpage par canal, et
    # AUCUNE fenêtre du soir après le ftour.
    ramadan_appel_debut = models.TimeField(
        default=datetime.time(9, 0),
        verbose_name='Ramadan — début des appels')
    ramadan_appel_fin = models.TimeField(
        default=datetime.time(15, 0),
        verbose_name='Ramadan — fin des appels')
    # Objectif de première prise de contact, en minutes OUVRÉES (KPI MRY19).
    premier_contact_objectif_min = models.PositiveIntegerField(
        default=5,
        verbose_name='Objectif premier contact (minutes ouvrées)',
        help_text='Minutes ouvrées maximum entre l\'arrivée d\'un lead et la '
                  'première prise de contact.')
    # CAD31 (21/09/2026) — l'OBJECTIF ci-dessus est une promesse commerciale
    # (« rappelé en moins de cinq minutes »). Le SEUIL D'ALERTE, lui, est un
    # réglage de bruit : les deux étaient confondus, donc chaque lead de nuit
    # réveillait le responsable ET son supérieur cinq minutes après
    # l'ouverture. Les deux paliers sont NULLABLES : vides, le comportement
    # est exactement celui d'avant.
    premier_contact_alerte_min = models.PositiveIntegerField(
        null=True, blank=True,
        verbose_name='Alerter le responsable après (minutes ouvrées)',
        help_text='À partir de combien de minutes ouvrées faut-il alerter le '
                  'responsable du lead ? Laisser vide pour utiliser '
                  'l’objectif de premier contact lui-même.')
    premier_contact_escalade_min = models.PositiveIntegerField(
        null=True, blank=True,
        verbose_name='Prévenir le supérieur après (minutes ouvrées)',
        help_text='À partir de combien de minutes ouvrées faut-il prévenir '
                  'le supérieur ? Laisser vide pour qu’il soit prévenu en '
                  'même temps que le responsable.')
    # AUTO-PIPELINE (ordre fondateur 26/08/2026) — « une fois que le lead
    # arrive dans notre ERP ça crée automatiquement le devis automatique ».
    # ACTIF par défaut : c'est le flux demandé. Le réglage existe pour qu'une
    # société puisse le couper sans toucher au code — pas pour retarder la
    # demande. Le devis créé est TOUJOURS un brouillon, jamais envoyé : il
    # attend la vérification du commercial.
    devis_auto_depuis_tunnel = models.BooleanField(
        default=True,
        verbose_name='Devis automatique depuis le tunnel',
        help_text='Crée automatiquement un devis BROUILLON (à vérifier) dès '
                  'qu\'un lead du site web arrive avec assez de données '
                  'réelles pour être dimensionné. Décochez pour revenir à la '
                  'création manuelle.')

    # ── FG22 — Politique de mot de passe & verrouillage de compte ──
    # Tous ADDITIFS et désactivés par défaut → comportement de connexion/
    # changement de mot de passe strictement inchangé tant que rien n'est édité.
    # Longueur minimale exigée (en plus des validateurs Django). Défaut 8 =
    # aligné sur le validateur Django standard (aucune exigence supplémentaire).
    password_min_length = models.PositiveSmallIntegerField(
        default=8,
        help_text='Longueur minimale du mot de passe (FG22).')
    # Exiger un mélange majuscule/minuscule + chiffre + caractère spécial.
    # False par défaut = aucune exigence de complexité supplémentaire.
    password_require_complexity = models.BooleanField(
        default=False,
        help_text='Exiger maj./min./chiffre/caractère spécial (FG22).')
    # Verrouillage après N échecs consécutifs. 0 = verrouillage désactivé
    # (défaut) → seul le throttle IP historique s'applique.
    lockout_max_attempts = models.PositiveSmallIntegerField(
        default=0,
        help_text="Nombre d'échecs consécutifs avant verrouillage (0 = off).")
    # Durée du verrouillage en minutes (quand lockout_max_attempts > 0).
    lockout_duration_minutes = models.PositiveSmallIntegerField(
        default=15,
        help_text='Durée du verrouillage temporaire (minutes).')
    # Expiration du mot de passe (jours). 0 = jamais (défaut) → aucun compte
    # n'est jamais forcé de changer pour ancienneté.
    password_expiry_days = models.PositiveSmallIntegerField(
        default=0,
        help_text="Expiration du mot de passe en jours (0 = jamais).")

    # ── NTSEC10 — Politique de session par société ──────────────────────────
    # Tous ADDITIFS et INERTES par défaut (0) → la durée de session/JWT actuelle
    # et le nombre de sessions concurrentes restent strictement inchangés tant
    # que la société ne fixe rien. Le câblage réel (refus de refresh JWT au-delà
    # de la durée absolue/inactivité, éviction de la session la plus ancienne à
    # la Nième) vit dans `apps/authentication` (couche cross-app) qui LIT ces
    # champs ; ce modèle n'en porte que la configuration.
    # Durée de vie absolue d'une session (heures) depuis sa création. 0 = durée
    # JWT actuelle (défaut) → aucun plafond absolu appliqué.
    session_absolute_hours = models.PositiveIntegerField(
        default=0,
        help_text="Durée de vie absolue d'une session (heures) depuis sa "
                  "création. 0 = durée JWT actuelle (défaut).")
    # Délai d'inactivité (minutes) au-delà duquel une session dormante ne peut
    # plus rafraîchir son jeton. 0 = désactivé (défaut).
    session_idle_minutes = models.PositiveIntegerField(
        default=0,
        help_text="Délai d'inactivité (minutes) au-delà duquel une session "
                  "ne peut plus rafraîchir. 0 = désactivé (défaut).")
    # Nombre maximum de sessions actives simultanées par utilisateur. À la
    # Nième session, la plus ancienne est révoquée. 0 = illimité (défaut).
    max_concurrent_sessions = models.PositiveIntegerField(
        default=0,
        help_text="Nombre maximum de sessions concurrentes par utilisateur "
                  "(la plus ancienne est révoquée au-delà). 0 = illimité.")

    # ── NTSEC9 — MFA « step-up » par sensibilité d'action ──────────────────
    # Liste (JSON) des clés d'action que CETTE société considère sensibles et
    # pour lesquelles une ré-authentification MFA récente est exigée (paie run,
    # export SIEM, création IdP, break-glass…). VIDE par défaut = step-up
    # inactif → comportement strictement inchangé. Le contrôle runtime vit dans
    # `apps.identity.stepup.require_recent_mfa` (fondation réutilisable) ; ce
    # modèle n'en porte que la configuration par société.
    step_up_actions = models.JSONField(
        default=list, blank=True,
        help_text="Clés d'action exigeant une MFA récente (step-up). Liste "
                  "vide = inactif (défaut).")

    # ── NTSEC14 — appareils de confiance (« se souvenir de cet appareil ») ──
    # Quand True, un utilisateur peut, à la validation MFA, faire confiance à
    # son appareil pour sauter le second facteur jusqu'à expiration. False par
    # défaut = fonction inactive → la MFA reste toujours exigée (inchangé).
    allow_device_trust = models.BooleanField(
        default=False,
        help_text="Autoriser « se souvenir de cet appareil » pour sauter la "
                  "MFA sur un appareil de confiance. Défaut False.")

    # ── NTSEC28 — bannière / mention légale sur l'écran de connexion ────────
    # Texte affiché sur l'écran de login (SSO et local) exigeant un accusé avant
    # authentification (« accès autorisé uniquement… »). VIDE par défaut =
    # écran de login inchangé. L'accusé est journalisé best-effort (IP/UA).
    login_banner_text = models.TextField(
        blank=True, default='',
        help_text="Mention légale affichée avant authentification (accès "
                  "autorisé uniquement…). Vide = aucun bandeau (défaut).")

    # ── QG9 — pourcentage des variantes de devis (dupliquer-variante) ──
    # Pourcentage symétrique appliqué autour du devis d'origine pour produire
    # les variantes de taille : échelles [1−p, 1.0, 1+p]. Défaut 20 %
    # (échelles historiques ≈ 0.8 / 1.0 / 1.2). Éditable par Directeur /
    # Commercial responsable ; un override par requête reste possible. Additif :
    # une société existante utilise 20 tant que rien n'est changé.
    variante_pct = models.DecimalField(
        max_digits=5, decimal_places=2, default=Decimal('20'),
        help_text='Pourcentage des variantes de devis (échelles 1−p / 1 / 1+p). '
                  'Défaut 20 %.')

    # ── FG26 — fenêtre de rétention du journal d'audit (RGPD) ──
    # Au-delà de N jours, les lignes du Journal d'activité peuvent être purgées
    # (commande/endpoint admin). 0 = conservation illimitée (défaut) → rien
    # n'est jamais purgé tant que la société ne fixe pas de fenêtre.
    audit_retention_days = models.PositiveIntegerField(
        default=0,
        help_text="Rétention du journal d'audit en jours (0 = illimité).")

    # ── NTSEC25 — comptes dormants : seuil de désactivation automatique ──
    # Un compte sans session (dernier ``UserSession.last_seen_at``) au-delà de
    # ``dormant_days`` jours est listé puis désactivé par la commande
    # ``desactiver_comptes_dormants``. 0 = désactivé (défaut) → jamais de
    # désactivation automatique ; réactivation manuelle toujours possible.
    dormant_days = models.PositiveIntegerField(
        default=0,
        help_text="Jours d'inactivité au-delà desquels un compte est désactivé "
                  "automatiquement (0 = jamais).")

    # ── XMKT21 — seuil de score MQL (Marketing Qualified Lead) ──
    # NULL/0 = désactivé (défaut) : aucune assignation automatique tant que la
    # société ne fixe pas de seuil — comportement actuel strictement inchangé.
    # Quand le score d'un lead (QJ6/FG27) franchit ce seuil, il est assigné
    # automatiquement (round-robin) + le responsable est notifié (XMKT21).
    seuil_mql = models.PositiveSmallIntegerField(
        null=True, blank=True,
        verbose_name='Seuil de score MQL',
        help_text='Score (0–100) au-delà duquel un lead est automatiquement '
                  'assigné et le commercial notifié. Vide/0 = désactivé.')

    # ── YLEAD14 — recyclage des leads non travaillés (2e seuil, désassignation) ──
    # 0/NULL = désactivé (défaut) : un lead SLA-dépassé est escaladé (activité +
    # notification) mais JAMAIS désassigné tant que ce champ n'est pas fixé —
    # comportement actuel inchangé. Au-delà de ce délai (heures depuis la
    # création, complémentaire au SLA de premier contact), le owner est retiré
    # (owner→None) pour retourner le lead au pool.
    lead_sla_deassign_hours = models.PositiveIntegerField(
        default=0,
        help_text='Délai (heures) au-delà duquel un lead SLA-dépassé est '
                  'désassigné (rendu au pool). 0 = jamais désassigné (défaut).')
    # ── XFAC7 — rappel de courtoisie PRÉ-échéance (J-N avant échéance) ──
    # N jours AVANT date_echeance d'une facture émise, envoie un rappel amical
    # (prouvé pour réduire les retards — Chargebee/Odoo). Défaut 5, 0 = désactivé
    # → comportement historique inchangé tant que la société n'y touche pas.
    rappel_pre_echeance_jours = models.PositiveIntegerField(
        default=5,
        help_text="Jours avant échéance pour le rappel de courtoisie "
                  "(0 = désactivé).")

    # TP-48 — écrit SEULEMENT par la page « Ce que vos clients reçoivent »
    # (``views_envois``), lu par ``selectors.envoi_client_coupe``.
    envois_client_coupes = models.JSONField(
        'Messages automatiques coupés', default=list, db_default=[], blank=True,
        help_text='Clés des envois automatiques au client que la '
                  'société a coupés (vide = tout part).')

    # ── XFAC12 — escompte pour règlement anticipé (ex. 2/10 net 30) ──
    # Défauts PROPOSÉS à la création d'une facture (surchargeables par
    # facture) ; NULL = pas de proposition automatique (comportement actuel
    # inchangé — la société doit les activer explicitement).
    escompte_pct_defaut = models.DecimalField(
        max_digits=5, decimal_places=2, null=True, blank=True,
        help_text="Taux d'escompte (%) proposé par défaut sur les "
                  "nouvelles factures.")
    escompte_jours_defaut = models.PositiveIntegerField(
        null=True, blank=True,
        help_text="Délai (jours) proposé par défaut pour l'escompte.")

    # ── XFAC13 — tolérance d'écart de règlement (abandon auto du résiduel) ──
    # Défaut 0 = comportement actuel inchangé (aucun abandon automatique). Un
    # résiduel (facture − paiement encaissé) strictement inférieur ou égal à ce
    # seuil (MAD) est proposé/soldé automatiquement à l'enregistrement du
    # paiement plutôt que de laisser la facture « en retard » indéfiniment.
    tolerance_ecart_reglement = models.DecimalField(
        max_digits=8, decimal_places=2, default=Decimal('0'),
        help_text='Résiduel (MAD) toléré, abandonné automatiquement à '
                  "l'encaissement. 0 = désactivé (défaut).")

    # ── XFAC18 — workflow de revue facture (ségrégation des tâches) ──
    # Défaut OFF = comportement actuel byte-identique (n'importe quel rôle qui
    # crée une facture peut l'émettre). ON : une facture créée par un
    # utilisateur du tier limité démarre « à valider » et l'émission exige un
    # valideur du tier responsable/admin DIFFÉRENT du créateur.
    revue_factures_active = models.BooleanField(
        default=False,
        help_text="Active le contrôle 4-yeux à l'émission des factures "
                  "(désactivé par défaut).")

    # ── XFAC24 — immutabilité de la facture émise (opt-in) ──
    # Défaut OFF = comportement actuel byte-identique (une facture émise reste
    # librement modifiable, hors verrou de PÉRIODE compta FG115). ON : les
    # champs financiers d'une facture non-brouillon deviennent en lecture
    # seule (correction par avoir + nouvelle facture uniquement) — prépare la
    # facturation électronique DGI (mandat 2026).
    factures_immuables = models.BooleanField(
        default=False,
        help_text="Interdit la modification des champs financiers d'une "
                  "facture non-brouillon (correction par avoir uniquement).")

    # ── XFAC28 — blocage crédit dur configurable (étend FG41) ──
    # Défaut OFF = comportement FG41 intact (avertissement seul, jamais de
    # blocage). ON : un client en dépassement de plafond (ou en retard au-delà
    # du seuil configuré) voit ``devis/{id}/accepter`` et
    # ``devis/{id}/generer-facture`` refusés (403), sauf override explicite
    # d'un responsable/admin. DECISION founder (2026) : seuils par défaut
    # prudents (0 jour = le critère retard est ignoré tant qu'il n'est pas
    # explicitement configuré ; le critère plafond utilise TOUJOURS
    # ``Client.plafond_credit`` déjà existant — FG41) ; le founder ajuste
    # ``credit_hold_retard_jours`` selon sa politique de recouvrement.
    credit_hold_actif = models.BooleanField(
        default=False,
        help_text="Bloque (403) les nouveaux devis acceptés/factures d'un "
                  "client en dépassement de crédit, au lieu du seul "
                  "avertissement FG41. Désactivé par défaut.")
    credit_hold_retard_jours = models.PositiveIntegerField(
        default=0,
        help_text="Jours de retard sur facture(s) ouvertes au-delà desquels "
                  "le hold s'applique aussi (indépendamment du plafond). "
                  "0 = ce critère est ignoré (seul le dépassement de "
                  "plafond FG41 déclenche le hold).")

    # ── XFSM1 — Facturation SAV hors garantie depuis le ticket ──────────────
    # Taux horaire main-d'œuvre (MAD/heure) utilisé par
    # ``sav.views.TicketViewSet.generer_facture`` pour chiffrer la ligne MO
    # d'un ticket SAV hors garantie. Vide = aucun taux configuré : la
    # génération de facture refuse la ligne MO tant que le founder n'a pas
    # renseigné ce taux (jamais de valeur inventée).
    taux_horaire_sav = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True,
        help_text='Taux horaire main-d\'œuvre SAV (MAD/heure), utilisé pour '
                  'facturer un ticket hors garantie depuis son temps passé.')

    # ── YSERV1 — Gate « acompte encaissé » avant planification (opt-in) ──────
    # Défaut OFF = comportement actuel byte-identique (aucun contrôle de
    # paiement à la planification). ON : passer un chantier à PLANIFIE est
    # refusé tant qu'aucune Facture de type 'acompte' du devis lié n'est
    # 'payee' — sauf override responsable/admin avec motif obligatoire
    # (journalisé au chatter).
    exiger_acompte_avant_planification = models.BooleanField(
        default=False,
        help_text="Bloque la planification d'un chantier (statut PLANIFIE) "
                  "tant que l'acompte du devis lié n'est pas encaissé. "
                  'Désactivé par défaut.')

    # ── YHIRE9 — garde d'habilitation à l'affectation d'intervention ─────────
    # Consomme `rh.selectors.verifier_habilitation_requise` (FG176) à
    # l'affectation/changement de technicien d'une intervention typée.
    # 'warn' (défaut) = un avertissement `avertissements[]` est renvoyé sans
    # bloquer (comportement quasi byte-identique — juste un champ en plus) ;
    # 'block' = l'affectation est refusée (400) tant que l'habilitation
    # requise n'est pas valide.
    class ModeGardeHabilitation(models.TextChoices):
        WARN = 'warn', 'Avertir seulement'
        BLOCK = 'block', 'Bloquer'

    mode_garde_habilitation = models.CharField(
        max_length=10, choices=ModeGardeHabilitation.choices,
        default=ModeGardeHabilitation.WARN,
        help_text="Comportement quand un technicien affecté n'a pas "
                  "l'habilitation requise pour le type d'intervention : "
                  "avertir (défaut) ou bloquer l'affectation.")

    # ── ZSTK11 — méthode de réservation du stock (Odoo "Reservation methods")
    # Défaut 'confirmation' = comportement actuel byte-identique : la création
    # d'un chantier (depuis un devis accepté) sème la réservation N14
    # automatiquement. 'manuelle' : le SEUL déclencheur devient conditionnel —
    # aucune réservation automatique à la création ; un bouton « Réserver le
    # stock » explicite appelle le même service `installations.services.
    # seed_reservations` (aucune logique de réservation dupliquée).
    class MethodeReservationStock(models.TextChoices):
        CONFIRMATION = 'confirmation', 'À la confirmation'
        MANUELLE = 'manuelle', 'Manuelle'

    methode_reservation_stock = models.CharField(
        max_length=20, choices=MethodeReservationStock.choices,
        default=MethodeReservationStock.CONFIRMATION,
        help_text="Réserver le stock automatiquement à la création du "
                  "chantier (défaut, comportement historique) ou "
                  "manuellement via un bouton explicite.")

    # ── ZSTK2 — fenêtre d'alerte de péremption (jours) pour la tâche beat
    # `stock.expiration_alerts` (Odoo "expiration alerts" scheduled action).
    # Défaut 30 — réutilise `produits_expirant_bientot` (FG64) tel quel, sans
    # dupliquer la logique d'expiry.
    jours_alerte_peremption = models.PositiveIntegerField(
        default=30,
        help_text='Fenêtre (jours) au-delà de laquelle un lot proche de sa '
                  'péremption déclenche une alerte automatique quotidienne.')

    # ── XMKT4 — consentement marketing (loi 09-08 / CNDP) ───────────────────
    # Numéro de déclaration CNDP, affiché dans le pied des emails marketing
    # (informatif, jamais obligatoire — vide = comportement actuel).
    numero_declaration_cndp = models.CharField(
        max_length=60, blank=True, default='',
        help_text="Numéro de déclaration CNDP (loi 09-08), affiché dans le "
                  "pied des emails marketing s'il est renseigné.")
    # Double opt-in des inscriptions publiques (FormulaireIntake) : OFF par
    # défaut (comportement actuel préservé — inscription immédiatement
    # consentante).
    double_optin_actif = models.BooleanField(
        default=False,
        help_text="Active le double opt-in (email de confirmation, "
                  "mailable seulement après clic) pour les inscriptions "
                  "publiques marketing. Désactivé par défaut.")

    # ── XMKT7 — pression marketing (throttling + fenêtres de silence) ───────
    # NULL/0 = comportement actuel (aucune limite), tous canaux confondus
    # (campagnes + séquences), sur la fenêtre glissante de
    # ``pression_marketing_periode_jours`` jours.
    pression_marketing_max_par_contact = models.PositiveIntegerField(
        null=True, blank=True,
        help_text="Nombre maximum de messages marketing (campagnes + "
                  "séquences, tous canaux) par contact sur la période. "
                  "Vide = aucune limite (comportement actuel).")
    pression_marketing_periode_jours = models.PositiveIntegerField(
        default=7,
        help_text="Fenêtre glissante (jours) sur laquelle le plafond de "
                  "pression marketing est évalué.")

    # ── XMKT22 — politique « sunset » d'engagement ──────────────────────────
    # NULL = fonctionnalité désactivée (comportement actuel, aucun contact
    # jamais marqué dormant). Valeur typique 90-180 jours.
    sunset_fenetre_jours = models.PositiveIntegerField(
        null=True, blank=True,
        help_text="Fenêtre (jours, 90-180 typiquement) sans ouverture/clic "
                  "au-delà de laquelle un contact est marqué dormant et "
                  "sauté aux envois. Vide = désactivé (comportement actuel).")

    # ── XMKT23 — approbation avant envoi de masse ───────────────────────────
    seuil_approbation_envoi_masse = models.PositiveIntegerField(
        default=100,
        help_text="Au-delà de ce nombre de destinataires, l'envoi d'une "
                  "campagne exige l'approbation d'un Responsable/Directeur.")

    # ── ZFAC11 — arrondi de caisse sur règlements en ESPÈCES ────────────────
    # Le plus petit pas d'arrondi appliqué au reste à payer d'une facture
    # réglée EN ESPÈCES (0,05 / 0,20 / 1,00 MAD sont les pas typiques marocains ;
    # champ libre pour rester configurable). Défaut 0 = arrondi DÉSACTIVÉ →
    # comportement actuel strictement inchangé (aucun arrondi, aucun écart).
    # DÉCISION fondateur : pas d'arrondi configurable (défaut OFF) ; l'écart
    # d'arrondi est tracé comme un abandon de résiduel « Arrondi espèces »
    # (motif ZFAC11) — jamais silencieux — et suit l'écriture d'abandon de
    # créance existante (compte d'écart = 6585, celui de l'abandon FG135/XFAC13).
    # Ne s'applique QU'aux règlements en espèces ; virement/chèque/carte
    # l'ignorent totalement.
    arrondi_caisse = models.DecimalField(
        max_digits=6, decimal_places=2, default=Decimal('0'),
        verbose_name='Arrondi de caisse (espèces)',
        help_text="Plus petit pas d'arrondi (MAD) appliqué au reste à payer "
                  "d'une facture réglée en espèces (ex. 0,05 / 0,20 / 1,00). "
                  "0 = désactivé (comportement actuel).")

    # ── ZSTK13 — Réglages société stock (barcode / lots-séries / multi-
    # emplacements / colis) — surface de configuration unifiée. Ces capacités
    # existent déjà (multi-emplacements FG319, lots/séries FG61/64, colisage
    # FG322, scan FG384) et étaient TOUJOURS actives sans réglage société.
    # Défaut True = comportement actuel byte-identique pour toute société
    # existante ; passer un drapeau à False MASQUE l'affichage correspondant
    # côté frontend (aucune donnée détruite, aucun endpoint retiré — réversible).
    stock_lots_series_actif = models.BooleanField(
        default=True,
        verbose_name='Lots & numéros de série',
        help_text='Affiche les champs lot/série (réception, registre '
                  'd\'expiration, étiquettes). Désactiver masque ces champs '
                  'sans supprimer les données existantes.')
    stock_colisage_actif = models.BooleanField(
        default=True,
        verbose_name='Colisage',
        help_text="Affiche l'écran de colisage (préparation/contrôle des "
                  'colis avant expédition). Désactiver masque l\'écran sans '
                  'supprimer les colis existants.')
    stock_scan_actif = models.BooleanField(
        default=True,
        verbose_name='Scan code-barres',
        help_text='Affiche les panneaux de réception/scan code-barres. '
                  'Désactiver masque ces panneaux (la saisie manuelle reste '
                  'disponible).')

    # ── WIR24 — Écritures comptables automatiques (réglage PAR SOCIÉTÉ) ────
    # L'auto-passation des écritures ventes/achats (facture/paiement/avoir) est
    # câblée et idempotente sur ``core.events`` (apps/compta/receivers.py) mais
    # n'était gardée que par le réglage GLOBAL ``COMPTA_AUTO_ECRITURES`` (défaut
    # False) — aucun interrupteur in-app. Ce drapeau l'active pour CETTE société
    # sans toucher les autres. Défaut False = comportement historique inchangé
    # (rien n'est passé au grand livre tant que ni le global ni ce drapeau ne
    # sont actifs). Le réglage global reste un interrupteur MAÎTRE : s'il est
    # True, l'auto-génération est active pour toutes les sociétés (rétro-compat).
    comptabilite_auto_ecritures = models.BooleanField(
        default=False,
        verbose_name='Écritures comptables automatiques',
        help_text="Passe automatiquement au grand livre l'écriture de chaque "
                  'facture, paiement et avoir émis (partie double, idempotent). '
                  "Désactivé par défaut : aucune écriture n'est générée tant que "
                  "ce réglage n'est pas activé.")

    # ── EZ7 — « Signature client obligatoire pour clôturer » ────────────────
    # La signature terrain (FG69) était l'onglet 9/10 de « Ma journée », absent
    # de la prochaine action et de la garde « Terminée » : une intervention
    # pouvait être clôturée sans preuve signée. Ce drapeau ajoute la signature
    # à la garde EXISTANTE `transition_block_reason` (F8/ZFSM1) pour CETTE
    # société. Défaut False = comportement historique byte-identique (rien ne
    # bloque tant que le réglage n'est pas activé).
    signature_client_obligatoire = models.BooleanField(
        default=False,
        verbose_name='Signature client obligatoire pour clôturer',
        help_text="Exige la signature du client sur l'intervention avant de "
                  "passer au statut « Terminée ». Désactivé par défaut : la "
                  'signature reste possible mais facultative.')

    # ── NTADM7 — Palier de licence TAQINOR (fondation) ──────────────────────
    # FK nullable vers le catalogue GLOBAL ``adminops.PlanLicence`` (starter/
    # pro/enterprise). NULL (défaut, comportement de TOUTE société existante)
    # = accès complet — ``apps.parametres.feature_flags.has_feature`` ne
    # devient restrictif QUE si un plan est explicitement assigné. Assignation
    # RÉSERVÉE au founder (admin Django ``apps.parametres.admin`` — jamais un
    # champ éditable par le tenant via ``update_profile``, voir
    # ``read_only_fields`` du sérialiseur). ``on_delete=SET_NULL`` : supprimer
    # un palier du catalogue ne doit jamais faire disparaître une société —
    # elle retombe simplement en accès complet (jamais restrictif par défaut).
    plan = models.ForeignKey(
        'adminops.PlanLicence',
        # un palier supprimé du catalogue ne doit jamais emporter la société — repli sur l'accès complet (jamais
        # restrictif par défaut)
        on_delete=models.SET_NULL,  # on_delete: palier supprimé ≠ société supprimée — repli sur l'accès complet
        null=True, blank=True,
        related_name='+',
        verbose_name='Plan de licence',
        help_text='Palier de licence assigné à cette société. Vide = accès '
                  'complet (comportement actuel). Assignation réservée au '
                  'founder.',
    )

    # ── NTADM8 — Gestion des licences/sièges ────────────────────────────────
    # NULL (défaut) = illimité — comportement actuel de TOUTE société
    # existante byte-identique. Un entier borne le nombre de sièges (comptes
    # actifs) inclus dans la licence ; le dépassement N'EST JAMAIS bloquant
    # (voir apps.authentication.services.sieges_utilises + la bannière
    # non-bloquante de l'écran Utilisateurs / l'alerte apps.adminops.receivers).
    # Assignation réservée au founder (admin Django), comme ``plan``.
    nb_sieges_max = models.PositiveIntegerField(
        null=True, blank=True,
        verbose_name='Nombre de sièges maximum',
        help_text='Quota de sièges (comptes actifs) inclus dans la licence. '
                  'Vide = illimité (défaut). Le dépassement alerte mais ne '
                  "bloque jamais la création d'un compte.",
    )

    # ── NTDMO20 — bannière d'expiration d'essai (fondation, additive) ──────
    # Date nullable, JAMAIS peuplée automatiquement — assignation réservée au
    # founder (admin Django / Paramètres). Vide (défaut, comportement de
    # TOUTE société existante) = aucun changement. Renseignée ET dépassée =
    # bannière non-bloquante affichée par le frontend ; aucune logique de
    # facturation/paiement liée (hors-scope, gated future).
    essai_expire_le = models.DateField(
        null=True, blank=True,
        verbose_name="Date d'expiration de l'essai",
        help_text="Vide = aucun essai en cours (défaut). Renseignée et "
                  'dépassée : une bannière non-bloquante « Votre essai a '
                  'expiré » est affichée sur toutes les pages, sans jamais '
                  "bloquer d'action. Assignation réservée au founder.",
    )

    # ── NTOBS5 — RTO annoncé (écran self-service « Sauvegardes ») ──────────
    # Valeur INFORMATIVE éditable par le fondateur (Paramètres → Fiabilité),
    # PAS un engagement technique automatisé : le RPO affiché à côté vient
    # directement de la fréquence RÉELLE du beat de sauvegarde
    # (`core.dump_database`, planifié 03:00 quotidien) — seul ce champ-ci est
    # une valeur DÉCLARÉE plutôt que mesurée, donc explicitement nullable
    # (vide = non communiqué, jamais un défaut forfaitaire affiché comme réel).
    rto_annonce_heures = models.PositiveIntegerField(
        null=True, blank=True,
        verbose_name='RTO annoncé (heures)',
        help_text="Temps de restauration cible annoncé au client (heures), "
                  'texte informatif — pas un engagement technique '
                  'automatisé. Vide = non communiqué.',
    )

    # ── NTI18N20 — Pack pays Espagne, PRÉPARATION uniquement (squelette,
    # non actif) ──────────────────────────────────────────────────────────
    # Additifs, VIDES par défaut : aucune société existante n'est affectée.
    # Pas de conformité fiscale espagnole (Veri*Factu/SII) — seulement le
    # squelette de champs. `tax_id_validators.validate_nif_cif_es` (NTI18N19,
    # déjà construit) sait valider `nif_cif` dès qu'un appelant le dispatche
    # via `pack_pays` (NTI18N16 — GATED-founder, non construit) : ce champ-ci
    # n'est branché à AUCUNE validation ni activation commerciale tant que ce
    # jour n'est pas arrivé. GATED-founder avant toute vente commerciale en
    # Espagne.
    nif_cif = models.CharField(
        max_length=20, blank=True, default='',
        verbose_name='NIF/CIF',
        help_text='Identifiant fiscal espagnol (NIF personne physique, CIF '
                  'personne morale). Préparation pack pays ES — inactif.')
    # `provincia`/`comunidad autónoma` sont des concepts propres à l'adresse
    # espagnole, absents de la décomposition générique NTI18N22
    # (adresse_rue/adresse_code_postal/adresse_ville/adresse_pays) : deux
    # champs dédiés plutôt que de les forcer dans un schéma générique.
    adresse_provincia = models.CharField(
        max_length=100, blank=True, default='',
        verbose_name='Provincia (ES)',
        help_text='Province espagnole. Préparation pack pays ES — inactif.')
    adresse_comunidad_autonoma = models.CharField(
        max_length=100, blank=True, default='',
        verbose_name='Comunidad autónoma (ES)',
        help_text='Communauté autonome espagnole. Préparation pack pays ES '
                  '— inactif.')

    # ── NTI18N22 — Décomposition optionnelle de l'adresse libre, ADDITIVE ──
    # `adresse` (TextField historique, ci-dessus) reste le champ d'affichage/
    # repli : TOUJOURS conservé tel quel, jamais migré ni vidé. Ces quatre
    # champs structurés sont facultatifs ; un document (PDF) qui les
    # consomme doit retomber sur `adresse` s'ils sont vides — voir
    # `selectors.adresse_affichage`. Une société existante sans ces champs
    # continue de s'afficher IDENTIQUEMENT sur ses PDF (non-régression).
    adresse_rue = models.CharField(
        max_length=255, blank=True, default='',
        verbose_name='Rue',
        help_text="Numéro et voie. Vide = utiliser l'adresse libre "
                  "(`adresse`) telle quelle.")
    adresse_code_postal = models.CharField(
        max_length=20, blank=True, default='',
        verbose_name='Code postal')
    adresse_ville = models.CharField(
        max_length=100, blank=True, default='',
        verbose_name='Ville')
    adresse_pays = models.CharField(
        max_length=2, blank=True, default='',
        verbose_name='Pays (adresse)',
        help_text="Code pays ISO 3166-1 alpha-2 de CETTE adresse (ex. MA, "
                  "FR, ES) — distinct de la langue/du pack pays de la "
                  "société.")

    # ── NTI18N34 — langue de secours (fallback), distincte du FR codé en dur
    # ────────────────────────────────────────────────────────────────────
    # Dernier niveau de repli de `apps.parametres.i18n_resolver.
    # resolve_langue_sortie` (NTI18N4), lu défensivement AVANT cette tâche
    # (`getattr`) — cette migration ne fait qu'ajouter la colonne, la
    # fonction de résolution n'a besoin d'AUCUN changement. Défaut 'fr' =
    # comportement historique inchangé pour toute société existante.
    class LangueRepli(models.TextChoices):
        FR = 'fr', 'Français'
        EN = 'en', 'English'
        AR = 'ar', 'العربية'

    langue_repli = models.CharField(
        max_length=2, choices=LangueRepli.choices,
        default=LangueRepli.FR,
        verbose_name='Langue de secours',
        help_text="Langue de repli des documents générés (PDF) quand ni une "
                  "langue explicite ni la langue du client ne sont connues. "
                  "Défaut FR (comportement historique).")

    # ── NTI18N35 — verrouillage de la langue d'INTERFACE par société ───────
    # Défaut False = comportement historique inchangé : chaque utilisateur
    # choisit librement sa langue d'interface (NTI18N3/NTI18N8). Actif :
    # impose `langue_repli` (langue par défaut société, NTI18N34) à tous les
    # utilisateurs de la société, masque/désactive le sélecteur individuel.
    # Câblage du 403 réel sur `PATCH /auth/me/langue/`
    # (``authentication.views.LangueInterfaceView``, dont le commentaire
    # NTI18N3 annonce déjà cette tâche) : HORS PÉRIMÈTRE de cette lane
    # (apps/parametres uniquement — `authentication` est une autre app) ;
    # voir `selectors.langue_interface_verrouillee`, prêt à être consommé
    # par cette vue.
    langue_interface_verrouillee = models.BooleanField(
        default=False,
        verbose_name="Langue d'interface verrouillée",
        help_text="Empêche les utilisateurs de la société de changer de "
                  "langue d'interface individuellement ; impose la langue "
                  "par défaut de la société (langue_repli) à tous. "
                  "Désactivé par défaut.")

    # ── NTOBS23 — fuseau horaire d'AFFICHAGE des horodatages du groupe
    # Fiabilité (IncidentPublic/SlaSnapshot/MaintenanceWindow — NTOBS1/3/9),
    # stockés en UTC (Django standard) mais affichés bruts aujourd'hui.
    # Réglage GÉNÉRAL (Paramètres généraux, pas seulement Fiabilité) —
    # défaut Africa/Casablanca = comportement historique inchangé pour toute
    # société existante. Consommé par `core.tz_display.to_company_tz`.
    timezone_affichage = models.CharField(
        max_length=50, default='Africa/Casablanca',
        verbose_name="Fuseau horaire d'affichage",
        help_text="Nom de fuseau IANA (ex. Africa/Casablanca, Europe/Paris) "
                  "utilisé pour afficher les horodatages générés côté "
                  "serveur. Défaut Africa/Casablanca (comportement "
                  "historique inchangé).")

    # ── APAR16 — verrou optimiste du profil : horodatage de la DERNIÈRE
    # écriture, lu par l'écran au chargement et renvoyé avec le PATCH ; un
    # écart ⇒ 409 (« modifié par X entre-temps ») au lieu d'écraser la saisie
    # concurrente. NULL pour les profils jamais réécrits depuis la migration.
    updated_at = models.DateTimeField(
        auto_now=True, null=True, verbose_name='Modifié le')

    class Meta:
        verbose_name = 'Profil entreprise'

    def __str__(self):
        return self.nom

    @staticmethod
    def _cle_memo_id(company_id):
        """AUD157 — la clé du mémo par requête. Porte TOUJOURS l'identité
        société : aucune fuite multi-tenant possible."""
        return ('parametres.company_profile.get', company_id)

    @classmethod
    def _cle_memo(cls, company):
        return cls._cle_memo_id(getattr(company, 'id', None))

    @classmethod
    def get(cls, company=None):
        """
        Retourne (ou crée) le profil pour une company donnée.
        Sans company, retourne/crée l'instance pk=1 (rétro-compat).

        AUD157 — MÉMOÏSÉ PAR REQUÊTE. `Facture.mentions_manquantes` appelle cet
        accesseur pour CHAQUE facture sérialisée : sur une liste de 50 factures
        c'était 50 lectures identiques de la même ligne. Le mécanisme est celui
        déjà employé par `ventes/utils/company_settings._profile`
        (`core.request_cache`) ; hors requête (Celery, PDF, shell) le cache est
        inactif et le comportement est STRICTEMENT celui d'avant. `save()`
        invalide le mémo, pour qu'une écriture suivie d'une lecture dans la même
        requête ne serve jamais un état périmé.
        """
        from core import request_cache

        def _load():
            if company is not None:
                obj, _ = cls.objects.get_or_create(
                    company=company,
                    defaults={'nom': company.nom},
                )
                return obj
            obj, _ = cls.objects.get_or_create(pk=1)
            return obj

        return request_cache.memoize(cls._cle_memo(company), _load)

    @classmethod
    def lire(cls, company=None):
        """ACON30 — le profil de ``company`` s'il existe, sinon une instance
        NON enregistrée aux valeurs par défaut : une LECTURE n'écrit jamais
        (``get`` crée la ligne, et son fuseau par défaut périmait toutes les
        simulations). Sans company : comportement de ``get``. Mémo par
        requête sur sa propre clé, invalidé par ``save()``."""
        if company is None:
            return cls.get()
        from core import request_cache

        def _load():
            return (cls.objects.filter(company=company).first()
                    or cls(company=company, nom=company.nom))

        return request_cache.memoize(
            ('parametres.company_profile.lire', company.id), _load)

    def save(self, *args, **kwargs):
        # AUD157 — toute écriture périme le mémo de CETTE requête (le profil
        # peut être relu juste après par un accesseur de config). On oublie les
        # DEUX clés qui le portent : celle de cet accesseur et celle de
        # `ventes/utils/company_settings._profile`, qui mémoïse le même objet.
        from core import request_cache
        for company_id in {self.company_id, None}:
            request_cache.forget(self._cle_memo_id(company_id))
            request_cache.forget(
                ('parametres.company_profile', company_id))
            request_cache.forget(  # ACON30
                ('parametres.company_profile.lire', company_id))
        return super().save(*args, **kwargs)
