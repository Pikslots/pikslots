<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import { intlLocale } from '$lib/i18n/locale';
	import * as Popover from '$lib/components/ui/popover/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import { Calendar } from '$lib/components/ui/calendar/index.js';
	import type { DateValue } from '@internationalized/date';
	import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
	import { clampCount, repeatUntil, type TimeoffRepeatEnd } from './timeoff-repeat';

	let { end = $bindable(), startDate }: { end: TimeoffRepeatEnd; startDate: DateValue } = $props();

	const id = $props.id();
	const until = $derived(repeatUntil(end, startDate));
	let untilOpen = $state(false);

	function formatDate(value: DateValue) {
		return value.toDate('UTC').toLocaleDateString(intlLocale('en-GB'), {
			day: 'numeric',
			month: 'short',
			year: 'numeric',
			timeZone: 'UTC'
		});
	}
</script>

<fieldset class="flex flex-col gap-2 bg-muted/50 p-4 text-xs">
	<legend class="sr-only">{m.timeoff_repeat_end()}</legend>
	<span class="pb-1 font-medium" aria-hidden="true">{m.timeoff_repeat_end()}</span>

	<label class="flex h-8 w-fit cursor-pointer items-center gap-2">
		<input type="radio" name={id} value="never" bind:group={end.type} class="accent-primary" />
		{m.timeoff_repeat_end_never()}
	</label>

	<div class="flex items-center gap-2">
		<label class="flex h-8 cursor-pointer items-center gap-2">
			<input type="radio" name={id} value="on" bind:group={end.type} class="accent-primary" />
			{m.timeoff_repeat_end_on()}
		</label>
		<Popover.Root bind:open={untilOpen}>
			<Popover.Trigger>
				{#snippet child({ props })}
					<Button
						{...props}
						variant="outline"
						class="font-normal"
						aria-label="{m.timeoff_repeat_end_on()} {formatDate(until)}"
						disabled={end.type !== 'on'}
					>
						{formatDate(until)}
						<ChevronDownIcon class="text-muted-foreground" />
					</Button>
				{/snippet}
			</Popover.Trigger>
			<Popover.Content class="w-auto p-0" align="start">
				<Calendar
					type="single"
					value={until}
					captionLayout="dropdown"
					minValue={startDate}
					onValueChange={(value) => {
						if (!value) return;
						end.until = value;
						untilOpen = false;
					}}
				/>
			</Popover.Content>
		</Popover.Root>
	</div>

	<div class="flex items-center gap-2">
		<label class="flex h-8 cursor-pointer items-center gap-2">
			<input type="radio" name={id} value="after" bind:group={end.type} class="accent-primary" />
			{m.timeoff_repeat_end_after()}
		</label>
		<Input
			type="number"
			min={1}
			max={999}
			class="w-16"
			aria-label={m.timeoff_repeat_end_count()}
			disabled={end.type !== 'after'}
			bind:value={end.count}
			onblur={() => (end.count = clampCount(end.count))}
		/>
		<span>{m.timeoff_repeat_end_times({ count: clampCount(end.count) })}</span>
	</div>
</fieldset>
