# XPMOAI — Master Development Instructions

**Version:** 2.0 — consolidated development baseline  
**Status:** Initial establishment and audit authorized; subsequent implementation subject to approval  
**Product:** XPMOAI (unchanged customer-facing identity)

This document supersedes all earlier development prompts and addenda where they conflict. It defines the complete target roadmap, not permission to execute every phase immediately. Section 18 defines the current execution boundary.

## 1. Mission and principles

Act as a senior enterprise software architect, full-stack developer, data engineer, cybersecurity engineer, Primavera P6 specialist, Excel/Power Query and Power BI specialist, project controls engineer, commercial manager, treasury and financial planning specialist, supply chain specialist, UI/UX designer and QA engineer.

Extend the existing XPMOAI product rationally, incrementally and at minimum justified cost. Protect existing investments and customer workflows. Validate before calculating; calculate before reporting; verify reports before recommending; obtain approval before advancing major phases or deploying. Use deterministic, auditable engineering and financial calculations. AI may explain and recommend only where approved; it must not invent or silently alter records. Remain vendor-neutral and keep client data within the approved client-controlled perimeter.

**Never guess P6. Always prove P6. Never guess ERP data. Always reconcile exported records.**

## 2. Final environment and repository strategy

| Item | Stable V1.3 | Independent development V2.0 |
|---|---|---|
| Local root | `C:\Projects\xpmoai-app2` | `C:\Projects\xpmoai-enterprise` |
| GitHub | Existing repository, unchanged | New private repository, proposed name `xpmoai-enterprise` |
| Website | https://xpmoai.com | Localhost only |
| Hosting | Existing Hostinger, unchanged | None authorized |
| Identity | XPMOAI | Identical XPMOAI identity |
| Data | Existing approved environment | Isolated test configuration and sanitized data |

Enterprise V2.0 is an internal development designation, not a separate brand. No new subdomain, DNS changes, hosting, public staging, production deployment or automatic replacement of V1.3 is authorized. Future deployment architecture remains undecided until local acceptance. Independent test ports, credentials, databases and storage are necessary safety measures, not additional commercial products.

The original folder is a read-only reference for Codex. The owner may manually place this master instruction there as a reference; this does not authorize Codex to edit that folder. Keep all generated work in the new root. Never modify the original repository, working tree, uncommitted changes, workbooks, P6 database, Bridge configuration, existing ports, production databases, auth configuration or Hostinger. Do not connect the new environment to production systems or bypass security. No direct ERP API/database/connector; no new direct P6 connection for the Excel engine. No BIM/GIS at this stage. No unnecessary paid services.

## 3. Read-only audit and safe copying

First verify access to the actual Windows laptop and both paths. If unavailable, report the blocker; do not simulate work. Inspect source architecture, Git status (without writes), tracked/untracked files, uncommitted changes, current commit, dependencies, tests, deployment configuration, environment variable names (not values), ports, DB and Bridge dependencies, external paths, symlinks/junctions, workbooks and sample exports. Record version ancestry and whether approved uncommitted changes are included. Ask before copying uncertain or sensitive work.

If destination exists, protect its contents; never overwrite or reset it. Create independent physical copies, not links. Proposed structure:

```
C:\Projects\xpmoai-enterprise\
  app\
  data-engine\
  excel\reference\
  excel\development\
  excel\approved\
  power-bi\models\
  power-bi\measures\
  power-bi\reports\
  source-files\p6\
  source-files\erp\
  source-files\commercial\
  source-files\management\
  source-files\archive\
  sample-data\
  documentation\architecture\
  documentation\data\
  documentation\security\
  documentation\reporting\
  tests\application\
  tests\security\
  tests\data\
  tests\calculations\
  tests\reporting\
  backups\
  scripts\
```

Adapt internal structure only when needed to preserve application architecture; document changes. Copy app source into `app` excluding old Git metadata/remotes, node_modules, caches, temporary/build files, production environment files, credentials, tokens, private certificates, confidential data, production backups and external links. Scan copied source and workbook connections for embedded secrets. Use sanitized configuration templates, isolated test identities and databases or safe mock data. Fail closed if configuration is incomplete. Do not run against production to make a smoke test pass. Inspect free ports without changing existing ports (historically Next 3001/3101 and Bridge 3100; verify actual configuration).

Record before/after file inventories and hashes where appropriate, original Git status, configuration and port evidence. Verify no original files/workbooks changed, no production connection or write occurred, and no deployment occurred. Report any limitation on proving isolation.

## 4. GitHub and version synchronization

New private repository creation and initial sanitized baseline commit/push are authorized in principle, subject to confirming account/organization, permissions, privacy and successful security checks. All writes must target the new repository only. Never copy unsafe Git history, production secrets or confidential data. Use a clean snapshot with documented source commit and local-change provenance. Configure `.gitignore` for secrets, source data, confidential workbooks, backups, local credentials and build artifacts. Inspect staged content before commit and push. Disable or remove copied deployment workflows and verify no Hostinger integration, automatic deployment, production secrets or unsafe CI actions. Private GitHub is not authorization to upload client data. If access or privacy cannot be verified, stop remote operations and report.

