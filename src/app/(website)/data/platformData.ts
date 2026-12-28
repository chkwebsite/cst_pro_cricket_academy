export interface NavItem {
  label: string;
  href: string;
}

export interface FeatureItem {
  id: string;
  number: string;
  title: string;
  description: string;
  href: string;
  status: "Live" | "Coming Soon";
  highlights: string[];
  iconKey: string;
}

export interface SolutionItem {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  capabilities: string[];
  scopeNote: string;
  href: string;
  image: string;
  imageAlt: string;
}

export interface MobileScreenItem {
  id: string;
  title: string;
  subtitle: string;
  tag: string;
  metrics: { label: string; value: string }[];
  bullets: string[];
}

export interface FaqItem {
  q: string;
  a: string;
  category: string;
}

export const COMPANY_CONTACT = {
  brandName: "CST Sports MIS",
  domain: "https://cstsports.in",
  address: "Defence Enclave Maruti Kunj Road, Gurugram, Haryana, 122102",
  phone: "+91 8285831503",
  alternatePhone: "+91 9971109868",
  email: "info@cstsports.in",
  hours: "Monday – Sunday · 6:00 AM – 8:00 PM IST",
};

export const SAAS_NAV_LINKS: NavItem[] = [
  { label: "Home", href: "/" },
  { label: "About Us", href: "/about" },
  { label: "Pricing", href: "/price" },
  { label: "Pro Store", href: "/shop" },
  { label: "Solutions", href: "/solutions" },
  { label: "Features", href: "/features" },
  { label: "Mobile App", href: "/mobile-app" },
  { label: "Ground Booking", href: "/ground-booking" },
  { label: "Matches", href: "/matches" },
  { label: "Reviews", href: "/reviews" },
  { label: "Blog", href: "/blog" },
  { label: "FAQs", href: "/faq" },
  { label: "Gallery", href: "/gallery" },
  { label: "Contact Us", href: "/contact" },
];

