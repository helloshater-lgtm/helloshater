import {
  QuranAgeGroup,
  QuranLevel,
  Tutor,
  TutorAvailableSlot,
  TutorPrivateSlot,
  TutorGroup,
  SchoolOffering,
  QuranOffering,
  SearchCriteria,
} from '../types';
import { SHATIR_CONFIG } from '../config/shatirConfig';

/**
 * Convert Western digits (0-9) to Eastern Arabic numerals (٠-٩)
 */
export function toArabicDigits(value: number | string): string {
  const str = String(value ?? '');
  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return str.replace(/[0-9]/g, (d) => arabicDigits[Number(d)]);
}

/**
 * Canonical Quran & Foundation Age Groups
 * Restricted strictly to the three active age groups:
 * - age_4_7: «الأطفال الصغار» — من ٤ إلى ٧ سنوات
 * - age_8_12: «الأطفال» — من ٨ إلى ١٢ سنة
 * - age_13_18: «اليافعون» — من ١٣ إلى ١٨ سنة
 * Note: age_adults is intentionally omitted here so its original database values and inactive state remain untouched.
 */
export const CANONICAL_QURAN_AGE_GROUPS: Record<
  string,
  { name: string; ageRange: string; displayOrder: number; defaultActive: boolean }
> = {
  age_4_7: {
    name: 'الأطفال الصغار',
    ageRange: 'من ٤ إلى ٧ سنوات',
    displayOrder: 1,
    defaultActive: true,
  },
  age_8_12: {
    name: 'الأطفال',
    ageRange: 'من ٨ إلى ١٢ سنة',
    displayOrder: 2,
    defaultActive: true,
  },
  age_13_18: {
    name: 'اليافعون',
    ageRange: 'من ١٣ إلى ١٨ سنة',
    displayOrder: 3,
    defaultActive: true,
  },
};

/**
 * Canonical Quran & Foundation Educational Programs (Levels)
 * Uses the verified database IDs from migration 001_initial_schema.sql:
 * - noor_bayan
 * - hifz_tilawa
 * - tajweed_rules
 * - khatt_imlaa
 * Preserves the exact scope and meaning of each approved program while providing clear goal descriptions.
 */
export const CANONICAL_QURAN_LEVELS: Record<
  string,
  { name: string; shortTitle: string; description: string; goalSummary: string; displayOrder: number }
> = {
  noor_bayan: {
    name: 'تأسيس نور البيان والقراءة العربية',
    shortTitle: 'تأسيس نور البيان والقراءة العربية',
    description:
      'تعليم الحروف العربية ومخارجها والتهجي السليم خطوة بخطوة حتى يتمكن الطفل من القراءة الصحيحة بطلاقة.',
    goalSummary: 'الهدف: تأسيس الطفل في مخارج الحروف والتهجي السليم لقراءة الكلمات والآيات بطلاقة.',
    displayOrder: 1,
  },
  hifz_tilawa: {
    name: 'حفظ وتلقين القرآن الكريم ومراجعته',
    shortTitle: 'حفظ وتلقين القرآن الكريم ومراجعته',
    description:
      'تحفيظ القرآن الكريم بالتلقين الصحيح مع المتابعة المنتظمة وتثبيت المحفوظ ومراجعته بما يناسب قدرة الطفل.',
    goalSummary: 'الهدف: حفظ القرآن الكريم بالتلقين السليم مع خطة مراجعة منتظمة لتثبيت المحفوظ.',
    displayOrder: 2,
  },
  tajweed_rules: {
    name: 'أحكام التجويد والإتقان برواية حفص',
    shortTitle: 'أحكام التجويد والإتقان برواية حفص',
    description:
      'تعلم أحكام التجويد وتطبيقها عمليًا أثناء التلاوة لضبط مخارج الحروف والمدود وتحسين الأداء القرآني.',
    goalSummary: 'الهدف: إتقان أحكام النون والميم والمدود ومخارج الحروف وتطبيقها عمليًا في التلاوة.',
    displayOrder: 3,
  },
  khatt_imlaa: {
    name: 'تحسين الخط العربي وقواعد الإملاء',
    shortTitle: 'تحسين الخط العربي وقواعد الإملاء',
    description:
      'تدريب عملي لتحسين جودة الخط العربي وإتقان قواعد الإملاء والكتابة الصحيحة بثقة ودون أخطاء شائعة.',
    goalSummary: 'الهدف: تحسين خط اليد وضبط قواعد الكتابة والإملاء العربي السليم.',
    displayOrder: 4,
  },
};

const STAGE_ARABIC_NAMES: Record<string, string> = {
  elementary: 'المرحلة الابتدائية',
  preparatory: 'المرحلة الإعدادية',
  secondary: 'المرحلة الثانوية',
};

const GRADE_ARABIC_NAMES: Record<string, string> = {
  elem_1: 'الأول الابتدائي',
  elem_2: 'الثاني الابتدائي',
  elem_3: 'الثالث الابتدائي',
  elem_4: 'الرابع الابتدائي',
  elem_5: 'الخامس الابتدائي',
  elem_6: 'السادس الابتدائي',
  prep_1: 'الأول الإعدادي',
  prep_2: 'الثاني الإعدادي',
  prep_3: 'الثالث الإعدادي',
  sec_1: 'الأول الثانوي',
  sec_2: 'الثاني الثانوي',
  sec_3: 'الثالث الثانوي',
};

const SUBJECT_ARABIC_NAMES: Record<string, string> = {
  math: 'الرياضيات',
  math_en: 'Math',
  arabic: 'اللغة العربية',
  english: 'اللغة الإنجليزية',
  science: 'العلوم',
  science_en: 'Science',
  social: 'الدراسات الاجتماعية',
  physics: 'الفيزياء',
  physics_en: 'Physics',
  chemistry: 'الكيمياء',
  chemistry_en: 'Chemistry',
  biology: 'الأحياء',
  biology_en: 'Biology',
  subj_math: 'الرياضيات',
  subj_arabic: 'اللغة العربية',
  subj_english: 'اللغة الإنجليزية',
  subj_science: 'العلوم',
  subj_social: 'الدراسات الاجتماعية',
  subj_ict: 'تكنولوجيا المعلومات',
  subj_french: 'اللغة الفرنسية',
  subj_german: 'اللغة الألمانية',
  subj_physics: 'الفيزياء',
  subj_chemistry: 'الكيمياء',
  subj_biology: 'الأحياء',
};

const CURRICULUM_ARABIC_NAMES: Record<string, string> = {
  national_arabic: 'المنهج المصري (عربي)',
  languages_experimental: 'لغات وتجريبي (Math / Science)',
  international: 'مناهج دولية (British / American)',
};

/**
 * Normalize a QuranAgeGroup record from DB or config so that its name and ageRange
 * strictly match the canonical definition for its ID without heuristic guessing.
 * Leaves age_adults untouched.
 */
export function normalizeQuranAgeGroup(ag: QuranAgeGroup): QuranAgeGroup {
  if (ag.id === 'age_adults') {
    return ag;
  }
  const canonical = CANONICAL_QURAN_AGE_GROUPS[ag.id];
  if (canonical) {
    return {
      ...ag,
      name: canonical.name,
      ageRange: canonical.ageRange,
    };
  }
  return {
    ...ag,
    name: normalizeLegacyAgeGroupText(ag.name),
    ageRange: ag.ageRange ? toArabicDigits(ag.ageRange) : '',
  };
}

/**
 * Normalize a QuranLevel record so it always carries its preserved name and improved goal description.
 */
export function normalizeQuranLevel(lvl: QuranLevel): QuranLevel {
  const canonical = CANONICAL_QURAN_LEVELS[lvl.id];
  if (canonical) {
    return {
      ...lvl,
      name: canonical.name,
      description: canonical.description,
    };
  }
  return lvl;
}

/**
 * Replace legacy Quran age group names for the three active categories (age_4_7, age_8_12, age_13_18)
 * inside specialization labels or badge texts so that all views are unified without rewriting DB records.
 * Does not touch age_adults ('كبار ومحو أمية').
 */
export function normalizeLegacyAgeGroupText(text: string | null | undefined): string {
  if (!text) return '';
  return text
    .replace(/أطفال وبراعم/g, 'الأطفال الصغار')
    .replace(/ناشئة وطلاب/g, 'الأطفال')
    .replace(/فتيان وفتيات/g, 'الأطفال')
    .replace(/يافعون وشباب/g, 'اليافعون')
    .replace(/شباب وناشئة/g, 'اليافعون')
    .replace(/4\s*[-–]\s*7\s*(سنوات|سنة)?/g, 'من ٤ إلى ٧ سنوات')
    .replace(/٤\s*[-–]\s*٧\s*(سنوات|سنة)?/g, 'من ٤ إلى ٧ سنوات')
    .replace(/8\s*[-–]\s*12\s*(سنوات|سنة)?/g, 'من ٨ إلى ١٢ سنة')
    .replace(/٨\s*[-–]\s*١٢\s*(سنوات|سنة)?/g, 'من ٨ إلى ١٢ سنة')
    .replace(/13\s*[-–]\s*18\s*(سنوات|سنة)?/g, 'من ١٣ إلى ١٨ سنة')
    .replace(/١٣\s*[-–]\s*١٨\s*(سنوات|سنة)?/g, 'من ١٣ إلى ١٨ سنة');
}

/**
 * Resolve the displayed specialization label via reference IDs and the unified canonical dictionary
 * without rewriting historical records in tutor_private_slots, tutor_groups, or tutor_private_bookings.
 */
export function resolveSpecializationLabel(params: {
  specializationLabel?: string | null;
  quranAgeGroupId?: string | null;
  quranLevelId?: string | null;
}): string {
  const ageId = (params.quranAgeGroupId || '').trim();
  const levelId = (params.quranLevelId || '').trim();

  if (ageId && levelId) {
    const canonicalAg = CANONICAL_QURAN_AGE_GROUPS[ageId];
    const canonicalLvl = CANONICAL_QURAN_LEVELS[levelId];
    if (canonicalAg && canonicalLvl) {
      return `قرآن وتأسيس: ${canonicalLvl.name} (${canonicalAg.name})`;
    }
  }

  return normalizeLegacyAgeGroupText(params.specializationLabel || '');
}

/**
 * Format a QuranAgeGroup for display in selectors, badges, and summaries.
 * Never falls back to a default age range that masks data errors.
 */
export function formatQuranAgeGroupDisplay(ag: QuranAgeGroup): {
  title: string;
  rangeText: string;
  fullLabel: string;
} {
  const normalized = normalizeQuranAgeGroup(ag);
  const title = normalized.name.trim();
  const rangeText = (normalized.ageRange || '').trim();
  return {
    title,
    rangeText,
    fullLabel: rangeText ? `${title} — ${rangeText}` : title,
  };
}

/**
 * Unified Tutor Experience Formatter
 * Fixes the discrepancy between TutorCard and TutorProfileView:
 * - Preserves exact ranges like «أقل من سنتين», «من سنتين إلى ٣ سنوات», «من ٤ إلى ٦ سنوات»
 * - Never turns «أقل من سنتين» (where yearsOfExperience = 1 in DB) into «خبرة سنتين» or «خبرة 1 سنوات»
 * - Uses proper Arabic grammar for numeric years without inflation or rounding
 */
export function formatTutorExperience(
  yearsOfExperience?: number | null,
  experienceBadgeText?: string | null
): string | null {
  const rawBadge = (experienceBadgeText || '').trim();

  if (rawBadge) {
    if (/^خبرة\s+0\s+(سنوات|سنة)$/.test(rawBadge)) {
      return null;
    }
    if (rawBadge === 'أقل من سنة' || rawBadge === 'less_than_1' || rawBadge === '0-1') {
      return 'خبرة أقل من سنة';
    }
    if (/^خبرة\s+1\s+(سنوات|سنة)$/.test(rawBadge) || rawBadge === 'أقل من سنتين') {
      return 'خبرة أقل من سنتين';
    }
    if (/^خبرة\s+2\s+(سنوات|سنة)$/.test(rawBadge)) {
      return 'خبرة سنتين';
    }
    if (rawBadge === 'من سنتين إلى 3 سنوات' || rawBadge === 'من سنتين إلى ٣ سنوات') {
      return 'خبرة من سنتين إلى ٣ سنوات';
    }
    if (rawBadge === 'من 4 إلى 6 سنوات' || rawBadge === 'من ٤ إلى ٦ سنوات') {
      return 'خبرة من ٤ إلى ٦ سنوات';
    }
    if (rawBadge === 'أكثر من 6 سنوات' || rawBadge === 'أكثر من ٦ سنوات') {
      return 'خبرة أكثر من ٦ سنوات';
    }
    const cleanArabicBadge = toArabicDigits(rawBadge);
    if (cleanArabicBadge.startsWith('خبرة')) {
      return cleanArabicBadge;
    }
    return `خبرة ${cleanArabicBadge}`;
  }

  const years = Number(yearsOfExperience ?? 0);
  if (!Number.isFinite(years) || years <= 0) {
    return null;
  }
  if (years === 1) {
    return 'خبرة سنة واحدة';
  }
  if (years === 2) {
    return 'خبرة سنتين';
  }
  if (years >= 3 && years <= 10) {
    return `خبرة ${toArabicDigits(years)} سنوات`;
  }
  return `خبرة ${toArabicDigits(years)} سنة`;
}

