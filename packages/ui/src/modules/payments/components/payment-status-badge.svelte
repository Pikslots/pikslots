<script lang="ts">
	import { Badge } from '$lib/components/ui/badge/index.js';
	import type { PaymentStatus } from '@pikslots/shared';
	import { paymentStatusLabel, paymentStatusVariant } from '../payment-format';

	let { status, class: className = '' }: { status: PaymentStatus; class?: string } = $props();
</script>

<Badge variant={paymentStatusVariant[status]} class="text-[11px] {className}">
	{paymentStatusLabel[status]()}
</Badge>
