<script lang="ts" module>
  import { invoke } from '@tauri-apps/api/core';
  import { countSourceWords, visitDetail, type Visit } from './chapter-visits';

  const visible = new Map<Element, () => void>();
  let observer: IntersectionObserver | undefined;
  let pending = Promise.resolve();
  function whenVisible(node: HTMLElement, run: () => void) {
    observer ??= new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        visible.get(entry.target)?.();
        observer?.unobserve(entry.target);
      }
    });
    visible.set(node, run);
    observer.observe(node);
    return { destroy() { observer?.unobserve(node); visible.delete(node); } };
  }
</script>
<script lang="ts">
  let { book, chapter, kind, visit, declared }: {
    book: string; chapter: string; kind?: string; visit?: Visit; declared?: number;
  } = $props();
  let node = $state<HTMLElement>();
  let seen = $state(false);
  let measured = $state<number>();
  $effect(() => {
    const identity = { book, chapter, kind };
    const already = declared ?? visit?.words;
    measured = undefined;
    if (!seen || !node || already != null || !identity.book || ['audio','video','comic','short','stream'].includes(kind ?? '')) return;
    const element = node;
    let live = true;
    pending = pending.then(async () => {
      if (!live || !element.checkVisibility()) return;
      const raw = await invoke<string | null>('toc_source_text', identity);
      if (live && raw != null) measured = countSourceWords(raw);
    }).catch(() => {});
    return () => { live = false; };
  });
</script>
<small bind:this={node} use:whenVisible={() => { seen = true; }}>{visitDetail(visit, declared ?? measured)}</small>
