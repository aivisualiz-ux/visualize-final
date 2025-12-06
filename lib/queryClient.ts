
import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Data is considered fresh for 5 minutes (deduplicates requests)
      staleTime: 1000 * 60 * 5, 
      // Cache data for 30 minutes before garbage collection
      gcTime: 1000 * 60 * 30,
      // Retry failed requests twice
      retry: 2,
      // Do not refetch on window focus to save bandwidth/reads
      refetchOnWindowFocus: false,
      refetchOnReconnect: 'always',
    },
  },
});
