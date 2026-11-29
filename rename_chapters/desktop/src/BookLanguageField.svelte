<script lang="ts">
  let { value = $bindable('') }: { value?: string } = $props();
  const languages = [
    ['','Tự nhận diện'], ['zh-Hans','Tiếng Trung giản thể'], ['zh-Hant','Tiếng Trung phồn thể'],
    ['zh','Tiếng Trung'], ['vi','Tiếng Việt'], ['en','Tiếng Anh'], ['ja','Tiếng Nhật'],
    ['ko','Tiếng Hàn'], ['th','Tiếng Thái'], ['id','Tiếng Indonesia'], ['fr','Tiếng Pháp'],
    ['de','Tiếng Đức'], ['es','Tiếng Tây Ban Nha'], ['ru','Tiếng Nga'], ['und','Khác'],
  ];
</script>

<label>Ngôn ngữ gốc
  <select bind:value>
    {#each languages as [tag, label] (tag)}<option value={tag}>{label}</option>{/each}
    {#if value && !languages.some(([tag]) => tag === value)}<option {value}>{value}</option>{/if}
  </select>
</label>

<style>
  label { display: grid; gap: .3rem; }
  select { width: 100%; min-width: 0; }
</style>