export const PLATFORM_FEATURES: FeatureItem[] = [
  {
    id: "player-management",
    number: "01",
    title: "Player Management",
    description:
      "Maintain centralized player directories with admission numbers, age groups, guardian contacts, batches, and individual portal access.",
    href: "/features#player-management",
    status: "Live",
    highlights: ["Digital player profiles", "Age-group & batch linking", "Student portal login"],
    iconKey: "Users",
  },
  {
    id: "admission-management",
    number: "02",
    title: "Admission Management",
    description:
      "Capture trial and admission enquiries online, track coach follow-ups, and convert approved students directly into active player records.",
    href: "/features#admission-management",
    status: "Live",
    highlights: ["Online enquiry capture", "Follow-up history", "Zero-duplicate player onboarding"],
    iconKey: "UserPlus",
  },
  {
    id: "fee-management",
    number: "03",
    title: "Fee Management",
    description:
      "Run automated Sports Fee Management Software with a 12-Month Fee Collection Matrix showing paid, partial, and due balances.",
    href: "/features#fee-management",
    status: "Live",
    highlights: ["12-Month Fee Matrix", "Match & program fee dues", "Instant digital receipts"],
    iconKey: "CreditCard",
  },
  {
    id: "attendance-management",
    number: "04",
    title: "Attendance Management",
    description:
      "Mark batch-wise player attendance and staff daily roll calls cleanly from desktop or Android mobile in seconds.",
    href: "/features#attendance-management",
    status: "Live",
    highlights: ["Batch roll call", "Staff attendance logs", "Monthly presence summaries"],
    iconKey: "CalendarCheck",
  },
  {
    id: "coach-management",
    number: "05",
    title: "Coach Management",
    description:
      "Manage coach profiles, specializations, branch assignments, batch allocations, and individual training sessions.",
    href: "/features#coach-management",
    status: "Live",
    highlights: ["Coach batch assignments", "Specialization profiles", "Dedicated Coach workspace"],
    iconKey: "Award",
  },
  {
    id: "staff-management",
    number: "06",
    title: "Staff Management",
    description:
      "Track non-coaching academy staff, weekly offs, duty rosters, salary structures, and monthly salary payout histories.",
    href: "/features#staff-management",
    status: "Live",
    highlights: ["Staff directory", "Weekly off planning", "Salary & payout transactions"],
    iconKey: "Briefcase",
  },
  {
    id: "branch-management",
    number: "07",
    title: "Branch Management",
    description:
      "Operate single or multi-city coaching centers from one academy account with isolated branch data and consolidated oversight.",
    href: "/features#branch-management",
    status: "Live",
    highlights: ["Branch-wise isolation", "Campus ground mapping", "Branch Admin permissions"],
    iconKey: "Building2",
  },
  {
    id: "match-management",
    number: "08",
    title: "Match Management",
    description:
      "Create official cricket matches, assign turf grounds and umpires, manage match player fees, and record live batting & bowling scorecards.",
    href: "/features#match-management",
    status: "Live",
    highlights: ["Match creation & grounds", "Batting & bowling scorecards", "Match player fee tracking"],
    iconKey: "Trophy",
  },
  {
    id: "tournament-management",
    number: "09",
    title: "Tournament Management",
    description:
      "Organize multi-team cricket tournaments with pools, fixtures, squad synchronization, standings tables, NRR calculation, and results.",
    href: "/features#tournament-management",
    status: "Live",
    highlights: ["Team & squad rosters", "Auto NRR standings", "Fixture scorecards & winners"],
    iconKey: "Medal",
  },
  {
    id: "team-management",
    number: "10",
    title: "Team Management",
    description:
      "Build academy squads and external participating club teams, assign jersey numbers, and manage external team player rosters.",
    href: "/features#team-management",
    status: "Live",
    highlights: ["Academy & external squads", "Player-to-match linking", "Tournament roster sync"],
    iconKey: "Shield",
  },
  {
    id: "whatsapp-notifications",
    number: "11",
    title: "WhatsApp Notifications",
    description:
      "Automated WhatsApp alerts for fees, batch updates, and match reminders. Currently, In-App Message Center & Bell Notifications are live.",
    href: "/features#whatsapp-notifications",
    status: "Coming Soon",
    highlights: ["WhatsApp Business API: Coming Soon", "In-App Message Center: Live", "Player Header Bell: Live"],
    iconKey: "MessageSquare",
  },
  {
    id: "reports-analytics",
    number: "12",
    title: "Reports & Analytics",
    description:
      "View financial summaries, fee collection breakdowns, subscription payment reports, and match participation across branches.",
    href: "/features#reports-analytics",
    status: "Live",
    highlights: ["Financial summary KPIs", "12-Month fee matrix view", "Ground & store revenue ledger"],
    iconKey: "BarChart3",
  },
  {
    id: "user-role-management",
    number: "13",
    title: "User & Role Management",
    description:
      "Assign granular menu and action permissions for Super Admin, Academy Admin, Branch Admin, Coach, Accountant, Umpire, Staff, and Player.",
    href: "/features#user-role-management",
    status: "Live",
    highlights: ["Role-based permissions", "Dynamic sidebar menus", "Branch & program access scope"],
    iconKey: "Lock",
  },
  {
    id: "subscription-management",
    number: "14",
    title: "Subscription Management",
    description:
      "Self-serve academy registration with a 1-month free trial, automated plan expiry tracking, grace periods, and renewal ledgers.",
    href: "/features#subscription-management",
    status: "Live",
    highlights: ["1-Month free trial setup", "5-day grace period workflow", "Subscription history tracking"],
    iconKey: "Sparkles",
  },
  {
    id: "payment-management",
    number: "15",
    title: "Payment Management",
    description:
      "Record player program payments, match fee collections, ground booking rentals, umpire fees, and Pro Store order payments cleanly.",
    href: "/features#payment-management",
    status: "Live",
    highlights: ["Cash / UPI / Online logging", "Invoice & receipt numbers", "Multi-module payment audit"],
    iconKey: "Wallet",
  },
];

