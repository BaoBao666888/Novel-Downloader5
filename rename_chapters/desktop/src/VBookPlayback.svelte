<script lang="ts">
  import type Hls from 'hls.js';
  import { isHls, toWebVtt, vbookSubtitles } from './vbook-playback';
  import { vbookFetchSubtitle } from './studio';
  import { toast } from './toasts';

  let { url, kind, mimeType, type, subtitles, headers, onError }: {
    url: string; kind: string; mimeType: string; type: string; subtitles: unknown[]; headers: Record<string, string>; onError: () => void;
  } = $props();
  let media = $state<HTMLMediaElement>();
  let tracks = $state<Array<{ src: string; label: string; language: string }>>([]);
  let loading = $state(true);

  $effect(() => {
    const element = media;
    if (!element) return;
    const source = url;
    const hlsSource = isHls(source, mimeType, type);
    const fail = onError;
    let active = true;
    let player: Hls | undefined;
    loading = hlsSource;
    if (!hlsSource || element.canPlayType('application/vnd.apple.mpegurl')) {
      element.src = source;
      loading = false;
    } else {
      void import('hls.js').then(({ default: Hls }) => {
        if (!active) return;
        loading = false;
        if (!Hls.isSupported()) { fail(); return; }
        player = new Hls({ enableWorker: false, maxBufferLength: 25 });
        player.on(Hls.Events.ERROR, (_event, details) => {
          if (active && details.fatal) fail();
        });
        player.attachMedia(element);
        player.loadSource(source);
      }).catch(() => { if (active) { loading = false; fail(); } });
    }
    return () => {
      active = false;
      player?.destroy();
      element.pause();
      element.removeAttribute('src');
      element.load();
    };
  });

  $effect(() => {
    // Use local blob tracks so subtitles do not change how the media element fetches video.
    if (kind === 'audio') return;
    const inputs = vbookSubtitles(subtitles, url, headers);
    const controller = new AbortController();
    const urls = new Set<string>();
    tracks = [];
    void Promise.allSettled(inputs.map(async input => {
      let text = input.text ?? '';
      if (input.url && (Object.keys(input.headers).length || input.url.startsWith('http:'))) {
        text = await vbookFetchSubtitle(input.url, input.headers);
      } else if (input.url) {
        const response = await fetch(input.url, { signal: controller.signal, credentials: 'omit' });
        if (!response.ok || !response.body) throw Error('Phụ đề không phản hồi.');
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        text = '';
        let bytes = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          bytes += value.byteLength;
          if (bytes > 4_000_000) {
            await reader.cancel();
            throw Error('Phụ đề quá lớn.');
          }
          text += decoder.decode(value, { stream: true });
        }
        text += decoder.decode();
      }
      const vtt = toWebVtt(text);
      if (vtt === null) throw Error('Phụ đề sai định dạng.');
      if (controller.signal.aborted) return null;
      const src = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }));
      urls.add(src);
      return { src, label: input.label, language: input.language };
    })).then(results => {
      if (controller.signal.aborted) return;
      tracks = results.flatMap(result => result.status === 'fulfilled' && result.value ? [result.value] : []);
      if (results.some(result => result.status === 'rejected')) toast('warning', 'Không tải được một số phụ đề.');
    });
    return () => {
      controller.abort();
      urls.forEach(src => URL.revokeObjectURL(src));
    };
  });
</script>

<div class="playback" aria-busy={loading}>
  {#if kind === 'audio'}
    <audio controls preload="none" bind:this={media} onerror={onError}></audio>
  {:else}
    <!-- svelte-ignore a11y_media_has_caption -->
    <video controls playsinline preload="metadata" bind:this={media} onerror={onError}>
      {#each tracks as track (track.src)}
        <track kind="subtitles" src={track.src} label={track.label} srclang={track.language} />
      {/each}
    </video>
  {/if}
</div>

<style>
  .playback { width: min(100%, 1100px); margin-inline: auto; }
  audio, video { display: block; width: 100%; border-radius: var(--radius-sm); }
  video { max-height: 75vh; background: #101216; }
</style>
