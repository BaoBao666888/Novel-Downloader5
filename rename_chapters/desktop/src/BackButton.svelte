<script lang="ts">
  import StudioIcon from './StudioIcon.svelte';

  let { onclick, disabled = false, label = 'Quay lại' }: {
    onclick: () => void; disabled?: boolean; label?: string;
  } = $props();
</script>

<button type="button" class="studio-icon-btn" aria-label={label} title={label} {disabled} {onclick}>
  <StudioIcon name="back" />
</button>
