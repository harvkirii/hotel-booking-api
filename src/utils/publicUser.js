export function toPublicUser(user) {
  const publicUser = { ...user };
  delete publicUser.passwordHash;
  return publicUser;
}
