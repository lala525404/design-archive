import React from "react";
import assert from "node:assert/strict";
import {renderToStaticMarkup as render} from "react-dom/server";
import {localWorks, saveLocal, type Phase} from "../src/lib/localWorks";
import {INITIAL_ASSETS, INITIAL_SAN_DOLL_FONTS} from "../src/data/sampleAssets";
import {AdminView} from "../src/views/AdminView";
import {LicenseManagementView} from "../src/views/LicenseManagementView";
const store=new Map<string,string>();
Object.defineProperty(globalThis,"sessionStorage",{value:{getItem:(key:string)=>store.get(key),setItem:(key:string,val:string)=>store.set(key,val)}});
for(const kind of ["course","design"] as const){
 const draft={kind,title:"첫 작업",notes:"기획",assignee:null,feedback:"",phase:"draft" as Phase,snapshot:{text:"초안"}};
 const start=saveLocal("a",draft);
 let last=start;
 for(const phase of ["requested","working","review","revision","working","review","approved"] as const){
 last=saveLocal("a",{...draft,phase,assignee:"테스트",feedback:"수정",snapshot:{text:phase}},last);
 assert.equal(localWorks("a")[0].phase,phase);
 }
 assert.equal(last.number,start.number);assert.equal(last.revision,8);
 assert.deepEqual(localWorks("a")[0].snapshot,{text:"approved"});
 assert.throws(()=>saveLocal("a",draft,start));
 assert.throws(()=>saveLocal("b",draft,last));
 assert.notEqual(saveLocal("a",draft).number,last.number);
}
assert.equal(localWorks("b").length,0);
assert.equal(localWorks("a").length,4);
const noop=()=>{};
const admin=render(<AdminView assets={INITIAL_ASSETS} onBack={noop} onNavigate={noop} onSelectAsset={noop}/>);
assert.equal(admin.match(/metric-link/g)?.length,3);
const license=(assets:typeof INITIAL_ASSETS)=>render(<LicenseManagementView fonts={INITIAL_SAN_DOLL_FONTS} assets={assets} onBack={noop} onOpenMenu={noop} onSelectAsset={noop}/>);
assert.ok(license(INITIAL_ASSETS).includes("산돌 격동고딕 사용 파일 상세 보기"));
assert.equal((license(INITIAL_ASSETS).match(/<dd>1건/g)||[]).length,3);
assert.equal((license([]).match(/<dd>0건/g)||[]).length,5);
console.log("PASS local snapshots, copy, revision checks, account isolation, admin actions and font counts");
