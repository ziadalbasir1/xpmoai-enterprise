# Field and entity mapping standard

Use English PascalCase canonical technical headers and separate Arabic/English display labels. Preserve original source fields and values. Mapping rows include source system/instance, source sheet/table/field, aliases, transform, data type, unit, currency, key, effective version, approval and notes.

## Mapping statuses

- **Verified:** exact field/meaning confirmed from an actual export and owner-reviewed.
- **Proposed:** candidate canonical field or alias; semantics not yet confirmed.
- **Calculated:** derived by an approved formula, with inputs documented.
- **Manual:** supplied through an approved manual register.
- **Unavailable:** absent from available exports.
- **Clarification required:** multiple possible meanings or incomplete evidence.

No source-to-canonical mapping was owner-verified in this audit. The synthetic project workbook and supply-chain pilot are not live export schemas. Candidate field families are in the preliminary data dictionary.

## Entity matching

Never merge by name alone. Use source instance plus source ID and company scope; map P6 Project Object ID/EPS, ERP project code, contracts, WBS, activity, cost code/control account, BOQ, supplier/customer/material/resource to governed IDs. Unmatched or ambiguous entities remain exceptions.

## Allocation bridges

Where an activity/WBS/BOQ/cost-code relationship is needed, record bridge ID, project, control account, related entity IDs, allocation method/percent, effective dates, approval, and basis. Validate allocation basis and sum; do not duplicate cost, revenue, quantity or progress.

## Data type and currency rules

IDs are text to preserve leading zeros. Dates are typed dates with timezone/source conventions stated. Percentages are decimals. Store source amount/currency, FX rate/date/source and reporting amount separately. Null is not zero. Avoid implicit currency conversion or name normalization that changes identity.
