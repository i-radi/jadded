export const subscriptionsKeys = {
  all: ["subscriptions"] as const,
  plans: () => [...subscriptionsKeys.all, "plans"] as const,
  paymentOptions: () => [...subscriptionsKeys.all, "payment-options"] as const,
  me: () => [...subscriptionsKeys.all, "me"] as const,
  status: (id: string) => [...subscriptionsKeys.all, "status", id] as const,
};
