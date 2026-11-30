import PageHeader from "../components/layout/PageHeader";
import GroundBookingSection from "../components/ground-booking/GroundBookingSection";

export const metadata = {
  title: "Cricket Ground Management & Online Turf Slot Booking",
  description:
    "Automated cricket ground management and online turf pitch booking. Handle slot availability, conflict-free match scheduling, booking requests, and ground fee payments in CST Cricket Academy MIS.",
  keywords: [
    "Cricket Ground Management Software",
    "Turf Pitch Slot Booking System",
    "Online Cricket Ground Booking",
    "Cricket Ground Availability Calendar",
    "Cricket Net Practice Slot Management",
    "Ground Rental Fee Management",
    "Corporate Cricket Ground Booking",
    "Academy Ground Scheduling MIS",
  ],
  alternates: {
    canonical: "/ground-booking",
  },
  openGraph: {
    title: "Cricket Ground Management & Online Turf Slot Booking | CST Cricket Academy MIS",
    description:
      "Manage cricket grounds, turf pitch slots, availability, booking approvals, and payments online with CST Sports Cloud MIS.",
    url: `${process.env.NEXT_PUBLIC_SITE_URL || "https://cstsports.in"}/ground-booking`,
  },
  twitter: {
    card: "summary_large_image",
    title: "Cricket Ground Management & Slot Booking | CST Cricket Academy MIS",
    description:
      "Real-time cricket ground slot availability, conflict-free scheduling, and payment tracking.",
  },
};

export default function GroundBookingPage() {
  return (
    <>
      <PageHeader
        title="Ground Booking"
        breadcrumbs={[{ label: "Home", href: "/" }]}
        current="Ground Booking"
      />
      <GroundBookingSection />
    </>
  );
}
