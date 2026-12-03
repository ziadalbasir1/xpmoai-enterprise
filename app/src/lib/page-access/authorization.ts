import {query} from '@/lib/db'
import {WORKSPACE_PAGES} from './registry'
import type {SessionUser} from '@/lib/sessionUser'
export interface AuthorizedPage {key:string;route:string;label:string;description:string;category:string;order:number;icon:string;enabled:boolean;preview:boolean;roles:string[];organizationIds:number[];allowed:boolean}
let ensured=false
export async function ensurePageAccessSchema(){
 if(ensured)return
 await query(`CREATE TABLE IF NOT EXISTS app_pages (page_key VARCHAR(80) PRIMARY KEY,route VARCHAR(255) NOT NULL UNIQUE,label VARCHAR(255) NOT NULL,description VARCHAR(500) NULL,category VARCHAR(40) NOT NULL,sort_order INT NOT NULL DEFAULT 0,icon VARCHAR(20) NULL,is_enabled TINYINT(1) NOT NULL DEFAULT 0,is_preview TINYINT(1) NOT NULL DEFAULT 1,updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
 await query(`CREATE TABLE IF NOT EXISTS app_page_roles (page_key VARCHAR(80) NOT NULL,role_name VARCHAR(40) NOT NULL,is_allowed TINYINT(1) NOT NULL DEFAULT 1,PRIMARY KEY(page_key,role_name),CONSTRAINT fk_app_page_roles_page FOREIGN KEY(page_key) REFERENCES app_pages(page_key) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
 await query(`CREATE TABLE IF NOT EXISTS app_page_users (page_key VARCHAR(80) NOT NULL,user_id INT NOT NULL,is_allowed TINYINT(1) NOT NULL,PRIMARY KEY(page_key,user_id),INDEX idx_page_users_user(user_id),CONSTRAINT fk_app_page_users_page FOREIGN KEY(page_key) REFERENCES app_pages(page_key) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
 await query(`CREATE TABLE IF NOT EXISTS organizations (id INT AUTO_INCREMENT PRIMARY KEY,name VARCHAR(255) NOT NULL UNIQUE,is_active TINYINT(1) NOT NULL DEFAULT 1,created_at DATETIME DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
 await query(`CREATE TABLE IF NOT EXISTS organization_users (organization_id INT NOT NULL,user_id INT NOT NULL,is_primary TINYINT(1) NOT NULL DEFAULT 1,PRIMARY KEY(organization_id,user_id),INDEX idx_org_users_user(user_id),CONSTRAINT fk_org_users_org FOREIGN KEY(organization_id) REFERENCES organizations(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
 await query(`CREATE TABLE IF NOT EXISTS app_page_organizations (page_key VARCHAR(80) NOT NULL,organization_id INT NOT NULL,is_allowed TINYINT(1) NOT NULL DEFAULT 1,PRIMARY KEY(page_key,organization_id),CONSTRAINT fk_page_org_page FOREIGN KEY(page_key) REFERENCES app_pages(page_key) ON DELETE CASCADE,CONSTRAINT fk_page_org_org FOREIGN KEY(organization_id) REFERENCES organizations(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
 for(const p of WORKSPACE_PAGES){await query(`INSERT INTO app_pages(page_key,route,label,description,category,sort_order,icon,is_enabled,is_preview) VALUES(?,?,?,?,?,?,?,?,1) ON DUPLICATE KEY UPDATE route=VALUES(route),label=VALUES(label),description=VALUES(description),category=VALUES(category),sort_order=VALUES(sort_order),icon=VALUES(icon)`,[p.key,p.route,p.label,p.description,p.category,p.order,p.icon,p.defaultEnabled?1:0]);for(const role of p.defaultRoles)await query('INSERT IGNORE INTO app_page_roles(page_key,role_name,is_allowed) VALUES(?,?,1)',[p.key,role])}
 const names=await query<{organization:string}>("SELECT DISTINCT TRIM(organization) organization FROM users WHERE organization IS NOT NULL AND TRIM(organization)<>''")
 for(const row of names)await query('INSERT IGNORE INTO organizations(name) VALUES(?)',[row.organization])
 // `users` predates the workspace tables and can use a different utf8mb4
 // collation. Resolve the mapping in application code so MySQL never compares
 // text columns that have different database-level collations.
 const [organizationRows,userRows]=await Promise.all([
  query<{id:number;name:string}>('SELECT id,name FROM organizations'),
  query<{id:number;organization:string}>("SELECT id,TRIM(organization) organization FROM users WHERE organization IS NOT NULL AND TRIM(organization)<>''"),
 ])
 const organizationByName=new Map(organizationRows.map(row=>[row.name.trim().toLocaleLowerCase(),row.id]))
 for(const row of userRows){const organizationId=organizationByName.get(row.organization.trim().toLocaleLowerCase());if(organizationId)await query('INSERT IGNORE INTO organization_users(organization_id,user_id,is_primary) VALUES(?,?,1)',[organizationId,row.id])}
 ensured=true
}
export async function authorizedPages(user:SessionUser):Promise<AuthorizedPage[]>{
 await ensurePageAccessSchema()
 const pages=await query<any>(`SELECT p.page_key,p.route,p.label,p.description,p.category,p.sort_order,p.icon,p.is_enabled,p.is_preview,(SELECT GROUP_CONCAT(r.role_name ORDER BY r.role_name) FROM app_page_roles r WHERE r.page_key=p.page_key AND r.is_allowed=1) roles,(SELECT GROUP_CONCAT(po.organization_id ORDER BY po.organization_id) FROM app_page_organizations po WHERE po.page_key=p.page_key AND po.is_allowed=1) organization_ids FROM app_pages p ORDER BY p.sort_order`)
 const overrides=user.role==='admin'?[]:await query<any>('SELECT page_key,is_allowed FROM app_page_users WHERE user_id=?',[user.id]),override=new Map(overrides.map(x=>[x.page_key,Boolean(x.is_allowed)])),userOrgs=user.role==='admin'?[]:await query<{organization_id:number}>('SELECT organization_id FROM organization_users WHERE user_id=?',[user.id]),orgSet=new Set(userOrgs.map(x=>Number(x.organization_id)))
 return pages.map(p=>{const roles=String(p.roles||'').split(',').filter(Boolean),organizationIds=String(p.organization_ids||'').split(',').filter(Boolean).map(Number),roleAllowed=roles.includes(user.role),orgAllowed=!organizationIds.length||organizationIds.some(id=>orgSet.has(id)),base=Boolean(p.is_enabled)&&roleAllowed&&orgAllowed,allowed=user.role==='admin'?true:(override.has(p.page_key)?override.get(p.page_key)!:base);return{key:p.page_key,route:p.route,label:p.label,description:p.description||'',category:p.category,order:Number(p.sort_order),icon:p.icon||'',enabled:Boolean(p.is_enabled),preview:Boolean(p.is_preview),roles,organizationIds,allowed}})
}
export async function canAccessPage(user:SessionUser,key:string){const pages=await authorizedPages(user);return pages.some(page=>page.key===key&&page.allowed)}
