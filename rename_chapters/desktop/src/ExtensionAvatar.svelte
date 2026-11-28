<script lang="ts">
  let { url, initials }: { url: string; initials: string } = $props();
  let failed = $state('');
  const valid = $derived(url !== failed && /^(?:https:\/\/|data:image\/(?:png|jpeg|gif|webp|ico|x-icon|vnd\.microsoft\.icon);base64,)/i.test(url));
</script>

<span class="ext-avatar" aria-hidden="true">
  {#if valid}
    <img src={url} alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"
      onerror={() => { failed = url; }} />
  {:else}
    {initials}
  {/if}
</span>

<style>
  .ext-avatar {
    width: 38px; height: 38px; flex: 0 0 38px; overflow: hidden;
    border-radius: var(--radius-sm); display: grid; place-items: center;
    font-size: 13px; font-weight: 700; letter-spacing: .02em;
    color: var(--accent); background: var(--accent-soft);
    border: 1px solid color-mix(in srgb, var(--accent) 26%, var(--line));
  }
  .ext-avatar:has(img) { background: transparent; border-color: transparent; }
  img { width: 100%; height: 100%; object-fit: contain; }
</style>