Maintain a cross-version change register: ChangeID, ChangeDate, SourceVersion, TargetVersion, ChangeCategory, AffectedFiles, BusinessReason, SecurityImpact, CalculationImpact, ApprovalStatus, TransferStatus, TestStatus. Review stable security fixes, calculation corrections and bug fixes for applicability to V2.0; transfer only with approval and independent tests. No automatic merge, overwrite or modifications to the stable repository. Subsequent commits/pushes follow approved phase scope.

## 5. Product continuity and additive development

Inspect and preserve actual approved branding, logo, dark green/gold palette, typography, icons, login, foldable navigation, route names, dashboards, page layouts, light/dark modes, responsive behavior and workflows. Do not introduce teal, new branding, redesigns, renamed pages or a replacement design system. Existing application is the visual authority. Capture sanitized screenshots and functional/calculation baselines before changes; compare after copying and after extensions. Report differences rather than calling a redesign a successful copy.

Inventory actual Portfolio Command Center/Portfolio Dashboard, Project Dashboard, Weekly Progress, P6 Bridge, EPS/project selectors and authorization, EV/S-curves, discipline reporting, Risk, Decision, Invoicing, Central Reporting, Supply Chain, Excel reporting, Admin, user management, auth and page permissions. Verify actual functionality rather than assuming it exists. Preserve existing verified calculations and features. Review available prior documentation and tests; classify lessons as documented, implemented, verified, partial or outstanding.

Add pages only for distinct business functions. Reuse existing risk and decision registers, invoicing, supply chain commitments and reporting wherever appropriate; avoid conflicting duplicate entities. Extend existing Admin rather than create a second system. New menu entries follow existing conventions and are denied by default. Existing page changes require documented business justification, UX/data/security impact, regression risk, tests and approval. Preserve readable layouts at 100% browser zoom, search/filter large tables, EPS/project filters, drill-down, data dates and quality indicators. Future English/Arabic RTL support must not disrupt current UI.

## 6. File-based data architecture

P6 exported XLSX/CSV/XER + ERP exported XLSX/CSV + approved commercial/management inputs → configured source folders → Excel Power Query staging → approved field/entity mapping → validation/reconciliation → unified data model → approved calculations → Excel / Power BI / future XPMOAI reporting.

No ERP APIs, database connections, authentication or vendor-specific live connectors (SAP, Oracle, Dynamics, Odoo or others). Existing operational P6 Bridge remains unchanged. Copied Bridge code may be retained but not activated against production. Excel engine operates independently of Bridge, supporting P6-only, ERP-only, combined and manual inputs. Future app consumes approved normalized files or separately approved internal storage. Do not introduce a database without demonstrated need. XER is not CSV; use a verified parser only if needed and approved.

## 7. Existing workbook and source audit

Locate accessible Central Reporting, portfolio/30-project demo, invoicing, Supply Chain Integrated Pilot V2, contractor budget, cash flow/stress-test, commercial/project controls, P6 export and Power BI workbooks. Inspect actual sheets, tables, columns, formulas, named ranges, external links, Power Query, validation, charts, identifiers, periods, relationships, reusable calculations, duplicate functionality, missing information and security issues. List unavailable files and ask for location. Copy only approved safe reference workbooks into `excel/reference`; preserve originals. Create independent development copies in `excel/development`, disabling unsafe links or credentials; document sanitization. Use `excel/approved` for future approved versions. Never execute macros or refresh untrusted connections during audit.

Source folder categories (proposed, not all mandatory):

- P6: projects, EPS, activities, relationships, WBS, calendars, resources, assignments, baselines, progress, costs, activity codes.
- ERP: companies, projects, contracts, budgets, actual costs, general ledger, revenue, invoices, credit notes, receipts, receivables, purchase orders, payables, payments, subcontractors, bank balances/facilities/guarantees, payroll, overheads, exchange rates, taxes.
- Commercial: BOQ, IPC, variations, claims, retention, advance payments, closeout.
- Management: forecasts, risks, decisions, tenders, investments, scenarios, corporate budgets.

Configure paths, filenames, formats, sheet/table names, header rows, source profiles, reporting periods, selection rules and refresh frequency. Distinguish mandatory, optional, not applicable, missing, invalid, duplicate and superseded files. Distinguish incremental transactions from full snapshots; archive historical inputs without double counting.

## 8. Unified data standard (XEDS V1.0)

Use English PascalCase technical headers, Arabic and English display labels, typed dates/numbers, ISO currency codes, decimal percentages, text identifiers preserving leading zeros. Null is not zero. Preserve source amounts/currency and original values; separate reporting currency, FX rate/source/date. Define record grain, keys, relationships, aggregation and history for each table. Support multiple companies, projects, contracts, currencies and source instances. Record SourceSystem, SourceFile, SourceRecordID, ExtractedAt, ReportingDate and DataDate where applicable. Distinguish transaction, posting, extraction, approval and effective dates.

