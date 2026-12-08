export type UserRole = "PATIENT" | "DOCTOR" | "HELPER" | "CAREGIVER";
export type UserLang = "hi" | "en" | "bn" | "mr" | "te" | "ta";

export interface MockUser {
  id: string;
  name: string;
  nameHi: string;
  role: UserRole;
  lang: UserLang;
  email: string;
}

/** Demo users — mock sign-in only, no passwords (see plan.md §4). */
export const MOCK_USERS: MockUser[] = [
  {
    id: "u-meena",
    name: "Meena Devi",
    nameHi: "मीना देवी",
    role: "PATIENT",
    lang: "hi",
    email: "patient@demo.in",
  },
  {
    id: "u-sharma",
    name: "Dr. Sharma",
    nameHi: "डॉ. शर्मा",
    role: "DOCTOR",
    lang: "hi",
    email: "doctor@demo.in",
  },
  {
    id: "u-verma",
    name: "Dr. Verma",
    nameHi: "Dr. Verma",
    role: "DOCTOR",
    lang: "en",
    email: "verma@demo.in",
  },
  {
    id: "u-asha",
    name: "ASHA Worker",
    nameHi: "आशा कार्यकर्ता",
    role: "HELPER",
    lang: "hi",
    email: "asha@demo.in",
  },
  {
    id: "u-ravi",
    name: "Ravi Kumar",
    nameHi: "রবি কুমার",
    role: "HELPER",
    lang: "bn",
    email: "ravi@demo.in",
  },
  {
    id: "u-ramesh",
    name: "Ramesh Yadav",
    nameHi: "रमेश यादव",
    role: "PATIENT",
    lang: "hi",
    email: "ramesh@demo.in",
  },
  {
    id: "u-lakshmi",
    name: "Lakshmi Devi",
    nameHi: "லட்சுமி தேவி",
    role: "PATIENT",
    lang: "ta",
    email: "lakshmi@demo.in",
  },
  {
    id: "u-rohan",
    name: "Rohan Sharma",
    nameHi: "रोहन शर्मा",
    role: "CAREGIVER",
    lang: "hi",
    email: "family@demo.in",
  },
  {
    id: "u-divya",
    name: "Divya Iyer",
    nameHi: "திவ்யா ஐயர்",
    role: "CAREGIVER",
    lang: "ta",
    email: "divya@demo.in",
  },
];

export const MOCK_USER_STORAGE_KEY = "bhasha-user";

export function getMockUserById(id: string): MockUser | undefined {
  return MOCK_USERS.find((u) => u.id === id);
}

export function getMockUserByEmail(email: string): MockUser | undefined {
  const e = email.trim().toLowerCase();
  return MOCK_USERS.find((u) => u.email.toLowerCase() === e);
}

export function canAccessDoctor(user: MockUser | null | undefined): boolean {
  return user?.role === "DOCTOR" || user?.role === "HELPER";
}

/** Finale — family dashboard (Anvaya pattern): caregivers + staff. */
export function canAccessFamily(user: MockUser | null | undefined): boolean {
  return (
    user?.role === "CAREGIVER" || user?.role === "DOCTOR" || user?.role === "HELPER"
  );
}

/** Finale — field analytics + setup wizard: helpers and doctors. */
export function canAccessAsha(user: MockUser | null | undefined): boolean {
  return user?.role === "DOCTOR" || user?.role === "HELPER";
}