/**
 * Format session price and duration clearly for TutorCard and TutorProfileView.
 * Rules:
 * - When hourlyRateMin === hourlyRateMax (or max is absent), display «١٥٠ ج.م للحصة — ٥٠ دقيقة» (never «١٥٠–١٥٠»).
 * - Display a range only when hourlyRateMin !== hourlyRateMax.
 * - Explicitly labels per-session price («للحصة») vs group package price («للباقة»).
 */
export function formatSessionPriceSummary(params: {
  minPrice: number;
  maxPrice?: number | null;
  currency?: string;
  durationMinutes?: number | null;
  useArabicDigits?: boolean;
}): {
  priceText: string;
  unitText: string;
  durationText: string;
  combinedText: string;
  isRange: boolean;
} {
  const min = Math.max(0, Number(params.minPrice || 0));
  const max = params.maxPrice != null && Number(params.maxPrice) > 0 ? Number(params.maxPrice) : min;
  const currency = (params.currency || 'ج.م').trim();
  const duration = params.durationMinutes && params.durationMinutes > 0 ? params.durationMinutes : 50;
  const fmt = params.useArabicDigits !== false ? toArabicDigits : (v: number | string) => String(v);

  const isRange = max > min;
  const amountStr = isRange ? `${fmt(min)}–${fmt(max)}` : `${fmt(min)}`;
  const priceText = `${amountStr} ${currency}`;
  const unitText = 'للحصة';
  const durationText = `${fmt(duration)} دقيقة`;
  const combinedText = `${priceText} ${unitText} — ${durationText}`;

  return {
    priceText,
    unitText,
    durationText,
    combinedText,
    isRange,
  };
}

/**
 * Public (parent-facing) price: hidden behind «حسب ميزانيتك» while the matching
 * service agrees prices on WhatsApp (SHATIR_CONFIG.showPublicPrices = false).
 */
export function formatPublicSessionPrice(params: Parameters<typeof formatSessionPriceSummary>[0]) {
  const r = formatSessionPriceSummary(params);
  if (SHATIR_CONFIG.showPublicPrices) return r;
  const label = SHATIR_CONFIG.publicPriceLabel;
  return { ...r, priceText: label, unitText: '', combinedText: `السعر ${label} — ${r.durationText}`, isRange: false };
}

export function formatPublicGroupPrice(group: Parameters<typeof formatGroupPriceSummary>[0]) {
  const r = formatGroupPriceSummary(group);
  if (SHATIR_CONFIG.showPublicPrices) return r;
  return { ...r, priceText: SHATIR_CONFIG.publicPriceLabel, combinedText: 'أوفر من الحصص الفردي — السعر حسب ميزانيتك' };
}

/**
 * Format Group price and type clearly without ever confusing package price with session price.
 */
export function formatGroupPriceSummary(
  group: Pick<
    TutorGroup,
    'pricePerStudent' | 'priceType' | 'currency' | 'sessionsCount' | 'sessionDurationMinutes'
  >
): {
  priceText: string;
  typeLabel: string;
  detailsText: string;
  combinedText: string;
} {
  const price = toArabicDigits(group.pricePerStudent);
  const currency = (group.currency || 'ج.م').trim();
  const sessionsCount = toArabicDigits(group.sessionsCount);
  const duration = toArabicDigits(group.sessionDurationMinutes || 60);

  const isPerSession = group.priceType === 'per_session';
  const typeLabel = isPerSession ? 'للحصة الواحدة' : `للباقة كاملة (${sessionsCount} حصص)`;
  const priceText = `${price} ${currency}`;
  const detailsText = `${sessionsCount} حصص • ${duration} دقيقة للحصة`;
  const combinedText = `${priceText} ${typeLabel}`;

  return {
    priceText,
    typeLabel,
    detailsText,
    combinedText,
  };
}

/**
 * Extract the tutor's primary academic degree from qualifications, and determine a clear
 * descriptive headline so that the academic degree is not automatically duplicated as the headline.
 */
export function getTutorHeadlineAndDegree(tutor: Tutor): {
  descriptiveHeadline: string;
  academicDegree: string | null;
} {
  const rawHeadline = (tutor.headline || '').trim();
  const firstQualTitle = (tutor.qualifications?.[0]?.title || '').trim();

  const normalizeStr = (s: string) => s.replace(/\s+/g, ' ').trim();
  const isHeadlineSameAsQual = Boolean(
    rawHeadline && firstQualTitle && normalizeStr(rawHeadline) === normalizeStr(firstQualTitle)
  );
  const looksLikeBareDegree =
    /^(بكالوريوس|ليسانس|ماجستير|دكتوراه|دبلوم|كلية|خريج|خريجة)\b/.test(rawHeadline) &&
    rawHeadline.length < 85;

  const academicDegree = firstQualTitle || (looksLikeBareDegree ? rawHeadline : null);

  if (rawHeadline && !isHeadlineSameAsQual && !looksLikeBareDegree) {
    return {
      descriptiveHeadline: normalizeLegacyAgeGroupText(rawHeadline),
      academicDegree,
    };
  }

  // Derive descriptive headline from tutor's approved offerings & subjectsTaughtSummary
  const schoolOfferings = (tutor.offerings || []).filter(
    (o): o is SchoolOffering => o.track === 'school'
  );
  const quranOfferings = (tutor.offerings || []).filter(
    (o): o is QuranOffering => o.track === 'quran'
  );

  const subjectNames = Array.from(
    new Set(
      schoolOfferings
        .map((o) => SUBJECT_ARABIC_NAMES[o.subjectId])
        .filter(Boolean)
    )
  );
  const stageNames = Array.from(
    new Set(
      schoolOfferings
        .map((o) => STAGE_ARABIC_NAMES[o.stageId])
        .filter(Boolean)
    )
  );
  const quranProgramNames = Array.from(
    new Set(
      quranOfferings
        .map((o) => CANONICAL_QURAN_LEVELS[o.levelId]?.name)
        .filter(Boolean)
    )
  );

  if (schoolOfferings.length > 0 && quranOfferings.length > 0) {
    const subjPart = subjectNames.slice(0, 2).join(' و');
    return {
      descriptiveHeadline: subjPart
        ? `تدريس ${subjPart} والقرآن الكريم والتأسيس بأسلوب مبسط وتفاعلي`
        : 'تدريس المواد الدراسية والقرآن الكريم والتأسيس التربوي',
      academicDegree,
    };
  }

  if (quranOfferings.length > 0 && schoolOfferings.length === 0) {
    if (quranProgramNames.length > 0) {
      return {
        descriptiveHeadline: `متخصص في ${quranProgramNames.slice(0, 2).join(' و')}`,
        academicDegree,
      };
    }
    return {
      descriptiveHeadline: 'متخصص في تحفيظ القرآن الكريم وتجويده وتأسيس القراءة العربية',
      academicDegree,
    };
  }

  if (subjectNames.length > 0) {
    const subjStr = subjectNames.slice(0, 2).join(' و');
    const stageStr = stageNames.length > 0 ? ` — ${stageNames.slice(0, 2).join(' و')}` : '';
    return {
      descriptiveHeadline: `متخصص في تدريس ${subjStr}${stageStr}`,
      academicDegree,
    };
  }

  const summaryTitles = (tutor.subjectsTaughtSummary || [])
    .map((s) => normalizeLegacyAgeGroupText(s.title))
    .filter(Boolean);
  if (summaryTitles.length > 0) {
    return {
      descriptiveHeadline: `متخصص في ${summaryTitles.slice(0, 2).join(' و')}`,
      academicDegree,
    };
  }

  return {
    descriptiveHeadline: rawHeadline
      ? normalizeLegacyAgeGroupText(rawHeadline)
      : 'معلم معتمد في منصة شاطر كلاسيز',
    academicDegree,
  };
}

/**
 * Summarize the tutor's approved specializations and target ages/grades for quick comparison on TutorCard.
 * If search criteria is provided and the tutor offers the selected subject or program, it is displayed first.
 */
export function getTutorSpecializationSummary(
  tutor: Tutor,
  criteria?: SearchCriteria
): {
  primarySpecialization: string;
  suitableAgesOrGrades: string;
  secondaryTags: string[];
} {
  const schoolOfferings = (tutor.offerings || []).filter(
    (o): o is SchoolOffering => o.track === 'school'
  );
  const quranOfferings = (tutor.offerings || []).filter(
    (o): o is QuranOffering => o.track === 'quran'
  );

  const moveSelectedToFront = (items: string[], preferred?: string): string[] => {
    if (!preferred) return items;
    const idx = items.indexOf(preferred);
    if (idx <= 0) return items;
    return [preferred, ...items.slice(0, idx), ...items.slice(idx + 1)];
  };

  const preferredSubjectName =
    criteria?.track === 'school' && criteria.subjectId
      ? SUBJECT_ARABIC_NAMES[criteria.subjectId]
      : undefined;
  const preferredGradeName =
    criteria?.track === 'school' && criteria.gradeId
      ? GRADE_ARABIC_NAMES[criteria.gradeId]
      : undefined;
  const preferredCurriculumName =
    criteria?.track === 'school' && criteria.curriculumType
      ? CURRICULUM_ARABIC_NAMES[criteria.curriculumType]
      : undefined;
  const preferredQuranProgramName =
    criteria?.track === 'quran' && criteria.levelId
      ? CANONICAL_QURAN_LEVELS[criteria.levelId]?.name
      : undefined;
  const preferredQuranAgeLabel =
    criteria?.track === 'quran' && criteria.ageGroupId && CANONICAL_QURAN_AGE_GROUPS[criteria.ageGroupId]
      ? `${CANONICAL_QURAN_AGE_GROUPS[criteria.ageGroupId].name} (${CANONICAL_QURAN_AGE_GROUPS[criteria.ageGroupId].ageRange})`
      : undefined;

  const subjectNames = moveSelectedToFront(
    Array.from(
      new Set(
        schoolOfferings
          .map((o) => SUBJECT_ARABIC_NAMES[o.subjectId])
          .filter(Boolean)
      )
    ),
    preferredSubjectName
  );
  const gradeNames = moveSelectedToFront(
    Array.from(
      new Set(
        schoolOfferings
          .map((o) => GRADE_ARABIC_NAMES[o.gradeId])
          .filter(Boolean)
      )
    ),
    preferredGradeName
  );
  const stageNames = Array.from(
    new Set(
      schoolOfferings
        .map((o) => STAGE_ARABIC_NAMES[o.stageId])
        .filter(Boolean)
    )
  );
  const curriculaNames = moveSelectedToFront(
    Array.from(
      new Set(
        schoolOfferings
          .map((o) => CURRICULUM_ARABIC_NAMES[o.curriculumType])
          .filter(Boolean)
      )
    ),
    preferredCurriculumName
  );

  const quranAgeLabels = moveSelectedToFront(
    Array.from(
      new Set(
        quranOfferings
          .map((o) => {
            const ag = CANONICAL_QURAN_AGE_GROUPS[o.ageGroupId];
            return ag ? `${ag.name} (${ag.ageRange})` : '';
          })
          .filter(Boolean)
      )
    ),
    preferredQuranAgeLabel
  );

  const quranProgramLabels = moveSelectedToFront(
    Array.from(
      new Set(
        quranOfferings
          .map((o) => CANONICAL_QURAN_LEVELS[o.levelId]?.name)
          .filter(Boolean)
      )
    ),
    preferredQuranProgramName
  );

  let primarySpecialization = '';
  if (criteria?.track === 'quran' && quranProgramLabels.length > 0) {
    primarySpecialization =
      subjectNames.length > 0
        ? `${quranProgramLabels.slice(0, 2).join(' • ')} • ${subjectNames[0]}`
        : quranProgramLabels.slice(0, 2).join(' • ');
  } else if (subjectNames.length > 0 && quranProgramLabels.length > 0) {
    primarySpecialization = `${subjectNames.slice(0, 2).join(' • ')} + القرآن والتأسيس`;
  } else if (subjectNames.length > 0) {
    primarySpecialization = subjectNames.slice(0, 3).join(' • ');
  } else if (quranProgramLabels.length > 0) {
    primarySpecialization = quranProgramLabels.slice(0, 2).join(' • ');
  } else if (tutor.subjectsTaughtSummary && tutor.subjectsTaughtSummary.length > 0) {
    const summaryTitles = tutor.subjectsTaughtSummary.map((s) =>
      normalizeLegacyAgeGroupText(s.title)
    );
    const preferredKeyword = preferredSubjectName || preferredQuranProgramName;
    const orderedSummaries = preferredKeyword
      ? [
          ...summaryTitles.filter((t) => t.includes(preferredKeyword)),
          ...summaryTitles.filter((t) => !t.includes(preferredKeyword)),
        ]
      : summaryTitles;
    primarySpecialization = orderedSummaries.slice(0, 2).join(' • ');
  } else {
    primarySpecialization = 'تخصصات تعليمية معتمدة';
  }

  let suitableAgesOrGrades = '';
  if (criteria?.track === 'quran' && quranAgeLabels.length > 0) {
    suitableAgesOrGrades =
      gradeNames.length > 0
        ? `${quranAgeLabels.slice(0, 2).join(' • ')} • ${gradeNames[0]}`
        : quranAgeLabels.join(' • ');
  } else if (gradeNames.length > 0 && quranAgeLabels.length > 0) {
    suitableAgesOrGrades = `${gradeNames.slice(0, 2).join('، ')} • ${quranAgeLabels[0]}`;
  } else if (gradeNames.length > 0) {
    if (gradeNames.length <= 3) {
      suitableAgesOrGrades = gradeNames.join('، ');
    } else {
      suitableAgesOrGrades = `${gradeNames.slice(0, 2).join('، ')} (+${toArabicDigits(
        gradeNames.length - 2
      )} صفوف)`;
    }
  } else if (stageNames.length > 0) {
    suitableAgesOrGrades = stageNames.join('، ');
  } else if (quranAgeLabels.length > 0) {
    suitableAgesOrGrades = quranAgeLabels.join(' • ');
  } else if (tutor.subjectsTaughtSummary && tutor.subjectsTaughtSummary.length > 0) {
    suitableAgesOrGrades = normalizeLegacyAgeGroupText(tutor.subjectsTaughtSummary[0].gradesRange);
  } else {
    suitableAgesOrGrades = 'جميع المراحل المعتمدة للمعلم';
  }

  const secondaryTags: string[] = [];
  if (curriculaNames.length > 0) {
    curriculaNames.slice(0, 2).forEach((c) => secondaryTags.push(c));
  } else if (tutor.curriculumTags && tutor.curriculumTags.length > 0) {
    tutor.curriculumTags
      .slice(0, 2)
      .forEach((t) => secondaryTags.push(normalizeLegacyAgeGroupText(t)));
  }

  return {
    primarySpecialization,
    suitableAgesOrGrades,
    secondaryTags,
  };
}