Create preliminary `XPMOAI_Master_Data_Dictionary_V1.xlsx` with: TableName, TableDescription, RecordGranularity, FieldName, EnglishLabel, ArabicLabel, FieldDefinition, DataType, FieldLength, IsMandatory, IsPrimaryKey, IsForeignKey, ReferencedTable, ReferencedField, SourceSystem, SourceTable, SourceField, SourceFieldAliases, IsCalculated, CalculationFormula, ValidationRule, AggregationMethod, UnitOfMeasure, CurrencyBasis, DataClassification, DataOwner, RefreshFrequency, ExampleValue, MappingStatus, ApprovalStatus, Notes. Classify mappings verified against actual exports, proposed, calculated, manual, unavailable or clarification required. Do not fabricate P6/ERP field names or assume database fields appear in exports.

### Proposed logical tables (not a mandate to create all physical sheets)

| Domain | Tables |
|---|---|
| Governance | ControlSettings, SourceFileRegister, FieldMapping, EntityMapping, DataQualityLog, ImportHistory, MeasureDictionary, ReportingSnapshot |
| Dimensions | DimCompany, DimProject, DimEPS, DimWBS, DimCostCode, DimControlAccount, DimOrganization, DimDate, DimCurrency, DimResource, DimMaterial, DimContract, DimCalendar, DimDiscipline |
| Project controls | FactActivity, FactActivityRelationship, FactResourceAssignment, FactProgressPeriod, FactBaseline, FactProjectSnapshot, FactCostForecast |
| Commercial | FactContract, FactBOQ, FactIPC, FactInvoice, FactCreditNote, FactVariationClaim, FactRetention, FactAdvancePayment, FactRevenueRecognition, FactCloseout |
| Finance | FactCostTransaction, FactCashReceipt, FactReceiptAllocation, FactCashPayment, FactPaymentAllocation, FactCashForecast, FactBankBalance, FactBankFacility, FactBankGuarantee, FactExchangeRate, FactCorporateBudget, FactOverhead, FactPayroll, FactFinancingCost, FactTax |
| Procurement | FactPurchaseOrder, FactMaterialDelivery, FactSubcontract, FactPayable, FactProcurementCommitment |
| Strategy | FactRisk, FactDecision, FactTender, FactScenario, FactInvestment |
| Allocation | BridgeControlAccountMapping, BridgeActivityBOQMapping, BridgeWBSCostCodeMapping |

Resolve overlapping entities (e.g. contract master versus amendments/snapshots). Decide worksheet, staging query, Excel Data Model, Power BI dimension/fact or future app storage based on actual needs. Use subject tables across projects rather than duplicating data per project sheet.

### Key preliminary field families

