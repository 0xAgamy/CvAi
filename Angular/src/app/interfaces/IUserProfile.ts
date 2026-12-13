// interfaces/IUserProfile.ts
export interface IUserProfile {
  id: string;
  fullName: string;
  email: string;
  emailConfirmed: boolean;
  profileImageUrl?: string | null;
  hasProfileImage: boolean;
}

export interface IUserSession {
  deviceId: string;
  deviceName?: string | null;
  deviceType?: string | null;
  createdAtUtc: string;
  lastUsedAtUtc: string;
  expiresAtUtc: string;
  isCurrentDevice: boolean;
}
