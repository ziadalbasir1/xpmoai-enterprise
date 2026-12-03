export type ScheduleTemplate={id:string;wbsId:string;wbsName:string;workPackageId:string;activityPackageId:string;name:string;discipline:string;phase:string;duration:number}
export type ScheduleFamily={id:string;industry:string;sector:string;family:string;projectType:string;description:string;templates:ScheduleTemplate[]}
export type ScheduleWorkflowPackage={id:string;name:string;description:string;evidence:string;templates:ScheduleTemplate[]}

const definitions=[
 ['FAM-000003','Construction','Buildings','Building Projects','General Building','Institutional, commercial, and residential building delivery',['Design and Permits','Enabling Works','Substructure','Superstructure','Building Envelope','Architectural Finishes','Mechanical Systems','Electrical Systems','External Works','Testing and Handover']],
 ['FAM-000004','Transportation','Road Infrastructure','Road Projects','New Road','Urban and interurban road construction',['Survey and Design','Utility Diversions','Earthworks','Subgrade','Subbase','Base Course','Asphalt Pavement','Structures and Drainage','Road Furniture','Testing and Handover']],
 ['FAM-000005','Utilities','Water Infrastructure','Water Pipelines','Water Transmission and Distribution Pipeline','Pressurized potable and non-potable water networks',['Survey and Design','Permits and Wayleaves','Pipe Procurement','Trenching and Shoring','Bedding','Pipe Laying','Fittings and Chambers','Hydrostatic Testing','Disinfection and Commissioning','Reinstatement and Handover']],
 ['FAM-000006','Utilities','Wastewater Infrastructure','Wastewater Pipelines','Gravity and Pressure Wastewater Pipeline','Gravity sewers, pressure mains, and pumping interfaces',['Survey and Design','Permits and Utility Coordination','Pipe and Manhole Procurement','Excavation and Shoring','Dewatering','Gravity Pipe Installation','Pressure Main Installation','Manholes and Chambers','Testing and CCTV','Reinstatement and Commissioning']],
 ['FAM-000007','Urban Infrastructure','Street Lighting','Street Lighting Projects','Road and Area Lighting','Street, highway, and public-realm lighting systems',['Lighting Design','Utility Coordination','Foundations','Ducts and Chambers','Cables and Earthing','Poles','Luminaires','Panels and Controls','Testing and Energization','Handover']],
 ['FAM-000008','Water Resources','Dams and Reservoirs','Dam Projects','Dam Construction and Rehabilitation','Embankment, concrete, and dam rehabilitation projects',['Investigations and Design','Access and Enabling Works','River Diversion','Foundation Excavation and Treatment','Dam Body Construction','Spillway','Outlet Works','Instrumentation','Reservoir Preparation','Impoundment and Handover']],
 ['FAM-000009','Urban Infrastructure','Stormwater Infrastructure','Drainage Projects','Stormwater Drainage Network','Collection, conveyance, attenuation, and discharge systems',['Hydrology and Design','Permits and Utility Coordination','Earthworks','Stormwater Pipes','Manholes and Catch Basins','Culverts','Channels','Detention and Retention Facilities','Outfalls and Erosion Protection','Testing and Handover']],
 ['FAM-000010','Urban Development','Master Planning','Master Plan Development','New Master Plan Development','End-to-end planning and delivery structure from vision and district zoning through plots, infrastructure, development packages, activation, and handover',['Vision and Development Brief','Surveys and Baseline Studies','Planning Framework and Governance','District and Zone Planning','Land Use and Development Capacity','Plot and Parcel Planning','Mobility and Transport Network','Utilities and Infrastructure Strategy','Public Realm and Landscape','Social and Community Infrastructure','Sustainability and Environmental Planning','Development Controls and Design Codes','Phasing and Delivery Strategy','Commercial and Investment Planning','Authorities and Stakeholder Approvals','Detailed Infrastructure Design','Enabling and Early Works','District Infrastructure Delivery','Development Plot Packages','Testing Commissioning and Handover']],
] as const

function phase(name:string){if(/design|survey|investigation|hydrology|permit|coordination/i.test(name))return'Engineering';if(/procurement/i.test(name))return'Procurement';if(/test|commission|handover|energization|impoundment|cctv|disinfection/i.test(name))return'Commissioning';return'Construction'}
function discipline(name:string,family:string){if(/mechanical/i.test(name))return'Mechanical';if(/electrical|lighting|cable|earthing|pole|luminaire|panel|instrumentation/i.test(name))return'Electrical';if(/test|commission/i.test(name))return'Testing';if(/design|survey|investigation|hydrology/i.test(name))return'Engineering';return family==='Street Lighting Projects'?'Electrical':'Civil'}