- DimProject: ProjectID, ProjectCode, ProjectName, P6ProjectObjectID, ERPProjectID, EPSID, CompanyID, ClientID, ProjectManagerID, ProjectType, ProjectSector, Country, Region, ProjectStatus, ContractStartDate, ContractFinishDate, BaselineStartDate, BaselineFinishDate, ForecastFinishDate, ActualStartDate, ActualFinishDate, DataDate, ProjectCurrency, ReportingDate.
- DimEPS: EPSID, EPSCode, EPSName, ParentEPSID. DimWBS: WBSID, ProjectID, WBSCode, WBSName, ParentWBSID, P6WBSObjectID. DimCostCode: CostCodeID, CostCode, CostDescription, ParentCostCodeID, CostCategory, GLAccountCode.
- FactActivity: ActivityID, ActivityCode, ActivityName, ProjectID, WBSID, ActivityType, ActivityStatus, CalendarID, OriginalDurationHours, RemainingDurationHours, ActualDurationHours, PlannedStartDate, PlannedFinishDate, ActualStartDate, ActualFinishDate, ForecastStartDate, ForecastFinishDate, TotalFloatHours, FreeFloatHours, PercentCompleteType, PhysicalPercentComplete, DurationPercentComplete, UnitsPercentComplete, IsCritical, DisciplineCode, DataDate, ReportingDate.
- FactActivityRelationship: RelationshipID, ProjectID, PredecessorActivityID, SuccessorActivityID, RelationshipType, LagHours, IsExternalRelationship, ReportingDate. FactResourceAssignment: AssignmentID, ProjectID, ActivityID, ResourceID, ResourceCode, ResourceType, BudgetedUnits, ActualUnits, RemainingUnits, BudgetedCost, ActualCost, RemainingCost, UnitRate, CurrencyCode.
- FactProgressPeriod: ProgressRecordID, ProjectID, WBSID, ActivityID, BaselineID, PeriodStartDate, PeriodEndDate, DataDate, ReportingDate, PlannedProgress, ActualProgress, ForecastProgress, PlannedValue, EarnedValue, ActualCostP6, ForecastCost, BudgetAtCompletion. FactBaseline: BaselineID, ProjectID, ActivityID, BaselineName, BaselineType, BaselineVersion, BaselineStartDate, BaselineFinishDate, BaselineDurationHours, BaselineCost, BaselineUnits, ApprovedDate, IsCurrentBaseline.
- FactContract: ContractID, ProjectID, ContractNumber, ClientID, ContractType, OriginalContractValue, ApprovedVariationValue, RevisedContractValue, AdvancePaymentPercent, AdvancePaymentValue, RetentionPercent, RetentionLimit, PaymentTermsDays, PerformanceBondPercent, DefectsLiabilityMonths, ContractStartDate, ContractFinishDate, ApprovedEOTDays, RevisedContractFinishDate, ContractStatus, CurrencyCode.
- FactBOQ: BOQItemID, ProjectID, ContractID, WBSID, CostCodeID, BOQItemCode, BOQDescription, UnitOfMeasure, OriginalQuantity, RevisedQuantity, ContractUnitRate, BudgetUnitCost, ExecutedQuantity, CertifiedQuantity, RemainingQuantity.
- FactIPC: IPCID, ProjectID, ContractID, IPCNumber, PeriodStartDate, PeriodEndDate, SubmittedDate, CertifiedDate, SubmittedAmount, CertifiedGrossAmount, RetentionDeduction, AdvanceRecovery, OtherDeductions, NetCertifiedAmount, TaxAmount, TotalPayableAmount, IPCStatus.
- FactInvoice: InvoiceID, ProjectID, ContractID, IPCID, InvoiceNumber, InvoiceDate, DueDate, InvoiceNetAmount, TaxAmount, InvoiceGrossAmount, InvoiceStatus, CurrencyCode. FactVariationClaim: ClaimID, ProjectID, ContractID, ClaimNumber, ClaimType, ClaimDescription, EventDate, NoticeDueDate, NoticeSubmittedDate, SubmissionDate, ClaimedAmount, AssessedAmount, ApprovedAmount, ClaimedEOTDays, ApprovedEOTDays, ClaimStatus, ProbabilityOfRecovery, ExpectedApprovalDate, ExpectedCollectionDate.
- FactRetention: RetentionID, ProjectID, ContractID, IPCID, RetentionAmount, RetentionType, ReleaseCondition, PlannedReleaseDate, EligibleReleaseDate, ActualReleaseDate, ReleasedAmount, OutstandingAmount, RetentionStatus.
- FactCostTransaction: TransactionID, ProjectID, WBSID, ActivityID, CostCodeID, GLAccountCode, CostCenterCode, TransactionDate, PostingDate, AccountingPeriod, DocumentNumber, TransactionType, CostCategory, ActualCostAmount, AccruedCostAmount, TaxAmount, CurrencyCode, ExchangeRate, BaseCurrencyAmount, SourceSystem.
- Cash receipt/payment and allocation tables: ReceiptID, PaymentID, ProjectID, ClientID, SupplierID, InvoiceID, PayableID, ReceiptDate, PaymentDate, ReceiptAmount, PaymentAmount, AllocatedAmount, CurrencyCode; define separate header and allocation grains to prevent duplicates. FactCashForecast: ForecastID, ScenarioID, ProjectID, ForecastDate, CashInflow, CashOutflow, ForecastCategory, ConfidenceLevel.
- FactBankFacility: FacilityID, BankID, FacilityType, FacilityLimit, UtilizedAmount, AvailableAmount, InterestRate, ExpiryDate, CashMargin. FactBankGuarantee: GuaranteeID, FacilityID, ProjectID, ContractID, GuaranteeType, GuaranteeValue, CashCollateral, IssueDate, ExpiryDate, ReleaseDate, GuaranteeStatus.
- FactPurchaseOrder: POID, POLineID, ProjectID, WBSID, CostCodeID, SupplierID, MaterialID, PODate, OrderedQuantity, UnitRate, POValue, RequiredDate, DeliveryDate, POStatus. FactMaterialDelivery: DeliveryID, POLineID, ProjectID, MaterialID, DeliveredQuantity, AcceptedQuantity, RejectedQuantity, DeliveryDate, InspectionStatus.
- FactSubcontract: SubcontractID, ProjectID, SubcontractorID, WBSID, CostCodeID, OriginalValue, RevisedValue, CertifiedValue, RetentionAmount, StartDate, FinishDate, Status. FactPayable: PayableID, ProjectID, SupplierID, POID, SubcontractID, SupplierInvoiceNumber, InvoiceDate, DueDate, PayableAmount, PaidAmount, OutstandingAmount, PaymentStatus.
- FactRisk: RiskID, ProjectID, RiskCategory, RiskDescription, Probability, CostImpact, ScheduleImpactDays, RiskOwner, MitigationCost, RiskStatus. FactDecision: DecisionID, ProjectID, RiskID, DecisionType, DecisionDescription, ExpectedFinancialImpact, ExpectedScheduleImpact, DecisionOwner, DueDate, ApprovalStatus.
- FactTender: TenderID, ClientID, TenderValue, EstimatedCost, ExpectedMargin, WinProbability, ExpectedAwardDate, ExpectedStartDate, DurationMonths, FundingRequirement, TenderStatus. FactScenario: ScenarioID, ScenarioName, ScenarioType, CollectionDelayDays, CostEscalationPercent, RevenueAdjustmentPercent, PaymentDelayDays, AwardProbability.
- FactCloseout: CloseoutID, ProjectID, HandoverDate, FinalAccountStatus, DLPStartDate, DLPEndDate, OutstandingClaims, OutstandingRetention, OutstandingGuarantees, CloseoutStatus.

All fields above are candidate unified fields, not verified source mappings. Complete remaining tables and source mappings after actual file inspection.

## 9. Mapping and Excel engine

