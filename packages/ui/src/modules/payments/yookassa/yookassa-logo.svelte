<!--
	A simple mark for YooKassa in lists and dialogs: the "ЮK" initials on YooKassa's blue.
	Not YooKassa's own logo; swap in the official asset if one is added to the project.
-->
<script lang="ts">
	let { class: className = 'size-6' }: { class?: string } = $props();
</script>

<svg
	xmlns="http://www.w3.org/2000/svg"
	viewBox="0 0 32 32"
	class={className}
	role="img"
	aria-label="YooKassa"
>
	<rect width="32" height="32" rx="7" fill="#0070F0" />
	<text
		x="16"
		y="21"
		text-anchor="middle"
		font-family="Inter, ui-sans-serif, system-ui, sans-serif"
		font-size="13"
		font-weight="700"
		fill="#fff">ЮK</text
	>
</svg>