const buildingActivities:Record<string,string[]>={
 'Design and Permits':['Confirm design basis and employer requirements','Complete concept design','Complete coordinated detailed design','Issue IFC design package','Obtain statutory permits and approvals'],
 'Enabling Works':['Mobilize site team and facilities','Complete topographic survey and setting out','Install temporary utilities and access','Clear and grub the site','Install hoarding and site controls'],
 'Substructure':['Excavate foundations','Place blinding concrete','Install below-grade waterproofing','Fix foundation reinforcement and formwork','Cast foundations and ground beams','Backfill and compact around foundations'],
 'Superstructure':['Construct vertical structural elements','Install elevated slab formwork','Fix slab reinforcement and embeds','Cast elevated slabs','Construct stairs and structural cores','Complete structural frame inspection'],
 'Building Envelope':['Construct external walls','Install roof build-up and waterproofing','Install windows and glazing','Install external doors and louvers','Complete façade finishes','Perform envelope water-tightness testing'],
 'Architectural Finishes':['Install internal partitions','Apply plaster and wall finishes','Install suspended ceilings','Install floor finishes','Complete painting and decoration','Install doors, ironmongery, and joinery'],
 'Mechanical Systems':['Install mechanical sleeves and builders work','Install HVAC equipment and ductwork','Install plumbing and drainage services','Install fire-protection systems','Complete mechanical pressure and leakage tests','Commission mechanical systems'],
 'Electrical Systems':['Install electrical containment','Install power and control cables','Install LV panels and distribution boards','Install lighting and small power','Install ELV and life-safety systems','Test and energize electrical systems'],
 'External Works':['Install external utility networks','Construct roads, parking, and pavements','Construct boundary walls and gates','Complete hard and soft landscaping','Install external lighting and signage','Complete external works inspection'],
 'Testing and Handover':['Complete discipline pre-commissioning','Perform integrated systems testing','Complete authority inspections','Close punch-list items','Submit as-built drawings and O&M manuals','Train operator and hand over facility'],
}
const masterPlanActivities:Record<string,string[]>={
 'Vision and Development Brief':['Confirm development vision and strategic outcomes','Define planning boundary and interfaces','Confirm target population and development capacity','Approve master plan brief and success criteria'],
 'Surveys and Baseline Studies':['Complete topographic and cadastral survey','Complete geotechnical and environmental baseline studies','Map existing utilities assets and constraints','Prepare opportunities and constraints plan'],
 'Planning Framework and Governance':['Establish planning governance and decision gates','Define master plan workstreams and responsibilities','Establish spatial data and document controls','Approve planning basis and coordination protocol'],
 'District and Zone Planning':['Define district boundaries and identities','Define zones and development character','Allocate anchors centres and neighbourhoods','Validate district interfaces and delivery independence'],
 'Land Use and Development Capacity':['Prepare land-use schedule by district and zone','Test density FAR GFA and population assumptions','Balance residential commercial hospitality and civic uses','Approve development capacity and land-use plan'],
 'Plot and Parcel Planning':['Subdivide zones into plots and parcels','Define plot access servicing and frontage requirements','Assign plot use density height and buildable area','Issue controlled plot schedule and parcel plans'],
 'Mobility and Transport Network':['Model strategic transport demand','Define road hierarchy and street sections','Plan public transport walking and cycling networks','Validate parking logistics and emergency access strategy'],
 'Utilities and Infrastructure Strategy':['Prepare utility demand and load forecasts','Define wet and dry utility networks and corridors','Identify plants substations reservoirs and utility hubs','Approve infrastructure capacity and connection strategy'],
 'Public Realm and Landscape':['Define open-space hierarchy and landscape network','Plan parks plazas streetscapes and waterfronts','Integrate shading wayfinding and universal access','Approve public-realm design framework'],
 'Social and Community Infrastructure':['Forecast education healthcare worship and civic demand','Allocate community facility sites by catchment','Validate service coverage and accessibility','Approve social infrastructure schedule'],
 'Sustainability and Environmental Planning':['Set carbon water energy and biodiversity targets','Complete environmental impact assessment inputs','Plan climate resilience and resource efficiency measures','Approve sustainability and environmental management framework'],
 'Development Controls and Design Codes':['Prepare district and zone design guidelines','Define plot controls setbacks heights and frontage rules','Prepare architectural landscape and signage codes','Approve development control manual'],
 'Phasing and Delivery Strategy':['Define development phases by district zone and infrastructure dependency','Prepare enabling and infrastructure sequencing plan','Identify phase gates triggers and temporary conditions','Approve integrated development delivery roadmap'],
 'Commercial and Investment Planning':['Prepare land and infrastructure cost plan','Define development packages and investment propositions','Model cash flow funding and value release','Approve commercial and procurement strategy'],
 'Authorities and Stakeholder Approvals':['Map authority and stakeholder approval requirements','Conduct stakeholder consultation and design reviews','Close planning authority comments','Obtain master plan and infrastructure approvals'],
 'Detailed Infrastructure Design':['Complete district grading and roads design','Complete wet utilities detailed design','Complete power telecom and lighting detailed design','Issue coordinated infrastructure IFC packages'],
 'Enabling and Early Works':['Secure sites and establish logistics areas','Complete demolition clearing and remediation','Deliver temporary access drainage and utilities','Release first development zones for construction'],
 'District Infrastructure Delivery':['Construct primary roads and structures','Construct wet utility networks and plants','Construct power telecom and lighting networks','Complete district public realm and landscape'],
 'Development Plot Packages':['Release serviced plots by zone and phase','Coordinate plot developer designs and permits','Monitor plot construction and interface compliance','Complete plot and district integration inspections'],
 'Testing Commissioning and Handover':['Test and commission district infrastructure systems','Complete authority inspections and certificates','Submit asset data as-builts and O&M records','Handover districts assets and operational responsibilities'],
}
function detailedNames(family:string,element:string){if(family==='Building Projects')return buildingActivities[element]||[`Execute ${element}`];if(family==='Master Plan Development')return masterPlanActivities[element]||[`Develop ${element}`];return [`Prepare ${element}`,`Execute ${element}`,`Inspect and accept ${element}`]}
function templateDuration(name:string){if(/permit|approval|design|manual|as-built/i.test(name))return 10;if(/test|inspect|survey|setting|train|handover|punch/i.test(name))return 3;if(/cast|construct|install|excavat|backfill|fix|complete/i.test(name))return 5;return 4}
let wbs=4,wp=4,ap=3,act=3
export const SCHEDULE_FAMILIES:ScheduleFamily[]=definitions.map(([id,industry,sector,family,projectType,description,names])=>({
 id,industry,sector,family,projectType,description,
 templates:names.flatMap(element=>{const wbsId=`WBS-${String(wbs++).padStart(6,'0')}`,workPackageId=`WP-${String(wp++).padStart(6,'0')}`,activityPackageId=`AP-${String(ap++).padStart(6,'0')}`;return detailedNames(family,element).map(name=>({id:`ACT-${String(act++).padStart(6,'0')}`,wbsId,wbsName:element,workPackageId,activityPackageId,name,discipline:discipline(name,family),phase:phase(name),duration:templateDuration(name)}))})
}))

