// Run from repository root: node scripts/build-hiking-profiles.cjs [catalog] [output]
const fs=require('node:fs'),path=require('node:path');
function buildProfile(route,g,p){
 const c=g.geometry?.coordinates;
 if(g.geometry?.type!=="LineString"||!Array.isArray(c)||c.length<2||!c.every(x=>Array.isArray(x)&&Number.isFinite(x[0])&&Number.isFinite(x[1])&&Math.abs(x[0])<=180&&Math.abs(x[1])<=90))throw Error("invalid geometry");
 const r=Math.PI/180,d=(a,b)=>2*6371008.8*Math.asin(Math.min(1,Math.sqrt(Math.sin((b[1]-a[1])*r/2)**2+Math.cos(a[1]*r)*Math.cos(b[1]*r)*Math.sin((b[0]-a[0])*r/2)**2)));
 let length=0;for(let i=1;i<c.length;i++){const step=d(c[i-1],c[i]);if(step>500)throw Error("geometry gap >500m");length+=step}
 const pts=p.points;
 if(p.routeId!==route.id||!Array.isArray(pts)||pts.length<2||!pts.every(x=>Number.isFinite(x.distanceMeters)&&Number.isFinite(x.elevationMeters))||!Number.isFinite(p.totalMeters))throw Error("missing profile");
 if(Math.abs(pts[0].distanceMeters)>1||Math.abs(pts.at(-1).distanceMeters-length)>Math.max(5,length*.005)||Math.abs(p.totalMeters-length)>Math.max(5,length*.005))throw Error("profile distance mismatch");
 let ascent=0,descent=0,uphill=0,downhill=0,flat=0,maxGap=0;const segments=[];
 for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],dist=b.distanceMeters-a.distanceMeters,delta=b.elevationMeters-a.elevationMeters;if(dist<=0||dist>250)throw Error("invalid sample gap");maxGap=Math.max(maxGap,dist);ascent+=Math.max(delta,0);descent+=Math.max(-delta,0);const grade=100*delta/dist,type=grade>=3?"uphill":grade<=-3?"downhill":"flat";if(type==="uphill")uphill+=dist;else if(type==="downhill")downhill+=dist;else flat+=dist;const prev=segments.at(-1);if(prev?.type===type){prev.endMeters=b.distanceMeters;prev.elevationChangeMeters+=delta}else segments.push({type,startMeters:a.distanceMeters,endMeters:b.distanceMeters,elevationChangeMeters:delta})}
 const n=x=>Math.round(x*10)/10,ready=route.geometryStatus==="verified"&&route.profileStatus==="verified"&&route.coverage!=="partial";
 return {id:route.id,name:route.name,group:route.group,via:route.via,publicationStatus:ready?"ready":route.coverage==="partial"?"partial":"reference",coverage:route.coverage??"unknown",accessStatus:route.accessStatus,notes:route.notes,source:route.source,geometryFile:route.geometryFile,profileFile:route.profileFile,distanceMeters:n(pts.at(-1).distanceMeters),ascentMeters:n(ascent),descentMeters:n(descent),uphillMeters:n(uphill),downhillMeters:n(downhill),flatMeters:n(flat),maxSampleGapMeters:n(maxGap),minElevationMeters:n(Math.min(...pts.map(x=>x.elevationMeters))),maxElevationMeters:n(Math.max(...pts.map(x=>x.elevationMeters))),points:pts,segments:segments.map(s=>({...s,elevationChangeMeters:n(s.elevationChangeMeters)}))};
}
const catalog=JSON.parse(fs.readFileSync(process.argv[2]||'data/seorak-predefined-routes.json','utf8'));
const output=process.argv[3]||'data/seorak-hiking-profiles.json';
const read=f=>{const p=path.resolve(f);if(!p.startsWith(process.cwd()+path.sep))throw Error('outside repository');return JSON.parse(fs.readFileSync(p,'utf8'))};
const routes=[],blocked=[];for(const r of catalog.routes){try{routes.push(buildProfile(r,read(r.geometryFile),read(r.profileFile)))}catch(e){blocked.push({id:r.id,name:r.name,reason:String(e)})}}
const result={schema:'baljaguk-hiking-profile-v1',mountain:catalog.mountain,gradeThresholdPercent:3,routes,blocked};fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({count:routes.length,blocked},null,2));
