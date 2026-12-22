export type PmaRecordType = "original" | "supplement";

export interface ActorInput {
  recordTypes?: PmaRecordType[];
  advisoryCommittees?: string[];
  decisionCodes?: string[];
  states?: string[];
  keywords?: string[];
  sinceDate?: string;
  maxItems?: number;
}

export interface PmaDecisionRecord {
  recordId: string;
  source: string;
  pmaNumber: string;
  supplementNumber: string | null;
  recordType: PmaRecordType;
  applicant: string;
  applicantAddress: string | null;
  applicantCity: string | null;
  applicantState: string | null;
  applicantZip: string | null;
  tradeName: string | null;
  genericName: string | null;
  productCode: string | null;
  deviceClass: string | null;
  advisoryCommitteeCode: string | null;
  advisoryCommitteeName: string | null;
  supplementType: string | null;
  supplementReason: string | null;
  expeditedReview: boolean | null;
  decisionCode: string;
  dateReceived: string | null;
  decisionDate: string;
  reviewDays: number | null;
  docketNumber: string | null;
  approvalOrderStatement: string | null;
  feiNumbers: string[];
  registrationNumbers: string[];
  sourceUrl: string;
  scrapedAt: string;
}
