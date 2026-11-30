<script module lang="ts">
  const paths = {
    home: 'M3 10 12 3l9 7 M5 9v12h5v-7h4v7h5V9',
    library: 'M4 5h4v14H4z M8 19h5V5H8 M15 6l4-1 4 13-4 1z',
    ocr: 'M3 8V4h4 M17 4h4v4 M21 16v4h-4 M7 20H3v-4 M7 9h10 M12 9v7 M9 16h6',
    edit: 'm4 16 11-11 4 4L8 20l-5 1z M13 7l4 4 M12 20h8',
    files: 'M3 19V5h7l2 3h9v11z',
    browser: 'M21 12a9 9 0 1 0-18 0 9 9 0 0 0 18 0z M3 12h18 M12 3a15 15 0 0 0 0 18 15 15 0 0 0 0-18z',
    wikidich: 'M4 4h12a2 2 0 0 1 2 2v12H6a2 2 0 0 0 0 4h13 M4 4v16 M8 8h6 M8 12h4',
    settings: 'M10 3h4l.7 2.5 2 .9 2.3-1.2 2 3.5-1.8 1.8v3l1.8 1.8-2 3.5-2.3-1.2-2 .9L14 21h-4l-.7-2.5-2-.9L5 18.8l-2-3.5 1.8-1.8v-3L3 8.7l2-3.5 2.3 1.2 2-.9z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    sun: 'M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l2 2 M17 17l2 2 M19 5l-2 2 M7 17l-2 2 M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0z',
    moon: 'M20 15a8.5 8.5 0 0 1-11-11 8.5 8.5 0 1 0 11 11z',
    history: 'M3 11a9 9 0 1 1 2 7 M3 5v6h6 M12 7v5l3 2',
    sort: 'M8 4v16m-4-4 4 4 4-4M16 20V4m-4 4 4-4 4 4',
    sliders: 'M4 7h6 M14 7h6 M4 17h10 M18 17h2 M10 4v6 M14 14v6',
    rename: 'M4 5h6 M4 19h6 M7 5v14 M13 8h7 M13 16h7',
    line: 'M4 6h16 M4 12h10 M4 18h13 M4 9v6',
    split: 'M5 4h6v6H5z M13 14h6v6h-6z M4 16 16 4 M8 20l12-12',
    text: 'M4 4h16 M4 9h16 M4 14h10 M4 19h13',
    list: 'M8 6h13 M8 12h13 M8 18h13 M3.5 6h.1 M3.5 12h.1 M3.5 18h.1',
    chat: 'M20 11.5a7.5 7.5 0 0 1-7.5 7.5H8l-4 2v-5a7.5 7.5 0 0 1 6.5-12h2a7.5 7.5 0 0 1 7.5 7.5z M8 10h8 M8 14h5',
    send: 'M3 4l18 8-18 8 4-8z M7 12h14',
    translate: 'M3 6h11 M8.5 3.5V6 M5.5 9c1.2 3 3.4 5.2 6.1 6.5 M11.7 6c-.8 4-3.5 7.4-7.7 9.5 M13.5 21 18 11l4.5 10 M15.2 17.5h5.5',
    archive: 'M4 8v12h16V8 M3 4h18v4H3z M10 12h4',
    merge: 'M5 4v7a4 4 0 0 0 4 4h5 M5 20v-1a4 4 0 0 1 4-4h10 M15 11l4 4-4 4',
    reader: 'M12 6a9 9 0 0 0-9-2v14a9 9 0 0 1 9 2 9 9 0 0 1 9-2V4a9 9 0 0 0-9 2v14',
    download: 'M12 3v11 M8 10l4 4 4-4 M4 16v4h16v-4',
    storage: 'M20 6c0 4-16 4-16 0s16-4 16 0z M4 6v12c0 4 16 4 16 0V6 M4 12c0 4 16 4 16 0',
    runtime: 'M3 5h18v14H3z M7 9l3 3-3 3 M13 15h4',
    pin: 'm9 3 9 9-3 1-3 4-5-5 4-3z M9 15l-6 6',
    pinned: 'm9 3 9 9-3 1-3 4-5-5 4-3z M9 15l-6 6 M10 11l3 3 M12 9l3 3',
    external: 'M13 4h7v7 M20 4l-9 9 M9 5H4v15h15v-5',
    trash: 'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 10v7 M14 10v7',
    fullscreen: 'M9 4H4v5 M15 4h5v5 M20 15v5h-5 M4 15v5h5',
    shrink: 'M4 9h5V4 M20 9h-5V4 M15 20v-5h5 M4 15h5v5',
    warning: 'M12 8v5 M12 16v.1 M12 3l10 17H2z',
    close: 'm6 6 12 12 M18 6 6 18',
    headphones: 'M4 14v-2a8 8 0 0 1 16 0v2 M4 13h2a2 2 0 0 1 2 2v4H6a2 2 0 0 1-2-2z M20 13h-2a2 2 0 0 0-2 2v4h2a2 2 0 0 0 2-2z',
    clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z M12 6v6l4 2',
    swap: 'M4 8h15l-3-3m3 3-3 3M20 16H5l3-3m-3 3 3 3',
    copy: 'M8 7V3h13v13h-4 M4 7h13v14H4z',
    save: 'M4 4h13l3 3v13H4z M8 4v6h8V4 M8 20v-6h8v6',
    plus: 'M12 5v14 M5 12h14',
    minus: 'M5 12h14',
    check: 'm5 12 4 4L19 6',
    eye: 'M2 12s3-6 10-6 10 6 10 6-3 6-10 6-10-6-10-6z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    more: '',
    back: 'M20 12H4 M11 5l-7 7 7 7',
    forward_nav: 'M4 12h16 M13 5l7 7-7 7',
    chevron: 'm9 6 6 6-6 6',
    refresh: 'M20 5v5h-5 M4 19v-5h5 M4.8 8a8 8 0 0 1 13.4-1.5L20 10 M19.2 16a8 8 0 0 1-13.4 1.5L4 14',
    crown: 'm3 7 5 4 4-6 4 6 5-4-2 11H5z',
    bookmark: 'M6 3h12v18l-6-4-6 4z',
    pause: 'M9 5H6v14h3z M18 5h-3v14h3z',
    volume: 'M3 9v6h4l5 4V5L7 9z M15 8a5 5 0 0 1 0 8 M18 5a9 9 0 0 1 0 14',
    mute: 'M3 9v6h4l5 4V5L7 9z M16 9l5 6 M21 9l-5 6',
    captions: 'M3 5h18v14H3z M10 10H7v4h3 M17 10h-3v4h3',
    music: 'M9 17V6l12-3v11 M9 17a3 2 0 1 1-6 0 3 2 0 0 1 6 0z M21 14a3 2 0 1 1-6 0 3 2 0 0 1 6 0z',
    skipback: 'M5 5v14 M19 5 8 12l11 7z',
    skipnext: 'M19 5v14 M5 5l11 7-11 7z',
    rewind: 'M5 4v5h5 M5 9a8 8 0 1 1 0 6',
    forward: 'M19 4v5h-5 M19 9a8 8 0 1 0 0 6',
    shuffle: 'M4 6h2c5 0 7 12 12 12h2 M16 14l4 4-4 4 M4 18h2c2 0 3-2 4-4 M14 8c1-1 2-2 4-2h2 M16 2l4 4-4 4',
    repeat: 'M4 11V8a2 2 0 0 1 2-2h13 M16 3l3 3-3 3 M20 13v3a2 2 0 0 1-2 2H5 M8 15l-3 3 3 3',
    play: 'm8 4 12 8-12 8z',
    link: 'm10 14 4-4 M8 16l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0 M13 17a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-1 1',
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M20 20l-4.2-4.2',
    shield: 'M12 3 5 6v6c0 5 3.5 8 7 9 3.5-1 7-4 7-9V6z M9.5 12l2 2 3.5-4',
    layers: 'm12 3 9 4.5-9 4.5-9-4.5z M3 12l9 4.5 9-4.5 M3 16.5 12 21l9-4.5',
    pip: 'M3 5h18v14H3z M12 12h7v5h-7z',
    lyrics: 'M4 6h12 M4 11h9 M4 16h7 M16 18V9l5-1.5V16 M16 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
    image: 'M3 5h18v14H3z M8.5 10a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z M4 17l5-5 4 4 3-3 4 4',
    film: 'M3 5h18v14H3z M7 5v14 M17 5v14 M3 9h4 M3 15h4 M17 9h4 M17 15h4',
    info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 11v5 M12 8v.1',
    globe: 'M21 12a9 9 0 1 0-18 0 9 9 0 0 0 18 0z M3 12h18 M12 3a15 15 0 0 0 0 18 15 15 0 0 0 0-18z',
    account: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M4 21v-2a7 7 0 0 1 7-7h2a7 7 0 0 1 7 7v2',
    upload: 'M12 16V3m-5 5 5-5 5 5 M4 16v4h16v-4',
    panel: 'M3 5h18v14H3z M9 5v14 M16 9l-3 3 3 3',
    puzzle: 'M4 9V6a2 2 0 0 1 2-2h3a2.5 2.5 0 1 1 5 0h3a2 2 0 0 1 2 2v3a2.5 2.5 0 1 1 0 5v4a2 2 0 0 1-2 2h-4a2.5 2.5 0 1 0-5 0H6a2 2 0 0 1-2-2v-4a2.5 2.5 0 1 0 0-5z',
  } as const;

  export type IconName = keyof typeof paths;
</script>

<script lang="ts">
  let { name, size = 20 }: { name: IconName; size?: number } = $props();
</script>

<svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
  stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
  {#if name === 'more'}
    <circle cx="12" cy="5" r="1.55" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.55" fill="currentColor" stroke="none" />
    <circle cx="12" cy="19" r="1.55" fill="currentColor" stroke="none" />
  {:else}
    <path d={paths[name]} />
  {/if}
</svg>

<style>
  svg {
    display: block;
    flex-shrink: 0;
  }
</style>
