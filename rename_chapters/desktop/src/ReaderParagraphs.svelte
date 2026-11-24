<script lang="ts">
  let { text }: { text: string } = $props();
  const parts = $derived(text.match(/[^\r\n]+|[\r\n]+/g) ?? []);
</script>

{#each parts as part}{#if /^[\r\n]/.test(part)}<span hidden>{part}</span>{:else}<span class="reader-paragraph">{part}</span>{/if}{/each}
