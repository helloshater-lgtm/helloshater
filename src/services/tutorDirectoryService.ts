import { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { DirectoryData, normalizeDirectory } from '../utils/tutorDirectory';
import { isMissingRpcError } from './parentDashboardService';

let testClient: SupabaseClient | null = null;
export const __setDirectorySupabaseForTests = (c: SupabaseClient | null) => {
  testClient = c;
};

export const TutorDirectoryService = {
  /** One call for the whole public directory. Returns null before migration 025. */
  async getDirectory(): Promise<DirectoryData | null> {
    const { data, error } = await (testClient || supabase).rpc('get_public_tutor_directory');
    if (error) {
      if (isMissingRpcError(error)) return null;
      throw new Error('تعذر تحميل المعلمين حاليًا. حاول تاني.');
    }
    return normalizeDirectory(data);
  },
};

export interface TutorWithoutSlots {
  tutorId: string;
  name: string;
  honorific: string;
  whatsapp: string | null;
  lastSlotAt: string | null;
}

/** Admin: published tutors with no open trial slot (migration 026). null before it is applied. */
export async function getTutorsWithoutTrialSlots(): Promise<TutorWithoutSlots[] | null> {
  const { data, error } = await (testClient || supabase).rpc('admin_tutors_without_trial_slots');
  if (error) {
    if (isMissingRpcError(error)) return null;
    throw new Error('تعذر تحميل المعلمين اللي مالهمش مواعيد.');
  }
  return (Array.isArray(data) ? data : []).map((x: any) => ({
    tutorId: String(x.tutorId),
    name: String(x.name ?? ''),
    honorific: String(x.honorific ?? ''),
    whatsapp: x.whatsapp ? String(x.whatsapp) : null,
    lastSlotAt: x.lastSlotAt ? String(x.lastSlotAt) : null,
  }));
}

export interface SectionCount { id: string; name: string; published: number; pending: number }
export interface SectionReadiness { subjects: SectionCount[]; stages: SectionCount[]; quran: { published: number; pending: number } }

/** Published tutors per subject / stage / Quran (migration 029). null when not applied yet. */
export async function getSectionReadiness(): Promise<SectionReadiness | null> {
  const { data, error } = await (testClient || supabase).rpc('admin_section_readiness');
  if (error) {
    if (isMissingRpcError(error)) return null;
    throw new Error('تعذر تحميل جاهزية الأقسام.');
  }
  const row = (x: any): SectionCount => ({
    id: String(x?.id ?? ''),
    name: String(x?.name ?? ''),
    published: Number(x?.published) || 0,
    pending: Number(x?.pending) || 0,
  });
  return {
    subjects: (Array.isArray(data?.subjects) ? data.subjects : []).map(row),
    stages: (Array.isArray(data?.stages) ? data.stages : []).map(row),
    quran: { published: Number(data?.quran?.published) || 0, pending: Number(data?.quran?.pending) || 0 },
  };
}
