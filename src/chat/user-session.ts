import { z } from "zod";

const UserRecord = z.object({
  id: z.string(),
  name: z.string(),
});

type UserRecordType = z.infer<typeof UserRecord>;

export const getUser = (): UserRecordType | null => {
  try {
    const value = window.localStorage.getItem("user");
    if (value === null) return null;
    return UserRecord.safeParse(JSON.parse(value)).data ?? null;
  } catch {
    return null;
  }
};

export const saveUser = (user: UserRecordType) => {
  localStorage.setItem("user", JSON.stringify(user));
};
