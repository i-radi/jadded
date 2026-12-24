export const adminPlansKeys = {
  all: ["admin-plans"] as const,
  plans: () => [...adminPlansKeys.all, "plans"] as const,
  flags: () => [...adminPlansKeys.all, "flags"] as const,
};