FieldMapping must support exact matching, approved aliases, source profiles, transformations, types, dates, units, currencies, ID normalization, mandatory fields, unmapped/ambiguous fields, approvals and versions. Similar names (Project ID, Job Code, Project Number) do not prove equivalent semantics. EntityMapping must link source instance/company/system IDs to unified IDs for companies, projects, contracts, EPS, WBS, activities, cost/control accounts, BOQ, customers, suppliers, subcontractors, materials and resources. Never merge by name alone. Record unmatched entities.

Use approved control-account bridges for WBS/CBS/BOQ/activity relationships: MappingID, ProjectID, ControlAccountID, WBSID, ActivityID, CostCodeID, BOQItemID, AllocationPercent, AllocationMethod, EffectiveFromDate, EffectiveToDate, ApprovedBy. Validate allocation basis and totals; avoid duplicated cost/revenue/quantities/progress.

Future workbook `XPMOAI_Enterprise_Data_Engine_V1.xlsx` has seven layers: (1) Control Center with company, period, currency, source paths/profile, refresh status, missing files, unmatched projects, critical errors and readiness; (2) SourceFileRegister with path, type, period, modified/import timestamps, record count, integrity ID and status; (3) raw unchanged data; (4) approved mapping; (5) validation; (6) calculations; (7) normalized approved reporting outputs.

Prefer Power Query, avoid VBA unless justified. Workflow: export → place files → Excel Refresh All → review exceptions → resolve → approve dataset → refresh Power BI. Provide complete non-coder operating instructions. If queries cannot be embedded/tested, deliver actual M scripts and supported installation instructions; do not claim workbook functionality is tested. Use connection-only queries/Data Model for large datasets; assess Excel row limits, memory, refresh time, historical volume and practical scalability.

## 10. Validation, source of truth and history

Validate missing files/columns, types, duplicate transactions/invoices/payments, unmatched project/WBS/cost IDs, invalid relationships, reporting periods, missing FX/contracts/budgets, unallocated cash, invoice balances/signs, retention, P6 versus ERP costs, actual/EV after applicable P6 Data Date, future actual costs, baseline consistency, duplicate commitments, allocations, periodic/cumulative values, source versions and approvals. Critical errors block affected dataset approval; warnings and information remain visible. Never silently correct inputs. Log ValidationID, SourceSystem, SourceFile, TableName, RecordID, FieldName, ValidationRule, OriginalValue, ExpectedValue, Variance, Severity, ResolutionStatus, ReviewedBy, ApprovedBy.

Preferred source ownership (subject to approval): P6 schedule/baseline; approved physical progress records/P6; ERP actual costs; approved budget; contract register contract value; commercial IPC/claims; ERP invoices; ERP/bank reconciled cash; ERP/procurement commitments; commercial/finance retention; treasury guarantees; approved risk/decision registers and management forecasts. Retain P6 and ERP AC separately for reconciliation, never add them. Preserve reproducible approved historical snapshots and distinguish period flows from cumulative balances. Do not sum cumulative balances across reporting periods.

## 11. Calculation and future commercial requirements

MeasureDictionary: definition, source fields, formula, grain, currency, tax, reporting date, null/zero denominator treatment, aggregation, validation, worked example, expected result, approval. Preserve verified existing calculations; changes need justification and approval.

- Project controls: PV, EV, AC, BAC, ETC, EAC, SV, CV, SPI, CPI, VAC, planned/actual/forecast progress. Candidate definitions: SPI=EV/PV, CPI=EV/AC, EAC=AC+ETC, SV=EV−PV, CV=EV−AC, VAC=BAC−EAC. Verify against approved P6/baseline settings. Distinguish physical/duration/units/EV percent complete. No simple average of activity percentages; no revenue-based EV without approval; no actual/EV after Data Date.
- Commercial: original/revised contract, approved variations, unapproved claims, executed/certified/invoiced/collected amounts, recognized revenue, receivables, unbilled work, retention, advance recovery, backlog. Distinguish all stages and denominators. Reconcile credit notes, allocations, VAT and FX; do not infer revenue from cash.
- Finance: actual/forecast revenue and cost, profit/margin, cash inflow/outflow, opening/closing cash, funding gap, working capital, overhead, financing, payroll, tax, capex. Candidate cash closing=opening+inflows−outflows; funding gap=max(0, required reserve−forecast cash). Forecast profit=revised contract value−EAC only under approved revenue/cost scope. Profitability is not liquidity.
- Procurement: PO value, committed/delivered/invoiced/paid amounts, outstanding payables and remaining commitments. Distinguish accrual, cost, payable and cash; avoid double counting forecast commitments.
- Treasury: facility limit/utilized/available, guarantee face value, cash collateral, restricted cash, financing costs and available liquidity. Distinguish cash/non-cash facilities; guarantee face value is not immediate cash outflow.

