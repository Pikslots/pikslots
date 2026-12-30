<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import * as Dialog from '$lib/components/ui/dialog/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import ImageUp from '@tabler/icons-svelte/icons/image-in-picture';
	import Minus from '@tabler/icons-svelte/icons/minus';
	import Plus from '@tabler/icons-svelte/icons/plus';
	import { createMutation, useQueryClient } from '@tanstack/svelte-query';
	import { toast } from 'svelte-sonner';
	import Cropper from 'svelte-easy-crop';
	import { uploadAvatarMutationOptions } from '../../../api/s3/upload.avatar.mutation';
	import { updateUserAvatarMutationOptions } from '../../../api/user/update.user.avatar.mutation';
	import { businessStore } from '$stores/business.svelte';

	const queryClient = useQueryClient();

	let {
		open = $bindable(false),
		userId
	}: {
		open: boolean;
		userId: string;
	} = $props();

	const ACCEPTED_TYPES = ['image/jpeg', 'image/jpg', 'image/png'];
	const MAX_SIZE_MB = 10;

	let file = $state<File | null>(null);
	let previewUrl = $state<string | null>(null);
	let zoom = $state(1);
	let crop = $state({ x: 0, y: 0 });
	let fileInput: HTMLInputElement;

	const uploadMutation = createMutation(() => uploadAvatarMutationOptions());
	const updateAvatarMutation = createMutation(() => updateUserAvatarMutationOptions());

	function onFileChange(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const selected = input.files?.[0];
		if (!selected) return;

		if (!ACCEPTED_TYPES.includes(selected.type)) {
			toast.error(m.image_only_jpg_png());
			return;
		}
		if (selected.size > MAX_SIZE_MB * 1024 * 1024) {
			toast.error(m.image_max_size({ size: MAX_SIZE_MB }));
			return;
		}

		file = selected;
		zoom = 1;
		crop = { x: 0, y: 0 };
		if (previewUrl) URL.revokeObjectURL(previewUrl);
		previewUrl = URL.createObjectURL(selected);
	}

	async function save() {
		if (!file || !businessStore.selectedBusiness?.id) return;

		uploadMutation.mutate(
			{
				businessId: businessStore.selectedBusiness.id,
				purpose: 'avatar',
				file
			},
			{
				onSuccess: (avatarKey) => {
					updateAvatarMutation.mutate(
						{ userId, avatarKey },
						{
							onSuccess: () => {
								queryClient.invalidateQueries({
									queryKey: ['users-inside-business', businessStore.selectedBusiness?.id]
								});
								toast.success(m.profile_image_updated());
								close();
							},
							onError: (err) => {
								toast.error(err.response?.data?.message ?? m.profile_avatar_key_failed());
							}
						}
					);
				},
				onError: (err) => {
					toast.error(err.response?.data?.message ?? m.common_upload_failed());
				}
			}
		);
	}

	function close() {
		open = false;
		file = null;
		zoom = 1;
		crop = { x: 0, y: 0 };
		if (previewUrl) {
			URL.revokeObjectURL(previewUrl);
			previewUrl = null;
		}
		uploadMutation.reset();
		updateAvatarMutation.reset();
	}
</script>

<Dialog.Root
	bind:open
	onOpenChange={(v) => {
		if (!v) close();
	}}
>
	<Dialog.Content class="gap-0 p-0 sm:max-w-lg">
		<Dialog.Header class="px-6 pt-6 pb-4">
			<Dialog.Title>{m.profile_image_edit()}</Dialog.Title>
			<Dialog.Description class="text-xs">
				{m.image_edit_description()}
			</Dialog.Description>
		</Dialog.Header>

		<!-- Cropper area -->
		<div class="relative mx-6 mb-4 overflow-hidden rounded-lg bg-black" style="height: 300px;">
			{#if previewUrl}
				<Cropper
					image={previewUrl}
					bind:crop
					bind:zoom
					aspect={1}
					cropShape="round"
					showGrid={false}
					minZoom={0.5}
					maxZoom={5}
				/>
			{:else}
				<div class="flex h-full items-center justify-center text-xs text-muted-foreground">
					{m.image_none_selected()}
				</div>
			{/if}
		</div>

		<!-- Zoom controls -->
		<div class="mx-6 mb-5 flex items-center gap-3">
			<button
				type="button"
				onclick={() => (zoom = Math.max(0.5, +(zoom - 0.1).toFixed(1)))}
				class="text-muted-foreground transition-colors hover:text-foreground"
				aria-label={m.image_zoom_out()}
			>
				<Minus size={16} />
			</button>

			<input
				type="range"
				min="0.5"
				max="5"
				step="0.1"
				bind:value={zoom}
				class="h-1.5 flex-1 cursor-pointer accent-foreground"
			/>

			<button
				type="button"
				onclick={() => (zoom = Math.min(5, +(zoom + 0.1).toFixed(1)))}
				class="text-muted-foreground transition-colors hover:text-foreground"
				aria-label={m.image_zoom_in()}
			>
				<Plus size={16} />
			</button>

			<Button
				variant="outline"
				size="sm"
				class="ml-2 gap-1.5 text-xs"
				onclick={() => fileInput.click()}
			>
				<ImageUp size={14} />
				{m.image_upload_new()}
			</Button>

			<input
				bind:this={fileInput}
				type="file"
				accept=".jpg,.jpeg,.png"
				class="hidden"
				onchange={onFileChange}
			/>
		</div>

		<Dialog.Footer class="border-t px-6 py-4">
			<Button variant="outline" onclick={close}>{m.common_cancel()}</Button>
			<Button
				onclick={save}
				disabled={!file || uploadMutation.isPending || updateAvatarMutation.isPending}
			>
				{uploadMutation.isPending
					? m.common_uploading()
					: updateAvatarMutation.isPending
						? m.common_saving()
						: m.common_save()}
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
