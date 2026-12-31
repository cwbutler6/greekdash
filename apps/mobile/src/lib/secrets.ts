import * as SecureStore from "expo-secure-store";

// The phone's own locked storage. Nothing else about a chapter is saved on the phone.
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

export type SecretName = "session" | "chapter" | "phone";

export const readSecret = (name: SecretName) => SecureStore.getItemAsync(name, options);
export const saveSecret = (name: SecretName, value: string) => SecureStore.setItemAsync(name, value, options);
export const deleteSecret = (name: SecretName) => SecureStore.deleteItemAsync(name, options);
