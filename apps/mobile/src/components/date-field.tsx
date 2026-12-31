import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { Platform, View } from "react-native";
import { formatDate } from "@greekdash/shared/format";
import { space, useTheme } from "@/lib/theme";
import { Button } from "./button";
import { Labeled } from "./field";

interface DateFieldProps {
  label: string;
  value: Date;
  onChange: (value: Date) => void;
}

/** A day and a time, picked with the phone's own calendar and clock. */
export function DateField({ label, value, onChange }: DateFieldProps) {
  const theme = useTheme();

  if (Platform.OS === "android") {
    const open = (mode: "date" | "time") =>
      DateTimePickerAndroid.open({
        value,
        mode,
        onChange: ({ type }, picked) => {
          if (type === "set" && picked) onChange(picked);
        },
      });
    return (
      <Labeled label={label}>
        <View style={{ flexDirection: "row", gap: space.s }}>
          <Button
            kind="outline"
            style={{ flex: 1 }}
            label={formatDate(value, { weekday: "short", month: "short", day: "numeric", year: "numeric" })}
            onPress={() => open("date")}
          />
          <Button
            kind="outline"
            label={formatDate(value, { hour: "numeric", minute: "2-digit" })}
            onPress={() => open("time")}
          />
        </View>
      </Labeled>
    );
  }

  return (
    <Labeled label={label}>
      <DateTimePicker
        value={value}
        mode="datetime"
        display="compact"
        accentColor={theme.primary}
        accessibilityLabel={label}
        style={{ alignSelf: "flex-start", marginLeft: -space.s }}
        onChange={(_, picked) => picked && onChange(picked)}
      />
    </Labeled>
  );
}
