<script>
  let { name, nav, current, body, legalName } = $props();
  const home = $derived(current === 'home');
</script>

<a class="skip" href="#main">Skip to content</a>
{#if !home}
  <header><a href="/">{name}</a></header>
{/if}
<main id="main">
  {#if home}
    <h1>{name}</h1>
  {/if}
  <!-- Only checked-in page fragments are rendered here. -->
  {@html body}
</main>
<nav aria-label="Directory">
  {#each nav as item}
    {#if item.id !== current}
      <a href={item.href}>{item.label}<span aria-hidden="true">→</span></a>
    {/if}
  {/each}
</nav>
<footer>
  <div>{legalName}</div>
  <a href="/privacy/">Privacy</a>
  <a href="/terms/">Website Terms</a>
</footer>
