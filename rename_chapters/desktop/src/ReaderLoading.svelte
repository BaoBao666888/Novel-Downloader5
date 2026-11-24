<script lang="ts">
  let { message = 'Đang tải chương' }: { message?: string } = $props();
</script>

<div class="reader-loading" role="status" aria-label={message}>
  <span class="reader-spinner" aria-hidden="true"></span>
</div>

<style>
  .reader-loading { min-block-size: min(40vh, 280px); display: grid; place-items: center; }
</style>
