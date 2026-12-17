import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { isAppError } from "@/lib/errors/app-error";
import { getUserFriendlyErrorMessage } from "@/lib/errors/error-handler";

export function makeQueryClient() {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (query.meta?.silent) return;
        toast.error(getUserFriendlyErrorMessage(error));
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        // Skip global toast if the mutation handles its own validation/field errors
        if (mutation.meta?.skipGlobalErrorToast) return;
        if (isAppError(error) && error.isValidationError) return;

        const message = getUserFriendlyErrorMessage(error);
        const traceNote =
          isAppError(error) && error.traceId
            ? ` (Ref: ${error.traceId.slice(0, 8)})`
            : "";
        toast.error(`${message}${traceNote}`);
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 60 * 1000, // 1 minute
        gcTime: 5 * 60 * 1000, // 5 minutes
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => {
          if (isAppError(error) && !error.isRetryable) {
            return false;
          }
          return failureCount < 2;
        },
      },
      mutations: {
        retry: false,
      },
    },
  });
}
