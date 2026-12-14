/** Simple, explicit strength rule shared by the signup UI and server hook. */
export function isPasswordStrong(password: string): boolean {
  if (password.length < 12 || password.length > 128) return false;
  const categories = [/[a-z]/.test(password), /[A-Z]/.test(password), /\d/.test(password), /[^A-Za-z0-9]/.test(password)]
    .filter(Boolean).length;
  const passphrase = password.trim().split(/\s+/).length >= 4 && password.length >= 20;
  return categories >= 3 || passphrase;
}

export function passwordsMatch(password: string, confirmation: string): boolean {
  return password === confirmation;
}
