/**
 * Profile photos are kept in private storage, under profiles/<chapter>/.
 * This address shows them to active members of that chapter only.
 */
const ROUTE = "/api/profile-images/";
const FOLDER = "profiles/";
const OLD_PUBLIC_ADDRESS = "/storage/v1/object/public/profile-images/profiles/";

export function profileImageUrl(key: string): string {
  return `${ROUTE}${key.slice(FOLDER.length)}`;
}

/** Where to load a saved photo from. Photos saved before 2027 point straight at the old storage. */
export function profileImageSrc(saved: string | null | undefined): string | null {
  if (!saved) return null;
  const at = saved.indexOf(OLD_PUBLIC_ADDRESS);
  return at === -1 ? saved : `${ROUTE}${saved.slice(at + OLD_PUBLIC_ADDRESS.length)}`;
}

/** Where a saved photo is stored, or null when it isn't one of ours, like a Google photo. */
export function profileImageKey(saved: string | null | undefined): string | null {
  const src = profileImageSrc(saved);
  return src?.startsWith(ROUTE) ? `${FOLDER}${src.slice(ROUTE.length).split("?")[0]}` : null;
}

/** The same member, with a photo address that works. For API answers. */
export function withProfileImageSrc<T extends { profile: { profileImage: string | null } | null }>(member: T): T {
  if (!member.profile) return member;
  return { ...member, profile: { ...member.profile, profileImage: profileImageSrc(member.profile.profileImage) } };
}
