// --- Requests ---

export interface RegisterServiceInput {
  title: string;
  description: string;
  serviceAvatar: string;
  durationInMins: number;
  bufferTimeInMins: number;
  cost: number;
  businessId: string;
  isHiddenFromBookingPage: boolean;
  associatedUsers: string[];
  associatedServiceGroups: string[];
  colorCode: string;
}

// --- Responses ---

export interface RegisterServiceResponse {
  message: 'success';
  id: string;
}

export interface ServiceResponse {
  id: string;
  title: string;
  description: string;
  serviceAvatar: string;
  durationInMins: number;
  bufferTimeInMins: number;
  cost: number;
  isHiddenFromBookingPage: boolean;
  businessId: string;
  colorCode: string;
}

export type FindAllServicesByBusinessResponse = ServiceResponse[];

export interface UpdateServiceInput {
  id: string;
  title: string;
  description: string;
  serviceAvatar: string;
  durationInMins: number;
  bufferTimeInMins: number;
  cost: number;
  isHiddenFromBookingPage: boolean;
  associatedUsers: string[];
  associatedServiceGroups: string[];
  businessId: string;
  colorCode: string;
}

export interface UpdateServiceResponse {
  message: 'success';
}

export interface DeleteServiceResponse {
  message: 'success';
}

export interface UpdateServiceAvatarInput {
  avatarKey: string;
}

export interface UpdateServiceAvatarResponse {
  message: 'success';
}
