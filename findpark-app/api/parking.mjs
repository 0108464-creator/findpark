const base='https://apis.data.go.kr/B553881/Parking_v1/';
const kinds=['PrkSttusInfo','PrkOprInfo','PrkRealtimeInfo'];
async function page(kind,region,key,n){
 const u=new URL(base+kind+'_v1');
 Object.entries({serviceKey:key,format:'2',numOfRows:'1000',pageNo:String(n),sidoCd:region.slice(0,2),sigunguCd:region}).forEach(([k,v])=>u.searchParams.set(k,v));
 const r=await fetch(u,{signal:AbortSignal.timeout(12000)});
 if(!r.ok)throw Error('공공데이터 응답 오류');
 const j=await r.json();
 if(String(j.resultCode)!=='0'||!Array.isArray(j[kind]))throw Error('공공데이터 조회 실패');
 return {items:j[kind],total:Number(j.totalCount)};
}
async function all(kind,region,key){
 const first=await page(kind,region,key,1);
 const count=Math.min(12,Math.ceil(first.total/Math.max(1,first.items.length)));
 const rest=await Promise.all(Array.from({length:Math.max(0,count-1)},(_,i)=>page(kind,region,key,i+2)));
 return {items:[...first.items,...rest.flatMap(x=>x.items)],partial:count*Math.max(1,first.items.length)<first.total};
}
const num=v=>v===null||v===undefined||v===''?null:Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null;
export default async function handler(req,res){
 const region=String(req.query.region||'');
 if(!/^\d{5}$/.test(region))return res.status(400).json({error:'지역 코드가 필요합니다.'});
 const key=process.env.PARKING_API_KEY;
 if(!key)return res.status(503).json({error:'서버 API 인증키 미설정'});
 try{
 const [f,o,t]=await Promise.all(kinds.map(k=>all(k,region,key)));
 const ops=new Map(o.items.map(x=>[x.prk_center_id,x])), live=new Map(t.items.map(x=>[x.prk_center_id,x]));
 const day=new Date().toLocaleDateString('en-US',{weekday:'long',timeZone:'Asia/Seoul'});
 const lots=f.items.map(x=>{
 const op=ops.get(x.prk_center_id),rt=live.get(x.prk_center_id),b=op?.basic_info,h=op?.[day];
 const total=num(rt?.pkfc_ParkingLots_total)??num(x.prk_cmprt_co),free=num(rt?.pkfc_Available_ParkingLots_total);
 const fmt=s=>String(s).slice(0,2)+':'+String(s).slice(2,4);
 return {id:x.prk_center_id,name:x.prk_plce_nm,lat:num(x.prk_plce_entrc_la),lon:num(x.prk_plce_entrc_lo),total,free:free!==null&&total!==null&&free<=total?free:null,fee:String(x.parkng_chrge_se)==='1'?0:num(b?.parking_chrge_bs_chrge),feeMinutes:num(b?.parking_chrge_bs_time),hours:h?.opertn_start_time&&h?.opertn_end_time?fmt(h.opertn_start_time)+'–'+fmt(h.opertn_end_time):'미확인',source:'public',updated:'공공 API 조회 시각 '+new Date().toISOString()+' · 원천 갱신 시각 미제공',access:x.prk_manage_agent_nm+' · '+x.prk_plce_adres};
 }).filter(x=>x.lat>=33&&x.lat<=39&&x.lon>=124&&x.lon<=132);
 res.setHeader('Cache-Control','s-maxage=120, stale-while-revalidate=60');
 return res.status(200).json({lots,partial:f.partial||o.partial||t.partial});
 }catch{return res.status(502).json({error:'공공데이터 조회 실패. 잠시 후 다시 시도하세요.'})}
}
