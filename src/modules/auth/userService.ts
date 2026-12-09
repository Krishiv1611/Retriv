import User from "@/models/userSchema";
import type { GoogleUserType } from "@/types/user-types";

export async function createUser(
  profile: GoogleUserType,
  accessToken: string,
  refreshToken?: string
) {
  const email = profile.emails?.[0]?.value || profile._json?.email;
  const existingUser = await User.findOne({ email });

  if (existingUser) {
    existingUser.googleAccessToken = accessToken;
    if (refreshToken) {
      existingUser.googleRefreshToken = refreshToken;
    }
    await existingUser.save();
    return existingUser;
  }

  return User.create({
    googleId: profile.id,
    name: profile.displayName || profile._json?.name,
    email,
    image: profile.photos?.[0]?.value || profile._json?.picture,
    googleAccessToken: accessToken,
    googleRefreshToken: refreshToken,
  });
}

export async function findByUserId(userId: string) {
  return User.findById(userId);
}

export async function findByAccessToken(token: string) {
  return User.findOne({ googleAccessToken: token });
}