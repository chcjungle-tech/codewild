// Critical styles travel with the streamed V2 fallback. It remains readable
// before route styles or client JavaScript arrive; V1 keeps its own loader.
const criticalStyles=`
.v2-entry-loading{position:fixed;inset:0;z-index:200;box-sizing:border-box;min-width:0;height:100dvh;overflow:auto;display:grid;place-items:center;padding:clamp(20px,4vw,60px);background:linear-gradient(#03180c70,#03180cbb),url('/images/vow-v2/deep-forest-title-v3.webp') center/cover;color:#fff0ad;text-align:center;font-family:'Geist Variable','Segoe UI',sans-serif;isolation:isolate}
.v2-entry-loading *{box-sizing:border-box}.v2-entry-loading section{width:min(100%,600px);margin:auto;display:flex;flex-direction:column;align-items:center;gap:18px;padding:24px 0}
.v2-entry-loading img{display:block;width:clamp(120px,24vh,240px);height:auto;max-width:65vw;filter:drop-shadow(0 10px 25px #001b12)}
.v2-entry-loading .v2-entry-kicker{font-size:10px;letter-spacing:.22em;line-height:1.8;margin:0;color:#e9dda4}.v2-entry-loading h1{font-size:clamp(32px,4vw,56px);font-weight:750;line-height:1.15;margin:0;overflow-wrap:anywhere;color:#fff0ad}.v2-entry-loading p{font-size:14px;line-height:1.8;margin:0;color:#f4ebc2}
.v2-entry-loading .v2-entry-track{width:min(240px,70vw);height:4px;overflow:hidden;border-radius:4px;background:#b7c58c40}.v2-entry-loading .v2-entry-track span{display:block;width:40%;height:100%;background:#f3df9e;border-radius:4px;animation:v2-entry-progress 1.8s ease-in-out infinite alternate}
@keyframes v2-entry-progress{to{transform:translateX(150%)}}
@media(max-height:600px){.v2-entry-loading section{gap:12px;padding:8px 0}.v2-entry-loading img{width:110px}.v2-entry-loading h1{font-size:32px}}
@media(prefers-reduced-motion:reduce){.v2-entry-loading .v2-entry-track span{animation:none;width:100%;opacity:.7}}
@media(forced-colors:active){.v2-entry-loading{background:Canvas;color:CanvasText}.v2-entry-loading h1,.v2-entry-loading p,.v2-entry-loading .v2-entry-kicker{color:CanvasText}.v2-entry-loading .v2-entry-track{border:1px solid CanvasText}.v2-entry-loading .v2-entry-track span{background:Highlight}}
`;

export default function BubV2LoadingScreen(){
 return <div className="v2-entry-loading" role="status" aria-live="polite" aria-label="Loading VOW Day 1">
  <style>{criticalStyles}</style>
  <section><img src="/brand/vow-logo-round-v3.svg" width="240" height="240" alt=""/><p className="v2-entry-kicker">VOW · VERSION 2</p><h1>Voyage of Wilderness</h1><p>Preparing your Day 1 adventure…</p><div className="v2-entry-track" aria-hidden="true"><span/></div></section>
 </div>;
}