/**
 * Timezone & Slot Date/Time Utilities (Default: Africa/Cairo)
 * Uses Intl.DateTimeFormat to accurately compute current date/time and UTC offset in Africa/Cairo
 * without hardcoding GMT+2 year-round (since Egypt uses GMT+3 during Daylight Saving Time).
 */
export function getCurrentPartsInTimezone(
  timezone = 'Africa/Cairo',
  referenceNowMs?: number
): {
  dateStr: string; // YYYY-MM-DD
  timeStr: string; // HH:mm:ss
} {
  const tz = timezone || 'Africa/Cairo';
  const now = typeof referenceNowMs === 'number' ? new Date(referenceNowMs) : new Date();
  try {
    const dateFormatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const timeFormatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    return {
      dateStr: dateFormatter.format(now),
      timeStr: timeFormatter.format(now),
    };
  } catch {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    return {
      dateStr: `${y}-${m}-${d}`,
      timeStr: `${hh}:${mm}:${ss}`,
    };
  }
}

/**
 * Check if a slot (YYYY-MM-DD + HH:mm[:ss]) is strictly in the future in its timezone (default Africa/Cairo).
 */
export function isSlotInFuture(
  slotDate: string,
  startTime: string,
  timezone = 'Africa/Cairo',
  referenceNowMs?: number
): boolean {
  if (!slotDate || !startTime) return false;
  const cleanDate = slotDate.trim().slice(0, 10);
  const rawTime = startTime.trim();
  const cleanTime = rawTime.length === 5 ? `${rawTime}:00` : rawTime.slice(0, 8);
  const nowParts = getCurrentPartsInTimezone(timezone || 'Africa/Cairo', referenceNowMs);

  if (cleanDate > nowParts.dateStr) return true;
  if (cleanDate < nowParts.dateStr) return false;
  return cleanTime > nowParts.timeStr;
}

export const SUPPORTED_TUTOR_TIMEZONES: ReadonlyArray<{
  value: 'Africa/Cairo' | 'Asia/Riyadh' | 'Asia/Dubai';
  label: string;
  shortLabel: string;
}> = [
  { value: 'Africa/Cairo', label: 'توقيت القاهرة (Africa/Cairo)', shortLabel: 'بتوقيت القاهرة' },
  { value: 'Asia/Riyadh', label: 'توقيت الرياض (Asia/Riyadh)', shortLabel: 'بتوقيت الرياض' },
  { value: 'Asia/Dubai', label: 'توقيت دبي (Asia/Dubai)', shortLabel: 'بتوقيت دبي' },
];

export const SUPPORTED_TUTOR_CURRENCIES: ReadonlyArray<{
  value: string;
  label: string;
}> = [
  { value: 'ج.م', label: 'جنيه مصري (ج.م)' },
  { value: 'ر.س', label: 'ريال سعودي (ر.س)' },
  { value: 'د.إ', label: 'درهم إماراتي (د.إ)' },
  { value: '$', label: 'دولار أمريكي ($)' },
];

/**
 * Get a clear, accurate Arabic timezone label with dynamic offset (e.g. "بتوقيت القاهرة (GMT+2)" or "بتوقيت دبي (GMT+4)")
 */
export function getTimezoneArabicLabel(timezone = 'Africa/Cairo'): string {
  const tz = (timezone || 'Africa/Cairo').trim();
  let offsetPart = '';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      timeZoneName: 'shortOffset',
    }).formatToParts(new Date());
    const tzName = parts.find((p) => p.type === 'timeZoneName')?.value;
    if (tzName) {
      offsetPart = ` (${tzName})`;
    }
  } catch {
    // ignore if shortOffset is unsupported
  }

  if (tz === 'Africa/Cairo') {
    return `بتوقيت القاهرة${offsetPart}`;
  }
  if (tz === 'Asia/Riyadh') {
    return `بتوقيت الرياض / مكة المكرمة${offsetPart}`;
  }
  if (tz === 'Asia/Dubai') {
    return `بتوقيت دبي${offsetPart}`;
  }
  return `بتوقيت ${tz}${offsetPart}`;
}

/**
 * Pure calendar helpers that operate strictly on YYYY-MM-DD in UTC
 * so browser/device local timezone offsets never shift dates or day-of-week.
 */
export function parseCalendarDateParts(dateStr: string): { year: number; month: number; day: number } | null {
  const clean = String(dateStr || '').trim().slice(0, 10);
  const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isFinite(year) || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

export function addDaysToCalendarDate(dateStr: string, daysToAdd: number): string {
  const parts = parseCalendarDateParts(dateStr);
  if (!parts) return dateStr;
  const utcMs = Date.UTC(parts.year, parts.month - 1, parts.day + daysToAdd, 12, 0, 0);
  const dt = new Date(utcMs);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCalendarDayOfWeek(dateStr: string): number {
  const parts = parseCalendarDateParts(dateStr);
  if (!parts) return -1;
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day, 12, 0, 0)).getUTCDay();
}

export function getTodayCalendarDateInTimezone(timezone = 'Africa/Cairo'): string {
  return getCurrentPartsInTimezone(timezone).dateStr;
}

export function getTomorrowCalendarDateInTimezone(timezone = 'Africa/Cairo'): string {
  const todayStr = getTodayCalendarDateInTimezone(timezone);
  return addDaysToCalendarDate(todayStr, 1);
}

/**
 * Add minutes to an HH:mm time string and return HH:mm
 */
