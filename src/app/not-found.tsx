import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-8 text-center">
      <Logo className="text-3xl" />
      <div className="space-y-2">
        <h1 className="text-3xl font-bold">We can&apos;t find that page</h1>
        <p className="text-muted-foreground">The link may be old, or the address may have a typo.</p>
      </div>
      <Button asChild>
        <Link href="/">Go to the home page</Link>
      </Button>
    </main>
  );
}