export const PLATFORM_SOLUTIONS: SolutionItem[] = [
  {
    id: "cricket-academies",
    title: "Cricket Academies",
    subtitle: "Full MIS + Live Match & Tournament Engine",
    description:
      "Built natively for cricket coaching academies in India to handle player admissions, morning/evening batches, 12-month fees, turf pitch slots, live cricket scorecards, and tournament NRR tables.",
    capabilities: [
      "Age-group admissions & batch scheduling",
      "12-month program fee matrix & receipts",
      "Turf pitch bookings, live cricket innings & NRR tables",
    ],
    scopeNote: "Full web MIS + Android mobile app coverage.",
    href: "/solutions#cricket-academies",
    image: "/images/website/program-high-performance.jpg",
    imageAlt: "Cricket coaching batch organized on CST Cricket Academy Management Software",
  },
  {
    id: "football-academies",
    title: "Football Academies",
    subtitle: "Admissions, Batches, Attendance & Fees",
    description:
      "Football academies use CST Sports to structure age-group training squads, assign coaching staff, record daily player attendance, collect monthly fees, and schedule field bookings.",
    capabilities: [
      "Player registrations & parent notifications",
      "Coach allocation & daily roll call attendance",
      "12-month fee matrix & turf/ground slot booking",
    ],
    scopeNote:
      "Core academy, batch, staff, ground, and fee workflows supported; football-specific match stats are not claimed.",
    href: "/solutions#football-academies",
    image: "/images/uploads/grounds/1790854770374-50134.png",
    imageAlt: "Sports field ground booking managed on Sports Academy Management System",
  },
  {
    id: "multi-sports-academies",
    title: "Multi-Sports Academies",
    subtitle: "Program-Based Isolation Across Sports",
    description:
      "Manage multiple coaching programs, facilities, coaches, and fee structures inside one centralized academy dashboard with branch-level and program-level access control.",
    capabilities: [
      "Separate programs & monthly fee structures",
      "Branch-wise coach & staff payroll",
      "Unified student enquiries, admissions & message alerts",
    ],
    scopeNote:
      "Core multi-program academy operations & billing supported; detailed live scorecards are built for cricket.",
    href: "/solutions#multi-sports-academies",
    image: "/assets/img/about-1.jpg",
    imageAlt: "Multi-sport academy operations inside CST Sports Club Management Software",
  },
  {
    id: "sports-clubs",
    title: "Sports Clubs",
    subtitle: "Member Operations, Grounds & Storefront",
    description:
      "Sports clubs manage active member rosters, paid turf/ground slot rentals, club tournament teams, kit inventory, and fee collections from one digital portal.",
    capabilities: [
      "Ground availability & rental payment tracking",
      "Pro Store kit inventory & member orders",
      "Targeted club announcements via Message Center",
    ],
    scopeNote: "Club administration, facility rentals, fees & merchandise supported.",
    href: "/solutions#sports-clubs",
    image: "/images/website/program-one-to-one.jpg",
    imageAlt: "Sports Club Management Software operations and coaching supervision",
  },
  {
    id: "training-institutes",
    title: "Training Institutes",
    subtitle: "Structured Campuses, Staff & Student Ledgers",
    description:
      "Sports training institutes manage multi-batch admissions, coach/trainer attendance, weekly offs, staff salary payouts, and structured 1-on-1 training schedules.",
    capabilities: [
      "1-on-1 individual training & batch tracking",
      "Staff salary & weekly-off registers",
      "Role-based access for Admins, Accountants & Trainers",
    ],
    scopeNote: "Student, staff, batch & financial workflows supported out of the box.",
    href: "/solutions#training-institutes",
    image: "/images/website/program-small-group.jpg",
    imageAlt: "Training institute structured coaching managed digitally",
  },
];

export const MULTI_BRANCH_CAPABILITIES = [
  {
    title: "Centralized Academy Management",
    description:
      "Academy Admins oversee every registered branch, coaching program, and subscription status from one unified login.",
  },
  {
    title: "Branch-Wise Player Records",
    description:
      "Admissions, batches, and attendance stay cleanly scoped to their respective branch so local staff see only relevant rosters.",
  },
  {
    title: "Branch-Wise Staff Management",
    description:
      "Assign Branch Admins, Coaches, and Staff per campus via User Branches & Role Permissions.",
  },
  {
    title: "Branch-Wise Fee Tracking",
    description:
      "Review program fee invoices, receipts, and 12-month payment matrices filtered by individual branch or organization-wide.",
  },
  {
    title: "Consolidated Reports",
    description:
      "Monitor Academy-level financial summaries, match fee collections, ground revenues, and store sales across all locations.",
  },
  {
    title: "Role-Based Access Control",
    description:
      "Strict tenant & branch isolation ensures Branch Admins cannot edit another campus or academy's confidential records.",
  },
];

