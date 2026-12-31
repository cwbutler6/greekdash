import { z } from "zod";

/** Pictures every browser can show */
export const PROFILE_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

const shortText = (label: string) =>
  z.string().trim().max(100, `${label} cannot exceed 100 characters`).nullish();

const isRealYear = (year: number) => year >= 1900 && year <= 2100;

export const profileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Full name must be at least 3 characters")
    .max(100, "Full name cannot exceed 100 characters"),
  phone: z.string().trim().max(30, "Phone number cannot exceed 30 characters").nullish(),
  major: shortText("Major"),
  discipline: shortText("Discipline"),
  schoolName: shortText("School"),
  gradYear: z
    .string()
    .trim()
    .refine((year) => !year || (/^\d{4}$/.test(year) && isRealYear(Number(year))), {
      message: "Enter a 4-digit year, like 2026",
    })
    .nullish(),
  lineName: shortText("Line name"),
  lineGroup: shortText("Line group"),
  crossingDate: z
    .string()
    .refine((day) => !day || isRealYear(new Date(day).getUTCFullYear()), {
      message: "Please enter a valid crossing date",
    })
    .nullish(),
  bio: z.string().max(300, "Bio cannot exceed 300 characters").nullish(),
});

export type ProfileFormValues = z.infer<typeof profileSchema>;

export const profileFieldLabels: Record<keyof ProfileFormValues, string> = {
  name: "Full Name",
  phone: "Phone Number",
  schoolName: "School/University",
  major: "Major",
  discipline: "Discipline/Field of Study",
  gradYear: "Graduation Year",
  lineName: "Line Name",
  lineGroup: "Line Group",
  crossingDate: "Crossing/Initiation Date",
  bio: "Bio",
};
