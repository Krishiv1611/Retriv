import type { Types } from "mongoose";

export interface IUser {
  _id: Types.ObjectId;
  name: string;
  email: string;
  image?: string | null;
  googleId: string;
  googleAccessToken?: string | null;
  googleRefreshToken?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

declare global {
  namespace Express {
    interface User extends IUser {}
  }
}

export type GoogleUserType = {
  id: string;
  displayName: string;
  name: {
    familyName: string;
    givenName: string;
  };
  emails: Array<{
    value: string;
    verified: boolean;
  }>;
  photos: Array<{
    value: string;
  }>;
  provider: string;
  _json: {
    sub: string;
    name: string;
    given_name: string;
    family_name: string;
    picture: string;
    email: string;
    email_verified: boolean;
  };
};