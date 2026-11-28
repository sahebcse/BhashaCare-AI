export type UserRole = "PATIENT" | "DOCTOR" | "HELPER";
export type UserLang = "hi" | "en";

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
    id: "u-asha",
    name: "ASHA Worker",
    nameHi: "आशा कार्यकर्ता",
    role: "HELPER",
    lang: "hi",
    email: "asha@demo.in",
  },
];

export const MOCK_USER_STORAGE_KEY = "bhasha-user";

export function getMockUserById(id: string): MockUser | undefined {
  return MOCK_USERS.find((u) => u.id === id);
}

export function canAccessDoctor(user: MockUser | null | undefined): boolean {
  return user?.role === "DOCTOR" || user?.role === "HELPER";
}
