import crypto from "node:crypto";
import User from "@/models/userSchema";
import { redis } from "@/redis";
import type { GoogleUserType, IUser } from "@/types/user-types";

const USER_CACHE_TTL_SECONDS = 60 * 15;

function userIdKey(userId: string) {
  return `user:id:${userId}`;
}

function accessTokenKey(token: string) {
  const hash = crypto.createHash("sha256").update(token).digest("hex");
  return `user:token:${hash}`;
}

async function getCachedUser(key: string): Promise<IUser | null> {
  if (!redis.isReady) return null;
  try {
    const cached = await redis.get(key);
    return cached ? (JSON.parse(cached) as IUser) : null;
  } catch (error) {
    console.error("Redis get error:", error);
    return null;
  }
}

async function setCachedUser(
  user: IUser | null | undefined,
  token?: string | null
): Promise<void> {
  if (!user || !redis.isReady) return;
  try {
    const payload = JSON.stringify(user);
    const ops: Promise<unknown>[] = [
      redis.set(userIdKey(user._id.toString()), payload, {
        EX: USER_CACHE_TTL_SECONDS,
      }),
    ];
    if (token) {
      ops.push(
        redis.set(accessTokenKey(token), payload, {
          EX: USER_CACHE_TTL_SECONDS,
        })
      );
    }
    await Promise.all(ops);
  } catch (error) {
    console.error("Redis set error:", error);
  }
}

async function invalidateUserCache(
  userId: string,
  token?: string | null
): Promise<void> {
  if (!redis.isReady) return;
  try {
    const keys = [userIdKey(userId)];
    if (token) keys.push(accessTokenKey(token));
    await redis.del(keys);
  } catch (error) {
    console.error("Redis del error:", error);
  }
}

export async function createUser(
  profile: GoogleUserType,
  accessToken: string,
  refreshToken?: string
) {
  const email = profile.emails?.[0]?.value || profile._json?.email;
  const name = profile.displayName || profile._json?.name;
  const image = profile.photos?.[0]?.value || profile._json?.picture;

  const existingUser = await User.findOne({
    $or: [{ googleId: profile.id }, ...(email ? [{ email }] : [])],
  });

  if (existingUser) {
    const prevAccessToken = existingUser.googleAccessToken;
    if (name) existingUser.name = name;
    if (image) existingUser.image = image;
    existingUser.googleAccessToken = accessToken;
    if (refreshToken) {
      existingUser.googleRefreshToken = refreshToken;
    }
    await existingUser.save();

    if (prevAccessToken && prevAccessToken !== accessToken && redis.isReady) {
      await redis.del(accessTokenKey(prevAccessToken)).catch((error) => {
        console.error("Redis del error:", error);
      });
    }
    await setCachedUser(existingUser, accessToken);
    return existingUser;
  }

  const createdUser = await User.create({
    googleId: profile.id,
    name,
    email,
    image,
    googleAccessToken: accessToken,
    googleRefreshToken: refreshToken,
  });
  await setCachedUser(createdUser, accessToken);
  return createdUser;
}

export async function findByUserId(userId: string) {
  const cached = await getCachedUser(userIdKey(userId));
  if (cached) return cached;

  const user = await User.findById(userId);
  await setCachedUser(user, user?.googleAccessToken);
  return user;
}

export async function findByAccessToken(token: string) {
  const cached = await getCachedUser(accessTokenKey(token));
  if (cached) return cached;

  const user = await User.findOne({ googleAccessToken: token });
  await setCachedUser(user, token);
  return user;
}

export async function updateUser(
  userId: string,
  data: { name?: string; image?: string }
) {
  const updates: { name?: string; image?: string } = {};
  if (data.name !== undefined) updates.name = data.name;
  if (data.image !== undefined) updates.image = data.image;

  const updatedUser = await User.findByIdAndUpdate(userId, updates, {
    new: true,
    runValidators: true,
  });
  await setCachedUser(updatedUser, updatedUser?.googleAccessToken);
  return updatedUser;
}

export async function clearAccessToken(userId: string) {
  const prevUser = await User.findByIdAndUpdate(userId, {
    $unset: { googleAccessToken: "" },
  });
  await invalidateUserCache(userId, prevUser?.googleAccessToken);
  return prevUser;
}
