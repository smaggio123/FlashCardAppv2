"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

type Props = { to: "/login" | "/signup"; children: React.ReactNode };

/**
 * The link between logging in and signing up. It keeps ?callbackUrl=, so
 * either way ends up on the page that was wanted.
 */
export function AuthSwitchLink(props: Props) {
  // The address is only known in the browser; the rest can be prerendered.
  return (
    <Suspense fallback={<Plain {...props} href={props.to} />}>
      <Keeping {...props} />
    </Suspense>
  );
}

function Keeping(props: Props) {
  const callbackUrl = useSearchParams().get("callbackUrl");
  const href = callbackUrl
    ? `${props.to}?${new URLSearchParams({ callbackUrl })}`
    : props.to;
  return <Plain {...props} href={href} />;
}

function Plain({ href, children }: Props & { href: string }) {
  return (
    <Link href={href} className="text-foreground underline">
      {children}
    </Link>
  );
}