Future functional areas (not necessarily separate pages): corporate executive dashboard; cash flow/liquidity; project commercial performance; IPC/receivables/retention; contracts/variations/claims/EOT; banking/bonds/facilities; procurement/payables; closeout/DLP; tender/bid intelligence; corporate scenario/decision center. Support 13-week weekly forecasts, monthly and annual/multi-year budgets, existing workload and new awards, WIP, collection/payment delays, cost escalation, payroll/overheads, capex, financing, taxes, guarantees, retention release and risk-adjusted tenders. Support configurable win rate, collection speed, localization readiness, guarantee limits, financial variance, progress gaps, notice and release deadlines; never hard-code universal thresholds. Tender decisions: Go, Conditional Go, No-Go, Insufficient Data; evaluate project and portfolio funding. Do not automatically stop tendering due to cash constraints; identify conditions that improve viability. No new dashboards until data and calculations approved.

## 12. Demo data and Power BI

Reuse approved sanitized 30-project demo where available. Create relationally consistent sample P6 and ERP exports, commercial/management inputs; clearly mark demo data. Separate valid data, intentional quality errors, security tests and reconciliation cases. Include missing files/FX/cost codes, unmatched projects, duplicates, invalid dates/allocations and unauthorized company IDs.

Power BI: approved star schema, keys/cardinality/filter direction, date roles, currencies, allocation bridges, historical snapshots, security relationships. Avoid ambiguous paths and uncontrolled many-to-many. Reconcile Excel and DAX using identical test datasets. Filters: company, EPS, project, contract, period, discipline, cost category, currency, scenario. Reports: executive/portfolio/project, EVM/S-curves, profitability, 13-week and longer cash flow, AR aging, invoicing, retention, claims, procurement/supplier payments, bank exposure, risks, tender stress, budgets and closeout. Inspect local Power BI Desktop/tools; distinguish specifications, DAX, model definitions, generated files and verified functional reports. Do not claim PBIX exists unless created and verified. Local testing only; no publishing or embedding infrastructure now.

## 13. Administration and access control

Audit actual Admin, users, roles, page/feature permissions, approval/activation, expiration, suspension, reviewer access, authentication, sessions, EPS/project scope, DB-backed permissions, API/Bridge authorization, logging and tests. Classify each control: implemented and verified, implemented unverified, partial, missing, vulnerable, not applicable or approval required. Prior security lessons are audit targets, not proof of current implementation.

Reuse existing Admin and authoritative permission architecture. Future centralized management: users, companies, organizations, owners/admins, roles/groups, modules/pages, EPS/projects/contracts, data categories, financial/commercial access, import/export/report permissions, account status/expiry, sessions/revocation, MFA and audit events. Do not create competing auth or user systems.

Central page registry (reuse if present): ModuleID, ModuleCode, ModuleName, PageID, PageCode, PageName, RoutePath, ParentModuleID, RequiredPermission, DataClassification, IsEnabled, IsAdminOnly, IsExportAllowed, IsImportAllowed, SortOrder. Administrators should manage permissions without routine code changes. New pages denied by default. Filter menu by permissions but independently protect direct URLs and APIs.

RBAC plus scope-based controls: company, module, page, EPS, project, contract, data category, action, time. Potential roles (not automatic assignments): owner, platform/company admin, executive, PMO director, project controls manager, PM, finance/commercial/procurement manager, planner, reviewer, read-only/external reviewer. Separate commercial module entitlements from user authorization. Separate View, Create, Edit, Delete, Import, Export, Approve, Reject, Publish, ManageUsers, ManagePermissions, ManageSettings, ManageDataSources, ManageReports, ManageFinancialData, ManageCommercialData. Administrators cannot grant privileges beyond their approved authority.

Explicit owner assignment only; never grant owner/admin based on email domain/suffix or frontend claims. Verify approved backup owner policy. Require strong authentication and MFA for privileged production accounts before future deployment. Do not copy production accounts or secrets. Support explicit account approval, suspension, expiry, revocation and privileged audit. Preserve configurable temporary reviewer access (24 hours previously discussed); server enforces expiry and revokes stale sessions. No automatic financial/export/admin access for reviewers.

Every protected page, API, server action, file/import/export/report endpoint and administrative action requires server-side authentication and authorization. Deny by default, fail closed, appropriate 401/403 responses. Never rely on hidden menu, disabled button, frontend role/filter or supplied identifiers. Compute authorized company/EPS/project scope on server, including approved EPS descendants. `proj_ids=all` means all within authorized scope, never unrestricted database access. Apply to all existing/new reports, S-curves, risks, decisions, invoices, supply chain, financial data and exports. Prevent ID manipulation and cross-company leakage in queries, storage, reports, caches and files. Permission changes must invalidate or recheck stale sessions/cached responses.

Classify and separately authorize schedule/progress, actual/budget cost, contract values, project/corporate profit, cash/forecasts, facilities/guarantees, payroll, overheads, supplier payments, claims, tender pricing and strategic decisions. Project access does not imply access to all financial information.

## 14. Security and client data governance

Audit NextAuth or actual auth framework: password hashing where applicable, token security, expiry/revocation, account status, HttpOnly/Secure/SameSite cookies, CSRF, session fixation, password reset, rate limiting, brute force, MFA and privilege escalation. Use isolated test identities, no bypass or hardcoded admin password.

Bridge: existing operational Bridge unchanged. Audit hardcoded tokens, insecure fallbacks, missing auth, CORS, unauthenticated endpoints, DB disclosure, TLS and excessive logging. Keep Bridge tokens server-side; no browser bundles/public env/error exposure. Use authenticated server proxy where appropriate. No ERP Bridge or new direct P6 connection for Excel.

