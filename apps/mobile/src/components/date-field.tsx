import { useState } from "react";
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

/**
 * A day and a time, picked with the phone's own calendar and clock. Android
 * opens them over the screen. An iPhone shows them under the buttons.
 */
export function DateField({ label, value, onChange }: DateFieldProps) {
  const theme = useTheme();
  const [open, setOpen] = useState<"date" | "time" | null>(null);

  const pick = (mode: "date" | "time") => {
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({ value, mode, onValueChange: (_, picked) => onChange(picked) });
    } else {
      setOpen(open === mode ? null : mode);
    }
  };
  const button = (mode: "date" | "time", text: string) => (
    <Button
      kind="outline"
      style={mode === "date" && { flex: 1 }}
      label={text}
      accessibilityLabel={`${label}: ${text}`}
      expanded={open === mode}
      onPress={() => pick(mode)}
    />
  );

  return (
    <Labeled label={label}>
      <View style={{ flexDirection: "row", gap: space.s }}>
        {button("date", formatDate(value, { weekday: "short", month: "short", day: "numeric", year: "numeric" }))}
        {button("time", formatDate(value, { hour: "numeric", minute: "2-digit" }))}
      </View>
      {open && (
        <DateTimePicker
          value={value}
          mode={open}
          display={open === "date" ? "inline" : "spinner"}
          accentColor={theme.primary}
          onValueChange={(_, picked) => onChange(picked)}
        />
      )}
    </Labeled>
  );
}
