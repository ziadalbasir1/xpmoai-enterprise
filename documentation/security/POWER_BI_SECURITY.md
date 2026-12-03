# Power BI security requirements

No Power BI model/report was created or tested. Before implementation, confirm the deployment perimeter and licensing with the owner.

Use independent workspace, semantic model, report, build, export and sharing permissions. Apply and test RLS/OLS where required. Model relationships and security filters must not permit cross-company/project leakage. Hidden fields, visual filters and XPMOAI navigation are not security controls.

Do not Publish to Web, use unapproved cloud workspaces/gateways, or enable paid embedding without explicit security, cost and licensing approval. Reconcile RLS with company/EPS/project authorization. Restrict exports and verify that downloaded data remains appropriately protected.
