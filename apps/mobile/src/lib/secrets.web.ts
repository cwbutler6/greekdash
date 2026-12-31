// The browser version is only for looking at screens while building the app.
// It forgets who is signed in when the page reloads.
const secrets = new Map<string, string>();

export type { SecretName } from "./secrets";

export const readSecret = async (name: string) => secrets.get(name) ?? null;
export const saveSecret = async (name: string, value: string) => void secrets.set(name, value);
export const deleteSecret = async (name: string) => void secrets.delete(name);
