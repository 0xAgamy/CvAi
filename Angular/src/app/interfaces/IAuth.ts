// interfaces/IAuth.ts
export interface ILoginCredentials {
  email: string;
  password: string;
}

export interface IRegisterData {
  name: string;
  email: string;
  password: string;
  confirmPassword: string; // الباك بيطلبها
}

export interface IApiResult<T> {
  success: boolean;
  message?: string;
  errors?: string[];
  data?: T;
}

export interface ILoginResponse {
  accessToken: string;
  accessTokenExpiresAtUtc: string;
  refreshToken: string;
  refreshTokenExpiresAtUtc: string;
  userId: string;
  fullName: string;
  email: string;
  profileImageUrl?: string | null;
  roles: string[];
}

export interface IRefreshTokenResponse {
  accessToken: string;
  accessTokenExpiresAtUtc: string;
  refreshToken: string;
  refreshTokenExpiresAtUtc: string;
}

export interface IRegisterResponse {
  email: string;
  otpExpiresAtUtc: string;
  resendAvailableAtUtc: string;
}

export interface IVerifyEmailData {
  email: string;
  otp: string;
}