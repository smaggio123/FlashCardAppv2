"use client";

import { ErrorMessage } from "@/components/error-message";

// Inside the library's layout, so the sidebar stays.
export default function LibraryError(props: {
  error: unknown;
  retry: () => void;
}) {
  return <ErrorMessage {...props} />;
}
