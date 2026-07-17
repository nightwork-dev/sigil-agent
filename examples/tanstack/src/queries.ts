import { useQuery } from "@tanstack/react-query";

import {
  getReferenceIssueQueryKey,
  type ReferenceIssue,
} from "./runtime";

export function useReferenceIssue(fallback: ReferenceIssue) {
  return useQuery<ReferenceIssue>({
    queryKey: getReferenceIssueQueryKey(),
    queryFn: () => Promise.resolve(fallback),
  });
}