function workflowTemplates(packageNumber:number,wbsName:string,phaseName:string,disciplineName:string,names:Array<[string,number]>):ScheduleTemplate[]{
 const suffix=String(packageNumber).padStart(3,'0')
 return names.map(([name,duration],index)=>({
  id:`WF-ACT-${suffix}-${String(index+1).padStart(2,'0')}`,
  wbsId:`WF-WBS-${suffix}`,
  wbsName,
  workPackageId:`WF-WP-${suffix}`,
  activityPackageId:`WF-AP-${suffix}`,
  name,
  discipline:disciplineName,
  phase:phaseName,
  duration,
 }))
}

export const OPTIONAL_WORKFLOW_PACKAGES:ScheduleWorkflowPackage[]=[
 {
  id:'prequalification',
  name:'Supplier and subcontractor prequalification',
  description:'Adds the tender, submission, review, and approval lifecycle before specialist work starts.',
  evidence:'Useful when specialist suppliers or subcontractors require formal approval.',
  templates:workflowTemplates(1,'Prequalification','Procurement','Procurement',[
   ['Prepare tender list and prequalification requirements',5],
   ['Submit supplier and subcontractor prequalification',10],
   ['Review and approve prequalification submission',10],
  ]),
 },
 {
  id:'design-approval',
  name:'Design and shop-drawing approval',
  description:'Adds a controlled prepare, submit, review, revise, and release workflow.',
  evidence:'Useful where construction depends on consultant-approved shop drawings.',
  templates:workflowTemplates(2,'Design and Submittal Control','Engineering','Engineering',[
   ['Prepare coordinated shop drawings',10],
   ['Submit shop drawings for review',2],
   ['Review and comment on shop drawings',10],
   ['Revise and resubmit shop drawings',5],
   ['Approve and release shop drawings for construction',3],
  ]),
 },
 {
  id:'procurement',
  name:'Material approval and long-lead procurement',
  description:'Adds material submission, approval, purchase order, manufacture, and delivery stages.',
  evidence:'Useful for equipment and materials whose approval or lead time can control construction.',
  templates:workflowTemplates(3,'Procurement and Long-Lead Items','Procurement','Procurement',[
   ['Prepare and submit material submittal',10],
   ['Review and approve material submittal',10],
   ['Issue purchase order',3],
   ['Manufacture and complete factory testing',30],
   ['Deliver material or equipment to site',10],
  ]),
 },
 {
  id:'authority-approval',
  name:'Authority approval and inspection',
  description:'Adds application, review, inspection, comment closure, and final approval stages.',
  evidence:'Useful when permits, energization, utility connections, or completion certificates are required.',
  templates:workflowTemplates(4,'Authorities and Statutory Approvals','Engineering','General',[
   ['Prepare and submit authority application',7],
   ['Authority review and technical comments',14],
   ['Close authority comments and resubmit',7],
   ['Complete authority inspection',5],
   ['Receive final authority approval',3],
  ]),
 },
]