export const MOBILE_APP_SCREENS: MobileScreenItem[] = [
  {
    id: "login",
    title: "Login & Role Routing",
    subtitle: "Secure authentication with token storage",
    tag: "Screen 01 • Auth",
    metrics: [
      { label: "Auth Mode", value: "JWT / Secure" },
      { label: "Roles", value: "Admin / Coach / Player" },
    ],
    bullets: [
      "Instant role detection (Super Admin, Academy Admin, Branch Admin, Coach, Player)",
      "Forgot password OTP recovery flow",
      "Offline-ready SQLite local cache",
    ],
  },
  {
    id: "dashboard",
    title: "MIS & Player Dashboard",
    subtitle: "Live KPIs, alerts & quick actions",
    tag: "Screen 02 • Home",
    metrics: [
      { label: "Admin Bell", value: "Subscription Alerts" },
      { label: "Player Bell", value: "Message Unread Badge" },
    ],
    bullets: [
      "Real-time branch overview for Admins",
      "Dedicated Player Portal with attendance & fee summary",
      "In-app Message Center & Notification Bell dropdown",
    ],
  },
  {
    id: "players",
    title: "Player Management",
    subtitle: "Admissions, enquiries & batch rosters",
    tag: "Screen 03 • Players",
    metrics: [
      { label: "Filters", value: "Branch & Batch" },
      { label: "Sync", value: "Online + Queue" },
    ],
    bullets: [
      "Create and update admission players cleanly",
      "Branch-scoped program selection & age-group tags",
      "Assign Batch Players, Batch Coaches & User Programs",
    ],
  },
  {
    id: "attendance",
    title: "Attendance Tracking",
    subtitle: "Batch roll call & staff attendance",
    tag: "Screen 04 • Attendance",
    metrics: [
      { label: "Mode", value: "1-Tap Roll Call" },
      { label: "Filters", value: "Branch / Batch / Date" },
    ],
    bullets: [
      "Mark Present, Absent, or Late across batches",
      "Separate Staff Attendance & Weekly Off view",
      "Dedicated Coach workspace for assigned batches",
    ],
  },
  {
    id: "fees",
    title: "Fee Details & Matrix",
    subtitle: "Invoices, 12M Matrix, Receipts & Match Fees",
    tag: "Screen 05 • Fees",
    metrics: [
      { label: "Tabs", value: "Invoices / 12M / Receipts" },
      { label: "Modes", value: "Cash / UPI / Online" },
    ],
    bullets: [
      "Filter by Due Only, Paid Only, or All invoices",
      "Instant receipt recording & player fee status view",
      "Separate Match & Tournament fee collection tracking",
    ],
  },
  {
    id: "matches",
    title: "Match Management",
    subtitle: "Fixtures, team players & live scorecards",
    tag: "Screen 06 • Matches",
    metrics: [
      { label: "Scoring", value: "Innings & Ball Tracking" },
      { label: "Squads", value: "11+ Player Check" },
    ],
    bullets: [
      "Create matches with Match Types, Teams & Ground Slots",
      "Track Innings 1 & Innings 2 Targets cleanly",
      "Record Batter, Bowler & dismissal details in real time",
    ],
  },
  {
    id: "tournaments",
    title: "Tournament Management",
    subtitle: "Teams, fixtures, NRR standings & winners",
    tag: "Screen 07 • Tournaments",
    metrics: [
      { label: "Tabs", value: "Fixtures / Teams / Table" },
      { label: "Auto Calc", value: "Points & NRR" },
    ],
    bullets: [
      "Manage tournament teams and sync playing squads",
      "Launch live scorecards directly from fixtures",
      "Publish official group standings and winners",
    ],
  },
];

export const BEFORE_AFTER_COMPARISON = {
  without: [
    "Manual Registers & Paper Admission Forms",
    "Scattered Player Records Across WhatsApp & Notebooks",
    "Manual Fee Tracking & Forgotten Monthly Reminders",
    "Difficult Attendance Management Across Batches",
    "Separate Match Records & Lost Paper Scorebooks",
    "Time-Consuming Monthly Revenue & Branch Reports",
  ],
  withCst: [
    "Digital Player Records with Official Admission Numbers",
    "Centralized Cloud Management for All Branches & Staff",
    "Organized 12-Month Sports Fee Tracking & Digital Receipts",
    "One-Tap Digital Batch & Staff Attendance on Web & Mobile",
    "Integrated Cricket Match, Turf Slot & Tournament Engine",
    "Consolidated Branch, Fee & Store Reports in Real Time",
  ],
};

export const HOW_IT_WORKS_STEPS = [
  {
    step: "01",
    title: "Register Your Academy",
    description:
      "Sign up with our 1-Month Free Trial or choose a subscription plan to provision your isolated cloud workspace and Academy Admin login in minutes.",
  },
  {
    step: "02",
    title: "Add Players, Coaches and Staff",
    description:
      "Set up branches, training programs, and batches—then onboard your coaches, administrative staff, and registered players with role-based permissions.",
  },
  {
    step: "03",
    title: "Manage Your Complete Academy",
    description:
      "Automate attendance, 12-month fees, ground slot bookings, live matches, tournaments, and player announcements from web and mobile.",
  },
];

