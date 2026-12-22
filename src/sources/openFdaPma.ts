import type { PmaDecisionRecord, PmaRecordType } from "../types.js";
import { cleanText, computeReviewDays, fetchJsonWithRetry, normalizeIsoDate } from "../utils.js";

export interface RawOpenFdaPma {
  pma_number?: string;
  supplement_number?: string;
  applicant?: string;
  street_1?: string;
  street_2?: string;
  city?: string;
  state?: string;
  zip?: string;
  zip_ext?: string;
  generic_name?: string;
  trade_name?: string;
  product_code?: string;
  advisory_committee?: string;
  advisory_committee_description?: string;
  supplement_type?: string;
  supplement_reason?: string;
  expedited_review_flag?: string;
  date_received?: string;
  decision_date?: string;
  docket_number?: string;
  decision_code?: string;
  ao_statement?: string;
  openfda?: {
    registration_number?: string[];
    fei_number?: string[];
    device_name?: string;
    device_class?: string;
  };
}

interface OpenFdaResponse {
  meta?: { results?: { total?: number; skip?: number; limit?: number } };
  results?: RawOpenFdaPma[];
}

export function normalizePmaRecord(raw: RawOpenFdaPma, scrapedAt: string): PmaDecisionRecord | null {
  const pmaNumber = cleanText(raw.pma_number);
  const applicant = cleanText(raw.applicant);
  const decisionDate = normalizeIsoDate(raw.decision_date);
  const decisionCode = cleanText(raw.decision_code) ?? "UNKNOWN";

  if (!pmaNumber || !applicant || !decisionDate) return null;

  const supplementNumber = cleanText(raw.supplement_number);
  const recordType: PmaRecordType = supplementNumber ? "supplement" : "original";
  const dateReceived = normalizeIsoDate(raw.date_received);
  const reviewDays = computeReviewDays(dateReceived, decisionDate);

  const streetParts = [cleanText(raw.street_1), cleanText(raw.street_2)].filter(Boolean);
  const applicantAddress = streetParts.length > 0 ? streetParts.join(", ") : null;

  const zipBase = cleanText(raw.zip);
  const zipExt = cleanText(raw.zip_ext);
  const applicantZip = zipBase ? (zipExt ? `${zipBase}-${zipExt}` : zipBase) : null;

  const expeditedRaw = cleanText(raw.expedited_review_flag)?.toUpperCase();
  const expeditedReview = expeditedRaw === "Y" ? true : expeditedRaw === "N" ? false : null;

  const recordId = supplementNumber ? `${pmaNumber}-${supplementNumber}` : pmaNumber;
  const fdaLookupId = supplementNumber ? `${pmaNumber}${supplementNumber}` : pmaNumber;
  const sourceUrl = `https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpma/pma.cfm?id=${encodeURIComponent(fdaLookupId)}`;

  const feiNumbers = Array.isArray(raw.openfda?.fei_number)
    ? raw.openfda.fei_number.map((x) => cleanText(x)).filter((x): x is string => Boolean(x))
    : [];
  const registrationNumbers = Array.isArray(raw.openfda?.registration_number)
    ? raw.openfda.registration_number.map((x) => cleanText(x)).filter((x): x is string => Boolean(x))
    : [];

  return {
    recordId,
    source: "openfda-device-pma",
    pmaNumber,
    supplementNumber,
    recordType,
    applicant,
    applicantAddress,
    applicantCity: cleanText(raw.city),
    applicantState: cleanText(raw.state)?.toUpperCase() ?? null,
    applicantZip,
    tradeName: cleanText(raw.trade_name),
    genericName: cleanText(raw.generic_name) ?? cleanText(raw.openfda?.device_name),
    productCode: cleanText(raw.product_code),
    deviceClass: cleanText(raw.openfda?.device_class) ?? "3",
    advisoryCommitteeCode: cleanText(raw.advisory_committee)?.toUpperCase() ?? null,
    advisoryCommitteeName: cleanText(raw.advisory_committee_description),
    supplementType: cleanText(raw.supplement_type),
    supplementReason: cleanText(raw.supplement_reason),
    expeditedReview,
    decisionCode,
    dateReceived,
    decisionDate,
    reviewDays,
    docketNumber: cleanText(raw.docket_number),
    approvalOrderStatement: cleanText(raw.ao_statement),
    feiNumbers,
    registrationNumbers,
    sourceUrl,
    scrapedAt
  };
}

export async function fetchOpenFdaPmaDecisions(opts: {
  maxFetch: number;
  sinceDate?: string;
  scrapedAt: string;
}): Promise<PmaDecisionRecord[]> {
  const results: PmaDecisionRecord[] = [];
  const pageSize = 100;
  let skip = 0;

  const sinceIso = opts.sinceDate ? normalizeIsoDate(opts.sinceDate) : null;
  const searchQuery = sinceIso
    ? `decision_date:[${sinceIso.replace(/-/g, "")}+TO+20991231]`
    : null;

  while (results.length < opts.maxFetch && skip < 2000) {
    const limit = Math.min(pageSize, opts.maxFetch - results.length);
    const params = [
      `sort=decision_date:desc`,
      `limit=${limit}`,
      `skip=${skip}`
    ];
    if (searchQuery) params.unshift(`search=${searchQuery}`);
    const url = `https://api.fda.gov/device/pma.json?${params.join("&")}`;

    const data = await fetchJsonWithRetry<OpenFdaResponse>(url);
    const batch = data.results ?? [];
    if (batch.length === 0) break;

    for (const raw of batch) {
      const normalized = normalizePmaRecord(raw, opts.scrapedAt);
      if (normalized) results.push(normalized);
    }

    skip += batch.length;
    if (batch.length < limit) break;
  }

  return results;
}
