/**
 * WJ32 · « Et après ? » — la frise des prochaines étapes d'un devis (hors
 * agricole, qui sert les siennes). Module à part de `proposition.ts`, qui est
 * un fichier « mur » (garde C20) et ne grossit pas.
 *
 * Les DÉLAIS (48–72 h visite, 7–14 j installation) sont des repères
 * opérationnels standard TAQINOR — libellés comme des fourchettes indicatives,
 * jamais un engagement contractuel daté.
 */

export interface NextStep {
  id: string;
  title: string;
  titleAr: string;
  /** WJ43 — variante anglaise (segment marocains-du-monde). */
  titleEn: string;
  body: string;
  bodyAr: string;
  bodyEn: string;
}

/**
 * Fondateur 03/12/2026 — `visiteAvantSignature` (drapeau des NOUVEAUX rendus,
 * `quote.visite_avant_signature`, le même que lit le PDF) : la visite
 * technique, gratuite et sans engagement, PREMIÈRE, puis la signature. Sans le
 * drapeau (devis envoyé avant la coupure, ou serveur pas encore déployé) : la
 * frise d'hier, au bit près — le client relit ce qu'il a reçu.
 */
export function etapesStandard(visiteAvantSignature = false): NextStep[] {
  const etapes = etapesWj32();
  if (!visiteAvantSignature) return etapes;
  const [signature, visite, ...suite] = etapes;
  return [
    {
      ...visite,
      body: 'Un technicien prend les mesures sur site, gratuitement et sans engagement, sous 48–72 h (délai indicatif).',
      bodyAr: 'يأخذ فني القياسات في الموقع مجاناً ودون التزام، خلال 48 إلى 72 ساعة (أجل تقريبي).',
      bodyEn: 'A technician takes the on-site measurements, free and with no commitment, within 48–72 h (indicative timeframe).',
    },
    {
      ...signature,
      body: 'Vous signez en ligne ci-dessus une fois que la visite a confirmé le devis. Votre conseiller Taqinor confirme la réception dans la journée.',
      bodyAr: 'توقعون إلكترونياً أعلاه بعد أن تؤكد الزيارة العرض، ويؤكد مستشاركم الاستلام خلال اليوم نفسه.',
      bodyEn: 'You sign online above once the visit has confirmed the quote. Your Taqinor advisor confirms receipt the same day.',
    },
    ...suite,
  ];
}

/** WJ32 — la frise d'hier (signature d'abord), source des deux ordres. */
function etapesWj32(): NextStep[] {
  return [
    {
      id: 'signature',
      title: 'Signature',
      titleAr: 'التوقيع',
      titleEn: 'Signature',
      body: 'Vous signez en ligne ci-dessus. Votre conseiller Taqinor confirme la réception dans la journée.',
      bodyAr: 'توقعون إلكترونياً أعلاه، ويؤكد مستشاركم الاستلام خلال اليوم نفسه.',
      bodyEn: 'You sign online above. Your Taqinor advisor confirms receipt the same day.',
    },
    {
      id: 'visite',
      title: 'Visite technique',
      titleAr: 'الزيارة التقنية',
      titleEn: 'Technical visit',
      body: 'Un technicien confirme les mesures sur site sous 48–72 h (délai indicatif).',
      bodyAr: 'يتحقق فني من القياسات في الموقع خلال 48 إلى 72 ساعة (أجل تقريبي).',
      bodyEn: 'A technician confirms the on-site measurements within 48–72 h (indicative timeframe).',
    },
    {
      id: 'installation',
      title: 'Installation',
      titleAr: 'التركيب',
      titleEn: 'Installation',
      body: 'Pose de votre installation par notre équipe, généralement sous 7–14 jours (délai indicatif) selon la disponibilité matériel.',
      bodyAr: 'تركيب منظومتكم بواسطة فريقنا، عادة خلال 7 إلى 14 يوماً (أجل تقريبي) حسب توفر المعدات.',
      bodyEn: 'Our team installs your system, typically within 7–14 days (indicative timeframe) depending on equipment availability.',
    },
    {
      id: 'mise-en-service',
      title: 'Mise en service',
      titleAr: 'التشغيل',
      titleEn: 'Commissioning',
      body: 'Vérification finale, mise en service et remise des documents (garanties, attestations).',
      bodyAr: 'فحص نهائي، تشغيل المنظومة وتسليم الوثائق (الضمانات والشهادات).',
      bodyEn: 'Final check, commissioning, and handover of documents (warranties, certificates).',
    },
  ];
}
