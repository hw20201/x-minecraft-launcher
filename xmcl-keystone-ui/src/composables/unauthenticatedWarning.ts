export function shouldShowUnauthenticatedWarning(users: readonly unknown[], isValidating: boolean) {
  return !isValidating && users.length === 0
}
