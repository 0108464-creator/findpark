export type Place={name:string;lat:number;lon:number;category:string;region?:string};
export type Lot={id:string;name:string;lat:number;lon:number;total:number|null;free:number|null;fee:number|null;hours:string;feeMinutes?:number|null;source:'demo'|'osm'|'public';updated:string;distance:number;access:string};
export const places:Place[]=[{name:'한남대학교',region:'30230',lat:36.3539,lon:127.4237,category:'대학교'},{name:'대전역',region:'30110',lat:36.3327,lon:127.4347,category:'교통시설'},{name:'대전시청',region:'30170',lat:36.3504,lon:127.3848,category:'관공서'},{name:'서울역',region:'11140',lat:37.5547,lon:126.9707,category:'교통시설'},{name:'부산역',region:'26170',lat:35.1152,lon:129.0415,category:'교통시설'},{name:'세종시청',region:'36110',lat:36.4801,lon:127.289,category:'관공서'}];
export const distance=(a:Place,b:{lat:number;lon:number})=>{const rad=Math.PI/180;const x=Math.sin((b.lat-a.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((b.lon-a.lon)*rad/2)**2;return Math.round(6371000*2*Math.asin(Math.sqrt(x)))};
export function demo(p:Place):Lot[]{return [{n:'정문 앞 주차장',x:0.0005,y:0.0002,t:60,f:0,c:0},{n:'방문객 제1주차장',x:-0.0016,y:0.0013,t:100,f:28,c:1000},{n:'인근 공영주차장',x:0.0025,y:-0.0019,t:80,f:5,c:500},{n:'외곽 제2주차장',x:-0.0034,y:-0.0024,t:150,f:65,c:1500},{n:'인근 제휴 주차장',x:0.003,y:0.0015,t:40,f:null,c:null}].map((v,i)=>{const lat=p.lat+v.x,lon=p.lon+v.y;return {id:p.name+i,name:p.name+' '+v.n,lat,lon,total:v.t,free:v.f,fee:v.c,hours:'08:00–22:00 (가상)',source:'demo',updated:'고정 시연 데이터',distance:distance(p,{lat,lon}),access:'시연용 가상 장소'}})}
export const status=(l:Lot)=>l.free===null?'정보 없음':l.free===0?'만차':l.free/(l.total||1)<.15?'혼잡':'여유';
export const score=(l:Lot)=>l.free===null||l.free===0?-1:Math.round(60*Math.min(l.free/25,1)+30*Math.max(0,1-l.distance/1200)+10*(1-Math.min((l.fee??3000)/3000,1)));
export const formatFee=(l:Lot)=>l.fee===null?'요금 미확인':l.fee===0?'무료':l.fee.toLocaleString()+'원 / '+(l.feeMinutes??(l.source==='demo'?30:'기본'))+'분';

// Explicitly hypothetical travel scenario: same approach distance for all lots,
// local vehicle speed 20 km/h, walking 70 m/min, parking wait by demo occupancy.
export function arrival(l:Lot,approachKm:number){
 if(l.free===null)return null;
 const drive=Math.ceil((approachKm+l.distance/1000)/20*60);
 const walk=Math.max(1,Math.ceil(l.distance*1.25/70));
 const wait=l.free===0?14:status(l)==='혼잡'?5:1;
 return {drive,walk,wait,total:drive+walk+wait};
}
export function plans(lots:Lot[],km:number){return lots.filter(l=>(l.free??0)>0).map(l=>({lot:l,time:arrival(l,km)!})).sort((a,b)=>a.time.total-b.time.total||score(b.lot)-score(a.lot)).slice(0,3)}
