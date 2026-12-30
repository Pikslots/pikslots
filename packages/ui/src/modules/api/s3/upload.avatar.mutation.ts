import { S3_ENDPOINTS } from '@pikslots/shared';
import { apiClient } from '$lib/http/axios.js';
import { mutationOptions } from '@tanstack/svelte-query';
import type { AxiosError } from 'axios';
import type { PikslotErrorResponse, PikslotResponse } from '../common/common-models';
import type {
	GetPresignedUploadUrlInput,
	ImageUploadContentType,
	ImageUploadPurpose,
	PresignedUrlResponse
} from '@pikslots/shared';
import axios from 'axios';

export interface UploadAvatarInput {
	businessId: string; // the business the image belongs to
	purpose: ImageUploadPurpose;
	file: File;
}

const getPresignedUpload = async (
	file: File,
	businessId: string,
	purpose: ImageUploadPurpose
): Promise<PresignedUrlResponse> => {
	const body: GetPresignedUploadUrlInput = {
		businessId,
		purpose,
		contentType: file.type as ImageUploadContentType,
		size: file.size
	};
	const { data } = await apiClient.post<PikslotResponse<PresignedUrlResponse>>(
		S3_ENDPOINTS.PRESIGNED_UPLOAD,
		body
	);
	return data.data;
};

const uploadToS3 = async (url: string, file: File): Promise<void> => {
	await axios.put(url, file, {
		headers: { 'Content-Type': file.type }
	});
};

// Uploads the file and returns the key the server chose for it.
export const uploadAvatar = async ({
	businessId,
	purpose,
	file
}: UploadAvatarInput): Promise<string> => {
	const { url, key } = await getPresignedUpload(file, businessId, purpose);
	await uploadToS3(url, file);
	return key;
};

export const uploadAvatarMutationOptions = () =>
	mutationOptions<string, AxiosError<PikslotErrorResponse>, UploadAvatarInput>({
		mutationKey: ['user', 'avatar', 'upload'],
		mutationFn: uploadAvatar
	});
