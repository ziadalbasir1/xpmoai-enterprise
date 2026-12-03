# Power BI report specification — proposed

No PBIX/PBIT or live report exists in this V2.0 folder. Report specifications below are candidates only and require approved data mappings, measures, security and licensing.

| Report | Main grain and measures | Required filters | Security/data notes |
|---|---|---|---|
| Executive portfolio | Company/project snapshot; contract, approved progress, EVM, cost, forecast, cash | Company, EPS, project, period, currency, scenario | No aggregation across currencies without approved FX; restrict profit/cash separately |
| Project controls | Activity/WBS period; PV, EV, P6 AC, ERP AC, SPI/CPI, EAC | Project, WBS, discipline, baseline, data date | Stop actual/EV at Data Date; P6 AC distinct from ERP AC |
| Commercial and invoicing | Contract/IPC/invoice; submitted/certified/invoiced/paid/outstanding/retention | Company, project, contract, client, period | Keep approval state, credit notes, allocations and currencies |
| Liquidity | Weekly/monthly cash; opening, inflows, outflows, closing, funding gap | Company, project, scenario, date, currency | Cash is distinct from profit and non-cash facilities |
| Procurement | PO line/delivery/payable; ordered, received, committed, invoiced, paid | Company, project, supplier, material, period | Avoid double counting commitment, accrual and payment |
| Risk/decisions/tenders | Register item/scenario; status, exposure, due date, approval | Company, project, owner, status, period | No automatic decision recommendation without approved rules |

Before authoring, establish a star schema and measure dictionary, test relationship cardinality/filter direction, reconcile Excel/DAX on identical samples, and test RLS/OLS/export controls with separate test identities. Confirm Power BI Desktop and licensing availability. No publish, gateway, paid embedding or cloud sharing is authorized here.
