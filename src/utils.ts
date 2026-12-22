import { Actor, log } from "apify";
import type { PmaDecisionRecord, PmaRecordType } from "./types.js";

export function cleanText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.replace(/\s+/g, " ").trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function normalizeIsoDate(value: unknown): string | null {
  const s = cleanText(value);
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  const parsed = new Date(s);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

export function computeReviewDays(dateReceived: string | null, decisionDate: string | null): number | null {
  if (!dateReceived || !decisionDate) return null;
  const start = Date.parse(`${dateReceived}T00:00:00Z`);
  const end = Date.parse(`${decisionDate}T00:00:00Z`);
  if (Number.isNaN(start) || Number.isNaN(end)) return null;
  const diff = Math.round((end - start) / 86_400_000);
  return diff >= 0 ? diff : null;
}

export async function fetchJsonWithRetry<T>(url: string, retries = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": "OrbitGuardLabs-FDA-PMA-Monitor/0.1"
        },
        signal: AbortSignal.timeout(25_000)
      });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`HTTP ${res.status} for ${url}: ${body.slice(0, 200)}`);
      }
      return (await res.json()) as T;
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, attempt * 600));
      }
    }
  }
  throw lastError;
}

export interface FilterCriteria {
  recordTypes?: PmaRecordType[];
  advisoryCommittees?: string[];
  decisionCodes?: string[];
  states?: string[];
  keywords?: string[];
  sinceDate?: string;
}

export function matchesFilters(rec: PmaDecisionRecord, filters: FilterCriteria): boolean {
  if (filters.recordTypes && filters.recordTypes.length > 0) {
    if (!filters.recordTypes.includes(rec.recordType)) return false;
  }

  if (filters.advisoryCommittees && filters.advisoryCommittees.length > 0) {
    const allowed = new Set(filters.advisoryCommittees.map((c) => c.trim().toUpperCase()).filter(Boolean));
    if (allowed.size > 0 && (!rec.advisoryCommitteeCode || !allowed.has(rec.advisoryCommitteeCode.toUpperCase()))) {
      return false;
    }
  }

  if (filters.decisionCodes && filters.decisionCodes.length > 0) {
    const allowed = new Set(filters.decisionCodes.map((c) => c.trim().toUpperCase()).filter(Boolean));
    if (allowed.size > 0 && !allowed.has(rec.decisionCode.toUpperCase())) {
      return false;
    }
  }

  if (filters.states && filters.states.length > 0) {
    const allowed = new Set(filters.states.map((s) => s.trim().toUpperCase()).filter(Boolean));
    if (allowed.size > 0 && (!rec.applicantState || !allowed.has(rec.applicantState.toUpperCase()))) {
      return false;
    }
  }

  if (filters.sinceDate) {
    const sinceIso = normalizeIsoDate(filters.sinceDate);
    if (sinceIso && rec.decisionDate < sinceIso) return false;
  }

  if (filters.keywords && filters.keywords.length > 0) {
    const cleanKeywords = filters.keywords.map((k) => k.trim().toLowerCase()).filter(Boolean);
    if (cleanKeywords.length > 0) {
      const haystack = [
        rec.pmaNumber,
        rec.supplementNumber,
        rec.applicant,
        rec.tradeName,
        rec.genericName,
        rec.productCode,
        rec.advisoryCommitteeName,
        rec.supplementType,
        rec.supplementReason,
        rec.approvalOrderStatement
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!cleanKeywords.some((kw) => haystack.includes(kw))) return false;
    }
  }

  return true;
}

export async function safeCharge(eventName: string, count: number): Promise<{ chargedCount: number }> {
  try {
    const result = await Actor.charge({ eventName, count });
    return { chargedCount: result?.chargedCount ?? count };
  } catch (err) {
    log.debug(`Charge skipped or unavailable for event "${eventName}": ${err instanceof Error ? err.message : String(err)}`);
    return { chargedCount: 0 };
  }
}
