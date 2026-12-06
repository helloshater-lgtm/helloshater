/**
 * Trial request without an account (migration 032).
 * The parent sends name + WhatsApp + child info (+ optionally one of the tutor's
 * open times, held for 24h). The team confirms on WhatsApp.
 */
import { supabase } from '../lib/supabase';
import { getSavedAttributionForPayload } from './parentLeadService';

export interface TrialRequestInput {
  tutorId: string;
  slotId?: string | null;
  track: 'school' | 'quran';
  guardianName: string;
  countryCode: string;
  phone: string;
  childAge?: string;
  quranLevelId?: string | null;
  quranAgeGroupId?: string | null;
  consent: boolean;
  details: Record<string, string | undefined>;
}

export interface TrialRequestResult {
  referenceCode: string;
  alreadyExists: boolean;
  heldUntil: string | null;
  slotStartsAt: string | null;
  confirmed?: boolean;
}

export class TrialRequestError extends Error {
  isSlotUnavailable: boolean;
  isNetwork: boolean;
  constructor(message: string, opts: { isSlotUnavailable?: boolean; isNetwork?: boolean } = {}) {
    super(message);
    this.isSlotUnavailable = Boolean(opts.isSlotUnavailable);
    this.isNetwork = Boolean(opts.isNetwork);
  }
}

const hasArabic = (t: string) => /[؀-ۿ]/.test(t);

/** Drops empty values so the server whitelist only sees real answers. */
export function cleanDetails(d: Record<string, string | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(d)) {
    const t = String(v ?? '').trim();
    if (t) out[k] = t.slice(0, 300);
  }
  return out;
}

export const TrialRequestService = {
  async submit(input: TrialRequestInput): Promise<TrialRequestResult> {
    const a = getSavedAttributionForPayload();
    const p_payload = {
      tutorId: input.tutorId,
      slotId: input.slotId || null,
      track: input.track,
      guardianName: input.guardianName.trim(),
      countryCode: input.countryCode.trim() || '+20',
      phone: input.phone.trim(),
      childAge: input.childAge?.trim() || null,
      consent: input.consent,
      quranLevelId: input.quranLevelId || null,
      quranAgeGroupId: input.quranAgeGroupId || null,
      leadFormat: 'private',
      details: cleanDetails(input.details),
      utmSource: a.utmSource,
      utmMedium: a.utmMedium,
      utmCampaign: a.utmCampaign,
      utmContent: a.utmContent,
      utmTerm: a.utmTerm,
      gclid: a.gclid,
      fbclid: a.fbclid,
      landingPage: a.landingPage,
      referrer: a.referrer,
    };
    let data: any;
    try {
      const res = await supabase.rpc('submit_trial_request', { p_payload });
      if (res.error) {
        const msg = (res.error.message || '').trim();
        if (msg.includes('TRIAL_SLOT_UNAVAILABLE')) {
          throw new TrialRequestError('الموعد ده لسه حد طالبه أو مبقاش متاح. اختار موعد تاني.', { isSlotUnavailable: true });
        }
        if (hasArabic(msg)) throw new TrialRequestError(msg);
        throw new TrialRequestError('حصلت مشكلة في الاتصال. جرّب تاني أو كلّمنا على واتساب.', { isNetwork: true });
      }
      data = res.data;
    } catch (e) {
      if (e instanceof TrialRequestError) throw e;
      throw new TrialRequestError('حصلت مشكلة في الاتصال. جرّب تاني أو كلّمنا على واتساب.', { isNetwork: true });
    }
    const code = String(data?.referenceCode || '').trim();
    if (!code) throw new TrialRequestError('حصلت مشكلة في الاتصال. جرّب تاني أو كلّمنا على واتساب.', { isNetwork: true });
    return {
      referenceCode: code,
      alreadyExists: Boolean(data?.alreadyExists),
      heldUntil: data?.heldUntil || null,
      slotStartsAt: data?.slotStartsAt || null,
      confirmed: Boolean(data?.confirmed),
    };
  },
};
