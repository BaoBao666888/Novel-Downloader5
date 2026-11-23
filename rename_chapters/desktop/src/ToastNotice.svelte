<script lang="ts">
  import { toast, dismissToast, type ToastKind } from './toasts';
  let { text, kind }: { text: string; kind: ToastKind } = $props();

  $effect(() => {
    if (!text) return;
    const id = toast(kind, text);
    if (kind === 'progress' && id !== undefined) return () => dismissToast(id);
  });
</script>
