<script lang="ts">
  import { defaultRegion, type FrameRegion } from './video-frame-captions';
  let { video, region = $bindable(), locked }: { video: HTMLVideoElement; region: FrameRegion; locked: boolean } = $props();
  let preview = $state<HTMLCanvasElement>();
  let drag: { x:number; y:number; id:number } | undefined;
  export function showFrame(player: HTMLVideoElement) {
    const canvas=preview, ctx=canvas?.getContext('2d');
    if (!canvas || !ctx || !player.videoWidth || player.readyState < 2) return;
    const height=Math.max(1, Math.round(640 * player.videoHeight / player.videoWidth));
    if (canvas.height !== height) canvas.height=height;
    ctx.drawImage(player,0,0,640,height);
  }
  $effect(() => {
    const player=video;
    if (!preview || locked) return;
    showFrame(player);
    const timer=setInterval(()=>showFrame(player),350);
    return ()=>clearInterval(timer);
  });
  function point(e:PointerEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const bound = (v:number) => Math.max(0,Math.min(1,v));
    return {x:bound((e.clientX-r.left)/r.width), y:bound((e.clientY-r.top)/r.height)};
  }
  function move(e:PointerEvent) {
    if (locked || drag?.id !== e.pointerId) return;
    const p = point(e), w = Math.abs(p.x-drag.x), h = Math.abs(p.y-drag.y);
    if (w >= .04 && h >= .04) region = {x:Math.min(p.x,drag.x),y:Math.min(p.y,drag.y),w,h};
  }
</script>
<figure>
  <div class="frame" role="img" aria-label="Khung hình và vùng nhận chữ" style:touch-action={locked ? 'auto' : 'none'}
    onpointerdown={e => {if (!locked) {drag={...point(e),id:e.pointerId}; e.currentTarget.setPointerCapture(e.pointerId);}}}
    onpointermove={move} onpointerup={e => {move(e);drag=undefined;}} onpointercancel={()=>drag=undefined}>
    <canvas width="640" height="360" bind:this={preview}></canvas>
    <i style:left={region.x*100+'%'} style:top={region.y*100+'%'} style:width={region.w*100+'%'} style:height={region.h*100+'%'}></i>
  </div>
  {#if !locked}<figcaption>Kéo trên ảnh để khoanh vùng chữ.
    <button type="button" onclick={()=>region={...defaultRegion}}>Phía dưới</button>
    <button type="button" onclick={()=>region={x:0,y:0,w:1,h:1}}>Toàn hình</button></figcaption>{/if}
</figure>
<style>
  figure { margin:0; display:grid; justify-items:start; gap:5px; }
  .frame { position:relative; overflow:hidden; border-radius:6px; background:#14181f; max-width:100%; }
  canvas { display:block; width:auto; max-width:100%; height:auto; max-height:clamp(210px, 38dvh, 350px); }
  i { position:absolute; box-sizing:border-box; border:2px solid #83ebc6; box-shadow:0 0 0 200px #0006; pointer-events:none; }
  figcaption { color:var(--muted); font-size:.85rem; } button { color:var(--accent); background:transparent; border:0; }
</style>
