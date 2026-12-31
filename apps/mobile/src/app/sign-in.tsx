import * as WebBrowser from "expo-web-browser";
import { useRef, useState, type ComponentRef } from "react";
import { View, type TextInput } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { brandColors } from "@greekdash/shared/brand";
import { Button } from "@/components/button";
import { Field, FormError } from "@/components/field";
import { Card } from "@/components/card";
import { Logo } from "@/components/logo";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { errorText } from "@/lib/api";
import { SITE_URL } from "@/lib/config";
import { useSession } from "@/lib/session";
import { space, useTheme } from "@/lib/theme";

export default function SignIn() {
  const { signIn } = useSession();
  const theme = useTheme();
  const { top } = useSafeAreaInsets();
  const passwordBox = useRef<ComponentRef<typeof TextInput>>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!email.trim() || !password) return setProblem("Enter your email and password.");
    setBusy(true);
    setProblem(null);
    try {
      await signIn(email.trim(), password);
    } catch (error) {
      setProblem(errorText(error));
      setBusy(false);
    }
  };

  return (
    <Screen background={theme.background === brandColors.light.background ? theme.secondary : undefined}>
      <View style={{ height: top }} />
      <Card style={{ padding: space.xl, gap: space.l }}>
        <View style={{ alignItems: "center", gap: space.m, paddingBottom: space.s }}>
          <Logo />
          <Text variant="small" muted accessibilityRole="header">
            Sign in to your account
          </Text>
        </View>
        <Field
          label="Email address"
          placeholder="you@example.com"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          textContentType="username"
          keyboardType="email-address"
          returnKeyType="next"
          onSubmitEditing={() => passwordBox.current?.focus()}
        />
        <Field
          ref={passwordBox}
          label="Password"
          value={password}
          onChangeText={setPassword}
          autoCapitalize="none"
          autoComplete="current-password"
          textContentType="password"
          secureTextEntry
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        <FormError message={problem} />
        <Button label="Sign in" onPress={submit} busy={busy} />
        <Button
          kind="plain"
          label="Forgot password?"
          onPress={() => WebBrowser.openBrowserAsync(`${SITE_URL}/forgot-password`)}
        />
      </Card>
      <Text variant="small">
        If you use Google to sign in on the website, choose Forgot password to make one for the app. New
        here? Start or join a chapter at greekdash.com first.
      </Text>
    </Screen>
  );
}
