"use client";

import { ErrorMessage } from "@/components/error-message";

export default function Error(props: { error: unknown; retry: () => void }) {
  return (
    <main className="flex flex-1 flex-col justify-center">
      <ErrorMessage {...props} />
    </main>
  );
}
