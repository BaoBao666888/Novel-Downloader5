<script lang="ts">
  import StudioIcon from './StudioIcon.svelte';
  import { activityDate, readingTime, type Activity, type DayTime } from './reading-time.svelte';

  const groups: { key: Activity; label: string }[] = [
    { key: 'read', label: 'Đọc' }, { key: 'watch', label: 'Xem' }, { key: 'listen', label: 'Nghe' },
  ];
  const sum = (values?: DayTime) => values ? groups.reduce((total, item) => total + values[item.key], 0) : 0;
  const format = (ms: number) => {
    const minutes = Math.floor(ms / 60_000);
    if (ms && !minutes) return 'Dưới 1 phút';
    const hours = Math.floor(minutes / 60);
    return hours ? `${hours} giờ ${minutes % 60} phút` : `${minutes} phút`;
  };
  const recent = $derived.by(() => Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));
    const key = activityDate(date);
    const values = $readingTime.days[key];
    return { key, label: new Intl.DateTimeFormat('vi', { weekday: 'short' }).format(date), values, total: sum(values) };
  }));
  const max = $derived(Math.max(60_000, ...recent.map(day => day.total)));
</script>

<section class="activity-card" aria-label="Thời gian đọc, xem và nghe">
  <div class="activity-overview">
    <div class="activity-title"><StudioIcon name="history" size={17}/> <h2>Thời gian sử dụng</h2></div>
    <strong class="num">{format(sum($readingTime.total))}</strong>
    <div class="activity-legend">
      {#each groups as group}
        <span><i class={group.key}></i>{group.label} <b class="num">{format($readingTime.total[group.key])}</b></span>
      {/each}
    </div>
  </div>
  <figure aria-label="Thời gian sử dụng trong 7 ngày gần nhất">
    <figcaption>7 ngày gần nhất</figcaption>
    <ol>
      {#each recent as day (day.key)}
        <li title={day.label + ' · ' + format(day.total)} aria-label={day.label + ' · ' + format(day.total)}>
          <div class="day-track">
            <div class="day-bar" style:block-size={day.total ? Math.max(4, day.total / max * 100) + '%' : '0%'}>
              {#each groups as group}<span class={group.key} style:flex-grow={day.values?.[group.key] ?? 0}></span>{/each}
            </div>
          </div>
          <small>{day.label}</small>
        </li>
      {/each}
    </ol>
  </figure>
</section>

<style>
  .activity-card { display: grid; grid-template-columns: minmax(0, 1fr) minmax(190px, .75fr); gap: 18px; padding: 16px; border: 1px solid var(--line); border-radius: var(--radius-md); background: var(--sheet); }
  .activity-overview, figure { display: grid; gap: 9px; margin: 0; align-content: start; }
  .activity-title, .activity-legend, .activity-legend span { display: flex; gap: 7px; align-items: center; }
  .activity-title { color: var(--muted); }
  h2 { margin: 0; font-size: .93rem; }
  strong { color: var(--ink); font-size: clamp(1.5rem, 2.8vw, 2rem); line-height: 1.15; }
  .activity-legend { flex-wrap: wrap; gap: 6px 13px; color: var(--muted); font-size: .77rem; }
  .activity-legend i { width: 7px; height: 7px; border-radius: 50%; }
  .read { background: var(--accent); }
  .watch { background: color-mix(in srgb, var(--accent) 50%, var(--ink)); }
  .listen { background: color-mix(in srgb, var(--accent) 55%, var(--sheet)); }
  figcaption { font-weight: 650; font-size: .8rem; color: var(--muted); }
  ol { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); padding: 0; margin: 0; gap: 6px; list-style: none; text-align: center; }
  li { display: grid; gap: 4px; min-width: 0; justify-items: center; color: var(--muted); }
  .day-track { position: relative; display: grid; width: 100%; max-width: 26px; height: 62px; align-items: end; background: var(--inset); border-radius: 4px; overflow: hidden; }
  .day-bar { display: flex; flex-direction: column-reverse; overflow: hidden; border-radius: 3px 3px 0 0; }
  .day-bar span { flex-basis: 0; }
  @media (max-width: 550px) { .activity-card { grid-template-columns: 1fr; gap: 12px; } }
</style>