export const SECURITY_PILLARS = [
  {
    title: "Secure Authentication",
    description:
      "HTTP-only cookie sessions for web portals and encrypted Bearer token storage on mobile, paired with OTP password resets.",
  },
  {
    title: "Role-Based Access Control",
    description:
      "Strict permission gating across Super Admin, Academy Admin, Branch Admin, Coach, Accountant, Umpire, Staff, and Player.",
  },
  {
    title: "Academy-Wise Data Isolation",
    description:
      "Multi-tenant scoping filters database reads and writes by academy_id and branch_id so tenants never access external academy data.",
  },
  {
    title: "Secure API Communication",
    description:
      "Authenticated API endpoints validate session tokens, enforce server-side checks, and apply security response headers.",
  },
  {
    title: "Controlled User Permissions",
    description:
      "Admins configure per-role menus and actions cleanly without exposing unauthorized financials or system configuration.",
  },
  {
    title: "Structured MySQL Database",
    description:
      "Parameterized queries on relational MySQL tables protect records from SQL injection and keep audit history consistent.",
  },
];

export const SAAS_FAQS: FaqItem[] = [
  {
    category: "Platform",
    q: "What is CST Sports MIS?",
    a: "CST Sports MIS (CST MIS) is a cloud-based Cricket Academy Management Software and Sports Academy ERP Software built in India to manage players, admissions, 12-month fees, attendance, coaches, staff, branches, turf grounds, matches, and tournaments in one platform.",
  },
  {
    category: "Onboarding",
    q: "How can I register my Sports Academy?",
    a: "Click Get Started or visit our Register / Pricing page to create your academy in minutes using our 1-Month Free Trial or any subscription plan. Your Academy Admin credentials and isolated workspace are provisioned right away.",
  },
  {
    category: "Multi-Branch",
    q: "Can I manage multiple academy branches?",
    a: "Yes. As Multi Branch Academy Management Software, CST MIS lets Academy Admins create multiple branches, assign dedicated Branch Admins and Coaches per location, isolate branch player/fee data cleanly, and monitor consolidated operations from one dashboard.",
  },
  {
    category: "Operations",
    q: "Can I manage Cricket Players and Coaches?",
    a: "Yes. You can maintain complete player profiles with admission numbers, assign players to batches, allocate coaches, mark daily batch & staff attendance, and track player performance across matches and tournaments.",
  },
  {
    category: "Billing & Fees",
    q: "Does CST Sports support online fee management?",
    a: "Yes. CST Sports includes Academy Fee Management Software (Cricket Academy Fee Management Software) with a 12-Month Fee Collection Matrix, invoices, digital payment receipts (Cash, UPI, Online), match fee tracking, and ground booking payments.",
  },
  {
    category: "Messaging",
    q: "Can I send WhatsApp notifications to players?",
    a: "Automated WhatsApp notifications are currently marked as Coming Soon. Today, admins can use our built-in Message Center to send targeted messages directly to selected players, complete with header notification bells on the Web Portal and Android app.",
  },
  {
    category: "Mobile App",
    q: "Is a mobile application available?",
    a: "Yes. Our companion Flutter Android application (APK download available directly on our website) gives Admins, Coaches, Staff, and Players pocket access to dashboards, attendance, fees, matches, tournaments, and messages.",
  },
  {
    category: "Pricing",
    q: "What subscription plans are available?",
    a: "CST Sports offers a 1-Month Free Trial (₹0), Monthly Plan (₹999), Quarterly Plan (₹2,499), Half Yearly Plan (₹4,999), and Yearly Plan (₹9,999) read directly from our subscription database—plus custom onboarding support via Sales.",
  },
  {
    category: "Security",
    q: "Is academy data secure?",
    a: "Yes. CST Sports enforces role-based access control, academy-wise & branch-wise tenant data isolation, secure token authentication, and parameterized MySQL queries.",
  },
  {
    category: "Ground & Match Ops",
    q: "How does Cricket Ground Management & External Ground Booking work?",
    a: "Academies can manage their own turf pitch slots or book shared external grounds right inside the Match Creation workflow. Before any booking is submitted, the platform runs a cross-academy conflict check across all dates and time slots, creates a linked Pending request for Super Admin review, and synchronizes status updates (Confirmed, Rejected, or Cancelled) directly to match details.",
  },
  {
    category: "Matches & Fees",
    q: "Does CST Sports MIS handle Cricket Team Management and Match Fee Management?",
    a: "Yes. You can build internal academy squads and external club rosters, enforce squad readiness before match scoring, and automatically calculate or track Team A, Team B, per-player match fees, and umpire payment ledgers alongside monthly program fees.",
  },
  {
    category: "Demo",
    q: "How can I book a free demo?",
    a: "Fill out the demo enquiry form on our Contact Us page or at the bottom of the homepage with your academy name, contact number, city, and player count. Your enquiry saves directly to our lead team for a personalized walkthrough.",
  },
];
