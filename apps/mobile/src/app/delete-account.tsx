import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { Button } from "@/components/button";
import { Field, FormError } from "@/components/field";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { api, errorText } from "@/lib/api";
import { confirm } from "@/lib/confirm";
import { useSession } from "@/lib/session";
import { space } from "@/lib/theme";

export default function DeleteAccount() {
  const { forget } = useSession();
  const [password, setPassword] = useState("");
  const remove = useMutation({ mutationFn: () => api.deleteAccount(password), onSuccess: forget });

  const submit = async () => {
    const yes = await confirm({
      title: "Delete your account?",
      message: "This can't be undone.",
      action: "Delete account",
      keep: "Keep it",
    });
    if (yes) remove.mutate();
  };

  return (
    <Screen>
      <View style={{ gap: space.m }}>
        <Text>
          This erases your name, email, password, photo and profile, and takes you out of your chapters. It happens
          right away.
        </Text>
        <Text>
          Your chapter keeps its own records, such as dues you paid. Most will say &quot;Deleted member&quot; in place of
          your name, but its change history keeps the names in it.
        </Text>
        <Text>If nobody else in a chapter has an account, that chapter and everything in it is deleted too.</Text>
      </View>
      <View style={{ gap: space.l }}>
        <Field
          label="Your password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="current-password"
          textContentType="password"
        />
        <FormError message={remove.error && errorText(remove.error)} />
        <Button
          label="Delete account"
          kind="danger"
          disabled={!password}
          busy={remove.isPending}
          onPress={submit}
        />
      </View>
    </Screen>
  );
}
