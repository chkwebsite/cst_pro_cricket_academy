export const metadata = {
  title: "Frequently Asked Questions (FAQ) | CST Cricket Academy",
  description:
    "Find answers to frequently asked questions about cricket academy admissions, age criteria, coaching fee packages, trial sessions, hostel facilities, and ground bookings.",
  keywords: [
    "Cricket Academy FAQ",
    "Cricket Admission Questions",
    "Cricket Academy Age Limit",
    "Cricket Coaching Fees FAQ",
    "Ground Booking Questions",
    "Academy Trial FAQs",
  ],
  openGraph: {
    title: "Frequently Asked Questions (FAQ) | CST Cricket Academy",
    description:
      "Find answers to frequently asked questions about cricket admissions, fees, trial sessions, and facilities.",
    url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in"}/faq`,
  },
};

export default function FaqLayout({ children }) {
  return children;
}
