import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'

const require = createRequire(import.meta.url)
const { createAssignmentPackage, validateAssignmentPackage } = require('../activity-codes/execution/assignmentPackage')
const { PendingConfigurationAdapter, createAdapterRegistry } = require('../activity-codes/execution/adapters')

const args = { packageId:'test', eps:'ZA1040-COPY', projectIds:[1], assignments:[{projectId:1,activityId:'A1',typeId:2735,kind:'discipline',code:'D-15-CIV',confidence:99}], source:{}, validation:{} }

describe('activity-code execution architecture',()=>{
  it('creates and checksum-validates an adapter-neutral package',()=>{
    const pkg=createAssignmentPackage(args)
    expect(validateAssignmentPackage(pkg).packageSha256).toBe(pkg.packageSha256)
  })
  it('blocks packages outside the two approved EPS scopes',()=>{
    expect(()=>createAssignmentPackage({...args,eps:'OTHER'})).toThrow(/outside the approved/)
  })
  it('rejects duplicate activity and code-type assignments',()=>{
    expect(()=>createAssignmentPackage({...args,assignments:[args.assignments[0],args.assignments[0]]})).toThrow(/Duplicate/)
  })
  it('registers unconfigured adapters without blocking architecture development',async()=>{
    const pending=new PendingConfigurationAdapter('Primavera REST')
    const pkg=createAssignmentPackage(args)
    expect(await pending.preflight(pkg)).toMatchObject({status:'Pending Configuration',executable:false})
    expect(createAdapterRegistry({name:'Direct SQL'}).size).toBe(5)
  })
})
