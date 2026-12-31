import { describe, expect, it, vi } from 'vitest'
import { ownerIntakePayload, unitFormTabs, syncUnitProject, listingPurposeSides, listingPurposeValue } from '../../src/utils/unitIntake'

const fields = ['unit_category','inventory_type','physical_unit_type','destination','developer','project','finishing_type','delivery_date','bedrooms','has_nanny_room','owner_lead','pricing_method','status','listing_purpose','total_selling_price','fast_selling','installments_status','room_counts_confirmed','unit_layout','unit_photo','payment_sheet']
const tabs = [{ sections: [{ columns: [{ fields: fields.map(fieldname => ({ fieldname })) }] }] }]
const rendered = (options) => unitFormTabs(tabs, {}, options)[0].sections[0].columns[0].fields

describe('Unit intake contract', () => {
  it('uses one asset, locks Owner/source, and omits availability only on intake', () => {
    const inputs = rendered({ownerIntake:true}); expect(inputs.slice(0,10).map(f=>f.fieldname)).toEqual(fields.slice(0,10))
    for(const field of ['owner_lead','inventory_type']) expect(inputs.find(f=>f.fieldname===field).read_only).toBe(1)
    for(const field of ['status','unit_photo']) expect(inputs.some(f=>f.fieldname===field)).toBe(false)
    expect(rendered({persistedOwner:'OWNER-1'}).find(f=>f.fieldname==='owner_lead').read_only).toBe(1)
    expect(rendered({}).find(f=>f.fieldname==='status').read_only).toBe(1)
    expect(rendered({isNew:true}).some(f=>f.fieldname==='unit_layout')).toBe(false)
    expect(rendered({}).some(f=>f.fieldname==='payment_sheet')).toBe(false)
  })
  it('preserves standalone locations without injecting a price or trusted state', () => {
    expect(ownerIntakePayload({owner_lead:'other',status:'Sold',listing_purpose:'For Rent',destination:'Coast',project:'',fast_selling:1,installments_status:'None',room_counts_confirmed:1})).toEqual({listing_purpose:'For Rent',destination:'Coast',project:'',fast_selling:1,installments_status:'None',room_counts_confirmed:1})
    expect(ownerIntakePayload({remaining:0,total_selling_price:100})).toEqual({remaining:0})
  })
  it('does not overwrite newer geo choices when async results arrive late', async () => {
    let finish; const call=vi.fn(()=>new Promise(resolve=>{finish=resolve})); const doc={project:'A',destination:'North'}
    const flight=syncUnitProject(doc,{},call); doc.project='B';finish({developer:'A Group',destination:'A Place'});await flight;expect(doc.destination).toBe('North')
  })
})

describe('Independent Unit purpose', () => {
  it('round trips Sale, Rent, both and the invalid empty selection without parallel flags', () => {
    for (const value of ['For Sale', 'For Rent', 'For Sale or Rent', '']) expect(listingPurposeValue(listingPurposeSides(value))).toBe(value)
    expect(ownerIntakePayload({listing_purpose:'For Sale or Rent', sale_price_status:'Approved', reentry_hold:0})).toEqual({listing_purpose:'For Sale or Rent'})
  })
  it('preserves an explicit Unit purpose and never rewrites it from Owner intent', () => {
    const data = {listing_purpose:'For Rent', owner_lead:'OWNER', inventory_type:'Resale'}
    expect(ownerIntakePayload(data, {tabs, isNew:true})).toMatchObject({listing_purpose:'For Rent'})
    expect(rendered({ownerIntake:true}).find(f=>f.fieldname==='listing_purpose')).toMatchObject({hidden:0, reqd:1})
  })
})
