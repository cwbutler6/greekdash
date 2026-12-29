import Link from "next/link";

interface LegalPageProps {
  title: string;
  updated: string;
  children: React.ReactNode;
}

export function LegalPage({ title, updated, children }: LegalPageProps) {
  return (
    <div className="min-h-screen bg-white px-6 py-12 font-sans">
      <div className="mx-auto max-w-2xl">
        <Link href="/" className="font-medium text-emerald-700 hover:underline">
          GreekDash
        </Link>
        <h1 className="mt-6 text-4xl font-bold text-black">{title}</h1>
        <p className="mt-2 text-sm text-gray-500">Last updated {updated}</p>
        <div className="mt-8 space-y-4 text-gray-700 [&_a]:text-emerald-700 [&_a]:underline [&_h2]:pt-4 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-black [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-2">
          {children}
        </div>
      </div>
    </div>
  );
}
