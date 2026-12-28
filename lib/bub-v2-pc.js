// Device presentation policy only; normal server role/session checks still apply.
export function v2PcScreen({userAgent="",platform="",mobile=false,touchPoints=0,width=0,height=0}={}){
  const handheld=mobile||/Android|iPhone|iPad|iPod|Mobile|Silk|Kindle|IEMobile/i.test(userAgent)||(platform==="MacIntel"&&touchPoints>1);
  if(handheld)return "mobile";
  if(width<1024||height<600)return "small-window";
  return "ready";
}
