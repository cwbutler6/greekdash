import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { View, type TextInputProps } from "react-native";
import { profileFieldLabels, profileSchema, type ProfileFormValues } from "@greekdash/shared/validations/profile";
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

const fields: ({ name: keyof ProfileFormValues; hint?: string } & TextInputProps)[] = [
  { name: "name", autoComplete: "name", maxLength: 100 },
  { name: "phone", keyboardType: "phone-pad", autoComplete: "tel", maxLength: 30 },
  { name: "schoolName", maxLength: 100 },
  { name: "major", maxLength: 100 },
  { name: "discipline", maxLength: 100 },
  { name: "gradYear", keyboardType: "number-pad", maxLength: 4 },
  { name: "lineName", maxLength: 100 },
  { name: "lineGroup", maxLength: 100 },
  {
    name: "crossingDate",
   
    hint: "Year, month, day, like 2020-03-15.",
    keyboardType: "numbers-and-punctuation",
    maxLength: 10,
  },
  { name: "bio", multiline: true, maxLength: 300 },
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
          label={profileFieldLabels[name]}
          value={values[name] ?? ""}
          onChangeText={(text) => setValues((now) => ({ ...now, [name]: text }))}
        />
      ))}
      <FormError message={save.error && errorText(save.error)} />
      <Button label="Save Changes" busy={save.isPending} onPress={() => save.mutate()} />
    </View>
  );
}
