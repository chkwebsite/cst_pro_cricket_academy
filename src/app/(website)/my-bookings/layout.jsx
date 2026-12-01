import { createWebsiteMetadata } from "../components/lib/seo";

export const metadata = createWebsiteMetadata({
  title: "My Ground & Turf Slot Bookings",
  description: "View and manage your reserved cricket turf slots, match dates, and ground bookings in CST Cricket Academy MIS.",
  path: "/my-bookings",
  canonical: false,
  robots: {
    index: false,
    follow: false,
  },
});

export default function MyBookingsLayout({ children }) {
  return children;
}
