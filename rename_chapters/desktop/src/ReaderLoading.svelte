<script lang="ts">
  let { message = 'Đang tải chương' }: { message?: string } = $props();
</script>

<div class="reader-loading" role="status" aria-label={message}>
  <span class="reader-spinner" aria-hidden="true"></span>
</div>

<style>
  .reader-loading { block-size: 100%; min-block-size: 64px; display: grid; place-items: center; }
</style>
