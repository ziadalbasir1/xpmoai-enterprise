# Calculation inventory and control standard

All measures are candidates pending source mapping, baseline/contract scope and owner approval. Keep calculation grain, source fields, units, currency, data date, null/zero behavior, aggregation, worked example and expected result in the measure dictionary.

## Project controls

- `SV = EV - PV`; `CV = EV - AC`; `SPI = EV / PV`; `CPI = EV / AC`; `VAC = BAC - EAC`.
- Candidate `EAC = AC + ETC`; verify against approved P6 method and remaining-work basis.
- Do not average activity percentages. Separate physical, duration, units and earned-value percent complete.
- Do not report actual progress/cost or EV beyond the applicable Data Date. Keep P6 AC and ERP actual cost separate for reconciliation; never add them.

## Commercial and invoicing

Keep original/revised contract, approved variations, unapproved claims, executed/certified/invoiced/collected, recognized revenue, unbilled work, retention and advance recovery distinct. Reconcile credit notes, allocation, VAT/tax and FX. Cash received is not revenue. Invoice balances follow source-system sign/credit-note conventions.

## Finance and liquidity

Candidate closing cash = opening cash + inflows − outflows. Funding gap = `max(0, required reserve − forecast cash)`, with reserve an approved configurable input. Profitability is not liquidity. Candidate forecast profit = revised contract value − EAC only when revenue and cost scope align. Distinguish bank cash, restricted cash, cash collateral, non-cash facility capacity and guarantee face value.

## Procurement and treasury

Separate ordered, committed, delivered, accepted, invoiced, accrued and paid amounts. Remaining commitments must avoid double counting forecast spend. Use separate payment/receipt headers and allocation tables to avoid duplication. Distinguish bank-facility availability, guarantee exposure, cash margin and financing cost.

## Evidence status

No live P6/ERP calculation has been reconciled here. Values in demo workbooks are synthetic illustrations; no formula or output from them is approved as a production measure.
