<script lang="ts">
	import Button from '$lib/components/ui/button/button.svelte';
	import * as Dialog from '$lib/components/ui/dialog/index';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Label } from '$lib/components/ui/label/index.js';

	// ________ props_______________________________
	let {
		open = $bindable(false),
		color = $bindable('#1a1a1a')
	}: {
		open: boolean;
		color: string;
	} = $props();

	//______________color variables____________________________________
	const HEX_REGEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
	let pickerColor = $state('#1a1a1a');
	let hexInput = $state('#1a1a1a');

	//___________effect___________________
	// reset draft values each time the dialog opens
	$effect(() => {
		if (open) {
			const initial = toLongHex(color) ?? '#1a1a1a';
			pickerColor = initial;
			hexInput = initial;
		}
	});

	// ________derived__________________________________
	const isHexValid = $derived(HEX_REGEX.test(normalizeHex(hexInput)));

	//________functions_________________________________
	function normalizeHex(value: string) {
		const trimmed = value.trim();
		return trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
	}

	// native <input type="color"> only accepts #rrggbb
	function toLongHex(value: string) {
		const hex = normalizeHex(value).toLowerCase();
		if (!HEX_REGEX.test(hex)) return null;
		if (hex.length === 4) {
			return `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
		}
		return hex;
	}

	function onPickerInput(e: Event) {
		const value = (e.currentTarget as HTMLInputElement).value;
		pickerColor = value;
		hexInput = value;
	}

	function onHexInput() {
		const long = toLongHex(hexInput);
		if (long) pickerColor = long;
	}

	function apply() {
		const long = toLongHex(hexInput);
		if (!long) return;
		color = long;
		open = false;
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="gap-0 p-0 sm:max-w-sm">
		<Dialog.Header class="px-6 pt-6 pb-4">
			<Dialog.Title>Custom color</Dialog.Title>
			<Dialog.Description class="text-xs">
				Pick a color or enter a hex code for your brand.
			</Dialog.Description>
		</Dialog.Header>

		<div class="flex flex-col gap-4 px-6 pb-6">
			<label
				class="relative block h-36 w-full cursor-pointer overflow-hidden rounded-lg border"
				style="background-color: {pickerColor};"
			>
				<input
					type="color"
					value={pickerColor}
					oninput={onPickerInput}
					class="absolute inset-0 h-full w-full cursor-pointer opacity-0"
					aria-label="Color picker"
				/>
				<span
					class="absolute right-2 bottom-2 rounded bg-black/50 px-2 py-0.5 text-[10px] text-white"
				>
					Click to pick
				</span>
			</label>

			<div class="flex flex-col gap-1.5">
				<Label for="brand-hex" class="text-xs">Hex code</Label>
				<div class="flex items-center gap-2">
					<span
						class="size-8 shrink-0 rounded-md border"
						style="background-color: {isHexValid ? normalizeHex(hexInput) : 'transparent'};"
					></span>
					<Input
						id="brand-hex"
						bind:value={hexInput}
						oninput={onHexInput}
						onkeydown={(e) => e.key === 'Enter' && apply()}
						placeholder="#1a1a1a"
						maxlength={7}
						aria-invalid={!isHexValid}
						class="font-mono uppercase"
					/>
				</div>
				{#if !isHexValid}
					<p class="text-xs text-destructive">Enter a valid hex code, e.g. #1A1A1A or #FFF.</p>
				{/if}
			</div>
		</div>

		<Dialog.Footer class="border-t px-6 py-4">
			<Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
			<Button onclick={apply} disabled={!isHexValid}>Apply</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