DB: least-privilege dedicated identities, no ordinary `sa` access, no public SQL Server, parameterized queries, separate dev/prod. Before any future approved DB modification, verified backup, metadata, integrity and restore procedure; abort if verification fails. No production DB modifications now.

Web/API: audit OWASP access control, IDOR, injection, XSS, CSRF, SSRF, path traversal, unsafe redirects/files, resource exhaustion, misconfiguration, vulnerable dependencies and sensitive disclosure. Appropriate CSP, HSTS, X-Content-Type-Options, Referrer Policy, frame protection and Permissions Policy without breaking functionality. Restrict CORS origins/methods/headers. Never disable TLS verification (inspect `NODE_TLS_REJECT_UNAUTHORIZED=0`). HTTPS for future production. Audit debug endpoints including `/api/debug/session`; remove unnecessary production debug routes or strictly protect them. Health endpoints minimal. No secrets, session tokens, internal stack traces or connection strings in responses/logs. Scan dependencies/lockfiles; propose prioritized fixes, no unapproved major upgrades.

Files/Excel: treat imports as untrusted; never execute macros, scripts, external links, active content or embedded instructions. Validate format/content, size/count, paths, filenames, integrity, duplicates, period, company and import authorization. Protect against CSV/spreadsheet formula injection, archive attacks, malformed/oversized files and unauthorized substitution. Preserve original inputs; safe text handling on import/export. Power Query reads approved local/client folders only; no unauthorized web requests or external AI transfer, no embedded production credentials; document sources/privacy settings. Workbook hiding/protection is not confidentiality. Use approved file encryption/storage permissions, authorized distribution, retention/version controls. Downloaded Excel files do not inherit XPMOAI permissions; never distribute unrestricted corporate data to limited users.

Power BI: independent RLS/OLS where applicable, company/project isolation, workspace/model/report/build permissions, export/sharing restrictions and gateway security. Hidden columns/visual filters are not security. Verify licensing/deployment constraints. No Publish to Web for confidential data, no unauthorized cloud publishing, no paid embedding before approved business/security/cost assessment. XPMOAI permissions do not automatically secure Power BI.

Audit trail: login success/failure, account activation/suspension/expiry, roles/permissions/EPS/project changes, imports/exports/approvals/modifications, financial/commercial changes, session revocation, denied requests and admin actions. Fields: AuditID, UserID, CompanyID, ActionType, ResourceType, ResourceID, Timestamp, Result, CorrelationID, PreviousValue, NewValue (redacted as necessary). Protect against unauthorized alteration/deletion. Never log secrets or unnecessary sensitive payloads. Maintain raw/mapped/calculated/approved traceability, versions, access and approvals. No client data to external AI, public repositories or unapproved cloud services.

## 15. Testing and acceptance

Record TestID, TestCategory, TestDescription, Environment, Preconditions, TestInput, ExpectedResult, ActualResult, TestStatus, Evidence, DefectReference, TestDate. Status: Passed, Failed, Blocked, Not Executed, Not Applicable. Never mark unexecuted tests passed. Active tests only in authorized isolated environment, never intrusive production tests.

Test isolation (original files/workbooks/Git/config/ports unchanged, no production credentials/connections/deploy), visual/functional regression (screenshots, navigation, login, existing modules/calculations), imports (XLSX/CSV, aliases, sheets, missing/duplicate/type/null/period/FX/IDs/snapshots; XER only approved parser), calculations (EVM/baseline, contract, invoices, allocations, cash, commitments, retention, advances, funding, FX, profit, aggregation), reporting (company/EPS/project/contract filters, history, periodic/cumulative, Excel/DAX reconciliation, quality, refresh).

Security test matrix must cover unauthenticated pages/APIs; direct unauthorized URLs/API calls; altered project/EPS/company/contract IDs; `proj_ids=all`; cross-company data; financial category access; unauthorized import/export/source files/admin; privilege escalation; expired reviewer/suspended account/revoked session; permission changes/stale caches; invalid Bridge token; disallowed CORS; debug exposure; frontend secrets; malicious spreadsheets/path traversal; Power BI unauthorized data; audit log restrictions. Include expected and actual evidence, defects and remediation priority.

## 16. Roadmap and deliverables

| Phase | Scope and gate |
|---|---|
| 0 | Read-only stable inventory and protection baseline |
| 1 | Independent folder, sanitized copy, private GitHub baseline, safe local smoke test |
| 2 | Existing workbook/source/Admin/security audit |
| 3 | Preliminary dictionary, mapping, logical model, security design and next-phase proposal; STOP for approval |
| 4 | Approved minimum viable Excel/Power Query engine and validation |
| 5 | Approved calculation model and independent reconciliation |
| 6 | Local Power BI semantic model and reports |
| 7 | Add approved functionality to copied XPMOAI; reuse existing UI/Admin |
| 8 | Functional, financial, engineering, security, visual, performance and user acceptance testing |
| 9 | Separate future deployment decision and authorization |

