import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View, type TextInputProps } from "react-native";
import { profileSchema, type ProfileFormValues } from "@shared/validations/profile";
import { Button } from "@/components/button";
import { Field, FormError } from "@/components/field";
import { Loaded, Screen } from "@/components/screen";
import { api, ApiError, errorText } from "@/lib/api";
import { useProfile } from "@/lib/queries";
import { useChapter, useSession } from "@/lib/session";
import { space } from "@/lib/theme";

export default function Profile() {
  return (
    <Screen>
      <Loaded query={useProfile()}>{(profile) => <ProfileForm profile={profile} />}</Loaded>
    </Screen>
  );
}

const fields: ({ name: keyof ProfileFormValues; label: string; hint?: string } & TextInputProps)[] = [
  { name: "name", label: "Full name", autoComplete: "name", maxLength: 100 },
  { name: "phone", label: "Phone number", keyboardType: "phone-pad", autoComplete: "tel", maxLength: 30 },
  { name: "schoolName", label: "School", maxLength: 100 },
  { name: "major", label: "Major", maxLength: 100 },
  { name: "discipline", label: "Field of study", maxLength: 100 },
  { name: "gradYear", label: "Graduation year", keyboardType: "number-pad", maxLength: 4 },
  { name: "lineName", label: "Line name", maxLength: 100 },
  { name: "lineGroup", label: "Line group", maxLength: 100 },
  {
    name: "crossingDate",
    label: "Crossing or initiation date",
    hint: "Year, month, day, like 2020-03-15.",
    keyboardType: "numbers-and-punctuation",
    maxLength: 10,
  },
  { name: "bio", label: "About you", multiline: true, maxLength: 300 },
];

function ProfileForm({ profile }: { profile: ProfileFormValues }) {
  const router = useRouter();
  const queries = useQueryClient();
  const { slug } = useChapter();
  const { retry: reloadSession } = useSession();
  const [values, setValues] = useState(profile);

  const save = useMutation({
    mutationFn: () => {
      const parsed = profileSchema.safeParse(values);
      if (!parsed.success) throw new ApiError(parsed.error.issues[0].message, 400);
      return api.saveProfile(slug, parsed.data);
    },
    onSuccess: async () => {
      reloadSession(); // The name can be new
      await queries.invalidateQueries({ queryKey: [slug] });
      router.back();
    },
  });

  return (
    <View style={{ gap: space.l }}>
      {fields.map(({ name, ...field }) => (
        <Field
          key={name}
          {...field}
          value={values[name] ?? ""}
          onChangeText={(text) => setValues((now) => ({ ...now, [name]: text }))}
        />
      ))}
      <FormError message={save.error && errorText(save.error)} />
      <Button label="Save changes" busy={save.isPending} onPress={() => save.mutate()} />
    </View>
  );
}
