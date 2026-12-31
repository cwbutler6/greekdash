import { Field } from "./field";

const pad = (n: number) => String(n).padStart(2, "0");

/** Only for looking at screens in a browser while building the app. */
export function DateField({ label, value, onChange }: { label: string; value: Date; onChange: (value: Date) => void }) {
  const text = `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())} ${pad(value.getHours())}:${pad(value.getMinutes())}`;
  return (
    <Field
      label={label}
      defaultValue={text}
      onChangeText={(typed) => {
        const date = new Date(typed);
        if (!Number.isNaN(date.getTime())) onChange(date);
      }}
    />
  );
}
