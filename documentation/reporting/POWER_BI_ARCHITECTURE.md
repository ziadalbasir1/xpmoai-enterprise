# Power BI architecture — proposed, local only

No PBIX/PBIT, semantic model or report was created or verified in this phase. This is a design proposal, not a live XPMOAI–Power BI connection.

## Proposed model

Use a governed star schema: dimensions for company, project, EPS, contract, date, currency, cost code, discipline, organization and scenario; facts for progress snapshots, cost transactions, invoices, receipts/payments, commitments, cash forecasts, risks and decisions. Document grain, keys, cardinality, date roles, currency basis and approved filter direction. Use allocation bridges only with controlled, approved allocation rules; avoid ambiguous relationship paths and uncontrolled many-to-many joins.

## Security

Power BI workspace/model/report/build/export/sharing permissions and RLS/OLS must be independently designed and tested. Hidden visuals and filters are not security. No Publish to Web, unapproved cloud publishing, gateway, paid embedding or external sharing. XPMOAI access controls do not secure a Power BI export.

## Reconciliation

Excel and DAX measures must use the same approved test dataset and formulas. Reconcile source, normalized model and report totals at company/project/contract/currency/date grain. Maintain source snapshot and refresh evidence. Verify local Power BI Desktop availability and licensing before implementation.

## Future reports

Portfolio/project EVM and S-curves, project profit and cash, 13-week liquidity, invoice/AR aging, retention/claims, procurement/payables, bank/guarantees, risks/tenders and closeout. No new report is approved until source and calculation definitions are approved.
