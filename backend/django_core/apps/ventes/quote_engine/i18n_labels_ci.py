"""CPDF — libellés des couvertures C&I (cartes « sans / avec batterie »,
lignes consommation / production sans réserve), résolus par
``ci.blocs.libelle`` — JAMAIS ajoutés au catalogue ``i18n_labels.LIBELLES``
(sa table publiée ``libelles_document`` ne bouge pas selon l'ordre des
imports ; le catalogue dépasse 2 000 lignes). Trois langues par clé."""

LIBELLES_CI = {
    'ci_opt_sans_batterie': {
        'fr': 'Sans batterie', 'en': 'Without battery',
        'ar': 'بدون بطارية'},
    'ci_opt_avec_batterie': {
        'fr': 'Avec batterie', 'en': 'With battery', 'ar': 'مع بطارية'},
    'ci_opt_puissance': {
        'fr': 'Puissance', 'en': 'Power', 'ar': 'القدرة'},
    'ci_opt_investissement_ttc': {
        'fr': 'Investissement TTC', 'en': 'Investment incl. VAT',
        'ar': 'الاستثمار شامل الضريبة'},
    'ci_opt_investissement_ht': {
        'fr': 'Investissement HT', 'en': 'Investment excl. VAT',
        'ar': 'الاستثمار دون احتساب الضريبة'},
    'ci_opt_economie_annuelle': {
        'fr': 'Économie annuelle', 'en': 'Annual saving',
        'ar': 'التوفير السنوي'},
    'ci_opt_retour': {
        'fr': 'Retour sur investissement', 'en': 'Payback',
        'ar': 'مدة استرداد الاستثمار'},
    'ci_opt_couverture': {
        'fr': 'Part de votre consommation couverte',
        'en': 'Share of your consumption covered',
        'ar': 'حصة استهلاككم المغطاة'},
    'ci_cpdf_conso': {
        'fr': 'Consommation : {kwh}&#160;kWh/an',
        'en': 'Consumption: {kwh}&#160;kWh/yr',
        'ar': 'الاستهلاك: {kwh}&#160;kWh/سنة'},
    'ci_cpdf_production': {
        'fr': 'Production : {kwh}&#160;kWh/an',
        'en': 'Production: {kwh}&#160;kWh/yr',
        'ar': 'الإنتاج: {kwh}&#160;kWh/سنة'},
    'ci_cpdf_lead_finance': {
        'fr': 'Projection sur {n} ans : flux annuels, délai de retour et TRI '
              'tirés de la même série ; bases du calcul ci-dessous.',
        'en': 'Projection over {n} years: annual cash flows, payback and IRR '
              'drawn from the same series; calculation basis below.',
        'ar': 'إسقاط على مدى {n} سنة: التدفقات السنوية ومدة الاسترداد ومعدل '
              'العائد الداخلي مستخرجة من نفس السلسلة؛ أسس الحساب أدناه.'},
    # T4-U2-020 — la même phrase SANS l'annonce, quand « Bases du calcul »
    # n'est pas rendu (bloc cédé par le rendu adaptatif ou sans ligne).
    'ci_cpdf_lead_finance_sans_bases': {
        'fr': 'Projection sur {n} ans : flux annuels, délai de retour et TRI '
              'tirés de la même série.',
        'en': 'Projection over {n} years: annual cash flows, payback and IRR '
              'drawn from the same series.',
        'ar': 'إسقاط على مدى {n} سنة: التدفقات السنوية ومدة الاسترداد ومعدل '
              'العائد الداخلي مستخرجة من نفس السلسلة.'},
    # R1 (fondateur 28/10/2026) — taille limitée par le toit en pose rasante.
    'ci_h_taille_toit': {
        'fr': 'Taille limitée par le toit', 'en': 'Size limited by the roof',
        'ar': 'الحجم محدود بمساحة السطح'},
    'ci_h_taille_toit_rasante': {
        'fr': '{m2}&#160;m² déclarés → {kwc}&#160;kWc en pose rasante',
        'en': '{m2}&#160;m² declared → {kwc}&#160;kWp in low-tilt layout',
        'ar': '{m2}&#160;م² مصرح بها ← {kwc}&#160;kWp بتركيب منخفض الميل'},
    # CEC15 (affichage) — l'apport, les frais et le retour de l'offre de
    # financement servis par ``economie_ci.financement``.
    'ci_fin_apport': {
        'fr': 'Apport à la signature', 'en': 'Deposit at signature',
        'ar': 'المساهمة عند التوقيع'},
    'ci_fin_frais': {
        'fr': "Frais de l'offre", 'en': 'Offer fees',
        'ar': 'مصاريف العرض'},
    'ci_fin_retour': {
        'fr': "Retour sur l'offre", 'en': 'Payback with the offer',
        'ar': 'مدة الاسترداد مع العرض'},
    # D-CI-BATTERIE-NON-RENTABLE (fondateur 30/10/2026) — option « avec
    # batterie » hors de la règle marginale : montrée, marquée, jamais
    # recommandée. Texte brut (servi aussi à /proposition) : aucune entité.
    'ci_opt_non_rentable': {
        'fr': 'non rentable sur les seuls critères financiers',
        'en': 'not cost-effective on financial criteria alone',
        'ar': 'غير مربح وفق المعايير المالية وحدها'},
    # Lead nada (13/11/2026) — couverture à deux options : l'énergie mois par
    # mois des deux options, et la courbe du retour sur investissement.
    'ci_gr_sur_place': {
        'fr': 'consommé sur place', 'en': 'used on site',
        'ar': 'مستهلك في الموقع'},
    'ci_gr_surplus_court': {
        'fr': 'surplus', 'en': 'surplus', 'ar': 'فائض'},
    'ci_gr_note_deux': {
        'fr': 'kWh par mois, sans et avec batterie : votre consommation et la '
              'production estimée, calculées heure par heure.',
        'en': 'kWh per month, without and with battery: your consumption and '
              'the estimated production, calculated hour by hour.',
        'ar': 'كيلوواط ساعة شهرياً، بدون بطارية ومع بطارية: استهلاككم '
              'والإنتاج المقدر، محسوبان ساعة بساعة.'},
    'ci_gr_retour_titre': {
        'fr': 'Votre retour sur investissement', 'en': 'Your payback',
        'ar': 'استرداد استثماركم'},
    'ci_gr_votre_installation': {
        'fr': 'Votre installation', 'en': 'Your installation',
        'ar': 'منشأتكم'},
    'ci_gr_rembourse_en': {
        'fr': 'remboursé en', 'en': 'paid back in', 'ar': 'يُسترد في'},
    'ci_gr_retour_note': {
        'fr': 'Gain cumulé ({base}) année par année : économies moins '
              'investissement et remplacements ; au-dessus de 0, '
              "l'installation est remboursée.",
        'en': 'Cumulative gain ({base}) year by year: savings minus investment '
              'and replacements; above 0, the installation is paid back.',
        'ar': 'المكسب التراكمي ({base}) سنة بعد سنة: التوفير ناقص الاستثمار '
              'والاستبدالات؛ فوق 0 يكون الاستثمار قد استُرد.'},
    'ci_opt_non_rentable_ligne': {
        'fr': 'Retour estimé {n} ans (remplacement batterie inclus), au-delà de '
              "l'horizon de {h} ans retenu : l'option solaire seule est recommandée.",
        'en': 'Estimated payback {n} years (battery replacement included), beyond '
              'the {h}-year horizon used: the solar-only option is recommended.',
        'ar': 'مدة استرداد تقديرية {n} سنوات (مع احتساب استبدال البطارية)، تتجاوز '
              'أفق {h} سنوات المعتمد: يوصى بخيار الطاقة الشمسية وحدها.'},
    # Niveau 13 (fondateur 19/11/2026) — la batterie n'est pas remplacée dans ce
    # retour (cycles publiés au-delà de l'horizon) : la même ligne, sans la parenthèse.
    'ci_opt_non_rentable_ligne_sans': {
        'fr': "Retour estimé {n} ans, au-delà de l'horizon de {h} ans retenu : "
              "l'option solaire seule est recommandée.",
        'en': 'Estimated payback {n} years, beyond the {h}-year horizon used: '
              'the solar-only option is recommended.',
        'ar': 'مدة استرداد تقديرية {n} سنوات، تتجاوز أفق {h} سنوات المعتمد: '
              'يوصى بخيار الطاقة الشمسية وحدها.'},
    # Lead nada (13/11/2026) — page 2 à deux options, sur le modèle résidentiel.
    'ci_equipement_deux_options': {
        'fr': 'Équipement des deux options', 'en': 'Equipment of both options',
        'ar': 'معدات الخيارين'},
    'ci_deux_valeurs': {
        'fr': 'deux valeurs : sans · avec batterie',
        'en': 'two values: without · with battery',
        'ar': 'قيمتان: بدون بطارية · مع بطارية'},
    'ci_specifique_option': {
        'fr': "Spécifique à l'option", 'en': 'Specific to option',
        'ar': 'خاص بالخيار'},
    'ci_opt_option': {
        'fr': 'Option', 'en': 'Option', 'ar': 'الخيار'},
    # R92-11 — total imprimé, mais un prix (ou les panneaux) manque au devis.
    'ci_invest_incomplet_1': {
        'fr': 'Investissement incomplet (1 article sans prix)',
        'en': 'Incomplete investment (1 item without a price)',
        'ar': 'الاستثمار غير مكتمل (بند واحد بدون سعر)'},
    'ci_invest_incomplet_n': {
        'fr': 'Investissement incomplet ({n} articles sans prix)',
        'en': 'Incomplete investment ({n} items without a price)',
        'ar': 'الاستثمار غير مكتمل ({n} بنود بدون سعر)'},
    'ci_invest_incomplet_panneau': {
        'fr': 'Investissement incomplet (aucun panneau au devis)',
        'en': 'Incomplete investment (no panel in the quote)',
        'ar': 'الاستثمار غير مكتمل (لا ألواح في العرض)'},
}