export function addMinutesToTimeStr(timeStr: string, minutes: number): string {
  if (!timeStr || !timeStr.includes(':')) return '17:50';
  const [h, m] = timeStr.split(':').map(Number);
  if (isNaN(h) || isNaN(m)) return '17:50';
  const total = h * 60 + m + Number(minutes || 0);
  const endH = ((Math.floor(total / 60) % 24) + 24) % 24;
  const endM = ((total % 60) + 60) % 60;
  return `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
}

/**
 * Generate weekly recurring slots between startDateStr (inclusive) and untilDateStr (inclusive)
 * strictly from calendar dates without device timezone drift.
 */
export function generateWeeklyRecurringSlots(params: {
  startDateStr: string;
  untilDateStr: string;
  repeatDays: number[];
  startTime: string;
  durationMinutes: number;
  maxSlots?: number;
}): Array<{ date: string; startTime: string; endTime: string }> {
  const { startDateStr, untilDateStr, repeatDays, startTime, durationMinutes, maxSlots = 50 } = params;
  if (!parseCalendarDateParts(startDateStr) || !parseCalendarDateParts(untilDateStr)) {
    return [];
  }
  if (!Array.isArray(repeatDays) || repeatDays.length === 0) {
    return [];
  }
  const cleanStart = startDateStr.trim().slice(0, 10);
  const cleanUntil = untilDateStr.trim().slice(0, 10);
  if (cleanStart > cleanUntil) {
    return [];
  }

  const endTime = addMinutesToTimeStr(startTime, durationMinutes);
  const daySet = new Set(repeatDays);
  const result: Array<{ date: string; startTime: string; endTime: string }> = [];

  let currDate = cleanStart;
  for (let i = 0; i < 366 && currDate <= cleanUntil && result.length < maxSlots; i++) {
    const dow = getCalendarDayOfWeek(currDate);
    if (daySet.has(dow)) {
      result.push({
        date: currDate,
        startTime: startTime.slice(0, 5),
        endTime,
      });
    }
    currDate = addDaysToCalendarDate(currDate, 1);
  }

  return result;
}

/**
 * Generate educational group sessions strictly from calendar dates (independent of device timezone).
 */
export function generateGroupSessionsSchedule(params: {
  startDateStr: string;
  sessionsCount: number;
  weeklyDays: number[];
  startTime: string;
  durationMinutes: number;
  timezone?: string;
}): Array<{
  sessionNumber: number;
  sessionDate: string;
  startTime: string;
  endTime: string;
  timezone: string;
  title: string;
}> {
  const {
    startDateStr,
    sessionsCount,
    weeklyDays,
    startTime,
    durationMinutes,
    timezone = 'Africa/Cairo',
  } = params;

  if (!parseCalendarDateParts(startDateStr) || sessionsCount < 1 || !Array.isArray(weeklyDays) || weeklyDays.length === 0) {
    return [];
  }

  const cleanStart = startDateStr.trim().slice(0, 10);
  const cleanStartTime = startTime.slice(0, 5);
  const endTime = addMinutesToTimeStr(cleanStartTime, durationMinutes);
  const daySet = new Set(weeklyDays);
  const sessions: Array<{
    sessionNumber: number;
    sessionDate: string;
    startTime: string;
    endTime: string;
    timezone: string;
    title: string;
  }> = [];

  let currDate = cleanStart;
  for (let offset = 0; offset < 366 && sessions.length < sessionsCount; offset++) {
    const dow = getCalendarDayOfWeek(currDate);
    if (daySet.has(dow)) {
      const sessionNum = sessions.length + 1;
      sessions.push({
        sessionNumber: sessionNum,
        sessionDate: currDate,
        startTime: cleanStartTime,
        endTime,
        timezone,
        title: `اللقاء ${sessionNum}`,
      });
    }
    currDate = addDaysToCalendarDate(currDate, 1);
  }

  return sessions;
}

const ARABIC_WEEKDAY_NAMES: Record<number, string> = {
  6: 'السبت',
  0: 'الأحد',
  1: 'الاثنين',
  2: 'الثلاثاء',
  3: 'الأربعاء',
  4: 'الخميس',
  5: 'الجمعة',
};

const ARABIC_WEEKDAY_ORDER = [6, 0, 1, 2, 3, 4, 5];

/**
 * Auto-build a clear Arabic weekly schedule summary for a group (e.g. "السبت والثلاثاء — ٦:٠٠ م إلى ٧:٠٠ م (بتوقيت القاهرة)")
 */
export function buildArabicWeeklyScheduleSummary(params: {
  weeklyDays: number[];
  startTime: string;
  durationMinutes: number;
  timezone?: string;
}): string {
  const { weeklyDays, startTime, durationMinutes, timezone = 'Africa/Cairo' } = params;
  if (!Array.isArray(weeklyDays) || weeklyDays.length === 0 || !startTime) {
    return '';
  }
  const orderedDays = ARABIC_WEEKDAY_ORDER.filter((d) => weeklyDays.includes(d)).map(
    (d) => ARABIC_WEEKDAY_NAMES[d]
  );
  if (orderedDays.length === 0) return '';

  const daysText = orderedDays.join(' و');
  const endTime = addMinutesToTimeStr(startTime, durationMinutes);
  const start12 = formatTimeArabic12h(startTime, true);
  const end12 = formatTimeArabic12h(endTime, true);
  const tzEntry = SUPPORTED_TUTOR_TIMEZONES.find((t) => t.value === timezone);
  const tzShort = tzEntry ? tzEntry.shortLabel : 'بتوقيت القاهرة';

  return `كل ${daysText} من ${start12} إلى ${end12} (${tzShort})`;
}

/**
 * Compute clear financial summary metrics for an educational group:
 * - totalStudentSubscription: total amount 1 student pays for the whole group
 * - costPerSessionForStudent: effective cost per single session for 1 student
 * - totalRevenueWhenFull: total subscription revenue when maxStudents seats are filled
 */
export function calculateGroupFinancialSummary(params: {
  maxStudents: number;
  pricePerStudent: number;
  priceType: 'per_session' | 'full_package';
  sessionsCount: number;
}): {
  totalStudentSubscription: number;
  costPerSessionForStudent: number;
  totalRevenueWhenFull: number;
} {
  const maxStudents = Math.max(1, Number(params.maxStudents || 1));
  const price = Math.max(0, Number(params.pricePerStudent || 0));
  const sessions = Math.max(1, Number(params.sessionsCount || 1));

  const totalStudentSubscription =
    params.priceType === 'per_session' ? Math.round(price * sessions) : Math.round(price);

  const costPerSessionForStudent =
    params.priceType === 'per_session'
      ? Math.round(price)
      : Math.round((price / sessions) * 100) / 100;

  const totalRevenueWhenFull = Math.round(totalStudentSubscription * maxStudents);

  return {
    totalStudentSubscription,
    costPerSessionForStudent,
    totalRevenueWhenFull,
  };
}

/**
 * Filter and sort available trial slots: excludes booked, unavailable, adminSuspended, and past slots.
 */
export function filterValidAvailableTrialSlots(slots: TutorAvailableSlot[]): TutorAvailableSlot[] {
  if (!Array.isArray(slots)) return [];
  return slots
    .filter(
      (s) =>
        s &&
        s.isAvailable !== false &&
        !s.isBooked &&
        !s.adminSuspended &&
        isSlotInFuture(s.slotDate, s.startTime, s.timezone || 'Africa/Cairo')
    )
    .sort((a, b) => {
      const cmpDate = a.slotDate.localeCompare(b.slotDate);
      if (cmpDate !== 0) return cmpDate;
      return a.startTime.localeCompare(b.startTime);
    });
}

/**
 * Filter and sort available private 1:1 slots: excludes booked, unavailable, adminSuspended, and past slots.
 */
export function filterValidAvailablePrivateSlots(slots: TutorPrivateSlot[]): TutorPrivateSlot[] {
  if (!Array.isArray(slots)) return [];
  return slots
    .filter(
      (s) =>
        s &&
        s.isAvailable !== false &&
        !s.isBooked &&
        !s.adminSuspended &&
        isSlotInFuture(s.slotDate, s.startTime, s.timezone || 'Africa/Cairo')
    )
    .sort((a, b) => {
      const cmpDate = a.slotDate.localeCompare(b.slotDate);
      if (cmpDate !== 0) return cmpDate;
      return a.startTime.localeCompare(b.startTime);
    });
}

/**
 * Format HH:mm[:ss] into readable Arabic 12-hour time (e.g. "٤:٣٠ م" or "١٠:٠٠ ص")
 */
export function formatTimeArabic12h(timeStr: string, useArabicDigits = true): string {
  if (!timeStr) return '';
  const parts = timeStr.split(':');
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1] || '0', 10);
  if (isNaN(h) || isNaN(m)) return timeStr;

  const period = h >= 12 ? 'م' : 'ص';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const minPadded = String(m).padStart(2, '0');
  const raw = `${h12}:${minPadded} ${period}`;
  return useArabicDigits ? toArabicDigits(raw) : raw;
}

/**
 * Format YYYY-MM-DD into a concise Arabic label (e.g. "غداً • الثلاثاء ٢٥ أكتوبر" or "الأربعاء ٢٦ أكتوبر")
 */
export function formatSlotDateArabic(
  dateStr: string,
  timezone = 'Africa/Cairo'
): {
  dayName: string;
  shortDate: string;
  fullLabel: string;
  relativeBadge: string | null;
} {
  if (!dateStr) {
    return { dayName: '', shortDate: '', fullLabel: '', relativeBadge: null };
  }
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  const dateObj = new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0));

  const dayName = new Intl.DateTimeFormat('ar-EG', {
    weekday: 'long',
    timeZone: 'UTC',
  }).format(dateObj);

  const shortDate = new Intl.DateTimeFormat('ar-EG', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(dateObj);

  const todayStr = getCurrentPartsInTimezone(timezone).dateStr;
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const todayUtc = Date.UTC(ty, (tm || 1) - 1, td || 1, 12, 0, 0);
  const diffDays = Math.round((dateObj.getTime() - todayUtc) / (1000 * 60 * 60 * 24));

  let relativeBadge: string | null = null;
  if (diffDays === 0) relativeBadge = 'اليوم';
  else if (diffDays === 1) relativeBadge = 'غداً';

  const fullLabel = relativeBadge ? `${relativeBadge} (${dayName} ${shortDate})` : `${dayName} ${shortDate}`;

  return {
    dayName,
    shortDate,
    fullLabel,
    relativeBadge,
  };
}

/**
 * Format an earliest available trial slot into a concise, trustworthy badge text for TutorCard.
 */
export function formatEarliestTrialSlotBadge(slot: TutorAvailableSlot | null | undefined): string | null {
  if (!slot) return null;
  if (!isSlotInFuture(slot.slotDate, slot.startTime, slot.timezone || 'Africa/Cairo')) {
    return null;
  }
  const dateInfo = formatSlotDateArabic(slot.slotDate, slot.timezone || 'Africa/Cairo');
  const timeLabel = formatTimeArabic12h(slot.startTime, true);
  return `${dateInfo.fullLabel} — ${timeLabel}`;
}

/**
 * Canonical Tutor Application Status Metadata & Resolver
 * Ensures all views (Admin List, Admin Detail, Tutor Portal) render application status
 * from a single source of truth, never mapping 'draft' or unknown statuses to 'Under Review'.
 */
export type CanonicalApplicationStatusKey =
  | 'draft'
  | 'submitted'
  | 'needs_info'
  | 'approved'
  | 'rejected'
  | 'unknown';

export interface TutorApplicationStatusDisplayInfo {
  canonicalKey: CanonicalApplicationStatusKey;
  rawStatus: string;
  listBadgeLabel: string;
  detailBadgeLabel: string;
  tutorBadgeLabel: string;
  tutorLabel: string;
  descriptionText: string;
  badgeStyle: string;
  badgeClassName: string;
  isReviewableByAdmin: boolean;
  isEditableByTutor: boolean;
  isSubmittedOrReviewed: boolean;
}

export function resolveTutorApplicationStatus(
  rawStatus: string | null | undefined
): TutorApplicationStatusDisplayInfo {
  const clean = (rawStatus || '').trim().toLowerCase();

  switch (clean) {
    case 'draft':
      return {
        canonicalKey: 'draft',
        rawStatus: clean,
        listBadgeLabel: 'لم يكتمل',
        detailBadgeLabel: 'طلبك لم يُرسل بعد (لم يكتمل)',
        tutorBadgeLabel: 'طلبك لم يُرسل بعد',
        tutorLabel: 'طلبك لم يُرسل بعد',
        descriptionText:
          'بياناتك محفوظة، لكن الإدارة لن تراجع طلبك إلا بعد الضغط على إرسال الطلب.',
        badgeStyle: 'bg-amber-50 text-amber-800 border border-amber-300',
        badgeClassName: 'bg-amber-50 text-amber-800 border border-amber-300',
        isReviewableByAdmin: false,
        isEditableByTutor: true,
        isSubmittedOrReviewed: false,
      };

    case 'submitted':
    case 'pending_review':
    case 'interview_scheduled':
      return {
        canonicalKey: 'submitted',
        rawStatus: clean,
        listBadgeLabel: 'قيد المراجعة',
        detailBadgeLabel: 'قيد المراجعة الإدارية',
        tutorBadgeLabel: 'قيد المراجعة',
        tutorLabel: 'قيد المراجعة',
        descriptionText:
          'تم إرسال هذا الطلب رسميًا من المعلم وهو جاهز للمراجعة الإدارية واتخاذ قرار (القبول، أو طلب استكمال بيانات، أو الرفض).',
        badgeStyle: 'bg-blue-50 text-[#0D4E8B] border border-blue-200',
        badgeClassName: 'bg-blue-50 text-[#0D4E8B] border border-blue-200',
        isReviewableByAdmin: true,
        isEditableByTutor: false,
        isSubmittedOrReviewed: true,
      };

    case 'needs_info':
      return {
        canonicalKey: 'needs_info',
        rawStatus: clean,
        listBadgeLabel: 'مطلوب استكمال بيانات',
        detailBadgeLabel: 'مطلوب استكمال بيانات من المعلم',
        tutorBadgeLabel: 'مطلوب استكمال بيانات',
        tutorLabel: 'مطلوب استكمال بيانات',
        descriptionText:
          'طلبت الإدارة استكمال أو توضيح بعض البيانات من المعلم. يستطيع المعلم تعديل طلبه وإعادة إرساله، كما يمكن للإدارة تحديث قرارها.',
        badgeStyle: 'bg-amber-50 text-amber-800 border border-amber-200',
        badgeClassName: 'bg-amber-50 text-amber-800 border border-amber-200',
        isReviewableByAdmin: true,
        isEditableByTutor: true,
        isSubmittedOrReviewed: true,
      };

    case 'approved':
      return {
        canonicalKey: 'approved',
        rawStatus: clean,
        listBadgeLabel: 'مقبول',
        detailBadgeLabel: 'مقبول وتم إنشاء الملف',
        tutorBadgeLabel: 'تم اعتماد وقبول طلبك',
        tutorLabel: 'تم اعتماد وقبول طلبك',
        descriptionText: 'تم قبول الطلب واعتماد المعلم وإنشاء ملفه التدريسي في المنصة.',
        badgeStyle: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
        badgeClassName: 'bg-emerald-50 text-emerald-800 border border-emerald-200',
        isReviewableByAdmin: false,
        isEditableByTutor: false,
        isSubmittedOrReviewed: true,
      };

    case 'rejected':
      return {
        canonicalKey: 'rejected',
        rawStatus: clean,
        listBadgeLabel: 'مرفوض',
        detailBadgeLabel: 'مرفوض',
        tutorBadgeLabel: 'مرفوض',
        tutorLabel: 'مرفوض',
        descriptionText: 'تم رفض طلب الانضمام بعد المراجعة الإدارية.',
        badgeStyle: 'bg-rose-50 text-rose-800 border border-rose-200',
        badgeClassName: 'bg-rose-50 text-rose-800 border border-rose-200',
        isReviewableByAdmin: false,
        isEditableByTutor: false,
        isSubmittedOrReviewed: true,
      };

    default:
      return {
        canonicalKey: 'unknown',
        rawStatus: clean || 'غير محدد',
        listBadgeLabel: `حالة غير معروفة (${clean || 'فارغ'})`,
        detailBadgeLabel: `حالة غير معروفة (${clean || 'فارغ'}) — لم يُؤكد الإرسال`,
        tutorBadgeLabel: 'حالة غير معروفة',
        tutorLabel: 'حالة غير معروفة',
        descriptionText:
          'حالة هذا الطلب غير معروفة في النظام ولا يمكن معاملته كطلب مُرسل للمراجعة قبل التحقق منه.',
        badgeStyle: 'bg-slate-100 text-slate-600 border border-slate-300',
        badgeClassName: 'bg-slate-100 text-slate-600 border border-slate-300',
        isReviewableByAdmin: false,
        isEditableByTutor: false,
        isSubmittedOrReviewed: false,
      };
  }
}

/**
 * Explicit lookup map ONLY for Arabic-taught registration form subject keys.
 * Crucially: English-taught subjects ('math_en', 'science_en', 'physics_en', 'chemistry_en', 'biology_en')
 * are NEVER in this map and must NEVER be merged into 'math', 'science', etc.!
 */
export const EXPLICIT_ARABIC_FORM_SUBJECT_MAP: Readonly<Record<string, string>> = {
  math_ar: 'math',
  science_ar: 'science',
  physics_ar: 'physics',
  chemistry_ar: 'chemistry',
  biology_ar: 'biology',
};

export const ARABIC_TAUGHT_SUBJECT_IDS: ReadonlySet<string> = new Set([
  'math',
  'math_ar',
  'science',
  'science_ar',
  'physics',
  'physics_ar',
  'chemistry',
  'chemistry_ar',
  'biology',
  'biology_ar',
  'arabic',
  'social',
]);

export const ENGLISH_TAUGHT_SUBJECT_IDS: ReadonlySet<string> = new Set([
  'math_en',
  'science_en',
  'physics_en',
  'chemistry_en',
  'biology_en',
  'english',
]);

/**
 * Resolve a subject ID explicitly against reference subject IDs without automatic suffix stripping.
 * - Never merges 'math_en' (Math) into 'math' (الرياضيات).
 * - Only maps explicit Arabic form keys ('math_ar' -> 'math', etc.) when teachingLanguage is not 'english'
 *   and the '_ar' key is not itself present in availableSubjectIds.
 */
export function resolveExplicitSubjectId(
  rawSubjectId: string | null | undefined,
  teachingLanguage?: string | null,
  availableSubjectIds?: ReadonlySet<string>
): string {
  const clean = (rawSubjectId || '').trim();
  if (!clean) return '';

  // 1. Direct match in reference subjects if available
  if (availableSubjectIds && availableSubjectIds.has(clean)) {
    return clean;
  }

  // 2. Explicit Arabic form alias mapping ONLY when language is not 'english'
  const cleanLang = (teachingLanguage || '').trim().toLowerCase();
  if (cleanLang !== 'english' && Object.prototype.hasOwnProperty.call(EXPLICIT_ARABIC_FORM_SUBJECT_MAP, clean)) {
    return EXPLICIT_ARABIC_FORM_SUBJECT_MAP[clean];
  }

  return clean;
}

/**
 * Safe parser for tutor experience years text.
 * Matches SQL `public.parse_tutor_experience_years`:
 * - Maps canonical Arabic/code range labels to the reliable minimum of the range (never the average/midpoint).
 * - Never rounds "أقل من سنة" or "أقل من سنتين" up to 1 full year (returns 0; the original text is preserved in experience_badge_text).
 * - Extracts ONLY the leading number if numeric text is given (so "1-3" becomes 1, NEVER 13).
 * - Returns 0 when empty/unrecognized in accordance with tutors.years_of_experience >= 0 constraint.
 */
export function parseTutorExperienceYearsSafe(experienceText: string | null | undefined): number {
  const clean = (experienceText || '').trim();
  if (!clean) return 0;

  switch (clean) {
    case 'أقل من سنة':
    case 'أقل من سنتين':
    case 'less_than_1':
    case '0-1':
      return 0;
    case 'من سنة إلى ٣ سنوات':
    case 'من سنة إلى 3 سنوات':
    case '1-3':
      return 1;
    case 'من سنتين إلى ٣ سنوات':
    case 'من سنتين إلى 3 سنوات':
    case '2-3':
      return 2;
    case 'من ٣ إلى ٥ سنوات':
    case 'من 3 إلى 5 سنوات':
    case '3-5':
      return 3;
    case 'من ٤ إلى ٦ سنوات':
    case 'من 4 إلى 6 سنوات':
    case '4-6':
      return 4;
    case 'من ٥ إلى ١٠ سنوات':
    case 'من 5 إلى 10 سنوات':
    case '5-10':
      return 5;
    case 'أكثر من ٦ سنوات':
    case 'أكثر من 6 سنوات':
    case '6+':
      return 6;
    case 'من ٧ إلى ١٠ سنوات':
    case 'من 7 إلى 10 سنوات':
    case '7-10':
      return 7;
    case 'أكثر من ١٠ سنوات':
    case 'أكثر من 10 سنوات':
    case '10+':
      return 10;
    default: {
      if (clean.startsWith('أقل من')) {
        return 0;
      }
      const arabicIndic = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
      let western = clean;
      for (let i = 0; i < 10; i++) {
        western = western.replaceAll(arabicIndic[i], String(i));
      }
      const match = western.match(/^[0-9]+/);
      if (match) {
        const parsed = parseInt(match[0], 10);
        return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
      }
      return 0;
    }
  }
}

export interface SchoolSpecializationReferenceData {
  subjects: Array<{ id: string; name: string; english_name?: string | null; is_active?: boolean }>;
  stages: Array<{ id: string; name: string; is_active?: boolean }>;
  grades: Array<{ id: string; stage_id: string; name: string; is_active?: boolean }>;
  curricula: Array<{ id: string; name: string; is_active?: boolean }>;
  courseOptions: Array<{
    id: string;
    grade_id: string;
    subject_id: string;
    curriculum_id: string;
    is_active?: boolean;
  }>;
}

const SCHOOL_SUBJECT_ARABIC_DISPLAY_LABELS: Record<string, string> = {
  math: 'الرياضيات — تدريس بالعربية',
  math_ar: 'الرياضيات — تدريس بالعربية',
  math_en: 'Math — الرياضيات باللغة الإنجليزية',
  science: 'العلوم — تدريس بالعربية',
  science_ar: 'العلوم — تدريس بالعربية',
  science_en: 'Science — العلوم باللغة الإنجليزية',
  physics: 'الفيزياء — تدريس بالعربية',
  physics_ar: 'الفيزياء — تدريس بالعربية',
  physics_en: 'Physics — الفيزياء باللغة الإنجليزية',
  chemistry: 'الكيمياء — تدريس بالعربية',
  chemistry_ar: 'الكيمياء — تدريس بالعربية',
  chemistry_en: 'Chemistry — الكيمياء باللغة الإنجليزية',
  biology: 'الأحياء — تدريس بالعربية',
  biology_ar: 'الأحياء — تدريس بالعربية',
  biology_en: 'Biology — الأحياء باللغة الإنجليزية',
  arabic: 'اللغة العربية',
  english: 'اللغة الإنجليزية (English)',
  social: 'الدراسات الاجتماعية',
};

/**
 * Formats a school subject label in clear Arabic matching the teacher registration dropdown,
 * avoiding confusing "(Math)" or "(Physics)" suffixes when Arabic teaching is selected.
 */
export function formatSchoolSubjectArabicName(
  subjectId: string | null | undefined,
  rawSubjectName?: string | null,
  teachingLanguage?: string | null
): string {
  const cleanId = String(subjectId || '').trim();
  const cleanLang = String(teachingLanguage || '').trim().toLowerCase();

  if (cleanId && SCHOOL_SUBJECT_ARABIC_DISPLAY_LABELS[cleanId]) {
    return SCHOOL_SUBJECT_ARABIC_DISPLAY_LABELS[cleanId];
  }

  const rawName = String(rawSubjectName || '').trim();
  if (rawName) {
    if (cleanLang !== 'english' && !ENGLISH_TAUGHT_SUBJECT_IDS.has(cleanId)) {
      const stripped = rawName.replace(/\s*\([A-Za-z\s]+\)\s*$/, '').trim();
      if (stripped) {
        return ARABIC_TAUGHT_SUBJECT_IDS.has(cleanId) && cleanId !== 'arabic' && cleanId !== 'social'
          ? `${stripped} — تدريس بالعربية`
          : stripped;
      }
    }
    return rawName;
  }

  return cleanId || 'غير محدد';
}

/**
 * Normalizes any legacy/backend error text so Arabic-taught subjects do not show "(Math)" / "(Physics)"
 * in Arabic error messages.
 */
export function normalizeSchoolValidationErrorText(message: string): string {
  if (!message) return '';
  return message
    .replace(/الرياضيات\s*\(Math\)/g, 'الرياضيات — تدريس بالعربية')
    .replace(/العلوم\s*\(Science\)/g, 'العلوم — تدريس بالعربية')
    .replace(/الفيزياء\s*\(Physics\)/g, 'الفيزياء — تدريس بالعربية')
    .replace(/الكيمياء\s*\(Chemistry\)/g, 'الكيمياء — تدريس بالعربية')
    .replace(/الأحياء\s*\(Biology\)/g, 'الأحياء — تدريس بالعربية');
}

/**
 * Extracts per-specialization error messages keyed by 0-based specialization index
 * from a combined validation error message containing "التخصص الدراسي رقم (N): ...".
 */
export function extractSpecializationErrorsFromMessage(
  errorMessage: string | null | undefined
): Record<number, string[]> {
  const result: Record<number, string[]> = {};
  if (!errorMessage) return result;

  const normalized = normalizeSchoolValidationErrorText(errorMessage);
  const parts = normalized
    .split(/(?=التخصص الدراسي رقم\s*\(\d+\))|\n+/)
    .map((p) => p.replace(/^\s*—\s*|\s*—\s*$/g, '').trim())
    .filter(Boolean);

  const specRegex = /التخصص الدراسي رقم\s*\((\d+)\)/;
  for (const part of parts) {
    const match = part.match(specRegex);
    if (match) {
      const idx = parseInt(match[1], 10) - 1;
      if (Number.isFinite(idx) && idx >= 0) {
        if (!result[idx]) result[idx] = [];
        if (!result[idx].includes(part)) {
          result[idx].push(part);
        }
      }
    }
  }

  return result;
}

export interface SchoolSpecializationValidationResult {
  isValid: boolean;
  matchedOptionIds: string[];
  normalizedSpecializations: any[];
  subjects: string[];
  stages: string[];
  curricula: string[];
  unmatchedItems: string[];
  errorsBySpecIndex: Record<number, string[]>;
  errorsBySpecId: Record<string, string[]>;
}

/**
 * Strictly validates and resolves school specializations against reference tables and school_course_options.
 * - Never strips '_en' or merges 'math_en' (Math) into 'math' (الرياضيات).
 * - Validates subject, grade, stage (grade.stage_id === stageId), curriculum, teachingLanguage, and is_active.
 * - Never silently drops unmatched specialization items or grades when another item succeeds;
 *   returns all items needing correction in `unmatchedItems` and per-card `errorsBySpecIndex` / `errorsBySpecId`.
 */
export function validateAndResolveSchoolSpecializations(params: {
  specializations?: any[] | null;
  directCourseOptionIds?: string[] | null;
  referenceData: SchoolSpecializationReferenceData;
}): SchoolSpecializationValidationResult {
  const { specializations, directCourseOptionIds, referenceData } = params;

  const subjectsMap = new Map(referenceData.subjects.map((s) => [s.id, s]));
  const availableSubjectIds = new Set(referenceData.subjects.map((s) => s.id));
  const stagesMap = new Map(referenceData.stages.map((s) => [s.id, s]));
  const gradesMap = new Map(referenceData.grades.map((g) => [g.id, g]));
  const curriculaMap = new Map(referenceData.curricula.map((c) => [c.id, c]));
  const courseOptionsById = new Map(referenceData.courseOptions.map((co) => [co.id, co]));
  const courseOptionsByTriplet = new Map(
    referenceData.courseOptions.map((co) => [`${co.grade_id}|${co.subject_id}|${co.curriculum_id}`, co])
  );

  const matchedOptionIds: string[] = [];
  const matchedOptionIdSet = new Set<string>();
  const normalizedSpecializations: any[] = [];
  const subjectsSet = new Set<string>();
  const stagesSet = new Set<string>();
  const curriculaSet = new Set<string>();
  const unmatchedItems: string[] = [];
  const errorsBySpecIndex: Record<number, string[]> = {};
  const errorsBySpecId: Record<string, string[]> = {};

  const recordSpecError = (index: number, specId: string | undefined, msg: string) => {
    unmatchedItems.push(msg);
    if (!errorsBySpecIndex[index]) {
      errorsBySpecIndex[index] = [];
    }
    errorsBySpecIndex[index].push(msg);
    if (specId) {
      if (!errorsBySpecId[specId]) {
        errorsBySpecId[specId] = [];
      }
      errorsBySpecId[specId].push(msg);
    }
  };

  // 1. Validate direct school_course_option_ids if provided ONLY when no structured specializations are given
  const specsList = Array.isArray(specializations) ? specializations : [];
  if (specsList.length === 0 && Array.isArray(directCourseOptionIds) && directCourseOptionIds.length > 0) {
    for (const rawOptId of directCourseOptionIds) {
      const optId = String(rawOptId || '').trim();
      if (!optId) continue;

      const opt = courseOptionsById.get(optId);
      if (!opt) {
        unmatchedItems.push(`معرف خيار المقرر (${optId}) غير موجود في جدول خيارات المقررات المعتمدة.`);
        continue;
      }

      const sub = subjectsMap.get(opt.subject_id);
      const grade = gradesMap.get(opt.grade_id);
      const stage = grade ? stagesMap.get(grade.stage_id) : undefined;
      const curr = curriculaMap.get(opt.curriculum_id);

      const allActive =
        opt.is_active !== false &&
        Boolean(sub && sub.is_active !== false) &&
        Boolean(grade && grade.is_active !== false) &&
        Boolean(stage && stage.is_active !== false) &&
        Boolean(curr && curr.is_active !== false);

      if (!allActive) {
        unmatchedItems.push(`خيار المقرر (${optId}) أو أحد عناصره المرجعية غير مفعّل حالياً.`);
        continue;
      }

      if (!matchedOptionIdSet.has(opt.id)) {
        matchedOptionIdSet.add(opt.id);
        matchedOptionIds.push(opt.id);
      }
      if (sub) subjectsSet.add(sub.id);
      if (stage) stagesSet.add(stage.id);
      if (curr) curriculaSet.add(curr.id);
    }
  }

  // 2. Validate structured specializations
  specsList.forEach((spec, index) => {
    const specNum = index + 1;
    const specId = spec && typeof spec === 'object' ? String(spec.id || '').trim() || undefined : undefined;
    if (!spec || typeof spec !== 'object') {
      recordSpecError(index, specId, `التخصص الدراسي رقم (${specNum}): بنية بيانات التخصص غير صالحة.`);
      normalizedSpecializations.push(spec);
      return;
    }

    const directCoId = String(spec.courseOptionId || '').trim();
    if (directCoId) {
      const opt = courseOptionsById.get(directCoId);
      if (!opt) {
        recordSpecError(
          index,
          specId,
          `التخصص الدراسي رقم (${specNum}): معرف خيار المقرر (${directCoId}) غير موجود في قاعدة البيانات.`
        );
        normalizedSpecializations.push(spec);
        return;
      }
      const sub = subjectsMap.get(opt.subject_id);
      const grade = gradesMap.get(opt.grade_id);
      const stage = grade ? stagesMap.get(grade.stage_id) : undefined;
      const curr = curriculaMap.get(opt.curriculum_id);
      const allActive =
        opt.is_active !== false &&
        Boolean(sub && sub.is_active !== false) &&
        Boolean(grade && grade.is_active !== false) &&
        Boolean(stage && stage.is_active !== false) &&
        Boolean(curr && curr.is_active !== false);

      if (!allActive) {
        recordSpecError(
          index,
          specId,
          `التخصص الدراسي رقم (${specNum}): خيار المقرر (${directCoId}) غير مفعّل حالياً.`
        );
        normalizedSpecializations.push(spec);
        return;
      }

      if (!matchedOptionIdSet.has(opt.id)) {
        matchedOptionIdSet.add(opt.id);
        matchedOptionIds.push(opt.id);
      }
      if (sub) subjectsSet.add(sub.id);
      if (stage) stagesSet.add(stage.id);
      if (curr) curriculaSet.add(curr.id);
      normalizedSpecializations.push(spec);
      return;
    }

    const rawSubjId = String(spec.subjectId || '').trim();
    const rawLang = String(spec.teachingLanguage || '').trim().toLowerCase();
    const rawStageId = String(spec.stageId || '').trim();
    const rawCurrId = String(
      spec.curriculumType || spec.curriculumId || spec.curriculumTypeId || ''
    ).trim();

    if (!rawSubjId) {
      recordSpecError(index, specId, `التخصص الدراسي رقم (${specNum}): لم يتم تحديد المادة الدراسية.`);
      normalizedSpecializations.push(spec);
      return;
    }

    // Check teachingLanguage consistency with subject (never merge math_en with math!)
    const expectedLang = ENGLISH_TAUGHT_SUBJECT_IDS.has(rawSubjId)
      ? 'english'
      : ARABIC_TAUGHT_SUBJECT_IDS.has(rawSubjId)
      ? 'arabic'
      : '';

    if (rawLang && rawLang !== 'arabic' && rawLang !== 'english') {
      recordSpecError(
        index,
        specId,
        `التخصص الدراسي رقم (${specNum}): لغة التدريس (${rawLang}) غير صالحة للمادة (${rawSubjId}).`
      );
      normalizedSpecializations.push(spec);
      return;
    }

    if (expectedLang && rawLang && rawLang !== expectedLang) {
      const displaySubj = formatSchoolSubjectArabicName(rawSubjId, undefined, expectedLang);
      const langAr = rawLang === 'english' ? 'الإنجليزية' : 'العربية';
      recordSpecError(
        index,
        specId,
        `التخصص الدراسي رقم (${specNum}): تعارض بين المادة المختارة (${displaySubj}) ولغة التدريس المحفوظة (${langAr}). يرجى إعادة اختيار المادة ولغة التدريس.`
      );
      normalizedSpecializations.push(spec);
      return;
    }

    const resolvedSubjId = resolveExplicitSubjectId(rawSubjId, rawLang || expectedLang, availableSubjectIds);
    const subjectObj = subjectsMap.get(resolvedSubjId);
    const subjectDisplayName = formatSchoolSubjectArabicName(
      subjectObj?.id || resolvedSubjId,
      subjectObj?.name,
      rawLang || expectedLang
    );

    if (!subjectObj) {
      recordSpecError(
        index,
        specId,
        `التخصص الدراسي رقم (${specNum}): المادة (${subjectDisplayName}) غير موجودة في جدول المواد المرجعية المعتمدة.`
      );
      normalizedSpecializations.push(spec);
      return;
    }

    if (subjectObj.is_active === false) {
      recordSpecError(
        index,
        specId,
        `التخصص الدراسي رقم (${specNum}): المادة (${subjectDisplayName}) غير مفعّلة حالياً.`
      );
      normalizedSpecializations.push(spec);
      return;
    }

    if (!rawStageId) {
      recordSpecError(
        index,
        specId,
        `التخصص الدراسي رقم (${specNum}) (${subjectDisplayName}): لم يتم تحديد المرحلة الدراسية.`
      );
      normalizedSpecializations.push(spec);
      return;
    }

    const stageObj = stagesMap.get(rawStageId);
    if (!stageObj) {
      recordSpecError(
        index,
        specId,
        `التخصص الدراسي رقم (${specNum}) (${subjectDisplayName}): المرحلة الدراسية (${rawStageId}) غير موجودة في جدول المراحل المرجعية.`
      );
      normalizedSpecializations.push(spec);
      return;
    }

    if (stageObj.is_active === false) {
      recordSpecError(
        index,
        specId,
        `التخصص الدراسي رقم (${specNum}) (${subjectDisplayName}): المرحلة الدراسية (${stageObj.name}) غير مفعّلة حالياً.`
      );
      normalizedSpecializations.push(spec);
      return;
    }

    if (!rawCurrId) {
      recordSpecError(
        index,
        specId,
        `التخصص الدراسي رقم (${specNum}) (${subjectDisplayName}): لم يتم تحديد نوع المنهج الدراسي.`
      );
      normalizedSpecializations.push(spec);
      return;
    }

    const currObj = curriculaMap.get(rawCurrId);
    if (!currObj) {
      recordSpecError(
        index,
        specId,
        `التخصص الدراسي رقم (${specNum}) (${subjectDisplayName}): نوع المنهج (${rawCurrId}) غير موجود في جدول المناهج المرجعية.`
      );
      normalizedSpecializations.push(spec);
      return;
    }

    if (currObj.is_active === false) {
      recordSpecError(
        index,
        specId,
        `التخصص الدراسي رقم (${specNum}) (${subjectDisplayName}): نوع المنهج (${currObj.name}) غير مفعّل حالياً.`
      );
      normalizedSpecializations.push(spec);
      return;
    }

    const gradeIds: string[] = Array.isArray(spec.gradeIds) ? spec.gradeIds : [];
    if (gradeIds.length === 0) {
      recordSpecError(
        index,
        specId,
        `التخصص الدراسي رقم (${specNum}) (${subjectDisplayName}): يجب اختيار صف دراسي واحد على الأقل.`
      );
      normalizedSpecializations.push(spec);
      return;
    }

    let validGradeMatchesForSpec = 0;
    for (const rawGradeId of gradeIds) {
      const gradeId = String(rawGradeId || '').trim();
      if (!gradeId) {
        recordSpecError(
          index,
          specId,
          `التخصص الدراسي رقم (${specNum}) (${subjectDisplayName}): يحتوي على معرف صف دراسي فارغ.`
        );
        continue;
      }

      const gradeObj = gradesMap.get(gradeId);
      if (!gradeObj) {
        recordSpecError(
          index,
          specId,
          `التخصص الدراسي رقم (${specNum}) (${subjectDisplayName}): الصف الدراسي (${gradeId}) غير موجود في جدول الصفوف المرجعية.`
        );
        continue;
      }

      if (gradeObj.is_active === false) {
        recordSpecError(
          index,
          specId,
          `التخصص الدراسي رقم (${specNum}) (${subjectDisplayName}): الصف الدراسي (${gradeObj.name}) غير مفعّل حالياً.`
        );
        continue;
      }

      if (gradeObj.stage_id !== stageObj.id) {
        recordSpecError(
          index,
          specId,
          `التخصص الدراسي رقم (${specNum}) (${subjectDisplayName}): الصف الدراسي (${gradeObj.name}) لا يتبع المرحلة المختارة (${stageObj.name}).`
        );
        continue;
      }

      const courseOpt = courseOptionsByTriplet.get(`${gradeObj.id}|${subjectObj.id}|${currObj.id}`);
      if (!courseOpt) {
        recordSpecError(
          index,
          specId,
          `التخصص الدراسي رقم (${specNum}): لا يوجد خيار مقرر معتمد للتركيبة (المادة: ${subjectDisplayName}، الصف: ${gradeObj.name}، المنهج: ${currObj.name}).`
        );
        continue;
      }

      if (courseOpt.is_active === false) {
        recordSpecError(
          index,
          specId,
          `التخصص الدراسي رقم (${specNum}): خيار المقرر (المادة: ${subjectDisplayName}، الصف: ${gradeObj.name}، المنهج: ${currObj.name}) غير مفعّل حالياً.`
        );
        continue;
      }

      validGradeMatchesForSpec += 1;
      if (!matchedOptionIdSet.has(courseOpt.id)) {
        matchedOptionIdSet.add(courseOpt.id);
        matchedOptionIds.push(courseOpt.id);
      }
    }

    if (validGradeMatchesForSpec > 0) {
      subjectsSet.add(subjectObj.id);
      stagesSet.add(stageObj.id);
      curriculaSet.add(currObj.id);
    }

    normalizedSpecializations.push({
      ...spec,
      subjectId: subjectObj.id,
      teachingLanguage: (rawLang || expectedLang || 'arabic') as 'arabic' | 'english',
      stageId: stageObj.id,
      curriculumType: currObj.id,
    });
  });

  if (matchedOptionIds.length === 0 && unmatchedItems.length === 0) {
    unmatchedItems.push('يجب اختيار تخصص مدرسي صالح واحد على الأقل مطابق لجدول خيارات المقررات المعتمدة.');
  }

  return {
    isValid: unmatchedItems.length === 0 && matchedOptionIds.length > 0,
    matchedOptionIds,
    normalizedSpecializations:
      normalizedSpecializations.length > 0 ? normalizedSpecializations : specsList,
    subjects: Array.from(subjectsSet),
    stages: Array.from(stagesSet),
    curricula: Array.from(curriculaSet),
    unmatchedItems,
    errorsBySpecIndex,
    errorsBySpecId,
  };
}

export interface QuranSpecializationReferenceData {
  ageGroups: Array<{ id: string; name: string; is_active?: boolean }>;
  levels: Array<{ id: string; name: string; is_active?: boolean }>;
}

export interface QuranSpecializationValidationResult {
  isValid: boolean;
  ageGroups: string[];
  levels: string[];
  quranOfferings: Array<{ ageGroupId: string; levelId: string }>;
  unmatchedItems: string[];
}

/**
 * Strictly validates Quran track specializations (age groups, programs, and explicit pairs).
 * Preserves explicit (ageGroupId, levelId) pairs in quranOfferings when present.
 */
export function validateAndResolveQuranSpecializations(params: {
  ageGroups?: string[] | null;
  levels?: string[] | null;
  quranOfferings?: Array<{ ageGroupId?: string; age_group_id?: string; levelId?: string; level_id?: string }> | null;
  referenceData: QuranSpecializationReferenceData;
}): QuranSpecializationValidationResult {
  const { ageGroups, levels, quranOfferings, referenceData } = params;
  const ageMap = new Map(referenceData.ageGroups.map((a) => [a.id, a]));
  const levelMap = new Map(referenceData.levels.map((l) => [l.id, l]));

  const validAges: string[] = [];
  const validAgesSet = new Set<string>();
  const validLevels: string[] = [];
  const validLevelsSet = new Set<string>();
  const validOfferings: Array<{ ageGroupId: string; levelId: string }> = [];
  const seenPairs = new Set<string>();
  const unmatchedItems: string[] = [];

  if (Array.isArray(ageGroups)) {
    for (const rawAge of ageGroups) {
      const ageId = String(rawAge || '').trim();
      if (!ageId) continue;
      const ageObj = ageMap.get(ageId);
      if (!ageObj) {
        unmatchedItems.push(`الفئة العمرية (${ageId}) غير موجودة في جدول الفئات العمرية المعتمدة.`);
      } else if (ageObj.is_active === false) {
        unmatchedItems.push(`الفئة العمرية (${ageObj.name}) غير مفعّلة حالياً.`);
      } else if (!validAgesSet.has(ageObj.id)) {
        validAgesSet.add(ageObj.id);
        validAges.push(ageObj.id);
      }
    }
  }

  if (Array.isArray(levels)) {
    for (const rawLvl of levels) {
      const lvlId = String(rawLvl || '').trim();
      if (!lvlId) continue;
      const lvlObj = levelMap.get(lvlId);
      if (!lvlObj) {
        unmatchedItems.push(`برنامج القرآن والتأسيس (${lvlId}) غير موجود في جدول البرامج المعتمدة.`);
      } else if (lvlObj.is_active === false) {
        unmatchedItems.push(`برنامج القرآن والتأسيس (${lvlObj.name}) غير مفعّل حالياً.`);
      } else if (!validLevelsSet.has(lvlObj.id)) {
        validLevelsSet.add(lvlObj.id);
        validLevels.push(lvlObj.id);
      }
    }
  }

  if (Array.isArray(quranOfferings) && quranOfferings.length > 0) {
    quranOfferings.forEach((pair, idx) => {
      const pairNum = idx + 1;
      if (!pair || typeof pair !== 'object') {
        unmatchedItems.push(`تخصص القرآن رقم (${pairNum}): بنية الزوج غير صالحة.`);
        return;
      }
      const ageId = String(pair.ageGroupId || pair.age_group_id || '').trim();
      const lvlId = String(pair.levelId || pair.level_id || '').trim();
      if (!ageId || !lvlId) {
        unmatchedItems.push(`تخصص القرآن رقم (${pairNum}): يجب تحديد الفئة العمرية والبرنامج معاً.`);
        return;
      }
      const ageObj = ageMap.get(ageId);
      if (!ageObj) {
        unmatchedItems.push(`تخصص القرآن رقم (${pairNum}): الفئة العمرية (${ageId}) غير موجودة في الجداول المرجعية.`);
        return;
      }
      if (ageObj.is_active === false) {
        unmatchedItems.push(`تخصص القرآن رقم (${pairNum}): الفئة العمرية (${ageObj.name}) غير مفعّلة حالياً.`);
        return;
      }
      const lvlObj = levelMap.get(lvlId);
      if (!lvlObj) {
        unmatchedItems.push(`تخصص القرآن رقم (${pairNum}): البرنامج (${lvlId}) غير موجود في الجداول المرجعية.`);
        return;
      }
      if (lvlObj.is_active === false) {
        unmatchedItems.push(`تخصص القرآن رقم (${pairNum}): البرنامج (${lvlObj.name}) غير مفعّل حالياً.`);
        return;
      }

      const pairKey = `${ageObj.id}|${lvlObj.id}`;
      if (!seenPairs.has(pairKey)) {
        seenPairs.add(pairKey);
        validOfferings.push({ ageGroupId: ageObj.id, levelId: lvlObj.id });
      }
      if (!validAgesSet.has(ageObj.id)) {
        validAgesSet.add(ageObj.id);
        validAges.push(ageObj.id);
      }
      if (!validLevelsSet.has(lvlObj.id)) {
        validLevelsSet.add(lvlObj.id);
        validLevels.push(lvlObj.id);
      }
    });
  } else if (validAges.length > 0 && validLevels.length > 0) {
    for (const ageId of validAges) {
      for (const lvlId of validLevels) {
        const pairKey = `${ageId}|${lvlId}`;
        if (!seenPairs.has(pairKey)) {
          seenPairs.add(pairKey);
          validOfferings.push({ ageGroupId: ageId, levelId: lvlId });
        }
      }
    }
  }

  if ((validAges.length === 0 || validLevels.length === 0 || validOfferings.length === 0) && unmatchedItems.length === 0) {
    unmatchedItems.push('يجب اختيار فئة عمرية صالحة واحدة وبرنامج قرآني أو تأسيسي صالح واحد على الأقل.');
  }

  return {
    isValid: unmatchedItems.length === 0 && validOfferings.length > 0,
    ageGroups: validAges,
    levels: validLevels,
    quranOfferings: validOfferings,
    unmatchedItems,
  };
}

/**
 * Formats subject card title and subtitle for Parent TutorSelector so Arabic-taught
 * and English-taught subjects are always unmistakably distinct.
 */
export function formatParentSubjectCardDisplay(
  subj: { id: string; name: string; englishName?: string },
  curriculumType?: string
): { title: string; subtitle: string } {
  const id = String(subj?.id || '').trim();
  const isLangCurr = curriculumType === 'languages_experimental';

  switch (id) {
    case 'math':
      return {
        title: isLangCurr ? 'الرياضيات (بالعربية)' : 'الرياضيات',
        subtitle: 'تدريس باللغة العربية',
      };
    case 'math_en':
      return {
        title: 'Math — الرياضيات بالإنجليزية',
        subtitle: 'تدريس باللغة الإنجليزية',
      };
    case 'science':
      return {
        title: isLangCurr ? 'العلوم (بالعربية)' : 'العلوم',
        subtitle: 'تدريس باللغة العربية',
      };
    case 'science_en':
      return {
        title: 'Science — العلوم بالإنجليزية',
        subtitle: 'تدريس باللغة الإنجليزية',
      };
    case 'physics':
      return {
        title: isLangCurr ? 'الفيزياء (بالعربية)' : 'الفيزياء',
        subtitle: 'تدريس باللغة العربية',
      };
    case 'physics_en':
      return {
        title: 'Physics — الفيزياء بالإنجليزية',
        subtitle: 'تدريس باللغة الإنجليزية',
      };
    case 'chemistry':
      return {
        title: isLangCurr ? 'الكيمياء (بالعربية)' : 'الكيمياء',
        subtitle: 'تدريس باللغة العربية',
      };
    case 'chemistry_en':
      return {
        title: 'Chemistry — الكيمياء بالإنجليزية',
        subtitle: 'تدريس باللغة الإنجليزية',
      };
    case 'biology':
      return {
        title: isLangCurr ? 'الأحياء (بالعربية)' : 'الأحياء',
        subtitle: 'تدريس باللغة العربية',
      };
    case 'biology_en':
      return {
        title: 'Biology — الأحياء بالإنجليزية',
        subtitle: 'تدريس باللغة الإنجليزية',
      };
    case 'arabic':
      return {
        title: 'اللغة العربية',
        subtitle: 'تأسيس وقواعد ونصوص',
      };
    case 'english':
      return {
        title: 'اللغة الإنجليزية',
        subtitle: 'English',
      };
    case 'social':
      return {
        title: 'الدراسات الاجتماعية',
        subtitle: 'تاريخ وجغرافيا',
      };
    default:
      return {
        title: subj.name,
        subtitle: subj.englishName || '',
      };
  }
}

/**
 * Returns the canonical supported curricula, stages, and grades for a given subjectId,
 * backed by active school_course_options when loaded from the database and falling back
 * to the platform's canonical pedagogical rules (never a blind Cartesian product).
 */
export function getSupportedCatalogForSubject(
  subjectId: string,
  liveCourseOptions?: Array<{
    grade_id: string;
    subject_id: string;
    curriculum_id: string;
    is_active?: boolean;
  }>,
  allGrades?: Array<{ id: string; stageId: string }>
): {
  defaultCurriculum: 'national_arabic' | 'languages_experimental';
  allowedCurricula: Array<'national_arabic' | 'languages_experimental'>;
  getAllowedStages: (curriculumId: string) => Array<'elementary' | 'preparatory' | 'secondary'>;
  getAllowedGrades: (curriculumId: string, stageId: string) => string[];
} {
  const cleanSubj = String(subjectId || '').trim();
  const isEnglishStem = ['math_en', 'science_en', 'physics_en', 'chemistry_en', 'biology_en'].includes(cleanSubj);
  const isArabicStem = ['math', 'science', 'physics', 'chemistry', 'biology'].includes(cleanSubj);
  const isSecondaryScience = [
    'physics',
    'chemistry',
    'biology',
    'physics_en',
    'chemistry_en',
    'biology_en',
  ].includes(cleanSubj);
  const isGeneralScience = ['science', 'science_en'].includes(cleanSubj);
  const isUpperElemSubject = ['science', 'science_en', 'social'].includes(cleanSubj);

  const canonicalCurricula: Array<'national_arabic' | 'languages_experimental'> = isEnglishStem
    ? ['languages_experimental']
    : isArabicStem
    ? ['national_arabic']
    : ['national_arabic', 'languages_experimental'];

  const defaultCurriculum: 'national_arabic' | 'languages_experimental' = isEnglishStem
    ? 'languages_experimental'
    : 'national_arabic';

  const canonicalStages: Array<'elementary' | 'preparatory' | 'secondary'> = isSecondaryScience
    ? ['secondary']
    : isGeneralScience
    ? ['elementary', 'preparatory']
    : ['elementary', 'preparatory', 'secondary'];

  const getCanonicalGradesForStage = (stageId: string): string[] => {
    if (stageId === 'elementary') {
      return isUpperElemSubject
        ? ['elem_4', 'elem_5', 'elem_6']
        : ['elem_1', 'elem_2', 'elem_3', 'elem_4', 'elem_5', 'elem_6'];
    }
    if (stageId === 'preparatory') {
      return ['prep_1', 'prep_2', 'prep_3'];
    }
    if (stageId === 'secondary') {
      return ['sec_1', 'sec_2', 'sec_3'];
    }
    return [];
  };

  const activeSubjectOpts = Array.isArray(liveCourseOptions)
    ? liveCourseOptions.filter((o) => o.subject_id === cleanSubj && o.is_active !== false)
    : [];

  const gradeToStageMap = new Map<string, string>();
  if (Array.isArray(allGrades)) {
    allGrades.forEach((g) => gradeToStageMap.set(g.id, g.stageId));
  }
  ['elem_1', 'elem_2', 'elem_3', 'elem_4', 'elem_5', 'elem_6'].forEach((id) => {
    if (!gradeToStageMap.has(id)) gradeToStageMap.set(id, 'elementary');
  });
  ['prep_1', 'prep_2', 'prep_3'].forEach((id) => {
    if (!gradeToStageMap.has(id)) gradeToStageMap.set(id, 'preparatory');
  });
  ['sec_1', 'sec_2', 'sec_3'].forEach((id) => {
    if (!gradeToStageMap.has(id)) gradeToStageMap.set(id, 'secondary');
  });

  // For curricula: prefer canonical curricula, plus any active DB curriculum for shared subjects
  const dbCurricula = Array.from(
    new Set(
      activeSubjectOpts
        .map((o) => o.curriculum_id)
        .filter(
          (c): c is 'national_arabic' | 'languages_experimental' =>
            c === 'national_arabic' || c === 'languages_experimental'
        )
    )
  );

  // Keep strict separation between Arabic STEM ('math', 'physics', etc.) and English STEM ('math_en', 'physics_en', etc.)
  const allowedCurricula =
    isEnglishStem || isArabicStem
      ? canonicalCurricula
      : dbCurricula.length > 0
      ? dbCurricula
      : canonicalCurricula;

  const getAllowedStages = (
    curriculumId: string
  ): Array<'elementary' | 'preparatory' | 'secondary'> => {
    const currOpts = activeSubjectOpts.filter((o) => o.curriculum_id === curriculumId);
    if (currOpts.length === 0) {
      return canonicalStages;
    }
    const dbStages = new Set(
      currOpts
        .map((o) => gradeToStageMap.get(o.grade_id))
        .filter(
          (s): s is 'elementary' | 'preparatory' | 'secondary' =>
            s === 'elementary' || s === 'preparatory' || s === 'secondary'
        )
    );
    // Combine with canonicalStages if DB is missing rows (e.g. before migration 016 is run),
    // or use dbStages if all canonical stages are covered
    const ordered: Array<'elementary' | 'preparatory' | 'secondary'> = [
      'elementary',
      'preparatory',
      'secondary',
    ];
    const filtered = ordered.filter((s) => dbStages.has(s) || canonicalStages.includes(s));
    return filtered.length > 0 ? filtered : canonicalStages;
  };

  const getAllowedGrades = (curriculumId: string, stageId: string): string[] => {
    const stageCurrOpts = activeSubjectOpts.filter(
      (o) => o.curriculum_id === curriculumId && gradeToStageMap.get(o.grade_id) === stageId
    );
    if (stageCurrOpts.length > 0) {
      const dbGradeSet = new Set(stageCurrOpts.map((o) => o.grade_id));
      const canonicalForStage = getCanonicalGradesForStage(stageId);
      const merged = canonicalForStage.filter((g) => dbGradeSet.has(g));
      if (merged.length > 0) {
        return merged;
      }
    }
    return getCanonicalGradesForStage(stageId);
  };

  return {
    defaultCurriculum,
    allowedCurricula,
    getAllowedStages,
    getAllowedGrades,
  };
}

export interface TutorApplicationMissingFieldItem {
  key: string;
  label: string;
  elementId: string;
}

export interface TutorApplicationCompletenessResult {
  completedCount: number;
  totalCount: number;
  progressLabelAr: string;
  isComplete: boolean;
  missingFields: TutorApplicationMissingFieldItem[];
}

/**
 * Evaluates a tutor application (either TutorRegistrationView form state or Admin TutorApplicationRecord)
 * against the existing validation rules without adding any new required fields.
 * Returns the 9-point completion count ("أكملت ٦ من ٩") and the list of missing required fields in Arabic.
 */
export function evaluateTutorApplicationCompleteness(input: {
  fullName?: string | null;
  phone?: string | null;
  countryCode?: string | null;
  whatsappPhone?: string | null;
  track?: 'school' | 'quran' | string | null;
  schoolSpecializations?: Array<{
    id?: string;
    subjectId?: string;
    stageId?: string;
    curriculumType?: string;
    gradeIds?: string[];
  }> | null;
  schoolCourseOptionIds?: string[] | null;
  quranLevels?: string[] | null;
  quranAgeGroups?: string[] | null;
  academicDegree?: string | null;
  experienceYears?: string | null;
  hasOnlineExperience?: 'yes' | 'no' | '' | boolean | null;
  onlineExperienceDetails?: string | null;
  bioAndMethodology?: string | null;
  suggestedHourlyRate?: string | number | null;
  sessionDurationMinutes?: string | number | null;
  availableDays?: string[] | null;
  preferredTimes?: string[] | null;
  termsAccepted?: boolean | null;
  hasSpecializationValidationError?: boolean;
}): TutorApplicationCompletenessResult {
  const missingFields: TutorApplicationMissingFieldItem[] = [];
  let completedCount = 0;
  const totalCount = 9;

  // 1. الاسم الكامل (ثنائي أو ثلاثي على الأقل)
  const nameParts = String(input.fullName || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const isNameValid = nameParts.length >= 2 && nameParts.every((part) => part.length >= 2);
  if (isNameValid) {
    completedCount += 1;
  } else {
    missingFields.push({
      key: 'fullName',
      label: 'الاسم الكامل (ثنائي أو ثلاثي)',
      elementId: 'form-field-fullName',
    });
  }

  // 2. رقم واتساب للتواصل
  let isPhoneValid = false;
  if (input.phone !== undefined && input.phone !== null) {
    let digits = String(input.phone)
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
      .replace(/\D/g, '');
    const cc = String(input.countryCode || '+20').trim();
    if (cc === '+20' && digits.startsWith('20') && digits.length > 10) digits = digits.slice(2);
    if (cc === '+966' && digits.startsWith('966') && digits.length > 9) digits = digits.slice(3);
    if (cc === '+971' && digits.startsWith('971') && digits.length > 9) digits = digits.slice(3);
    if (cc === '+965' && digits.startsWith('965') && digits.length > 8) digits = digits.slice(3);
    if (cc === '+974' && digits.startsWith('974') && digits.length > 8) digits = digits.slice(3);
    if ((cc === '+20' || cc === '+966' || cc === '+971') && digits.startsWith('0')) {
      digits = digits.slice(1);
    }
    if (cc === '+20') isPhoneValid = /^1[0125]\d{8}$/.test(digits);
    else if (cc === '+966' || cc === '+971') isPhoneValid = /^5\d{8}$/.test(digits);
    else if (cc === '+965' || cc === '+974') isPhoneValid = /^\d{8}$/.test(digits);
    else isPhoneValid = digits.length >= 8;
  } else if (input.whatsappPhone) {
    const rawDigits = String(input.whatsappPhone).replace(/\D/g, '');
    isPhoneValid = rawDigits.length >= 9;
  }

  if (isPhoneValid) {
    completedCount += 1;
  } else {
    missingFields.push({
      key: 'phone',
      label: 'رقم واتساب للتواصل',
      elementId: 'form-field-phone',
    });
  }

  // 3. المواد والتخصصات التدريسية
  const track = input.track === 'quran' ? 'quran' : 'school';
  if (track === 'school') {
    const specs = Array.isArray(input.schoolSpecializations) ? input.schoolSpecializations : [];
    const hasValidSpecsArray =
      specs.length > 0 &&
      specs.every(
        (s) =>
          s &&
          Boolean(String(s.subjectId || '').trim()) &&
          Boolean(String(s.stageId || '').trim()) &&
          Boolean(String(s.curriculumType || '').trim()) &&
          Array.isArray(s.gradeIds) &&
          s.gradeIds.length > 0
      );
    const hasFallbackCourseOptions =
      specs.length === 0 &&
      Array.isArray(input.schoolCourseOptionIds) &&
      input.schoolCourseOptionIds.length > 0;

    const isSchoolSpecValid =
      (hasValidSpecsArray || hasFallbackCourseOptions) && !input.hasSpecializationValidationError;

    if (isSchoolSpecValid) {
      completedCount += 1;
    } else {
      missingFields.push({
        key: 'schoolSpecializations',
        label: 'المواد والصفوف الدراسية التي تتقنها',
        elementId: 'form-field-schoolSpecializations',
      });
    }
  } else {
    const hasLevels = Array.isArray(input.quranLevels) && input.quranLevels.length > 0;
    const hasAges = Array.isArray(input.quranAgeGroups) && input.quranAgeGroups.length > 0;
    if (hasLevels && hasAges && !input.hasSpecializationValidationError) {
      completedCount += 1;
    } else {
      if (!hasLevels) {
        missingFields.push({
          key: 'quranLevels',
          label: 'برامج القرآن والتأسيس المتقنة',
          elementId: 'form-field-quranLevels',
        });
      }
      if (!hasAges) {
        missingFields.push({
          key: 'quranAgeGroups',
          label: 'الفئات العمرية المناسبة للتدريس',
          elementId: 'form-field-quranAgeGroups',
        });
      }
      if (hasLevels && hasAges && input.hasSpecializationValidationError) {
        missingFields.push({
          key: 'quranLevels',
          label: 'برامج القرآن والتأسيس المتقنة',
          elementId: 'form-field-quranLevels',
        });
      }
    }
  }

  // 4. المؤهل الأكاديمي والجامعة
  const isAcademicValid = String(input.academicDegree || '').trim().length >= 4;
  if (isAcademicValid) {
    completedCount += 1;
  } else {
    missingFields.push({
      key: 'academicDegree',
      label: 'المؤهل الأكاديمي والتخصص والجامعة',
      elementId: 'form-field-academicDegree',
    });
  }

  // 5. سنوات الخبرة التدريسية
  const isExperienceValid = String(input.experienceYears || '').trim().length > 0;
  if (isExperienceValid) {
    completedCount += 1;
  } else {
    missingFields.push({
      key: 'experienceYears',
      label: 'سنوات الخبرة التدريسية',
      elementId: 'form-field-experienceYears',
    });
  }

  // 6. خبرة وأدوات التدريس أونلاين
  const hasOnline =
    input.hasOnlineExperience === 'yes' || input.hasOnlineExperience === true
      ? 'yes'
      : input.hasOnlineExperience === 'no' || input.hasOnlineExperience === false
      ? 'no'
      : '';
  const isOnlineValid =
    hasOnline === 'no' ||
    (hasOnline === 'yes' && String(input.onlineExperienceDetails || '').trim().length > 0);
  if (isOnlineValid) {
    completedCount += 1;
  } else {
    missingFields.push({
      key: 'onlineExperienceDetails',
      label: 'المنصات والأدوات المستخدمة في التدريس أونلاين',
      elementId:
        hasOnline === 'yes'
          ? 'form-field-onlineExperienceDetails'
          : 'form-field-hasOnlineExperience',
    });
  }

  // 7. نبذة عن الخبرة وأسلوب الشرح (١٥ حرفاً على الأقل)
  const isBioValid = String(input.bioAndMethodology || '').trim().length >= 15;
  if (isBioValid) {
    completedCount += 1;
  } else {
    missingFields.push({
      key: 'bioAndMethodology',
      label: 'نبذة عن الخبرة وأسلوب الشرح (١٥ حرفاً على الأقل)',
      elementId: 'form-field-bioAndMethodology',
    });
  }

  // 8. التسعير والتفرغ (سعر الحصة + مدة الحصة + أيام التفرغ + الفترات المفضلة)
  const rawRate = String(input.suggestedHourlyRate ?? '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .trim();
  const rateNum = Number(rawRate);
  const isRateValid = rawRate !== '' && !isNaN(rateNum) && rateNum > 0 && rateNum <= 100000;
  const rawDur = String(input.sessionDurationMinutes ?? '50')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .trim();
  const durNum = Number(rawDur);
  const isDurationValid = Number.isInteger(durNum) && durNum >= 15 && durNum <= 180;
  const isDaysValid = Array.isArray(input.availableDays) && input.availableDays.length > 0;
  const isTimesValid = Array.isArray(input.preferredTimes) && input.preferredTimes.length > 0;

  if (isRateValid && isDurationValid && isDaysValid && isTimesValid) {
    completedCount += 1;
  } else {
    if (!isRateValid) {
      missingFields.push({
        key: 'suggestedHourlyRate',
        label: 'سعر الحصة المقترح',
        elementId: 'form-field-suggestedHourlyRate',
      });
    }
    if (!isDurationValid) {
      missingFields.push({
        key: 'sessionDurationMinutes',
        label: 'مدة الحصة الأساسية',
        elementId: 'form-field-suggestedHourlyRate',
      });
    }
    if (!isDaysValid) {
      missingFields.push({
        key: 'availableDays',
        label: 'أيام التفرغ المتاحة أسبوعياً',
        elementId: 'form-field-availableDays',
      });
    }
    if (!isTimesValid) {
      missingFields.push({
        key: 'preferredTimes',
        label: 'الفترات المفضلة لتقديم الحصص',
        elementId: 'form-field-preferredTimes',
      });
    }
  }

  // 9. الموافقة على سياسة التعاون
  const isTermsValid = input.termsAccepted === true;
  if (isTermsValid) {
    completedCount += 1;
  } else {
    missingFields.push({
      key: 'terms',
      label: 'الموافقة على سياسة التعاون مع شاطر',
      elementId: 'form-field-terms',
    });
  }

  return {
    completedCount,
    totalCount,
    progressLabelAr: `أكملت ${toArabicDigits(completedCount)} من ${toArabicDigits(totalCount)}`,
    isComplete: completedCount === totalCount && missingFields.length === 0,
    missingFields,
  };
}




/**
 * Tutor profile «بيدرّس إيه»: one row per program/subject built from the tutor's
 * approved offerings (works even when tutor_subjects_taught_summary is empty).
 * Quran: grouped by program with its age groups. School: grouped by subject with grades and curricula.
 */
export function buildTutorTeachingGroups(tutor: Tutor): Array<{ title: string; detail: string }> {
  const groups: Array<{ title: string; detail: string; order: number }> = [];
  const quran = (tutor.offerings || []).filter((o): o is QuranOffering => o.track === 'quran');
  const byLevel = new Map<string, Set<string>>();
  for (const o of quran) {
    if (!CANONICAL_QURAN_LEVELS[o.levelId]) continue;
    const set = byLevel.get(o.levelId) || new Set<string>();
    const ag = CANONICAL_QURAN_AGE_GROUPS[o.ageGroupId];
    if (ag) set.add(`${ag.name} (${ag.ageRange})`);
    byLevel.set(o.levelId, set);
  }
  byLevel.forEach((ages, levelId) => {
    const level = CANONICAL_QURAN_LEVELS[levelId];
    groups.push({ title: level.name, detail: Array.from(ages).join('، '), order: level.displayOrder });
  });

  const school = (tutor.offerings || []).filter((o): o is SchoolOffering => o.track === 'school');
  const bySubject = new Map<string, { grades: Set<string>; curricula: Set<string> }>();
  for (const o of school) {
    const subject = SUBJECT_ARABIC_NAMES[o.subjectId];
    if (!subject) continue;
    const entry = bySubject.get(subject) || { grades: new Set<string>(), curricula: new Set<string>() };
    if (GRADE_ARABIC_NAMES[o.gradeId]) entry.grades.add(GRADE_ARABIC_NAMES[o.gradeId]);
    if (CURRICULUM_ARABIC_NAMES[o.curriculumType]) entry.curricula.add(CURRICULUM_ARABIC_NAMES[o.curriculumType]);
    bySubject.set(subject, entry);
  }
  bySubject.forEach((entry, subject) => {
    const parts = [Array.from(entry.grades).join('، '), Array.from(entry.curricula).join('، ')].filter(Boolean);
    groups.push({ title: subject, detail: parts.join(' · '), order: 100 });
  });

  return groups.sort((a, b) => a.order - b.order).map(({ title, detail }) => ({ title, detail }));
}
