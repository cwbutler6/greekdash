import * as WebBrowser from "expo-web-browser";
import { useRef, useState, type ComponentRef } from "react";
import { View, type TextInput } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "@/components/button";
import { Field, FormError } from "@/components/field";
import { LogoMark } from "@/components/logo";
import { Screen } from "@/components/screen";
import { Text } from "@/components/text";
import { errorText } from "@/lib/api";
import { SITE_URL } from "@/lib/config";
import { useSession } from "@/lib/session";
import { space } from "@/lib/theme";

export default function SignIn() {
  const { signIn } = useSession();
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
    <Screen>
      <View style={{ paddingTop: top + space.xl, gap: space.l }}>
        <LogoMark size={64} />
        <Text variant="title" accessibilityRole="header">
          Sign in to GreekDash
        </Text>
      </View>
      <View style={{ gap: space.l }}>
        <Field
          label="Email"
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
          label="Forgot your password?"
          onPress={() => WebBrowser.openBrowserAsync(`${SITE_URL}/forgot-password`)}
        />
      </View>
      <Text variant="small" muted>
        If you use Google to sign in on the website, choose Forgot your password to make one for the app. New
        here? Start or join a chapter at greekdash.com first.
      </Text>
    </Screen>
  );
}
