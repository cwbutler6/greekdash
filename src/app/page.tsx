import Link from "next/link";
import Image from "next/image";
import { CONTACT_EMAIL } from "@/lib/contact";

// Feature icons components
const FeatureIcons = {
  ChapterCreation: () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
    </svg>
  ),
  MemberInvites: () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
    </svg>
  ),
  EventManagement: () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
  ),
  PublicWebpage: () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9 3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />
    </svg>
  ),
  Communication: () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
    </svg>
  ),
  MemberPortal: () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.121 17.804A13.937 13.937 0 0112 16c2.5 0 4.847.655 6.879 1.804M15 10a3 3 0 11-6 0 3 3 0 016 0zm6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
  FileSharing: () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  ),
  Security: () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
    </svg>
  ),
  FinancialManagement: () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
    </svg>
  ),
};

export default function Home() {
  return (
    <div className="min-h-screen font-sans">
      {/* Hero Section */}
      <section className="relative bg-white px-6 py-16 md:py-24 lg:py-32">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col lg:flex-row items-center gap-12">
            <div className="lg:w-1/2 space-y-6">
              <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-black tracking-tight">
                One place to run your chapter
              </h1>
              <p className="text-xl text-gray-600">
                Keep your members, events, files, budgets and announcements in one place. GreekDash is an early product, and we are looking for our first chapters to test it.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 pt-2">
                <Link 
                  href="/signup" 
                  className="inline-flex items-center justify-center px-8 py-3 border border-transparent text-base font-medium rounded-md text-white bg-emerald-600 hover:bg-emerald-700 transition-colors shadow-md"
                >
                  Create Your Chapter
                </Link>
                <Link 
                  href="/login" 
                  className="inline-flex items-center justify-center px-8 py-3 border border-emerald-600 text-base font-medium rounded-md text-emerald-600 bg-white hover:bg-emerald-50 transition-colors"
                >
                  Member Login
                </Link>
              </div>
            </div>
            <div className="lg:w-1/2">
              <div className="aspect-video bg-emerald-600/10 rounded-xl border-2 border-emerald-200 overflow-hidden relative shadow-lg">
                <Image 
                  src="/images/hero/dashboard.png" 
                  alt="GreekDash Platform Overview" 
                  fill 
                  className="object-cover" 
                  priority
                />
              </div>
            </div>
          </div>
        </div>
        
        {/* Chapter admin features in icon grid */}
        <div className="mx-auto max-w-7xl mt-16">
          <div className="text-center mb-8">
            <h2 className="text-2xl font-bold text-gray-900">Everything Chapter Administrators Need</h2>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { icon: "ChapterCreation", text: "Create Chapter" },
              { icon: "MemberInvites", text: "Invite Members" },
              { icon: "EventManagement", text: "Manage Events" },
              { icon: "PublicWebpage", text: "Public Web Page" },
              { icon: "FinancialManagement", text: "Track Budgets" },
              { icon: "Communication", text: "Email Members" },
              { icon: "MemberPortal", text: "Member Portal" },
              { icon: "FileSharing", text: "Share Files" }
            ].map((item, i) => (
              <div key={i} className="flex flex-col items-center p-2 text-center">
                <div className="h-10 w-10 flex items-center justify-center text-emerald-600 mb-2">
                  {item.icon === "ChapterCreation" && <FeatureIcons.ChapterCreation />}
                  {item.icon === "MemberInvites" && <FeatureIcons.MemberInvites />}
                  {item.icon === "EventManagement" && <FeatureIcons.EventManagement />}
                  {item.icon === "PublicWebpage" && <FeatureIcons.PublicWebpage />}
                  {item.icon === "FinancialManagement" && <FeatureIcons.FinancialManagement />}
                  {item.icon === "Communication" && <FeatureIcons.Communication />}
                  {item.icon === "MemberPortal" && <FeatureIcons.MemberPortal />}
                  {item.icon === "FileSharing" && <FeatureIcons.FileSharing />}
                </div>
                <span className="text-sm font-medium">{item.text}</span>
              </div>
            ))}
          </div>
        </div>
        
        {/* Decorative elements */}
        <div className="absolute -bottom-1 left-0 right-0 h-8 bg-emerald-600/5"></div>
        <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-600/10 rounded-bl-full"></div>
      </section>

      {/* Features Section */}
      <section id="features" className="bg-emerald-600/5 px-6 py-16 md:py-24">
        <div className="mx-auto max-w-7xl">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-black">
              What It Does
            </h2>
            <p className="mt-4 text-xl text-gray-600 max-w-3xl mx-auto">
              The parts that are built today.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[
              {
                title: "Create Your Chapter",
                description: "Set up your chapter in minutes with a unique URL, custom branding, and configurable settings. Each chapter has its own members, files and records.",
                icon: <FeatureIcons.ChapterCreation />
              },
              {
                title: "Smart Member Management",
                description: "Send invitations with approval workflows, manage member applications, and maintain a complete directory with profiles, roles, and audit trails for all changes.",
                icon: <FeatureIcons.MemberInvites />
              },
              {
                title: "Event Management",
                description: "Create, schedule, and promote chapter events. Track who is coming.",
                icon: <FeatureIcons.EventManagement />
              },
              {
                title: "Public Chapter Website",
                description: "Every chapter gets a public web page for introducing itself, showing its events and hearing from people who are interested.",
                icon: <FeatureIcons.PublicWebpage />
              },
              {
                title: "Budgets, Dues and Expenses",
                description: "Set budgets, log expenses, and keep a record of who owes dues and who has paid.",
                icon: <FeatureIcons.FinancialManagement />
              },
              {
                title: "Announcements",
                description: "Email your chapter from one place.",
                icon: <FeatureIcons.Communication />
              },
              {
                title: "Member Portal Access",
                description: "Members get their own login to see events, files, their dues and the member list.",
                icon: <FeatureIcons.MemberPortal />
              },
              {
                title: "Roles and Activity Log",
                description: "Admins and members see different things, and an activity log shows what changed.",
                icon: <FeatureIcons.Security />
              }
            ].map((feature, i) => (
              <div key={i} className="bg-white rounded-xl p-6 shadow-sm hover:shadow-md transition-shadow h-full flex flex-col">
                <div className="w-12 h-12 mb-4 text-emerald-600">
                  {feature.icon}
                </div>
                <h3 className="text-xl font-bold text-black mb-2">{feature.title}</h3>
                <p className="text-gray-600 flex-grow">{feature.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="bg-white px-6 py-16 md:py-24">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl md:text-4xl font-bold text-black">Free while we test</h2>
          <p className="mt-4 text-xl text-gray-600">
            Chapters with up to 30 members can use GreekDash for free. Paid plans and
            online payments are turned off right now.
          </p>
          <Link
            href="/signup"
            className="mt-8 inline-flex items-center justify-center px-8 py-3 text-base font-medium rounded-md text-white bg-emerald-600 hover:bg-emerald-700 transition-colors"
          >
            Create Your Chapter
          </Link>
        </div>
      </section>

      {/* FAQ Section */}
      <section id="faq" className="bg-emerald-600/5 px-6 py-16 md:py-24">
        <div className="mx-auto max-w-4xl">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-4xl font-bold text-black">
              Frequently Asked Questions
            </h2>
            <p className="mt-4 text-xl text-gray-600 max-w-3xl mx-auto">
              Got questions? We&apos;ve got answers.
            </p>
          </div>

          <div className="space-y-8">
            {[
              {
                question: "What does it cost?",
                answer: "Nothing right now, for chapters with up to 30 members. If we bring in paid plans, we will tell you first."
              },
              {
                question: "Can members pay dues through GreekDash?",
                answer: "Not yet. You can keep a record of who owes dues and who has paid. Online payments are turned off while we work on them."
              },
              {
                question: "Is GreekDash part of a national organization?",
                answer: "No. GreekDash is independent and is not endorsed by any fraternity, sorority, council or school."
              },
              {
                question: "How do I get my information deleted?",
                answer: `Email ${CONTACT_EMAIL}. The Privacy Policy says what we keep and who can see it.`
              }
            ].map((faq, i) => (
              <div key={i} className="border-b border-gray-200 pb-6">
                <h3 className="text-xl font-bold text-black mb-3">{faq.question}</h3>
                <p className="text-gray-600">{faq.answer}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer CTA */}
      <section className="bg-emerald-600 px-6 py-12">
        <div className="mx-auto max-w-5xl text-center">
          <h2 className="text-2xl md:text-3xl font-bold text-white mb-4">
            Want to help us test it?
          </h2>
          <p className="text-white/90 text-lg mb-6">
            Set up your chapter, try it for a few weeks and tell us what is missing.
          </p>
          <div className="flex flex-col sm:flex-row justify-center gap-4">
            <Link 
              href="/signup" 
              className="inline-flex items-center justify-center px-8 py-3 border border-transparent text-base font-medium rounded-md text-emerald-600 bg-white hover:bg-gray-100 transition-colors shadow-md"
            >
              Create Your Chapter
            </Link>
            <Link 
              href="/login" 
              className="inline-flex items-center justify-center px-8 py-3 border border-white text-base font-medium rounded-md text-white hover:bg-emerald-700 transition-colors"
            >
              Member Login
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-black text-white px-6 py-12 md:py-16">
        <div className="mx-auto max-w-7xl">
          <div className="mb-12">
            <div className="text-2xl font-bold mb-4">GreekDash</div>
            <p className="text-gray-400">
              One place to run your chapter. Made by Make It a Thing.
            </p>
          </div>

          <div className="border-t border-gray-800 pt-8 flex flex-col md:flex-row justify-between items-center">
            <div className="text-gray-400 mb-4 md:mb-0">
              © {new Date().getFullYear()} GreekDash. All rights reserved.
            </div>
            <div className="flex space-x-6">
              <Link href="/privacy" className="text-gray-400 hover:text-white transition-colors">
                Privacy Policy
              </Link>
              <Link href="/terms" className="text-gray-400 hover:text-white transition-colors">
                Terms of Service
              </Link>
              <a href={`mailto:${CONTACT_EMAIL}`} className="text-gray-400 hover:text-white transition-colors">
                Contact
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
