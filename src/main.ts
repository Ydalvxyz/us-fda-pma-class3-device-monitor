import { Actor, log } from "apify";
import { fetchOpenFdaPmaDecisions } from "./sources/openFdaPma.js";
import type { ActorInput, PmaDecisionRecord, PmaRecordType } from "./types.js";
import { matchesFilters, safeCharge } from "./utils.js";

const PUSH_BATCH_SIZE = 25;
const ALL_RECORD_TYPES: PmaRecordType[] = ["original", "supplement"];

await Actor.init();

try {
  const input = (await Actor.getInput<ActorInput>()) ?? {};
  const recordTypes: PmaRecordType[] =
    Array.isArray(input.recordTypes) && input.recordTypes.length > 0
      ? input.recordTypes.filter((t): t is PmaRecordType => ALL_RECORD_TYPES.includes(t))
      : ALL_RECORD_TYPES;

  const maxItems = Math.max(1, Math.min(1000, input.maxItems ?? 60));
  const advisoryCommittees = input.advisoryCommittees ?? [];
  const decisionCodes = input.decisionCodes ?? [];
  const states = input.states ?? [];
  const keywords = input.keywords ?? [];
  const sinceDate = input.sinceDate?.trim() || undefined;
  const scrapedAt = new Date().toISOString();

  log.info("Starting US FDA PMA Class III Medical Device Monitor", {
    recordTypes,
    advisoryCommittees,
    decisionCodes,
    states,
    keywords,
    sinceDate: sinceDate ?? null,
    maxItems
  });

  await safeCharge("run-start", 1);

  const hasClientSideFilters =
    recordTypes.length < ALL_RECORD_TYPES.length ||
    advisoryCommittees.length > 0 ||
    decisionCodes.length > 0 ||
    states.length > 0 ||
    keywords.length > 0;

  const fetchTarget = hasClientSideFilters ? Math.min(1000, maxItems * 5) : maxItems;
  const rawRecords = await fetchOpenFdaPmaDecisions({
    maxFetch: fetchTarget,
    sinceDate,
    scrapedAt
  });

  const seenIds = new Set<string>();
  const collected: PmaDecisionRecord[] = [];

  for (const rec of rawRecords) {
    if (collected.length >= maxItems) break;
    if (seenIds.has(rec.recordId)) continue;
    if (
      !matchesFilters(rec, {
        recordTypes,
        advisoryCommittees,
        decisionCodes,
        states,
        keywords,
        sinceDate
      })
    ) {
      continue;
    }
    seenIds.add(rec.recordId);
    collected.push(rec);
  }

  collected.sort((a, b) => b.decisionDate.localeCompare(a.decisionDate));

  if (collected.length > 0) {
    for (let i = 0; i < collected.length; i += PUSH_BATCH_SIZE) {
      await Actor.pushData(collected.slice(i, i + PUSH_BATCH_SIZE));
    }
    const charge = await safeCharge("pma-decision-extracted", collected.length);
    log.info("Pushed FDA PMA decisions to dataset", {
      totalEmitted: collected.length,
      chargedCount: charge.chargedCount
    });
  } else {
    log.warning("No FDA PMA decisions matched the configured filters.");
  }

  await Actor.setValue("RUN_SUMMARY", {
    actor: "us-fda-pma-class3-device-monitor",
    scrapedAt,
    totalFetched: rawRecords.length,
    totalEmitted: collected.length,
    originalCount: collected.filter((r) => r.recordType === "original").length,
    supplementCount: collected.filter((r) => r.recordType === "supplement").length,
    filters: {
      recordTypes,
      advisoryCommittees,
      decisionCodes,
      states,
      keywords,
      sinceDate: sinceDate ?? null,
      maxItems
    }
  });

  await Actor.exit();
} catch (err) {
  log.exception(err as Error, "Actor failed");
  await Actor.fail((err as Error).message);
}