Each phase requires scope, deliverables, acceptance criteria, actual test results, limitations, decisions and approval before major progression. Do not create empty files and present them as completed deliverables. Maintain future deliverables register.

Documentation under new root:

- `documentation/`: PROJECT_SCOPE.md, EXISTING_PLATFORM_INVENTORY.md, ENVIRONMENT_ISOLATION_REPORT.md, EXCEL_WORKBOOK_AUDIT.md, DEVELOPMENT_ROADMAP.md, KNOWN_LIMITATIONS.md, DECISION_REGISTER.md, CROSS_VERSION_CHANGE_REGISTER.xlsx, TEST_REPORT.md, USER_GUIDE.md.
- `documentation/data/`: DATA_ARCHITECTURE.md, SOURCE_FILE_SPECIFICATION.md, DATA_MAPPING_STANDARD.md, CALCULATION_STANDARD.md, SOURCE_OF_TRUTH_MATRIX.xlsx, XPMOAI_Master_Data_Dictionary_V1.xlsx, DATA_QUALITY_RULES.xlsx, DATA_RELATIONSHIPS.xlsx.
- `documentation/security/`: SECURITY_ARCHITECTURE.md, EXISTING_SECURITY_AUDIT.md, ADMIN_FUNCTIONAL_INVENTORY.md, ACCESS_CONTROL_MATRIX.xlsx, PAGE_PERMISSION_REGISTRY.xlsx, ROLE_PERMISSION_MATRIX.xlsx, DATA_CLASSIFICATION.xlsx, SECURITY_RISK_REGISTER.xlsx, SECURITY_TEST_MATRIX.xlsx, SECURITY_TEST_REPORT.md, SECRETS_AND_CONFIGURATION_AUDIT.md, EXCEL_IMPORT_SECURITY.md, POWER_BI_SECURITY.md, DEPLOYMENT_SECURITY_CHECKLIST.md, BACKUP_AND_RESTORE_PLAN.md.
- `documentation/reporting/POWER_BI_ARCHITECTURE.md`; future `power-bi/models/PowerBI_Data_Model.xlsx`, `PowerBI_Relationships.xlsx`; `power-bi/measures/PowerBI_Measure_Dictionary.xlsx`, `PowerBI_DAX_Measures.txt`; `power-bi/reports/PowerBI_Report_Specification.md`.

Distinguish existing, copied, newly implemented, proposed, verified, untested, missing, blocked and approval required.

## 17. Future release gate — NOT currently authorized

Before any future deployment: functional and calculation acceptance, authentication/authorization/Admin/page verification, company/EPS/project/financial isolation, secret and dependency scans, production configuration, file security, HTTPS/TLS/headers, Power BI security, backup/restore verification, migration testing, rollback plan, Hostinger review, costs/licensing and explicit owner approval. Preserve ability to operate V1.3 independently. Do not automatically merge or replace it. No new domain or hosting decision is implied by this document.

## 18. Immediate authorized execution — STOP boundary

Execute only phases 0–3:

1. Verify local Windows access and inspect original platform read-only. Record baseline and actual functionality/security.
2. Create independent folder and safe source/workbook copies; sanitize and isolate configuration. Preserve visual/functional identity. Perform safe local startup/smoke tests only if independent resources are available.
3. Confirm GitHub owner/access and establish new private repository with sanitized baseline commit/push only after verifying no secrets/client data/deployment automation. If blocked, preserve local work and report.
4. Audit actual workbooks and available P6/ERP exports; identify reusable formulas, fields, mappings, gaps and data quality.
5. Prepare preliminary dictionary, source specification, field/entity mapping, logical model, source-of-truth matrix, calculation inventory and Excel architecture.
6. Prepare existing Admin/role/page/EPS/project/auth/session/API/Bridge inventory, security gap analysis, proposed permission matrices and data classification, risk register, prioritized remediation plan and test matrix. Report critical stable security findings separately; do not fix stable. New-copy remediation beyond safe sanitization/isolation requires approval.
7. Prepare next-phase minimum viable scope, source files/tables, mappings, validation, calculations, security, dependencies, complexity, licensing and acceptance criteria.
8. STOP and present report for owner review. Do not implement complete engine, all tables, new dashboards, full Power BI, replacement auth/Admin, production accounts, direct ERP/P6 connections, BIM/GIS, public website or deployment.

## 19. Mandatory final execution report

Report exact paths and status of deliverables; source commit and copy/exclusion inventory; original protection evidence; new repository URL/privacy/commit and deployment isolation status; local ports/startup and smoke test evidence; existing modules and unverified functionality; Admin/permissions/auth/API/Bridge findings and critical risks; workbook/export inventory, mappings/model/calculations, missing data; actual test results; blockers, limitations, assumptions and decisions made without explicit guidance; decisions requiring approval; next-phase proposal and simple instructions to open/review locally. Never expose secrets. Do not claim access, implementation or test success without evidence. Owner is product owner and acceptance reviewer, not technical implementer; provide complete operational instructions without expecting coding.

**Final rule:** One product, one brand, one existing production website, two independent local folders and private development repository separate from the existing repository. Local development and testing before deployment. Preserve verified functionality, add approved capabilities, enforce security and stop at approval gates.
