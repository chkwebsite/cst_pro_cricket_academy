export const metadata = {
  title: "Book a Free Cricket Trial & Student Admission Enquiry",
  description:
    "Book a free cricket academy trial session online. Powered by CST Cricket Academy MIS student enquiry, follow-up, and digital player admission management.",
  keywords: [
    "Book Free Cricket Trial",
    "Cricket Academy Admission Enquiry",
    "Student Enquiry Management MIS",
    "Cricket Academy Trial Registration",
    "Digital Player Onboarding",
    "Join Cricket Academy",
  ],
  alternates: {
    canonical: "/book-free-trial",
  },
  openGraph: {
    title: "Book a Free Cricket Trial & Admission Enquiry | CST Cricket Academy MIS",
    description:
      "Register for a free cricket coaching trial session and digital admission assessment through CST Sports MIS.",
    url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in"}/book-free-trial`,
  },
  twitter: {
    card: "summary_large_image",
    title: "Book a Free Cricket Trial | CST Cricket Academy MIS",
    description:
      "Register for a free cricket trial session and digital admission assessment.",
  },
};

export default function BookFreeTrialLayout({ children }) {
  return children;
}
