<script lang="ts">
	import { Badge } from '$lib/components/ui/badge/index.js';
	import type { BookingPaymentStatus } from '@pikslots/shared';
	import { bookingPaymentStatusLabel, bookingPaymentStatusVariant } from '../payment-format';

	let { status, class: className = '' }: { status: BookingPaymentStatus; class?: string } =
		$props();
</script>

<Badge variant={bookingPaymentStatusVariant[status]} class="text-[11px] {className}">
	{bookingPaymentStatusLabel[status]()}
</Badge>
