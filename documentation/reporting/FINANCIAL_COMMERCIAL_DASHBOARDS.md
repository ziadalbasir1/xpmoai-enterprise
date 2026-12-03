# XPMOAI financial and commercial dashboards

## Product rule

These are additive XPMOAI workspace pages. They reuse the existing XPMOAI identity, workspace shell, page authorization, project filters and reporting patterns. They do not replace the existing Portfolio Dashboard, Project Dashboard, Weekly Progress, Invoicing, Risk, Decision, Central Reporting or Supply Chain pages.

The current copied demo workbook has an `Invoices` sheet with invoice ID, project ID, invoice date, description, invoice amount, certified amount, paid amount, outstanding, status, mode and origin. It does not contain gross/net/tax breakdown, due dates, IPC deductions, retention, advance recovery, receipts/allocations, claims, variations, bank data or approved contract terms. Do not infer those values from P6 BAC, invoice amounts or paid status.

## Added workspace pages

| Page | Intended dashboard content | Required source records |
|---|---|---|
| Contract Controls | Original/revised value, approved variations, unapproved claims separately, terms, bonds, EOT, DLP, BOQ execution/certification | Contract, amendment, approved variation and BOQ records |
| IPC & Certification | Submitted/certified gross, deductions, net payable, tax and status | IPC certificates and approved deductions |
| Retention & Advances | IPC gross; retention deduction/limit/held/released/outstanding; advance paid/recovered/remaining; eligible release dates | Certified IPC, contract terms, retention and advance registers |
| Claims & Variations | Notice deadlines/submissions, claimed/assessed/approved amounts, EOT days, status, probability and expected dates | Claim/variation register with evidence, contract and project keys |
| Cash Flow & Receivables | AR ageing, receipt allocation, opening/closing cash, 13-week/monthly forecasts and funding gap | ERP invoices, receipts, allocations, reconciled bank balances and approved cash forecasts |
| Procurement & Payables | Orders, commitments, deliveries, accepted amounts, supplier invoices, accruals, payments and remaining commitments | ERP PO/payable exports and approved Supply Chain records |
| Bank & Guarantees | Cash/restricted cash, facilities, utilization, guarantee face value/collateral, expiry/release and financing cost | Reconciled bank, facility and guarantee registers |
| Closeout & DLP | Handover, defects, final account, DLP, unresolved obligations and security release | Completion, defects, final-account and contract records |
| Budgets & Tenders | Approved budget/variance, workload, tender pipeline, scenario cash/capacity impact and documented decision | Approved corporate budgets, tenders, investment and scenario inputs |

## Shared controls

- Filters should support company, EPS, project, contract, period, discipline, cost category, currency and scenario where those dimensions exist in the source model.
- Display source, record ID, reporting date/data date, currency and approval status; preserve drill-through to evidence and validation.
- Keep submitted, certified, invoiced and collected amounts distinct. Keep P6 AC separate from ERP AC. Do not treat invoice payment as a bank receipt without the receipt/allocation records.
- Keep original contract value, approved variations, unapproved claims, revenue, receivables, retention, advance recovery and cash distinct.
- Keep ordered, committed, delivered, invoiced, accrued and paid procurement values distinct.
- Do not sum cumulative balances across periods or convert currencies without approved FX sources/rules.
- Unknown or missing data is shown as unavailable, not zero. A page's visual completeness does not mean its measure is ready for reporting.
- The current demo-only page component uses the existing workspace shell and authenticated reporting route. Pages are default-enabled for admin/reviewer only in the copied app's local development registry; production access still requires explicit page and data-category authorization.

## Power BI report map

The matching report set is Portfolio Executive; Project Executive; EVM/S-Curves; Profitability; Cash & Liquidity; AR Aging; Invoicing & IPC; Retention & Advances; Claims & Variations; Procurement & Payables; Bank & Guarantees; Risks & Decisions; Tender Stress & Budgets; and Closeout. These are report specifications, not claims that a PBIX, semantic model, live embed or published report exists. Build them against the approved star schema and reconcile each measure to the Excel/source model before embedding.

## Local register entry behavior

The copied app now provides reviewer/admin-only, append-only manual entry for Contract Controls, IPC & Certification, Retention & Advances, Claims & Variations, Cash Flow & Receivables, Procurement & Payables, Bank & Guarantees, Closeout & DLP, and Budgets & Tenders. Each entry is tagged `MANUAL` and stores project ID, register record ID, reporting date, data date, evidence reference, creator and creation time. Project IDs must come from the local synthetic demonstration portfolio. Duplicate IDs within the same project/register are rejected; corrections use a new record ID so the prior entry remains visible. Data is written to a separate local JSON register store, not the P6 DB or invoice store.

The nine copied-app pages now contain domain-specific insight cards, status distribution, currency-separated record charts and rule-based attention signals. The page calculations are limited to entered fields: due/expiry checks use supplied dates; payable checks compare payable, paid and outstanding values; cash-flow views highlight entered negative closing balances; and budget spreads are shown per scenario. They do not calculate approved measures such as weighted claims, funding gap, reconciled retention, or actual bank liquidity. The static browser preview includes a due-date ageing illustration for review only when invoice due dates and outstanding values are entered; it is not a validated or authenticated app calculation. Manual entries and synthetic samples are not audited financial reporting. Review/approval workflow, evidence upload, edits/deletes, imports, Excel workbook synchronization, and Power BI model ingestion remain outstanding.

## Current implementation boundary

**Insight pages added:** the nine app routes now render separate domain-specific analysis rather than only a register table. The local review store supplies clearly labeled synthetic examples for the nine domains; user-entered records remain labeled `MANUAL`. The charts separate currencies and the insight signals call out supplied due dates, status, amount differences, and exposure fields. No live source values are represented. The standalone browser preview remains available as a separate review aid, but the primary review target is the authenticated workspace route set. The copied app review instance uses a temporary local reviewer identity and synthetic data only.

The existing invoice register and its demo data remain the source for invoice submission, certification, paid and outstanding fields. New manual registers remain empty until approved values are entered; no values are fabricated from the invoice demo. They are not synchronized to Excel or Power BI. The copied Next.js runtime remains stopped until its documented critical security findings, test identity, isolated storage, TLS and authorization gates are resolved.
