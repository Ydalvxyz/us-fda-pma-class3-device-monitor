# US FDA PMA Class III Medical Device Monitor

Structured feed of **US FDA Premarket Approval (PMA)** decisions for **Class III high-risk medical devices** (original approvals and PMA supplements) sourced directly from the official openFDA API (`api.fda.gov/device/pma.json`).

## Who Uses This
- **MedTech Regulatory Affairs & QA teams**: track competitor Class III approvals, 180-day/panel-track supplements, and calculated FDA review durations (`reviewDays`).
- **Healthcare VC / PE & Equity Analysts**: monitor flagship device clearances across Cardiovascular (`CV`), Orthopedic (`OR`), Neurology (`NE`), Ophthalmic (`OP`), and Diagnostics (`CH`, `MI`).
- **Hospital Value Analysis Committees & CROs**: receive clean JSON/CSV feeds on new Class III indications, design changes, and approval order statements.

## Key Output Fields
- `pmaNumber`, `supplementNumber`, `recordType` (`original` or `supplement`)
- `applicant`, `applicantAddress`, `applicantCity`, `applicantState`, `applicantZip`
- `tradeName`, `genericName`, `productCode`, `deviceClass`
- `advisoryCommitteeCode`, `advisoryCommitteeName`
- `supplementType`, `supplementReason`, `expeditedReview`
- `decisionCode`, `dateReceived`, `decisionDate`, `reviewDays`
- `approvalOrderStatement`, `feiNumbers`, `registrationNumbers`, `sourceUrl`

## Pay-Per-Event Pricing
- `run-start`: **$0.01** per run
- `pma-decision-extracted`: **$0.005** per emitted PMA decision
